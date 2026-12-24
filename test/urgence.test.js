// Appel à l'aide : il part, il dit la vérité, il ne renaît pas.
import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server.js';
import { mine, spotOf, aged, lasting } from '../public/urgence.js';
const quiet = { base: null, tickMs: 25, secret: 'k', geo: { search: async () => [], route: async () => { throw new Error('coupé'); } } }, nap = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 3000) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error('rien reçu : ' + f); await nap(10); } };
async function phone(s, first) {
  const ws = new WebSocket(`ws://localhost:${s.port}/live`), p = { ws, got: [], send: m => ws.send(JSON.stringify(m)), last: t => p.got.filter(m => m.t === t).at(-1), of: id => p.last('state')?.members.find(m => m.id === id) };
  ws.on('message', d => p.got.push(JSON.parse(d))); ws.on('close', c => { p.closed = c; }); ws.on('error', () => {});
  await new Promise(r => ws.on('open', r)); p.send({ ...first, v: 2 }); p.me = await until(() => p.got.find(m => m.t === 'in' || m.t === 'no')); return p;
}
const crew = async (s, ...names) => { const a = await phone(s, { t: 'create', name: 'Ana' }), l = [a]; for (const name of names) l.push(await phone(s, { t: 'join', code: a.me.code, name })); return l; };
const run = (name, more, f) => test(name, async () => { const s = await startServer({ ...quiet, ...more }); try { await f(s); } finally { s.close(); } });

