// L'écran et la voix ne disent jamais plus que ce qui est vrai : ligne coupée, ligne morte, serveur redémarré. Sans Playwright, essai sauté.
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
let chromium; try { chromium = createRequire(import.meta.url)(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/playwright').chromium; } catch {}
const opts = { base: null, secret: 'k', geo: { search: async () => [], route: async () => { throw new Error('coupé'); } } };
const part = (name, f) => test(name, { skip: !chromium && 'Playwright absent', timeout: 100_000 }, async () => {
  const x = { s: await startServer(opts), cut: [], mute: [] }, lines = [new Set(), new Set()], bad = [];
  // Un relais par téléphone : `cut` coupe sa ligne, `mute` la laisse ouverte mais morte.
  const relays = lines.map((set, k) => net.createServer(c => { const u = net.connect(x.s.port, 'localhost'); let live = false; c.on('error', () => u.destroy()); u.on('error', () => c.destroy()); c.on('close', () => { set.delete(c); u.destroy(); }); u.on('close', () => c.destroy());
    c.on('data', d => { if (/^GET \/live /.test(d.toString('latin1', 0, 12))) { live = true; set.add(c); if (x.cut[k]) return c.destroy(); } if (!(live && x.mute[k])) u.write(d); }); u.on('data', d => { if (!(live && x.mute[k])) c.write(d); }); }));
  for (const r of relays) await new Promise(ok => r.listen(0, ok));
  const url = relays.map(r => `http://localhost:${r.address().port}/`), b = await chromium.launch();
  x.down = (k, v) => { x.cut[k] = v; if (v) for (const c of lines[k]) c.destroy(); };
  x.phone = async (name, geolocation = { latitude: 43.7, longitude: 7.26 }) => {
    const c = await b.newContext({ viewport: { width: 360, height: 640 }, ...(geolocation && { geolocation }), permissions: ['geolocation'], locale: 'fr-FR', serviceWorkers: 'block' });
    await c.route(u => u.hostname !== 'localhost', r => r.abort());
    await c.addInitScript(n => { localStorage.getItem('prenom') ?? localStorage.setItem('prenom', n); localStorage.setItem('mainslibres', '0'); localStorage.setItem('accord', '1'); window.SpeechRecognition = class { start() { window.__r = this; } abort() {} }; Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => ({ release: async () => {} }) } }); window.__said = []; const s = speechSynthesis.speak.bind(speechSynthesis); speechSynthesis.speak = u => { window.__said.push(u.text); s(u); }; }, name);
    const p = await c.newPage(); p.setDefaultTimeout(15_000); p.on('pageerror', e => bad.push(`${name} : ${e.message}`)); return p;
  };
  x.tap = (p, q) => p.locator(q).evaluate(e => e.click()); x.twice = async (p, q) => { await x.tap(p, q); await x.tap(p, q); };
  x.has = (p, id, re) => p.waitForFunction(([i, r]) => { const e = document.getElementById(i); return !e.hidden && new RegExp(r).test(e.innerText); }, [id, re]);
  x.gone = (p, id) => p.waitForFunction(i => document.getElementById(i).hidden, id); x.text = (p, id) => p.evaluate(i => document.getElementById(i).innerText, id);
  x.join = async (p, k, code) => { await p.goto(url[k] + code); await p.locator('#join').click(); await p.waitForSelector('#drive:not([hidden])'); await p.waitForFunction(() => document.querySelectorAll('#strip li').length > 0); await x.tap(p, '[data-tab=carte]'); };
  x.pair = async geo => { const a = await x.phone('Ana'), z = await x.phone('Bob', geo); await a.goto(url[0]); await a.waitForSelector('#drive:not([hidden])'); await a.waitForFunction(() => document.querySelector('#clock').textContent); await x.tap(a, '[data-tab=convoi]'); await x.tap(a, '#create'); await a.waitForFunction(() => location.hash.length === 9); x.code = new URL(a.url()).hash; await x.join(z, 1, x.code); await x.tap(a, '[data-tab=carte]'); return [a, z]; };
  x.ask = async (p, t) => { await x.tap(p, '#ask'); await p.waitForFunction(() => window.__r?.onresult); await x.hear(p, t); }; x.hear = (p, t) => p.evaluate(t => window.__r.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: t }], { isFinal: true })] }), t);
  x.restart = async () => { const old = x.s; x.s = await startServer(opts); old.close(); };
  try { await f(x); } catch (e) { e.message += '\n' + (await Promise.all(b.contexts().flatMap(c => c.pages()).map(p => p.evaluate(() => ['alert', 'warn', 'sos', 'ears', 'strip'].map(i => i + '=' + document.getElementById(i)?.innerText).join(' | ')).catch(() => '')))).join('\n') + bad; throw e; }
  finally { await b.close(); for (const r of relays) r.close(); x.s.close(); }
  assert.deepEqual(bad, []);
});
part('appel : lieu approximatif, fiche Urgence, en route, fin annoncée', async x => {
  const [a, z] = await x.pair(null); await a.evaluate(() => document.getElementById('urgOpen').click());
  await x.twice(z, '#helpToo'); await x.has(z, 'sos', 'Reçu par Ana[^]*ne sait pas où tu es'); await x.has(a, 'sos', 'position inconnue'); assert.equal(await a.evaluate(() => document.getElementById('urgence').open), true, 'la fiche Urgence reste ouverte');
  await a.locator('#urgence .x').click(); await z.context().setGeolocation({ latitude: 43.71, longitude: 7.27, accuracy: 1500 }); await z.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await x.has(a, 'sos', 'à 2 km près'); await x.has(z, 'sos', 'Ta position pour le groupe : à 2 km près');
  await a.locator('#sosGo').click(); await x.has(z, 'sos', 'Ana arrive'); await x.has(a, 'sos', 'Tu y vas');
  await x.restart(); await a.waitForTimeout(1500); await x.has(z, 'sos', 'Ana arrive'); await x.has(a, 'sos', 'Tu y vas'); assert.ok(!(await a.evaluate(() => window.__said)).some(t => /terminé/.test(t)), 'un redémarrage n’est pas une fin');
  x.down(1, true); await x.has(z, 'sos', 'Ana était en route[^]*Sans nouvelles du groupe depuis'); x.down(1, false); await x.has(z, 'sos', 'Ana arrive');
  await x.twice(z, '#sosEnd'); await x.gone(z, 'sos'); await x.gone(a, 'sos'); await x.has(a, 'alert', 'L’appel de Bob est terminé'); assert.ok((await a.evaluate(() => window.__said)).some(t => /L’appel de Bob est terminé/.test(t)));
});
part('deux appels : on passe de l’un à l’autre, et la carte ne change pas sous le doigt', async x => {
  const [a, z] = await x.pair(), m = await x.phone('Max'); await x.join(m, 0, x.code);
  await x.twice(m, '#helpToo'); await x.has(a, 'sos', 'Max a besoin'); await x.twice(z, '#helpToo'); await x.has(a, 'sos', 'et 1 autre'); assert.match(await x.text(a, 'sos'), /Max a besoin/);
  assert.equal(await a.evaluate(() => document.documentElement.scrollWidth > innerWidth), false); if (process.env.CAPTURES) await a.screenshot({ path: process.env.CAPTURES + '/deux-appels.png' });
  await a.locator('#sosNext').click(); await x.has(a, 'sos', 'Bob a besoin[^]*Passer à Max'); await a.locator('#sosGo').click(); await x.has(z, 'sos', 'Ana arrive'); assert.doesNotMatch(await x.text(m, 'sos'), /Ana arrive/);
});
part('ligne morte : signalement, retrait, copilote', async x => {
  const [a, z] = await x.pair(); const kind = (p, k) => p.evaluate(k => [...document.querySelectorAll('#kinds button')].find(b => b.textContent.includes(k)).click(), k);
  await kind(z, 'Accident'); await x.has(z, 'alert', 'Signalé au groupe[^]*Annuler');
  x.mute[1] = true; await x.tap(z, '#alert button'); await x.has(z, 'alert', 'Retrait pas confirmé'); await kind(a, 'Accident'); await x.has(a, 'alert', 'Déjà signalé[^]*par Bob'); assert.equal([...x.s.groups.values()][0].hazards.length, 1);
  await kind(z, 'Objet'); await x.has(z, 'alert', 'Pas confirmé'); assert.equal([...x.s.groups.values()][0].hazards.length, 1);
  await x.has(z, 'warn', 'Hors réseau'); await x.ask(z, 'est-ce que tout le monde est là'); await x.has(z, 'ears', 'plus de nouvelles du groupe'); x.mute[1] = false;
  // Le téléphone d'Ana ne répond plus, mais le serveur la croit encore là
  await x.gone(z, 'warn'); x.mute[0] = true; await x.ask(z, 'j’ai besoin d’aide'); await x.has(z, 'ears', 'écoute[^]*Réponds'); await x.hear(z, 'oui');
  await x.has(z, 'ears', 'Aucun téléphone ne l’a encore confirmé|Personne n’est connecté'); x.mute[1] = true; await x.twice(z, '#sosEnd'); await x.has(z, 'sos', 'Arrêt en cours'); x.mute[1] = false; await x.gone(z, 'sos');
});
