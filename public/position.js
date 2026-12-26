import { natif, dire } from './natif.js';
import { inside, outside } from './install.js';
// Position refusée : dire où l'autoriser, selon le téléphone, et permettre de rester sans être vu (passager).
const $ = id => document.getElementById(id);
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const app = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const STEPS = {
  natif: ['Touche <b>Ouvrir les réglages</b>, puis <b>Autorisations</b>.', 'Touche <b>Position</b>, puis <b>Autoriser seulement si l’appli est en cours d’utilisation</b>, et laisse <b>Position exacte</b> activé.', 'Vérifie que la <b>localisation</b> du téléphone est allumée.', 'Reviens ici et touche <b>Réessayer</b>.'],
  ios: ['Ouvre les <b>Réglages</b> de l’iPhone, puis <b>Confidentialité et sécurité</b>.', 'Touche <b>Service de localisation</b> : il doit être activé.', 'Dans la liste, touche ton navigateur (<b>Sites web Safari</b> pour Safari), puis <b>Lorsque l’app est active</b>.', 'Reviens ici et touche <b>Réessayer</b>.'],
  app: ['Appuie longtemps sur l’icône <b>Rallypote</b>, puis touche <b>Infos</b> ou le <b>i</b>.', 'Touche <b>Autorisations</b>, puis <b>Position</b> et <b>Autoriser</b>.', 'Vérifie que la <b>localisation</b> du téléphone est allumée.', 'Reviens ici et touche <b>Réessayer</b>.'],
  web: ['Touche l’icône à gauche de l’adresse, en haut de l’écran.', 'Touche <b>Autorisations</b>, puis <b>Position</b> et <b>Autoriser</b>.', 'Vérifie que la <b>localisation</b> du téléphone est allumée.', 'Reviens ici et touche <b>Réessayer</b>.'],
};
let hooks = {}, waiting = 0, mic = false;
const TITLE = $('placeT').textContent, ALONE = $('place').querySelector('p.note:last-child');
// Même fiche pour le micro : mêmes gestes, autre mot.
export function micHelp(retry) {
  placeHelp({ retry: () => { $('place').close(); retry(); }, skip: () => {} }); mic = true;
  $('placeT').textContent = 'Autoriser le micro'; $('placeSkip').hidden = ALONE.hidden = true;
  if (inside) return; const steps = ios ? ['Ouvre les <b>Réglages</b> de l’iPhone, puis ton navigateur (<b>Apps</b>, <b>Safari</b>).', 'Touche <b>Microphone</b>, puis <b>Autoriser</b> ou <b>Demander</b>.', 'Reviens ici et touche <b>Réessayer</b>.'] : (natif ? ['Touche <b>Ouvrir les réglages</b>, puis <b>Autorisations</b>.', 'Touche <b>Micro</b>, puis <b>Autoriser</b>.', 'Reviens ici et touche <b>Réessayer</b>.'] : STEPS[app() ? 'app' : 'web']).filter(t => !/localisation/.test(t)).map(t => t.replace('<b>Position</b>', '<b>Microphone</b>'));
  $('placeSteps').replaceChildren(...steps.map(item));
}
const item = t => { const li = document.createElement('li'); li.innerHTML = t; return li; };
export function placeHelp(h) {
  mic = false; $('placeT').textContent = TITLE; $('placeSkip').hidden = ALONE.hidden = false;
  hooks = h; $('placeSteps').replaceChildren(...STEPS[natif ? 'natif' : ios ? 'ios' : app() ? 'app' : 'web'].map(item));
  if (inside) { $('placeSteps').replaceChildren(); outside($('place')); $('placeSteps').after($('ailleurs')); } // TikTok, Instagram… : ces réglages n'y existent pas
  $('placeNote').textContent = ''; if (!$('place').open) $('place').showModal();
}
// Réponse du téléphone après « Réessayer ».
export function placeAnswer(ok) {
  if (mic) return; // la fiche parle du micro
  if (ok) { waiting = 0; if ($('place').open) $('place').close(); }
  else if (waiting) { waiting = 0; $('placeNote').textContent = 'Toujours refusée. Refais les étapes ci-dessus.'; }
}
$('placeRetry').addEventListener('click', () => { if (!mic) { waiting = 1; $('placeNote').textContent = 'Je cherche ta position…'; } hooks.retry(); });
if (natif) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Ouvrir les réglages'; b.addEventListener('click', () => dire({ t: 'reglages' })); $('placeRetry').before(b); }
$('placeSkip').addEventListener('click', () => { $('place').close(); hooks.skip(); });
