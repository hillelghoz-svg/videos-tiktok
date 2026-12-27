// Deux fiches : « Comment ça marche » et « Ton avis », avec les messages de Rallypote. Dans la page, pour ne pas quitter la carte des autres.
import { natif } from './natif.js';
import { line } from './icons.js';
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (text, act, cls) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', act); return b; };
function sheet(id, title) {
  const d = el('dialog'), top = el('div', 'top'), h = el('h2', '', title), x = button('', () => {}, 'x'), box = el('div', 'help-box'); h.id = id + 'T'; d.id = id; d.setAttribute('aria-labelledby', h.id); x.setAttribute('aria-label', 'Fermer');
  top.append(h, x); d.append(top, box); document.body.append(d); return box;
}
const LEGEND = [['parler', 'Parler', 'Touche : ton micro s’ouvre. Garde le doigt : juste un mot.'], ['casque', 'Salon vocal', 'Entendre tes amis et leur parler, comme au téléphone.'], ['copilote', 'Jarvis', 'Pose ta question à la voix.'], ['message', 'Dire au groupe', 'Un mot rapide, ou proposer un arrêt.'], ['attendez', 'Attendez-moi', 'Le groupe sait que tu es derrière.'], ['signaler', 'Signaler', 'Un danger sur la route.'], ['musique', 'Musique', 'Spotify, Deezer ou un autre.'], ['sortir', 'Quitter', 'Terminer le trajet, ou sortir du groupe.'], ['tout', 'Son', 'Tout entendre, l’important, ou rien.']];
const ASKED = [
  ['Inviter mes amis', 'Touche Groupe, écris ton prénom, puis Créer et inviter. Tes amis touchent le lien, c’est tout.'],
  ['Qui voit ma position ?', 'Ton groupe seulement. Ça s’arrête dès que tu quittes le groupe.'],
  ['On ne me voit pas', natif ? 'Vérifie que la position est autorisée, et que la notification Rallypote est là.' : 'Garde Rallypote ouvert, écran allumé. Vérifie que la position est autorisée.'],
  ['Je n’entends rien', 'Monte le son du téléphone, puis regarde Menu, Son.'],
  ['Le micro ne marche pas', 'Autorise-le pour Rallypote, puis Menu, Son, Essayer mon micro.'],
  ['Qui choisit la route ?', 'Le chef de file, ou son bras droit.'],
  ['Écouter ma musique', natif ? 'Touche la note de musique sur la carte.' : 'Touche la note de musique sur la carte pour ouvrir Spotify ou un autre service.'],
  ['Changer de téléphone', 'Mon profil, Sauvegarder mon compte. Sur le nouveau : Mon profil, J’ai déjà un compte.'],
];
{
    const box = sheet('guide', 'Comment ça marche'), ul = el('ul', 'legend');
    ul.append(...LEGEND.map(([i, a, b]) => { const li = el('li'), t = el('span'); t.append(el('b', '', a), b); li.append(line(i), t); return li; }));
    box.append(ul, ...ASKED.map(([q, a]) => { const d = el('details'); d.append(el('summary', '', q), el('p', 'note', a)); return d; }));
}
const box = sheet('avis', 'Ton avis');
export const helpSheet = () => $('guide').showModal();
// Le petit mot du Menu : un nouveau message de Rallypote depuis la dernière visite ? `last` est la date du plus récent.
const SEEN = 'nouvelles', seen = () => Number(localStorage.getItem(SEEN)) || 0;
export function newsRow(last) { const fresh = last > seen(); $('opinionSum').textContent = fresh ? 'Nouveau message de Rallypote' : 'Un bug, une idée ? Dis-le ici'; $('opinion').classList.toggle('fresh', fresh); }
async function news(into) {
  let l = []; try { l = await (await fetch('api/nouvelles', { cache: 'no-store', signal: AbortSignal.timeout?.(10_000) })).json(); } catch {}
  if (l[0]) { try { localStorage.setItem(SEEN, l[0].at); } catch {} newsRow(0); }
  if (!l.length) l = [{ text: 'Merci d’être là ! Rallypote vient de sortir et s’améliore grâce à toi. Un bug, une idée, un truc à changer ? Écris-le juste au-dessus, chaque message est lu.' }];
  into.replaceChildren(el('h3', '', 'Messages de Rallypote'), ...l.map(m => { const c = el('div', 'news'); c.append(el('p', '', m.text)); if (m.at) c.append(el('small', '', new Date(m.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }))); return c; }));
}
export function opinionSheet(moving, grouped) {
  if (!$('avis').open) $('avis').showModal();
  if (moving) return box.replaceChildren(el('p', '', 'À faire à l’arrêt.'));
  let why = 'idee'; const kinds = el('div', 'duo-row'), text = el('textarea'), note = el('p', 'note'), go = button('Envoyer mon avis', send, 'main'), form = el('div', 'help-box'), list = el('div', 'help-box');
  kinds.setAttribute('role', 'radiogroup'); kinds.setAttribute('aria-label', 'Sujet');
  kinds.append(...[['idee', 'Une idée'], ['probleme', 'Un bug']].map(([k, l]) => { const b = button(l, () => { why = k; for (const x of kinds.children) x.setAttribute('aria-checked', x === b); }); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', k === why); return b; }));
  text.id = 'avisText'; text.maxLength = 500; text.rows = 4; text.placeholder = 'Qu’est-ce qu’on améliore ?'; text.setAttribute('aria-label', 'Ton message'); note.setAttribute('role', 'status');
  form.append(el('p', '', 'Dis-nous tout : Rallypote s’améliore avec tes retours.'), kinds, text, go, note, el('p', 'note', 'Partent avec : la version, ton navigateur, seul ou en groupe. Jamais ta position, ton prénom ni le code.'));
  box.replaceChildren(form, list); news(list);
  async function send() {
    if (text.value.trim().length < 3) return void (note.textContent = 'Écris quelques mots.'); go.disabled = true; note.textContent = 'Envoi…';
    try {
      const r = await fetch('api/avis', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ why, text: text.value, group: grouped }), signal: AbortSignal.timeout?.(15_000) }); if (!r.ok) throw r.status;
      const done = el('p', '', 'Merci, c’est envoyé !'); done.setAttribute('role', 'status'); form.replaceChildren(done, button('Écrire un autre avis', () => opinionSheet(false, grouped)), button('Terminé', () => $('avis').close(), 'main'));
    } catch (e) { note.textContent = e === 429 ? 'Trop d’envois. Réessaie dans une heure.' : 'Rien n’est parti. Réessaie dans un moment.'; go.disabled = false; }
  }
}
