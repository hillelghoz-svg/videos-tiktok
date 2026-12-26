// Un fichier perdu ne laisse jamais un écran vide ; l'accueil n'attend pas MapLibre ; aides de TikTok et d'iPhone. Sauté sans Playwright.
import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { appendFileSync, cpSync, mkdtempSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../server.js';
let chromium; try { chromium = createRequire(import.meta.url)(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/playwright').chromium; } catch {}
const SHOTS = process.env.CAPTURES, ROOT = join(import.meta.dirname, '..'), GL = { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] };
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1', TIKTOK = 'Mozilla/5.0 (Linux; Android 14; SM-S911B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36 musical_ly_2023 BytedanceWebview';
const shot = async (p, n) => { if (SHOTS) for (const [w, h] of [[390, 844], [360, 640], [780, 360]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(400); await p.screenshot({ path: `${SHOTS}/${n}-${w}.png` }); } };
const open = async (b, at, store = {}, o = {}) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ['geolocation'], geolocation: { latitude: 48, longitude: 2, accuracy: 5 }, locale: 'fr-FR', serviceWorkers: 'block', ...o }); await c.route(u => u.hostname !== 'localhost', r => r.abort()); await c.addInitScript(o => { if (!sessionStorage.getItem('mis')) { sessionStorage.setItem('mis', '1'); Object.assign(localStorage, o); } }, { mainslibres: '0', voix: 'muet', offre: JSON.stringify({ n: 9, at: 0 }), ...store }); const p = await c.newPage(); p.at = at; return p; };
const code = async s => { const ws = new WebSocket(`ws://localhost:${s.port}/live`); await new Promise(r => ws.on('open', r)); ws.send(JSON.stringify({ t: 'create', name: 'Sam' })); return new Promise(r => ws.on('message', d => { const m = JSON.parse(d); if (m.t === 'in') r(m.code); })); };

test('fichier perdu : un nouvel essai tout seul, puis un bouton, et le code reste', { skip: !chromium && 'Playwright absent', timeout: 110_000 }, async () => {
  const s = await startServer({ base: null }), b = await chromium.launch(GL), at = `http://localhost:${s.port}/`;
  try {
    const c = await code(s), p = await open(b, at, { accord: '1', prenom: 'Ana' }); let n = 1; await p.route('**/logic.js', r => n-- > 0 ? r.abort() : r.continue());
    await p.goto(at); await p.waitForSelector('#drive:not([hidden])', { timeout: 20_000 }); assert.ok(!p.url().includes('copie'), 'l’adresse redevient propre');
    const q = await open(b, at); n = 1e9; await q.route('**/map.js', r => n-- > 0 ? r.abort() : r.continue()); await q.goto(at + '#' + c); await q.locator('#err', { hasText: 'ne s’est pas chargé en entier' }).waitFor(); await shot(q, 'rate');
    n = 0; await q.click('#err button'); await q.getByText('Sam t’invite à rouler').waitFor(); assert.equal(await q.locator('#err').textContent(), '');
  } finally { await b.close(); s.close(); }
});

test('mise en ligne pendant la visite : la copie complète du téléphone prend le relais', { skip: !chromium && 'Playwright absent', timeout: 110_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rallypote-')); for (const f of readdirSync(ROOT)) if (/\.js$|^package\.json$/.test(f)) cpSync(join(ROOT, f), join(dir, f)); cpSync(join(ROOT, 'public'), join(dir, 'public'), { recursive: true, filter: f => !/\.(mp3|apk)$/.test(f) }); symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'));
  const { startServer: start } = await import(join(dir, 'server.js')), s = await start({ base: null }), b = await chromium.launch(GL), at = `http://localhost:${s.port}/`;
  try {
    const p = await open(b, at, { accord: '1', prenom: 'Ana' }, { serviceWorkers: 'allow' }); await p.goto(at); await p.waitForSelector('#drive:not([hidden])');
    for (let i = 0; i < 120 && !await p.evaluate(async () => navigator.serviceWorker.controller?.state === 'activated' && (await caches.keys()).some(k => k.startsWith('version-'))); i++) await p.waitForTimeout(200);
    appendFileSync(join(dir, 'public/app.js'), '\nwindow.release = 2;\n'); await p.context().route('**/logic.js', r => r.abort()); await new Promise(r => setTimeout(r, 1200));
    await p.goto(at); await p.waitForSelector('#drive:not([hidden])', { timeout: 20_000 }); assert.equal(await p.evaluate(() => window.release), undefined, 'version d’avant, entière'); assert.ok(!p.url().includes('copie'));
  } finally { await b.close(); await s.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('accueil : MapLibre et la planche du garage attendent ; carte absente dite clairement', { skip: !chromium && 'Playwright absent', timeout: 110_000 }, async () => {
  const s = await startServer({ base: null }), b = await chromium.launch(GL), at = `http://localhost:${s.port}/`;
  try {
    const p = await open(b, at), got = []; p.on('request', r => got.push(r.url())); const has = t => got.some(u => u.includes(t)); await p.goto(at); await p.waitForSelector('#accord[open]'); await p.waitForTimeout(500);
    assert.equal(has('maplibre-gl.js'), false); assert.equal(has('vignettes'), false); assert.ok(has('-p.webp')); let n = 1; await p.route('**/maplibre-gl.js', r => n-- > 0 ? r.abort() : r.continue());
    await p.click('#accordYes'); await p.waitForSelector('#drive:not([hidden])', { timeout: 15_000 }); // perdu une fois : redemandé
    await p.evaluate(() => document.getElementById('carMenu').click()); await p.waitForSelector('#garage[open]'); await p.waitForFunction(() => [...document.querySelectorAll('#garageCars canvas')].every(c => c.getContext('2d').getImageData(0, 0, 168, 106).data.some(Boolean))); assert.ok(has('vignettes'));
    const q = await open(b, at, { accord: '1', prenom: 'Ana' }); await q.route('**/maplibre-gl.js', r => r.abort()); await q.goto(at); await q.locator('#err', { hasText: 'La carte ne s’est pas chargée' }).waitFor({ timeout: 15_000 }); assert.ok(await q.locator('#create').isVisible());
  } finally { await b.close(); s.close(); }
});

test('invité dans TikTok, code collé avec son lien, clé rappelée avant d’installer sur iPhone', { skip: !chromium && 'Playwright absent', timeout: 110_000 }, async () => {
  const s = await startServer({ base: null }), b = await chromium.launch(GL), at = `http://localhost:${s.port}/`, clip = () => { window.copied = []; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { copied.push(t); } } }); };
  try {
    const c = await code(s), p = await open(b, at, {}, { userAgent: TIKTOK }); await p.addInitScript(clip); await p.goto(at + '#' + c); await p.getByText('Sam t’invite à rouler').waitFor(); assert.match(await p.locator('#ailleurs').textContent(), /ouvre Chrome/); await shot(p, 'tiktok-invite');
    await p.click('#ailleurs button'); assert.deepEqual(await p.evaluate(() => copied), [at + '#' + c], 'le lien complet'); assert.ok(await p.locator('#join').isVisible(), 'rejoindre d’ici reste possible');
    const q = await open(b, at, { accord: '1', prenom: 'Ana' }, { userAgent: SAFARI }); await q.addInitScript(clip); await q.goto(at + '#' + c); await q.getByText('Sam t’invite à rouler').waitFor(); assert.equal(await q.locator('#ailleurs,#dejaLa').count(), 0);
    await q.evaluate(() => { localStorage.compte = '"cle-secrete"'; document.getElementById('install').hidden = false; document.getElementById('install').click(); }); await q.waitForSelector('#how[open] #howKey:not([hidden])'); await shot(q, 'cle'); await q.click('#howKeyCopy'); assert.deepEqual(await q.evaluate(() => copied), ['cle-secrete']);
    await q.reload(); await q.waitForSelector('#dejaLa'); await shot(q, 'deja'); await q.click('#dejaLa button'); assert.deepEqual(await q.evaluate(() => copied), [c]);
    const r = await open(b, at); await r.goto(at + '#ZZZZZZZZ'); await r.click('#deadCode'); const type = async t => { await r.fill('#code', t); return r.inputValue('#code'); };
    for (const [t, want] of [[`https://rallypote.com/#${c}`, c], [`Rejoins-moi : https://rallypote.com/#${c.toLowerCase()} à tout de suite`, c], ['abcd-2345', 'ABCD2345'], ['https://rallypote.com/', ''], ['https://rallypote.com/#a=ABCDEFG', '']]) assert.equal(await type(t), want, t);
    assert.match(await r.locator('#err').textContent(), /pas de code/);
  } finally { await b.close(); s.close(); }
});
