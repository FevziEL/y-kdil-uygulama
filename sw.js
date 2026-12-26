/* Çevrimdışı önbellek (yalnızca tarayıcı/PWA kullanımında; Android uygulamasında dosyalar zaten APK içindedir). */
const CACHE = "yokdil-v2.3.0";
const FILES = ["./", "index.html", "manifest.json", "css/style.css", "js/app.js", "js/store.js", "js/ui.js", "js/config.js", "js/validate.js",
  "js/data/vocab.js", "js/data/questions.js", "js/data/grammar.js", "js/data/packs.js", "js/data/anthology.js", "js/data/decks.js", "js/data/vault.js", "js/data/mocks.js", "js/data/changelog.js", "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;   // güncelleme/içerik istekleri önbelleğe girmez
  // önce ağ (güncel dosya), olmazsa önbellek
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(url.pathname, copy)); }
    return r;
  }).catch(() => caches.match(url.pathname).then((hit) => hit || (e.request.mode === "navigate" ? caches.match("index.html") : undefined))));
});
