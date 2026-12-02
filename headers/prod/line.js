"use strict";
  /* ===== LINE-HEADER (ライン別ヘッダー: ライン印とキー接頭辞の定義) =====
     タイトル・見出し・設定画面のバージョン表記に付くライン印は、
     このファイルの LINE_MARK が唯一の定義場所。
     あわせて、セーブ関連 localStorage キーの接頭辞 LINE_KEY_PREFIX と
     ライン識別子 LINE_ID（書き出しファイル名用）もここで定義する。
     キー本体は 01-prelude.js が LINE_KEY_PREFIX から組み立てる
     （alpha.88 のライン別キー分離。GitHub Pages のように複数ラインが
     同一オリジンを共有する置き場でも、ラインごとにセーブが分かれる）。
     本番の接頭辞は分離前の共有キーそのもの（'muse-clicker-beta-'）に
     固定する：組み立てたキー文字列が従来とバイト単位で一致し、
     既存プレイヤーのセーブがそのまま読めることが絶対条件のため、
     この値だけは将来も変更しない。
     ラインの切り替えは set-line.py が headers/<line>/line.js で
     このファイルごと差し替える（ファイル自体は全ライン共通で存在し、
     中身の印だけがラインごとに違う）。 */
  var LINE_MARK = '';
  var LINE_ID = 'prod';
  var LINE_KEY_PREFIX = 'muse-clicker-beta-';
