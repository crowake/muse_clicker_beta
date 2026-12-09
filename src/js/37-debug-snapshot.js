"use strict";
  /* ================= definition snapshot for the debug page =================
     The debug page (assets/debug.html) cannot fetch this file in the
     Muse app distribution (every candidate URL 404s), so the game
     publishes its own definitions — read-only, no game state — as a
     JSON snapshot under a dedicated localStorage key on every boot.
     The debug page reads that snapshot to build its CSV exports.
     This writes ONLY the key below; the save keys are untouched and
     nothing here mutates game state. */
  var DEFS_KEY = LINE_KEY_PREFIX + "defs-v1";
  function publishDefsSnapshot(){
    try{
      var treeFlat = [];
      TREE_ROWS.forEach(function(row){ row.forEach(function(n){
        treeFlat.push({ id:n.id, name:n.name, cost:n.cost, req:(n.req||[]).slice(), desc:n.desc });
      }); });
      var snap = {
        v: 1,
        gameVersion: GAME_VERSION,
        savedAt: Date.now(),
        upgrades: UPGRADES.map(function(u){ return { id:u.id, name:u.name, desc:u.desc, base:u.base, growth:u.growth, max:u.max||0, max4:u.max4||0 }; }),
        once: ONCE.map(function(d){
          var o = { id:d.id, name:d.name, desc:d.desc };
          if(typeof d.cost === 'number') o.cost = d.cost;
          if(typeof d.costLog === 'number') o.costLog = d.costLog;
          if(d.mult) o.mult = d.mult;
          if(typeof d.exp === 'number') o.exp = d.exp;
          if(typeof d.tapPct === 'number') o.tapPct = d.tapPct;
          if(typeof d.bloom === 'number') o.bloom = d.bloom;
          if(typeof d.soilAccel === 'number') o.soilAccel = d.soilAccel;
          if(typeof d.humusYield === 'number') o.humusYield = d.humusYield;
          if(d.bee) o.bee = true;
          if(d.soil) o.soil = true;
          if(d.fruit) o.fruit = true;
          if(d.bird) o.bird = true;
          if(d.vine) o.vine = true;
          return o;
        }),
        msTable: MS_TABLE.map(function(t){ return { upg:t.upg, steps:t.steps.map(function(s){ return [s[0], s[1]]; }) }; }),
        treeFlat: treeFlat,
        ceilTree: CEILTREE.map(function(n){ return { id:n.id, name:n.name, cost:n.cost, req:(n.req||[]).slice(), desc:n.desc, revealText:n.revealText||'' }; }),
        mTree: MTREE.map(function(n){ return { id:n.id, name:n.name, cost:n.cost, req:(n.req||[]).slice(), desc:n.desc }; }),
        pTree: PTREE.map(function(n){ return { id:n.id, name:n.name, cost:n.cost, req:(n.req||[]).slice(), desc:n.desc }; }),
        /* alpha.87: the unified primal tree (chain reqs, repeat
           flag) — the debug page's catalog prefers this when the
           snapshot carries it */
        primal: PRIMAL.map(function(n){ return { id:n.id, name:n.name, cost:n.cost, req:(n.req||[]).slice(), desc:n.desc, repeat:n.repeat ? 1 : 0 }; }),
        /* alpha.157: ladder categories carry their steps on the
           ladders, not the category — flatten them into the
           stepBonus/stepLogBonus-aware per-achievement rows so
           the debug page keeps a complete catalog */
        achCats: ACH_CATS.map(function(c){
          if(!c.ladders) return { id:c.id, label:c.label, steps:c.steps.slice(), names:c.names.slice(), rewards:c.rewards ? c.rewards.slice() : null, bonus:{ type:c.bonus.type, pct:c.bonus.pct }, unit:c.unit, logBonus:c.logBonus ? 1 : 0, stepBonus:c.stepBonus || null, stepLogBonus:c.stepLogBonus || null };
          var steps = [], names = [], rewards = [], units = [], bonuses = [];
          /* alpha.177: a ladder-level stepBonus (the primal
             story ladder's rung 1) wins over the ladder bonus,
             mirroring the ACHS builder, so the catalog shows
             the rung's real grant */
          c.ladders.forEach(function(L){ L.steps.forEach(function(th, i){ steps.push(th); names.push(L.names[i]); rewards.push(L.rewards ? L.rewards[i] : null); units.push(L.unit); var sb = (L.stepBonus && L.stepBonus[th] != null) ? L.stepBonus[th] : ((c.stepBonus && c.stepBonus[th] != null) ? c.stepBonus[th] : null); bonuses.push(sb != null ? { type:'all', pct:sb } : { type:(L.bonus || {}).type || 'all', pct:(L.bonus || {}).pct || 0 }); }); });
          return { id:c.id, label:c.label, steps:steps, names:names, rewards:rewards, bonuses:bonuses, bonus:{ type:c.bonus ? c.bonus.type : 'all', pct:c.bonus ? c.bonus.pct : 0 }, unit:units.join(' ／ '), logBonus:(c.logBonus || c.ladders.some(function(L){ return !!L.logBonus; })) ? 1 : 0, ladders:c.ladders.map(function(L){ return L.prefix; }) };
        })
      };
      localStorage.setItem(DEFS_KEY, JSON.stringify(snap));
    }catch(e){}
  }
