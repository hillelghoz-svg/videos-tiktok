import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server.js';
import { blind, way } from '../public/guidage.js';
import { best, ahead } from '../public/halte.js';
import { metres, along } from '../public/logic.js';
import { PGlite } from '@electric-sql/pglite';
import { openStore } from '../store.js';
const until = async (f, ms = 3000) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error('rien reçu : ' + f); await new Promise(r => setTimeout(r, 15)); } };
async function phone(port, first) { const ws = new WebSocket(`ws://localhost:${port}/live`), got = []; ws.on('message', (m, bin) => bin || got.push(JSON.parse(m))); await new Promise(r => ws.on('open', r)); const send = m => ws.send(JSON.stringify(m)), last = t => got.findLast(m => m.t === t); send({ v: 2, ...first }); return { send, last, got, ws, me: await until(() => last('in')) }; }
const road = () => way({ line: [[7, 43], [7, 43.1], [7, 43.3]], metres: 33_000, seconds: 1200, steps: [] });

test('tunnel : on avance sur la route sans GPS, 90 secondes au plus, et seulement si on y était', () => {
  const w = road(), here = { lat: 43.01, lon: 7, speed: 25, heading: 0, at: 1e6 };
  assert.equal(blind(w, here, 1e6 + 2000), null);
  const g = blind(w, here, 1e6 + 40_000); assert.ok(Math.abs(metres(here, g) - 1000) < 30); assert.equal(g.guess, true); assert.equal(here.lat, 43.01);
  assert.equal(blind(w, here, 1e6 + 91_000), null);
  assert.equal(blind(w, { ...here, speed: 3 }, 1e6 + 9000), null); assert.equal(blind(null, here, 1e6 + 9000), null);
  assert.equal(blind(w, { ...here, on: null, lon: 7.01 }, 1e6 + 9000), null, 'à côté de la route'); assert.equal(blind(w, { ...here, on: null, heading: 180 }, 1e6 + 9000), null, 'à contresens');
  assert.equal(blind(w, { ...here, on: null, lat: 43.299 }, 1e6 + 20_000), null, 'jamais jusqu’au but');
});
test('arrêt voté : trois endroits devant nous, dans l’ordre de la route, puis les plus proches', () => {
  const w = road(), me = { lat: 43.05, lon: 7, speed: 25, heading: 0 }, at = (name, lat, lon = 7.001) => ({ name, lat, lon });
  const l = best(w, me, [at('loin', 43.25), at('derrière', 43.045), at('ici', 43.0505), at('bientôt', 43.08), at('milieu', 43.15), at('ailleurs', 43.06, 7.2), at('double', 43.08, 7.0011)]);
  assert.deepEqual(l.map(a => a.name), ['bientôt', 'milieu', 'loin']); assert.ok(l[0].way && l[0].far > 3000 && l[0].far < 3700);
  assert.deepEqual(best(null, me, [at('b', 43.08), at('a', 43.045)]).map(a => a.name), ['a', 'b']);
  const p = ahead(w, me); assert.equal(p.length, 2); assert.ok(along(w, p[0]).at > along(w, me).at); assert.deepEqual(ahead(null, me), [me]);
});
test('micro coupé sans compte : partir et revenir ne rend pas la parole, le chef si', async () => {
  const s = await startServer({ base: null, tickMs: 30 });
  try {
    const a = await phone(s.port, { t: 'create', name: 'Ana', color: 0 }), b = await phone(s.port, { t: 'join', code: a.me.code, name: 'Bob', color: 1 });
    const bob = () => a.last('state')?.members.find(p => p.name === 'Bob'), off = p => JSON.stringify(p).includes('"mute');
    a.send({ t: 'mute', id: b.me.id, on: true }); await until(() => bob() && off(bob()));
    b.send({ t: 'leave' }); await until(() => !bob());
    const c = await phone(s.port, { t: 'join', code: a.me.code, name: 'Bob', color: 1 }); assert.notEqual(c.me.id, b.me.id); await until(() => bob() && off(bob()));
    a.send({ t: 'mute', id: c.me.id, on: false }); await until(() => bob() && !off(bob()));
    c.send({ t: 'leave' }); await until(() => !bob()); await phone(s.port, { t: 'join', code: a.me.code, name: 'Bob', color: 1 }); await until(bob); assert.ok(!off(bob()));
  } finally { s.close(); }
});
for (const kind of ['sqlite', 'postgres']) test(kind + ' : remonter dans les vieux messages ; amis au-delà de dix invitations signalés', async () => {
  const pg = kind === 'postgres' && new PGlite(), db = await openStore(undefined, pg ? { all: async (q, v) => (await pg.query(q, v)).rows, close: () => pg.close() } : undefined);
  try {
    const sign = async name => { const x = await db.create({ name, skin: 1 }); return { ...x, id: (await db.who(x.key)).id }; }, a = await sign('Ana'), l = []; for (let i = 0; i < 12; i++) l.push(await sign('Ami'));
    for (const x of l) { await db.ask(a.id, x.me.code); await db.answer(x.id, a.me.code, 'yes'); }
    const b = l[11].me.code; for (let i = 0; i < 130; i++) { await db.write(a.id, b, 'n' + i); if (i % 10 === 9) await new Promise(r => setTimeout(r, 3)); }
    const last = await db.talk(a.id, b), old = await db.talk(a.id, b, 0, Math.min(...last.map(n => n.at)) + 1); assert.equal(last.length, 100); assert.equal(new Set([...last, ...old].map(n => n.id)).size, 130);
    const plan = x => db.plan(a.id, { title: 'Balade', at: Date.now() + 9e7, place: 'Nice', ...x }), codes = l.map(x => x.me.code), o = await plan({ invite: codes.slice(0, 9) }); assert.equal(o.skipped, undefined);
    assert.equal((await plan({ id: o.id, invite: [...codes.slice(0, 3), ...codes.slice(9)] })).skipped, 2, 'déjà invités : pas comptés');
  } finally { await db.close?.(); }
});
