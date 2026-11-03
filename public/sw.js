const CACHE_NAME = "fagram-shell-v2";
const APP_SHELL_URL = new URL("/", self.location.origin).href;
const PRECACHE_URLS = [
  APP_SHELL_URL,
  new URL("/manifest.webmanifest", self.location.origin).href,
  new URL("/fagram-logo.png", self.location.origin).href,
  new URL("/fagram-icon-192.png", self.location.origin).href,
  new URL("/fagram-icon-512.png", self.location.origin).href,
  new URL("/fagram-icon-maskable-512.png", self.location.origin).href,
  new URL("/apple-touch-icon.png", self.location.origin).href,
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((cacheName) => cacheName.startsWith("fagram-shell-") && cacheName !== CACHE_NAME)
            .map((cacheName) => caches.delete(cacheName)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (/^\/(?:api|auth|rest|storage|functions)(?:\/|$)/.test(url.pathname)) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(APP_SHELL_URL, response.clone());
          }
          return response;
        })
        .catch(async () => (await caches.match(APP_SHELL_URL)) ?? new Response("Offline", { status: 503 })),
    );
    return;
  }

  const isStaticAsset = url.pathname.startsWith("/assets/") || /\.(?:png|jpe?g|svg|ico|webp|woff2?)$/i.test(url.pathname);
  if (!isStaticAsset) return;

  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse) return cachedResponse;

      return fetch(request).then(async (response) => {
        if (response.ok && response.type === "basic") {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }
        return response;
      });
    }).catch(() => new Response("Offline", { status: 503 })),
  );
});
