// iPhone imité dans Chromium : écran gardé allumé, musique laissée en marche. Les règles d'iOS sont rejouées par des faux ; rien ici ne remplace un vrai iPhone. Sauté sans Playwright.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
let chromium; try { chromium = createRequire(import.meta.url)(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/playwright').chromium; } catch {}
const SHOTS = process.env.CAPTURES, IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const gps = () => { const subs = new Map(); let n = 0; window.at = [2.35, 48.85, 0]; const fix = () => ({ coords: { longitude: at[0], latitude: at[1], speed: at[2], heading: 0, accuracy: 5 } }); window.move = (...a) => { window.at = a; for (const f of subs.values()) f(fix()); }; Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(f) { subs.set(++n, f); setTimeout(() => f(fix())); return n; }, clearWatch: i => subs.delete(i), getCurrentPosition: f => f(fix()) } }); setInterval(() => move(...at), 1000); };
const phone = async (b, s, init, arg) => {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: IPHONE, locale: 'fr-FR', serviceWorkers: 'block' }); await c.route(u => u.hostname !== 'localhost', r => r.abort());
  await c.addInitScript(() => Object.assign(localStorage, { accord: '1', prenom: 'Ana', mainslibres: '0', offre: JSON.stringify({ n: 9, at: Date.now() }) })); await c.addInitScript(gps); await c.addInitScript(init, arg);
  const p = await c.newPage(); p.bad = []; p.on('pageerror', e => p.bad.push(e.message)); await p.goto(`http://localhost:${s.port}/`); await p.waitForSelector('#drive:not([hidden])'); return p;
};
test('iPhone : écran redemandé au premier appui, musique jamais coupée, voix légère', { skip: !chromium && 'Playwright absent', timeout: 110_000 }, async () => {
  const geo = { search: async () => [], route: async () => ({ line: [[2.35, 48.85], [2.35, 48.86], [2.36, 48.86]], metres: 1800, seconds: 300, steps: [['d', 1100, 'Rue A'], ['fin', 1800, '']] }) };
  const s = await startServer({ base: null, geo }), b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const wake = strict => { if (strict) localStorage.prenom = 'Bob'; window.locks = []; window.asked = 0; window.said = 0; addEventListener('veille', () => said++); let tapped = 0; for (const e of ['pointerup', 'keyup']) addEventListener(e, () => { tapped = Date.now(); }, true);
    Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { asked++; if (strict === 'jamais' || Date.now() - tapped > 1000) throw new DOMException('', 'NotAllowedError'); const l = new EventTarget(); l.released = false; l.release = async () => { l.released = true; l.dispatchEvent(new Event('release')); }; locks.push(l); return l; } } });
    window.modes = []; const a = { get type() { return modes.at(-1); }, set type(v) { modes.push(v); } }; Object.defineProperty(navigator, 'audioSession', { value: a }); };
  try {
    await Promise.all([(async () => {
      const p = await phone(b, s, wake), got = []; p.on('request', r => { const m = /\/voix\/(.*)\?/.exec(r.url()); if (m) got.push(decodeURIComponent(m[1])); });
      await p.waitForFunction(() => asked === 1); await p.waitForTimeout(3500); assert.equal(await p.evaluate(() => said), 0, 'refusé sans appui : normal, on ne dit rien'); assert.equal(await p.evaluate(() => locks.length), 0);
      await p.touchscreen.tap(195, 300); await p.waitForFunction(() => locks.length === 1); const n = await p.evaluate(() => asked); await p.touchscreen.tap(195, 300); await p.waitForTimeout(200); assert.equal(await p.evaluate(() => asked), n, 'déjà obtenu : on n’insiste pas');
      await p.evaluate(() => { const now = performance.now.bind(performance); performance.now = () => now() + 6000; locks[0].release(); }); await p.waitForFunction(n => asked > n, n); // retiré par le téléphone, page visible
      assert.deepEqual([...new Set(await p.evaluate(() => modes))], ['ambient'], 'Spotify continue');
      // Seul et sans destination : aucune voix. Une destination à l'arrêt : rien non plus. On roule : le paquet du guidage, et lui seul.
      await p.waitForTimeout(500); assert.deepEqual(got, []); const g = [...s.groups.values()].find(g => [...g.members.values()].some(m => m.name === 'Ana' && m.pos)); g.members.get(g.lead).ws.emit('message', JSON.stringify({ t: 'dest', lat: 48.86, lon: 2.36, name: 'Plage' }), false);
      await p.locator('#alert', { hasText: 'Enlève le mode silencieux' }).waitFor({ timeout: 12_000 }); if (SHOTS) for (const [w, h] of [[390, 844], [360, 640], [780, 360]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(400); await p.screenshot({ path: `${SHOTS}/silencieux-${w}.png` }); }
      await p.waitForTimeout(9000); assert.deepEqual(got.filter(k => /noyau|groupe/.test(k)), []); for (let i = 1; i < 6; i++) { await p.evaluate(i => move(2.35, 48.85 + i * 1e-4, 11), i); await p.waitForTimeout(300); }
      for (let i = 0; i < 50 && got.filter(k => /noyau/.test(k)).length < 2; i++) await p.waitForTimeout(100); assert.deepEqual(got.filter(k => /noyau|groupe/.test(k)).sort(), ['f1/noyau.json', 'f1/noyau.mp3']); assert.ok(got.length < 8, got.join());
      assert.deepEqual(p.bad, []);
    })(), (async () => { const p = await phone(b, s, wake, 'jamais'); await p.waitForFunction(() => asked === 1); await p.touchscreen.tap(195, 300); await p.waitForFunction(() => said === 1); await p.touchscreen.tap(195, 300); await p.waitForTimeout(300); assert.equal(await p.evaluate(() => said), 1, 'dit une fois'); })()]);
  } finally { await b.close(); await s.close(); }
});
