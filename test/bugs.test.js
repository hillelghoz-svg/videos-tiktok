// Un essai par bug corrigé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import WebSocket from 'ws';
import { startServer } from '../server.js';
import { firstName, openStore } from '../store.js';
import { since } from '../public/live.js';

const until = async (f, why = '', ms = 12_000) => { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) throw new Error('rien : ' + (why || f)); await new Promise(r => setTimeout(r, 20)); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function friend(port, first) {
  const ws = new WebSocket(`ws://localhost:${port}/live`), p = { ws, got: [], send: m => ws.send(JSON.stringify(m)) };
  ws.on('message', (d, bin) => bin || p.got.push(JSON.parse(d))); await new Promise(r => ws.on('open', r)); p.send(first);
  p.in = await until(() => p.got.find(m => m.t === 'in' || m.t === 'no')); p.who = n => p.got.findLast(m => m.t === 'state')?.members.find(x => x.name === n); return p;
}
const base = { tickMs: 30, base: null };

test('prénoms : même mot, même prénom ; rien d’invisible ni d’empilé', async () => {
  assert.equal(firstName('Le\u0301a'), 'Léa'); assert.equal(firstName('Ｌéa'), 'Léa'); assert.equal(firstName('L\u3164é\u115fa\u200d'), 'Léa');
  for (const x of ['\u3164', '\u2800\u2800', '\ufe0f', '\u0301', ' ', 5, null]) assert.equal(firstName(x), '');
  assert.equal(firstName('a' + '\u0336'.repeat(9)).length, 3); assert.equal(firstName('Ana\nLou'), 'Ana Lou');
  for (const x of ['Zoé', 'Jean-Luc', 'محمد', 'Nguyễn', '李雷', 'Max 😀', 'O’Neil']) assert.equal(firstName(x), x.normalize('NFKC'));
  const s = await startServer(base);
  try {
    const a = await friend(s.port, { t: 'create', name: 'Léa' }); await friend(s.port, { t: 'join', code: a.in.code, name: 'Le\u0301a' }); await friend(s.port, { t: 'join', code: a.in.code, name: '\u3164' });
    assert.deepEqual([...s.groups.get(a.in.code).members.values()].map(p => p.name), ['Léa', 'Léa 2', 'Anonyme']);
  } finally { s.close(); }
});

test('amis : 200 inconnus refusés ou en attente ne bloquent plus la liste', async () => {
  const s = await openStore(), v = await s.create({ name: 'Victime' }), id = async x => (await s.who(x.key)).id, me = await id(v), all = [];
  for (let i = 0; i < 201; i++) { const x = await s.create({ name: 'A' + i }); all.push(x); assert.equal(await s.ask(await id(x), v.me.code), 'sent'); }
  assert.equal((await s.fresh(me)).asks, 200, 'la 201e ne s’ajoute pas, sans le dire');
  const f = await s.create({ name: 'Zoé' }); assert.equal(await s.ask(me, f.me.code), 'sent'); await s.answer(await id(f), v.me.code, 'yes');
  assert.equal((await s.friends(me))[0].name, 'Zoé', 'les amis avant les demandes');
  assert.equal(await s.ask(me, all[200].me.code), 'ok', 'demande tue, mais croisée : accord');
  for (const x of all.slice(0, 200)) await s.answer(me, x.me.code, 'no');
  const g = await s.create({ name: 'Tom' }); assert.equal(await s.ask(me, g.me.code), 'sent');
});

