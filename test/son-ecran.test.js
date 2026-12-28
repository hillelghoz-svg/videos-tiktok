// Micro et talkie dans un vrai navigateur (micro factice). Sans Playwright sur la machine, ces essais sont sautés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
let chromium; try { chromium = createRequire(import.meta.url)(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/playwright').chromium; } catch {}
const SHOTS = process.env.CAPTURES;
test('son à l’écran : fin de phrase du talkie, micro rouvert après un appel', { skip: !chromium && 'Playwright absent', timeout: 110_000 }, async () => {
  const s = await startServer({ base: null }), b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] }), bad = [];
  const shot = async n => { if (SHOTS) for (const [w, h] of [[390, 844], [360, 640]]) { await a.setViewportSize({ width: w, height: h }); await a.waitForTimeout(300); await a.screenshot({ path: `${SHOTS}/${n}-${w}.png` }); } };
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, geolocation: { latitude: 43.7, longitude: 7.26 }, permissions: ['geolocation', 'microphone'], locale: 'fr-FR', serviceWorkers: 'block' });
  await c.route(u => u.hostname !== 'localhost', r => r.abort());
  await c.addInitScript(() => {
    localStorage.setItem('prenom', 'Ana'); localStorage.setItem('mainslibres', '0'); localStorage.setItem('accord', '1');
    const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.mics = []; window.log = []; window.refuse = false; window.hollow = null; window.jump = 0; const now = performance.now.bind(performance); performance.now = () => now() + jump;
    navigator.mediaDevices.getUserMedia = async o => { if (refuse) throw new DOMException('occupé', 'NotReadableError'); const m = hollow?.clone() ?? await g(o); mics.push(m); return m; };
    const send = WebSocket.prototype.send; WebSocket.prototype.send = function (d) { log.push([performance.now(), typeof d === 'string' ? d : d.byteLength]); return send.call(this, d); };
  });
  const a = await c.newPage(); a.setDefaultTimeout(12_000); a.on('pageerror', e => bad.push(e.message));
  const tap = q => a.locator(q).evaluate(e => e.click()), mic = t => a.waitForFunction(t => document.querySelector('#partyMic').textContent === t, t);
  try {
    await a.goto(`http://localhost:${s.port}/`); await a.waitForSelector('#drive:not([hidden])'); await a.waitForFunction(() => document.querySelector('#clock').textContent); assert.equal(await a.isVisible('#talk'), false, 'seul : pas de micro, personne n’écoute'); await tap('#talk'); await a.getByText('Tu roules seul').waitFor({ state: 'attached' }); assert.equal(await a.evaluate(() => mics.length), 0, 'seul : le micro ne s’ouvre pas'); await shot('seul'); await tap('[data-tab=convoi]'); await tap('#create'); await a.waitForFunction(() => location.hash.length === 9);
    await tap('[data-tab=carte]'); const g = [...s.groups.values()].find(g => '#' + g.code === new URL(a.url()).hash), me = () => [...g.members.values()][0];
    // Talkie : le son part encore 0,2 s après le relâchement, puis la parole est rendue
    const box = await a.locator('#talk').boundingBox(); await a.mouse.move(box.x + 20, box.y + 20); await a.mouse.down(); await a.waitForFunction(() => log.filter(x => typeof x[1] === 'number').length > 4);
    const up = await a.evaluate(() => performance.now()); await a.mouse.up(); await a.waitForFunction(() => log.some(x => x[1] === '{"t":"talk","on":false}'));
    const off = await a.evaluate(() => log.find(x => x[1] === '{"t":"talk","on":false}')[0]); assert.ok(off - up >= 180 && off - up < 900, `rendue après ${off - up}`);
    assert.ok(await a.evaluate(up => log.some(x => typeof x[1] === 'number' && x[0] > up + 40), up)); assert.equal(await a.evaluate(() => mics.at(-1).getTracks()[0].readyState), 'ended');
    // Tenir puis relâcher ne verrouille jamais ; toucher garde le micro ouvert, sans le refermer entre-temps
    const talking = t => a.waitForFunction(t => document.querySelector('#talk span').textContent === t, t), quick = async () => { await a.mouse.down(); await a.mouse.up(); }, told = on => a.evaluate(on => log.filter(x => x[1] === `{"t":"talk","on":${on}}`).length, on);
    assert.equal(await a.locator('#partyMic').isVisible(), false); await a.evaluate(() => document.querySelector('#talk').addEventListener('pointerup', () => { const e = new MouseEvent('click', { bubbles: true, detail: 1 }); window.late = new Promise(ok => setTimeout(() => { document.querySelector('#partyMic').dispatchEvent(e); ok(); }, 1000)); }, { once: true })); // téléphone lent : le clic de l'appui arrive une seconde après, sur le bouton qui a pris la place
    await quick(); await mic('Ouvert'); await a.evaluate(() => late); await mic('Ouvert'); assert.equal(await told(false), 1, 'un seul appui ne coupe pas ce qu’il vient d’ouvrir'); await a.getByText('touche le micro pour couper').waitFor(); await a.waitForFunction(() => log.filter(x => x[1] === '{"t":"talk","on":true}').length === 2); assert.equal(me().salon.mic, true); assert.equal(await a.evaluate(() => mics.length), 2, 'un seul micro demandé'); await shot('verrouille');
    assert.ok(g.talkers.has(me().id));
    const from = await a.evaluate(() => log.length); await a.waitForFunction(n => log.slice(n).filter(x => typeof x[1] === 'number').length > 3, from); // le micro factice bipe : la voix part toujours
    await a.waitForTimeout(500); const pm = await a.locator('#partyMic').boundingBox(); await a.mouse.move(pm.x + 20, pm.y + 20); await quick(); await mic('Coupé'); await a.waitForFunction(() => mics.at(-1).getTracks()[0].readyState === 'ended'); assert.equal(await told(false), 2); await tap('#partyQuit'); await a.locator('#talk').waitFor(); for (let i = 0; i < 60 && me().salon; i++) await a.waitForTimeout(50); assert.equal(me().salon, null);
    // Silence de 4 s : la parole au groupe s'arrête, on reste au salon micro ouvert
    await a.evaluate(() => { const c = new AudioContext(); hollow = c.createMediaStreamDestination().stream; }); await a.waitForTimeout(800); await tap('#talk'); await mic('Ouvert'); await a.getByText('Personne au salon pour l’instant').waitFor(); await mic('Ouvert'); assert.equal(g.talkers.size, 0);
    // Micro oublié ouvert : 90 s sans une voix, il se coupe ; on reste au salon à écouter
    await a.evaluate(() => { jump = 75_000; }); await a.waitForTimeout(900); await mic('Ouvert'); await a.evaluate(() => { jump = 95_000; }); await mic('Coupé'); await a.getByText('plus personne ne parlait').waitFor(); for (let i = 0; i < 60 && me().salon?.mic !== false; i++) await a.waitForTimeout(50); assert.equal(me().salon.mic, false); await tap('#partyQuit'); await a.evaluate(() => { hollow = null; });
    // Tenir : l'écran explique le geste, et rien ne reste ouvert au relâchement
    await a.waitForTimeout(800); await a.locator('#talk').waitFor(); { const t = await a.locator('#talk').boundingBox(); await a.mouse.move(t.x + 20, t.y + 20); } await a.mouse.down(); await a.getByText('Lâche pour couper').waitFor(); await a.waitForTimeout(500); await shot('tenir'); await a.mouse.up(); await a.locator('#talking').waitFor({ state: 'hidden' }); await talking('Parler'); assert.equal(await a.locator('#partyMic').isVisible(), false); assert.equal(me().salon, null);
    await a.evaluate(() => { mics.length = 3; });
    await a.evaluate(() => { hollow = null; });
    // Salon : micro coupé par un appel, puis rouvert tout seul
    await tap('#partyJoin'); await mic('Ouvert'); await a.waitForFunction(n => mics.length === n, 4); await a.waitForTimeout(300); await shot('ouvert');
    await a.evaluate(() => { refuse = true; mics.at(-1).getTracks()[0].stop(); }); await mic('Coupé'); await a.waitForTimeout(100); assert.equal(me().salon.mic, false); await shot('coupe');
    await a.evaluate(() => { refuse = false; }); await mic('Ouvert'); await a.waitForTimeout(100); assert.equal(me().salon.mic, true);
    // Il ne revient pas : on le dit, et on n'essaie plus sans la personne
    await a.evaluate(() => { refuse = true; mics.at(-1).getTracks()[0].stop(); }); await a.getByText('touche « Coupé » pour le rouvrir').waitFor({ timeout: 20_000 }); await shot('perdu');
    await a.evaluate(() => { refuse = false; }); const n = await a.evaluate(() => mics.length); await a.waitForTimeout(1600); assert.equal(await a.evaluate(() => mics.length), n); await mic('Coupé');
    await tap('#partyMic'); await mic('Ouvert');
    // Même geste au salon : tenir pour dire un mot, appui bref pour ouvrir ou fermer
    await a.waitForTimeout(800); await tap('#partyMic'); await mic('Coupé'); const m = await a.locator('#partyMic').boundingBox(); await a.mouse.move(m.x + 20, m.y + 20);
    await a.mouse.down(); await mic('Ouvert'); await a.waitForTimeout(600); await a.mouse.up(); await mic('Coupé'); await quick(); await mic('Ouvert'); await a.waitForTimeout(500); await mic('Ouvert'); await quick(); await mic('Coupé');
    await tap('[data-tab=convoi]'); await a.locator('#party').scrollIntoViewIfNeeded(); await shot('salon'); assert.deepEqual(bad, []);
  } finally { await b.close(); s.close(); }
});
