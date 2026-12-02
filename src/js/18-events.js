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
    /* beta.19: the 露の雫を溜める family's dew boost — the one
       quest-born boost that reaches BOTH event groups — scales
       this payout (and only this payout) by (1 + evtBoost.dew).
       It multiplies the finished gain, never perSecond() or any
       production rate, so it cannot feed back into the next
       event's size. Only the three bonus events call bonusGain;
       spirit rush / fever / alraune never see this factor. A
       save without the vine phase reads the boost as 0 (x1). */
    var dewBoost = vine2EvtBoost('dew');
    if(dewBoost > 0) gain = bnMulNum(gain, 1 + dewBoost);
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
      buffLabel:function(m, s){ return '精霊活性：自動生産 ×' + m + '（あと ' + s + ' 秒）'; } },
    { id:'fever', name:'フラワーフィーバー', glyph:'🌺', weight:16, buff:{ kind:'click', fever:true, dur:15 },
      line:'花の熱に浮かされてる……！ 今のうちに、たくさん触れてちょうだい！',
      buffLabel:function(m, s){ return 'フラワーフィーバー：タップ ×' + m + '（あと ' + s + ' 秒）'; } },
    { id:'alraune', name:'お待ちかねのアルラウネ', glyph:'🌹', weight:6, alraune:true, buff:{ kind:'all', base:10, dur:60 },
      line:'ふふ……お待ちかね、かしら。私のアルラウネの姿、存分に楽しんで。森の実りも、今は特別よ。',
      buffLabel:function(m, s){ return 'アルラウネブースト：全生産 ×' + m + '（あと ' + s + ' 秒）'; } }
  ];
  var nextEventAt = 0;
  var lastEventSpawnAt = Date.now();
  var pendingOrb = null;
  var orbExpiresAt = 0;
  var EVENT_PITY_MS = 6 * 60 * 1000;
  function eventEligible(){
    return bnLog10(state.stats.totalDew) >= 3 || (state.stats.ascensions || 0) > 0;
  }
  function scheduleNextEvent(now){
    var intervalSec = (110 + Math.random() * 170) * evIntervalMult();
    nextEventAt = now + intervalSec * 1000;
  }
  function pickEvent(){
    var total = 0;
    EVENTS.forEach(function(ev){
      total += ev.weight * (ev.alraune && evOwned('ev_alra') ? 2 : 1);
    });
    var r = Math.random() * total;
    for(var i = 0; i < EVENTS.length; i++){
      r -= EVENTS[i].weight * (EVENTS[i].alraune && evOwned('ev_alra') ? 2 : 1);
      if(r <= 0) return EVENTS[i];
    }
    return EVENTS[0];
  }
  function spawnEvent(){
    if(pendingOrb || capInProgress) return;
    var ev = pickEvent();
    var orb = document.createElement('button');
    orb.type = 'button';
    orb.className = 'event-orb' + (ev.alraune ? ' alraune' : '');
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
    orbExpiresAt = Date.now() + 14000;
    lastEventSpawnAt = Date.now();
    chime();
    say('あれは……森の兆しよ、{PlayerName}。金色に光るアレに触れてごらん。', 'event');
  }
  function removeOrb(){
    if(pendingOrb){ pendingOrb.remove(); pendingOrb = null; }
  }
  function applyEvent(ev){
    removeOrb();
    state.stats.eventsSeen = (state.stats.eventsSeen || 0) + 1;
    if(ev.alraune) state.stats.alrauneSeen = (state.stats.alrauneSeen || 0) + 1;
    say(ev.line);
    var resultTxt = '';
    if(ev.buff){
      var mult = ev.buff.fever ? feverMult() : buffMult(ev.buff.base);
      var durSec = ev.buff.dur * evTimeMult();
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

