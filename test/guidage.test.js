import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server.js';
import { shape, queue } from '../trace.js';
import { piece, metres, remaining, track, watch } from '../public/logic.js';
import { fresher, keeps, sameWay, strays, way } from '../public/guidage.js';

test('tracé allégé : moins de points, jamais loin de la route, virages à leur vraie place', () => {
  const pts = Array.from({ length: 20_000 }, (_, i) => [+(2 + i * 2e-4).toFixed(6), +(48 + Math.sin(i / 90) * .01 + Math.sin(i / 7) * 1e-5).toFixed(6)]), len = track(pts).len;
  const places = [pts[40], pts[9000], [0, 0], pts[19_999]], { line, at } = shape(pts, places, len * 1.01), t = track(line);
  assert.ok(line.length < 2500, `${line.length} points`);
  for (let i = 0; i < pts.length; i += 97) assert.ok(remaining(t, { lon: pts[i][0], lat: pts[i][1] }).off < 7);
  // Côté téléphone : at * longueur du tracé / mètres annoncés.
  for (const i of [0, 1, 3]) assert.ok(Math.abs(remaining(t, { lon: places[i][0], lat: places[i][1] }).at - at[i] * t.len / (len * 1.01)) < 5);
  assert.equal(at[2], null, 'virage introuvable : la distance donnée par le service reste');
  assert.equal(shape([[2, 48], [2, 48]], [[2, 48]], 0).line.length, 2);
});
test('file : groupes d’abord, un tour sur quatre aux autres, demandes périmées retirées, attente annoncée', async () => {
  const q = queue(9, 0, 1000), done = [], waits = []; let go; const first = q(() => new Promise(r => { go = r; })), one = (n, o) => q(async () => done.push(n), o).catch(e => done.push(n + (e.busy ? ' pleine' : e.dropped ? ' retirée' : '?')));
  let useful = true; const all = [one('s1', { solo: true }), one('s2', { solo: true }), one('x', { still: () => useful }), ...[1, 2, 3, 4, 5].map(i => one('g' + i, i === 5 ? { wait: n => waits.push(n) } : {})), one('s3', { solo: true }), one('trop')];
  useful = false; go(); await first; await Promise.all(all);
  assert.ok(done.includes('trop pleine') && done.includes('x retirée')); assert.deepEqual(done.filter(d => !d.includes(' ')), ['g1', 'g2', 's1', 'g3', 'g4', 'g5', 's2', 's3']); assert.equal(waits.length, 1); assert.ok(waits[0] >= 5);
  await assert.rejects(q(async () => { throw new Error('panne'); }), /panne/); assert.equal(await q(async () => 7), 7, 'une panne ne bloque pas la file');
});

const m = (id, o) => ({ id, name: id, lat: 48, lon: 2, speed: 20, age: 0, online: true, ...o });
test('ma position vient du téléphone ; sans nouvelles, les amis vieillissent', () => {
  const base = { me: 'a', got: 1000, members: [m('a', { age: 9000 }), m('b', { age: 500 })] };
  const [a, b] = fresher(base, { lat: 49, lon: 3, speed: 5, heading: 90, at: 40_000 }, 41_000).members;
  assert.deepEqual([a.lat, a.age, a.speed], [49, 1000, 5]); assert.equal(b.age, 40_500); assert.equal(base.members[1].age, 500);
  assert.equal(fresher(base, { lat: 49, at: 0 }, 60_000).members[0].lat, 48, 'une vieille position ne remplace rien');
});
test('nouveau tracé du chef : celui de derrière garde l’ancien', () => {
  const old = way({ line: [[2, 48], [2, 48.1]], metres: 11_000, seconds: 600, steps: [['fin', 11_000, '']] }), now = way({ line: [[2.01, 48.02], [2, 48.1]], metres: 9000, seconds: 500 });
  assert.ok(Math.abs(old.steps[0].at - old.len) < 1);
  assert.ok(keeps(old, now, { lat: 48.01, lon: 2 })); assert.ok(!keeps(old, now, { lat: 48.01, lon: 2.02 })); assert.ok(!keeps(old, now, { lat: 48.0999, lon: 2 })); assert.ok(!keeps(null, now, { lat: 48, lon: 2 }) && !keeps(old, now, null));
  assert.ok(sameWay(old, { line: old.line.map(p => [...p]), seconds: 600 })); assert.ok(!sameWay(old, now) && !sameWay(null, old) && !sameWay(old, null));
});
test('« autre route » : seulement hors de tous les tracés, en roulant, assez longtemps, une seule fois', () => {
  const ways = [track([[2, 48], [2, 48.1]]), track([[2.05, 48], [2.05, 48.1]])], seen = new Map(), go = (o, t) => strays(seen, [m('chef', { lon: 3 }), m('b', o)], ways, 'chef', t);
  assert.deepEqual(go({ lon: 2.05 }, 0), []); assert.deepEqual(go({ lon: 2.02 }, 1000), []); assert.deepEqual(go({ lon: 2.02 }, 15_000), []); assert.deepEqual(go({ lon: 2.02 }, 16_000), ['b']); assert.deepEqual(go({ lon: 2.02 }, 90_000), []);
  go({}, 91_000); go({ lon: 2.02 }, 92_000); go({ lon: 2.02, speed: 0 }, 100_000); assert.deepEqual(go({ lon: 2.02 }, 110_000), [], 'arrêt à la station : on recompte');
});
test('décrochage confirmé après 8 s, retour annoncé seulement si le départ l’a été', () => {
  const st = new Map(), at = (lat, t) => watch(st, { lead: 'a', limit: 1000, members: [m('a'), m('b', { lat })] }, 8000, t).map(e => e.type);
  assert.deepEqual(at(48.02, 0), []); assert.deepEqual(at(48.02, 7000), []); assert.deepEqual(at(48, 7500), []); assert.deepEqual(at(48.02, 8500), []); assert.deepEqual(at(48.02, 16_500), ['far']); assert.deepEqual(at(48, 17_000), ['back']);
});

