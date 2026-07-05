const CACHE_NAME = 'kimetsu-vn-cache-v1';
const ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './data/config.js',
  './data/script.js',
  './js/engine.js',
  './js/renderer.js',
  './js/audio.js',
  './js/save.js',
  './js/main.js',
  './manifest.json'
];

// 安装阶段：缓存核心资源
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

// 激活阶段：清理旧缓存
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) return caches.delete(key);
        })
      );
    })
  );
});

// 拦截请求：优先从缓存中读取，实现离线运行
self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request)
      .then((response) => response || fetch(event.request))
  );
});