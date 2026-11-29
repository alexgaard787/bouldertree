/* Offline support for the regional beta site. Plain words: after one visit, the help information,
 * meeting list and pages still open with no signal. It caches only this site's own files; it never
 * contacts any other server and stores nothing about the visitor. */
var CACHE = "bt-beta-v2-314047";
var FILES = ["index.html","meetings/index.html","newcomers/index.html","service/index.html","areas/index.html","areas/austin-central-texas/index.html","areas/buda-kyle/index.html","areas/san-marcos/index.html","areas/lockhart/index.html","areas/san-antonio/index.html","areas/houston/index.html","areas/dfw/index.html","areas/el-paso/index.html","groups/bottom-line-club-101/index.html","council/index.html","disclaimers/index.html","privacy/index.html","accessibility/index.html","contribute/index.html","events/index.html","events/caws-2027-world-convention/index.html","events/2027-southwest-regional-convention/index.html","404.html","meetings.json","manifest.webmanifest","assets/site.css","assets/app.js","assets/preview.js","assets/icon.svg","assets/fonts/open-sans-latin-400-normal.woff2","assets/fonts/open-sans-latin-700-normal.woff2"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  // Network first (fresh meeting info), cache as fallback when offline.
  e.respondWith(fetch(e.request).then(function (res) {
    var copy = res.clone();
    if (res.ok) caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
    return res;
  }).catch(function () {
    return caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
      return hit || caches.match(new URL("index.html", self.registration.scope).href);
    });
  }));
});
