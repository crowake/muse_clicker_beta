"use strict";
  /* ================= init ================= */
  /* beta.64 (E): ask the browser to keep this origin's storage
     persistent, so the save is not swept away by best-effort
     eviction on a tight device. Fire-and-forget: the answer is
     the browser's to give, and play must not wait on it. */
  try{
    if(navigator.storage && typeof navigator.storage.persist === 'function'){
      var persistReq = navigator.storage.persist();
      if(persistReq && typeof persistReq.catch === 'function') persistReq.catch(function(){});
    }
  }catch(e){}
  publishDefsSnapshot();
  /* the α-only cheat extra wires itself at the end of its own file;
     it does not exist on the beta / production lines */
  var loadedSave = loadGame();
  if(loadedSave) state = loadedSave;
  migrateTree();
  /* settings arrive validated: the load pipeline runs every
     loaded / imported save through sanitizeSettings, and this
     call covers the fresh-forest state (and is a no-op for a
     loaded one) */
  state.settings = sanitizeSettings(state.settings);
  applyToastPos();
  buildShop();
  buildBee();
  buildLayers();
  if(loadedSave) seedNewsSeen();
  applyPlayerName();
  renderSettings();
  renderAchievements();
  renderStageList();
  /* restore stage silently based on run flowers */
  (function(){
    var idx = 0;
    for(var i = 0; i < stages.length; i++){ if(bnCmp(state.run.flowers || BN_ZERO, bnFromNumber(stages[i].at)) >= 0) idx = i; }
    lastStageIdx = idx;
    stageNameEl.textContent = stages[idx].name;
  })();
  refresh();
  /* fruit & events: initialise timers for new and returning forests.
     The garden is re-sanitized here as a final guarantee: whatever
     path the state arrived by, plants are { t, u } records and the
     stock is the per-type map before anything reads them. */
  state.fruit = sanitizeFruit(state.fruit);
  /* Offline process OFF: freeze the absence instead of settling
     it (see freezeOffline). The anchors shift before the boot
     settles below read them, and applyOffline is skipped
     entirely — the frozen state is saved in its place, which
     advances savedAt so the frozen span stays frozen forever. */
  var offlineFrozen = !!(loadedSave && state.settings && state.settings.offlineEnabled === false);
  if(offlineFrozen) freezeOffline(loadedSave);
  if(!state.fruit.nextAt) state.fruit.nextAt = Date.now() + beeTimerDurationMs(fruitCycleMs());
  /* Offline garden settle: ripening is settled first (fruits
     that ripened during the absence are held, one per株, and the
     cycles past them are consumed — but nothing is harvested,
     so no harvest passive is earned offline), then株 that
     reached the end of their life while the player was away
     return their seeds here, before anything else reads the
     garden; applyOffline folds the tally into its report. */
  settlePlantFruits(Date.now());
  bootPlantReturn = settleExpiredPlants(Date.now(), false);
  /* configured empty plots refill silently beside the boot
     settle too (the panel note is the only trace) */
  autoPlantConfigured(Date.now());
  /* the absence's time-based passive supply was paid inside
     that settle (before any株 was removed); keep the by-type
     tally for the offline report */
  bootPassiveTickGain = drainPassiveTickGain();
  bootSpPassiveTickGain = drainSpPassiveTickGain();
  runZone = zoneFor(bnLog10(state.run.dew));
  scheduleNextEvent(Date.now());
  renderFruit();
  renderBuffBar();
  /* alpha.118: the boot tail — the offline settlement and
     everything that reads its results. When a report-producing
     settlement is about to run (offlineCalcWanted), the
     crystal "calculating" overlay is shown first and the tail
     is deferred past a paint, so the overlay is genuinely seen
     before the settlement's synchronous work begins; the
     overlay is hidden in a finally, so it can never outlive
     the settlement. A plain timer fallback covers a tab whose
     requestAnimationFrame is throttled (background boot): the
     tail still runs, once, and the absence is settled exactly
     once either way — nothing is written before the tail runs,
     so a boot abandoned mid-defer simply settles the same
     absence on the next load. Every other boot (fresh forest,
     short absence, frozen process) runs the tail inline,
     exactly as before. */
  var bootTail = function(){
    if(offlineFrozen) saveGame(true);
    else applyOffline(loadedSave ? { savedAt: bootSavedAt } : loadedSave);
    /* the ceiling hold also normalises whatever the load / import /
       offline settle left above the old ceiling */
    clampRunAtCeiling();
    /* plants that reached the end of their life during the absence
       were settled silently above (the offline report carries the
       tally when one is owed) — say it out loud too, so an emptied
       畝 is never a silent surprise on load */
    if(bootPlantReturn && bootPlantReturn.plants > 0){
      toast('留守の間に株が実りを終えてた <b>' + bootPlantReturn.plants + ' 株</b>（種 +' + bootPlantReturn.seeds + ' 戻ってきたわ）', 'ntBootReturn');
    }
    if(loadedSave) say('おかえりなさい。森は' + playerName() + 'の帰りを待ってたわ。');
    /* beta.64 (C/D): a boot that recovered the forest from the
       previous generation — or had to evacuate an unreadable save
       and start fresh — says so out loud. A silent recovery would
       be its own kind of surprise, and a silent fresh start after
       a loss is exactly the failure this flight exists to end. */
    if(saveRecoveredFromPrev){
      toast('<b>前の保存から復旧したわ</b> 最新の保存が読み込めなかったみたいだから、ひとつ前の保存で森を戻したの。');
      say('最新の保存が読み込めなかったみたい。ひとつ前の保存から森を戻したわ。');
    }else if(saveRawEvacuated){
      toast('<b>前の保存が読み込めなかったわ</b> 読み込めなかったデータは控えてあるの。新しい森から始めるわ。');
      say('前の保存データが読み込めなかったわ……。読み込めなかったデータは控えてあるから、新しい森から始めましょ。');
      setSaveMsg('前の保存データが読み込めなかったから、新しい森から始めたわ。読み込めなかったデータは端末に控えてあるの。');
    }
    /* beta.64 (B): the size warning is measured once at boot too,
       so a bloated save is flagged before the first autosave. The
       storage estimate half lands asynchronously and re-renders
       the warning + the settings diagnostics line when it does. */
    checkSaveSize();
    refreshStorageEstimate();
    /* alpha.196/217: a forest that already reached e180 in an
       older build meets its queen here. The birth rides
       checkAchievements (13-achievements.js), and this closing
       boot-tail evaluation is the structural fallback: every
       loaded, imported-then-reloaded, or migrated record is
       evaluated exactly once per boot, after the settlement
       above — so no path can leave a reached forest queenless. */
    checkAchievements();
    /* beta.69: re-open a forced-ascension presentation that was
       left open when the page went away. The ascension itself
       settled before that save was written, so this only
       re-stages the dark, silent moment — it never settles twice
       (see resumeCapStoryOnBoot in 17-ceiling.js). */
    resumeCapStoryOnBoot();
    /* initialisation (incl. the offline simulation above) is done:
       sounds from here on are live play, so the boot mute lifts.
       Pre-gesture sounds are still dropped by the unlock gate in
       tone() until the player's first tap. */
    sfxBootMute = false;
  };
  /* alpha.217: the loaded save's savedAt, captured BY VALUE at
     the moment the tail is scheduled. loadedSave IS state, and
     once the main loop starts ticking it can write a save before
     a deferred tail runs — the queen's birth (alpha.196) does
     exactly that, stamping savedAt to now. A tail that read the
     field late would then settle an elapsed of 0 and the whole
     absence would silently vanish. (The 3.14.0 T3 gate caught
     this in the production single-file form, where the loop
     ticks before the rAF / timer deferral fires; the repo form
     merely won the same race by timing.) Settling from the
     captured value removes the race in both forms.
     applyOffline reads nothing else from its argument — cf.
     settleResumeGap, which already passes a bare { savedAt }. */
  var bootSavedAt = loadedSave ? loadedSave.savedAt : 0;
  if(!offlineFrozen && offlineCalcWanted(loadedSave)){
    showOfflineCalc();
    var calcTailRan = false;
    var runCalcTail = function(){
      if(calcTailRan) return;
      calcTailRan = true;
      try{ bootTail(); } finally { hideOfflineCalc(); }
    };
    if(typeof requestAnimationFrame === 'function') requestAnimationFrame(function(){ setTimeout(runCalcTail, 30); });
    setTimeout(runCalcTail, 600);
  }else{
    bootTail();
  }