run('après une rafale, l’appel et le départ passent quand même', {}, async s => {
  const [a, b, c] = await crew(s, 'Bob', 'Zoé');
  for (const p of [b, c]) for (let i = 0; i < 60; i++) p.send({ t: 'say', k: 'ok' });
  b.send({ t: 'sos', on: true, n: 'x1' }); c.send({ t: 'leave' });
  await until(() => a.of(b.me.id)?.sos && !a.of(c.me.id));
});
run('reçu, j’y vais, puis répété : les accusés restent', {}, async s => {
  const [a, b] = await crew(s, 'Bob'); b.send({ t: 'sos', on: true, n: 'x1' }); await until(() => a.of(b.me.id)?.sos);
  assert.deepEqual(a.of(b.me.id).sos.got, []); b.send({ t: 'saw', id: b.me.id, n: 'x1' }); a.send({ t: 'saw', id: b.me.id, n: 'autre' }); await nap(80); assert.deepEqual(a.of(b.me.id).sos.got, []);
  a.send({ t: 'saw', id: b.me.id, n: 'x1' }); await until(() => b.of(b.me.id).sos.got[0] === a.me.id); a.send({ t: 'saw', id: b.me.id, n: 'x1', go: true }); await until(() => b.of(b.me.id).sos.coming.length);
  b.send({ t: 'sos', on: true, n: 'x1' }); await nap(80); assert.deepEqual(b.of(b.me.id).sos.coming, [a.me.id]);
  a.send({ t: 'saw', id: b.me.id, n: 'x1', go: false }); await until(() => !b.of(b.me.id).sos.coming.length); assert.equal(b.of(b.me.id).sos.got.length, 1);
});
run('arrêté par le chef : la personne le sait, même absente, et l’appel ne renaît pas', {}, async s => {
  const [a, b, c] = await crew(s, 'Bob', 'Zoé'); b.send({ t: 'sos', on: true, n: 'x1' }); await until(() => a.of(b.me.id)?.sos);
  c.send({ t: 'sos', on: false, id: b.me.id, n: 'x1' }); a.send({ t: 'sos', on: false, id: b.me.id, n: 'vieux' }); await nap(80); assert.ok(a.of(b.me.id).sos, 'ni un autre membre, ni un autre appel');
  b.ws.terminate(); await until(() => a.of(b.me.id).online === false); a.send({ t: 'sos', on: false, id: b.me.id, n: 'x1' }); await until(() => !a.of(b.me.id).sos);
  const b2 = await phone(s, { t: 'join', code: a.me.code, token: b.me.token, name: 'Bob' }); b2.send({ t: 'sos', on: true, n: 'x1' });
  assert.deepEqual(await until(() => b2.last('sosoff')), { t: 'sosoff', n: 'x1', name: 'Ana' }); await nap(80); assert.ok(!a.of(b.me.id).sos);
  b2.send({ t: 'sos', on: true, n: 'x2' }); await until(() => a.of(b.me.id).sos?.n === 'x2');
});
run('le lieu : dernier point imprécis, puis il suit la personne', { posMs: 150 }, async s => {
  const [a, b] = await crew(s, 'Bob'), sos = () => a.of(b.me.id)?.sos;
  b.send({ t: 'sos', on: true, n: 'x1', lat: 43.7, lon: 7.3, acc: 2400, ago: 60_000 }); await until(() => sos()); assert.equal(sos().acc, 2400); assert.ok(sos().ago >= 60_000);
  b.send({ t: 'pos', lat: 43.71, lon: 7.31 }); await until(() => sos().lat === 43.71); assert.equal(sos().acc, undefined); b.send({ t: 'pos', lat: 43.72, lon: 7.32 });
  await until(() => a.of(b.me.id).lat == null && sos().lat === 43.72); assert.ok(sos().ago >= 100);
});
run('quitter avec un appel : les autres l’apprennent', {}, async s => {
  const [a, b] = await crew(s, 'Bob'); b.send({ t: 'sos', on: true, n: 'x1' }); await until(() => a.of(b.me.id)?.sos); b.send({ t: 'leave' }); assert.equal((await until(() => a.last('sosleft'))).name, 'Bob');
});
run('fin des douze heures repoussée pendant un appel, jusqu’à la limite', { groupMs: 200, mostMs: 700 }, async s => {
  const [a, b] = await crew(s, 'Bob'); b.send({ t: 'sos', on: true, n: 'x1' }); await until(() => a.of(b.me.id)?.sos); await nap(300); assert.ok(!a.closed); await until(() => a.closed === 4002);
});
test('serveur redémarré : le téléphone apprend qu’il doit redire son appel', async () => {
  const s = await startServer(quiet), [a, b] = await crew(s, 'Bob'), t = (await until(() => b.last('ticket'))).ticket; assert.equal(b.me.back, undefined); s.close();
  const n = await startServer(quiet); try { assert.equal((await phone(n, { t: 'join', code: a.me.code, token: b.me.token, ticket: t })).me.back, true); } finally { n.close(); }
});
test('ancienne page : appel sans numéro, encore accepté', async () => {
  const s = await startServer(quiet); try { const [a, b] = await crew(s, 'Bob'); b.send({ t: 'sos', on: true }); await until(() => a.of(b.me.id)?.sos); b.send({ t: 'sos', on: false, id: b.me.id }); await until(() => !a.of(b.me.id).sos); b.send({ t: 'sos', on: true }); await until(() => a.of(b.me.id).sos); } finally { s.close(); }
});
test('la carte ne dit que ce qu’on sait', () => {
  const name = id => ({ a: 'Ana', m: 'Max' })[id], now = 1e12, say = o => mine({ name, now, online: true, ...o })[0];
  assert.equal(say({ urgent: { on: true, at: now - 9000 } }), 'Pas encore parti'); assert.equal(say({ urgent: { on: true, at: now - 9e5, late: true } }), 'Ton appel n’est pas parti');
  assert.equal(say({ sos: { got: [], coming: [] } }), 'Appel parti'); assert.equal(say({ sos: {} }), 'Appel parti'); assert.equal(say({ sos: { got: [] }, online: false }), 'Personne n’est connecté');
  assert.equal(say({ sos: { got: ['a', 'm', 'parti'], coming: [] } }), 'Reçu par Ana et Max'); assert.equal(say({ sos: { got: ['a', 'm'], coming: ['a'] } }), 'Ana arrive');
  assert.deepEqual(spotOf({ lat: 1, lon: 2, age: 5, sos: { lat: 9, lon: 9 } }), { lat: 1, lon: 2, ago: 5 }); assert.equal(aged({ acc: 2400, ago: 240_000 }), 'à 2 km près, il y a 4 min'); assert.equal(lasting(3_900_000), '1 h 05'); assert.equal(spotOf({ sos: {} }), null);
});
