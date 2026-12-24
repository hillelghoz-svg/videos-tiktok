import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server.js';
import { km, metres, watch } from '../public/logic.js';

function client(port, opts) {
  const ws = new WebSocket(`ws://localhost:${port}/live`, opts), got = [], waits = [];
  ws.on('message', (d, bin) => { if (bin) return; got.push(JSON.parse(d)); waits.forEach(f => f()); });
  ws.on('error', () => {});
  const until = f => new Promise((ok, no) => {
    const check = () => { const m = got.find(f); if (m) { got.splice(0, got.indexOf(m) + 1); clearTimeout(t); waits.splice(waits.indexOf(check), 1); ok(m); } };
    const t = setTimeout(() => no(new Error('rien reçu : ' + f)), 3000);
    waits.push(check); check();
  });
  return { ws, until, open: new Promise(r => ws.on('open', r)), closed: new Promise(r => ws.on('close', r)), send: m => ws.send(JSON.stringify(m)) };
}
const run = (name, opts, f) => test(name, async () => { const s = await startServer({ tickMs: 50, ...opts }); try { await f(s); } finally { s.close(); } });
async function make(s, name = 'Ana') { const c = client(s.port); await c.open; c.send({ t: 'create', name }); return [c, await c.until(m => m.t === 'in')]; }
async function join(s, code, name, token) { const c = client(s.port); await c.open; c.send({ t: 'join', code, name, token }); return [c, await c.until(m => m.t === 'in' || m.t === 'no')]; }

