// Entrer, partir et revenir quand le réseau coupe au mauvais moment. Le vrai live.js tourne ici sans navigateur.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 6000) => { for (const end = Date.now() + ms; ;) { const v = f(); if (v) return v; if (Date.now() > end) throw new Error('jamais : ' + f); await wait(10); } };
const geo = { search: async () => [], route: async (a, to) => ({ line: [[a.lon, a.lat], [to.lon, to.lat]], distance: 1, duration: 1, steps: [], vers: to.name }) };
const opts = { base: null, tickMs: 25, secret: 'k', geo };
async function phone(s, first) {
  const ws = new WebSocket(`ws://localhost:${s.port}/live`), p = { ws, got: [], send: m => ws.send(JSON.stringify(m)), last: t => p.got.findLast(m => m.t === t) };
  ws.on('error', () => {}); ws.on('close', c => { p.closed = c; }); ws.on('message', (d, b) => b || p.got.push(JSON.parse(d)));
  await new Promise(r => ws.on('open', r)); p.send({ ...first, v: 2 }); await until(() => p.closed || p.last('no') || p.last('state')); p.me = p.last('in'); return p;
}
const names = s => [...s.groups.values()].map(g => [...g.members.values()].map(p => p.name));

test('réponse d’entrée perdue : la même demande rend la même place', async () => {
  const s = await startServer(opts), a = await phone(s, { t: 'create', name: 'Ana' }), once = 'x'.repeat(36), ask = { t: 'join', code: a.me.code, name: 'Leo', once };
  const l = await phone(s, ask); l.ws.terminate(); await wait(40);
  const again = await phone(s, ask); assert.equal(again.me.id, l.me.id); assert.deepEqual(names(s), [['Ana', 'Leo']]);
  await phone(s, { ...ask, once: 'court' }); await phone(s, { ...ask, once: 'court' }); assert.equal(names(s)[0].length, 4, 'un numéro trop court ne rend pas de place'); assert.doesNotMatch(JSON.stringify(a.got), /xxxxx/); s.close();
});
test('retiré pendant une coupure : il l’apprend, un inconnu non', async () => {
  const s = await startServer(opts), a = await phone(s, { t: 'create', name: 'Ana' }), b = await phone(s, { t: 'join', code: a.me.code, name: 'Bob' });
  b.ws.terminate(); await wait(40); a.send({ t: 'kick', id: b.me.id }); await until(() => a.last('state').code !== a.me.code);
  assert.equal((await phone(s, { t: 'join', code: a.me.code, token: b.me.token })).last('no').why, 'removed'); assert.equal((await phone(s, { t: 'join', code: a.me.code, token: 'faux' })).last('no').why, 'code'); s.close();
});
test('application rouverte : plus de fantôme au salon ni au talkie', async () => {
  const s = await startServer(opts), a = await phone(s, { t: 'create', name: 'Ana' }), b = await phone(s, { t: 'join', code: a.me.code, name: 'Bob' }), bob = () => a.last('state').members.find(p => p.name === 'Bob');
  b.send({ t: 'salon', on: true, mic: true }); b.send({ t: 'talk', on: true }); await until(() => bob().salon && a.last('talk')?.on.length);
  await phone(s, { t: 'join', code: a.me.code, token: b.me.token }); await until(() => !bob().salon && !a.last('talk').on.length); s.close();
});
test('groupe ouvert hors réseau : le prénom et le véhicule suivent, mais seulement tant qu’on est seul', async () => {
  const s = await startServer(opts), a = await phone(s, { t: 'create', name: 'Moi' }); a.ws.terminate(); await wait(40);
  const b = await phone(s, { t: 'join', code: a.me.code, token: a.me.token, name: 'Bob', car: 'moto', color: 3 }), me = b.last('state').members[0]; assert.deepEqual([me.name, me.car, me.color], ['Bob', 'moto', 3]);
  await phone(s, { t: 'join', code: a.me.code, name: 'Zoe' }); b.ws.terminate(); await wait(40);
  await phone(s, { t: 'join', code: a.me.code, token: a.me.token, name: 'Autre' }); assert.deepEqual(names(s), [['Bob', 'Zoe']]); s.close();
});
test('redémarrage : le billet le plus récent change la destination, et le tracé avec', async () => {
  const s = await startServer(opts), a = await phone(s, { t: 'create', name: 'Ana' }), b = await phone(s, { t: 'join', code: a.me.code, name: 'Bob' });
  a.send({ t: 'dest', lat: 44, lon: 8, name: 'Turin' }); await until(() => b.last('state').dest); await wait(60); const tb = b.last('ticket').ticket; b.ws.terminate(); await wait(40);
  a.send({ t: 'dest', lat: 45, lon: 5, name: 'Lyon' }); await until(() => a.last('state').dest.name === 'Lyon'); await wait(60); const ta = a.last('ticket').ticket; s.close();
  const n = await startServer(opts), b2 = await phone(n, { t: 'join', code: a.me.code, token: b.me.token, ticket: tb }), g = [...n.groups.values()][0]; b2.send({ t: 'pos', lat: 43.7, lon: 7.3 }); await until(() => g.route?.vers === 'Turin');
  const a2 = await phone(n, { t: 'join', code: a.me.code, token: a.me.token, ticket: ta }); await until(() => b2.last('route').route === null); a2.send({ t: 'pos', lat: 43.7, lon: 7.3 });
  await until(() => b2.last('route').route?.vers === 'Lyon' && a2.last('route').route?.vers === 'Lyon', 9000); n.close();
});

