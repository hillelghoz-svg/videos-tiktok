// Compter le monde sans suivre personne : des totaux par jour, lus seulement avec la clé.
import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { get } from 'node:http';
import { startServer } from '../server.js';
import { openStore, move } from '../store.js';
import { tally, today, WHAT } from '../compte.js';
const KEY = 'une-cle-de-moderation', pg = () => { const p = new PGlite(); return { all: async (q, v) => (await p.query(q, v)).rows, close: () => p.close() }; };
const phone = (s, hello) => new Promise(ok => { const ws = new WebSocket(`ws://localhost:${s.port}/live`); ws.on('open', () => ws.send(JSON.stringify(hello))); ws.on('message', d => { const m = JSON.parse(d); if (['in', 'no'].includes(m.t)) ok({ ...m, ws }); }); });

for (const [name, base] of [['sqlite', async () => undefined], ['postgres', async () => pg()]]) test(`totaux par jour (${name}) : justes, sans rien sur les personnes`, async () => {
  const db = await base(), s = await startServer({ base: null, db, modKey: KEY }), at = `http://localhost:${s.port}`, read = key => fetch(at + '/api/moderation?jours', { headers: key ? { authorization: 'Bearer ' + key } : {} });
  try {
    const visit = p => new Promise(ok => get(at + p, { headers: { 'sec-fetch-mode': 'navigate' } }, r => { r.resume(); r.on('end', ok); }));
    await visit('/'); await visit('/');
    await fetch(at + '/'); await visit('/confidentialite'); // copie, robot, autre page : pas une visite
    const a = await phone(s, { t: 'create', name: 'Ana' }), b = await phone(s, { t: 'join', code: a.code, name: 'Bob' }), c = await phone(s, { t: 'join', code: a.code, name: 'Max' });
    await phone(s, { t: 'join', code: 'ABCD2345', name: 'Zoé' }); await phone(s, { t: 'create', name: 'Seul' });
    b.ws.terminate(); await phone(s, { t: 'join', code: a.code, name: 'Bob', token: b.token }); // de retour après une coupure : pas compté
    assert.equal((await read()).status, 401); assert.equal((await read('x'.repeat(20))).status, 401);
    const [d, ...more] = await (await read(KEY)).json(); assert.deepEqual(more, []); assert.equal(d.day, today()); const { day, pic, ...n } = d; assert.deepEqual(n, { pages: 2, cartes: 2, groupes: 1, entrees: 2 }); assert.ok(pic >= 3 && pic <= 5, String(pic));
    await phone(s, { t: 'create', name: 'Lia' }); const [e] = await (await read(KEY)).json(); assert.equal(e.cartes, 3, 'les totaux s’ajoutent en base'); assert.ok(e.pic >= pic);
    assert.deepEqual(Object.keys(e).sort(), ['day', ...WHAT].sort()); assert.ok(Object.entries(e).every(([k, v]) => k === 'day' || Number.isInteger(v))); void c;
    assert.ok(Array.isArray(await (await fetch(at + '/api/moderation', { headers: { authorization: 'Bearer ' + KEY } })).json()));
  } finally { s.close(); }
});
test('totaux : la base manque puis revient, rien de perdu ni compté deux fois ; un an au plus ; copiés dans la nouvelle base', async () => {
  let up = false; const s = await openStore(null), days = tally(async () => up ? s : null);
  days.one('pages'); days.most(4); days.most(2); await days.save(); assert.equal(days.size, 5); days.one('pages'); up = true; await days.save(); await days.save(); assert.equal(days.size, 0);
  assert.deepEqual(await s.days('2000-01-01'), [{ day: today(), pages: 2, pic: 4 }]);
  await s.count('2020-01-01', 'pages', 9); await s.sweep(); assert.equal((await s.days('2000-01-01')).length, 1);
  assert.equal(today(Date.parse('2026-07-14T22:30:00Z')), '2026-07-15', 'jour de France, pas de Londres');
  const old = pg(), to = pg(), o = await openStore(null, old); await o.count('2026-12-26', 'pages', 7); await openStore(null, to); assert.equal((await move(old, to)).days, 1); assert.equal(Number((await to.all('SELECT n FROM days'))[0].n), 7);
});
test('confidentialité : dit ce qui est compté, sans prétendre ne rien compter', () => {
  const t = readFileSync(new URL('../public/confidentialite.html', import.meta.url), 'utf8'); assert.doesNotMatch(t, /ni outil de mesure d’audience/); for (const w of [/Ce que nous comptons/, /visites du site/, /effacés au bout d’un an/]) assert.match(t, w);
});
