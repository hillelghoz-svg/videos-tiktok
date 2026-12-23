import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { track, onRoad } from '../public/logic.js';
import { startServer } from '../server.js';
// Route vers le nord puis vers l'est.
const r = track([[7, 43], [7, 43.01], [7.02, 43.01]]);
test('à l’arrêt, la voiture est posée sur la route et dans son sens', () => {
  const p = onRoad(r, { lat: 43.005, lon: 7.0001, speed: 0, heading: null });
  assert.ok(Math.abs(p.heading) < 1 || p.heading > 359); assert.ok(Math.abs(p.lon - 7) < 1e-6);
  assert.ok(Math.abs(onRoad(r, { lat: 43.01, lon: 7.01, speed: 0 }).heading - 90) < 1);
  assert.ok(Math.abs(onRoad(r, { lat: 43.01, lon: 7.02, speed: 0 }).heading - 90) < 1, 'au bout de la route');
});
test('hors de la route ou à contresens, le GPS garde la main', () => {
  const loin = { lat: 43.005, lon: 7.01, speed: 0, heading: 10 }; assert.equal(onRoad(r, loin), loin);
  const demi = { lat: 43.005, lon: 7, speed: 12, heading: 180 }; assert.equal(onRoad(r, demi), demi);
  const range = { lat: 43.005, lon: 7, speed: 0, heading: 180 }; assert.equal(onRoad(r, range), range, 'arrêté après un demi-tour');
  const sans = { lat: null }; assert.equal(onRoad(r, sans), sans); assert.equal(onRoad(null, demi), demi);
});
test('on ne change de prénom et de véhicule que seul dans son groupe', async () => {
  const s = await startServer({ base: null, tickMs: 30 });
  const phone = async m => { const ws = new WebSocket(`ws://localhost:${s.port}/live`), got = []; ws.on('message', (d, bin) => bin || got.push(JSON.parse(d))); await new Promise(r => ws.on('open', r)); ws.send(JSON.stringify(m)); return { ws, got, last: () => got.filter(g => g.t === 'state').at(-1) }; };
  const wait = async f => { for (let i = 0; i < 100; i++) { const v = f(); if (v) return v; await new Promise(r => setTimeout(r, 30)); } throw new Error('rien reçu'); };
  try {
    const a = await phone({ t: 'create', name: 'Moi', color: 0 }), code = (await wait(a.last)).code;
    a.ws.send(JSON.stringify({ t: 'face', name: 'Ana', car: 'moto', color: 3, skin: 1 }));
    const me = await wait(() => a.last().members.find(p => p.name === 'Ana')); assert.equal(me.car, 'moto'); assert.equal(me.color, 3);
    await phone({ t: 'join', code, name: 'Bob', color: 1 }); await wait(() => a.last().members.length === 2);
    a.ws.send(JSON.stringify({ t: 'face', name: 'Bobby', skin: 2 }));
    await wait(() => a.last().members.find(p => p.skin === 2)); assert.ok(!a.last().members.some(p => p.name === 'Bobby'));
  } finally { await s.close(); }
});