const until = async (f, ms = 4000) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error('rien reçu : ' + f); await new Promise(r => setTimeout(r, 15)); } };
async function phone(port, first) { const ws = new WebSocket(`ws://localhost:${port}/live`), got = []; ws.on('message', (d, bin) => bin || got.push(JSON.parse(d))); await new Promise(r => ws.on('open', r)); const send = x => ws.send(JSON.stringify(x)); send(first); const me = await until(() => got.find(x => x.t === 'in')); return { ws, got, send, me, all: t => got.filter(x => x.t === t), last: t => got.filter(x => x.t === t).at(-1) }; }
test('serveur : recalcul vers la destination partagé, réponse à chaque demande, « on t’attend » à une seule personne', async () => {
  const asked = []; let fail = false;
  const geo = { search: async () => [], route: async (a, b, o) => { asked.push(b.lat); if (fail) throw new Error('panne'); o?.wait?.(90); return { line: [[a.lon, a.lat], [b.lon, b.lat]], metres: 1000, seconds: 60, steps: [] }; } };
  const s = await startServer({ base: null, tickMs: 30, geo });
  try {
    const a = await phone(s.port, { t: 'create', name: 'Ana' }), b = await phone(s.port, { t: 'join', code: a.me.code, name: 'Bob' }), c = await phone(s.port, { t: 'join', code: a.me.code, name: 'Cléo' });
    b.send({ t: 'rejoin' }); assert.equal((await until(() => b.last('mine'))).route, null, 'sans position : une réponse quand même');
    a.send({ t: 'pos', lat: 43.7, lon: 7.3 }); b.send({ t: 'pos', lat: 43.6, lon: 7.2 }); c.send({ t: 'pos', lat: 43.6, lon: 7.2001 }); a.send({ t: 'dest', lat: 44, lon: 7.4, name: 'Col' });
    await until(() => c.last('route')?.route && c.last('state')?.members.every(p => p.lat)); assert.equal(c.last('queue').s, 90); asked.length = 0;
    b.send({ t: 'rejoin', to: 'dest' }); const r = await until(() => b.all('mine')[1]); assert.equal(r.to, 'dest'); assert.deepEqual(asked, [44]);
    c.send({ t: 'rejoin', to: 'dest' }); assert.ok((await until(() => c.last('mine'))).route); assert.equal(asked.length, 1, 'même route : un seul calcul');
    b.send({ t: 'rejoin' }); assert.ok(!(await until(() => b.all('mine')[2])).to); b.send({ t: 'rejoin' }); assert.ok((await until(() => b.all('mine')[3])).route); assert.deepEqual(asked, [44, 43.7]);
    fail = true; c.send({ t: 'rejoin' }); assert.equal((await until(() => c.all('mine')[1])).route, null); c.send({ t: 'rejoin' }); await until(() => c.all('mine')[2]); assert.equal(asked.length, 3, 'une panne ne se martèle pas');
    b.send({ t: 'wait', id: c.me.id }); a.send({ t: 'wait', id: b.me.id }); a.send({ t: 'wait', id: b.me.id }); await until(() => b.last('waited'));
    a.send({ t: 'say', k: 'ok' }); await until(() => b.last('said') && c.last('said')); assert.equal(b.all('waited').length, 1); assert.ok(!c.last('waited') && !a.last('waited'));
  } finally { await s.close(); }
});
test('file pleine : ce n’est pas un échec', async () => {
  let n = 0; const geo = { search: async () => [], route: async () => { n++; throw Object.assign(new Error('pleine'), { busy: true }); } }, s = await startServer({ base: null, tickMs: 30, geo });
  try { const a = await phone(s.port, { t: 'create', name: 'Ana' }); a.send({ t: 'pos', lat: 43.7, lon: 7.3 }); a.send({ t: 'dest', lat: 44, lon: 7.4 }); await until(() => n); const g = s.groups.get(a.me.code); assert.ok(!g.fails); await until(() => !g.planning); assert.ok(g.planned > Date.now()); } finally { await s.close(); }
});
test('morceau du tracé à dessiner : il commence à ma place et finit au bout', () => {
  const t = track([[2, 48], [2, 48.01], [2, 48.02], [2.01, 48.02]]), l = piece(t, 500, t.len);
  assert.ok(Math.abs(metres({ lon: 2, lat: 48 }, { lon: l[0][0], lat: l[0][1] }) - 500) < 2); assert.deepEqual(l.slice(1, 3), [[2, 48.01], [2, 48.02]]); assert.equal(l.length, 4);
  assert.deepEqual(piece(t, t.len - .5, t.len), []); assert.equal(piece(t, -5, 100).length, 2);
});
