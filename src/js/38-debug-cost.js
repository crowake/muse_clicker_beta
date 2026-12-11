"use strict";
  /* ================= cost measurement API (v3.4.1, extended v3.4.3) =================
     v3.4.3 adds benchSaveFull (the whole saveGame pipeline, writes
     redirected to scratch keys), benchRenderBreakdown (refreshShop
     / renderStats / renderTree / layer renders timed separately)
     and benchTapBurst (a 30/sec x 10sec pointerdown burst on a
     cloned state, with long-task observation). On-demand benchmarks for the debug page's 計算コスト section.
     The debug page loads this game in a hidden probe iframe
     (…#costprobe) and calls window.__MUSE_COST__; nothing here
     runs during normal play, and no benchmark mutates the live
     state (the production / render / save benches only call the
     game's own read paths — refresh() is the game's real render
     pass — and the offline dry run settles a deep clone inside
     the probe, whose saveGame is disabled, then restores the
     live state object). Reported times are this device's, and
     per-call figures include the performance.now() overhead of
     the harness itself. */
  function costAvgMax(times){
    var sum = 0, mx = 0;
    for(var i = 0; i < times.length; i++){ sum += times[i]; if(times[i] > mx) mx = times[i]; }
    return { avgMs: times.length ? sum / times.length : 0, maxMs: mx, totalMs: sum };
  }
  function costBenchSeries(fn, n, warm){
    var i, t0;
    for(i = 0; i < (warm || 0); i++) fn();
    var times = [];
    for(i = 0; i < n; i++){ t0 = performance.now(); fn(); times.push(performance.now() - t0); }
    return costAvgMax(times);
  }
  function costCountTrue(map){ var n = 0; if(map) for(var k in map){ if(map[k]) n++; } return n; }
  function costSummary(){
    return {
      version: GAME_VERSION,
      probe: PROBE_MODE,
      measureOn: COST_ON,
      dewLog: Math.round(bnLog10(state.dew) * 1000) / 1000,
      runLog: Math.round(bnLog10(state.run ? state.run.dew : 0) * 1000) / 1000,
      maxRunLog: state.stats ? Math.round(maxRunLogOf(state.stats) * 1000) / 1000 : 0,
      soilLevel: soilLevel(),
      soilPeak: soilPeak(),
      humusTotal: state.humus ? Math.round((state.humus.total || 0) * 1000) / 1000 : 0,
      humusStrength: Math.round(humusStrength() * 10000) / 10000,
      onceCount: costCountTrue(state.once),
      /* alpha.87: same preservation as the tree achievement
         metric — the unified state.primal contributes only its
         MTREE-origin nodes, exactly what state.mtree used to add */
      treeCount: costCountTrue(state.tree) + costCountTrue(state.ceiltree) + (function(){ var n = 0; if(state.primal) for(var pk in state.primal){ if(state.primal[pk] && MTREE_BY_ID[pk]) n++; } return n; })(),
      achCount: costCountTrue(state.ach),
      plants: state.fruit && state.fruit.plants ? state.fruit.plants.filter(function(p){ return !!p; }).length : 0,
      tickMs: 250,
      saveIntervalMs: 10000,
      offlineCapHours: offlineCapSec() / 3600,
      offlineRatePct: Math.round(offlineRate() * 100)
    };
  }
  function costBenchPipeline(n){
    n = Math.max(1, Math.min(5000, Math.floor(n) || 1000));
    var sampleLog = bnLog10(perSecond());
    if(!isFinite(sampleLog)) sampleLog = 10;
    function pack(r){ return { n: n, avgUs: Math.round(r.avgMs * 100000) / 100, maxUs: Math.round(r.maxMs * 100000) / 100, totalMs: Math.round(r.totalMs * 100) / 100 }; }
    return {
      n: n,
      finishProd: pack(costBenchSeries(function(){ return finishProd(sampleLog); }, n, 20)),
      perSecondRaw: pack(costBenchSeries(function(){ return perSecondRaw(); }, n, 20)),
      clickGainRaw: pack(costBenchSeries(function(){ return clickGainRaw(); }, n, 20)),
      flowerBonusRaw: pack(costBenchSeries(function(){ return flowerBonusRaw(); }, n, 20))
    };
  }
  function costBenchLayers(n){
    n = Math.max(1, Math.min(20000, Math.floor(n) || 5000));
    var layerSample = plantBoostLog() + beeBoostLog() + birdBoostLog() + soilBoostLog() + passiveLog('all');
    var defs = [
      ['株（plantBoostLog）', function(){ return plantBoostLog(); }],
      ['蜂（beeBoostLog）', function(){ return beeBoostLog(); }],
      ['鳥（birdBoostLog）', function(){ return birdBoostLog(); }],
      ['土壌（soilBoostLog）', function(){ return soilBoostLog(); }],
      ['蔦（vineBoostLog）', function(){ return vineBoostLog(layerSample); }],
      ['収穫パッシブ全種（passiveLog 合計）', function(){ var s = 0; for(var i = 0; i < SEED_TYPE_IDS.length; i++) s += passiveLog(SEED_TYPE_IDS[i]); return s; }],
      ['第2層リフト（prodLogBoost）', function(){ return prodLogBoost(); }],
      ['生産指数（expBoost）', function(){ return expBoost(); }],
      ['恵み倍率（onceMult・all）', function(){ return onceMult('all'); }],
      ['ツリー倍率（treeMult・all）', function(){ return treeMult('all'); }],
      ['実績倍率（achBonusMult・all）', function(){ return achBonusMult('all'); }]
    ];
    return defs.map(function(d){
      var r = costBenchSeries(d[1], n, 50);
      return { name: d[0], n: n, avgUs: Math.round(r.avgMs * 100000) / 100, maxUs: Math.round(r.maxMs * 100000) / 100, totalMs: Math.round(r.totalMs * 100) / 100 };
    });
  }
  function costBenchRender(n){
    n = Math.max(1, Math.min(100, Math.floor(n) || 20));
    var times = [], i, t0;
    refresh();
    for(i = 0; i < n; i++){ t0 = performance.now(); refresh(); times.push(performance.now() - t0); }
    var r = costAvgMax(times);
    return { n: n, avgMs: Math.round(r.avgMs * 1000) / 1000, maxMs: Math.round(r.maxMs * 1000) / 1000, totalMs: Math.round(r.totalMs * 100) / 100 };
  }
  function costBenchSave(n){
    n = Math.max(1, Math.min(500, Math.floor(n) || 50));
    var str = '', times = [], i, t0;
    for(i = 0; i < n; i++){ t0 = performance.now(); str = JSON.stringify(state); times.push(performance.now() - t0); }
    var r = costAvgMax(times);
    var bytes = 0;
    try{ bytes = new Blob([str]).size; }catch(e){}
    return { n: n, bytes: bytes, chars: str.length, avgMs: Math.round(r.avgMs * 1000) / 1000, maxMs: Math.round(r.maxMs * 1000) / 1000, saveIntervalMs: 10000 };
  }
  /* ---- v3.4.3 extension 1: FULL save pipeline ------------------
     benchSave above times JSON.stringify(state) alone. A real
     saveGame does much more, in this order: peek the stored save
     (getItem + parse), stringify the whole state, read it back
     and parse it again to verify, build + stringify + parse the
     bee backup, read + parse the previous fruit backup, build +
     stringify + parse the fruit backup, and synchronously write
     all three keys to localStorage. This bench reproduces every
     one of those steps with the same payloads, EXCEPT that the
     three writes go to dedicated scratch keys (removed again
     when the bench ends) instead of the real save keys — so the
     measured write cost is the real synchronous localStorage
     cost at the real payload sizes, while the player's save is
     never touched, not even in the probe. The live state object
     is never mutated (no rev / savedAt bump, no alloc sync), and
     the bench verifies both facts before returning. */
  var COST_SCRATCH_KEYS = [LINE_KEY_PREFIX + 'cost-scratch-main-v1', LINE_KEY_PREFIX + 'cost-scratch-bee-v1', LINE_KEY_PREFIX + 'cost-scratch-fruit-v1'];
  function costPhaseStat(times){
    var r = costAvgMax(times);
    return { avgMs: Math.round(r.avgMs * 1000) / 1000, maxMs: Math.round(r.maxMs * 1000) / 1000, totalMs: Math.round(r.totalMs * 100) / 100 };
  }
  function costBenchSaveFull(n){
    n = Math.max(1, Math.min(100, Math.floor(n) || 20));
    var storedBefore = null;
    try{ storedBefore = localStorage.getItem(SAVE_KEY); }catch(e){}
    var stateJsonBefore = '';
    try{ stateJsonBefore = JSON.stringify(state); }catch(e){}
    var phParse = [], phStringify = [], phVerify = [], phBackup = [], phWrite = [], phTotal = [];
    var bytes = 0, chars = 0, beeBytes = 0, fruitBytes = 0;
    try{
      for(var i = 0; i < n; i++){
        var iterT0 = performance.now();
        /* 1. stored-save read + parse (peekStoredSave equivalent) */
        var t0 = performance.now();
        var rawStored = null;
        try{ rawStored = localStorage.getItem(SAVE_KEY); if(rawStored) JSON.parse(rawStored); }catch(e1){}
        phParse.push(performance.now() - t0);
        /* 2. whole-state stringify */
        t0 = performance.now();
        var str = JSON.stringify(state);
        phStringify.push(performance.now() - t0);
        chars = str.length;
        try{ bytes = new Blob([str]).size; }catch(e2){}
        /* 3. read-back verification parse */
        t0 = performance.now();
        try{ JSON.parse(str); }catch(e3){}
        phVerify.push(performance.now() - t0);
        /* 4. backups: bee build/stringify/parse + previous fruit
           backup read/parse + fruit build/stringify/parse */
        t0 = performance.now();
        var beeStr = '', fruitStr = '';
        try{
          beeStr = JSON.stringify({ bee: state.bee, beesBlessing: !!(state.once && state.once.bees), savedAt: state.savedAt });
          JSON.parse(beeStr);
          var prevFruitRaw = null;
          try{ prevFruitRaw = localStorage.getItem(FRUIT_SAVE_KEY); if(prevFruitRaw) JSON.parse(prevFruitRaw); }catch(e4){}
          fruitStr = JSON.stringify({ fruit: state.fruit, passive: state.passive, replantCfg: state.replantCfg, ascensions: state.stats ? (Number(state.stats.ascensions) || 0) : 0, savedAt: state.savedAt });
          JSON.parse(fruitStr);
        }catch(e5){}
        phBackup.push(performance.now() - t0);
        try{ beeBytes = new Blob([beeStr]).size; fruitBytes = new Blob([fruitStr]).size; }catch(e6){}
        /* 5. synchronous writes x3 — to scratch keys, never the
           real save keys (same sizes, same storage engine) */
        t0 = performance.now();
        try{
          localStorage.setItem(COST_SCRATCH_KEYS[0], str);
          localStorage.setItem(COST_SCRATCH_KEYS[1], beeStr);
          localStorage.setItem(COST_SCRATCH_KEYS[2], fruitStr);
        }catch(e7){}
        phWrite.push(performance.now() - t0);
        phTotal.push(performance.now() - iterT0);
      }
    }finally{
      for(var ci = 0; ci < COST_SCRATCH_KEYS.length; ci++){ try{ localStorage.removeItem(COST_SCRATCH_KEYS[ci]); }catch(e8){} }
    }
    var storedAfter = null;
    try{ storedAfter = localStorage.getItem(SAVE_KEY); }catch(e9){}
    var stateJsonAfter = '';
    try{ stateJsonAfter = JSON.stringify(state); }catch(e10){}
    var tot = costPhaseStat(phTotal);
    var stringifyStat = costPhaseStat(phStringify);
    return {
      n: n, bytes: bytes, chars: chars, beeBytes: beeBytes, fruitBytes: fruitBytes,
      totalBytes: bytes + beeBytes + fruitBytes,
      avgMs: tot.avgMs, maxMs: tot.maxMs,
      stringifyAvgMs: stringifyStat.avgMs,
      breakdown: {
        parseStored: costPhaseStat(phParse),
        stringify: stringifyStat,
        verifyParse: costPhaseStat(phVerify),
        backup: costPhaseStat(phBackup),
        write: costPhaseStat(phWrite)
      },
      storedSaveUnchanged: (storedBefore === storedAfter),
      stateUnchanged: (stateJsonBefore === stateJsonAfter),
      saveIntervalMs: 10000, probe: PROBE_MODE
    };
  }
  /* ---- v3.4.3 extension 2: refresh() breakdown -----------------
     Times refresh() as a whole (same as benchRender) and then
     each part on its own: refreshShop, renderStats, renderTree,
     the other layer renders bundled (ascension info + bee + soil
     + bird + vine), and help/badges/taskbar. renderStats and
     renderTree are called DIRECTLY, so they are measured even
     while their tab / screen is closed — the same calls refresh()
     makes while they are open. renderTree's signature guard is
     reset before each timed call, so the figure is a full rebuild
     (the cost when something actually changed, which is the spike
     case), not the guarded no-op. "other" is the refresh total
     minus the measured parts (header counters, fruit checks,
     news badges and call overhead), clamped at zero. */
  function costBenchRenderBreakdown(n){
    n = Math.max(1, Math.min(100, Math.floor(n) || 20));
    var statsActive = false, treeOpen = false;
    try{ statsActive = $('page-stats').classList.contains('active'); }catch(e){}
    try{ treeOpen = $('treeScreen').classList.contains('open'); }catch(e2){}
    refresh();
    var total = costBenchSeries(function(){ refresh(); }, n, 1);
    var shop = costBenchSeries(function(){ refreshShop(); }, n, 1);
    var stats = costBenchSeries(function(){ renderStats(); }, n, 1);
    var tree = costBenchSeries(function(){ lastTreeSig = ''; renderTree(); }, n, 1);
    var layers = costBenchSeries(function(){
      renderAscInfo();
      checkBeeActive(); renderBee();
      checkSoilActive(); renderSoil();
      checkFruitActive();
      checkBirdActive(); renderBird();
      checkVineActive(); renderVine();
    }, n, 1);
    var misc = costBenchSeries(function(){ renderHelp(); renderNewsBadges(); syncTaskbar(); }, n, 1);
    function pack(r){ return { avgMs: Math.round(r.avgMs * 1000) / 1000, maxMs: Math.round(r.maxMs * 1000) / 1000, totalMs: Math.round(r.totalMs * 100) / 100 }; }
    var partsSum = shop.avgMs + stats.avgMs + tree.avgMs + layers.avgMs + misc.avgMs;
    var otherAvg = Math.max(0, total.avgMs - partsSum);
    return {
      n: n,
      refreshTotal: pack(total),
      parts: [
        { key: 'shop', name: 'refreshShop（購入リスト）', stat: pack(shop) },
        { key: 'stats', name: 'renderStats（統計タブ）', stat: pack(stats) },
        { key: 'tree', name: 'renderTree（ツリー全体再構築）', stat: pack(tree) },
        { key: 'layers', name: 'その他レイヤー描画（転輪情報＋蜂・土壌・鳥・蔦）', stat: pack(layers) },
        { key: 'misc', name: 'ヘルプ・バッジ・タスクバー同期', stat: pack(misc) }
      ],
      other: { avgMs: Math.round(otherAvg * 1000) / 1000 },
      statsTabActive: statsActive,
      treeScreenOpen: treeOpen,
      probe: PROBE_MODE
    };
  }
  /* ---- v3.4.3 extension 3: tap-burst simulation ----------------
     Probe-only. Swaps the live state for a deep clone (the same
     isolation as the offline dry run; the probe never saves), then
     dispatches real pointerdown events on the frame at `rate` per
     second for `seconds` — the exact handler path a player's taps
     take (eggObserveTap + doClick, coalesced rAF refresh included
     via the game's own loop running alongside). Each dispatch is
     timed individually; dispatches over 50ms are counted with
     their longest value, and a PerformanceObserver longtask log
     runs in parallel where the browser supports it. Afterwards
     the original state object is restored and the stored save is
     verified untouched. Returns a Promise. */
  function costBenchTapBurst(opts){
    if(!PROBE_MODE) return Promise.resolve({ error: '連打シミュレーションはプローブ内でのみ実行できます' });
    opts = opts || {};
    var rate = Math.max(1, Math.min(60, Math.floor(Number(opts.rate) || 30)));
    var seconds = Math.max(0.5, Math.min(15, Number(opts.seconds) || 10));
    var totalTaps = Math.round(rate * seconds);
    var storedBefore = costStoredRaw();
    var origState = state, origBuffs = activeBuffs, origCrit = critCharge;
    var clone = null;
    try{ clone = normalizeSave(JSON.parse(JSON.stringify(origState))); }catch(e){ return Promise.resolve({ error: String((e && e.message) || e) }); }
    state = clone;
    var longTasks = [], ltSupported = false, ltObserver = null;
    try{
      if(window.PerformanceObserver){
        var supportedTypes = (PerformanceObserver.supportedEntryTypes || []);
        if(supportedTypes.length === 0 || supportedTypes.indexOf('longtask') >= 0){
          ltObserver = new PerformanceObserver(function(list){
            var entries = list.getEntries();
            for(var li = 0; li < entries.length; li++) longTasks.push(Math.round(entries[li].duration * 1000) / 1000);
          });
          ltObserver.observe({ entryTypes: ['longtask'] });
          ltSupported = true;
        }
      }
    }catch(e2){ ltObserver = null; ltSupported = false; }
    return new Promise(function(resolve){
      var times = [], sent = 0, wallT0 = performance.now();
      var iv = setInterval(function(){
        var rect = null;
        try{ rect = frameRect(); }catch(e3){}
        var cx = rect ? rect.left + rect.width / 2 : 100;
        var cy = rect ? rect.top + rect.height / 2 : 100;
        var ev = null;
        try{ ev = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: cx, clientY: cy }); }
        catch(e4){
          try{ ev = new MouseEvent('pointerdown', { bubbles: true, cancelable: true, clientX: cx, clientY: cy }); }
          catch(e5){ ev = document.createEvent('Event'); ev.initEvent('pointerdown', true, true); }
        }
        var t0 = performance.now();
        try{ frame.dispatchEvent(ev); }catch(e6){}
        times.push(performance.now() - t0);
        sent++;
        if(sent >= totalTaps){
          clearInterval(iv);
          setTimeout(function(){
            try{ if(ltObserver) ltObserver.disconnect(); }catch(e7){}
            /* collect any longtask entries flushed late */
            try{
              if(ltObserver && ltObserver.takeRecords){
                var rest = ltObserver.takeRecords();
                for(var ri = 0; ri < rest.length; ri++) longTasks.push(Math.round(rest[ri].duration * 1000) / 1000);
              }
            }catch(e8){}
            state = origState; activeBuffs = origBuffs; critCharge = origCrit;
            closeModal('offlineModal');
            try{ refresh(); }catch(e9){}
            var r = costAvgMax(times);
            var over = 0, overMax = 0;
            for(var ti = 0; ti < times.length; ti++){ if(times[ti] > 50){ over++; if(times[ti] > overMax) overMax = times[ti]; } }
            var ltMax = 0;
            for(var lj = 0; lj < longTasks.length; lj++){ if(longTasks[lj] > ltMax) ltMax = longTasks[lj]; }
            resolve({
              rate: rate, seconds: seconds, taps: times.length,
              avgMs: Math.round(r.avgMs * 1000) / 1000,
              maxMs: Math.round(r.maxMs * 1000) / 1000,
              wallMs: Math.round((performance.now() - wallT0) * 100) / 100,
              over50Count: over,
              over50MaxMs: Math.round(overMax * 1000) / 1000,
              longTaskSupported: ltSupported,
              longTaskCount: longTasks.length,
              longTaskMaxMs: Math.round(ltMax * 1000) / 1000,
              stateRestored: (state === origState),
              storedSaveUnchanged: (costStoredRaw() === storedBefore),
              probe: PROBE_MODE
            });
          }, 120);
        }
      }, 1000 / rate);
    });
  }
  function costBnBench(n){
    n = Math.max(1, Math.min(5000, Math.floor(n) || 1000));
    var prev = COST_ON;
    COST_ON = true; COST.bnGen = 0; COST.bnOps = 0;
    var t0 = performance.now();
    for(var i = 0; i < n; i++){ perSecondRaw(); clickGainRaw(); flowerBonusRaw(); }
    var ms = performance.now() - t0;
    var out = { n: n, bnGen: COST.bnGen, bnOps: COST.bnOps,
      genPerIter: Math.round(COST.bnGen / n * 100) / 100, opsPerIter: Math.round(COST.bnOps / n * 100) / 100,
      totalMs: Math.round(ms * 100) / 100 };
    COST_ON = prev;
    return out;
  }
  var costSamplePrev = null;
  function costSampleBegin(){
    costSamplePrev = COST_ON;
    COST_ON = true; COST.bnGen = 0; COST.bnOps = 0;
    return true;
  }
  function costSampleRead(){
    var out = { bnGen: COST.bnGen, bnOps: COST.bnOps };
    if(costSamplePrev !== null){ COST_ON = costSamplePrev; costSamplePrev = null; }
    return out;
  }
  function costSetMeasure(on){
    COST_ON = !!on;
    try{ localStorage.setItem(COST_MEASURE_KEY, COST_ON ? 'on' : 'off'); }catch(e){}
    return COST_ON;
  }
  function costProdSnapshot(){
    return {
      psLog: Math.round(bnLog10(perSecond()) * 1000000) / 1000000,
      cgLog: Math.round(bnLog10(clickGain()) * 1000000) / 1000000,
      fbLog: Math.round(bnLog10(flowerBonus()) * 1000000) / 1000000
    };
  }
  function costStoredRaw(){
    try{ return localStorage.getItem(SAVE_KEY); }catch(e){ return null; }
  }
  /* Offline dry run (probe-only): settle `hours` of absence
     against a deep clone of the current state with the REAL
     applyOffline, then put the live state object back. The
     probe's saveGame is disabled and COST_DRYRUN suppresses it
     a second time (and keeps the clone's report off screen), so
     neither the stored save nor the live in-memory state can
     change; the result reports the stored bytes' identity and
     the state-object restoration as its own check. */
  function costOfflineDryRun(hours){
    if(!PROBE_MODE) return { error: 'ドライランはプローブ内でのみ実行できます' };
    hours = Math.max(0.1, Math.min(720, Number(hours) || 72));
    var storedBefore = costStoredRaw();
    var origState = state, origBuffs = activeBuffs, origCrit = critCharge;
    var clone = null, result = null;
    COST_DRYRUN = true; COST_DRY_STEPS = 0;
    try{
      clone = normalizeSave(JSON.parse(JSON.stringify(origState)));
      state = clone;
      var t0 = performance.now();
      applyOffline({ savedAt: Date.now() - Math.floor(hours * 3600) * 1000 });
      var ms = performance.now() - t0;
      result = {
        hours: hours,
        steps: COST_DRY_STEPS > 0 ? COST_DRY_STEPS : 1,
        totalMs: Math.round(ms * 100) / 100,
        capHours: offlineCapSec() / 3600,
        ratePct: Math.round(offlineRate() * 100),
        cloneDewLog: clone.offlineReport ? Math.round(bnLog10(clone.offlineReport.dew) * 1000) / 1000 : null,
        cloneSoilAfter: clone.soil ? Math.floor(clone.soil.level || 0) : 0
      };
    }catch(e){
      result = { error: String((e && e.message) || e) };
    }
    state = origState; activeBuffs = origBuffs; critCharge = origCrit;
    COST_DRYRUN = false;
    closeModal('offlineModal');
    try{ refresh(); }catch(e2){}
    result.stateRestored = (state === origState);
    result.storedSaveUnchanged = (costStoredRaw() === storedBefore);
    return result;
  }
  window.addEventListener('storage', function(ev){
    if(ev && ev.key === COST_MEASURE_KEY) COST_ON = (ev.newValue === 'on');
  });
  window.__MUSE_COST__ = {
    version: GAME_VERSION,
    probe: PROBE_MODE,
    summary: costSummary,
    setMeasure: costSetMeasure,
    counters: function(){ return { bnGen: COST.bnGen, bnOps: COST.bnOps, on: COST_ON }; },
    resetCounters: function(){ COST.bnGen = 0; COST.bnOps = 0; },
    benchPipeline: costBenchPipeline,
    benchLayers: costBenchLayers,
    benchRender: costBenchRender,
    benchRenderBreakdown: costBenchRenderBreakdown,
    benchSave: costBenchSave,
    benchSaveFull: costBenchSaveFull,
    benchTapBurst: costBenchTapBurst,
    bnBench: costBnBench,
    sampleBegin: costSampleBegin,
    sampleRead: costSampleRead,
    prodSnapshot: costProdSnapshot,
    offlineDryRun: costOfflineDryRun
  };

