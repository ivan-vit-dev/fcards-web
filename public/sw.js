// Fotbalové Kartičky — Service Worker
// Handles offline asset caching and FCM background notifications.
//
// IMPORTANT: Replace __FIREBASE_CONFIG__ values with your actual Firebase project config
// before deploying to production.

// Bump on every change of this file: activate() deletes caches with other names.
const CACHE_NAME = "fkarticky-v2";

// Static assets to pre-cache on install
const PRECACHE_URLS = [
  "/",
  "/cs",
  "/offline",
];

// ─── Lifecycle ────────────────────────────────────────────────────────────────

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(PRECACHE_URLS).catch(() => {})
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// ─── Fetch strategy: network-first for API, cache-first for static assets ─────

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Only our own GET requests. Everything cross-origin (Google sign-in helper on
  // apis.google.com, fonts, Firebase, Storage images…) must go straight to the network: if
  // this worker re-fetched it, the page's CSP connect-src (which also applies to the worker)
  // would block it — that broke Google sign-in once the worker was registered for everyone.
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/__/")
  ) {
    return;
  }

  // Cache-first for Next.js static chunks
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(request).then(
        (cached) => cached ?? fetch(request).then((resp) => {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put(request, clone));
          return resp;
        })
      )
    );
    return;
  }

  // Network-first for pages (fall back to cache if offline)
  event.respondWith(
    fetch(request)
      .then((resp) => {
        if (resp.ok && resp.type === "basic") {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put(request, clone));
        }
        return resp;
      })
      .catch(() =>
        caches.match(request).then(
          (cached) => cached ?? (request.mode === "navigate" ? caches.match("/offline") : undefined)
        )
      )
  );
});

// ─── FCM background push notifications ───────────────────────────────────────
// To enable Firebase Cloud Messaging background delivery, uncomment and configure:
//
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey:            "AIzaSyAI8NZSosZDvzQ6dLayPUXe4vlGga89UX0",
  authDomain:        "fcards-web.firebaseapp.com",
  projectId:         "fcards-web",
  storageBucket:     "fcards-web.firebasestorage.app",
  messagingSenderId: "751396747782",
  appId:             "1:751396747782:web:1106a75f98dca0e8c62187",
});

const messaging = firebase.messaging();
// Our pushes carry a `notification` payload, which the FCM SDK displays by itself (and opens
// fcmOptions.link on click). Only data-only messages need drawing here — drawing the others
// too would show every notification twice.
messaging.onBackgroundMessage((payload) => {
  if (payload.notification) return;
  const data = payload.data ?? {};
  self.registration.showNotification(data.title ?? "Fotbalové Kartičky", {
    body: data.body,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-96.png",
    data,
  });
});

// Clicks on notifications drawn above: open the app on the notification's page.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url ?? "/cs";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const existing = list.find((c) => c.url.startsWith(self.location.origin));
      if (existing) return existing.navigate(url).then((c) => (c ?? existing).focus());
      return clients.openWindow(url);
    })
  );
});
