// Position refusée : dire où l'autoriser, selon le téléphone, et permettre de rester sans être vu (passager).
const $ = id => document.getElementById(id);
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const app = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const STEPS = {
  ios: ['Ouvre les <b>Réglages</b> de l’iPhone, puis <b>Confidentialité et sécurité</b>.', 'Touche <b>Service de localisation</b> : il doit être activé.', 'Dans la liste, touche ton navigateur (<b>Sites web Safari</b> pour Safari), puis <b>Lorsque l’app est active</b>.', 'Reviens ici et touche <b>Réessayer</b>.'],
  app: ['Appuie longtemps sur l’icône <b>Rallypote</b>, puis touche <b>Infos</b> ou le <b>i</b>.', 'Touche <b>Autorisations</b>, puis <b>Position</b> et <b>Autoriser</b>.', 'Vérifie que la <b>localisation</b> du téléphone est allumée.', 'Reviens ici et touche <b>Réessayer</b>.'],
  web: ['Touche l’icône à gauche de l’adresse, en haut de l’écran.', 'Touche <b>Autorisations</b>, puis <b>Position</b> et <b>Autoriser</b>.', 'Vérifie que la <b>localisation</b> du téléphone est allumée.', 'Reviens ici et touche <b>Réessayer</b>.'],
};
let hooks = {}, waiting = 0;
export function placeHelp(h) {
  hooks = h; $('placeSteps').replaceChildren(...STEPS[ios ? 'ios' : app() ? 'app' : 'web'].map(t => { const li = document.createElement('li'); li.innerHTML = t; return li; }));
  $('placeNote').textContent = ''; if (!$('place').open) $('place').showModal();
}
// Réponse du téléphone après « Réessayer ».
export function placeAnswer(ok) {
  if (ok) { waiting = 0; if ($('place').open) $('place').close(); }
  else if (waiting) { waiting = 0; $('placeNote').textContent = 'Toujours refusée. Refais les étapes ci-dessus.'; }
}
$('placeRetry').addEventListener('click', () => { waiting = 1; $('placeNote').textContent = 'Je cherche ta position…'; hooks.retry(); });
$('placeSkip').addEventListener('click', () => { $('place').close(); hooks.skip(); });