test('kilomètres : changer de compte en route ne les donne pas au nouveau', async () => {
  const s = await startServer({ ...base, saveMs: 600_000, topSpeed: 50_000 }), api = async (path, key, body) => (await fetch(`http://localhost:${s.port}/api/${path}`, { method: body ? 'POST' : 'GET', headers: key ? { authorization: 'Bearer ' + key } : {}, body: body && JSON.stringify(body) })).json();
  try {
    const a = await api('account', null, { name: 'Ana' }), b = await api('account', null, { name: 'Bob' }), p = await friend(s.port, { t: 'create', name: 'Ana', key: a.key });
    await until(() => p.who('Ana')?.uid === a.me.code);
    for (let i = 0; i < 6; i++) { p.send({ t: 'pos', lat: 43.7 + i * .0016, lon: 7.28 }); await wait(20); }
    p.send({ t: 'face', key: b.key }); await until(() => p.who('Ana')?.uid === b.me.code);
    const km = async x => (await api('ranking', x.key)).metres;
    await until(async () => await km(a) > 500, 'kilomètres d’Ana'); assert.equal(await km(b), 0);
    for (let i = 6; i < 12; i++) { p.send({ t: 'pos', lat: 43.7 + i * .0016, lon: 7.28 }); await wait(20); }
    const was = await km(a); p.send({ t: 'leave' }); await until(async () => await km(b) > 500, 'kilomètres de Bob'); assert.equal(await km(a), was);
  } finally { s.close(); }
});

test('GPS imprécis : le groupe le sait, et un vrai point l’efface', async () => {
  const s = await startServer(base);
  try {
    const a = await friend(s.port, { t: 'create', name: 'Ana' }), b = await friend(s.port, { t: 'join', code: a.in.code, name: 'Bob' });
    b.send({ t: 'vague' }); await until(() => a.who('Bob')?.vague); assert.equal(a.who('Bob').lat, undefined);
    b.send({ t: 'pos', lat: 43.7, lon: 7.3 }); await until(() => a.who('Bob')?.lat && !a.who('Bob').vague);
  } finally { s.close(); }
});

test('horloge du téléphone reculée : le temps écoulé reste juste', () => {
  const now = Date.now, s = { d: Date.now(), p: performance.now() - 15_000 };
  try { Date.now = () => now() - 3600_000; assert.ok(since(s) >= 15_000); Date.now = () => now() + 60_000; assert.ok(since(s) >= 59_000); } finally { Date.now = now; }
  assert.equal(since(undefined), Infinity);
});

/* Dans un vrai navigateur, s'il y en a un */
let chromium; for (const from of [import.meta.url, '/opt/node22/lib/node_modules/x.js']) try { chromium ??= createRequire(from)('playwright').chromium; } catch {}
const shots = process.env.CAPTURES;
const web = (name, f) => test(name, { skip: !chromium && 'Playwright absent', timeout: 110_000 }, async () => {
  const s = await startServer(base), b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), url = `http://localhost:${s.port}/`;
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'fr-FR', serviceWorkers: 'block', geolocation: { latitude: 43.7, longitude: 7.26, accuracy: 10 }, permissions: ['geolocation'] });
  await c.route(u => u.hostname !== 'localhost', r => r.abort());
  await c.addInitScript(() => { localStorage.setItem('accord', '1'); if (!localStorage.voix) localStorage.setItem('voix', 'muet'); if (!localStorage.mainslibres) localStorage.setItem('mainslibres', '0');
    window.said = []; addEventListener('DOMContentLoaded', () => { const a = document.getElementById('alert'); if (a) new MutationObserver(() => { if (!a.hidden) window.said.push(a.innerText.replace(/\s+/g, ' ')); }).observe(a, { childList: true, attributes: true }); }); });
  const bad = [], page = async (hash = '') => { const p = await c.newPage(); p.setDefaultTimeout(20_000); p.on('pageerror', e => { bad.push(e.message); console.error(e.stack); }); await p.goto(url + hash); return p; };
  const shot = async (p, n) => { if (shots) for (const [w, h] of [[390, 844], [360, 640]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(300); await p.screenshot({ path: `${shots}/${n}-${w}.png` }); } };
  const solo = p => p.waitForFunction(() => document.getElementById('drive').classList.contains('solo') && document.getElementById('codeTop').textContent.length === 8);
  const lead = async (p, name) => { await solo(p); await p.evaluate(() => document.querySelector('[data-tab=convoi]').click()); await p.fill('#name', name); await p.click('#create'); await p.waitForFunction(() => !document.getElementById('drive').classList.contains('solo')); return p.textContent('#codeTop'); };
  const box = (p, k) => p.evaluate(k => localStorage.getItem(k), k), press = async (p, r) => { const b = p.locator('#alert button', { hasText: r }); await b.waitFor(); await p.waitForTimeout(500); await b.click(); }; // un bouton tout juste apparu ignore l’appui 0,4 s
  try { await f({ s, c, page, shot, solo, lead, box, press }); assert.deepEqual(bad, []); } finally { await b.close(); s.close(); }
});

