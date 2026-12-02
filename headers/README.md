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
| `PWA-TAGS` | PWA 参照タグ一式（全ライン共通の相対パス参照。静的ファイル側がライン別） | `pwa.html` |
| `ALPHA-WARNING` | 警告帯（αのみ。βは空） | `warning.html` |
| `LINE-BANNER` | 注意書きボックス（αのみ。βは無し） | `banner.html` |
| `LINE-H1` | `<h1>` 行（ライン印つき） | `h1.txt` |
| `LINE-BUILDVER` | 設定画面のバージョン表記行 | `buildver.txt` |
| `ALPHA-CHEAT` | 設定タブのチートカード（αのみ。βは空） | `cheat-card.html` |

- 部品ファイルの中身は「BEGIN 行の直後から END 行の直前まで」のバイト列
  そのもの（インデント・末尾改行を含む）。空の部品は 0 バイト。
- ライン印の JS 定義は `src/js/00-line-header.js` の `LINE_MARK` が唯一の
  定義場所で、部品は `line.js`（ファイル丸ごと）。設定画面の表記は
  `LINE_MARK` から組み立てる（βは印なし＝現行βスペースの表記と一致）。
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

## セーブキーのライン別分離（alpha.88）

看板ではないが、ラインごとに切り替わるものとして `line.js` に
`LINE_KEY_PREFIX` と `LINE_ID` を持つ（`set-line.py` がファイル丸ごと
差し替えるため、追加の仕組みは不要だった）。

- キー本体は `src/js/01-prelude.js` が接頭辞から組み立てる:
  `SAVE_KEY = LINE_KEY_PREFIX + "save-v1"`、蜂／果実／鳥のバックアップ、
  前世代（save-prev-v1）、退避（save-raw-v1）、コスト計測フラグ
  （cost-measure）、定義スナップショット（defs-v1、37）、コスト計測の
  スクラッチキー（38）、発掘の既読マーカー（digseen-v1、29）も同じ方式。
- 接頭辞: alpha = `muse-clicker-line-alpha-`、beta =
  `muse-clicker-line-beta-`、**prod = `muse-clicker-beta-`（凍結）**。
  prod の組み立て結果は分離前の共有キーとバイト単位で一致する
  （既存プレイヤーのセーブ互換が絶対条件。この接頭辞は変更しない）。
- 分離の理由: GitHub Pages の3ラインは同一オリジン
  （crowake.github.io）を共有し、localStorage はパスで分かれないため、
  共有キーのままだと3ラインが同じセーブを読み書きしてしまう
  （スペース版は別オリジンなので無事だった）。
- 移行: α／β の初回起動時だけ、旧キー（prod の接頭辞の一式）に
  セーブがあれば自ラインのキーへ一度だけコピーする
  （`migrateLegacyLineKeys`、07-save-load.js）。旧キーは読み取りのみで
  削除・上書きしない。マーカーキー（接頭辞 + `migrated-v1`）で
  一度だけを保証し、ハードリセット後も復活しない。本番は接頭辞が
  旧キーと同一のため移行自体が走らない。
- 書き出しファイル名もラインと版数を入れる形に変更
  （`muse-clicker-<LINE_ID>-save-<GAME_VERSION>-<日時>.txt`、35-save-ui.js）。
  読み込みは中身だけを見るため旧名のファイルもそのまま読める。
- `assets/debug.html` のキー定数はリポジトリの現行ラインに合わせて
  同期する（従来の EXPECTED_VERSION 同期と同じ扱い）。デバッグページ
  専用キー（debug-enabled／debug-probe／cost-history）は本体と
  一致させる必要がないため共有のまま据え置く。
- αチート専用キー `muse-clicker-beta-cheat-v1` は α 専用ファイル内の
  閉じた状態保存であり、他ラインのビルドにファイル自体が含まれない
  ため分離対象外（従来どおり据え置き）。

## ラインごとの正

- **alpha**: このリポジトリの現行ライン。タイトル・h1・buildVer は α 印。
  警告帯（未公開内容を含む旨）と注意書き（開発の最前線であること、
  セーブが本番と分離されていること）を出す。
  - 旧βスペース時代の開発メモ（原初の設計確定分）は、内容が古く
    （「土台は本番 v3.6.6 と同一」等の失効した主張を含む）β表記も混在する
    ため、αの注意書きには引き継いでいない。原文は git 履歴
    （beta.42 のコミット `fd38e8b` の index.html）と beta.43 の実施
    レポートに保存されている。設計の正本は仕様 Wiki と案件メモ側にある。
- **beta**: 現行βスペース（無印アーティファクト、v3.10.0）の看板が正。
  タイトル・h1・buildVer は**無印**、警告帯・注意書きは**無し**。
  部品は同スペースの index.html からバイト抽出した。
  - `buildver.txt` の版数部分（v3.10.0）は部品作成時点のβの現行値。
    βブランチを作る便では、その便の GAME_VERSION に合わせて
    区間ごと作り直すこと（版数はラインではなく便に属する）。
- **prod**: 本番（GitHub Pages）の看板。ブランディングは beta と同じ
  無印（title／h1 は beta と同一バイト、警告帯・注意書き・
  チートカードは空。`line.js` は LINE_ID／LINE_KEY_PREFIX の値が
  beta と異なる——前節参照）で、看板上の違いは `PWA-TAGS` 区間だけ：マニフェスト参照・
  theme-color・apple-touch-icon・web-app-capable・Service Worker
  登録スニペットが入る。静的ファイル本体（manifest.webmanifest／
  sw.js／icons）はリポジトリ直下の `pwa/` に正を置き、本番リポジトリ
  へコピーして置く。
- **alpha／beta の PWA**（2026-12-02、α／βが GitHub Pages 配信になった
  ため追加）: `PWA-TAGS` のタグ自体は全ライン同一バイト（相対パス参照）
  で、ライン差は静的ファイル側にある。正は `pwa/alpha/` と `pwa/beta/`
  （manifest の名前が「…クリッカー α／β」、アイコンはライン色の枠＋
  グリフバッジつき、sw.js は本番と同一の素通し）。各ラインのリポジトリ
  直下には、そのラインの `manifest.webmanifest`／`sw.js`／`icons/` を
  コピーして置く。**β昇格の際はルートの静的ファイルも β のものへ
  差し替えること**（αリポジトリのルートには α の静的ファイルが置かれる）。
  - 本番リリースは、次回から beta ラインではなく prod ラインで
    ビルドする（`set-line.py prod` → 版数の3点同期 → `export.py
    --prod`）。`buildver.txt` の版数部分は部品作成時点の本番現行値
    （v3.11.2）で、リリース便がその便の版数に合わせて作り直す。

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

- セーブキー等の識別子に含まれる "beta" は、旧βスペースから続く
  セーブ系譜の互換識別子であり看板ではない。alpha.88 でキーは
  ライン別に分離されたが、**本番のキー文字列は互換のため従来どおり
  （`muse-clicker-beta-save-v1` 等）で固定**であり、改名しない
  （分離の方式は前節「セーブキーのライン別分離」参照）。
- コードコメント中の `beta.NN` は便の履歴注記であり看板ではない。
- 設定タブ内の検証ツール（チートパネル）のラベル中の「β」は、
  ツール自体の出自表示として残置している（看板分離の対象外。
  気になる場合は別便で扱う）。
