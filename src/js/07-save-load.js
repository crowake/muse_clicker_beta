"use strict";
  var state = defaultState();

  /* ---- save integrity guard ------------------------------------
     Every save carries a revision number (state.rev, +1 per write)
     and its write time (state.savedAt). This page remembers the
     revision it loaded and last wrote; before writing, saveGame
     peeks at the stored save, and if the stored one is NEWER than
     anything this page has seen — a second screen (an old build
     left open across an update, a duplicate tab, a preview beside
     the real page) saved after this page loaded — then THIS page
     is the stale one: it stops saving altogether and says so,
     instead of silently rolling the newer forest back with its
     own whole-state autosave (the reported bug: freshly planted
     株 vanished on reload while the seed stock looked untouched
     in the stale screen). The savedAt half of the check also
     catches writers too old to carry a revision number. A
     deliberate restore (import / hard reset) re-baselines the
     guard, so it never blocks the player from intentionally
     replacing the save. */
  var saveRev = 0;      /* revision this page loaded / last wrote */
  var saveStamp = 0;    /* savedAt of that same write */
  var saveStale = false;

  /* ---- save health (beta.64: A〜E) ------------------------------
     A: a save failure is a STANDING state, not a one-shot toast.
     While saveFailing holds, the #saveWarn banner stays on screen
     and the settings save line keeps the failure wording; it only
     clears when a save actually succeeds. (The old one-toast
     latch let a quota failure run silently for a whole session:
     the player saw a message, but never grasped that NOTHING was
     being saved — ツグミ's report, 2026-12-01.)
     B: SAVE_SIZE_WARN_BYTES is the size warning line, measured on
     the ORIGIN TOTAL (every key this origin holds in
     localStorage), not the main key alone. A healthy save tops
     out around 0.1 MB (measured 2026-12-01: fixed floor ≈27 KB +
     at most 500 dig items ≈54 KB), so 1 MiB is ten times that
     ceiling — a real save can never trip it by accident, while a
     legacy save bloated with pre-cap dig items trips it early.
     C: the previous generation lives under PREV_SAVE_KEY (see
     01-prelude.js); D: an unreadable main save's raw text is
     evacuated to RAW_SAVE_KEY before anything overwrites it. */
  var SAVE_SIZE_WARN_BYTES = 1024 * 1024;
  var saveFailing = false;   /* A: a save failure is in effect */
  var saveFailKind = '';     /* A: 'quota' | 'verify' | 'error' */
  /* beta.73 (perf audit rank 3): while a failure stands, the
     periodic autosave waits until this time (last failure +
     60s) before trying again — a multi-MB save otherwise pays
     a full stringify + verify parse every 10 seconds for a
     write that cannot land (measured ~200ms per attempt on a
     5.8MB save). The standing banner keeps the warning visible
     between attempts, unchanged. Manual saves are never gated
     by this; a success anywhere clears it. */
  var saveBackoffUntil = 0;
  var saveFailErrorName = '';/* A: the exception's name (diagnostics) */
  var saveSizeOver = false;  /* B: origin total over the line */
  var saveSizeTold = false;  /* B: size toast latch (per crossing) */
  var saveEstimate = null;   /* B: last storage.estimate() reading */
  var saveQuotaPressure = false; /* B: estimate usage ≥ 90% of quota */
  var saveRecoveredFromPrev = false; /* C: boot used the prev gen */
  var saveRawEvacuated = false;      /* D: boot evacuated a raw save */
  function peekStoredSave(){
    try{
      var raw = localStorage.getItem(SAVE_KEY);
      if(!raw) return null;
      var d = JSON.parse(raw);
      if(!d || typeof d !== 'object') return null;
      return { rev: (typeof d.rev === 'number' && isFinite(d.rev)) ? d.rev : -1, savedAt: (typeof d.savedAt === 'number' && isFinite(d.savedAt)) ? d.savedAt : 0 };
    }catch(e){ return null; }
  }
  /* alpha.104 (multitab probe, 2026-12-03): the stale test,
     shared by both peeks in saveGame and the storage listener
     in 40-main-loop.js. The third clause is the concurrent-
     write signature: two screens that shared a baseline mint
     the SAME next revision, and savedAt is stamped when
     serialization starts, so the write that lands last can
     carry the EARLIER stamp — the two older clauses then
     order the pair wrongly (the screen whose state survived
     is flagged stale while the overwritten screen stays free
     to overwrite back; the probe measured exactly that in
     2-3 of 8 forced-simultaneous rounds). A stored save whose
     revision equals this screen's but whose stamp is not this
     screen's own is a foreign write of the same revision:
     what storage holds is not this screen's state, so this
     screen is the stale one. The screen whose write IS stored
     matches its baseline exactly and never trips the clause,
     and a deliberate restore re-baselines the restoring
     screen before it writes, so it is unaffected. */
  function saveGuardTripped(r, at){
    return r > saveRev || at > saveStamp || (r === saveRev && at !== saveStamp);
  }
  function noteSaveStale(){
    setSaveMsg('別の画面で新しい保存が進んでいたから、この画面からの保存は止めたわ。最新の森で遊ぶなら、この画面を再読み込みしてね。');
    toast('<b>保存を止めたわ</b> 別の画面の方が新しい森みたい。この画面は古い状態だから、再読み込みして最新で遊んでね。');
    say('{PlayerName}、別の画面で森が新しく育ってるみたい。この画面は古い状態だから、保存は止めておいたわ。再読み込みすると最新の森に戻れるわ。');
  }
  /* A: the failure wording, shared by the banner and the settings
     save line. It says the quiet part out loud — nothing is being
     saved, and closing the page loses the run — because the old
     wording ("保存に失敗しちゃった") was seen repeatedly by a
     player who never understood it meant exactly that. When the
     cause is identifiable it is named, with the remedy attached. */
  function saveFailText(){
    var t = '保存できていません。このまま閉じると、今の進行は消えます。';
    if(saveFailKind === 'quota') t += '保存容量がいっぱいで、書き込めていないみたい。';
    else if(saveFailKind === 'verify') t += '書き込んだ内容を確かめられなかったみたい。';
    /* a non-quota failure with a small save is not a capacity
       problem at all — the likelier story is that storage itself
       is blocked (an in-app browser, a private/incognito
       context, a browser setting), which is exactly what a
       player with a 35 KB save reported while saves kept
       failing (2026-12-01). Say that instead of blaming size. */
    else t += '保存がブロックされている可能性があるわ（アプリ内ブラウザやシークレットモードでは、保存できないことがあるの）。いつものブラウザで開き直すと直るかもしれないわ。';
    var n = digItemCount();
    if(n > 500) t += '装備が ' + n + ' 件たまっているのが主な原因みたい。土壌の一括分解で整理すると保存できるようになるかも。';
    t += '設定の「書き出す」で控えを取っておいてね。';
    return t;
  }
  /* B: the size warning wording — same cause-and-remedy shape,
     shown while the origin total is over the warning line even
     if saves still succeed (a 10 MB-quota browser keeps saving
     a save that a 5 MB-quota browser would already refuse). */
  function saveSizeText(){
    /* quota pressure (the browser's own estimate for the whole
       origin — shared with every other page on it) is a
       different story from this game's own bloat, and the
       wording keeps them apart: the remedy differs. */
    if(saveQuotaPressure){
      return '端末の保存領域が残り少なくなっています（このゲーム以外の保存分も含んだ全体の数字よ）。このままでは保存できなくなる恐れがあるわ。書き出しで控えを取っておいてね。';
    }
    var t = '保存データが大きくなっています。このまま増えると、保存できなくなる恐れがあるわ。書き出しで控えを取っておいてね。';
    var n = digItemCount();
    if(n > 500) t += '装備が ' + n + ' 件たまっているのが主な原因みたい。土壌の一括分解で整理すると小さくなるわ。';
    return t;
  }
  function digItemCount(){
    return (state && state.dig && Array.isArray(state.dig.items)) ? state.dig.items.length : 0;
  }
  function storageTotalBytes(){
    var total = 0;
    try{
      for(var i = 0; i < localStorage.length; i++){
        var k = localStorage.key(i);
        if(!k) continue;
        var v = localStorage.getItem(k);
        total += k.length + (v ? v.length : 0);
      }
    }catch(e){}
    return total;
  }
  /* The standing warning banner: two independent rows (failure /
     size) inside one bar with NO dismiss control — a row clears
     only when its condition clears. */
  function renderSaveWarn(){
    var bar = $('saveWarn');
    if(!bar) return;
    var failEl = $('saveWarnFail'), sizeEl = $('saveWarnSize');
    if(failEl){
      if(saveFailing){ failEl.textContent = named(saveFailText()); failEl.style.display = ''; }
      else failEl.style.display = 'none';
    }
    if(sizeEl){
      if(saveSizeOver || saveQuotaPressure){ sizeEl.textContent = named(saveSizeText()); sizeEl.style.display = ''; }
      else sizeEl.style.display = 'none';
    }
    bar.style.display = (saveFailing || saveSizeOver || saveQuotaPressure) ? '' : 'none';
  }
  function fmtBytes(n){
    if(typeof n !== 'number' || !isFinite(n) || n < 0) return '—';
    if(n < 1024) return String(Math.round(n)) + ' B';
    if(n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(2) + ' MB';
  }
  /* The diagnostics line in the settings save card. Its job is
     to make the NEXT failure report decidable: the browser's own
     estimate (origin-wide usage vs quota — shared with every
     page on the origin, so it separates "this origin is full"
     from "this game is bloated"), this game's own key total,
     and the last save exception's name (quota-class or not).
     A failure with a small own total, a roomy estimate and a
     non-quota error name points at the browsing context
     (in-app browser / private mode), not at capacity. */
  function renderSaveDiag(){
    var el = $('saveDiag');
    if(!el) return;
    var parts = [];
    if(saveEstimate) parts.push('保存領域：約 ' + fmtBytes(saveEstimate.usage) + ' / 上限 約 ' + fmtBytes(saveEstimate.quota) + (saveEstimate.quota > 0 ? '（' + (Math.round(saveEstimate.usage / saveEstimate.quota * 1000) / 10) + '%）' : ''));
    else parts.push('保存領域の情報はこの環境では取得できないわ');
    parts.push('このゲームの保存データ：約 ' + fmtBytes(storageTotalBytes()));
    if(saveFailErrorName) parts.push('前回の保存エラー：' + saveFailErrorName);
    el.textContent = parts.join(' ／ ');
  }
  /* B, the estimate half: navigator.storage.estimate() reports
     the ORIGIN's usage and quota (localStorage + IndexedDB +
     caches, shared with every page on the origin — on a shared
     Pages origin that includes sibling games/tools). Refreshed
     fire-and-forget at boot and after saves; when usage reaches
     90% of quota the size warning stands on this ground too,
     aligned with the key-sum line in checkSaveSize. */
  function refreshStorageEstimate(){
    var done = function(){ renderSaveWarn(); renderSaveDiag(); };
    try{
      if(!navigator.storage || typeof navigator.storage.estimate !== 'function'){ done(); return; }
      var p = navigator.storage.estimate();
      if(p && typeof p.then === 'function'){
        p.then(function(est){
          if(est && typeof est.usage === 'number' && typeof est.quota === 'number'){
            saveEstimate = { usage: est.usage, quota: est.quota };
            saveQuotaPressure = est.quota > 0 && est.usage >= est.quota * 0.9;
          }
          done();
        }, done);
      }else done();
    }catch(e){ done(); }
  }
  /* B: re-measure the origin total and refresh the size warning.
     Called after every successful save (the total just changed)
     and once at boot. The toast fires once per upward crossing;
     the banner and the save line stay for as long as it is over.
     While a failure is standing, the failure wording owns the
     save line, so the size check does not overwrite it. */
  function checkSaveSize(){
    var over = storageTotalBytes() > SAVE_SIZE_WARN_BYTES;
    if(over && !saveSizeTold){
      saveSizeTold = true;
      toast('<b>保存データが大きくなってるわ</b> このまま増えると保存できなくなる恐れがあるの。書き出しで控えを取っておいてね。');
    }
    if(!over) saveSizeTold = false;
    saveSizeOver = over;
    if(over && !saveFailing) setSaveMsg(saveSizeText());
    renderSaveWarn();
    renderSaveDiag();
  }
  function noteSaveFailed(kind, err){
    var wasFailing = saveFailing;
    saveFailing = true;
    saveFailKind = kind || 'error';
    saveBackoffUntil = Date.now() + 60000; /* beta.73: see above */
    /* the exception's identity is kept for the diagnostics line
       (and the console), so a failure report can be classified
       after the fact instead of guessed at */
    if(err) saveFailErrorName = String(err.name || 'Error') + (err.code !== undefined && err.code !== null ? ' (code ' + err.code + ')' : '');
    try{ console.warn('[save] saveGame failed:', saveFailKind, saveFailErrorName); }catch(e){}
    setSaveMsg(saveFailText());
    renderSaveWarn();
    renderSaveDiag();
    /* the toast marks the TRANSITION into the failing state (and
       repeats on manual attempts, which route through here with a
       fresh call) — the standing banner is what carries the
       warning between attempts, not a toast every 10 seconds */
    if(!wasFailing) toast('<b>保存できていません</b> このまま閉じると進行が消えます。画面上の警告を見てね。');
  }
  function saveFailKindOf(e){
    if(e && e.message === 'verify') return 'verify';
    var s = String((e && e.name) || '') + ' ' + String((e && e.message) || '');
    if((e && (e.name === 'QuotaExceededError' || e.code === 22)) || /quota/i.test(s)) return 'quota';
    return 'error';
  }
  /* Returns true when the main save was written and verified.
     Callers that report to the player (restoreFromText above
     all) must branch on this: a failed save must never be
     painted over with a success message. */
  function saveGame(silent){
    /* Cost-measurement probe instances and offline dry runs never
       write: the probe is a throwaway copy of the forest, and the
       dry run settles a clone (see the cost API). */
    if(PROBE_MODE || COST_DRYRUN) return false;
    if(saveStale){
      if(!silent) setSaveMsg('この画面は古い状態だから、保存は止めたままよ。最新の森で遊ぶなら再読み込みしてね。');
      return false;
    }
    var stored = peekStoredSave();
    if(stored && saveGuardTripped(stored.rev, stored.savedAt)){
      saveStale = true;
      noteSaveStale();
      return false;
    }
    /* C: the stored main save as it stands BEFORE this write is
       the previous generation — held onto so it can be copied
       aside once the new write verifies (the main save is always
       written FIRST: a failed new write leaves the old forest
       exactly where it was). */
    var prevRaw = null;
    try{ prevRaw = localStorage.getItem(SAVE_KEY); }catch(e0){}
    try{
      var preStampRev = state.rev, preStampAt = state.savedAt;
      state.rev = saveRev + 1;
      state.savedAt = Date.now();
      if(state.bee) syncBeeAlloc();
      var json = JSON.stringify(state);
      /* alpha.104 (multitab probe, 2026-12-03): the peek at the
         top of this function is separated from the write below
         by this stringify — up to ~200ms on a multi-MB save —
         and the probe showed two screens sharing a baseline
         both landing a write inside that window (16/16 forced-
         simultaneous rounds): the later write silently replaced
         the earlier screen's state, and when a third write
         interleaved, the screen whose state survived could be
         the one flagged stale, leaving the stale screen free
         to overwrite again. Peek once more, immediately before
         the write, with the same comparison: a screen that was
         overtaken while it serialized stops here instead of
         landing. A check-then-write race cannot be closed
         entirely in localStorage, but the unguarded span
         shrinks from the stringify to this peek's own read.
         The stamp above is rolled back on this path, so the
         live state stays byte-identical to the last save this
         screen actually wrote (an export taken from a stale
         screen must not carry a revision it never landed). */
      var stored2 = peekStoredSave();
      if(stored2 && saveGuardTripped(stored2.rev, stored2.savedAt)){
        state.rev = preStampRev;
        state.savedAt = preStampAt;
        saveStale = true;
        noteSaveStale();
        return false;
      }
      localStorage.setItem(SAVE_KEY, json);
      /* read-back verification: what is stored must be the save
         just written — a silent short write must never pass for
         a successful save */
      var back = peekStoredSave();
      if(!back || back.rev !== state.rev || back.savedAt !== state.savedAt) throw new Error('verify');
      saveRev = state.rev;
      saveStamp = state.savedAt;
      var wasFailing = saveFailing;
      saveFailing = false;
      saveFailKind = '';
      saveBackoffUntil = 0; /* beta.73: success ends the backoff */
      /* the bee garden's dedicated backup copy, kept in step with
         every save so loadGame can reconcile a lost garden */
      try{
        localStorage.setItem(BEE_SAVE_KEY, JSON.stringify({ bee: state.bee, beeCfg: state.beeCfg, beesBlessing: !!(state.once && state.once.bees), savedAt: state.savedAt }));
      }catch(e2){}
      /* the fruit garden's dedicated backup copy, same pattern:
         the garden itself, the lifetime harvest passives and the
         per-plot auto-replant config, reconciled in loadGame. One guard on
         top: a save whose plantings are empty must not wipe the
         backup's plantings when nothing in this page ever
         emptied the field — that is exactly how the reported
         update-reload loss became permanent (the reloaded page
         autosaved its plant-less state over both copies within
         seconds). In that case the backup keeps the plantings
         it already holds (stock / passives / pick still update
         from the live state), so the next load can graft them
         back. A legitimate clear records fruit.clearedAt (see
         sanitizeFruit), which lets the empty garden overwrite
         the backup as usual. */
      try{
        var fruitToSave = state.fruit;
        if(state.fruit && (!state.fruit.plants || !state.fruit.plants.length)){
          var prevFruitRaw = localStorage.getItem(FRUIT_SAVE_KEY);
          if(prevFruitRaw){
            var prevBp = JSON.parse(prevFruitRaw);
            var prevBf = prevBp && prevBp.fruit ? sanitizeFruit(prevBp.fruit) : null;
            var prevAt = prevBp && typeof prevBp.savedAt === 'number' && isFinite(prevBp.savedAt) ? prevBp.savedAt : 0;
            var clearOk = !!(state.fruit.clearedAt && state.fruit.clearedAt >= prevAt - 1000);
            if(prevBf && prevBf.plants && prevBf.plants.length && !clearOk){
              fruitToSave = {};
              for(var fk in state.fruit) fruitToSave[fk] = state.fruit[fk];
              fruitToSave.plants = prevBf.plants;
            }
          }
        }
        localStorage.setItem(FRUIT_SAVE_KEY, JSON.stringify({ fruit: fruitToSave, passive: state.passive, replantCfg: state.replantCfg, ascensions: state.stats ? (Number(state.stats.ascensions) || 0) : 0, savedAt: state.savedAt }));
      }catch(e4){}
      /* the bird phase's dedicated backup copy, same pattern:
         the jobs live only in the main save, and the reported
         update-reload loss dropped exactly them — the craft's
         consumed materials stayed consumed in the main save
         while the job itself was gone, a one-way loss. A page
         that somehow came up jobless must not make that loss
         permanent by overwriting this copy too, so while this
         page's flock stands jobless and nothing in it ever
         deliberately changed the jobs (the setters stamp
         bphase.jobsTouchedAt), a stored backup that still
         holds working birds keeps its jobs in the backup. Only
         the jobs are protected; every other bird-phase field
         still writes from the live state. loadGame reconciles
         from this copy — see reconcileBPhaseBackup. */
      try{
        var bpToSave = state.bphase;
        if(state.bphase && !bphaseHasActiveJobs(state.bphase)){
          var prevBirdRaw = localStorage.getItem(BIRD_SAVE_KEY);
          if(prevBirdRaw){
            var prevBpJ = JSON.parse(prevBirdRaw);
            var prevBPhase = prevBpJ && prevBpJ.bphase ? sanitizeBPhase(prevBpJ.bphase) : null;
            var prevBirdAt = prevBpJ && typeof prevBpJ.savedAt === 'number' && isFinite(prevBpJ.savedAt) ? prevBpJ.savedAt : 0;
            var jobsTouched = Number(state.bphase.jobsTouchedAt) || 0;
            var jobClearOk = jobsTouched > 0 && jobsTouched >= prevBirdAt - 1000;
            if(prevBPhase && bphaseHasActiveJobs(prevBPhase) && !jobClearOk){
              bpToSave = {};
              for(var bk in state.bphase) bpToSave[bk] = state.bphase[bk];
              bpToSave.jobs = prevBPhase.jobs;
            }
          }
        }
        localStorage.setItem(BIRD_SAVE_KEY, JSON.stringify({ bphase: bpToSave, savedAt: state.savedAt }));
      }catch(e5){}
      /* C: the previous generation, copied aside only now that
         the new main save is verified. Its own try/catch, exactly
         like the garden backups above: a failure here must never
         turn a good main save into a reported failure. The size
         guard is the other half of the design — while either
         generation is over the warning line, NO previous
         generation is kept (any stale one is dropped): doubling
         a multi-MB save would itself exhaust the quota and kill
         the very saves this copy exists to protect. */
      try{
        if(prevRaw && prevRaw.length <= SAVE_SIZE_WARN_BYTES && json.length <= SAVE_SIZE_WARN_BYTES){
          localStorage.setItem(PREV_SAVE_KEY, prevRaw);
        }else{
          localStorage.removeItem(PREV_SAVE_KEY);
        }
      }catch(e6){}
      if(!silent || wasFailing) setSaveMsg('保存したわ。' + new Date().toLocaleTimeString('ja-JP') + ' 時点の森よ。');
      renderSaveWarn();
      /* B: the write changed the origin total — re-measure it.
         While over the line this replaces the save line with
         the size warning (the more important message). */
      checkSaveSize();
      refreshStorageEstimate();
      return true;
    }catch(e){
      noteSaveFailed(saveFailKindOf(e), e);
      /* a quota failure usually means the size warning applies
         too — refresh it so both banner rows tell the truth */
      checkSaveSize();
      refreshStorageEstimate();
      return false;
    }
  }
  /* Old saves hold plain doubles for the economy fields; convert them
     to BigNumber at equal value (achievements, stats, tree purchases
     and settings carry over untouched). */
  function normalizeSave(d){
    d.dew = toBN(d.dew);
    if(d.run) d.run.dew = toBN(d.run.dew);
    if(d.stats) d.stats.totalDew = toBN(d.stats.totalDew);
    /* alpha.83 (numeric-core Phase 2, clicks/flowers flight):
       the five counter stocks ride the same one-way BN
       conversion (counterStockBN, 06-state.js) — old double
       saves and new { m, e } saves both land on the same BN
       value. */
    d.clicks = counterStockBN(d.clicks);
    d.flowers = counterStockBN(d.flowers);
    if(d.run) d.run.flowers = counterStockBN(d.run.flowers);
    if(d.stats){
      d.stats.totalClicks = counterStockBN(d.stats.totalClicks);
      /* alpha.107: stats.manualClicks rides the same one-way BN
         conversion. Saves written before alpha.107 have no such
         field and land on BN zero — the counter starts at 0 with
         no retroactive credit (the digMaxTier / realPlaySeconds
         convention), and a corrupt value lands on zero too. */
      d.stats.manualClicks = counterStockBN(d.stats.manualClicks);
      d.stats.totalFlowers = counterStockBN(d.stats.totalFlowers);
      /* alpha.84 (numeric-core Phase 3): the max-run record
         converts the same one-way way (maxRunStockBN,
         06-state.js) — an old numeric maxRunLog becomes the
         reached value's BN via bnFromLog10, a new { m, e }
         maxRunDew is normalised, and the legacy key is then
         dropped so it is never written back out. This runs at
         the end of normalizeLoadedData, before init's
         checkAchievements re-grants the reach / plot
         achievements from the record. */
      d.stats.maxRunDew = maxRunStockBN(d.stats);
      delete d.stats.maxRunLog;
    }
    return d;
  }
  /* The single normalization pipeline for a loaded save, shared
     by loadGame (this device's own save) and importText (a save
     brought in from outside). reconcileBackups says whether the
     dedicated per-garden backups may be reconciled into the
     result. It is true ONLY for loadGame: those backups belong to
     the save on this device that is about to be replaced, so
     grafting them back onto it restores what that save itself
     lost. A save imported from text is foreign — grafting this
     device's backups onto it would resurrect state the imported
     save never had (restoreFromText stamps clearedAt /
     jobsTouchedAt on the same premise), so importText passes
     false and the reconciles are skipped entirely. */
  function normalizeLoadedData(data, reconcileBackups){
    var d = defaultState();
    for(var k in d){ if(data[k] !== undefined) d[k] = data[k]; }
    /* deep-merge nested objects so older saves don't lose new fields */
    ['lv','once','ms','tree','evtree','ceiltree','primal','ach','news','newsSeen','run','stats','settings'].forEach(function(key){
      var merged = defaultState()[key];
      var src = data[key] || {};
      for(var kk in src) merged[kk] = src[kk];
      d[key] = merged;
    });
    /* settings are validated against SETTINGS_SCHEMA here, in
       the one pipeline, so a loaded save and an imported save
       get exactly the same fix-ups (these used to be a hand-
       written block at boot that the import path never re-ran) */
    d.settings = sanitizeSettings(d.settings);
    /* alpha.102: the two real-time play clocks are plain second
       counters — anything that is not a finite positive number
       lands on 0. alpha.103 adds a ONE-TIME seeding for the real
       clock, decided after alpha.102 shipped: a save whose raw
       data has no realPlaySeconds field at all predates the
       counter, and starting it at 0 made long-running saves show
       実プレイ時間 0分 as if their history had vanished — so on
       that first load only, it is seeded from playSeconds (for a
       save that never ran under time acceleration the two clocks
       measure nearly the same span, so the seed is a fair
       approximation). The rule keys on the RAW input (data.stats),
       never on the merged d: once the field exists — even as 0,
       even smaller than playSeconds — the save is never re-seeded
       (re-seeding an alpha.102+ save could inflate the real clock
       with accelerated game time). A present-but-invalid value is
       not an absent field: it is coerced to 0 as before, with no
       seeding. offlineSeconds gets no seed — no record of past
       offline spans exists — so a migrated save's total starts at
       its playSeconds and grows honestly from there. */
    if (data.stats && data.stats.realPlaySeconds !== undefined) {
      d.stats.realPlaySeconds = (typeof d.stats.realPlaySeconds === 'number' && isFinite(d.stats.realPlaySeconds) && d.stats.realPlaySeconds > 0) ? d.stats.realPlaySeconds : 0;
    } else {
      var seedPs = d.stats.playSeconds;
      d.stats.realPlaySeconds = (typeof seedPs === 'number' && isFinite(seedPs) && seedPs > 0) ? seedPs : 0;
    }
    d.stats.offlineSeconds = (typeof d.stats.offlineSeconds === 'number' && isFinite(d.stats.offlineSeconds) && d.stats.offlineSeconds > 0) ? d.stats.offlineSeconds : 0;
    /* the fruit garden goes through its sanitizer too: it is
       where pre-typing saves are migrated (stock and plantings
       become 全増加の種， effects and remaining times kept) */
    d.fruit = sanitizeFruit(data.fruit);
    d.passive = sanitizePassive(data.passive);
    d.replantCfg = sanitizeReplantCfg(data.replantCfg, data.replant);
    /* the bee garden is merged through its sanitizer instead: the
       nested alloc / fields objects are deep-copied and every
       number coerced, so no saved field can be lost to a shallow
       merge or a stale nested shape. The job-split weights
       ride separately in d.beeCfg (sanitizeBeeCfg migrates them
       out of their legacy in-garden homes) */
    /* alpha.172: the soil depth ladder's re-cut read must run
       BEFORE migrateAchIds — while its latch is unset, the
       save's soil_t ids are pre-alpha.172 forms, and the
       generic passthrough would claim the six ids that
       coincide with new rungs (soil_t20/30/50/75/100/300)
       at the wrong rank. migrateSoilAchV3 rewrites them
       onto the new rungs by rank; migrateAchIds then sees
       only current ids. */
    migrateSoilAchV3(d);
    /* achievement IDs: convert any legacy index IDs to the stable
       string IDs (one-time, lossless — see LEGACY_ACH_MAP) */
    d.ach = migrateAchIds(d.ach);
    d.bee = sanitizeBee(data.bee);
    d.beeCfg = sanitizeBeeCfg(data.beeCfg, data.bee);
    if(reconcileBackups){
      reconcileBeeBackup(d);
      reconcileFruitBackup(d);
    }
    d.primalLv = sanitizePrimalLv(data.primalLv);
    /* alpha.108: the masked primal affinity points ride the same
       pipeline — known categories with finite positive values
       only; a pre-alpha.108 save has no field and starts every
       category at 0 (no retroactive credit). */
    if(d.stats) d.stats.primalPts = sanitizePrimalPts(d.stats.primalPts);
    d.soil = sanitizeSoil(data.soil);
    d.humus = sanitizeHumus(data.humus);
    d.bird = sanitizeBird(data.bird);
    d.bphase = sanitizeBPhase(data.bphase);
    if(reconcileBackups) reconcileBPhaseBackup(d);
    d.vine = sanitizeVine(data.vine);
    d.vine2 = sanitizeVine2(data.vine2, d.segments);
    d.dig = sanitizeDig(data.dig, d);
    migratePlotFloor(d);
    migrateCeilAbolition(d);
    migrateSoilV1(d);
    migrateHumusV1(d);
    migrateHumusV2(d);
    migrateFlockV1(d);
    migrateSoilV2(d);
    migrateSpKindsV1(d);
    migratePrimalDiscovery(d);
    migratePrimalUnification(d, data);
    sanitizeCapGranted(d);
    d.offlineReport = sanitizeOfflineReport(data.offlineReport);
    /* beta.69: a pending forced-ascension presentation survives
       the load (see resumeCapStoryOnBoot in 17-ceiling.js). It is
       NOT a defaultState field: the record exists only between
       the ceiling and the closing of its story, so the key is
       carried only while a real record is there — saves that
       never met the ceiling stay keyless. Only this device's own
       save carries it (reconcileBackups): the ascension already
       settled in the exporting session, so an imported save
       keeps the settled state and simply never re-stages the
       moment. */
    if(reconcileBackups){
      var capStoryIn = sanitizeCapStory(data.capStory);
      if(capStoryIn) d.capStory = capStoryIn;
    }
    return normalizeSave(d);
  }
  function tryParseSave(raw){
    if(!raw) return null;
    try{
      var data = JSON.parse(raw);
      if(!data || typeof data !== 'object') return null;
      return data;
    }catch(e){ return null; }
  }
  function saveRevOf(data){
    return (data && typeof data.rev === 'number' && isFinite(data.rev)) ? data.rev : -1;
  }
  function saveStampOf(data){
    return (data && typeof data.savedAt === 'number' && isFinite(data.savedAt)) ? data.savedAt : 0;
  }
  /* D: an unreadable main save's raw text is evacuated BEFORE
     the fresh forest's first autosave can overwrite the main
     key and cement the loss. Best-effort: if the evacuation
     itself does not fit, the load still proceeds. */
  function evacuateRawSave(raw){
    try{ localStorage.setItem(RAW_SAVE_KEY, raw); saveRawEvacuated = true; }catch(e){}
  }
  /* alpha.88, the one-time adoption behind the per-line keys:
     before the separation, every line read and wrote the legacy
     key set, so on a shared origin (the three GitHub Pages
     deployments) the legacy keys may hold the player's only
     save. The first boot of an alpha/beta build adopts that save
     by COPYING the whole key set to this line's keys. The rules:
     - prod never runs this (its prefix IS the legacy prefix).
     - The copy happens only while this line's main key is
       absent, and a marker key settles the question the first
       time it is answered — either "copied" or "this line
       already had a save of its own" — so later progress under
       this line's keys is never overwritten by a re-copy, and a
       hard reset of this line (which keeps the marker) cannot
       resurrect the legacy save.
     - The legacy keys are only ever read here, never written
       or removed: they remain the production line's save.
     - If the main copy cannot be verified (storage trouble),
       nothing settles and the next boot retries.
     - Probe instances (the debug page's measuring frame) never
       adopt: they must not write storage at all. */
  var LINE_ADOPT_SUFFIXES = ["save-v1", "bee-v1", "fruit-v1", "bird-v1", "save-prev-v1", "save-raw-v1", "digseen-v1"];
  function migrateLegacyLineKeys(){
    if(LINE_KEY_PREFIX === LEGACY_KEY_PREFIX) return;
    if(PROBE_MODE) return;
    try{
      var marker = LINE_KEY_PREFIX + "migrated-v1";
      if(localStorage.getItem(marker)) return;
      if(localStorage.getItem(SAVE_KEY) != null){
        try{ localStorage.setItem(marker, "1"); }catch(e){}
        return;
      }
      var legacyMain = localStorage.getItem(LEGACY_KEY_PREFIX + "save-v1");
      if(legacyMain == null) return; /* nothing to adopt yet — stay unsettled */
      try{ localStorage.setItem(SAVE_KEY, legacyMain); }catch(e){}
      if(localStorage.getItem(SAVE_KEY) !== legacyMain) return; /* unverified — retry next boot */
      for(var i = 1; i < LINE_ADOPT_SUFFIXES.length; i++){
        var suf = LINE_ADOPT_SUFFIXES[i];
        try{
          var v = localStorage.getItem(LEGACY_KEY_PREFIX + suf);
          if(v != null && localStorage.getItem(LINE_KEY_PREFIX + suf) == null){
            localStorage.setItem(LINE_KEY_PREFIX + suf, v);
          }
        }catch(e){}
      }
      try{ localStorage.setItem(marker, "1"); }catch(e){}
    }catch(e){}
  }
  function loadGame(){
    migrateLegacyLineKeys();
    var raw = null;
    try{ raw = localStorage.getItem(SAVE_KEY); }catch(e){}
    var prevRaw = null;
    try{ prevRaw = localStorage.getItem(PREV_SAVE_KEY); }catch(e){}
    var prevData = tryParseSave(prevRaw);
    try{
      var data = tryParseSave(raw);
      if(data){
        /* C, the anomaly half: by construction the previous
           generation is exactly one write behind the main save,
           so a stored prev NEWER than the main save (by revision)
           means the main key was overwritten by something that
           is not its successor — the reported chain, where a
           failed load started fresh and the fresh autosave
           cemented the loss over the real forest. The complete
           older generation wins over the newer-but-not-a-
           successor main. The baseline takes the main key's
           savedAt into account (max), because this page HAS seen
           that write and judged its content the lesser one — the
           stale guard must not then stop the recovery's saves. */
        if(prevData && saveRevOf(prevData) > saveRevOf(data)){
          var pd = normalizeLoadedData(prevData, true);
          saveRev = saveRevOf(prevData);
          saveStamp = Math.max(saveStampOf(prevData), saveStampOf(data));
          saveRecoveredFromPrev = true;
          return pd;
        }
        var d = normalizeLoadedData(data, true);
        /* the save guard's baseline: this page now owns the revision
           it just loaded, and may only overwrite saves up to it */
        saveRev = (typeof d.rev === 'number' && isFinite(d.rev)) ? d.rev : 0;
        saveStamp = (typeof d.savedAt === 'number' && isFinite(d.savedAt)) ? d.savedAt : 0;
        return d;
      }
    }catch(e){ /* the main path failed — evacuate and fall back */ }
    /* D: whatever the main key held is preserved before the
       fresh start below can overwrite it. */
    if(raw) evacuateRawSave(raw);
    /* C, the fallback half: the main save is missing or
       unreadable, but a complete previous generation survives —
       an older complete forest beats a newer empty/broken one. */
    if(prevData){
      try{
        var fd = normalizeLoadedData(prevData, true);
        saveRev = Math.max(0, saveRevOf(prevData));
        saveStamp = saveStampOf(prevData);
        saveRecoveredFromPrev = true;
        return fd;
      }catch(e){}
    }
    return null;
  }
  /* If the main save's bee garden came back pristine while the
     dedicated bee backup still holds a garden in progress, the main
     save lost the garden on its own (the reported bug): restore the
     garden — and its unlock blessing — from the backup. A garden
     that was legitimately reset (ascension / hard reset) rewrites
     or removes the backup at the same moment, so this only ever
     fires on a genuine loss. */
  function reconcileBeeBackup(d){
    try{
      var raw = localStorage.getItem(BEE_SAVE_KEY);
      if(!raw) return;
      var bp = JSON.parse(raw);
      if(!bp || !bp.bee) return;
      var bb = sanitizeBee(bp.bee);
      if(beeIsPristine(d.bee) && !beeIsPristine(bb)){
        d.bee = bb;
        /* the job split rides with the backup too (its own beeCfg,
           or the legacy allocPct inside its bee): a garden restored
           from here keeps the player's split with it */
        if(bp.beeCfg || (bp.bee && bp.bee.allocPct)) d.beeCfg = sanitizeBeeCfg(bp.beeCfg, bp.bee);
        if(bp.beesBlessing && d.once && !d.once.bees) d.once.bees = true;
      }
    }catch(e){}
  }
  function fruitIsPristine(f){
    if(!f) return true;
    if(f.plants && f.plants.length > 0) return false;
    if(f.stock && typeof f.stock === 'object'){
      for(var i = 0; i < SEED_TYPE_IDS.length; i++){ if((Number(f.stock[SEED_TYPE_IDS[i]]) || 0) > 0) return false; }
    }else if((Number(f.stock) || 0) > 0) return false;
    return true;
  }
  /* The fruit garden's mirror of reconcileBeeBackup — restored
     PER COMPONENT, not only when the whole garden came back
     pristine. The reported loss (update-time reload) emptied
     ONLY the plantings: the main save loaded with every plot
     vacant while the seed stock, passives and everything else
     were intact, so the old whole-garden-pristine condition
     never fired and nothing came back. Now: if the main save
     has no plantings while the backup still holds some, the
     backup's plantings are grafted back onto the main garden
     (the main stock / passives stay authoritative — they are
     the parts that survived). The same split applies to the
     stock. Two guards keep legitimate clears safe:
       - fruit.clearedAt: a garden emptied by an in-page act
         (ascension, thinning, natural expiry, restore) records
         the moment; a clear recorded at or after the backup's
         write means the empty field is intentional.
       - ascension count: backups written from now on carry the
         ascension total; if the main save has ascended MORE
         times than the backup knew, the garden was reset after
         the backup and its plantings stay in the forest.
     The harvest passives and the per-plot auto-replant config
     ride along as before: lifetime totals that only ever grow,
     and a persistent setting. */
  function reconcileFruitBackup(d){
    try{
      var raw = localStorage.getItem(FRUIT_SAVE_KEY);
      if(!raw) return;
      var bp = JSON.parse(raw);
      if(!bp) return;
      if(bp.fruit){
        var bf = sanitizeFruit(bp.fruit);
        var bpAt = (typeof bp.savedAt === 'number' && isFinite(bp.savedAt)) ? bp.savedAt : 0;
        var clearedLegit = !!(d.fruit && d.fruit.clearedAt && d.fruit.clearedAt >= bpAt - 1000);
        var ascAfter = (typeof bp.ascensions === 'number' && d.stats && (Number(d.stats.ascensions) || 0) > bp.ascensions);
        if(!clearedLegit && !ascAfter){
          if((!d.fruit.plants || !d.fruit.plants.length) && bf.plants && bf.plants.length){
            d.fruit.plants = bf.plants;
            if(bf.nextAt > 0 && (!d.fruit.nextAt || d.fruit.nextAt <= 0)) d.fruit.nextAt = bf.nextAt;
          }
          if(d.fruit && typeof d.fruit.stock === 'object'){
            var mainStock = 0, bpStock = 0;
            SEED_TYPE_IDS.forEach(function(id){ mainStock += Number(d.fruit.stock[id]) || 0; bpStock += Number(bf.stock[id]) || 0; });
            if(mainStock <= 0 && bpStock > 0) d.fruit.stock = bf.stock;
          }
        }
      }
      if(bp.passive){
        var bpv = sanitizePassive(bp.passive);
        var mainTotal = 0, bpTotal = 0;
        SEED_TYPE_IDS.forEach(function(id){ mainTotal += (d.passive && d.passive[id]) || 0; bpTotal += bpv[id] || 0; });
        if(mainTotal <= 0 && bpTotal > 0) d.passive = bpv;
      }
      /* the per-plot config comes back only when the main save
         holds no config at all (every plot null) while the backup
         still holds one — the backup's own legacy single pick, if
         that is all it has, migrates through the same sanitizer */
      if(!replantCfgHasEntry(d.replantCfg)){
        var bcfg = sanitizeReplantCfg(bp.replantCfg, bp.replant);
        if(replantCfgHasEntry(bcfg)) d.replantCfg = bcfg;
      }
    }catch(e){}
  }
  /* Does this bird-phase state have any bird actually working?
     The job backup protects exactly this: a flock with a breed /
     craft job assigned. */
  function bphaseHasActiveJobs(p){
    if(!p || !Array.isArray(p.jobs)) return false;
    for(var i = 0; i < p.jobs.length; i++){
      var j = p.jobs[i];
      if(j && (j.job === 'breed' || j.job === 'craft')) return true;
    }
    return false;
  }
  /* The bird jobs' mirror of reconcileFruitBackup. The reported
     loss (update-time reload): the main save came back with the
     flock jobless while the craft's consumed materials stayed
     consumed — the job state alone had been dropped somewhere on
     the way, and every later autosave then agreed with the loss.
     If the main save's flock has no working bird while the
     dedicated bird backup still holds working birds, the
     backup's jobs are grafted back; the rest of the bird phase
     (variety levels, specialized stock, passives) stays with the
     main save, which is the part that survived. One guard keeps
     a deliberate all-idle flock safe: every in-page job change
     stamps bphase.jobsTouchedAt, and a stamp at or after the
     backup's write means the jobless flock is the player's own
     doing, so nothing is grafted. A hard reset removes the
     backup together with the main save, and a deliberate restore
     stamps the marker in restoreFromText, so neither can
     resurrect jobs the player meant to leave behind. */
  function reconcileBPhaseBackup(d){
    try{
      if(!d.bphase || bphaseHasActiveJobs(d.bphase)) return;
      var raw = localStorage.getItem(BIRD_SAVE_KEY);
      if(!raw) return;
      var bp = JSON.parse(raw);
      if(!bp || !bp.bphase) return;
      var bb = sanitizeBPhase(bp.bphase);
      if(!bphaseHasActiveJobs(bb)) return;
      var bpAt = (typeof bp.savedAt === 'number' && isFinite(bp.savedAt)) ? bp.savedAt : 0;
      var touched = Number(d.bphase.jobsTouchedAt) || 0;
      if(touched > 0 && touched >= bpAt - 1000) return;
      d.bphase.jobs = bb.jobs;
      /* alpha.212: the grafted jobs' legacy lane parks were
         folded into the backup's parkPool by its sanitize
         above. Carry that credit across with the jobs, merged
         per type by MAX: the main save's own fold of the same
         parks must never be counted twice, while a pool the
         main save lost entirely still recovers in full. */
      if(bb.parkPool && typeof bb.parkPool === 'object'){
        if(!d.bphase.parkPool || typeof d.bphase.parkPool !== 'object') d.bphase.parkPool = {};
        for(var pt in bb.parkPool){
          var bv = Number(bb.parkPool[pt]) || 0;
          var cv = Number(d.bphase.parkPool[pt]) || 0;
          if(bv > cv) d.bphase.parkPool[pt] = bv;
        }
      }
    }catch(e){}
  }
  function exportText(){
    var json = JSON.stringify(state);
    return 'MUSECLICKER3.' + btoa(unescape(encodeURIComponent(json)));
  }
  function importText(txt){
    txt = (txt || '').trim();
    if(txt.indexOf('MUSECLICKER3.') === 0) txt = txt.slice('MUSECLICKER3.'.length);
    var json = decodeURIComponent(escape(atob(txt.replace(/\s+/g,''))));
    var data = JSON.parse(json);
    if(!data || (typeof data.dew !== 'number' && !(data.dew && typeof data.dew.m === 'number'))) throw new Error('bad');
    return normalizeLoadedData(data, false);
  }
  function setSaveMsg(t){ var el = $('saveMsg'); if(el) el.textContent = named(t); }
  /* β verification hook (same pattern as window.__VINE2__):
     lets the headless harness drive the save paths and read the
     beta.64 save-health state. */
  window.__SAVE__ = {
    saveGame: saveGame,
    loadGame: loadGame,
    checkSaveSize: checkSaveSize,
    refreshEstimate: refreshStorageEstimate,
    totalBytes: storageTotalBytes,
    health: function(){
      return {
        failing: saveFailing, kind: saveFailKind, errorName: saveFailErrorName,
        backoffMs: Math.max(0, saveBackoffUntil - Date.now()),
        sizeOver: saveSizeOver, warnBytes: SAVE_SIZE_WARN_BYTES,
        quotaPressure: saveQuotaPressure, estimate: saveEstimate,
        recoveredFromPrev: saveRecoveredFromPrev,
        rawEvacuated: saveRawEvacuated,
        rev: saveRev, stamp: saveStamp, stale: saveStale
      };
    }
  };

