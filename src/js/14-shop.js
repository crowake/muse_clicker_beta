"use strict";
  /* ================= shop rendering ================= */
  var upgEls = {}, onceEls = {}, msEls = {};
  /* alpha.105: the purchase panel's two subtabs. The selection
     is the settings key shopTab ('upg' / 'once', schema in
     06-state), so it persists across visits, reloads and
     ascensions; applyShopTab only flips which of the two cards
     is shown inside pane-shop and marks the active button —
     both lists keep rendering exactly as before underneath.
     alpha.109: the bar itself moved out of the pane, pinned
     directly above the taskbar. alpha.112: it now lives in the
     subtaskbar, the menu's second row, declared in PANEL_SUBTABS
     (see 33-panels) and folded with the drawer itself; nothing
     here depends on where the bar sits. */
  function shopTabNow(){ return state.settings.shopTab === 'once' ? 'once' : 'upg'; }
  function applyShopTab(){
    var t = shopTabNow();
    var up = $('shopUpgrades'), on = $('shopOnce'), bar = $('shopSubtabs');
    if(up) up.style.display = (t === 'upg') ? '' : 'none';
    if(on) on.style.display = (t === 'once') ? '' : 'none';
    if(bar) bar.querySelectorAll('button[data-shoptab]').forEach(function(b){
      var on2 = b.getAttribute('data-shoptab') === t;
      b.classList.toggle('active', on2);
      b.setAttribute('aria-pressed', on2 ? 'true' : 'false');
    });
    /* alpha.158 （あけ決定 2026-12-05): the subtab rule — the
       shown subtab's news clears here, at the moment the
       subtab is what the open pane displays (pane open on
       this subtab, or a switch onto it); the other subtab's
       news survives a pane opening untouched. */
    if(paneOpen('shop')) clearNewsSubtab('shop:' + t);
  }
  function buildShop(){
    var subBar = $('shopSubtabs');
    if(subBar){
      subBar.querySelectorAll('button[data-shoptab]').forEach(function(b){
        b.addEventListener('click', function(){
          setSetting('shopTab', b.getAttribute('data-shoptab') === 'once' ? 'once' : 'upg');
          applyShopTab();
          saveGame(true);
        });
      });
    }
    var bulkBar = $('bulkBar');
    if(bulkBar){
      bulkBar.querySelectorAll('button[data-bulk]').forEach(function(b){
        b.addEventListener('click', function(){
          var v = b.getAttribute('data-bulk');
          setSetting('bulkMode', (v === 'max') ? 'max' : (Number(v) || 1));
          refreshShop();
          saveGame(true);
        });
      });
    }
    var obBtn = $('onceBulkBtn');
    if(obBtn) obBtn.addEventListener('click', buyAllOnce);
    var list = $('upgList');
    list.innerHTML = '';
    UPGRADES.forEach(function(def){
      var row = document.createElement('div');
      row.className = 'upg'; row.id = 'upg_' + def.id;
      row.innerHTML =
        '<div class="ic" aria-hidden="true">' + def.icon + '</div>' +
        '<div class="body"><div class="name">' + named(def.name) + '<span class="lv"></span><span class="owned locktag" style="display:none;">未解放</span><span class="newtag" style="display:none;">新規</span></div>' +
        '<div class="desc">' + upgDescText(def) + '</div><div class="after" style="display:none;"></div></div>' +
        '<button type="button">育てる<span class="cost"></span></button>';
      var btn = row.querySelector('button');
      btn.addEventListener('click', function(){ buyUpgrade(def); });
      /* v3.6.6: help opens only from the section (?) button — a row tap must never open it (buying-spree mis-taps). */
      rowHelpTap(row, btn, 'help-upgrades', { noRowTap:true });
      list.appendChild(row);
      upgEls[def.id] = { row: row, btn: btn, lv: row.querySelector('.lv'), cost: row.querySelector('.cost'), lock: row.querySelector('.locktag'), desc: row.querySelector('.desc'), after: row.querySelector('.after'), newEl: row.querySelector('.newtag') };
    });
    var olist = $('onceList');
    olist.innerHTML = '';
    /* The purchase list is sorted by price, cheapest first — regular
       one-time blessings and milestone blessings interleaved. The
       tree discount multiplies every price in this list by the same
       factor, so ordering by undiscounted base price (in log space)
       is ordering by the price actually paid, permanently. The
       relative visibility filter is untouched; only the order moved. */
    var shopItems = [];
    ONCE.forEach(function(def){
      shopItems.push({ kind:'once', def:def, key: (def.costLog != null ? def.costLog : Math.log10(def.cost)) });
    });
    MILESTONES.forEach(function(def){
      var u = UPG_BY_ID[def.upg];
      shopItems.push({ kind:'ms', def:def, key: upgRawLogAt(u, def.need) + 1 });
    });
    shopItems.sort(function(a, b){ return a.key - b.key; });
    shopItems.forEach(function(item){
      var def = item.def;
      var row = document.createElement('div');
      if(item.kind === 'once'){
        row.className = 'upg'; row.id = 'once_' + def.id;
        row.innerHTML =
          '<div class="ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8.5" stroke="#c9a227" stroke-width="1.8"/><path d="M12 6.5l1.7 3.4 3.8.6-2.7 2.7.6 3.8L12 15.4 8.6 17l.6-3.8-2.7-2.7 3.8-.6z" fill="#e9b949"/></svg></div>' +
          '<div class="body"><div class="name"><span class="nname">' + onceName(def) + '</span><span class="owned" style="display:none;">恵み中</span><span class="newtag" style="display:none;">新規</span></div>' +
          '<div class="desc">' + (onceMasked(def) ? '名も、力も、まだ伏せられている。' : named(def.desc) + '（' + fxText(def) + '）') + '</div></div>' +
          '<button type="button">受ける<span class="cost"></span></button>';
        var btn = row.querySelector('button');
        btn.addEventListener('click', function(){ buyOnce(def); });
        /* v3.6.6: same purchase-tab rule as the normal upgrades — help only from the (?) button, never a row tap. */
        rowHelpTap(row, btn, 'help-once', { noRowTap:true });
        olist.appendChild(row);
        onceEls[def.id] = { row: row, btn: btn, cost: row.querySelector('.cost'), owned: row.querySelector('.owned'), nameEl: row.querySelector('.nname'), descEl: row.querySelector('.desc'), newEl: row.querySelector('.newtag') };
      }else{
        /* Milestone rows exist from the start but stay hidden until
           their upgrade reaches the landmark level. */
        row.className = 'upg'; row.id = 'ms_' + def.id;
        row.style.display = 'none';
        row.innerHTML =
          '<div class="ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="#a87f14" stroke-width="1.8" stroke-linecap="round"><path d="M12 21c0-6 1-10 5-14"/><path d="M12 13C9 13 6.5 11 6 7.5 9.5 7.5 12 9.5 12 13Z" fill="#c9a227" stroke="none"/><path d="M13 8c.3-3 2-5 5-5.5C18 6 16.5 8 13 8Z" fill="#e9b949" stroke="none"/></svg></div>' +
          '<div class="body"><div class="name">' + named(def.name) + '<span class="lv">節目の恵み</span><span class="newtag" style="display:none;">新規</span></div>' +
          '<div class="desc">' + msDesc(def) + '</div></div>' +
          '<button type="button">受ける<span class="cost"></span></button>';
        var btn2 = row.querySelector('button');
        btn2.addEventListener('click', function(){ buyMs(def); });
        /* v3.6.6: same purchase-tab rule — help only from the (?) button, never a row tap. */
        rowHelpTap(row, btn2, 'help-once', { noRowTap:true });
        olist.appendChild(row);
        msEls[def.id] = { row: row, btn: btn2, cost: row.querySelector('.cost'), newEl: row.querySelector('.newtag') };
      }
    });
    applyShopTab();
  }
  /* The four late regular upgrades （露の収穫壺・星屑の精霊・菌糸の
     回路・太陽の共鳴, marked late:true) start locked: they wake only
     once the ascension tree's root node 大樹の根源 is owned. Levels a
     save already holds keep working — the lock only gates buying. */
  function upgLocked(def){ return !!def.late && !state.tree.root; }
  /* Cap breaks （上限突破）: the pacing spine of the long climb to
     the fruit garden (gate at e60 since alpha.175) — granted as the
     REWARD of the 到達 achievements, not automatically on reaching
     the band. Earning
     the e17 achievement (reach_t17) applies tier 1: the level caps of
     the capped regular upgrades break (max -> max2) and all
     production lifts x5, sized to carry growth to about e48. The
     e50 achievement (reach_t50) applies tier 2: caps break again
     (max2 -> max3) and production lifts to x25 in total, sized to
     carry growth to about e97 — past the fruit-garden connection,
     which since alpha.175 takes over at e60. The e125 achievement
     (reach_t125, which also pays its orchard plot as before)
     applies tier 3: caps
     break again (max3 -> max4, Lv.100) and production lifts to
     x125 in total. Prices past Lv.75 surge (see upgRawLogAt), so
     the new stretch is a long slope paced to summit around e245,
     just before the critical zone. Achievements are permanent, so
     once a break is earned it stays earned — and because this
     reads state.ach directly, a forest that already holds
     reach_t125 receives tier 3 retroactively. */
  function capBreakTier(){
    var t = 0;
    if(state.ach && state.ach.reach_t17) t = 1;
    if(state.ach && state.ach.reach_t50) t = 2;
    if(state.ach && state.ach.reach_t125) t = 3;
    return t;
  }
  function effMax(def){
    if(!def.max) return 0;
    var t = capBreakTier();
    if(t >= 3 && def.max4) return def.max4;
    if(t >= 2 && def.max3) return def.max3;
    if(t >= 1 && def.max2) return def.max2;
    return def.max;
  }
  function buyUpgrade(def){
    if(upgLocked(def)) return;
    var emB = effMax(def);
    if(emB && state.lv[def.id] >= emB) return;
    var bulk = calcBulk(def);
    if(!bulk.n || bnCmp(state.dew, bulk.cost) < 0) return;
    state.dew = bnSub(state.dew, bulk.cost);
    state.lv[def.id] += bulk.n;
    state.stats.upgradesBought += bulk.n;
    if(def.id === 'power') say('つるの力が強くなったわ。' + playerName() + 'のタップ、もっと実るわよ。');
    else if(def.id === 'spirit') say('精霊が来てくれたわ。' + playerName() + 'が休んでいても、森は育つの。');
    else if(def.id === 'bloom') say('大輪の花の素よ。これで、もっとたくさん咲くわ。');
    else if(def.id === 'crystal') say('水晶が共鳴してる……森全体の実りが増したわ。');
    else if(def.id === 'roots') say('根が深く張ったわ。精霊たちの働きが冴えるはず。');
    else if(def.id === 'dewpot') say('露の収穫壺よ。夜露の一滴まで、無駄にしないわ。');
    else if(def.id === 'starspirit') say('星屑の精霊が降りてきたわ。格の違う働きをしてくれるはず。');
    else if(def.id === 'mycelium') say('菌糸の回路が森の底に広がったわ。精霊たちの連携が冴えるの。');
    else if(def.id === 'sunres') say('太陽と水晶が共鳴してる……森全体が光を浴びて育つわ。');
    checkAchievements();
    refresh();
    saveGame(true);
  }
  /* State change of receiving a one-time blessing, shared by the
     single purchase and the bulk purchase below. Callers own the
     guards, the lines and the refresh/save. */
  function applyOncePurchase(def){
    state.dew = bnSub(state.dew, onceCost(def));
    state.once[def.id] = true;
    onceVersion++; /* aggregate caches: the owned set just changed */
    state.stats.onceBought = (state.stats.onceBought || 0) + 1;
    var owned = 0; for(var k in state.once){ if(state.once[k]) owned++; }
    if(owned > state.stats.maxOnceOwned) state.stats.maxOnceOwned = owned;
  }
  function buyOnce(def){
    if(state.once[def.id]) return;
    if(blessSealedOnce(def)) return;
    if(onceLayerPermanent(def)) return;
    if(def.primal && state.stats && state.stats.primalBought) return;
    /* 原初の恵み：根の力コンプが必須。姿を現した後は、価格が
       足りていればボタンも押せる（＝購入を試みることはできる）が、
       未コンプでは購入が成立せず、世界の側からの拒絶として
       トーストだけが出る。しずくは減らず、恵みも残る。ゲートは
       価格チェックより前に置く：ボタンが押せる時点で価格は
       足りているので、弾く理由は常に「根の力」になる。 */
    if(def.primal && !rootTreeComplete()){
      toast('何かが足りなくて手が届かない。自然の力である根の力を先に制覇するべきかもしれない', 'ntShop', true);
      return;
    }
    if(bnCmp(state.dew, onceCost(def)) < 0) return;
    applyOncePurchase(def);
    if(def.primal){
      /* トリガーは実績側で保持：一度買うと恵みは二度と並ばない。
         買った瞬間に原初の発見が始まる（βでは BetaCheat の異変
         タイマーへ __betaPrimalStart 経由で接続。フックが無い
         環境では何も起きない）。 */
      state.stats.primalBought = true;
      say('……受けてしまったわね。何かが、森の奥で静かに目覚めた気がする。');
      toast('一度きりの恵み <b>原初の恵み</b> を受けたわ', 'ntShop');
      if(typeof __betaPrimalStart !== 'undefined' && __betaPrimalStart) __betaPrimalStart();
      checkAchievements();
      refresh();
      saveGame(true);
      return;
    }
    say('「' + onceName(def) + '」を受けたわ。この周回、森がぐっと豊かになるはず。');
    toast('一度きりの恵み <b>' + onceName(def) + '</b> を受けたわ', 'ntShop');
    checkAchievements();
    refresh();
    /* persist a purchase the moment it happens — an unlock (the bee
       blessing above all) must never depend on the next autosave */
    saveGame(true);
  }
  function applyMsPurchase(def){
    state.dew = bnSub(state.dew, msCost(def));
    state.ms[def.id] = true;
    msVersion++; /* aggregate caches: the owned set just changed */
  }
  function buyMs(def){
    if(state.ms[def.id]) return;
    if(blessSealedMs(def)) return;
    if(upgLocked(UPG_BY_ID[def.upg])) return;
    if(state.lv[def.upg] < def.need) return;
    if(bnCmp(state.dew, msCost(def)) < 0) return;
    applyMsPurchase(def);
    say('節目の恵み「' + def.name + '」を受けたわ。' + UPG_BY_ID[def.upg].name + 'の実りが ' + def.mult + ' 倍になったの。');
    toast('節目の恵み <b>' + def.name + '</b>（' + UPG_BY_ID[def.upg].name + ' ×' + def.mult + '）を受けたわ', 'ntShop');
    checkAchievements();
    refresh();
    saveGame(true);
  }
  /* Blessing bulk purchase （恵みの一括購入）— the reward of the
     自然転輪 5回 achievement 森の輪廻 (asc_t5). One tap receives,
     cheapest first, every blessing the dew on hand covers: regular
     one-time blessings and milestone blessings alike, under exactly
     the same guards as the single purchases. Anything affordable is
     already on the shop list (holding the full price implies the
     "half the price" visibility rule), so the bulk pass and the
     visible list can never disagree. Buying one by one stays
     available for players who want to choose. */
  /* β cheat override: the beta-only cheat vault can also hold this
     gate open (__betaCheatUnlocks, published by BetaCheat from
     its own storage key). The achievement itself is NOT granted, so
     no achievement bonus leaks into balance testing. Inert wherever
     the cheat block does not exist. */
  function onceBulkUnlocked(){
    return !!(state.ach && state.ach.asc_t5) ||
      (typeof __betaCheatUnlocks !== 'undefined' && !!__betaCheatUnlocks.onceBulk);
  }
  function buyAllOnce(){
    if(!onceBulkUnlocked()) return;
    var items = [];
    ONCE.forEach(function(def){
      items.push({ kind:'once', def:def, key:(def.costLog != null ? def.costLog : Math.log10(def.cost)) });
    });
    MILESTONES.forEach(function(def){
      var u = UPG_BY_ID[def.upg];
      items.push({ kind:'ms', def:def, key: upgRawLogAt(u, def.need) + 1 });
    });
    items.sort(function(a, b){ return a.key - b.key; });
    var bought = 0;
    var guard = 0;
    var progressed = true;
    while(progressed && guard++ < 30){
      progressed = false;
      items.forEach(function(item){
        var def = item.def;
        if(item.kind === 'once'){
          if(state.once[def.id] || onceLayerPermanent(def)) return;
          if(blessSealedOnce(def)) return;
          /* 原初の恵みは一括購入の対象外：根の力のゲートを黙って
             通したり、誤って発見を始めてしまったりしないよう、
             必ず自分の手で1つずつ受けるものとして残す。 */
          if(def.primal) return;
          if(bnCmp(state.dew, onceCost(def)) < 0) return;
          applyOncePurchase(def);
          bought++;
          progressed = true;
        }else{
          if(state.ms[def.id]) return;
          if(blessSealedMs(def)) return;
          if(upgLocked(UPG_BY_ID[def.upg])) return;
          if(state.lv[def.upg] < def.need) return;
          if(bnCmp(state.dew, msCost(def)) < 0) return;
          applyMsPurchase(def);
          bought++;
          progressed = true;
        }
      });
    }
    if(!bought) return;
    say('買える恵みを、まとめて受けたわ（' + bought + ' 種）。この周回の森が、一気に豊かになったはず。');
    toast('恵みを <b>' + bought + ' 種</b> まとめて受けたわ', 'ntShop');
    checkAchievements();
    refresh();
    saveGame(true);
  }
  /* One-time blessing visibility — relative, inflation-following filter.
     A blessing appears only when it is within reach of the current forest:
       (a) its price can be covered by one day of auto production, or
       (b) the dew on hand has come close to its price (>= half the price).
     Both yardsticks are relative to current production / holdings, so the
     visible band widens automatically as the economy inflates.
     Purchased blessings are always hidden (they live in the stats tab). */
  var ONCE_CLOSE_RATIO = 0.5; /* "close" = holding at least half the price */
  /* Spoiler gate for the forced ascension at the old ceiling: until
     it has actually happened (first cap, or the limit break that can
     only follow it), nothing in the UI, descriptions, stats or lines
     may name or explain it. After it happens, records and displays
     are unrestricted. */
  function capRevealed(){ return (state.stats.caps || 0) > 0 || !!state.limitBroken; }
  var ONCE_SPOILER_IDS = { tapbeyond:1, oldceiling:1, beyondseed:1 };
  /* Masked until the first cap: the listed ids, plus ANY blessing
     whose name mentions 天井 or whose description mentions 天井の先
     — the pattern rule keeps future additions covered too. */
  function onceMasked(def){
    if(capRevealed()) return false;
    return !!ONCE_SPOILER_IDS[def.id] || def.name.indexOf('天井') !== -1 || def.desc.indexOf('天井の先') !== -1;
  }
  function onceName(def){ return onceMasked(def) ? '？？？' : named(def.name); }
  function onceDailyProduction(){ return bnMulNum(perSecond(), 86400); }
  /* Layer-unlock blessings (bee / soil / fruit / bird / vine) pair a
     per-run unlock with a permanent tree node that makes the layer
     stay open. Once that permanent node is owned, the per-run
     blessing has nothing left to unlock: it leaves the shop list
     for good and can no longer be bought. */
  function onceLayerPermanent(def){
    if(def.bee) return !!((state.tree && state.tree.be_home) || (state.primal && state.primal.m_bee));
    if(def.soil) return !!(state.tree && state.tree.so_home);
    if(def.fruit) return !!(state.tree && state.tree.fr_garden);
    if(def.bird) return !!(state.tree && state.tree.bd_home);
    if(def.vine) return !!(state.tree && state.tree.vn_home);
    return false;
  }
  /* 根の力コンプ：大樹ツリー（根の力）の全ノード（95ノード）を
     解放し尽くした状態。原初の恵みの購入条件。ツリーは永続で
     リセットされないので、一度満たせば以後ずっと満たし続ける。 */
  function rootTreeComplete(){
    for(var tid in TREE){ if(!state.tree[tid]) return false; }
    return true;
  }
  /* e250 seal: until the limit break, blessings priced ABOVE
     1.00e250 do not exist for the shop at all — no row, no count,
     no "next blessing" hint, no purchase path (single or bulk).
     The two blessings priced at exactly 1.00e250 stay on the
     shelf: 原初の恵み (primalgift, also exempt via its primal
     flag) and 根源の土 (soilcore) — the strict > comparison is
     what keeps them. Once state.limitBroken stands, the seal
     lifts and every blessing behaves exactly as before. */
  var BLESS_SEAL_BN = bnFromLog10(250); /* exactly 1.00e250 */
  function blessSealedOnce(def){
    return !state.limitBroken && !def.primal && bnCmp(onceCost(def), BLESS_SEAL_BN) > 0;
  }
  function blessSealedMs(def){
    return !state.limitBroken && bnCmp(msCost(def), BLESS_SEAL_BN) > 0;
  }
  /* メインクエストを最後まで辿るまで、原初の恵みは存在自体を
     伏せる（封印中の恵みと同じ扱い）：蔦のメインクエスト15
     『輪が閉じる』が完了するまで、原初の恵みは姿を現さない。
     state.vine2 や quests が未生成のセーブでも例外を出さず、
     「未完了」として true を返す。 */
  function primalQuestLocked(def){
    if(!def.primal) return false;
    var mq15 = state.vine2 && state.vine2.quests && state.vine2.quests.mq15;
    return !(mq15 && mq15.st === 'done');
  }
  function onceIsVisible(def){
    if(state.once[def.id]) return false;
    if(onceLayerPermanent(def)) return false;
    /* 原初の恵みは一度受けたら二度と並ばない（保持は実績側の
       stats.primalBought —— 自然転輪で state.once が戻っても
       姿を見せない）。 */
    if(def.primal && state.stats && state.stats.primalBought) return false;
    /* メインクエスト15『輪が閉じる』完了までは存在自体を伏せる。 */
    if(primalQuestLocked(def)) return false;
    if(bnCmp(onceCost(def), onceDailyProduction()) <= 0) return true;
    if(bnCmp(state.dew, bnMulNum(onceCost(def), ONCE_CLOSE_RATIO)) >= 0) return true;
    return false;
  }
  /* Regular upgrade descriptions show effective values only: the
     single figure in each sentence is the per-level gain already
     scaled by the milestone-blessing multiplier (msMult), so the
     base figure never appears alongside it and no separate
     effective-value note is appended. upgDescText rebuilds the
     text on every refresh, so a milestone blessing that doubles
     an upgrade is reflected in its description number at once. */
  function fmtPlain(n){
    var r = Math.round(n * 100) / 100;
    return String(r);
  }
  function upgDescText(def){
    var ms = msMult(def.id);
    switch(def.id){
      case 'power':      return '1タップでもらえる花のしずくが +' + fmtPlain(ms) + ' / Lv 増える。';
      case 'spirit':     return '精霊が毎秒しずくを集めて蔦を伸ばしてくれる（毎秒 +' + fmtPlain(ms) + ' / Lv）。';
      case 'bloom':      return '花が咲きやすくなり、咲くたびのごほうびしずくが +' + fmtPlain(2 * ms) + ' / Lv 増える。';
      case 'crystal':    return '水晶玉が森全体と共鳴して、すべての生産が +' + fmtPlain(20 * ms) + '% / Lv される。';
      case 'roots':      return '深く張った根が精霊の働きを助け、自動生産が +' + fmtPlain(25 * ms) + '% / Lv される。';
      case 'dewpot':     return '夜露を逃さず溜める壺。1タップの実りがさらに +' + fmtPlain(5 * ms) + ' / Lv 増える。';
      case 'starspirit': return '星屑から生まれた上位の精霊。自動生産が 毎秒 +' + fmtPlain(8 * ms) + ' / Lv 増える。';
      case 'mycelium':   return '森の底を巡る菌糸網が精霊の連携を高め、自動生産が +' + fmtPlain(12 * ms) + '% / Lv される。';
      case 'sunres':     return '太陽の光と水晶が共鳴し、すべての生産が +' + fmtPlain(15 * ms) + '% / Lv される。';
      default:           return named(def.desc);
    }
  }
  /* Same-value guard for the shop's per-tick text writes: assigning
     textContent replaces the text node even when the string is
     unchanged, which churns layout in the visible tab four times a
     second. Only a real change is written. */
  function setTxt(el, t){ t = named(t); if(el && el.textContent !== t) el.textContent = t; }
  /* ==== render standard (beta.28) ====
     Every periodic renderer follows the same four rules:
     1. Culling: a drawer pane that is not open is never rebuilt
        or written to. Opening a pane renders it at once from
        the latest state (openPanel passes force).
     2. Skip: a region whose displayed content has not changed
        is not rebuilt. Change signatures are built from
        DISPLAY units only — never a raw value that moves every
        tick (the old dig floor(prog) sig and the pre-beta.25
        vine total-length sig were exactly that bug).
     3. Rate cap: automatic full rebuilds run at most once per
        second (the vine panel rule from beta.25). Player
        actions always render immediately (force).
     4. Partial update: text-only changes go through setTxt /
        setTxtIf / setHtmlIf (assign only when the value
        actually differs). Full innerHTML rebuilds are
        reserved for structural changes. */
  var RENDER_STD_MS = 1000;
  function paneOpen(key){
    return openPanelKey === key && !!panelDrawerEl && panelDrawerEl.classList.contains('open');
  }
  function setTxtIf(el, t){ if(el && el.textContent !== t) el.textContent = t; }
  function setHtmlIf(el, html){ if(el && el.innerHTML !== html) el.innerHTML = html; }
  var renderStdLast = {};
  /* Gate for rule 3. Callers check their signature FIRST and
     commit it only after this returns true, so a blocked pass
     retries later with the latest state (the vine2 pattern). */
  function renderStdGate(key, force){
    var now = Date.now();
    if(force){ renderStdLast[key] = now; return true; }
    if(renderStdLast[key] && now - renderStdLast[key] < RENDER_STD_MS) return false;
    renderStdLast[key] = now; return true;
  }
  /* ---- Modal conventions (beta.49) ----------------------------
     Every .modal-wrap is opened and closed ONLY through
     openModal / closeModal below (modalIsOpen for reads), and
     every modal belongs to one of three types. A new modal
     picks its type first and follows that type's manners:
       - confirm (ascModal / chainModal / resetModal): buttons
         only. Any pending action is dropped on cancel. Chain
         alone also answers Escape, in the tree screen's key
         handler, because its gate lives on that screen.
       - pick (plantModal): choosing an entry applies it at
         once and closes; the close button and a tap on the
         dimmed wrap just close. There is no draft to discard.
       - staging (birdModal): edits live in a draft and touch
         the real jobs only when 決定 applies them. Every other
         way out — キャンセル, a backdrop tap, switching to
         another bird — discards the draft with the same toast.
     Display-only modals (offlineModal / storyModal /
     helpPopup / notifyModal — the last one's toggles apply at
     once, like every settings control) close by an explicit button like the confirm
     type, with their own extras kept local: offline focuses
     its close button on open and clears the stored report as
     it closes, story runs its continuation callback after
     closing, help also answers Escape.
     Backdrop taps and Escape are deliberately NOT uniform:
     only the pick and staging types dismiss on a backdrop
     tap. Extending either manner to the confirm / display
     modals is a behaviour change, not a convention fix. */
  function openModal(id){ var m = $(id); if(m) m.classList.add('open'); }
  function closeModal(id){ var m = $(id); if(m) m.classList.remove('open'); }
  function modalIsOpen(id){ var m = $(id); return !!m && m.classList.contains('open'); }
  /* ---- 「強化後」の最終値（通常強化の各行） --------------------
     Each regular-upgrade row shows the FINAL value its channel
     reaches after the purchase the button will actually make
     (the bulk count included): every multiplier in the game —
     one-time and milestone blessings, both trees, achievements,
     planted seeds, harvest passives, active event buffs and the
     production exponent — already folded in. Only the final
     absolute value is shown, never a growth rate.
     Cost control (the reason this is not heavy): the full
     production pipeline is NOT rerun per row. finishProd() scales
     a channel's raw log by the same (1 + exponent) factor whatever
     the level is, and everything else in the pipeline is level-
     independent, so the after-value is the CURRENT cached final
     value shifted in log space by (raw delta x (1 + exponent)) —
     a handful of arithmetic steps per row, reusing the prodCache
     values the tick already computed. The tap channel is split
     into its flat part and its tap-linkage part first (the linkage
     follows per-second production, not the tap's own base), so
     all-production upgrades move both parts correctly. The one
     degenerate case — a channel currently at zero, or a flat part
     too small to recover by subtraction — falls back to a single
     honest pipeline run with the level temporarily bumped.
     Values are computed only while the 購入 panel is open and at
     most once per 900ms; a closed panel costs nothing at all. */
  var afterCache = { key:null, at:0, map:null };
  function afterValuesMap(){
    if(openPanelKey !== 'shop') return null;
    var key = prodKey() + '|' + state.settings.bulkMode + '|' +
      UPGRADES.map(function(d){ return state.lv[d.id]; }).join(',');
    var now = Date.now();
    if(afterCache.map && afterCache.key === key && now - afterCache.at < 900) return afterCache.map;
    var map = computeAfterMap();
    afterCache = { key:key, at:now, map:map };
    return map;
  }
  function computeAfterMap(){
    var map = {};
    var lv = state.lv;
    var expF = 1 + expBoost();
    /* v3.6.2: the three channel values are read once here instead
       of once per upgrade row below (each read re-fingerprinted
       the whole production state). They are pure functions of the
       current state, which does not change during this pass —
       the one exception, fullAfter's temporary level bump, still
       calls the real getters itself — so every row works from
       exactly the values the per-row calls returned. */
    var PS = perSecond(), CG = clickGain(), FB = flowerBonus();
    function logDelta(before, after){
      return (before > 0 && after > 0) ? (Math.log10(after) - Math.log10(before)) : 0;
    }
    function shiftBN(cur, delta){
      if(!cur || !cur.m) return null;
      return bnFromLog10(bnLog10(cur) + delta * expF);
    }
    function baseClick(p, d){ return (1 + p) * msMult('power') + d * 5 * msMult('dewpot'); }
    function baseAuto(s, ss){ return s * msMult('spirit') + ss * 8 * msMult('starspirit'); }
    function pctAuto(r, m){ return 1 + r * 0.25 * msMult('roots') + m * 0.12 * msMult('mycelium'); }
    function allPct(c, s){ return (1 + c * 0.20 * msMult('crystal')) * (1 + s * 0.15 * msMult('sunres')); }
    /* The honest fallback: bump the level, run the real pipeline
       for one channel, restore. Used only where the log-shift
       shortcut has nothing to shift from. */
    function fullAfter(def, n, channel){
      var old = lv[def.id];
      lv[def.id] = (old || 0) + n;
      var v = (channel === 'ps') ? perSecond() : (channel === 'cg') ? clickGain() : flowerBonus();
      lv[def.id] = old;
      return v;
    }
    function autoAfter(def, n, delta){
      var after = shiftBN(PS, delta);
      if(after) return after;
      return fullAfter(def, n, 'ps');
    }
    function clickAfter(def, n, delta, psAfter){
      var total = CG;
      /* beta.54: the tap channel's tail factor （種 x つる
         passive x つる特化 passive) is carried as a LOG (logS),
         not as the double product S it used to be — that
         product overflowed to Infinity once the passives' raw
         factors passed the double range, which broke this
         preview. The seed factor is a bounded Mult and enters
         through log10 at this boundary; the two passives are
         logs already (the same sum clickGainRaw adds). */
      var logS = Math.log10(seedMult('tsuru')) + passiveLog('tsuru') + spKindTapLog() + spKindPowAcc('tsuru.pow');
      var pct = tapPct();
      var fever = Math.pow(10, buffLogOnly('click'));
      var linked = pct > 0 ? bnMulNum(bnMulNum(PS, pct), fever) : BN_ZERO;
      var flat = bnSub(bnMulLog(total, -logS), linked);
      if(!flat.m) return fullAfter(def, n, 'cg');
      var flatAfter = bnFromLog10(bnLog10(flat) + delta * expF);
      var linkedAfter = (psAfter && pct > 0) ? bnMulNum(bnMulNum(psAfter, pct), fever) : linked;
      return bnMulLog(bnAdd(flatAfter, linkedAfter), logS);
    }
    UPGRADES.forEach(function(def){
      if(upgLocked(def)) return;
      var em = effMax(def);
      if(em && lv[def.id] >= em) return;
      var n = calcBulk(def).n;
      if(!n) return;
      var aft = (lv[def.id] || 0) + n;
      var head = n > 1 ? ('強化後（×' + n + '）') : '強化後';
      var txt = null;
      switch(def.id){
        case 'power':
          txt = head + '：1タップ ' + fmt(clickAfter(def, n, logDelta(baseClick(lv.power, lv.dewpot || 0), baseClick(aft, lv.dewpot || 0))));
          break;
        case 'dewpot':
          txt = head + '：1タップ ' + fmt(clickAfter(def, n, logDelta(baseClick(lv.power, lv.dewpot || 0), baseClick(lv.power, aft))));
          break;
        case 'spirit':
          txt = head + '：毎秒 ' + fmt(autoAfter(def, n, logDelta(baseAuto(lv.spirit, lv.starspirit || 0), baseAuto(aft, lv.starspirit || 0))));
          break;
        case 'starspirit':
          txt = head + '：毎秒 ' + fmt(autoAfter(def, n, logDelta(baseAuto(lv.spirit, lv.starspirit || 0), baseAuto(lv.spirit, aft))));
          break;
        case 'roots':
          txt = head + '：毎秒 ' + fmt(autoAfter(def, n, logDelta(pctAuto(lv.roots, lv.mycelium || 0), pctAuto(aft, lv.mycelium || 0))));
          break;
        case 'mycelium':
          txt = head + '：毎秒 ' + fmt(autoAfter(def, n, logDelta(pctAuto(lv.roots, lv.mycelium || 0), pctAuto(lv.roots, aft))));
          break;
        case 'crystal': case 'sunres': {
          var dAll = (def.id === 'crystal')
            ? logDelta(allPct(lv.crystal, lv.sunres || 0), allPct(aft, lv.sunres || 0))
            : logDelta(allPct(lv.crystal, lv.sunres || 0), allPct(lv.crystal, aft));
          var psA = autoAfter(def, n, dAll);
          var cgA = clickAfter(def, n, dAll, psA);
          txt = head + '：毎秒 ' + fmt(psA) + ' ・ 1タップ ' + fmt(cgA);
          break;
        }
        case 'bloom': {
          var fbA = shiftBN(FB, logDelta((2 + lv.bloom * 2) * msMult('bloom'), (2 + aft * 2) * msMult('bloom')));
          if(!fbA) fbA = fullAfter(def, n, 'fb');
          txt = head + '：花のごほうび ' + fmt(fbA);
          var beA = Math.max(2, 6 - aft);
          if(beA !== bloomEvery()) txt += ' ・ ' + beA + 'タップごとに開花';
          break;
        }
      }
      if(txt) map[def.id] = txt;
    });
    return map;
  }
  function refreshShop(){
    applyShopTab();
    var unlocked = bulkUnlocked();
    if(unlocked) notifyNew('bulk', '纏め買い');
    var bulkBarEl = $('bulkBar');
    if(bulkBarEl){
      bulkBarEl.style.display = unlocked ? 'flex' : 'none';
      if(unlocked){
        var curMode = state.settings.bulkMode;
        bulkBarEl.querySelectorAll('button[data-bulk]').forEach(function(b){
          var v = b.getAttribute('data-bulk');
          var val = (v === 'max') ? 'max' : (Number(v) || 1);
          b.classList.toggle('active', String(val) === String(curMode));
        });
      }
    }
    var bulkHintEl = $('bulkHint');
    if(bulkHintEl) bulkHintEl.style.display = unlocked ? 'none' : '';
    var onceBulkUnl = onceBulkUnlocked();
    if(onceBulkUnl) notifyNew('oncebulk', '恵みの一括購入');
    var obrEl = $('onceBulkRow');
    if(obrEl) obrEl.style.display = onceBulkUnl ? '' : 'none';
    var obhEl = $('onceBulkHint');
    if(obhEl) obhEl.style.display = onceBulkUnl ? 'none' : '';
    var obbEl = $('onceBulkBtn');
    if(obbEl && onceBulkUnl){
      /* enabled only while at least one listed blessing is affordable */
      var anyBuyable = false;
      ONCE.forEach(function(def){
        if(!anyBuyable && !state.once[def.id] && !onceLayerPermanent(def) && !blessSealedOnce(def) && !primalQuestLocked(def) && bnCmp(state.dew, onceCost(def)) >= 0) anyBuyable = true;
      });
      if(!anyBuyable){
        MILESTONES.forEach(function(def){
          if(!anyBuyable && !state.ms[def.id] && !blessSealedMs(def) && !upgLocked(UPG_BY_ID[def.upg]) && state.lv[def.upg] >= def.need && bnCmp(state.dew, msCost(def)) >= 0) anyBuyable = true;
        });
      }
      obbEl.disabled = !anyBuyable;
    }
    var afterMap = afterValuesMap();
    UPGRADES.forEach(function(def){
      var el = upgEls[def.id]; if(!el) return;
      if(el.newEl) el.newEl.style.display = (state.news && state.news['upg:' + def.id]) ? '' : 'none';
      var mm = msMult(def.id);
      var emR = effMax(def);
      setTxt(el.lv, 'Lv.' + state.lv[def.id] + (emR ? ' / ' + emR : '') + (mm > 1 ? '（生産' + fmtMult(mm) + '）' : ''));
      if(upgLocked(def)){
        el.row.classList.add('locked');
        el.row.classList.remove('maxed');
        if(el.lock) el.lock.style.display = '';
        setTxt(el.desc, upgDescText(def) + '（まだ眠っている強化よ。根の力の「大樹の根源」を解放すると、4種まとめて目覚めるわ）');
        if(el.btn.childNodes[0]) el.btn.childNodes[0].nodeValue = 'ロック中';
        setTxt(el.cost, '大樹の根源で解放');
        el.btn.disabled = true;
        if(el.after) el.after.style.display = 'none';
        return;
      }
      el.row.classList.remove('locked');
      if(def.late) notifyNew('upg:' + def.id, '通常強化「' + def.name + '」');
      if(el.lock) el.lock.style.display = 'none';
      setTxt(el.desc, upgDescText(def));
      if(emR && state.lv[def.id] >= emR){
        el.row.classList.add('maxed');
        el.btn.disabled = true;
        if(el.btn.childNodes[0]) el.btn.childNodes[0].nodeValue = '育てる';
        setTxt(el.cost, 'Lv. MAX');
        if(el.after) el.after.style.display = 'none';
      }else{
        el.row.classList.remove('maxed');
        var bulk = calcBulk(def);
        if(el.btn.childNodes[0]) el.btn.childNodes[0].nodeValue = (unlocked && bulk.n > 1) ? ('×' + bulk.n + ' 育てる') : '育てる';
        setTxt(el.cost, 'しずく ' + fmt(bulk.cost));
        el.btn.disabled = bnCmp(state.dew, bulk.cost) < 0;
        if(el.after){
          var aTxt = afterMap ? afterMap[def.id] : null;
          if(aTxt){ el.after.style.display = ''; setTxt(el.after, aTxt); }
          else el.after.style.display = 'none';
        }
      }
    });
    var onceOwnedCount = 0;
    var onceVisibleCount = 0;
    var onceHiddenCount = 0;
    var nextHidden = null;
    ONCE.forEach(function(def){
      var el = onceEls[def.id]; if(!el) return;
      if(state.once[def.id]){
        /* Purchased blessings leave the shop list entirely; what was
           received this run is kept in the stats tab instead. */
        onceOwnedCount++;
        el.row.style.display = 'none';
        return;
      }
      if(onceLayerPermanent(def)){
        /* The layer is already permanent via the tree, so its
           per-run unlock blessing is redundant: hide it for good.
           It counts toward the all-owned check (nothing remains to
           receive from it) but is neither visible nor "still hidden"
           — it will never appear again. */
        onceOwnedCount++;
        el.row.style.display = 'none';
        return;
      }
      if(def.primal && state.stats && state.stats.primalBought){
        /* 原初の恵みは一度受けたら二度と並ばない：上の層解放恵みと
           同じく、受け終わったものとして数えて隠したままにする
           （「次の恵み」のヒントにも出さない）。 */
        onceOwnedCount++;
        el.row.style.display = 'none';
        return;
      }
      if(primalQuestLocked(def)){
        /* メインクエスト15『輪が閉じる』完了までは存在自体を
           伏せる：行を消し、表示数にも隠れ数にも数えず、「次の
           恵み」のヒントの候補にもしない（封印中の恵みと同じ
           扱い）。表示が成立しないので notifyNew も発火しない。 */
        el.row.style.display = 'none';
        return;
      }
      if(blessSealedOnce(def)){
        /* Sealed until the limit break: no row, and it counts
           neither as visible nor as still-hidden — and it is
           never offered as the "next blessing" hint either. */
        el.row.style.display = 'none';
        return;
      }
      if(!onceIsVisible(def)){
        onceHiddenCount++;
        if(!nextHidden || bnLog10(onceCost(def)) < bnLog10(onceCost(nextHidden))) nextHidden = def;
        el.row.style.display = 'none';
        return;
      }
      onceVisibleCount++;
      el.row.style.display = '';
      notifyNew('once:' + def.id, '恵み「' + onceName(def) + '」');
      if(el.newEl) el.newEl.style.display = (state.news && state.news['once:' + def.id]) ? '' : 'none';
      setTxt(el.nameEl, onceName(def));
      setTxt(el.descEl, onceMasked(def) ? '名も、力も、まだ伏せられている。' : (def.desc + '（' + fxText(def) + '）'));
      setTxt(el.cost, 'しずく ' + fmt(onceCost(def)));
      el.btn.disabled = bnCmp(state.dew, onceCost(def)) < 0;
      el.owned.style.display = 'none';
    });
    /* Milestone blessings: revealed purely by level — purchased ones
       hide, unreached ones hide, reached ones show (button disabled
       until affordable). They are not part of the reachability filter
       above; the landmark level IS their reveal condition. */
    var msVisibleCount = 0;
    var msOwnedCount = 0;
    MILESTONES.forEach(function(def){
      var el = msEls[def.id]; if(!el) return;
      if(state.ms[def.id]){ msOwnedCount++; el.row.style.display = 'none'; return; }
      if(blessSealedMs(def)){ el.row.style.display = 'none'; return; }
      if(upgLocked(UPG_BY_ID[def.upg])){ el.row.style.display = 'none'; return; }
      if(state.lv[def.upg] < def.need){ el.row.style.display = 'none'; return; }
      msVisibleCount++;
      el.row.style.display = '';
      notifyNew('ms:' + def.id, '節目の恵み「' + def.name + '」');
      if(el.newEl) el.newEl.style.display = (state.news && state.news['ms:' + def.id]) ? '' : 'none';
      setTxt(el.cost, 'しずく ' + fmt(msCost(def)));
      el.btn.disabled = bnCmp(state.dew, msCost(def)) < 0;
    });
    var allOwned = onceOwnedCount >= ONCE.length && msOwnedCount >= MILESTONES.length;
    var emptyEl = $('onceEmpty');
    if(emptyEl) emptyEl.style.display = allOwned ? '' : 'none';
    var filteredEl = $('onceFilteredEmpty');
    if(filteredEl){
      if(!allOwned && onceVisibleCount === 0 && msVisibleCount === 0){
        var hint = '';
        if(nextHidden){
          var needDew = bnSub(bnMulNum(onceCost(nextHidden), ONCE_CLOSE_RATIO), state.dew);
          var daily = onceDailyProduction();
          if(bnCmp(daily, BN_ZERO) > 0){
            hint = '次の恵み「' + onceName(nextHidden) + '」（' + fmt(onceCost(nextHidden)) + ' しずく）は、手持ちがあと ' + fmt(needDew) + ' しずく近づくか、1日の自動生産が届くようになると現れるわ。';
          }else{
            hint = '次の恵み「' + onceName(nextHidden) + '」（' + fmt(onceCost(nextHidden)) + ' しずく）は、手持ちがあと ' + fmt(needDew) + ' しずく近づくと現れるわ。自動生産が始まれば、1日で届く恵みも出てくるの。';
          }
        }
        filteredEl.textContent = '今はまだ、姿を見せている恵みがないわ。' + hint;
        filteredEl.style.display = '';
      }else{
        filteredEl.style.display = 'none';
      }
    }
    var infoEl = $('onceFilterInfo');
    if(infoEl){
      if(allOwned){
        infoEl.textContent = '';
        infoEl.style.display = 'none';
      }else{
        var daily2 = onceDailyProduction();
        var dailyTxt = bnCmp(daily2, BN_ZERO) > 0 ? fmt(daily2) + ' しずく' : '0 しずく（自動生産はまだ）';
        infoEl.textContent = '現在の目安：1日の自動生産 ' + dailyTxt + ' ／ 表示中 ' + onceVisibleCount + ' 種・まだ隠れている恵み ' + onceHiddenCount + ' 種';
        infoEl.style.display = '';
      }
    }
    var hiddenEl = $('onceHiddenNote');
    if(hiddenEl){
      if(!allOwned && onceHiddenCount > 0){
        hiddenEl.textContent = 'まだ姿を見せていない恵みが あと ' + onceHiddenCount + ' 種あるわ。自動生産が伸びるか、手持ちのしずくが価格に近づくと、順に現れるの。';
        hiddenEl.style.display = '';
      }else{
        hiddenEl.style.display = 'none';
      }
    }
  }

