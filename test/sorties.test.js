import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { PGlite } from '@electric-sql/pglite';
import { DatabaseSync } from 'node:sqlite';
import { startServer } from '../server.js';
import { openStore } from '../store.js';

const bases = { sqlite: async () => { const d = new DatabaseSync(':memory:'); d.exec('PRAGMA foreign_keys = ON'); return { all: async (q, v = []) => d.prepare(q.replace(/\$(\d+)/g, '?$1')).all(...v), close: () => d.close() }; }, postgres: async () => { const p = new PGlite(); return { all: async (q, v) => (await p.query(q, v)).rows, close: () => p.close() }; } };
const until = async (f, what) => { for (let i = 0; i < 150; i++) { const v = await f(); if (v) return v; await new Promise(r => setTimeout(r, 20)); } assert.fail('jamais arrivé : ' + what); };
async function phone(s, hello) {
  const ws = new WebSocket(`ws://localhost:${s.port}/live`), got = []; let shut = false; ws.on('message', (d, bin) => bin || got.push(JSON.parse(d))); ws.on('close', () => { shut = true; });
  await new Promise(r => ws.on('open', r)); ws.send(JSON.stringify(hello));
  const me = await until(() => got.find(m => m.t === 'in' || m.t === 'no'), 'entrée');
  return { got, me, shut: () => shut, send: m => ws.send(JSON.stringify(m)), last: t => got.filter(m => m.t === t).at(-1), close: () => ws.close() };
}
const H = 3600_000, MIN = 60_000;
for (const [kind, make] of Object.entries(bases)) {
  const run = (name, f) => test(`${kind} : ${name}`, async () => {
    const db = await make(), s = await startServer({ tickMs: 30, base: null, db, byeMs: 400 }), base = await openStore(null, db);
    const api = async (path, u, body) => { const r = await fetch(`http://localhost:${s.port}/api/${path}`, { method: body ? 'POST' : 'GET', headers: u ? { authorization: 'Bearer ' + u.key } : {}, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
    const sign = async name => base.create({ name, skin: 3 }) /* sans passer par la limite d'inscriptions */;
    const plan = async (u, more) => (await api('outings', u, { what: 'plan', title: 'Balade', at: Date.now() + H, place: 'Nice', ...more })).body;
    const see = async (o, u) => (await api('outing?id=' + o.id, u)).body, come = (o, u, answer = 'yes') => api('outings', u, { what: 'come', id: o.id, answer }), start = async (o, u, code) => (await api('outings', u, { what: 'start', id: o.id, code })).body;
    const group = u => phone(s, { t: 'create', name: u.me.name, key: u.key }), join = (u, code) => phone(s, { t: 'join', code, name: u.me.name, key: u.key });
    try { await f({ s, db, api, sign, plan, see, come, start, group, join }); } finally { s.close(); await db?.close(); }
  });
  run('date ou lieu changés : on redemande, un détail non', async ({ api, sign, plan, see, come }) => {
    const [a, b, c] = [await sign('Ana'), await sign('Bob'), await sign('Zoé')], at = Date.now() + 5 * H, o = await plan(a, { at, place: 'À décider ensemble' }); await come(o, b); await come(o, c, 'no');
    assert.equal((await plan(a, { id: o.id, at: at + 10 * MIN, place: 'Nice', text: 'Café' })).n, 2, 'lieu enfin choisi, dix minutes de décalage : rien à redemander');
    const moved = await plan(a, { id: o.id, at, place: 'Lyon' }); assert.equal(moved.n, 1); assert.deepEqual(moved.people.map(p => [p.name, p.answer]), [['Ana', 'yes'], ['Bob', 'ask'], ['Zoé', 'no']]);
    assert.equal((await see(o, b)).me, 'ask'); assert.equal((await api('me', b)).body.fresh.trips, 1); assert.equal((await api('outings', b)).body.length, 1);
    assert.equal((await come(o, b)).body.n, 2); assert.equal((await api('me', b)).body.fresh.trips, undefined);
    await plan(a, { id: o.id, at: at + 48 * H, place: 'Lyon' }); assert.equal((await see(o, b)).me, 'ask');
  });
  run('vingt places, et un « non » n’en prend pas', async ({ sign, plan, come }) => {
    const a = await sign('Ana'), o = await plan(a), l = []; for (let i = 0; i < 44; i++) l.push(await sign('P' + i));
    for (const u of l.slice(0, 24)) assert.equal((await come(o, u, 'no')).status, 200);
    for (const u of l.slice(24, 43)) assert.equal((await come(o, u, 'yes')).status, 200);
    assert.equal((await come(o, l[43])).body.why, 'plein'); assert.equal((await come(o, l[0])).body.why, 'plein'); assert.equal((await come(o, l[43], 'no')).status, 200);
    await come(o, l[30], 'no'); assert.equal((await come(o, l[43])).body.n, 20);
  });
  run('sortie en retard : le lieu se corrige encore, sans créer dans le passé', async ({ db, sign, plan, see }) => {
    const a = await sign('Ana'), o = await plan(a, { at: Date.now() - 50 * MIN }); await db.all('UPDATE outings SET at = $1 WHERE id = $2', [Date.now() - 3 * H, o.id]); const at = (await see(o, a)).at;
    assert.equal((await plan(a, { id: o.id, at, place: 'Monaco' })).place, 'Monaco'); assert.equal((await plan(a, { id: o.id, at: at - H })).why, 'incomplet'); assert.equal((await plan(a, { at })).why, 'incomplet');
    assert.ok((await plan(a, { id: o.id, at: Date.now() + H })).at > Date.now());
  });
  run('je pars, en retard, j’y suis', async ({ api, sign, plan, see, come }) => {
    const [a, b, c] = [await sign('Ana'), await sign('Bob'), await sign('Zoé')], o = await plan(a), go = (u, go, x = o) => api('outings', u, { what: 'go', id: x.id, go }); await come(o, b); await come(o, c, 'maybe');
    assert.equal((await go(b, 'late')).body.go, 'late'); assert.equal((await go(b, 'here')).body.people.find(p => p.name === 'Bob').go, 'here'); assert.equal((await see(o, a)).people.find(p => p.name === 'Bob').go, 'here');
    assert.equal((await go(c, 'go')).status, 400); assert.ok(!JSON.stringify(await see(o, null)).includes('here')); assert.equal((await go(b, null)).body.go, undefined);
    await go(b, 'go'); await come(o, b, 'no'); assert.equal((await see(o, a)).people.find(p => p.name === 'Bob').go, undefined);
    assert.equal((await go(a, 'go', await plan(a, { at: Date.now() + 9 * H }))).status, 400, 'pas la veille');
  });
  run('retiré de la sortie : sort aussi du groupe ouvert, présent ou non', async ({ api, sign, plan, see, come, start, group, join }) => {
    const [a, b, c] = [await sign('Ana'), await sign('Bob'), await sign('Zoé')], o = await plan(a, { at: Date.now() + 10 * MIN }); await come(o, b); await come(o, c);
    const g = await group(a), one = g.me.code; await start(o, a, one); const bob = await join(b, one); await until(() => g.last('state').members.length === 2, 'Bob entré');
    const ref = async n => (await see(o, a)).people.find(p => p.name === n).ref; await api('outings', a, { what: 'out', id: o.id, ref: await ref('Bob') }); await until(bob.shut, 'exclu du groupe');
    const two = await until(() => g.last('state').code !== one && g.last('state').code, 'nouveau code'); await until(async () => (await see(o, a)).code === two, 'code de la sortie à jour');
    await api('outings', a, { what: 'out', id: o.id, ref: await ref('Zoé') }); await until(() => g.last('state').code !== two, 'absente : le code change aussi'); assert.equal((await see(o, c)).code, undefined); g.close();
  });
  run('partir sans l’organisateur', async ({ s, api, sign, plan, see, come, start, group, join }) => {
    const [a, b, c, d] = [await sign('Ana'), await sign('Bob'), await sign('Zoé'), await sign('Dan')], far = await plan(a), o = await plan(a, { at: Date.now() + 10 * MIN });
    for (const x of [far, o]) { await come(x, b); await come(x, c); await come(x, d, 'maybe'); }
    assert.equal((await see(far, b)).may, undefined); assert.equal((await see(o, d)).may, undefined); assert.equal((await see(o, b)).may, true);
    const g = await group(b), h = await group(c), j = await group(d);
    assert.equal((await start(far, b, g.me.code)).why, 'sortie', 'trop tôt'); assert.equal((await start(o, d, j.me.code)).why, 'sortie', 'peut-être ne suffit pas');
    assert.equal((await start(o, b, h.me.code)).why, 'groupe', 'le groupe d’un autre n’est jamais écrit'); assert.equal((await see(o, a)).code, undefined);
    const two = await Promise.all([start(o, b, g.me.code), start(o, c, h.me.code)]), code = (await see(o, a)).code; assert.ok([g.me.code, h.me.code].includes(code)); for (const r of two) assert.equal(r.code, code, 'le second reçoit le groupe du premier');
    const w = code === g.me.code ? g : h, x = code === g.me.code ? c : b, ana = await join(a, code), other = await join(x, code); await until(() => w.last('state')?.members.some(p => p.boss), 'organisateur reconnu');
    w.send({ t: 'kick', id: ana.me.id }); w.send({ t: 'kick', id: other.me.id }); await until(other.shut, 'exclu'); assert.equal(ana.shut(), false, 'l’organisateur ne peut pas être exclu');
    const next = await until(async () => { const v = (await see(o, a)).code; return v !== code && v; }, 'nouveau code'); assert.equal(next, w.last('state').code);
    const out = await see(o, x); assert.equal(out.code, undefined); assert.equal(out.me, 'yes', 'un remplaçant ne retire pas de la sortie');
    assert.equal((await start(o, x, (code === g.me.code ? h : g).me.code)).why, 'retire');
    const ref = (await see(o, a)).people.find(p => p.name === (w === g ? 'Bob' : 'Zoé')).ref, r = (await api('outings', a, { what: 'out', id: o.id, ref })).body; assert.equal(r.code, undefined, 'le groupe d’une personne retirée ne compte plus');
    for (const p of [g, h, j, ana]) p.close();
  });
  run('chaud pour rouler : créneaux, choix, le reste est redemandé', async ({ api, sign, plan, see }) => {
    const [a, b, c, d] = [await sign('Ana'), await sign('Bob'), await sign('Zoé'), await sign('Dan')], t = Math.floor(Date.now() / MIN) * MIN, [x, y] = [t + 30 * H, t + 54 * H];
    const o = await plan(a, { title: 'Chaud pour rouler ?', at: y, place: 'À décider ensemble', slots: [x, y] }), pick = (u, l) => api('outings', u, { what: 'come', id: o.id, slots: l }); assert.deepEqual(o.slots, [{ at: x, n: 1, mine: true }, { at: y, n: 1, mine: true }]);
    await pick(b, [x, y]); await pick(c, [x, 12]); await pick(d, []); assert.deepEqual((await see(o, b)).slots.map(s => [s.n, !!s.mine]), [[3, true], [2, true]]); assert.deepEqual((await see(o, c)).slots.map(s => !!s.mine), [true, false]); assert.equal((await see(o, d)).me, 'no');
    const r = await plan(a, { id: o.id, title: 'On roule', at: y + 2 * H, place: 'Menton' }); assert.equal(r.slots, undefined); assert.deepEqual(r.people.map(p => [p.name, p.answer]), [['Ana', 'yes'], ['Bob', 'yes'], ['Zoé', 'ask'], ['Dan', 'no']]);
  });
}
