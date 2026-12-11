"use strict";
  /* ================= fruit & seeds ================================
     A quiet, resident boost layer with a management element.
     - ONE global harvest timer: when it completes, a fruit
       ripens. The seed yield is 1 + soil bonus + pollination
       bonus, multiplied by the fruitfulness nodes (x1.3 each) —
       the number of growing plants no longer feeds it. Plants
       supply seeds through a separate channel instead: a株
       whose life ends returns 1-3 seeds of its own type.
     - Harvested seeds go to a PER-TYPE stock. Seeds are
       equipment-like: the player picks WHICH type to plant into a
       free plot （区画）; plots start at 3 and grow to a max of 8
       (+1 each from the 到達 achievements at e125/e175/e225 and
       +1 each from the tree's 区画の拡張Ⅰ・Ⅱ — see fruitSlots).
       A planted株 can also be pulled up at will
       （間引き — the seed is not returned) on top of the ascension
       reset.
     - EIGHT seed types: 全増加 (all production) plus seven
       element seeds. Seeds stack ADDITIVELY within an element
       (factor = 1 + bonus x count, never compounding per plant);
       different elements still multiply into total production
       through their own channels.
     - TWO-PHASE株 lifecycle: a planted株 first MATURES (no
       production at all), then enters its PRODUCTION phase —
       the株's boost applies only there — and ripens a fruit of
       its own type every 15 minutes. The production phase lasts
       1 hour (久遠の株 doubles it); maturation time is NOT part
       of that span. Maturation length follows the soil depth at
       planting time: minutes = 30 x 1.5^((2 - log10(soil
       steps)) x 3.5), anchored at 30 minutes for 100 steps,
       with no floor (alpha.144 re-based the input onto
       log10(depth) for the new depth scale — see
       maturationMs).
       A株 holds at most ONE ripe fruit: while one waits, the
       ripening timer keeps being consumed (neglect is loss),
       but the株's boost stays in force. Harvesting a株 fruit
       by hand earns HARVEST PASSIVE points for that fruit's
       type: exactly base 5pt x the orchard multiplier G at that
       moment (fixed for base and specialized株 alike, and for
       the hourly time supply) — added to a per-type LIFETIME
       total (never reset by natural rotation, never re-valued
       when G later grows). The randomly ripened garden fruit
       is a separate, extra supply: its harvest also grants a
       little passive for a randomly drawn type, wavering only
       gently (x0.8-x1.2) around the same base.
       Each type's passive multiplies its whole category by
       10^(k x pt) with a per-type k as a separate frame (土 uses
       its compressed extra-steps form instead) — see passiveMult and its
       application sites across the production code.
     - Timers: taps shorten the global harvest timer, every
       maturing株's maturation timer AND every producing株's
       ripening timer by the same rule (a player's tap =
       1 second off the remainder, uncapped). The bees help
       differently: each timer's DURATION is discounted at
       its start by the swarm (duration = base / (1 + 2N/(N+K)),
       K = 2,000 仮置き, divisor capped at 3 — see
       beeTimerDivisor), and a running timer keeps the length
       fixed at its start, so a tap's absolute second weighs
       more against the pre-shrunk remainder. Only a
       producing株's production END never moves with taps.
     - The garden fruit's harvest （園の果実， harvestFruit) pays
       dew as well as seeds: 60 seconds' worth of the current
       per-second production at the harvest moment (falling
       back to 5 taps' worth when there is no auto production),
       so a normal harvest is never seeds-only. It also grants
       the gentle random passive described above — an extra
       supply slot, not a jackpot. */
  /* The garden opens two ways: the e100-band one-time blessing
     果実園の恵み opens it for the current run only; the ascension
     tree's fruit branch （果実園） makes it permanent and carries
     its upgrades (plots, per-plant boost, cycle, maturation, yield).
     Seeds — stock and plantings alike — are per-run equipment and
     reset at every first-layer ascension; the branch stays. */
  function fruitUnlocked(){ return !!(state.tree.fr_garden || (state.once && state.once.fruitgarden)); }
  /* The garden's one-time unlock line, latched exactly like the
     other layers' check*Active (bee / soil / bird / vine): the
     first refresh that finds the garden unlocked sets
     state.fruit.started — a field the save carries, so reloads
     and revisits never replay it — and says the line once, as a
     priority line so tap spam cannot wash it away. Ascension
     unlatches it again with the rest of the garden's per-run
     state (see doAscend), matching how the bee / bird / vine
     latches reset each run. */
  function checkFruitActive(){
    if(!state.fruit) return;
    if(fruitUnlocked() && !state.fruit.started){
      state.fruit.started = true;
      notifyNew('fruit', '果実園');
      sayPriority('果実園が開けたわ、{PlayerName}。実った果実から種を収穫して、また植える——森に循環が生まれたの。収穫の手間が、実りの近道になるわ。');
    }
  }
  function fruitCycleMs(){ return Math.round(15 * 60 * 1000 * (state.tree.fr_cycle1 ? 0.7 : 1) * (state.tree.g_pre2 ? 0.85 : 1)); }
  /* Production-phase length: the株's lifespan proper. Base 1
     hour, doubled by 久遠の株， stretched +25% by 果樹園の畝.
     Maturation time is NOT included in this span. */
  function productionDurationMs(){ return 3600 * 1000 * (state.tree.fr_long1 ? 2 : 1) * (state.tree.g_pre1 ? 1.25 : 1); }
  /* Maturation length, from the soil depth at planting time.
     alpha.144 re-based the input onto log10(depth) for the
     new depth scale (the candidate formula of the 2026-12-06
     decisions). alpha.193 flattens the exponent 3.5 -> 0.75
     （あけ決定 2026-12-10): the old curve's bite arrived far
     earlier than intended — at orchard-phase depths the
     effective time had already collapsed to tens of seconds.
     minutes = 30 x 1.5^((2 - log10(steps)) x 0.75)
     — raw 30 min at 100 steps, ~22 min at 1,000, ~16 min at
     10,000, ~12 min at 100,000, ~10 min at 460,000; with the
     bee timer divisor (max /3) that reads as ~10 min just
     after unlock, ~5 min around 20,000 steps, ~3.3 min at
     460,000. Still NO floor, by decision. The working curve is
     deliberately kept in this one place so it can be retuned
     later. The depth here is the grown depth itself
     (alpha.132: the effective-level frame is retired). The
     passive's TIME side still divides this length by its
     factor 10^(0.0001 x pt) as a separate frame — the two are
     not the same effect applied twice. (alpha.148: the soil
     specialized passive's old maturation divisor was retired
     in the 32-kind redesign — see the note in the body.) */
  function maturationMs(){
    var steps = (typeof soilLevel === 'function') ? soilLevel() : 0;
    var base = 30 * Math.pow(1.5, (2 - Math.log10(Math.max(steps, 1))) * 0.75) * 60 * 1000;
    var tMult = (typeof soilPassiveTimeMult === 'function') ? soilPassiveTimeMult() : 1;
    /* vine2 (beta.16): the soil family's thin-and-wide time
       channel divides this length too — the same factor that
       speeds soil growth in soilSync */
    if(typeof vine2ChanMult === 'function') tMult *= vine2ChanMult('soil', 'time');
    /* alpha.148: the old 土 specialized passive's maturation
       divisor is RETIRED with the per-type model — maturation
       time survives only as the soil layer's depth reader
       (the brief's ruling), and the soil kinds' four seats are
       growth / decomposition / litter / correction-growth. */
    return Math.round(base / (tMult > 0 ? tMult : 1));
  }
  /* Tap pull on maturation — the SAME rule as the global harvest
     timer above, applied to every株 still maturing: a player's
     tap pulls maturation 1 second earlier. The bees do NOT
     pull here — their help was already baked into the span at
     planting, as the duration discount of beeTimerDurationMs.
     The株's whole schedule slides with m — u and r shift
     by the same amount, so the production length and the
     ripening cadence (r = m + cycle) stay exactly as planted;
     only the wait shrinks. Clamped per株 at now, so a株 lands
     exactly on mature, never in the past. A株 already in
     production is NOT touched here — its ripening timer is
     pulled by shortenRipening below instead. */
  function shortenMaturation(ms, now){
    if(!(ms > 0) || !state.fruit || !state.fruit.plants) return;
    state.fruit.plants.forEach(function(p){
      if(!p || p.m == null || p.m <= now) return;
      var d = Math.min(ms, p.m - now);
      p.m -= d; p.u -= d; p.r -= d;
    });
  }
  /* Tap pull on ripening （実り） — the SAME rule as the global
     harvest timer and the maturation pull (a player's tap =
     1 second off the remainder, uncapped; the bees never pull
     here — each cycle's span was discounted at its start by
     beeTimerDurationMs), now applied to
     every株 already in its PRODUCTION phase: only the next
     ripening moment r moves earlier; the production end u
     never moves, so the株's lifespan is untouched. Clamped
     at now, so a hard-tapped株 ripens on the next settle at
     the latest. A株 already holding a ripe fruit is skipped:
     its next cycle is not consumed early — the player
     harvests the waiting fruit first. Maturing株 are handled
     by shortenMaturation above (their r slides with m/u). */
  /* alpha.160: 実りを急ぐ露 (the reworked vine event) speeds
     the orchard while it lives. Orchard timers are baked
     timestamps (m / u / r per株, plus the garden's nextAt), so
     a rate cannot be re-read the way the birds' durations
     are — instead the boost PULLS every running timer
     earlier by (mult - 1) x the elapsed tick, through the
     very same pull the player's taps use: over the boost's
     life the timers advance at exactly the boosted speed,
     and nothing is re-priced when it ends. Called from the
     main loop beside vine2Tick. */
  function evtOrchardTick(dt){
    if(!state.fruit || !(dt > 0)) return;
    var m = (typeof evtSpeedMult === 'function') ? evtSpeedMult('orchard') : 1;
    if(!(m > 1)) return;
    var now = Date.now();
    var pull = dt * 1000 * (m - 1);
    if(state.fruit.nextAt > now) state.fruit.nextAt = Math.max(now, state.fruit.nextAt - pull);
    shortenMaturation(pull, now);
    shortenRipening(pull, now);
  }
  function shortenRipening(ms, now){
    if(!(ms > 0) || !state.fruit || !state.fruit.plants) return;
    state.fruit.plants.forEach(function(p){
      if(!p || p.m == null || p.m > now || p.u <= now) return;
      if(p.f) return;
      if(p.r == null || p.r <= now) return;
      p.r = Math.max(now, p.r - ms);
    });
  }

  function plantMult(){ return (state.tree.fr_boost2 ? 1.5 : (state.tree.fr_boost1 ? 1.35 : 1.2)) + (state.tree.so_fruit ? 0.1 : 0); }
  /* Plot count — max 8, complete well before the ceiling (e308):
     base 3 when the garden opens, +1 each from the 到達
     achievements at e125 / e175 / e225 (granted as achievement
     rewards, re-granted retroactively from the max run record
     (stats.maxRunDew, via its derived log) on load),
     +1 each from the tree's 区画の拡張Ⅰ・Ⅱ. MIGRATION FLOOR:
     fruit.plots records the count the OLD formula had granted
     when the save was first loaded under this schedule (see
     migratePlotFloor); the count never drops below it, so an
     existing garden can never lose a plot in the move. */
  function fruitSlots(){
    var n = 3;
    if(state.ach && state.ach.reach_t125) n += 1;
    if(state.ach && state.ach.reach_t175) n += 1;
    if(state.ach && state.ach.reach_t225) n += 1;
    if(state.tree.fr_plot1) n += 1;
    if(state.tree.fr_plot2) n += 1;
    var floor = state.fruit ? Math.floor(Number(state.fruit.plots) || 0) : 0;
    if(floor > n) n = floor;
    return Math.min(8, n);
  }
  /* ---- the eight seed types ------------------------------------
     bonus = the per-plant ADDITIVE bonus: an element's factor is
     1 + bonus x (plants of that type), so the first plant of a
     type multiplies its element by (1 + bonus) — the table's
     初期倍率. 'all' is the exception in FORM: its per-plant
     bonus is plantMult() - 1 (plus the variety add), so the
     tree's 株ブースト nodes raise it directly. Since alpha.190
     the other types receive the same 株ブースト as a multiplier
     on their bonus inside seedMult, so the nodes lift every
     kind — 'all' through its bonus term, the rest through the
     multiplier.
     Each type also owns the fruit that grows on a plot planted
     with it: a unique look per type, drawn with the same SVG
     fruit kit as the decorative kinds below. */
  var SEED_TYPES = [
    { id:'all', name:'全増加の種', fruitName:'全増加の実', short:'全増加', target:'全生産', bonus:0.2,
      desc:'全生産が 1株ごとに加算で増える（基本 +20%／株）',
      svg:'<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 20c-3-4-9-6-14-4C10 19 7 28 9 37c2 10 8 19 13 19 3 0 5-2 10-2s7 2 10 2c5 0 11-9 13-19 2-9-1-18-9-21-5-2-11 0-14 4z" fill="#e9b949"/><path d="M32 20c0-5 2-9 6-11" stroke="#7a4a21" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M38 9c6-3 12-1 14 1-2 5-8 8-14 6z" fill="#3f9e4d"/><path d="M32 30l1.8 3.7 4.1.6-3 2.9.7 4.1L32 39.4l-3.6 1.9.7-4.1-3-2.9 4.1-.6z" fill="#fff3c4"/></svg>' },
    { id:'tsuru', name:'つるの種', fruitName:'つるの実', short:'つる', target:'タップ生産', bonus:2.0,
      desc:'タップ生産（連動分も含む全体）が 1株で ×{per}、加算で重なる',
      svg:'<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 18c3 0 5 2 6 6 1 3 1 5 3 8 3 5 6 8 6 13 0 8-7 13-15 13S17 53 17 45c0-5 3-8 6-13 2-3 2-5 3-8 1-4 3-6 6-6z" fill="#57b87e"/><path d="M32 18c0-4 1-7 4-10" stroke="#2e7d4f" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M36 9c4-4 10-4 12 0 1 3-2 6-5 5-3 0-4-3-2-5" fill="none" stroke="#2e7d4f" stroke-width="3" stroke-linecap="round"/><ellipse cx="25" cy="42" rx="4" ry="7" fill="#ffffff" opacity=".4"/></svg>' },
    { id:'spirit', name:'精霊の種', fruitName:'精霊の実', short:'精霊', target:'自動生産', bonus:1.5,
      desc:'自動生産の系統全体が 1株で ×{per}、加算で重なる',
      svg:'<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="37" r="20" fill="#5b8fd6"/><path d="M32 17c5-5 12-6 15-4-1 5-6 9-12 9z" fill="#3f9e4d"/><path d="M24 30l1.2 2.6 2.8.4-2 2 .5 2.8L24 36.4l-2.5 1.4.5-2.8-2-2 2.8-.4z" fill="#eaf3ff"/><path d="M41 40l.9 1.9 2.1.3-1.5 1.5.3 2.1-1.8-1-1.8 1 .3-2.1-1.5-1.5 2.1-.3z" fill="#eaf3ff"/><ellipse cx="24" cy="30" rx="4" ry="6" fill="#ffffff" opacity=".3"/></svg>' },
    { id:'flower', name:'花の種', fruitName:'花の実', short:'花', target:'花まわり全体', bonus:2.0,
      desc:'花まわり全体（ごほうびと開花の供給）へ 1株で ×{per} ぶんが薄く広がり、加算で重なる',
      svg:'<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 58C20 48 12 38 12 28c0-8 6-13 13-13 3 0 5 1 7 3 2-2 4-3 7-3 7 0 13 5 13 13 0 10-8 20-20 30z" fill="#e58bb1"/><g fill="#f7c6dd"><ellipse cx="20" cy="14" rx="4.4" ry="6.4" transform="rotate(-28 20 14)"/><ellipse cx="32" cy="10" rx="4.4" ry="6.4"/><ellipse cx="44" cy="14" rx="4.4" ry="6.4" transform="rotate(28 44 14)"/></g><circle cx="32" cy="15" r="3.4" fill="#c9a227"/><ellipse cx="23" cy="30" rx="4" ry="6" fill="#ffffff" opacity=".35"/></svg>' },
    { id:'bee', name:'蜂の種', fruitName:'蜂の実', short:'蜂', target:'蜂の営み全体', bonus:1.0,
      desc:'蜂の営み全体（採蜜・受粉・増殖・蜜の加護）へ 1株で ×{per} ぶんが薄く広がり、加算で重なる',
      svg:'<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 12c11 10 18 19 18 28a18 16 0 1 1-36 0c0-9 7-18 18-28z" fill="#e8a33d"/><path d="M17 36a34 30 0 0 0 30 0M19 46a30 26 0 0 0 26 0" stroke="#8a5a13" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M33 11c1-4 4-7 8-8 1 4-2 8-6 9z" fill="#3f9e4d"/><ellipse cx="24" cy="30" rx="3.6" ry="5.4" fill="#ffffff" opacity=".35"/></svg>' },
    { id:'soil', name:'土の種', fruitName:'土の実', short:'土', target:'土壌の成長と土の力', bonus:0.5,
      desc:'土壌の成長速度が 1株で +{perPct}%（加算で重なる）。その力は土の力（段数×補正）にも乗る',
      svg:'<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 20c3 0 5 2 6 6 1 3 1 5 3 8 3 5 6 8 6 13 0 8-7 13-15 13S17 53 17 45c0-5 3-8 6-13 2-3 2-5 3-8 1-4 3-6 6-6z" fill="#8a6d3b"/><path d="M32 20c0-6 0-9 0-13" stroke="#5d4520" stroke-width="3.5" stroke-linecap="round"/><path d="M32 12C28 6 22 5 18 7c1 5 6 8 11 7z" fill="#57b87e"/><path d="M32 10c3-5 9-6 13-4-1 5-6 8-11 7z" fill="#3f9e4d"/><g fill="#6d5327"><circle cx="26" cy="40" r="1.8"/><circle cx="38" cy="48" r="1.8"/><circle cx="30" cy="52" r="1.5"/></g></svg>' },
    { id:'bird', name:'鳥の種', fruitName:'鳥の実', short:'鳥', target:'鳥の営み全体', bonus:1.5,
      desc:'鳥の営み全体（働き・増殖・作成・改良）へ 1株で ×{per} ぶんが薄く広がり、加算で重なる',
      svg:'<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="36" r="21" fill="#7ec3e8"/><path d="M32 15c6-5 13-5 16-3-1 5-7 9-13 8z" fill="#3f9e4d"/><path d="M18 38c6-8 16-11 24-8-2 3-5 5-8 6 3 0 6 1 8 3-8 4-18 3-24-1z" fill="#ffffff" opacity=".75"/><circle cx="40" cy="30" r="2" fill="#1d4e6b"/><ellipse cx="23" cy="27" rx="4" ry="6" fill="#ffffff" opacity=".35"/></svg>' },
    { id:'tsuta', name:'蔦の種', fruitName:'蔦の実', short:'蔦', target:'巡る蔦の営み全体', bonus:1.5,
      desc:'巡る蔦の営み全体（自前の生産・成長・クエスト・報酬）へ 1株で ×{per} ぶんが薄く広がり、加算で重なる',
      svg:'<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M34 12c0-3 2-6 5-7" stroke="#4a2a7a" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M39 5c6-2 11 0 13 2-2 4-7 6-13 5z" fill="#3f9e4d"/><path d="M14 14c-3 4-2 9 2 11 3 1 6-1 6-4" fill="none" stroke="#4a2a7a" stroke-width="3" stroke-linecap="round"/><g fill="#6a3fb5"><circle cx="22" cy="24" r="7"/><circle cx="36" cy="22" r="7"/><circle cx="48" cy="26" r="6.5"/><circle cx="28" cy="35" r="7"/><circle cx="42" cy="35" r="7"/><circle cx="35" cy="46" r="7"/><circle cx="34" cy="56" r="6"/></g><g fill="#ffffff" opacity=".35"><circle cx="19" cy="21" r="2.2"/><circle cx="33" cy="19" r="2.2"/><circle cx="25" cy="32" r="2.2"/><circle cx="32" cy="43" r="2.2"/></g></svg>' },
    /* alpha.201: the ninth basic seed — 発掘の種. Dig had four
       specialized kinds (pools only) but no seed entity at all;
       あけ's ruling (2026-12-11) gives the category a basic seed
       like the other eight. Its bonus is the same placeholder
       grade as the bee seed's (1.0) and spreads thinly over the
       four dig dials through SEED_CHAN_W (survey / disc / dism /
       reroll at 0.25 each — the four-channel grammar of bee /
       bird / tsuta). The seed itself enters circulation ONLY
       from dig finds (29-dig.js): the harvest draw pool
       (seedPoolTypes) deliberately never names dig, so no
       harvest ever rolls it. */
    { id:'dig', name:'発掘の種', fruitName:'発掘の実', short:'発掘', target:'発掘まわり全体', bonus:1.0,
      desc:'発掘まわり全体（調査・要求緩和・分解・リロール）へ 1株で ×{per} ぶんが薄く広がり、加算で重なる',
      svg:'<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 8c10 8 16 16 16 26a16 15 0 1 1-32 0c0-10 6-18 16-26z" fill="#d99a16"/><path d="M38 27a8 8 0 1 0 3 6" fill="none" stroke="#8a5a13" stroke-width="3.5" stroke-linecap="round"/><circle cx="32" cy="35" r="2.6" fill="#8a5a13"/><ellipse cx="25" cy="25" rx="3.6" ry="5.4" fill="#ffffff" opacity=".35"/></svg>' }
  ];
  var SEED_BY_ID = {};
  SEED_TYPES.forEach(function(d){ SEED_BY_ID[d.id] = d; });
  function seedDef(id){ return SEED_BY_ID[id] || SEED_BY_ID.all; }
  /* Specialized variant of a type's artwork: the type's own fruit
     (so the eight types stay distinct) framed by a gold double
     ring with two four-point sparkles — the mark of a specialized
     seed,株 or fruit. Derived from def.svg by string insertion
     just before the closing tag and cached on the def; a def
     whose svg has no closing tag is returned unchanged. */
  function spSvgOf(def){
    if(def.spSvg) return def.spSvg;
    var deco = '<circle cx="32" cy="32" r="29.5" fill="none" stroke="#e9b949" stroke-width="3"/>' +
      '<circle cx="32" cy="32" r="26" fill="none" stroke="#fff3c4" stroke-width="1.2" opacity=".8"/>' +
      '<path d="M52 6l1.6 4.4L58 12l-4.4 1.6L52 18l-1.6-4.4L46 12l4.4-1.6z" fill="#f4c95d"/>' +
      '<path d="M12 46l1.2 3.3 3.3 1.2-3.3 1.2L12 55l-1.2-3.3-3.3-1.2 3.3-1.2z" fill="#fff3c4"/>';
    def.spSvg = def.svg.indexOf('</svg>') >= 0 ? def.svg.replace('</svg>', deco + '</svg>') : def.svg;
    return def.spSvg;
  }
  /* ---- typed stock ---- */
  function seedStockCount(id){
    if(!state.fruit || !state.fruit.stock || typeof state.fruit.stock !== 'object') return 0;
    return Math.max(0, Math.floor(Number(state.fruit.stock[id]) || 0));
  }
  function seedStockTotal(){
    var n = 0;
    SEED_TYPE_IDS.forEach(function(id){ n += seedStockCount(id); });
    return n;
  }
  function addSeedStock(id, n){
    if(!state.fruit) return;
    if(!state.fruit.stock || typeof state.fruit.stock !== 'object') state.fruit.stock = emptySeedStock();
    state.fruit.stock[id] = seedStockCount(id) + n;
  }
  /* ---- growing plants, by type (garden plots + bird groves) ----
     A garden株 counts only during its PRODUCTION phase
     (m <= now < u): the maturation phase produces nothing. The
     birds' distant groves keep their single-phase life and count
     for their whole span, as before. */
  function seedCountOf(id, now){
    var n = 0;
    /* specialized （特化型） plants (p.sp) are NOT counted here:
       they are tallied separately by spSeedCountOf and lift
       their channel through the specialized bonus instead, so
       a specialized株 never inflates the BASE株 count. */
    if(state.fruit && state.fruit.plants) state.fruit.plants.forEach(function(p){ if(p && p.t === id && !p.sp && p.m <= now && p.u > now) n++; });
    if(state.bird && state.bird.groves) state.bird.groves.forEach(function(g){ if(g.t === id && g.u > now) n++; });
    return n;
  }
  /* Specialized株 count: garden plots only (the birds' distant
     groves never grow specialized seeds), production phase only
     — the same occupancy rule as base株. */
  function spSeedCountOf(id, now){
    var n = 0;
    if(state.fruit && state.fruit.plants) state.fruit.plants.forEach(function(p){ if(p && p.t === id && p.sp && p.m <= now && p.u > now) n++; });
    return n;
  }
  /* Orchard multiplier G: one factor on the BONUS part of every
     planted seed, grown through the tree's orchard branch off the
     soil limb (GROVE_ROWS). G starts at 1 and tops out at 3. */
  function orchardG(){
    if(!state.tree) return 1;
    if(state.tree.g_mult3) return 3;
    if(state.tree.g_mult2) return 2;
    if(state.tree.g_mult1) return 1.5;
    if(state.tree.g_mult0) return 1.25;
    return 1;
  }
  /* The additive stacking rule: factor = 1 + bonus x G x count.
     For 'all', the bonus is the tree-raised plantMult() - 1;
     for every other type the bonus itself is multiplied by
     plantMult() (alpha.190 — 株ブースト now covers all kinds).
     Applying G here covers all eight types at once, because every
     channel reads its seed factor through seedMult — tap / auto /
     flower totals, honey gathering, bird work, the vine's own
     production, and the soil growth speed （土の種： the speed
     factor's bonus part grows with G exactly like the rest). */
  function seedMult(id){
    var now = Date.now();
    var c = seedCountOf(id, now);
    var G = orchardG();
    if(id === 'all'){
      /* 全増加の特化株はここには一切数えない（指数の源泉として
         expBoost 側で働く）。基本株の実効 bonus は plantMult の
         項に品種改良の加算分を足したもの。 */
      if(c <= 0) return 1;
      return 1 + ((plantMult() - 1) + varietyBonusAdd('all')) * G * c;
    }
    var m = 1;
    var pm = plantMult();
    /* 基本株：実効 bonus ＝ bonus_base ＋ 0.7 × ln(1＋品種レベル)。
       旧 varietyMult の末尾乗算は二重適用になるため廃止し、
       この加算方式に一本化した（鳥フェーズ本実装）。
       alpha.190: 株ブースト（plantMult）を全種類へ広げた。
       以前は 'all' の (plantMult() - 1) 項だけが恩恵を受ける
       形だったが、基本株・特化株とも bonus に plantMult を
       掛ける（'all' の式は従来のまま）。 */
    if(c > 0) m = 1 + effBonusOf(id) * pm * G * c;
    /* 特化株：基本型とは別の専用株数で数え、特化 bonus を同じ
       加算の枠に足す。適用先は、この seedMult をどのチャネルが
       読むかで決まる。読み手の範囲は alpha.147 で再設計された
       （下記 seedChanMult の節）：かつて5種（花・蜂・土・鳥・蔦）
       は骨格時点の都合で単一の小チャネルに全量が集中していたが、
       いまはカテゴリの全チャネルへ総量保存の按分で広がっている。 */
    var sc = spSeedCountOf(id, now);
    if(sc > 0) m += spBonusOf(id) * pm * G * sc;
    return m;
  }
  /* ---- per-plant effect, as displayed (alpha.191) -------------
     Every place that quotes a type's per-plant effect quotes the
     CURRENT effective value — the very term seedMult adds per
     plant: 1 + effBonusOf x plantMult x G for a basic株 (and
     spEffBonusOf for a specialized株, in 25-bird-phase). The
     defs' desc sentences carry {per} (the per-plant factor) /
     {perPct} (the bonus as a percent — the soil kind's form)
     placeholders, filled in here, so the printed numbers follow
     plantMult / G / variety level as they move. */
  function fmtPerFactor(x){
    var s = (Math.round(x * 100) / 100).toFixed(2);
    return s.replace(/0$/, '');
  }
  function seedPerPlantDesc(def){
    var effB = effBonusOf(def.id) * plantMult() * orchardG();
    return def.desc
      .replace('{perPct}', String(Math.round(effB * 100)))
      .replace('{per}', fmtPerFactor(1 + effB));
  }
  /* ---- alpha.147: basic-seed widening (wide and shallow) -----
     Design axiom (2026-12-06): a BASIC seed leans on EVERY
     element of its category, thinly; a SPECIALIZED kind leans
     on one element, hard. Five types used to read into a single
     narrow channel each — flower into the flower reward only,
     bee into honey gathering only, soil into growth speed only,
     bird into the work rate only, tsuta into the vine's own
     term only — an accident of which readers existed when the
     skeleton was built, not a design. The widening spreads each
     seed across its category's channels under TOTAL-PRESERVING
     DILUTION: every channel reads seedMult(id)^w with the
     weights w of a category summing to 1, so the channels' log
     shares sum to exactly log10(seedMult) — the same total the
     single narrow reader used to carry alone (the orchard
     baseline's guardrail: full-plant channel totals stay in
     the log 0.68-1.20 band the concentrated form produced).
     Stacking the full factor on every widened channel instead
     was simulation-tested and fails everywhere (the bee
     pollination channel, coefficient 2.0, breaks first).
     Coefficients: the simulation's centre candidate set
     (seed-soil-simulation1-2026-12-06) — equal shares within
     each category, and for soil the power side carries the
     seed's whole production-log weight (wSoil = 1.0 there):
     the soil seed's time side (soilAccelMult) is a clock
     factor, not a production-log channel, and keeps the full
     factor it has always had; the PRODUCTION-log budget is
     what is preserved, and it now lands on soilBoostLog.
     Readers stay generic channel readers of seedMult, so the
     specialized-side rework （便3) can rebuild what seedMult
     itself carries without touching any of these sites. */
  var SEED_CHAN_W = {
    flower: { bonus:0.5, bloom:0.5 },
    bee:    { gather:0.25, poll:0.25, grow:0.25, bless:0.25 },
    soil:   { power:1.0 },
    bird:   { work:0.25, breed:0.25, craft:0.25, improve:0.25 },
    tsuta:  { self:0.25, growth:0.25, quest:0.25, reward:0.25 },
    /* alpha.201: dig joins the four-channel grammar — its basic
       seed's factor spreads evenly over the four dig dials
       (survey speed / requirement relief / dismantle efficiency
       / reroll discount), total-preserving like the rest. */
    dig:    { survey:0.25, disc:0.25, dism:0.25, reroll:0.25 }
  };
  function seedChanW(id, ch){
    var t = SEED_CHAN_W[id];
    return (t && typeof t[ch] === 'number') ? t[ch] : 1;
  }
  /* The channel's multiplicative share of a seed factor:
     seedMult(id) raised to the channel's weight. */
  function seedChanMult(id, ch){
    var m = seedMult(id);
    if(m === 1) return 1;
    var w = seedChanW(id, ch);
    return w === 1 ? m : Math.pow(m, w);
  }
  /* The channel's log share of a seed factor: the weight's
     slice of log10(seedMult), for readers that compose in
     log space. */
  function seedChanLog(id, ch){
    return Math.log10(seedMult(id)) * seedChanW(id, ch);
  }
