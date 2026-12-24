import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { PGlite } from '@electric-sql/pglite';
import { startServer } from '../server.js';
import { newThanks, bande, together } from '../public/bande.js';

const bases = { sqlite: async () => undefined, postgres: async () => { const p = new PGlite(); return { all: async (q, v) => (await p.query(q, v)).rows, close: () => p.close() }; } };
const until = async (f, what) => { for (let i = 0; i < 150; i++) { const v = await f(); if (v) return v; await new Promise(r => setTimeout(r, 20)); } assert.fail('jamais arrivé : ' + what); };
async function phone(s, hello) {
  const ws = new WebSocket(`ws://localhost:${s.port}/live`), got = []; let shut = false; ws.on('message', (d, bin) => bin || got.push(JSON.parse(d))); ws.on('close', () => { shut = true; });
  await new Promise(r => ws.on('open', r)); ws.send(JSON.stringify(hello));
  const me = await until(() => got.find(m => m.t === 'in' || m.t === 'no'), 'entrée');
  return { got, me, shut: () => shut, send: m => ws.send(JSON.stringify(m)), last: t => got.filter(m => m.t === t).at(-1), close: () => ws.close() };
}
for (const [kind, make] of Object.entries(bases)) {
  const run = (name, f) => test(`${kind} : ${name}`, async () => {
    const db = await make(), s = await startServer({ tickMs: 30, base: null, db, byeMs: 400 });
    const api = async (path, u, body) => { const r = await fetch(`http://localhost:${s.port}/api/${path}`, { method: body ? 'POST' : 'GET', headers: u ? { authorization: 'Bearer ' + u.key } : {}, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
    const sign = async name => (await api('account', null, { name, skin: 3 })).body;
    const befriend = async (a, b) => { await api('friends', a, { code: b.me.code }); await api('friends', b, { code: a.me.code, what: 'yes' }); };
    const plan = async (u, more) => (await api('outings', u, { what: 'plan', title: 'Balade', at: Date.now() + 3600_000, place: 'Nice', ...more })).body;
    try { await f({ s, api, sign, befriend, plan }); } finally { s.close(); await db?.close(); }
  });
  run('une sortie dont le groupe a disparu peut être relancée', async ({ s, api, sign, plan }) => {
    const a = await sign('Ana'), b = await sign('Bob'), o = await plan(a), see = async u => (await api('outing?id=' + o.id, u)).body;
    await api('outings', b, { what: 'come', id: o.id, answer: 'yes' });
    const g = await phone(s, { t: 'create', name: 'Ana', key: a.key });
    assert.equal((await api('outings', a, { what: 'start', id: o.id, code: g.me.code })).body.code, g.me.code); assert.equal((await see(b)).code, g.me.code);
    g.send({ t: 'leave' }); await until(() => !s.groups.size, 'fin du groupe');
    for (const x of [await see(a), await see(b), (await api('outings', a)).body[0]]) { assert.equal(x.code, undefined); assert.equal(x.closed, true); }
    const h = await phone(s, { t: 'create', name: 'Ana', key: a.key }); await api('outings', a, { what: 'start', id: o.id, code: h.me.code });
    const back = await see(b); assert.equal(back.code, h.me.code); assert.equal(back.closed, undefined); h.close();
  });
  run('exclu du groupe : il perd la sortie, les autres reçoivent le nouveau code', async ({ s, api, sign, plan }) => {
    const [a, b, c, d] = [await sign('Ana'), await sign('Bob'), await sign('Zoé'), await sign('Dan')], o = await plan(a), see = async u => (await api('outing?id=' + o.id, u)).body;
    for (const u of [b, c]) await api('outings', u, { what: 'come', id: o.id, answer: 'yes' });
    const g = await phone(s, { t: 'create', name: 'Ana', key: a.key }); await api('outings', a, { what: 'start', id: o.id, code: g.me.code });
    const inside = [await phone(s, { t: 'join', code: g.me.code, name: 'Bob', key: b.key }), await phone(s, { t: 'join', code: g.me.code, name: 'Dan', key: d.key })]; // Dan est venu par le code, sans répondre à la sortie
    await until(() => g.last('state')?.members.filter(p => p.uid).length === 3, 'comptes reliés');
    for (const x of inside) g.send({ t: 'kick', id: x.me.id });
    const code = await until(async () => { const v = (await see(c)).code; return v && v !== g.me.code && v === g.last('state').code && v; }, 'nouveau code');
    assert.equal((await phone(s, { t: 'join', code, name: 'Zoé', key: c.key })).me.t, 'in');
    for (const u of [b, d]) { const x = await see(u); assert.ok(!x.code && !x.people); assert.equal((await api('outings', u, { what: 'come', id: o.id, answer: 'yes' })).body.why, 'retire'); }
    g.close();
  });
  run('seul le chef de file relie son groupe à sa sortie', async ({ s, api, sign, plan }) => {
    const a = await sign('Ana'), b = await sign('Bob'), o = await plan(b), g = await phone(s, { t: 'create', name: 'Ana', key: a.key });
    const x = await phone(s, { t: 'join', code: g.me.code, name: 'Bob', key: b.key }); await until(() => g.last('state')?.members.filter(p => p.uid).length === 2, 'comptes reliés');
    await api('outings', b, { what: 'start', id: o.id, code: g.me.code }); g.send({ t: 'kick', id: x.me.id }); await until(x.shut, 'exclusion');
    const seen = (await api('outing?id=' + o.id, b)).body; assert.equal(seen.code, undefined, 'l’exclu ne reçoit pas le nouveau code par sa propre sortie'); g.close();
  });
  run('on remet ça : invitation entre amis, un non reste un non', async ({ api, sign, befriend, plan }) => {
    const [a, b, c, d] = [await sign('Ana'), await sign('Bob'), await sign('Zoé'), await sign('Dan')]; await befriend(a, b); await befriend(a, d);
    await api('friends', a, { code: c.me.code }); // demande sans réponse : pas encore amis
    const o = await plan(a, { invite: [b.me.code, c.me.code, d.me.code, a.me.code, 'ZZZ', null] }); assert.equal(o.n, 1); assert.deepEqual(o.people.filter(p => p.answer === 'invited').map(p => p.name).sort(), ['Bob', 'Dan']);
    assert.equal((await api('me', b)).body.fresh.trips, 1); assert.equal((await api('me', c)).body.fresh.trips, undefined);
    const seen = (await api('outings', b)).body[0]; assert.equal(seen.me, 'invited'); assert.ok(!seen.people && !seen.code, 'les prénoms ne se voient qu’après avoir répondu');
    await api('outings', b, { what: 'come', id: o.id, answer: 'no' }); assert.equal((await api('me', b)).body.fresh.trips, undefined);
    const again = await plan(a, { id: o.id, invite: [b.me.code, d.me.code] }); assert.equal(again.people.find(p => p.name === 'Bob').answer, 'no'); assert.equal((await api('outings', b)).body.length, 0);
    await api('friends', a, { code: d.me.code, what: 'no' }); assert.equal((await api('outings', d)).body.length, 0, 'plus amis : plus d’invitation');
  });
  run('une sortie annulée retire les invitations sans réponse', async ({ api, sign, befriend, plan }) => {
    const a = await sign('Ana'), b = await sign('Bob'); await befriend(a, b); const o = await plan(a, { invite: [b.me.code] });
    await api('outings', a, { what: 'cancel', id: o.id }); assert.equal((await api('me', b)).body.fresh.trips, undefined); assert.equal((await api('outings', b)).body.length, 0);
  });
}
test('on quitte vraiment avant de remercier', async () => {
  const s = await startServer({ tickMs: 30, byeMs: 400 });
  try {
    const a = await phone(s, { t: 'create', name: 'Ana' }), b = await phone(s, { t: 'join', code: a.me.code, name: 'Bob' });
    a.send({ t: 'pos', lat: 43.7, lon: 7.3 }); await until(() => b.last('state')?.members.some(p => p.lat), 'position');
    a.send({ t: 'leave', thanks: true }); await until(() => a.last('bye'), 'au revoir'); await until(() => b.last('state').members.length === 1, 'départ'); assert.ok(!b.last('state').members.some(p => p.lat));
    a.send({ t: 'pos', lat: 43.7, lon: 7.3 }); a.send({ t: 'chat', text: 'encore là' }); a.send({ t: 'thank', k: 'guide', id: b.me.id });
    assert.deepEqual((await until(() => b.last('podium'), 'merci')).list.map(x => [x.name, x.k, x.n]), [['Bob', 'guide', 1]]);
    assert.ok(!b.last('chat')); assert.equal(b.last('state').members.length, 1); await until(a.shut, 'fermeture seule');
    const c = await phone(s, { t: 'join', code: a.me.code, name: 'Zoé' }); c.send({ t: 'leave' }); await until(c.shut, 'ancienne appli'); assert.ok(!c.last('bye'));
    b.send({ t: 'leave', thanks: true }); await until(b.shut, 'dernier parti'); assert.equal(s.groups.size, 0);
  } finally { s.close(); }
});
test('un merci n’est annoncé qu’à celui qui le reçoit, une fois', () => {
  const lea = { id: 'l', k: 'guide', n: 1 }, max = { id: 'm', k: 'pause', n: 1 };
  assert.equal(newThanks([], [lea], 'l').k, 'guide'); assert.equal(newThanks([lea], [lea, max], 'l'), null); assert.equal(newThanks([lea], [lea], 'l'), null);
  assert.equal(newThanks([lea], [{ ...lea, n: 2 }, max], 'l').k, 'guide'); assert.equal(newThanks([lea], [lea, { ...max, id: 'l' }], 'l').k, 'pause');
});
test('carnet : par compte, pas par prénom, sans les petits trajets ni la démo', () => {
  const t = (id, m, ids, more) => ({ id, start: id, m, ids, friends: Object.values(ids ?? {}), ...more });
  const l = [t(4, 20_000, { L: 'Léa B', M: 'Max' }), t(3, 10_000, { L: 'Léa' }), t(2, 900, { L: 'Léa' }), t(1, 8000, { X: 'Léa' }), t(0, 9000, null), t(5, 9000, { L: 'Léa' }, { demo: true })];
  assert.deepEqual(bande(l), [{ uid: 'L', name: 'Léa B', n: 2, m: 30_000 }]);
  assert.equal(together(l, l[1]), ''); assert.equal(together(l, l[0]), 'Ta 2e virée avec Léa B');
  assert.equal(together([t(2, 9000, { L: 'Léa', M: 'Max' }), t(1, 9000, { L: 'Léa', M: 'Max' })], t(2, 9000, { L: 'Léa', M: 'Max' })), 'Votre 2e virée ensemble');
});
test('aperçu des liens : l’image annoncée existe, à la bonne adresse et au bon format', async () => {
  const s = await startServer({ base: null });
  try {
    const html = await (await fetch(`http://localhost:${s.port}/`)).text(), img = /og:image" content="https:\/\/rallypote\.com\/([^"]+)"/.exec(html)[1], r = await fetch(`http://localhost:${s.port}/${img}`);
    assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/jpeg'); assert.ok((await r.arrayBuffer()).byteLength < 300_000);
  } finally { s.close(); }
});
