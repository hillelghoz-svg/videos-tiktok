import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import WebSocket from 'ws';
import { startServer } from '../server.js';

async function friend(port, first) {
  const ws = new WebSocket(`ws://localhost:${port}/live`), got = [], waits = new Set();
  ws.on('message', (d, bin) => { if (!bin) { got.push(JSON.parse(d)); for (const f of waits) f(); } });
  const until = f => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('rien reçu : ' + f)), 25_000), look = () => { const m = got.findLast(f); if (m) { clearTimeout(t); waits.delete(look); ok(m); } }; waits.add(look); look(); });
  await new Promise(r => ws.on('open', r)); ws.send(JSON.stringify(first));
  return { ws, until, send: m => ws.send(JSON.stringify(m)), in: await until(m => m.t === 'in') };
}
const peek = (s, code, o = {}) => fetch(`http://localhost:${s.port}/api/apercu`, { method: 'POST', body: JSON.stringify({ code }), ...o }).then(async r => [r.status, r.status === 403 && !r.headers.get('content-type') ? null : await r.json()]);
const run = (name, opts, f) => test(name, async () => { const s = await startServer({ tickMs: 50, base: null, ...opts }); try { await f(s); } finally { s.close(); } });

run('aperçu : le chef et le nombre, rien d’autre', {}, async s => {
  const a = await friend(s.port, { t: 'create', name: 'Ana' });
  assert.deepEqual(await peek(s, a.in.code.toLowerCase()), [200, { host: 'Ana', n: 1 }]);
  assert.equal(s.groups.get(a.in.code).members.size, 1, 'regarder ne fait pas entrer');
  assert.deepEqual(await peek(s, 'ZZZZZZZZ'), [404, { why: 'code' }]);
  assert.equal((await peek(s, { x: 1 }))[0], 404);
  assert.equal((await peek(s, a.in.code, { headers: { origin: 'https://mechant.example' } }))[0], 403);
  s.groups.get(a.in.code).closed = true;
  assert.deepEqual(await peek(s, a.in.code), [403, { why: 'closed' }]);
});
run('aperçu : groupe complet', {}, async s => {
  const a = await friend(s.port, { t: 'create', name: 'Ana' }), g = s.groups.get(a.in.code), p = [...g.members.values()][0];
  for (let i = 0; i < 19; i++) g.members.set('x' + i, { ...p, id: 'x' + i, ws: null, left: Date.now() });
  assert.deepEqual(await peek(s, a.in.code), [403, { why: 'full' }]);
});
run('aperçu : deviner les codes est freiné, avec le même compteur que l’entrée', { joinsPerMinute: 3 }, async s => {
  const a = await friend(s.port, { t: 'create', name: 'Ana' });
  for (let i = 0; i < 3; i++) assert.equal((await peek(s, 'ZZZZZZZZ'))[1].why, 'code');
  assert.deepEqual(await peek(s, a.in.code), [429, { why: 'slow' }]);
});

/* Dans un vrai navigateur, s'il y en a un */
let chromium; for (const from of [import.meta.url, '/opt/node22/lib/node_modules/x.js']) try { chromium ??= createRequire(from)('playwright').chromium; } catch {}
const shots = process.env.CAPTURES; // dossier où ranger des captures, pour regarder
const web = (name, f) => test(name, { skip: !chromium, timeout: 110_000 }, async () => {
  const s = await startServer({ tickMs: 50, base: null }), b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const open = async (hash = '', o = {}) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'fr-FR', serviceWorkers: 'block', geolocation: { latitude: 43.695, longitude: 7.268 }, permissions: ['geolocation'], ...o });
    // On compte les demandes de position et de micro, et on simule la reconnaissance vocale.
    await c.addInitScript(() => {
      window.asked = { place: 0, ear: 0 };
      const w = navigator.geolocation.watchPosition.bind(navigator.geolocation); navigator.geolocation.watchPosition = (...a) => { window.asked.place++; return w(...a); };
      window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { window.asked.ear++; window.ear = this; } abort() {} };
    });
    const p = await c.newPage(); p.setDefaultTimeout(25_000); p.bad = []; p.on('pageerror', e => { p.bad.push(e.message); console.error(e.stack); });
    await p.goto(`http://localhost:${s.port}/${hash && '#' + hash}`); return p;
  };
  const shot = async (p, n) => { if (shots) for (const [w, h] of [[390, 844], [360, 640]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250); await p.screenshot({ path: `${shots}/${n}-${w}.png` }); } };
  try { await f({ s, open, shot }); } finally { await b.close(); s.close(); }
});
const asked = p => p.evaluate(() => window.asked);

