"use strict";
  /* ================= soil （土壌） ==============================
     The e50 band's layer, companion to 上限突破・弐: where the cap
     break is a reward for REACHING, soil is a reward for TIME.
     It is a deliberate time wall — soil deepens only with elapsed
     real time (online ticks and offline absence alike), and
     nothing else can hurry it: not taps, not production, not
     events, not offerings. One step per SOIL_SEC_PER_STEP seconds,
     up to a cap the tree's soil branch raises (10 -> 20 -> 35 -> 45),
     with one-time blessings adding their steps on top for the run.
     Grown soil lifts ALL production (SOIL_LOG_PER_STEP per step,
     folded into finishProd) and feeds the fruit garden ahead of
     it: every SOIL_STEPS_PER_SEED steps add a bonus seed to each
     harvest (capped), the e50 -> e100 bridge. Unlock mirrors the
     other layers: the e50-band blessing 豊かな土の恵み opens it
     for the run; the tree node 土壌の常駐 makes it permanent —
     without the node, ascension returns the soil to the forest
     and the wall starts over; with it, soil persists across runs.
     All tuning constants live here so real play can rebalance. */
  var SOIL_SEC_PER_STEP = 300;      /* 5 real minutes per step */
  var SOIL_LOG_PER_STEP = 1.1;      /* all-production log10 per step */
  var SOIL_STEPS_PER_SEED = 16;     /* harvest bonus: +1 seed per 16 steps */
  var SOIL_SEED_BONUS_CAP = 2;
  function soilUnlocked(){ return !!((state.tree && state.tree.so_home) || (state.once && state.once.soilbed)); }
  /* One-time blessings raise the cap on top of the tree's: each
     owned 土壌上限 blessing (soilUp field) adds its steps for this
     run. Raising the cap needs no extra wiring — soilAdvance only
     stops at the cap, so the moment a blessing lifts it above the
     current depth the 5-minute growth timer simply resumes. */
  function onceSoilBonus(){
    return onceAggregates().soilUp;
  }
  /* The cap WITHOUT this run's blessings: base + tree soil branch
     only. Ascension clamps the persisted depth to this (see
     doAscend) — blessing-lifted depth does not survive the turn of
     the wheel, while the harvest passive's extra steps are a
     separate frame on the depth and are never clamped. */
  function soilTreeCap(){
    return 10 + (state.tree.so_deep1 ? 10 : 0) + (state.tree.so_deep2 ? 15 : 0)
      + (state.tree.so_deep3 ? 3 : 0) + (state.tree.so_deep4 ? 3 : 0) + (state.tree.so_deep5 ? 4 : 0);
  }
  function soilCap(){ return soilTreeCap() + onceSoilBonus(); }
  function soilLevel(){ return state.soil ? Math.floor(state.soil.level || 0) : 0; }
  /* 実効段数 (effective soil level, v3.4.0 B案): the ONE depth
     every effect-side reader uses — normal (time-grown, saved)
     steps + the 土 harvest passive's extra steps. The extra steps
     are derived from the banked pt on every read and are NEVER
     written into state.soil.level, so nothing is double-counted
     and no save migration is needed. Readers switched to this:
     the production boost (soilBoostLog), the maturation curve
     (maturationMs) and the harvest seed bonus (soilSeedBonus),
     plus the panel/stat displays. Deliberately NOT readers:
     time growth itself (soilAdvance still fills the saved level
     up to soilCap() and stops there — the extra steps never lower
     the time-grown target), the ascension clamp (saved level vs
     soilTreeCap, untouched), offline settlement/reporting (saved
     level before->after) and the soil achievement metric (normal
     level — its ladder tops out at 75, exactly soilCap()'s max). */
  /* vine2 (beta.16): the soil family's thin-and-wide steps
     channel joins the effective level as a third additive frame
     beside the passive's extra steps — banked in vine2.chan, in
     step units, likewise never written into state.soil.level,
     so time growth, the ascension clamp and the achievement
     metric (all normal-level readers) are untouched */
  function soilEffectiveLevel(){ return soilLevel() + soilPassiveExtraSteps() + vine2Chan('soil', 'steps'); }
  /* Advance the soil by elapsed real seconds: whole steps fold
     into level, the sub-step remainder stays in frac. */
  function soilAdvance(sec){
    if(!(sec > 0)) return;
    var cap = soilCap();
    if(soilLevel() >= cap){ state.soil.frac = 0; return; }
    state.soil.frac = (state.soil.frac || 0) + sec;
    while(state.soil.frac >= SOIL_SEC_PER_STEP && soilLevel() < cap){
      state.soil.frac -= SOIL_SEC_PER_STEP;
      state.soil.level = soilLevel() + 1;
      if(soilLevel() >= cap){ state.soil.frac = 0; break; }
    }
  }
  /* The soil's clock is a saved wall-clock anchor (state.soil.lastAt),
     NOT the main loop's dt. The loop's dt is clamped to 5s per tick
     (it exists to keep dew sane after a sleep), and intervals are
     throttled or paused while the page sits in a background tab —
     under dt accounting the soil silently lost all of that time,
     and because the autosave kept refreshing savedAt, the offline
     pass on the next load could never give it back either: the
     in-progress fraction looked "not saved". With the anchor saved
     alongside frac, soilSync credits each real second exactly once
     — foreground ticks, a backgrounded page waking up, and a full
     reload all read the same anchor, so no span is ever counted
     twice (the anchor moves to now on every sync) and none is
     dropped. While the layer is locked the anchor simply tracks
     now, so no time banks up before the soil even opens. Saves
     from before the anchor existed seed it from savedAt, which
     credits the absence since that save exactly as the old
     offline pass did. */
  function soilSync(){
    if(!state.soil) return;
    var now = Date.now();
    if(!soilUnlocked()){ state.soil.lastAt = now; return; }
    if(!state.soil.lastAt) state.soil.lastAt = state.savedAt || now;
    var elapsed = (now - state.soil.lastAt) / 1000;
    state.soil.lastAt = now;
    /* 土の種 is the one designed exception to the time wall: while
       soil-seed株 are growing, the soil's own growth runs faster
       (speed = 1 + 0.5 x plants, additive). The 土 harvest passive
       joins on its TIME side only: growth runs faster by
       10^(0.0001 x pt) as a separate frame. vine2 (beta.16): the
       soil family's thin-and-wide time channel multiplies the
       same growth-speed product (and divides maturation, at
       maturationMs) */
    if(elapsed > 0) soilAdvance(elapsed * seedMult('soil') * soilPassiveTimeMult() * vine2ChanMult('soil', 'time'));
  }
  function soilBoostLog(){
    if(!state.soil) return digPropLogSum('soillog') + vine2LayerLog('soil');
    /* Power side: the effective level (normal depth + the
       passive's compressed extra steps + the beta.16 vine2 steps
       channel) x SOIL_LOG_PER_STEP — read through
       soilEffectiveLevel() itself, so every effect-side reader
       sees the one same depth. The extra steps ignore the normal
       cap check and may exceed it, and the passive never
       multiplies or adds into this log directly. */
    /* dig equipment (STAGE 3): equipped soillog properties add
       into this same layer aggregate */
    return soilEffectiveLevel() * SOIL_LOG_PER_STEP + digPropLogSum('soillog') + vine2LayerLog('soil');
  }
  /* Deep soil feeds the harvest ahead: bonus seeds per harvest.
     Reads the EFFECTIVE level (v3.4.0), still capped at
     SOIL_SEED_BONUS_CAP (+2). */
  function soilSeedBonus(){
    if(!soilUnlocked()) return 0;
    return Math.min(SOIL_SEED_BONUS_CAP, Math.floor(soilEffectiveLevel() / SOIL_STEPS_PER_SEED));
  }
  function checkSoilActive(){
    if(!state.soil) return;
    if(soilUnlocked() && !state.soil.started){
      state.soil.started = true;
      notifyNew('soil', '土壌');
      sayPriority('ねえ{PlayerName}、足もとを見て。土が、静かに深くなり始めたわ。急がせられないもの——時間だけが育てるの。離れている間も、土は森を待っていてくれるわ。');
    }
  }
  /* alpha.128: the soil pane's subtabs （土壌／発掘／装備）,
     declared in PANEL_SUBTABS (33-panels) and persisted as
     the settings key soilTab — the shopTab pattern. The
     selection only flips which section wrapper is shown:
     the soil section proper (#soilSecSoil), the dig wrapper
     (#soilSecDig around #digBox) and the equipment wrapper
     (#soilSecEquip around #equipBox). The dig/equip boxes
     keep their own unlock-driven display management inside
     renderDig untouched — the wrappers are a second,
     independent gate, so nothing in 29-dig had to change
     and the equipment UI moves into its tab exactly as it
     stands (its mail-pattern rework is a later flight).
     While excavation is locked the 発掘／装備 buttons hide
     and the effective tab falls back to 土壌 (the vine
     pane's locked-side mould). All three sections keep
     rendering underneath exactly as before, so changes
     that happen while a tab is hidden are already
     reflected when the player switches over. */
  function soilTabNow(){
    var t = state.settings && state.settings.soilTab;
    if(t !== 'dig' && t !== 'equip') return 'soil';
    return digUnlocked() ? t : 'soil';
  }
  function applySoilTab(){
    var t = soilTabNow();
    var unl = digUnlocked();
    var secs = { soil: $('soilSecSoil'), dig: $('soilSecDig'), equip: $('soilSecEquip') };
    Object.keys(secs).forEach(function(k){
      if(secs[k]) secs[k].style.display = (t === k) ? '' : 'none';
    });
    var bar = $('soilSubtabs');
    if(bar) bar.querySelectorAll('button[data-soiltab]').forEach(function(b){
      var v = b.getAttribute('data-soiltab');
      var on = v === t;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if(v !== 'soil') b.style.display = unl ? '' : 'none';
    });
  }
  (function initSoilSubtabs(){
    var bar = $('soilSubtabs');
    if(!bar) return;
    bar.querySelectorAll('button[data-soiltab]').forEach(function(b){
      b.addEventListener('click', function(){
        var v = b.getAttribute('data-soiltab');
        setSetting('soilTab', (v === 'dig' || v === 'equip') ? v : 'soil');
        applySoilTab();
        saveGame(true);
      });
    });
  })();
  function renderSoil(force){
    var card = $('soilCard');
    if(!card) return;
    var unl = soilUnlocked();
    card.style.display = unl ? '' : 'none';
    var tile = $('statSoilTile');
    if(tile) tile.style.display = unl ? '' : 'none';
    /* STAGE 3: the excavation / equipment sections live in
       this card (in their own subtabs since alpha.128) and
       render on the same cadence */
    renderDig(force);
    applySoilTab();
    if(!unl) return;
    var lv = soilLevel(), cap = soilCap();
    var extraSteps = soilPassiveExtraSteps(), effLv = soilEffectiveLevel();
    /* The stat tile shows the EFFECTIVE level once the passive adds
       anything (one decimal — the extra steps are fractional); the
       full breakdown lives in the panel summary and the stats row. */
    $('stSoil').textContent = ((extraSteps > 0 || vine2Chan('soil', 'steps') > 0) ? effLv.toFixed(1) : lv) + ' 段';
    if(!force && !paneOpen('soil')) return;
    var nt = $('soilNew');
    /* beta.51 (spec §7): this block only runs while the soil
       pane is open (or forced) — so reaching it with the pane
       open is exactly "the player has seen the soil pane", and
       the dig marker is marked seen here. The card's newtag
       lights for the dig opening over the same span as the tab
       badge (digUnseen), alongside the soil news tag as before. */
    if(paneOpen('soil')) digSeenSet();
    if(nt) nt.style.display = ((state.news && state.news['soil']) || digUnseen()) ? '' : 'none';
    var sumEl = $('soilSummary');
    if(sumEl){
      var v2Steps = vine2Chan('soil', 'steps');
      var effNote = (extraSteps > 0 || v2Steps > 0) ? '（通常 ' + lv + ' 段' + (extraSteps > 0 ? ' ＋ 土パッシブ ' + extraSteps.toFixed(2) + ' 段' : '') + (v2Steps > 0 ? ' ＋ 巡る蔦 ' + v2Steps.toFixed(2) + ' 段' : '') + ' ＝ 実効 ' + effLv.toFixed(2) + ' 段——生産・成熟・収穫の種ボーナスはこの実効段数で効くの）' : '';
      if(lv >= cap) setTxtIf(sumEl, '土壌 ' + lv + ' / ' + cap + ' 段——今の深さの上限まで育ったわ（ツリーの土壌の枝や恵みで上限が伸びるの）。' + effNote);
      else{
        var remain = Math.max(0, Math.ceil(SOIL_SEC_PER_STEP - (state.soil.frac || 0)));
        setTxtIf(sumEl, '土壌 ' + lv + ' / ' + cap + ' 段・次の1段まで あと ' + Math.floor(remain / 60) + '分' + String(remain % 60).padStart(2, '0') + '秒（時間の経過でのみ育つわ・' + ((state.settings && state.settings.offlineEnabled === false) ? 'オフラインプロセスがオフの間は進まないの' : 'オフラインでも進むの') + '）' + effNote);
      }
    }
    var bar = $('soilBar');
    if(bar){
      var barW = Math.min(100, (lv + (state.soil.frac || 0) / SOIL_SEC_PER_STEP) / cap * 100) + '%';
      if(bar.style.width !== barW) bar.style.width = barW;
    }
    var boostEl = $('soilBoostInfo');
    if(boostEl){
      var sb = soilSeedBonus();
      var sMult = seedMult('soil');
      var soilPt = passivePt('soil');
      setTxtIf(boostEl, '土の力：全生産 ×' + fmtMultCoreBN(bnFromLog10(soilBoostLog())) + '（1段ごとに ×' + fmtMultCoreBN(bnFromLog10(SOIL_LOG_PER_STEP)) + '）' + (sb > 0 ? '・果実園の収穫で種 +' + sb + '（土の実り）' : '・土が ' + SOIL_STEPS_PER_SEED + ' 段に届くと、果実園の収穫で種が増え始めるわ') + (sMult > 1 ? '・土の種で成長速度 ×' + sMult.toFixed(2) : '') + (soilPt > 0 ? '・土パッシブ ' + fmtPt(soilPt) + 'pt：深さへ追加 +' + soilPassiveExtraSteps().toFixed(2) + ' 段／時間側 ×' + fmtPassiveMult('soil') : '') + ((state.tree && state.tree.so_home) ? '・常駐化済み（自然転輪でも土は残る）' : '・常駐化していない間は、自然転輪で土は森に還るわ'));
    }
  }

