// Passager : confier la tête, bras droit, plusieurs téléphones dans une voiture.
import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server.js';
import { carpool, watch } from '../public/logic.js';
const quiet = { base: null, tickMs: 20, geo: { search: async () => [], route: async () => { throw new Error('coupé'); } } };
const until = async (f, ms = 4000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise(r => setTimeout(r, 10))) if (f()) return; throw new Error('jamais : ' + f); };
async function phone(s, first) {
  const p = { ws: new WebSocket(`ws://localhost:${s.port}/live`), got: [], bin: [], send: m => p.ws.send(JSON.stringify(m)), last: t => p.got.findLast(m => m.t === t) };
  p.ws.on('message', (d, bin) => (bin ? p.bin.push(d) : p.got.push(JSON.parse(d)))); p.ws.on('error', () => {}); await new Promise(r => p.ws.on('open', r));
  p.send({ v: 2, ...first }); await until(() => p.last('state')); p.id = p.last('in').id; p.code = p.last('in').code; p.token = p.last('in').token; return p;
}
const trio = async s => { const a = await phone(s, { t: 'create', name: 'Ana' }), b = await phone(s, { t: 'join', code: a.code, name: 'Bob' }), l = await phone(s, { t: 'join', code: a.code, name: 'Léa' }); return [a, b, l, s.groups.get(a.code)]; };
const run = (name, opts, f) => test(name, async () => { const s = await startServer({ ...quiet, ...opts }); try { await f(s); } finally { s.close(); } });
const calm = () => new Promise(r => setTimeout(r, 120)), nice = { lat: 43.7, lon: 7.26, name: 'Nice' };

