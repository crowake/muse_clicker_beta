"use strict";
  /* ================= tabs & help navigation ================= */
  function switchTab(name){
    document.querySelectorAll('.tabs button').forEach(function(x){
      x.classList.toggle('active', x.getAttribute('data-tab') === name);
    });
    document.querySelectorAll('.tabpage').forEach(function(p){ p.classList.remove('active'); });
    var page = $('page-' + name);
    if(page) page.classList.add('active');
    /* Opening a tab means the player has seen its items: that
       category's 新規 badges clear (the log entry stays).
       alpha.158: the shop page no longer exists as a tab page
       (it is a drawer pane); its news clears per subtab from
       applyShopTab, like the pane opening below. */
    if(name === 'shop') applyShopTab();
    if(name === 'asc') clearNews(ASC_NEWS_PREFIXES);
    if(name === 'ach') renderAchievements();
    if(name === 'wiki') renderWiki();
    if(name === 'asc') renderTree();
    if(name === 'stats') renderStats();
  }
  document.querySelectorAll('.tabs button').forEach(function(b){
    b.addEventListener('click', function(){ switchTab(b.getAttribute('data-tab')); });
  });

  /* ================= taskbar & panel drawer =================
     The menu is a taskbar pinned to the bottom of the screen: its
     items （購入・蜂・土壌・果実園・鳥・蔦・自然転輪） are always
     visible, like a desktop taskbar. There are no move links
     anymore — tapping an item slides a drawer in from the right
     holding that item's OPERATION PANEL ITSELF, and the operation
     completes inside the drawer while the main tap screen stays
     underneath. Tapping outside the drawer (the backdrop), its
     close button, or the open item again closes it and returns
     to the tap screen. The taskbar itself is never hidden: the
     drawer and backdrop stop above it.
     The panels are the original DOM nodes with their original
     ids, listeners and render functions — this section only moves
     them into the drawer panes at startup, so every number and
     behaviour is unchanged; only where a panel lives and how it
     opens has changed. The old long-scroll tab pages for the shop
     and ascension are emptied by the move and removed.
     Layer items mirror the layer cards — shown only while that
     layer is unlocked, using the same predicates the cards
     themselves use, so a still-hidden layer is never named here.
     syncTaskbar() runs inside refresh() behind a signature guard,
     so the per-frame refresh costs nothing while no unlock state
     changes. */
  /* ==== second-row menu tabs (alpha.112) ====
     A drawer pane may declare a second row of menu tabs in
     PANEL_SUBTABS: the entry names the pane's subtab bar element
     and the settings key that persists the pane's selection (the
     pane's own code owns reading and writing that key — the shop
     reads/writes shopTab in 14-shop). relocatePanels() moves
     every declared bar into the subtaskbar, a strip of the
     taskbar stack parked directly above the first row, and
     syncSubtaskbar() — driven by openPanel()/closePanelDrawer()
     themselves, never by a toggle of its own — folds the strip
     out exactly while a declaring pane is open and folds it away
     the moment that pane closes or another pane takes over, with
     the drawer's own transition. Panes without an entry never
     raise the strip. (This replaces the alpha.109 drawer foot:
     a strip inside the drawer, shown by its own display toggle.)
     The vine pane joined in alpha.126 (bar vine2Subtabs, key
     vine2Tab, owned by 28-vine2-events); the orchard and the
     birds joined in alpha.127 (bars fruitSubtabs / birdSubtabs,
     keys fruitTab / birdTab, owned by 22-fruit-garden /
     24-birds) — each by adding one entry here and a bar element
     of their own, no mechanism changes. */
  var PANEL_SUBTABS = {
    shop: { bar: 'shopSubtabs', setting: 'shopTab' },
    /* alpha.196: the bee pane joins — the last pane that had no
       subtabs. Its bar presents a single button until the
       queen is born, so the strip stays folded until then and
       rises at her birth (the alpha.171 rule) */
    bee: { bar: 'beeSubtabs', setting: 'beeTab' },
    vine: { bar: 'vine2Subtabs', setting: 'vine2Tab' },
    fruit: { bar: 'fruitSubtabs', setting: 'fruitTab' },
    bird: { bar: 'birdSubtabs', setting: 'birdTab' },
    soil: { bar: 'soilSubtabs', setting: 'soilTab' }
  };
  (function relocatePanels(){
    function moveInto(el, parent){ if(el && parent) parent.appendChild(el); }
    Object.keys(PANEL_SUBTABS).forEach(function(k){
      moveInto($(PANEL_SUBTABS[k].bar), $('subtaskbarInner'));
    });
    moveInto($('shopUpgrades'), $('pane-shop'));
    moveInto($('shopOnce'), $('pane-shop'));
    moveInto($('beeCard'), $('pane-bee'));
    moveInto($('soilCard'), $('pane-soil'));
    moveInto($('fruitBox'), $('fruitPaneSlot'));
    moveInto($('birdCard'), $('pane-bird'));
    moveInto($('vineCard'), $('pane-vine'));
    var ascPage = $('page-asc'), paneAsc = $('pane-asc');
    if(ascPage && paneAsc){ while(ascPage.firstChild) paneAsc.appendChild(ascPage.firstChild); }
    var shopPage = $('page-shop');
    if(shopPage && shopPage.parentNode) shopPage.parentNode.removeChild(shopPage);
    if(ascPage && ascPage.parentNode) ascPage.parentNode.removeChild(ascPage);
  })();
  var taskSig = null;
  var openPanelKey = null;
  function syncTaskbar(){
    var b = beeUnlocked(), s = soilUnlocked(), f = fruitUnlocked(), d = birdUnlocked(), v = vineUnlocked();
    var sig = (b?1:0) + '|' + (s?1:0) + '|' + (f?1:0) + '|' + (d?1:0) + '|' + (v?1:0);
    if(sig === taskSig) return;
    taskSig = sig;
    $('taskBee').style.display = b ? '' : 'none';
    $('taskSoil').style.display = s ? '' : 'none';
    $('taskFruit').style.display = f ? '' : 'none';
    $('taskBird').style.display = d ? '' : 'none';
    $('taskVine').style.display = v ? '' : 'none';
    /* if the open pane belongs to a layer that just locked again
       (e.g. an ascension returned it to the forest), close up */
    var unlocked = { bee:b, soil:s, fruit:f, bird:d, vine:v };
    if(openPanelKey && unlocked.hasOwnProperty(openPanelKey) && !unlocked[openPanelKey]) closePanelDrawer();
  }
  var panelDrawerEl = $('panelDrawer');
  var panelBackdropEl = $('panelBackdrop');
  var panelTitleEl = $('panelDrawerTitle');
  var panelBodyEl = $('panelDrawerBody');
  var subtaskbarEl = $('subtaskbar');
  /* alpha.124: measure the taskbar, don't estimate it. The
     drawer, backdrop and subtaskbar all bottom out at
     var(--taskbar-h), which CSS can only fill with a guessed
     constant (62px + safe-area) — but the bar's real height is
     made by its content (padding + the buttons' font
     line-height) and drifts by device: where the real bar is
     SHORTER than the guess, an unpainted band was left above
     it with the main screen showing straight through (no
     backdrop, no drawer — nothing paints that strip); where
     TALLER, the stack overlapped the bar and a drawer's last
     rows could slide underneath it for good. So: read the
     bar's own offsetHeight (it already includes its
     safe-area padding) into the var, and keep it in step —
     a ResizeObserver on the bar catches font loads, button
     shows/hides and orientation-driven relayouts, resize /
     orientationchange / fonts.ready re-measure as belts and
     braces. The CSS value remains only as the pre-JS
     first-paint fallback. */
  var taskbarEl = $('taskbar');
  function syncTaskbarHeight(){
    if(!taskbarEl) return;
    var h = taskbarEl.offsetHeight;
    if(h > 0) document.documentElement.style.setProperty('--taskbar-h', h + 'px');
  }
  if(taskbarEl){
    syncTaskbarHeight();
    if(window.ResizeObserver){ try{ new ResizeObserver(syncTaskbarHeight).observe(taskbarEl); }catch(e){} }
    window.addEventListener('resize', syncTaskbarHeight);
    window.addEventListener('orientationchange', syncTaskbarHeight);
    if(document.fonts && document.fonts.ready && document.fonts.ready.then) document.fonts.ready.then(syncTaskbarHeight);
  }
  /* alpha.112: fold the menu's second row with the drawer. The
     strip shows the open pane's declared subtab bar (and only
     that one) while such a pane is open; any other pane — and
     a closed drawer — folds it back behind the taskbar. The
     drawer also carries .has-subtabs meanwhile, so its body
     keeps clear of the strip (see 02-shell).
     alpha.171 （あけ提案・承認 2026-12-08): the strip is a
     switcher, and a switcher with fewer than two choices is
     furniture, not a control — the strip now rises only while
     the open pane's bar has at least two buttons actually on
     offer. The count reads the buttons' shown state, not the
     registered total: soil and vine hide their locked-side
     buttons （発掘／装備 until dig unlocks, 繰り返し／一回限り
     until the side lists open), so until then those panes
     present exactly one subtab and get no strip — the soil
     pane's lone 土壌 strip was the reported case. A pane with
     a single shown subtab simply opens onto it, exactly as
     before; the apply paths that flip button visibility
     re-run this sync while their pane is open, so an unlock
     landing mid-visit raises the strip on the spot. */
  function subtabShownCount(bar){
    if(!bar) return 0;
    var n = 0;
    bar.querySelectorAll('button').forEach(function(b){ if(b.style.display !== 'none') n++; });
    return n;
  }
  function syncSubtaskbar(key){
    var def = key ? PANEL_SUBTABS[key] : null;
    if(def && subtabShownCount($(def.bar)) < 2) def = null;
    Object.keys(PANEL_SUBTABS).forEach(function(k){
      var bar = $(PANEL_SUBTABS[k].bar);
      if(bar) bar.style.display = (def && PANEL_SUBTABS[k] === def) ? '' : 'none';
    });
    if(subtaskbarEl){
      subtaskbarEl.classList.toggle('open', !!def);
      subtaskbarEl.setAttribute('aria-hidden', def ? 'false' : 'true');
    }
    if(panelDrawerEl) panelDrawerEl.classList.toggle('has-subtabs', !!def);
  }
  function openPanel(key){
    if(!panelDrawerEl) return;
    if(openPanelKey === key && panelDrawerEl.classList.contains('open')){ closePanelDrawer(); return; }
    openPanelKey = key;
    document.querySelectorAll('.drawer-pane').forEach(function(p){ p.classList.toggle('active', p.id === 'pane-' + key); });
    document.querySelectorAll('.task-btn').forEach(function(btn){
      var on = btn.getAttribute('data-panel') === key;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-expanded', on ? 'true' : 'false');
    });
    syncSubtaskbar(key);
    var pane = $('pane-' + key);
    if(pane && panelTitleEl) panelTitleEl.textContent = pane.getAttribute('data-title') || '';
    if(panelBodyEl) panelBodyEl.scrollTop = 0;
    panelDrawerEl.classList.add('open');
    panelDrawerEl.setAttribute('aria-hidden', 'false');
    if(panelBackdropEl){ panelBackdropEl.classList.add('open'); panelBackdropEl.setAttribute('aria-hidden', 'false'); }
    document.body.style.overflow = 'hidden';
    /* alpha.130: toasts switch to drawer mode (one at a time,
       over the drawer head, no fades) while a pane is open */
    if(typeof toastDrawerBegin === 'function') toastDrawerBegin();
    /* opening a panel means the player has seen its items: that
       category's 新規 badges clear (the log entry stays), the
       same rule the old tabs applied.
       alpha.158 （あけ決定 2026-12-05): panes with subtabs no
       longer settle everything at the opening — applyShopTab /
       renderSoil settle only the subtab actually shown, and
       the rest waits for its own subtab to be opened. */
    if(key === 'shop') applyShopTab();
    if(key === 'asc'){ clearNews(ASC_NEWS_PREFIXES); renderTree(); }
    if(key === 'bee') clearNewsAt('panel:bee');
    if(key === 'soil'){ renderSoil(true); }
    if(key === 'fruit'){ clearNewsAt('panel:fruit'); renderFruit(true); }
    if(key === 'bird'){ clearNewsAt('panel:bird'); renderBird(true); }
    if(key === 'vine'){ clearNewsAt('panel:vine'); renderVine(true); }
  }
  function closePanelDrawer(){
    if(!panelDrawerEl) return;
    openPanelKey = null;
    syncSubtaskbar(null);
    panelDrawerEl.classList.remove('open');
    panelDrawerEl.setAttribute('aria-hidden', 'true');
    if(panelBackdropEl){ panelBackdropEl.classList.remove('open'); panelBackdropEl.setAttribute('aria-hidden', 'true'); }
    document.querySelectorAll('.task-btn').forEach(function(btn){
      btn.classList.remove('active');
      btn.setAttribute('aria-expanded', 'false');
    });
    var treeSc = $('treeScreen');
    if(!(treeSc && treeSc.classList.contains('open'))) document.body.style.overflow = '';
    /* alpha.130: toasts queued behind the drawer flush back
       through the normal path now that the drawer is closed */
    if(typeof toastDrawerFlush === 'function') toastDrawerFlush();
  }
  document.querySelectorAll('.task-btn').forEach(function(btn){
    btn.addEventListener('click', function(){ openPanel(btn.getAttribute('data-panel')); });
  });
  var panelCloseEl = $('panelDrawerClose');
  if(panelCloseEl) panelCloseEl.addEventListener('click', function(){ closePanelDrawer(); });
  if(panelBackdropEl) panelBackdropEl.addEventListener('click', function(){ closePanelDrawer(); });
  document.addEventListener('keydown', function(e){
    if(e.key === 'Escape' && panelDrawerEl && panelDrawerEl.classList.contains('open')) closePanelDrawer();
  });
  /* the full-screen tree opens from inside the ascension pane:
     hand the screen over to it instead of stacking the drawer */
  var treeOpenEl = $('treeOpen');
  if(treeOpenEl) treeOpenEl.addEventListener('click', function(){ closePanelDrawer(); });

  /* ---- Explanation popup: the (?) buttons and the tappable items
     wired below open the matching help section as a modal, right
     where the player is — no jump to the help tab, so the open
     panel, the active tab and every scroll position survive. The
     popup's text is cloned live from the help tab's own sections,
     so it can never drift from the help page; the gated sections
     keep their spoiler gates because the clone copies whatever the
     help tab itself would show (renderHelp runs first). The wrap
     is the usual .modal-wrap, layered above the
     drawer and the tree screen, so while the popup is up nothing
     behind it can be tapped; closing it hands control straight
     back. Display and navigation only — no numbers, no saves. ---- */
  function stripCloneIds(node){
    if(node.removeAttribute) node.removeAttribute('id');
    Array.prototype.forEach.call(node.children || [], stripCloneIds);
  }
  function openHelpPopup(anchorId){
    var sec = $(anchorId);
    var popup = $('helpPopup');
    if(!sec || !popup) return;
    /* beta.40: renderHelp runs for every section now, not just the
       ceiling/vine — the gates (gateCap/gateL2 fragments, the vine
       cycle word, the ceiling body) live on inline display set by
       renderHelp, and the clone must copy exactly the gated state
       the help tab itself would show. */
    renderHelp(true);
    var titleEl = sec.querySelector('h2');
    $('helpPopupTitle').textContent = titleEl ? titleEl.textContent : 'ヘルプ';
    var body = $('helpPopupBody');
    body.innerHTML = '';
    var catBody = sec.querySelector('.help-cat-body');
    Array.prototype.forEach.call(catBody ? catBody.children : sec.children, function(ch){
      if(ch.tagName === 'H2') return;
      var clone = ch.cloneNode(true);
      stripCloneIds(clone);
      body.appendChild(clone);
    });
    /* beta.40: inside the popup every word starts expanded — the
       same full read the old popup gave when it showed the whole
       section at once. Each word head still toggles in place (the
       delegated accordion listener below covers the clones, and
       the JS-filled ceiling words too). A gated word keeps its
       inline display:none through the clone, so expansion here
       can never unfold a spoiler into view. */
    body.querySelectorAll('.help-word').forEach(function(w){
      w.classList.add('open');
      w.classList.remove('s-open');
      var wh = w.querySelector('.help-word-head');
      if(wh) wh.setAttribute('aria-expanded', 'true');
    });
    /* Help text goes through the same {PlayerName} substitution as
       every other screen (the help tab's own static text is rendered
       from these same sections). */
    body.innerHTML = named(body.innerHTML);
    var modalEl = popup.querySelector('.modal');
    if(modalEl) modalEl.scrollTop = 0;
    openModal('helpPopup');
  }
  function closeHelpPopup(){
    closeModal('helpPopup');
  }
  /* Rows whose explanation already lives in a help section open
     that section's popup when tapped anywhere except their action
     button (the button keeps its own job).
     Purchase-tab rows pass { noRowTap:true } (v3.6.6): their help
     opens ONLY from the section's dedicated (?) button, never from
     a row tap — row taps during a buying spree kept opening the
     explanation by accident, even with the v3.6.1 purchase-area
     guard below, so the row wiring itself is skipped for them.
     Their purchase buttons are untouched and keep their own job. */
  function rowHelpTap(row, btn, anchorId, opts){
    if(!row) return;
    if(opts && opts.noRowTap) return;
    row.classList.add('has-help');
    var bodyEl = row.querySelector('.body');
    if(bodyEl){
      bodyEl.setAttribute('role', 'button');
      bodyEl.setAttribute('tabindex', '0');
      bodyEl.addEventListener('keydown', function(e){
        if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); openHelpPopup(anchorId); }
      });
    }
    /* Purchase-area taps must never open this popup (v3.6.1).
       The old guard only recognised a tap whose event target sat
       inside the button — but a tap that means "buy" often is not
       one: a button that just turned disabled (dew ran short
       mid-spree) swallows its own click, so the tap lands on the
       row itself; a press that slips a few px off the button, or
       starts on it while a refresh shifts it (the 強化後 line
       toggling underneath), has its click retargeted to the row
       the same way. Every one of those opened the explanation
       instead of buying, even on a plain tap. So the row now
       remembers where the press began, and the click is tested
       three ways — its target chain, its landing point, and the
       press that produced it — against the button and a small
       margin around it (the slip zone: the row's gap and edge).
       A purchase-area tap is swallowed here; the button's own
       click handler is untouched, so buying works exactly as
       before. Taps on the text body still open the popup, as
       does the dedicated (?) button. (Purchase-tab rows no
       longer reach this wiring at all — see noRowTap above.) */
    var pressBtnAt = 0, pressBtnNear = false;
    function hitsBtn(t){
      while(t && t !== row){ if(btn && t === btn) return true; t = t.parentNode; }
      return false;
    }
    function nearBtn(x, y){
      if(!btn || typeof x !== 'number' || typeof y !== 'number') return false;
      var r = btn.getBoundingClientRect();
      if(!r.width && !r.height) return false;
      var m = 16;
      return x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m;
    }
    if(btn){
      row.addEventListener('pointerdown', function(e){
        pressBtnAt = Date.now();
        pressBtnNear = hitsBtn(e.target) || nearBtn(e.clientX, e.clientY);
      });
    }
    row.addEventListener('click', function(e){
      var fromBtn = hitsBtn(e.target) || nearBtn(e.clientX, e.clientY) ||
        (pressBtnNear && (Date.now() - pressBtnAt) < 1500);
      pressBtnNear = false;
      if(fromBtn) return;
      openHelpPopup(anchorId);
    });
  }
  document.querySelectorAll('.helpbtn').forEach(function(b){
    b.addEventListener('click', function(e){
      e.stopPropagation();
      openHelpPopup(b.getAttribute('data-help'));
    });
  });
  /* beta.40: help accordion toggles. One delegated listener, so
     the words renderHelp fills into the ceiling section later and
     the clones inside the explanation popup toggle exactly like
     the static ones. Toggling only flips the .open class and
     aria-expanded — the state lives in the live DOM alone and is
     never written to the save. A gated element's inline
     display:none is untouched by this, so a spoiler stays hidden
     no matter which classes its word or section carries. */
  document.addEventListener('click', function(e){
    var t = e.target;
    if(!t || !t.closest) return;
    var catHead = t.closest('.help-cat-head');
    if(catHead){
      var sec = catHead.closest('.helpsec');
      if(sec) catHead.setAttribute('aria-expanded', sec.classList.toggle('open') ? 'true' : 'false');
      return;
    }
    var wordHead = t.closest('.help-word-head');
    if(wordHead){
      var w = wordHead.closest('.help-word');
      if(w) wordHead.setAttribute('aria-expanded', w.classList.toggle('open') ? 'true' : 'false');
    }
  });
  var helpPopupEl = $('helpPopup');
  if(helpPopupEl){
    $('helpPopupClose').addEventListener('click', closeHelpPopup);
    helpPopupEl.addEventListener('click', function(ev){ if(ev.target === helpPopupEl) closeHelpPopup(); });
  }
  /* Escape closes the popup before the drawer underneath sees it
     (capture phase, so the drawer's own Escape handler never runs
     while a popup is up). */
  document.addEventListener('keydown', function(e){
    if(e.key === 'Escape' && helpPopupEl && helpPopupEl.classList.contains('open')){
      e.stopPropagation();
      closeHelpPopup();
    }
  }, true);
  /* HUD stat tiles that have a matching help section (the layered
     systems: 受粉した花・土壌の深さ・さえずりの蓄積） open its
     popup. The plain resource tiles have no help text of their own
     and stay display-only. */
  document.querySelectorAll('.stat[data-help]').forEach(function(t){
    t.addEventListener('click', function(){ openHelpPopup(t.getAttribute('data-help')); });
    t.addEventListener('keydown', function(e){
      if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); openHelpPopup(t.getAttribute('data-help')); }
    });
  });
  /* Achievement rows and the received-blessings list hold no
     buttons of their own, so a tap anywhere on them opens the
     matching section's popup. */
  var achListEl = $('achList');
  if(achListEl) achListEl.addEventListener('click', function(){ openHelpPopup('help-ach'); });

  /* alpha.157: home-screen card folding. The achievements card
     and the wiki page's cards carry data-foldcard; a small
     toggle in the card's h2 collapses the card body. The state
     lives in this closure only — never in the save, never in
     localStorage — and every card starts open, so a reload
     always lands on the full home screen. */
  var cardClosed = {};
  document.querySelectorAll('[data-foldcard]').forEach(function(card){
    var h2 = card.querySelector('h2');
    if(!h2) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'foldbtn';
    btn.textContent = '▼';
    btn.setAttribute('aria-expanded', 'true');
    btn.setAttribute('aria-label', 'カードを折り畳む');
    btn.addEventListener('click', function(){
      var closed = !cardClosed[card.id];
      cardClosed[card.id] = closed;
      card.classList.toggle('card-closed', closed);
      btn.textContent = closed ? '▶' : '▼';
      btn.setAttribute('aria-expanded', closed ? 'false' : 'true');
    });
    h2.appendChild(btn);
  });

  /* ---- Help search: the wiki's pattern — one input, the sections
     filtered by whether their text contains the keyword, and an
     empty state when nothing matches. ---- */
  function applyHelpFilter(){
    var input = $('helpSearch');
    var q = input ? input.value.trim() : '';
    var any = false;
    document.querySelectorAll('#page-help .helpsec').forEach(function(sec){
      var ok = !q || sec.textContent.indexOf(q) !== -1;
      sec.style.display = ok ? '' : 'none';
      if(ok) any = true;
      /* beta.40: while a term is present, a matching category is
         shown expanded and, inside it, every word whose text
         contains the term is shown expanded — via the search-only
         .s-open class, kept apart from the player's own .open
         toggles. Clearing the term strips .s-open everywhere and
         the player's own open state returns exactly as it was.
         Gated elements keep renderHelp's inline display:none,
         which wins over .s-open, so a search can never unfold a
         spoiler either. */
      sec.classList.toggle('s-open', !!q && ok);
      sec.querySelectorAll('.help-word').forEach(function(w){
        w.classList.toggle('s-open', !!q && ok && w.textContent.indexOf(q) !== -1);
      });
    });
    var empty = $('helpSearchEmpty');
    if(empty){
      empty.style.display = (q && !any) ? '' : 'none';
      var term = $('helpSearchTerm');
      if(term) term.textContent = q;
    }
  }
  (function initHelpSearch(){
    var s = $('helpSearch');
    if(s) s.addEventListener('input', applyHelpFilter);
  })();
  var newsClearBtn = $('newsClearBtn');
  if(newsClearBtn) newsClearBtn.addEventListener('click', function(){
    ensureNews();
    state.news = {};
    renderNewsBadges();
    refresh();
    saveGame(true);
  });
  var fruitBoxEl = $('fruitBox');
  if(fruitBoxEl) fruitBoxEl.addEventListener('click', function(){ clearNewsAt('fruitbox'); });

