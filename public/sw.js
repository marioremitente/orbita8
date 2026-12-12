const CACHE_NAME = "orbita8-v1";

const PRECACHE_URLS = [
  "/",
  "/index.html",
  "/manifest.webmanifest",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-512-maskable.png",
];

const PRECACHE_SET = new Set(PRECACHE_URLS);

function esLlamadaFirebase(url) {
  const host = url.hostname.toLowerCase();
  const path = url.pathname;

  if (
    host === "firestore.googleapis.com" ||
    host === "identitytoolkit.googleapis.com" ||
    host === "securetoken.googleapis.com" ||
    host === "firebase.googleapis.com" ||
    host === "firebaseinstallations.googleapis.com" ||
    host === "firebaseremoteconfig.googleapis.com" ||
    host === "firebaselogging-pa.googleapis.com" ||
    host.endsWith(".googleapis.com") ||
    host === "apis.google.com" ||
    host === "accounts.google.com" ||
    host.endsWith(".firebaseio.com") ||
    host.endsWith(".firebaseapp.com") ||
    (host === "www.gstatic.com" && path.startsWith("/firebasejs/")) ||
    (host === "www.googletagmanager.com" && path.startsWith("/gtag/")) ||
    path.startsWith("/__/auth/") ||
    path.startsWith("/__/firebase/")
  ) {
    return true;
  }

  return false;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        PRECACHE_URLS.map(async (url) => {
          const resp = await fetch(url, { cache: "no-cache" });
          if (resp && resp.ok) {
            await cache.put(url, resp);
          }
        })
      );
    })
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

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);

  // Las llamadas a Firebase (Auth, Firestore y SDK) nunca pasan por la caché
  if (esLlamadaFirebase(url)) {
    return;
  }

  // Solo gestionar peticiones del mismo origen
  if (url.origin !== self.location.origin) {
    return;
  }

  // Caché primero para index.html, manifiesto e iconos precacheados
  if (
    (request.mode === "navigate" && url.pathname === "/") ||
    PRECACHE_SET.has(url.pathname)
  ) {
    const cacheKey = url.pathname === "/" ? "/index.html" : url.pathname;

    event.respondWith(
      caches.match(cacheKey).then((cached) => {
        if (cached) {
          return cached;
        }
        return fetch(request)
          .then((networkResp) => {
            if (networkResp && networkResp.ok) {
              const copy = networkResp.clone();
              caches
                .open(CACHE_NAME)
                .then((cache) => cache.put(cacheKey, copy))
                .catch(() => {});
            }
            return networkResp;
          })
          .catch(async () => {
            return (
              (await caches.match("/index.html")) ||
              (await caches.match("/")) ||
              Response.error()
            );
          });
      })
    );
    return;
  }

  // Red primero con respaldo en caché para el resto de recursos locales
  event.respondWith(
    fetch(request)
      .then((networkResp) => {
        if (networkResp && networkResp.ok) {
          const copy = networkResp.clone();
          caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(request, copy))
            .catch(() => {});
        }
        return networkResp;
      })
      .catch(() => caches.match(request))
  );
});
