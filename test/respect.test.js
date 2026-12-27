import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { PGlite } from '@electric-sql/pglite';
import { startServer } from '../server.js';
import { openStore, move } from '../store.js';

const KEY = 'une-cle-de-moderation';
const bases = { sqlite: async () => undefined, postgres: async () => { const p = new PGlite(); return { all: async (q, v) => (await p.query(q, v)).rows, close: () => p.close() }; } };
// Un téléphone : `until` attend un message sans durée fixe, `calm` laisse passer un aller-retour complet avant de vérifier qu'il n'y a rien.
async function phone(s, hello) {
  const ws = new WebSocket(`ws://localhost:${s.port}/live`), got = [], snd = []; let wake = () => {};
  const p = { ws, got, snd, send: m => ws.send(JSON.stringify(m)), state: null, me: null };
  ws.on('message', (d, bin) => { if (bin) snd.push(d[0]); else { const m = JSON.parse(d); if (m.t === 'state') p.state = m; if (m.t === 'in') p.me = m; got.push(m); } wake(); });
  p.until = async f => { const end = Date.now() + 4000; for (;;) { const r = f(p); if (r) return r; if (Date.now() > end) throw new Error('rien reçu : ' + f); await new Promise(ok => { wake = ok; setTimeout(ok, 25); }); } };
  p.has = f => p.until(() => got.find(f));
  await new Promise(r => ws.on('open', r)); p.send(hello); await p.until(() => p.me || got.some(m => m.t === 'no')); return p;
}
const calm = async (from, to) => { const k = Math.random().toString(36).slice(2); from.send({ t: 'chat', text: k }); await Promise.all(to.map(p => p.has(m => m.text === k))); };

