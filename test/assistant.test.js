import test from 'node:test';
import assert from 'node:assert/strict';
import { rebaptize, fitName, understand as u, wake, refuses } from '../public/assistant.js';
import { script, PHRASES, NAMES } from '../public/voice.js';
test('assistant : destinations', () => {
  for (const [t, place] of [['Emmène-nous à la gare de Nice', 'gare de Nice'], ['Mets à jour le GPS sur Monaco', 'Monaco'], ['Change la destination pour l’aéroport de Nice', 'aéroport de Nice'], ['On va à Vintimille', 'Vintimille'], ['Direction 12 rue de la Paix à Paris', '12 rue de la Paix à Paris'], ['Cherche une station-service', 'une station-service'], ['nouvelle destination Le Mans', 'Le Mans'], ['Je veux aller chez Decathlon', 'Decathlon'], ['Mets le GPS à jour vers Antibes s’il te plaît'.replace('’', "'"), 'Antibes']]) assert.deepEqual(u(t), { do: 'go', place }, t);
  assert.deepEqual(u('Ramène-moi à la maison'), { do: 'go', slot: 'maison' }); assert.deepEqual(u('On va au travail'), { do: 'go', slot: 'travail' });
  assert.equal(u('Annule la destination').do, 'clear');
});
test('assistant : questions et actions', () => {
  for (const [t, d] of [['Dans combien de temps on arrive ?', 'eta'], ['Il reste combien de kilomètres ?', 'eta'], ['À quelle heure on arrive', 'eta'], ['Quelle heure est-il ?', 'time'], ['Est-ce que tout le monde est là ?', 'status'], ['J’ai besoin d’aide', 'sos'], ['Oui', 'yes'], ['Non merci', 'no'], ['Que peux-tu faire ?', 'help'], ['Montre tout le groupe', 'view'], ['raconte une blague', 'unknown'], ['', 'none']]) assert.equal(u(t).do, d, t);
  assert.deepEqual(u('Où est Sam ?'), { do: 'where', name: 'Sam' }); assert.deepEqual(u('Signale un radar'), { do: 'hazard', k: 'controle' });
  assert.deepEqual(u('Propose un arrêt café'), { do: 'stop', k: 'cafe' }); assert.deepEqual(u('Dis au groupe de m’attendre'), { do: 'say', k: 'attendez' });
});
test('assistant : phrases pièges', () => {
  for (const [t, d] of [["Est-ce qu'il y a un accident devant ?", 'unknown'], ['Y a-t-il des bouchons', 'unknown'], ['Il y a plus de bouchon', 'unknown'], ["C'est quoi un radar", 'unknown'], ['Dis au groupe que ça va pas', 'unknown'], ['Dis au groupe de ne pas m’attendre', 'unknown'], ['Je suis crevé', 'unknown'], ['Oui, préviens le groupe', 'yes'], ["Oui, j'ai besoin d'aide", 'sos'], ['ok merci', 'yes'], ['On a crevé', 'sos'], ['Il y a un accident', 'hazard'], ['Attention, des travaux', 'hazard']]) assert.equal(u(t).do, d, t);
  for (const [t, place] of [["Emmène-moi à l'hôtel des Travaux", 'hôtel des Travaux'], ['Ok emmène-nous à Nice', 'Nice'], ['Non, plutôt Cannes', 'Cannes'], ['5 avenue de la Distance', '5 avenue de la Distance'], ['Prends la direction de Menton', 'Menton'], ['Emmène-nous à Antibes s’il te plaît', 'Antibes']]) assert.equal(u(t).place, place, t);
});
test('assistant : un refus n’envoie jamais l’appel à l’aide', () => {
  for (const t of ["Non, je n'ai pas besoin d'aide", 'OK annule', 'Oui annule', "D'accord, annule", 'Non non', 'Laisse tomber', "Je n'ai pas besoin d'aide", 'Oui enfin non']) { assert.ok(refuses(t), t); assert.notEqual(u(t).do, 'sos', t); }
  for (const t of ['Oui', 'Oui, préviens le groupe', "Oui, j'ai besoin d'aide", 'Vas-y', 'ok']) assert.ok(!refuses(t), t);
  assert.deepEqual(u('Non, plutôt chez moi'), { do: 'go', slot: 'maison' }); assert.equal(u('Emmène-moi aux urgences').do, 'go'); assert.equal(u('Cherche un magasin de pneus').do, 'go'); assert.equal(u('Il y a un accident pas loin').do, 'hazard'); assert.notEqual(u('2 kilomètres avant la route barrée').do, 'go');
});
test('assistant : mot de réveil', () => {
  assert.equal(wake('Dis copilote, emmène-nous à Nice'), 'emmène-nous à Nice'); assert.equal(wake('ok co-pilote'), ''); assert.equal(wake('le pilote est là'), null);
});
test('voix : les annonces ont toutes leurs morceaux', () => {
  assert.deepEqual(script('Sam a décroché, à 1,2 km du chef de file'), ['@sam', 'decroche', 'c1000']);
  assert.deepEqual(script('Zorglub a besoin d\'aide'), ['ami', 'aide']);
  assert.deepEqual(script('Il reste 17 km, 85 min, 14:05'), ['k17000', 'eh1', 'min25', 'ah14', 'n5']);
  assert.deepEqual(script('Max propose un arrêt : Café'), ['@max', 'propose-cafe']); assert.equal(script('phrase inconnue'), null);
  assert.ok(Object.values(PHRASES).every(p => p && !/undefined|NaN/.test(p)) && NAMES.length > 400);
});

