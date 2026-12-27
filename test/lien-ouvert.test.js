// Un lien d'invitation touché pendant que l'appli roule seule : il ne quitte jamais l'adresse, même si la page se recharge aussitôt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import WebSocket from 'ws';
import { startServer } from '../server.js';
let chromium; try { chromium = createRequire(import.meta.url)(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/playwright').chromium; } catch {}
test('lien reçu en roulant seul : l’invitation reste dans l’adresse', { skip: !chromium, timeout: 60_000 }, async () => {
  const s = await startServer({ base: null }), u = `http://localhost:${s.port}/`, b = await chromium.launch(), ws = new WebSocket(`ws://localhost:${s.port}/live`);
  try {
    const code = await new Promise(ok => { ws.on('open', () => ws.send(JSON.stringify({ t: 'create', name: 'Chef' }))); ws.on('message', (d, bin) => { if (!bin) { const m = JSON.parse(d); if (m.t === 'in') ok(m.code); } }); });
    const c = await b.newContext({ serviceWorkers: 'block' }); await c.route(x => x.hostname !== 'localhost', r => r.abort());
    await c.addInitScript(() => { localStorage.setItem('prenom', 'Lou'); localStorage.setItem('mainslibres', '0'); localStorage.setItem('accord', '1'); window.lost = 0; const f = history.replaceState.bind(history); history.replaceState = (a, t, x) => { const had = location.hash; f(a, t, x); if (had && !location.hash) window.lost++; }; });
    const p = await c.newPage(); p.setDefaultTimeout(15_000); await p.goto(u); await p.waitForSelector('#drive:not([hidden])'); await p.waitForFunction(() => document.getElementById('drive').classList.contains('solo'));
    await p.goto(u + '#' + code); await p.getByRole('button', { name: 'Rejoindre', exact: true }).waitFor(); assert.equal(await p.evaluate(() => window.lost), 0); assert.equal(await p.evaluate(() => location.hash), '#' + code);
    await p.reload(); await p.getByRole('button', { name: 'Rejoindre', exact: true }).click(); await p.waitForFunction(() => !document.getElementById('drive').classList.contains('solo') && !document.getElementById('drive').hidden); for (let i = 0; i < 100 && s.groups.get(code).members.size < 2; i++) await new Promise(r => setTimeout(r, 50)); /* l'écran s'ouvre avant la réponse du serveur */ console.log('à deux :', s.groups.get(code).members.size); assert.equal(s.groups.get(code).members.size, 2); assert.equal(await p.evaluate(() => location.hash), '#' + code);
  } finally { ws.close(); await b.close(); s.close(); }
});
