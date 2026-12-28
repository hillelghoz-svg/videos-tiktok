// Ouvrir l'application sans réseau, sans jamais mélanger deux versions.
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { appendFileSync, cpSync, mkdtempSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { shell } from '../coquille.js';
let chromium; for (const at of [import.meta.url, () => execFileSync('npm', ['root', '-g']).toString().trim() + '/x']) try { chromium ??= createRequire(typeof at === 'string' ? at : at())('playwright').chromium; } catch {}
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

test('copie : la liste contient tout ce que l’application appelle, et rien d’autre', async () => {
  const { files, pics, version } = await shell(join(ROOT, 'public'))(), names = files.map(f => f[0]);
  const own = readdirSync(join(ROOT, 'public')).filter(f => f.endsWith('.js') && !['sw.js', 'moderation.js', 'visites.js', 'visites-sw.js', 'suppression.js', 'pages.js'].includes(f));
  assert.deepEqual(own.filter(f => !names.includes(f)), [], 'module oublié'); assert.ok(names.includes('vendor/qrcode.mjs') && names.includes('app.css') && names.includes('./'));
  assert.ok(!names.includes('moderation.js'), 'absent sans clé : ferait échouer toute la copie'); assert.ok(pics.includes('img/decor.webp?v=1')); assert.match(version, /^[0-9a-f]{16}$/);
});

test('ouverture : hors ligne, réseau muet, nouvelle version, mise en ligne en cours', { skip: !chromium && 'Playwright absent', timeout: 115_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rallypote-')); // une copie du projet, pour y « mettre en ligne » une version suivante
  for (const f of readdirSync(ROOT)) if (/\.js$|^package\.json$/.test(f)) cpSync(join(ROOT, f), join(dir, f)); cpSync(join(ROOT, 'public'), join(dir, 'public'), { recursive: true, filter: f => !f.endsWith('.mp3') }); symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'));
  const { startServer } = await import(join(dir, 'server.js')), s = await startServer({ base: null }), lines = new Set(); let mute = false, mixed = false, asked = 0;
  const way = net.createServer(c => { lines.add(c); c.on('error', () => {}).on('close', () => lines.delete(c)); if (mute) return; const o = net.connect(s.port, 'localhost'); o.on('error', () => c.destroy()).on('close', () => c.destroy()); c.on('close', () => o.destroy()); c.on('data', d => { if (mixed && d.includes('GET /app.js ') && asked++) d = Buffer.from(d.toString('latin1').replace('GET /app.js ', 'GET /map.js '), 'latin1'); o.write(d); }); o.pipe(c); }); // muet : la ligne s'ouvre, rien ne répond
  await new Promise(r => way.listen(0, r)); const at = `http://localhost:${way.address().port}/`, hush = on => { mute = on; for (const c of lines) c.destroy(); };
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ['geolocation'], geolocation: { latitude: 48, longitude: 2, accuracy: 5 } }), errors = [];
    await c.addInitScript(() => Object.assign(localStorage, { accord: '1', prenom: 'Ana', mainslibres: '0', voix: 'muet' }));
    const visit = async () => { const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); const t = Date.now(); await p.goto(at, { timeout: 15_000 }); await p.waitForSelector('#drive:not([hidden])', { timeout: 15_000 }); p.took = Date.now() - t; return p; };
    const copies = p => p.evaluate(async () => { const k = (await caches.keys()).sort(), v = k.filter(n => n.startsWith('version-')); return { k, v, n: v.length ? (await (await caches.open(v[0])).keys()).length : 0, on: navigator.serviceWorker.controller?.state }; });
    const ready = async (p, version) => { for (let i = 0; i < 100; i++) { const x = await copies(p); if (x.v.length === 1 && x.v[0] === 'version-' + version && x.on === 'activated') return x; await p.waitForTimeout(100); } assert.fail('copie jamais prête ' + JSON.stringify(await copies(p))); };
    const now = () => shell(join(dir, 'public'))(), one = await now();
    // Une seule visite suffit.
    let p = await visit(); assert.equal((await ready(p, one.version)).n, one.files.length); await p.close();
    await c.setOffline(true); p = await visit(); await p.close(); await c.setOffline(false);
    // Le réseau accroche sans répondre : une petite seconde d'attente, puis la copie.
    hush(true); p = await visit(); assert.ok(p.took > 850 && p.took < 9000, p.took + ' ms'); await p.close(); hush(false);
    // Nouvelle version : servie tout de suite, et gardée ; la réserve durable reste.
    await new Promise(r => setTimeout(r, 1100)); appendFileSync(join(dir, 'public/app.js'), '\nwindow.release = 2;\n'); const two = await now(); assert.notEqual(two.version, one.version);
    await new Promise(r => setTimeout(r, 1100)); p = await visit(); assert.equal(await p.evaluate(() => window.release), 2); const x = await ready(p, two.version); assert.ok(x.k.includes('fixe')); await p.close();
    // Mise en ligne en cours : un fichier d'une autre version arrive. La copie est refusée en entier, l'ancienne reste.
    await new Promise(r => setTimeout(r, 1100)); appendFileSync(join(dir, 'public/app.js'), 'window.release = 3;\n'); await new Promise(r => setTimeout(r, 1100));
    mixed = true; // la page d'abord, la copie ensuite
    p = await visit(); for (let i = 0; i < 100 && (asked < 2 || (await copies(p)).v.length > 1 || i < 15); i++) await p.waitForTimeout(100); assert.ok(asked > 1); assert.deepEqual((await copies(p)).v, ['version-' + two.version]); await p.close();
    hush(true); p = await visit(); assert.equal(await p.evaluate(() => window.release), 2, 'copie entière de la version 2'); await p.close(); hush(false);
    mixed = false; p = await visit(); assert.equal(await p.evaluate(() => window.release), 3); await ready(p, (await now()).version);
    assert.deepEqual(errors, []);
  } finally { await b.close(); for (const l of lines) l.destroy(); way.close(); await s.close(); rmSync(dir, { recursive: true, force: true }); }
});
