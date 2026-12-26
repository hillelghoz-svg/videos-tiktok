// Vie du groupe à l'écran, avec trois vrais téléphones simulés derrière un relais qui coupe ou gèle le réseau (Playwright). Absent de la machine : test sauté.
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
let chromium; for (const at of [import.meta.url, () => execFileSync('npm', ['root', '-g']).toString().trim() + '/x']) try { chromium ??= createRequire(typeof at === 'string' ? at : at())('playwright').chromium; } catch {}
const wait = ms => new Promise(r => setTimeout(r, ms)), PICS = process.env.CAPTURES;
const geo = { search: async () => [], route: async (a, b) => ({ line: [[a.lon, a.lat], [b.lon, b.lat]], metres: 5000, seconds: 600, steps: [['d', 2000, 'Rue A'], ['fin', 5000, '']] }) };
const opt = { base: null, tickMs: 200, geo, secret: 'essai', finishMs: 2500, blinkMs: 500 };
async function stage(f) {
  const b = await chromium.launch(), x = { s: await startServer(opt), errors: [] }, relays = [];
  x.restart = async () => { x.s.close(); await wait(200); x.s = await startServer(opt); };
  const relay = () => { const st = { mode: 'ok', socks: new Set() }, srv = net.createServer(c => { if (st.mode === 'down') return c.destroy(); const u = net.connect(x.s.port, '127.0.0.1'), e = () => { c.destroy(); u.destroy(); st.socks.delete(c); }; st.socks.add(c); c.on('data', d => st.mode !== 'stall' && u.write(d)); u.on('data', d => st.mode !== 'stall' && c.write(d)); for (const y of [c, u]) { y.on('error', e); y.on('close', e); } }); relays.push(srv); st.cut = () => { for (const c of st.socks) c.destroy(); }; return new Promise(r => srv.listen(0, () => { st.port = srv.address().port; r(st); })); };
  x.user = async (name, lat) => {
    const px = await relay(), c = await b.newContext({ viewport: { width: 360, height: 640 }, geolocation: { latitude: lat, longitude: 7.26 }, permissions: ['geolocation'], locale: 'fr-FR', serviceWorkers: 'block' }); await c.route(u => u.hostname !== 'localhost' || u.pathname.includes('/voix/'), r => r.abort());
    await c.addInitScript(n => { localStorage.accord = '1'; localStorage.prenom = n; window.vu = []; window.dit = []; const sp = speechSynthesis.speak.bind(speechSynthesis); speechSynthesis.speak = u => { window.dit.push(u.text); sp(u); }; addEventListener('DOMContentLoaded', () => { const a = document.getElementById('alert'); new MutationObserver(() => { if (!a.hidden && a.textContent && window.vu.at(-1) !== a.textContent) window.vu.push(a.textContent); }).observe(a, { childList: true, subtree: true, attributes: true }); }); }, name);
    const p = await c.newPage(); p.setDefaultTimeout(12_000); p.on('pageerror', e => x.errors.push(name + ' ' + e.message)); p.c = c; p.px = px; p.url0 = `http://localhost:${px.port}/`;
    p.tap = q => p.locator(q).first().evaluate(e => e.click()); p.has = (id, re) => p.waitForFunction(([i, r]) => { const e = document.getElementById(i); return !e.hidden && new RegExp(r).test(e.textContent); }, [id, re]).catch(async () => assert.fail(`${name} n’a pas vu ${re} : ${await p.textContent('#' + id)} / ${await p.evaluate(() => vu.join(' | '))}`));
    p.saw = re => p.waitForFunction(r => vu.some(t => new RegExp(r).test(t)), re).catch(async () => assert.fail(`${name} n’a pas vu ${re} : ${await p.evaluate(() => vu.join(' | '))}`)); p.forget = () => p.evaluate(() => { vu = []; dit = []; }); p.go = (latitude, longitude = 7.26) => c.setGeolocation({ latitude, longitude }); return p;
  };
  const ready = p => p.waitForFunction(() => document.getElementById('codeTop').textContent.length > 3);
  x.join = async (p, code) => { await p.goto(p.url0 + '#' + code); await p.waitForSelector('#join', { state: 'visible' }); await p.evaluate(() => { document.getElementById('name').value = localStorage.prenom; }); await p.tap('#join'); await ready(p); };
  try {
    x.a = await x.user('Ana', 43.70); await x.a.goto(x.a.url0); await ready(x.a); await x.a.tap('[data-tab=convoi]'); await x.a.tap('#create'); await x.a.waitForFunction(() => location.hash.length === 9); x.code = (await x.a.evaluate(() => location.hash)).slice(1);
    x.b = await x.user('Bob', 43.7005); await x.join(x.b, x.code); await x.a.has('online', '^2/2'); await x.a.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); }); await wait(700); await x.a.forget(); await x.b.forget();
    await f(x); assert.deepEqual(x.errors, []);
  } finally { await b.close(); x.s.close(); for (const r of relays) r.close(); }
}
const run = (name, f) => test(name, { skip: !chromium && 'Playwright absent', timeout: 90_000 }, () => stage(f));

