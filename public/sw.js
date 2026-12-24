// Ouvre l'application même avec un réseau faible. Toujours la version du serveur d'abord ; la copie ne sert que si le réseau ne répond pas.
const NAME = 'gps-14', SHELL = ['./', 'app.css', 'app.js', 'vendor/fonts/fonts.css', 'vendor/maplibre-gl.css', 'vendor/maplibre-gl.js', 'img/decor.webp?v=1'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(NAME).then(c => Promise.allSettled(SHELL.map(u => c.add(u))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || e.request.headers.has('range')) return;
  const keep = r => { if (r.ok && r.status === 200) { const copy = r.clone(); caches.open(NAME).then(c => c.put(e.request, copy)).catch(() => {}); } return r; };
  // Une adresse avec ?v= ne change jamais : la copie suffit.
  if (u.searchParams.has('v')) return void e.respondWith(caches.match(e.request).then(hit => hit ?? fetch(e.request).then(keep)));
  e.respondWith(fetch(e.request).then(keep).catch(async err => (await caches.match(e.request, { ignoreSearch: e.request.mode === 'navigate' })) ?? (e.request.mode === 'navigate' ? caches.match('./') : Promise.reject(err))));
});