run('deux personnes se voient avec le code', {}, async s => {
  const [a, g] = await make(s), [b, me] = await join(s, g.code.toLowerCase(), 'Bob');
  b.send({ t: 'pos', lat: 43.7, lon: 7.3, speed: 10, heading: 90 });
  const st = await a.until(m => m.t === 'state' && m.members.some(p => p.id === me.id && p.lat));
  assert.equal(st.members.length, 2); assert.equal(st.lead, g.id);
  assert.ok(!JSON.stringify(st).includes(me.token), 'le jeton secret ne doit pas être diffusé');
});
run('un mauvais code est refusé, puis freiné', { joinsPerMinute: 3 }, async s => {
  for (let i = 0; i < 3; i++) assert.equal((await join(s, 'ZZZZZZZZ', 'X'))[1].why, 'code');
  assert.equal((await join(s, 'ZZZZZZZZ', 'X'))[1].why, 'slow');
});
run('après une coupure on retrouve sa place', {}, async s => {
  const [a, g] = await make(s); await join(s, g.code, 'Bob');
  a.ws.terminate();
  const [, back] = await join(s, g.code, 'Ana', g.token);
  assert.equal(back.id, g.id); assert.equal(s.groups.get(g.code).members.size, 2);
});
run('le chef part : quelqu’un prend le relais, puis le groupe disparaît', {}, async s => {
  const [a, g] = await make(s), [b, me] = await join(s, g.code, 'Bob');
  a.send({ t: 'leave' });
  await b.until(m => m.t === 'state' && m.lead === me.id && m.members.length === 1);
  b.send({ t: 'leave' }); await b.closed;
  assert.equal(s.groups.size, 0);
});
run('un absent garde sa place, hors ligne et sans position', { absentMs: 60, posMs: 60 }, async s => {
  const [a, g] = await make(s), [b, me] = await join(s, g.code, 'Bob'); b.send({ t: 'pos', lat: 1, lon: 1 }); await a.until(m => m.members?.[1]?.lat);
  b.ws.terminate(); await new Promise(r => setTimeout(r, 200));
  const p = (await a.until(m => m.t === 'state' && m.members[1]?.online === false && m.members[1].lat === undefined)).members[1]; assert.equal(p.id, me.id);
  assert.equal((await join(s, g.code, 'Bob', me.token))[1].id, me.id);
});
run('seul le chef change la limite ; positions invalides ignorées', {}, async s => {
  const [a, g] = await make(s), [b] = await join(s, g.code, 'Bob');
  b.send({ t: 'limit', limit: 5000 }); b.send({ t: 'pos', lat: 900, lon: 7 }); b.send({ t: 'pos', lat: 'x', lon: 7 }); b.ws.send('pas du json'); b.ws.send('null');
  a.send({ t: 'limit', limit: 2000 });
  const st = await b.until(m => m.t === 'state' && m.limit !== 1000);
  assert.equal(st.limit, 2000); assert.ok(st.members.every(p => p.lat === undefined));
});
run('autre site refusé, fichiers du serveur inaccessibles', {}, async s => {
  const c = client(s.port, { origin: 'https://mechant.example' });
  await c.closed;
  for (const p of ['/..%2fserver.js', '/%2e%2e/package.json', '/data']) assert.notEqual((await fetch(`http://localhost:${s.port}${p}`)).status, 200);
  assert.equal((await fetch(`http://localhost:${s.port}/`)).status, 200);
});
run('un message piégé ne fait pas tomber le serveur', {}, async s => {
  for (const m of [{ t: 'join', code: { toString: 1 } }, { t: 'create', name: { toString: 1 } }, { t: 'join', code: [], token: {} }]) { const c = client(s.port); await c.open; c.send(m); await c.until(m => m.t); }
  await make(s);
});
run('retirer quelqu’un : il est exclu et le code change', {}, async s => {
  const [a, g] = await make(s), [b, me] = await join(s, g.code, 'Bob'), [c, eve] = await join(s, g.code, 'Eve');
  b.send({ t: 'kick', id: eve.id }); a.send({ t: 'kick', id: eve.id });
  assert.equal((await new Promise(r => c.ws.on('close', r))), 4001);
  const st = await b.until(m => m.t === 'state' && m.code !== g.code);
  assert.equal(st.members.length, 2);
  assert.equal((await join(s, g.code, 'Eve', eve.token))[1].why, 'removed');
  assert.equal((await join(s, g.code, 'Bob', me.token))[1].code, st.code); // Bob, lui, revient même avec l'ancien code
});
run('prénoms en double ou invisibles', {}, async s => {
  const [a, g] = await make(s, 'Bob'); await join(s, g.code, 'b\u200bob'); await join(s, g.code, '<b>x</b>');
  assert.deepEqual([...s.groups.get(g.code).members.values()].map(p => p.name), ['Bob', 'bob 2', '<b>x</b>']);
});
run('position effacée sans nouvelles, groupe terminé', { posMs: 100, groupMs: 600 }, async s => {
  const [a] = await make(s); a.send({ t: 'pos', lat: 1, lon: 1 });
  await a.until(m => m.members?.[0].lat === 1); await a.until(m => m.members && m.members[0].lat === undefined);
  await a.closed; assert.equal(s.groups.size, 0);
});
run('créations et connexions limitées', { createsPerMinute: 2, socketsPerIp: 3, helloMs: 100 }, async s => {
  await make(s); await make(s);
  const c = client(s.port); await c.open; c.send({ t: 'create' }); assert.equal((await c.until(m => m.t === 'no')).why, 'slow');
  const d = client(s.port); assert.equal(await new Promise(r => d.ws.on('close', r)), 4008);
  await c.closed; // muet trop longtemps
});
run('un bon code ne compte pas dans la limite ; chef injoignable remplacé', { joinsPerMinute: 1, handoverMs: 100 }, async s => {
  const [a, g] = await make(s), [b, me] = await join(s, g.code, 'Bob'); assert.equal((await join(s, g.code, 'Zoé'))[1].t, 'in');
  a.ws.terminate();
  await b.until(m => m.t === 'state' && m.lead === me.id && m.members.length === 3);
});
test('changer la limite ou le chef n’annonce pas de faux retour', () => {
  const st = new Map(), at = (lead, limit) => watch(st, { lead, limit, members: [{ id: 'a', name: 'A', lat: 43, lon: 7, age: 0, online: true }, { id: 'b', name: 'B', lat: 43 + 1700 / 111195, lon: 7, age: 0, online: true }] });
  assert.equal(at('a', 1000)[0].type, 'far'); at('a', 2000); assert.equal(st.get('b'), 'ok');
  at('a', 1000); assert.deepEqual(at('b', 1000).map(e => [e.id, e.type]), [['a', 'far']]);
});
const P = { t: 'pos', lat: 43.7, lon: 7.3, speed: 0 };
run('messages, urgence et regroupement', {}, async s => {
  const [a, g] = await make(s), [b, me] = await join(s, g.code, 'Bob');
  b.send({ t: 'say', k: 'essence' }); b.send({ t: 'say', k: 'injure' });
  assert.deepEqual(await a.until(m => m.t === 'said'), { t: 'said', id: me.id, k: 'essence' });
  b.send(P); b.send({ t: 'sos', on: true });
  await a.until(m => m.members?.some(p => p.sos?.lat === 43.7));
  b.send({ t: 'meet', lat: 1, lon: 1 }); a.send({ t: 'meet', lat: 2, lon: 2 });
  assert.equal((await b.until(m => m.meet)).meet.lat, 2);
  a.send({ t: 'sos', on: false, id: me.id });
  assert.ok((await b.until(m => m.t === 'state' && !m.members.some(p => p.sos))));
});
run('un contrôle est une zone qui contient l’endroit, sans le donner', {}, async s => {
  const [a] = await make(s); a.send(P); a.send({ t: 'hazard', k: 'controle' });
  const h = (await a.until(m => m.hazards?.length)).hazards[0], d = metres(h, P);
  assert.ok(h.r === 1500 && d < h.r && h.lat !== P.lat);
  assert.equal(h.by, undefined);
  a.send({ t: 'hazard', k: 'constructor' }); a.send({ t: 'clear', id: h.id });
  await a.until(m => m.hazards && !m.hazards.length);
});
run('vote : tout le monde a répondu, puis délai dépassé', { voteMs: 200 }, async s => {
  const [a, g] = await make(s), [b] = await join(s, g.code, 'Bob');
  a.send({ t: 'vote', k: 'cafe' }); await b.until(m => m.vote); b.send({ t: 'ballot', yes: true });
  assert.deepEqual(await a.until(m => m.t === 'voted'), { t: 'voted', k: 'cafe', ok: true, yes: 2, no: 0 });
  b.send({ t: 'vote', k: 'essence' }); assert.equal((await a.until(m => m.t === 'voted')).yes, 1);
});
run('talkie : deux personnes parlent et s’entendent en même temps', {}, async s => {
  const [a, g] = await make(s), [b] = await join(s, g.code, 'Bob'), [c] = await join(s, g.code, 'Zoé'), heard = [];
  for (const [n, x] of [['a', a], ['b', b], ['c', c]]) x.ws.on('message', (d, bin) => { if (bin) heard.push(`${n}:${d[0]}:${d[1]}:${d.length}`); });
  b.ws.send(Buffer.alloc(100)); a.send({ t: 'talk', on: true }); await b.until(m => m.t === 'talk' && m.on.length === 1);
  b.send({ t: 'talk', on: true }); const both = await c.until(m => m.t === 'talk' && m.on.length === 2);
  assert.deepEqual(both.on.map(x => x[1]), [0, 1]);
  a.ws.send(Buffer.alloc(1600, 7)); b.ws.send(Buffer.alloc(1600, 9)); await new Promise(r => setTimeout(r, 100));
  assert.deepEqual(heard.sort(), ['a:1:9:1601', 'b:0:7:1601', 'c:0:7:1601', 'c:1:9:1601']);
  a.send({ t: 'talk', on: false }); await c.until(m => m.t === 'talk' && m.on.length === 1);
});
run('talkie : quatre voix au plus, et la parole se libère sans son', {}, async s => {
  const [a, g] = await make(s), all = [a]; for (const n of ['B', 'C', 'D', 'E']) all.push((await join(s, g.code, n))[0]);
  for (const x of all.slice(0, 4)) x.send({ t: 'talk', on: true });
  await all[4].until(m => m.t === 'talk' && m.on.length === 4); all[4].send({ t: 'talk', on: true }); await all[4].until(m => m.t === 'busy');
});
run('destination : un itinéraire partagé, aussi pour ceux qui arrivent après', { geo: { route: async () => ({ line: [[7, 43], [8, 44]], metres: 10, seconds: 5 }), search: async q => [{ name: q }] } }, async s => {
  const [a, g] = await make(s); a.send(P); a.send({ t: 'dest', lat: 44, lon: 8, name: 'Turin' });
  assert.equal((await a.until(m => m.t === 'route' && m.route)).route.metres, 10);
  const [b] = await join(s, g.code, 'Bob'); await b.until(m => m.t === 'route' && m.route); assert.equal((await b.until(m => m.dest)).dest.name, 'Turin');
  assert.deepEqual(await (await fetch(`http://localhost:${s.port}/api/search?q=nice`)).json(), [{ name: 'nice' }]);
});
test('distances', () => {
  assert.ok(Math.abs(metres({ lat: 43.7, lon: 7.27 }, { lat: 43.738, lon: 7.424 }) - 13080) < 100);
  assert.deepEqual([km(84), km(998), km(1640), km(12400)], ['80 m', '1,0 km', '1,6 km', '12 km']);
});
test('alerte une seule fois, retour à 80 % de la limite', () => {
  const st = new Map(), at = (m, age = 0) => watch(st, { lead: 'a', limit: 1000, members: [{ id: 'a', name: 'A', lat: 43, lon: 7, age: 0, online: true }, { id: 'b', name: 'B', lat: 43 + m / 111195, lon: 7, age, online: true }] }).map(e => e.type);
  assert.deepEqual(at(500), []); assert.deepEqual(at(1100), ['far']); assert.deepEqual(at(1200), []);
  assert.deepEqual(at(900), []); assert.deepEqual(at(700), ['back']);
  assert.deepEqual(at(700, 40000), ['lost']); assert.deepEqual(at(700), ['back']);
});

