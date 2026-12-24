// Fiche d'un ami : rôles et « dans sa voiture », dans un vrai navigateur. Sans Playwright, sauté.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
let chromium; try { chromium = createRequire(import.meta.url)(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/playwright').chromium; } catch {}
const SHOTS = process.env.CAPTURES;
test('passager à l’écran : bras droit, voiture commune, tête confiée', { skip: !chromium && 'Playwright absent', timeout: 110_000 }, async () => {
  const s = await startServer({ base: null, geo: { search: async () => [], route: async () => { throw new Error('coupé'); } } }), url = `http://localhost:${s.port}/`, b = await chromium.launch(), bad = [];
  const phone = async (name, width) => {
    const c = await b.newContext({ viewport: { width, height: width === 360 ? 640 : 844 }, geolocation: { latitude: 43.7, longitude: 7.26 }, permissions: ['geolocation'], locale: 'fr-FR', serviceWorkers: 'block' });
    await c.route(u => u.hostname !== 'localhost', r => r.abort()); await c.addInitScript(n => { localStorage.getItem('prenom') ?? localStorage.setItem('prenom', n); localStorage.setItem('mainslibres', '0'); localStorage.setItem('accord', '1'); }, name);
    const p = await c.newPage(); p.setDefaultTimeout(15_000); p.on('pageerror', e => bad.push(`${name} : ${e.message}`)); return p;
  };
  const shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(450); await p.screenshot({ path: `${SHOTS}/${n}.png` }); } };
  const tap = (p, q) => p.locator(q).evaluate(e => e.click()), tab = (p, k) => tap(p, `[data-tab=${k}]`), open = async p => { await p.waitForSelector('#drive:not([hidden])'); await p.waitForFunction(() => document.querySelector('#clock').textContent); };
  const card = async (p, name) => { await tab(p, 'convoi'); await p.locator('#list li:not(.me) .who', { hasText: name }).click(); await p.waitForSelector('#person[open]'); };
  try {
    const a = await phone('Ana', 390), l = await phone('Léa', 360), m = await phone('Max', 390); await a.goto(url); await open(a); await tab(a, 'convoi'); await tap(a, '#create'); await a.waitForFunction(() => location.hash.length === 9);
    for (const p of [l, m]) { await p.goto(url + new URL(a.url()).hash); await p.locator('#join').click(); await open(p); }
    await a.waitForFunction(() => document.querySelectorAll('#strip li').length === 2); assert.equal(await l.locator('#onMap').isHidden(), true);
    await card(a, 'Léa'); await shot(a, '390-fiche'); await a.locator('#roleHelper').click(); await a.waitForSelector('#roleHelper[aria-pressed=true]'); await shot(a, '390-bras-droit');
    await a.locator('#person .x').click(); await a.locator('#list small:not([hidden])', { hasText: 'bras droit' }).waitFor();
    await l.waitForFunction(() => /bras droit/.test(document.querySelector('#alert').textContent)); await tab(l, 'carte'); await shot(l, '360-bras-droit');
    await tab(l, 'lieux'); assert.equal(await l.locator('#led').isHidden(), true); assert.equal(await l.locator('#onMap').isVisible(), true); await shot(l, '360-lieux');
    await card(l, 'Ana'); assert.equal(await l.locator('#roles').isHidden(), true); await shot(l, '360-fiche'); await l.locator('#personRide').click();
    await a.waitForFunction(() => /Léa est dans ta voiture/.test(document.querySelector('#alert').textContent)); await tab(a, 'carte'); await shot(a, '390-voiture');
    await m.waitForFunction(() => { const t = [...document.querySelectorAll('#strip li')].map(x => x.textContent); return t.length === 1 && /Ana \+1/.test(t[0]); }); assert.match(await m.textContent('#online'), /3\/3 en ligne, 2 voitures/); await tab(m, 'carte'); await shot(m, '390-ami');
    await tab(m, 'convoi'); await m.locator('#list em', { hasText: 'avec Ana' }).waitFor(); await shot(m, '390-liste');
    await card(m, 'Léa'); assert.equal(await m.locator('#personRide').isHidden(), true); await card(l, 'Ana'); assert.match(await l.textContent('#personRide'), /plus avec Ana/); await l.locator('#personRide').click();
    await m.waitForFunction(() => document.querySelectorAll('#strip li').length === 2);
    await card(a, 'Léa'); await a.locator('#roleLead').click(); assert.equal(await a.textContent('#roleLead'), 'Appuie encore'); await a.locator('#roleLead').click();
    await l.waitForFunction(() => /chef de file/.test(document.querySelector('#alert').textContent)); await card(l, 'Ana'); await l.waitForSelector('#roles:not([hidden])'); await shot(l, '360-chef'); assert.ok(await l.evaluate(() => { const d = document.querySelector('#person'); return d.scrollWidth <= d.clientWidth; }));
    assert.deepEqual(bad, []);
  } finally { await b.close(); s.close(); }
});
