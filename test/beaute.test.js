import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
import { outline, trimmed, ROUTE_BOX } from '../public/trip.js';
globalThis.document ??= { querySelectorAll: () => [] }; // icons.js remplit la page dès son chargement
const { LIGHTS, sun, light } = await import('../public/map.js');

const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const at = (a, b, n, what) => assert.ok(ratio(a, b) >= n, `${what} : ${ratio(a, b).toFixed(2)}`);

test('lisible dans chaque lumière : trajet, noms, grandes routes', () => {
  for (const [n, L] of Object.entries(LIGHTS)) {
    at('#ff3d6e', L.glow, 3, `${n}, trajet et son bord`);
    for (const k of ['bg', 'sea', 'green', 'blocks']) assert.ok(Math.max(ratio('#ff3d6e', L[k]), ratio(L.glow, L[k])) >= 3, `${n}, trajet sur ${k}`);
    at(L.text, L.edge, 4.5, `${n}, noms`); at(L.text, L.bg, 4.5, `${n}, noms sur le sol`);
  }
  const D = LIGHTS.doree;
  for (const k of ['bg', 'sea', 'green']) { at('#ff3d6e', D[k], 3, `doré, trajet sur ${k}`); at('#ffffff', D[k], 4.5, `doré, repères sur ${k}`); }
  for (const k of ['r1', 'r2', 'r3']) at(D[k], D.bg, 3, `doré, ${k}`);
  assert.deepEqual(Object.keys(D), Object.keys(LIGHTS.nuit)); assert.deepEqual(Object.keys(D), Object.keys(LIGHTS.jour));
});

test('la lumière suit le soleil, une seule fois par passage', () => {
  // Nice, 21 juin : midi solaire vers 11 h 33 UTC, soleil à près de 70° ; équinoxe, coucher vers 17 h 35 UTC.
  assert.ok(Math.abs(sun(43.7, 7.27, Date.UTC(2026, 5, 21, 11, 33)) - 69.7) < 1);
  assert.ok(Math.abs(sun(43.7, 7.27, Date.UTC(2026, 2, 20, 17, 35))) < 2);
  let was = 'jour'; const seen = [was];
  for (let t = Date.UTC(2026, 5, 21, 12); t < Date.UTC(2026, 5, 22, 12); t += 6e4) { const l = light(sun(43.7, 7.27, t) + .15 * (t / 6e4 % 2 ? 1 : -1), was); if (l !== was) seen.push(was = l); }
  assert.deepEqual(seen, ['jour', 'doree', 'nuit', 'doree', 'jour']);
});

test('tracé en petit : dans sa case, proportions gardées, début et fin coupés', () => {
  const pts = Array.from({ length: 200 }, (_, i) => [7.26 + i * .001, 43.7 + Math.sin(i / 20) * .02]), Q = outline(trimmed(pts, 500), ROUTE_BOX);
  assert.ok(Q.length > 100 && Q.length < 200);
  for (const [x, y] of Q) assert.ok(x >= 159.9 && x <= 920.1 && y >= 199.9 && y <= 800.1);
  assert.deepEqual(outline([], ROUTE_BOX), []); assert.deepEqual(outline([[7, 43]], ROUTE_BOX), []);
  assert.ok(outline([[7, 43], [7, 43]], ROUTE_BOX).flat().every(Number.isFinite));
});

let chromium; for (const at of [import.meta.url, () => execFileSync('npm', ['root', '-g']).toString().trim() + '/x']) try { chromium ??= createRequire(typeof at === 'string' ? at : at())('playwright').chromium; } catch {}
test('petit écran : accueil, trajets vides puis dessinés, affiche, podium, carte dorée', { skip: !chromium && 'sans navigateur', timeout: 90_000 }, async () => {
  const srv = await startServer({ base: null }), b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const p = await b.newPage({ viewport: { width: 360, height: 640 }, serviceWorkers: 'block', reducedMotion: 'reduce' }), errors = []; p.on('pageerror', e => errors.push(e.message));
    await p.route(u => u.hostname !== 'localhost' || u.pathname === '/api/health', r => r.fulfill({ status: 404, body: '' }));
    const pts = Array.from({ length: 80 }, (_, i) => [7.26 + i * .001, 43.7 + Math.sin(i / 14) * .01]), one = (id, pts) => ({ id, start: id, ms: 36e5, m: 9000, stops: 0, stopped: 0, pts, friends: ['Léa'], far: {}, dest: null });
    await p.addInitScript(() => { localStorage.setItem('accord', '1'); localStorage.setItem('prenom', 'Zoé'); localStorage.setItem('voix', 'muet'); });
    await p.goto(`http://localhost:${srv.port}/`); await p.locator('#history').click();
    assert.equal(await p.locator('#totals').isVisible(), false); assert.match(await p.textContent('#tripList'), /première virée/);
    await p.evaluate(l => localStorage.setItem('trajets', JSON.stringify(l)), [one(3e11, pts), one(2e11, [])]); await p.reload();
    const h = await p.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(), t = [...document.querySelectorAll('.trio button')].find(e => /Classement/.test(e.textContent)), s = document.createRange(); s.selectNodeContents(t); return { title: r('#start h1').top - r('#brand').bottom, color: getComputedStyle(document.querySelector('#start h1')).color, spare: t.getBoundingClientRect().width - s.getBoundingClientRect().width }; });
    assert.ok(h.title > 0 && h.color === 'rgb(255, 255, 255)' && h.spare > 4, JSON.stringify(h));
    await p.locator('#history').click(); assert.equal(await p.locator('#tripList .sketch').count(), 2); assert.equal(await p.locator('#tripList .sketch path').count(), 1);
    await p.locator('#tripList button').first().click(); await p.locator('#frame .sketch').waitFor(); await p.waitForFunction(() => !document.querySelector('#share').disabled);
    assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('#frame .sketch path')).animationName), 'none');
    await p.setInputFiles('#shotFile', new URL('../public/img/apercu.jpg', import.meta.url).pathname); await p.waitForFunction(() => !document.querySelector('#frame svg') && !document.querySelector('#share').disabled);
    for (const d of ['recap', 'trips']) await p.evaluate(d => document.getElementById(d).close(), d);
    await p.locator('#create').click(); await p.waitForFunction(() => document.querySelector('#map').classList.contains('gold') && document.querySelector('#strip li'));
    await p.evaluate(() => document.querySelector('#podiumOpen').click()); assert.equal(await p.textContent('#podT'), 'Qui mérite un merci ?');
    await p.locator('#thankWhat button').first().click(); assert.equal(await p.textContent('#podT'), 'Bien roulé !');
    assert.deepEqual(errors, []);
  } finally { await b.close(); srv.close(); }
});
