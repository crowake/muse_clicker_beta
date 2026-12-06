"use strict";
  /* ================= render framework (beta.74 pilot) =================
     The image-based decoration framework from the design plan
     (render-framework-plan-2026-12-02), principles P1–P6:
       P1 static art is baked to a texture, never redrawn;
       P2 animation is texture movement / frame swaps / opacity only;
       P3 change is confined to stamp / tile units — one change never
          invalidates a whole layer;
       P4 DOM node discipline: accumulating art lives on canvas, live
          sprite nodes are capped and retire by baking;
       P5 game state stays the source of truth — this file only paints
          it, so swapping painters never touches logic or saves;
       P6 themes and prefers-reduced-motion keep working.
     Three components:
       (a) the stamp layer — incremental rotated stamps on the vine
           canvas; what is stamped is never drawn again;
       (b) the sprite layer — transparent sprites with frame steps
           and transform dances, capped, with canvas bake-out;
       (c) the animated-tile layer — fog tiles drifting on per-tile
           phases (used by the primal tree's fog, 16-tree.js). */

  var RF_SRC = {
    stamp: 'Resource/vine-stamp.png',
    leaf: 'Resource/leaf.png',
    bud: 'Resource/flower-bud.png',
    half: 'Resource/flower-half.png',
    full: 'Resource/flower-full.png',
    fog: 'Resource/fog-tile.png'
  };
  var rfImg = {}, rfReady = {};
  /* a deeper-green tint of the stamp, baked once at load, so
     tendrils keep the two-tone variety the SVG strokes had */
  var rfStampTint = null;
  function rfMakeTint(img){
    var c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    var x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = 'rgba(22,105,58,0.30)';
    x.fillRect(0, 0, c.width, c.height);
    return c;
  }
  Object.keys(RF_SRC).forEach(function(k){
    var im = new Image();
    im.onload = function(){
      rfReady[k] = true;
      if(k === 'stamp'){
        try{ rfStampTint = rfMakeTint(im); }catch(e){ rfStampTint = null; }
        if(typeof flushVineVisuals === 'function') flushVineVisuals();
      }
      if(k === 'bud' || k === 'half' || k === 'full'){
        try{ rfBuildFlowerVariants(k); }catch(e){ /* variants are garnish; the base art still paints */ }
        rfDrainPending();
      }
      if(k === 'leaf') rfDrainPending();
    };
    im.src = RF_SRC[k];
    rfImg[k] = im;
  });

  /* ---------- flower colourways (alpha.94) ----------
     The pilot shipped one baked colourway; the SVG-era flower
     picked from flowerPalette (05-defs) per bloom. The variety
     is back, baked once at load like the stamp tint: each stage
     (bud / half / full) gets six canvases, recoloured per pixel
     from the base art. Only petal-family pixels (magenta /
     purple hues) are remapped — the green sepals and the gold
     heart keep the art's own colours, so a yellow bloom still
     has a deeper gold heart, the way the palette pairs read.
     Palette echoes flowerPalette: magenta (the base art),
     cream white, lavender, yellow, orange, pale green. */
  var RF_FLOWER_PALS = [
    null,                                  /* 0: base art as-is */
    { mode:'white' },                      /* 1: #ffffff / #e8d9a0 */
    { mode:'hue', h:262, s:0.92 },         /* 2: #e6dcff / #a78bda */
    { mode:'hue', h:47 },                  /* 3: #fff3b0 / #e0a91c */
    { mode:'hue', h:22 },                  /* 4: #ffd9c2 / #e8834f */
    { mode:'hue', h:135, s:0.5, l:0.22 }   /* 5: #d8f3dc / #57b87e */
  ];
  var rfFlowerVar = {};  /* stage -> [canvas x6] */
  var rfFlowerURL = {};  /* 'stage:pal' -> data URL for sprite <img> */
  function rfPetalPixel(h, s){
    return s >= 0.15 && (h >= 248 || h <= 14);
  }
  function rfMakeFlowerVariant(img, pal){
    var c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    var x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    if(!pal) return c;
    var id = x.getImageData(0, 0, c.width, c.height), d = id.data;
    for(var i = 0; i < d.length; i += 4){
      if(d[i + 3] === 0) continue;
      var r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
      var mx = Math.max(r, g, b), mn = Math.min(r, g, b), df = mx - mn;
      if(df === 0) continue;
      var l = (mx + mn) / 2;
      var s = l > 0.5 ? df / (2 - mx - mn) : df / (mx + mn);
      var h;
      if(mx === r) h = ((g - b) / df) % 6;
      else if(mx === g) h = (b - r) / df + 2;
      else h = (r - g) / df + 4;
      h *= 60; if(h < 0) h += 360;
      if(!rfPetalPixel(h, s)) continue;
      if(pal.mode === 'white'){ s *= 0.16; l = l + (1 - l) * 0.55; }
      else { h = pal.h; if(pal.s) s *= pal.s; if(pal.l) l = l + (1 - l) * pal.l; }
      /* hsl -> rgb */
      var cc = (1 - Math.abs(2 * l - 1)) * s;
      var xx = cc * (1 - Math.abs(((h / 60) % 2) - 1));
      var m = l - cc / 2, rr, gg, bb;
      if(h < 60){ rr = cc; gg = xx; bb = 0; }
      else if(h < 120){ rr = xx; gg = cc; bb = 0; }
      else if(h < 180){ rr = 0; gg = cc; bb = xx; }
      else if(h < 240){ rr = 0; gg = xx; bb = cc; }
      else if(h < 300){ rr = xx; gg = 0; bb = cc; }
      else { rr = cc; gg = 0; bb = xx; }
      d[i] = Math.round((rr + m) * 255);
      d[i + 1] = Math.round((gg + m) * 255);
      d[i + 2] = Math.round((bb + m) * 255);
    }
    x.putImageData(id, 0, 0);
    return c;
  }
  function rfBuildFlowerVariants(stage){
    var img = rfImg[stage];
    if(!img || !img.naturalWidth) return;
    var arr = [];
    for(var p = 0; p < RF_FLOWER_PALS.length; p++) arr.push(rfMakeFlowerVariant(img, RF_FLOWER_PALS[p]));
    rfFlowerVar[stage] = arr;
  }
  function rfFlowerCanvas(stage, pal){
    var a = rfFlowerVar[stage];
    return a ? a[((pal % a.length) + a.length) % a.length] : null;
  }
  function rfFlowerSrc(stage, pal){
    var key = stage + ':' + pal;
    if(!rfFlowerURL[key]){
      var c = rfFlowerCanvas(stage, pal);
      rfFlowerURL[key] = c ? c.toDataURL() : rfImg[stage].src;
    }
    return rfFlowerURL[key];
  }
  function rfPickPal(){ return Math.floor(Math.random() * RF_FLOWER_PALS.length); }

  /* ---------- flower density setting (alpha.94) ----------
     normal / low govern the flower canvas's fade cadence (the
     standing crop's equilibrium); none stops flower painting
     outright. Display only — bloomAt's counters and supply run
     in 12-classic regardless of what is painted here (P5). */
  function flowerDensity(){
    var d = (typeof state !== 'undefined' && state && state.settings) ? state.settings.flowerDensity : null;
    return (d === 'low' || d === 'none') ? d : 'normal';
  }
  function applyFlowerDensity(){
    if(flowerDensity() !== 'none') return;
    rfFlowerClear();
    var list = rfSprites.slice();
    for(var i = 0; i < list.length; i++) if(list[i].kind === 'flower') rfRemoveSprite(list[i]);
    rfPending = rfPending.filter(function(p){ return p.kind === 'leaf'; });
    rfBakedFlowers = 0;
  }

  /* ---------- vine density setting (alpha.131) ----------
     The vine-side counterpart of the flower density （あけ's
     request, 2026-12-05): normal paints every strand, low
     paints a stable subset of them, none paints no strands at
     all. Display only — growStep's pts, the segment counters
     and every game number run in 12-classic regardless of what
     is painted here (P5).
     The subset is per-tendril and stable: each tendril carries
     a random key (t.rk, assigned in newTendril) and is painted
     while its key sits under the setting's threshold, so a
     strand never flickers in and out between flushes; switching
     to 'low' stops the upper half of strands where they stand
     and the canvas fades gradually settle the field thinner.
     Leaves are part of the vine ground: a leaf only spawns on
     a strand that is being painted (see addLeaf in 12-classic),
     and switching to 'none' clears the vine canvas — stamps
     and baked leaves alike — and retires live leaf sprites,
     mirroring applyFlowerDensity.
     Flowers are NOT strand-bound: since alpha.94 they land in
     bloom groves scattered over the frame and bake onto their
     own canvas (beta.76), never anchored to a strand. So the
     vine setting never moves, removes or strands a flower —
     with vines at 'none' the groves bloom on the bare ground,
     exactly as they already bloom in the thicket's clearings. */
  function vineDensity(){
    var d = (typeof state !== 'undefined' && state && state.settings) ? state.settings.vineDensity : null;
    return (d === 'low' || d === 'none') ? d : 'normal';
  }
  var RF_VINE_RK = { normal: 1, low: 0.5, none: 0 };
  function vineStrandPainted(rk){
    var th = RF_VINE_RK[vineDensity()];
    return (rk == null ? 0 : rk) < (th == null ? 1 : th);
  }
  function applyVineDensity(){
    if(vineDensity() !== 'none') return;
    rfVineClear();
    var list = rfSprites.slice();
    for(var i = 0; i < list.length; i++) if(list[i].kind === 'leaf') rfRemoveSprite(list[i]);
    rfPending = rfPending.filter(function(p){ return p.kind === 'flower'; });
  }

  /* ---------- (a) stamp layer: the vine canvas ---------- */
  var VINE_SCALE = 2; /* backing store 800x1040 over the 400x520 field */
  var vineCtx = null;
  function rfVineCtx(){
    if(!vineCtx){
      vineCtx = vineCanvas.getContext('2d');
      vineCtx.scale(VINE_SCALE, VINE_SCALE);
    }
    return vineCtx;
  }
  /* Stamp the segment texture along one segment: rotated to the
     segment's angle, centred on its midpoint, wide enough that
     consecutive stamps overlap and the joints disappear. */
  function rfStampSegment(x0, y0, x1, y1, tone){
    if(!rfReady.stamp) return;
    var dx = x1 - x0, dy = y1 - y0;
    var len = Math.sqrt(dx * dx + dy * dy);
    if(len < 0.5) return;
    var w = Math.max(26, len * 2.3);
    var ctx = rfVineCtx();
    ctx.save();
    ctx.translate((x0 + x1) / 2, (y0 + y1) / 2);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.drawImage(tone && rfStampTint ? rfStampTint : rfImg.stamp, -w / 2, -w / 2, w, w);
    ctx.restore();
  }
  /* Ghost-fade everything painted so far (vines and baked sprites
     alike) toward transparent — the bitmap-era replacement for the
     old SVG trim: the oldest growth thins out instead of nodes
     being deleted. destination-out never touches what is BEHIND
     the canvas (the portrait), only the canvas's own pixels. */
  function rfVineFade(alpha){
    var ctx = rfVineCtx();
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = alpha;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  function rfVineClear(){
    var ctx = rfVineCtx();
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, vineCanvas.width, vineCanvas.height);
    ctx.restore();
  }
  /* beta.76: baked flowers live on their OWN canvas (#flowerCanvas,
     stacked between the vine canvas and the sprite layer). In the
     pilot they shared the vine canvas, so the only fade strong
     enough to thin the blossoms also ate the vines, and the fade
     the vines could afford (0.09 / 60 bakes) left ~600 flower-
     equivalents standing — a deep save carpeted the portrait
     solid (あけ's call, 2026-12-02). Separate bitmaps, separate
     fade cadences: flowers fade on their own schedule below, and
     the vine canvas keeps a small compensating fade at the same
     cadence so vine thinning stays at the beta.74 rate (the old
     shared fade was, per bake, the vines' main thinner too). */
  var flowerCtx = null;
  function rfFlowerCtx(){
    if(!flowerCtx){
      flowerCtx = flowerCanvas.getContext('2d');
      flowerCtx.scale(VINE_SCALE, VINE_SCALE);
    }
    return flowerCtx;
  }
  function rfFlowerFade(alpha){
    var ctx = rfFlowerCtx();
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = alpha;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  function rfFlowerClear(){
    if(!flowerCtx && !document.getElementById('flowerCanvas')) return;
    var ctx = rfFlowerCtx();
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, flowerCanvas.width, flowerCanvas.height);
    ctx.restore();
  }

  /* ---------- (b) sprite layer ---------- */
  /* Live sprite nodes are capped (the particle system's MAX 36 is
     the house precedent; flowers need a little more room). Past
     the cap, the OLDEST SETTLED sprite is baked onto a canvas at
     its place and its node retires — flowers to the flower canvas,
     leaves to the vine canvas (beta.76) — the accumulation lives
     on the bitmap (P4), and the bake-out is also what the old SVG
     trim did to flowers, just without deleting pixels. */
  var RF_MAX_SPRITES = 48;
  var rfSprites = [];
  var rfPending = []; /* spawns requested before their image loaded */
  function rfSpriteEl(x, y, size){
    var el = document.createElement('div');
    el.className = 'fsprite';
    el.style.left = (x / W * 100) + '%';
    el.style.top = (y / H * 100) + '%';
    el.style.width = (size / W * 100) + '%';
    el.style.aspectRatio = '1 / 1';
    el.style.transform = 'translate(-50%,-50%)';
    var img = document.createElement('img');
    img.alt = '';
    el.appendChild(img);
    return { el: el, img: img };
  }
  function rfRegister(rec){
    spriteLayer.appendChild(rec.el);
    rfSprites.push(rec);
    rfTrimSprites();
  }
  function rfRemoveSprite(rec){
    rec.alive = false;
    for(var i = 0; i < rec.timers.length; i++) clearTimeout(rec.timers[i]);
    if(rec.el.parentNode) rec.el.parentNode.removeChild(rec.el);
    var idx = rfSprites.indexOf(rec);
    if(idx >= 0) rfSprites.splice(idx, 1);
  }
  /* Baked flowers accumulate on their canvas forever unless it
     fades; the old SVG cap kept roughly a hundred wire-frame
     flowers on screen, and solid sprite blossoms read much
     heavier than those. beta.76 cadence: every 20 flower bakes
     the FLOWER canvas ghost-fades 0.15 (before the new flower
     lands, so it stays at full strength). Per-bake survival is
     0.85^(1/20) ~= 0.9919, so the standing crop equilibrates at
     ~120 flower-equivalents.
     alpha.94 (trypophobia mitigation, あけ's call 2026-12-02):
     the standing crop itself comes down — the uniform carpet
     of small identical blooms was the concern, and a meadow
     with clearings wants fewer blooms standing, not just a
     patchier spread. The fade event now lands every 12 bakes,
     and its strength is the density setting's: normal 0.15 ->
     per-bake survival 0.85^(1/12) ~= 0.9865, equilibrium ~74
     equivalents; low 0.35 -> 0.65^(1/12) ~= 0.9647, ~28. The
     VINE canvas keeps its beta.74 thinning rate across the
     cadence change: 0.018 per 12-bake event matches the old
     0.03 per 20 (per-bake survival 0.99848 vs 0.99848), so
     separating the cadence does not silently mat the thicket
     denser or thinner than beta.74.
     Leaves are small and mostly transparent; they bake onto the
     vine canvas and ride its fades as before. */
  var rfBakedFlowers = 0;
  var RF_FLOWER_FADE_EVERY = 12;
  var RF_FLOWER_FADE = { normal: 0.15, low: 0.35 };
  function rfBakeSprite(rec){
    var img = rec.kind === 'leaf' ? rfImg.leaf : (rfFlowerCanvas('full', rec.pal || 0) || rfImg.full);
    if(rec.kind === 'flower' && ++rfBakedFlowers >= RF_FLOWER_FADE_EVERY){
      rfBakedFlowers = 0;
      rfFlowerFade(RF_FLOWER_FADE[flowerDensity()] || 0.15);
      rfVineFade(0.018);
    }
    if(img && (rec.kind === 'leaf' ? rfReady.leaf : rfReady.full)){
      var ctx = rec.kind === 'flower' ? rfFlowerCtx() : rfVineCtx();
      ctx.save();
      ctx.translate(rec.x, rec.y);
      if(rec.rot) ctx.rotate(rec.rot);
      ctx.drawImage(img, -rec.size / 2, -rec.size / 2, rec.size, rec.size);
      ctx.restore();
    }
    rfRemoveSprite(rec);
  }
  function rfTrimSprites(){
    while(rfSprites.length > RF_MAX_SPRITES){
      var idx = -1;
      for(var i = 0; i < rfSprites.length; i++){ if(rfSprites[i].settled){ idx = i; break; } }
      if(idx < 0) break; /* everything is mid-bloom: brief overflow is fine */
      rfBakeSprite(rfSprites[idx]);
    }
  }
  function rfDrainPending(){
    if(!rfPending.length) return;
    var q = rfPending; rfPending = [];
    for(var i = 0; i < q.length; i++){
      if(q[i].kind === 'leaf') rfSpawnLeaf(q[i].x, q[i].y, q[i].size, q[i].rot);
      else rfSpawnFlower(q[i].x, q[i].y, q[i].size);
    }
  }
  /* Flower lifecycle (あけ's design): bud -> half-open -> full,
     then the full bloom dances (transform sway + bounce, phase
     offset per flower). Frame steps are plain image swaps (P2).
     Under reduced motion the flower opens instantly and never
     dances. */
  function rfSpawnFlower(x, y, size){
    if(flowerDensity() === 'none') return null;
    if(!rfReady.bud || !rfReady.half || !rfReady.full){
      rfPending.push({ kind: 'flower', x: x, y: y, size: size });
      return null;
    }
    var s = rfSpriteEl(x, y, size);
    var rec = { kind: 'flower', el: s.el, img: s.img, x: x, y: y, size: size,
                rot: 0, settled: false, alive: true, timers: [], pal: rfPickPal() };
    s.img.className = 'sprite-in';
    if(reduced){
      s.img.src = rfFlowerSrc('full', rec.pal);
      rec.settled = true;
    }else{
      s.img.src = rfFlowerSrc('bud', rec.pal);
      rec.timers.push(setTimeout(function(){ if(rec.alive) s.img.src = rfFlowerSrc('half', rec.pal); }, 180));
      rec.timers.push(setTimeout(function(){
        if(!rec.alive) return;
        s.img.src = rfFlowerSrc('full', rec.pal);
        rec.settled = true;
        s.img.classList.add('dancing');
        s.img.style.animationDuration = (2.3 + Math.random() * 1.5).toFixed(2) + 's';
        s.img.style.animationDelay = (-Math.random() * 3.5).toFixed(2) + 's';
      }, 400));
    }
    rfRegister(rec);
    return rec;
  }
  function rfSpawnLeaf(x, y, size, rot){
    if(!rfReady.leaf){
      rfPending.push({ kind: 'leaf', x: x, y: y, size: size, rot: rot });
      return null;
    }
    var s = rfSpriteEl(x, y, size);
    var rec = { kind: 'leaf', el: s.el, img: s.img, x: x, y: y, size: size,
                rot: rot || 0, settled: true, alive: true, timers: [] };
    s.img.src = rfImg.leaf.src;
    s.img.className = 'sprite-in';
    s.img.style.transform = 'rotate(' + ((rot || 0) * 57.2958).toFixed(0) + 'deg)';
    rfRegister(rec);
    return rec;
  }
  function rfResetSprites(){
    var list = rfSprites.slice();
    for(var i = 0; i < list.length; i++) rfRemoveSprite(list[i]);
    rfPending = [];
    rfBakedFlowers = 0;
  }

  /* ---------- (c) animated tile layer: fog ---------- */
  /* The primal fog becomes a 3x3 grid of cells over the 1200x1200
     world. Each cell shows one slice of a single seamless texture
     (background-size 300% + per-cell position, so the grid reads
     as one continuous mist) on an oversized inner tile that drifts
     by transform only (P2), each tile on its own duration and
     negative delay — the phases never line up, so the repetition
     dissolves. Built lazily on the first primal-tree render. */
  var rfFogBuilt = false;
  function rfBuildFog(){
    if(rfFogBuilt) return;
    var fog = $('ptreeFog');
    if(!fog) return;
    rfFogBuilt = true;
    var grid = document.createElement('div');
    grid.className = 'fog-grid';
    for(var r = 0; r < 3; r++){
      for(var c = 0; c < 3; c++){
        var cell = document.createElement('div');
        cell.className = 'fog-cell';
        var t = document.createElement('div');
        t.className = 'fog-tile' + (((r + c) % 2) ? ' rev' : '');
        t.style.backgroundImage = 'url("' + RF_SRC.fog + '")';
        t.style.backgroundPosition = (c * 50) + '% ' + (r * 50) + '%';
        t.style.animationDuration = (27 + ((r * 3 + c) * 7) % 22) + 's';
        t.style.animationDelay = (-((r * 5 + c * 11) % 29)) + 's';
        cell.appendChild(t);
        grid.appendChild(cell);
      }
    }
    fog.appendChild(grid);
  }
