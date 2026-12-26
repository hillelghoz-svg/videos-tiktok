// Proposition d'installer l'application en arrivant sur le site. Sans Playwright sur la machine, ces essais sont sautés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
let chromium; try { chromium = createRequire(import.meta.url)(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/playwright').chromium; } catch {}
const SHOTS = process.env.CAPTURES, IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
test('installer : proposé en arrivant, jamais à un invité, sans insister', { skip: !chromium && 'Playwright absent', timeout: 100_000 }, async () => {
  const s = await startServer({ base: null }), b = await chromium.launch(), at = `http://localhost:${s.port}/`;
  const open = async (userAgent, hash = '', store = { accord: '1' }, size = { width: 390, height: 844 }) => {
    const c = await b.newContext({ viewport: size, userAgent, locale: 'fr-FR', serviceWorkers: 'block' }); await c.route(u => u.hostname !== 'localhost', r => r.abort());
    await c.addInitScript(o => { if (!sessionStorage.getItem('mis')) { sessionStorage.setItem('mis', '1'); for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); } }, store);
    const p = await c.newPage(); await p.goto(at + hash); return p;
  };
  const shot = (p, n) => SHOTS && p.waitForTimeout(500).then(() => p.screenshot({ path: `${SHOTS}/${n}.png` })), none = async p => { await p.waitForTimeout(5000); assert.equal(await p.locator('#welcome').count(), 0); };
  try {
    await Promise.all([
      (async () => { // tout premier lancement : la proposition d'abord, l'accord et la carte ensuite
        const p = await open(IPHONE, '', {}); await p.waitForSelector('#welcome[open]', { timeout: 15_000 }); assert.equal(await p.locator('#accord[open]').count(), 0);
        await p.click('#welcome button:not(.main)'); await p.waitForSelector('#accord[open]', { timeout: 8000 });
      })(),
      (async () => { // iPhone : la proposition, puis la marche à suivre
        const p = await open(IPHONE); await p.waitForSelector('#welcome[open]', { timeout: 15_000 }); await shot(p, 'installer-iphone');
        await p.click('#welcome .main'); await p.waitForSelector('#how[open] #howIos'); await shot(p, 'installer-iphone-aide'); await p.waitForSelector('#welcome', { state: 'detached', timeout: 3000 }); assert.equal(await p.locator('#howOut').isVisible(), false);
        await p.reload(); await none(p); // déjà proposé : pas avant trois jours
      })(),
      (async () => { // iPhone, page ouverte dans TikTok : il faut d'abord passer par Safari
        const p = await open(IPHONE.replace(/Version.*/, 'Mobile/15E148 musical_ly_35.0 BytedanceWebview')); await p.click('#welcome .main', { timeout: 15_000 }); await p.waitForSelector('#how[open] #howOut:not([hidden])'); await p.click('#howCopy'); await shot(p, 'installer-tiktok');
      })(),
      (async () => { // Android : la fenêtre du téléphone s'ouvre au premier appui
        const p = await open(ANDROID, '', { accord: '1' }, { width: 360, height: 640 }); await p.waitForSelector('#welcome[open]', { timeout: 15_000 }); await shot(p, 'installer-android');
        await p.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = async () => { window.asked = true; }; dispatchEvent(e); }); await p.click('#welcome .main');
        assert.ok(await p.evaluate(() => window.asked)); assert.equal(await p.locator('#how[open]').count(), 0);
      })(),
      open(IPHONE, '#ABCD2345').then(none), open(undefined).then(none), open(IPHONE, '', { accord: '1', offre: JSON.stringify({ n: 3, at: 0 }) }).then(none),
      open(IPHONE, '', { accord: '1', offre: JSON.stringify({ n: 1, at: Date.now() - 4 * 864e5 }) }).then(p => p.waitForSelector('#welcome[open]', { timeout: 15_000 })),
    ]);
  } finally { await b.close(); s.close(); }
});
