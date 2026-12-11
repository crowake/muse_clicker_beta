"use strict";
  /* ================= vine2: 巡る蔦フェーズ基盤 (STAGE 1, β) ======
     The redesigned vine phase (e200 redesign, STAGE 1 foundation).
     The network amplification is retired: the vine no longer takes
     a share of the other layers. Instead the vine itself GROWS —
     timer growth plus fixed quest rewards, both permanent — and
     its total length becomes a count of strands the player
     ALLOCATES to quests. Quests are data-driven (VINE_QUESTS):
     a 15-quest main chain (the first five are the tutorial;
     MQ13-MQ15 and the cycle capstone are STAGE 4), 57
     repeatable quests in three directions plus the cycle
     capstone (STAGE 2 / 4) and eighteen
     one-time quests. A pooled random event (STAGE 2) also rides
     the tick while the phase is live. Growth
     milestones offer skill choices (VINE_SKILLS); unchosen skills
     return in later choices. Every permanent buff folds into the
     EXISTING safe aggregates only: production log-adds and
     all-production multipliers go through prodLogBoost() keyed on
     vine2 ownership/accumulation, growth/quest multipliers stay
     inside this system. vine2 is a permanent layer: ascension
     (natural or forced) never resets it. */
  var VINE2_BASE_RATE = 0.05; /* m per second, provisional */
  /* beta.58 (balance decision A — compress the spine only):
     a main quest converts the strands it receives into progress
     at this multiple of the usual rate. Timer-side compression,
     main quests only: no requirement or reward of any other
     quest changes, the strand apportionment itself is untouched
     (the panel's strand counts stay the true shares), and the
     main economy never reads this value. Why a conversion
     multiple and not requirements alone: measured on the
     beta.57 build with the test-play yardstick (medians of 9
     focused runs), cutting every MQ requirement to x0.67 moved
     completion only ~5% and even x0.3 only ~15% — the phase
     clock is the shared work capacity of the one-time ladder
     (its requirements sum higher than the spine's), so the
     spine mostly waits for capacity and its own requirements
     are not the binding constraint. The requirements are still
     cut (x0.67, see the definitions); this multiple supplies
     the rest of the compression. Combined landing, same
     yardstick: focused MQ completion median 18060 s (~5 h),
     against 25200 s before. */
  var VINE2_MAIN_PROG_MULT = 4;
  /* Repeat cooldown: REMOVED in beta.11 (user decision
     2026-11-29). Repeatables no longer rest after a completion;
     the one-completion-per-tick cap with overflow discarded is
     the only brake on refiring. The legacy cd field on quest
     states is still carried (always 0 after sanitize) purely so
     old saves keep their shape — nothing reads it any more. */
  var VINE2_MILESTONES = [30, 100, 300, 800, 2000, 4500, 10000, 22000, 45000, 90000, 160000, 300000];
  var VINE_SKILLS = [
    { id:'sk_sprout', name:'肥沃な芽', desc:'生産 ×1.5' },
    { id:'sk_sun', name:'朝日の蔦', desc:'生産 ×1,000' },
    { id:'sk_swift', name:'速やかな蔓', desc:'蔦の成長速度 ×2' },
    { id:'sk_hands', name:'蔦の手先', desc:'クエスト進行速度 ×1.5' },
    { id:'sk_offline', name:'眠りの根', desc:'オフライン成長速度 ×2' },
    { id:'sk_bloom', name:'巡りの花', desc:'つるの力・森の精霊のレベルが生産を底上げ（対数スケール）' },
    { id:'sk_tide', name:'満ちる園', desc:'生産 ×2' },
    { id:'sk_weave', name:'編み目', desc:'クエスト進行速度 ×2' },
    { id:'sk_event', name:'兆しの蔦', desc:'兆しの力 +10（取得時）' },
    { id:'sk_eternal', name:'常盤の蔦', desc:'蔦の成長速度 ×3' },
    { id:'sk_star', name:'星を掴む蔓', desc:'壺と星屑のアップグレードの育ちが生産を底上げ（対数スケール）' },
    { id:'sk_world', name:'世界を巡る', desc:'生産 ×3' }
  ];
  var VINE_SKILL_BY_ID = {};
  VINE_SKILLS.forEach(function(s){ VINE_SKILL_BY_ID[s.id] = s; });
  /* Quest definitions (all numbers provisional, STAGE 1;
     MQ13-MQ15 and the cycle capstone added in STAGE 4.
     beta.58: the main quests' work requirements were rescaled
     to x0.67 of their previous values (balance decision A —
     compress the spine only; see VINE2_MAIN_PROG_MULT above
     for the timer-side half of the same change). No other
     quest's requirement or reward was touched.):
     reqType 'work' advances by the strands a quest's ratio share
     apportions to it; 'grow' completes
     when the total vine length reaches req. reward fields:
     growth (m, permanent), envLog (production log-add, accumulated),
     selfPow (growth-rate accumulation), eventPower, parallel
     (parallel-slot bonus), flag (one-time oqFlags key), equipSlot
     (permanent equipment slot, STAGE 3), cycleLog / cycleTurn
     (the closed cycle's blessing, STAGE 4), depth (excavation
     depth grant on the single dig counter, beta.51). A quest may
     also carry gateQuest: it stays hidden and unstartable until
     that quest is done; or gateDig (beta.51): hidden and
     unstartable until excavation is open. A quest with dynReq
     (beta.51, roots1 only) has its requirement resolved from its
     own completion count by vine2ReqOf instead of the static
     req field. */
  var VINE_QUESTS = [
    { id:'mq1', kind:'main', reqType:'grow', name:'最初の蔓', req:20, reward:{ growth:90 },
      desc:'蔦は、放っておいても少しずつ伸びていく。まずは総延長が 20m に届くのを見届けて。' },
    { id:'mq2', kind:'main', reqType:'work', name:'手を伸ばす', req:23500, reward:{ growth:180 }, prev:'mq1',
      desc:'伸びた蔦は「本数」として数えられる。本数は進行中の仕事へ「重み」で配られるの。重みを大きくした仕事ほど受け取る本数が増えて、その分だけ速く進むわ。' },
    { id:'mq3', kind:'main', reqType:'work', name:'巡りの仕事', req:87000, reward:{ growth:300 }, prev:'mq2',
      desc:'本数が増えれば、仕事はもっと速く回る。巡りの感触を掴んで。' },
    { id:'mq4', kind:'main', reqType:'work', name:'実りの兆し', req:201000, reward:{ growth:500 }, prev:'mq3',
      desc:'蔦が育つ節目ごとに、新しい力を選べるようになる。大きな実りを運んできて。' },
    { id:'mq5', kind:'main', reqType:'work', name:'チュートリアル卒業', req:402000, reward:{ growth:800, parallel:2 }, prev:'mq4',
      desc:'一人前の巡らせ手になるための、最後の仕上げ。新しい依頼も開くわ。' },
    { id:'mq6', kind:'main', reqType:'work', name:'気配の輪郭', req:3000000, reward:{ growth:1200, parallel:2, envLog:1 }, prev:'mq5',
      desc:'最初から感じていた気配は、蔦が伸びる先で少しだけ輪郭を持ち始めた。静かに、確かに、そこにある。' },
    { id:'mq7', kind:'main', reqType:'work', name:'静かな異常', req:6700000, reward:{ growth:1800 }, prev:'mq6',
      desc:'蔦の巡る先々で、ほんの少しだけ森の様子が違う。騒ぎ立てるようなものじゃない。でも、確かに違う。' },
    { id:'mq8', kind:'main', reqType:'work', name:'辿る手', req:13400000, reward:{ growth:2600, parallel:2, equipSlot:1 }, prev:'mq7',
      desc:'気配は逃げない。近づいても遠ざからない。ただ、蔦の届く先でずっと待っているみたい。' },
    { id:'mq9', kind:'main', reqType:'work', name:'深い巡り', req:469000000, reward:{ growth:2000, envLog:2 }, prev:'mq8',
      desc:'深く巡るほど、気配は濃くなる。森の全部が、同じ方向を向いて静まり返っている気がする。' },
    { id:'mq10', kind:'main', reqType:'work', name:'近づく影', req:737000000, reward:{ growth:3000, parallel:2 }, prev:'mq9',
      desc:'もう遠くない。蔦の先端が震えるのは、怖いからじゃない。何かに、触れかけているから。' },
    { id:'mq11', kind:'main', reqType:'work', name:'あと一歩の静けさ', req:938000000, reward:{ growth:4500, envLog:3, equipSlot:1 }, prev:'mq10',
      desc:'森が息を潜めている。最初から感じていた気配は、今はもうすぐそこにある。' },
    { id:'mq12', kind:'main', reqType:'work', name:'巡りの果て', req:1206000000, reward:{ growth:7000, parallel:1, envLog:4 }, prev:'mq11',
      desc:'蔦はまだ伸びる。この先で待つものに届くまで、あと少し——巡りは続いていく。' },
    /* ---- STAGE 4: the deepest reach (MQ13-MQ15) ----
       The spine follows the presence the vines have felt since
       the phase began. MQ15 is where the roots close the food
       chain into a cycle: what falls returns, and the forest
       becomes one wheel. Its reward opens the permanent cycle
       accumulation (cycleLog / cycleTurns) and the capstone
       repeatable below. The story stops at approach — the
       presence is close now, beyond doubt — and nothing here
       anticipates the discovery itself. */
    { id:'mq13', kind:'main', reqType:'work', name:'間近な気配', req:1675000000, reward:{ growth:12000, envLog:5 }, prev:'mq12',
      desc:'蔦と根が広がるにつれて、最初から感じていた気配のありかは、もう曖昧なものじゃなくなってきた。逃げも隠れもしない。ただ、ずっとそこに在り続けている。' },
    { id:'mq14', kind:'main', reqType:'work', name:'根の到達', req:2345000000, reward:{ growth:16000, envLog:6, equipSlot:1 }, prev:'mq13',
      desc:'根が、気配のすぐ近くまで届いた。土の下で何かが静かに息づいていて、根の先がかすかに震える。もう、触れようと思えば触れられる距離よ。' },
    { id:'mq15', kind:'main', reqType:'work', name:'輪が閉じる', req:3350000000, reward:{ growth:24000, cycleLog:10, cycleTurn:1 }, prev:'mq14',
      desc:'根が森のいちばん深いところまで届いて、落ちたものが還る道がつながった。葉が落ち、実が落ち、それが土に還って次の命を養う——森がひとつの輪になる。……そして気配はもう間近で、疑いようがない。' },
    /* ---- STAGE 4: the capstone repeatable ----
       Unlocked only once MQ15 has closed the wheel (gateQuest).
       Like every repeatable its requirement never changes; each
       completion turns the wheel once more — cycleTurns +1 and
       a cycleLog add. Additive only, never a compounding
       multiplier.
       alpha.215 (step-2 main flight, あけ's decision
       2026-12-11): the cycleLog add is reworked. The old flat
       +1 per completion — exempt from the reward multiplier
       and read into production unsaturated — was the runaway's
       engine (a fixed requirement the grown strand stock
       trivialised, completions pinned at the per-tick cap,
       +1,608 production log in nine measured minutes). The
       base is now MICRO (1e-6, PROVISIONAL), premised on the
       reward multiplier applying to it like every other
       repeatable's reward (the rm exemption is gone), and what
       it banks lands in the cycle bucket (cycleLogCyc), whose
       production read saturates (see vine2CycleLogEff). No
       strength tiers: the requirement and the base stay fixed,
       exactly as a capstone should. */
    { id:'cycle1', kind:'repeat', reqType:'work', dir:'cycle', fam:'輪', name:'輪を回す', req:20000000000, reward:{ growth:50, cycleLog:0.000001, cycleTurn:1 }, gateQuest:'mq15',
      desc:'閉じた輪は、回し続けてこそ輪であり続ける。落ちたものを還し続けていく。' },
    /* ---- beta.51: the root-digging repeatable ----
       「根を伸ばす」 takes over the name and role of the retired
       one-time oq14 (which used to open excavation). It is a
       FRAMELESS repeatable like the cycle capstone — no family,
       no load tiers — gated on excavation itself being open
       (gateDig). Its requirement is DYNAMIC, a first for a
       quest: C(n) = 1.35e9 x (n + 1) where n is THIS quest's
       own completion count (vine2ReqOf resolves it everywhere
       a requirement is read). Depth granted by other routes
       (oq15 / oq16) never enters the count, so those grants act
       as a discount. Each completion pays depth +1 (the dig
       counter, never scaled) plus a growth grant that follows
       the CURRENT depth: growth(d) = 20000 x 1.5^(d-1),
       PROVISIONAL. The req field below is only the n = 0 value,
       kept so any reader that has not been routed through
       vine2ReqOf still sees the first round's requirement. */
    { id:'roots1', kind:'repeat', reqType:'work', dir:'roots', name:'根を伸ばす', req:1350000000, dynReq:'roots', reward:{ depth:1 }, gateDig:true,
      desc:'蔦だけでなく、根も土の深くへ伸ばしていく。達成するたびに、発掘で掘れる深さが1段増えるの。' },
    /* ---- repeatable quests (STAGE 2 full set: 52 since the
       beta.21 questPow merge folded 節を増やして手を増やす into
       風を掴んで速く巡る; the cycle capstone above is separate) ----
       Direction -> family -> tier. The six STAGE 1 quests keep
       their ids, requirements and rewards as the tier 1/2 of each
       direction's lead family; every other family shares the
       300/900/2700/8100 ladder, and within a new family the main
       reward per unit of work rises monotonically with tier.
       Requirements and rewards never change with completions. */
    { id:'env1', kind:'repeat', reqType:'work', dir:'env', layer:'flower', fam:'花壇巡り', tier:1, name:'花壇巡りⅠ', req:750000, reward:{ growth:100, envLog:0.02 },
      desc:'花壇から花壇へ、蔦を巡らせて花の様子を見て回る。' },
    { id:'env2', kind:'repeat', reqType:'work', dir:'env', layer:'flower', fam:'花壇巡り', tier:2, name:'花壇巡りⅡ', req:25000000, reward:{ growth:500, envLog:0.08 },
      desc:'庭じゅうの花壇を大きく巡る手入れ。' },
    { id:'env3', kind:'repeat', reqType:'work', dir:'env', layer:'flower', fam:'花壇巡り', tier:3, name:'花壇巡りⅢ', req:300000000, reward:{ growth:2500, envLog:0.35 },
      desc:'花壇の隅々まで蔦を行き渡らせ、土と光の巡りを整える。' },
    { id:'env4', kind:'repeat', reqType:'work', dir:'env', layer:'flower', fam:'花壇巡り', tier:4, name:'花壇巡りⅣ', req:2500000000, reward:{ growth:10000, envLog:1.5 },
      desc:'花壇という花壇を一つの庭として結ぶ大巡り。' },
    { id:'envb1', kind:'repeat', reqType:'work', dir:'env', layer:'bee', fam:'蜂の巣房に絡む', tier:1, name:'蜂の巣房に絡むⅠ', req:750000, reward:{ growth:60, envLog:0.012 },
      desc:'蜂の巣房にそっと蔦を絡め、巣のまわりの花を増やす。' },
    { id:'envb2', kind:'repeat', reqType:'work', dir:'env', layer:'bee', fam:'蜂の巣房に絡む', tier:2, name:'蜂の巣房に絡むⅡ', req:25000000, reward:{ growth:300, envLog:0.05 },
      desc:'巣房のまわりに花の通り道を編む。' },
    { id:'envb3', kind:'repeat', reqType:'work', dir:'env', layer:'bee', fam:'蜂の巣房に絡む', tier:3, name:'蜂の巣房に絡むⅢ', req:300000000, reward:{ growth:1500, envLog:0.22 },
      desc:'蜂たちの出入りを邪魔しないよう、蔦の絡ませ方を工夫する。' },
    { id:'envb4', kind:'repeat', reqType:'work', dir:'env', layer:'bee', fam:'蜂の巣房に絡む', tier:4, name:'蜂の巣房に絡むⅣ', req:2500000000, reward:{ growth:6000, envLog:0.9 },
      desc:'巣と花壇を蔦で結び、蜂の巡回路を庭の隅々まで広げる。' },
    { id:'envt1', kind:'repeat', reqType:'work', dir:'env', layer:'bird', fam:'鳥の止まり木を編む', tier:1, name:'鳥の止まり木を編むⅠ', req:750000, reward:{ growth:60, envLog:0.012 },
      desc:'鳥が休めるよう、枝に蔦を編んで小さな止まり木を作る。' },
    { id:'envt2', kind:'repeat', reqType:'work', dir:'env', layer:'bird', fam:'鳥の止まり木を編む', tier:2, name:'鳥の止まり木を編むⅡ', req:25000000, reward:{ growth:300, envLog:0.05 },
      desc:'止まり木同士を蔦でつなぎ、鳥の休憩所を増やす。' },
    { id:'envt3', kind:'repeat', reqType:'work', dir:'env', layer:'bird', fam:'鳥の止まり木を編む', tier:3, name:'鳥の止まり木を編むⅢ', req:300000000, reward:{ growth:1500, envLog:0.22 },
      desc:'高い枝にも止まり木を編み、さえずりの届く範囲を広げる。' },
    { id:'envt4', kind:'repeat', reqType:'work', dir:'env', layer:'bird', fam:'鳥の止まり木を編む', tier:4, name:'鳥の止まり木を編むⅣ', req:2500000000, reward:{ growth:6000, envLog:0.9 },
      desc:'森の木々を止まり木の連なりで結ぶ大仕事。' },
    { id:'envs1', kind:'repeat', reqType:'work', dir:'env', layer:'seed', fam:'種の眠る土を撫でる', tier:1, name:'種の眠る土を撫でるⅠ', req:750000, reward:{ growth:60, envLog:0.012 },
      desc:'種の眠る土を、蔦の先でそっと撫でて起こさないよう整える。' },
    { id:'envs2', kind:'repeat', reqType:'work', dir:'env', layer:'seed', fam:'種の眠る土を撫でる', tier:2, name:'種の眠る土を撫でるⅡ', req:25000000, reward:{ growth:300, envLog:0.05 },
      desc:'眠る種の並びに沿って、水の通り道を撫でつける。' },
    { id:'envs3', kind:'repeat', reqType:'work', dir:'env', layer:'seed', fam:'種の眠る土を撫でる', tier:3, name:'種の眠る土を撫でるⅢ', req:300000000, reward:{ growth:1500, envLog:0.22 },
      desc:'深い土の眠りを妨げず、表面だけを丁寧に撫で整える。' },
    { id:'envs4', kind:'repeat', reqType:'work', dir:'env', layer:'seed', fam:'種の眠る土を撫でる', tier:4, name:'種の眠る土を撫でるⅣ', req:2500000000, reward:{ growth:6000, envLog:0.9 },
      desc:'種の眠る土全体を一枚の布のように撫で通す。' },
    { id:'envm1', kind:'repeat', reqType:'work', dir:'env', layer:'soil', fam:'菌糸の網と結ぶ', tier:1, name:'菌糸の網と結ぶⅠ', req:750000, reward:{ growth:60, envLog:0.012 },
      desc:'土の中で広がる菌糸の網に、蔦の先をそっと結ぶ。' },
    { id:'envm2', kind:'repeat', reqType:'work', dir:'env', layer:'soil', fam:'菌糸の網と結ぶ', tier:2, name:'菌糸の網と結ぶⅡ', req:25000000, reward:{ growth:300, envLog:0.05 },
      desc:'菌糸の網の結び目を増やし、土の恵みの行き来を助ける。' },
    { id:'envm3', kind:'repeat', reqType:'work', dir:'env', layer:'soil', fam:'菌糸の網と結ぶ', tier:3, name:'菌糸の網と結ぶⅢ', req:300000000, reward:{ growth:1500, envLog:0.22 },
      desc:'網の遠くまで蔦を届かせ、結び目を丁寧に増やしていく。' },
    { id:'envm4', kind:'repeat', reqType:'work', dir:'env', layer:'soil', fam:'菌糸の網と結ぶ', tier:4, name:'菌糸の網と結ぶⅣ', req:2500000000, reward:{ growth:6000, envLog:0.9 },
      desc:'菌糸の網と蔦の巡りを一つの大きな輪に結ぶ。' },
    { id:'self1', kind:'repeat', reqType:'work', dir:'self', fam:'幹を太らせる', tier:1, name:'幹を太らせるⅠ', req:750000, reward:{ growth:100, selfPow:0.0002 },
      desc:'幹に蔦を巻き重ね、少しずつ太らせていく。' },
    { id:'self2', kind:'repeat', reqType:'work', dir:'self', fam:'幹を太らせる', tier:2, name:'幹を太らせるⅡ', req:25000000, reward:{ growth:500, selfPow:0.0006 },
      desc:'幹の周りを何重にも巡らせ、芯から太らせる大きな仕事。' },
    { id:'self3', kind:'repeat', reqType:'work', dir:'self', fam:'幹を太らせる', tier:3, name:'幹を太らせるⅢ', req:300000000, reward:{ growth:2500, selfPow:0.002 },
      desc:'幹の年輪に沿うように蔦を巡らせ、太さを底上げする。' },
    { id:'self4', kind:'repeat', reqType:'work', dir:'self', fam:'幹を太らせる', tier:4, name:'幹を太らせるⅣ', req:2500000000, reward:{ growth:10000, selfPow:0.005 },
      desc:'幹全体を巡りの力で包み、大樹の風格まで太らせる。' },
    { id:'selfs1', kind:'repeat', reqType:'work', dir:'self', fam:'陽だまりへ伸びる', tier:1, name:'陽だまりへ伸びるⅠ', req:750000, reward:{ growth:60, rewardPow:0.0001 },
      desc:'光の差す方へ、先端を少しずつ伸ばしていく。' },
    { id:'selfs2', kind:'repeat', reqType:'work', dir:'self', fam:'陽だまりへ伸びる', tier:2, name:'陽だまりへ伸びるⅡ', req:25000000, reward:{ growth:300, rewardPow:0.0003 },
      desc:'陽だまりの移ろいに合わせて、伸びる方向を細かく直す。' },
    { id:'selfs3', kind:'repeat', reqType:'work', dir:'self', fam:'陽だまりへ伸びる', tier:3, name:'陽だまりへ伸びるⅢ', req:300000000, reward:{ growth:1500, rewardPow:0.001 },
      desc:'枝葉の隙間を縫って、一番明るい場所まで届かせる。' },
    { id:'selfs4', kind:'repeat', reqType:'work', dir:'self', fam:'陽だまりへ伸びる', tier:4, name:'陽だまりへ伸びるⅣ', req:2500000000, reward:{ growth:6000, rewardPow:0.003 },
      desc:'森一番の陽だまりまで蔦を伸ばしきる。' },
    { id:'selfr1', kind:'repeat', reqType:'work', dir:'self', fam:'深く根を張る', tier:1, name:'深く根を張るⅠ', req:750000, reward:{ growth:60, retPow:0.0001 },
      desc:'土の浅いところに、細い根をそっと張る。' },
    { id:'selfr2', kind:'repeat', reqType:'work', dir:'self', fam:'深く根を張る', tier:2, name:'深く根を張るⅡ', req:25000000, reward:{ growth:300, retPow:0.0003 },
      desc:'根を一層深くまで届かせ、水の気配を掴む。' },
    { id:'selfr3', kind:'repeat', reqType:'work', dir:'self', fam:'深く根を張る', tier:3, name:'深く根を張るⅢ', req:300000000, reward:{ growth:1500, retPow:0.001 },
      desc:'岩の隙間を避けながら、根をさらに深く張り巡らせる。' },
    { id:'selfr4', kind:'repeat', reqType:'work', dir:'self', fam:'深く根を張る', tier:4, name:'深く根を張るⅣ', req:2500000000, reward:{ growth:6000, retPow:0.003 },
      desc:'届く限りの深さまで根を張り、揺るがない土台を作る。' },
    { id:'selfw1', kind:'repeat', reqType:'work', dir:'self', fam:'風を掴んで速く巡る', tier:1, name:'風を掴んで速く巡るⅠ', req:750000, reward:{ growth:60, questPow:0.0001 },
      desc:'そよ風の流れを掴んで、巡りの足取りを軽くする。' },
    { id:'selfw2', kind:'repeat', reqType:'work', dir:'self', fam:'風を掴んで速く巡る', tier:2, name:'風を掴んで速く巡るⅡ', req:25000000, reward:{ growth:300, questPow:0.0003 },
      desc:'風の通り道に沿って蔦を這わせ、巡りを速める。' },
    { id:'selfw3', kind:'repeat', reqType:'work', dir:'self', fam:'風を掴んで速く巡る', tier:3, name:'風を掴んで速く巡るⅢ', req:300000000, reward:{ growth:1500, questPow:0.001 },
      desc:'強い風の日も流れを読み、巡りの速さを保ち続ける。' },
    { id:'selfw4', kind:'repeat', reqType:'work', dir:'self', fam:'風を掴んで速く巡る', tier:4, name:'風を掴んで速く巡るⅣ', req:2500000000, reward:{ growth:6000, questPow:0.003 },
      desc:'風そのものと一緒に庭を一周するような巡り方を掴む。' },
    { id:'evt1', kind:'repeat', reqType:'work', dir:'evt', fam:'気配を集める', tier:1, name:'気配を集めるⅠ', req:750000, reward:{ growth:100, eventPower:1, evtBoost:{ sign:0.01 } },
      desc:'森のあちこちの小さな気配を、蔦の先で集めてくる。' },
    { id:'evt2', kind:'repeat', reqType:'work', dir:'evt', fam:'気配を集める', tier:2, name:'気配を集めるⅡ', req:25000000, reward:{ growth:500, eventPower:2, evtBoost:{ sign:0.02 } },
      desc:'集めた気配を束ねて、出来事の起こりやすい場所を作る。' },
    { id:'evt3', kind:'repeat', reqType:'work', dir:'evt', fam:'気配を集める', tier:3, name:'気配を集めるⅢ', req:300000000, reward:{ growth:2500, eventPower:6, evtBoost:{ sign:0.06 } },
      desc:'気配の集まる場所と場所を蔦で結び、大きな流れにする。' },
    { id:'evt4', kind:'repeat', reqType:'work', dir:'evt', fam:'気配を集める', tier:4, name:'気配を集めるⅣ', req:2500000000, reward:{ growth:10000, eventPower:20, evtBoost:{ sign:0.20 } },
      desc:'森じゅうの気配を一つの巡りに集約する。' },
    { id:'evtf1', kind:'repeat', reqType:'work', dir:'evt', fam:'花の香りを運ぶ', tier:1, name:'花の香りを運ぶⅠ', req:750000, reward:{ growth:60, eventPower:1, evtBoost:{ bloom:0.01 } },
      desc:'咲いた花の香りを、蔦伝いに隣の花壇まで運ぶ。' },
    { id:'evtf2', kind:'repeat', reqType:'work', dir:'evt', fam:'花の香りを運ぶ', tier:2, name:'花の香りを運ぶⅡ', req:25000000, reward:{ growth:300, eventPower:1, evtBoost:{ bloom:0.01 } },
      desc:'香りの運び方を工夫して、遠くの花まで届ける。' },
    { id:'evtf3', kind:'repeat', reqType:'work', dir:'evt', fam:'花の香りを運ぶ', tier:3, name:'花の香りを運ぶⅢ', req:300000000, reward:{ growth:1500, eventPower:3, evtBoost:{ bloom:0.03 } },
      desc:'季節の花の香りを混ぜ合わせ、庭の空気を変えていく。' },
    { id:'evtf4', kind:'repeat', reqType:'work', dir:'evt', fam:'花の香りを運ぶ', tier:4, name:'花の香りを運ぶⅣ', req:2500000000, reward:{ growth:6000, eventPower:8, evtBoost:{ bloom:0.08 } },
      desc:'庭じゅうに香りの巡りを作り、出来事を呼び込みやすくする。' },
    { id:'evts1', kind:'repeat', reqType:'work', dir:'evt', fam:'鳥の歌を集める', tier:1, name:'鳥の歌を集めるⅠ', req:750000, reward:{ growth:60, eventPower:1, evtBoost:{ song:0.01 } },
      desc:'朝のさえずりを聞き取り、歌のありかを覚えていく。' },
    { id:'evts2', kind:'repeat', reqType:'work', dir:'evt', fam:'鳥の歌を集める', tier:2, name:'鳥の歌を集めるⅡ', req:25000000, reward:{ growth:300, eventPower:1, evtBoost:{ song:0.01 } },
      desc:'鳥たちの歌い交わしに蔦を添わせ、歌の集まる枝を作る。' },
    { id:'evts3', kind:'repeat', reqType:'work', dir:'evt', fam:'鳥の歌を集める', tier:3, name:'鳥の歌を集めるⅢ', req:300000000, reward:{ growth:1500, eventPower:3, evtBoost:{ song:0.03 } },
      desc:'遠くの森の歌まで聞き分け、集める歌の種類を増やす。' },
    { id:'evts4', kind:'repeat', reqType:'work', dir:'evt', fam:'鳥の歌を集める', tier:4, name:'鳥の歌を集めるⅣ', req:2500000000, reward:{ growth:6000, eventPower:8, evtBoost:{ song:0.08 } },
      desc:'森の歌を一つの合唱のように集めきる。' },
    { id:'evtd1', kind:'repeat', reqType:'work', dir:'evt', fam:'露の雫を溜める', tier:1, name:'露の雫を溜めるⅠ', req:750000, reward:{ growth:60, eventPower:1, evtBoost:{ dew:0.01 } },
      desc:'葉の上の朝露を、蔦の窪みに少しずつ溜める。' },
    { id:'evtd2', kind:'repeat', reqType:'work', dir:'evt', fam:'露の雫を溜める', tier:2, name:'露の雫を溜めるⅡ', req:25000000, reward:{ growth:300, eventPower:1, evtBoost:{ dew:0.01 } },
      desc:'露の溜まる窪みを増やし、朝の恵みを逃さない。' },
    { id:'evtd3', kind:'repeat', reqType:'work', dir:'evt', fam:'露の雫を溜める', tier:3, name:'露の雫を溜めるⅢ', req:300000000, reward:{ growth:1500, eventPower:3, evtBoost:{ dew:0.03 } },
      desc:'溜めた露を巡りの途中で分け合い、乾いた場所を潤す。' },
    { id:'evtd4', kind:'repeat', reqType:'work', dir:'evt', fam:'露の雫を溜める', tier:4, name:'露の雫を溜めるⅣ', req:2500000000, reward:{ growth:6000, eventPower:8, evtBoost:{ dew:0.08 } },
      desc:'露の雫で小さな池ほどの潤いを溜めきる。' },
    /* alpha.160 adjustment （あけ confirmed, 2026-12-07): the
       soil event's own family — 大地の息吹 was the one reworked
       vine event left without a corresponding quest family.
       Same ladder as evtf / evts / evtd; its banked boost (soil)
       lands on 大地の息吹's duration through the same
       saturating shape as song / dew (cap +20%). */
    { id:'evso1', kind:'repeat', reqType:'work', dir:'evt', fam:'大地の息吹を集める', tier:1, name:'大地の息吹を集めるⅠ', req:750000, reward:{ growth:60, eventPower:1, evtBoost:{ soil:0.01 } },
      desc:'土の匂いのする風を、蔦の先でそっと集めてくる。' },
    { id:'evso2', kind:'repeat', reqType:'work', dir:'evt', fam:'大地の息吹を集める', tier:2, name:'大地の息吹を集めるⅡ', req:25000000, reward:{ growth:300, eventPower:1, evtBoost:{ soil:0.01 } },
      desc:'集めた息吹を根の巡りに流し、大地の巡りを助ける。' },
    { id:'evso3', kind:'repeat', reqType:'work', dir:'evt', fam:'大地の息吹を集める', tier:3, name:'大地の息吹を集めるⅢ', req:300000000, reward:{ growth:1500, eventPower:3, evtBoost:{ soil:0.03 } },
      desc:'深い土の層の呼吸まで感じ取り、息吹の通り道を広げる。' },
    { id:'evso4', kind:'repeat', reqType:'work', dir:'evt', fam:'大地の息吹を集める', tier:4, name:'大地の息吹を集めるⅣ', req:2500000000, reward:{ growth:6000, eventPower:8, evtBoost:{ soil:0.08 } },
      desc:'森の大地そのものの息吹を、一つの巡りに集約する。' },
    /* alpha.160 (§7): the dew-side events' own strengthening
       families — the vine quests that make the ORIGINAL
       events stronger, beside the four families above that
       feed the vine-added ones. Their banked boosts land
       through the saturating shape in 18-events.js
       (evtBoostSat), each with its own cap, so no count of
       completions can multiply an event without limit:
       fever -> a rider on the player's taps while fever
       lives (the multiplier itself is never fattened),
       rush -> the spirit rush's duration, bonus -> the dew
       bonuses' payout. Requirements / growth / eventPower
       mirror the evtf family (PROVISIONAL, tight side).
       alpha.160 adjustment （あけ confirmed, 2026-12-07): the
       fever and rush families were NOT part of the confirmed
       ask — they stay implemented but UNRELEASED, gated behind
       the single flag 'evtFams2' (gateFlag on every tier): while
       no oqFlag of that name is set, the families never render,
       never occupy a parallel slot and never advance or
       complete (see vine2QuestGated). The bonus family, which
       answers the confirmed ask, is live from the start.
       Setting vine2.oqFlags.evtFams2 releases both families
       exactly as implemented. */
    { id:'evfe1', kind:'repeat', reqType:'work', dir:'evt', fam:'花の熱を集める', tier:1, name:'花の熱を集めるⅠ', req:750000, reward:{ growth:60, eventPower:1, evtBoost:{ fever:0.02 } }, gateFlag:'evtFams2',
      desc:'開いた花の熱を、蔦の先でそっと集めてくる。' },
    { id:'evfe2', kind:'repeat', reqType:'work', dir:'evt', fam:'花の熱を集める', tier:2, name:'花の熱を集めるⅡ', req:25000000, reward:{ growth:300, eventPower:1, evtBoost:{ fever:0.02 } }, gateFlag:'evtFams2',
      desc:'集めた熱を逃がさないよう、花壇の巡りに編み込んでいく。' },
    { id:'evfe3', kind:'repeat', reqType:'work', dir:'evt', fam:'花の熱を集める', tier:3, name:'花の熱を集めるⅢ', req:300000000, reward:{ growth:1500, eventPower:3, evtBoost:{ fever:0.05 } }, gateFlag:'evtFams2',
      desc:'季節の熱を重ね合わせ、フィーバーの間の実りを濃くする。' },
    { id:'evfe4', kind:'repeat', reqType:'work', dir:'evt', fam:'花の熱を集める', tier:4, name:'花の熱を集めるⅣ', req:2500000000, reward:{ growth:6000, eventPower:8, evtBoost:{ fever:0.12 } }, gateFlag:'evtFams2',
      desc:'森の花すべての熱を、一つの巡りに集約する。' },
    { id:'evru1', kind:'repeat', reqType:'work', dir:'evt', fam:'精霊の輪を広げる', tier:1, name:'精霊の輪を広げるⅠ', req:750000, reward:{ growth:60, eventPower:1, evtBoost:{ rush:0.02 } }, gateFlag:'evtFams2',
      desc:'精霊たちの輪に蔦を添わせ、輪の広がりを助ける。' },
    { id:'evru2', kind:'repeat', reqType:'work', dir:'evt', fam:'精霊の輪を広げる', tier:2, name:'精霊の輪を広げるⅡ', req:25000000, reward:{ growth:300, eventPower:1, evtBoost:{ rush:0.02 } }, gateFlag:'evtFams2',
      desc:'輪の外の精霊にも声をかけ、活性の時間を延ばしていく。' },
    { id:'evru3', kind:'repeat', reqType:'work', dir:'evt', fam:'精霊の輪を広げる', tier:3, name:'精霊の輪を広げるⅢ', req:300000000, reward:{ growth:1500, eventPower:3, evtBoost:{ rush:0.05 } }, gateFlag:'evtFams2',
      desc:'庭じゅうの精霊を一つの輪に迎え入れ、騒ぎを長く保つ。' },
    { id:'evru4', kind:'repeat', reqType:'work', dir:'evt', fam:'精霊の輪を広げる', tier:4, name:'精霊の輪を広げるⅣ', req:2500000000, reward:{ growth:6000, eventPower:8, evtBoost:{ rush:0.12 } }, gateFlag:'evtFams2',
      desc:'森じゅうの精霊が輪になって、長い活性を支える。' },
    { id:'evbo1', kind:'repeat', reqType:'work', dir:'evt', fam:'恵みの器を満たす', tier:1, name:'恵みの器を満たすⅠ', req:750000, reward:{ growth:60, eventPower:1, evtBoost:{ bonus:0.02 } },
      desc:'恵みを受け止める器を、蔦で編んで大きくしていく。' },
    { id:'evbo2', kind:'repeat', reqType:'work', dir:'evt', fam:'恵みの器を満たす', tier:2, name:'恵みの器を満たすⅡ', req:25000000, reward:{ growth:300, eventPower:1, evtBoost:{ bonus:0.02 } },
      desc:'器の縁を高くし、降ってくる恵みをこぼさないようにする。' },
    { id:'evbo3', kind:'repeat', reqType:'work', dir:'evt', fam:'恵みの器を満たす', tier:3, name:'恵みの器を満たすⅢ', req:300000000, reward:{ growth:1500, eventPower:3, evtBoost:{ bonus:0.05 } },
      desc:'器の底に巡りを掘り、恵みが深く溜まるようにする。' },
    { id:'evbo4', kind:'repeat', reqType:'work', dir:'evt', fam:'恵みの器を満たす', tier:4, name:'恵みの器を満たすⅣ', req:2500000000, reward:{ growth:6000, eventPower:8, evtBoost:{ bonus:0.12 } },
      desc:'森の恵みすべてを受け止めきる、大器を満たす。' },
    /* ---- one-time quests (oq1-oq3 from STAGE 1, oq4-oq13 STAGE 2) ---- */
    { id:'oq1', kind:'once', reqType:'work', name:'根の気配', req:45000000, reward:{ growth:4000, flag:'records' },
      desc:'土の下から、かすかな気配がする。' },
    { id:'oq2', kind:'once', reqType:'work', name:'深い呼吸', req:75000000, reward:{ growth:5000, flag:'oq2' },
      desc:'森全体で深く息を吸うような仕事。' },
    { id:'oq3', kind:'once', reqType:'work', name:'初めての結び目', req:120000000, reward:{ growth:6000, flag:'oq3' },
      desc:'蔦と蔦を結ぶ、初めての結び目。' },
    { id:'oq4', kind:'once', reqType:'work', name:'庭の息づかい', req:180000000, reward:{ growth:10000, envLog:3 },
      desc:'庭全体の息づかいに耳を澄まし、巡りの調子を整える。' },
    { id:'oq5', kind:'once', reqType:'work', name:'風の通り道', req:270000000, reward:{ growth:7500, questPow:0.3 },
      desc:'庭を抜ける風の通り道を見つけ、巡りの流れに組み込む。' },
    { id:'oq6', kind:'once', reqType:'work', name:'新しい芽吹き', req:375000000, reward:{ growth:0, skillChoice:1 },
      desc:'巡りの果てで、新しい芽が吹いた。' },
    { id:'oq7', kind:'once', reqType:'work', name:'幹の年輪', req:525000000, reward:{ growth:10000, selfPow:0.15 },
      desc:'大樹の年輪をなぞるように蔦を巡らせ、歳月の力を分けてもらう。' },
    { id:'oq8', kind:'once', reqType:'work', name:'兆しの泉', req:750000000, reward:{ growth:10000, eventPower:25 },
      desc:'兆しの集まる泉を見つけ、巡りに組み込む。' },
    { id:'oq9', kind:'once', reqType:'work', name:'森の抱擁', req:1050000000, reward:{ growth:12500, flag:'oq9' },
      desc:'森全体を抱くように大きく巡る。' },
    { id:'oq10', kind:'once', reqType:'work', name:'太い幹の夢', req:1500000000, reward:{ growth:20000, selfPow:0.1 },
      desc:'いつか大樹になる夢を見ながら、幹へ力を送り続ける。' },
    { id:'oq11', kind:'once', reqType:'work', name:'実りの輪', req:2000000000, reward:{ growth:15000, envLog:6 },
      desc:'実りの季節に、庭じゅうを一つの輪で結ぶ。' },
    { id:'oq12', kind:'once', reqType:'work', name:'編み目の極み', req:2700000000, reward:{ growth:20000, questPow:0.5 },
      desc:'編み目の一つひとつに無駄のない、究極の巡り方を仕上げる。' },
    { id:'oq13', kind:'once', reqType:'work', name:'大樹の心', req:3750000000, reward:{ growth:37500, flag:'oq13' },
      desc:'大樹の心に触れるまで巡り続ける、長い長い仕事。' },
    /* ---- STAGE 3, reworked in beta.51: excavation unlocks ----
       Excavation itself now opens from the spine (mq8's
       completion, derived in digUnlocked; the old oq14 that
       carried the 'roots' flag is retired — its name and role
       live on in the roots1 repeatable above, and the flag is
       still read forever for old saves). oq15 / oq16 remain
       one-time quests but now pay DEPTH directly on the single
       depth counter — the same yardstick as roots1, in bigger
       grants (+2 / +3, PROVISIONAL): oq15 gates on excavation
       being open (gateDig), oq16 on oq15. oq17 / oq18 keep
       their quests but their equipment slots moved to the
       spine (mq8 / mq11 rewards); in exchange they pay a larger
       growth grant plus an environment accumulation. A save that
       already earned the oq17 / oq18 slots keeps them — the
       slots sit in dig.slotsBonus, which is never taken away. */
    { id:'oq15', kind:'once', reqType:'work', name:'深みへ', req:1350000000, reward:{ growth:20000, depth:2 }, gateDig:true,
      desc:'根をさらに深い層へ届かせる。' },
    { id:'oq16', kind:'once', reqType:'work', name:'さらに深く', req:3000000000, reward:{ growth:30000, depth:3 }, gateQuest:'oq15',
      desc:'根の届く一番深いところまで。' },
    { id:'oq17', kind:'once', reqType:'work', name:'身に着ける', req:900000000, reward:{ growth:15000, envLog:2 },
      desc:'掘り出した琥珀や化石を身に着ける工夫をする。' },
    { id:'oq18', kind:'once', reqType:'work', name:'籠を編む', req:2250000000, reward:{ growth:25000, envLog:3 },
      desc:'蔦で小さな籠を編み、身に着ける装備をもう一つ運べるようにする。' }
  ];
  var VINE_QUEST_BY_ID = {};
  VINE_QUESTS.forEach(function(q){ VINE_QUEST_BY_ID[q.id] = q; });
  function vine2(){ if(!state.vine2) state.vine2 = defaultVine2(); return state.vine2; }
  /* beta.15 family frames: the thirteen repeatable families
     (VINE2_FAM_DEFS, defined beside the sanitizer) each render
     and run as ONE frame. The frame state — vine2.frames[fam]
     = { on, tier, w } — is authoritative: the frame is checked
     or not, exactly one load (tier) is selected, and the
     frame's weight apportions strands to the SELECTED tier's
     quest alone; the other tiers of the family never advance
     while unselected, and their prog / count stay frozen until
     their load is chosen again. Switching the load is free,
     instant and resets nothing. The per-tier quest states keep
     prog / count (and a legacy w that only the save migration
     reads); the selected tier's state mirrors the frame —
     st 'prog' and on exactly while the frame is checked — so
     completion handling stays the ordinary per-quest path. */
  var VINE2_FAMILIES = [];
  var VINE2_FAM_BY_QUEST = {};
  VINE2_FAM_DEFS.forEach(function(fd){
    var fam = { fam: fd.fam, dir: null, tiers: {}, ids: fd.ids.slice() };
    fd.ids.forEach(function(qid, i){
      var q = VINE_QUEST_BY_ID[qid];
      if(q){ fam.tiers[i + 1] = q; if(!fam.dir) fam.dir = q.dir; VINE2_FAM_BY_QUEST[qid] = fam; }
    });
    VINE2_FAMILIES.push(fam);
  });
  var VINE2_FAM_BY_NAME = {};
  VINE2_FAMILIES.forEach(function(f){ VINE2_FAM_BY_NAME[f.fam] = f; });
  function vine2FrameDefFor(q){ return (q && q.kind === 'repeat') ? (VINE2_FAM_BY_QUEST[q.id] || null) : null; }
  function vine2FrameState(fam){
    var v2 = vine2();
    if(!v2.frames || typeof v2.frames !== 'object') v2.frames = {};
    var fr = v2.frames[fam];
    if(!fr || typeof fr !== 'object'){
      fr = { on:false, tier:1, w:1 };
      v2.frames[fam] = fr;
    }
    if(typeof fr.on !== 'boolean') fr.on = !!fr.on;
    var t = Math.floor(Number(fr.tier) || 0);
    fr.tier = (t >= 1 && t <= 4) ? t : 1;
    var w = Math.round(Number(fr.w) || 0);
    fr.w = (isFinite(w) && w >= 1) ? w : 1;
    return fr;
  }
  function vine2FrameQuest(famDef){
    var fr = vine2FrameState(famDef.fam);
    return famDef.tiers[fr.tier] || famDef.tiers[1] || null;
  }
  /* Unified activity test: for a framed repeatable, the quest
     advances only while its frame is checked AND its tier is
     the selected load (its state then reads st 'prog'); every
     other quest keeps the plain checkbox test. */
  function vine2QuestActive(q){
    if(vine2QuestGated(q)) return false;
    var s = vine2().quests && vine2().quests[q.id];
    var fd = vine2FrameDefFor(q);
    if(fd){
      var fr = vine2FrameState(fd.fam);
      return !!(fr.on && fr.tier === q.tier && s && s.st === 'prog');
    }
    return vine2Participating(s);
  }
  function vine2QuestWeight(q){
    var fd = vine2FrameDefFor(q);
    if(fd) return vine2FrameState(fd.fam).w;
    var s = vine2().quests && vine2().quests[q.id];
    return Math.max(1, Math.round((s && s.w) || 1));
  }
  /* Mirror a frame onto its tier states: the selected tier is
     in progress and flagged on exactly while the frame is
     checked; every other tier is flagged off (its st, prog and
     count are left exactly as they are). */
  function vine2FrameSync(famDef){
    var fr = vine2FrameState(famDef.fam);
    famDef.ids.forEach(function(qid, i){
      var v2 = vine2();
      if(!v2.quests) v2.quests = {};
      var s = v2.quests[qid];
      if(i + 1 === fr.tier){
        if(fr.on){
          if(!s){ s = { st:'avail', prog:0, w:1, on:false, count:0, cd:0, autoTried:false }; v2.quests[qid] = s; }
          s.st = 'prog';
          s.on = true;
        }else if(s){
          s.on = false;
        }
      }else if(s){
        s.on = false;
      }
    });
  }
  function vine2FrameCanCheck(famDef){
    if(vine2FamGated(famDef)) return false;
    var fr = vine2FrameState(famDef.fam);
    if(fr.on) return true;
    if(!vine2SideUnlocked()) return false;
    return vine2ProgCount() < vine2ParallelMax();
  }
  function vine2FrameSetChecked(fam, on){
    var famDef = VINE2_FAM_BY_NAME[fam];
    if(!famDef) return false;
    var fr = vine2FrameState(famDef.fam);
    if(on){
      if(fr.on) return true;
      if(!vine2FrameCanCheck(famDef)) return false;
      fr.on = true;
    }else{
      fr.on = false;
    }
    vine2FrameSync(famDef);
    return fr.on === !!on;
  }
  /* Load switching: free, instant, anytime; a locked load
     cannot be newly selected (a load that BECAME selected via
     save migration while locked simply stays selected and the
     frame waits, per the beta.11 rule). Nothing resets: the
     newly selected tier resumes from its kept prog. */
  function vine2FrameSetTier(fam, tier){
    var famDef = VINE2_FAM_BY_NAME[fam];
    if(!famDef) return false;
    var t = Math.floor(Number(tier) || 0);
    if(t < 1 || t > 4) return false;
    var fr = vine2FrameState(famDef.fam);
    if(t === fr.tier) return true;
    var q = famDef.tiers[t];
    if(!q || vine2TierLocked(q)) return false;
    fr.tier = t;
    vine2FrameSync(famDef);
    return true;
  }
  function vine2FrameAlloc(fam, delta){
    var famDef = VINE2_FAM_BY_NAME[fam];
    if(!famDef) return;
    var fr = vine2FrameState(famDef.fam);
    if(!fr.on) return;
    /* a locked selected load takes no weight changes either */
    var q = vine2FrameQuest(famDef);
    if(q && vine2TierLocked(q)) return;
    var next = fr.w + Math.round(Number(delta) || 0);
    if(next < 1) next = 1;
    fr.w = next;
  }
  /* beta.14 layered environment accumulation: vine2.layerLog
     holds one permanent log-add per layer, banked by the
     environment-family repeatable quests (see vine2CompleteQuest).
     Each layer's own aggregate reads its slice through this one
     accessor — beeBoostLog / birdBoostLog / soilBoostLog add
     theirs inside their layer aggregate, plantBoostLog (the
     planted-stock aggregate the seed stock feeds) adds the seed
     slice, and the flower slice multiplies the flower reward at
     the same site as the 花 harvest passive — so a family's
     bonus lifts only its own layer's contribution. Missing or
     broken state reads as 0 and never throws. */
  function vine2LayerLog(key){
    var v2 = state.vine2;
    if(!v2 || !v2.layerLog || typeof v2.layerLog !== 'object') return 0;
    var v = Number(v2.layerLog[key]);
    return (isFinite(v) && v > 0) ? v : 0;
  }
  /* beta.16 thin-and-wide channels: vine2.chan[layer][id] holds
     each non-production channel's permanent accumulation, banked
     by vine2ApplyEnvReward and read at the layer's existing
     aggregation points through these two accessors (the raw
     additive value, and the (1 + acc) factor the 'mult' / 'add'
     sites use). Missing or broken state reads as 0 / x1 and
     never throws — the same contract as vine2LayerLog. */
  function vine2Chan(layer, id){
    var v2 = state.vine2;
    if(!v2 || !v2.chan || typeof v2.chan !== 'object') return 0;
    var lc = v2.chan[layer];
    if(!lc || typeof lc !== 'object') return 0;
    var v = Number(lc[id]);
    return (isFinite(v) && v > 0) ? v : 0;
  }
  function vine2ChanMult(layer, id){ return 1 + vine2Chan(layer, id); }
  /* beta.19: evtBoost holds the named-event boosts banked by the
     event-direction repeatable families （気配を集める -> sign,
     花の香りを運ぶ -> bloom, 鳥の歌を集める -> song, 露の雫を溜める
     -> dew, 大地の息吹を集める -> soil). Read through this
     accessor everywhere: a missing or broken vine2 / evtBoost
     reads as 0 and never throws — the event code calls it on
     saves where the vine phase may not even be unlocked yet. */
  function vine2EvtBoost(key){
    var v2 = state.vine2;
    if(!v2 || !v2.evtBoost || typeof v2.evtBoost !== 'object') return 0;
    var v = Number(v2.evtBoost[key]);
    return (isFinite(v) && v > 0) ? v : 0;
  }
  /* The channel accumulations as one fingerprint segment:
     channels feed production at their aggregation points, so a
     completion that banks channels must invalidate the
     production cache like a layerLog change does. (The soil
     steps channel fed production until alpha.132 retired it;
     it stays in the segment — its stored value no longer
     changes, so it costs nothing.) */
  function vine2ChanSig(){
    var parts = [];
    for(var lk in VINE2_CHAN_DEFS){
      VINE2_CHAN_DEFS[lk].forEach(function(cd){ parts.push(vine2Chan(lk, cd.id)); });
    }
    return parts.join(',');
  }
  /* One environment-family completion, spread thin and wide:
     the quest's ladder total (reward.envLog, unchanged from
     beta.14) is divided into equal log-space shares across the
     layer's channels — production plus every channel in
     VINE2_CHAN_DEFS for that layer. The production share banks
     into layerLog as before; each other channel banks its share
     converted into that channel's own unit (see the defs table
     comment). The per-completion total stays the ladder value,
     so the family's overall worth is unchanged from beta.14 —
     only its spread across the layer is new. */
  /* alpha.137: the steps-kind channels' conversion unit —
     a log-space share becomes a step count at this many log
     per step. It was borrowed from the soil's old per-layer
     rate when the channels were modelled on soil steps;
     the soil itself has no per-layer rate any more
     (alpha.137), so the unit lives here now, as vine2's own
     channel unit. The VALUE is unchanged (1.1): every
     steps-kind channel of every layer keeps its exact
     conversion. */
  var VINE2_STEPS_LOG_UNIT = 1.1;
  /* alpha.145: the share -> channel conversion is BOUNDED.
     beta.16 banked each share as 10^share - 1, turning a
     log-space share into a linear multiplier at face value:
     the 2026-12-06 production investigation measured share
     3.26 becoming +1,820 per completion and the seed channels
     standing at x2,391,350 — the runaway's largest single
     amplification stage. The conversion now passes the raw
     10^share - 1 through the house rational soft cap (the
     vine2RewardMult family): at small shares it is nearly
     the old value (share 0.15 -> 0.381 against the old
     0.413), and one completion can never bank more than
     VINE2_CHAN_CONV_CAP into a channel, however large the
     share grows. The layerLog (log-space) side of the spread
     and the env quests' reward definitions are unchanged.
     CAP is a PROVISIONAL tuning constant, set on the tight
     side. */
  var VINE2_CHAN_CONV_CAP = 5; /* PROVISIONAL (alpha.145) */
  function vine2ChanConv(share){
    var raw = pow10Sat(share) - 1;
    if(!(raw > 0)) return 0;
    return raw / (1 + raw / VINE2_CHAN_CONV_CAP);
  }
  function vine2ApplyEnvReward(layer, total){
    var v2 = vine2();
    var defs = VINE2_CHAN_DEFS[layer] || [];
    var n = 1 + defs.length;
    var share = total / n;
    if(!v2.layerLog || typeof v2.layerLog !== 'object') v2.layerLog = { flower:0, bee:0, bird:0, seed:0, soil:0 };
    v2.layerLog[layer] = (Number(v2.layerLog[layer]) || 0) + share;
    if(!v2.chan || typeof v2.chan !== 'object') v2.chan = defaultVine2().chan;
    if(!v2.chan[layer] || typeof v2.chan[layer] !== 'object') v2.chan[layer] = {};
    defs.forEach(function(cd){
      /* alpha.132: the soil steps channel is retired as an
         effect — its share of the spread is redirected into the
         soil TIME channel (acceleration), converted as a 'mult'
         share. The spread itself (n ways, this share included)
         is unchanged, and the stored steps value is left
         untouched in the save for the humus flight's credit
         conversion. */
      if(layer === 'soil' && cd.id === 'steps'){
        v2.chan.soil.time = (Number(v2.chan.soil.time) || 0) + vine2ChanConv(share);
        return;
      }
      var inc = (cd.kind === 'steps') ? share / VINE2_STEPS_LOG_UNIT : vine2ChanConv(share);
      v2.chan[layer][cd.id] = (Number(v2.chan[layer][cd.id]) || 0) + inc;
    });
  }
  /* alpha.121: the same spread, banked n times at once for the
     offline settlement's aggregated repeatable completions.
     The per-completion share is identical every round (the
     caller freezes the reward multiplier for the segment), so
     multiplying the per-completion increments by n is exact —
     including the (alpha.145: bounded) channel conversion,
     which is applied per completion here, NOT once to the
     summed total. */
  function vine2ApplyEnvRewardN(layer, total, n){
    if(!(n > 0)) return;
    var v2 = vine2();
    var defs = VINE2_CHAN_DEFS[layer] || [];
    var cnt = 1 + defs.length;
    var share = total / cnt;
    if(!v2.layerLog || typeof v2.layerLog !== 'object') v2.layerLog = { flower:0, bee:0, bird:0, seed:0, soil:0 };
    v2.layerLog[layer] = (Number(v2.layerLog[layer]) || 0) + share * n;
    if(!v2.chan || typeof v2.chan !== 'object') v2.chan = defaultVine2().chan;
    if(!v2.chan[layer] || typeof v2.chan[layer] !== 'object') v2.chan[layer] = {};
    defs.forEach(function(cd){
      /* alpha.132: same steps -> time redirect as
         vine2ApplyEnvReward, per-completion conversion first,
         then multiplied by n (the alpha.121 rule above) */
      if(layer === 'soil' && cd.id === 'steps'){
        v2.chan.soil.time = (Number(v2.chan.soil.time) || 0) + vine2ChanConv(share) * n;
        return;
      }
      var inc = (cd.kind === 'steps') ? share / VINE2_STEPS_LOG_UNIT : vine2ChanConv(share);
      v2.chan[layer][cd.id] = (Number(v2.chan[layer][cd.id]) || 0) + inc * n;
    });
  }
  /* beta.14 quest-section collapse: vine2.collapsed maps a
     section key to true while collapsed; a missing key means
     expanded (the default). Purely visual — the tick, the
     weights and quest progress never read this map, so a quest
     checked inside a collapsed section keeps advancing. */
  function vine2Collapsed(key){ var c = vine2().collapsed; return !!(c && typeof c === 'object' && c[key]); }
  function vine2ToggleCollapsed(key){
    var v2 = vine2();
    if(!v2.collapsed || typeof v2.collapsed !== 'object') v2.collapsed = {};
    if(v2.collapsed[key]) delete v2.collapsed[key]; else v2.collapsed[key] = true;
    return !!v2.collapsed[key];
  }
  function v2SectionHead(key, label, style){
    var open = !vine2Collapsed(key);
    return '<button type="button" data-v2act="collapse" data-v2key="' + key + '" aria-expanded="' + (open ? 'true' : 'false') + '" style="display:block;width:100%;text-align:left;font-family:inherit;background:none;border:none;padding:0;cursor:pointer;' + style + '">' + (open ? '▾ ' : '▸ ') + label + '</button>';
  }
  /* The tap-grown vine length lives in state.segments (節 count,
     1 節 = 0.03 m, shown as segments × 0.03 m). segments resets at
     ascension, so vine2 banks the length into tapBank as it grows:
     the banked total never decreases, and the strand count derived
     from it never drops across ascensions. */
  function vine2TapSync(){
    var v2 = vine2();
    var seg = state.segments || 0;
    var last = (typeof v2.lastSeg === 'number' && isFinite(v2.lastSeg)) ? v2.lastSeg : seg;
    if(seg > last) v2.tapBank = (v2.tapBank || 0) + (seg - last) * 0.03;
    v2.lastSeg = seg;
  }
  /* alpha.82 (numeric-core Phase 2, vine2 flight): growth is a BN
     now, so the total length is composed in BN space first
     (tapBank stays a plain double — it is outside this flight's
     scope — and joins through bnFromNumber).
     alpha.91 (Ake's ruling, 2026-12-02): the 1e15 saturation the
     alpha.82 readbacks carried is REMOVED. It was an implementer's
     materialisation boundary, never an approved balance decision,
     and it silently capped the strand count (and, through it, the
     excavation survey rate at 1e11 pt/s) while the BN total itself
     was unbounded. vine2Total() and vine2Strands() now return the
     BN itself — the total, and the strand count as its integer
     part (the identity 本数 = floor(総延長) is unchanged) — and
     every consumer was re-anchored to receive a BN: the survey
     accrual composes its increment in log space past 1e15
     strands, quest work allocation distributes BN strands into a
     BN progress stock, and the displays render through fmt /
     v2NumBN, which stay finite at any magnitude. Consumers that
     still need a plain double below the old boundary (display
     strings in the historical range) read one back locally with
     bnNumCapped / bnFloorNumCapped at exactly the values the old
     readbacks produced, so a total at or below 1e15 behaves —
     and renders — exactly as it did before. */
  function vine2TotalBN(){ var v2 = vine2(); return bnAdd(bnFromNumber(v2.tapBank || 0), v2.growth || BN_ZERO); }
  function vine2Total(){ return vine2TotalBN(); }
  function vine2Strands(){ return bnFloor(vine2TotalBN()); }
  function vine2GrowthRate(offline){
    if(!vineUnlocked()) return 0;
    var v2 = vine2();
    var m = 1;
    if(state.tree && state.tree.vn_deep) m *= 2;
    if(v2.skills){
      if(v2.skills.sk_swift) m *= 2;
      if(v2.skills.sk_eternal) m *= 3;
      if(offline && v2.skills.sk_offline) m *= 2;
    }
    m *= 1 + (v2.selfPow || 0);
    /* alpha.147: the 蔦 basic seed's growth share joins the
       rate as its own factor (seedChanMult's split — see
       20-fruit-seeds), beside the selfPow frame above */
    m *= seedChanMult('tsuta', 'growth');
    m *= vine2EvtBuffMult('growth');
    /* dig equipment (STAGE 3): equipped growth properties fold
       in multiplicatively, the same style as the event buff */
    m *= digGrowthMult();
    /* alpha.148: the tsuta.growth kind multiplies the rate as
       its own decaying-form factor, and spirit.vine's
       DERIVATION adds its share of tsuru.pow's accumulation
       as a log into the same rate — the source pool is never
       reduced （按分なし） */
    m *= spKindTsutaGrowthMult();
    var dvLog = spKindDeriveLog('spirit.vine');
    if(dvLog > 0) m *= pow10Sat(dvLog);
    return VINE2_BASE_RATE * m;
  }
  /* STAGE 2 random-event timed buff: vine2.evtBuff holds a single
     { kind, mult, until } (a new buff replaces the old). Each rate
     function folds its own kind in only while the deadline lives. */
  function vine2EvtBuffMult(kind){
    var b = vine2().evtBuff;
    if(b && b.kind === kind && b.until > Date.now() && b.mult > 1) return b.mult;
    return 1;
  }
  function vine2QuestMult(){
    var v2 = vine2();
    var m = 1;
    if(state.tree && state.tree.vn_bind) m *= 2;
    if(v2.skills){
      if(v2.skills.sk_hands) m *= 1.5;
      if(v2.skills.sk_weave) m *= 2;
    }
    if(v2.oqFlags && v2.oqFlags.oq3) m *= 1.5;
    /* alpha.148: the tsuta.quest kind adds into this same
       (1 + questPow) dial — the incrementing side shares it */
    m *= 1 + (v2.questPow || 0) + spKindQuestAdd();
    /* alpha.147: the 蔦 basic seed's quest share, same shape
       as the growth share in vine2GrowthRate */
    m *= seedChanMult('tsuta', 'quest');
    m *= vine2EvtBuffMult('quest');
    /* dig equipment (STAGE 3): equipped quest properties fold
       in multiplicatively */
    m *= digQuestMult();
    return m;
  }
  function vine2ParallelMax(){ return 1 + (vine2().parallelBonus || 0); }
  function vine2QuestState(id){
    var v2 = vine2();
    if(!v2.quests) v2.quests = {};
    if(!v2.quests[id]) v2.quests[id] = { st:'avail', prog:0, w:1, on:false, count:0, cd:0, autoTried:false };
    return v2.quests[id];
  }
  /* beta.51: the ONE requirement resolver. Everywhere a quest's
     requirement is read — tick progress, completion judgement,
     panel progress / bar, per-tick-completion judgement — goes
     through here, so a dynamic requirement can never drift
     between display and judgement. Only roots1 is dynamic: its
     next round costs C(n) = 1.35e9 x (n + 1) with n = its own
     completion count; depth granted by oq15 / oq16 is NOT in
     the count (the grants discount the ladder instead of
     climbing it). Every other quest resolves to its static req,
     exactly as before. Reading the count never materialises a
     quest state. */
  var VINE2_ROOTS_BASE_REQ = 1350000000; /* PROVISIONAL: the ladder's slope — round n + 1 costs this much more than round n */
  function vine2RootsReq(count){ return VINE2_ROOTS_BASE_REQ * (Math.max(0, Math.floor(Number(count) || 0)) + 1); }
  function vine2ReqOf(q){
    if(!q) return 0;
    if(q.dynReq === 'roots'){
      var v2 = state.vine2;
      var s = (v2 && v2.quests) ? v2.quests[q.id] : null;
      return vine2RootsReq(s ? s.count : 0);
    }
    return q.req;
  }
  /* beta.51: roots1's growth grant follows the CURRENT depth
     (read before the completion's own depth grant lands):
     growth(d) = 20000 x 1.5^(d - 1), the continuation of the
     old one-time grants (oq15: 20000 at depth 1, oq16: 30000 at
     depth 2). PROVISIONAL.
     alpha.122: the grant is a BN now. As a plain double the
     formula overflowed to Infinity at depth 1728 (20000 x
     1.5^1727 ~= 1.716e308 is the last finite step): the toast
     printed "+Infinitym" while bnFromNumber dropped the
     Infinity to zero on the state side, so the grant silently
     paid nothing from depth 1728 on. Same prescription as
     alpha.90's digReqBN: on the whole finite range the BN is
     built FROM the double, so the reward is the old value at
     BN precision; past the ceiling it is composed in log space
     from the same formula (log10(20000 x 1.5^(d-1)) =
     log10(20000) + (d-1) x log10(1.5)) and never materialises
     as a double. The formula itself is unchanged, and depth
     stays uncapped by design.
     alpha.145: the PRICING is compressed. The 2026-12-06
     production investigation (prod-anomaly-investigation)
     identified this grant as the runaway's ignition: roots1
     pays depth +1 on the same completion that prices its
     growth grant by that depth, so the grant compounded
     x1.5 per completion without bound (depth 1,252 -> a
     single grant of e224.6 m, a growth stock of e225, and
     every repeatable pinned at its per-tick completion cap).
     The depth itself stays uncapped and keeps climbing +1
     per completion exactly as before; only the depth the
     grant is PRICED by is passed through a soft, saturating
     effective depth — the house soft-cap form, the same
     rational family as vine2RewardMult's 1 + x / (1 + x/CAP).
     The grant still grows with every depth, monotonically,
     forever — its increments decay, so the stock a roots
     grind can bank grows at most linearly in completions
     instead of geometrically in depth. At depth 1 the grant
     is exactly the old 20000; at depth 2 it reads 29,668
     against the old 30,000 (the oq16 continuation is now
     approximate, inside provisional tolerance). SPAN is a
     PROVISIONAL tuning constant, set on the tight side. */
  var VINE2_ROOTS_EFF_SPAN = 60; /* PROVISIONAL (alpha.145) */
  function vine2RootsEffDepth(d){
    var x = Math.max(0, d - 1);
    return 1 + x / (1 + x / VINE2_ROOTS_EFF_SPAN);
  }
  function vine2RootsGrowth(depth){
    var d = Math.max(1, Math.floor(Number(depth) || 1));
    var ed = vine2RootsEffDepth(d);
    var dbl = Math.round(20000 * Math.pow(1.5, ed - 1));
    if(isFinite(dbl)) return bnFromNumber(dbl);
    return bnFromLog10(Math.log10(20000) + (ed - 1) * Math.log10(1.5));
  }
  /* Checkbox participation (STAGE 4 revision): a quest occupies
     a parallel slot only while it is CHECKED (st 'prog' + on).
     Unchecking pauses it — prog is kept — and frees the slot at
     once; re-checking resumes from the kept prog. The parallel
     limit therefore counts checks, not starts. */
  function vine2Participating(s){ return !!(s && s.st === 'prog' && s.on); }
  function vine2ProgCount(){
    var n = 0;
    /* beta.15: a checked frame occupies exactly ONE parallel
       slot, like one quest did before; its unselected tiers
       never count. Main / once / cycle quests count themselves
       as before. */
    VINE2_FAMILIES.forEach(function(f){ if(vine2FamGated(f)) return; if(vine2FrameState(f.fam).on) n++; });
    VINE_QUESTS.forEach(function(q){
      if(vine2FrameDefFor(q)) return;
      var s = vine2().quests && vine2().quests[q.id];
      if(vine2Participating(s)) n++;
    });
    return n;
  }
  /* Weight allocation (beta.13, replacing the STAGE 4 ratio /
     percentage split): each checked quest carries an integer
     weight (w, minimum 1; a quest's first check starts it at
     1). The strand total is apportioned by share — w / (sum of
     w over the checked quests) — so weights 1:1:2:10 split the
     strands 1/14, 1/14, 2/14, 10/14, a quest's speed stays
     linear in the strands it actually receives, and the split
     follows the total automatically as the total grows. The
     weight is kept while a quest is unchecked and comes back
     when it is checked again. Nothing checked means no strands
     flow anywhere: growth only. */
  function vine2WeightTotal(){
    var n = 0;
    /* beta.15: weights live on the frames now — a checked frame
       contributes its frame weight once (its selected tier
       receives the whole share); non-framed quests contribute
       their own weight as before. */
    VINE_QUESTS.forEach(function(q){ if(vine2QuestActive(q)) n += vine2QuestWeight(q); });
    VINE2_FAMILIES.forEach(function(f){
      if(vine2FamGated(f)) return;
      var fr = vine2FrameState(f.fam);
      if(fr.on){
        var q = vine2FrameQuest(f);
        if(!q || !vine2QuestActive(q)) n += fr.w;
      }
    });
    return n;
  }
  /* alpha.91: the share is a BN now (see vine2Total above). The
     weight ratio itself stays a plain double — it is a small
     bounded share — and only the strand amount it scales goes
     BN. While the strand total fits the old double range the
     share is composed from the exact double product the
     pre-alpha.91 code computed (strands x weight / total weight,
     in that order) and lifted through bnFromNumber, so progress
     accumulation in the historical range is the same arithmetic
     it always was; past it, the share is composed in log space
     (bnMulNum) and stays finite at any magnitude. */
  function vine2QuestStrands(id){
    var q = VINE_QUEST_BY_ID[id];
    if(!q || !vine2QuestActive(q)) return { m:0, e:0 };
    var tot = vine2WeightTotal();
    if(!(tot > 0)) return { m:0, e:0 };
    var strands = vine2Strands();
    if(bnCmp(strands, bnFromNumber(1e15)) <= 0) return bnFromNumber(bnFloorNumCapped(strands, 1e15) * vine2QuestWeight(q) / tot);
    return bnMulNum(strands, vine2QuestWeight(q) / tot);
  }
  function vine2CurrentMain(){
    for(var i = 0; i < VINE_QUESTS.length; i++){
      var q = VINE_QUESTS[i];
      if(q.kind !== 'main') continue;
      var s = vine2QuestState(q.id);
      if(s.st !== 'done') return q;
    }
    return null;
  }
  function vine2SideUnlocked(){ var s = vine2().quests && vine2().quests.mq5; return !!(s && s.st === 'done'); }
  /* alpha.160 adjustment: an UNRELEASED quest — gateFlag set and
     the flag not yet granted — is fully inert. The pre-existing
     gateFlag checks already keep it out of vine2QuestVisible and
     vine2CanStart; vine2QuestGated extends the same gate to
     activity (the online tick and the offline settlement both
     route through vine2QuestActive), to the parallel-slot count,
     to the frame weight total and to the board's frame rows, so
     a save that checked such a family before the gate existed
     cannot advance it, complete it or let it hold a slot. One
     flag releases it: granting vine2.oqFlags[<gateFlag>] makes
     every gate pass again, with defs and banked state untouched. */
  function vine2QuestGated(q){
    return !!(q && q.gateFlag && !(vine2().oqFlags && vine2().oqFlags[q.gateFlag]));
  }
  function vine2FamGated(famDef){
    var q = famDef && famDef.tiers && famDef.tiers[1];
    return vine2QuestGated(q || null);
  }
  function vine2QuestVisible(q){
    if(q.kind === 'main') return vine2CurrentMain() === q;
    if(!vine2SideUnlocked()) return false;
    /* STAGE 3: a quest may gate on a one-time flag (oq1's
       records chain still uses this; the depth chain moved to
       gateDig / gateQuest in beta.51) */
    if(q.gateFlag && !(vine2().oqFlags && vine2().oqFlags[q.gateFlag])) return false;
    /* STAGE 4: a quest may gate on another quest's completion
       (the cycle capstone stays hidden until MQ15 closes the
       wheel) */
    if(q.gateQuest && vine2QuestState(q.gateQuest).st !== 'done') return false;
    /* beta.51: a quest may gate on excavation being open
       (oq15 and the roots1 repeatable stay hidden until the
       roots can dig) */
    if(q.gateDig && !digUnlocked()) return false;
    return true;
  }
  /* Repeat tier gates (beta.11): the higher tiers of every
     repeatable family open as the spine advances — tier II at
     mq7, tier III at mq9, tier IV at mq11 — so the tier that
     fits the player's current reach is the one on offer. Tier I
     is open from the phase's start, and the tierless cycle
     capstone keeps its own mq15 gateQuest. While a tier is
     locked its quests cannot be checked or allocated and their
     prog does not advance; any prog/count already recorded on
     them is kept untouched and resumes when the tier opens. */
  var VINE2_TIER_GATE = { 2:'mq7', 3:'mq9', 4:'mq11' };
  function vine2TierGateQuest(q){ return (q && q.kind === 'repeat' && q.tier) ? (VINE2_TIER_GATE[q.tier] || null) : null; }
  function vine2TierLocked(q){
    var g = vine2TierGateQuest(q);
    return !!(g && vine2QuestState(g).st !== 'done');
  }
  function vine2CanStart(q){
    /* beta.15: framed repeatables start through their frame,
       never as individual tier quests */
    if(vine2FrameDefFor(q)) return false;
    var s = vine2QuestState(q.id);
    if(s.st === 'done') return false;
    if(vine2Participating(s)) return false;
    if(vine2TierLocked(q)) return false;
    if(q.prev){ var p = vine2QuestState(q.prev); if(p.st !== 'done') return false; }
    if(q.gateFlag && !(vine2().oqFlags && vine2().oqFlags[q.gateFlag])) return false;
    if(q.gateQuest && vine2QuestState(q.gateQuest).st !== 'done') return false;
    if(q.gateDig && !digUnlocked()) return false;
    if(q.kind !== 'main' && !vine2SideUnlocked()) return false;
    return vine2ProgCount() < vine2ParallelMax();
  }
  /* Checking a quest starts it (from 'avail') or resumes it
     (from a paused 'prog'); unchecking pauses it in place. */
  function vine2StartQuest(id){
    var q = VINE_QUEST_BY_ID[id];
    if(!q) return false;
    /* beta.15: starting a framed tier quest means selecting
       that tier as the frame's load and checking the frame */
    var fd = vine2FrameDefFor(q);
    if(fd){
      if(vine2TierLocked(q)) return false;
      vine2FrameSetTier(fd.fam, q.tier);
      return vine2FrameSetChecked(fd.fam, true);
    }
    if(!vine2CanStart(q)) return false;
    var s = vine2QuestState(id);
    s.st = 'prog';
    s.on = true;
    return true;
  }
  function vine2SetChecked(id, on){
    var q = VINE_QUEST_BY_ID[id];
    if(!q) return false;
    /* beta.15: checking a framed tier quest checks its frame
       (selecting that tier first when checking on); unchecking
       any tier of a family unchecks the frame */
    var fd = vine2FrameDefFor(q);
    if(fd){
      if(!on) return vine2FrameSetChecked(fd.fam, false);
      if(vine2TierLocked(q)) return false;
      vine2FrameSetTier(fd.fam, q.tier);
      return vine2FrameSetChecked(fd.fam, true);
    }
    var s = vine2QuestState(id);
    if(!on){
      if(s.st !== 'prog') return false;
      s.on = false;
      return true;
    }
    return vine2StartQuest(id);
  }
  /* Main-quest auto-check (beta.11): a ONE-TIME service at the
     moment a main quest becomes available — when the previous
     main completes (vine2CompleteQuest calls this), and for mq1
     when the phase begins (the tick calls this). If a parallel
     slot is free at that moment, the quest checks itself in;
     either way the attempt is spent for good — autoTried is
     persisted on the quest state — so from then on the main is
     an ordinary player-controlled checkbox: unchecking pauses
     it with its prog kept, and no tick, reload or freed slot
     ever re-checks it. If no slot is free at that moment, the
     quest stays available and unchecked, like any other quest,
     and a slot freeing later does not check it either. */
  function vine2TryAutoCheckMain(){
    var cur = vine2CurrentMain();
    if(!cur) return;
    var s = vine2QuestState(cur.id);
    if(s.st !== 'avail' || s.autoTried) return;
    s.autoTried = true;
    if(vine2CanStart(cur)){ s.st = 'prog'; s.on = true; }
  }
  function vine2Alloc(id, delta){
    /* beta.15: the weight lives on the frame — allocating via a
       tier quest id adjusts the frame weight, and only while
       that tier is the selected load */
    var q0 = VINE_QUEST_BY_ID[id];
    var fd0 = vine2FrameDefFor(q0);
    if(fd0){
      if(q0 && vine2FrameState(fd0.fam).tier === q0.tier) vine2FrameAlloc(fd0.fam, delta);
      return;
    }
    /* a locked repeat tier takes no weight changes either */
    if(vine2TierLocked(VINE_QUEST_BY_ID[id])) return;
    var s = vine2QuestState(id);
    if(!vine2Participating(s)) return;
    /* delta steps the integer weight (±1 / ±10 buttons); the
       weight never drops below its minimum of 1 */
    var next = Math.max(1, Math.round(s.w || 1)) + Math.round(Number(delta) || 0);
    if(next < 1) next = 1;
    s.w = next;
  }
  /* beta.59 (skill-offer rules, user decision 2026-12-01): the
     milestone offers are no longer the first three unowned
     skills in list order. The pool and the two fixed slots:
       - sk_star appears ONLY at the final milestone, offered
         alone, and is excluded from every earlier offer and
         from the oq6 bonus choice — it is always the last
         skill taken.
       - sk_bloom is offered alone at the 6th milestone
         (4,500 m). Before that milestone it is in no pool;
         once the 6th milestone has passed it joins the normal
         pool, so a save that never took it (possible under
         the old rules) can still pick it up later — no skill
         can be missed for good.
       - every other offer (milestones and the bonus choice
         alike) draws up to three at random from the pool of
         unowned skills minus the two fixed slots above.
       - a fixed slot whose skill is already owned (possible
         on saves from the old rules) falls back to the normal
         random draw for that milestone.
       - a milestone whose pool is empty pays growth +500 m
         and is consumed — the same precedent as the bonus
         choice below — instead of ever offering sk_star
         early.
     The draw happens once, when the milestone is reached;
     the result is stored in pendingSkill / bonusSkill and
     never re-drawn. Ownership stays a set of skill ids, so
     existing saves keep every skill and effect they had. */
  function vine2SkillPool(){
    var v2 = vine2();
    var hit = v2.milestonesHit || 0;
    var pool = [];
    for(var i = 0; i < VINE_SKILLS.length; i++){
      var id = VINE_SKILLS[i].id;
      if(v2.skills && v2.skills[id]) continue;
      if(id === 'sk_star') continue;
      if(id === 'sk_bloom' && hit < 6) continue;
      pool.push(id);
    }
    return pool;
  }
  function vine2DrawSkillChoices(){
    var pool = vine2SkillPool();
    for(var i = pool.length - 1; i > 0; i--){
      var j = Math.floor(Math.random() * (i + 1));
      var t = pool[i]; pool[i] = pool[j]; pool[j] = t;
    }
    return pool.slice(0, 3);
  }
  function vine2MilestoneChoices(hit){
    var v2 = vine2();
    var owned = v2.skills || {};
    if(hit === VINE2_MILESTONES.length - 1 && !owned.sk_star) return ['sk_star'];
    if(hit === 5 && !owned.sk_bloom) return ['sk_bloom'];
    return vine2DrawSkillChoices();
  }
  function vine2CheckMilestones(){
    var v2 = vine2();
    if(v2.pendingSkill) return;
    while((v2.milestonesHit || 0) < VINE2_MILESTONES.length){
      var hit = v2.milestonesHit || 0;
      if(bnCmp(v2.growth || BN_ZERO, bnFromNumber(VINE2_MILESTONES[hit])) < 0) return;
      var choices = vine2MilestoneChoices(hit);
      if(choices.length){ v2.pendingSkill = choices; return; }
      v2.growth = bnAdd(v2.growth || BN_ZERO, bnFromNumber(500));
      v2.milestonesHit = hit + 1;
    }
  }
  function vine2ChooseSkill(id){
    var v2 = vine2();
    var fromMilestone = !!(v2.pendingSkill && v2.pendingSkill.indexOf(id) >= 0);
    var fromBonus = !fromMilestone && !!(v2.bonusSkill && v2.bonusSkill.indexOf(id) >= 0);
    if(!fromMilestone && !fromBonus) return false;
    if(!v2.skills) v2.skills = {};
    v2.skills[id] = true;
    if(id === 'sk_event') v2.eventPower = (v2.eventPower || 0) + 10;
    if(fromMilestone){
      v2.milestonesHit = (v2.milestonesHit || 0) + 1;
      v2.pendingSkill = null;
    }else{
      v2.bonusSkill = null;
    }
    vine2CheckMilestones();
    return true;
  }
  /* oq6's reward: offer one skill choice right away. The choice
     rides the same UI as milestone choices but lives in
     bonusSkill, so it never consumes a milestone slot. When no
     unowned skill remains, it pays growth instead.
     beta.59: the bonus choice draws from the same pool under
     the same rules as the milestone offers (see the beta.59
     note above), so sk_star can never slip in early here
     either, and sk_bloom joins only after the 6th milestone. */
  function vine2GrantSkillChoice(){
    var v2 = vine2();
    var choices = vine2DrawSkillChoices();
    if(!choices.length){ v2.growth = bnAdd(v2.growth || BN_ZERO, bnFromNumber(500)); return 'growth'; }
    v2.bonusSkill = choices;
    return 'choice';
  }
  /* ---- tick-scoped toast batching (STAGE 4 revision) ----
     Quest completions and dig finds that land inside one tick
     (or one offline settlement) are collected and flushed as a
     single summary toast, so a mass-completion tick can never
     flood the screen. A lone completion/find keeps its usual
     individual toast, and anything raised outside a batch keeps
     the existing behaviour untouched. */
  var v2BatchDepth = 0, v2BatchQuests = null, v2BatchFinds = 0, v2BatchFindHtml = '';
  function v2BatchBegin(){ if(v2BatchDepth === 0){ v2BatchQuests = []; v2BatchFinds = 0; v2BatchFindHtml = ''; } v2BatchDepth++; }
  /* beta.50: the quest-completion notification setting. OFF
     silences ONLY the quest-completion toasts — the individual
     one and the batched summary alike; completions are still
     recorded and rewards still paid exactly as before. Dig-find
     toasts share the batch flush below but are NOT quest
     completions, so they are not gated here. Read with the same
     === false contract as offlineEnabled / chainConfirm.
     beta.65: the finds got their own switch (ntFind) in the
     notification settings — the flood's main source, separable
     from quests at last. Its gate sits at v2FindNotify, the one
     entry every find passes through, so a silenced find is
     never even collected into the batch below. The item itself
     is granted exactly as before either way. */
  function v2QuestNotifyOn(){ return state.settings.questNotify !== false; }
  function v2FindNotifyOn(){ return state.settings.ntFind !== false; }
  /* alpha.122: a notice's growth component may arrive as a
     plain number (definition rewards, the offline bank's
     totals) or as a BN (roots1's depth-priced grant); both
     render through fmt from the BN, so a value past the
     double ceiling prints as the amount actually priced
     instead of the old raw-double text ("+Infinitym" past
     depth 1728, exponential notation in the finite range). */
  function v2NoticeGrowth(x){
    if(!x || !x.growth) return '';
    var g = toBN(x.growth);
    return g.m ? '（蔦の成長 +' + fmt(g) + 'm）' : '';
  }
  /* alpha.215: a cycleLog amount as toast text. Whole and
     ordinary values print as before (MQ15's +10 stays "+10");
     the capstone's micro grants print at three significant
     digits instead of a raw double tail. */
  function v2CycleLogText(x){
    var v = Number(x) || 0;
    if(v === Math.floor(v)) return String(v);
    if(Math.abs(v) >= 0.001) return String(Math.round(v * 1000) / 1000);
    return String(Number(v.toPrecision(3)));
  }
  function v2QuestToastHtml(x){ return 'クエスト達成 <b>' + x.name + '</b>' + v2NoticeGrowth(x) + (x.cycleLog ? '（輪の恵み 生産対数 +' + v2CycleLogText(x.cycleLog) + '）' : '') + (x.depth ? '（発掘の深さ +' + x.depth + '）' : ''); }
  function v2BatchEnd(){
    if(v2BatchDepth > 0) v2BatchDepth--;
    if(v2BatchDepth > 0 || !v2BatchQuests) return;
    var qs = v2BatchQuests, finds = v2BatchFinds, findHtml = v2BatchFindHtml;
    v2BatchQuests = null; v2BatchFinds = 0; v2BatchFindHtml = '';
    if(!v2QuestNotifyOn()) qs = [];
    /* alpha.149: these toasts carry their registry keys
       ('questNotify' / 'ntFind') as toast()'s type. They used
       to go out untyped, which made them indistinguishable
       from the warning channel: they bypassed the drawer mute
       (toastDrawerMute drops only typed toasts) and preempted
       the drawer queue like warnings, so quest completions
       kept appearing in the drawer slot while a pane was open
       with the mute ON. The caller-side gates above stay as
       they are; the type only lets toast()'s own gates (the
       nt* switch, the cap silence, the drawer mute) see what
       these always were — notifications, not warnings. */
    if(qs.length === 1) toast(v2QuestToastHtml(qs[0]), 'questNotify');
    else if(qs.length > 1){
      var gSum = BN_ZERO, cSum = 0, dSum = 0;
      qs.forEach(function(x){ gSum = bnAdd(gSum, toBN(x.growth || 0)); cSum += x.cycleLog || 0; dSum += x.depth || 0; });
      toast('<b>クエストを ' + qs.length + ' つ達成</b>' + (gSum.m ? '（蔦の成長 +' + fmt(gSum) + 'm）' : '') + (cSum ? '（輪の恵み 生産対数 +' + v2CycleLogText(cSum) + '）' : '') + (dSum ? '（発掘の深さ +' + dSum + '）' : ''), 'questNotify');
    }
    if(finds === 1) toast(findHtml, 'ntFind');
    else if(finds > 1) toast('<b>発掘で ' + finds + ' 件の発見</b>があったわ', 'ntFind');
  }
  function v2QuestNotify(q, r){
    if(!v2QuestNotifyOn()) return;
    if(v2BatchDepth > 0 && v2BatchQuests){ v2BatchQuests.push({ name: q.name, growth: r.growth || 0, cycleLog: r.cycleLog || 0, depth: r.depth || 0 }); return; }
    toast(v2QuestToastHtml({ name: q.name, growth: r.growth || 0, cycleLog: r.cycleLog || 0, depth: r.depth || 0 }), 'questNotify');
  }
  function v2FindNotify(html){
    if(!v2FindNotifyOn()) return;
    if(v2BatchDepth > 0 && v2BatchQuests){ v2BatchFinds++; v2BatchFindHtml = html; return; }
    toast(html, 'ntFind');
  }
  /* alpha.121: the bulk sibling of v2FindNotify, for the
     offline excavation's bulk find conversion — n finds enter
     the open batch's find count at once (the batch flush renders
     the same 件 summary as for individually converted finds). */
  function v2FindNotifyBulk(n){
    if(!(n > 0) || !v2FindNotifyOn()) return;
    if(v2BatchDepth > 0 && v2BatchQuests){
      v2BatchFinds += n;
      if(!v2BatchFindHtml) v2BatchFindHtml = '発掘で発見があったわ';
      return;
    }
    toast('<b>発掘で ' + fmt(n) + ' 件の発見</b>があったわ', 'ntFind');
  }
  /* beta.19 (PROVISIONAL): the repeat-quest reward multiplier.
     陽だまりへ伸びる banks the raw stack into vine2.rewardPow;
     the EFFECTIVE multiplier is soft-capped: with x = rewardPow,
     eff = 1 + x / (1 + x / CAP), so eff starts out equal to the
     raw 1 + x, then bends over and approaches 1 + CAP without
     ever reaching past it. The cap is what makes it safe for the
     multiplier to also scale rewardPow's own stack (and every
     other repeatable's stack): the self-reference saturates
     instead of diverging. CAP is a provisional tuning constant. */
  var VINE2_REWARD_CAP = 10; /* PROVISIONAL */
  function vine2RewardMult(){
    var v2 = state.vine2;
    var x = v2 ? Number(v2.rewardPow) : 0;
    if(!isFinite(x)) x = 0;
    /* alpha.148: the tsuta.reward kind adds into x BEFORE the
       soft cap — inside the cap, never a frame past it */
    x += spKindRewardAdd();
    var eff = (x > 0) ? 1 + x / (1 + x / VINE2_REWARD_CAP) : 1;
    /* alpha.147: the 蔦 basic seed's reward share multiplies
       the frame's result. The soft cap above still bounds the
       rewardPow stack's own self-reference; the seed factor is
       an external, plant-bounded factor of the same frame */
    return eff * seedChanMult('tsuta', 'reward');
  }
  /* alpha.215 (step-2 main flight, あけ's decisions
     2026-12-11): the two shackles on the repeatable economy.
     Both constants live here, in one named place, so the
     primal tree can loosen them later — the runaway is the
     endgame's treat, and these are the releases it will be
     handed back through. Nothing primal-side reads them yet.
     - VINE2_REPEAT_MIN_SECONDS: the minimum time one round of
       a REPEATABLE quest takes to fill. It is applied as a
       DIVISION on the inflow (vine2CapRepeatInflow): a
       repeatable's progress gain over dt seconds never exceeds
       req x dt / T, so however large the strand stock grows,
       the bar takes at least T seconds to fill and the fill is
       visible. The strands themselves are not consumed by
       quests (the apportionment is a share, recomputed every
       tick), so the divided-away inflow is simply not
       credited — the same discard philosophy as the existing
       completion overflow. Main and one-time quests are NOT
       divided: they are finite, and the spine keeps its own
       pace.
     - VINE2_CYCLE_LOG_CAP: the asymptote of the cycle
       bucket's production read (vine2CycleLogEff). */
  var VINE2_REPEAT_MIN_SECONDS = 60; /* PROVISIONAL (alpha.215) */
  var VINE2_CYCLE_LOG_CAP = 50; /* PROVISIONAL (alpha.215) */
  /* The cycle bucket's effective production log: the house
     rational saturation, CAP x t / (t + CAP) — at t = CAP it
     reads CAP / 2, and it approaches CAP without ever passing
     it. */
  function vine2CycleLogSat(t){
    var x = Number(t) || 0;
    if(!isFinite(x) || x <= 0) return 0;
    return VINE2_CYCLE_LOG_CAP * x / (x + VINE2_CYCLE_LOG_CAP);
  }
  /* The whole of the closed cycle's blessing as production
     reads it: the base bucket (MQ15's +10 and anything else
     that is not the capstone's own turning) passes through at
     face value; only the cycle-derived bucket saturates.
     Takes the vine2 state object (or anything falsy) so every
     reader — production, the panel, the stats screen — lands
     on the same number. */
  function vine2CycleLogEff(v2){
    if(!v2 || typeof v2 !== 'object') return 0;
    var base = Number(v2.cycleLog) || 0;
    if(!isFinite(base) || base < 0) base = 0;
    return base + vine2CycleLogSat(v2.cycleLogCyc);
  }
  /* The division cap on one repeatable's progress inflow over
     dt seconds, as a BN: its (possibly dynamic) requirement
     spread over the minimum completion time. */
  function vine2RepeatInflowCapBN(q, dt){
    var req = vine2ReqOf(q);
    if(!(req > 0) || !(dt > 0)) return BN_ZERO;
    return bnFromNumber(req * (dt / VINE2_REPEAT_MIN_SECONDS));
  }
  /* Apply the division: for a repeatable, the inflow BN is
     clamped to the cap; every other quest kind passes through
     untouched. Used by the online tick, the offline
     settlement and the panel's per-tick judgements alike, so
     all three always agree on how fast a repeatable can fill. */
  function vine2CapRepeatInflow(q, inflowBN, dt){
    if(!q || q.kind !== 'repeat') return inflowBN;
    var cap = vine2RepeatInflowCapBN(q, dt);
    return bnCmp(inflowBN, cap) > 0 ? cap : inflowBN;
  }
  function vine2CompleteQuest(q){
    var v2 = vine2();
    var s = vine2QuestState(q.id);
    var r = q.reward || {};
    /* beta.19: on a REPEATABLE completion, the reward
       multiplier scales every numeric part of the reward
       — the growth grant and every banked stack alike — computed
       from the rewardPow held BEFORE this completion banks its
       own share. Main and one-time quests never see it (rm = 1,
       and x1 multiplication is exact, so their rewards stay
       bit-for-bit the defined values). Non-numeric rewards
       (parallel / flag / equipSlot / skillChoice / depth) are
       never scaled; among repeatables only roots1 carries one
       (depth), and its growth side-grant below IS scaled like
       every other repeatable's growth.
       alpha.215: the cycle capstone's old exemption from rm is
       REMOVED (あけ's decision 2026-12-11). Its cycleLog base
       is micro now precisely because the multiplier applies;
       see the def's note. */
    var rm = (q.kind === 'repeat') ? vine2RewardMult() : 1;
    /* beta.51: roots1's growth grant is priced by the depth held
       BEFORE this completion's own depth grant lands */
    var rootsDepthBefore = (q.dynReq === 'roots') ? digDepth() : 0;
    /* alpha.122: a BN (see vine2RootsGrowth), null for every
       other quest; the rm scaling goes through bnMulNum so a
       grant past the double ceiling lands in full */
    var rootsGrowth = (q.dynReq === 'roots') ? vine2RootsGrowth(rootsDepthBefore) : null;
    if(r.growth) v2.growth = bnAdd(v2.growth || BN_ZERO, bnFromNumber(r.growth * rm));
    if(rootsGrowth) v2.growth = bnAdd(v2.growth || BN_ZERO, rm === 1 ? rootsGrowth : bnMulNum(rootsGrowth, rm));
    /* beta.14: an environment-family repeatable (q.layer set)
       banks its envLog ladder into that family's OWN layer
       accumulation instead of the generic pool. Every other
       envLog reward (main quests, one-time quests) keeps the
       generic pool exactly as before, and what older saves
       already banked in the generic pool is never moved.
       beta.16: the family's own share is now spread thin and
       wide across the layer's channels (vine2ApplyEnvReward) —
       production keeps only its equal share of the ladder. */
    if(r.envLog){
      if(q.layer) vine2ApplyEnvReward(q.layer, r.envLog * rm);
      else v2.envLog = (v2.envLog || 0) + r.envLog * rm;
    }
    if(r.selfPow) v2.selfPow = (v2.selfPow || 0) + r.selfPow * rm;
    if(r.questPow) v2.questPow = (v2.questPow || 0) + r.questPow * rm;
    /* beta.18: 深く根を張る banks into retPow — the relative
       stack on the old vine's return-acceleration rate N
       (vineReturnN reads it as a (1 + retPow) factor). vine2 is
       permanent, so retPow never resets at ascension. */
    if(r.retPow) v2.retPow = (v2.retPow || 0) + r.retPow * rm;
    /* beta.19: 陽だまりへ伸びる banks into rewardPow — the raw
       stack behind vine2RewardMult(). Its own share is scaled by
       rm like every other stack; the soft cap keeps that safe. */
    if(r.rewardPow) v2.rewardPow = (v2.rewardPow || 0) + r.rewardPow * rm;
    if(r.eventPower) v2.eventPower = (v2.eventPower || 0) + r.eventPower * rm;
    /* beta.19: the event-direction families also bank their
       matching named-event boost (evtBoost) alongside eventPower
       — a repeatable stack like any other, so rm scales it too. */
    if(r.evtBoost && typeof r.evtBoost === 'object'){
      if(!v2.evtBoost || typeof v2.evtBoost !== 'object') v2.evtBoost = { dew:0, bloom:0, song:0, sign:0 };
      /* alpha.160: the §7 strengthening keys (fever / rush /
         bonus) bank through this same loop — the offline
         settler's bank (28-vine2-events.js) already iterates
         every key generically; the two paths must agree. */
      ['dew','bloom','song','sign','soil','fever','rush','bonus'].forEach(function(k){
        var amt = Number(r.evtBoost[k]);
        if(isFinite(amt) && amt) v2.evtBoost[k] = (Number(v2.evtBoost[k]) || 0) + amt * rm;
      });
    }
    /* STAGE 4: the cycle's blessing — a plain additive log
       accumulation plus a count of how many times the wheel has
       closed / turned.
       alpha.215: the accumulation is TWO buckets now. The
       capstone's own grants (dir 'cycle') bank into
       cycleLogCyc, the raw total whose production read
       saturates (vine2CycleLogEff); every other cycleLog
       grant — MQ15's +10 above all — banks into the base
       cycleLog bucket and passes through at face value. The
       split is what lets the reader close on the farmed part
       without touching the one-time milestone's gift. */
    if(r.cycleLog){
      if(q.dir === 'cycle') v2.cycleLogCyc = (v2.cycleLogCyc || 0) + r.cycleLog * rm;
      else v2.cycleLog = (v2.cycleLog || 0) + r.cycleLog * rm;
    }
    if(r.cycleTurn) v2.cycleTurns = (v2.cycleTurns || 0) + r.cycleTurn;
    if(r.skillChoice) vine2GrantSkillChoice();
    if(r.parallel) v2.parallelBonus = (v2.parallelBonus || 0) + r.parallel;
    /* STAGE 3: equipSlot rewards add a permanent equipment slot
       into the dig state's bonus (the dig accessor creates the
       state on a save that somehow lacks it) */
    if(r.equipSlot){ var dg = dig(); dg.slotsBonus = (dg.slotsBonus || 0) + r.equipSlot; }
    /* beta.51: depth rewards raise the single excavation depth
       counter (roots1 +1, oq15 +2, oq16 +3 PROVISIONAL). A count,
       not a magnitude — never scaled by rm. */
    if(r.depth) digGrantDepth(r.depth);
    if(r.flag){ if(!v2.oqFlags) v2.oqFlags = {}; v2.oqFlags[r.flag] = true; }
    if(q.kind === 'repeat'){
      s.count = (s.count || 0) + 1;
      /* alpha.91: quest progress is a BN stock now (see
         vine2QuestStrands) — the reset lands on BN zero */
      s.prog = { m:0, e:0 };
      /* a repeatable quest stays in progress and starts its next
         round at once; its requirement and reward never change.
         No rest is imposed (the beta.10 cooldown was removed in
         beta.11): the next tick already advances the new round. */
      s.cd = 0;
    }else{
      s.st = 'done';
      /* the weight (s.w) is left untouched: it is the quest's
         own persistent value, never reset by completion */
      s.on = false;
      s.prog = bnFromNumber(vine2ReqOf(q));
    }
    vine2CheckMilestones();
    /* beta.51: roots1's toast reports its effective rewards (the
       depth-priced growth grant and the depth itself); every
       other quest notifies with its defined reward as before */
    if(q.dynReq === 'roots') v2QuestNotify(q, { growth: rootsGrowth, cycleLog: 0, depth: r.depth || 0 });
    /* alpha.215: the capstone's toast reports the amount that
       actually landed (micro base x the reward multiplier) —
       the defined 1e-6 alone would read as nothing at all */
    else if(q.dir === 'cycle') v2QuestNotify(q, { growth: r.growth || 0, cycleLog: (r.cycleLog || 0) * rm, depth: 0 });
    else v2QuestNotify(q, r);
    /* beta.51: mq8 opens excavation — Muse marks the moment
       (the dig section itself stays inside the soil pane; the
       soil tab carries the 新規 badge until it is opened) */
    if(q.id === 'mq8') say('土の下で、根が何か硬いものに触れたわ。……化石と、琥珀。土壌で、根の発掘が始まるわ');
    /* alpha.119: main-quest weight inheritance (あけ's decision
       2026-12-04). A quest's weight is its own persistent value
       and completion never resets it (see the else branch above),
       but the main line is a single spine: the next main starts
       from the final weight of the main that just completed, so
       the player's settled split survives the hand-off instead of
       silently returning to 1 on every new main. The write lands
       only while the next main is still 'avail' (untouched): a
       main becomes startable — and its weight allocatable, which
       needs participation — only once it is the current main,
       i.e. after this completion, so this can never overwrite a
       value the player set on that quest itself. Chaining is
       automatic: whatever value the next main holds when IT
       completes is what the following main inherits. Every
       completion path (online tick, the alpha.118 offline
       settlement, the debug complete hook) funnels through this
       function, so the inheritance applies uniformly. */
    if(q.kind === 'main'){
      var nxtM = vine2CurrentMain();
      if(nxtM && nxtM.id !== q.id){
        var nsM = vine2QuestState(nxtM.id);
        if(nsM.st === 'avail') nsM.w = Math.max(1, Math.round(s.w || 1));
      }
    }
    /* beta.11: completing a main makes the next main available —
       that unlock moment gets its single auto-check attempt now,
       while the slot state is exactly what the completion left */
    if(q.kind === 'main') vine2TryAutoCheckMain();
    /* STAGE 4: MQ15 closes the phase — the wheel is shut and the
       presence the vines have followed all along is, at last,
       right there. The discovery itself is not staged here. */
    if(q.id === 'mq15') sayPriority('……近い。{PlayerName}、輪は閉じたわ。落ちたものが還る道がつながって、森がひとつの輪になったの。そして——気配が、すぐそこにある。もう疑いようがないくらい、すぐそこに。');
  }
