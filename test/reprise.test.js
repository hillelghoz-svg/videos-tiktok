// Fermer l'application en route puis la rouvrir, et rouler en trajet libre (Playwright). Absent de la machine : test sauté.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
import { watch } from '../public/logic.js';
let chromium; for (const at of [import.meta.url, () => execFileSync('npm', ['root', '-g']).toString().trim() + '/x']) try { chromium ??= createRequire(typeof at === 'string' ? at : at())('playwright').chromium; } catch {}

test('trajet libre : personne ne « décroche », un GPS muet se voit toujours', () => {
  const p = (id, lat, age = 0) => ({ id, name: id, lat, lon: 7, age, online: true }), s = (libre, b) => ({ lead: 'a', limit: 1000, dest: { lat: 44, lon: 7, name: 'Plage', ...(libre && { libre }) }, members: [p('a', 43), b] }), st = new Map();
  assert.deepEqual(watch(st, s(false, p('b', 43.5))).map(x => x.type), ['far']);
  assert.deepEqual(watch(st, s(true, p('b', 43.5))), [], 'ni « a décroché », ni « est de retour »'); assert.equal(st.get('b'), 'ok');
  assert.deepEqual(watch(st, s(true, p('b', 43.5, 90_000))).map(x => x.type), ['lost']);
});

test('reprendre le trajet à la réouverture, puis trajet libre', { skip: !chromium && 'Playwright absent', timeout: 90_000 }, async () => {
  const geo = { search: async () => [], route: async (a, b) => ({ line: [[a.lon, a.lat], [b.lon, b.lat]], metres: 5000, seconds: 600, steps: [['d', 2000, 'Rue A'], ['fin', 5000, '']] }) };
  const s = await startServer({ base: null, tickMs: 100, geo }), b = await chromium.launch(), errors = [];
  try {
    const c = await b.newContext({ viewport: { width: 360, height: 680 }, geolocation: { latitude: 48.85, longitude: 2.35 }, permissions: ['geolocation'], serviceWorkers: 'block' }); await c.route(u => u.hostname !== 'localhost' || u.pathname.includes('/voix/'), r => r.abort());
    await c.addInitScript(() => { localStorage.accord = '1'; localStorage.lieux ??= JSON.stringify({ stars: [{ name: 'Norauto', where: 'Neuilly', lat: 48.88, lon: 2.4 }], recent: [] }); });
    const open = async () => { const p = await c.newPage(); p.setDefaultTimeout(12_000); p.on('pageerror', e => errors.push(e.message)); await p.goto(`http://localhost:${s.port}/`); await p.waitForSelector('#drive', { state: 'visible' }); await p.waitForFunction(() => document.getElementById('codeTop').textContent.length > 3); return p; };
    const see = (p, i) => p.waitForSelector(i, { state: 'visible' }), close = async p => { await p.evaluate(() => { localStorage.removeItem('seul'); sessionStorage.clear(); }); await p.close(); };
    let p = await open(); assert.equal(await p.isHidden('#retake'), true, 'premier lancement : rien à reprendre');
    await p.click('[data-tab=lieux]'); await p.click('#stars .place-go'); await see(p, '#eta'); await p.waitForFunction(() => localStorage.encours); await close(p);
    p = await open(); await see(p, '#retake'); assert.match(await p.textContent('#retakeT'), /toujours à Norauto/); await p.click('#retakeYes'); await see(p, '#eta'); assert.equal(await p.isHidden('#retake'), true);

    await p.click('#stop'); await p.click('#stopRoute'); await p.waitForFunction(() => /vol d/.test(document.getElementById('turnName').textContent)); assert.equal(await p.isHidden('#eta'), true, 'pas d’heure inventée');
    await p.click('#turn'); assert.equal(await p.evaluate(() => document.getElementById('etapes').open), false, 'pas d’étapes à montrer');
    await p.reload(); await p.waitForFunction(() => /vol d/.test(document.getElementById('turnName').textContent)); // gardé après un rechargement
    await p.click('#goto'); await see(p, '#eta');
    await close(p); p = await open(); await see(p, '#retake'); await p.click('#retakeNo'); await p.waitForSelector('#retake', { state: 'hidden' }); await close(p);
    p = await open(); await p.waitForTimeout(800); assert.equal(await p.isHidden('#retake'), true, '« Non » se retient'); assert.deepEqual(errors, []);
  } finally { await b.close(); await s.close?.(); s.server?.close?.(); }
});