run('confier la tête : seulement le chef, seulement à quelqu’un de connecté, sans retour automatique', {}, async s => {
  const [a, b, l, g] = await trio(s);
  b.send({ t: 'lead', id: b.id }); a.send({ t: 'lead', id: a.id }); a.send({ t: 'lead', id: 'personne' }); a.send({ t: 'lead' }); await calm(); assert.equal(g.lead, a.id);
  a.send({ t: 'helper', id: b.id }); a.send({ t: 'lead', id: l.id }); await until(() => b.last('state').lead === l.id); assert.equal(b.last('state').helper, null);
  a.ws.terminate(); await until(() => !g.members.get(a.id).ws); const a2 = await phone(s, { t: 'join', code: a.code, name: 'Ana', token: a.token }); await calm(); assert.equal(a2.last('state').lead, l.id);
});
run('le bras droit choisit où l’on va, et rien d’autre', {}, async s => {
  const [a, b, l, g] = await trio(s);
  b.send({ t: 'dest', ...nice }); b.send({ t: 'helper', id: b.id }); a.send({ t: 'helper', id: a.id }); a.send({ t: 'helper', id: 'x' }); await calm(); assert.equal(g.dest, null); assert.equal(g.helper, null);
  a.send({ t: 'helper', id: b.id }); await until(() => l.last('state').helper === b.id);
  b.send({ t: 'dest', ...nice }); b.send({ t: 'meet', lat: 43.71, lon: 7.27 }); b.send({ t: 'ready', ask: true }); await until(() => a.last('state').ready && a.last('state').meet); assert.equal(a.last('state').dest.by, b.id); assert.equal(a.last('state').meet.by, b.id);
  for (const m of [{ t: 'kick', id: l.id }, { t: 'lead', id: b.id }, { t: 'limit', limit: 500 }, { t: 'close' }, { t: 'mute', id: l.id }, { t: 'helper', id: null }]) b.send(m);
  l.send({ t: 'sos', on: true }); await until(() => g.members.get(l.id).sos); b.send({ t: 'sos', on: false, id: l.id }); await calm();
  assert.deepEqual([g.members.size, g.lead, g.limit, !!g.closed, g.helper, !!g.members.get(l.id).sos], [3, a.id, 1000, false, b.id, true]);
  a.send({ t: 'dest', ...nice }); await until(() => !l.last('state').dest.by);
  a.send({ t: 'helper', id: null }); await until(() => b.last('state').helper === null); b.send({ t: 'dest' }); await calm(); assert.ok(g.dest);
  a.send({ t: 'helper', id: b.id }); await until(() => g.helper); b.send({ t: 'leave' }); await until(() => l.last('state').helper === null);
});
run('chef coupé : le bras droit le remplace, choisit, et rend son rôle au retour', { handoverMs: 40 }, async s => {
  const [a, b, l, g] = await trio(s); a.send({ t: 'helper', id: l.id }); await until(() => g.helper === l.id);
  a.ws.terminate(); await until(() => b.last('state').lead === l.id); l.send({ t: 'dest', ...nice }); await until(() => g.dest);
  const a2 = await phone(s, { t: 'join', code: a.code, name: 'Ana', token: a.token }); await until(() => b.last('state').lead === a.id); assert.equal(a2.last('state').helper, l.id);
  a2.send({ t: 'leave' }); await until(() => b.last('state').lead === l.id && b.last('state').helper === null);
});
run('le bras droit est retrouvé après un redémarrage', {}, async s => {
  const secret = 'k'; let one = await startServer({ ...quiet, secret }), two;
  try {
    const [a, b] = await trio(one); a.send({ t: 'helper', id: b.id }); await until(() => a.last('ticket') && Buffer.from(a.last('ticket').ticket.split('.')[0], 'base64url').includes('"helper"')); const { ticket } = a.last('ticket'); one.close(); one = null;
    two = await startServer({ ...quiet, secret }); const back = await phone(two, { t: 'join', code: a.code, name: 'Ana', ticket }); assert.equal(back.last('state').helper, b.id); assert.equal(back.last('state').lead, a.id);
  } finally { one?.close(); two?.close(); }
});
const at = (p, lat) => p.send({ t: 'pos', lat, lon: 7.26, speed: 10 }), ride = (p, id) => p.last('state').members.find(m => m.id === id).ride;
run('dans sa voiture : règles, voix, départ du conducteur', {}, async s => {
  const [a, b, l, g] = await trio(s), of = p => g.members.get(p.id).ride;
  at(a, 43.7); at(l, 43.71); await until(() => g.members.get(l.id).pos && g.members.get(a.id).pos); l.send({ t: 'ride', id: a.id }); l.send({ t: 'ride', id: l.id }); l.send({ t: 'ride', id: 'x' }); await calm(); assert.equal(of(l), null, 'trop loin');
  at(l, 43.7001); l.send({ t: 'ride', id: a.id }); await until(() => ride(b, l.id) === a.id);
  b.send({ t: 'ride', id: l.id }); a.send({ t: 'ride', id: b.id }); b.send({ t: 'ride', off: l.id }); await calm(); assert.deepEqual([of(a), of(b), of(l)], [null, null, a.id], 'un seul niveau ; seul le conducteur détache');
  for (const p of [a, b, l]) p.send({ t: 'salon', on: true, mic: true }); await until(() => [...g.members.values()].every(p => p.salon));
  l.ws.send(Buffer.alloc(200, 1)); await until(() => b.bin.length); assert.equal(a.bin.length, 0, 'pas d’écho dans la voiture'); b.ws.send(Buffer.alloc(200, 1)); await until(() => a.bin.length && l.bin.length);
  a.send({ t: 'ride', off: l.id }); await until(() => !ride(b, l.id)); l.ws.send(Buffer.alloc(200, 1)); await until(() => a.bin.length === 2);
  l.send({ t: 'ride', id: a.id }); await until(() => of(l)); a.send({ t: 'leave' }); await until(() => of(l) === null);
});
run('descendu de la voiture : séparés tout seuls, mais pas pour un écart d’un instant', { apartMs: 300 }, async s => {
  const [a, , l, g] = await trio(s), of = () => g.members.get(l.id).ride; at(a, 43.7); at(l, 43.7); l.send({ t: 'ride', id: a.id }); await until(of);
  at(l, 43.71); await calm(); at(l, 43.7); await calm(); await calm(); await calm(); assert.equal(of(), a.id); at(l, 43.71); await calm(); assert.equal(of(), a.id); await until(() => !of() && !ride(a, l.id));
});
test('une voiture, un seul repère, une seule alerte', () => {
  const p = (id, lat, x) => ({ id, name: id, lat, lon: 7, online: true, age: 0, ...x }), off = { age: 90_000 };
  const st = (me, ...members) => ({ me, lead: 'max', limit: 1000, members }), max = p('max', 43), see = s => { const c = carpool(s); return [[...c.hidden], [...c.more], c.cars]; };
  assert.deepEqual(see(st('max', max, p('ana', 43), p('léa', 43, { ride: 'ana' }), p('tom', 43, { ride: 'ana' }))), [['léa', 'tom'], [['ana', 2]], 2]);
  assert.deepEqual(see(st('léa', max, p('ana', 43), p('léa', 43, { ride: 'ana' }))), [['ana'], [['léa', 1]], 2]); // dans ma voiture, c'est moi
  assert.deepEqual(see(st('max', max, p('ana', 43, off), p('léa', 43, { ride: 'ana' }))), [[], [], 2]);
  assert.deepEqual(see(st('max', max, p('ana', 43), p('léa', 43, { ride: 'ana', sos: {} }))), [[], [], 2]);
  assert.deepEqual(see(st('léa', max, p('ana', 43), p('léa', 43, { ride: 'ana', ...off }))), [[], [], 2]); // jamais mon propre repère
  const said = (...m) => watch(new Map(), st('max', max, ...m)).map(e => e.id + ' ' + e.type);
  assert.deepEqual(said(p('ana', 43.1), p('léa', 43.1, { ride: 'ana' })), ['ana far']);
  assert.deepEqual(said(p('ana', 43.1, off), p('léa', 43.1, { ride: 'ana' })), ['léa far']);
  assert.deepEqual(said(p('ana', 43, off), p('léa', 43, { ride: 'ana', ...off })), ['ana lost']);
});
