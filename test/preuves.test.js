// Ce qui sert de preuve à un signalement survit au retrait et au blocage, sans jamais revenir à l'écran ; et ce qui pèse est rendu.
import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { PGlite } from '@electric-sql/pglite';
import { startServer } from '../server.js';

const KEY = 'une-cle-de-moderation', zz = ms => new Promise(r => setTimeout(r, ms)), jpg = n => 'data:image/jpeg;base64,' + Buffer.from([255, 216, 255, n, 2, 3, 255, 217]).toString('base64');
const until = async f => { for (let i = 0; i < 200; i++) { const v = await f(); if (v) return v; await zz(25); } assert.fail('rien reçu'); };
async function open(opt) {
  const s = await startServer({ base: null, tickMs: 50, modKey: KEY, ...opt });
  const api = async (p, key, body) => { const r = await fetch(`http://localhost:${s.port}/api/${p}`, { method: body ? 'POST' : 'GET', headers: key ? { authorization: 'Bearer ' + key } : {}, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => null) }; };
  const sign = async name => { const r = (await api('account', null, { name, skin: 1 })).body; return { key: r.key, code: r.me.code }; };
  const phone = async m => { const ws = new WebSocket(`ws://localhost:${s.port}/live`), p = { ws, got: [], send: x => ws.send(JSON.stringify(x)) }; ws.on('message', (d, b) => { if (b) return; const x = JSON.parse(d); p.got.push(x); if (x.t === 'state') p.state = x; if (x.t === 'in') p.me = x; }); await new Promise(r => ws.on('open', r)); p.send({ v: 2, ...m }); await until(() => p.state); return p; };
  const friends = async (a, b) => { await api('friends', a.key, { code: b.code }); await api('friends', b.key, { code: a.code }); };
  return { s, api, sign, phone, friends, mod: async b => (await api('moderation', KEY, b)).body };
}
for (const kind of ['SQLite', 'Postgres']) test(`preuves gardées, discussion cachée (${kind})`, async () => {
  const pg = kind === 'Postgres' && new PGlite(), o = await open(pg ? { db: { later: true, all: async (q, v = []) => (await pg.query(q, v)).rows, close: () => pg.close() } } : {}), { api, sign, friends, mod } = o;
  try {
    const a = await sign('Ana'), b = await sign('Bob'); await api('me', b.key, { picture: jpg(1) }); await friends(a, b);
    await api('talk', b.key, { with: a.code, text: 'insulte' });
    // Bob efface sa trace : Ana ne voit plus rien, mais peut encore le signaler.
    assert.equal((await api('friends', b.key, { code: a.code, what: 'no' })).body.ok, true);
    assert.equal((await api('talk?with=' + b.code, a.key)).status, 403); assert.equal((await api('me', a.key)).body.fresh.notes, 0, 'pas de pastille fantôme');
    await api('report', a.key, { code: b.code, why: 'insultes' }); let l = await mod(); assert.equal(l[0].proof[0].text, 'insulte'); assert.ok(l[0].picture);
    // Redevenus amis : l'ancienne discussion ne revient pas, la nouvelle marche.
    await friends(b, a); await friends(a, b); assert.deepEqual((await api('talk?with=' + b.code, a.key)).body, []); assert.equal((await api('friends', a.key)).body[0].fresh, 0);
    await api('talk', b.key, { with: a.code, text: 'encore' }); assert.equal((await api('friends', a.key)).body[0].fresh, 1); assert.equal((await api('me', a.key)).body.fresh.notes, 1); assert.deepEqual((await api('talk?with=' + b.code, a.key)).body.map(n => n.text), ['encore']);
    // Bloquer d'abord, signaler ensuite. La même image n'est gardée et envoyée qu'une fois.
    await api('blocks', a.key, { code: b.code }); await api('report', a.key, { code: b.code, why: 'photo' });
    l = await mod(); assert.deepEqual(l.find(r => r.why === 'photo').proof.map(p => p.text), ['insulte', 'encore']); assert.equal(l.filter(r => r.picture).length, 1); assert.equal(new Set(l.map(r => r.photo)).size, 1);
    // Photo changée : la preuve reste. Classé : plus d'image envoyée.
    await api('me', b.key, { picture: jpg(9) }); assert.equal((await mod()).filter(r => r.picture).length, 1);
    for (const r of l) l = await mod({ id: r.id, what: 'done' }); assert.ok(l.every(r => !r.picture)); assert.ok((await mod({ id: l[0].id, what: 'open' })).some(r => r.picture));
    for (let i = 10; i < 16; i++) { await api('me', b.key, { picture: jpg(i) }); await api('report', a.key, { code: b.code, why: 'photo' }); }
    assert.equal((await mod()).filter(r => r.picture).length, 5, 'cinq images au plus par personne');
    // Sortie signalée : son texte part avec le prénom.
    const out = (await api('outings', b.key, { what: 'plan', title: 'Titre odieux', place: 'Lieu odieux', at: Date.now() + 864e5, text: 'mot odieux' })).body, c = await sign('Cid');
    await api('report', c.key, { outing: out.id, why: 'insultes' }); await mod({ id: (await mod()).find(r => r.place === 'sortie').id, what: 'clean' });
    const seen = (await api('outing?id=' + out.id, c.key)).body; assert.ok(seen.cancelled); assert.doesNotMatch(JSON.stringify(seen), /odieux/);
    assert.equal((await fetch(`http://localhost:${o.s.port}/api/moderation`, { method: 'POST', headers: { authorization: 'Bearer ' + KEY }, body: '{' })).status, 400);
  } finally { o.s.close(); await pg?.close?.(); }
});
test('photo à jour dans les groupes, retour après une coupure, emojis entiers, itinéraires rendus', async () => {
  const geo = { search: async () => [], route: async () => { await zz(500); return { line: [[7, 43], [7.1, 43.1]], metres: 1, seconds: 1, steps: [] }; } }, o = await open({ geo }), { api, sign, friends, phone } = o;
  try {
    const a = await sign('Ana'), b = await sign('Bob'); await api('me', b.key, { picture: jpg(1) }); await friends(a, b);
    const B = await phone({ t: 'create', name: 'Bob', key: b.key }), C = await phone({ t: 'join', code: B.me.code, name: 'Cid' }), bob = () => C.state.members.find(m => m.name === 'Bob').photo;
    for (const act of [() => api('friends', a.key, { code: b.code, what: 'no' }), () => friends(a, b).then(() => friends(b, a)).then(() => api('blocks', a.key, { code: b.code }))]) {
      const was = await until(bob); await act(); const now = await until(() => bob() !== was && bob()); assert.equal((await fetch(`http://localhost:${o.s.port}/api/photo/${now}`)).status, 200);
    }
    B.send({ t: 'pos', lat: 43, lon: 7 }); C.send({ t: 'pos', lat: 43.2, lon: 7 }); C.send({ t: 'rejoin' }); await zz(100); C.ws.terminate(); await zz(50);
    const D = await phone({ t: 'join', code: B.me.code, token: C.me.token }); D.send({ t: 'rejoin' }); assert.ok((await until(() => D.got.find(m => m.t === 'mine'))).route);
    B.send({ t: 'chat', text: 'famille 👨‍👩‍👧\nici' }); assert.equal((await until(() => D.got.find(m => m.t === 'chat'))).text, 'famille 👨‍👩‍👧 ici');
    const g = [...o.s.groups.values()][0]; for (const p of g.members.values()) for (const k in p.back) p.back[k].at -= 21_000; g.tours = [{ at: Date.now() - 301_000 }]; await zz(150);
    assert.equal(g.tours.length, 0); assert.ok([...g.members.values()].every(p => !Object.keys(p.back ?? {}).length));
  } finally { o.s.close(); }
});
