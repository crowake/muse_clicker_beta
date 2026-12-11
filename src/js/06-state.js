"use strict";
  /* ================= state ================= */
  /* alpha.79 (numeric-core Phase 2, bee flight): the five VALUE
     stocks of the bee garden — unpollinated / pollinated /
     lifePollinated / honey / offered — are BigNumbers { m, e }
     now, not plain doubles, so they no longer have the double
     ceiling (~1.8e308) or its Infinity failure mode. The counts
     and settings around them (hives / bees / alloc / autoAcc /
     swarms / freeHives / swarmLatch / fields) stay plain doubles:
     bounded integers and fractions, classified (b)/(c) in the
     numeric-core survey. */
  function defaultBee(){ return { started:false, hives:1, bees:0, alloc:{ gather:0, pollinate:0, auto:0 }, autoAcc:0, unpollinated:{ m:0, e:0 }, pollinated:{ m:0, e:0 }, lifePollinated:{ m:0, e:0 }, honey:{ m:0, e:0 }, offered:{ m:0, e:0 }, fields:{}, swarms:0, freeHives:0, swarmLatch:0, queen:false, jelly:{ m:0, e:0 }, jellyBase:{ m:0, e:0 }, jellyLv:{} }; }
  /* One-way load conversion for a bee value stock: a plain
     number (every save up to production v3.11.2 / alpha.78)
     converts through toBN at equal value (within bn()'s
     mantissa-rounding contract); a { m, e } object (alpha.79+)
     is re-normalised through the same toBN; null / missing /
     negative / non-finite lands on BN zero — the landing the
     Tsugumi save's null unpollinated pool needs. */
  function beeStockBN(v){
    if(v && typeof v === 'object'){
      if(typeof v.m === 'number' && isFinite(v.m) && v.m > 0 && isFinite(Number(v.e))) return toBN(v);
      return { m:0, e:0 };
    }
    var n = Number(v);
    if(isFinite(n) && n > 0) return bnFromNumber(n);
    return { m:0, e:0 };
  }
  function beeStockUsable(v){
    if(v == null) return false;
    if(typeof v === 'object') return typeof v.m === 'number' && isFinite(v.m) && isFinite(Number(v.e));
    return isFinite(Number(v));
  }
  /* The bee job-split weights are a PLAYER SETTING, so they are
     kept OUTSIDE state.bee — the per-run garden ascension resets —
     in the permanent-side state.beeCfg, the same separation the
     birds' job settings get with state.bphase. Ascension never
     touches beeCfg, so the split survives structurally instead of
     being rescued and restored at every reset. */
  function defaultBeeCfg(){ return { allocW:{ gather:5, pollinate:5, auto:90 } }; }
  /* alpha.117: WEIGHTS are the source of truth for the job split —
     the same scheme as the vine quests' frame weights. Each job
     carries an integer weight (0 = no bees assigned to it); the
     head counts in state.bee.alloc are apportioned by the weight
     ratio — see beeAllocCounts / syncBeeAlloc. There is no sum to
     keep at 100: changing one job's weight never rewrites the
     others. fixWeights coerces a saved weights object; the ceiling
     is a corruption guard only (the steppers move ±1 / ±10, so no
     play path comes near it). */
  var BEE_W_MAX = 1000000000;
  function fixWeights(w){
    var jobs = ['gather','pollinate','auto'];
    var out = {};
    jobs.forEach(function(j){
      var v = Math.round(Number(w && w[j]) || 0);
      if(!isFinite(v) || v < 0) v = 0;
      if(v > BEE_W_MAX) v = BEE_W_MAX;
      out[j] = v;
    });
    return out;
  }
  /* Legacy (pre-alpha.117) percentage normalizer, kept ONLY for
     the one-time migration in sanitizeBeeCfg: a percentage split
     read through fixPct reproduces exactly the split the old
     build would have applied, and copying its numbers over as
     weights preserves the apportionment one-for-one. */
  function fixPct(p){
    var jobs = ['gather','pollinate','auto'];
    var out = {}, sum = 0;
    jobs.forEach(function(j){ var v = Math.round(Number(p && p[j]) || 0); v = Math.max(0, Math.min(100, v)); out[j] = v; sum += v; });
    if(sum === 0){ return { gather:5, pollinate:5, auto:90 }; }
    var diff = 100 - sum;
    if(diff !== 0){
      var big = jobs[0];
      jobs.forEach(function(j){ if(out[j] > out[big]) big = j; });
      out[big] = Math.max(0, Math.min(100, out[big] + diff));
      var s2 = out.gather + out.pollinate + out.auto;
      if(s2 !== 100) out.gather = Math.max(0, Math.min(100, out.gather + (100 - s2)));
    }
    return out;
  }
  /* Sanitize a saved bee object: coerce every numeric field and
     deep-copy the nested alloc / fields objects. The job-split
     weights no longer live here — sanitizeBeeCfg owns them
     (and their migration) now. */
  function sanitizeBee(src){
    var b = defaultBee();
    if(!src || typeof src !== 'object') return b;
    b.started = !!src.started;
    ['hives','bees','swarms','freeHives','swarmLatch'].forEach(function(k){
      var v = Number(src[k]);
      if(isFinite(v) && v >= 0) b[k] = v;
    });
    /* alpha.79: the five value stocks ride the one-way BN
       conversion (beeStockBN) instead of the numeric coercion
       above — old double saves and new { m, e } saves both land
       on the same BN value. */
    ['unpollinated','pollinated','lifePollinated','honey','offered'].forEach(function(k){
      b[k] = beeStockBN(src[k]);
    });
    /* saves from before the lifetime pollination total existed seed
       it from the current run's pollinated stock — the one figure
       that proves at least that much lifetime pollination */
    if(!beeStockUsable(src.lifePollinated)) b.lifePollinated = { m: b.pollinated.m, e: b.pollinated.e };
    b.hives = Math.max(1, Math.floor(b.hives));
    b.swarms = Math.floor(b.swarms);
    b.freeHives = Math.floor(b.freeHives);
    b.swarmLatch = Math.floor(b.swarmLatch);
    var ac = Number(src.autoAcc);
    if(isFinite(ac) && ac > 0) b.autoAcc = Math.min(ac, 0.999);
    if(src.fields && typeof src.fields === 'object'){
      for(var fk in src.fields){ if(src.fields[fk]) b.fields[fk] = true; }
    }
    if(src.alloc && typeof src.alloc === 'object'){
      b.alloc = { gather: Math.max(0, Math.floor(Number(src.alloc.gather) || 0)), pollinate: Math.max(0, Math.floor(Number(src.alloc.pollinate) || 0)), auto: Math.max(0, Math.floor(Number(src.alloc.auto) || 0)) };
    }
    /* alpha.196: the queen and her 王乳 (royal jelly) — permanent
       side like the fields and the offered total. queen is the
       birth latch (set once when the run reach first touches
       e180); jelly is the spendable stock and jellyBase the
       offered total already converted into jelly (the counting
       starts AT the birth: jellyBase is stamped with the offered
       total of that moment, so no pre-birth offering ever
       counts). Both ride the same one-way BN conversion as the
       other bee stocks. jellyLv holds the per-field investment
       levels — plain non-negative integers, defensively capped.
       Saves from before the queen existed sanitize to the
       defaults above (no queen, no jelly), so nothing about
       them changes. No migration latch: the defaults ARE the
       pre-queen state. */
    b.queen = !!src.queen;
    b.jelly = beeStockBN(src.jelly);
    b.jellyBase = beeStockBN(src.jellyBase);
    if(src.jellyLv && typeof src.jellyLv === 'object'){
      for(var jk in src.jellyLv){
        var jv = Math.floor(Number(src.jellyLv[jk]) || 0);
        if(isFinite(jv) && jv > 0) b.jellyLv[jk] = Math.min(jv, 1000000);
      }
    }
    return b;
  }
  /* Sanitize the bee job-split config (state.beeCfg), migrating
     the split out of its legacy homes into weights (alpha.117).
     Priority: (a) a saved beeCfg.allocW — the current form; mere
     PRESENCE decides, because all-zero weights are a legitimate
     setting in the weight scheme (no job gets any bees), so no
     sum test applies; (b) a legacy beeCfg.allocPct; (c) the older
     in-garden bee.allocPct; (d) the even older count-based
     bee.alloc (converted the same way the pre-split sanitizeBee
     did); (e) the default split. A legacy percentage split is
     normalized through fixPct — exactly the split the old build
     would have applied — and its numbers are copied over as
     weights (50/30/20 -> weights 50/30/20), so the apportioned
     head counts are identical before and after the migration.
     The migration is one-time in effect: the sanitized config
     carries allocW only, so the next save drops allocPct for
     good; the legacy read paths below stay for old saves and
     backups. */
  function sanitizeBeeCfg(cfgSrc, beeSrc){
    var cfg = defaultBeeCfg();
    var w = (cfgSrc && typeof cfgSrc === 'object') ? cfgSrc.allocW : null;
    if(w && typeof w === 'object'){
      cfg.allocW = fixWeights(w);
      return cfg;
    }
    var p = (cfgSrc && typeof cfgSrc === 'object') ? cfgSrc.allocPct : null;
    if(p && typeof p === 'object' && ((Number(p.gather) || 0) + (Number(p.pollinate) || 0) + (Number(p.auto) || 0)) > 0){
      cfg.allocW = fixPct(p);
      return cfg;
    }
    var bp = (beeSrc && typeof beeSrc === 'object') ? beeSrc.allocPct : null;
    if(bp && typeof bp === 'object' && ((Number(bp.gather) || 0) + (Number(bp.pollinate) || 0) + (Number(bp.auto) || 0)) > 0){
      cfg.allocW = fixPct(bp);
      return cfg;
    }
    var ac = (beeSrc && typeof beeSrc === 'object') ? beeSrc.alloc : null;
    if(ac && typeof ac === 'object' && ((Number(ac.gather) || 0) + (Number(ac.pollinate) || 0)) > 0){
      var g = Number(ac.gather) || 0, pl = Number(ac.pollinate) || 0, tt = g + pl;
      var gp = Math.round(100 * g / tt);
      cfg.allocW = { gather: gp, pollinate: 100 - gp, auto: 0 };
    }
    return cfg;
  }
  function beeIsPristine(b){
    if(!b) return true;
    var f = 0;
    if(b.fields) for(var fk in b.fields){ if(b.fields[fk]) f++; }
    return !b.started && (b.bees || 0) <= 0 && bnCmp(b.honey || BN_ZERO, BN_ZERO) <= 0 && bnCmp(b.pollinated || BN_ZERO, BN_ZERO) <= 0 && bnCmp(b.lifePollinated || BN_ZERO, BN_ZERO) <= 0 && bnCmp(b.unpollinated || BN_ZERO, BN_ZERO) <= 0 && bnCmp(b.offered || BN_ZERO, BN_ZERO) <= 0 && (b.hives || 1) <= 1 && f === 0;
  }
  /* ---- per-plot auto-replant config (state.replantCfg, beta.32) --
     The 植え継ぎの掌握 designation, rebuilt from the old single
     pick (state.replant) into a per-plot setting: a fixed array of
     8 slots (fruitSlots() never exceeds 8), each either null or
     { t: seed type id or null, sp: 0|1, on: bool }. Like the bee
     job split (state.beeCfg), it is a player setting and lives on
     the permanent side: the ascension reset never touches it.
     sanitizeReplantCfg normalizes a saved array element by
     element; a save from before the config existed (no array)
     migrates the legacy single pick onto EVERY plot, switched on
     — the old pick meant "that seed in every plot that frees
     up", so the migration keeps exactly that reach. */
  function defaultReplantCfg(){ return [null, null, null, null, null, null, null, null]; }
  function sanitizeReplantCfg(src, legacyPick){
    var out = defaultReplantCfg();
    if(Array.isArray(src)){
      for(var i = 0; i < out.length; i++){
        var e = src[i];
        if(!e || typeof e !== 'object') continue;
        var t = seedTypeKnown(e.t) ? e.t : null;
        var ce = { t: t, sp: (t && e.sp) ? 1 : 0, on: !!e.on };
        if(ce.sp && typeof e.spk === 'string' && e.spk) ce.spk = e.spk; /* alpha.148: the configured specialized kind */
        out[i] = ce;
      }
      return out;
    }
    if(seedTypeKnown(legacyPick)){
      for(var j = 0; j < out.length; j++) out[j] = { t: legacyPick, sp: 0, on: true };
    }
    return out;
  }
  /* Does this config hold at least one plot entry at all? (The
     fruit-backup reconcile compares configs with this: a main
     save whose config is entirely null has lost the setting.) */
  function replantCfgHasEntry(cfg){
    if(!Array.isArray(cfg)) return false;
    for(var i = 0; i < cfg.length; i++){
      if(cfg[i] && typeof cfg[i] === 'object') return true;
    }
    return false;
  }
  /* ---- soil / birds / vines layer state. Soil is two numbers
     (level = whole steps grown, frac = seconds banked toward the
     next step). Birds carry a per-run flock plus a LIFETIME carried
     total (the permanent side, like offered honey); groves are
     { t: seed type, u: expiry } records of the distant plants,
     mirroring fruit.plants.
     Vines carry a per-run web plus a LIFETIME woven total. The
     sanitizers coerce every field the way sanitizeBee does, so a
     stale or partial save can never lose or corrupt a layer. */
  function defaultSoil(){ return { started:false, level:0, frac:0, peak:0, lastAt:0 }; }
  /* alpha.133 (soil rebuild flight 2): the humus state — the
     soil's QUALITY axis, on the permanent side (it is NOT an
     ascension reset target: the depth is the run's progress,
     the quality is the lifetime's). litter is the fallen-leaf
     stock waiting to decompose; total is the lifetime humus
     amount the strength curve reads (never consumed, so the
     cumulative IS the state); lastAt is the wall-clock anchor
     humusSync credits from, soilSync's twin. alpha.137:
     consumed is the bank of flowers the bees have used up
     since the last humus settlement (beeWork's deposit,
     humusSync's feed) — the supply counter of the
     consumption-based model. */
  function defaultHumus(){ return { litter:0, total:0, consumed:0, lastAt:0 }; }
  function defaultBird(){ return { started:false, birds:0, song:{ m:0, e:0 }, carried:{ m:0, e:0 }, groves:[], carryAcc:0 }; }
  /* alpha.81 (numeric-core Phase 2, vine flight): web / woven /
     peak are BigNumbers { m, e } now, not plain doubles. */
  function defaultVine(){ return { started:false, web:{ m:0, e:0 }, woven:{ m:0, e:0 }, peak:{ m:0, e:0 } }; }
  /* vine2 （巡る蔦フェーズ基盤, STAGE 1): the redesigned vine
     phase's permanent state. growth is the length grown by the new
     system (timer + quest rewards, metres, never reset by
     ascension); tapBank banks the tap-grown length
     (state.segments x 0.03 m) so the strand count never drops when
     segments resets at ascension. */
  /* beta.15 family frames: the thirteen repeatable families
     (env 5 / self 4 / evt 4; the cycle capstone is NOT framed).
     beta.21: 節を増やして手を増やす (selfn) was merged into
     風を掴んで速く巡る (selfw) — both banked the same questPow
     ladder — so the self group is four families now and the
     framed repeatable set is 13 families / 52 quests. The
     save-side merge lives in sanitizeVine2 (beta.21 note).
     Each family is one frame carrying its own check state, its
     selected load (tier) and its integer weight; the per-tier
     quest states keep only prog / count. This table lives next
     to the sanitizer because sanitizeVine2 must derive frame
     state from legacy per-tier saves, long before VINE_QUESTS
     is defined further down. ids are in tier order I..IV and
     must match the VINE_QUESTS definitions exactly. */
  var VINE2_FAM_DEFS = [
    { fam:'花壇巡り', ids:['env1','env2','env3','env4'] },
    { fam:'蜂の巣房に絡む', ids:['envb1','envb2','envb3','envb4'] },
    { fam:'鳥の止まり木を編む', ids:['envt1','envt2','envt3','envt4'] },
    { fam:'種の眠る土を撫でる', ids:['envs1','envs2','envs3','envs4'] },
    { fam:'菌糸の網と結ぶ', ids:['envm1','envm2','envm3','envm4'] },
    { fam:'幹を太らせる', ids:['self1','self2','self3','self4'] },
    { fam:'陽だまりへ伸びる', ids:['selfs1','selfs2','selfs3','selfs4'] },
    { fam:'深く根を張る', ids:['selfr1','selfr2','selfr3','selfr4'] },
    { fam:'風を掴んで速く巡る', ids:['selfw1','selfw2','selfw3','selfw4'] },
    { fam:'気配を集める', ids:['evt1','evt2','evt3','evt4'] },
    { fam:'花の香りを運ぶ', ids:['evtf1','evtf2','evtf3','evtf4'] },
    { fam:'鳥の歌を集める', ids:['evts1','evts2','evts3','evts4'] },
    { fam:'露の雫を溜める', ids:['evtd1','evtd2','evtd3','evtd4'] },
    { fam:'大地の息吹を集める', ids:['evso1','evso2','evso3','evso4'] },
    { fam:'花の熱を集める', ids:['evfe1','evfe2','evfe3','evfe4'] },
    { fam:'精霊の輪を広げる', ids:['evru1','evru2','evru3','evru4'] },
    { fam:'恵みの器を満たす', ids:['evbo1','evbo2','evbo3','evbo4'] }
  ];
  /* beta.16 thin-and-wide channels: the environment families'
     repeatable bonuses no longer land on their layer's production
     alone — each completion's ladder value is shared thinly across
     ALL of the layer's benefit channels, so the whole layer is
     gradually set in order. The production share keeps banking
     into vine2.layerLog (the production channel's authoritative
     store, exactly as beta.14 left it); every other channel banks
     into vine2.chan[layer][id] as a plain permanent accumulation,
     read at the SAME aggregation point the layer passives and the
     equipment properties already feed (never a new formula).
     kind: 'mult' channels are applied as a (1 + acc) factor at
     their site (the dig growth/quest property idiom) and bank
     the bounded share conversion per share (alpha.145:
     vine2ChanConv — the raw 10^share - 1 passed through a
     rational soft cap, never more than the cap per
     completion); 'add' channels bank the same value
     into an existing (1 + 0.05n)-style additive frame; 'steps'
     banked share / LEGACY_SOIL_LOG_PER_STEP as extra soil steps until
     alpha.132 retired the channel's EFFECT (the soil rebuild):
     the def entry stays so sanitizeVine2 keeps carrying the
     stored value — it is inert now and converts to humus credit
     in the humus flight — while new env-reward shares for it are
     redirected into the soil 'time' channel (see
     vine2ApplyEnvReward). Capacity / count stats (hive
     counts, frame caps, job-bird counts) are deliberately NOT
     channels: they stay the province of main / one-time rewards.
     This table lives beside the sanitizer because sanitizeVine2
     coerces vine2.chan against it, long before the vine2 section
     proper. ALL increments are PROVISIONAL (beta.16 first pass). */
  var VINE2_CHAN_DEFS = {
    flower: [
      { id:'bloom',   kind:'mult',  name:'開花の供給量' }
    ],
    bee: [
      { id:'grow',    kind:'mult',  name:'増殖' },
      { id:'poll',    kind:'mult',  name:'受粉速度' },
      { id:'honey',   kind:'mult',  name:'蜂蜜生産速度' },
      { id:'hbuff',   kind:'mult',  name:'蜂蜜の加護獲得倍率' }
    ],
    bird: [
      { id:'work',    kind:'mult',  name:'さえずり・種運び' },
      { id:'breed',   kind:'mult',  name:'増殖の間隔短縮' },
      { id:'craft',   kind:'add',   name:'特化作成の効率' },
      { id:'improve', kind:'add',   name:'品種改良の効率' }
    ],
    seed: [
      { id:'gain',    kind:'mult',  name:'種の獲得' },
      { id:'passive', kind:'mult',  name:'収穫パッシブの獲得' }
    ],
    soil: [
      { id:'steps',   kind:'steps', name:'追加段数（廃止・保管中）' },
      { id:'time',    kind:'mult',  name:'成長速度・成熟時間' }
    ]
  };
  /* alpha.82 (numeric-core Phase 2, vine2 flight): growth is a
     BigNumber { m, e } now, not a plain double. The log shelves
     (cycleLog / layerLog / envLog) and tapBank keep their shapes —
     they are Phase 3 / out-of-scope respectively. */
  function defaultVine2(){ return { v:3, growth:{ m:0, e:0 }, quests:{}, frames:{}, skills:{}, pendingSkill:null, bonusSkill:null, milestonesHit:0, envLog:0, layerLog:{ flower:0, bee:0, bird:0, seed:0, soil:0 }, chan:{ flower:{ bloom:0 }, bee:{ grow:0, poll:0, honey:0, hbuff:0 }, bird:{ work:0, breed:0, craft:0, improve:0 }, seed:{ gain:0, passive:0 }, soil:{ steps:0, time:0 } }, collapsed:{}, selfPow:0, questPow:0, retPow:0, rewardPow:0, eventPower:0, evtBoost:{ dew:0, bloom:0, song:0, sign:0, soil:0, fever:0, rush:0, bonus:0 }, oqFlags:{}, parallelBonus:0, tapBank:0, lastSeg:0, evtBuff:null, evtTimer:0, evtNext:0, evtHistory:[], cycleLog:0, cycleLogCyc:0, cycleTurns:0 }; }
  function sanitizeVine2(src, segNow){
    var v2 = defaultVine2();
    var segN = Number(segNow) || 0;
    if(!src || typeof src !== 'object'){ v2.tapBank = segN * 0.03; v2.lastSeg = segN; return v2; }
    ['envLog','selfPow','questPow','retPow','rewardPow','cycleLog'].forEach(function(k){ var v = Number(src[k]); if(isFinite(v) && v > 0) v2[k] = v; });
    /* alpha.82: growth rides the one-way BN conversion
       (vine2StockBN) instead of the numeric coercion above — old
       double saves and new { m, e } saves both land on the same
       BN value, and a null / broken growth (the Tsugumi extreme
       save exports it as null) lands on BN zero. */
    v2.growth = vine2StockBN(src.growth);
    /* beta.19: rewardPow (the repeat-quest reward multiplier's
       raw stack, banked by 陽だまりへ伸びる) rides the same
       never-throw positive read above — a pre-beta.19 save has
       none and starts from 0; what older saves already banked in
       selfPow is kept exactly as stored. evtBoost (the named-event
       boosts banked by the event-direction families) reads the
       same way per key: missing or broken keys start from 0. */
    if(src.evtBoost && typeof src.evtBoost === 'object'){
      ['dew','bloom','song','sign','soil','fever','rush','bonus'].forEach(function(k){ var v = Number(src.evtBoost[k]); if(isFinite(v) && v > 0) v2.evtBoost[k] = v; });
    }
    /* beta.14: the per-layer environment accumulation (layerLog)
       and the quest-panel collapse state (collapsed) ride the same
       never-throw coercion — a missing or broken layerLog starts
       from zeroes, a missing or broken collapsed map means every
       section is expanded. The generic envLog above is untouched:
       what older saves already banked there stays there, and only
       new completions route into the layers. */
    if(src.layerLog && typeof src.layerLog === 'object'){
      ['flower','bee','bird','seed','soil'].forEach(function(k){ var v = Number(src.layerLog[k]); if(isFinite(v) && v > 0) v2.layerLog[k] = v; });
    }
    /* beta.16: the thin-and-wide channel accumulations ride the
       same never-throw coercion — only the channel ids the defs
       table knows are read, each as a positive finite number;
       a missing or broken chan map starts every channel from 0.
       layerLog banked up to beta.15 is kept exactly as stored
       above (no retroactive re-split): only completions from
       beta.16 on spread thinly. */
    if(src.chan && typeof src.chan === 'object'){
      for(var lk in VINE2_CHAN_DEFS){
        var srcLayer = src.chan[lk];
        if(!srcLayer || typeof srcLayer !== 'object') continue;
        VINE2_CHAN_DEFS[lk].forEach(function(cd){ var v = Number(srcLayer[cd.id]); if(isFinite(v) && v > 0) v2.chan[lk][cd.id] = v; });
      }
    }
    if(src.collapsed && typeof src.collapsed === 'object'){
      for(var ck in src.collapsed){ if(typeof ck === 'string' && ck && src.collapsed[ck]) v2.collapsed[ck] = true; }
    }
    /* beta.52 (audit B1): the isFinite guard matters here too —
       Math.floor(Infinity) is Infinity and would pass the v > 0
       check, so a tampered 1e999 in JSON (which parses to
       Infinity) must fall to the default 0 like any broken value. */
    ['eventPower','milestonesHit','parallelBonus','cycleTurns'].forEach(function(k){ var v = Math.floor(Number(src[k]) || 0); if(isFinite(v) && v > 0) v2[k] = v; });
    if(src.quests && typeof src.quests === 'object'){
      var rawQ = [], pctQ = [];
      for(var qid in src.quests){
        var qs = src.quests[qid];
        if(!qs || typeof qs !== 'object') continue;
        var st = (qs.st === 'prog' || qs.st === 'done') ? qs.st : 'avail';
        /* beta.7-era saves keyed the six starter repeatables with
           an rq_ prefix (rq_env1 etc.); STAGE 2 aligns the ids with
           the design names (env1 etc.), so migrate those keys and
           keep their completion counts. */
        var qid2 = qid.indexOf('rq_') === 0 ? qid.slice(3) : qid;
        /* beta.52 (audit B1): count takes the same finite
           guard as every other numeric field here — Number(x) || 0
           lets Infinity through (JSON 1e999 parses to Infinity).
           alpha.91: prog rides the one-way BN conversion
           (questProgBN) instead — a pre-alpha.91 plain number
           converts at equal value, and the beta.52 hazard (a
           non-finite prog resolving the roots1 requirement to
           Infinity) lands on BN zero, the old fall-to-0. */
        var countN = Math.floor(Number(qs.count) || 0); if(!isFinite(countN) || countN < 0) countN = 0;
        var entry = { st: st, prog: questProgBN(qs.prog), w: 1, on: (typeof qs.on === 'boolean') ? qs.on : (st === 'prog'), count: countN, cd: 0, autoTried: (qs.autoTried === true) };
        /* legacy repeat-cooldown value: beta.11 removed the
           cooldown, so any value stored by an older save is
           dropped here (entry.cd stays 0) and can never hold a
           quest back; prog and count are kept exactly as stored */
        /* Weight (beta.13): a current save stores the integer
           weight directly (w) and it wins as-is (min 1). Older
           saves stored a percentage split (pct, beta.10–beta.12)
           or, older still, absolute strand allocations (alloc,
           beta.7–beta.9); both are collected here — checked or
           not, every stored value — and converted to weights
           below, so the effective split survives the change of
           scheme. A quest with no usable stored value keeps the
           default weight 1. */
        var wv = Number(qs.w);
        if(isFinite(wv)) entry.w = Math.max(1, Math.round(wv));
        else {
          var pv = Number(qs.pct);
          if(isFinite(pv)) pctQ.push({ id: qid2, val: pv });
          else { var av = Math.max(0, Number(qs.alloc) || 0); if(av > 0) rawQ.push({ id: qid2, alloc: av }); }
        }
        v2.quests[qid2] = entry;
      }
      /* Weight migration (beta.13): convert a stored split into
         small integer weights — round each value to an integer,
         then divide them all by their greatest common divisor
         (75:25 -> 3:1, 60:30:10 -> 6:3:1, 50:50 -> 1:1), so the
         effective shares are unchanged within rounding. Values
         that are 0, missing or broken become weight 1 (the
         minimum weight), and an all-zero split becomes all 1s.
         The percentage pool and the older absolute-allocation
         pool are normalised separately, each within its own
         scale. Every value was coerced above, so a broken split
         can never throw here. */
      var gcd2 = function(a, b){ a = Math.abs(a); b = Math.abs(b); while(b){ var t = a % b; a = b; b = t; } return a; };
      var applyWeights = function(list, getVal){
        if(!list.length) return;
        var ints = list.map(function(r){ var v = Math.round(getVal(r)); return (isFinite(v) && v > 0) ? v : 0; });
        var g = 0; ints.forEach(function(v){ if(v > 0) g = gcd2(g, v); });
        list.forEach(function(r, i){ var e = v2.quests[r.id]; if(e) e.w = (ints[i] > 0 && g > 0) ? Math.max(1, Math.round(ints[i] / g)) : 1; });
      };
      applyWeights(pctQ, function(r){ return r.val; });
      applyWeights(rawQ, function(r){ return r.alloc; });
      /* beta.11 migration: the main quest's auto-check is now a
         one-time service spent at the moment the quest becomes
         available. A pre-beta.11 save carries no boolean
         autoTried on its quest entries, and its current main
         became available in the past — so treat that one quest's
         attempt as already spent, WITHOUT touching its check
         state, prog or count (the load must never re-check it).
         Later mains keep autoTried:false: their own unlock
         moment still gets its single attempt. A current main
         with no stored entry was never materialised (the phase
         has not begun in that save), so nothing is marked and
         mq1's phase-start attempt stays intact. */
      if(typeof VINE_QUESTS !== 'undefined' && VINE_QUESTS){
        for(var mi = 0; mi < VINE_QUESTS.length; mi++){
          var mq = VINE_QUESTS[mi];
          if(mq.kind !== 'main') continue;
          var me = v2.quests[mq.id];
          if(me && me.st === 'done') continue;
          /* first non-done main with a stored entry = current main */
          if(me){
            var rawMq = src.quests[mq.id];
            if(!rawMq || typeof rawMq !== 'object' || typeof rawMq.autoTried !== 'boolean') me.autoTried = true;
          }
          break;
        }
      }
    }
    /* alpha.215 migration: the cycleLog split. Before this
       build the capstone's grants banked into the same single
       cycleLog total as MQ15's one-time +10, at the old rate
       of exactly +1 per completion with the reward multiplier
       exempt — so the cycle-derived part of a stored total is
       EXACTLY the capstone's completion count, and the split
       is lossless. A save that already carries cycleLogCyc
       (this build or later) stores the two buckets separately
       and is read as-is; the field's presence is the marker,
       which makes the migration idempotent. The capstone's
       count rides the sanitised quest entry above (finite-
       guarded like every other field here). */
    if(src && typeof src === 'object' && 'cycleLogCyc' in src){
      var ccv = Number(src.cycleLogCyc);
      if(isFinite(ccv) && ccv > 0) v2.cycleLogCyc = ccv;
    }else{
      var cycEntry = v2.quests && v2.quests.cycle1;
      var cycPart = Math.min(v2.cycleLog || 0, (cycEntry && cycEntry.count) || 0);
      if(cycPart > 0){
        v2.cycleLogCyc = cycPart;
        v2.cycleLog = (v2.cycleLog || 0) - cycPart;
      }
    }
    /* beta.21 questPow family merge: 節を増やして手を増やす
       (selfn1-4) is folded into 風を掴んで速く巡る (selfw1-4).
       Both families banked the identical questPow ladder, so the
       merge changes no balance: vine2.questPow itself was read
       as-is above and is NOT touched — rewards already paid stay
       paid exactly once, and nothing is re-granted here. Only
       the records move, per tier (same tier number to same tier
       number; the two ladders' reqs are identical):
       - completion counts are SUMMED into the surviving tier
         (a record merge only — no completion is replayed, so no
         reward can be paid twice);
       - in-progress prog keeps the LARGER of the two values, so
         no work is lost and no work is double-counted either;
       - the frame: if the surviving family has no usable stored
         frame, the removed family's frame (on / tier / w) is
         adopted as-is; if both have one and only the removed
         family's was checked, its on / tier / w carries over, so
         an active assignment never silently stops. If both were
         checked, the surviving family's own frame wins.
       The selfn quest entries are then dropped, so a re-save no
       longer carries them. Runs before the frame derivation
       below, which therefore sees only the merged state. */
    (function(){
      var wIds = ['selfw1','selfw2','selfw3','selfw4'];
      var nIds = ['selfn1','selfn2','selfn3','selfn4'];
      for(var qi = 0; qi < 4; qi++){
        var nq = v2.quests[nIds[qi]];
        if(!nq) continue;
        var wq = v2.quests[wIds[qi]];
        var created = !wq;
        if(created){ wq = { st:'avail', prog:0, w:1, on:false, count:0, cd:0, autoTried:false }; v2.quests[wIds[qi]] = wq; }
        wq.count = (wq.count || 0) + (nq.count || 0);
        /* alpha.91: prog is a BN — the larger-wins comparison
           is a BN comparison now (a plain > on { m, e } objects
           would silently never fire) */
        if(bnCmp(toBN(nq.prog), toBN(wq.prog)) > 0) wq.prog = nq.prog;
        if(nq.st === 'prog' && wq.st === 'avail') wq.st = 'prog';
        /* a tier that was checked on either side stays checked
           (the frame normalisation below re-derives the final
           on flags from the merged frame anyway), and a tier
           entry created by this merge inherits the removed
           tier's stored weight, so legacy per-tier saves keep
           their split. */
        if(nq.on) wq.on = true;
        if(created) wq.w = Math.max(1, Math.round(Number(nq.w) || 1));
        delete v2.quests[nIds[qi]];
      }
      if(src.frames && typeof src.frames === 'object'){
        var nFr = src.frames['節を増やして手を増やす'];
        var wFr = src.frames['風を掴んで速く巡る'];
        var nOk = !!(nFr && typeof nFr === 'object');
        var wOk = !!(wFr && typeof wFr === 'object');
        if(nOk && !wOk){
          src.frames['風を掴んで速く巡る'] = { on: nFr.on === true, tier: nFr.tier, w: nFr.w };
        }else if(nOk && wOk && nFr.on === true && wFr.on !== true){
          src.frames['風を掴んで速く巡る'] = { on: true, tier: nFr.tier, w: nFr.w };
        }
        if(nOk) delete src.frames['節を増やして手を増やす'];
      }
    })();
    /* beta.15 family frames: vine2.frames is the authoritative
       store for each repeatable family's check state, selected
       load (tier) and weight. A current save carries frames and
       they are read as-is (coerced, never throwing). A legacy
       save has none, so each frame is DERIVED from the per-tier
       quest states parsed above:
       - if any tier of the family was checked, the frame is
         checked, its load is the HIGHEST checked tier, and its
         weight is that tier's stored weight;
       - otherwise the frame is unchecked, its load is the
         highest tier that still holds progress (prog > 0 or
         count > 0), falling back to tier I, and its weight is
         that tier's stored weight (default 1).
       Per-tier prog / count are never rewritten by the
       derivation. A derived load may name a tier that is still
       locked by the tier gates: the load is kept as selected
       and the frame simply does not advance until it opens
       (the beta.11 rule — records kept, progress paused).
       Finally the per-tier on flags are normalised to the
       frame, so the saved shape is consistent: only the
       selected tier may carry on:true, and it does exactly
       while the frame is checked. */
    var srcFrames = (src.frames && typeof src.frames === 'object') ? src.frames : null;
    VINE2_FAM_DEFS.forEach(function(fd){
      var entries = fd.ids.map(function(qid){ return v2.quests[qid] || null; });
      var fr = null;
      var rawFr = srcFrames ? srcFrames[fd.fam] : null;
      if(rawFr && typeof rawFr === 'object'){
        var rt = Math.floor(Number(rawFr.tier) || 0);
        var rw = Math.round(Number(rawFr.w) || 0);
        fr = { on: rawFr.on === true, tier: (rt >= 1 && rt <= 4) ? rt : 1, w: (isFinite(rw) && rw >= 1) ? rw : 1 };
      }else{
        var hiChecked = 0, hiProg = 0;
        entries.forEach(function(e, i){
          if(!e) return;
          if(e.st === 'prog' && e.on) hiChecked = i + 1;
          /* alpha.91: prog is a BN — "holds progress" is a BN
             comparison now, not a plain > on an object */
          if(bnCmp(toBN(e.prog), BN_ZERO) > 0 || (e.count || 0) > 0) hiProg = i + 1;
        });
        if(hiChecked > 0){
          fr = { on: true, tier: hiChecked, w: Math.max(1, Math.round(entries[hiChecked - 1].w || 1)) };
        }else{
          var lt = hiProg > 0 ? hiProg : 1;
          fr = { on: false, tier: lt, w: entries[lt - 1] ? Math.max(1, Math.round(entries[lt - 1].w || 1)) : 1 };
        }
      }
      v2.frames[fd.fam] = fr;
      entries.forEach(function(e, i){
        var isSel = (i + 1 === fr.tier);
        if(isSel && fr.on){
          if(!e){ e = { st:'prog', prog:0, w:1, on:true, count:0, cd:0, autoTried:false }; v2.quests[fd.ids[i]] = e; }
          else { e.st = 'prog'; e.on = true; }
        }else if(e){
          e.on = false;
        }
      });
    });
    if(src.skills && typeof src.skills === 'object'){ for(var sk in src.skills){ if(src.skills[sk]) v2.skills[sk] = true; } }
    if(Array.isArray(src.pendingSkill)) v2.pendingSkill = src.pendingSkill.filter(function(x){ return typeof x === 'string'; });
    if(Array.isArray(src.bonusSkill)) v2.bonusSkill = src.bonusSkill.filter(function(x){ return typeof x === 'string'; });
    /* STAGE 2 event state: the timed buff, the tick-driven event
       timer and the recent-event history all default in here, so a
       beta.7-era vine2 (v:1, no event fields) loads untouched. */
    if(src.evtBuff && typeof src.evtBuff === 'object'){
      var ebk = src.evtBuff.kind, ebm = Number(src.evtBuff.mult), ebu = Number(src.evtBuff.until);
      if((ebk === 'prod' || ebk === 'growth' || ebk === 'quest') && isFinite(ebm) && ebm > 1 && isFinite(ebu) && ebu > 0)
        v2.evtBuff = { kind: ebk, mult: ebm, until: ebu };
    }
    var et = Number(src.evtTimer); if(isFinite(et) && et > 0) v2.evtTimer = et;
    var en = Number(src.evtNext); if(isFinite(en) && en > 0) v2.evtNext = en;
    if(Array.isArray(src.evtHistory)){
      v2.evtHistory = src.evtHistory.filter(function(h){ return h && typeof h === 'object' && typeof h.text === 'string'; }).slice(0, 5)
        .map(function(h){ return { kind: String(h.kind || ''), text: h.text }; });
    }
    if(src.oqFlags && typeof src.oqFlags === 'object'){ for(var fk in src.oqFlags){ if(src.oqFlags[fk]) v2.oqFlags[fk] = true; } }
    var tb = Number(src.tapBank);
    v2.tapBank = (isFinite(tb) && tb >= 0) ? tb : segN * 0.03;
    var ls = Number(src.lastSeg);
    v2.lastSeg = (isFinite(ls) && ls >= 0) ? ls : segN;
    return v2;
  }
  /* dig （発掘・装備， STAGE 3): permanent state for the roots'
     excavation and the amber/fossil equipment it digs up. Follows
     the defaultVine2/sanitizeVine2 pattern exactly: start from
     defaults, coerce and clamp, never throw on garbage. Property
     VALUES are never stored on an item — only property ids; every
     value is computed from the item's level (see digPropValue), so
     rarity can never affect a value. Equipment, inventory and
     points are permanent: ascension never touches state.dig. */
  /* alpha.90: prog is a BN { m, e } (see digProgBN below), so
     the default carries the BN zero shape, like the bee / bird
     stock defaults. */
  function defaultDig(){ return { v:1, tier:1, depth:1, prog:{ m:0, e:0 }, items:[], equipped:[], points:0, slotsBonus:0, totalFound:0, totalDug:0, tierFollow:false, spAssign:'', autoFilter: defaultDigFilter() }; }
  /* beta.55: the equipment filter shape, shared by the three
     filter systems (display / bulk-select / auto-dismantle).
     Only the auto-dismantle rule is stored (on state.dig, via
     defaultDig / sanitizeDig); the display and bulk-select
     systems keep their own copies in session memory (29-dig) —
     the STATES are separate by decision, the shape, the
     sanitizer and the matcher are one. A category participates
     only when its On flag is set AND it carries a selection.
     Matching is OR within a category and AND across categories,
     except the property category, which is a stacking AND: the
     item must hold at least the requested COUNT of each
     requested property type (multiset inclusion). beta.62: the
     property category's join is selectable per filter system —
     propsMode 'and' (the default; the multiset inclusion above)
     or 'or' (any ONE requested property type held at its
     requested count is enough). The mode rides the shared
     shape, so it is stored with the auto-dismantle rule and
     session-only with the other two systems, and a filter that
     carries no mode (every save written before beta.62)
     sanitises to 'and' — the pre-beta.62 behaviour, exactly.
     beta.66: the shape also carries a polarity — 'match' (the
     default; the system's action lands on the items that match,
     which is the pre-beta.66 behaviour in all three systems) or
     'except' (the action lands on everything that does NOT
     match). The editor names the two sides per system, in each
     system's own reading: for display and bulk-select the match
     side is the whitelist and the except side the blacklist;
     for auto-dismantle the match side is the blacklist (the
     dismantle list) and the except side the whitelist (the
     keep list — matches stay, everything else converts). A
     filter with no active condition is inactive in BOTH
     polarities (digFilterPicks in 29-dig enforces it), so an
     empty keep list can never dismantle the whole intake and
     an empty blacklist can never select everything. A filter
     carrying no polarity (every save written before beta.66)
     sanitises to 'match' — the old behaviour, exactly.
     sanitizeDigFilter is the load-side half of the
     numeric-input robustness rule: anything uninterpretable is
     dropped, every number is finite and range-clamped, so no
     NaN / Infinity can ever ride into logic or a save through
     a filter. */
  function defaultDigFilter(){ return { rarityOn:false, rarities:[], levelOn:false, levelDir:'le', levelVal:10, catsOn:false, cats:[], propsOn:false, props:{}, propsMode:'and', polarity:'match' }; }
  function sanitizeDigFilter(src){
    var f = defaultDigFilter();
    if(!src || typeof src !== 'object') return f;
    f.rarityOn = !!src.rarityOn;
    if(Array.isArray(src.rarities)){
      var seenR = {};
      src.rarities.forEach(function(r){ var n = Math.floor(Number(r)); if(isFinite(n) && n >= 0 && n <= 4 && !seenR[n]){ seenR[n] = true; f.rarities.push(n); } });
      f.rarities.sort(function(a, b){ return a - b; });
    }
    f.levelOn = !!src.levelOn;
    f.levelDir = (src.levelDir === 'ge') ? 'ge' : 'le';
    var lv = Number(src.levelVal);
    f.levelVal = (isFinite(lv) && lv >= 1) ? Math.min(1000000, Math.floor(lv)) : 10;
    f.catsOn = !!src.catsOn;
    if(Array.isArray(src.cats)){
      var seenC = {};
      src.cats.forEach(function(k){
        if(typeof k !== 'string' || seenC[k]) return;
        var parts = k.split(':');
        if(parts.length === 2 && DIG_CAT_DEFS[parts[0]] && DIG_CAT_DEFS[parts[0]][parts[1]]){ seenC[k] = true; f.cats.push(k); }
      });
    }
    f.propsOn = !!src.propsOn;
    if(src.props && typeof src.props === 'object'){
      DIG_PROP_IDS.forEach(function(p){
        var n = Math.floor(Number(src.props[p]));
        if(isFinite(n) && n >= 1) f.props[p] = Math.min(5, n);
      });
    }
    /* beta.62: anything but the literal 'or' reads as 'and',
       so mode-less legacy filters keep the old join exactly */
    f.propsMode = (src.propsMode === 'or') ? 'or' : 'and';
    /* beta.66: anything but the literal 'except' reads as
       'match', so polarity-less legacy filters keep the old
       action-on-matches behaviour exactly */
    f.polarity = (src.polarity === 'except') ? 'except' : 'match';
    return f;
  }
  /* alpha.90: the one-way BN conversion for the survey
     progress, in the birdStockBN mould — a { m, e } object
     (new format) is normalised through toBN, a plain number
     (every save up to alpha.88, production v3.11.2 included)
     converts through bnFromNumber at equal value, and null /
     missing / negative / non-finite lands on BN zero. The
     null case is real: in production the progress itself had
     overflowed to Infinity (the vine2 strand count it accrues
     from was infinite there), and JSON writes Infinity as
     null — that "progress" was never a quantity, so zero is
     the honest landing, exactly as with the bird stocks. */
  function digProgBN(v){
    if(v && typeof v === 'object'){
      if(typeof v.m === 'number' && isFinite(v.m) && v.m > 0 && isFinite(Number(v.e))) return toBN(v);
      return { m:0, e:0 };
    }
    var n = Number(v);
    if(isFinite(n) && n > 0) return bnFromNumber(n);
    return { m:0, e:0 };
  }
  /* alpha.91: the same one-way BN conversion for vine2 quest
     progress, which became a BN stock when the strand count was
     uncapped (the work allocation distributes BN strands, so
     the stock they accumulate into had to leave the double
     domain with them). A stored { m, e } (alpha.91 and later)
     is normalised through toBN; a plain number (every earlier
     save) converts at equal value; null / missing / negative /
     non-finite lands on BN zero — the beta.52 guard's landing,
     kept: a JSON 1e999 prog parses to Infinity, and an infinite
     progress once made the dynamic roots1 requirement resolve
     to Infinity and bricked the quest for that save. */
  function questProgBN(v){
    if(v && typeof v === 'object'){
      if(typeof v.m === 'number' && isFinite(v.m) && v.m > 0 && isFinite(Number(v.e))) return toBN(v);
      return { m:0, e:0 };
    }
    var n = Number(v);
    if(isFinite(n) && n > 0) return bnFromNumber(n);
    return { m:0, e:0 };
  }
  function sanitizeDig(src, host){
    var d = defaultDig();
    if(!src || typeof src !== 'object') return d;
    var hv2 = (host && host.vine2 && typeof host.vine2 === 'object') ? host.vine2 : null;
    /* beta.51: depth is a single counter now. Its sanitized
       value is the MAX of the stored counter and the legacy
       derivation (1 + depth2 + depth3, the old flags counting
       +1 each — the reached depth of an old save is preserved
       exactly, max 3). Taking the max makes the fold one-way
       and idempotent: the flags stay set in vine2 forever, but
       once the counter has absorbed them (or grown past them
       through depth rewards) they can never add themselves a
       second time, and the counter can never shrink below what
       the flags prove was reached.
       alpha.91: the ceiling moved from 100000 to 1e15. The old
       ceiling had stopped being a pure corruption guard — a
       real player's depth (102617) crossed it and was silently
       rewritten to 100000 on every load. Depth grows +1 per
       repeatable completion priced from 1.35e9 x (n + 1) work,
       so 1e15 completions is not a reachable quantity; the
       guard keeps only its corruption job (a tampered or
       non-finite value still lands finite) and never touches a
       value real play can produce. The tier UI is a stepper
       plus a numeric input — nothing renders per-tier — so no
       render loop depends on the bound. */
    var flagDepth = 1 + ((hv2 && hv2.oqFlags && hv2.oqFlags.depth2) ? 1 : 0) + ((hv2 && hv2.oqFlags && hv2.oqFlags.depth3) ? 1 : 0);
    var storedDepth = Math.floor(Number(src.depth) || 0);
    d.depth = Math.min(1e15, Math.max(flagDepth, storedDepth >= 1 ? storedDepth : 1));
    var tierMax = d.depth;
    var t = Math.floor(Number(src.tier) || 0);
    d.tier = Math.min(Math.max(1, t || 1), tierMax);
    /* beta.72: the deepest-follow preference. Only the literal
       true survives; the flag alone never activates the follow —
       digFollowUnlocked (the dig_t100 achievement) gates every
       application, so an imported flag without the achievement
       behind it is inert. */
    if(src.tierFollow === true) d.tierFollow = true;
    /* alpha.161: the dig specialized-kind supply assignment
       (spAssign). Only one of the four dig kind keys survives;
       anything else — including every save written before
       alpha.161, which carries no such field — sanitises to
       '' (unassigned), and unassigned is exactly the
       pre-alpha.161 behaviour: no supply flows. */
    if(typeof src.spAssign === 'string' && typeof spKindDef === 'function'){
      var askd = spKindDef(src.spAssign);
      if(askd && askd.type === 'dig') d.spAssign = src.spAssign;
    }
    d.prog = digProgBN(src.prog);
    ['points','slotsBonus','totalFound','totalDug'].forEach(function(k){ var v = Math.floor(Number(src[k]) || 0); if(v > 0) d[k] = v; });
    if(Array.isArray(src.items)){
      /* beta.52 (audit B2): uids must stay unique — digItemByUid
         resolves first-wins, so a duplicated uid left the later
         item unreachable (un-equippable, and un-dismantlable
         while the first copy reads as equipped). First copy
         wins and later duplicates are dropped here, which keeps
         every equipped reference pointing at the same item it
         pointed at before. */
      var seenUid = {};
      src.items.forEach(function(it){
        if(!it || typeof it !== 'object') return;
        var mat = (it.mat === 'amber' || it.mat === 'fossil') ? it.mat : null;
        if(!mat) return;
        var cat = (typeof it.cat === 'string' && DIG_CAT_DEFS[mat] && DIG_CAT_DEFS[mat][it.cat]) ? it.cat : null;
        if(!cat) return;
        var level = Math.floor(Number(it.level) || 0);
        if(!(level >= 1) || !isFinite(level)) level = 1;
        /* beta.68: no upper clamp on level. Depth has been
           unbounded since beta.51, so Lv1000+ items are
           legitimate; the old 999 ceiling was a fixed-tier-era
           corruption guard that had started silently rewriting
           real items on every load. Validity only: a level that
           is not a positive finite integer still falls to 1. */
        var rarity = Math.floor(Number(it.rarity) || 0);
        if(rarity < 0) rarity = 0;
        if(rarity > 4) rarity = 4;
        var need = rarity + 1;
        var props = [];
        if(Array.isArray(it.props)){
          it.props.forEach(function(p){ if(typeof p === 'string' && DIG_PROP_SET[p] && props.length < need) props.push(p); });
        }
        while(props.length < need) props.push(digRollProp(mat, cat));
        var uid = (typeof it.uid === 'string' && it.uid) ? it.uid : digNewUid();
        if(seenUid[uid]){
          if(typeof it.uid === 'string' && it.uid) return;
          uid = digNewUid();
          if(seenUid[uid]) return;
        }
        seenUid[uid] = true;
        /* beta.55: the protection (lock) flag rides on the item
           itself and is kept only when literally true, so an
           unprotected item's stored shape is unchanged */
        var kept = { uid: uid, mat: mat, cat: cat, level: level, rarity: rarity, props: props };
        if(it.lock === true) kept.lock = true;
        d.items.push(kept);
      });
    }
    if(Array.isArray(src.equipped)){
      var byUid = {};
      d.items.forEach(function(it){ byUid[it.uid] = true; });
      var seen = {};
      src.equipped.forEach(function(u){
        if(typeof u === 'string' && byUid[u] && !seen[u]){ seen[u] = true; d.equipped.push(u); }
      });
    }
    /* trim the equipped list to the slot max derivable from the
       host save (mq7 / mq10 completion + the saved slotsBonus) */
    var hq = (hv2 && hv2.quests && typeof hv2.quests === 'object') ? hv2.quests : {};
    var slotMax = 1 + ((hq.mq7 && hq.mq7.st === 'done') ? 1 : 0) + ((hq.mq10 && hq.mq10.st === 'done') ? 1 : 0) + d.slotsBonus;
    if(d.equipped.length > slotMax) d.equipped.length = Math.max(0, slotMax);
    /* beta.55: the standing auto-dismantle rule (beta.56 uses
       it at find time). Always materialised, always sanitized,
       so a save written before the rule existed loads with the
       empty (never-matching) filter. */
    d.autoFilter = sanitizeDigFilter(src.autoFilter);
    return d;
  }
  function sanitizeSoil(src){
    var s = defaultSoil();
    if(!src || typeof src !== 'object') return s;
    s.started = !!src.started;
    var lv = Number(src.level), fr = Number(src.frac);
    if(isFinite(lv) && lv > 0) s.level = Math.floor(lv);
    if(isFinite(fr) && fr > 0) s.frac = Math.min(fr, 1e9);
    /* alpha.132: the peak (deepest level ever reached) rides the
       soil state; pre-alpha.132 saves have no field and start at
       the current level via migrateSoilV1 below. The peak never
       reads below the current level. */
    var pk = Number(src.peak);
    if(isFinite(pk) && pk > 0) s.peak = Math.floor(pk);
    if(s.peak < s.level) s.peak = s.level;
    var la = Number(src.lastAt);
    if(isFinite(la) && la > 0) s.lastAt = la;
    /* alpha.133: the flight-1 migration's pre-grant record
       (migrateSoilV1 stashes it for migrateHumusV1's
       double-count adjustment). It only needs to survive until
       the humus migration consumes it, but carrying it costs
       nothing and keeps an interrupted load chain exact. */
    var pg = Number(src.preGrantLog);
    if(isFinite(pg) && pg > 0) s.preGrantLog = pg;
    return s;
  }
  function sanitizeHumus(src){
    var h = defaultHumus();
    if(!src || typeof src !== 'object') return h;
    var li = Number(src.litter), to = Number(src.total), la = Number(src.lastAt), co = Number(src.consumed);
    if(isFinite(li) && li > 0) h.litter = Math.min(li, 1e300);
    if(isFinite(to) && to > 0) h.total = Math.min(to, 1e300);
    if(isFinite(co) && co > 0) h.consumed = Math.min(co, 1e300);
    if(isFinite(la) && la > 0) h.lastAt = la;
    return h;
  }
  /* alpha.80 (numeric-core Phase 2, bird flight): the one-way
     BN conversion for the bird value stocks, the bee flight's
     beeStockBN shape — a { m, e } object (new format) is
     normalised through toBN, a plain number (old format,
     production v3.11.2 included) converts through bnFromNumber,
     and null / missing / negative / non-finite lands on BN
     zero (the Tsugumi extreme save exports song as null). */
  function birdStockBN(v){
    if(v && typeof v === 'object'){
      if(typeof v.m === 'number' && isFinite(v.m) && v.m > 0 && isFinite(Number(v.e))) return toBN(v);
      return { m:0, e:0 };
    }
    var n = Number(v);
    if(isFinite(n) && n > 0) return bnFromNumber(n);
    return { m:0, e:0 };
  }
  function sanitizeBird(src){
    var b = defaultBird();
    if(!src || typeof src !== 'object') return b;
    b.started = !!src.started;
    ['birds','carryAcc'].forEach(function(k){
      var v = Number(src[k]);
      if(isFinite(v) && v > 0) b[k] = v;
    });
    /* alpha.80: song / carried ride the one-way BN conversion
       instead of the numeric coercion above. carried keeps the
       old load-time floor semantics (the stored value was an
       integer count; in game it only ever grows by whole +1
       trips, so the floor is a no-op for well-formed saves of
       either format). */
    b.song = birdStockBN(src.song);
    b.carried = bnFloor(birdStockBN(src.carried));
    if(b.carryAcc > 1e9) b.carryAcc = 1e9;
    if(Array.isArray(src.groves)){
      /* groves are { t: seed type, u: expiry } — a grove grows the
         seed the bird carried. Older saves hold bare expiry
         timestamps: those groves carried the only seed kind that
         existed then, so they migrate to the 全増加の種 ('all')
         with their remaining time untouched. */
      src.groves.forEach(function(g){
        if(typeof g === 'number'){ if(isFinite(g) && g > 0) b.groves.push({ t:'all', u:g }); return; }
        if(g && typeof g === 'object'){
          var u = Number(g.u != null ? g.u : g.until);
          if(isFinite(u) && u > 0) b.groves.push({ t: seedTypeKnown(g.t) ? g.t : 'all', u: u });
        }
      });
    }
    return b;
  }
  /* alpha.81 (numeric-core Phase 2, vine flight): the one-way
     BN conversion for the vine value stocks, the bee/bird
     flights' shape — a { m, e } object (new format) is
     normalised through toBN, a plain number (old format,
     production v3.11.2 included) converts through bnFromNumber,
     and null / missing / negative / non-finite lands on BN
     zero (the Tsugumi extreme save exports all three as null). */
  function vineStockBN(v){
    if(v && typeof v === 'object'){
      if(typeof v.m === 'number' && isFinite(v.m) && v.m > 0 && isFinite(Number(v.e))) return toBN(v);
      return { m:0, e:0 };
    }
    var n = Number(v);
    if(isFinite(n) && n > 0) return bnFromNumber(n);
    return { m:0, e:0 };
  }
  /* alpha.82 (numeric-core Phase 2, vine2 flight): the one-way
     BN conversion for vine2.growth, the same shape as
     beeStockBN / birdStockBN / vineStockBN — a { m, e } object
     (new format) is normalised through toBN, a plain number (old
     format, production v3.11.2 included) converts through
     bnFromNumber, and null / missing / negative / non-finite
     lands on BN zero. */
  function vine2StockBN(v){
    if(v && typeof v === 'object'){
      if(typeof v.m === 'number' && isFinite(v.m) && v.m > 0 && isFinite(Number(v.e))) return toBN(v);
      return { m:0, e:0 };
    }
    var n = Number(v);
    if(isFinite(n) && n > 0) return bnFromNumber(n);
    return { m:0, e:0 };
  }
  /* alpha.83 (numeric-core Phase 2, clicks/flowers flight): the
     one-way BN conversion for the five counter stocks —
     state.clicks / stats.totalClicks / state.flowers /
     run.flowers / stats.totalFlowers — the same shape as
     beeStockBN / birdStockBN / vineStockBN / vine2StockBN: a
     { m, e } object (new format) is normalised through toBN, a
     plain number (old format, production v3.11.2 included)
     converts through bnFromNumber, and null / missing /
     negative / non-finite lands on BN zero. These counters wear
     the face of counts, but the bee auto-tap and the
     production-fed bloom stream pay them BN-scale gains (the
     Tsugumi save's clicks sit at 3.85e253), so the survey
     classifies them as (a) value quantities, not (c) integers.
     Applied in normalizeSave (07-save-load.js), beside the dew
     conversions — the top-level / run / stats fields have no
     per-object sanitizer of their own. */
  function counterStockBN(v){
    if(v && typeof v === 'object'){
      if(typeof v.m === 'number' && isFinite(v.m) && v.m > 0 && isFinite(Number(v.e))) return toBN(v);
      return { m:0, e:0 };
    }
    var n = Number(v);
    if(isFinite(n) && n > 0) return bnFromNumber(n);
    return { m:0, e:0 };
  }
  /* alpha.84 (numeric-core Phase 3, the log-shelf settlement):
     stats.maxRunDew — the lifetime record of a run's reach.
     Up to alpha.83 the record was kept as stats.maxRunLog, the
     log10 of the reached run.dew, in ONE plain double: a log
     kept that way loses significant digits as it grows (at
     L = 276,771 the double's ulp leaves only ~10 digits of the
     reached value). The record now keeps the reached VALUE
     itself as a BN { m, e } (stats.maxRunDew), and every reader
     derives the log through maxRunLogOf below. One-way load
     conversion (applied in normalizeSave, 07-save-load.js):
     a valid new-format maxRunDew object is normalised through
     toBN; otherwise an old-format numeric maxRunLog converts
     through bnFromLog10 — under that helper's contract a
     non-finite log is dropped to BN zero (counted), never
     clamped into a plausible amount. Anything else (missing /
     broken) lands on BN zero. After conversion the old
     maxRunLog key is deleted, so new saves never write it. */
  function maxRunStockBN(st){
    if(st && typeof st === 'object'){
      var b = st.maxRunDew;
      if(b && typeof b === 'object' && typeof b.m === 'number' && isFinite(b.m) && b.m > 0 && isFinite(Number(b.e))) return toBN(b);
      if(typeof st.maxRunLog === 'number') return bnFromLog10(st.maxRunLog);
    }
    return { m:0, e:0 };
  }
  /* The derived-log reader for the record above: every former
     stats.maxRunLog site reads through here. For a BN record
     the log is bnLog10(record), floored at 0 — the old double
     started at 0 and only ever rose past it (gainDew recorded
     rl only when it beat the stored value), so a record below
     1 (log < 0, reachable only from a hand-broken save) reads
     as 0 exactly as the old initial value did. A stats object
     that still carries only the legacy number (raw, not yet
     normalised) reads that number, as the old code did. */
  function maxRunLogOf(st){
    if(!st || typeof st !== 'object') return 0;
    var b = st.maxRunDew;
    if(b && typeof b === 'object'){
      var L = bnLog10(b);
      return (isFinite(L) && L > 0) ? L : 0;
    }
    var n = Number(st.maxRunLog);
    return isFinite(n) ? n : 0;
  }
  /* alpha.185: the play clocks start at the player's first
     dew-making tap — everything begins there. Until then a
     save accrues no play time at all: neither playSeconds /
     realPlaySeconds in the main loop nor the offlineSeconds
     the settlement adds, so all three clocks on the stats
     pane read 0 while the forest sits untouched. The trigger
     is stats.manualClicks: doClick (31-click.js) is its only
     writer and only real input reaches doClick, so opening
     the settings or moving between panes never starts the
     clocks. A save that already carries counted time under
     the old from-boot rule (either clock above 0 — including
     pre-alpha.107 saves whose manualClicks landed on zero
     with no retroactive credit) reads as started, so its
     clocks keep running exactly as before: nothing freezes,
     rewinds or double-counts. */
  function playClockStarted(st){
    if(!st || typeof st !== 'object') return false;
    if(bnCmp(st.manualClicks || BN_ZERO, BN_ZERO) > 0) return true;
    return (Number(st.playSeconds) || 0) > 0 || (Number(st.realPlaySeconds) || 0) > 0;
  }
  function sanitizeVine(src){
    var v0 = defaultVine();
    if(!src || typeof src !== 'object') return v0;
    v0.started = !!src.started;
    /* alpha.81: web / woven ride the one-way BN conversion
       instead of the numeric coercion. */
    v0.web = vineStockBN(src.web);
    v0.woven = vineStockBN(src.woven);
    /* beta.18: peak is the run's remembered high-water mark for
       the return acceleration. A stored positive finite peak is
       kept as-is; a missing or broken one is conservatively
       initialised from the CURRENT web only (never from woven —
       woven is a lifetime total, not a single run's reach, and
       must not inflate the mark). Existing web / woven values
       are never rewritten by this. alpha.81 keeps this rule
       exactly, in BN terms: the peak conversion below reads the
       ALREADY-CONVERTED web (v0.web), so the fallback is the
       converted current web and nothing else. */
    var pkBN = vineStockBN(src.peak);
    v0.peak = bnCmp(pkBN, BN_ZERO) > 0 ? pkBN : { m: v0.web.m, e: v0.web.e };
    return v0;
  }
  /* ---- bird phase state --------------------------------------
     A NEW top-level field, added with safe defaults only: old
     saves simply have no bphase and start from the empty shape
     below. It holds the per-individual bird jobs (parallel to
     the working-bird count — see syncBirdJobs), the per-type
     variety levels and improvement progress, the per-type
     stock of specialized （特化型） seeds, the specialized
     passive pool (spPassive) and the lifetime improvement
     total (impTotal) the 改良 achievements measure. Nothing in
     the pre-existing bird layer reads or writes this field,
     and ascension never resets it either (the one addition
     since v3.6.3: planted specialized株 hand their seed back
     into spStock as they return — jobs, levels and passives
     are never touched): the jobs reconcile against the
     working-bird count every tick, so a locked layer just
     leaves the job slots dormant until birds can work again.
     The jobs also ride in a dedicated backup save, reconciled
     at load like the bee and fruit gardens' — see
     reconcileBPhaseBackup. */
  function defaultBPhase(){ return { jobs: [], jobsTouchedAt: 0, levels: emptySeedStock(), vprog: emptySeedStock(), spStock: emptySeedStock(), spPassive: emptySeedStock(), spKinds: {}, spKindStock: {}, spKindPassive: {}, parkPool: {}, impTotal: 0 }; }
  /* alpha.212: the ceiling on one type's banked craft-park
     credit (see sanitizeBPhase). Real deposits arrive one
     interrupted cycle at a time — at most one base cycle
     (21600s) each — so 512 cycles' worth is far beyond any
     honest accumulation; the cap only fences hand-edited
     saves. */
  var PARK_POOL_CAP_SEC = 21600 * 512;
  function sanitizeBPhaseJob(j){
    var o = { job:'idle', type:'all', start:0, stopAfter:false, sp:false, spk:null, park:null };
    if(!j || typeof j !== 'object') return o;
    if(j.job === 'breed' || j.job === 'craft') o.job = j.job;
    if(seedTypeKnown(j.type)) o.type = j.type;
    var st = Number(j.start);
    if(isFinite(st) && st > 0) o.start = st;
    o.stopAfter = !!j.stopAfter;
    o.sp = !!j.sp; /* 増殖の対象が特化型かどうか（旧セーブには無いので false が既定） */
    /* alpha.211: the lane's parked craft （作成の預かり — the
       progress and paid material of a craft cycle interrupted
       by a work switch, kept so the player can resume it later
       without paying twice). Old saves have none, so null is
       the default. The type must be a craftable material (dig
       can never be one — tryStartCraft refuses it), and the
       banked elapsed seconds can never exceed one full base
       cycle, the longest a cycle can ever run.
       alpha.212: parks no longer LIVE on lanes — the parse
       above is kept only so sanitizeBPhase can fold a legacy
       lane park into the shared parkPool (and null the field);
       new saves always carry null here. */
    if(j.park && typeof j.park === 'object' && seedTypeKnown(j.park.type) && j.park.type !== 'dig'){
      var el = Number(j.park.elapsed);
      if(isFinite(el) && el > 0){
        var capSec = (typeof BPHASE !== 'undefined' && BPHASE.CRAFT_SECONDS) ? BPHASE.CRAFT_SECONDS : 21600;
        o.park = { type: j.park.type, elapsed: Math.min(el, capSec), stopAfter: !!j.park.stopAfter };
      }
    }
    /* alpha.148: the job's specialized-KIND target (craft always,
       breed when the target is specialized). Stored as the raw
       kind key; validity against the job's type is resolved at
       read time (spJobKindKey in 25-bird-phase), so a stale or
       foreign key degrades to the type's heir kind, never to a
       crash. */
    if(typeof j.spk === 'string' && j.spk) o.spk = j.spk;
    return o;
  }
  function sanitizeBPhase(src){
    var p = defaultBPhase();
    if(!src || typeof src !== 'object') return p;
    if(Array.isArray(src.jobs)){
      src.jobs.slice(0, 1024).forEach(function(j){ p.jobs.push(sanitizeBPhaseJob(j)); });
    }
    if(src.levels && typeof src.levels === 'object'){
      SEED_TYPE_IDS.forEach(function(id){
        var lv = Math.floor(Number(src.levels[id]) || 0);
        if(lv > 0) p.levels[id] = Math.min(lv, 1000000);
      });
    }
    if(src.vprog && typeof src.vprog === 'object'){
      SEED_TYPE_IDS.forEach(function(id){
        var vp = Number(src.vprog[id]);
        if(isFinite(vp) && vp > 0) p.vprog[id] = Math.min(vp, 1e12);
      });
    }
    if(src.spStock && typeof src.spStock === 'object'){
      SEED_TYPE_IDS.forEach(function(id){
        var sp = Math.floor(Number(src.spStock[id]) || 0);
        if(sp > 0) p.spStock[id] = Math.min(sp, 1000000);
      });
    }
    /* 特化パッシブ pt の専用プール（本実装で追加した新規サブ
       フィールド：旧セーブには無いので 0 から始まる）と、改良
       実績の指標になる生涯累計の改良 pt。どちらも転輪では
       消えない生涯側の値として、既存フィールドと同じ流儀で
       安全に復元する。 */
    if(src.spPassive && typeof src.spPassive === 'object'){
      SEED_TYPE_IDS.forEach(function(id){
        var pp = Number(src.spPassive[id]);
        if(isFinite(pp) && pp > 0) p.spPassive[id] = Math.min(pp, 1e12);
      });
    }
    /* alpha.148: the per-KIND specialized pools (the 32-kind
       model of 25-bird-phase): lifetime pt per kind in
       spKinds, specialized seed stock per kind in spKindStock.
       Keys are validated against SP_KIND_DEFS when it exists
       (it is declared in a later file; by the time sanitize
       runs at load, every file has been evaluated). Unknown
       keys are dropped, values capped like their per-type
       predecessors. 'all' has no kinds — its specialized pool
       stays in spPassive / spStock above, untouched. */
    if(typeof SP_KIND_DEFS !== 'undefined'){
      if(src.spKinds && typeof src.spKinds === 'object'){
        SP_KIND_DEFS.forEach(function(kd){
          var kv = Number(src.spKinds[kd.key]);
          if(isFinite(kv) && kv > 0) p.spKinds[kd.key] = Math.min(kv, 1e12);
        });
      }
      if(src.spKindStock && typeof src.spKindStock === 'object'){
        SP_KIND_DEFS.forEach(function(kd){
          var ks = Math.floor(Number(src.spKindStock[kd.key]) || 0);
          if(ks > 0) p.spKindStock[kd.key] = Math.min(ks, 1000000);
        });
      }
      /* alpha.155: the per-kind PASSIVE pools (spKindPassive),
         sanitized exactly like spKinds. This is purely additive
         new state — old saves have no field and start at 0 (no
         retroactive grant, no migration latch: nothing is
         converted, the pool only ever fills from deposits made
         after this build). */
      if(src.spKindPassive && typeof src.spKindPassive === 'object'){
        SP_KIND_DEFS.forEach(function(kd){
          var pv = Number(src.spKindPassive[kd.key]);
          if(isFinite(pv) && pv > 0) p.spKindPassive[kd.key] = Math.min(pv, 1e12);
        });
      }
    }
    var it = Number(src.impTotal);
    if(isFinite(it) && it > 0) p.impTotal = Math.min(it, 1e15);
    /* jobsTouchedAt: the last deliberate in-page job change,
       stamped by the bird-modal setters (and by a deliberate
       restore). The job backup's guards read it to tell a flock
       the player idled on purpose from one whose jobs were lost
       somewhere on the save / load path — see
       reconcileBPhaseBackup. Old saves have none: 0. */
    var jt = Number(src.jobsTouchedAt);
    if(isFinite(jt) && jt > 0) p.jobsTouchedAt = jt;
    /* alpha.212: the craft park POOL （作成の預かりプール — one
       shared pool for the whole flock, keyed by craft material
       type, holding banked paid-for seconds per type; see
       25-bird-phase). Sanitized like the other per-type maps:
       known craftable types only (dig can never be a craft
       material), positive finite seconds, capped. Old saves
       have no pool and start empty. */
    if(src.parkPool && typeof src.parkPool === 'object'){
      SEED_TYPE_IDS.forEach(function(id){
        if(id === 'dig') return;
        var pv = Number(src.parkPool[id]);
        if(isFinite(pv) && pv > 0) p.parkPool[id] = Math.min(pv, PARK_POOL_CAP_SEC);
      });
    }
    /* alpha.212 MIGRATION: alpha.211 parked an interrupted
       craft ON its lane (jobs[].park). Those parks fold into
       the shared pool here — same-type parks stack — and the
       lane field is then nulled, so the fold happens exactly
       once per save and every load path (main, import, the
       bird backup's own sanitize) performs it identically. */
    p.jobs.forEach(function(j){
      if(j && j.park){
        var pt = j.park.type;
        p.parkPool[pt] = Math.min((Number(p.parkPool[pt]) || 0) + j.park.elapsed, PARK_POOL_CAP_SEC);
        j.park = null;
      }
    });
    return p;
  }
  /* ---- typed seeds: the garden's stock is kept PER SEED TYPE and
     every planting (garden plot or bird grove) remembers which
     type it grows. The full type table (names, bonuses, fruit art)
     lives with the fruit-garden code below; the sanitizers only
     need the id list, which is fixed here so load-time migration
     never depends on definition order. */
  var SEED_TYPE_IDS = ['all','tsuru','spirit','flower','bee','soil','bird','tsuta','dig'];
  function seedTypeKnown(id){ return SEED_TYPE_IDS.indexOf(id) >= 0; }
  function emptySeedStock(){
    var o = {};
    SEED_TYPE_IDS.forEach(function(id){ o[id] = 0; });
    return o;
  }
  /* Sanitize + migrate the fruit garden. MIGRATION (seed typing):
     saves from before seed types existed hold the stock as one
     plain number and plantings as bare expiry timestamps. Every
     one of those seeds was the all-production kind — the only
     kind there was — so the stock converts wholesale to 全増加の種
     and each growing plant becomes an 'all' plant with its expiry
     (and therefore its remaining boost time) untouched. No
     re-roll: what the player had keeps exactly its old effect.
     MIGRATION (two-phase lifecycle): plants are now
     { t, m, u, r, f, tp } — m: maturation ends (production
     starts), u: production ends (the株's life), r: next
     ripening, f: a ripe fruit is held, tp: hourly time-supply
     ticks already paid (see plantPaidTicks). A plant saved by the old single-phase
     code has no m: it resumes IN PRODUCTION (per the migration
     rule), keeping its saved expiry u as the production end —
     or, for a bare timestamp plant, that timestamp IS u. A plant
     whose u already passed stays expired, so the load-time
     settle still returns its seeds exactly as before. */
  /* Paid-tick counter for the time-based passive supply (see
     settlePassiveTicks): p.tp records how many of a株's hourly
     production ticks have already been paid into its type's
     harvest passive. A plant saved before the counter existed
     starts with every tick that had already arrived by load
     time marked as paid — the update never mints a retroactive
     backlog out of old gardens. */
  function plantPaidTicks(srcTp, m, u, now){
    var v = Math.floor(Number(srcTp));
    if(srcTp != null && isFinite(v) && v >= 0) return v;
    var cap = Math.min(now, u);
    if(!(m > 0) || cap < m + 3600000) return 0;
    return Math.floor((cap - m) / 3600000);
  }
  function sanitizeFruit(src){
    var f = { nextAt: 0, plants: [], stock: emptySeedStock(), plots: 0, kind: null, started: false, lastLayout: [] };
    if(!src || typeof src !== 'object') return f;
    var na = Number(src.nextAt);
    if(isFinite(na) && na > 0) f.nextAt = na;
    if(src.stock != null && typeof src.stock !== 'object'){
      var n0 = Math.floor(Number(src.stock) || 0);
      if(n0 > 0) f.stock.all = n0;
    }else if(src.stock && typeof src.stock === 'object'){
      SEED_TYPE_IDS.forEach(function(id){
        var v = Math.floor(Number(src.stock[id]) || 0);
        if(v > 0) f.stock[id] = v;
      });
    }
    if(Array.isArray(src.plants)){
      var migNow = Date.now();
      /* alpha.218: every entry is rebuilt AT ITS OWN INDEX. A
         plot's number is its株's address (see plantCount in
         21-fruit-harvest): an entry that does not survive —
         an empty plot (null), a malformed record — leaves that
         plot empty instead of sliding every later株 one plot
         down. A packed pre-218 array therefore sanitizes to
         itself, and re-sanitizing a holed array is idempotent;
         no migration latch is needed for the shape change. */
      src.plants.forEach(function(p, pi){
        var np = null;
        if(typeof p === 'number'){
          if(isFinite(p) && p > 0){
            np = { t:'all', m: Math.min(migNow, p), u: p, r: Math.min(p, migNow + 900000), f: 0 };
            np.tp = plantPaidTicks(null, np.m, np.u, migNow);
          }
        }else if(p && typeof p === 'object'){
          var u = Number(p.u != null ? p.u : p.until);
          if(isFinite(u) && u > 0){
            var t = seedTypeKnown(p.t) ? p.t : 'all';
            var m = Number(p.m);
            if(isFinite(m) && m > 0){
              var r = Number(p.r);
              np = { t: t, m: m, u: u, r: (isFinite(r) && r > 0) ? r : u, f: p.f ? 1 : 0 };
              if(p.sp) np.sp = 1; /* 特化型の株： the specialized flag survives the round trip */
              if(p.sp && typeof p.spk === 'string' && p.spk) np.spk = p.spk; /* alpha.148: the plant's specialized kind rides along */
              np.tp = plantPaidTicks(p.tp, np.m, np.u, migNow);
            }else{
              /* legacy single-phase plant: resume in production */
              np = { t: t, m: Math.min(migNow, u), u: u, r: Math.min(u, migNow + 900000), f: 0 };
              if(p.sp) np.sp = 1;
              if(p.sp && typeof p.spk === 'string' && p.spk) np.spk = p.spk;
              np.tp = plantPaidTicks(p.tp, np.m, np.u, migNow);
            }
          }
        }
        f.plants[pi] = np;
      });
      while(f.plants.length && !f.plants[f.plants.length - 1]) f.plants.pop();
    }
    var pl = Math.floor(Number(src.plots) || 0);
    if(pl > 0) f.plots = pl;
    if(typeof src.kind === 'string') f.kind = src.kind;
    /* started: the garden's one-time unlock line has fired (the
       same latch the other layers keep — bee / soil / bird / vine
       all carry one). Old saves have no such field and simply
       start unlatched, so the line plays once on their next
       unlocked refresh and never again. */
    f.started = !!src.started;
    /* clearedAt: the last time THIS garden was emptied by a
       legitimate in-page act (ascension reset, thinning the last
       株, natural expiry of the last株, a deliberate restore).
       The backup reconcile and the backup writer both consult
       it: an empty garden WITH a clear recorded after the
       backup was written is intentional and stays empty; an
       empty garden with NO such record is a loss (the reported
       update-reload bug: plants gone, stock untouched, no act
       ever emptied the field) and the backup's plantings are
       restored / preserved. Planting again clears the record. */
    var ca = Number(src.clearedAt);
    if(isFinite(ca) && ca > 0) f.clearedAt = ca;
    /* lastLayout (beta.30): the planting layout remembered at the
       last ascension for 「前回の構成で植える」. Only entries of a
       known seed type survive, normalized to { t, sp:0/1 }, capped
       at 99 entries. Saves from before the memory existed have no
       such field and simply start with an empty layout — nothing
       else about them changes. */
    if(Array.isArray(src.lastLayout)){
      src.lastLayout.forEach(function(e){
        if(f.lastLayout.length >= 99) return;
        if(e && typeof e === 'object' && seedTypeKnown(e.t)){
          var le = { t: e.t, sp: e.sp ? 1 : 0 };
          if(e.sp && typeof e.spk === 'string' && e.spk) le.spk = e.spk; /* alpha.148: the remembered kind */
          f.lastLayout.push(le);
        }
      });
    }
    return f;
  }
  /* Harvest passives: per-type lifetime points, earned by
     harvesting株 fruits (see the fruit section). They live at the
     top level of the save — NOT inside state.fruit — because they
     are生涯累計： natural rotation never resets them. Old saves
     simply have none and start from 0 on every type. */
  function sanitizePassive(src){
    var o = emptySeedStock();
    if(src && typeof src === 'object'){
      SEED_TYPE_IDS.forEach(function(id){
        var v = Number(src[id]);
        if(isFinite(v) && v > 0) o[id] = v;
      });
    }
    return o;
  }
  /* One-time plot migration: the first time a save is loaded under
     the new plot schedule, record the plot count the OLD schedule
     had already granted (base 3, 区画の拡張Ⅰ +2, 区画の拡張Ⅱ +3)
     into fruit.plots as a permanent floor, so moving to the new
     schedule (到達実績 +3 / ツリー +2) can never shrink a garden
     that already grew. The achievement side needs no floor of its
     own: checkAchievements re-grants the e125 / e175 / e225 plot
     achievements from the saved max run record (stats.maxRunDew,
     read through its derived log) on its first pass, so
     plots follow the player's recorded reach retroactively. */
  /* Back-fill for the primal discovery flag: a save written
     before stats.primalDiscovered existed must not lock its
     player out of the ？？？ panel — anyone who already bought
     原初の恵み and has been swallowed at least once has, by
     definition, already made the discovery. */
  function migratePrimalDiscovery(d){
    if(!d || !d.stats) return;
    if(d.stats.primalDiscovered) return;
    if(d.stats.primalBought && (d.stats.caps || 0) >= 1) d.stats.primalDiscovered = true;
  }
  /* One-way unification of the primal ownership maps (alpha.87):
     the second layer used to keep TWO ownership maps — state.mtree
     (the list-form mystery tree) and state.ptree (the map-form
     primal skeleton) — for what is now a single tree. Every truthy
     key of both legacy maps (and of an already-unified primal map,
     so re-importing a new save is idempotent) is merged into
     state.primal; the legacy keys are then dropped and never
     written back. Ownership is copied verbatim, unknown ids
     included (they were never validated before and stay inert), so
     no purchased node — and therefore no effect — can be lost.
     `raw` is the un-normalised loaded data, because the legacy
     keys no longer exist on defaultState and never reach `d`. */
  function migratePrimalUnification(d, raw){
    if(!d) return;
    var merged = {};
    [d.primal, raw && raw.primal, raw && raw.mtree, raw && raw.ptree].forEach(function(src){
      if(!src) return;
      for(var k in src){ if(src[k]) merged[k] = true; }
    });
    /* a repeatable node standing at level >= 1 IS owned, even if
       a hand-edited or partial save lost the ownership flag */
    if(d.primalLv) for(var lk in d.primalLv){ if(d.primalLv[lk] > 0) merged[lk] = true; }
    d.primal = merged;
    delete d.mtree;
    delete d.ptree;
  }
  /* Levels of the unified tree's repeatable nodes (alpha.87):
     state.primalLv[id] holds the level; a missing key means 0,
     which is what every pre-standard save reads as. Only known
     repeatable ids survive, values are floored to integers >= 1
     and clamped to the node's hard cap when it declares one —
     anything else is dropped rather than carried. */
  function sanitizePrimalLv(src){
    var out = {};
    if(!src || typeof src !== 'object') return out;
    for(var k in src){
      var n = PRIMAL_BY_ID[k];
      if(!n || !n.repeat) continue;
      var lv = Math.floor(Number(src[k]) || 0);
      if(!(lv > 0)) continue;
      if(n.repeat.maxLevel) lv = Math.min(lv, n.repeat.maxLevel);
      out[k] = lv;
    }
    return out;
  }
  function primalLevel(id){ return (state.primalLv && state.primalLv[id]) || 0; }
  /* Masked primal affinity points (alpha.108): stats.primalPts
     maps a category (one of PRIMAL_PT_CATS — the primal tree's
     direction identifiers) to a plain number of points, granted
     by node purchases per the nodes' `pts` declarations
     (04-defs-trees.js). The store lives in stats, so it survives
     ascensions like every other lifetime record. Only known
     categories with a finite positive value survive the sanitize;
     anything else is dropped and reads as 0 — so a pre-alpha.108
     save (no field at all) starts every category at 0 with no
     retroactive credit, and a corrupt entry poisons nothing but
     itself. The values are masked: nothing in the game renders
     them anywhere. */
  function sanitizePrimalPts(src){
    var out = {};
    if(!src || typeof src !== 'object') return out;
    for(var k in src){
      if(PRIMAL_PT_CATS.indexOf(k) < 0) continue;
      var v = Number(src[k]);
      if(!isFinite(v) || !(v > 0)) continue;
      out[k] = v;
    }
    return out;
  }
  /* The current total for one category (0 when unrecorded or the
     category is unknown). */
  function primalPtsOf(cat){
    var p = state.stats && state.stats.primalPts;
    var v = p ? Number(p[cat]) : 0;
    return (isFinite(v) && v > 0) ? v : 0;
  }
  /* The band query the dialogue side will read (alpha.108: the
     API only — no line is wired to it yet). Either bound may be
     omitted (null / undefined), in which case that side is open:
     "this category is at least min and at most max". */
  function primalPtsInBand(cat, min, max){
    var v = primalPtsOf(cat);
    if(min != null && v < min) return false;
    if(max != null && v > max) return false;
    return true;
  }
  /* Grant one purchase's declared points (buyPtreeNode /
     buyPrimalRepeat call this after the purchase has settled).
     Entries naming an unknown category or a non-positive /
     non-finite amount are ignored, so a malformed declaration
     can never write outside the category set. */
  function grantPrimalPts(n){
    if(!n || !n.pts || !state.stats) return;
    if(!state.stats.primalPts) state.stats.primalPts = {};
    n.pts.forEach(function(g){
      if(!g) return;
      var amt = Number(g[1]);
      if(PRIMAL_PT_CATS.indexOf(g[0]) < 0 || !isFinite(amt) || !(amt > 0)) return;
      state.stats.primalPts[g[0]] = primalPtsOf(g[0]) + amt;
    });
  }
  /* Sanitize for the cap-grant flag: run.capGranted can only stand
     legitimately on a save that bought 原初の恵み — it is set in the
     same breath as the grant and holds the forced-ascension modal's
     re-entry across a reload. On a save that never bought it, a
     standing flag can only be the trace of a spurious grant; left in
     place it would also suppress the first legitimate grant after
     the purchase, so clear it. Granted numbers (stats.caps, mystery
     totals) are never rewritten here — only the flag is touched. */
  function sanitizeCapGranted(d){
    if(!d || !d.run) return;
    if(!(d.stats && d.stats.primalBought) && d.run.capGranted) d.run.capGranted = false;
    /* alpha.99: the ceiling re-arm counter (run.capArmT, seconds
       of live tick time — see CAP_REARM_S in 17-ceiling.js) is a
       plain number; anything that is not a finite, non-negative
       number is dropped (a missing counter simply re-arms from
       zero), and an absurd stored value is clamped to an hour so
       a hand-edited save cannot park the ceiling forever. */
    if('capArmT' in d.run){
      var cat = Number(d.run.capArmT);
      if(!isFinite(cat) || cat < 0) delete d.run.capArmT;
      else if(cat > 3600) d.run.capArmT = 3600;
    }
  }
  function migratePlotFloor(d){
    if(!d || !d.fruit) return;
    var stored = Math.floor(Number(d.fruit.plots) || 0);
    if(stored >= 3) return;
    var legacy = 3 + (d.tree && d.tree.fr_plot1 ? 2 : 0) + (d.tree && d.tree.fr_plot2 ? 3 : 0);
    d.fruit.plots = Math.max(stored, legacy);
  }
  /* One-time migration for the abolished ceiling tree （旧「原初掌握」）:
     the six core-bought nodes are retired, so any cores already spent
     on them are refunded in full — exactly once. The flag
     migCeilRefundV1 records that the refund has run; once it stands,
     this only guarantees the (now permanently unused) ceiltree map
     stays empty. A save that never bought a node changes nothing but
     the flag. The CEILTREE definitions themselves stay in the code:
     the wiki catalog, the defs snapshot and this price lookup still
     read them. */
  function migrateCeilAbolition(d){
    if(!d) return;
    if(d.migCeilRefundV1){
      if(d.ceiltree && Object.keys(d.ceiltree).length) d.ceiltree = {};
      return;
    }
    var refund = 0;
    if(d.ceiltree){
      for(var cid in d.ceiltree){
        if(d.ceiltree[cid] && CEILTREE_BY_ID[cid]) refund += CEILTREE_BY_ID[cid].cost || 0;
      }
    }
    if(refund > 0) d.cores = (Number(d.cores) || 0) + refund;
    d.ceiltree = {};
    d.migCeilRefundV1 = true;
  }
  /* One-time migration for the soil rebuild (alpha.132): the old
     soil had a capped, flat-rate depth plus two frames that added
     "effective steps" on top (the 土 harvest passive's extra steps
     and the vine2 soil steps channel). The new soil is an uncapped
     time curve whose depth is the ONLY depth, so the old EFFECTIVE
     level — the depth production actually read — becomes the new
     depth, rounded UP to whole layers: the conversion must never
     hand back less production than the save had (the brief's
     no-rewind rule), and whole layers are the new unit. The
     in-progress fraction carries over by RATIO (old frac was
     progress through a flat 300s step; the new layer has its own
     length, so the same share of the new layer is credited). The
     peak starts at the migrated depth. The vine2 steps VALUE is
     read here (it was part of the effective level) but is NOT
     consumed: it stays in vine2.chan.soil.steps, inert, until the
     humus flight converts it to humus credit. Idempotent via the
     migSoilV1 flag, exactly like migCeilRefundV1. */
  function migrateSoilV1(d){
    if(!d || d.migSoilV1) return;
    d.migSoilV1 = true;
    var s = d.soil;
    if(!s) return;
    var pt = (d.passive && Number(d.passive.soil)) || 0;
    var extra = pt > 0 ? 2.0 * Math.log10(1 + pt / 50) : 0;
    var vSteps = 0;
    if(d.vine2 && d.vine2.chan && d.vine2.chan.soil){
      var vs = Number(d.vine2.chan.soil.steps);
      if(isFinite(vs) && vs > 0) vSteps = vs;
    }
    var eff = (Number(s.level) || 0) + extra + vSteps;
    var newLevel = Math.max(0, Math.ceil(eff - 1e-9));
    var ratio = Math.min(1, Math.max(0, (Number(s.frac) || 0) / 300));
    s.level = newLevel;
    /* alpha.144: the frac is denominated in the alpha.132
       curve's seconds — read the FROZEN curve (soilLayerSecV1),
       never the live soilLayerSec, whose curve has moved on. */
    s.frac = ratio * soilLayerSecV1(newLevel + 1);
    if((Number(s.peak) || 0) < newLevel) s.peak = newLevel;
    /* alpha.133: record what the round-UP pre-granted, in log —
       (newLevel − eff) × LEGACY_SOIL_LOG_PER_STEP. The humus flight's
       initial credit (migrateHumusV1) deducts exactly this from
       the credit's effect, so the two migrations together never
       pay the brief's intended migration value twice. */
    s.preGrantLog = Math.max(0, (newLevel - eff) * LEGACY_SOIL_LOG_PER_STEP);
  }
  /* One-time migration for the humus flight (alpha.133): the
     vine2 soil steps channel's stored value — retired as an
     effect in alpha.132 and held inert since — converts to the
     humus layer's INITIAL CREDIT (the 2026-12-05 decision: the
     steps value goes to humus, never to depth, so "depth = time
     x acceleration only" stays true).
     Conversion: the steps are read through the standard
     accumulation model (the study's x(N) = sum T(n)*n — the
     humus a forest would hold had it grown N layers under the
     new rules), giving a raw amount xRaw whose multiplier
     effect is E_raw = log10(q(xRaw)).
     Double-count adjustment (the alpha.132 report's residual):
     the flight-1 migration rounded the effective level UP, and
     the round-up's gift — (ceil − eff) × 1.1 log — was granted
     INSTEAD of part of this credit (the brief's design was
     floor + a humus seed worth about the same). So the credit
     actually paid is E = max(0, E_raw − preGrant), converted
     back to an amount through the same q curve. Combined, the
     two migrations pay max(flight-1 outcome, brief outcome) —
     never the sum. preGrant comes from migrateSoilV1's stash
     when it ran (this load, or any load since alpha.133); for
     saves alpha.132 already migrated, it is reconstructed from
     the fractional part of (extraSteps + steps) — the old level
     was an integer, so ceil(eff) − eff is exactly
     1 − frac(extra + steps) — which is exact while the passive
     pt and steps stand as they were at that migration (steps
     can no longer change; pt can grow, which only ever makes
     the reconstruction slightly conservative).
     After conversion the steps value is CONSUMED (zeroed):
     it can never be converted twice, and the migHumusV1 flag
     makes the whole pass idempotent besides. */
  function migrateHumusV1(d){
    if(!d || d.migHumusV1) return;
    d.migHumusV1 = true;
    if(!d.humus) d.humus = defaultHumus();
    var vSteps = 0;
    if(d.vine2 && d.vine2.chan && d.vine2.chan.soil){
      var vs = Number(d.vine2.chan.soil.steps);
      if(isFinite(vs) && vs > 0) vSteps = vs;
    }
    if(vSteps <= 0) return;
    /* the standard accumulation model, closed form:
       sum_{n=1..N} (30 + 0.3132 n^2) * n
         = 30 * N(N+1)/2 + 0.3132 * (N(N+1)/2)^2,
       plus the fractional layer's share at its own weight */
    var N = Math.floor(vSteps), f = vSteps - N;
    var tri = N * (N + 1) / 2;
    /* alpha.144: this accounting was written against the
       alpha.132 curve — read the FROZEN constants and curve
       (LEGACY_SOIL_LAYER_* / soilLayerSecV1), never the live
       ones, whose values have moved on. */
    var xRaw = LEGACY_SOIL_LAYER_BASE * tri + LEGACY_SOIL_LAYER_QUAD * tri * tri
      + f * soilLayerSecV1(N + 1) * (N + 1);
    var eRaw = Math.log10(Math.max(1, humusMultFromTotal(xRaw)));
    var preGrant = 0;
    if(d.soil && isFinite(Number(d.soil.preGrantLog))){
      preGrant = Math.max(0, Number(d.soil.preGrantLog) || 0);
    } else {
      var pt = (d.passive && Number(d.passive.soil)) || 0;
      var extra = pt > 0 ? 2.0 * Math.log10(1 + pt / 50) : 0;
      var fr = (extra + vSteps) % 1;
      preGrant = fr > 1e-9 ? (1 - fr) * LEGACY_SOIL_LOG_PER_STEP : 0;
    }
    var eCredit = Math.max(0, eRaw - preGrant);
    if(eCredit > 0){
      /* invert the q curve: the H whose multiplier is
         10^eCredit, then the amount that stands at that H */
      var qT = Math.pow(10, eCredit), lo = 0, hi = 12;
      for(var i = 0; i < 80; i++){
        var mid = (lo + hi) / 2;
        if(humusMultFromH(mid) < qT) lo = mid; else hi = mid;
      }
      var hStar = (lo + hi) / 2;
      d.humus.total = (Number(d.humus.total) || 0) + HUMUS_X0 * (Math.pow(10, hStar) - 1);
    }
    d.vine2.chan.soil.steps = 0;
    if(d.soil) delete d.soil.preGrantLog;
  }
  /* One-time migration for the composition rebuild
     (alpha.137): the humus supply changes from the depth
     model to the bees' flower consumption, and the effect
     from the legacy multiplier to the STRENGTH
     (depth x strength at soilBoostLog). Two carry-overs,
     both loss-less by construction:
     (1) the accumulated amount itself is untouched — the
     total a save holds (depth-model growth plus the
     alpha.133 steps credit) carries over as-is and is
     simply re-read as the strength function's input.
     (2) a save whose bee work predates the consumption
     bank has its consumption history recorded in exactly
     one place: the lifetime pollination total
     (bee.lifePollinated — the pollinate half of the
     visits, yield-inflated, so an order-of-magnitude
     record of the flowers the bees have used). The total
     is topped up to that record read at the going-forward
     conversion (HUMUS_PER_FLOWER per flower) — a MAX, not
     a sum, so a save that already accumulated more under
     the depth model keeps the larger figure and nothing
     is ever paid twice. The pollination log is clamped
     at 300 before the power, so a post-discovery save's
     astronomical record lands on a huge but finite seed
     (the strength curve's cap absorbs it from there).
     Idempotent via the migHumusV2 flag. */
  function migrateHumusV2(d){
    if(!d || d.migHumusV2) return;
    d.migHumusV2 = true;
    if(!d.humus) d.humus = defaultHumus();
    if(!(Number(d.humus.consumed) >= 0)) d.humus.consumed = 0;
    var lp = (d.bee && d.bee.lifePollinated) ? bnLog10(d.bee.lifePollinated) : 0;
    if(lp > 0 && isFinite(lp)){
      var seed = Math.pow(10, Math.min(lp, 300)) * HUMUS_PER_FLOWER;
      if(seed > (Number(d.humus.total) || 0)) d.humus.total = seed;
    }
  }
  /* One-time migration for the flock move (alpha.134): the
     bird-band blessings 群れを呼ぶ声 (flockcall, e170) and
     群れを呼ぶ声・弐 (flockcall2, e210) are abolished, and the
     +1 work bird each granted is now the root-tree nodes
     bd_flock1 / bd_flock2. A save that had bought either
     blessing in its current run is granted the matching node,
     so the working flock never shrinks in the move (the count
     reads the tree now — see birdIndividualCount). The stored
     once.flockcall flags are left in place, inert: the
     blessings no longer exist to read them, and the count no
     longer does either. Idempotent via the migFlockV1 flag,
     exactly like migCeilRefundV1. */
  function migrateFlockV1(d){
    if(!d || d.migFlockV1) return;
    d.migFlockV1 = true;
    if(!d.once || !d.tree) return;
    if(d.once.flockcall) d.tree.bd_flock1 = true;
    if(d.once.flockcall2) d.tree.bd_flock2 = true;
  }
  /* One-time migration for the soil form 2 (alpha.144): the
     depth curve is replaced （案3: T(n) = 10 + 1e-6 n^2), so
     the stored depth — grown under the alpha.132 curve —
     converts by TIME: the new depth is the one whose
     cumulative seconds under the new curve equal the old
     depth's cumulative seconds under the frozen old curve
     (soilCumSecV1 / soilCumSec / soilDepthForCumSec in
     23-soil.js — the calibration sweep's conversion, so a
     P14-band save's 78 old layers land at ~3,655). The
     in-progress fraction rides along inside the same total
     (it is denominated in old-curve seconds, so the total
     E = S_old(level) + frac converts as one quantity and
     the new frac is the remainder under the new curve).
     The peak converts by the same total (it carries no
     frac of its own) and never drops below the converted
     depth. Nothing else moves: the humus amount is not
     part of the depth and is NOT converted (its effect is
     re-read through the new correction mapping as-is),
     and totals already inflated by the alpha.137-era
     migHumusV2 re-application are NOT rewound. Runs after
     migrateSoilV1, so a pre-alpha.132 save arrives here
     already normalized to the alpha.132 form. Idempotent
     via the migSoilV2 flag (declared in defaultState, per
     the alpha.143 rule). */
  function migrateSoilV2(d){
    if(!d || d.migSoilV2) return;
    d.migSoilV2 = true;
    var s = d.soil;
    if(!s) return;
    var lv = Math.max(0, Math.floor(Number(s.level) || 0));
    var fr = Math.max(0, Number(s.frac) || 0);
    var pk = Math.max(0, Math.floor(Number(s.peak) || 0));
    var eLv = soilCumSecV1(lv) + fr;
    if(!isFinite(eLv)) return;
    var nLv = Math.floor(soilDepthForCumSec(eLv));
    s.level = nLv;
    s.frac = Math.max(0, eLv - soilCumSec(nLv));
    var nPk = Math.floor(soilDepthForCumSec(soilCumSecV1(pk)));
    s.peak = Math.max(nPk, nLv);
  }
  /* One-time migration for the soil depth ladder's second
     re-cut (alpha.172): the alpha.144-form rungs
     (10..100,000) become round rungs (10..9,000), carried
     BY RANK (SOIL_ACH_CARRY2 in 05-defs-achievements.js),
     and the alpha.132 form chains through it
     (SOIL_ACH_CARRY then CARRY2). This pass exists because
     six of the new rung ids (soil_t20/30/50/75/100/300)
     coincide with alpha.132-form carry keys: read through
     the generic migrateAchIds alone, a pre-alpha.172 save's
     soil_t20 would be claimed by the ACH_BY_ID passthrough
     as the NEW rank 2 instead of the 132-form rank 7 it
     actually records. While this latch is unset the save
     predates alpha.172, so its soil ids can only be old
     forms, and this pass rewrites them onto the new rungs
     BEFORE normalizeLoadedData runs migrateAchIds (the
     call sits immediately ahead of it in 07-save-load.js
     for exactly that reason). Non-soil achievements pass
     through untouched. Idempotent via the migSoilAchV3
     flag (declared in defaultState, per the alpha.143
     rule). */
  function migrateSoilAchV3(d){
    if(!d || d.migSoilAchV3) return;
    d.migSoilAchV3 = true;
    var ach = d.ach;
    if(!ach || typeof ach !== 'object') return;
    var out = {}, k, t;
    for(k in ach){
      if(!ach[k]) continue;
      if(k.indexOf('soil_t') === 0){
        if(SOIL_ACH_CARRY2[k]) out[SOIL_ACH_CARRY2[k]] = true;
        else if(SOIL_ACH_CARRY[k]){
          t = SOIL_ACH_CARRY2[SOIL_ACH_CARRY[k]] || SOIL_ACH_CARRY[k];
          out[t] = true;
        }
        else out[k] = true;
      }
      else out[k] = true;
    }
    d.ach = out;
  }
  /* One-time migration for the 32-kind specialized model
     (alpha.148): the specialized system used to keep ONE pt
     pool and ONE seed stock per seed TYPE, each feeding a
     single per-type passive. The redesign splits every type
     into four specialized KINDS (SP_KIND_DEFS in
     25-bird-phase), each with its own pool and stock. The
     reading of the old holdings is whole and single-counted:
       - each element type's banked specialized pt moves, in
         full, into the type's HEIR kind — the kind that
         inherits the old passive's seat (tsuru -> tap log,
         flower -> bloom supply, bee -> honey gathering,
         bird -> breed interval, tsuta -> self speed), or the
         kind that takes the abolished axis's place (spirit's
         offline log -> spirit's power-growth; soil's
         maturation -> soil's growth speed). The value is
         preserved, never split and never duplicated; 'all'
         keeps its own pool (the exponent pair is untouched).
       - a legacy per-type specialized SEED becomes a seed of
         the heir kind: it still plants as a specialized plant
         of the same type (the plant bonus in seedMult is
         type-level and unchanged), only its fruit and ticks
         now feed the heir kind.
       - standing specialized plants, bird jobs with a
         specialized target, auto-replant configs and the
         remembered layout gain spk = the heir kind of their
         type, so nothing in flight changes behaviour.
     Idempotent via the migSpKindsV1 flag (declared in
     defaultState, per the alpha.143 rule). */
  function migrateSpKindsV1(d){
    if(!d || d.migSpKindsV1) return;
    d.migSpKindsV1 = true;
    var heir = (typeof SP_HEIR_KIND !== 'undefined') ? SP_HEIR_KIND : null;
    if(!heir) return;
    var bp = d.bphase;
    if(bp && typeof bp === 'object'){
      if(!bp.spKinds || typeof bp.spKinds !== 'object') bp.spKinds = {};
      if(!bp.spKindStock || typeof bp.spKindStock !== 'object') bp.spKindStock = {};
      if(bp.spPassive && typeof bp.spPassive === 'object'){
        Object.keys(heir).forEach(function(t){
          var v = Number(bp.spPassive[t]) || 0;
          if(v > 0) bp.spKinds[heir[t]] = (Number(bp.spKinds[heir[t]]) || 0) + v;
          delete bp.spPassive[t];
        });
      }
      if(bp.spStock && typeof bp.spStock === 'object'){
        Object.keys(heir).forEach(function(t){
          var n = Math.floor(Number(bp.spStock[t]) || 0);
          if(n > 0) bp.spKindStock[heir[t]] = (Math.floor(Number(bp.spKindStock[heir[t]]) || 0)) + n;
          delete bp.spStock[t];
        });
      }
      if(Array.isArray(bp.jobs)){
        bp.jobs.forEach(function(j){
          if(j && typeof j === 'object' && !j.spk && heir[j.type]) j.spk = heir[j.type];
        });
      }
    }
    if(d.fruit && typeof d.fruit === 'object'){
      if(Array.isArray(d.fruit.plants)){
        d.fruit.plants.forEach(function(p){
          if(p && p.sp && !p.spk && heir[p.t]) p.spk = heir[p.t];
        });
      }
      if(Array.isArray(d.fruit.lastLayout)){
        d.fruit.lastLayout.forEach(function(e){
          if(e && e.sp && !e.spk && heir[e.t]) e.spk = heir[e.t];
        });
      }
    }
    if(Array.isArray(d.replantCfg)){
      d.replantCfg.forEach(function(e){
        if(e && e.sp && !e.spk && heir[e.t]) e.spk = heir[e.t];
      });
    }
  }
  /* ================= settings schema =================
     The single registry of the player settings: every key, its
     default, its type and its allowed values are declared HERE
     and nowhere else. defaultState() builds its settings object
     from this list (defaultSettings), the load pipeline validates
     every loaded / imported settings object against it
     (sanitizeSettings, called from normalizeLoadedData in
     07-save-load, and once more at boot in 39-init for the
     fresh-forest state that never passed through the pipeline),
     and every settings control writes through setSetting.
     Adding a setting is: one entry here, plus its control.
     fix kinds (the fix-up a stored value gets at load):
       'enum'   — value must be one of values, else def
       'choice' — Number(value) must be one of values and is
                  stored as a number, else def; the string in
                  extra (bulkMode's 'max') is also allowed and
                  is stored as-is
       'text'   — a falsy value becomes def
     Entries WITHOUT a fix are stored exactly as found. Their
     readers are tolerant by design — the booleans are read by
     truthiness (sound / fx) or by === false (offlineEnabled /
     chainConfirm / questNotify: anything but literal false
     means on — the beta.65 notification family (the nt* keys
     below) follows questNotify's exact contract) and
     notation by === 'sci' — so rewriting a stored value could
     change what those readers see; the schema records the
     contract instead of coercing. playerName carries
     inDefaults:false because defaultState() has never carried
     a name: its default is applied by sanitizeSettings, the
     same place the old boot-time fix-ups lived. */
  var SETTINGS_SCHEMA = [
    { key:'sound',          def:true,     type:'boolean' },
    { key:'fx',             def:true,     type:'boolean' },
    { key:'notation',       def:'ja',     type:'string', values:['ja','sci','trion','abc'] },
    { key:'bulkMode',       def:1,        type:'choice', values:[1,10,100], extra:'max', fix:'choice' },
    { key:'offlineEnabled', def:true,     type:'boolean' },
    { key:'chainConfirm',   def:true,     type:'boolean' },
    { key:'questNotify',    def:true,     type:'boolean' },
    /* beta.65: per-type toast switches, one per NOTIFY_TYPES
       entry in 11-notices.js (questNotify above is the family's
       first member and keeps its key, so a stored false carries
       into the notification modal unchanged). All default ON —
       the pre-beta.65 behaviour — and, having no fix, any stored
       value but literal false reads as ON, so a broken value can
       never silence a notification the player never turned off. */
    { key:'ntNews',         def:true,     type:'boolean' },
    { key:'ntAch',          def:true,     type:'boolean' },
    { key:'ntTree',         def:true,     type:'boolean' },
    { key:'ntMilestone',    def:true,     type:'boolean' },
    { key:'ntFind',         def:true,     type:'boolean' },
    { key:'ntEvent',        def:true,     type:'boolean' },
    { key:'ntVineEvent',    def:true,     type:'boolean' },
    { key:'ntHarvest',      def:true,     type:'boolean' },
    { key:'ntBootReturn',   def:true,     type:'boolean' },
    { key:'ntAscend',       def:true,     type:'boolean' },
    { key:'ntSwarm',        def:true,     type:'boolean' },
    { key:'ntBirdFallback', def:true,     type:'boolean' },
    { key:'ntShop',         def:true,     type:'boolean' },
    { key:'ntTreeBulk',     def:true,     type:'boolean' },
    { key:'ntBeeOp',        def:true,     type:'boolean' },
    { key:'ntFruitHarvest', def:true,     type:'boolean' },
    { key:'ntFruitPlant',   def:true,     type:'boolean' },
    { key:'ntBirdOp',       def:true,     type:'boolean' },
    { key:'ntDigOp',        def:true,     type:'boolean' },
    { key:'ntSkill',        def:true,     type:'boolean' },
    { key:'digView',        def:'grid',   type:'string', values:['grid','list'], fix:'enum' },
    /* alpha.105: the purchase panel's remembered subtab
       ('upg' = 通常強化 / 'once' = 一度きりの恵み) — a view
       memory in the digView mould, so reopening the panel lands
       on the subtab the player left selected instead of always
       starting at the top of one long scroll. It lives in the
       settings, so it survives ascensions (settings are never
       part of the run reset) — a fresh run opens on the 恵み
       subtab if that is where the player left it, which is
       where a new run's buying happens anyway. An old save
       without the key sanitizes to 'upg' via the enum fix. */
    { key:'shopTab',        def:'upg',    type:'string', values:['upg','once'], fix:'enum' },
    /* alpha.126: the vine pane's remembered subtab, in the
       shopTab mould ('main' = メインクエスト / 'repeat' =
       繰り返し / 'once' = 一回限り). Settings survive
       ascensions, so the pane reopens on the quest list the
       player last looked at; an old save without the key
       sanitizes to 'main' via the enum fix. Display only —
       no quest state reads or writes this key. */
    { key:'vine2Tab',       def:'main',   type:'string', values:['main','repeat','once'], fix:'enum' },
    /* alpha.127: the orchard pane's remembered subtab, in the
       shopTab mould ('plots' = 区画 / 'stock' = 所持種 /
       'passive' = パッシブ). The pane reopens on the section
       the player last looked at; an old save without the key
       sanitizes to 'plots' via the enum fix — the field-first
       order the pane has always opened with. Display only. */
    { key:'fruitTab',       def:'plots',  type:'string', values:['plots','stock','passive'], fix:'enum' },
    /* alpha.127: the bird pane's remembered subtab, same mould
       ('work' = ワーク / 'breed' = 品種改良). Sanitizes to
       'work' on old saves. Display only. */
    { key:'birdTab',        def:'work',   type:'string', values:['work','breed'], fix:'enum' },
    /* alpha.196: the bee pane's remembered subtab, same mould
       ('main' = 蜂 / 'queen' = 女王）. The queen button only
       exists after the queen's birth, and beeTabNow falls back
       to 'main' while she is unborn, so an old save — or a
       remembered 'queen' from a forest where she exists —
       always lands somewhere real. Display only. */
    { key:'beeTab',         def:'main',   type:'string', values:['main','queen'], fix:'enum' },
    /* alpha.128: the soil pane's remembered subtab, same mould
       ('soil' = 土壌 / 'dig' = 発掘 / 'equip' = 装備).
       Sanitizes to 'soil' on old saves — the section the pane
       has always opened with. Display only. */
    { key:'soilTab',        def:'soil',   type:'string', values:['soil','dig','equip'], fix:'enum' },
    /* alpha.158: the settings page's remembered subtab, same
       mould ('play' = ゲームプレイ / 'view' = 描画・音 /
       'notify' = 通知). The settings page is a tab page, not
       a drawer pane, so its bar stays inside the settings
       card (no PANEL_SUBTABS relocation); the mould — a bar,
       a persisted key, an apply function owned by the page's
       own code (34-settings) — is the panes' own. Sanitizes
       to 'play' on old saves. Display only. */
    { key:'settingsTab',    def:'play',   type:'string', values:['play','view','notify'], fix:'enum' },
    /* alpha.129: the equipment inventory's remembered cell /
       row sizes for the mail-style UI — one key per view mode,
       in the digView mould ('A' = large / 'B' = standard /
       'C' = small; grid A/B/C = 3/4/5 columns, list A/B/C =
       row densities). Sanitizes to 'B' (the standard density,
       closest to the pre-alpha.129 rendering) on old saves.
       Display only. */
    { key:'digGridSize',    def:'B',      type:'string', values:['A','B','C'], fix:'enum' },
    { key:'digListSize',    def:'B',      type:'string', values:['A','B','C'], fix:'enum' },
    /* alpha.209: the equipment inventory's multi-key sort
       configuration, remembered in the same settings mould as
       the view sizes above. Stored as a JSON string ('' = unset
       = the plain acquisition order the pane has always used);
       the dig module parses and validates it defensively on
       every read, so a broken value can only ever fall back to
       the unset behaviour. Display only. */
    { key:'digSort',        def:'',       type:'string', fix:'text' },
    { key:'breedPay',       def:'base',   type:'string', values:['base','sp','mix'], fix:'enum' },
    { key:'toastLines',     def:0,        type:'number', values:[0,1,2,3,4], fix:'choice' },
    { key:'toastPos',       def:'bottom', type:'string', values:['bottom','top','center'], fix:'enum' },
    /* alpha.140: toastMs is a slider value now, not one of
       four choices — the fix is a range clamp over the
       slider's own span (500..10000 ms), NOT a snap to the
       slider's 500 ms grid: a stored 3400 from the choice
       era is a valid duration and passes through untouched,
       exactly as all four old choices do. The grid is a
       property of the controls, not of the stored value. */
    { key:'toastMs',        def:3400,     type:'number', min:500, max:10000, fix:'range' },
    /* alpha.140: while a panel drawer is open, show no
       toasts at all (opt-in; default OFF = the behaviour
       before this setting existed). Display only — the
       news log and badges still record, and untyped
       warning toasts are not notifications and still show
       (the beta.65 rule). No fix: the key is read as
       === true, so a missing or broken value can never
       mute a toast the player never asked to mute. */
    { key:'toastDrawerMute', def:false,   type:'boolean' },
    /* alpha.94: top-screen flower density (normal / low / none),
       the trypophobia mitigation — a display-only setting read by
       the render framework (12a); it never touches production. */
    { key:'flowerDensity',  def:'normal', type:'string', values:['normal','low','none'], fix:'enum' },
    /* alpha.131: top-screen vine density (normal / low / none),
       the vine-side counterpart of the flower density — also a
       display-only setting read by the render framework (12a);
       it never touches vine growth, segments or production. */
    { key:'vineDensity',  def:'normal', type:'string', values:['normal','low','none'], fix:'enum' },
    /* alpha.179: the home next-goal guide chip's on/off — a
       display-only setting in the flower/vine density mould
       (settings tab 描画・音）. Read as !== false, so a missing
       or broken value can never hide a guide the player never
       turned off. */
    { key:'guideChip',    def:true,     type:'boolean' },
    { key:'playerName',     def:'あなた', type:'string', fix:'text', inDefaults:false }
  ];
  function defaultSettings(){
    var s = {};
    SETTINGS_SCHEMA.forEach(function(e){ if(e.inDefaults !== false) s[e.key] = e.def; });
    return s;
  }
  /* Validate a settings object against the schema, in place:
     only the entries with a fix are touched, and only in the
     way their fix prescribes; every other key — declared or
     not — passes through untouched, so a save's settings keep
     their exact shape apart from the fix-ups that have always
     been applied. A non-object input yields the defaults with
     the fixes applied (the load pipeline always hands over the
     merged object, so that branch is a safety net). */
  function sanitizeSettings(src){
    var s = (src && typeof src === 'object') ? src : defaultSettings();
    SETTINGS_SCHEMA.forEach(function(e){
      var v = s[e.key];
      if(e.fix === 'enum'){
        if(e.values.indexOf(v) < 0) s[e.key] = e.def;
      }else if(e.fix === 'choice'){
        if(e.values.indexOf(Number(v)) >= 0) s[e.key] = Number(v);
        else if(!('extra' in e) || v !== e.extra) s[e.key] = e.def;
      }else if(e.fix === 'range'){
        /* alpha.140: clamp a number into the entry's
           [min, max]; an in-range value is stored back
           exactly as it arrived (no rounding, no grid) */
        var n = Number(v);
        if(!isFinite(n)) s[e.key] = e.def;
        else s[e.key] = Math.min(e.max, Math.max(e.min, n));
      }else if(e.fix === 'text'){
        if(!v) s[e.key] = e.def;
      }
    });
    return s;
  }
  /* The one write path for settings: every control that changes
     a setting assigns through here, so a settings write has a
     single place to pass. No validation is repeated here —
     controls only ever offer schema values, and anything that
     arrives from a save is validated by sanitizeSettings. */
  function setSetting(key, value){ state.settings[key] = value; }
  function defaultState(){
    return {
      v: 3,
      dew: { m:0, e:0 }, flowers: { m:0, e:0 }, clicks: { m:0, e:0 }, segments: 0,
      lv: { power:0, spirit:0, bloom:0, crystal:0, roots:0, dewpot:0, starspirit:0, mycelium:0, sunres:0 },
      once: {},
      ms: {},
      cores: 0,
      tree: {},
      evtree: {},
      ceiltree: {},
      primal: {},
      primalLv: {},
      mystery: 0,
      limitBroken: false,
      migCeilRefundV1: false,
      migSoilV1: false,
      migHumusV1: false,
      /* alpha.143: migHumusV2 / migFlockV1 must be declared here
         like every other migration latch — normalizeLoadedData
         copies only keys that exist on defaultState, so an
         undeclared latch never reaches the load pipeline and
         its migration silently re-runs on every load (the
         migHumusV2 top-up bug). Rule: every one-time migration
         flag lives in defaultState. */
      migHumusV2: false,
      migFlockV1: false,
      /* alpha.144: the soil form-2 time-conversion latch —
         declared here under the same rule (an undeclared
         latch never reaches the load pipeline and its
         migration re-runs on every load; for a CONVERSION
         migration like this one, a re-run would convert the
         already-converted depth a second time and inflate
         it on every load). */
      migSoilV2: false,
      /* alpha.148: the 32-kind specialized-model latch —
         declared here under the same rule. A conversion
         migration like this one (per-type pools read into
         per-kind pools) must never re-run: a second pass
         would find the old pools already emptied, so it is
         value-safe, but the latch is what guarantees the
         one-time reading. */
      migSpKindsV1: false,
      /* alpha.172: the soil depth ladder re-cut latch —
         declared here under the same rule. This one guards
         a READ (how pre-alpha.172 soil achievement ids are
         interpreted), not a conversion: once a save has
         been read under the new rungs, its soil_t ids are
         new-form and must never be re-read as old forms. */
      migSoilAchV3: false,
      lastAscAt: 0,
      fruit: { nextAt: 0, plants: [], stock: { all:0, tsuru:0, spirit:0, flower:0, bee:0, soil:0, bird:0, tsuta:0 }, plots: 0, kind: null, started: false, lastLayout: [] },
      passive: { all:0, tsuru:0, spirit:0, flower:0, bee:0, soil:0, bird:0, tsuta:0 },
      /* the per-plot auto-replant config is a player setting, so
         it lives OUTSIDE the ascension reset targets, the same
         separation as beeCfg below — see defaultReplantCfg */
      replantCfg: defaultReplantCfg(),
      bee: defaultBee(),
      /* the bee job-split percentages are a player setting, so they
         live OUTSIDE state.bee (the ascension reset target) — see
         defaultBeeCfg */
      beeCfg: defaultBeeCfg(),
      soil: defaultSoil(),
      humus: defaultHumus(),
      bird: defaultBird(),
      bphase: defaultBPhase(),
      vine: defaultVine(),
      vine2: defaultVine2(),
      dig: defaultDig(),
      ach: {},
      news: {},
      newsSeen: {},
      newsLog: [],
      run: { dew: { m:0, e:0 }, flowers: { m:0, e:0 }, capGranted: false },
      stats: { totalClicks:{ m:0, e:0 }, manualClicks:{ m:0, e:0 }, totalDew:{ m:0, e:0 }, totalFlowers:{ m:0, e:0 }, ascensions:0, totalCores:0, playSeconds:0, realPlaySeconds:0, offlineSeconds:0, upgradesBought:0, maxOnceOwned:0, onceBought:0, caps:0, primalDiscovered:false, mysteryTotal:0, eventsSeen:0, alrauneSeen:0, maxRunDew:{ m:0, e:0 }, fruits:0, digMaxTier:0, primalPts: {} },
      settings: defaultSettings(),
      offlineReport: null,
      rev: 0,
      savedAt: Date.now()
    };
  }
