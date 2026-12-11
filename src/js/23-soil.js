"use strict";
  /* ================= soil （土壌） ==============================
     The e50 band's layer, companion to 上限突破・弐: where the cap
     break is a reward for REACHING, soil is a reward for TIME.
     It is a deliberate time wall — soil deepens only with elapsed
     real time (online ticks and offline absence alike).
     alpha.132 REBUILD (the soil redesign, decision doc
     2026-12-05): there is no depth cap any more. Each layer takes
     longer than the one before, so time itself is the
     soft cap (depth grows with the cube root of time).
     alpha.144 (form 2, the 2026-12-06 decisions) replaces the
     curve with 案3 (T(n) = 10 + 1e-6 x n^2 — see the constants
     below), the fixed return multiplier with a peak-linked
     one, and the composition with log10(depth x humus
     CORRECTION); existing depths migrate by TIME CONVERSION
     (migrateSoilV2 in 06-state.js). Depth is
     decided by "time x acceleration" and NOTHING else: the two
     frames that used to add effective steps on top of the grown
     depth (the 土 harvest passive's extra steps and the vine2
     soil steps channel) are retired as effects — the passive
     keeps only its time side, and the steps channel's stored
     value stays in the save, inert, until the humus flight
     converts it. What used to RAISE THE CAP now ACCELERATES the
     clock instead: the tree's soil branch (so_deep1..5) and the
     four soil blessings multiply the growth speed, joining the
     orchard-side channels （土の種 / 土 passive time side / vine2
     time channel) in the one soilAccelMult() below. Ascension
     resets the depth (the run's progress); with 土壌の常駐 the
     layer stays unlocked and the PEAK depth is held, and while
     the depth is below the peak a RETURN multiplier pulls
     it back within the opening of the run (alpha.144:
     peak-linked — proportional to the peak/current gap).
     Grown soil lifts ALL
     production through the composition at soilBoostLog below
     (alpha.137: DEPTH x HUMUS STRENGTH; alpha.144:
     log10(DEPTH x HUMUS CORRECTION) — the product itself is
     the multiplier, no per-layer rate anywhere) and feeds the fruit
     garden ahead of it: the depth ladder
     (SOIL_SEED_BONUS_BASE x RATIO^k) adds bonus seeds to each harvest
     (capped), the e50 -> e100 bridge. Unlock mirrors the other
     layers: the e50-band blessing 豊かな土の恵み opens it for
     the run; the tree node 土壌の常駐 makes the unlock
     permanent. All tuning constants live here so real play can
     rebalance — every number of the new form is a PLACEHOLDER
     pending test play. */
  /* alpha.144 (soil redesign, form 2): the depth curve is
     案3 — T(n) = 10 + 1e-6 x n^2 effective seconds. The first
     layers take about ten seconds each, the per-layer cost
     stays near that into the thousands, and the quadratic
     term only starts to bite at the 1e5-layer scale (depth
     grows with the cube root of time all the same: ~3,600
     layers per 15h unaccelerated, ~100k per 10.6 years).
     There is still no depth cap; time is the soft cap. */
  var SOIL_LAYER_BASE = 10;         /* T(n) = BASE + QUAD x n^2 （案3, alpha.144) */
  var SOIL_LAYER_QUAD = 1e-6;
  /* ---- the alpha.132 curve, FROZEN ----
     The pre-alpha.144 curve (T(n) = 30 + 0.3132 n^2, "curve
     C") survives ONLY as frozen accounting: migrateSoilV1 /
     migrateHumusV1 in 06-state.js were written against it
     (their conversions must keep reading the unit they were
     written against, the LEGACY_SOIL_LOG_PER_STEP rule), and
     migrateSoilV2's time conversion reads the old depth
     through its cumulative seconds. Never use these as a
     live rate. */
  var LEGACY_SOIL_LAYER_BASE = 30;
  var LEGACY_SOIL_LAYER_QUAD = 0.3132;
  function soilLayerSecV1(n){ return LEGACY_SOIL_LAYER_BASE + LEGACY_SOIL_LAYER_QUAD * n * n; }
  /* Cumulative effective seconds to grow N layers, closed
     form (the sum of T(k) for k = 1..N; the polynomial is
     the same identity for fractional N, which is what the
     time conversion's inversion works on). */
  function soilCumSecV1(N){ return LEGACY_SOIL_LAYER_BASE * N + LEGACY_SOIL_LAYER_QUAD * N * (N + 1) * (2 * N + 1) / 6; }
  function soilCumSec(N){ return SOIL_LAYER_BASE * N + SOIL_LAYER_QUAD * N * (N + 1) * (2 * N + 1) / 6; }
  /* Invert soilCumSec: the (fractional) depth whose
     cumulative seconds equal E — bisection on the monotone
     closed form, the sweep's method. */
  function soilDepthForCumSec(E){
    if(!(E > 0)) return 0;
    var lo = 0, hi = 1, guard = 0;
    while(soilCumSec(hi) < E && guard++ < 64) hi *= 2;
    for(var i = 0; i < 90; i++){
      var mid = (lo + hi) / 2;
      if(soilCumSec(mid) < E) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }
  /* alpha.137: the per-layer rate is ABOLISHED as a concept
     (the 2026-12-05 decision: no fixed magic number) — the
     depth no longer converts to production through any rate;
     it enters the composition at soilBoostLog AS ITSELF,
     multiplied by the humus strength. The value 1.1 survives
     ONLY as the frozen unit of the alpha.132/133 migration
     accounting in 06-state.js (migrateSoilV1's preGrantLog
     and migrateHumusV1's credit conversion were written
     against it; that accounting is history and keeps this
     unit — it is never re-read as a live rate). */
  var LEGACY_SOIL_LOG_PER_STEP = 1.1;
  /* harvest seed bonus (alpha.144 re-cut): +1 seed at each
     rung of a x5 geometric ladder generated by formula —
     BASE x RATIO^k (100 / 500 / 2,500 / 12,500 / 62,500),
     capped at +5. Formula-generated on purpose: extending
     the ladder later is extending the formula, not editing
     a hand-listed table. */
  var SOIL_SEED_BONUS_BASE = 100;
  var SOIL_SEED_BONUS_RATIO = 5;
  var SOIL_SEED_BONUS_CAP = 5;
  /* tree soil branch: each so_deep node multiplies the soil
     clock by this (PLACEHOLDER: x2 per node, x32 for the whole
     branch — deliberately NOT bound by the old x4 guideline,
     per the 2026-12-05 decision; test play will tune it) */
  var SOIL_TREE_ACCEL_PER = 2;
  /* return acceleration (alpha.144): PEAK-LINKED, replacing
     the fixed x50. The multiplier is proportional to the
     GAP between the held peak and the current depth, as a
     share of the peak: at depth 0 it stands at
     SOIL_RETURN_MAX, and it settles to x1 exactly as the
     depth reaches the peak — the further behind, the faster
     the return; the closer, the calmer (the 2026-12-06
     decision). SOIL_RETURN_MAX keeps the old fixed value as
     its ceiling and is a PLACEHOLDER pending test play. */
  var SOIL_RETURN_MAX = 50;
  /* Effective seconds to grow layer n (from depth n-1 to n). */
  function soilLayerSec(n){ return SOIL_LAYER_BASE + SOIL_LAYER_QUAD * n * n; }
  function soilUnlocked(){ return !!((state.tree && state.tree.so_home) || (state.once && state.once.soilbed)); }
  function soilLevel(){ return state.soil ? Math.floor(state.soil.level || 0) : 0; }
  function soilPeak(){ return state.soil ? Math.max(soilLevel(), Math.floor(state.soil.peak || 0)) : 0; }
  /* ---- the acceleration sum (one reader, pane-displayable) --
     Every channel that hurries the soil's clock, multiplied
     together: the orchard side （土の種 seed factor, the 土
     passive's time side, the vine2 soil time channel), the
     tree's soil branch as staged multipliers, this run's soil
     blessings, and the return multiplier while below peak.
     The unaccelerated clock (all channels at 1) is the
     calibration baseline. */
  function soilTreeAccelMult(){
    var m = 1;
    if(!state.tree) return m;
    ['so_deep1','so_deep2','so_deep3','so_deep4','so_deep5'].forEach(function(id){ if(state.tree[id]) m *= SOIL_TREE_ACCEL_PER; });
    return m;
  }
  function soilBlessAccelMult(){ return onceAggregates().soilAccel; }
  /* alpha.174: the layer-weight blessings' product — how much
     each grown layer WEIGHS in soilBoostLog, as opposed to how
     fast layers grow (soilAccelMult above). Per-run like the
     depth itself: 1 while no blessing of the family is held. */
  function soilLayerWeightMult(){ return onceAggregates().soilLayerW; }
  function soilReturnMult(){
    var peak = soilPeak(), lv = soilLevel();
    if(!(peak > 0) || lv >= peak) return 1;
    return 1 + (SOIL_RETURN_MAX - 1) * (peak - lv) / peak;
  }
  function soilAccelMult(){
    /* alpha.148: the soil.growth kind joins as its own
       decaying-form factor (1 + 0.3 log10(1 + pt/50)) — the
       soil TIME side is the kind's seat; the power side keeps
       the 便2 channel split untouched */
    /* alpha.160: 大地の息吹 (the reworked vine event) joins
       as one more factor while it lives — the layer-growth
       half of the soil's two speeds (the decomposition half
       rides humusDecompMult below) */
    return seedMult('soil') * soilPassiveTimeMult() * vine2ChanMult('soil', 'time')
      * soilTreeAccelMult() * soilBlessAccelMult() * soilReturnMult() * spKindSoilGrowthMult()
      * ((typeof evtSpeedMult === 'function') ? evtSpeedMult('soil') : 1);
  }
  /* Remaining REAL seconds until the next layer, given the
     layer's own length and the credited frac — the one
     computation behind the soil pane's summary line and the
     offline report's 次の土壌まで row. Hardened at the extreme
     end (alpha.225): the accel sum above can overflow the
     double range to Infinity (a saturated soil passive factor
     times any other hurrying channel), and the span it credits
     then leaves the frac at Infinity behind soilAdvance's
     guard. (finite - Inf) / Inf is NaN, which fmtTime printed
     as "NaN秒" on a real save at 3.69e9 layers. In both
     saturated shapes the honest wait is zero — the layer's
     cost is already covered, or the clock runs unboundedly
     fast — so every non-positive or non-finite outcome folds
     to 0 and the result is always a finite number of seconds.
     Ordinary saves take the identical arithmetic as before. */
  function soilNextLayerRemainSec(layerSec, frac){
    var left = layerSec - (frac || 0);
    if(!(left > 0)) return 0;
    var accel = soilAccelMult();
    if(!isFinite(accel)) return 0;
    var sec = Math.ceil(left / Math.max(accel, 1e-9));
    return isFinite(sec) ? Math.max(0, sec) : 0;
  }
  /* Advance the soil by ACCELERATED (effective) seconds: whole
     layers fold into level — each costing its own T(n) — and
     the sub-layer remainder stays in frac, in the same
     effective seconds. The peak follows the depth up. There is
     no cap: the loop count is the layers actually grown, which
     the cubic cumulative keeps small for any real span (the
     guard only fences off fabricated-input absurdity; hitting
     it just leaves the rest of the credit in frac for the next
     sync). */
  function soilAdvance(sec){
    if(!(sec > 0) || !state.soil) return;
    state.soil.frac = (state.soil.frac || 0) + sec;
    var guard = 0;
    while(state.soil.frac >= soilLayerSec(soilLevel() + 1)){
      state.soil.frac -= soilLayerSec(soilLevel() + 1);
      state.soil.level = soilLevel() + 1;
      if(++guard > 2000000) break;
    }
    if(soilLevel() > (state.soil.peak || 0)) state.soil.peak = soilLevel();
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
    /* the elapsed real seconds are credited through the one
       acceleration sum (soilAccelMult): the orchard channels
       （土の種 / 土 passive time side / vine2 time channel), the
       tree branch, the run's blessings and the return
       multiplier. The wall itself never moves — acceleration
       only ever multiplies the credit. */
    if(elapsed > 0) soilAdvance(elapsed * soilAccelMult());
  }
  /* ================= humus （腐葉土） ==========================
     alpha.133 (soil rebuild flight 2) introduced the soil's
     second axis — QUALITY, where the depth is quantity.
     alpha.137 (the 2026-12-05 evening correction) rebuilds
     its SUPPLY and its EFFECT to the decided composition:
     - SUPPLY is the forest's metabolism, not the depth: the
       flowers the BEES USE UP in their work (the visits in
       beeWork, 19-bees.js) fall to the forest floor as
       LITTER, and time decomposes the litter into HUMUS.
       The humus growth rate therefore sits DOWNSTREAM of
       (flower supply rate x bee processing rate) — nothing
       here grows from the depth any more, so soil grown
       alone stays weak (the composition's design).
     - EFFECT is the STRENGTH: a dimensionless strength read
       off the lifetime accumulated amount by the one
       function humusStrengthFromTotal below. The soil's log
       contribution is DEPTH x STRENGTH (soilBoostLog) — the
       strength is not a multiplier on production and there
       is no per-layer rate anywhere.
       alpha.144: the effect-side reading is now the
       CORRECTION （補正） — the strength shape re-read as a
       1-based multiplier (humusCorrectionFromTotal below),
       and the composition is log10(DEPTH x CORRECTION).
       The strength function itself stays: it is the
       correction mapping's inner shape, and its frozen
       readers (the alpha.137-era accounting) keep their
       unit.
     The strength curve is FRONT-LOADED (the 2026-12-05
     addition): it stands up firmly on early consumption, so
     the flower -> soil cycle is felt early, and flattens
     toward a soft cap at the deep end. All constants are
     PLACEHOLDER pending test play.
     Humus NEVER resets at ascension — it lives on the
     permanent side (state.humus is not a reset target), so
     while the depth (the run's progress) returns to 0, the
     quality (the lifetime's progress) stays: every layer
     the return climb regrows is worth the full strength.
     Settlement runs on the same wall clock as the soil
     itself, offline absences included. */
  /* ---- the legacy multiplier unit (alpha.133), FROZEN ----
     The x1.1 -> x5.7 direct-multiplier curve below is no
     longer an effect: nothing in production reads it. It
     stays, byte for byte, because the alpha.133 migration
     accounting (migrateHumusV1 in 06-state.js) converts the
     retired vine2 steps value into humus credit THROUGH
     this curve, and that accounting is history — it must
     keep reading the unit it was written against. */
  var HUMUS_X0 = 20000;             /* legacy amount -> thickness scale */
  function humusThickness(total){ return Math.log10(1 + Math.max(0, total || 0) / HUMUS_X0); }
  var HUMUS_Q_ANCHORS = [
    [0, 1], [0.053, 1.1], [0.991, 2], [1.577, 3], [1.933, 4], [2.166, 5], [3.307, 5.4]
  ];
  function humusMultFromH(H){
    if(!(H > 0)) return 1;
    var A = HUMUS_Q_ANCHORS;
    if(H >= A[A.length - 1][0]){
      var hEnd = A[A.length - 1][0];
      return 5.4 + 0.3 * (1 - Math.exp(-(H - hEnd) / 1.5));
    }
    for(var i = 1; i < A.length; i++){
      if(H <= A[i][0]){
        var t = (H - A[i - 1][0]) / (A[i][0] - A[i - 1][0]);
        t = t * t * (3 - 2 * t);
        return A[i - 1][1] + (A[i][1] - A[i - 1][1]) * t;
      }
    }
    return 5.4;
  }
  function humusMultFromTotal(total){ return humusMultFromH(humusThickness(total)); }
  function humusMult(){ return state.humus ? humusMultFromTotal(state.humus.total) : 1; }
  function humusThicknessNow(){ return state.humus ? humusThickness(state.humus.total) : 0; }
  /* ---- supply dials (PLACEHOLDER unless a dial says otherwise) ----
     HUMUS_PER_FLOWER: litter per flower the bees use up —
     the conversion that puts the bee band's consumption
     pace (tens of flowers a second at the unlock band,
     ~1e4/sec on a graduated forest; see the alpha.137
     report's calibration premises) onto the accumulated
     amount's scale, where a standard climb to graduation
     lands near the amount the retired depth model produced
     (~3e6). HUMUS_DECOMP_RATE: the share of the litter
     pool that decomposes per second (half-life ~300s) —
     decomposition is a pool process now, not a per-layer
     capacity, so it never stalls at depth 0. HUMUS_YIELD
     and the soillog yield dial are unchanged in role. */
  var HUMUS_PER_FLOWER = 0.01;      /* litter per used-up flower (alpha.178: calibrated up from the alpha.137 placeholder 0.003, ake's decision 2026-12-09 — the supply side's standing rate, x3.3) */
  var HUMUS_DECOMP_RATE = 0.00231;  /* litter pool share decomposed per second (PLACEHOLDER: ln2/300) */
  var HUMUS_YIELD = 1;              /* humus per unit of litter decomposed, before yield multipliers (PLACEHOLDER) */
  var HUMUS_SOILLOG_YIELD_PER = 0.05; /* dig soillog: +5% yield per soillog point (Lv x 0.12 summed) — PLACEHOLDER */
  /* ---- THE strength curve — one replaceable function ----
     The amount is read through a log thickness on a small
     scale (HUMUS_STRENGTH_X0), so the first anchors sit at
     early amounts: strength 0.35 already stands at the
     amount a few hours of bee-band work accumulates
     (~650), 0.55 at ~4,500, and the graduation band
     (a standard forest's lifetime consumption, ~5e6)
     reads ~1.10 — the value that makes 77 layers x
     strength land on the old band (~85 log). Past the
     last anchor the curve creeps toward the soft cap
     HUMUS_STRENGTH_CAP, so the deep side's slope is at
     most CAP per layer, forever. Between anchors the
     curve is smoothstepped (continuous, monotone). */
  var HUMUS_STRENGTH_X0 = 500;      /* amount -> strength thickness scale (PLACEHOLDER) */
  var HUMUS_STRENGTH_CAP = 1.5;     /* the strength's soft cap (PLACEHOLDER) */
  var HUMUS_STRENGTH_ANCHORS = [
    [0, 0.05], [0.36, 0.35], [1, 0.55], [2, 0.8], [3, 0.98], [3.9, 1.1], [5, 1.25]
  ];
  function humusStrengthH(total){ return Math.log10(1 + Math.max(0, Number(total) || 0) / HUMUS_STRENGTH_X0); }
  function humusStrengthFromH(h){
    if(!(h > 0)) return HUMUS_STRENGTH_ANCHORS[0][1];
    var A = HUMUS_STRENGTH_ANCHORS;
    if(h >= A[A.length - 1][0]){
      var hEnd = A[A.length - 1][0];
      return A[A.length - 1][1] + (HUMUS_STRENGTH_CAP - A[A.length - 1][1]) * (1 - Math.exp(-(h - hEnd) / 1.5));
    }
    for(var i = 1; i < A.length; i++){
      if(h <= A[i][0]){
        var t = (h - A[i - 1][0]) / (A[i][0] - A[i - 1][0]);
        t = t * t * (3 - 2 * t);
        return A[i - 1][1] + (A[i][1] - A[i - 1][1]) * t;
      }
    }
    return HUMUS_STRENGTH_CAP;
  }
  function humusStrengthFromTotal(total){ return humusStrengthFromH(humusStrengthH(total)); }
  function humusStrength(){ return state.humus ? humusStrengthFromTotal(state.humus.total) : 0; }
  /* ---- THE correction （補正） — the effect-side reading,
     alpha.144 ----
     The 2026-12-06 form: the soil's effect is the plain
     product DEPTH x CORRECTION, where the correction is a
     multiplier that starts at 1 (no humus, no correction)
     and soft-caps around HUMUS_CORR_I = 10 — 10 is an
     INFLECTION, not a wall: past it the correction keeps
     growing, with strongly increasing decay, toward
     I x TAIL_MUL = 12.5. The mapping re-reads the strength
     shape above as its inner form: on the anchor span
     (H <= 5) the strength's travel (0.05 -> 1.25) is
     rescaled linearly onto 1 -> I, and past H = 5 the
     correction leaves the anchor span and creeps along
     the exponential tail. The constants are the
     calibration sweep's common set (I = 10, X0 = 500 —
     HUMUS_STRENGTH_X0 above — tail 1.25 / tau 1.5), in the
     band the sweep found insensitive: PLACEHOLDERS pending
     test play, like everything else here. */
  var HUMUS_CORR_I = 10;            /* the correction's inflection (PLACEHOLDER) */
  var HUMUS_CORR_TAIL_MUL = 1.25;  /* past H=5: asymptote I x this = 12.5 (PLACEHOLDER) */
  var HUMUS_CORR_TAIL_TAU = 1.5;    /* the tail's time constant in H (PLACEHOLDER) */
  function humusCorrectionFromH(h){
    if(!(h > 5)){
      /* the anchor span: strength 0.05..1.25 -> correction 1..I */
      return 1 + (HUMUS_CORR_I - 1) * (humusStrengthFromH(h) - HUMUS_STRENGTH_ANCHORS[0][1]) / 1.20;
    }
    return HUMUS_CORR_I + HUMUS_CORR_I * (HUMUS_CORR_TAIL_MUL - 1) * (1 - Math.exp(-(h - 5) / HUMUS_CORR_TAIL_TAU));
  }
  function humusCorrectionFromTotal(total){ return humusCorrectionFromH(humusStrengthH(total)); }
  /* alpha.148: the soil.corr kind （腐葉土補正の成長効率） —
     the power-growth template read on the humus side: the
     banked humus total is scaled by the template's factor
     BEFORE the correction mapping, on the live read only.
     humusCorrectionFromTotal stays the pure mapping (the
     achievement ladders and the inversion readers use it),
     so the kind lifts production without moving the recorded
     totals or the ladders' thresholds. */
  function humusCorrection(){
    if(!state.humus) return 1;
    var acc = spKindPowAcc('soil.corr');
    return acc > 0 ? humusCorrectionFromTotal(state.humus.total * pow10Sat(acc)) : humusCorrectionFromTotal(state.humus.total);
  }
  /* Invert the correction on the amount: the total whose
     correction is c (bisection on the monotone mapping) —
     the humus block's next-milestone bar reads its targets
     through here. */
  function humusTotalForCorrection(c){
    if(!(c > 1)) return 0;
    var lo = 0, hi = 1, guard = 0;
    while(humusCorrectionFromTotal(hi) < c && guard++ < 200) hi *= 2;
    for(var i = 0; i < 90; i++){
      var mid = (lo + hi) / 2;
      if(humusCorrectionFromTotal(mid) < c) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }
  /* dial readers: the tree's humus branch (so_litter doubles
     the litter each used-up flower leaves, so_decomp doubles
     the decomposition rate — both PLACEHOLDER x2, single
     nodes off so_home) and the dig soillog property, which
     turns the YIELD dial (the conversion of litter into
     humus), so existing soillog equipment keeps a soil-side
     effect, on the quality axis. */
  /* alpha.148: the soil.litter / soil.decomp kinds add into
     the SAME dials as the tree nodes (so_litter / so_decomp) —
     the incrementing side shares the dial additively instead
     of opening a second multiplicative frame */
  function humusLitterMult(){ return ((state.tree && state.tree.so_litter) ? 2 : 1) + spKindLitterAdd(); }
  function humusDecompMult(){
    var m = ((state.tree && state.tree.so_decomp) ? 2 : 1) + spKindDecompAdd();
    /* alpha.160: 大地の息吹 multiplies the decomposition rate
       while it lives — the humus-production half of the
       soil's two speeds. It multiplies the DIAL (not add into
       it): a timed event is its own frame, like the return
       multiplier on the layer side. */
    if(typeof evtSpeedMult === 'function') m *= evtSpeedMult('soil');
    return m;
  }
  /* alpha.148: the flower.humus kind （腐葉土生産効率） joins
     the equipment's soillog term on the ONE yield dial — the
     kind's log adds beside the property sum before the PER
     rate, so equipment and kind never double-count apart.
     alpha.178: the yield blessings (the humusYield product
     in onceAggregates) multiply the whole dial from outside
     — the per-run frame around the lifetime-side sum, the
     same shape as the event frame on the decomp dial above:
     a long run that keeps buying them composts richer,
     while the base HUMUS_YIELD constant itself stays 1
     (ake's decision 2026-12-09: the yield rises through
     blessings, not through the constant). */
  function humusYieldMult(){ return (1 + (digPropLogSum('soillog') + spKindHumusLog()) * HUMUS_SOILLOG_YIELD_PER) * onceAggregates().humusYield; }
  /* Display helper: humus amounts live in study units and run
     from single digits to the billions on thick saves. */
  function humusFmt(x){
    x = Number(x) || 0;
    if(x < 10000) return String(Math.round(x));
    return fmt(bnFromNumber(x));
  }
  /* Per-second rates for the humus block: small rates keep
     one decimal (the dials make them fractional), large ones
     reuse humusFmt's compression. alpha.138: below 0.1 the
     one-decimal rounding crushed real flows to a displayed
     0 (the decomposition of a small litter pool runs at
     ~0.05/s) — tiny positive rates keep two significant
     digits instead, so a moving flow never reads as 0. */
  function humusRateFmt(x){
    x = Number(x) || 0;
    if(x < 100){
      if(x > 0 && x < 0.1) return String(parseFloat(x.toPrecision(2)));
      return String(Math.round(x * 10) / 10);
    }
    return humusFmt(x);
  }
  /* The feed: the flowers the bees used up since the last
     settlement (banked in state.humus.consumed by beeWork)
     fall as litter — HUMUS_PER_FLOWER apiece, turned by the
     litter dial. With sec > 0 the freshly fallen litter also
     decomposes for that span's share (the offline settlement
     passes the absence, whose bee work happened inside it);
     with sec = 0 it simply joins the pool. Returns
     { consumed, fed, conv } for the caller's rate display.
     Not time-gated itself: the consumption already
     happened in bee time. */
  function humusFeedBurst(sec){
    var out = { consumed: 0, fed: 0, conv: 0 };
    if(!state.humus) return out;
    var consumed = Math.max(0, Number(state.humus.consumed) || 0);
    state.humus.consumed = 0;
    if(!(consumed > 0)) return out;
    out.consumed = consumed;
    out.fed = consumed * HUMUS_PER_FLOWER * humusLitterMult();
    if(sec > 0) out.conv = out.fed * (1 - Math.exp(-HUMUS_DECOMP_RATE * humusDecompMult() * sec));
    state.humus.litter = (state.humus.litter || 0) + (out.fed - out.conv);
    if(out.conv > 0) state.humus.total = (state.humus.total || 0) + out.conv * HUMUS_YIELD * humusYieldMult();
    return out;
  }
  /* Display rates (per second over the last settlement
     window): the consumption pace, the litter it leaves,
     and the humus the decomposition produced. */
  var humusRateCache = { cons: 0, feed: 0, gen: 0 };
  /* The humus clock is a wall-clock anchor twin of soilSync's:
     each real second is credited exactly once — foreground,
     backgrounded, offline. The settlement feeds the banked
     consumption into the pool, then decomposes a share of
     the pool for the elapsed span at the yield. Neither
     step reads the depth or the soil's unlock any more:
     the supply is the bees' work, which runs before the
     soil layer even opens, and the forest floor accumulates
     it regardless (the pane and the report stay gated on
     the soil unlock, as before). */
  function humusSync(){
    if(!state.humus) return;
    var now = Date.now();
    if(!state.humus.lastAt) state.humus.lastAt = state.savedAt || now;
    var elapsed = (now - state.humus.lastAt) / 1000;
    state.humus.lastAt = now;
    var f = humusFeedBurst(0);
    if(!(elapsed > 0)) return;
    var share = 1 - Math.exp(-HUMUS_DECOMP_RATE * humusDecompMult() * elapsed);
    var conv = (state.humus.litter || 0) * share;
    state.humus.litter = (state.humus.litter || 0) - conv;
    if(conv > 0) state.humus.total = (state.humus.total || 0) + conv * HUMUS_YIELD * humusYieldMult();
    humusRateCache.cons = f.consumed / elapsed;
    humusRateCache.feed = f.fed / elapsed;
    humusRateCache.gen = conv * HUMUS_YIELD * humusYieldMult() / elapsed;
  }
  /* alpha.135: the humus block's renderer (display only —
     reads the same dials and curve humusSync settles by and
     writes nothing). alpha.137: the figures are the lifetime
     amount and the STRENGTH it reads as; the rate line tells
     the supply story (flowers the bees used up -> litter ->
     humus) from the last settlement window's rates.
     alpha.144: the headline figure is the CORRECTION the
     amount reads as (the strength is the mapping's inner
     shape now), and the milestone bar tracks the
     correction's whole-number rungs. Two
     bars, both in the shared .pbar vocabulary: the
     decomposition bar's width is the share of all fallen
     litter already converted (the converted side estimated
     back into litter units at the current yield — a display
     estimate, not a ledger); it advances by tick, so it
     wears the flowing stripes, and it never wears
     .pbar-done: the metabolism has no finished state, the
     pool only empties and refills. The next-rung bar is
     plain progress toward the correction's next whole
     number, measured along the thickness H between the
     bracketing rungs. */
  function renderHumusBlock(){
    if(!$('humusBlock')) return;
    var total = state.humus ? (state.humus.total || 0) : 0;
    var litter = state.humus ? (state.humus.litter || 0) : 0;
    var hS = humusStrengthH(total), cor = humusCorrectionFromH(hS);
    setTxtIf($('humusTotalVal'), humusFmt(total));
    setTxtIf($('humusStrengthVal'), cor.toFixed(2));
    /* alpha.138: the thickness under the headline figure —
       the one intermediate step of the amount -> correction
       reading, so the conversion can be followed (amount,
       thickness, correction) instead of two figures side
       by side. */
    setTxtIf($('humusThicknessVal'), '厚み ' + hS.toFixed(2));
    var dl = $('humusDecompLine');
    if(dl){
      if(humusRateCache.cons > 0 || litter > 0 || total > 0)
        setTxtIf(dl, '落ち葉 ' + humusFmt(litter) + '（蜂が使い終えた花 +' + humusRateFmt(humusRateCache.cons) + '/秒 → 落ち葉 +' + humusRateFmt(humusRateCache.feed) + '/秒・分解して腐葉土 +' + humusRateFmt(humusRateCache.gen) + '/秒）');
      else
        setTxtIf(dl, '落ち葉 ' + humusFmt(litter) + '——蜂が花を訪れるたび、使い終えた花が森の床に落ちて、やがて腐葉土になっていくわ');
    }
    var db = $('humusDecompBar');
    if(db){
      var conv = total / Math.max(1e-9, HUMUS_YIELD * humusYieldMult());
      var share = (conv + litter) > 0 ? conv / (conv + litter) * 100 : 0;
      var w = Math.min(100, share).toFixed(1) + '%';
      if(db.style.width !== w) db.style.width = w;
    }
    /* alpha.144: the milestones are the correction's whole
       numbers (2 .. HUMUS_CORR_I) — the same rungs the
       humus achievements read. Past the last rung the
       correction only creeps toward its asymptote. */
    var nextC = 0;
    for(var ci = 2; ci <= HUMUS_CORR_I; ci++){ if(cor < ci - 1e-9){ nextC = ci; break; } }
    var nl = $('humusNextLine'), nw = $('humusNextBarWrap'), nb = $('humusNextBar');
    if(nextC){
      if(nw) nw.style.display = '';
      var needT = humusTotalForCorrection(nextC);
      if(nl) setTxtIf(nl, '次の節目 補正 ' + nextC + ' まで：腐葉土 あと ' + humusFmt(Math.max(0, needT - total)));
      if(nb){
        var hPrev = humusStrengthH(humusTotalForCorrection(nextC - 1)), hNext = humusStrengthH(needT);
        var pct = hNext > hPrev ? Math.min(100, Math.max(0, (hS - hPrev) / (hNext - hPrev) * 100)) : 100;
        var w2 = pct.toFixed(1) + '%';
        if(nb.style.width !== w2) nb.style.width = w2;
      }
    } else {
      if(nw) nw.style.display = 'none';
      if(nl) setTxtIf(nl, '節目はすべて通過したわ。あとは蓄積が増すにつれ、補正は少しずつ上限の ' + (HUMUS_CORR_I * HUMUS_CORR_TAIL_MUL).toFixed(2) + ' へ近づいていくわ');
    }
  }
  /* THE composition (alpha.144, the 2026-12-06 decisions;
     alpha.137's depth x strength is superseded): the soil's
     log contribution is
       log10(DEPTH x HUMUS CORRECTION) + the vine2 soil layer log.
     The product DEPTH x CORRECTION is the multiplier ITSELF
     — the correction is a plain 1-based multiplier (1 with
     no humus), not a log exponent and not a per-layer rate.
     Soil grown without the forest's metabolism behind it is
     weak BY THIS SHAPE: at correction 1 a 3,655-layer soil
     is worth its bare count (log 3.56), rising to log 4.51
     once the correction stands at its P14-band value ~8.9.
     The other depth readers keep their own rules and do
     NOT pass through here: soilSeedBonus (a harvest
     seed-count rule on the grown depth), maturationMs (its
     own curve on the grown depth), and the achievement /
     peak records (the depth itself is their metric). The
     dig soillog property adds no log here either: it turns
     the humus yield dial (see humusYieldMult), so its
     production arrives through the humus it helps make.
     alpha.147 (basic-seed widening): the 土 basic seed's
     production-log weight lands here in full — seedChanLog
     with the 'power' weight (1.0, the simulation centre
     candidate's wSoil). The seed's other side, the growth
     SPEED in soilAccelMult, is a clock factor rather than a
     production-log channel and keeps the full seedMult it
     has always read; what this split preserves is the seed's
     production-log total, which used to reach production
     only diffusely through faster depth growth and now also
     stands here directly, inside the log 2-6 support band
     the new soil form was calibrated to.
     alpha.174: the layer-weight blessings fold into the same
     product — depth x weight x correction. The weight is a
     per-run quantity (the ONCE family resets at ascension,
     like the depth it weighs), so it never mixes into the
     lifetime-side correction it multiplies; at weight 1 the
     product is the alpha.144 form unchanged. */
  function soilBoostLog(){
    return Math.log10(Math.max(1, soilLevel() * soilLayerWeightMult() * humusCorrection())) + vine2LayerLog('soil') + seedChanLog('soil', 'power');
  }
  /* Deep soil feeds the harvest ahead: bonus seeds per
     harvest. Reads the grown depth against the formula
     ladder BASE x RATIO^k (100 / 500 / 2,500 / 12,500 /
     62,500), capped at SOIL_SEED_BONUS_CAP (+5). */
  function soilSeedBonus(){
    if(!soilUnlocked()) return 0;
    var lv = soilLevel(), b = 0, th = SOIL_SEED_BONUS_BASE;
    while(b < SOIL_SEED_BONUS_CAP && lv >= th){ b++; th *= SOIL_SEED_BONUS_RATIO; }
    return b;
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
    /* alpha.171: this function owns the buttons' shown state,
       so it also owns telling the strip about it — while the
       pane is open, re-sync so the dig unlock landing (or the
       first render after the pane opens) raises / folds the
       strip without a reopen. The alpha.158 news clearing
       keys off soilTabNow() — the subtab actually shown —
       and is untouched by whether the strip is visible. */
    if(paneOpen('soil') && typeof syncSubtaskbar === 'function') syncSubtaskbar('soil');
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
    var lv = soilLevel(), peak = soilPeak();
    /* alpha.132: the depth IS the depth — no effective-level
       widening remains for the tile to summarise. */
    $('stSoil').textContent = lv + ' 段';
    if(!force && !paneOpen('soil')) return;
    var nt = $('soilNew');
    /* beta.51 (spec §7) / alpha.158 （あけ決定 2026-12-05):
       the subtab rule — a subtab's news clears when THAT
       subtab is shown, not when the pane opens. The dig
       marker is the case the rule was decided for: until
       alpha.158 the pane opening settled it (the old line
       below this comment); now only the 発掘 subtab being
       shown marks it seen, and the soil / dig news keys
       clear on their own subtabs the same way. This block
       only runs while the soil pane is open (or forced).
       The card's newtag lights for the dig opening over the
       same span as the tab badge (digUnseen), alongside the
       soil news tag as before. */
    if(paneOpen('soil')){
      var stab = soilTabNow();
      if(stab === 'dig'){
        clearNewsSubtab('soil:dig');
        if(digUnseen()){ digSeenSet(); renderNewsBadges(); }
      }else if(stab === 'soil'){
        clearNewsSubtab('soil:soil');
      }
    }
    if(nt) nt.style.display = ((state.news && state.news['soil']) || digUnseen()) ? '' : 'none';
    var sumEl = $('soilSummary');
    if(sumEl){
      /* remaining REAL seconds at the current acceleration:
         the layer's effective length minus the credited frac,
         divided back by the accel sum that produced the frac
         (soilNextLayerRemainSec keeps the figure finite at the
         extreme end, where the accel sum / frac can saturate) */
      var remain = soilNextLayerRemainSec(soilLayerSec(lv + 1), state.soil.frac || 0);
      setTxtIf(sumEl, '土壌 ' + lv + ' 段' + (peak > lv ? '（ピーク ' + peak + ' 段）' : '') + '・次の1段まで あと ' + Math.floor(remain / 60) + '分' + String(remain % 60).padStart(2, '0') + '秒（時間の経過でのみ育つわ・深くなるほど1段が重くなるの・' + ((state.settings && state.settings.offlineEnabled === false) ? 'オフラインプロセスがオフの間は進まないの' : 'オフラインでも進むの') + '）');
    }
    var bar = $('soilBar');
    if(bar){
      /* the bar is the progress WITHIN the current layer
         (frac against this layer's own length) */
      var barW = Math.min(100, (state.soil.frac || 0) / soilLayerSec(lv + 1) * 100) + '%';
      if(bar.style.width !== barW) bar.style.width = barW;
    }
    var boostEl = $('soilBoostInfo');
    if(boostEl){
      var sb = soilSeedBonus();
      var soilPt = passivePt('soil');
      /* the acceleration breakdown: total, then every channel
         that is actually hurrying the clock right now */
      var aParts = [];
      var aSeed = seedMult('soil'), aPass = soilPassiveTimeMult(), aVine = vine2ChanMult('soil', 'time'),
          aTree = soilTreeAccelMult(), aBless = soilBlessAccelMult(), aRet = soilReturnMult();
      if(aSeed > 1) aParts.push('土の種 ×' + aSeed.toFixed(2));
      if(aPass > 1) aParts.push('土パッシブ ×' + aPass.toFixed(2));
      if(aVine > 1) aParts.push('巡る蔦 ×' + aVine.toFixed(2));
      if(aTree > 1) aParts.push('根の力 ×' + aTree.toFixed(0));
      if(aBless > 1) aParts.push('恵み ×' + aBless.toFixed(2));
      if(aRet > 1) aParts.push('復帰 ×' + (aRet >= 10 ? Math.round(aRet) : aRet.toFixed(2)));
      var aTotal = soilAccelMult();
      /* alpha.133: the quality axis used to ride this line as
         one more clause; alpha.135 moves it into its own
         block below (renderHumusBlock) — the strength is
         still half of the 土の力 figure above (soilBoostLog
         is depth x strength), the block just gives the axis
         a face of its own. */
      /* alpha.138: the parenthetical carries the product
         itself so the step from the two factors to the
         multiplier can be followed. alpha.144: the factors
         are 段数 x 補正 and the product IS the soil's own
         multiplier (the leading figure additionally folds
         in the vine2 soil layer). */
      var corNow = humusCorrection();
      /* alpha.174: while a layer-weight blessing is held, the
         parenthetical names the weight as its own factor
         （段数 × 段の効き × 補正）; at weight 1 the line keeps
         the alpha.144 form byte for byte. */
      var wNow = soilLayerWeightMult();
      var coreNow = (wNow > 1)
        ? '（' + lv + ' 段 × 段の効き ' + wNow.toFixed(2) + ' × 腐葉土の補正 ' + corNow.toFixed(2) + ' ＝ ×' + humusFmt(lv * wNow * corNow) + '）'
        : '（' + lv + ' 段 × 腐葉土の補正 ' + corNow.toFixed(2) + ' ＝ ×' + humusFmt(lv * corNow) + '）';
      setTxtIf(boostEl, '土の力：全生産 ×' + fmtMultCoreBN(bnFromLog10(soilBoostLog())) + coreNow + (sb > 0 ? '・果実園の収穫で種 +' + sb + '（土の実り）' : '・土が ' + SOIL_SEED_BONUS_BASE + ' 段に届くと、果実園の収穫で種が増え始めるわ') + (soilPt > 0 ? '・土パッシブ ' + fmtPt(soilPt) + 'pt：成長速度 ×' + fmtPassiveMult('soil') : '') + (aTotal > 1 ? '・土壌の加速 ×' + (aTotal >= 100 ? Math.round(aTotal) : aTotal.toFixed(2)) + (aParts.length ? '（' + aParts.join('・') + '）' : '') : '') + ((state.tree && state.tree.so_home) ? '・常駐化済み（転輪で深さは戻るけれど、ピークは残って復帰を助けるわ）' : '・常駐化していない間は、自然転輪で土は森に還るわ'));
    }
    /* alpha.135: the humus block under the boost line. */
    renderHumusBlock();
  }

