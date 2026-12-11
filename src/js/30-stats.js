"use strict";
  /* ================= stats ================= */
  /* alpha.101: the value form is fmtMultCore (02-numbers.js) —
     the card-4 rule (comma-grouped at or below 10^9, 10^N
     above), independent of the notation setting. The old form
     switched to fmt() at 10000, so a multiplier's reading
     changed with the quantity notation; that leak is closed.
     fmtMult remains the form for the OTHER screens that call
     it (shop, bees). alpha.192: the stats table itself no
     longer uses it — see statMult below. */
  function fmtMult(m){
    return '×' + fmtMultCore(m);
  }
  /* alpha.192: inside the stats table — and only there —
     every value follows the player's notation setting
     （あけ決定）, multipliers included. The card-4 10^N axis
     above stays the form on every other screen (fmtMultCore
     itself is untouched, as are the Wiki graph axes and the
     other classified exceptions); a table that mixes ×10^N
     factors with setting-form quantities reads as two
     languages side by side. The plain range keeps the bare
     decimal it has always printed — below 10^4, and for
     every sub-1 factor: plain decimals read the same in
     every notation (fmt's own small branch prints plain
     numbers too), and fmt floors its small branch, which a
     factor like a 0.02 discount must never lose. Past the
     plain range the value goes through fmt(), the setting's
     own form — sci reads 5.01e26, ja the 和風 units (with
     fmt's own fall back to the exponent form past 無量大数）,
     trion / abc their suffixes (likewise falling back).
     The exponent-itself row (the 生産指数ブースト's +N.NNN
     log adds) is exempt by design: there the exponent IS
     the value on show, so it keeps its bare decimals. */
  function statMultBN(b){
    b = toBN(b);
    if(!b.m) return '0';
    if(b.e < 4) return fmtMultCore(bnNumCapped(b, 1e9));
    return fmt(b);
  }
  function statMultCore(m){
    if(typeof m !== 'number' || isNaN(m)) return String(m);
    if(!isFinite(m)) return m > 0 ? '∞' : '-∞';
    return statMultBN(bnFromNumber(m));
  }
  function statMult(m){
    return '×' + statMultCore(m);
  }
  /* The harvest passives' factor on this screen: the young
     range keeps fmtPassiveMult's deliberate decimal rule
     (plain decimals there are notation-neutral); the large
     branch follows the setting like every other factor in
     the table instead of taking fmtMultCoreBN's 10^N. */
  function statPassiveMult(id){
    var m = passiveMult(id);
    if(isFinite(m) && m < 1000) return fmtPassiveMult(id);
    return statMultBN(bnFromLog10(passiveLog(id)));
  }
  function onceOwnedNow(){
    var n = 0;
    ONCE.forEach(function(def){ if(state.once[def.id]) n++; });
    return n;
  }
  var lastOnceStatsSig = null;
  function renderOnceStats(){
    var box = $('onceStatsList');
    if(!box) return;
    var owned = ONCE.filter(function(def){ return state.once[def.id]; });
    var ownedMs = MILESTONES.filter(function(def){ return state.ms[def.id]; });
    var sig = owned.map(function(def){ return def.id; }).join(',') + '|' + ownedMs.map(function(def){ return def.id; }).join(',') + '|' + (capRevealed() ? 'R' : 'H');
    if(sig === lastOnceStatsSig && box.children.length) return;
    lastOnceStatsSig = sig;
    box.innerHTML = '';
    if(!owned.length && !ownedMs.length){
      var p = document.createElement('p');
      p.className = 'note';
      p.style.margin = '0';
      p.textContent = 'まだ受けていないわ。強化タブの「一度きりの恵み」から受けられるの。';
      box.appendChild(p);
      return;
    }
    owned.forEach(function(def){
      var row = document.createElement('div');
      row.className = 'upg done';
      row.innerHTML =
        '<div class="ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8.5" stroke="#c9a227" stroke-width="1.8"/><path d="M12 6.5l1.7 3.4 3.8.6-2.7 2.7.6 3.8L12 15.4 8.6 17l.6-3.8-2.7-2.7 3.8-.6z" fill="#e9b949"/></svg></div>' +
        '<div class="body"><div class="name">' + onceName(def) + '<span class="owned">恵み中</span></div>' +
        '<div class="desc">' + (onceMasked(def) ? '名も、力も、まだ伏せられている。' : fxText(def) + '（価格 ' + fmt(onceCost(def)) + ' しずく）') + '</div></div>';
      row.innerHTML = named(row.innerHTML);
      rowHelpTap(row, null, 'help-once');
      box.appendChild(row);
    });
    ownedMs.forEach(function(def){
      var row = document.createElement('div');
      row.className = 'upg done';
      row.innerHTML =
        '<div class="ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="#a87f14" stroke-width="1.8" stroke-linecap="round"><path d="M12 21c0-6 1-10 5-14"/><path d="M12 13C9 13 6.5 11 6 7.5 9.5 7.5 12 9.5 12 13Z" fill="#c9a227" stroke="none"/><path d="M13 8c.3-3 2-5 5-5.5C18 6 16.5 8 13 8Z" fill="#e9b949" stroke="none"/></svg></div>' +
        '<div class="body"><div class="name">' + def.name + '<span class="owned">恵み中</span></div>' +
        '<div class="desc">' + UPG_BY_ID[def.upg].name + 'の生産 ×' + def.mult + '（Lv.' + def.need + ' 到達の節目の恵み・価格 ' + fmt(msCost(def)) + ' しずく）</div></div>';
      row.innerHTML = named(row.innerHTML);
      rowHelpTap(row, null, 'help-once');
      box.appendChild(row);
    });
  }
  var statsRowCache = null;
  /* alpha.189: the stats table is sectioned （基本／生産の内訳／
     恵みと割引／実績と到達／蜂／土壌・発掘／果樹園／鳥／巡る蔦） —
     a section head is a row whose label starts with '§' and which
     carries no value cell. Soft-capped values are annotated in
     place (survey 案1): the part a cap is holding down is wrapped
     in a .stat-cap span with the un-capped figure beside it, and
     the row's third slot carries 'html' so its cell is written as
     innerHTML. Annotations appear only past the survey's
     thresholds, so an un-capped forest reads exactly as before.
     Display only: every number is read from the existing derived
     functions — no return value changes, no state is written. */
  function statCapSpan(s){ return '<span class="stat-cap">' + s + '</span>'; }
  function statNum2(x){ return String(Math.round(x * 100) / 100); }
  function statPct1(v){ return (Math.round(v * 1000) / 10) + '%'; }
  /* A parenthesised breakdown naming only the parts actually in
     force (non-zero), each as its own multiplier factor — the
     蜂の力／鳥の力 pane form, carried into the table. */
  function statLogParts(parts){
    var out = [];
    parts.forEach(function(p){
      if(p[1] > 1e-9) out.push(p[0] + ' ×' + statMultBN(bnFromLog10(p[1])));
    });
    return out.length ? '（' + out.join(' ／ ') + '）' : '';
  }
  /* The equipped items' combined effect, one chunk per property
     kind — only the kinds actually in force （あけ's rule: 効果を
     発揮しているものだけ). The chunks are built by the dig
     module's digEquipTotalsParts (the existing aggregates —
     digPropLogSum / digFactorMult / digOffcapSec — formatted),
     the very same call the equipment pane prints under its
     equipped list, so the two screens can never disagree. */
  function statEquipParts(){
    return (typeof digEquipTotalsParts === 'function') ? digEquipTotalsParts() : [];
  }
  function renderStats(){
    var rows = [];
    function sec(name){ rows.push(['§' + name, '']); }
    function row(label, value, html){
      rows.push(html ? [label, value, 'html'] : [label, value]);
    }
    /* ================= 基本 ================= */
    sec('基本');
    row('総クリック数', fmt(state.stats.totalClicks));
    /* alpha.107: the player's own taps only (bee auto-taps and
       offline settlement taps ride inside 総クリック数 but
       never reach this counter — see 31-click.js). A plain
       counter: nothing reads it back. */
    row('手動タップ数', fmt(state.stats.manualClicks || BN_ZERO));
    row('総生産量（累計しずく）', fmt(state.stats.totalDew));
    row('この周回の生産量', fmt(state.run.dew));
    row('咲かせた花（累計）', fmt(state.stats.totalFlowers));
    row('プレイ時間', fmtTime(state.stats.playSeconds));
    /* alpha.102: the real-time clocks ride beside the
       game-time one — 実プレイ時間 is wall-clock time at the
       keyboard (no time-acceleration scaling), and the total
       adds every offline settlement's raw elapsed seconds */
    row('実プレイ時間', fmtTime(state.stats.realPlaySeconds || 0));
    row('総プレイ時間（オフライン込み）', fmtTime((state.stats.realPlaySeconds || 0) + (state.stats.offlineSeconds || 0)));
    row('自然転輪回数', fmt(state.stats.ascensions));
    row('獲得した森の核（累計）', fmt(state.stats.totalCores));
    row('所持している森の核', fmt(state.cores));
    row('購入した通常強化（累計）', fmt(state.stats.upgradesBought));
    row('ランダムイベント遭遇', fmt(state.stats.eventsSeen || 0) + ' 回（うちアルラウネ ' + fmt(state.stats.alrauneSeen || 0) + ' 回）');
    /* ================= 生産の内訳 ================= */
    sec('生産の内訳');
    row('1タップの実り', fmt(clickGain()));
    row('毎秒の生産', fmt(perSecond()) + ' / 秒');
    row('花のごほうび', fmt(flowerBonus()) + ' しずく / 輪');
    /* alpha.189: the breakdown names the specialized share too —
       tapPct() has always summed three sources (tree / blessing /
       tsuru.link), and with the third unnamed the parts did not
       add up to the printed total. */
    var tpT = tapPct(), tpTree = treeTapPct(), tpOnce = onceTapPct(), tpSp = (typeof spKindTapLinkFrac === 'function') ? spKindTapLinkFrac() : 0;
    row('タップ連動（毎秒の自動生産の割合）', tpT > 0 ? ('+' + Math.round(tpT * 100) + '%（ツリー +' + Math.round(tpTree * 100) + '% ／ 恵み +' + Math.round(tpOnce * 100) + '%' + (tpSp > 0 ? ' ／ 特化 +' + (Math.round(tpSp * 1000) / 10) + '%' : '') + '）— タップで毎秒生産の割合も得る。フラワーフィーバーは連動分も含めたタップ全体にかかる') : 'なし（ツリーの連動の枝／連動の恵みで増える）');
    /* alpha.189: the exponent row's breakdown names its fourth
       source (the specialized share, spExpDeltaE) so the parts
       add up to the total, and the planted share's n/(n+2)
       saturation is annotated once it passes 80% (n >= 8).
       expBoost() itself is read, never changed. */
    var ebTot = expBoost(), ebTree = treeExpBoost(), ebOnce = onceExpBoost();
    var ebDisc = !!(state.stats && state.stats.primalDiscovered);
    var ebSp = (typeof spExpDeltaE === 'function') ? spExpDeltaE() : 0;
    if(ebTot > 0){
      var ebTxt = '指数 + ' + ebTot.toFixed(3) + '（ツリー +' + ebTree.toFixed(3) + ' ／ 恵み +' + ebOnce.toFixed(3) + (ebDisc ? ' ／ 第二層 +' + mtreeExpBoost().toFixed(3) : '');
      var ebHtml = false;
      if(ebSp > 0){
        var ebN = spSeedCountOf('all', Date.now());
        var ebPlants = (typeof spDeltaEPlants === 'function') ? spDeltaEPlants() : 0;
        if(ebN >= 8 && ebPlants > 0){
          ebTxt += ' ／ ' + statCapSpan('特化 +' + ebSp.toFixed(3) + '（株分は飽和 ' + Math.round(ebN / (ebN + 2) * 100) + '%）');
          ebHtml = true;
        } else {
          ebTxt += ' ／ 特化 +' + ebSp.toFixed(3);
        }
      }
      ebTxt += '）— 生産量は 生産量^(1＋指数) で計算';
      row('生産指数ブースト（指数への加算）', ebTxt, ebHtml);
    } else {
      row('生産指数ブースト（指数への加算）', 'なし（ツリーの指数ノード／指数の恵み' + (ebDisc ? '／第二層' : '') + 'で増える）');
    }
    /* alpha.189: the production log boost — the second layer's
       main lift — had no seat anywhere: neither its total nor
       its parts (envLog / cycleLog / skill amplification / the
       repeatable nodes / the equipment log share) could be read
       off any screen. One row, parts named only when in force,
       the remainder folded into その他. */
    var plb = prodLogBoost();
    if(plb > 0){
      var plbRep = 0;
      if(state.primalLv){
        for(var pri = 0; pri < PRIMAL.length; pri++){
          var prn = PRIMAL[pri];
          if(!prn.repeat) continue;
          var prlv = state.primalLv[prn.id] || 0;
          if(prlv > 0) plbRep += repeatEffectAt(prn, prlv);
        }
      }
      var plbEnv = state.vine2 ? (Number(state.vine2.envLog) || 0) : 0;
      /* alpha.215: the cycle part is the EFFECTIVE blessing
         (vine2CycleLogEff), so the named parts still sum to
         the total the row reports */
      var plbCyc = state.vine2 ? vine2CycleLogEff(state.vine2) : 0;
      var plbAmp = 0;
      if(state.vine2 && state.vine2.skills){
        if(state.vine2.skills.sk_bloom) plbAmp += skillAmpLog('bloom');
        if(state.vine2.skills.sk_star) plbAmp += skillAmpLog('star');
      }
      var plbEq = state.dig ? digEquipLogSum() : 0;
      var plbRest = plb - (achLogBonus() + plbRep + plbEnv + plbCyc + plbAmp + plbEq);
      row('生産の対数ブースト', '全生産 ×' + statMultBN(bnFromLog10(plb)) + statLogParts([
        ['実績', achLogBonus()], ['反復ノード', plbRep], ['巡る蔦の環境', plbEnv], ['輪の恵み', plbCyc],
        ['スキル増幅', plbAmp], ['装備', plbEq], ['その他', plbRest]
      ]));
    }
    row('節目の恵みの倍率', UPGRADES.map(function(u){ return u.name + ' ' + statMult(msMult(u.id)); }).join(' ／ '));
    /* ================= 恵みと割引 ================= */
    sec('恵みと割引');
    row('受けた一度きりの恵み（この周回）', onceOwnedNow() + ' / ' + ONCE.length + ' 種');
    row('一度きりの恵み 購入回数（累計）', fmt(state.stats.onceBought || 0) + ' 回');
    row('一度きりの恵み（最大同時・周回）', fmt(state.stats.maxOnceOwned) + ' 種');
    row('恵みの倍率（タップ／自動／花）', statMult(onceMult('click')) + ' ／ ' + statMult(onceMult('auto')) + ' ／ ' + statMult(onceMult('flower')));
    /* alpha.182: the discount factors print through fmtMult —
       the raw product (0.5 x 0.2 x 0.2) stringified to
       0.020000000000000004 before. Display only; the factors
       themselves are untouched. */
    row('ツリー割引（通常強化の価格）', upgPriceMult() >= 1 ? 'なし' : statMult(upgPriceMult()) + '（' + Math.round((1 - upgPriceMult()) * 100) + '%引き）');
    row('ツリー割引（恵みの価格）', oncePriceMult() >= 1 ? 'なし' : statMult(oncePriceMult()) + '（' + Math.round((1 - oncePriceMult()) * 100) + '%引き）');
    /* ================= 実績と到達 ================= */
    sec('実績と到達');
    row('実績達成数', achCount() + ' / ' + ACHS.length);
    /* alpha.170: the requirement value goes through fmt like
       everywhere else it appears (alpha.163 put the card note
       and the status line on the notation setting; this glossary
       row was the last hardcoded 1億 left). */
    row('自然転輪必要量', 'この周回で' + fmt(ascRequirement()) + 'しずく生産（毎回固定・割引なし）');
    row('上限突破（到達実績の報酬）', capBreakTier() >= 3 ? '参まで獲得済み（上限は第3段・全生産 ×125）' : capBreakTier() >= 2 ? '弐まで獲得済み（上限は第2段・全生産 ×25／参は e125 到達実績の報酬）' : capBreakTier() >= 1 ? '獲得済み（上限は第1段・全生産 ×5／弐は e50 到達実績の報酬）' : '未獲得（e17 到達実績の報酬で解放）');
    /* alpha.192: the reach prints as the quantity it is, in
       the setting's form (the hand-built 'e' + expStr was the
       table's last fixed-notation value). The floor-of-log
       convention the reach displays have always used is kept
       — the amount is 10^floor(log). The parenthetical e308
       stays as written: the old ceiling is a story constant
       of the world (like the help text's e250), not a
       measured value. */
    row('この周回の最高到達（生産の指数）', fmt(bnFromLog10(Math.floor(maxRunLogOf(state.stats)))) + (capRevealed() ? '（旧き天井は e308）' : ''));
    /* Ceiling-related records join the table only after the first
       forced ascension has actually happened. */
    if(capRevealed()){
      row('天井到達回数', fmt(state.stats.caps || 0) + ' 回');
      row('原初回帰', state.limitBroken ? '達成——天井を超えて生産できる' : '未達');
      row(state.limitBroken ? '原初の核（累計獲得）' : '謎の通貨（累計獲得）', fmt(state.stats.mysteryTotal || 0) + ' 個（所持 ' + fmt(state.mystery || 0) + ' 個）');
    }
    /* ================= 蜂 ================= */
    /* Bee records join once the garden has ever been opened or any
       honey has ever been offered (the permanent side). */
    if(state.bee && (beeUnlocked() || bnCmp(state.bee.offered || BN_ZERO, BN_ZERO) > 0 || beeFieldCount() > 0)){
      sec('蜂');
      syncBeeAlloc();
      var ba = state.bee.alloc || { gather:0, pollinate:0, auto:0 };
      var bw2 = beeAllocW();
      var bs2 = beeAllocShares();
      var oLog2 = 1.55 * bnLog10p1(state.bee.offered || BN_ZERO);
      row('ミツバチ（巣・蜂の数）', (state.bee.hives || 1) + ' 巣／' + fmt(Math.floor(state.bee.bees || 0)) + ' 匹（受け入れ容量 ' + fmt(beeEffCap()) + ' 匹）');
      row('仕事の配分（重み）', '採蜜 重み' + (bw2.gather || 0) + '（実効 ' + beeShareText(bs2.gather || 0) + '%・' + fmt(ba.gather || 0) + ' 匹）・受粉 重み' + (bw2.pollinate || 0) + '（実効 ' + beeShareText(bs2.pollinate || 0) + '%・' + fmt(ba.pollinate || 0) + ' 匹）・オートクリック 重み' + (bw2.auto || 0) + '（実効 ' + beeShareText(bs2.auto || 0) + '%・' + fmt(ba.auto || 0) + ' 匹）');
      row('受粉した花', fmt(bnFloor(state.bee.pollinated || BN_ZERO)) + ' 輪（未受粉 ' + fmt(bnFloor(state.bee.unpollinated || BN_ZERO)) + ' 輪）');
      row('蜂蜜／捧げた累計', fmt(bnFloor(state.bee.honey || BN_ZERO)) + ' 個／' + fmt(bnFloor(state.bee.offered || BN_ZERO)) + ' 個（常駐ブースト 全生産 ×' + statMultBN(bnFromLog10(oLog2)) + '）');
      row('分蜂・分野', fmt(state.bee.swarms || 0) + ' 回／分野 ' + beeFieldCount() + ' / ' + BEE_FIELDS.length);
      /* alpha.189: the bee layer's total joins the table (the bee
         pane has it; the stats bee block listed only its parts).
         The breakdown names every source — the pane's own text
         names only 受粉の蓄え and 捧げ物の常駐， folding the
         harvest passive, the equipment share and the vine2 layer
         accumulation in unnamed. */
      var beeTot = beeBoostLog();
      if(beeTot > 0){
        var beePol = 0;
        if(beeUnlocked()){
          var beePL = bnLog10p1(state.bee.pollinated || BN_ZERO);
          if(beePL > 0) beePol = (2.0 + spKindPollCoef()) * beePL;
        }
        var beeEq = digPropLogSum('beelog');
        var beeV2 = vine2LayerLog('bee');
        var beePas = passiveLog('bee');
        var beeRest = beeTot - (beePol + oLog2 + beePas + beeEq + beeV2);
        row('蜂の力（層の合計）', '全生産 ×' + statMultBN(bnFromLog10(beeTot)) + statLogParts([
          ['受粉の蓄え', beePol], ['捧げ物の常駐', oLog2], ['収穫パッシブ', beePas], ['装備', beeEq], ['巡る蔦', beeV2], ['その他', beeRest]
        ]));
      }
    }
    /* ================= 土壌・発掘 ================= */
    /* Soil records join once the layer has ever been opened.
       alpha.132: no cap and no effective level remain — the row
       shows the depth, the held peak and the clock's current
       acceleration. alpha.189: the humus correction is annotated
       with its asymptote once it enters the tail (correction
       over 10, the H >= 5 seam) — the correction has no
       "un-capped value" by construction, so the limit itself is
       what is printed beside it. */
    var equipParts = statEquipParts();
    if(state.soil && (soilUnlocked() || soilLevel() > 0) || equipParts.length){
      sec('土壌・発掘');
      if(state.soil && (soilUnlocked() || soilLevel() > 0)){
        var sAccel = soilAccelMult();
        var hCorr = humusCorrection();
        var hHtml = hCorr > 10;
        row('土壌の深さ', soilLevel() + ' 段（ピーク ' + soilPeak() + ' 段・時間の経過でのみ育つ・全生産 ×' + statMultBN(bnFromLog10(soilBoostLog())) + '／収穫の種ボーナス +' + soilSeedBonus() + '）' + (sAccel > 1 ? '・加速 ×' + (sAccel >= 100 ? Math.round(sAccel) : sAccel.toFixed(2)) : '') + ((state.tree && state.tree.so_home) ? '・常駐化済み' : '') + '・腐葉土の補正 ' + (hHtml ? statCapSpan(hCorr.toFixed(2) + '（上限 12.5）') : hCorr.toFixed(2)) + '（転輪でも残る）', hHtml);
        /* alpha.189: the humus conversion efficiency — the
           multiplier on every scrap becoming humus — was visible
           nowhere (only its result, the per-second rate). */
        var hym = humusYieldMult();
        if(hym > 1){
          var hyParts = [];
          var hyEq = digPropLogSum('soillog') * HUMUS_SOILLOG_YIELD_PER;
          var hySp = spKindHumusLog() * HUMUS_SOILLOG_YIELD_PER;
          var hyOnce = onceAggregates().humusYield;
          if(hyEq > 0) hyParts.push('装備の腐葉効率 +' + statNum2(hyEq * 100) + '%');
          if(hySp > 0) hyParts.push('特化 +' + statNum2(hySp * 100) + '%');
          if(hyOnce > 0 && hyOnce !== 1) hyParts.push('恵み ×' + statMultCore(hyOnce));
          row('腐葉土の変換効率', '×' + statMultCore(hym) + (hyParts.length ? '（' + hyParts.join(' ／ ') + '）' : '') + '（腐葉土への変換量にかかる）');
        }
      }
      /* alpha.189: the equipment totals — until now the combined
         effect of everything equipped could not be read anywhere;
         swapping gear meant adding up to six items by head. */
      if(equipParts.length){
        row('装備の効果合計', equipParts.join(' ／ '));
      }
    }
    /* ================= 果樹園 ================= */
    var pasvKinds = [['all','全増加'],['tsuru','つる'],['spirit','精霊'],['flower','花'],['bee','蜂'],['bird','鳥'],['tsuta','蔦'],['soil','土'],['dig','発掘']];
    var pasvAny = false;
    pasvKinds.forEach(function(pk){ if(passivePt(pk[0]) > 0) pasvAny = true; });
    if(fruitUnlocked() || (state.stats && (state.stats.fruits || 0) > 0) || pasvAny){
      sec('果樹園');
      row('収穫した果実', fmt(state.stats.fruits || 0) + ' 回（種の在庫 ' + seedStockTotal() + ' 個・区画 ' + activePlants(Date.now()) + ' / ' + fruitSlots() + '・全増加の株で全生産 ×' + seedMult('all').toFixed(2) + '）');
      /* alpha.189: the harvest passives' soft cap (knee 150 on
         the raw log) was the game's largest invisible cap — the
         garden shows pt and the effective factor only. Past the
         knee the un-capped factor is printed beside the real
         one, in the cap colour. Only kinds with banked pt are
         named. */
      if(pasvAny){
        var pasvChunks = [], pasvHtml = false;
        pasvKinds.forEach(function(pk){
          var pt = passivePt(pk[0]);
          if(!(pt > 0)) return;
          var raw = passiveLogRaw(pk[0]);
          var capped = raw > 150;
          var multTxt = (pk[0] === 'soil' ? '時間側 ' : '') + '×' + statPassiveMult(pk[0]);
          if(capped){
            pasvChunks.push(pk[1] + ' ' + fmtPt(pt) + 'pt・' + statCapSpan(multTxt + '（本来 ×' + statMultBN(bnFromLog10(raw)) + '）'));
            pasvHtml = true;
          } else {
            pasvChunks.push(pk[1] + ' ' + fmtPt(pt) + 'pt・' + multTxt);
          }
        });
        row('収穫パッシブ（生涯の蓄積）', pasvChunks.join(' ／ '), pasvHtml);
      }
    }
    /* ================= 鳥 ================= */
    /* Bird records join once the flock has ever gathered or any
       seed has ever been carried (the permanent side). */
    if(state.bird && (birdUnlocked() || bnCmp(state.bird.carried || BN_ZERO, BN_ZERO) > 0)){
      sec('鳥');
      var bgLog = bnCmp(state.bird.song || BN_ZERO, BN_ZERO) > 0 ? BIRD_SONG_LOG * bnLog10p1(state.bird.song || BN_ZERO) * (state.tree.bd_song ? 1.5 : 1) : 0;
      row('鳥たち（群れ・遠方の株）', fmt(Math.floor(state.bird.birds || 0)) + ' 羽（受け入れ ' + fmt(birdCap()) + ' 羽）／遠方の株 ' + activeGroves(Date.now()) + ' / ' + groveCap());
      row('さえずりの蓄積', fmt(bnFloor(state.bird.song || BN_ZERO)) + '（全生産 ×' + statMultBN(bnFromLog10(bgLog)) + '）');
      var carLog = bnCmp(state.bird.carried || BN_ZERO, BN_ZERO) > 0 ? BIRD_CARRIED_LOG * bnLog10p1(state.bird.carried || BN_ZERO) : 0;
      row('生涯で運んだ種', fmt(bnFloor(state.bird.carried || BN_ZERO)) + ' 個（常駐ブースト 全生産 ×' + statMultBN(bnFromLog10(carLog)) + '）');
      /* alpha.189: the bird layer's total, with every source
         named — the same repair as the bee layer's row. */
      var birdTot = birdBoostLog();
      if(birdTot > 0){
        var birdEq = digPropLogSum('birdlog');
        var birdV2 = vine2LayerLog('bird');
        var birdPas = passiveLog('bird');
        var birdRest = birdTot - (bgLog + carLog + birdPas + birdEq + birdV2);
        row('鳥の力（層の合計）', '全生産 ×' + statMultBN(bnFromLog10(birdTot)) + statLogParts([
          ['さえずり', bgLog], ['運んだ種の常駐', carLog], ['収穫パッシブ', birdPas], ['装備', birdEq], ['巡る蔦', birdV2], ['その他', birdRest]
        ]));
      }
    }
    /* ================= 巡る蔦 ================= */
    /* Vine records join once the web has ever spread or any vine
       has ever been woven (the permanent side). */
    if(state.vine && (vineUnlocked() || bnCmp(state.vine.woven || BN_ZERO, BN_ZERO) > 0)){
      sec('巡る蔦');
      var vwLog = bnCmp(state.vine.web || BN_ZERO, BN_ZERO) > 0 ? VINE_WEB_LOG * bnLog10p1(state.vine.web || BN_ZERO) : 0;
      /* alpha.91: total / strands / growth are BN now — in the
         old double range the row renders exactly the strings it
         always did (0.1m precision readbacks); past it, fmt
         renders the BN finite at any magnitude, where the old
         1e15-capped readbacks froze the row at 1000兆 forever. */
      var v2TotBN = vine2Total(), v2StrBN = vine2Strands(), v2GrBN = vine2().growth || BN_ZERO;
      var v2TotTxt = bnCmp(v2TotBN, bnFromNumber(1e15)) <= 0 ? String(Math.floor(bnNumCapped(v2TotBN, 1e15) * 10) / 10) : fmt(v2TotBN);
      /* alpha.203: Math.round on the floored readback — the raw
         m x 10^e product's float dust (…99999999999999 /
         …00000000000001) printed verbatim before; the strand
         count is an exact integer, so the round restores it
         digit for digit (the digStrandText fix, same pattern). */
      var v2StrTxt = bnCmp(v2StrBN, bnFromNumber(1e15)) <= 0 ? String(Math.round(bnFloorNumCapped(v2StrBN, 1e15))) : fmt(v2StrBN);
      var v2GrTxt = bnCmp(v2GrBN, bnFromNumber(1e15)) <= 0 ? String(bnFloorNumCapped(bnMulNum(v2GrBN, 10), 1e15) / 10) : fmt(v2GrBN);
      row('蔦の巡り（この周回）', fmt(bnFloor(state.vine.web || BN_ZERO)) + '（全生産 ×' + statMultBN(bnFromLog10(vwLog)) + '）');
      row('生涯で巡らせた蔦', fmt(bnFloor(state.vine.woven || BN_ZERO)) + '（常駐ブースト 全生産 ×' + statMultBN(bnFromLog10(bnCmp(state.vine.woven || BN_ZERO, BN_ZERO) > 0 ? VINE_WOVEN_LOG * bnLog10p1(state.vine.woven || BN_ZERO) : 0)) + '）');
      row('蔦の総延長（新システム）', v2TotTxt + ' m（本数 ' + v2StrTxt + ' 本／成長 ' + v2GrTxt + ' m・兆しの力 ' + (vine2().eventPower || 0) + '）');
      /* alpha.189: the vine2 layered accumulation — the repeatable
         quests' per-layer log adds, folded unnamed into each
         layer's 力 until now. One row, layers named only when
         they hold something. */
      var layKinds = [['flower','花'],['bee','蜂'],['bird','鳥'],['seed','種'],['soil','土壌']];
      var layChunks = [];
      layKinds.forEach(function(lk){
        var lv2 = vine2LayerLog(lk[0]);
        if(lv2 > 0) layChunks.push(lk[1] + ' +' + statNum2(lv2));
      });
      if(layChunks.length){
        row('巡る蔦の蓄積（層別）', layChunks.join(' ／ ') + '（対数で各層の力に加算）');
      }
      /* alpha.189: the quest-born event boosts — the reward-side
         soft caps. Each family's stored accumulation passes
         evtBoostSat's x/(1+x/cap) before it takes effect, and
         until now neither figure could be read anywhere. The
         annotation (stored figure + cap colour) appears once
         the saturation costs a family 10% or more. */
      var evtFams = [['sign','兆し',0],['bloom','香り',0.2],['song','歌',0.2],['dew','露',0.2],['soil','息吹',0.2],['fever','熱',0.5],['rush','活性',0.5],['bonus','器',0.3]];
      var evtChunks = [], evtHtml = false;
      evtFams.forEach(function(ef){
        var x = vine2EvtBoost(ef[0]);
        if(!(x > 0)) return;
        if(ef[0] === 'sign'){
          /* sign reads at two grades: dew-kind events at cap
             0.5, the vine-added events at cap 0.2 — both are
             printed; the weaker grade saturates first and
             carries the annotation. */
          var sD = evtBoostSat('sign', 0.5), sV = evtBoostSat('sign', 0.2);
          if(x > 0 && (1 - sV / x) >= 0.1){
            evtChunks.push('兆し ' + statCapSpan('露 +' + statPct1(sD) + '・蔦 +' + statPct1(sV) + '（蓄積 +' + statPct1(x) + '）'));
            evtHtml = true;
          } else {
            evtChunks.push('兆し 露 +' + statPct1(sD) + '・蔦 +' + statPct1(sV));
          }
          return;
        }
        var eff = evtBoostSat(ef[0], ef[2]);
        if((1 - eff / x) >= 0.1){
          evtChunks.push(ef[1] + ' ' + statCapSpan('+' + statPct1(eff) + '（蓄積 +' + statPct1(x) + '）'));
          evtHtml = true;
        } else {
          evtChunks.push(ef[1] + ' +' + statPct1(eff));
        }
      });
      if(evtChunks.length){
        row('イベントブースト（クエストの蓄積）', evtChunks.join(' ／ '), evtHtml);
      }
      /* alpha.189: the repeatable-quest reward multiplier's raw
         stack joins the table — the vine pane shows the capped
         product only. The cap (x/(1+x/10) on the stack) is
         annotated once it costs 10% or more; the seed factor
         outside the cap multiplies both figures alike. */
      var rmX = (state.vine2 ? (Number(state.vine2.rewardPow) || 0) : 0) + ((typeof spKindRewardAdd === 'function') ? spKindRewardAdd() : 0);
      if(rmX > 0){
        var rmEff = vine2RewardMult();
        var rmSeedF = seedChanMult('tsuta', 'reward');
        var rmCore = rmSeedF > 0 ? rmEff / rmSeedF : 1;
        var rmRawCore = 1 + rmX;
        if(rmRawCore > 0 && (1 - rmCore / rmRawCore) >= 0.1){
          row('繰り返しクエストの報酬倍率', statMult(rmEff) + '（' + statCapSpan('本来 ' + statMult(rmRawCore * rmSeedF)) + '・蓄積 ' + statNum2(rmX) + '）', true);
        } else {
          row('繰り返しクエストの報酬倍率', statMult(rmEff) + '（蓄積 ' + statNum2(rmX) + '）');
        }
      }
    }
    var tb = $('statTable');
    var statsKey = rows.map(function(r){ return r[0]; }).join('|');
    if(!statsRowCache || statsRowCache.key !== statsKey || tb.children.length !== rows.length){
      tb.innerHTML = '';
      statsRowCache = { key: statsKey, cells: [] };
      rows.forEach(function(r){
        var tr = document.createElement('tr');
        if(r[0].charAt(0) === '§'){
          tr.className = 'stat-sec';
          var th0 = document.createElement('th');
          th0.colSpan = 2;
          th0.textContent = named(r[0].slice(1));
          tr.appendChild(th0);
          tb.appendChild(tr);
          statsRowCache.cells.push(null);
          return;
        }
        var th = document.createElement('th'); th.textContent = named(r[0]);
        var td = document.createElement('td');
        if(r[2] === 'html') td.innerHTML = named(r[1]);
        else td.textContent = named(r[1]);
        tr.appendChild(th); tr.appendChild(td);
        tb.appendChild(tr);
        statsRowCache.cells.push(td);
      });
    }else{
      rows.forEach(function(r, i){
        var cell = statsRowCache.cells[i];
        if(!cell) return;
        if(r[2] === 'html'){
          var hv = named(r[1]);
          if(cell.innerHTML !== hv) cell.innerHTML = hv;
        } else {
          setTxt(cell, r[1]);
        }
      });
    }
    renderOnceStats();
    renderNewsLog();
  }

  /* The help tab's ceiling section obeys the same spoiler gate as
     everything else: neutral placeholder until the first cap, the
     real explanation (filled in from JS, never in the static page)
     afterwards. */
  function renderHelp(force){
    if(!force && !$('page-help').classList.contains('active')) return;
    /* STAGE 4: the closed-cycle paragraph in the 巡る蔦 section
       exists only for a forest whose wheel has actually closed
       (MQ15 done); before that it is not shown at all. */
    var cycP = $('helpVineCycle');
    if(cycP) cycP.style.display = (state.vine2 && ((state.vine2.cycleTurns || 0) > 0 || (state.vine2.quests && state.vine2.quests.mq15 && state.vine2.quests.mq15.st === 'done'))) ? '' : 'none';
    var locked = $('helpCeilLocked'), body = $('helpCeilBody'), title = $('helpCeilTitle');
    if(!locked || !body) return;
    var rev = capRevealed();
    /* Every 原初掌握／第二層 mention in the help — the stray
       fragments in the other sections (gateCap), the node names
       (gateL2) and this ceiling section's revealed title/body —
       is gated on the primal discovery itself
       (stats.primalDiscovered), not on capRevealed() alone: a
       save can carry caps from before the discovery existed (a
       cap reached without 原初の恵み）, and for such a player the
       mention's very existence is the spoiler, so before the
       discovery nothing is shown at all. In the current flow the
       discovery is set by the first qualifying cap, so a
       discovered player sees exactly what capRevealed() used to
       show; gateL2 node names additionally wait for the limit
       break itself. General explanations that progression needs
       (the ungated bodies of these sections) are untouched. */
    var disc = !!(state.stats && state.stats.primalDiscovered);
    var ceilRev = rev && disc;
    document.querySelectorAll('.gateCap').forEach(function(el){ el.style.display = disc ? '' : 'none'; });
    document.querySelectorAll('.gateL2').forEach(function(el){ el.style.display = (state.limitBroken && disc) ? '' : 'none'; });
    if(title) title.textContent = ceilRev ? '原初掌握・原初回帰・原初の核' : '？？？';
    locked.style.display = ceilRev ? 'none' : '';
    body.style.display = ceilRev ? '' : 'none';
    if(ceilRev && !body.getAttribute('data-filled')){
      body.setAttribute('data-filled', '1');
      body.innerHTML = named(
        '<div class="help-word"><button type="button" class="help-word-head" aria-expanded="false">臨界と強制自然転輪</button><div class="help-word-body"><p class="note">生産が <b>e250</b> を超えると臨界が始まって、森は止まらなくなるわ。生産が<b>旧き天井（約1.8e308）</b>に届いた周回は、無秩序の自然に呑まれて<b>強制自然転輪</b>になるの。核は通常の計算で得られるし、天井に届くたびに謎の通貨も手に入るわ。</p></div></div>' +
        '<div class="help-word"><button type="button" class="help-word-head" aria-expanded="false">原初回帰（限界突破）</button><div class="help-word-body"><p class="note">天井に届いたあと姿を見せる「謎の場所」で、入口の枝を謎の通貨10個で開けると<b>原初回帰（限界突破）</b>：謎の通貨の名は「原初の核」と判明し、原初掌握が開かれて、天井を超えてどこまでも生産を伸ばせるようになるわ。第二層は、天井の先の進行と、第一層への還元（核の増加など）を支えるの。</p></div></div>' +
        '<div class="help-word"><button type="button" class="help-word-head" aria-expanded="false">原初回帰後の原初の核</button><div class="help-word-body"><p class="note"><b>原初回帰後の原初の核</b>：供給は止まらないわ。突破後は強制自然転輪が起きない代わりに、旧き天井を超えた状態で自然転輪を行うと、その周回の実りとして原初の核が得られるの。得られる数は超えた分で増えて、ちょうど天井で 1 個、そこからは超えた桁数が増えるほど膨らんで増えていく（遠くへ行くほど増え方が速くなる）。「混沌の実り」の +1 も、この獲得にそのまま乗るわ。</p></div></div>');
    }
  }

  /* ================= refresh ================= */
  /* ================= next-goal guide chip (alpha.179) ======
     One line of Muse's own words under the home speech
     bubble, naming the story's next milestone. The design is
     home-next-goal-proposal-2026-12-09.md as decided by あけ:
     placement A (under the bubble), no progress bar, no system
     label, tap opens the achievements tab on the 到達 ladder
     scrolled to the current rung (openAchGuideTarget in
     13-achievements.js; alpha.184: during stage 0 the tap
     lands on the journey-map ladder's current rung instead —
     the gates are what stage 0 is walking toward), and an
     on/off in 設定 > 描画・音
     (settings.guideChip, default on, read as !== false).
     The stage machine is monotonic — it reads only lifetime
     quantities that never decrease (totalDew, quest done
     flags, stats.primalBought), so an ascension can never
     rewind it:
       stage 0  the unlock gates, in story order 蜂→土壌→
                果樹園→鳥→蔦， until the vine is first unlocked
       stage 1  the current main quest, until mq15 is done
       stage 2  the veiled blessing beyond the mist, until it
                is bought (stats.primalBought)
       stage 3  bought — the chip is gone for good.
     Gate values are read from the definitions (tree revealLog
     / revealBandLog(), blessing costLog), never restated, so
     a gate repositioning flows into the wording on its own.
     "Unlocked once, ever" is read from the first-unlock
     achievements (alpha.176: bee_unlock_t1 and kin) with the
     live unlock predicates as the other half of the test —
     on a build (or a save) where a rung does not exist yet,
     the predicate alone carries the judgement and nothing
     breaks. Display only: nothing here writes game state. */
  var GUIDE_SYS = [
    { id:'bee',   label:'蜂',     home:'be_home',   once:'bees',        ach:'bee_unlock_t1',   unlocked:function(){ return beeUnlocked(); } },
    { id:'soil',  label:'土壌',   home:'so_home',   once:'soilbed',     ach:'soil_unlock_t1',  unlocked:function(){ return soilUnlocked(); } },
    { id:'fruit', label:'果樹園', home:'fr_garden', once:'fruitgarden', ach:'fruit_unlock_t1', unlocked:function(){ return fruitUnlocked(); } },
    { id:'bird',  label:'鳥',     home:'bd_home',   once:'birdflock',   ach:'bird_unlock_t1',  unlocked:function(){ return birdUnlocked(); } },
    { id:'vine',  label:'巡る蔦', home:'vn_home',   once:'vineroot',    ach:'vine_unlock_t1',  unlocked:function(){ return vineUnlocked(); } }
  ];
  function guideOnceDef(id){
    for(var i = 0; i < ONCE.length; i++) if(ONCE[i].id === id) return ONCE[i];
    return null;
  }
  /* A gate value as Muse speaks it: the e-form of its log
     (e20, e60.5), the story-constant notation of §4.1. */
  function guideELog(v){
    if(!isFinite(v)) v = 0;
    var r = Math.round(v * 10) / 10;
    return 'e' + (r % 1 === 0 ? String(Math.round(r)) : r.toFixed(1));
  }
  function guideEverUnlocked(sys){
    if(state.ach && state.ach[sys.ach]) return true;
    return !!sys.unlocked();
  }
  function guideGateLog(sys){
    var n = TREE[sys.home];
    if(!n) return 0;
    return (n.revealLog != null) ? n.revealLog : revealBandLog();
  }
  function guideMq15Done(){
    var q = state.vine2 && state.vine2.quests && state.vine2.quests.mq15;
    return !!(q && q.st === 'done');
  }
  function guideChipText(){
    /* stage 3: the veiled blessing is bought — guide over. */
    if(state.stats && state.stats.primalBought) return null;
    /* stage 2: something was found beyond the mist. While the
       root tree stands incomplete its line alone is spoken —
       dew cannot buy the blessing before the root is full,
       so the dew side is never mentioned alongside (あけ決定）. */
    if(guideMq15Done()){
      if(!rootTreeComplete()) return t('guide.primalRoot');
      var pg = guideOnceDef('primalgift');
      if(pg && bnCmp(state.dew, onceCost(pg)) < 0){
        return t('guide.primalDew', { stock: guideELog(bnLog10(state.dew)), price: guideELog(pg.costLog) });
      }
      return named(t('guide.primalReach'));
    }
    /* stage 1: the vine has been unlocked once — the main
       quest chain is the road now. */
    if(guideEverUnlocked(GUIDE_SYS[4])){
      for(var i = 0; i < VINE_QUESTS.length; i++){
        var q = VINE_QUESTS[i];
        if(q.kind !== 'main') continue;
        var s = state.vine2 && state.vine2.quests && state.vine2.quests[q.id];
        if(s && s.st === 'done') continue;
        var txt = t('guide.mq', { quest: q.name });
        if(!vineUnlocked()) txt += t('guide.mqClosedSuffix');
        return txt;
      }
      return null;
    }
    /* stage 0: the first ascension is the one goal that may
       be overtaken — the moment the bees come into view,
       their gate takes the chip back. The suggestion is only
       spoken once the ascension actually stands open. */
    var beeNode = TREE[GUIDE_SYS[0].home];
    var beeVisible = beeUnlocked() || !!(beeNode && nodeRevealed(beeNode));
    if((state.stats.ascensions || 0) === 0 && canAscend() && !beeVisible){
      return t('guide.firstAsc');
    }
    for(var j = 0; j < GUIDE_SYS.length; j++){
      var sys = GUIDE_SYS[j];
      if(guideEverUnlocked(sys)) continue;
      var node = TREE[sys.home];
      if(node && nodeRevealed(node)){
        var def = guideOnceDef(sys.once);
        /* alpha.194: the price Muse names is the shop's real
           price — onceCost carries the gift discounts, so the
           guide never quotes a list price the player may
           already be able to beat. */
        return t('guide.gateOpen', { sys: sys.label, blessing: def ? def.name : '', price: guideELog(def ? bnLog10(onceCost(def)) : 0) });
      }
      return t('guide.gateHidden', { gate: guideELog(guideGateLog(sys)), sys: sys.label });
    }
    return null;
  }
  /* The stage guideChipText is speaking from, recomputed
     from the same lifetime predicates in the same order —
     the chip's tap target depends on it (alpha.184: stage 0
     lands on the journey-map ladder, later stages on the
     reach ladder; see openAchGuideTarget). */
  function guideStageNow(){
    if(state.stats && state.stats.primalBought) return 3;
    if(guideMq15Done()) return 2;
    if(guideEverUnlocked(GUIDE_SYS[4])) return 1;
    return 0;
  }
  var guideChipSig = null;
  function renderGuideChip(){
    var el = $('guideChip');
    if(!el) return;
    if(state.settings.guideChip === false){
      if(el.style.display !== 'none') el.style.display = 'none';
      guideChipSig = 'off';
      return;
    }
    var txt = guideChipText();
    var sig = (txt === null) ? 'none' : txt;
    if(sig === guideChipSig) return;
    guideChipSig = sig;
    if(txt === null){ el.style.display = 'none'; return; }
    $('guideChipText').textContent = txt;
    el.style.display = '';
  }
  (function initGuideChip(){
    var el = $('guideChip');
    if(!el) return;
    el.addEventListener('click', function(){ openAchGuideTarget(guideStageNow()); });
    el.addEventListener('keydown', function(e){
      if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); openAchGuideTarget(guideStageNow()); }
    });
  })();

  function refresh(){
    $('stDew').textContent = fmt(state.dew);
    $('stPerSec').textContent = fmt(perSecond());
    $('stPerClick').textContent = fmt(clickGain());
    $('stFlowers').textContent = fmt(state.flowers);
    $('stVine').textContent = (state.segments * 0.03).toFixed(1) + ' m';
    $('stClicks').textContent = fmt(state.clicks);
    $('spiritBadge').classList.toggle('on', state.lv.spirit > 0);
    refreshShop();
    renderAscInfo();
    checkBeeActive();
    renderBee();
    checkSoilActive();
    renderSoil();
    checkFruitActive();
    checkBirdActive();
    renderBird();
    checkVineActive();
    renderVine();
    /* The tree (a full-screen overlay) and the stats page are only
       rebuilt while they are actually on screen — rebuilding hidden
       pages four times a second was pure waste. Both are rendered
       on open instead (openTree and switchTab call them directly),
       so what the player sees is unchanged. */
    if($('treeScreen').classList.contains('open')) renderTree();
    if($('ptreeScreen').classList.contains('open')) renderPtree();
    if($('page-stats').classList.contains('active')) renderStats();
    renderGuideChip();
    renderHelp();
    if(fruitUnlocked()) notifyNew('fruit', '果実園');
    if(TREE.fr_garden && nodeRevealed(TREE.fr_garden)) notifyNew('tree:fr_garden', '果実園の枝（ツリー）');
    if(TREE.so_home && nodeRevealed(TREE.so_home)) notifyNew('tree:so_home', '土壌の枝（ツリー）');
    if(TREE.bd_home && nodeRevealed(TREE.bd_home)) notifyNew('tree:bd_home', '鳥たちの枝（ツリー）');
    if(TREE.vn_home && nodeRevealed(TREE.vn_home)) notifyNew('tree:vn_home', '巡る蔦の枝（ツリー）');
    renderNewsBadges();
    syncTaskbar();
  }

  /* Rapid tapping used to run the full checkAchievements()+refresh()
     pass inside every pointerdown. That pass (shop, every layer
     card, ascension info, achievement metrics) costs more than
     the interval between taps on a phone, so pointerdown handlers
     queued up faster than they drained: the screen froze while
     tapping, then the backlog flushed in a rush when the finger
     stopped — every queued tap's effects bursting out at once.
     The tap's own bookkeeping (dew, vines, sound, particles) still
     happens synchronously per tap; only the UI/achievement pass is
     coalesced to at most one run per animation frame, which the
     eye cannot distinguish from instant. */
  var tapRefreshQueued = false;
  function queueTapRefresh(){
    if(tapRefreshQueued) return;
    tapRefreshQueued = true;
    requestAnimationFrame(function(){
      tapRefreshQueued = false;
      checkAchievements();
      refresh();
    });
  }
  /* The frame's rect is read on every tap to place particles, and
     each read forced a synchronous layout flush right after the
     tap's SVG mutations. The frame only moves on resize or scroll,
     so cache the rect and invalidate on those. */
  var frameRectCache = null;
  function frameRect(){
    if(!frameRectCache) frameRectCache = frame.getBoundingClientRect();
    return frameRectCache;
  }
  window.addEventListener('resize', function(){ frameRectCache = null; });
  window.addEventListener('scroll', function(){ frameRectCache = null; }, true);

