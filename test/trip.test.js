import test from 'node:test';
import assert from 'node:assert/strict';
import { ahead, remaining, track } from '../public/logic.js';
const mem = new Map();
globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) };
const { Trip, usual, trips, forget, recover, time, laggard, trimmed, publicTitle } = await import('../public/trip.js');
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
test('trajets seul : leur propre limite, les virées restent ; une pause survit à un rechargement', () => {
  mem.clear(); const one = (i, who) => { const t = new Trip({ code: 'Z', start: 1000 + i }); t.met(who); let ms = 0; for (let k = 0; k < 30; k++) t.add(at(k * 20), ms += 1000); return t.finish(); };
  one(0, ['Sam']); for (let i = 1; i < 61; i++) one(i, []);
  assert.equal(trips().filter(t => t.friends.length).length, 1); assert.equal(trips().filter(t => !t.friends.length).length, 50); assert.equal(trips()[0].start, 1060);
  const real = globalThis.localStorage.setItem; globalThis.localStorage.setItem = (k, v) => { if (v.length > 9000) throw new Error('plein'); real(k, v); }; // mémoire pleine
  assert.equal(one(99, []).lost, false); globalThis.localStorage.setItem = real; assert.equal(trips()[0].start, 1099); assert.ok(trips().some(t => t.friends.length));
  let t = new Trip({ code: 'P' }), ms = 0, m = 0; for (let i = 0; i < 50; i++) t.add(at(m += 20), ms += 1000); t.save();
  t = Trip.resume('P'); t.add(at(m), ms += 600_000); for (let i = 0; i < 50; i++) t.add(at(m += 20), ms += 1000);
  const d = t.finish(); assert.equal(d.stops, 1); assert.ok(d.stopped >= 600_000, d.stopped); assert.equal(d.park, undefined); assert.equal(d.moved, undefined);
});
test('seul : le trajet commence en partant, finit à l’arrivée ou après une heure garé', () => {
  mem.clear(); const T = 1e9; let t = new Trip({ code: 'S', wait: true }), ms = T, m = 0;
  for (let i = 0; i < 100; i++) t.add(at((i % 2) * 30), ms += 60_000); t.add(null, ms += 60_000); assert.equal(t.d.ms, 0); assert.equal(t.d.m, 0); assert.equal(t.parked(at(0), ms), false);
  for (let i = 0; i < 200; i++) { m += 20; assert.equal(t.parked(at(m), ms + 1000), false); t.add(at(m), ms += 1000); }
  const done = t.d.ms; assert.ok(done >= 180_000 && done <= 201_000, done);
  t.arrive(at(m)); for (let i = 0; i < 30; i++) t.add(at(m + 200), ms += 60_000);
  let d = t.finish(); assert.equal(d.ms, done); assert.ok(Math.abs(d.m - 3980) < 60, d.m); assert.equal(d.pts.length <= 201, true);
  t = new Trip({ code: 'S' }); m = 0; for (let i = 0; i < 200; i++) { m += 20; t.parked(at(m), ms + 1000); t.add(at(m), ms += 1000); }
  let over = false; for (let i = 0; i < 70 && !over; i++) { ms += 60_000; over = t.parked(at(m + (i % 2) * 40), ms); if (!over) t.add(at(m + (i % 2) * 40), ms); }
  assert.ok(over); d = t.finish(); assert.ok(d.ms <= 200_000, d.ms); assert.ok(d.m > 3700);
});
test('« d’habitude » : cinq trajets semblables au moins, une fourchette', () => {
  const now = new Date(2026, 11, 22, 8, 0).getTime(), day = (d, h, min, to = at(9000)) => ({ start: new Date(2026, 11, d, h, 10).getTime(), ms: min * 60_000, m: 9000, pts: [[7, at(0).lat], [7, to.lat]] });
  const l = [day(21, 8, 31), day(18, 8, 33), day(17, 7, 36), day(16, 9, 38), day(15, 8, 90)];
  assert.equal(usual(l.slice(1), at(0), at(9000), now), null); assert.deepEqual(usual(l, at(50), at(9100), now), [30, 40]);
  assert.equal(usual(l, at(50), at(5000), now), null); assert.equal(usual(l, null, at(9000), now), null);
  assert.equal(usual([...l.slice(1), day(20, 8, 31)], at(0), at(9000), now), null); // un dimanche ne compte pas pour un mardi
  assert.equal(usual([...l.slice(1), day(21, 18, 31)], at(0), at(9000), now), null);
});
