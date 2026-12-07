// Offline-Unterstützung für die Definitionen-App (geschützt mit Cloudflare Access).
// Zuerst Netz (für Updates), sonst gespeicherte Version. Ist die Anmeldung abgelaufen,
// startet die App trotzdem aus dem Speicher; die Seite zeigt dann einen Hinweis zum Neu-Anmelden.
const CACHE = "definitionen-v2";
const ASSETS = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function timeout(ms) { return new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms)); }

function fromCache(req) {
  return caches.match(req, { ignoreSearch: true })
    .then((hit) => hit || (req.mode === "navigate" ? caches.match("index.html") : null));
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Direkt ans Netz (nicht abfangen): Anmelde-Seiten von Cloudflare, gezieltes Neu-Anmelden, Abfrage neuer Definitionen
  if (url.pathname.startsWith("/cdn-cgi/") || url.searchParams.has("anmelden") || url.searchParams.has("online")) return;
  e.respondWith(
    Promise.race([fetch(req), timeout(4000)])
      .then((res) => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res; }
        // Umleitung zur Anmeldung (abgelaufen) oder Seite nicht erreichbar: gespeicherte Version nutzen
        return fromCache(req).then((hit) => hit || res);
      })
      .catch(() => fromCache(req).then((hit) => hit || Response.error()))
  );
});
