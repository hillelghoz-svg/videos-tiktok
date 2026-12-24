// Essai du micro et « Ça glisse » dans un vrai navigateur (micro factice). Sans Playwright sur la machine, ces essais sont sautés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
let chromium; try { chromium = createRequire(import.meta.url)(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/playwright').chromium; } catch {}
const SHOTS = process.env.CAPTURES;
async function open(b, port, name, o = {}, init) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, geolocation: { latitude: 43, longitude: 7 }, permissions: ['geolocation', 'microphone'], locale: 'fr-FR', serviceWorkers: 'block', ...o });
  await c.route(u => u.hostname !== 'localhost', r => r.abort());
  await c.addInitScript(n => { if (!localStorage.getItem('prenom')) { localStorage.setItem('prenom', n); localStorage.setItem('mainslibres', '0'); localStorage.setItem('accord', '1'); } }, name); if (init) await c.addInitScript(init);
  const p = await c.newPage(); p.setDefaultTimeout(12_000); p.bad = []; p.on('pageerror', e => p.bad.push(e.message));
  p.tap = q => p.locator(q).evaluate(e => e.click()); p.has = (q, t, timeout = 12_000) => p.waitForFunction(([q, t]) => document.querySelector(q)?.textContent.includes(t), [q, t], { timeout });
  p.shot = async n => { if (SHOTS) for (const [w, h] of [[390, 844], [360, 640]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(400); await p.screenshot({ path: `${SHOTS}/${n}-${w}.png` }); } };
  return p;
}
const skip = !chromium && 'Playwright absent', ARGS = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'];
test('micro : nom, réécoute, choix gardé, rien d’envoyé ; danger « Ça glisse »', { skip, timeout: 100_000 }, async () => {
  const s = await startServer({ base: null }), b = await chromium.launch({ args: ARGS });
  try {
    const a = await open(b, s.port, 'Ana', {}, () => {
      window.asked = []; window.bytes = 0; window.live = []; const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async o => { asked.push(o.audio.deviceId?.ideal ?? null); const m = await g(o); live.push(m); return m; };
      const send = WebSocket.prototype.send; WebSocket.prototype.send = function (d) { if (typeof d !== 'string') bytes++; return send.call(this, d); };
    });
    await a.goto(`http://localhost:${s.port}/`); await a.waitForSelector('#drive:not([hidden])').catch(e => { throw new Error(a.bad.join() || e.message); }); await a.waitForFunction(() => document.getElementById('codeTop').textContent.length === 8); await a.tap('[data-tab=convoi]'); await a.tap('#create'); await a.waitForFunction(() => location.hash.length === 9);
    await a.tap('[data-tab=menu]'); await a.tap('#p-menu details:has(#micro) summary'); await a.locator('#micTry').scrollIntoViewIfNeeded(); await a.click('#micTry');
    await a.has('#micNote', 'Parle'); await a.has('#micNote', 'Micro utilisé'); await a.locator('#micNote').scrollIntoViewIfNeeded(); await a.shot('micro');
    assert.equal(await a.evaluate(() => live[0].getTracks()[0].readyState), 'ended'); assert.equal(await a.evaluate(() => bytes), 0);
    const n = await a.locator('#micList button').count(); assert.ok(n > 2, `micros : ${n}`); await a.waitForTimeout(5200);
    await a.click('#micList button:nth-child(3)'); const id = await a.evaluate(() => localStorage.getItem('micro')); assert.ok(id); await a.click('#micTry'); await a.has('#micNote', 'Parle'); assert.deepEqual(await a.evaluate(() => asked), [null, id]);
    await a.has('#micNote', 'Micro utilisé'); await a.waitForTimeout(5200);
    await a.tap('[data-tab=convoi]'); await a.tap('#partyJoin'); await a.has('#partyMic', 'Ouvert'); assert.equal(await a.evaluate(() => asked.at(-1)), id); await a.click('[data-tab=menu]'); await a.tap('#micTry'); await a.has('#micNote', 'salon vocal'); await a.tap('#partyLeave');
    // Danger : le sixième, signalé puis annoncé à un ami
    await a.tap('[data-tab=carte]'); await a.waitForTimeout(300); const B = await open(b, s.port, 'Bob', { geolocation: { latitude: 43.004, longitude: 7 } }); await B.goto(a.url());
    await B.click('#join'); await a.has('#online', '2/2');
    await a.evaluate(() => document.getElementById('kinds').closest('dialog').showModal()); await a.shot('dangers'); assert.equal(await a.locator('#kinds button').count(), 6);
    await a.click('#kinds button:nth-child(6)'); await B.has('#alert', 'Ça glisse'); await B.shot('glisse'); assert.deepEqual([...a.bad, ...B.bad], []);
  } finally { await b.close(); s.close(); }
});
test('serre-file à l’écran : nommé sur la fiche, suivi dans la bande, une alerte si quelqu’un est derrière lui', { skip, timeout: 110_000 }, async () => {
  const lon = km => 7 + km * 1000 / (111195 * Math.cos(43 * Math.PI / 180)); // GPS factice, un point par seconde : celui de Chromium se tait parfois après un déplacement
  const gps = `window.lon = 7; { const subs = new Map(), fix = () => ({ coords: { latitude: 43, longitude: window.lon, accuracy: 8, speed: 0, heading: null }, timestamp: Date.now() }); let n = 0; Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(f) { subs.set(++n, f); setTimeout(() => f(fix())); return n; }, clearWatch: i => subs.delete(i), getCurrentPosition: f => f(fix()) } }); setInterval(() => { for (const f of subs.values()) f(fix()); }, 1000); }`;
  const geo = { search: async () => [], route: async () => ({ line: [[7, 43], [7.1, 43], [7.2, 43]], metres: 16_260, seconds: 900, steps: [['fin', 16_260, '']] }) };
  const s = await startServer({ base: null, geo }), b = await chromium.launch({ args: ARGS });
  try {
    const a = await open(b, s.port, 'Ana', {}, gps + `window.lon = ${lon(2)};`); await a.goto(`http://localhost:${s.port}/`); await a.waitForSelector('#drive:not([hidden])'); await a.waitForFunction(() => document.getElementById('codeTop').textContent.length === 8); await a.tap('[data-tab=convoi]'); await a.tap('#create'); await a.waitForFunction(() => location.hash.length === 9);
    const join = async (n, km) => { const p = await open(b, s.port, n, { viewport: { width: 360, height: 640 } }, gps + `window.lon = ${lon(km)};`); await p.goto(a.url()); await p.click('#join'); return p; }, m = await join('Max', 1.3), c = await join('Sam', 1.6);
    await a.has('#online', '3/3'); const g = [...s.groups.values()].find(g => g.members.size === 3), who = n => [...g.members.values()].find(p => p.name === n); who('Ana').ws.emit('message', JSON.stringify({ t: 'dest', lat: 43, lon: 7.2, name: 'Le Col' }), false);
    await a.locator('#list li .who').filter({ hasText: 'Max' }).first().click(); await a.waitForSelector('#roleTail'); await a.shot('role'); await a.click('#roleTail'); await a.waitForSelector('#roleTail[aria-pressed=true]'); await a.tap('#person .x');
    await m.has('#alert', 'Tu fermes la route'); await m.shot('tu-fermes'); await a.has('#list', 'serre-file'); await a.has('#list', 'personne derrière'); await a.shot('liste');
    await a.tap('[data-tab=carte]'); await a.has('#strip li:first-child', 'Max 700 m, ferme'); await a.shot('bande');
    await c.has('#strip', 'Max 300 m, arrive', 35_000); await c.shot('attend'); // arrêté depuis vingt secondes, devant lui
    await c.evaluate(x => { window.lon = x; }, lon(1.05)); await Promise.all([a.has('#alert', 'Sam est derrière Max', 40_000), m.has('#alert', 'Sam est derrière toi', 40_000)]);
    await a.shot('derriere'); await c.has('#strip', 'Max est passé'); assert.ok(!(await c.locator('#alert').textContent()).includes('derrière'));
    assert.equal(g.tail, who('Max').id); assert.deepEqual([...a.bad, ...m.bad, ...c.bad], []);
  } finally { await b.close(); s.close(); }
});
