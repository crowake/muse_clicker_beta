"use strict";
  /* ================= toast & lines ================= */
  /* beta.65: every toast KIND has its own switch in the
     notification settings (the dedicated modal in the settings
     tab). NOTIFY_TYPES is the single registry: the settings key
     (a SETTINGS_SCHEMA boolean in 06-state.js), the family the
     modal groups it under, and its label / description. A gated
     toast passes its key as toast()'s second argument and the
     gate itself lives HERE, in toast(), plus the two older
     choke points (notifyNew / announceUnlock below and the
     vine2 batch in 27-vine2.js for quest / find) — call sites
     never test a setting themselves. A toast raised WITHOUT a
     key is never gated: the save warnings (07-save-load) and
     the boot recovery notices (39-init) are warnings, not
     notifications, and no switch may silence them. Switches
     read with questNotify's contract — anything but literal
     false is ON — so a missing or broken value fails ON.
     questNotify is the family's first member: it predates the
     registry and keeps its key, so its stored value simply
     becomes the quest switch in the modal. */
  var NOTIFY_TYPES = [
    { key:'ntNews',         group:'発見と解放', label:'新しい要素の発見', desc:'新しい要素が現れたときの通知。バッジと発見の記録は、通知を切っても残るわ。' },
    { key:'ntAch',          group:'発見と解放', label:'実績の解放', desc:'実績を解放したときの通知。' },
    { key:'ntTree',         group:'発見と解放', label:'ツリーの解放', desc:'ツリーのノードを解放したときの通知。' },
    { key:'ntMilestone',    group:'発見と解放', label:'大きな節目', desc:'限界突破や原初回帰みたいな、一度きりの大きな節目の通知。' },
    { key:'questNotify',    group:'クエストと発掘', label:'クエスト達成', desc:'クエストを達成したときの通知。報酬はそのまま入るわ。' },
    { key:'ntFind',         group:'クエストと発掘', label:'発掘の発見', desc:'発掘で物が見つかったときの通知。深く掘っているとひっきりなしに出るから、煩いときはこれだけ切るのがおすすめ。' },
    { key:'ntEvent',        group:'出来事', label:'ランダムイベント', desc:'森でランダムイベントが起きたときの通知。' },
    { key:'ntVineEvent',    group:'出来事', label:'蔦の出来事', desc:'巡る蔦の出来事（時限バフなど）が起きたときの通知。' },
    { key:'ntHarvest',      group:'園の営み', label:'株の実り完了', desc:'株が実りを終えて種が戻ってきたときの通知。' },
    { key:'ntBootReturn',   group:'園の営み', label:'起動時の株の返却', desc:'留守の間に実りを終えた株の、起動時の返却通知。' },
    { key:'ntAscend',       group:'園の営み', label:'転輪の結果', desc:'自然転輪の完了と、転輪後の自動植え直しの通知。' },
    { key:'ntSwarm',        group:'園の営み', label:'分蜂', desc:'分蜂が起きて新しい分野が開けたときの通知。' },
    { key:'ntBirdFallback', group:'園の営み', label:'鳥の仕事の振り替え', desc:'指定した特化型を持っていなくて、鳥の仕事が基本型に振り替わったときの通知。' },
    { key:'ntShop',         group:'操作の結果', label:'恵みの購入', desc:'恵みを受けたときの通知。' },
    { key:'ntTreeBulk',     group:'操作の結果', label:'ツリーの一括解放', desc:'前提込みでツリーをまとめて解放したときの通知。' },
    { key:'ntBeeOp',        group:'操作の結果', label:'蜂の操作', desc:'巣箱を増やしたときや、蜂蜜を捧げたときの通知。' },
    { key:'ntFruitHarvest', group:'操作の結果', label:'果実の収穫', desc:'果実を収穫したときの通知。' },
    { key:'ntFruitPlant',   group:'操作の結果', label:'果実の植付・間引き', desc:'種を植えたときや、株を間引いたときの通知。' },
    { key:'ntBirdOp',       group:'操作の結果', label:'鳥の改良・設定', desc:'鳥の品種改良や、仕事の設定を変えたときの通知。' },
    { key:'ntDigOp',        group:'操作の結果', label:'発掘の操作', desc:'発掘物の装備・分解・保護・リロールなどの操作への通知。' },
    { key:'ntSkill',        group:'操作の結果', label:'スキル取得', desc:'蔦のスキルを取ったときの通知。' }
  ];
  function notifyOn(key){
    if(typeof state === 'undefined' || !state || !state.settings) return true;
    return state.settings[key] !== false;
  }
  /* beta.69: the forced-ascension presentation's silence （沈黙）.
     While the presentation is on screen (capSilenceBegin/End in
     17-ceiling.js), Muse says nothing and no notification lands:
     ordinary say() lines are dropped (ambient by nature — nothing
     is owed), while sayPriority() lines and TYPED toasts are
     queued and flushed in order when the presentation closes, so
     the ascension's own result still reaches the player — after
     the dark moment, not during it. Untyped toasts are the
     warning channel (save failures, boot recovery) and are never
     silenced, matching the beta.65 rule that warnings are not
     notifications. fanfare() reads the same flag in
     10-presentation.js and defers to the flush. */
  var capSilenceOn = false;
  var capSilenceQueue = [];
  var capFanfareQueued = false;
  function capSilenceBegin(){ capSilenceOn = true; }
  function capSilenceEnd(){
    capSilenceOn = false;
    var q = capSilenceQueue; capSilenceQueue = [];
    q.forEach(function(item){
      if(item.kind === 'say') sayPriority(item.text);
      else toast(item.html, item.type, item.fb);
    });
    if(capFanfareQueued){ capFanfareQueued = false; fanfare(); }
  }
  /* alpha.140: the display duration is a slider value
     (500..10000 ms), read here with the same contract the
     loader's range fix applies: a non-number falls back to
     the 3400 default, an out-of-range number clamps, and
     an in-range value — including the choice era's
     1500 / 3400 / 6000 / 10000 — is used exactly as stored. */
  function toastMsOf(st){
    var ms = st ? Number(st.toastMs) : NaN;
    if(!isFinite(ms)) return 3400;
    if(ms < 500) return 500;
    if(ms > 10000) return 10000;
    return ms;
  }
  /* A toast dismisses itself after settings.toastMs, or at once
     when tapped (the stack itself stays pointer-events:none, so
     only an actual toast swallows the tap). settings.toastLines
     clamps long texts; settings.toastPos moves the whole stack
     via applyToastPos(). At most three toasts show at once. */
  function toast(html, type, fb){
    /* beta.69: typed toasts queue behind the cap presentation's
       silence; untyped (warning) toasts are never held */
    if(capSilenceOn && type){ capSilenceQueue.push({ kind:'toast', html:html, type:type, fb:!!fb }); return; }
    if(type && !notifyOn(type)) return;
    /* alpha.130: while the panel drawer is open, toasts take
       the drawer path below — the normal stack would lie over
       the drawer's own text and blend with it while fading */
    /* alpha.140: the drawer mute setting drops TYPED toasts
       while a pane is open. It is a display drop, not a
       hold: nothing is queued, so closing the pane cannot
       flood out what was suppressed. The event itself is
       not lost — notifyNew / announceUnlock have already
       written their news-log entry and badges before the
       toast is raised, and the per-type nt* gate above is
       an independent axis (a type can be off everywhere, or
       on everywhere but muted only behind a pane). Untyped
       toasts are the warning channel (beta.65) and are
       never muted. */
    if(toastDrawerOpen()){
      if(type && toastDrawerMuted()) return;
      drawerToastPush(html, type, fb); return;
    }
    var box = $('toasts');
    var t = document.createElement('div');
    t.className = 'toast'; t.innerHTML = named(html);
    t.__html = html; t.__type = type; t.__fb = !!fb;
    var st = (typeof state !== 'undefined' && state && state.settings) ? state.settings : null;
    var lines = st ? (Number(st.toastLines) || 0) : 0;
    if(lines > 0){
      t.style.display = '-webkit-box';
      t.style.setProperty('-webkit-box-orient', 'vertical');
      t.style.setProperty('-webkit-line-clamp', String(lines));
      t.style.overflow = 'hidden';
    }
    var dismiss = function(){
      if(t.__gone) return;
      t.__gone = true;
      if(t.__timer) clearTimeout(t.__timer);
      t.style.opacity = '0'; t.style.transition = 'opacity .4s';
      setTimeout(function(){ t.remove(); }, 420);
    };
    t.addEventListener('click', dismiss);
    box.appendChild(t);
    t.__timer = setTimeout(dismiss, toastMsOf(st));
    /* alpha.214: over the cap, the oldest NON-feedback toast
       leaves first — a refusal answering the player's own tap
       must not be washed out by a burst of ambient notices.
       Only when every toast on show is feedback does the
       oldest of those leave (the cap of three is unchanged). */
    while(box.children.length > 3){
      var victim = null;
      for(var ci = 0; ci < box.children.length; ci++){ if(!box.children[ci].__fb){ victim = box.children[ci]; break; } }
      (victim || box.firstChild).remove();
    }
  }
  /* ---------- alpha.130: drawer toast mode ----------
     The toast stack rides above the panel drawer (z-index 140
     against the drawer's 90). With the toast position at the
     top it lands squarely on the drawer head and the first
     lines of the pane body, and every toast fades in (.3s) and
     out (.4s) — at the shortest duration setting that is
     nearly half its life spent translucent, so with a steady
     stream of dig / quest toasts the pane text and the toast
     text blend into unreadable double print (Ake's
     screenshots, production v3.13.0). While the drawer is
     open, toasts therefore show ONE at a time, pinned over
     the drawer head — the one band of the drawer that carries
     no body text — fully opaque: no fade in, no fade out.
     The rest queue (newest 4 kept, oldest dropped; the news
     log and badges still record every event) and step forward
     as each one ends. Untyped warning toasts preempt, as they
     do everywhere. Opening the drawer adopts any toasts
     already on screen into the queue; closing it flushes what
     remains back through the normal path. With no drawer
     open, nothing about toast display changes. The queue is
     display state only — nothing here touches the save.
     alpha.140: two changes to this mode. (1) The stack no
     longer pins to the drawer head: the toastPos setting's
     band decides in drawer mode too (see .over-drawer in
     08-overlays.css) — what keeps the pane readable is the
     rendering (one at a time, fully opaque, no fades), not
     the geography, and applyToastPos() moves even the toast
     currently on show, so the setting answers at once.
     (2) The toastDrawerMute setting (06-state.js) can
     suppress drawer toasts entirely; see the gate in
     toast() above. */
  var drawerToastQueue = [];
  var drawerToastEl = null;
  var drawerToastTimer = 0;
  function toastDrawerOpen(){
    var d = $('panelDrawer');
    return !!(d && d.classList.contains('open'));
  }
  /* alpha.140: the drawer mute reads === true, so only an
     explicit ON in the settings mutes anything (schema in
     06-state.js). */
  function toastDrawerMuted(){
    return (typeof state !== 'undefined' && state && state.settings && state.settings.toastDrawerMute === true);
  }
  /* Called when the mute setting is switched ON: whatever
     the drawer is showing or holding is display state, and
     the setting means "no toasts while a pane is open" from
     this moment on, so it goes now instead of timing out.
     Switching OFF needs no counterpart — later toasts take
     the drawer path as usual. */
  function toastDrawerMuteApply(){
    if(!toastDrawerMuted()) return;
    if(drawerToastTimer){ clearTimeout(drawerToastTimer); drawerToastTimer = 0; }
    if(drawerToastEl){ drawerToastEl.remove(); drawerToastEl = null; }
    drawerToastQueue = [];
    syncDrawerToastBox();
  }
  function syncDrawerToastBox(){
    var box = $('toasts');
    if(box && !drawerToastEl && !drawerToastQueue.length) box.classList.remove('over-drawer');
  }
  function showDrawerToast(html, type, fb){
    var box = $('toasts');
    if(!box) return;
    box.classList.add('over-drawer');
    var t = document.createElement('div');
    t.className = 'toast drawer-toast'; t.innerHTML = named(html);
    t.__html = html; t.__type = type; t.__drawer = true; t.__fb = !!fb;
    var st = (typeof state !== 'undefined' && state && state.settings) ? state.settings : null;
    var lines = st ? (Number(st.toastLines) || 0) : 0;
    if(lines > 0){
      t.style.display = '-webkit-box';
      t.style.setProperty('-webkit-box-orient', 'vertical');
      t.style.setProperty('-webkit-line-clamp', String(lines));
      t.style.overflow = 'hidden';
    }
    t.addEventListener('click', function(){ dismissDrawerToast(); });
    box.appendChild(t);
    drawerToastEl = t;
    drawerToastTimer = setTimeout(dismissDrawerToast, toastMsOf(st));
  }
  function dismissDrawerToast(){
    if(drawerToastTimer){ clearTimeout(drawerToastTimer); drawerToastTimer = 0; }
    if(drawerToastEl){ drawerToastEl.remove(); drawerToastEl = null; }
    if(toastDrawerOpen()){
      var next = drawerToastQueue.shift();
      if(next){ showDrawerToast(next.html, next.type, next.fb); return; }
    }
    syncDrawerToastBox();
  }
  function drawerToastPush(html, type, fb){
    if(!type){
      /* warnings preempt the queue's current toast */
      if(drawerToastTimer){ clearTimeout(drawerToastTimer); drawerToastTimer = 0; }
      if(drawerToastEl){ drawerToastEl.remove(); drawerToastEl = null; }
      showDrawerToast(html, type);
      return;
    }
    fb = !!fb;
    /* alpha.214: feedback toasts (fb — a refusal or shortfall
       answering the player's own tap) are exempt from the
       queue's drop-oldest cap. During a vine-quest chain the
       queue is refilled every tick, and the shop's refusal
       ("何かが足りなくて手が届かない…") was shifted out
       before its turn ever came — at best it waited five
       display durations. A feedback toast instead waits at
       the head of the queue: behind feedback already waiting
       (FIFO among themselves), ahead of every ordinary
       notice, and the same text never stacks twice (neither
       on show nor queued). The ordinary side keeps its own
       cap of four, counted without the feedback entries. */
    if(fb){
      if(drawerToastEl && drawerToastEl.__fb && drawerToastEl.__html === html) return;
      for(var di = 0; di < drawerToastQueue.length; di++){
        if(drawerToastQueue[di].fb && drawerToastQueue[di].html === html) return;
      }
    }
    if(!drawerToastEl){ showDrawerToast(html, type, fb); return; }
    if(fb){
      var at = 0;
      while(at < drawerToastQueue.length && drawerToastQueue[at].fb) at++;
      drawerToastQueue.splice(at, 0, { html: html, type: type, fb: true });
      return;
    }
    drawerToastQueue.push({ html: html, type: type, fb: false });
    var envLeft = 4, kept = [];
    for(var qi = drawerToastQueue.length - 1; qi >= 0; qi--){
      var qe = drawerToastQueue[qi];
      if(qe.fb){ kept.unshift(qe); continue; }
      if(envLeft > 0){ envLeft--; kept.unshift(qe); }
    }
    drawerToastQueue = kept;
  }
  /* called from openPanel() once the drawer carries .open:
     toasts already on screen move into the drawer queue, in
     order, ahead of anything queued behind them */
  function toastDrawerBegin(){
    var box = $('toasts');
    if(!box) return;
    var adopted = [];
    box.querySelectorAll('.toast:not(.drawer-toast)').forEach(function(t){
      if(t.__timer) clearTimeout(t.__timer);
      adopted.push({ html: t.__html != null ? t.__html : t.innerHTML, type: t.__type, fb: !!t.__fb });
      t.remove();
    });
    /* alpha.140: under the drawer mute the adopted toasts
       are dropped with the rest of the drawer display
       instead of being queued into it */
    if(adopted.length && !toastDrawerMuted()){
      /* alpha.214: the merge keeps the queue's feedback-first
         order — a stable partition, so arrival order survives
         inside each side */
      var merged = adopted.concat(drawerToastQueue);
      drawerToastQueue = merged.filter(function(e){ return e.fb; }).concat(merged.filter(function(e){ return !e.fb; }));
    }
    if(!drawerToastEl && drawerToastQueue.length){
      var next = drawerToastQueue.shift();
      showDrawerToast(next.html, next.type, next.fb);
    }
    syncDrawerToastBox();
  }
  /* called from closePanelDrawer() once .open is gone: the
     toast on show and everything queued behind it re-enter
     through the normal path, in order */
  function toastDrawerFlush(){
    var pending = [];
    if(drawerToastEl) pending.push({ html: drawerToastEl.__html, type: drawerToastEl.__type, fb: !!drawerToastEl.__fb });
    pending = pending.concat(drawerToastQueue);
    if(drawerToastTimer){ clearTimeout(drawerToastTimer); drawerToastTimer = 0; }
    if(drawerToastEl){ drawerToastEl.remove(); drawerToastEl = null; }
    drawerToastQueue = [];
    var box = $('toasts');
    if(box) box.classList.remove('over-drawer');
    pending.forEach(function(item){ toast(item.html, item.type, item.fb); });
  }
  function applyToastPos(){
    var box = $('toasts');
    if(!box) return;
    var pos = (typeof state !== 'undefined' && state && state.settings) ? state.settings.toastPos : 'bottom';
    box.classList.toggle('pos-top', pos === 'top');
    box.classList.toggle('pos-center', pos === 'center');
  }

  /* ================= new-element notices =================
     A discovery is announced three ways at once: the toast (which
     fades), a persistent 新規 badge on the item itself and a count
     badge on its tab (which stay until the player looks), and an
     entry in the 発見の記録 log in the stats tab (which stays for
     good). state.newsSeen remembers every key ever announced, so a
     per-run element that returns after an ascension is announced
     only the first time it ever appears. */
  function ensureNews(){
    if(!state.news) state.news = {};
    if(!state.newsSeen) state.newsSeen = {};
    if(!state.newsLog) state.newsLog = [];
  }
  function notifyNew(key, label){
    ensureNews();
    if(state.newsSeen[key]) return;
    state.newsSeen[key] = 1;
    state.news[key] = label;
    state.newsLog.unshift({ label: label, at: Date.now() });
    if(state.newsLog.length > 40) state.newsLog.length = 40;
    /* beta.65: only the toast is gated — the badge and the
       発見の記録 entry above are a separate axis and stay. */
    toast('新しい要素 <b>' + label + '</b> が現れたわ', 'ntNews');
    renderNewsBadges();
  }
  /* Unlock announcements share one wording, assembled only here.
     Unlike a discovery (notifyNew), an unlock registers no badge
     and no log entry — it has always been toast-only, and stays so. */
  function announceUnlock(kind, name, bonusTxt){
    if(kind === 'ach') toast('実績解放 <b>' + name + '</b>（' + bonusTxt + '）', 'ntAch');
    else toast('ツリー解放 <b>' + name + '</b>', 'ntTree');
  }
  /* β verification hook (same pattern as window.__VINE2__):
     lets the headless harness read the registry and fire typed
     toasts through the real gate. */
  window.__NOTIFY__ = {
    types: NOTIFY_TYPES,
    on: notifyOn,
    toast: toast,
    notifyNew: notifyNew,
    announceUnlock: announceUnlock,
    /* alpha.140: the drawer-mode surface, for the harness:
       whether the mute reads ON, the apply hook the settings
       toggle calls, and the drawer's live display state */
    drawerMuted: toastDrawerMuted,
    muteApply: toastDrawerMuteApply,
    drawerState: function(){
      var box = $('toasts');
      return {
        open: toastDrawerOpen(),
        showing: !!drawerToastEl,
        queued: drawerToastQueue.length,
        fbQueued: drawerToastQueue.filter(function(e){ return e.fb; }).length,
        fbShowing: !!(drawerToastEl && drawerToastEl.__fb),
        overDrawer: !!(box && box.classList.contains('over-drawer'))
      };
    },
    state: function(){ return state; }
  };
  /* 新しいキー系統はここに1行足す。所属タブ（shop/asc）・消去ポイント
     （clear）・旧セーブ既読化の seed を1行に揃えることで、消去先のない
     キーは定義時点で生まれない。タブの集合と消去ポイントの解決は
     この表から生成する。
     alpha.158: a row may instead carry sub ('pane:tab') — its
     keys live under one subtab of a PANEL_SUBTABS pane and
     clear when THAT subtab is shown, not when the pane opens
     （あけ決定 2026-12-05：サブタブ配下の通知はそのサブタブを
     開いた時に消え、第1段のメインタブは配下の合計を出す）。
     The pane's own code calls clearNewsSubtab from its apply
     path; the taskbar button shows the pane's sum. Rows whose
     content moved into drawer panes with the subtab flights
     (bee / soil / bird / vine / fruit) no longer count into
     the shop tab's badge — each pane's button carries its
     own sum now. */
  var NEWS_REGISTRY = [
    { p: 'once:', shop: true, sub: 'shop:once', seed: function(){ var ks = []; ONCE.forEach(function(def){ if(state.once[def.id] || onceIsVisible(def)) ks.push('once:' + def.id); }); return ks; } },
    { p: 'ms:', shop: true, sub: 'shop:once', seed: function(){ var ks = []; MILESTONES.forEach(function(def){ if(state.ms[def.id] || state.lv[def.upg] >= def.need) ks.push('ms:' + def.id); }); return ks; } },
    { p: 'upg:', shop: true, sub: 'shop:upg', seed: function(){ var ks = []; UPGRADES.forEach(function(def){ if(def.late && state.tree.root) ks.push('upg:' + def.id); }); return ks; } },
    { p: 'bulk', shop: true, sub: 'shop:upg', seed: function(){ return bulkUnlocked() ? ['bulk'] : []; } },
    { p: 'oncebulk', shop: true, sub: 'shop:once', seed: function(){ return state.ach.asc_t5 ? ['oncebulk'] : []; } },
    { p: 'hivebulk', clear: ['panel:bee'], seed: function(){ return state.ach.hive_t1000 ? ['hivebulk'] : []; } },
    { p: 'digfollow', sub: 'soil:dig', seed: function(){ return state.ach.dig_t100 ? ['digfollow'] : []; } },
    { p: 'capbreak:', shop: true, sub: 'shop:once', seed: function(){ var ks = []; if(state.ach.reach_t17) ks.push('capbreak:1'); if(state.ach.reach_t50) ks.push('capbreak:2'); if(state.ach.reach_t125) ks.push('capbreak:3'); return ks; } },
    { p: 'bee', clear: ['panel:bee', 'card:bee'], seed: function(){ var ks = []; if(state.bee && state.bee.fields) BEE_FIELDS.forEach(function(f){ if(state.bee.fields[f.id]) ks.push('bee:' + f.id); }); return ks; } },
    /* alpha.196: the queen's news lives under the 女王 subtab
       and clears only when that subtab is shown (the alpha.158
       rule). The key deliberately does NOT start with 'bee', so
       the main side's panel:bee / card:bee clearing can never
       swallow it */
    { p: 'queen', sub: 'bee:queen', seed: function(){ return (state.bee && state.bee.queen) ? ['queen'] : []; } },
    { p: 'soil', sub: 'soil:soil', seed: function(){ return soilUnlocked() ? ['soil'] : []; } },
    { p: 'bird', clear: ['panel:bird', 'card:bird'], seed: function(){ var ks = []; if(birdUnlocked()) ks.push('bird'); if(state.bird && bnCmp(state.bird.carried || BN_ZERO, bnFromNumber(1)) >= 0) ks.push('bird:grove'); return ks; } },
    { p: 'vine', clear: ['panel:vine', 'card:vine'], seed: function(){ return vineUnlocked() ? ['vine'] : []; } },
    { p: 'fruit', clear: ['panel:fruit', 'fruitbox'], seed: function(){ return fruitUnlocked() ? ['fruit'] : []; } },
    { p: 'plot:', sub: 'fruit:plots', seed: function(){ var ks = []; if(state.ach.reach_t125) ks.push('plot:reach_t125'); if(state.ach.reach_t175) ks.push('plot:reach_t175'); if(state.ach.reach_t225) ks.push('plot:reach_t225'); return ks; } },
    { p: 'tree:', asc: true, clear: ['tree'], seed: function(){ var ks = []; ['fr_garden', 'so_home', 'bd_home', 'vn_home'].forEach(function(id){ if(TREE[id] && nodeRevealed(TREE[id])) ks.push('tree:' + id); }); return ks; } },
    { p: 'ceil:', asc: true, seed: function(){ var ks = []; if(capRevealed()) CEILTREE.forEach(function(n){ if(n.reveal(state)) ks.push('ceil:' + n.id); }); return ks; } },
    { p: 'mys:', asc: true, seed: function(){ return capRevealed() ? ['mys:card'] : []; } },
    { p: 'ptree:', clear: ['ptree'], seed: function(){ return ptreeDiscovered() ? ['ptree:card'] : []; } }
  ];
  var SHOP_NEWS_PREFIXES = NEWS_REGISTRY.filter(function(r){ return r.shop; }).map(function(r){ return r.p; });
  var ASC_NEWS_PREFIXES = NEWS_REGISTRY.filter(function(r){ return r.asc; }).map(function(r){ return r.p; });
  function newsPrefixesFor(point){
    var out = [];
    NEWS_REGISTRY.forEach(function(r){ if(r.clear && r.clear.indexOf(point) >= 0) out.push(r.p); });
    return out;
  }
  function clearNewsAt(point){ clearNews(newsPrefixesFor(point)); }
  /* alpha.158: the subtab clearing route — prefixes whose
     registry row names this subtab ('pane:tab'). The pane's
     apply path calls clearNewsSubtab for the subtab it has
     just shown, so a subtab's news survives the pane opening
     on a different subtab and clears exactly when its own
     subtab is opened. */
  function newsPrefixesForSubtab(sub){
    var out = [];
    NEWS_REGISTRY.forEach(function(r){ if(r.sub === sub) out.push(r.p); });
    return out;
  }
  function newsCountForSubtab(sub){ return newsCountBy(newsPrefixesForSubtab(sub)); }
  function clearNewsSubtab(sub){ return clearNews(newsPrefixesForSubtab(sub)); }
  function newsCountBy(prefixes){
    ensureNews();
    var n = 0;
    for(var k in state.news){
      for(var i = 0; i < prefixes.length; i++){
        if(k.indexOf(prefixes[i]) === 0){ n++; break; }
      }
    }
    return n;
  }
  function setNewsCnt(id, n){
    var el = $(id);
    if(!el) return;
    if(el.getAttribute('data-n') === String(n)) return;
    el.setAttribute('data-n', String(n));
    el.textContent = n > 0 ? ('新規 ' + n) : '';
    el.classList.toggle('on', n > 0);
  }
  function renderNewsBadges(){
    ensureNews();
    setNewsCnt('newsCntShop', newsCountBy(SHOP_NEWS_PREFIXES));
    setNewsCnt('newsCntAsc', newsCountBy(ASC_NEWS_PREFIXES));
    /* alpha.158: per-subtab markers and per-pane sums. The
       shop count above is now exactly the sum of its two
       subtabs (the only rows still flagged shop); each
       subtab button carries its own count; and the bee /
       fruit / bird / vine task buttons carry their pane's
       sum (their rows used to inflate the shop count). The
       soil pane's sum stays the soilTabNew tag (driven in
       renderDig, where the dig marker lives); the dig
       subtab's count folds the device-local dig marker in
       as one item, like the tag does. */
    setNewsCnt('newsCntShopUpg', newsCountForSubtab('shop:upg'));
    setNewsCnt('newsCntShopOnce', newsCountForSubtab('shop:once'));
    setNewsCnt('newsCntSoilSoil', newsCountForSubtab('soil:soil'));
    var digCnt = newsCountForSubtab('soil:dig');
    if(typeof digUnseen === 'function' && digUnseen()) digCnt += 1;
    setNewsCnt('newsCntSoilDig', digCnt);
    setNewsCnt('newsCntFruitPlots', newsCountForSubtab('fruit:plots'));
    setNewsCnt('newsCntBee', newsCountBy(['bee', 'hivebulk', 'queen']));
    setNewsCnt('newsCntBeeQueen', newsCountForSubtab('bee:queen'));
    setNewsCnt('newsCntBird', newsCountBy(['bird']));
    setNewsCnt('newsCntVine', newsCountBy(['vine']));
    setNewsCnt('newsCntFruit', newsCountBy(['fruit', 'plot:']));
    var total = 0;
    for(var k in state.news) total++;
    setNewsCnt('newsCntStats', total);
    var fn = $('fruitNew');
    if(fn) fn.style.display = state.news['fruit'] ? '' : 'none';
  }
  function clearNews(prefixes){
    ensureNews();
    var changed = false;
    for(var k in state.news){
      for(var i = 0; i < prefixes.length; i++){
        if(k.indexOf(prefixes[i]) === 0){ delete state.news[k]; changed = true; break; }
      }
    }
    if(changed) renderNewsBadges();
    return changed;
  }
  function renderNewsLog(){
    var ul = $('newsLogList');
    if(!ul) return;
    ensureNews();
    var sig = state.newsLog.length + '|' + (state.newsLog[0] ? state.newsLog[0].at : 0) + '|' + (state.newsLog[0] ? state.newsLog[0].label : '');
    if(ul.getAttribute('data-sig') === sig) return;
    ul.setAttribute('data-sig', sig);
    ul.innerHTML = '';
    if(!state.newsLog.length){
      var li0 = document.createElement('li');
      li0.textContent = 'まだ記録はないわ。新しい要素が現れると、ここに残るの。';
      ul.appendChild(li0);
      return;
    }
    state.newsLog.forEach(function(en){
      var li = document.createElement('li');
      var b = document.createElement('b');
      b.textContent = named(en.label);
      li.appendChild(b);
      var sp = document.createElement('span');
      sp.className = 'ntime';
      var d = new Date(en.at);
      sp.textContent = d.toLocaleDateString('ja-JP') + ' ' + d.toLocaleTimeString('ja-JP', { hour:'2-digit', minute:'2-digit' });
      li.appendChild(sp);
      ul.appendChild(li);
    });
  }
  /* Returning forests (saves from before the notice system) get
     their already-visible elements marked as seen, silently — no
     flood of stale "new" badges on the first load. */
  function seedNewsSeen(){
    ensureNews();
    NEWS_REGISTRY.forEach(function(row){
      row.seed().forEach(function(k){ state.newsSeen[k] = 1; });
    });
  }
  function playerName(){ return (state.settings.playerName || 'あなた'); }
  /* Every player-facing line refers to the player with the token
     {PlayerName}; named() swaps in the player's chosen name (default
     あなた) at render time. This is the ONE substitution mechanism:
     say()/sayPriority(), toast(), the story modal, the help popup,
     achievements, the wiki, stats and every other render path route
     their text through named() (directly, or via a sink that applies
     it), so no screen can leak the raw token — or the legacy
     placeholder あけ, which named() still accepts so text stored by
     older builds renders the same way. */
  function named(t){ return String(t).split('{PlayerName}').join(playerName()).split('あけ').join(playerName()); }
  function escapeHtml(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  var lastSayAt = 0;
  /* Priority hold for trigger lines （トリガー系セリフの優先保持）:
     a line shown through sayPriority() — layer unlocks, stage and
     achievement milestones, ascension / cap lines, progress-zone
     advances — holds the bubble for SAY_PRIORITY_HOLD_MS. While
     the hold lasts, ordinary say() lines (tap lines, ambient
     rotation, action feedback) are dropped instead of overwriting
     it, so a milestone line can no longer be washed away by tap
     spam before it is read. A new priority line always replaces
     the held one and restarts the hold, so trigger lines keep
     their existing last-wins ordering among themselves. Blocked
     lines do not touch lastSayAt: the bubble never changed. */
  var SAY_PRIORITY_HOLD_MS = 6000;
  var sayLockUntil = 0;
  /* The bubble's current line, kept in its raw (placeholder) form so
     applyPlayerName() can re-render it when the name changes. The
     boot greeting is the initial value, matching the static HTML —
     so even a line that never passed through say() (a fresh forest's
     first greeting) picks up the player's name. */
  var lineRaw = '水晶玉に触れてごらん。{PlayerName}の指先で、森が目覚めるわ。';
  function renderLine(){ lineEl.textContent = named(lineRaw); }
  /* alpha.85: category pacing for ordinary lines （カテゴリ別の
     間引きとまとめ報告）. say() takes an optional category for
     AUTOMATIC, recurring callers (vine2 events, omen spawns,
     critical warnings, swarms). Manual action responses stay
     untagged and therefore instant, exactly as before. Two stages:
       Stage A (cooldown): a category may take the bubble at most
         once per its cooldown (SAY_CATS[cat].cd). Lines inside
         the cooldown are dropped, not queued — the same contract
         as the tap gate below.
       Stage D (digest): fires are COUNTED per category over a
         real-time window of SAY_DIGEST_WINDOW_MS (10 minutes).
         At the window's close — judged lazily on the next tagged
         say() — a category whose count reached
         SAY_DIGEST_THRESHOLD raises its digest flag, and one
         digest line is shown for the hottest qualifying category
         (its lines rotate, so the digest itself never freezes on
         one sentence). While the flag stands, that category's
         individual lines are not shown at all. A window closing
         below the threshold lowers the flag and the category
         returns to ordinary, cooldown-paced display.
     Threshold rationale （仮置き）: 20 fires / 10 min is a
     sustained average interval under 30 seconds. The fastest
     NATURAL vine2 pace (eventPower 200, no dig gear) is ~4 fires
     per window and the fastest omen pace ~19, so ordinary play
     never digests; the dig-gear pathology (~0.5 s intervals)
     runs ~1000 per window. The 10-minute window matches the
     game's other slow rhythms (the 10-minute ascension interval,
     15-minute fruit ripening, soil steps in minutes), so a digest
     reads as a slow status report, not another fast ticker.
     Categories with digestLines: null (crit, swarm) take the
     cooldown only: crit lines escalate by stage, and muting the
     climax into a digest would be wrong; swarms are finite (six
     fields ever) and each one is a small milestone.
     All of this state is session-only (plain vars, never saved):
     a reload starts a fresh window, so there is nothing to
     sanitize and no save-shape change. sayPriority, sayTap and
     the cap silence are untouched; a digest is an ordinary line
     and still yields to the priority hold. One side effect is
     intended: suppressed fires no longer stamp lastSayAt, so in
     a digested forest the ambient lines (22 s of quiet, main
     loop) can surface again between digests. */
  var SAY_DIGEST_WINDOW_MS = 600000;   /* 10 real minutes */
  var SAY_DIGEST_THRESHOLD = 20;       /* fires per window */
  var SAY_CATS = {
    vine2evt: { cd: 30000, digestLines: [
      '蔦の出来事が、ひっきりなしに起きているわ。森の巡りが速すぎて、一つひとつは追いきれないくらい。',
      'また蔦がざわついたわ……出来事は絶え間なく続いているみたい。まとめて見守りましょ。',
      '巡る蔦の恵みが、次々と届いているわ。森が大忙しね、{PlayerName}。',
      '出来事の雨みたい……。蔦の巡りは、まだ勢いが落ちそうにないわ。'
    ] },
    event: { cd: 30000, digestLines: [
      '森の兆しが、次々と現れているわ。森全体がそわそわしているみたい。',
      'また兆しが瞬いたわ。このところ、森の出来事が絶えないわね。',
      '兆しの光が、あちこちで瞬いているの。賑やかな森だわ。'
    ] },
    crit:  { cd: 10000, digestLines: null },
    swarm: { cd: 30000, digestLines: null }
  };
  var sayCatState = {};
  var sayDigestWindowStart = Date.now();
  function sayCatOf(cat){
    var cs = sayCatState[cat];
    if(!cs){ cs = sayCatState[cat] = { count: 0, lastShownAt: 0, digest: false, digestIdx: 0 }; }
    return cs;
  }
  /* Window close: re-judge every category's digest flag from the
     closing window's counts, then show ONE digest line for the
     hottest qualifying category. Returns true when a digest took
     the bubble, so the caller drops its own line and the digest
     is never overwritten in the same instant. A standing
     priority hold suppresses the emission only — flags and
     counts still settle, and the next hot window re-emits. */
  function sayDigestRollover(now){
    if(now - sayDigestWindowStart < SAY_DIGEST_WINDOW_MS) return false;
    sayDigestWindowStart = now;
    var best = null, bestCount = 0;
    for(var cat in sayCatState){
      var cs = sayCatState[cat], cfg = SAY_CATS[cat];
      if(cfg && cfg.digestLines){
        cs.digest = cs.count >= SAY_DIGEST_THRESHOLD;
        if(cs.digest && cs.count > bestCount){ best = cat; bestCount = cs.count; }
      }else{
        cs.digest = false;
      }
      cs.count = 0;
    }
    if(!best || now < sayLockUntil) return false;
    var bcs = sayCatState[best], lines = SAY_CATS[best].digestLines;
    var text = lines[bcs.digestIdx % lines.length];
    bcs.digestIdx++;
    if(eggActive) text = pickLine(EGG_LINES);
    lastSayAt = now;
    bcs.lastShownAt = now;
    lineRaw = String(text);
    renderLine();
    return true;
  }
  function say(text, cat){
    /* beta.69: ordinary lines are dropped outright while the cap
       presentation's silence stands (see capSilenceBegin) */
    if(capSilenceOn) return;
    var now = Date.now();
    var cs = null;
    if(cat && SAY_CATS[cat]){
      /* alpha.85: close the digest window first, then count this
         fire, then judge the line — a category whose pace just
         fell returns to ordinary display with this very line,
         and one that just crossed into digest hands the bubble
         to its digest report instead (rollover returned true). */
      if(sayDigestRollover(now)) return;
      cs = sayCatOf(cat);
      cs.count++;
      if(cs.digest) return;
      if(now - cs.lastShownAt < SAY_CATS[cat].cd) return;
    }
    if(now < sayLockUntil) return;
    /* While the hidden tap-speed egg is active, every ordinary
       line is drawn from its pool instead. Priority lines never
       pass through here (sayPriority writes the bubble itself),
       so trigger lines still interrupt, and once their hold ends
       the next ordinary line is an egg line again. */
    if(eggActive) text = pickLine(EGG_LINES);
    lastSayAt = now;
    if(cs) cs.lastShownAt = now;
    lineRaw = String(text);
    renderLine();
  }
  function sayPriority(text){
    /* beta.69: priority lines queue behind the cap presentation's
       silence and land when it closes (see capSilenceEnd) */
    if(capSilenceOn){ capSilenceQueue.push({ kind:'say', text:text }); return; }
    var now = Date.now();
    lastSayAt = now;
    sayLockUntil = now + SAY_PRIORITY_HOLD_MS;
    lineRaw = String(text);
    renderLine();
  }
  /* Tap-line throttle （連打中のセリフ切り替わり抑制）: doClick
     asks for a line every 12 / 25 taps, which at rapid-fire speeds
     (a 50 ms auto-clicker lands 20 taps a second) would repaint
     the bubble several times a second — no line stays up long
     enough to read. Tap lines therefore only land once the line
     currently on screen has had SAY_TAP_MIN_MS to be read; the
     taps in between stay silent. The gate reads lastSayAt, which
     say()/sayPriority() stamp on every real change, so a fresh
     action or trigger line also earns its reading time before a
     tap line may follow it. While the tap-speed egg is active
     this is what paces its lines too: they still rotate at
     random, but at most once per SAY_TAP_MIN_MS. */
  var SAY_TAP_MIN_MS = 3000;
  function sayTap(text){
    if(Date.now() - lastSayAt < SAY_TAP_MIN_MS) return;
    say(text);
  }
  /* α verification hook (same pattern as window.__NOTIFY__):
     lets the headless harness read the alpha.85 category pacing
     state, fire lines through the real gates, and slide the
     digest window so a 10-minute window can be exercised in
     seconds of wall time. */
  window.__SAY__ = {
    say: say,
    sayPriority: sayPriority,
    line: function(){ return lineRaw; },
    cfg: function(){
      var o = { windowMs: SAY_DIGEST_WINDOW_MS, threshold: SAY_DIGEST_THRESHOLD, cats: {} };
      for(var k in SAY_CATS) o.cats[k] = { cd: SAY_CATS[k].cd, digest: !!SAY_CATS[k].digestLines };
      return o;
    },
    cats: function(){
      var o = {};
      for(var k in sayCatState){ var c = sayCatState[k]; o[k] = { count: c.count, digest: c.digest, lastShownAt: c.lastShownAt, digestIdx: c.digestIdx }; }
      o.__windowAgeMs = Date.now() - sayDigestWindowStart;
      return o;
    },
    backdateWindow: function(ms){ sayDigestWindowStart -= (Number(ms) || 0); }
  };

  /* ---- hidden easter egg: superhuman manual tap speed ----
     Watches ONLY real manual taps: eggObserveTap() is called from
     the frame's pointerdown handler and nowhere else, so bee
     auto-clicks (settled arithmetically in beeAutoTap, never routed
     through doClick) and every other internal caller can never be
     counted. The observation is side-effect free — it never touches
     the tap's production path, it only timestamps the event.
     Trigger: the rolling 1-second window of manual taps stays
     above EGG_RATE for EGG_SUSTAIN_MS continuously. EGG_RATE sits
     in the gap no hand can cross but a tool clears without trying:
     the fastest human tapping tops out around 10–12 a second,
     while a 50 ms-interval auto-clicker holds a steady 20 — field
     testing at exactly that pace fired the old 25 threshold only
     marginally, so the bar now sits at 15 with a shorter sustain. While active, say() draws from
     EGG_LINES (see say()); sayPriority() lines still interrupt.
     When the rate stays at or below the threshold for EGG_CALM_MS,
     the egg ends and one settling line is shown (through
     sayPriority, once any trigger hold has expired, exactly once).
     Purely transient: nothing here is saved, and nothing about it
     appears in achievements, stats, help or the wiki. */
  var EGG_LINES = [
    'えっ……なに、その指……速すぎるわ……',
    'あっ、ちょっと……そんなに連打されたら……',
    'んっ……ま、待って……ついていけない……',
    'あっ……あっ……そんな激しくされたら、私……',
    'んっ……だめ……水晶玉が、震えて……',
    'はぁ……っ……指、止めて……止めなくても、いいけど……',
    '……っあ……森の奥まで、響いてる……',
    'もう……っ……限界……そんなにされたら、壊れちゃう……',
    'あっ……んっ……{PlayerName}の指、意地悪……'
  ];
  var EGG_SETTLE_LINE = 'はぁ……はぁ……やっと、落ち着いた……。……少し、名残惜しいかも。';
  var EGG_RATE = 15;          /* taps per second that must be exceeded: above any hand (~12 max), below a 50 ms auto-clicker (20) */
  var EGG_SUSTAIN_MS = 1000;  /* time above the rate before it fires */
  var EGG_CALM_MS = 1500;     /* time at/below the rate before it settles */
  var eggTapTimes = [];
  var eggHotSince = 0;
  var eggActive = false;
  var eggCalmSince = 0;
  var eggSettlePending = false;
  function eggObserveTap(now){
    eggTapTimes.push(now);
    while(eggTapTimes.length && eggTapTimes[0] <= now - 1000) eggTapTimes.shift();
    if(eggActive) return;
    if(eggTapTimes.length > EGG_RATE){
      if(!eggHotSince) eggHotSince = now;
      else if(now - eggHotSince >= EGG_SUSTAIN_MS){
        eggActive = true;
        eggSettlePending = false;
        say(pickLine(EGG_LINES));
      }
    }else{
      eggHotSince = 0;
    }
  }
  function eggTick(now){
    while(eggTapTimes.length && eggTapTimes[0] <= now - 1000) eggTapTimes.shift();
    if(eggActive){
      if(eggTapTimes.length > EGG_RATE){
        eggCalmSince = 0;
      }else if(!eggCalmSince){
        eggCalmSince = now;
      }else if(now - eggCalmSince >= EGG_CALM_MS){
        eggActive = false;
        eggCalmSince = 0;
        eggHotSince = 0;
        eggSettlePending = true;
      }
    }else if(eggTapTimes.length <= EGG_RATE){
      eggHotSince = 0;
    }
    if(eggSettlePending && now >= sayLockUntil){
      eggSettlePending = false;
      sayPriority(EGG_SETTLE_LINE);
    }
  }

  /* ---- Muse's lines follow the run's progress: early / growth /
     deep / unease as the ceiling nears / desperate inside the
     critical zone / after the limit break, when she has control. */
  var growthLines = [
    '森が育ってきたわね。しずくの流れが、小川みたいになってきた。',
    'いい実り……。{PlayerName}の森、ぐんぐん大きくなってるわ。',
    '精霊たちも張り切ってるの。この調子でいきましょ。'
  ];
  var deepLines = [
    'すごい……森の密度が、もう別物よ。{PlayerName}の森、どこまで育つのかしら。',
    'しずくの音が、雨みたいに聞こえるわ。豊かな森ね。',
    '森の奥が、ときどきざわつくの。……気のせいかしら。'
  ];
  var uneaseLines = [
    '……ん？ 今、蔦の伸び方、少しだけ速くなかった？ ……気のせいかしら。',
    'しずくの音が、さっきより近い気がするの。でも、まだ穏やかよ。',
    '森が、ほんの少し急いでるみたい。……まあ、{PlayerName}が育ててくれてるからよね。'
  ];
  var criticalLines = [
    '{PlayerName}、聞いて……！ 森が、私の言うことを聞かなくなってきてるの……！',
    'ねえ{PlayerName}、そばにいて……！ 何か大きなことが、起きそうなの……！',
    '蔦が止まらないの。ねえ{PlayerName}、見てて……私、まだここにいるから……！',
    '怖くない、怖くないけど……この森、私にも御しきれない……！',
    'しずくが、滝みたいに……！ {PlayerName}、手を離さないで……！'
  ];
  /* Critical stage 1 (timer just started): her voice shakes a
     little, but she still believes she can keep up. */
  var critLinesEarly = [
    '……あれ。蔦が、私の思ったより先まで伸びてる。……もう一度、声をかけてみるわ。',
    'ねえ{PlayerName}、少しだけ様子が違うの。まだ大丈夫——だと思うけど、見てて？',
    'しずくの流れが速くなってきた……。ん、まだ追いつけるわ。'
  ];
  /* Critical stage 2 (timer well in): clearly alarmed, asking
     the player to stay close — but still fighting to hold the forest. */
  var critLinesMid = [
    '{PlayerName}、蔦が止まらなくなってきてる……！ 私の声、届きにくくなってるの……！',
    '速い、速すぎるわ……！ ねえ{PlayerName}、そばにいて。森が荒れてきてる……！',
    'しずくが溢れて……！ {PlayerName}、離れないで。私、まだ抑えようとしてるから……！'
  ];
  /* Critical stage from the zone's single timer critT: 0 outside
     the zone, then 1 / 2 / 3 purely by elapsed time since entry
     (stage 2 at CRIT_STAGE2_T, stage 3 at CRIT_STAGE3_T). Both the
     warning lines and the frame演出 read this one stage, so voice
     and visuals always escalate together, on the one clock. */
  function critStage(){
    if(!critActive()) return 0;
    if(critT < CRIT_STAGE2_T) return 1;
    if(critT < CRIT_STAGE3_T) return 2;
    return 3;
  }
  function critLine(){
    var st = critStage();
    /* Stage 0 means the zone is not active — above all, the primal
       gift not yet bought — so no critical line may come out of
       here at all: fall back to the faint-unease pool instead. */
    if(st === 0) return pickLine(uneaseLines);
    if(st === 1) return pickLine(critLinesEarly);
    if(st === 2) return pickLine(critLinesMid);
    return pickLine(criticalLines);
  }

  var controlLines = [
    'ふふ、今の私たちは森の法則の外側にいるの。どこまでも行けるわよ、{PlayerName}。',
    '無秩序の自然は、もう私たちの味方よ。呑まれる心配なんて、ないわ。',
    '天井の先の景色……悪くないでしょ？ {PlayerName}と一緒なら、もっと遠くまで。'
  ];
  function pickLine(arr){ return arr[Math.floor(Math.random() * arr.length)]; }

