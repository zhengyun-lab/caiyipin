/* 菜一品 Service Worker
   策略：导航请求 network-first（2.5s 超时回退缓存），静态资源 cache-first + 后台更新。
   因为全部代码都在 index.html 里，导航必须优先取网络，否则发版后长期吃旧版。
   发版时只改下面的 VERSION。 */
var VERSION = '1.0.0';
var CACHE = 'caiyipin-' + VERSION;
var SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon-180.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return c.addAll(SHELL).catch(function () { });
    }).then(function () { return self.skipWaiting(); })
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

self.addEventListener('message', function (e) {
  if (e.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith((async function () {
      try {
        var fresh = await Promise.race([
          fetch(req, { cache: 'no-store' }),
          new Promise(function (_, rej) { setTimeout(function () { rej(new Error('timeout')); }, 2500); })
        ]);
        if (fresh && fresh.ok) {
          var c = await caches.open(CACHE);
          c.put('./index.html', fresh.clone()).catch(function () { });
        }
        return fresh;
      } catch (err) {
        var hit = await caches.match('./index.html');
        return hit || Response.error();
      }
    })());
    return;
  }

  e.respondWith((async function () {
    var cached = await caches.match(req);
    var net = fetch(req).then(function (res) {
      if (res && res.ok) {
        caches.open(CACHE).then(function (c) { c.put(req, res.clone()); }).catch(function () { });
      }
      return res;
    }).catch(function () { return null; });
    if (cached) { net; return cached; }
    var r = await net;
    return r || Response.error();
  })());
});
