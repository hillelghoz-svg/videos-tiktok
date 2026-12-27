// Le compte sauvegardé, à l'écran : un téléphone, puis un autre.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { startServer } from '../server.js';
test('écran : chaque nom de la page est unique', () => {
  const ids = [...fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8').matchAll(/ id="([^"]+)"/g)].map(m => m[1]); assert.deepEqual(ids.filter((x, i) => ids.indexOf(x) !== i), []);
});
test('écran : sauvegarder, retrouver ailleurs, changer de mot de passe, partir, supprimer', { timeout: 90_000 }, async t => {
  let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { return t.skip('sans navigateur'); }
  const s = await startServer({ base: null }), u = `http://localhost:${s.port}/`, b = await chromium.launch(), faults = [], PASS = 'Virée à 4 !';
  const profile = async p => { await p.waitForSelector('#drive:not([hidden])'); await p.click('[data-tab=menu]'); await p.locator('[data-open=profile]:visible').first().click(); await p.waitForSelector('#profile[open]'); };
  const phone = async () => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); await c.route(x => x.hostname !== 'localhost', r => r.abort()); await c.addInitScript(() => { localStorage.setItem('mainslibres', '0'); localStorage.setItem('accord', '1'); });
    const p = await c.newPage(); p.setDefaultTimeout(12_000); p.on('pageerror', e => faults.push(e.message)); await p.goto(u); await profile(p); return p;
  };
  try {
    const p = await phone(); await p.click('#saveMe'); assert.match(await p.textContent('#accesWarn'), /Note bien ton mot de passe/);
    await p.fill('#accesLogin', 'Ana.06'); await p.fill('#accesPass', 'court'); await p.click('#accesGo'); await p.getByText('8 caractères au moins').waitFor();
    await p.fill('#accesPass', PASS); await p.click('#accesGo'); await p.waitForSelector('#accesDone:not([hidden])'); assert.equal(await p.textContent('#accesWord'), PASS); assert.match(await p.textContent('#accesDone'), /Note bien ton mot de passe/);
    await p.click('#accesOk'); await p.waitForSelector('#kept:not([hidden])'); assert.equal(await p.textContent('#myLogin'), 'ana.06'); assert.equal(await p.isVisible('#saveMe'), false);
    assert.deepEqual(await p.evaluate(x => [document.body.textContent.includes(x), document.getElementById('accesPass').value, Object.values(localStorage).some(v => v.includes(x))], PASS), [false, '', false], 'le mot de passe ne reste pas');
    const code = await p.textContent('#mycode'), q = await phone(); await q.click('#enterMe'); await q.fill('#accesLogin', 'ana.06'); await q.fill('#accesPass', 'pas le bon'); await q.click('#accesGo'); await q.getByText('Identifiant ou mot de passe incorrect.').waitFor();
    await q.fill('#accesPass', PASS); await q.click('#accesGo'); await q.waitForSelector('#acces:not([open])', { state: 'attached' }); assert.equal(await q.textContent('#mycode'), code);
    await q.click('#passMe'); await q.fill('#accesPass', 'Nouveau départ'); await q.click('#accesGo'); await q.waitForSelector('#accesDone:not([hidden])'); await q.click('#accesOk');
    await p.reload(); await profile(p); await p.waitForSelector('#noAccount:not([hidden])'); assert.equal(await p.isVisible('#enterToo'), true); assert.equal(await p.isVisible('#enterMe'), false); // l'autre téléphone est déconnecté
    await q.click('#leaveMe'); await q.click('#leaveMe'); await q.getByText('Ton compte t’attend').waitFor(); assert.equal(await q.evaluate(() => JSON.parse(localStorage.getItem('compte'))), null);
    await p.click('#enterToo'); await p.fill('#accesLogin', 'ana.06'); await p.fill('#accesPass', 'Nouveau départ'); await p.click('#accesGo'); await p.waitForSelector('#kept:not([hidden])'); assert.equal(await p.textContent('#mycode'), code);
    await q.goto(u + 'suppression.html'); await q.fill('#login', 'ana.06'); await q.fill('#pass', 'Nouveau départ'); await q.click('#passForm button'); await q.getByText('Compte trouvé').waitFor(); await q.click('#go'); await q.click('#go'); await q.getByText('Ton compte est supprimé.').waitFor();
    assert.deepEqual(faults, []);
  } finally { await b.close(); s.close(); }
});
