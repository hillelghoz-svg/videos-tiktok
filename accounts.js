import { enter, own } from './acces.js';
import { routes } from './respect.js';
// Comptes par internet : profil, amis, messages, classement. L'identité est une clé secrète gardée par le téléphone.
export const body = (req, max) => new Promise((ok, no) => {
  let s = '', n = 0;
  req.on('data', d => { n += d.length; if (n > max) { no(Object.assign(new Error('trop gros'), { code: 413 })); s = ''; } else s += d.toString('latin1'); });
  req.on('end', () => { try { const v = JSON.parse(Buffer.from(s, 'latin1').toString('utf8') || '{}'); ok(v && typeof v === 'object' ? v : {}); } catch { no(Object.assign(new Error('illisible'), { code: 400 })); } });
  req.on('error', no);
});
export function accounts(store, tooMany, gone = () => {}, changed = async () => {}, convoi = { live: () => true, leads: () => false, start: () => ({ why: 'groupe' }) }) {
  // Le groupe d'une sortie a pu disparaître : son code ne mène plus à rien, l'organisateur peut en relancer un.
  const view = (o, id) => { if (!o?.code || convoi.live(o.code, id)) return o; const { code, ...rest } = o; return { ...rest, closed: true }; };
  const DAY = 86_400_000;
  // L'appli demande son compte toutes les 25 s. Tant que personne n'écrit rien, la réponse ne change pas : la base peut dormir.
  const fresh = new Map(); let turn = 0; const stale = () => { turn++; fresh.clear(); };
  const serve = async (req, res, url, who) => {
    const path = url.pathname, m = req.method;
    const json = (n, b) => { res.writeHead(n, { ...(n === 413 && { connection: 'close' }), 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(b)); };
    try {
      const s = await store(); if (!s) return json(503, { why: 'off' });
      if (m === 'GET' && path.startsWith('/api/photo/')) {
        const p = await s.photo(path.slice(11)); if (!p) return json(404, {});
        return void res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=604800, immutable' }).end(p);
      }
      if (tooMany('@' + who, 240)) return json(429, { why: 'slow' });
      if (m !== 'GET' || path === '/api/talk') { stale(); res.on('finish', stale); }
      if (path === '/api/account' && m === 'POST') { if (tooMany('=' + who, 30) || tooMany('=j' + who, 400, DAY)) return json(429, { why: 'slow' }); return json(200, await s.create(await body(req, 2000))); }
      if (path === '/api/account/entrer' && m === 'POST') return await enter({ s, b: await body(req, 1000), who, json, slow: tooMany });
      // Une invitation se lit avec son seul lien, sans créer de compte.
      const key = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
      if (path === '/api/outing' && m === 'GET') { const me = key && (await s.who(key))?.id, o = await s.outing((url.searchParams.get('id') ?? '').slice(0, 40), me); return o ? json(200, view(o, me)) : json(404, { why: 'sortie' }); }
      const had = path === '/api/me' && m === 'GET' && fresh.get(key); if (had && Date.now() - had.at < 600_000) return json(200, had.r);
      const now = turn, me = await s.who(key);
      if (!me) { if (tooMany('!' + who, 60)) return json(429, { why: 'slow' }); return json(401, { why: 'key' }); }
      const { id, ...open } = me;
      if (path === '/api/me/acces') return await own({ s, id, key, method: m, body: n => body(req, n), json, slow: tooMany });
      if (path === '/api/me/copie' && m === 'GET') { if (tooMany('c' + id, 5, DAY / 24)) return json(429, { why: 'slow' }); return json(200, await s.copy(id)); }
      if (path === '/api/me') {
        if (m === 'GET') { const r = { me: open, fresh: await s.fresh(id), garage: await s.garage(id), login: await s.login(id) }; if (now === turn) { if (fresh.size > 5000) fresh.clear(); fresh.set(key, { at: Date.now(), r }); } return json(200, r); }
        if (m === 'DELETE') { await s.erase(id); gone(id); return json(200, {}); }
        if (m === 'POST') { if (tooMany('%' + id, 60, DAY / 24)) return json(429, { why: 'slow' }); const r = await s.update(id, await body(req, 70_000)); if (!r) return json(400, { why: 'photo' }); delete r.id; return json(200, { me: r }); }
      }
      if (await routes({ s, id, me, path, method: m, body: n => body(req, n), json, slow: tooMany, changed })) return;
      if (path === '/api/ranking' && m === 'GET') return json(200, await s.ranking(id));
      if (path === '/api/friends') {
        if (m === 'GET') return json(200, await s.friends(id));
        if (m === 'POST') {
          const b = await body(req, 500);
          if (b.what) { const ok = await s.answer(id, String(b.code), b.what === 'yes' ? 'yes' : 'no'); if (ok && b.what !== 'yes') await changed(id, await s.idOf(String(b.code)), true); return json(200, { ok }); }
          if (tooMany('&' + id, 15)) return json(429, { why: 'slow' });
          return json(200, { why: await s.ask(id, b.code) });
        }
      }
      if (path === '/api/outings') {
        if (m === 'GET') return json(200, (await s.outings(id)).map(o => view(o, id)));
        if (m === 'POST') {
          if (tooMany('o' + id, 30)) return json(429, { why: 'slow' });
          const b = await body(req, 2000), o = String(b.id ?? '').slice(0, 40), r = b.what === 'plan' ? await s.plan(id, b) : b.what === 'come' ? await s.come(id, o, b.answer, b.slots) : b.what === 'go' ? await s.go(id, o, b.go) : b.what === 'start' ? await convoi.start(s, id, o, String(b.code ?? '')) : await s.host(id, o, b, convoi.leads, (code, who) => convoi.out?.(code, who, id));
          return json(!r ? 404 : r.why ? 400 : 200, view(r, id) ?? {});
        }
      }
      if (path === '/api/talk') {
        if (m === 'GET') { const l = await s.talk(id, url.searchParams.get('with') ?? '', Math.min(1e15, Math.max(0, Math.floor(Number(url.searchParams.get('after')) || 0))), Math.min(1e15, Math.max(1, Math.floor(Number(url.searchParams.get('before')) || 1e15)))); return l ? json(200, l) : json(403, { why: 'friend' }); }
        if (m === 'POST') { if (tooMany('#' + id, 30)) return json(429, { why: 'slow' }); const b = await body(req, 4000), n = await s.write(id, String(b.with), b.text); return n === 'slow' ? json(429, { why: 'slow' }) : n ? json(200, n) : json(403, { why: 'friend' }); }
      }
      json(404, {});
    } catch (e) { if (!e.code || e.code > 499 || typeof e.code === 'string') console.error('compte', e.message); if (!res.headersSent) json(typeof e.code === 'number' ? e.code : 500, { why: 'error' }); }
  };
  return Object.assign(serve, { stale });
}
