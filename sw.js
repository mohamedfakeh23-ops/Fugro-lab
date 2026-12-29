/* Keeps the app opening with no internet, and always tries the network first for the app itself,
   so a new upload shows up on the next open instead of a stale copy.
   v3: the earlier version had a broken "fresh" test (an escaped backslash), so every file was
   served cache-first and the home-screen icon never picked up a new build. */
const V = 'mc-v3';
const CORE = [
    './', './index.html', './app.js', './app.css', './manifest.webmanifest', './mixes.json',
    './favicon-32.png', './icon-192.png', './icon-512.png', './apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(V).then((c) => c.addAll(CORE)).catch(() => undefined).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
    e.waitUntil(caches.keys()
        .then((keys) => Promise.all(keys.filter((k) => k !== V).map((k) => caches.delete(k))))
        .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;   // the relay and anything else goes straight out

    const isNavigation = req.mode === 'navigate';
    const fresh = isNavigation || /\.(html|js|css|json|webmanifest)$/.test(url.pathname) || url.pathname.endsWith('/');
    if (fresh) {
        // network first: a new build lands on the next open, the cache is only the offline fallback
        e.respondWith(
            fetch(req, { cache: 'no-store' }).then((res) => {
                const copy = res.clone();
                caches.open(V).then((c) => c.put(req, copy)).catch(() => undefined);
                return res;
            }).catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
        );
    } else {
        e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
            const copy = res.clone();
            caches.open(V).then((c) => c.put(req, copy)).catch(() => undefined);
            return res;
        })));
    }
});
