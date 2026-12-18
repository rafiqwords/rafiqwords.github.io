const CACHE_NAME = 'rafiq-words-v2';
const PAGE_URL = '/';
const EXTRA_ASSETS = ['/manifest.json', '/icon-192.png', '/icon-512.png'];

async function fetchClean(url) {
  const res = await fetch(url, { cache: 'no-store', redirect: 'follow' });
  if (!res || !res.ok) return null;
  const buf = await res.arrayBuffer();
  return new Response(buf, {
    status: 200,
    statusText: 'OK',
    headers: res.headers
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const home = await fetchClean(PAGE_URL).catch(() => null);
      if (home) await cache.put(PAGE_URL, home);
      await Promise.all(
        EXTRA_ASSETS.map(async (url) => {
          const asset = await fetchClean(url).catch(() => null);
          if (asset) await cache.put(url, asset);
        })
      );
    })()
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;

  // نسيب ملفات التوثيق زي assetlinks.json تعدي مباشرة بدون كاش
  if (reqUrl.pathname.startsWith('/.well-known/')) return;

  // نطبق قاعدة الصفحة الرئيسية على / أو /index.html فقط
  const isHomeNav =
    (event.request.mode === 'navigate' || event.request.destination === 'document') &&
    (reqUrl.pathname === '/' || reqUrl.pathname === '/index.html');

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);

      if (isHomeNav) {
        const cached = await cache.match(PAGE_URL);
        const networkPromise = fetchClean(PAGE_URL)
          .then(async (fresh) => {
            if (fresh) {
              await cache.put(PAGE_URL, fresh.clone());
              return fresh;
            }
            return null;
          })
          .catch(() => null);

        event.waitUntil(networkPromise);

        const timeout = new Promise((r) => setTimeout(() => r(null), 2500));
        const fresh = await Promise.race([networkPromise, timeout]);

        if (fresh) return fresh;
        if (cached) return cached;

        const fallback = await networkPromise;
        return fallback || new Response('افتح التطبيق بالإنترنت أول مرة فقط لحفظه على جهازك.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }

      const cachedAsset = await cache.match(event.request);
      const netAsset = fetchClean(event.request.url)
        .then(async (res) => {
          if (res) await cache.put(event.request, res.clone());
          return res;
        })
        .catch(() => null);

      event.waitUntil(netAsset);
      return cachedAsset || (await netAsset);
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SYNC_NOW') {
    event.waitUntil(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const fresh = await fetchClean(PAGE_URL).catch(() => null);
        if (fresh) await cache.put(PAGE_URL, fresh);
      })()
    );
  }
});
