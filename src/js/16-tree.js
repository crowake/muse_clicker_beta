"use strict";
  /* ---- Primal mastery tree （原初掌握）: the fog map ----
     The unified second-layer tree (alpha.87): the old list-form
     mystery tree (MTREE) and this map's placeholder skeleton
     (PTREE) were merged into ONE map (PRIMAL) with ONE ownership
     map (state.primal). The layout is the provisional figure
     draft (alpha.93, PRIMAL_LAYOUT in 04-defs-trees.js) — the
     map's real structure is a design-phase question.
     The card appears once the place itself is known: after the
     discovery (stats.primalDiscovered), after the first ceiling
     reach, while holding the mystery currency, or after the
     break — the union of the two old panels' gates, so nobody
     who could see either panel loses the door.
     Visibility rules (2026-11-29, kept):
     - Until the limit break, only the entry node is drawn; the
       rest of the map is fog, no silhouettes. (The old code keyed
       this on the entry's ownership; the break is the same event
       on the entry road and the correct key for saves that broke
       through the old mystery-tree road, whose owners must still
       see their 原初の芽.)
     - After that, visibility is measured from the LIFETIME total
       (stats.mysteryTotal), never the balance, so spending can
       never shrink the view: each node's cheapest prerequisite
       path cost (its own cost included) defines the frontier,
       and a node is visible when it lies within graph distance 2
       of a frontier node or an owned node (alpha.98: the
       real-design shape narrowed the reach from 3 to 2).
     - Past that reach, LARGE nodes only may show as an AURA: a
       faint glow above the fog at the landmark's position, with
       no glyph, no name, nothing buyable. Per direction, only
       the nearest still-unowned large node shows one — the
       larges of that direction nearer the entry must all be
       owned first — so each large taken advances the aura
       horizon one landmark further (alpha.98). The automation
       hub is its own direction's first large, so its aura
       stands from the moment of the break, as designed.
     - A visible node whose prerequisites are not met is
       not rendered at all (alpha.93): the black fog mask (see
       rebuildPrimalFog) covers everything outside its clearings,
       and neither the node layer nor the mask may carry a marker
       at a hidden node's position — its name, effect, cost and
       even its location appear NOWHERE in the DOM.
     - A node whose prerequisites are met shows everything and
       can be bought. "Met" follows the tree's declared mode
       (alpha.106): this tree is OR (PRIMAL_REQ_MODE — any one
       prerequisite owned), the root tree is AND (TREE_REQ_MODE
       — all of them); the judgment itself is the shared reqsMet
       in 04-defs-trees.js. Repeatable
       (level) nodes follow the same rules; owning one means
       level >= 1, and further levels are bought one at a time
       from the same detail panel. */
  function ptreeDiscovered(){ return !!(state.stats && state.stats.primalDiscovered); }
  function primalCardRevealed(){
    return ptreeDiscovered() || (state.stats && (state.stats.caps || 0) > 0) || (state.mystery || 0) > 0 || !!state.limitBroken;
  }
  function ptreeOwned(id){ return !!(state.primal && state.primal[id]); }
  function ptreeCurrencyLabel(){ return state.limitBroken ? '原初の核' : '？？？'; }
  function ptreeFxText(n){
    var parts = [];
    if(n.log) parts.push('生産対数 +' + n.log);
    if(n.mult) parts.push('全生産 ×' + n.mult);
    if(n.repeat){
      var lv = primalLevel(n.id);
      var cur = repeatEffectAt(n, lv), nxt = repeatEffectAt(n, lv + 1);
      parts.push('全生産の対数 現在 +' + fmtFxNum(cur) + (repeatCapped(n) ? '（上限）' : ' → 次のレベル +' + fmtFxNum(nxt)));
    }
    return parts.join('・');
  }
  function fmtFxNum(v){ return String(Math.round(v * 1000) / 1000); }
  function repeatCapped(n){ return !!(n.repeat && n.repeat.maxLevel && primalLevel(n.id) >= n.repeat.maxLevel); }
  /* The road cost from the entry, own cost included — the fog's
     frontier measure. The road a node demands follows its
     declared prerequisite mode (alpha.106, PRIMAL_REQ_MODE):
     under OR it is the CHEAPEST single route (the road set is
     the cheapest prerequisite's road, plus the node itself);
     under AND it is every prerequisite's road at once (the set
     union, shared ancestors counted once). With the current
     shape's single-prerequisite chains both readings coincide
     with the historical cheapest-path numbers. */
  function ptreePathCost(id){
    var memo = {};
    function road(nid){
      if(memo[nid]) return memo[nid];
      var n = PRIMAL_BY_ID[nid];
      if(!n) return null;
      var set = {};
      set[nid] = 1;
      memo[nid] = set; /* set before expanding: a cyclic def would
                          read the partial road instead of looping */
      if(n.req.length){
        if(reqModeOf(n, PRIMAL_REQ_MODE) === 'or'){
          var best = null, bestCost = Infinity;
          n.req.forEach(function(r){
            var rs = road(r);
            if(!rs) return;
            var c = 0;
            for(var k in rs) c += PRIMAL_BY_ID[k].cost;
            if(c < bestCost){ bestCost = c; best = rs; }
          });
          if(best) for(var k2 in best) set[k2] = 1;
        }else{
          n.req.forEach(function(r){
            var rs = road(r);
            if(rs) for(var k in rs) set[k] = 1;
          });
        }
      }
      return set;
    }
    var rs = road(id);
    if(!rs) return Infinity;
    var total = 0;
    for(var k in rs) total += PRIMAL_BY_ID[k].cost;
    return total;
  }
  function ptreeNeighbors(id){
    var out = [];
    var n = PRIMAL_BY_ID[id];
    if(n) n.req.forEach(function(r){ out.push(r); });
    PRIMAL.forEach(function(m){ if(m.req.indexOf(id) >= 0) out.push(m.id); });
    return out;
  }
  function ptreeVisibleSet(){
    var vis = {};
    if(!state.limitBroken){ vis['ptree_entry'] = 1; return vis; }
    var total = (state.stats && state.stats.mysteryTotal) || 0;
    var dist = {}, queue = [];
    PRIMAL.forEach(function(n){
      if(ptreeOwned(n.id) || ptreePathCost(n.id) <= total){ dist[n.id] = 0; queue.push(n.id); }
    });
    while(queue.length){
      var cur = queue.shift();
      if(dist[cur] >= 2) continue;
      ptreeNeighbors(cur).forEach(function(nb){
        if(dist[nb] == null){ dist[nb] = dist[cur] + 1; queue.push(nb); }
      });
    }
    for(var id in dist) vis[id] = 1;
    return vis;
  }
  /* Hop distance from the entry over the prerequisite graph
     (children direction), for the aura rule below. */
  var ptreeHopMemo = null;
  function ptreeHopDist(){
    if(ptreeHopMemo) return ptreeHopMemo;
    var dist = { ptree_entry: 0 }, queue = ['ptree_entry'];
    while(queue.length){
      var cur = queue.shift();
      PRIMAL.forEach(function(m){
        if(m.req.indexOf(cur) >= 0 && dist[m.id] == null){ dist[m.id] = dist[cur] + 1; queue.push(m.id); }
      });
    }
    ptreeHopMemo = dist;
    return dist;
  }
  /* The aura set (alpha.98): unowned LARGE nodes outside the
     visible set whose direction has no nearer unowned large —
     the lighthouse rule from the design notes. Grouping is by
     the node's `dir` (04-defs-trees.js): within a direction the
     larges form a route from the entry outward, and only the
     first unowned one glows. Cross-direction prerequisites do
     not block an aura (the automation hub's road runs through
     the breeding hub, yet the automation direction's first
     large is the automation hub itself — its aura is the
     landmark the design wants standing from the break). */
  function ptreeAuraSet(){
    var aura = {};
    if(!state.limitBroken) return aura;
    var vis = ptreeVisibleSet();
    var hop = ptreeHopDist();
    PRIMAL.forEach(function(n){
      if(n.size !== 'L' || ptreeOwned(n.id) || vis[n.id]) return;
      var blocked = false;
      for(var i = 0; i < PRIMAL.length; i++){
        var m = PRIMAL[i];
        if(m === n || m.size !== 'L' || m.dir !== n.dir) continue;
        if(!ptreeOwned(m.id) && (hop[m.id] || 0) < (hop[n.id] || 0)){ blocked = true; break; }
      }
      if(!blocked) aura[n.id] = 1;
    });
    return aura;
  }
  function ptreeDispState(n){
    if(ptreeOwned(n.id)) return 'owned';
    if(!reqsMet(n, PRIMAL_REQ_MODE, function(r){ return ptreeOwned(r); })) return 'fogged';
    return (state.mystery || 0) >= n.cost ? 'ready' : 'short';
  }
  /* ---- Black fog (alpha.93): one mask layer over the tree ----
     The fog is a single canvas the size of the world, laid OVER
     the map (nodes included): a near-opaque black grain field
     with the revealed region punched out of it. The punch is the
     union of soft circular gradients centred on every node of
     the visible set (ptreeVisibleSet — the lifetime-total rule
     above, unchanged); adjacent circles overlap far past their
     rims, so the union reads as one organic clearing, never as
     per-node discs. Nodes the fog still hides are not rendered
     at all (renderPtree skips the 'fogged' state), and the mask
     itself carries no marker at any hidden node's position —
     past the clearing's edge there is only grain. (The old
     per-node silhouette discs were shadows, not fog: they told
     the player something was there. あけ, 2026-12-02.)
     The radius (215) reaches about one node spacing past each
     visible node: the visible SET is what the distance-2 rule
     decides; the radius only softens its boundary by roughly one
     step, so the clearing's edge breathes a little beyond the
     outermost visible node instead of tracing it. The aura
     landmarks (ptreeAuraSet) are NOT part of this mask: they are
     a separate layer of faint glows laid OVER the fog
     (renderPtree), so the fog itself still carries no position
     information — the glow is the landmark's own light, by
     design, not a hole in the fog.
     Rebuilds happen ONLY when the pane opens and when a node is
     bought (the call sites in openPtree / buyPtreeNode /
     buyPrimalRepeat) — never per frame, never on pan / zoom:
     the canvas rides the world's transform like everything
     else in it. */
  var PRIMAL_FOG_R = 215;
  /* alpha.98: the mask is RASTERISED at reduced scale (the
     canvas element is stretched to the world by CSS). The
     3000x3000 world made a full-scale mask a 9M-pixel bitmap
     whose compositing cost showed up while panning (measured in
     the software-rendered harness: pan FPS 45 with the
     full-scale mask vs 55 with it hidden, static FPS 60 either
     way); at 0.4 scale the bitmap is 1.44M pixels — well under
     the provisional layout's 3.5M — and the fog's soft gradients
     and grain (hundreds of world units across) lose nothing the
     eye can catch. All drawing below stays in world coordinates
     via the context transform. */
  var PRIMAL_FOG_SCALE = 0.4;
  var primalFogCanvas = null, primalFogGrain = null;
  function primalFogGrainPattern(ctx){
    if(!primalFogGrain){
      primalFogGrain = document.createElement('canvas');
      primalFogGrain.width = 512; primalFogGrain.height = 512;
      var g = primalFogGrain.getContext('2d');
      g.fillStyle = '#060806'; g.fillRect(0, 0, 512, 512);
      /* soft blotches first, so the field is not flat. Every mark
         is drawn at all nine wrap offsets, which makes the tile
         seamless — a repeating pattern whose edges show as a grid
         is exactly the tile-seam failure this fog replaces. */
      var seed = 987654321;
      function rnd(){ seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
      var WRAP = [-512, 0, 512];
      /* alpha.111: more, smaller, softer blotches. The old mix
         (110 blotches, light ones at 0.10 with radii to 140) let
         a few big pale clouds dominate the tile, and at small
         zooms their repetition read as wallpaper — visible now
         that the same grain also fields the view outside the
         world. No single blotch should be recognisable enough
         to spot its own repeat. */
      for(var j = 0; j < 190; j++){
        var bx = rnd() * 512, by = rnd() * 512, br = 22 + rnd() * 78;
        var bc = rnd() < 0.55 ? 'rgba(0,0,0,0.26)' : 'rgba(158,168,158,0.06)';
        for(var wx = 0; wx < 3; wx++) for(var wy = 0; wy < 3; wy++){
          var bg = g.createRadialGradient(bx + WRAP[wx], by + WRAP[wy], 0, bx + WRAP[wx], by + WRAP[wy], br);
          bg.addColorStop(0, bc);
          bg.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = bg;
          g.beginPath(); g.arc(bx + WRAP[wx], by + WRAP[wy], br, 0, 6.2832); g.fill();
        }
      }
      /* deterministic speckle (seeded, so the grain is identical
         on every rebuild — no shimmering between purchases) */
      for(var i = 0; i < 16000; i++){
        var v = rnd();
        g.fillStyle = v < 0.72 ? 'rgba(0,0,0,' + (0.12 + rnd() * 0.25) + ')'
          : 'rgba(168,178,168,' + (0.04 + rnd() * 0.09) + ')';
        var sx = Math.floor(rnd() * 512), sy = Math.floor(rnd() * 512), sw = 1 + Math.floor(rnd() * 2);
        for(var px = 0; px < 3; px++) for(var py = 0; py < 3; py++){
          g.fillRect(sx + WRAP[px], sy + WRAP[py], sw, sw);
        }
      }
    }
    return ctx.createPattern(primalFogGrain, 'repeat');
  }
  function rebuildPrimalFog(){
    var fog = $('ptreeFog');
    if(!fog) return;
    drawPrimalGhost(); /* alpha.111: the motif under the fog, painted once */
    syncPtreeViewGrain(); /* alpha.111: the same grain beyond the world's edge */
    if(!primalFogCanvas){
      primalFogCanvas = document.createElement('canvas');
      primalFogCanvas.className = 'ptree-fog-mask';
      primalFogCanvas.width = Math.round(PRIMAL_WORLD.w * PRIMAL_FOG_SCALE);
      primalFogCanvas.height = Math.round(PRIMAL_WORLD.h * PRIMAL_FOG_SCALE);
      primalFogCanvas.setAttribute('aria-hidden', 'true');
      fog.appendChild(primalFogCanvas);
    }
    var ctx = primalFogCanvas.getContext('2d');
    ctx.setTransform(PRIMAL_FOG_SCALE, 0, 0, PRIMAL_FOG_SCALE, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, PRIMAL_WORLD.w, PRIMAL_WORLD.h);
    ctx.fillStyle = 'rgba(4,6,5,0.985)';
    ctx.fillRect(0, 0, PRIMAL_WORLD.w, PRIMAL_WORLD.h);
    ctx.fillStyle = primalFogGrainPattern(ctx);
    ctx.fillRect(0, 0, PRIMAL_WORLD.w, PRIMAL_WORLD.h);
    ctx.globalCompositeOperation = 'destination-out';
    var vis = ptreeVisibleSet();
    PRIMAL.forEach(function(n){
      if(!vis[n.id]) return;
      var p = PRIMAL_POS[n.id];
      if(!p) return;
      var gr = ctx.createRadialGradient(p.x, p.y, 30, p.x, p.y, PRIMAL_FOG_R);
      gr.addColorStop(0, 'rgba(0,0,0,1)');
      gr.addColorStop(0.55, 'rgba(0,0,0,0.97)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(p.x, p.y, PRIMAL_FOG_R, 0, 6.2832); ctx.fill();
    });
    ctx.globalCompositeOperation = 'source-over';
  }
  /* ---- Ghost motif + beyond-the-edge grain (alpha.111,
     presentation only) ----
     Two pieces close the provisional look without touching any
     state or rule:
     (1) The inverted tree's ghost: a procedurally drawn tree
     hanging from the top of the world, painted ONCE onto the
     #ptreeGhost canvas under the links. It is a motif, not the
     map — its branches follow no node and mark no position —
     and the fog mask (z 3) lies over it like everything else,
     so it reads only where the fog has cleared, faint and
     ominous as designed （薄っすら）. Seeded, so it is the same
     tree on every visit.
     (2) The view outside the world wears the fog's own grain:
     #ptreeView gets the grain tile as its background, with the
     tile's size and phase driven by the pan transform (see
     syncPtreeViewGrain), so the grain plane is CONTINUOUS
     across the world's edge — panning to any edge no longer
     finds the textured field ending against flat black. */
  var primalGhostDrawn = false;
  function drawPrimalGhost(){
    if(primalGhostDrawn) return;
    var cv = $('ptreeGhost');
    if(!cv) return;
    primalGhostDrawn = true;
    var g = cv.getContext('2d');
    if(!g) return;
    var SC = cv.width / PRIMAL_WORLD.w; /* canvas is 750px for the 3000 world */
    g.setTransform(SC, 0, 0, SC, 0, 0);
    g.clearRect(0, 0, PRIMAL_WORLD.w, PRIMAL_WORLD.h);
    var seed = 20261202;
    function rnd(){ seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
    /* a breath of light behind the crown, so the branches have
       something to be silhouetted against */
    var glow = g.createRadialGradient(1500, 1250, 60, 1500, 1250, 1450);
    glow.addColorStop(0, 'rgba(176,190,164,0.04)');
    glow.addColorStop(1, 'rgba(176,190,164,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, PRIMAL_WORLD.w, PRIMAL_WORLD.h);
    /* The strokes are kept VERY faint (core alpha at most ~0.06):
       the motif must read as 薄っすら — a first full-strength
       pass (alpha ~0.13, depth 9) rendered as a dense web that
       covered the map, nothing like a ghost. Density, width and
       spread were all cut with it, and the crown's angles are
       pulled gently back toward straight-down so the silhouette
       stays a tree's, not a dandelion's. */
    function segment(x, y, ang, len, wdt, depth, down){
      var bend = (rnd() - 0.5) * 0.3;
      var mx = x + Math.cos(ang + bend) * len * 0.55, my = y + Math.sin(ang + bend) * len * 0.55;
      var ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
      var a = 0.016 + 0.04 * (depth / 8);
      g.lineCap = 'round';
      g.strokeStyle = 'rgba(198,210,190,' + (a * 0.3) + ')';
      g.lineWidth = wdt * 2.4;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
      g.strokeStyle = 'rgba(206,216,196,' + a + ')';
      g.lineWidth = wdt;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
      if(depth <= 0 || len < 16) return;
      var kids = depth > 4 ? 2 : (rnd() < 0.6 ? 2 : 3);
      for(var i = 0; i < kids; i++){
        var spread = (i - (kids - 1) / 2) * (0.24 + rnd() * 0.22) + (rnd() - 0.5) * 0.12;
        var na = ang + spread;
        if(down) na += (Math.PI / 2 - na) * 0.10; /* gravity: stay a tree */
        segment(ex, ey, na, len * (0.7 + rnd() * 0.13), Math.max(0.7, wdt * 0.6), depth - 1, down);
      }
      if(depth >= 3 && rnd() < 0.25) segment(ex, ey, ang + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.25), len * 0.42, Math.max(0.6, wdt * 0.45), depth - 2, down);
    }
    /* the crown grows DOWNWARD from a root flare near the top —
       the inverted tree. Main limbs first, then the upward
       rootlets that betray the inversion (their origins fanned
       a little so the strokes do not stack at one point). */
    segment(1500, 150, Math.PI / 2, 380, 15, 8, true);
    segment(1478, 150, Math.PI / 2 - 0.34, 300, 9.5, 7, true);
    segment(1522, 150, Math.PI / 2 + 0.34, 300, 9.5, 7, true);
    for(var r = 0; r < 7; r++){
      var ra = -Math.PI / 2 + (r - 3) * 0.3 + (rnd() - 0.5) * 0.12;
      segment(1500 + (r - 3) * 16, 152, ra, 100 + rnd() * 140, 3.6, 3, false);
    }
    /* spores / motes drifting in the lower crown */
    for(var d = 0; d < 150; d++){
      var dx = 300 + rnd() * 2400, dy = 1000 + rnd() * 1750;
      g.fillStyle = 'rgba(200,212,192,' + (0.02 + rnd() * 0.028) + ')';
      g.beginPath(); g.arc(dx, dy, 1.6 + rnd() * 3.2, 0, 6.2832); g.fill();
    }
    /* alpha.156: ominous vines creeping in from the world's
       edges — background complexity (Ake: the pane's backdrop
       needs more than a flat dark). Pure decoration on the
       ghost layer: the walks are seeded, hug the outer field
       and stop short of the centre clearing, and they follow
       no node, road or direction — they carry no information,
       exactly like the fog. Each strand is a tapering random
       walk with a near-black body and a sickly rim of light on
       one side, with small tendrils splitting off as it goes. */
    function creepVine(x, y, ang){
      var wdt = 9 + rnd() * 5;
      var steps = 7 + Math.floor(rnd() * 6);
      for(var s2 = 0; s2 < steps; s2++){
        var len = 90 + rnd() * 80;
        var bend = (rnd() - 0.5) * 0.55;
        var mx = x + Math.cos(ang + bend) * len * 0.5, my = y + Math.sin(ang + bend) * len * 0.5;
        var ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
        g.lineCap = 'round';
        g.strokeStyle = 'rgba(110,132,84,0.07)';
        g.lineWidth = wdt + 2.5;
        g.beginPath(); g.moveTo(x + 3, y + 4); g.quadraticCurveTo(mx + 3, my + 4, ex + 3, ey + 4); g.stroke();
        g.strokeStyle = 'rgba(5,9,5,0.5)';
        g.lineWidth = wdt;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx, my, ex, ey); g.stroke();
        if(rnd() < 0.4){
          var ta = ang + (rnd() < 0.5 ? -1 : 1) * (0.6 + rnd() * 0.5);
          var tl = len * (0.3 + rnd() * 0.3);
          g.strokeStyle = 'rgba(5,9,5,0.42)';
          g.lineWidth = Math.max(1.4, wdt * 0.4);
          g.beginPath(); g.moveTo(ex, ey);
          g.quadraticCurveTo(ex + Math.cos(ta + 0.3) * tl * 0.5, ey + Math.sin(ta + 0.3) * tl * 0.5, ex + Math.cos(ta) * tl, ey + Math.sin(ta) * tl); g.stroke();
        }
        x = ex; y = ey; wdt = Math.max(1.6, wdt * 0.82);
        ang += (rnd() - 0.5) * 0.7 + (Math.atan2(1500 - y, 1500 - x) - ang) * 0.08;
        var dc = Math.hypot(x - 1500, y - 1500);
        if(dc < 560) break; /* never crowd the entry clearing */
        if(x < -40 || x > 3040 || y < -40 || y > 3040) break;
      }
    }
    for(var v = 0; v < 16; v++){
      var edge = v % 4, t = rnd();
      if(edge === 0) creepVine(t * 3000, 3010, -Math.PI / 2 + (rnd() - 0.5) * 0.8);
      else if(edge === 1) creepVine(t * 3000, -10, Math.PI / 2 + (rnd() - 0.5) * 0.8);
      else if(edge === 2) creepVine(-10, t * 3000, 0 + (rnd() - 0.5) * 0.8);
      else creepVine(3010, t * 3000, Math.PI + (rnd() - 0.5) * 0.8);
    }
  }
  var primalViewGrainSet = false;
  function syncPtreeViewGrain(){
    if(!ptreeViewEl) return;
    if(!primalViewGrainSet){
      var probe = document.createElement('canvas').getContext('2d');
      primalFogGrainPattern(probe); /* ensures the tile exists */
      if(primalFogGrain){
        try{ ptreeViewEl.style.backgroundImage = 'url("' + primalFogGrain.toDataURL() + '")'; }catch(e){}
        ptreeViewEl.style.backgroundColor = '#050605';
        primalViewGrainSet = true;
      }
    }
    if(!primalViewGrainSet) return;
    /* the fog's grain plane is anchored at the world origin with
       a tile the size of the grain canvas; giving the view's
       background the same tile at the pan scale, offset by the
       pan itself, makes the plane continuous across the world's
       edge */
    var t = Math.round(primalFogGrain.width * ptreePan.s * 10) / 10;
    ptreeViewEl.style.backgroundSize = t + 'px ' + t + 'px';
    ptreeViewEl.style.backgroundPosition = ptreePan.x + 'px ' + ptreePan.y + 'px';
  }
  function renderPtreeCard(){
    var card = $('ptreeCard');
    if(!card) return;
    var show = primalCardRevealed();
    card.style.display = show ? '' : 'none';
    if(!show) return;
    var title = state.limitBroken ? '原初掌握' : '？？？';
    notifyNew('ptree:card', title);
    if($('ptreeTitle').textContent !== title) $('ptreeTitle').textContent = title;
    var sc = $('ptreeScreen');
    if(sc) sc.setAttribute('aria-label', title);
    if($('ptreeScreenTitle').textContent !== title) $('ptreeScreenTitle').textContent = title;
    var label = ptreeCurrencyLabel();
    $('ptreeNote').innerHTML = state.limitBroken
      ? '靄の向こうに広がるツリー。所持：<b>' + label + ' ' + fmt(state.mystery || 0) + ' 個</b>'
      : '……いつから、ここにあったのだろう。靄の中で、何かがひとつだけ、うっすらと見える。所持：<b>' + label + ' ' + fmt(state.mystery || 0) + ' 個</b>';
    $('ptreeCores').textContent = label + ' ' + fmt(state.mystery || 0) + ' 個';
  }
  var selectedPtree = null;
  var lastPtreeSig = '';
  function renderPtree(){
    if(!primalCardRevealed()) return;
    /* alpha.93: the fog mask is NOT rebuilt here — it is rebuilt
       only when the pane opens and when a node is bought (see
       rebuildPrimalFog). This render pass touches nodes / links
       only, and the canvas inside #ptreeFog survives it. */
    if(ptreeWorldEl){
      ptreeWorldEl.style.width = PRIMAL_WORLD.w + 'px';
      ptreeWorldEl.style.height = PRIMAL_WORLD.h + 'px';
    }
    var vis = ptreeVisibleSet();
    var sigParts = [String(state.mystery || 0), String((state.stats && state.stats.mysteryTotal) || 0), String(selectedPtree || ''), state.limitBroken ? 'B' : 'H'];
    PRIMAL.forEach(function(n){ sigParts.push(n.id + (ptreeOwned(n.id) ? ':1' : ':0') + (n.repeat ? ':' + primalLevel(n.id) : '') + (vis[n.id] ? 'v' : '')); });
    var sig = sigParts.join('|');
    var nodesBox = $('ptreeNodes');
    if(!nodesBox) return;
    if(sig === lastPtreeSig && nodesBox.children.length){ updatePtreeDetail(); return; }
    lastPtreeSig = sig;
    renderPtreeCard();
    if(!selectedPtree || !PRIMAL_BY_ID[selectedPtree] || !vis[selectedPtree]){
      selectedPtree = 'ptree_entry';
      for(var i = 0; i < PRIMAL.length; i++){
        var cand = PRIMAL[i];
        if(vis[cand.id] && !ptreeOwned(cand.id) && ptreeDispState(cand) !== 'fogged'){ selectedPtree = cand.id; break; }
      }
    }
    /* A node is RENDERED only when the fog has lifted from it:
       visible AND (owned or prerequisites met). A link is drawn
       only between two rendered nodes — a line ending in the fog
       would point at a hidden node's position. */
    function ptreeRendered(n){ return !!(vis[n.id] && ptreeDispState(n) !== 'fogged'); }
    var links = $('ptreeLinks');
    links.innerHTML = '';
    PRIMAL.forEach(function(n){
      if(!ptreeRendered(n)) return;
      n.req.forEach(function(r){
        if(!ptreeRendered(PRIMAL_BY_ID[r])) return;
        var a = PRIMAL_POS[n.id], b = PRIMAL_POS[r];
        if(!a || !b) return;
        var line = document.createElementNS(SVGNS, 'line');
        line.setAttribute('x1', a.x); line.setAttribute('y1', a.y);
        line.setAttribute('x2', b.x); line.setAttribute('y2', b.y);
        if(ptreeOwned(n.id) && ptreeOwned(r)) line.setAttribute('class', 'on');
        else if(ptreeOwned(r)) line.setAttribute('class', 'avail');
        links.appendChild(line);
      });
    });
    nodesBox.innerHTML = '';
    PRIMAL.forEach(function(n){
      if(!ptreeRendered(n)) return;
      var p = PRIMAL_POS[n.id];
      if(!p) return;
      var st = ptreeDispState(n);
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('data-id', n.id);
      b.style.left = p.x + 'px';
      b.style.top = p.y + 'px';
      var g = document.createElement('span');
      g.className = 'tglyph';
      /* size is presentation only (alpha.93): sz-l / sz-m / sz-s
         scale the glyph, the hit area and the label in the
         primal CSS; an unsized node renders as sz-m. */
      b.className = 'tnode ' + st + ' sz-' + (n.size ? n.size.toLowerCase() : 'm') + ' dir-' + (n.dir || 'primal') + (n.id === 'ptree_entry' ? ' key' : '') + (n.id === selectedPtree ? ' sel' : '');
      b.setAttribute('aria-label', n.name);
      g.textContent = PRIMAL_GLYPH[n.id] || '✦';
      var l = document.createElement('span');
      l.className = 'tlabel';
      l.textContent = n.name + (n.repeat && primalLevel(n.id) > 0 ? ' Lv.' + primalLevel(n.id) : '');
      b.appendChild(g); b.appendChild(l);
      (function(id){ b.addEventListener('click', function(){
        if(ptreeSuppressClick){
          ptreeSuppressClick = false;
          if(Date.now() - ptreeDragEndAt < 350) return;
        }
        selectPtreeNode(id);
      }); })(n.id);
      nodesBox.appendChild(b);
    });
    /* Aura landmarks (alpha.98): faint glows over the fog at the
       positions of the nearest unowned large node of each
       direction (ptreeAuraSet). A glow is all they are — no
       glyph, no label, no button, nothing to select — the
       目玉 landmarks hazily visible in the far fog. Rebuilt
       with the node layer (same signature gate). */
    var auraBox = $('ptreeAura');
    if(auraBox){
      var aura = ptreeAuraSet();
      auraBox.innerHTML = '';
      PRIMAL.forEach(function(n){
        if(!aura[n.id]) return;
        var p = PRIMAL_POS[n.id];
        if(!p) return;
        var g = document.createElement('div');
        g.className = 'paura';
        g.style.left = p.x + 'px';
        g.style.top = p.y + 'px';
        g.setAttribute('aria-hidden', 'true');
        auraBox.appendChild(g);
      });
    }
    updatePtreeDetail();
  }
  function selectPtreeNode(id){
    if(!PRIMAL_BY_ID[id]) return;
    selectedPtree = id;
    var nodes = $('ptreeNodes');
    if(nodes){
      for(var i = 0; i < nodes.children.length; i++){
        nodes.children[i].classList.toggle('sel', nodes.children[i].getAttribute('data-id') === id);
      }
    }
    updatePtreeDetail();
  }
  function updatePtreeDetail(){
    var n = selectedPtree ? PRIMAL_BY_ID[selectedPtree] : null;
    if(!n) return;
    var glyph = $('ptdGlyph'), nameEl = $('ptdName'), costEl = $('ptdCost'),
        descEl = $('ptdDesc'), reqEl = $('ptdReq'), btn = $('ptreeBuyBtn');
    if(ptreeDispState(n) === 'fogged'){
      glyph.textContent = '？';
      glyph.classList.add('cannot');
      nameEl.textContent = '靄の向こうに、何かある';
      costEl.style.display = 'none';
      descEl.style.display = 'none';
      reqEl.style.display = 'none';
      btn.style.display = 'none';
      return;
    }
    glyph.textContent = PRIMAL_GLYPH[n.id] || '✦';
    glyph.classList.remove('cannot');
    costEl.style.display = '';
    descEl.style.display = '';
    reqEl.style.display = '';
    btn.style.display = '';
    var label = ptreeCurrencyLabel();
    var fx = ptreeFxText(n);
    descEl.textContent = named(n.desc) + (fx ? '（効果：' + fx + '）' : '');
    if(!n.req.length){
      reqEl.innerHTML = '前提ノード：なし';
    }else{
      reqEl.innerHTML = '前提ノード：' + n.req.map(function(r){
        return '<b>' + named(PRIMAL_BY_ID[r].name) + '</b>' + (ptreeOwned(r) ? '（解放済み）' : '（未解放）');
      }).join(' ・ ');
    }
    btn.classList.remove('done');
    if(n.repeat){
      /* repeatable (level) node: the panel prices the NEXT level
         and the button buys exactly one level per tap */
      var lv = primalLevel(n.id);
      nameEl.textContent = named(n.name) + '（Lv.' + lv + (n.repeat.maxLevel ? '／上限 ' + n.repeat.maxLevel : '') + '）';
      if(repeatCapped(n)){
        costEl.textContent = 'レベル上限に到達しているわ（所持 ' + fmt(state.mystery || 0) + ' 個）';
        btn.textContent = '上限到達'; btn.disabled = true; btn.classList.add('done'); glyph.classList.remove('cannot');
      }else{
        var nc = repeatCostAt(n, lv);
        costEl.textContent = '次のレベル：' + label + ' ' + fmt(nc) + ' 個（所持 ' + fmt(state.mystery || 0) + ' 個）';
        if((state.mystery || 0) >= nc){ btn.textContent = label + ' ' + fmt(nc) + (lv > 0 ? ' でレベルを上げる' : ' で解放する'); btn.disabled = false; glyph.classList.remove('cannot'); }
        else { btn.textContent = '購入できない（' + label + ' ' + fmt(nc) + '・あと ' + fmt(nc - (state.mystery || 0)) + ' 個足りない）'; btn.disabled = true; glyph.classList.add('cannot'); }
      }
      return;
    }
    nameEl.textContent = named(n.name);
    costEl.textContent = '価格：' + label + ' ' + fmt(n.cost) + ' 個（所持 ' + fmt(state.mystery || 0) + ' 個）';
    var st = ptreeDispState(n);
    if(st === 'owned'){ btn.textContent = '解放済み'; btn.disabled = true; btn.classList.add('done'); glyph.classList.remove('cannot'); }
    else if(st === 'ready'){ btn.textContent = label + ' ' + fmt(n.cost) + ' で解放する'; btn.disabled = false; glyph.classList.remove('cannot'); }
    else { btn.textContent = '購入できない（' + label + ' ' + fmt(n.cost) + '・あと ' + fmt(n.cost - (state.mystery || 0)) + ' 個足りない）'; btn.disabled = true; glyph.classList.add('cannot'); }
  }
  $('ptreeBuyBtn').addEventListener('click', function(){
    var n = selectedPtree ? PRIMAL_BY_ID[selectedPtree] : null;
    if(n) buyPtreeNode(n);
  });
  function buyPtreeNode(n){
    if(n.repeat){ buyPrimalRepeat(n); return; }
    if(!state.primal) state.primal = {};
    if(state.primal[n.id]) return;
    if(!reqsMet(n, PRIMAL_REQ_MODE, function(r){ return state.primal[r]; })) return;
    if((state.mystery || 0) < n.cost) return;
    state.mystery -= n.cost;
    state.primal[n.id] = true;
    grantPrimalPts(n); /* alpha.108: masked affinity points, if the node declares any */
    if(n.id === 'ptree_entry' && !state.limitBroken){
      /* the limit break itself: the existing flag is the single
         source of truth, so the post-e250 blessing seal (which
         reads !state.limitBroken) lifts with this purchase. A
         save that already broke through the old mystery-tree
         road buys the entry as an ordinary node instead — the
         ceremony does not repeat. */
      state.limitBroken = true;
      critCharge = 0;
      critT = 0;
      frame.classList.remove('critical'); frame.classList.remove('crit-warm'); frame.classList.remove('crit-hot');
      document.body.classList.remove('critical-mode'); document.body.classList.remove('crit-warm-mode'); document.body.classList.remove('crit-hot-mode');
      say('……開いてしまったわね。もう、戻れない場所よ。でも——靄の向こうが、少しだけ見えるようになった。');
      toast('<b>限界突破</b>', 'ntMilestone');
    }else{
      say('原初掌握「' + n.name + '」が開いたわ。');
      announceUnlock('tree', n.name);
    }
    fanfare();
    refresh();
    saveGame(true);
    rebuildPrimalFog(); /* alpha.93: purchase is one of the two fog rebuild timings */
  }
  /* Repeatable nodes buy ONE level per tap (the standard's rule:
     no bulk levelling). Level 1 is also the ownership grant —
     prerequisites, visibility and the fog all key on it. */
  function buyPrimalRepeat(n){
    if(!state.primal) state.primal = {};
    if(!state.primalLv) state.primalLv = {};
    if(!reqsMet(n, PRIMAL_REQ_MODE, function(r){ return state.primal[r]; })) return;
    var lv = primalLevel(n.id);
    if(n.repeat.maxLevel && lv >= n.repeat.maxLevel) return;
    var cost = repeatCostAt(n, lv);
    if((state.mystery || 0) < cost) return;
    state.mystery -= cost;
    state.primalLv[n.id] = lv + 1;
    grantPrimalPts(n); /* alpha.108: masked affinity points, per level bought */
    if(lv === 0){
      state.primal[n.id] = true;
      say('原初掌握「' + n.name + '」が開いたわ。');
      announceUnlock('tree', n.name);
      fanfare();
    }else{
      say('「' + n.name + '」が Lv.' + (lv + 1) + ' に育ったわ。');
    }
    refresh();
    saveGame(true);
    rebuildPrimalFog(); /* alpha.93: purchase is one of the two fog rebuild timings */
  }
  /* ---- ptree screen: pan & zoom, the root tree's wiring in
     miniature (3000x3000 world — see PRIMAL_WORLD — same drag
     dead-zone rules so a tap never turns into a pan) ---- */
  var ptreePan = { x:0, y:0, s:0.6 };
  var ptreeSuppressClick = false;
  var ptreeDragEndAt = 0;
  var ptreeViewEl = $('ptreeView'), ptreeWorldEl = $('ptreeWorld');
  function applyPtreeTransform(){
    if(ptreeWorldEl) ptreeWorldEl.style.transform = 'translate(' + ptreePan.x + 'px,' + ptreePan.y + 'px) scale(' + ptreePan.s + ')';
    syncPtreeViewGrain(); /* alpha.111: keep the beyond-edge grain on the same plane */
  }
  function clampPtreePan(){
    if(!ptreeViewEl) return;
    var vw = ptreeViewEl.clientWidth, vh = ptreeViewEl.clientHeight;
    if(!vw || !vh) return;
    var w = PRIMAL_WORLD.w * ptreePan.s, h = PRIMAL_WORLD.h * ptreePan.s, m = 120;
    if(w <= vw) ptreePan.x = (vw - w) / 2;
    else ptreePan.x = Math.min(m, Math.max(vw - w - m, ptreePan.x));
    if(h <= vh) ptreePan.y = (vh - h) / 2;
    else ptreePan.y = Math.min(m, Math.max(vh - h - m, ptreePan.y));
  }
  function centerPtreeOn(cx, cy){
    if(!ptreeViewEl) return;
    ptreePan.x = ptreeViewEl.clientWidth / 2 - cx * ptreePan.s;
    ptreePan.y = ptreeViewEl.clientHeight / 2 - cy * ptreePan.s;
    clampPtreePan(); applyPtreeTransform();
  }
  function zoomPtree(f){
    if(!ptreeViewEl) return;
    var vw = ptreeViewEl.clientWidth, vh = ptreeViewEl.clientHeight;
    var wx = (vw / 2 - ptreePan.x) / ptreePan.s, wy = (vh / 2 - ptreePan.y) / ptreePan.s;
    ptreePan.s = Math.min(1.4, Math.max(0.3, ptreePan.s * f));
    ptreePan.x = vw / 2 - wx * ptreePan.s;
    ptreePan.y = vh / 2 - wy * ptreePan.s;
    clampPtreePan(); applyPtreeTransform();
  }
  function openPtree(){
    if(!primalCardRevealed()) return;
    var sc = $('ptreeScreen');
    if(!sc) return;
    clearNewsAt('ptree');
    sc.classList.add('open');
    document.body.style.overflow = 'hidden';
    renderPtree();
    rebuildPrimalFog(); /* alpha.93: pane-open is one of the two fog rebuild timings */
    ptreePan.s = Math.max(0.4, Math.min(0.75, ptreeViewEl.clientWidth / 800));
    var ep = PRIMAL_POS.ptree_entry;
    centerPtreeOn(ep.x, ep.y);
  }
  function closePtree(){
    var sc = $('ptreeScreen');
    if(!sc || !sc.classList.contains('open')) return;
    sc.classList.remove('open');
    document.body.style.overflow = '';
  }
  if(ptreeViewEl){
    var pdrag = null;
    ptreeViewEl.addEventListener('pointerdown', function(e){
      ptreeSuppressClick = false;
      pdrag = { x:e.clientX, y:e.clientY, px:ptreePan.x, py:ptreePan.y, moved:0, active:false };
    });
    ptreeViewEl.addEventListener('pointermove', function(e){
      if(!pdrag) return;
      var dx = e.clientX - pdrag.x, dy = e.clientY - pdrag.y;
      pdrag.moved = Math.max(pdrag.moved, Math.abs(dx) + Math.abs(dy));
      if(!pdrag.active){
        if(pdrag.moved <= 8) return;
        pdrag.active = true;
        pdrag.x = e.clientX; pdrag.y = e.clientY;
        pdrag.px = ptreePan.x; pdrag.py = ptreePan.y;
        ptreeViewEl.classList.add('grabbing');
        try{ ptreeViewEl.setPointerCapture(e.pointerId); }catch(err){}
        return;
      }
      ptreePan.x = pdrag.px + (e.clientX - pdrag.x);
      ptreePan.y = pdrag.py + (e.clientY - pdrag.y);
      clampPtreePan(); applyPtreeTransform();
    });
    var endPtreeDrag = function(){
      if(pdrag && pdrag.active && pdrag.moved > 8){
        ptreeSuppressClick = true;
        ptreeDragEndAt = Date.now();
        setTimeout(function(){ ptreeSuppressClick = false; }, 350);
      }
      pdrag = null;
      ptreeViewEl.classList.remove('grabbing');
    };
    ptreeViewEl.addEventListener('pointerup', endPtreeDrag);
    ptreeViewEl.addEventListener('pointercancel', endPtreeDrag);
    ptreeViewEl.addEventListener('click', function(e){
      if(!ptreeSuppressClick) return;
      ptreeSuppressClick = false;
      if(Date.now() - ptreeDragEndAt < 350) e.stopPropagation();
    }, true);
    ptreeViewEl.addEventListener('wheel', function(e){ e.preventDefault(); zoomPtree(e.deltaY < 0 ? 1.12 : 0.9); }, { passive:false });
  }
  var ptreeOpenBtn = $('ptreeOpen');
  if(ptreeOpenBtn) ptreeOpenBtn.addEventListener('click', openPtree);
  var ptreeCloseBtn = $('ptreeClose');
  if(ptreeCloseBtn) ptreeCloseBtn.addEventListener('click', closePtree);
  var ptzInBtn = $('ptzIn'); if(ptzInBtn) ptzInBtn.addEventListener('click', function(){ zoomPtree(1.25); });
  var ptzOutBtn = $('ptzOut'); if(ptzOutBtn) ptzOutBtn.addEventListener('click', function(){ zoomPtree(0.8); });
  var ptzCenterBtn = $('ptzCenter'); if(ptzCenterBtn) ptzCenterBtn.addEventListener('click', function(){ var ep = PRIMAL_POS.ptree_entry; centerPtreeOn(ep.x, ep.y); });
  document.addEventListener('keydown', function(e){
    if(e.key === 'Escape') closePtree();
  });
  /* ---- Radial map tree: nodes sit at fixed coordinates, joined by
     SVG lines to their prerequisites. Tapping a node selects it; the
     detail panel at the bottom of the full-screen tree view shows its
     description, requirements and the purchase button. ---- */
  /* Radial map: the root sits at the centre of a 2400x2400 world and
     eight branches radiate outward — N all-production (with the
     exponent vine curling off it), NE tap, E auto, SE flowers,
     S offline, SW upgrade discount, W blessing discount, NW run-start.
     The world is shown in a full-screen overlay and panned by drag /
     swipe (see the pan & zoom wiring below renderTree).
     Layout pass (legibility): each branch keeps its own fan of the
     map so chains can be followed without untangling crossings —
     the 連動 twig runs north of the tap ray instead of through the
     fruit garden, the fruit sub-branches fan inside the wedge
     between the auto ray and the flower ray (birds ride its far
     south-east edge), the 兆し sub-branches run as three parallel
     columns (出現確率／倍率／効果時間) that no longer cross the
     offline column or the discount ray, 土壌 leaves the time column
     to the south-east, and the exponent vine arcs smoothly over the
     NW instead of zig-zagging. The entwined-root mood is carried by
     the faint decorative root curves behind the links (svg.troots),
     not by the connection lines.
     Layout pass 2 (alpha.134, structural — the 2026-12-05 call
     that the tangles were old-spec placement, not cosmetics):
     heartwood moved south-east, close to BOTH its parents (the
     tap node and the flower node), so its two bridge lines are
     short; the two longest lines in the old map — heartwood
     feeding the two discount chains — are gone entirely, since
     bargain2 / gift2 no longer take heartwood as a prerequisite
     (a definitions change, made in 04-defs-trees.js). The crown
     spine and the exponent vine shifted with heartwood so none
     of their lines crosses the tap ray. The soil chain, which
     used to fold back on itself (deep3 -> deep4 -> deep5
     reversed direction twice), now runs as one smooth arc along
     the bottom and up the east side; the humus twig
     (so_litter / so_decomp — which alpha.133 defined without
     coordinates, so they never reached the map) sits inside
     that arc. The new bee branch fans south of the flower ray
     between the flower spoke and the soil arc, and the bird
     cluster gained the two flock nodes on its west side. Only
     node coordinates changed in THIS pass: ids, names, costs,
     effects and req chains are exactly as the definitions give
     them, so existing saves are untouched. */
  var TREE_POS = {
    root:{x:1200,y:1200},
    heartwood:{x:1270,y:1000}, crown:{x:1150,y:700}, canopy:{x:1160,y:420},
    exp1:{x:1010,y:860}, exp2:{x:880,y:660}, exp3:{x:760,y:470},
    finger:{x:1469,y:931}, finger2:{x:1695,y:705}, finger3:{x:1907,y:493},
    spiritbond:{x:1580,y:1200}, spirit2:{x:1900,y:1200}, spirit3:{x:2200,y:1200},
    eternal:{x:1469,y:1469}, eternal2:{x:1695,y:1695}, eternal3:{x:1907,y:1907},
    sleep:{x:1200,y:1580}, timewalk:{x:1200,y:1900}, timewalk2:{x:1200,y:2200},
    bargain1:{x:931,y:1469}, bargain2:{x:705,y:1695}, bargain3:{x:493,y:1907},
    gift1:{x:820,y:1200}, gift2:{x:500,y:1200}, gift3:{x:200,y:1200},
    herald:{x:931,y:931}, herald2:{x:705,y:705}, herald3:{x:493,y:493},
    canopy2:{x:1170,y:150}, exp4:{x:590,y:320}, exp5:{x:430,y:270}, exp6:{x:260,y:190},
    finger4:{x:2121,y:279}, spirit4:{x:2330,y:1200}, eternal4:{x:2060,y:2060}, herald4:{x:279,y:279},
    fr_garden:{x:1680,y:1330}, fr_plot1:{x:1930,y:1470}, fr_plot2:{x:2170,y:1560},
    fr_boost1:{x:1800,y:1560}, fr_boost2:{x:1930,y:1750},
    fr_cycle1:{x:1920,y:1300}, fr_long1:{x:2130,y:1380}, fr_yield1:{x:2300,y:1300},
    fr_exp1:{x:2060,y:1620}, fr_exp2:{x:2260,y:1640},
    link1:{x:1620,y:600}, link2:{x:1800,y:450}, link3:{x:1980,y:310}, link4:{x:2140,y:180},
    ev_root:{x:1030,y:1560},
    ev_pow1:{x:900,y:1820}, ev_pow2:{x:870,y:2030}, ev_pow3:{x:850,y:2240}, ev_alra:{x:730,y:1990},
    ev_fever1:{x:1020,y:1900}, ev_fever2:{x:1010,y:2020}, ev_fever3:{x:1000,y:2140},
    ev_time1:{x:1100,y:1760}, ev_time2:{x:1120,y:1980}, ev_time3:{x:1120,y:2160},
    ev_freq1:{x:800,y:1740}, ev_freq2:{x:640,y:1900}, ev_freq3:{x:520,y:2080},
    ev_luck:{x:900,y:2348},
    so_home:{x:1520,y:2260}, so_deep1:{x:1750,y:2310}, so_deep2:{x:2020,y:2270}, so_fruit:{x:1620,y:2080},
    so_deep3:{x:2150,y:2130}, so_deep4:{x:2130,y:1930}, so_deep5:{x:2010,y:1760},
    so_litter:{x:1720,y:2130}, so_decomp:{x:1900,y:2200},
    bd_home:{x:2300,y:2080}, bd_carry:{x:2310,y:1860}, bd_song:{x:2130,y:2240},
    bd_flock1:{x:2240,y:1990}, bd_flock2:{x:2150,y:1810}, bd_flock3:{x:2160,y:1660},
    be_home:{x:1500,y:1750}, be_poll1:{x:1700,y:1900}, be_poll2:{x:1850,y:2030},
    be_grow1:{x:1600,y:1930}, be_grow2:{x:1500,y:2150},
    vn_home:{x:1520,y:470}, vn_bind:{x:1780,y:330}, vn_deep:{x:2010,y:150}, vn_exp:{x:1480,y:660},
    g_pre1:{x:1240,y:2340}, g_pre2:{x:1560,y:2360}, g_mult0:{x:1660,y:2352}, g_mult1:{x:1830,y:2360}, g_mult2:{x:2080,y:2352}, g_mult3:{x:2290,y:2330}
  };
  var TREE_GLYPH = { root:'根', finger:'指', finger2:'絡', finger3:'千', spiritbond:'精', spirit2:'都', spirit3:'穹', herald:'迎', herald2:'双', herald3:'覚', eternal:'花', eternal2:'園', eternal3:'輪', sleep:'眠', timewalk:'時', timewalk2:'劫', heartwood:'心', bargain1:'交', gift1:'恵', bargain2:'金', gift2:'祝', bargain3:'淵', gift3:'星', crown:'冠', canopy:'宇', exp1:'数', exp2:'式', exp3:'天', canopy2:'頂', exp4:'果', exp5:'律', exp6:'芯', fr_exp1:'芽', fr_exp2:'樹', finger4:'神', spirit4:'郷', eternal4:'永', herald4:'暁', fr_garden:'園', fr_plot1:'区', fr_plot2:'拡', fr_boost1:'実', fr_boost2:'穣', fr_cycle1:'早', fr_long1:'久', fr_yield1:'結', link1:'連', link2:'蔓', link3:'環', link4:'極', ev_root:'兆', ev_pow1:'増', ev_pow2:'強', ev_pow3:'力', ev_alra:'誘', ev_fever1:'熱', ev_fever2:'炎', ev_fever3:'舞', ev_time1:'延', ev_time2:'伸', ev_time3:'悠', ev_freq1:'径', ev_freq2:'廊', ev_freq3:'風', ev_luck:'運', so_home:'土', so_deep1:'肥', so_deep2:'沃', so_deep3:'耕', so_deep4:'淵', so_deep5:'核', so_fruit:'壌', so_litter:'落', so_decomp:'分', bd_home:'鳥', bd_carry:'翼', bd_song:'囀', bd_flock1:'呼', bd_flock2:'声', bd_flock3:'響', be_home:'蜂', be_poll1:'受', be_poll2:'粉', be_grow1:'群', be_grow2:'巣', vn_home:'蔦', vn_bind:'束', vn_deep:'源', vn_exp:'網', g_pre1:'畝', g_pre2:'苗', g_mult0:'滋', g_mult1:'潤', g_mult2:'満', g_mult3:'盛' };
  /* ---- Node icons (display only): each node gets a simple pictogram
     for its EFFECT category (tree = 全生産, ripple = タップ, wisp = 自動,
     flower = 花, chart = 指数, ...) and a branch colour (--bc, see the
     .br-* classes) for its BRANCH, so the map reads at a glance.
     Icons never touch costs, effects, requirements or saves — where
     an id has no icon, the old kanji glyph is used as before. ---- */
  var TREE_ICON_PATHS = {
    tree:'<circle cx="12" cy="7.5" r="4"/><path d="M12 11.5V21M12 16.5c-1.8.3-3.2 1.2-4.2 2.7M12 16.5c1.8.3 3.2 1.2 4.2 2.7M5.5 21h13"/>',
    chart:'<path d="M4 4v16h16"/><path d="M7.5 15.5 11 11l2.5 2L18 8"/><path d="M14.8 8H18v3.2"/>',
    tap:'<circle cx="12" cy="14.5" r="2.1" fill="currentColor" stroke="none"/><path d="M7.2 10.2a6.8 6.8 0 0 1 9.6 0"/><path d="M4.6 6.9a10.4 10.4 0 0 1 14.8 0"/>',
    link:'<path d="M10 13.2a4.2 4.2 0 0 0 6 .4l2.8-2.8a4.24 4.24 0 1 0-6-6L11.2 6.4"/><path d="M14 10.8a4.2 4.2 0 0 0-6-.4l-2.8 2.8a4.24 4.24 0 1 0 6 6l1.6-1.6"/>',
    spirit:'<path d="M12 3.2c.6 3.4 5.2 6.3 5.2 10.3a5.2 5.2 0 0 1-10.4 0c0-1.9.8-3.4 1.9-4.9.5 1 1.2 1.7 2.1 2.1-.3-2.9.1-5.5 1.2-7.7Z"/><path d="M9.6 14.8a2.4 2.4 0 0 0 2.4 2.6"/>',
    flower:'<circle cx="12" cy="7.7" r="2.9"/><circle cx="16.1" cy="10.7" r="2.9"/><circle cx="14.5" cy="15.5" r="2.9"/><circle cx="9.5" cy="15.5" r="2.9"/><circle cx="7.9" cy="10.7" r="2.9"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
    fruit:'<path d="M12 7.4c-1.2-1.5-3.9-1.7-5.4-.3-1.8 1.7-1.7 5.1-.6 8.1 1 2.9 2.7 5.3 4.2 5.3 1 0 1.3-.4 1.8-.4s.8.4 1.8.4c1.5 0 3.2-2.4 4.2-5.3 1.1-3 1.2-6.4-.6-8.1-1.5-1.4-4.2-1.2-5.4.3Z"/><path d="M12 7.4c0-2 .9-3.3 2.8-4"/><path d="M13.2 4.8c1-1 2.5-1.3 3.9-1-.3 1.4-1.2 2.5-2.6 2.9"/>',
    grid:'<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M12 4v16M4 12h16"/>',
    sprout:'<path d="M12 21v-7"/><path d="M12 14c0-3-2.2-4.8-5.5-4.8 0 3.3 2 5 5.5 4.8Z"/><path d="M12 11.5c0-2.8 1.9-4.4 4.8-4.4 0 2.9-1.7 4.5-4.8 4.4Z"/>',
    cycle:'<path d="M20.5 12a8.5 8.5 0 1 1-2.5-6.1"/><path d="M21 3.2v4.6h-4.6"/>',
    extend:'<path d="M3.5 12h17"/><path d="M7 7.5 3.5 12 7 16.5"/><path d="m17 7.5 3.5 4.5L17 16.5"/><path d="M9.5 9.5v5M14.5 9.5v5"/>',
    seeds:'<circle cx="8.6" cy="15" r="3"/><circle cx="15.4" cy="15" r="3"/><circle cx="12" cy="9.6" r="3"/><path d="M12 6.6c0-1.8 1-3 2.6-3.6"/>',
    moon:'<path d="M20 13.8A8.2 8.2 0 1 1 10.2 4 6.6 6.6 0 0 0 20 13.8Z"/>',
    hourglass:'<path d="M7 3.5h10M7 20.5h10"/><path d="M8 3.5h8L12 12 8 3.5Z"/><path d="M8 20.5h8L12 12 8 20.5Z"/>',
    clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3.2 2"/>',
    layers:'<path d="M12 3.8 21 8.6 12 13.4 3 8.6Z"/><path d="m4.9 12.4 7.1 3.8 7.1-3.8"/><path d="m4.9 16.2 7.1 3.8 7.1-3.8"/>',
    bird:'<path d="M3.5 16.8c1.2.3 2.4.3 3.6 0-1.5-1.4-2.3-3.4-2.2-5.6C5 7.3 8 4.3 11.9 4.1c1.9-.1 3.7.6 5 1.9.9-.2 1.8-.6 2.6-1.2-.3 1.1-.9 2.1-1.8 2.9.2 4.4-1.8 8.2-5.2 10.2-2.8 1.6-6.2 1.7-9 .9Z"/><path d="M8 13.5c1.8-2.6 4.4-4 7.4-4.2-1 2.9-3.2 4.6-6.1 5"/><circle cx="13.8" cy="8.2" r="1" fill="currentColor" stroke="none"/>',
    feather:'<path d="M20 4.2C13.5 4.4 6.8 8.6 4.9 15L3.5 20.4 8.9 19C15.3 17.1 19.5 10.7 20 4.2Z"/><path d="M16.5 8 6 18.5"/>',
    note:'<path d="M9.5 18.3V6.8L19.5 5v11"/><circle cx="7" cy="18.3" r="2.6"/><circle cx="17" cy="16" r="2.6"/>',
    vine:'<path d="M6 21c0-6.5 2.5-12 8-14.5a4.6 4.6 0 1 1 5 4.5 3.4 3.4 0 1 0-3.7-3.2"/><path d="M6 21c-2-.8-3.2-2.6-3.3-4.8 2.1.2 3.7 1.6 4.2 3.7"/>',
    bundle:'<path d="M8.5 3.5v17M12 3.5v17M15.5 3.5v17"/><path d="M5 10.5c2.3 1.2 4.6 1.8 7 1.8s4.7-.6 7-1.8"/><path d="M5 14.8c2.3 1.2 4.6 1.8 7 1.8s4.7-.6 7-1.8"/>',
    swirl:'<circle cx="12" cy="12" r="8.5"/><path d="M12 12c1.8-2.7 5-3.4 7.5-2.3M12 12c-1.8 2.7-5 3.4-7.5 2.3"/>',
    furrow:'<path d="M3 20.5h18"/><path d="M5.5 20.5a3.2 3.2 0 0 1 6.4 0M9.1 20.5a3.2 3.2 0 0 1 6.4 0M12.7 20.5a3.2 3.2 0 0 1 6.4 0"/>',
    mult:'<circle cx="12" cy="12" r="8.5"/><path d="m9.3 9.3 5.4 5.4M14.7 9.3l-5.4 5.4"/>',
    tag:'<path d="M3.5 3.5H11l9.5 9.5-7.5 7.5L3.5 11Z"/><circle cx="8" cy="8" r="1.4" fill="currentColor" stroke="none"/>',
    gift:'<path d="M4 11.5h16V21H4Z"/><path d="M3 7h18v4.5H3Z"/><path d="M12 7v14"/><path d="M12 7c-1.5 0-5-.2-5-2.1 0-1.5 1.6-2.1 2.9-1.3C11.3 4.5 12 7 12 7Zm0 0c1.5 0 5 .2 5-2.1 0-1.5-1.6-2.1-2.9-1.3C12.7 4.5 12 7 12 7Z"/>',
    sunrise:'<path d="M6.5 17.5a5.5 5.5 0 0 1 11 0"/><path d="M2.5 17.5h19M5 21h14"/><path d="M12 6.5V3.8M5.9 9.4 4.3 7.8M18.1 9.4l1.6-1.6"/>',
    seed:'<ellipse cx="12" cy="14.5" rx="5" ry="6"/><path d="M12 8.5c0-2.4 1.2-4 3.4-4.7M12 8.5c-.2-1.8-1.2-3-2.9-3.6"/>',
    chevrons:'<path d="m5.5 13.5 6.5-6 6.5 6"/><path d="m5.5 19.5 6.5-6 6.5 6"/>',
    flame:'<path d="M12 3c.8 3.2 4.8 5.9 4.8 10a4.8 4.8 0 0 1-9.6 0c0-1.7.7-3.1 1.7-4.4.4.9 1 1.6 1.9 2C10.4 8.4 10.9 5.4 12 3Z"/><path d="M12 17.6c.3.8.8 1.4 1.2 2 .4.6.8 1.1.8 1.8"/>',
    wind:'<path d="M9.6 4.6A2 2 0 1 1 11 8H2.5"/><path d="M17.7 7.7A2.5 2.5 0 1 1 19.5 12H2.5"/><path d="M12.6 19.4A2 2 0 1 0 14 16H2.5"/>',
    star:'<path d="M12 3.5 13.8 10 20.5 12 13.8 14 12 20.5 10.2 14 3.5 12 10.2 10Z"/>',
    bee:'<ellipse cx="12" cy="14.8" rx="4.4" ry="5.4"/><path d="M8.3 11.8h7.4M7.8 15h8.4M8.5 18.2h7"/><path d="M9.2 9.8C7.7 7.4 5.2 6.6 3.4 7.5c.7 2.1 2.6 3.3 4.9 3.2M14.8 9.8c1.5-2.4 4-3.2 5.8-2.3-.7 2.1-2.6 3.3-4.9 3.2"/>'
  };
  var TREE_ICON = {
    root:'tree', heartwood:'tree', crown:'tree', canopy:'tree', canopy2:'tree',
    exp1:'chart', exp2:'chart', exp3:'chart', exp4:'chart', exp5:'chart', exp6:'chart',
    finger:'tap', finger2:'tap', finger3:'tap', finger4:'tap',
    link1:'link', link2:'link', link3:'link', link4:'link',
    spiritbond:'spirit', spirit2:'spirit', spirit3:'spirit', spirit4:'spirit',
    herald:'sunrise', herald2:'sunrise', herald3:'sunrise', herald4:'sunrise',
    eternal:'flower', eternal2:'flower', eternal3:'flower', eternal4:'flower',
    sleep:'moon', timewalk:'hourglass', timewalk2:'hourglass',
    bargain1:'tag', bargain2:'tag', bargain3:'tag',
    gift1:'gift', gift2:'gift', gift3:'gift',
    fr_garden:'fruit', fr_plot1:'grid', fr_plot2:'grid',
    fr_boost1:'sprout', fr_boost2:'sprout', fr_cycle1:'cycle', fr_long1:'extend',
    fr_yield1:'seeds', fr_exp1:'chart', fr_exp2:'chart',
    ev_root:'seed', ev_pow1:'chevrons', ev_pow2:'chevrons', ev_pow3:'chevrons',
    ev_alra:'flower', ev_fever1:'flame', ev_fever2:'flame', ev_fever3:'flame',
    ev_time1:'clock', ev_time2:'clock', ev_time3:'clock',
    ev_freq1:'wind', ev_freq2:'wind', ev_freq3:'wind', ev_luck:'star',
    so_home:'layers', so_deep1:'layers', so_deep2:'layers', so_deep3:'layers',
    so_deep4:'layers', so_deep5:'layers', so_fruit:'seeds',
    bd_home:'bird', bd_carry:'feather', bd_song:'note',
    bd_flock1:'bird', bd_flock2:'bird', bd_flock3:'bird',
    be_home:'bee', be_poll1:'flower', be_poll2:'flower', be_grow1:'bee', be_grow2:'bee',
    so_litter:'layers', so_decomp:'layers',
    vn_home:'vine', vn_bind:'bundle', vn_deep:'swirl', vn_exp:'chart',
    g_pre1:'furrow', g_pre2:'cycle', g_mult0:'mult', g_mult1:'mult', g_mult2:'mult', g_mult3:'mult'
  };
  /* Keystone nodes: the root spine — the tree's milestones. */
  var TREE_KEY = { root:1, heartwood:1, crown:1, canopy:1, canopy2:1 };
  function treeBranchOf(id){
    if(id === 'root' || id === 'heartwood' || id === 'crown' || id === 'canopy' || id === 'canopy2') return 'prod';
    if(/^exp\d/.test(id)) return 'exp';
    if(id.indexOf('finger') === 0) return 'tap';
    if(id.indexOf('link') === 0) return 'link';
    if(id.indexOf('spirit') === 0) return 'auto';
    if(id.indexOf('eternal') === 0) return 'flower';
    if(id.indexOf('fr_') === 0) return 'fruit';
    if(id.indexOf('bd_') === 0) return 'bird';
    if(id.indexOf('be_') === 0) return 'bee';
    if(id.indexOf('vn_') === 0) return 'vine';
    if(id.indexOf('so_') === 0) return 'soil';
    if(id.indexOf('g_') === 0) return 'grove';
    if(id.indexOf('sleep') === 0 || id.indexOf('timewalk') === 0) return 'time';
    if(id.indexOf('bargain') === 0) return 'bargain';
    if(id.indexOf('gift') === 0) return 'gift';
    if(id.indexOf('herald') === 0) return 'herald';
    if(id.indexOf('ev_') === 0) return 'ev';
    return 'prod';
  }
  function treeGlyphHTML(id){
    var name = TREE_ICON[id], p = name && TREE_ICON_PATHS[name];
    if(!p) return TREE_GLYPH[id] || '✦';
    return '<svg class="ticon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  }
  /* The fruit-garden branch sprouts only once the forest's lifetime
     production reaches the e60 band (alpha.175: the reveal gates
     moved forward — orchard e60 / birds e100 / vines e140). The
     band value lives in exactly one place (REVEAL_BAND_LOG):
     nodeRevealed judges by it, and the home guide chip
     (30-stats.js) reads the same value through revealBandLog()
     for its wording, so the two can never drift apart. */
  var REVEAL_BAND_LOG = 60;
  function revealBandLog(){ return REVEAL_BAND_LOG; }
  function nodeRevealed(n){
    if(n.revealLog != null) return bnLog10(state.stats.totalDew) >= n.revealLog;
    if(!n.revealBand) return true;
    return bnLog10(state.stats.totalDew) >= REVEAL_BAND_LOG;
  }
  var selectedNode = null;
  function treeNodeState(n){
    if(state.tree[n.id]) return 'owned';
    if(!reqsMet(n, TREE_REQ_MODE, function(r){ return state.tree[r]; })) return 'locked';
    return state.cores >= n.cost ? 'ready' : 'short';
  }
  /* Every transitive prerequisite of a node — the road a bulk
     unlock would walk. While the node is selected these blink
     along with it (the .preblink class), owned or not. */
  function treeAncestorSet(id){
    var set = {}, stack = (TREE[id] ? TREE[id].req.slice() : []);
    while(stack.length){
      var r = stack.pop();
      if(set[r]) continue;
      set[r] = 1;
      if(TREE[r]) TREE[r].req.forEach(function(x){ stack.push(x); });
    }
    return set;
  }
  function selectTreeNode(id){
    if(!TREE[id]) return;
    selectedNode = id;
    var nodes = $('treeNodes');
    if(nodes){
      var pre = treeAncestorSet(id);
      for(var i = 0; i < nodes.children.length; i++){
        var cid = nodes.children[i].getAttribute('data-id');
        nodes.children[i].classList.toggle('sel', cid === id);
        nodes.children[i].classList.toggle('preblink', !!pre[cid]);
      }
      /* The chain's links blink too: a link belongs to the road
         when both of its ends sit on the selected node's chain
         (the node itself plus every transitive prerequisite). */
      var links = $('treeLinks');
      if(links){
        var chain = {}; chain[id] = 1;
        for(var pk in pre) chain[pk] = 1;
        for(var j = 0; j < links.children.length; j++){
          var ch = links.children[j].getAttribute('data-child');
          var pa = links.children[j].getAttribute('data-parent');
          links.children[j].classList.toggle('preblink', !!(ch && pa && chain[ch] && chain[pa]));
        }
      }
    }
    updateTreeDetail();
  }
  function updateTreeDetail(){
    var n = selectedNode ? TREE[selectedNode] : null;
    if(!n) return;
    var tdg = $('tdGlyph');
    setHtmlIf(tdg, treeGlyphHTML(n.id));
    tdg.className = 'td-glyph br-' + treeBranchOf(n.id);
    setTxt($('tdName'), n.name);
    setTxt($('tdCost'), '価格：森の核 ' + fmt(n.cost) + ' 個（所持 ' + fmt(state.cores) + ' 個）');
    setTxt($('tdDesc'), n.desc);
    var reqEl = $('tdReq');
    if(!n.req.length){
      setHtmlIf(reqEl, '前提ノード：なし（ツリーの起点）');
    }else{
      setHtmlIf(reqEl, '前提ノード：' + n.req.map(function(r){
        return '<b>' + named(TREE[r].name) + '</b>' + (state.tree[r] ? '（解放済み）' : '（未解放）');
      }).join(' ・ '));
    }
    /* One unlock button only: while prerequisites are missing,
       the button itself becomes the bulk unlock — it buys the
       whole road to this node, prerequisites included (see
       buyNodeChain). There is no separate chain button any more.
       The bulk unlock is all-or-nothing: while the cores on hand
       cannot cover the chain's total, the button shows
       購入できない and stays disabled, and the detail glyph
       greys out like the node's icon on the map. */
    var btn = $('treeBuyBtn');
    btn.classList.remove('done');
    var st = treeNodeState(n);
    if(st === 'owned'){ btn.textContent = '解放済み'; btn.disabled = true; btn.classList.add('done'); tdg.classList.remove('cannot'); }
    else if(st === 'ready'){ btn.textContent = '核 ' + fmt(n.cost) + ' で解放する'; btn.disabled = false; tdg.classList.remove('cannot'); }
    else if(st === 'short'){ btn.textContent = '購入できない（核 ' + fmt(n.cost) + ' ・あと ' + fmt(n.cost - state.cores) + ' 個足りない）'; btn.disabled = true; tdg.classList.add('cannot'); }
    else{
      var plan = treeChainPlan(TREE, state.tree, n.id, function(x){ return nodeRevealed(x); });
      if(plan.chain.length > 1 && !plan.blocked){
        if(state.cores >= plan.total){
          btn.textContent = '前提込みでここまで解放（' + plan.chain.length + ' ノード・合計 ' + fmt(plan.total) + ' 核）';
          btn.disabled = false;
          tdg.classList.remove('cannot');
        } else {
          btn.textContent = '購入できない（前提込み ' + plan.chain.length + ' ノード・合計 ' + fmt(plan.total) + ' 核・あと ' + fmt(plan.total - state.cores) + ' 個足りない）';
          btn.disabled = true;
          tdg.classList.add('cannot');
        }
      } else { btn.textContent = 'まだ根が届かない（前提ノードが未解放）'; btn.disabled = true; tdg.classList.add('cannot'); }
    }
  }
  $('treeBuyBtn').addEventListener('click', function(){
    var n = selectedNode ? TREE[selectedNode] : null;
    if(!n) return;
    if(treeNodeState(n) === 'locked') buyNodeChain(n);
    else buyNode(n);
  });
  var lastTreeSig = '';
  function renderTree(){
    /* All nodes are always rendered (even before the first ascension).
       The signature guard skips the DOM rebuild when nothing relevant
       changed, so the 250ms refresh loop never churns the buttons. */
    var sigParts = [String(state.cores), String(selectedNode || '')];
    TREE_ROWS.forEach(function(rd){ rd.forEach(function(n){
      sigParts.push(n.id + (state.tree[n.id] ? ':1' : ':0') + (reqsMet(n, TREE_REQ_MODE, function(r){ return state.tree[r]; }) ? 'r' : '') + (state.cores >= n.cost ? 'c' : '') + (nodeRevealed(n) ? 'v' : 'h') + (state.news && state.news['tree:' + n.id] ? 'n' : ''));
    }); });
    var sig = sigParts.join('|');
    var nodesBox = $('treeNodes');
    if(sig === lastTreeSig && nodesBox && nodesBox.children.length){ updateTreeDetail(); return; }
    lastTreeSig = sig;
    if(!selectedNode || !TREE[selectedNode]){
      var flat = [];
      TREE_ROWS.forEach(function(rd){ rd.forEach(function(n){ flat.push(n); }); });
      var pick = null;
      for(var i = 0; i < flat.length; i++){ if(nodeRevealed(flat[i]) && treeNodeState(flat[i]) === 'ready'){ pick = flat[i]; break; } }
      if(!pick){ for(var j = 0; j < flat.length; j++){ if(nodeRevealed(flat[j]) && !state.tree[flat[j].id]){ pick = flat[j]; break; } } }
      selectedNode = pick ? pick.id : 'root';
    }
    var links = $('treeLinks');
    links.innerHTML = '';
    /* The selected node's chain (itself + all prerequisites):
       links with both ends on this set blink along with the
       nodes, so the bulk-unlock road reads as one pulsing path. */
    var chainSet = {};
    if(selectedNode){
      chainSet[selectedNode] = 1;
      var ancSet = treeAncestorSet(selectedNode);
      for(var ak in ancSet) chainSet[ak] = 1;
    }
    TREE_ROWS.forEach(function(rd){ rd.forEach(function(n){
      if(!nodeRevealed(n)) return;
      n.req.forEach(function(r){
        if(!nodeRevealed(TREE[r])) return;
        var a = TREE_POS[n.id], b = TREE_POS[r];
        if(!a || !b) return;
        var line = document.createElementNS(SVGNS, 'line');
        line.setAttribute('x1', a.x); line.setAttribute('y1', a.y);
        line.setAttribute('x2', b.x); line.setAttribute('y2', b.y);
        line.setAttribute('data-child', n.id);
        line.setAttribute('data-parent', r);
        var cls = '';
        if(state.tree[n.id] && state.tree[r]) cls = 'on';
        else if(state.tree[r]) cls = 'avail';
        if(chainSet[n.id] && chainSet[r]) cls = (cls ? cls + ' ' : '') + 'preblink';
        if(cls) line.setAttribute('class', cls);
        links.appendChild(line);
      });
    }); });
    /* Terminal nodes (branch tips): ids no other node lists as a
       prerequisite. Computed from the same req data the map already
       uses, so the emphasis follows the tree's real shape. */
    var hasChild = {};
    TREE_ROWS.forEach(function(rd){ rd.forEach(function(n){
      n.req.forEach(function(r){ hasChild[r] = 1; });
    }); });
    /* Display state: a still-locked node whose whole remaining
       road fits in the cores on hand is shown exactly like a
       ready node — it IS unlockable, in one bulk tap. The road
       is priced per node (its own unowned closure), so the
       affordable prefix of a long chain lights up node by node
       while the far end stays locked-looking. The selected
       node's prerequisites carry .preblink and pulse with it. */
    var preSet = selectedNode ? treeAncestorSet(selectedNode) : {};
    nodesBox.innerHTML = '';
    TREE_ROWS.forEach(function(rd){ rd.forEach(function(n){
      if(!nodeRevealed(n)) return;
      var p = TREE_POS[n.id];
      if(!p) return;
      var isNewNode = !!(state.news && state.news['tree:' + n.id]);
      var dispState = treeNodeState(n);
      if(dispState === 'locked'){
        var cplan = treeChainPlan(TREE, state.tree, n.id, function(x){ return nodeRevealed(x); });
        if(!cplan.blocked && cplan.total <= state.cores) dispState = 'ready';
      }
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tnode ' + dispState + ' br-' + treeBranchOf(n.id)
        + (TREE_KEY[n.id] ? ' key' : (!hasChild[n.id] ? ' term' : ''))
        + (n.id === selectedNode ? ' sel' : '') + (preSet[n.id] ? ' preblink' : '') + (isNewNode ? ' isnew' : '');
      b.setAttribute('data-id', n.id);
      b.setAttribute('aria-label', n.name);
      b.style.left = p.x + 'px';
      b.style.top = p.y + 'px';
      var g = document.createElement('span');
      g.className = 'tglyph'; g.innerHTML = treeGlyphHTML(n.id);
      var l = document.createElement('span');
      l.className = 'tlabel'; l.textContent = n.name + (isNewNode ? '・新規' : '');
      b.appendChild(g); b.appendChild(l);
      (function(id){ b.addEventListener('click', function(){
        /* Swallow only the click that belongs to a drag that just
           ended (it fires within a few ms of pointerup). A stale
           flag — left behind when a drag ended on empty ground and
           no node click ever arrived to consume it — must not eat
           this click: that leak made the first tap after any pan
           (and, with a mouse, effectively every tap) do nothing. */
        if(treeSuppressClick){
          treeSuppressClick = false;
          if(Date.now() - treeDragEndAt < 350) return;
        }
        selectTreeNode(id);
      }); })(n.id);
      nodesBox.appendChild(b);
    }); });
    updateTreeDetail();
  }
  /* ---- full-screen tree screen: pan by drag / swipe, zoom by
     buttons or wheel. The world is 2400x2400; the transform keeps a
     plain translate + scale so node taps still land where they look. */
  var treePan = { x:0, y:0, s:0.5 };
  var treeSuppressClick = false;
  var treeDragEndAt = 0;
  var treeViewEl = $('treeView'), treeWorldEl = $('treeWorld');
  function applyTreeTransform(){
    if(treeWorldEl) treeWorldEl.style.transform = 'translate(' + treePan.x + 'px,' + treePan.y + 'px) scale(' + treePan.s + ')';
  }
  function clampTreePan(){
    if(!treeViewEl) return;
    var vw = treeViewEl.clientWidth, vh = treeViewEl.clientHeight;
    if(!vw || !vh) return;
    var w = 2400 * treePan.s, m = 160;
    if(w <= vw) treePan.x = (vw - w) / 2;
    else treePan.x = Math.min(m, Math.max(vw - w - m, treePan.x));
    if(w <= vh) treePan.y = (vh - w) / 2;
    else treePan.y = Math.min(m, Math.max(vh - w - m, treePan.y));
  }
  function centerTreeOn(cx, cy){
    if(!treeViewEl) return;
    treePan.x = treeViewEl.clientWidth / 2 - cx * treePan.s;
    treePan.y = treeViewEl.clientHeight / 2 - cy * treePan.s;
    clampTreePan(); applyTreeTransform();
  }
  function zoomTree(f){
    if(!treeViewEl) return;
    var vw = treeViewEl.clientWidth, vh = treeViewEl.clientHeight;
    var wx = (vw / 2 - treePan.x) / treePan.s, wy = (vh / 2 - treePan.y) / treePan.s;
    treePan.s = Math.min(1.3, Math.max(0.28, treePan.s * f));
    treePan.x = vw / 2 - wx * treePan.s;
    treePan.y = vh / 2 - wy * treePan.s;
    clampTreePan(); applyTreeTransform();
  }
  function openTree(){
    var sc = $('treeScreen');
    if(!sc) return;
    clearNewsAt('tree');
    sc.classList.add('open');
    document.body.style.overflow = 'hidden';
    renderTree();
    /* start from the root at a scale that shows the first ring */
    treePan.s = Math.max(0.34, Math.min(0.62, treeViewEl.clientWidth / 1500));
    centerTreeOn(1200, 1200);
  }
  function closeTree(){
    var sc = $('treeScreen');
    if(!sc) return;
    sc.classList.remove('open');
    document.body.style.overflow = '';
  }
  if(treeViewEl){
    var drag = null;
    treeViewEl.addEventListener('pointerdown', function(e){
      /* A new press starts a new gesture: never let a suppression
         flag left over from an earlier drag leak into this one. */
      treeSuppressClick = false;
      drag = { x:e.clientX, y:e.clientY, px:treePan.x, py:treePan.y, moved:0, active:false };
    });
    treeViewEl.addEventListener('pointermove', function(e){
      if(!drag) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(dy));
      if(!drag.active){
        /* Dead zone: until the press has clearly become a drag,
           do not pan and do not capture the pointer. Panning from
           the first pixel shifted the node out from under a mouse
           cursor mid-click (so pointerup landed off the button and
           no click ever reached it), and capturing the pointer to
           the view on pointerdown retargeted the following click
           to the view itself — together they made mouse clicks on
           nodes silently vanish, while touch taps (coarser pointer
           position, click dispatched to the tap target) survived. */
        if(drag.moved <= 8) return;
        drag.active = true;
        drag.x = e.clientX; drag.y = e.clientY;
        drag.px = treePan.x; drag.py = treePan.y;
        treeViewEl.classList.add('grabbing');
        try{ treeViewEl.setPointerCapture(e.pointerId); }catch(err){}
        return;
      }
      treePan.x = drag.px + (e.clientX - drag.x);
      treePan.y = drag.py + (e.clientY - drag.y);
      clampTreePan(); applyTreeTransform();
    });
    var endDrag = function(){
      if(drag && drag.active && drag.moved > 8){
        treeSuppressClick = true;
        treeDragEndAt = Date.now();
        /* If no click follows this drag (it ended on empty ground,
           or the browser retargeted the click to the view), the
           flag expires on its own instead of eating the next tap. */
        setTimeout(function(){ treeSuppressClick = false; }, 350);
      }
      drag = null;
      treeViewEl.classList.remove('grabbing');
    };
    treeViewEl.addEventListener('pointerup', endDrag);
    treeViewEl.addEventListener('pointercancel', endDrag);
    /* Consume a post-drag click at the view level (capture phase,
       before it can reach a node) and clear the flag there, so the
       suppression is spent by the drag's own click sequence even
       when that click is retargeted to the view by pointer capture. */
    treeViewEl.addEventListener('click', function(e){
      if(!treeSuppressClick) return;
      treeSuppressClick = false;
      if(Date.now() - treeDragEndAt < 350) e.stopPropagation();
    }, true);
    treeViewEl.addEventListener('wheel', function(e){ e.preventDefault(); zoomTree(e.deltaY < 0 ? 1.12 : 0.9); }, { passive:false });
  }
  var treeOpenBtn = $('treeOpen');
  if(treeOpenBtn) treeOpenBtn.addEventListener('click', openTree);
  var treeCloseBtn = $('treeClose');
  if(treeCloseBtn) treeCloseBtn.addEventListener('click', closeTree);
  var tzInBtn = $('tzIn'); if(tzInBtn) tzInBtn.addEventListener('click', function(){ zoomTree(1.25); });
  var tzOutBtn = $('tzOut'); if(tzOutBtn) tzOutBtn.addEventListener('click', function(){ zoomTree(0.8); });
  var tzCenterBtn = $('tzCenter'); if(tzCenterBtn) tzCenterBtn.addEventListener('click', function(){ centerTreeOn(1200, 1200); });
  document.addEventListener('keydown', function(e){
    if(e.key !== 'Escape') return;
    if(modalIsOpen('chainModal')){ pendingChainBuy = null; closeModal('chainModal'); return; }
    closeTree();
  });
  function buyNode(n){
    if(state.tree[n.id]) return;
    if(!reqsMet(n, TREE_REQ_MODE, function(r){ return state.tree[r]; })) return;
    if(state.cores < n.cost) return;
    state.cores -= n.cost;
    state.tree[n.id] = true;
    say('根の力「' + n.name + '」が開いたわ。大樹の力が、森に満ちていく……。');
    announceUnlock('tree', n.name);
    fanfare();
    refresh();
  }
  /* Chain purchase for the radial tree: the selected node plus
     every prerequisite it still needs — all-or-nothing, only
     when the cores on hand cover the chain's total.
     It sits behind the bulk-unlock confirmation gate. */
  function buyNodeChain(target){
    var plan = treeChainPlan(TREE, state.tree, target.id, function(x){ return nodeRevealed(x); });
    if(plan.blocked || plan.chain.length < 2) return;
    gateChainBuy(target.name, plan, state.cores, '森の核', function(){
      buyTreeChain(TREE, state.tree, target, {
        balance: state.cores,
        revealed: function(x){ return nodeRevealed(x); },
        pay: function(nn){
          if(state.cores < nn.cost) return false;
          state.cores -= nn.cost;
          return true;
        },
        say: function(count, reached){
          say(reached
            ? '前提をたどって「' + target.name + '」まで、根が一気に伸びたわ。' + count + ' つの力が開いたの。'
            : count + ' つの力まで根が伸びたわ。「' + target.name + '」までは、まだ核が届かないみたい。');
        }
      });
    });
  }
