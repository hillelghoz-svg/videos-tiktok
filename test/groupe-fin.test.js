import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server.js';
import { script, PHRASES } from '../public/voice.js';
import { inFrance } from '../public/france.js';

const KEY = 'une-cle-de-moderation', NICE = { t: 'pos', lat: 43.7, lon: 7.26, speed: 0 };
async function phone(s, hello) {
  const ws = new WebSocket(`ws://localhost:${s.port}/live`), got = [], p = { ws, got, send: m => ws.send(JSON.stringify(m)), shut: 0 };
  ws.on('message', (d, bin) => { if (!bin) { const m = JSON.parse(d); if (m.t === 'state') p.state = m; if (m.t === 'in') p.me = m; got.push(m); } }); ws.on('close', c => { p.shut = c; });
  p.until = async (f, why = String(f)) => { const end = Date.now() + 4000; for (;;) { const r = f(p); if (r) return r; if (Date.now() > end) throw new Error('rien reçu : ' + why); await new Promise(ok => setTimeout(ok, 15)); } };
  p.has = (t, f = () => true) => p.until(() => got.find(m => m.t === t && f(m)), t);
  await new Promise(r => ws.on('open', r)); p.send(hello); await p.until(() => p.me && p.state); return p;
}
const run = (name, opts, f) => test(name, async () => { const s = await startServer({ tickMs: 25, base: null, modKey: KEY, ...opts }); try { await f(s, async (a, n) => phone(s, { t: 'join', code: a.me.code, name: n }), await phone(s, { t: 'create', name: 'Léa' })); } finally { s.close(); } });
const calm = () => new Promise(r => setTimeout(r, 120));

