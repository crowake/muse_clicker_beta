"use strict";
  var TREE_ROWS = [
    [ { id:'root', name:'大樹の根源', cost:1, req:[], desc:'全生産 +50%。' } ],
    [ { id:'finger', name:'指先の恵み', cost:3, req:['root'], desc:'タップ ×2。' },
      { id:'spiritbond', name:'精霊の絆', cost:3, req:['root'], desc:'自動生産 ×2。' },
      { id:'herald', name:'先駆けの精霊', cost:2, req:['root'], desc:'周回開始時、森の精霊 Lv.1。さらに先駆けの加護：精霊の生産とつるのタップに常時 +0.3桁の底上げ。' },
      { id:'eternal', name:'永遠の花', cost:5, req:['root'], desc:'花ボーナス ×3。' },
      { id:'sleep', name:'眠りの森', cost:8, req:['root'], desc:'オフライン効率 50%→75%。' },
      { id:'bargain1', name:'交易の根', cost:12, req:['root'], desc:'通常強化の価格 ×0.5。' },
      { id:'gift1', name:'恵みの交易', cost:12, req:['root'], desc:'恵みの価格 ×0.5。' } ],
    [ { id:'finger2', name:'絡みつく指先', cost:15, req:['finger'], desc:'タップ ×3。' },
      { id:'spirit2', name:'精霊の都', cost:15, req:['spiritbond'], desc:'自動生産 ×3。' },
      { id:'herald2', name:'双子の先駆け', cost:18, req:['herald'], desc:'周回開始時、森の精霊 Lv.3。先駆けの加護が強まる：精霊の生産とつるのタップに常時 +0.7桁（累計）の底上げ。' },
      { id:'eternal2', name:'永遠の花園', cost:25, req:['eternal'], desc:'花ボーナス ×3。' },
      { id:'timewalk', name:'時渡りの蔦', cost:15, req:['sleep'], desc:'オフライン効率 100%・上限 24時間。' },
      { id:'heartwood', name:'古木の心核', cost:25, req:['finger','eternal'], desc:'全生産 ×3。' },
      { id:'bargain2', name:'黄金の交易網', cost:60, req:['bargain1'], desc:'通常強化の価格 ×0.2（合計 ×0.1）。' },
      { id:'gift2', name:'祝福の市場', cost:60, req:['gift1'], desc:'恵みの価格 ×0.2（合計 ×0.1）。' } ],
    [ { id:'finger3', name:'千手の蔦', cost:70, req:['finger2'], desc:'タップ ×5。' },
      { id:'spirit3', name:'精霊の天穹', cost:70, req:['spirit2'], desc:'自動生産 ×5。' },
      { id:'herald3', name:'大目覚めの森', cost:50, req:['herald2'], desc:'周回開始時、精霊 Lv.5＋つる Lv.3。先駆けの加護：精霊の生産とつるのタップに常時 +1.1桁（累計）の底上げ。' },
      { id:'eternal3', name:'不滅の花輪', cost:80, req:['eternal2'], desc:'花ボーナス ×5。' },
      { id:'timewalk2', name:'永劫の時渡り', cost:40, req:['timewalk'], desc:'オフライン上限 72時間。' },
      { id:'bargain3', name:'深淵の交易路', cost:120, req:['bargain2'], desc:'通常強化の価格 ×0.2（合計 ×0.02）。' },
      { id:'gift3', name:'星屑の市場', cost:120, req:['gift2'], desc:'恵みの価格 ×0.2（合計 ×0.02）。' },
      { id:'crown', name:'世界樹の冠', cost:120, req:['heartwood'], desc:'全生産 ×5。' },
      { id:'exp1', name:'指数の芽', cost:40, req:['heartwood'], desc:'生産指数 +0.003。' } ],
    [ { id:'canopy', name:'宇宙樹の天蓋', cost:180, req:['crown'], desc:'全生産 ×5。' },
      { id:'exp2', name:'指数の幹', cost:90, req:['exp1'], desc:'生産指数 +0.004（合計 +0.007）。' },
      { id:'exp3', name:'指数の天', cost:200, req:['exp2'], desc:'生産指数 +0.005（合計 +0.012）。' } ],
  [ { id:'canopy2', name:'世界樹の頂', cost:300, req:['canopy'], desc:'全生産 ×5。' },
      { id:'exp4', name:'指数の果て', cost:250, req:['exp3'], desc:'生産指数 +0.008（合計 +0.020）。' },
      { id:'exp5', name:'指数の律', cost:350, req:['exp4'], desc:'生産指数 +0.011（合計 +0.031）。' },
      { id:'exp6', name:'指数の芯', cost:550, req:['exp5'], desc:'生産指数 +0.016（合計 +0.047）。' },
      { id:'finger4', name:'神の指先', cost:200, req:['finger3'], desc:'タップ ×5。' },
      { id:'spirit4', name:'精霊の楽郷', cost:200, req:['spirit3'], desc:'自動生産 ×5。' },
      { id:'eternal4', name:'永遠の花冠', cost:220, req:['eternal3'], desc:'花ボーナス ×5。' },
      { id:'herald4', name:'暁の大目覚め', cost:120, req:['herald3'], desc:'周回開始時、精霊 Lv.8＋つる Lv.5。先駆けの加護：精霊の生産とつるのタップに常時 +1.6桁（累計）の底上げ。' } ],
  [ { id:'fr_garden', name:'果実園', cost:15, req:['eternal'], revealBand:true, desc:'果実園が常駐化する。' },
      { id:'fr_plot1', name:'区画の拡張Ⅰ', cost:8, req:['fr_garden'], revealBand:true, desc:'果実園の区画 +1。区画は基本3・到達実績（e125／e175／e225）で +3・この枝で +2、最大8まで広がる。' },
      { id:'fr_plot2', name:'区画の拡張Ⅱ', cost:15, req:['fr_plot1'], revealBand:true, desc:'果実園の区画 +1。区画は基本3・到達実績（e125／e175／e225）で +3・この枝で +2、最大8まで広がる。' },
      { id:'fr_boost1', name:'実りの加護', cost:15, req:['fr_garden'], revealBand:true, desc:'株ブースト ×1.2 → ×1.35。' },
      { id:'fr_boost2', name:'豊穣の加護', cost:40, req:['fr_boost1'], revealBand:true, desc:'株ブースト ×1.5。' },
      { id:'fr_cycle1', name:'早熟の園', cost:12, req:['fr_garden'], revealBand:true, desc:'収穫タイマー ×0.7（約10.5分ごと）。' },
      { id:'fr_long1', name:'久遠の株', cost:20, req:['fr_cycle1'], revealBand:true, desc:'株の生産フェーズの長さ 2 倍（1時間 → 2時間。成熟の時間は含まない）。' },
      { id:'fr_yield1', name:'結実の恵み', cost:30, req:['fr_cycle1'], revealBand:true, desc:'収穫・返却で得る種 ×2、基本種の在庫は自然転輪でも残る。' },
      { id:'fr_exp1', name:'指数の果実', cost:35, req:['fr_garden'], revealBand:true, desc:'生産指数 +0.003。' },
      { id:'fr_exp2', name:'指数の種子園', cost:90, req:['fr_exp1'], revealBand:true, desc:'生産指数 +0.004（合計 +0.007）。' } ],
  [ { id:'link1', name:'連動の芽', cost:5, req:['finger'], desc:'タップで毎秒生産の 1% も得る。' },
      { id:'link2', name:'連動の蔓', cost:25, req:['link1'], desc:'タップ連動 +1%（合計 2%）。' },
      { id:'link3', name:'連動の環', cost:90, req:['link2'], desc:'タップ連動 +2%（合計 4%）。' },
      { id:'link4', name:'連動の極み', cost:250, req:['link3'], desc:'タップ連動 +3%（合計 7%）。' } ]
  ];
  var TREE = {};
  TREE_ROWS.forEach(function(r){ r.forEach(function(n){ TREE[n.id] = n; }); });

  /* ---- Prerequisite modes: AND / OR (alpha.106) ----
     How a node's `req` list gates its purchase is a DECLARATION,
     not logic: every judgment site reads the mode through
     reqModeOf / reqsMet below and never branches on the mode
     itself, so flipping a tree (or one node) is a one-line edit
     in the definitions and nothing else changes.
       - 'and': every prerequisite must be owned (the historical
         behaviour of every tree).
       - 'or':  owning ANY ONE prerequisite is enough.
     Priority: a node's own declaration wins over its tree's,
     and a tree that declares nothing falls back to 'and'.
       node:  reqMode: 'and' | 'or'   (on the node literal; for
              PRIMAL nodes, on the PRIMAL_LAYOUT entry — the
              layout merge carries it onto the node)
       tree:  TREE_REQ_MODE (the root tree, below),
              PRIMAL_REQ_MODE (the primal tree, declared beside
              PRIMAL below)
     Omission is the rule, not the exception: a node declares
     reqMode ONLY where it departs from its tree's default, and
     a tree declares its mode only where it departs from 'and'.
     Today the root tree is AND throughout (declared explicitly
     for clarity) and the primal tree is OR throughout (declared
     at PRIMAL_REQ_MODE); no node anywhere overrides its tree. */
  var TREE_REQ_MODE = 'and';
  function reqModeOf(node, treeDefault){
    if(node && (node.reqMode === 'or' || node.reqMode === 'and')) return node.reqMode;
    if(treeDefault === 'or' || treeDefault === 'and') return treeDefault;
    return 'and';
  }
  /* The one prerequisite judgment every call site shares:
     ownedFn(id) reports ownership in the caller's own map. */
  function reqsMet(node, treeDefault, ownedFn){
    var req = (node && node.req) || [];
    if(!req.length) return true;
    if(reqModeOf(node, treeDefault) === 'or') return req.some(ownedFn);
    return req.every(ownedFn);
  }

  /* ---- Event nodes: NOT a separate tree. These nodes live inside
     the main ascension tree as the 「兆し」 branch sprouting from the
     root (see the merge into TREE_ROWS below), the same treatment as
     the fruit-garden branch. Priced like the main tree's second tier
     so the branch opens early. Three sub-branches grow out of one
     root: 倍率 (effect strength), 効果時間 (duration), 出現確率
     (spawn frequency). The fever ladder lives on the power branch:
     フラワーフィーバー starts at x77 and climbs 200 -> 450 -> 777. */
  var EVTREE = [
    { id:'ev_root', name:'兆しの種', cost:3, req:[], desc:'イベント間隔 ×0.9。' },
    { id:'ev_pow1', name:'実りの兆し', cost:5, req:['ev_root'], branch:'倍率', desc:'イベント効果 +50%。' },
    { id:'ev_pow2', name:'豊穣の兆し', cost:12, req:['ev_pow1'], branch:'倍率', desc:'イベント効果 +100%。' },
    { id:'ev_pow3', name:'天恵の兆し', cost:30, req:['ev_pow2'], branch:'倍率', desc:'イベント効果 +150%。' },
    { id:'ev_alra', name:'花の誘い', cost:10, req:['ev_pow1'], branch:'倍率', desc:'アルラウネ出現率 2 倍。' },
    { id:'ev_fever1', name:'フィーバーの芽', cost:10, req:['ev_pow1'], branch:'倍率', desc:'フィーバー 77倍 → 200倍。' },
    { id:'ev_fever2', name:'フィーバーの炎', cost:20, req:['ev_fever1'], branch:'倍率', desc:'フィーバー 200倍 → 450倍。' },
    { id:'ev_fever3', name:'フィーバーの極み', cost:40, req:['ev_fever2'], branch:'倍率', desc:'フィーバー 450倍 → 777倍。' },
    { id:'ev_time1', name:'長き兆し', cost:5, req:['ev_root'], branch:'効果時間', desc:'イベント持続 +50%。' },
    { id:'ev_time2', name:'永き兆し', cost:12, req:['ev_time1'], branch:'効果時間', desc:'イベント持続 +100%。' },
    { id:'ev_time3', name:'悠久の兆し', cost:30, req:['ev_time2'], branch:'効果時間', desc:'イベント持続 +200%。' },
    { id:'ev_freq1', name:'兆しの小径', cost:5, req:['ev_root'], branch:'出現確率', desc:'イベント間隔 ×0.8。' },
    { id:'ev_freq2', name:'兆しの回廊', cost:12, req:['ev_freq1'], branch:'出現確率', desc:'イベント間隔 ×0.7。' },
    { id:'ev_freq3', name:'兆しの天蓋', cost:30, req:['ev_freq2'], branch:'出現確率', desc:'イベント間隔 ×0.6。' },
    { id:'ev_luck', name:'幸運の天蓋', cost:50, req:['ev_pow3','ev_time3','ev_freq3'], desc:'イベント効果 +100%・間隔 ×0.8。' }
  ];
  var EVTREE_BY_ID = {};
  EVTREE.forEach(function(n){ EVTREE_BY_ID[n.id] = n; });
  /* Merge the event nodes into the ascension tree itself: they are
     appended to TREE_ROWS (so the radial map, the detail panel, the
     purchase flow and the tree totals all treat them as ordinary
     大樹 nodes) and registered in TREE. Node ids, names, costs,
     effects and requirement chains are exactly the ones above; the
     only structural change is that 兆しの種 gains 大樹の根源 as its
     prerequisite, so the branch visibly hangs off the root like
     every other branch — the fruit-garden branch sprouting from
     永遠の花 is the model. Purchases therefore land in state.tree
     (see evOwned / migrateTree for older saves). */
  var EV_ROW = EVTREE.map(function(n){
    return { id:n.id, name:n.name, cost:n.cost, branch:n.branch,
             req: n.id === 'ev_root' ? ['root'] : n.req.slice(), desc:n.desc };
  });
  TREE_ROWS.push(EV_ROW);
  EV_ROW.forEach(function(n){ TREE[n.id] = n; });

  /* ---- Layer branches: 土壌 / 鳥たち / 巡る蔦 / 蜂. Like the
     fruit-garden branch, these are ordinary 大樹 branches (not
     separate trees); each head node is the layer's 常駐化
     (permanent unlock), the two-stage counterpart of its
     one-time blessing. They stay hidden until the forest's
     lifetime production reaches the layer's band (revealLog),
     mirroring the fruit branch's revealBand gate at e60. Soil
     hangs off the time branch （時渡りの蔦 — soil grows with
     time itself), birds off the fruit garden (they carry its
     seeds), vines off the crown (the all-production limb — the
     vine network lifts everything), and bees off the flower
     node （永遠の花 — bees live on flowers, and the branch can
     open in their own e20 band). */
  var LAYER_ROWS = [
    [ { id:'so_home', name:'土壌の常駐', cost:20, req:['timewalk'], revealLog:50, desc:'土壌が常駐化する（恵みによる周回ごとの解放が不要になる）。深さは自然転輪で 0 に戻るが、ピークの深さは残り、復帰加速が周回の序盤に土を引き戻す。' },
      { id:'so_deep1', name:'肥沃な大地', cost:25, req:['so_home'], revealLog:50, desc:'土壌が育つ速さ ×2。深さに上限はなく、速さがそのまま届く深さになる。' },
      { id:'so_deep2', name:'沃土の深み', cost:40, req:['so_deep1'], revealLog:50, desc:'土壌が育つ速さ さらに ×2（この枝の合計 ×4）。' },
      { id:'so_deep3', name:'深耕の大地', cost:70, req:['so_deep2'], revealLog:50, desc:'土壌が育つ速さ さらに ×2（この枝の合計 ×8）。沃土のさらに下へ、根を耕し進める。' },
      { id:'so_deep4', name:'黒沃の深淵', cost:120, req:['so_deep3'], revealLog:50, desc:'土壌が育つ速さ さらに ×2（この枝の合計 ×16）。黒く肥えた土が、深淵まで続いている。' },
      { id:'so_deep5', name:'大地の核', cost:200, req:['so_deep4'], revealLog:50, desc:'土壌が育つ速さ さらに ×2（この枝の合計 ×32）。大地の核に届く速さ——土壌の枝の到達点。' },
      { id:'so_fruit', name:'実りを育む土', cost:30, req:['so_home'], revealLog:60, desc:'果実園の収穫で取れる種 ×1.3・株ブースト +0.1。深い土は、実りを育む。' },
      /* alpha.133: the humus branch off so_home — the two
         generation dials of the soil's quality axis as tree
         nodes (the 2026-12-05 decision: NOT vine-skill lottery
         slots, and no fixed milestone frames). Costs and the
         x2 effects are PLACEHOLDERS pending test play. */
      { id:'so_litter', name:'落ち葉の集い', cost:35, req:['so_home'], revealLog:50, desc:'腐葉土のもとになる落ち葉の積もりが 2 倍になる。蜂が使い終えた花と散った葉が、森の床に厚く積もる。' },
      { id:'so_decomp', name:'分解の促し', cost:55, req:['so_litter'], revealLog:50, desc:'落ち葉が腐葉土へ変わる速さが 2 倍になる。土の中の小さな働き手たちが、静かに質を育てる。' } ],
    [ { id:'bd_home', name:'鳥たちの常駐', cost:40, req:['fr_garden'], revealLog:100, desc:'鳥たちが常駐化する（恵みによる周回ごとの解放が不要になる）。' },
      { id:'bd_carry', name:'遠運びの翼', cost:35, req:['bd_home'], revealLog:100, desc:'遠方の株の上限 4 → 8・種運びの速さ 2 倍。' },
      { id:'bd_song', name:'さえずりの共鳴', cost:45, req:['bd_home'], revealLog:100, desc:'さえずりの蓄積の効きが 1.5 倍になる。' },
      /* alpha.134: the working flock's size moved here from the
         blessings 群れを呼ぶ声／群れを呼ぶ声・弐 (abolished):
         the number of work birds is infrastructure, not a per-run
         purchase (the 2026-12-05 decision). Costs are
         PLACEHOLDERS. Saves that had bought either blessing are
         granted the matching node by migrateFlockV1, so no save
         loses a bird. */
      { id:'bd_flock1', name:'群れを呼ぶ声', cost:30, req:['bd_home'], revealLog:100, desc:'仕事（増殖／特化型の作成）を任せられる鳥が +1 羽増える。もとは鳥帯の恵みだった呼び声が、根の力に移って常駐の力になった。' },
      { id:'bd_flock2', name:'群れを呼ぶ声・弐', cost:50, req:['bd_flock1'], revealLog:100, desc:'仕事を任せられる鳥がさらに +1 羽増える。遠く高い空まで届く呼び声が、森に根づいた。' },
      /* alpha.195: the reserved eighth working-bird slot is
         released as the third call （あけ決定 2026-12-10：仕事鳥の
         最大は8羽）。Cost follows the branch's depth steps
         (30 -> 50 -> 80). */
      { id:'bd_flock3', name:'群れを呼ぶ声・参', cost:80, req:['bd_flock2'], revealLog:100, desc:'仕事を任せられる鳥がさらに +1 羽増える（最大8羽）。森の隅々まで届く呼び声が、根の力に深く根づいた。' } ],
    /* alpha.134: the bee branch — new layer row, same shape as
       the soil / bird / vine rows. Its head is the bees'
       permanent unlock, moved here from the primal tree's
       m_bee (the 2026-12-05 decision: birds ended up in the
       root tree, so the bees join them; m_bee itself stays in
       the primal tree for now and EITHER home unlocks the bees
       — see beeUnlocked). The head hangs off 永遠の花： bees
       live on flowers (their work is the flowers' pollination),
       and the flower node is a first-ring node, so the branch
       can open in the bees' own e20 band — the fruit garden
       (reveal e60) would gate the earliest layer's permanence
       behind a far later band. Two lanes follow the head
       (agreed 2026-12-05): pollination throughput （受粉の巡り
       — the axis that matters once blooms saturate) and colony
       growth （群れの広がり — how fast the population itself
       grows). Honey-side nodes are deliberately NOT here yet:
       they wait on the uncapped-multiplier inventory. All
       costs and x2 steps are PLACEHOLDERS. */
    [ { id:'be_home', name:'蜂の常駐', cost:15, req:['eternal'], revealLog:20, desc:'蜂の園が常駐化する（恵みによる周回ごとの解放が不要になる）。花のあるところに、蜂はいつもいる。' },
      { id:'be_poll1', name:'受粉の巡り', cost:20, req:['be_home'], revealLog:20, desc:'蜂が花を訪れる速さが 2 倍になる。花が咲き溢れるほど、巡りの速さがそのまま実りになる。' },
      { id:'be_poll2', name:'受粉の巡り・弐', cost:35, req:['be_poll1'], revealLog:20, desc:'蜂が花を訪れる速さが さらに 2 倍（この枝の合計 4 倍）になる。' },
      { id:'be_grow1', name:'群れの広がり', cost:20, req:['be_home'], revealLog:20, desc:'蜂の群れが増える速さが 2 倍になる。巣の賑わいが、早く満ちていく。' },
      { id:'be_grow2', name:'群れの広がり・弐', cost:35, req:['be_grow1'], revealLog:20, desc:'蜂の群れが増える速さが さらに 2 倍（この枝の合計 4 倍）になる。' } ],
    [ { id:'vn_home', name:'巡る蔦', cost:60, req:['crown'], revealLog:140, desc:'巡る蔦が常駐化する（恵みによる周回ごとの解放が不要になる）。' },
      { id:'vn_bind', name:'束ねる蔦', cost:50, req:['vn_home'], revealLog:140, desc:'蔓を束ねれば、一度に多くの仕事が進む。クエストの進行速度が 2 倍になる。あわせて、蔦が最大到達点まで戻る復帰加速も 2 倍になる。' },
      { id:'vn_deep', name:'根源の蔦', cost:80, req:['vn_bind'], revealLog:140, desc:'蔦の巡る速さが 2 倍になる。' },
      { id:'vn_exp', name:'指数の蔦', cost:90, req:['vn_home'], revealLog:140, desc:'生産指数 +0.005。' } ]
  ];
  LAYER_ROWS.forEach(function(r){ TREE_ROWS.push(r); r.forEach(function(n){ TREE[n.id] = n; }); });

  /* ---- Orchard multiplier (G) branch: sprouts from the soil
     branch head （土壌の常駐 — the soil limb that already feeds
     the fruit garden through 実りを育む土）. Two prerequisite
     nodes open the branch, then three stages lift G in steps:
     x1.5 -> x2.0 -> x3.0. G multiplies the BONUS part of every
     planted seed's effect (see seedMult / orchardG in the fruit
     section). The stages are reveal-gated to the e100 / e140 /
     e250 bands, pacing G to roughly x1.5 around e100, x2.0
     around e140 and x3.0 around e250 when bought on pace. No
     blessing-side G exists (held back by design). */
  var GROVE_ROWS = [
    [ { id:'g_pre1', name:'果樹園の畝', cost:10, req:['so_home'], revealLog:60, desc:'株の生産フェーズの長さ +25%。土壌の枝から果樹園へ伸びる、果樹園倍率の枝の入口。' },
      { id:'g_pre2', name:'根張りの畝', cost:15, req:['g_pre1'], revealLog:60, desc:'収穫タイマー ×0.85（実りが少し早まる）。果樹園倍率の枝が伸びていく。' },
      { id:'g_mult0', name:'果樹園倍率・小', cost:15, req:['g_pre2'], revealLog:80, desc:'果樹園倍率 ×1.25：植えた種すべての効果（ボーナス部分）が 1.25 倍になる。' },
      { id:'g_mult1', name:'果樹園倍率Ⅰ', cost:20, req:['g_mult0'], revealLog:100, desc:'果樹園倍率 ×1.5：植えた種すべての効果（ボーナス部分）が 1.5 倍になる。' },
      { id:'g_mult2', name:'果樹園倍率Ⅱ', cost:30, req:['g_mult1'], revealLog:140, desc:'果樹園倍率 ×2.0：植えた種すべての効果（ボーナス部分）が 2 倍になる。' },
      { id:'g_mult3', name:'果樹園倍率Ⅲ', cost:45, req:['g_mult2'], revealLog:250, desc:'果樹園倍率 ×3.0：植えた種すべての効果（ボーナス部分）が 3 倍になる。果樹園倍率の到達点。' } ]
  ];
  GROVE_ROWS.forEach(function(r){ TREE_ROWS.push(r); r.forEach(function(n){ TREE[n.id] = n; }); });

  /* ---- Ceiling tree: grows in as the run approaches the old ceiling.
     Nodes stay hidden until their reveal condition is met (deepest
     run production / cap count), so the tree itself is a progress
     marker. Priced in cores like the other first-layer trees. */
  var CEILTREE = [
    { id:'ceil1', name:'天井の兆し', cost:10, req:[], reveal:function(s){ return maxRunLogOf(s.stats) >= 100; }, revealText:'この周回の生産が e100 に届くと姿を見せる',
      desc:'臨界（e250〜）の加速が緩やかになる。呑まれるまでの猶予が伸びる。' },
    { id:'ceil2', name:'呑まれ耐性', cost:25, req:['ceil1'], reveal:function(s){ return maxRunLogOf(s.stats) >= 200; }, revealText:'この周回の生産が e200 に届くと姿を見せる',
      desc:'天井に届いた時の自然転輪で得る森の核が +25% 増える（天井を超えられるようになった後は、天井超えの自然転輪が対象）。' },
    { id:'ceil3', name:'臨界の実り', cost:40, req:['ceil2'], reveal:function(s){ return maxRunLogOf(s.stats) >= 250; }, revealText:'臨界（e250）に届くと姿を見せる',
      desc:'臨界の間、タップの実りが 3 倍になる。荒ぶる森でも指先は実らせる。' },
    { id:'ceil4', name:'天井の実り', cost:60, req:['ceil2'], reveal:function(s){ return (s.stats.caps || 0) >= 1; }, revealText:'初めて天井に届くと姿を見せる',
      desc:'天井に届くたびに得る謎の通貨が +1 増える。天井を超えられるようになった後は、天井超えの自然転輪でも発動する。' },
    { id:'ceil5', name:'天井踏破', cost:100, req:['ceil3','ceil4'], reveal:function(s){ return (s.stats.caps || 0) >= 3; }, revealText:'3回天井に届くと姿を見せる',
      desc:'すべての生産 2 倍。天井に触れ続けた森の力。' },
    { id:'ceil6', name:'深淵の歩行', cost:150, req:['ceil5'], reveal:function(s){ return (s.stats.caps || 0) >= 5; }, revealText:'5回天井に届くと姿を見せる',
      desc:'すべての生産が ×10^10 底上げされる。天井の先を歩く力。' }
  ];
  var CEILTREE_BY_ID = {};
  CEILTREE.forEach(function(n){ CEILTREE_BY_ID[n.id] = n; });

  /* ---- Mystery tree (second layer). Until the limit break, only
     the first node shows — name and effect hidden — and it can be
     opened with 10 mystery currency. After the break, the currency
     is revealed as 原初の核 and the whole tree becomes visible.
     Effects support post-ceiling progression: production beyond the
     cap, exponent growth, and returns into the first layer (cores). */
  var MTREE = [
    { id:'m_seed', name:'原初の芽', cost:10, req:[], desc:'すべての生産 ×3。謎の力の芽吹き。' },
    { id:'m_bee', name:'蜂の常駐', cost:5, req:['m_seed'], desc:'蜂の園が常駐化する（恵みによる周回ごとの解放が不要になる）。' },
    { id:'m_replant', name:'植え継ぎの掌握', cost:4, req:['m_seed'], desc:'果実園で自動植え直しが使えるようになる。区画ごとに種とオン／オフを指定しておくと、転輪後に園が開いたときと、区画の株が寿命を終えて空いたときに、指定した種を在庫から自動で植える（在庫がある場合のみ）。指定は果実園パネルから。' },
    { id:'m_prod1', name:'深淵の生産核', cost:3, req:['m_seed'], desc:'すべての生産 ×10^20。天井の先の生産を押し上げる。' },
    { id:'m_core1', name:'還元の環', cost:4, req:['m_seed'], desc:'自然転輪で得る森の核 +50%（第一層への還元）。' },
    { id:'m_cd1', name:'還帰の調律', cost:5, req:['m_core1'], desc:'自然転輪の間隔（クールダウン）が 10分 → 7分 に短縮される（第一層への還元）。' },
    { id:'m_cd2', name:'還帰の調律・改', cost:9, req:['m_cd1'], desc:'自然転輪の間隔が 7分 → 4分 に短縮される。' },
    { id:'m_cd3', name:'還帰の調律・極', cost:14, req:['m_cd2'], desc:'自然転輪の間隔が 4分 → 2分 に短縮される。還帰のリズムの到達点。' },
    { id:'m_exp1', name:'指数の種', cost:5, req:['m_prod1'], desc:'生産指数 +0.008。', pts:[['breed', 2], ['primal', 1]] },
    { id:'m_prod2', name:'無秩序の心臓', cost:8, req:['m_prod1'], desc:'すべての生産 ×10^60。' },
    { id:'m_off1', name:'永眠の庭', cost:6, req:['m_core1'], desc:'オフライン進行の上限時間が 2 倍になる（第一層への還元）。' },
    { id:'m_exp2', name:'指数の実', cost:12, req:['m_exp1'], desc:'生産指数 +0.015。' },
    { id:'m_exp3', name:'指数の核', cost:18, req:['m_exp2'], desc:'生産指数 +0.02（第二層の指数分は合計 +0.043）。原初の核に宿る、指数の芯。' },
    { id:'m_core2', name:'還元の大環', cost:10, req:['m_core1'], desc:'自然転輪で得る森の核が さらに ×2 になる。' },
    { id:'m_mys', name:'混沌の実り', cost:15, req:['m_prod2'], desc:'天井に届くたびに得る原初の核が +1 増える。原初回帰後は、天井超えの自然転輪でも発動する。' },
    { id:'m_event1', name:'兆しの風', cost:8, req:['m_off1'], desc:'ランダムイベントが訪れやすくなり（間隔 ×2/3）、効果の強さ +50%。' },
    { id:'m_prod3', name:'原初の樹冠', cost:20, req:['m_prod2','m_exp2'], desc:'すべての生産 ×10^150。第二層の到達点。' }
  ];
  var MTREE_BY_ID = {};
  MTREE.forEach(function(n){ MTREE_BY_ID[n.id] = n; });

  /* ---- Primal mastery tree （原初掌握）: 2026-11-29 暫定骨格
     （内容は後で差し替える）。靄の仕組みの試作のためのスターター
     グラフで、入口（限界突破）以外のノード内容は暫定。
     The panel itself exists only after the primal discovery
     (stats.primalDiscovered: the first forced ascension with
     原初の恵み bought). Purchases pay the mystery currency
     (state.mystery); ownership lived in state.ptree until
     alpha.87 unified it into state.primal (see PRIMAL below) and
     is never reset, like the root tree. Effects ride the existing safe
     paths only: `log` adds into prodLogBoost (log10 space) and
     `mult` folds into the same aggregate as log10(mult) — the
     way the mystery tree's all-production nodes already do.
     Buying the entry sets state.limitBroken, which is what
     unseals the post-e250 blessings (beta.3 seal). ---- */
  var PTREE = [
    { id:'ptree_entry', name:'限界突破', cost:10, req:[], desc:'この先は、もう戻れない場所。' },
    { id:'ptree_a1', name:'浅い夢', cost:5, req:['ptree_entry'], log:2, desc:'何かが、眠りながら育っている。' },
    { id:'ptree_b1', name:'脈の枝', cost:10, req:['ptree_entry'], mult:1.5, desc:'幹の奥で、遅い拍が枝へ伝わる。' },
    { id:'ptree_a2', name:'深い芽', cost:15, req:['ptree_a1'], log:4, desc:'光の届かない場所で、芽は下へ伸びる。' },
    { id:'ptree_b2', name:'拡がる影', cost:20, req:['ptree_b1'], mult:2, desc:'影は根より速く広がる。' },
    { id:'ptree_mid', name:'底の蕾', cost:30, req:['ptree_a2','ptree_b2'], log:6, desc:'まだ開くな、と森が言っている気がする。' },
    { id:'ptree_deep', name:'原初の心臓', cost:45, req:['ptree_mid'], mult:3, desc:'拍動は、もう止まらない。' }
  ];
  var PTREE_BY_ID = {};
  PTREE.forEach(function(n){ PTREE_BY_ID[n.id] = n; });
  /* Map layout, in the root tree's style: the entry sits low in a
     1200x1200 world and two small branches fan upward, joining at
     底の蕾 before the deepest node. */
  var PTREE_POS = {
    ptree_entry:{x:600,y:700},
    ptree_a1:{x:390,y:520}, ptree_b1:{x:810,y:520},
    ptree_a2:{x:230,y:320}, ptree_b2:{x:970,y:320},
    ptree_mid:{x:600,y:300},
    ptree_deep:{x:600,y:110}
  };
  var PTREE_GLYPH = { ptree_entry:'破', ptree_a1:'夢', ptree_b1:'脈', ptree_a2:'芽', ptree_b2:'影', ptree_mid:'蕾', ptree_deep:'心' };

  /* ---- Repeatable (level) nodes: the standard (alpha.87) ----
     A node may declare `repeat` and become level-based instead of
     one-shot: it can be bought again and again, each purchase
     raising its level by 1, and its effect is always computed
     FROM the level (state.primalLv[id]) — never accumulated — so
     replays, reloads and migrations cannot drift it.
     Declaration (see repeatable-node-standard-2026-12-02.md):
       repeat: {
         cost:   { curve:'flat'|'linear'|'geo'|'poly', base, step?, ratio?, pow? },
         effect: { curve:'linear'|'geo'|'diminishing', per, ratio?, decay? },
         maxLevel: <optional hard cap>,
         softCap:  { knee, tail }   // optional, effect side only
       }
     `cost` on the node itself is the level-1 price and must equal
     repeatCostAt(node, 0): the fog's path-cost and the detail
     panel both read it. The soft cap mirrors softCapLogTail
     (21-fruit-harvest.js): identity up to the knee, then an
     unbounded natural-log tail — it bends, it never stops. */
  function repeatCostAt(n, lv){
    var r = n.repeat;
    if(!r) return n.cost;
    var c = r.cost || {}, base = (c.base != null ? c.base : n.cost);
    switch(c.curve){
      case 'linear': return Math.ceil(base * (1 + (c.step != null ? c.step : 1) * lv));
      case 'geo': return Math.ceil(base * Math.pow(c.ratio || 2, lv));
      case 'poly': return Math.ceil(base * Math.pow(lv + 1, c.pow || 2));
      default: return base; /* flat */
    }
  }
  function repeatEffectRawAt(n, lv){
    var r = n.repeat;
    if(!r || !(lv > 0)) return 0;
    var e = r.effect || {}, per = e.per || 0;
    switch(e.curve){
      case 'geo': { var gr = e.ratio || 1.5; return per * (Math.pow(gr, lv) - 1) / (gr - 1); }
      case 'diminishing': { var dc = (e.decay != null ? e.decay : 0.8); return per * (1 - Math.pow(dc, lv)) / (1 - dc); }
      default: return per * lv; /* linear */
    }
  }
  function repeatEffectAt(n, lv){
    var v = repeatEffectRawAt(n, lv);
    var sc = n.repeat && n.repeat.softCap;
    if(sc && v > sc.knee){
      var tail = sc.tail || 1;
      v = sc.knee + tail * Math.log(1 + (v - sc.knee) / tail);
    }
    return v;
  }
  /* Sample nodes for the standard — one per declaration pattern,
     all with weak placeholder numbers (仮置き). They sit at the
     tail of the unified chain so every pattern can be compared
     live in the real UI. The correspondence table lives in
     repeatable-node-standard-2026-12-02.md. */
  var PRIMAL_SAMPLE = [
    { id:'r_lin', name:'巡りの芽', cost:2, desc:'規格見本（直線型）：コストも効果も、レベルと一緒にまっすぐ伸びる。効果：全生産の対数 +0.02／レベル。',
      repeat:{ cost:{ curve:'linear', base:2, step:1 }, effect:{ curve:'linear', per:0.02 } } },
    { id:'r_geo', name:'拡がりの芽', cost:3, desc:'規格見本（幾何型）：コストは比1.8で、効果の伸びも比1.15で、だんだん大きくなる。効果：全生産の対数 +0.02 から幾何に伸びる。',
      repeat:{ cost:{ curve:'geo', base:3, ratio:1.8 }, effect:{ curve:'geo', per:0.02, ratio:1.15 } } },
    { id:'r_dim', name:'静まる芽', cost:4, desc:'規格見本（逓減型）：効果の伸びは少しずつ静まっていくけれど、止まりはしない。効果：全生産の対数 +0.06 から逓減して伸びる。',
      repeat:{ cost:{ curve:'geo', base:4, ratio:1.5 }, effect:{ curve:'diminishing', per:0.06, decay:0.85 } } },
    { id:'r_cap', name:'結びの芽', cost:2, desc:'規格見本（レベルキャップ付き）：レベル10で上限に届く。効果：全生産の対数 +0.03／レベル。',
      repeat:{ cost:{ curve:'linear', base:2, step:0.5 }, effect:{ curve:'linear', per:0.03 }, maxLevel:10 } },
    { id:'r_soft', name:'たゆたう芽', cost:3, desc:'規格見本（ソフトキャップ付き）：効果は対数+0.5 を境に、対数の尾を引いて緩やかに伸び続ける。効果：全生産の対数 +0.05／レベル。',
      repeat:{ cost:{ curve:'geo', base:3, ratio:1.6 }, effect:{ curve:'linear', per:0.05 }, softCap:{ knee:0.5, tail:0.25 } } },
    { id:'r_free', name:'果てなき芽', cost:1, desc:'規格見本（キャップなし）：上限なく、緩やかなコストで伸び続ける。効果：全生産の対数 +0.01／レベル。',
      repeat:{ cost:{ curve:'geo', base:1, ratio:1.25 }, effect:{ curve:'linear', per:0.01 } }, pts:[['primal', 1]] }
  ];
  var PRIMAL_SAMPLE_BY_ID = {};
  PRIMAL_SAMPLE.forEach(function(n){ PRIMAL_SAMPLE_BY_ID[n.id] = n; });

  /* ---- New nodes of the real-design shape (alpha.98) ----
     Content for the nodes the 本設計 adds: the nine directions'
     approach chains (小・中・小), their hub larges, and the fans'
     new members. Existing nodes keep their content in MTREE /
     PTREE / PRIMAL_SAMPLE above; everything's graph, price,
     position, size and direction live in PRIMAL_LAYOUT below.
     Prerequisites follow the tree's declared mode (alpha.106):
     PRIMAL_REQ_MODE is 'or' — any one road into a node opens it.
     Every node in the current shape still names a single
     prerequisite, so the declaration changes no behaviour yet;
     it is the ground the multi-route design will stand on.
     Effects are placeholder-grade and deliberately weak
     (あけ, 2026-12-02): the generic log / mult fields fold into
     prodLogBoost like the ptree-origin nodes; four nodes wire a
     small dedicated multiplier into their own system instead —
     so_hub (core gain, 09-production.js coreGainMult), bd_hub
     (offline cap, 09-production.js offlineCapSec), bd_f1 (bird
     cap, 24-birds.js birdCap), br_hub (production exponent,
     08-derived.js mtreeExpBoost) — and the survey trio
     (sv_conv / sv_disc / sv_gain) is read by 29-dig.js from
     state.primalLv. All of it is inert until bought, so saves
     that own none of these see no change at all. */
  var PRIMAL_EXTRA = [
    { id:'pr_s1', name:'原初の欠片', log:1, desc:'中心に落ちていた、小さな欠片。まだ温かい。' },
    { id:'vn_s1', name:'触れる蔓', log:1, desc:'触れるたび、蔓がそっと伸びる。' },
    { id:'vn_m1', name:'伸びる指先', log:2, desc:'指先の届く場所が、少しずつ遠くなる。' },
    { id:'vn_s2', name:'絡む蔦', log:1, desc:'蔦同士が絡み合い、ひとつの流れになる。' },
    { id:'vn_hub', name:'千手の蔓', mult:2, desc:'千の手が、森の隅々まで届く。', pts:[['vine', 3]] },
    { id:'vn_f1', name:'指の森', log:3, desc:'指先の先に、また指が生える。' },
    { id:'vn_f2', name:'掴む蔦', mult:1.5, desc:'掴んだものは、もう離さない。' },
    { id:'vn_r1', name:'巡る指先', desc:'指先は巡り、巡るたびに森が育つ。効果：全生産の対数 +0.02／レベルから複利で伸び、やがて緩やかに逓減する。',
      repeat:{ cost:{ curve:'linear', base:3600, step:1.9 }, effect:{ curve:'geo', per:0.02, ratio:1.12 }, softCap:{ knee:3, tail:1.5 } } },
    { id:'so_s1', name:'湿る土', log:1, desc:'雨の匂いのする、柔らかい土。' },
    { id:'so_m1', name:'眠る根', log:2, desc:'根は眠りながら、深くへ伸びる。' },
    { id:'so_s2', name:'還る土', log:1, desc:'落ちたものは、みな土に還る。' },
    { id:'so_hub', name:'母なる土壌', desc:'すべての還元を受け止める土。自然転輪で得る森の核 +50%。' },
    { id:'so_f1', name:'深い眠りの土', log:2, desc:'深い土の中では、時間がゆっくり流れる。' },
    { id:'w2_s1', name:'巡る芽', log:1, desc:'巡る蔦の先に、小さな芽。' },
    { id:'w2_m1', name:'輪の蔦', log:2, desc:'蔦が輪を描き、始まりと終わりが触れ合う。' },
    { id:'w2_s2', name:'戻る蔓', log:1, desc:'一度進んだ蔓が、静かに戻ってくる。' },
    { id:'w2_hub', name:'終わりを拒む輪', mult:2, desc:'終わりの形をしていない輪。回り続けることが、その答え。' },
    { id:'w2_r1', name:'巡り続ける蔦', desc:'巡り続ける蔦が、森を少しずつ押し上げる。効果：全生産の対数 +0.02／レベルから複利で伸び、やがて緩やかに逓減する。',
      repeat:{ cost:{ curve:'linear', base:1200, step:1.9 }, effect:{ curve:'geo', per:0.02, ratio:1.12 }, softCap:{ knee:3, tail:1.5 } } },
    { id:'sp_s1', name:'漂う精霊', log:1, desc:'行き場のない光が、ただ漂っている。' },
    { id:'sp_m1', name:'宿る恵み', log:2, desc:'恵みは、呼ばれる前に宿っている。' },
    { id:'sp_s2', name:'静かな光', log:1, desc:'主張しない光ほど、遠くまで届く。' },
    { id:'sp_hub', name:'当たり前の恵み', mult:2, desc:'いつもそこにあるものは、やがて空気と区別がつかなくなる。それでも、森はそれで回っている。' },
    { id:'sp_f1', name:'深い恵み', log:3, desc:'深い場所に宿る恵みは、静かに森を押し上げる。' },
    { id:'sp_r1', name:'たゆたう恵み', desc:'恵みは静まっていくけれど、止まりはしない。効果：全生産の対数 +0.09 から逓減して伸びる。',
      repeat:{ cost:{ curve:'linear', base:3600, step:1.9 }, effect:{ curve:'diminishing', per:0.09, decay:0.90 } } },
    { id:'bd_s1', name:'羽音', log:1, desc:'遠くで、羽の音がする。' },
    { id:'bd_m1', name:'渡りの鳥', log:2, desc:'鳥は季節を運び、季節は実りを運ぶ。' },
    { id:'bd_s2', name:'遠い空', log:1, desc:'空の遠さが、森の広さになる。' },
    { id:'bd_hub', name:'止まらない時', desc:'時は止まらず、待ってもくれない。オフライン進行の上限時間 ×1.5。' },
    { id:'bd_f1', name:'鳥の林', desc:'鳥の集まる林が広がる。鳥の上限 +20。' },
    { id:'bd_f2', name:'歌う鳥', log:3, desc:'歌は森の隅々に届き、眠る芽を起こす。' },
    { id:'bd_s3', name:'夕方の空', log:1, desc:'夕方の空は、一日の長さを教えてくれる。' },
    { id:'be_s1', name:'花の香り', log:1, desc:'香りは、まだ見ぬ花の知らせ。' },
    { id:'be_m1', name:'集まる蜂', log:2, desc:'香りに誘われて、蜂が集まり始める。' },
    { id:'be_s2', name:'蜜の色', log:1, desc:'蜜の色は、花の数だけある。' },
    { id:'be_hub', name:'花園の心', mult:2, desc:'花園の中心で、すべての花が蜂を待っている。' },
    { id:'be_f1', name:'踊る花', log:3, desc:'咲いた花は、蜂を待つ間に小さく踊る。' },
    { id:'be_f2', name:'蜂の巣', log:2, desc:'巣は森の営みの、もうひとつの中心。' },
    { id:'be_r1', name:'咲き続ける花', desc:'咲いては散り、散っては咲く。効果：全生産の対数 +0.02／レベルから複利で伸び、やがて緩やかに逓減する。',
      repeat:{ cost:{ curve:'linear', base:3600, step:1.9 }, effect:{ curve:'geo', per:0.02, ratio:1.12 }, softCap:{ knee:3, tail:1.5 } } },
    { id:'dg_s1', name:'若い果実', log:1, desc:'まだ青い果実が、枝の先で揺れている。' },
    { id:'dg_m1', name:'実る枝', log:2, desc:'実りの重さで、枝が静かにしなる。' },
    { id:'dg_s2', name:'土の匂い', log:1, desc:'掘り返した土の匂いは、深さの知らせ。' },
    { id:'dg_hub', name:'豊穣の果樹園', mult:2, desc:'果樹園の実りは、掘る手にも分けられる。' },
    { id:'dg_f1', name:'掘り当てる', log:3, desc:'手応えのある場所を、勘が教えてくれる。' },
    { id:'sv_conv', name:'土を識る手', desc:'蔦の本数を調査ポイントへ換える手つきが冴える。変換効率 +4%／レベル（生産対数も +0.005／レベル）。',
      repeat:{ cost:{ curve:'linear', base:1200, step:1.9 }, effect:{ curve:'linear', per:0.005 } } },
    { id:'sv_disc', name:'浅く掘る知恵', desc:'無駄のない掘り方で、必要な調査ポイントが減る。必要pt ×0.99／レベル（生産対数も +0.005／レベル）。',
      repeat:{ cost:{ curve:'linear', base:1200, step:1.9 }, effect:{ curve:'linear', per:0.005 } } },
    { id:'sv_gain', name:'深く識る目', desc:'集めた調査ポイントの読みが深くなり、実りが増す。調査ポイント最終倍率 +4%／レベル（生産対数も +0.005／レベル）。',
      repeat:{ cost:{ curve:'linear', base:3600, step:1.9 }, effect:{ curve:'linear', per:0.005 } } },
    { id:'br_s1', name:'芽吹く種', log:1, desc:'掛け合わされた種が、新しい芽吹きを見せる。' },
    { id:'br_m1', name:'交わる種', log:2, desc:'違う種同士が交わり、森の幅が広がる。' },
    { id:'br_s2', name:'移ろう花', log:1, desc:'花の色は、代を重ねて移ろっていく。' },
    { id:'br_hub', name:'混ざり合う庭', desc:'品種の混ざり合う庭。生産指数 +0.01。' },
    { id:'br_link', name:'細い脇道', desc:'庭の奥へ続く、細い脇道。なぜか、とても安い。' },
    { id:'au_hub', name:'仕掛けの大樹', mult:2, desc:'仕掛けを宿した大樹。森の営みが、少しずつ手を離れていく。' },
    { id:'au_s1', name:'歯車の実', log:2, desc:'実の中で、小さな歯車が回っている。' },
    { id:'au_eq', name:'眠る装備', log:3, desc:'土の下で眠っていた装備が、仕掛けに組み込まれる。' },
    { id:'au_r1', name:'回り続ける仕掛け', desc:'仕掛けは止まらず、回るたびに森が育つ。効果：全生産の対数 +0.02／レベルから複利で伸び、やがて緩やかに逓減する。',
      repeat:{ cost:{ curve:'linear', base:32400, step:1.9 }, effect:{ curve:'geo', per:0.02, ratio:1.12 }, softCap:{ knee:3, tail:1.5 } } },
    { id:'au_link', name:'冠への枝', desc:'大樹の冠へ伸びる、最後の枝。' }
  ];
  var PRIMAL_EXTRA_BY_ID = {};
  PRIMAL_EXTRA.forEach(function(n){ PRIMAL_EXTRA_BY_ID[n.id] = n; });


  /* ---- Unified primal tree: the real-design shape (alpha.98) ----
     alpha.87 unified the mystery tree (MTREE) and the primal
     mastery skeleton (PTREE) into ONE tree (single map, single
     ownership map state.primal, single entry = the limit break);
     alpha.93 gave it a provisional figure layout. alpha.98
     replaces that provisional shape with the REAL-DESIGN SHAPE
     (あけ, 2026-12-02 夜): a 3000x3000 world with the limit-break
     entry — a large node, and the hub of the whole tree and of
     the primal direction alike — at the centre, and nine
     directions radiating from it （つる／土壌／巡る蔦＋転輪／
     精霊＋恵み／鳥＋時間／蜂＋花／果樹園＋発掘／品種改良＋
     イベント／自動化＋装備）. Each direction is approached by a
     小・中・小 chain up to its first large node — the direction's
     hub — and the hub's fan of related medium / small nodes
     (and, where the design calls for it, a further large)
     radiates beyond it. Large nodes are one-level unlocks;
     multi-level growth lives on medium / small nodes (the
     repeatable standard). The one exception to the approach
     grammar is the road to the automation hub at the top of the
     map: it runs from the breeding direction's hub through a
     SINGLE small node, and that whole road is priced
     conspicuously cheap — the cheapness itself is the signpost.
     Prices follow a hop-depth ladder as a placeholder ruler
     (approach 5 / 8 / 12, hub 20, fan 25 / 35 / 50 / 65; the
     exception road and the six standard samples sit outside
     it); numbers and effects are placeholders, weak on purpose,
     and the balance pass comes later. Exponential production
     nodes are neutral and may sit in any direction's fan.
     alpha.156 replaces that weak ladder wholesale (Ake,
     2026-12-07: the numbers stay placeholders, the curve's
     SHAPE must be merciless): the band is a function of hop
     depth from the entry — d1 15 / d2 45 / d3 135 / d4 400 /
     d5 1200 / d6 3600 / d7 10800 / d8 32400 (x~3 per depth),
     large nodes at x2 their band, the entry itself unchanged
     at 10 (the ceiling re-arm gate reads its path cost). Two
     exception classes stay outside the band: the six standard
     samples (their old 1-4 prices), and the road to the
     automation hub — the breeding approach (3 / 6 / 10 / 20),
     the single link (5) and the automation hub itself (30) —
     kept conspicuously cheap as the signpost; every node
     BEYOND the automation hub returns to the band. Repeatable
     nodes price their level 1 at their band and climb by the
     standard's linear step (see their defs). Cross-links were
     added the same flight: each direction's mid approach node
     also accepts the previous direction's mid node (a ring of
     second roads around the centre), plus diamonds inside the
     vine / vine2 / spirit / bee fans, a soil-hub road into the
     primal spine's deep node, an equipment road into the dig
     fan's far repeatable, and a second road to the crown.
     Under OR prerequisites a cross-link can only ever cheapen
     a road — no existing owner's frontier shrinks because a
     link was added (the repricing itself is what moves
     frontiers; see the flight report). Core income was
     re-scaled as the pair of this repricing (pendingMystery
     in 17-ceiling.js).
     `dir` is internal bookkeeping only — the aura rule in
     16-tree.js groups large nodes by it. The internal scaffold
     behind the directions never appears in the game; every node
     keeps a game-side name. Ownership is keyed by node id
     (state.primal / primalLv) and every pre-alpha.98 id keeps
     its id and its effect wiring, so existing saves keep
     everything they own; only prerequisites, prices and
     positions moved. `size` ('L' / 'M' / 'S') stays presentation
     only: render radius, hit area, label scale — and, from
     alpha.98, membership of the aura landmark class. */
  /* The primal tree's prerequisite mode (alpha.106): OR — see
     the declaration block at reqModeOf. A node departs from it
     only by carrying reqMode on its PRIMAL_LAYOUT entry. */
  var PRIMAL_REQ_MODE = 'or';
  var PRIMAL_ORDER = [
    'ptree_entry', 'm_seed', 'ptree_mid', 'ptree_deep', 'pr_s1', 'r_lin',
    'r_geo', 'r_dim', 'r_cap', 'r_soft', 'r_free', 'vn_s1',
    'vn_m1', 'vn_s2', 'vn_hub', 'vn_f1', 'vn_f2', 'vn_r1',
    'so_s1', 'so_m1', 'so_s2', 'so_hub', 'm_core1', 'm_off1',
    'm_core2', 'so_f1', 'w2_s1', 'w2_m1', 'w2_s2', 'w2_hub',
    'ptree_b1', 'ptree_b2', 'm_cd1', 'm_cd2', 'm_cd3', 'w2_r1',
    'sp_s1', 'sp_m1', 'sp_s2', 'sp_hub', 'ptree_a1', 'ptree_a2',
    'sp_f1', 'sp_r1', 'bd_s1', 'bd_m1', 'bd_s2', 'bd_hub',
    'bd_f1', 'bd_f2', 'bd_s3', 'be_s1', 'be_m1', 'be_s2',
    'be_hub', 'm_bee', 'be_f1', 'be_f2', 'be_r1', 'dg_s1',
    'dg_m1', 'dg_s2', 'dg_hub', 'm_replant', 'dg_f1', 'sv_conv',
    'sv_disc', 'sv_gain', 'br_s1', 'br_m1', 'br_s2', 'br_hub',
    'm_prod1', 'm_exp1', 'm_exp2', 'm_exp3', 'm_prod2', 'm_mys',
    'm_event1', 'br_link', 'au_hub', 'au_s1', 'au_eq', 'au_r1',
    'au_link', 'm_prod3',
  ];
  var PRIMAL_LAYOUT = {
    ptree_entry:{ req:[], cost:10, x:1500, y:1500, size:'L', dir:'primal' },
    m_seed:{ req:['ptree_entry'], cost:15, x:1500, y:1760, size:'M', dir:'primal' },
    ptree_mid:{ req:['m_seed'], cost:45, x:1500, y:2030, size:'M', dir:'primal' },
    ptree_deep:{ req:['ptree_mid','so_hub'], cost:270, x:1500, y:2310, size:'L', dir:'primal' },
    pr_s1:{ req:['ptree_entry'], cost:15, x:1294, y:1745, size:'S', dir:'primal' },
    r_lin:{ req:['ptree_entry'], cost:2, x:1664, y:1560, size:'S', dir:'primal' },
    r_geo:{ req:['ptree_entry'], cost:3, x:1530, y:1672, size:'S', dir:'primal' },
    r_dim:{ req:['ptree_entry'], cost:4, x:1366, y:1612, size:'S', dir:'primal' },
    r_cap:{ req:['ptree_entry'], cost:2, x:1336, y:1440, size:'S', dir:'primal' },
    r_soft:{ req:['ptree_entry'], cost:3, x:1470, y:1328, size:'S', dir:'primal' },
    r_free:{ req:['ptree_entry'], cost:1, x:1634, y:1388, size:'S', dir:'primal' },
    vn_s1:{ req:['ptree_entry'], cost:15, x:1240, y:1650, size:'S', dir:'vine' },
    vn_m1:{ req:['vn_s1'], cost:45, x:1084, y:1740, size:'M', dir:'vine' },
    vn_s2:{ req:['vn_m1'], cost:135, x:937, y:1825, size:'S', dir:'vine' },
    vn_hub:{ req:['vn_s2'], cost:800, x:764, y:1925, size:'L', dir:'vine' },
    vn_f1:{ req:['vn_hub'], cost:1200, x:655, y:2081, size:'M', dir:'vine' },
    vn_f2:{ req:['vn_hub'], cost:1200, x:575, y:1942, size:'M', dir:'vine' },
    vn_r1:{ req:['vn_f1','vn_f2'], cost:3600, x:552, y:2228, size:'S', dir:'vine' },
    so_s1:{ req:['ptree_entry'], cost:15, x:1397, y:1782, size:'S', dir:'soil' },
    so_m1:{ req:['so_s1','vn_m1'], cost:45, x:1336, y:1951, size:'M', dir:'soil' },
    so_s2:{ req:['so_m1'], cost:135, x:1278, y:2111, size:'S', dir:'soil' },
    so_hub:{ req:['so_s2'], cost:800, x:1209, y:2299, size:'L', dir:'soil' },
    m_core1:{ req:['so_hub'], cost:1200, x:1244, y:2496, size:'M', dir:'soil' },
    m_off1:{ req:['so_hub'], cost:1200, x:1056, y:2428, size:'M', dir:'soil' },
    m_core2:{ req:['m_core1'], cost:3600, x:1277, y:2683, size:'M', dir:'soil' },
    so_f1:{ req:['so_hub'], cost:1200, x:1135, y:2501, size:'S', dir:'soil' },
    w2_s1:{ req:['ptree_entry'], cost:15, x:1603, y:1782, size:'S', dir:'vine2' },
    w2_m1:{ req:['w2_s1','so_m1'], cost:45, x:1664, y:1951, size:'M', dir:'vine2' },
    w2_s2:{ req:['w2_m1'], cost:135, x:1722, y:2111, size:'S', dir:'vine2' },
    w2_hub:{ req:['w2_s2'], cost:800, x:1791, y:2299, size:'L', dir:'vine2' },
    ptree_b1:{ req:['w2_hub'], cost:1200, x:1944, y:2428, size:'M', dir:'vine2' },
    ptree_b2:{ req:['ptree_b1'], cost:3600, x:2090, y:2550, size:'M', dir:'vine2' },
    m_cd1:{ req:['w2_hub'], cost:1200, x:1756, y:2496, size:'M', dir:'vine2' },
    m_cd2:{ req:['m_cd1','ptree_b2'], cost:3600, x:1723, y:2683, size:'M', dir:'vine2' },
    m_cd3:{ req:['m_cd2'], cost:21600, x:1690, y:2870, size:'L', dir:'vine2' },
    w2_r1:{ req:['w2_hub'], cost:1200, x:1865, y:2501, size:'S', dir:'vine2' },
    sp_s1:{ req:['ptree_entry'], cost:15, x:1205, y:1448, size:'S', dir:'spirit' },
    sp_m1:{ req:['sp_s1','br_m1'], cost:45, x:1027, y:1417, size:'M', dir:'spirit' },
    sp_s2:{ req:['sp_m1'], cost:135, x:860, y:1387, size:'S', dir:'spirit' },
    sp_hub:{ req:['sp_s2'], cost:800, x:663, y:1352, size:'L', dir:'spirit' },
    ptree_a1:{ req:['sp_hub'], cost:1200, x:475, y:1420, size:'M', dir:'spirit' },
    ptree_a2:{ req:['ptree_a1'], cost:3600, x:296, y:1485, size:'M', dir:'spirit' },
    sp_f1:{ req:['sp_hub'], cost:1200, x:510, y:1223, size:'M', dir:'spirit' },
    sp_r1:{ req:['sp_f1','ptree_a2'], cost:3600, x:372, y:1107, size:'S', dir:'spirit' },
    bd_s1:{ req:['ptree_entry'], cost:15, x:1760, y:1650, size:'S', dir:'bird' },
    bd_m1:{ req:['bd_s1','w2_m1'], cost:45, x:1916, y:1740, size:'M', dir:'bird' },
    bd_s2:{ req:['bd_m1'], cost:135, x:2063, y:1825, size:'S', dir:'bird' },
    bd_hub:{ req:['bd_s2'], cost:800, x:2236, y:1925, size:'L', dir:'bird' },
    bd_f1:{ req:['bd_hub'], cost:1200, x:2436, y:1925, size:'M', dir:'bird' },
    bd_f2:{ req:['bd_hub'], cost:1200, x:2336, y:2098, size:'M', dir:'bird' },
    bd_s3:{ req:['bd_f1'], cost:3600, x:2616, y:1925, size:'S', dir:'bird' },
    be_s1:{ req:['ptree_entry'], cost:15, x:1795, y:1448, size:'S', dir:'bee' },
    be_m1:{ req:['be_s1','bd_m1'], cost:45, x:1973, y:1417, size:'M', dir:'bee' },
    be_s2:{ req:['be_m1'], cost:135, x:2140, y:1387, size:'S', dir:'bee' },
    be_hub:{ req:['be_s2'], cost:800, x:2337, y:1352, size:'L', dir:'bee' },
    m_bee:{ req:['be_hub'], cost:1200, x:2490, y:1223, size:'M', dir:'bee' },
    be_f1:{ req:['be_hub'], cost:1200, x:2525, y:1420, size:'M', dir:'bee' },
    be_f2:{ req:['be_hub'], cost:1200, x:2478, y:1493, size:'M', dir:'bee' },
    be_r1:{ req:['be_f1','be_f2'], cost:3600, x:2694, y:1482, size:'S', dir:'bee' },
    dg_s1:{ req:['ptree_entry'], cost:15, x:1693, y:1270, size:'S', dir:'dig' },
    dg_m1:{ req:['dg_s1','be_m1'], cost:45, x:1809, y:1132, size:'M', dir:'dig' },
    dg_s2:{ req:['dg_m1'], cost:135, x:1918, y:1002, size:'S', dir:'dig' },
    dg_hub:{ req:['dg_s2'], cost:800, x:2046, y:849, size:'L', dir:'dig' },
    m_replant:{ req:['dg_hub'], cost:1200, x:2081, y:652, size:'M', dir:'dig' },
    dg_f1:{ req:['dg_hub'], cost:1200, x:1981, y:670, size:'M', dir:'dig' },
    sv_conv:{ req:['dg_hub'], cost:1200, x:2243, y:777, size:'S', dir:'dig' },
    sv_disc:{ req:['dg_hub'], cost:1200, x:2197, y:669, size:'S', dir:'dig' },
    sv_gain:{ req:['sv_conv','au_eq'], cost:3600, x:2412, y:715, size:'S', dir:'dig' },
    br_s1:{ req:['ptree_entry'], cost:3, x:1307, y:1270, size:'S', dir:'breed' },
    br_m1:{ req:['br_s1','dg_m1'], cost:6, x:1191, y:1132, size:'M', dir:'breed' },
    br_s2:{ req:['br_m1'], cost:10, x:1082, y:1002, size:'S', dir:'breed' },
    br_hub:{ req:['br_s2'], cost:20, x:954, y:849, size:'L', dir:'breed' },
    m_prod1:{ req:['br_hub'], cost:1200, x:766, y:781, size:'M', dir:'breed' },
    m_exp1:{ req:['br_hub'], cost:1200, x:919, y:652, size:'M', dir:'breed' },
    m_exp2:{ req:['m_exp1'], cost:3600, x:886, y:465, size:'M', dir:'breed' },
    m_exp3:{ req:['m_exp2'], cost:21600, x:853, y:278, size:'L', dir:'breed' },
    m_prod2:{ req:['br_hub'], cost:1200, x:819, y:688, size:'M', dir:'breed' },
    m_mys:{ req:['m_prod2'], cost:3600, x:650, y:626, size:'M', dir:'breed' },
    m_event1:{ req:['br_hub'], cost:1200, x:1019, y:670, size:'M', dir:'breed' },
    br_link:{ req:['br_hub'], cost:5, x:1227, y:749, size:'S', dir:'breed' },
    au_hub:{ req:['br_link'], cost:30, x:1500, y:650, size:'L', dir:'auto' },
    au_s1:{ req:['au_hub'], cost:10800, x:1310, y:650, size:'S', dir:'auto' },
    au_eq:{ req:['au_hub'], cost:10800, x:1690, y:650, size:'M', dir:'auto' },
    au_r1:{ req:['au_eq'], cost:32400, x:1870, y:650, size:'S', dir:'auto' },
    au_link:{ req:['au_hub'], cost:10800, x:1500, y:460, size:'S', dir:'auto' },
    m_prod3:{ req:['au_link','m_exp3'], cost:64800, x:1500, y:270, size:'L', dir:'auto' },
  };
  /* ---- Masked affinity points (alpha.108): the mechanism only ----
     Every primal node MAY declare `pts`: a list of [category,
     amount] pairs granted on purchase (per level, for repeatable
     nodes). No declaration means no grant — omission is the norm,
     and a node may name several categories (neutral nodes belong
     to no single direction). The points accumulate per category in
     stats.primalPts, across ascensions, and are MASKED data: no
     screen, table or export view in the game displays them. Their
     only reader is the band query primalPtsInBand (06-state.js),
     which exists so future dialogue lines can key on "this
     category is at least X and at most Y". Nothing in production,
     unlocking or achievements ever reads them — progression does
     not know they exist. Categories are the tree's own direction
     identifiers (the `dir` values of PRIMAL_LAYOUT); the internal
     scaffold behind the directions never appears in the game.
     The declarations shipped in this build are the minimum set
     that proves the mechanism (one single-category node, one
     multi-category node, one repeatable node) and their amounts
     are placeholders （仮置き） — the real amounts are decided
     in the primal content phase. */
  var PRIMAL_PT_CATS = ['primal', 'vine', 'soil', 'vine2', 'spirit', 'bird', 'bee', 'dig', 'breed', 'auto'];
  var PRIMAL = PRIMAL_ORDER.map(function(id){
    var src = MTREE_BY_ID[id] || PTREE_BY_ID[id] || PRIMAL_SAMPLE_BY_ID[id] || PRIMAL_EXTRA_BY_ID[id];
    var L = PRIMAL_LAYOUT[id];
    var n = { id: src.id, name: src.name, cost: L.cost, req: L.req.slice(), desc: src.desc, size: L.size, dir: L.dir };
    if(L.reqMode) n.reqMode = L.reqMode;
    if(src.log) n.log = src.log;
    if(src.mult) n.mult = src.mult;
    if(src.repeat) n.repeat = src.repeat;
    if(src.pts) n.pts = src.pts;
    return n;
  });
  var PRIMAL_BY_ID = {};
  PRIMAL.forEach(function(n){ PRIMAL_BY_ID[n.id] = n; });
  /* The world grew with the real-design shape (alpha.98):
     3000x3000, the entry at its centre. The fog mask canvas and
     the CSS fallback size in 07-primal.css are cut to it. */
  var PRIMAL_WORLD = { w: 3000, h: 3000 };
  var PRIMAL_POS = {};
  PRIMAL.forEach(function(n){ PRIMAL_POS[n.id] = { x: PRIMAL_LAYOUT[n.id].x, y: PRIMAL_LAYOUT[n.id].y }; });
  var PRIMAL_GLYPH = {
    ptree_entry:'破', ptree_a1:'夢', ptree_b1:'脈', ptree_a2:'芽', ptree_b2:'影', ptree_mid:'蕾', ptree_deep:'心',
    m_seed:'原', m_bee:'蜂', m_replant:'植', m_prod1:'核', m_core1:'環', m_cd1:'帰', m_cd2:'改', m_cd3:'極',
    m_exp1:'種', m_prod2:'乱', m_off1:'眠', m_exp2:'実', m_exp3:'芯', m_core2:'大', m_mys:'混', m_event1:'風', m_prod3:'冠',
    r_lin:'繰', r_geo:'拡', r_dim:'静', r_cap:'結', r_soft:'漂', r_free:'果',
    pr_s1:'欠',
    vn_s1:'蔓', vn_m1:'指', vn_s2:'蔦', vn_hub:'手', vn_f1:'森', vn_f2:'掴', vn_r1:'巡',
    so_s1:'土', so_m1:'根', so_s2:'還', so_hub:'母', so_f1:'眠',
    w2_s1:'芽', w2_m1:'輪', w2_s2:'戻', w2_hub:'円', w2_r1:'続',
    sp_s1:'精', sp_m1:'恵', sp_s2:'光', sp_hub:'満', sp_f1:'奥', sp_r1:'揺',
    bd_s1:'羽', bd_m1:'渡', bd_s2:'空', bd_hub:'時', bd_f1:'林', bd_f2:'歌', bd_s3:'夕',
    be_s1:'香', be_m1:'集', be_s2:'蜜', be_hub:'園', be_f1:'踊', be_f2:'巣', be_r1:'咲',
    dg_s1:'果', dg_m1:'枝', dg_s2:'匂', dg_hub:'穣', dg_f1:'掘', sv_conv:'手', sv_disc:'知', sv_gain:'目',
    br_s1:'苗', br_m1:'交', br_s2:'移', br_hub:'庭', br_link:'脇',
    au_hub:'機', au_s1:'歯', au_eq:'装', au_r1:'回', au_link:'枝'
  };

  /* ---- achievements: 323 total, category ladders in unlock order.
     Each carries a real bonus: type all/click/auto/flower + pct%.
     IDs are STABLE STRINGS: cat + '_t' + threshold (e.g. reach_t17),
     never the array index — inserting a step mid-ladder cannot shift
     another achievement's ID, so unlocks and the 到達 cap-break
     gates (reach_t17 / reach_t50) survive ladder extensions.
     Saves written before this change hold legacy index IDs
     (cat + '_' + index); migrateAchIds below converts them once,
     on load / import, via LEGACY_ACH_MAP. ---- */
