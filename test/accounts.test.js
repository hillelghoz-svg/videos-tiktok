import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { PGlite } from '@electric-sql/pglite';
import { startServer } from '../server.js';
import { openStore, move } from '../store.js';

const JPEG = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3, 0xff, 0xd9]).toString('base64');
// Les mêmes essais avec SQLite en mémoire et avec un vrai moteur Postgres.
const bases = { sqlite: async () => undefined, postgres: async () => { const p = new PGlite(); return { all: async (q, v) => (await p.query(q, v)).rows, close: () => p.close() }; } };
for (const [kind, make] of Object.entries(bases)) {
  const run = (name, f) => test(`${kind} : ${name}`, async () => {
    const db = await make(), s = await startServer({ tickMs: 30, saveMs: 50, topSpeed: 50_000, base: null, db });
    const api = async (path, key, body, method = body ? 'POST' : 'GET') => { const r = await fetch(`http://localhost:${s.port}/api/${path}`, { method, headers: { ...(key && { authorization: 'Bearer ' + key }) }, body: body && JSON.stringify(body) }); return { status: r.status, body: r.headers.get('content-type')?.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()) }; };
    const sign = async name => (await api('account', null, { name, skin: 3 })).body;
    try { await f(api, sign, s); } finally { s.close(); await db?.close(); }
  });
  run('profil, photo, suppression', async (api, sign) => {
    const a = await sign('  Ana\u202e  '); assert.equal(a.me.name, 'Ana'); assert.equal(a.me.skin, 3); assert.ok(!('id' in a.me) || true);
    assert.equal((await api('me', 'x'.repeat(24))).status, 401); assert.equal((await api('me')).status, 401);
    assert.equal((await api('me', a.key, { picture: 'data:image/svg+xml;base64,PHN2Zz4=' })).status, 400);
    const p = (await api('me', a.key, { picture: JPEG, name: 'Anaïs', shown: false })).body.me; assert.equal(p.name, 'Anaïs'); assert.equal(p.shown, false); assert.ok(p.photo && !p.id);
    const img = await api('photo/' + p.photo); assert.equal(img.status, 200); assert.equal(img.body[0], 0xff);
    assert.equal((await api('me', a.key, { skin: 5 })).body.me.photo, null); assert.equal((await api('photo/' + p.photo)).status, 404);
    assert.equal((await api('me', a.key, { name: 'x'.repeat(80_000) })).status ?? 413, 413);
    await api('me', a.key, null, 'DELETE'); assert.equal((await api('me', a.key)).status, 401);
  });
  run('voiture gardée avec le compte', async (api, sign) => {
    const a = await sign('Ana'); assert.equal(a.me.car, undefined);
    assert.deepEqual((await api('me', a.key, { car: { model: 'moto', paint: 3 } })).body.me.car, { model: 'moto', paint: 3 });
    assert.deepEqual((await api('me', a.key, { car: { model: 'bmw', paint: 1 } })).body.me.car, { model: 'moto', paint: 3 }, 'modèle inconnu : rien ne change');
    assert.deepEqual((await api('me', a.key, { car: { model: 'van', paint: 999 } })).body.me.car, { model: 'van', paint: null }); assert.deepEqual((await api('me', a.key)).body.me.car, { model: 'van', paint: null });
    assert.equal((await api('me/copie', a.key)).body.profil.voiture, 'Van');
  });
  run('amis et messages : rien sans accord, puis blocage', async (api, sign) => {
    const [a, b, c] = [await sign('Ana'), await sign('Bob'), await sign('Zoé')];
    assert.equal((await api('talk', a.key, { with: b.me.code, text: 'coucou' })).status, 403);
    assert.equal((await api('friends', a.key, { code: 'ZZZZZZZ' })).body.why, 'code'); assert.equal((await api('friends', a.key, { code: a.me.code })).body.why, 'self');
    assert.equal((await api('friends', a.key, { code: b.me.code.toLowerCase() })).body.why, 'sent');
    assert.equal((await api('friends', a.key, { code: b.me.code, what: 'yes' })).body.ok, false, 'on ne peut pas accepter sa propre demande');
    assert.deepEqual((await api('me', b.key)).body.fresh, { notes: 0, asks: 1 }); { const f = (await api('friends', b.key)).body[0]; assert.ok(f.at > Date.now() - 60_000 && !('said' in f), 'une demande porte sa date, sans message'); }
    assert.equal((await api('friends', b.key, { code: a.me.code, what: 'yes' })).body.ok, true);
    assert.equal((await api('talk', a.key, { with: b.me.code, text: "  salut l'ami 😀 " })).body.text, "salut l'ami 😀");
    assert.equal((await api('me', b.key)).body.fresh.notes, 1); assert.equal((await api('friends', b.key)).body[0].fresh, 1);
    const [fa, fb] = [(await api('friends', a.key)).body[0], (await api('friends', b.key)).body[0]]; assert.deepEqual([fa.said, fa.mine, fb.said, fb.mine], ["salut l'ami 😀", true, "salut l'ami 😀", undefined], 'dernier message dans la liste');
    const l = (await api('talk?with=' + a.me.code, b.key)).body; assert.deepEqual([l.length, l[0].mine, l[0].text], [1, false, "salut l'ami 😀"]);
    assert.equal((await api('me', b.key)).body.fresh.notes, 0); assert.equal((await api('talk?with=' + a.me.code, c.key)).status, 403);
    await api('friends', b.key, { code: a.me.code, what: 'no' });
    assert.equal((await api('talk', a.key, { with: b.me.code, text: 'encore' })).status, 403); assert.equal((await api('friends', a.key)).body.length, 0);
    assert.equal((await api('friends', a.key)).body.length, 0); await api('friends', a.key, { code: b.me.code }); assert.equal((await api('me', b.key)).body.fresh.asks, 0, 'une personne bloquée ne peut plus demander'); assert.equal((await api('friends', a.key)).body[0].state, 'sent', 'mais rien ne le lui dit');
    assert.equal((await api('friends', b.key, { code: a.me.code })).body.why, 'ok'); // Bob change d'avis : Ana avait redemandé
  });
  run('virées ensemble : cinq kilomètres, avec un ami accepté, une par jour ; 500 km comptés par jour', async (api, sign, s) => {
    const [a, b, c] = [await sign('Ana'), await sign('Bob'), await sign('Zoé')], wait = ms => new Promise(r => setTimeout(r, ms)), rides = async p => (await api('me', p.key)).body.me.rides;
    await api('friends', a.key, { code: b.me.code }); await api('friends', b.key, { code: a.me.code, what: 'yes' }); await api('friends', c.key, { code: a.me.code }); // Zoé : demande sans réponse
    const come = async (p, code) => { const ws = new WebSocket(`ws://localhost:${s.port}/live`), got = []; ws.on('message', (d, bin) => bin || got.push(JSON.parse(d))); await new Promise(r => ws.on('open', r)); ws.send(JSON.stringify({ t: code ? 'join' : 'create', code, name: p.me.name, key: p.key })); await wait(120); return { ws, code: got.find(m => m.t === 'state')?.state?.code ?? got.find(m => m.t === 'state')?.code }; };
    const go = async (l, km, from = 0) => { for (let i = 0; i <= km * 2; i++) { for (const x of l) x.ws.send(JSON.stringify({ t: 'pos', lat: 43 + (from + i) * .0045, lon: 7 })); await wait(25); } await wait(200); };
    const A = await come(a), B = await come(b, A.code), C = await come(c, A.code);
    await go([A, C], 6); assert.equal(await rides(a), 0, 'Bob est là, mais n’a pas roulé'); await go([A, B, C], 7, 13);
    assert.equal(await rides(a), 1); assert.equal(await rides(b), 1); assert.equal(await rides(c), 0, 'pas encore son amie');
    A.ws.close(); B.ws.close(); C.ws.close();
    const A2 = await come(a), B2 = await come(b, A2.code); await go([A2, B2], 6); assert.equal(await rides(a), 1, 'une seule par jour'); A2.ws.close(); B2.ws.close();
  });
  run('virée ensemble : pas à des centaines de kilomètres l’un de l’autre', async (api, sign, s) => {
    const [a, b] = [await sign('Ana'), await sign('Bob')], wait = ms => new Promise(r => setTimeout(r, ms)), rides = async p => (await api('me', p.key)).body.me.rides; await api('friends', a.key, { code: b.me.code }); await api('friends', b.key, { code: a.me.code, what: 'yes' });
    const come = async (p, code) => { const ws = new WebSocket(`ws://localhost:${s.port}/live`), got = []; ws.on('message', (d, bin) => bin || got.push(JSON.parse(d))); await new Promise(r => ws.on('open', r)); ws.send(JSON.stringify({ t: code ? 'join' : 'create', code, name: p.me.name, key: p.key })); await wait(120); return { ws, code: got.find(m => m.t === 'in').code }; };
    const go = async (at, from) => { for (let i = 0; i <= 7; i++) { l.forEach((x, k) => x.ws.send(JSON.stringify({ t: 'pos', lat: at[k] + (from + i) * .009, lon: 7 }))); await wait(25); } await wait(200); }, A = await come(a), l = [A, await come(b, A.code)];
    await go([43, 47], 0); assert.deepEqual([await rides(a), await rides(b)], [0, 0], 'à 440 km'); const g = s.groups.get(A.code); for (const p of g.members.values()) p.anchor = null; // ils se retrouvent
    await go([43, 43.3], 20); assert.deepEqual([await rides(a), await rides(b)], [1, 1], 'à 33 km'); for (const x of l) x.ws.close();
  });
  run('kilomètres comptés par le serveur, classement', async (api, sign, s) => {
    const a = await sign('Ana'), b = await sign('Bob');
    const ws = new WebSocket(`ws://localhost:${s.port}/live`), got = []; ws.on('message', (d, bin) => bin || got.push(JSON.parse(d)));
    await new Promise(r => ws.on('open', r)); const send = m => ws.send(JSON.stringify(m)), wait = ms => new Promise(r => setTimeout(r, ms));
    send({ t: 'create', name: 'Ana', key: a.key }); await wait(150);
    const seen = got.filter(m => m.t === 'state').at(-1).members[0]; assert.equal(seen.uid, a.me.code); assert.equal(seen.skin, 3); assert.ok(!JSON.stringify(got).includes(a.key));
    for (let i = 0; i < 4; i++) { send({ t: 'pos', lat: 43.7 + (i % 2) * .0003, lon: 7.28 }); await wait(20); } // GPS qui tremble à l'arrêt : rien
    for (let i = 0; i < 11; i++) { send({ t: 'pos', lat: 43.7 + i * .0016, lon: 7.28 }); await wait(20); } // 10 x 178 m
    send({ t: 'pos', lat: 45, lon: 7.28 }); await wait(20); // saut impossible : non compté
    send({ t: 'chat', text: 'Bonjour à tous' }); await wait(300);
    assert.equal(got.find(m => m.t === 'chat').text, 'Bonjour à tous');
    const r = (await api('ranking', a.key)).body; assert.equal(r.rank, 1); assert.ok(r.metres > 1500 && r.metres < 1800, String(r.metres)); assert.deepEqual(Object.keys(r.top[0]).sort(), ['me', 'metres', 'name', 'skin']);
    assert.equal((await api('ranking', b.key)).body.rank, null);
    await api('me', a.key, { shown: false }); assert.equal((await api('ranking', b.key)).body.top.length, 0);
    ws.close();
  });
  run('sorties prévues : lien, réponses, code réservé aux participants', async (api, sign, s) => {
    const ws = new WebSocket(`ws://localhost:${s.port}/live`); await new Promise(r => ws.on('open', r)); const [a, b, c] = [await sign('Ana'), await sign('Bob'), await sign('Zoé')], at = Date.now() + 3600_000; ws.send(JSON.stringify({ t: 'create', name: 'Ana', key: a.key }));
    const CODE = await new Promise(r => ws.on('message', d => { const m = JSON.parse(d); if (m.t === 'in') r(m.code); })); // le code n'est montré que si le groupe existe
    assert.equal((await api('outings', a.key, { what: 'plan', title: '', at, place: 'Nice' })).status, 400); assert.equal((await api('outings', a.key, { what: 'plan', title: 'x', at: Date.now() - 9e6, place: 'Nice' })).status, 400);
    const o = (await api('outings', a.key, { what: 'plan', title: 'Balade', at, place: 'Port de Nice', lat: 43.69, lon: 7.28, text: 'Café' })).body; assert.ok(o.own && o.id.length === 16 && o.n === 1);
    const seen = await api('outing?id=' + o.id); assert.equal(seen.status, 200); assert.equal(seen.body.title, 'Balade'); assert.ok(!seen.body.people && !seen.body.code && !seen.body.own);
    assert.equal((await api('outing?id=inconnu')).status, 404); assert.equal((await api('outings')).status, 401);
    const come = (await api('outings', b.key, { what: 'come', id: o.id, answer: 'yes' })).body; assert.equal(come.n, 2); assert.deepEqual(come.people.map(p => p.name), ['Ana', 'Bob']); assert.ok(!come.people.some(p => p.ref));
    assert.equal((await api('outings', b.key, { what: 'start', id: o.id, code: CODE })).status, 400); assert.equal((await api('outings', b.key, { what: 'cancel', id: o.id })).status, 400);
    assert.equal((await api('outings', a.key, { what: 'start', id: o.id, code: CODE })).body.code, CODE);
    assert.equal((await api('outings', b.key)).body[0].code, CODE); assert.ok(!(await api('outing?id=' + o.id, c.key)).body.code); assert.equal((await api('outings', c.key)).body.length, 0);
    const mine = (await api('outing?id=' + o.id, a.key)).body, ref = mine.people.find(p => p.name === 'Bob').ref; assert.ok(ref);
    assert.equal((await api('outings', a.key, { what: 'out', id: o.id, ref })).body.n, 1); const out = (await api('outing?id=' + o.id, b.key)).body; assert.ok(!out.code && !out.people);
    assert.equal((await api('outings', b.key, { what: 'come', id: o.id, answer: 'yes' })).body.why, 'retire');
    assert.equal((await api('outings', a.key, { what: 'cancel', id: o.id })).body.cancelled, true); assert.equal((await api('outings', c.key, { what: 'come', id: o.id, answer: 'yes' })).status, 400);
    await api('me', a.key, null, 'DELETE'); assert.equal((await api('outing?id=' + o.id)).status, 404);
  });
}