for (const [kind, make] of Object.entries(bases)) {
  const run = (name, f, opts) => test(`${kind} : ${name}`, async () => {
    const db = await make(), s = await startServer({ tickMs: 30, base: null, db, modKey: KEY, ...opts });
    const api = async (path, key, body, method = body ? 'POST' : 'GET') => { const r = await fetch(`http://localhost:${s.port}/api/${path}`, { method, headers: key ? { authorization: 'Bearer ' + key } : {}, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => null) }; };
    const sign = async name => (await api('account', null, { name, skin: 3 })).body;
    try { await f(api, sign, s); } finally { s.close(); await db?.close(); }
  });
  const friends = async (api, a, b) => { await api('friends', a.key, { code: b.me.code }); await api('friends', b.key, { code: a.me.code, what: 'yes' }); };

  run('bloquer : plus amis, plus de messages, plus d’invitations ; débloquer rend tout possible', async (api, sign) => {
    const a = await sign('Ana'), b = await sign('Bob'); await friends(api, a, b); await api('talk', b.key, { with: a.me.code, text: 'pénible' });
    const at = Date.now() + 3600_000, o = (await api('outings', a.key, { what: 'plan', title: 'Balade', at, place: 'Nice' })).body, p = (await api('outings', b.key, { what: 'plan', title: 'Mer', at, place: 'Menton' })).body;
    await api('outings', b.key, { what: 'come', id: o.id, answer: 'yes' }); await api('outings', a.key, { what: 'start', id: o.id, code: 'ABCDEFGH' });
    assert.equal((await api('blocks', a.key, { code: a.me.code })).status, 404); assert.equal((await api('blocks', a.key, { code: b.me.code })).body.ok, true);
    assert.deepEqual((await api('blocks', a.key)).body, [{ code: b.me.code, name: 'Bob', skin: 3 }]); assert.deepEqual((await api('blocks', b.key)).body, [], 'rien ne dit à Bob qu’il est bloqué');
    for (const [x, y] of [[a, b], [b, a]]) { assert.equal((await api('friends', x.key)).body.length, 0); assert.equal((await api('talk', x.key, { with: y.me.code, text: 'coucou' })).status, 403); }
    assert.equal((await api('friends', b.key, { code: a.me.code })).body.why, 'sent'); assert.equal((await api('me', a.key)).body.fresh.asks, 0);
    assert.equal((await api('friends', a.key, { code: b.me.code })).body.why, 'blocked');
    for (const [k, i] of [[b.key, o.id], [a.key, p.id]]) { assert.equal((await api('outing?id=' + i, k)).status, 404); assert.equal((await api('outings', k, { what: 'come', id: i, answer: 'yes' })).status, 400); }
    assert.ok(!(await api('outings', b.key)).body.some(x => x.code), 'le code du groupe ne lui est plus donné');
    await api('blocks', a.key, { code: b.me.code, on: false }); assert.equal((await api('blocks', a.key)).body.length, 0); assert.equal((await api('outing?id=' + o.id, b.key)).status, 200);
    assert.equal((await api('friends', a.key, { code: b.me.code })).body.why, 'ok');
  });
  run('refuser un ami ne bloque pas dans un groupe', async (api, sign, s) => {
    const a = await sign('Ana'), b = await sign('Bob'); await api('friends', b.key, { code: a.me.code }); await api('friends', a.key, { code: b.me.code, what: 'no' });
    const x = await phone(s, { t: 'create', name: 'Ana', key: a.key }), y = await phone(s, { t: 'join', code: x.me.code, name: 'Bob', key: b.key }); await x.until(p => p.state?.members[1]?.uid);
    await calm(y, [x]); assert.ok(!x.got.some(m => m.t === 'blocked'));
  });
  run('bloquer en groupe : voix et messages coupés dans les deux sens, position et SOS toujours visibles, retenu au trajet suivant', async (api, sign, s) => {
    const [a, b, c] = [await sign('Ana'), await sign('Bob'), await sign('Zoé')];
    const x = await phone(s, { t: 'create', name: 'Ana', key: a.key }), y = await phone(s, { t: 'join', code: x.me.code, name: 'Bob', key: b.key }), z = await phone(s, { t: 'join', code: x.me.code, name: 'Zoé', key: c.key });
    await x.until(p => p.state?.members.filter(m => m.uid).length === 3);
    y.send({ t: 'chat', text: 'avant' }); await x.has(m => m.text === 'avant');
    x.send({ t: 'block', id: y.me.id, on: true }); assert.equal((await x.has(m => m.t === 'blocked' && m.id === y.me.id && m.kept)).ids[0], y.me.id);
    y.send({ t: 'say', k: 'pause' }); y.send({ t: 'chat', text: 'tu m’entends ?' }); await calm(z, [x]); await calm(x, [z]); y.send({ t: 'salon', on: true, mic: true }); x.send({ t: 'salon', on: true, mic: true }); z.send({ t: 'salon', on: true, mic: true }); await z.until(p => p.state.members.every(m => m.salon === 2));
    assert.ok(!x.got.some(m => m.text === 'tu m’entends ?' || m.t === 'said')); assert.equal(y.got.filter(m => m.t === 'chat' && m.by === x.me.id).length, 0); assert.ok(!y.got.some(m => m.t === 'blocked'), 'Bob n’est pas prévenu');
    y.ws.send(Buffer.alloc(803)); x.ws.send(Buffer.alloc(803)); await z.until(p => p.snd.length === 2); await calm(z, [x, y]); assert.equal(x.snd.length + y.snd.length, 0, 'salon');
    y.send({ t: 'talk', on: true }); await z.has(m => m.t === 'talk' && m.on.length); y.ws.send(Buffer.alloc(800)); await z.until(p => p.snd.length === 3); await calm(z, [x]); assert.equal(x.snd.length, 0, 'talkie');
    y.send({ t: 'thank', id: x.me.id, k: 'guide' }); y.send({ t: 'pos', lat: 43.7, lon: 7.2 }); y.send({ t: 'sos', on: true });
    const seen = await x.until(p => p.state.members.find(m => m.id === y.me.id && m.sos?.lat)); assert.equal(seen.lat, 43.7); assert.ok(!x.got.some(m => m.t === 'podium'));
    // Zoé écrit : son message part avec l'historique, sans ceux de Bob pour Ana.
    const w = await phone(s, { t: 'join', code: x.me.code, name: 'Ana', token: x.me.token, key: a.key }), h = await w.has(m => m.t === 'chats'); assert.ok(h.list.length && !h.list.some(l => l.by === y.me.id)); assert.ok(!JSON.stringify(h).includes('"who"'));
    // Un autre groupe, un autre jour : le blocage revient de la base, et l'historique est filtré dès l'entrée.
    const p = await phone(s, { t: 'create', name: 'Zoé' }), q = await phone(s, { t: 'join', code: p.me.code, name: 'Bob', key: b.key }); await p.until(r => r.state?.members[1]?.uid); q.send({ t: 'chat', text: 'secret' }); await p.has(m => m.text === 'secret'); p.send({ t: 'chat', text: 'bonjour' }); await q.has(m => m.text === 'bonjour');
    const r = await phone(s, { t: 'join', code: p.me.code, name: 'Ana', key: a.key }); assert.deepEqual((await r.has(m => m.t === 'chats')).list.map(l => l.text), ['bonjour']); assert.deepEqual((await r.has(m => m.t === 'blocked')).ids, [q.me.id]);
    r.send({ t: 'block', id: q.me.id, on: false }); await r.has(m => m.t === 'blocked' && m.on === false); await calm(q, [r]); assert.equal((await api('blocks', a.key)).body.length, 0);
  });
  run('bloquer avant que les comptes soient reconnus : gardé quand ils arrivent', async (api, sign, s) => {
    const a = await sign('Ana'), b = await sign('Bob'), x = await phone(s, { t: 'create', name: 'Ana' }), y = await phone(s, { t: 'join', code: x.me.code, name: 'Bob' });
    x.send({ t: 'block', id: y.me.id }); assert.equal((await x.has(m => m.t === 'blocked' && m.id)).kept, false);
    x.send({ t: 'face', key: a.key }); y.send({ t: 'face', key: b.key }); const end = Date.now() + 3000; let l; do l = (await api('blocks', a.key)).body; while (!l.length && Date.now() < end); assert.equal(l[0].name, 'Bob');
  });
  run('signaler : le serveur joint les messages, la page de traitement demande la clé', async (api, sign, s) => {
    const a = await sign('Ana'), b = await sign('Bob'), x = await phone(s, { t: 'create', name: 'Ana', key: a.key }), y = await phone(s, { t: 'join', code: x.me.code, name: 'Bob', key: b.key }); await x.until(p => p.state?.members[1]?.uid);
    x.send({ t: 'chat', text: 'mon message à moi' }); await y.has(m => m.text === 'mon message à moi'); for (const text of ['un', 'insulte', 'trois']) y.send({ t: 'chat', text }); const bad = await x.has(m => m.text === 'insulte'); await x.has(m => m.text === 'trois');
    x.send({ t: 'report', id: y.me.id, line: bad.id, why: 'insultes', text: ' voilà ' }); assert.equal((await x.has(m => m.t === 'reported')).ok, true); assert.ok(!y.got.some(m => m.t === 'reported'));
    x.got.length = 0; x.send({ t: 'report', id: y.me.id, why: 'nimporte' }); assert.equal((await x.has(m => m.t === 'reported')).ok, false);
    await friends(api, a, b); await api('talk', b.key, { with: a.me.code, text: 'message privé' }); await api('talk', a.key, { with: b.me.code, text: 'ma réponse' });
    assert.equal((await api('report', a.key, { code: b.me.code, why: 'harcelement' })).status, 200); assert.equal((await api('report', a.key, { code: a.me.code, why: 'autre' })).status, 404); assert.equal((await api('report', null, { code: b.me.code, why: 'autre' })).status, 401);
    const o = (await api('outings', b.key, { what: 'plan', title: 'Course folle', at: Date.now() + 9e6, place: 'Nice' })).body; await api('report', a.key, { outing: o.id, why: 'danger' });
    assert.equal((await api('moderation')).status, 401); assert.equal((await api('moderation', 'x'.repeat(20))).status, 401); assert.equal((await api('moderation', a.key)).status, 401);
    const l = (await api('moderation', KEY)).body, by = k => l.find(r => r.place === k); assert.equal(l.length, 3);
    assert.deepEqual(by('groupe').proof.map(p => [p.text, !!p.this]), [['un', false], ['insulte', true], ['trois', false]]); assert.equal(by('groupe').text, 'voilà'); assert.equal(by('groupe').name, 'Bob'); assert.equal(by('groupe').n, 3);
    assert.deepEqual(by('messages').proof.map(p => p.text), ['message privé']); assert.equal(by('sortie').proof[0].text, 'Course folle'); assert.ok(!JSON.stringify(l).includes(a.me.code));
    assert.equal((await api('moderation', KEY, { id: by('groupe').id, what: 'clean' })).body.at(-1).done, true); assert.equal((await api('me', b.key)).body.me.name, 'Anonyme'); await x.until(p => p.state.members.some(m => m.name === 'Anonyme'));
    // Ana efface son compte : le signalement reste, sans lien avec elle.
    await api('me', a.key, null, 'DELETE'); const left = (await api('moderation', KEY)).body; assert.equal(left.length, 3); assert.ok(left.every(r => r.by === null));
    await api('moderation', KEY, { id: by('messages').id, what: 'erase' }); assert.equal((await api('me', b.key)).status, 401);
  });
  run('compte supprimé : ses messages quittent le groupe ouvert', async (api, sign, s) => {
    const a = await sign('Ana'), x = await phone(s, { t: 'create', name: 'Ana', key: a.key }); await x.until(p => p.state?.members[0].uid); await calm(x, [x]);
    const y = await phone(s, { t: 'join', code: x.me.code, name: 'Bob' }); await y.has(m => m.t === 'chats');
    await api('me', a.key, null, 'DELETE'); const z = await phone(s, { t: 'join', code: x.me.code, name: 'Zoé' }); await calm(y, [z]); assert.ok(!z.got.some(m => m.t === 'chats')); assert.ok(!z.state.members[0].uid);
  });
}
test('signalements : gardés 90 jours, effacés ensuite', async () => {
  const p = new PGlite(), db = { all: async (q, v) => (await p.query(q, v)).rows, close: () => p.close() }, s = await openStore(null, db);
  const old = await s.report({ place: 'groupe', why: 'autre', name: 'Bob' }), id = await s.report({ place: 'groupe', why: 'autre', name: 'Max' });
  await db.all('UPDATE reports SET at = $1 WHERE id = $2', [Date.now() - 91 * 864e5, old]); await db.all('UPDATE reports SET at = $1 WHERE id = $2', [Date.now() - 89 * 864e5, id]);
  await s.sweep(); assert.deepEqual((await s.reports()).map(r => r.name), ['Max']);
  // Déménagement depuis une base d'avant ces tables : il ne doit pas échouer.
  const q = new PGlite(), to = { all: async (x, v) => (await q.query(x, v)).rows, close: () => q.close() }; await openStore(null, to); await db.all('DROP TABLE blocks'); await db.all('DROP TABLE reports');
  assert.equal((await move(db, to)).accounts, 0); await p.close(); await q.close();
});
test('sans clé de modération : page introuvable, signalements gardés quand même', async () => {
  const s = await startServer({ base: null, modKey: '' }), at = p => fetch(`http://localhost:${s.port}${p}`);
  try {
    for (const p of ['/moderation', '/moderation.html', '/moderation.js', '/api/moderation']) assert.equal((await at(p)).status, 404, p);
    const x = await phone(s, { t: 'create', name: 'Ana' }), y = await phone(s, { t: 'join', code: x.me.code, name: 'Bob' }); x.send({ t: 'report', id: y.me.id, why: 'autre' }); assert.equal((await x.has(m => m.t === 'reported')).ok, true);
    const { version, ...infos } = await (await at('/api/infos')).json(); assert.match(version, /^.{6}$/); assert.deepEqual(infos, { contact: '', owner: '', ia: false, reports: false, news: 0, old: false });
    for (const p of ['/confidentialite', '/regles', '/suppression']) for (const e of ['', '.html']) { const r = await at(p + e); assert.equal(r.status, 200, p + e); assert.match(r.headers.get('content-type'), /html/); }
  } finally { s.close(); }
});
test('fermer le groupe : nouveaux refusés, habitués de retour, réservé au chef, réversible', async () => {
  const s = await startServer({ base: null, tickMs: 30 });
  try {
    const x = await phone(s, { t: 'create', name: 'Ana' }), y = await phone(s, { t: 'join', code: x.me.code, name: 'Bob' });
    y.send({ t: 'close', on: true }); await calm(y, [x]); assert.ok(!x.state.closed);
    x.send({ t: 'close', on: true }); await y.until(p => p.state.closed);
    assert.equal((await phone(s, { t: 'join', code: x.me.code, name: 'Max' })).got[0].why, 'closed');
    y.ws.terminate(); const w = await phone(s, { t: 'join', code: x.me.code, name: 'Bob', token: y.me.token }); assert.equal(w.me.id, y.me.id);
    x.send({ t: 'close', on: false }); await w.until(p => p.state && !p.state.closed); assert.ok((await phone(s, { t: 'join', code: x.me.code, name: 'Max' })).me);
  } finally { s.close(); }
});
test('micro coupé par le chef : visible, réversible, suit le compte, ne touche pas au SOS', async () => {
  const s = await startServer({ base: null, tickMs: 30 }), key = async name => (await (await fetch(`http://localhost:${s.port}/api/account`, { method: 'POST', body: JSON.stringify({ name }) })).json()).key;
  try {
    const k = await key('Bob'), x = await phone(s, { t: 'create', name: 'Ana' }); let y = await phone(s, { t: 'join', code: x.me.code, name: 'Bob', key: k }); await x.until(p => p.state?.members[1]?.uid);
    y.send({ t: 'mute', id: x.me.id }); await calm(y, [x]); assert.ok(!x.state.members.some(m => m.muted), 'réservé au chef');
    for (const p of [x, y]) p.send({ t: 'salon', on: true, mic: true }); y.send({ t: 'talk', on: true }); await x.has(m => m.t === 'talk' && m.on.length); x.got.length = 0;
    x.send({ t: 'mute', id: y.me.id, on: true }); await x.has(m => m.t === 'talk' && !m.on.length); await y.until(p => p.state.members.find(m => m.id === y.me.id && m.muted && m.salon === 1));
    y.ws.send(Buffer.alloc(803)); y.send({ t: 'talk', on: true }); await y.has(m => m.t === 'muted'); y.ws.send(Buffer.alloc(803)); await calm(y, [x]); assert.equal(x.snd.length, 0);
    y.send({ t: 'pos', lat: 43, lon: 7 }); y.send({ t: 'sos', on: true }); await x.until(p => p.state.members.some(m => m.sos)); y.send({ t: 'sos', on: false, id: y.me.id });
    y.send({ t: 'leave' }); await x.until(p => p.state.members.length === 1); y = await phone(s, { t: 'join', code: x.me.code, name: 'Bob', key: k }); await x.until(p => p.state.members.some(m => m.muted));
    x.send({ t: 'mute', id: y.me.id, on: false }); await y.until(p => p.state && !p.state.members.some(m => m.muted)); y.send({ t: 'talk', on: true }); await x.has(m => m.t === 'talk' && m.on.length); y.ws.send(Buffer.alloc(803)); await x.until(p => p.snd.length);
    x.send({ t: 'mute', id: y.me.id, on: true }); await y.until(p => p.state.members.some(m => m.muted)); x.send({ t: 'leave' }); await y.until(p => p.state.lead === y.me.id); assert.ok(!y.state.members[0].muted, 'devenu chef, il retrouve la parole');
  } finally { s.close(); }
});
