"use strict";
  /* ================= achievements ================= */
  var achFilter = 'all';
  /* Category spoiler gate (unified in alpha.141): every
     category belongs to a system, and a category shows its
     name and contents only once that system has been
     unlocked. Until then its subtab chip reads ？？？ and its
     unearned rows stay masked — the treatment the primal
     three (cap / primal / break) always had, now applied to
     every gated category alike (the layer categories used to
     vanish from the screen entirely instead). Categories
     whose systems are part of the base game from the first
     minute — the tap / flower / dew basics, the shop's
     blessings and milestones, the ascension pane with its
     cores and its tree — have no gate and always show.
     Achievement ids, thresholds, grants, bonuses and the
     totals are untouched; this governs display only. An
     achievement earned while its category is still masked is
     announced as usual and its own row shows in full; the
     chip stays ？？？ until the system itself opens — again
     the primal-three rule. */
  function achCatUnlocked(catId){
    if(catId === 'cap' || catId === 'primal') return capRevealed();
    if(catId === 'break') return !!state.limitBroken;
    if(catId === 'bee' || catId === 'hive') return beeUnlocked();
    if(catId === 'soil' || catId === 'humus') return soilUnlocked();
    if(catId === 'dig') return digUnlocked();
    if(catId === 'fruit') return fruitUnlocked();
    if(catId === 'bird') return birdUnlocked();
    if(catId === 'improve') return varietyUnlocked();
    if(catId === 'vine' || catId === 'replant') return vineUnlocked();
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
    var list = $('achList');
    list.innerHTML = '';
    ACHS.forEach(function(a){
      if(achFilter !== 'all' && a.cat !== achFilter) return;
      var unlocked = !!state.ach[a.id];
      var cur = a.metric(state);
      var row = document.createElement('div');
      row.className = 'ach ' + (unlocked ? 'unlocked' : 'locked');
      row.setAttribute('role', 'button');
      row.setAttribute('tabindex', '0');
      row.addEventListener('keydown', function(e){
        if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); openHelpPopup('help-ach'); }
      });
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
        row.innerHTML =
          '<div class="medal">？</div>' +
          '<div class="abody">' +
            '<div class="aname">？？？</div>' +
            '<div class="adesc">まだ見ぬ実績</div>' +
            '<div class="aprog">？？？</div>' +
          '</div>';
        row.innerHTML = named(row.innerHTML);
        list.appendChild(row);
        return;
      }
      row.innerHTML =
        '<div class="medal">' + a.medal + '</div>' +
        '<div class="abody">' +
          '<div class="aname">' + a.name + ' <span class="abonus">' + bonusTxt + '</span></div>' +
          '<div class="adesc">' + a.catLabel + '：' + thTxt + ' ' + a.unit + ' に到達</div>' +
          (unlocked
            ? '<div class="aprog">解放済み</div>'
            : '<div class="abar"><div style="width:' + pct.toFixed(1) + '%"></div></div>' +
              '<div class="aprog">' + curTxt + ' / ' + thTxt + '（' + pct.toFixed(0) + '%）</div>') +
        '</div>';
      row.innerHTML = named(row.innerHTML);
      list.appendChild(row);
    });
  }

