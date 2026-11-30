/* Service worker: guarda o app no aparelho para funcionar sem internet.
   - index.html: tenta a rede primeiro (pega atualizações), senão usa a cópia guardada.
   - demais arquivos: usa a cópia guardada e atualiza em segundo plano.
   - Supabase (dados da banda): nunca passa pelo cache. */
var PREFIXO = "q193|" + self.registration.scope + "|";
var VERSAO = PREFIXO + "v5";
var SONS = ["sons/baixo/28.mp3","sons/baixo/31.mp3","sons/baixo/34.mp3","sons/baixo/37.mp3","sons/baixo/40.mp3","sons/baixo/43.mp3","sons/baixo/46.mp3","sons/baixo/49.mp3","sons/baixo/52.mp3","sons/baixo/55.mp3","sons/baixo/58.mp3","sons/epiano/36.mp3","sons/epiano/39.mp3","sons/epiano/42.mp3","sons/epiano/45.mp3","sons/epiano/48.mp3","sons/epiano/51.mp3","sons/epiano/54.mp3","sons/epiano/57.mp3","sons/epiano/60.mp3","sons/epiano/63.mp3","sons/epiano/66.mp3","sons/epiano/69.mp3","sons/epiano/72.mp3","sons/epiano/75.mp3","sons/epiano/78.mp3","sons/epiano/81.mp3","sons/epiano/84.mp3","sons/epiano/87.mp3","sons/epiano/90.mp3","sons/epiano/93.mp3","sons/epiano/96.mp3","sons/guitarra/40.mp3","sons/guitarra/43.mp3","sons/guitarra/46.mp3","sons/guitarra/49.mp3","sons/guitarra/52.mp3","sons/guitarra/55.mp3","sons/guitarra/58.mp3","sons/guitarra/61.mp3","sons/guitarra/64.mp3","sons/guitarra/67.mp3","sons/guitarra/70.mp3","sons/guitarra/73.mp3","sons/guitarra/76.mp3","sons/guitarra/79.mp3","sons/guitarra/82.mp3","sons/nylon/40.mp3","sons/nylon/43.mp3","sons/nylon/46.mp3","sons/nylon/49.mp3","sons/nylon/52.mp3","sons/nylon/55.mp3","sons/nylon/58.mp3","sons/nylon/61.mp3","sons/nylon/64.mp3","sons/nylon/67.mp3","sons/nylon/70.mp3","sons/nylon/73.mp3","sons/nylon/76.mp3","sons/nylon/79.mp3","sons/nylon/82.mp3","sons/piano/36.mp3","sons/piano/39.mp3","sons/piano/42.mp3","sons/piano/45.mp3","sons/piano/48.mp3","sons/piano/51.mp3","sons/piano/54.mp3","sons/piano/57.mp3","sons/piano/60.mp3","sons/piano/63.mp3","sons/piano/66.mp3","sons/piano/69.mp3","sons/piano/72.mp3","sons/piano/75.mp3","sons/piano/78.mp3","sons/piano/81.mp3","sons/piano/84.mp3","sons/piano/87.mp3","sons/piano/90.mp3","sons/piano/93.mp3","sons/piano/96.mp3","sons/violao/40.mp3","sons/violao/43.mp3","sons/violao/46.mp3","sons/violao/49.mp3","sons/violao/52.mp3","sons/violao/55.mp3","sons/violao/58.mp3","sons/violao/61.mp3","sons/violao/64.mp3","sons/violao/67.mp3","sons/violao/70.mp3","sons/violao/73.mp3","sons/violao/76.mp3","sons/violao/79.mp3","sons/violao/82.mp3"];
var ARQUIVOS = [
  "./", "index.html", "manifest.webmanifest", "fonts/fonts.css",
  "fonts/archivo-latin-400-normal.woff2", "fonts/archivo-latin-600-normal.woff2", "fonts/archivo-latin-800-normal.woff2",
  "fonts/caveat-latin-600-normal.woff2", "fonts/caveat-latin-700-normal.woff2",
  "vendor/abcjs-basic-min.js", "vendor/html2canvas.min.js", "vendor/jspdf.umd.min.js",
  "vendor/jszip.min.js", "vendor/pdf.min.js", "vendor/pdf.worker.min.js",
  "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png"
].concat(SONS);

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSAO).then(function (c) { return c.addAll(ARQUIVOS.map(function (u) { return new Request(u, { cache: "reload" }); })); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) {
      return (k.indexOf(PREFIXO) === 0 && k !== VERSAO) || /^q193-v\d+$/.test(k); // só os caches deste app (e os antigos)
    }).map(function (k) { return caches.delete(k); }));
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
      fetch(req, { cache: "no-cache" }).then(function (r) {
        var copia = r.clone();
        caches.open(VERSAO).then(function (c) { c.put(req, copia); });
        return r;
      }).catch(function () {
        return caches.open(VERSAO).then(function (c) {
          return c.match(req, { ignoreSearch: true }).then(function (r) { return r || c.match("index.html"); }).then(function (r) { return r || c.match("./"); });
        });
      })
    );
    return;
  }
  e.respondWith(
    caches.open(VERSAO).then(function (c) { return c.match(req); }).then(function (guardado) {
      var rede = fetch(req).then(function (r) {
        if (r && r.ok) { var copia = r.clone(); caches.open(VERSAO).then(function (c) { c.put(req, copia); }); }
        return r;
      }).catch(function () { return guardado; });
      return guardado || rede;
    })
  );
});
