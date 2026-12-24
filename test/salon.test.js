import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server.js';
import { Gate, pack, unpack } from '../public/salon.js';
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
test('salon : on entend ceux qui ont le micro ouvert, sauf ceux qu’on a coupés', async () => {
  const s = await startServer({ base: null, tickMs: 30 });
  const phone = async m => { const ws = new WebSocket(`ws://localhost:${s.port}/live`), p = { ws, snd: [], send: x => ws.send(JSON.stringify(x)) }; ws.on('message', (d, bin) => { if (bin) return p.snd.push(d[0]); d = JSON.parse(d); if (d.t === 'in') p.me = d; if (d.t === 'state') p.state = d; }); await new Promise(r => ws.on('open', r)); p.send(m); while (!p.me) await wait(5); return p; };
  try {
    const a = await phone({ t: 'create', name: 'Ana' }), join = name => phone({ t: 'join', code: a.me.code, name }), b = await join('Bob'), c = await join('Zoé'), d = await join('Max'), all = [a, b, c, d];
    const talk = async p => { for (const x of all) x.snd = []; p.ws.send(Buffer.alloc(803)); await wait(60); return all.map(x => x.snd.length).join(''); };
    a.send({ t: 'salon', on: true, mic: true }); b.send({ t: 'salon', on: true, mic: false }); c.send({ t: 'salon', on: true, mic: true, deaf: [a.me.id] }); await wait(60);
    assert.deepEqual(a.state.members.map(p => p.salon), [2, 1, 2, undefined]); assert.equal(new Set(a.state.members.filter(p => p.slot).map(p => p.slot)).size, 3);
    assert.equal(await talk(a), '0100'); // Zoé a coupé Ana, Max n'est pas dans le salon
    assert.equal(await talk(b), '0000'); assert.equal(await talk(c), '1100'); assert.equal(await talk(d), '0000');
    c.send({ t: 'salon', on: true, mic: true, deaf: [] }); await wait(40); assert.equal(await talk(a), '0110');
    a.send({ t: 'salon', on: true, mic: false }); await wait(40); assert.equal(await talk(a), '0000');
    c.ws.close(); await wait(60); assert.equal(a.state.members.find(p => p.id === c.me.id).salon, undefined);
    a.send({ t: 'salon', on: true, deaf: 'x', mic: true }); await wait(40); assert.equal(await talk(a), '0100');
  } finally { s.close(); }
});
