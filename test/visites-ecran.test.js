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
    for (const p of ['visites', 'visites.html', 'visites.js', 'visites.webmanifest', 'visites-192.png', 'api/visites']) assert.equal((await fetch(`http://localhost:${off.port}/${p}`)).status, 404, p);
  } finally { s.close(); off.close(); }
});
test('page des visites : le nombre monte tout seul', { skip: !chromium && 'Playwright absent', timeout: 50_000 }, async () => {
  const s = await startServer({ base: null, modKey: KEY }), b = await chromium.launch(), bad = [];
  try {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, serviceWorkers: 'block' })).newPage(); p.on('pageerror', e => bad.push(e.message)); await visit(s);
    await p.goto(`http://localhost:${s.port}/visites`); await p.fill('#key', 'mauvaise'); await p.click('#door button'); await p.getByText('Clé refusée.').waitFor(); await p.fill('#key', KEY); await p.click('#door button');
    await p.waitForFunction(() => document.getElementById('today').textContent === '1'); await visit(s); await visit(s); await p.waitForFunction(() => document.getElementById('today').textContent === '3', null, { timeout: 9000 });
    assert.ok(!(await p.evaluate(() => JSON.stringify({ ...localStorage }))).includes(KEY)); if (process.env.CAPTURES) await p.screenshot({ path: process.env.CAPTURES + '/visites.png', fullPage: true });
    await p.reload(); await p.waitForFunction(() => document.getElementById('today').textContent === '3'); assert.equal(await p.locator('#door').isVisible(), false); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const cdp = await p.context().newCDPSession(p), m = await cdp.send('Page.getAppManifest'); assert.deepEqual(m.errors, []); assert.match(m.url, /visites\.webmanifest$/); const w = JSON.parse(m.data); assert.equal(w.id, '/visites'); for (const i of w.icons) assert.equal((await fetch(`http://localhost:${s.port}/${i.src}`)).headers.get('content-type'), 'image/png'); assert.deepEqual((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors.filter(e => e.errorId !== 'in-incognito'), []);
    await p.click('#forget'); assert.ok(await p.locator('#door').isVisible()); assert.equal(await p.evaluate(() => localStorage.getItem('visites')), null); assert.deepEqual(bad, []);
  } finally { await b.close(); s.close(); }
});
