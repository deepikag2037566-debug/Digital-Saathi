/* CONNECT – service worker for the installable, offline-capable app shell.
   Lessons, quizzes and progress work offline. YouTube tutorials still need a
   connection, so the player itself is never cached here. */

const CACHE = "connect-shell-v35";

// Every file the app needs to start without a connection.
const SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./assets/styles.css",
  "./assets/data.js",
  "./assets/data-extra.js",
  "./assets/data-kn.js",
  "./assets/i18n-data.js",
  "./assets/i18n-extra.js",
  "./assets/speech.js",
  "./assets/videos.js",
  "./assets/tutorials-data.js",
  "./assets/app.js",
  "./assets/app2.js",
  "./assets/auth.js",
  "./assets/assistant.js",
  "./assets/pwa.js",
  "./assets/images/hero.jpg",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/icon-maskable-512.png",
  "./assets/icons/apple-touch-icon.png",
];

// Tutorial posters. Without them the video cards show empty picture areas
// when a page is opened from the cache before the network answers.
const POSTERS = [
  "m1v1", "m1v2", "m1v3", "m1v4", "m1v5", "m1v6", "m1v7", "m1v8",
  "m2v1", "m2v2", "m2v3", "m2v4", "m2v5", "m2v6", "m2v7", "m2v8", "m2v9",
  "m3v1", "m3v2", "m3v3", "m3v4", "m3v5", "m3v6", "m3v7",
  "m4v1", "m4v2", "m4v3", "m4v4", "m4v5", "m4v6", "m4v7",
  "m5v1", "m5v2", "m5v3", "m5v4", "m5v5", "m5v6", "m5v7",
].map((id) => `./assets/tutorials/${id}.jpg`);

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // Cache each file separately so one missing file cannot fail the install.
      await Promise.all(SHELL.concat(POSTERS).map((url) => cache.add(url).catch(() => {})));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
      await self.clients.claim();
    })()
  );
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) await cache.put(request, response.clone());
    return response;
  } catch (err) {
    const hit =
      (await cache.match(request)) ||
      (await cache.match("./index.html")) ||
      (await cache.match("./"));
    if (hit) return hit;
    return new Response("You are offline and this page is not saved yet.", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  const fresh = fetch(request)
    .then(async (response) => {
      // A 206 partial response (audio and video seeking) cannot be cached.
      if (response && response.ok && response.status === 200) {
        try { await cache.put(request, response.clone()); } catch (err) {}
      }
      return response;
    })
    .catch(() => null);
  if (cached) {
    fresh.catch(() => {});
    return cached;
  }
  const response = await fresh;
  return response || new Response("", { status: 504 });
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  let url;
  try {
    url = new URL(request.url);
  } catch (err) {
    return;
  }
  if (url.origin !== self.location.origin) return;
  // The browser manages the service worker file itself.
  if (url.pathname.endsWith("/sw.js")) return;
  // Speech audio is generated fresh for the chosen language; never cache it.
  if (url.pathname.startsWith("/api/")) return;
  // Let the browser fetch media ranges directly so audio and video can seek.
  if (request.headers.has("range")) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request));
    return;
  }
  event.respondWith(staleWhileRevalidate(request));
});
