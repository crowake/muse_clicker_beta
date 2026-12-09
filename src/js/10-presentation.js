"use strict";
  /* ================= portrait loading with auto-retry ================= */
  var portrait = frame.querySelector('img.portrait');
  var imgLoading = $('imgLoading'), imgLoadingText = $('imgLoadingText');
  var IMG_SRC = 'Resource/muse.webp', ALRAUNE_SRC = 'Resource/alraune.webp?v=2', IMG_MAX_RETRIES = 4, imgAttempt = 0, imgDone = false;
  /* alrauneShown is declared HERE, not in 18-events.js where the
     portrait-sync machinery lives: portraitReady() below can run
     during this file's own evaluation (cached portrait), before
     later files have been evaluated, and in the split loading an
     undeclared identifier is a ReferenceError (the single-file
     IIFE only survived it through var hoisting). The assignment
     point stays in 18-events.js, next to syncPortraitSrc(). */
  var alrauneShown = false;
  function portraitReady(){
    if(imgDone) return;
    imgDone = true;
    frame.classList.add('ready');
    /* if an alraune swap was requested before the main portrait
       finished loading, apply it now that the image is ready
       (alrauneShown is declared above in this file; it is only
       ever true after the whole script has run). Cache check:
       touch src only when it differs from the desired image. */
    if(alrauneShown && portrait.getAttribute('src') !== ALRAUNE_SRC) portrait.src = ALRAUNE_SRC;
  }
  function portraitFailed(){
    if(imgDone) return;
    if(imgAttempt >= IMG_MAX_RETRIES){
      imgLoading.classList.add('failed');
      imgLoadingText.textContent = '読み込みに時間がかかっているみたい。';
      return;
    }
    var delay = 600 * Math.pow(2, imgAttempt);
    imgAttempt++;
    setTimeout(tryPortrait, delay);
  }
  function tryPortrait(){
    var probe = new Image();
    probe.onload = function(){
      if(alrauneShown){ if(portrait.getAttribute('src') !== ALRAUNE_SRC) portrait.src = ALRAUNE_SRC; }
      else portrait.src = probe.src;
      portraitReady();
    };
    probe.onerror = portraitFailed;
    probe.src = IMG_SRC + '?retry=' + imgAttempt;
  }
  if(portrait.complete && portrait.naturalWidth > 0) portraitReady();
  else if(portrait.complete && portrait.naturalWidth === 0) portraitFailed();
  else { portrait.addEventListener('load', portraitReady); portrait.addEventListener('error', portraitFailed); }
  /* alpha.165: background-return recovery. The watchdog above
     is a boot-time, one-shot affair: once imgDone stands, both
     portraitReady and portraitFailed early-return, so nothing
     re-checks the portrait ever again. On a phone that is a
     real hole — while the tab sits backgrounded, mobile Chrome
     can discard the portrait's decoded bitmap (1120x2240, about
     10MB decoded) under memory pressure, and on return the img
     paints nothing but its alt text (the strip of text seen at
     the arch's top; the tap press transform then scales that
     text, which reads as "the letters move when I tap"). The
     game itself never notices. recoverFrameVisuals (40-main-
     loop, on visibility return / pageshow) calls this: a hard-
     broken img goes through the boot retry machinery again,
     and a merely-discarded one is forced to re-decode via
     decode(), whose rejection falls into the same reload. */
  function portraitReload(){
    imgAttempt = 0;
    imgDone = false;
    frame.classList.remove('ready');
    imgLoading.classList.remove('failed');
    imgLoadingText.textContent = '森を読み込んでいます…';
    tryPortrait();
  }
  function portraitRecover(){
    if(!imgDone) return; /* the boot watchdog is still on the case */
    if(!portrait.complete || portrait.naturalWidth === 0){ portraitReload(); return; }
    if(portrait.decode){
      portrait.decode().catch(function(){ portraitReload(); });
    }
  }
  $('imgRetry').addEventListener('pointerdown', function(e){ e.stopPropagation(); });
  $('imgRetry').addEventListener('click', function(){
    imgLoading.classList.remove('failed');
    imgLoadingText.textContent = '森を読み込んでいます…';
    imgAttempt = 0; tryPortrait();
  });

  /* ================= sound =================
     Load-time (and any burst) sounds must never stack into a
     clipping blast. The guards, in order:
       1. The AudioContext is created and resumed ONLY on a real user
          gesture. Sounds attempted before the first tap are dropped,
          never queued — a suspended context freezes currentTime, so
          tones scheduled during load used to pile onto the same
          instant and all fire at once when the context finally ran.
       2. sfxBootMute is on throughout initialisation (including the
          offline-progress simulation): progress made while away is
          reported by the offline modal, silently, not by a burst of
          chimes and fanfares for every flower and achievement it
          produced. It is lifted at the end of init below.
       3. When the context first unlocks, every sound the load (or
          the pre-unlock ticks) "would have played" is DISCARDED,
          never replayed: markUnlocked() resets the ambient throttle
          clocks, and AMBIENT sounds — bloom chimes and achievement
          fanfares, everything the game plays on its own rather than
          in direct answer to a tap — stay muted for a settle window
          of a few seconds after the unlock. The cluster that used
          to greet the first tap (a backlog fanfare + the idle
          garden's chimes + the tap itself, all in one instant) can
          no longer form; only the tap's own pluck plays.
       4. Ambient sounds share one gate on top of their own limits:
          at least 500ms between any two of them, chimes at most
          once a second, fanfares at most once every two seconds,
          however busy the garden gets.
       5. Every tone runs through one master gain + a hard
          compressor ceiling, simultaneous voices are capped, and
          a hidden (background) page is always silent. */
  var actx = null, masterIn = null, audioUnlocked = false;
  var sfxBootMute = true;
  var sfxUnlockedAt = 0;
  var AMBIENT_SETTLE_MS = 3000;
  var lastChimeAt = 0, lastFanfareAt = 0, lastAmbientAt = 0, lastPluckAt = 0;
  var activeVoices = 0, MAX_VOICES = 6;
  function ensureCtx(){
    if(actx) return actx;
    try{
      actx = new (window.AudioContext || window.webkitAudioContext)();
      var comp = actx.createDynamicsCompressor();
      comp.threshold.value = -24; comp.knee.value = 12; comp.ratio.value = 20;
      comp.attack.value = 0.002; comp.release.value = 0.3;
      comp.connect(actx.destination);
      masterIn = actx.createGain();
      masterIn.gain.value = 0.45;
      masterIn.connect(comp);
    }catch(e){ actx = null; masterIn = null; }
    return actx;
  }
  function markUnlocked(){
    if(!actx || actx.state !== 'running') return;
    var first = !audioUnlocked;
    audioUnlocked = true;
    if(first){
      sfxUnlockedAt = Date.now();
      /* discard, never replay: reset the ambient clocks so the
         settle window starts clean and nothing "reserved" during
         loading can fire as a cluster now */
      lastChimeAt = sfxUnlockedAt;
      lastFanfareAt = sfxUnlockedAt;
      lastAmbientAt = sfxUnlockedAt;
    }
  }
  function unlockAudio(){
    if(!ensureCtx()) return;
    if(actx.state === 'suspended'){
      var p = actx.resume();
      if(p && p.then) p.then(markUnlocked);
      markUnlocked();
    }else{
      markUnlocked();
    }
  }
  /* capture phase, so the unlocking gesture lands before the game's
     own pointerdown handler and that first tap's pluck still plays */
  window.addEventListener('pointerdown', unlockAudio, true);
  window.addEventListener('keydown', unlockAudio, true);
  window.addEventListener('touchend', unlockAudio, true);
  function tone(freq, t0, dur, vol, type){
    if(!state.settings.sound) return;
    if(sfxBootMute || !actx || !masterIn) return;
    if(document.hidden) return;
    if(actx.state === 'running' && !audioUnlocked) markUnlocked();
    if(!audioUnlocked || actx.state !== 'running') return;
    if(activeVoices >= MAX_VOICES) return;
    try{
      var o = actx.createOscillator(), g = actx.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      var now = actx.currentTime + t0;
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(vol, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(g); g.connect(masterIn);
      activeVoices++;
      o.onended = function(){ activeVoices = Math.max(0, activeVoices - 1); };
      o.start(now); o.stop(now + dur + 0.05);
    }catch(e){}
  }
  var penta = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
  /* The tap sound stays immediate and per-tap, with only a 50ms
     floor so a doubled event (pointerdown + key repeat, etc.) can
     never machine-gun two plucks into the same instant. */
  function pluck(){
    var nowMs = Date.now();
    if(nowMs - lastPluckAt < 50) return;
    lastPluckAt = nowMs;
    tone(penta[Math.floor(Math.random()*penta.length)], 0, 0.35, 0.06, 'triangle');
  }
  /* Ambient gate shared by chime and fanfare: nothing ambient plays
     during the post-unlock settle window, and no two ambient sounds
     start within 500ms of each other. Attempts that arrive while
     the gate is shut are dropped, not queued. */
  function ambientReady(nowMs){
    if(!sfxUnlockedAt) return false;
    if(nowMs - sfxUnlockedAt < AMBIENT_SETTLE_MS) return false;
    if(nowMs - lastAmbientAt < 500) return false;
    return true;
  }
  /* The bloom chime is rate-limited: bee auto-taps (and spirit
     growth) can bloom several flowers inside a single 250ms tick,
     and a busy garden blooms on its own several times a second —
     an unbroken stream of chimes reads as a blast, so at most one
     chime a second ever sounds. */
  function chime(){
    var nowMs = Date.now();
    if(nowMs - lastChimeAt < 1000) return;
    if(!ambientReady(nowMs)) return;
    lastChimeAt = nowMs;
    lastAmbientAt = nowMs;
    tone(1318.5, 0, 0.5, 0.05, 'sine'); tone(1760.0, 0.09, 0.6, 0.04, 'sine');
  }
  /* The fanfare is rate-limited too, and callers that unlock several
     things at once (above all checkAchievements, which can grant a
     whole ladder of achievements in a single pass after offline
     progress or a version update) play it ONCE per batch — one
     fanfare per achievement stacked 4 oscillators apiece, and a
     dozen simultaneous fanfares are exactly the load-time blast
     this guards against. */
  function fanfare(){
    /* beta.69: the cap presentation is silent — a fanfare raised
       while its silence stands is deferred to the flush in
       capSilenceEnd (11-notices.js), not played into the dark */
    if(typeof capSilenceOn !== 'undefined' && capSilenceOn){ capFanfareQueued = true; return; }
    var nowMs = Date.now();
    if(nowMs - lastFanfareAt < 2000) return;
    if(!ambientReady(nowMs)) return;
    lastFanfareAt = nowMs;
    lastAmbientAt = nowMs;
    tone(523.25,0,0.4,0.05,'triangle'); tone(659.25,0.12,0.4,0.05,'triangle'); tone(783.99,0.24,0.55,0.05,'triangle'); tone(1046.5,0.36,0.7,0.05,'sine');
  }

