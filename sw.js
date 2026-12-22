// Newest version when online, last saved version when offline.
const C = 'selah', FILES = ['./', 'index.html', 'style.css', 'music.js', 'engine.js', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];
addEventListener('install', e => { skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(FILES))); });
addEventListener('activate', e => e.waitUntil(clients.claim()));
addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(C), k = new AbortController(), t = setTimeout(() => k.abort(), 4000);
    try { const r = await fetch(e.request.url, { cache: 'no-cache', signal: k.signal }); if (r.ok) c.put(e.request.url, r.clone()); return r; }
    catch { return (await c.match(e.request, { ignoreSearch: true })) || (await c.match('index.html')); } finally { clearTimeout(t); }
  })());
});
