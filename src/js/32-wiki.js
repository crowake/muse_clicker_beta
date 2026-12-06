"use strict";
  /* ================= wiki （図鑑） =================
     Every list below is generated from the live definitions at the
     moment the tab opens — UPGRADES, ONCE, MILESTONES, ACHS, TREE,
     CEILTREE, MTREE — so the wiki can never drift from the game:
     rebalance a definition and the list (and the CSV exports, which
     are built from the same rows) follow on the next open. The
     growth curve is the base scenario only: all nine regular
     upgrades levelled together, milestone doublings included, no
     one-time blessings / trees / achievements / production exponent
     — with the player's current position plotted on top from the
     live perSecond(), so the gap between the curve and the dot is
     exactly what those other systems add. */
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
  function wSection(title, count, note, rowsHtml){
    return '<div class="wiki-sec"><h3>' + wEsc(title) + '<span class="wcnt">' + count + '</span></h3>'
      + (note ? '<p class="note">' + wEsc(note) + '</p>' : '') + rowsHtml + '</div>';
  }
  function achNeedText(a){
    if(a.cat === 'dew') return '条件：累計生産が 10^' + a.threshold + ' しずくに到達';
    if(a.cat === 'reach') return '条件：周回の生産が e' + a.threshold + ' に到達';
    if(a.decMetric) return '条件：' + a.threshold.toFixed(2) + ' ' + a.unit;
    return '条件：' + fmt(a.threshold) + ' ' + a.unit;
  }
  function achBonusText(a){
    var parts = [];
    if(a.logBonus) parts.push('全生産の対数 +' + a.logBonus + '（全生産 ×10）');
    else if(a.bonus && a.bonus.pct) parts.push((BONUS_LABEL[a.bonus.type] || a.bonus.type) + ' +' + a.bonus.pct + '%');
    if(a.reward) parts.push(a.reward);
    return parts.join(' ・ ');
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
    /* 一度きりの恵み */
    var onceSorted = ONCE.slice().sort(function(a, b){ return onceLogOf(a) - onceLogOf(b); });
    html += wSection('一度きりの恵み', ONCE.length + ' 種', '周回ごとに一度だけ受けられる加護。価格は素価格（恵みの割引前）。', onceSorted.map(function(def){
      var price = def.costLog != null ? ('10^' + def.costLog) : fmt(def.cost);
      return wRow(def.name, '価格 ' + price + ' しずく ・ ' + fxText(def), def.desc, !!state.once[def.id], state.once[def.id] ? '受けた' : '未入手');
    }).join(''));
    /* 節目の恵み */
    html += wSection('節目の恵み', MILESTONES.length + ' 種', '通常強化が節目のレベルに達すると現れる恵み。価格は到達レベルの素価格 ×10。', MILESTONES.map(function(def){
      var u = UPG_BY_ID[def.upg];
      var owned = !!(state.ms && state.ms[def.id]);
      var reached = (state.lv[def.upg] || 0) >= def.need;
      var meta = '対象：' + u.name + ' Lv.' + def.need + ' 到達 ・ 価格 約' + sciOfLog(msLogOf(def)) + ' しずく ・ 効果：' + u.name + 'の生産 ×' + def.mult;
      return wRow(def.name, meta, msDesc(def), owned, owned ? '受けた' : (reached ? '到達済み・未入手' : '未到達'));
    }).join(''));
    /* 実績（カテゴリ別） */
    ACH_CATS.forEach(function(cat){
      var rows = ACHS.filter(function(a){ return a.cat === cat.id; });
      html += wSection('実績 ― ' + cat.label, rows.length + ' 種', 'ボーナスはカテゴリ共通：' + (cat.logBonus ? '全生産の対数 +' + cat.logBonus + '（1段ごと）' : (BONUS_LABEL[cat.bonus.type] || cat.bonus.type) + ' +' + cat.bonus.pct + '%（1段ごと）') + '。実績は自然転輪しても消えない。', rows.map(function(a){
        var meta = achNeedText(a);
        var bt = achBonusText(a);
        if(bt) meta += ' ・ ' + bt;
        return wRow(a.name, meta, '', !!state.ach[a.id], state.ach[a.id] ? '達成' : '未達成');
      }).join(''));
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
    renderGrowthChart();
    renderPriceChart();
    renderTreeChart();
  }
  function applyWikiFilter(){
    var input = $('wikiSearch');
    var q = input ? input.value.trim() : '';
    document.querySelectorAll('#wikiBody .wrow').forEach(function(r){
      var okQ = !q || r.textContent.indexOf(q) !== -1;
      var okO = !wikiOwnedOnly || r.getAttribute('data-owned') === '1';
      r.style.display = (okQ && okO) ? '' : 'none';
    });
    document.querySelectorAll('#wikiBody .wiki-sec').forEach(function(sec){
      var any = false;
      sec.querySelectorAll('.wrow').forEach(function(r){ if(r.style.display !== 'none') any = true; });
      sec.style.display = any ? '' : 'none';
    });
  }
  /* ---- growth curve: base scenario, computed in log space ---- */
  var WIKI_LEVELS = [1, 2, 3, 5, 7, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 300, 400, 500, 750, 1000];
  function wikiMsMultAt(upgId, L){
    var m = 1;
    MS_TABLE.forEach(function(t){
      if(t.upg !== upgId) return;
      t.steps.forEach(function(s){ if(L >= s[0]) m *= 2; });
    });
    return m;
  }
  function wikiGrowthPoints(){
    return WIKI_LEVELS.map(function(L){
      var logs = [];
      UPGRADES.forEach(function(u){
        var n = Math.min(L, u.max || Infinity);
        if(n <= 0) return;
        logs.push(Math.log10(u.base) + n * Math.log10(u.growth) - Math.log10(u.growth - 1) + Math.log10(1 - Math.pow(u.growth, -n)));
      });
      var mx = Math.max.apply(null, logs), sum = 0;
      logs.forEach(function(x){ sum += Math.pow(10, x - mx); });
      var lv = function(id){ return Math.min(L, UPG_BY_ID[id].max || Infinity); };
      var base = lv('spirit') * wikiMsMultAt('spirit', lv('spirit')) + lv('starspirit') * 8 * wikiMsMultAt('starspirit', lv('starspirit'));
      var psLog = -Infinity;
      if(base > 0){
        var pct = 1 + lv('roots') * 0.25 * wikiMsMultAt('roots', lv('roots')) + lv('mycelium') * 0.12 * wikiMsMultAt('mycelium', lv('mycelium'));
        var all = (1 + lv('crystal') * 0.20 * wikiMsMultAt('crystal', lv('crystal'))) * (1 + lv('sunres') * 0.15 * wikiMsMultAt('sunres', lv('sunres')));
        psLog = Math.log10(base) + Math.log10(pct) + Math.log10(all);
      }
      return { L: L, costLog: mx + Math.log10(sum), psLog: psLog };
    }).filter(function(p){ return isFinite(p.psLog); });
  }
  /* alpha.125: hard ceiling for the growth chart's axes, in log10
     units. bnLog10 itself has no ceiling (the BN exponent is a raw
     double), so an axis that simply follows the player's position
     lets the grid loops below mint one line per 50 log without
     bound: past log10 ~2.5e8 the SVG string hit the engine's
     length limit and opening the wiki threw (RangeError), taking
     all three charts with it. With this cap the loop counts are
     derivable constants (<= cap/50 + 1 per axis), and a position
     beyond the cap is pinned to the edge — the exact values stay
     in the dot label and in the caption. The cap sits far above
     the designed range (the pre-breakthrough ceiling is log10
     ~308; the base curve itself ends at costLog 326.5), so inside
     the normal range the rendering is unchanged. */
  var WIKI_AXIS_LOG_CAP = 1000;
  function renderGrowthChart(){
    var host = $('growthChart');
    if(!host) return;
    var pts = wikiGrowthPoints();
    var curX = bnLog10(state.stats.totalDew); if(curX === -Infinity) curX = 0;
    var curY = bnLog10(perSecond()); if(curY === -Infinity) curY = 0;
    var Wd = 660, Ht = 380, pl = 48, pr = 16, pTop = 18, pb = 36;
    var xMax = Math.min(WIKI_AXIS_LOG_CAP, Math.max(60, Math.ceil((Math.max(pts[pts.length - 1].costLog, curX) + 10) / 50) * 50));
    var yStep = 50;
    var yMax = Math.min(WIKI_AXIS_LOG_CAP, Math.max(20, Math.ceil((Math.max(pts[pts.length - 1].psLog, curY) + 5) / yStep) * yStep));
    if(yMax <= 100) yStep = 20;
    var X = function(v){ return pl + (v / xMax) * (Wd - pl - pr); };
    var Y = function(v){ return Ht - pb - (v / yMax) * (Ht - pTop - pb); };
    var s = '<svg class="wiki-chart" viewBox="0 0 ' + Wd + ' ' + Ht + '" role="img" aria-label="雫の成長曲線：横軸は累計投資しずくの桁、縦軸は毎秒生産の桁">';
    for(var gx = 0; gx <= xMax; gx += 50){
      s += '<line class="grid" x1="' + X(gx) + '" y1="' + pTop + '" x2="' + X(gx) + '" y2="' + (Ht - pb) + '"/>';
      s += '<text class="axis" x="' + X(gx) + '" y="' + (Ht - pb + 18) + '" text-anchor="middle">e' + gx + '</text>';
    }
    for(var gy = 0; gy <= yMax; gy += yStep){
      s += '<line class="grid" x1="' + pl + '" y1="' + Y(gy) + '" x2="' + (Wd - pr) + '" y2="' + Y(gy) + '"/>';
      s += '<text class="axis" x="' + (pl - 6) + '" y="' + (Y(gy) + 4) + '" text-anchor="end">e' + gy + '</text>';
    }
    s += '<text class="axis" x="' + ((pl + Wd - pr) / 2) + '" y="' + (Ht - 4) + '" text-anchor="middle">累計投資しずく（桁）</text>';
    s += '<text class="axis" x="14" y="' + ((pTop + Ht - pb) / 2) + '" text-anchor="middle" transform="rotate(-90 14 ' + ((pTop + Ht - pb) / 2) + ')">毎秒生産（桁）</text>';
    var d = pts.map(function(p, i){ return (i ? 'L' : 'M') + X(p.costLog).toFixed(1) + ' ' + Y(p.psLog).toFixed(1); }).join(' ');
    s += '<path class="curve" d="' + d + '"/>';
    pts.forEach(function(p){
      if([10, 50, 200, 1000].indexOf(p.L) === -1) return;
      s += '<circle cx="' + X(p.costLog) + '" cy="' + Y(p.psLog) + '" r="3" fill="var(--emerald)"/>';
      s += '<text class="ptlab" x="' + (X(p.costLog) + 6) + '" y="' + (Y(p.psLog) - 6) + '">全強化 Lv.' + p.L + '</text>';
    });
    /* alpha.125: a position past the axis cap is pinned to the
       edge; the label still prints the exact values. */
    var dotX = Math.min(curX, xMax), dotY = Math.min(curY, yMax);
    s += '<circle class="cdot" cx="' + X(dotX) + '" cy="' + Y(dotY) + '" r="6"/>';
    var labX = Math.min(X(dotX) + 10, Wd - 130), labAnchor = 'start';
    s += '<text class="clab" x="' + labX + '" y="' + Math.max(Y(dotY) - 10, 14) + '" text-anchor="' + labAnchor + '">今の' + playerName() + '（e' + curX.toFixed(1) + ' ／ 毎秒 e' + curY.toFixed(1) + '）</text>';
    s += '</svg>';
    host.innerHTML = s;
    var cap = $('growthCaption');
    if(cap) cap.textContent = '今の' + playerName() + '：生涯の累計生産 ' + sciOfLog(curX) + ' しずく ・ 現在の毎秒生産 ' + fmt(perSecond()) + ' しずく。素の曲線の到達点（全強化 Lv.1000 そろい）は累計投資 約' + sciOfLog(pts[pts.length - 1].costLog) + ' しずくで毎秒 約' + sciOfLog(pts[pts.length - 1].psLog) + ' しずく——その先は恵み・ツリー・実績・生産指数が運ぶ領域よ。'
      + ((curX > xMax || curY > yMax) ? '今の' + playerName() + 'の位置はこの図の軸の範囲を超えているため、ドットは端に寄せて描いているわ。' : '');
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
    var bAll = $('wikiShowAll'), bOwn = $('wikiShowOwned');
    if(bAll) bAll.addEventListener('click', function(){ wikiOwnedOnly = false; bAll.classList.add('active'); if(bOwn) bOwn.classList.remove('active'); applyWikiFilter(); });
    if(bOwn) bOwn.addEventListener('click', function(){ wikiOwnedOnly = true; bOwn.classList.add('active'); if(bAll) bAll.classList.remove('active'); applyWikiFilter(); });
  })();

