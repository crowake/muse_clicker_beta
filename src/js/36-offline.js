"use strict";
  /* ================= offline progress =================
     The report is data, not a one-off rendering: when an absence
     earns anything, the breakdown is stored in state.offlineReport
     and saved immediately, and the modal is rendered from it. The
     report is cleared ONLY by the close button. If the page is
     reloaded, re-rendered, backgrounded or closed before the player
     reads it, the next load finds the pending report in the save
     and shows the same modal again — an unread report can no longer
     vanish with a reload (the old flow recomputed it from savedAt,
     which the first load's autosave had already reset). If another
     absence passes while a report is still unread, the new gains
     are merged into the pending report instead of replacing it.
     Bees are part of the absence now, on the same terms as dew:
     the garden is simulated in one-hour steps inside the dew
     frame (offline cap × offline rate), each step paying
     production at the boost carried into it and then advancing
     bee growth and work, so the pollinated stock built in one
     step lifts the next step's production. Offering is a manual
     act and is never automated while away — honey only piles up
     in stock — and 蜜の加護 reaches the offline calculation
     only at half strength in the exponent: the timed blessing
     itself is treated as not running, and in its place a single
     constant multiplier, (1 + offered)^0.39 (the square root of
     the live (1 + offered)^0.78), is applied to the whole
     offline dew — see honeyOfflineMult and applyOffline.
     Birds are deliberately NOT simulated (unchanged).
     alpha.118: the vine phase's offline settlement
     (vine2OfflineGrow, 28-vine2-events.js) now settles its
     work quests in full on the same one-hour-chunk shape, and
     the boot shows a "calculating" crystal overlay while a
     report-producing settlement runs (offlineCalcWanted). */
  function sanitizeOfflineReport(src){
    if(!src || typeof src !== 'object') return null;
    var num = function(v){ var n = Number(v); return isFinite(n) && n > 0 ? n : 0; };
    /* The gained amounts that ride as BNs ({ m, e }, dew's
       shape): a stored BN object passes through, floored; a
       legacy plain double (the report shape before the BN
       move) converts at face value — the figure it always
       displayed, never more. Non-positive / non-finite
       readings become zero, as num() did for the old fields. */
    var bnAmt = function(v){
      if(v && typeof v === 'object'){
        var b0 = bnFloor(toBN(v));
        return bnCmp(b0, BN_ZERO) > 0 ? { m: b0.m || 0, e: b0.e || 0 } : { m: 0, e: 0 };
      }
      var n = Math.floor(num(v));
      if(!(n > 0)) return { m: 0, e: 0 };
      var b1 = bnFromNumber(n);
      return { m: b1.m || 0, e: b1.e || 0 };
    };
    var dew = toBN(src.dew);
    var r = {
      at: num(src.at),
      elapsed: Math.floor(num(src.elapsed)),
      counted: Math.floor(num(src.counted)),
      capHours: num(src.capHours),
      ratePct: Math.floor(num(src.ratePct)),
      dew: { m: dew.m || 0, e: dew.e || 0 },
      soilBefore: Math.floor(num(src.soilBefore)),
      soilAfter: Math.floor(num(src.soilAfter)),
      soilGained: Math.floor(num(src.soilGained)),
      soilCap: Math.floor(num(src.soilCap)),
      soilFrac: num(src.soilFrac),
      soilShown: !!src.soilShown,
      humusGained: num(src.humusGained),
      humusAfter: num(src.humusAfter),
      humusShown: !!src.humusShown,
      vineSteps: Math.floor(num(src.vineSteps)),
      flowers: bnAmt(src.flowers),
      fruitReady: !!src.fruitReady,
      grovesMatured: Math.floor(num(src.grovesMatured)),
      plantsReturned: Math.floor(num(src.plantsReturned)),
      plantSeedsReturned: Math.floor(num(src.plantSeedsReturned)),
      beeGained: Math.floor(num(src.beeGained)),
      beeAfter: Math.floor(num(src.beeAfter)),
      beeHoney: bnAmt(src.beeHoney),
      beePollinated: bnAmt(src.beePollinated),
      beeShown: !!src.beeShown,
      /* alpha.118: the vine work quests the absence settled —
         completion count and the headline rewards they paid */
      vineQuests: Math.floor(num(src.vineQuests)),
      vineQuestGrowth: Math.round(num(src.vineQuestGrowth) * 10) / 10,
      vineQuestCycleLog: num(src.vineQuestCycleLog),
      vineQuestDepth: Math.floor(num(src.vineQuestDepth))
    };
    /* time-based passive supply earned during the absence,
       per seed type (pt, may be fractional with the orchard
       multiplier applied) */
    var ptick = {};
    if(src.passiveTick && typeof src.passiveTick === 'object'){
      SEED_TYPE_IDS.forEach(function(id){ var pv = num(src.passiveTick[id]); if(pv > 0) ptick[id] = pv; });
    }
    r.passiveTick = ptick;
    var ptickSp = {};
    if(src.passiveTickSp && typeof src.passiveTickSp === 'object'){
      SEED_TYPE_IDS.forEach(function(id){ var pv2 = num(src.passiveTickSp[id]); if(pv2 > 0) ptickSp[id] = pv2; });
    }
    r.passiveTickSp = ptickSp;
    var ptickTotal = 0;
    for(var ptk in ptick) ptickTotal += ptick[ptk];
    for(var ptkS in ptickSp) ptickTotal += ptickSp[ptkS];
    if(r.elapsed <= 0 && r.soilGained <= 0 && r.humusGained <= 0 && !r.dew.m && r.vineSteps <= 0 && r.beeGained <= 0 && !r.beeHoney.m && !r.beePollinated.m && r.plantsReturned <= 0 && r.vineQuests <= 0 && ptickTotal <= 0) return null;
    return r;
  }
  function renderOfflineReport(r){
    $('offlineText').textContent = playerName() + 'がいない間も、精霊たちが森を育ててくれていたわ。オフライン中に起きたことの内訳よ。';
    var rows = [];
    rows.push(['不在時間', fmtTime(r.elapsed)]);
    if(r.counted < r.elapsed) rows.push(['しずくの計算対象', fmtTime(r.counted) + '（上限 ' + r.capHours + '時間・効率 ' + r.ratePct + '%）']);
    else rows.push(['しずくの計算', '効率 ' + r.ratePct + '%（上限 ' + r.capHours + '時間以内）']);
    rows.push(['花のしずく', bnCmp(r.dew, BN_ZERO) > 0 ? '+' + fmt(r.dew) : '0']);
    if(r.soilShown || r.soilGained > 0 || r.soilAfter > 0){
      rows.push(['土壌の深さ', r.soilBefore + ' 段 → ' + r.soilAfter + ' 段（+' + r.soilGained + ' 段）']);
      /* alpha.132: no cap remains — the next-layer line shows
         the REAL remaining time at the current acceleration
         (the frac is in effective seconds against this layer's
         own length, so it is divided back by the accel sum) */
      rows.push(['次の土壌まで', 'あと ' + fmtTime(soilNextLayerRemainSec(soilLayerSec(r.soilAfter + 1), r.soilFrac || 0)) + '（この段の進み ' + Math.min(99, Math.floor((r.soilFrac || 0) / soilLayerSec(r.soilAfter + 1) * 100)) + '%）']);
      if(r.soilAfter > 0) rows.push(['土の力', '全生産 ×' + fmtMultCoreBN(bnFromLog10(soilBoostLog())) + '（土壌の底上げ）']);
    }
    if(r.humusShown && r.humusGained > 0){
      rows.push(['腐葉土', '+' + humusFmt(r.humusGained) + '（強さ ' + humusStrengthFromTotal(r.humusAfter).toFixed(2) + '）']);
    }
    if(r.vineSteps > 0) rows.push(['蔦の伸び', '+' + (r.vineSteps * 0.03).toFixed(1) + ' m（' + r.vineSteps + ' 節）']);
    if(r.vineQuests > 0){
      var vqParts = [];
      if(r.vineQuestGrowth > 0) vqParts.push('蔦の成長 +' + (r.vineQuestGrowth >= 10000 ? fmt(r.vineQuestGrowth) : String(Math.round(r.vineQuestGrowth * 10) / 10)) + ' m');
      if(r.vineQuestCycleLog > 0) vqParts.push('輪の恵み 生産対数 +' + v2CycleLogText(r.vineQuestCycleLog));
      if(r.vineQuestDepth > 0) vqParts.push('発掘の深さ +' + r.vineQuestDepth);
      rows.push(['巡る蔦のクエスト', r.vineQuests + ' 件達成' + (vqParts.length ? '（' + vqParts.join('・') + '）' : '')]);
    }
    if(bnCmp(r.flowers, BN_ZERO) > 0) rows.push(['咲いた花', '+' + fmt(r.flowers) + ' 輪']);
    if(r.beeGained > 0) rows.push(['蜂', '+' + fmt(r.beeGained) + ' 匹（今は ' + fmt(r.beeAfter) + ' 匹）']);
    if(bnCmp(r.beeHoney, BN_ZERO) > 0) rows.push(['蜂蜜', '+' + fmt(r.beeHoney) + ' 個（在庫に貯まった分）']);
    if(bnCmp(r.beePollinated, BN_ZERO) > 0) rows.push(['受粉した花', '+' + fmt(r.beePollinated) + ' 輪']);
    if(r.grovesMatured > 0) rows.push(['遠方の株', r.grovesMatured + ' 株が成熟したわ（種が戻る）']);
    if(r.plantsReturned > 0) rows.push(['区画の株', r.plantsReturned + ' 株が実りを終えたわ（同じ種類の種が ' + r.plantSeedsReturned + ' 個戻ってきた）']);
    if(r.passiveTick) SEED_TYPES.forEach(function(d){ var pv = Number(r.passiveTick[d.id]) || 0; if(pv > 0) rows.push(['時間経過の回収', d.short + ' +' + fmtPt(pv) + 'pt']); });
    if(r.passiveTickSp) SEED_TYPES.forEach(function(d){ var pv = Number(r.passiveTickSp[d.id]) || 0; if(pv > 0) rows.push(['時間経過の回収（特化）', d.short + ' +' + fmtPt(pv) + 'pt']); });
    if(r.fruitReady) rows.push(['果実', '実っているわ（収穫できる）']);
    var ul = $('offlineList');
    ul.innerHTML = '';
    rows.forEach(function(row){
      var li = document.createElement('li');
      var k = document.createElement('span'); k.className = 'ok'; k.textContent = row[0];
      var v = document.createElement('span'); v.className = 'ov'; v.textContent = row[1];
      li.appendChild(k); li.appendChild(v);
      ul.appendChild(li);
    });
  }
  function showOfflineReport(){
    if(!state.offlineReport) return;
    renderOfflineReport(state.offlineReport);
    openModal('offlineModal');
    var btn = $('offlineClose');
    if(btn && document.activeElement !== btn) btn.focus();
  }
  /* alpha.142: the taps the last beeAutoTapOffline call paid,
     read by applyOffline to count the auto-click channel's
     vine growth for the same step */
  var beeAutoTapOfflineTaps = 0;
  /* The offline half of beeAutoTap: the same accumulation as
     online (one tap per auto bee per 10 seconds, sped up by the
     auto fields), but the whole step's yield is computed as
     taps × the step's per-tap gain instead of looping tap by
     tap. The taps themselves pay no vine growth here; their
     growth is counted by applyOffline's per-step tending
     (alpha.142: growStepsBulk, at the live loop's per-tick
     cap), so the two channels compose exactly as online. */
  function beeAutoTapOffline(dt){
    beeAutoTapOfflineTaps = 0;
    var b = state.bee;
    if(!b) return BN_ZERO;
    var n = beeAllocCounts().auto;
    if(n <= 0) return BN_ZERO;
    /* No timer pull to settle offline either: the bees'
       duration discount (beeTimerDivisor) is read at each
       timer's start, so timers that begin during the offline
       settlement — replanted株's maturation, fresh ripening
       cycles — already carry it, and timers that were running
       when the player left keep the length fixed at their
       start, exactly as online. */
    /* alpha.77: same saturating accumulation as the online
       beeAutoTap (19-bees.js) — see the note there. */
    /* alpha.196: same auto-channel readers as the online
       beeAutoTap — the 安らぎの羽音-eased local variants and
       the 共鳴の羽音 jelly boost (identity at zero investment) */
    b.autoAcc = dblAddSat(b.autoAcc, n * 0.1 * beeFieldMult('auto') * beePassiveMultAuto() * spKindAutoMultCalm() * jellyAutoBoostMult() * dt);
    var taps = Math.floor(b.autoAcc);
    beeAutoTapOfflineTaps = Math.max(0, taps);
    if(taps <= 0) return BN_ZERO;
    b.autoAcc -= taps;
    /* alpha.83: same BN counters as the online beeAutoTap —
       taps is a finite double, converted with bnFromNumber. */
    state.clicks = bnAdd(state.clicks || BN_ZERO, bnFromNumber(taps));
    state.stats.totalClicks = bnAdd(state.stats.totalClicks || BN_ZERO, bnFromNumber(taps));
    return bnMulNum(clickGain(), taps);
  }
  /* Offline process OFF （設定の offlineEnabled）: instead of
     settling the absence, freeze it. Every absolute-time anchor
     the boot settles and the live loop read is shifted forward
     by the whole elapsed span, so the forest resumes exactly
     where it stopped: the soil's wall-clock anchor jumps to
     now, each株's maturation end (m) / production end (u) /
     next ripening (r) slide by the elapsed seconds, the garden
     fruit timer (fruit.nextAt) slides the same way, and so do
     the birds' distant groves (u). Relative accumulators (bee
     work, bird carrying) never read the wall clock across a
     load, so they need nothing. Because the shift lands BEFORE
     the boot's settlePlantFruits / settleExpiredPlants run,
     those settles see the frozen anchors and credit nothing
     for the absence — no ripening, no expiry, no seed return,
     no auto-replant. The caller saves immediately after, which
     advances savedAt to now: the frozen span is thereby removed
     from every future settlement, so turning the process back
     ON later never settles it retroactively. No offline report
     is generated while OFF. */
  function freezeOffline(loaded){
    if(!loaded || !loaded.savedAt) return;
    var now = Date.now();
    var elapsed = Math.floor((now - loaded.savedAt) / 1000);
    if(elapsed <= 0) return;
    var shift = elapsed * 1000;
    if(state.soil) state.soil.lastAt = now;
    if(state.humus) state.humus.lastAt = now;
    if(state.fruit){
      if(state.fruit.nextAt > 0) state.fruit.nextAt += shift;
      if(state.fruit.plants) state.fruit.plants.forEach(function(p){
        if(!p) return; /* alpha.218: an empty plot has no anchors */
        if(p.m > 0) p.m += shift;
        if(p.u > 0) p.u += shift;
        if(p.r > 0) p.r += shift;
      });
    }
    if(state.bird && state.bird.groves) state.bird.groves.forEach(function(g){ if(g.u > 0) g.u += shift; });
    /* bird-phase job timers freeze with everything else: a
       working bird's cycle start slides by the same span, so
       the frozen absence never advances a breed / craft cycle */
    if(state.bphase && Array.isArray(state.bphase.jobs)) state.bphase.jobs.forEach(function(j){ if(j && j.start > 0) j.start += shift; });
  }
  /* alpha.118: the "calculating" overlay for the boot-time
     settlement. The boot (39-init.js) shows it only when a
     report-producing settlement is about to run — the same
     conditions under which applyOffline builds a fresh report
     (a 60s+ absence, garden plants returned by the boot settle,
     or a time-based passive supply waiting), never for a frozen
     absence (the process is OFF) and never for the debug cost
     probe's dry run, which calls applyOffline directly and so
     never passes through the boot's show/hide at all. The boot
     defers the settlement past a paint so the crystal is
     actually seen, and hides the overlay in a finally, so it
     cannot outlive the settlement even if the settlement
     throws. The overlay itself is inert markup (index.html)
     with a pure-CSS floating crystal — see .calc-wrap in
     08-overlays.css. */
  function showOfflineCalc(){ var el = $('offlineCalc'); if(el) el.classList.add('open'); }
  function hideOfflineCalc(){ var el = $('offlineCalc'); if(el) el.classList.remove('open'); }
  function offlineCalcWanted(loaded){
    if(!loaded || !loaded.savedAt) return false;
    if(state.settings && state.settings.offlineEnabled === false) return false;
    var elapsed = Math.floor((Date.now() - loaded.savedAt) / 1000);
    if(elapsed >= 60) return true;
    if(bootPlantReturn && bootPlantReturn.plants > 0) return true;
    if(passiveTickTotal(bootPassiveTickGain) > 0) return true;
    return false;
  }
  function applyOffline(loaded){
    var pending = sanitizeOfflineReport(state.offlineReport);
    state.offlineReport = pending;
    var fresh = null;
    if(loaded && loaded.savedAt){
      var elapsed = Math.floor((Date.now() - loaded.savedAt) / 1000);
      if(elapsed > 0){
        /* alpha.102: the offline half of the real-time play
           clocks — the RAW elapsed seconds this settlement is
           computed from, added before the offline cap below
           trims what the absence earns (the cap never trims the
           clock). The frozen path (freezeOffline) settles
           nothing and adds nothing, and a cost dry run settles
           a discarded clone, so its addition dies with the
           clone.
           alpha.185: the addition itself waits for the first
           dew-making tap (playClockStarted, 06-state.js) — a
           never-tapped save's absences add nothing, so its
           total play time also reads 0 until the first tap.
           The settlement below is untouched: it runs exactly
           as before, only the clock stands still. This one
           gate covers the resume-gap path too, which reaches
           this function through settleResumeGap. */
        if(playClockStarted(state.stats)) state.stats.offlineSeconds = (state.stats.offlineSeconds || 0) + elapsed;
        /* soil deepens with the absence itself: the time wall runs
           on elapsed real time whether or not the spirits produced
           anything meanwhile (and it is not subject to the
           production offline cap — alpha.132: there is no depth
           cap either; the quadratic layer curve is the limit) */
        var soilBefore = soilLevel();
        soilSync();
        var soilGained = soilLevel() - soilBefore;
        /* alpha.133: the humus layer runs on the same wall
           clock and settles with the same absence. It is
           likewise outside the production offline cap: the
           quality is never left behind. alpha.137: this
           first pass decomposes the standing litter pool for
           the elapsed span (and feeds whatever consumption
           was banked before the absence); the absence's own
           bee work banks its consumption during the steps
           below, and a second pass after them (humusFeedBurst)
           settles that into the same report. */
        var humusBefore = state.humus ? (state.humus.total || 0) : 0;
        humusSync();
        var humusGained = (state.humus ? (state.humus.total || 0) : 0) - humusBefore;
        /* vine2 growth runs offline at the same effective rate as
           online (intended for this layer): the absence is counted
           with the game's usual offline cap, and only vine2.growth
           grows — web / woven stay untouched offline, as before.
           alpha.118: the settlement also runs the vine's work
           quests in full now (see vine2OfflineGrow); its quest
           summary joins the report below. */
        var vineQuestRes = null;
        if(elapsed > 0) vineQuestRes = vine2OfflineGrow(Math.min(elapsed, offlineCapSec()));
        /* the settlement below runs when the absence was long
           enough for dew OR anything at all moved meanwhile (the
           soil crossing a step is possible under 60s when the step
           was nearly done). Whether the settlement also produces
           a REPORT is a separate question, answered by reportOwed
           inside (alpha.187). */
        if(elapsed >= 60 || soilGained > 0 || humusGained > 0 || (bootPlantReturn && bootPlantReturn.plants > 0) || passiveTickTotal(bootPassiveTickGain) > 0){
          /* alpha.187: settling and reporting are separated. The
             block settles on any of the conditions above — a soil
             step crossed during a ten-second absence is real
             progress and is never thrown away — but a report is
             owed only for an absence of 60s or more. A short
             absence settles silently: its gains fold into the
             forest with no modal and nothing stored in
             state.offlineReport. (A pending report from an
             earlier long absence is untouched by this: it merges
             and re-shows on its own terms below, exactly as
             before.) */
          var reportOwed = elapsed >= 60;
          var segBefore = state.segments || 0;
          /* alpha.83: run.flowers is a BN — the before-value is
             kept as a BN copy and the report delta below is the
             BN difference (the beeHoney pattern). */
          var flowersBefore = state.run ? (state.run.flowers || BN_ZERO) : BN_ZERO;
          flowersBefore = { m: flowersBefore.m, e: flowersBefore.e };
          var capped = Math.min(elapsed, offlineCapSec());
          var gained = BN_ZERO;
          /* snapshot the bee garden before the simulation, so the
             report can carry the bee deltas */
          var beeSnap = (beeUnlocked() && state.bee) ? {
            bees: state.bee.bees || 0,
            honey: state.bee.honey || BN_ZERO,
            pollinated: state.bee.pollinated || BN_ZERO
          } : null;
          /* 蜜の加護 as a TIMED buff is excluded from the offline
             calculation: offering is a manual act and is never
             automated while away, so the blessing is treated as
             not running for the whole absence. (Buffs are
             session-only, so none is active at load anyway — this
             filter states the rule in code, so it still holds if
             that ever changes, e.g. if offering is automated one
             day.) In its place, the absence's dew as a whole —
             the auto channel and the bees' auto-click channel
             alike — carries the half-strength constant
             honeyOfflineMult() = (1 + offered)^0.39, applied as
             one fixed factor to every step below. */
          var keptBuffs = activeBuffs;
          activeBuffs = activeBuffs.filter(function(bf){ return !bf.honey; });
          var honeyOffMult = honeyOfflineMult();
          if(beeSnap){
            /* Bees work the absence in one-hour steps, inside the
               same frame as dew: the dew cap (8/24/72h, doubled by
               永眠の庭） × the offline rate. Each step first pays
               production at the boost carried into the step — auto
               production and the bees' auto-clicks as separate
               channels, since perSecond() never contains bee taps
               and the two can never double-count — then the bees
               grow and work, so the pollinated stock they build
               lifts production from the next step on. No offering
               happens: honey only accumulates in stock. */
            var effSec = capped * offlineRate();
            var remaining = effSec, stepIdx = 0;
            /* alpha.142: the vine tending's fractional carry —
               the spirit channel's expected count over a step
               need not come out a whole number of growSteps */
            var vineCarry = 0;
            while(remaining > 0){
              var stepSec = Math.min(3600, remaining);
              remaining -= stepSec;
              var stepDew = BN_ZERO;
              var sdps = perSecond();
              /* alpha.148: the old 精霊 specialized passive's
                 offline-only axis is ABOLISHED — spirit.pow now
                 lifts perSecond() itself (09-production), so
                 the offline settlement inherits it through
                 perSecond() exactly as online, and no offline-
                 only factor stands here any more. */
              if(bnCmp(sdps, BN_ZERO) > 0) stepDew = bnAdd(stepDew, bnMulNum(sdps, stepSec));
              stepDew = bnAdd(stepDew, beeAutoTapOffline(stepSec));
              /* the half-strength 蜜の加護 rides on the step's
                 whole dew — both channels together — as the one
                 constant fixed for the whole absence */
              if(honeyOffMult !== 1) stepDew = bnMulNum(stepDew, honeyOffMult);
              if(bnCmp(stepDew, BN_ZERO) > 0){ gainDew(stepDew); gained = bnAdd(gained, stepDew); }
              /* alpha.142: the vine tending runs at the ONLINE
                 rate inside the offline frame, spread across
                 the steps as before so flowers blooming
                 mid-absence join the unpollinated pool in time
                 for later steps. Two channels, composed exactly
                 as in the live loop: the spirits' tending
                 (expected min(3, spirit) steps a second, gated
                 on production just as the live loop gates it)
                 and the auto-click channel's growth (the taps
                 beeAutoTapOffline just paid for this step,
                 capped at the live loop's 6 steps per 250ms
                 tick). The old flat cap — 60 steps per absence,
                 however long — froze the flower cycle, and with
                 it the bees' consumption that is the humus
                 layer's whole supply, for any absence past 30
                 minutes, while the soil kept deepening on the
                 wall clock; the count is therefore applied in
                 bulk (growStepsBulk), never as a literal loop. */
              var stepGrow = Math.min(beeAutoTapOfflineTaps, Math.floor(24 * stepSec));
              if(bnCmp(sdps, BN_ZERO) > 0) stepGrow += Math.min(3, state.lv.spirit || 0) * stepSec;
              vineCarry += stepGrow;
              var vineWhole = Math.floor(vineCarry);
              vineCarry -= vineWhole;
              if(vineWhole > 0) growStepsBulk(vineWhole);
              beeGrow(stepSec);
              beeWork(stepSec);
              if(COST_DRYRUN) COST_DRY_STEPS++;
              stepIdx++;
            }
          }else{
            var dps = perSecond();
            if(bnCmp(dps, BN_ZERO) > 0){
              gained = bnFromLog10(bnLog10(dps) + Math.log10(capped * offlineRate()));
              if(bnCmp(gained, BN_ZERO) <= 0) gained = BN_ZERO;
              /* alpha.148: no offline-only spirit factor (see
                 the bee path above) — perSecond() carries it */
              /* the half-strength 蜜の加護， the same constant
                 as in the bee path above */
              if(honeyOffMult !== 1) gained = bnMulNum(gained, honeyOffMult);
            }
            if(bnCmp(gained, BN_ZERO) > 0){
              gainDew(gained);
              /* alpha.142: the spirits tended the vines at the
                 online rate over the counted span (cap × rate),
                 applied in bulk — the old flat cap of 60 steps
                 per absence froze the flower cycle for any
                 absence past 30 minutes (see the bee path). */
              growStepsBulk(Math.min(3, state.lv.spirit || 0) * capped * offlineRate());
            }
          }
          activeBuffs = keptBuffs;
          /* alpha.137: the absence's bee work banked its
             flower consumption in state.humus.consumed (the
             bee steps above run beeWork, which deposits it);
             feed it now — the flowers fell across the whole
             absence, so the fed litter decomposes for the
             absence's own span — and fold the gain into the
             report's humus figure. */
          humusFeedBurst(elapsed);
          humusGained = (state.humus ? (state.humus.total || 0) : 0) - humusBefore;
          var segGained = (state.segments || 0) - segBefore;
          /* alpha.225: the report's gained amounts (flowers /
             honey / pollinated) ride as BNs now, like dew — the
             alpha.79/83 readback as floored doubles saturating
             at DBL_MAX is retired for the report too. The stocks
             themselves were BN all along (alpha.79); only the
             report's display saturated, pinning a broken save's
             honey gain at exactly +1.80e308 while more had
             really arrived. Display only: the settlement and
             the stocks are untouched. */
          var repDiffBN = function(after, before){
            var d = bnSub(after || BN_ZERO, before || BN_ZERO);
            return bnCmp(d, BN_ZERO) > 0 ? bnFloor(d) : BN_ZERO;
          };
          var flowersGained = repDiffBN(state.run ? (state.run.flowers || BN_ZERO) : BN_ZERO, flowersBefore);
          var beeGained = beeSnap ? Math.max(0, Math.floor(state.bee.bees || 0) - Math.floor(beeSnap.bees)) : 0;
          var beeAfter = beeSnap ? Math.floor(state.bee.bees || 0) : 0;
          var beeHoney = beeSnap ? repDiffBN(state.bee.honey, beeSnap.honey) : BN_ZERO;
          var beePollinated = beeSnap ? repDiffBN(state.bee.pollinated, beeSnap.pollinated) : BN_ZERO;
          /* distant groves whose time ran out during the absence
             (birdWork returns their seeds on the next tick) */
          var grovesMatured = 0;
          if(state.bird && state.bird.groves){
            var nowMs = Date.now();
            state.bird.groves.forEach(function(g){ if(g.u <= nowMs) grovesMatured++; });
          }
          if(reportOwed && (bnCmp(gained, BN_ZERO) > 0 || soilGained > 0 || segGained > 0 || beeGained > 0 || bnCmp(beeHoney, BN_ZERO) > 0 || bnCmp(beePollinated, BN_ZERO) > 0 || (vineQuestRes && vineQuestRes.quests > 0) || (bootPlantReturn && bootPlantReturn.plants > 0) || passiveTickTotal(bootPassiveTickGain) > 0)){
            fresh = {
              at: Date.now(),
              elapsed: elapsed,
              counted: capped,
              capHours: offlineCapSec() / 3600,
              ratePct: Math.round(offlineRate() * 100),
              dew: { m: gained.m || 0, e: gained.e || 0 },
              soilBefore: soilBefore,
              soilAfter: soilLevel(),
              soilGained: soilGained,
              /* alpha.132: no cap remains; the field stays in the
                 report shape (sanitized, rendered nowhere) so old
                 pending reports keep parsing */
              soilCap: 0,
              soilFrac: state.soil ? (state.soil.frac || 0) : 0,
              soilShown: soilUnlocked(),
              humusGained: humusGained,
              humusAfter: state.humus ? (state.humus.total || 0) : 0,
              humusShown: soilUnlocked(),
              vineSteps: segGained,
              flowers: { m: flowersGained.m || 0, e: flowersGained.e || 0 },
              fruitReady: !!(typeof fruitUnlocked === 'function' && fruitUnlocked() && fruitReady()),
              grovesMatured: grovesMatured,
              plantsReturned: bootPlantReturn ? bootPlantReturn.plants : 0,
              plantSeedsReturned: bootPlantReturn ? bootPlantReturn.seeds : 0,
              passiveTick: bootPassiveTickGain || {},
              passiveTickSp: bootSpPassiveTickGain || {},
              beeGained: beeGained,
              beeAfter: beeAfter,
              beeHoney: { m: beeHoney.m || 0, e: beeHoney.e || 0 },
              beePollinated: { m: beePollinated.m || 0, e: beePollinated.e || 0 },
              beeShown: !!beeSnap,
              vineQuests: vineQuestRes ? vineQuestRes.quests : 0,
              vineQuestGrowth: vineQuestRes ? vineQuestRes.growth : 0,
              vineQuestCycleLog: vineQuestRes ? vineQuestRes.cycleLog : 0,
              vineQuestDepth: vineQuestRes ? vineQuestRes.depth : 0
            };
          }
        }
      }
    }
    if(fresh && pending){
      pending.elapsed += fresh.elapsed;
      pending.counted += fresh.counted;
      pending.dew = bnAdd(pending.dew, fresh.dew);
      pending.soilGained += fresh.soilGained;
      pending.soilAfter = fresh.soilAfter;
      pending.soilCap = fresh.soilCap;
      pending.soilFrac = fresh.soilFrac;
      pending.soilShown = pending.soilShown || fresh.soilShown;
      pending.humusGained = (pending.humusGained || 0) + (fresh.humusGained || 0);
      pending.humusAfter = fresh.humusAfter;
      pending.humusShown = pending.humusShown || fresh.humusShown;
      pending.vineSteps += fresh.vineSteps;
      pending.vineQuests = (pending.vineQuests || 0) + (fresh.vineQuests || 0);
      pending.vineQuestGrowth = Math.round(((pending.vineQuestGrowth || 0) + (fresh.vineQuestGrowth || 0)) * 10) / 10;
      pending.vineQuestCycleLog = (pending.vineQuestCycleLog || 0) + (fresh.vineQuestCycleLog || 0);
      pending.vineQuestDepth = (pending.vineQuestDepth || 0) + (fresh.vineQuestDepth || 0);
      pending.flowers = bnAdd(pending.flowers, fresh.flowers);
      pending.beeGained += fresh.beeGained;
      pending.beeAfter = fresh.beeAfter;
      pending.beeHoney = bnAdd(pending.beeHoney, fresh.beeHoney);
      pending.beePollinated = bnAdd(pending.beePollinated, fresh.beePollinated);
      pending.beeShown = pending.beeShown || fresh.beeShown;
      pending.fruitReady = pending.fruitReady || fresh.fruitReady;
      pending.grovesMatured += fresh.grovesMatured;
      pending.plantsReturned += fresh.plantsReturned;
      pending.plantSeedsReturned += fresh.plantSeedsReturned;
      if(fresh.passiveTick){
        if(!pending.passiveTick) pending.passiveTick = {};
        for(var ptk2 in fresh.passiveTick) pending.passiveTick[ptk2] = (pending.passiveTick[ptk2] || 0) + fresh.passiveTick[ptk2];
      }
      if(fresh.passiveTickSp){
        if(!pending.passiveTickSp) pending.passiveTickSp = {};
        for(var ptk3 in fresh.passiveTickSp) pending.passiveTickSp[ptk3] = (pending.passiveTickSp[ptk3] || 0) + fresh.passiveTickSp[ptk3];
      }
      pending.capHours = fresh.capHours;
      pending.ratePct = fresh.ratePct;
      pending.at = fresh.at;
      state.offlineReport = pending;
    }else if(fresh){
      state.offlineReport = fresh;
    }
    if(state.offlineReport){
      /* A dry run's report belongs to the discarded clone: never
         show it and never persist it. */
      if(!COST_DRYRUN){
        showOfflineReport();
        /* persist the report (and the gains) at once, so any reload
           before it is read brings the same report back */
        saveGame(true);
      }
    }
  }
  /* alpha.166: resume settlement — a long stall survived
     WITHOUT a reload (a phone tab minimised for an hour, a
     laptop slept with the page open) used to lose the whole
     span: the main loop clamps every tick's dt to 5s, so the
     stalled hours were granted as five seconds and nothing
     else ever settled them (the boot settlement only runs on
     a load). Now the tick that detects the stall hands the
     span to THIS file's settlement instead: the same
     applyOffline the boot runs, fed a synthetic loaded save
     whose savedAt is the moment the game was last alive, so
     the span is settled by exactly the boot's calculation —
     parity by construction, not by parallel code.
     The threshold follows the offline system's own existing
     line, no new number: applyOffline only builds its dew
     settlement (and report) for an absence of elapsed >= 60,
     and offlineCalcWanted uses the same elapsed >= 60 for a
     report-producing settlement. Below 60s a stall stays on
     the loop's pre-existing path (the 5s clamp), exactly as
     before; at 60s and over, the offline frame takes it.
     Double settlement is prevented by tiling: every tick
     advances lastTick to its own now before anything else,
     so each inter-tick interval is accounted exactly once —
     short intervals by the online tick, long ones by this
     settlement, whose anchor is the PREVIOUS tick (never
     overlapping the next interval, never re-reading savedAt).
     The detecting tick returns without running its body, so
     no clamped 5s grant rides on top of a settled span, and
     a throttled tick that fires mid-stall settles only its
     own interval the same way. The anchor is additionally
     raised to state.savedAt when that is later (a boot that
     settled and saved just before the page froze), at the
     cost of a sub-second under-grant in the opposite corner.
     After settling, the span is saved at once — applyOffline
     saves only when a report exists, so this call is
     unconditional: it stamps savedAt past the settled span,
     and a reload can never settle the same hours twice.
     The forced-ascension freeze (capFrozen) never reaches
     here: its early return in the loop re-anchors lastTick
     every tick, so a frozen span accumulates no gap at all.
     With the offline process OFF, the boot freezes the
     absence instead of settling it; the resume path mirrors
     that with the same freezeOffline, so the span grants
     nothing and stays frozen. */
  var RESUME_SETTLE_MIN_S = 60;
  function settleResumeGap(gapStart){
    var anchor = Math.max(gapStart, state.savedAt || 0);
    if(state.settings && state.settings.offlineEnabled === false){
      freezeOffline({ savedAt: anchor });
      saveGame(true);
      return;
    }
    /* the boot's own pre-settle sequence (39-init.js), in its
       order: ripening and expiry settle first (the expiry
       settle pays the span's time-based passive supply into
       the drain accumulators), configured plots refill, and
       the tallies are drained into the boot globals
       applyOffline reads — the live loop's per-second block
       runs the same settles afterwards and finds them done,
       and settlePassiveTicks' per-plant counters make the
       payment order-independent besides. */
    var now = Date.now();
    settlePlantFruits(now);
    bootPlantReturn = settleExpiredPlants(now, false);
    autoPlantConfigured(now);
    bootPassiveTickGain = drainPassiveTickGain();
    bootSpPassiveTickGain = drainSpPassiveTickGain();
    applyOffline({ savedAt: anchor });
    saveGame(true);
  }
  $('offlineClose').addEventListener('click', function(){
    state.offlineReport = null;
    closeModal('offlineModal');
    saveGame(true);
  });

  /* Migration: the ascpath discount nodes were removed from the tree
     (the requirement takes no discount anymore). Refund the cores any
     existing save spent on them — 3 for 還帰の近道， 10 for 還帰の古道，
     the prices they were bought at — and drop the stale keys. */
  function migrateTree(){
    var refund = 0;
    if(state.tree && state.tree.ascpath1){ refund += 3; delete state.tree.ascpath1; }
    if(state.tree && state.tree.ascpath2){ refund += 10; delete state.tree.ascpath2; }
    if(refund > 0) state.cores = (state.cores || 0) + refund;
    /* The event tree used to be a separate list tree bought into
       state.evtree; its nodes are now a branch of the ascension
       tree, so fold any purchases an older save made there into
       state.tree at equal standing (same nodes, same costs paid). */
    if(state.evtree && state.tree){
      for(var eid in state.evtree){ if(state.evtree[eid]) state.tree[eid] = true; }
    }
  }

