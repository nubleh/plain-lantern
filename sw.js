const CACHE = 'indie-catalog-84cb66b9';
const MODULES_CACHE = 'indie-catalog-modules';
const FILES = ['./index.html', './sw.js', './manifest.json', './icon.png'];
const CURRENT_MODULES = ["shell.647e9c25.enc","crawl-log.01bcaec8.enc","store-history.38678264.enc","shop-00.3d632234.enc","shop-01.6c7b239b.enc","shop-02.aa164fcf.enc","shop-03.90e02894.enc","shop-04.7fa2ee30.enc","shop-05.bf79cfbe.enc","shop-06.8f94a95c.enc","shop-07.64c2a037.enc","shop-08.131fe0e6.enc","shop-09.3e1d5a5a.enc","shop-10.79e46c94.enc","shop-11.df11d0a8.enc","shop-12.8173abd6.enc","shop-13.478117b0.enc","shop-14.2939cf60.enc","shop-15.8baf3cbd.enc","shop-16.bbf3d194.enc","shop-17.25373a0c.enc","shop-18.42a639f4.enc","shop-19.e54b352a.enc","shop-20.30bf5a96.enc","shop-21.a1571c98.enc","shop-22.3c28165b.enc","shop-23.ee3b04c7.enc","shop-24.aac51bc3.enc","shop-25.8b90c496.enc","shop-26.d8cb733e.enc","shop-27.c35acd3c.enc","shop-28.08cab6f9.enc","shop-29.60a2c95b.enc","shop-30.d6bdedb1.enc","shop-31.120b210c.enc","shop-32.4296e8e4.enc","shop-33.aa5dc1f4.enc","shop-34.f6b8786b.enc","shop-35.2f0b3d32.enc","shop-36.9af2762b.enc","shop-37.431d219f.enc","shop-38.2c715c18.enc","shop-39.0dd34394.enc","shop-40.01f1ba98.enc","shop-41.c1408603.enc","shop-42.69f0ed3f.enc"];
function isModuleUrl(url) {
  return /\/(shell|crawl-log|store-history)\.[a-f0-9]+\.enc$/.test(url) || /\/shop-[^/]+\.[a-f0-9]+\.enc$/.test(url);
}
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  // A newer SW version can install+activate (skipWaiting/clients.claim make this happen fairly
  // eagerly) WHILE a page's own backgroundCheckForUpdate is mid-download, independent of and
  // unsynchronized with that in-page process — the browser's own SW update lifecycle doesn't know
  // or care what a page script is doing. Blindly evicting anything not in THIS deploy's own
  // CURRENT_MODULES would risk deleting files an in-flight, not-yet-committed update still
  // depends on for its fallback — leaving a client with neither the old (now partially deleted)
  // nor the new (not yet fully downloaded) complete file set. So eviction also reads
  // 'known-good-manifest.json' (the page's own deliberately-managed "last fully confirmed good"
  // pointer, written only on a fully successful update — see deploy-indie-catalog.js's own
  // writeKnownGoodManifest) and keeps every file IT references too, not just CURRENT_MODULES —
  // even if that means keeping an older deploy's files around a little longer than strictly
  // necessary. Those only become eligible for cleanup once a later activate finds a NEWER
  // known-good-manifest that has since superseded them.
  e.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== MODULES_CACHE).map(k => caches.delete(k)))),
    caches.open(MODULES_CACHE).then(cache => cache.match('known-good-manifest.json')
      .then(r => r ? r.json().catch(() => null) : null)
      .then(knownGood => {
        const keep = CURRENT_MODULES.slice();
        if (knownGood) {
          keep.push(knownGood.shell.file, knownGood.crawlLog.file, knownGood.storeHistory.file);
          (knownGood.shopFragments || []).forEach(f => keep.push(f.file));
        }
        return cache.keys().then(reqs => Promise.all(
          reqs.filter(r => !r.url.endsWith('known-good-manifest.json') && !keep.some(m => r.url.endsWith(m))).map(r => cache.delete(r))
        ));
      })),
  ]).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  // Cross-origin (every hotlinked shop product image) always passes straight through — never
  // captured into Cache Storage. See deploy-catalog.js's own fetch handler for the same rule and
  // why it matters (an unbounded permanent cache of third-party content nobody asked to keep).
  if (new URL(e.request.url).origin !== self.location.origin) {
    e.respondWith(fetch(e.request));
    return;
  }
  if (isModuleUrl(e.request.url)) {
    e.respondWith(caches.open(MODULES_CACHE).then(function(cache) {
      return cache.match(e.request).then(function(cached) {
        if (cached) return cached;
        return fetch(e.request).then(function(r) { cache.put(e.request, r.clone()); return r; });
      });
    }));
    return;
  }
  if (/\/build-manifest\.json$/.test(e.request.url)) {
    e.respondWith(caches.open(CACHE).then(function(cache) {
      return fetch(e.request).then(function(r) { cache.put(e.request, r.clone()); return r; })
        .catch(function() { return cache.match(e.request); });
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then(function(cache) {
    return cache.match(e.request).then(function(cached) {
      var network = fetch(e.request).then(function(r) { cache.put(e.request, r.clone()); return r; }).catch(function() { return cached; });
      return cached || network;
    });
  }));
});
