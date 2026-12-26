// Vie du groupe : rien ne se perd en silence, et un redémarrage ou une coupure ne casse pas le groupe.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server.js';
import { tickets } from '../billet.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 6000) => { for (const end = Date.now() + ms; ;) { const v = f(); if (v) return v; if (Date.now() > end) throw new Error('jamais : ' + f); await wait(10); } };
const opts = { base: null, tickMs: 25, secret: 'k', geo: { search: async () => [], route: async () => { throw new Error('coupé'); } } };
async function phone(s, first) {
  const ws = new WebSocket(`ws://localhost:${s.port}/live`), p = { ws, got: [], send: m => ws.send(JSON.stringify(m)), all: t => p.got.filter(m => m.t === t), last: t => p.got.findLast(m => m.t === t) };
  ws.on('error', () => {}); ws.on('close', (c, r) => { p.closed = c; p.reason = String(r); }); ws.on('message', (d, b) => b || p.got.push(JSON.parse(d)));
  await new Promise(r => ws.on('open', r)); p.send({ ...first, v: 2 }); await until(() => p.closed || p.last('no') || p.last('state')); p.me = p.last('in'); return p;
}
const make = (s, name = 'Ana', more) => phone(s, { t: 'create', name, ...more }), join = (s, a, name, more) => phone(s, { t: 'join', code: a.last('state').code, name, ...more });
const noted = (p, r) => until(() => p.got.find(m => m.t === 'noted' && m.r === r));
const slip = p => until(() => p.last('ticket')?.ticket), read = t => JSON.parse(Buffer.from(t.split('.')[0], 'base64url'));
const back = (s, p, ticket, code = p.last('state').code) => phone(s, { t: 'join', code, token: p.me.token, ticket });
const names = s => [...s.groups.values()].map(g => [...g.members.values()].map(p => p.name).sort());

