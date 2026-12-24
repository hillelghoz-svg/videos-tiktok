// Les trajets de tous les jours sur le vrai écran. Sans Playwright sur la machine, cet essai est sauté.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
let chromium; try { chromium = createRequire(import.meta.url)(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/playwright').chromium; } catch {}
const SHOTS = process.env.CAPTURES, HOME = { name: '12 rue des Lilas', where: 'Nice', lat: 43.7, lon: 7.26 }, WORK = { name: 'Port de Nice', where: 'Nice', lat: 43.706, lon: 7.26 };
test('seul : Maison et Travail, trajet rangé à l’arrivée, habitude, raccourcis, rien de perdu', { skip: !chromium && 'Playwright absent', timeout: 200_000 }, async () => {
  const s = await startServer({ base: null }), url = `http://localhost:${s.port}/`, b = await chromium.launch(), bad = [];
  const phone = async (w, h, saved = {}) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, geolocation: { latitude: 43.7, longitude: 7.26 }, permissions: ['geolocation', 'clipboard-read', 'clipboard-write'], locale: 'fr-FR', serviceWorkers: 'block' });
    await c.route(u => u.hostname !== 'localhost', r => r.abort());
    await c.addInitScript(l => { const now = Date.now; let off = 0; Date.now = () => now() + off; window.later = ms => { off += ms; }; if (!localStorage.getItem('accord')) for (const [k, v] of Object.entries({ mainslibres: '0', accord: '1', ...l })) localStorage.setItem(k, v); window.sent = []; Navigator.prototype.share = async m => { window.sent.push(m.text); }; }, saved);
    const p = await c.newPage(); p.setDefaultTimeout(15_000); p.on('pageerror', e => bad.push(e.message)); return { c, p };
  };
  const shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(500); await p.screenshot({ path: `${SHOTS}/${n}.png` }); } };
  const list = p => p.evaluate(() => JSON.parse(localStorage.getItem('trajets') ?? '[]').map(t => ({ m: Math.round(t.m), dest: t.dest, code: t.code }))), dest = () => [...s.groups.values()].map(g => g.dest?.name).filter(Boolean);
  const wait = async f => { for (let i = 0; i < 150 && !await f(); i++) await new Promise(r => setTimeout(r, 100)); assert.ok(await f(), String(f)); };
  const old = [31, 33, 36, 38, 39].map((m, i) => { const t = new Date(); t.setDate(t.getDate() - 7 * (i + 1)); return { start: t.getTime(), id: t.getTime(), ms: m * 60_000, m: 9000, stops: 0, stopped: 0, pts: [[7.26, 43.7], [7.27, 43.703], [7.26, 43.706]], friends: [], far: {}, dest: 'Port de Nice' }; });
  const lieux = JSON.stringify({ stars: [], recent: [], maison: HOME, travail: WORK });
  try {
    const { c, p } = await phone(390, 844, { lieux, trajets: JSON.stringify(old) }); await p.goto(url);
    // Garé à la maison : seulement Travail. Dans Lieux, l'habitude.
    await p.locator('#go-travail').waitFor(); assert.equal(await p.locator('#go-maison').isVisible(), false); await shot(p, '390-arret');
    await p.locator('[data-tab=lieux]').click(); assert.match(await p.textContent('#slots'), /D’habitude 30 à 40 min/); await shot(p, '390-lieux'); await p.locator('[data-tab=carte]').click();
    await p.locator('#go-travail').click(); await wait(() => dest()[0] === 'Port de Nice'); await p.locator('#daily').waitFor({ state: 'hidden' });
    for (let i = 1; i <= 7; i++) { await c.setGeolocation({ latitude: 43.7 + i * .0008571, longitude: 7.26 }); await p.waitForTimeout(700); }
    await p.getByText('Tu es arrivé').first().waitFor(); assert.equal((await list(p)).length, 5, 'pas tout de suite : on a pu passer à côté'); await shot(p, '390-arrive');
    await p.evaluate(() => later(200_000)); await c.setGeolocation({ latitude: 43.70601, longitude: 7.26 }); await wait(async () => (await list(p)).length === 6); await wait(() => !dest().length);
    const [t] = await list(p); assert.ok(t.m > 500 && t.m < 720, t.m); assert.equal(t.dest, 'Port de Nice'); assert.equal(t.code, undefined);
    await p.locator('#go-maison').waitFor(); assert.equal(await p.locator('#go-travail').isVisible(), false); assert.match(await p.textContent('#goto'), /Où va-t-on/);
    // Le groupe solo est refusé au retour : le trajet entamé rejoint quand même l'historique
    await p.goto(url + 'api/health'); await p.evaluate(() => { const t = JSON.parse(localStorage.getItem('trajet')); delete t.wait; t.m = 12_000; t.ms = 900_000; localStorage.setItem('trajet', JSON.stringify(t)); }); const code = await p.evaluate(() => JSON.parse(localStorage.getItem('trajet')).code); s.groups.delete(code);
    await p.goto(url); await p.waitForSelector('#drive:not([hidden])'); await wait(async () => (await list(p))[0].m === 12_000); assert.equal((await list(p)).length, 7);
    // Petit écran, les deux pastilles ; raccourci de l'icône ; dire quand j'arrive
    const { c: c2, p: q } = await phone(360, 640, { lieux }); await c2.setGeolocation({ latitude: 43.73, longitude: 7.3 }); await q.goto(url); await q.locator('#go-travail').waitFor(); await q.locator('#go-maison').waitFor(); await shot(q, '360-arret');
    assert.ok(await q.evaluate(() => [...document.querySelectorAll('#daily button')].every(b => b.offsetHeight >= 44 && b.scrollWidth <= b.clientWidth)));
    await q.goto(url + '?va=maison'); await wait(() => dest().includes('12 rue des Lilas')); assert.equal(new URL(q.url()).search, '');
    const g = [...s.groups.values()].find(g => g.dest); g.route = { line: [[7.3, 43.73], [7.28, 43.715], [7.26, 43.7]], km: 5, min: 9, steps: [], metres: 5000, seconds: 540 }; g.dirty = true;
    await q.goto(url + '?va=groupe'); await q.waitForFunction(() => !document.querySelector('#p-convoi').hidden); await q.locator('#tellEta').click(); assert.match(await q.waitForFunction(() => window.sent[0]).then(h => h.jsonValue()), /^J’arrive vers \d\d h \d[05]\. Envoyé avec rallypote\.com$/); await shot(q, '360-groupe');
    const { p: n } = await phone(360, 640); await n.goto(url + '?va=travail'); await n.waitForFunction(() => !document.querySelector('#p-lieux').hidden && /Travail/.test(document.querySelector('#findNote').textContent)); await shot(n, '360-ajouter');
    await n.route('**/api/me', async r => { const x = await r.fetch(), j = await x.json(); if (j.me) j.me.rides = 7; await r.fulfill({ response: x, json: j }); }); await n.evaluate(async () => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); (await import('./social.js')).openProfile(); }); await n.waitForTimeout(500); await n.locator('#profile .x').click(); await n.reload(); await n.waitForSelector('#drive:not([hidden])'); await n.evaluate(async () => (await import('./social.js')).openProfile()); await n.getByText('7 virées ensemble').waitFor(); await shot(n, '360-profil');
    assert.deepEqual(bad, []);
  } finally { await b.close(); s.close(); }
});
