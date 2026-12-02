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
      { id:'bargain2', name:'黄金の交易網', cost:60, req:['bargain1','heartwood'], desc:'通常強化の価格 ×0.2（合計 ×0.1）。' },
      { id:'gift2', name:'祝福の市場', cost:60, req:['gift1','heartwood'], desc:'恵みの価格 ×0.2（合計 ×0.1）。' } ],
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

  /* ---- Layer branches: 土壌 / 鳥たち / 巡る蔦. Like the fruit-garden
     branch, these are ordinary 大樹 branches (not separate trees);
     each head node is the layer's 常駐化 (permanent unlock), the
     two-stage counterpart of its one-time blessing. They stay
     hidden until the forest's lifetime production reaches the
     layer's band (revealLog), mirroring the fruit branch's
     revealBand gate at e100. Soil hangs off the time branch
     （時渡りの蔦 — soil grows with time itself), birds off the
     fruit garden (they carry its seeds), vines off the crown
     (the all-production limb — the vine network lifts everything). */
  var LAYER_ROWS = [
    [ { id:'so_home', name:'土壌の常駐', cost:20, req:['timewalk'], revealLog:50, desc:'土壌が常駐化する（恵みによる周回ごとの解放が不要になり、自然転輪を跨いで土が残る）。' },
      { id:'so_deep1', name:'肥沃な大地', cost:25, req:['so_home'], revealLog:50, desc:'土壌の上限 +10段（合計 20段）。' },
      { id:'so_deep2', name:'沃土の深み', cost:40, req:['so_deep1'], revealLog:50, desc:'土壌の上限 +15段（合計 35段）。' },
      { id:'so_deep3', name:'深耕の大地', cost:70, req:['so_deep2'], revealLog:50, desc:'土壌の上限 +3段（合計 38段）。沃土のさらに下へ、根を耕し進める。' },
      { id:'so_deep4', name:'黒沃の深淵', cost:120, req:['so_deep3'], revealLog:50, desc:'土壌の上限 +3段（合計 41段）。黒く肥えた土が、深淵まで続いている。' },
      { id:'so_deep5', name:'大地の核', cost:200, req:['so_deep4'], revealLog:50, desc:'土壌の上限 +4段（合計 45段）。大地の核に届く深さ——土壌の枝の到達点。' },
      { id:'so_fruit', name:'実りを育む土', cost:30, req:['so_home'], revealLog:100, desc:'果実園の収穫で取れる種 ×1.3・株ブースト +0.1。深い土は、実りを育む。' } ],
    [ { id:'bd_home', name:'鳥たちの常駐', cost:40, req:['fr_garden'], revealLog:150, desc:'鳥たちが常駐化する（恵みによる周回ごとの解放が不要になる）。' },
      { id:'bd_carry', name:'遠運びの翼', cost:35, req:['bd_home'], revealLog:150, desc:'遠方の株の上限 4 → 8・種運びの速さ 2 倍。' },
      { id:'bd_song', name:'さえずりの共鳴', cost:45, req:['bd_home'], revealLog:150, desc:'さえずりの蓄積の効きが 1.5 倍になる。' } ],
    [ { id:'vn_home', name:'巡る蔦', cost:60, req:['crown'], revealLog:200, desc:'巡る蔦が常駐化する（恵みによる周回ごとの解放が不要になる）。' },
      { id:'vn_bind', name:'束ねる蔦', cost:50, req:['vn_home'], revealLog:200, desc:'蔓を束ねれば、一度に多くの仕事が進む。クエストの進行速度が 2 倍になる。あわせて、蔦が最大到達点まで戻る復帰加速も 2 倍になる。' },
      { id:'vn_deep', name:'根源の蔦', cost:80, req:['vn_bind'], revealLog:200, desc:'蔦の巡る速さが 2 倍になる。' },
      { id:'vn_exp', name:'指数の蔦', cost:90, req:['vn_home'], revealLog:200, desc:'生産指数 +0.005。' } ]
  ];
  LAYER_ROWS.forEach(function(r){ TREE_ROWS.push(r); r.forEach(function(n){ TREE[n.id] = n; }); });

  /* ---- Orchard multiplier (G) branch: sprouts from the soil
     branch head （土壌の常駐 — the soil limb that already feeds
     the fruit garden through 実りを育む土）. Two prerequisite
     nodes open the branch, then three stages lift G in steps:
     x1.5 -> x2.0 -> x3.0. G multiplies the BONUS part of every
     planted seed's effect (see seedMult / orchardG in the fruit
     section). The stages are reveal-gated to the e150 / e200 /
     e250 bands, pacing G to roughly x1.5 around e150, x2.0
     around e200 and x3.0 around e250 when bought on pace. No
     blessing-side G exists (held back by design). */
  var GROVE_ROWS = [
    [ { id:'g_pre1', name:'果樹園の畝', cost:10, req:['so_home'], revealLog:100, desc:'株の生産フェーズの長さ +25%。土壌の枝から果樹園へ伸びる、果樹園倍率の枝の入口。' },
      { id:'g_pre2', name:'根張りの畝', cost:15, req:['g_pre1'], revealLog:100, desc:'収穫タイマー ×0.85（実りが少し早まる）。果樹園倍率の枝が伸びていく。' },
      { id:'g_mult0', name:'果樹園倍率・小', cost:15, req:['g_pre2'], revealLog:125, desc:'果樹園倍率 ×1.25：植えた種すべての効果（ボーナス部分）が 1.25 倍になる。' },
      { id:'g_mult1', name:'果樹園倍率Ⅰ', cost:20, req:['g_mult0'], revealLog:150, desc:'果樹園倍率 ×1.5：植えた種すべての効果（ボーナス部分）が 1.5 倍になる。' },
      { id:'g_mult2', name:'果樹園倍率Ⅱ', cost:30, req:['g_mult1'], revealLog:200, desc:'果樹園倍率 ×2.0：植えた種すべての効果（ボーナス部分）が 2 倍になる。' },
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
    { id:'m_exp1', name:'指数の種', cost:5, req:['m_prod1'], desc:'生産指数 +0.008。' },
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
      repeat:{ cost:{ curve:'geo', base:1, ratio:1.25 }, effect:{ curve:'linear', per:0.01 } } }
  ];
  var PRIMAL_SAMPLE_BY_ID = {};
  PRIMAL_SAMPLE.forEach(function(n){ PRIMAL_SAMPLE_BY_ID[n.id] = n; });

  /* ---- Unified primal tree (alpha.87): the mystery tree (MTREE,
     list form) and the primal mastery skeleton (PTREE, map form)
     used to live side by side — two ownership maps, two panels,
     and TWO different roads to the same limit break. They are now
     ONE tree: a single map, a single ownership map (state.primal),
     a single entry whose purchase is the limit break.
     The layout is PROVISIONAL (あけ, 2026-12-02): alpha.87 first
     flattened every node onto one straight chain; alpha.89 splits
     the chain back into separate lines by origin — the MTREE
     segment on its own line, the PTREE segment on another with
     its original fan shape restored, the repeatable samples on a
     short line of their own — while the logical chain (order /
     req / costs / effects) stays exactly as alpha.87 defined it.
     The map's real structure (branches / radial design) is
     undecided and belongs to the primal-mastery design phase;
     nothing here pre-empts it.
     The chain order is derived from the two existing routes, not
     invented: the entry first, then the MTREE segment in its
     definition order (which was already the list's topological
     order), then the PTREE segment in its map's prerequisite
     order (entry -> a1 -> b1 -> a2 -> b2 -> mid -> deep), so no
     existing node's relative order is disturbed. Each node's req
     is rewritten to the single previous node on the chain: the
     original multi-parent gates (ptree_mid, m_prod3) are implied
     transitively, so the chain is a valid refinement of the old
     partial order and every old ownership set stays meaningful.
     Node data (name / cost / desc / log / mult) is inherited from
     the original definitions untouched — costs and effects do not
     change by a single digit. ---- */
  var PRIMAL_ORDER = [
    'ptree_entry',
    'm_seed', 'm_bee', 'm_replant', 'm_prod1', 'm_core1', 'm_cd1', 'm_cd2', 'm_cd3',
    'm_exp1', 'm_prod2', 'm_off1', 'm_exp2', 'm_exp3', 'm_core2', 'm_mys', 'm_event1', 'm_prod3',
    'ptree_a1', 'ptree_b1', 'ptree_a2', 'ptree_b2', 'ptree_mid', 'ptree_deep',
    'r_lin', 'r_geo', 'r_dim', 'r_cap', 'r_soft', 'r_free'
  ];
  var PRIMAL = PRIMAL_ORDER.map(function(id, i){
    var src = MTREE_BY_ID[id] || PTREE_BY_ID[id] || PRIMAL_SAMPLE_BY_ID[id];
    var n = { id: src.id, name: src.name, cost: src.cost, req: i === 0 ? [] : [PRIMAL_ORDER[i - 1]], desc: src.desc };
    if(src.log) n.log = src.log;
    if(src.mult) n.mult = src.mult;
    if(src.repeat) n.repeat = src.repeat;
    return n;
  });
  var PRIMAL_BY_ID = {};
  PRIMAL.forEach(function(n){ PRIMAL_BY_ID[n.id] = n; });
  /* Provisional layout (alpha.89): coordinates ONLY — the chain
     above (order, req, costs, effects, visibility) is untouched,
     and visibility is graph distance on the req graph, so where a
     node sits never changes what can be seen. Three separate
     lines by origin, in a 1200x2920 world:
       - the entry (ptree_entry) at the bottom centre, the common
         origin of the whole map;
       - the MTREE segment on one vertical line (x=280), climbing
         from m_seed just above the entry to m_prod3;
       - the PTREE segment on its own ground above, with the
         pre-unification fan restored (the original PTREE_POS
         offsets: two branches fanning up from a virtual base,
         joining at ptree_mid, ptree_deep at the top);
       - the six repeatable samples on one short horizontal line
         across the top.
     Links are drawn between req pairs wherever they sit, so the
     chain's joints between lines (entry -> m_seed, m_prod3 ->
     ptree_a1, ptree_deep -> r_lin) read as long connectors. */
  var PRIMAL_WORLD = { w: 1200, h: 2920 };
  var PRIMAL_POS = {
    ptree_entry:{ x:600, y:2798 },
    m_seed:{ x:280, y:2620 }, m_bee:{ x:280, y:2534 }, m_replant:{ x:280, y:2448 },
    m_prod1:{ x:280, y:2362 }, m_core1:{ x:280, y:2276 }, m_cd1:{ x:280, y:2190 },
    m_cd2:{ x:280, y:2104 }, m_cd3:{ x:280, y:2018 }, m_exp1:{ x:280, y:1932 },
    m_prod2:{ x:280, y:1846 }, m_off1:{ x:280, y:1760 }, m_exp2:{ x:280, y:1674 },
    m_exp3:{ x:280, y:1588 }, m_core2:{ x:280, y:1502 }, m_mys:{ x:280, y:1416 },
    m_event1:{ x:280, y:1330 }, m_prod3:{ x:280, y:1244 },
    ptree_a1:{ x:390, y:970 }, ptree_b1:{ x:810, y:970 },
    ptree_a2:{ x:230, y:770 }, ptree_b2:{ x:970, y:770 },
    ptree_mid:{ x:600, y:750 }, ptree_deep:{ x:600, y:560 },
    r_lin:{ x:140, y:300 }, r_geo:{ x:324, y:300 }, r_dim:{ x:508, y:300 },
    r_cap:{ x:692, y:300 }, r_soft:{ x:876, y:300 }, r_free:{ x:1060, y:300 }
  };
  var PRIMAL_GLYPH = {
    ptree_entry:'破', ptree_a1:'夢', ptree_b1:'脈', ptree_a2:'芽', ptree_b2:'影', ptree_mid:'蕾', ptree_deep:'心',
    m_seed:'原', m_bee:'蜂', m_replant:'植', m_prod1:'核', m_core1:'環', m_cd1:'帰', m_cd2:'改', m_cd3:'極',
    m_exp1:'種', m_prod2:'乱', m_off1:'眠', m_exp2:'実', m_exp3:'芯', m_core2:'大', m_mys:'混', m_event1:'風', m_prod3:'冠',
    r_lin:'繰', r_geo:'拡', r_dim:'静', r_cap:'結', r_soft:'漂', r_free:'果'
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
