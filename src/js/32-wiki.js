"use strict";
  /* ================= wiki （図鑑） =================
     Every list below is generated from the live definitions at the
     moment the tab opens — UPGRADES, ONCE, MILESTONES, ACHS, TREE,
     CEILTREE, MTREE — so the wiki can never drift from the game:
     rebalance a definition and the list (and the CSV exports, which
     are built from the same rows) follow on the next open.
     alpha.173: the growth-curve card (base scenario only: all nine
     regular upgrades levelled together) was removed by あけ's
     decision — its endpoint (all upgrades Lv.1000: cumulative cost
     e326) had drifted far outside the designed e250 frame, so the
     chart no longer carried information worth its place. */
  var wikiOwnedOnly = false;
  var ACH_CAT_BY_ID = {};
  ACH_CATS.forEach(function(c){ ACH_CAT_BY_ID[c.id] = c; });
  var BONUS_LABEL = { all:'全生産', click:'タップ', auto:'自動生産', flower:'花' };
  function wEsc(s){ return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function sciOfLog(L){
    if(!isFinite(L)) return '0';
    var e = Math.floor(L), m = Math.round(Math.pow(10, L - e) * 100) / 100;
    if(m >= 10){ m /= 10; e += 1; } /* beta.53: keep the mantissa normalised (was 10e0), exponent via expStr */
    return m + 'e' + expStr(e);
  }
  function onceLogOf(def){ return def.costLog != null ? def.costLog : Math.log10(def.cost); }
  function msLogOf(def){
    var u = UPG_BY_ID[def.upg];
    return upgRawLogAt(u, def.need) + 1;
  }
  function wRow(name, meta, desc, owned, stateLabel){
    return '<div class="wrow" data-owned="' + (owned ? '1' : '0') + '"><div class="wbody">'
      + '<div class="wname">' + wEsc(name) + '<span class="wstate' + (owned ? ' on' : '') + '">' + wEsc(stateLabel) + '</span></div>'
      + (meta ? '<div class="wmeta">' + wEsc(meta) + '</div>' : '')
      + (desc ? '<div class="wdesc">' + wEsc(desc) + '</div>' : '')
      + '</div></div>';
  }
  /* alpha.157: wiki sections fold per category. The fold state
     is a view-only variable (never saved), keyed by section;
     achievement sections start CLOSED (the catalog is long and
     the blessings now live with their own sections), everything
     else starts open. While a search / owned-only filter is
     active, applyWikiFilter forces sections open so matches are
     never hidden inside a fold. */
  var wikiClosed = {};
  function wikiSectionClosed(key){
    if(key in wikiClosed) return !!wikiClosed[key];
    return key.indexOf('ach-') === 0;
  }
  function wSection(title, count, note, rowsHtml, key){
    key = key || title;
    var closed = wikiSectionClosed(key);
    return '<div class="wiki-sec' + (closed ? ' wclosed' : '') + '" data-wkey="' + wEsc(key) + '"><h3><button type="button" class="wiki-fold" data-wkey="' + wEsc(key) + '" aria-expanded="' + (closed ? 'false' : 'true') + '">' + (closed ? '▶' : '▼') + '</button>' + wEsc(title) + '<span class="wcnt">' + count + '</span></h3>'
      + '<div class="wiki-rows"' + (closed ? ' style="display:none"' : '') + '>' + (note ? '<p class="note">' + wEsc(note) + '</p>' : '') + rowsHtml + '</div></div>';
  }
  function achNeedText(a){
    if(a.cat === 'dew') return '条件：累計生産が 10^' + a.threshold + ' しずくに到達';
    /* alpha.184: the journey-map ladder shares the reach
       category but reads the cumulative total, not the run. */
    if(a.id.indexOf('navreach_t') === 0) return '条件：累計生産が e' + a.threshold + ' に到達';
    if(a.cat === 'reach') return '条件：周回の生産が e' + a.threshold + ' に到達';
    if(a.decMetric) return '条件：' + a.threshold.toFixed(2) + ' ' + a.unit;
    return '条件：' + fmt(a.threshold) + ' ' + a.unit;
  }
  function achBonusText(a){
    var parts = [];
    /* alpha.157: the two parts are independent now — a merged
       primal rung pays BOTH its log bonus and the absorbed
       cap +2%, and the old else-if silently dropped the pct
       half (it would have misreported every overlapping rung) */
    if(a.logBonus) parts.push('全生産の対数 +' + a.logBonus + '（全生産 ×10）');
    if(a.bonus && a.bonus.pct) parts.push((BONUS_LABEL[a.bonus.type] || a.bonus.type) + ' +' + a.bonus.pct + '%');
    if(a.reward) parts.push(a.reward);
    return parts.join(' ・ ');
  }
  function achWikiRow(a){
    var meta = achNeedText(a);
    var bt = achBonusText(a);
    if(bt) meta += ' ・ ' + bt;
    return wRow(a.name, meta, '', !!state.ach[a.id], state.ach[a.id] ? '達成' : '未達成');
  }
  function treeRowsFlat(){
    var seen = {}, out = [];
    TREE_ROWS.forEach(function(r){ r.forEach(function(n){ if(!seen[n.id]){ seen[n.id] = 1; out.push(n); } }); });
    return out;
  }
  function renderWiki(){
    var host = $('wikiBody');
    if(!host) return;
    var html = '';
    /* 通常強化 */
    html += wSection('通常強化', UPGRADES.length + ' 種', '何度でも育てられる強化。価格はレベルごとに価格倍率ずつ上がる（割引・節目の倍化は含まない素の定義値）。ただし上限ありの5種は Lv.75 を過ぎると価格が急騰する二段式で、Lv.100 の素価格は全種とも約10^241 しずくに揃う。', UPGRADES.map(function(u){
      var cap = u.max ? ('上限 Lv.' + u.max + (u.max2 ? ' → ' + u.max2 : '') + (u.max3 ? ' → ' + u.max3 : '') + (u.max4 ? ' → ' + u.max4 : '') + (u.max2 ? '（上限突破で拡張）' : '')) : '上限なし';
      var meta = '素価格 ' + fmt(u.base) + ' しずく ・ 価格倍率 ×' + u.growth + '／Lv ・ ' + cap + (u.late ? ' ・ 根の力「大樹の根源」で解放' : '');
      return wRow(u.name, meta, u.desc, (state.lv[u.id] || 0) > 0, '現在 Lv.' + (state.lv[u.id] || 0));
    }).join(''));
    /* 一度きりの恵み (alpha.157: the 一度きり achievement
       ladder lives in this section now — 恵みを図鑑側へ寄せる.
       The bonuses themselves are untouched; only the catalog
       grouping moves, and the standalone 実績―恵み section is
       no longer emitted.) */
    var onceSorted = ONCE.slice().sort(function(a, b){ return onceLogOf(a) - onceLogOf(b); });
    var onceAchRows = ACHS.filter(function(a){ return a.cat === 'once'; });
    html += wSection('一度きりの恵み', ONCE.length + ' 種 ＋ 実績 ' + onceAchRows.length + ' 件', '周回ごとに一度だけ受けられる加護。価格は素価格（恵みの割引前）。後半は「一度きり」の実績——恵みを受けるたびに進む。', onceSorted.map(function(def){
      var price = def.costLog != null ? ('10^' + def.costLog) : fmt(def.cost);
      return wRow(def.name, '価格 ' + price + ' しずく ・ ' + fxText(def), def.desc, !!state.once[def.id], state.once[def.id] ? '受けた' : '未入手');
    }).join('') + onceAchRows.map(achWikiRow).join(''), 'bless-once');
    /* 節目の恵み (alpha.157: same move for the 節目 ladder) */
    var msAchRows = ACHS.filter(function(a){ return a.cat === 'milestone'; });
    html += wSection('節目の恵み', MILESTONES.length + ' 種 ＋ 実績 ' + msAchRows.length + ' 件', '通常強化が節目のレベルに達すると現れる恵み。価格は到達レベルの素価格 ×10。後半は「節目」の実績。', MILESTONES.map(function(def){
      var u = UPG_BY_ID[def.upg];
      var owned = !!(state.ms && state.ms[def.id]);
      var reached = (state.lv[def.upg] || 0) >= def.need;
      var meta = '対象：' + u.name + ' Lv.' + def.need + ' 到達 ・ 価格 約' + sciOfLog(msLogOf(def)) + ' しずく ・ 効果：' + u.name + 'の生産 ×' + def.mult;
      return wRow(def.name, meta, msDesc(def), owned, owned ? '受けた' : (reached ? '到達済み・未入手' : '未到達'));
    }).join('') + msAchRows.map(achWikiRow).join(''), 'bless-ms');
    /* 実績（カテゴリ別） */
    ACH_CATS.forEach(function(cat){
      /* alpha.157: 恵み / 節目 are catalogued with their
         blessing sections above, not as standalone sections */
      if(cat.id === 'once' || cat.id === 'milestone') return;
      var rows = ACHS.filter(function(a){ return a.cat === cat.id; });
      /* alpha.157: ladder categories (and primal, whose rungs
         now vary) have no single category-wide bonus — the
         note says so instead of reading a bonus that is not
         there */
      var note = (cat.ladders || cat.stepBonus)
        ? 'ボーナスは段ごとに異なる（各行の表示どおり）。実績は自然転輪しても消えない。'
        : 'ボーナスはカテゴリ共通：' + (cat.logBonus ? '全生産の対数 +' + cat.logBonus + '（1段ごと）' : (BONUS_LABEL[cat.bonus.type] || cat.bonus.type) + ' +' + cat.bonus.pct + '%（1段ごと）') + '。実績は自然転輪しても消えない。';
      html += wSection('実績 ― ' + cat.label, rows.length + ' 種', note, rows.map(achWikiRow).join(''), 'ach-' + cat.id);
    });
    /* 根の力 */
    var flat = treeRowsFlat();
    html += wSection('根の力（大樹ツリー）', flat.length + ' ノード', '森の核で解放する永続の力。「兆し」の枝・果実園の枝・層の枝も含む全ノード。', flat.map(function(n){
      var req = (n.req && n.req.length) ? n.req.map(function(r){ return TREE[r] ? TREE[r].name : r; }).join(' ／ ') : 'なし';
      return wRow(n.name, 'コスト 森の核 ' + n.cost + ' 個 ・ 前提：' + req, n.desc, !!state.tree[n.id], state.tree[n.id] ? '解放済み' : '未解放');
    }).join(''));
    /* 天井ツリー */
    html += wSection('天井ツリー', CEILTREE.length + ' ノード', '森が旧き天井へ近づくと姿を見せる枝。コストは森の核。', CEILTREE.map(function(n){
      var req = (n.req && n.req.length) ? n.req.map(function(r){ return CEILTREE_BY_ID[r] ? CEILTREE_BY_ID[r].name : r; }).join(' ／ ') : 'なし';
      var owned = !!(state.ceiltree && state.ceiltree[n.id]);
      return wRow(n.name, 'コスト 森の核 ' + n.cost + ' 個 ・ 前提：' + req + ' ・ 出現条件：' + n.revealText, n.desc, owned, owned ? '解放済み' : '未解放');
    }).join(''));
    /* 原初掌握： the second-layer catalog is itself a spoiler —
       before the primal discovery (stats.primalDiscovered) the
       section does not exist in the wiki at all, not even as a
       title. (The abolished 天井ツリー catalog above is the known
       exception and stays as-is.) */
    if(state.stats && state.stats.primalDiscovered){
      html += wSection('原初掌握（第二層ツリー）', PRIMAL.length + ' ノード', '上限突破の先にある第二層。コストは第二層の通貨。', PRIMAL.map(function(n){
        var req = (n.req && n.req.length) ? n.req.map(function(r){ return PRIMAL_BY_ID[r] ? PRIMAL_BY_ID[r].name : r; }).join(' ／ ') : 'なし';
        var owned = !!(state.primal && state.primal[n.id]);
        var stateTxt = owned ? '解放済み' : '未解放';
        if(n.repeat && owned) stateTxt = 'Lv.' + primalLevel(n.id) + (n.repeat.maxLevel ? '／上限 ' + n.repeat.maxLevel : '');
        return wRow(n.name, 'コスト ' + n.cost + ' 個 ・ 前提：' + req, n.desc, owned, stateTxt);
      }).join(''));
    }
    host.innerHTML = named(html);
    applyWikiFilter();
    renderPriceChart();
    renderTreeChart();
  }
  function applyWikiFilter(){
    var input = $('wikiSearch');
    var q = input ? input.value.trim() : '';
    var filtering = !!q || wikiOwnedOnly;
    document.querySelectorAll('#wikiBody .wrow').forEach(function(r){
      var okQ = !q || r.textContent.indexOf(q) !== -1;
      var okO = !wikiOwnedOnly || r.getAttribute('data-owned') === '1';
      r.style.display = (okQ && okO) ? '' : 'none';
    });
    document.querySelectorAll('#wikiBody .wiki-sec').forEach(function(sec){
      var any = false;
      sec.querySelectorAll('.wrow').forEach(function(r){ if(r.style.display !== 'none') any = true; });
      sec.style.display = any ? '' : 'none';
      /* alpha.157: while filtering, a section with a visible
         match is forced open (a match must never hide inside
         a fold); with no filter active the fold state rules */
      var wrap = sec.querySelector('.wiki-rows');
      if(wrap){
        var key = sec.getAttribute('data-wkey');
        wrap.style.display = (filtering && any) ? '' : (wikiSectionClosed(key) ? 'none' : '');
      }
    });
  }
  /* ---- blessing price curve: price digit (log10) in price order ---- */
  function renderPriceChart(){
    var host = $('priceChart');
    if(!host) return;
    var once = ONCE.map(function(def){ return onceLogOf(def); }).sort(function(a, b){ return a - b; });
    var ms = MILESTONES.map(function(def){ return msLogOf(def); }).sort(function(a, b){ return a - b; });
    var Wd = 660, Ht = 340, pl = 48, pr = 16, pTop = 18, pb = 36;
    var xMax = Math.max(once.length, ms.length);
    var yTop = Math.max(once[once.length - 1], ms[ms.length - 1]);
    var yMax = Math.max(50, Math.ceil((yTop + 10) / 50) * 50);
    var X = function(v){ return pl + (v / xMax) * (Wd - pl - pr); };
    var Y = function(v){ return Ht - pb - (v / yMax) * (Ht - pTop - pb); };
    var s = '<svg class="wiki-chart" viewBox="0 0 ' + Wd + ' ' + Ht + '" role="img" aria-label="恵みの価格の推移：横軸は価格順の通し番号、縦軸は価格の桁">';
    for(var gy = 0; gy <= yMax; gy += 50){
      s += '<line class="grid" x1="' + pl + '" y1="' + Y(gy) + '" x2="' + (Wd - pr) + '" y2="' + Y(gy) + '"/>';
      s += '<text class="axis" x="' + (pl - 6) + '" y="' + (Y(gy) + 4) + '" text-anchor="end">e' + gy + '</text>';
    }
    for(var gx = 0; gx <= xMax; gx += 20){
      s += '<line class="grid" x1="' + X(gx) + '" y1="' + pTop + '" x2="' + X(gx) + '" y2="' + (Ht - pb) + '"/>';
      s += '<text class="axis" x="' + X(gx) + '" y="' + (Ht - pb + 18) + '" text-anchor="middle">' + gx + '</text>';
    }
    s += '<text class="axis" x="' + ((pl + Wd - pr) / 2) + '" y="' + (Ht - 4) + '" text-anchor="middle">価格順の通し番号</text>';
    s += '<text class="axis" x="14" y="' + ((pTop + Ht - pb) / 2) + '" text-anchor="middle" transform="rotate(-90 14 ' + ((pTop + Ht - pb) / 2) + ')">価格（桁）</text>';
    var d = once.map(function(v, i){ return (i ? 'L' : 'M') + X(i + 1).toFixed(1) + ' ' + Y(v).toFixed(1); }).join(' ');
    s += '<path class="curve" d="' + d + '"/>';
    ms.forEach(function(v, i){
      s += '<circle class="mdot" cx="' + X(i + 1).toFixed(1) + '" cy="' + Y(v).toFixed(1) + '" r="2.6"/>';
    });
    s += '<text class="ptlab" x="' + (X(once.length) - 4) + '" y="' + (Y(once[once.length - 1]) - 8) + '" text-anchor="end">一度きりの恵み ' + once.length + '種（最高 e' + Math.round(once[once.length - 1]) + '）</text>';
    s += '<text class="ptlab" x="' + (X(ms.length) - 4) + '" y="' + (Y(ms[ms.length - 1]) + 16) + '" text-anchor="end">節目の恵み ' + ms.length + '種（最高 e' + Math.round(ms[ms.length - 1]) + '）</text>';
    s += '</svg>';
    host.innerHTML = s;
    var cap = $('priceCaption');
    if(cap) cap.textContent = '一度きりの恵みは ' + sciOfLog(once[0]) + ' しずくから ' + sciOfLog(once[once.length - 1]) + ' しずくまで、節目の恵みは ' + sciOfLog(ms[0]) + ' から ' + sciOfLog(ms[ms.length - 1]) + ' しずくまで分布しているわ。中央値（' + Math.ceil(once.length / 2) + ' 番目）は ' + sciOfLog(once[Math.floor(once.length / 2)]) + ' しずくよ。';
  }
  /* ---- tree cumulative cost: cores spent unlocking cheapest-first ---- */
  function renderTreeChart(){
    var host = $('treeChart');
    if(!host) return;
    var flat = treeRowsFlat();
    var sorted = flat.slice().sort(function(a, b){ return a.cost - b.cost; });
    var total = 0, ownedCost = 0;
    var pts = sorted.map(function(n, i){
      total += n.cost;
      if(state.tree[n.id]) ownedCost += n.cost;
      return { n: i + 1, cum: total };
    });
    var ownedCount = flat.filter(function(n){ return !!state.tree[n.id]; }).length;
    var Wd = 660, Ht = 320, pl = 56, pr = 16, pTop = 18, pb = 36;
    var xMax = pts.length;
    var yMax = Math.ceil(total / 1000) * 1000;
    var yStep = yMax > 4000 ? 1000 : 500;
    var X = function(v){ return pl + (v / xMax) * (Wd - pl - pr); };
    var Y = function(v){ return Ht - pb - (v / yMax) * (Ht - pTop - pb); };
    var s = '<svg class="wiki-chart" viewBox="0 0 ' + Wd + ' ' + Ht + '" role="img" aria-label="ツリーの累積コスト：横軸は解放ノード数、縦軸は森の核の累積コスト">';
    for(var gy = 0; gy <= yMax; gy += yStep){
      s += '<line class="grid" x1="' + pl + '" y1="' + Y(gy) + '" x2="' + (Wd - pr) + '" y2="' + Y(gy) + '"/>';
      s += '<text class="axis" x="' + (pl - 6) + '" y="' + (Y(gy) + 4) + '" text-anchor="end">' + gy.toLocaleString('ja-JP') + '</text>';
    }
    for(var gx = 0; gx <= xMax; gx += 20){
      s += '<line class="grid" x1="' + X(gx) + '" y1="' + pTop + '" x2="' + X(gx) + '" y2="' + (Ht - pb) + '"/>';
      s += '<text class="axis" x="' + X(gx) + '" y="' + (Ht - pb + 18) + '" text-anchor="middle">' + gx + '</text>';
    }
    s += '<text class="axis" x="' + ((pl + Wd - pr) / 2) + '" y="' + (Ht - 4) + '" text-anchor="middle">解放ノード数（安い順）</text>';
    s += '<text class="axis" x="14" y="' + ((pTop + Ht - pb) / 2) + '" text-anchor="middle" transform="rotate(-90 14 ' + ((pTop + Ht - pb) / 2) + ')">累積コスト（森の核）</text>';
    var d = pts.map(function(p, i){ return (i ? 'L' : 'M') + X(p.n).toFixed(1) + ' ' + Y(p.cum).toFixed(1); }).join(' ');
    s += '<path class="curve-gold" d="' + d + '"/>';
    s += '<circle class="cdot" cx="' + X(ownedCount) + '" cy="' + Y(ownedCost) + '" r="6"/>';
    var labX = Math.min(X(ownedCount) + 10, Wd - 190);
    s += '<text class="clab" x="' + labX + '" y="' + Math.max(Y(ownedCost) - 10, 14) + '">今の' + playerName() + '（' + ownedCount + ' ノード ／ ' + ownedCost.toLocaleString('ja-JP') + ' 個分）</text>';
    s += '<text class="ptlab" x="' + (X(xMax) - 4) + '" y="' + (Y(total) - 8) + '" text-anchor="end">全 ' + xMax + ' ノード ＝ ' + total.toLocaleString('ja-JP') + ' 個</text>';
    s += '</svg>';
    host.innerHTML = s;
    var cap = $('treeCaption');
    if(cap) cap.textContent = '根の力は全 ' + xMax + ' ノードで合計 ' + total.toLocaleString('ja-JP') + ' 個の森の核が必要よ。今の' + playerName() + 'は ' + ownedCount + ' ノード解放済みで、使った核は ' + ownedCost.toLocaleString('ja-JP') + ' 個分（全体の ' + (total ? Math.round(ownedCost / total * 1000) / 10 : 0) + '%）。一番高いノードは ' + sorted[sorted.length - 1].name + '（' + sorted[sorted.length - 1].cost + ' 個）よ。';
  }
  (function initWiki(){
    var search = $('wikiSearch');
    if(search) search.addEventListener('input', applyWikiFilter);
    /* alpha.157: the per-section fold toggle (delegated — the
       wiki body is rebuilt on every open) */
    var wbody = $('wikiBody');
    if(wbody) wbody.addEventListener('click', function(e){
      var btn = e.target && e.target.closest ? e.target.closest('.wiki-fold') : null;
      if(!btn) return;
      var key = btn.getAttribute('data-wkey');
      wikiClosed[key] = !wikiSectionClosed(key);
      var sec = btn.closest('.wiki-sec');
      if(sec){
        sec.classList.toggle('wclosed', wikiClosed[key]);
        btn.textContent = wikiClosed[key] ? '▶' : '▼';
        btn.setAttribute('aria-expanded', wikiClosed[key] ? 'false' : 'true');
      }
      applyWikiFilter();
    });
    var bAll = $('wikiShowAll'), bOwn = $('wikiShowOwned');
    if(bAll) bAll.addEventListener('click', function(){ wikiOwnedOnly = false; bAll.classList.add('active'); if(bOwn) bOwn.classList.remove('active'); applyWikiFilter(); });
    if(bOwn) bOwn.addEventListener('click', function(){ wikiOwnedOnly = true; bOwn.classList.add('active'); if(bAll) bAll.classList.remove('active'); applyWikiFilter(); });
  })();

