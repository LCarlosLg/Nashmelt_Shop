/* Service worker de Nashmelt: permite instalar la tienda como app y abrirla aunque no haya conexión.
   - NUNCA guarda respuestas de /api/ (catálogo, sesión, carrito): son datos privados de cada usuaria.
   - Archivos de la tienda (HTML, CSS, JS): primero la red (para ver siempre la versión nueva) y, sin internet, la copia guardada.
   - Fotos: primero la copia guardada (cargan al instante) y se renuevan en segundo plano.
   Para forzar que todos descarguen de nuevo los archivos, cambia el número de VERSION. */
const VERSION = "nm-v1";
const STATIC = VERSION + "-static";
const IMGS = VERSION + "-img";
const MAX_IMGS = 150;
const PRECACHE = ["/", "/css/styles.css", "/css/admin.css", "/img/logo-sm.png", "/img/logo.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(STATIC).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function trim(cache, max) {
  const keys = await cache.keys();
  if (keys.length > max) await Promise.all(keys.slice(0, keys.length - max).map((k) => cache.delete(k)));
}

self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;     // otros sitios (Google, fuentes) y envíos: no se tocan
  if (url.pathname.startsWith("/api/")) return;                            // datos privados: siempre directo al servidor

  if (url.pathname.startsWith("/img/")) {                                  // fotos: copia guardada primero
    e.respondWith(
      caches.open(IMGS).then(async (cache) => {
        const hit = await cache.match(req);
        const net = fetch(req).then((r) => { if (r.ok) { cache.put(req, r.clone()); trim(cache, MAX_IMGS); } return r; }).catch(() => hit);
        return hit || net;
      })
    );
    return;
  }

  e.respondWith(                                                           // HTML / CSS / JS: red primero
    fetch(req)
      .then((r) => { if (r.ok) { const copy = r.clone(); caches.open(STATIC).then((c) => c.put(req, copy)); } return r; })
      .catch(() => caches.match(req).then((hit) => hit || (req.mode === "navigate" ? caches.match("/") : Response.error())))
  );
});