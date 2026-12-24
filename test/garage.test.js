// Garage : qui a le droit de montrer quelle voiture, et les vidéos à récompense (appel signé de Google).
import test from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { createSign, generateKeyPairSync } from 'node:crypto';
import WebSocket from 'ws';
import { PGlite } from '@electric-sql/pglite';
import { startServer } from '../server.js';
import { move, openStore } from '../store.js';
import { MODELS, PAINTS, LOOK, KINDS, owned } from '../public/voitures.js';

const lite = () => { const d = new DatabaseSync(':memory:'); d.exec('PRAGMA foreign_keys = ON'); return { all: async (q, v = []) => d.prepare(q.replace(/\$(\d+)/g, '?$1')).all(...v), close: () => d.close() }; };
const bases = { sqlite: async () => lite(), postgres: async () => { const p = new PGlite(); return { all: async (q, v) => (await p.query(q, v)).rows, close: () => p.close() }; } };
const good = generateKeyPairSync('ec', { namedCurve: 'P-256' }), evil = generateKeyPairSync('ec', { namedCurve: 'P-256' }), PEM = good.publicKey.export({ type: 'spki', format: 'pem' });
let tx = 0;
const call = (ticket, { key = good.privateKey, id = '77', unit = '1234567890', at = Date.now(), t = 'trans' + ++tx } = {}) => { const q = `ad_network=1&ad_unit=${unit}&custom_data=${ticket}&reward_amount=1&reward_item=video&timestamp=${at}&transaction_id=${t}`; return `pub/ssv?${q}&signature=${createSign('sha256').update(q).sign(key, 'base64url')}&key_id=${id}`; };
const until = async (f, ms = 4000) => { for (const end = Date.now() + ms; ;) { const r = await f(); if (r) return r; if (Date.now() > end) assert.fail('trop long : ' + f); await new Promise(r => setTimeout(r, 25)); } };
function phone(port, hello) {
  const ws = new WebSocket(`ws://localhost:${port}/live`, { origin: `http://localhost:${port}` }), p = { ws, state: null, send: m => ws.send(JSON.stringify(m)) };
  ws.on('message', (b, bin) => { if (bin) return; const m = JSON.parse(b); if (m.t === 'in') Object.assign(p, { id: m.id, code: m.code }); if (m.t === 'state') p.state = m; }); ws.on('open', () => p.send(hello));
  p.see = id => p.state?.members.find(m => m.id === id); return p;
}
test('catalogue : images présentes, un véhicule gratuit de chaque sorte, prix cohérents', async () => {
  assert.equal(new Set(MODELS.map(m => m.id)).size, MODELS.length);
  for (const m of MODELS) { for (const f of [m.id, m.id + '-g']) await access(new URL(`../public/img/v/${f}.webp`, import.meta.url)); assert.ok(PAINTS[LOOK[m.id]]); assert.equal(!!m.virees, !!m.pubs); }
  for (const [k, id] of Object.entries(KINDS)) { const m = MODELS.find(x => x.id === id); assert.equal(m.kind, k); assert.ok(owned(id, null)); }
  assert.ok(!owned('meteore', { virees: 4, vues: { meteore: 1 } })); assert.ok(owned('meteore', { virees: 5, vues: {} })); assert.ok(owned('meteore', { virees: 0, vues: { meteore: 2 } })); assert.ok(!owned('inconnu', { virees: 99 }));
});
for (const [kind, make] of Object.entries(bases)) {
  const run = (name, opts, f) => test(`${kind} : ${name}`, async () => {
    const db = await make(), s = await startServer({ tickMs: 30, base: null, db, ...opts });
    const api = async (path, key, body, method = body ? 'POST' : 'GET') => { const r = await fetch(`http://localhost:${s.port}/api/${path}`, { method, headers: { ...(key && { authorization: 'Bearer ' + key }) }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => null) }; };
    const sign = async name => (await api('account', null, { name, skin: 3 })).body, open = [], join = h => { const p = phone(s.port, h); open.push(p); return until(() => p.state && p).then(() => p); };
    try { await f({ api, sign, db, join, s }); } finally { for (const p of open) p.ws.close(); s.close(); await db.close?.(); }
  });
  run('une voiture non gagnée n’est jamais montrée au groupe', {}, async ({ api, sign, db, join }) => {
    const a = await sign('Ana'); const p = await join({ t: 'create', name: 'Ana', car: 'auto', color: 1, model: 'meteore', paint: 3, key: a.key }), q = await join({ t: 'join', code: p.code, name: 'Bob', car: 'van', color: 2 });
    await until(() => p.see(p.id)?.uid && q.see(p.id)?.uid); assert.equal(q.see(p.id).model, undefined); assert.equal(q.see(p.id).car, 'auto'); assert.equal(q.see(p.id).paint, 3);
    assert.equal(p.see(q.id).model, undefined); assert.ok(!('paint' in p.see(q.id)), 'ancienne version : rien de plus qu’avant');
    q.send({ t: 'face', car: 'auto', model: 'furie', paint: 2 }); await until(() => p.see(q.id).paint === 2); assert.equal(p.see(q.id).model, undefined, 'sans compte, pas de voiture à gagner');
    q.send({ t: 'face', car: 'moto', model: 'moto', paint: 400 }); await until(() => p.see(q.id).model === 'moto'); assert.equal(p.see(q.id).car, 'moto'); assert.ok(!('paint' in p.see(q.id)));
    q.send({ t: 'face', car: 'auto', model: { x: 1 }, paint: 'rouge' }); await until(() => p.see(q.id).car === 'auto'); assert.equal(p.see(q.id).model, undefined);
    await db.all('UPDATE accounts SET rides = 5'); p.send({ t: 'face', key: a.key, car: 'auto', model: 'meteore', paint: 3 }); await until(() => q.see(p.id).model === 'meteore');
    await api('me', a.key, null, 'DELETE'); await until(() => !q.see(p.id).model);
  });
  run('garage du compte : les virées suffisent, sans vidéo', {}, async ({ api, sign, db }) => {
    const a = await sign('Ana'); assert.deepEqual((await api('me', a.key)).body.garage, { virees: 0, vues: {}, jour: 0 });
    assert.equal((await api('health')).body.pub, undefined); assert.equal((await api('pub/billet', a.key, { model: 'furie' })).status, 404); assert.equal((await api(call('x'))).status, 404);
  });
  run('vidéo : seul l’appel signé de Google compte, une seule fois', { ads: { block: '1234567890', load: async () => ({ keys: [{ keyId: 77, pem: PEM }] }) } }, async ({ api, sign, db, join }) => {
    const a = await sign('Ana'), g = async () => (await api('me', a.key)).body.garage, ticket = async m => (await api('pub/billet', a.key, { model: m })).body?.billet; assert.equal((await api('health')).body.pub, true);
    assert.equal((await api('pub/billet', null, { model: 'furie' })).status, 401); assert.equal((await api('pub/billet', a.key, { model: 'quartier' })).status, 400); assert.equal((await api('pub/billet', a.key, { model: 'zzz' })).status, 400);
    const t = await ticket('furie'); assert.match(t, /^[\w-]{30,}$/); await g();
    assert.equal((await api(call(t, { key: evil.privateKey }))).status, 403); assert.equal((await api(call(t).replace('reward_amount=1', 'reward_amount=9'))).status, 403); assert.equal((await api(call(t, { unit: '999' }))).status, 400); assert.equal((await api(call(t, { id: '5' }))).status, 503); assert.equal((await api('pub/ssv?x=1')).status, 400);
    assert.deepEqual((await g()).vues, {});
    const ok = call(t); assert.equal((await api(ok)).status, 200); assert.equal((await api(ok)).status, 200); assert.equal((await api(call(t))).status, 200); assert.deepEqual((await g()).vues, { furie: 1 }, 'ni rejouée, ni deux gains pour un billet');
    { const w = `ad_network=1&ad_unit=1&reward_item=une%20vid%C3%A9o&timestamp=1`, sig = createSign('sha256').update(decodeURIComponent(w)).sign(good.privateKey, 'base64url'); assert.equal((await api(`pub/ssv?${w}&signature=${sig}&key_id=77`)).status, 200, 'essai envoyé par AdMob'); }
    assert.equal((await api(call(''))).status, 200); assert.equal((await api(call('faux-billet'))).status, 200); assert.equal((await g()).jour, 1);
    const old = await ticket('minuit'); await db.all('UPDATE billets SET at = $1 WHERE id = $2', [Date.now() - 2 * 3600_000, old]); await api(call(old)); assert.equal((await g()).vues.minuit, undefined, 'billet trop vieux');
    // en groupe : pas de vidéo
    const p = await join({ t: 'create', name: 'Ana', car: 'auto', color: 1, key: a.key }), q = await join({ t: 'join', code: p.code, name: 'Bob', car: 'van', color: 2 }); await until(() => p.see(p.id)?.uid && p.state.members.length === 2);
    assert.deepEqual((await api('pub/billet', a.key, { model: 'furie' })).body, { why: 'route' }); q.send({ t: 'leave' }); q.ws.close(); p.send({ t: 'leave' }); p.ws.close(); await until(async () => (await api('pub/billet', a.key, { model: 'furie' })).status === 200);
    await api(call(await ticket('furie'))); assert.equal((await g()).vues.furie, 2); assert.deepEqual((await api('pub/billet', a.key, { model: 'furie' })).body, { why: 'deja' });
    await api(call(await ticket('minuit'))); assert.deepEqual((await api('pub/billet', a.key, { model: 'minuit' })).body, { why: 'demain' });
    assert.equal((await api('me/copie', a.key)).body.voitures_gagnees_en_video.length, 3);
    const last = await db.all('SELECT id FROM billets LIMIT 1'); await api('me', a.key, null, 'DELETE'); assert.equal((await db.all('SELECT 1 FROM gains')).length + (await db.all('SELECT 1 FROM billets')).length, 0); assert.equal((await api(call(last[0].id))).status, 200);
  });
}
test('déménagement et ménage : une voiture gagnée ne se perd pas', async () => {
  const a = lite(), b = lite(), old = Date.now() - 40 * 864e5, s = await openStore(null, a); await openStore(null, b);
  for (const i of ['x', 'y']) { await a.all('INSERT INTO accounts (id, code, secret, name, seen) VALUES ($1, $1, $1, $1, $2)', [i, old]); } await s.ticket('b1', 'x', 'colosse'); assert.equal(await s.reward('t1', 'b1', Date.now()), true); assert.equal(await s.reward('t1', 'b1', Date.now()), false);
  await s.sweep(); assert.deepEqual((await a.all('SELECT id FROM accounts')).map(r => r.id), ['x']); await move(a, b); assert.equal((await b.all('SELECT model FROM gains'))[0].model, 'colosse');
});
