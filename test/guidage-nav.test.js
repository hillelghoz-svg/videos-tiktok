// Dans un vrai navigateur (Playwright). Absent de la machine : test sauté.
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
let chromium; for (const at of [import.meta.url, () => execFileSync('npm', ['root', '-g']).toString().trim() + '/x']) try { chromium ??= createRequire(typeof at === 'string' ? at : at())('playwright').chromium; } catch {}
const PIX = process.env.CAPTURES; // dossier où garder les captures
const LINE = lon => [[lon, 48], [lon, 48.095], [2, 48.1]];
// Passage obligé entre le téléphone et le serveur, pour couper le réseau à volonté.
function relay(to) { const open = new Set(); let down = false; const s = net.createServer(c => { if (down) return c.destroy(); const u = net.connect(to, '127.0.0.1'); for (const x of [c, u]) { open.add(x); x.on('error', () => {}); x.on('close', () => { open.delete(x); c.destroy(); u.destroy(); }); } c.pipe(u); u.pipe(c); }); return new Promise(ok => s.listen(0, () => ok({ port: s.address().port, cut: on => { down = on; if (on) for (const x of open) x.destroy(); }, close: () => { s.close(); for (const x of open) x.destroy(); } }))); }
async function phone(b, port, name, at, hash = '', w = 390, h = 780, day = 'jour') {
  const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await c.newPage(); p.errors = []; p.on('pageerror', e => { p.errors.push(e.message); console.error(name, e.stack); });
  await p.route(u => u.hostname !== 'localhost', r => r.abort());
  await p.addInitScript(([name, at, day]) => { localStorage.setItem('accord', '1');
    if (!localStorage.prenom) Object.assign(localStorage, { prenom: name, couleurs: day, mainslibres: '0', voix: 'muet' });
    const now = Date.now; let skew = 0; Date.now = () => now() + skew; window.skip = ms => { skew += ms; }; // avance l'horloge
    window.at = at; const subs = new Map(); let n = 0; window.said = [];
    const fix = () => ({ coords: { latitude: window.at[1], longitude: window.at[0], speed: window.at[2] ?? 0, heading: window.at[3] ?? 0, accuracy: 5 } });
    window.move = (...a) => { window.at = a; for (const f of subs.values()) f(fix()); };
    Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(f) { subs.set(++n, f); setTimeout(() => f(fix())); return n; }, clearWatch: i => subs.delete(i), getCurrentPosition: f => f(fix()) } });
    setInterval(() => window.move(...window.at), 1000);
    addEventListener('DOMContentLoaded', () => { const a = document.getElementById('alert'); new MutationObserver(() => { if (!a.hidden) window.said.push(a.innerText.replace(/\s+/g, ' ')); }).observe(a, { childList: true, attributes: true }); });
  }, [name, at, day]);
  await p.goto(`http://localhost:${port}/${hash}`); return p;
}
const text = (p, id, r, ms = 15_000) => p.waitForFunction(([id, r]) => { const e = document.getElementById(id); return e && !e.hidden && new RegExp(r).test(e.textContent); }, [id, r], { timeout: ms });
const heard = (p, r, ms = 15_000) => p.waitForFunction(r => window.said.some(s => new RegExp(r).test(s)), r, { timeout: ms });
const shot = (p, n) => PIX && p.screenshot({ path: `${PIX}/${n}.png` });

test('guidage dans le navigateur : ancien tracé gardé, hors réseau, « On l’attend »', { skip: !chromium && 'Playwright absent', timeout: 110_000 }, async () => {
  let lon = 2; const asked = [];
  const geo = { search: async () => [], route: async (a, b) => { asked.push([a.lon, b.lat]); return { line: LINE(lon), metres: 11_100, seconds: 900, steps: [['d', 3000, 'Boulevard de la République'], ['fin', 11_100, '']] }; } };
  const s = await startServer({ base: null, geo }), net1 = await relay(s.port), b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const a = await phone(b, s.port, 'Ana', [2, 48.01, 15, 0]);
    const code = await enter(a);
    const c = await phone(b, net1.port, 'Bob', [2, 48.002, 15, 0], '#' + code, 360, 640); await c.click('#join');
    const g = s.groups.get(code); await a.waitForFunction(() => document.getElementById('online').textContent.startsWith('2/2'));
    g.members.get(g.lead).ws.emit('message', JSON.stringify({ t: 'dest', lat: 48.1, lon: 2, name: 'Le Col' }), false);
    for (const p of [a, c]) { await p.evaluate(() => document.querySelector('[data-tab=carte]').click()); await text(p, 'turnName', 'République'); }
    await a.waitForTimeout(600); await shot(a, 'route-390-jour'); await shot(c, 'route-360-jour');
    // Le chef quitte la route : nouveau tracé loin de Bob, qui garde son virage sans rien demander.
    lon = 2.01; g.again = true; asked.length = 0; await a.evaluate(() => window.move(2.01, 48.012, 15, 0)); g.planned = 0;
    await text(a, 'turnFar', '^1,[678] km'); assert.equal(asked.length, 1);
    await text(c, 'turnFar', '^2,8 km'); assert.equal(await c.evaluate(() => document.getElementById('turn').hidden), false);
    // Réseau coupé : le guidage de Bob avance, Ana devient « hors ligne ».
    net1.cut(true); await c.evaluate(() => window.move(2, 48.02, 20, 0)); await text(c, 'turnFar', '^780 m'); await text(c, 'warn', 'Ton guidage continue'); await c.evaluate(() => window.skip(31_000));
    await c.waitForFunction(() => /vu il y a|hors ligne/.test(document.getElementById('strip').textContent), null, { timeout: 45_000 }); await shot(c, 'hors-reseau-360');
    net1.cut(false); await c.waitForFunction(() => document.getElementById('warn').hidden, null, { timeout: 25_000 });
    // Bob part ailleurs : une seule alerte chez Ana, avec « On l'attend » ; Bob reçoit le mot.
    asked.length = 0; lon = 2.04; await c.evaluate(() => { window.said.length = 0; window.move(2.04, 48.02, 15, 0); });
    await heard(a, 'Bob a (décroché|pris une autre route)', 25_000); await shot(a, 'alerte-390'); await a.evaluate(() => [...document.querySelectorAll('#alert button')].find(b => /attend/.test(b.textContent)).click());
    await heard(c, 'Le groupe t’attend'); await shot(c, 'attend-360');
    await c.waitForFunction(() => !document.getElementById('turn').hidden, null, { timeout: 30_000 }); assert.equal(asked.length, 1); assert.equal(asked[0][1], 48.1, 'vers la destination, pas vers le chef');
    assert.equal(await a.evaluate(() => new Set(window.said.filter(s => /^Bob a (décroché|pris)/.test(s))).size), 1, 'une seule alerte');
    await c.click('#waitMe'); await heard(a, 'Attendez-moi'); assert.deepEqual([...a.errors, ...c.errors], []);
  } finally { await b.close(); net1.close(); await s.close(); }
});
// Du mode seul au groupe. À adapter si l'entrée dans l'application change.
async function enter(p) {
  await p.waitForFunction(() => document.getElementById('codeTop').textContent.length === 8); await p.evaluate(() => document.getElementById('create').click());
  await p.waitForFunction(() => location.hash.length === 9); return p.evaluate(() => location.hash.slice(1));
}
