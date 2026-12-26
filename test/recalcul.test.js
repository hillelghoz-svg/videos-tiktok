// Recalcul : pannes du service, second écart, téléphones partis, file partagée, secours, voies.
import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server.js';
import { queue } from '../trace.js';
import { route, lanes } from '../geo.js';
import { way, Stray } from '../public/guidage.js';

const M = 111195, K = Math.cos(48 * Math.PI / 180), at = (x, y) => [2 + x / M / K, 48 + y / M], nap = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 5000) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error('rien reçu : ' + f); await nap(15); } };
async function phone(port, first) { const ws = new WebSocket(`ws://localhost:${port}/live`), got = []; ws.on('message', (d, bin) => bin || got.push(JSON.parse(d))); await new Promise(r => ws.on('open', r)); const send = x => ws.send(JSON.stringify(x)); send(first); const me = await until(() => got.find(x => x.t === 'in')); return { ws, got, send, me, all: t => got.filter(x => x.t === t), last: t => got.filter(x => x.t === t).at(-1) }; }
const reply = (a, b) => ({ line: [[a.lon, a.lat], [b.lon, b.lat]], metres: 1000, seconds: 60, steps: [] });
const hush = async f => { const real = console.error; console.error = () => {}; try { await f(); } finally { console.error = real; } };

