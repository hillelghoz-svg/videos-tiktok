// On quitte la route : nouvel itinéraire depuis l'endroit où l'on est, avec son petit son. Playwright absent de la machine : test sauté.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
let chromium; try { chromium = createRequire(import.meta.url)(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/playwright').chromium; } catch {}
const M = 111195, K = Math.cos(48 * Math.PI / 180), pt = (x, y) => [+(2 + x / M / K).toFixed(6), +(48 + y / M).toFixed(6)], nap = ms => new Promise(r => setTimeout(r, ms)), SHOTS = process.env.CAPTURES;
test('recalcul : seul puis dans un groupe, vite, avec un son, et le tracé part de ma position', { skip: !chromium && 'Playwright absent', timeout: 110_000 }, async () => {
  const END = pt(0, 6000), asked = []; // d'abord tout droit au nord ; ensuite, depuis là où l'on est
  const geo = { search: async () => [], route: async p => { asked.push(p); const far = Math.abs(p.lon - 2) > .0003, a = [p.lon, p.lat], y = p.lat + 900 / M; return { line: far ? [a, [p.lon, y], [2, y], END] : [pt(0, 0), END], metres: 6000, seconds: 400 + asked.length, steps: far ? [['g', 900, 'Rue du Retour'], ['fin', 6000, '']] : [['fin', 6000, '']] }; } };
  const s = await startServer({ base: null, geo }), b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] }), bad = [];
  const phone = async (name, hash = '') => {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })).newPage(); p.on('pageerror', e => { console.log('page', e.message); bad.push(e.message); });
    await p.route(u => u.hostname !== 'localhost' || /voix\//.test(u.pathname), r => r.abort());
    await p.addInitScript(([at, name]) => {
      Object.assign(localStorage, { accord: '1', prenom: name, mainslibres: '0', voix: 'tout' }); window.voix = []; window.notes = []; speechSynthesis.speak = u => { if (u.text) window.voix.push(u.text); };
      const make = AudioContext.prototype.createOscillator; AudioContext.prototype.createOscillator = function () { const o = make.call(this), go = o.start; o.start = function (t) { window.notes.push(Math.round(o.frequency.value)); return go.call(o, t); }; return o; };
      window.at = at; const subs = new Map(); let n = 0; const fix = () => ({ coords: { longitude: window.at[0], latitude: window.at[1], speed: window.at[2], heading: window.at[3], accuracy: 6 }, timestamp: Date.now() });
      window.move = (...a) => { window.at = a; for (const f of subs.values()) f(fix()); };
      Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(f) { subs.set(++n, f); setTimeout(() => f(fix())); return n; }, clearWatch: i => subs.delete(i), getCurrentPosition: f => f(fix()) } }); setInterval(() => window.move(...window.at), 1000);
    }, [[...pt(0, 300), 0, 0], name]);
    await p.goto(`http://localhost:${s.port}/${hash}`); return p;
  };
  // Une position par seconde, à vitesse réelle : `(x, y)` avance de 14 m par seconde vers l'est ou vers le nord.
  const drive = async (p, x, y, dx, dy, secs, stop) => { for (let i = 1; i <= secs; i++) { x += dx * 14; y += dy * 14; await p.evaluate(a => window.move(...a), [...pt(x, y), 14, dx ? 90 : 0]); await nap(1000); if (await stop?.()) return i; } return Infinity; };
  const heard = p => p.evaluate(() => window.notes.includes(988)), dest = JSON.stringify({ t: 'dest', lat: END[1], lon: END[0], name: 'Plage' });
  try {
    await Promise.all([
      (async () => { // seul
        const p = await phone('Ana'); await p.waitForFunction(() => document.getElementById('codeTop').textContent.length === 8, null, { timeout: 20_000 }); await p.mouse.click(195, 300);
        const g = [...s.groups.values()].find(g => [...g.members.values()][0].name === 'Ana'); g.members.get(g.lead).ws.emit('message', dest, false); await p.waitForFunction(() => /km|min/.test(document.body.innerText) && window.voix.length >= 0); await nap(1500);
        await drive(p, 0, 300, 0, 1, 4); assert.equal(await p.locator('#credit').isVisible(), false, 'rien sur la carte'); assert.match(await p.textContent('#sources'), /OpenStreetMap/); assert.equal(await heard(p), false, 'sur la route : rien');
        const t = await drive(p, 0, 356, 1, 0, 14, () => heard(p)); console.log('seul :', t, 's après avoir quitté la route'); assert.ok(t <= 9, `trop long : ${t} s`);
        assert.ok(Math.abs(g.route.line[0][0] - pt(t * 14, 0)[0]) < .0006, 'il part de ma position'); assert.ok((await p.evaluate(() => window.voix)).some(v => /quitté la route/.test(v)));
        if (SHOTS) { await p.screenshot({ path: SHOTS + '/recalcul.png' }); await p.evaluate(() => { document.querySelector('[data-tab=menu]')?.click(); }); await nap(500); await p.evaluate(() => document.getElementById('sources').scrollIntoView({ block: 'end' })); await nap(300); await p.screenshot({ path: SHOTS + '/menu.png' }); }
        const n = asked.length; const again = await drive(p, t * 14, 356, 1, 0, 25, () => asked.length > n); console.log('second écart :', again, 's'); assert.ok(again <= 16);
      })(),
      (async () => { // suiveur d'un groupe : son tracé à lui, celui du chef ne bouge pas
        const c = await phone('Chef'); await c.waitForFunction(() => document.getElementById('codeTop').textContent.length === 8, null, { timeout: 20_000 }); await c.evaluate(() => document.getElementById('create').click()); await c.waitForFunction(() => location.hash.length === 9);
        const code = await c.evaluate(() => location.hash.slice(1)), g = s.groups.get(code); g.members.get(g.lead).ws.emit('message', dest, false); await nap(1500);
        const f = await phone('Yanis', '#' + code); await f.locator('#join').first().click({ timeout: 15_000 }); await f.waitForFunction(() => document.getElementById('home').hidden, null, { timeout: 15_000 }); await nap(1500); const line = g.route.line;
        await drive(f, 0, 300, 0, 1, 3); await f.evaluate(() => { window.notes.length = 0; }); const t = await drive(f, 0, 342, 1, 0, 20, () => heard(f)); console.log('en groupe :', t, 's'); assert.ok(t <= 13, `trop long : ${t} s`); assert.equal(g.route.line, line); assert.equal(await heard(c), false);
      })(),
    ]);
    assert.deepEqual(bad, []);
  } finally { await b.close(); await s.close(); }
});
