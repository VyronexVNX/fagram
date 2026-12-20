const CACHE_NAME = "fagram-shell-v3";
const APP_SHELL_URL = new URL("/", self.location.origin).href;
const PRECACHE_URLS = [
  APP_SHELL_URL,
  new URL("/manifest.webmanifest", self.location.origin).href,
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

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data?.json() ?? {};
  } catch {
    payload = { body: event.data?.text() ?? "You have a new message." };
  }

  const title = typeof payload.title === "string" ? payload.title.slice(0, 80) : "Fagram";
  const body = typeof payload.body === "string" ? payload.body.slice(0, 160) : "You have a new message.";
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: "/fagram-icon-192.png",
    badge: "/fagram-icon-192.png",
    tag: `fagram:${String(payload.peerId ?? "messages").slice(0, 64)}`,
    data: { url: "/" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const appWindow = windows.find((client) => new URL(client.url).origin === self.location.origin);
    if (appWindow) {
      await appWindow.focus();
      return;
    }
    await self.clients.openWindow(new URL("/", self.location.origin).href);
  })());
});

self.addEventListener("pushsubscriptionchange", (event) => {
  const subscription = event.newSubscription;
  if (!subscription) return;
  event.waitUntil(fetch("/api/telegram-push", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "register", subscription: subscription.toJSON() }),
  }));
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

  // Build output is content-hashed, so it can be served straight from cache.
  if (url.pathname.startsWith("/assets/")) {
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
    return;
  }

  // Icons and images keep stable file names: serve the cached copy immediately
  // and refresh it in the background so a brand update lands on the next load.
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cachedResponse = await cache.match(request);
      const networkResponse = fetch(request)
        .then((response) => {
          if (response.ok && response.type === "basic") void cache.put(request, response.clone()).catch(() => undefined);
          return response;
        })
        .catch(() => undefined);

      if (cachedResponse) return cachedResponse;

      const response = await networkResponse;
      return response ?? new Response("Offline", { status: 503 });
    }),
  );
});
