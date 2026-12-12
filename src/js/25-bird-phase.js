"use strict";
  /* ================= bird phase （鳥フェーズ） =================
     The bird phase's second act, fully implemented (2026-11-27
     confirmed values): individual birds with one job each
     （増殖 / 特化型の作成）, per-type variety improvement
     （品種改良）, specialized （特化型） seeds and their own
     specialized passives. All balance numbers live in the
     single BPHASE table below. Design rules honoured
     throughout: NO hard caps anywhere (ceilings are made of
     logarithms and n/(n+2)-style decay), variety levels and
     the specialized passives survive natural rotation (the
     ascension path never resets bphase — it only receives the
     specialized seeds that planted specialized株 hand back),
     and a working bird
     never stops contributing to the layer effects （さえずり
     stays always-on — jobs and layer effects are independent,
     as the skeleton kept them).
     This layer never touches the existing bird systems: the
     flock count, chirping, carrying and the distant groves run
     exactly as before. The INDIVIDUAL count (birds that can
     hold a job) is its own small number — 2 at unlock, +3 from
     the lifetime-carried achievement ladder, +1 each from two
     bird-band blessings (7 in practice; one further future
     slot is reserved but not released) — and job slots
     reconcile against it, so extra slots simply stay dormant. */
  var BPHASE = {
    /* --- durations: spec values, never retuned --- */
    BREED_SECONDS: 300,            /* 増殖：基礎の刻み 5分（短縮軸は breedIntervalSec） */
    CRAFT_SECONDS: 6 * 3600,       /* 特化型の作成： 6時間の基礎時間。短縮は bird.speed の種類が除数として担う（birdJobDurationMs）——種の体系内では横並びの強さに留める（2026-12-06 の判断。旧コメントの「絶対に縮めない」は実装側の書き込みで、あけの決定ではなかった） */
    BREED_MIN_SECONDS: 120,        /* 増殖の実効間隔の下限 2分（全ての短縮を重ねた先の床） */
    /* --- 増殖 --- */
    BREED_MICRO_PT: 0.02,          /* 増殖の産出1個につき対象種の改良進捗 +0.02pt（実績の累計には数えない） */
    /* --- 特化型の作成 --- */
    CRAFT_COST: 200,               /* 作成1回の材料：基本型の種 200個（消費は tryStartCraft の1回だけ） */
    CRAFT_VPROGRESS: 500,          /* 作成1回でルーツへ入る改良進捗 500pt（＝200個×2.5、作成効率と改良効率が乗る） */
    /* --- 品種改良 --- */
    VARIETY_BONUS_PER: 0.7,        /* 主接続：実効 bonus への加算 0.7 × ln(1＋BL) */
    VARIETY_SUB_PER: 0.25,         /* 副接続：収穫パッシブ獲得量 ×(1 ＋ 0.25 × ln(1＋BL)) */
    DIRECT_COST_BASE: 10,          /* 直接改良コスト L→L+1： (10＋6L) 個 */
    DIRECT_COST_PER_LEVEL: 6,
    VARIETY_UNLOCK_LOG: 180,       /* 品種改良の解放の代替路：到達対数（生涯最大の最終対数）180（alpha.197〜、主門は鳥フェーズ解放） */
    /* --- 特化型 --- */
    SP_BONUS_ROOT_PER: 0.05,       /* 特化 bonus のルーツ連動： ×(1 ＋ 0.05 × ln(1＋BL_ルーツ)) */
    SP_ALL_A_PER: 0.0018,          /* 全増加特化の指数： A ＝ 0.0018 × ln(1＋BL_全増加)、Δe ＝ A × n/(n＋2) */
    SP_ALL_PASSIVE_PER: 0.0006,    /* 全増加の特化パッシブ： Δe ＝ 0.0006 × ln(1＋pt) */
    BASE_BIRDS: 2                  /* 解放時の仕事鳥 */
  };
  function bphase(){
    if(!state.bphase || typeof state.bphase !== 'object') state.bphase = defaultBPhase();
    return state.bphase;
  }
  /* ---- variety levels （品種改良） ------------------------------
     Levels are PER TYPE, uncapped, and persist across natural
     rotation. The accounting is unified: every source of
     progress (direct improvement, crafting, the breed job's
     micro-increment) lands in vprog, and the level is whatever
     the cumulative curve 3L² + 7L says it is — the cost of
     L -> L+1 is (10 + 6L) pt, so vprog only ever holds the
     progress WITHIN the current level. Anchors: 500pt from
     BL0 -> +11Lv, BL10 -> +5Lv, BL20 -> +3Lv, BL25 -> +3Lv. */
  function varietyLevel(id){
    if(!state.bphase || !state.bphase.levels) return 0;
    var v = Math.floor(Number(state.bphase.levels[id]) || 0);
    return v > 0 ? v : 0;
  }
  function varietyCostToNext(level){ return BPHASE.DIRECT_COST_BASE + BPHASE.DIRECT_COST_PER_LEVEL * level; }
  function directImproveCost(id){ return varietyCostToNext(varietyLevel(id)); }
  /* 主接続： the additive variety term on a type's effective
     bonus. 'all' adds it onto the (plantMult() - 1) term inside
     seedMult; every other type onto its bonus_base. */
  function varietyBonusAdd(id){
    var bl = varietyLevel(id);
    return bl > 0 ? BPHASE.VARIETY_BONUS_PER * Math.log(1 + bl) : 0;
  }
  function effBonusOf(id){ return seedDef(id).bonus + varietyBonusAdd(id); }
  /* 副接続： harvest-passive gains (both pools share the unit
     price) scale with the type's own variety level. */
  function passiveSubMult(id){
    var bl = varietyLevel(id);
    return bl > 0 ? 1 + BPHASE.VARIETY_SUB_PER * Math.log(1 + bl) : 1;
  }
  /* vine2 (beta.16): the seed family's thin-and-wide passive
     channel multiplies the orchard passive unit price here and
     in settlePassiveTicks — the two sites that share it */
  function passiveHarvestGain(id){ return PASSIVE_BASE_PT * orchardG() * passiveSubMult(id) * vine2ChanMult('seed', 'passive'); }
  /* Random garden-fruit passive （園の果実の追加供給）: the
     garden fruit that ripens on the global timer is an EXTRA
     SUPPLY slot, not a jackpot — harvesting it also grants a
     small amount of NORMAL harvest passive for a randomly
     drawn type. The type draw reuses rollSeedType (half 全増加,
     the rest split among the currently unlocked element types,
     so a locked type never appears), and the amount wavers
     only gently, in [GARDEN_FRUIT_ROLL_MIN, GARDEN_FRUIT_ROLL_MAX]
     = x0.8-x1.2 around that type's unit price (expected value
     stays the base) — a supply-like wobble, never a gamble.
     It never produces specialized seeds or specialized passive
     (those come only from the birds' crafting, as before), and
     it touches nothing else: the株 harvest and the hourly time
     supply both keep the fixed unit price (see harvestPlantFruit
     and settlePassiveTicks, which never call this). */
  var GARDEN_FRUIT_ROLL_MIN = 0.8, GARDEN_FRUIT_ROLL_MAX = 1.2;
  function rollGardenFruitPassive(){
    var id = rollSeedType();
    var base = passiveHarvestGain(id);
    var factor = GARDEN_FRUIT_ROLL_MIN + Math.random() * (GARDEN_FRUIT_ROLL_MAX - GARDEN_FRUIT_ROLL_MIN);
    return { id: id, gain: base * factor, factor: factor };
  }
  /* alpha.197: variety improvement unlocks WITH the bird
     phase — it is the phase's own growth curve, so its gate
     moves home to birdUnlocked(). The old lifetime reach
     (VARIETY_UNLOCK_LOG) stays as an alternative route, so a
     player who climbs to that reach without opening the
     birds keeps the access the old gate gave. The unlock is
     a computed judgement, never a stored flag: bird-open
     saves light it the moment they load, and nothing about
     production reads this gate (levels and their effects
     were always live below it — the gate only ever held
     direct improvement and its UI). */
  function varietyUnlocked(){
    return birdUnlocked() || maxRunLogOf(state.stats) >= BPHASE.VARIETY_UNLOCK_LOG;
  }
  /* Feed improvement progress into a type. `counted` marks the
     sources the 改良 achievements measure (direct improvement
     and crafting); the breed job's micro-increment passes
     false and never reaches the lifetime counter. */
  function addVProgress(id, amt, counted){
    if(!(amt > 0)) return;
    var p = bphase();
    if(counted) p.impTotal = (Number(p.impTotal) || 0) + amt;
    var v = (Number(p.vprog[id]) || 0) + amt;
    var lv = varietyLevel(id);
    /* The settle loop below is the definition — one level at a
       time. A bank spanning a great many levels in a single
       call (an astronomical 改良効率 on a legacy save landing
       six thousand levels in one tap, or the load sanitize's
       unreconciled bank) would keep that loop turning for
       millions of levels inside one call, so a bank that
       clearly spans thousands of levels is first jumped by the
       cost curve's closed form (vprogSettleJump): the landing
       is the same one the loop would reach, only the counting
       differs, and the loop itself then finishes the last few
       levels exactly as before. Below the jump threshold the
       loop runs untouched, bit for bit. */
    if(v >= vprogSettleSum(lv, VPROG_SETTLE_JUMP)){
      if(!isFinite(v)) v = Number.MAX_VALUE;
      var k = vprogSettleJump(v, lv);
      v -= vprogSettleSum(lv, k);
      lv += k;
    }
    var guard = 0;
    while(v >= varietyCostToNext(lv)){
      v -= varietyCostToNext(lv);
      lv++;
      /* Paranoia bound only: after the closed-form jump, at
         most a few levels remain for this loop in any state a
         double can resolve. The guard keeps an unresolvable
         residue (float noise at astronomical scale, where the
         loop's own landing is not computable either) from
         spinning — what it cannot settle simply stays banked,
         which every reader of vprog already tolerates. */
      if(++guard >= VPROG_SETTLE_TAIL_MAX) break;
    }
    p.levels[id] = lv;
    p.vprog[id] = v;
  }
  /* A bank spanning at least this many levels takes the
     closed-form jump in addVProgress; anything smaller always
     settles through the plain loop. */
  var VPROG_SETTLE_JUMP = 1024;
  var VPROG_SETTLE_TAIL_MAX = 100000;
  /* Sum of the next k direct-improvement level costs starting
     at level lv: k*BASE + PER*(k*lv + k(k-1)/2) — the level
     curve's arithmetic series, in one expression. */
  function vprogSettleSum(lv, k){
    return k * BPHASE.DIRECT_COST_BASE + BPHASE.DIRECT_COST_PER_LEVEL * (k * lv + k * (k - 1) / 2);
  }
  /* The largest k whose summed cost the bank v covers, from
     the quadratic's closed form, nudged to the exact landing
     by the sum itself (a bounded number of O(1) checks, so
     this helper is O(1) for any bank a double can hold). */
  function vprogSettleJump(v, lv){
    var a = BPHASE.DIRECT_COST_PER_LEVEL / 2;
    var b = BPHASE.DIRECT_COST_BASE + BPHASE.DIRECT_COST_PER_LEVEL * lv - a;
    var disc = b * b + 4 * a * v;
    var k = (isFinite(disc) && disc > 0) ? Math.floor((-b + Math.sqrt(disc)) / (2 * a)) : Math.floor(Math.sqrt(v / a));
    if(!(k >= 0)) k = 0;
    var adj = 0;
    while(adj++ < 64 && vprogSettleSum(lv, k + 1) <= v) k++;
    adj = 0;
    while(adj++ < 64 && k > 0 && vprogSettleSum(lv, k) > v) k--;
    return k;
  }
  /* ---- specialized kinds （特化の種類）: the 32-kind model ----
     alpha.148 redesign (brief: seed-soil-redesign-brief-2026-12-06).
     The specialized system used to keep ONE passive per seed
     type; it now keeps four specialized KINDS per category —
     8 categories x 4 = 32 kinds ('all' is the standing
     exception pair: its multiplier is the basic side and its
     Δe the specialized side, so it has no kinds). Each kind
     owns a lifetime pt pool (state.bphase.spKinds) and, for
     the seven seed-bearing categories, a specialized seed
     stock of its own (state.bphase.spKindStock):
       - a specialized seed is a seed OF A KIND. Crafting and
         specialized breeding produce kind seeds; planting one
         grows a specialized株 carrying that kind (p.spk).
       - the株's PLANT bonus stays type-level: a specialized株
         of any kind lifts its type's channel through the
         specialized bonus in seedMult, exactly as before —
         the kind decides only where the株's fruit and hourly
         ticks bank their specialized pt.
       - each kind's pt feeds exactly ONE effect, narrow and
         deep, at the action points named in SP_KIND_DEFS'
         consumers across the production code.
     alpha.201: 発掘 (dig) is a seed-bearing category like the
     other seven now — あけ's ruling (2026-12-11) gave it the
     ninth basic seed (20-fruit-seeds) and real kind stocks.
     The dig kinds' supply lines are the dig finds themselves
     (a rare specialized-seed drop and the basic-seed share of
     the find draw, both in 29-dig.js) plus the alpha.161
     assignment; the birds may only MULTIPLY dig kinds
     (breed), never create them (craft refuses dig material
     and the craft yield draw never names a dig kind). Three
     of the four dig kinds read onto the dig dials (survey /
     disc / dism); dig.reroll's reader landed in alpha.210
     (the lock-cost relief, spKindRerollRelief below).
     The old per-type pools and stocks were read into the
     heir kinds by migrateSpKindsV1 (06-state.js). */
  var SP_KIND_DEFS = [
    { key:'tsuru.tap',    type:'tsuru',  name:'タップ対数',           form:'対数型' },
    { key:'tsuru.auto',   type:'tsuru',  name:'オートクリック効率',   form:'倍率型' },
    { key:'tsuru.link',   type:'tsuru',  name:'タップ連動',           form:'加算型' },
    { key:'tsuru.pow',    type:'tsuru',  name:'力成長効率',           form:'力成長効率型' },
    { key:'spirit.pow',   type:'spirit', name:'力成長効率',           form:'力成長効率型' },
    { key:'spirit.vine',  type:'spirit', name:'蔦成長加算',           form:'派生型' },
    { key:'spirit.bloom', type:'spirit', name:'花開花加算',           form:'派生型' },
    { key:'spirit.rush',  type:'spirit', name:'精霊活性強化',         form:'倍率型' },
    { key:'flower.bloom', type:'flower', name:'開花供給',             form:'対数型' },
    { key:'flower.poll',  type:'flower', name:'受粉した花の効果量',   form:'蓄積連動型' },
    { key:'flower.humus', type:'flower', name:'腐葉土生産効率',       form:'対数型' },
    { key:'flower.bonus', type:'flower', name:'花のご褒美',           form:'対数型' },
    { key:'bee.poll',     type:'bee',    name:'受粉作業速度',         form:'倍率型' },
    { key:'bee.gather',   type:'bee',    name:'採蜜量',               form:'倍率型' },
    { key:'bee.bless',    type:'bee',    name:'蜜の加護',             form:'倍率型' },
    { key:'bee.grow',     type:'bee',    name:'蜂の増殖',             form:'倍率型' },
    { key:'soil.growth',  type:'soil',   name:'土壌の成長速度',       form:'倍率型' },
    { key:'soil.decomp',  type:'soil',   name:'分解の促し',           form:'倍率型' },
    { key:'soil.litter',  type:'soil',   name:'落ち葉の集い',         form:'倍率型' },
    { key:'soil.corr',    type:'soil',   name:'腐葉土補正の成長効率', form:'力成長効率型' },
    { key:'bird.breed',   type:'bird',   name:'増殖間隔',             form:'除数型' },
    { key:'bird.craft',   type:'bird',   name:'特化作成の効率',       form:'加算型' },
    { key:'bird.speed',   type:'bird',   name:'特化作成の速度',       form:'除数型' },
    { key:'bird.improve', type:'bird',   name:'品種改良の効率',       form:'加算型' },
    { key:'tsuta.self',   type:'tsuta',  name:'自前蓄積速度',         form:'倍率型' },
    { key:'tsuta.quest',  type:'tsuta',  name:'クエスト達成速度',     form:'加算型' },
    { key:'tsuta.reward', type:'tsuta',  name:'クエスト獲得報酬量',   form:'加算型' },
    { key:'tsuta.growth', type:'tsuta',  name:'巡る蔦の成長速度',     form:'倍率型' },
    { key:'dig.survey',   type:'dig',    name:'調査速度',             form:'倍率型' },
    { key:'dig.disc',     type:'dig',    name:'要求調査ポイント緩和', form:'除数型' },
    { key:'dig.dism',     type:'dig',    name:'分解ポイント効率',     form:'倍率型' },
    { key:'dig.reroll',   type:'dig',    name:'リロールロック費用軽減', form:'軽減型' }
  ];
  var SP_KIND_BY_ID = {};
  SP_KIND_DEFS.forEach(function(kd){ SP_KIND_BY_ID[kd.key] = kd; });
  /* The heir kind of each seed type: the kind that inherited
     the old per-type passive's seat in the migration, and the
     default kind wherever a stored specialized reference
     carries no kind of its own. */
  var SP_HEIR_KIND = { tsuru:'tsuru.tap', spirit:'spirit.pow', flower:'flower.bloom', bee:'bee.gather', soil:'soil.growth', bird:'bird.breed', tsuta:'tsuta.self', dig:'dig.survey' };
  var SP_KIND_TYPES = ['tsuru', 'spirit', 'flower', 'bee', 'soil', 'bird', 'tsuta', 'dig'];
  function spKindDef(key){ return SP_KIND_BY_ID[key] || null; }
  function spKindsOfType(type){ return SP_KIND_DEFS.filter(function(kd){ return kd.type === type; }); }
  /* Resolve a stored kind key against its type: the key itself
     when it names a kind OF that type, else the type's heir
     kind, else null ('all' and kind-less references). Every
     reader of plants / jobs / configs goes through here, so a
     missing or foreign key degrades to the heir, never breaks. */
  function spKindKeyOf(type, spk){
    var kd = (typeof spk === 'string') ? SP_KIND_BY_ID[spk] : null;
    if(kd && kd.type === type) return kd.key;
    return SP_HEIR_KIND[type] || null;
  }
  function spJobKindKey(j){ return j ? spKindKeyOf(j.type, j.spk) : null; }
  function spKindSeedName(key){
    var kd = SP_KIND_BY_ID[key];
    return kd ? '特化型の' + seedDef(kd.type).name + '（' + kd.name + '）' : '';
  }
  /* ---- specialized株 bonus (type-level, unchanged) ----------
     A specialized株 is tallied apart from base株 (spSeedCountOf)
     and lifts its channel through the specialized bonus:
     2 x bonus_base x (1 + 0.05 x ln(1 + BL of its root type)) —
     the 鳥 type is the one exception, fixed at 5.0 base by the
     design. 'all' specialized株 never enter seedMult at all:
     they feed the production exponent (spDeltaEPlants). */
  function spBonusBaseOf(id){ return id === 'bird' ? 5.0 : 2 * seedDef(id).bonus; }
  function spBonusOf(id){
    var bl = varietyLevel(id);
    return spBonusBaseOf(id) * (bl > 0 ? 1 + BPHASE.SP_BONUS_ROOT_PER * Math.log(1 + bl) : 1);
  }
  /* Per-plant bonuses AS APPLIED — the single pair of values
     every display quotes (alpha.191): a basic株 adds
     effBonusOf x plantMult x G per plant inside seedMult, a
     specialized株 adds spBonusOf x plantMult x G. alpha.190's
     readouts multiplied by plantMult but omitted G, so the
     printed figures lagged the computation whenever G > 1. */
  function effPlantBonusOf(id){ return effBonusOf(id) * plantMult() * orchardG(); }
  function spEffBonusOf(id){ return spBonusOf(id) * plantMult() * orchardG(); }
  /* ---- specialized seed stock --------------------------------
     Per KIND for the eight seed categories (spKindStock);
     'all' keeps its per-type stock (spStock) — the exception
     pair has no kinds. spStockCount(id) remains the per-type
     TOTAL every aggregate reader (breed list, modal, payment
     availability) already uses. */
  function spKindStockCount(key){
    if(!state.bphase || !state.bphase.spKindStock) return 0;
    var v = Math.floor(Number(state.bphase.spKindStock[key]) || 0);
    return v > 0 ? v : 0;
  }
  function addSpKindStock(key, n){
    if(!SP_KIND_BY_ID[key]) return;
    var p = bphase();
    if(!p.spKindStock || typeof p.spKindStock !== 'object') p.spKindStock = {};
    p.spKindStock[key] = spKindStockCount(key) + n;
  }
  /* Is a specialized kind currently planted anywhere? Garden
     plots only — the birds' distant groves never grow
     specialized seeds (see spSeedCountOf in 20-fruit-seeds),
     so there is no grove side to consult. Presence in
     state.fruit.plants IS the occupancy: a株 leaves the array
     only by harvest, by its life ending, or by thinning, so a
     kind whose last seed is in the ground reads as planted for
     its whole life, maturation phase included. */
  function spKindPlanted(key){
    if(!state.fruit || !state.fruit.plants) return false;
    for(var i = 0; i < state.fruit.plants.length; i++){
      var p = state.fruit.plants[i];
      if(p && p.sp && spKindKeyOf(p.t, p.spk) === key) return true;
    }
    return false;
  }
  /* alpha.188: WHICH kind a completed craft yields is drawn,
     not chosen — the player picks the type (the material), the
     kind is the craft's own instability. The draw prefers the
     type's kinds that are missing in the fullest sense: stock
     0 AND not currently planted (a kind growing its last seed
     is not missing — it comes back at harvest, and doubling it
     from the craft would collide with that return). While any
     missing kind remains, only missing kinds can come out, so
     a category completes in as many crafts as it has kinds;
     once none is missing, the draw is uniform over the type's
     kinds. Each completion re-reads the stock, so a batch of
     completions settled together fills the gaps one by one. */
  function craftYieldKindKey(type){
    /* alpha.201: dig kinds are NEVER a craft yield — the draw
       does not name them, so no completed craft can create a
       dig specialized seed (they enter only from dig finds).
       addSpKindStock(null) is a no-op, so a null here simply
       grants no seed. */
    if(type === 'dig') return null;
    var kinds = spKindsOfType(type);
    if(!kinds.length) return null;
    var missing = kinds.filter(function(kd){ return spKindStockCount(kd.key) <= 0 && !spKindPlanted(kd.key); });
    var pool = missing.length ? missing : kinds;
    return pool[Math.floor(Math.random() * pool.length)].key;
  }
  function spStockCount(id){
    if(id !== 'all'){
      var s = 0;
      spKindsOfType(id).forEach(function(kd){ s += spKindStockCount(kd.key); });
      return s;
    }
    if(!state.bphase || !state.bphase.spStock) return 0;
    var v = Math.floor(Number(state.bphase.spStock[id]) || 0);
    return v > 0 ? v : 0;
  }
  function addSpStock(id, n){
    /* 'all' only since alpha.148: the element types' specialized
       stock lives per kind (addSpKindStock). A stray element-id
       call would write the kind TOTAL into the retired per-type
       field, so it is ignored instead. */
    if(id !== 'all') return;
    var p = bphase();
    if(!p.spStock || typeof p.spStock !== 'object') p.spStock = emptySeedStock();
    p.spStock[id] = spStockCount(id) + n;
  }
  /* Pay n specialized seeds of a type out of its kind stocks,
     in definition order (direct improvement's sp / mix modes).
     Returns the amount actually paid; callers check the total
     (spStockCount) first, so a shortfall cannot occur. */
  function paySpKindStock(id, n){
    var rest = n;
    spKindsOfType(id).forEach(function(kd){
      if(rest <= 0) return;
      var take = Math.min(spKindStockCount(kd.key), rest);
      if(take > 0){ addSpKindStock(kd.key, -take); rest -= take; }
    });
    return n - rest;
  }
  /* ---- specialized pt pools ----------------------------------
     Per KIND lifetime pt (spKinds), banked by that kind's
     specialized株 fruits and their hourly ticks, entirely
     separate from the base harvest passives. spPassivePt(id)
     remains the per-type TOTAL (the 'all' pool itself for
     'all'); addSpPassive is now 'all'-only — the Δe pool. */
  function spKindPt(key){
    if(!state.bphase || !state.bphase.spKinds) return 0;
    var v = Number(state.bphase.spKinds[key]);
    return (isFinite(v) && v > 0) ? v : 0;
  }
  function addSpKindPt(key, amt){
    if(!(amt > 0) || !SP_KIND_BY_ID[key]) return;
    var p = bphase();
    if(!p.spKinds || typeof p.spKinds !== 'object') p.spKinds = {};
    p.spKinds[key] = spKindPt(key) + amt;
    /* alpha.155: the SAME deposit also feeds the kind's PASSIVE
       pool at SPK.PASSIVE_SHARE — あけ's standing rule (design
       memo 2026-11-25, reaffirmed 2026-12-07): harvesting a kind
       earns that SAME kind's passive at a fixed proportion,
       accumulated per kind, never as a whole-type pool. The
       deposit itself is already priced through the orchard tap
       (PASSIVE_BASE_PT x orchardG x the variety sub-connection x
       the vine2 passive channel — see the two banking sites in
       21-fruit-harvest / 22-fruit-garden), so the passive share
       rides the same tap: ACCUMULATION has no passive-specific
       cap (its pace is set by the orchard multiplier's own
       growth); the bound on the passive's influence sits on
       the READ side instead — the strong soft cap on the term
       (spkPassiveCap / PASSIVE_TERM_CAP, cap follow-up below).
       Splitting here, inside the one deposit
       function, keeps every present and future banking site on
       the rule by construction. */
    addSpKindPassivePt(key, amt * SPK.PASSIVE_SHARE);
  }
  /* ---- per-kind PASSIVE pools (alpha.155) ---------------------
     The floor under each kind （あけ, 2026-12-07): a passive is
     what keeps a kind's ability faintly in force while that
     kind is not being grown. Depth order by design: the main
     effect (narrow, deep) > the kind passive (the kind's own
     ability, narrow, a little shallow) > the base harvest
     passive (wide, super shallow). Each passive pool is a
     lifetime pool beside its main pool (spKindPassive), fed
     only by the share split in addSpKindPt above; its effect
     is the kind's OWN form evaluated on the passive pool,
     discounted by SPK.PASSIVE_DEPTH and folded through the
     strong soft cap on the term (spkPassiveCap), added onto
     the same dial as the main effect inside every reader
     below — the
     2026-12-06 stacking rule (the incrementing side adds on a
     shared dial or decays; it never opens a new frame). The
     dig kinds share the machinery: with no supply line their
     passive pools sit at 0 and every term is the identity. */
  function spKindPassivePt(key){
    if(!state.bphase || !state.bphase.spKindPassive) return 0;
    var v = Number(state.bphase.spKindPassive[key]);
    return (isFinite(v) && v > 0) ? v : 0;
  }
  function addSpKindPassivePt(key, amt){
    if(!(amt > 0) || !SP_KIND_BY_ID[key]) return;
    var p = bphase();
    if(!p.spKindPassive || typeof p.spKindPassive !== 'object') p.spKindPassive = {};
    p.spKindPassive[key] = spKindPassivePt(key) + amt;
  }
  function spPassivePt(id){
    if(id !== 'all'){
      var s = 0;
      spKindsOfType(id).forEach(function(kd){ s += spKindPt(kd.key); });
      return s;
    }
    if(!state.bphase || !state.bphase.spPassive) return 0;
    var v = Number(state.bphase.spPassive[id]);
    return (isFinite(v) && v > 0) ? v : 0;
  }
  function addSpPassive(id, amt){
    if(!(amt > 0)) return;
    var p = bphase();
    if(!p.spPassive || typeof p.spPassive !== 'object') p.spPassive = emptySeedStock();
    p.spPassive[id] = spPassivePt(id) + amt;
  }
  /* 全増加の指数 Δe — planted株 (soft-capped by n/(n+2), the
     ceiling A itself growing logarithmically with BL) plus the
     specialized passive's always-on term. The sum is uncapped:
     both parts are logarithmic at heart. */
  function spDeltaEPlants(){
    var bl = varietyLevel('all');
    if(bl <= 0) return 0;
    var n = spSeedCountOf('all', Date.now());
    if(n <= 0) return 0;
    return BPHASE.SP_ALL_A_PER * Math.log(1 + bl) * n / (n + 2);
  }
  function spDeltaEPassive(){
    var pt = spPassivePt('all');
    return pt > 0 ? BPHASE.SP_ALL_PASSIVE_PER * Math.log(1 + pt) : 0;
  }
  function spExpDeltaE(){ return spDeltaEPlants() + spDeltaEPassive(); }
  /* ---- specialized kind factors ------------------------------
     Coefficients: the calibration sweep's TIGHT-side candidate
     set A (seed-soil-simulation1-2026-12-06; あけ's rule is to
     open on the tight side of the passing band) — log kinds
     kTap 0.0008 / kBloom 0.0004, multiplier kinds 0.3 / N50,
     the power-growth template geometric a 0.002 / b 0.02 at
     50 pt per level, the derivation share saturating at 0.30.
     The three heir kinds keep the forms their per-type
     predecessors already had (gather 1.0/100, breed 0.15/50,
     self 0.5/50): those seats were live and balanced as they
     stood. Everything here is a 仮置き pending α test play.
     Stacking rule (2026-12-06): finite / fixed holders (tree
     nodes) may keep separate multiplicative frames; the
     incrementing side (these kinds, passives, equipment) is
     managed by same-dial addition or decaying forms — every
     form below is one of the two: a log10-decay multiplier, an
     additive term inside an existing (1 + …) dial, or a
     soft-capped log (softCapLogTail, the house soft cap). */
  var SPK = {
    LOG_K_TAP: 0.0008, LOG_K_BLOOM: 0.0004, LOG_K_FLOWER: 0.0008,
    MULT_COEF: 0.3, MULT_N: 50,
    GATHER_COEF: 1.0, GATHER_N: 100,
    BREED_COEF: 0.15, BREED_N: 50,
    SELF_COEF: 0.5, SELF_N: 50,
    CPOLL_MAX: 0.1, CPOLL_K: 1000,
    /* alpha.210 placeholders （仮置き, あけ 2026-12-11 —
       deliberately restrained): the dig.reroll lock-relief
       rate's rational saturation, s = REROLL_MAX x ptEff /
       (ptEff + REROLL_K). The 0.5 is a THEORETICAL ceiling
       the curve only approaches (ptEff 10,000 -> s = 25%);
       no clamp is applied anywhere. */
    REROLL_MAX: 0.5, REROLL_K: 10000,
    POW_A: 0.002, POW_B: 0.02, POW_PT_PER_LV: 50,
    DERIVE_MAX: 0.30, DERIVE_K: 2000,
    LINK_PER: 0.005, LINK_N: 50,
    FRAME_PER: 0.05, FRAME_N: 50,
    DIAL_PER: 0.5, DIAL_N: 50,
    /* alpha.155 placeholders （仮置き, tight side like the rest
       of set A): PASSIVE_SHARE is the fixed proportion of every
       kind deposit that also lands in the kind's passive pool
       (the one number the 2026-11-25 decision left open);
       PASSIVE_DEPTH is how shallow the passive reads against
       the main effect — the passive term is the kind's own form
       on the passive pool, scaled by this. */
    PASSIVE_SHARE: 0.25, PASSIVE_DEPTH: 0.5,
    /* alpha.155 (cap follow-up, あけ 2026-12-07): the passive
       TERM — not the pool — carries a strong soft cap. Passive
       accumulation is already fast at production scale (the
       harvest route banks up to ~383x the tick route, and
       production-grade saves reach passive pools where the raw
       term runs to hundreds of thousands of log points on the
       power-growth kinds), so the term every reader adds is
       folded through spkPassiveCap below: a rational saturation
       t / (1 + t / CAP) whose asymptote is this CAP, in term
       units (log points for the log kinds, the excess over 1
       for the multiplier / divisor kinds, the raw addition for
       the additive kinds). Calibrated to bind inside TODAY's
       reachable range, not a far-future one: at the measured
       max-drive point (bee.gather, 24h at the tool ceiling,
       raw term 3.74) it already cuts the term to ~1.30, and
       production-scale power-growth terms saturate at the
       asymptote. Small terms (early game) pass nearly whole.
       Placeholder （仮置き, tight side), like SHARE / DEPTH. */
    PASSIVE_TERM_CAP: 2
  };
  /* Shared forms. The log form is the base passives' own shape
     (k x pt through softCapLogTail — the beta.54 lesson: raw
     logs overflow the double range, the capped log never
     does). The multiplier form is the old specialized shape
     (1 + coef x log10(1 + pt/N)): logarithmic decay, no cap. */
  /* alpha.155: every form exists in an At(pt) shape so the
     passive layer can evaluate the kind's own form on the
     PASSIVE pool. Each reader below returns main + passive:
     the passive term is the same form on the passive pool,
     scaled by SPK.PASSIVE_DEPTH and folded through
     spkPassiveCap (the strong soft cap on the term — see
     PASSIVE_TERM_CAP), folded in HERE so every consumer and
     every display inherits the sum on the same dial — no call
     site changes. spKindPassiveTerm below is exactly this
     capped term, so the garden list shows what production
     receives. */
  function spKindLogKAt(pt, k){ return pt > 0 ? softCapLogTail(k * pt) : 0; }
  function spKindMultExAt(pt, coef, N){ return pt > 0 ? coef * Math.log10(1 + pt / N) : 0; }
  function spKindLogAddAt(pt, per, N){ return pt > 0 ? per * Math.log10(1 + pt / N) : 0; }
  /* The strong soft cap on the passive TERM, shared by every
     form (the house rational saturation, same family as the
     vine2 channel conversion): t / (1 + t / CAP), half-value
     at t = CAP, asymptote CAP. The main side and the base
     harvest passive layer are NOT routed through here. A
     non-finite raw term (defensive: the forms are built to
     stay finite, but an infinite log here is the beta-era
     production-zeroing shape) reads as the asymptote. */
  function spkPassiveCap(t){
    if(!(t > 0)) return 0;
    if(!isFinite(t)) return SPK.PASSIVE_TERM_CAP;
    return t / (1 + t / SPK.PASSIVE_TERM_CAP);
  }
  function spKindLogK(key, k){ return spKindLogKAt(spKindPt(key), k) + spkPassiveCap(SPK.PASSIVE_DEPTH * spKindLogKAt(spKindPassivePt(key), k)); }
  function spKindMultF(key, coef, N){ return 1 + spKindMultExAt(spKindPt(key), coef, N) + spkPassiveCap(SPK.PASSIVE_DEPTH * spKindMultExAt(spKindPassivePt(key), coef, N)); }
  function spKindLogAdd(key, per, N){ return spKindLogAddAt(spKindPt(key), per, N) + spkPassiveCap(SPK.PASSIVE_DEPTH * spKindLogAddAt(spKindPassivePt(key), per, N)); }
  /* 力成長効率型 (the shared power-growth template): the pt
     pool reads as LEVELS (50 pt each), and the per-level
     increment itself grows geometrically — level i adds
     a(1+b)^(i-1) — so the accumulation is the closed form
     a((1+b)^L − 1)/b, read through softCapLogTail like every
     other production log in the game (the decay the brief
     asked this form to carry). Used by tsuru.pow (tap log),
     spirit.pow (auto log) and soil.corr (the humus mapping's
     input side). */
  function spKindPowLevel(key){ return Math.floor(spKindPt(key) / SPK.POW_PT_PER_LV); }
  function spKindPowAcc(key){
    return spKindPowAccAt(spKindPt(key)) + spkPassiveCap(SPK.PASSIVE_DEPTH * spKindPowAccAt(spKindPassivePt(key)));
  }
  function spKindPowAccAt(pt){
    var L = Math.floor(pt / SPK.POW_PT_PER_LV);
    if(L <= 0) return 0;
    var acc = SPK.POW_A * (Math.pow(1 + SPK.POW_B, L) - 1) / SPK.POW_B;
    if(isFinite(acc)) return softCapLogTail(acc);
    /* The closed form overflows the double range once L is in
       the tens of thousands — and a real pool can hold
       millions of pt (L in the hundreds of thousands), where
       (1+b)^L itself is already Infinity. An infinite log
       here would zero production through bnMulLog's guard
       (the beta-era contamination shape), so past the
       overflow the accumulation is composed in log space and
       folded through the same soft-cap tail analytically:
       for x far past the knee, softCapLogTail(x) equals
       KNEE + TAIL x (ln x − ln TAIL) up to a correction that
       vanishes at these magnitudes, and the two branches
       agree at the switch. */
    var lnAcc = L * Math.log(1 + SPK.POW_B) + Math.log(SPK.POW_A / SPK.POW_B);
    return PASSIVE_LOG_KNEE + PASSIVE_LOG_TAIL * (lnAcc - Math.log(PASSIVE_LOG_TAIL));
  }
  /* 派生型 (the derivation template): spirit.vine and
     spirit.bloom draw a SHARE of tsuru.pow's accumulation.
     The share grows with the kind's own pt towards DERIVE_MAX
     along a saturating curve. The source is NEVER reduced —
     derivation, not transfer （按分なし, 2026-12-06): the same
     accumulation also lands in full on the tap channel. */
  function spKindDeriveShareAt(pt){
    return pt > 0 ? SPK.DERIVE_MAX * pt / (pt + SPK.DERIVE_K) : 0;
  }
  function spKindDeriveShare(key){
    return spKindDeriveShareAt(spKindPt(key));
  }
  /* alpha.155: the passive pool derives too, at PASSIVE_DEPTH —
     the combined share can therefore reach DERIVE_MAX x
     (1 + PASSIVE_DEPTH) of the source accumulation. The source
     is still never reduced （按分なし）: main and passive both
     draw on the full tsuru.pow accumulation, passive included.
     Cap follow-up: the passive's derived LOG (source x depth x
     passive share) passes through spkPassiveCap like every
     other passive term; the share itself is unchanged, so the
     garden text's share percentage stays truthful and the
     capped log is what production receives. */
  function spKindDeriveLog(key){ return spKindPowAcc('tsuru.pow') * spKindDeriveShareAt(spKindPt(key)) + spkPassiveCap(spKindPowAcc('tsuru.pow') * SPK.PASSIVE_DEPTH * spKindDeriveShareAt(spKindPassivePt(key))); }
  /* --- tsuru --- */
  function spKindTapLog(){ return spKindLogK('tsuru.tap', SPK.LOG_K_TAP); }
  function spKindAutoMult(){ return spKindMultF('tsuru.auto', SPK.MULT_COEF, SPK.MULT_N); }
  /* tapPct is a fraction: the link kind adds percentage
     POINTS (as a fraction) on the same log-decay grain */
  function spKindTapLinkFrac(){ return spKindLogAdd('tsuru.link', SPK.LINK_PER, SPK.LINK_N); }
  /* --- spirit --- */
  function spKindRushMult(){ return spKindMultF('spirit.rush', SPK.MULT_COEF, SPK.MULT_N); }
  /* --- flower --- */
  function spKindBloomLog(){ return spKindLogK('flower.bloom', SPK.LOG_K_BLOOM); }
  /* 受粉した花の効果量: an addition onto beeBoostLog's
     pollination coefficient (2.0). The sweep found the wall
     at 0.15–0.25 (at 0.25 every candidate failed — the
     endgame bee channel has only ~+2 log of headroom), so
     the addition saturates at CPOLL_MAX = 0.1, the tight
     candidate's value, approached along pt/(pt+K). */
  function spKindPollCoef(){
    var pt = spKindPt('flower.poll');
    var v = pt > 0 ? SPK.CPOLL_MAX * pt / (pt + SPK.CPOLL_K) : 0;
    /* alpha.155: the passive term is added the same way, but
       the SUM is held under CPOLL_MAX — this dial is the one
       binding constraint the sweep found (the bee channel's
       headroom), so the passive may push the coefficient
       towards the cap, never past it. Cap follow-up: this
       dial deliberately does NOT also route its passive term
       through spkPassiveCap. The whole dial (main + passive)
       is bounded by CPOLL_MAX = 0.1 — two orders of magnitude
       under PASSIVE_TERM_CAP's asymptote, where the rational
       cap would move the term by ~2% at most — and CPOLL_MAX
       already caps the SUM, passive included, which is the
       stronger and structurally different guard (a coupling
       constraint, not a term soft cap). One operative cap per
       dial keeps the structure simple: CPOLL_MAX stays, the
       generic term cap governs the other 31 kinds. */
    var ppt = spKindPassivePt('flower.poll');
    if(ppt > 0) v = Math.min(SPK.CPOLL_MAX, v + SPK.PASSIVE_DEPTH * SPK.CPOLL_MAX * ppt / (ppt + SPK.CPOLL_K));
    return v;
  }
  function spKindHumusLog(){ return spKindLogK('flower.humus', SPK.LOG_K_FLOWER); }
  function spKindBonusLog(){ return spKindLogK('flower.bonus', SPK.LOG_K_FLOWER); }
  /* --- bee --- */
  function spKindPollSpeedMult(){ return spKindMultF('bee.poll', SPK.MULT_COEF, SPK.MULT_N); }
  function spKindGatherMult(){ return spKindMultF('bee.gather', SPK.GATHER_COEF, SPK.GATHER_N); }
  function spKindBlessMult(){ return spKindMultF('bee.bless', SPK.MULT_COEF, SPK.MULT_N); }
  function spKindGrowMult(){ return spKindMultF('bee.grow', SPK.MULT_COEF, SPK.MULT_N); }
  /* --- soil --- */
  function spKindSoilGrowthMult(){ return spKindMultF('soil.growth', SPK.MULT_COEF, SPK.MULT_N); }
  function spKindDecompAdd(){ return spKindLogAdd('soil.decomp', SPK.MULT_COEF, SPK.MULT_N); }
  function spKindLitterAdd(){ return spKindLogAdd('soil.litter', SPK.MULT_COEF, SPK.MULT_N); }
  /* --- bird --- */
  function spKindBreedDiv(){ return spKindMultF('bird.breed', SPK.BREED_COEF, SPK.BREED_N); }
  function spKindCraftAdd(){ return spKindLogAdd('bird.craft', SPK.FRAME_PER, SPK.FRAME_N); }
  function spKindImproveAdd(){ return spKindLogAdd('bird.improve', SPK.FRAME_PER, SPK.FRAME_N); }
  function spKindCraftSpeedDiv(){ return spKindMultF('bird.speed', SPK.MULT_COEF, SPK.MULT_N); }
  /* --- tsuta --- */
  function spKindSelfMult(){ return spKindMultF('tsuta.self', SPK.SELF_COEF, SPK.SELF_N); }
  function spKindQuestAdd(){ return spKindLogAdd('tsuta.quest', SPK.DIAL_PER, SPK.DIAL_N); }
  function spKindRewardAdd(){ return spKindLogAdd('tsuta.reward', SPK.DIAL_PER, SPK.DIAL_N); }
  function spKindTsutaGrowthMult(){ return spKindMultF('tsuta.growth', SPK.SELF_COEF, SPK.SELF_N); }
  /* --- dig (pools at 0 until a supply line exists: identity) --- */
  function spKindSurveyMult(){ return spKindMultF('dig.survey', SPK.MULT_COEF, SPK.MULT_N); }
  function spKindDiscDiv(){ return spKindMultF('dig.disc', SPK.MULT_COEF, SPK.MULT_N); }
  /* alpha.150 （便4): dig.dism's reader — a plain multiplier
     on digDismantleYield (29-dig.js folds it in there, so the
     reroll cost anchored to the effective yield follows it,
     exactly as the beta.67 note there prescribes). Same
     generic multiplier form as dig.survey (set A: coef 0.3 /
     N 50, log-decay, no hard cap). The dig pools still have
     no supply line, so this reads 1 until one exists. */
  function spKindDismMult(){ return spKindMultF('dig.dism', SPK.MULT_COEF, SPK.MULT_N); }
  /* alpha.210: dig.reroll's reader — the lock-cost relief
     rate s （あけ's ruling, 2026-12-11: form B). The kind
     eases the reroll LOCK ladder's factorial jumps, never
     the cost as a whole — the flat discount on the whole
     cost is the dig BASIC seed's reroll channel, a separate
     frame that divides inside digRerollCost (29-dig.js),
     where this rate reshapes the lock table's step ratios.
     Shape: the pools are summed in pt FIRST (main +
     PASSIVE_DEPTH x passive — the same reading as every
     other kind) and the sum passes through ONE rational
     saturation, s = REROLL_MAX x ptEff / (ptEff + REROLL_K),
     so the theoretical ceiling is exactly 0.5, approached
     asymptotically and never clamped (ptEff 1,000 -> ~4.5%,
     10,000 -> 25%). Like flower.poll, the passive folds in
     ahead of the dial's own saturation instead of through
     spkPassiveCap: the saturation IS this dial's guard. */
  function spKindRerollRelief(){
    var pt = spKindPt('dig.reroll') + SPK.PASSIVE_DEPTH * spKindPassivePt('dig.reroll');
    if(!(pt > 0)) return 0;
    return SPK.REROLL_MAX * pt / (pt + SPK.REROLL_K);
  }
  /* The effective-value line for one kind, shown in the
     garden's kind list and quoted when a specialized fruit of
     that kind is harvested. */
  function spKindEffectText(key){
    var kd = SP_KIND_BY_ID[key];
    if(!kd) return '';
    switch(key){
      case 'tsuru.tap': return 'タップ系（手タップ＋蜂のオートクリック）の対数 +' + spKindTapLog().toFixed(3);
      case 'tsuru.auto': return 'オートクリックの速さと庭タイマーの割引 ×' + spKindAutoMult().toFixed(3);
      case 'tsuru.link': return 'タップ連動 +' + (spKindTapLinkFrac() * 100).toFixed(2) + '%';
      case 'tsuru.pow': return 'タップ系の対数 +' + spKindPowAcc(key).toFixed(3) + '（力成長効率 Lv' + spKindPowLevel(key) + '）';
      case 'spirit.pow': return '自動生産の対数 +' + spKindPowAcc(key).toFixed(3) + '（力成長効率 Lv' + spKindPowLevel(key) + '）';
      case 'spirit.vine': return '巡る蔦の成長へ、つるの力成長効率の蓄積の ' + (spKindDeriveShare(key) * 100).toFixed(1) + '% を派生（対数 +' + spKindDeriveLog(key).toFixed(3) + '）';
      case 'spirit.bloom': return '開花の供給へ、つるの力成長効率の蓄積の ' + (spKindDeriveShare(key) * 100).toFixed(1) + '% を派生（対数 +' + spKindDeriveLog(key).toFixed(3) + '）';
      case 'spirit.rush': return '精霊活性の倍率 ×' + spKindRushMult().toFixed(3);
      case 'flower.bloom': return '開花の供給側の対数 +' + spKindBloomLog().toFixed(3);
      case 'flower.poll': return '受粉した花の効果量の係数 +' + spKindPollCoef().toFixed(3) + '（基礎 2.0 への加算）';
      case 'flower.humus': return '腐葉土の変換効率の対数 +' + spKindHumusLog().toFixed(3) + '（装備の変換効率と同じダイヤル）';
      case 'flower.bonus': return '花のご褒美の対数 +' + spKindBonusLog().toFixed(3);
      case 'bee.poll': return '受粉の作業速度 ×' + spKindPollSpeedMult().toFixed(3);
      case 'bee.gather': return '採蜜量 ×' + spKindGatherMult().toFixed(3);
      case 'bee.bless': return '蜜の加護の倍率 ×' + spKindBlessMult().toFixed(3);
      case 'bee.grow': return '蜂の増殖速度 ×' + spKindGrowMult().toFixed(3);
      case 'soil.growth': return '土壌の成長速度 ×' + spKindSoilGrowthMult().toFixed(3);
      case 'soil.decomp': return '落ち葉の分解の促し +' + spKindDecompAdd().toFixed(3) + '（ツリーの促しと同じダイヤル）';
      case 'soil.litter': return '落ち葉の集い +' + spKindLitterAdd().toFixed(3) + '（ツリーの集いと同じダイヤル）';
      case 'soil.corr': return '腐葉土補正の伸び：蓄積の入力側 ×' + pow10Sat(spKindPowAcc(key)).toFixed(3) + '（力成長効率 Lv' + spKindPowLevel(key) + '）';
      case 'bird.breed': return '増殖の間隔 ÷' + spKindBreedDiv().toFixed(3);
      case 'bird.craft': return '特化作成の効率の枠 +' + spKindCraftAdd().toFixed(3);
      case 'bird.speed': return '特化作成の時間 ÷' + spKindCraftSpeedDiv().toFixed(3);
      case 'bird.improve': return '品種改良の効率の枠 +' + spKindImproveAdd().toFixed(3);
      case 'tsuta.self': return '自前蓄積（巡り／生涯の巡り）の速度 ×' + spKindSelfMult().toFixed(3);
      case 'tsuta.quest': return 'クエスト達成速度の枠 +' + spKindQuestAdd().toFixed(3);
      case 'tsuta.reward': return 'クエスト獲得報酬量の蓄積 +' + spKindRewardAdd().toFixed(3) + '（報酬のソフトキャップの内側）';
      case 'tsuta.growth': return '巡る蔦の成長速度 ×' + spKindTsutaGrowthMult().toFixed(3);
      case 'dig.survey': return '調査速度 ×' + spKindSurveyMult().toFixed(3);
      case 'dig.disc': return '要求調査ポイント ÷' + spKindDiscDiv().toFixed(3);
      case 'dig.dism': return '分解ポイント ×' + spKindDismMult().toFixed(3);
      case 'dig.reroll': return 'リロールのロック費用の跳ね上がり軽減率 ' + (spKindRerollRelief() * 100).toFixed(2) + '%';
    }
    return '';
  }
  /* alpha.155: the PASSIVE term of one kind, in the same unit
     its main reader returns (log points for the log kinds, the
     excess over 1 for the multiplier / divisor kinds, the raw
     addition for the additive kinds, the coefficient addition
     for flower.poll) — AFTER the strong soft cap
     (spkPassiveCap), so this is the term production actually
     receives. Every main reader above is exactly main-form +
     this term, so what the garden list shows as the passive's
     contribution is what production receives. flower.poll is
     the one exception in shape, not in honesty: its term is
     the actual increment of spKindPollCoef over the main-only
     value (that dial's operative cap is CPOLL_MAX on the sum —
     see spKindPollCoef). dig.reroll (alpha.210) is shaped the
     same way: its term is the increment of spKindRerollRelief
     over the main-only rate. */
  function spKindPassiveTerm(key){
    var ppt = spKindPassivePt(key);
    if(!(ppt > 0)) return 0;
    var D = SPK.PASSIVE_DEPTH;
    switch(key){
      case 'tsuru.tap': return spkPassiveCap(D * spKindLogKAt(ppt, SPK.LOG_K_TAP));
      case 'tsuru.auto': return spkPassiveCap(D * spKindMultExAt(ppt, SPK.MULT_COEF, SPK.MULT_N));
      case 'tsuru.link': return spkPassiveCap(D * spKindLogAddAt(ppt, SPK.LINK_PER, SPK.LINK_N));
      case 'tsuru.pow': case 'spirit.pow': case 'soil.corr': return spkPassiveCap(D * spKindPowAccAt(ppt));
      case 'spirit.vine': case 'spirit.bloom': return spkPassiveCap(D * spKindPowAcc('tsuru.pow') * spKindDeriveShareAt(ppt));
      case 'spirit.rush': return spkPassiveCap(D * spKindMultExAt(ppt, SPK.MULT_COEF, SPK.MULT_N));
      case 'flower.bloom': return spkPassiveCap(D * spKindLogKAt(ppt, SPK.LOG_K_BLOOM));
      case 'flower.poll': {
        var pt = spKindPt(key);
        var mainOnly = pt > 0 ? SPK.CPOLL_MAX * pt / (pt + SPK.CPOLL_K) : 0;
        return spKindPollCoef() - mainOnly;
      }
      case 'flower.humus': case 'flower.bonus': return spkPassiveCap(D * spKindLogKAt(ppt, SPK.LOG_K_FLOWER));
      case 'bee.poll': case 'bee.bless': case 'bee.grow': return spkPassiveCap(D * spKindMultExAt(ppt, SPK.MULT_COEF, SPK.MULT_N));
      case 'bee.gather': return spkPassiveCap(D * spKindMultExAt(ppt, SPK.GATHER_COEF, SPK.GATHER_N));
      case 'soil.growth': return spkPassiveCap(D * spKindMultExAt(ppt, SPK.MULT_COEF, SPK.MULT_N));
      case 'soil.decomp': case 'soil.litter': return spkPassiveCap(D * spKindLogAddAt(ppt, SPK.MULT_COEF, SPK.MULT_N));
      case 'bird.breed': return spkPassiveCap(D * spKindMultExAt(ppt, SPK.BREED_COEF, SPK.BREED_N));
      case 'bird.craft': case 'bird.improve': return spkPassiveCap(D * spKindLogAddAt(ppt, SPK.FRAME_PER, SPK.FRAME_N));
      case 'bird.speed': return spkPassiveCap(D * spKindMultExAt(ppt, SPK.MULT_COEF, SPK.MULT_N));
      case 'tsuta.self': case 'tsuta.growth': return spkPassiveCap(D * spKindMultExAt(ppt, SPK.SELF_COEF, SPK.SELF_N));
      case 'tsuta.quest': case 'tsuta.reward': return spkPassiveCap(D * spKindLogAddAt(ppt, SPK.DIAL_PER, SPK.DIAL_N));
      case 'dig.survey': case 'dig.disc': case 'dig.dism': return spkPassiveCap(D * spKindMultExAt(ppt, SPK.MULT_COEF, SPK.MULT_N));
      case 'dig.reroll': {
        var mpt = spKindPt(key);
        var mainOnly = mpt > 0 ? SPK.REROLL_MAX * mpt / (mpt + SPK.REROLL_K) : 0;
        return spKindRerollRelief() - mainOnly;
      }
    }
    return 0;
  }
  /* The passive's own line for the garden kind list, phrased
     like spKindEffectText: the value shown is the passive term
     ALONE (the main line above it already carries the sum). */
  function spKindPassiveEffectText(key){
    var t = spKindPassiveTerm(key);
    switch(key){
      case 'tsuru.tap': return 'タップ系の対数 +' + t.toFixed(3);
      case 'tsuru.auto': return 'オートクリックの速さと庭タイマーの割引 ×' + (1 + t).toFixed(3) + ' 分';
      case 'tsuru.link': return 'タップ連動 +' + (t * 100).toFixed(2) + '%';
      case 'tsuru.pow': return 'タップ系の対数 +' + t.toFixed(3) + '（パッシブの力成長効率 Lv' + Math.floor(spKindPassivePt(key) / SPK.POW_PT_PER_LV) + '）';
      case 'spirit.pow': return '自動生産の対数 +' + t.toFixed(3) + '（パッシブの力成長効率 Lv' + Math.floor(spKindPassivePt(key) / SPK.POW_PT_PER_LV) + '）';
      case 'spirit.vine': return '巡る蔦の成長へ、つるの力成長効率の蓄積の ' + (SPK.PASSIVE_DEPTH * spKindDeriveShareAt(spKindPassivePt(key)) * 100).toFixed(1) + '% を派生（対数 +' + t.toFixed(3) + '）';
      case 'spirit.bloom': return '開花の供給へ、つるの力成長効率の蓄積の ' + (SPK.PASSIVE_DEPTH * spKindDeriveShareAt(spKindPassivePt(key)) * 100).toFixed(1) + '% を派生（対数 +' + t.toFixed(3) + '）';
      case 'spirit.rush': return '精霊活性の倍率 ×' + (1 + t).toFixed(3) + ' 分';
      case 'flower.bloom': return '開花の供給側の対数 +' + t.toFixed(3);
      case 'flower.poll': return '受粉した花の効果量の係数 +' + t.toFixed(3);
      case 'flower.humus': return '腐葉土の変換効率の対数 +' + t.toFixed(3);
      case 'flower.bonus': return '花のご褒美の対数 +' + t.toFixed(3);
      case 'bee.poll': return '受粉の作業速度 ×' + (1 + t).toFixed(3) + ' 分';
      case 'bee.gather': return '採蜜量 ×' + (1 + t).toFixed(3) + ' 分';
      case 'bee.bless': return '蜜の加護の倍率 ×' + (1 + t).toFixed(3) + ' 分';
      case 'bee.grow': return '蜂の増殖速度 ×' + (1 + t).toFixed(3) + ' 分';
      case 'soil.growth': return '土壌の成長速度 ×' + (1 + t).toFixed(3) + ' 分';
      case 'soil.decomp': return '落ち葉の分解の促し +' + t.toFixed(3);
      case 'soil.litter': return '落ち葉の集い +' + t.toFixed(3);
      case 'soil.corr': return '腐葉土補正の伸び：蓄積の入力側 ×' + pow10Sat(t).toFixed(3) + ' 分（パッシブの力成長効率 Lv' + Math.floor(spKindPassivePt(key) / SPK.POW_PT_PER_LV) + '）';
      case 'bird.breed': return '増殖の間隔 ÷' + (1 + t).toFixed(3) + ' 分';
      case 'bird.craft': return '特化作成の効率の枠 +' + t.toFixed(3);
      case 'bird.speed': return '特化作成の時間 ÷' + (1 + t).toFixed(3) + ' 分';
      case 'bird.improve': return '品種改良の効率の枠 +' + t.toFixed(3);
      case 'tsuta.self': return '自前蓄積の速度 ×' + (1 + t).toFixed(3) + ' 分';
      case 'tsuta.quest': return 'クエスト達成速度の枠 +' + t.toFixed(3);
      case 'tsuta.reward': return 'クエスト獲得報酬量の蓄積 +' + t.toFixed(3);
      case 'tsuta.growth': return '巡る蔦の成長速度 ×' + (1 + t).toFixed(3) + ' 分';
      case 'dig.survey': return '調査速度 ×' + (1 + t).toFixed(3) + ' 分';
      case 'dig.disc': return '要求調査ポイント ÷' + (1 + t).toFixed(3) + ' 分';
      case 'dig.dism': return '分解ポイント ×' + (1 + t).toFixed(3) + ' 分';
      case 'dig.reroll': return 'ロック費用の跳ね上がり軽減率 +' + (t * 100).toFixed(2) + '%';
    }
    return '';
  }
  /* ---- achievement / blessing derived values ------------------
     The 改良 achievements rotate three reward axes (each axis
     tops out at +15%): 改良効率 multiplies the improvement pt
     gained from direct improvement AND crafting, 作成効率
     multiplies only the crafting conversion, and 増殖 shortens
     the breed interval as its own frame. The bird ladder and
     the bird-band blessings drive the flock of working birds,
     the breed stages and the distant-grove return count:
       運んだ種 20個  -> birds +1 / 40個 -> breed yield 2
       80個 -> birds +1, breed interval stage 1 (4 min)
       150個 -> birds +1, grove return 3 / 300個 -> return 4
       速翼の恵み (e186) -> interval stage 2 (3 min) /
       豊穣の翼 (e193) -> yield 3
       群れを呼ぶ声 (tree bd_flock1) -> birds +1 /
       群れを呼ぶ声・弐 (tree bd_flock2) -> birds +1 /
       群れを呼ぶ声・参 (tree bd_flock3) -> birds +1 (alpha.195)
       (alpha.134: the two 群れを呼ぶ声 were bird-band blessings
       until alpha.133; they are root-tree nodes now)              */
  function bpAchOn(id){ return !!(state.ach && state.ach[id]); }
  function improveEffMult(){
    var n = 0;
    ['improve_t100','improve_t3000','improve_t100000'].forEach(function(id){ if(bpAchOn(id)) n++; });
    /* vine2 (beta.16): the bird family's thin-and-wide improve
       channel adds into this same additive efficiency frame.
       alpha.147: the 鳥 basic seed's improve share multiplies
       the frame as its own factor (seedChanMult's split — see
       20-fruit-seeds) */
    return (1 + 0.05 * n + vine2Chan('bird', 'improve') + spKindImproveAdd()) * seedChanMult('bird', 'improve');
  }
  function craftEffMult(){
    var n = 0;
    ['improve_t1000','improve_t30000','improve_t1000000'].forEach(function(id){ if(bpAchOn(id)) n++; });
    /* vine2 (beta.16): the bird family's thin-and-wide craft
       channel adds into this same additive efficiency frame.
       alpha.147: the 鳥 basic seed's craft share multiplies
       the frame as its own factor, beside the additive part.
       alpha.148: the bird.craft KIND's term adds into the same
       additive dial (the incrementing side shares dials) */
    return (1 + 0.05 * n + vine2Chan('bird', 'craft') + spKindCraftAdd()) * seedChanMult('bird', 'craft');
  }
  function breedAchIntervalMult(){
    var n = 0;
    ['improve_t300','improve_t10000','improve_t300000'].forEach(function(id){ if(bpAchOn(id)) n++; });
    return Math.pow(0.95, n);
  }
  function breedStageSeconds(){
    if(state.once && state.once.breedswift) return 180;
    if(bpAchOn('bird_t80')) return 240;
    return BPHASE.BREED_SECONDS;
  }
  function breedYieldCount(){
    if(state.once && state.once.breedplenty) return 3;
    if(bpAchOn('bird_t40')) return 2;
    return 1;
  }
  function groveReturnCount(){
    if(bpAchOn('bird_t300')) return 4;
    if(bpAchOn('bird_t150')) return 3;
    return BIRD_GROVE_SEED_RETURN;
  }
  /* The working flock: birds that can hold a job. 2 at unlock,
     +3 from the carried-seed ladder, +1 per 群れを呼ぶ声 tree
     node (bd_flock1 / bd_flock2 / bd_flock3 — root-tree nodes
     since alpha.134; they were per-run blessings before, and
     migrateFlockV1 grants the nodes to saves that had bought
     them, so the count never drops in the move) — 8 at most.
     alpha.195 releases the slot that stayed reserved until
     now （あけ決定 2026-12-10：最大8羽）. */
  function birdIndividualCount(){
    if(!birdUnlocked()) return 0;
    var n = BPHASE.BASE_BIRDS;
    if(bpAchOn('bird_t20')) n++;
    if(bpAchOn('bird_t80')) n++;
    if(bpAchOn('bird_t150')) n++;
    if(state.tree && state.tree.bd_flock1) n++;
    if(state.tree && state.tree.bd_flock2) n++;
    if(state.tree && state.tree.bd_flock3) n++;
    return n;
  }
  function syncBirdJobs(){
    var p = bphase();
    var n = birdIndividualCount();
    while(p.jobs.length < n) p.jobs.push({ job:'idle', type:'all', start:0, stopAfter:false, sp:false, park:null });
  }
  /* The breed interval, fully effective: stage base (5 -> 4 ->
     3 min), the target type's variety link (-10% per full 10
     levels of its BL, multiplicative), the 改良 achievements'
     増殖 frame, and the bird specialized passive's 速い翼
     divisor — every frame separate, the 2-minute floor last. */
  function breedIntervalSec(typeId){
    var sec = breedStageSeconds();
    var bl = varietyLevel(typeId);
    if(bl >= 10) sec *= Math.pow(0.9, Math.floor(bl / 10));
    sec *= breedAchIntervalMult();
    sec /= spKindBreedDiv();
    /* vine2 (beta.16): the bird family's thin-and-wide breed
       channel shortens the interval as its own divisor frame,
       beside the frames above — the 2-minute floor still last.
       alpha.147: the 鳥 basic seed's breed share joins as one
       more divisor frame of the same shape */
    sec /= vine2ChanMult('bird', 'breed');
    sec /= seedChanMult('bird', 'breed');
    sec = Math.max(BPHASE.BREED_MIN_SECONDS, sec);
    /* alpha.160: 鳥の追い風 (the reworked vine event) divides
       the interval while it lives. It sits AFTER the floor on
       purpose: the floor fences the permanent divisor stack,
       not a 120-second event — read live at every settle like
       the frames above, so a job mid-flight speeds up and
       the progress it banked while boosted is never handed
       back when the boost ends. */
    if(typeof evtSpeedMult === 'function') sec /= evtSpeedMult('bird');
    return sec;
  }
  function breedIntervalMs(j){ return breedIntervalSec(j.type) * 1000; }
  function birdJobDurationMs(j){
    if(j.job === 'breed') return breedIntervalSec(j.type) * 1000;
    /* alpha.148: the craft duration reads the bird.speed
       kind's divisor — the one place the 6h base moves, and
       only within the seed system's grain （横並び） */
    var dur = BPHASE.CRAFT_SECONDS * 1000 / spKindCraftSpeedDiv();
    /* alpha.160: 鳥の追い風 shortens a running craft's
       remaining span the same live-read way (see above) */
    if(typeof evtSpeedMult === 'function') dur /= evtSpeedMult('bird');
    return dur;
  }
  function birdJobLabel(j){
    if(!j || j.job === 'idle') return '待機中';
    var d = seedDef(j.type);
    /* alpha.202: for 'all' there is no kind name to quote — the
       breed label falls back to the plain specialized seed name
       (the garden's pattern), and the craft label says the
       specialized seed itself comes out instead of promising a
       random kind that does not exist. */
    if(j.job === 'breed') return '増殖：' + (j.sp ? (spJobKindKey(j) ? spKindSeedName(spJobKindKey(j)) : spSeedName(j.type)) : d.name) + '（' + fmtTime(breedIntervalSec(j.type)) + 'ごとに ' + breedYieldCount() + ' 個）';
    if(j.type === 'all'){
      if(!(j.start > 0)) return '特化型の作成：' + d.name + '（完成で' + spSeedName(j.type) + 'が1個できる・材料待ち）';
      return '特化型の作成：' + d.name + '（完成で' + spSeedName(j.type) + 'が1個できる）' + (j.stopAfter ? '（次の1回で自動終了）' : '（自動で繰り返す）');
    }
    if(!(j.start > 0)) return '特化型の作成：' + d.name + '（種類は完成時にランダム・材料待ち）';
    return '特化型の作成：' + d.name + '（種類は完成時にランダム）' + (j.stopAfter ? '（次の1回で自動終了）' : '（自動で繰り返す）');
  }
  /* Start one craft cycle: THE single place craft material is
     ever consumed. Returns false (and consumes nothing, starts
     nothing) while the material is short — the job then WAITS,
     and bphaseWork retries the start on every tick, so work
     resumes the moment the stock recovers. Automation itself
     never switches off over a shortage. */
  function tryStartCraft(j, at){
    /* alpha.201: craft NEVER starts on dig material — the birds
       do not create dig kinds （あけ's ruling, 2026-12-11: dig
       specialized seeds enter only from dig finds; the birds'
       sole dig role is breeding what the player already holds).
       The modal already keeps dig out of the craft type picks;
       this guard is the belt-and-braces for restored or legacy
       job records, and it consumes nothing. */
    if(j.type === 'dig') return false;
    if(seedStockCount(j.type) < BPHASE.CRAFT_COST) return false;
    addSeedStock(j.type, -BPHASE.CRAFT_COST);
    j.start = at;
    return true;
  }
  /* alpha.212: the craft park POOL （作成の預かりプール）.
     alpha.211 parked an interrupted craft on its own lane;
     あけ's ruling (2026-12-11) remade it as ONE pool shared
     by the whole flock, keyed by craft material type. When a
     RUNNING craft (material paid, timer under way) is
     displaced by a switch to another work, the cycle is not
     thrown away: the seconds it had already run are banked
     into the pool under its material type — stacking onto
     any credit that type already holds, never a second
     entry. The banked seconds are paid-for work (progress
     only ever enters from a cycle whose material was
     consumed at its start), so the pool total per type IS
     that type's prepaid work credit.
     Starting a craft of a type checks the pool FIRST (see
     startCraftCycle): while the type holds credit, the cycle
     starts without paying material, its start backdated by
     the drawn credit — at most one cycle's duration is drawn
     at a time, and any surplus stays in the pool for the
     next cycle of that type, undiminished. Only a start with
     no credit behind it pays material (in tryStartCraft,
     still the single consumption point). A banked credit
     does not progress, online or offline: it is not running.
     Breed jobs are never banked — a five-minute cycle is
     cheap to lose （あけ決定 2026-12-11）. Legacy lane parks
     from alpha.211 saves fold into this pool at load — see
     sanitizeBPhase in 06-state. */
  function craftParkPool(){
    var p = bphase();
    if(!p.parkPool || typeof p.parkPool !== 'object') p.parkPool = {};
    return p.parkPool;
  }
  function parkPoolCredit(type){
    if(!seedTypeKnown(type) || type === 'dig') return 0;
    var v = Number(craftParkPool()[type]);
    return (isFinite(v) && v > 0) ? v : 0;
  }
  /* The types currently holding credit, in seed-definition
     order — the pool list's display order everywhere. */
  function parkPoolTypes(){
    return SEED_TYPES.filter(function(def){ return parkPoolCredit(def.id) > 0; }).map(function(def){ return def.id; });
  }
  function parkPoolAdd(type, sec){
    if(!seedTypeKnown(type) || type === 'dig' || !(sec > 0)) return;
    var pool = craftParkPool();
    var cap = (typeof PARK_POOL_CAP_SEC === 'number') ? PARK_POOL_CAP_SEC : 21600 * 512;
    pool[type] = Math.min(parkPoolCredit(type) + sec, cap);
  }
  function parkPoolDraw(type, sec){
    var pool = craftParkPool();
    var left = parkPoolCredit(type) - sec;
    if(left > 0) pool[type] = left; else delete pool[type];
  }
  /* Discarding a pool entry is final: the banked progress
     goes, and the material those cycles were paid with does
     NOT come back (it was consumed when they started). */
  function parkPoolDiscard(type){
    delete craftParkPool()[type];
  }
  /* Bank a lane's running craft into the pool. Returns true
     when progress was banked. Only a cycle that actually
     started (material consumed) can be banked; a craft
     waiting on material has paid nothing and banked nothing,
     so there is nothing to keep. The banked span is clamped
     to the cycle's current duration — a single cycle can
     never deposit more work than one cycle holds. */
  function bankCraftProgress(j){
    if(!j || j.job !== 'craft' || !(j.start > 0)) return false;
    var durSec = birdJobDurationMs(j) / 1000;
    var el = (Date.now() - j.start) / 1000;
    if(!(el > 0)) el = 0;
    if(el > durSec) el = durSec;
    if(el > 0) parkPoolAdd(j.type, el);
    return el > 0;
  }
  /* Start one craft cycle, pool first: while the type holds
     banked credit, the cycle is prepaid — no material is
     consumed, and the start is backdated by the drawn credit
     (at most one duration's worth; the surplus stays banked
     for the next cycle). With no credit, the cycle pays its
     material in tryStartCraft as always, and waits there if
     the stock is short. Returns false only when the cycle
     could not start at all (short stock, no credit). */
  function startCraftCycle(j, at){
    if(j.type === 'dig') return false;
    var credit = parkPoolCredit(j.type);
    if(credit > 0){
      var durSec = birdJobDurationMs(j) / 1000;
      var draw = Math.min(credit, durSec);
      parkPoolDraw(j.type, draw);
      j.start = at - Math.round(draw * 1000);
      return true;
    }
    return tryStartCraft(j, at);
  }
  /* The seconds the NEXT cycle of a type still has to run
     live, read against the CURRENT duration (the divisors
     are live, as always): duration minus banked credit,
     floored at zero — credit covering a whole cycle means
     the next start completes at once on the next settle. */
  function poolRemainingSec(type){
    var dur = birdJobDurationMs({ job:'craft', type: type }) / 1000;
    var rem = dur - parkPoolCredit(type);
    return rem > 0 ? rem : 0;
  }
  function parkPoolLabel(type){
    var rem = poolRemainingSec(type);
    return seedDef(type).name + 'の特化型の作成（進み ' + fmtTime(parkPoolCredit(type)) + (rem > 0 ? '・あと約 ' + fmtTime(rem) : '・進みだけで次の1回が終わる') + '）';
  }
  /* Settle every working bird's job against the wall clock.
     Timestamp-based like the distant groves, so time away from
     the page settles on the next tick. Jobs DO progress
     offline, tied to the existing offline cap (offlineCapSec):
     EVERY settle first clamps each job's start so at most one
     cap's worth of time counts. For a job that settles every
     tick the clamp never bites — its start is always within
     one cycle of now (5 minutes breeding, 6h crafting, both
     under the 8h minimum cap) — but a job that sat DORMANT
     past the cap would otherwise settle its whole frozen span
     at once: the flock shrinks when the layer locks (the birds
     themselves are permanent tree nodes since alpha.134, but
     the layer still closes until it is re-opened) or the flock
     otherwise contracts, and when the
     birds come back in the same session, with no reload in
     between, the frozen start was never re-clamped. Running
     the clamp on every settle closes that resume path with
     the same yardstick as the load-time settle (the boot-only
     clamp this replaces covered just the reload path).
     Breeding loops arithmetically; crafting loops per
     completion (bounded — 6h cycles cannot pile up far),
     honouring 次で自動終了 and waiting out material shortages
     instead of stopping. */
  function bphaseWork(now){
    if(!birdUnlocked() || !state.bphase) return;
    syncBirdJobs();
    var p = state.bphase, n = birdIndividualCount();
    var capMs = offlineCapSec() * 1000;
    for(var ci = 0; ci < p.jobs.length; ci++){
      var cj = p.jobs[ci];
      if(cj && cj.start > 0 && now - cj.start > capMs) cj.start = now - capMs;
    }
    for(var i = 0; i < n && i < p.jobs.length; i++){
      var j = p.jobs[i];
      if(!j || j.job === 'idle') continue;
      if(j.job === 'breed'){
        if(!(j.start > 0)){ j.start = now; continue; }
        var iv = breedIntervalMs(j);
        var cycles = Math.floor((now - j.start) / iv);
        if(cycles > 0){
          var seeds = cycles * breedYieldCount();
          /* alpha.202: an sp breed aimed at 'all' has no kind to
             land on (spJobKindKey is null) — its yield goes to
             the per-type specialized stock, the same fallback
             the harvest and ascension returns use. Before this,
             the yield silently vanished into addSpKindStock's
             null guard. */
          if(j.sp){ var bk = spJobKindKey(j); if(bk) addSpKindStock(bk, seeds); else addSpStock(j.type, seeds); }
          else addSeedStock(j.type, seeds);
          /* micro-increment: +0.02pt of improvement progress
             per seed produced. Not a consumption, so it never
             counts toward the 改良 achievements' lifetime pt. */
          addVProgress(j.type, seeds * BPHASE.BREED_MICRO_PT, false);
          j.start += cycles * iv;
          lastBreedSig = null;
        }
      }else if(j.job === 'craft'){
        if(!(j.start > 0)){ startCraftCycle(j, now); continue; }
        var dur = birdJobDurationMs(j);
        var guard = 0;
        while(now - j.start >= dur && guard < 512){
          guard++;
          /* alpha.202: 'all' has no kinds, so the yield draw is
             null — a completed 'all' craft yields the specialized
             全増加 seed itself (spStock), the shape from before
             the kind system. (The dig draw is null too, but a dig
             craft can never be running — tryStartCraft refuses
             dig material — and addSpStock ignores non-'all' ids,
             so that path stays a no-op.) */
          var yk = craftYieldKindKey(j.type);
          if(yk) addSpKindStock(yk, 1); else addSpStock(j.type, 1);
          addVProgress(j.type, BPHASE.CRAFT_VPROGRESS * craftEffMult() * improveEffMult(), true);
          var nextStart = j.start + dur;
          if(j.stopAfter){ j.job = 'idle'; j.start = 0; j.stopAfter = false; lastBirdListSig = null; break; }
          j.start = 0;
          if(!startCraftCycle(j, nextStart)){ lastBirdListSig = null; break; }
        }
        if(guard >= 512 && j.start > 0 && now - j.start >= dur) j.start = now;
      }
    }
  }
  /* Assign (or clear) one bird's job. One bird, one job: setting
     a job replaces the old one outright. Crafting starts its
     first cycle immediately when the material is on hand
     (consumed once, in tryStartCraft) and otherwise simply
     waits — being short of material is never an error. */
  function setBirdJob(idx, kind, quiet){
    var p = bphase();
    syncBirdJobs();
    var j = p.jobs[idx];
    if(!j) return;
    /* alpha.212: leaving a running craft for another work
       banks the cycle into the shared pool instead of
       discarding it (the apply path pre-banks before its
       joint type write and zeroes the start, so this only
       fires for a displacement that did not pass through
       there). */
    if(kind !== 'craft') bankCraftProgress(j);
    p.jobsTouchedAt = Date.now(); /* deliberate change: the job backup's guards read this */
    j.job = kind;
    j.start = 0;
    if(kind === 'idle') j.stopAfter = false;
    if(kind === 'breed') j.start = Date.now();
    if(kind === 'craft') startCraftCycle(j, Date.now());
    lastBirdListSig = null;
    if(!quiet){ renderBirdModal(); saveGame(true); }
  }
  function setBirdJobType(idx, typeId, quiet){
    var p = bphase();
    syncBirdJobs();
    var j = p.jobs[idx];
    if(!j || !seedTypeKnown(typeId)) return;
    p.jobsTouchedAt = Date.now();
    j.type = typeId;
    if(j.job === 'breed') j.start = Date.now(); /* a new target restarts the cycle */
    if(j.job === 'craft'){ j.start = 0; startCraftCycle(j, Date.now()); }
    lastBirdListSig = null;
    if(!quiet){ renderBirdModal(); saveGame(true); }
  }
  function setBirdJobTargetSp(idx, on, quiet){
    var p = bphase();
    syncBirdJobs();
    var j = p.jobs[idx];
    if(!j) return;
    p.jobsTouchedAt = Date.now();
    j.sp = !!on;
    if(j.job === 'breed' && j.start > 0) j.start = Date.now(); /* target switch restarts the cycle */
    lastBirdListSig = null;
    if(!quiet){ renderBirdModal(); saveGame(true); }
  }
  /* alpha.148: choose WHICH kind a specialized target is. The
     kind rides on the job as j.spk (resolved through
     spJobKindKey everywhere it is read); a breed job restarts
     its cycle on the switch, like a target switch. */
  function setBirdJobKind(idx, key, quiet){
    var p = bphase();
    syncBirdJobs();
    var j = p.jobs[idx];
    if(!j) return;
    var kd = SP_KIND_BY_ID[key];
    if(!kd || kd.type !== j.type) return;
    p.jobsTouchedAt = Date.now();
    j.spk = key;
    if(j.job === 'breed' && j.start > 0) j.start = Date.now();
    lastBirdListSig = null;
    if(!quiet){ renderBirdModal(); saveGame(true); }
  }
  function setBirdStopAfter(idx, on, quiet){
    var p = bphase();
    syncBirdJobs();
    var j = p.jobs[idx];
    if(!j) return;
    p.jobsTouchedAt = Date.now();
    j.stopAfter = !!on;
    lastBirdListSig = null;
    if(!quiet){ renderBirdModal(); saveGame(true); }
  }
  /* Split a mixed payment of c seeds across the base stock a
     and the specialized stock b: drain the larger stock first
     until the two stocks are level, then split what remains
     evenly, so the remainders end up equal (differing by at
     most one). Assumes a + b >= c. The odd seed of an evened
     split comes out of the base stock. */
  function mixPaySplit(a, b, c){
    var pa = 0, pb = 0, rest = c;
    if(a > b){ var t = Math.min(a - b, rest); pa += t; a -= t; rest -= t; }
    else if(b > a){ var t2 = Math.min(b - a, rest); pb += t2; b -= t2; rest -= t2; }
    if(rest > 0){ var fromBase = Math.ceil(rest / 2); pa += fromBase; pb += rest - fromBase; }
    return [pa, pb];
  }
  /* The improvement points the birds have banked in vprog (the
     breed job's micro-increments and the craft job's progress)
     discount a direct improvement: whole points on hand, capped
     at the cost, come off the seed price. The points themselves
     are progress already earned — they stay in vprog and are
     consumed as part of the level the improvement completes
     (addVProgress settles the pooled progress against the level
     curve), so the same points can never discount twice. With
     no whole points banked there is no discount, and the
     behaviour is exactly what it was before. */
  function breedPointDiscount(id, cost){
    var pts = Math.floor(Number(bphase().vprog[id]) || 0);
    return Math.max(0, Math.min(cost, pts));
  }
  /* alpha.199: the one price of a direct improvement, shared by
     the purchase and the card so the two can never drift apart.
     The seed price is quoted on the amplified scale （あけ
     2026-12-05: consumption is calculated with the amplification
     included, on the same scale as the gain): the shortfall the
     banked points do not cover is divided by the standing
     efficiency and rounded up to whole seeds, so the progress
     the paid seeds land overshoots the level by less than one
     seed's worth — the carry-over discount the next improvement
     sees is at most one seed. (alpha.130 amplified only the
     gain: the seeds were charged at face value, so the whole
     efficiency surplus — about 15pt a time at an efficiency of
     1.10 — stayed banked in vprog and kept discounting later
     improvements in stray single digits.) The banked points
     themselves still count at face value: they were amplified
     when they were earned. */
  function directImprovePrice(id){
    var cost = directImproveCost(id);
    var discount = breedPointDiscount(id, cost);
    var shortfall = cost - discount;
    var eff = improveEffMult();
    var seeds = shortfall <= 0 ? 0 : Math.ceil(shortfall / (eff > 0 ? eff : 1));
    return { cost: cost, discount: discount, seeds: seeds };
  }
  function breedPayName(){
    return state.settings.breedPay === 'sp' ? '特化型の種' : state.settings.breedPay === 'mix' ? '複合' : '通常の種';
  }
  /* Direct variety improvement: the player's own hands, not a
     bird's job — it works even while every bird is busy. The
     cost is the level curve itself, (10 + 6L) for L -> L+1,
     first discounted by the banked improvement points (above);
     the remaining shortfall is charged in seeds on the
     amplified scale (directImprovePrice), paid per
     settings.breedPay: base seeds only, specialized seeds
     only, or 複合 — split across both stocks by mixPaySplit.
     A single-stock mode never touches the other stock. The
     progress gained is the seed price actually paid, carrying
     the 改良効率 multiplier (alpha.130: the banked points are
     already progress and are not amplified a second time), and
     counts toward the lifetime improvement total at the amount
     that lands.
     Locked until the reach log hits 180. */
  /* One direct improvement, state only: prices through the one
     price source (directImprovePrice), pays from the standing
     breedPay stock(s), and lands the gain through addVProgress.
     Returns { payBase, paySp, discount } on success, or
     { fail: <the refusal wording a single tap would show> }
     when the standing stock cannot cover this step. The single
     tap and the bulk runs (alpha.219) both go through here, so
     a bulk run IS the repeated taps — same prices, same
     discount consumption, same settle order — and only the
     telling (say / toast / save) is gathered up by the caller. */
  function directImproveStep(id){
    var price = directImprovePrice(id);
    var discount = price.discount;
    var seedCost = price.seeds;
    var mode = state.settings.breedPay;
    var baseHave = seedStockCount(id), spHave = spStockCount(id);
    var payBase = 0, paySp = 0;
    if(mode === 'sp'){
      if(spHave < seedCost){
        return { fail: spSeedName(id) + 'が足りないわ（改良には ' + seedCost + ' 個いるの。今は ' + spHave + ' 個）' };
      }
      paySp = seedCost;
    }else if(mode === 'mix'){
      if(baseHave + spHave < seedCost){
        return { fail: seedDef(id).name + 'が足りないわ（改良には通常と特化型を合わせて ' + seedCost + ' 個いるの。今は合わせて ' + (baseHave + spHave) + ' 個）' };
      }
      var split = mixPaySplit(baseHave, spHave, seedCost);
      payBase = split[0]; paySp = split[1];
    }else{
      if(baseHave < seedCost){
        return { fail: seedDef(id).name + 'が足りないわ（改良には ' + seedCost + ' 個いるの。今は ' + baseHave + ' 個）' };
      }
      payBase = seedCost;
    }
    if(payBase > 0) addSeedStock(id, -payBase);
    /* alpha.148: specialized payment drains the type's KIND
       stocks (definition order); 'all' keeps its own stock */
    if(paySp > 0){ if(id === 'all') addSpStock('all', -paySp); else paySpKindStock(id, paySp); }
    /* alpha.130: consumption is calculated on the amplified
       scale, the same scale as the gain. The banked points are
       NOT reset and NOT amplified a second time — they are
       already progress inside vprog, and the seed price above
       was the cost with those points deducted; the gain is the
       amplified value of the seeds actually paid, landing on
       top of them. (Before, the reset plus a full-cost
       amplified gain let the efficiency surplus re-bank itself
       and discount the next improvement forever, unbacked: at
       an efficiency of 2 or more the seed price fell to zero
       outright. Now every point is amplified at most once —
       banked points count at face value, paid seeds at the
       efficiency rate — and the surplus that lands is backed
       by the seeds just paid.)
       alpha.199: the seed price itself now sits on that same
       amplified scale (directImprovePrice divides the shortfall
       by the efficiency), so the amplified gain of the paid
       seeds lands within one seed's worth past the level
       instead of leaving the whole surplus banked. */
    var gain = seedCost * improveEffMult();
    if(gain > 0){
      addVProgress(id, gain, true);
    }else{
      /* seedCost is 0 only when the banked points alone cover
         the whole level — addVProgress's settle keeps vprog
         below the cost in normal play, so this is reachable
         only from a hand-repaired or legacy save; settle the
         bank into the level it already pays for. */
      addVProgress(id, 0.000001, false);
    }
    lastBreedSig = null;
    lastGardenSig = null;
    return { payBase: payBase, paySp: paySp, discount: discount };
  }
  function directImprove(id){
    if(!birdUnlocked() || !seedTypeKnown(id) || !varietyUnlocked()) return;
    var r = directImproveStep(id);
    if(!r || r.fail){ if(r && r.fail) toast(r.fail, 'ntBirdOp', true); return; }
    say(seedDef(id).name + 'の品種改良が進んだわ。品種レベル ' + varietyLevel(id) + ' よ。');
    var parts = [];
    if(r.payBase > 0) parts.push('通常の種 ×' + r.payBase);
    if(r.paySp > 0) parts.push('特化型の種 ×' + r.paySp);
    if(r.discount > 0) parts.push('鳥の改良ポイント ×' + r.discount);
    toast(seedDef(id).short + 'の品種レベルが <b>' + varietyLevel(id) + '</b> に上がったわ（消費：' + (parts.length ? parts.join('・') : 'なし') + '）', 'ntBirdOp');
    saveGame(true);
  }
  /* The total split of c unit payments under the mix mode's
     walk (mixPaySplit at c = 1, applied step by step): the
     larger stock pays until the two stocks draw level, then
     the payments alternate base-first. Closed form of that
     walk, exact in integer arithmetic: the lead drains the
     difference, the rest splits with the odd seed on the base
     stock — the same landing as paying one seed at a time. */
  function mixPaySplitTotal(a, b, c){
    var pa = 0, pb = 0, rest = c, d = a - b;
    if(d > 0){ var t = Math.min(d, rest); pa += t; rest -= t; }
    else if(d < 0){ var t2 = Math.min(-d, rest); pb += t2; rest -= t2; }
    if(rest > 0){ var fromBase = Math.ceil(rest / 2); pa += fromBase; pb += rest - fromBase; }
    return [pa, pb];
  }
  /* alpha.228: the pinned regime, counted instead of stepped.
     When the standing efficiency covers the whole level cost
     (cost(L) <= eff), the point discount leaves a shortfall of
     at most one seed's worth — so EVERY step of the stretch
     costs exactly one seed and banks exactly eff progress, and
     the only unknown is how many steps the stretch runs. A
     step is pinned exactly while it STARTS at a level whose
     cost the efficiency still covers; with Phi = S(L) + vprog
     (S the level curve's arithmetic sum, vprogSettleSum), the
     pinned steps are those starting below S(Lbar + 1), where
     Lbar is the last covered level, and their count is one
     division, nudged exact against S itself. The stretch also
     ends at the stock (one seed a step, in whichever stock
     the standing breedPay mode reads) and at the caller's own
     count. Returns 0 when the stretch does not apply: bank not
     settled below the cost (a sequential step settles it
     first), efficiency non-finite or below the standing cost,
     or nothing pinned ahead. */
  function pinnedImproveSteps(id, want){
    var p = bphase();
    var lv = varietyLevel(id);
    var v = Number(p.vprog[id]) || 0;
    if(!(v >= 0) || v >= varietyCostToNext(lv)) return 0;
    var eff = improveEffMult();
    if(!isFinite(eff) || eff < varietyCostToNext(lv)) return 0;
    /* The stretch banks m * eff in one landing, so the
       efficiency must be the same at every step it replaces.
       Its inputs are all still during a press — achievements
       are not checked, the vine channels and the improvement
       kind's pt pools do not move — EXCEPT seedMult('bird'),
       which reads the bird type's own variety level whenever
       bird seeds stand planted: improving 'bird' itself would
       reprice every step as its level climbs. That one case
       stays sequential (the sequential steps reprice as they
       go, which is exactly their semantics). */
    if(id === 'bird'){
      var nowB = Date.now();
      if(seedCountOf('bird', nowB) > 0 || spSeedCountOf('bird', nowB) > 0) return 0;
    }
    var lbar = Math.floor((eff - BPHASE.DIRECT_COST_BASE) / BPHASE.DIRECT_COST_PER_LEVEL);
    if(lv > lbar) return 0;
    var target = vprogSettleSum(0, lbar + 1);
    var phi = vprogSettleSum(0, lv) + v;
    var m = Math.ceil((target - phi) / eff);
    if(!(m > 0)) return 0;
    var mode = state.settings.breedPay;
    var stock = mode === 'sp' ? spStockCount(id) : mode === 'mix' ? seedStockCount(id) + spStockCount(id) : seedStockCount(id);
    if(m > stock) m = stock;
    else {
      var guard = 0;
      while(m > 0 && phi + (m - 1) * eff >= target && ++guard <= 8) m--;
      guard = 0;
      while(phi + m * eff < target && ++guard <= 8) m++;
    }
    if(m > want) m = want;
    if(!isFinite(m)) return 0;
    return m > 0 ? Math.floor(m) : 0;
  }
  /* Apply m pinned steps at once: m seeds out of the standing
     mode's stock(s) (the mix mode's total split is the unit
     walk's closed form above; the specialized drain keeps its
     definition-order walk over the kind stocks, which a total
     drain lands identically), and the m steps' progress —
     m * eff, counted — through addVProgress, whose own settle
     lands the pooled progress on the level curve. What the
     sequential steps would have summed per step for the
     telling (the point discount) has no closed form over a
     stretch; the caller phrases a calculated run without it. */
  function pinnedImproveApply(id, m){
    var mode = state.settings.breedPay;
    var payBase = 0, paySp = 0;
    if(mode === 'sp'){ paySp = m; }
    else if(mode === 'mix'){ var split = mixPaySplitTotal(seedStockCount(id), spStockCount(id), m); payBase = split[0]; paySp = split[1]; }
    else { payBase = m; }
    if(payBase > 0) addSeedStock(id, -payBase);
    if(paySp > 0){ if(id === 'all') addSpStock('all', -paySp); else paySpKindStock(id, paySp); }
    addVProgress(id, m * improveEffMult(), true);
    lastBreedSig = null;
    lastGardenSig = null;
    return { payBase: payBase, paySp: paySp };
  }
  /* alpha.219: the bulk run （あけ approved 2026-12-11) — ×10,
     or 最大 until the seeds run out. Every step is the single
     improvement itself (directImproveStep), so prices, the
     point discount's consumption and the addVProgress settle
     land exactly as the taps would have landed them; the run
     stops at the first step the stock cannot cover, and when
     not even one step runs, the refusal is the single tap's
     own wording.
     alpha.227: one press also stops at BULK_IMPROVE_STEP_LIMIT
     SEQUENTIAL steps. The alpha.219 note above claimed
     termination was structural — each step banks a level,
     costs grow — but on a save whose 改良効率 dwarfs the level
     cost, the seed price stays pinned at 1 (the shortfall
     never reaches one seed's worth of efficiency), so the
     stock drains one seed per step and a 最大 press on a
     3.4e11 stock would need ~3.4e11 steps: a hard freeze,
     measured on あけ's own save. The limit is a runaway guard,
     not a balance cap: any run the repeated taps would finish
     within the limit lands exactly as before, and a run it
     cuts short has simply paused — the telling says so, and
     the next press continues from the same state.
     alpha.228: a press that asks for more than the guard would
     ever deliver (only 最大 does) first counts its pinned
     stretch in closed form (pinnedImproveSteps above) and
     lands it at once; the remaining steps — the general regime,
     where the price feeds back through the banked points in a
     rotation no closed form resolves — stay sequential under
     the same guard. So every press alpha.227 completed still
     completes through the same steps, and a press it would
     have cut now finishes its pinned stretch by calculation
     and pauses only if the general-regime tail alone outruns
     the guard. A calculated run's telling omits the per-step
     point-discount total (it has no closed form over a
     stretch); the seed totals and the step count stay exact. */
  var BULK_IMPROVE_STEP_LIMIT = 10000;
  function directImproveBulk(id, n){
    if(!birdUnlocked() || !seedTypeKnown(id) || !varietyUnlocked()) return;
    var count = 0, payBase = 0, paySp = 0, discount = 0, failMsg = null;
    var seq = 0, calculated = false, seqCapped = false;
    while(count < n){
      if(n - count > BULK_IMPROVE_STEP_LIMIT){
        var m = pinnedImproveSteps(id, n - count);
        if(m > 0){
          var mp = pinnedImproveApply(id, m);
          count += m; payBase += mp.payBase; paySp += mp.paySp; calculated = true;
          continue;
        }
      }
      if(seq >= BULK_IMPROVE_STEP_LIMIT){ seqCapped = true; break; }
      var r = directImproveStep(id);
      if(!r || r.fail){ failMsg = r ? r.fail : null; break; }
      seq++; count++;
      payBase += r.payBase; paySp += r.paySp; discount += r.discount;
    }
    if(!count){ if(failMsg) toast(failMsg, 'ntBirdOp', true); return; }
    say(seedDef(id).name + 'の品種改良が進んだわ。品種レベル ' + varietyLevel(id) + ' よ。');
    var parts = [];
    if(payBase > 0) parts.push('通常の種 ×' + payBase);
    if(paySp > 0) parts.push('特化型の種 ×' + paySp);
    if(!calculated && discount > 0) parts.push('鳥の改良ポイント ×' + discount);
    var more = seqCapped && count < n && directImproveCanPay(id);
    toast(seedDef(id).short + 'の品種レベルが <b>' + varietyLevel(id) + '</b> に上がったわ（まとめて ' + count + ' 回分・消費：' + (parts.length ? parts.join('・') : 'なし') + '）' + (more ? ' まだ種が残っているわ。一度に進めるのはここまで——もう一度押せば、続きから進むわ。' : ''), 'ntBirdOp');
    saveGame(true);
  }
  /* Could one more single improvement be paid for right now?
     Mirrors directImproveStep's stock checks (without its
     refusal wording) — the bulk run consults it only to phrase
     its telling when the step limit, not the stock, is what
     stopped the run. */
  function directImproveCanPay(id){
    var seeds = directImprovePrice(id).seeds;
    var mode = state.settings.breedPay;
    if(mode === 'sp') return spStockCount(id) >= seeds;
    if(mode === 'mix') return seedStockCount(id) + spStockCount(id) >= seeds;
    return seedStockCount(id) >= seeds;
  }
  /* ---- the individual list: one row per bird ----------------
     Structure is rebuilt only when its signature changes (flock
     count, assignments); the bars and remaining times update in
     place on every render, so the 4x/second refresh never
     churns the rows under the player's finger. */
  var lastBirdListSig = null;
  var birdRowRefs = [];
  /* alpha.212: the shared park pool's pane section — one row
     per type holding credit, above the lane list. Rebuilt
     only when its signature (types + whole-second credit and
     remaining figures) changes. The resume button opens the
     suggested lane's modal with the pool entry loaded (the
     two-stage flow); the modal's own pool section can resume
     the same entry onto the lane actually open. */
  var lastParkPoolSig = null;
  function renderParkPool(){
    var box = $('birdParkPool');
    if(!box) return;
    var types = parkPoolTypes();
    var sig = types.map(function(t){ return t + ':' + Math.floor(parkPoolCredit(t)) + ':' + Math.floor(poolRemainingSec(t)); }).join(',');
    if(sig === lastParkPoolSig) return;
    lastParkPoolSig = sig;
    box.innerHTML = '';
    types.forEach(function(t){
      var row = document.createElement('div'); row.className = 'bpark';
      var txt = document.createElement('span'); txt.className = 'bpark-txt';
      txt.textContent = '作成の預かり：' + parkPoolLabel(t);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bpark-resume';
      btn.setAttribute('data-ptype', t);
      btn.textContent = '再開する';
      btn.setAttribute('aria-label', seedDef(t).name + 'の預かり中の作成を再開する');
      btn.addEventListener('click', function(){ openBirdModalParkPool(t); });
      row.appendChild(txt); row.appendChild(btn);
      box.appendChild(row);
    });
  }
  function renderBirdList(now, vis){
    var box = $('birdList');
    if(!box) return;
    bphase();
    syncBirdJobs();
    renderParkPool();
    var p = state.bphase, n = birdIndividualCount();
    var sig = n + '|' + p.jobs.slice(0, n).map(function(j){ return j.job + ':' + j.type + ':' + (j.sp ? 's' : '') + ':' + (j.stopAfter ? 1 : 0) + ':' + (j.job === 'craft' && !(j.start > 0) ? 'w' : ''); }).join(',');
    if(sig !== lastBirdListSig){
      lastBirdListSig = sig;
      box.innerHTML = '';
      birdRowRefs = [];
      for(var i = 0; i < n; i++){
        (function(idx){
          /* The row is a div with a button role, not a
             <button> (alpha.211's shape, kept: the markup
             stays free for nested controls). */
          var row = document.createElement('div');
          row.className = 'bird-row';
          row.setAttribute('role', 'button');
          row.setAttribute('tabindex', '0');
          row.setAttribute('aria-label', '鳥 ' + (idx + 1) + ' の設定を開く');
          var head = document.createElement('div'); head.className = 'bhead';
          var nm = document.createElement('span'); nm.className = 'bname'; nm.textContent = '鳥 ' + (idx + 1);
          var tm = document.createElement('span'); tm.className = 'btime';
          head.appendChild(nm); head.appendChild(tm);
          var jb = document.createElement('div'); jb.className = 'bjob';
          var bar = document.createElement('div'); bar.className = 'pbar'; bar.setAttribute('aria-hidden', 'true');
          var fill = document.createElement('div'); fill.style.background = '#7ec3e8';
          bar.appendChild(fill);
          row.appendChild(head); row.appendChild(jb); row.appendChild(bar);
          row.addEventListener('click', function(){ openBirdModal(idx); });
          row.addEventListener('keydown', function(ev){ if(ev.key === 'Enter' || ev.key === ' '){ ev.preventDefault(); openBirdModal(idx); } });
          box.appendChild(row);
          birdRowRefs.push({ job: jb, bar: fill, time: tm });
        })(i);
      }
    }
    if(!vis) return;
    for(var k = 0; k < birdRowRefs.length && k < n; k++){
      var jj = p.jobs[k], ref = birdRowRefs[k];
      if(!jj || !ref) continue;
      var label = birdJobLabel(jj);
      if(ref.job.textContent !== label) ref.job.textContent = label;
      if(jj.job === 'craft' && !(jj.start > 0)){
        ref.bar.style.width = '0%';
        if(ref.time.textContent !== '材料待ち') ref.time.textContent = '材料待ち';
      }else if(jj.job === 'idle' || !(jj.start > 0)){
        ref.bar.style.width = '0%';
        if(ref.time.textContent !== '') ref.time.textContent = '';
      }else{
        var dur = birdJobDurationMs(jj);
        var el = Math.max(0, now - jj.start);
        ref.bar.style.width = Math.min(100, el / dur * 100).toFixed(1) + '%';
        var t = 'あと ' + fmtTime(Math.max(0, (dur - el) / 1000));
        if(ref.time.textContent !== t) ref.time.textContent = t;
      }
    }
  }
  /* ---- variety improvement panel ---------------------------- */
  var lastBreedSig = null;
  var lastBreedBuiltAt = 0;
  /* alpha.116: which breed rows have their detail expanded.
     In-memory only (the seed accordion manners of the garden
     panel): rows reopen closed on a fresh boot, and the summary
     line always carries the type's current multiplier. Part of
     the render signature below; a toggle tap also invalidates
     lastBreedSig directly, like directImprove does. */
  var breedDetailOpen = {};
  function renderBreedList(vis){
    var box = $('breedList');
    if(!box) return;
    /* beta.73 (render standard rules 1+2, perf audit rank 4):
       the periodic caller (renderBird) passes the bird pane's
       visibility — while the pane is closed the list is culled
       entirely (the pay row lives in the same pane, so it is
       culled with it; the audit found this list rebuilding
       every tick even while another pane was on screen).
       Signature-driven rebuilds are capped at one per second:
       the sig's time term (spSeedCountOf) is evaluated on a
       one-second bucket (below), and drift alone never rebuilds
       faster than the cap. An explicit invalidation
       (lastBreedSig = null, set by directImprove and by the
       pay-row buttons) rebuilds at once, so a tap on 改良する
       never waits on the cap. Callers that pass no visibility
       (the pay-row buttons) act inside the open pane and
       render as before. */
    if(vis === false) return;
    bphase();
    /* alpha.167 (follow-up): the breed bar's stripes follow the
       bar vocabulary's second stage (see .bar-still in
       01-base.css) — stripes claim "this value is moving by
       tick", and a type's vprog moves by tick only while a bird
       is actively CRAFTING that type (craft completions feed it
       in bphaseWork; a craft job waiting on materials, start
       === 0, feeds nothing). The per-type verdict joins the
       signature below, so the stamp is re-taken at this list's
       own rebuild moments — when crafting starts or stops, the
       sig moves and the bar is re-stamped within the usual
       one-second cap, exactly the pane's decision points. */
    var craftByType = {};
    (state.bphase.jobs || []).forEach(function(j){
      if(j && j.job === 'craft' && j.start > 0) craftByType[j.type] = true;
    });
    var unlocked = varietyUnlocked();
    var payRow = $('breedPayRow');
    if(payRow){
      payRow.style.display = unlocked ? '' : 'none';
      var pbB = $('breedPayBase'), pbS = $('breedPaySp'), pbM = $('breedPayMix');
      if(pbB) pbB.classList.toggle('active', state.settings.breedPay !== 'sp' && state.settings.breedPay !== 'mix');
      if(pbS) pbS.classList.toggle('active', state.settings.breedPay === 'sp');
      if(pbM) pbM.classList.toggle('active', state.settings.breedPay === 'mix');
    }
    /* beta.28 (render standard, rule 2): the vprog term is
       bucketed to the DISPLAY unit — fmtPt shows 0.1pt — instead
       of the old 0.001pt grain, so the sig only moves when the
       displayed progress actually changes. */
    /* beta.73: the time term joins the same discipline — the
       specialized-plant count is evaluated at a one-second
       bucket (breedNow, also used for the rows built below),
       and the rebuild itself is capped at one per second. */
    var breedNow = Math.floor(Date.now() / 1000) * 1000;
    /* alpha.162 (follow-up): the notation setting joins the sig —
       the lock line below renders through fmt, so switching the
       notation is now a display change this list must rebuild for
       (before, the line was a notation-free 'e' form and the sig
       rightly ignored the setting). */
    var sig = (state.settings.notation || 'sci') + '|' + (state.settings.breedPay === 'sp' ? 'S' : state.settings.breedPay === 'mix' ? 'M' : 'B') + '|' + (unlocked ? 'U' : 'L' + Math.floor(maxRunLogOf(state.stats))) + '|' + SEED_TYPE_IDS.map(function(id){
      return varietyLevel(id) + ':' + Math.floor((Number(state.bphase.vprog[id]) || 0) * 10) + ':' + seedStockCount(id) + ':' + spStockCount(id) + ':' + spSeedCountOf(id, breedNow) + ':' + (seedTypeVisible(seedDef(id)) ? 1 : 0) + ':' + (craftByType[id] ? 'C' : '-');
    }).join(',') + '|D' + Object.keys(breedDetailOpen).filter(function(k){ return breedDetailOpen[k]; }).sort().join(',');
    if(sig === lastBreedSig && box.children.length) return;
    if(lastBreedSig !== null && Date.now() - lastBreedBuiltAt < 1000) return;
    lastBreedSig = sig;
    lastBreedBuiltAt = Date.now();
    box.innerHTML = '';
    if(!unlocked){
      var lock = document.createElement('div');
      lock.className = 'grove-line';
      /* alpha.162 (follow-up): the current reach prints through
         fmt like every other value, so it follows the player's
         notation setting (the old hand-built 'e' + expStr form
         ignored it — the same fix as coreForecastHTML's reach).
         The meaning is unchanged: 10^floor(maxRunLog), and
         maxRunLogOf floors at 0, so the lowest reading is tier 0. */
      lock.textContent = '品種改良はまだ眠っているわ。鳥たちの恵みを受けるか、到達対数（生涯最大の最終対数）が ' + BPHASE.VARIETY_UNLOCK_LOG + ' に届くと解放されるの（今は ' + fmt(bnFromLog10(Math.floor(maxRunLogOf(state.stats)))) + '）。鳥たちの仕事（増殖と特化型の作成）は、先に始めていて大丈夫よ。';
      box.appendChild(lock);
      return;
    }
    SEED_TYPES.forEach(function(def){
      if(!seedTypeVisible(def)) return;
      var lv = varietyLevel(def.id);
      var stock = seedStockCount(def.id);
      var spStock = spStockCount(def.id);
      var costNext = varietyCostToNext(lv);
      var prog = Math.min(1, (Number(state.bphase.vprog[def.id]) || 0) / costNext);
      var remain = Math.max(0, costNext - (Number(state.bphase.vprog[def.id]) || 0));
      var row = document.createElement('div');
      row.className = 'seed-row';
      var ic = document.createElement('span'); ic.className = 'sic'; ic.setAttribute('aria-hidden', 'true'); ic.innerHTML = def.svg;
      var body = document.createElement('div'); body.className = 'sbody';
      var nm = document.createElement('div'); nm.className = 'sname';
      nm.textContent = def.name + ' 品種Lv ' + lv;
      /* alpha.116: the summary line carries the type's current
         multiplier （今の倍率 — the seedMult the breakdown used
         to state inline); the breakdown itself moves into the
         tap-opened detail below. */
      var cnt = document.createElement('span'); cnt.className = 'scount'; cnt.textContent = '在庫 × ' + stock + (spStock > 0 ? '（特化 × ' + spStock + '）' : '') + '・今の倍率 ×' + seedMult(def.id).toFixed(2);
      nm.appendChild(cnt);
      var head = document.createElement('div'); head.className = 'shead';
      head.appendChild(nm);
      var rowOpen = !!breedDetailOpen[def.id];
      var tg = document.createElement('button');
      tg.type = 'button';
      tg.className = 'stoggle';
      tg.textContent = rowOpen ? '▾' : '▸';
      tg.setAttribute('aria-expanded', rowOpen ? 'true' : 'false');
      tg.setAttribute('aria-label', def.name + 'の詳細を開閉');
      tg.addEventListener('click', function(){
        if(breedDetailOpen[def.id]) delete breedDetailOpen[def.id]; else breedDetailOpen[def.id] = true;
        lastBreedSig = null;
        renderBreedList();
      });
      head.appendChild(tg);
      body.appendChild(head);
      /* seedCost also drives the 改良する button below, so it is
         computed whether or not the detail is open. alpha.199:
         the price comes from directImprovePrice — the same
         function the purchase itself charges by. */
      var price = directImprovePrice(def.id);
      var discount = price.discount;
      var seedCost = price.seeds;
      if(rowOpen){
        var ds = document.createElement('div'); ds.className = 'sdesc';
        var effTxt;
        /* alpha.191: the quoted 実効ボーナス is the full per-plant
           term seedMult applies — 果樹園倍率 G included (the
           breakdown names it whenever G > 1, so the parts still
           add up to the headline). */
        var Gb = orchardG();
        var gNote = Gb > 1 ? '・果樹園倍率 ×' + (Math.round(Gb * 100) / 100) : '';
        if(def.id === 'all'){
          effTxt = '実効ボーナス +' + (((plantMult() - 1) + varietyBonusAdd('all')) * Gb).toFixed(2) + '／株（株ブースト分 +' + (plantMult() - 1).toFixed(2) + ' ＋ 改良 +' + varietyBonusAdd('all').toFixed(2) + gNote + ' 込み）' +
            '・特化株は指数の源泉（Δe 植株分 +' + spDeltaEPlants().toFixed(4) + '）';
        }else{
          effTxt = '実効ボーナス +' + effPlantBonusOf(def.id).toFixed(2) + '／株（基本 +' + def.bonus.toFixed(2) + ' ＋ 改良 +' + varietyBonusAdd(def.id).toFixed(2) + '、株ブースト ×' + (Math.round(plantMult() * 100) / 100) + gNote + ' 込み）' +
            (spSeedCountOf(def.id, breedNow) > 0 ? '・特化株 ' + spSeedCountOf(def.id, breedNow) + ' 株（特化ボーナス +' + spEffBonusOf(def.id).toFixed(2) + '／株）' : '');
        }
        /* alpha.130: the three numbers a player needs to price
           an improvement, in one breath — progress still to go
           (remain), what one paid seed brings in (the standing
           改良効率 rate: a direct improvement lands seedCost x
           improveEffMult of progress, the same in every pay
           mode — only WHICH stock the seeds come out of
           changes), and how many seeds the improvement takes
           (seedCost, the mode's total). alpha.199: seedCost is
           quoted on the amplified scale, so seedCost x the rate
           lands just past the level instead of a whole
           efficiency surplus beyond it. */
        var perSeed = improveEffMult();
        var perSeedTxt = (perSeed % 1 === 0) ? String(perSeed) : perSeed.toFixed(2);
        ds.textContent = effTxt +
          '・次のレベルまで あと ' + fmtPt(remain) + 'pt' +
          '・種1個で ' + perSeedTxt + 'pt 入る' +
          '・直接改良は ' + seedCost + ' 個で即時（使う種：' + breedPayName() + (discount > 0 ? '・鳥の改良ポイント −' + discount : '') + '）';
        body.appendChild(ds);
      }
      /* alpha.167 (follow-up): still unless a bird is crafting
         this type (craftByType above) — the flow is the tick
         claim, and with no craft running the progress only
         moves on the player's own direct-improvement taps. */
      var bar = document.createElement('div'); bar.className = 'pbar' + (craftByType[def.id] ? '' : ' bar-still'); bar.setAttribute('aria-hidden', 'true');
      var fill = document.createElement('div'); fill.style.background = '#57b87e'; fill.style.width = (prog * 100).toFixed(1) + '%';
      bar.appendChild(fill);
      body.appendChild(bar);
      var cant = state.settings.breedPay === 'sp' ? spStock < seedCost : state.settings.breedPay === 'mix' ? (stock + spStock) < seedCost : stock < seedCost;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = '改良する';
      btn.disabled = cant;
      btn.setAttribute('aria-label', def.name + 'を直接改良する（' + breedPayName() + ' ' + seedCost + '個消費）');
      btn.addEventListener('click', function(){ directImprove(def.id); });
      /* alpha.219: the bulk runs ride the same enablement as
         the single tap — a run that can afford at least one
         step is offered, and the run itself stops when the
         stock does. */
      var btn10 = document.createElement('button');
      btn10.type = 'button';
      btn10.textContent = '×10';
      btn10.disabled = cant;
      btn10.setAttribute('aria-label', def.name + 'を直接改良する（10回分まとめて）');
      btn10.addEventListener('click', function(){ directImproveBulk(def.id, 10); });
      var btnMax = document.createElement('button');
      btnMax.type = 'button';
      btnMax.textContent = '最大';
      btnMax.disabled = cant;
      btnMax.setAttribute('aria-label', def.name + 'を直接改良する（種が尽きるまでまとめて）');
      btnMax.addEventListener('click', function(){ directImproveBulk(def.id, Infinity); });
      var btns = document.createElement('div');
      btns.className = 'sbtns';
      btns.appendChild(btn); btns.appendChild(btn10); btns.appendChild(btnMax);
      row.appendChild(ic); row.appendChild(body); row.appendChild(btns);
      box.appendChild(row);
    });
  }
  /* which stock direct improvement pays from (settings tab
     idiom: update state, redraw, save) */
  (function(){
    var setBreedPay = function(v){
      setSetting('breedPay', v);
      lastBreedSig = null;
      renderBreedList();
      saveGame(true);
    };
    var bb = $('breedPayBase'), bs = $('breedPaySp'), bm = $('breedPayMix');
    if(bb) bb.addEventListener('click', function(){ setBreedPay('base'); });
    if(bs) bs.addEventListener('click', function(){ setBreedPay('sp'); });
    if(bm) bm.addEventListener('click', function(){ setBreedPay('mix'); });
  })();
  /* ---- one bird's settings (row tap opens this modal) -------
     beta.27: edits inside the modal are STAGED in a draft and
     never touch the live job while the modal is open — an idle
     tap on a segment used to reset a running craft cycle on the
     spot, throwing away the 200 seeds its start had already
     consumed. The draft lives in memory only and is never
     written to the save. 決定 applies it in one go: the existing
     setters, in their usual order, for the fields that actually
     changed, then a single save, then a confirmation toast.
     キャンセル — and every other way the modal closes, backdrop
     tap included — discards the draft and leaves the running
     job exactly as it was (with a toast when there was anything
     to discard). Discarding is the default because it is the
     safe side: the running job is never harmed by closing. */
  var birdModalIdx = -1;
  var birdDraft = null; /* { idx, job, type, sp, spk, stopAfter, fromPark?, parkType? } */
  /* alpha.212: the pool type whose discard button is armed
     (first tap arms, second tap discards — the game's small
     destructive actions confirm in place, never with a native
     dialog). Reset whenever the modal's context changes. */
  var birdParkArmType = null;
  function birdDraftFrom(j, idx){
    return { idx: idx, job: j.job, type: j.type, sp: !!j.sp, spk: j.spk || null, stopAfter: !!j.stopAfter };
  }
  /* The fields in which the draft actually differs from the
     bird's live job, or null when they agree. sp only counts
     while the draft job is breed and stopAfter only while it
     is craft — those are the only states their segments exist
     in — so the pending-changes note and the apply step always
     agree about what would change. Compared against the live
     job at call time, so a job that finished or moved on while
     the modal was open is measured as it stands now. */
  function birdDraftChanges(){
    if(birdModalIdx < 0 || !birdDraft || birdDraft.idx !== birdModalIdx) return null;
    var j = bphase().jobs[birdModalIdx];
    if(!j) return null;
    var d = birdDraft, f = null;
    if(d.job !== j.job){ (f = f || {}).job = d.job; }
    if(d.type !== j.type){ (f = f || {}).type = d.type; }
    if(d.job === 'breed' && !!d.sp !== !!j.sp){ (f = f || {}).sp = !!d.sp; }
    /* alpha.148: the specialized KIND counts as a change
       wherever a specialized target exists — craft always,
       breed while sp is on — compared on resolved keys, so a
       stored heir and an explicit heir read as the same. */
    if(d.job === 'craft' || (d.job === 'breed' && d.sp)){
      if(spKindKeyOf(d.type, d.spk) !== spJobKindKey(j)){ (f = f || {}).spk = spKindKeyOf(d.type, d.spk); }
    }
    if(d.job === 'craft' && !!d.stopAfter !== !!j.stopAfter){ (f = f || {}).stopAfter = !!d.stopAfter; }
    return f;
  }
  function applyBirdDraft(){
    /* beta.45: the one validation gate, here at the apply
       entrance. A breed draft aimed at the specialized seeds of
       a type the player holds none of must not take: the modal's
       disabled segment only guards the moment of the pick, so a
       特化型 choice made on a stocked type could be carried
       across a type switch, and nothing downstream ever
       re-checked — the job then bred specialized seeds of a
       type never crafted, out of nothing. Only a combination
       this apply would newly establish is checked, measured
       against the live job exactly as birdDraftChanges measures
       it, so a job already running is never disturbed by an
       unrelated re-confirm. Holding the stock is enough; no
       deeper consistency is demanded of the state. */
    var fellBack = false;
    var draftKindKey = (birdDraft && birdDraft.job === 'breed' && birdDraft.sp) ? spKindKeyOf(birdDraft.type, birdDraft.spk) : null;
    if(birdDraft && birdDraft.job === 'breed' && birdDraft.sp){
      var liveJob = bphase().jobs[birdModalIdx];
      var comboNew = !liveJob || liveJob.job !== 'breed' || liveJob.type !== birdDraft.type || !liveJob.sp || spJobKindKey(liveJob) !== draftKindKey;
      /* alpha.148: the gate is per KIND now — the job breeds
         seeds of one kind, so the kind's own stock is what
         must be on hand. alpha.230: 'all' has no kind (its key
         resolves to null) — its specialized stock is the
         per-type pool, so the gate measures spStockCount and
         the toast names spSeedName for it, the same fallback
         the garden / harvest readers use. Until now the gate
         read the null kind's stock (always 0), so an 'all'
         specialized breed fell back even with stock on hand,
         and the toast named nothing. */
      if(comboNew && (draftKindKey ? spKindStockCount(draftKindKey) <= 0 : spStockCount(birdDraft.type) <= 0)){
        birdDraft.sp = false;
        fellBack = true;
      }
    }
    if(fellBack) toast((draftKindKey ? spKindSeedName(draftKindKey) : spSeedName(birdDraft.type)) + 'は持っていないから、基本型を増やす仕事にしたわ', 'ntBirdFallback');
    var idx = birdModalIdx;
    var j = bphase().jobs[idx];
    /* alpha.212: there is no separate resume apply any more.
       A draft loaded from the pool （再開する） confirms
       through this same generic path: the setters start the
       craft through startCraftCycle, which checks the pool
       first and draws the type's banked credit instead of
       charging material — so an unchanged confirmation IS
       the resume, on whichever lane the modal is open for.
       Changing the loaded type simply aims the apply at a
       different task: that type's own credit (if any) fronts
       its start, and the originally loaded entry stays in
       the pool untouched （あけ's pool ruling, 2026-12-11:
       discarding is an explicit per-entry act, never a side
       effect of an apply). */
    var f = birdDraftChanges();
    if(!f) return false;
    /* alpha.212: displacing a running craft banks its
       progress into the pool — on a switch to another work
       AND on a material switch within craft (the type setter
       below restarts the cycle either way, so the displaced
       cycle's paid progress is banked, not lost; this widens
       alpha.211, which banked only on a work switch). The
       bank must read the craft BEFORE the joint write below
       replaces j.type with the new target, so it happens
       here; zeroing the start marks the cycle as banked, and
       the job setter's own bank (which needs a live start)
       then leaves the pool alone. */
    if(j && j.job === 'craft' && j.start > 0 && ((('job' in f) && f.job !== 'craft') || ('type' in f))){
      if(bankCraftProgress(j)) j.start = 0;
    }
    if(j && ('job' in f) && ('type' in f)){
      /* Job and target change together: put the new target in
         place before the job setter runs, so a craft starting
         on this apply consumes its material exactly once, for
         the new type — never once for the old type (a cycle the
         type setter would then discard) and again for the new.
         The plain write is the type setter's own field change
         minus its restart, which the job setter's restart
         subsumes; jobsTouchedAt is set by the job setter. */
      j.type = f.type;
      delete f.type;
    }
    if('job' in f) setBirdJob(idx, f.job, true);
    if('type' in f) setBirdJobType(idx, f.type, true);
    if('sp' in f) setBirdJobTargetSp(idx, f.sp, true);
    if('spk' in f) setBirdJobKind(idx, f.spk, true);
    if('stopAfter' in f) setBirdStopAfter(idx, f.stopAfter, true);
    saveGame(true);
    return true;
  }
  /* alpha.212: load a pool entry into the modal draft — the
     first stage of the two-stage resume. Nothing is applied
     until the player presses 決定. The pool is shared, so
     the entry can be loaded onto ANY lane; the draft's
     stopAfter simply follows the lane's current setting
     (the pool stores progress only, no per-cycle settings). */
  function loadBirdParkDraft(idx, type){
    var p = bphase();
    syncBirdJobs();
    var j = p.jobs[idx];
    if(!j || parkPoolCredit(type) <= 0) return false;
    birdDraft = { idx: idx, job:'craft', type: type, sp: !!j.sp, spk: null, stopAfter: !!j.stopAfter, fromPark: true, parkType: type };
    birdParkArmType = null;
    renderBirdModal();
    return true;
  }
  /* Which lane the pane pool list's 再開する opens: the
     first lane not running a craft — idle before breeding —
     so a resume suggested from the pane never has to
     displace a running craft if a freer lane exists. When
     every lane is crafting, the first lane serves (applying
     there banks its cycle into the pool, as always). */
  function parkResumeLaneIdx(){
    var p = bphase();
    syncBirdJobs();
    var n = birdIndividualCount();
    var firstBreed = -1;
    for(var i = 0; i < n; i++){
      var j = p.jobs[i];
      if(!j) continue;
      if(j.job === 'idle') return i;
      if(j.job === 'breed' && firstBreed < 0) firstBreed = i;
    }
    return firstBreed >= 0 ? firstBreed : 0;
  }
  function openBirdModalParkPool(type){
    var idx = parkResumeLaneIdx();
    openBirdModal(idx);
    loadBirdParkDraft(idx, type);
  }
  /* Discarding a pool entry is final and per task (type):
     that type's banked progress goes, and the material the
     banked cycles were paid with does NOT come back (it was
     consumed when they started). Other types are untouched. */
  function discardBirdPark(type){
    if(parkPoolCredit(type) <= 0) return;
    parkPoolDiscard(type);
    birdParkArmType = null;
    lastBirdListSig = null;
    lastParkPoolSig = null;
    toast(seedDef(type).name + 'の預かっていた作成を破棄したわ（払った材料は戻らないの）', 'ntBirdOp');
    renderBirdModal();
    saveGame(true);
  }
  function openBirdModal(idx){
    /* Moving to another bird is a close like any other: staged
       edits for the previous bird are discarded, never carried
       across, with the same notice a cancel would give. */
    if(birdModalIdx >= 0 && birdModalIdx !== idx && birdDraftChanges()) toast('変更は破棄されたわ', 'ntBirdOp');
    birdModalIdx = idx;
    birdDraft = null;
    birdParkArmType = null;
    renderBirdModal();
    openModal('birdModal');
  }
  function closeBirdModal(){
    var discarded = !!birdDraftChanges();
    birdDraft = null;
    birdParkArmType = null;
    closeModal('birdModal');
    birdModalIdx = -1;
    if(discarded) toast('変更は破棄されたわ', 'ntBirdOp');
  }
  function decideBirdModal(){
    var applied = applyBirdDraft();
    birdDraft = null;
    birdParkArmType = null;
    closeModal('birdModal');
    birdModalIdx = -1;
    if(applied) toast('変更を適用したわ', 'ntBirdOp');
  }
  function renderBirdModal(){
    if(birdModalIdx < 0) return;
    var body = $('birdModalBody');
    if(!body) return;
    var p = bphase();
    syncBirdJobs();
    var j = p.jobs[birdModalIdx];
    if(!j){ closeBirdModal(); return; }
    if(!birdDraft || birdDraft.idx !== birdModalIdx) birdDraft = birdDraftFrom(j, birdModalIdx);
    var d = birdDraft;
    var title = $('birdModalTitle');
    if(title) title.textContent = '鳥 ' + (birdModalIdx + 1) + ' の設定';
    body.innerHTML = '';
    var st = document.createElement('p');
    st.className = 'note';
    st.style.marginBottom = '12px';
    st.textContent = '今の仕事：' + birdJobLabel(j) + (j.job !== 'idle' && j.start > 0 ? '（あと ' + fmtTime(Math.max(0, (birdJobDurationMs(j) - (Date.now() - j.start)) / 1000)) + '）' : '');
    body.appendChild(st);
    /* alpha.212: the pool's guidance. Whenever the draft
       aims at a craft whose type holds banked credit, the
       note says the start will draw on the pool instead of
       charging material — that is the resume, whether the
       settings were loaded by 再開する or picked by hand.
       A draft loaded from the pool and then aimed at a type
       WITHOUT credit gets the changed-settings note instead:
       a fresh, fully-priced start, with the loaded entry
       left in the pool. Both step aside for the generic
       pending-changes note otherwise. */
    var draftCredit = (d.job === 'craft') ? parkPoolCredit(d.type) : 0;
    if(draftCredit > 0){
      var pnote = document.createElement('p');
      pnote.className = 'note';
      pnote.id = 'birdParkNote';
      pnote.style.marginBottom = '12px';
      pnote.textContent = (d.fromPark && d.parkType === d.type ? '預かり中の作成を読み出しているわ。' : '') + '「決定」すると、材料を払い直さずに預かりから始めるの（' + parkPoolLabel(d.type) + '）。';
      body.appendChild(pnote);
    }else if(d.fromPark){
      var cnote = document.createElement('p');
      cnote.className = 'note';
      cnote.id = 'birdParkNote';
      cnote.style.marginBottom = '12px';
      cnote.textContent = '読み出した預かりとは別の作成ね。「決定」すると新規の作成として材料を払うわ（元の預かりはプールに残るの）。';
      body.appendChild(cnote);
    }else if(birdDraftChanges()){
      var pend = document.createElement('p');
      pend.className = 'note';
      pend.id = 'birdDraftNote';
      pend.style.marginBottom = '12px';
      pend.textContent = '変更はまだ反映されていません。「決定」で反映、「キャンセル」で破棄されます。';
      body.appendChild(pend);
    }
    /* alpha.212: the pool section — every type holding
       credit, with its own resume (loads the entry into THIS
       lane's draft) and discard (armed per type). Shown
       whenever the pool is non-empty, from any lane's modal:
       the pool belongs to the flock, not to a lane. */
    var poolTypes = parkPoolTypes();
    if(poolTypes.length){
      var psec = document.createElement('div'); psec.className = 'bird-modal-sec';
      var plb = document.createElement('div'); plb.className = 'bm-label'; plb.textContent = '作成の預かり（プール）';
      psec.appendChild(plb);
      var pexpl = document.createElement('p');
      pexpl.className = 'note';
      pexpl.style.marginBottom = '8px';
      pexpl.textContent = '中断した作成の進みは、材料の種類ごとにここへ貯まるわ。材料は払い済みだから、どの鳥からでも払い直しなしで再開できるの。';
      psec.appendChild(pexpl);
      poolTypes.forEach(function(t){
        var ptxt = document.createElement('p');
        ptxt.className = 'note';
        ptxt.style.marginBottom = '8px';
        ptxt.textContent = parkPoolLabel(t);
        var prow = document.createElement('div'); prow.className = 'subtabs'; prow.style.marginBottom = '8px';
        var resumeBtn = document.createElement('button');
        resumeBtn.type = 'button';
        resumeBtn.className = 'bird-park-resume';
        resumeBtn.setAttribute('data-ptype', t);
        resumeBtn.textContent = '再開する';
        resumeBtn.addEventListener('click', function(){ loadBirdParkDraft(birdModalIdx, t); });
        var dropBtn = document.createElement('button');
        dropBtn.type = 'button';
        dropBtn.className = 'bird-park-discard';
        dropBtn.setAttribute('data-ptype', t);
        var armed = birdParkArmType === t;
        dropBtn.textContent = armed ? '本当に破棄する？（材料は戻らない）' : '破棄する';
        if(armed) dropBtn.className += ' active';
        dropBtn.addEventListener('click', function(){
          if(birdParkArmType === t){ discardBirdPark(t); }
          else{ birdParkArmType = t; renderBirdModal(); }
        });
        prow.appendChild(resumeBtn); prow.appendChild(dropBtn);
        psec.appendChild(ptxt); psec.appendChild(prow);
      });
      body.appendChild(psec);
    }
    var mkSeg = function(label, options, current, onPick){
      var sec = document.createElement('div'); sec.className = 'bird-modal-sec';
      var lb = document.createElement('div'); lb.className = 'bm-label'; lb.textContent = label;
      var seg = document.createElement('div'); seg.className = 'subtabs'; seg.style.marginBottom = '0';
      options.forEach(function(op){
        var b = document.createElement('button');
        b.type = 'button';
        b.textContent = op.label;
        if(op.value === current) b.className = 'active';
        if(op.disabled) b.disabled = true;
        b.addEventListener('click', function(){ onPick(op.value); });
        seg.appendChild(b);
      });
      sec.appendChild(lb); sec.appendChild(seg);
      return sec;
    };
    body.appendChild(mkSeg('仕事（1羽につき1つだけ）', [
      { value:'idle', label:'待機' },
      { value:'breed', label:'増殖' },
      { value:'craft', label:'特化型の作成' }
    ], d.job, function(v){
      d.job = v;
      /* alpha.201: craft has no dig form — switching a dig
         breeding target over to craft falls back to 全増加
         material instead of stranding the job on a type the
         craft can never start. */
      if(v === 'craft' && d.type === 'dig'){ d.type = 'all'; d.spk = null; }
      renderBirdModal();
    }));
    if(d.job !== 'idle'){
      var typeOpts = [];
      /* alpha.201: for craft, 発掘 is not among the material
         picks — the birds never create dig kinds; dig appears
         only in the breed list, where it multiplies held stock. */
      SEED_TYPES.forEach(function(def){ if(!seedTypeVisible(def)) return; if(d.job === 'craft' && def.id === 'dig') return; typeOpts.push({ value: def.id, label: def.short }); });
      body.appendChild(mkSeg(d.job === 'breed' ? '増やす種の種類' : '材料にする基本型', typeOpts, d.type, function(v){ d.type = v; d.spk = SP_HEIR_KIND[v] || null; renderBirdModal(); }));
      if(d.job === 'breed'){
        body.appendChild(mkSeg('増やす対象', [
          { value:'base', label:'基本型' },
          { value:'sp', label:'特化型', disabled: spStockCount(d.type) <= 0 && !d.sp }
        ], d.sp ? 'sp' : 'base', function(v){
          d.sp = (v === 'sp');
          /* alpha.148: aiming at the specialized seeds means
             aiming at ONE kind — if the resolved kind holds
             nothing, aim at the first kind that does */
          if(d.sp && spKindStockCount(spKindKeyOf(d.type, d.spk)) <= 0){
            var stocked = spKindsOfType(d.type).filter(function(kd){ return spKindStockCount(kd.key) > 0; })[0];
            if(stocked) d.spk = stocked.key;
          }
          renderBirdModal();
        }));
      }
      /* alpha.148: the specialized KIND segment — which of the
         type's four kinds the job breeds (breed with a
         specialized target). 'all' has no kinds and never
         shows it. alpha.188: craft no longer shows it — the
         player chooses only the type there, and the kind a
         craft yields is drawn at completion (craftYieldKindKey). */
      if((d.job === 'breed' && d.sp) && spKindsOfType(d.type).length){
        var kindOpts = spKindsOfType(d.type).map(function(kd){ return { value: kd.key, label: kd.name }; });
        body.appendChild(mkSeg('増やす特化の種類', kindOpts, spKindKeyOf(d.type, d.spk), function(v){ d.spk = v; renderBirdModal(); }));
      }
      /* beta.45: the selected type's current stocks, inside the
         modal itself. The panel's variety list behind the modal
         shows per-type stocks, but nothing in here did — why the
         特化型 segment is disabled, or how close a craft sits to
         its material, was invisible while deciding. The modal
         rebuilds on every pick, so this line always reads the
         live counts for the type now selected. */
      var stockLine = document.createElement('p');
      stockLine.className = 'note';
      stockLine.style.marginBottom = '6px';
      stockLine.textContent = '選択中の種：' + seedDef(d.type).name + ' 基本型 ×' + fmt(seedStockCount(d.type)) + '・特化型 ×' + fmt(spStockCount(d.type))
        + ((d.job === 'breed' && d.sp) && spKindsOfType(d.type).length ? '（' + spKindDef(spKindKeyOf(d.type, d.spk)).name + ' ×' + fmt(spKindStockCount(spKindKeyOf(d.type, d.spk))) + '）' : '');
      body.appendChild(stockLine);
      var info = document.createElement('p');
      info.className = 'note';
      info.style.marginBottom = '12px';
      if(d.job === 'breed'){
        info.textContent = '増殖は ' + fmtTime(breedIntervalSec(d.type)) + ' に1回、' + breedYieldCount() + ' 個ずつ増える仕事よ（間隔は実績や恵み、品種レベルと特化の種類（増殖間隔）で縮むわ）。実るたび、その種の品種改良にも微かな進み（1個につき +' + BPHASE.BREED_MICRO_PT + 'pt）が入るの。特化型を対象にすると、' + (d.type === 'all' ? '特化型の全増加の種の在庫へ増えていくわ。' : 'その種類の特化型の在庫へ増えていくわ。');
      }else{
        info.textContent = '特化型の作成は ' + fmtTime(BPHASE.CRAFT_SECONDS / spKindCraftSpeedDiv()) + ' かかる土壌タイプの仕事——タップでは縮まらないわ（時間は「特化作成の速度」の種類で縮むの）。材料は ' + seedDef(d.type).name + ' ' + BPHASE.CRAFT_COST + ' 個／回で、消費は各回の開始時に1回だけ。作るたび、材料にした種類（ルーツ）の品種改良に ' + Math.round(BPHASE.CRAFT_VPROGRESS * craftEffMult() * improveEffMult()) + 'pt の進みが入るの。指示しておけば自動で繰り返すけれど、材料が足りない間は待機して、揃い次第その場で再開するわ。' + (d.type === 'all' ? '完成すると、特化型の全増加の種がそのまま1個できるの（全増加には種類がないから、抽選にはならないわ）。' : '完成する種類は選べなくて、在庫がなくて今どこにも植わっていない種類からランダムに決まるの（そういう種類が残っていなかったら、4種の中からランダムよ）。');
      }
      body.appendChild(info);
    }
    if(d.job === 'craft'){
      body.appendChild(mkSeg('自動運転の終わり方', [
        { value:'repeat', label:'材料がある限り繰り返す' },
        { value:'stop', label:'次で自動終了' }
      ], d.stopAfter ? 'stop' : 'repeat', function(v){ d.stopAfter = (v === 'stop'); renderBirdModal(); }));
    }
  }
  var birdModalEl = $('birdModal');
  if(birdModalEl){
    $('birdModalClose').addEventListener('click', closeBirdModal);
    var birdApplyBtn = $('birdModalApply');
    if(birdApplyBtn) birdApplyBtn.addEventListener('click', decideBirdModal);
    birdModalEl.addEventListener('click', function(ev){ if(ev.target === birdModalEl) closeBirdModal(); });
  }

