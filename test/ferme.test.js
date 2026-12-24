// Serre-file : qui est derrière le dernier, et le rôle côté serveur.
import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { Rear } from '../public/ferme.js';
import { track } from '../public/logic.js';
import { startServer } from '../server.js';
const path = track([[7, 43], [7.2, 43]]), KM = 1000 / (111195 * Math.cos(43 * Math.PI / 180)); // une ligne droite d'environ 16 km
const at = (id, km, o = {}) => ({ id, name: id, lat: 43, lon: 7 + km * KM, speed: 20, age: 1000, online: true, ...o });
test('derrière le serre-file : vingt secondes, une seule fois, jamais sur une position vieille', () => {
  const r = new Rear(), look = (now, sam, more = {}) => r.look({ members: [at('ana', 8), at('max', 5), sam], tail: 'max', me: 'ana', path, now, ...more });
  assert.equal(look(0, at('sam', 6)).alone, true); assert.ok(Math.abs(look(0, at('sam', 6)).gap - 3000) < 20);
  assert.deepEqual(look(1000, at('sam', 4)).late, []); assert.equal(look(1000, at('sam', 4)).alone, false);
  assert.deepEqual(look(12_000, at('sam', 5.1)).late, []); assert.deepEqual(look(22_000, at('sam', 4)).late, []); // dépassement : on recompte
  assert.deepEqual(look(42_000, at('sam', 4)).late, ['sam']); assert.deepEqual(look(90_000, at('sam', 3)).late, []);
  assert.equal(look(91_000, at('sam', 4, { age: 40_000 })).alone, false); assert.equal(look(91_000, at('sam', 6, { lat: 43.01 })).alone, false); // inconnu : on n'affirme rien
  assert.deepEqual([look(92_000, at('sam', 3)), look(130_000, at('sam', 3), { skip: p => p.id === 'sam' })].flatMap(x => x.late), []);
  assert.equal(r.look({ members: [at('ana', 8), at('max', 5, { age: 40_000 })], tail: 'max', me: 'ana', path, now: 0 }), null); assert.equal(r.look({ members: [at('ana', 8)], tail: 'max', me: 'ana', path, now: 0 }), null);
  const t = new Rear(), run = (now, sam, max = at('max', 5)) => t.look({ members: [at('ana', 8), max, sam], tail: 'max', me: 'ana', path, now })?.late ?? []; run(0, at('sam', 4)); assert.deepEqual(run(21_000, at('sam', 4)), ['sam']); run(25_000, at('sam', 4, { age: 40_000 })); run(26_000, at('sam', 4), at('max', 5, { age: 40_000 })); assert.deepEqual([...run(30_000, at('sam', 4)), ...run(60_000, at('sam', 4))], []); // un tunnel ne fait pas répéter
  const free = r.look({ members: [at('ana', 8), at('max', 5)], tail: 'max', me: 'ana', path: null, now: 0 }); assert.equal(free.alone, false); assert.ok(free.gap > 2900);
});
test('celui qui attend au croisement : le serre-file arrive, puis il est passé', () => {
  const r = new Rear(), look = (now, max, speed = 0) => { const x = r.look({ members: [at('ana', 9), at('bob', 6, { speed }), at('max', max)], tail: 'max', me: 'bob', path, now }); return [x.waiting, x.passed]; };
  assert.deepEqual(look(0, 4), [false, false]); assert.deepEqual(look(10_000, 4.5), [false, false]); assert.deepEqual(look(21_000, 5), [true, false]);
  assert.deepEqual(look(60_000, 6.1), [false, true]); assert.deepEqual(look(130_000, 7), [false, false]); assert.deepEqual(look(0, 4, 20), [false, false]);
});
const until = async (f, ms = 3000) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error('rien reçu : ' + f); await new Promise(r => setTimeout(r, 15)); } };
async function phone(port, first) { const ws = new WebSocket(`ws://localhost:${port}/live?v=2`), got = []; ws.on('message', (m, bin) => bin || got.push(JSON.parse(m))); await new Promise(r => ws.on('open', r)); const send = m => ws.send(JSON.stringify(m)); send(first); const last = t => got.findLast(m => m.t === t); const me = await until(() => last('joined') ?? last('you') ?? last('state')); return { ws, send, last, got, me }; }
test('rôle : le chef le donne et le retire, il suit le billet, il tombe si la personne part ou devient chef', async () => {
  const s = await startServer({ base: null, tickMs: 20 });
  try {
    const a = await phone(s.port, { t: 'create', name: 'Ana', color: 0 }), code = (await until(() => a.last('state'))).code, b = await phone(s.port, { t: 'join', code, name: 'Bob', color: 1 }), c = await phone(s.port, { t: 'join', code, name: 'Max', color: 2 });
    const st = await until(() => a.last('state')?.members.length === 3 && a.last('state')), id = n => st.members.find(p => p.name === n).id, g = s.groups.get(code), tail = v => until(() => a.last('state').tail === v || null);
    assert.equal(st.tail, null); b.send({ t: 'tail', id: id('Bob') }); a.send({ t: 'tail', id: id('Ana') }); a.send({ t: 'tail', id: 'rien' }); await new Promise(r => setTimeout(r, 80)); assert.equal(g.tail, null);
    a.send({ t: 'tail', id: id('Max') }); await tail(id('Max')); a.send({ t: 'tail' }); await tail(null);
    a.send({ t: 'tail', id: id('Max') }); await tail(id('Max')); c.ws.close(); await new Promise(r => setTimeout(r, 80)); assert.equal(g.tail, id('Max')); // coupé, il garde son rôle
    a.send({ t: 'kick', id: id('Max') }); await tail(null);
    a.send({ t: 'tail', id: id('Bob') }); await tail(id('Bob')); a.send({ t: 'leave' }); await until(() => g.lead === id('Bob')); assert.equal(g.tail, null);
  } finally { s.close(); }
});
test('le même danger signalé à moins de 150 m par plusieurs : un seul, prolongé', async () => {
  const s = await startServer({ base: null, tickMs: 20 });
  try {
    const a = await phone(s.port, { t: 'create', name: 'Ana', color: 0 }), code = (await until(() => a.last('state'))).code, b = await phone(s.port, { t: 'join', code, name: 'Bob', color: 1 }), c = await phone(s.port, { t: 'join', code, name: 'Max', color: 2 }), g = s.groups.get(code);
    const say = async (p, lat, k) => { p.send({ t: 'pos', lat, lon: 7 }); p.send({ t: 'hazard', k }); await new Promise(r => setTimeout(r, 60)); };
    await say(a, 43, 'glisse'); const first = g.hazards[0], id = first.id; first.until -= 60_000; const was = first.until; await say(b, 43.001, 'glisse');
    assert.deepEqual(g.hazards.map(h => h.id), [id]); assert.ok(first.until > was); await say(c, 43.002, 'glisse'); assert.equal(g.hazards.length, 2);
    for (const p of g.members.values()) p.warned = 0; await say(b, 43.001, 'objet'); assert.equal(g.hazards.length, 3);
  } finally { s.close(); }
});
