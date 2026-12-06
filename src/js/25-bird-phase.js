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
    CRAFT_SECONDS: 6 * 3600,       /* 特化型の作成： 6時間のタイムウォール（絶対に縮めない） */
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
    VARIETY_UNLOCK_LOG: 180,       /* 品種改良の解放：到達対数（生涯最大の最終対数）180 */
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
  /* Variety improvement unlocks at lifetime max run log 180. */
  function varietyUnlocked(){
    return maxRunLogOf(state.stats) >= BPHASE.VARIETY_UNLOCK_LOG;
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
    while(v >= varietyCostToNext(lv)){
      v -= varietyCostToNext(lv);
      lv++;
    }
    p.levels[id] = lv;
    p.vprog[id] = v;
  }
  /* ---- specialized seeds & passives ---------------------------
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
  function spStockCount(id){
    if(!state.bphase || !state.bphase.spStock) return 0;
    var v = Math.floor(Number(state.bphase.spStock[id]) || 0);
    return v > 0 ? v : 0;
  }
  function addSpStock(id, n){
    var p = bphase();
    if(!p.spStock || typeof p.spStock !== 'object') p.spStock = emptySeedStock();
    p.spStock[id] = spStockCount(id) + n;
  }
  /* The specialized passive pool: per-type lifetime pt, banked
     by specialized株 fruits and their hourly ticks, entirely
     separate from the base harvest passives. */
  function spPassivePt(id){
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
  /* ---- specialized passive factors (one frame per type) ----- */
  /* beta.54: the three EXPONENTIAL specialized passives are
     logs by definition, exactly like the base harvest
     passives, and are read through the same soft cap
     (softCapLogTail, 21-fruit-harvest.js): the raw forms
     overflowed the double range at sp pt 205,503 (tap) /
     308,255 (spirit) / 770,637 (bloom) and fed the same
     Infinity contamination. The Log forms are what the BN
     channels add (via bnMulLog); the Mult forms remain for
     the double-domain consumers (the bloom supply product)
     and the effect text, now built from the capped log, so
     below the knee (sp pt <= 100,000 tap / 150,000 spirit /
     375,000 bloom) every value is exactly as before. The
     banked sp pt and the coefficients are untouched. */
  function spTapLog(){ var pt = spPassivePt('tsuru'); return pt > 0 ? softCapLogTail(0.0015 * pt) : 0; }
  function spSpiritOfflineLog(){ var pt = spPassivePt('spirit'); return pt > 0 ? softCapLogTail(0.0010 * pt) : 0; }
  function spBloomLog(){ var pt = spPassivePt('flower'); return pt > 0 ? softCapLogTail(0.0004 * pt) : 0; }
  /* alpha.77: the Mult forms (display text and the bloomAt
     supply product) materialise through pow10Sat like every
     other log factor — finite-identical, saturating past the
     double ceiling instead of Infinity. */
  function spTapMult(){ var L = spTapLog(); return L > 0 ? pow10Sat(L) : 1; }
  function spSpiritOfflineMult(){ var L = spSpiritOfflineLog(); return L > 0 ? pow10Sat(L) : 1; }
  function spBloomMult(){ var L = spBloomLog(); return L > 0 ? pow10Sat(L) : 1; }
  function spBeeGatherMult(){ var pt = spPassivePt('bee'); return pt > 0 ? 1 + 1.0 * Math.log10(1 + pt / 100) : 1; }
  function spSoilMaturationDiv(){ var pt = spPassivePt('soil'); return pt > 0 ? 1 + 0.4 * Math.log10(1 + pt / 100) : 1; }
  function spBirdIntervalDiv(){ var pt = spPassivePt('bird'); return pt > 0 ? 1 + 0.15 * Math.log10(1 + pt / 50) : 1; }
  function spTsutaSpeedMult(){ var pt = spPassivePt('tsuta'); return pt > 0 ? 1 + 0.5 * Math.log10(1 + pt / 50) : 1; }
  /* The effective-value line for one type's specialized
     passive, shown beside the base passive in the garden panel
     and quoted when a specialized fruit is harvested. */
  function spPassiveEffectText(id){
    switch(id){
      case 'all': return '生産指数への加算 Δe +' + spDeltaEPassive().toFixed(4) + '（常時）';
      case 'tsuru': return 'タップ系（手タップ＋蜂のオートクリック）×' + spTapMult().toFixed(3);
      case 'spirit': return 'オフライン生産のみ ×' + spSpiritOfflineMult().toFixed(3);
      case 'flower': return '受粉の供給側（開花量のみ）×' + spBloomMult().toFixed(3);
      case 'bee': return '採蜜量 ×' + spBeeGatherMult().toFixed(3);
      case 'soil': return '果実の成熟時間 ÷' + spSoilMaturationDiv().toFixed(3);
      case 'bird': return '増殖の間隔 ÷' + spBirdIntervalDiv().toFixed(3) + '（作成の6時間には触れない）';
      case 'tsuta': return '自前蓄積（巡り／生涯の巡り）の速度 ×' + spTsutaSpeedMult().toFixed(3);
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
       群れを呼ぶ声・弐 (tree bd_flock2) -> birds +1
       (alpha.134: the two 群れを呼ぶ声 were bird-band blessings
       until alpha.133; they are root-tree nodes now)              */
  function bpAchOn(id){ return !!(state.ach && state.ach[id]); }
  function improveEffMult(){
    var n = 0;
    ['improve_t100','improve_t3000','improve_t100000'].forEach(function(id){ if(bpAchOn(id)) n++; });
    /* vine2 (beta.16): the bird family's thin-and-wide improve
       channel adds into this same additive efficiency frame */
    return 1 + 0.05 * n + vine2Chan('bird', 'improve');
  }
  function craftEffMult(){
    var n = 0;
    ['improve_t1000','improve_t30000','improve_t1000000'].forEach(function(id){ if(bpAchOn(id)) n++; });
    /* vine2 (beta.16): the bird family's thin-and-wide craft
       channel adds into this same additive efficiency frame
       (the craft DURATION itself is never shortened — only the
       improvement-pt conversion this multiplier drives) */
    return 1 + 0.05 * n + vine2Chan('bird', 'craft');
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
     node (bd_flock1 / bd_flock2 — root-tree nodes since
     alpha.134; they were per-run blessings before, and
     migrateFlockV1 grants the nodes to saves that had bought
     them, so the count never drops in the move) — 7 in
     practice (one future slot stays unreleased, so the
     structural ceiling is 8). */
  function birdIndividualCount(){
    if(!birdUnlocked()) return 0;
    var n = BPHASE.BASE_BIRDS;
    if(bpAchOn('bird_t20')) n++;
    if(bpAchOn('bird_t80')) n++;
    if(bpAchOn('bird_t150')) n++;
    if(state.tree && state.tree.bd_flock1) n++;
    if(state.tree && state.tree.bd_flock2) n++;
    return n;
  }
  function syncBirdJobs(){
    var p = bphase();
    var n = birdIndividualCount();
    while(p.jobs.length < n) p.jobs.push({ job:'idle', type:'all', start:0, stopAfter:false, sp:false });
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
    sec /= spBirdIntervalDiv();
    /* vine2 (beta.16): the bird family's thin-and-wide breed
       channel shortens the interval as its own divisor frame,
       beside the frames above — the 2-minute floor still last */
    sec /= vine2ChanMult('bird', 'breed');
    return Math.max(BPHASE.BREED_MIN_SECONDS, sec);
  }
  function breedIntervalMs(j){ return breedIntervalSec(j.type) * 1000; }
  function birdJobDurationMs(j){
    return (j.job === 'breed' ? breedIntervalSec(j.type) : BPHASE.CRAFT_SECONDS) * 1000;
  }
  function birdJobLabel(j){
    if(!j || j.job === 'idle') return '待機中';
    var d = seedDef(j.type);
    if(j.job === 'breed') return '増殖：' + (j.sp ? spSeedName(j.type) : d.name) + '（' + fmtTime(breedIntervalSec(j.type)) + 'ごとに ' + breedYieldCount() + ' 個）';
    if(!(j.start > 0)) return '特化型の作成：' + d.name + ' → ' + spSeedName(j.type) + '（材料待ち）';
    return '特化型の作成：' + d.name + ' → ' + spSeedName(j.type) + (j.stopAfter ? '（次の1回で自動終了）' : '（自動で繰り返す）');
  }
  /* Start one craft cycle: THE single place craft material is
     ever consumed. Returns false (and consumes nothing, starts
     nothing) while the material is short — the job then WAITS,
     and bphaseWork retries the start on every tick, so work
     resumes the moment the stock recovers. Automation itself
     never switches off over a shortage. */
  function tryStartCraft(j, at){
    if(seedStockCount(j.type) < BPHASE.CRAFT_COST) return false;
    addSeedStock(j.type, -BPHASE.CRAFT_COST);
    j.start = at;
    return true;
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
          if(j.sp) addSpStock(j.type, seeds);
          else addSeedStock(j.type, seeds);
          /* micro-increment: +0.02pt of improvement progress
             per seed produced. Not a consumption, so it never
             counts toward the 改良 achievements' lifetime pt. */
          addVProgress(j.type, seeds * BPHASE.BREED_MICRO_PT, false);
          j.start += cycles * iv;
          lastBreedSig = null;
        }
      }else if(j.job === 'craft'){
        if(!(j.start > 0)){ tryStartCraft(j, now); continue; }
        var dur = BPHASE.CRAFT_SECONDS * 1000;
        var guard = 0;
        while(now - j.start >= dur && guard < 512){
          guard++;
          addSpStock(j.type, 1);
          addVProgress(j.type, BPHASE.CRAFT_VPROGRESS * craftEffMult() * improveEffMult(), true);
          var nextStart = j.start + dur;
          if(j.stopAfter){ j.job = 'idle'; j.start = 0; j.stopAfter = false; lastBirdListSig = null; break; }
          j.start = 0;
          if(!tryStartCraft(j, nextStart)){ lastBirdListSig = null; break; }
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
    p.jobsTouchedAt = Date.now(); /* deliberate change: the job backup's guards read this */
    j.job = kind;
    j.start = 0;
    if(kind === 'idle') j.stopAfter = false;
    if(kind === 'breed') j.start = Date.now();
    if(kind === 'craft') tryStartCraft(j, Date.now());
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
    if(j.job === 'craft'){ j.start = 0; tryStartCraft(j, Date.now()); }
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
  function breedPayName(){
    return state.settings.breedPay === 'sp' ? '特化型の種' : state.settings.breedPay === 'mix' ? '複合' : '通常の種';
  }
  /* Direct variety improvement: the player's own hands, not a
     bird's job — it works even while every bird is busy. The
     cost is the level curve itself, (10 + 6L) for L -> L+1,
     first discounted by the banked improvement points (above);
     the remaining seed price is paid per settings.breedPay:
     base seeds only, specialized seeds only, or 複合 — split
     across both stocks by mixPaySplit. A single-stock mode
     never touches the other stock. The progress gained is the
     seed price actually paid, carrying the 改良効率 multiplier
     (alpha.130: the banked points are already progress and are
     not amplified a second time), and counts toward the
     lifetime improvement total at the amount that lands.
     Locked until the reach log hits 180. */
  function directImprove(id){
    if(!birdUnlocked() || !seedTypeKnown(id) || !varietyUnlocked()) return;
    var cost = directImproveCost(id);
    var discount = breedPointDiscount(id, cost);
    var seedCost = cost - discount;
    var mode = state.settings.breedPay;
    var baseHave = seedStockCount(id), spHave = spStockCount(id);
    var payBase = 0, paySp = 0;
    if(mode === 'sp'){
      if(spHave < seedCost){
        toast(spSeedName(id) + 'が足りないわ（改良には ' + seedCost + ' 個いるの。今は ' + spHave + ' 個）', 'ntBirdOp');
        return;
      }
      paySp = seedCost;
    }else if(mode === 'mix'){
      if(baseHave + spHave < seedCost){
        toast(seedDef(id).name + 'が足りないわ（改良には通常と特化型を合わせて ' + seedCost + ' 個いるの。今は合わせて ' + (baseHave + spHave) + ' 個）', 'ntBirdOp');
        return;
      }
      var split = mixPaySplit(baseHave, spHave, seedCost);
      payBase = split[0]; paySp = split[1];
    }else{
      if(baseHave < seedCost){
        toast(seedDef(id).name + 'が足りないわ（改良には ' + seedCost + ' 個いるの。今は ' + baseHave + ' 個）', 'ntBirdOp');
        return;
      }
      payBase = seedCost;
    }
    if(payBase > 0) addSeedStock(id, -payBase);
    if(paySp > 0) addSpStock(id, -paySp);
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
       by the seeds just paid.) */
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
    say(seedDef(id).name + 'の品種改良が進んだわ。品種レベル ' + varietyLevel(id) + ' よ。');
    var parts = [];
    if(payBase > 0) parts.push('通常の種 ×' + payBase);
    if(paySp > 0) parts.push('特化型の種 ×' + paySp);
    if(discount > 0) parts.push('鳥の改良ポイント ×' + discount);
    toast(seedDef(id).short + 'の品種レベルが <b>' + varietyLevel(id) + '</b> に上がったわ（消費：' + (parts.length ? parts.join('・') : 'なし') + '）', 'ntBirdOp');
    saveGame(true);
  }
  /* ---- the individual list: one row per bird ----------------
     Structure is rebuilt only when its signature changes (flock
     count, assignments); the bars and remaining times update in
     place on every render, so the 4x/second refresh never
     churns the rows under the player's finger. */
  var lastBirdListSig = null;
  var birdRowRefs = [];
  function renderBirdList(now, vis){
    var box = $('birdList');
    if(!box) return;
    bphase();
    syncBirdJobs();
    var p = state.bphase, n = birdIndividualCount();
    var sig = n + '|' + p.jobs.slice(0, n).map(function(j){ return j.job + ':' + j.type + ':' + (j.sp ? 's' : '') + ':' + (j.stopAfter ? 1 : 0) + ':' + (j.job === 'craft' && !(j.start > 0) ? 'w' : ''); }).join(',');
    if(sig !== lastBirdListSig){
      lastBirdListSig = sig;
      box.innerHTML = '';
      birdRowRefs = [];
      for(var i = 0; i < n; i++){
        (function(idx){
          var row = document.createElement('button');
          row.type = 'button';
          row.className = 'bird-row';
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
    var sig = (state.settings.breedPay === 'sp' ? 'S' : state.settings.breedPay === 'mix' ? 'M' : 'B') + '|' + (unlocked ? 'U' : 'L' + Math.floor(maxRunLogOf(state.stats))) + '|' + SEED_TYPE_IDS.map(function(id){
      return varietyLevel(id) + ':' + Math.floor((Number(state.bphase.vprog[id]) || 0) * 10) + ':' + seedStockCount(id) + ':' + spStockCount(id) + ':' + spSeedCountOf(id, breedNow) + ':' + (seedTypeVisible(seedDef(id)) ? 1 : 0);
    }).join(',') + '|D' + Object.keys(breedDetailOpen).filter(function(k){ return breedDetailOpen[k]; }).sort().join(',');
    if(sig === lastBreedSig && box.children.length) return;
    if(lastBreedSig !== null && Date.now() - lastBreedBuiltAt < 1000) return;
    lastBreedSig = sig;
    lastBreedBuiltAt = Date.now();
    box.innerHTML = '';
    if(!unlocked){
      var lock = document.createElement('div');
      lock.className = 'grove-line';
      lock.textContent = '品種改良はまだ眠っているわ。到達対数（生涯最大の最終対数）が ' + BPHASE.VARIETY_UNLOCK_LOG + ' に届くと解放されるの（今は e' + expStr(Math.floor(maxRunLogOf(state.stats))) + '）。鳥たちの仕事（増殖と特化型の作成）は、先に始めていて大丈夫よ。';
      box.appendChild(lock);
      return;
    }
    SEED_TYPES.forEach(function(def){
      if(!seedTypeVisible(def)) return;
      var lv = varietyLevel(def.id);
      var cost = directImproveCost(def.id);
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
         computed whether or not the detail is open */
      var discount = breedPointDiscount(def.id, cost);
      var seedCost = cost - discount;
      if(rowOpen){
        var ds = document.createElement('div'); ds.className = 'sdesc';
        var effTxt;
        if(def.id === 'all'){
          effTxt = '実効ボーナス +' + ((plantMult() - 1) + varietyBonusAdd('all')).toFixed(2) + '／株（株ブースト分 +' + (plantMult() - 1).toFixed(2) + ' ＋ 改良 +' + varietyBonusAdd('all').toFixed(2) + '）' +
            '・特化株は指数の源泉（Δe 植株分 +' + spDeltaEPlants().toFixed(4) + '）';
        }else{
          effTxt = '実効ボーナス +' + effBonusOf(def.id).toFixed(2) + '／株（基本 +' + def.bonus.toFixed(2) + ' ＋ 改良 +' + varietyBonusAdd(def.id).toFixed(2) + '）' +
            (spSeedCountOf(def.id, breedNow) > 0 ? '・特化株 ' + spSeedCountOf(def.id, breedNow) + ' 株（特化ボーナス +' + spBonusOf(def.id).toFixed(2) + '／株）' : '');
        }
        /* alpha.130: the three numbers a player needs to price
           an improvement, in one breath — progress still to go
           (remain), what one paid seed brings in (the standing
           改良効率 rate: a direct improvement lands seedCost x
           improveEffMult of progress, the same in every pay
           mode — only WHICH stock the seeds come out of
           changes), and how many seeds the improvement takes
           (seedCost, the mode's total). */
        var perSeed = improveEffMult();
        var perSeedTxt = (perSeed % 1 === 0) ? String(perSeed) : perSeed.toFixed(2);
        ds.textContent = effTxt +
          '・次のレベルまで あと ' + fmtPt(remain) + 'pt' +
          '・種1個で ' + perSeedTxt + 'pt 入る' +
          '・直接改良は ' + seedCost + ' 個で即時（使う種：' + breedPayName() + (discount > 0 ? '・鳥の改良ポイント −' + discount : '') + '）';
        body.appendChild(ds);
      }
      var bar = document.createElement('div'); bar.className = 'pbar'; bar.setAttribute('aria-hidden', 'true');
      var fill = document.createElement('div'); fill.style.background = '#57b87e'; fill.style.width = (prog * 100).toFixed(1) + '%';
      bar.appendChild(fill);
      body.appendChild(bar);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = '改良する';
      btn.disabled = state.settings.breedPay === 'sp' ? spStock < seedCost : state.settings.breedPay === 'mix' ? (stock + spStock) < seedCost : stock < seedCost;
      btn.setAttribute('aria-label', def.name + 'を直接改良する（' + breedPayName() + ' ' + seedCost + '個消費）');
      btn.addEventListener('click', function(){ directImprove(def.id); });
      row.appendChild(ic); row.appendChild(body); row.appendChild(btn);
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
  var birdDraft = null; /* { idx, job, type, sp, stopAfter } */
  function birdDraftFrom(j, idx){
    return { idx: idx, job: j.job, type: j.type, sp: !!j.sp, stopAfter: !!j.stopAfter };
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
    if(birdDraft && birdDraft.job === 'breed' && birdDraft.sp){
      var liveJob = bphase().jobs[birdModalIdx];
      var comboNew = !liveJob || liveJob.job !== 'breed' || liveJob.type !== birdDraft.type || !liveJob.sp;
      if(comboNew && spStockCount(birdDraft.type) <= 0){
        birdDraft.sp = false;
        fellBack = true;
      }
    }
    if(fellBack) toast(spSeedName(birdDraft.type) + 'は持っていないから、基本型を増やす仕事にしたわ', 'ntBirdFallback');
    var f = birdDraftChanges();
    if(!f) return false;
    var idx = birdModalIdx;
    var j = bphase().jobs[idx];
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
    if('stopAfter' in f) setBirdStopAfter(idx, f.stopAfter, true);
    saveGame(true);
    return true;
  }
  function openBirdModal(idx){
    /* Moving to another bird is a close like any other: staged
       edits for the previous bird are discarded, never carried
       across, with the same notice a cancel would give. */
    if(birdModalIdx >= 0 && birdModalIdx !== idx && birdDraftChanges()) toast('変更は破棄されたわ', 'ntBirdOp');
    birdModalIdx = idx;
    birdDraft = null;
    renderBirdModal();
    openModal('birdModal');
  }
  function closeBirdModal(){
    var discarded = !!birdDraftChanges();
    birdDraft = null;
    closeModal('birdModal');
    birdModalIdx = -1;
    if(discarded) toast('変更は破棄されたわ', 'ntBirdOp');
  }
  function decideBirdModal(){
    var applied = applyBirdDraft();
    birdDraft = null;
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
    if(birdDraftChanges()){
      var pend = document.createElement('p');
      pend.className = 'note';
      pend.id = 'birdDraftNote';
      pend.style.marginBottom = '12px';
      pend.textContent = '変更はまだ反映されていません。「決定」で反映、「キャンセル」で破棄されます。';
      body.appendChild(pend);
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
    ], d.job, function(v){ d.job = v; renderBirdModal(); }));
    if(d.job !== 'idle'){
      var typeOpts = [];
      SEED_TYPES.forEach(function(def){ if(seedTypeVisible(def)) typeOpts.push({ value: def.id, label: def.short }); });
      body.appendChild(mkSeg(d.job === 'breed' ? '増やす種の種類' : '材料にする基本型', typeOpts, d.type, function(v){ d.type = v; renderBirdModal(); }));
      if(d.job === 'breed'){
        body.appendChild(mkSeg('増やす対象', [
          { value:'base', label:'基本型' },
          { value:'sp', label:'特化型', disabled: spStockCount(d.type) <= 0 && !d.sp }
        ], d.sp ? 'sp' : 'base', function(v){ d.sp = (v === 'sp'); renderBirdModal(); }));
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
      stockLine.textContent = '選択中の種：' + seedDef(d.type).name + ' 基本型 ×' + fmt(seedStockCount(d.type)) + '・特化型 ×' + fmt(spStockCount(d.type));
      body.appendChild(stockLine);
      var info = document.createElement('p');
      info.className = 'note';
      info.style.marginBottom = '12px';
      if(d.job === 'breed'){
        info.textContent = '増殖は ' + fmtTime(breedIntervalSec(d.type)) + ' に1回、' + breedYieldCount() + ' 個ずつ増える仕事よ（間隔は実績や恵み、品種レベルと特化パッシブで縮むわ）。実るたび、その種の品種改良にも微かな進み（1個につき +' + BPHASE.BREED_MICRO_PT + 'pt）が入るの。特化型を対象にすると、特化型の在庫へ増えていくわ。';
      }else{
        info.textContent = '特化型の作成は ' + fmtTime(BPHASE.CRAFT_SECONDS) + ' かかる土壌タイプの仕事——タップでは縮まらないわ。材料は ' + seedDef(d.type).name + ' ' + BPHASE.CRAFT_COST + ' 個／回で、消費は各回の開始時に1回だけ。作るたび、材料にした種類（ルーツ）の品種改良に ' + Math.round(BPHASE.CRAFT_VPROGRESS * craftEffMult() * improveEffMult()) + 'pt の進みが入るの。指示しておけば自動で繰り返すけれど、材料が足りない間は待機して、揃い次第その場で再開するわ。';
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

