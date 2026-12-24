// Vidéo regardée volontairement pour gagner une voiture (AdMob, « avec récompense »). Éteint tant que PUB_BLOC n'est pas réglé.
// Le téléphone ne dit jamais « j'ai gagné » : Google prévient le serveur lui-même, par un appel signé.
// 1. la page demande un billet ; 2. le téléphone montre la vidéo avec ce billet ; 3. Google appelle /api/pub/ssv ; 4. la voiture s'ouvre.
import { createVerify, randomBytes } from 'node:crypto';
import { model, owned } from './public/voitures.js';
const KEYS = 'https://www.gstatic.com/admob/reward/verifier-keys.json', DAY = 86_400_000;
export const PER_DAY = 3;
export function pub({ block = process.env.PUB_BLOC, store, read, busy = () => false, tooMany = () => false, stale = () => {}, load = async () => (await fetch(KEYS, { signal: AbortSignal.timeout(6000) })).json(), now = Date.now } = {}) {
  let keys = new Map(), at = 0, tried = 0; const on = /^\d{4,20}$/.test(block ?? ''); // le numéro du bloc, ce qui suit la barre oblique
  async function key(id) {
    if (now() - at > DAY) keys = new Map(); // Google demande de ne pas garder ses clés plus de 24 h
    if (!keys.has(id) && now() - tried > 60_000) { tried = now(); const j = await load(); keys = new Map(j.keys.map(k => [String(k.keyId), k.pem])); at = now(); }
    return keys.get(id);
  }
  // La signature porte sur la requête jusqu'à « &signature= » exclu. L'outil de Google la lit décodée (« %20 » devient une espace) : on accepte les deux écritures.
  async function ssv(query) {
    const cut = query.indexOf('&signature='), q = new URLSearchParams(query), id = q.get('key_id'); if (cut < 0 || !/^\d{1,20}$/.test(id ?? '')) return 400;
    const pem = await key(id); if (!pem) return 503; // clé pas encore connue : Google rappellera
    let ok = false; try { const raw = query.slice(0, cut); ok = [raw, decodeURIComponent(raw)].some(x => createVerify('sha256').update(x).verify(pem, q.get('signature') ?? '', 'base64url')); } catch {} if (!ok) return 403;
    const tx = q.get('transaction_id') ?? '', ticket = q.get('custom_data') ?? '', when = Number(q.get('timestamp'));
    if (!ticket) return 200; // appel d'essai envoyé par la page d'AdMob
    if (q.get('ad_unit') !== block || !/^[\w-]{4,80}$/.test(tx) || !(Math.abs(now() - when) < DAY)) return 400;
    const s = await store(); if (!s) return 503;
    if (await s.reward(tx, ticket.slice(0, 60), when)) stale(); return 200; // déjà compté, trop tard, ou compte supprimé : rien de plus, mais Google n'a pas à insister
  }
  return { on, async serve(req, res, url, who) { // vrai si la demande était pour ici
    if (!url.pathname.startsWith('/api/pub/')) return false;
    const json = (n, b = {}) => { res.writeHead(n, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(b)); return true; };
    if (!on) return json(404); if (tooMany('pub' + who, 240)) return json(429, { why: 'slow' });
    try {
      if (url.pathname === '/api/pub/ssv' && req.method === 'GET') return json(await ssv(req.url.slice(req.url.indexOf('?') + 1)));
      if (url.pathname !== '/api/pub/billet' || req.method !== 'POST') return json(404);
      const s = await store(); if (!s) return json(503, { why: 'off' });
      const me = await s.who(/^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1]); if (!me) return json(401, { why: 'key' });
      const m = model(String((await read(req, 500)).model)); if (!m?.pubs) return json(400, { why: 'voiture' });
      if (busy(me.id)) return json(403, { why: 'route' }); // jamais pendant un trajet
      const g = await s.garage(me.id); if (owned(m.id, g)) return json(400, { why: 'deja' }); if (g.jour >= PER_DAY) return json(429, { why: 'demain' });
      const ticket = randomBytes(24).toString('base64url'); await s.ticket(ticket, me.id, m.id); return json(200, { billet: ticket });
    } catch (e) { console.error('pub', e.message); return json(typeof e.code === 'number' ? e.code : 503, { why: 'error' }); }
  } };
}
