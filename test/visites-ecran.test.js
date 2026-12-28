// Visites en direct : justes, privées, et la vraie clé n'est jamais gardée par le téléphone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { get } from 'node:http';
import { startServer } from '../server.js';
import { openStore } from '../store.js';
import { tally, today } from '../compte.js';
let chromium; try { chromium = createRequire(import.meta.url)(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/playwright').chromium; } catch {}
const KEY = 'une-cle-de-moderation', visit = s => new Promise(ok => get(`http://localhost:${s.port}/`, { headers: { 'sec-fetch-mode': 'navigate' } }, r => { r.resume(); r.on('end', ok); }));
const read = (s, key) => fetch(`http://localhost:${s.port}/api/visites`, { headers: key ? { authorization: 'Bearer ' + key } : {} });
test('en direct : la base n’est lue qu’une fois, et rien n’est compté deux fois', async () => {
  const s = await openStore(null); let reads = 0; await s.count('2026-01-01', 'pages', 50); const eve = today(Date.now() - 864e5); await s.count(eve, 'pages', 7); await s.count(today(), 'pages', 3);
  const d = tally(async () => { reads++; return s; }); d.one('pages'); let l = await d.live(); assert.equal(l.days[0].pages, 4); assert.equal(l.days[1].pages, 7); assert.equal(l.days.length, 2); assert.equal(l.five, 1); assert.equal(l.full, true);
  const n = reads; d.one('pages'); d.most(4); d.most(2); l = await d.live(); assert.equal(l.days[0].pages, 5); assert.equal(l.days[0].pic, 4); assert.equal(l.hour, 2); assert.equal(reads, n);
  await d.save(); assert.equal((await d.live()).days[0].pages, 5); assert.equal((await s.days(today()))[0].pages, 5);
  let up = false; const e = tally(async () => up ? s : null); e.one('pages'); assert.equal((await e.live()).full, false); up = true; assert.equal((await e.live()).days[0].pages, 6);
});
test('adresse des visites : clé ou laissez-passer, et le laissez-passer n’ouvre rien d’autre', async () => {
  const s = await startServer({ base: null, modKey: KEY }), off = await startServer({ base: null, modKey: '' });
  try {
    assert.equal((await read(s)).status, 401); assert.equal((await read(s, 'x'.repeat(20))).status, 401); await visit(s); const a = await (await read(s, KEY)).json(); assert.equal(a.days[0].pages, 1); assert.ok(a.pass && a.pass !== KEY);
    const b = await (await read(s, a.pass)).json(); assert.equal(b.pass, undefined); assert.equal((await fetch(`http://localhost:${s.port}/api/moderation`, { headers: { authorization: 'Bearer ' + a.pass } })).status, 401);
    const at = `http://localhost:${s.port}/api/`, put = t => fetch(at + 'avis', { method: 'POST', body: JSON.stringify({ why: 'idee', text: t }) }), list = async (body, key = a.pass) => { const r = await fetch(at + 'visites?avis', { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + key }, body: body && JSON.stringify(body) }); return r.status === 200 ? r.json() : r.status; };
    assert.deepEqual(b.box, { avis: 0, reports: 0 }); await put('Un mode nuit'); assert.equal((await (await read(s, a.pass)).json()).box.avis, 1, 'compté aussitôt'); const [v] = await list(); assert.equal(v.text, 'Un mode nuit'); assert.equal(v.done, false);
    assert.equal((await list({ id: v.id, done: true }))[0].done, true); assert.equal((await (await read(s, a.pass)).json()).box.avis, 0); assert.equal(await list({ id: v.id, what: 'erase' }), 400); assert.equal(await list(null, 'x'.repeat(20)), 401); assert.equal(await list({ id: v.id, done: false }, 'x'.repeat(20)), 401);
    const m = (b, k) => fetch(at + 'moderation', { method: 'POST', headers: { authorization: 'Bearer ' + k }, body: JSON.stringify(b) }); assert.equal((await m({ what: 'tell', text: 'Bonjour' }, a.pass)).status, 401);
    for (const p of ['visites', 'visites.html', 'visites.js', 'visites.webmanifest', 'visites-192.png', 'api/visites']) assert.equal((await fetch(`http://localhost:${off.port}/${p}`)).status, 404, p);
  } finally { s.close(); off.close(); }
});
test('page des visites : le nombre monte tout seul', { skip: !chromium && 'Playwright absent', timeout: 50_000 }, async () => {
  const s = await startServer({ base: null, modKey: KEY }), b = await chromium.launch(), bad = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, serviceWorkers: 'block' })).newPage(); p.on('pageerror', e => bad.push(e.message)); await visit(s);
    await p.goto(`http://localhost:${s.port}/visites`); await p.fill('#key', 'mauvaise'); await p.click('#door button'); await p.getByText('Clé refusée.').waitFor(); await p.fill('#key', KEY); await p.click('#door button');
    await p.waitForFunction(() => document.getElementById('today').textContent === '1'); await visit(s); await visit(s); await p.waitForFunction(() => document.getElementById('today').textContent === '3', null, { timeout: 9000 });
    assert.match(await p.textContent('#avisState'), /Rien de nouveau/); await fetch(`http://localhost:${s.port}/api/avis`, { method: 'POST', body: JSON.stringify({ why: 'idee', text: 'Ajoute un <b>mode</b> moto' }) }); await p.getByText('Ajoute un <b>mode</b> moto').waitFor({ timeout: 9000 }); assert.equal(await p.textContent('#avisState'), '1 à lire');
    assert.ok(!(await p.evaluate(() => JSON.stringify({ ...localStorage }))).includes(KEY)); if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + '/visites.png', fullPage: true });
    await p.click('#avisNew button'); await p.waitForFunction(() => /Rien de nouveau/.test(document.getElementById('avisState').textContent)); assert.equal(await p.locator('#avisOld').isVisible(), true);
    await p.reload(); await p.waitForFunction(() => document.getElementById('today').textContent === '3'); assert.equal(await p.locator('#door').isVisible(), false); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const cdp = await p.context().newCDPSession(p), m = await cdp.send('Page.getAppManifest'); assert.deepEqual(m.errors, []); assert.match(m.url, /visites\.webmanifest$/); const w = JSON.parse(m.data); assert.equal(w.id, '/visites'); for (const i of w.icons) assert.equal((await fetch(`http://localhost:${s.port}/${i.src}`)).headers.get('content-type'), 'image/png'); assert.deepEqual((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors.filter(e => e.errorId !== 'in-incognito'), []);
    await p.click('#forget'); assert.ok(await p.locator('#door').isVisible()); assert.equal(await p.evaluate(() => localStorage.getItem('visites')), null); assert.deepEqual(bad, []);
  } finally { await b.close(); s.close(); }
});
test('serveur endormi : la page s’ouvre quand même, avec les derniers chiffres et leur heure', { skip: !chromium && 'Playwright absent', timeout: 50_000 }, async () => {
  let s = await startServer({ base: null, modKey: KEY }); const port = s.port, b = await chromium.launch(); let wait = null;
  try {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })).newPage(); await visit(s); await visit(s);
    await p.goto(`http://localhost:${port}/visites`); await p.fill('#key', KEY); await p.click('#door button'); await p.waitForFunction(() => document.getElementById('today').textContent === '2'); assert.equal(await p.evaluate(async () => { await navigator.serviceWorker.ready; return (await navigator.serviceWorker.getRegistration('/visites')).scope.endsWith('/visites'); }), true); await p.waitForFunction(() => navigator.serviceWorker.controller);
    assert.ok(!(await p.evaluate(() => JSON.stringify({ ...localStorage }))).includes(KEY)); s.close(); s = null;
    // Pendant le réveil, l'hébergeur répond à notre place par sa page d'attente
    const { createServer } = await import('node:http'); wait = createServer((q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end('<h1>Service waking up</h1>')); for (let i = 0; i < 40 && !wait.listening; i++) await new Promise(ok => { wait.once('error', () => setTimeout(ok, 100)); wait.listen(port, ok); });
    await p.reload(); await p.getByText('Le serveur se réveille').waitFor(); assert.equal(await p.textContent('#today'), '2'); assert.match(await p.textContent('#live'), /^Chiffres du /); assert.equal(await p.locator('#door').isVisible(), false); if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + '/visites-reveil.png' });
    wait.closeAllConnections(); await new Promise(ok => wait.close(ok)); wait = null; s = await startServer({ base: null, modKey: KEY, port }); await p.waitForFunction(() => /^En direct/.test(document.getElementById('live').textContent), null, { timeout: 15_000 }); assert.equal(await p.textContent('#state'), '');
  } finally { await b.close(); s?.close(); wait?.closeAllConnections(); wait?.close(); }
});
