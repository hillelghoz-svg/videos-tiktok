import test from 'node:test';
import assert from 'node:assert/strict';
import { Announcements } from '../public/annonces.js';
import { understand as u } from '../public/assistant.js';
function board(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] }); const seen = [];
  const a = new Announcements((i, swap) => seen.push(i && i.text + (i.more ? ` ${i.more}` : '') + (swap ? '*' : '')), () => Date.now());
  return { a, seen, wait: ms => t.mock.timers.tick(ms), say: (text, type, o) => a.push({ text, type, ...o }) };
}
test('annonces : le danger passe devant, le bouton de Léa revient', t => {
  const { a, wait, say } = board(t), lea = say('Attendez-moi', 'info'); a.act(lea, ['Répondre OK', () => {}]);
  wait(120); say('Accident', 'danger'); assert.equal(a.now.text, 'Accident');
  wait(7000); assert.equal(a.now, lea); assert.equal(lea.acts.length, 1); wait(7000); assert.equal(a.now, null);
});
test('annonces : à rang égal on attend, sans effacer ni traîner', t => {
  const { a, wait, say } = board(t); say('Max a décroché', 'far'); const b = say('Attendez-moi', 'info'); a.act(b, ['OK']);
  assert.equal(a.now.text, 'Max a décroché'); wait(3900); assert.equal(a.now.text, 'Max a décroché'); wait(200); assert.equal(a.now, b);
  say('Ana a rejoint', 'back'); assert.equal(a.now, b); wait(7000); assert.equal(a.now.text, 'Ana a rejoint');
});
test('annonces : une nouvelle dépassée, périmée ou en trop n’est jamais montrée', t => {
  const { a, wait, say, seen } = board(t); let far = true;
  say('Travaux', 'danger'); say('Max a décroché', 'far', { still: () => far }); far = false; wait(7000); assert.equal(a.now, null);
  say('Bouchon', 'danger'); say('Vieille', 'info'); wait(6500); say('Accident', 'danger'); wait(6500); say('Objet', 'danger'); wait(7000); assert.equal(seen.includes('Vieille*'), false);
  a.drop(() => true); far = true; say('Max a décroché', 'far', { still: () => far }); far = false; say('Max est de retour', 'back'); assert.equal(a.now.text, 'Max est de retour'); assert.equal(a.wait.length, 0);
  a.drop(() => true); say('Lue', 'info'); wait(2000); say('Bouchon', 'danger'); assert.equal(a.wait.length, 0); a.drop(() => true);
  say('Bouchon', 'danger'); for (const x of 'abcd') say(x, 'info'); assert.equal(a.wait.length, 2); const c = say('Vote', 'info'); a.act(c, ['Oui']); assert.equal(a.wait[0], c);
});
test('annonces : distance rafraîchie au retour, réponse à un appui immédiate sauf devant un danger', t => {
  const { a, wait, say } = board(t); let d = '900 m';
  say('Bouchon', 'danger', { more: d, still: () => d }); say('Accident', 'danger', { more: '200 m' }); d = '700 m'; wait(7000); assert.equal(a.now.more, '700 m');
  say('Envoyé', 'back', { mine: true }); assert.equal(a.now.text, 'Bouchon'); a.drop(() => true);
  const b = say('Attendez-moi', 'info'); a.act(b, ['OK']); say('Envoyé', 'back', { mine: true }); assert.equal(a.now.text, 'Envoyé'); wait(3500); assert.equal(a.now, b);
});
test('assistant : « répète » et « où je tourne »', () => {
  for (const s of ['Répète', 'Tu peux répéter ?', 'Pardon ?', 'Redis', 'Oui, répète', 'Non, répète', 'Répète s’il te plaît', 'Qu’est-ce que tu as dit ?']) assert.equal(u(s).do, 'repeat', s);
  for (const s of ['Où je tourne ?', 'Où est-ce que je tourne', 'Où dois-je tourner ?', 'C’est où le prochain virage']) assert.deepEqual({ ...u(s) }, { do: 'repeat', k: 'turn' }, s);
  for (const [s, d] of [['Où est Sam ?', 'where'], ['Je suis tombé, répète au groupe', 'sos'], ['On retourne à Nice', 'x'], ['Comment est la route', 'unknown']]) assert.notEqual(u(s).do, 'repeat', s);
});