run('départ volontaire annoncé aux autres, appel à l’aide compris', {}, async (s, join, a) => {
  const b = await join(a, 'Tom'), c = await join(a, 'Inès'); b.send({ t: 'leave' }); assert.equal((await a.has('left')).name, 'Tom');
  c.send({ t: 'sos', on: true, n: 'x' }); await a.until(() => a.state.members.some(p => p.sos)); c.send({ t: 'leave' }); assert.equal((await a.has('sosleft')).name, 'Inès'); assert.equal(a.got.filter(m => m.t === 'left').length, 1);
});
run('consignes : chef et bras droit seulement ; l’envoi est confirmé à son auteur', {}, async (s, join, a) => {
  const b = await join(a, 'Tom'); b.send({ t: 'say', k: 'arret' }); await calm(); assert.ok(!a.got.some(m => m.t === 'said'));
  a.send({ t: 'say', k: 'arret' }); assert.equal((await b.has('said')).k, 'arret'); await a.has('sent', m => m.k === 'arret'); a.send({ t: 'say', k: 'arret', r: 1 }); assert.equal((await a.has('noted', m => m.r === 1)).no, 'vite'); assert.equal(b.got.filter(m => m.t === 'said').length, 1, 'la même consigne, une fois par cinq secondes');
  a.send({ t: 'say', k: 'repart', r: 2 }); assert.ok(!(await a.has('noted', m => m.r === 2)).no); await b.has('said', m => m.k === 'repart');
  b.send({ t: 'say', k: 'attendez' }); await b.has('sent', m => m.k === 'attendez'); await a.has('said', m => m.k === 'attendez');
});
run('terminer pour tous : deux minutes, chacun peut refuser, puis tout s’arrête', { finishMs: 400 }, async (s, join, a) => {
  const b = await join(a, 'Tom'); b.send({ t: 'finish' }); await calm(); assert.ok(!a.got.some(m => m.t === 'finish'));
  a.send({ ...NICE, speed: 12 }); await a.until(() => a.state.members[0].speed > 1 || a.got.some(m => m.t === 'pos')); a.send({ t: 'finish' }); assert.equal((await a.has('nofinish')).why, 'roule');
  a.send(NICE); a.send({ t: 'finish' }); assert.equal((await b.has('finish')).name, 'Léa'); await b.until(() => b.state.ends?.over); b.send({ t: 'stay' }); await a.has('stayed'); await new Promise(r => setTimeout(r, 600)); assert.equal(b.shut, 0); assert.ok(!b.state.ends);
  a.send({ t: 'finish' }); await b.until(() => b.shut); assert.equal(b.shut, 4002); assert.equal(s.groups.size, 0);
});
run('un appel à l’aide empêche de terminer', { finishMs: 300 }, async (s, join, a) => {
  const b = await join(a, 'Tom'); a.send({ t: 'finish' }); await b.has('finish'); b.send({ t: 'sos', on: true, n: 'y' }); await a.until(() => a.state.members.some(p => p.sos)); await new Promise(r => setTimeout(r, 500)); assert.equal(a.shut, 0); a.send({ t: 'finish' }); assert.equal((await a.has('nofinish')).why, 'aide');
});
run('un problème, une idée : sans compte, anonyme, lisible avec la clé', {}, async s => {
  const url = `http://localhost:${s.port}/api/`, put = (b, h = {}) => fetch(url + 'avis', { method: 'POST', body: JSON.stringify(b), headers: h });
  assert.equal((await put({ why: 'idee', text: 'Un mode nuit', group: true })).status, 200); assert.equal((await put({ text: ' ' })).status, 400); assert.equal((await put({ text: 'non' }, { origin: 'https://ailleurs.fr' })).status, 403);
  const r = await fetch(url + 'moderation', { headers: { authorization: 'Bearer ' + KEY } }), l = await r.json(); assert.equal(l.length, 1); assert.equal(l[0].place, 'avis'); assert.equal(l[0].text, 'Un mode nuit'); assert.match(l[0].proof[0].text, /^Version .{6}, en groupe/); assert.ok(Number(r.headers.get('x-trafic')) >= 0);
  let last; for (let i = 0; i < 11; i++) last = await put({ text: 'encore' }); assert.equal(last.status, 429);
});
run('messages de Rallypote : écrits avec la clé, lus par tous', {}, async s => {
  const url = `http://localhost:${s.port}/api/`, mod = (b, key = KEY) => fetch(url + 'moderation', { method: 'POST', body: JSON.stringify(b), headers: { authorization: 'Bearer ' + key } }), read = async p => (await fetch(url + p)).json();
  assert.deepEqual(await read('nouvelles'), []); assert.equal((await read('infos')).news, 0);
  assert.equal((await mod({ what: 'tell', text: 'Bonjour' }, 'mauvaise-cle-de-moderation')).status, 401); assert.equal((await mod({ what: 'tell', text: ' ' })).status, 400); assert.deepEqual(await read('nouvelles'), []);
  assert.equal((await mod({ what: 'tell', text: '<b>Bonnes</b> fêtes' })).status, 200); const [m] = await read('nouvelles'); assert.equal(m.text, '<b>Bonnes</b> fêtes'); assert.equal((await read('infos')).news, m.at);
  assert.deepEqual(await (await mod({ what: 'untell', id: m.id })).json(), []); assert.deepEqual(await read('nouvelles'), []);
});
run('sans clé de modération : pas d’avis', { modKey: '' }, async s => assert.equal((await fetch(`http://localhost:${s.port}/api/avis`, { method: 'POST', body: '{"text":"bonjour"}' })).status, 404));
run('fichiers servis compressés, identiques', {}, async s => {
  const get = e => fetch(`http://localhost:${s.port}/app.js`, { headers: { 'accept-encoding': e } }), z = await get('gzip'), n = await get('identity'); assert.equal(z.headers.get('content-encoding'), 'gzip'); assert.equal(n.headers.get('content-encoding'), null); assert.equal(await z.text(), await n.text());
  for (let i = 0; i < 2; i++) assert.match(await (await fetch(`http://localhost:${s.port}/`)).text(), /<html/);
});
test('zones de prudence : France seulement', () => { for (const [lat, lon] of [[43.7, 7.26], [48.85, 2.35], [41.92, 8.74]]) assert.ok(inFrance({ lat, lon })); for (const [lat, lon] of [[46.2, 6.14], [43.73, 7.42], [45.46, 9.19], [51.13, 1.31]]) assert.ok(!inFrance({ lat, lon })); assert.ok(!inFrance({})); });
test('voix des nouvelles phrases', () => {
  assert.deepEqual(script('Zone de prudence, ralentis'), ['prudence']); assert.deepEqual(script('Sam a quitté le groupe').slice(1), ['quitte']); assert.deepEqual(script('Sam termine la sortie dans deux minutes'), ['fin']);
  assert.equal(script('Sam : On s’arrête au prochain endroit sûr')[1], 'dit-arret'); assert.equal(script('Sam : On repart')[1], 'dit-repart'); assert.equal(script('Sam signale une zone de prudence')[1], 'signale-prudence'); for (const v of Object.values(PHRASES)) assert.ok(!/contrôle/i.test(v));
});
