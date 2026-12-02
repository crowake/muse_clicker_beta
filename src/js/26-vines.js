"use strict";
  /* ================= vines （巡る蔦） ============================
     The e200 band's layer: the plant kingdom's main act, and the
     source of Muse's own power — the vine itself. Two-stage
     unlock like the other layers: the e200-band blessing 根源の
     蔦の恵み for the run; the tree node 巡る蔦 (off the crown)
     makes it permanent. The web （巡り） grows from the OTHER
     layers' development this run — bloomed flowers, the pollinated
     stock, the chirping stock, growing plants (garden + groves) —
     so the more of the forest is alive, the faster the vine
     spreads. Its lift is the web's own log weight plus the
     lifetime woven weight. (The former network amplification — a
     share of the other layers' combined log lift added again —
     was retired in the e200 redesign STAGE 1: the vine now grows
     on its own and is allocated to quests; see the vine2 section.)
     The per-run web resets at ascension; the lifetime woven total
     persists and lifts production even in runs where the vine is
     closed. */
  var VINE_RATE = 0.25;             /* web per second per network point */
  var VINE_WEB_LOG = 2.5;           /* the web's own log weight */
  var VINE_WOVEN_LOG = 1.0;         /* lifetime woven weight */
  var VINE_AMP = 0.15;              /* retired: former network amplification share (kept only so old references read 0-effect; vineBoostLog no longer uses it) */
  function vineUnlocked(){ return !!((state.tree && state.tree.vn_home) || (state.once && state.once.vineroot)); }
  /* Network points: how much living forest the vine has to climb.
     Each source contributes on a log scale (stocks) or directly
     (plants), so every layer feeds the web and none dominates. */
  function vinePoints(){
    var p = 0;
    p += Math.log10(1 + (state.flowers || 0));
    if(state.bee) p += Math.log10(1 + (state.bee.pollinated || 0));
    if(state.bird) p += Math.log10(1 + (state.bird.song || 0));
    p += totalPlants(Date.now());
    return p;
  }
  function vineRate(){
    if(!vineUnlocked()) return 0;
    return VINE_RATE * vinePoints() * (state.tree.vn_deep ? 2 : 1);
  }
  /* beta.18 return acceleration （復帰加速）: below the remembered
     peak, the web additionally regrows at (peak − web) × N per
     second. N is a plain rate: base 0.005/s, doubled by the tree
     node 束ねる蔦 (vn_bind), and scaled by (1 + vine2.retPow)
     from the 深く根を張る repeatables. Never throws on a missing
     or broken vine2. */
  function vineReturnN(){
    var n = 0.005;
    if(state.tree && state.tree.vn_bind) n *= 2;
    try{
      var v2 = state.vine2;
      if(v2 && typeof v2 === 'object'){
        var rp = Number(v2.retPow);
        if(isFinite(rp) && rp > 0) n *= (1 + rp);
      }
    }catch(e){}
    return n;
  }
  function vineGrow(dt){
    var v = state.vine;
    if(!v) return;
    /* the 蔦 harvest passive frames the vine category: the web
       itself spreads faster by its factor. The 蔦 SPECIALIZED
       passive speeds the vine's OWN accumulation (web and the
       lifetime woven alike — this one accumulation feeds both)
       as a separate frame. */
    var g = vineRate() * passiveMult('tsuta') * spTsutaSpeedMult() * dt;
    /* alpha.77: web / woven accumulate through dblAddSat —
       their readers are log10(1 + x) (vineBoostLog), so the
       saturated ceiling value is the finite continuation;
       the pre-fix Infinity here fed straight back into
       vineBoostLog and zeroed production. */
    if(g > 0){ v.web = dblAddSat(v.web, g); v.woven = dblAddSat(v.woven, g); }
    /* beta.18: track the high-water mark, then apply the return
       bonus to the WEB ONLY. The bonus must never land in woven:
       woven counts only the base growth, so the lifetime total
       and the peak stay different things. The bonus also never
       pushes the peak up. Online only, like the base growth
       (offline settlement never calls vineGrow). */
    if((v.web || 0) > (v.peak || 0)) v.peak = v.web;
    if((v.web || 0) < (v.peak || 0) && dt > 0){
      var bonus = (v.peak - v.web) * vineReturnN() * dt;
      if(bonus > 0) v.web = dblAddSat(v.web, bonus);
    }
  }
  function vineBoostLog(othersLog){
    /* othersLog is accepted for signature compatibility with the
       debug breakdown, but the vine no longer amplifies the other
       layers: the amplification term was retired in the e200
       redesign (STAGE 1). What remains is the vine's own weight —
       the lifetime woven term (always) and, while unlocked, the
       web's own term with the 蔦の種 multiplier and the 蔦 harvest
       passive's log. */
    if(!state.vine) return digPropLogSum('vinelog');
    var L = 0;
    /* dig equipment (STAGE 3): equipped vinelog properties add
       into the vine's own log weight */
    L += digPropLogSum('vinelog');
    var wv = state.vine.woven || 0;
    if(wv > 0) L += VINE_WOVEN_LOG * Math.log10(1 + wv);
    if(vineUnlocked()){
      var w = state.vine.web || 0;
      if(w > 0) L += VINE_WEB_LOG * Math.log10(1 + w) + Math.log10(seedMult('tsuta')) + passiveLog('tsuta');
    }
    return L;
  }
  function checkVineActive(){
    if(!state.vine) return;
    if(vineUnlocked() && !state.vine.started){
      state.vine.started = true;
      notifyNew('vine', '巡る蔦');
      sayPriority('{PlayerName}、感じて……？ 私の蔦が、森全体に巡り始めたわ。これから蔦は伸び続けて、伸びた分だけ私の手が増えていく。どこへ手を伸ばすかは、{PlayerName}が決めてちょうだい。これが、私の力の根源よ。');
    }
  }
