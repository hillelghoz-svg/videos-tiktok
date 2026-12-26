// « Notre année » et carte d'invitation, puis l'arrivée sur un ordinateur. Sans Playwright sur la machine, les essais à l'écran sont sautés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
import { cells, yearly } from '../public/souvenirs.js';
let chromium; try { chromium = createRequire(import.meta.url)(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim() + '/playwright').chromium; } catch {}
const SHOTS = process.env.CAPTURES, shot = async (p, n) => { if (SHOTS) { await p.waitForTimeout(700); await p.screenshot({ path: `${SHOTS}/${n}.png` }); } };
const line = Array.from({ length: 60 }, (_, i) => [7.2 + i * .004, 43.7 + Math.sin(i / 8) * .03]), at = (...d) => new Date(...d).getTime(), NOW = at(2026, 11, 26);
const trip = (start, o) => ({ start, id: start, ms: 3e6, m: 20_000, stops: 1, stopped: 0, pts: line, friends: ['Léa'], far: {}, dest: null, ...o });

test('notre année : rien, une virée, tout seul, janvier, amis comptés une fois', () => {
  assert.equal(yearly([], NOW), null); assert.equal(yearly([trip(at(2026, 5, 1), { demo: true }), trip(at(2026, 5, 2), { m: 400 }), trip(at(2025, 5, 2))], NOW), null, 'démo, tour de parking, année d’avant');
  const one = yearly([trip(at(2026, 5, 1))], NOW); assert.equal(one.title, 'Notre année 2026'); assert.equal(one.alt, 'Notre année 2026 : 1 virée, 20 km, avec Léa.');
  const alone = yearly([trip(at(2026, 5, 1), { friends: [] })], NOW); assert.equal(alone.title, 'Mon année 2026'); assert.deepEqual(alone.friends, []);
  const y = yearly([trip(at(2026, 8, 1), { ids: { a1: 'Léa B' }, friends: ['Léa B', 'Max'], m: 50_000 }), trip(at(2026, 4, 1), { ids: { a1: 'Léa' } }), trip(at(2026, 6, 1), { friends: [], m: 90_000 })], NOW);
  assert.deepEqual(y.friends, [['Léa B', 2], ['Max', 1]]); assert.equal(y.m, 70_000, 'seulement les virées à plusieurs'); assert.equal(y.longest.m, 50_000);
  assert.equal(yearly([trip(at(2027, 0, 3)), trip(at(2026, 5, 1))], at(2027, 0, 5)).year, 2026); assert.equal(yearly([trip(at(2027, 1, 3)), trip(at(2026, 5, 1))], at(2027, 1, 5)).year, 2027); assert.equal(yearly([trip(at(2027, 0, 3))], at(2027, 0, 5)).year, 2027);
  assert.match(yearly(Array.from({ length: 50 }, (_, i) => trip(at(2026, 5, 1) + i)), NOW).note, /50 dernières/); assert.doesNotMatch(one.note, /50/);
  for (let n = 0; n <= 12; n++) { const l = cells(n); assert.equal(l.length, n); for (const b of l) assert.ok(b.x - b.w / 2 > 20 && b.x + b.w / 2 < 1060 && b.y - b.h / 2 > 60 && b.y + b.h / 2 < 1010, `case hors cadre à ${n}`); }
});

