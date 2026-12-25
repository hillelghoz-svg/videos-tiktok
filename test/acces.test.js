// Annonces, « Répète », confirmation de l'aide et lecteurs d'écran, dans un vrai navigateur (Playwright). Absent de la machine : test sauté.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
let chromium; for (const at of [import.meta.url, () => execFileSync('npm', ['root', '-g']).toString().trim() + '/x']) try { chromium ??= createRequire(typeof at === 'string' ? at : at())('playwright').chromium; } catch {}
const PIX = process.env.CAPTURES;
async function phone(b, port, name, at, hash, w, h, day) {
  const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await c.newPage(); p.errors = []; p.on('pageerror', e => { p.errors.push(e.message); console.error(name, e.stack); });
  await p.route(u => u.hostname !== 'localhost' || u.pathname.includes('/voix/'), r => r.abort());
  await p.addInitScript(([name, at, day]) => {
    localStorage.setItem('accord', '1'); Object.assign(localStorage, { prenom: name, couleurs: day, mainslibres: '0', voix: 'tout', copilotevu: '2' });
    window.seen = []; setTimeout(() => new MutationObserver(() => { const a = document.getElementById('alert'); window.seen.push(`${performance.now() / 1000 | 0} ${a.hidden ? '-' : a.textContent}`); }).observe(document.getElementById('alert'), { childList: true, attributes: true }), 800);
    window.at = at; const subs = new Map(); let n = 0; window.voiced = [];
    const fix = () => ({ coords: { latitude: window.at[1], longitude: window.at[0], speed: window.at[2] ?? 0, heading: window.at[3] ?? 0, accuracy: 5 } });
    window.move = (...a) => { window.at = a; for (const f of subs.values()) f(fix()); };
    Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(f) { subs.set(++n, f); setTimeout(() => f(fix())); return n; }, clearWatch: i => subs.delete(i), getCurrentPosition: f => f(fix()) } });
    setInterval(() => window.move(...window.at), 1000);
    speechSynthesis.speak = u => { window.voiced.push(u.text); setTimeout(() => u.onend?.()); };
    window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { window.ear = this; } abort() {} stop() {} };
    window.tell = t => { const r = [{ transcript: t }]; r.isFinal = true; window.ear.onresult({ resultIndex: 0, results: [r] }); };
  }, [name, at, day]);
  await p.goto(`http://localhost:${port}/${hash}`); return p;
}
const text = (p, id, r, ms = 15_000) => p.waitForFunction(([id, r]) => { const e = document.getElementById(id); return e && !e.hidden && new RegExp(r).test(e.textContent); }, [id, r], { timeout: ms });
const shot = (p, n) => PIX && p.screenshot({ path: `${PIX}/${n}.png` });
const voiced = (p, r) => p.waitForFunction(r => window.voiced.some(s => new RegExp(r).test(s)), r, { timeout: 8000 });
const ask = async (p, t) => { await p.evaluate(() => { window.voiced.length = 0; document.getElementById('ask').click(); }); await p.evaluate(t => window.tell(t), t); };