/* Le téléphone */
const box = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
let cut = null, port = 0; // 'net' : rien ne passe ; 'leave' : le départ se perd et la ligne meurt sans prévenir
class Line extends WebSocket {
  constructor(u) { super(cut === 'net' ? 'ws://localhost:1/' : u); this.on('error', () => {}); }
  send(d) { if (cut === 'leave' && /"t":"leave"/.test(d)) { cut = null; const s = this; setTimeout(() => s.terminate(), 50); return; } super.send(d); }
}
Object.assign(globalThis, { WebSocket: Line, localStorage: box(), sessionStorage: box(), document: { visibilityState: 'visible', addEventListener() {}, removeEventListener() {}, getElementById: () => null } });
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { geolocation: { watchPosition: () => 1, clearWatch() {} }, wakeLock: { request: async () => null } } });
Object.defineProperty(globalThis, 'location', { configurable: true, get: () => ({ href: `http://localhost:${port}/` }) });
const { Live, kept } = await import('../public/live.js'), { part } = await import('../public/bande.js');
const open = []; after(() => open.forEach(l => l.stop()));
const live = said => { const l = new Live({ state() {}, event() {}, sound() {}, gps() {}, fix() {}, link() {}, refused: w => said?.push(w) }); open.push(l); return l; };

test('parti hors réseau puis entré ailleurs : la place du second groupe reste, et rien ne s’affiche', async () => {
  const s = await startServer(opts); port = s.port; const z = await phone(s, { t: 'create', name: 'Zoe' }), y = await phone(s, { t: 'create', name: 'Yan' }), said = [], l = live(said);
  l.join(y.me.code, { name: 'Bob' }); await until(() => l.id); cut = 'net'; l.ws.terminate(); await wait(60); l.leave(); assert.equal(kept('dernier'), null); cut = null;
  y.send({ t: 'kick', id: l.id }); const m = live(); m.join(z.me.code, { name: 'Bob' }); await until(() => m.id); await until(() => l.over, 9000); // retiré entre-temps : l'ancienne ligne reçoit « removed »
  assert.deepEqual(said, []); assert.equal(kept('dernier').token, m.hello.token); assert.equal(JSON.parse(sessionStorage.getItem('groupe')).token, m.hello.token); m.leave(); await until(() => m.over); assert.equal(kept('dernier'), null); s.close();
});
for (const [how, go] of [['Quitter', l => l.leave()], ['Quitter avec mercis', l => part(l, () => {})]]) test(`${how} : départ perdu en route, redit au retour du réseau`, async () => {
  const s = await startServer(opts); port = s.port; const z = await phone(s, { t: 'create', name: 'Zoe' }), l = live();
  l.join(z.me.code, { name: 'Bob' }); await until(() => l.id); cut = 'leave'; go(l); await until(() => l.over, 9000); await until(() => names(s)[0].length === 1); assert.ok(!cut); s.close();
});
test('Quitter avec mercis : la ligne reste ouverte et n’est plus celle du groupe', async () => {
  const s = await startServer(opts); port = s.port; const z = await phone(s, { t: 'create', name: 'Zoe' }), l = live(); let line;
  l.join(z.me.code, { name: 'Bob' }); await until(() => l.id); part(l, ws => { line = ws; }); await until(() => line); assert.ok(l.over && line.readyState === 1); line.send(JSON.stringify({ t: 'thank', k: 'tete', id: z.me.id })); await until(() => names(s)[0].length === 1); line.close(); s.close();
});
test('ouvert dans un autre onglet : l’ancien n’efface pas la place commune', async () => {
  const s = await startServer(opts); port = s.port; const said = [], l = live(said); l.create({ name: 'Bob' }); await until(() => l.id && kept('dernier')?.ticket);
  const m = live(); m.join(l.hello.code, { name: 'Bob' }, l.hello.token); await until(() => said.length); assert.deepEqual(said, ['elsewhere']); assert.equal(kept('dernier').token, m.hello.token); m.leave(); await until(() => m.over); s.close();
});