test('copilote : un autre nom pour l’appeler', () => {
  try {
    rebaptize('Jarvis'); assert.equal(wake('Dis Jarvis, emmène-nous à Nice'), 'emmène-nous à Nice'); assert.equal(wake('jarvi on arrive quand'), 'on arrive quand'); assert.equal(wake('ok Jarvis'), '');
    for (const t of ['Djarvis raconte une blague', 'charvis raconte une blague', 'Jarviss, raconte une blague']) assert.equal(wake(t), 'raconte une blague', t);
    for (const t of ['au service du client', 'à Jarville on tourne', 'Marcel arrive']) assert.equal(wake(t), null, t);
    assert.equal(wake('copilote raconte une blague'), null); assert.equal(wake('j’arrive à Paris'), null);
    rebaptize('Mon Pote'); assert.equal(wake('monpote raconte une blague'), 'raconte une blague'); assert.equal(wake('mon pote est là'), 'est là');
    rebaptize('Élodie'); assert.equal(wake('Élodie, où est Sam ?'), 'où est Sam ?');
    assert.equal(fitName('Max'), 'court'); assert.equal(fitName('Voiture'), 'courant'); assert.equal(fitName('Gaston'), null);
  } finally { rebaptize(null); }
  assert.equal(wake('copilote, au revoir'), 'au revoir');
});
test('copilote : parler de son propre accident propose l’appel à l’aide', () => {
  for (const t of ["J'ai eu un accident", 'On a eu un accident', 'Je suis tombé', 'Je suis blessée', "J'ai fait une chute", 'Je fais un malaise', 'Appelle les secours', 'Appelle une ambulance']) assert.equal(u(t).do, 'sos', t);
  for (const t of ['Il y a un accident', 'Signale un accident', "J'ai failli avoir un accident", 'Je suis tombé sur un bouchon', "J'ai pas eu un accident"]) assert.notEqual(u(t).do, 'sos', t);
});

test('pause, réserve et route qui glisse', () => {
  const is = (d, k, ...l) => { for (const t of l) { const c = u(t); assert.equal(c.do, d, t); if (k) assert.equal(c.k, k, t); } };
  is('say', 'pause', 'On fait une pause', 'On fait une pause ?', 'J’ai besoin d’une pause', 'On s’arrête cinq minutes', 'On va faire une pause'); is('say', 'devant', 'Passe devant');
  is('stop', 'essence', 'Je suis sur la réserve', 'Je suis bientôt à sec', 'Je n’ai plus d’essence', 'Il faut du gasoil'); is('stop', 'manger', 'On s’arrête manger');
  is('hazard', 'glisse', 'Ça glisse', 'Il y a des gravillons', 'Attention, du gasoil sur la route', 'Attention verglas', 'Il y a de la boue', 'La route est glissante');
  is('go', null, 'Emmène-nous à La Pause', 'Emmène-nous au Gravier'); is('sos', null, 'J’ai glissé, je suis tombé', 'Je suis tombé sur du verglas et je suis blessé');
  is('unknown', null, 'On ne fait pas de pause', 'Quand est-ce qu’on fait une pause', 'Est-ce que ça glisse', 'Ça ne glisse plus', 'Je ne suis pas sur la réserve', 'On s’arrête à Nice', 'La plaque d’immatriculation');
  assert.deepEqual(script('Ça glisse, à 420 m'), ['danger-glisse', 'a400']); assert.deepEqual(script('Sam signale une route glissante'), ['@sam', 'signale-glisse']);
});
