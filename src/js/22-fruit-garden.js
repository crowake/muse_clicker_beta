"use strict";
  /* ---- 株の実り: ripening settle + hand harvest -----------------
     During the production phase each株 ripens on its own
     fruitCycleMs cadence. When a ripening moment passes, the株
     holds a fruit if it holds none; the timer is consumed either
     way, so cycles that pass while a fruit waits (or while the
     player is away) are simply lost — neglect is loss, online
     and offline alike, because the settle is pure timestamp
     arithmetic capped at the production end. Harvesting the
     fruit is by hand only (the main-screen fruit and the garden
     panel share harvestPlantFruit) — offline time ripens fruit
     but never harvests it. The passive POINTS have a second
     source, though: the hourly time-based supply pays producing
     株 online and offline alike (see settlePassiveTicks); the
     fruit itself is still never auto-harvested. */
  function settlePlantFruits(now){
    if(!state.fruit || !state.fruit.plants) return;
    /* each new ripening cycle starts as the previous one
       completes, so it takes the bees' duration discount in
       force at that start (see beeTimerDivisor) */
    var cycle = beeTimerDurationMs(fruitCycleMs());
    if(!(cycle > 0)) return;
    state.fruit.plants.forEach(function(p){
      if(!p || p.m == null || p.u <= p.m) return;
      var cap = Math.min(now, p.u);
      var guard = 0;
      while(p.r <= cap && guard < 10000){
        if(!p.f) p.f = 1;
        p.r += cycle;
        guard++;
      }
      if(p.r <= now && p.u > now){
        /* the production phase is still running but the stored
           next-ripening fell behind the cap loop (long absence):
           skip the consumed cycles in one step */
        var skip = Math.floor((now - p.r) / cycle) + 1;
        p.r += skip * cycle;
      }
    });
  }
  function ripePlantCount(now){
    if(!state.fruit || !state.fruit.plants) return 0;
    var n = 0;
    state.fruit.plants.forEach(function(p){ if(p && p.f && p.u > now) n++; });
    return n;
  }
  function firstRipePlantIdx(now){
    if(!state.fruit || !state.fruit.plants) return -1;
    for(var i = 0; i < state.fruit.plants.length; i++){
      var p = state.fruit.plants[i];
      if(p && p.f && p.u > now) return i;
    }
    return -1;
  }
  /* Hand-harvest one株's ripe fruit: the fruit leaves the株
     (its ripening cadence is untouched — the next fruit still
     arrives on schedule) and its type banks passive points at
     the CURRENT orchard multiplier. Points banked earlier are
     never re-valued. This harvest is FIXED: base and
     specialized株 alike bank exactly the unit price
     (基礎5pt × G × the variety sub-connection), with no roll.
     The randomness lives on the garden fruit instead (see
     harvestFruit / rollGardenFruitPassive). */
  function harvestPlantFruit(idx){
    if(!state.fruit || !state.fruit.plants) return;
    var now = Date.now();
    settlePlantFruits(now);
    settleExpiredPlants(now, false);
    var p = state.fruit.plants[idx];
    if(!p || !p.f || p.u <= now) { renderFruit(); return; }
    p.f = 0;
    var gain = passiveHarvestGain(p.t);
    var subNote = passiveSubMult(p.t) > 1 ? ' × 品種改良の副接続 ' + passiveSubMult(p.t).toFixed(2) : '';
    if(p.sp){
      /* alpha.148: the fruit pays into the株's KIND pool
         ('all'株 keep the legacy Δe pool) */
      var hk = spKindKeyOf(p.t, p.spk);
      if(hk) addSpKindPt(hk, gain); else addSpPassive(p.t, gain);
    }else{
      if(!state.passive || typeof state.passive !== 'object') state.passive = emptySeedStock();
      state.passive[p.t] = passivePt(p.t) + gain;
    }
    state.stats.fruits = (state.stats.fruits || 0) + 1;
    var def = seedDef(p.t);
    lastGardenSig = null;
    if(p.sp){
      var hk2 = spKindKeyOf(p.t, p.spk);
      if(hk2){
        say(def.fruitName + '（特化型・' + spKindDef(hk2).name + '）を収穫したわ。「' + spKindDef(hk2).name + '」に +' + fmtPt(gain) + 'pt、そのパッシブにも +' + fmtPt(gain * SPK.PASSIVE_SHARE) + 'pt。累計 ' + fmtPt(spKindPt(hk2)) + 'pt・' + spKindEffectText(hk2) + ' よ。');
        toast(def.fruitName + '（特化型）を収穫 <b>' + spKindDef(hk2).name + ' +' + fmtPt(gain) + 'pt</b>（累計 ' + fmtPt(spKindPt(hk2)) + 'pt）', 'ntFruitHarvest');
      }else{
        say(def.fruitName + '（特化型）を収穫したわ。特化パッシブに +' + fmtPt(gain) + 'pt。' + def.short + 'の特化パッシブは累計 ' + fmtPt(spPassivePt(p.t)) + 'pt よ。');
        toast(def.fruitName + '（特化型）を収穫 <b>特化パッシブ +' + fmtPt(gain) + 'pt</b>（累計 ' + fmtPt(spPassivePt(p.t)) + 'pt）', 'ntFruitHarvest');
      }
    }else if(p.t === 'soil'){
      say(def.fruitName + 'を収穫したわ。' + def.short + 'の収穫パッシブに +' + fmtPt(gain) + 'pt。' + def.short + 'のパッシブは累計 ' + fmtPt(passivePt(p.t)) + 'pt・時間側の倍率 ×' + fmtPassiveMult('soil') + ' よ。');
      toast(def.fruitName + 'を収穫 <b>' + def.short + 'パッシブ +' + fmtPt(gain) + 'pt</b>（累計 ' + fmtPt(passivePt(p.t)) + 'pt）', 'ntFruitHarvest');
    }else{
      say(def.fruitName + 'を収穫したわ。' + def.short + 'の収穫パッシブに +' + fmtPt(gain) + 'pt。' + def.short + 'のパッシブは累計 ' + fmtPt(passivePt(p.t)) + 'pt・倍率 ×' + fmtPassiveMult(p.t) + ' よ。');
      toast(def.fruitName + 'を収穫 <b>' + def.short + 'パッシブ +' + fmtPt(gain) + 'pt</b>（累計 ' + fmtPt(passivePt(p.t)) + 'pt）', 'ntFruitHarvest');
    }
    chime();
    renderFruit();
    refresh();
    saveGame(true);
  }
  /* Planting is a CHOICE now: one seed of the picked type leaves
     the stock and grows in a free plot. The株 first matures
     (maturationMs, from the soil depth right now), then produces
     for productionDurationMs. */
  function plantSeed(typeId){
    if(!state.fruit || !seedTypeKnown(typeId)) return;
    var now = Date.now();
    settleExpiredPlants(now, false);
    if(!state.fruit.plants) state.fruit.plants = [];
    if(seedStockCount(typeId) <= 0) return;
    var slot = firstFreePlot();
    if(slot < 0) return;
    addSeedStock(typeId, -1);
    state.fruit.plants[slot] = makePlant(typeId, now);
    state.fruit.clearedAt = 0;
    var def = seedDef(typeId);
    say(def.name + 'を植えたわ。まずは成熟の時間——' + fmtTime(beeTimerDurationMs(maturationMs()) / 1000) + 'ほど静かに育って、それから' + def.target + 'を押し上げながら実り始めるわ。');
    toast(def.name + 'を植えた <b>区画 ' + plantCount() + ' / ' + fruitSlots() + '</b>（成熟まで ' + fmtTime(beeTimerDurationMs(maturationMs()) / 1000) + '・全体の寿命 ' + fmtTime((beeTimerDurationMs(maturationMs()) + productionDurationMs()) / 1000) + '）', 'ntFruitPlant');
    chime();
    renderFruit();
    refresh();
    saveGame(true);
  }
  function spSeedName(typeId){ return '特化型の' + seedDef(typeId).name; }
  /* Planting a specialized （特化型） seed: same plot, same
     lifecycle clocks as a base seed (it goes through makePlant),
     but the plant carries the sp flag. It is tallied apart from
     base株 (spSeedCountOf) and lifts its channel through the
     specialized bonus in seedMult — 全増加's specialized株 feed
     the production exponent instead — its fruit and its hourly
     ticks bank into the SPECIALIZED passive pool, and at the
     end of its life it returns its own specialized seed instead
     of base seeds. */
  /* alpha.148: the argument is a KIND key ('tsuru.tap', …) —
     a specialized seed is a seed of one kind, and the株
     carries it (pl.spk). A bare type id still works: it
     resolves to the type's heir kind. 'all' has no kinds and
     keeps the legacy per-type stock and pool. */
  function plantSpecialSeed(kindKey){
    if(!state.fruit) return;
    var typeId = null, kk = null;
    var kd = (typeof kindKey === 'string') ? spKindDef(kindKey) : null;
    if(kd){ typeId = kd.type; kk = kd.key; }
    else if(seedTypeKnown(kindKey)){ typeId = kindKey; kk = spKindKeyOf(typeId, null); }
    else return;
    var now = Date.now();
    settleExpiredPlants(now, false);
    if(!state.fruit.plants) state.fruit.plants = [];
    if(kk ? spKindStockCount(kk) <= 0 : spStockCount(typeId) <= 0) return;
    var slot = firstFreePlot();
    if(slot < 0) return;
    if(kk) addSpKindStock(kk, -1); else addSpStock(typeId, -1);
    var pl = makePlant(typeId, now);
    pl.sp = 1;
    if(kk) pl.spk = kk;
    state.fruit.plants[slot] = pl;
    state.fruit.clearedAt = 0;
    var nm2 = kk ? spKindSeedName(kk) : spSeedName(typeId);
    /* alpha.201: a dig kind's seed was dug up, not bird-made —
       the planting line names its real source. */
    say(nm2 + 'を植えたわ。' + (kd && kd.type === 'dig' ? '発掘で見つけた種よ' : '鳥たちが遠方で仕上げてきた種よ') + '——まずは成熟の時間、静かに育つのを見守りましょ。');
    toast(nm2 + 'を植えた <b>区画 ' + plantCount() + ' / ' + fruitSlots() + '</b>（成熟まで ' + fmtTime(beeTimerDurationMs(maturationMs()) / 1000) + '・全体の寿命 ' + fmtTime((beeTimerDurationMs(maturationMs()) + productionDurationMs()) / 1000) + '）', 'ntFruitPlant');
    chime();
    renderFruit();
    refresh();
    saveGame(true);
  }
  /* 前回の構成で植える (beta.30): the 植え継ぎ achievement's
     one-shot restore. Replays the layout remembered at the last
     ascension (state.fruit.lastLayout) through the same core as
     plantSeed / plantSpecialSeed — settle expired株 once, then
     per entry: stock check, plot check, stock -1, makePlant,
     clearedAt = 0 — but quietly: entries the stock or the free
     plots cannot cover are skipped, so only what is possible
     gets planted, and the batch reports ONCE at the end (no
     per-株 say / toast / chime). This is a manual restore and a
     different feature from the automatic 植え継ぎの掌握 replant
     (state.replantCfg), which keeps its own per-plot settings
     and fires on its own two timings: when a株's life ends, and
     when the garden opens after an ascension. */
  function plantLastLayout(){
    if(!state.fruit || !gardenReplantUnlocked()) return;
    var layout = state.fruit.lastLayout || [];
    if(!layout.length) return;
    var now = Date.now();
    settleExpiredPlants(now, false);
    if(!state.fruit.plants) state.fruit.plants = [];
    var planted = 0, skipped = 0;
    layout.forEach(function(e){
      if(!e || !seedTypeKnown(e.t)){ skipped++; return; }
      if(e.sp){
        var lk = spKindKeyOf(e.t, e.spk);
        if(lk ? spKindStockCount(lk) <= 0 : spStockCount(e.t) <= 0){ skipped++; return; }
        var slotL = firstFreePlot();
        if(slotL < 0){ skipped++; return; }
        if(lk) addSpKindStock(lk, -1); else addSpStock(e.t, -1);
        var pl = makePlant(e.t, now);
        pl.sp = 1;
        if(lk) pl.spk = lk;
        state.fruit.plants[slotL] = pl;
      }else{
        if(seedStockCount(e.t) <= 0){ skipped++; return; }
        var slotM = firstFreePlot();
        if(slotM < 0){ skipped++; return; }
        addSeedStock(e.t, -1);
        state.fruit.plants[slotM] = makePlant(e.t, now);
      }
      planted++;
    });
    if(planted > 0){
      state.fruit.clearedAt = 0;
      say('前回の構成を思い出して、' + planted + ' 株を植え直したわ。' + (skipped > 0 ? '在庫や区画の都合で、' + skipped + ' 株は植えられなかったわ。' : '覚えていた構成は、全部植えられたわ。'));
      toast('前回の構成で植えた <b>' + planted + ' 株</b>' + (skipped > 0 ? '（' + skipped + ' 株は植えられなかった）' : ''), 'ntFruitPlant');
      chime();
    }else{
      say('前回の構成で植え直そうとしたけれど、今は種の在庫も空き区画も足りないみたい。');
      toast('前回の構成では <b>1株も植えられなかった</b>（在庫・区画不足）', 'ntFruitPlant', true);
    }
    renderFruit();
    refresh();
    saveGame(true);
  }
  /* ---- per-type tallies as text: '種ID' keys are the normal
     seed, '種ID:s' the specialized one (特化型の○○の種） ---- */
  function plantedByText(by){
    if(!by) return '';
    var parts = [];
    SEED_TYPES.forEach(function(def){
      if(by[def.id]) parts.push(def.name + ' ×' + by[def.id]);
      if(by[def.id + ':s']) parts.push(spSeedName(def.id) + ' ×' + by[def.id + ':s']);
    });
    return parts.join('・');
  }
  function missedText(missed){
    if(!missed) return '';
    var parts = [];
    SEED_TYPES.forEach(function(def){
      if(missed[def.id]) parts.push(def.name);
      if(missed[def.id + ':s']) parts.push(spSeedName(def.id));
    });
    return parts.join('・');
  }
  /* ---- 転輪後の自動植え付け (beta.32): the second firing of
     the per-plot auto-replant config. When the garden stands
     open (state.fruit.started) with configured plots still
     empty, each empty plot whose config is on receives its
     designated seed from stock — called when the garden opens
     after an ascension (doAscend), after a garden-fruit harvest
     pays seeds out (harvestFruit), and silently beside the
     expiry settles (the per-second loop, the boot settle),
     where it only ever updates the panel note below. Plot i is
     occupied exactly while a株 stands in it (alpha.218: plants
     hold stable plot numbers, null = the plot stands empty): a
     plot whose株 survived the turn of the wheel (beta.31) is
     therefore NEVER planted into. Returns null when nothing
     was attempted; otherwise { plantedBy, planted, missed },
     both tallies keyed '種ID' / '種ID:s', missed holding the
     configured plots the stock could not cover. */
  var lastAutoPlantNote = '';
  function autoPlantConfigured(now){
    if(!(state.primal && state.primal.m_replant)) return null;
    if(!fruitUnlocked()) return null;
    if(!state.fruit || !state.fruit.started) return null;
    if(!replantAnyOn()) return null;
    if(!state.fruit.plants) state.fruit.plants = [];
    var plantedBy = {}, planted = 0, missed = {};
    var slots = fruitSlots();
    for(var i = 0; i < slots; i++){
      if(state.fruit.plants[i]) continue; /* a株 stands in this plot — never double-plant */
      var cfg = replantCfgAt(i);
      if(!cfg || !cfg.on || !seedTypeKnown(cfg.t)) continue;
      var key = cfg.t + (cfg.sp ? ':s' : '');
      var ak = cfg.sp ? spKindKeyOf(cfg.t, cfg.spk) : null;
      if(cfg.sp){ if(ak ? spKindStockCount(ak) <= 0 : spStockCount(cfg.t) <= 0){ missed[key] = (missed[key] || 0) + 1; continue; } }
      else if(seedStockCount(cfg.t) <= 0){ missed[key] = (missed[key] || 0) + 1; continue; }
      if(cfg.sp){ if(ak) addSpKindStock(ak, -1); else addSpStock(cfg.t, -1); }
      else addSeedStock(cfg.t, -1);
      var pl = makePlant(cfg.t, now);
      if(cfg.sp){ pl.sp = 1; if(ak) pl.spk = ak; }
      state.fruit.plants[i] = pl;
      plantedBy[key] = (plantedBy[key] || 0) + 1;
      planted++;
    }
    if(!planted && !Object.keys(missed).length) return null;
    if(planted > 0){
      state.fruit.clearedAt = 0;
      /* the panel note moves only when something was actually
         planted; a missed-only pass leaves the last note be */
      lastAutoPlantNote = '自動植え直し：' + plantedByText(plantedBy) + ' を植えたわ' +
        (Object.keys(missed).length ? '（' + missedText(missed) + 'は在庫がなくて植えられなかった）' : '');
    }
    return { plantedBy: plantedBy, planted: planted, missed: missed };
  }
  /* 間引き: pull a growing株 up at will, freeing its plot. The
     seed is NOT returned — thinning is the release valve next to
     the ascension reset, for re-composing the garden by hand.
     alpha.218: the plot itself stays behind as an empty plot
     (null) with its number intact — the株 in later plots keep
     their numbers and their own replant configs, and the next
     seed planted takes this freed plot first. */
  function thinPlant(idx){
    if(!state.fruit || !state.fruit.plants) return;
    var now = Date.now();
    settleExpiredPlants(now, false);
    if(idx < 0 || idx >= state.fruit.plants.length) return;
    var removed = state.fruit.plants[idx];
    if(!removed) return;
    state.fruit.plants[idx] = null;
    trimPlantTail();
    if(!plantCount()) state.fruit.clearedAt = Date.now();
    var def = seedDef(removed.t);
    say(def.fruitName + 'の株を間引いたわ。区画が空いたから、別の種を植えられるわよ。');
    toast(def.name + 'の株を間引いた（種は戻らないわ）', 'ntFruitPlant');
    renderFruit();
    refresh();
    saveGame(true);
  }
  function renderFruit(force){
    var box = $('fruitBox');
    if(box) box.style.display = fruitUnlocked() ? '' : 'none';
    if(!fruitUnlocked()){ var orb0 = $('fruitOrb'); if(orb0) orb0.style.display = 'none'; var gm0 = $('gardenManage'); if(gm0) gm0.innerHTML = ''; return; }
    /* alpha.158 （あけ決定 2026-12-05): the subtab rule — the
       plot news lives under the 区画 subtab and clears when
       that subtab is shown, not when the pane opens (the
       pane-level 'fruit' key still clears at the pane
       opening, through its registry clear point). Here, not
       in applyFruitTab: renderGarden's signature guard can
       skip a rebuild — and with it the apply call — on a
       pane opening where nothing else moved, while this
       pass runs on the main loop's cadence regardless. */
    if(paneOpen('fruit') && fruitTabNow() === 'plots') clearNewsSubtab('fruit:plots');
    var status = $('fruitStatus'), hBtn = $('fruitHarvest'), pBtn = $('fruitPlant');
    if(!status) return;
    if(state.fruit && !state.fruit.nextAt) state.fruit.nextAt = Date.now() + beeTimerDurationMs(fruitCycleMs());
    var now = Date.now();
    var plants = activePlants(now);
    var stock = seedStockTotal();
    var tp = totalPlants(now), gv = activeGroves(now);
    var ripeN = ripePlantCount(now);
    var info = '区画 ' + plants + ' / ' + fruitSlots() + (gv > 0 ? '＋遠方の株 ' + gv : '') + (ripeN > 0 ? '・収穫待ちの実 ' + ripeN + ' 個' : '') + '・種の在庫 ' + stock + ' 個・果樹園倍率 ×' + orchardG().toFixed(2) + (beeUnlocked() ? '・受粉した花 ' + fmt(bnFloor(state.bee.pollinated || BN_ZERO)) + ' 輪' : '');
    if(fruitReady()){
      var fbR = pollSeedBonus();
      var sbR = soilSeedBonus();
      var mR = seedYieldMult();
      var bd = '基礎 1' + (sbR > 0 ? '＋土の実り ' + sbR : '') + (fbR > 0 ? '＋受粉 ' + fbR : '') + (mR > 1 ? '・恵み ×' + mR.toFixed(2) : '');
      status.textContent = '✿ 果実が実ったわ！ 収穫で種 +' + seedYield() + '（' + bd + '）・しずく +' + fmt(fruitHarvestDew()) + '。' + info;
      if(hBtn){ hBtn.style.display = ''; hBtn.textContent = '収穫する（種 +' + seedYield() + '・しずく +' + fmt(fruitHarvestDew()) + '）'; }
    }else{
      var remain = Math.max(0, Math.ceil(((state.fruit ? state.fruit.nextAt : now) - now) / 1000));
      status.textContent = '✿ 次の果実まで あと ' + Math.floor(remain / 60) + ':' + String(remain % 60).padStart(2, '0') + '（タップで短縮）・' + info;
      if(hBtn) hBtn.style.display = 'none';
    }
    /* the old one-button planting is gone: types are picked in the
       stock list below (renderGarden) */
    if(pBtn) pBtn.style.display = 'none';
    renderFruitOrb();
    renderGarden(force);
  }
  /* The garden management block inside the 果実園 pane: per-type
     stock with plant buttons, the plot grid (each plot shows the
     fruit unique to its seed, its remaining time and a 間引き
     button), and the birds' distant groves. Rebuilt only when its
     signature changes — remaining times are bucketed to minutes
     so the once-a-second renderFruit does not churn the DOM. */
  var lastGardenSig = null;
  /* which plot's auto-replant seed picker is expanded in the
     garden panel (-1 = none); part of renderGarden's signature */
  var replantEditIdx = -1;
  /* alpha.116: which seed rows have their detail expanded in
     the garden panel, keyed per list ('pass:' / 'stock:' /
     'stocksp:' + type id). In-memory only, like replantEditIdx
     — rows reopen closed on a fresh boot, which is the point
     of the accordion: the summary line always carries the
     type's total (multiplier / effect value), and the breakdown
     (.sdesc) renders only while the row is open. Part of
     renderGarden's signature so a toggle tap rebuilds. The
     toggle itself follows the vine pane's collapse manners
     (a small ▸/▾ button with aria-expanded). */
  var gardenDetailOpen = {};
  function gardenDetailIsOpen(key){ return !!gardenDetailOpen[key]; }
  function gardenDetailHead(nm, key, label){
    var head = document.createElement('div');
    head.className = 'shead';
    head.appendChild(nm);
    var open = gardenDetailIsOpen(key);
    var tg = document.createElement('button');
    tg.type = 'button';
    tg.className = 'stoggle';
    tg.textContent = open ? '▾' : '▸';
    tg.setAttribute('aria-expanded', open ? 'true' : 'false');
    tg.setAttribute('aria-label', label + 'の詳細を開閉');
    tg.addEventListener('click', function(){
      if(gardenDetailOpen[key]) delete gardenDetailOpen[key]; else gardenDetailOpen[key] = true;
      lastGardenSig = null;
      renderFruit();
    });
    head.appendChild(tg);
    return head;
  }
  /* ---- vacant-plot seed-pick modal: tapping a vacant plot opens
     #plantModal (markup beside the other modals), listing every
     visible type that still has stock, with its count. Picking one
     closes the modal and plants through the very same plantSeed()
     as the stock list's 植える buttons (plots are fungible, so the
     seed fills a free plot). The list is rebuilt on every open, so
     it always reflects the current stock; when nothing is in stock
     the modal shows the empty note instead. Cancel is the close
     button or a tap on the dimmed wrap outside the modal. ---- */
  function openPlantModal(){
    var list = $('plantModalList');
    if(!list) return;
    list.innerHTML = '';
    var anyStock = false;
    SEED_TYPES.forEach(function(def){
      if(!seedTypeVisible(def)) return;
      var n = seedStockCount(def.id);
      if(n <= 0) return;
      anyStock = true;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'plant-opt';
      b.setAttribute('aria-label', def.name + 'を空き区画に植える');
      var sic = document.createElement('span'); sic.setAttribute('aria-hidden', 'true'); sic.innerHTML = def.svg;
      var stx = document.createElement('span'); stx.textContent = def.name;
      var cnt = document.createElement('span'); cnt.className = 'po-count'; cnt.textContent = '× ' + n;
      b.appendChild(sic); b.appendChild(stx); b.appendChild(cnt);
      b.addEventListener('click', function(){ closePlantModal(); plantSeed(def.id); });
      list.appendChild(b);
    });
    /* specialized seeds are plantable from the same pick list —
       alpha.148: one entry per KIND that holds stock ('all'
       keeps its single legacy entry) */
    SEED_TYPES.forEach(function(def){
      if(!seedTypeVisible(def)) return;
      if(def.id === 'all'){
        var n0 = spStockCount('all');
        if(n0 <= 0) return;
        anyStock = true;
        var b0 = document.createElement('button');
        b0.type = 'button'; b0.className = 'plant-opt';
        b0.setAttribute('aria-label', spSeedName('all') + 'を空き区画に植える');
        var sic0 = document.createElement('span'); sic0.setAttribute('aria-hidden', 'true'); sic0.innerHTML = spSvgOf(def);
        var stx0 = document.createElement('span'); stx0.textContent = spSeedName('all');
        var cnt0 = document.createElement('span'); cnt0.className = 'po-count'; cnt0.textContent = '× ' + n0;
        b0.appendChild(sic0); b0.appendChild(stx0); b0.appendChild(cnt0);
        b0.addEventListener('click', function(){ closePlantModal(); plantSpecialSeed('all'); });
        list.appendChild(b0);
        return;
      }
      spKindsOfType(def.id).forEach(function(kd){
        var n = spKindStockCount(kd.key);
        if(n <= 0) return;
        anyStock = true;
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'plant-opt';
        b.setAttribute('aria-label', spKindSeedName(kd.key) + 'を空き区画に植える');
        var sic = document.createElement('span'); sic.setAttribute('aria-hidden', 'true'); sic.innerHTML = spSvgOf(def);
        var stx = document.createElement('span'); stx.textContent = spKindSeedName(kd.key);
        var cnt = document.createElement('span'); cnt.className = 'po-count'; cnt.textContent = '× ' + n;
        b.appendChild(sic); b.appendChild(stx); b.appendChild(cnt);
        b.addEventListener('click', function(){ closePlantModal(); plantSpecialSeed(kd.key); });
        list.appendChild(b);
      });
    });
    $('plantModalEmpty').hidden = anyStock;
    list.style.display = anyStock ? '' : 'none';
    openModal('plantModal');
  }
  function closePlantModal(){
    closeModal('plantModal');
  }
  var plantModalEl = $('plantModal');
  if(plantModalEl){
    $('plantModalClose').addEventListener('click', closePlantModal);
    plantModalEl.addEventListener('click', function(ev){ if(ev.target === plantModalEl) closePlantModal(); });
  }
  /* alpha.127: the orchard pane's subtabs （区画／所持種／
     パッシブ）, declared in PANEL_SUBTABS (33-panels) and
     persisted as the settings key fruitTab — the shopTab
     pattern. renderGarden builds the pane's three sections
     into per-tab containers (gardenSecPlots / gardenSecStock /
     gardenSecPassive); the selection only steers which
     container is shown. The pane's own header — the 果実園
     title and the fruit status strip (fruitBox) — stays
     outside the tabs, and every block keeps its content and
     update behaviour: the passive tab still opens onto the
     per-type rows whose summary lines carry each type's total
     (the alpha.116 accordion rule). */
  function fruitTabNow(){
    var t = state.settings.fruitTab;
    return (t === 'stock' || t === 'passive') ? t : 'plots';
  }
  function applyFruitTabSections(){
    var t = fruitTabNow();
    var map = { plots: 'gardenSecPlots', stock: 'gardenSecStock', passive: 'gardenSecPassive' };
    Object.keys(map).forEach(function(k){
      var el = $(map[k]);
      if(el) el.style.display = (k === t) ? '' : 'none';
    });
  }
  function applyFruitTab(){
    var bar = $('fruitSubtabs');
    if(bar){
      var t = fruitTabNow();
      bar.querySelectorAll('button[data-fruittab]').forEach(function(b){
        var on = b.getAttribute('data-fruittab') === t;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    applyFruitTabSections();
    /* alpha.158: the plots subtab's news settles here too —
       applyFruitTab runs on every garden render that passes
       the signature guard (and the tab is part of the
       signature, so a tab switch always reaches this), while
       renderFruit alone is only driven by plant ticks and
       harvest actions. Same hook, two doors. */
    if(paneOpen('fruit') && fruitTabNow() === 'plots' && typeof clearNewsSubtab === 'function') clearNewsSubtab('fruit:plots');
  }
  (function initFruitSubtabs(){
    var bar = $('fruitSubtabs');
    if(!bar) return;
    bar.querySelectorAll('button[data-fruittab]').forEach(function(b){
      b.addEventListener('click', function(){
        var v = b.getAttribute('data-fruittab');
        setSetting('fruitTab', (v === 'stock' || v === 'passive') ? v : 'plots');
        /* the three sections are all built already; a switch
           only flips which one is shown, so nothing rebuilds
           and no accordion / picker state is disturbed */
        applyFruitTab();
        saveGame(true);
      });
    });
  })();
  function renderGarden(force){
    var box = $('gardenManage');
    if(!box || !fruitUnlocked()) return;
    if(!force && !paneOpen('fruit')) return;
    var now = Date.now();
    /* alpha.218: the garden is drawn BY PLOT — one signature
       segment per plot ('.' while the plot stands empty), so a
       株 keeps its cell and its plot number across thinnings and
       expiries instead of every later株 sliding one cell up */
    var slotSeg = [];
    var aliveCount = 0;
    for(var sgi = 0; sgi < fruitSlots(); sgi++){
      var sgp = (state.fruit.plants || [])[sgi];
      if(sgp && sgp.u > now) aliveCount++;
      slotSeg.push(sgp ? sgp.t + (sgp.sp ? 's' : '') + (sgp.spk || '') + ':' + Math.floor(sgp.m / 60000) + ':' + Math.floor(sgp.u / 60000) + ':' + Math.floor(sgp.r / 60000) + ':' + (sgp.f ? 1 : 0) : '.');
    }
    var groves = (state.bird && state.bird.groves ? state.bird.groves : []).filter(function(g){ return g.u > now; });
    var sig = seedStockTotal() + '|' + SEED_TYPE_IDS.map(function(id){ return seedStockCount(id); }).join(',') + '|' +
      slotSeg.join(',') + '|' +
      groves.map(function(g){ return g.t + Math.floor(g.u / 60000); }).join(',') + '|' + fruitSlots() + '|' + orchardG() + '|' + plantMult() + '|' + lastPlantReturnNote + '|' +
      SEED_TYPE_IDS.map(function(id){ return Math.floor(passivePt(id) * 10); }).join(',') + '|' +
      SP_KIND_DEFS.map(function(kd){ return Math.floor(spKindPt(kd.key) * 10) + ':' + spKindStockCount(kd.key) + ':' + Math.floor(spKindPassivePt(kd.key) * 10); }).join(',') + '|' + Math.floor(spPassivePt('all') * 10) + '|' +
      (state.replantCfg || []).map(function(e){ return e ? (e.t || '-') + (e.sp ? 's' : '') + (e.spk || '') + (e.on ? '1' : '0') : '.'; }).join(',') + '|' + replantEditIdx + '|' + lastAutoPlantNote + '|' + (state.primal && state.primal.m_replant ? 'R' : '') + '|' +
      (birdUnlocked() ? 'B' : '') + (vineUnlocked() ? 'V' : '') + (typeof digUnlocked === 'function' && digUnlocked() ? 'D' : '') + '|' +
      SEED_TYPE_IDS.map(function(id){ return spStockCount(id); }).join(',') + '|' +
      SEED_TYPE_IDS.map(function(id){ return varietyLevel(id); }).join(',') + '|' +
      (state.fruit.lastLayout || []).map(function(e){ return e.t + (e.sp ? 's' : '') + (e.spk || ''); }).join(',') + '|' + (gardenReplantUnlocked() ? 'U' : '') + '|' +
      Object.keys(gardenDetailOpen).filter(function(k){ return gardenDetailOpen[k]; }).sort().join(',') + '|tab:' + fruitTabNow();
    if(sig === lastGardenSig && box.children.length) return;
    lastGardenSig = sig;
    box.innerHTML = '';
    var full = aliveCount >= fruitSlots();
    var G = orchardG();
    var gLine = document.createElement('div');
    gLine.className = 'grove-line';
    gLine.textContent = '果樹園倍率：×' + G.toFixed(2) + '——植えた種すべての効果（ボーナス部分）にかかる倍率で、収穫パッシブの獲得量（1個につき基礎 ' + PASSIVE_BASE_PT + 'pt × 果樹園倍率）にも乗るわ。' + (G >= 3 ? '最終段まで育ったわ。' : '根の力ツリーで、土壌の枝から伸びる果樹園倍率の枝を育てると上がっていくの。');
    box.appendChild(gLine);
    if(lastPlantReturnNote){
      var prn = document.createElement('div');
      prn.className = 'grove-line';
      prn.textContent = lastPlantReturnNote;
      box.appendChild(prn);
    }
    if(lastAutoPlantNote){
      var apn = document.createElement('div');
      apn.className = 'grove-line';
      apn.textContent = lastAutoPlantNote;
      box.appendChild(apn);
    }
    /* ---- harvest passives: per-type lifetime pt + current factor */
    var ph = document.createElement('h3');
    ph.textContent = '収穫パッシブ（種類別・生涯累計）';
    box.appendChild(ph);
    var pIntro = document.createElement('div');
    pIntro.className = 'grove-line';
    pIntro.textContent = '株の実を手で収穫するたび、その種類に ' + PASSIVE_BASE_PT + 'pt × 果樹園倍率 × 品種改良の副接続 が固定で積み上がるわ。それとは別に、園の果実の収穫では追加供給として、ランダムに選ばれた種類の通常パッシブが基準の0.8〜1.2倍の穏やかな範囲で付くわ（特化型の種や特化パッシブはここからは出ないわ）。自然転輪でも消えず、後から果樹園倍率が上がっても積んだ分はそのまま。効きは別枠の乗算で、その種類に関わる要素全部にかかるの。倍率は種類ごとの係数 k で 10^(k×pt)——全増加 k＝0.0025／精霊 k＝0.0020／つる k＝0.0030／花・蜂・鳥・蔦 k＝0.0008。土だけは形が違って、倍率ではなく 10^(0.0001×pt) の加速として土壌の成長速度に掛かり、株の成熟時間に割って効くわ。生産中の株は、1時間ごとに基準どおり固定で収穫1回分（' + PASSIVE_BASE_PT + 'pt × 果樹園倍率）のパッシブを自動で得るわ。手で収穫した分とは別に積み上がるの。';
    box.appendChild(pIntro);
    var pBox = document.createElement('div');
    pBox.className = 'seed-stock';
    SEED_TYPES.forEach(function(def){
      if(!seedTypeVisible(def)) return;
      var pt = passivePt(def.id);
      var row = document.createElement('div');
      row.className = 'seed-row' + (pt <= 0 ? ' empty' : '');
      var ic = document.createElement('span'); ic.className = 'sic'; ic.setAttribute('aria-hidden', 'true'); ic.innerHTML = def.svg;
      var body = document.createElement('div'); body.className = 'sbody';
      var nm = document.createElement('div'); nm.className = 'sname';
      nm.textContent = def.short + 'のパッシブ';
      /* alpha.116: the summary line carries the passive's total
         (the factor itself); the formula moves into the
         tap-opened detail below. alpha.132: the soil line drops
         its retired extra-steps term and shows the time factor
         alone, like every other passive. */
      var cnt = document.createElement('span'); cnt.className = 'scount';
      cnt.textContent = def.id === 'soil'
        ? fmtPt(pt) + ' pt・時間側 ×' + fmtPassiveMult('soil')
        : fmtPt(pt) + ' pt・倍率 ×' + fmtPassiveMult(def.id);
      nm.appendChild(cnt);
      body.appendChild(gardenDetailHead(nm, 'pass:' + def.id, def.short + 'のパッシブ'));
      if(gardenDetailIsOpen('pass:' + def.id)){
        var ds = document.createElement('div'); ds.className = 'sdesc';
        if(def.id === 'soil'){
          ds.textContent = '時間側の倍率（10^(0.0001×pt)・土壌の成長速度は乗算／成熟時間は除算）';
        }else{
          ds.textContent = def.target + 'まわり全部への倍率（式：10^(' + passiveK(def.id).toFixed(4) + '×pt)）';
        }
        body.appendChild(ds);
      }
      row.appendChild(ic); row.appendChild(body);
      pBox.appendChild(row);
    });
    box.appendChild(pBox);
    /* ---- specialized kinds （特化の種類）: the 32-kind list --
       alpha.148: the old per-type specialized rows become one
       row per KIND, grouped by category — kind name, lifetime
       pt and the current effect in the summary line; the
       tap-opened detail carries the growth form and the kind's
       own seed stock (the brief's 種リスト requirement: 種類・
       効果・所持数を一望). 'all' keeps its single Δe row on
       top — the exception pair has no kinds. 発掘's kinds show
       only once the dig is unlocked and 蔦's only once the
       vines are, the visibility their categories use. ---- */
    var spH = null, spIntro = null, spBox = null;
    if(typeof birdUnlocked === 'function' && birdUnlocked()){
      spH = document.createElement('h3');
      spH.textContent = '特化の種類（32種・生涯累計）';
      box.appendChild(spH);
      spIntro = document.createElement('div');
      spIntro.className = 'grove-line';
      spIntro.textContent = '特化型の種は「種類」ごとに分かれているわ。特化型の株の実を収穫すると、その株の種類に ' + PASSIVE_BASE_PT + 'pt × 果樹園倍率 × 品種改良の副接続 が積み上がるの（生産中の特化株も1時間ごとに同じ単価を供給）。基本種がカテゴリ全体に広く薄く効くのに対して、特化の種類は1つの要素だけに深く効くわ。種類の作り分けと増殖は鳥の仕事で、植えるのは下の「種のストック」から。';
      box.appendChild(spIntro);
      spBox = document.createElement('div');
      spBox.className = 'seed-stock';
      (function(){
        var pt = spPassivePt('all');
        var row = document.createElement('div');
        row.className = 'seed-row' + (pt <= 0 ? ' empty' : '');
        var ic = document.createElement('span'); ic.className = 'sic'; ic.setAttribute('aria-hidden', 'true'); ic.innerHTML = spSvgOf(seedDef('all'));
        var bd = document.createElement('div'); bd.className = 'sbody';
        var nm = document.createElement('div'); nm.className = 'sname';
        nm.textContent = '全増加の特化（生産指数 Δe）';
        var cnt = document.createElement('span'); cnt.className = 'scount'; cnt.textContent = fmtPt(pt) + ' pt・Δe +' + spDeltaEPassive().toFixed(4);
        nm.appendChild(cnt);
        bd.appendChild(gardenDetailHead(nm, 'spk:all', '全増加の特化'));
        if(gardenDetailIsOpen('spk:all')){
          var ds = document.createElement('div'); ds.className = 'sdesc';
          ds.textContent = '生産指数への加算 Δe（常時）。特化型の種の所持数 ×' + spStockCount('all') + '。全増加だけは種類に分かれないの——倍率が基本側、対数が特化側という対のままよ。';
          bd.appendChild(ds);
        }
        row.appendChild(ic); row.appendChild(bd);
        spBox.appendChild(row);
      })();
      SP_KIND_TYPES.forEach(function(type){
        if(type === 'dig' && !(typeof digUnlocked === 'function' && digUnlocked())) return;
        if(type === 'tsuta' && !vineUnlocked()) return;
        /* alpha.201: dig has a seed def now, so it takes the
           same icon / name path as every other type (before, it
           was the one type with no def and wore a ⛏ instead). */
        var tdef = seedDef(type);
        spKindsOfType(type).forEach(function(kd){
          var pt = spKindPt(kd.key);
          var row = document.createElement('div');
          row.className = 'seed-row' + (pt <= 0 ? ' empty' : '');
          var ic = document.createElement('span'); ic.className = 'sic'; ic.setAttribute('aria-hidden', 'true'); ic.innerHTML = tdef ? spSvgOf(tdef) : '⛏';
          var bd = document.createElement('div'); bd.className = 'sbody';
          var nm = document.createElement('div'); nm.className = 'sname';
          nm.textContent = (tdef ? tdef.short : '発掘') + '・' + kd.name;
          var cnt = document.createElement('span'); cnt.className = 'scount'; cnt.textContent = fmtPt(pt) + ' pt';
          nm.appendChild(cnt);
          bd.appendChild(gardenDetailHead(nm, 'spk:' + kd.key, kd.name));
          var ds0 = document.createElement('div'); ds0.className = 'sdesc';
          ds0.textContent = spKindEffectText(kd.key);
          bd.appendChild(ds0);
          /* alpha.155: the kind's passive line — its pool and
             the effect it currently adds on the same dial (the
             main line above already includes this term). */
          var dsp = document.createElement('div'); dsp.className = 'sdesc';
          dsp.textContent = 'パッシブ ' + fmtPt(spKindPassivePt(kd.key)) + ' pt：' + spKindPassiveEffectText(kd.key) + '（同じ種類を収穫するたび、その ' + Math.round(SPK.PASSIVE_SHARE * 100) + '% がこちらにも積み上がるわ）';
          bd.appendChild(dsp);
          if(gardenDetailIsOpen('spk:' + kd.key)){
            var ds = document.createElement('div'); ds.className = 'sdesc';
            /* alpha.201: dig kinds hold real seed stock now —
               the old "no seed entity" line is gone; dig takes
               the same stock wording, with the find named as
               the source in place of the birds. */
            ds.textContent = '成長形態：' + kd.form + '。特化型の種の所持数 ×' + spKindStockCount(kd.key) + '（植えると、この種類に積み上がる特化株になるわ）。'
              + (type === 'dig' ? 'この種は発掘の発見からのみ手に入るの（鳥は増殖だけを受け持つわ）。' : '');
            bd.appendChild(ds);
          }
          row.appendChild(ic); row.appendChild(bd);
          spBox.appendChild(row);
        });
      });
      box.appendChild(spBox);
    }
    /* ---- auto-replant per-plot config （植え継ぎの掌握, beta.32):
       one row per plot — an on/off check, the plot's current
       designation, and a 変更 button that expands the seed
       picker inside the row. Every change saves at once and
       re-renders, the same manners as the old single pick. ---- */
    var rh = null, rIntro = null, rList = null;
    if(state.primal && state.primal.m_replant){
      rh = document.createElement('h3');
      rh.textContent = '自動植え直し（植え継ぎの掌握）';
      box.appendChild(rh);
      rIntro = document.createElement('div');
      rIntro.className = 'grove-line';
      rIntro.textContent = '区画ごとに、自動で植える種を決めておけるわ。チェックを入れた区画には、転輪後に園が開いたときと、株が寿命を終えて空いたときに、指定した種を在庫から自動で植えるの（在庫がある間だけ）。転輪で株が残った区画には、植え足さないわ。';
      box.appendChild(rIntro);
      rList = document.createElement('div');
      rList.className = 'seed-stock';
      for(var pi = 0; pi < fruitSlots(); pi++){
        (function(i){
          var cfg = replantCfgAt(i);
          var row = document.createElement('div');
          row.className = 'seed-row';
          var chk = document.createElement('input');
          chk.type = 'checkbox';
          chk.checked = !!(cfg && cfg.on);
          chk.style.cssText = 'flex:0 0 auto;width:17px;height:17px;accent-color:var(--emerald);cursor:pointer;';
          chk.setAttribute('aria-label', '区画 ' + (i + 1) + ' の自動植え直しを有効にする');
          chk.addEventListener('change', function(){
            if(!Array.isArray(state.replantCfg)) state.replantCfg = defaultReplantCfg();
            var cur = replantCfgAt(i);
            if(cur) cur.on = chk.checked;
            else state.replantCfg[i] = { t: null, sp: 0, on: chk.checked };
            lastGardenSig = null;
            renderFruit();
            saveGame(true);
          });
          var rBody = document.createElement('div');
          rBody.className = 'sbody';
          var rNm = document.createElement('div');
          rNm.className = 'sname';
          rNm.textContent = '区画 ' + (i + 1);
          var rDs = document.createElement('div');
          rDs.className = 'sdesc';
          rDs.textContent = (cfg && seedTypeKnown(cfg.t)) ? (cfg.sp ? (spKindKeyOf(cfg.t, cfg.spk) ? spKindSeedName(spKindKeyOf(cfg.t, cfg.spk)) : spSeedName(cfg.t)) : seedDef(cfg.t).name) : '指定なし';
          rBody.appendChild(rNm); rBody.appendChild(rDs);
          var chBtn = document.createElement('button');
          chBtn.type = 'button';
          chBtn.textContent = '変更';
          chBtn.setAttribute('aria-label', '区画 ' + (i + 1) + ' に自動で植える種を変更する');
          chBtn.addEventListener('click', function(){
            replantEditIdx = (replantEditIdx === i) ? -1 : i;
            lastGardenSig = null;
            renderFruit();
          });
          row.appendChild(chk); row.appendChild(rBody); row.appendChild(chBtn);
          rList.appendChild(row);
          if(replantEditIdx === i){
            var mkPick = function(label, val, sp, spk){
              var b = document.createElement('button');
              b.type = 'button';
              b.textContent = label;
              var cur2 = replantCfgAt(i);
              if(val === null){ if(!(cur2 && seedTypeKnown(cur2.t))) b.className = 'active'; }
              else if(cur2 && cur2.t === val && (cur2.sp ? 1 : 0) === sp && (!sp || spKindKeyOf(cur2.t, cur2.spk) === (spk || spKindKeyOf(val, null)))) b.className = 'active';
              b.addEventListener('click', function(){
                if(!Array.isArray(state.replantCfg)) state.replantCfg = defaultReplantCfg();
                if(val === null){
                  state.replantCfg[i] = null;
                }else{
                  var prev = replantCfgAt(i);
                  var nc = { t: val, sp: sp, on: prev ? !!prev.on : true };
                  if(sp && spk) nc.spk = spk;
                  state.replantCfg[i] = nc;
                }
                replantEditIdx = -1;
                lastGardenSig = null;
                renderFruit();
                saveGame(true);
              });
              return b;
            };
            var pickRow = document.createElement('div');
            pickRow.className = 'subtabs';
            pickRow.style.marginBottom = '0';
            pickRow.appendChild(mkPick('指定なし', null, 0));
            SEED_TYPES.forEach(function(def){
              if(!seedTypeVisible(def)) return;
              pickRow.appendChild(mkPick(def.name, def.id, 0));
            });
            rList.appendChild(pickRow);
            if(birdUnlocked()){
              /* alpha.148: specialized picks are per KIND */
              var pickSpRow = document.createElement('div');
              pickSpRow.className = 'subtabs';
              pickSpRow.style.marginBottom = '0';
              SEED_TYPES.forEach(function(def){
                if(!seedTypeVisible(def)) return;
                if(def.id === 'all'){ pickSpRow.appendChild(mkPick('特化型の' + def.name, def.id, 1, null)); return; }
                spKindsOfType(def.id).forEach(function(kd){
                  pickSpRow.appendChild(mkPick(spKindSeedName(kd.key), def.id, 1, kd.key));
                });
              });
              rList.appendChild(pickSpRow);
            }
          }
        })(pi);
      }
      box.appendChild(rList);
    }
    /* ---- 前回の構成で植える (beta.30, 植え継ぎ achievement):
       shown ONLY once gardenReplantUnlocked(). Deliberately a
       separate block from the automatic replant above: that one
       re-plants a designated type whenever a株's life ends; this
       one restores, by hand and in one press, the layout the
       garden had when the wheel last turned (state.fruit.
       lastLayout), as far as the current stock and free plots
       allow. The line breaks the remembered layout down per type
       (specialized株 marked as such) and the button carries the
       count that can actually be planted right now; when nothing
       can be planted it is disabled. */
    var llH = null, llLine = null, llRow = null;
    if(gardenReplantUnlocked()){
      var layout = state.fruit.lastLayout || [];
      llH = document.createElement('h3');
      llH.textContent = '前回の構成で植える（植え継ぎ）';
      box.appendChild(llH);
      llLine = document.createElement('div');
      llLine.className = 'grove-line';
      var byKey = {}, keyOrder = [];
      layout.forEach(function(e){
        if(!e || !seedTypeKnown(e.t)) return;
        var kk3 = e.sp ? spKindKeyOf(e.t, e.spk) : null;
        var k = e.t + (e.sp ? ':s' + (kk3 || '') : '');
        if(!byKey[k]){ byKey[k] = { t: e.t, sp: e.sp ? 1 : 0, spk: kk3, n: 0 }; keyOrder.push(k); }
        byKey[k].n++;
      });
      var freePlots = fruitSlots() - aliveCount;
      var simStock = {}, simSp = {}, plantable = 0;
      SEED_TYPE_IDS.forEach(function(id){ simStock[id] = seedStockCount(id); });
      SP_KIND_DEFS.forEach(function(kd){ simSp[kd.key] = spKindStockCount(kd.key); });
      simSp['all'] = spStockCount('all');
      layout.forEach(function(e){
        if(!e || !seedTypeKnown(e.t)) return;
        if(freePlots <= 0) return;
        if(e.sp){
          var sk = spKindKeyOf(e.t, e.spk) || 'all';
          if(!(simSp[sk] > 0)) return; simSp[sk]--;
        }
        else{ if(simStock[e.t] <= 0) return; simStock[e.t]--; }
        freePlots--; plantable++;
      });
      if(!layout.length){
        llLine.textContent = 'まだ覚えている構成はないわ。転輪のときに植わっていた株の構成を、森が覚えていてくれるの。';
      }else{
        var llParts = keyOrder.map(function(k){
          var g = byKey[k];
          return (g.sp ? (g.spk ? spKindSeedName(g.spk) : spSeedName(g.t)) : seedDef(g.t).name) + ' ×' + g.n;
        }).join('・');
        llLine.textContent = '前回の構成：' + llParts + '——転輪のときに覚えた植え付けよ。種の在庫の範囲で、一括で植え直せるわ（寿命を終えた株を自動で植え直す「自動植え直し」とは別の、手で押す植え継ぎよ）。';
      }
      box.appendChild(llLine);
      llRow = document.createElement('div');
      llRow.className = 'subtabs';
      llRow.style.marginBottom = '0';
      var llBtn = document.createElement('button');
      llBtn.type = 'button';
      llBtn.textContent = '前回の構成で植える（' + plantable + ' 株）';
      llBtn.disabled = plantable <= 0;
      llBtn.setAttribute('aria-label', '前回の構成で植える');
      llBtn.addEventListener('click', function(){ plantLastLayout(); });
      llRow.appendChild(llBtn);
      box.appendChild(llRow);
    }
    var h1 = document.createElement('h3');
    h1.textContent = '種のストック（種類を選んで植える）';
    box.appendChild(h1);
    var stockBox = document.createElement('div');
    stockBox.className = 'seed-stock';
    SEED_TYPES.forEach(function(def){
      if(!seedTypeVisible(def)) return;
      var n = seedStockCount(def.id);
      var row = document.createElement('div');
      row.className = 'seed-row' + (n <= 0 ? ' empty' : '');
      var ic = document.createElement('span'); ic.className = 'sic'; ic.setAttribute('aria-hidden', 'true'); ic.innerHTML = def.svg;
      var body = document.createElement('div'); body.className = 'sbody';
      var nm = document.createElement('div'); nm.className = 'sname';
      nm.textContent = def.name;
      /* alpha.116: the summary line carries the type's total
         multiplier (seedMult — the same 'この種類の合計' the
         plot cells quote); the description moves into the
         tap-opened detail below. */
      var cnt = document.createElement('span'); cnt.className = 'scount'; cnt.textContent = '× ' + n + '・合計 ×' + seedMult(def.id).toFixed(2);
      nm.appendChild(cnt);
      body.appendChild(gardenDetailHead(nm, 'stock:' + def.id, def.name));
      if(gardenDetailIsOpen('stock:' + def.id)){
        var ds = document.createElement('div'); ds.className = 'sdesc';
        if(def.id === 'all'){
          /* 全増加の種だけは固定の基本値ではなく現在の実効値を出す:
             1株あたりの増分 = ((株ブースト plantMult − 1) ＋ 品種改良の
             加算) × 果樹園倍率 G — seedMult('all') の1株項そのもの
             （alpha.191: 品種改良の加算も含めて式と一致させた）。
             表示専用で、倍率そのものは seedMult('all') の従来式のまま。 */
          var pmNow = plantMult();
          var perPct = Math.round(((pmNow - 1) + varietyBonusAdd('all')) * G * 1000) / 10;
          ds.textContent = '全生産が 1株ごとに +' + perPct + '%（株ブースト×' + (Math.round(pmNow * 100) / 100) + '・果樹園倍率×' + (Math.round(G * 100) / 100) + '）';
        }else{
          /* alpha.191: 他の基本種も実効値で出す。説明文の数字は
             seedPerPlantDesc が現在の実効値（1 + effBonusOf ×
             株ブースト × 果樹園倍率 G）で埋め、内訳の注記は
             全増加の文法に揃える（alpha.190 の注記だけの形から
             前進）。 */
          var pmB = plantMult();
          ds.textContent = seedPerPlantDesc(def) + '（株ブースト×' + (Math.round(pmB * 100) / 100) + '・果樹園倍率×' + (Math.round(G * 100) / 100) + '）';
        }
        body.appendChild(ds);
      }
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = full ? '区画が満杯' : '植える';
      btn.disabled = n <= 0 || full;
      btn.setAttribute('aria-label', def.name + 'を空き区画に植える');
      btn.addEventListener('click', function(){ plantSeed(def.id); });
      row.appendChild(ic); row.appendChild(body); row.appendChild(btn);
      stockBox.appendChild(row);
    });
    /* specialized （特化型） seed stock: 'all' keeps its single
       row; the element types show one row PER KIND that holds
       stock (alpha.148), planted through plantSpecialSeed into
       the same plots */
    SEED_TYPES.forEach(function(def){
      if(!seedTypeVisible(def)) return;
      if(def.id !== 'all') return;
      var n = spStockCount('all');
      if(n <= 0) return;
      var row = document.createElement('div');
      row.className = 'seed-row';
      var ic = document.createElement('span'); ic.className = 'sic'; ic.setAttribute('aria-hidden', 'true'); ic.innerHTML = spSvgOf(def);
      var body = document.createElement('div'); body.className = 'sbody';
      var nm = document.createElement('div'); nm.className = 'sname';
      nm.textContent = spSeedName('all');
      var cnt = document.createElement('span'); cnt.className = 'scount';
      cnt.textContent = '× ' + n + '・Δe 植株分 +' + spDeltaEPlants().toFixed(4);
      nm.appendChild(cnt);
      body.appendChild(gardenDetailHead(nm, 'stocksp:all', spSeedName('all')));
      if(gardenDetailIsOpen('stocksp:all')){
        var ds = document.createElement('div'); ds.className = 'sdesc';
        ds.textContent = '鳥たちが仕上げてきた特化型。植えると生産指数の源泉になるわ（Δe ＝ 0.0018×ln(1＋品種Lv) × 株数/(株数＋2)・今の植株分 +' + spDeltaEPlants().toFixed(4) + '）。実りを終えると特化型の種が戻ってくるわ。';
        body.appendChild(ds);
      }
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = full ? '区画が満杯' : '植える';
      btn.disabled = n <= 0 || full;
      btn.setAttribute('aria-label', spSeedName('all') + 'を空き区画に植える');
      btn.addEventListener('click', function(){ plantSpecialSeed('all'); });
      row.appendChild(ic); row.appendChild(body); row.appendChild(btn);
      stockBox.appendChild(row);
    });
    SP_KIND_DEFS.forEach(function(kd){
      var def = seedDef(kd.type);
      if(!seedTypeVisible(def)) return;
      var n = spKindStockCount(kd.key);
      if(n <= 0) return;
      var row = document.createElement('div');
      row.className = 'seed-row';
      var ic = document.createElement('span'); ic.className = 'sic'; ic.setAttribute('aria-hidden', 'true'); ic.innerHTML = spSvgOf(def);
      var body = document.createElement('div'); body.className = 'sbody';
      var nm = document.createElement('div'); nm.className = 'sname';
      nm.textContent = spKindSeedName(kd.key);
      var cnt = document.createElement('span'); cnt.className = 'scount';
      cnt.textContent = '× ' + n + '・特化ボーナス +' + spEffBonusOf(kd.type).toFixed(2) + '／株';
      nm.appendChild(cnt);
      body.appendChild(gardenDetailHead(nm, 'stocksp:' + kd.key, spKindSeedName(kd.key)));
      if(gardenDetailIsOpen('stocksp:' + kd.key)){
        var ds = document.createElement('div'); ds.className = 'sdesc';
        /* alpha.201: dig kinds are the one family the birds did
           NOT finish — they are found, not made — so their line
           names the find as the source. */
        ds.textContent = (kd.type === 'dig' ? '発掘で見つけた特化型。' : '鳥たちが仕上げてきた特化型。') + '植えると ' + def.target + ' へ特化ボーナス +' + spEffBonusOf(kd.type).toFixed(2) + '／株（ルーツの品種Lv・株ブースト・果樹園倍率で伸びる）で効き、実と時間供給は「' + kd.name + '」の種類に積み上がるわ。実りを終えると同じ種類の特化型の種が戻ってくるわ。';
        body.appendChild(ds);
      }
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = full ? '区画が満杯' : '植える';
      btn.disabled = n <= 0 || full;
      btn.setAttribute('aria-label', spKindSeedName(kd.key) + 'を空き区画に植える');
      btn.addEventListener('click', function(){ plantSpecialSeed(kd.key); });
      row.appendChild(ic); row.appendChild(body); row.appendChild(btn);
      stockBox.appendChild(row);
    });
    box.appendChild(stockBox);
    var h2 = document.createElement('h3');
    h2.textContent = '区画（' + aliveCount + ' / ' + fruitSlots() + '）';
    box.appendChild(h2);
    var grid = document.createElement('div');
    grid.className = 'plot-grid';
    /* alpha.218: cells are built in PLOT order — an empty plot
       renders its vacant cell in place, between its neighbours,
       so the grid the player reads is the plot layout itself */
    var slotList = [];
    for(var sli = 0; sli < fruitSlots(); sli++) slotList.push(sli);
    slotList.forEach(function(idx){
      var p = (state.fruit.plants || [])[idx];
      if(!p || p.u <= now){
        var vac = document.createElement('div');
        vac.className = 'plot-cell vacant pickable';
        vac.setAttribute('role', 'button');
        vac.setAttribute('tabindex', '0');
        vac.setAttribute('aria-label', '空き区画：タップで植える種を選ぶ');
        var vacT = document.createElement('div'); vacT.textContent = '空き区画';
        var vacH = document.createElement('div'); vacH.className = 'pick-hint'; vacH.textContent = 'タップで種を選んで植える';
        vac.appendChild(vacT); vac.appendChild(vacH);
        vac.addEventListener('click', openPlantModal);
        vac.addEventListener('keydown', function(ev){ if(ev.key === 'Enter' || ev.key === ' '){ ev.preventDefault(); openPlantModal(); } });
        grid.appendChild(vac);
        return;
      }
      var def = seedDef(p.t);
      var cell = document.createElement('div');
      cell.className = 'plot-cell';
      var pic = document.createElement('span'); pic.setAttribute('aria-hidden', 'true'); pic.innerHTML = p.sp ? spSvgOf(def) : def.svg;
      var nm = document.createElement('div'); nm.className = 'pname'; nm.textContent = def.fruitName + (p.sp ? '（特化' + (spKindKeyOf(p.t, p.spk) ? '・' + spKindDef(spKindKeyOf(p.t, p.spk)).name : '') + '）' : '');
      var inf = document.createElement('div'); inf.className = 'pinfo';
      if(p.sp){
        if(now < p.m){
          inf.textContent = '成熟中（まだ生産しない）・成熟まで あと ' + fmtTime(Math.max(0, (p.m - now) / 1000)) + '（タップで短縮）・全体の残り あと ' + fmtTime(Math.max(0, (p.u - now) / 1000));
        }else if(p.f){
          inf.textContent = '収穫待ち・特化型の株（' + (p.t === 'all' ? '生産指数の源泉 Δe +' + spDeltaEPlants().toFixed(4) : def.target + 'への特化ボーナス +' + spEffBonusOf(p.t).toFixed(2) + '／株') + '）・生産の残り あと ' + fmtTime(Math.max(0, (p.u - now) / 1000));
        }else{
          inf.textContent = '生産中・特化型の株（' + (p.t === 'all' ? '生産指数の源泉 Δe +' + spDeltaEPlants().toFixed(4) : def.target + 'への特化ボーナス +' + spEffBonusOf(p.t).toFixed(2) + '／株') + '）・次の実りまで あと ' + fmtTime(Math.max(0, (p.r - now) / 1000)) + '・生産の残り あと ' + fmtTime(Math.max(0, (p.u - now) / 1000));
        }
      }else if(now < p.m){
        inf.textContent = '成熟中（まだ生産しない）・成熟まで あと ' + fmtTime(Math.max(0, (p.m - now) / 1000)) + '（タップで短縮）・全体の残り あと ' + fmtTime(Math.max(0, (p.u - now) / 1000));
      }else if(p.f){
        inf.textContent = '収穫待ち・' + def.target + ' ×' + seedMult(p.t).toFixed(2) + '（この種類の合計）・生産の残り あと ' + fmtTime(Math.max(0, (p.u - now) / 1000));
      }else{
        inf.textContent = '生産中・' + def.target + ' ×' + seedMult(p.t).toFixed(2) + '（この種類の合計）・次の実りまで あと ' + fmtTime(Math.max(0, (p.r - now) / 1000)) + '・生産の残り あと ' + fmtTime(Math.max(0, (p.u - now) / 1000));
      }
      cell.appendChild(pic); cell.appendChild(nm); cell.appendChild(inf);
      if(p.f && now >= p.m){
        var hv = document.createElement('button');
        hv.type = 'button'; hv.className = 'harv'; hv.textContent = '収穫する（' + def.short + (p.sp ? '特化' : '') + ' +' + fmtPt(passiveHarvestGain(p.t)) + 'pt）';
        hv.setAttribute('aria-label', def.fruitName + 'を収穫する');
        hv.addEventListener('click', function(){ harvestPlantFruit(idx); });
        cell.appendChild(hv);
      }
      var th = document.createElement('button');
      th.type = 'button'; th.className = 'thin'; th.textContent = '間引く';
      th.setAttribute('aria-label', def.fruitName + 'の株を間引く');
      th.addEventListener('click', function(){ thinPlant(idx); });
      cell.appendChild(th);
      grid.appendChild(cell);
    });
    box.appendChild(grid);
    if(groves.length){
      var gl = document.createElement('div');
      gl.className = 'grove-line';
      var byType = {};
      groves.forEach(function(g){ byType[g.t] = (byType[g.t] || 0) + 1; });
      var parts = SEED_TYPES.filter(function(d){ return byType[d.id]; }).map(function(d){ return d.fruitName + ' ×' + byType[d.id]; }).join('・');
      gl.textContent = '遠方の株（鳥が運んだ種）：' + parts + '——成熟すると、運んだ種と同じ種類が ' + seedGainBoosted(groveReturnCount()) + ' 個ずつ戻ってくるわ。';
      box.appendChild(gl);
    }
    /* ---- section order in the pane: ① the field (plot heading,
       grid, distant groves) at the very top, ② the seed stock,
       ③ the other controls (auto-replant), and ④ the harvest
       passives — reference-only information — at the very bottom,
       with the 果樹園倍率 note just above them. Opening the garden
       now lands straight on the field and its harvest buttons
       instead of the passive list pushing every operation down.
       The blocks above are still built in their historical order;
       re-appending each root here relocates it into this final
       order (appendChild moves a node already in the tree). The
       displayed content and the update behaviour are unchanged.
       alpha.127: the four groups now land in the pane's three
       subtab sections instead of one long scroll — ①③ (the
       field and its planting controls: auto-replant, the
       last-layout restore, the planting notes) in 区画， ② in
       所持種， ④ (with the 果樹園倍率 note that introduces it)
       in パッシブ. applyFruitTab shows the remembered section;
       the hidden ones keep their freshly built content, so a
       harvest landing while another tab is up is already
       reflected when the player switches over. */
    var secPlots = document.createElement('div'); secPlots.id = 'gardenSecPlots';
    var secStock = document.createElement('div'); secStock.id = 'gardenSecStock';
    var secPassive = document.createElement('div'); secPassive.id = 'gardenSecPassive';
    secPlots.appendChild(h2); secPlots.appendChild(grid);
    if(groves.length) secPlots.appendChild(gl);
    if(lastPlantReturnNote) secPlots.appendChild(prn);
    if(lastAutoPlantNote) secPlots.appendChild(apn);
    if(state.primal && state.primal.m_replant){ secPlots.appendChild(rh); secPlots.appendChild(rIntro); secPlots.appendChild(rList); }
    if(llH){ secPlots.appendChild(llH); secPlots.appendChild(llLine); secPlots.appendChild(llRow); }
    secStock.appendChild(h1); secStock.appendChild(stockBox);
    secPassive.appendChild(gLine);
    secPassive.appendChild(ph); secPassive.appendChild(pIntro); secPassive.appendChild(pBox);
    if(spH){ secPassive.appendChild(spH); secPassive.appendChild(spIntro); secPassive.appendChild(spBox); }
    box.appendChild(secPlots); box.appendChild(secStock); box.appendChild(secPassive);
    applyFruitTab();
  }
  var fruitBtn = $('fruitHarvest');
  if(fruitBtn) fruitBtn.addEventListener('click', harvestFruit);
  /* Main-screen harvest: the ripe fruit hangs in the frame (see
     renderFruitOrb); tapping it is the same harvestFruit() as the
     panel button. pointerdown is stopped so the tap does not also
     count as a clicker tap on the frame, mirroring the event orbs. */
  var fruitOrbBtn = $('fruitOrb');
  if(fruitOrbBtn){
    fruitOrbBtn.addEventListener('pointerdown', function(e){ e.stopPropagation(); });
    fruitOrbBtn.addEventListener('click', function(){
      /* the orb serves株 fruit first (harvest passive), then the
         garden's seed fruit — the same priority renderFruitOrb
         draws by */
      var ri = firstRipePlantIdx(Date.now());
      if(ri >= 0) harvestPlantFruit(ri);
      else harvestFruit();
    });
  }
  /* (the old fruitPlant button is retired — planting picks a type
     in the stock list rendered by renderGarden) */