test('message du groupe : reçu et confirmé, jamais deux fois, refus dit', async () => {
  const s = await startServer(opts), a = await make(s), b = await join(s, a, 'Bob');
  b.send({ t: 'chat', text: 'Salut', n: 'x1', r: 1 }); assert.ok(!(await noted(b, 1)).no); await until(() => a.last('chat')); b.send({ t: 'chat', text: 'Salut', n: 'x1', r: 2 }); assert.ok(!(await noted(b, 2)).no); await wait(40); assert.equal(a.all('chat').length, 1);
  for (let i = 0; i < 12; i++) b.send({ t: 'chat', text: 'n' + i, n: 'y' + i, r: 10 + i }); assert.equal((await noted(b, 21)).no, 'vite'); assert.ok(!b.last('chatslow')); s.close();
});
test('redémarrage : les dangers signalés reviennent avec leur auteur, pas les zones de prudence, et une seule fois', async () => {
  let s = await startServer(opts); const a = await make(s), b = await join(s, a, 'Bob'); b.send({ t: 'pos', lat: 45, lon: 5, speed: 0 }); b.send({ t: 'hazard', k: 'accident' });
  const h = await until(() => a.last('state').hazards[0]); assert.ok(h.left > 59 * 60_000 && h.left <= 60 * 60_000); const tb = await slip(b); s.close(); s = await startServer(opts);
  const b2 = await back(s, b, tb), list = [{ ...h, left: 9e9 }, { ...h, id: '0000000a' }, { ...h, id: '0000000b', k: 'controle', lat: 46 }, { ...h, id: 'pas-bon', lat: 47 }, { ...h, id: '0000000c', lat: 'x' }, null, { ...h, id: '0000000d', k: 'objet', left: -1 }];
  b2.send({ t: 'hazards', list }); await until(() => b2.last('state').hazards.length); b2.send({ t: 'hazards', list: [{ ...h, id: '0000000e', lat: 48 }] }); await wait(60);
  const l = b2.last('state').hazards; assert.deepEqual(l.map(x => [x.id, x.k, x.by]), [[h.id, 'accident', b.me.id]]); assert.ok(l[0].left <= 60 * 60_000, 'pas plus longtemps que prévu'); s.close();
});
test('départ redit : la personne sort sans revenir, et les autres le voient', async () => {
  const s = await startServer(opts), a = await make(s), b = await join(s, a, 'Bob'); b.ws.terminate(); await until(() => a.last('state').members.some(p => !p.online)); const n = a.all('state').length;
  const x = new WebSocket(`ws://localhost:${s.port}/live`); let code; x.on('close', c => { code = c; }); await new Promise(r => x.on('open', r)); x.send(JSON.stringify({ t: 'join', code: a.me.code, token: b.me.token, leaving: true })); await until(() => code); assert.equal(code, 1000);
  await until(() => a.last('left')?.name === 'Bob' && a.last('state').members.length === 1); assert.ok(a.all('state').slice(n).every(m => !m.members.some(p => p.name === 'Bob' && p.online))); s.close();
});
for (const first of ['Cleo', 'Dan', 'Ana']) test(`exclusion puis redémarrage, ${first} revient en premier : un seul groupe, sans l’exclu`, async () => {
  let s = await startServer(opts); const a = await make(s), c = await join(s, a, 'Cleo'), d = await join(s, a, 'Dan'), tc = await slip(c), td = await slip(d), old = a.me.code; await until(() => a.last('state').members.length === 3);
  c.ws.terminate(); d.ws.terminate(); await wait(40); a.send({ t: 'kick', id: d.me.id }); const code = await until(() => a.last('state').code !== old && a.last('state').code); await until(() => read(a.last('ticket').ticket).code === code); const ta = a.last('ticket').ticket; s.close(); s = await startServer(opts);
  const go = { Ana: () => back(s, a, ta), Cleo: () => back(s, c, tc, old), Dan: () => back(s, d, td, old) }, got = { [first]: await go[first]() }; for (const k of ['Cleo', 'Dan', 'Ana'].filter(k => k !== first)) got[k] = await go[k]();
  await until(() => got.Dan.closed === 4001 || got.Dan.last('no')?.why === 'removed'); assert.deepEqual(names(s), [['Ana', 'Cleo']]); assert.deepEqual([...s.groups.keys()], [code]); await until(() => got.Cleo.last('state').code === code && got.Cleo.last('state').lead === a.me.id);
  assert.equal((await back(s, d, td, old)).last('no').why, 'removed'); got.Cleo.ws.terminate(); await wait(40); assert.equal((await back(s, c, tc, old)).me.id, c.me.id, 'l’ancien code mène encore à son groupe');
  got.Ana.send({ t: 'leave' }); [...s.groups.values()][0].members.get(c.me.id).ws.terminate(); await wait(40); s.close();
});
test('groupe terminé après un redémarrage : un vieux code ne le fait pas renaître', async () => {
  let s = await startServer({ ...opts, finishMs: 60 }); const a = await make(s), c = await join(s, a, 'Cleo'), d = await join(s, a, 'Dan'), tc = await slip(c), old = a.me.code; await until(() => a.last('state').members.length === 3); c.ws.terminate(); await wait(30);
  a.send({ t: 'kick', id: d.me.id }); await until(() => a.last('state').code !== old && read(a.last('ticket').ticket).code !== old); const ta = a.last('ticket').ticket; s.close(); s = await startServer(opts);
  const a2 = await back(s, a, ta); a2.send({ t: 'leave' }); await until(() => !s.groups.size); assert.equal((await back(s, c, tc, old)).last('no').why, 'code'); s.close();
});
test('le billet le plus lourd passe encore', () => {
  const t = tickets('k'), wide = 'é'.repeat(20), g = { code: 'ABCDEFGH', num: '12345678', turn: 99, out: new Set(Array.from({ length: 30 }, (_, i) => 'abcdef' + (10 + i))), lead: 'x', led: 1766700000000, deputy: '12345678', setAt: 1766700000000, born: 1766700000000, until: Date.now() + 1e6, limit: 5000, helper: '12345678', tail: '12345678', closed: true, outing: crypto.randomUUID(), dest: { lat: -43.7123456, lon: -107.1234567, by: '12345678', name: 'é'.repeat(60), libre: true }, meet: { lat: -43.7123456, lon: -107.1234567, by: '12345678' } };
  const p = { id: 'x', token: crypto.randomUUID(), name: wide, car: 'scoot', model: 'quartier', paint: 9, color: 7, skin: 15, ride: '12345678' }; const s = t.issue(t.content(g, p)); assert.ok(s.length <= 1800, `${s.length} caractères`); assert.equal(t.read(s, 'ABCDEFGH', true).token, p.token);
});
test('« prêt ? » n’attend pas un ami hors ligne, mais une courte coupure n’est pas une absence', async () => {
  const s = await startServer({ ...opts, blinkMs: 300 }), a = await make(s), b = await join(s, a, 'Bob'), c = await join(s, a, 'Cleo'); await until(() => a.last('state').members.length === 3); c.ws.terminate(); await until(() => a.last('state').members.some(p => !p.online));
  a.send({ t: 'ready', ask: true }); b.send({ t: 'ready' }); await wait(100); assert.ok(!a.last('gathered'), 'trop tôt'); assert.deepEqual((await until(() => a.last('gathered'), 1500)).late, [c.me.id]); s.close();
});
test('connexions : large pour qui roule, serré pour qui ne dit rien', async () => {
  const s = await startServer({ ...opts, strangers: 3 }), all = []; for (let i = 0; i < 70; i++) all.push(await make(s, 'P' + i)); assert.ok(all.every(p => p.me));
  const mute = Array.from({ length: 5 }, () => { const w = new WebSocket(`ws://localhost:${s.port}/live`), x = { w }; w.on('error', () => {}); w.on('close', (c, r) => { x.code = c; x.why = String(r); }); return x; }); await until(() => mute.filter(x => x.code).length === 2); assert.ok(mute.filter(x => x.code).every(x => x.code === 4008 && x.why === 'trop de connexions')); s.close();
});
test('tirage au sort : le même nom pour tous, entre ceux qui sont là, jamais demandé en conduisant', async () => {
  const s = await startServer({ ...opts, drawMs: 200 }), a = await make(s); a.send({ t: 'tirage', k: 'cafe', r: 1 }); assert.equal((await noted(a, 1)).no, 'seul');
  const b = await join(s, a, 'Bob'), c = await join(s, a, 'Cleo'); await until(() => a.last('state').members.length === 3); c.ws.terminate(); await wait(40);
  a.send({ t: 'pos', lat: 45, lon: 5, speed: 12 }); a.send({ t: 'tirage', k: 'cafe', r: 2 }); assert.equal((await noted(a, 2)).no, 'roule'); b.send({ t: 'tirage', k: 'qui conduit', r: 3 }); b.send({ t: 'tirage', k: 'cafe', r: 4 }); await noted(b, 4); b.send({ t: 'tirage', k: 'cafe', r: 5 }); assert.equal((await noted(b, 5)).no, 'vite');
  await until(() => a.last('tirage')); assert.deepEqual(a.all('tirage'), b.all('tirage')); assert.equal(a.all('tirage').length, 1); assert.ok([a.me.id, b.me.id].includes(a.last('tirage').id)); assert.ok(!b.got.some(m => m.r === 3)); s.close();
});

