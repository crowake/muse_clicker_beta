"use strict";
  /* ================= derived values ================= */
  function achCount(){ var n = 0; for(var id in state.ach){ if(state.ach[id]) n++; } return n; }
  /* ---- multiplier aggregate caches (v3.6.2) -------------------
     achBonusMult / achLogBonus / onceMult / onceTapPct /
     onceExpBoost / onceBloomMult / onceAggregates / msMult each
     used to re-walk their whole definition table (323 achievements,
     87 blessings, 73 milestones) on EVERY call — and the production
     pipeline calls several of them per channel, several channels
     per tick, with the shop and layer renders doing the same. The
     aggregates only change when an owned set changes, and owned
     sets change at exactly three kinds of site: a grant in
     checkAchievements, a purchase in applyOncePurchase /
     applyMsPurchase, and the ascension reset in doAscend. Those
     sites bump a version counter, and every cache is also keyed
     on the state object itself, so a restored or swapped state
     (import, the cost probes' clone) can never read a stale
     aggregate. Sums and products accumulate in the same
     definition order the old per-call loops used, so every value
     is bit-for-bit what the loops produced. */
  var achVersion = 0, onceVersion = 0, msVersion = 0;
  var achAggCache = { ref:null, ver:-1, eff:null, raw:null, log:0 };
  function achAggregates(){
    if(achAggCache.ref === state && achAggCache.ver === achVersion) return achAggCache;
    var raw = { all:0, click:0, auto:0, flower:0 };
    var eff = { all:0, click:0, auto:0, flower:0 };
    var log = 0;
    ACHS.forEach(function(a){
      if(!state.ach[a.id]) return;
      var t = a.bonus.type, p = a.bonus.pct;
      if(raw[t] !== undefined) raw[t] += p;
      if(t === 'all'){ eff.all += p; eff.click += p; eff.auto += p; eff.flower += p; }
      else if(eff[t] !== undefined) eff[t] += p;
      if(a.logBonus) log += a.logBonus;
    });
    achAggCache = { ref: state, ver: achVersion, eff: eff, raw: raw, log: log };
    return achAggCache;
  }
  function achBonusMult(type){
    var eff = achAggregates().eff;
    if(eff[type] === undefined){
      /* a channel outside the four known bonus types: walk the
         table exactly as before rather than guess */
      var pct = 0;
      ACHS.forEach(function(a){
        if(state.ach[a.id] && (a.bonus.type === type || a.bonus.type === 'all')) pct += a.bonus.pct;
      });
      return 1 + pct / 100;
    }
    return 1 + eff[type] / 100;
  }
  /* Log-space achievement bonus — a SEPARATE frame from the pct
     bonuses above. Each unlocked 原初の核 achievement adds +1 to
     the log10 of ALL production (i.e. ×10 per step, +10 total for
     all 10 steps). Folded into prodLogBoost(), so it applies in
     log space before the exponent boost, like the other log lifts. */
  function achLogBonus(){
    return achAggregates().log;
  }
  function treeMult(type){
    var m = 1;
    if(state.tree.root) m *= 1.5;
    if(state.tree.heartwood) m *= 3;
    if(state.tree.crown) m *= 5;
    if(state.tree.canopy) m *= 5;
    if(state.tree.canopy2) m *= 5;
    if(type === 'all') return m;
    var extra = 1;
    if(type === 'click'){
      if(state.tree.finger) extra *= 2;
      if(state.tree.finger2) extra *= 3;
      if(state.tree.finger3) extra *= 5;
      if(state.tree.finger4) extra *= 5;
    }
    if(type === 'auto'){
      if(state.tree.spiritbond) extra *= 2;
      if(state.tree.spirit2) extra *= 3;
      if(state.tree.spirit3) extra *= 5;
      if(state.tree.spirit4) extra *= 5;
    }
    return m * extra;
  }
  /* Production exponent boost — a small increment added to the
     EXPONENT of production, not a multiplier: with a total boost of
     e, every production channel computes value^(1 + e) instead of
     value. Increments come in +0.001 steps from two sources that add
     together: permanent tree nodes (the 指数 branch of the 大樹，
     +0.047 in total, plus the fruit-garden branch's +0.007 and the
     vine branch's +0.005 — the tree's exponent sums to +0.059),
     per-run one-time blessings carrying an `exp` field (+0.075 in
     total — the nine 指数の blessings, 0.002..0.016; an older
     comment here said +0.033, from before the last three were
     added), and the second layer's 指数 nodes (+0.043).
     A tiny increment looks negligible early and grows teeth as raw
     production climbs — that is the point of exponent-space scaling. */
  function expBoost(){
    /* 鳥フェーズの全増加特化（植株分＋特化パッシブ分）も指数の
       合計に加わる。合算にハードキャップは置かない——どちらも
       対数と n/(n+2) の逓減で頭が重くなる形にしてある。 */
    return treeExpBoost() + onceExpBoost() + mtreeExpBoost() + spExpDeltaE();
  }
  function treeExpBoost(){
    var e = 0;
    if(state.tree.exp1) e += 0.003;
    if(state.tree.exp2) e += 0.004;
    if(state.tree.exp3) e += 0.005;
    if(state.tree.exp4) e += 0.008;
    if(state.tree.exp5) e += 0.011;
    if(state.tree.exp6) e += 0.016;
    if(state.tree.fr_exp1) e += 0.003;
    if(state.tree.fr_exp2) e += 0.004;
    if(state.tree.vn_exp) e += 0.005;
    return e;
  }
  /* 先駆けの加護 (herald assist): the run-start support line also
     lends a permanent hand to the two early pillars — spirit auto
     production and vine taps — as a flat log10 addition folded into
     both channels' raw logs (clickGainRaw / perSecondRaw). Each
     node adds +0.3..0.5 digits; the line totals +1.6 at 暁の大目覚め.
     The start levels themselves are granted in doAscend as before. */
  function heraldAssistLog(){
    var L = 0;
    if(state.tree.herald) L += 0.3;
    if(state.tree.herald2) L += 0.4;
    if(state.tree.herald3) L += 0.4;
    if(state.tree.herald4) L += 0.5;
    return L;
  }
  function onceExpBoost(){
    return onceAggregates().exp;
  }
  function mtreeExpBoost(){
    var e = 0;
    if(state.primal){
      if(state.primal.m_exp1) e += 0.008;
      if(state.primal.m_exp2) e += 0.015;
      if(state.primal.m_exp3) e += 0.02;
      /* alpha.98: the breeding direction's hub （混ざり合う庭）
         joins the same aggregate (placeholder value). */
      if(state.primal.br_hub) e += 0.01;
    }
    return e;
  }
  /* alpha.160: the two desperation milestone skills are REPLACED
     (user decision 2026-12-07). sk_bloom / sk_star used to be flat
     all-production multipliers (x1e6 / x1e12 = +6 / +12 log — more
     than the rest of the skill roster combined), which made the
     milestones themselves a main production source. Each is now a
     log-scale amplifier of a family of ordinary upgrades: its log
     add is SKILL_AMP_COEF x the sum of log10(1 + level) over its
     target upgrades — permanent upgrades reading state.lv, per-run
     blessings reading owned as level 1 (their part therefore
     resets with the run and rebuilds as they are rebought). The
     add grows only logarithmically with the targets' levels, so
     it can never dominate production, and it lands below the old
     totals at every yardstick, per skill and combined — P14:
     bloom ~2.48 vs 6, star ~2.87 vs 12; even the exploded
     tsugumi-prod save: bloom ~4.85 vs 6, star ~5.36 vs 12.
     Targets, per the decision: sk_bloom amplifies the
     vine / spirit permanent upgrades （つるの力・森の精霊）;
     sk_star amplifies the pot family （露の収穫壺・蜂蜜の壺） and
     the stardust family （星屑の精霊・星屑の肥料・星屑の連動・
     星屑の心臓・指数の星屑）. Non-target upgrades never enter
     either sum. */
  var SKILL_AMP_COEF = 0.4;
  var SK_BLOOM_TARGETS = ['power', 'spirit'];
  var SK_STAR_TARGETS_LV = ['dewpot', 'starspirit'];
  var SK_STAR_TARGETS_ONCE = ['honey', 'stardust', 'tapstar', 'starheart2', 'expstar'];
  function skillAmpLog(kind){
    var sum = 0, i, id;
    if(kind === 'bloom'){
      for(i = 0; i < SK_BLOOM_TARGETS.length; i++){
        id = SK_BLOOM_TARGETS[i];
        sum += Math.log10(1 + (state.lv[id] || 0));
      }
    } else {
      for(i = 0; i < SK_STAR_TARGETS_LV.length; i++){
        id = SK_STAR_TARGETS_LV[i];
        sum += Math.log10(1 + (state.lv[id] || 0));
      }
      for(i = 0; i < SK_STAR_TARGETS_ONCE.length; i++){
        id = SK_STAR_TARGETS_ONCE[i];
        if(state.once && state.once[id]) sum += Math.log10(2);
      }
    }
    return SKILL_AMP_COEF * sum;
  }
  /* Second-layer production lift, in log10 space: the mystery tree
     multiplies production by literal powers of ten, which is how the
     forest keeps growing after the old ceiling. */
  function prodLogBoost(){
    var L = 0;
    L += achLogBonus();
    if(state.primal){
      if(state.primal.m_seed) L += Math.log10(3);
      if(state.primal.m_prod1) L += 20;
      if(state.primal.m_prod2) L += 60;
      if(state.primal.m_prod3) L += 150;
    }
    /* 原初掌握： the unified tree's log-adds and all-production
       multipliers fold into this same log-space aggregate, keyed
       on state.primal ownership — no new formula, no new system.
       Only the ptree-origin nodes carry log / mult fields, so
       walking PRIMAL here adds exactly what the old PTREE walk
       added. */
    if(state.primal){
      for(var pti = 0; pti < PRIMAL.length; pti++){
        var ptn = PRIMAL[pti];
        if(!state.primal[ptn.id]) continue;
        if(ptn.log) L += ptn.log;
        if(ptn.mult) L += Math.log10(ptn.mult);
      }
    }
    /* repeatable nodes (the alpha.87 standard): their effect is
       computed from the level every time — repeatEffectAt applies
       the declared curve and soft cap — so this fold is a pure
       function of state.primalLv and cannot drift. */
    if(state.primalLv){
      for(var rpi = 0; rpi < PRIMAL.length; rpi++){
        var rpn = PRIMAL[rpi];
        if(!rpn.repeat) continue;
        var rlv = state.primalLv[rpn.id] || 0;
        if(rlv > 0) L += repeatEffectAt(rpn, rlv);
      }
    }
    /* vine2 （巡る蔦フェーズ基盤）: its permanent buffs fold into
       this same log-space aggregate, keyed on vine2 accumulation
       and ownership — the repeatable environment quests' envLog,
       the one-time 深い呼吸 log lift, and the skill roster's log
       adds and all-production multipliers. No new formula. */
    if(state.vine2){
      var vv2 = state.vine2;
      if(vv2.envLog) L += vv2.envLog;
      /* STAGE 4: the closed cycle's blessing （輪の恵み） folds
         into this same aggregate as a plain log add — the roots
         return what fell, and the whole forest produces a little
         more for it. Additive only; nothing scales with it.
         alpha.215: the fold reads the EFFECTIVE blessing
         (vine2CycleLogEff) — the base bucket (MQ15's gift) at
         face value, the capstone's own farmed bucket through
         its saturation. The stored totals themselves are never
         rewritten by the read. */
      var cycEff = vine2CycleLogEff(vv2);
      if(cycEff) L += cycEff;
      if(vv2.oqFlags && vv2.oqFlags.oq2) L += 8;
      if(vv2.oqFlags && vv2.oqFlags.oq9) L += Math.log10(2);
      if(vv2.oqFlags && vv2.oqFlags.oq13) L += 10;
      /* STAGE 2 random-event production buff: rides this same
         aggregate as log10(mult) while its deadline is live. */
      if(vv2.evtBuff && vv2.evtBuff.kind === 'prod' && vv2.evtBuff.until > Date.now()) L += Math.log10(vv2.evtBuff.mult);
      if(vv2.skills){
        if(vv2.skills.sk_sun) L += 3;
        /* alpha.160: sk_bloom / sk_star are log-scale upgrade
           amplifiers now, not flat multipliers — see skillAmpLog. */
        if(vv2.skills.sk_bloom) L += skillAmpLog('bloom');
        if(vv2.skills.sk_star) L += skillAmpLog('star');
        if(vv2.skills.sk_sprout) L += Math.log10(1.5);
        if(vv2.skills.sk_tide) L += Math.log10(2);
        if(vv2.skills.sk_world) L += Math.log10(3);
      }
    }
    /* dig equipment (STAGE 3): the plog / pmult properties of
       EQUIPPED amber & fossils fold into this same log-space
       aggregate — plog as a direct log add, pmult as
       log10(1 + 0.02 x level) per instance. Values come from the
       item level only; rarity never enters. */
    if(state.dig) L += digEquipLogSum();
    var cbt = capBreakTier();
    if(cbt >= 3) L += Math.log10(125);
    else if(cbt >= 2) L += Math.log10(25);
    else if(cbt >= 1) L += Math.log10(5);
    return L;
  }
  /* Random-event buffs (session-only): { kind, mult, until, label }.
     Production channels fold active buffs in as log-space additions. */
  var activeBuffs = [];
  function buffLog(kind){
    var L = 0, now = Date.now(), honeyCounted = false;
    for(var i = 0; i < activeBuffs.length; i++){
      var bf = activeBuffs[i];
      if(!(bf.until > now && (bf.kind === 'all' || bf.kind === kind))) continue;
      /* 蜜の加護 is a single buff: even if duplicate honey entries
         somehow exist, its factor is counted only once — honey
         instances never multiply each other. */
      if(bf.honey){ if(honeyCounted) continue; honeyCounted = true; }
      L += Math.log10(bf.mult);
    }
    return L;
  }
  /* Log10 of the buff factor for one exact kind only (excludes the
     'all' kind): used to carry フラワーフィーバー onto the part of a
     tap that comes from auto production, which already carries any
     'all' buff inside perSecond(). */
  function buffLogOnly(kind){
    var L = 0, now = Date.now(), honeyCounted = false;
    for(var i = 0; i < activeBuffs.length; i++){
      var bf = activeBuffs[i];
      if(!(bf.until > now && bf.kind === kind)) continue;
      if(bf.honey){ if(honeyCounted) continue; honeyCounted = true; }
      L += Math.log10(bf.mult);
    }
    return L;
  }
  function hasBuff(kind){
    var now = Date.now();
    return activeBuffs.some(function(bf){ return bf.until > now && (bf.kind === 'all' || bf.kind === kind); });
  }
  /* Critical zone: once a run's production passes e250 (and the limit
     is not yet broken), disordered nature starts to run away — a
     charge builds quadratically and production inflates until the
     run hits the old ceiling and is swallowed. critCharge is
     session/run state.
     The zone additionally requires the primal discovery: until
     原初の恵み has been bought (stats.primalBought, kept forever),
     passing e250 changes nothing at all — no frame pulse, no
     runaway charge, no critical lines — and the run simply
     continues as normal play. Every critical effect (the charge
     in finishProd, critStage's frame pulse, the critical line
     pools) reads this one predicate, so the gate holds for all
     of them at once. */
  var critCharge = 0;
  /* critT is the zone's single clock: seconds elapsed since this run
     entered the critical zone, accumulated only while the zone is
     active. The warning演出 (Muse's line pools and the frame pulse)
     is staged by critT alone — never by the charge — so her panic
     follows the one timer, like every other式 in the design. */
  var critT = 0;
  /* alpha.156: the charge now has a CAP (Ake, 2026-12-07: the
     primal timer gets a ceiling for now — no redesign of the
     timer itself). The accumulation in the main loop
     (dC/dt = 0.30 + 0.10*C, i.e. C(t) = 3*(e^{0.1t} - 1)) is
     exponential in time-in-zone and was unbounded: while the
     ceiling's re-arm gate holds a thick save's cap event back
     (up to CAP_REARM_S = 300s of live time), the charge compounds
     to ~3e13 of production log, and any measurement of a
     zone-active save lands wherever the wall clock happened to
     stop — the runaway behind the tsugumi golden scatter.
     The cap is sized so the timer's total production influence
     converges at about e500: the zone is entered at CRIT_LOG
     (e250) and the charge adds directly onto the production
     log, so a charge of 250 tops the zone's production out at
     roughly e(250 + 250) = e500. On the game's own
     production-to-cores yardstick (pendingMystery at the time
     the cap was set: 1 core at the old ceiling, +1 per full 10
     orders beyond it), e500 read as ~20 primal cores per run —
     the most the timer may ever be worth; the same flight's
     income rescale (stage 3, in 17-ceiling.js) re-reads the
     same e500 as 112 cores on the new curve, still a bounded,
     convergence-sized figure. Normal play never reaches
     the cap: the charge crosses the ceiling's +58.26 log at
     ~30.2s, well before it would reach 250 at ~44.3s, so the
     road to the ceiling keeps its exact old timing; the cap
     binds only in the degenerate windows (re-arm holds,
     measurement drives) it exists to close. */
  var CRIT_CHARGE_MAX = 250;
  /* Panic stage thresholds on critT (seconds, provisional): stage 2
     once the anomaly has had time to spread (10 min in), stage 3 at
     the ~30 min mark where the cascade's last layer (soil) jumps. */
  var CRIT_STAGE2_T = 600;
  var CRIT_STAGE3_T = 1800;
  function critActive(){
    return !state.limitBroken && !!(state.stats && state.stats.primalBought) && bnLog10(state.run.dew) >= CRIT_LOG;
  }
  /* Progress zones of a run, by log10 of run production: Muse's
     ambient lines and the critical演出 follow these. */
  var runZone = 0;
  function zoneFor(log){
    if(log >= CRIT_LOG) return 4;
    if(log >= 230) return 3;
    if(log >= 100) return 2;
    if(log >= 8) return 1;
    return 0;
  }
  function logOf(x){ return x > 0 ? Math.log10(x) : 0; }
  /* Shared production pipeline, in log10 space: raw channel value ->
     second-layer lift -> exponent boost (value^(1+e)) -> critical
     inflation -> BigNumber. */
  function finishProd(rawLog){
    /* Layer lifts add in log space: planted stock (fruit garden +
       the birds' distant groves), bees, birds, soil — and the vine
       network, which adds its own weight (see vineBoostLog). */
    var layerLog = plantBoostLog() + beeBoostLog() + birdBoostLog() + soilBoostLog() + passiveLog('all');
    var L = rawLog + prodLogBoost() + layerLog + vineBoostLog(layerLog);
    var e = expBoost();
    if(e) L = L * (1 + e);
    if(critActive()) L += critCharge;
    return bnFromLog10(L);
  }
  /* Tree discount lines — two separate lines, each with its own target.
     Discounts are permanent (tree never resets) and stack multiplicatively.
     upgPriceMult cuts ONLY regular-upgrade prices （交易の根／黄金の交易網）;
     oncePriceMult cuts ONLY one-time blessing prices, milestone blessings
     included （恵みの交易／祝福の市場）. The ascension requirement takes
     no discount at all: it is the raw formula value, floored at the
     first ascension's 100,000,000 (see ascRequirementFor). */
  function upgPriceMult(){
    var m = 1;
    if(state.tree.bargain1) m *= 0.5;
    if(state.tree.bargain2) m *= 0.2;
    if(state.tree.bargain3) m *= 0.2;
    return m;
  }
  function oncePriceMult(){
    var m = 1;
    if(state.tree.gift1) m *= 0.5;
    if(state.tree.gift2) m *= 0.2;
    if(state.tree.gift3) m *= 0.2;
    return m;
  }
  /* Blessing / milestone aggregates, cached like the achievement
     ones above (v3.6.2): one pass over ONCE computes every
     channel's multiplier product plus the tap-linkage total, the
     exponent total, the bloom product and the soil products, each
     accumulated in definition order so the floating-point results
     match the old per-call walks exactly. */
  var onceAggCache = { ref:null, ver:-1, mult:null, tapPct:0, exp:0, bloom:1, soilAccel:1, soilLayerW:1, humusYield:1 };
  function onceAggregates(){
    if(onceAggCache.ref === state && onceAggCache.ver === onceVersion) return onceAggCache;
    var mult = { all:1, click:1, auto:1, flower:1 };
    var tapPct = 0, exp = 0, bloom = 1, soilAccel = 1, soilLayerW = 1, humusYield = 1;
    ONCE.forEach(function(def){
      if(!state.once[def.id]) return;
      var f = def.mult || {};
      if(f.all){ mult.all *= f.all; mult.click *= f.all; mult.auto *= f.all; mult.flower *= f.all; }
      if(f.click) mult.click *= f.click;
      if(f.auto) mult.auto *= f.auto;
      if(f.flower) mult.flower *= f.flower;
      if(def.tapPct) tapPct += def.tapPct;
      if(def.exp) exp += def.exp;
      if(def.bloom) bloom *= def.bloom;
      /* alpha.132: the soil blessings multiply the soil clock
         (soilAccel product) — the soilUp cap total they used to
         sum into has no reader left */
      if(def.soilAccel) soilAccel *= def.soilAccel;
      /* alpha.174: the layer-weight blessings multiply the
         soil DEPTH's weight (soilLayerW product) — the power
         side of the soil, where soilAccel is its clock side.
         Same product shape, its own slot. */
      if(def.soilLayerW) soilLayerW *= def.soilLayerW;
      /* alpha.178: the yield blessings multiply the humus
         yield dial (humusYield product) — the supply side of
         the humus chain, where soilAccel is the soil clock's
         side. Same product shape, its own slot; read by
         humusYieldMult in 23-soil.js. */
      if(def.humusYield) humusYield *= def.humusYield;
    });
    onceAggCache = { ref: state, ver: onceVersion, mult: mult, tapPct: tapPct, exp: exp, bloom: bloom, soilAccel: soilAccel, soilLayerW: soilLayerW, humusYield: humusYield };
    return onceAggCache;
  }
  var msAggCache = { ref:null, ver:-1, map:null };
  function msAggregates(){
    if(msAggCache.ref === state && msAggCache.ver === msVersion) return msAggCache;
    var map = {};
    MILESTONES.forEach(function(def){
      if(state.ms && state.ms[def.id]) map[def.upg] = (map[def.upg] || 1) * def.mult;
    });
    msAggCache = { ref: state, ver: msVersion, map: map };
    return msAggCache;
  }
  /* Blessing prices depend on the static definition tables and on
     oncePriceMult() alone (the gift-discount line), so a computed
     price stays valid while that one multiplier is unchanged —
     the shop re-asked for every price on every 250ms refresh.
     The cached BNs are shared, never mutated (every BN op copies
     its inputs), exactly like the production cache's results. */
  var priceCache = { mult:null, once:{}, ms:{} };
  function priceCacheFor(m){
    if(priceCache.mult !== m) priceCache = { mult: m, once:{}, ms:{} };
    return priceCache;
  }
  function onceCost(def){
    /* 原初の恵みには割引が一切効かない（異質さ自体が仕込み）：
       価格キャッシュも経由せず、素の価格をそのまま返す。 */
    if(def.noDiscount) return bnFromLog10((def.costLog != null) ? def.costLog : Math.log10(def.cost));
    var m = oncePriceMult();
    var c = priceCacheFor(m).once[def.id];
    if(c === undefined){
      var L = (def.costLog != null) ? def.costLog : Math.log10(def.cost);
      c = bnFromLog10(L + Math.log10(m));
      priceCache.once[def.id] = c;
    }
    return c;
  }
  /* Milestone blessings: purchased ones multiply their upgrade's output. */
  function msMult(upgId){
    var m = msAggregates().map[upgId];
    return m === undefined ? 1 : m;
  }
  function msCost(def){
    var m = oncePriceMult();
    var c = priceCacheFor(m).ms[def.id];
    if(c === undefined){
      var u = UPG_BY_ID[def.upg];
      c = bnFromLog10(upgRawLogAt(u, def.need) + 1 + Math.log10(m));
      priceCache.ms[def.id] = c;
    }
    return c;
  }
  function onceMult(type){
    /* Every purchased blessing multiplies in, duplicates included.
       'all' entries feed every channel; channel entries feed their own. */
    var mult = onceAggregates().mult;
    return mult[type] !== undefined ? mult[type] : mult.all;
  }
  function allPctMult(){
    return (1 + state.lv.crystal * 0.20 * msMult('crystal')) * (1 + (state.lv.sunres || 0) * 0.15 * msMult('sunres'));
  }
  /* Tap linkage （タップ連動）: a tap also gains a percentage of the
     current per-second auto production, Cookie-Clicker click-frenzy
     style, so taps keep pace as auto production inflates instead of
     falling behind. The percentage ADDS across two sources: per-run
     one-time blessings (tapPct fields, starting at +1%) and the main
     ascension tree's 連動 branch off the tap limb (+1/+1/+2/+3%).
     With nothing owned the percentage is 0 and taps behave exactly
     as before. */
  function onceTapPct(){
    return onceAggregates().tapPct;
  }
  function treeTapPct(){
    var p = 0;
    if(state.tree.link1) p += 0.01;
    if(state.tree.link2) p += 0.01;
    if(state.tree.link3) p += 0.02;
    if(state.tree.link4) p += 0.03;
    return p;
  }
  /* alpha.148: the tsuru.link kind adds its percentage points
     onto this same fraction — one dial, additive, the points
     themselves on the log-decay grain (spKindTapLinkFrac) */
  function tapPct(){ return onceTapPct() + treeTapPct() + spKindTapLinkFrac(); }