const errors = [];
async function page(b, s, size, o = {}, saved = {}) {
  const c = await b.newContext({ viewport: size, geolocation: { latitude: 43.7, longitude: 7.26 }, permissions: ['geolocation', 'clipboard-read', 'clipboard-write'], locale: 'fr-FR', serviceWorkers: 'block', reducedMotion: 'reduce', ...o }); await c.route(u => u.hostname !== 'localhost', r => r.abort());
  await c.addInitScript(l => { for (const [k, v] of Object.entries({ mainslibres: '0', voix: 'muet', ...l })) if (localStorage.getItem(k) == null) localStorage.setItem(k, v); window.sent = []; Navigator.prototype.canShare = () => true; Navigator.prototype.share = async m => { window.sent.push({ text: m.text, file: m.files?.[0]?.name, size: m.files?.[0]?.size }); }; }, saved);
  const p = await c.newPage(); p.setDefaultTimeout(15_000); p.on('pageerror', e => errors.push(e.message)); return p;
}
const drawn = p => p.waitForFunction(() => { const i = document.querySelector('#souvenirPic'); return i.src && i.complete && i.naturalWidth === 1080 && !document.querySelector('#souvenirSend').disabled; });
test('à l’écran : affiche de l’année et carte d’invitation, partagées sans adresse', { skip: !chromium && 'Playwright absent', timeout: 120_000 }, async () => {
  const s = await startServer({ base: null }), b = await chromium.launch(), url = `http://localhost:${s.port}/`, year = new Date().getMonth() ? new Date().getFullYear() : new Date().getFullYear() - 1;
  const trajets = JSON.stringify(Array.from({ length: 7 }, (_, i) => trip(at(year, 0, 3 + i * 3), { pts: line.map(([x, y]) => [x, y + x * i * .1]), m: 15_000 + i * 9000, dest: i % 2 ? 'Menton' : '12 rue des Lilas' })));
  try {
    for (const [w, h] of [[360, 640], [390, 844], [780, 360]]) {
      const p = await page(b, s, { width: w, height: h }, { isMobile: true, hasTouch: true }, { accord: '1', prenom: 'Camille', trajets }); await p.goto(url); await p.waitForSelector('#drive:not([hidden])');
      await p.evaluate(() => document.querySelector('#tripsOpen').click()); await p.locator('#yearOpen').waitFor(); assert.equal(await p.textContent('#yearOpen'), `Notre année ${year} en affiche`); await shot(p, `trajets-${w}`);
      await p.click('#yearOpen'); await drawn(p); await shot(p, `annee-${w}`); assert.doesNotMatch(await p.getAttribute('#souvenirPic', 'alt'), /Lilas|km\/h/);
      await p.click('#souvenirSend'); const [f] = await p.evaluate(() => window.sent); assert.equal(f.file, `notre-annee-${year}.png`); assert.ok(f.size > 100_000);
      assert.ok(await p.evaluate(() => { const r = document.querySelector('#souvenirSend').getBoundingClientRect(); return r.bottom <= innerHeight + 1 || document.querySelector('#souvenir').scrollHeight > document.querySelector('#souvenir').clientHeight; }), 'bouton atteignable');
      if (w === 360) { // la carte d'une sortie
        await p.evaluate(async t => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); const { ask, ensure } = await import('./social.js'); await ensure(); const o = await ask('outings', { what: 'plan', title: 'Balade du dimanche', at: t, place: '12 rue des Lilas, Nice', text: '' }); (await import('./outing.js')).openOuting(o.id); }, Date.now() + 3 * 864e5);
        await p.getByText('Envoyer une carte d’invitation').click(); await drawn(p); await shot(p, 'invitation-360'); assert.match(await p.textContent('#souvenirNote'), /lieu n’est pas/);
        await p.click('#souvenirSend'); const m = await p.evaluate(() => window.sent.at(-1)); assert.equal(m.file, 'invitation.jpg'); assert.match(m.text, /^Camille t’invite : Balade du dimanche, .+ Tu viens \? http.+#s=/); assert.doesNotMatch(m.text, /Lilas/);
        await p.getByText('Le lien est copié').waitFor(); assert.equal(await p.evaluate(() => navigator.clipboard.readText()), m.text); // les messageries qui perdent le texte
      }
      await p.context().close();
    }
    const p = await page(b, s, { width: 390, height: 844 }, {}, { accord: '1' }); await p.goto(url); await p.waitForSelector('#drive:not([hidden])'); await p.evaluate(() => document.querySelector('#tripsOpen').click()); await p.getByText('Ta première virée').waitFor(); assert.equal(await p.locator('#yearOpen').isVisible(), false, 'rien roulé : rien à montrer');
    assert.deepEqual(errors, []);
  } finally { await b.close(); s.close(); }
});
test('ordinateur : le téléphone d’abord, ni accord ni position ; téléphones, tablettes et invités ne le voient pas', { skip: !chromium && 'Playwright absent', timeout: 120_000 }, async () => {
  const s = await startServer({ base: null }), b = await chromium.launch(), url = `http://localhost:${s.port}/`, BIG = { width: 1440, height: 900 }, desk = p => p.locator('#desk').isVisible();
  try {
    const p = await page(b, s, BIG); await p.goto(url); await p.locator('#deskQr svg').waitFor(); await p.waitForTimeout(2500); assert.equal(await p.locator('dialog[open]').count(), 0, 'rien ne couvre la page'); assert.equal(s.groups.size, 0, 'aucun trajet lancé'); assert.equal(await p.locator('#create').isVisible(), false); await shot(p, 'bureau-1440');
    await p.setViewportSize({ width: 1024, height: 640 }); await shot(p, 'bureau-1024'); assert.ok(await p.evaluate(() => document.querySelector('#deskStay').getBoundingClientRect().bottom <= innerHeight)); await p.setViewportSize(BIG);
    await p.click('#deskStay'); await p.waitForSelector('#accord[open]'); await p.click('#accordNo'); assert.equal(await desk(p), false); await p.locator('#create').waitFor(); await p.reload(); await p.locator('#deskQr svg').waitFor();
    await p.click('#deskStay'); await p.click('#accordYes'); await p.waitForSelector('#drive:not([hidden])'); await p.reload(); await p.waitForSelector('#drive:not([hidden])'); assert.equal(await desk(p), false, 'déjà accepté : la carte, comme avant');
    const t = await page(b, s, BIG); await t.goto(url); await t.click('#deskTry'); await t.waitForSelector('#drive:not([hidden])'); assert.equal(await t.locator('#accord[open]').count(), 0);
    const code = [...s.groups.keys()][0], i = await page(b, s, BIG); await i.goto(url + '#' + code); await i.locator('#guest').waitFor(); await i.locator('#join').waitFor(); await i.waitForTimeout(1500); assert.equal(await desk(i), false, 'une invitation passe avant'); await shot(i, 'bureau-invite');
    const w = await page(b, s, BIG); await w.goto(url); await w.locator('#deskQr svg').waitFor(); await w.evaluate(c => { location.hash = c; }, code); await w.locator('#join').waitFor(); assert.equal(await desk(w), false);
    for (const [size, o] of [[{ width: 1180, height: 820 }, { isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15' }], [{ width: 980, height: 640 }, { hasTouch: true, userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Safari/537.36' }], [{ width: 844, height: 390 }, {}]]) {
      const q = await page(b, s, size, o, { offre: JSON.stringify({ n: 9, at: 0 }) }); await q.goto(url); await q.waitForSelector('#accord[open]'); assert.equal(await desk(q), false, JSON.stringify(size)); await q.context().close();
    }
    assert.deepEqual(errors, []);
  } finally { await b.close(); s.close(); }
});
test('recherche et partage : robots, plan du site, titre, aperçu', async () => {
  const s = await startServer({ base: null }), get = async p => { const r = await fetch(`http://localhost:${s.port}/${p}`); return { ok: r.status === 200, type: r.headers.get('content-type'), text: await r.text() }; };
  try {
    const r = await get('robots.txt'), m = await get('sitemap.xml'), h = await get(''); assert.ok(r.ok && m.ok); assert.match(r.type, /text\/plain/); assert.match(m.type, /xml/); assert.match(r.text, /^Sitemap: https:\/\/rallypote\.com\/sitemap\.xml$/m); assert.doesNotMatch(r.text, /^Disallow: \S/m);
    for (const [, u] of m.text.matchAll(/<loc>https:\/\/rallypote\.com\/(.*?)<\/loc>/g)) assert.ok((await get(u)).ok, u);
    assert.match(h.text, /<title>Rallypote, le GPS pour rouler entre amis<\/title>/); assert.match(h.text, /rel="canonical" href="https:\/\/rallypote\.com\/"/); const [, d] = /name="description" content="(.*?)"/.exec(h.text); assert.ok(d.length > 70 && d.length <= 160, String(d.length));
    const [, img] = /og:image" content="https:\/\/rallypote\.com\/(.*?)"/.exec(h.text); assert.equal((await get(img)).type, 'image/jpeg'); assert.match((await get('moderation.html')).text, /noindex|^$/);
  } finally { s.close(); }
});
