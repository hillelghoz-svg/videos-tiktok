// Dans un vrai navigateur (Playwright). Absent de la machine : test sauté.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
let chromium; for (const at of [import.meta.url, () => execFileSync('npm', ['root', '-g']).toString().trim() + '/x']) try { chromium ??= createRequire(typeof at === 'string' ? at : at())('playwright').chromium; } catch {}
const M = 111195, K = Math.cos(48 * Math.PI / 180), pt = (x, y) => [+(2 + x / M / K).toFixed(6), +(48 + y / M).toFixed(6)], nap = ms => new Promise(r => setTimeout(r, ms));
test('conduite simulée : virage redit après un tour, contresens, hors réseau, but loin de la route', { skip: !chromium && 'Playwright absent', timeout: 110_000 }, async () => {
  const geo = { search: async () => [], route: async () => ({ line: [[0, 0], [0, 1000], [90, 1000], [90, 3000]].map(p => pt(...p)), metres: 3090, seconds: 300, steps: [['d', 1000, 'Rue A'], ['g', 1090, 'Rue B'], ['fin', 3090, '']] }) };
  const s = await startServer({ base: null, geo }), b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const p = await (await b.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })).newPage(), errors = [], sent = []; p.on('pageerror', e => errors.push(e.message));
    p.on('websocket', w => w.on('framesent', f => { if (/"reroute"/.test(f.payload)) sent.push(1); }));
    await p.route(u => u.hostname !== 'localhost' || /voix\//.test(u.pathname), r => r.abort());
    await p.addInitScript(at => {
      Object.assign(localStorage, { accord: '1', prenom: 'Ana', couleurs: 'jour', mainslibres: '0', voix: 'tout' }); window.voix = []; speechSynthesis.speak = u => { if (u.text) window.voix.push(u.text); };
      const now = Date.now; let skew = 0; Date.now = () => now() + skew; window.skip = ms => { skew += ms; }; window.at = at; const subs = new Map(); let n = 0;
      const fix = () => ({ coords: { longitude: window.at[0], latitude: window.at[1], speed: window.at[2], heading: window.at[3], accuracy: 5 } }); window.move = (...a) => { window.at = a; for (const f of subs.values()) f(fix()); };
      Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(f) { subs.set(++n, f); setTimeout(() => f(fix())); return n; }, clearWatch: i => subs.delete(i), getCurrentPosition: f => f(fix()) } }); setInterval(() => window.move(...window.at), 1000);
    }, [...pt(0, 500), 0, 0]);
    const drive = async (...l) => { for (let i = 1; i < l.length; i++) { const [a, c] = [l[i - 1], l[i]], d = Math.hypot(c[0] - a[0], c[1] - a[1]), h = (Math.atan2(c[0] - a[0], c[1] - a[1]) * 180 / Math.PI + 360) % 360; for (let x = 10; x <= d; x += 10) { await p.evaluate(([at, h]) => { window.skip(970); window.move(...at, 10, h); }, [pt(a[0] + (c[0] - a[0]) * x / d, a[1] + (c[1] - a[1]) * x / d), h]); await nap(30); } } };
    const voix = () => p.evaluate(() => window.voix.splice(0)), shown = id => p.evaluate(id => { const e = document.getElementById(id); return e.hidden ? null : e.textContent; }, id), until = (f, a) => p.waitForFunction(f, a, { timeout: 15_000 });
    await p.goto(`http://localhost:${s.port}/`); await until(() => document.getElementById('codeTop').textContent.length === 8); await p.evaluate(() => document.getElementById('create').click()); await until(() => location.hash.length === 9);
    const g = s.groups.get(await p.evaluate(() => location.hash.slice(1))); g.members.get(g.lead).ws.emit('message', JSON.stringify({ t: 'dest', lat: pt(300, 3000)[1], lon: pt(300, 3000)[0], name: 'Plage' }), false);
    await until(() => document.getElementById('turnName').textContent === 'Rue A'); await voix(); await p.evaluate(() => document.querySelector('[data-tab=carte]').click());
    const turn = l => l.filter(t => /droite/.test(t)).length;
    await drive([0, 600], [0, 990]); assert.equal(turn(await voix()), 2); assert.equal(await p.evaluate(() => document.getElementById('turnNext').hidden), false, 'le virage d’après, tout proche');
    await drive([0, 990], [0, 1050], [-50, 1050], [-50, 700], [0, 700]); assert.equal(turn(await voix()), 0, 'on s’en éloigne : rien'); await drive([0, 700], [0, 990]); assert.equal(turn(await voix()), 2, 'redit au second passage');
    sent.length = 0; await drive([0, 900], [0, 700]); await until(() => window.voix.some(t => /cours de calcul/.test(t))); assert.equal(sent.length, 1, 'contresens'); await voix();
    // Réseau coupé, loin du tracé : un fait à l'écran, une seule phrase ; retour sur la route : le texte d'avant.
    await p.evaluate(() => { window.WebSocket = class { readyState = 3; constructor() { setTimeout(() => this.onclose?.({})); } close() {} send() {} }; }); for (let i = 0; i < 100 && !g.members.get(g.lead).ws; i++) await nap(50); /* l'horloge accélérée a pu lancer une reconnexion */ g.members.get(g.lead).ws.terminate(); await until(() => /Ton guidage continue/.test(document.getElementById('warn').textContent));
    await drive([0, 700], [-600, 700]); assert.match(await shown('warn'), /Ta route est à 600 m, suis les panneaux/); assert.equal((await voix()).filter(t => /réseau/.test(t)).length, 1);
    await drive([-300, 700], [0, 700]); assert.match(await shown('warn'), /Ton guidage continue/);
    // Le but est à 210 m du bout de la route : arrivé quand on s'y gare, et pas avant.
    await drive([90, 2800], [90, 2990]); assert.equal((await voix()).filter(t => /Tu es arrivé/.test(t)).length, 0); await p.evaluate(at => window.move(...at, 0, 0), pt(90, 2995)); await until(() => window.voix.some(t => /Tu es arrivé, Plage, à 210 mètres/.test(t)));
    assert.deepEqual(errors, []);
  } finally { await b.close(); await s.close(); }
});
