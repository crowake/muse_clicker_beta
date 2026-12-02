# headers/ — ライン別ヘッダー（看板）部品

このリポジトリのゲーム本体は全ライン共通で、**看板（ブランディング）だけが
ラインごとに違う**。看板要素は本体に混ぜず、このフォルダにライン別の
部品として保管し、`index.html` 内のマーカー区間にバイト単位で
材料化（materialize）する。ラインの切り替えは手作業の書き換えではなく
`set-line.py` で行う。

## 看板要素とマーカー区間（index.html 内）

| 区間マーカー | 中身 | 部品ファイル |
|---|---|---|
| `LINE-TITLE` | `<title>` 行（ライン印つき） | `title.txt` |
| `ALPHA-WARNING` | 警告帯（αのみ。βは空） | `warning.html` |
| `LINE-BANNER` | 注意書きボックス（α・β。文面はライン別） | `banner.html` |
| `LINE-H1` | `<h1>` 行（ライン印つき） | `h1.txt` |
| `LINE-BUILDVER` | 設定画面のバージョン表記行 | `buildver.txt` |
| `ALPHA-CHEAT` | 設定タブのチートカード（αのみ。βは空） | `cheat-card.html` |

- 部品ファイルの中身は「BEGIN 行の直後から END 行の直前まで」のバイト列
  そのもの（インデント・末尾改行を含む）。空の部品は 0 バイト。
- ライン印の JS 定義は `src/js/00-line-header.js` の `LINE_MARK` が唯一の
  定義場所で、部品は `line.js`（ファイル丸ごと）。設定画面の表記は
  `LINE_MARK` から組み立てる。
- ライン固有の CSS／JS ファイルは `files.json` の `extraCss`／`extraJs` に
  列挙する。`set-line.py` が manifest.json と index.html の読み込みランへ
  同期する（ランは manifest から再生成するので手で触らない）。
  - α: `src/css/09-alpha-warning.css`、`src/js/41-alpha-warning.js`
    （警告帯のスタイルと閉じる操作。本体には混ぜない）
  - α: `src/css/10-alpha-cheat.css`、`src/js/42-alpha-cheat.js`
    （αチートのスタイルと本体。後述）
  - β: なし

## αチート（旧 BetaCheat）の分離

検証用チートは **α ライン専用**で、部品はすべて extras の仕組みに
乗っている。β／本番への除去は手作業ではなく `set-line.py` の
ライン切替で機械的に行われる（β側の部品は空・extras は無し）。

- カード HTML: `ALPHA-CHEAT` 区間（部品 `cheat-card.html`、βは0バイト）
- JS 本体: `src/js/42-alpha-cheat.js`（extras のため全 JS の最後に
  読み込まれる。本体 init からは呼ばれず、ファイル末尾で自分で
  `wire()` する）
- CSS: `src/css/10-alpha-cheat.css`（`.cheat-*` はここだけに閉じる）
- 本体側の受け口は不活性なまま全ラインに残るのが仕様:
  まとめ買いゲート3箇所と `__betaPrimalStart` は `typeof` ガード、
  時間加速は `__betaTimeSpeed`（既定値 1、`19-bees.js` 宣言）＋
  メインループの `> 1` 分岐。チート不在時は一切発動しない。
- 表示名は「αチート」に統一。内部識別子（`BetaCheat`、
  `__betaCheatUnlocks`、専用キー `muse-clicker-beta-cheat-v1` 等）は
  受け口と保存済みチート状態の互換のため据え置き。
- 看板のスタイル（`.line-banner`／`.line-tag`／`.line-mark`）は共通シェル
  CSS（`src/css/02-shell.css`）側に置く。ライン固有なのは中身（文言と印）
  であって、枠のスタイルではないため。

## ラインごとの正

- **alpha**: このリポジトリの現行ライン。タイトル・h1・buildVer は α 印。
  警告帯（未公開内容を含む旨）と注意書き（開発の最前線であること、
  セーブが本番と分離されていること）を出す。
  - 旧βスペース時代の開発メモ（原初の設計確定分）は、内容が古く
    （「土台は本番 v3.6.6 と同一」等の失効した主張を含む）β表記も混在する
    ため、αの注意書きには引き継いでいない。原文は git 履歴
    （beta.42 のコミット `fd38e8b` の index.html）と beta.43 の実施
    レポートに保存されている。設計の正本は仕様 Wiki と案件メモ側にある。
- **beta**: タイトル・h1・buildVer は **β 印つき**、注意書き（検証済みの
  候補を試す場所である旨と、セーブが本番と分離されている旨）**あり**。
  警告帯とチートカードは空、extras は無し。
  - 当初（beta.43）は旧βスペースの無印看板をバイト抽出して正としていたが、
    2026-12-02 にβリポジトリの GitHub Pages が開設され、ページ内に β の
    印が何もないことが問題になったため、あけの指示で α と同じ構造の
    β 看板に改めた（βヘッダー便、報告書 beta-header-2026-12-02）。
  - `buildver.txt` の版数部分は、その時点のβブランチの GAME_VERSION に
    合わせて区間ごと作り直すこと（版数はラインではなく便に属する）。

## 切り替え手順

```
python3 set-line.py beta    # index.html / manifest.json / 00-line-header.js をβ用に
python3 export.py           # 書き出して確認
```

- `set-line.py` は GAME_VERSION には触らない。βブランチの初便で
  そのラインの版数体系に合わせて別途上げること。
- 切り替え後は必ず export して、タイトル・警告帯・注意書き・buildVer が
  対象ラインの部品どおりになっていることを目視＋検証ハーネスで確認する。

## 看板ではないもの（触らない）

- セーブキー等の識別子（`muse-clicker-beta-save-v1` など）に含まれる
  "beta" は、旧βスペースから続くセーブ系譜の互換識別子であり看板では
  ない。セーブ互換を壊すため改名しない。
- コードコメント中の `beta.NN` は便の履歴注記であり看板ではない。
- 設定タブ内の検証ツール（チートパネル）のラベル中の「β」は、
  ツール自体の出自表示として残置している（看板分離の対象外。
  気になる場合は別便で扱う）。
