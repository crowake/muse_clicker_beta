"use strict";
  /* ===== I18N FOUNDATION （多国言語対応の下地： alpha.164） =====
     Design: hidden_files/i18n-foundation-design-2026-12-08.md.
     The language is FIXED to Japanese for now (LANG below); this
     file is only the mechanism — a string table plus t() — and the
     rules around it:
       * New or changed player-facing strings MUST go through the
         table (add the key here first, then call t()).
       * Keys are dot-separated lowercase ASCII: <area>.<element>.
       * Interpolation is {name}; callers pass ALREADY FORMATTED
         values (numbers through the fmt family first — t() never
         formats numbers itself). See design doc section 5 for the
         numeric-output standard and its story-constant exceptions.
       * Fallback order: active language -> ja -> the key itself.
         t() never throws; a missing key shows the key name so the
         gap is visible instead of breaking rendering.
     Adding a language later = a new file 01c-i18n-<lang>.js that
     only assigns STRINGS.<lang> = {...}, loaded right after this
     one; untranslated keys fall back to ja, so it can ship in
     stages. LANG stays a constant until a language switcher is
     actually built (no dead setting, no save key yet). */
  var LANG = 'ja';
  var STRINGS = { ja: {} };
  function t(key, params){
    var s = (STRINGS[LANG] && STRINGS[LANG][key]) || STRINGS.ja[key] || key;
    if(params){
      s = s.replace(/\{(\w+)\}/g, function(m, name){
        return params[name] !== undefined ? String(params[name]) : m;
      });
    }
    return s;
  }

  /* ---- asc: 転輪ペイン (15-ascension.js, renderAscInfo) ---- */
  STRINGS.ja['asc.treeSummary'] = 'ツリー解放状況：{owned} / {total} ノード（総コスト {cost} 核）・所持している森の核 {cores} 個';
  STRINGS.ja['asc.coresHeld'] = '森の核 {cores} 個';
  /* alpha.170: the requirement is stated ONCE, through {req}
     (already fmt-formatted by the caller). alpha.164's first
     draft hardcoded 1億 next to {req}, so the same value showed
     twice in two notations (1億（100M）, or 1億（1.00億）under
     the ja notation). */
  STRINGS.ja['asc.requirement'] = '自然転輪には、この周回で <b>{req} しずく</b> の生産が必要よ（現在：{now} ／ {req}、{pct}%）。';
  /* 天井の語りの e250 / 約1.8e308 は設計定数の言及なので、出力規格
     （設計書 §5）の例外として指数表記のままテーブルに置く。 */
  STRINGS.ja['asc.capHintRevealed'] = '……それと、森のざわめきが強くなってきてる。生産が <b>e250</b> を超えると臨界が始まって、森は止まらなくなるわ。<b>旧き天井（約1.8e308）</b>に届いた周回は、無秩序の自然に呑まれて強制自然転輪になるの。核は通常の計算で得られるし、天井に届くたびに謎の通貨も手に入るわ。';
  STRINGS.ja['asc.capHintVague'] = '……それと、森のざわめきが、少しずつ強くなってきてる気がするの。うまく言えないけど……気のせいかもしれないわ。';
  STRINGS.ja['asc.limitBroken'] = '<b>原初回帰済み</b>：無秩序の自然はもう制御下よ。天井を超えて、どこまでも生産を伸ばせるわ。';
  STRINGS.ja['asc.primalPending'] = 'この周回は旧き天井を超えているわ。今自然転輪すると、超えた分に応じて <b>原初の核 +{amount}</b> も得られるの（天井を超えた桁数が増えるほど、実りは膨らんで増えていくわ。「混沌の実り」などの +1 も乗るわ）。';
  STRINGS.ja['asc.primalSupply'] = '原初の核の供給は止まらないわ：旧き天井（約1.8e308）を超えた状態で自然転輪すると、超えた分に応じて原初の核も得られるの。';
  STRINGS.ja['asc.cooldown'] = '<b>自然転輪の間隔</b>：儀式のあとは森が落ち着くまで待つ時間があるの。次の自然転輪まで <b>あと {left}</b>（間隔は {mins}分{tail}）。';
  STRINGS.ja['asc.cooldownTailPrimal'] = '・第二層の「還帰の調律」で短縮できるわ';
  STRINGS.ja['asc.ceilingHold'] = '……森は旧き天井に届いて、静かに止まっているわ。これ以上は、もう伸びない。けれど、恵みの中に、まだ手を伸ばせる何かが残っていたはず。あれが、この止まった森を動かす鍵なのかもしれない。';

  /* ---- guide: ホームの次の目標チップ (30-stats.js,
     renderGuideChip; alpha.179) ----
     All lines are Muse's own words — no system label. The
     wording rules （あけ決定）: numeric GOALS may be spoken
     (gate values and the dew stock/price are story constants
     in e-form, passed in pre-formatted); counts-as-fractions
     and mechanism explanations are never spoken. 「臨界」 is
     never used as a place name. alpha.192: the gate line no
     longer speaks the current cumulative dew — the figure
     sat beside the home tile's held dew and the two read as
     the same number disagreeing （あけ決定）; the distance
     is carried by the words alone now. Stage 2a's stock /
     price figures stay (they decide a purchase). */
  STRINGS.ja['guide.gateHidden'] = 'しずくが {gate} に届いたら、{sys}の枝が芽吹くわ';
  STRINGS.ja['guide.gateOpen'] = '{sys}の枝は、もう芽吹いているの。恵み「{blessing}」を受ければ開くわ（{price}）';
  /* The first natural ascension is the one goal that may be
     overtaken (by the bees becoming visible). The line only
     SUGGESTS — never urges — in the "when progress grows
     heavy, let's try it" register あけ asked for. */
  STRINGS.ja['guide.firstAsc'] = '森はだいぶ育ってきたわ。進みが重くなってきたら、自然転輪をしてみましょ——森の核が、あなたの力になるわ';
  /* Stage 1 (main quests): candidate 1a, adopted as-is. The
     closed-vine suffix is appended only while the vine is
     shut for the current run (proposal §3.3). */
  STRINGS.ja['guide.mq'] = '蔦を伸ばした先に、何かあるのはわかるけれど……今はメインクエスト「{quest}」を辿りましょ';
  STRINGS.ja['guide.mqClosedSuffix'] = '……巡る蔦が開いたら、ね';
  /* Stage 2: 2a' speaks the unmet root in words only (no
     numbers); 2a is あけ's own line for the dew shortfall;
     2c is the adopted-as-is line for the buyable state. */
  STRINGS.ja['guide.primalRoot'] = '何かを見つけたけれど……手に取るには、森の根がまだ満ちていないみたい';
  STRINGS.ja['guide.primalDew'] = '何かを見つけたけど……手に取るには、雫が足りないのかもしれないわ……（しずく {stock}／{price}）';
  STRINGS.ja['guide.primalReach'] = '……靄の向こうの何かに、今なら手が届くわ。伸ばすかどうかは、{PlayerName}が決めてちょうだい';
