/* Service Worker —— 让记账本秒开 + 离线可用
 *
 * v2 的策略变化：
 *   页面（HTML）改成「缓存优先 + 后台更新」(stale-while-revalidate)
 *     → 打开时立刻用本地缓存显示，不用等网络；同时后台去拉最新版，下次打开就是新的
 *   其他资源仍然是「缓存优先」
 *
 * 代价：改完代码后，第 1 次打开还是旧版，第 2 次打开才变新。
 *       换来的是每次启动都不用等网络 —— 对体验提升很明显。
 */
var CACHE = 'jizhang-v2';

var PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) { return c.addAll(PRECACHE); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;

  if (req.method !== 'GET') return;
  if (req.url.indexOf('http') !== 0) return;

  var isPage = req.mode === 'navigate' ||
               (req.headers.get('accept') || '').indexOf('text/html') > -1;

  e.respondWith(isPage ? pageStrategy(req) : assetStrategy(req));
});

/* 页面：有缓存就立刻给，同时后台更新 */
function pageStrategy(req) {
  return caches.open(CACHE).then(function (cache) {
    return cache.match(req).then(function (cached) {
      var fromNetwork = fetch(req).then(function (res) {
        if (res && res.status === 200) cache.put(req, res.clone());
        return res;
      }).catch(function () {
        return cached;
      });

      // 有缓存：马上返回，不阻塞；没有缓存：只能等网络
      return cached || fromNetwork;
    });
  });
}

/* 图标之类的静态资源：缓存优先 */
function assetStrategy(req) {
  return caches.match(req).then(function (hit) {
    if (hit) return hit;
    return fetch(req).then(function (res) {
      if (res && res.status === 200) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      return res;
    });
  });
}
