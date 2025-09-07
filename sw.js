```javascript
--- START OF FILE calfnote-pwa/sw.js ---

const CACHE_NAME = 'calf-note-cache-v1';
const urlsToCache = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css', // cssディレクトリ内のファイルを指定
  './js/script.js',   // jsディレクトリ内のファイルを指定
  './icons/icon-192x192.png',
  './icons/icon-512x512.png',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.2/css/all.min.css'
];

// インストール時にキャッシュを作成する
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('Opened cache');
        return cache.addAll(urlsToCache);
      })
  );
});

// fetchイベントでキャッシュまたはネットワークからリソースを返す
self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request)
      .then((response) => {
        // キャッシュに存在すればそれを返す
        if (response) {
          return response;
        }

        // キャッシュになければネットワークにリクエスト
        return fetch(event.request).then(
          (response) => {
            // レスポンスが有効かチェック
            if (!response || response.status !== 200 || response.type !== 'basic') {
              return response;
            }

            // レスポンスをクローンして片方をキャッシュに保存
            const responseToCache = response.clone();
            caches.open(CACHE_NAME)
              .then((cache) => {
                cache.put(event.request, responseToCache);
              });

            return response;
          }
        );
      })
  );
});

// 古いキャッシュを削除する
self.addEventListener('activate', (event) => {
  const cacheWhitelist = [CACHE_NAME];
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheWhitelist.indexOf(cacheName) === -1) {
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
});
--- END OF FILE calfnote-pwa/sw.js ---
```