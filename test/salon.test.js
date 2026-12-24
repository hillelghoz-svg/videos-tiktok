import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server.js';
import { Gate, pack, unpack } from '../public/salon.js';
import { Talk } from '../public/talk.js';
const wait = ms => new Promise(r => setTimeout(r, ms)), tone = (a, n = 1600, f = 220) => Float32Array.from({ length: n }, (_, i) => a * Math.sin(i * 2 * Math.PI * f / 16000));
test('salon : le son compressé reste fidèle, et tient dans la moitié de la place', () => {
  const t = tone(.4), a = pack(t), b = pack(t, a.i), back = unpack(b.bytes); assert.equal(b.bytes.length, 803);
  let err = 0, sum = 0; t.forEach((x, i) => { err += (x - back[i]) ** 2; sum += x * x; }); assert.ok(10 * Math.log10(sum / err) > 25);
  assert.equal(unpack(new Uint8Array([0, 0, 200, 1])), null); assert.equal(unpack(new Uint8Array(2)), null);
});
test('salon : le bruit de la route n’est pas envoyé, la voix oui', () => {
  const g = new Gate(), noise = () => Float32Array.from({ length: 1600 }, () => (Math.random() - .5) * .04); let n = 0;
  for (let i = 0; i < 60; i++) n += g.push(noise()).length; assert.ok(n < 10, 'bruit envoyé : ' + n);
  n = 0; for (let i = 0; i < 10; i++) n += g.push(tone(.2)).length; assert.equal(n, 12); // les deux paquets d'avant partent aussi
  n = 0; for (let i = 0; i < 20; i++) n += g.push(noise()).length; assert.ok(n <= 7);
});
test('salon : radio continue et vent grave retenus, voix du GPS aussi, sans couper qui parle déjà', () => {
  const f = 1600, radio = i => tone(.08, f, 500 + i % 3 * 90), wind = () => tone(.3, f, 40); let g = new Gate(), n = 0;
  for (let i = 0; i < 100; i++) { const k = g.push(radio(i)).length; if (i > 40) n += k; } assert.equal(n, 0, 'radio');
  g = new Gate(); for (let i = 0; i < 10; i++) g.push(tone(.001)); n = 0; for (let i = 0; i < 40; i++) n += g.push(wind()).length; assert.equal(n, 0, 'vent');
  g = new Gate(); const calm = () => { for (let i = 0; i < 12; i++) g.push(tone(.001)); }; calm();
  n = 0; for (let i = 0; i < 10; i++) n += g.push(tone(.2), false, true).length; assert.equal(n, 0, 'GPS envoyé');
  calm(); assert.equal(g.push(tone(.2)).length, 3); n = 0; for (let i = 0; i < 10; i++) n += g.push(tone(.2), false, true).length; assert.equal(n, 10, 'phrase coupée');
});
test('salon : le retard se rattrape dans les silences, jamais sur la voix ni juste avant un mot', () => {
  const t = new Talk({ currentTime: 0 }), calm = tone(.002), rise = calm.map((x, i) => i > 1200 ? x * 15 : x); t.next.set(32, .3);
  assert.deepEqual([tone(.2), calm, calm, rise, tone(.2)].map(f => t.late(32, f)), [false, false, true, false, false]);
  t.next.set(32, .1); assert.deepEqual([calm, calm].map(f => t.late(32, f)), [false, false]); // plus de retard : on garde tout
});
test('salon : on entend ceux qui ont le micro ouvert, sauf ceux qu’on a coupés', async () => {
  const s = await startServer({ base: null, tickMs: 30 });
  const phone = async m => { const ws = new WebSocket(`ws://localhost:${s.port}/live`), p = { ws, snd: [], said: 0, send: x => ws.send(JSON.stringify(x)) }; ws.on('message', (d, bin) => { if (bin) return p.snd.push(d[0]); d = JSON.parse(d); if (d.t === 'in') p.me = d; if (d.t === 'said') p.said++; if (d.t === 'state') p.state = d; }); await new Promise(r => ws.on('open', r)); p.send(m); while (!p.me) await wait(5); return p; };
  try {
    const a = await phone({ t: 'create', name: 'Ana' }), join = name => phone({ t: 'join', code: a.me.code, name }), b = await join('Bob'), c = await join('Zoé'), d = await join('Max'), all = [a, b, c, d];
    // Un message ordinaire suit le son sur la même connexion : quand il est arrivé partout, le son l'est aussi. Pas d'attente au hasard.
    const pass = async (p, before) => { const rest = all.filter(x => x !== p && x.ws.readyState === 1), n = rest.map(x => x.said); before?.(); p.send({ t: 'say', k: 'ok' }); while (rest.some((x, i) => x.said <= n[i])) await wait(5); };
    const talk = async p => { for (const x of all) x.snd = []; await pass(p, () => p.ws.send(Buffer.alloc(803))); return all.map(x => x.snd.length).join(''); };
    a.send({ t: 'salon', on: true, mic: true }); b.send({ t: 'salon', on: true, mic: false }); c.send({ t: 'salon', on: true, mic: true, deaf: [a.me.id] }); for (const x of [a, b, c]) await pass(x); await pass(d);
    assert.deepEqual(a.state.members.map(p => p.salon), [2, 1, 2, undefined]); assert.equal(new Set(a.state.members.filter(p => p.slot).map(p => p.slot)).size, 3);
    assert.equal(await talk(a), '0100'); // Zoé a coupé Ana, Max n'est pas dans le salon
    assert.equal(await talk(b), '0000'); assert.equal(await talk(c), '1100'); assert.equal(await talk(d), '0000');
    c.send({ t: 'salon', on: true, mic: true, deaf: [] }); await pass(c); assert.equal(await talk(a), '0110');
    a.send({ t: 'salon', on: true, mic: false }); await pass(a); assert.equal(await talk(a), '0000');
    c.ws.close(); while (a.state.members.find(p => p.id === c.me.id)?.salon) await wait(5); assert.equal(a.state.members.find(p => p.id === c.me.id).salon, undefined);
    a.send({ t: 'salon', on: true, deaf: 'x', mic: true }); await pass(a); assert.equal(await talk(a), '0100');
  } finally { s.close(); }
});