web('position imprécise : rien ne part, chacun sait pourquoi', async ({ s, c, page, shot, lead }) => {
  const p = await page(), code = await lead(p, 'Bob'), z = await friend(s.port, { t: 'join', code, name: 'Zoé' }), bob = () => [...s.groups.get(code).members.values()][0];
  const alive = setInterval(() => z.send({ t: 'pos', lat: 43.7, lon: 7.261 }), 1000); await until(() => bob().pos);
  try {
    await c.setGeolocation({ latitude: 43.73, longitude: 7.26, accuracy: 4000 }); await until(() => bob().vague, 'imprécis', 20_000); assert.equal(bob().pos.lat, 43.7);
    assert.match(await p.textContent('#warn'), /position exacte/); await p.evaluate(() => document.querySelector('[data-tab=carte]').click()); await shot(p, 'vague');
    const seen = bob().seen; await wait(9500); assert.equal(bob().seen, seen, 'l’ancien point ne redevient pas frais');
    await c.setGeolocation({ latitude: 43.701, longitude: 7.26, accuracy: 8 }); await until(() => !bob().vague && bob().pos.lat === 43.701); await p.waitForSelector('#warn', { state: 'hidden' });
    z.send({ t: 'vague' }); clearInterval(alive); await p.waitForFunction(() => window.said.some(t => t === 'Zoé : GPS imprécis'), null, { timeout: 45_000 });
    assert.ok(!(await p.evaluate(() => window.said)).some(t => /décroché|n'envoie plus/.test(t))); await p.evaluate(() => document.querySelector('[data-tab=convoi]').click()); await shot(p, 'vague-ami');
  } finally { clearInterval(alive); }
});

web('rouler seul ne fait pas perdre sa place de chef', async ({ s, page, solo, lead, box }) => {
  const p = await page(), code = await lead(p, 'Ana'), z = await friend(s.port, { t: 'join', code, name: 'Zoé' }); await p.waitForFunction(() => document.querySelectorAll('#list li').length === 2); await p.close();
  const q = await page(); await solo(q); assert.equal(JSON.parse(await box(q, 'dernier')).code, code); const own = JSON.parse(await until(() => box(q, 'seul'))).code; assert.notEqual(own, code); await q.close();
  const r = await page(); await solo(r); assert.equal(await r.textContent('#codeTop'), own, 'le trajet seul reprend'); assert.equal(await r.locator('#rejoin').getAttribute('hidden'), null);
  await r.evaluate(h => { location.hash = h; }, code); await r.click('#join'); await r.waitForFunction(c => document.getElementById('codeTop').textContent === c, code);
  const g = s.groups.get(code), all = [...g.members.values()]; assert.deepEqual(all.map(x => x.name), ['Ana', 'Zoé']); assert.equal(g.members.get(g.lead).name, 'Ana'); assert.ok(all[0].ws); z.ws.close();
});

web('compte supprimé : il ne renaît que sur demande', async ({ c, page, shot, solo, lead, box }) => {
  const p = await page(); await lead(p, 'Bob'); const key = JSON.parse(await until(() => box(p, 'compte'))), made = []; c.on('request', r => { if (r.url().endsWith('/api/account')) made.push(r.url()); });
  await p.evaluate(() => { const b = document.getElementById('eraseMe'); b.click(); b.click(); }); await until(async () => !(await box(p, 'compte')));
  await p.reload(); await p.waitForFunction(() => document.getElementById('codeTop').textContent.length === 8); await p.evaluate(() => document.querySelector('.me-face[data-open=profile]').click()); await p.waitForSelector('#noAccount', { state: 'visible' });
  await wait(1500); assert.equal(await box(p, 'compte'), null); assert.deepEqual(made, []); assert.equal(await p.isVisible('#eraseMe'), false); await p.locator('#noAccount').scrollIntoViewIfNeeded(); await shot(p, 'sans-compte');
  await p.click('#remake'); await until(() => box(p, 'compte')); assert.equal(made.length, 1); await p.waitForSelector('#noAccount', { state: 'hidden' }); assert.match(await p.textContent('#mycode'), /^[A-Z0-9]{7}$/);
  // Supprimé depuis un autre appareil : ce téléphone ne le recrée pas non plus.
  const now = JSON.parse(await box(p, 'compte')); assert.notEqual(now, key); await p.evaluate(k => fetch('api/me', { method: 'DELETE', headers: { authorization: 'Bearer ' + k } }), now);
  await p.reload(); await until(async () => !(await box(p, 'compte'))); await wait(1000); assert.equal(made.length, 1);
});

web('compte retrouvé : il garde son prénom', async ({ s, page, solo, lead, box }) => {
  const ana = await (await fetch(`http://localhost:${s.port}/api/account`, { method: 'POST', body: JSON.stringify({ name: 'Ana', skin: 4 }) })).json();
  const p = await page(); await lead(p, 'Bob'); await until(() => box(p, 'compte'));
  await p.evaluate(k => { document.getElementById('oldKey').value = k; document.getElementById('restore').requestSubmit(); }, ana.key); await until(async () => JSON.parse(await box(p, 'compte')) === ana.key);
  await p.evaluate(() => sessionStorage.clear()); const q = await page(); await solo(q); assert.equal(await q.inputValue('#name'), 'Ana');
  await q.evaluate(() => document.querySelector('[data-tab=convoi]').click()); await q.click('#create'); await wait(800);
  assert.equal((await (await fetch(`http://localhost:${s.port}/api/me`, { headers: { authorization: 'Bearer ' + ana.key } })).json()).me.name, 'Ana');
});

web('lien d’un autre groupe : on reste, sauf deux appuis', async ({ s, page, shot, lead, press }) => {
  const p = await page(), code = await lead(p, 'Bob'), z = await friend(s.port, { t: 'create', name: 'Cam' }), here = () => p.url().split('#')[1], go = h => p.evaluate(h => { location.hash = h; }, h);
  await go(z.in.code); await p.waitForFunction(() => /déjà dans un groupe/.test(document.getElementById('alert').textContent)); assert.equal(here(), code); await shot(p, 'autre-lien');
  await press(p, 'Changer'); await shot(p, 'autre-lien-2'); await p.waitForSelector('#alert', { state: 'hidden' }); assert.equal(await p.textContent('#codeTop'), code);
  await go('ZZZZZZZZ'); await press(p, 'Changer'); await press(p, 'Oui, changer'); await p.waitForFunction(() => /introuvable/.test(document.getElementById('alert').textContent)); assert.equal(await p.textContent('#codeTop'), code); assert.equal(here(), code);
  await go(z.in.code); await press(p, 'Changer'); await press(p, 'Oui, changer'); await p.waitForFunction(() => /Cam t’invite/.test(document.getElementById('guestT').textContent)); await until(() => !s.groups.has(code)); await shot(p, 'autre-groupe');
  await p.click('#join'); await p.waitForFunction(c => document.getElementById('codeTop').textContent === c, z.in.code);
});

web('prénom très large : la distance reste lisible', async ({ s, page, shot, lead }) => {
  const p = await page(), code = await lead(p, 'Bob'), z = await friend(s.port, { t: 'join', code, name: 'W'.repeat(16) }); z.send({ t: 'pos', lat: 43.8, lon: 7.26 });
  await p.setViewportSize({ width: 360, height: 640 }); await p.waitForFunction(() => /km/.test(document.querySelector('#list li:last-child b').textContent)); await shot(p, 'large');
  const [n, b, li] = await p.evaluate(() => { const li = document.querySelector('#list li:last-child'), r = e => { const x = e.getBoundingClientRect(); return [x.left, x.right]; }, t = document.createRange(); t.selectNodeContents(li.querySelector('.who > span:nth-child(2)').firstChild); return [r(t), r(li.querySelector('b')), r(li)]; });
  assert.ok(b[1] <= li[1] + 1 && n[1] <= b[0] + 1, JSON.stringify([n, b, li]));
});
