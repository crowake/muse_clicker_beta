"use strict";
  /* ================= vine2 random events (alpha.160) ======
     THE MERGED POOL (あけ's original design, restored): there
     is no vine event system any more. The vine events are
     ENTRIES in the one random-event pool (18-events.js) —
     they appear as orbs on the dew scheduler's interval and
     fire only when tapped, exactly like the dew events. The
     vine side's independent timer, its eventPower interval
     steps and the auto-fire path are all gone; the saved
     evtTimer / evtNext fields simply stop advancing.
     Pool membership still grows with vine2.eventPower (the
     event-direction repeatable quests feed it): at ep 10 the
     growth burst and the four reworked events join, at ep 30
     the timed buff joins. The old 'instant' dew grant is
     DELETED (it duplicated the dew bonus events outright),
     and the four beta.19 named events are REWORKED from
     "~10% copies of another kind" into timed SPEED boosts
     aimed at their own named systems （鳥の追い風 = bird work,
     大地の息吹 = the soil's two speeds, 実りを急ぐ露 = the
     orchard, 香りに集う = flower production + bee work).
     兆しの力 (evtBoost.sign) reaches every entry here at its
     gentle grade (evtSignFactor(false), cap +20%): growth
     amounts and buff excess scale by it, speed boosts take
     it as a duration factor. The family boosts re-point to
     their successor events (§6): song -> 鳥の追い風 and
     bloom -> 香りに集う, as saturating duration factors;
     sign's own family feeds the general factor above; dew
     keeps its beta.19 seat on the dew payout (bonusGain). */
  var VINE2_EVT_LINES = {
    burst: [
      '蔦が嬉しそうに伸びたわ。陽の当たり方がちょうど良かったのね。',
      '見て、蔦の先がぐんぐん進んでいく。今日は伸びる日みたい。',
      '根の方から力が湧いてきたみたい。蔦が一気に伸びたわ。'
    ],
    buff: [
      '森の空気が澄んで、巡りが軽くなった気がするわ。しばらく調子がいいはず。',
      '花の香りが庭いっぱいに広がったわ。この追い風、しばらく続くわよ。',
      '鳥の歌が重なって、庭全体のリズムが揃ったわ。今のうちに進めましょ。'
    ],
    tailwind: [
      '鳥たちが一斉に羽ばたいたわ。その追い風で、鳥たちの仕事が捗りそう。',
      '軽やかな風が止まり木を渡っていくわ。鳥たちが張り切ってるみたい。'
    ],
    soilbreath: [
      '土の中から、深い息吹が返ってきたわ。大地が目覚めるみたいに、土の巡りが速くなるはず。',
      '地の底で何かがうごめいたわ。土がよく働く時間の始まりね。'
    ],
    dewrush: [
      '露が実りを急かすように、果樹園の葉を濡らしていくわ。実りの巡りが速くなるはず。',
      '朝露の贈り物よ。果樹園全体が、少しだけせっかちになるわ。'
    ],
    gather: [
      '花の香りに誘われて、蜂たちが集まってきたわ。花も蜂も、しばらく捗るはず。',
      '甘い香りが庭に満ちていくわ。花開く音と羽音が重なって聞こえる。'
    ]
  };
  var VINE2_EVT_BUFF_LABEL = { prod:'生産の勢い', growth:'成長の勢い', quest:'巡りの追い風' };
  /* The pool entries this file contributes to the merged
     pool in 18-events.js. Built fresh at every pick, so the
     line is drawn at spawn time. Weights are the design's
     draft values; 18-events.js draws their total out of
     小さな恵み's weight, so the pool total never moves. */
  function vinePoolEventEntries(){
    if(typeof vineUnlocked !== 'function' || !vineUnlocked()) return [];
    var ep = vine2().eventPower || 0;
    var out = [];
    function ent(kind, name, glyph, w){
      out.push({ id:'v_' + kind, vine:true, vkind:kind, name:name, glyph:glyph, weight:w,
        line: pickLine(VINE2_EVT_LINES[kind] || VINE2_EVT_LINES.buff),
        apply:function(){ return vine2FireEvent(kind); } });
    }
    if(ep >= 10){
      ent('burst', '蔦の急成長', '🌱', 3);
      ent('tailwind', '鳥の追い風', '🐦', 2);
      ent('soilbreath', '大地の息吹', '🌍', 2);
      ent('dewrush', '実りを急ぐ露', '💦', 2);
      ent('gather', '香りに集う', '🌸', 2);
    }
    if(ep >= 30) ent('buff', '時限バフ', '🌀', 3);
    return out;
  }
  /* Fires one vine pool entry (called from the orb path in
     18-events.js — the toast and the spoken line belong to
     that path now; this function applies the effect, records
     the vine panel's event history and returns the result
     text the shared toast renders). */
  function vine2FireEvent(kind){
    var v2 = vine2();
    var ep = v2.eventPower || 0;
    var hi = ep >= 200;
    var signF = evtSignFactor(false);
    var text = '';
    if(kind === 'burst'){
      var bsecs = hi ? 600 : 300;
      var add = vine2GrowthRate(false) * bsecs * signF;
      v2.growth = bnAdd(v2.growth || BN_ZERO, bnFromNumber(add));
      text = '蔦がぐんと伸びた（+' + (Math.round(add * 10) / 10) + 'm）';
    }else if(kind === 'tailwind'){
      var tdur = Math.round(120 * signF * (1 + evtBoostSat('song', 0.2)));
      evtSpeedStart('bird', 2, tdur, '鳥の追い風：鳥の仕事の速度');
      text = '鳥の仕事が速くなった（×2・' + tdur + '秒）';
    }else if(kind === 'soilbreath'){
      var sdur = Math.round(120 * signF * (1 + evtBoostSat('soil', 0.2)));
      evtSpeedStart('soil', 2, sdur, '大地の息吹：土壌の速度');
      text = '土壌の巡りが速くなった（×2・' + sdur + '秒）';
    }else if(kind === 'dewrush'){
      /* alpha.160 adjustment （あけ confirmed, 2026-12-07): the
         dew boost's seat moved here from the dew bonuses'
         payout — 露の雫 (the event) was reworked INTO this
         event, so its family's boost follows the lineage and
         lands on this duration, in the same saturating shape
         as song -> 鳥の追い風 (cap +20%). Banked dew stock
         from existing saves applies here unchanged. */
      var ddur = Math.round(120 * signF * (1 + evtBoostSat('dew', 0.2)));
      evtSpeedStart('orchard', 1.5, ddur, '実りを急ぐ露：果樹園の速度');
      text = '果樹園の巡りが速くなった（×1.5・' + ddur + '秒）';
    }else if(kind === 'gather'){
      var gdur = Math.round(120 * signF * (1 + evtBoostSat('bloom', 0.2)));
      evtSpeedStart('bloombee', 1.5, gdur, '香りに集う：花の生産と蜂の仕事');
      text = '花の生産と蜂の仕事が速くなった（×1.5・' + gdur + '秒）';
    }else{
      kind = 'buff';
      var specs = [
        { kind:'prod', mult: hi ? 3 : 2, dur: 120 },
        { kind:'growth', mult: hi ? 4 : 3, dur: 180 },
        { kind:'quest', mult: hi ? 3 : 2, dur: 180 }
      ];
      var sp = specs[Math.floor(Math.random() * specs.length)];
      var dur = hi ? Math.round(sp.dur * 1.5) : sp.dur;
      /* sign lifts the buff's EXCESS over x1 at its gentle
         grade — the multiplier itself is never sign-scaled
         outright, and the single evtBuff slot still replaces
         (never stacks) as before */
      var bmult = 1 + (sp.mult - 1) * signF;
      v2.evtBuff = { kind: sp.kind, mult: bmult, until: Date.now() + dur * 1000 };
      text = VINE2_EVT_BUFF_LABEL[sp.kind] + ' ×' + (Math.round(bmult * 100) / 100) + '（' + dur + '秒）';
    }
    if(!Array.isArray(v2.evtHistory)) v2.evtHistory = [];
    v2.evtHistory.unshift({ kind: kind, text: text });
    if(v2.evtHistory.length > 5) v2.evtHistory.length = 5;
    vine2Sig = '';
    return text;
  }
  function vine2Tick(dt){
    if(!vineUnlocked() || !(dt > 0)) return;
    var v2 = vine2();
    v2BatchBegin();
    vine2TapSync();
    /* the current main quest's one-time auto-check attempt
       (beta.11): fires only at the moment the quest becomes
       available — this call covers mq1 at the phase's start;
       later mains are attempted by vine2CompleteQuest at their
       unlock moment. autoTried makes every later call a no-op,
       so a main the player unchecked is never re-checked. */
    vine2TryAutoCheckMain();
    v2.growth = bnAdd(v2.growth || BN_ZERO, bnFromNumber(vine2GrowthRate(false) * dt));
    var qm = vine2QuestMult();
    for(var i = 0; i < VINE_QUESTS.length; i++){
      var q = VINE_QUESTS[i];
      var s = v2.quests && v2.quests[q.id];
      /* beta.15: for framed repeatables this is true only for
         the frame's selected load — the family's other tiers
         stay frozen with their prog kept, however long the
         frame runs on another load */
      if(!vine2QuestActive(q)) continue;
      /* a repeatable whose tier is still locked by main-quest
         progress does not advance at all (its check state, ratio,
         prog and count stay exactly as they are until it opens) */
      if(vine2TierLocked(q)) continue;
      if(q.reqType === 'grow'){
        if(bnCmp(vine2TotalBN(), bnFromNumber(vine2ReqOf(q))) >= 0) vine2CompleteQuest(q);
      }else{
        var effStrands = vine2QuestStrands(q.id);
        /* beta.58: main quests convert received strands into
           progress at VINE2_MAIN_PROG_MULT (see 27-vine2.js).
           alpha.91: strands and progress are BN now — the
           increment composes in log space (bnMulNum), so a
           strand total past the double ceiling advances the
           quest instead of overflowing into the old
           Infinity >= requirement accident. A progress that
           still holds a plain number (a state materialised
           this session, a pre-alpha.91 save mid-flight) is
           lifted through toBN first; sanitize converts on
           load. */
        if(bnCmp(effStrands, BN_ZERO) > 0){
          var inflow = bnMulNum(effStrands, dt * qm * (q.kind === 'main' ? VINE2_MAIN_PROG_MULT : 1));
          /* alpha.215: a REPEATABLE's inflow is divided by the
             minimum completion time (vine2CapRepeatInflow) —
             one round takes at least VINE2_REPEAT_MIN_SECONDS
             of inflow, however large the strand stock grows,
             so the progress bar visibly fills over the minute
             instead of the quest refiring every tick. The
             divided-away share is not credited anywhere (the
             strands are a share, never consumed), the same
             discard philosophy as the completion overflow
             below. */
          s.prog = bnAdd(toBN(s.prog), vine2CapRepeatInflow(q, inflow, dt));
        }
        if(bnCmp(toBN(s.prog), bnFromNumber(vine2ReqOf(q))) >= 0){
          /* At most ONE completion per quest per tick, for every
             quest kind. Any overflow past the requirement is
             discarded (vine2CompleteQuest resets a repeatable's
             prog to 0) and never carried into the next round:
             the old carry-over let one huge tick refire a
             low-tier repeatable thousands of times, and its
             growth rewards compounded the strand total within
             the same tick — a runaway feedback loop. */
          vine2CompleteQuest(q);
        }
      }
    }
    /* weight shares are computed from the live strand total on
       every tick, so there is no stored allocation to clamp when
       the total changes — the split simply follows it */
    /* alpha.160: no vine event tick any more — the vine events
       live in the merged pool on the dew scheduler (18-events.js)
       and never fire from here. Events never fire offline either
       (the settlement below does not call any event path). */
    /* STAGE 3: the roots survey the soil while the phase is live */
    digTick(dt);
    vine2CheckMilestones();
    v2BatchEnd();
  }
  /* alpha.121: the offline work settlement, rebuilt to match
     the online processing BY CALCULATION （あけ's decision
     2026-12-04: the online processing is the spec — the
     offline settlement must land where the online one lands).
     The parity measurement behind the decision (2026-12-04)
     showed alpha.120's hour-frozen settlement overshooting
     the online result by up to x33 on active saves: online, a
     quest completes at most once per nominal tick (dt =
     0.25s, 14,400 ticks an hour), the completing tick's
     overflow is discarded, and every reward lands the moment
     it is earned, so strands and multipliers compound inside
     the hour. alpha.120 froze the supply for the whole hour
     and carried overflow across rounds — a different game in
     both directions.
     The settlement now walks the absence in SEGMENTS of at
     most VINE2_OFFLINE_SEG_TICKS nominal ticks (60s), and
     inside a segment settles each quest in the tick's own
     order with the tick's own arithmetic, in closed form:
     - the quest multiplier is read once per segment (the
       tick reads it once per tick);
     - a work quest's per-tick inflow is its strand share
       read live at its turn — completions banked by earlier
       quests in the same segment already grow it, as they do
       inside a tick;
     - a repeatable's completions over the segment follow the
       tick recurrence exactly (add the inflow, complete
       once, discard the overflow) — solved in closed form,
       never iterated round by round, and banked in aggregate
       with every per-completion add applied N times at once;
     - a main / one-time quest completes through the real
       vine2CompleteQuest at its calculated completion tick:
       the segment ends there, so the next segment re-reads
       participation, weights and tier gates in the new
       state, as the following tick would;
     - roots1 （根を伸ばす） keeps real completions (its
       requirement climbs with its own count and its growth
       grant is priced by the current depth), jumping between
       completions in closed form;
     - grow-type quests judge against the live total at each
       segment boundary.
     What stays approximated, and which way it leans:
     - within a segment a quest's inflow is frozen at its
       turn's strand count, so the growth its own completions
       bank during the segment only feeds its inflow from the
       next segment (online: from the next tick) — the
       offline side lags by at most one segment (60s) of
       compounding;
     - quests after a completing main in the segment's order
       settle their completion tick at the pre-completion
       shares (online: post-completion) — one tick's worth;
     - the rewardPow family's own multiplier is evaluated at
       the segment's midpoint (its completions move it as
       they bank); other quests read it at their turn, as the
       tick reads it at each completion.
     Events still never fire offline, and the excavation now
     converts its finds at the online rate beside the work
     (digOfflineSettle, 29-dig.js).
     The one remaining iteration is roots1's real completions;
     the valve below counts ONLY those calls and is a true
     emergency bound — roots1's ladder makes its completion
     count grow like the square root of the work done, so
     real-play saves stay far under it at any absence the
     offline cap allows (72h). A trip leaves roots1's
     progress as it stands and rides the settlement's result
     so verification can prove the valve stays shut in real
     play. */
  var VINE2_OFFLINE_SEG_TICKS = 240; /* nominal ticks per segment (60s) */
  var VINE2_OFFLINE_ROOTS_GUARD = 4000000; /* real roots1 completions per settlement — emergency valve */
  var v2OfflineRounds = 0, v2OfflineGuardTrips = 0, v2OfflineRootsCalls = 0;
  /* alpha.152: the base growth the settlement has landed so
     far, accumulated per segment (see vine2OfflineSegment) —
     vine2OfflineGrow subtracts it from the growth delta to
     price the report's quest-reward growth, the role the old
     single up-front addition's baseRate x sec term played */
  var v2OfflineBaseLanded = null;
  /* The smallest q in [1, maxQ] with den * q >= num (both
     BN), given den * maxQ >= num. Log-space estimate,
     corrected exactly against BN comparisons. */
  function v2OffCeilDiv(num, den, maxQ){
    var q = Math.ceil(Math.pow(10, bnLog10(num) - bnLog10(den)));
    if(!(q >= 1)) q = 1;
    if(q > maxQ) q = maxQ;
    var guard = 0;
    while(q < maxQ && bnCmp(bnMulNum(den, q), num) < 0 && guard++ < 8) q++;
    while(q > 1 && bnCmp(bnMulNum(den, q - 1), num) >= 0 && guard++ < 16) q--;
    return q;
  }
  /* The tick recurrence of one repeatable over T ticks with
     a frozen per-tick inflow, in closed form: each tick adds
     the inflow; on reaching the requirement the quest
     completes ONCE and its progress resets to zero (the
     completing tick's overflow is discarded, exactly as the
     tick discards it). Returns { n, prog }: the completion
     count and the kept remainder. */
  function v2OffRepeatSpan(prog, inflow, reqBN, T){
    var p = toBN(prog);
    var n = 0;
    if(!(T > 0)) return { n:0, prog:p };
    if(bnCmp(p, reqBN) >= 0){
      /* a kept over-requirement progress completes on the
         first tick (the tick adds, then judges) */
      n = 1; p = BN_ZERO; T -= 1;
      if(T <= 0) return { n:n, prog:p };
    }
    if(bnCmp(inflow, BN_ZERO) <= 0) return { n:n, prog:p };
    var need = bnSub(reqBN, p);
    if(bnCmp(bnMulNum(inflow, T), need) < 0) return { n:n, prog:bnAdd(p, bnMulNum(inflow, T)) };
    var k1 = v2OffCeilDiv(need, inflow, T);
    n += 1; T -= k1; p = BN_ZERO;
    if(T <= 0) return { n:n, prog:p };
    if(bnCmp(bnMulNum(inflow, T), reqBN) < 0) return { n:n, prog:bnMulNum(inflow, T) };
    var k = v2OffCeilDiv(reqBN, inflow, T);
    n += Math.floor(T / k);
    return { n:n, prog:bnMulNum(inflow, T % k) };
  }
  /* N completions of one repeatable, banked at once:
     vine2CompleteQuest's repeatable path with every
     per-completion add applied N times. rm is the reward
     multiplier read at the quest's turn (the caller passes
     the midpoint value for the rewardPow family itself).
     The batch entry carries the segment's totals in the same
     (definition, unscaled) fields v2QuestNotify banks per
     completion, so the summary toast totals are unchanged. */
  function vine2OfflineBankRepeat(q, s, N, rm){
    if(!(N > 0)) return;
    var v2 = vine2();
    var r = q.reward || {};
    /* alpha.215: the capstone's rm exemption is gone online
       (see vine2CompleteQuest), so the bank applies the same
       rm to it here — offline must land where online lands */
    var effRm = rm;
    if(r.growth) v2.growth = bnAdd(v2.growth || BN_ZERO, bnFromNumber(r.growth * effRm * N));
    if(r.envLog){
      if(q.layer) vine2ApplyEnvRewardN(q.layer, r.envLog * effRm, N);
      else v2.envLog = (v2.envLog || 0) + r.envLog * effRm * N;
    }
    if(r.selfPow) v2.selfPow = (v2.selfPow || 0) + r.selfPow * effRm * N;
    if(r.questPow) v2.questPow = (v2.questPow || 0) + r.questPow * effRm * N;
    if(r.retPow) v2.retPow = (v2.retPow || 0) + r.retPow * effRm * N;
    if(r.rewardPow) v2.rewardPow = (v2.rewardPow || 0) + r.rewardPow * effRm * N;
    if(r.eventPower) v2.eventPower = (v2.eventPower || 0) + r.eventPower * effRm * N;
    if(r.evtBoost){
      if(!v2.evtBoost || typeof v2.evtBoost !== 'object') v2.evtBoost = {};
      for(var bk in r.evtBoost) v2.evtBoost[bk] = (Number(v2.evtBoost[bk]) || 0) + r.evtBoost[bk] * effRm * N;
    }
    /* alpha.215: the capstone's grants bank into the cycle
       bucket, as the online completion path banks them */
    if(r.cycleLog){
      if(q.dir === 'cycle') v2.cycleLogCyc = (v2.cycleLogCyc || 0) + r.cycleLog * effRm * N;
      else v2.cycleLog = (v2.cycleLog || 0) + r.cycleLog * effRm * N;
    }
    if(r.cycleTurn) v2.cycleTurns = (v2.cycleTurns || 0) + r.cycleTurn * N;
    s.count = (s.count || 0) + N;
    v2OfflineRounds += N;
    if(v2BatchDepth > 0 && v2BatchQuests && v2FindNotifyOn()){
      v2BatchQuests.push({ name:q.name, growth:(r.growth || 0) * N, cycleLog:(q.dir === 'cycle' ? (r.cycleLog || 0) * effRm : (r.cycleLog || 0)) * N, depth:(r.depth || 0) * N });
    }
    vine2CheckMilestones();
  }
  /* roots1 （根を伸ばす）, settled with real completions: its
     requirement climbs with its own count and its growth
     grant is priced by the current depth, so neither can be
     aggregated — but the ticks BETWEEN completions still
     jump in closed form. */
  function vine2OfflineRoots(q, s, inflow, T){
    var left = T;
    while(left > 0){
      if(v2OfflineRootsCalls >= VINE2_OFFLINE_ROOTS_GUARD){ v2OfflineGuardTrips++; return; }
      var reqBN = bnFromNumber(vine2ReqOf(q));
      var p = toBN(s.prog);
      if(bnCmp(p, reqBN) >= 0){
        vine2CompleteQuest(q);
        v2OfflineRounds++;
        v2OfflineRootsCalls++;
        left -= 1;
        continue;
      }
      if(bnCmp(inflow, BN_ZERO) <= 0) return;
      var need = bnSub(reqBN, p);
      if(bnCmp(bnMulNum(inflow, left), need) < 0){ s.prog = bnAdd(p, bnMulNum(inflow, left)); return; }
      var k = v2OffCeilDiv(need, inflow, left);
      s.prog = bnAdd(p, bnMulNum(inflow, k));
      left -= k;
      vine2CompleteQuest(q);
      v2OfflineRounds++;
      v2OfflineRootsCalls++;
    }
  }
  /* One segment of the work settlement: up to
     VINE2_OFFLINE_SEG_TICKS nominal ticks. Returns the
     ticks consumed — fewer than asked when a main /
     one-time quest completed mid-segment (the segment ends
     at that tick), zero when a grow-type quest completed at
     its boundary. */
  function vine2OfflineSegment(T){
    var v2 = vine2();
    var gi, gq;
    for(gi = 0; gi < VINE_QUESTS.length; gi++){
      gq = VINE_QUESTS[gi];
      if(gq.reqType !== 'grow') continue;
      if(!vine2QuestActive(gq) || vine2TierLocked(gq)) continue;
      if(bnCmp(vine2TotalBN(), bnFromNumber(vine2ReqOf(gq))) >= 0){ vine2CompleteQuest(gq); return 0; }
    }
    var qm = vine2QuestMult();
    /* plan: at the segment's start, the earliest main /
       one-time completion tick (the inflow there is the
       planning value; the settle pass re-reads each quest's
       inflow at its turn) */
    var jobs = [];
    var earliest = Infinity, earliestJob = null;
    for(var i = 0; i < VINE_QUESTS.length; i++){
      var q = VINE_QUESTS[i];
      if(q.reqType === 'grow') continue;
      if(!vine2QuestActive(q)) continue;
      if(vine2TierLocked(q)) continue;
      var s = v2.quests && v2.quests[q.id];
      if(!s) continue;
      var strands = vine2QuestStrands(q.id);
      var a = bnCmp(strands, BN_ZERO) > 0
        ? bnMulNum(strands, 0.25 * qm * (q.kind === 'main' ? VINE2_MAIN_PROG_MULT : 1))
        : BN_ZERO;
      /* alpha.215: the repeatable division applies here too —
         the settlement solves the tick recurrence, so it must
         solve it with the tick's capped inflow */
      a = vine2CapRepeatInflow(q, a, 0.25);
      var job = { q:q, s:s, a:a, k1:Infinity };
      if(q.kind !== 'repeat'){
        var reqBN0 = bnFromNumber(vine2ReqOf(q));
        var p0 = toBN(s.prog);
        if(bnCmp(p0, reqBN0) >= 0) job.k1 = 1;
        else if(bnCmp(a, BN_ZERO) > 0){
          var need0 = bnSub(reqBN0, p0);
          if(bnCmp(bnMulNum(a, T), need0) >= 0) job.k1 = v2OffCeilDiv(need0, a, T);
        }
        if(job.k1 < earliest){ earliest = job.k1; earliestJob = job; }
      }
      jobs.push(job);
    }
    var segTicks = (earliest === Infinity) ? T : Math.min(T, earliest);
    /* alpha.152: the base growth for this segment's ticks
       lands HERE — at the segment's start, at the offline
       rate read now — not as one addition for the whole span
       up front (the pre-alpha.152 shape). Online, the growth
       accrues tick by tick and the work runs on the total as
       it stands at each tick; surveying the whole span at the
       post-growth count ran the settlement's quest progress
       ahead of the online trajectory by up to the span's
       whole base growth (measured on a young save: a 24h
       settlement completed a main quest the online drive of
       the same span did not reach). Landing per segment puts
       the growth on the settlement's own 60s grain, the same
       grain every other channel here already accepts, and
       the rate is re-read per segment, so a selfPow banked
       mid-absence lifts the rest of the span's growth as the
       next tick's would. The grow-type judgement above still
       reads the total as the previous segment left it — the
       boundary convention is unchanged. */
    var bgRate = vine2GrowthRate(true);
    if(bgRate > 0 && segTicks > 0){
      var bgAdd = bnFromNumber(bgRate * segTicks * 0.25);
      v2.growth = bnAdd(v2.growth || BN_ZERO, bgAdd);
      v2OfflineBaseLanded = bnAdd(v2OfflineBaseLanded || BN_ZERO, bgAdd);
    }
    /* settle, in the tick's quest order */
    for(var j = 0; j < jobs.length; j++){
      var jb = jobs[j], qq = jb.q, ss = jb.s;
      var strandsNow = vine2QuestStrands(qq.id);
      var aNow = bnCmp(strandsNow, BN_ZERO) > 0
        ? bnMulNum(strandsNow, 0.25 * qm * (qq.kind === 'main' ? VINE2_MAIN_PROG_MULT : 1))
        : BN_ZERO;
      /* alpha.215: capped for repeatables, as in the plan pass
         above — roots1's closed-form jumps below inherit the
         cap through this same per-tick inflow (its cap is read
         at the segment's standing requirement; the requirement
         only grows with its own count, so the segment's cap is
         the conservative side, the same one-segment lag the
         settlement already accepts for strand reads) */
      aNow = vine2CapRepeatInflow(qq, aNow, 0.25);
      if(qq.id === 'roots1'){ vine2OfflineRoots(qq, ss, aNow, segTicks); continue; }
      if(qq.kind === 'repeat'){
        var span = v2OffRepeatSpan(ss.prog, aNow, bnFromNumber(vine2ReqOf(qq)), segTicks);
        if(span.n > 0){
          var rm = vine2RewardMult();
          if(qq.reward && qq.reward.rewardPow){
            /* the family's own completions move the reward
               multiplier as they bank — read it at the
               segment's midpoint instead of its start */
            var midX = Math.max(0, (v2.rewardPow || 0) + 0.5 * span.n * qq.reward.rewardPow * rm);
            rm = 1 + midX / (1 + midX / VINE2_REWARD_CAP);
          }
          vine2OfflineBankRepeat(qq, ss, span.n, rm);
        }
        ss.prog = span.prog;
        ss.cd = 0;
        continue;
      }
      if(jb === earliestJob) continue; /* completes below, through the real path */
      ss.prog = bnAdd(toBN(ss.prog), bnMulNum(aNow, segTicks));
    }
    if(earliestJob) vine2CompleteQuest(earliestJob.q);
    vine2CheckMilestones();
    return segTicks;
  }
  function vine2OfflineWorkStep(dt){
    var ticksLeft = Math.round(dt / 0.25);
    /* segments consume at least one tick each, except a
       grow-type completion, which consumes none but advances
       the state — the iteration bound below is the pure
       emergency stop for a state that somehow never advances */
    var guard = ticksLeft + 4096;
    while(ticksLeft > 0){
      if(guard-- <= 0){ v2OfflineGuardTrips++; break; }
      var used = vine2OfflineSegment(Math.min(VINE2_OFFLINE_SEG_TICKS, ticksLeft));
      if(used > 0) ticksLeft -= used;
    }
  }
  function vine2OfflineGrow(sec){
    if(!vineUnlocked() || !(sec > 0)) return null;
    var v2 = vine2();
    /* alpha.118: the offline settlement now settles the work
       quests in full, on the bee path's shape — a finite loop
       of chunks of at most one hour (36-offline.js), re-reading
       the live state every chunk, so a main completed in one
       chunk unlocks (and auto-checks) the next main for the
       chunks after it, a tier gate lifted mid-absence starts
       paying out, and questPow banked early lifts the quest
       rate of the rest. The whole settlement stays ONE batching
       unit, so every completion lands in the single summary
       toast at the end.
       One part deliberately keeps its pre-alpha.118 shape:
       - events never fire offline (unchanged rule).
       alpha.152: the base growth no longer lands as one
       addition up front. It lands per segment inside the
       work step (see vine2OfflineSegment), at the offline
       rate re-read per segment — the online trajectory's
       shape at the settlement's 60s grain. The excavation
       survey below still reads the live strand count after
       each chunk's work step; it now sees the growth through
       that chunk (base + quest-banked) instead of the whole
       span's base growth from the first chunk — the online
       direction, as the survey accrues per tick online at
       the count standing at that tick.
       alpha.121: each chunk's work step now reproduces the
       nominal online tick processing of its hour by
       calculation (see vine2OfflineWorkStep above) — the
       loop's shape is unchanged, only the step's insides
       moved, and the excavation beside it converts its finds
       at the online rate (digOfflineSettle).
       Returns the quest summary the offline report renders
       ({ quests, growth, cycleLog, depth }) or null when no
       quest completed. The extra guardTrips field is not
       rendered; it lets verification prove the work step's
       safety valves never trip in real play. */
    v2OfflineRounds = 0;
    v2OfflineGuardTrips = 0;
    v2OfflineRootsCalls = 0;
    v2OfflineBaseLanded = BN_ZERO;
    var growthBefore = { m: (v2.growth || BN_ZERO).m || 0, e: (v2.growth || BN_ZERO).e || 0 };
    var doneBefore = vine2DoneCount();
    /* alpha.215: the report's cycle gain is the RAW gain over
       both buckets (the base bucket and the cycle bucket) —
       the saturation lives in the production read, not in
       what the wheel banked while away */
    var cycleBefore = (v2.cycleLog || 0) + (v2.cycleLogCyc || 0);
    var depthBefore = digDepth();
    var hitsBefore = v2.milestonesHit || 0;
    v2BatchBegin();
    vine2TapSync();
    /* the current main's one-time auto-check attempt, as the
       tick makes it (a no-op once attempted, as there) */
    vine2TryAutoCheckMain();
    /* alpha.152: no up-front base-growth addition any more —
       the work step lands it per segment (see
       vine2OfflineSegment), tracked in v2OfflineBaseLanded */
    var remaining = sec;
    while(remaining > 0){
      var chunk = Math.min(3600, remaining);
      remaining -= chunk;
      vine2OfflineWorkStep(chunk);
      /* STAGE 3: excavation also surveys offline, over the same
         capped span the caller already applied (provisional) —
         now accrued chunk by chunk beside the work, so finds
         land inside the same batch. alpha.121: the chunk's
         finds convert at the online rate (50 per nominal
         tick), not just the accrual call's own 50 */
      digOfflineSettle(chunk);
      vine2CheckMilestones();
    }
    v2BatchEnd();
    var completions = vine2DoneCount() - doneBefore;
    if(completions <= 0) return null;
    /* the growth the completions themselves paid: the growth
       delta minus the base growth the segments landed (alpha.152:
       v2OfflineBaseLanded, accumulated per segment) and minus any
       milestone fallback (+500 m per milestone whose skill
       pool was empty — that growth is the milestone's, not a
       quest reward). Milestones consumed by a pending choice
       are not counted in milestonesHit until the player picks,
       so the hit delta is exactly the fallback count. */
    var rewardGrowth = bnSub(v2.growth || BN_ZERO, growthBefore);
    if(v2OfflineBaseLanded && bnCmp(v2OfflineBaseLanded, BN_ZERO) > 0) rewardGrowth = bnSub(rewardGrowth, v2OfflineBaseLanded);
    var fallback = (v2.milestonesHit || 0) - hitsBefore;
    if(fallback > 0) rewardGrowth = bnSub(rewardGrowth, bnFromNumber(500 * fallback));
    var rgNum = bnNumCapped(rewardGrowth, 1e15);
    if(!(rgNum > 0)) rgNum = 0;
    return {
      quests: completions,
      growth: Math.round(rgNum * 10) / 10,
      cycleLog: Math.max(0, ((v2.cycleLog || 0) + (v2.cycleLogCyc || 0)) - cycleBefore),
      depth: Math.max(0, digDepth() - depthBefore),
      guardTrips: v2OfflineGuardTrips
    };
  }
  function vine2DoneCount(){
    var n = 0, qs = vine2().quests || {};
    for(var id in qs){ if(!qs[id]) continue; n += (qs[id].count || 0); if(qs[id].st === 'done') n += 1; }
    return n;
  }
  /* ---- vine2 panel rendering (inside the vine card) ---- */
  var vine2Sig = '';
  /* alpha.126: the panel builds into three persistent parts —
     head (title / summary / running strip / buff line / skill
     choosers), tab body (the selected quest list), foot (event
     history / owned skills / records) — and each part's
     innerHTML is reassigned only when that part's string
     actually changed. A subtab switch therefore rebuilds the
     quest list alone: the common parts keep their DOM nodes,
     so a pending skill choice or the running strip is never
     disturbed by switching. The caches hold the last string
     assigned to each part (null = nothing assigned yet). */
  var vine2HeadHtml = null, vine2BodyHtml = null, vine2FootHtml = null;
  /* beta.25: full-rebuild throttle for this panel. The sig check
     in renderVine2 still decides WHAT changed; this timestamp
     decides WHEN the automatic path (the 250ms refresh loop) may
     act on it — at most one full rebuild per 1000ms. A throttled
     skip deliberately leaves vine2Sig stale, so the next allowed
     pass rebuilds from the latest state. Renders driven by the
     player's own actions (the vine card's data-v2act controls,
     opening the vine panel) pass force through renderVine and
     rebuild immediately, exactly as before. Display only: no
     game value, progression or save shape changes. */
  var vine2LastBuildAt = 0;
  /* beta.20: display-only number shaping for the vine2 panel.
     Below 10000 the historical rendering is kept exactly (one
     decimal for lengths / progress, plain integers for counts);
     at 10000 and above the value goes through the game's own
     fmt(), so a growing digit count can no longer stretch the
     string and re-wrap the line it sits on. No game value,
     rounding of state, or behaviour changes — display only. */
  function v2Num(x){ x = Number(x) || 0; return Math.abs(x) >= 10000 ? fmt(x) : String(Math.floor(x * 10) / 10); }
  function v2Int(x){ x = Number(x) || 0; return Math.abs(x) >= 10000 ? fmt(x) : String(Math.floor(x)); }
  /* alpha.91: the BN-fed siblings of v2Num / v2Int, for the
     quantities that arrive as BigNumbers now (total length,
     strand count, quest progress). Below 10000 the value reads
     back as the exact double the historical rendering used, so
     the string is byte-identical; at and past it the BN goes
     straight through fmt, which renders finite at any magnitude
     (和風 units, then exponent form) instead of the Infinity
     the old Number() coercion produced past the double
     ceiling. */
  function v2NumBN(b){
    b = toBN(b);
    if(bnCmp(b, bnFromNumber(10000)) < 0) return v2Num(bnNumCapped(b, 1e15));
    return fmt(b);
  }
  function v2IntBN(b){
    /* alpha.203: the value is floored FIRST and the floored
       integer is what prints. The old body read the BN back as
       a double unfloored: the m x 10^e readback carries float
       dust (112.99999999999999), so an exactly integer count
       could floor one short (113 strands printing as 112) and
       a fractional share （約 N 本） was floored off its dusty
       readback instead of its true value. Below 10000 the
       floored BN's readback sits within a hair of the exact
       integer, so Math.round restores it digit for digit; at
       and past it the floored BN goes through fmt as before.
       Strings that were already correct are byte-identical. */
    b = bnFloor(toBN(b));
    if(bnCmp(b, bnFromNumber(10000)) < 0) return String(Math.round(bnNumCapped(b, 1e15)));
    return fmt(b);
  }
  /* alpha.91: min(progress, requirement) as a BN, for the
     progress readouts — the requirement itself stays a plain
     number (quest requirements are bounded design values). */
  function v2CurBN(cur, rq){
    cur = toBN(cur);
    var rqBN = bnFromNumber(rq || 0);
    return bnCmp(cur, rqBN) < 0 ? cur : rqBN;
  }
  /* alpha.91: a progress bar's fill for a BN progress against a
     plain-number requirement. In the historical range the ratio
     is the old double division exactly; past it the ratio is
     read in log space (the digProgPct pattern), so a progress
     beyond the double ceiling still draws a true fill. */
  function v2PctBN(cur, rq){
    if(!(rq > 0)) return 0;
    cur = toBN(cur);
    if(!cur.m) return 0;
    if(bnCmp(cur, bnFromNumber(1e15)) <= 0) return Math.max(0, Math.min(100, bnNumCapped(cur, 1e15) / rq * 100));
    var p = Math.pow(10, bnLog10(cur) - Math.log10(rq)) * 100;
    return Math.max(0, Math.min(100, p));
  }
  /* beta.37: the quest card's reward line is GENERATED from the
     quest's reward data (the definition values, before any
     repeat-reward multiplier — the same convention the old card
     used for its growth figure), so every reward component has
     exactly one plain-text home and the flavour desc no longer
     carries effect sentences. Display only: nothing here feeds
     back into rewards, progression or unlocks. */
  function v2Pct(x){ return String(Math.round((Number(x) || 0) * 10000) / 100); }
  function v2Dec(x){ return String(Math.round((Number(x) || 0) * 1000) / 1000); }
  var VINE2_LAYER_NAME = { flower:'花', bee:'蜂', bird:'鳥', seed:'種', soil:'土壌' };
  var VINE2_FLAG_REWARD = {
    records:'「巡りの記録」が開く',
    oq2:'生産対数 +8',
    oq3:'クエスト進行倍率 ×1.5',
    oq9:'全生産 ×2',
    oq13:'生産対数 +10'
    /* beta.51: the old 'roots' / 'depth2' / 'depth3' flag texts
       are gone with the flags themselves — excavation opening is
       mq8's derived milestone (spelled out on mq8's own card
       below) and depth grants render through r.depth. */
  };
  /* alpha.160 (§6): the family boost names follow their
     successor events — song now feeds 鳥の追い風, bloom feeds
     香りに集う — and the three §7 strengthening families
     (fever / rush / bonus) name the dew-side seats they feed.
     alpha.160 adjustment: dew follows its event's lineage to
     実りを急ぐ露 (its seat moved off the dew bonuses' payout),
     and the new soil family names 大地の息吹. */
  var VINE2_EVTBOOST_NAME = { sign:'兆し全般の強化', bloom:'香りに集うの恵みの強化', song:'鳥の追い風の恵みの強化', dew:'実りを急ぐ露の恵みの強化', soil:'大地の息吹の恵みの強化', fever:'フィーバー中の恵みの強化', rush:'精霊活性の期間の強化', bonus:'恵みの器の強化' };
  function vine2RewardText(q){
    var r = (q && q.reward) || {};
    var parts = [];
    if(r.growth) parts.push('成長 +' + v2Int(r.growth) + 'm');
    /* beta.51: roots1's growth grant is priced by the current
       depth (the value a completion right now would pay), and a
       depth grant renders as its own component.
       alpha.122: the grant is a BN (see vine2RootsGrowth) and
       renders through v2IntBN — the old v2Int read the double
       form, which past depth 1728 was Infinity and printed as
       "成長 +0m" while the grant itself was still priced. */
    if(q && q.dynReq === 'roots') parts.push('成長 +' + v2IntBN(vine2RootsGrowth(digDepth())) + 'm');
    if(r.depth) parts.push('発掘の深さ +' + r.depth);
    /* beta.51: mq8's card carries the excavation opening as a
       reward line (the opening itself is derived from mq8's
       completion in digUnlocked — this is its display home) */
    if(q && q.id === 'mq8') parts.push('発掘が開く（土壌タブ・深さ1）');
    if(r.envLog){
      if(q.layer) parts.push((VINE2_LAYER_NAME[q.layer] || q.layer) + 'の環境の積み上げ +' + v2Dec(r.envLog));
      else parts.push('生産対数 +' + v2Dec(r.envLog));
    }
    if(r.selfPow) parts.push('成長倍率 +' + v2Pct(r.selfPow) + '%');
    if(r.questPow) parts.push('クエスト進行倍率 +' + v2Pct(r.questPow) + '%');
    if(r.retPow) parts.push('復帰加速 +' + v2Pct(r.retPow) + '%');
    if(r.rewardPow) parts.push('繰り返し報酬倍率 +' + v2Pct(r.rewardPow) + '%');
    if(r.eventPower) parts.push('兆しの力 +' + r.eventPower);
    if(r.evtBoost && typeof r.evtBoost === 'object'){
      ['sign','bloom','song','dew','soil','fever','rush','bonus'].forEach(function(k){
        var amt = Number(r.evtBoost[k]);
        if(isFinite(amt) && amt) parts.push((VINE2_EVTBOOST_NAME[k] || k) + ' +' + v2Pct(amt) + '%');
      });
    }
    /* alpha.215: the capstone's reward line shows the amount a
       completion pays right now — the micro base times the
       current reward multiplier — in the micro format; every
       other cycleLog reward (MQ15's +10) keeps the plain read */
    if(r.cycleLog) parts.push(q && q.dir === 'cycle'
      ? '輪の恵み（生産対数 +' + v2CycleLogText(r.cycleLog * vine2RewardMult()) + '）'
      : '輪の恵み（生産対数 +' + v2Dec(r.cycleLog) + '）');
    if(r.cycleTurn) parts.push('輪の回数 +' + r.cycleTurn);
    if(r.parallel) parts.push('並列枠 +' + r.parallel);
    if(r.equipSlot) parts.push('装備枠 +' + r.equipSlot);
    if(r.skillChoice) parts.push('スキルを1つ選んで取得（未所持がなければ成長 +500m）');
    if(r.flag && VINE2_FLAG_REWARD[r.flag]) parts.push(VINE2_FLAG_REWARD[r.flag]);
    return parts.join(' ・ ');
  }
  /* beta.25: per-tick completion state, judged arithmetically
     (never by counting consecutive ticks). A work-type
     repeatable whose inflow over ONE tick — effective strands
     (vine2QuestStrands, the same value the panel displays) ×
     quest multiplier (vine2QuestMult) × the 0.25s tick — already
     covers its whole requirement is guaranteed to complete on
     every tick: vine2Tick grants at most one completion per
     quest per tick and discards the overflow, so the quest's
     prog is reset before it can ever be read and the plain
     x / req readout plus the 0→100% bar only flicker. The
     boundary (inflow exactly == req) counts as completing (>=).
     Such quests render through a dedicated, structurally stable
     branch in vine2QuestRow / vine2FrameRow: a fixed full bar
     and a steady line, no progress readout; the completion
     count still shows and refreshes on the throttled rebuild
     cadence. Display only — nothing here feeds back into
     progression, rewards or counts. */
  function vine2PerTickDone(q){
    if(!q || q.kind !== 'repeat' || q.reqType !== 'work') return false;
    var rq = vine2ReqOf(q);
    if(!(rq > 0)) return false;
    if(vine2TierLocked(q) || !vine2QuestActive(q)) return false;
    /* alpha.91: the per-tick inflow is a BN now — the judgement
       is the same >= the old double comparison made, in BN.
       alpha.215: the judgement reads the CAPPED inflow (the
       division by the minimum completion time), like the tick
       itself — a repeatable's credited inflow can no longer
       cover its requirement in one tick, so this state is
       unreachable for repeatables now and the plain progress
       readout always renders. The judgement stays as the
       arithmetic truth of the capped flow. */
    return bnCmp(vine2CapRepeatInflow(q, bnMulNum(vine2QuestStrands(q.id), vine2QuestMult() * 0.25), 0.25), bnFromNumber(rq)) >= 0;
  }
  /* alpha.123: the saturation display latch. vine2PerTickDone
     above is the instantaneous arithmetic judgement; rendered
     raw, a quest whose inflow hovers at its requirement would
     flip its row between the plain progress readout and the
     saturated branch on successive rebuilds. The latch adds
     the bee / bird deadband (alpha.95 / .97, there a single
     flag): ENTER on the plain condition (one tick's inflow
     covers the whole requirement) and RELEASE only when the
     inflow falls below V2_SAT_HYST_RATIO of the requirement.
     Runtime-only — a module-level map keyed by quest id,
     never written to the save; on load it starts unjudged
     and the first render applies the plain condition.
     Display only, exactly like the judgement it wraps:
     nothing here feeds back into progression, rewards or
     counts. A quest that stops being eligible (unchecked,
     tier switched away, locked) releases the latch at once,
     so re-entry always goes through the plain condition. */
  var V2_SAT_HYST_RATIO = 0.9;
  var v2SatLatch = {};
  function vine2Saturated(q){
    if(!q || q.kind !== 'repeat' || q.reqType !== 'work') return false;
    var rq = vine2ReqOf(q);
    if(!(rq > 0) || vine2TierLocked(q) || !vine2QuestActive(q)){ v2SatLatch[q.id] = false; return false; }
    /* alpha.215: the latch judges the capped inflow too (see
       vine2PerTickDone) — with the division in force the latch
       simply never sets, and a latch held from before the
       change releases on the first render */
    var inflow = vine2CapRepeatInflow(q, bnMulNum(vine2QuestStrands(q.id), vine2QuestMult() * 0.25), 0.25);
    if(v2SatLatch[q.id]){
      if(bnCmp(inflow, bnFromNumber(rq * V2_SAT_HYST_RATIO)) < 0) v2SatLatch[q.id] = false;
    }else if(bnCmp(inflow, bnFromNumber(rq)) >= 0){
      v2SatLatch[q.id] = true;
    }
    return !!v2SatLatch[q.id];
  }
  /* alpha.123: the bar animation phases. This panel rebuilds
     its HTML at most once a second (beta.25) and in active
     play the signature changes every second, so a quest
     bar's DOM node lives about a second — and every swap
     restarts the fill's CSS animation from phase zero. The
     stripe cycle (1.15s) never even completed once, and the
     drift snapped back on every rebuild: on a loaded device
     the bars read as static (the other .pbar panes update
     their bars in place, so theirs run uninterrupted). The
     keeper below advances two phase counters — stripes and
     the saturation sweep — by the time since the previous
     build, and renderVine2 stamps each new fill with the
     phase its predecessor had reached via the --pbar-delay
     custom property (see .pbar in 01-base.css). The motion
     then continues across rebuilds as if the node had never
     been swapped. Display only; the counters live and die
     with the page. */
  var PBAR_FLOW_PERIOD = 1.15, PBAR_SAT_PERIOD = 1.6;
  var v2BarPhaseFlow = 0, v2BarPhaseSat = 0;
  function v2FlowDelay(){ return '--pbar-delay:-' + v2BarPhaseFlow.toFixed(3) + 's;'; }
  /* alpha.124: a saturated fill now carries BOTH motions —
     the uniform stripes (flow phase, like every progress
     bar) and the light-band sweep over them (sat phase) —
     so its stamp writes both custom properties. */
  function v2SatDelay(){ return '--pbar-delay:-' + v2BarPhaseFlow.toFixed(3) + 's;--pbar-sat-delay:-' + v2BarPhaseSat.toFixed(3) + 's;'; }
  function vine2QuestRow(q){
    var s = vine2QuestState(q.id);
    var total = vine2Total();
    /* beta.51: the requirement is read through the resolver, so
       a dynamic quest's progress and bar track its live cost.
       alpha.91: total and progress are BN — the readout clamp
       and the bar ratio are computed on the BN (v2CurBN /
       v2PctBN), the same values the old double arithmetic
       produced in the historical range. */
    var rq = vine2ReqOf(q);
    var cur = v2CurBN(q.reqType === 'grow' ? total : s.prog, rq);
    var pct = v2PctBN(cur, rq);
    /* beta.11 tier gate: a locked repeat tier renders greyed,
       with its unlock condition and no controls at all */
    var tierGate = vine2TierGateQuest(q);
    var tierLocked = !!tierGate && vine2QuestState(tierGate).st !== 'done';
    /* beta.25: dedicated rendering while this quest completes
       on every tick (see vine2PerTickDone; alpha.123 judges
       it through the vine2Saturated latch) */
    var perTick = !tierLocked && vine2Saturated(q);
    /* Checkbox participation (beta.13 layout): the box sits at
       the head of the row, before the quest name, with no text
       label — the box itself carries the meaning. It IS the
       parallel-slot membership: checked = participating (slot
       used, weight applies); unchecked on a started quest =
       paused, with its prog and weight kept. A locked tier and
       a finished quest render the same box in the same place,
       disabled. */
    var checkHtml = '<input type="checkbox" data-v2act="check" data-v2id="' + q.id + '"' + (vine2Participating(s) ? ' checked' : '') + ((tierLocked || s.st === 'done') ? ' disabled' : '') + ' aria-label="クエストを進める" style="flex:0 0 auto;width:17px;height:17px;margin-top:2px;accent-color:var(--emerald);cursor:pointer;">';
    /* beta.37 card structure: an upper flex row (checkbox, body,
       weight controls) and full-width fixed lines under it —
       progress, reward, bar — each on its own line, so a growing
       digit count can neither clip the reward nor shift what
       sits below. The paused label moved into the body text: as
       a non-shrinking side column it starved .sbody down to a
       one-character column. Display only. */
    var paused = !tierLocked && s.st === 'prog' && q.reqType === 'work' && !vine2Participating(s);
    var h = '<div class="seed-row" style="display:block;' + (tierLocked ? 'opacity:.55;' : '') + '">'
      + '<div style="display:flex;gap:10px;align-items:flex-start;">' + checkHtml + '<div class="sbody">'
      + '<div class="sname">' + q.name
      + (q.kind === 'repeat' && s.count ? '<span class="scount">達成 ' + s.count + ' 回</span>' : '')
      + (s.st === 'done' ? '<span class="scount">達成済み</span>' : '')
      + '</div><div class="sdesc">' + q.desc + '</div>'
      + (q.dynReq === 'roots' ? '<div class="sdesc">発掘の深さ：現在 ' + digDepth() + ' → 次は ' + (digDepth() + 1) + '（達成するたびに次回の必要量が増えるわ）</div>' : '')
      + (tierLocked ? '<div class="sdesc">メインクエスト『' + (VINE_QUEST_BY_ID[tierGate] ? VINE_QUEST_BY_ID[tierGate].name : tierGate) + '』達成で解放</div>' : '')
      + (paused ? '<div class="sdesc" style="margin-top:2px;">一時停止中（進みは保持されているわ）</div>' : '')
      + '</div>';
    if(tierLocked){
      /* no weight controls while the tier is locked (the head
         checkbox above is rendered disabled) */
    }else if(s.st === 'prog' && q.reqType === 'work' && vine2Participating(s)){
      /* beta.37: the weight column renders only while the quest
         participates; while paused there is no side column at
         all (the paused label sits in the body text above) */
      h += '<div style="flex:0 0 auto;display:flex;flex-direction:column;gap:6px;align-items:center;">'
        + '<div style="font-size:12.5px;font-weight:700;white-space:nowrap;font-variant-numeric:tabular-nums;">重み <span>' + Math.max(1, Math.round(s.w || 1)) + '</span>（約 ' + v2IntBN(vine2QuestStrands(q.id)) + ' 本）</div>'
        + '<div style="display:flex;gap:4px;">'
        + '<button type="button" data-v2act="alloc" data-v2id="' + q.id + '" data-v2d="-10" style="font-family:inherit;font-weight:700;border:1px solid var(--card-line);background:var(--bg);color:var(--ink);border-radius:8px;padding:6px 8px;cursor:pointer;">-10</button>'
        + '<button type="button" data-v2act="alloc" data-v2id="' + q.id + '" data-v2d="-1" style="font-family:inherit;font-weight:700;border:1px solid var(--card-line);background:var(--bg);color:var(--ink);border-radius:8px;padding:6px 8px;cursor:pointer;">-1</button>'
        + '<button type="button" data-v2act="alloc" data-v2id="' + q.id + '" data-v2d="1" style="font-family:inherit;font-weight:700;border:none;background:var(--emerald);color:#fff;border-radius:8px;padding:6px 8px;cursor:pointer;">+1</button>'
        + '<button type="button" data-v2act="alloc" data-v2id="' + q.id + '" data-v2d="10" style="font-family:inherit;font-weight:700;border:none;background:var(--emerald);color:#fff;border-radius:8px;padding:6px 8px;cursor:pointer;">+10</button>'
        + '</div>'
        + '</div>';
    }
    h += '</div>'
      + (perTick
        ? '<div class="sdesc v2prog">毎tick達成中</div>'
        : '<div class="sdesc v2prog">進み：' + (q.reqType === 'grow' ? v2NumBN(total) + ' m / ' + v2Num(rq) + ' m（総延長）' : v2NumBN(s.prog) + ' / ' + v2Num(rq)) + '</div>')
      + '<div class="sdesc v2reward">報酬：' + vine2RewardText(q) + '</div>'
      /* alpha.115: the shared .pbar; a finished quest wears
         the .pbar-done look — gold, flow stopped. alpha.123:
         the per-tick saturated state has its own state class,
         .pbar-sat — a fixed full bar in the caller's hue
         with a band of light sweeping it in a loop (alpha.124:
         over the uniform stripes; the sat stamp carries both
         phase properties). The fills carry the phase stamps
         so their animations survive this panel's rebuilds */
      + (perTick
        ? '<div class="pbar pbar-sat" style="margin-top:6px;"><div style="width:100%;background:var(--emerald);' + v2SatDelay() + '"></div></div>'
        : '<div class="pbar' + (s.st === 'done' ? ' pbar-done' : '') + '" style="margin-top:6px;"><div style="width:' + pct.toFixed(1) + '%;background:var(--emerald);' + v2FlowDelay() + '"></div></div>')
      + '</div>';
    return h;
  }
  /* beta.15: one frame per repeatable family. The header row
     carries the parallel checkbox at its head (the family's
     name first, no text label — the beta.13 layout rule) and
     the family's collapse toggle; the body shows ONLY the
     selected load's quest: its name, desc, requirement,
     progress bar, completion count and reward, exactly the
     information a quest row carried. Under it sit the load
     selector (I / II / III / IV — a locked load is disabled
     and its unlock condition is spelled out beneath) and,
     while the frame is checked, the frame's weight controls.
     Switching the load is free and resets nothing: each tier
     keeps its own prog / count and resumes where it left off. */
  var VINE2_TIER_LABELS = ['Ⅰ','Ⅱ','Ⅲ','Ⅳ'];
  function vine2FrameRow(famDef){
    /* alpha.160 adjustment: an unreleased family (see
       vine2QuestGated) renders no row at all */
    if(vine2FamGated(famDef)) return '';
    var fr = vine2FrameState(famDef.fam);
    var q = vine2FrameQuest(famDef);
    if(!q) return '';
    var s = vine2QuestState(q.id);
    var fkey = 'rep:' + famDef.dir + ':' + famDef.fam;
    var open = !vine2Collapsed(fkey);
    var tierGate = vine2TierGateQuest(q);
    var tierLocked = !!tierGate && vine2QuestState(tierGate).st !== 'done';
    /* alpha.91: progress is a BN — clamp and ratio on the BN
       (v2CurBN / v2PctBN), as in vine2QuestRow */
    var cur = v2CurBN(s.prog, vine2ReqOf(q));
    var pct = v2PctBN(cur, vine2ReqOf(q));
    /* beta.25: dedicated rendering while the selected load
       completes on every tick (see vine2PerTickDone;
       alpha.123 judges it through the vine2Saturated latch) */
    var perTick = !tierLocked && vine2Saturated(q);
    var checkHtml = '<input type="checkbox" data-v2act="fcheck" data-v2fam="' + famDef.fam + '"' + (fr.on ? ' checked' : '') + ' aria-label="クエストを進める" style="flex:0 0 auto;width:17px;height:17px;margin-top:2px;accent-color:var(--emerald);cursor:pointer;">';
    var h = '<div class="seed-row" style="align-items:flex-start;flex-wrap:wrap;' + (tierLocked && fr.on ? 'opacity:.55;' : '') + '">'
      + '<div style="display:flex;align-items:flex-start;gap:8px;width:100%;">' + checkHtml
      + '<div class="sname" style="flex:1 1 auto;">' + famDef.fam + '</div>'
      + '<button type="button" data-v2act="collapse" data-v2key="' + fkey + '" aria-expanded="' + (open ? 'true' : 'false') + '" aria-label="開閉" style="flex:0 0 auto;font-family:inherit;background:none;border:none;padding:0 2px;cursor:pointer;color:var(--ink-soft);font-weight:700;font-size:12.5px;">' + (open ? '▾' : '▸') + '</button>'
      + '</div>';
    if(open){
      h += '<div class="sbody" style="flex:1 1 100%;">'
        + '<div class="sname">' + q.name
        + (s.count ? '<span class="scount">達成 ' + s.count + ' 回</span>' : '')
        + '</div><div class="sdesc">' + q.desc + '</div>'
        + (tierLocked ? '<div class="sdesc">メインクエスト『' + (VINE_QUEST_BY_ID[tierGate] ? VINE_QUEST_BY_ID[tierGate].name : tierGate) + '』達成で解放</div>' : '')
        + (perTick
          ? '<div class="sdesc v2prog">毎tick達成中</div>'
          : '<div class="sdesc v2prog">進み：' + v2NumBN(s.prog) + ' / ' + v2Num(vine2ReqOf(q)) + '</div>')
        + '<div class="sdesc v2reward">報酬：' + vine2RewardText(q) + '</div>'
        /* alpha.115: the shared .pbar; a finished quest wears
           the .pbar-done look. alpha.123: the per-tick
           saturated state wears .pbar-sat instead — a fixed
           full bar with a band of light sweeping it in a
           loop — and both fills carry the --pbar-delay
           phase stamp (see vine2QuestRow) */
        + (perTick
          ? '<div class="pbar pbar-sat" style="margin-top:6px;"><div style="width:100%;background:var(--emerald);' + v2SatDelay() + '"></div></div>'
          : '<div class="pbar' + (s.st === 'done' ? ' pbar-done' : '') + '" style="margin-top:6px;"><div style="width:' + pct.toFixed(1) + '%;background:var(--emerald);' + v2FlowDelay() + '"></div></div>')
        + '<div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-top:8px;"><span style="font-size:12.5px;font-weight:700;">負荷</span>';
      for(var t = 1; t <= 4; t++){
        var tq = famDef.tiers[t];
        if(!tq) continue;
        var tLocked = vine2TierLocked(tq);
        var sel = (fr.tier === t);
        h += '<button type="button" data-v2act="ftier" data-v2fam="' + famDef.fam + '" data-v2tier="' + t + '"' + (tLocked ? ' disabled' : '') + ' aria-pressed="' + (sel ? 'true' : 'false') + '" style="font-family:inherit;font-weight:700;border-radius:8px;padding:6px 10px;cursor:pointer;' + (sel ? 'border:none;background:var(--emerald);color:#fff;' : 'border:1px solid var(--card-line);background:var(--bg);color:var(--ink);') + (tLocked ? 'opacity:.55;cursor:default;' : '') + '">' + VINE2_TIER_LABELS[t - 1] + '</button>';
      }
      h += '</div>';
      /* beta.18: the per-tier unlock conditions are no longer
         repeated on every family frame — they are stated once,
         commonly, at the head of the repeatables section in
         renderVine2. What stays here is only the state display:
         the selected tier's own locked line above and the tier
         buttons' disabled state. */
      /* beta.37: the paused label lives inside the body text,
         right after the load selector (it used to be a flex
         item beside .sbody, where it squeezed the text) */
      if(!fr.on && s.st === 'prog') h += '<div class="sdesc" style="margin-top:6px;">一時停止中（進みは保持されているわ）</div>';
      h += '</div>';
      if(fr.on && !tierLocked){
        h += '<div style="flex:0 0 auto;display:flex;flex-direction:column;gap:6px;align-items:center;">'
          + '<div style="font-size:12.5px;font-weight:700;white-space:nowrap;font-variant-numeric:tabular-nums;">重み <span>' + fr.w + '</span>（約 ' + v2IntBN(vine2QuestStrands(q.id)) + ' 本）</div>'
          + '<div style="display:flex;gap:4px;">'
          + '<button type="button" data-v2act="falloc" data-v2fam="' + famDef.fam + '" data-v2d="-10" style="font-family:inherit;font-weight:700;border:1px solid var(--card-line);background:var(--bg);color:var(--ink);border-radius:8px;padding:6px 8px;cursor:pointer;">-10</button>'
          + '<button type="button" data-v2act="falloc" data-v2fam="' + famDef.fam + '" data-v2d="-1" style="font-family:inherit;font-weight:700;border:1px solid var(--card-line);background:var(--bg);color:var(--ink);border-radius:8px;padding:6px 8px;cursor:pointer;">-1</button>'
          + '<button type="button" data-v2act="falloc" data-v2fam="' + famDef.fam + '" data-v2d="1" style="font-family:inherit;font-weight:700;border:none;background:var(--emerald);color:#fff;border-radius:8px;padding:6px 8px;cursor:pointer;">+1</button>'
          + '<button type="button" data-v2act="falloc" data-v2fam="' + famDef.fam + '" data-v2d="10" style="font-family:inherit;font-weight:700;border:none;background:var(--emerald);color:#fff;border-radius:8px;padding:6px 8px;cursor:pointer;">+10</button>'
          + '</div></div>';
      }
    }
    h += '</div>';
    return h;
  }
  /* beta.16 running list （実行中）: a compact strip at the head
     of the vine panel collecting everything currently checked —
     the main quest, the repeatable frames, one-time quests and
     the cycle capstone — one slim row each: checkbox, name and
     the integer weight with its steppers. No descriptions, no
     progress bars, no reward text, and no load (tier) selector:
     load switching stays on the frame rows in the body. The
     strip renders the SAME single state through the SAME
     data-v2act controls as the body rows, so an adjustment on
     either side is the same adjustment and both reflect it on
     the next render — there is no second store to drift. It is
     independent of the collapsible sections (always at the
     panel head) and is omitted entirely while nothing is
     checked. A 'grow'-type quest (mq1) takes no weight in the
     body either, so its strip row is checkbox and name only. */
  function vine2RunRow(label, checkAttrs, allocAttrs, w){
    var btn = 'font-family:inherit;font-weight:700;border-radius:7px;padding:3px 7px;cursor:pointer;font-size:12px;';
    var h = '<div style="display:flex;align-items:center;gap:7px;padding:3px 0;">'
      + '<input type="checkbox" ' + checkAttrs + ' checked aria-label="クエストを進める" style="flex:0 0 auto;width:16px;height:16px;accent-color:var(--emerald);cursor:pointer;">'
      + '<div style="flex:1 1 auto;font-size:13px;font-weight:700;min-width:0;">' + label + '</div>';
    if(allocAttrs){
      h += '<div style="flex:0 0 auto;font-size:12px;font-weight:700;">重み ' + w + '</div>'
        + '<div style="flex:0 0 auto;display:flex;gap:3px;">'
        + '<button type="button" ' + allocAttrs + ' data-v2d="-10" style="' + btn + 'border:1px solid var(--card-line);background:var(--bg);color:var(--ink);">-10</button>'
        + '<button type="button" ' + allocAttrs + ' data-v2d="-1" style="' + btn + 'border:1px solid var(--card-line);background:var(--bg);color:var(--ink);">-1</button>'
        + '<button type="button" ' + allocAttrs + ' data-v2d="1" style="' + btn + 'border:none;background:var(--emerald);color:#fff;">+1</button>'
        + '<button type="button" ' + allocAttrs + ' data-v2d="10" style="' + btn + 'border:none;background:var(--emerald);color:#fff;">+10</button>'
        + '</div>';
    }
    return h + '</div>';
  }
  function vine2RunList(){
    var rows = '';
    VINE_QUESTS.forEach(function(q){
      if(q.kind !== 'main' || !vine2QuestActive(q)) return;
      rows += vine2RunRow(q.name, 'data-v2act="check" data-v2id="' + q.id + '"', q.reqType === 'work' ? 'data-v2act="alloc" data-v2id="' + q.id + '"' : null, vine2QuestWeight(q));
    });
    VINE2_FAMILIES.forEach(function(famDef){
      var fr = vine2FrameState(famDef.fam);
      if(!fr.on) return;
      var q = vine2FrameQuest(famDef);
      if(!q) return;
      rows += vine2RunRow(q.name, 'data-v2act="fcheck" data-v2fam="' + famDef.fam + '"', 'data-v2act="falloc" data-v2fam="' + famDef.fam + '"', fr.w);
    });
    VINE_QUESTS.forEach(function(q){
      if(q.kind === 'main' || vine2FrameDefFor(q) || !vine2QuestActive(q)) return;
      rows += vine2RunRow(q.name, 'data-v2act="check" data-v2id="' + q.id + '"', q.reqType === 'work' ? 'data-v2act="alloc" data-v2id="' + q.id + '"' : null, vine2QuestWeight(q));
    });
    if(!rows) return '';
    return '<div style="margin-bottom:10px;"><div style="font-weight:700;font-size:13px;color:var(--emerald-deep);margin-bottom:2px;">実行中</div>' + rows + '</div>';
  }
  /* alpha.126: the vine pane's subtabs （メイン／繰り返し／
     一回限り）, declared in PANEL_SUBTABS (33-panels) and
     persisted as the settings key vine2Tab — the shopTab
     pattern. The selection only steers which quest list the
     tab body shows; the common parts (running strip, growth /
     milestone / skill header) stay outside the tabs. Until
     the side lists unlock (mq5 done) the effective tab is
     always メイン and the other two buttons stay hidden, the
     same "never name a hidden layer" rule the taskbar itself
     follows. */
  function vine2TabNow(){
    if(!vine2SideUnlocked()) return 'main';
    var t = state.settings.vine2Tab;
    return (t === 'repeat' || t === 'once') ? t : 'main';
  }
  function applyVine2Tab(){
    var bar = $('vine2Subtabs');
    if(!bar) return;
    var t = vine2TabNow(), side = vine2SideUnlocked();
    bar.querySelectorAll('button[data-v2tab]').forEach(function(b){
      var v = b.getAttribute('data-v2tab');
      var on = v === t;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if(v !== 'main') b.style.display = side ? '' : 'none';
    });
    /* alpha.171: same duty as the soil pane's apply path —
       while the vine pane is open, keep the subtaskbar strip
       in step with how many buttons are actually on offer
       (one while the side lists are locked, three after), so
       the strip rises the moment mq5 lands. */
    if(paneOpen('vine') && typeof syncSubtaskbar === 'function') syncSubtaskbar('vine');
  }
  (function initVine2Subtabs(){
    var bar = $('vine2Subtabs');
    if(!bar) return;
    bar.querySelectorAll('button[data-v2tab]').forEach(function(b){
      b.addEventListener('click', function(){
        var v = b.getAttribute('data-v2tab');
        setSetting('vine2Tab', (v === 'repeat' || v === 'once') ? v : 'main');
        applyVine2Tab();
        /* a player-driven render, like the card's own controls:
           rebuild at once, throttle or not (28's renderVine2
           keeps the common parts' nodes — see the part caches) */
        vine2Sig = '';
        renderVine(true);
        saveGame(true);
      });
    });
  })();
  function renderVine2(force){
    var box = $('vine2Box');
    if(!box) return;
    if(!vineUnlocked()){ box.style.display = 'none'; vine2Sig = ''; vine2LastBuildAt = 0; vine2HeadHtml = vine2BodyHtml = vine2FootHtml = null; return; }
    box.style.display = '';
    var v2 = vine2();
    vine2TapSync();
    var total = vine2Total(), strands = vine2Strands(), wT = vine2WeightTotal();
    var main = vine2CurrentMain();
    /* alpha.91: total / strands / growth are BN now, so the
       signature terms are their rendered strings (v2NumBN /
       v2IntBN) instead of double arithmetic on the values —
       the signature changes exactly when a displayed string
       changes, at any magnitude, where the old
       Math.floor(total x 20) and the 1e15-capped growth term
       both froze past the old boundary. */
    var sigParts = [v2NumBN(bnMulNum(total, 20)), v2IntBN(strands), wT, v2.eventPower || 0, Math.round((v2.rewardPow || 0) * 1e6), v2NumBN(bnMulNum(v2.growth || BN_ZERO, 20)),
      Math.round(vine2CycleLogEff(v2) * 100), Math.round((v2.cycleLogCyc || 0) * 1e6), v2.cycleTurns || 0,
      v2.milestonesHit || 0, (v2.pendingSkill || []).join(','), (v2.bonusSkill || []).join(','), vine2ProgCount(), vine2ParallelMax(),
      main ? main.id : 'none', vine2SideUnlocked() ? 1 : 0, Math.round((v2.questPow || 0) * 1000),
      v2.evtBuff ? (v2.evtBuff.kind + ':' + v2.evtBuff.mult + ':' + Math.max(0, Math.ceil((v2.evtBuff.until - Date.now()) / 1000))) : 'nobuff',
      (v2.evtHistory || []).map(function(hx){ return hx.text; }).join('~'), Math.floor(v2.evtTimer || 0), Math.floor(v2.evtNext || 0)];
    /* alpha.126: the effective subtab is part of the signature,
       so a tab switch (or the side unlocking, which changes the
       effective tab) rebuilds even when nothing else moved. */
    sigParts.push('tab:' + vine2TabNow());
    VINE_QUESTS.forEach(function(q){
      var s = v2.quests && v2.quests[q.id];
      if(s) sigParts.push(q.id + ':' + s.st + ':' + v2NumBN(s.prog) + ':' + (s.w || 1) + ':' + (s.on ? 1 : 0) + ':' + (s.count || 0) + ':' + Math.ceil(s.cd || 0));
    });
    var sk = v2.skills || {};
    VINE_SKILLS.forEach(function(s2){ if(sk[s2.id]) sigParts.push(s2.id); });
    sigParts.push('frm:' + VINE2_FAMILIES.map(function(f){ var fr = vine2FrameState(f.fam); return (fr.on ? 1 : 0) + '.' + fr.tier + '.' + fr.w; }).join(','));
    sigParts.push('col:' + Object.keys(v2.collapsed || {}).filter(function(k){ return v2.collapsed[k]; }).sort().join(','));
    sigParts.push('lay:' + [vine2LayerLog('flower'), vine2LayerLog('bee'), vine2LayerLog('bird'), vine2LayerLog('seed'), vine2LayerLog('soil')].join(','));
    var sig = sigParts.join('|');
    if(sig === vine2Sig) return;
    /* beta.25: the automatic path rebuilds at most once per
       second — a changed sig inside the window is skipped
       WITHOUT updating vine2Sig, so the next allowed pass still
       rebuilds from the latest state. A forced render (player
       action, via renderVine(true)) ignores the window. */
    if(!force && vine2LastBuildAt && Date.now() - vine2LastBuildAt < 1000) return;
    /* alpha.123: a build is now certain — advance the bar
       phases by the time since the previous build, so the
       fills built below pick their animations up where the
       replaced nodes had reached (see v2BarPhaseFlow) */
    if(vine2LastBuildAt){
      var v2BuildElapsed = (Date.now() - vine2LastBuildAt) / 1000;
      v2BarPhaseFlow = (v2BarPhaseFlow + v2BuildElapsed) % PBAR_FLOW_PERIOD;
      v2BarPhaseSat = (v2BarPhaseSat + v2BuildElapsed) % PBAR_SAT_PERIOD;
    }
    vine2Sig = sig;
    vine2LastBuildAt = Date.now();
    /* alpha.126: the three parts are built separately (see the
       part caches above) — head and foot are common to every
       tab, only the body follows the selected subtab. */
    var tab = vine2TabNow();
    var hHead = '', hBody = '', hFoot = '';
    hHead += '<h3 style="font-family:\'Kaisei Decol\',serif;font-size:16px;margin:0 0 6px;color:var(--emerald-deep);">蔦の巡り（重みの割り振りとクエスト）</h3>'
      + '<p class="note v2sum" style="margin-bottom:8px;">総延長 <b>' + v2NumBN(total) + ' m</b>（本数 <b>' + v2IntBN(strands) + ' 本</b>／配分中 ' + v2IntBN(wT > 0 ? strands : BN_ZERO) + ' 本・未配分 ' + v2IntBN(wT > 0 ? BN_ZERO : strands) + ' 本）・成長速度 ' + (Math.round(vine2GrowthRate(false) * 1000) / 1000) + ' m/秒・兆しの力 ' + (v2.eventPower || 0) + ((v2.rewardPow || 0) > 0 ? '・繰り返し報酬 ×' + (Math.round(vine2RewardMult() * 100) / 100) : '') + '・並列枠 ' + vine2ProgCount() + ' / ' + vine2ParallelMax() + '</p>'
      + '<p class="note" style="margin-bottom:8px;">チェックしたクエストだけが並列枠を使って本数を受け取るわ。詳しくはヘルプへ。</p>';
    hHead += vine2RunList();
    /* beta.20: the buff line keeps its slot even while no buff is
       active (invisible placeholder), so a buff starting or expiring
       no longer pushes everything below it up or down. */
    if(v2.evtBuff && v2.evtBuff.until > Date.now()){
      /* alpha.182: fmtMultCore for the factor — the sign-saturated
         bmult stringified raw reads as a long float tail (the
         event text at fire time already rounds it). Display only. */
      hHead += '<p class="note v2evt" style="margin-bottom:8px;">出来事の追い風：<b>' + (VINE2_EVT_BUFF_LABEL[v2.evtBuff.kind] || 'バフ') + ' ×' + fmtMultCore(v2.evtBuff.mult) + '</b>（あと約 ' + Math.max(0, Math.ceil((v2.evtBuff.until - Date.now()) / 1000)) + ' 秒）</p>';
    }else{
      hHead += '<p class="note v2evt off" style="margin-bottom:8px;" aria-hidden="true">　</p>';
    }
    if(v2.pendingSkill && v2.pendingSkill.length){
      hHead += '<div style="border:1.5px solid var(--gold-bright);border-radius:12px;padding:10px 12px;margin-bottom:10px;">'
        + '<div style="font-weight:700;margin-bottom:4px;">蔦が育ったわ。新しい力を1つ選んで。</div>'
        + '<div style="display:flex;flex-direction:column;gap:6px;">';
      v2.pendingSkill.forEach(function(id){
        var sd = VINE_SKILL_BY_ID[id];
        if(sd) hHead += '<button type="button" data-v2act="skill" data-v2id="' + id + '" style="font-family:inherit;text-align:left;font-size:13.5px;font-weight:700;padding:9px 12px;border-radius:10px;border:1px solid var(--card-line);background:var(--bg);color:var(--ink);cursor:pointer;">' + sd.name + ' <span style="color:var(--gold);font-weight:700;">' + sd.desc + '</span></button>';
      });
      hHead += '</div></div>';
    }
    if(v2.bonusSkill && v2.bonusSkill.length){
      hHead += '<div style="border:1.5px solid var(--gold-bright);border-radius:12px;padding:10px 12px;margin-bottom:10px;">'
        + '<div style="font-weight:700;margin-bottom:4px;">新しい芽吹きの力よ。1つ選んで。</div>'
        + '<div style="display:flex;flex-direction:column;gap:6px;">';
      v2.bonusSkill.forEach(function(id){
        var sd = VINE_SKILL_BY_ID[id];
        if(sd) hHead += '<button type="button" data-v2act="skill" data-v2id="' + id + '" style="font-family:inherit;text-align:left;font-size:13.5px;font-weight:700;padding:9px 12px;border-radius:10px;border:1px solid var(--card-line);background:var(--bg);color:var(--ink);cursor:pointer;">' + sd.name + ' <span style="color:var(--gold);font-weight:700;">' + sd.desc + '</span></button>';
      });
      hHead += '</div></div>';
    }
    if(tab === 'main'){
      hBody += v2SectionHead('main', 'メインクエスト', 'font-weight:700;font-size:13px;color:var(--ink-soft);margin-bottom:6px;');
      if(!vine2Collapsed('main')){
        if(main){
          hBody += vine2QuestRow(main);
        }else{
          hBody += '<p class="note">メインクエストは今のところ全部達成したわ。……気配の先は、また新しい巡りで。</p>';
        }
      }
    }
    if(vine2SideUnlocked()){
      if(tab === 'repeat'){
        if(vine2ProgCount() >= vine2ParallelMax()) hBody += '<p class="note" style="margin-top:8px;">並列枠がいっぱいよ（' + vine2ParallelMax() + ' 件まで同時進行）。どれかのチェックを外すか達成すると、また入れられるわ。</p>';
        hBody += '<div style="font-weight:700;font-size:13px;color:var(--ink-soft);margin:12px 0 6px;">繰り返しクエスト</div>';
        /* beta.18: the load (tier) unlock conditions, stated once
           for every family — gate quest names are pulled from the
           quest definitions so they can never drift from the data */
        hBody += '<p class="note" style="margin-bottom:8px;">負荷Ⅱはメインクエスト『' + (VINE_QUEST_BY_ID[VINE2_TIER_GATE[2]] ? VINE_QUEST_BY_ID[VINE2_TIER_GATE[2]].name : '') + '』、Ⅲは『' + (VINE_QUEST_BY_ID[VINE2_TIER_GATE[3]] ? VINE_QUEST_BY_ID[VINE2_TIER_GATE[3]].name : '') + '』、Ⅳは『' + (VINE_QUEST_BY_ID[VINE2_TIER_GATE[4]] ? VINE_QUEST_BY_ID[VINE2_TIER_GATE[4]].name : '') + '』達成で解放（全カテゴリ共通）</p>';
        /* direction -> family -> tier, family name as the heading */
        var V2_DIRS = [['env','環境バフ系'], ['self','蔦の力系'], ['evt','イベント強化系']];
        V2_DIRS.forEach(function(dpair){
          hBody += '<div style="font-weight:700;font-size:13px;color:var(--emerald-deep);margin:10px 0 4px;">' + dpair[1] + '</div>';
          /* beta.15: one frame per family — the frame itself is
             the family's row (its header carries the family name
             and the collapse toggle under the same key as before) */
          VINE2_FAMILIES.forEach(function(famDef){ if(famDef.dir === dpair[0]) hBody += vine2FrameRow(famDef); });
        });
        /* STAGE 4: the cycle capstone appears under its own
           heading once MQ15 has closed the wheel (before that it
           is neither shown nor startable) */
        var cycRows = '';
        VINE_QUESTS.forEach(function(q){ if(q.kind === 'repeat' && q.dir === 'cycle' && vine2QuestVisible(q)) cycRows += vine2QuestRow(q); });
        if(cycRows){
          hBody += v2SectionHead('cycle', '循環（閉じた輪）', 'font-weight:700;font-size:13px;color:var(--emerald-deep);margin:10px 0 4px;');
          if(!vine2Collapsed('cycle')) hBody += '<p class="note" style="margin-bottom:6px;">輪の恵み <b>+' + (Math.round(vine2CycleLogEff(v2) * 10) / 10) + '</b>（生産対数）・輪が閉じた回数 <b>' + (v2.cycleTurns || 0) + ' 回</b>。輪を回すたび、恵みが少しずつ積み上がるわ。' + ((v2.cycleLogCyc || 0) > 0 ? '巡りの積み上げは +' + (Math.round((v2.cycleLogCyc || 0) * 10) / 10) + '、効きは積み上がるほど緩やかになって、最大で +' + VINE2_CYCLE_LOG_CAP + ' までよ。' : '') + '</p>' + cycRows;
        }
        /* beta.51: the root-digging repeatable gets its own
           section once excavation is open (before that it is
           neither shown nor startable). Frameless like the cycle
           capstone: no load tiers, its requirement climbs with
           its own completion count. */
        var rootRows = '';
        VINE_QUESTS.forEach(function(q){ if(q.kind === 'repeat' && q.dir === 'roots' && vine2QuestVisible(q)) rootRows += vine2QuestRow(q); });
        if(rootRows){
          hBody += v2SectionHead('roots', '根の発掘', 'font-weight:700;font-size:13px;color:var(--emerald-deep);margin:10px 0 4px;');
          if(!vine2Collapsed('roots')) hBody += '<p class="note" style="margin-bottom:6px;">発掘の深さは今 <b>' + digDepth() + '</b> 段。根を伸ばすたびに1段ずつ深くなって、上限はないわ。</p>' + rootRows;
        }
      }
      if(tab === 'once'){
        hBody += v2SectionHead('once', '一回限りクエスト', 'font-weight:700;font-size:13px;color:var(--ink-soft);margin:12px 0 6px;');
        if(!vine2Collapsed('once')) VINE_QUESTS.forEach(function(q){ if(q.kind === 'once' && vine2QuestState(q.id).st !== 'done' && vine2QuestVisible(q)) hBody += vine2QuestRow(q); });
      }
    }
    if(v2.evtHistory && v2.evtHistory.length){
      hFoot += '<div style="font-weight:700;font-size:13px;color:var(--ink-soft);margin:12px 0 6px;">最近の出来事</div>'
        + '<p class="note">' + v2.evtHistory.map(function(hx){ return hx.text; }).join('<br>') + '</p>';
    }
    var ownedSkills = VINE_SKILLS.filter(function(s3){ return sk[s3.id]; });
    if(ownedSkills.length){
      hFoot += '<div style="font-weight:700;font-size:13px;color:var(--ink-soft);margin:12px 0 6px;">所持スキル</div>'
        + '<p class="note">' + ownedSkills.map(function(s3){ return s3.name + '（' + s3.desc + '）'; }).join(' ・ ') + '</p>';
    }
    if(v2.oqFlags && v2.oqFlags.records){
      hFoot += '<div style="font-weight:700;font-size:13px;color:var(--ink-soft);margin:12px 0 6px;">巡りの記録</div>'
        + '<p class="note">総延長 ' + v2NumBN(total) + ' m ・ 総成長 ' + v2NumBN(v2.growth || BN_ZERO) + ' m ・ 達成クエスト数 ' + vine2DoneCount() + ' ・ 兆しの力 ' + (v2.eventPower || 0) + ' ・ 環境の積み上げ（生産対数）+' + (Math.round((v2.envLog || 0) * 10) / 10)
        + ((vine2LayerLog('flower') + vine2LayerLog('bee') + vine2LayerLog('bird') + vine2LayerLog('seed') + vine2LayerLog('soil')) > 0 ? ' ・ 層別の積み上げ（生産対数）花 +' + (Math.round(vine2LayerLog('flower') * 1000) / 1000) + '／蜂 +' + (Math.round(vine2LayerLog('bee') * 1000) / 1000) + '／鳥 +' + (Math.round(vine2LayerLog('bird') * 1000) / 1000) + '／種 +' + (Math.round(vine2LayerLog('seed') * 1000) / 1000) + '／土壌 +' + (Math.round(vine2LayerLog('soil') * 1000) / 1000) : '')
        + ((v2.cycleTurns || 0) > 0 ? ' ・ 輪の恵み：輪は ' + v2.cycleTurns + ' 回まわり、生産対数 +' + (Math.round(vine2CycleLogEff(v2) * 10) / 10) : '') + '</p>';
    }
    /* alpha.126: the three parts live in persistent containers
       inside the box; a part's innerHTML is reassigned only
       when its string changed, so a subtab switch rebuilds the
       quest list alone and the common parts keep their nodes. */
    var v2HeadEl = $('vine2Head'), v2BodyEl = $('vine2TabBody'), v2FootEl = $('vine2Foot');
    if(!v2HeadEl || !v2BodyEl || !v2FootEl){
      box.innerHTML = '<div style="border-top:1px dashed var(--card-line);margin-top:12px;padding-top:12px;"><div id="vine2Head"></div><div id="vine2TabBody"></div><div id="vine2Foot"></div></div>';
      v2HeadEl = $('vine2Head'); v2BodyEl = $('vine2TabBody'); v2FootEl = $('vine2Foot');
      vine2HeadHtml = vine2BodyHtml = vine2FootHtml = null;
    }
    if(hHead !== vine2HeadHtml){ v2HeadEl.innerHTML = hHead; vine2HeadHtml = hHead; }
    if(hBody !== vine2BodyHtml){ v2BodyEl.innerHTML = hBody; vine2BodyHtml = hBody; }
    if(hFoot !== vine2FootHtml){ v2FootEl.innerHTML = hFoot; vine2FootHtml = hFoot; }
    applyVine2Tab();
  }
  /* β verification hook (same pattern as window.__MUSE_COST__):
     lets the headless harness drive and read the vine2 system.
     alpha.91: total / strands / questStrands return BN { m, e }
     objects now (they were capped doubles before); quest prog
     in the state is a BN too. Harnesses read them through
     bnLog10 / bnCmp accordingly. */
  window.__VINE2__ = {
    state: function(){ return state; },
    vine2: function(){ return vine2(); },
    tick: vine2Tick,
    total: vine2Total,
    strands: vine2Strands,
    growthRate: vine2GrowthRate,
    questMult: vine2QuestMult,
    /* beta.18: the old vine's return acceleration, exposed for
       the headless harness */
    returnN: vineReturnN,
    vineGrow: vineGrow,
    /* beta.19: the reward multiplier and the named-event boosts,
       exposed for the headless harness */
    rewardMult: vine2RewardMult,
    rewardCap: VINE2_REWARD_CAP,
    evtBoost: function(){ var b = vine2().evtBoost || {}; return { dew: b.dew || 0, bloom: b.bloom || 0, song: b.song || 0, sign: b.sign || 0 }; },
    evtBoostVal: vine2EvtBoost,
    bonusGainLog: function(pct, seconds){ return Math.round(bnLog10(bonusGain(pct, seconds)) * 1e6) / 1e6; },
    parallelMax: vine2ParallelMax,
    start: vine2StartQuest,
    alloc: vine2Alloc,
    weightTotal: vine2WeightTotal,
    questStrands: vine2QuestStrands,
    setChecked: vine2SetChecked,
    tierLocked: function(id){ return vine2TierLocked(VINE_QUEST_BY_ID[id]); },
    tierGate: function(id){ return vine2TierGateQuest(VINE_QUEST_BY_ID[id]); },
    participating: function(id){ return vine2Participating(vine2QuestState(id)); },
    checkedCount: vine2ProgCount,
    choose: vine2ChooseSkill,
    checkMilestones: vine2CheckMilestones,
    offlineGrow: vine2OfflineGrow,
    forceEvent: function(kind){ return vine2FireEvent(kind); },
    eventInfo: function(){
      var v2 = vine2();
      var b = v2.evtBuff;
      return {
        eventPower: v2.eventPower || 0,
        /* alpha.160: the merged pool's vine entries (the full
           pool and its draw live in 18-events.js pickEvent) */
        pool: vinePoolEventEntries().map(function(e){ return { kind: e.vkind, w: e.weight }; }),
        /* the vine-side factor on the merged interval: dig
           evtfreq only, gated on the vine unlock — the
           eventPower steps are gone */
        intervalMult: (typeof vineUnlocked === 'function' && vineUnlocked() && typeof digEvtMult === 'function') ? digEvtMult() : 1,
        nextIn: null, /* no vine timer any more */
        active: (b && b.until > Date.now()) ? { kind: b.kind, mult: b.mult, remainSec: Math.max(0, (b.until - Date.now()) / 1000) } : null,
        history: (v2.evtHistory || []).slice()
      };
    },
    questDef: function(id){ return VINE_QUEST_BY_ID[id] || null; },
    /* beta.51: the resolved (possibly dynamic) requirement and
       roots1's depth-priced growth grant, for the harness */
    reqOf: function(id){ var q = VINE_QUEST_BY_ID[id]; return q ? vine2ReqOf(q) : null; },
    rootsGrowth: function(depth){ return vine2RootsGrowth(depth); },
    /* alpha.123: the plain per-tick judgement and the
       latched saturation state behind the quest bars, for
       the harness */
    perTickDone: function(id){ var q = VINE_QUEST_BY_ID[id]; return q ? vine2PerTickDone(q) : false; },
    saturated: function(id){ var q = VINE_QUEST_BY_ID[id]; return q ? vine2Saturated(q) : false; },
    quests: VINE_QUEST_BY_ID,
    questList: VINE_QUESTS,
    /* alpha.215: log is the EFFECTIVE blessing production
       reads (base + saturated cycle bucket); base / cyc expose
       the two stored buckets for verification */
    cycle: function(){ var v2 = vine2(); return { log: vine2CycleLogEff(v2), base: v2.cycleLog || 0, cyc: v2.cycleLogCyc || 0, turns: v2.cycleTurns || 0 }; },
    skills: VINE_SKILLS,
    milestones: VINE2_MILESTONES,
    vineBoostLog: vineBoostLog,
    prodLogBoost: prodLogBoost,
    perSecondLog: function(){ return bnLog10(perSecond()); },
    /* beta.14: layered environment accumulation and the collapse
       state, exposed for the headless harness */
    layerLog: function(){ var v2 = vine2(); var L = (v2.layerLog && typeof v2.layerLog === 'object') ? v2.layerLog : {}; return { flower: L.flower || 0, bee: L.bee || 0, bird: L.bird || 0, seed: L.seed || 0, soil: L.soil || 0 }; },
    layerLogs: function(){ return { flower: vine2LayerLog('flower'), seedPlant: plantBoostLog(), bee: beeBoostLog(), bird: birdBoostLog(), soil: soilBoostLog(), flowerBonusLog: Math.round(bnLog10(flowerBonus()) * 1e6) / 1e6, perSecondLog: Math.round(bnLog10(perSecond()) * 1e6) / 1e6 }; },
    complete: function(id){ var q = VINE_QUEST_BY_ID[id]; if(q) vine2CompleteQuest(q); },
    isCollapsed: function(key){ return vine2Collapsed(key); },
    toggleCollapsed: function(key){ return vine2ToggleCollapsed(key); },
    /* beta.16: thin-and-wide channels — the defs, the banked
       accumulations, and one measurable readout per channel
       (each computed through the channel's real aggregation
       point, so the harness measures the game, not the table) */
    chanDefs: VINE2_CHAN_DEFS,
    chan: function(){ var v2 = vine2(); return (v2.chan && typeof v2.chan === 'object') ? v2.chan : {}; },
    chanVal: function(layer, id){ return vine2Chan(layer, id); },
    chanMult: function(layer, id){ return vine2ChanMult(layer, id); },
    chanFx: function(){
      var st = state;
      return {
        flower: { prodLog: vine2LayerLog('flower'), bloomMult: vine2ChanMult('flower', 'bloom'), flowerBonusLog: Math.round(bnLog10(flowerBonus()) * 1e6) / 1e6 },
        bee: { prodLog: beeBoostLog(), growMult: vine2ChanMult('bee', 'grow'), pollMult: vine2ChanMult('bee', 'poll'), honeyMult: vine2ChanMult('bee', 'honey'), honeyBuff: honeyBuffMult(), honeyOffline: honeyOfflineMult(), hives: st.bee ? (st.bee.hives || 0) : null, beeCap: (typeof beeCap === 'function' && st.bee) ? beeCap() : null },
        bird: { prodLog: birdBoostLog(), workMult: vine2ChanMult('bird', 'work'), breedSecAll: breedIntervalSec('all'), craftEff: craftEffMult(), improveEff: improveEffMult(), jobBirds: (typeof birdIndividualCount === 'function') ? birdIndividualCount() : null },
        seed: { prodLog: plantBoostLog(), gain100: seedGainBoosted(100), gainBig: seedGainBoosted(100000), passiveGainAll: passiveHarvestGain('all') },
        soil: { prodLog: soilBoostLog(), effLevel: soilLevel(), peak: soilPeak(), timeMult: soilAccelMult(), maturationMs: maturationMs() }
      };
    },
    beeWork: beeWork,
    beeGrow: beeGrow,
    birdWork: birdWork,
    /* beta.15: family frames, exposed for the headless harness */
    families: VINE2_FAMILIES.map(function(f){ return { fam: f.fam, dir: f.dir, ids: f.ids.slice() }; }),
    frames: function(){ var v2 = vine2(); return (v2.frames && typeof v2.frames === 'object') ? v2.frames : {}; },
    frameState: function(fam){ return vine2FrameState(fam); },
    frameQuest: function(fam){ var f = VINE2_FAM_BY_NAME[fam]; return f ? vine2FrameQuest(f) : null; },
    setFrameChecked: vine2FrameSetChecked,
    setFrameTier: vine2FrameSetTier,
    frameAlloc: vine2FrameAlloc,
    active: function(id){ var q = VINE_QUEST_BY_ID[id]; return q ? vine2QuestActive(q) : false; }
  };

