"use strict";
  /* ================= definitions ================= */
  /* Game version (semantic-versioning style): v3.(feature).(fix).
     The leading 3 is fixed to the current save generation (v3).
     Bump rules: a bug fix or copy tweak increments the LAST number
     only (e.g. 3.1.0 -> 3.1.1); a feature addition resets the last
     number to 0 and increments the MIDDLE number (e.g. 3.1.x -> 3.2.0).
     This constant is the ONLY place the version lives: the settings
     build caption and the definition snapshot for the debug page both
     read it from here, so a version bump touches this one line. */
  var GAME_VERSION = '3.6.6-beta.111';
  var UPGRADES = [
    { id:'power', name:'つるの力', desc:'1タップでもらえる花のしずくが +1 増える。', base:15, growth:1.7, max:0,
      icon:'<svg viewBox="0 0 24 24" fill="none" stroke="#2e7d4f" stroke-width="1.8" stroke-linecap="round"><path d="M12 21c0-6 1-10 5-14"/><path d="M12 13C9 13 6.5 11 6 7.5 9.5 7.5 12 9.5 12 13Z" fill="#57b87e" stroke="none"/><path d="M13 8c.3-3 2-5 5-5.5C18 6 16.5 8 13 8Z" fill="#8fd6ab" stroke="none"/></svg>' },
    { id:'spirit', name:'森の精霊', desc:'精霊が毎秒しずくを集めて蔦を伸ばしてくれる（基本 毎秒+1 / Lv）。', base:50, growth:1.8, max:0,
      icon:'<img src="Resource/spirit.gif" alt="">' },
    { id:'bloom', name:'大輪の花', desc:'花が咲きやすくなり、咲くたびのごほうびしずくも増える。', base:100, growth:2.2, max:10, max2:20, max3:35, max4:100,
      icon:'<svg viewBox="0 0 24 24" fill="none"><g fill="#e58bb1"><ellipse cx="12" cy="6.4" rx="2.6" ry="3.4"/><ellipse cx="17.6" cy="10.4" rx="2.6" ry="3.4" transform="rotate(72 17.6 10.4)"/><ellipse cx="15.4" cy="16.8" rx="2.6" ry="3.4" transform="rotate(144 15.4 16.8)"/><ellipse cx="8.6" cy="16.8" rx="2.6" ry="3.4" transform="rotate(216 8.6 16.8)"/><ellipse cx="6.4" cy="10.4" rx="2.6" ry="3.4" transform="rotate(288 6.4 10.4)"/></g><circle cx="12" cy="11.6" r="2.4" fill="#c9a227"/></svg>' },
    { id:'crystal', name:'水晶の共鳴', desc:'水晶玉が森全体と共鳴して、すべての生産が +20% / Lv される。', base:1000, growth:3.0, max:25, max2:40, max3:70, max4:100,
      icon:'<svg viewBox="0 0 24 24" fill="none" stroke="#7a5fb5" stroke-width="1.7" stroke-linejoin="round"><path d="M12 3l5 6-5 12L7 9z" fill="#cfc0ee"/><path d="M7 9h10M12 3v18" stroke="#7a5fb5"/></svg>' },
    { id:'roots', name:'根のネットワーク', desc:'深く張った根が精霊の働きを助け、自動生産が +25% / Lv される。', base:300, growth:2.5, max:25, max2:40, max3:70, max4:100,
      icon:'<svg viewBox="0 0 24 24" fill="none" stroke="#2e7d4f" stroke-width="1.8" stroke-linecap="round"><path d="M12 3v6"/><path d="M12 9c0 4-4 5-5 9M12 9c0 5 4 6 5 10M12 9v11"/></svg>' },
    { id:'dewpot', name:'露の収穫壺', desc:'夜露を逃さず溜める壺。1タップの実りがさらに +5 / Lv 増える。', base:2500, growth:2.0, max:0, late:true,
      icon:'<svg viewBox="0 0 24 24" fill="none" stroke="#3a7ca5" stroke-width="1.8" stroke-linejoin="round"><path d="M8 3h8M9 3c0 3-3 4-3 8a6 6 0 0 0 12 0c0-4-3-5-3-8" fill="#bfe0f2"/><path d="M8.5 14a3.5 3.5 0 0 0 5 3" stroke="#3a7ca5"/></svg>' },
    { id:'starspirit', name:'星屑の精霊', desc:'星屑から生まれた上位の精霊。自動生産が +8 / Lv 増える。', base:20000, growth:2.1, max:0, late:true,
      icon:'<svg viewBox="0 0 24 24" fill="none"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" fill="#a78bda"/><circle cx="18.5" cy="17.5" r="1.6" fill="#e9b949"/><circle cx="5.5" cy="18.5" r="1.2" fill="#74cc96"/></svg>' },
    { id:'mycelium', name:'菌糸の回路', desc:'森の底を巡る菌糸網が精霊の連携を高め、自動生産が +12% / Lv される。', base:50000, growth:2.8, max:25, max2:40, max3:70, max4:100, late:true,
      icon:'<svg viewBox="0 0 24 24" fill="none" stroke="#8a6d3b" stroke-width="1.7" stroke-linecap="round"><circle cx="6" cy="6" r="2.2" fill="#d9c08a" stroke="none"/><circle cx="18" cy="8" r="2.2" fill="#d9c08a" stroke="none"/><circle cx="10" cy="17" r="2.2" fill="#d9c08a" stroke="none"/><circle cx="19" cy="19" r="1.8" fill="#d9c08a" stroke="none"/><path d="M8 7l8 1M7 8l2 7M16 10l-4 5M12 18h5"/></svg>' },
    { id:'sunres', name:'太陽の共鳴', desc:'太陽の光と水晶が共鳴し、すべての生産が +15% / Lv される。', base:200000, growth:3.0, max:25, max2:40, max3:70, max4:100, late:true,
      icon:'<svg viewBox="0 0 24 24" fill="none" stroke="#c9862c" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4.4" fill="#f6cf6b" stroke="none"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></svg>' }
  ];
  /* One-time blessings: 108 kinds. Effects stack freely — several may
     boost the same channel, and every purchased one multiplies in.
     The first 18 climb to 100,000,000 (the first-ascension wall); the
     12 beyond it are priced by formula, not by a flat tenfold step:
     the m-th one past the wall (m = 1..12) costs 10^(8 + m(m+1)/2),
     i.e. 1e9, 1e11, 1e14, 1e18, 1e23, 1e29, 1e36, 1e44, 1e53, 1e63,
     1e74, 1e86. The jump itself grows every step (x100, x1000,
     x10000, ...), so the band is chased across many prestige loops,
     not broken through in one strong run. The literals below are that
     formula evaluated; the tree discount line cuts the paid price. */
  var ONCE = [
    { id:'dewdrop',   name:'朝露の杯',       cost:300,       mult:{click:2},         desc:'夜明けの露を集めた杯。この周回、指先の実りが増す。' },
    { id:'goldwater', name:'金のじょうろ',   cost:800,       mult:{click:2},         desc:'黄金のじょうろで水やりを。この周回、タップの実りが増す。' },
    { id:'honey',     name:'蜂蜜の壺',       cost:1500,      mult:{auto:2},          desc:'森の蜂たちが運ぶ甘い蜜。この周回、精霊たちの働きが増す。' },
    { id:'moon',      name:'月光の加護',     cost:3000,      mult:{auto:2},          desc:'月の光が森を見守る。この周回、精霊の自動生産が増す。' },
    { id:'tapdew',    name:'共鳴の雫',       cost:2500,      tapPct:0.01,            desc:'指先と水晶が共鳴する雫。この周回、タップで「毎秒の自動生産」の 1% も合わせて得られるようになる（タップ連動）。フラワーフィーバーは、この連動分も含めたタップ全体にかかる。' },
    { id:'rainbow',   name:'虹の種',         cost:6000,      mult:{all:2},           desc:'虹の根元に埋まっていた種。この周回、すべての生産が増す。' },
    { id:'stardust',  name:'星屑の肥料',     cost:12000,     mult:{flower:3},        desc:'砕けた星をまいた土壌。この周回、花のごほうびが増す。' },
    { id:'comet',     name:'彗星の尾羽',     cost:25000,     mult:{click:3},         desc:'彗星の尾から抜けた一枚。この周回、タップの実りが大きく増す。' },
    { id:'festival',  name:'蜂蜜酒の祝祭',   cost:50000,     mult:{all:2},           desc:'森じゅうが酔いしれる祝祭の夜。この周回、すべての生産が増す。' },
    { id:'aurora',    name:'極光のヴェール', cost:90000,     mult:{auto:3},          desc:'空を覆う光の帳。この周回、精霊の自動生産が大きく増す。' },
    { id:'sunfruit',  name:'太陽の果実',     cost:150000,    mult:{flower:3},        desc:'太陽を映して実る果実。この周回、花のごほうびが増す。' },
    { id:'tapring',   name:'連動の指輪',     cost:180000,    tapPct:0.01,            desc:'指先と森の生産を結ぶ指輪。この周回、タップ連動がさらに +1% 増える（毎秒の自動生産の +1% をタップでも得る）。' },
    { id:'heart',     name:'水晶の心',       cost:200000,    mult:{click:2, auto:2}, desc:'水晶玉の奥で脈打つ心。この周回、タップと自動生産が増す。' },
    { id:'deepseed',  name:'深海の種',       cost:400000,    mult:{all:2},           desc:'深い水底で眠っていた種。この周回、すべての生産が増す。' },
    { id:'oldtree',   name:'古木の祝福',     cost:1000000,   mult:{all:3},           desc:'千年生きた古木の加護。この周回、すべての生産が大きく増す。' },
    { id:'worldseed', name:'世界樹の種子',   cost:2500000,   mult:{click:5},         desc:'世界樹が落とした種子。この周回、タップの実りが跳ね上がる。' },
    { id:'starcore',  name:'星核の欠片',     cost:5000000,   mult:{auto:5},          desc:'星の核の欠片。この周回、精霊の自動生産が跳ね上がる。' },
    { id:'tapstar',   name:'星屑の連動',     cost:8000000,   tapPct:0.02,            desc:'星屑の瞬きと指先が同期する。この周回、タップ連動がさらに +2% 増える。' },
    { id:'expsprout', name:'指数の芽吹き',   cost:6000000,   exp:0.002,              desc:'小さな芽が、数の形そのものを変える。この周回、生産の指数に +0.002（生産量が 生産量^(1＋指数) で計算される）。' },
    { id:'eternalbloom', name:'永遠に咲く花', cost:12000000, mult:{flower:5},        desc:'決して散らない一輪。この周回、花のごほうびが跳ね上がる。' },
    { id:'museheart', name:'ミューズの心臓', cost:30000000,  mult:{all:3},           desc:'ミューの核の花と響き合う心臓。この周回、すべての生産が大きく増す。' },
    { id:'origin',    name:'森の起源',       cost:100000000, mult:{all:5},           desc:'森のはじまりそのもの。この周回、すべての生産が跳ね上がる。初回自然転輪（1億）と並ぶ、最初の森の到達点。' },
    /* 第二幕：1億の壁の先。ここからは価格が指数単位で跳ね上がる。
       1億で一度森を還し、核とツリーと実績で土台を固めてから周回で挑む帯。 */
    { id:'abyssdrop', name:'深淵の雫',       cost:1e9,    mult:{all:3},           desc:'1億の先、深淵から汲んだ一滴。この周回、すべての生産が大きく増す。' },
    { id:'mooncore',  name:'月核の実',       cost:1e11,   mult:{click:8},         desc:'月の核に実った果実。この周回、タップの実りが跳ね上がる。' },
    { id:'expmoon',   name:'指数の月光',     cost:1e11,   exp:0.003,              desc:'月光が指数の坂を照らす。この周回、生産の指数に +0.003（生産量が 生産量^(1＋指数) で計算される）。' },
    { id:'sunabyss',  name:'太陽の深種',     cost:1e14,  mult:{auto:8},          desc:'太陽の熱を閉じ込めた種。この周回、精霊の自動生産が跳ね上がる。' },
    { id:'galaxybloom', name:'銀河の花冠',   cost:1e18, mult:{all:4},           desc:'銀河を編んだ花冠。この周回、すべての生産が大きく増す。' },
    { id:'bees',      name:'ミツバチの恵み', costLog:20, bee:true,               desc:'花の香りに誘われて、ミツバチが森へ集まってくる。この周回、蜂の園が使えるようになる（蜂を仕事に割り振って、受粉した花と蜂蜜で森を育てる仕組み）。' },
    /* 土壌の解放（e50の帯）：上限突破・弐と並んで e50→e60（果樹園ゲート、
       alpha.175 で前倒し）を支える相方。
       土は時間でしか育たないタイムウォールの層。常駐化はツリーの時の枝。 */
    { id:'soilbed',   name:'豊かな土の恵み', costLog:50, soil:true,              desc:'森の足もとの土が、静かに深くなり始める。この周回、土壌が育つようになる（土は時間の経過そのもので育ち、育った土は全生産と果実園の実りを底上げする）。根の力の時の枝の先を取れば、土壌は常駐化する。' },
    /* 花の供給倍率（e50〜e200の帯）：開花のたびに未受粉プールへ入る量への
       倍率。既存の flower 倍率（開花時のしずく報酬）とは別物で、生涯受粉の
       開花倍率 bloomMult と同じ適用点に乗算で重なる。 */
    { id:'bloomspring', name:'花の泉',       costLog:50, bloom:3,                desc:'森の奥で絶えず湧き続ける、花の泉。この周回、開花のたびに未受粉の花が増える量が増す。' },
    { id:'voidflower', name:'虚空に咲く花',  cost:1e23, mult:{flower:10},       desc:'何もない場所に咲く一輪。この周回、花のごほうびが跳ね上がる。' },
    { id:'timetree',  name:'時樹の年輪',     cost:1e29, mult:{all:5},           desc:'万年の時を刻んだ年輪。この周回、すべての生産が跳ね上がる。' },
    { id:'expring',   name:'指数の年輪',     cost:1e29, exp:0.004,              desc:'年輪の円が、指数の形に閉じる。この周回、生産の指数に +0.004（生産量が 生産量^(1＋指数) で計算される）。' },
    { id:'starforest', name:'星森の盟約',    cost:1e36, mult:{click:10, auto:10}, desc:'星と森が結んだ古い盟約。この周回、タップと自動生産が跳ね上がる。' },
    { id:'originring', name:'起源の環',      cost:1e44, mult:{all:5},          desc:'森の起源を輪にしたもの。この周回、すべての生産が跳ね上がる。' },
    { id:'cosmosheart', name:'宇宙樹の心臓', cost:1e53, mult:{all:8},          desc:'宇宙樹と響き合う心臓。この周回、すべての生産が大きく跳ね上がる。' },
    /* 恵みの定期供給ライン（alpha.181）：土壌帯の不足区間（e53〜e99）に
       いつもどおりの倍率の恵みを等間隔で差し込み、果樹園・鳥・蔦の
       後続フェーズの帯にも同じ文法で埋めていく系統。価格間隔を
       4〜7 log に詰め、「次の買い物」が定期的に生まれる密度にする。
       あわせて土壌加速（soilAccel）も随所に置く。価格は全て e250 の
       封印（blessSealed）の内側。名前・価格は報告書の一覧で
       あけの差し替え判断を受ける前提の並び。 */
    { id:'ringdrop',  name:'年輪の雫',     costLog:57, mult:{all:6},           desc:'年輪の窪みに溜まった、時を映す雫。この周回、すべての生産が大きく増す。' },
    /* 土壌の段の効き（e60〜e94の帯、alpha.174）：土の力＝段数×補正 の
       段側の重みを上げる周回恵みの系統。既存の土壌を上げる座（ツリー
       so_deep・恵み soilAccel 系）が全部「速さ側」なのに対し、こちらは
       「効き側」——育てた段そのものの値打ちを上げる。onceAggregates の
       soilLayerW の積になり、soilBoostLog の積（段数 × 重み × 補正）
       に乗る。段も重みも周回側の量なので、生涯側の補正とは混ざらない。 */
    { id:'soilpile',  name:'積土の恵み',     costLog:60, soilLayerW:1.5,         desc:'幾重にも積み重なった土の恵み。この周回、土の力における段の効きが ×1.5 になる——積もった一層一層が、それだけ重く森を支える。' },
    /* 腐葉土の収量（節目の帯＋e225、alpha.178・仮置き）：落ち葉が
       腐葉土へ変わる収量そのものを上げる周回恵みの系統。収量の
       基礎定数（HUMUS_YIELD）は上げず、恵みで積む——長く回す
       周回ほど腐葉土が美味しくなる形（あけ決定 2026-12-09）。
       置き場所は新しい門の並びの節目ごと（果樹園 e60／鳥 e100／
       蔦 e140 の各帯）と終盤 e225。e60 と e100 は既存の恵み
       （積土の恵み／果実園の恵み等）と価格が重なるため、それぞれ
       e66／e106 へずらしてある。onceAggregates の humusYield の
       積になり、humusYieldMult を通じて分解の収量に乗る。 */
    { id:'humusferment', name:'発酵の恵み', costLog:66, humusYield:2,           desc:'森の床で静かに進む発酵の恵み。この周回、落ち葉が腐葉土へ変わる収量が ×2 になる——同じ落ち葉から、より豊かな土が生まれる。' },
    { id:'eternityseed2', name:'永劫の種子', cost:1e63, mult:{click:15, auto:15, flower:15}, desc:'永劫を眠る種子。この周回、あらゆる実りが跳ね上がる。' },
    /* 定期供給（alpha.181）：蛍火の回廊は当初 e66 の予定だったが、
       alpha.178 の発酵の恵み（腐葉土の収量、e66）と価格が重なるため
       e67 へずらしてある（統合は 178 → 181 の順）。 */
    { id:'firefly',   name:'蛍火の回廊',   costLog:67, mult:{auto:12},         desc:'蛍の光が列をなして巡る回廊。この周回、精霊の自動生産が大きく増す。' },
    { id:'expsap',    name:'指数の樹液',   costLog:71, exp:0.005,              desc:'幹を巡る樹液が、指数の形に流れていく。この周回、生産の指数に +0.005。' },
    /* 土壌加速の随所配置（alpha.181）：土壌帯の早い位置の1個。
       既存の soilAccel 系（黒土 e100／深土 e150／地底 e200／根源の土
       e250）と同じ集計座に乗り、積になる。 */
    { id:'soilyoung', name:'若土の恵み',   costLog:72, soilAccel:1.5,          desc:'まだ若く、柔らかな土の恵み。この周回、土壌が育つ速さが ×1.5 になる。' },
    { id:'worldheart', name:'世界そのものの心', cost:1e74, mult:{all:10},        desc:'世界そのものの鼓動。この周回、すべての生産が大きく跳ね上がる。' },
    { id:'soilstrata', name:'地層の恵み',   costLog:77, soilLayerW:1.5,         desc:'静かに重みを増していく地層の恵み。この周回、土の力における段の効きがさらに ×1.5 になる。' },
    { id:'azureorb',  name:'蒼玉の実',     costLog:79, mult:{click:15},        desc:'蒼い玉のように実った果実。この周回、タップの実りが跳ね上がる。' },
    { id:'bloomstorm', name:'花嵐の冠',    costLog:84, mult:{flower:15},       desc:'花びらの嵐を編み込んだ冠。この周回、花のごほうびが跳ね上がる。' },
    { id:'mugencrown', name:'無量の花冠',   cost:1e86, mult:{all:15},        desc:'数え切れない花で編んだ冠。この周回、すべての生産が極まって跳ね上がる。' },
    { id:'soillayer', name:'層土の恵み',     costLog:89, soilLayerW:1.5,         desc:'層を成して森を支える土の恵み。この周回、土の力における段の効きがさらに ×1.5 になる。' },
    { id:'earthpulse', name:'地殻の鼓動',  costLog:91, mult:{all:10},          desc:'地殻の奥で打つ、ゆっくりと大きな鼓動。この周回、すべての生産が大きく跳ね上がる。' },
    { id:'soilstack', name:'重層の恵み',     costLog:94, soilLayerW:1.5,         desc:'幾重にも重なった大地の恵み。この周回、土の力における段の効きがさらに ×1.5 になる。' },
    { id:'starlink',  name:'連動の星環',   costLog:96, tapPct:0.02,            desc:'星々を環で結ぶように、指先と森が同期する。この周回、タップ連動がさらに +2% 増える。' },
    /* 第三幕：壁の先の式の続き（m=13〜24）。価格は 10^(8 + m(m+1)/2) の
       対数で保持する（costLog）。m=24 は旧き天井そのもの 10^308。
       かつて m=25（10^333）を「天井の先」として置いていたが、カンスト
       （CAP_BN ≒ 1.8e308）を超える価格は残さない方針で、天井の先の種子は
       旧き天井の恵みと並ぶ 10^308 へ詰めた（はしごの終端はカンストまで）。 */
    { id:'abysscrown', name:'深淵の王冠',   costLog:99,  mult:{all:6},           desc:'深淵を戴く王冠。この周回、すべての生産が大きく増す。' },
    { id:'fruitgarden', name:'果実園の恵み', costLog:60, fruit:true,             desc:'森の奥に、果実の実る園が開く。この周回、果実と種の仕組みが使えるようになる（収穫は15分ごと、種は植えると長く生産を押し上げる）。根の力の果実園の枝を取れば、園は常駐化する。' },
    { id:'bloomtorrent', name:'花の奔流',    costLog:100, bloom:3,                desc:'花の香りを運ぶ、勢いづいた流れ。この周回、開花のたびに未受粉の花が増える量がさらに増す。' },
    /* 土壌上限上昇（e100〜e250の帯）：土の深さの上限をツリー側の上限へ
       加算する。上限が上がれば、深さが上限未満の間は既存の成長タイマー
       （5分/段）が自然に再開する。恵み自体は周回リセットされる。 */
    { id:'soilblack', name:'黒土の恵み',     costLog:100, soilAccel:1.5,           desc:'幾重にも積もった、黒く肥えた土の恵み。この周回、土壌が育つ速さが ×1.5 になる——土は時間でしか深くならないからこそ、速さがそのまま深さになる。' },
    /* 腐葉土の収量・第2段（鳥 e100 の帯、alpha.178）：上記 humusferment の系統。 */
    { id:'humusripe', name:'腐熟の恵み',     costLog:106, humusYield:2,           desc:'じっくりと腐熟した落ち葉の恵み。この周回、落ち葉が腐葉土へ変わる収量がさらに ×2 になる。' },
    { id:'starheart2', name:'星屑の心臓',   costLog:113, mult:{click:20},        desc:'星屑で編まれた心臓。この周回、タップの実りが大きく跳ね上がる。' },
    { id:'expdrop',    name:'指数の雫',     costLog:113, exp:0.006,              desc:'雫の落下が指数の坂を滑る。この周回、生産の指数に +0.006。' },
    /* 定期供給・果樹園帯（alpha.181）：花と果実に寄せた系統。
       帯の間隔（100→113→128→144→150）を詰める。 */
    { id:'fruitnectar', name:'果蜜の実',   costLog:120, mult:{flower:18},       desc:'蜜をたたえて実った果実。この周回、花のごほうびが大きく跳ね上がる。' },
    /* 土壌加速の随所配置（alpha.181）：果樹園帯の1個。 */
    { id:'soilgarden', name:'園土の恵み',  costLog:125, soilAccel:1.5,          desc:'園を耕して肥えた土の恵み。この周回、土壌が育つ速さがさらに ×1.5 になる。' },
    { id:'moonriver',  name:'月光の大河',   costLog:128, mult:{auto:20},         desc:'月光が大河になって森を潤す。この周回、精霊の自動生産が大きく跳ね上がる。' },
    { id:'harvestspring', name:'実りの泉', costLog:136, bloom:4,                desc:'実りの季節に湧き上がる泉。この周回、開花のたびに未受粉の花が増える量が大きく増す。' },
    /* 鳥フェーズ供給パッケージ（alpha.195）：e100〜e140 の帯に通常
       倍率の周回恵みを4つ追加する（検討資料
       bird-phase-supply-study-2026-12-10 の案A）。帯で生きている
       供給路——鳥と自動、花の供給（bloom）、指数、花のごほうび——に
       寄せ、価格は既存の階段（100→106→113→120→125→128→136→140）の
       隙間に散らす。効果は全て既存の集計座（mult／bloom／exp）に
       乗り、価格は e250 の封印（blessSealed）の内側。名前・価格・
       効果は報告書の一覧であけの差し替え判断を受ける前提の並び。 */
    { id:'birdsdance', name:'鳥たちの円舞', costLog:110, mult:{auto:15},        desc:'空を舞う鳥たちの円舞。この周回、精霊の自動生産が大きく増す。' },
    { id:'flowerpath', name:'花の巡路',     costLog:118, bloom:4,               desc:'鳥が花から花へと巡る路。この周回、開花のたびに未受粉の花が増える量が大きく増す。' },
    { id:'expwing',    name:'指数の翼',     costLog:131, exp:0.007,             desc:'風を切る翼が、指数の形を描く。この周回、生産の指数に +0.007。' },
    { id:'fruitcrown', name:'花果の冠',     costLog:138, mult:{flower:22},      desc:'花と果実を編み込んだ冠。この周回、花のごほうびが大きく跳ね上がる。' },
    /* 腐葉土の収量・第3段（蔦 e140 の帯、alpha.178）：humusferment の系統。 */
    { id:'humusdecomp', name:'分解者の恵み', costLog:140, humusYield:2,           desc:'森の床で働く、小さな分解者たちの恵み。この周回、落ち葉が腐葉土へ変わる収量がさらに ×2 になる。' },
    { id:'sunwomb',    name:'太陽の胎内',   costLog:144, mult:{all:8},           desc:'太陽の胎内で育つ森。この周回、すべての生産が大きく増す。' },
    { id:'tapvoid',    name:'虚空の連動',   costLog:144, tapPct:0.03,            desc:'虚空を挟んで指先と森が同期する。この周回、タップ連動がさらに +3% 増える。' },
    /* 鳥たちの解放（e100の帯、alpha.175 で e150 から前倒し）：果実園
       （植物）の次に来る動物の層で、e100→e140 を運ぶ主役。常駐化は
       ツリーの果実園の枝の先。 */
    { id:'birdflock', name:'鳥たちの恵み',  costLog:100, bird:true,              desc:'果実の実りに誘われて、鳥たちが森へ集まってくる。この周回、鳥たちが使えるようになる（鳥が果実園の種を遠くへ運んで遠方の株を植え、さえずりの蓄積が森を押し上げる仕組み）。根の力の果実園の枝の先を取れば、鳥たちは常駐化する。' },
    { id:'bloomfalls', name:'花の瀑布',     costLog:150, bloom:4,                desc:'花びらが滝になって降り注ぐ瀑布。この周回、開花のたびに未受粉の花が増える量が大きく増す。' },
    { id:'soildeep',  name:'深土の恵み',     costLog:150, soilAccel:2,             desc:'誰の根も届かなかった深い土の恵み。この周回、土壌が育つ速さがさらに ×2 になる。' },
    /* 定期供給・鳥帯（alpha.181）：鳥と自動生産に寄せた系統。
       帯の間隔（150→161→179）を詰める。 */
    { id:'featherwind', name:'羽風の調べ', costLog:156, mult:{auto:18},         desc:'羽ばたきが風に乗せて運ぶ調べ。この周回、精霊の自動生産が大きく跳ね上がる。' },
    /* 鳥フェーズの恵み（鳥帯）：速翼／豊穣は増殖の強化の第2段で、
       実績の第1段と重なって効く。価格位置は鳥帯の価格式の並びに
       置く：速翼 e186、豊穣 e193。
       alpha.134: 群れを呼ぶ声／群れを呼ぶ声・弐（旧 flockcall /
       flockcall2、仕事鳥 +1 羽ずつ）は廃止され、根の力ツリーの
       鳥の枝（bd_flock1 / bd_flock2）へ移った——鳥の数はインフラ
       であり、周回ごとの買い直し対象ではない（2026-12-05 の
       決定）。購入済みセーブへは migrateFlockV1 が対応ノードを
       付与するので、鳥の数が減ることはない。 */
    { id:'breedswift', name:'速翼の恵み',    costLog:186, breedFast:true,         desc:'鳥たちの翼に速さの加護。この周回、増殖の刻みが 3分に1回 まで短くなる（実績の第1段と重なる・品種連動や特化の種類（増殖間隔）の短縮とは別枠）。' },
    { id:'breedplenty', name:'豊穣の翼',     costLog:193, breedYield:true,        desc:'豊穣を運ぶ翼の加護。この周回、増殖で実る種が 1回に 3個 になる（実績の第1段と重なる）。' },
    { id:'voidgarden', name:'虚空の庭園',   costLog:161, mult:{flower:25},       desc:'虚空に浮かぶ庭園。この周回、花のごほうびが大きく跳ね上がる。' },
    { id:'passage',   name:'渡りの加護',   costLog:170, mult:{auto:25},         desc:'渡り鳥の長旅を見守る加護。この周回、精霊の自動生産が大きく跳ね上がる。' },
    /* 土壌加速の随所配置（alpha.181）：鳥帯の1個。鳥と風が運んだ土。 */
    { id:'soilwind',  name:'風土の恵み',   costLog:175, soilAccel:2,            desc:'風と鳥に運ばれて積もった土の恵み。この周回、土壌が育つ速さがさらに ×2 になる。' },
    { id:'genesisseed', name:'創世の種子',  costLog:179, mult:{all:10},          desc:'世界を創る種子。この周回、すべての生産が跳ね上がる。' },
    { id:'explimit',   name:'指数の果て',   costLog:198, exp:0.008,              desc:'指数の坂の果てに立つ標。この周回、生産の指数に +0.008。' },
    /* 蔦の解放（e140の帯、alpha.175 で e200 から前倒し）：ミューの力の
       根源である蔦そのものの層。
       蔦が自ら伸びて巡り、伸びた分が本数になってクエストへ
       割り振られる植物系の本命で、e140→e250（臨界）を運ぶ。
       常駐化はツリーの冠の枝の先。 */
    { id:'vineroot',  name:'根源の蔦の恵み', costLog:140, vine:true,              desc:'ミューの力の根源——蔦そのものが、森全体に巡り始める。この周回、巡る蔦が使えるようになる（蔦は時間とともに伸び、クエストを果たしても伸びる。伸びた長さが本数になり、進行中のクエストへ重みで配ると、受け取った本数だけ仕事が速く進む）。根の力の冠の枝の先を取れば、蔦は常駐化する。' },
    { id:'bloomsource', name:'花の源泉',    costLog:200, bloom:5,                desc:'森のすべての花が湧き出る源泉そのもの。この周回、開花のたびに未受粉の花が増える量が跳ね上がる。' },
    { id:'soilabyss', name:'地底の恵み',     costLog:200, soilAccel:2,             desc:'地の底で静かに眠っていた土の恵み。この周回、土壌が育つ速さがさらに ×2 になる。' },
    /* 定期供給・蔦帯（alpha.181）：タップ・連動・指数に寄せた系統。
       帯の間隔（200→218→239→250）を詰める。 */
    { id:'vinelink',  name:'蔦の連動',     costLog:209, tapPct:0.02,            desc:'巡る蔦のうねりと指先が同期する。この周回、タップ連動がさらに +2% 増える。' },
    { id:'twinworld',  name:'双子世界の盟約', costLog:218, mult:{all:12},        desc:'隣り合う世界と結んだ盟約。この周回、すべての生産が大きく跳ね上がる。' },
    /* 腐葉土の収量・終盤（e225、alpha.178）：humusferment の系統の締め。
       e250 の封印（blessSealed）の内側に収まる最後の節目。 */
    { id:'humusreturn', name:'還土の恵み',   costLog:225, humusYield:2,           desc:'すべての実りが土へ還っていく恵み。この周回、落ち葉が腐葉土へ変わる収量がさらに ×2 になる。' },
    /* 土壌加速の随所配置（alpha.181）：蔦帯の1個。 */
    { id:'soilroot',  name:'根元の土',     costLog:230, soilAccel:2,             desc:'蔦の根元に深く積もった土。この周回、土壌が育つ速さがさらに ×2 になる。' },
    { id:'expvine',   name:'指数の蔦',     costLog:232, exp:0.008,              desc:'蔦の伸びそのものが、指数の形をたどる。この周回、生産の指数に +0.008。' },
    { id:'starcrown2', name:'星冠の戴冠',   costLog:239, mult:{click:30, auto:30}, desc:'星の冠を戴く儀式。この周回、タップと自動生産が大きく跳ね上がる。' },
    { id:'vinefinger', name:'巡環の指',    costLog:245, mult:{click:25},        desc:'蔦の巡環に寄り添う指先。この周回、タップの実りが大きく跳ね上がる。' },
    { id:'soilcore',   name:'根源の土',     costLog:250, soilAccel:3,             desc:'森の根が最後に辿り着く、大地の根源の土。この周回、土壌が育つ速さがさらに ×3 になる。' },
    /* 原初の恵み（β先行・原初の発見トリガー）：e250 の恵み。設計どおり
       割引は一切効かず（noDiscount）、効果は伏せられたまま（fxText は
       「？？？」を返す）。購入には根の力（大樹ツリー全95ノード）の
       コンプが必須で、未コンプのまま手を伸ばすと専用トーストで
       弾かれる（buyOnce のゲート）。一度受けると stats.primalBought
       で恒常保持され、二度と並ばない。受けた瞬間に原初の発見が
       始まる（βでは BetaCheat の異変タイマーへ __betaPrimalStart
       経由で接続する）。恵みの一括購入の対象外。表示条件：
       蔦のメインクエスト15『輪が閉じる』が完了するまで姿を
       現さない（primalQuestLocked が存在自体を伏せる）。 */
    { id:'primalgift', name:'原初の恵み',   costLog:250, primal:true, noDiscount:true, desc:'森の最も奥で、静かに脈打っている何か。手を伸ばすことは、できる。' },
    { id:'deepcrown',  name:'深淵の花冠',   costLog:261, mult:{all:15},          desc:'深淵の花で編んだ冠。この周回、すべての生産が極まって跳ね上がる。' },
    { id:'expstar',    name:'指数の星屑',   costLog:261, exp:0.010,              desc:'星屑のひと粒ひと粒が、指数の坂に積もる。この周回、生産の指数に +0.010。' },
    { id:'voidbloom2', name:'無の開花',     costLog:284, mult:{flower:40},       desc:'無から咲く花。この周回、花のごほうびが極まって跳ね上がる。' },
    { id:'tapbeyond',  name:'天井の先の連動', costLog:284, tapPct:0.03,          desc:'天井の先で、指先と森の鼓動が重なる。この周回、タップ連動がさらに +3% 増える。' },
    { id:'oldceiling', name:'旧き天井の恵み', costLog:308, mult:{all:20},        desc:'かつて森を呑んだ天井そのものの加護。この周回、すべての生産が極まって跳ね上がる。' },
    { id:'beyondseed', name:'天井の先の種子', costLog:308, mult:{all:25},        desc:'天井に届いた森で実る種子。この周回、すべての生産が極まって跳ね上がる。' },
    /* 第四幕：カンスト手前まで詰めた終幕。かつては式の続きで
       359 → 749 まで伸ばしていたが、カンスト（CAP_BN ≒ 1.8e308、
       対数で約308.25）を大きく超える価格は誰にも届かないため、
       既存のはしごの上限（10^284 の段）からカンストまでの範囲に
       詰め直した：10^292 から 10^304 まで、対数で +1（×10）ずつの
       密な段が続き、その先は旧き天井の恵み／天井の先の種子
       （ともに 10^308、カンスト未満）がはしごの終端になる。
       効果は既存の系統の延長のまま：全生産 ×30→×100、
       指数 +0.012→+0.016、タップ連動 +3%→+4%。
       伏せ条件は既存の恵みと同じパターンルール（名・説明に「天井」を
       含むものだけが初回天井到達まで伏せられる）に従う。 */
    { id:'eoncrown',   name:'久遠の花冠',   costLog:292, mult:{all:30},          desc:'久遠の時を咲き続けた花で編んだ冠。この周回、すべての生産が大きく跳ね上がる。' },
    { id:'seaseed',    name:'星海の種子',   costLog:293, mult:{click:40},        desc:'星の海に漂っていた種子。この周回、タップの実りが大きく跳ね上がる。' },
    { id:'expsea',     name:'指数の星海',   costLog:293, exp:0.012,              desc:'星海の広がりそのものが、指数の形をしている。この周回、生産の指数に +0.012。' },
    { id:'seariver',   name:'星海の大河',   costLog:294, mult:{auto:40},         desc:'星海が大河になって森を潤す。この周回、精霊の自動生産が大きく跳ね上がる。' },
    { id:'allheart',   name:'万象の心臓',   costLog:295, mult:{all:35},          desc:'万象の鼓動を束ねた心臓。この周回、すべての生産が大きく跳ね上がる。' },
    { id:'farlink',    name:'果ての連動',   costLog:296, tapPct:0.03,            desc:'世界の果てを挟んで、指先と森が同期する。この周回、タップ連動がさらに +3% 増える。' },
    { id:'farbloom',   name:'彼方の開花',   costLog:296, mult:{flower:50},       desc:'彼方の空に咲く花。この周回、花のごほうびが極まって跳ね上がる。' },
    { id:'infseed',    name:'無窮の種子',   costLog:297, mult:{all:40},          desc:'窮まりのない広がりを宿した種子。この周回、すべての生産が極まって跳ね上がる。' },
    { id:'staremperor', name:'星帝の戴冠',  costLog:298, mult:{click:50, auto:50}, desc:'星々の帝を戴く儀式。この周回、タップと自動生産が極まって跳ね上がる。' },
    { id:'primcrown',  name:'原初の花冠',   costLog:299, mult:{all:45},          desc:'原初の力で編まれた花冠。この周回、すべての生産が極まって跳ね上がる。' },
    { id:'expfar',     name:'指数の彼方',   costLog:299, exp:0.014,              desc:'指数の坂の彼方に立つ標。この周回、生産の指数に +0.014。' },
    { id:'abyssbloom2', name:'深淵の開花',  costLog:300, mult:{flower:60},       desc:'深淵の底で開く花。この周回、花のごほうびが極まって跳ね上がる。' },
    { id:'eonheart',   name:'久遠の心臓',   costLog:301, mult:{all:50},          desc:'久遠の時を刻み続ける心臓。この周回、すべての生産が極まって跳ね上がる。' },
    { id:'inflink',    name:'無窮の連動',   costLog:302, tapPct:0.04,            desc:'無窮の広がりの向こうで、指先と森の鼓動が重なる。この周回、タップ連動がさらに +4% 増える。' },
    { id:'expinf',     name:'指数の無窮',   costLog:302, exp:0.016,              desc:'指数の坂が、無窮の彼方まで続いていく。この周回、生産の指数に +0.016。' },
    { id:'genesistree', name:'創世の大樹',  costLog:303, mult:{all:60},          desc:'創世の記憶を宿す大樹の加護。この周回、すべての生産が極まって跳ね上がる。' },
    { id:'infiniteseed', name:'無限の種子', costLog:304, mult:{all:100},         desc:'森の歩みの果てに実る、無限を宿した種子。この周回、すべての生産が極まって大きく跳ね上がる。' }
  ];
  function fxText(def){
    var f = def.mult || {};
    var parts = [];
    if(def.primal) parts.push('？？？');
    if(def.exp) parts.push('生産指数 +' + def.exp.toFixed(3));
    if(def.tapPct) parts.push('タップ連動 +' + Math.round(def.tapPct * 100) + '%（毎秒の自動生産の割合をタップでも得る）');
    if(def.fruit) parts.push('果実園の解放（この周回）');
    if(def.bee) parts.push('蜂の園の解放（この周回）');
    if(def.soil) parts.push('土壌の解放（この周回）');
    if(def.bird) parts.push('鳥たちの解放（この周回）');
    if(def.vine) parts.push('巡る蔦の解放（この周回）');
    if(def.bloom) parts.push('未受粉の花が増える量 ×' + def.bloom);
    if(def.soilAccel) parts.push('土壌の成長速度 ×' + def.soilAccel);
    if(def.soilLayerW) parts.push('土の力の段の効き ×' + def.soilLayerW);
    if(def.humusYield) parts.push('腐葉土の収量 ×' + def.humusYield);
    if(def.flock) parts.push('仕事を任せられる鳥 +' + def.flock + ' 羽');
    if(def.breedFast) parts.push('増殖の間隔が 3分 に短縮（第2段）');
    if(def.breedYield) parts.push('増殖の実りが 3個 に増加（第2段）');
    if(f.all) parts.push('全生産 ×' + f.all);
    if(f.click) parts.push('タップ ×' + f.click);
    if(f.auto) parts.push('自動生産 ×' + f.auto);
    if(f.flower) parts.push('花ボーナス ×' + f.flower);
    return parts.join('・');
  }
  /* Milestone blessings — Cookie-Clicker style one-time upgrades tied
     to a regular upgrade's level. When an upgrade reaches a landmark
     level, its dedicated blessing reveals itself in the shop; buying it
     multiplies THAT upgrade's own output by 2, and milestones stack
     multiplicatively, so per-level growth gets periodic jumps instead
     of staying a flat fixed value. Landmarks respect each upgrade's
     level cap (bloom 10, crystal/roots 25, power/spirit uncapped;
     the capped five gain further landmarks as cap breaks raise
     their caps — bloom 25/50/100 and crystal/roots/mycelium/sunres
     50/100 at the third break, 73 milestones in total).
     Per-run like the other one-time blessings: ascension returns them,
     purchased ones leave the shop and are listed in the stats tab.
     Price = the upgrade's raw (undiscounted) cost at the landmark
     level x10, then the blessing discount line applies on top. */
  var MS_TABLE = [
    { upg:'power',   steps:[[10,'絡み合う蔦'],[25,'天へ伸びる腕'],[50,'森を抱く蔓'],[100,'世界を巻く蔦'],[200,'天空に届く指'],[300,'星を絡める蔦'],[400,'月を抱く蔓'],[500,'天穹を這う蔦'],[600,'銀河を巻く蔓'],[700,'久遠に伸びる腕'],[800,'森羅を抱く蔦'],[900,'万象を巻く蔓'],[1000,'天の果てに届く指']] },
    { upg:'spirit',  steps:[[10,'精霊の小径'],[25,'精霊の集い'],[50,'精霊の円座'],[100,'精霊の王宮'],[200,'精霊の天蓋'],[300,'精霊の星宮'],[400,'精霊の大宮殿'],[500,'精霊の天楼'],[600,'精霊の銀河宮'],[700,'精霊の久遠殿'],[800,'精霊の森羅宮'],[900,'精霊の万象座'],[1000,'精霊の天上宮']] },
    { upg:'bloom',   steps:[[5,'花びらの重なり'],[10,'満開の極み'],[25,'花冠の連なり'],[50,'万花の天蓋'],[100,'大輪の極光']] },
    { upg:'crystal', steps:[[10,'水晶の倍音'],[25,'共鳴の極点'],[50,'水晶の共鳴環'],[100,'共鳴の天頂']] },
    { upg:'roots',   steps:[[10,'深根の結束'],[25,'大地の神経網'],[50,'深根の大樹網'],[100,'大地の根源網']] },
    { upg:'dewpot',  steps:[[10,'露の集積'],[25,'雫の貯水池'],[50,'露の大河'],[100,'夜露の海'],[200,'雫の星海'],[300,'露の銀河'],[400,'雫の天河'],[500,'露の星雲海'],[600,'雫の久遠河'],[700,'露の森羅海'],[800,'雫の万象河'],[900,'露の天淵'],[1000,'雫の宇宙海']] },
    { upg:'starspirit', steps:[[10,'星屑の輪'],[25,'星屑の集い'],[50,'星屑の円座'],[100,'星屑の王宮'],[200,'星屑の天蓋'],[300,'星屑の星宮'],[400,'星屑の大宮殿'],[500,'星屑の天楼'],[600,'星屑の銀河宮'],[700,'星屑の久遠殿'],[800,'星屑の森羅宮'],[900,'星屑の万象座'],[1000,'星屑の天上宮']] },
    { upg:'mycelium', steps:[[10,'菌糸の結束'],[25,'森底の神経網'],[50,'菌糸の大回路'],[100,'森底の根源網']] },
    { upg:'sunres',  steps:[[10,'太陽の倍音'],[25,'日輪の極点'],[50,'太陽の共鳴環'],[100,'日輪の天頂']] }
  ];
  var UPG_BY_ID = {};
  UPGRADES.forEach(function(d){ UPG_BY_ID[d.id] = d; });
  var MILESTONES = [];
  MS_TABLE.forEach(function(t){
    t.steps.forEach(function(s){
      MILESTONES.push({ id:'ms_' + t.upg + '_' + s[0], upg:t.upg, need:s[0], mult:2, name:s[1] });
    });
  });
  function msDesc(def){
    var u = UPG_BY_ID[def.upg];
    return named('「' + u.name + '」が Lv.' + def.need + ' に達した証の恵み。この周回、' + u.name + 'の生産が ' + def.mult + ' 倍になる。');
  }
  /* Tree costs are spread wide on purpose: the whole tree totals 5,613
     cores across 85 nodes (the 兆し event branch and the 土壌／鳥たち／
     巡る蔦 layer branches included), while a
     first ascension at the 100,000,000 wall yields only ~6 cores from
     dew (plus a few from flowers). One ascension buys the entrance and
     maybe one shallow node; the outer ends of each branch demand many
     loops (or a few very deep runs), so the tree opens up gradually
     across prestige runs. The map is radial: the root sits at the
     centre and branches radiate outward — N all-production, NE tap,
     E auto, SE flowers (with the fruit-garden branch), S offline,
     SW upgrade discount, W blessing discount, NW run-start support,
     and SSW the 兆し (random-event) branch. Rows below are tiers
     by distance from the root, not visual rows. */
