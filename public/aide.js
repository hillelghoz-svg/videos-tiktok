// Deux fiches : « Comment ça marche » et « Un problème, une idée ? ». Dans la page, pour ne pas quitter la carte des autres.
import { natif } from './natif.js';
import { line } from './icons.js';
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (text, act, cls) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', act); return b; };
function sheet(id, title) {
  const d = el('dialog'), top = el('div', 'top'), h = el('h2', '', title), x = button('', () => {}, 'x'), box = el('div', 'help-box'); h.id = id + 'T'; d.id = id; d.setAttribute('aria-labelledby', h.id); x.setAttribute('aria-label', 'Fermer');
  top.append(h, x); d.append(top, box); document.body.append(d); return box;
}
const LEGEND = [['parler', 'Parler', 'Touche : ton micro s’ouvre. Garde le doigt : juste un mot.'], ['casque', 'Salon vocal', 'Entendre tes amis et leur parler, comme au téléphone.'], ['copilote', 'Copilote', 'Pose ta question à la voix.'], ['message', 'Dire au groupe', 'Un mot rapide, ou proposer un arrêt.'], ['attendez', 'Attendez-moi', 'Le groupe sait que tu es derrière.'], ['signaler', 'Signaler', 'Un danger sur la route.'], ['musique', 'Musique', 'Spotify, Deezer ou un autre.'], ['sortir', 'Quitter', 'Terminer le trajet, ou sortir du groupe.'], ['tout', 'Son', 'Tout entendre, l’important, ou rien.']];
const ASKED = [
  ['Inviter mes amis', 'Touche Groupe, écris ton prénom, puis Créer et inviter. Tes amis touchent le lien, c’est tout.'],
  ['Qui voit ma position ?', 'Ton groupe seulement. Ça s’arrête dès que tu quittes le groupe.'],
  ['On ne me voit pas', natif ? 'Vérifie que la position est autorisée, et que la notification Rallypote est là.' : 'Garde Rallypote ouvert, écran allumé. Vérifie que la position est autorisée.'],
  ['Je n’entends rien', 'Monte le son du téléphone, puis regarde Menu, Son.'],
  ['Le micro ne marche pas', 'Autorise-le pour Rallypote, puis Menu, Son, Essayer mon micro.'],
  ['Qui choisit la route ?', 'Le chef de file, ou son bras droit.'],
  ['Écouter ma musique', natif ? 'Touche la note de musique sur la carte.' : 'Touche la note de musique sur la carte pour ouvrir Spotify ou un autre service.'],
  ['Changer de téléphone', 'Mon profil, Copier ma clé secrète. Colle-la dans Mon profil sur le nouveau.'],
];
{
    const box = sheet('guide', 'Comment ça marche'), ul = el('ul', 'legend');
    ul.append(...LEGEND.map(([i, a, b]) => { const li = el('li'), t = el('span'); t.append(el('b', '', a), b); li.append(line(i), t); return li; }));
    box.append(ul, ...ASKED.map(([q, a]) => { const d = el('details'); d.append(el('summary', '', q), el('p', 'note', a)); return d; }));
}
const box = sheet('avis', 'Un problème, une idée ?');
export const helpSheet = () => $('guide').showModal();
export function opinionSheet(moving, grouped) {
  if (!$('avis').open) $('avis').showModal();
  if (moving) return box.replaceChildren(el('p', '', 'À faire à l’arrêt.'));
  let why = 'probleme'; const kinds = el('div', 'duo-row'), text = el('textarea'), label = el('label', '', 'Raconte en une phrase'), note = el('p', 'note'), go = button('Envoyer', send, 'main');
  kinds.setAttribute('role', 'radiogroup'); kinds.setAttribute('aria-label', 'Sujet');
  kinds.append(...[['probleme', 'Un problème'], ['idee', 'Une idée']].map(([k, l]) => { const b = button(l, () => { why = k; for (const x of kinds.children) x.setAttribute('aria-checked', x === b); }); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', k === why); return b; }));
  text.id = 'avisText'; text.maxLength = 500; text.rows = 4; label.htmlFor = 'avisText'; note.setAttribute('role', 'status');
  box.replaceChildren(kinds, label, text, note, go, el('p', 'note', 'Partent avec : la version, ton navigateur, seul ou en groupe. Jamais ta position, ton prénom ni le code.'));
  async function send() {
    if (text.value.trim().length < 3) return void (note.textContent = 'Écris quelques mots.'); go.disabled = true; note.textContent = 'Envoi…';
    try {
      const r = await fetch('api/avis', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ why, text: text.value, group: grouped }), signal: AbortSignal.timeout?.(15_000) }); if (!r.ok) throw r.status;
      box.replaceChildren(el('p', '', 'Merci, c’est envoyé.'), button('Terminé', () => $('avis').close(), 'main'));
    } catch (e) { note.textContent = e === 429 ? 'Trop d’envois. Réessaie dans une heure.' : 'Rien n’est parti. Réessaie dans un moment.'; go.disabled = false; }
  }
}