test('recherche : France et monde réunis, le plus proche d’abord, pannes et réponses bizarres supportées', async () => {
  const real = globalThis.fetch, seen = []; let mute = false;
  const f = (name, city, lat, lon, score) => ({ geometry: { coordinates: [lon, lat] }, properties: { name, postcode: '06300', city, score } });
  globalThis.fetch = async u => { seen.push(new URL(u).host); if (mute) throw new Error('muet'); return new Response(JSON.stringify(/nominatim/.test(u) ? [{ name: 'Vintimille', display_name: 'Vintimille, Imperia, Ligurie, Italie', lat: '43.79', lon: '7.6', importance: .5 }, null] : { features: [f('Rue A', 'Paris', 48.8, 2.3, .9), f(['Rue A'], ['Nice'], 43.7, 7.3, .8), { properties: {} }, null] })); };
  try {
    const { search } = await import('../geo.js');
    assert.deepEqual(await search('rue a', 43.7, 7.2, true), [{ name: 'Rue A', where: '06300 Nice', lat: 43.7, lon: 7.3 }, { name: 'Rue A', where: '06300 Paris', lat: 48.8, lon: 2.3 }]);
    assert.equal(seen.length, 2); await search('rue a', 43.7, 7.2, true); assert.equal(seen.length, 2); // la commune, puis la recherche ; ensuite tout vient de la mémoire
    assert.deepEqual((await search('rue a', 43.7, 7.2)).map(r => r.name + ' ' + r.where), ['Vintimille Imperia, Ligurie, Italie', 'Rue A 06300 Nice', 'Rue A 06300 Paris']);
    mute = true; await assert.rejects(search('autre', 1, 1, true));
  } finally { globalThis.fetch = real; }
});
run('urgence : gardée hors ligne, placée dès le premier GPS', { absentMs: 60 }, async s => {
  const [a, g] = await make(s), [b] = await join(s, g.code, 'Bob');
  b.send({ t: 'sos', on: true }); b.send(P); await a.until(m => m.members?.some(p => p.sos?.lat === 43.7));
  b.ws.terminate(); await new Promise(r => setTimeout(r, 300));
  assert.equal(s.groups.get(g.code).members.size, 2);
});
run('retiré : la connexion ne peut plus agir ; la parole est rendue', {}, async s => {
  const [a, g] = await make(s), [b, me] = await join(s, g.code, 'Bob');
  b.send(P); b.send({ t: 'talk', on: true }); await a.until(m => m.t === 'talk' && m.on[0]?.[0] === me.id);
  a.send({ t: 'kick', id: me.id }); await a.until(m => m.t === 'talk' && !m.on.length);
  b.send({ t: 'hazard', k: 'objet' }); await b.closed;
  assert.equal([...s.groups.values()][0].hazards.length, 0);
});

run('vote : un départ débloque le résultat ; tracé vide renvoyé au retour', {}, async s => {
  const [a, g] = await make(s), [b] = await join(s, g.code, 'Bob'), [c] = await join(s, g.code, 'Zoé');
  a.send({ t: 'vote', k: 'cafe' }); await b.until(m => m.vote); c.send({ t: 'vote', k: 'manger' }); await c.until(m => m.t === 'voting');
  b.send({ t: 'ballot', yes: true }); c.send({ t: 'leave' });
  assert.equal((await a.until(m => m.t === 'voted')).yes, 2);
  const [d] = await join(s, g.code, 'Léo'); assert.equal((await d.until(m => m.t === 'route')).route, null);
});
