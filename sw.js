/* Çevrimdışı önbellek (yalnızca tarayıcı/PWA kullanımında; Android uygulamasında dosyalar zaten APK içindedir). */
const CACHE = "yokdil-v1.0.0";
const FILES = ["./", "index.html", "manifest.json", "css/style.css", "js/app.js", "js/store.js", "js/config.js", "js/validate.js",
  "js/data/vocab.js", "js/data/questions.js", "js/data/grammar.js", "js/data/packs.js", "js/data/anthology.js", "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  // önce ağ (güncel içerik), olmazsa önbellek
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
