import test from 'node:test';
import assert from 'node:assert/strict';
import { tidy, copilot } from '../ia.js';
import { startServer } from '../server.js';
import { wake } from '../public/assistant.js';
test('copilote : la réponse de l’IA est filtrée', () => {
  assert.deepEqual(tidy('{"dire":"Bonjour *toi*","faire":"none"}'), { said: 'Bonjour toi', act: 'none' });
  assert.deepEqual(tidy('```json\n{"dire":"","faire":"go","lieu":"Nice <b>"}\n```'), { said: '', act: 'go', place: 'Nice b' });
  assert.deepEqual(tidy('{"dire":"ok","faire":"kick","k":"tous"}'), { said: 'ok', act: 'none' });
  assert.deepEqual(tidy('{"dire":"ok","faire":"stop","k":"bar"}'), { said: 'ok', act: 'none' });
  assert.deepEqual(tidy('{"dire":"ok","faire":"stop","k":"cafe"}'), { said: 'ok', act: 'stop', k: 'cafe' });
  for (const x of ['', 'null', '[]', 'bonjour', '{"dire":""}', undefined]) assert.equal(tidy(x), null);
});
test('copilote : question posée au serveur, clé jamais renvoyée', async () => {
  let sent; const ask = async (url, o) => { sent = { url, o, b: JSON.parse(o.body) }; return Response.json({ choices: [{ message: { content: '{"dire":"Paris, bien sûr.","faire":"none"}' } }] }); };
  const s = await startServer({ base: null, ia: copilot({ key: 'secret-test', ask, perDay: 2 }) }), at = `http://localhost:${s.port}`;
  try {
    const q = (b, origin = at) => fetch(at + '/api/ask', { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(b) });
    assert.equal((await (await fetch(at + '/api/health')).json()).ia, true);
    const r = await q({ q: 'La capitale de la France ?', dest: 'Monaco', past: [{ q: 'Salut', a: 'Bonjour' }] }), t = await r.text();
    assert.deepEqual(JSON.parse(t), { said: 'Paris, bien sûr.', act: 'none' }); assert.ok(!t.includes('secret-test'));
    assert.equal(sent.o.headers.authorization, 'Bearer secret-test'); assert.equal(sent.b.messages.at(-1).content, 'La capitale de la France ?'); assert.equal(sent.b.messages.length, 4); assert.match(sent.b.messages[0].content, /Monaco/);
    assert.equal((await q({ q: 'x' }, 'http://ailleurs.example')).status, 403);
    await q({ q: 'deux' }); assert.deepEqual(await (await q({ q: 'trois' })).json(), { why: 'slow' });
  } finally { s.close(); }
  assert.deepEqual(await copilot({ key: '' }).answer({ q: 'x' }), { why: 'off' });
});
test('copilote : mot de réveil mal entendu', () => { for (const t of ['Copilote raconte une blague', 'dis copilot raconte une blague', 'OK co-pilote, raconte une blague', 'compilote raconte une blague']) assert.equal(wake(t), 'raconte une blague', t); assert.equal(wake('on est bientôt là'), null); });

test('IA : le service se devine à la clé', async () => {
  const seen = [], ask = async (url, o) => { seen.push([url, JSON.parse(o.body)]); return { ok: true, json: async () => ({ choices: [{ message: { content: '{"dire":"Salut","faire":"none"}' } }] }) }; };
  assert.equal((await copilot({ key: 'gsk_x', ask }).answer({ q: 'salut' })).said, 'Salut'); await copilot({ key: 'autre', ask }).answer({ q: 'salut' });
  assert.match(seen[0][0], /groq/); assert.equal(seen[0][1].max_tokens, 700); assert.match(seen[1][0], /mistral/); assert.equal(seen[1][1].max_tokens, 200);
});

test('IA : un modèle épuisé laisse la place au suivant', async () => {
  const seen = []; let full = ['openai/gpt-oss-120b'];
  const ask = async (_, o) => { const m = JSON.parse(o.body).model; seen.push(m); return full.includes(m) ? { ok: false, status: 429, headers: new Headers({ 'retry-after': '120' }) } : { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{"dire":"Salut","faire":"none"}' } }] }) }; };
  const c = copilot({ key: 'gsk_x', ask });
  assert.equal((await c.answer({ q: 'un' })).said, 'Salut'); assert.equal((await c.answer({ q: 'deux' })).said, 'Salut');
  assert.deepEqual(seen, ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'openai/gpt-oss-20b']); // l'épuisé n'est pas redemandé
  full = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b']; assert.equal((await c.answer({ q: 'trois' })).why, 'slow');
});
