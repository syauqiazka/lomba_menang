/**
 * ResQMap Strictly Safe Public-Only Service Worker
 *
 * Security & privacy invariants:
 * 1. NEVER caches non-GET requests (POST/PUT/PATCH/DELETE mutations).
 * 2. NEVER caches authenticated, evidence, moderation, or verifier endpoints/routes.
 * 3. NEVER caches `?scope=mine` personal submission feeds or requests carrying Authorization.
 * 4. Only caches immutable public static bundles and selected public navigation shells.
 */

const CACHE_VERSION = "resqmap-public-v1";
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const PUBLIC_SHELL_CACHE = `${CACHE_VERSION}-pages`;

const PRECACHE_URLS = [
  "/",
  "/peta",
  "/kebutuhan",
  "/kejadian",
  "/community",
  "/metodologi",
  "/sumber",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

const PRIVATE_OR_SENSITIVE_PREFIXES = [
  "/api/auth",
  "/api/aid/verify",
  "/api/aid/evidence",
  "/api/community/evidence",
  "/api/community/moderation",
  "/api/agent",
  "/api/mcp",
  "/verifikasi",
  "/akun",
  "/login",
  "/register",
  "/community/moderation",
];

const PUBLIC_NAV_PREFIXES = [
  "/",
  "/peta",
  "/kejadian",
  "/kebutuhan",
  "/community",
  "/metodologi",
  "/sumber",
  "/bantu",
  "/kasus",
  "/tren",
  "/asisten",
];

function isSensitiveOrPrivateRequest(request, url) {
  if (request.method !== "GET") return true;
  if (url.origin !== self.location.origin) return true;
  if (request.headers && request.headers.has("Authorization")) return true;
  if (url.search && url.search.includes("scope=mine")) return true;

  return PRIVATE_OR_SENSITIVE_PREFIXES.some(
    (prefix) => url.pathname === prefix || url.pathname.startsWith(`${prefix}/`)
  );
}

function isImmutableStaticAsset(pathname) {
  return (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/icons/") ||
    pathname.startsWith("/images/") ||
    pathname === "/favicon.ico" ||
    pathname === "/geo/provinces.geojson"
  );
}

function isPublicNavigablePath(pathname) {
  if (pathname === "/") return true;
  return PUBLIC_NAV_PREFIXES.some(
    (prefix) => prefix !== "/" && (pathname === prefix || pathname.startsWith(`${prefix}/`))
  );
}

function buildOfflineHtml() {
  return new Response(
    `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
  <title>ResQMap — Mode Offline</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f3f6f8; color: #0f3548; margin: 0; padding: 24px; display: flex; min-height: 100vh; align-items: center; justify-content: center; }
    main { max-width: 440px; background: #faf9f6; border: 1px solid rgba(15,53,72,0.16); border-radius: 20px; padding: 28px; box-shadow: 0 12px 32px rgba(15,53,72,0.08); }
    h1 { font-size: 1.25rem; margin: 0 0 10px; }
    p { font-size: 0.94rem; line-height: 1.55; color: #36505e; margin: 0 0 18px; }
    a, button { display: inline-block; background: #0f3548; color: #faf9f6; border: 0; border-radius: 9999px; padding: 10px 18px; font-size: 0.875rem; font-weight: 600; text-decoration: none; cursor: pointer; }
  </style>
</head>
<body>
  <main>
    <h1>Anda sedang offline</h1>
    <p>Halaman ini belum tersimpan di cache publik perangkat Anda. Sambungkan kembali koneksi internet untuk memuat data kebencanaan terbaru, bukti verifikasi, atau mengirim laporan.</p>
    <button type="button" onclick="window.location.reload()">Coba Muat Ulang</button>
  </main>
</body>
</html>`,
    {
      status: 503,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    }
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PUBLIC_SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { credentials: "omit" })).catch(() => undefined)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== STATIC_CACHE && k !== PUBLIC_SHELL_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Hard security guard: never intercept mutations or authenticated/evidence paths
  if (isSensitiveOrPrivateRequest(request, url)) {
    return;
  }

  // Immutable static assets: cache-first
  if (isImmutableStaticAsset(url.pathname)) {
    event.respondWith(
      caches.open(STATIC_CACHE).then((cache) =>
        cache.match(request).then((cached) => {
          if (cached) return cached;
          return fetch(request).then((res) => {
            if (res && res.ok && res.type === "basic") {
              cache.put(request, res.clone());
            }
            return res;
          });
        })
      )
    );
    return;
  }

  // Public page navigations: network-first with cache fallback & honest offline screen
  if (request.mode === "navigate" && isPublicNavigablePath(url.pathname)) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res && res.ok && res.type === "basic") {
            const copy = res.clone();
            caches.open(PUBLIC_SHELL_CACHE).then((cache) => cache.put(request, copy));
          }
          return res;
        })
        .catch(() =>
          caches
            .open(PUBLIC_SHELL_CACHE)
            .then((cache) => cache.match(request))
            .then((cached) => cached || buildOfflineHtml())
        )
    );
  }
});
