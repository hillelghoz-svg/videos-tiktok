// Page des visites : elle s'ouvre tout de suite, même quand le serveur dort. Il répond en moins d'une seconde : c'est sa version. Sinon la copie, et le réseau la remplace dès qu'il arrive.
const NAME = 'visites', PATIENCE = 900, FILES = ['visites', 'visites.js', 'visites.webmanifest', 'pages.css', 'vendor/fonts/fonts.css', 'visites-192.png?v=1'];
const ours = r => r.ok && r.headers.has('permissions-policy'); // l'hébergeur met sa propre page d'attente à notre place pendant le réveil : on n'en veut ni à l'écran, ni dans la copie
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(NAME).then(c => Promise.all(FILES.map(async u => { const r = await fetch(u, { cache: 'no-cache' }); if (!ours(r)) throw new Error('copie : ' + u); await c.put(u, r); })))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
async function serve(e) {
  const c = await caches.open(NAME), kept = await c.match(e.request);
  const net = fetch(e.request).then(async r => { if (ours(r)) await c.put(e.request, r.clone()); return r; }); if (!kept) return net;
  e.waitUntil(net.catch(() => {})); const r = await Promise.race([net.catch(() => null), new Promise(ok => setTimeout(ok, PATIENCE, null))]);
  return r && (ours(r) || r.status === 404) ? r : kept;
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (e.request.mode === 'navigate' && !/^\/visites(\.html)?$/.test(u.pathname)) return;
  e.respondWith(serve(e));
});
