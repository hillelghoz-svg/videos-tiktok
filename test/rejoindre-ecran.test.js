// Rejoindre un groupe qui a déjà une adresse : la route va vers cette adresse, pas vers le chef. Et le tracé s'efface derrière la voiture. Playwright absent de la machine : test sauté.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
let chromium; try { chromium = createRequire(import.meta.url)(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/playwright').chromium; } catch {}
const M = 111195, K = Math.cos(48 * Math.PI / 180), pt = (x, y) => [+(2 + x / M / K).toFixed(6), +(48 + y / M).toFixed(6)], nap = ms => new Promise(r => setTimeout(r, ms)), SHOTS = process.env.CAPTURES;
test('rejoindre de loin : ma route va vers l’adresse du groupe, et disparaît derrière moi', { skip: !chromium && 'Playwright absent', timeout: 110_000 }, async () => {
  const END = pt(0, 9000), HOME = [6000, 0], asked = [];
  const geo = { search: async () => [], route: async (p, to) => { asked.push([p, to]); return { line: [[p.lon, p.lat], [p.lon, to.lat], [to.lon, to.lat]], metres: 9000, seconds: 600 + asked.length, steps: [['g', 8000, 'Rue du But'], ['fin', 9000, '']] }; } };
  const s = await startServer({ base: null, geo }), b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), bad = [];
  const phone = async (name, hash, start) => {
    const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })).newPage(); p.on('pageerror', e => { console.log('page', e.message); bad.push(e.message); });
    await p.route(u => u.hostname !== 'localhost' || /voix\//.test(u.pathname), r => r.abort());
    await p.addInitScript(([at, name]) => {
      Object.assign(localStorage, { accord: '1', prenom: name, mainslibres: '0', voix: 'tout' }); window.voix = []; window.notes = []; speechSynthesis.speak = u => { if (u.text) window.voix.push(u.text); };
      const make = AudioContext.prototype.createOscillator; AudioContext.prototype.createOscillator = function () { const o = make.call(this), go = o.start; o.start = function (t) { window.notes.push(Math.round(o.frequency.value)); return go.call(o, t); }; return o; };
      window.at = at; const subs = new Map(); let n = 0; const fix = () => ({ coords: { longitude: window.at[0], latitude: window.at[1], speed: window.at[2], heading: window.at[3], accuracy: 6 }, timestamp: Date.now() });
      window.move = (...a) => { window.at = a; if (a[0] != null) for (const f of subs.values()) f(fix()); };
      Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(f) { subs.set(++n, f); setTimeout(() => window.at[0] != null && f(fix())); return n; }, clearWatch: i => subs.delete(i), getCurrentPosition: f => f(fix()) } }); setInterval(() => window.move(...window.at), 1000);
      const put = () => { const P = window.maplibregl?.GeoJSONSource?.prototype; if (!P || P.vu) return; P.vu = true; const f = P.setData; window.lignes = {}; P.setData = function (d) { if (d?.features) window.lignes[this.id] = d.features[0]?.geometry.coordinates ?? []; return f.call(this, d); }; }; addEventListener('carte', put); setInterval(put, 20);
    }, [start, name]);
    await p.goto(`http://localhost:${s.port}/${hash}`); return p;
  };
  // Une position par seconde, à vitesse réelle : `(x, y)` avance de 14 m par seconde vers l'est ou vers le nord.
  const drive = async (p, x, y, dx, dy, secs, stop) => { for (let i = 1; i <= secs; i++) { x += dx * 14; y += dy * 14; await p.evaluate(a => window.move(...a), [...pt(x, y), 14, dx ? 90 : 0]); await nap(1000); if (await stop?.()) return i; } return Infinity; };
  const dest = JSON.stringify({ t: 'dest', lat: END[1], lon: END[0], name: 'Plage' });
  const near = (a, b, m) => Math.hypot((a[0] - b[0]) * M * K, (a[1] - b[1]) * M) < m, drawn = p => p.evaluate(() => [...(window.lignes?.n ?? []), ...(window.lignes?.r ?? [])]);
  const group = async (start, tag) => {
    const c = await phone('Chef' + tag, '', start); await c.waitForFunction(() => document.getElementById('codeTop').textContent.length === 8, null, { timeout: 20_000 }).catch(() => {}); await c.evaluate(() => document.getElementById('create').click()); await c.waitForFunction(() => location.hash.length === 9);
    const code = await c.evaluate(() => location.hash.slice(1)), g = s.groups.get(code); g.members.get(g.lead).ws.emit('message', dest, false); await nap(1200);
    const f = await phone('Yanis' + tag, '#' + code, [...pt(...HOME), 0, 0]); await f.locator('#join').first().click({ timeout: 15_000 }); await f.waitForFunction(() => document.getElementById('home').hidden, null, { timeout: 15_000 }); return { c, f, g };
  };
  const mine = async f => { for (let i = 0; i < 60; i++) { const l = await drawn(f); if (l.length && near(l[0], pt(...HOME), 60) && near(l.at(-1), END, 60)) return l; await nap(250); } throw new Error('pas de route à moi vers l’adresse : ' + JSON.stringify(await drawn(f))); };
  try {
    await Promise.all([
      (async () => { // le chef a sa route ; à l'arrêt chez moi, j'ai la mienne
        const { f, g } = await group([...pt(0, 0), 0, 0], 'A'); await mine(f); assert.ok(g.route, 'le chef garde son tracé'); assert.ok(near([g.route.line[0][0], g.route.line[0][1]], pt(0, 0), 60));
        await f.waitForFunction(() => !document.getElementById('turn').hidden && /Rue du But/.test(document.getElementById('turnSay').textContent), null, { timeout: 5000 });
        if (SHOTS) await f.screenshot({ path: SHOTS + '/rejoint.png' });
        let y = 0; for (let i = 0; i < 12; i++) { y += 30; await f.evaluate(a => window.move(...a), [...pt(HOME[0], y), 30, 0]); await nap(1000); }
        await nap(1200); const l = await drawn(f); assert.ok(near(l[0], pt(HOME[0], y), 25), `la ligne commence à ma voiture : ${JSON.stringify(l[0])} / ${pt(HOME[0], y)}`); assert.ok(near(l.at(-1), END, 60)); assert.ok(asked.every(([p]) => near([p.lon, p.lat], pt(...HOME), 5) || near([p.lon, p.lat], pt(0, 0), 5)), 'aucun nouveau calcul en route');
        const label = await f.evaluate(() => { const b = document.getElementById('backHome'); return b.hidden ? '' : b.textContent; }); console.log('bouton :', label); assert.doesNotMatch(label, /Me ramener/);
        if (SHOTS) await f.screenshot({ path: SHOTS + '/derriere.png' });
      })(),
      (async () => { // chef sans position : aucun tracé de groupe, j'ai quand même ma route
        const { f, g } = await group([null, null, 0, 0], 'B'); await mine(f); assert.equal(g.route, null);
      })(),
    ]);
    assert.deepEqual(bad, []);
  } finally { await b.close(); await s.close(); }
});
