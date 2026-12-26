// Ouvre l'application même sans réseau. Le serveur répond : c'est sa version. Il se tait une seconde : la copie gardée, complète et vérifiée. Jamais un mélange des deux.
// VERSION, FILES et PICS sont remplis par le serveur (coquille.js) : rien à changer ici à la main.
const { version: VERSION, files: FILES, pics: PICS } = /*COQUILLE*/{ version: '', files: [], pics: [] };
const NAME = 'version-' + VERSION, KEEP = 'fixe', PATIENCE = 900, PRINTS = new Map(FILES);
const home = new URL('./', location.href).href, short = u => (u.origin + u.pathname === home ? './' : (u.origin + u.pathname).slice(home.length));
const print = async r => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('');
// Tout ou rien : un fichier manquant, ou d'une autre version (mise en ligne en cours), et cette copie n'existe pas ; on réessaiera.
async function install() {
  const olds = (await caches.keys()).filter(n => n.startsWith('version-') && n !== NAME), c = await caches.open(NAME);
  try {
    await Promise.all(FILES.map(async ([u, p]) => {
      for (const n of olds) { const r = await (await caches.open(n)).match(u); if (r && await print(r.clone()) === p) return c.put(u, r); } // inchangé : rien à télécharger
      const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok || await print(r.clone()) !== p) throw new Error('copie : ' + u);
      await c.put(u, r);
    }));
  } catch (e) { await caches.delete(NAME); throw e; }
  const k = await caches.open(KEEP); await Promise.allSettled(PICS.map(async u => (await k.match(u)) || k.add(u)));
}
self.addEventListener('install', e => e.waitUntil(install()));
// La page prévient quand elle a fini de charger : changer de copie avant lui donnerait des fichiers de deux versions.
self.addEventListener('message', e => { if (e.data === 'prêt') self.skipWaiting(); });
// Une image a changé de numéro : l'ancienne s'en va.
async function tidy() { const k = await caches.open(KEEP), path = u => u.split('?')[0]; for (const q of await k.keys()) { const u = q.url.slice(home.length); if ((!PICS.includes(u) && PICS.some(x => path(x) === path(u))) || /^voix\/\w+\.(mp3|json)\?/.test(u)) await k.delete(q); } } // les anciennes voix, 11 Mo d'un bloc, ne servent plus
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== NAME && n !== KEEP).map(n => caches.delete(n)))).then(tidy).then(() => self.clients.claim())));

const pages = new Map(); let latest; // page -> vrai si elle vit de la copie, faux si elle vit du réseau
async function open(e) {
  const copy = async () => (await caches.open(NAME)).match('./'), mode = m => { latest = m; if (e.resultingClientId) pages.set(e.resultingClientId, m); if (pages.size > 20) pages.delete(pages.keys().next().value); };
  const app = ['./', 'index.html'].includes(short(new URL(e.request.url))), net = fetch(e.request), slow = Symbol(); let r;
  net.catch(() => {});
  if (!app) { mode(false); return net; } // règles, confidentialité, suppression : la vraie page ou rien
  try { r = await Promise.race([net, new Promise(ok => setTimeout(ok, PATIENCE, slow))]); } catch { r = null; }
  if (new URL(e.request.url).searchParams.has('copie')) { const kept = await copy(); if (kept) { mode(true); return kept; } } // vieux.js : la page d'avant n'a pas pu se charger en entier
  if (r && r !== slow && r.status < 400) { mode(app && r.headers.get('x-version') === VERSION); return r; } // même version que la copie : la suite vient du téléphone, sans attendre
  const kept = await copy(); if (kept) { mode(true); return kept; }
  mode(false); return r && r !== slow ? r : net;
}
async function asset(e, u) {
  const mine = pages.get(e.clientId) ?? latest, hit = mine !== false && PRINTS.has(u) && await (await caches.open(NAME)).match(u);
  if (mine && hit) return hit;
  return hit ? fetch(e.request).catch(() => hit) : fetch(e.request); // page déjà ouverte avant cette copie : le réseau, sinon la copie
}
// Une adresse avec ?v= ne change jamais : gardée d'une version à l'autre, l'ancien numéro part quand le nouveau arrive.
async function fixed(e, u) {
  const k = await caches.open(KEEP), hit = await k.match(e.request); if (hit) return hit;
  const r = await fetch(e.request);
  if (r.status === 200) { const copy = r.clone(); e.waitUntil((async () => { for (const old of await k.keys(e.request, { ignoreSearch: true })) await k.delete(old); await k.put(e.request, copy); })().catch(() => {})); }
  return r;
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || e.request.headers.has('range')) return;
  if (e.request.mode === 'navigate') return void e.respondWith(open(e));
  e.respondWith(u.searchParams.has('v') ? fixed(e, u) : asset(e, short(u)));
});
