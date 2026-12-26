// Arrivée par un lien : qui invite, un prénom, un bouton. Un lien mort se voit tout de suite, sans donner sa position.
import { agreed } from './accord.js';
import { lib } from './map.js';
import { outside, moveCode } from './install.js';
const $ = id => document.getElementById(id);
const WHY = ['code', 'full', 'closed', 'slow'];
const DEAD = {
  code: ['Groupe introuvable', 'Il est peut-être terminé, ou ton lien est trop vieux. Réessaie dans un instant, ou demande un nouveau lien.'],
  full: ['Ce groupe est complet', 'Il faut attendre que quelqu’un parte, puis réessayer.'],
  closed: ['L’entrée du groupe est fermée', 'Il n’accepte plus personne. Demande au chef de file de la rouvrir.'],
  slow: ['Trop d’essais', 'Attends une minute, puis réessaie.'],
};
// Ce que le serveur dit d'un code : { host, n } ou { why }. Rien si on ne sait pas (réseau, ancien serveur) : on laisse alors essayer.
export async function look(code) {
  try {
    const r = await fetch('api/apercu', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }), signal: AbortSignal.timeout(6000) }), a = await r.json();
    return typeof a.host === 'string' || WHY.includes(a.why) ? a : null;
  } catch { return null; }
}
let now = null, seen = false, busy = null; // code affiché ; seen : le serveur a répondu ; busy : question en cours
const say = (title, text) => { $('guestT').textContent = title; $('guestN').textContent = text; };
const form = () => $('start').classList;
export const invitedNow = () => form().contains('invited') && !form().contains('dead');
export async function openInvite(code, back) { // back : on était déjà dans ce groupe, sa place est peut-être encore gardée
  if (now === code && seen) return;
  if (now !== code) { now = code; seen = false; form().remove('dead', 'all'); form().add('invited'); say(back ? 'Ton groupe t’attend' : 'On t’invite à rouler', ''); }
  $('guest').hidden = $('deal').hidden = $('others').hidden = false; $('dealLaw').hidden = $('guestW').hidden = agreed(); outside($('guest')); if (!back) moveCode($('guest'), code);
  $('join').classList.add('main'); $('create').classList.remove('main');
  if (busy === code) return; busy = code;
  const a = await look(code); busy = null; if (now !== code || !a) return;
  if (a.why) { if (!back) deadInvite(a.why, code); return; }
  seen = true; form().remove('dead'); $('deadBox').hidden = true; lib().catch(() => {}); // il va sans doute entrer : la carte se prépare
  say(back ? 'Ton groupe t’attend' : `${a.host} t’invite à rouler`, a.n > 1 ? `${a.n} personnes sont dans le groupe.` : 'Son groupe t’attend.');
}
export function deadInvite(why, code) { $('guestW').hidden = true;
  now = code; seen = false; form().add('invited', 'dead'); say(...(DEAD[why] ?? DEAD.code));
  $('guest').hidden = $('deadBox').hidden = false;
}
export const isDead = why => WHY.includes(why);
export const deadText = why => DEAD[why].join('. ');
export function closeInvite() {
  now = null; seen = false; form().remove('invited', 'dead', 'all');
  for (const i of ['guest', 'deal', 'others', 'deadBox']) $(i).hidden = true;
  $('join').classList.remove('main'); $('create').classList.add('main');
}
$('others').addEventListener('click', () => { form().add('all'); $('others').hidden = true; });
$('deadRetry').addEventListener('click', async () => {
  const b = $('deadRetry'), code = now; if (b.disabled) return; b.disabled = true; b.textContent = 'Je cherche…';
  const a = await look(code); b.disabled = false; b.textContent = 'Réessayer'; if (now !== code) return;
  if (!a) return say('Pas de réponse', 'Vérifie ta connexion, puis réessaie.');
  if (a.why) return deadInvite(a.why, code);
  now = null; $('deadBox').hidden = true; openInvite(code);
});
