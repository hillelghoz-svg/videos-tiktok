// Dans un vrai navigateur (Playwright). Absent de la machine : test sauté.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
let chromium; try { chromium = createRequire(import.meta.url)(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/playwright').chromium; } catch {}
const M = 111195, K = Math.cos(48 * Math.PI / 180), pt = (x, y) => [+(2 + x / M / K).toFixed(6), +(48 + y / M).toFixed(6)], nap = ms => new Promise(r => setTimeout(r, ms)), SHOTS = process.env.CAPTURES;
const opts = { skip: !chromium && 'Playwright absent', timeout: 110_000 };
async function open(geo) {
  const s = await startServer({ base: null, geo }), b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), bad = [];
  const p = await (await b.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })).newPage(); p.on('pageerror', e => bad.push(e.message));
  await p.route(u => u.hostname !== 'localhost' || /voix\//.test(u.pathname), r => r.abort());
  await p.addInitScript(at => {
    Object.assign(localStorage, { accord: '1', prenom: 'Ana', mainslibres: '0', voix: 'tout' }); window.voix = []; speechSynthesis.speak = u => { if (u.text) window.voix.push(u.text); };
    const now = Date.now; let skew = 0; Date.now = () => now() + skew; window.skip = ms => { skew += ms; }; window.at = at; const subs = new Map(); let n = 0;
    const fix = () => ({ coords: { longitude: window.at[0], latitude: window.at[1], speed: window.at[2], heading: window.at[3], accuracy: 5 } }); window.move = (...a) => { window.at = a; for (const f of subs.values()) f(fix()); };
    Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(f) { subs.set(++n, f); setTimeout(() => f(fix())); return n; }, clearWatch: i => subs.delete(i), getCurrentPosition: f => f(fix()) } }); setInterval(() => window.move(...window.at), 1000);
  }, [...pt(0, 300), 0, 0]);
  await p.goto(`http://localhost:${s.port}/`); await p.waitForFunction(() => document.getElementById('codeTop').textContent.length === 8, null, { timeout: 20_000 });
  const g = () => [...s.groups.values()].at(-1), ws = () => g().members.get(g().lead).ws, until = (f, a) => p.waitForFunction(f, a, { timeout: 15_000 });
  const go = async (x, y, dx, dy, n, v = 10) => { for (let i = 0; i < n; i++) { x += dx * v; y += dy * v; await p.evaluate(([at, h, v]) => { window.skip(900); window.move(...at, v, h); }, [pt(x, y), dx > 0 ? 90 : dx < 0 ? 270 : dy > 0 ? 0 : 180, v]); await nap(60); } return [x, y]; };
  return { s, p, g, ws, until, go, say: m => ws().emit('message', JSON.stringify(m), false), bad, close: async () => { await b.close(); await s.close(); } };
}
test('deux arrêts votés de suite : la vraie destination attend toujours ; en groupe, reparti du but : pas de retour forcé', opts, async () => {
  const geo = { search: async q => [{ name: /caf/.test(q) ? 'Café B' : 'Station A', where: 'ici', lat: pt(0, /caf/.test(q) ? 4000 : 3000)[1], lon: 2 }], route: async (a, b) => ({ line: [[a.lon, a.lat], [b.lon, b.lat]], metres: 6000, seconds: 400, steps: [['fin', 6000, '']] }) }, o = await open(geo), { p, g, ws, until, go, say } = o;
  try {
    await p.evaluate(() => document.getElementById('create').click()); await until(() => location.hash.length === 9); await p.evaluate(() => document.querySelector('[data-tab=carte]').click()); say({ t: 'dest', lat: pt(0, 9000)[1], lon: 2, name: 'Paris' }); await nap(1500);
    for (const [k, n] of [['essence', 'Station A'], ['cafe', 'Café B']]) { ws().send(JSON.stringify({ t: 'voted', ok: true, k, yes: 2, no: 0 })); await until(n => document.getElementById('haltList').textContent.includes(n), n); await p.evaluate(() => document.querySelector('#haltList button').click()); await nap(1500); assert.equal(g().dest.name, n); }
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.suite)?.dest?.name), 'Paris'); await p.evaluate(a => window.move(...a), [...pt(0, 3990), 0, 0]); await until(() => /Repartir vers Paris/.test(document.getElementById('onward').textContent) && !document.getElementById('onward').hidden);
    await p.evaluate(() => document.getElementById('onward').click()); await until(() => localStorage.suite === '' || localStorage.suite === 'null'); say({ t: 'dest', lat: pt(0, 4100)[1], lon: 2, name: 'Lac' }); for (let i = 0; i < 90 && !g().route; i++) await nap(100); await nap(700);
    await p.evaluate(a => window.move(...a), [...pt(0, 4095), 0, 0]); await until(() => window.voix.some(t => /Tu es arrivé, Lac/.test(t))); await p.evaluate(() => { window.skip(200_000); window.voix.length = 0; });
    const line = g().route, at = await go(0, 4100, 1, 0, 45); await until(() => /Trajet terminé/.test(document.getElementById('alert').textContent)); if (SHOTS) await p.screenshot({ path: SHOTS + '/repartir.png' });
    assert.equal(g().route, line, 'pas de recalcul'); assert.ok(!(await p.evaluate(() => window.voix)).some(t => /quitté la route|Tourne/.test(t))); assert.equal(g().dest.name, 'Lac', 'le but reste pour les autres');
    await p.evaluate(() => [...document.querySelectorAll('#alert button')].find(b => /Y retourner/.test(b.textContent)).click()); await go(...at, 1, 0, 30); await until(() => window.voix.some(t => /quitté la route/.test(t))); assert.deepEqual(o.bad, []);
  } finally { await o.close(); }
});
test('annonce couverte par un ami : redite ensuite ; voies sous le virage ; tracé de secours annoncé', opts, async () => {
  let spare = false; const L = [['s', 0], ['s', 0], ['s', 0], ['d', 1], ['d', 1]], geo = { search: async () => [], route: async () => (spare ? { line: [pt(0, 0), pt(0, 9000)], metres: 9000, seconds: 500, steps: [['fin', 9000, '']], secours: true } : { line: [pt(0, 0), pt(0, 1500), pt(900, 1500)], metres: 2400, seconds: 300, steps: [['d', 1500, 'Sortie 50, Nice-Centre, Nice-Ouest', 0, L], ['fin', 2400, '']] }) }, o = await open(geo), { p, ws, until, go, say } = o;
  try {
    say({ t: 'dest', lat: pt(900, 1500)[1], lon: pt(900, 1500)[0], name: 'Plage' }); await until(() => /Nice/.test(document.getElementById('turnName').textContent)); await go(0, 300, 0, 1, 15); assert.equal(await p.locator('#lanes').isVisible(), false, 'trop loin : rien'); await p.evaluate(() => { window.voix.length = 0; });
    ws().send(JSON.stringify({ t: 'talk', on: [['ami', 0]] })); await nap(200); let at = await go(0, 1240, 0, 1, 5); assert.ok(!(await p.evaluate(() => window.voix)).some(t => /droite/.test(t))); ws().send(JSON.stringify({ t: 'talk', on: [] })); await nap(200); at = await go(...at, 0, 1, 3); await until(() => window.voix.some(t => /^Dans \d+ (m|mètres), tourne à droite/.test(t)));
    assert.equal(await p.locator('#lanes .i').count(), 5); assert.equal(await p.locator('#lanes .ok').count(), 2);
    for (const [w, h] of [[360, 640], [390, 844], [780, 360]]) { await p.setViewportSize({ width: w, height: h }); await nap(500); const box = await p.locator('#lanes').boundingBox(); assert.ok(box && box.x >= 0 && box.x + box.width <= w, `${w}`); if (SHOTS) for (const c of ['day', '']) { await p.evaluate(c => document.getElementById('map').classList.toggle('day', !!c), c); await p.screenshot({ path: `${SHOTS}/voies-${w}${c}.png` }); } }
    spare = true; for (let i = 0; i < 8 && o.g().dest.name !== 'Lyon'; i++) { await nap(1000); say({ t: 'dest', lat: pt(0, 9000)[1], lon: 2, name: 'Lyon' }); } await until(() => window.voix.some(t => /Itinéraire de secours/.test(t))); await until(() => document.getElementById('lanes').hidden); if (SHOTS) { await p.setViewportSize({ width: 360, height: 640 }); await nap(400); await p.screenshot({ path: SHOTS + '/secours.png' }); } assert.deepEqual(o.bad, []);
  } finally { await o.close(); }
});
