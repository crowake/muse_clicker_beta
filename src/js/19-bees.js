"use strict";
  /* ================= bees & pollination ==========================
     The e20 band's spine, sized to stay the main act until the e50
     band (~30 orders of magnitude). Unlock mirrors the fruit garden's
     two-stage shape: the one-time blessing ミツバチの恵み (priced in
     the e20 band) opens the garden for the current run only, and the
     permanent-unlock receptacle is a 常駐 node — since alpha.134
     that is the root tree's bee branch head 蜂の常駐 (be_home);
     the primal tree's m_bee, the old receptacle, still counts
     too (either home unlocks the bees) — see beeUnlocked().
     Everything is deterministic: no rolls anywhere. Blooms feed an
     unpollinated pool; assigned bees visit flowers at a fixed rate,
     so the flower supply itself is the work cap （咲いた花が多いほど
     仕事量が増える）. Jobs: 採蜜 gathers honey, 受粉 turns flowers
     into 受粉した花 (a stock whose log-scaled weight lifts all
     production, and which the fruit garden later consumes — 受粉→
     実り), オートクリック has the bees tap the crystal themselves.
     The split between the three jobs is set in weights — the same
     scheme as the vine quests (alpha.117; it used to be percentages
     summing to 100, which rewrote the other jobs' numbers whenever
     one was touched) — and the head counts are apportioned from
     the weight ratio automatically. Growing the population is
     no longer a job: bees gather on their own, at a rate set by the
     current population, up to a capacity decided by the hives and
     by the flowers bloomed this run.
     Honey held in stock does nothing; 捧げる (offering) converts it
     into a timed all-production buff AND a permanent cumulative
     lift, so offering early and often beats hoarding. As hives
     grow, 分蜂 (swarming) fires in a fixed finite sequence: each
     swarm grants a free hive and opens one of six permanent 分野
     (field specialisations); once all six are open, swarming never
     happens again. Per-run state (hives, bees, pools, honey) resets
     at the first ascension; offered totals and fields persist — and
     so does lifePollinated, the lifetime pollination total, which
     pays back through bloomMult(): every bloom joins the
     unpollinated pool multiplied by a gentle logarithmic factor
     of that total, so pollination history widens the flower
     stream itself instead of adding direct firepower. */
  var BEE_FIELDS = [
    { id:'field_gather1', name:'蜜の職人',   job:'gather',    mult:1.5, desc:'採蜜の実り ×1.5' },
    { id:'field_poll1',    name:'花の使者',   job:'pollinate', mult:1.5, desc:'受粉の実り ×1.5' },
    { id:'field_rear1',    name:'共鳴の羽音', job:'auto',      mult:1.5, desc:'オートクリックの速さ ×1.5' },
    { id:'field_gather2', name:'蜜の大職人', job:'gather',    mult:2, desc:'採蜜の実り ×2' },
    { id:'field_poll2',    name:'花の大使者', job:'pollinate', mult:2, desc:'受粉の実り ×2' },
    { id:'field_rear2',    name:'大共鳴の羽音', job:'auto',      mult:2, desc:'オートクリックの速さ ×2' }
  ];
  function beeUnlocked(){
    return !!((state.tree && state.tree.be_home) || (state.primal && state.primal.m_bee) || (state.once && state.once.bees));
  }
  /* The root tree's bee branch lanes (alpha.134, placeholder
     x2 steps): 受粉の巡り multiplies how fast the pollinate
     bees VISIT flowers (the demand side of beeWork — the
     throughput axis that binds once blooms saturate the pool),
     and 群れの広がり multiplies the population's own growth
     rate in beeGrow. Neither touches yields or capacities. */
  function beeTreePollMult(){
    var m = 1;
    if(state.tree && state.tree.be_poll1) m *= 2;
    if(state.tree && state.tree.be_poll2) m *= 2;
    return m;
  }
  function beeTreeGrowMult(){
    var m = 1;
    if(state.tree && state.tree.be_grow1) m *= 2;
    if(state.tree && state.tree.be_grow2) m *= 2;
    return m;
  }
  function beeFieldCount(){
    var n = 0;
    if(state.bee && state.bee.fields) BEE_FIELDS.forEach(function(f){ if(state.bee.fields[f.id]) n++; });
    return n;
  }
  function beeFieldMult(job){
    var m = 1;
    if(!state.bee || !state.bee.fields) return m;
    BEE_FIELDS.forEach(function(f){
      if(f.job === job && state.bee.fields[f.id]) m *= f.mult;
    });
    return m;
  }
  /* alpha.77: the capacity saturates at the double ceiling
     (dblSat) — an Infinity capacity displayed as 0 through
     fmt's non-finite drop; the effective cap is the flower
     cap's min() either way.
     alpha.79 audit (numeric-core Phase 2): beeCap is a DERIVED
     value, recomputed per call — it is not one of the stored
     bee stocks, so it keeps this exact double formula. Its
     only consumers are beeEffCap (a min() against the flower
     cap, which bounds the bee count it feeds) and display;
     nothing clamps a BN pool against it, so the finite range
     stays bit-identical to alpha.78 by construction. */
  function beeCap(){ return dblSat((state.bee ? (state.bee.hives || 1) : 1) * 120 * passiveMult('bee')); }
  /* Flowers decide how many bees the forest can hold: the flower
     capacity grows with the flowers bloomed this run, and the
     effective capacity is the smaller of the hive capacity and the
     flower capacity. Bees gather on their own — growth needs no
     allocation any more. */
  /* alpha.83: state.flowers is a BN now — the capacity reads
     its quarter back as a floored double, saturating at
     DBL_MAX (the same readback the offline report deltas use).
     In the finite range floor(flowers × 0.25) is computed on
     the BN's exact integer part, so the capacity is the old
     value; past DBL_MAX the old double stock itself had
     already saturated, and beeEffCap's min() against beeCap
     (itself dblSat-bounded) keeps the effective cap finite
     either way. */
  function beeFlowerCap(){ return 25 + bnFloorNumCapped(bnMulNum(state.flowers || BN_ZERO, 0.25), DBL_MAX); }
  function beeEffCap(){ return Math.max(0, Math.min(beeCap(), beeFlowerCap())); }
  function beeGrow(dt){
    var b = state.bee;
    if(!b || bnCmp(state.flowers || BN_ZERO, BN_ZERO) <= 0) return;
    var cap = beeEffCap();
    if(!(cap > 0) || b.bees >= cap) return;
    var room = cap - b.bees;
    /* logistic-style growth: proportional to the current population
       (plus a small immigration trickle), easing off near capacity.
       vine2 (beta.16): the bee family's thin-and-wide growth
       channel multiplies the rate itself — the capacity it eases
       toward is untouched (capacities are not a repeatable tap).
       alpha.147: the 蜂 basic seed's growth share joins the same
       rate (its total-preserving split is in 20-fruit-seeds) */
    var grow = ((b.bees || 0) * 0.02 + 0.2) * (room / cap) * dt * vine2ChanMult('bee', 'grow') * beeTreeGrowMult() * seedChanMult('bee', 'grow') * spKindGrowMult();
    if(grow > 0) b.bees = Math.min(cap, b.bees + grow);
  }
  /* The job split is specified in weights (state.beeCfg.allocW) —
     the vine quests' scheme (alpha.117): each job carries an
     integer weight and the actual head counts are apportioned by
     the weight ratio, by largest remainder, so the counts always
     add up to the whole (floored) population. A weight of 0 means
     no bees on that job; if ALL weights are 0, no job gets any
     bees — the bees simply do no work (there is deliberately no
     equal-split fallback). Changing one weight never rewrites
     the others: there is no total to keep at 100. */
  var BEE_JOBS = ['gather','pollinate','auto'];
  function beeAllocW(){
    if(!state.beeCfg || typeof state.beeCfg !== 'object') state.beeCfg = defaultBeeCfg();
    if(!state.beeCfg.allocW || typeof state.beeCfg.allocW !== 'object') state.beeCfg.allocW = defaultBeeCfg().allocW;
    return state.beeCfg.allocW;
  }
  /* The effective shares (percentages) the current weights work
     out to — display only; the weights stay the source of truth. */
  function beeAllocShares(){
    var w = beeAllocW();
    var sum = (w.gather || 0) + (w.pollinate || 0) + (w.auto || 0);
    if(!(sum > 0)) return { gather:0, pollinate:0, auto:0 };
    return { gather: (w.gather || 0) / sum * 100, pollinate: (w.pollinate || 0) / sum * 100, auto: (w.auto || 0) / sum * 100 };
  }
  function beeShareText(x){
    var v = Math.round((Number(x) || 0) * 10) / 10;
    return (v % 1 === 0) ? String(Math.round(v)) : String(v);
  }
  function beeAllocCounts(){
    var total = Math.floor(state.bee ? (state.bee.bees || 0) : 0);
    var w = beeAllocW();
    var wsum = (w.gather || 0) + (w.pollinate || 0) + (w.auto || 0);
    if(!(wsum > 0) || total <= 0) return { gather:0, pollinate:0, auto:0 };
    var raw = BEE_JOBS.map(function(j){ return total * (w[j] || 0) / wsum; });
    var counts = raw.map(function(v){ return Math.floor(v); });
    var left = total - (counts[0] + counts[1] + counts[2]);
    var order = [0,1,2].sort(function(x, y){ return (raw[y] - counts[y]) - (raw[x] - counts[x]); });
    var i = 0;
    while(left > 0 && i < order.length){ counts[order[i]]++; left--; i++; }
    return { gather: counts[0], pollinate: counts[1], auto: counts[2] };
  }
  function syncBeeAlloc(){
    if(!state.bee) return;
    state.bee.alloc = beeAllocCounts();
  }
  /* Set ONE job's weight. The other two jobs' weights are never
     touched — that independence is the whole point of the weight
     scheme. 0 parks the job entirely. */
  function beeSetWeight(job, value){
    var b = state.bee;
    if(!b || !beeUnlocked()) return;
    var w = beeAllocW();
    var v = Math.round(Number(value) || 0);
    if(!isFinite(v) || v < 0) v = 0;
    if(v > BEE_W_MAX) v = BEE_W_MAX;
    w[job] = v;
    syncBeeAlloc();
  }
  function beeWeightAdjust(job, delta){
    beeSetWeight(job, (beeAllocW()[job] || 0) + (Number(delta) || 0));
  }
  /* The bees' help on the garden timers, TIME-REDUCTION form:
     instead of pulling running timers forward at a capped rate
     (the earlier speed form), the bees now discount each timer's
     DURATION at the moment the timer starts —
       duration = base / (1 + 2 x N / (N + K))
     where N is the number of bees on the オートクリック job
     (scaled by the auto fields and the 蜂 harvest passive,
     which only move the curve's approach, never its ceiling)
     and K = 2,000 （仮置き — the speed form's K = 5,000 felt
     heavy, so the approach is lighter here; retune from feel).
     The divisor saturates at 3, so a duration is cut to about
     a third at most — the same strength as the old ceiling of
     2 extra seconds per second, expressed as a discount
     instead of a rate. A timer already running keeps the
     length fixed at its start; only timers that begin later
     (the garden fruit's next cycle after a harvest, a newly
     planted株's maturation and first ripening, each following
     ripening cycle as the previous one completes) take the
     discount in force at their start. Because the bees shrink
     the whole span up front, the player's taps — still an
     absolute 1 second off the remainder, uncapped — weigh
     relatively more against what is left: that is why this
     form was chosen. The bees' dew / click settlement below
     is untouched: only the timer durations are discounted. */
  var BEE_TIMER_DISCOUNT_K = 2000;
  function beeTimerDivisor(){
    var b = state.bee;
    if(!b) return 1;
    var n = beeAllocCounts().auto;
    if(n <= 0) return 1;
    var effN = n * beeFieldMult('auto') * passiveMult('bee') * spKindAutoMult();
    if(!(effN > 0)) return 1;
    /* alpha.77: past the double ceiling effN is Infinity and
       the ratio below is Infinity / Infinity = NaN, which
       silently killed every bee timer. The divisor's own
       limit as effN grows is exactly 3 — return it. */
    if(!isFinite(effN)) return 3;
    return 1 + 2 * effN / (effN + BEE_TIMER_DISCOUNT_K);
  }
  function beeTimerDurationMs(baseMs){
    return Math.round(baseMs / beeTimerDivisor());
  }
  /* Bees on the オートクリック job tap the crystal themselves: each
     bee taps once per 10 seconds (sped up by the auto fields), and
     every tap yields the normal per-tap gain and grows the vines a
     little, just like a gentle tap of the player's own. */
  function beeAutoTap(dt){
    var b = state.bee;
    if(!b) return;
    var n = beeAllocCounts().auto;
    if(n <= 0) return;
    /* Auto-clicks are settled by calculation, not simulated tap
       by tap: the accumulator fills at the taps-per-second RATE,
       and each completed tap is paid out in bulk — the click
       counters and the dew in one arithmetic step, vine growth
       capped exactly as before. The totals are identical to the
       old per-tap loop; what is gone is the loop itself, which
       could fire thousands of gainDew calls inside a single tick
       after the tab had been asleep (taps backlogged over the
       clamped dt) and stall the main thread. */
    /* The bees no longer pull running timers: their help on
       the garden timers is a duration discount baked in when
       each timer starts (see beeTimerDivisor), so there is
       nothing per-tick to settle here. */
    /* alpha.77: the accumulator saturates (dblAddSat) — an
       Infinity rate here used to bank Infinity taps, which
       exported the click counters as null. taps stays a
       finite double, so bnMulNum below keeps working at any
       magnitude. alpha.83: the counters themselves are BNs
       now and take taps through bnAdd (see below). */
    b.autoAcc = dblAddSat(b.autoAcc, n * 0.1 * beeFieldMult('auto') * passiveMult('bee') * spKindAutoMult() * dt);
    var taps = Math.floor(b.autoAcc);
    if(taps <= 0) return;
    b.autoAcc -= taps;
    /* alpha.83: the click counters are BNs now — taps is a
       finite double by construction (the floor of the
       dblSat-clamped accumulator, so at most DBL_MAX), hence
       bnFromNumber(taps) is the whole conversion and no
       log-space composition is needed; the alpha.77 dblAddSat
       on the counters themselves is replaced by bnAdd. */
    state.clicks = bnAdd(state.clicks || BN_ZERO, bnFromNumber(taps));
    state.stats.totalClicks = bnAdd(state.stats.totalClicks || BN_ZERO, bnFromNumber(taps));
    gainDew(bnMulNum(clickGain(), taps));
    var steps = Math.min(taps, 6);
    for(var j = 0; j < steps; j++) growStep();
  }
  /* The bee lift, in log10 space, folded into finishProd like the
     plant boost: the pollinated stock weighs 2.0 per decade of
     flowers, and the lifetime offered honey adds a permanent 1.55
     per decade — the permanent part applies even in runs where the
     garden itself is not open, because offered honey is a 常駐
     strengthening, not a per-run one. */
  /* Lifetime pollination pays back as FLOW, not firepower: every
     flower a bee has ever pollinated (lifePollinated — a permanent
     total that survives natural rotation, like the offered honey
     and the birds' carried seeds) widens the stream of new blooms.
     Each bloom joins the unpollinated pool multiplied by this
     factor, so a forest with a long pollination history keeps its
     unpollinated flowers stocked instead of the bees draining
     them as fast as they open. The curve is logarithmic — half a
     multiplier point per decade of lifetime pollination — so it
     grows gently and never runs away: ×1 at 0, about ×2.9 at
     five thousand, ×4 at a million. */
  function bloomMult(){
    if(!state.bee) return 1;
    var ll = bnLog10p1(state.bee.lifePollinated || BN_ZERO);
    return ll > 0 ? 1 + 0.5 * ll : 1;
  }
  /* One-time blessings widen the same stream multiplicatively:
     each owned 花の供給 blessing (bloom field) multiplies the
     amount a bloom adds to the unpollinated pool, on top of the
     lifetime-pollination factor above. Per-run like every other
     blessing — ascension returns them to the forest. */
  function onceBloomMult(){
    return onceAggregates().bloom;
  }
  function beeBoostLog(){
    if(!state.bee) return digPropLogSum('beelog') + vine2LayerLog('bee');
    var L = passiveLog('bee');
    var oLogB = bnLog10p1(state.bee.offered || BN_ZERO);
    if(oLogB > 0) L += 1.55 * oLogB;
    if(beeUnlocked()){
      var pLogB = bnLog10p1(state.bee.pollinated || BN_ZERO);
      /* alpha.148: the flower.poll kind （受粉した花の効果量）
         adds onto this 2.0 coefficient — saturating at +0.1,
         far below the sweep's 0.15–0.25 wall */
      if(pLogB > 0) L += (2.0 + spKindPollCoef()) * pLogB;
    }
    /* dig equipment (STAGE 3): equipped beelog properties add
       into this same layer aggregate */
    L += digPropLogSum('beelog');
    /* vine2 (beta.14): the bee-family repeatable quests' layered
       accumulation adds into this same layer aggregate */
    L += vine2LayerLog('bee');
    return L;
  }
  /* alpha.79: a bee-work yield as a BigNumber, composed in log
     space from the visit count and its double factors. The old
     code multiplied the factors out as a double and saturated
     the sum (dblAddSat); composing the product's log keeps the
     finite range equal (within bn()'s rounding contract) and
     lets the yield itself pass the old double ceiling. A zero
     or non-positive factor yields zero, as the old product did. */
  function beeYieldBN(base, fs){
    if(!(base > 0)) return BN_ZERO;
    var L = Math.log10(base);
    for(var i = 0; i < fs.length; i++){
      if(!(fs[i] > 0)) return BN_ZERO;
      if(!isFinite(fs[i])){ bnNonFiniteDrops++; return BN_ZERO; }
      L += Math.log10(fs[i]);
    }
    return bnFromLog10(L);
  }
  function beeWork(dt){
    var b = state.bee;
    if(!b) return;
    var a = beeAllocCounts();
    /* alpha.134: the tree's 受粉の巡り lane multiplies the
       pollinate demand itself (flowers visited per second) —
       processing speed, not yield; the gather side is untouched. */
    /* alpha.160: 香りに集う (the reworked vine event) speeds
       the bees' WORK itself while it lives — both demands
       scale by it, so visits per second rise on both sides.
       The auto-click job is a different seat and is untouched. */
    var beeWorkBoost = (typeof evtSpeedMult === 'function') ? evtSpeedMult('bloombee') : 1;
    var demG = (a.gather || 0) * dt * beeWorkBoost, demP = (a.pollinate || 0) * dt * beeTreePollMult() * spKindPollSpeedMult() * beeWorkBoost;
    var dem = demG + demP;
    if(dem > 0 && bnCmp(b.unpollinated || BN_ZERO, BN_ZERO) > 0){
      /* the demand scale factor, read off the pool's log so the
         pool itself is never materialised as a double */
      var unLog = bnLog10(b.unpollinated), demLog = Math.log10(dem);
      var sc = unLog >= demLog ? 1 : Math.pow(10, unLog - demLog);
      var vG = demG * sc, vP = demP * sc;
      b.unpollinated = bnSub(b.unpollinated, bnFromNumber(vG + vP));
      /* alpha.137: the visited flowers are USED UP — they fall
         to the forest floor and become the humus layer's
         supply (the forest's metabolism: the humus strength
         grows on what the bees consume, never on the soil's
         depth). The count is banked on the permanent side;
         humusSync (23-soil.js) turns it into litter. Online
         ticks and the offline settlement's hourly steps both
         run through here, so both feed the same bank. */
      if(state.humus && isFinite(vG + vP) && vG + vP > 0)
        state.humus.consumed = (state.humus.consumed || 0) + (vG + vP);
      /* 蜂の種 lifts the bees' whole work, wide and shallow
         (alpha.147): its gathering share sits in the honey
         factor list and its pollination share in the pollination
         list — seedChanMult's total-preserving split of the one
         seed factor (see 20-fruit-seeds). The extra honey then
         flows into 蜜の加護 through offering, as designed. The
         蜂 harvest passive frames the bees' whole work rate —
         gathering and pollinating alike */
      /* the 蜂 SPECIALIZED passive multiplies the GATHERING side
         only (this line) — pollination below never reads it */
      /* vine2 (beta.16): the bee family's thin-and-wide honey and
         pollination channels multiply their own side's yield,
         beside the field / seed / passive factors already here */
      /* alpha.79: honey / pollinated / lifePollinated accumulate
         as BigNumbers (bnAdd over log-composed yields) — the
         alpha.77 dblAddSat saturation on these three stocks is
         retired with the double ceiling itself. All three are
         read back through log10(1 + x) (beeBoostLog, bloomMult,
         honeyBuffMult) or spent in bounded amounts. */
      b.honey = bnAdd(b.honey, beeYieldBN(vG, [beeFieldMult('gather'), seedChanMult('bee', 'gather'), passiveMult('bee'), spKindGatherMult(), vine2ChanMult('bee', 'honey')]));
      var gainP = beeYieldBN(vP, [beeFieldMult('pollinate'), seedChanMult('bee', 'poll'), passiveMult('bee'), vine2ChanMult('bee', 'poll')]);
      b.pollinated = bnAdd(b.pollinated, gainP);
      /* every pollinated flower also lands in the lifetime total,
         which never resets — it is what bloomMult() reads */
      b.lifePollinated = bnAdd(b.lifePollinated, gainP);
    }
  }
  function checkBeeActive(){
    if(!state.bee) return;
    if(beeUnlocked() && !state.bee.started){
      state.bee.started = true;
      if(state.bee.hives < 1) state.bee.hives = 1;
      /* the job split is not touched here at all: it lives in
         state.beeCfg, outside the garden, and syncBeeAlloc derives
         the head counts from it */
      if(state.bee.bees <= 0){ state.bee.bees = 30; syncBeeAlloc(); }
      notifyNew('bee', 'ミツバチと受粉');
      sayPriority('ねえ{PlayerName}、聞こえる？ 花の香りに誘われて、ミツバチが森へ集まってきたわ。咲いた花は、蜂が訪れてこそ資源になるの。蜂の園で、仕事を割り振ってちょうだい。');
    }
  }
  function hiveCost(){
    return bnFromLog10(17 + ((state.bee.hives || 1) - 1) * 0.85 + Math.log10(upgPriceMult()));
  }
  function buyHive(){
    if(!beeUnlocked()) return;
    var c = hiveCost();
    if(bnCmp(state.dew, c) < 0) return;
    state.dew = bnSub(state.dew, c);
    state.bee.hives = (state.bee.hives || 1) + 1;
    say('新しい巣箱よ。蜂たちの家が増えたわ。');
    checkSwarm();
    refresh();
    saveGame(true);
  }
  /* Hive bulk purchase （巣箱のまとめ買い）— the reward of the
     蜂群 achievement 千匹の羽音 (hive_t1000: a run whose bees pass
     1,000). Buys hives one at a time while the dew lasts, running
     the swarm check after each single purchase, so fields open
     exactly as they would for the same number of individual clicks
     (one field per purchase event, latched per bought-hive count). */
  /* β cheat override: same arrangement as onceBulkUnlocked — the
     cheat vault can hold this gate open without granting the
     achievement (or its bonus). Inert without the cheat block. */
  function hiveBulkUnlocked(){
    return !!(state.ach && state.ach.hive_t1000) ||
      (typeof __betaCheatUnlocks !== 'undefined' && !!__betaCheatUnlocks.hiveBulk);
  }
  /* 前回の構成で植える gate (beta.30): the reward of the 植え継ぎ
     achievement 巡りの植え継ぎ (replant_t4500). */
  /* β cheat override: same arrangement as onceBulkUnlocked — the
     cheat vault can hold this gate open without granting the
     achievement (or its bonus). Inert without the cheat block. */
  function gardenReplantUnlocked(){
    return !!(state.ach && state.ach.replant_t4500) ||
      (typeof __betaCheatUnlocks !== 'undefined' && !!__betaCheatUnlocks.gardenReplant);
  }
  function buyHivesBulk(){
    if(!beeUnlocked() || !hiveBulkUnlocked()) return;
    var n = 0;
    while(n < 100000){
      var c = hiveCost();
      if(bnCmp(state.dew, c) < 0) break;
      state.dew = bnSub(state.dew, c);
      state.bee.hives = (state.bee.hives || 1) + 1;
      n++;
      checkSwarm();
    }
    if(!n) return;
    say('巣箱を ' + fmt(n) + ' 個、まとめて増やしたわ。蜂たちの家が一気に広がったの。');
    toast('巣箱を <b>' + fmt(n) + ' 個</b> まとめて増やしたわ', 'ntBeeOp');
    refresh();
    saveGame(true);
  }
  /* 蜜の加護 is ONE single buff (flagged honey:true), never a stack
     of parallel instances. Its multiplier is derived from the
     lifetime offered total (捧げ累計, state.bee.offered) with the
     same log curve as before — (1 + offered)^0.78 — so the first
     100-honey offering still shows ×36.59, and re-offering updates
     that one value instead of multiplying instances together. */
  function honeyBuffLabel(m, s){ return '蜜の加護：全生産 ' + fmtMult(m) + '（あと ' + s + ' 秒）'; }
  function honeyBuffMult(){
    var off = (state.bee && state.bee.offered) || BN_ZERO;
    /* vine2 (beta.16): the bee family's thin-and-wide blessing
       channel multiplies the multiplier an offering earns.
       alpha.147: the 蜂 basic seed's blessing share (its
       offering-side slice of the widening) joins the same
       product — the offering conversion itself stays 1:1,
       so this multiplier is the offering side's dial. */
    /* alpha.77: the product saturates (dblSat) — the buff's
       multiplier is read back through log10 in buffLog, so an
       Infinity here would zero production for the buff's whole
       duration. alpha.79: offered is a BN now and its log is
       read through bnLog10p1; the dblSat exit stays, since the
       buff multiplier itself is a bounded double by design. */
    return dblSat(pow10Sat(0.78 * bnLog10p1(off)) * vine2ChanMult('bee', 'hbuff') * seedChanMult('bee', 'bless') * spKindBlessMult());
  }
  /* β時間加速 (BetaCheat, β only — never port to production):
     the cheat's speed multiplier as a property of the game's
     whole time flow, not of any single timer. It works in two
     halves. dt-driven systems (dew production, bee / bird /
     vine work, the critical timer) take the main loop's dt,
     which the loop scales by __betaTimeSpeed. Everything that
     instead reads an absolute-time anchor is pulled closer by
     the extra span each tick — freezeOffline's shift run in
     the opposite direction — so a deadline behaves exactly as
     if that much more time had passed: the soil's wall-clock
     anchor (soilSync then credits the extra digging time),
     the garden fruit timer, each株's maturation / production
     end / ripening anchors (the hourly passive supply derives
     from m/u, so it follows on its own), the birds' distant
     groves and breed / craft job starts, buff expiries (event
     buffs and the honey blessing), the random-event schedule
     and pity timer, and the ascension cooldown. Anchors are
     only moved while they read as live bookkeeping (> 0, the
     freezeOffline convention); a deadline may cross into the
     past — that is the point, the next settle sees it as due.
     Deliberately NOT shifted: savedAt and fruit.clearedAt
     (save integrity and the offline settlement stay on real
     time — acceleration is a live-session verification tool
     and never reaches into an absence), and the UI / input
     cadences (say and sfx throttles, the tap-speed egg),
     which measure the player's real actions, not the
     forest's clock. */
  var __betaTimeSpeed = 1; /* published by BetaCheat from vault.speed */
  function betaAdvanceAnchors(extraMs){
    if(!(extraMs > 0)) return;
    if(state.soil && state.soil.lastAt > 0)
      state.soil.lastAt = Math.max(1, state.soil.lastAt - extraMs);
    if(state.fruit){
      if(state.fruit.nextAt > 0) state.fruit.nextAt = Math.max(1, state.fruit.nextAt - extraMs);
      if(state.fruit.plants) state.fruit.plants.forEach(function(p){
        if(p.m > 0) p.m -= extraMs;
        if(p.u > 0) p.u -= extraMs;
        if(p.r > 0) p.r -= extraMs;
      });
    }
    if(state.bird && state.bird.groves) state.bird.groves.forEach(function(g){ if(g.u > 0) g.u -= extraMs; });
    if(state.bphase && Array.isArray(state.bphase.jobs)) state.bphase.jobs.forEach(function(j){
      if(j && j.start > 0){ var ns = j.start - extraMs; if(ns > 0) j.start = ns; }
    });
    for(var bi = 0; bi < activeBuffs.length; bi++) activeBuffs[bi].until -= extraMs;
    if(nextEventAt > 0) nextEventAt -= extraMs;
    if(pendingOrb) orbExpiresAt -= extraMs;
    lastEventSpawnAt -= extraMs;
    if(state.lastAscAt > 0) state.lastAscAt = Math.max(1, state.lastAscAt - extraMs);
  }

  /* Offline settlement applies 蜜の加護 at HALF strength in the
     exponent (decision 2026-11-27): the offline multiplier is
     (1 + offered)^0.39 — the square root of the live blessing's
     (1 + offered)^0.78 above. It is a single constant across
     the whole absence, applied to the offline dew as a whole
     (the auto channel AND the bees' auto-click channel) in
     applyOffline. It never touches bee growth or the
     pollination accumulation itself, so it opens no compounding
     path; offering stays a manual act, never automated. The
     bee layer's permanent lift (1.55 x log10(1 + offered) in
     beeBoostLog) is not a buff and is unchanged. */
  function honeyOfflineMult(){
    var off = (state.bee && state.bee.offered) || BN_ZERO;
    /* the offline half-strength relation is kept against the
       live blessing INCLUDING the beta.16 blessing channel:
       the square root of its (1 + acc) factor. alpha.147: the
       蜂 basic seed's blessing share joins under the same
       square root, keeping the half-strength relation exact */
    /* alpha.77: saturates like honeyBuffMult (see there).
       alpha.79: the offered log reads through bnLog10p1. */
    return dblSat(pow10Sat(0.39 * bnLog10p1(off)) * Math.sqrt(vine2ChanMult('bee', 'hbuff')) * Math.sqrt(seedChanMult('bee', 'bless')) * Math.sqrt(spKindBlessMult()));
  }
  function findHoneyBuff(){
    for(var i = 0; i < activeBuffs.length; i++){ if(activeBuffs[i].honey) return activeBuffs[i]; }
    return null;
  }
  /* Defensive consolidation: if duplicate honey entries somehow
     exist, fold them into a single entry — keep the furthest
     expiry and the cumulative-derived multiplier, drop the rest
     (their factors must not multiply each other). */
  function collapseHoneyBuffs(){
    var honey = [], rest = [];
    activeBuffs.forEach(function(bf){ (bf.honey ? honey : rest).push(bf); });
    if(honey.length <= 1){
      if(honey.length === 1){ var m0 = honeyBuffMult(); honey[0].mult = m0; honey[0].baseMult = m0; honey[0].labelFn = honeyBuffLabel; }
      return;
    }
    var keep = honey[0];
    honey.forEach(function(bf){ if(bf.until > keep.until) keep = bf; });
    var m = honeyBuffMult();
    keep.mult = m; keep.baseMult = m; keep.kind = 'all'; keep.labelFn = honeyBuffLabel;
    activeBuffs = rest.concat([keep]);
  }
  /* Offering honey: stock honey is inert, so the design pays for
     using it — a timed all-production buff (蜜の加護) plus growth
     of the permanent cumulative lift in beeBoostLog. Re-offering
     while the blessing is active does NOT create a new instance:
     it updates the existing blessing's single multiplier to the
     value derived from the new offered cumulative total. The
     blessing's clock, however, is only (re)started by a full
     single offering of 100 honey: an offering of 100+ refreshes
     the remaining time to a full 5 minutes (or starts the
     blessing if none is running), while a partial offering of
     fewer than 100 still adds to the cumulative total — and so
     to the multiplier — but never creates, refreshes or extends
     the blessing's remaining time. */
  function offerHoney(amount){
    var b = state.bee;
    if(!b || !beeUnlocked()) return;
    /* alpha.79: the offering moves in BN — the amount taken is
       the honey stock's integer part, capped by the requested
       amount (100 from the button, Infinity for 全部捧げる);
       the alpha.77 dblAddSat on offered is retired with the
       stock's BN conversion. */
    var avail = bnFloor(b.honey || BN_ZERO);
    var H = avail;
    if(isFinite(amount)){
      var amtBN = bnFromNumber(Math.max(0, Math.floor(amount)));
      if(bnCmp(avail, amtBN) > 0) H = amtBN;
    }
    if(bnCmp(H, BN_ZERO) <= 0) return;
    b.honey = bnSub(b.honey, H);
    b.offered = bnAdd(b.offered, H);
    var fullOffering = bnCmp(H, bnFromNumber(100)) >= 0;
    var mult = honeyBuffMult();
    collapseHoneyBuffs();
    var existing = findHoneyBuff();
    if(existing){
      existing.mult = mult;
      existing.baseMult = mult;
      existing.labelFn = honeyBuffLabel;
      if(fullOffering) existing.until = Date.now() + 300 * 1000;
    }else if(fullOffering){
      activeBuffs.push({ kind:'all', honey:true, mult:mult, until: Date.now() + 300 * 1000, baseMult: mult,
        labelFn: honeyBuffLabel });
    }
    if(fullOffering){
      toast('蜂蜜を捧げた <b>蜜の加護 ' + fmtMult(mult) + '</b>（5分）／捧げた累計 ' + fmt(bnFloor(b.offered)) + ' 個', 'ntBeeOp');
      say('蜂蜜を捧げたわ。森が甘く光ってる……この加護と、捧げ物の積み重ねが、森を底上げするの。');
    }else if(existing){
      toast('蜂蜜を捧げた（累計 ' + fmt(bnFloor(b.offered)) + ' 個）<b>蜜の加護 ' + fmtMult(mult) + '</b> に育ったけれど、100個未満だから加護の残り時間は延びていないわ', 'ntBeeOp');
      say('少しだけ捧げたわ。積み重ねにはなったけれど、加護の時間を延ばすには100個まとめて捧げてちょうだい。');
    }else{
      toast('蜂蜜を捧げた（累計 ' + fmt(bnFloor(b.offered)) + ' 個）100個未満だから、蜜の加護はまだ付いていないわ', 'ntBeeOp');
      say('少しだけ捧げたわ。積み重ねにはなったけれど、蜜の加護が付くのは100個まとめて捧げたときよ。');
    }
    chime();
    refresh();
    saveGame(true);
  }
  /* Swarming: the i-th field (in BEE_FIELDS order) opens when the
     number of hives the player has actually bought this run
     reaches 2 + i. Each swarm also splits off a free hive, but
     that free hive does NOT count toward the next threshold
     (b.freeHives tracks the free hives granted this run, and the
     threshold is checked against hives - freeHives), and a swarm
     fires at most ONE field per hive-purchase event:
     b.swarmLatch records the bought-hive count consumed by the
     last swarm, so neither the free hive, nor the per-tick
     re-checks, nor a reload can chain the remaining fields open
     — the next field needs the next hive purchase. Fields are
     permanent; with all six open the sequence is complete and
     swarming stops for good. */
  function checkSwarm(){
    var b = state.bee;
    if(!b || !beeUnlocked()) return;
    if(!b.fields) b.fields = {};
    var owned = beeFieldCount();
    if(owned >= BEE_FIELDS.length) return;
    /* fields open strictly in order; count the owned prefix */
    var prefix = 0;
    while(prefix < BEE_FIELDS.length && b.fields[BEE_FIELDS[prefix].id]) prefix++;
    if(prefix >= BEE_FIELDS.length) return;
    /* bought hives this run = total hives minus the free hives
       split off by swarms this run (both reset at ascension) */
    var bought = (b.hives || 1) - Math.floor(b.freeHives || 0);
    if(bought < 2 + prefix) return;
    /* one field per purchase event: if this bought-hive count was
       already consumed by a swarm, wait for the next purchase */
    if(bought <= Math.floor(b.swarmLatch || 0)) return;
    var f = BEE_FIELDS[prefix];
    b.fields[f.id] = true;
    b.swarms = (b.swarms || 0) + 1;
    b.freeHives = Math.floor(b.freeHives || 0) + 1;
    b.hives = (b.hives || 1) + 1;
    b.swarmLatch = bought;
    notifyNew('bee:' + f.id, '分蜂「' + f.name + '」');
    toast('分蜂が起きたわ <b>巣 +1</b>・分野「' + f.name + '」が開けた（' + f.desc + '）', 'ntSwarm');
    say('分蜂よ、{PlayerName}！ 巣が分かれて、新しい分野「' + f.name + '」が育ち始めたわ。', 'swarm');
    fanfare();
    /* no recursion, no chaining: one swarm opens exactly one field */
  }
  function buildBee(){
    var hb = $('beeHiveBtn');
    if(hb) hb.addEventListener('click', buyHive);
    var hbb = $('beeHiveBulkBtn');
    if(hbb) hbb.addEventListener('click', buyHivesBulk);
    var o1 = $('beeOffer100');
    if(o1) o1.addEventListener('click', function(){ offerHoney(100); });
    var o2 = $('beeOfferAll');
    if(o2) o2.addEventListener('click', function(){ offerHoney(Infinity); });
    document.querySelectorAll('#beeJobs button[data-job]').forEach(function(btn){
      btn.addEventListener('click', function(){
        var job = btn.getAttribute('data-job'), act = btn.getAttribute('data-act');
        if(act === 'zero') beeSetWeight(job, 0);
        else beeWeightAdjust(job, Number(act) || 0);
        refresh();
        saveGame(true);
      });
    });
    var card = $('beeCard');
    if(card) card.addEventListener('click', function(){ clearNewsAt('card:bee'); });
  }
  var beeJobBtns = null;
  /* alpha.95: the summary's growing phrase ("・蜂は花に集まって自動で
     増えているわ") used to switch on floor(bees) < effCap directly, so
     a population riding the flower-set capacity boundary made the
     sentence flicker in and out as count and capacity kept crossing
     (observed in the alpha.77 flight: bees 93,982–94,070 sitting on
     the boundary). The switch now has a deadband: the phrase hides
     only when the population actually reaches the cap, and once
     hidden it does not return until the population falls clearly
     below the cap (under BEE_PHRASE_HYST_RATIO of it). Runtime-only
     latch — never written to the save; on load it starts unjudged
     and the first render applies the old plain condition. */
  var BEE_PHRASE_HYST_RATIO = 0.98;
  var beePhraseGrowing = null;
  function beePhraseIsGrowing(beesFloor, effCap){
    if(!(effCap > 0)){ beePhraseGrowing = false; return false; }
    if(beePhraseGrowing === null){ beePhraseGrowing = beesFloor < effCap; return beePhraseGrowing; }
    if(beePhraseGrowing){ if(beesFloor >= effCap) beePhraseGrowing = false; }
    else if(beesFloor < effCap * BEE_PHRASE_HYST_RATIO) beePhraseGrowing = true;
    return beePhraseGrowing;
  }
  function renderBee(){
    var card = $('beeCard');
    if(!card) return;
    var unl = beeUnlocked();
    card.style.display = unl ? '' : 'none';
    var tile = $('statBeeTile');
    if(tile) tile.style.display = unl ? '' : 'none';
    if(!unl) return;
    var b = state.bee;
    syncBeeAlloc();
    var a = b.alloc || { gather:0, pollinate:0, auto:0 };
    var wts = beeAllocW();
    var shares = beeAllocShares();
    var effCap = beeEffCap();
    $('stPollinated').textContent = fmt(bnFloor(b.pollinated || BN_ZERO));
    var nt = $('beeNew');
    if(nt) nt.style.display = (state.news && state.news['bee']) ? '' : 'none';
    var sumEl = $('beeSummary');
    if(sumEl) sumEl.textContent = '蜂 ' + fmt(Math.floor(b.bees)) + ' / ' + fmt(effCap) + ' 匹（巣 ' + (b.hives || 1) + '・受け入れ容量は巣 ' + fmt(beeCap()) + ' と咲いた花 ' + fmt(bnFloor(state.flowers || BN_ZERO)) + ' 輪から）' + (beePhraseIsGrowing(Math.floor(b.bees), effCap) ? '・蜂は花に集まって自動で増えているわ' : '') + '／未受粉の花 ' + fmt(bnFloor(b.unpollinated || BN_ZERO)) + ' 輪／受粉した花 ' + fmt(bnFloor(b.pollinated || BN_ZERO)) + ' 輪／蜂蜜 ' + fmt(bnFloor(b.honey || BN_ZERO)) + ' 個';
    var boostEl = $('beeBoostInfo');
    if(boostEl){
      var pLog = 2.0 * bnLog10p1(b.pollinated || BN_ZERO);
      var oLog = 1.55 * bnLog10p1(b.offered || BN_ZERO);
      boostEl.textContent = '蜂の力：全生産 ×' + fmtMultCoreBN(bnFromLog10(beeBoostLog())) + '（受粉の蓄え ×' + fmtMultCoreBN(bnFromLog10(pLog)) + ' ＋ 捧げ物の常駐 ×' + fmtMultCoreBN(bnFromLog10(oLog)) + '・捧げた累計 ' + fmt(bnFloor(b.offered || BN_ZERO)) + ' 個）';
    }
    var lifeEl = $('beeLifeInfo');
    if(lifeEl){
      lifeEl.textContent = '生涯の受粉：' + fmt(bnFloor(b.lifePollinated || BN_ZERO)) + ' 輪（自然転輪でも残る累計）・開花のたびに未受粉の花が増える量 ×' + (bloomMult() * onceBloomMult()).toFixed(2);
    }
    BEE_JOBS.forEach(function(job){
      var el = $('beeN_' + job);
      if(el) el.textContent = fmt(a[job] || 0);
      var wel = $('beeW_' + job);
      if(wel) wel.textContent = String(wts[job] || 0);
      var sel = $('beeShare_' + job);
      if(sel) sel.textContent = beeShareText(shares[job] || 0);
      var bar = $('beeBar_' + job);
      if(bar) bar.style.width = (shares[job] || 0) + '%';
    });
    /* the job buttons are static markup (wired once in buildBee);
       the list is queried once and reused instead of re-querying
       the document on every 250ms render (v3.6.2). A weight can
       always grow; the zero / minus buttons park at 0. */
    if(!beeJobBtns) beeJobBtns = document.querySelectorAll('#beeJobs button[data-job]');
    beeJobBtns.forEach(function(btn){
      var job = btn.getAttribute('data-job'), act = btn.getAttribute('data-act'), wv = wts[job] || 0;
      if(act === 'zero') btn.disabled = wv <= 0;
      else if(act.charAt(0) === '-') btn.disabled = wv <= 0;
      else btn.disabled = false;
      btn.classList.toggle('active', false);
    });
    var hb = $('beeHiveBtn');
    if(hb){
      hb.textContent = '巣箱を増やす（しずく ' + fmt(hiveCost()) + '）';
      hb.disabled = bnCmp(state.dew, hiveCost()) < 0;
    }
    var bulkUnlB = hiveBulkUnlocked();
    if(bulkUnlB) notifyNew('hivebulk', '巣箱のまとめ買い');
    var bb = $('beeHiveBulkBtn');
    if(bb){
      bb.style.display = bulkUnlB ? '' : 'none';
      if(bulkUnlB) bb.disabled = bnCmp(state.dew, hiveCost()) < 0;
    }
    var bh = $('beeBulkHint');
    if(bh) bh.style.display = bulkUnlB ? 'none' : '';
    var o1 = $('beeOffer100');
    if(o1) o1.disabled = bnCmp(b.honey || BN_ZERO, bnFromNumber(100)) < 0;
    var o2 = $('beeOfferAll');
    if(o2) o2.disabled = bnCmp(b.honey || BN_ZERO, bnFromNumber(1)) < 0;
    var fi = $('beeFieldInfo');
    if(fi){
      var owned = beeFieldCount();
      if(owned >= BEE_FIELDS.length){
        fi.textContent = '分野：全部揃ったわ（' + BEE_FIELDS.map(function(f){ return f.name; }).join('・') + '）。これ以上の分蜂は起きないの。';
      }else{
        var prefix = 0;
        while(prefix < BEE_FIELDS.length && b.fields && b.fields[BEE_FIELDS[prefix].id]) prefix++;
        var next = BEE_FIELDS[prefix];
        var ownedNames = BEE_FIELDS.filter(function(f){ return b.fields && b.fields[f.id]; }).map(function(f){ return f.name; });
        /* the free hive from a swarm does not count toward the next
           threshold, so the target is the total hive count at the
           moment of the purchase that will trigger the next swarm */
        var boughtNow = (b.hives || 1) - Math.floor(b.freeHives || 0);
        var buysNeeded = (2 + prefix) - boughtNow;
        if(buysNeeded < 1) buysNeeded = 1;
        fi.textContent = '分野：' + (ownedNames.length ? ownedNames.join('・') : 'まだ開けていない') + '（' + owned + ' / ' + BEE_FIELDS.length + '）・次の分蜂は巣 ' + ((b.hives || 1) + buysNeeded) + ' 個で「' + next.name + '」（' + next.desc + '）';
      }
    }
  }

