"use strict";
  /* ================= vines & flowers ================= */
  var tendrils = [];
  /* beta.74 (render framework pilot): the vine's PAINTING moved
     to the stamp layer (12a-render-framework.js). growStep still
     owns the logic — the pts arrays are the source of truth (P5)
     — and each tendril records how far it has been stamped
     (t.drawn, a point index). flushVineVisuals (main tick,
     250ms) stamps only the segments that are new; what is on the
     canvas is never redrawn (P1/P3), so the deep-save repaint
     storm of the SVG era (audit: +0.35 Task-s/s, FPS 57 -> 10)
     has nothing left to feed on. The old 420-node SVG cap is
     replaced by a stamp budget: past it the canvas is ghost-
     faded a notch, so the oldest growth thins out instead of
     the frame matting shut — the recycling trimSvg used to
     provide, at bitmap cost instead of node cost. Flowers and
     leaves are framework sprites now (see addFlower / addLeaf);
     their game effects are unchanged. */
  var rfStampBudget = 0;
  var RF_STAMP_BUDGET_MAX = 1600;
  /* alpha.165: while a background-return re-stamp is running,
     the budget's ghost-fade is suppressed (see recoverVineCanvas
     below) — the fade exists to thin LIVE growth, and charging
     it against a restore would thin the very thicket being
     brought back. */
  var rfRestoreFlush = false;
  function flushVineVisuals(){
    if(!rfReady.stamp) return;
    for(var i = 0; i < tendrils.length; i++){
      var t = tendrils[i];
      /* alpha.131: the vine density setting thins the PAINTING
         only. An unpainted strand's segments are marked drawn
         without stamping (and never reach the stamp budget), so
         its bookkeeping — growth, retirement, the segment
         counters — runs exactly as if it had been painted (P5). */
      var painted = (typeof vineStrandPainted === 'function') ? vineStrandPainted(t.rk) : true;
      while(t.drawn < t.pts.length - 1){
        var a = t.pts[t.drawn], b = t.pts[t.drawn + 1];
        if(painted) rfStampSegment(a.x, a.y, b.x, b.y, t.tone);
        t.drawn++;
        if(painted && ++rfStampBudget >= RF_STAMP_BUDGET_MAX){ rfStampBudget = 0; if(!rfRestoreFlush) rfVineFade(0.12); }
      }
    }
    /* fully grown, fully stamped tendrils retire from the array
       (their pixels stay on the canvas until a fade takes them);
       the active tendril is always the last one and never retires */
    while(tendrils.length > 48 && tendrils[0].drawn >= tendrils[0].pts.length - 1) tendrils.shift();
  }
  /* alpha.165: background-return recovery for the stamp layer.
     The layer is strictly incremental (P1/P3): a segment is
     stamped exactly once, when t.drawn passes it, and what is
     on the canvas is never drawn again. That contract has no
     answer to the canvas BITMAP going away — and on a phone it
     can: while the tab sits backgrounded, mobile Chrome may
     evict a canvas's backing store under memory pressure. The
     pts arrays (the source of truth, P5) survive, but with
     every t.drawn already at its high-water mark nothing ever
     repaints, so the thicket stays gone while the game plays
     on (measured on alpha.164: 900 stamped segments lost, 6s
     of normal play repainted only the 12 new ones). The resets
     that call resetVineVisuals (ascension / import) never hit
     this because they wipe tendrils together with the canvas.
     Detection: with a real thicket standing (>= 40 painted
     drawn segments — stamps are >= 26px wide and overlap, so a
     standing thicket always leaves alpha somewhere), a strided
     readback that finds NO alpha anywhere means the bitmap is
     gone. A young forest skips the check: little to restore,
     and new growth covers it quickly anyway. The restore
     simply rewinds t.drawn and lets flushVineVisuals re-stamp
     from the pts arrays, budget fade suppressed. Baked leaves
     and baked flowers were pixels only — no source of truth
     survives for them, so they are not restored; they regrow.
     recoverFrameVisuals is the shared entry the main loop
     calls on visibility return / pageshow (40-main-loop.js). */
  function vineCanvasLost(){
    if(!rfReady.stamp) return false;
    var painted = 0;
    for(var i = 0; i < tendrils.length; i++){
      var t = tendrils[i];
      if((typeof vineStrandPainted === 'function') ? vineStrandPainted(t.rk) : true) painted += t.drawn;
    }
    if(painted < 40) return false;
    var d;
    try{ d = rfVineCtx().getImageData(0, 0, vineCanvas.width, vineCanvas.height).data; }
    catch(e){ return false; }
    for(var p = 3; p < d.length; p += 28){ if(d[p] > 0) return false; }
    return true;
  }
  function recoverVineCanvas(){
    if(!vineCanvasLost()) return false;
    for(var i = 0; i < tendrils.length; i++) tendrils[i].drawn = 0;
    rfRestoreFlush = true;
    try{ flushVineVisuals(); } finally { rfRestoreFlush = false; }
    rfStampBudget = 0;
    return true;
  }
  function recoverFrameVisuals(){
    if(typeof portraitRecover === 'function') portraitRecover();
    recoverVineCanvas();
  }
  function newTendril(){
    var x = 30 + Math.random() * (W - 60);
    /* alpha.131: rk is the tendril's stable key for the vine
       density setting (12a) — which strands get painted is
       decided by this key against the setting's threshold, so
       the painted subset never reshuffles between flushes. */
    var t = { pts: [{x:x, y:H + 6}], drawn: 0, tone: Math.random() < 0.5 ? 0 : 1, rk: Math.random() };
    tendrils.push(t);
    return t;
  }
  /* Run resets (ascension, import, hard reset) call this instead
     of the old svg.innerHTML wipe: canvas cleared, live sprites
     removed, stamp budget reset. */
  function resetVineVisuals(){
    rfVineClear();
    rfFlowerClear();
    rfResetSprites();
    rfStampBudget = 0;
    bloomGroves = null; /* alpha.94: the next forest re-seeds its groves */
    groveTurnCount = 0; groveWalkClock = 0; /* alpha.186: the grove clocks restart with the forest */
  }
  function addLeaf(x, y){
    /* beta.74: a leaf sprite in the stamp's own art (the sprite
       was cut out of the stamp texture, so the two always match).
       The stamp also carries leaves along its length; this is the
       extra leaf the growth point used to pop in the SVG era.
       alpha.131: leaves belong to the vine ground — one only
       lands on a strand the vine density setting is painting
       (the active tendril is always the last one), so a thinned
       or emptied thicket grows no leaves floating on bare ground. */
    var t = tendrils.length ? tendrils[tendrils.length - 1] : null;
    if(t && typeof vineStrandPainted === 'function' && !vineStrandPainted(t.rk)) return;
    rfSpawnLeaf(x, y, 13 + Math.random()*7, Math.random()*Math.PI*2);
  }
  /* alpha.94: bloom groves. Flowers used to land wherever the
     tendril tip happened to be, which over a long session tiles
     the whole frame evenly — and a uniform field of small
     identical blooms is exactly the cluster pattern the
     mitigation is about. Instead, most blooms are drawn to one
     of a handful of loose groves (centre-heavy scatter around a
     grove heart), so the field grows clearings and thickets;
     a grove heart very occasionally wanders off, so the meadow
     slowly migrates instead of matting into a fixed pattern.
     Painting only (P5): bloomAt's counters and supply never see
     the moved position. */
  var bloomGroves = null;
  /* alpha.186: the alpha.94 form above still biased the field
     (あけ kept seeing it): 84% of blooms land in the groves, a
     heart's wander life averaged ~500 blooms — four times a
     flower's standing life (~122 blooms: 48 live sprites plus
     the baked fade's ~74-bloom equilibrium, 12a) — so the
     standing crop was one generation of hearts and a run's
     lucky or unlucky draw ruled it start to finish. The
     scatter prototypes (2026-12-10, v2/v3) settled on a hybrid
     of two clocks, and that is what runs now:
       - a TURNOVER on the bloom clock (in addFlower): every
         GROVE_TURN_EVERY landed blooms the OLDEST heart is
         redrawn elsewhere, so a heart lives ~36 blooms at six
         hearts and the standing crop always mixes several
         generations of hearts;
       - a COUNT WALK on the game-time clock (tickBloomGroves
         below): every GROVE_WALK_INTERVAL game seconds the
         heart count steps +-1 at even odds, reflecting inside
         [0, GROVE_COUNT_MAX]. While the count stands at zero
         there are no groves at all and blooms land uniformly
         at random over the whole frame.
     Measured as a pair (prototype v3, hybrid): the standing
     crop's cell-density CV drops ~1.2 -> ~0.69 while the grove
     count itself visibly wanders. Still painting only (P5):
     hearts and their clocks are never saved — a reset re-seeds
     six hearts and zeroed clocks. */
  var GROVE_TURN_EVERY = 6;    /* landed blooms per turnover */
  var GROVE_WALK_INTERVAL = 15; /* game seconds per count step */
  var GROVE_COUNT_MAX = 10;
  var groveBornSeq = 0;   /* birth order stamp: the turnover redraws the smallest */
  var groveTurnCount = 0; /* landed blooms since the last turnover */
  var groveWalkClock = 0; /* game seconds accumulated toward the next count step */
  function newBloomGrove(){
    return { x: 45 + Math.random() * (W - 90), y: 45 + Math.random() * (H - 90), r: 55 + Math.random() * 40, born: ++groveBornSeq };
  }
  function seedBloomGroves(){
    bloomGroves = [];
    for(var i = 0; i < 6; i++) bloomGroves.push(newBloomGrove());
  }
  function redrawOldestGrove(){
    if(!bloomGroves || !bloomGroves.length) return;
    var oi = 0;
    for(var i = 1; i < bloomGroves.length; i++) if(bloomGroves[i].born < bloomGroves[oi].born) oi = i;
    bloomGroves[oi] = newBloomGrove();
  }
  function stepGroveCount(){
    if(!bloomGroves) seedBloomGroves();
    var n = bloomGroves.length, up;
    if(n <= 0) up = true;               /* at zero the only way is up */
    else if(n >= GROVE_COUNT_MAX) up = false;
    else up = Math.random() < 0.5;
    if(up) bloomGroves.push(newBloomGrove());
    else bloomGroves.splice(Math.floor(Math.random() * n), 1);
  }
  /* The count walk's clock lives here on the tick, NOT in
     addFlower: the flower-density setting must not stop it
     (at 'none' addFlower returns before any landing), and
     game-accumulated time — not a wall-clock anchor — means a
     backgrounded tab or a settled resume gap never drops a
     burst of due steps on return (prototype v3, section 7).
     Offline settlement never calls this: it grows no visual
     blooms, and the field regrows online. */
  function tickBloomGroves(dt){
    if(!(dt > 0)) return;
    groveWalkClock += dt;
    while(groveWalkClock >= GROVE_WALK_INTERVAL){
      groveWalkClock -= GROVE_WALK_INTERVAL;
      stepGroveCount();
    }
  }
  function bloomGauss(){ return (Math.random() + Math.random() + Math.random()) / 1.5 - 1; }
  function bloomGrovePoint(){
    var g = bloomGroves[Math.floor(Math.random() * bloomGroves.length)];
    return {
      x: Math.max(12, Math.min(W - 12, g.x + bloomGauss() * g.r * 0.62)),
      y: Math.max(12, Math.min(H - 12, g.y + bloomGauss() * g.r * 0.62))
    };
  }
  function addFlower(x, y, big){
    /* beta.74: the flower is a framework sprite with a lifecycle
       (bud -> half-open -> full bloom, then it dances); alpha.94
       restored the per-bloom colourway on the framework side
       (rfPickPal / rfBuildFlowerVariants in 12a).
       Size keeps the old formula's r, scaled to the sprite art.
       beta.76: the scale went 3.2 -> 2.2 (beta.74) -> 1.6 — on a
       deep save the solid blossoms carpeted the portrait (あけ's
       call, 2026-12-02); at 1.6 a bloom reads as an accent in
       the foliage instead of a tile in a mat. alpha.94 widens
       the scale per bloom (x0.72..x1.47) so the standing crop
       stops reading as a uniform dot grid, and moves most
       landings into the bloom groves above. The density side
       lives in rfBakeSprite (flower canvas fade cadence) and
       the flowerDensity setting; at 'none' nothing is painted
       at all — the vine ground stays. */
    if(typeof flowerDensity === 'function' && flowerDensity() === 'none') return;
    if(!bloomGroves) seedBloomGroves();
    /* alpha.186: the turnover — every GROVE_TURN_EVERY landed
       blooms the oldest heart is redrawn. This replaces the
       alpha.94 1.2% wander line that used to sit here (a
       wander life of ~500 blooms is what froze the bias in;
       see the alpha.186 note at the grove state above). */
    if(++groveTurnCount >= GROVE_TURN_EVERY){ groveTurnCount = 0; redrawOldestGrove(); }
    var px = x, py = y;
    if(!bloomGroves.length){
      /* alpha.186: the count walk can take the groves to zero;
         with no hearts standing, the bloom lands uniformly at
         random over the whole frame instead of gathering. */
      px = 12 + Math.random() * (W - 24);
      py = 12 + Math.random() * (H - 24);
    }
    else if(Math.random() < 0.84){ var p = bloomGrovePoint(); px = p.x; py = p.y; }
    var r = (big ? 13 : 9) + Math.random()*3;
    rfSpawnFlower(px, py, r * 1.6 * (0.72 + Math.random() * 0.75));
  }
  var sinceFlower = 0;
  /* Ceiling hold: until the limit break itself, a run simply
     stops AT the old ceiling instead of being swallowed by it.
     The cap remains as a safety valve against runaway numbers,
     but no forced ascension (and no limit break) can fire before
     the discovery: doCap is gated on primalBought, and every dew
     gain flows through gainDew, which trims each gain to the
     headroom left under the cap.
     alpha.216 (bug fix, Ake's ruling 2026-12-11): the hold used
     to release the moment 原初の恵み was bought (primalBought),
     leaving the run uncapped for the whole re-arm window before
     doCap could fire (up to CAP_REARM_S = 300s) — a thick save's
     production blew its run dew to e10275 inside that gap. The
     ceiling now lifts ONLY at the limit break (state.limitBroken:
     the primal tree's entry node, or doCap's second-ascension
     path). The discovery sequence is unaffected: with the hold
     standing, gainDew's trim pins run.dew exactly AT CAP_BN,
     which satisfies doCap's bnCmp(run.dew, CAP_BN) >= 0 trigger
     at equality. */
  function ceilingHoldActive(){
    return !state.limitBroken;
  }
  /* Normalise a state that is already past the ceiling while the
     hold is active (an older save, an imported one): the run's
     dew — and the dew on hand, which can never legitimately sit
     above the run total it was earned in — are rounded down to
     the cap itself. */
  function clampRunAtCeiling(){
    if(!ceilingHoldActive()) return;
    if(state.run && bnCmp(state.run.dew, CAP_BN) > 0) state.run.dew = toBN(CAP_BN);
    if(bnCmp(state.dew, CAP_BN) > 0) state.dew = toBN(CAP_BN);
  }
  function gainDew(amount){
    var amt = toBN(amount);
    if(!amt.m) return;
    if(ceilingHoldActive()){
      /* trim the gain to the headroom left under the old ceiling;
         with no headroom left, nothing is gained at all */
      if(bnCmp(state.run.dew, CAP_BN) >= 0) return;
      var headroom = bnSub(CAP_BN, state.run.dew);
      if(bnCmp(amt, headroom) > 0) amt = headroom;
      if(!amt.m) return;
    }
    state.dew = bnAdd(state.dew, amt);
    state.run.dew = bnAdd(state.run.dew, amt);
    state.stats.totalDew = bnAdd(state.stats.totalDew, amt);
    var rl = bnLog10(state.run.dew);
    /* alpha.84 (numeric-core Phase 3): the record keeps the
       reached run.dew itself as a BN (stats.maxRunDew); the
       log the thresholds below use stays the derived rl. */
    if(bnCmp(state.run.dew, state.stats.maxRunDew || BN_ZERO) > 0) state.stats.maxRunDew = toBN(state.run.dew);
    /* Cap breaks （上限突破） are achievement rewards, not automatic
       unlocks: crossing the e17 / e50 band earns the matching 到達
       achievement, and owning that achievement is what applies the
       break (see capBreakTier). Check promptly here so auto
       production grants the reward the moment the band is reached. */
    if(rl >= 17 && !(state.ach && state.ach.reach_t17)) checkAchievements();
    else if(rl >= 50 && !(state.ach && state.ach.reach_t50)) checkAchievements();
    else if(rl >= 125 && !(state.ach && state.ach.reach_t125)) checkAchievements();
    /* alpha.217: the e180 band is the queen's birth band
       (QUEEN_BIRTH_LOG, 19-bees.js). The birth judgment rides
       checkAchievements, so the record's crossing is evaluated
       here, at the moment it moves — the same promptness the
       cap breaks get — online, inside applyOffline's gains,
       and inside the resume-gap settlement alike. The latch
       is the queen herself: the first evaluation past the
       band births her and the rung goes quiet. */
    else if(rl >= 180 && state.bee && !state.bee.queen) checkAchievements();
  }
  function bloomAt(x, y, big){
    addFlower(x, y, big);
    /* alpha.83: the flower counters are BNs now (numeric-core
       Phase 2) — each bloom is a BN +1 on all three. */
    state.flowers = bnAdd(state.flowers || BN_ZERO, bnFromNumber(1));
    state.run.flowers = bnAdd(state.run.flowers || BN_ZERO, bnFromNumber(1));
    state.stats.totalFlowers = bnAdd(state.stats.totalFlowers || BN_ZERO, bnFromNumber(1));
    /* A bloomed flower is not yet a resource: it joins the
       unpollinated pool, and only a bee's visit turns it into one.
       The pool is fractional by design (bee work already consumes
       fractional visits), and each bloom counts for bloomMult()
       flowers — the lifetime pollination total widening the
       stream, so well-tended forests keep flowers in stock. */
    /* vine2 (beta.16): the flower family's thin-and-wide bloom
       channel joins this same supply product, beside the 花
       harvest passive's factor */
    /* alpha.79 (numeric-core Phase 2, bee flight): the pool is a
       BigNumber now, and the supply is composed IN LOG SPACE —
       the bounded double factors (bloomMult / onceBloomMult /
       the vine2 bloom channel) form the base, and the two
       passive factors join as their logs (passiveLog('flower')
       and the flower.bloom kind's log — alpha.148 adds the
       spirit.bloom derivation into the same sum) through
       bnMulLog, never materialising
       as doubles at all. This replaces the alpha.77 dblAddSat
       saturation on this site: in the finite range the value
       matches the old product (within bn()'s mantissa-rounding
       contract), and past the old double ceiling the pool
       simply keeps growing as a BN instead of saturating. */
    if(beeUnlocked()){
      /* alpha.196: 花の使者's jelly investment multiplies the
         same base (x1 exactly until she is fed) */
      var bloomBase = bloomMult() * onceBloomMult() * vine2ChanMult('flower', 'bloom') * jellyBloomMult();
      /* alpha.147: the 花 basic seed's bloom-supply share joins
         here as its log slice (its reward share is in
         flowerBonus) — the seed used to read into the reward
         only, never into the supply */
      state.bee.unpollinated = bnAdd(state.bee.unpollinated, bnMulLog(bnFromNumber(bloomBase), passiveLog('flower') + spKindBloomLog() + spKindDeriveLog('spirit.bloom') + seedChanLog('flower', 'bloom')));
    }
    gainDew(flowerBonus());
    chime();
    checkStage();
  }
  function growStep(){
    var t = tendrils.length ? tendrils[tendrils.length-1] : newTendril();
    var tip = t.pts[t.pts.length-1];
    if(tip.y < 26 || t.pts.length > 70){ t = newTendril(); tip = t.pts[0]; }
    var nx = Math.max(8, Math.min(W-8, tip.x + (Math.random()*36 - 18)));
    var ny = tip.y - (13 + Math.random()*15);
    t.pts.push({x:nx, y:ny});
    /* beta.74: nothing to mark — flushVineVisuals derives the
       unpainted segments from t.drawn (the pts array is the
       source of truth, P5) */
    state.segments++;
    if(Math.random() < 0.3) addLeaf(nx, ny);
    /* alpha.160: 香りに集う speeds flower PRODUCTION while
       it lives — the bloom cadence counter advances by the
       boost, so blooms arrive proportionally sooner (the
       per-bloom supply is untouched). sinceFlower is a pure
       cadence counter, so advancing it fractionally is safe;
       the bulk form below shares the same step size. */
    sinceFlower += (typeof evtSpeedMult === 'function') ? evtSpeedMult('bloombee') : 1;
    if(sinceFlower >= bloomEvery()){ sinceFlower = 0; bloomAt(nx, ny, false); }
  }
  /* alpha.142: the offline settlement's bulk form of growStep.
     A run of real growSteps inside one offline step changes
     state in exactly three ways — state.segments, the
     sinceFlower counter, and the blooms it fires (the flower
     counters, the unpollinated pool, the per-bloom dew) — and
     everything else it does is presentation: tendril geometry,
     leaf spawns, the flower sprite, the chime, the stage line.
     The bulk form applies the state in O(1) and skips the
     presentation (tendrils and field flowers regrow online;
     the stage is re-derived once at the end). The per-bloom
     factors are read once per call, which matches a real run
     inside one offline step: they only move when beeWork
     runs, and beeWork runs between steps, never inside one. */
  function growStepsBulk(n){
    n = Math.floor(n);
    if(!(n > 0)) return;
    state.segments = (state.segments || 0) + n;
    var every = bloomEvery();
    /* alpha.160: the same 香りに集う cadence step as growStep
       (offline settlements run with no live boost, so this
       reads x1 there, as every runtime-buff reader does) */
    var tot = sinceFlower + n * ((typeof evtSpeedMult === 'function') ? evtSpeedMult('bloombee') : 1);
    var blooms = Math.floor(tot / every);
    sinceFlower = tot - blooms * every;
    if(blooms <= 0) return;
    var bn = bnFromNumber(blooms);
    state.flowers = bnAdd(state.flowers || BN_ZERO, bn);
    state.run.flowers = bnAdd(state.run.flowers || BN_ZERO, bn);
    state.stats.totalFlowers = bnAdd(state.stats.totalFlowers || BN_ZERO, bn);
    if(beeUnlocked()){
      var bloomBase = bloomMult() * onceBloomMult() * vine2ChanMult('flower', 'bloom') * jellyBloomMult();
      state.bee.unpollinated = bnAdd(state.bee.unpollinated, bnMulNum(bnMulLog(bnFromNumber(bloomBase), passiveLog('flower') + spKindBloomLog() + spKindDeriveLog('spirit.bloom') + seedChanLog('flower', 'bloom')), blooms));
    }
    gainDew(bnMulNum(flowerBonus(), blooms));
    checkStage();
  }

  /* ================= particles ================= */
  var petalChars = ['❀','✿','❁'];
  /* Live particle nodes are capped. Rapid tapping used to spawn
     petals and +N floats without limit; when the main thread fell
     behind, the queued taps flushed all at once and hundreds of
     animations ignited in the same instant (the "burst after the
     freeze" the player reported). At the cap, new spawns are
     dropped (floats replace the oldest float) — the tap's dew,
     vines and sound are unaffected. */
  var MAX_PARTICLES = 36;
  function burst(cx, cy, n, frameW){
    if(reduced || !state.settings.fx) return;
    if(particles.children.length >= MAX_PARTICLES) return;
    var w = frameW || frame.getBoundingClientRect().width;
    for(var i = 0; i < n; i++){
      if(particles.children.length >= MAX_PARTICLES) break;
      var s = document.createElement('span');
      s.className = 'petal';
      s.textContent = petalChars[Math.floor(Math.random()*petalChars.length)];
      s.style.left = cx + 'px'; s.style.top = cy + 'px';
      s.style.color = ['#e58bb1','#a78bda','#e9b949','#74cc96'][Math.floor(Math.random()*4)];
      s.style.fontSize = (13 + Math.random()*12) + 'px';
      particles.appendChild(s);
      var dx = (Math.random()*2-1) * w * 0.36;
      var dy = -(30 + Math.random()*70);
      var fall = 60 + Math.random()*90;
      var rot = (Math.random()*2-1) * 260;
      var anim = s.animate([
        { transform:'translate(-50%,-50%) rotate(0deg)', opacity:1 },
        { transform:'translate(calc(-50% + ' + (dx*0.7).toFixed(0) + 'px), ' + dy.toFixed(0) + 'px) rotate(' + (rot*0.6).toFixed(0) + 'deg)', opacity:1, offset:0.45 },
        { transform:'translate(calc(-50% + ' + dx.toFixed(0) + 'px), ' + fall.toFixed(0) + 'px) rotate(' + rot.toFixed(0) + 'deg)', opacity:0 }
      ], { duration: 1100 + Math.random()*500, easing:'cubic-bezier(.22,.8,.36,1)' });
      (function(el, a){
        a.onfinish = function(){ el.remove(); };
        /* fallback: if the finish callback is starved (busy main
           thread, hidden tab), the node still goes away so the
           particle cap can never wedge shut */
        setTimeout(function(){ if(el.parentNode) el.remove(); }, 2400);
      })(s, anim);
    }
  }
  function floatPlus(cx, cy, text){
    if(!state.settings.fx) return;
    if(particles.children.length >= MAX_PARTICLES){
      /* keep the newest tap feedback visible: retire the oldest
         float instead of stacking another one on the pile */
      var old = particles.querySelector('.plus');
      if(old) old.remove(); else return;
    }
    var s = document.createElement('span');
    s.className = 'plus'; s.textContent = text;
    s.style.left = cx + 'px'; s.style.top = cy + 'px';
    particles.appendChild(s);
    var anim = s.animate([
      { transform:'translate(-50%,-50%)', opacity:1 },
      { transform:'translate(-50%,-190%)', opacity:0 }
    ], { duration: 850, easing:'ease-out' });
    anim.onfinish = function(){ s.remove(); };
    setTimeout(function(){ if(s.parentNode) s.remove(); }, 1500);
  }

  /* ================= stages ================= */
  var lastStageIdx = 0;
  function checkStage(){
    var idx = 0;
    /* alpha.83: run.flowers is a BN — stage thresholds compare
       in BN space (bnCmp against the table's plain numbers). */
    for(var i = 0; i < stages.length; i++){ if(bnCmp(state.run.flowers || BN_ZERO, bnFromNumber(stages[i].at)) >= 0) idx = i; }
    stageNameEl.textContent = stages[idx].name;
    if(idx > lastStageIdx){
      lastStageIdx = idx;
      sayPriority(stages[idx].line);
      var rect = frameRect();
      burst(rect.width/2, rect.height*0.4, 18, rect.width);
    }
    renderStageList();
  }
  var stageListSig = -1;
  function renderStageList(){
    /* The list's content depends only on the highest stage reached
       this run, so rebuild it only when that changes. checkStage()
       calls this on every bloom — at high bloom levels that is
       nearly every tap — and rebuilding identical DOM each time
       was pure main-thread waste during tap bursts. */
    var idx = 0;
    for(var i = 0; i < stages.length; i++){ if(bnCmp(state.run.flowers || BN_ZERO, bnFromNumber(stages[i].at)) >= 0) idx = i; }
    if(idx === stageListSig) return;
    stageListSig = idx;
    var ul = $('stageList');
    ul.innerHTML = '';
    stages.forEach(function(st){
      var li = document.createElement('li');
      if(bnCmp(state.run.flowers || BN_ZERO, bnFromNumber(st.at)) >= 0){
        var b = document.createElement('b');
        b.textContent = named(st.name);
        li.appendChild(b);
        li.appendChild(document.createTextNode(' ― 花 ' + st.at + ' 輪 到達'));
      }else{
        li.className = 'locked';
        li.textContent = named(st.name) + ' ― 花 ' + st.at + ' 輪で開く';
      }
      ul.appendChild(li);
    });
  }

