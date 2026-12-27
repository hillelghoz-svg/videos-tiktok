import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { startServer } from '../server.js';
// Identifiant et mot de passe, avec SQLite en mémoire et avec un vrai moteur Postgres.
const bases = { sqlite: async () => undefined, postgres: async () => { const p = new PGlite(); return { all: async (q, v) => (await p.query(q, v)).rows, close: () => p.close() }; } };
for (const [kind, make] of Object.entries(bases)) {
  const run = (name, f) => test(`${kind} : ${name}`, async () => {
    const db = await make(), s = await startServer({ base: null, db });
    const api = async (path, key, body, method = body ? 'POST' : 'GET') => { const r = await fetch(`http://localhost:${s.port}/api/${path}`, { method, headers: { ...(key && { authorization: 'Bearer ' + key }) }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
    try { await f(api, async name => (await api('account', null, { name, skin: 3 })).body, db); } finally { s.close(); await db?.close(); }
  });
  const PASS = 'Virée à 4 !', enter = (api, login, pass) => api('account/entrer', null, { login, pass });
  run('sauvegarder, retrouver ailleurs, deux téléphones ensemble', async (api, sign, db) => {
    const a = await sign('Ana'), b = await sign('Bob'); assert.equal((await api('me', a.key)).body.login, null);
    for (const [login, pass, why] of [['a', PASS, 'identifiant'], ['ana belle', PASS, 'identifiant'], ['ana06', 'court', 'court'], ['ana06', '12345678', 'facile'], ['anabelle06', 'ANABELLE06', 'facile']]) assert.equal((await api('me/acces', a.key, { login, pass })).body.why, why);
    assert.equal((await api('me/acces', null, { login: 'ana06', pass: PASS })).status, 401);
    const r = await api('me/acces', a.key, { login: 'Élodie.06', pass: PASS }); assert.deepEqual(r, { status: 200, body: { login: 'elodie.06' } }); assert.equal((await api('me', a.key)).body.login, 'elodie.06');
    assert.equal((await api('me/acces', b.key, { login: 'ELODIE.06', pass: PASS })).body.why, 'pris');
    const wrong = await enter(api, 'elodie.06', 'autre chose'), none = await enter(api, 'inconnu', PASS); assert.deepEqual(wrong, { status: 401, body: { why: 'refus' } }); assert.deepEqual(none, wrong, 'rien ne dit si l’identifiant existe');
    const n = await enter(api, ' élodie.06 ', PASS); assert.equal(n.status, 200); assert.notEqual(n.body.key, a.key); assert.equal(n.body.me.code, a.me.code); assert.ok(!('id' in n.body.me));
    assert.equal((await api('me', a.key)).status, 200, 'l’ancien téléphone reste connecté'); await api('me', n.body.key, { name: 'Anaïs' }); assert.equal((await api('me', a.key)).body.me.name, 'Anaïs');
    if (db) { const [l] = await db.all('SELECT * FROM logins'); assert.ok(!JSON.stringify(l).includes(PASS)); assert.match(l.pass, /^s1\$/); }
    const copy = (await api('me/copie', a.key)).body; assert.equal(copy.profil.identifiant, 'elodie.06'); assert.ok(!JSON.stringify(copy).includes('s1$'));
  });
  run('changer le mot de passe déconnecte les autres ; partir ; supprimer', async (api, sign) => {
    const a = await sign('Ana'); assert.equal((await api('me/acces', a.key, null, 'DELETE')).body.why, 'sauver'); assert.equal((await api('me', a.key)).status, 200, 'sans mot de passe, on ne part pas');
    await api('me/acces', a.key, { login: 'ana06', pass: PASS }); const b = (await enter(api, 'ana06', PASS)).body, c = (await enter(api, 'ana06', PASS)).body;
    assert.equal((await api('me/acces', b.key, { pass: 'Nouveau départ' })).status, 200); assert.equal((await api('me', b.key)).status, 200); assert.equal((await api('me', a.key)).status, 401); assert.equal((await api('me', c.key)).status, 401);
    assert.equal((await enter(api, 'ana06', PASS)).status, 401); const d = (await enter(api, 'ana06', 'Nouveau départ')).body; assert.equal(d.me.code, a.me.code);
    assert.equal((await api('me/acces', d.key, null, 'DELETE')).status, 200); assert.equal((await api('me', d.key)).status, 401); assert.equal((await api('me', b.key)).status, 200);
    await api('me', b.key, null, 'DELETE'); assert.equal((await api('me', b.key)).status, 401); assert.equal((await enter(api, 'ana06', 'Nouveau départ')).status, 401);
    const z = await sign('Zoé'); assert.equal((await api('me/acces', z.key, { login: 'ana06', pass: PASS })).status, 200, 'l’identifiant redevient libre');
  });
  run('partir du premier téléphone, puis revenir', async (api, sign) => {
    const a = await sign('Ana'); await api('me/acces', a.key, { login: 'ana06', pass: PASS }); assert.equal((await api('me/acces', a.key, null, 'DELETE')).status, 200); assert.equal((await api('me', a.key)).status, 401); assert.equal((await enter(api, 'ana06', PASS)).body.me.code, a.me.code);
  });
  run('essais répétés : arrêtés', async (api, sign) => {
    const a = await sign('Ana'); await api('me/acces', a.key, { login: 'ana06', pass: PASS }); let last; for (let i = 0; i < 31; i++) last = await enter(api, 'ana06', 'faux mot ' + i); assert.deepEqual(last, { status: 429, body: { why: 'essais' } }); assert.equal((await enter(api, 'ana06', PASS)).status, 429); assert.equal((await api('me', a.key)).status, 200);
  });
}
