// La carte se repose quand rien ne bouge, et repart dans chaque cas où elle doit bouger. Dans un vrai navigateur ; sauté sans Playwright.
import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
let chromium; for (const at of [import.meta.url, () => execFileSync('npm', ['root', '-g']).toString().trim() + '/x']) try { chromium ??= createRequire(typeof at === 'string' ? at : at())('playwright').chromium; } catch {}

test('carte au repos : aucune image à l’arrêt, et la caméra repart quand il faut', { skip: !chromium && 'Playwright absent', timeout: 110_000 }, async () => {
  const s = await startServer({ base: null }), b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const p = await (await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, serviceWorkers: 'block' })).newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
    await p.route(u => u.hostname !== 'localhost', r => r.abort());
    await p.route('**/map.js', async r => { const x = await r.fetch(); r.fulfill({ response: x, body: (await x.text()).replace('let prev = performance.now();', "window.m = this; window.n = 0; this.map.on('render', () => window.n++); let prev = performance.now();") }); });
    await p.addInitScript(() => {
      Object.assign(localStorage, { accord: '1', prenom: 'Ana', mainslibres: '0', voix: 'muet' }); window.at = [2, 48, 0]; const subs = [];
      const fix = () => ({ coords: { latitude: window.at[1], longitude: window.at[0], speed: window.at[2], heading: window.at[3] ?? 0, accuracy: 5 } });
      window.move = (...a) => { window.at = a; for (const f of subs) f(fix()); };
      Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(f) { subs.push(f); setTimeout(() => f(fix())); return subs.length; }, clearWatch() {}, getCurrentPosition: f => f(fix()) } });
      setInterval(() => window.move(...window.at), 1000);
    });
    await p.goto(`http://localhost:${s.port}/`);
    const near = (lon, lat) => p.waitForFunction(([x, y]) => { const c = window.m?.map.getCenter(); return c && Math.abs(c.lng - x) + Math.abs(c.lat - y) < 1e-5; }, [lon, lat], { timeout: 15_000 });
    const calm = async why => { await p.waitForFunction(() => { const n = window.n, t = performance.now(); if (window.last?.n !== n) window.last = { n, t }; return t - window.last.t > 1500; }, null, { timeout: 20_000 }).catch(() => assert.fail(why)); };
    const rouses = async (why, act, ...a) => { const n = await p.evaluate(() => window.n); await p.evaluate(act, ...a); await p.waitForFunction(n => window.n > n, n, { timeout: 5000 }).catch(() => assert.fail(why)); await calm(why + ' : ne se repose plus'); };
    const pan = () => p.evaluate(() => ({ z: window.m.map.getZoom(), pitch: window.m.map.getPitch(), r: window.m.map.getBearing(), pad: window.m.map.getPadding(), ratio: window.m.map.getPixelRatio() }));
    await near(2, 48); await calm('voiture arrêtée');
    // Le GPS tremble de quelques mètres : la voiture reste posée, le serveur reçoit quand même le vrai point.
    const n = await p.evaluate(() => { window.move(2.00002, 48.00002, .4); return window.n; }); await p.waitForTimeout(1300); assert.equal(await p.evaluate(() => window.n), n, 'tremblement');
    const me = [...[...s.groups.values()][0].members.values()][0]; assert.equal(me.pos.lat, 48.00002);
    await rouses('départ', () => window.move(2.001, 48.001, 6, 90)); await near(2.001, 48.001); assert.ok(Math.abs((await pan()).r - 90) < 1);
    // Au-dessus de 70 km/h les immeubles s'effacent ; ils ne reviennent que sous 60, pour ne pas clignoter.
    for (const [v, seen] of [[14, 'visible'], [22, 'none'], [18, 'none'], [16, 'visible']]) { await p.evaluate(v => window.move(2.001, 48.001, v, 90), v); await p.waitForFunction(seen => (window.m.map.getLayoutProperty('blocks', 'visibility') ?? 'visible') === seen, seen, { timeout: 5000 }).catch(() => assert.fail(`immeubles à ${v} m/s`)); }
    await p.evaluate(() => window.move(2.001, 48.001, 0)); await calm('après la vitesse');
    await rouses('petit pas de plus de 5 m', () => window.move(2.0011, 48.001, 1)); await near(2.0011, 48.001);
    await rouses('zoom', () => document.getElementById('zin').click()); const z = (await pan()).z; assert.ok(z > 15.5);
    await rouses('à plat', () => { window.m.tune({ ...window.m.prefs, flat: true }); }); assert.equal((await pan()).pitch, 0);
    await rouses('nord en haut', () => { window.m.tune({ ...window.m.prefs, north: true }); }); assert.equal((await pan()).r, 0);
    await rouses('tout le groupe', () => window.m.show('all')); await p.waitForTimeout(1700); await calm('vue du groupe');
    await rouses('retour sur moi', () => window.m.show('me')); await near(2.0011, 48.001);
    // Suivre un ami : la caméra va sur lui, puis avec lui.
    const [code] = s.groups.keys(), ws = new WebSocket(`ws://localhost:${s.port}/live`), sam = new Promise(r => ws.on('message', d => { const m = JSON.parse(d); if (m.t === 'in') r(m.id); }));
    await new Promise(r => ws.on('open', r)); ws.send(JSON.stringify({ t: 'join', code, name: 'Sam', color: 1 })); const id = await sam, at = (lat, lon) => ws.send(JSON.stringify({ t: 'pos', lat, lon, speed: 0, heading: null }));
    at(48.01, 2.01); await p.waitForFunction(id => window.m.cars.get(id), id); await p.evaluate(id => window.m.follow(id), id); await near(2.01, 48.01); await calm('ami arrêté'); at(48.0101, 2.01); await near(2.01, 48.0101);
    ws.close(); await p.evaluate(() => window.m.show('me')); await near(2.0011, 48.001);
    // Sous une page, rien n'est dessiné ; au retour, la carte est à la bonne place tout de suite.
    await p.click('[data-tab=menu]'); await calm('page ouverte'); const k = await p.evaluate(() => { window.move(2.02, 48.02, 10, 0); return window.n; }); await p.waitForTimeout(1200); assert.equal(await p.evaluate(() => window.n), k, 'sous une page');
    await p.click('[data-tab=carte]'); await near(2.02, 48.02); await p.evaluate(() => window.move(2.02, 48.02, 0));
    const pad = (await pan()).pad; await p.setViewportSize({ width: 640, height: 360 }); await p.waitForFunction(b => window.m.map.getPadding().left > 100 && window.m.map.getPadding().bottom !== b, pad.bottom); await calm('rotation'); await near(2.02, 48.02);
    // Un appel à l'aide : aucune économie, le moindre écart se voit.
    await p.evaluate(() => { window.m.alarm = true; window.m.marks = () => {}; window.move(2.02001, 48.02, 0); }); await near(2.02001, 48.02);
    assert.deepEqual(errors, []);
  } finally { await b.close(); await s.close(); }
});
