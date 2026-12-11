"use strict";
  function doAscend(forced){
    /* A voluntary ascension re-verifies eligibility at execution
       time — per-run requirement AND the ascension interval — so a
       stale confirmation or a double activation can never chain a
       second ritual out of the run that was just returned. The
       forced ascension (the old ceiling swallowing a run) is
       involuntary and bypasses both checks. */
    if(!forced && !canAscend()) return;
    var capAsc = !!forced || capAscensionNow();
    var pend = pendingCores(capAsc);
    /* Post-break 原初の核： a voluntary ascension over the ceiling
       pays pendingMystery() and counts as a cap for stats and
       achievements. The forced path pays nothing here — doCap has
       already granted its mystery currency before calling in. */
    var mysGain = forced ? 0 : pendingMystery();
    var isFirstAscension = state.stats.ascensions === 0;
    state.cores += pend;
    state.stats.totalCores += pend;
    state.stats.ascensions++;
    if(mysGain > 0){
      state.mystery = (state.mystery || 0) + mysGain;
      state.stats.mysteryTotal = (state.stats.mysteryTotal || 0) + mysGain;
      state.stats.caps = (state.stats.caps || 0) + 1;
    }
    state.lastAscAt = Date.now();
    /* prestige reset: run-scoped progress only */
    state.dew = BN_ZERO; state.flowers = BN_ZERO; state.clicks = BN_ZERO; state.segments = 0;
    state.lv = { power:0, spirit:0, bloom:0, crystal:0, roots:0, dewpot:0, starspirit:0, mycelium:0, sunres:0 };
    /* 先駆けの精霊 line: a fresh run starts with 森の精霊 already
       levelled, so auto production (and offline gains) run from the
       first moment of the run. */
    if(state.tree.herald4){ state.lv.spirit = 8; state.lv.power = 5; }
    else if(state.tree.herald3){ state.lv.spirit = 5; state.lv.power = 3; }
    else if(state.tree.herald2) state.lv.spirit = 3;
    else if(state.tree.herald) state.lv.spirit = 1;
    state.once = {};
    state.ms = {};
    onceVersion++; msVersion++; /* aggregate caches: both sets reset */
    /* bees are first-ascension reset targets: hives, bees, pools and
       honey return to the forest. What persists is the permanent
       side — the lifetime offered total, the swarm fields, and the
       lifetime pollinated total (which keeps widening the bloom
       stream in the next run via bloomMult). The allocation weights
       need no handling here at all: they live in state.beeCfg,
       outside this reset target, so they are kept structurally. */
    if(state.bee){
      var bOff = state.bee.offered || BN_ZERO, bFld = state.bee.fields || {}, bSw = state.bee.swarms || 0, bLife = state.bee.lifePollinated || BN_ZERO;
      /* alpha.196: the queen, her jelly stock, the conversion
         baseline and the field investment levels are permanent
         side too — the queen is not a per-run creature */
      var bQueen = !!state.bee.queen, bJelly = state.bee.jelly || BN_ZERO, bJellyBase = state.bee.jellyBase || BN_ZERO, bJellyLv = state.bee.jellyLv || {};
      state.bee = defaultBee();
      state.bee.offered = bOff; state.bee.fields = bFld; state.bee.swarms = bSw; state.bee.lifePollinated = bLife;
      state.bee.queen = bQueen; state.bee.jelly = bJelly; state.bee.jellyBase = bJellyBase; state.bee.jellyLv = bJellyLv;
    }
    /* soil (alpha.132): the depth is the RUN's progress and
       returns to 0 at every ascension. With 土壌の常駐 the layer
       itself stays unlocked and the PEAK depth is held on the
       permanent side, so the return acceleration can pull the
       new run's soil back up in its opening minutes; without the
       node the soil returns to the forest entirely, peak
       included, and the time wall restarts with the run like the
       other layers. (Blessings are per-run and were cleared
       above: their acceleration simply stops applying.) */
    if(state.soil && !(state.tree && state.tree.so_home)) state.soil = defaultSoil();
    else if(state.soil){
      state.soil.peak = Math.max(state.soil.peak || 0, soilLevel());
      state.soil.level = 0;
      state.soil.frac = 0;
    }
    /* birds: flock, song and groves return to the forest; the
       lifetime carried total persists (the permanent side) */
    if(state.bird){
      var bdCarried = state.bird.carried || BN_ZERO;
      state.bird = defaultBird();
      state.bird.carried = bdCarried;
    }
    /* vines: this run's web unwinds; the lifetime woven total persists.
       beta.18: the peak (high-water mark) also persists across the
       reset, raised to the web's final reach if that was higher, so
       the return acceleration can pull the new run back up to it. */
    if(state.vine){
      var vnWoven = state.vine.woven || BN_ZERO;
      var vnPeak = bnCmp(state.vine.peak || BN_ZERO, state.vine.web || BN_ZERO) >= 0 ? (state.vine.peak || BN_ZERO) : (state.vine.web || BN_ZERO);
      state.vine = defaultVine();
      state.vine.woven = vnWoven;
      state.vine.peak = vnPeak;
    }
    /* seeds are per-run equipment: stock and plantings return to the
       forest (plots bought with cores are infrastructure and stay).
       Exception (v3.6.0, stage 1): while 結実の恵み is owned, the
       BASE seed stock carries over the rotation — plantings still
       return to the forest. Exception (v3.6.3): a planted
       SPECIALIZED株 hands its seed back to the specialized stock
       as it returns (below, before the plantings are cleared),
       instead of vanishing with the garden — a specialized seed
       is a six-hour craft, so the rotation must not eat the
       planted ones and force a re-craft every cycle. Base plants
       return nothing, as before, and the bird phase's jobs /
       levels / passives are untouched by ascension as before. */
    if(state.fruit){
      /* 植え継ぎの格上げ (beta.31): once the 植え継ぎ achievement
         is unlocked (gardenReplantUnlocked) AND at least one株 is
         planted, the plantings themselves survive the turn of the
         wheel — plants is left completely untouched (each株's
         m / u / r / f / tp stay absolute timestamps and simply
         keep running through the usual settlement / freeze
         machinery), and nextAt / kind / started are untouched
         too, so the garden counts as never having closed
         (started stays up, so checkFruitActive's opening
         announcement does not fire again on the next run).
         clearedAt is set to 0 instead — the garden is not empty,
         matching how an un-cleared garden is recorded. The
         specialized-seed return below is SKIPPED in that case:
         the株 stay planted, so handing their seeds back as well
         would pay the same seed out twice（二重取り）. The
         lastLayout memory update and the base-seed rule
         (fr_yield1 keeps the stock) run exactly as before.
         Without the achievement — or with an empty garden — the
         reset is exactly the beta.30 behaviour: specialized
         seeds returned, plantings cleared, nextAt re-armed,
         kind = null, clearedAt = now, started = false. */
      var keepPlants = gardenReplantUnlocked() && !!(state.fruit.plants && state.fruit.plants.length);
      /* alpha.148: a specialized株 hands back its own KIND's
         seed ('all'株 to the legacy stock, as before) */
      if(!keepPlants && state.fruit.plants) state.fruit.plants.forEach(function(p){
        if(p && p.sp){ var ak = spKindKeyOf(p.t, p.spk); if(ak) addSpKindStock(ak, 1); else addSpStock(p.t, 1); }
      });
      if(!(state.tree && state.tree.fr_yield1)) state.fruit.stock = emptySeedStock();
      /* 植え継ぎの記憶 (beta.30): just before the plantings are
         cleared, remember the layout of the株 still alive at the
         turn of the wheel (p.u > now, the same "alive" definition
         renderGarden uses), so the 植え継ぎ achievement's
         「前回の構成で植える」 can restore it in the next run.
         A garden with nothing alive never overwrites the memory
         — an empty rotation keeps the last real layout. The
         forced ascension comes through this same path, so it is
         covered too. */
      var aliveLayout = (state.fruit.plants || []).filter(function(p){ return p && p.u > Date.now(); });
      if(aliveLayout.length) state.fruit.lastLayout = aliveLayout.map(function(p){
        var e = { t: p.t, sp: p.sp ? 1 : 0 };
        if(p.sp){ var lk = spKindKeyOf(p.t, p.spk); if(lk) e.spk = lk; }
        return e;
      });
      if(keepPlants){
        state.fruit.clearedAt = 0;
      }else{
        state.fruit.plants = []; state.fruit.nextAt = Date.now() + beeTimerDurationMs(fruitCycleMs()); state.fruit.kind = null; state.fruit.clearedAt = Date.now(); state.fruit.started = false;
      }
    }
    state.run = { dew: BN_ZERO, flowers: BN_ZERO };
    critCharge = 0;
    critT = 0;
    runZone = 0;
    activeBuffs = [];
    showAlraunePortrait(false); /* buffs cleared: the portrait state flips back here */
    tendrils = []; sinceFlower = 0; lastStageIdx = 0;
    resetVineVisuals(); /* beta.74: canvas + sprite wipe (was svg.innerHTML) */
    frame.classList.remove('grown');
    frame.classList.remove('critical'); frame.classList.remove('crit-warm'); frame.classList.remove('crit-hot');
    document.body.classList.remove('critical-mode'); document.body.classList.remove('crit-warm-mode'); document.body.classList.remove('crit-hot-mode');
    stageNameEl.textContent = stages[0].name;
    if(forced){
      sayPriority('……ごめんね、{PlayerName}。呑まれちゃった。でも大丈夫、核は残ったし、謎の通貨も手に入ったわ。また一緒に育てましょ。');
      toast('強制自然転輪 <b>森の核 +' + fmt(pend) + '</b>／謎の通貨を獲得', 'ntAscend');
    }else{
      sayPriority('自然転輪……森が光に還っていくわ。でも大丈夫、核と年輪は残ってる。ここから、もっと大きな森に育てましょ。');
      toast('自然転輪完了 <b>森の核 +' + fmt(pend) + '</b>' + (mysGain > 0 ? '／天井超えで <b>原初の核 +' + fmt(mysGain) + '</b>' : ''), 'ntAscend');
    }
    if(isFirstAscension) toast('通常強化の <b>纏め買い</b> が解放されたわ（強化タブ）', 'ntMilestone');
    fanfare();
    checkAchievements();
    renderStageList();
    refresh();
    /* 転輪後の自動植え付け (beta.32): refresh() just opened the
       garden for the new run (checkFruitActive latched started),
       so the per-plot config plants its designated seeds into
       the still-empty plots at once — plots whose株 survived
       the turn (beta.31) are occupied and skipped. Reported
       once, here: what was planted, and what the stock could
       not cover. */
    var apR = autoPlantConfigured(Date.now());
    if(apR){
      renderFruit();
      if(apR.planted > 0){
        toast('自動植え直し <b>' + plantedByText(apR.plantedBy) + '</b> を植えたわ' + (Object.keys(apR.missed).length ? '（' + missedText(apR.missed) + 'は在庫がなくて植えられなかった）' : ''), 'ntAscend');
      }else if(Object.keys(apR.missed).length){
        toast('自動植え直し：' + missedText(apR.missed) + 'は在庫がなくて植えられなかったわ', 'ntAscend');
      }
    }
    saveGame(true);
  }
  /* ---- The ceiling: cap, forced ascension, limit break ----
     When an uncontrolled run's production reaches the old ceiling
     (CAP_BN ~ 1.8e308), disordered nature swallows the forest: the
     run ends in a forced ascension (cores by the usual formula) and
     grants mystery currency. If the mystery tree's first node has
     been opened, the same moment becomes the limit break instead:
     control is gained, the currency is named 原初の核， the second
     tree is revealed, and the run continues past the ceiling. */
  var capInProgress = false;
  /* The ceiling's re-arm time (seconds of live tick time,
     PROVISIONAL value). The watch itself (run.dew >= CAP_BN)
     is unchanged, and the reset in doAscend works — the
     soft-lock this guards against lives one step later: with
     a thick enough permanent side (both trees, achievements,
     the vine2 log shelves, resident soil, the herald start
     levels), a fresh run's baseline production can cross the
     old ceiling again inside a single 250ms tick, so the modal
     re-opened the instant it was closed, forever — and each
     cycle re-granted its mystery currency, because doAscend
     replaces state.run and with it the capGranted flag.
     alpha.99 first answered with a flat 30s re-arm on every
     run; alpha.100 makes the re-arm CONDITIONAL (Ake,
     2026-12-03): before the entry can be afforded, repeated
     caps are the designed road TO the entry — each cap pays
     its mystery currency, and the entry's price is paid out
     of exactly that accumulation — so the ceiling stays
     ungated while the cumulative earned total
     (stats.mysteryTotal, the same figure the primal fog's
     visibility reads) is below the entry's cheapest-path
     cost. Once the total reaches that cost, the entry stands
     buyable and the instant re-cap is pure trap: from then
     on, each run must accumulate CAP_REARM_S of live time
     before the ceiling can swallow it. A legitimate climb
     takes minutes even under the critical runaway, so the
     arm time never binds in normal play; in the degenerate
     state it opens a playable window between caps (long
     enough to reach the ？？？ panel and buy the entry), and
     a save already past the threshold is gated from its
     first run after boot. The threshold reads the entry
     cost out of the tree defs via ptreePathCost, so it
     follows if the entry's price ever changes. The counter
     is state.run.capArmT, accumulated by the main loop's
     ceiling block — frozen ticks return before that block,
     so the presentation itself never eats the window. */
  var CAP_REARM_S = 300;
  function capRearmNeed(){
    var total = (state.stats && state.stats.mysteryTotal) || 0;
    return ptreePathCost('ptree_entry') <= total ? CAP_REARM_S : 0;
  }
  var storyCb = null;
  function showStory(title, html, cb){
    $('storyTitle').textContent = named(title);
    $('storyText').innerHTML = named(html);
    storyCb = cb || null;
    openModal('storyModal');
  }
  $('storyClose').addEventListener('click', function(){
    closeModal('storyModal');
    var cb = storyCb; storyCb = null;
    if(cb) cb();
  });
  /* Flat "+1 per cap" bonus, shared by BOTH 原初の核 supply
     routes: 混沌の実り (second layer). Before the limit break it
     adds to the cap grant in doCap; after the break it adds to the
     over-cap ascension grant in pendingMystery. */
  function mysteryBonusFlat(){
    var g = 0;
    if(state.primal && state.primal.m_mys) g += 1;
    return g;
  }
  function mysteryGainOnCap(){
    return 1 + mysteryBonusFlat();
  }
  /* Post-break supply (design intent): the 原初の核 supply does NOT
     stop at the limit break. Forced ascensions no longer happen, so
     instead a voluntary first ascension performed while the run is
     over the old ceiling pays out — and the further past the
     ceiling the run went, the more it pays: 1 at the ceiling
     itself, +1 for every full 10 orders of magnitude beyond it,
     plus the flat per-cap bonuses above. Under the ceiling (or
     before the break) it pays nothing. */
  function pendingMystery(){
    if(!state.limitBroken) return 0;
    var L = bnLog10(state.run.dew);
    if(L === -Infinity || L < CAP_LOG) return 0;
    /* alpha.156: the income side of the primal repricing pair.
       The old form paid 1 core per full 10 orders past the
       ceiling — linear in the over-ceiling distance. Against
       the new depth-band prices (x~3 per depth, one-shot total
       ~190k cores) a linear income could never inflate, and
       core-income inflation IS the primal phase's gate (no
       separate unlock gates by design). The new form adds a
       quadratic term in the same units — x = tens of orders
       past the ceiling, gain = 1 + floor(x + x^2/4) + flat —
       echoing the forest-core formula's squared grammar.
       Values (before the flat bonus): L=400 -> 31, L=500 ->
       112, L=700 -> 423, L=1000 -> 1266, L=2000 -> 7325.
       At the ceiling itself it still pays exactly 1, so the
       cap grant and the first over-ceiling ascension agree.
       Placeholder curve, tuned with the prices as a pair. */
    var x = (L - CAP_LOG) / 10;
    return 1 + Math.floor(x + x * x / 4) + mysteryBonusFlat();
  }
  function doCap(){
    if(capInProgress || state.limitBroken) return;
    /* the ceiling hold: without the primal discovery there is no
       cap event at all — the run just stops at the ceiling (see
       ceilingHoldActive / gainDew) */
    if(!(state.stats && state.stats.primalBought)) return;
    /* the primal discovery: a forced ascension reached with
       原初の恵み in hand is the moment the forest is found out.
       From here on the ？？？ panel exists (see renderPtreeCard). */
    state.stats.primalDiscovered = true;
    capInProgress = true;
    /* Grant-once (beta.6, same shape as the main build's fix):
       the cap count and the mystery currency are granted HERE, on
       entry. capInProgress alone cannot guard a reload: it lives
       only in memory, so a page reloaded with the modal still
       open re-entered doCap on its first tick and granted again —
       once per reload. The grant therefore rides on a PERSISTED
       per-run flag: state.run.capGranted is set in the same
       breath as the grant and saved immediately, so the grant,
       the mark and the save are one indivisible step.
       beta.69: the cores and the run reset no longer wait for
       the modal to close — doAscend(true) settles them in this
       same synchronous pass, right after the presentation opens
       (below). The flag still earns its keep for the one gap
       that remains: a page that dies between this grant-save
       and the settle re-enters doCap on its first tick with the
       run still at the ceiling, skips the grant (flag standing)
       and settles exactly once; the run reset in doAscend then
       clears the flag with the rest of the run. `gain` is still
       computed unconditionally so the modal copy reads the same
       on a re-show as it did on the first pass. A save written
       before the flag existed simply has it unset — treated as
       not yet granted, no migration. */
    var gain = mysteryGainOnCap();
    if(!state.run.capGranted){
      state.stats.caps = (state.stats.caps || 0) + 1;
      state.mystery = (state.mystery || 0) + gain;
      state.stats.mysteryTotal = (state.stats.mysteryTotal || 0) + gain;
      state.run.capGranted = true;
      saveGame(true);
    }
    if(state.primal && state.primal.m_seed){
      checkAchievements();
      /* limit break — the second ascension */
      state.limitBroken = true;
      critCharge = 0;
      critT = 0;
      frame.classList.remove('critical'); frame.classList.remove('crit-warm'); frame.classList.remove('crit-hot');
      document.body.classList.remove('critical-mode'); document.body.classList.remove('crit-warm-mode'); document.body.classList.remove('crit-hot-mode');
      capInProgress = false;
      fanfare();
      showStory('原初回帰',
        '森が天井に届き、無秩序の自然があふれ出した、その瞬間——{PlayerName}の手が、謎の力に触れた。<br>荒ぶる森が、すっと静まる。呑まれるはずだった森は、御す力を得たのだった。<br><br>謎の通貨の名が分かる：<b>「原初の核」</b>。原初掌握の全容が開かれ、<b>原初回帰</b>の層に届いた証になる。<br>もう森が天井で終わることはない。生産は旧き天井を超えて、どこまでも伸びていく。',
        function(){ sayPriority('掴んだわ……！ 無秩序の自然を、御す力を。もう森に呑まれることはないの。{PlayerName}、見てて。ここから先は、誰も見たことのない森よ。'); });
      toast('<b>原初回帰</b>：謎の通貨は「原初の核」だった', 'ntMilestone');
      refresh();
      saveGame(true);
      return;
    }
    var pend = pendingCores(true);
    /* beta.69: 演出開始 → 転輪 → 時間停止. The settled record
       rides in the save (state.capStory) BEFORE the settle, so a
       page that goes away mid-presentation re-opens this same
       moment on the next boot (resumeCapStoryOnBoot) without
       settling twice — the run is already reset by then, so
       doCap can never fire for it again. The story copy states
       the amounts as paid: pend was computed from this state in
       this same synchronous pass, and doAscend(true) below pays
       exactly it, because nothing runs between the two. The
       achievement pass for the cap grant itself also runs
       inside the presentation (after beginCapPresentation), so
       its unlock toasts queue behind the silence like
       everything else this moment produces. */
    state.capStory = { pend: pend, gain: gain };
    beginCapPresentation();
    checkAchievements();
    doAscend(true);
    saveGame(true);
  }
  /* ---- beta.69: the forced-ascension presentation ----
     Ake's sequence: 演出開始 → 転輪 → 時間停止 → 演出終了 → 時間再開.
     The moment the ceiling is reached, the story modal opens over
     a darkened, silent forest AND the forced ascension settles at
     once (doCap calls doAscend(true) immediately after opening
     the presentation). While the presentation is up, game time
     is stopped: the main loop's tick is a no-op that only keeps
     its dt anchor fresh (40-main-loop.js), so no production, no
     passive settlement, no timer advances — and the autosave
     keeps savedAt fresh, so the stopped span cannot accrue as
     an offline absence either. On close, every absolute-time
     anchor is shifted forward by the stopped span
     (capShiftAnchors), so the stopped minutes never return as
     ripening, buff time or job progress.
     暗転 is the #capDark overlay (07-primal.css): the world
     falls to near-black on a slow fade, under the still-lit
     story modal. 沈黙 is the gate in 11-notices.js: while the
     presentation is open, Muse's lines are dropped and her
     result line / toasts are queued, landing only when the
     moment ends. The limit-break story beside this one stays
     light and unstopped, by design: no run ends there. */
  var capFrozen = false;
  var capFreezeStart = 0;
  function capStoryHTML(pend, gain){
    return '生産が旧き天井（約1.8e308）に達した。森は制御を失って荒ぶり、蔦と花と光が渦になって——{PlayerName}とミューを、呑み込んだ。<br><br>この周回はここで終わり、<b>強制自然転輪</b>になった。森の核は通常の計算で <b>+' + fmt(pend) + '</b> 得られたわ。<br>そして、呑まれた森の奥から、正体不明の通貨が <b>' + gain + ' 個</b> こぼれ落ちてきた……。';
  }
  /* alpha.99: the forced-ascension scene is staged on the top
     screen. Until now the story modal opened over whatever pane
     the player happened to be in (the shop, in あけ's report);
     the pre-break ceiling is the run's climax, so the moment is
     moved home: the panel drawer and any full-screen tree are
     closed, and the primal pane's black fog (alpha.93's grain)
     spreads over the whole screen while the flat dark deepens —
     the forest being swallowed — with Muse's figure left
     hazily visible inside a soft clearing punched over her
     frame, the primal fog's own visual language. The fog canvas
     is painted once per presentation (and again only if the
     viewport is resized mid-scene); the spread itself is a CSS
     opacity transition, so the standing scene costs no frames.
     Only this presentation is staged so: the limit-break story
     beside it keeps its light, unstaged form, and nothing after
     the break changes. */
  function paintCapFog(){
    var cv = $('capFog');
    if(!cv) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var W = window.innerWidth, H = window.innerHeight;
    if(W <= 0 || H <= 0) return;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(4,6,5,0.99)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = primalFogGrainPattern(ctx);
    ctx.fillRect(0, 0, W, H);
    /* the clearing over Muse: centred on her frame, wide enough
       to hold her figure and the portrait's glow, its rim left
       slightly veiled (the punch never reaches full strength) so
       she reads as a figure inside the fog, not a cut-out. */
    var cx = W / 2, cy = H / 2, R = Math.max(170, Math.min(560, Math.min(W, H) * 0.44));
    if(frame){
      var fr = frame.getBoundingClientRect();
      if(fr.width > 0 && fr.height > 0){
        cx = fr.left + fr.width / 2;
        cy = fr.top + fr.height / 2;
        R = Math.max(170, Math.min(560, Math.max(fr.width, fr.height) * 0.68));
      }
    }
    ctx.globalCompositeOperation = 'destination-out';
    var gr = ctx.createRadialGradient(cx, cy, R * 0.22, cx, cy, R);
    gr.addColorStop(0, 'rgba(0,0,0,0.94)');
    gr.addColorStop(0.6, 'rgba(0,0,0,0.78)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.2832); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }
  window.addEventListener('resize', function(){ if(capFrozen && document.body.classList.contains('cap-fog')) paintCapFog(); });
  function beginCapPresentation(){
    var cs = state.capStory;
    if(!cs) return;
    capInProgress = true;
    capFrozen = true;
    capFreezeStart = Date.now();
    capSilenceBegin();
    /* stage the scene on the top screen: close the panel drawer
       and any full-screen tree, so Muse's frame is the stage */
    closePanelDrawer();
    if($('treeScreen') && $('treeScreen').classList.contains('open')) closeTree();
    if($('ptreeScreen') && $('ptreeScreen').classList.contains('open')) closePtree();
    paintCapFog();
    document.body.classList.add('cap-dark');
    document.body.classList.add('cap-fog');
    showStory('無秩序の自然', capStoryHTML(cs.pend, cs.gain), function(){ endCapPresentation(); });
  }
  function endCapPresentation(){
    var span = capFreezeStart > 0 ? Date.now() - capFreezeStart : 0;
    if(span > 0) capShiftAnchors(span);
    capFrozen = false;
    capFreezeStart = 0;
    document.body.classList.remove('cap-dark');
    document.body.classList.remove('cap-fog');
    delete state.capStory;
    capInProgress = false;
    capSilenceEnd();
    saveGame(true);
  }
  /* Every absolute-time anchor the live loop and the boot settle
     read, shifted forward by the stopped span — betaAdvanceAnchors'
     anchor set with freezeOffline's sign. Anchors move only while
     they read as live bookkeeping (> 0), the house convention.
     Deliberately NOT shifted: savedAt (the autosave kept it fresh
     through the freeze, so no absence accrues) and the UI / input
     cadences, which measure the player's real actions, not the
     forest's clock. */
  function capShiftAnchors(spanMs){
    if(state.soil && state.soil.lastAt > 0) state.soil.lastAt += spanMs;
    if(state.humus && state.humus.lastAt > 0) state.humus.lastAt += spanMs;
    if(state.fruit){
      if(state.fruit.nextAt > 0) state.fruit.nextAt += spanMs;
      if(state.fruit.plants) state.fruit.plants.forEach(function(p){
        if(!p) return; /* alpha.218: an empty plot has no anchors */
        if(p.m > 0) p.m += spanMs;
        if(p.u > 0) p.u += spanMs;
        if(p.r > 0) p.r += spanMs;
      });
    }
    if(state.bird && state.bird.groves) state.bird.groves.forEach(function(g){ if(g.u > 0) g.u += spanMs; });
    if(state.bphase && Array.isArray(state.bphase.jobs)) state.bphase.jobs.forEach(function(j){ if(j && j.start > 0) j.start += spanMs; });
    for(var ci = 0; ci < activeBuffs.length; ci++) activeBuffs[ci].until += spanMs;
    if(nextEventAt > 0) nextEventAt += spanMs;
    if(pendingOrb) orbExpiresAt += spanMs;
    lastEventSpawnAt += spanMs;
    if(state.lastAscAt > 0) state.lastAscAt += spanMs;
  }
  function sanitizeCapStory(src){
    if(!src || typeof src !== 'object') return null;
    var pend = Number(src.pend), gain = Number(src.gain);
    if(!isFinite(pend) || pend < 0 || !isFinite(gain) || gain < 0) return null;
    return { pend: pend, gain: gain };
  }
  /* Boot: a presentation left open when the page went away is
     re-opened — the ascension already settled before that save
     was written, so this only re-stages the dark, silent moment
     (frozen again until closed) and never settles a second time. */
  function resumeCapStoryOnBoot(){
    var cs = sanitizeCapStory(state.capStory);
    if(!cs){
      /* no pending presentation: leave the state keyless, so
         saves that never met the ceiling carry no trace of it */
      if('capStory' in state) delete state.capStory;
      return;
    }
    state.capStory = cs;
    beginCapPresentation();
  }
  $('ascendBtn').addEventListener('click', function(){
    if(!canAscend()) return;
    var mysPendC = pendingMystery();
    var bdM = coreBreakdown(capAscensionNow());
    var mysTxt = mysPendC > 0 ? '<br>天井超えの実りとして <b>原初の核 +' + fmt(mysPendC) + '</b> も得られるわ。' : '';
    $('ascConfirmText').innerHTML = 'しずく・花・通常強化・一度きりの恵みを還すわ。' + coreForecastHTML(bdM) + mysTxt + '<br>実績とツリーは残るから、安心してちょうだい。';
    openModal('ascModal');
  });
  $('ascCancel').addEventListener('click', function(){ closeModal('ascModal'); });
  $('ascConfirm').addEventListener('click', function(){ closeModal('ascModal'); doAscend(); });

