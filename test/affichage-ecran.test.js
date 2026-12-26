// Ce que l'on voit et ce que l'on peut toucher : en portrait étroit et en paysage. Sans Playwright sur la machine, ces essais sont sautés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import WebSocket from 'ws';
import { startServer } from '../server.js';
let chromium; try { chromium = createRequire(import.meta.url)(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/playwright').chromium; } catch {}
const SHOTS = process.env.CAPTURES, M = 111195, K = Math.cos(48 * Math.PI / 180), pt = (x, y) => [+(2 + x / M / K).toFixed(6), +(48 + y / M).toFixed(6)];
const geo = { search: async () => [], route: async () => ({ line: [pt(0, 0), pt(0, 900), pt(500, 900), pt(500, 60000)], metres: 60000, seconds: 2900, steps: [['d', 700, 'Boulevard du Maréchal-de-Lattre-de-Tassigny'], ['g', 500, 'Avenue de la République'], ['fin', 58000, '']] }) };
const setup = async store => {
  const s = await startServer({ base: null, geo }), b = await chromium.launch(), bad = [], socks = [];
  const phone = async ([width, height], extra = {}, at = [...pt(0, 300), 13, 0]) => {
    const c = await b.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, locale: 'fr-FR', serviceWorkers: 'block' });
    await c.route(u => u.hostname !== 'localhost' || /voix\//.test(u.pathname), r => r.abort());
    await c.addInitScript(([st, at]) => {
      for (const [k, v] of Object.entries(st)) localStorage.getItem(k) ?? localStorage.setItem(k, v);
      speechSynthesis.speak = () => {}; window.shared = []; Object.defineProperty(navigator, 'share', { value: async o => { window.shared.push([o.url, navigator.userActivation.isActive]); }, configurable: true });
      const subs = new Map(); let n = 0; window.at = at; const fix = () => ({ coords: { longitude: window.at[0], latitude: window.at[1], speed: window.at[2], heading: window.at[3], accuracy: 6 }, timestamp: Date.now() });
      Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(f) { subs.set(++n, f); setTimeout(() => f(fix())); return n; }, clearWatch: i => subs.delete(i), getCurrentPosition: f => f(fix()) }, configurable: true });
      setInterval(() => { for (const f of subs.values()) f(fix()); }, 700);
    }, [{ accord: '1', mainslibres: '0', offre: '{"n":3,"at":0}', ...store, ...extra }, at]);
    const p = await c.newPage(); p.setDefaultTimeout(15_000); p.on('pageerror', e => bad.push(e.message));
    p.tab = k => p.locator(`[data-tab=${k}]`).evaluate(e => e.click()); p.shot = async n => { if (SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path: `${SHOTS}/${n}.jpg`, type: 'jpeg' }); } };
    // Le doigt posé au milieu touche-t-il bien ce bouton ?
    p.hit = id => p.evaluate(id => { const e = document.getElementById(id), r = e.getBoundingClientRect(), t = r.width && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!t && (t === e || e.contains(t)); }, id);
    p.opened = () => p.waitForFunction(() => !document.querySelector('#drive').hidden && document.querySelector('#clock').textContent); return p;
  };
  const ws = async m => { const c = new WebSocket(`ws://localhost:${s.port}/live`); socks.push(c); c.got = []; c.on('message', (d, bin) => { if (!bin) c.got.push(JSON.parse(d)); }); await new Promise(r => c.on('open', r)); c.tell = m => c.send(JSON.stringify(m)); c.tell(m); for (let i = 0; i < 100 && !c.got.length; i++) await new Promise(r => setTimeout(r, 30)); return c; };
  return { s, bad, phone, ws, end: async () => { for (const c of socks) c.close(); await b.close(); s.close(); } };
};
const skip = !chromium && 'Playwright absent';

test('seul à l’arrêt : la carte propose de rouler à plusieurs, et créer ouvre l’envoi', { skip, timeout: 100_000 }, async () => {
  const x = await setup({});
  try {
    for (const size of [[360, 640], [390, 844], [780, 360]]) {
      const p = await x.phone(size, {}, [...pt(0, 300), 0, 0]); await p.goto(`http://localhost:${x.s.port}/`); await p.opened();
      await p.locator('#inviteNow').waitFor(); assert.equal(await p.textContent('#inviteNow'), 'Rouler à plusieurs'); assert.equal(await p.isVisible('#talk'), false, 'seul : pas de micro sans personne au bout'); assert.ok(await p.hit('music')); assert.ok(await p.hit('goto')); await p.shot('seul-' + size[0]);
      await p.tap('#inviteNow'); await p.locator('#create').waitFor(); assert.deepEqual(await p.evaluate(() => shared), []); await p.shot('seul-groupe-' + size[0]);
      // Prénom oublié : la phrase est juste sous le champ, et part dès qu'on écrit
      await p.tap('#create'); assert.match(await p.textContent('.who-row + #err'), /prénom/); await p.shot('sans-prenom-' + size[0]);
      await p.fill('#name', 'Léa'); assert.equal(await p.textContent('#err'), '');
      await p.tap('#create'); await p.waitForFunction(() => location.hash.length === 9); const code = await p.evaluate(() => location.hash);
      assert.deepEqual(await p.evaluate(() => shared), [[`http://localhost:${x.s.port}/${code}`, true]], 'l’envoi s’ouvre dans l’appui');
      // Seul dans le groupe : inviter d'abord, pas de salon. Au premier ami : le salon monte, le QR se replie, une seule fois.
      assert.equal(await p.isVisible('#party'), false); assert.equal(await p.isVisible('#qr'), true);
      const friend = await x.ws({ t: 'join', code: code.slice(1), name: 'Max' }); await p.locator('#party').waitFor(); assert.equal(await p.isVisible('#qr'), false); await p.shot('groupe-' + size[0]);
      assert.ok(await p.evaluate(() => document.querySelector('#party').getBoundingClientRect().top < document.querySelector('#bigcode').getBoundingClientRect().top));
      await p.evaluate(() => document.querySelector('#qrShow').click()); friend.tell({ t: 'pos', lat: 48.001, lon: 2, speed: 0 }); await p.waitForTimeout(900); assert.equal(await p.isVisible('#qr'), true);
      // La discussion ne dit plus « personne n'a écrit » sous un message reçu
      await p.evaluate(() => document.querySelector('#p-convoi [data-open=group]').click()); assert.match(await p.textContent('#chatNote'), /Personne/); friend.tell({ t: 'chat', text: 'Salut' }); await p.locator('#lines li').waitFor(); assert.equal(await p.textContent('#chatNote'), 'Effacé à la fin du trajet.');
      await p.context().close();
    }
    assert.deepEqual(x.bad, []);
  } finally { await x.end(); }
});

