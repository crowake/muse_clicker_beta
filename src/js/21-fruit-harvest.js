"use strict";
  /* ---- harvest passives （収穫パッシブ） -------------------------
     Per-type lifetime points, earned by hand-harvesting a
     ripe株 fruit — each hand-picked fruit adds exactly
     PASSIVE_BASE_PT x G (the orchard multiplier at that
     moment), fixed for base株 and for specialized株 (into
     their own pool) alike — and, through the time-based
     supply, by producing株 once per production hour at
     exactly the same fixed rate (see settlePassiveTicks).
     The garden fruit's harvest adds a third, small source:
     a randomly drawn type's passive, gently wavering
     x0.8-x1.2 around the base (see rollGardenFruitPassive).
     Points already banked are never re-valued when G grows —
     later harvests simply add at the new, thicker rate. The
     passive's own factor is a SEPARATE multiplicative frame,
     10^(k x pt) with a PER-TYPE coefficient k (PASSIVE_K below),
     applied across the type's whole category at each channel's
     computation site: 'all' folds into finishProd as a log
     addition, つる/精霊/花 multiply their channel totals
     (flower also widens the bloom supply), 蜂 multiplies
     capacity, work rates, auto-clicks and the bee boost log,
     鳥 multiplies chirping / carrying and the bird boost log,
     蔦 multiplies the web's growth, its own log weight and the
     network amplification share. The factor is recomputed from
     the banked pt and the CURRENT k on every read, so retuning
     k revalues existing totals without touching the save.
     土 is the exception — it has NO power-side multiplier:
       - power side: until alpha.132 the passive banked
         compressed extra steps (2.0 x log10(1 + pt/50)) into an
         "effective soil level" beside the grown depth. The soil
         rebuild retired that frame: depth is grown by time and
         acceleration only, and soilBoostLog reads the grown
         depth alone. passiveLog('soil') must NEVER be added to
         the soil boost log. (Pre-rebuild saves had their extra
         steps folded into the depth itself by migrateSoilV1.)
       - time side: PASSIVE_K.soil (0.0001) is the TIME factor
         only — passiveMult('soil') = 10^(0.0001 x pt) speeds
         soil growth (multiplied in soilSync) and shortens
         maturation (divided in maturationMs).
     Passives are stored at the save's top level and survive
     natural rotation; only a hard reset clears them. */
  var PASSIVE_BASE_PT = 5;
  var PASSIVE_K = { all:0.0025, tsuru:0.0030, spirit:0.0020, flower:0.0008, bee:0.0008, soil:0.0001, bird:0.0008, tsuta:0.0008, dig:0.0008 };
  function passiveK(id){ var k = PASSIVE_K[id]; return (typeof k === 'number' && isFinite(k)) ? k : 0; }
  function passivePt(id){
    if(!state.passive || typeof state.passive !== 'object') return 0;
    var v = Number(state.passive[id]);
    return (isFinite(v) && v > 0) ? v : 0;
  }
  /* The RAW passive log: banked pt x the type's coefficient.
     This is a log10 multiplier by definition — the quantity
     that used to be materialised as 10^rawLog by passiveMult,
     which overflowed the double range (rawLog > ~308.25) into
     Infinity and, through bnMulNum, into a fabricated
     { m:1, e:1e12 } amount. The banked pt and K stay exactly
     as they are; the conversion below lives on the EFFECT
     side only, so existing saves are re-read safely. */
  function passiveLogRaw(id){ return passivePt(id) * passiveK(id); }
  /* beta.54 soft cap on the effective passive log — the shape
     あけ chose (2026-12-01): "decays forever, but has no
     ceiling". At and below the knee the effective log IS the
     raw log, untouched; past the knee the tail is logarithmic,
     f(x) = KNEE + B x ln(1 + (x - KNEE) / B), so the effective
     log keeps growing without bound while its increments
     decay towards zero. Value and slope are both continuous
     at the knee. The finite-asymptote soft-min form was
     considered and rejected: settling onto a finite ceiling
     is a ceiling by another name. KNEE / B are 仮置き (alpha
     placeholders): with them, the raw log at the old overflow
     thresholds (~308.25) reads back as ~221.3. */
  var PASSIVE_LOG_KNEE = 150;
  var PASSIVE_LOG_TAIL = 50;
  function softCapLogTail(x){
    if(!(x > 0)) return 0;
    if(x <= PASSIVE_LOG_KNEE) return x;
    return PASSIVE_LOG_KNEE + PASSIVE_LOG_TAIL * Math.log(1 + (x - PASSIVE_LOG_KNEE) / PASSIVE_LOG_TAIL);
  }
  /* The EFFECTIVE passive log — the one every effect reader
     (finishProd's 'all' addition, the boost logs, the channel
     factors, the display) shares. For any finite banked pt
     this is always a finite log. */
  function passiveLog(id){ return softCapLogTail(passiveLogRaw(id)); }
  /* alpha.77: materialised through pow10Sat (02-numbers.js) —
     the effective log's tail is unbounded by design, so past
     the double ceiling the factor saturates at DBL_MAX instead
     of returning Infinity into the double-domain channels.
     Identical for every finite power. */
  function passiveMult(id){ return pow10Sat(passiveLog(id)); }
  /* 土 passive, time side: the factor for soil growth speed
     (multiplied) and maturation length (divided). Same value as
     passiveMult('soil'); named separately so the soil wiring
     reads as time-side only. beta.54: it reads the same
     soft-capped effective log as every other passive, so the
     time factor can no longer overflow to Infinity either
     (the raw form fired at pt ~3.08M); below the knee
     (pt <= 1.5M on the soil coefficient) it is unchanged.
     A time-domain-specific tuning of the knee / tail is a
     separate later decision — the shared placeholder is used
     here so the overflow path closes now. */
  function soilPassiveTimeMult(){ return pow10Sat(passiveLog('soil')); }
  /* alpha.101: pt is a game quantity, so past fmt's plain range
     (10^4) it follows the notation setting through fmt() like
     every other quantity; below that the deliberate 1-decimal
     pt form stands (the same boundary fmt itself draws — its
     plain range is notation-independent too). */
  function fmtPt(v){
    if(isFinite(v) && Math.abs(v) >= 10000) return fmt(v);
    var r = Math.round(v * 10) / 10;
    return (r % 1 === 0) ? String(Math.round(r)) : r.toFixed(1);
  }
  /* Display form for a harvest passive's factor. Plain fmt()
     floors anything under 10000 to an integer, which made every
     young passive read as "×1" no matter how much pt had been
     banked. Show decimals instead: three places while the
     factor is under 1.1 (where the differences worth reading
     live), two places at or above it; truly large factors fall
     back to the card-4 multiplier form so the string stays
     short. Display only — the factor itself is passiveMult(),
     unchanged. */
  function fmtPassiveMult(id){
    var m = passiveMult(id);
    if(isFinite(m) && m < 1000) return m < 1.1 ? m.toFixed(3) : m.toFixed(2);
    /* passiveLog is the soft-capped effective log (beta.54),
       so the fallback displays the factor actually in force.
       alpha.101: the fallback is a multiplier, so it takes the
       multiplier form (fmtMultCoreBN). alpha.229: that form
       itself follows the notation setting, like every other
       multiplier in the game. */
    return fmtMultCoreBN(bnFromLog10(passiveLog(id)));
  }
  function seedCompositionKey(now){
    /* v3.6.2: one pass over the plants and groves counts every
       type at once (the old form re-walked both lists once per
       type — eight walks for the same eight numbers, on every
       production fingerprint). The per-type counts are exactly
       seedCountOf's: base plants in their production span plus
       living groves, specialized plants excluded. */
    var counts = { all:0, tsuru:0, spirit:0, flower:0, bee:0, soil:0, bird:0, tsuta:0 };
    if(state.fruit && state.fruit.plants) state.fruit.plants.forEach(function(p){ if(p && !p.sp && p.m <= now && p.u > now && counts[p.t] !== undefined) counts[p.t]++; });
    if(state.bird && state.bird.groves) state.bird.groves.forEach(function(g){ if(g.u > now && counts[g.t] !== undefined) counts[g.t]++; });
    return SEED_TYPE_IDS.map(function(id){ return counts[id]; }).join(',');
  }
  /* ---- which types can drop -------------------------------------
     全増加 is always half of every draw. The other half splits
     EVENLY among the element types unlocked at that moment: the
     five base elements from the garden's opening, 鳥 joining when
     the birds unlock (e150 band), 蔦 when the vines unlock (e200
     band). A locked element's seed never appears. */
  function seedPoolTypes(){
    var pool = ['tsuru','spirit','flower','bee','soil'];
    if(typeof birdUnlocked === 'function' && birdUnlocked()) pool.push('bird');
    if(typeof vineUnlocked === 'function' && vineUnlocked()) pool.push('tsuta');
    /* alpha.201: 'dig' is NEVER in this pool — あけ's ruling
       (2026-12-11): the dig basic seed enters circulation only
       from dig finds, so no harvest draw (this pool feeds both
       the per-seed draw and the bulk grant) may ever roll it.
       The find side has its own draw that does name dig
       (digFindSeedType in 29-dig.js). */
    return pool;
  }
  function rollSeedType(){
    if(Math.random() < 0.5) return 'all';
    var pool = seedPoolTypes();
    return pool[Math.floor(Math.random() * pool.length)];
  }
  /* alpha.145 (Ake's ruling, 2026-12-06): how a harvest's
     seeds are granted. Below SEED_BULK_THRESHOLD the draw
     stays what it has always been — every seed rolled on its
     own — because at small counts the draw's unevenness IS
     the texture of the harvest. At or above the threshold
     the grant is computed in bulk instead: each type's
     expected count under the draw (half 全増加， the rest
     split evenly across the unlocked pool) is granted
     arithmetically, and the fractional remainders are
     distributed by a weighted stochastic rounding, so a
     faint unevenness survives without a per-seed loop. The
     TOTAL granted is always exactly the rolled gain. The
     2026-12-06 production investigation measured the old
     per-seed loop at 3,443 ms on a 28.7M-seed harvest; the
     bulk path's cost is bounded by the number of types. */
  var SEED_BULK_THRESHOLD = 1000;
  function grantSeedDraw(gain){
    var got = {};
    if(!(gain >= SEED_BULK_THRESHOLD)){
      for(var i = 0; i < gain; i++){
        var t = rollSeedType();
        addSeedStock(t, 1);
        got[t] = (got[t] || 0) + 1;
      }
      return got;
    }
    var total = Math.floor(gain);
    var pool = seedPoolTypes();
    var entries = [{ id:'all', p:0.5, n:0 }];
    pool.forEach(function(id){ entries.push({ id:id, p:0.5 / pool.length, n:0 }); });
    var rem = [];
    var baseSum = 0;
    entries.forEach(function(en){
      var e = total * en.p;
      var b = Math.floor(e);
      en.n = b;
      baseSum += b;
      if(e - b > 0) rem.push({ en:en, f:e - b });
    });
    var left = total - baseSum;
    while(left > 0 && rem.length){
      var tot = 0;
      rem.forEach(function(r){ tot += r.f; });
      var pick = Math.random() * tot;
      var idx = rem.length - 1;
      for(var j = 0; j < rem.length; j++){ pick -= rem[j].f; if(pick <= 0){ idx = j; break; } }
      rem[idx].en.n += 1;
      rem.splice(idx, 1);
      left--;
    }
    if(left > 0) entries[0].n += left; /* unreachable in exact arithmetic; keeps the total honest under float dust */
    entries.forEach(function(en){
      if(en.n > 0){ addSeedStock(en.id, en.n); got[en.id] = en.n; }
    });
    return got;
  }
  /* UI visibility mirrors the draw pool: a locked element's seed
     is not shown anywhere — no stock row, no plant button — the
     same treatment as locked achievement groups staying off their
     screen. 鳥の種 joins the list only when the birds unlock
     (e150 band), 蔦の種 only when the vines unlock (e200 band). */
  function seedTypeVisible(def){
    if(def.id === 'bird') return typeof birdUnlocked === 'function' && birdUnlocked();
    if(def.id === 'tsuta') return typeof vineUnlocked === 'function' && vineUnlocked();
    /* alpha.201: the dig seed shows only once excavation itself
       is open (mq8 / the roots flag) — before that the category
       does not exist for the player at all. */
    if(def.id === 'dig') return typeof digUnlocked === 'function' && digUnlocked();
    return true;
  }
  function activePlants(now){
    if(!state.fruit || !state.fruit.plants) return 0;
    return state.fruit.plants.filter(function(p){ return p && p.u > now; }).length;
  }
  /* alpha.218: plants live in STABLE PLOTS. state.fruit.plants[i]
     is the株 standing in plot i+1, or null while that plot stands
     empty — thinning a株 or an expiry without a successor frees
     ITS plot and no株 ever slides into a neighbour's number
     （ツグミ report, 2026-12-11: the packed queue slid the株
     after a thinned one into its plot, so the per-plot replant
     config of the freed plot — addressed by index — landed on
     the wrong株 and the wrong seed came back in its place; the
     same slide hid inside natural expiries without a replant).
     The array never carries trailing nulls: its length is the
     highest standing plot, so a length of 0 still means an empty
     garden everywhere that reads it that way, and a packed save
     from before this change IS a valid slot layout unchanged
     (its株 stand in plots 1..N, the rest empty) — the load-side
     sanitize keeps every entry at its own index, so the move
     needs no migration latch and re-sanitizing is idempotent. */
  function plantCount(){
    if(!state.fruit || !state.fruit.plants) return 0;
    var n = 0;
    for(var i = 0; i < state.fruit.plants.length; i++) if(state.fruit.plants[i]) n++;
    return n;
  }
  /* The first plot (lowest number) with no株 standing in it, or
     -1 when every plot is occupied. Planting always takes this
     plot, so a seed planted after a thinning lands in the plot
     the thinning freed. */
  function firstFreePlot(){
    if(!state.fruit || !state.fruit.plants) return -1;
    var slots = fruitSlots();
    for(var i = 0; i < slots; i++) if(!state.fruit.plants[i]) return i;
    return -1;
  }
  function trimPlantTail(){
    if(!state.fruit || !state.fruit.plants) return;
    var a = state.fruit.plants;
    while(a.length && !a[a.length - 1]) a.pop();
  }
  function plantBoostLog(){
    /* Only 全増加の種 feeds the all-production layer log now (the
       other types lift their own channels where those channels are
       computed). Distant groves of the 'all' kind count too — the
       seed-spread IS a harvest expansion (see the bird layer). */
    /* vine2 (beta.14): the seed-family repeatable quests'
       accumulation adds into this planted-stock (seed) layer
       aggregate — the same channel the seed stock itself feeds */
    return Math.log10(seedMult('all')) + vine2LayerLog('seed');
  }
  /* Fruit-garden plants plus the birds' distant groves. */
  function totalPlants(now){
    return activePlants(now) + activeGroves(now);
  }
  function fruitReady(){
    return state.fruit && state.fruit.nextAt > 0 && Date.now() >= state.fruit.nextAt;
  }
  /* Fruit varieties: pure decoration. Each ripening rolls one kind
     at random and its picture hangs on the main screen until it is
     harvested (see renderFruitOrb); the kind never changes the
     yield, the timer or the seeds — variety is looks only. The
     rolled kind is kept in state.fruit.kind so the same fruit is
     still hanging there after a reload; saves from before kinds
     existed simply have no kind and roll one on first sight. */
  var FRUIT_KINDS = [
    { id:'apple', name:'りんご', svg:'<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 20c-3-4-9-6-14-4C10 19 7 28 9 37c2 10 8 19 13 19 3 0 5-2 10-2s7 2 10 2c5 0 11-9 13-19 2-9-1-18-9-21-5-2-11 0-14 4z" fill="#e23b2e"/><path d="M32 20c0-5 2-9 6-11" stroke="#7a4a21" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M38 9c6-3 12-1 14 1-2 5-8 8-14 6z" fill="#3f9e4d"/><ellipse cx="21" cy="32" rx="5" ry="8" fill="#ffffff" opacity=".35"/></svg>' },
    { id:'pear', name:'洋なし', svg:'<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 18c3 0 5 2 6 6 1 3 1 5 3 8 3 5 6 8 6 13 0 8-7 13-15 13S17 53 17 45c0-5 3-8 6-13 2-3 2-5 3-8 1-4 3-6 6-6z" fill="#a9cf4d"/><path d="M32 18c0-4 1-7 4-10" stroke="#7a4a21" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M36 8c6-2 11 0 13 2-2 4-7 7-13 5z" fill="#3f9e4d"/><ellipse cx="25" cy="42" rx="4" ry="7" fill="#ffffff" opacity=".4"/></svg>' },
    { id:'peach', name:'桃', svg:'<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 14c11 0 21 9 21 21 0 13-10 21-21 21S11 48 11 35c0-12 10-21 21-21z" fill="#ffb59d"/><path d="M32 16c-3 8-3 30 1 40" stroke="#e2795b" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="42" cy="38" rx="7" ry="9" fill="#ff8f7a" opacity=".55"/><path d="M33 13c1-4 4-7 8-8 1 4-2 8-6 9z" fill="#3f9e4d"/><ellipse cx="21" cy="28" rx="4" ry="6" fill="#ffffff" opacity=".45"/></svg>' },
    { id:'grapes', name:'ぶどう', svg:'<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M34 12c0-3 2-6 5-7" stroke="#7a4a21" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M39 5c6-2 11 0 13 2-2 4-7 6-13 5z" fill="#3f9e4d"/><g fill="#7d4fc9"><circle cx="22" cy="24" r="7"/><circle cx="36" cy="22" r="7"/><circle cx="48" cy="26" r="6.5"/><circle cx="28" cy="35" r="7"/><circle cx="42" cy="35" r="7"/><circle cx="35" cy="46" r="7"/><circle cx="34" cy="56" r="6"/></g><g fill="#ffffff" opacity=".35"><circle cx="19" cy="21" r="2.2"/><circle cx="33" cy="19" r="2.2"/><circle cx="25" cy="32" r="2.2"/><circle cx="32" cy="43" r="2.2"/></g></svg>' },
    { id:'orange', name:'みかん', svg:'<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="36" r="21" fill="#f59b23"/><path d="M32 15c6-5 13-5 16-3-1 5-7 9-13 8z" fill="#3f9e4d"/><circle cx="32" cy="15" r="2.6" fill="#c77414"/><g fill="#e07f13"><circle cx="22" cy="30" r="1.6"/><circle cx="40" cy="42" r="1.6"/><circle cx="27" cy="46" r="1.6"/><circle cx="43" cy="28" r="1.6"/></g><ellipse cx="23" cy="28" rx="4.5" ry="6.5" fill="#ffffff" opacity=".3"/></svg>' },
    { id:'strawberry', name:'いちご', svg:'<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 58C20 48 12 38 12 28c0-8 6-13 13-13 3 0 5 1 7 3 2-2 4-3 7-3 7 0 13 5 13 13 0 10-8 20-20 30z" fill="#e83e4e"/><path d="M14 15c6 1 11 0 18-2 7 2 12 3 18 2-2 6-7 9-18 9S16 21 14 15z" fill="#3f9e4d"/><path d="M32 13c0-3 1-5 3-7" stroke="#3f9e4d" stroke-width="3" fill="none" stroke-linecap="round"/><g fill="#ffe3a3"><ellipse cx="24" cy="31" rx="1.5" ry="2.4"/><ellipse cx="40" cy="31" rx="1.5" ry="2.4"/><ellipse cx="32" cy="39" rx="1.5" ry="2.4"/><ellipse cx="25" cy="45" rx="1.5" ry="2.4"/><ellipse cx="39" cy="45" rx="1.5" ry="2.4"/><ellipse cx="32" cy="51" rx="1.4" ry="2.2"/></g></svg>' }
  ];
  var FRUIT_KIND_BY_ID = {};
  FRUIT_KINDS.forEach(function(k){ FRUIT_KIND_BY_ID[k.id] = k; });
  var lastFruitOrbKind = '__none__';
  function renderFruitOrb(){
    var orb = $('fruitOrb');
    if(!orb) return;
    if(!fruitUnlocked()){
      orb.style.display = 'none';
      lastFruitOrbKind = '__none__';
      return;
    }
    /* A ripe株 fruit takes the orb first: it is the株's own
       typed fruit, and tapping harvests THAT株 (earning its
       harvest passive). Only when no株 fruit waits does the
       orb show the garden's decorative seed fruit, as before. */
    var ri = firstRipePlantIdx(Date.now());
    if(ri >= 0){
      var rp = state.fruit.plants[ri];
      var rkey = 'plant:' + rp.t + (rp.sp ? ':sp' : '');
      if(lastFruitOrbKind !== rkey){
        lastFruitOrbKind = rkey;
        var rd = seedDef(rp.t);
        orb.innerHTML = (rp.sp ? spSvgOf(rd) : rd.svg) + '<span class="fruit-orb-name">' + rd.fruitName + '・収穫</span>';
        orb.setAttribute('aria-label', rd.fruitName + 'が実っている。タップで収穫する');
      }
      orb.style.display = '';
      return;
    }
    if(!fruitReady()){
      orb.style.display = 'none';
      lastFruitOrbKind = '__none__';
      return;
    }
    if(!state.fruit.kind || !FRUIT_KIND_BY_ID[state.fruit.kind]){
      state.fruit.kind = FRUIT_KINDS[Math.floor(Math.random() * FRUIT_KINDS.length)].id;
    }
    if(lastFruitOrbKind !== state.fruit.kind){
      lastFruitOrbKind = state.fruit.kind;
      var k = FRUIT_KIND_BY_ID[state.fruit.kind];
      orb.innerHTML = k.svg + '<span class="fruit-orb-name">' + k.name + '・収穫</span>';
      orb.setAttribute('aria-label', k.name + 'が実っている。タップで収穫する');
    }
    orb.style.display = '';
  }
  /* Harvest yield: the plant-count term is GONE. The base is
     1 + soil bonus + pollination bonus, and 実りを育む土
     MULTIPLIES that sum by 1.3 instead of adding a flat seed;
     the product is floored and at least 1 seed is guaranteed.
     （結実の恵み's multiplier is not stacked here — it is the
     single ×2 frame applied to the finished count, see
     seedGainBoosted.) Pollination stock is spent on the
     PRE-multiplier bonus count only. Plants feed the garden
     through a separate channel now: a株 whose life ends
     returns seeds of its own type (see expireGardenPlants). */
  var POLL_FLOWERS_PER_SEED = 400;  /* pollination bonus: +1 seed per 400 flowers */
  var POLL_SEED_BONUS_CAP = 2;
  function pollSeedBonus(){
    if(!beeUnlocked()) return 0;
    /* alpha.79: the pollinated stock is a BN — the bonus is the
       same capped floor, read through bnCmp thresholds
       (POLL_FLOWERS_PER_SEED per seed, capped at
       POLL_SEED_BONUS_CAP) instead of a double division. */
    if(bnCmp(state.bee.pollinated || BN_ZERO, bnFromNumber(POLL_FLOWERS_PER_SEED * POLL_SEED_BONUS_CAP)) >= 0) return POLL_SEED_BONUS_CAP;
    if(bnCmp(state.bee.pollinated || BN_ZERO, bnFromNumber(POLL_FLOWERS_PER_SEED)) >= 0) return 1;
    return 0;
  }
  function seedYieldMult(){
    var m = 1;
    /* 結実の恵み used to multiply here too (×1.3, harvest
       only); since v3.6.3 its multiplier lives solely in the
       single frame below (seedGainBoosted) — see there. */
    if(state.tree.so_fruit) m *= 1.3;
    return m;
  }
  /* 結実の恵み's seed multiplier, consolidated (v3.6.3): the
     node used to carry TWO stacked frames — a harvest-only
     ×1.3 inside seedYieldMult above and, since v3.6.0, this
     frame's ×1.5 on harvest and return gains alike (a product
     of ≈1.95 on harvests). They are now ONE frame: while the
     node is owned, every seed gained by HARVEST or RETURN is
     multiplied by 2, floored, applied once to each path's
     finished base count — the garden fruit's harvest, a株's
     end-of-life return (1-3) and the birds' distant-grove
     return. Deliberately NOT applied to the birds' breeding
     output (a production job, not a harvest/return) nor to
     any consumption (crafting material, direct improvement).
     Without the node this is the identity, so unowned
     behaviour is exactly as before. */
  var SEED_GAIN_BOOST = 2;
  function seedGainBoosted(n){
    /* vine2 (beta.16): the seed family's thin-and-wide gain
       channel multiplies inside this same single frame, beside
       結実の恵み's x2 — still floored, still harvest / return
       gains only, still never on breeding output or consumption.
       With neither factor live this stays the identity. */
    var m = (state.tree && state.tree.fr_yield1) ? SEED_GAIN_BOOST : 1;
    m *= vine2ChanMult('seed', 'gain');
    if(m === 1) return n;
    return Math.floor(n * m);
  }
  function seedYieldBase(fb){ return 1 + soilSeedBonus() + fb; }
  function seedYield(){
    return seedGainBoosted(Math.max(1, Math.floor(seedYieldBase(pollSeedBonus()) * seedYieldMult())));
  }
  /* The garden fruit's dew: a normal harvest must never feel
     seeds-only, so the fruit also carries dew — 60 seconds'
     worth of the CURRENT per-second production, valued at the
     harvest moment like every other banked gain (never
     re-valued later). With no auto production at all, it
     falls back to 5 taps' worth of the current tap gain, so
     the fruit still pays something tangible. The dew itself
     is deterministic (no roll); the harvest's randomness is
     the seeds' typed draw and the gentle random passive grant
     beside it (see rollGardenFruitPassive) — and nothing
     specialized ever comes out of this harvest. */
  function fruitHarvestDew(){
    var ps = perSecond();
    if(bnCmp(ps, BN_ZERO) > 0) return bnMulNum(ps, 60);
    return bnMulNum(clickGain(), 5);
  }
  function harvestFruit(){
    if(!fruitReady()) return;
    var now = Date.now();
    /* 受粉→実り: pollinated flowers feed the harvest — every 400
       pollinated flowers become one extra seed, up to +2. The
       stock spent is the pre-multiplier bonus count. */
    var fb = pollSeedBonus();
    if(fb > 0) state.bee.pollinated = bnSub(state.bee.pollinated, bnFromNumber(fb * POLL_FLOWERS_PER_SEED));
    var mult = seedYieldMult();
    var gain = seedGainBoosted(Math.max(1, Math.floor(seedYieldBase(fb) * mult)));
    /* Every seed's TYPE follows the draw: half 全増加， the rest
       split evenly among the currently unlocked element types.
       The ripe fruit's decorative look never hints at the draw —
       the 5-minute fruit and the seeds inside it are unrelated.
       alpha.145: the grant itself goes through grantSeedDraw —
       rolled seed by seed below 1,000, allocated in bulk at or
       above it (see there). */
    var got = grantSeedDraw(gain);
    var gotTxt = SEED_TYPES.filter(function(d){ return got[d.id]; }).map(function(d){ return d.name + ' ×' + got[d.id]; }).join('・');
    var dewGain = fruitHarvestDew();
    gainDew(dewGain);
    /* Extra supply: this randomly ripened fruit also carries a
       little harvest passive for a randomly drawn type (gentle
       x0.8-x1.2 around the unit price — see rollGardenFruitPassive).
       Normal passive only; specialized never appears here. */
    var rp = rollGardenFruitPassive();
    if(!state.passive || typeof state.passive !== 'object') state.passive = emptySeedStock();
    state.passive[rp.id] = passivePt(rp.id) + rp.gain;
    var rpDef = seedDef(rp.id);
    lastGardenSig = null;
    /* the next cycle's timer starts here, so it takes the
       bees' duration discount in force now (beeTimerDivisor) */
    state.fruit.nextAt = now + beeTimerDurationMs(fruitCycleMs());
    state.fruit.kind = null; /* the next ripening rolls a fresh kind */
    state.stats.fruits = (state.stats.fruits || 0) + 1;
    say('果実を収穫したわ。種が ' + gain + ' 個取れたの（' + gotTxt + '）。それに、実りのしずくも ' + fmt(dewGain) + ' 滴こぼれたわ。添え物の実りとして、' + rpDef.short + 'の収穫パッシブも +' + fmtPt(rp.gain) + 'pt 入ったわ（累計 ' + fmtPt(passivePt(rp.id)) + 'pt）。' + (fb > 0 ? '受粉した花の力が、実りを後押ししたわ。' : '') + 'ストックから種類を選んで、空いた区画に植えてちょうだい。');
    toast('果実を収穫 <b>種 +' + gain + '</b>（' + gotTxt + '）・<b>しずく +' + fmt(dewGain) + '</b>・<b>' + rpDef.short + 'パッシブ +' + fmtPt(rp.gain) + 'pt</b>', 'ntFruitHarvest');
    chime();
    /* the seeds just paid out may cover configured empty plots:
       plant them at once (silent — the panel note carries it) */
    autoPlantConfigured(now);
    renderFruit();
    refresh();
    saveGame(true);
  }
  /* ---- 株の実り終え: a finished株 gives its seeds back --------
     When a garden株 reaches the end of its life (its maturation
     timer runs out), it returns 1-3 seeds of its OWN type to the
     stock — a supply channel separate from the harvest. Thinning
     （間引き） returns nothing, and the birds' distant groves
     keep their own fixed return of 2 per grove. Expiry is
     settled centrally here so the online tick, planting,
     thinning and the load path (which covers株 that finished
     while the player was away) all share one rule. */
  var lastPlantReturnNote = '';
  var bootPlantReturn = null;
  var bootPassiveTickGain = null;
  var bootSpPassiveTickGain = null;
  /* Auto-replant （植え継ぎの掌握， the second tree's early node,
     beta.32): the player configures EACH plot in advance —
     state.replantCfg holds, per plot, a seed type (normal or
     specialized) and an on/off check, on the permanent side of
     the save where the ascension reset never reaches. It fires
     at two moments: when a garden株's life ends and frees its
     plot, that plot's designated seed is planted in its place
     (see expireGardenPlants below); and when the garden opens
     after an ascension, every still-empty configured plot is
     planted at once (see autoPlantConfigured) — a plot whose株
     survived the turn of the wheel is never planted into.
     Stock permitting only, both times. An expiry-replanted株's
     clock starts at the moment the old株 ended, so a long
     absence settles whole generations honestly (bounded: at
     most REPLANT_MAX_CHAIN generations per settle). */
  var REPLANT_MAX_CHAIN = 24;
  function replantCfgAt(i){
    if(!state.replantCfg || !Array.isArray(state.replantCfg)) return null;
    var e = state.replantCfg[i];
    return (e && typeof e === 'object') ? e : null;
  }
  function replantCfgHasOn(cfg){
    if(!Array.isArray(cfg)) return false;
    for(var i = 0; i < cfg.length; i++){
      var e = cfg[i];
      if(e && typeof e === 'object' && e.on && seedTypeKnown(e.t)) return true;
    }
    return false;
  }
  function replantAnyOn(){ return replantCfgHasOn(state.replantCfg); }
  function replantActive(){
    return !!(state.primal && state.primal.m_replant && replantAnyOn());
  }
  function makePlant(typeId, startAt){
    /* the bees' time-reduction discount is fixed at this
       timer's start: the maturation span and the first
       ripening span are divided by beeTimerDivisor() as of
       planting. The production span itself is NOT discounted
       — it is the株's lifespan, not a waiting timer. */
    var m = startAt + beeTimerDurationMs(maturationMs());
    /* tp: hourly time-supply ticks already paid — a fresh株
       (hand-planted or auto-replanted) always starts at 0 and
       never inherits the previous generation's count */
    return { t: typeId, m: m, u: m + productionDurationMs(), r: m + beeTimerDurationMs(fruitCycleMs()), f: 0, tp: 0 };
  }
  /* ---- 時間経過のパッシブ回収: hourly supply from producing株 --
     A株 in its production phase earns, once per hour of
     production, exactly one FIXED unit of passive pt for its
     type: PASSIVE_BASE_PT x the orchard multiplier at the
     moment of payment. No roll ever applies here — the time
     supply always pays this fixed base unit, exactly like the
     株 hand harvest; only the garden fruit's extra supply
     wavers, and only gently.
     Points banked earlier are never re-valued. It stacks ON TOP
     of hand harvesting — the fruit, its ripening and its hand
     harvest are all untouched. Tick k of a株 falls at
     m + k x 1 hour (k = 1, 2, ...); a tick is payable while
     m + k x 3600s <= min(now, u), so a tick landing exactly on
     the production end u IS paid (the株 produced that full
     hour). Maturation time never counts: before m no tick can
     be due. p.tp counts the ticks already paid, and only the
     difference (due - paid) is ever paid out, so the online
     loop, the boot settle and the offline settle may run in any
     order, any number of times, without double paying. If u is
     pulled earlier after some ticks were paid (maturation taps
     shift m/u/r together), due simply stops exceeding tp —
     nothing is ever clawed back. Online payment is silent: no
     toast, no line — only the garden panel's passive numbers
     move. While the offline process is OFF, the boot freezes
     every anchor (freezeOffline), so the ticks slide later
     together with m/u and nothing is supplied for the frozen
     span. */
  var PASSIVE_TICK_MS = 3600 * 1000;
  function passiveTicksDue(p, at){
    if(!p || p.m == null || !(p.m > 0)) return 0;
    var cap = Math.min(at, p.u);
    if(cap < p.m + PASSIVE_TICK_MS) return 0;
    return Math.floor((cap - p.m) / PASSIVE_TICK_MS);
  }
  /* By-type pt paid by settlePassiveTicks since the last drain.
     The boot path drains it into the offline report; the live
     loop drains and discards it (online supply is silent). The
     specialized pool keeps its own accumulator beside it. */
  var passiveTickAcc = null;
  var spPassiveTickAcc = null;
  function drainPassiveTickGain(){
    var g = passiveTickAcc;
    passiveTickAcc = null;
    return g;
  }
  function drainSpPassiveTickGain(){
    var g = spPassiveTickAcc;
    spPassiveTickAcc = null;
    return g;
  }
  function passiveTickTotal(g){
    if(!g) return 0;
    var s = 0;
    for(var k in g){ var v = Number(g[k]); if(isFinite(v) && v > 0) s += v; }
    return s;
  }
  function settlePassiveTicks(now){
    if(!state.fruit || !state.fruit.plants || !state.fruit.plants.length) return;
    var G = orchardG();
    state.fruit.plants.forEach(function(p){
      if(!p) return; /* alpha.218: an empty plot pays nothing */
      if(p.tp == null || !isFinite(Number(p.tp)) || Number(p.tp) < 0){
        /* a株 without a usable counter (a save from before the
           supply existed, reached without sanitize): start from
           the ticks already due — the past is never paid */
        p.tp = passiveTicksDue(p, now);
        return;
      }
      var due = passiveTicksDue(p, now);
      var paid = Math.floor(Number(p.tp)) || 0;
      if(due <= paid) return;
      p.tp = due;
      /* the unit price is shared: 基礎5pt × G × the variety
         sub-connection (1 + 0.25 × ln(1＋BL of that type)). A
         specialized株 pays the same unit price into its type's
         SPECIALIZED pool instead of the base pool. */
      var pt = (due - paid) * PASSIVE_BASE_PT * G * passiveSubMult(p.t) * vine2ChanMult('seed', 'passive');
      if(!(pt > 0)) return;
      if(p.sp){
        /* alpha.148: the tick pays into the株's KIND pool
           ('all'株 keep the legacy Δe pool). The report tally
           beside it stays keyed by type — it is a by-type
           account of what the span supplied. */
        var kk = spKindKeyOf(p.t, p.spk);
        if(kk) addSpKindPt(kk, pt); else addSpPassive(p.t, pt);
        if(!spPassiveTickAcc) spPassiveTickAcc = {};
        spPassiveTickAcc[p.t] = (spPassiveTickAcc[p.t] || 0) + pt;
        return;
      }
      if(!state.passive || typeof state.passive !== 'object') state.passive = emptySeedStock();
      state.passive[p.t] = passivePt(p.t) + pt;
      if(!passiveTickAcc) passiveTickAcc = {};
      passiveTickAcc[p.t] = (passiveTickAcc[p.t] || 0) + pt;
    });
  }
  function expireGardenPlants(now){
    if(!state.fruit || !state.fruit.plants || !state.fruit.plants.length) return null;
    var total = null;
    for(var chain = 0; chain <= REPLANT_MAX_CHAIN; chain++){
      /* time-based passive supply settles BEFORE any株 of this
         generation is removed: every株 is first paid all its
         unpaid hourly ticks (capped at its own production end
         u), and only then do expiry, seed return and replanting
         proceed. A replanted株 starts at tp = 0 (see makePlant)
         and is settled on its own m/u by the next pass of this
         loop, exactly like the株 it replaced. */
      settlePassiveTicks(now);
      /* alpha.218: the split is per PLOT. A finished株 leaves its
         own plot empty (null) and every survivor keeps its plot
         number — the per-plot replant config is addressed by that
         number, so no株 may ever slide across configs. (Before
         this change the survivors were compacted into a packed
         array and the replants merged back in pre-split order —
         the 2026-12-02 fix — which kept an EXPIRY's own replant
         on its config but still slid every later株 one plot down
         whenever a株 left without a successor, and manual
         thinning slid them too: the株 that slid into a freed
         plot was then succeeded by that plot's configured seed
         instead of its own. ツグミ report, 2026-12-11.) */
      var done = [];
      state.fruit.plants.forEach(function(p, idx){ if(p && p.u <= now) done.push({ p: p, idx: idx }); });
      if(!done.length) break;
      done.forEach(function(d){ state.fruit.plants[d.idx] = null; });
      var byType = {}, seeds = 0, spReturned = 0;
      done.forEach(function(d){
        var p = d.p;
        if(p.sp){
          /* a specialized株 returns its own specialized seed —
             never base-type seeds. alpha.148: the seed is the
            株's KIND's seed ('all'株 return to the legacy
             stock, as before) */
          var rk = spKindKeyOf(p.t, p.spk);
          if(rk) addSpKindStock(rk, 1); else addSpStock(p.t, 1);
          spReturned++;
          return;
        }
        var n = seedGainBoosted(1 + Math.floor(Math.random() * 3));
        addSeedStock(p.t, n);
        byType[p.t] = (byType[p.t] || 0) + n;
        seeds += n;
      });
      if(!total) total = { plants: 0, seeds: 0, byType: {}, replanted: 0, replantedBy: {}, spReturned: 0 };
      total.plants += done.length;
      total.seeds += seeds;
      total.spReturned += spReturned;
      SEED_TYPE_IDS.forEach(function(id){ if(byType[id]) total.byType[id] = (total.byType[id] || 0) + byType[id]; });
      /* auto-replant: each freed plot is replanted with ITS OWN
         configured seed (replantCfgAt of the plot's pre-split
         index), stock permitting — a specialized setting draws
         on the specialized stock, a normal one on the normal
         stock; a plot whose config is off, unset or out of
         stock simply stays empty. A replanted株 whose own life
         already ended inside this same absence is expired by
         the next loop pass, exactly like the株 it replaced. */
      if(replantActive()){
        var planted = 0;
        done.forEach(function(d){
          var cfg = replantCfgAt(d.idx);
          if(!cfg || !cfg.on || !seedTypeKnown(cfg.t)) return;
          if(plantCount() >= fruitSlots()) return;
          var ck = cfg.sp ? spKindKeyOf(cfg.t, cfg.spk) : null;
          if(cfg.sp){ if(ck ? spKindStockCount(ck) <= 0 : spStockCount(cfg.t) <= 0) return; }
          else if(seedStockCount(cfg.t) <= 0) return;
          if(cfg.sp){ if(ck) addSpKindStock(ck, -1); else addSpStock(cfg.t, -1); }
          else addSeedStock(cfg.t, -1);
          var pl = makePlant(cfg.t, d.p.u);
          if(cfg.sp){ pl.sp = 1; if(ck) pl.spk = ck; }
          /* the successor goes back INTO the plot that freed it —
             with stable plots that is simply its own index, and
             no merge is needed to keep the lineage on its config */
          state.fruit.plants[d.idx] = pl;
          var key = cfg.t + (cfg.sp ? ':s' : '');
          total.replantedBy[key] = (total.replantedBy[key] || 0) + 1;
          planted++;
        });
        total.replanted += planted;
        if(!planted) break;
      }else break;
    }
    trimPlantTail();
    /* record the emptying honestly: a garden whose last株 ended
       (or was replanted past) is a legitimate state, so the
       fruit backup follows it; a garden that still grows clears
       any older record */
    if(total){
      if(plantCount()) state.fruit.clearedAt = 0;
      else state.fruit.clearedAt = now;
    }
    return total;
  }
  function plantReturnText(r){
    var parts = SEED_TYPES.filter(function(d){ return r.byType[d.id]; }).map(function(d){ return d.name + ' ×' + r.byType[d.id]; }).join('・');
    var txt = '実りを終えた株 ' + r.plants + ' 株から種が戻ってきたわ' + (parts ? '（' + parts + '）' : '');
    if(r.spReturned) txt += '・特化型の種が ' + r.spReturned + ' 個戻ってきたわ';
    return txt + (r.replanted ? '・空いた区画に ' + plantedByText(r.replantedBy) + '、自動で植え直したわ' : '');
  }
  function settleExpiredPlants(now, loud){
    var r = expireGardenPlants(now);
    if(!r) return null;
    lastPlantReturnNote = plantReturnText(r);
    lastGardenSig = null; /* the garden panel picks the note up at once */
    if(loud) toast('株が実りを終えた <b>種 +' + r.seeds + '</b> 戻ってきたわ', 'ntHarvest');
    return r;
  }
