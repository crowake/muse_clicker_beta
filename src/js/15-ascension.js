"use strict";
  /* ================= ascension & tree ================= */
  function treeTotalCost(){
    var sum = 0;
    for(var tid in TREE) sum += TREE[tid].cost;
    return sum;
  }
  function renderAscInfo(){
    $('ascCores').textContent = fmt(state.cores);
    var tsEl = $('treeSummary');
    if(tsEl){
      var ownedN = 0, totalN = 0;
      for(var tid in TREE){ totalN++; if(state.tree[tid]) ownedN++; }
      tsEl.textContent = t('asc.treeSummary', { owned: ownedN, total: totalN, cost: fmt(treeTotalCost()), cores: fmt(state.cores) });
    }
    var tscEl = $('tsCores');
    if(tscEl) tscEl.textContent = t('asc.coresHeld', { cores: fmt(state.cores) });
    var bd = coreBreakdown(capAscensionNow());
    var pend = bd.total;
    var req = ascRequirement();
    /* alpha.163: the card note's requirement value is filled here
       through fmt() so it follows the notation setting (the static
       text used to hardcode 1億, outside the setting entirely).
       renderAscInfo runs on every refresh, and the notation buttons
       call refresh(), so a notation switch updates the note too. */
    var reqEl = $('ascReqVal');
    if(reqEl) reqEl.textContent = fmt(req);
    var info = '';
    if(canAscend()){
      info = coreForecastHTML(bd);
    }else{
      var pct = Math.min(100, bnLog10(state.run.dew) === -Infinity ? 0 : Math.pow(10, bnLog10(state.run.dew) - 8) * 100);
      info = t('asc.requirement', { req: fmt(req), now: fmt(state.run.dew), pct: pct.toFixed(1) }) + coreForecastHTML(bd);
    }
    if(!state.limitBroken && bnLog10(state.run.dew) >= 200){
      if(capRevealed()){
        info += '<br>' + t('asc.capHintRevealed');
      }else{
        info += '<br>' + t('asc.capHintVague');
      }
    }
    if(state.limitBroken){
      info += '<br>' + t('asc.limitBroken');
      var mysPend = pendingMystery();
      if(mysPend > 0){
        info += '<br>' + t('asc.primalPending', { amount: fmt(mysPend) });
      }else{
        info += '<br>' + t('asc.primalSupply');
      }
    }
    var cdLeft = ascCooldownLeft();
    if(cdLeft > 0){
      var cdSec = Math.ceil(cdLeft / 1000);
      var cdTxt = Math.floor(cdSec / 60) + '分' + (cdSec % 60) + '秒';
      info += '<br>' + t('asc.cooldown', { left: cdTxt, mins: Math.round(ascCooldownMs() / 60000), tail: state.limitBroken ? t('asc.cooldownTailPrimal') : '' });
    }
    if(ceilingHoldActive() && bnCmp(state.run.dew, CAP_BN) >= 0){
      info += '<br>' + t('asc.ceilingHold');
    }
    var infoNamed = named(info);
    setHtmlIf($('ascInfo'), infoNamed);
    $('ascendBtn').disabled = !canAscend();
    renderEvTree();
    renderPtreeCard();
  }
  function renderAsc(){ renderAscInfo(); renderTree(); }

  /* ---- Chain purchase （前提込みのまとめ買い）— a regular feature,
     not a cheat. Trees are permanent, so they survive ascensions;
     what repeats every run is not re-buying the tree but growing
     INTO it: a player who wants a deep node otherwise clicks the
     whole prerequisite chain one node at a time. One tap on
     「前提込みで解放」 buys the target together with every
     prerequisite it still needs, root-first in dependency order.
     It is all-or-nothing: if the hand cannot cover the chain's
     total, the bulk purchase cannot happen at all (the button
     shows 購入できない, disabled, with a greyed-out icon) —
     there is no part-way buying. Unrevealed nodes are never
     bought (a hidden branch stays hidden), exactly as if the
     player were clicking through by hand. Used by the root
     tree's map screen; each caller supplies its defs, owned map,
     reveal check and payment. (The list-form trees that also
     used it were retired — the mystery list in alpha.87, when
     the second layer unified into the primal map.) ---- */
  function treeChainOrder(byId, targetId){
    var order = [], seen = {};
    (function visit(id){
      if(seen[id]) return;
      seen[id] = 1;
      var n = byId[id];
      if(!n) return;
      n.req.forEach(visit);
      order.push(n);
    })(targetId);
    return order;
  }
  /* The still-unowned part of the chain to targetId, its total
     cost, and whether any link is still unrevealed (blocked). */
  function treeChainPlan(byId, ownedMap, targetId, revealedFn){
    var chain = treeChainOrder(byId, targetId).filter(function(n){ return !ownedMap[n.id]; });
    var total = 0;
    chain.forEach(function(n){ total += n.cost; });
    var blocked = !!revealedFn && chain.some(function(n){ return !revealedFn(n); });
    return { chain: chain, total: total, blocked: blocked };
  }
  /* ---- Bulk-unlock confirmation: one tap on a chain purchase
     can spend a whole road of currency at once, so unless the
     player has turned the confirmation off in the settings, a
     modal spells out the road first (target, node count, total
     cost). Single-node unlocks never ask. A chain whose total
     exceeds the hand never reaches this gate — it cannot be
     bought at all. ---- */
  var pendingChainBuy = null;
  function gateChainBuy(name, plan, balance, currencyLabel, run){
    if(plan.total > balance) return;
    if(!state.settings || state.settings.chainConfirm === false){ run(); return; }
    pendingChainBuy = run;
    var txt = '前提のノードも含めて、<b>' + name + '</b> まで <b>' + plan.chain.length + ' ノード</b>をまとめて解放するわ。<br>合計で <b>' + currencyLabel + ' ' + fmt(plan.total) + ' 個</b>を使うの。';
    $('chainConfirmText').innerHTML = txt;
    openModal('chainModal');
  }
  $('chainCancel').addEventListener('click', function(){ pendingChainBuy = null; closeModal('chainModal'); });
  $('chainConfirm').addEventListener('click', function(){
    var f = pendingChainBuy; pendingChainBuy = null;
    closeModal('chainModal');
    if(f) f();
  });
  function buyTreeChain(byId, ownedMap, target, opts){
    if(!target || ownedMap[target.id]) return 0;
    var plan = treeChainPlan(byId, ownedMap, target.id, opts.revealed);
    if(plan.blocked || !plan.chain.length) return 0;
    /* All-or-nothing guard: when the caller supplies the current
       balance, a chain whose total exceeds it buys nothing at
       all — never a part-way prefix of the road. */
    if(typeof opts.balance === 'number' && plan.total > opts.balance) return 0;
    var bought = 0;
    for(var i = 0; i < plan.chain.length; i++){
      var n = plan.chain[i];
      /* the per-node gate reads the root tree's declared mode
         (alpha.106): the chain walk serves the AND root tree,
         whose road is the full prerequisite closure above. */
      if(!reqsMet(n, TREE_REQ_MODE, function(r){ return ownedMap[r]; })) break;
      if(!opts.pay(n)) break;
      ownedMap[n.id] = true;
      bought++;
    }
    if(!bought) return 0;
    var reached = !!ownedMap[target.id];
    if(opts.say) opts.say(bought, reached);
    toast(reached
      ? '前提込みで <b>' + (opts.nameOf ? opts.nameOf(target) : target.name) + '</b> まで ' + bought + ' ノードを解放したわ'
      : '<b>' + bought + ' ノード</b>を解放したわ（' + (opts.nameOf ? opts.nameOf(target) : target.name) + ' までは通貨が届かなかった）', 'ntTreeBulk');
    fanfare();
    refresh();
    saveGame(true);
    return bought;
  }
  /* Event branch （兆し）: the nodes are ordinary ascension-tree
     nodes now (state.tree, bought through the radial map like the
     fruit-garden branch). state.evtree is only read so saves from
     the old separate list-tree keep their purchases; migrateTree
     folds them into state.tree on load. */
  function evOwned(id){ return !!(state.tree[id] || (state.evtree && state.evtree[id])); }
  function renderEvTree(){
    var sum = $('evTreeSummary');
    if(!sum) return;
    var ownedN = EVTREE.filter(function(n){ return evOwned(n.id); }).length;
    setTxtIf(sum, '「兆し」の枝（大樹のイベント分岐）：' + ownedN + ' / ' + EVTREE.length + ' ノード解放・現在のイベント：間隔 ×' + evIntervalMult().toFixed(2) + '・効果の強さ +' + Math.round((evPowMult() - 1) * 100) + '%・持続時間 +' + Math.round((evTimeMult() - 1) * 100) + '%・フラワーフィーバー ' + feverMult() + '倍（解放は上のツリー画面から）');
  }
