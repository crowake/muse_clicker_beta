"use strict";
  var ACH_CATS = [
    { id:'click', label:'指先', medal:'✦', metric:function(s){ return s.stats ? bnFloorNumCapped(s.stats.totalClicks || BN_ZERO, 1000000000000) : 0; },
      steps:[1,50,100,250,500,1000,2500,5000,10000,25000,50000,100000,250000,500000,1000000,2500000,5000000,10000000,25000000,50000000,100000000,250000000,500000000,1000000000,2500000000,5000000000,10000000000,25000000000,50000000000,100000000000],
      names:['はじめの一触れ','指先の慣れ','森の顔なじみ','休みない指','蔦を呼ぶ手','千回の挨拶','森の常連','鼓動のリズム','万の指さき','絡まる運命','指先の達人','森と一心同体','十万の絆','伝説の庭師','森そのもの','二百五十万の鼓動','五百万の絆','千万の指さき','二千五百万の森羅','五千万の天蓋','一億の触れ合い','二億五千万の鼓動','五億の絆','十億の指さき','二十五億の森羅','五十億の天蓋','百億の触れ合い','二百五十億の鼓動','五百億の絆','千億の森'],
      bonus:{type:'click', pct:2}, unit:'タップ' },
    { id:'flower', label:'開花', medal:'❀', metric:function(s){ return s.stats ? bnFloorNumCapped(s.stats.totalFlowers || BN_ZERO, 1000000000) : 0; },
      steps:[1,10,25,50,100,200,350,500,750,1000,1500,2500,4000,6000,10000,15000,25000,40000,60000,100000,150000,250000,400000,600000,1000000,1500000,2500000,4000000],
      names:['最初の一輪','小さな花壇','花ざかり','小径の彩り','百輪の庭','香りの森','花の絨毯','五百輪の祝祭','花吹雪','千輪万花','花の海','咲き誇る森','四千の花冠','花園の主','万花繚乱','花の星海','二万五千の祝祭','花の大河','六万輪の森羅','十万輪の極み','花の天蓋','二十五万輪の繚乱','四十万輪の祝祭','六十万輪の星海','百万輪の繚乱','百五十万輪の大河','二百五十万輪の森羅','四百万輪の極み'],
      bonus:{type:'flower', pct:3}, unit:'輪' },
    { id:'dew', label:'生産', medal:'💧', logMetric:true,
      metric:function(s){ var L = bnLog10(s.stats.totalDew); return L === -Infinity ? 0 : L; },
      steps:[2,3,4,5,6,7,8,9,10,12,14,16,18,21,24,30,40,50,60,80,100,125,150,175,200,225,250,275,308],
      names:['しずくの雫','小さな泉','潤う森','しずくの川','実りの兆し','百万の雫','森の宝庫','しずくの湖','億の恵み','実りの大河','兆の収穫','尽きない源泉','京の実り','天文学的庭園','無量の森','三十桁の実り','彼方の泉','五十桁の森','星海の実り','八十桁の庭','百桁の森','百二十五桁の泉','無辺の庭','百七十五桁の海','二百桁の主','二百二十五桁の冠','臨界の庭師','二百七十五桁の門','旧き天井に触れた者'],
      bonus:{type:'all', pct:1}, unit:'しずく（累計）' },
    { id:'upg', label:'育成', medal:'🌿', metric:function(s){ return s.stats.upgradesBought; },
      steps:[5,15,30,50,80,120,180,250,350,500,700,1000,1400,2000],
      names:['世話好き','育てる手','庭師の卵','森の管理人','丹精込めて','育成の達人','森の設計士','緑の建築家','大庭師','五百回の丹精','七百の芽吹き','千の育み','育成の森羅','二千回の大庭師'],
      bonus:{type:'all', pct:1}, unit:'回購入' },
    { id:'spirit', label:'精霊', medal:'🧚', metric:function(s){ return s.lv.spirit; },
      steps:[1,5,10,20,35,50,75,100,150,200,300,500,750,1000],
      names:['最初の精霊','精霊の輪','賑やかな森','精霊の群れ','森の大合唱','精霊の街','百の精霊','精霊の王国','星降る精霊郷','精霊の楽園','三百の精霊','五百の精霊郷','精霊の星海','千霊の天蓋'],
      bonus:{type:'auto', pct:2}, unit:'Lv（今の周回）' },
    { id:'power', label:'つる', medal:'🌱', metric:function(s){ return s.lv.power; },
      steps:[1,5,10,20,35,50,75,100,150,200,300,500,750,1000],
      names:['芽吹く力','伸びる蔦','絡む緑','蔦の腕','森の筋肉','天を衝く蔦','百の力','蔦の巨木','空を掴む蔦','世界を巻く蔦','三百の蔦','五百の力','蔦の天蓋','千の蔦の極み'],
      bonus:{type:'click', pct:2}, unit:'Lv（今の周回）' },
    { id:'once', label:'恵み', medal:'🎁', metric:function(s){ return s.stats.maxOnceOwned; },
      steps:[1,2,3,4,5,6,8,10,12,15,18,21,25,30,35,40,45,50,55,60,65,70,75],
      names:['最初の恵み','重なる加護','恵みの連鎖','祝祭の主','恵みを束ねる者','全ての恵み','恵みの重なり','十重の加護','恵みの束ね糸','恵みの花束','恵みの連環','恵みの大輪','恵みの泉','恵みの大河','恵みの森羅','恵みの天蓋','恵みの星屑','五十の恵み','恵みの連峰','恵みの円環','恵みの深淵','恵みの極み','恵みの全て'],
      bonus:{type:'all', pct:2}, unit:'種の恵み' },
    { id:'milestone', label:'節目', medal:'🌟', metric:function(s){ var n = 0; for(var k in s.ms){ if(s.ms[k]) n++; } return n; },
      steps:[1,3,5,8,12,16,20,24,27,30,35,40,45,50,55,60,62,65,68,70,73],
      names:['最初の節目','節目の連なり','五つの節目','節目の束','節目の花束','節目の連環','節目の大輪','節目の森羅','節目の極み','全ての節目','節目の円環','節目の天蓋','節目の星屑','五十の節目','節目の連峰','節目の深淵','節目の大環','節目の久遠','節目の星淵','七十の節目','節目の全て'],
      bonus:{type:'all', pct:2}, unit:'種の節目の恵み（この周回）' },
    { id:'asc', label:'自然転輪', medal:'🌳', metric:function(s){ return s.stats.ascensions; },
      steps:[1,2,3,5,8,12,20,30,50,75,100,150,200],
      names:['初めての還帰','巡る季節','三度の生まれ変わり','森の輪廻','八度の目覚め','年輪の刻み','二十の輪','永遠の循環','五十の輪','七十五の目覚め','百の輪廻','百五十の年輪','二百の循環'],
      rewards:[null,null,null,'報酬：恵みの一括購入が解放（全生産 +3%）',null,null,null,null,null,null,null,null,null],
      bonus:{type:'all', pct:3}, unit:'回' },
    { id:'core', label:'森の核', medal:'🌰', metric:function(s){ return s.stats.totalCores; },
      steps:[1,5,15,30,60,100,200,400,700,1200,2000,3000,4500,5598],
      names:['最初の核','核の貯蔵庫','実る心核','三十の心','核の鉱脈','百の核','核の山脈','世界樹の実り','核の大地','核の大河','核の星海','核の天蓋','核の森羅','大樹の全実り'],
      bonus:{type:'all', pct:2}, unit:'個（累計）' },
    { id:'time', label:'時間', medal:'⏳', metric:function(s){ return Math.floor(s.stats.playSeconds/60); },
      steps:[5,30,60,180,600,1440,4320,10080,20160,43200],
      names:['ひとときの森','腰を据えて','一時間の庭','森の住人','十時間の絆','一日の絆','三日の森','一週間の庭','二週間の住人','一月の森'],
      bonus:{type:'all', pct:2}, unit:'分プレイ' },
    { id:'event', label:'兆し', medal:'🔮', metric:function(s){ return s.stats.eventsSeen || 0; },
      steps:[1,5,15,30,60,120],
      names:['初めての兆し','兆しの常連','森の気まぐれ','兆しに愛されて','運命の庭','兆しの主'],
      bonus:{type:'all', pct:1}, unit:'回' },
    { id:'reach', label:'到達', medal:'🌄', logMetric:true,
      metric:function(s){ return maxRunLogOf(s.stats); },
      steps:[17,50,100,125,150,175,200,225,250,308],
      names:['上限を押し上げた者','上限の彼方に立つ者','果実園に届く者','区画を拓く者','鳥の帯に届く者','畑を押し広げる者','蔦の帯に届く者','畑を完成させる者','臨界に立つ者','旧き天井に届く者'],
      rewards:['報酬：上限突破（上限拡張＋全生産 ×5）','報酬：上限突破・弐（上限拡張＋全生産 ×25）','到達の証','報酬：上限突破・参（上限拡張＋全生産 ×125）・果実園の区画 +1','到達の証','報酬：果実園の区画 +1','到達の証','報酬：果実園の区画 +1','到達の証','到達の証'],
      bonus:{type:'all', pct:0}, unit:'しずく（周回の最高生産）' },
    /* 原初の核の累計 (beta.70): this category used to count
       ceiling hits (stats.caps) on the ladder [1,3,10,20,30,50,
       75,100]. A run can only ever add +1 to caps, though, so on
       the designed path the count stalls near 11 (ten caps buy
       原初の芽, the eleventh triggers 原初回帰) and the upper
       steps were a post-break repetition grind unrelated to
       their names. The metric is now the lifetime 原初の核
       total (stats.mysteryTotal — the same figure the primal
       category below reads for its first ten): fine steps up
       to 10, then digit jumps, with a single bridge at 50.
       The bridge is load-bearing for migration: before the
       break, caps and mysteryTotal grow in lockstep (every cap
       pays exactly 1), so a pre-break holder of the old 75
       step holds exactly 7 tiers there — and the new ladder
       also reaches 7 tiers at 50, while the old 100 holder
       reaches 8 at 100. No existing holder's tier count (and
       therefore all-production bonus) ever drops. Old steps
       1 / 3 / 10 keep their IDs (cap_t1 etc.), so those
       unlocks carry over untouched; the dropped thresholds
       (20 / 30 / 75) simply stop existing, and their holders
       are re-granted along the new ladder at the next check —
       the usual retroactive behaviour of this system. */
    { id:'cap', label:'核の累積', medal:'🌀', metric:function(s){ return s.stats.mysteryTotal || 0; },
      steps:[1,2,3,5,7,10,50,100,1000,10000],
      names:['こぼれ落ちた核','重なる原初の核','核の集積','原初の核の束','原初の鉱脈','十の原初の核','原初の山脈','百の原初の核','千の原初の核','万核の主'],
      bonus:{type:'all', pct:2}, unit:'個（原初の核・累計獲得）' },
    { id:'break', label:'原初回帰', medal:'🌌', metric:function(s){ return s.limitBroken ? 1 : 0; },
      steps:[1],
      names:['限界を超えた者'],
      bonus:{type:'all', pct:3}, unit:'回' },
    { id:'bee', label:'蜂', medal:'🐝', metric:function(s){ return s.bee ? bnFloorNumCapped(s.bee.offered || BN_ZERO, 1000000000) : 0; },
      steps:[100,1000,5000,10000,50000,100000,500000,1000000,5000000,10000000,50000000,100000000,500000000,1000000000],
      names:['初めての捧げ物','蜜の小川','蜜の泉','蜜の大河','蜜の湖','蜜の海','蜜の星海','百万の捧げ物','蜜の森羅','蜜の天蓋','五千万の蜜','一億の捧げ物','蜜の円環','十億の蜜の極み'],
      bonus:{type:'all', pct:2}, unit:'個（捧げた蜂蜜・累計）' },
    { id:'hive', label:'蜂群', medal:'🐝', metric:function(s){ return Math.floor((s.bee && s.bee.bees) || 0); },
      steps:[1000],
      names:['千匹の羽音'],
      rewards:['報酬：巣箱のまとめ買いが解放（全生産 +2%）'],
      bonus:{type:'all', pct:2}, unit:'匹（蜂の数・この周回）' },
    /* soil achievements (alpha.132): the metric is the PEAK
       depth — since the rebuild, the depth itself resets at
       every ascension, so the lifetime record is the only
       stable measure (pre-rebuild saves get their peak from
       migrateSoilV1). The ladder is EXTENDED past the old
       75-step top along the new time curve (depth grows with
       the cube root of time, so the rungs spread out): the
       added rungs are PLACEHOLDERS pending test play. The
       humus multiplier gets its own ladder in the humus
       flight — this one is depth only.
       alpha.144 RE-CUT: the depth scale moved again (curve
       案3 — a P14-band peak converts to ~3,655), so the
       ladder is re-cut geometrically (x~1.5) from 10 to the
       decided ceiling of 100,000, keeping the frame of 24
       rungs x +2% (+48% total). The rung values deliberately
       avoid every alpha.132-form step value, so the rank
       carry in migrateAchIds (SOIL_ACH_CARRY) can map each
       earned tier exactly, the humus alpha.137 precedent.
       Rungs and names are PLACEHOLDERS pending test play. */
    { id:'soil', label:'土壌', medal:'🌍', metric:function(s){ return s.soil ? Math.floor(s.soil.peak || s.soil.level || 0) : 0; },
      steps:[10,15,23,34,52,78,117,176,264,396,594,891,1337,2006,3009,4513,6770,10155,15232,22848,34272,51408,77112,100000],
      names:['最初の土','十五段の土','二十三段の深さ','三十四段の土壌','土の恵み','深まる大地','百十七段の沃土','土壌の極み','二百六十四段の深淵','大地の底','五百九十四段の沃土','八百九十一段の深淵','千三百三十七段の大地','二千六段の底','三千九段の森羅','四千五百十三段の極み','六千七百七十段の沃土','一万百五十五段の大地','一万五千二百三十二段の深淵','二万二千八百四十八段の森羅','三万四千二百七十二段の沃土','五万千四百八段の深淵','七万七千百十二段の大地','十万段の極み'],
      bonus:{type:'all', pct:2}, unit:'段（土壌のピークの深さ）' },
    /* humus achievements (alpha.133; re-based alpha.137 and
       alpha.144): the quality-side ladder the soil brief
       asked for as the depth ladder's twin. The metric is a
       lifetime quantity (humus never resets) — the retired
       multiplier in alpha.133, the STRENGTH in alpha.137,
       and (alpha.144, below) the CORRECTION. decMetric
       (alpha.141): the metric is a decimal quantity, so this
       ladder's progress numbers render at two decimals
       (achValText in 13-achievements.js) — fmt()'s integer
       units showed them as "0 / 0". Earned tiers carry over
       by rank through migrateAchIds at every re-base, the
       core_t6085 precedent. */
    /* alpha.144 RE-BASE: the metric is the humus CORRECTION
       (the 1-based multiplier the composition now reads —
       humusCorrectionFromTotal in 23-soil.js), and the rungs
       are its whole numbers 2..10, about +1 of correction
       per rung (the brief's reading). The frame is unchanged
       (9 rungs x +2%); earned tiers carry over BY RANK from
       both earlier forms (see HUMUS_ACH_CARRY /
       HUMUS_ACH_CARRY2 in migrateAchIds). decMetric stays:
       the correction is a decimal quantity and its progress
       reads at two decimals. */
    { id:'humus', label:'腐葉土', medal:'🍂', decMetric:true, metric:function(s){ return humusCorrectionFromTotal(s.humus ? (s.humus.total || 0) : 0); },
      steps:[2,3,4,5,6,7,8,9,10],
      names:['質の芽生え','腐葉土の香り','根づく強さ','深まる質','巡りの強さ','豊かな腐葉土','土を支える質','質の森羅','強さの極み'],
      bonus:{type:'all', pct:2}, unit:'（腐葉土の補正・生涯）' },
    /* 発掘 (beta.72): the metric is the deepest tier a find was
       actually dug at (stats.digMaxTier, recorded in
       digProcessFinds) — NOT the reached depth counter, which
       roots1 raises without a single dig. Existing saves start
       at 0: no retroactive credit, and one dig at the frontier
       records the tier immediately, so the ladder catches up
       with deep saves on their next dig. The 100 step carries
       the deepest-follow unlock in the asc_t5 / hive_t1000
       mould (the reward text names it, the +2% still applies);
       the tail runs to 1000 because depth is uncapped and the
       deepest saves already dig past tier 1000. */
    { id:'dig', label:'発掘', medal:'⛏️', metric:function(s){ return s.stats.digMaxTier || 0; },
      steps:[1,3,5,10,20,35,50,75,100,150,250,400,700,1000],
      names:['最初の一掘り','根の届く深さ','五段の闇','十段の深み','二十段の底','深まる根路','五十段の深淵','七十五段の闇底','百段の到達者','百五十段の底','二百五十段の深淵','四百段の底知れず','七百段の闇','千段の深淵'],
      rewards:[null,null,null,null,null,null,null,null,'報酬：発掘の深さの「最深部への自動追従」が解放（全生産 +2%）',null,null,null,null,null],
      bonus:{type:'all', pct:2}, unit:'段（実際に掘った最も深い階層）' },
    { id:'bird', label:'鳥', medal:'🐦', metric:function(s){ return s.bird ? bnFloorNumCapped(s.bird.carried || BN_ZERO, 1000000000) : 0; },
      steps:[1,3,5,10,20,40,80,150,300],
      names:['最初の一粒','三粒の旅','五粒の便り','十粒の広がり','種の小径','種の大河','種の星屑','種の森羅','三百粒の世界'],
      rewards:[null,null,null,null,'報酬：仕事を任せられる鳥 +1羽','報酬：増殖の実りが 2個 に増加','報酬：仕事を任せられる鳥 +1羽・増殖の間隔が 4分 に短縮','報酬：仕事を任せられる鳥 +1羽・遠方の株の返却が 3個 に増加','報酬：遠方の株の返却が 4個 に増加'],
      bonus:{type:'all', pct:2}, unit:'個（運んだ種・累計）' },
    /* 改良：鳥フェーズの改良進捗の生涯累計（直接改良の消費＋
       作成経由の進捗。増殖の微増は数えない）が指標。報酬は
       3軸ローテーション——改良効率／増殖／作成効率が順に
       +5% ずつ、各軸 最大 +15%。効率の倍率は鳥フェーズ側の
       計算（improveEffMult 等）が実績の到達から直接読む。 */
    { id:'improve', label:'改良', medal:'🪴', metric:function(s){ return Math.floor((s.bphase && s.bphase.impTotal) || 0); },
      steps:[100,300,1000,3000,10000,30000,100000,300000,1000000],
      names:['改良のはじまり','品種の手入れ','改良の腕前','千の実りの工夫','改良の達人','品種の匠','十万の改良','改良の森羅','百万の品種改良'],
      rewards:['報酬：改良効率 +5%（直接・作成で得る改良pt ×1.05）','報酬：増殖 +5%（増殖の間隔が別枠で短縮）','報酬：作成効率 +5%（作成で得る改良pt の換算 ×1.05）','報酬：改良効率 累計+10%','報酬：増殖 累計+10%','報酬：作成効率 累計+10%','報酬：改良効率 累計+15%','報酬：増殖 累計+15%','報酬：作成効率 累計+15%'],
      bonus:{type:'all', pct:0}, unit:'pt（累計改良pt）' },
    { id:'vine', label:'巡る蔦', medal:'🍃', metric:function(s){ return s.vine ? bnFloorNumCapped(s.vine.woven || BN_ZERO, 1000000000) : 0; },
      steps:[100,500,1000,2500,5000,10000,25000,50000,100000,250000],
      names:['百の巡り','五百の巡り','千の巡り','蔦の小径','蔦の大河','万の巡り','蔦の森羅','五万の巡り','十万の巡り','蔦の天蓋'],
      bonus:{type:'all', pct:2}, unit:'（生涯で巡らせた蔦）' },
    { id:'fruit', label:'果実', medal:'🍎', metric:function(s){ return s.stats.fruits || 0; },
      steps:[1,10,25,50,100,200,400,700,1000],
      names:['最初の収穫','十度の実り','実りの小径','五十の収穫','百の実り','実りの大河','四百の収穫','実りの森羅','千の実り'],
      bonus:{type:'flower', pct:3}, unit:'回収穫' },
    /* 植え継ぎ (beta.30): a QoL unlock in the asc_t5 / hive_t1000
       mould — the reward is the feature itself, so the bonus stays
       pct:0 exactly like reach / improve, and production right
       after loading an old save is identical to before. The
       metric is the 巡る蔦 total length (vine2Total's tapBank +
       growth sum, a monotone lifetime figure) floored; the 4500
       threshold is VINE2_MILESTONES' 6th step, the midpoint of
       the skill-choice ladder (provisional).
       格上げ (beta.31): the unlock now also keeps the育成中の株
       themselves across an ascension (see the fruit block in
       doAscend) — the reward text and the grant announcement
       below say both halves. Condition, pct:0 and the total
       achievement count are unchanged. */
    { id:'replant', label:'植え継ぎ', medal:'🌼', metric:function(s){ var v2 = s.vine2 || {}; return bnFloorNumCapped(bnAdd(bnFromNumber(v2.tapBank || 0), v2.growth || BN_ZERO), 1e9); },
      steps:[4500],
      names:['巡りの植え継ぎ'],
      rewards:['報酬：果樹園で「前回の構成で植える」が解放（転輪時の植え付け構成を記憶し、在庫の範囲で一括で植え直せる）。さらに、転輪しても育成中の株がそのまま残る'],
      bonus:{type:'all', pct:0}, unit:'m（巡る蔦の総延長）' },
    /* 天井ツリー廃止（beta.3）に伴い ceiltree は数えない */
    /* alpha.87: ownership unified into s.primal, but this metric
       keeps counting exactly what it counted before — the root
       tree, the legacy evtree map, and the MTREE-origin nodes of
       the unified tree. The ptree-origin nodes were never counted
       here, so counting them now would silently move every
       player's progress; revisiting that is a design-phase call. */
    { id:'tree', label:'ツリー', medal:'🌲', metric:function(s){ var n = 0; [s.tree, s.evtree].forEach(function(t){ if(t) for(var k in t){ if(t[k]) n++; } }); if(s.primal) for(var pk in s.primal){ if(s.primal[pk] && MTREE_BY_ID[pk]) n++; } return n; },
      steps:[1,5,10,20,35,50,65,80,90,98],
      names:['最初の枝','五つの枝','十の枝ぶり','二十の枝','大樹の姿','半ばの樹冠','大樹の森羅','八十の枝','樹冠の極み','全ての枝'],
      bonus:{type:'all', pct:2}, unit:'ノード解放' },
    { id:'primal', label:'原初の核', medal:'💎', metric:function(s){ return s.stats.mysteryTotal || 0; },
      steps:[1,2,3,4,5,6,7,8,9,10],
      names:['世界の崩壊','崩壊再び','手がかりを求めて','何度でもやり直す','決して諦めない','見えてきた','手が届きそう','手応えを掴んだ','掌握の手掛かり','掌握'],
      rewards:['報酬：全生産の対数 +1（全生産 ×10）','報酬：全生産の対数 +1（全生産 ×10）','報酬：全生産の対数 +1（全生産 ×10）','報酬：全生産の対数 +1（全生産 ×10）','報酬：全生産の対数 +1（全生産 ×10）','報酬：全生産の対数 +1（全生産 ×10）','報酬：全生産の対数 +1（全生産 ×10）','報酬：全生産の対数 +1（全生産 ×10）','報酬：全生産の対数 +1（全生産 ×10）','報酬：全生産の対数 +1（全生産 ×10、全10段で合計 対数 +10＝全生産 ×100億）'],
      logBonus:1,
      bonus:{type:'all', pct:0}, unit:'個（原初の核・累計獲得）' }
  ];
  var ACHS = [];
  ACH_CATS.forEach(function(cat){
    cat.steps.forEach(function(th, i){
      ACHS.push({ id: cat.id + '_t' + th, cat: cat.id, name: cat.names[i], threshold: th,
                  bonus: cat.bonus, reward: cat.rewards ? cat.rewards[i] : null, logBonus: cat.logBonus || 0,
                  unit: cat.unit, metric: cat.metric, catLabel: cat.label, medal: cat.medal, logMetric: !!cat.logMetric, decMetric: !!cat.decMetric });
    });
  });
  var ACH_BY_ID = {};
  ACHS.forEach(function(a){ ACH_BY_ID[a.id] = a; });
  /* One-time legacy migration: pre-string-ID saves keyed unlocks by
     array index (cat + '_' + i) over the ORIGINAL ladders below.
     LEGACY_ACH_MAP resolves each such key to the stable threshold
     ID of the same step, so every already-earned achievement —
     including the cap-break gates reach_0 -> reach_t17 and
     reach_1 -> reach_t50 — keeps its unlock under the new scheme.
     Legacy keys never contain '_t' and current IDs always do, so
     the two schemes can never be confused; unknown keys are dropped. */
  var LEGACY_ACH_STEPS = {
    click:[1,50,100,250,500,1000,2500,5000,10000,25000,50000,100000,250000,500000,1000000],
    flower:[1,10,25,50,100,200,350,500,750,1000,1500,2500,4000,6000,10000],
    dew:[2,3,4,5,6,7,8,9,10,12,14,16,18,21,24,40,60,100,150,200,250,308],
    upg:[5,15,30,50,80,120,180,250,350],
    spirit:[1,5,10,20,35,50,75,100,150,200],
    power:[1,5,10,20,35,50,75,100,150,200],
    once:[1,2,3,4,5,6],
    asc:[1,2,3,5,8,12,20,30],
    core:[1,5,15,30,60,100,200,400],
    time:[5,30,60,180,600],
    event:[1,5,15,30,60,120],
    reach:[17,50],
    cap:[1,3,10],
    break:[1]
  };
  var LEGACY_ACH_MAP = {};
  Object.keys(LEGACY_ACH_STEPS).forEach(function(cid){
    LEGACY_ACH_STEPS[cid].forEach(function(th, i){ LEGACY_ACH_MAP[cid + '_' + i] = cid + '_t' + th; });
  });
  /* alpha.137: the humus ladder's rank carry (see the
     migrateAchIds branch below): the alpha.133 multiplier
     rungs, in order, mapped onto the strength rungs.
     alpha.144: re-targeted onto the CORRECTION rungs (the
     ladder's third form) — rank i to rank i, as before. The
     four alpha.133 ids that coincide with new rung ids
     (t2/t3/t4/t5) pass through the ACH_BY_ID check first
     and read as the new rungs of the same value; a save
     still carrying alpha.133-form ids has not been loaded
     since alpha.136, and every such tier is re-earnable by
     the metric at the totals those saves hold. One id is
     deliberately ABSENT here: 'humus_t1.1' was the
     alpha.133 rung 1 but is ALSO the alpha.137 rung 8 —
     every save loaded since alpha.137 carries it in the
     alpha.137 meaning, so HUMUS_ACH_CARRY2 (checked first)
     owns it. */
  var HUMUS_ACH_CARRY = {
    'humus_t1.5':'humus_t3', 'humus_t2':'humus_t4',
    'humus_t2.5':'humus_t5', 'humus_t3':'humus_t6', 'humus_t3.5':'humus_t7',
    'humus_t4':'humus_t8', 'humus_t4.5':'humus_t9', 'humus_t5':'humus_t10'
  };
  /* alpha.144: the alpha.137 strength rungs' rank carry
     onto the correction rungs — the live form every current
     save carries, so this is the carry that matters. No id
     here coincides with a new rung id. */
  var HUMUS_ACH_CARRY2 = {
    'humus_t0.15':'humus_t2', 'humus_t0.3':'humus_t3', 'humus_t0.45':'humus_t4',
    'humus_t0.6':'humus_t5', 'humus_t0.75':'humus_t6', 'humus_t0.9':'humus_t7',
    'humus_t1':'humus_t8', 'humus_t1.1':'humus_t9', 'humus_t1.25':'humus_t10'
  };
  /* alpha.144: the soil depth ladder's rank carry — the
     alpha.132-form rungs (1..300) onto the re-cut rungs
     (10..100,000), tier i to tier i, the frame unchanged
     (24 rungs x +2%). The new rung values avoid every old
     value, so no id coincides and the carry is exact. */
  var SOIL_ACH_CARRY = {
    'soil_t1':'soil_t10', 'soil_t3':'soil_t15', 'soil_t5':'soil_t23', 'soil_t8':'soil_t34',
    'soil_t12':'soil_t52', 'soil_t16':'soil_t78', 'soil_t20':'soil_t117', 'soil_t25':'soil_t176',
    'soil_t30':'soil_t264', 'soil_t35':'soil_t396', 'soil_t40':'soil_t594', 'soil_t45':'soil_t891',
    'soil_t50':'soil_t1337', 'soil_t55':'soil_t2006', 'soil_t65':'soil_t3009', 'soil_t75':'soil_t4513',
    'soil_t85':'soil_t6770', 'soil_t100':'soil_t10155', 'soil_t120':'soil_t15232', 'soil_t145':'soil_t22848',
    'soil_t175':'soil_t34272', 'soil_t210':'soil_t51408', 'soil_t250':'soil_t77112', 'soil_t300':'soil_t100000'
  };
  function migrateAchIds(ach){
    if(!ach || typeof ach !== 'object') return {};
    var out = {}, k, nu;
    for(k in ach){
      if(!ach[k]) continue;
      if(ACH_BY_ID[k]) out[k] = true;
      else if((nu = LEGACY_ACH_MAP[k])) out[nu] = true;
      /* the final 森の核 step tracks the first-layer tree total,
         which was 6,085 -> 6,193 with the orchard branch and is now
         5,598 after the root-tree rebalance: an already-earned
         core_t6085 or core_t6193 carries over to core_t5598 */
      else if((k === 'core_t6085' || k === 'core_t6193') && ACH_BY_ID['core_t5598']) out['core_t5598'] = true;
      /* alpha.137: the humus ladder's metric changed (the
         retired multiplier x1.1..x5 -> the strength
         0.15..1.25), so its threshold IDs changed with it:
         an earned tier carries over BY RANK (tier i to
         tier i, the ladder keeps its nine rungs), so no
         earned humus achievement is ever lost in the move.
         alpha.144: the ladder changed again (strength ->
         correction 2..10); both earlier forms carry by rank
         onto the new rungs. CARRY2 (the alpha.137 form, the
         live one) is checked BEFORE CARRY (alpha.133)
         because 'humus_t1.1' exists in both forms with
         different ranks and the alpha.137 meaning is the
         one current saves carry. The soil ladder's re-cut
         carries the same way (SOIL_ACH_CARRY). */
      else if(HUMUS_ACH_CARRY2[k] && ACH_BY_ID[HUMUS_ACH_CARRY2[k]]) out[HUMUS_ACH_CARRY2[k]] = true;
      else if(HUMUS_ACH_CARRY[k] && ACH_BY_ID[HUMUS_ACH_CARRY[k]]) out[HUMUS_ACH_CARRY[k]] = true;
      else if(SOIL_ACH_CARRY[k] && ACH_BY_ID[SOIL_ACH_CARRY[k]]) out[SOIL_ACH_CARRY[k]] = true;
    }
    return out;
  }

  var stages = [
    { at: 0,   name: '静かな芽吹き',     line: 'まだ小さな芽吹きね。{PlayerName}の指先が、森のはじまりなの。' },
    { at: 10,  name: '若葉の庭',         line: '若葉が広がってきたわ。いい調子、その調子。' },
    { at: 30,  name: '花ざかりの小径',   line: '見て、花ざかりの小径よ。{PlayerName}が歩くところに花が咲くのね。' },
    { at: 75,  name: '月光差す花園',     line: '月光に照らされて、花たちが光ってるわ。綺麗でしょ。' },
    { at: 150, name: '満開の森',         line: '満開の森……！ {PlayerName}が育ててくれたのね。ふふ、誇らしいわ。' }
  ];
  var randomLines = [
    'ふふ、くすぐったいわ。その指先、好きよ。',
    '蔦が{PlayerName}に絡みたがってるわ。もっと伸ばして？',
    '一輪、また一輪。森が{PlayerName}の色に染まっていくわね。',
    '水晶玉が喜んでるの。ほら、星が瞬いてるでしょ。',
    'その調子。私の森は、{PlayerName}のものよ。',
    '花の香りが濃くなってきたわ。深呼吸してごらん。',
    '蔦ってね、好きなものにほど巻き付くのよ。……何のことかしら。',
    'いいわ、そのリズム。森の鼓動みたい。'
  ];
  var flowerPalette = [
    ['#ffffff','#e8d9a0'], ['#ffd7e8','#e58bb1'], ['#e6dcff','#a78bda'],
    ['#fff3b0','#e0a91c'], ['#ffd9c2','#e8834f'], ['#d8f3dc','#57b87e']
  ];

