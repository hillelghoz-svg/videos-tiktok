// Le vrai écran, dans un vrai navigateur. Sans Playwright sur la machine, ces essais sont sautés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
let chromium; try { chromium = createRequire(import.meta.url)(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/playwright').chromium; } catch {}
const SHOTS = process.env.CAPTURES, CLE = 'une-cle-de-moderation';
test('respect à l’écran : signaler, bloquer, couper un micro, fermer, supprimer', { skip: !chromium && 'Playwright absent', timeout: 110_000 }, async () => {
  const s = await startServer({ base: null, modKey: CLE }), url = `http://localhost:${s.port}/`, b = await chromium.launch(), bad = [];
  const phone = async (name, width = 390) => {
    const c = await b.newContext({ viewport: { width, height: width === 360 ? 640 : 844 }, geolocation: { latitude: 43.7, longitude: 7.26 }, permissions: ['geolocation'], locale: 'fr-FR', serviceWorkers: 'block' });
    await c.route(u => u.hostname !== 'localhost', r => r.abort()); await c.addInitScript(n => { localStorage.getItem('prenom') ?? localStorage.setItem('prenom', n); localStorage.setItem('mainslibres', '0'); localStorage.setItem('accord', '1'); }, name);
    const p = await c.newPage(); p.setDefaultTimeout(15_000); p.on('pageerror', e => bad.push(`${name} : ${e.message}`)); return p;
  };
  const shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(450); await p.screenshot({ path: `${SHOTS}/${n}.png` }); } };
  const tap = (p, q) => p.locator(q).evaluate(e => e.click()), tab = (p, k) => tap(p, `[data-tab=${k}]`);
  try {
    const a = await phone('Ana'), z = await phone('Bob', 360); await a.goto(url);
    const open = async p => { await p.waitForSelector('#drive:not([hidden])'); await p.waitForFunction(() => document.querySelector('#clock').textContent); };
    await open(a); await tab(a, 'convoi'); await tap(a, '#create'); await a.waitForFunction(() => location.hash.length === 9); const code = new URL(a.url()).hash;
    await z.goto(url + code); await z.locator('#join').click(); await open(z); await z.waitForFunction(() => document.querySelectorAll('#strip li').length === 1); await a.waitForFunction(() => localStorage.getItem('compte')); await z.waitForFunction(() => localStorage.getItem('compte'));
    const g = [...s.groups.values()].find(g => '#' + g.code === code); for (const end = Date.now() + 8000; Date.now() < end && [...g.members.values()].some(p => !p.account);) await a.waitForTimeout(50);
    // Fermer le groupe
    await a.locator('#lock button').scrollIntoViewIfNeeded(); await a.locator('#lock button').click(); await z.waitForSelector('#lock:not([hidden])', { state: 'attached' }); assert.equal(await z.locator('#lock button').isHidden(), true); await shot(a, '390-ferme');
    const m = await phone('Max'); await m.goto(url + code); await m.waitForFunction(() => /L’entrée du groupe est fermée/.test(document.body.textContent)); await m.context().close();
    // Bob écrit, Ana signale ce message précis
    await z.evaluate(() => document.querySelector('[data-open=group]').click()); await z.fill('#text', 'Un message insultant'); await z.locator('#write button').click();
    await a.evaluate(() => document.querySelector('[data-open=group]').click()); await a.waitForSelector('#lines .flag'); await shot(a, '390-discussion'); await a.locator('#lines .flag').click(); await a.locator('#flagGo').click(); assert.match(await a.textContent('#flagNote'), /motif/); await a.getByRole('radio', { name: 'Insultes ou haine' }).click(); await shot(a, '390-signaler');
    assert.equal(await z.locator('#flag').isVisible(), false); await a.locator('#flagGo').click(); await a.getByText('Signalement enregistré').waitFor(); await shot(a, '390-signale'); await a.getByRole('button', { name: 'Terminé' }).click(); await a.locator('#chatbox .x').click();
    // Fiche de Bob : micro coupé, puis bloqué
    const person = async () => { await tab(a, 'convoi'); await a.locator('#list li:not(.me) .who').click(); await a.waitForSelector('#person[open]'); };
    await person(); await a.locator('#personMute').click(); await a.waitForFunction(() => /Rendre/.test(document.querySelector('#personMute').textContent)); await shot(a, '390-fiche'); assert.match(await a.textContent('#personNote'), /Micro coupé/);
    await z.locator('#chatbox .x').click(); await z.waitForFunction(() => /coupé ton micro/.test(document.querySelector('#alert').textContent)); await shot(z, '360-micro');
    await a.locator('#personMute').click(); await a.waitForFunction(() => /Couper/.test(document.querySelector('#personMute').textContent));
    await a.locator('#personBlock').click(); assert.equal(await a.textContent('#personBlock'), 'Appuie encore'); await a.locator('#personBlock').click(); await a.waitForFunction(() => document.querySelector('#personBlock').textContent === 'Débloquer'); assert.match(await a.textContent('#personNote'), /reste/); await shot(a, '390-bloque'); await a.locator('#person .x').click();
    await a.evaluate(() => document.querySelector('[data-open=group]').click()); assert.equal(await a.locator('#lines li').count(), 0, 'ses messages ont disparu'); await a.locator('#chatbox .x').click();
    // Menu, liste des personnes bloquées
    await tab(a, 'menu'); await a.locator('#respectMenu summary').click(); await a.locator('#respectMenu').scrollIntoViewIfNeeded(); await shot(a, '390-menu'); assert.equal(await a.locator('#respectMenu a.row').count(), 3); assert.match(await a.textContent('#respectMenu'), /OpenStreetMap.*voix de synthèse/s, 'les mentions sont rangées là');
    await a.locator('#blocksOpen').click(); await a.locator('#blockList li').waitFor(); await shot(a, '390-liste'); await a.getByRole('button', { name: 'Débloquer' }).last().click(); await a.getByText('Tu n’as bloqué personne.').waitFor(); await a.locator('#blocks .x').click();
    // Bob, en 360 : même fiche sans les droits du chef
    await tab(z, 'convoi'); await z.locator('#list li:not(.me) .who').click(); assert.equal(await z.locator('#personMute').isHidden(), true); await z.locator('#personFlag').click(); await shot(z, '360-signaler'); const wide = await z.evaluate(() => document.querySelector('#flag').scrollWidth <= document.querySelector('#flag').clientWidth); assert.ok(wide); await z.locator('#flag .x').click();
    // Une sortie se signale aussi
    const o = await a.evaluate(async () => (await fetch('api/outings', { method: 'POST', headers: { authorization: 'Bearer ' + JSON.parse(localStorage.getItem('compte')) }, body: JSON.stringify({ what: 'plan', title: 'Balade', at: Date.now() + 9e7, place: 'Nice' }) })).json());
    await z.evaluate(id => import('./outing.js').then(m => m.openOuting(id)), o.id); await z.getByRole('button', { name: 'Signaler cette sortie' }).scrollIntoViewIfNeeded(); await shot(z, '360-sortie'); await z.getByRole('button', { name: 'Signaler cette sortie' }).click(); await z.getByRole('radio', { name: 'Autre chose' }).click(); await z.locator('#flagGo').click(); await z.getByText('Signalement enregistré').waitFor(); await z.getByRole('button', { name: 'Terminé' }).click();
    // Supprimer son compte sur la page web, application encore ouverte : elle n'en recrée pas un
    const w = await z.context().newPage(); await w.goto(url + 'suppression'); await w.locator('#go').waitFor(); assert.match(await w.textContent('#state'), /Bob/); await shot(w, '360-suppression'); await w.locator('#go').click(); await w.locator('#go').click(); await w.getByText('Ton compte est supprimé.').waitFor(); await z.waitForFunction(() => localStorage.getItem('compte') === null); // un autre onglet le voit un instant plus tard
    await w.reload(); await w.locator('#keyForm').waitFor();
    for (const n of ['confidentialite', 'regles']) { await w.goto(url + n + '.html'); assert.ok(await w.evaluate(() => document.documentElement.scrollWidth <= innerWidth), n); assert.equal(await w.locator('[data-contact]').isVisible(), false); assert.match(await w.textContent('main'), /pas encore en place/); if (SHOTS) await w.screenshot({ path: `${SHOTS}/360-${n}.png`, fullPage: true }); }
    // Page de traitement
    const d = await phone('Modération'); await d.goto(url + 'moderation'); await d.fill('#key', 'mauvaise-cle-de-moderation'); await d.locator('#door button').click(); await d.getByText('Clé refusée.').waitFor(); await d.fill('#key', CLE); await d.locator('#door button').click(); await d.getByText('Un message insultant').waitFor(); await shot(d, '390-moderation'); await d.getByRole('button', { name: 'Classer' }).first().click(); await d.getByText('1 à lire.').waitFor(); await d.getByRole('button', { name: 'Classer' }).first().click(); await d.getByText('Tout est classé.').waitFor();
    assert.deepEqual(bad, []);
  } finally { await b.close(); s.close(); }
});
