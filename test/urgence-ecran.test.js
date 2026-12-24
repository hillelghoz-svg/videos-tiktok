// Appel à l'aide à l'écran, réseau coupé et serveur redémarré compris. Sans Playwright sur la machine, ces essais sont sautés.
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
let chromium; try { chromium = createRequire(import.meta.url)(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/playwright').chromium; } catch {}
const SHOTS = process.env.CAPTURES, opts = { base: null, secret: 'k', posMs: 4000, geo: { search: async () => [], route: async () => { throw new Error('coupé'); } } };
test('appel à l’aide à l’écran', { skip: !chromium && 'Playwright absent', timeout: 110_000 }, async () => {
  let s = await startServer(opts), cut = false, mute = false; const lines = new Set(), bad = [];
  // Relais : `cut` coupe la ligne en direct du premier téléphone, `mute` la laisse ouverte mais morte.
  const relays = [0, 1].map(first => net.createServer(c => { const u = net.connect(s.port, 'localhost'); let live = false; c.on('error', () => u.destroy()); u.on('error', () => c.destroy()); c.on('close', () => { lines.delete(c); u.destroy(); }); u.on('close', () => c.destroy());
    c.on('data', d => { if (/^GET \/live /.test(d.toString('latin1', 0, 12))) { live = first; if (first) lines.add(c); if (first && cut) return c.destroy(); } if (!(live && mute)) u.write(d); }); u.on('data', d => { if (!(live && mute)) c.write(d); }); }));
  for (const x of relays) await new Promise(r => x.listen(0, r)); const [ua, uz] = relays.map(x => `http://localhost:${x.address().port}/`), down = v => { cut = v; if (v) for (const c of lines) c.destroy(); };
  const b = await chromium.launch();
  const phone = async (name, width = 390) => {
    const c = await b.newContext({ viewport: { width, height: width === 360 ? 640 : 844 }, geolocation: { latitude: width === 360 ? 43.72 : 43.7, longitude: 7.26 }, permissions: ['geolocation', 'clipboard-read', 'clipboard-write'], locale: 'fr-FR', serviceWorkers: 'block' });
    await c.route(u => u.hostname !== 'localhost', r => r.abort()); await c.addInitScript(n => { localStorage.getItem('prenom') ?? localStorage.setItem('prenom', n); localStorage.setItem('mainslibres', '0'); localStorage.setItem('accord', '1'); window.SpeechRecognition = class { start() { window.__r = this; } abort() {} }; }, name);
    const p = await c.newPage(); p.setDefaultTimeout(20_000); p.on('pageerror', e => bad.push(`${name} : ${e.message}`)); return p;
  };
  const shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path: `${SHOTS}/${n}.png` }); } };
  const tap = (p, q) => p.locator(q).evaluate(e => e.click()), twice = async (p, q) => { await tap(p, q); await tap(p, q); }, tab = (p, k) => tap(p, `[data-tab=${k}]`);
  const card = (p, re) => p.waitForFunction(r => !document.querySelector('#sos').hidden && new RegExp(r).test(document.querySelector('#sos').innerText), re), clear = p => p.waitForFunction(() => document.querySelector('#sos').hidden);
  try {
    const a = await phone('Ana', 360), z = await phone('Bob'); await a.goto(ua);
    const open = async p => { await p.waitForSelector('#drive:not([hidden])'); await p.waitForFunction(() => document.querySelector('#clock').textContent); };
    // Seul : la fiche Urgence
    await open(a); await tab(a, 'menu'); await shot(a, '360-menu'); await a.locator('#urgOpen').click(); assert.equal(await a.textContent('#urgWhere'), '43.72000, 7.26000'); await shot(a, '360-urgence');
    await a.locator('#urgCopy').click(); assert.equal(await a.evaluate(() => navigator.clipboard.readText()), '43.72000, 7.26000'); assert.match(await a.getAttribute('#urgSms', 'href'), /^sms:114\?&body=.*43\.72000/); assert.equal(await a.evaluate(() => document.documentElement.scrollWidth > innerWidth), false); await a.locator('#urgence .x').click();
    await tab(a, 'convoi'); await tap(a, '#create'); await a.waitForFunction(() => location.hash.length === 9); const code = new URL(a.url()).hash;
    await z.goto(uz + code); await z.locator('#join').click(); await z.waitForFunction(() => document.querySelectorAll('#strip li').length === 1); await tab(a, 'carte');
    // Appel reçu, « J'y vais », arrêté par le chef, relancé d'un geste
    await tab(z, 'menu'); await shot(z, '390-menu'); await twice(z, '#helpToo'); await card(z, 'Reçu par Ana'); await shot(z, '390-recu'); await card(a, 'Bob a besoin'); await shot(a, '360-ami');
    await a.locator('#sosGo').click(); await card(z, 'Ana arrive'); await card(a, 'tu y vas'); await shot(z, '390-arrive');
    await twice(a, '#sosEnd'); await clear(a); await clear(z); await z.waitForFunction(() => /Ana a arrêté/.test(document.querySelector('#alert').textContent)); await shot(z, '390-arrete');
    await z.locator('#alert button').click(); await card(z, 'Reçu par Ana'); await twice(z, '#sosEnd'); await clear(z); await clear(a);
    // Ligne morte sans le savoir : le copilote ne ment pas
    mute = true; await tap(z, '#ask'); const say = t => z.evaluate(t => window.__r.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: t }], { isFinal: true })] }), t);
    await z.waitForFunction(() => window.__r?.onresult); await say('j’ai besoin d’aide'); await z.waitForFunction(() => /oui ou non/.test(document.querySelector('#ears').textContent)); await z.waitForFunction(() => /écoute.*Réponds/s.test(document.querySelector('#ears').textContent)); await say('oui');
    await z.waitForFunction(() => /pas encore parti/.test(document.querySelector('#ears').textContent)); await card(z, 'Pas encore parti'); await shot(z, '390-pas-parti');
    // Page rechargée sans réseau, puis retour : l'appel part
    mute = false; down(true); await z.reload(); await card(z, 'Pas encore parti|Envoi'); down(false); await card(a, 'Bob a besoin'); await card(z, 'Reçu par Ana');
    // Bob muet : dernier endroit connu gardé chez Ana ; serveur redémarré sans lui : son appel reste affiché
    down(true); await a.waitForFunction(() => /hors ligne/.test(document.querySelector('#strip').textContent)); await a.waitForTimeout(3000); await tab(a, 'convoi'); await a.locator('#list li:not(.me) .who').click(); await a.locator('#personGo').waitFor(); assert.match(await a.textContent('#personLast'), /Sans nouvelles depuis/); await shot(a, '360-sans-nouvelles'); await a.locator('#personSee').click(); await shot(a, '360-dernier-endroit');
    const old = s; s = await startServer(opts); old.close(); await a.waitForFunction(() => document.querySelector('#pill').classList.contains('off')); await a.waitForFunction(() => !document.querySelector('#pill').classList.contains('off'));
    await card(a, 'Bob a besoin[^]*Masquer'); await shot(a, '360-redemarre'); assert.equal([...s.groups.values()][0].members.size, 1);
    down(false); await card(z, 'Reçu par Ana'); await a.waitForFunction(() => !/Masquer/.test(document.querySelector('#sos').innerText)); await card(a, 'Bob a besoin');
    // Deux appels : le bouton armé pour l'un ne touche pas l'autre
    const m = await phone('Max'); await m.goto(ua + code); await m.locator('#join').click(); await m.waitForFunction(() => document.querySelectorAll('#strip li').length === 2); await twice(m, '#helpToo'); await card(m, 'Reçu par'); await card(a, 'et 1 autre');
    const first = /^\S+/.exec(await a.innerText('#sos b'))[0], [x, y] = first === 'Bob' ? [z, 'Max'] : [m, 'Bob']; await tap(a, '#sosEnd'); assert.equal(await a.textContent('#sosEnd'), 'Sûr ?'); await twice(x, '#sosEnd'); await card(a, `${y} a besoin`); assert.notEqual(await a.textContent('#sosEnd'), 'Sûr ?');
    await tap(a, '#sosEnd'); await a.waitForTimeout(200); await card(a, `${y} a besoin`);
    // Quitter pendant son appel : on prévient, et les autres l'apprennent
    const w = y === 'Max' ? m : z; await tap(w, '#leave'); assert.match(await w.textContent('#leave'), /Arrêter ton appel et quitter/); await tap(w, '#leave'); await clear(a);
  } catch (e) { e.message += '\n' + (await Promise.all(b.contexts().flatMap(c => c.pages()).map(p => p.evaluate(() => ['alert', 'warn', 'sos', 'ears', 'err', 'strip', 'list'].map(i => i + '=' + document.getElementById(i)?.innerText).join(' | ')).catch(() => '')))).join('\n') + bad; throw e;
  } finally { await b.close(); for (const x of relays) x.close(); s.close(); }
  assert.deepEqual(bad, []);
});
