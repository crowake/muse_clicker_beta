"use strict";
  /* ================= dig: 根・発掘・装備 (STAGE 3, β) ======
     Excavation is unlocked mid vine-phase by the main quest mq8
     (beta.51; before that it was the one-time quest oq14 and its
     'roots' flag, which is still read for old saves). The roots survey the soil automatically
     (progress accrues from the vine2 strand count) and dig up
     seeds, amber （琥珀） and fossils （化石）. Amber and fossils are
     EQUIPMENT: they never reset on ascension. An item has exactly
     two parameters — LEVEL, set only by the depth tier where it
     was found, which alone determines every property's numeric
     value; and RARITY (5 tiers), which sets only how many
     properties the item carries. Randomness lives in property
     TYPES only, rolled per slot from a category-tendency pool
     (material x inclusion); duplicates are allowed and stack.
     Unwanted items dismantle into points; points buy partial
     rerolls with per-property locks.
     ALL numbers below are PROVISIONAL (STAGE 3 first pass). */
  var DIG_RATE = 0.0001; /* survey points per second per strand (STAGE 4 tuning: scaled to the strand counts the tuned phase actually runs at) */
  /* beta.56: the inventory cap — PROVISIONAL 500 (the decision
     materials' recommendation). It is a technical safety valve
     against save bloat and render load, NOT a balance cap;
     overflow finds become points on the spot (see digGrantFind),
     so excavation never stalls against it. */
  var DIG_ITEM_CAP = 500;
  /* beta.51: depth is UNCAPPED (a single counter, digDepth), so
     the old fixed 3-tier tables became formulas. The survey cost
     keeps the old x3 ladder exactly: 100 x 3^(n-1) reproduces
     100 / 300 / 900 at depths 1-3. The level band is LINEAR —
     depth n yields Lv n .. n+7, the band sliding +1 per depth
     with its width (8) kept; depths 2-3 therefore yield lower
     levels than the old fixed bands (6-18 / 15-30) did, which
     is the accepted cost of matching a linear band to the
     linear depth price (items already owned never change). The
     find weights keep depths 1-3 exactly as they were and
     extend the trend beyond: seeds thin out to a floor of 10,
     amber rises to a cap of 45, fossils take the remainder
     (depth 4: 10/43/47, depth 5+: 10/45/45). PROVISIONAL. */
  function digTierN(tier){ var t = Math.floor(Number(tier) || 1); return t < 1 ? 1 : t; }
  function digReqFor(tier){ return 100 * Math.pow(3, digTierN(tier) - 1); }
  /* alpha.90: the survey cost in the BN domain. digReqFor is
     the double form, kept for the verification hook: it stays
     finite through tier 642 (100 x 3^641 ~ 6.8e307) and is
     Infinity from tier 643 on, where the old loop compared
     progress >= Infinity and no survey could ever complete
     again (in production the stall was masked by an accident:
     the strand count itself was infinite there, Infinity >=
     Infinity granted one find per pass, and Infinity -
     Infinity = NaN reset the progress each pass — see the
     audit in the alpha.90 report). digReqBN is what the game
     itself now uses: on the whole finite range the BN is built
     FROM the double, so the requirement is the old value at BN
     precision; past the ceiling the cost is composed in log
     space from the same formula (log10(100 x 3^(n-1)) = 2 +
     (n-1) x log10 3) and never materialises as a double. The
     formula itself — 100 x 3^(n-1), and the accrual rate —
     is unchanged; only the representation moved. */
  function digReqBN(tier){
    var dbl = digReqFor(tier);
    var req;
    if(isFinite(dbl)) req = bnFromNumber(dbl);
    else {
      var n = digTierN(tier);
      req = bnFromLog10(2 + (n - 1) * Math.log10(3));
    }
    /* alpha.98: the survey discount node （浅く掘る知恵， sv_disc)
       scales the requirement — one of the three survey knobs in
       the orchard+dig fan of the primal tree. The factor is read
       from the node's level every call, so the loop, the bar and
       the readouts all see the same discounted requirement; at
       level 0 the requirement is the old value, untouched. */
    var disc = digSurveyDiscMult();
    if(disc !== 1) req = bnMulNum(req, disc);
    return req;
  }
  /* alpha.98: the three survey-point multipliers of the primal
     tree (placeholder rates, weak on purpose). They are separate
     knobs by design — the conversion stage (strand count -> pt),
     the requirement side (a discount), and the final gain stage —
     each grown by its own repeatable node:
       sv_conv: conversion efficiency, x(1 + 0.04 x level)
       sv_disc: requirement discount,  x0.99 ^ level
       sv_gain: final gain,            x(1 + 0.04 x level)     */
  function digSurveyConvMult(){ return 1 + 0.04 * primalLevel('sv_conv'); }
  function digSurveyGainMult(){ return 1 + 0.04 * primalLevel('sv_gain'); }
  /* alpha.148: the dig.disc kind （要求調査ポイント緩和）
     divides the requirement beside the sv_disc node — the
     kind's divisor is the decaying multiplier form, so the
     requirement eases towards (never to) zero.
     alpha.201: the dig BASIC seed's disc share joins as one
     more divisor frame of the same shape (seedChanMult carries
     the type factor — basic株 and specialized株 alike — at the
     channel's 0.25 weight). Identity while no dig株 grows. */
  function digSurveyDiscMult(){ return Math.pow(0.99, primalLevel('sv_disc')) / spKindDiscDiv() / seedChanMult('dig', 'disc'); }
  /* alpha.90: the survey readouts' number rendering.
     alpha.92: the sub-1e21 raw-digit branch is gone. It kept
     the old double print form below 1e21, but a progress of
     e.g. 3.97e20 rendered as a 21-digit raw string while the
     requirement beside it rendered through fmt (2.05e308) —
     the pair could not be compared at a glance (Ake, live on
     beta, 2026-12-02: 「調査の進みが指数じゃなくてわからん」),
     and the two sides of the same readout flipped format
     families at the 1e21 cliff. Both sides now render through
     fmt at every magnitude — the same formatter the cost
     already used past 1e21 and every other quantity readout
     in the game uses (和風 units, exponent form past
     無量大数, comma-grouped floored integers below 1e4,
     finite at any magnitude the BN domain can hold). */
  function digNumText(b){
    b = toBN(b);
    /* sub-1 progress (the first fractional ticks of accrual)
       keeps the old floored '0' instead of an e-5 style print */
    if(!b.m || bnCmp(b, bnFromNumber(1)) < 0) return '0';
    return fmt(b);
  }
  /* alpha.90: the survey bar's fill, as a BN ratio read in log
     space — the old (prog / req x 100) divided two doubles and
     read 0 forever once the cost passed the double ceiling. */
  function digProgPct(prog, req){
    prog = toBN(prog); req = toBN(req);
    if(!prog.m || !req.m) return 0;
    if(bnCmp(prog, req) >= 0) return 100;
    var p = Math.pow(10, bnLog10(prog) - bnLog10(req)) * 100;
    return Math.max(0, Math.min(100, p));
  }
  function digBandFor(tier){ var t = digTierN(tier); return [t, t + 7]; }
  var DIG_FIND_W_BASE = [
    { seed:70, amber:18, fossil:12 },
    { seed:45, amber:30, fossil:25 },
    { seed:25, amber:38, fossil:37 }
  ];
  function digFindWFor(tier){
    var t = digTierN(tier);
    if(t <= 3) return DIG_FIND_W_BASE[t - 1];
    var seed = Math.max(10, 25 - 15 * (t - 3));
    var amber = Math.min(45, 38 + 5 * (t - 3));
    return { seed: seed, amber: amber, fossil: 100 - seed - amber };
  }
  var DIG_RARITY_W = [60, 28, 9, 3, 1];
  var DIG_RARITY_NAMES = ['コモン', 'アンコモン', 'レア', 'エピック', 'レジェンダリー'];
  var DIG_RARITY_COLORS = ['#7d8471', '#3f9e4d', '#3a7bd5', '#9b59d0', '#d99a16'];
  var DIG_MAT_NAMES = { amber:'琥珀', fossil:'化石' };
  /* The 11 properties: value coefficient per level. Every value
     is coef x level — plog/beelog/birdlog/vinelog are log10
     adds, pmult/growth/quest are (1 + v) style
     factors, offcap is seconds. alpha.208 adds diglog (発掘対数):
     a log10 add aimed at the survey itself — its summed value
     passes through ONE saturating curve (digLogMult below) so a
     dig set helps but can never become mandatory. The same
     flight retires offcap from the DRAW: every category weight
     that named offcap now names diglog, so no new find or reroll
     ever rolls it again — but its id, coefficient and readers
     stay, and every existing item keeps working untouched (no
     migration). evtfreq's value WAS a (1 + v)
     factor compounded per property; alpha.205 re-points it:
     the value is now a plain contribution, summed over every
     equipped item and passed through ONE saturating curve
     (digEvtMult below) — the property id, coefficient and
     every existing item are unchanged, so no item migrates.
     soillog WAS a log10 add into
     the soil aggregate; alpha.133 (the humus flight) re-points
     it at the humus yield dial instead: its summed value feeds
     humusYieldMult in 23-soil.js (+HUMUS_SOILLOG_YIELD_PER as a
     factor per point). The property id, coefficient and every
     existing item are unchanged — only what the value DOES
     moved, so no item migrates. */
  var DIG_PROP_COEF = { plog:0.15, pmult:0.02, beelog:0.12, birdlog:0.12, soillog:0.12, vinelog:0.12, diglog:0.12, growth:0.01, quest:0.01, offcap:120, evtfreq:0.01 };
  var DIG_PROP_IDS = ['plog', 'pmult', 'beelog', 'birdlog', 'soillog', 'vinelog', 'diglog', 'growth', 'quest', 'offcap', 'evtfreq'];
  var DIG_PROP_SET = {};
  DIG_PROP_IDS.forEach(function(p){ DIG_PROP_SET[p] = true; });
  function digPropValue(propId, level){ var c = DIG_PROP_COEF[propId]; return c ? c * level : 0; }
  function digFmtNum(x){ return String(Math.round(x * 100) / 100); }
  function digPropText(propId, level){
    var v = digPropValue(propId, level);
    switch(propId){
      case 'plog': return '全生産の対数 +' + digFmtNum(v);
      case 'pmult': return '全生産 ×' + (1 + v).toFixed(2);
      case 'beelog': return '蜂の対数 +' + digFmtNum(v);
      case 'birdlog': return '鳥の対数 +' + digFmtNum(v);
      case 'soillog': return '腐葉土の変換効率 +' + digFmtNum(v * HUMUS_SOILLOG_YIELD_PER * 100) + '%';
      case 'vinelog': return '蔦の対数 +' + digFmtNum(v);
      case 'diglog': return '発掘対数 寄与 +' + digFmtNum(v) + '（全装備で合算）';
      case 'growth': return '蔦の成長 ×' + (1 + v).toFixed(2);
      case 'quest': return 'クエスト速度 ×' + (1 + v).toFixed(2);
      case 'offcap': return 'オフライン上限 +' + Math.round(v) + '秒';
      case 'evtfreq': return 'イベント頻度 寄与 +' + digFmtNum(v) + '（全装備で合算）';
    }
    return propId;
  }
  /* Category tendency pools: material x inclusion, one weight
     table over the 10 properties per category. The flavour leads
     (bee -> beelog, bird -> birdlog, leaf -> soillog + growth,
     ...); the generic plog / pmult carry a small weight in every
     category, and every property has a nonzero weight in at
     least two categories. Each property slot rolls independently
     from its item's category table. */
  var DIG_CAT_DEFS = {
    amber: {
      bee:   { name:'蜂',   w:{ beelog:40, evtfreq:20, soillog:6, vinelog:6, plog:8, pmult:4, birdlog:4, growth:4, quest:4, diglog:4 } },
      petal: { name:'花弁', w:{ plog:30, pmult:25, beelog:10, growth:10, evtfreq:8, vinelog:5, soillog:4, quest:3, diglog:3, birdlog:2 } },
      feather:{ name:'羽根', w:{ quest:35, birdlog:30, evtfreq:10, plog:6, vinelog:5, pmult:4, beelog:3, growth:3, soillog:2, diglog:2 } },
      dew:   { name:'雫',   w:{ evtfreq:35, diglog:30, soillog:8, plog:6, pmult:5, beelog:5, vinelog:4, growth:3, quest:2, birdlog:2 } },
      seed:  { name:'種子', w:{ growth:35, vinelog:30, soillog:10, plog:6, pmult:4, beelog:4, evtfreq:4, quest:3, diglog:2, birdlog:2 } }
    },
    fossil: {
      bird:  { name:'鳥',   w:{ birdlog:40, quest:25, evtfreq:8, plog:6, vinelog:5, pmult:4, growth:4, beelog:3, soillog:3, diglog:2 } },
      fish:  { name:'魚',   w:{ diglog:35, soillog:30, evtfreq:8, plog:6, pmult:5, beelog:4, vinelog:4, growth:3, quest:3, birdlog:2 } },
      leaf:  { name:'葉',   w:{ soillog:35, growth:30, vinelog:10, plog:6, beelog:5, pmult:4, evtfreq:4, quest:2, diglog:2, birdlog:2 } },
      shell: { name:'貝',   w:{ soillog:35, pmult:25, plog:10, diglog:10, beelog:4, vinelog:4, growth:4, evtfreq:3, quest:3, birdlog:2 } },
      fang:  { name:'牙',   w:{ pmult:35, plog:30, quest:8, growth:8, vinelog:5, beelog:3, birdlog:3, soillog:3, evtfreq:3, diglog:2 } }
    }
  };
  var digUidSeq = 0;
  function digNewUid(){ digUidSeq++; return 'dg' + Date.now().toString(36) + 'x' + digUidSeq + 'x' + Math.floor(Math.random() * 1e9).toString(36); }
  function dig(){ if(!state.dig) state.dig = defaultDig(); return state.dig; }
  function digQuestDone(id){ var qs = vine2().quests; return !!(qs && qs[id] && qs[id].st === 'done'); }
  /* beta.51: excavation opens when the spine reaches it — mq8
     completed — derived from state like the rarity cap and the
     mq7 / mq10 slot derivations, so no new save field exists.
     The old 'roots' flag (the retired oq14) is read forever as
     an OR, so a save that opened excavation the old way is
     never locked out. */
  function digUnlocked(){
    var f = vine2().oqFlags;
    if(f && f.roots) return true;
    return digQuestDone('mq8');
  }
  /* beta.51: depth is ONE permanent counter on the dig state
     (state.dig.depth, folded from the old depth2 / depth3 flags
     by sanitizeDig). There is no ceiling: the counter is raised
     only by depth rewards (roots1 +1, oq15 +2, oq16 +3) through
     digGrantDepth. digTierMax keeps its name — it is still "the
     deepest tier the player may dig at" — and now simply reads
     the counter. */
  function digDepth(){
    var d = dig();
    var v = Math.floor(Number(d.depth) || 0);
    return v >= 1 ? v : 1;
  }
  function digTierMax(){ return digDepth(); }
  /* beta.72: the deepest-follow unlock, in the asc_t5 /
     hive_t1000 mould — the feature reads the achievement, and
     the achievement (dig_t100) reads stats.digMaxTier. Both
     halves are required here: the saved tierFollow flag alone
     never activates anything (an imported flag without the dig
     record behind it stays inert), and the metric alone does
     not switch the preference on. */
  function digFollowUnlocked(){
    return !!(state.ach && state.ach.dig_t100)
        && (state.stats ? (state.stats.digMaxTier || 0) : 0) >= 100;
  }
  function digGrantDepth(n){
    var add = Math.floor(Number(n) || 0);
    if(!(add > 0)) return digDepth();
    var d = dig();
    d.depth = digDepth() + add;
    /* beta.72: every depth increase funnels through here
       (roots1 / oq15 / oq16 rewards), so the follow hooks in at
       this one point: while the preference is on AND the unlock
       holds, the digging tier rides to the new deepest tier. */
    if(d.tierFollow && digFollowUnlocked()) d.tier = digDepth();
    digSig = '';
    return d.depth;
  }
  /* Rarity cap derives from quest / limit state (no save field):
     Uncommon by default, Rare once mq9 is done, Epic once mq11
     is done, Legendary only after the limit is broken. (beta.51:
     the Rare step moved from mq8 to mq9, so the milestones land
     in order — excavation at mq8, Rare at mq9, Epic at mq11.) */
  function digRarityCap(){
    var cap = 1;
    if(digQuestDone('mq9')) cap = 2;
    if(digQuestDone('mq11')) cap = 3;
    if(state.limitBroken) cap = 4;
    return cap;
  }
  /* Equipment slots: base 1, +1 each derived from mq7 and mq10
     completion, plus the permanent slotsBonus fed by equipSlot
     quest rewards — since beta.51 those are mq8, mq11 and mq14,
     so every slot now comes from the spine: maximum 6. (Saves
     that earned the old oq17 / oq18 slots keep them in
     slotsBonus; the bonus is never taken away.) */
  function equipSlotMax(){ return 1 + (digQuestDone('mq7') ? 1 : 0) + (digQuestDone('mq10') ? 1 : 0) + (dig().slotsBonus || 0); }
  /* beta.51 (spec §7): the "dig is new" marker. The soil TAB
     carries a 新規 badge from the moment excavation opens until
     the soil pane is first opened, and the soil card's own
     newtag lights over the same span. The seen flag is a
     device-local localStorage key — deliberately NOT save data:
     it is a reading marker, not game state, so it never enters
     exports, imports or the save-compat surface. A save migrated
     from before the marker existed simply shows the badge until
     its first soil visit, like the existing news tags behave.
     alpha.88: the key is composed from the line prefix like the
     save keys — it is per-line UI state, and on a shared origin
     one line's visit should not settle another line's first-run
     marker. (Under prod the composed value is unchanged.) */
  var DIG_SEEN_KEY = LINE_KEY_PREFIX + 'digseen-v1';
  function digSeenGet(){ try { return !!localStorage.getItem(DIG_SEEN_KEY); } catch(e){ return true; } }
  function digSeenSet(){ try { localStorage.setItem(DIG_SEEN_KEY, '1'); } catch(e){} }
  function digUnseen(){ return digUnlocked() && !digSeenGet(); }
  function digItemByUid(uid){
    var items = dig().items || [];
    for(var i = 0; i < items.length; i++){ if(items[i].uid === uid) return items[i]; }
    return null;
  }
  function digEquippedItems(){
    var d = dig(), out = [];
    (d.equipped || []).forEach(function(uid){ var it = digItemByUid(uid); if(it) out.push(it); });
    return out;
  }
  function digItemName(it){ var c = DIG_CAT_DEFS[it.mat] && DIG_CAT_DEFS[it.mat][it.cat]; return (c ? c.name : it.cat) + 'の' + (DIG_MAT_NAMES[it.mat] || it.mat); }
  /* ---- property aggregates over EQUIPPED items only ---- */
  function digPropLogSum(propId){
    if(!state.dig) return 0;
    var L = 0;
    digEquippedItems().forEach(function(it){
      it.props.forEach(function(p){ if(p === propId) L += digPropValue(p, it.level); });
    });
    return L;
  }
  function digEquipLogSum(){
    if(!state.dig) return 0;
    var L = 0;
    digEquippedItems().forEach(function(it){
      it.props.forEach(function(p){
        if(p === 'plog') L += digPropValue(p, it.level);
        else if(p === 'pmult') L += Math.log10(1 + digPropValue(p, it.level));
      });
    });
    return L;
  }
  function digOffcapSec(){
    if(!state.dig) return 0;
    var s = 0;
    digEquippedItems().forEach(function(it){
      it.props.forEach(function(p){ if(p === 'offcap') s += digPropValue(p, it.level); });
    });
    return s;
  }
  function digFactorMult(propId, invert){
    if(!state.dig) return 1;
    var m = 1;
    digEquippedItems().forEach(function(it){
      it.props.forEach(function(p){ if(p === propId){ var f = 1 + digPropValue(p, it.level); m *= invert ? 1 / f : f; } });
    });
    return m;
  }
  /* alpha.189: the equipped items' combined effect as display
     chunks — one per property kind actually in force (zero /
     neutral kinds are not named), shared by the stats table's
     equipment row and the equipment pane's own totals line so
     the two screens can never disagree. Read-only: the parts
     are the existing aggregates (digPropLogSum / digFactorMult /
     digOffcapSec — and, since alpha.205, digEvtMult for the
     event-frequency chunk; since alpha.208, digLogMult for the
     diglog chunk) formatted, nothing is recomputed
     differently. */
  function digEquipTotalsParts(){
    var parts = [];
    if(!state.dig) return parts;
    var v, m;
    v = digPropLogSum('plog');    if(v > 0) parts.push('全対数 +' + digFmtNum(v));
    m = digFactorMult('pmult');   if(m > 1) parts.push('全生産 ×' + fmtMultCore(m));
    v = digPropLogSum('beelog');  if(v > 0) parts.push('蜂対数 +' + digFmtNum(v));
    v = digPropLogSum('birdlog'); if(v > 0) parts.push('鳥対数 +' + digFmtNum(v));
    v = digPropLogSum('soillog'); if(v > 0) parts.push('腐葉効率 +' + digFmtNum(v * HUMUS_SOILLOG_YIELD_PER * 100) + '%');
    v = digPropLogSum('vinelog'); if(v > 0) parts.push('蔦対数 +' + digFmtNum(v));
    m = digFactorMult('growth');  if(m > 1) parts.push('成長 ×' + fmtMultCore(m));
    m = digFactorMult('quest');   if(m > 1) parts.push('クエ速 ×' + fmtMultCore(m));
    m = digEvtMult();             if(m < 1) parts.push('イベ頻 ×' + fmtMultCore(1 / m));
    m = digLogMult();             if(m > 1) parts.push('発掘対数 ×' + fmtMultCore(m));
    v = digOffcapSec();           if(v > 0) parts.push('オフ上限 +' + (v >= 3600 ? fmtTime(v) : Math.round(v) + '秒'));
    return parts;
  }
  function digGrowthMult(){ return digFactorMult('growth', false); }
  function digQuestMult(){ return digFactorMult('quest', false); }
  /* alpha.205: the evtfreq aggregate is NO LONGER a per-prop
     compound (digFactorMult's form stays for pmult / growth /
     quest only). あけ's call: every equipped evtfreq value is
     SUMMED first (digPropLogSum — duplicates count in full),
     then passed through ONE saturating curve: the event
     interval multiplier is 1 - DIG_EVT_SAT * S / (S + K). The
     shortening approaches DIG_EVT_SAT (25%) asymptotically and
     can never compound towards zero, however deep the dig
     levels grow; there is deliberately no clamp — the curve
     itself is the ceiling. Identity at S = 0. Both constants
     are placeholders. */
  var DIG_EVT_SAT = 0.25, DIG_EVT_K = 2;
  function digEvtMult(){
    var s = digPropLogSum('evtfreq');
    if(!(s > 0)) return 1;
    return 1 - DIG_EVT_SAT * s / (s + DIG_EVT_K);
  }
  /* alpha.208: the diglog （発掘対数） aggregate, same grammar
     as digEvtMult: every equipped diglog value is SUMMED first
     (digPropLogSum — duplicates count in full), then the sum
     passes through ONE saturating curve in log space: the
     effective log is DIG_LOG_SAT * S / (S + K), so the survey
     multiplier 10^(that) approaches x2.5 (log +0.4) only
     asymptotically. あけ's guard against mandatory gear: the
     whole channel stays inside "nice to have, never required",
     however much diglog a player stacks — no clamp, the curve
     itself is the ceiling. Identity at S = 0. Both constants
     are placeholders. */
  var DIG_LOG_SAT = 0.4, DIG_LOG_K = 3;
  function digLogMult(){
    var s = digPropLogSum('diglog');
    if(!(s > 0)) return 1;
    return Math.pow(10, DIG_LOG_SAT * s / (s + DIG_LOG_K));
  }
  function digProdSig(){
    if(!state.dig) return '';
    return digEquippedItems().map(function(it){ return it.uid + ':' + it.level + ':' + it.props.join('.'); }).join(',');
  }
  /* ---- item generation (one code path for real finds and the
     verification hook's pure rolls) ---- */
  function digRollProp(mat, cat){
    var def = DIG_CAT_DEFS[mat] && DIG_CAT_DEFS[mat][cat];
    var w = def ? def.w : null;
    if(!w) return 'plog';
    var tot = 0, id;
    for(id in w) tot += w[id];
    var roll = Math.random() * tot;
    for(id in w){ roll -= w[id]; if(roll <= 0) return id; }
    return 'plog';
  }
  function digRollRarity(){
    var cap = digRarityCap(), tot = 0, i;
    for(i = 0; i <= cap; i++) tot += DIG_RARITY_W[i];
    var roll = Math.random() * tot;
    for(i = 0; i <= cap; i++){ roll -= DIG_RARITY_W[i]; if(roll <= 0) return i; }
    return 0;
  }
  function digMakeItem(tier, opts){
    opts = opts || {};
    var t = digTierN(tier);
    var mat = (opts.mat === 'amber' || opts.mat === 'fossil') ? opts.mat : (Math.random() < 0.5 ? 'amber' : 'fossil');
    var cats = Object.keys(DIG_CAT_DEFS[mat]);
    var cat = (typeof opts.cat === 'string' && DIG_CAT_DEFS[mat][opts.cat]) ? opts.cat : cats[Math.floor(Math.random() * cats.length)];
    var band = digBandFor(t);
    var level = (opts.level != null && isFinite(Number(opts.level))) ? Math.floor(Number(opts.level)) : band[0] + Math.floor(Math.random() * (band[1] - band[0] + 1));
    if(level < 1) level = 1;
    var rarity = (opts.rarity != null && isFinite(Number(opts.rarity))) ? Math.min(4, Math.max(0, Math.floor(Number(opts.rarity)))) : digRollRarity();
    var props = [];
    for(var i = 0; i < rarity + 1; i++) props.push(digRollProp(mat, cat));
    return { uid: digNewUid(), mat: mat, cat: cat, level: level, rarity: rarity, props: props };
  }
  /* ---- the excavation loop ---- */
  var digRecentFinds = []; /* session-only, last 5, like evtHistory */
  function digNoteFind(text){
    digRecentFinds.unshift(text);
    if(digRecentFinds.length > 5) digRecentFinds.length = 5;
  }
  /* alpha.201: the find side's OWN seed draw. The harvest draw
     (rollSeedType / seedPoolTypes in 21-fruit-harvest) must
     never name dig — あけ's ruling: dig seeds enter only from
     finds — so the find draw is separate: the same shape as the
     harvest draw (half 全増加， the rest split evenly over the
     unlocked pool), with 'dig' standing in the pool beside the
     element types. Digging itself is the gate, so dig is in
     this pool whenever a find can happen at all. */
  function digFindSeedType(){
    if(Math.random() < 0.5) return 'all';
    var pool = seedPoolTypes().concat(['dig']);
    return pool[Math.floor(Math.random() * pool.length)];
  }
  /* alpha.201: the rare specialized-seed drop （あけ's sizing,
     2026-12-11: 「たまーに、気づいたら増えてるぐらい」). Every
     find — seed, amber or fossil — rolls this once: on a hit,
     ONE seed of a random dig kind joins the specialized stock.
     This is the ONLY birthplace of dig specialized seeds: the
     birds' craft never yields them and breeding only
     multiplies stock already held. PROVISIONAL rate. The grant
     is quiet: it rides the recent-finds feed like any seed
     find, with no fanfare of its own. */
  var DIG_SP_SEED_CHANCE = 0.02;
  function digRollSpSeedDrop(){
    if(Math.random() >= DIG_SP_SEED_CHANCE) return null;
    var kinds = spKindsOfType('dig');
    if(!kinds.length) return null;
    var kd = kinds[Math.floor(Math.random() * kinds.length)];
    addSpKindStock(kd.key, 1);
    digNoteFind('種：' + spKindSeedName(kd.key) + ' ×1');
    return kd.key;
  }
  function digGrantFind(tier){
    var d = dig();
    var spDrop = digRollSpSeedDrop();
    var t = digTierN(tier);
    var w = digFindWFor(t);
    var tot = w.seed + w.amber + w.fossil;
    var roll = Math.random() * tot;
    var kind = 'seed';
    if(roll < w.seed) kind = 'seed';
    else if(roll < w.seed + w.amber) kind = 'amber';
    else kind = 'fossil';
    if(kind === 'seed'){
      var n = 1 + Math.floor(Math.random() * 3);
      var type = digFindSeedType();
      addSeedStock(type, n);
      var sname = type;
      for(var si = 0; si < SEED_TYPES.length; si++){ if(SEED_TYPES[si].id === type){ sname = SEED_TYPES[si].name || type; break; } }
      digNoteFind('種：' + sname + ' ×' + n);
      return { kind:'seed', type:type, n:n, spDrop: spDrop };
    }
    var it = digMakeItem(t, { mat: kind });
    /* beta.56: auto-dismantle and the cap, judged HERE — the
       single moment a new item arrives. Existing holdings are
       never re-scanned (decided: new acquisitions only, for
       load), and digGrantFind is the one path every find takes,
       offline settlement included, so the judgement lands for
       every arrival exactly once. A fresh item is never
       equipped or protected, so the lock / equipped exemptions
       hold structurally. The auto rule is checked first; the
       cap catches what the rule lets through when the inventory
       is full, and either way the find becomes points on the
       spot instead of entering the list. beta.66: the rule is
       read through digFilterPicks, so its polarity decides
       whether the matches convert (the dismantle list) or
       everything but the matches converts (the keep list);
       with no active condition it claims nothing either way. */
    var autoWhy = '';
    if(digFilterPicks(d.autoFilter, it)) autoWhy = '自動分解';
    else if((d.items || []).length >= DIG_ITEM_CAP) autoWhy = '所持上限のため自動分解';
    if(autoWhy){
      var ay = digDismantleYield(it);
      d.points = (d.points || 0) + ay;
      digSupplyAmt(ay); /* alpha.161: auto-dismantle credit site */
      d.totalFound = (d.totalFound || 0) + 1;
      digNoteFind(digItemName(it) + '（' + DIG_RARITY_NAMES[it.rarity] + '・Lv' + it.level + '）→ ' + autoWhy + ' +' + ay + 'pt');
      v2FindNotify('発掘 <b>' + digItemName(it) + '</b>（' + DIG_RARITY_NAMES[it.rarity] + '・Lv' + it.level + '）は' + autoWhy + 'で <b>' + ay + ' pt</b> に変えたわ');
      /* beta.60: deliberately NO digSig invalidation here.
         The item never entered the inventory, so the skeleton
         cannot change; what moved — points, totalFound and the
         recent-finds feed — is refreshed by digVolatileSync.
         Clearing digSig here (as this branch did before) made
         an at-cap player's pane rebuild once a second for as
         long as finds kept converting, which was half of the
         beta.60 freeze. */
      return { kind: kind, item: it, auto: autoWhy, yield: ay, spDrop: spDrop };
    }
    d.items.push(it);
    d.totalFound = (d.totalFound || 0) + 1;
    digNoteFind(digItemName(it) + '（' + DIG_RARITY_NAMES[it.rarity] + '・Lv' + it.level + '）');
    v2FindNotify('発掘 <b>' + digItemName(it) + '</b>（' + DIG_RARITY_NAMES[it.rarity] + '・Lv' + it.level + '）');
    digSig = '';
    return { kind: kind, item: it, spDrop: spDrop };
  }
  function digProcessFinds(){
    /* one processing pass is one batching unit: however many
       finds it grants, the player sees a single toast */
    v2BatchBegin();
    var d = dig(), guard = 0;
    /* alpha.90: cost, progress and the completion judgement
       all live in the BN domain now (the tier cannot change
       mid-loop, so the requirement is read once). A progress
       that somehow still holds an old plain number is lifted
       through toBN first — sanitizeDig already converts on
       load, this is the belt-and-braces for in-session paths. */
    var req = digReqBN(d.tier || 1);
    d.prog = toBN(d.prog);
    while(guard < 50){
      if(bnCmp(d.prog, req) < 0) break;
      d.prog = bnSub(d.prog, req);
      d.totalDug = (d.totalDug || 0) + 1;
      /* beta.72: record the deepest tier actually dug at —
         the dig achievements' metric (stats.digMaxTier). It is
         written here, in the one loop that turns survey
         progress into finds, so it counts real digs only:
         never the reached depth on its own, and never the
         debug hook's forceFind. */
      var dugTier = digTierN(d.tier);
      if(state.stats && dugTier > (state.stats.digMaxTier || 0)) state.stats.digMaxTier = dugTier;
      digGrantFind(d.tier);
      guard++;
    }
    v2BatchEnd();
  }
  /* alpha.161: the dig specialized kinds' supply line
     (PROPOSAL — Muse's design, awaiting あけ's review; the
     four dig kinds' pools had no supply path at all, so every
     dig-kind effect sat at the identity). The player assigns
     ONE dig kind in the dig pane (state.dig.spAssign, free to
     change, no cost); from then on, a fixed share of every
     survey-point and dismantle-point gain flows into that
     kind's specialized pool through addSpKindPt — the one
     deposit function, so the alpha.155 passive split (the
     same kind's passive pool at PASSIVE_SHARE) rides along
     by construction. Unassigned ('' — every pre-alpha.161
     save) nothing flows and dig plays exactly as before.
     The share and the per-deposit cap are PROVISIONAL
     constants on the tight side: the share is a plain
     fraction of the gain (never a multiplier on it), and a
     single deposit is capped at the pools' own sanitize cap
     (1e12), so no single accrual can overflow a pool past
     what a load would keep anyway. */
  var DIG_SUPPLY_SHARE = 0.25;
  var DIG_SUPPLY_CAP = 1e12;
  function digSpAssign(){
    var a = dig().spAssign;
    if(typeof a !== 'string' || !a) return '';
    var kd = (typeof spKindDef === 'function') ? spKindDef(a) : null;
    return (kd && kd.type === 'dig') ? a : '';
  }
  function digSetSpAssign(key){
    var kd = (typeof spKindDef === 'function') ? spKindDef(key) : null;
    if(!kd || kd.type !== 'dig') return;
    var d = dig();
    if(d.spAssign === key){
      d.spAssign = '';
      toast('特化種への供給を止めたわ', 'ntDigOp');
    }else{
      d.spAssign = key;
      toast('調査と分解で得た pt の一部を「' + kd.name + '」へ流すわ', 'ntDigOp');
    }
  }
  /* the dismantle-side supply: amt is plain points just
     credited to d.points (manual / bulk / auto dismantle and
     the offline bulk conversion all call this at their one
     credit site each) */
  function digSupplyAmt(amt){
    var key = digSpAssign();
    if(!key || !(amt > 0)) return;
    addSpKindPt(key, Math.min(amt * DIG_SUPPLY_SHARE, DIG_SUPPLY_CAP));
  }
  /* the survey-side supply: inc is the BN increment about to
     land in d.prog, read back unfloored (per-tick increments
     are often fractional) and saturating at the deposit cap
     instead of overflowing */
  function digSupplySurvey(inc){
    var key = digSpAssign();
    if(!key || bnCmp(inc, BN_ZERO) <= 0) return;
    addSpKindPt(key, bnNumCapped(bnMulNum(inc, DIG_SUPPLY_SHARE), DIG_SUPPLY_CAP));
  }
  function digSurveyAccrue(sec){
    if(!digUnlocked() || !(sec > 0)) return;
    var d = dig();
    /* alpha.90: the progress stock is BN, so it grows past the
       old double ceiling instead of overflowing into Infinity.
       alpha.91: the strand count is a BN now too (the 1e15
       readback saturation is gone), so the increment is
       composed in two ranges. While the strand count fits the
       old double range the increment is the same double the
       old code added (strand count x DIG_RATE x seconds, read
       back through bnFloorNumCapped at exactly the value the
       saturated readback produced); past it, the increment is
       composed in log space (bnMulNum), so the survey rate —
       strands x 0.0001 pt/s — keeps scaling with the true
       strand count instead of pinning at 1e11 pt/s, and no
       double materialisation can overflow on the way. The
       rate formula itself is unchanged. */
    var strands = vine2Strands();
    var inc = bnCmp(strands, bnFromNumber(1e15)) <= 0
      ? bnFromNumber(bnFloorNumCapped(strands, 1e15) * DIG_RATE * sec)
      : bnMulNum(strands, DIG_RATE * sec);
    /* alpha.98: the survey knobs' income side — the conversion
       efficiency (sv_conv) at the strand -> pt stage and the
       final gain multiplier (sv_gain) on the composed increment.
       Both are exactly 1 at level 0, and the increment is only
       recomposed when a knob is actually grown. */
    var convM = digSurveyConvMult(), gainM = digSurveyGainMult();
    if(convM !== 1) inc = bnMulNum(inc, convM);
    if(gainM !== 1) inc = bnMulNum(inc, gainM);
    /* alpha.148: the dig.survey kind （調査速度） multiplies
       the increment beside the primal knobs (pool empty today:
       identity until a supply line exists) */
    var kindM = spKindSurveyMult();
    if(kindM !== 1) inc = bnMulNum(inc, kindM);
    /* alpha.201: the dig BASIC seed's survey share and the
       basic dig株's banked harvest passive join the same
       increment — the seed factor at its 0.25 channel weight
       (seedChanMult) and the passive as its own multiplier
       (passiveMult('dig'), fed by basic dig fruit harvests at
       PASSIVE_K.dig). Both are exactly 1 while no dig株 has
       ever grown, so the accrual is untouched until then. */
    var seedM = seedChanMult('dig', 'survey');
    if(seedM !== 1) inc = bnMulNum(inc, seedM);
    var pasvM = passiveMult('dig');
    if(pasvM !== 1) inc = bnMulNum(inc, pasvM);
    /* alpha.208: the equipment diglog （発掘対数） joins the
       same increment as its saturated multiplier (digLogMult).
       Identity while no diglog is equipped, so every existing
       save accrues exactly as before. */
    var dlogM = digLogMult();
    if(dlogM !== 1) inc = bnMulNum(inc, dlogM);
    d.prog = bnAdd(toBN(d.prog), inc);
    /* alpha.161: the supply share of this accrual — the one
       survey credit site (the offline settlement accrues
       through this same function, so both flows are covered) */
    digSupplySurvey(inc);
    digProcessFinds();
  }
  /* alpha.91: the survey readouts' strand count and rate, as
     text. In the old double range both are the exact strings
     the pre-alpha.91 code produced (raw integer strands, the
     rate rounded to 2 decimals); past it they render through
     fmt / a BN rate, finite at any magnitude. */
  function digStrandText(){
    var s = vine2Strands();
    /* alpha.203: the floored readback is a raw m x 10^e double
       product, and String() printed its float dust verbatim
       (47366.99999999999999 / 47367.000000000001) whenever the
       product was inexact — about a ninth of all counts. The
       strand count is an exact integer (vine2Strands is
       floored), so Math.round restores it digit for digit;
       strings that were already exact are byte-identical. */
    return bnCmp(s, bnFromNumber(1e15)) <= 0 ? String(Math.round(bnFloorNumCapped(s, 1e15))) : fmt(s);
  }
  function digRateText(){
    var s = vine2Strands();
    /* alpha.98: the readout carries the survey knobs' income
       side (conversion x final gain), so the displayed rate is
       the rate the survey actually accrues at. alpha.201: the
       composition mirrors digAccrue exactly — the kind factor,
       the basic seed's survey share and the basic harvest
       passive ride along. alpha.208: the equipment diglog's
       saturated multiplier rides along too. */
    var m = digSurveyConvMult() * digSurveyGainMult() * spKindSurveyMult() * seedChanMult('dig', 'survey') * passiveMult('dig') * digLogMult();
    if(bnCmp(s, bnFromNumber(1e15)) <= 0) return String(Math.round(bnFloorNumCapped(s, 1e15) * DIG_RATE * m * 100) / 100);
    return fmt(bnMulNum(s, DIG_RATE * m));
  }
  /* alpha.161: the supply line's readouts. The rate text
     mirrors digRateText's composition exactly, with the
     supply share folded in — it is the survey inflow the
     assignment currently earns, before the dismantle side's
     per-event share. The line itself is a volatile readout
     (stable id, refreshed by digVolatileSync): the survey
     rate moves with the strand count, so it must never join
     the rebuild signature. */
  function digSupplyRateText(){
    var s = vine2Strands();
    var m = digSurveyConvMult() * digSurveyGainMult() * spKindSurveyMult() * seedChanMult('dig', 'survey') * passiveMult('dig') * digLogMult() * DIG_SUPPLY_SHARE;
    if(bnCmp(s, bnFromNumber(1e15)) <= 0) return String(Math.round(bnFloorNumCapped(s, 1e15) * DIG_RATE * m * 100) / 100);
    return fmt(bnMulNum(s, DIG_RATE * m));
  }
  function digAssignText(){
    var key = digSpAssign();
    if(!key) return '特化種への供給は未設定。調査と分解で得た pt の ' + Math.round(DIG_SUPPLY_SHARE * 100) + '% を、選んだ発掘の特化種へ流せるわ。';
    var kd = spKindDef(key);
    return '供給先は「' + (kd ? kd.name : key) + '」（現在のプール ' + fmt(spKindPt(key)) + ' pt）。調査から約 ' + digSupplyRateText() + ' pt/秒と、分解ポイントの ' + Math.round(DIG_SUPPLY_SHARE * 100) + '% が流れ込むわ。';
  }
  function digTick(dt){
    if(!digUnlocked() || !(dt > 0)) return;
    digSurveyAccrue(dt);
  }
  /* alpha.121: the offline half of the finds conversion.
     Online, digTick accrues every nominal tick and each
     accrual converts at most 50 finds, so an hour online
     converts at most 50 x 14,400. The historical offline
     settlement accrued per chunk but converted only through
     that accrual's own single pass — 50 finds per hour —
     leaving the rest of the progress unconverted on the
     player's return (the parity measurement, 2026-12-04:
     3,600 finds converted against the online branch's
     47,875,111 over 72h). This settles a chunk the online
     way: accrue the chunk (whose own pass converts its first
     50), then keep converting until the chunk's
     tick-equivalent allowance is spent or the progress runs
     out. The first finds of the settlement go through the
     real digGrantFind path (real items fill the inventory as
     they would online); past a plain-count bound the
     remainder converts in bulk at the tier's expectations
     (digBulkConvertFinds). A hidden tab converts nothing,
     exactly as digProcessFinds already refuses there — the
     accrued progress simply stays for the next pass. */
  var DIG_OFFLINE_INDIVIDUAL = 1000; /* real grants per chunk before bulk conversion */
  function digOfflineSettle(sec){
    if(!digUnlocked() || !(sec > 0)) return;
    var d = dig();
    var allowance = 50 * Math.round(sec / 0.25);
    var before = d.totalDug || 0;
    digSurveyAccrue(sec);
    var converted = (d.totalDug || 0) - before;
    if(typeof document !== 'undefined' && document.hidden) return;
    var individual = converted;
    v2BatchBegin();
    while(converted < allowance){
      var req = digReqBN(d.tier || 1);
      d.prog = toBN(d.prog);
      if(bnCmp(d.prog, req) < 0) break;
      if(individual < DIG_OFFLINE_INDIVIDUAL){
        var b2 = d.totalDug || 0;
        digProcessFinds();
        var made = (d.totalDug || 0) - b2;
        if(made <= 0) break;
        converted += made;
        individual += made;
        continue;
      }
      var avail = digFloorDivCapped(d.prog, req, allowance - converted);
      if(avail <= 0) break;
      digBulkConvertFinds(avail);
      converted += avail;
    }
    v2BatchEnd();
  }
  /* floor(a / b) for BNs, capped: returns cap when the true
     quotient is at least cap. Log-space estimate, corrected
     exactly against BN comparisons. */
  function digFloorDivCapped(a, b, cap){
    if(bnCmp(bnMulNum(b, cap), a) <= 0) return cap;
    var q = Math.floor(Math.pow(10, bnLog10(a) - bnLog10(b)));
    if(!(q >= 0)) q = 0;
    if(q > cap) q = cap;
    var guard = 0;
    while(q < cap && bnCmp(bnMulNum(b, q + 1), a) <= 0 && guard++ < 8) q++;
    while(q > 0 && bnCmp(bnMulNum(b, q), a) > 0 && guard++ < 16) q--;
    return q;
  }
  /* Bulk conversion of n finds at the current tier, at the
     exact expectations of the real draw: the kind split from
     digFindWFor; seeds at their mean count (2 per find) and
     the real type distribution (half 'all', else uniform
     over the unlocked pool); items at the mean dismantle
     yield — the rarity expectation over DIG_RARITY_W
     truncated at the current cap, times the level
     expectation over the tier's band, times 2 (the yield
     formula itself). By the time bulk conversion runs, the
     chunk's individual path has already filled the inventory
     the way online play would; what remains would convert
     to points at the item cap or through the auto-dismantle
     filter, so the bulk books item finds as points. The
     conversion count itself (totalDug) is exact; seeds,
     points and totalFound are expectations — over the
     counts involved, the real draw's own spread around them
     is far below one part in a thousand. */
  function digBulkConvertFinds(n){
    var d = dig();
    var t = digTierN(d.tier || 1);
    d.prog = bnSub(toBN(d.prog), bnMulNum(digReqBN(t), n));
    var w = digFindWFor(t);
    var tot = w.seed + w.amber + w.fossil;
    var seedFinds = n * (w.seed / tot);
    var itemFinds = n * ((w.amber + w.fossil) / tot);
    if(seedFinds > 0){
      var seeds = seedFinds * 2;
      addSeedStock('all', Math.round(seeds * 0.5));
      var pool = seedPoolTypes();
      for(var i = 0; i < pool.length; i++) addSeedStock(pool[i], Math.round(seeds * 0.5 / pool.length));
    }
    var itemCount = Math.round(itemFinds);
    if(itemCount > 0){
      var cap = digRarityCap(), wsum = 0, esum = 0;
      for(var ri = 0; ri <= cap && ri < DIG_RARITY_W.length; ri++){ wsum += DIG_RARITY_W[ri]; esum += (ri + 1) * DIG_RARITY_W[ri]; }
      var eYield = (esum / wsum) * (t + 3.5) * 2;
      var bulkPts = Math.round(itemFinds * eYield);
      d.points = (Number(d.points) || 0) + bulkPts;
      digSupplyAmt(bulkPts); /* alpha.161: offline bulk-conversion credit site */
      d.totalFound = (d.totalFound || 0) + itemCount;
      v2FindNotifyBulk(itemCount);
    }
    d.totalDug = (d.totalDug || 0) + n;
    if(state.stats && t > (state.stats.digMaxTier || 0)) state.stats.digMaxTier = t;
    digNoteFind('発掘で ' + n + ' 件の発見があった');
    digSig = '';
  }
  function digSetTier(t){
    var d = dig();
    d.tier = Math.min(digTierMax(), Math.max(1, Math.floor(Number(t) || 1)));
    /* beta.72: every manual tier path funnels through here
       (steppers, the numeric input, the deepest button).
       Setting a tier BELOW the deepest switches the follow
       off — the player's explicit choice wins — while landing
       exactly on the deepest (the 最深部 button included)
       leaves the preference untouched. */
    if(d.tierFollow && d.tier < digTierMax()) d.tierFollow = false;
    digSig = '';
  }
  /* ---- equip / dismantle / reroll ---- */
  function digEquip(uid){
    var d = dig();
    if(!digItemByUid(uid)) return false;
    if(d.equipped.indexOf(uid) >= 0) return false;
    if(d.equipped.length >= equipSlotMax()) return false;
    d.equipped.push(uid);
    digSig = '';
    return true;
  }
  function digUnequip(uid){
    var d = dig();
    var i = d.equipped.indexOf(uid);
    if(i < 0) return false;
    d.equipped.splice(i, 1);
    digSig = '';
    return true;
  }
  /* alpha.150 （便4): the dig.dism kind multiplier folds in
     HERE, at the single dismantle-side computation, so every
     path (manual / bulk / auto) and every display credits the
     same effective value — and the reroll cost below, anchored
     to this yield, follows it automatically (the beta.67 note
     there already prescribes exactly this). Points stay
     integral: the product is floored (never rounds a gain up).
     At dig.dism pt 0 the multiplier is exactly 1 and this is
     the old fixed formula, unchanged.
     alpha.201: the dig BASIC seed's dism share (seedChanMult
     at the 0.25 channel weight) folds in at the same single
     site, so the reroll anchor follows it too. Identity while
     no dig株 grows. */
  function digDismantleYield(it){ return Math.floor((it.rarity + 1) * it.level * 2 * spKindDismMult() * seedChanMult('dig', 'dism')); }
  function digDismantle(uid){
    var d = dig();
    if(d.equipped.indexOf(uid) >= 0) return false;
    var idx = -1;
    for(var i = 0; i < d.items.length; i++){ if(d.items[i].uid === uid){ idx = i; break; } }
    if(idx < 0) return false;
    /* beta.55: a protected (locked) item is never dismantled —
       not by hand, not in bulk, not automatically. The promise
       of the lock is the same on every path; unprotect first. */
    if(d.items[idx].lock) return false;
    var y = digDismantleYield(d.items[idx]);
    d.items.splice(idx, 1);
    d.points = (d.points || 0) + y;
    digSupplyAmt(y); /* alpha.161: the dismantle credit site (manual / bulk / modal all funnel here) */
    if(digRerollUid === uid) digRerollUid = null;
    digSig = '';
    return y;
  }
  /* beta.67: the reroll cost is anchored to the item's OWN
     effective dismantle value — digDismantleYield is the single
     dismantle-side computation and every dismantle path (manual,
     bulk, auto) credits exactly that, so the base below is by
     construction what this item would yield if dismantled right
     now. If a dismantle-gain multiplier is ever folded into the
     yield, the cost follows it automatically; the cost formula
     must never re-derive the yield on its own. The lock factor
     is the table (locks+1)!/2 — 0.5 / 1 / 3 / 12 / 60 for 0..4
     locks — times a flat 1.5, so the effective multipliers are
     x0.75 / x1.5 / x4.5 / x18 / x90: locking is cheap for the
     first slot and jumps factorially after that (decided
     2026-12-01, replacing the old linear 10 x (locks+1) x
     (1 + 0.1Lv) x (rarity+1), under which a 4-lock reroll cost
     only ~2.5x the item's own dismantle value). Locks can never
     exceed 4: at least one property must stay unlocked
     (digReroll refuses a full lock), and no item carries more
     than 5 properties, so the table covers every real case;
     the index is clamped regardless. */
  var DIG_REROLL_LOCK_MULT = [0.5, 1, 3, 12, 60];
  /* alpha.210: the dig.reroll KIND's relief (spKindRerollRelief,
     25-bird-phase.js) folds in HERE, on the lock ladder only:
     each step ratio r of the table (x2 / x3 / x4 / x5) is
     replaced by 1 + (r - 1)(1 - s) and the ladder is rebuilt
     from the 0-lock base — so 0 locks never moves, and the
     factorial cliff softens towards its top (at s = 25% the
     4-lock factor reads about x42.7 instead of x90; at the
     unreachable asymptote s = 0.5, about x16.9). A separate
     frame from the basic seed's flat division below: the
     basic seed is wide and shallow on the whole cost, the
     kind works the lock cliff only. Identity while the
     kind's pools stand at 0. */
  function digRerollLockMult(k){
    var s = spKindRerollRelief();
    if(!(s > 0) || k <= 0) return DIG_REROLL_LOCK_MULT[k];
    var m = DIG_REROLL_LOCK_MULT[0];
    for(var i = 1; i <= k; i++){
      var r = DIG_REROLL_LOCK_MULT[i] / DIG_REROLL_LOCK_MULT[i - 1];
      m *= 1 + (r - 1) * (1 - s);
    }
    return m;
  }
  function digRerollCost(it, lockedCount){
    var k = Math.floor(Number(lockedCount) || 0);
    if(k < 0) k = 0;
    if(k > DIG_REROLL_LOCK_MULT.length - 1) k = DIG_REROLL_LOCK_MULT.length - 1;
    /* alpha.201: the dig BASIC seed's reroll share divides the
       cost (seedChanMult at the 0.25 channel weight) — the
       basic-seed side of the dig.reroll dial. The cost is
       ceiled after the division, so it never rounds below the
       divided value. Identity while no dig株 grows. */
    return Math.ceil(digDismantleYield(it) * digRerollLockMult(k) * 1.5 / seedChanMult('dig', 'reroll'));
  }
  function digReroll(uid, lockedIdx){
    var d = dig();
    var it = digItemByUid(uid);
    if(!it) return false;
    var locked = {};
    (lockedIdx || []).forEach(function(i){ locked[i] = true; });
    var lockedCount = 0, i;
    for(i = 0; i < it.props.length; i++){ if(locked[i]) lockedCount++; }
    if(lockedCount >= it.props.length) return false;
    var cost = digRerollCost(it, lockedCount);
    if((d.points || 0) < cost) return false;
    d.points -= cost;
    for(i = 0; i < it.props.length; i++){
      if(!locked[i]) it.props[i] = digRollProp(it.mat, it.cat);
    }
    digSig = '';
    return cost;
  }
  /* ================= beta.55: inventory UI / filters / bulk ==
     The equipment list is rebuilt around one item component in
     two densities (grid / list — the same part, not two UIs),
     a detail modal that carries every command (equip / dismantle
     / reroll / protect), and three filter systems that share the
     shape, the sanitizer (06-state) and the matcher below while
     keeping SEPARATE states: the display filter (session only),
     the bulk-select filter (session only) and the auto-dismantle
     rule (stored on state.dig). Filter editing is staged like
     the bird work (beta.45/49): edits live in digFilterStage
     and land only on 決定； closing discards them.
     alpha.129: the mail-style rework (spec addenda 2026-12-01 /
     2026-12-05). The bulk-select filter system is ABOLISHED —
     it was session-only, so nothing migrates — and bulk
     selection now reads the DISPLAY filter's narrowed set
     （表示中を全選択）, mail-app style. Filters are two systems
     (display / auto-dismantle), edited on ONE tabbed screen.
     The toolbar is three fixed rows (view toggle + size-step
     pulldown + funnel / bulk-dismantle / auto status), and
     each view mode carries its own 3-step size (grid 3/4/5
     columns, list row densities), remembered in settings. */
  /* Robust numeric input (spec §2-5, a hard requirement):
     exponent notation is accepted (1e5, 2.5e9, 1.35E9), full-
     width forms fold to half-width, and anything uninterpretable
     — symbols, emoji, blanks, negatives, values that overflow
     to Infinity — is NOT adopted: the caller's fallback (the
     previously valid value) is returned instead. Adopted values
     are integers clamped to [1, 1e6], so the result is always
     finite and safe for logic and saves. What the player sees
     is always re-rendered from the stored value, never from
     the typed string. */
  function digParseFilterNum(str, fallback){
    var fb = Number(fallback);
    fb = (isFinite(fb) && fb >= 1) ? Math.min(1000000, Math.floor(fb)) : 10;
    if(typeof str !== 'string' && typeof str !== 'number') return fb;
    var s = String(str).trim()
      .replace(/[０-９]/g, function(c){ return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
      .replace(/．/g, '.').replace(/，/g, '')
      .replace(/[Ｅｅ]/g, 'e').replace(/＋/g, '+').replace(/[－]/g, '-')
      .replace(/[\s　]/g, '');
    if(!s) return fb;
    if(!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) return fb;
    var n = Number(s);
    if(!isFinite(n) || !(n >= 1)) return fb;
    return Math.min(1000000, Math.floor(n));
  }
  /* beta.63: the depth input's parser — the beta.55 robust
     style (full-width folding; uninterpretable input — symbols,
     emoji, blanks, negatives — NOT adopted, the fallback is
     the depth already in effect), tightened to integers only:
     a depth is a whole step, so a value that does not denote
     an integer exactly (2.5, 1e-1) falls back instead of being
     floored. Exponent notation that DOES denote an integer
     (1e2 = 100) is adopted, as in the filter parser. The
     result is deliberately not clamped to the current depth
     here: digSetTier applies [1, digTierMax()] on every path,
     so an over-deep entry clamps there, and NaN / Infinity can
     never reach the logic or a save. */
  function digParseTierInput(str, fallback){
    var fb = Math.floor(Number(fallback));
    if(!isFinite(fb) || fb < 1) fb = 1;
    if(typeof str !== 'string' && typeof str !== 'number') return fb;
    var s = String(str).trim()
      .replace(/[０-９]/g, function(c){ return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
      .replace(/．/g, '.').replace(/，/g, '')
      .replace(/[Ｅｅ]/g, 'e').replace(/＋/g, '+').replace(/[－]/g, '-')
      .replace(/[\s　]/g, '');
    if(!s) return fb;
    if(!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) return fb;
    var n = Number(s);
    if(!isFinite(n) || !(n >= 1) || Math.floor(n) !== n) return fb;
    return n;
  }
  function digCommitTierInput(str){
    var cur = Math.min(digTierMax(), Math.max(1, Math.floor(Number(dig().tier) || 1)));
    digTierDraft = null;
    digSetTier(digParseTierInput(str, cur));
  }
  /* How many categories of a filter actually participate: On
     flag set AND carrying a selection. A filter with zero
     participating categories matches NOTHING (the bulk-select
     and auto-dismantle reading); the display filter treats
     zero as "no narrowing" at its call site instead. */
  function digFilterActiveCount(f){
    if(!f) return 0;
    var n = 0;
    if(f.rarityOn && f.rarities && f.rarities.length) n++;
    if(f.levelOn) n++;
    if(f.catsOn && f.cats && f.cats.length) n++;
    if(f.propsOn && f.props){ for(var k in f.props){ if(f.props[k] > 0){ n++; break; } } }
    return n;
  }
  function digFilterMatch(f, it){
    if(!f || !it) return false;
    var any = false;
    if(f.rarityOn && f.rarities && f.rarities.length){
      any = true;
      if(f.rarities.indexOf(it.rarity) < 0) return false;
    }
    if(f.levelOn){
      any = true;
      var v = Number(f.levelVal);
      if(!isFinite(v)) return false;
      if(f.levelDir === 'ge'){ if(!(it.level >= v)) return false; }
      else if(!(it.level <= v)) return false;
    }
    if(f.catsOn && f.cats && f.cats.length){
      any = true;
      if(f.cats.indexOf(it.mat + ':' + it.cat) < 0) return false;
    }
    if(f.propsOn && f.props){
      var need = false, k;
      for(k in f.props){ if(f.props[k] > 0){ need = true; break; } }
      if(need){
        any = true;
        var cnt = {};
        (it.props || []).forEach(function(p){ cnt[p] = (cnt[p] || 0) + 1; });
        /* beta.62: the join inside the property category is
           selectable. 'and' (default, and the only reading of
           a mode-less filter) is the stacking multiset
           inclusion; 'or' asks for any ONE requested type held
           at its requested count. With nothing requested the
           category stays inactive in both modes (the need
           check above). */
        if(f.propsMode === 'or'){
          var hit = false;
          for(k in f.props){ if(f.props[k] > 0 && (cnt[k] || 0) >= f.props[k]){ hit = true; break; } }
          if(!hit) return false;
        } else {
          for(k in f.props){ if(f.props[k] > 0 && (cnt[k] || 0) < f.props[k]) return false; }
        }
      }
    }
    return any;
  }
  /* beta.66: polarity — whether a filter system's action
     claims this item. 'match' (the default, and the only
     reading of a polarity-less filter) claims the matches,
     exactly as every system behaved before beta.66; 'except'
     claims everything the matcher does NOT pick. The safety
     catch comes first: a filter with NO active condition is
     inactive in both polarities and claims nothing — without
     it, a whitelist auto-dismantle rule with an empty keep
     list would convert every new find, and a blacklist
     bulk-select with no conditions would select everything.
     (digFilterMatch alone already returns false when nothing
     is active, so the 'match' side inherits the catch; the
     'except' side needs it stated.) The equipped / protected
     exemptions are NOT here: they live at the call sites, as
     before (auto-dismantle judges a fresh item, which is
     never equipped or locked; bulk-select filters through
     digSelectable; the display filter only narrows a list). */
  function digFilterPicks(f, it){
    if(!f || !it) return false;
    if(digFilterActiveCount(f) <= 0) return false;
    var m = digFilterMatch(f, it);
    return (f.polarity === 'except') ? !m : m;
  }
  /* session-only UI state (never saved): the display filter
     state, selection mode and its picks, the open detail item,
     and the staged filter edit. (alpha.129: the bulk-select
     filter that used to sit here is gone with its system —
     it never touched a save, so its removal migrates nothing.) */
  var digViewFilter = defaultDigFilter();
  var digSelectMode = false;
  var digSelection = {};
  var digDetailUid = null;
  var digFilterStage = null;
  /* beta.63: the depth stepper input's draft — the text being
     typed into #digTierInput, held across skeleton rebuilds so
     a mid-typing rebuild (a find landing, say) loses neither
     the text nor the focus. Session-only; the committed depth
     itself lives in state.dig.tier exactly as before.
     digTierRebuilding marks the dig body's own innerHTML swap:
     removing the focused input makes the browser fire
     change / focusout for it DURING the swap, and those events
     do reach the delegated commit handlers (measured in the
     beta.63 harness probes) — without the guard, a rebuild
     would silently commit a half-typed draft as the new depth
     and drop the focus. */
  var digTierDraft = null;
  var digTierRebuilding = false;
  function digViewMode(){ return (state.settings && state.settings.digView === 'list') ? 'list' : 'grid'; }
  /* alpha.129: the per-mode size steps, remembered in settings
     (digGridSize / digListSize). Anything but 'A' / 'C' reads
     as the standard 'B' — the schema's enum fix already keeps
     stored values inside the set, so this is just the read. */
  function digGridSize(){ var v = state.settings && state.settings.digGridSize; return (v === 'A' || v === 'C') ? v : 'B'; }
  function digListSize(){ var v = state.settings && state.settings.digListSize; return (v === 'A' || v === 'C') ? v : 'B'; }
  /* alpha.209: the inventory's multi-key sort. The player's
     configuration lives in settings.digSort as a JSON string:
     an array, in priority order, of { k, d } entries — k one
     of DIG_SORT_KEYS, d = 1 for the key's natural direction
     （保護を先 / 高い順 / 多い順 / 定義順 / 古い順） or -1 for
     its reverse; the 'effect' key also carries p, the chosen
     property id. '' (unset) reads as an empty list, which is
     exactly the pane's historical behaviour: plain acquisition
     order. Parsing is defensive — anything unrecognized is
     dropped, duplicate keys collapse to their first entry,
     and a wholly broken value behaves as unset. */
  var DIG_SORT_KEYS = ['lock', 'rarity', 'level', 'effect', 'cat', 'acq'];
  var DIG_SORT_KEY_NAMES = { lock:'保護', rarity:'レアリティ', level:'レベル', effect:'特定の効果量', cat:'種類', acq:'入手順' };
  var DIG_SORT_DIR_LABELS = {
    lock:   ['保護を先', '保護を後'],
    rarity: ['高い順', '低い順'],
    level:  ['高い順', '低い順'],
    effect: ['多い順', '少ない順'],
    cat:    ['定義順', '定義の逆順'],
    acq:    ['古い順', '新しい順']
  };
  var DIG_SORT_PROP_NAMES = { plog:'全生産の対数', pmult:'全生産', beelog:'蜂の対数', birdlog:'鳥の対数', soillog:'腐葉土の変換効率', vinelog:'蔦の対数', diglog:'発掘対数', growth:'蔦の成長', quest:'クエスト速度', offcap:'オフライン上限', evtfreq:'イベント頻度' };
  function digSortConfig(){
    var raw = state.settings && state.settings.digSort;
    if(!raw || typeof raw !== 'string') return [];
    var arr;
    try { arr = JSON.parse(raw); } catch(e){ return []; }
    if(!arr || typeof arr !== 'object' || typeof arr.length !== 'number') return [];
    var out = [], seen = {};
    for(var i = 0; i < arr.length; i++){
      var e = arr[i];
      if(!e || typeof e !== 'object') continue;
      if(DIG_SORT_KEYS.indexOf(e.k) < 0 || seen[e.k]) continue;
      seen[e.k] = true;
      var ent = { k: e.k, d: e.d === -1 ? -1 : 1 };
      if(e.k === 'effect') ent.p = DIG_PROP_IDS.indexOf(e.p) >= 0 ? e.p : 'plog';
      out.push(ent);
    }
    return out;
  }
  function digSaveSortConfig(cfg){
    setSetting('digSort', cfg.length ? JSON.stringify(cfg) : '');
    saveGame(true);
    digSig = '';
  }
  /* the 種類 key's definition order: the category table's own
     order (the amber materials, then the fossil materials) */
  var digCatOrderCache = null;
  function digCatOrder(){
    if(digCatOrderCache) return digCatOrderCache;
    var ord = {}, n = 0;
    for(var g in DIG_CAT_DEFS){ var grp = DIG_CAT_DEFS[g]; for(var c in grp){ ord[c] = n++; } }
    digCatOrderCache = ord;
    return ord;
  }
  /* one item's total for one property, in that property's own
     unit: every occurrence of the property on the item adds
     its per-level value, so duplicates sum */
  function digItemPropTotal(it, propId){
    var t = 0, ps = it.props || [];
    for(var i = 0; i < ps.length; i++) if(ps[i] === propId) t += digPropValue(propId, it.level);
    return t;
  }
  /* a key's value for an item, scaled so that HIGHER sorts
     EARLIER in the key's natural direction (d = 1) */
  function digSortKeyValue(ent, it, acqIdx){
    var o;
    switch(ent.k){
      case 'lock':   return it.lock ? 1 : 0;
      case 'rarity': return it.rarity || 0;
      case 'level':  return it.level || 0;
      case 'effect': return digItemPropTotal(it, ent.p);
      case 'cat':    o = digCatOrder(); return -(o[it.cat] != null ? o[it.cat] : 999);
      case 'acq':    return -acqIdx;
    }
    return 0;
  }
  /* order a COPY of the (already display-filtered) inventory
     list by the configured keys; d.items is never touched.
     Ties fall through the keys in priority order and finally
     to plain acquisition order, so the result is stable. */
  function digApplySort(inv){
    var cfg = digSortConfig();
    if(!cfg.length) return inv;
    var dec = inv.map(function(it, i){ return { it: it, i: i }; });
    dec.sort(function(a, b){
      for(var j = 0; j < cfg.length; j++){
        var ent = cfg[j];
        var diff = digSortKeyValue(ent, b.it, b.i) - digSortKeyValue(ent, a.it, a.i);
        if(diff) return ent.d === 1 ? diff : -diff;
      }
      return a.i - b.i;
    });
    return dec.map(function(x){ return x.it; });
  }
  function digSelectable(it){
    if(!it) return false;
    return dig().equipped.indexOf(it.uid) < 0 && !it.lock;
  }
  function digToggleLock(uid){
    var it = digItemByUid(uid);
    if(!it) return false;
    if(it.lock) delete it.lock; else it.lock = true;
    digSig = '';
    return !!it.lock;
  }
  function digBulkInfo(){
    var n = 0, pts = 0;
    for(var uid in digSelection){
      if(!digSelection[uid]) continue;
      var it = digItemByUid(uid);
      if(!it || !digSelectable(it)) continue;
      n++; pts += digDismantleYield(it);
    }
    return { n: n, pts: pts };
  }
  /* alpha.129: mail-style bulk selection — the button selects
     exactly what the inventory is currently SHOWING: the
     unequipped items, narrowed by the display filter when one
     is active (the same set renderDig paints, computed on the
     data side, so the paint cap never limits it). Equipped and
     protected items are never picked (digSelectable). There is
     no separate selection filter any more: what you see is
     what you select. */
  function digBulkSelectVisible(){
    var added = 0;
    var d = dig();
    var narrowed = digFilterActiveCount(digViewFilter) > 0;
    (d.items || []).forEach(function(it){
      if(d.equipped.indexOf(it.uid) >= 0) return;
      if(!digSelectable(it) || digSelection[it.uid]) return;
      if(narrowed && !digFilterPicks(digViewFilter, it)) return;
      digSelection[it.uid] = true; added++;
    });
    digSig = '';
    return added;
  }
  /* alpha.129: the auto-dismantle status line's summary — the
     toolbar's third row. '未設定' while no category of the
     standing rule participates; otherwise the polarity's own
     reading plus one short part per active category, so the
     player can see what will happen to new finds without
     opening the editor. */
  function digAutoSummary(){
    var f = dig().autoFilter;
    if(digFilterActiveCount(f) <= 0) return '未設定';
    var parts = [];
    if(f.rarityOn && f.rarities && f.rarities.length) parts.push(f.rarities.map(function(i){ return DIG_RARITY_NAMES[i]; }).join('・'));
    if(f.levelOn) parts.push('Lv' + f.levelVal + (f.levelDir === 'ge' ? '以上' : '以下'));
    if(f.catsOn && f.cats && f.cats.length) parts.push('種別' + f.cats.length + '件');
    if(f.propsOn && f.props){ var pk = 0; for(var k in f.props){ if(f.props[k] > 0) pk++; } if(pk) parts.push('効果' + pk + '種'); }
    return (f.polarity === 'except' ? '一致だけ残す' : '一致を分解') + '（' + parts.join('／') + '）';
  }
  function digBulkExecute(){
    var done = 0, pts = 0;
    Object.keys(digSelection).forEach(function(uid){
      if(!digSelection[uid]) return;
      var y = digDismantle(uid);
      if(y !== false){ done++; pts += y; }
    });
    digSelection = {};
    digSelectMode = false;
    digSig = '';
    return { n: done, pts: pts };
  }
  var DIG_PROP_SHORT = { plog:'全対数', pmult:'全生産', beelog:'蜂対数', birdlog:'鳥対数', soillog:'腐葉効率', vinelog:'蔦対数', diglog:'発掘', growth:'成長', quest:'クエ速', offcap:'オフ上限', evtfreq:'イベ頻' };
  function digPropShortText(propId, level){
    var v = digPropValue(propId, level);
    switch(propId){
      case 'soillog':
        return DIG_PROP_SHORT[propId] + ' +' + digFmtNum(v * HUMUS_SOILLOG_YIELD_PER * 100) + '%';
      case 'plog': case 'beelog': case 'birdlog': case 'vinelog':
        return DIG_PROP_SHORT[propId] + ' +' + digFmtNum(v);
      case 'pmult': case 'growth': case 'quest':
        return DIG_PROP_SHORT[propId] + ' ×' + (1 + v).toFixed(2);
      case 'evtfreq': case 'diglog':
        return DIG_PROP_SHORT[propId] + ' +' + digFmtNum(v);
      case 'offcap': return DIG_PROP_SHORT[propId] + ' +' + Math.round(v) + '秒';
    }
    return propId;
  }
  /* ---- soil-pane rendering (excavation + equipment) ---- */
  var digSig = '';
  /* beta.60: how much of the inventory list one rebuild paints.
     The first paint covers the whole designed inventory cap
     (DIG_ITEM_CAP = 500), so any save inside the cap renders
     exactly as before; only over-cap legacy holdings (tens of
     thousands of items, possible from before the cap existed)
     page the rest in through the もっと見る button below the
     list, and the display filter narrows the same list from
     the data side. Session-only, like the other inventory UI
     state (filters, selection). */
  var DIG_SHOW_FIRST = 500;
  var DIG_SHOW_STEP = 500;
  var digShowLimit = DIG_SHOW_FIRST;
  /* beta.60: the inventory fingerprint (uid/level/rarity/props/
     lock per item — the pre-beta.60 signature's item part) is
     CACHED. Building it costs a full pass over the items
     (~30ms per pass at 53k items on a desktop CPU, measured),
     so running it on every 250ms render pass was itself a
     load. It is recomputed only when the items may actually
     have changed: a fresh items array (load / import builds a
     new one), a length change, or an explicit invalidation —
     every content mutator in this file already clears digSig
     (digReroll and digToggleLock change neither length nor
     identity, and both clear it), so digSig === '' at entry is
     the recompute cue. In steady state the per-pass signature
     check is O(1) in the item count. */
  var digItemsPrint = null, digItemsPrintFor = null, digItemsPrintLen = -1;
  function digItemsFingerprint(d){
    var items = d.items || [];
    if(digItemsPrint !== null && digItemsPrintFor === items && digItemsPrintLen === items.length && digSig !== '') return digItemsPrint;
    var parts = [];
    for(var i = 0; i < items.length; i++){
      var it = items[i];
      parts.push(it.uid + ':' + it.level + ':' + it.rarity + ':' + it.props.join('.') + (it.lock ? ':L' : ''));
    }
    digItemsPrint = parts.join('|');
    digItemsPrintFor = items;
    digItemsPrintLen = items.length;
    return digItemsPrint;
  }
  function digRecentHtml(){
    if(!digRecentFinds.length) return '';
    return '<div style="font-weight:700;font-size:13px;color:var(--ink-soft);margin:10px 0 4px;">最近の発掘</div>'
      + '<p class="note" style="margin:0;">' + digRecentFinds.join('<br>') + '</p>';
  }
  var digRecentShown = null;
  /* beta.60: the volatile readouts — survey progress and rate,
     the progress bar, dig counts, dismantle points and the
     recent-finds feed — refreshed on every render pass by
     text-diff on the stable ids the skeleton carries. They
     are deliberately outside the rebuild signature (see
     renderDig), so an open pane stays live without ever
     rebuilding for them. */
  function digVolatileSync(d, tier, req){
    var el;
    el = $('digProgTxt'); if(el) setTxtIf(el, digNumText(d.prog) + ' / ' + digNumText(req) + ' pt');
    el = $('digRateTxt'); if(el) setTxtIf(el, digRateText() + ' pt/秒');
    el = $('digStrandTxt'); if(el) setTxtIf(el, digStrandText());
    el = $('digSurveyFill');
    if(el){ var w = digProgPct(d.prog, req).toFixed(1) + '%'; if(el.style.width !== w) el.style.width = w; }
    el = $('digDugTxt'); if(el) setTxtIf(el, String(d.totalDug || 0));
    el = $('digFoundTxt'); if(el) setTxtIf(el, String(d.totalFound || 0));
    el = $('digPtsTxt'); if(el) setTxtIf(el, (d.points || 0) + ' pt');
    el = $('digAssignTxt'); if(el) setTxtIf(el, digAssignText());
    el = $('digRecentBox');
    if(el){ var rh = digRecentHtml(); if(rh !== digRecentShown){ digRecentShown = rh; el.innerHTML = rh; } }
  }
  var digRerollUid = null;
  var digLocks = {};
  var DIG_BTN = 'font-family:inherit;font-weight:700;border:1px solid var(--card-line);background:var(--bg);color:var(--ink);border-radius:8px;padding:6px 10px;cursor:pointer;font-size:12.5px;';
  var DIG_BTN_ON = 'font-family:inherit;font-weight:700;border:none;background:var(--emerald);color:#fff;border-radius:8px;padding:6px 10px;cursor:pointer;font-size:12.5px;';
  /* alpha.129: the toolbar marks (Ake, 2026-12-05) — grid is
     the 2x2 squares, list is the horizontal lines, drawn as
     inline SVG so they stay crisp at button size; the funnel
     is the filter editor's mark. */
  var DIG_ICON_GRID = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="1.6" y="1.6" width="5.2" height="5.2" rx="1"/><rect x="9.2" y="1.6" width="5.2" height="5.2" rx="1"/><rect x="1.6" y="9.2" width="5.2" height="5.2" rx="1"/><rect x="9.2" y="9.2" width="5.2" height="5.2" rx="1"/></svg>';
  var DIG_ICON_LIST = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M2.2 4h11.6M2.2 8h11.6M2.2 12h11.6"/></svg>';
  var DIG_ICON_FUNNEL = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="currentColor"><path d="M1.8 2.6h12.4c.5 0 .8.6.4 1L9.9 8.4v4.5c0 .3-.2.6-.5.7l-2.3.8c-.4.1-.9-.2-.9-.7V8.4L1.4 3.6c-.4-.4-.1-1 .4-1z"/></svg>';
  /* beta.55: the one item component, in its two densities.
     A cell carries NO commands — tapping it opens the detail
     modal (or toggles the pick in selection mode).
     alpha.129: each density gains the 3-step size. Grid (the
     size mock's reading): A = name + meta + the head of the
     properties (2 lines, the rest counted) + a corner lock
     MARK for protected items; B = name + meta + the head of
     the properties (2 lines, the rest counted; alpha.200 —
     B showed the first property only before); C = category
     name + Lv only, the rarity read off the top border.
     List: A = full property texts,
     B = short texts on one line, C = the name line alone.
     The lock mark is a mark, not a button — every command,
     the protection toggle included, lives in the detail
     modal (spec §2-6), at every size. */
  function digItemCellHtml(it, mode){
    var d = dig();
    var equipped = d.equipped.indexOf(it.uid) >= 0;
    var sel = digSelectMode && !!digSelection[it.uid];
    var nosel = digSelectMode && !equipped && !digSelectable(it);
    var badges = '';
    if(equipped) badges += '<span class="dig-badge">装備中</span>';
    if(it.lock) badges += '<span class="dig-badge lock">保護中</span>';
    if(sel) badges += '<span class="dig-badge sel">選択中</span>';
    if(mode === 'list'){
      var ls = digListSize();
      var desc = '';
      if(ls === 'A') desc = '<div class="sdesc">' + it.props.map(function(p){ return digPropText(p, it.level); }).join(' ・ ') + '</div>';
      else if(ls === 'B') desc = '<div class="sdesc">' + it.props.map(function(p){ return digPropShortText(p, it.level); }).join(' ・ ') + '</div>';
      return '<div class="seed-row dig-row' + (sel ? ' dig-selected' : '') + (nosel ? ' dig-nosel' : '') + '" data-digact="cell" data-diguid="' + it.uid + '">'
        + '<div class="sbody"><div class="sname">' + digItemName(it)
        + ' <span style="color:' + DIG_RARITY_COLORS[it.rarity] + ';">' + DIG_RARITY_NAMES[it.rarity] + '</span>'
        + ' <span class="scount">Lv' + it.level + '</span>' + badges + '</div>'
        + desc + '</div></div>';
    }
    var gs = digGridSize();
    if(gs === 'C'){
      var catDefC = DIG_CAT_DEFS[it.mat] && DIG_CAT_DEFS[it.mat][it.cat];
      return '<div class="dig-cell dig-cell-c' + (sel ? ' dig-selected' : '') + (nosel ? ' dig-nosel' : '') + '" data-digact="cell" data-diguid="' + it.uid + '" style="border-top:3px solid ' + DIG_RARITY_COLORS[it.rarity] + ';">'
        + '<div class="dig-cell-cname">' + (catDefC ? catDefC.name : it.cat) + '</div>'
        + '<div class="dig-cell-meta">Lv' + it.level + '</div></div>';
    }
    /* alpha.200: A and B both print the head of the properties
       (2 lines, the rest counted). B used to print props[0]
       alone, so an uncommon-or-better item looked single-effect
       in the standard grid — and an equipped card whose two
       slots rolled the same property read as one line against
       the combined 装備の効果合計 below it (Ake, 2026-12-11).
       Duplicate properties stay separate lines, matching the
       detail modal and the per-slot reroll panel. */
    var shorts = it.props.map(function(p){ return digPropShortText(p, it.level); });
    var propLines = shorts.slice(0, 2).join('<br>') + (shorts.length > 2 ? '<br>ほか ' + (shorts.length - 2) + ' 件' : '');
    return '<div class="dig-cell' + (sel ? ' dig-selected' : '') + (nosel ? ' dig-nosel' : '') + '" data-digact="cell" data-diguid="' + it.uid + '" style="border-top:3px solid ' + DIG_RARITY_COLORS[it.rarity] + ';">'
      + (gs === 'A' && it.lock ? '<span class="dig-lockmark" title="保護中">🔒</span>' : '')
      + '<div class="dig-cell-name">' + digItemName(it) + '</div>'
      + '<div class="dig-cell-meta"><span style="color:' + DIG_RARITY_COLORS[it.rarity] + ';font-weight:700;">' + DIG_RARITY_NAMES[it.rarity] + '</span> Lv' + it.level + '</div>'
      + '<div class="dig-cell-props">' + propLines + '</div>'
      + (badges ? '<div class="dig-cell-badges">' + badges + '</div>' : '')
      + '</div>';
  }
  function digRerollPanelHtml(it){
    var d = dig();
    var lk = digLocks[it.uid] || [];
    var lockedCount = 0;
    it.props.forEach(function(p, i){ if(lk[i]) lockedCount++; });
    var cost = digRerollCost(it, lockedCount);
    var h = '<div style="border:1.5px solid var(--gold-bright);border-radius:12px;padding:10px 12px;margin-top:10px;">'
      + '<div style="font-weight:700;margin-bottom:4px;">部分リロール：残したい性能を固定して、他を振り直すわ（レベルとレアリティは変わらないの）</div>';
    it.props.forEach(function(p, i){
      h += '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:3px 0;">'
        + '<span style="font-size:13px;">' + digPropText(p, it.level) + '</span>'
        + '<button type="button" data-digact="lock" data-diguid="' + it.uid + '" data-digidx="' + i + '" style="' + (lk[i] ? DIG_BTN_ON : DIG_BTN) + '">' + (lk[i] ? '固定中' : '固定する') + '</button></div>';
    });
    var allLocked = lockedCount >= it.props.length;
    h += '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:6px;">'
      + '<span style="font-size:13px;">コスト <b>' + cost + ' pt</b>（所持 ' + (d.points || 0) + ' pt）</span>'
      + '<button type="button" data-digact="reroll" data-diguid="' + it.uid + '" style="' + DIG_BTN_ON + '"' + (((d.points || 0) < cost || allLocked) ? ' disabled' : '') + '>振り直す</button></div>'
      + (allLocked ? '<p class="note" style="margin:4px 0 0;">全部固定されていると振り直せないわ。</p>' : '')
      + ((lockedCount > 0 && spKindRerollRelief() > 0) ? '<p class="note" style="margin:4px 0 0;">特化種「リロールロック費用軽減」で、ロック費用の跳ね上がりが ' + (spKindRerollRelief() * 100).toFixed(1) + '% 緩んでいるわ。</p>' : '')
      + '</div>';
    return h;
  }
  /* ---- the detail modal: every item command lives here ---- */
  function digOpenDetail(uid){
    if(!digItemByUid(uid)) return;
    digDetailUid = uid;
    renderDigDetail();
    openModal('digDetailModal');
  }
  function renderDigDetail(){
    var body = $('digDetailBody');
    if(!body) return;
    var it = digDetailUid ? digItemByUid(digDetailUid) : null;
    if(!it){ digDetailUid = null; closeModal('digDetailModal'); return; }
    var d = dig();
    var equipped = d.equipped.indexOf(it.uid) >= 0;
    var catDef = DIG_CAT_DEFS[it.mat] && DIG_CAT_DEFS[it.mat][it.cat];
    var h = '<div style="font-weight:700;font-size:16px;">' + digItemName(it)
      + ' <span style="color:' + DIG_RARITY_COLORS[it.rarity] + ';">' + DIG_RARITY_NAMES[it.rarity] + '</span>'
      + ' <span style="color:var(--gold);font-variant-numeric:tabular-nums;">Lv' + it.level + '</span></div>'
      + '<p class="note" style="margin:4px 0;">' + (DIG_MAT_NAMES[it.mat] || it.mat) + '／' + (catDef ? catDef.name : it.cat)
      + (equipped ? '・<b>装備中</b>' : '') + (it.lock ? '・<b>保護中</b>' : '')
      + '・分解で <b>' + digDismantleYield(it) + ' pt</b></p>'
      + '<div style="font-size:13px;line-height:1.6;">' + it.props.map(function(p){ return digPropText(p, it.level); }).join('<br>') + '</div>'
      + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">';
    if(equipped) h += '<button type="button" data-digact="unequip" data-diguid="' + it.uid + '" style="' + DIG_BTN + '">外す</button>';
    else h += '<button type="button" data-digact="equip" data-diguid="' + it.uid + '" style="' + DIG_BTN_ON + '"' + (d.equipped.length >= equipSlotMax() ? ' disabled' : '') + '>装備</button>';
    if(!equipped) h += '<button type="button" data-digact="dismantle" data-diguid="' + it.uid + '" style="' + DIG_BTN + '"' + (it.lock ? ' disabled' : '') + '>分解 +' + digDismantleYield(it) + 'pt</button>';
    h += '<button type="button" data-digact="lockitem" data-diguid="' + it.uid + '" style="' + DIG_BTN + '">' + (it.lock ? '保護を外す' : '保護する') + '</button>';
    if(digRerollUid !== it.uid) h += '<button type="button" data-digact="rerollopen" data-diguid="' + it.uid + '" style="' + DIG_BTN + '">リロール</button>';
    h += '</div>';
    if(it.lock && !equipped) h += '<p class="note" style="margin:6px 0 0;">保護中は分解できないわ（自動分解と一括分解でも守られるの）。分解したいときは先に保護を外して。</p>';
    if(!equipped && d.equipped.length >= equipSlotMax()) h += '<p class="note" style="margin:6px 0 0;">装備枠がいっぱいよ。何か外してからね。</p>';
    if(digRerollUid === it.uid) h += digRerollPanelHtml(it);
    body.innerHTML = h;
  }
  /* ---- the filter editor (staged, bird-work style) --------
     alpha.129: ONE tabbed screen for the two remaining filter
     systems — 表示 (view) and 自動分解 (auto). Both systems are
     staged at open (deep copies); the tabs switch which staged
     copy the editor shows, and 決定 lands BOTH, while closing
     discards both — the bird-work staging contract, widened to
     the pair. The level input is free text, so its raw value is
     harvested (through the robust parser) whenever the editor
     is about to re-render or apply: tab switch, apply. */
  function digCloneFilter(f){ return sanitizeDigFilter(JSON.parse(JSON.stringify(f || {}))); }
  function digOpenFilter(target){
    digFilterStage = {
      tab: target === 'auto' ? 'auto' : 'view',
      fv: digCloneFilter(digViewFilter),
      fa: digCloneFilter(dig().autoFilter)
    };
    renderDigFilterEditor();
    openModal('digFilterModal');
  }
  /* alpha.209: the sort editor. Unlike the staged filter
     editor, every tap applies at once (the same write path
     the view toggle uses: setSetting + save), and the editor
     re-renders itself so the rows always show the live
     configuration. The modal's static frame lives in
     index.html next to the filter modal. */
  function digOpenSort(){
    renderDigSortEditor();
    openModal('digSortModal');
  }
  function renderDigSortEditor(){
    var body = $('digSortBody');
    if(!body) return;
    var cfg = digSortConfig();
    var h = '';
    if(!cfg.length){
      h += '<p class="note" style="margin:0 0 8px;">今は並び替えなし（入手順）よ。下のボタンでキーを足すと、優先する順に並べ替えられるわ。</p>';
    }else{
      h += '<p class="note" style="margin:0 0 8px;">上にあるキーほど優先よ。同点なら次のキー、それでも同点なら入手順で並ぶわ。</p>';
      cfg.forEach(function(ent, i){
        var labels = DIG_SORT_DIR_LABELS[ent.k];
        h += '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">'
          + '<span style="font-weight:700;min-width:2em;">' + (i + 1) + '.</span>'
          + '<span style="font-weight:700;">' + DIG_SORT_KEY_NAMES[ent.k] + '</span>'
          + '<button type="button" data-digsort="dir" data-digsortidx="' + i + '" style="' + DIG_BTN + '">' + (ent.d === 1 ? labels[0] : labels[1]) + '</button>';
        if(ent.k === 'effect'){
          h += '<select id="digSortPropSel" class="dig-sizesel" aria-label="効果量の性能">'
            + DIG_PROP_IDS.map(function(p){
              return '<option value="' + p + '"' + (ent.p === p ? ' selected' : '') + '>' + DIG_SORT_PROP_NAMES[p] + '</option>';
            }).join('') + '</select>';
        }
        h += '<span style="margin-left:auto;display:flex;gap:4px;">'
          + '<button type="button" data-digsort="up" data-digsortidx="' + i + '" style="' + DIG_BTN + '"' + (i === 0 ? ' disabled' : '') + ' aria-label="上へ">↑</button>'
          + '<button type="button" data-digsort="down" data-digsortidx="' + i + '" style="' + DIG_BTN + '"' + (i === cfg.length - 1 ? ' disabled' : '') + ' aria-label="下へ">↓</button>'
          + '<button type="button" data-digsort="del" data-digsortidx="' + i + '" style="' + DIG_BTN + '">外す</button>'
          + '</span></div>';
      });
    }
    var unused = DIG_SORT_KEYS.filter(function(k){ return !cfg.some(function(e){ return e.k === k; }); });
    if(unused.length){
      h += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">'
        + '<span style="font-weight:700;font-size:12.5px;align-self:center;">キーを追加：</span>'
        + unused.map(function(k){
          return '<button type="button" data-digsort="add" data-digsortkey="' + k + '" style="' + DIG_BTN + '">＋ ' + DIG_SORT_KEY_NAMES[k] + '</button>';
        }).join('') + '</div>';
    }
    body.innerHTML = h;
  }
  /* one editor gesture: mutate a fresh copy of the config,
     save it through the settings write path, and re-render
     both the editor and (via the cleared signature) the
     inventory behind it */
  function digSortEdit(action, idx, key){
    var cfg = digSortConfig();
    if(action === 'add'){
      if(DIG_SORT_KEYS.indexOf(key) < 0 || cfg.some(function(e){ return e.k === key; })) return;
      var ent = { k: key, d: 1 };
      if(key === 'effect') ent.p = 'plog';
      cfg.push(ent);
    }else{
      var ent2 = cfg[idx];
      if(!ent2) return;
      if(action === 'dir') ent2.d = ent2.d === 1 ? -1 : 1;
      else if(action === 'del') cfg.splice(idx, 1);
      else if(action === 'up' && idx > 0){ cfg.splice(idx, 1); cfg.splice(idx - 1, 0, ent2); }
      else if(action === 'down' && idx < cfg.length - 1){ cfg.splice(idx, 1); cfg.splice(idx + 1, 0, ent2); }
      else return;
    }
    digSaveSortConfig(cfg);
    renderDigSortEditor();
    renderDig(true);
  }
  function digStageFilter(){
    if(!digFilterStage) return null;
    return digFilterStage.tab === 'auto' ? digFilterStage.fa : digFilterStage.fv;
  }
  function digHarvestLevelInput(){
    if(!digFilterStage) return;
    var inp = $('digFLevelVal');
    if(inp){ var f = digStageFilter(); if(f) f.levelVal = digParseFilterNum(inp.value, f.levelVal); }
  }
  /* alpha.129 (Ake, 2026-12-05): choosing a value inside a
     category switches the category itself on — the head
     checkbox follows the contents, so a condition the player
     filled in can never sit silently inactive because its
     category was left unchecked. (Switching a category OFF
     stays manual, and an on-but-empty category is inactive
     anyway — see digFilterActiveCount.) */
  function digSectionAutoOn(kind){
    var f = digStageFilter();
    if(!f) return;
    if(kind === 'rarity') f.rarityOn = true;
    else if(kind === 'level') f.levelOn = true;
    else if(kind === 'cats') f.catsOn = true;
    else if(kind === 'props') f.propsOn = true;
    var head = document.querySelector('#digFilterBody input[data-fon="' + kind + '"]');
    if(head) head.checked = true;
  }
  function digFilterSectionHead(kind, label, on){
    return '<div style="margin-top:12px;"><label style="font-weight:700;font-size:13.5px;">'
      + '<input type="checkbox" data-fon="' + kind + '"' + (on ? ' checked' : '') + '> ' + label + '</label></div>';
  }
  function renderDigFilterEditor(){
    var body = $('digFilterBody');
    if(!body || !digFilterStage) return;
    var f = digStageFilter();
    var target = digFilterStage.tab;
    var tv = $('digFilterTabView'), ta = $('digFilterTabAuto');
    if(tv) tv.className = 'dig-ftab' + (target === 'view' ? ' on' : '');
    if(ta) ta.className = 'dig-ftab' + (target === 'auto' ? ' on' : '');
    var h = '';
    if(target === 'auto'){
      h += '<p class="note" style="margin:0 0 4px;">掘れた瞬間に、条件に合う物をその場で分解ポイントに変えるわ。判定は新規入手の時だけ。残したい物には先に<b>保護</b>を付けておいて——保護中と装備中は、ここに合っても分解されないの。条件を何も有効にしなければ、自動分解は働かないわ。対象で「一致だけ残す」を選んだ時は、条件に合わない新着が全部その場で分解されるの。残したいレア度や効果は、条件に入れ忘れないでね。</p>';
    } else {
      h += '<p class="note" style="margin:0 0 4px;">所持品の表示を絞り込むわ。一括分解の「表示中を全選択」も、この絞り込みの中から選ぶの。条件は自動分解とは別々に覚えるの。</p>';
    }
    /* beta.66: polarity — whether this system's action lands
       on the matches or on everything else. The list names
       follow each system's own reading: for display and
       bulk-select the match side is the whitelist; for
       auto-dismantle the match side is the dismantle list
       (blacklist) and the other side the keep list
       (whitelist). With no condition active the filter does
       nothing in either polarity (see digFilterPicks). */
    var polMatchLabel, polExceptLabel;
    if(target === 'auto'){
      polMatchLabel = '一致を分解';
      polExceptLabel = '一致だけ残す';
    } else {
      polMatchLabel = '一致だけ表示';
      polExceptLabel = '一致を隠す';
    }
    h += '<div style="margin-top:12px;"><div style="font-weight:700;font-size:13.5px;">対象</div>'
      + '<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:4px;font-size:13px;">'
      + '<label><input type="radio" name="digFPolarity" data-fpol="match"' + (f.polarity === 'except' ? '' : ' checked') + '> ' + polMatchLabel + '</label>'
      + '<label><input type="radio" name="digFPolarity" data-fpol="except"' + (f.polarity === 'except' ? ' checked' : '') + '> ' + polExceptLabel + '</label></div></div>';
    /* rarity: multi-select, OR within the category */
    h += digFilterSectionHead('rarity', 'レア度（複数選んだら、そのどれか）', f.rarityOn);
    h += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">';
    DIG_RARITY_NAMES.forEach(function(name, i){
      h += '<label style="font-size:13px;"><input type="checkbox" data-frar="' + i + '"' + (f.rarities.indexOf(i) >= 0 ? ' checked' : '') + '> <span style="color:' + DIG_RARITY_COLORS[i] + ';font-weight:700;">' + name + '</span></label>';
    });
    h += '</div>';
    /* level: one number + direction （以上/以下） */
    h += digFilterSectionHead('level', 'レベル', f.levelOn);
    h += '<div style="display:flex;gap:6px;align-items:center;margin-top:4px;font-size:13px;">Lv '
      + '<input type="text" id="digFLevelVal" value="' + f.levelVal + '" style="width:90px;font-family:inherit;font-size:13px;padding:5px 7px;border:1px solid var(--card-line);border-radius:8px;background:var(--bg);color:var(--ink);"> '
      + '<select id="digFLevelDir" style="font-family:inherit;font-size:13px;padding:5px;border:1px solid var(--card-line);border-radius:8px;background:var(--bg);color:var(--ink);">'
      + '<option value="le"' + (f.levelDir === 'le' ? ' selected' : '') + '>以下</option>'
      + '<option value="ge"' + (f.levelDir === 'ge' ? ' selected' : '') + '>以上</option></select>'
      + '<span style="color:var(--ink-soft);">（1e5 のような指数表記も可）</span></div>';
    /* category: multi-select, OR within; the key is mat:cat */
    h += digFilterSectionHead('cats', '種別（リロールで化ける先の傾向）', f.catsOn);
    ['amber', 'fossil'].forEach(function(mat){
      h += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;align-items:center;"><span style="font-size:12.5px;color:var(--ink-soft);">' + DIG_MAT_NAMES[mat] + '</span>';
      Object.keys(DIG_CAT_DEFS[mat]).forEach(function(cat){
        var key = mat + ':' + cat;
        h += '<label style="font-size:13px;"><input type="checkbox" data-fcat="' + key + '"' + (f.cats.indexOf(key) >= 0 ? ' checked' : '') + '> ' + DIG_CAT_DEFS[mat][cat].name + '</label>';
      });
      h += '</div>';
    });
    /* properties: a per-type count, joined by AND (every
       requested type at its count — the stacking inclusion) or
       by OR (any one requested type at its count); beta.62 */
    h += digFilterSectionHead('props', '効果（積んだ数だけ含む物）', f.propsOn);
    h += '<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:4px;font-size:13px;">'
      + '<span style="color:var(--ink-soft);">複数指定したとき：</span>'
      + '<label><input type="radio" name="digFPropsMode" data-fpmode="and"' + (f.propsMode === 'or' ? '' : ' checked') + '> すべて含む（AND）</label>'
      + '<label><input type="radio" name="digFPropsMode" data-fpmode="or"' + (f.propsMode === 'or' ? ' checked' : '') + '> どれか1種でよい（OR）</label></div>';
    h += '<div style="margin-top:4px;">';
    DIG_PROP_IDS.forEach(function(p){
      var n = f.props[p] || 0;
      h += '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:2.5px 0;">'
        + '<span style="font-size:13px;">' + DIG_PROP_SHORT[p] + '</span>'
        + '<span style="display:flex;gap:5px;align-items:center;">'
        + '<button type="button" data-fprop="' + p + '" data-fd="-1" style="' + DIG_BTN + '">−</button>'
        + '<b id="digFCount-' + p + '" style="min-width:16px;text-align:center;">' + n + '</b>'
        + '<button type="button" data-fprop="' + p + '" data-fd="1" style="' + DIG_BTN + '">＋</button></span></div>';
    });
    h += '</div>';
    body.innerHTML = h;
  }
  function digApplyFilter(){
    if(!digFilterStage) return;
    digHarvestLevelInput();
    /* both staged systems land together — the tabs are one
       screen, so 決定 is one act (alpha.129) */
    digViewFilter = sanitizeDigFilter(digFilterStage.fv);
    dig().autoFilter = sanitizeDigFilter(digFilterStage.fa);
    digFilterStage = null;
    closeModal('digFilterModal');
    digSig = '';
    renderDig(true);
  }
  function renderDig(force){
    var dbox = $('digBox'), ebox = $('equipBox');
    if(!dbox || !ebox) return;
    /* beta.51 (spec §7) / alpha.158: the soil tab's 新規 badge
       is driven on every render pass, pane open or not. It is
       the soil pane's main-side marker — the sum of its
       subtabs' pending notifications （あけ決定 2026-12-05):
       the soil subtab's 'soil' news, the dig subtab's
       'digfollow' news and the device-local dig marker. It
       lights the moment any of them appears and clears when
       the last one is seen (renderSoil settles each on its
       own subtab now — the dig marker no longer clears at
       the pane opening). */
    var tabNew = $('soilTabNew');
    if(tabNew){ var want = (digUnseen() || (state.news && (state.news['soil'] || state.news['digfollow']))) ? '' : 'none'; if(tabNew.style.display !== want) tabNew.style.display = want; }
    if(!digUnlocked()){ dbox.style.display = 'none'; ebox.style.display = 'none'; digSig = ''; return; }
    dbox.style.display = '';
    ebox.style.display = '';
    if(!force && !paneOpen('soil')) return;
    var d = dig();
    var tier = Math.min(digTierMax(), Math.max(1, Math.floor(Number(d.tier) || 1)));
    var req = digReqBN(tier);
    /* beta.60: the signature covers ONLY what the rebuilt
       skeleton displays — the selected tier, the derived caps,
       the equipped list, the (cached) inventory fingerprint
       and the inventory UI state (beta.55: view density, the
       display filter, selection mode and its picks, the
       standing auto-dismantle rule's shape; beta.60: the show
       limit). Survey progress, dig counts, dismantle points,
       the strand count and the recent-finds feed are volatile
       readouts and are NOT here any more: digVolatileSync
       refreshes them by text-diff on stable ids, so an open
       pane no longer rebuilds once a second just because the
       survey moved (the render standard's rule 2 — signatures
       from display units only — which the old sig violated by
       flooring prog, totalDug / totalFound and points into
       itself over an unbounded item list). */
    var sigParts = [tier,
      equipSlotMax(), digTierMax(), digRarityCap(),
      (d.equipped || []).join(','),
      digItemsFingerprint(d),
      digViewMode(), digGridSize(), digListSize(), JSON.stringify(digViewFilter), (state.settings && state.settings.digSort) || '', digSelectMode ? 'sel' : '',
      Object.keys(digSelection).filter(function(u){ return digSelection[u]; }).sort().join(','),
      JSON.stringify(d.autoFilter || null),
      digShowLimit,
      /* beta.72: the follow row is skeleton content — the
         preference, the unlock, and (while locked) the dug-max
         progress it shows all belong to the signature, so the
         row can never render stale. digMaxTier moves only when
         a new deepest tier is dug, so this costs no churn. */
      d.tierFollow ? 'fol' : '', digFollowUnlocked() ? 'folok' : '',
      (state.stats && state.stats.digMaxTier) || 0,
      /* alpha.161: the supply assignment is skeleton content
         (the four buttons show which kind is lit), so it
         belongs to the signature; the inflow line under it
         stays volatile (digAssignTxt, digVolatileSync) */
      d.spAssign || ''];
    var sig = sigParts.join('|');
    if(sig === digSig || !renderStdGate('dig', force)){
      /* no rebuild this pass: either nothing the skeleton
         shows has changed, or the once-a-second gate holds
         the rebuild for a later pass (digSig stays stale on
         purpose — the render standard's pattern). The
         volatile readouts still track the live values. */
      digVolatileSync(d, tier, req);
      return;
    }
    digSig = sig;
    var h = '';
    /* beta.51 (spec §7): the dig section's own introduction line,
       directly under its heading */
    h += '<p class="note" style="margin-bottom:8px;">根が土を調べはじめた。調査が満ちるたび、種や、装備になる化石・琥珀を掘り出すわ。</p>';
    h += '<p class="note" style="margin-bottom:8px;">根が土の中を静かに調べているわ。深い層ほど、高いレベルの装備が眠っているの。詳しくはヘルプへ。</p>';
    /* beta.63 (Ake, 2026-12-01): the depth picker is a stepper
       plus a numeric input — one row, however deep the roots
       have gone. It replaces the per-depth button list (beta.51)
       wholesale, capped scroll box and all (beta.61): depth is
       uncapped, so the list grew a button per roots1 completion
       and stretched the soil tab without limit (Tsugumi,
       2026-12-01). The selected depth's survey cost and level
       band — the information each button carried — stay on the
       row and switch with the selection, and the row also names
       the deepest open depth. Steppers stop at both ends
       (digSetTier clamps, and the buttons render disabled
       there); the input commits through digCommitTierInput
       (robust parsing) and, while it is being edited, shows
       the session draft (digTierDraft), restored after any
       rebuild so typing survives finds landing. */
    var tierMaxNow = digTierMax();
    var bandSel = digBandFor(tier);
    h += '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:8px;">'
      + '<span style="font-weight:700;font-size:13px;color:var(--ink-soft);">深さ</span>'
      + '<button type="button" data-digact="tierprev" style="' + DIG_BTN + '"' + (tier <= 1 ? ' disabled' : '') + '>−</button>'
      + '<input id="digTierInput" type="text" inputmode="numeric" autocomplete="off" value="' + tier + '" aria-label="掘る深さ" style="font-family:inherit;font-weight:700;border:1px solid var(--card-line);background:var(--bg);color:var(--ink);border-radius:8px;padding:6px 8px;font-size:12.5px;width:64px;text-align:center;">'
      + '<button type="button" data-digact="tiernext" style="' + DIG_BTN + '"' + (tier >= tierMaxNow ? ' disabled' : '') + '>＋</button>'
      /* beta.72 (Ake, 2026-12-02): the deepest button — one tap
         to the frontier, available from the moment excavation
         opens (no unlock, no new state: it is digSetTier to
         the max, nothing more). */
      + '<button type="button" data-digact="tiermax" style="' + DIG_BTN + '"' + (tier >= tierMaxNow ? ' disabled' : '') + '>最深部</button>'
      + '<span class="note" style="margin:0;">（調査 ' + digNumText(req) + 'pt・Lv' + bandSel[0] + '〜' + bandSel[1] + '）／ 深さ ' + tierMaxNow + ' まで</span>'
      + '</div>';
    /* beta.72: the deepest-follow row, directly under the
       picker. Unlocked, it is a plain toggle button in the
       pane's own button style; locked, the row is a hint that
       names the unlocking achievement and shows the dug-max
       progress toward it. */
    if(digFollowUnlocked()){
      h += '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:8px;">'
        + '<button type="button" data-digact="tierfollow" style="' + (d.tierFollow ? DIG_BTN_ON : DIG_BTN) + '">最深部への自動追従：' + (d.tierFollow ? 'ON' : 'OFF') + '</button>'
        + '<span class="note" style="margin:0;">ONの間は深さが増えるたび、掘る段も最深部に付いていくわ。段を手動で下げるとOFFに戻るの</span>'
        + '</div>';
    }else{
      h += '<p class="note" style="margin-bottom:8px;">最深部への自動追従は実績「百段の到達者」で解放されるわ（実際に掘った深さ ' + ((state.stats && state.stats.digMaxTier) || 0) + ' / 100 段）</p>';
    }
    var pct = digProgPct(d.prog, req);
    /* beta.60: the survey readouts carry stable ids and are
       refreshed by digVolatileSync on every pass — the values
       written here are only the first paint */
    h += '<p class="note" style="margin-bottom:4px;">調査の進み <b id="digProgTxt">' + digNumText(d.prog) + ' / ' + digNumText(req) + ' pt</b>（深さ' + tier + '）・調査速度 <b id="digRateTxt">' + digRateText() + ' pt/秒</b>（蔦 <span id="digStrandTxt">' + digStrandText() + '</span> 本 × ' + DIG_RATE + '）</p>';
    h += '<div class="pbar" aria-hidden="true"><div id="digSurveyFill" style="width:' + pct.toFixed(1) + '%;background:#6b8f4e;"></div></div>';
    h += '<p class="note" style="margin:6px 0 0;">調査回数 <b id="digDugTxt">' + (d.totalDug || 0) + '</b>・発掘数 <b id="digFoundTxt">' + (d.totalFound || 0) + '</b>（琥珀と化石の合計）</p>';
    /* alpha.161: the specialized-kind supply assignment —
       one button per dig kind (the seed-planting choice in
       dig's own grammar), lit while assigned; tapping the
       lit one again unassigns. Changing is free and instant.
       The status line under the buttons is the volatile
       readout (digAssignTxt). */
    var assignNow = digSpAssign();
    var assignBtns = '';
    spKindsOfType('dig').forEach(function(kd){
      assignBtns += '<button type="button" data-digact="spassign" data-digkind="' + kd.key + '" style="' + (assignNow === kd.key ? DIG_BTN_ON : DIG_BTN) + '">' + kd.name + '</button>';
    });
    h += '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:10px 0 4px;">'
      + '<span style="font-weight:700;font-size:13px;color:var(--ink-soft);">特化種への供給</span>'
      + assignBtns
      + '</div>';
    h += '<p class="note" id="digAssignTxt" style="margin:0 0 4px;">' + digAssignText() + '</p>';
    h += '<div id="digRecentBox">' + digRecentHtml() + '</div>';
    /* beta.63: harvest the depth input's live text BEFORE the
       rebuild destroys it, and guard the swap itself: the
       focusin/input listeners keep digTierDraft current while
       typing, but the draft is re-read from the element at the
       last possible moment so no event-delivery assumption
       remains, and digTierRebuilding keeps the removal's own
       blur/change (which fire during the swap and DO reach the
       delegated handlers) from committing the half-typed text. */
    var oldTin = document.getElementById('digTierInput');
    if(oldTin && document.activeElement === oldTin) digTierDraft = oldTin.value;
    var db = $('digBody');
    digTierRebuilding = true;
    if(db) db.innerHTML = h;
    digTierRebuilding = false;
    /* beta.63: a rebuild re-creates the depth input from
       scratch; if the player is mid-edit, hand the new input
       the draft text and the focus back (caret at the end), so
       the rebuild is invisible to the typing. */
    if(digTierDraft != null){
      var tin = document.getElementById('digTierInput');
      if(tin){
        if(tin.value !== digTierDraft) tin.value = digTierDraft;
        tin.focus();
        var tlen = tin.value.length;
        try{ tin.setSelectionRange(tlen, tlen); }catch(_){ }
      }
    }
    var e = '';
    e += '<p class="note" style="margin-bottom:8px;">分解ポイント <b id="digPtsTxt">' + (d.points || 0) + ' pt</b> ・ 装備枠 <b>' + (d.equipped || []).length + ' / ' + equipSlotMax() + '</b> ・ 今のレアリティ上限は <b>' + DIG_RARITY_NAMES[digRarityCap()] + '</b> まで ・ 所持 <b>' + (d.items || []).length + ' 件</b></p>';
    var mode = digViewMode();
    /* selection hygiene: picks that stopped being selectable
       (equipped since, protected since, dismantled) fall away */
    if(digSelectMode){
      for(var suid in digSelection){
        var sit = digItemByUid(suid);
        if(!sit || !digSelectable(sit)) delete digSelection[suid];
      }
    }
    if(digSelectMode){
      var binfo = digBulkInfo();
      e += '<div class="dig-selbar"><span>選択中 <b>' + binfo.n + ' 件</b> ／ 分解で <b>+' + binfo.pts + ' pt</b></span>'
        + '<span style="display:flex;gap:6px;flex-wrap:wrap;">'
        + '<button type="button" data-digact="selall" style="' + DIG_BTN + '">表示中を全選択</button>'
        + '<button type="button" data-digact="selclear" style="' + DIG_BTN + '"' + (binfo.n ? '' : ' disabled') + '>選択クリア</button>'
        + '<button type="button" data-digact="selgo" style="' + DIG_BTN_ON + '"' + (binfo.n ? '' : ' disabled') + '>' + binfo.n + '件を分解して +' + binfo.pts + ' pt</button>'
        + '<button type="button" data-digact="selexit" style="' + DIG_BTN + '">やめる</button>'
        + '</span></div>'
        + '<p class="note" style="margin:0 0 8px;">タップで選択／解除。装備中と保護中は選べないわ（タップで詳細が開く）。「表示中を全選択」は、表示フィルターで絞り込んだ中から選ぶの。</p>';
    }else{
      /* alpha.129: the mail-style toolbar, three fixed rows.
         Row 1: the view toggle (marks: 2x2 squares / lines),
         the size-step pulldown (its steps belong to the CURRENT
         mode — grid steps beside grid, list steps beside list),
         and the funnel, which opens the tabbed filter editor
         and carries a mark while the display filter is set.
         Row 2: bulk dismantle. Row 3: the auto-dismantle status
         (summary + 設定， which opens the same editor on its
         auto tab) — last, because its height varies with the
         summary and must not push the other rows around. */
      var vActive = digFilterActiveCount(digViewFilter);
      var sizeNow = mode === 'grid' ? digGridSize() : digListSize();
      var sizeLabels = mode === 'grid'
        ? { A:'大きめ（3列）', B:'標準（4列）', C:'小さめ（5列）' }
        : { A:'大きめ', B:'標準', C:'小さめ' };
      var sizeOpts = ['A', 'B', 'C'].map(function(s){
        return '<option value="' + s + '"' + (sizeNow === s ? ' selected' : '') + '>' + sizeLabels[s] + '</option>';
      }).join('');
      e += '<div class="dig-tbar">'
        + '<div class="dig-tbar-row">'
        + '<span class="dig-viewtog">'
        + '<button type="button" data-digact="view" data-digview="grid" class="dig-icobtn' + (mode === 'grid' ? ' on' : '') + '" aria-label="グリッド表示">' + DIG_ICON_GRID + '</button>'
        + '<button type="button" data-digact="view" data-digview="list" class="dig-icobtn' + (mode === 'list' ? ' on' : '') + '" aria-label="リスト表示">' + DIG_ICON_LIST + '</button>'
        + '</span>'
        + '<select id="digSizeSel" class="dig-sizesel" aria-label="表示サイズ">' + sizeOpts + '</select>'
        + '<button type="button" data-digact="filter" data-digtarget="view" class="dig-funnelbtn">' + DIG_ICON_FUNNEL + 'フィルター' + (vActive ? '<span class="dig-funnel-dot" title="表示フィルター設定中">●</span>' : '') + '</button>'
        + '<button type="button" data-digact="sort" class="dig-funnelbtn" style="flex:0 1 auto;">並び替え' + (digSortConfig().length ? '<span class="dig-funnel-dot" title="並び替え設定中">●</span>' : '') + '</button>'
        + '</div>'
        + '<button type="button" data-digact="selmode" class="dig-bulkbtn">一括分解</button>'
        + '<div class="dig-autorow"><span class="dig-autotxt">自動分解：' + digAutoSummary() + '</span>'
        + '<button type="button" data-digact="filter" data-digtarget="auto" class="dig-autoset">設定</button></div>'
        + '</div>';
    }
    var eq = digEquippedItems();
    var contCls = mode === 'grid' ? 'dig-grid dig-grid-' + digGridSize().toLowerCase() : 'dig-rows dig-rows-' + digListSize().toLowerCase();
    if(eq.length){
      e += '<div style="font-weight:700;font-size:13px;color:var(--ink-soft);margin-bottom:6px;">装備中</div>';
      e += '<div class="' + contCls + '">';
      eq.forEach(function(it){ e += digItemCellHtml(it, mode); });
      e += '</div>';
      /* alpha.189: the combined effect of everything equipped,
         right where the swapping decision is made — the same
         chunks the stats table prints (digEquipTotalsParts). */
      var eqTotParts = digEquipTotalsParts();
      if(eqTotParts.length){
        e += '<p class="note" style="margin:6px 0 0;">装備の効果合計：' + eqTotParts.join(' ／ ') + '</p>';
      }
    }else{
      e += '<p class="note">まだ何も装備していないわ。掘れた琥珀や化石を身に着けると、その性能が森に効き始めるの。</p>';
    }
    var invAll = (d.items || []).filter(function(it){ return d.equipped.indexOf(it.uid) < 0; });
    var inv = invAll;
    if(digFilterActiveCount(digViewFilter) > 0) inv = invAll.filter(function(it){ return digFilterPicks(digViewFilter, it); });
    /* alpha.209: the multi-key sort orders the filtered copy
       (never d.items itself); unset it returns the list as-is */
    inv = digApplySort(inv);
    if(invAll.length){
      /* beta.60: one rebuild paints at most digShowLimit cells
         (see the constant's comment). The heading always tells
         the true counts; the もっと見る button below pages the
         rest in, and the bulk-select filter works on the data,
         so reducing a huge inventory never needed the cells. */
      var shownN = Math.min(inv.length, digShowLimit);
      e += '<div style="font-weight:700;font-size:13px;color:var(--ink-soft);margin:12px 0 6px;">所持品'
        + (inv.length !== invAll.length
          ? '（' + invAll.length + ' 件中 ' + inv.length + ' 件を表示' + (shownN < inv.length ? '・先頭 ' + shownN + ' 件まで' : '') + '）'
          : '（' + invAll.length + ' 件' + (shownN < inv.length ? '・先頭 ' + shownN + ' 件を表示' : '') + '）') + '</div>';
      if(inv.length){
        e += '<div class="' + contCls + '">';
        for(var invI = 0; invI < shownN; invI++) e += digItemCellHtml(inv[invI], mode);
        e += '</div>';
        if(inv.length > shownN){
          e += '<div style="text-align:center;margin:10px 0 2px;">'
            + '<p class="note" style="margin:0 0 6px;">表示は先頭 ' + shownN + ' 件まで（残り ' + (inv.length - shownN) + ' 件）。表示フィルターで絞り込むと、残りの中も見えるわ。一括分解の「該当を全選択」は、表示されていない分も選べるの。</p>'
            + '<button type="button" data-digact="more" style="' + DIG_BTN + '">もっと見る（次の ' + Math.min(DIG_SHOW_STEP, inv.length - shownN) + ' 件）</button></div>';
        }
      }else{
        e += '<p class="note">表示フィルターに合う物がないわ。絞り込みをクリアすると全部見えるわよ。</p>';
      }
    }else if(!eq.length){
      e += '<p class="note">所持品はまだないわ。発掘で琥珀や化石が掘れるのを待って。</p>';
    }
    var eb = $('equipBody');
    if(eb) eb.innerHTML = e;
    digRecentShown = digRecentHtml();
    digVolatileSync(d, tier, req);
  }
  /* β verification hook (same pattern as window.__VINE2__):
     lets the headless harness drive and read the dig system. */
  window.__DIG__ = {
    state: function(){ return state; },
    dig: function(){ return dig(); },
    unlocked: digUnlocked,
    tierMax: digTierMax,
    /* beta.51: the depth counter, its grant, the generalised
       formulas and the new-marker state, for the harness */
    depth: digDepth,
    grantDepth: digGrantDepth,
    /* beta.72: the deepest-follow unlock, for the harness */
    followUnlocked: digFollowUnlocked,
    reqFor: digReqFor,
    /* alpha.90: the BN requirement the game itself judges by */
    reqBNFor: digReqBN,
    bandFor: digBandFor,
    findWFor: digFindWFor,
    unseen: digUnseen,
    markSeen: digSeenSet,
    rarityCap: digRarityCap,
    slotsMax: equipSlotMax,
    tick: digTick,
    forceFind: function(tierOverride){ return digGrantFind(tierOverride != null ? tierOverride : dig().tier); },
    rollItem: function(o){ o = o || {}; return digMakeItem(o.tier != null ? o.tier : 1, o); },
    propValue: digPropValue,
    propText: digPropText,
    equip: digEquip,
    unequip: digUnequip,
    dismantle: digDismantle,
    reroll: digReroll,
    points: function(){ return dig().points || 0; },
    /* alpha.161: the specialized-kind supply assignment, for
       the harness (the pane buttons ride the same setter) */
    spAssign: function(){ return digSpAssign(); },
    setSpAssign: digSetSpAssign,
    setTier: digSetTier,
    itemName: digItemName,
    dismantleYield: function(uid){ var it = digItemByUid(uid); return it ? digDismantleYield(it) : null; },
    rerollCost: function(uid, lockedIdx){ var it = digItemByUid(uid); return it ? digRerollCost(it, (lockedIdx || []).length) : null; },
    equipLogSum: digEquipLogSum,
    propLogSum: digPropLogSum,
    offcapSec: digOffcapSec,
    /* alpha.189: the factor-form aggregate (growth / quest /
       pmult totals over equipped items), published
       read-only for the stats table's equipment totals row.
       The function itself is unchanged; consumers keep reading
       the same values they always did. (alpha.205: evtfreq no
       longer rides this form — see evtMult below.) */
    factorMult: digFactorMult,
    /* alpha.205: the saturated evtfreq aggregate — the event
       interval multiplier itself (1 = no shortening) and the
       raw summed contribution behind it, for the harness. */
    evtMult: digEvtMult,
    evtFreqSum: function(){ return digPropLogSum('evtfreq'); },
    /* alpha.208: the saturated diglog aggregate — the survey
       multiplier itself and the raw summed log behind it, for
       the harness. */
    digLogMult: digLogMult,
    digLogSum: function(){ return digPropLogSum('diglog'); },
    /* alpha.189: the equipment totals chunks, for the harness
       (the stats table and the pane line render the same call) */
    equipTotals: digEquipTotalsParts,
    prodLogBoost: prodLogBoost,
    recentFinds: function(){ return digRecentFinds.slice(); },
    /* beta.55: the inventory rework — filter semantics, the
       robust number parser, protection, selection mode and
       bulk dismantle, for the harness */
    parseFilterNum: digParseFilterNum,
    /* beta.63: the depth stepper input's parser, for the harness */
    parseTierInput: digParseTierInput,
    filterMatch: function(f, uid){ var it = digItemByUid(uid); return it ? digFilterMatch(sanitizeDigFilter(f), it) : null; },
    /* beta.66: the polarity-aware claim, for the harness */
    filterPicks: function(f, uid){ var it = digItemByUid(uid); return it ? digFilterPicks(sanitizeDigFilter(f), it) : null; },
    filterActiveCount: function(f){ return digFilterActiveCount(sanitizeDigFilter(f)); },
    emptyFilter: function(){ return defaultDigFilter(); },
    sanitizeFilter: function(f){ return sanitizeDigFilter(f); },
    autoFilter: function(){ return dig().autoFilter; },
    setAutoFilter: function(f){ dig().autoFilter = sanitizeDigFilter(f); digSig = ''; },
    viewFilter: function(){ return digViewFilter; },
    setViewFilter: function(f){ digViewFilter = sanitizeDigFilter(f); digSig = ''; },
    /* alpha.129: the mail-style surface — per-mode sizes and
       the visible-set bulk selection (the old selFilter /
       setSelFilter / bulkSelectByFilter hooks are gone with
       the abolished third filter system) */
    gridSize: digGridSize,
    listSize: digListSize,
    toggleLock: digToggleLock,
    isLocked: function(uid){ var it = digItemByUid(uid); return it ? !!it.lock : null; },
    selectable: function(uid){ var it = digItemByUid(uid); return it ? digSelectable(it) : null; },
    selectMode: function(on){ if(on != null){ digSelectMode = !!on; if(!digSelectMode) digSelection = {}; digSig = ''; } return digSelectMode; },
    selection: function(){ return Object.keys(digSelection).filter(function(u){ return digSelection[u]; }); },
    select: function(uid, on){ if(on === false) delete digSelection[uid]; else digSelection[uid] = true; digSig = ''; },
    bulkSelectVisible: digBulkSelectVisible,
    bulkInfo: digBulkInfo,
    bulkExecute: digBulkExecute,
    viewMode: digViewMode,
    openDetail: digOpenDetail,
    detailUid: function(){ return digDetailUid; },
    openFilter: digOpenFilter,
    /* alpha.209: the multi-key sort surface, for the harness */
    openSort: digOpenSort,
    sortConfig: digSortConfig,
    setSortConfig: function(cfg){ digSaveSortConfig(Array.isArray(cfg) ? cfg : []); },
    applySort: digApplySort,
    filterStage: function(){ return digFilterStage; },
    applyFilter: digApplyFilter,
    /* beta.56: auto-dismantle / cap surface for the harness */
    itemCap: function(){ return DIG_ITEM_CAP; },
    /* beta.60: the inventory paint limit, for the harness */
    showLimit: function(){ return digShowLimit; }
  };

  function renderVine(forceV2){
    var card = $('vineCard');
    if(!card) return;
    var unl = vineUnlocked();
    card.style.display = unl ? '' : 'none';
    if(!unl) return;
    var v = state.vine;
    var nt = $('vineNew');
    if(nt) nt.style.display = (state.news && state.news['vine']) ? '' : 'none';
    var vinePaneVis = !!forceV2 || paneOpen('vine');
    var sumEl = $('vineSummary');
    if(sumEl && vinePaneVis) setTxtIf(sumEl, '蔦の巡り ' + fmt(bnFloor(v.web || BN_ZERO)) + '（毎秒 +' + (Math.round(vineRate() * 10) / 10) + '・餌は花と受粉とさえずりと株の育ち）' + (bnCmp(v.peak || BN_ZERO, BN_ZERO) > 0 ? '／最大到達点 ' + fmt(bnFloor(v.peak || BN_ZERO)) + (bnCmp(v.web || BN_ZERO, v.peak || BN_ZERO) < 0 ? '（復帰加速中）' : '') : '') + '／生涯で巡らせた蔦 ' + fmt(bnFloor(v.woven || BN_ZERO)));
    var boostEl = $('vineBoostInfo');
    if(boostEl && vinePaneVis){
      var wLog = bnCmp(v.web || BN_ZERO, BN_ZERO) > 0 ? VINE_WEB_LOG * bnLog10p1(v.web || BN_ZERO) : 0;
      var tMult = seedMult('tsuta');
      setTxtIf(boostEl, '蔦の力：巡りそのもので全生産 ×' + fmtMultCoreBN(bnFromLog10(wLog)) + (tMult > 1 ? '（蔦の種 ×' + tMult.toFixed(2) + ' が営み全体へ薄く効いている）' : '') + '。伸びた蔦は本数になって、重みでクエストへ配れるわ（生涯の巡りの常駐分も別に効いているの）');
    }
    /* beta.25: forceV2 marks a player-driven render — the vine2
       panel then rebuilds at once instead of waiting out its
       1-second automatic throttle */
    renderVine2(!!forceV2);
  }
  /* one dispatch for every [data-digact] control, shared by
     the soil pane and the detail modal (beta.55) */
  function digDispatchAct(b){
    var act = b.getAttribute('data-digact'), uid = b.getAttribute('data-diguid');
    if(act === 'tierprev' || act === 'tiernext'){
      /* beta.63: the depth steppers. digSetTier clamps to
         [1, digTierMax()], so both ends simply stop. */
      var tcur = Math.min(digTierMax(), Math.max(1, Math.floor(Number(dig().tier) || 1)));
      digSetTier(tcur + (act === 'tiernext' ? 1 : -1));
    }
    else if(act === 'spassign'){ digSetSpAssign(b.getAttribute('data-digkind')); }
    else if(act === 'tiermax'){
      /* beta.72: the deepest button — digSetTier to the max.
         Landing on the max never disturbs the follow
         preference (digSetTier only drops it below the max). */
      digSetTier(digTierMax());
    }
    else if(act === 'tierfollow'){
      /* beta.72: the follow toggle. The unlock is re-checked
         here, not just at render: a locked player can never
         switch the preference on. Switching ON snaps the tier
         to the deepest at once — following means being there. */
      if(digFollowUnlocked()){
        var dfol = dig();
        dfol.tierFollow = !dfol.tierFollow;
        if(dfol.tierFollow) digSetTier(digTierMax());
        digSig = '';
      }
    }
    else if(act === 'equip'){ if(!digEquip(uid)) toast('装備枠がいっぱいよ', 'ntDigOp', true); }
    else if(act === 'unequip') digUnequip(uid);
    else if(act === 'dismantle'){
      var y = digDismantle(uid);
      if(y !== false) toast('分解して <b>' + y + ' pt</b> を得たわ', 'ntDigOp');
      else { var lit = digItemByUid(uid); if(lit && lit.lock) toast('保護中は分解できないわ', 'ntDigOp', true); }
    }
    else if(act === 'lockitem') toast(digToggleLock(uid) ? '保護したわ。自動分解でも一括分解でも守られるの' : '保護を外したわ', 'ntDigOp');
    else if(act === 'rerollopen'){ digRerollUid = (digRerollUid === uid) ? null : uid; if(digRerollUid && !digLocks[uid]) digLocks[uid] = []; }
    else if(act === 'lock'){ var idx = Number(b.getAttribute('data-digidx')) || 0; var arr = digLocks[uid] || (digLocks[uid] = []); arr[idx] = !arr[idx]; }
    else if(act === 'reroll'){
      var it = digItemByUid(uid);
      if(it){
        var lk = digLocks[uid] || [], locked = [];
        it.props.forEach(function(p, i){ if(lk[i]) locked.push(i); });
        var c = digReroll(uid, locked);
        if(c !== false) toast('リロールしたわ（' + c + ' pt）', 'ntDigOp');
        else toast('ポイントが足りないか、全部固定されているわ', 'ntDigOp', true);
      }
    }
    else if(act === 'cell'){
      if(digSelectMode){
        var cit = digItemByUid(uid);
        if(cit && digSelectable(cit)){ if(digSelection[uid]) delete digSelection[uid]; else digSelection[uid] = true; }
        else digOpenDetail(uid);
      }else digOpenDetail(uid);
    }
    else if(act === 'detail') digOpenDetail(uid);
    else if(act === 'view'){ var v = b.getAttribute('data-digview'); if(v === 'grid' || v === 'list'){ setSetting('digView', v); saveGame(true); } }
    else if(act === 'more'){ digShowLimit += DIG_SHOW_STEP; }
    else if(act === 'filter'){ digOpenFilter(b.getAttribute('data-digtarget') || 'view'); }
    else if(act === 'sort'){ digOpenSort(); }
    else if(act === 'selmode'){ digSelectMode = true; digSelection = {}; }
    else if(act === 'selexit'){ digSelectMode = false; digSelection = {}; }
    else if(act === 'selall'){ var added = digBulkSelectVisible(); toast(added ? '<b>' + added + ' 件</b> をまとめて選んだわ' : '表示中の物は、もう全部選ばれているわ', 'ntDigOp'); }
    else if(act === 'selclear'){ digSelection = {}; }
    else if(act === 'selgo'){
      var info = digBulkInfo();
      if(info.n > 0){
        var bb = $('digBulkBody');
        if(bb) bb.innerHTML = '<p class="note" style="margin:0;">選択中の <b>' + info.n + ' 件</b> を全部分解して、<b>' + info.pts + ' pt</b> を得るわ。装備中と保護中は含まれていないの。分解は取り消せないわよ。</p>';
        openModal('digBulkModal');
      }
    }
  }
  function buildLayers(){
    var sc = $('soilCard');
    if(sc) sc.addEventListener('click', function(){ clearNewsAt('card:soil'); });
    if(sc) sc.addEventListener('click', function(ev){
      var b = ev.target && ev.target.closest ? ev.target.closest('[data-digact]') : null;
      if(!b) return;
      digDispatchAct(b);
      digSig = '';
      renderDig(true);
    });
    /* alpha.129: the toolbar's size pulldown — a <select>, so
       it rides a change listener rather than the click
       dispatch. The step belongs to the CURRENT view mode:
       grid steps write digGridSize, list steps digListSize,
       each remembered in settings like digView itself. */
    if(sc) sc.addEventListener('change', function(ev){
      if(!ev.target || ev.target.id !== 'digSizeSel') return;
      var v = ev.target.value;
      if(v !== 'A' && v !== 'B' && v !== 'C') return;
      setSetting(digViewMode() === 'grid' ? 'digGridSize' : 'digListSize', v);
      saveGame(true);
      digSig = '';
      renderDig(true);
    });
    /* beta.63: the depth input's editing lifecycle, delegated
       from the soil card like the click dispatch. Typing only
       updates the session draft; the depth commits through the
       robust parser on change / focusout (whichever the browser
       fires first — the commit is idempotent) or on Enter.
       The blur-path commits deliberately do NOT rebuild here:
       focusout fires mid-gesture when the player taps a stepper
       straight after typing, and rebuilding then would detach
       that button before its click lands, swallowing the step.
       digSetTier has already cleared the signature, so the
       soil pane's next render pass (or the click dispatch's
       own renderDig) rebuilds with the committed depth. */
    if(sc){
      sc.addEventListener('focusin', function(ev){
        if(ev.target && ev.target.id === 'digTierInput') digTierDraft = ev.target.value;
      });
      sc.addEventListener('input', function(ev){
        if(ev.target && ev.target.id === 'digTierInput') digTierDraft = ev.target.value;
      });
      sc.addEventListener('keydown', function(ev){
        if(ev.target && ev.target.id === 'digTierInput' && (ev.key === 'Enter' || ev.keyCode === 13)){
          ev.preventDefault();
          digCommitTierInput(ev.target.value);
          /* blur BEFORE the rebuild: the commit has settled the
             depth, and the rebuild's draft harvest must not
             resurrect the just-committed raw text (a full-width
             ７, a clamped 1e2, a rejected @) over the stored
             value the skeleton is about to paint. The blur's
             own focusout commit is a no-op — the draft is
             already cleared. */
          ev.target.blur();
          renderDig(true);
        }
      });
      var digTierBlurCommit = function(ev){
        if(digTierRebuilding) return; /* the rebuild's own removal blur, not the player's */
        if(ev.target && ev.target.id === 'digTierInput' && digTierDraft != null) digCommitTierInput(ev.target.value);
      };
      sc.addEventListener('change', digTierBlurCommit);
      sc.addEventListener('focusout', digTierBlurCommit);
    }
    /* beta.55: the dig modals live outside the soil card, so
       they carry their own listeners */
    var dm = $('digDetailModal');
    if(dm) dm.addEventListener('click', function(ev){
      var b = ev.target && ev.target.closest ? ev.target.closest('[data-digact]') : null;
      if(!b) return;
      digDispatchAct(b);
      digSig = '';
      renderDig(true);
      if(digDetailUid) renderDigDetail();
    });
    var dclose = $('digDetailClose');
    if(dclose) dclose.addEventListener('click', function(){ closeModal('digDetailModal'); digDetailUid = null; digRerollUid = null; });
    var fapply = $('digFilterApply');
    if(fapply) fapply.addEventListener('click', digApplyFilter);
    var fcancel = $('digFilterCancel');
    if(fcancel) fcancel.addEventListener('click', function(){ digFilterStage = null; closeModal('digFilterModal'); });
    /* alpha.209: the sort editor's wiring — immediate-apply,
       so each gesture saves and re-renders on the spot */
    var sclose = $('digSortClose');
    if(sclose) sclose.addEventListener('click', function(){ closeModal('digSortModal'); });
    var sreset = $('digSortReset');
    if(sreset) sreset.addEventListener('click', function(){ digSaveSortConfig([]); renderDigSortEditor(); renderDig(true); });
    var sbody = $('digSortBody');
    if(sbody){
      sbody.addEventListener('click', function(ev){
        var b = ev.target && ev.target.closest ? ev.target.closest('[data-digsort]') : null;
        if(!b || b.disabled) return;
        digSortEdit(b.getAttribute('data-digsort'), Number(b.getAttribute('data-digsortidx')), b.getAttribute('data-digsortkey'));
      });
      sbody.addEventListener('change', function(ev){
        if(!ev.target || ev.target.id !== 'digSortPropSel') return;
        var cfg = digSortConfig();
        for(var i = 0; i < cfg.length; i++){
          if(cfg[i].k === 'effect'){ cfg[i].p = DIG_PROP_IDS.indexOf(ev.target.value) >= 0 ? ev.target.value : 'plog'; break; }
        }
        digSaveSortConfig(cfg);
        renderDig(true);
      });
    }
    var fclear = $('digFilterClear');
    if(fclear) fclear.addEventListener('click', function(){
      if(!digFilterStage) return;
      /* the clear button clears the CURRENT tab's staged
         filter (spec §2-7: the display filter always has a
         one-shot clear; the auto tab clears the same way) */
      if(digFilterStage.tab === 'auto') digFilterStage.fa = defaultDigFilter();
      else digFilterStage.fv = defaultDigFilter();
      renderDigFilterEditor();
    });
    var ftabs = $('digFilterTabs');
    if(ftabs) ftabs.addEventListener('click', function(ev){
      var b = ev.target && ev.target.closest ? ev.target.closest('[data-digftab]') : null;
      if(!b || !digFilterStage) return;
      var t = b.getAttribute('data-digftab');
      if(t !== 'view' && t !== 'auto') return;
      if(digFilterStage.tab === t) return;
      digHarvestLevelInput();
      digFilterStage.tab = t;
      renderDigFilterEditor();
    });
    var fbody = $('digFilterBody');
    if(fbody){
      fbody.addEventListener('change', function(ev){
        if(!digFilterStage) return;
        var t = ev.target, f = digStageFilter();
        if(!f) return;
        if(t.hasAttribute && t.hasAttribute('data-fon')){
          var kind = t.getAttribute('data-fon');
          if(kind === 'rarity') f.rarityOn = !!t.checked;
          else if(kind === 'level') f.levelOn = !!t.checked;
          else if(kind === 'cats') f.catsOn = !!t.checked;
          else if(kind === 'props') f.propsOn = !!t.checked;
        }else if(t.hasAttribute && t.hasAttribute('data-frar')){
          f.rarities = Array.prototype.map.call(fbody.querySelectorAll('input[data-frar]:checked'), function(x){ return Number(x.getAttribute('data-frar')); });
          /* alpha.129: contents switch their category on */
          if(f.rarities.length) digSectionAutoOn('rarity');
        }else if(t.hasAttribute && t.hasAttribute('data-fcat')){
          f.cats = Array.prototype.map.call(fbody.querySelectorAll('input[data-fcat]:checked'), function(x){ return x.getAttribute('data-fcat'); });
          if(f.cats.length) digSectionAutoOn('cats');
        }else if(t.hasAttribute && t.hasAttribute('data-fpmode')){
          f.propsMode = (t.getAttribute('data-fpmode') === 'or') ? 'or' : 'and';
        }else if(t.hasAttribute && t.hasAttribute('data-fpol')){
          f.polarity = (t.getAttribute('data-fpol') === 'except') ? 'except' : 'match';
        }else if(t.id === 'digFLevelDir'){
          f.levelDir = (t.value === 'ge') ? 'ge' : 'le';
          digSectionAutoOn('level');
        }else if(t.id === 'digFLevelVal'){
          digSectionAutoOn('level');
        }
      });
      /* typing in the level field is already "choosing a
         value", so the category follows on input, not only
         on the field's change (blur) */
      fbody.addEventListener('input', function(ev){
        if(!digFilterStage) return;
        if(ev.target && ev.target.id === 'digFLevelVal') digSectionAutoOn('level');
      });
      fbody.addEventListener('click', function(ev){
        if(!digFilterStage) return;
        var b = ev.target && ev.target.closest ? ev.target.closest('[data-fprop]') : null;
        if(!b) return;
        var f = digStageFilter();
        if(!f) return;
        var p = b.getAttribute('data-fprop'), dlt = Number(b.getAttribute('data-fd')) || 0;
        var n = Math.max(0, Math.min(5, (f.props[p] || 0) + dlt));
        if(n > 0) f.props[p] = n; else delete f.props[p];
        if(n > 0) digSectionAutoOn('props');
        var span = $('digFCount-' + p);
        if(span) span.textContent = n;
      });
    }
    var bexec = $('digBulkExec');
    if(bexec) bexec.addEventListener('click', function(){
      var r = digBulkExecute();
      closeModal('digBulkModal');
      toast('<b>' + r.n + ' 件</b> を分解して <b>' + r.pts + ' pt</b> を得たわ', 'ntDigOp');
      digSig = '';
      renderDig(true);
    });
    var bcancel = $('digBulkCancel');
    if(bcancel) bcancel.addEventListener('click', function(){ closeModal('digBulkModal'); });
    var bc = $('birdCard');
    if(bc) bc.addEventListener('click', function(){ clearNewsAt('card:bird'); });
    var vc = $('vineCard');
    if(vc) vc.addEventListener('click', function(ev){
      clearNewsAt('card:vine');
      var b = ev.target && ev.target.closest ? ev.target.closest('[data-v2act]') : null;
      if(!b) return;
      var act = b.getAttribute('data-v2act'), id = b.getAttribute('data-v2id');
      if(act === 'start') vine2StartQuest(id);
      else if(act === 'check') vine2SetChecked(id, !!b.checked);
      else if(act === 'alloc') vine2Alloc(id, Number(b.getAttribute('data-v2d')) || 0);
      else if(act === 'fcheck') vine2FrameSetChecked(b.getAttribute('data-v2fam'), !!b.checked);
      else if(act === 'falloc') vine2FrameAlloc(b.getAttribute('data-v2fam'), Number(b.getAttribute('data-v2d')) || 0);
      else if(act === 'ftier') vine2FrameSetTier(b.getAttribute('data-v2fam'), Number(b.getAttribute('data-v2tier')) || 1);
      else if(act === 'skill'){ if(vine2ChooseSkill(id)){ var sd = VINE_SKILL_BY_ID[id]; if(sd) toast('スキル取得 <b>' + sd.name + '</b>（' + sd.desc + '）', 'ntSkill'); } }
      else if(act === 'collapse'){ vine2ToggleCollapsed(b.getAttribute('data-v2key')); }
      vine2Sig = '';
      /* beta.25: a control inside the vine card was just used —
         the panel reflects it immediately, throttle or not */
      renderVine(true);
    });
  }

