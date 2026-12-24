// Les sorties prévues sur le vrai écran. Sans Playwright sur la machine, cet essai est sauté.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
let chromium; try { chromium = createRequire(import.meta.url)(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/playwright').chromium; } catch {}
const SHOTS = process.env.CAPTURES;
test('sorties à l’écran : prénom, changement, jour même, départ sans l’organisateur, créneaux', { skip: !chromium && 'Playwright absent', timeout: 200_000 }, async () => {
  const s = await startServer({ base: null }), url = `http://localhost:${s.port}/`, b = await chromium.launch(), bad = [];
  const phone = async (who, width = 390) => {
    const c = await b.newContext({ viewport: { width, height: width === 360 ? 640 : 844 }, geolocation: { latitude: 43.7, longitude: 7.26 }, permissions: ['geolocation'], locale: 'fr-FR', serviceWorkers: 'block' });
    await c.route(u => u.hostname !== 'localhost', r => r.abort()); await c.addInitScript(() => { localStorage.setItem('mainslibres', '0'); localStorage.setItem('accord', '1'); delete Navigator.prototype.share; });
    const p = await c.newPage(); p.setDefaultTimeout(12_000); p.on('pageerror', e => bad.push(`${who} : ${e.message}`)); return p;
  };
  const shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(450); await p.screenshot({ path: `${SHOTS}/${n}.png` }); } };
  const press = (p, name) => p.locator('#outBody').getByRole('button', { name }).click(), read = (p, id) => p.evaluate(id => import('./outing.js').then(m => m.openOuting(id)), id);
  const at = ms => { const d = new Date(Date.now() + ms); return new Date(d - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };
  const api = (p, body) => p.evaluate(async body => (await fetch('api/outings', { method: 'POST', headers: { authorization: 'Bearer ' + JSON.parse(localStorage.getItem('compte')) }, body: JSON.stringify(body) })).json(), body);
  const road = p => p.waitForFunction(() => !document.querySelector('#drive').hidden && location.hash.length === 9);
  try {
    // Ana prévoit : son prénom est demandé, et la suite est d'inviter
    const a = await phone('Ana'), z = await phone('Bob', 360); await a.goto(url); await a.waitForSelector('#drive:not([hidden])'); await a.evaluate(() => document.querySelector('#outingsBox').showModal()); await shot(a, '390-liste');
    await a.locator('#outingsBox [data-plan]').click(); await a.fill('#pWhat', 'Balade'); await a.fill('#pWhere', 'Ni'); await a.fill('#pWhen', at(12 * 60_000)); await a.locator('#planGo').click(); assert.match(await a.textContent('#planNote'), /prénom/); await shot(a, '390-prevoir');
    await a.fill('#pName', 'Ana'); await a.locator('#planGo').click(); await a.getByText('Il reste à inviter tes amis').waitFor(); await shot(a, '390-enregistree');
    const [o] = await a.evaluate(async () => (await fetch('api/outings', { headers: { authorization: 'Bearer ' + JSON.parse(localStorage.getItem('compte')) } })).json()); assert.equal(o.host, 'Ana');
    // Bob répond, puis le lieu change
    await z.goto(`${url}#s=${o.id}`); await press(z, 'Je viens'); assert.match(await z.textContent('#outNote'), /prénom/); await z.fill('#outName', 'Bob'); await press(z, 'Je viens'); await z.waitForSelector('#outBody .comers'); await shot(z, '360-vient');
    await api(a, { ...o, what: 'plan', place: 'Monaco', lat: 43.73, lon: 7.42 }); await read(z, o.id); await z.getByText('La sortie a changé. Tu viens toujours ?').waitFor(); await shot(z, '360-change'); await press(z, 'Je viens');
    // Le jour même
    await press(z, '10 min de retard'); await z.locator('#outBody .say').getByText('Bob : 10 min de retard').waitFor(); await press(z, 'J’y suis'); await z.getByText('1 sur place').waitFor(); await z.getByText('Je pars').scrollIntoViewIfNeeded(); await shot(z, '360-jour'); assert.ok(await z.evaluate(() => document.querySelector('#outing').scrollWidth <= document.querySelector('#outing').clientWidth));
    await read(a, o.id); await a.getByText('1 sur place').waitFor(); await shot(a, '390-jour'); await a.locator('#outing .x').click();
    // Bob ouvre le groupe en deux appuis ; Ana le rejoint, et Bob ne peut pas l'exclure
    await api(a, { ...o, what: 'plan', place: 'Monaco', lat: 43.73, lon: 7.42 });
    await read(z, o.id); assert.equal(await z.getByRole('button', { name: 'Ouvrir le groupe' }).count(), 1); await press(z, 'Ouvrir le groupe'); assert.equal(await z.locator('#outing').isVisible(), true); await z.getByText(/Appuie encore/).scrollIntoViewIfNeeded(); await shot(z, '360-ouvrir'); await press(z, /Appuie encore/); await road(z);
    const code = new URL(z.url()).hash.slice(1); for (let i = 0; i < 100 && s.groups.get(code)?.outing !== o.id; i++) await z.waitForTimeout(50); assert.equal(s.groups.get(code).outing, o.id);
    await read(a, o.id); await press(a, 'Rejoindre le groupe'); await road(a); assert.equal(new URL(a.url()).hash.slice(1), code);
    await z.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); await z.evaluate(() => document.querySelector('[data-tab=convoi]').click()); await z.waitForFunction(() => [...document.querySelectorAll('#list .me .who span')].some(e => /^Bob/.test(e.textContent))); await z.locator('#list li:not(.me) .who').click(); await z.waitForFunction(() => document.querySelector('#personOut').hidden); await shot(z, '360-fiche');
    // Deux personnes ouvrent en même temps : la seconde se retrouve dans le premier groupe
    const c = await phone('Zoé'); await c.goto(`${url}#s=${o.id}`); await c.fill('#outName', 'Zoé'); await press(c, 'Je viens'); await c.getByRole('button', { name: 'Rejoindre le groupe' }).waitFor();
    await c.route('**/api/outing?id=*', async r => { const x = await r.fetch(), j = await x.json(); delete j.code; await r.fulfill({ json: { ...j, may: true } }); }); await read(c, o.id); await press(c, 'Ouvrir le groupe'); await press(c, /Appuie encore/); await c.waitForFunction(k => location.hash === '#' + k && document.querySelectorAll('#strip li').length === 2, code); await shot(c, '390-second');
    // Lancement raté faute de connexion : le groupe créé ensuite n'est pas rattaché à la sortie
    const d = await phone('Dan'); let shut = true; await d.routeWebSocket(/\/live/, w => { if (!shut) w.connectToServer(); }); await d.addInitScript(() => localStorage.setItem('prenom', 'Dan')); await d.goto(url); await d.waitForFunction(() => localStorage.getItem('compte') || document.querySelector('#drive:not([hidden])')); await d.evaluate(() => import('./social.js').then(m => m.ensure()));
    const mine = await api(d, { what: 'plan', title: 'Mer', at: Date.now() + 6e5, place: 'Nice' }); await read(d, mine.id); await press(d, 'Lancer le groupe'); await d.waitForFunction(() => /réessaie/.test(document.querySelector('#err').textContent)); await shot(d, '390-rate');
    shut = false; await d.waitForFunction(() => document.querySelector('#clock').textContent, null, { timeout: 40_000 }); await d.locator('#create').evaluate(e => e.click()); await road(d); await d.waitForTimeout(700); assert.equal([...s.groups.values()].filter(g => g.outing === mine.id).length, 0);
    // Chaud pour rouler ?
    const e = await phone('Eva', 360); await e.goto(url); await e.waitForSelector('#drive:not([hidden])'); await e.evaluate(() => { document.querySelector('#outingsBox').showModal(); }); await e.locator('#hotOpen').click(); await e.fill('#outName', 'Eva'); await shot(e, '360-chaud'); await press(e, 'Proposer'); await e.getByText('C’est prêt').waitFor(); await shot(e, '360-chaud-pret');
    const [hot] = await e.evaluate(async () => (await fetch('api/outings', { headers: { authorization: 'Bearer ' + JSON.parse(localStorage.getItem('compte')) } })).json()); assert.ok(hot.slots.length >= 2);
    const f = await phone('Flo'); await f.goto(`${url}#s=${hot.id}`); await f.fill('#outName', 'Flo'); await press(f, /^Envoyer$/); assert.match(await f.textContent('#outNote'), /Coche/); await f.locator('.slot').first().click(); await shot(f, '390-creneaux'); await press(f, /^Envoyer$/); await f.getByText('C’est noté').waitFor();
    await read(e, hot.id); await e.locator('#outBody .main').getByText('(2)').waitFor(); await shot(e, '360-choisir'); await e.locator('#outBody .main').first().click(); await e.waitForSelector('#plan[open]'); assert.match(await e.textContent('#planTitle'), /^On fait/); await shot(e, '360-on-fait'); await e.fill('#pWhere', 'Me'); await e.locator('#planGo').click(); await e.waitForSelector('#outBody .comers'); assert.match(await e.textContent('#outBody'), /2 viennent/); await shot(e, '360-choisie');
    assert.deepEqual(bad, []);
  } finally { await b.close(); s.close(); }
});
