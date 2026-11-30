/* Service worker: guarda o app no aparelho para funcionar sem internet.
   - index.html: tenta a rede primeiro (pega atualizações), senão usa a cópia guardada.
   - demais arquivos: usa a cópia guardada e atualiza em segundo plano.
   - Supabase (dados da banda): nunca passa pelo cache. */
var VERSAO = "q193-v1";
var ARQUIVOS = [
  "./", "index.html", "manifest.webmanifest", "fonts/fonts.css",
  "fonts/archivo-latin-400-normal.woff2", "fonts/archivo-latin-600-normal.woff2", "fonts/archivo-latin-800-normal.woff2",
  "fonts/caveat-latin-600-normal.woff2", "fonts/caveat-latin-700-normal.woff2",
  "vendor/abcjs-basic-min.js", "vendor/html2canvas.min.js", "vendor/jspdf.umd.min.js",
  "vendor/jszip.min.js", "vendor/pdf.min.js", "vendor/pdf.worker.min.js",
  "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSAO).then(function (c) { return c.addAll(ARQUIVOS); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== VERSAO; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase e externos: direto na rede
  if (url.pathname.indexOf("/rest/v1/") > -1 || url.pathname.indexOf("/auth/v1/") > -1) return;

  var ehPagina = req.mode === "navigate" || url.pathname.endsWith("/") || url.pathname.endsWith("index.html");
  if (ehPagina) {
    e.respondWith(
      fetch(req).then(function (r) {
        var copia = r.clone();
        caches.open(VERSAO).then(function (c) { c.put("index.html", copia); });
        return r;
      }).catch(function () {
        return caches.match("index.html").then(function (r) { return r || caches.match("./"); });
      })
    );
    return;
  }
  e.respondWith(
    caches.match(req).then(function (guardado) {
      var rede = fetch(req).then(function (r) {
        if (r && r.ok) { var copia = r.clone(); caches.open(VERSAO).then(function (c) { c.put(req, copia); }); }
        return r;
      }).catch(function () { return guardado; });
      return guardado || rede;
    })
  );
});
