"use strict";
  /* ================= click action ================= */
  function doClick(clientX, clientY){
    /* alpha.83: the click counters are BNs now (numeric-core
       Phase 2) — a manual tap is a BN +1. */
    state.clicks = bnAdd(state.clicks || BN_ZERO, bnFromNumber(1));
    state.stats.totalClicks = bnAdd(state.stats.totalClicks || BN_ZERO, bnFromNumber(1));
    /* alpha.107: stats.manualClicks counts ONLY the player's own
       taps. doClick is the single entry for them — its only callers
       are the frame's pointerdown and keydown (Enter / Space)
       handlers below, i.e. real input events; nothing in the game
       calls it programmatically. The bee auto-tap (19-bees.js) and
       the offline settlement (36-offline.js) pay into clicks /
       totalClicks arithmetically and never pass through here, so
       they can never reach this counter. It is a plain counter:
       no achievement, production or other calculation reads it. */
    state.stats.manualClicks = bnAdd(state.stats.manualClicks || BN_ZERO, bnFromNumber(1));
    /* taps shorten the garden fruit timer (1 tap = 1 second) and,
       by the very same rule, the maturation timer of every株
       still maturing AND the ripening timer of every株 already
       producing — so a tapping session makes株 fruits ripen in
       quick succession, ready to harvest by hand */
    if(fruitUnlocked() && state.fruit){
      var tapNow = Date.now();
      if(state.fruit.nextAt > tapNow) state.fruit.nextAt = Math.max(tapNow, state.fruit.nextAt - 1000);
      shortenMaturation(1000, tapNow);
      shortenRipening(1000, tapNow);
      settlePlantFruits(tapNow);
    }
    gainDew(clickGain());
    /* alpha.160 (§7 strengthening, the fever rider): while
       フラワーフィーバー lives, each of the player's own taps
       ALSO earns a small extra — a share of one tap's gain,
       sized by the 花の熱を集める family's banked boost
       through the saturating shape (cap +50% of a tap). The
       fever multiplier itself is NOT fattened (design §7's
       first candidate: an extra effect that exists only
       while the buff is active — the hook a later phase can
       widen when event numbers become rounding error).
       doClick is the manual-tap entry only, so bee auto-taps
       and offline arithmetic never collect it. */
    if(typeof buffLogOnly === 'function' && buffLogOnly('click') > 0 && typeof evtBoostSat === 'function'){
      var feverRider = evtBoostSat('fever', 0.5);
      if(feverRider > 0) gainDew(bnMulNum(clickGain(), feverRider));
    }
    growStep(); growStep();
    pluck();
    frame.classList.add('grown');
    var rect = frameRect();
    var cx = (clientX != null ? clientX - rect.left : rect.width/2);
    var cy = (clientY != null ? clientY - rect.top : rect.height/2);
    burst(cx, cy, 4, rect.width);
    floatPlus(cx, cy, '+' + fmt(clickGain()));
    /* alpha.83: the % 25 / % 12 cadence reads the BN counter
       back through bnFloorNumCapped at 1e15 — far below 2^53,
       so the readback is the EXACT integer and the cadence
       fires exactly as the old double counter did throughout
       the finite range (past 1e15 the old double itself had
       already lost unit precision at 2^53, so no behaviour
       that ever existed is changed). */
    var clicksNow = bnFloorNumCapped(state.clicks || BN_ZERO, 1e15);
    if(clicksNow % 25 === 0){
      for(var i = 0; i < 3; i++) bloomAt(40 + Math.random()*(W-80), 90 + Math.random()*(H-160), true);
      burst(rect.width/2, rect.height/2, 16, rect.width);
      sayTap('大開花よ、{PlayerName}！ 見て、この花の雨……綺麗でしょ。');
    }else if(clicksNow % 12 === 0){
      if(critActive()) sayTap(critLine());
      else if(state.limitBroken && Math.random() < 0.45) sayTap(pickLine(controlLines));
      else sayTap(randomLines[Math.floor(Math.random()*randomLines.length)]);
    }
    queueTapRefresh();
  }
  frame.addEventListener('pointerdown', function(e){
    frame.classList.add('pressed');
    /* The ONLY call site of eggObserveTap: a real manual tap event.
       Bee auto-clicks and keyboard taps never pass through here. */
    eggObserveTap(Date.now());
    doClick(e.clientX, e.clientY);
  });
  window.addEventListener('pointerup', function(){ frame.classList.remove('pressed'); });
  frame.addEventListener('keydown', function(e){
    if(e.key === 'Enter' || e.key === ' '){
      e.preventDefault();
      /* alpha.144: a held key auto-repeats keydown — one press
         must stay one tap, so repeats are dropped here. The
         keyboard tap itself is a legitimate input (the frame is
         focusable for exactly this); only the machine-gun
         repetition goes. */
      if(e.repeat) return;
      doClick(null, null);
    }
  });