test('accès dans le navigateur : file des annonces, « Répète », aide, lecteurs d’écran', { skip: !chromium && 'Playwright absent', timeout: 110_000 }, async () => {
  const geo = { search: async () => [], route: async () => ({ line: [[2, 48], [2, 48.095], [2, 48.1]], metres: 11_100, seconds: 900, steps: [['d', 3000, 'Boulevard de la République'], ['fin', 11_100, '']] }) };
  const s = await startServer({ base: null, geo }), b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const a = await phone(b, s.port, 'Ana', [2, 48.01, 15, 0], '', 390, 844, 'jour');
    await a.waitForFunction(() => document.getElementById('codeTop').textContent.length === 8); await a.evaluate(() => document.getElementById('create').click());
    await a.waitForFunction(() => location.hash.length === 9); const code = await a.evaluate(() => location.hash.slice(1));
    const c = await phone(b, s.port, 'Bob', [2, 48.008, 15, 0], '#' + code, 360, 640, 'nuit'); await c.click('#join');
    await a.waitForFunction(() => document.getElementById('online').textContent.startsWith('2/2'));
    const g = s.groups.get(code), send = (who, m) => [...g.members.values()].find(p => p.name === who).ws.emit('message', JSON.stringify(m), false);
    send('Ana', { t: 'dest', lat: 48.1, lon: 2, name: 'Le Col' });
    for (const p of [a, c]) { await p.evaluate(() => document.querySelector('[data-tab=carte]').click()); await text(p, 'turnName', 'République'); }
    assert.match(await a.evaluate(() => document.getElementById('turnSay').textContent), /^Tourne à droite, Boulevard/);
    await a.waitForTimeout(1500); await a.waitForFunction(() => { const e = document.getElementById('alert'); return e.hidden || (e.click(), false); }, null, { timeout: 15_000 });
    // Le danger passe devant « Attendez-moi », qui revient avec son bouton.
    send('Bob', { t: 'say', k: 'attendez' }); await text(a, 'alert', 'Attendez-moi'); await shot(a, 'attendez-390');
    send('Bob', { t: 'hazard', k: 'accident' }); await a.evaluate(() => 0);
    g.hazards.at(-1).lat = 48.013; g.hazards.at(-1).lon = 2; g.dirty = true; // devant Ana
    await a.waitForFunction(() => document.getElementById('alert').className === 'danger', null, { timeout: 8000 }); await shot(a, 'danger-390');
    assert.equal(await a.evaluate(() => document.querySelectorAll('#alert button').length), 0);
    await a.waitForFunction(() => /Attendez-moi/.test(document.getElementById('alert').textContent) && document.querySelector('#alert button'), null, { timeout: 12_000 }); await a.waitForTimeout(450);
    await a.evaluate(() => document.querySelector('#alert button').click()); await text(c, 'alert', 'Le groupe t’attend');
    // Toucher le virage : toute la suite du trajet, et « Répéter » avec la distance recalculée.
    await a.evaluate(() => window.move(2, 48.024, 15, 0)); await text(a, 'turnFar', '^3[34]0 m'); await a.evaluate(() => { window.voiced.length = 0; });
    await a.click('#turn'); await a.waitForSelector('#etapes[open]'); assert.ok(await a.evaluate(() => { const l = [...document.querySelectorAll('#stepsList li')].map(x => x.textContent); return l.length > 1 && /^3[345]0 m.*République/.test(l[0]) && /Le Col$/.test(l.at(-1)); })); await shot(a, 'etapes-390');
    await a.click('#stepsNear'); assert.match(await a.textContent('#stepsList'), /Accident|Rien de signalé/); await shot(a, 'etapes-signalements'); await a.click('#stepsSay'); await voiced(a, '^Dans 3[345]0 mètres, tourne à droite'); await a.click('#etapes .x');
    await a.evaluate(() => window.move(2, 48.0265, 12, 0)); await a.waitForFunction(() => document.getElementById('turn').classList.contains('soon'), null, { timeout: 9000 }); await shot(a, 'virage-390-jour');
    await ask(a, 'où je tourne'); await voiced(a, '[Tt]ourne à droite'); await text(a, 'ears', '[Tt]ourne à droite');
    // Pendant la confirmation d'un appel, « répète » repose la question.
    await ask(a, "j'ai besoin d'aide"); await voiced(a, 'Veux-tu prévenir'); await ask0(a, 'répète'); await voiced(a, 'Veux-tu prévenir');
    assert.equal([...g.members.values()].some(p => p.sos), false); await a.evaluate(() => { document.getElementById('earsOff').click(); });
    // L'aide laisse le temps de confirmer, et le dit.
    await c.evaluate(() => { window.move(2, 48.0265, 12, 0); document.getElementById('messages').showModal(); }); await c.click('#help'); await c.waitForTimeout(6000);
    assert.equal(await c.evaluate(() => document.getElementById('help').parentNode.querySelector('.sr[role=status]:last-child').textContent), 'Appuie encore pour prévenir le groupe'); await shot(c, 'aide-360');
    await c.click('#help'); await a.waitForFunction(() => !document.getElementById('sos').hidden); await shot(c, 'sos-360');
    send('Bob', { t: 'sos', on: false, id: [...g.members.values()].find(p => p.name === 'Bob').id }); await a.waitForFunction(() => document.getElementById('sos').hidden);
    await c.waitForFunction(() => document.getElementById('sos').hidden); await c.waitForTimeout(800); await shot(c, 'virage-360-nuit');
    // Un ami loin : pastille lisible. Le nom et le rôle ne sont plus collés.
    await c.evaluate(() => window.move(2, 48.001, 12, 0)); await text(a, 'alert', 'Bob a décroché', 25_000); await a.waitForTimeout(1500); assert.equal(await a.evaluate(() => getComputedStyle(document.querySelector('#strip .far button')).backgroundColor), 'rgb(201, 24, 58)'); await shot(a, 'decroche-390');
    assert.match(await a.evaluate(() => document.getElementById('list').textContent), /Ana chef de file/);
    await a.evaluate(() => { document.querySelector('[data-tab=convoi]').click(); document.getElementById('meetSet').click(); }); assert.equal(await a.evaluate(() => document.activeElement.id), 'pickOk');
    assert.deepEqual([...a.errors, ...c.errors], []);
  } catch (e) { for (const p of b.contexts().flatMap(c => c.pages())) console.log(await p.evaluate(() => [window.seen, window.voiced.slice(-8), ['alert', 'sos', 'ears', 'turn'].map(i => { const e = document.getElementById(i); return `${i} ${e.hidden} ${e.className} ${e.textContent}`; })]).catch(String)); throw e;
  } finally { await b.close(); await s.close(); }
});
const ask0 = async (p, t) => { await p.waitForFunction(() => document.getElementById('ears').textContent.includes('Je t’écoute'), null, { timeout: 9000 }); await p.evaluate(t => { window.voiced.length = 0; window.tell(t); }, t); };