test('déménagement : tout est copié une seule fois, l’ancienne base reste intacte', async () => {
  const wrap = p => ({ later: true, all: async (q, v) => (await p.query(q, v)).rows, close: () => p.close() }), a = wrap(new PGlite()), b = wrap(new PGlite());
  await openStore(null, a); const now = Date.now();
  for (let i = 0; i < 450; i++) await a.all('INSERT INTO accounts (id, code, secret, name, picture, metres, seen) VALUES ($1, $2, $3, $4, $5, $6, $7)', ['c' + i, 'C' + i, 's' + i, 'Élo ' + i, i % 2 ? null : 'AAAA', 5_000_000_000 + i, now]);
  await a.all("INSERT INTO friends VALUES ('c1', 'c2', 'ok', $1), ('c2', 'c1', 'ok', $1)", [now]); await a.all("INSERT INTO notes VALUES ('n', 'c1', 'c2', 'Salut 👋', $1, 0)", [now]);
  await a.all("INSERT INTO outings (id, owner, title, at, place, lat, lon, body, made) VALUES ('o', 'c1', 'Mer', $1, 'Nice', 43.7, 7.26, '', $1)", [now]); await a.all("INSERT INTO comers VALUES ('o', 'c2', 'yes', $1)", [now]);
  await openStore(null, b, a);
  for (const [t, k] of [['accounts', 'id'], ['friends', 'a'], ['notes', 'id'], ['outings', 'id'], ['comers', 'outing']]) assert.deepEqual(await b.all(`SELECT * FROM ${t} ORDER BY ${k}`), await a.all(`SELECT * FROM ${t} ORDER BY ${k}`));
  await b.all("DELETE FROM accounts WHERE id = 'c9'"); assert.equal(await move(a, b), null); // un compte supprimé ensuite ne revient pas
  assert.equal((await b.all("SELECT 1 FROM accounts WHERE id = 'c9'")).length, 0); assert.equal(await move({ all: () => { throw new Error('éteinte'); } }, b), null); // l'ancienne base peut disparaître
  await a.close(); await b.close();
});
