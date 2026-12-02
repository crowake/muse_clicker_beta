"use strict";
  /* ================================================================
     AlphaCheat — α版専用の検証ツール（本編とは分離）
     ----------------------------------------------------------------
     このファイルは α ライン専用の extras（headers/alpha/files.json の
     extraJs）で、set-line.py がライン切替時に manifest へ機械的に
     付け外しする。β／本番のビルドには一切含まれない（手作業の
     除去はしない・させない）。表示名は「αチート」に寄せてあるが、
     内部識別子（BetaCheat / __betaCheatUnlocks / 専用キー等）は
     本体側の受け口と保存済みチート状態の互換のため据え置く。
     - 本編の関数は書き換えず、公開されている操作（gainDew / saveGame /
       refresh）だけを呼ぶ。
     - チート独自の状態（原初の核ストック、異変タイマー、時間加速、
       まとめ買い解放オーバーライド）は本体セーブには一切書かず、
       専用キー muse-clicker-beta-cheat-v1 にだけ保存する。
       ハードリセットでも本体セーブ側は汚れない。
     - まとめ買い解放は例外的に、本編の3つのゲート関数
       （onceBulkUnlocked / hiveBulkUnlocked / bulkUnlocked）が
       __betaCheatUnlocks を併せて読む形にした。実績フラグや転輪回数は
       立てないので、実績ボーナス（全生産 +3% / +2%）は付かず、
       バランス検証は汚れない。
     - 原初の発見も例外的に、本編の 原初の恵み の購入成功が
       __betaPrimalStart（このブロックが公開するフック）を呼んで
       異変タイマーを始める形にした。根の力の全解放チートは
       コンプ条件の検証用に、本体セーブのツリーを直接書き換える
       （森の核の付与と同じ扱い）。
     - 異変タイマーは設計どおり単一管理：発見を原点とする経過秒 T が
       全層の入力。掌握前は開いている間だけ進み（オフライン停止）、
       掌握後は実時間で進む（不在でも進行）。
     - 時間加速は「ゲーム全体の時間の流れ」への倍率として実装した
       （旧仕様では異変タイマーにしか効かず、土壌の掘削のような
       時間待ちが短縮されなかった）。倍率は __betaTimeSpeed として
       本編側へ公開し、メインループが dt の倍率化と
       betaAdvanceAnchors（絶対時刻アンカーの毎ティック引き寄せ）
       で、生産・土壌・作物・蜂鳥の仕事・イベント間隔・効果時間の
       すべてへ同じ倍率を適用する。異変タイマー自身は従来どおり
       このブロックの tick が進める（掌握後は masteredAt をずらして
       同じ倍率を効かせる）。本編へは移植しない。
     ================================================================ */
  /* Published by BetaCheat for the three bulk-purchase gates; mutated
     in place so the gates always read the current cheat state. */
  var __betaCheatUnlocks = { onceBulk: false, hiveBulk: false, upgradeBulk: false };
  /* Published by BetaCheat for the primal trigger: buying 原初の恵み
     in the main game calls this (when present) to start the anomaly
     timer — the alpha stand-in for 原初の発見. Null where the cheat
     block does not exist, and buyOnce guards on it. */
  var __betaPrimalStart = null;
  var BetaCheat = (function(){
    var KEY = "muse-clicker-beta-cheat-v1";
    var vault = { primCores: 0, discoveredAt: null, elapsedSec: 0, masteredAt: null, speed: 1, unlockOnceBulk: false, unlockHiveBulk: false, unlockUpgradeBulk: false };
    try{
      var raw = localStorage.getItem(KEY);
      if(raw){ var d = JSON.parse(raw); if(d && typeof d === "object"){
        if(typeof d.primCores === "number") vault.primCores = d.primCores;
        if(typeof d.discoveredAt === "number") vault.discoveredAt = d.discoveredAt;
        if(typeof d.elapsedSec === "number") vault.elapsedSec = d.elapsedSec;
        if(typeof d.masteredAt === "number") vault.masteredAt = d.masteredAt;
        if(typeof d.speed === "number" && d.speed >= 1) vault.speed = d.speed;
        if(typeof d.unlockOnceBulk === "boolean") vault.unlockOnceBulk = d.unlockOnceBulk;
        if(typeof d.unlockHiveBulk === "boolean") vault.unlockHiveBulk = d.unlockHiveBulk;
        if(typeof d.unlockUpgradeBulk === "boolean") vault.unlockUpgradeBulk = d.unlockUpgradeBulk;
      }}
    }catch(e){}
    var lastTickAt = Date.now();
    function syncUnlocks(){
      __betaCheatUnlocks.onceBulk = !!vault.unlockOnceBulk;
      __betaCheatUnlocks.hiveBulk = !!vault.unlockHiveBulk;
      __betaCheatUnlocks.upgradeBulk = !!vault.unlockUpgradeBulk;
      /* the time-speed is published the same way: the main loop
         reads __betaTimeSpeed every tick (see betaAdvanceAnchors) */
      __betaTimeSpeed = vault.speed;
    }
    syncUnlocks();
    function persist(){ syncUnlocks(); try{ localStorage.setItem(KEY, JSON.stringify(vault)); }catch(e){} }
    /* 原初の発見（本編の 原初の恵み 購入から呼ばれる）：まだ発見して
       いなければ、異変タイマーを原点から始める。発見済みなら何も
       しない（タイマーを勝手に巻き戻さない）。 */
    __betaPrimalStart = function(){
      if(vault.discoveredAt != null) return;
      vault.discoveredAt = Date.now(); vault.elapsedSec = 0; vault.masteredAt = null; lastTickAt = Date.now();
      persist(); render();
    };
    /* Current anomaly time T (seconds since discovery).
       Before mastery: only the accumulated open-page time counts.
       After mastery: real time since mastery is added on top. */
    function timerSec(now){
      if(vault.discoveredAt == null) return null;
      var t = vault.elapsedSec;
      if(vault.masteredAt != null) t += Math.max(0, (now - vault.masteredAt) / 1000);
      return t;
    }
    /* Detailed duration for this panel: all units, and 未発見 while
       the timer has not started. Intentionally different from
       fmtTime (02-numbers.js), which keeps only the top two units
       for in-game text — see the formatter guide there. */
    function fmtDur(sec){
      if(sec == null) return "未発見";
      var m = Math.floor(sec / 60), h = Math.floor(m / 60), d = Math.floor(h / 24);
      if(d > 0) return d + "日 " + (h % 24) + "時間 " + (m % 60) + "分";
      if(h > 0) return h + "時間 " + (m % 60) + "分 " + Math.floor(sec % 60) + "秒";
      if(m > 0) return m + "分 " + Math.floor(sec % 60) + "秒";
      return Math.floor(sec) + "秒";
    }
    /* Layer onset offsets (minutes) — design order with the compressed
       timescale Ake approved (soil jumps at ~30 min). Display only:
       which layers have begun to stir at the current T. */
    var LAYERS = [
      { name: "精霊・蔦", at: 0 }, { name: "花", at: 3 }, { name: "種", at: 8 },
      { name: "鳥", at: 15 }, { name: "果実", at: 22 }, { name: "土壌", at: 30 }
    ];
    function render(){
      var now = Date.now();
      var curLogEl = $("cheatCurLog"), maxLogEl = $("cheatMaxLog");
      if(!curLogEl) return;
      var rl = bnLog10(state.run.dew);
      curLogEl.textContent = (rl === -Infinity) ? "—" : ("e" + rl.toFixed(1));
      maxLogEl.textContent = "e" + maxRunLogOf(state.stats).toFixed(1);
      $("cheatCoreNow").textContent = String(state.cores || 0);
      $("cheatPrimNow").textContent = String(vault.primCores);
      var t = timerSec(now);
      $("cheatTimerNow").textContent = (t == null) ? "未発見" :
        ("T = " + fmtDur(t) + (vault.masteredAt != null ? "（掌握済み：不在でも進行）" : "（未掌握：開いている間だけ進行）") + (vault.speed > 1 ? "／加速 ×" + vault.speed : ""));
      $("cheatDiscoverBtn").textContent = (t == null) ? "原初を発見する" : "発見済み（押すとタイマーを原点に戻す）";
      $("cheatMasterBtn").textContent = (vault.masteredAt != null) ? "掌握を取り消す" : "掌握する（オフラインでも進行）";
      var html = "";
      if(t != null){
        var tMin = t / 60;
        html = LAYERS.map(function(L){
          var on = tMin >= L.at;
          return "<span class=\"" + (on ? "on" : "") + "\">" + L.name + "（" + L.at + "分〜）" + (on ? " 発現中" : "") + "</span>";
        }).join(" → ");
        html = "異変カスケードの発現（仮置きの開始位置）: " + html;
      }
      $("cheatLayers").innerHTML = html;
      var seg = $("cheatSpeedSeg");
      if(seg){ var bs = seg.querySelectorAll("button"); for(var i = 0; i < bs.length; i++){
        bs[i].classList.toggle("active", Number(bs[i].getAttribute("data-speed")) === vault.speed);
      }}
      var uob = $("cheatUnlockOnceBulk"), uhb = $("cheatUnlockHiveBulk");
      if(uob){
        var onceOn = !!vault.unlockOnceBulk || !!(state.ach && state.ach.asc_t5);
        uob.textContent = "恵み一括購入：" + (vault.unlockOnceBulk ? "解放中（チート）" : (onceOn ? "解放済み（実績）" : "OFF"));
        uob.classList.toggle("primary", !!vault.unlockOnceBulk);
      }
      if(uhb){
        var hiveOn = !!vault.unlockHiveBulk || !!(state.ach && state.ach.hive_t1000);
        uhb.textContent = "巣箱のまとめ買い：" + (vault.unlockHiveBulk ? "解放中（チート）" : (hiveOn ? "解放済み（実績）" : "OFF"));
        uhb.classList.toggle("primary", !!vault.unlockHiveBulk);
      }
      var uub = $("cheatUnlockUpgradeBulk");
      if(uub){
        var upgNatural = !!(state.stats && state.stats.ascensions > 0);
        uub.textContent = "通常強化の纏め買い：" + (vault.unlockUpgradeBulk ? "解放中（チート）" : (upgNatural ? "解放済み（転輪）" : "OFF"));
        uub.classList.toggle("primary", !!vault.unlockUpgradeBulk);
      }
    }
    function tick(){
      var now = Date.now();
      var dt = (now - lastTickAt) / 1000;
      lastTickAt = now;
      if(vault.discoveredAt != null && dt > 0 && dt < 10){
        if(vault.masteredAt == null){
          vault.elapsedSec += dt * vault.speed; /* 異変タイマー自身の加速（従来どおり） */
          persist();
        }else if(vault.speed > 1){
          /* 掌握後は実時間で進むタイマーにも全体加速を効かせる:
             原点 (masteredAt) を余分な分だけ手前へずらす —
             betaAdvanceAnchors のアンカーずらしと同じ手 */
          vault.masteredAt -= dt * (vault.speed - 1) * 1000;
          persist();
        }
      }
      render();
    }
    function jumpToLog(log){
      if(isNaN(log) || log < 0) { toast("対数は0以上の数字で入れてね"); return; }
      var target = bnFromLog10(log);
      var lower = (bnCmp(state.dew, state.run.dew) <= 0) ? state.dew : state.run.dew;
      if(bnCmp(lower, target) >= 0){ toast("もう e" + log + " には到達してるわ（現在 e" + bnLog10(state.run.dew).toFixed(1) + "）"); return; }
      gainDew(bnSub(target, lower));
      refresh(); saveGame(true); render();
      toast("🧪 αチート：到達対数を <b>e" + log + "</b> までジャンプしたわ");
    }
    function grantCores(n){ state.cores = (state.cores || 0) + n; state.stats.totalCores = (state.stats.totalCores || 0) + n; refresh(); saveGame(true); render(); toast("🧪 αチート：森の核 +" + n); }
    function grantPrim(n){ vault.primCores += n; persist(); render(); toast("🧪 αチート：原初の核 +" + n + "（α検証用ストック）"); }
    function wire(){
      if(!$("cheatJumpBtn")) return;
      $("cheatJumpBtn").addEventListener("click", function(){ jumpToLog(Number($("cheatLogInput").value)); });
      $("cheatJump50").addEventListener("click", function(){ jumpToLog(50); });
      $("cheatJump125").addEventListener("click", function(){ jumpToLog(125); });
      $("cheatJump250").addEventListener("click", function(){ jumpToLog(250); });
      $("cheatCore10").addEventListener("click", function(){ grantCores(10); });
      $("cheatCore100").addEventListener("click", function(){ grantCores(100); });
      var treeAllBtn = $("cheatTreeAllBtn");
      if(treeAllBtn) treeAllBtn.addEventListener("click", function(){
        var n = 0;
        for(var tid in TREE){ if(!state.tree[tid]){ state.tree[tid] = true; n++; } }
        refresh(); saveGame(true); render();
        toast("🧪 αチート：根の力を全解放したわ（今回 " + n + " ノード）——原初の恵みの購入が通る状態になったはず");
      });
      var v2btn = $("cheatVine2Btn");
      if(v2btn) v2btn.addEventListener("click", function(){
        var v2 = vine2();
        v2.growth = bnAdd(v2.growth || BN_ZERO, bnFromNumber(1000));
        vine2CheckMilestones();
        vine2Sig = '';
        refresh(); saveGame(true); render();
        /* alpha.91: the total is a BN now — same hybrid readout
           as the stats row (exact string in the old range, fmt
           past it) */
        var tot91 = vine2Total();
        toast("🧪 αチート：蔦の成長 +1000m（総延長 " + (bnCmp(tot91, bnFromNumber(1e15)) <= 0 ? (Math.floor(bnNumCapped(tot91, 1e15) * 10) / 10) : fmt(tot91)) + " m）");
      });
      $("cheatPrim1").addEventListener("click", function(){ grantPrim(1); });
      $("cheatPrim10").addEventListener("click", function(){ grantPrim(10); });
      $("cheatDiscoverBtn").addEventListener("click", function(){
        vault.discoveredAt = Date.now(); vault.elapsedSec = 0; vault.masteredAt = null; lastTickAt = Date.now();
        persist(); render(); toast("🧪 αチート：原初を発見した。異変タイマーが原点から動き出したわ");
      });
      $("cheatAdv30m").addEventListener("click", function(){ advance(1800); });
      $("cheatAdv6h").addEventListener("click", function(){ advance(21600); });
      $("cheatAdv24h").addEventListener("click", function(){ advance(86400); });
      $("cheatMasterBtn").addEventListener("click", function(){
        if(vault.discoveredAt == null){ toast("まず原初を発見してね"); return; }
        if(vault.masteredAt == null){ vault.masteredAt = Date.now(); toast("🧪 αチート：原初を掌握した。以後は不在でも異変が進むわ"); }
        else { vault.elapsedSec = timerSec(Date.now()); vault.masteredAt = null; toast("🧪 αチート：掌握を取り消した。タイマーは開いている間だけ進むわ"); }
        persist(); render();
      });
      var seg = $("cheatSpeedSeg");
      if(seg){ var bs = seg.querySelectorAll("button"); for(var i = 0; i < bs.length; i++){
        (function(btn){ btn.addEventListener("click", function(){
          vault.speed = Number(btn.getAttribute("data-speed")) || 1; persist(); render();
          toast("🧪 αチート：ゲーム全体の時間加速を ×" + vault.speed + " にしたわ");
        }); })(bs[i]);
      }}
      $("cheatUnlockOnceBulk").addEventListener("click", function(){
        vault.unlockOnceBulk = !vault.unlockOnceBulk;
        persist(); refresh(); render();
        toast(vault.unlockOnceBulk
          ? "🧪 αチート：恵み一括購入を解放状態にしたわ（実績は付いていない）"
          : "🧪 αチート：恵み一括購入の解放を取り消したわ");
      });
      $("cheatUnlockHiveBulk").addEventListener("click", function(){
        vault.unlockHiveBulk = !vault.unlockHiveBulk;
        persist(); refresh(); render();
        toast(vault.unlockHiveBulk
          ? "🧪 αチート：巣箱のまとめ買いを解放状態にしたわ（実績は付いていない）"
          : "🧪 αチート：巣箱のまとめ買いの解放を取り消したわ");
      });
      $("cheatUnlockUpgradeBulk").addEventListener("click", function(){
        vault.unlockUpgradeBulk = !vault.unlockUpgradeBulk;
        persist(); refresh(); render();
        toast(vault.unlockUpgradeBulk
          ? "🧪 αチート：通常強化の纏め買いを解放状態にしたわ（転輪回数は付いていない）"
          : "🧪 αチート：通常強化の纏め買いの解放を取り消したわ");
      });
      $("cheatResetBtn").addEventListener("click", function(){
        vault = { primCores: 0, discoveredAt: null, elapsedSec: 0, masteredAt: null, speed: 1, unlockOnceBulk: false, unlockHiveBulk: false, unlockUpgradeBulk: false };
        try{ localStorage.removeItem(KEY); }catch(e){}
        persist(); refresh(); render(); toast("🧪 αチート：チート状態（原初の核ストック・タイマー・解放状態）をリセットしたわ");
      });
      setInterval(tick, 500);
      render();
    }
    function advance(sec){
      if(vault.discoveredAt == null){ toast("まず原初を発見してね"); return; }
      if(vault.masteredAt != null){ vault.masteredAt -= sec * 1000; }
      else { vault.elapsedSec += sec; }
      persist(); render(); toast("🧪 αチート：異変タイマーを " + fmtDur(sec) + " 進めたわ");
    }
    return { wire: wire, timerSec: timerSec, vault: function(){ return vault; } };
  })();
  /* 起動配線: このファイルは extras として全 JS の最後に読み込まれる
     （本体 init は既に走り終えていて、state と DOM が揃っている）。
     本体側からは呼ばれないので、定義の最後で自分で配線する。
     β／本番ではこのファイル自体が存在しないため、配線も起きない。 */
  BetaCheat.wire();
