import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server.js';
import { merge } from '../public/live.js';
import { pack, open, shut } from '../public/salon.js';
const quiet = { base: null, tickMs: 25, geo: { search: async () => [], route: async () => { throw new Error('coupé'); } } };
const until = async (f, ms = 3000) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error('rien reçu : ' + f); await new Promise(r => setTimeout(r, 10)); } };
async function phone(s, first, v = 2) {
  const ws = new WebSocket(`ws://localhost:${s.port}/live`), p = { ws, got: [], snd: [], send: m => ws.send(JSON.stringify(m)), last: t => p.got.filter(m => m.t === t).at(-1) };
  ws.on('message', (d, bin) => { if (bin) return p.snd.push(d); const m = JSON.parse(d); p.got.push(m); if (m.t === 'state') p.full = m; if (m.t === 'p') p.full = merge(p.full, m.p, 0); }); ws.on('close', c => { p.closed = c; }); ws.on('error', () => {});
  await new Promise(r => ws.on('open', r)); p.send({ ...first, v }); p.me = await until(() => p.got.find(m => m.t === 'in' || m.t === 'no')); return p;
}
const slip = p => until(() => p.last('ticket')?.ticket), back = (s, p, ticket) => phone(s, { t: 'join', code: p.full.code, token: p.me.token, name: 'x', ticket });
const lead = p => p.full?.members.find(m => m.id === p.full.lead)?.name;
// Deux serveurs de suite avec la même clé : un redémarrage.
const two = async (f, more) => { const a = await startServer({ ...quiet, ...more, secret: 'k' }); let b; try { await f(a, async () => { b = await startServer({ ...quiet, ...more, secret: 'k' }); a.close(); return b; }); } finally { b ? b.close() : a.close(); } };

