// Micro et talkie dans un vrai navigateur (micro factice). Sans Playwright sur la machine, ces essais sont sautés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
let chromium; try { chromium = createRequire(import.meta.url)(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/playwright').chromium; } catch {}
const SHOTS = process.env.CAPTURES;
test('son à l’écran : fin de phrase du talkie, micro rouvert après un appel', { skip: !chromium && 'Playwright absent', timeout: 80_000 }, async () => {
  const s = await startServer({ base: null }), b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] }), bad = [];
  const shot = async n => { if (SHOTS) for (const [w, h] of [[390, 844], [360, 640]]) { await a.setViewportSize({ width: w, height: h }); await a.waitForTimeout(300); await a.screenshot({ path: `${SHOTS}/${n}-${w}.png` }); } };
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, geolocation: { latitude: 43.7, longitude: 7.26 }, permissions: ['geolocation', 'microphone'], locale: 'fr-FR', serviceWorkers: 'block' });
  await c.route(u => u.hostname !== 'localhost', r => r.abort());
  await c.addInitScript(() => {
    localStorage.setItem('prenom', 'Ana'); localStorage.setItem('mainslibres', '0'); localStorage.setItem('accord', '1');
    const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.mics = []; window.log = []; window.refuse = false;
    navigator.mediaDevices.getUserMedia = async o => { if (refuse) throw new DOMException('occupé', 'NotReadableError'); const m = await g(o); mics.push(m); return m; };
    const send = WebSocket.prototype.send; WebSocket.prototype.send = function (d) { log.push([performance.now(), typeof d === 'string' ? d : d.byteLength]); return send.call(this, d); };
  });
  const a = await c.newPage(); a.setDefaultTimeout(12_000); a.on('pageerror', e => bad.push(e.message));
  const tap = q => a.locator(q).evaluate(e => e.click()), mic = t => a.waitForFunction(t => document.querySelector('#partyMic').textContent === t, t);
  try {
    await a.goto(`http://localhost:${s.port}/`); await a.waitForSelector('#drive:not([hidden])'); await tap('[data-tab=convoi]'); await tap('#create'); await a.waitForFunction(() => location.hash.length === 9);
    await tap('[data-tab=carte]'); const g = [...s.groups.values()].find(g => '#' + g.code === new URL(a.url()).hash), me = () => [...g.members.values()][0];
    // Talkie : le son part encore 0,2 s après le relâchement, puis la parole est rendue
    const box = await a.locator('#talk').boundingBox(); await a.mouse.move(box.x + 20, box.y + 20); await a.mouse.down(); await a.waitForFunction(() => log.filter(x => typeof x[1] === 'number').length > 4);
    const up = await a.evaluate(() => performance.now()); await a.mouse.up(); await a.waitForFunction(() => log.some(x => x[1] === '{"t":"talk","on":false}'));
    const off = await a.evaluate(() => log.find(x => x[1] === '{"t":"talk","on":false}')[0]); assert.ok(off - up >= 180 && off - up < 900, `rendue après ${off - up}`);
    assert.ok(await a.evaluate(up => log.some(x => typeof x[1] === 'number' && x[0] > up + 40), up)); assert.equal(await a.evaluate(() => mics.at(-1).getTracks()[0].readyState), 'ended');
    // Salon : micro coupé par un appel, puis rouvert tout seul
    await tap('#partyJoin'); await mic('Ouvert'); await a.waitForFunction(() => mics.length === 2); await a.waitForTimeout(300); await shot('ouvert');
    await a.evaluate(() => { refuse = true; mics.at(-1).getTracks()[0].stop(); }); await mic('Coupé'); await a.waitForTimeout(100); assert.equal(me().salon.mic, false); await shot('coupe');
    await a.evaluate(() => { refuse = false; }); await mic('Ouvert'); await a.waitForTimeout(100); assert.equal(me().salon.mic, true);
    // Il ne revient pas : on le dit, et on n'essaie plus sans la personne
    await a.evaluate(() => { refuse = true; mics.at(-1).getTracks()[0].stop(); }); await a.getByText('touche Micro pour le rouvrir').waitFor({ timeout: 20_000 }); await shot('perdu');
    await a.evaluate(() => { refuse = false; }); const n = await a.evaluate(() => mics.length); await a.waitForTimeout(1600); assert.equal(await a.evaluate(() => mics.length), n); await mic('Coupé');
    await tap('#partyMic'); await mic('Ouvert'); assert.deepEqual(bad, []);
  } finally { await b.close(); s.close(); }
});
