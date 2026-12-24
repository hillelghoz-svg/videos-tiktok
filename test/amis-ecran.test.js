// L'onglet Amis sur le vrai écran : podium, conversations, demandes. Sans Playwright sur la machine, cet essai est sauté.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
let chromium; try { chromium = createRequire(import.meta.url)(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/playwright').chromium; } catch {}
test('onglet Amis : podium, demande acceptée sur place, conversations les plus récentes devant', { skip: !chromium && 'Playwright absent', timeout: 100_000 }, async () => {
  const s = await startServer({ base: null }), url = `http://localhost:${s.port}/`, b = await chromium.launch(), bad = [], wait = ms => new Promise(r => setTimeout(r, ms));
  const api = async (p, key, body) => (await fetch(url + 'api/' + p, { method: body ? 'POST' : 'GET', headers: key ? { authorization: 'Bearer ' + key } : {}, body: body && JSON.stringify(body) })).json();
  const phone = async (key, width) => {
    const c = await b.newContext({ viewport: { width, height: 700 }, geolocation: { latitude: 43.7, longitude: 7.26 }, permissions: ['geolocation'], locale: 'fr-FR', serviceWorkers: 'block', reducedMotion: 'reduce' });
    await c.route(u => u.hostname !== 'localhost', r => r.abort()); await c.addInitScript(k => { localStorage.setItem('mainslibres', '0'); localStorage.setItem('accord', '1'); if (k) { localStorage.setItem('compte', JSON.stringify(k)); localStorage.setItem('profil', '{"name":"Ana","skin":2}'); } }, key);
    const p = await c.newPage(); p.setDefaultTimeout(12_000); p.on('pageerror', e => bad.push(e.message)); await p.goto(url); await p.waitForSelector('#drive:not([hidden])'); await p.click('#tabs [data-tab=amis]'); return p;
  };
  try {
    const v = await phone(null, 320); await v.getByText('vos messages s’afficheront ici').waitFor(); assert.equal(await v.locator('#hubSteps .empty').count(), 3);
    assert.equal(await v.evaluate(() => localStorage.getItem('compte')), null, 'regarder l’onglet ne crée pas de compte'); assert.equal(await v.evaluate(() => { const e = document.querySelector('#p-amis'); return e.scrollWidth - e.clientWidth; }), 0);
    const a = await api('account', null, { name: 'Ana', skin: 2 }), l = []; for (const n of ['Bob', 'Zoé', 'Tom']) l.push(await api('account', null, { name: n, skin: 5 }));
    for (const f of l.slice(0, 2)) { await api('friends', a.key, { code: f.me.code }); await api('friends', f.key, { code: a.me.code, what: 'yes' }); }
    await api('talk', l[0].key, { with: a.me.code, text: 'premier' }); await wait(15); await api('talk', l[1].key, { with: a.me.code, text: 'second' }); await api('friends', l[2].key, { code: a.me.code });
    const p = await phone(a.key, 390), names = () => p.locator('#hubList .say3 b').allInnerTexts(); await p.locator('#hubList .ask').waitFor();
    assert.deepEqual(await names(), ['Tom', 'Zoé', 'Bob']); assert.equal(await p.locator('#hubSteps .step:not(.empty)').count(), 3);
    await p.locator('#hubList .yes').click(); await p.waitForFunction(() => !document.querySelector('#hubList .ask')); assert.deepEqual(await names(), ['Zoé', 'Bob', 'Tom']);
    await p.locator('#hubList .who').nth(1).click(); await p.locator('#lines').getByText('premier').waitFor(); await p.fill('#text', 'Reçu'); await p.click('#write button'); await p.locator('#lines .mine').waitFor(); await p.click('#chatbox .x');
    await p.locator('#hubList').getByText('Toi : Reçu').waitFor(); assert.deepEqual(await names(), ['Bob', 'Zoé', 'Tom'], 'répondre remonte la conversation');
    await p.click('#hubMine'); assert.ok(await p.locator('#ranking').evaluate(d => d.open)); await p.click('#ranking .x');
    await p.click('#hubAdd'); assert.ok(await p.locator('#theirCode').isVisible()); assert.ok(!await p.locator('#friendList').isVisible());
    assert.deepEqual(bad, []);
  } finally { await b.close(); await s.close?.(); }
});
