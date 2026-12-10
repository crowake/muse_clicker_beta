"use strict";
  /* ================= random events (golden-cookie style) ==========
     A golden omen appears over the portrait at random intervals;
     tapping it fires one of four events. The event tree grows three
     branches — power, duration, frequency — and a pity timer forces
     an omen if none has appeared for six minutes of eligible play. */
  function evPowMult(){
    var m = 1;
    if(evOwned('ev_pow1')) m += 0.5;
    if(evOwned('ev_pow2')) m += 1.0;
    if(evOwned('ev_pow3')) m += 1.5;
    if(evOwned('ev_luck')) m += 1.0;
    if(state.primal && state.primal.m_event1) m += 0.5;
    return m;
  }
  function evTimeMult(){
    var m = 1;
    if(evOwned('ev_time1')) m += 0.5;
    if(evOwned('ev_time2')) m += 1.0;
    if(evOwned('ev_time3')) m += 2.0;
    return m;
  }
  function evIntervalMult(){
    var m = 1;
    if(evOwned('ev_root')) m *= 0.9;
    if(evOwned('ev_freq1')) m *= 0.8;
    if(evOwned('ev_freq2')) m *= 0.7;
    if(evOwned('ev_freq3')) m *= 0.6;
    if(evOwned('ev_luck')) m *= 0.8;
    if(state.primal && state.primal.m_event1) m *= 2 / 3;
    return m;
  }
  function feverMult(){
    if(evOwned('ev_fever3')) return 777;
    if(evOwned('ev_fever2')) return 450;
    if(evOwned('ev_fever1')) return 200;
    return 77;
  }
  /* alpha.160 (event rework, あけ's design 2026-12-07): the
     quest-born event boosts (evtBoost) now land through ONE
     saturating shape — extra = x / (1 + x / cap), asymptoting
     at cap — instead of the old raw (1 + x) multiplication the
     named vine events used. 兆しの力 (sign) reaches ONLY the
     events the vine unlock adds and the dew-kind events (the
     three bonuses), at two grades: dew-kind a little stronger
     (cap +50%), the vine-added events a gentle lift (cap
     +20%). The §7 strengthening families (fever / rush /
     bonus) read through the same shape with their own caps.
     Every factor here is bounded by construction, so no
     accumulation of completions can multiply without limit. */
  function evtBoostSat(key, cap){
    var x = (typeof vine2EvtBoost === 'function') ? vine2EvtBoost(key) : 0;
    if(!(x > 0)) return 0;
    return x / (1 + x / cap);
  }
  function evtSignFactor(dewKind){ return 1 + evtBoostSat('sign', dewKind ? 0.5 : 0.2); }
  /* alpha.160: the timed SPEED boosts the reworked vine events
     start （鳥の追い風 / 大地の息吹 / 実りを急ぐ露 / 香りに集う).
     They ride the buff bar as { kind:'speed', speedKey }
     entries — buffLog / buffLogOnly / hasBuff never match that
     kind, so they add no production multiplier; each target
     system reads its own key through evtSpeedMult. Starting a
     boost while the same key is live NEVER multiplies: the
     stronger multiplier wins and the deadline extends to the
     later of the two (最大値／リフレッシュ, design §8). */
  function evtSpeedMult(key){
    var now = Date.now();
    for(var i = 0; i < activeBuffs.length; i++){
      var bf = activeBuffs[i];
      if(bf.kind === 'speed' && bf.speedKey === key && bf.until > now) return bf.mult;
    }
    return 1;
  }
  function evtSpeedStart(key, mult, durSec, label){
    var now = Date.now(), until = now + durSec * 1000;
    for(var i = 0; i < activeBuffs.length; i++){
      var bf = activeBuffs[i];
      if(bf.kind === 'speed' && bf.speedKey === key && bf.until > now){
        mult = Math.max(mult, bf.mult);
        until = Math.max(until, bf.until);
      }
    }
    activeBuffs = activeBuffs.filter(function(x){ return !(x.kind === 'speed' && x.speedKey === key); });
    activeBuffs.push({ kind:'speed', speedKey:key, mult:mult, baseMult:mult, until:until,
      /* alpha.182: buff multipliers print through fmtMultCore —
         a computed factor (the spirit rush's spKind scaling, the
         vine buff's sign saturation) stringified raw reads as a
         long float tail. Display only. */
      labelFn:function(m, s){ return label + ' ×' + fmtMultCore(m) + '（あと ' + s + ' 秒）'; } });
  }
  function buffMult(base){ return 1 + (base - 1) * evPowMult(); }
  /* Instant bonus, Cookie-Clicker "Lucky!" style: the smaller of a
     share of the dew on hand and a stretch of current production,
     both scaled by the event tree's power branch. */
  function bonusGain(pct, seconds){
    var pow = evPowMult();
    var byBank = bnMulNum(state.dew, pct * pow);
    var ps = perSecond();
    var gain;
    if(bnCmp(ps, BN_ZERO) > 0){
      var byProd = bnMulNum(ps, seconds * pow);
      gain = bnCmp(byBank, byProd) < 0 ? byBank : byProd;
    }else{
      gain = byBank;
    }
    var floorGain = bnMulNum(clickGain(), 15);
    if(bnCmp(gain, floorGain) < 0) gain = floorGain;
    /* beta.19 -> alpha.160 adjustment （あけ confirmed,
       2026-12-07): the 露の雫を溜める family's dew boost used to
       scale this payout. Its seat has MOVED: 露の雫 (the event)
       was reworked into 実りを急ぐ露, so the boost follows the
       lineage and now lands on that event's duration in
       28-vine2-events.js (saturating, cap +20%). Nothing
       dew-keyed applies here any more — the §7 bonus family is
       the dew bonuses' only corresponding quest family.
       alpha.160: 兆しの力 reaches the dew-kind events at its
       stronger grade, and the §7 恵みの器 strengthening family
       lands here too — both through the saturating shape
       above (caps +50% / +30%), never raw multiplication. */
    gain = bnMulNum(gain, evtSignFactor(true));
    var bonusUp = evtBoostSat('bonus', 0.3);
    if(bonusUp > 0) gain = bnMulNum(gain, 1 + bonusUp);
    return gain;
  }
  var EVENTS = [
    { id:'bonus1', name:'小さな恵み', glyph:'💧', weight:26,
      line:'水晶玉が淡く光ったわ。小さな恵みが、しずくになって降ってきたの。',
      apply:function(){ var g = bonusGain(0.10, 300); gainDew(g); return 'しずく +' + fmt(g); } },
    { id:'bonus2', name:'豊かな恵み', glyph:'✿', weight:12,
      line:'花々が一斉に開いたわ。豊かな恵み、受け取ってちょうだい。',
      apply:function(){ var g = bonusGain(0.15, 900); gainDew(g); return 'しずく +' + fmt(g); } },
    { id:'bonus3', name:'大いなる恵み', glyph:'❀', weight:5,
      line:'森じゅうの花が歌ってる……！ 大いなる恵みが満ちていくわ！',
      apply:function(){ var g = bonusGain(0.25, 1800); gainDew(g); return 'しずく +' + fmt(g); } },
    { id:'spiritrush', name:'精霊活性', glyph:'🧚', weight:20, buff:{ kind:'auto', base:5, dur:60 },
      line:'精霊たちが大はしゃぎよ！ しばらく、暴走気味に集めてくれるわ。',
      buffLabel:function(m, s){ return '精霊活性：自動生産 ×' + fmtMultCore(m) + '（あと ' + s + ' 秒）'; } },
    { id:'fever', name:'フラワーフィーバー', glyph:'🌺', weight:16, buff:{ kind:'click', fever:true, dur:15 },
      line:'花の熱に浮かされてる……！ 今のうちに、たくさん触れてちょうだい！',
      buffLabel:function(m, s){ return 'フラワーフィーバー：タップ ×' + fmtMultCore(m) + '（あと ' + s + ' 秒）'; } },
    { id:'alraune', name:'お待ちかねのアルラウネ', glyph:'🌹', weight:6, alraune:true, buff:{ kind:'all', base:10, dur:60 },
      line:'ふふ……お待ちかね、かしら。私のアルラウネの姿、存分に楽しんで。森の実りも、今は特別よ。',
      buffLabel:function(m, s){ return 'アルラウネブースト：全生産 ×' + fmtMultCore(m) + '（あと ' + s + ' 秒）'; } }
  ];
  var nextEventAt = 0;
  var lastEventSpawnAt = Date.now();
  var pendingOrb = null;
  var orbExpiresAt = 0;
  var EVENT_PITY_MS = 6 * 60 * 1000;
  /* alpha.160: the orb gate is a COUNT against a named cap,
     not a boolean — EVENT_ORB_MAX is the maximum number of
     orbs live at once. It is 1 today, so behaviour is exactly
     what it has always been (one orb; a due slot while it
     stands is dropped); the simultaneous-occurrence design
     (design doc §9, spec only for now) unlocks later by
     raising this number alone. */
  var EVENT_ORB_MAX = 1;
  var eventOrbLive = 0;
  function eventEligible(){
    return bnLog10(state.stats.totalDew) >= 3 || (state.stats.ascensions || 0) > 0;
  }
  function scheduleNextEvent(now){
    var intervalSec = (110 + Math.random() * 170) * evIntervalMult();
    /* alpha.160: dig evtfreq gear rides the eventPower side's
       line into the merged interval — the same bounded
       divisor it applied to the vine timer — but ONLY once
       the vine phase is unlocked (its original range). The
       eventPower STEPS (x0.75 / x0.6) are gone with the vine
       timer: nothing but this gear and the root-tree stack
       (evIntervalMult) shortens the merged interval now.
       alpha.205: digEvtMult itself is now the summed-then-
       saturated aggregate (see 29-dig.js); this call site is
       unchanged. */
    if(typeof vineUnlocked === 'function' && vineUnlocked() && typeof digEvtMult === 'function')
      intervalSec *= digEvtMult();
    nextEventAt = now + intervalSec * 1000;
  }
  /* alpha.160: THE MERGED POOL (あけ's original design). The
     vine events are ENTRIES in this one pool — no family
     lottery, no shares; the draw is pure weight ratio over
     base + vine entries together. The vine entries' weights
     are drawn OUT of 小さな恵み (bonus1, 26) alone: bonus1's
     effective weight falls by exactly the weight of the vine
     entries currently in the pool, every other weight is
     untouched, and the pool total never moves. */
  function pickEvent(){
    var vineEntries = (typeof vinePoolEventEntries === 'function') ? vinePoolEventEntries() : [];
    var vineWeight = 0;
    vineEntries.forEach(function(ev){ vineWeight += ev.weight; });
    var pool = [];
    EVENTS.forEach(function(ev){
      var w = ev.weight * (ev.alraune && evOwned('ev_alra') ? 2 : 1);
      if(ev.id === 'bonus1') w = Math.max(0, ev.weight - vineWeight);
      pool.push({ ev: ev, w: w });
    });
    vineEntries.forEach(function(ev){ pool.push({ ev: ev, w: ev.weight }); });
    var total = 0;
    pool.forEach(function(p){ total += p.w; });
    var r = Math.random() * total;
    for(var i = 0; i < pool.length; i++){
      r -= pool[i].w;
      if(r <= 0) return pool[i].ev;
    }
    return EVENTS[0];
  }
  function spawnEvent(){
    if(eventOrbLive >= EVENT_ORB_MAX || capInProgress) return;
    var ev = pickEvent();
    var orb = document.createElement('button');
    orb.type = 'button';
    orb.className = 'event-orb' + (ev.alraune ? ' alraune' : '') + (ev.vine ? ' vine' : '');
    orb.setAttribute('aria-label', '森の兆し：' + ev.name);
    orb.style.left = (8 + Math.random() * 62) + '%';
    orb.style.top = (10 + Math.random() * 58) + '%';
    if(ev.alraune){
      var img = document.createElement('img');
      img.src = 'Resource/alraune.webp';
      img.alt = 'アルラウネ形態のミュー';
      orb.appendChild(img);
    }else{
      orb.textContent = ev.glyph;
    }
    orb.addEventListener('pointerdown', function(e){ e.stopPropagation(); });
    orb.addEventListener('click', function(){ applyEvent(ev); });
    frame.appendChild(orb);
    pendingOrb = orb;
    eventOrbLive++;
    orbExpiresAt = Date.now() + 14000;
    lastEventSpawnAt = Date.now();
    chime();
    say('あれは……森の兆しよ、{PlayerName}。金色に光るアレに触れてごらん。', 'event');
  }
  function removeOrb(){
    if(pendingOrb){ pendingOrb.remove(); pendingOrb = null; if(eventOrbLive > 0) eventOrbLive--; }
  }
  function applyEvent(ev){
    removeOrb();
    state.stats.eventsSeen = (state.stats.eventsSeen || 0) + 1;
    if(ev.alraune) state.stats.alrauneSeen = (state.stats.alrauneSeen || 0) + 1;
    say(ev.line);
    var resultTxt = '';
    if(ev.buff){
      var mult = ev.buff.fever ? feverMult() : buffMult(ev.buff.base);
      /* alpha.148: the spirit.rush kind （精霊活性強化） scales
         the spirit-rush buff's MULTIPLIER — never its duration
         (the brief's ruling) */
      if(ev.id === 'spiritrush') mult *= spKindRushMult();
      var durSec = ev.buff.dur * evTimeMult();
      /* alpha.160 (§7 strengthening): the 精霊の輪 family
         extends the spirit rush's DURATION through the
         saturating shape (cap +50%) — duration only, so the
         strengthening can never multiply-stack with itself
         or with a second rush on overlap. */
      if(ev.id === 'spiritrush') durSec *= 1 + evtBoostSat('rush', 0.5);
      activeBuffs.push({ kind: ev.buff.kind, mult: mult, until: Date.now() + durSec * 1000, label: ev.buffLabel ? ev.buffLabel(mult, Math.ceil(durSec)) : ev.name, labelFn: ev.buffLabel || null, baseMult: mult, alraune: !!ev.alraune });
      resultTxt = ev.name + '！';
      if(ev.alraune) showAlraunePortrait(true);
    }
    if(ev.apply) resultTxt = ev.name + '：' + ev.apply();
    toast('イベント <b>' + resultTxt + '</b>', 'ntEvent');
    fanfare();
    var rect = frame.getBoundingClientRect();
    burst(rect.width / 2, rect.height / 2, 18);
    scheduleNextEvent(Date.now());
    checkAchievements();
    refresh();
    saveGame(true);
  }
  /* While the alraune boost runs, the portrait itself changes to
     Muse's alraune form (Resource/alraune.webp, the same new
     illustration the event orb shows); it returns when the boost
     ends. The swap is deliberately light — nothing polls the img
     every second. syncPortraitSrc() runs only at the moments the
     desired state can change (boost start in applyEvent, boost
     end or an ascension clearing the buff list — both observed
     through the flip check in renderBuffBar) and whenever a
     portrait image finishes loading; even then it is only a
     cache check, comparing the img's current src against the
     one it should show and assigning solely when they differ.
     Because every load completion re-checks, a swap that was
     missed or overwritten (e.g. by a portrait-load retry landing
     mid-boost) still self-corrects on that load instead of
     sticking on the old image. The ?v=2 query pins the portrait
     to the current illustration file rather than any earlier
     cached copy of it. */
  alrauneShown = false; /* declared in 10-presentation.js: portraitReady()
     may read it during that file's evaluation, before this file runs */
  function syncPortraitSrc(){
    var want = alrauneShown ? ALRAUNE_SRC : IMG_SRC;
    if(portrait.getAttribute('src') !== want) portrait.src = want;
  }
  function showAlraunePortrait(on){
    alrauneShown = on;
    syncPortraitSrc();
  }
  /* Any finished load — the main portrait, a swap, a retry — is
     a chance to notice the shown image drifted from the desired
     one and fix just that. Fires once per load, never on a timer. */
  portrait.addEventListener('load', syncPortraitSrc);
  function renderBuffBar(){
    var bar = $('buffBar');
    if(!bar) return;
    var now = Date.now();
    activeBuffs = activeBuffs.filter(function(bf){ return bf.until > now; });
    collapseHoneyBuffs();
    /* The portrait follows only an actual flip of the alraune
       state (e.g. the boost expiring), not this per-second
       countdown render: compare the boolean, and only on a flip
       run the src cache check. */
    var alrauneActive = activeBuffs.some(function(bf){ return bf.alraune; });
    if(alrauneActive !== alrauneShown) showAlraunePortrait(alrauneActive);
    var chips = [];
    activeBuffs.forEach(function(bf){
      var s = Math.ceil((bf.until - now) / 1000);
      chips.push(bf.labelFn ? bf.labelFn(bf.baseMult, s) : bf.label);
    });
    var plants = totalPlants(now);
    if(plants > 0){
      var parts = [];
      var prodTotal = 0;
      SEED_TYPES.forEach(function(def){
        var c = seedCountOf(def.id, now);
        var sc = spSeedCountOf(def.id, now);
        prodTotal += c + sc;
        if(def.id === 'all'){
          /* 全増加は通常株と特化株で効き先が違う：通常株は全生産の
             倍率（seedMult)、特化株は倍率ではなく生産指数 Δe の
             源泉（spDeltaEPlants)。内訳もその2枠に分けて出す。 */
          if(c > 0) parts.push(def.short + ' ×' + c + '（' + def.target + ' ×' + seedMult(def.id).toFixed(2) + '）');
          if(sc > 0) parts.push(def.short + '・特化 ×' + sc + '（生産指数 Δe +' + spDeltaEPlants().toFixed(4) + '）');
          return;
        }
        if(c <= 0 && sc <= 0) return;
        /* 特化株は seedMult の特化項として同じ倍率に合流するので、
           株数だけを「・特化 ×M」として分けて併記する（beta.46:
           以前は通常株しか数えず、特化株だけの種類が内訳から
           落ちていた）。 */
        var cnt = def.short;
        if(c > 0) cnt += ' ×' + c;
        if(sc > 0) cnt += '・特化 ×' + sc;
        parts.push(cnt + '（' + def.target + ' ×' + seedMult(def.id).toFixed(2) + '）');
      });
      /* beta.46: the total counts the SAME population as the
         breakdown — production-phase株 (garden base + specialized)
         plus the birds' living groves — so the「生産中の株」
         heading and the per-type counts always add up. totalPlants
         itself still counts every living株 for its other callers
         (bird capacity, vine weight) and is untouched. */
      /* alpha.86: the breakdown ships as one chip per group
         behind a total chip, instead of a single chip with
         every group joined by '・'. A .buffchip is nowrap, so
         the old single line ran past the bar on narrow screens
         and was cut off. Grouping key: one chip per seed type
         — the same type merges into one entry (count plus the
         combined effect), different types are never joined
         into one chip. 'all' keeps its two entries separate,
         as before: basic株 feed the multiplier (seedMult)
         while specialized株 feed the production index Δe
         (spDeltaEPlants) — different quantities, so they do
         not merge. The other types keep their basic and
         specialized counts inside one chip, also as before,
         because both feed the single combined seedMult factor
         and the displayed value is that combined factor. The
         part order (SEED_TYPES order) and every displayed
         number are unchanged; only the chip assembly moved. */
      if(parts.length){
        chips.push('生産中の株 ' + prodTotal);
        parts.forEach(function(p){ chips.push(p); });
      }
    }
    bar.innerHTML = '';
    chips.forEach(function(c){
      var chip = document.createElement('span');
      chip.className = 'buffchip';
      chip.textContent = c;
      bar.appendChild(chip);
    });
    bar.classList.toggle('on', chips.length > 0);
  }