run('consigne corrigée, message sauvé, tirage au sort', async ({ s, a, b }) => {
  await a.tap('#orders button:nth-child(1)'); await b.saw('On s’arrête'); await a.tap('#orders button:nth-child(2)'); await b.saw('On repart'); await a.tap('#orders button:nth-child(2)'); await a.saw('Déjà envoyé');

  await b.tap('[data-open=group]'); b.px.mode = 'stall'; await b.fill('#text', 'Rendez-vous sortie 12'); await b.press('#text', 'Enter'); assert.equal(await b.inputValue('#text'), ''); await b.has('chatNote', 'Pas confirmé'); assert.equal(await b.inputValue('#text'), 'Rendez-vous sortie 12'); if (PICS) await b.screenshot({ path: `${PICS}/message.png` });
  b.px.mode = 'ok'; b.px.cut(); await b.waitForFunction(() => document.getElementById('warn').hidden); await b.press('#text', 'Enter'); await b.waitForFunction(() => document.querySelector('#lines li')?.textContent.includes('sortie 12') && !document.getElementById('text').value); await a.waitForFunction(() => document.querySelector('[data-of=group]').textContent === '1');
  assert.equal([...s.groups.values()][0].chat.length, 1); await b.evaluate(() => document.getElementById('chatbox').close());

  await b.waitForFunction(() => !document.getElementById('lots').hidden); await b.tap('#chat'); if (PICS) { await b.locator('#lots').scrollIntoViewIfNeeded(); await b.screenshot({ path: `${PICS}/lots.png` }); }
  await b.tap('#lotsKinds button:nth-child(2)'); for (const p of [a, b]) await p.has('drawnSay', '!$'); const say = async p => (await p.textContent('#drawnSay')).replace(/^Toi, tu paies/, '').replace(/^\w+ paie/, ''); assert.equal(await say(a), await say(b));
  if (PICS) for (const [w, h] of [[360, 640], [390, 844], [780, 360]]) { await a.setViewportSize({ width: w, height: h }); await wait(300); await a.screenshot({ path: `${PICS}/tirage-${w}.png` }); }
  await a.c.setGeolocation({ latitude: 43.7004, longitude: 7.26 }); await wait(1100); await a.go(43.701); await a.waitForFunction(() => !document.getElementById('drawn').open); // on roule : la fiche s'efface
});
run('terminer pour tout le monde : chacun retrouve son trajet', async ({ a, b }) => {
  for (let i = 1; i <= 7; i++) { await a.go(43.70 + i * .0008); await b.go(43.70 + i * .0008); await wait(1150); } for (let i = 0; i < 6; i++) { await a.go(43.7056 + (i % 2) * 1e-6); if (i < 3) await b.go(43.7056 + (i % 2) * 1e-6); else await b.go(43.7056 + i * .0003); await wait(1150); }
  await a.tap('[data-tab=convoi]'); await a.tap('#finish'); await wait(150); await a.tap('#finish'); await a.saw('se termine[^]*Dire merci'); let i = 10; const roll = setInterval(() => b.go(43.7056 + i++ * .0003).catch(() => {}), 1100);
  try { await a.waitForFunction(() => document.getElementById('recap').open); if (PICS) await a.screenshot({ path: `${PICS}/fin.png` }); await b.saw('Sortie terminée[^]*Voir le trajet'); assert.equal(await b.evaluate(() => document.getElementById('recap').open), false, 'rien ne s’ouvre en roulant'); if (PICS) await b.screenshot({ path: `${PICS}/fin-roule.png` }); await wait(500); await b.tap('#alert button'); await b.waitForFunction(() => document.getElementById('recap').open); } finally { clearInterval(roll); }
});
run('redémarrage : pas de faux chef, et les dangers reviennent', async x => {
  const { a, b } = x; await b.tap('#kinds [data-k=accident]'); await b.saw('Signalé'); await a.saw('accident|Accident'); await a.forget(); await b.forget();
  a.px.mode = 'down'; await x.restart(); a.px.cut(); b.px.cut(); await b.waitForFunction(() => document.getElementById('warn').hidden, null, { timeout: 15_000 }); await wait(1500); assert.equal([...x.s.groups.values()][0].hazards.length, 1); a.px.mode = 'ok';
  await a.waitForFunction(() => document.getElementById('warn').hidden, null, { timeout: 25_000 }); await wait(2500); for (const p of [a, b]) assert.doesNotMatch(await p.evaluate(() => [...vu, ...dit].join(' | ')), /chef de file/); assert.equal([...x.s.groups.values()].length, 1);
});
