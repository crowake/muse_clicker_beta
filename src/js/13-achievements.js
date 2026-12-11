"use strict";
  /* ================= achievements ================= */
  var achFilter = 'all';
  /* alpha.157: the status filter （すべて／達成済み／未達成） —
     a view-only variable like achFilter, AND-combined with the
     category chip; never saved. */
  var achStatusFilter = 'all';
  /* Category spoiler gate (unified in alpha.141): every
     category belongs to a system, and a category shows its
     name and contents only once that system has been
     unlocked. Until then its subtab chip reads ？？？ and its
     unearned rows stay masked — the treatment the primal
     side (cap / primal, and break until alpha.176) always
     had, now applied to every gated category alike (the
     layer categories used to vanish from the screen entirely
     instead). Categories
     whose systems are part of the base game from the first
     minute — the tap / flower / dew basics, the shop's
     blessings and milestones, the ascension pane with its
     cores and its tree — have no gate and always show.
     Achievement ids, thresholds, grants, bonuses and the
     totals are untouched; this governs display only. An
     achievement earned while its category is still masked is
     announced as usual and its own row shows in full; the
     chip stays ？？？ until the system itself opens — again
     the primal-side rule. */
  function achCatUnlocked(catId){
    /* alpha.157: the categories are the merged ones now (cap
       lives inside primal, hive inside bee, humus inside soil,
       improve / spec inside bird, replant inside vine), so the
       gate is per merged system. alpha.177: break is folded
       into primal as well, so its limitBroken gate goes with
       it — the one primal gate (capRevealed) covers the whole
       category, story ladder and cap ladder alike. Note the
       bird category's gate
       is the bird phase itself: the improve ladder's rows used
       to mask until 品種改良 (varietyUnlocked), one step later
       than the phase unlock — under the one-system-one-category
       rule the whole 鳥 category now shares the phase gate
       (the spec ladder already gated on birdUnlocked). */
    if(catId === 'primal') return capRevealed();
    if(catId === 'bee') return beeUnlocked();
    if(catId === 'soil') return soilUnlocked();
    if(catId === 'dig') return digUnlocked();
    if(catId === 'fruit') return fruitUnlocked();
    if(catId === 'bird') return birdUnlocked();
    if(catId === 'vine') return vineUnlocked();
    return true;
  }
  /* Progress numbers: a decimal-metric category (the humus
     ladder, whose metric is the 0..1.5 humus strength) shows
     its current value and threshold at two decimals — the
     soil pane's own strength display — where fmt()'s integer
     units rendered them both as 0. Every other category keeps
     fmt() exactly as before. */
  function achValText(a, v){
    return a.decMetric ? v.toFixed(2) : fmt(v);
  }
  function achRewardText(a){
    return a.reward ? a.reward : ((a.bonus.type === 'all' ? '全生産' : a.bonus.type === 'click' ? 'タップ' : a.bonus.type === 'auto' ? '自動生産' : '花ボーナス') + ' +' + a.bonus.pct + '%');
  }
  function checkAchievements(){
    /* alpha.217 （あけ design): the queen's birth rides this
       evaluation. The birth condition reads only the deepest
       reach (maxRunLogOf) — the same record the reach ladder's
       metrics read — so the judgment lives where the reach
       achievements are judged, not on a per-tick watch (the
       watch is abolished; see 40-main-loop.js). Every caller
       of this function is an evaluation point the birth
       shares: the gainDew band triggers at the moment the
       record moves, the boot tail's closing evaluation, the
       import restore, shop / ceiling / event actions, and the
       main loop's periodic sweep. It runs first, in the order
       the boot tail always used (birth, then grants), so any
       queen-dependent metric sees her within the same pass. */
    checkQueenBirth();
    var newly = [];
    ACHS.forEach(function(a){
      if(!state.ach[a.id] && a.metric(state) >= a.threshold){
        state.ach[a.id] = true;
        newly.push(a);
      }
    });
    /* One fanfare per batch, however many achievements unlocked in
       this pass — per-achievement fanfares stack into clipping when
       offline progress (or newly added achievements) grants many at
       once, e.g. on load. The toasts still name each achievement. */
    if(newly.length) fanfare();
    newly.forEach(function(a){
      var bonusTxt = achRewardText(a);
      announceUnlock('ach', a.name, bonusTxt);
      /* The 到達 achievements pay out the cap breaks themselves:
         the reward applies from this moment (capBreakTier reads
         state.ach), and the grant is announced like one. */
      if(a.id === 'reach_t17'){
        sayPriority('ねえ{PlayerName}、森の育ち方が変わったわ。育て切ったはずの強化に、まだ先があったの——上限が伸びて、全生産も跳ねたわ。ここから先は、この森が運んでくれるはず。');
        notifyNew('capbreak:1', '上限突破');
      }else if(a.id === 'reach_t50'){
        sayPriority('また天井が遠のいたわ、{PlayerName}。上限はさらに伸びて、森全体ももう一段跳ねた。この勢いなら、果実の園が見える場所まで届くはずよ。');
        notifyNew('capbreak:2', '上限突破・弐');
      }else if(a.id === 'reach_t125'){
        sayPriority('{PlayerName}、また天井が遠のいたわ。上限は Lv.100 まで伸びて、森全体ももう一段跳ねたの。それに到達の証として、果実園の区画も増えたわ（今は ' + fruitSlots() + ' 区画）。この先は長い坂になるけれど、頂はちゃんと見えているはずよ。');
        notifyNew('capbreak:3', '上限突破・参');
        notifyNew('plot:' + a.id, '果実園の区画');
      }else if(a.id === 'reach_t175' || a.id === 'reach_t225'){
        sayPriority('{PlayerName}、畑が広がったわ。到達の証として果実園の区画が増えたの（今は ' + fruitSlots() + ' 区画）。植えられる種が増えて、編成の幅が広がるわよ。');
        notifyNew('plot:' + a.id, '果実園の区画');
      }else if(a.id === 'asc_t5'){
        sayPriority('{PlayerName}、周回を重ねる手際が板についてきたわね。恵みの受け直しは、これからは一括で済ませられるわ——恵みパネルに「買える恵みを全部受ける」ボタンが現れたはずよ。');
        notifyNew('oncebulk', '恵みの一括購入');
      }else if(a.id === 'hive_t1000'){
        sayPriority('千匹の羽音……森が蜂で満ちてきたわ。巣箱は、これからは買えるだけまとめて増やせるわよ。');
        notifyNew('hivebulk', '巣箱のまとめ買い');
      }else if(a.id === 'dig_t100'){
        sayPriority('{PlayerName}、根が百段の深さまで届いたわね。その深さを覚えた根は、もう迷わないわ——発掘の深さに「最深部への自動追従」が付いたの。深さが増えたら、掘る段も一番深いところへ付いていくわよ。');
        notifyNew('digfollow', '最深部への自動追従');
      }else if(a.id === 'replant_t4500'){
        sayPriority('{PlayerName}、巡る蔦がずいぶん遠くまで伸びたわね。その巡りの記憶で、植え継ぎの技を覚えたわ——これからは転輪しても、育てている株はそのまま園に残るの。それに転輪のときに植わっていた構成は森が覚えていてくれるから、果樹園に「前回の構成で植える」ボタンも現れたはずよ。');
      }
    });
    if(newly.length){ achVersion++; renderAchievements(); }
    return newly.length;
  }
  function achBonusSummary(){
    /* the summary reads the RAW per-type sums (an 'all' achievement
       counts only toward 'all' here, unlike achBonusMult's
       effective sums) — both come from the one cached pass */
    var agg = achAggregates();
    return { all: agg.raw.all, click: agg.raw.click, auto: agg.raw.auto, flower: agg.raw.flower, log: agg.log };
  }
  function renderAchievements(){
    var n = achCount();
    $('achTabCnt').textContent = n + '/' + ACHS.length;
    var ath = $('achTotalHelp'); if(ath) ath.textContent = ACHS.length;
    $('achBigBar').style.width = (n / ACHS.length * 100).toFixed(1) + '%';
    /* alpha.115: at full completion the big bar wears the shared
       done look (all gold, stripe flow stopped) — a class toggle
       only; the count and width above are untouched */
    $('achBigBar').parentNode.classList.toggle('pbar-done', n >= ACHS.length);
    /* alpha.167 (bar unification, second stage — あけ決定
       2026-12-05/06): the rate count changes only at the
       moment an achievement unlocks — it never moves by
       tick — so below full completion the big bar wears the
       still state (stripes frozen; see .bar-still in
       01-base.css). At completion .pbar-done takes over, as
       before. The class is stamped here, at render, and the
       rate cannot start moving while the pane stands open,
       so the state is fixed for the pane's life. */
    $('achBigBar').parentNode.classList.toggle('bar-still', n < ACHS.length);
    var sums = achBonusSummary();
    $('achSummary').innerHTML = '達成 <b>' + n + ' / ' + ACHS.length + '</b>　実績ボーナス合計： 全生産 <b>+' + sums.all + '%</b> ／ タップ <b>+' + sums.click + '%</b> ／ 自動 <b>+' + sums.auto + '%</b> ／ 花 <b>+' + sums.flower + '%</b>' + (sums.log ? ' ／ 全生産の対数 <b>+' + sums.log + '</b>（原初の核実績：全生産 ×10<sup>' + sums.log + '</sup>）' : '') + '<br>実績は自然転輪しても消えない、森の年輪みたいなものよ。';
    var sub = $('achSubtabs');
    sub.innerHTML = '';
    var cats = [{ id:'all', label:'すべて' }].concat(ACH_CATS.map(function(c){
      return { id:c.id, label: achCatUnlocked(c.id) ? c.label : '？？？' };
    }));
    cats.forEach(function(c){
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = c.label;
      if(achFilter === c.id) b.className = 'active';
      b.addEventListener('click', function(){ achFilter = c.id; renderAchievements(); });
      sub.appendChild(b);
    });
    /* alpha.157: the status filter row — すべて／達成済み／
       未達成， AND-combined with the category chips above.
       A masked (？？？) row is an unearned row, so it falls
       under 未達成 like any other locked row. */
    var stabs = $('achStatusTabs');
    if(stabs){
      stabs.innerHTML = '';
      [['all','すべて'],['done','達成済み'],['todo','未達成']].forEach(function(pair){
        var b = document.createElement('button');
        b.type = 'button'; b.textContent = pair[1];
        if(achStatusFilter === pair[0]) b.className = 'active';
        b.addEventListener('click', function(){ achStatusFilter = pair[0]; renderAchievements(); });
        stabs.appendChild(b);
      });
    }
    var list = $('achList');
    list.innerHTML = '';
    ACHS.forEach(function(a){
      if(achFilter !== 'all' && a.cat !== achFilter) return;
      var unlocked = !!state.ach[a.id];
      if(achStatusFilter === 'done' && !unlocked) return;
      if(achStatusFilter === 'todo' && unlocked) return;
      var row = document.createElement('div');
      row.className = 'ach ' + (unlocked ? 'unlocked' : 'locked');
      /* alpha.179: the mark the home guide chip's tap
         navigation (openAchGuideTarget below) finds its
         scroll target by, after this rebuild. */
      row.setAttribute('data-achid', a.id);
      row.setAttribute('role', 'button');
      row.setAttribute('tabindex', '0');
      row.addEventListener('keydown', function(e){
        if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); openHelpPopup('help-ach'); }
      });
      /* clicks are the delegated #achList handler's job
         (33-panels.js), exactly as before */
      row.innerHTML = named(achRowHTML(a));
      list.appendChild(row);
    });
  }
  /* alpha.157: one achievement row's inner HTML for the
     achievements tab. (alpha.168: the pane spots that also
     rendered rows inside other panes were removed by あけ's
     decision — achievements live in the achievements tab
     only.) The mask logic is the alpha.141 gate, unchanged. */
  function achRowHTML(a){
    var unlocked = !!state.ach[a.id];
    var cur = a.metric(state);
    var pct = Math.min(100, cur / a.threshold * 100);
    var bonusTxt = achRewardText(a);
    var thTxt = a.logMetric ? fmt(bnFromLog10(a.threshold)) : achValText(a, a.threshold);
    var curTxt = a.logMetric ? fmt(bnFromLog10(Math.max(0, Math.min(cur, a.threshold)))) : achValText(a, Math.min(cur, a.threshold));
    /* Spoiler gate (alpha.141, unified): an unearned row
       stays masked while its category's system is locked
       (achCatUnlocked). The dew / reach ladders additionally
       keep their own top-rung gate — the ceiling names stay
       hidden until the first ceiling hit — exactly as
       before. */
    var achHidden = !unlocked && (!achCatUnlocked(a.cat) || (a.cat === 'dew' && a.threshold >= 250 && !capRevealed()) || (a.cat === 'reach' && a.threshold >= 250 && !capRevealed()));
    if(achHidden){
      return '<div class="medal">？</div>' +
        '<div class="abody">' +
          '<div class="aname">？？？</div>' +
          '<div class="adesc">まだ見ぬ実績</div>' +
          '<div class="aprog">？？？</div>' +
        '</div>';
    }
    return '<div class="medal">' + a.medal + '</div>' +
      '<div class="abody">' +
        '<div class="aname">' + a.name + ' <span class="abonus">' + bonusTxt + '</span></div>' +
        '<div class="adesc">' + a.catLabel + '：' + thTxt + ' ' + a.unit + ' に到達</div>' +
        (unlocked
          /* alpha.157 (bar fix, あけ 2026-12-06): a finished
             row wears a full GOLD bar with the flow stopped —
             the same done vocabulary as the big bar and the
             pane bars; an unfinished row keeps the flowing
             striped progress bar. */
          ? '<div class="abar done"><div style="width:100%"></div></div>' +
            '<div class="aprog">解放済み</div>'
          /* alpha.167 (bar unification, second stage): an
             unfinished row whose metric accumulates by tick
             (flowMetric — production, blooms, taps, time,
             the per-tick systems) keeps the flowing stripes;
             a discrete metric (ascensions, cores, purchases,
             event sightings...) wears .bar-still instead, so
             its stripes stand frozen — stripes are the
             "moving right now" marker and this value is not
             moving. The classification is a fixed property
             of the ladder, stamped at render; it cannot flip
             while the pane stands open. */
          : '<div class="abar' + (a.flowMetric ? '' : ' bar-still') + '"><div style="width:' + pct.toFixed(1) + '%"></div></div>' +
            '<div class="aprog">' + curTxt + ' / ' + thTxt + '（' + pct.toFixed(0) + '%）</div>') +
      '</div>';
  }

  /* alpha.179: the home guide chip's tap target — open the
     achievements tab on the 到達 (reach) ladder and scroll to
     the current rung. The status filter is put back to 'all'
     first: a leftover done/todo filter could hide the very
     row we mean to show. The current rung is the first
     unearned reach rung (the ladder's metric, maxRunLogOf,
     is monotonic, so the boundary is unique), or the last
     rung when the ladder stands complete. Masked rows (the
     >= e250 rungs before capRevealed) still render, so the
     scroll lands on the ladder's shape even while a name is
     veiled — the treatment the proposal settled on.
     alpha.184: the 到達 category carries a second ladder now
     (navreach, the journey map on the cumulative total), so
     the rung hunt is per ladder, by id prefix — the two
     ladders share the category but never a metric. While the
     chip still walks the unlock gates (stage 0) its tap
     scrolls to the MAP's current rung, the gate the player
     is walking toward; from stage 1 on the reach ladder
     keeps the tap, as before. The caller (30-stats.js)
     passes the stage it computed for the chip's own text. */
  function achLadderCurrentRungId(prefix){
    var head = prefix + '_t';
    var last = null;
    for(var i = 0; i < ACHS.length; i++){
      if(ACHS[i].id.indexOf(head) !== 0) continue;
      last = ACHS[i].id;
      if(!state.ach[ACHS[i].id]) return ACHS[i].id;
    }
    return last;
  }
  function reachCurrentRungId(){ return achLadderCurrentRungId('reach'); }
  function navCurrentRungId(){ return achLadderCurrentRungId('navreach'); }
  function openAchGuideTarget(stage){
    achFilter = 'reach';
    achStatusFilter = 'all';
    switchTab('ach');
    var id = (stage === 0) ? (navCurrentRungId() || reachCurrentRungId()) : reachCurrentRungId();
    if(!id) return;
    var row = document.querySelector('#achList [data-achid="' + id + '"]');
    if(!row) return;
    row.classList.add('guide-target');
    if(row.scrollIntoView) row.scrollIntoView({ block:'center', behavior:'smooth' });
  }

