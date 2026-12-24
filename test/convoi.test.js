import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server.js';
const until = async (f, ms = 3000) => { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error('rien reçu : ' + f); await new Promise(r => setTimeout(r, 15)); } };
async function phone(port, first) { const ws = new WebSocket(`ws://localhost:${port}/live`), got = []; ws.on('message', (m, bin) => bin || got.push(JSON.parse(m))); await new Promise(r => ws.on('open', r)); const send = m => ws.send(JSON.stringify(m)); send(first); const me = await until(() => got.find(m => m.t === 'in')); return { ws, got, send, me, last: t => got.filter(m => m.t === t).at(-1) }; }
test('appel « prêt », remerciements, retour au groupe', async () => {
  const asked = [], geo = { search: async () => [], route: async (from, to) => { asked.push([from, to]); return { line: [[from.lon, from.lat], [to.lon, to.lat]], metres: 1000, seconds: 60, steps: [] }; } };
  const s = await startServer({ base: null, tickMs: 30, geo });
  try {
    const a = await phone(s.port, { t: 'create', name: 'Ana', color: 0 }), b = await phone(s.port, { t: 'join', code: a.me.code, name: 'Bob', color: 1 });
    b.send({ t: 'ready', ask: true }); a.send({ t: 'ready', ask: true });
    const st = await until(() => b.got.find(m => m.t === 'state' && m.ready)); assert.deepEqual(st.ready.ok, [a.me.id]);
    b.send({ t: 'ready' }); assert.deepEqual((await until(() => a.last('gathered'))).late, []);
    a.send({ t: 'ready', ask: true }); await until(() => a.last('state')?.ready); b.send({ t: 'leave' }); await until(() => a.got.filter(m => m.t === 'gathered').length === 2);
    const c = await phone(s.port, { t: 'join', code: a.me.code, name: 'Cléo', color: 2 });
    c.send({ t: 'thank', id: a.me.id, k: 'guide' }); c.send({ t: 'thank', id: a.me.id, k: 'guide' }); c.send({ t: 'thank', id: c.me.id, k: 'guide' }); c.send({ t: 'thank', id: a.me.id, k: 'vitesse' });
    await until(() => a.last('podium')); await new Promise(r => setTimeout(r, 80)); assert.deepEqual(a.last('podium').list.map(x => [x.name, x.k, x.n]), [['Ana', 'guide', 1]]);
    a.send({ t: 'pos', lat: 43.7, lon: 7.3 }); c.send({ t: 'pos', lat: 43.6, lon: 7.2 }); await until(() => c.last('state')?.members.filter(p => p.lat).length === 2);
    a.send({ t: 'rejoin' }); c.send({ t: 'rejoin' }); c.send({ t: 'rejoin' });
    assert.equal((await until(() => c.last('mine'))).route.metres, 1000); await new Promise(r => setTimeout(r, 80)); assert.equal(asked.length, 1); assert.equal(asked[0][1].lat, 43.7); assert.ok(!a.last('mine') && !a.last('route')?.route);
  } finally { s.close(); }
});