test('chaque nouveau tracé manqué : jamais plus de 20 s d’attente seul, 30 s et quelques en groupe ; sans réponse, on espace', () => {
  const drive = (alone, answered) => { const s = new Stray(), out = []; let w = way({ line: [at(0, 0), at(80, 0), at(80, 9000)], metres: 0, seconds: 1 }), due = null;
    for (let i = 0; i < 400; i++) { const x = i * 9, [lon, lat] = at(x, 0); if (due === i) { w = way({ line: [at(x, 0), at(x + 80, 0), at(x + 80, 9000)], metres: 0, seconds: 1 }); s.served(alone); } if (s.step([w], { lon, lat, speed: 9, heading: 90, acc: 8, age: 0 }, 1e9 + i * 1000, { goal: 9000, alone })) { out.push(i); if (answered) due = i + 2; } } return out.slice(1).map((x, i) => x - out[i]); };
  assert.ok(Math.max(...drive(true, true)) <= 21, String(drive(true, true))); assert.ok(Math.max(...drive(false, true)) <= 40, String(drive(false, true))); assert.ok(drive(true, false).includes(180));
});
test('au pas : la mauvaise rue se voit, un parking ou un GPS qui flotte non', () => {
  const w = () => way({ line: [at(0, 0), at(0, 9000)], metres: 0, seconds: 1 }), ride = (f, n, o, s = new Stray()) => { const r = w(), out = []; for (let i = 0; i < n; i++) { const [x, y, speed, heading, acc = 8] = f(i), [lon, lat] = at(x, y); if (s.step([r], { lon, lat, speed, heading, acc, age: 0 }, 1e9 + i * 1000, { goal: 5000, ...o })) out.push(i); } return out; };
  for (const alone of [true, false]) { const l = ride(i => [i * 3, 1000, 3, 90], 200, { alone }); assert.ok(l[0] >= 25 && l[0] <= 80, `${alone} ${l}`); }
  assert.deepEqual(ride(i => [120 + Math.sin(i / 9) * 30, 1000 + Math.cos(i / 9) * 30, 3, i * 6 % 360], 600, { alone: true }), [], 'tourne dans un parking');
  assert.deepEqual(ride(i => [200 + i % 7, 1000, i % 5 ? .4 : 2, 0], 900, { alone: true }), [], 'garé, le GPS flotte'); assert.deepEqual(ride(i => [120 + i * 1.4, 1000, 1.4, 90], 120, { alone: true }), [], 'à pied');
  assert.deepEqual(ride(i => [i * 3, 1000, 3, 90, 40], 300, { alone: true }), [], 'GPS imprécis');
});
test('file : un groupe qui demande vingt fois ne fait pas attendre l’autre ; la demande en cours et la pause comptent dans l’attente', async () => {
  const q = queue(50, 0, 1000), done = [], waits = []; let go; const first = q(() => new Promise(r => { go = r; })), one = (n, key, wait) => q(async () => done.push(n), { key, wait });
  const all = [...'12345'].map(i => one('a' + i, 'a')); all.push(one('b1', 'b', n => waits.push(n))); q.hold(1500); all.push(one('c1', 'c', n => waits.push(n))); assert.ok(q.held()); const t = Date.now(); go(); await first; await Promise.all(all);
  assert.ok(done.indexOf('b1') <= 1 && done.indexOf('c1') <= 2, String(done)); assert.ok(Date.now() - t > 1300, 'la pause est respectée'); assert.ok(waits[0] >= 8 && waits[1] >= 10, String(waits));
});
test('un raté du service pendant un recalcul : dix secondes, pas une minute', async () => hush(async () => {
  let mode = 'ok', n = 0; const geo = { search: async () => [], route: async (a, b) => { n++; if (mode === 'raté') { mode = 'ok'; throw new Error('503'); } return reply(a, b); } }, s = await startServer({ base: null, tickMs: 30, geo });
  try {
    const a = await phone(s.port, { t: 'create', name: 'Ana' }); a.send({ t: 'pos', lat: 48, lon: 2 }); a.send({ t: 'dest', lat: 49, lon: 2 }); const g = s.groups.get(a.me.code); await until(() => g.route); g.planned = 0; mode = 'raté';
    a.send({ t: 'reroute' }); await until(() => g.fails === 1 && !g.planning); assert.ok(g.planned <= Date.now()); g.planned -= 8100; const old = g.route; await until(() => g.route !== old, 1500); assert.equal(g.fails, 0); assert.equal(n, 3); a.ws.close();
  } finally { await s.close(); }
}));
test('second écart pendant un calcul : le départ est lu au dernier moment, et on recalcule si je ne suis pas sur le nouveau tracé', async () => {
  let gate = null; const seen = [], geo = { search: async () => [], route: async (a, b, o) => { if (gate === null) return reply(a, b); await new Promise(r => { gate = r; }); const p = o.from(); seen.push(p.lat); await new Promise(r => { gate = r; }); return reply(p, b); } }, s = await startServer({ base: null, tickMs: 30, geo, topSpeed: 1e9 });
  try {
    const a = await phone(s.port, { t: 'create', name: 'Ana' }); a.send({ t: 'pos', lat: 48, lon: 2 }); a.send({ t: 'dest', lat: 49, lon: 2 }); const g = s.groups.get(a.me.code), me = () => g.members.get(a.me.id); await until(() => g.route); g.planned = 0; gate = 0;
    a.send({ t: 'reroute' }); await until(() => gate); me().pos = { ...me().pos, lat: 48.01, lon: 2.01 }; let f = gate; gate = 0; f(); await until(() => gate); assert.deepEqual(seen, [48.01], 'là où elle est, pas là où elle était');
    me().pos = { ...me().pos, lat: 48.01, lon: 2.03 }; const asks = g.asks; a.send({ t: 'reroute' }); await until(() => g.asks > asks); f = gate; gate = 0; f(); await until(() => !g.planning); assert.equal(g.again, true, 'la seconde demande n’est pas perdue');
    g.planned = 0; await until(() => gate); f = gate; gate = 0; f(); await until(() => gate); a.send({ t: 'reroute' }); await until(() => g.asks > asks + 1); f = gate; gate = 0; f(); await until(() => !g.planning); assert.equal(g.again, false, 'déjà sur le nouveau tracé : rien de plus'); a.ws.close();
  } finally { await s.close(); }
});
test('tout le monde coupé : la demande en attente est abandonnée ; alterner « vers le chef » et « vers l’arrivée » est freiné', async () => {
  let still, n = 0; const geo = { search: async () => [], route: async (a, b, o) => { n++; still = o.still; return reply(a, b); } }, s = await startServer({ base: null, tickMs: 30, geo });
  try {
    const a = await phone(s.port, { t: 'create', name: 'Ana' }), b = await phone(s.port, { t: 'join', code: a.me.code, name: 'Bob' }), g = s.groups.get(a.me.code); a.send({ t: 'pos', lat: 48, lon: 2 }); b.send({ t: 'pos', lat: 48.2, lon: 2.3 }); a.send({ t: 'dest', lat: 49, lon: 2 }); await until(() => g.route && g.members.get(b.me.id).pos);
    n = 0; for (let i = 0; i < 12; i++) { g.members.get(b.me.id).back = null; g.tours = []; b.send(i % 2 ? { t: 'rejoin' } : { t: 'rejoin', to: 'dest' }); await nap(60); } assert.equal(n, 2, 'deux calculs, puis on attend'); await until(() => b.all('mine').length >= 2);
    assert.equal(still(), true); b.ws.close(); await until(() => !g.members.get(b.me.id).ws); assert.equal(still(), true, 'coupé un instant'); g.members.get(b.me.id).left -= 11_000; assert.equal(still(), false); a.ws.close();
  } finally { await s.close(); }
});
test('tracé de secours : remplacé par le vrai dès que possible, sans y revenir', async () => {
  const opts = []; const geo = { search: async () => [], route: async (a, b, o) => { opts.push(o.secours); return { ...reply(a, b), ...(opts.length === 1 && { secours: true }) }; } }, s = await startServer({ base: null, tickMs: 30, geo });
  try { const a = await phone(s.port, { t: 'create', name: 'Ana' }); a.send({ t: 'pos', lat: 48, lon: 2 }); a.send({ t: 'dest', lat: 49, lon: 2 }); const g = s.groups.get(a.me.code); await until(() => g.route?.secours); await nap(150); assert.equal(opts.length, 1); g.planned -= 46_000; await until(() => g.route && !g.route.secours); await nap(100); assert.deepEqual(opts, [undefined, false]); a.ws.close(); } finally { await s.close(); }
});
test('voies : seulement quand tout concorde', () => {
  const l = (...x) => x.map(([i, valid]) => ({ indications: i.split('+'), valid })), S = 'straight', R = 'right', L = 'left';
  assert.deepEqual(lanes(l([S, false], [S + '+right', true], [R, true]), 'd'), [['s', 0], ['d', 1], ['d', 1]]); assert.deepEqual(lanes(l([L, true], ['none', false]), 'g'), [['g', 1], ['s', 0]]); assert.deepEqual(lanes(l(['none', false], ['slight right', true]), 'ld'), [['s', 0], ['ld', 1]]);
  assert.equal(lanes(l([R, true], [R, true]), 'd'), null, 'toutes bonnes : rien à dire'); assert.equal(lanes(l([R, true], [S, false], [R, true]), 'd'), null); assert.equal(lanes(l([R, true], [S, false]), 'd'), null, 'du mauvais côté'); assert.equal(lanes(l([S, false], [L, true]), 'd'), null); assert.equal(lanes(l([S, false], [R, true]), 'r2'), null); assert.equal(lanes(undefined, 'd'), null);
  const w = way({ line: [at(0, 0), at(0, 900)], metres: 900, seconds: 60, steps: [['d', 400, 'Rue A', 0, [['s', 0], ['d', 1]]], ['r2', 600, '', 30]] }); assert.deepEqual([w.steps[0].lanes.length, w.steps[0].ring, w.steps[1].ring, w.steps[1].lanes], [2, undefined, 30, undefined]);
});
// En dernier : la pause d'OSRM reste en mémoire.
test('OSRM refuse : une seule demande, le secours donne le tracé sans virages, puis plus rien chez OSRM pendant la pause', async () => hush(async () => {
  const real = globalThis.fetch, seen = []; let far = false;
  globalThis.fetch = async u => { u = new URL(u); seen.push(u); if (!/geopf/.test(u.host)) return new Response('', { status: 429, headers: { 'retry-after': '40' } }); const o = far ? .05 : 0;
    return new Response(JSON.stringify({ distance: 1000, duration: 90, geometry: { coordinates: [[2 + o, 48], [2 + o, 48.005], [2 + o, 48.01]] }, portions: [{ steps: [{ distance: 1000, duration: 90, instruction: { type: 'fork', modifier: 'slight left' } }] }] })); };
  try {
    const a = { lat: 48, lon: 2, speed: 25, heading: 0 }, b = { lat: 48.01, lon: 2 }, r = await route(a, b); assert.equal(r.secours, true); assert.deepEqual(r.steps, [['fin', 1000, '']]); assert.equal(r.seconds, 90); assert.deepEqual(seen.map(u => /geopf/.test(u.host)), [false, true]);
    assert.ok(!/heading|bearing/.test(seen[1].href)); seen.length = 0; await route(a, b); assert.deepEqual(seen.map(u => /geopf/.test(u.host)), [true], 'OSRM se repose');
    // Tracé parti ailleurs, ou dans l'autre sens sur voie rapide : refusé. Hors de France, l'IGN ne reçoit rien.
    let end = false; const still = () => !end, no = p => { end = false; const l = route(p, b, { still }); setTimeout(() => { end = true; }, 2500); return assert.rejects(l, e => e.dropped); }; await no({ ...a, heading: 180 }); far = true; await no(a);
    seen.length = 0; far = false; end = false; setTimeout(() => { end = true; }, 300); await assert.rejects(route({ lat: 45.07, lon: 7.6 }, { lat: 45.1, lon: 7.7 }, { still }), e => e.dropped); assert.equal(seen.length, 0);
  } finally { globalThis.fetch = real; }
}));