test('vote, appel à l’aide, « prêt ? » : virage, vitesse, musique et boutons restent touchables', { skip, timeout: 110_000 }, async () => {
  const x = await setup({ prenom: 'Léa' });
  try {
    for (const size of [[360, 640], [390, 844], [780, 360]]) {
      const m = await x.ws({ t: 'create', name: 'Max' }), code = m.got.find(g => g.t === 'in').code, z = size[0], p = await x.phone(size), zoe = await x.ws({ t: 'join', code, name: 'Zoé' }); // sans troisième, le vote se fermerait dès la réponse
      await p.goto(`http://localhost:${x.s.port}/#${code}`); await p.locator('#join').click(); await p.opened();
      m.tell({ t: 'pos', lat: pt(0, 520)[1], lon: 2, speed: 13, heading: 0 }); m.tell({ t: 'dest', lat: pt(0, 60000)[1], lon: pt(500, 60000)[0], name: 'Plage' }); await p.locator('#turn').waitFor();
      const driving = async why => { for (const id of ['turn', 'speed', 'music', 'stop']) assert.ok(await p.hit(id), `${z}, ${why} : #${id} caché`); }, only = async (id, why) => { await p.waitForFunction(id => !document.getElementById(id).hidden, id); await p.shot(`${why}-${z}`); };
      m.tell({ t: 'ready', ask: true }); await p.locator('#readyYes').waitFor(); await p.waitForTimeout(300); assert.ok(await p.hit('readyYes'), `${z} : « C’est bon pour moi »`); await p.shot(`pret-${z}`);
      await p.tab('menu'); await p.waitForTimeout(400); if (z < 500) assert.ok(await p.evaluate(() => document.querySelector('#p-menu').getBoundingClientRect().top >= document.querySelector('#ready').getBoundingClientRect().bottom), 'la question ne couvre pas l’onglet'); await p.shot(`pret-menu-${z}`); await p.tab('carte');
      m.tell({ t: 'vote', k: 'cafe' }); m.tell({ t: 'hazard', k: 'objet' }); await only('vote', 'vote'); await p.waitForTimeout(500); await driving('vote'); assert.ok(await p.hit('yes') && await p.hit('no')); assert.equal(await p.isVisible('#ready'), false, 'une seule question à la fois');
      await p.tap('#yes'); await p.locator('#vote.brief').waitFor(); await p.shot(`vote-repondu-${z}`);
      m.tell({ t: 'sos', on: true }); await only('sos', 'aide'); await driving('appel à l’aide'); for (const id of ['call', 'sosGo']) assert.ok(await p.hit(id), `${z} : #${id}`); const tall = await p.evaluate(() => document.querySelector('#sos').offsetHeight);
      await p.tap('#sosGo'); await p.locator('#sos.brief').waitFor(); assert.ok(await p.evaluate(() => document.querySelector('#sos').offsetHeight) <= tall); assert.ok(await p.hit('call')); await driving('en route vers lui'); await p.shot(`aide-vas-${z}`);
      await p.tab('menu'); await p.waitForTimeout(400); assert.ok(await p.hit('sosGo')); await p.locator('#urgOpen').scrollIntoViewIfNeeded(); await p.shot(`aide-menu-${z}`); assert.ok(await p.hit('urgOpen'), 'Urgence reste accessible'); await p.context().close(); m.close(); zoe.close();
    }
    assert.deepEqual(x.bad, []);
  } finally { await x.end(); }
});

test('bouton retour d’Android : ferme la fenêtre ouverte avant de réduire l’application', { skip, timeout: 60_000 }, async () => {
  const x = await setup({ prenom: 'Léa', accord: '' });
  try {
    const p = await x.phone([360, 640]); await p.addInitScript(() => { window.dit = []; window.RallypoteNatif = { dire: m => window.dit.push(JSON.parse(m).t) }; });
    await p.goto(`http://localhost:${x.s.port}/`); await p.locator('#accord[open]').waitFor(); const back = () => p.evaluate(() => { window.natifRecoit({ e: 'retour' }); return [document.querySelectorAll('dialog[open]').length, window.dit.includes('reduire')]; });
    assert.deepEqual(await back(), [0, false]); await p.locator('#history').click(); assert.deepEqual(await back(), [0, false]); assert.deepEqual(await back(), [0, true]); assert.deepEqual(x.bad, []);
  } finally { await x.end(); }
});
