"use strict";
  /* ================= vines & flowers ================= */
  var tendrils = [];
  /* beta.73 (perf audit rank 1): growStep's DOM writes are no
     longer immediate. New nodes queue in pendingVineNodes and
     grown paths are only marked dirty; flushVineVisuals (called
     from the main tick, 250ms) lands everything in one batch —
     at most ~4 visual updates a second, inside the ~10/s budget.
     On a deep save the old code repainted this SVG ~50 times a
     second (measured FPS 57 -> 10); the growth LOGIC — segment
     and flower counts, bloom timing, dew — is untouched, only
     the painting is batched. Every producer is rate-bounded
     (tick probability, bees <=6 steps, taps, offline <=60
     steps), so the queue stays tiny between flushes; the cap
     below is pure paranoia, and what it drops from the front is
     exactly what trimSvg would have eaten first anyway. */
  var pendingVineNodes = [];
  var vineDirtyTendrils = [];
  function queueVineNode(node){
    pendingVineNodes.push(node);
    while(pendingVineNodes.length > 600) pendingVineNodes.shift();
  }
  function flushVineVisuals(){
    var i, t;
    if(pendingVineNodes.length){
      /* one fragment append per flush: the whole batch lands
         as a single childList mutation, in creation order */
      var frag = document.createDocumentFragment();
      for(i = 0; i < pendingVineNodes.length; i++) frag.appendChild(pendingVineNodes[i]);
      svg.appendChild(frag);
      pendingVineNodes.length = 0;
    }
    if(vineDirtyTendrils.length){
      for(i = 0; i < vineDirtyTendrils.length; i++){
        t = vineDirtyTendrils[i];
        t._vd = false;
        t.path.setAttribute('d', smoothPath(t.pts));
      }
      vineDirtyTendrils.length = 0;
    }
    trimSvg();
  }
  function newTendril(){
    var x = 30 + Math.random() * (W - 60);
    var t = { pts: [{x:x, y:H + 6}], path: document.createElementNS(SVGNS,'path') };
    t.path.setAttribute('fill','none');
    t.path.setAttribute('stroke', Math.random() < 0.5 ? '#2e7d4f' : '#3f9e5f');
    t.path.setAttribute('stroke-width', (2.6 + Math.random()*1.4).toFixed(1));
    t.path.setAttribute('stroke-linecap','round');
    queueVineNode(t.path);
    tendrils.push(t);
    return t;
  }
  function smoothPath(pts){
    if(pts.length < 2) return '';
    var d = 'M ' + pts[0].x.toFixed(1) + ' ' + pts[0].y.toFixed(1);
    for(var i = 1; i < pts.length - 1; i++){
      var mx = (pts[i].x + pts[i+1].x) / 2, my = (pts[i].y + pts[i+1].y) / 2;
      d += ' Q ' + pts[i].x.toFixed(1) + ' ' + pts[i].y.toFixed(1) + ' ' + mx.toFixed(1) + ' ' + my.toFixed(1);
    }
    var last = pts[pts.length-1];
    d += ' L ' + last.x.toFixed(1) + ' ' + last.y.toFixed(1);
    return d;
  }
  function trimSvg(){
    while(svg.childNodes.length > 420 && svg.firstChild){
      var first = svg.firstChild, kept = null;
      for(var i = 0; i < tendrils.length; i++){ if(tendrils[i].path === first) kept = tendrils[i]; }
      svg.removeChild(first);
      if(kept) tendrils.splice(tendrils.indexOf(kept), 1);
    }
  }
  function addLeaf(x, y){
    var g = document.createElementNS(SVGNS,'g');
    g.setAttribute('transform','translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + Math.floor(Math.random()*360) + ')');
    g.setAttribute('class','leafpop');
    var p = document.createElementNS(SVGNS,'path');
    p.setAttribute('d','M0 0 Q 7 -9 16 -3 Q 7 5 0 0 Z');
    p.setAttribute('fill', Math.random() < 0.5 ? '#57b87e' : '#74cc96');
    g.appendChild(p); queueVineNode(g);
  }
  function addFlower(x, y, big){
    var pal = flowerPalette[Math.floor(Math.random()*flowerPalette.length)];
    var r = (big ? 13 : 9) + Math.random()*3;
    var g = document.createElementNS(SVGNS,'g');
    g.setAttribute('transform','translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')');
    g.setAttribute('class','bloom');
    for(var i = 0; i < 5; i++){
      var petal = document.createElementNS(SVGNS,'ellipse');
      petal.setAttribute('cx','0');
      petal.setAttribute('cy', (-r*0.62).toFixed(1));
      petal.setAttribute('rx', (r*0.52).toFixed(1));
      petal.setAttribute('ry', (r*0.78).toFixed(1));
      petal.setAttribute('fill', pal[0]);
      petal.setAttribute('stroke', pal[1]);
      petal.setAttribute('stroke-width','0.8');
      petal.setAttribute('transform','rotate(' + (i*72) + ')');
      g.appendChild(petal);
    }
    var c = document.createElementNS(SVGNS,'circle');
    c.setAttribute('r', (r*0.34).toFixed(1));
    c.setAttribute('fill','#e9b949');
    g.appendChild(c); queueVineNode(g);
  }
  var sinceFlower = 0;
  /* Ceiling hold: until the primal discovery is made （原初の恵み
     bought, stats.primalBought) — and until the limit break that
     follows it — a run simply stops AT the old ceiling instead of
     being swallowed by it. The cap remains as a safety valve
     against runaway numbers, but no forced ascension (and no
     limit break) can fire before the discovery: doCap is gated
     on primalBought, and every dew gain flows through gainDew,
     which trims each gain to the headroom left under the cap. */
  function ceilingHoldActive(){
    return !state.limitBroken && !(state.stats && state.stats.primalBought);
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
    if(rl > (state.stats.maxRunLog || 0)) state.stats.maxRunLog = rl;
    /* Cap breaks （上限突破） are achievement rewards, not automatic
       unlocks: crossing the e17 / e50 band earns the matching 到達
       achievement, and owning that achievement is what applies the
       break (see capBreakTier). Check promptly here so auto
       production grants the reward the moment the band is reached. */
    if(rl >= 17 && !(state.ach && state.ach.reach_t17)) checkAchievements();
    else if(rl >= 50 && !(state.ach && state.ach.reach_t50)) checkAchievements();
    else if(rl >= 125 && !(state.ach && state.ach.reach_t125)) checkAchievements();
  }
  function bloomAt(x, y, big){
    addFlower(x, y, big);
    state.flowers++;
    state.run.flowers++;
    state.stats.totalFlowers++;
    /* A bloomed flower is not yet a resource: it joins the
       unpollinated pool, and only a bee's visit turns it into one.
       The pool is fractional by design (bee work already consumes
       fractional visits), and each bloom counts for bloomMult()
       flowers — the lifetime pollination total widening the
       stream, so well-tended forests keep flowers in stock. */
    /* vine2 (beta.16): the flower family's thin-and-wide bloom
       channel joins this same supply product, beside the 花
       harvest passive's factor */
    /* alpha.77: the pool accumulates through dblAddSat — the
       supply product's factors saturate individually, but their
       product can still pass the double ceiling, and an
       Infinity pool exported as null and read back as an empty
       pool that instantly re-broke (ツグミ, 2026-12-02). The
       pool is consumed demand-first, so saturation at the
       ceiling changes nothing in the finite range. */
    if(beeUnlocked()) state.bee.unpollinated = dblAddSat(state.bee.unpollinated, bloomMult() * onceBloomMult() * passiveMult('flower') * spBloomMult() * vine2ChanMult('flower', 'bloom'));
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
    /* beta.73: the path rewrite is deferred to flushVineVisuals
       (the pts array is the source of truth until then) */
    if(!t._vd){ t._vd = true; vineDirtyTendrils.push(t); }
    state.segments++;
    if(Math.random() < 0.3) addLeaf(nx, ny);
    sinceFlower++;
    if(sinceFlower >= bloomEvery()){ sinceFlower = 0; bloomAt(nx, ny, false); }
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
    for(var i = 0; i < stages.length; i++){ if(state.run.flowers >= stages[i].at) idx = i; }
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
    for(var i = 0; i < stages.length; i++){ if(state.run.flowers >= stages[i].at) idx = i; }
    if(idx === stageListSig) return;
    stageListSig = idx;
    var ul = $('stageList');
    ul.innerHTML = '';
    stages.forEach(function(st){
      var li = document.createElement('li');
      if(state.run.flowers >= st.at){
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

