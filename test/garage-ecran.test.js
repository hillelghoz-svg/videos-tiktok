// Le garage sur le vrai écran : choisir, repeindre, retrouver sa voiture, la voir chez l'autre, gagner par vidéo. Sans Playwright sur la machine, cet essai est sauté.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
import { DatabaseSync } from 'node:sqlite';
import { createSign, generateKeyPairSync } from 'node:crypto';
let chromium; try { chromium = createRequire(import.meta.url)(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/playwright').chromium; } catch {}
test('garage : choix gardé, vu par le groupe, voitures à gagner, vidéo dans l’application', { skip: !chromium && 'Playwright absent', timeout: 100_000 }, async () => {
  const k = generateKeyPairSync('ec', { namedCurve: 'P-256' }), d = new DatabaseSync(':memory:'); d.exec('PRAGMA foreign_keys = ON'); const db = { all: async (q, v = []) => d.prepare(q.replace(/\$(\d+)/g, '?$1')).all(...v), close: () => d.close() };
  const s = await startServer({ base: null, db, ads: { block: '123456', load: async () => ({ keys: [{ keyId: 7, pem: k.publicKey.export({ type: 'spki', format: 'pem' }) }] }) } }), url = `http://localhost:${s.port}/`, b = await chromium.launch(), bad = [];
  const api = async (p, key, body) => (await fetch(url + 'api/' + p, { method: body ? 'POST' : 'GET', headers: key ? { authorization: 'Bearer ' + key } : {}, body: body && JSON.stringify(body) })).json();
  const phone = async (key, natif, hash = '') => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, geolocation: { latitude: 43.7, longitude: 7.26 }, permissions: ['geolocation'], locale: 'fr-FR', serviceWorkers: 'block', reducedMotion: 'reduce' });
    await c.route(u => u.hostname !== 'localhost', r => r.abort()); await c.addInitScript(([k, n]) => { localStorage.setItem('mainslibres', '0'); localStorage.setItem('accord', '1'); localStorage.setItem('accordpos', '1'); if (k) { localStorage.setItem('compte', JSON.stringify(k)); localStorage.setItem('profil', '{"name":"Ana","skin":2}'); } else localStorage.setItem('profil', '{"name":"Bob","skin":4}'); if (n) { window.dit = []; window.RallypoteNatif = { dire: m => window.dit.push(JSON.parse(m)) }; } }, [key, natif]);
    const p = await c.newPage(); p.setDefaultTimeout(12_000); p.on('pageerror', e => bad.push(e.message)); await p.goto(url + hash); await p.waitForSelector(hash ? '#join' : '#drive:not([hidden])'); return p;
  };
  const enter = async p => { await p.click('#tabs [data-tab=menu]'); await p.click('#carMenu'); await p.waitForSelector('#garage[open]'); }, text = (p, id, r) => p.waitForFunction(([i, r]) => new RegExp(r).test(document.getElementById(i).textContent), [id, r]);
  // Couleur moyenne de la carrosserie dessinée : la peinture choisie se voit vraiment.
  const hue = (p, sel) => p.evaluate(q => { const c = document.querySelector(q), a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, t = [0, 0, 0]; for (let i = 0; i < a.length; i += 4) if (a[i + 3] > 200) for (const j of [0, 1, 2]) t[j] += a[i + j]; return t; }, sel);
  try {
    const a = await api('account', null, { name: 'Ana', skin: 2 }), p = await phone(a.key, true); await enter(p);
    assert.equal(await p.locator('#garageCars button').count(), 34); assert.equal(await p.locator('#garageCars .shut').count(), 27); assert.equal(await p.locator('#garageOk').isDisabled(), true);
    await p.click('#garageCars [data-id=ricochet]'); await p.click('#paints [aria-label=Rouge]'); await p.waitForFunction(() => !document.querySelector('#turner.soon')); const red = await hue(p, '#turner'); assert.ok(red[0] > red[2] * 1.5, 'rouge ' + red);
    await p.click('#paints [aria-label=Bleu]'); const blue = await hue(p, '#turner'); assert.ok(blue[2] > blue[0] * 1.5, 'bleu ' + blue);
    await p.click('#garageOk'); await text(p, 'garageNote', 'noté'); assert.equal(await p.locator('#garageOk').isDisabled(), true);
    await p.click('#garageCars [data-id=colosse]'); await text(p, 'garageLeft', 'Encore une virée'); assert.equal(await p.locator('#garageOk').isDisabled(), true); assert.equal(await p.locator('#garageAd').isVisible(), false, 'l’application n’a pas dit savoir montrer une vidéo');
    // Application Android qui sait montrer une vidéo
    assert.ok(await p.evaluate(() => window.dit.some(m => m.t === 'pub' && m.quoi === 'pret'))); await p.evaluate(() => natifRecoit({ e: 'pub', pret: true })); await p.click('#garageAd'); const ask = await (await p.waitForFunction(() => window.dit.find(m => m.quoi === 'voir'))).jsonValue();
    await p.evaluate(() => natifRecoit({ e: 'pub', vue: false })); await text(p, 'garageNote', 'arrêtée'); assert.equal(await p.locator('#garageCars [data-id=colosse].shut').count(), 1);
    await p.evaluate(() => { window.dit.length = 0; }); await p.click('#garageAd'); const { billet } = await (await p.waitForFunction(() => window.dit.find(m => m.quoi === 'voir'))).jsonValue(); assert.notEqual(billet, ask.billet);
    const q = `ad_unit=123456&custom_data=${billet}&timestamp=${Date.now()}&transaction_id=abcdef1`; await fetch(`${url}api/pub/ssv?${q}&signature=${createSign('sha256').update(q).sign(k.privateKey, 'base64url')}&key_id=7`); await p.evaluate(() => natifRecoit({ e: 'pub', vue: true }));
    await text(p, 'garageNote', 'Colosse est à toi'); await p.waitForFunction(() => !document.getElementById('garageOk').disabled); await p.click('#garageOk'); await text(p, 'garageNote', 'noté'); await p.click('#garage .x'); await text(p, 'carName', 'Colosse');
    await p.reload(); await p.waitForSelector('#drive:not([hidden])'); await text(p, 'carName', 'Colosse');
    // En groupe : l'autre voit la voiture
    const pic = async (page, sel, w) => { await page.waitForFunction(([q, w]) => document.querySelector(q)?.dataset.k?.startsWith(w), [sel, w]); };
    await p.click('#tabs [data-tab=convoi]'); await p.click('#create'); await p.waitForFunction(() => /^#[A-Z0-9]{8}$/.test(location.hash)); const code = await p.evaluate(() => location.hash);
    for (const x of await p.locator('dialog[open] .x').all()) await x.click();
    const o = await phone(null, false, code); await o.click('#join'); await o.locator('#drive:not([hidden])').waitFor(); await o.click('#tabs [data-tab=convoi]'); await o.waitForFunction(() => document.querySelectorAll('#list li').length === 2); await pic(o, '#list li:not(.me) .ride', 'colosse,');
    // … et sur sa carte, sous la photo ; de loin, la photo seule
    await p.evaluate(() => natifRecoit({ e: 'fix', lat: 43.7004, lon: 7.2604, acc: 5, v: 0, cap: 90, at: Date.now() })); await o.click('#tabs [data-tab=carte]'); const car = '.car.near:not(.me) canvas.veh'; await o.locator(car).waitFor();
    const full = async () => { const t = await hue(o, car); return t[0] + t[1] + t[2] > 0; }; for (let i = 0; i < 40 && !await full(); i++) await o.waitForTimeout(100); assert.ok(await full(), 'voiture dessinée');
    await o.mouse.move(195, 350); for (let i = 0; i < 12 && await o.locator(car).count(); i++) { await o.mouse.wheel(0, 500); await o.waitForTimeout(200); } assert.equal(await o.locator('.car:not(.me) .dot').isVisible() && await o.locator(car).count(), 0); await o.click('#tabs [data-tab=convoi]');
    // Compte supprimé : la voiture gagnée s'en va
    await api('me', a.key); await fetch(url + 'api/me', { method: 'DELETE', headers: { authorization: 'Bearer ' + a.key } }); await pic(o, '#list li:not(.me) .ride', 'quartier,');
    assert.deepEqual(bad, []);
  } finally { await b.close(); s.close(); }
});
