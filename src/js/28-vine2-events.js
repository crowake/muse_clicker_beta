"use strict";
  /* ================= vine2 random events (STAGE 2) ======
     A pooled random event fires while the vine phase is live.
     The pool grows with vine2.eventPower (the event-direction
     repeatable quests feed it): instant dew gains are always in,
     growth bursts join at 10, timed buffs at 30; at 80 the
     interval shrinks and instant gains grow, at 200 the interval
     shrinks further and bursts/buffs strengthen. The timer is
     TICK-DRIVEN and capped at 1 second of event time per tick
     call, so a hidden or sleeping tab can never bank event time
     (the main loop already clamps dt, and offline settlement
     never calls this — events simply do not fire offline). */
  var VINE2_EVT_LINES = {
    instant: [
      'あら、雫がひとしずく……じゃなくて、たくさん降ってきたわ。花たちが受け止めてくれたのね。',
      '葉の窪みに溜まっていた雫が、一斉にこぼれ落ちたわ。いい巡りの日ね。',
      '蜂たちが運んできたのかしら、雫の贈り物よ。ありがたく受け取って。'
    ],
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
    /* beta.19: the named events — small, recognisable faces for
       the event families' boosts to land on. Each is a weak
       (PROVISIONAL ~10%) version of an existing event kind. */
    dew: [
      '葉先で光っていた露の雫が、ぽたりと落ちて恵みになったわ。',
      '朝露みたいな小さな雫の恵みよ。ささやかだけど、確かな巡りね。'
    ],
    song: [
      '鳥の歌が聞こえるわ。蔦もつられて、少しだけ伸びたみたい。',
      'さえずりに合わせて、蔦の先が小さく踊ったわ。'
    ],
    bloom: [
      '花の香りがふわりと漂ってきたわ。庭の巡りが、しばらく少しだけ軽くなるはず。',
      'どこかの花が開いたのね。甘い香りが、そっと背中を押してくれるわ。'
    ],
    sign: [
      '気配が、ほんの少しだけ濃くなった気がするわ。……ほら、小さな恵みも連れてきた。',
      '兆しが静かに瞬いたわ。次の出来事が、少しだけ楽しみになるね。'
    ]
  };
  var VINE2_EVT_BUFF_LABEL = { prod:'生産の勢い', growth:'成長の勢い', quest:'巡りの追い風' };
  function vine2EvtIntervalMult(){
    var ep = vine2().eventPower || 0;
    var m = 1;
    if(ep >= 200) m = 0.6;
    else if(ep >= 80) m = 0.75;
    /* dig equipment (STAGE 3, coef retuned in STAGE 4): each
       equipped evtfreq property shortens the interval by
       1 / (1 + 0.01 x level) */
    m *= digEvtMult();
    return m;
  }
  function vine2EvtPool(){
    var ep = vine2().eventPower || 0;
    var pool = [{ kind:'instant', w:5 }];
    if(ep >= 10){
      pool.push({ kind:'burst', w:3 });
      /* beta.19: the named events join at the same threshold as
         burst, weight 2 each (PROVISIONAL). The existing kinds'
         weights, thresholds and the interval are unchanged. */
      pool.push({ kind:'dew', w:2 }, { kind:'song', w:2 }, { kind:'bloom', w:2 }, { kind:'sign', w:2 });
    }
    if(ep >= 30) pool.push({ kind:'buff', w:3 });
    return pool;
  }
  function vine2EvtRollNext(){ return (120 + Math.random() * 240) * vine2EvtIntervalMult(); }
  function vine2FireEvent(kind){
    var v2 = vine2();
    var ep = v2.eventPower || 0;
    var hi = ep >= 200;
    var res = { kind: kind };
    var text = '';
    if(kind === 'instant'){
      var secs = 180, mult = ep >= 80 ? 1.5 : 1;
      /* beta.19: evtBoost.dew scales this payout too (the same
         (1 + dew) factor as the main game's bonusGain) — the
         payout only, never perSecond() itself. The eventPower
         thresholds (x1.5 at 80) are unchanged. */
      var dewF = 1 + vine2EvtBoost('dew');
      var amt = bnMulNum(perSecond(), secs * mult * dewF);
      gainDew(amt);
      res.gainLog10 = bnLog10(amt);
      res.seconds = secs; res.mult = mult; res.dewBoost = dewF - 1;
      text = '雫の恵み：' + secs + '秒分の雫が降り注いだ' + (mult > 1 ? '（×' + mult + '）' : '');
    }else if(kind === 'dew' || kind === 'song' || kind === 'bloom' || kind === 'sign'){
      /* beta.19 named events (all numbers PROVISIONAL): each is
         a ~10%-strength face of an existing kind, lifted by its
         own family's boost and by sign's general factor
         (1 + evtBoost.sign), which reaches all three others. */
      var signF = 1 + vine2EvtBoost('sign');
      if(kind === 'dew'){
        var damt = bnMulNum(perSecond(), 180 * 0.1 * (1 + vine2EvtBoost('dew')) * signF);
        gainDew(damt);
        res.gainLog10 = bnLog10(damt);
        text = '露の雫：小さな雫の恵みが降り注いだ';
      }else if(kind === 'song'){
        var sadd = vine2GrowthRate(false) * 300 * 0.1 * (1 + vine2EvtBoost('song')) * signF;
        v2.growth = bnAdd(v2.growth || BN_ZERO, bnFromNumber(sadd));
        res.added = sadd;
        text = '鳥の歌：蔦が歌に合わせて伸びた（+' + (Math.round(sadd * 10) / 10) + 'm）';
      }else if(kind === 'bloom'){
        var bmult = 1 + 0.1 * (1 + vine2EvtBoost('bloom')) * signF;
        v2.evtBuff = { kind:'prod', mult: bmult, until: Date.now() + 120 * 1000 };
        res.buff = { kind:'prod', mult: bmult, dur: 120 };
        text = '花の香り：生産の勢い ×' + (Math.round(bmult * 100) / 100) + '（120秒）';
      }else{
        /* sign: a small blessing on the spot — a dew-mini or a
           song-mini at the same ~10% grade (its own family's
           boost applies; the sign general factor does not stack
           onto itself). sign's lasting role is the general
           factor above. */
        if(Math.random() < 0.5){
          var samt = bnMulNum(perSecond(), 180 * 0.1 * (1 + vine2EvtBoost('dew')));
          gainDew(samt);
          res.gainLog10 = bnLog10(samt);
          text = '気配の兆し：小さな雫の恵みが降り注いだ';
        }else{
          var sgadd = vine2GrowthRate(false) * 300 * 0.1 * (1 + vine2EvtBoost('song'));
          v2.growth = bnAdd(v2.growth || BN_ZERO, bnFromNumber(sgadd));
          res.added = sgadd;
          text = '気配の兆し：蔦がかすかに伸びた（+' + (Math.round(sgadd * 10) / 10) + 'm）';
        }
      }
    }else if(kind === 'burst'){
      var bsecs = hi ? 600 : 300;
      var add = vine2GrowthRate(false) * bsecs;
      v2.growth = bnAdd(v2.growth || BN_ZERO, bnFromNumber(add));
      res.added = add; res.seconds = bsecs;
      text = '蔦の急成長：蔦がぐんと伸びた（+' + (Math.round(add * 10) / 10) + 'm）';
    }else{
      kind = 'buff';
      res.kind = 'buff';
      var specs = [
        { kind:'prod', mult: hi ? 3 : 2, dur: 120 },
        { kind:'growth', mult: hi ? 4 : 3, dur: 180 },
        { kind:'quest', mult: hi ? 3 : 2, dur: 180 }
      ];
      var sp = specs[Math.floor(Math.random() * specs.length)];
      var dur = hi ? Math.round(sp.dur * 1.5) : sp.dur;
      v2.evtBuff = { kind: sp.kind, mult: sp.mult, until: Date.now() + dur * 1000 };
      res.buff = { kind: sp.kind, mult: sp.mult, dur: dur };
      text = '時限バフ：' + VINE2_EVT_BUFF_LABEL[sp.kind] + ' ×' + sp.mult + '（' + dur + '秒）';
    }
    if(!Array.isArray(v2.evtHistory)) v2.evtHistory = [];
    v2.evtHistory.unshift({ kind: kind, text: text });
    if(v2.evtHistory.length > 5) v2.evtHistory.length = 5;
    toast('出来事 <b>' + text + '</b>', 'ntVineEvent');
    /* alpha.85: tagged for category pacing — dig gear can drive
       this interval under a second, which used to let it own the
       speech bubble outright (see say() in 11-notices.js) */
    say(pickLine(VINE2_EVT_LINES[kind] || VINE2_EVT_LINES.instant), 'vine2evt');
    vine2Sig = '';
    return res;
  }
  function vine2EvtTick(dt){
    var v2 = vine2();
    if(!(v2.evtNext > 0)) v2.evtNext = vine2EvtRollNext();
    v2.evtTimer = (v2.evtTimer || 0) + Math.min(dt, 1);
    if(v2.evtTimer >= v2.evtNext){
      v2.evtTimer = 0;
      v2.evtNext = vine2EvtRollNext();
      var pool = vine2EvtPool(), tot = 0, i;
      for(i = 0; i < pool.length; i++) tot += pool[i].w;
      var roll = Math.random() * tot, kind = pool[0].kind;
      for(i = 0; i < pool.length; i++){ roll -= pool[i].w; if(roll <= 0){ kind = pool[i].kind; break; } }
      vine2FireEvent(kind);
    }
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
        if(bnCmp(effStrands, BN_ZERO) > 0) s.prog = bnAdd(toBN(s.prog), bnMulNum(effStrands, dt * qm * (q.kind === 'main' ? VINE2_MAIN_PROG_MULT : 1)));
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
    vine2EvtTick(dt);
    /* STAGE 3: the roots survey the soil while the phase is live */
    digTick(dt);
    vine2CheckMilestones();
    v2BatchEnd();
  }
  function vine2OfflineGrow(sec){
    if(!vineUnlocked() || !(sec > 0)) return;
    var v2 = vine2();
    /* the whole offline settlement is ONE batching unit, and it
       never advances work quests at all — only growth and the
       excavation accrue — so no repeatable can complete more
       than the single grow-type completion here */
    v2BatchBegin();
    vine2TapSync();
    v2.growth = bnAdd(v2.growth || BN_ZERO, bnFromNumber(vine2GrowthRate(true) * sec));
    /* STAGE 3: excavation also surveys offline, over the same
       capped span the caller already applied (provisional) */
    digSurveyAccrue(sec);
    VINE_QUESTS.forEach(function(q){
      if(q.reqType !== 'grow') return;
      var s = v2.quests && v2.quests[q.id];
      if(s && vine2QuestActive(q) && bnCmp(vine2TotalBN(), bnFromNumber(vine2ReqOf(q))) >= 0) vine2CompleteQuest(q);
    });
    vine2CheckMilestones();
    v2BatchEnd();
  }
  function vine2DoneCount(){
    var n = 0, qs = vine2().quests || {};
    for(var id in qs){ if(!qs[id]) continue; n += (qs[id].count || 0); if(qs[id].st === 'done') n += 1; }
    return n;
  }
  /* ---- vine2 panel rendering (inside the vine card) ---- */
  var vine2Sig = '';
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
    b = toBN(b);
    if(bnCmp(b, bnFromNumber(10000)) < 0) return v2Int(bnNumCapped(b, 1e15));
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
  var VINE2_EVTBOOST_NAME = { sign:'兆し全般の強化', bloom:'花の香りの恵みの強化', song:'鳥の歌の恵みの強化', dew:'雫ボーナスの強化' };
  function vine2RewardText(q){
    var r = (q && q.reward) || {};
    var parts = [];
    if(r.growth) parts.push('成長 +' + v2Int(r.growth) + 'm');
    /* beta.51: roots1's growth grant is priced by the current
       depth (the value a completion right now would pay), and a
       depth grant renders as its own component */
    if(q && q.dynReq === 'roots') parts.push('成長 +' + v2Int(vine2RootsGrowth(digDepth())) + 'm');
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
      ['sign','bloom','song','dew'].forEach(function(k){
        var amt = Number(r.evtBoost[k]);
        if(isFinite(amt) && amt) parts.push((VINE2_EVTBOOST_NAME[k] || k) + ' +' + v2Pct(amt) + '%');
      });
    }
    if(r.cycleLog) parts.push('輪の恵み（生産対数 +' + v2Dec(r.cycleLog) + '）');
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
       is the same >= the old double comparison made, in BN */
    return bnCmp(bnMulNum(vine2QuestStrands(q.id), vine2QuestMult() * 0.25), bnFromNumber(rq)) >= 0;
  }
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
       on every tick (see vine2PerTickDone) */
    var perTick = !tierLocked && vine2PerTickDone(q);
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
      + (perTick
        ? '<div class="bee-bar" style="margin-top:6px;"><div style="width:100%;background:var(--emerald);"></div></div>'
        : '<div class="bee-bar" style="margin-top:6px;"><div style="width:' + pct.toFixed(1) + '%;background:var(--emerald);"></div></div>')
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
       completes on every tick (see vine2PerTickDone) */
    var perTick = !tierLocked && vine2PerTickDone(q);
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
        + (perTick
          ? '<div class="bee-bar" style="margin-top:6px;"><div style="width:100%;background:var(--emerald);"></div></div>'
          : '<div class="bee-bar" style="margin-top:6px;"><div style="width:' + pct.toFixed(1) + '%;background:var(--emerald);"></div></div>')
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
  function renderVine2(force){
    var box = $('vine2Box');
    if(!box) return;
    if(!vineUnlocked()){ box.style.display = 'none'; vine2Sig = ''; vine2LastBuildAt = 0; return; }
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
      Math.round((v2.cycleLog || 0) * 100), v2.cycleTurns || 0,
      v2.milestonesHit || 0, (v2.pendingSkill || []).join(','), (v2.bonusSkill || []).join(','), vine2ProgCount(), vine2ParallelMax(),
      main ? main.id : 'none', vine2SideUnlocked() ? 1 : 0, Math.round((v2.questPow || 0) * 1000),
      v2.evtBuff ? (v2.evtBuff.kind + ':' + v2.evtBuff.mult + ':' + Math.max(0, Math.ceil((v2.evtBuff.until - Date.now()) / 1000))) : 'nobuff',
      (v2.evtHistory || []).map(function(hx){ return hx.text; }).join('~'), Math.floor(v2.evtTimer || 0), Math.floor(v2.evtNext || 0)];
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
    vine2Sig = sig;
    vine2LastBuildAt = Date.now();
    var h = '';
    h += '<div style="border-top:1px dashed var(--card-line);margin-top:12px;padding-top:12px;">'
      + '<h3 style="font-family:\'Kaisei Decol\',serif;font-size:16px;margin:0 0 6px;color:var(--emerald-deep);">蔦の巡り（重みの割り振りとクエスト）</h3>'
      + '<p class="note v2sum" style="margin-bottom:8px;">総延長 <b>' + v2NumBN(total) + ' m</b>（本数 <b>' + v2IntBN(strands) + ' 本</b>／配分中 ' + v2IntBN(wT > 0 ? strands : BN_ZERO) + ' 本・未配分 ' + v2IntBN(wT > 0 ? BN_ZERO : strands) + ' 本）・成長速度 ' + (Math.round(vine2GrowthRate(false) * 1000) / 1000) + ' m/秒・兆しの力 ' + (v2.eventPower || 0) + ((v2.rewardPow || 0) > 0 ? '・繰り返し報酬 ×' + (Math.round(vine2RewardMult() * 100) / 100) : '') + '・並列枠 ' + vine2ProgCount() + ' / ' + vine2ParallelMax() + '</p>'
      + '<p class="note" style="margin-bottom:8px;">チェックしたクエストだけが並列枠を使って本数を受け取るわ。詳しくはヘルプへ。</p>';
    h += vine2RunList();
    /* beta.20: the buff line keeps its slot even while no buff is
       active (invisible placeholder), so a buff starting or expiring
       no longer pushes everything below it up or down. */
    if(v2.evtBuff && v2.evtBuff.until > Date.now()){
      h += '<p class="note v2evt" style="margin-bottom:8px;">出来事の追い風：<b>' + (VINE2_EVT_BUFF_LABEL[v2.evtBuff.kind] || 'バフ') + ' ×' + v2.evtBuff.mult + '</b>（あと約 ' + Math.max(0, Math.ceil((v2.evtBuff.until - Date.now()) / 1000)) + ' 秒）</p>';
    }else{
      h += '<p class="note v2evt off" style="margin-bottom:8px;" aria-hidden="true">　</p>';
    }
    if(v2.pendingSkill && v2.pendingSkill.length){
      h += '<div style="border:1.5px solid var(--gold-bright);border-radius:12px;padding:10px 12px;margin-bottom:10px;">'
        + '<div style="font-weight:700;margin-bottom:4px;">蔦が育ったわ。新しい力を1つ選んで。</div>'
        + '<div style="display:flex;flex-direction:column;gap:6px;">';
      v2.pendingSkill.forEach(function(id){
        var sd = VINE_SKILL_BY_ID[id];
        if(sd) h += '<button type="button" data-v2act="skill" data-v2id="' + id + '" style="font-family:inherit;text-align:left;font-size:13.5px;font-weight:700;padding:9px 12px;border-radius:10px;border:1px solid var(--card-line);background:var(--bg);color:var(--ink);cursor:pointer;">' + sd.name + ' <span style="color:var(--gold);font-weight:700;">' + sd.desc + '</span></button>';
      });
      h += '</div></div>';
    }
    if(v2.bonusSkill && v2.bonusSkill.length){
      h += '<div style="border:1.5px solid var(--gold-bright);border-radius:12px;padding:10px 12px;margin-bottom:10px;">'
        + '<div style="font-weight:700;margin-bottom:4px;">新しい芽吹きの力よ。1つ選んで。</div>'
        + '<div style="display:flex;flex-direction:column;gap:6px;">';
      v2.bonusSkill.forEach(function(id){
        var sd = VINE_SKILL_BY_ID[id];
        if(sd) h += '<button type="button" data-v2act="skill" data-v2id="' + id + '" style="font-family:inherit;text-align:left;font-size:13.5px;font-weight:700;padding:9px 12px;border-radius:10px;border:1px solid var(--card-line);background:var(--bg);color:var(--ink);cursor:pointer;">' + sd.name + ' <span style="color:var(--gold);font-weight:700;">' + sd.desc + '</span></button>';
      });
      h += '</div></div>';
    }
    h += v2SectionHead('main', 'メインクエスト', 'font-weight:700;font-size:13px;color:var(--ink-soft);margin-bottom:6px;');
    if(!vine2Collapsed('main')){
      if(main){
        h += vine2QuestRow(main);
      }else{
        h += '<p class="note">メインクエストは今のところ全部達成したわ。……気配の先は、また新しい巡りで。</p>';
      }
    }
    if(vine2SideUnlocked()){
      if(vine2ProgCount() >= vine2ParallelMax()) h += '<p class="note" style="margin-top:8px;">並列枠がいっぱいよ（' + vine2ParallelMax() + ' 件まで同時進行）。どれかのチェックを外すか達成すると、また入れられるわ。</p>';
      h += '<div style="font-weight:700;font-size:13px;color:var(--ink-soft);margin:12px 0 6px;">繰り返しクエスト</div>';
      /* beta.18: the load (tier) unlock conditions, stated once
         for every family — gate quest names are pulled from the
         quest definitions so they can never drift from the data */
      h += '<p class="note" style="margin-bottom:8px;">負荷Ⅱはメインクエスト『' + (VINE_QUEST_BY_ID[VINE2_TIER_GATE[2]] ? VINE_QUEST_BY_ID[VINE2_TIER_GATE[2]].name : '') + '』、Ⅲは『' + (VINE_QUEST_BY_ID[VINE2_TIER_GATE[3]] ? VINE_QUEST_BY_ID[VINE2_TIER_GATE[3]].name : '') + '』、Ⅳは『' + (VINE_QUEST_BY_ID[VINE2_TIER_GATE[4]] ? VINE_QUEST_BY_ID[VINE2_TIER_GATE[4]].name : '') + '』達成で解放（全カテゴリ共通）</p>';
      /* direction -> family -> tier, family name as the heading */
      var V2_DIRS = [['env','環境バフ系'], ['self','蔦の力系'], ['evt','イベント強化系']];
      V2_DIRS.forEach(function(dpair){
        h += '<div style="font-weight:700;font-size:13px;color:var(--emerald-deep);margin:10px 0 4px;">' + dpair[1] + '</div>';
        /* beta.15: one frame per family — the frame itself is
           the family's row (its header carries the family name
           and the collapse toggle under the same key as before) */
        VINE2_FAMILIES.forEach(function(famDef){ if(famDef.dir === dpair[0]) h += vine2FrameRow(famDef); });
      });
      /* STAGE 4: the cycle capstone appears under its own
         heading once MQ15 has closed the wheel (before that it
         is neither shown nor startable) */
      var cycRows = '';
      VINE_QUESTS.forEach(function(q){ if(q.kind === 'repeat' && q.dir === 'cycle' && vine2QuestVisible(q)) cycRows += vine2QuestRow(q); });
      if(cycRows){
        h += v2SectionHead('cycle', '循環（閉じた輪）', 'font-weight:700;font-size:13px;color:var(--emerald-deep);margin:10px 0 4px;');
        if(!vine2Collapsed('cycle')) h += '<p class="note" style="margin-bottom:6px;">輪の恵み <b>+' + (Math.round((v2.cycleLog || 0) * 10) / 10) + '</b>（生産対数）・輪が閉じた回数 <b>' + (v2.cycleTurns || 0) + ' 回</b>。輪を回すたび、恵みが少しずつ積み上がるわ。</p>' + cycRows;
      }
      /* beta.51: the root-digging repeatable gets its own
         section once excavation is open (before that it is
         neither shown nor startable). Frameless like the cycle
         capstone: no load tiers, its requirement climbs with
         its own completion count. */
      var rootRows = '';
      VINE_QUESTS.forEach(function(q){ if(q.kind === 'repeat' && q.dir === 'roots' && vine2QuestVisible(q)) rootRows += vine2QuestRow(q); });
      if(rootRows){
        h += v2SectionHead('roots', '根の発掘', 'font-weight:700;font-size:13px;color:var(--emerald-deep);margin:10px 0 4px;');
        if(!vine2Collapsed('roots')) h += '<p class="note" style="margin-bottom:6px;">発掘の深さは今 <b>' + digDepth() + '</b> 段。根を伸ばすたびに1段ずつ深くなって、上限はないわ。</p>' + rootRows;
      }
      h += v2SectionHead('once', '一回限りクエスト', 'font-weight:700;font-size:13px;color:var(--ink-soft);margin:12px 0 6px;');
      if(!vine2Collapsed('once')) VINE_QUESTS.forEach(function(q){ if(q.kind === 'once' && vine2QuestState(q.id).st !== 'done' && vine2QuestVisible(q)) h += vine2QuestRow(q); });
    }
    if(v2.evtHistory && v2.evtHistory.length){
      h += '<div style="font-weight:700;font-size:13px;color:var(--ink-soft);margin:12px 0 6px;">最近の出来事</div>'
        + '<p class="note">' + v2.evtHistory.map(function(hx){ return hx.text; }).join('<br>') + '</p>';
    }
    var ownedSkills = VINE_SKILLS.filter(function(s3){ return sk[s3.id]; });
    if(ownedSkills.length){
      h += '<div style="font-weight:700;font-size:13px;color:var(--ink-soft);margin:12px 0 6px;">所持スキル</div>'
        + '<p class="note">' + ownedSkills.map(function(s3){ return s3.name + '（' + s3.desc + '）'; }).join(' ・ ') + '</p>';
    }
    if(v2.oqFlags && v2.oqFlags.records){
      h += '<div style="font-weight:700;font-size:13px;color:var(--ink-soft);margin:12px 0 6px;">巡りの記録</div>'
        + '<p class="note">総延長 ' + v2NumBN(total) + ' m ・ 総成長 ' + v2NumBN(v2.growth || BN_ZERO) + ' m ・ 達成クエスト数 ' + vine2DoneCount() + ' ・ 兆しの力 ' + (v2.eventPower || 0) + ' ・ 環境の積み上げ（生産対数）+' + (Math.round((v2.envLog || 0) * 10) / 10)
        + ((vine2LayerLog('flower') + vine2LayerLog('bee') + vine2LayerLog('bird') + vine2LayerLog('seed') + vine2LayerLog('soil')) > 0 ? ' ・ 層別の積み上げ（生産対数）花 +' + (Math.round(vine2LayerLog('flower') * 1000) / 1000) + '／蜂 +' + (Math.round(vine2LayerLog('bee') * 1000) / 1000) + '／鳥 +' + (Math.round(vine2LayerLog('bird') * 1000) / 1000) + '／種 +' + (Math.round(vine2LayerLog('seed') * 1000) / 1000) + '／土壌 +' + (Math.round(vine2LayerLog('soil') * 1000) / 1000) : '')
        + ((v2.cycleTurns || 0) > 0 ? ' ・ 輪の恵み：輪は ' + v2.cycleTurns + ' 回まわり、生産対数 +' + (Math.round((v2.cycleLog || 0) * 10) / 10) : '') + '</p>';
    }
    h += '</div>';
    box.innerHTML = h;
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
        pool: vine2EvtPool(),
        intervalMult: vine2EvtIntervalMult(),
        nextIn: (v2.evtNext > 0) ? Math.max(0, v2.evtNext - (v2.evtTimer || 0)) : null,
        active: (b && b.until > Date.now()) ? { kind: b.kind, mult: b.mult, remainSec: Math.max(0, (b.until - Date.now()) / 1000) } : null,
        history: (v2.evtHistory || []).slice()
      };
    },
    questDef: function(id){ return VINE_QUEST_BY_ID[id] || null; },
    /* beta.51: the resolved (possibly dynamic) requirement and
       roots1's depth-priced growth grant, for the harness */
    reqOf: function(id){ var q = VINE_QUEST_BY_ID[id]; return q ? vine2ReqOf(q) : null; },
    rootsGrowth: function(depth){ return vine2RootsGrowth(depth); },
    quests: VINE_QUEST_BY_ID,
    questList: VINE_QUESTS,
    cycle: function(){ var v2 = vine2(); return { log: v2.cycleLog || 0, turns: v2.cycleTurns || 0 }; },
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
        soil: { prodLog: soilBoostLog(), effLevel: soilEffectiveLevel(), timeMult: soilPassiveTimeMult() * vine2ChanMult('soil', 'time'), maturationMs: maturationMs() }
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

