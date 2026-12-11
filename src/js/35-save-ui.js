"use strict";
  /* ================= save UI ================= */
  $('exportBtn').addEventListener('click', function(){
    $('saveBox').value = exportText();
    setSaveMsg('書き出したわ。このテキストを控えておいてね。');
  });
  $('copyBtn').addEventListener('click', function(){
    if(!$('saveBox').value) $('saveBox').value = exportText();
    $('saveBox').select();
    var done = function(){ setSaveMsg('コピーしたわ。'); };
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText($('saveBox').value).then(done, function(){ document.execCommand('copy'); done(); });
    }else{ document.execCommand('copy'); done(); }
  });
  $('downloadBtn').addEventListener('click', function(){
    var txt = exportText();
    $('saveBox').value = txt;
    var now = new Date();
    var pad = function(n){ return String(n).padStart(2, '0'); };
    /* alpha.88: the file name carries the line and the version
       (it used to say "beta-save" on every line, which made a
       production export indistinguishable from a beta one).
       Import never looks at the name — it parses the content —
       so exports under the old name keep importing. */
    var fname = 'muse-clicker-' + LINE_ID + '-save-' + GAME_VERSION + '-' + now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + '-' + pad(now.getHours()) + pad(now.getMinutes()) + pad(now.getSeconds()) + '.txt';
    var blob = new Blob([txt], { type:'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function(){ URL.revokeObjectURL(url); }, 4000);
    setSaveMsg('ファイルで保存したわ（' + fname + '）。');
  });
  function restoreFromText(txt){
    try{
      state = importText(txt);
      clampRunAtCeiling();
      /* an imported garden with no plantings is the player's
         deliberate choice: record the clear so the fruit backup
         reconcile never grafts the previous garden back onto it */
      if(state.fruit && (!state.fruit.plants || !state.fruit.plants.length) && !state.fruit.clearedAt) state.fruit.clearedAt = Date.now();
      /* the same for the bird jobs: an imported flock with no
         working bird is the player's deliberate choice, so stamp
         the job-change marker — the bird backup reconcile must
         not graft the previous flock's jobs back onto it */
      if(state.bphase && !bphaseHasActiveJobs(state.bphase)) state.bphase.jobsTouchedAt = Date.now();
      /* a deliberate restore makes this page the authority again:
         re-baseline the save guard on the save being replaced, so
         the guard never blocks the player's own overwrite */
      var prevSave = peekStoredSave();
      saveRev = prevSave ? Math.max(0, prevSave.rev) : 0;
      saveStamp = prevSave ? prevSave.savedAt : 0;
      saveStale = false;
      migrateTree();
      /* state.settings needs no fix-up here: importText ran it
         through sanitizeSettings in the load pipeline */
      tendrils = []; sinceFlower = 0; lastStageIdx = 0;
      resetVineVisuals(); /* beta.74: canvas + sprite wipe (was svg.innerHTML) */
      frame.classList.remove('grown');
      /* beta.64 (A): the restore's own save result decides the
         message. The old flow overwrote saveGame's failure
         wording with the success line unconditionally, so a
         restore onto a full storage reported 「復元できたわ」
         while nothing had actually been saved — the exact
         chain behind the reported save loss. While the save is
         failing, the failure wording (already in the save area
         and the standing banner) is never painted over. */
      var savedOk = saveGame(true);
      applyPlayerName();
      renderSettings();
      renderAchievements();
      renderStageList();
      checkStage();
      refresh();
      /* alpha.217: an import is a load that skips init, so it
         owes the same closing evaluation init runs — the reach
         achievements re-grant from the imported record here,
         and the queen's birth (which rides that evaluation)
         fires for an imported forest already past e180,
         instead of waiting for the next periodic sweep. */
      checkAchievements();
      if(savedOk){
        if(saveSizeOver) setSaveMsg('復元できたわ。おかえりなさい、' + playerName() + '。ただ、保存データが大きくなっているから、書き出しで控えを取っておいてね。');
        else setSaveMsg('復元できたわ。おかえりなさい、' + playerName() + '。');
        say('おかえりなさい。森は' + playerName() + 'の帰りを待ってたわ。');
      }else{
        say('復元はできたけど、保存できていないわ。画面上の警告を見てね。');
      }
    }catch(e){
      setSaveMsg('読み込めなかったわ……テキストが壊れていないか確かめてね。');
    }
  }
  $('importBtn').addEventListener('click', function(){
    var txt = $('saveBox').value;
    if(!txt.trim()){ setSaveMsg('復元するテキストが入ってないわ。'); return; }
    restoreFromText(txt);
  });
  $('importFileBtn').addEventListener('click', function(){ $('saveFileInput').click(); });
  $('saveFileInput').addEventListener('change', function(){
    var f = this.files && this.files[0];
    this.value = '';
    if(!f) return;
    var reader = new FileReader();
    reader.onload = function(){
      var txt = String(reader.result || '');
      if(!txt.trim()){ setSaveMsg('ファイルが空だったわ。'); return; }
      $('saveBox').value = txt;
      restoreFromText(txt);
    };
    reader.onerror = function(){ setSaveMsg('ファイルを読み込めなかったわ……'); };
    reader.readAsText(f);
  });
  $('manualSaveBtn').addEventListener('click', function(){ saveGame(false); });
  $('hardResetBtn').addEventListener('click', function(){ openModal('resetModal'); });
  $('resetCancel').addEventListener('click', function(){ closeModal('resetModal'); });
  $('resetConfirm').addEventListener('click', function(){
    closeModal('resetModal');
    var keepSettings = state.settings;
    state = defaultState();
    state.settings = keepSettings;
    saveRev = 0; saveStamp = 0; saveStale = false;
    saveFailing = false; saveFailKind = '';
    /* beta.64: the previous generation and the evacuated raw
       text go with the main save — a hard reset must never let
       the load fallback resurrect the forest it just erased */
    try{ localStorage.removeItem(SAVE_KEY); localStorage.removeItem(BEE_SAVE_KEY); localStorage.removeItem(FRUIT_SAVE_KEY); localStorage.removeItem(BIRD_SAVE_KEY); localStorage.removeItem(PREV_SAVE_KEY); localStorage.removeItem(RAW_SAVE_KEY); }catch(e){}
    tendrils = []; sinceFlower = 0; lastStageIdx = 0;
    resetVineVisuals(); /* beta.74: canvas + sprite wipe (was svg.innerHTML) */
    frame.classList.remove('grown');
    stageNameEl.textContent = stages[0].name;
    say('森を最初から育て直すのね。いいわ、何度でも一緒に植えよう。');
    renderAchievements();
    renderStageList();
    renderSettings();
    refresh();
    saveGame(true);
  });

