import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server.js';
const until = async (f, ms = 3000) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error('rien reçu : ' + f); await new Promise(r => setTimeout(r, 15)); } };
async function phone(port, first) { const ws = new WebSocket(`ws://localhost:${port}/live`), got = []; ws.on('message', (m, bin) => bin || got.push(JSON.parse(m))); await new Promise(r => ws.on('open', r)); const send = m => ws.send(JSON.stringify(m)); send(first); const me = await until(() => got.find(m => m.t === 'in')); return { ws, got, send, me, last: t => got.filter(m => m.t === t).at(-1) }; }
import { copilot } from '../ia.js';
import { pace } from '../geo.js';
import { way } from '../public/guidage.js';
import { timeLeft } from '../public/logic.js';
import { answer, understand } from '../public/assistant.js';
import { script } from '../public/voice.js';
import { near } from '../magasins.js';
import { chatFor } from '../respect.js';
const pause = ms => new Promise(r => setTimeout(r, ms));

test('heure d’arrivée : l’autoroute et la ville comptent chacune pour leur durée ; le rond-point garde sa sortie', () => {
  const legs = [{ steps: [{ distance: 90_000, duration: 2700, maneuver: { type: 'depart' } }, { distance: 10_000, duration: 1200, maneuver: { type: 'turn', modifier: 'left' } }, { distance: 0, duration: 0, maneuver: { type: 'arrive' } }] }];
  const w = way({ line: [[7, 43], [7, 43.45], [7, 43.9]], metres: 100_000, seconds: 3900, pace: pace(legs, 100_000), steps: [['r3', 50_000, 'D6', 80], ['fin', 100_000, '']] });
  assert.ok(Math.abs(timeLeft(w, w.len * .9) - 1200) < 5); assert.ok(Math.abs(timeLeft(w, w.len * .45) - 2550) < 5); assert.equal(timeLeft(w, 0), 3900); assert.equal(Math.round(timeLeft(w, w.len)), 0);
  assert.equal(w.steps[0].ring, 80); assert.equal(timeLeft({ len: 100, seconds: 60 }, 50), 30);
});
test('vote : sans réponse des autres, rien n’est validé ; voiture changée pendant une coupure ; messages en rafale', async () => {
  const s = await startServer({ base: null, tickMs: 30, voteMs: 250 });
  try {
    const a = await phone(s.port, { t: 'create', name: 'Ana', color: 0, model: 'quartier', car: 'auto' }), b = await phone(s.port, { t: 'join', code: a.me.code, name: 'Bob', color: 1 });
    a.send({ t: 'vote', k: 'cafe' }); assert.equal((await until(() => b.last('voted'))).ok, false);
    a.send({ t: 'vote', k: 'cafe' }); await until(() => b.last('state')?.vote); b.send({ t: 'ballot', yes: true }); await until(() => b.got.filter(m => m.t === 'voted').length === 2); assert.equal(b.last('voted').ok, true);
    const back = await phone(s.port, { t: 'join', code: a.me.code, token: a.me.token, name: 'Ana', color: 0, model: 'moto', car: 'moto' }); assert.ok(back);
    await until(() => b.last('state').members.find(p => p.id === a.me.id)?.car === 'moto');
    for (let i = 0; i < 20; i++) b.send({ t: 'chat', text: 'n' + i }); await until(() => b.last('chatslow')); await pause(80); assert.equal(back.got.filter(m => m.t === 'chat').length, 12);
  } finally { s.close(); }
});
test('le serveur garde assez de messages pour un signalement, et n’en montre que 50', () => {
  const g = { members: new Map(), chat: Array.from({ length: 200 }, (_, i) => ({ id: String(i), by: 'x', text: 't' })) };
  assert.equal(chatFor(g, { id: 'y' }).length, 50); assert.equal(chatFor(g, { id: 'y' })[0].id, '150');
});
test('copilote : écho de la question, musique, modèle de secours, distances justes', async () => {
  assert.equal(answer('Réponds oui ou non'), null); assert.equal(answer('Oui, emmène-moi à l’hôpital'), 'oui'); assert.equal(answer('Non merci'), 'non');
  assert.notEqual(understand('pause musique').do, 'say'); assert.equal(understand('on fait une pause').do, 'say');
  const seen = [], ask = async (u, o) => { seen.push(JSON.parse(o.body).model); if (seen.length === 1) throw new DOMException('trop long', 'TimeoutError'); return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{"dire":"Salut","faire":"none"}' } }] }) }; };
  assert.equal((await copilot({ key: 'x', ask, url: 'http://x', model: 'a,b' }).answer({ q: 'salut' })).said, 'Salut'); assert.deepEqual(seen, ['a', 'b']);
  assert.equal(script('x est à 300 km de toi'), null); assert.ok(script('x est à 2 km de toi'));
});
test('« boulangerie paul » et « essence leclerc » cherchent l’enseigne, « boulangerie orange » la ville', async () => {
  const names = async q => (await near(q, 45.76, 4.84)).list.slice(0, 3).map(r => r.name + ' ' + r.where).join('|');
  assert.match(await names('boulangerie paul'), /^Paul .*\|Paul .*\|Paul /); assert.match(await names('essence leclerc'), /Leclerc.*\|.*Leclerc/i); assert.match(await names('boulangerie orange'), /Orange.*\|.*Orange/); assert.match(await names('pharmacie toulon'), /Toulon/);
});