/* Le téléphone : le vrai live.js, sans navigateur */
const box = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
let net = true, port = 0; class Line extends WebSocket { constructor(u) { super(net ? u : 'ws://localhost:1/'); this.on('error', () => {}); } }
Object.assign(globalThis, { WebSocket: Line, localStorage: box(), sessionStorage: box(), document: { visibilityState: 'visible', addEventListener() {}, removeEventListener() {}, getElementById: () => null } });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { geolocation: { watchPosition: () => 1, clearWatch() {} }, wakeLock: { request: async () => null } } });
Object.defineProperty(globalThis, 'location', { configurable: true, get: () => ({ href: `http://localhost:${port}/` }) });
const { Live, kept, merge } = await import('../public/live.js'), open = []; after(() => open.forEach(l => l.stop()));
const live = said => { const l = new Live({ state() {}, event() {}, sound() {}, gps() {}, fix() {}, link: ok => said?.push(ok), refused: w => said?.push(w) }); open.push(l); return l; };
test('parti sans réseau, page fermée : le départ est redit à la prochaine ouverture', async () => {
  const s = await startServer(opts); port = s.port; const a = await make(s), l = live(); l.join(a.me.code, { name: 'Bob' }); await until(() => l.id); net = false; l.ws.terminate(); await wait(60); l.leave(); assert.equal(kept('departs')?.length, 1); l.stop(false, true); // la page disparaît
  net = true; assert.deepEqual(names(s), [['Ana', 'Bob']]); const m = live(); m.alone = true; m.create({ name: 'Bob' }); await until(() => names(s).some(x => x.join() === 'Ana')); await until(() => !kept('departs')); assert.ok(m.id && !m.over);
  m.stop(); const old = live(); localStorage.setItem('departs', JSON.stringify([{ code: a.me.code, token: a.me.token, at: Date.now() - 13 * 3600_000 }])); old.create({ name: 'Zoe' }); await until(() => old.id); await wait(150); assert.ok(names(s).some(x => x.includes('Ana')), 'trop vieux : oublié'); old.leave(); await until(() => old.over); s.close();
});
test('parti normalement : rien ne reste à redire', async () => { const s = await startServer(opts); port = s.port; const a = await make(s), l = live(); l.join(a.me.code, { name: 'Bob' }); await until(() => l.id); l.leave(); await until(() => l.over); assert.equal(kept('departs'), null); s.close(); });
test('trop de monde : on ne perd pas sa place et on réessaie', async () => {
  const s = await startServer({ ...opts, maxGroups: 1 }); port = s.port; const a = await make(s), said = [], l = live(said); l.create({ name: 'Bob' }); await until(() => l.crowd); await until(() => said.length); assert.deepEqual(said, [false]); assert.ok(!l.over); a.send({ t: 'leave' }); await until(() => l.id, 9000); assert.equal(l.crowd, false); l.leave(); s.close();
});
test('entre deux états complets, le temps restant des dangers avance', () => assert.equal(merge({ hazards: [{ id: 'a', left: 5000 }], members: [] }, [], 2).hazards[0].left, 3000));
