// Service Worker do Wordie — funciona offline (inclusive palavras.txt) e em subpasta do GitHub Pages.
const CACHE = 'wordie-v5';
const ASSETS = [
    'index.html',
    'pag2.html',
    'style.css',
    'stats.js',
    'duel.js',
    'game.js',
    'palavras.txt',
    'manifest.json',
    'icons/icon.svg',
    'icons/icon-192.png',
    'icons/icon-512.png',
    'icons/icon-maskable-512.png',
    'icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE);
        const urls = ASSETS.map((p) => new URL(p, self.registration.scope).href);
        await cache.addAll(urls);
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
        await self.clients.claim();
    })());
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;

    // Ignora query string (?s=4&t=180&c=ABCD) e resolve "/" como "/index.html"
    const keyUrl = new URL(req.url);
    keyUrl.search = '';
    keyUrl.hash = '';
    if (keyUrl.pathname.endsWith('/')) keyUrl.pathname += 'index.html';
    const key = keyUrl.href;

    event.respondWith((async () => {
        const cache = await caches.open(CACHE);
        const cached = await cache.match(key);
        const revalidate = fetch(key)
            .then((res) => {
                if (res && res.ok) cache.put(key, res.clone());
                return res;
            })
            .catch(() => null);

        if (cached) {
            event.waitUntil(revalidate);
            return cached;
        }
        return (await revalidate) || Response.error();
    })());
});


