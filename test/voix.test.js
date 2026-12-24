import test from 'node:test';
import assert from 'node:assert/strict';
import { understand, answer, refuses, wake } from '../public/assistant.js';
import { DIT, LIEUX, REPONSES, REVEIL } from './phrases-voix.js';
for (const [want, list] of Object.entries(DIT)) test(`copilote, phrases : ${want}`, () => {
  const no = want[0] === '!', [d, k] = want.replace('!', '').split(':'), bad = [];
  for (const t of list) { const c = understand(t), hit = c.do === d && (!k || [c.k, c.name, c.mode].includes(k)); if (hit === no) bad.push(`${t} → ${JSON.stringify(c)}`); }
  assert.deepEqual(bad, []);
});
test('copilote, phrases : lieux', () => { for (const [t, place] of Object.entries(LIEUX)) assert.deepEqual([t, understand(t).place], [t, place]); });
test('copilote : la réponse à la question d’aide', () => {
  const bad = []; for (const [want, list] of Object.entries(REPONSES)) for (const t of list) { const a = answer(t) ?? 'flou'; if (a !== want) bad.push(`${t} → ${a}, attendu ${want}`); if (refuses(t) !== (want === 'non')) bad.push(`refus : ${t}`); }
  assert.deepEqual(bad, []);
});
test('copilote : réveil', () => { for (const [t, rest] of Object.entries(REVEIL)) assert.equal(wake(t), rest, t); });
