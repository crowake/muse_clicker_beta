/* 森のミューズ クリッカー — Service Worker（素通し型）
   目的は PWA のインストール条件を満たすことだけであり、何も
   キャッシュしない。全リクエストをネットワークへそのまま通す
   ため、この SW が原因で古い版のゲームが残ることはない。
   オフライン起動は v1 では保証しない（通信できない場合は通常の
   ブラウザと同じく読み込みに失敗する）。

   skipWaiting / clients.claim を有効にしている理由：キャッシュを
   持たないので、新しい SW が即時有効化されても古い内容が配信
   される余地がない。sw.js 自体を将来差し替えたときに、全タブを
   閉じるまで旧 SW が残り続ける事態を避けるため即時引き継ぐ。 */
self.addEventListener('install', function () {
  self.skipWaiting();
});
self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', function (event) {
  event.respondWith(fetch(event.request));
});
