// Arrivée sur un ordinateur : un GPS y sert peu. On montre d'abord comment l'ouvrir sur le téléphone ; ni accord ni position tant qu'on ne demande rien.
import { qr } from './qr.js';
const $ = id => document.getElementById(id);
// Une souris, un grand écran, pas de doigt : une tablette, un téléphone couché ou en « version pour ordinateur » n'est pas un ordinateur.
const computer = () => matchMedia('(hover:hover) and (pointer:fine) and (min-width:900px) and (min-height:520px)').matches && !/android|iphone|ipad|mobile/i.test(navigator.userAgent) && (navigator.maxTouchPoints < 2 || /windows/i.test(navigator.userAgent));
// Vrai si l'écran d'ordinateur est montré : la carte attend alors que la personne choisisse. `stay` : elle préfère continuer ici.
export function desk(stay) {
  if (!computer()) return false;
  $('start').classList.add('desk'); $('desk').hidden = false; $('deskAt').textContent = location.host;
  qr(location.origin + '/', 'QR code pour ouvrir Rallypote sur ton téléphone').then(s => { $('deskQr').innerHTML = s; }).catch(() => { $('deskQr').hidden = true; });
  $('deskStay').onclick = () => { leave(); stay(); };
  return true;
}
const leave = () => { $('start').classList.remove('desk'); $('desk').hidden = true; };
