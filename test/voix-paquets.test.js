// Voix en paquets, garde-fou du trafic mensuel, compression.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';
import { startServer } from '../server.js';
import { NAMES, PHRASES, TIMBRES, Voice, paquet, slug, turning } from '../public/voice.js';
const PUB = new URL('../public/', import.meta.url), at = f => new URL(f, PUB);

test('paquets : tout y est une fois, et le noyau suffit à un guidage', () => {
  const all = [...Object.keys(PHRASES), ...NAMES.map(n => '@' + slug(n))];
  for (const v of Object.keys(TIMBRES)) {
    const lists = Object.fromEntries(['noyau', 'groupe', 'reste'].map(p => [p, JSON.parse(readFileSync(at(`voix/${v}/${p}.json`)))]));
    for (const [p, l] of Object.entries(lists)) for (const k of Object.keys(l)) assert.equal(paquet(k), p, k);
    for (const k of all) { const [from, n] = lists[paquet(k)][k] ?? assert.fail(`${v} : il manque ${k}`); assert.ok(n > 1000 && from + n <= statSync(at(`voix/${v}/${paquet(k)}.mp3`)).size); }
    assert.ok(statSync(at(`voix/${v}/noyau.mp3`)).size < 2.8e6); assert.ok(statSync(at(`voix/${v}/groupe.mp3`)).size < 3e5);
  }
  for (const k of ['d', 'g', 'ld', 'lg', 'u', 'fin', 'r1', 'r4', 'r8']) for (let m = 30; m < 2500; m += 37) for (const x of turning(m, 'v-' + k)) assert.equal(paquet(x), 'noyau', x);
  for (const k of ['detour', 'calcul', 'arrive', 'danger-accident', 'reseau']) assert.equal(paquet(k), 'noyau');
});

test('serveur : un morceau seul, jamais les 8 Mo du reste, ni un chemin inventé', async () => {
  const s = await startServer({ base: null }), url = `http://localhost:${s.port}/`;
  try {
    const list = JSON.parse(readFileSync(at('voix/m1/reste.json'))), all = readFileSync(at('voix/m1/reste.mp3')), [from, n] = list['@lucas'];
    const r = await fetch(url + 'voix/m1/@lucas.mp3?v=3'); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'audio/mpeg'); assert.match(r.headers.get('cache-control'), /immutable/);
    assert.deepEqual(Buffer.from(await r.arrayBuffer()), all.subarray(from, from + n));
    assert.equal((await fetch(url + 'voix/m1/v-d.mp3?v=3')).status, 200, 'un morceau du noyau se prend seul aussi');
    for (const bad of ['voix/m1/reste.mp3', 'voix/m1/toString.mp3', 'voix/m1/constructor.mp3', 'voix/z9/ami.mp3', 'voix/f1.mp3', 'voix/m1/..%2f..%2fapp.mp3']) assert.equal((await fetch(url + bad)).status, 404, bad);
  } finally { await s.close(); }
});

test('trafic : passé 70 % du mois, les voix s’arrêtent, le reste continue ; un redémarrage n’oublie rien', async () => {
  const { PGlite } = await import('@electric-sql/pglite'), pg = new PGlite(), db = { all: async (q, a) => (await pg.query(q, a)).rows, close() {} };
  let s = await startServer({ db, quota: 1e7 }), url = () => `http://localhost:${s.port}/`; const voice = async () => { const r = await fetch(url() + 'voix/f1/noyau.mp3?v=3'); await r.arrayBuffer(); return r.status; };
  try {
    assert.equal(await voice(), 200); assert.equal(await voice(), 200); assert.equal(await voice(), 200); // 7,4 Mo sur 10
    assert.equal(await voice(), 503); assert.equal((await fetch(url() + 'voix/f1/ami.mp3')).status, 503); assert.equal((await fetch(url() + 'rallypote.apk', { method: 'HEAD' })).status, 503);
    assert.equal((await fetch(url())).status, 200); assert.equal((await fetch(url() + 'app.js')).status, 200);
    await s.flush(); await s.close(); s = await startServer({ db, quota: 1e7 }); assert.equal(await voice(), 503, 'compté en base');
    await pg.query("UPDATE meter SET month = '2020-01'"); await s.close(); s = await startServer({ db, quota: 1e7 }); assert.equal(await voice(), 200, 'mois suivant');
  } finally { await s.close(); }
});

test('voix : une phrase n’est jamais à trous, un refus du serveur laisse finir ce qui est chargé', async () => {
  const asked = []; let down = false; const was = globalThis.fetch;
  globalThis.fetch = async u => { asked.push(u); if (down) return { ok: false, status: 503 }; const f = at(u.split('?')[0]); return existsSync(f) ? { ok: true, json: async () => JSON.parse(readFileSync(f)), arrayBuffer: async () => new Uint8Array(readFileSync(f)).buffer } : { ok: true, arrayBuffer: async () => new ArrayBuffer(9) }; };
  try {
    const v = new Voice({ currentTime: 0, createGain: () => ({ gain: {}, connect() {} }), destination: null }); v.pick('f1'); assert.deepEqual(asked, [], 'rien au départ');
    assert.equal(await v.want(['@lucas', 'decroche']), true); assert.deepEqual(asked, ['voix/f1/@lucas.mp3?v=3', 'voix/f1/decroche.mp3?v=3']);
    assert.equal(v.has(['v-d']), false); await v.load(); assert.equal(v.has(['v-d', 'a300v-g']), true); const n = asked.length; await v.want(['v-d', '@lucas']); await v.load(); assert.equal(asked.length, n, 'jamais deux fois');
    down = true; assert.equal(await v.want(['@lucas', 'k5000']), false); assert.equal(v.open, false); assert.equal(v.has(['v-d', '@lucas']), true); const m = asked.length; await v.want(['k6000']); assert.equal(asked.length, m, 'on n’insiste pas');
    v.pick('m1'); assert.equal(v.has(['v-d']), false);
  } finally { globalThis.fetch = was; }
});

test('brotli : servi quand il est accepté, MapLibre préparé d’avance et à jour', async () => {
  assert.deepEqual(brotliDecompressSync(readFileSync(at('vendor/maplibre-gl.js.br'))), readFileSync(at('vendor/maplibre-gl.js')));
  const s = await startServer({ base: null }), url = `http://localhost:${s.port}/`, ask = (f, e) => fetch(url + f, { headers: { 'accept-encoding': e } });
  try {
    for (const f of ['', 'app.css', 'vendor/maplibre-gl.js', 'sw.js']) { const [b, g] = [await ask(f, 'gzip, deflate, br, zstd'), await ask(f, 'gzip')]; assert.equal(b.headers.get('content-encoding'), 'br', f); assert.equal(g.headers.get('content-encoding'), 'gzip'); assert.equal(b.headers.get('vary'), 'accept-encoding'); assert.equal(await b.text(), await g.text()); }
    assert.equal((await ask('app.css', 'identity')).headers.get('content-encoding'), null);
  } finally { await s.close(); }
});
