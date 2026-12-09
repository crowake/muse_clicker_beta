"use strict";
  /* ================= birds （鳥たち） ============================
     The e150 band's layer and its main act until e200: the animal
     layer that follows the fruit garden (plants). Two-stage unlock
     like the bees and the garden: the e150-band blessing 鳥たちの
     恵み opens it for the run; the tree node 鳥たちの常駐 (at the
     head of a small branch off 果実園） makes it permanent.
     Everything is deterministic, mirroring the bees: birds gather
     on their own toward a capacity set by the garden's growing
     stock (fruit plants + distant groves), and they work two
     automatic jobs.
       - 種運び (seed carrying): birds spend BIRD_CARRY_SECONDS of
         flock-time per trip, taking one seed from the garden's
         stock and planting it FAR away — a distant grove （遠方の
         株） that counts as a plant for production and harvest
         yield but lives outside the plot cap. A matured grove
         returns BIRD_GROVE_SEED_RETURN seeds to the stock: the
         spread pays for itself, slowly. The lifetime carried
         total persists across ascensions (the permanent side,
         like offered honey) and lifts production on its own.
       - さえずり (chirping): every bird adds song every second;
         the accumulated stock lifts all production on a log
         curve, the same shape as the bees' pollinated stock.
     Per-run state (flock, song, groves) resets at ascension. */
  var BIRD_BASE_CAP = 25;           /* birds a garden-less forest holds */
  var BIRD_CAP_PER_PLANT = 40;      /* extra capacity per growing plant */
  var BIRD_CARRY_SECONDS = 600;     /* flock-seconds per seed trip */
  var BIRD_GROVE_MS = 6 * 3600 * 1000;
  var BIRD_GROVE_SEED_RETURN = 2;
  var BIRD_SONG_LOG = 2.0;          /* song weight, pollinated-style */
  var BIRD_CARRIED_LOG = 0.8;       /* lifetime carried weight */
  function birdUnlocked(){ return !!((state.tree && state.tree.bd_home) || (state.once && state.once.birdflock)); }
  function groveCap(){ return 4 + (state.tree.bd_carry ? 4 : 0); }
  function activeGroves(now){
    if(!state.bird || !state.bird.groves) return 0;
    return state.bird.groves.filter(function(g){ return g.u > now; }).length;
  }
  function birdCap(){
    /* alpha.98: the bird direction's fan node 鳥の林 (bd_f1) adds
       a flat +20 to the cap (placeholder value). */
    return BIRD_BASE_CAP + totalPlants(Date.now()) * BIRD_CAP_PER_PLANT + ((state.primal && state.primal.bd_f1) ? 20 : 0);
  }
  function birdGrow(dt){
    var b = state.bird;
    if(!b) return;
    var cap = birdCap();
    if(b.birds >= cap) return;
    var room = cap - b.birds;
    /* logistic-style gathering, the bees' shape: proportional to
       the current flock plus a small immigration trickle */
    var grow = ((b.birds || 0) * 0.02 + 0.2) * (room / cap) * dt;
    if(grow > 0) b.birds = Math.min(cap, b.birds + grow);
  }
  /* Which seed the birds carry off: the most plentiful type in
     the stock (ties go to the earlier type in the table). The
     grove grows THAT type, and when it matures it returns two
     seeds of the same type — carrying is a way to multiply a
     chosen kind, fed by whatever the garden holds most of. */
  function birdPickSeedType(){
    var best = null, bestN = 0;
    SEED_TYPES.forEach(function(def){
      var n = seedStockCount(def.id);
      if(n > bestN){ bestN = n; best = def.id; }
    });
    return best;
  }
  /* One seed trip: a stock seed becomes a distant grove. */
  function birdCarryTrip(){
    var b = state.bird;
    if(!b || !fruitUnlocked() || !state.fruit) return false;
    if(activeGroves(Date.now()) >= groveCap()) return false;
    var type = birdPickSeedType();
    if(!type) return false;
    addSeedStock(type, -1);
    b.groves.push({ t: type, u: Date.now() + BIRD_GROVE_MS });
    /* alpha.80: carried is a BN now; a trip is still exactly
       one whole seed (the multipliers act on the trip RATE via
       carryAcc, never on the count itself) */
    b.carried = bnAdd(b.carried || BN_ZERO, bnFromNumber(1));
    notifyNew('bird:grove', '遠方の株');
    return true;
  }
  function birdWork(dt){
    var b = state.bird;
    if(!b) return;
    var n = Math.floor(b.birds || 0);
    /* matured groves return their seeds to the garden stock —
       each returns BIRD_GROVE_SEED_RETURN seeds of the SAME type
       the bird carried out */
    var now = Date.now();
    if(b.groves && b.groves.length){
      var alive = [], doneTypes = [];
      b.groves.forEach(function(g){ if(g.u > now) alive.push(g); else doneTypes.push(g.t); });
      if(doneTypes.length){
        b.groves = alive;
        if(fruitUnlocked() && state.fruit) doneTypes.forEach(function(t){ addSeedStock(t, seedGainBoosted(groveReturnCount())); });
      }
    }
    if(n <= 0) return;
    /* 鳥の種 lifts the birds' whole operation, wide and
       shallow (alpha.147): its WORK share lands here — chirping
       and carrying alike run faster while bird-seed株 are
       growing — and its breed / craft / improve shares land in
       25-bird-phase, under seedChanMult's total-preserving
       split (see 20-fruit-seeds). The 鳥 harvest passive frames
       the same whole category — song, carrying and the distant
       groves' work. vine2 (beta.16): the bird family's
       thin-and-wide work channel joins this same whole-category
       factor */
    var seedBirdMult = seedChanMult('bird', 'work');
    var chanBirdMult = vine2ChanMult('bird', 'work');
    var bMult = seedBirdMult * passiveMult('bird') * chanBirdMult;
    /* chirping accumulates with the flock. alpha.80
       (numeric-core Phase 2, bird flight): song is a BigNumber
       now, and the supply is composed IN LOG SPACE — the
       bounded double factors (flock × seconds, seedMult, the
       vine2 work channel) form the base, and the bird harvest
       passive joins as its log (passiveLog('bird')) through
       bnMulLog, never materialising as a double. This replaces
       the alpha.77 dblAddSat saturation on this site (the
       pre-fix Infinity here poisoned birdBoostLog and
       vinePoints and zeroed all production): in the finite
       range the value matches the old product (within bn()'s
       mantissa-rounding contract), and past the old double
       ceiling the stock simply keeps growing as a BN.
       carryAcc below stays the bounded double accumulator it
       has always been (sanitize caps it at 1e9), still fed by
       the materialised bMult through dblAddSat. */
    b.song = bnAdd(b.song || BN_ZERO, bnMulLog(bnFromNumber(n * dt * seedBirdMult * chanBirdMult), passiveLog('bird')));
    /* seed carrying spends flock-time; the tree wing halves the trip */
    b.carryAcc = dblAddSat(b.carryAcc, n * dt * (state.tree.bd_carry ? 2 : 1) * bMult);
    while(b.carryAcc >= BIRD_CARRY_SECONDS){
      if(!birdCarryTrip()){ b.carryAcc = 0; break; }
      b.carryAcc -= BIRD_CARRY_SECONDS;
    }
  }
  function birdBoostLog(){
    if(!state.bird) return digPropLogSum('birdlog') + vine2LayerLog('bird');
    var L = passiveLog('bird');
    var car = state.bird.carried || BN_ZERO;
    if(bnCmp(car, BN_ZERO) > 0) L += BIRD_CARRIED_LOG * bnLog10p1(car);
    if(birdUnlocked()){
      var S = state.bird.song || BN_ZERO;
      if(bnCmp(S, BN_ZERO) > 0) L += BIRD_SONG_LOG * bnLog10p1(S) * (state.tree.bd_song ? 1.5 : 1);
    }
    /* dig equipment (STAGE 3): equipped birdlog properties add
       into this same layer aggregate */
    L += digPropLogSum('birdlog');
    /* vine2 (beta.14): the bird-family repeatable quests' layered
       accumulation adds into this same layer aggregate */
    L += vine2LayerLog('bird');
    return L;
  }
  function checkBirdActive(){
    if(!state.bird) return;
    if(birdUnlocked() && !state.bird.started){
      state.bird.started = true;
      if(state.bird.birds <= 0) state.bird.birds = 12;
      notifyNew('bird', '鳥たち');
      sayPriority('聞こえる、{PlayerName}？ 果実の実りに誘われて、鳥たちが森へ集まってきたわ。種を遠くへ運んでくれるの——果実園の実りが、森の外へ広がっていくわ。');
    }
  }
  /* alpha.97: the summary's gathering phrase ("・鳥は実りに誘われて
     自動で集まっているわ") used to switch on floor(birds) < birdCap()
     directly — the same bare-threshold shape the bee summary had
     before alpha.95. Bird count and capacity (set by the growing
     stock) both move constantly, so a flock riding the boundary
     would make the sentence flicker in and out. The switch now has
     the same deadband latch as the bees: the phrase hides only when
     the flock actually reaches the cap, and once hidden it does not
     return until the flock falls clearly below the cap (under
     BIRD_PHRASE_HYST_RATIO of it). Runtime-only latch — never
     written to the save; on load it starts unjudged and the first
     render applies the old plain condition. */
  var BIRD_PHRASE_HYST_RATIO = 0.98;
  var birdPhraseGathering = null;
  function birdPhraseIsGathering(birdsFloor, cap){
    if(!(cap > 0)){ birdPhraseGathering = false; return false; }
    if(birdPhraseGathering === null){ birdPhraseGathering = birdsFloor < cap; return birdPhraseGathering; }
    if(birdPhraseGathering){ if(birdsFloor >= cap) birdPhraseGathering = false; }
    else if(birdsFloor < cap * BIRD_PHRASE_HYST_RATIO) birdPhraseGathering = true;
    return birdPhraseGathering;
  }
  /* alpha.127: the bird pane's subtabs （ワーク／品種改良）,
     declared in PANEL_SUBTABS (33-panels) and persisted as
     the settings key birdTab — the shopTab pattern. The
     selection only flips which of the two standing boxes
     (birdJobsBox / breedBox) is shown; the pane's summary
     lines above them (birdSummary — with the alpha.97
     hysteresis phrase — and birdBoostInfo) are the common
     header and stay outside the tabs. Both lists keep
     rendering underneath exactly as before, so work done
     while its tab is hidden is already reflected when the
     player switches over. */
  function birdTabNow(){ return state.settings.birdTab === 'breed' ? 'breed' : 'work'; }
  function applyBirdTab(){
    var t = birdTabNow();
    var jobs = $('birdJobsBox'), breed = $('breedBox'), bar = $('birdSubtabs');
    if(jobs) jobs.style.display = (t === 'work') ? '' : 'none';
    if(breed) breed.style.display = (t === 'breed') ? '' : 'none';
    if(bar) bar.querySelectorAll('button[data-birdtab]').forEach(function(b){
      var on = b.getAttribute('data-birdtab') === t;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  (function initBirdSubtabs(){
    var bar = $('birdSubtabs');
    if(!bar) return;
    bar.querySelectorAll('button[data-birdtab]').forEach(function(b){
      b.addEventListener('click', function(){
        setSetting('birdTab', b.getAttribute('data-birdtab') === 'breed' ? 'breed' : 'work');
        applyBirdTab();
        saveGame(true);
      });
    });
  })();
  function renderBird(force){
    var card = $('birdCard');
    if(!card) return;
    var unl = birdUnlocked();
    card.style.display = unl ? '' : 'none';
    var tile = $('statBirdTile');
    if(tile) tile.style.display = unl ? '' : 'none';
    if(!unl) return;
    applyBirdTab();
    var b = state.bird;
    $('stSong').textContent = fmt(bnFloor(b.song || BN_ZERO));
    var birdPaneVis = !!force || paneOpen('bird');
    if(birdPaneVis){
      var nt = $('birdNew');
      if(nt) nt.style.display = (state.news && state.news['bird']) ? '' : 'none';
      var gv = activeGroves(Date.now());
      var capNow = birdCap();
      var sumEl = $('birdSummary');
      if(sumEl) setTxtIf(sumEl, '鳥 ' + fmt(Math.floor(b.birds || 0)) + ' / ' + fmt(capNow) + ' 羽（受け入れは育っている株の数で決まるわ）' + (birdPhraseIsGathering(Math.floor(b.birds || 0), capNow) ? '・鳥は実りに誘われて自動で集まっているわ' : '') + '／遠方の株 ' + gv + ' / ' + groveCap() + '／さえずりの蓄積 ' + fmt(bnFloor(b.song || BN_ZERO)) + '／生涯で運んだ種 ' + fmt(bnFloor(b.carried || BN_ZERO)) + ' 個');
      var boostEl = $('birdBoostInfo');
      if(boostEl){
        var sLog = bnCmp(b.song || BN_ZERO, BN_ZERO) > 0 ? BIRD_SONG_LOG * bnLog10p1(b.song || BN_ZERO) * (state.tree.bd_song ? 1.5 : 1) : 0;
        var cLog = bnCmp(b.carried || BN_ZERO, BN_ZERO) > 0 ? BIRD_CARRIED_LOG * bnLog10p1(b.carried || BN_ZERO) : 0;
        setTxtIf(boostEl, '鳥の力：全生産 ×' + fmtMultCoreBN(bnFromLog10(birdBoostLog())) + '（さえずり ×' + fmtMultCoreBN(bnFromLog10(sLog)) + ' ＋ 運んだ種の常駐 ×' + fmtMultCoreBN(bnFromLog10(cLog)) + '）・遠方の株は運んだ種の種類の力で生産に数えられ、実ると同じ種類の種を ' + seedGainBoosted(groveReturnCount()) + ' 個返すわ・仕事を任せられる鳥は ' + birdIndividualCount() + ' 羽（実績と根の力で増えるわ）');
      }
    }
    renderBirdList(Date.now(), birdPaneVis);
    renderBreedList(birdPaneVis);
  }