web('première ouverture : rien n’est demandé avant l’accord, puis une seule fois', async ({ open, shot }) => {
  const p = await open(); await p.waitForSelector('#accord[open]'); await shot(p, 'accord');
  assert.deepEqual(await asked(p), { place: 0, ear: 0 });
  await p.click('#accordNo'); await p.waitForSelector('#create', { state: 'visible' }); await shot(p, 'refus-accord');
  assert.equal((await asked(p)).place, 0);
  await p.fill('#name', 'Léa'); await p.click('#create'); await p.click('#accordYes');
  await p.waitForSelector('#p-convoi:not([hidden]) #list li'); assert.ok((await asked(p)).place > 0); assert.equal((await asked(p)).ear, 0);
  await p.reload(); await p.waitForSelector('#drive:not([hidden])'); assert.equal(await p.isVisible('#accord'), false);
  assert.deepEqual(p.bad, []);
});
web('invité : qui invite, un bouton, puis le groupe et le bouton pour partir', async ({ s, open, shot }) => {
  const a = await friend(s.port, { t: 'create', name: 'Ana' }); a.send({ t: 'pos', lat: 43.7, lon: 7.27, speed: 0 });
  const alive = setInterval(() => a.ws.readyState === 1 && a.send({ t: 'pos', lat: 43.7, lon: 7.27, speed: 0 }), 2000);
  alive.unref(); const p = await open(a.in.code); await p.waitForFunction(() => document.getElementById('guestT').textContent === 'Ana t’invite à rouler'); await shot(p, 'invite');
  assert.equal(await p.isVisible('#create'), false); assert.equal(await p.isVisible('#accord'), false); assert.equal((await asked(p)).place, 0);
  assert.match(await p.textContent('#deal'), /verra ta position/);
  await p.click('#join'); assert.match(await p.textContent('#err'), /prénom/);
  await p.click('#others'); assert.ok(await p.isVisible('#create')); await shot(p, 'autres-choix');
  await p.fill('#name', 'Léa'); await p.click('#join');
  await a.until(m => m.t === 'state' && m.members.length === 2 && m.members[1].lat);
  await p.waitForFunction(() => document.getElementById('goto').textContent.includes('Ana\nchoisit')); assert.equal((await asked(p)).ear, 0, 'le micro attend'); await shot(p, 'carte');
  await p.click('[data-tab=lieux]'); assert.equal(await p.isVisible('#onMap'), false); assert.match(await p.textContent('#led'), /^Ana choisit/); await shot(p, 'lieux');
  await p.click('[data-tab=menu]'); assert.equal(await p.isVisible('#leave'), false); await shot(p, 'menu');
  await p.click('[data-tab=convoi]'); assert.equal(await p.locator('#p-convoi #list li').count(), 2); await shot(p, 'groupe');
  await p.reload(); await p.waitForFunction(() => document.getElementById('online').textContent === '2/2 en ligne'); assert.equal(await p.isVisible('#guest'), false, 'rechargé en route : pas d’écran d’invitation');
  // Le copilote mains libres est proposé après un premier usage, jamais imposé.
  await p.click('[data-tab=carte]'); await p.click('#ask'); await p.waitForFunction(() => window.ear);
  await p.evaluate(() => window.ear.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'où est Ana' }], { isFinal: true })] }));
  await p.waitForFunction(() => document.getElementById('alert').textContent.includes('mains libres'));  await p.waitForTimeout(450); // un bouton qui vient de remplacer une autre annonce ignore l'appui en cours
  assert.deepEqual(await p.evaluate(() => { const t = () => document.getElementById('hands').textContent, was = t(); document.querySelector('#alert button').click(); return [was, t()]; }), ['Désactivé', 'Activé']); await p.click('[data-tab=convoi]');
  clearInterval(alive); a.ws.terminate(); await p.waitForFunction(() => /vu il y a \d+ s/.test(document.getElementById('list').textContent)); await shot(p, 'vu');
  await p.locator('#leave').scrollIntoViewIfNeeded(); assert.equal(await p.textContent('#leave'), 'Quitter le groupe'); await shot(p, 'quitter');
  await p.evaluate(() => { const b = document.getElementById('leave'); b.click(); b.click(); });
  await p.waitForSelector('#drive.solo'); assert.equal(await p.textContent('#leave'), 'Terminer le trajet');
  assert.equal(s.groups.get(a.in.code).members.size, 1); assert.deepEqual(p.bad, []);
});
web('lien périmé : un écran qui reste, sans demander la position', async ({ s, open, shot }) => {
  const p = await open('ZZZZZZZZ'); await p.waitForSelector('#deadBox', { state: 'visible' }); await shot(p, 'perime');
  assert.equal(await p.textContent('#guestT'), 'Groupe introuvable'); assert.equal((await asked(p)).place, 0);
  // Le groupe revient (redémarrage du serveur) : « Réessayer » suffit.
  const a = await friend(s.port, { t: 'create', name: 'Ana' }); s.groups.set('ZZZZZZZZ', s.groups.get(a.in.code));
  await p.click('#deadRetry'); await p.waitForFunction(() => document.getElementById('guestT').textContent.startsWith('Ana')); assert.ok(await p.isVisible('#join'));
  s.groups.delete('ZZZZZZZZ'); await p.fill('#name', 'Léa'); await p.click('#join'); await p.waitForSelector('#deadBox', { state: 'visible' });
  await p.click('#deadAlone'); await p.click('#accordYes'); await p.waitForSelector('#drive.solo');
  // Un code mal tapé ne fait pas perdre la carte.
  await p.click('[data-tab=convoi]'); assert.match(await p.getAttribute('#create', 'class'), /main/);
  await p.fill('#code', 'YYYYYYYY'); await p.click('#join'); await p.waitForFunction(() => document.getElementById('err').textContent.includes('introuvable')); assert.ok(await p.isVisible('#drive.solo')); await shot(p, 'code-faux');
  assert.deepEqual(p.bad, []);
});
web('position refusée : on explique, et tout repart dès qu’elle est accordée', async ({ s, open, shot }) => {
  const a = await friend(s.port, { t: 'create', name: 'Ana' }); a.send({ t: 'pos', lat: 43.7, lon: 7.27, speed: 0 });
  const p = await open(a.in.code, { permissions: [] }); await p.fill('#name', 'Léa'); await p.click('#join');
  await p.waitForSelector('#warnHow', { state: 'visible' }); assert.match(await p.textContent('#warn'), /ne te voit pas/); await shot(p, 'refusee');
  await p.click('#warnHow'); await shot(p, 'comment-faire'); await p.click('#placeRetry'); await p.waitForFunction(() => document.getElementById('placeNote').textContent.startsWith('Toujours'));
  await p.click('#placeSkip'); assert.equal(await p.isVisible('#warn'), false);
  await p.context().grantPermissions(['geolocation']);
  await a.until(m => m.t === 'state' && m.members[1]?.lat); assert.deepEqual(p.bad, []);
});
