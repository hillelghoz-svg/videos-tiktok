import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
import { outline, trimmed, ROUTE_BOX } from '../public/trip.js';

test('tracé en petit : dans sa case, proportions gardées, début et fin coupés', () => {
  const pts = Array.from({ length: 200 }, (_, i) => [7.26 + i * .001, 43.7 + Math.sin(i / 20) * .02]), Q = outline(trimmed(pts, 500), ROUTE_BOX);
  assert.ok(Q.length > 100 && Q.length < 200);
  for (const [x, y] of Q) assert.ok(x >= 159.9 && x <= 920.1 && y >= 199.9 && y <= 800.1);
  assert.deepEqual(outline([], ROUTE_BOX), []); assert.deepEqual(outline([[7, 43]], ROUTE_BOX), []);
  assert.ok(outline([[7, 43], [7, 43]], ROUTE_BOX).flat().every(Number.isFinite));
});

let chromium; for (const at of [import.meta.url, () => execFileSync('npm', ['root', '-g']).toString().trim() + '/x']) try { chromium ??= createRequire(typeof at === 'string' ? at : at())('playwright').chromium; } catch {}
test('petit écran : accueil, trajets vides puis dessinés, affiche, podium', { skip: !chromium && 'sans navigateur', timeout: 90_000 }, async () => {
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
    await p.locator('#create').click(); await p.waitForFunction(() => document.querySelector('#strip li'));
    await p.evaluate(() => document.querySelector('#podiumOpen').click()); assert.equal(await p.textContent('#podT'), 'Qui mérite un merci ?');
    await p.locator('#thankWhat button').first().click(); assert.equal(await p.textContent('#podT'), 'Bien roulé !');
    assert.deepEqual(errors, []);
  } finally { await b.close(); srv.close(); }
});
