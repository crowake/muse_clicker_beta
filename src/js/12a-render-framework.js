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
      if(k === 'bud' || k === 'half' || k === 'full' || k === 'leaf') rfDrainPending();
    };
    im.src = RF_SRC[k];
    rfImg[k] = im;
  });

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
     ~120 flower-equivalents; at the beta.76 sprite size (r*1.6,
     ~63% of the sprite square actually opaque) that is roughly
     a tenth of the frame covered — accents in the foliage, the
     portrait readable through them. The same cadence applies a
     gentle 0.03 fade to the VINE canvas: in the shared-canvas
     pilot the bake fade was also the vines' main thinner
     (0.09/60 bakes = 0.03/20), and separating the canvases must
     not silently let the thicket mat denser than beta.74.
     Leaves are small and mostly transparent; they bake onto the
     vine canvas and ride its fades as before. */
  var rfBakedFlowers = 0;
  function rfBakeSprite(rec){
    var img = rec.kind === 'leaf' ? rfImg.leaf : rfImg.full;
    if(rec.kind === 'flower' && ++rfBakedFlowers >= 20){
      rfBakedFlowers = 0;
      rfFlowerFade(0.15);
      rfVineFade(0.03);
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
    if(!rfReady.bud || !rfReady.half || !rfReady.full){
      rfPending.push({ kind: 'flower', x: x, y: y, size: size });
      return null;
    }
    var s = rfSpriteEl(x, y, size);
    var rec = { kind: 'flower', el: s.el, img: s.img, x: x, y: y, size: size,
                rot: 0, settled: false, alive: true, timers: [] };
    s.img.className = 'sprite-in';
    if(reduced){
      s.img.src = rfImg.full.src;
      rec.settled = true;
    }else{
      s.img.src = rfImg.bud.src;
      rec.timers.push(setTimeout(function(){ if(rec.alive) s.img.src = rfImg.half.src; }, 180));
      rec.timers.push(setTimeout(function(){
        if(!rec.alive) return;
        s.img.src = rfImg.full.src;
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
  /* The primal fog becomes a grid of cells over the primal world.
     Each cell shows one slice of a single seamless texture
     (background-size = cols x rows of 100% + per-cell position, so
     the grid reads as one continuous mist) on an oversized inner
     tile that drifts by transform only (P2), each tile on its own
     duration and negative delay — the phases never line up, so
     the repetition dissolves. Built lazily on the first
     primal-tree render.
     alpha.90: the grid follows PRIMAL_WORLD — columns stay 3 and
     the row count grows so cells stay ~square (the unified world
     is 1200x2920, i.e. 3x7). The pilot's fixed 3x3 grid stretched
     the texture ~2.4x vertically over the tall world and washed
     the mist out. */
  var rfFogBuilt = false;
  function rfBuildFog(){
    if(rfFogBuilt) return;
    var fog = $('ptreeFog');
    if(!fog) return;
    rfFogBuilt = true;
    var W = (typeof PRIMAL_WORLD !== 'undefined' && PRIMAL_WORLD && PRIMAL_WORLD.w > 0 && PRIMAL_WORLD.h > 0)
      ? PRIMAL_WORLD : { w:1200, h:1200 };
    var cols = 3;
    var rows = Math.max(3, Math.round(W.h / (W.w / cols)));
    var grid = document.createElement('div');
    grid.className = 'fog-grid';
    grid.style.gridTemplateRows = 'repeat(' + rows + ', 1fr)';
    for(var r = 0; r < rows; r++){
      for(var c = 0; c < cols; c++){
        var cell = document.createElement('div');
        cell.className = 'fog-cell';
        var t = document.createElement('div');
        t.className = 'fog-tile' + (((r + c) % 2) ? ' rev' : '');
        t.style.backgroundImage = 'url("' + RF_SRC.fog + '")';
        t.style.backgroundSize = (cols * 100) + '% ' + (rows * 100) + '%';
        t.style.backgroundPosition = (cols > 1 ? (c * 100 / (cols - 1)) : 0) + '% ' + (rows > 1 ? (r * 100 / (rows - 1)) : 0) + '%';
        t.style.animationDuration = (27 + ((r * cols + c) * 7) % 22) + 's';
        t.style.animationDelay = (-((r * 5 + c * 11) % 29)) + 's';
        cell.appendChild(t);
        grid.appendChild(cell);
      }
    }
    fog.appendChild(grid);
  }