test('redémarrage : le groupe revient, le chef reprend son rôle, le tracé est gardé', () => two(async (s, restart) => {
  const a = await phone(s, { t: 'create', name: 'Ana', car: 'moto', color: 3 }), b = await phone(s, { t: 'join', code: a.me.code, name: 'Bob' });
  a.send({ t: 'pos', lat: 43.7, lon: 7.3 }); a.send({ t: 'limit', limit: 2000 }); a.send({ t: 'dest', lat: 44, lon: 8, name: 'Turin' }); await until(() => b.full?.dest && b.full.limit === 2000);
  await until(() => Buffer.from(b.last('ticket').ticket.split('.')[0], 'base64url').includes('Turin')); const ta = await slip(a), tb = await slip(b);
  assert.ok(!Buffer.from(ta.split('.')[0], 'base64url').includes('43.7'), 'jamais de position');
  assert.equal((await back(s, b, tb)).me.id, b.me.id); // même serveur : le jeton suffit
  const n = await restart(), b2 = await back(n, b, tb); assert.equal(b2.me.code, a.me.code); await until(() => lead(b2) === 'Bob');
  assert.equal(b2.full.dest.name, 'Turin'); assert.equal(b2.full.limit, 2000); assert.equal(b2.last('route').same.name, 'Turin');
  const a2 = await back(n, a, ta); assert.equal(a2.me.id, a.me.id); await until(() => lead(b2) === 'Ana');
  assert.deepEqual(b2.full.members.map(p => [p.name, p.car, p.lat]), [['Bob', 'auto', undefined], ['Ana', 'moto', undefined]]);
}));
test('redémarrage : chef changé, réglages les plus récents, vieux billets sans effet', () => two(async (s, restart) => {
  const a = await phone(s, { t: 'create', name: 'Ana' }), b = await phone(s, { t: 'join', code: a.me.code, name: 'Bob' }), c = await phone(s, { t: 'join', code: a.me.code, name: 'Zoé' });
  const old = await slip(a), oldC = await slip(c); await new Promise(r => setTimeout(r, 5)); a.send({ t: 'leave' }); await until(() => lead(b) === 'Bob'); b.send({ t: 'limit', limit: 5000 }); await until(() => c.full.limit === 5000);
  await until(() => JSON.parse(Buffer.from(b.last('ticket').ticket.split('.')[0], 'base64url')).set.limit === 5000);
  const n = await restart(), a2 = await back(n, a, old), c2 = await back(n, c, oldC); await until(() => lead(c2) === 'Ana'); assert.equal(c2.full.limit, 1000);
  await back(n, b, await slip(b)); await until(() => lead(c2) === 'Bob' && c2.full.limit === 5000);
  a2.send({ t: 'limit', limit: 500 }); c2.send({ t: 'ready' }); await new Promise(r => setTimeout(r, 60)); assert.equal(c2.full.limit, 5000);
}));
test('redémarrage : l’exclu rouvre l’ancien code seul, et en ressort quand les autres reviennent', () => two(async (s, restart) => {
  const a = await phone(s, { t: 'create', name: 'Ana' }), b = await phone(s, { t: 'join', code: a.me.code, name: 'Bob' }), e = await phone(s, { t: 'join', code: a.me.code, name: 'Eve' }), te = await slip(e), code = a.me.code;
  a.send({ t: 'kick', id: e.me.id }); await until(() => e.closed === 4001); await until(() => b.full.code !== code && b.last('ticket').ticket && JSON.parse(Buffer.from(b.last('ticket').ticket.split('.')[0], 'base64url')).code === b.full.code);
  assert.equal((await phone(s, { t: 'join', code, token: e.me.token, ticket: te })).me.why, 'removed'); // sans redémarrage : refusé
  const n = await restart(), e2 = await phone(n, { t: 'join', code, token: e.me.token, ticket: te }), b2 = await back(n, b, await slip(b)); await until(() => e2.full && b2.full);
  assert.equal(e2.full.members.length, 1); assert.deepEqual(b2.full.members.map(p => p.name), ['Bob']); await until(() => e2.closed === 4001); assert.equal(n.groups.size, 1);
}));
test('exclu après le redémarrage : ni son billet ni un faux jeton ne le ramènent ; les autres retardataires, si', () => two(async (s, restart) => {
  const a = await phone(s, { t: 'create', name: 'Ana' }), e = await phone(s, { t: 'join', code: a.me.code, name: 'Eve' }), z = await phone(s, { t: 'join', code: a.me.code, name: 'Zoé' }), ta = await slip(a), te = await slip(e), tz = await slip(z);
  const n = await restart(), a2 = await back(n, a, ta), e2 = await back(n, e, te); await until(() => lead(e2) === 'Ana'); a2.send({ t: 'kick', id: e.me.id }); await until(() => e2.closed === 4001);
  for (const [token, why] of [[e.me.token, 'removed'], ['autre', 'code']]) assert.equal((await phone(n, { t: 'join', code: a.me.code, token, ticket: te })).me.why, why);
  assert.equal((await back(n, z, tz)).me.t, 'in'); await until(() => a2.full.members.length === 2);
}));
test('un groupe terminé ne renaît pas ; billet falsifié, autre clé ou périmé refusé', () => two(async (s, restart) => {
  const a = await phone(s, { t: 'create', name: 'Ana' }), t = await slip(a), n = await restart(), [body, mac] = t.split('.');
  const fake = Buffer.from(Buffer.from(body, 'base64url').toString().replace('Ana', 'Eva')).toString('base64url');
  for (const x of [fake + '.' + mac, body + '.', body, 'a.b', '', 5, {}]) assert.equal((await phone(n, { t: 'join', code: a.me.code, ticket: x })).me.why, 'code');
  const o = await startServer({ ...quiet, secret: 'autre' }), none = await startServer(quiet); for (const x of [o, none]) { assert.equal((await back(x, a, t)).me.why, 'code'); x.close(); }
  const a2 = await back(n, a, t); assert.equal(a2.me.t, 'in'); assert.ok((await back(n, a, t)).me.t === 'in');
  const all = [...n.groups.values()][0]; assert.equal(all.members.size, 1);
  const last = await back(n, a, t); last.send({ t: 'leave' }); await until(() => !n.groups.size); assert.equal((await back(n, a, t)).me.why, 'code');
}));
test('douze heures : prévenu avant, « On continue » prolonge, jusqu’à la limite', async () => {
  const s = await startServer({ ...quiet, groupMs: 700, moreMs: 700, mostMs: 1400, warnMs: 400 });
  try {
    const a = await phone(s, { t: 'create', name: 'Ana' }), b = await phone(s, { t: 'join', code: a.me.code, name: 'Bob' }); b.send({ t: 'stay' }); await until(() => a.full?.members.length === 2); assert.ok(!a.full.ends); assert.ok(!a.last('stayed'));
    assert.ok((await until(() => a.full.ends)).more); b.send({ t: 'stay' }); await until(() => a.last('stayed') && !a.full.ends);
    assert.equal((await until(() => a.full.ends)).more, false); b.send({ t: 'stay' }); await until(() => a.closed === 4002); assert.equal(a.got.filter(m => m.t === 'stayed').length, 1);
  } finally { s.close(); }
});
test('positions courtes pour les pages à jour, état complet pour les autres et pour tout événement', async () => {
  const s = await startServer(quiet);
  try {
    const a = await phone(s, { t: 'create', name: 'Ana' }), old = await phone(s, { t: 'join', code: a.me.code, name: 'Vieux' }, 1), all = [a, old]; for (let i = 0; i < 5; i++) all.push(await phone(s, { t: 'join', code: a.me.code, name: 'P' + i }));
    await until(() => a.full.members.length === 7); a.got.length = 0; let k = 0;
    const roll = setInterval(() => all.forEach((p, i) => p.ws.readyState === 1 && p.send({ t: 'pos', lat: 43 + i / 100 + k++ / 1e5, lon: 7.123456789, speed: 12.345, heading: 90.4 })), 450);
    try {
      const l = () => a.got.filter(m => m.t === 'p'); await until(() => l().some(m => m.p.length === 7) && l().some(m => m.p.length === 1 && m.p[0][0] === 0)); // tous, puis la mienne seule
      assert.ok(a.full.members.every((p, i) => p.lat >= 43 + i / 100 - 1e-6 && p.lon === 7.12346 && p.speed === 12.3 && p.heading === 90 && p.age >= 0 && p.name), JSON.stringify(a.full.members));
      assert.ok(!old.last('p') && !old.last('ticket') && old.full.members.every(p => p.lat && p.name));
      all[3].send({ t: 'sos', on: true }); assert.ok((await until(() => a.last('state')?.members.find(p => p.sos))).sos.lat); all[4].send({ t: 'leave' }); await until(() => a.last('state').members.length === 6);
      const n = a.got.length; await until(() => a.got.slice(n).some(m => m.t === 'p' && m.p.length === 6)); assert.deepEqual(a.full.members.map(p => p.name), ['Ana', 'Vieux', 'P0', 'P1', 'P3', 'P4']);
    } finally { clearInterval(roll); }
  } finally { s.close(); }
});
test('remise en forme : rang, âge et comptes à rebours', () => {
  const m = merge({ vote: { left: 5000 }, ready: null, members: [{ id: 'a', age: null }, { id: 'b', lat: 1, lon: 1, age: 100 }] }, [[0, 2, 3, 4, null, 7]], 2);
  assert.equal(m.vote.left, 3000); assert.deepEqual(m.members, [{ id: 'a', age: 700, lat: 2, lon: 3, speed: 4, heading: null }, { id: 'b', lat: 1, lon: 1, age: 2100 }]);
});
test('téléphone lent : les états sont sautés, puis un état complet arrive', async () => {
  const s = await startServer(quiet);
  try {
    const a = await phone(s, { t: 'create', name: 'Ana' }); await until(() => a.full); const p = [...s.groups.values()][0].members.get(a.me.id); let late = 20_000; Object.defineProperty(p.ws, 'bufferedAmount', { get: () => late });
    a.got.length = 0; a.send({ t: 'limit', limit: 500 }); a.send({ t: 'pos', lat: 1, lon: 1 }); await until(() => p.pos && p.behind); assert.ok(!a.last('state') && !a.last('p'));
    late = 0; assert.equal((await until(() => a.last('state'))).limit, 500);
  } finally { s.close(); }
});
test('talkie : des prises muettes ne le bloquent pas ; son léger traduit pour les anciennes pages', async () => {
  const s = await startServer({ ...quiet, restMs: 600 });
  try {
    const a = await phone(s, { t: 'create', name: 'Ana' }), old = await phone(s, { t: 'join', code: a.me.code, name: 'Vieux' }, 1), z = await phone(s, { t: 'join', code: a.me.code, name: 'Zoé' });
    a.send({ t: 'talk', on: true }); await until(() => z.last('talk')?.on.length); const f = Float32Array.from({ length: 1600 }, (_, i) => .3 * Math.sin(i / 9)), { bytes } = pack(f); a.ws.send(bytes);
    await until(() => old.snd.length && z.snd.length); assert.equal(z.snd[0].length, 804); assert.equal(old.snd[0].length, 1601); const got = open(old.snd[0].subarray(1)); assert.ok(f.slice(200).every((x, i) => Math.abs(x - got[i + 200]) < .04)); assert.ok(open(shut(f)).every((x, i) => Math.abs(x - f[i]) < .01));
    a.send({ t: 'talk', on: false }); await until(() => !z.last('talk').on.length); assert.ok(!a.last('busy'));
    z.send({ t: 'talk', on: true }); const again = setInterval(() => z.send({ t: 'talk', on: true }), 400);
    try { await until(() => a.last('talk')?.on.length); await until(() => !a.last('talk').on.length, 6000); assert.equal((await until(() => z.last('busy'))).why, 'muet'); } finally { clearInterval(again); }
    await until(() => { z.send({ t: 'talk', on: true }); return a.last('talk').on.length; });
  } finally { s.close(); }
});
test('fichier inchangé : 304, sans le renvoyer', async () => {
  const s = await startServer(quiet), get = h => fetch(`http://localhost:${s.port}/app.js`, { headers: h });
  try {
    const r = await get({}), tag = r.headers.get('etag'); assert.match(tag, /^W\//); assert.ok((await r.text()).length > 1000);
    const again = await get({ 'if-none-match': tag }); assert.equal(again.status, 304); assert.equal((await again.text()).length, 0); assert.ok(again.headers.get('content-security-policy'));
    assert.equal((await get({ 'if-none-match': 'W/"x"' })).status, 200);
  } finally { s.close(); }
});

test('pause déjeuner : tout le monde coupé, chacun retrouve sa place ; tous partis exprès, le groupe se termine', async () => {
  const s = await startServer({ ...quiet, absentMs: 80, handoverMs: 40, posMs: 80 });
  try {
    const a = await phone(s, { t: 'create', name: 'Ana' }), b = await phone(s, { t: 'join', code: a.me.code, name: 'Bob' }), g = s.groups.get(a.me.code);
    a.send({ t: 'pos', lat: 1, lon: 1 }); await until(() => b.full?.members[0].lat); g.route = { line: [] };
    a.ws.terminate(); b.ws.terminate(); await until(() => [...g.members.values()].every(p => !p.ws && !p.pos) && !g.route); await new Promise(r => setTimeout(r, 120));
    const b2 = await back(s, b), a2 = await back(s, a); assert.deepEqual([a2.me.id, b2.me.id], [a.me.id, b.me.id]); await until(() => lead(b2) === 'Ana' && b2.full.members.every(p => p.online));
    a2.send({ t: 'leave' }); b2.send({ t: 'leave' }); await until(() => !s.groups.size);
  } finally { s.close(); }
});
test('groupe plein : un nouveau prend la plus vieille absence, jamais un SOS', async () => {
  const s = await startServer({ ...quiet, absentMs: 100 });
  try {
    const all = [await phone(s, { t: 'create', name: 'P0' })], code = all[0].me.code, more = n => phone(s, { t: 'join', code, name: n }); for (let i = 1; i < 20; i++) all.push(await more('P' + i));
    assert.equal((await more('X')).me.why, 'full'); const g = s.groups.get(code), at = i => g.members.get(all[i].me.id);
    all[3].send({ t: 'sos', on: true }); await until(() => at(3).sos); for (const i of [3, 7, 5]) { all[i].ws.terminate(); await until(() => at(i).left); await new Promise(r => setTimeout(r, 5)); }
    assert.equal((await more('X')).me.why, 'full'); await new Promise(r => setTimeout(r, 120));
    assert.equal((await more('X')).me.t, 'in'); assert.ok(at(3) && !at(7) && at(5)); assert.equal((await more('Y')).me.t, 'in'); assert.ok(!at(5)); assert.equal((await more('Z')).me.why, 'full'); assert.ok(at(3).sos);
  } finally { s.close(); }
});
test('trop de groupes : le plus ancien groupe vide laisse la place, et ses billets le recréent', async () => {
  const s = await startServer({ ...quiet, absentMs: 50, maxGroups: 2 });
  try {
    const a = await phone(s, { t: 'create', name: 'Ana' }), a1 = await phone(s, { t: 'join', code: a.me.code, name: 'Max' }), b = await phone(s, { t: 'create', name: 'Bob' }), ta = await slip(a), t1 = await slip(a1); assert.equal((await phone(s, { t: 'create', name: 'C' })).me.why, 'foule');
    a.ws.terminate(); a1.ws.terminate(); await new Promise(r => setTimeout(r, 100)); const c = await phone(s, { t: 'create', name: 'C' }); assert.equal(c.me.t, 'in'); assert.ok(!s.groups.has(a.me.code) && s.groups.has(b.me.code));
    assert.equal((await phone(s, { t: 'join', code: a.me.code, token: a.me.token, ticket: ta })).me.why, 'foule'); // aucun groupe vide : sa place n’est pas perdue, il réessaie
    c.send({ t: 'leave' }); await until(() => s.groups.size === 1); const m = await back(s, a1, t1), a2 = await back(s, a, ta); assert.equal(a2.me.id, a.me.id); await until(() => lead(m) === 'Ana' && m.full.members.length === 2);
    a2.send({ t: 'leave' }); m.send({ t: 'leave' }); await until(() => s.groups.size === 1); assert.equal((await back(s, a, ta)).me.why, 'code'); // terminé pour de bon
  } finally { s.close(); }
});
test('chef coupé : il reprend son rôle au retour, sauf si le remplaçant a décidé quelque chose', async () => {
  const s = await startServer({ ...quiet, handoverMs: 40 });
  try {
    for (const [what, who] of [[null, 'Ana'], [{ t: 'limit', limit: 500 }, 'Ana'], [{ t: 'dest', lat: 1, lon: 1, name: 'Ici' }, 'Bob'], [{ t: 'meet', lat: 1, lon: 1 }, 'Bob'], ['kick', 'Bob'], ['leave', 'Ana']]) {
      const a = await phone(s, { t: 'create', name: 'Ana' }), join = name => phone(s, { t: 'join', code: a.me.code, name }), b = await join('Bob'), z = await join('Zoé'), e = await join('Eve'), g = s.groups.get(a.me.code);
      a.ws.terminate(); await until(() => lead(b) === 'Bob');
      if (what) b.send(what === 'kick' ? { t: 'kick', id: e.me.id } : what === 'leave' ? { t: 'leave' } : what);
      await until(() => !what || (what === 'kick' ? e.closed : what === 'leave' ? lead(z) === 'Zoé' : what.limit ? g.limit === 500 : g[what.t]));
      const a2 = await back(s, a); assert.equal(a2.me.id, a.me.id); await until(() => a2.full?.members.find(p => p.id === a.me.id).online); assert.equal(lead(a2), who, JSON.stringify(what)); await until(() => lead(z) === who);
    }
  } finally { s.close(); }
});
test('chef coupé puis redémarrage : il reprend aussi son rôle, quel que soit l’ordre des retours', async () => {
  for (const first of ['a', 'b']) await two(async (s, restart) => {
    const a = await phone(s, { t: 'create', name: 'Ana' }), b = await phone(s, { t: 'join', code: a.me.code, name: 'Bob' }), ta = await slip(a); s.groups.get(a.me.code).members.get(a.me.id); a.ws.terminate(); await until(() => lead(b) === 'Bob');
    await until(() => Buffer.from(b.last('ticket').ticket.split('.')[0], 'base64url').includes('"was"')); const tb = await slip(b), n = await restart(), all = first === 'a' ? [await back(n, a, ta), await back(n, b, tb)] : [await back(n, b, tb), await back(n, a, ta)];
    for (const p of all) await until(() => p.full?.members.length === 2 && lead(p) === 'Ana');
  }, { handoverMs: 40 });
});
