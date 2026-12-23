import test from 'node:test';
import assert from 'node:assert/strict';
import { ahead, remaining, track } from '../public/logic.js';
const mem = new Map();
globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) };
const { Trip, trips, forget, recover, time, laggard, trimmed, publicTitle } = await import('../public/trip.js');
const at = m => ({ lat: 43 + m / 111195, lon: 7 });

test('trajet : distance, temps total, pause et historique', () => {
  const t = new Trip({ code: 'X' }); let ms = 0, m = 0;
  for (let i = 0; i < 100; i++) t.add(at(m += 20), ms += 1000);
  for (let i = 0; i < 300; i++) t.add(at(m + (i % 2) * 5), ms += 1000); // 5 min à l'arrêt, le GPS tremble
  for (let i = 0; i < 100; i++) t.add(at(m += 20), ms += 1000);
  t.met(['Sam']); t.far('Sam'); t.far('Sam');
  const d = t.finish();
  assert.ok(Math.abs(d.m - 3980) < 40, d.m); assert.equal(d.ms, 499_000); assert.equal(d.stops, 1); assert.ok(d.stopped >= 299_000);
  assert.deepEqual(laggard(d), ['Sam', 2]); assert.equal(trips().length, 1); assert.equal(d.code, undefined);
  forget(d.id); assert.equal(trips().length, 0);
});
test('trajet interrompu retrouvé, trajet trop court ignoré', () => {
  const t = new Trip({ code: 'Y', start: 5 }); t.add(at(0), 0); t.add(at(500), 20_000); t.saved = 0; t.add(at(900), 40_000);
  recover('Y'); assert.equal(trips().length, 0); assert.ok(Trip.resume('Y')); recover(null); assert.equal(trips().length, 1);
  assert.equal(new Trip({}).finish(), null); assert.equal(time(65 * 60_000), '1 h 05');
});
test('reste à parcourir et danger devant', () => {
  const r = track([[7, 43], [7, 43.1]]), a = remaining(r, { lat: 43.05, lon: 7.001 });
  assert.ok(Math.abs(a.left - 5641) < 60 && Math.abs(a.off - 81) < 3);
  const me = { ...at(0), speed: 15, heading: 0 };
  assert.ok(ahead(me, at(800)) > 700); assert.equal(ahead(me, at(-800)), null); assert.equal(ahead(me, at(5000)), null); assert.equal(ahead(me, { ...at(-800), r: 1500 }), 0);
});

test('affiche : ni adresse, ni départ, ni arrivée exacts', () => {
  const pts = Array.from({ length: 101 }, (_, i) => [7, 43 + i * 100 / 111195]), t = trimmed(pts, 500);
  assert.ok([5, 6].includes(pts.indexOf(t[0])) && [94, 95].includes(pts.indexOf(t.at(-1)))); assert.deepEqual(trimmed([], 500), []);
  const n = dest => publicTitle({ dest, start: 0 });
  assert.match(n('12 Rue des Lilas'), /^Virée/); assert.match(n('Rue des Lilas'), /^Virée/); assert.match(n(null), /^Virée/); assert.equal(n('Monaco'), 'Direction Monaco');
});

test('hors réseau : distance gardée, pas de fausse pause ; saut du GPS ignoré ; mémoire abîmée ou pleine', () => {
  const t = new Trip({}); t.add(at(0), 0); t.add(at(100), 5000); t.add(at(6100), 245_000);
  assert.equal(Math.round(t.d.m / 100), 61); assert.equal(t.d.stops, 0);
  t.add(at(9500), 246_000); t.add(at(6110), 247_000); t.add(at(6200), 252_000);
  assert.equal(Math.round(t.d.m / 100), 62);
  mem.set('trajet', '{"code":"Q"}'); assert.equal(Trip.resume('Q'), null); recover('Z');
  const set = localStorage.setItem; localStorage.setItem = () => { throw new Error('plein'); };
  assert.equal(t.finish().lost, true); localStorage.setItem = set;
});
