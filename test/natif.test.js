// Application Android : le pont (public/natif.js), la musique, la croix, la carte réduite et « Éteindre », avec un faux téléphone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { startServer } from '../server.js';
let chromium; for (const at of [import.meta.url, () => execFileSync('npm', ['root', '-g']).toString().trim() + '/x']) try { chromium ??= createRequire(typeof at === 'string' ? at : at())('playwright').chromium; } catch {}

async function phone(b, port, nat, hash = '', told = true) {
  const c = await b.newContext({ viewport: { width: 360, height: 680 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', geolocation: { latitude: 43.695, longitude: 7.268 }, permissions: ['geolocation'] }), p = await c.newPage(); p.setDefaultTimeout(10_000);
  p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); await p.route(u => u.hostname !== 'localhost' || u.pathname.includes('/voix/'), r => r.abort());
  await p.addInitScript(([nat, told]) => {
    localStorage.accord = '1'; if (told) localStorage.accordpos = '1'; localStorage.prenom = nat ? 'Léa' : 'Tom'; if (!nat) return; window.dits = []; let gps;
    window.RallypoteNatif = { dire: j => { const m = JSON.parse(j); dits.push(m);
      if (m.t === 'pret') setTimeout(() => natifRecoit({ e: 'droits', gps: told ? 'granted' : 'prompt', micro: 'prompt' }));
      if (m.t === 'gps') { clearInterval(gps); if (m.on) gps = setInterval(() => natifRecoit({ e: 'fix', lat: 43.695, lon: 7.268, acc: 8, v: 0, at: Date.now() }), 300); }
      if (m.t === 'dis') setTimeout(() => { natifRecoit({ e: 'dit', id: m.id, debut: true }); natifRecoit({ e: 'dit', id: m.id }); }, 50);
    } };
  }, [nat, told]);
  await p.goto(`http://localhost:${port}/${hash}`); return p;
}
const said = (p, t) => p.evaluate(t => dits.filter(m => m.t === t), t), tell = (p, m) => p.evaluate(m => natifRecoit(m), m), shown = (p, s) => p.waitForSelector(s, { state: 'visible' });

test('application Android : pont, musique, croix, carte réduite, éteindre', { skip: !chromium && 'Playwright absent', timeout: 100_000 }, async () => {
  const s = await startServer({ base: null }), b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const a = await phone(b, s.port, true); await shown(a, '#drive');
    await a.waitForFunction(() => dits.some(m => m.t === 'etat')); assert.equal((await said(a, 'gps')).at(-1).on, true); assert.equal((await said(a, 'etat')).at(-1).seul, true);
    assert.equal(await a.isHidden('#stop'), true, 'seul et sans destination : rien à quitter'); assert.equal(await a.isHidden('#install2'), true, 'déjà installée');

    // Musique : rien à l'écran tant que rien ne joue ; la fiche suit le lecteur du téléphone et le commande.
    await tell(a, { e: 'musique', apps: ['spotify'], n: 0 }); assert.equal(await a.isVisible('#music'), true, 'toujours sous la main, même quand rien ne joue');
    await tell(a, { e: 'musique', n: 1 }); await shown(a, '#music'); await a.click('#music'); assert.equal(await a.getAttribute('#musique .play', 'aria-label'), 'Pause');
    await tell(a, { e: 'musique', n: 1, joue: true, titre: 'L’aventurier', artiste: 'Indochine' }); assert.match(await a.textContent('#musique .about'), /L’aventurier.*Indochine/);
    await a.click('#musique .play'); assert.equal((await said(a, 'musique')).filter(m => m.fait !== 'etat').at(-1).fait, 'pause', 'un ordre franc'); assert.equal(await a.getAttribute('#musique .play', 'aria-label'), 'Lecture');
    await tell(a, { e: 'musique', n: 1 }); assert.equal(await a.getAttribute('#musique .play', 'aria-label'), 'Lecture', 'le lecteur met un instant à obéir : le dessin ne clignote pas'); await tell(a, { e: 'musique', n: 0 });
    await a.waitForTimeout(2200); await tell(a, { e: 'musique', n: 1 }); assert.equal(await a.getAttribute('#musique .play', 'aria-label'), 'Pause', 'relancée depuis le lecteur'); await tell(a, { e: 'musique', n: 0 }); assert.equal(await a.getAttribute('#musique .play', 'aria-label'), 'Lecture');
    await a.click('#musique .play'); assert.equal((await said(a, 'musique')).filter(m => m.fait !== 'etat').at(-1).fait, 'joue');
    await a.click('#musique [data-app=spotify]'); assert.deepEqual((await said(a, 'musique')).filter(m => m.fait !== 'etat').at(-1), { t: 'musique', fait: 'ouvre', app: 'spotify' }); await a.click('#musique .x');

    // Voix du téléphone : l'état « en train de parler » suit ses réponses.
    assert.equal(await a.evaluate(async () => { const u = new SpeechSynthesisUtterance('Tourne à droite'); u.volume = .5; const end = new Promise(r => { u.onend = r; }); speechSynthesis.speak(u); const during = speechSynthesis.speaking; await end; return during && !speechSynthesis.speaking; }), true);
    // Dictée : du faux téléphone jusqu'à la page.
    assert.deepEqual(await a.evaluate(() => { const r = new SpeechRecognition(), got = []; r.onresult = e => got.push(e.results[0][0].transcript, e.results[0].isFinal); r.onend = () => got.push('fin'); r.start(); natifRecoit({ e: 'entendu', texte: 'on arrive quand', fini: true }); natifRecoit({ e: 'sourd' }); return got; }), ['on arrive quand', true, 'fin']);

    // En groupe : la croix ouvre une fiche ; « retour » la ferme, puis réduit.
    await a.click('[data-tab=convoi]'); await a.click('#create'); await a.waitForFunction(() => location.hash.length === 9); const code = await a.evaluate(() => location.hash.slice(1));
    const t = await phone(b, s.port, false, '#' + code); await t.click('#join'); await shown(t, '#drive'); await a.waitForFunction(() => document.getElementById('online').textContent.startsWith('2/2'));
    await a.click('[data-tab=carte]'); await a.click('#stop'); await shown(a, '#stopOff'); await tell(a, { e: 'retour' }); await a.waitForSelector('#stopBox', { state: 'hidden' });
    await tell(a, { e: 'retour' }); assert.equal((await said(a, 'reduire')).length, 1);
    await a.waitForFunction(() => /Groupe de 2/.test(dits.filter(m => m.t === 'etat').at(-1).texte));

    // Petite carte : ni boutons ni fenêtres.
    await a.click('[data-tab=menu]'); await tell(a, { e: 'mini', on: true }); await a.waitForSelector('#tabs', { state: 'hidden' }); assert.equal(await a.isHidden('#p-menu'), true); assert.equal(await a.isHidden('#tools'), true); assert.equal(await a.isVisible('#map'), true); await tell(a, { e: 'mini', on: false });

    // Pas à l'écran : le trajet continue, et un appel à l'aide passe par une notification.
    await tell(a, { e: 'fond', on: true }); const g = s.groups.get(code), tom = [...g.members.values()].find(m => m.name === 'Tom'), lea = [...g.members.values()].find(m => m.name === 'Léa'), before = lea.seen;
    tom.ws.emit('message', JSON.stringify({ t: 'sos', on: true }), false); await a.waitForFunction(() => dits.some(m => m.t === 'alerte')); assert.match((await said(a, 'alerte'))[0].titre, /Tom/);
    await a.waitForTimeout(1500); assert.ok(lea.seen > before, 'la position continue d’arriver'); tom.ws.emit('message', JSON.stringify({ t: 'sos', on: false, id: tom.id }), false); await tell(a, { e: 'fond', on: false });

    // Tom quitte par la croix, dans un simple navigateur.
    await t.waitForFunction(() => !document.getElementById('drive').classList.contains('busy')); await t.click('#stop');
    assert.equal(await t.isHidden('#stopRoute'), true, 'pas chef'); await t.click('#stopYes'); await a.waitForFunction(() => document.getElementById('online').textContent.startsWith('1/1')).catch(async e => { throw new Error([...g.members.values()].map(m => m.name + m.ws?.readyState) + (await a.textContent('#online')) + (await t.evaluate(() => [document.getElementById('stopBox').open, document.getElementById('drive').className, document.getElementById('alert').textContent].join())), { cause: e }); });

    // « Éteindre » : le groupe est quitté avant qu'Android ferme tout.
    await tell(a, { e: 'eteindre' }); await a.waitForFunction(() => dits.some(m => m.t === 'fini')); assert.ok(!s.groups.get(code)?.members.size, 'groupe quitté');
    assert.deepEqual([...a.errors, ...t.errors], []);
  } finally { await b.close(); s.close(); }
});

test('application Android : la position en arrière-plan est expliquée avant la question d’Android', { skip: !chromium && 'Playwright absent', timeout: 60_000 }, async () => {
  const s = await startServer({ base: null }), b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const a = await phone(b, s.port, true, '', false); await shown(a, '#accordPos'); assert.match(await a.textContent('#accordPos'), /écran est éteint/); assert.equal((await said(a, 'gps')).length, 0, 'rien demandé avant');
    await a.click('#posYes'); await a.waitForFunction(() => dits.some(m => m.t === 'gps' && m.on)); await a.waitForSelector('#accordPos', { state: 'hidden' });
    // Refusée, puis accordée dans les réglages : le GPS repart sans rien toucher.
    await tell(a, { e: 'droits', gps: 'denied', micro: 'prompt' }); await a.evaluate(() => { window.RallypoteNatif.dire('{"t":"gps","on":false}'); dits.length = 0; }); await tell(a, { e: 'gpsnon', refus: true }); await shown(a, '#warnHow');
    await tell(a, { e: 'droits', gps: 'granted', micro: 'prompt' }); await a.waitForFunction(() => dits.some(m => m.t === 'gps' && m.on));
    // Deux verrous d'écran : libérer l'ancien deux fois n'éteint pas le nouveau.
    assert.equal(await a.evaluate(async () => { const x = await navigator.wakeLock.request('screen'); const y = await navigator.wakeLock.request('screen'); dits.length = 0; await x.release(); await x.release(); const n = dits.length; await y.release(); return n * 10 + dits.length; }), 1);
    assert.deepEqual(a.errors, []);
  } finally { await b.close(); s.close(); }
});
