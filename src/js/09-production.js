"use strict";
  /* ================= production cache =================
     The composite production figures (perSecond / clickGain /
     flowerBonus) fold together every multiplier in the game —
     levels, milestone blessings, one-time blessings, both trees,
     achievements, the bee / bird / vine / soil stocks, planted
     stock, event buffs and the critical charge — and a single
     250ms tick used to recompute them dozens of times (every
     visible price check, every stat row, the tick's own gain).
     They are now computed once per distinct input state and
     reused while the state is unchanged: prodKey() fingerprints
     EVERY input, so any change — a purchase, an unlock, a stock
     that grew, a buff that expired, a plant that matured —
     changes the key and the next call recomputes (that IS the
     invalidation point), while calls against an unchanged state
     (above all the dozens inside one refresh) hit the cache.
     BN results are never mutated by their consumers (every BN
     op copies its inputs), so sharing one result object across
     those calls is safe. */
  var prodCache = { key:null, ps:null, cg:null, fb:null };
  function prodKey(){
    var lv = state.lv;
    /* v3.6.2: the owned-id lists are concatenated directly instead
       of built as throwaway arrays on every call — prodKey runs
       once per production-cache check, dozens of times per tick,
       and the fingerprint string is the same set of ids in the
       same (insertion) order either way. */
    var own = function(map){
      var s = '';
      if(map) for(var k in map){ if(map[k]) s += k + ','; }
      return s;
    };
    var bs = [], now = Date.now();
    for(var i = 0; i < activeBuffs.length; i++){
      var bf = activeBuffs[i];
      if(bf.until > now) bs.push(bf.kind + ':' + bf.mult + (bf.honey ? ':h' : ''));
    }
    return [
      lv.power, lv.spirit, lv.bloom, lv.crystal, lv.roots, lv.dewpot || 0, lv.starspirit || 0, lv.mycelium || 0, lv.sunres || 0,
      own(state.once), own(state.ms), own(state.tree), own(state.ceiltree), own(state.primal), own(state.ach),
      state.primalLv ? Object.keys(state.primalLv).sort().map(function(k){ return k + ':' + state.primalLv[k]; }).join(',') : '',
      state.limitBroken ? 1 : 0, critActive() ? 1 : 0, critCharge,
      state.bee ? bnLog10(state.bee.pollinated || BN_ZERO) + '/' + bnLog10(state.bee.offered || BN_ZERO) : '',
      state.bird ? bnLog10(state.bird.song || BN_ZERO) + '/' + bnLog10(state.bird.carried || BN_ZERO) : '',
      state.vine ? bnLog10(state.vine.web || BN_ZERO) + '/' + bnLog10(state.vine.woven || BN_ZERO) : '',
      /* vine2's production inputs (envLog accumulation, owned
         skills, one-time flags, the live event buff) feed
         prodLogBoost, so they belong in this fingerprint too —
         otherwise a vine2-only change would serve a stale
         per-second value until some other input happened to move */
      state.vine2 ? ((state.vine2.envLog || 0) + '/' + (vine2CycleLogEff(state.vine2)) + '/' + (state.vine2.layerLog ? ((state.vine2.layerLog.flower || 0) + ',' + (state.vine2.layerLog.bee || 0) + ',' + (state.vine2.layerLog.bird || 0) + ',' + (state.vine2.layerLog.seed || 0) + ',' + (state.vine2.layerLog.soil || 0)) : '') + '/' + own(state.vine2.skills) + '/' + own(state.vine2.oqFlags) + '/' + (state.vine2.evtBuff && state.vine2.evtBuff.until > now ? state.vine2.evtBuff.kind + ':' + state.vine2.evtBuff.mult : '') + '/' + vine2ChanSig()) : '',
      /* equipped dig items feed production (prodLogBoost and the
         layer aggregates), so their signature — uid, level and
         property ids per equipped slot — belongs in this
         fingerprint too: equip / unequip / reroll must never
         serve a stale per-second value */
      state.dig ? digProdSig() : '',
      state.soil ? (state.soil.level || 0) : 0,
      /* planted stock enters by TYPE composition, not just count:
         thinning one kind and planting another at the same total
         must still invalidate the cache */
      seedCompositionKey(now),
      /* harvest passives are production inputs too (per-type pt) */
      SEED_TYPE_IDS.map(function(id){ return passivePt(id); }).join(','),
      bs.join(',')
    ].join('|');
  }
  function prodCached(slot){
    if(prodCache.key !== prodKey()) return null;
    return prodCache[slot];
  }
  function prodStore(slot, v){
    var k = prodKey();
    if(prodCache.key !== k) prodCache = { key:k, ps:null, cg:null, fb:null };
    prodCache[slot] = v;
    return v;
  }
  function clickGain(){
    var v = prodCached('cg');
    if(v) return v;
    return prodStore('cg', clickGainRaw());
  }
  function clickGainRaw(){
    var base = (1 + state.lv.power) * msMult('power') + (state.lv.dewpot || 0) * 5 * msMult('dewpot');
    var L = logOf(base) + logOf(onceMult('click')) + logOf(treeMult('click')) + logOf(achBonusMult('click')) + logOf(allPctMult()) + buffLog('click') + heraldAssistLog();
    var flat = finishProd(L);
    var pct = tapPct();
    var total = flat;
    if(pct > 0){
      /* The linked part is pct of the CURRENT per-second production
         (which already carries auto/all buffs and the production
         pipeline). フラワーフィーバー must cover the WHOLE tap value,
         so the linked part is then multiplied by the click-only buff
         factor (the fever) — the flat part already carries it through
         buffLog('click') above, and the 'all' buff is not doubled:
         it reaches the linked part once, inside perSecond(). */
      var linked = bnMulNum(bnMulNum(perSecond(), pct), Math.pow(10, buffLogOnly('click')));
      total = bnAdd(flat, linked);
    }
    /* つるの種 lifts the WHOLE tap — the vine-power stream and the
       tap-linkage part alike (the seed table's つる covers both);
       the つる harvest passive frames the whole tap category too.
       The つる SPECIALIZED passive joins here as its own frame:
       it covers the whole tap category, so bee auto-clicks (which
       are paid through clickGain) inherit it from this one site.
       beta.54: both passives join as LOG additions (bnMulLog) —
       their factors are logs by definition, and materialising
       them as doubles is what overflowed into Infinity. The
       seed factor stays a bnMulNum: it is a bounded Mult
       (plot counts), converted at this one boundary.
       alpha.148: the つる specialized seat is now two kinds
       adding into this same log sum — tsuru.tap （対数） and
       tsuru.pow （力成長効率）. */
    return bnMulLog(bnMulNum(total, seedMult('tsuru')), passiveLog('tsuru') + spKindTapLog() + spKindPowAcc('tsuru.pow'));
  }
  function perSecond(){
    var v = prodCached('ps');
    if(v) return v;
    return prodStore('ps', perSecondRaw());
  }
  function perSecondRaw(){
    var base = state.lv.spirit * msMult('spirit') + (state.lv.starspirit || 0) * 8 * msMult('starspirit');
    if(base <= 0) return BN_ZERO;
    var pct = 1 + state.lv.roots * 0.25 * msMult('roots') + (state.lv.mycelium || 0) * 0.12 * msMult('mycelium');
    var L = logOf(base) + logOf(pct) + logOf(onceMult('auto')) + logOf(treeMult('auto')) + logOf(achBonusMult('auto')) + logOf(allPctMult()) + buffLog('auto') + heraldAssistLog();
    /* 精霊の種 lifts the auto-production stream (spirits, root
       network, crystal resonance — the whole auto category);
       the 精霊 harvest passive frames the same whole category.
       beta.54: the passive joins as a log addition (bnMulLog),
       never as a materialised double — see clickGainRaw.
       alpha.148: spirit.pow （力成長効率） adds its accumulation
       into this same log sum — spirit's first specialized
       contribution to the online auto stream (the old
       offline-only axis is abolished; see 36-offline). */
    return bnMulLog(bnMulNum(finishProd(L), seedMult('spirit')), passiveLog('spirit') + spKindPowAcc('spirit.pow'));
  }
  function bloomEvery(){ return Math.max(2, 6 - state.lv.bloom); }
  function flowerBonus(){
    var v = prodCached('fb');
    if(v) return v;
    return prodStore('fb', flowerBonusRaw());
  }
  function flowerBonusRaw(){
    var base = (2 + state.lv.bloom * 2) * msMult('bloom');
    var m = achBonusMult('flower');
    m *= onceMult('flower');
    if(state.tree.eternal) m *= 3;
    if(state.tree.eternal2) m *= 3;
    if(state.tree.eternal3) m *= 5;
    if(state.tree.eternal4) m *= 5;
    var L = logOf(base) + logOf(m) + buffLog('flower');
    /* 花の種 lifts the whole flower category, wide and shallow
       (alpha.147): its reward share lands here, its bloom-supply
       share in bloomAt — the two shares are seedChanMult's
       total-preserving split of the one seed factor (see
       20-fruit-seeds). The 花 harvest passive covers the whole
       flower category too — the reward here, and the bloom
       supply in bloomAt.
       vine2 (beta.14): the flower-family repeatable quests'
       layered accumulation joins this same flower channel, as a
       log add beside the 花 harvest passive's factor.
       beta.54: the passive AND the vine2 layer both join as log
       additions in the one bnMulLog — neither is materialised
       as a double any more (the layer log's Math.pow(10, ...)
       round-trip was the same overflow shape in theory). */
    return bnMulLog(bnMulNum(finishProd(L), seedChanMult('flower', 'bonus')), passiveLog('flower') + vine2LayerLog('flower') + spKindBonusLog());
  }
  /* Two-stage price curve for the five capped upgrades
     （上限突破・参）: up to Lv.75 the raw price follows the normal
     curve; past Lv.75 the log-price climbs steeply instead, on a
     per-upgrade slope calibrated so the raw Lv.100 price lands at
     log 241 for every one of the five. The Lv.100 milestone
     blessing — priced at that raw cost x10, log 242 — is then the
     bottleneck of the climb, and the summit is paced to about
     e245 of standard progression: before the critical zone
     (e250) can inflate anything. Milestone prices share this
     same raw curve (see msCost), so the two never drift apart. */
  var SURGE_START = 75, SURGE_END = 100, SURGE_END_LOG = 241;
  function upgRawLogAt(def, level){
    var lg = Math.log10(def.base), gr = Math.log10(def.growth);
    if(!def.max4 || level <= SURGE_START) return lg + level * gr;
    var atStart = lg + SURGE_START * gr;
    return atStart + (level - SURGE_START) * (SURGE_END_LOG - atStart) / (SURGE_END - SURGE_START);
  }
  function upgCostAt(def, level){
    return bnFromLog10(upgRawLogAt(def, level) + Math.log10(upgPriceMult()));
  }
  function upgCost(def){ return upgCostAt(def, state.lv[def.id]); }
  /* Bulk buying for regular upgrades — unlocked only after the first
     ascension (stats.ascensions >= 1, which never resets except on a
     hard reset). Before that, purchases are strictly one level at a time
     and the bulk selector stays hidden. */
  /* β cheat override: same arrangement as onceBulkUnlocked /
     hiveBulkUnlocked — the beta cheat vault can hold this gate open
     without performing an ascension (no ascension count is granted).
     Inert wherever the cheat block does not exist. */
  function bulkUnlocked(){
    return !!(state.stats && state.stats.ascensions > 0) ||
      (typeof __betaCheatUnlocks !== 'undefined' && !!__betaCheatUnlocks.upgradeBulk);
  }
  /* calcBulk memo (v3.6.2): the 'max' computation below was
     O(levels afforded) with several BigNumber ops per level, and
     between refreshShop and afterValuesMap it was re-run twice
     per upgrade on every 250ms tick — in a rich late-game 'max'
     state the cost profile showed it as the largest single
     source of per-tick BigNumber churn. (alpha.180 replaced the
     scan with a closed form; the memo stays, since the answer is
     still recomputed twice per upgrade per tick otherwise.) The
     memo never changes a result.
     For fixed (level, mode, cap, price multiplier) the scan's
     answer depends on the dew balance only through which
     interval it falls in — [cost(n), cost(n+1)) — so a cached
     entry is reused only while the current dew still falls in
     that same interval; any crossing (dew growing past the next
     level's price, a purchase spending dew back below the cached
     total) falls through to the original scan, which recomputes
     the identical answer. Fixed-count modes do not depend on dew
     at all, so their entries key on the inputs alone. The cached
     BN is shared, never mutated (every BN op copies its inputs),
     exactly like the production cache's results. */
  var bulkCache = {};
  /* Closed-form bulk sums (alpha.180, method D — decided
     2026-12-01): the old 'max' scan walked one level at a time
     and stopped at 10,000 levels, so a rich balance silently
     bought fewer levels than it afforded (simply removing the
     cap was not an option: the walk is O(levels) and a huge
     balance would freeze the tab). Within one stretch of the
     price curve the log-price is linear in the level
     (upgRawLogAt), i.e. the prices form a geometric series,
     whose sum has a closed form; the affordable count is read
     off the inverted series and then pinned down exactly by a
     local correction that re-checks the closed-form sums
     against the balance with BN comparisons. No loop anywhere
     is proportional to the number of levels bought. The five
     capped upgrades (max4) bend at SURGE_START — upgRawLogAt
     prices level 75 on the normal line and levels past it on
     the surge line — so a purchase range is split between
     levels 75 and 76 and each side is summed on its own line.
     The sums are formed in log space and materialised once
     through bnFromLog10, so a total can differ from the old
     one-by-one accumulation only around the BN mantissa grid
     (1e-12); the count is exact under the closed-form sums by
     construction of the correction. */
  function bulkSegSum(firstLog, step, count){
    /* Sum of `count` prices whose first log-price is firstLog,
       each next one multiplied by 10^step. */
    if(count <= 0) return BN_ZERO;
    if(!(step > 0)) return bnFromLog10(firstLog + Math.log10(count));
    var dc = step * count;
    /* log10(10^dc - 1) and log10(10^step - 1), each formed
       without materialising a power that could overflow: past
       16 the -1 is far below double precision and the plain
       exponent is the value. */
    var logNum = dc > 16 ? dc : Math.log10(Math.pow(10, dc) - 1);
    var logDen = step > 1 ? step + Math.log10(1 - Math.pow(10, -step))
                          : Math.log10(Math.pow(10, step) - 1);
    return bnFromLog10(firstLog + logNum - logDen);
  }
  function bulkSegFit(firstLog, step, capacity, budget){
    /* Largest n in [0, capacity] whose closed-form segment sum
       does not exceed budget (a BN). capacity may be Infinity. */
    if(capacity <= 0 || !budget.m) return 0;
    if(isFinite(capacity) && bnCmp(bulkSegSum(firstLog, step, capacity), budget) <= 0) return capacity;
    var est;
    if(!(step > 0)){
      est = Math.floor(Math.pow(10, bnLog10(budget) - firstLog));
    }else{
      var logDen = step > 1 ? step + Math.log10(1 - Math.pow(10, -step))
                            : Math.log10(Math.pow(10, step) - 1);
      var x = logDen + bnLog10(budget) - firstLog;
      /* Invert the series: 10^(step*n) <= 10^x + 1. */
      est = x > 15 ? Math.floor(x / step)
                   : Math.floor(Math.log10(Math.pow(10, x) + 1) / step);
    }
    if(!(est >= 0)) est = 0;
    if(est > capacity) est = capacity;
    while(est > 0 && bnCmp(bulkSegSum(firstLog, step, est), budget) > 0) est--;
    while(est < capacity && bnCmp(bulkSegSum(firstLog, step, est + 1), budget) <= 0) est++;
    return est;
  }
  function calcBulk(def){
    var lv = state.lv[def.id];
    var em0 = effMax(def);
    var remaining = em0 ? Math.max(0, em0 - lv) : Infinity;
    if(remaining <= 0) return { n:0, cost:BN_ZERO };
    if(!bulkUnlocked()) return { n:1, cost:upgCost(def) };
    var mode = state.settings.bulkMode;
    var pk = upgPriceMult();
    var c = bulkCache[def.id];
    if(c && c.lv === lv && c.mode === mode && c.remaining === remaining && c.pk === pk){
      if(mode !== 'max') return { n:c.n, cost:c.cost };
      if(bnCmp(state.dew, c.cost) >= 0 && (c.nextCost === null || bnCmp(state.dew, c.nextCost) < 0)){
        return { n:c.n, cost:c.cost };
      }
    }
    if(mode === 'max'){
      var pkLog = Math.log10(pk);
      var lgB = Math.log10(def.base), grB = Math.log10(def.growth);
      /* Segments of [lv, lv + remaining) on single price lines:
         the normal slope, plus — for the five capped upgrades —
         the surge slope past SURGE_START. */
      var segs = [];
      if(def.max4){
        var capA = Math.max(0, Math.min(remaining, SURGE_START + 1 - lv));
        if(capA > 0) segs.push({ firstLog: upgRawLogAt(def, lv) + pkLog, step: grB, cap: capA });
        var capB = remaining - capA;
        if(capB > 0){
          var slopeB = (SURGE_END_LOG - (lgB + SURGE_START * grB)) / (SURGE_END - SURGE_START);
          segs.push({ firstLog: upgRawLogAt(def, lv + capA) + pkLog, step: slopeB, cap: capB });
        }
      }else{
        segs.push({ firstLog: upgRawLogAt(def, lv) + pkLog, step: grB, cap: remaining });
      }
      var n = 0, total = BN_ZERO, budget = state.dew;
      for(var si = 0; si < segs.length; si++){
        var sg = segs[si];
        var take = bulkSegFit(sg.firstLog, sg.step, sg.cap, budget);
        if(take > 0){
          var segCost = bulkSegSum(sg.firstLog, sg.step, take);
          total = bnAdd(total, segCost);
          budget = bnSub(budget, segCost);
          n += take;
        }
        if(take < sg.cap) break; /* the balance ran out inside this segment */
      }
      if(n === 0) return { n:1, cost:upgCost(def) };
      var nextCost = (n < remaining) ? bnAdd(total, upgCostAt(def, lv + n)) : null;
      bulkCache[def.id] = { lv:lv, mode:mode, remaining:remaining, pk:pk, n:n, cost:total, nextCost:nextCost };
      return { n:n, cost:total };
    }
    var want = Number(mode) || 1;
    var nn = Math.min(want, remaining);
    var tot = BN_ZERO;
    for(var i = 0; i < nn; i++) tot = bnAdd(tot, upgCostAt(def, lv + i));
    bulkCache[def.id] = { lv:lv, mode:mode, remaining:remaining, pk:pk, n:nn, cost:tot, nextCost:null };
    return { n:nn, cost:tot };
  }
  /* Ascension requirement: FIXED at 100,000,000 dew produced in the
     current run, every time (design decision 2026-11-23). It never
     scales with the number of ascensions and takes no discount; the
     wall lives in the core economy and the trees instead. The old
     escalating formula 10^(8 + n(n+3)/2) was a genre habit that
     outran production and was retired. */
  function ascRequirement(){ return ASC_REQ_BN; }
  /* capAsc marks a "cap ascension": the pre-break forced ascension
     at the old ceiling, OR — after the limit break — a voluntary
     first ascension performed while the run is over the ceiling. */
  function coreGainMult(capAsc){
    var m = 1;
    if(state.primal){
      if(state.primal.m_core1) m *= 1.5;
      if(state.primal.m_core2) m *= 2;
      /* alpha.98: the soil direction's hub （母なる土壌） joins
         the same product (placeholder value). */
      if(state.primal.so_hub) m *= 1.5;
    }
    return m;
  }
  function capAscensionNow(){
    return !!state.limitBroken && bnCmp(state.run.dew, CAP_BN) >= 0;
  }
  /* Core yield — BEST-RECORD system (design decision 2026-11-24,
     replacing the old per-run logarithmic payout). A run's deepest
     reach L is the log10 of its cumulative production (run.dew only
     ever grows within a run, so its current log IS the run's max
     log). The record value of that reach is F(L) = floor(((L-2)/3)^2)
     — a quadratic curve calibrated so the first-layer tree total
     (5,613 cores) is fully earned around e238, just before the
     e240-ish practical limit ahead of the second ascension. An
     ascension pays only the part of F(L) that exceeds the lifetime
     cores already earned (stats.totalCores, carried over unchanged
     from saves made under the old system): deepening your own record
     is the only way record cores grow, and a shallow run pays none.
     The flower bonus (min(8, floor(flowers/250))) is unchanged: a
     small per-run addition on top of the record payout. The standing
     core multipliers (還元の環／大環)
     still scale the combined payout as their nodes describe. There
     is no minimum guarantee anymore — with no record update and no
     flower bonus, an ascension honestly pays 0 cores. */
  function coreRecordValue(L){
    if(L === -Infinity || !(L > 2)) return 0;
    var t = (L - 2) / 3;
    return Math.floor(t * t);
  }
  function flowerCoreBonus(){
    /* alpha.83: run.flowers is a BN — its integer part reads
       back capped at 1e15 (exact there; the bonus itself caps
       at 8, reached at 2,000 flowers, so the cap can never
       change the result) and the /250 step keeps the old
       double formula. */
    return Math.min(8, Math.floor(bnFloorNumCapped(state.run.flowers || BN_ZERO, 1e15) / 250));
  }
  function coreBreakdown(capAsc){
    var L = bnLog10(state.run.dew);
    var recordValue = coreRecordValue(L);
    var already = state.stats.totalCores || 0;
    var record = Math.max(0, recordValue - already);
    var flowers = flowerCoreBonus();
    var mult = coreGainMult(capAsc);
    var total = Math.floor((record + flowers) * mult);
    return { L:L, recordValue:recordValue, already:already, record:record, flowers:flowers, mult:mult, total:total };
  }
  function pendingCores(capAsc){
    return coreBreakdown(capAsc).total;
  }
  /* Shared compact forecast for the ascension tab and the confirm
     modal: the expected total first, then the breakdown (record
     update from the run's deepest reach, flower bonus, and the
     standing multiplier row when it is not ×1 so the total adds
     up), then a small muted detail line carrying the reach /
     record-value context. The payout math itself lives in
     coreBreakdown above and is unchanged — this is display only. */
  function coreForecastHTML(bd){
    /* alpha.162: the reach prints through fmt like every other
       value, so it follows the player's notation setting (the old
       hand-built 'e' + expStr form ignored it). The meaning is
       unchanged — the reached exponent tier, 10^floor(L) — and a
       zero run (L = -Infinity) still reads as tier 0, routed
       through bnFromLog10(0) so it renders in the same notation. */
    var reach = fmt(bnFromLog10(bd.L === -Infinity ? 0 : Math.floor(bd.L)));
    var multTxt = fmtMultCore(bd.mult);
    var h = '<span class="core-breakdown">';
    h += '<span class="cb-total">獲得予定の核の花：<b>+' + fmt(bd.total) + '</b></span>';
    h += '<span class="cb-label">内訳</span>';
    h += '<span class="cb-row">最大しずく量：+' + fmt(bd.record) + (bd.record > 0 ? '' : '（記録更新なし）') + '</span>';
    h += '<span class="cb-row">花ボーナス：+' + fmt(bd.flowers) + '</span>';
    if(bd.mult !== 1) h += '<span class="cb-row">倍率 ×' + multTxt + '</span>';
    h += '<span class="cb-detail"><span class="cb-detail-label">さらなる詳細：</span>';
    if(bd.record > 0){
      h += '到達 ' + reach + '。記録値は累計 ' + fmt(bd.already) + ' 核 → ' + fmt(bd.recordValue) + ' 核に伸びて、記録更新で +' + fmt(bd.record) + ' 核。';
    }else{
      h += '到達 ' + reach + '（記録値 ' + fmt(bd.recordValue) + ' 核）。累計 ' + fmt(bd.already) + ' 核に届いていないので、記録は更新されないわ。';
    }
    h += '</span></span>';
    return h;
  }
  /* Ascension interval (cooldown): after any ascension, the next
     one cannot be performed until the interval has passed. Under
     the best-record system a fresh run starts shallow, so record
     cores cannot be re-earned until the record is beaten — but
     permanent boosts (trees, the second layer, offered honey) can
     push a fresh run back over the requirement almost immediately
     (and the flower bonus is per-run), so the interval is what
     actually breaks the chain. It starts at 10
     minutes — long enough that chained ascensions cannot farm
     cores — and the second layer's 還帰の調律 line shortens it in
     stages (10 -> 7 -> 4 -> 2 minutes). lastAscAt is part of the
     save, so reloading does not dodge the interval. The forced
     ascension at the old ceiling is involuntary and still fires,
     and it also restarts the clock. */
  function ascCooldownMs(){
    if(state.primal){
      if(state.primal.m_cd3) return 2 * 60 * 1000;
      if(state.primal.m_cd2) return 4 * 60 * 1000;
      if(state.primal.m_cd1) return 7 * 60 * 1000;
    }
    return 10 * 60 * 1000;
  }
  function ascCooldownLeft(){ return Math.max(0, ascCooldownMs() - (Date.now() - (state.lastAscAt || 0))); }
  function ascRequirementMet(){ return bnCmp(state.run.dew, ascRequirement()) >= 0; }
  function canAscend(){ return ascRequirementMet() && ascCooldownLeft() <= 0; }
  function offlineRate(){ return state.tree.timewalk ? 1.0 : (state.tree.sleep ? 0.75 : 0.5); }
  function offlineCapSec(){
    var hours = (state.tree.timewalk2 ? 72 : state.tree.timewalk ? 24 : 8) * 3600;
    if(state.primal && state.primal.m_off1) hours *= 2;
    /* alpha.98: the bird+time direction's hub （止まらない時）
       stretches the same cap (placeholder value). */
    if(state.primal && state.primal.bd_hub) hours *= 1.5;
    /* dig equipment (STAGE 3): the offcap property of equipped
       items adds its seconds on top (despite the local's name,
       the value here is already in seconds) */
    if(state.dig) hours += digOffcapSec();
    return hours;
  }

