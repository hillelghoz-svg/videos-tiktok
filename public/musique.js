// Musique : dans l'application Android, on commande le lecteur déjà ouvert sur le téléphone (Spotify, Deezer, YouTube Music…), sans compte ni clé.
// Dans un navigateur, un site n'a pas le droit de toucher aux autres applications : on ouvre seulement le service choisi.
import { natif, dire, quand } from './natif.js';
import { line } from './icons.js';
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (kids, act, cls, label) => { const b = el('button', cls); b.type = 'button'; b.append(...[kids].flat()); if (label) b.setAttribute('aria-label', label); b.addEventListener('click', act); return b; };
const write = (e, t) => { if (e.textContent !== t) e.textContent = t; };
const APPS = [['spotify', 'Spotify', 'https://open.spotify.com/'], ['deezer', 'Deezer', 'https://www.deezer.com/'], ['youtube', 'YouTube Music', 'https://music.youtube.com/'], ['apple', 'Apple Music', 'https://music.apple.com/']];
const read = () => { try { return localStorage.getItem('lecteur') !== '0'; } catch { return true; } };
let tried = false, now = null, shown = read(), got = [];
const go = f => () => dire({ t: 'musique', fait: f });
const keys = big => { const play = button(line('lecture'), go('lecture'), 'play', 'Lecture'); return [big && button(line('avant'), go('avant'), '', 'Titre précédent'), play, button(line('apres'), go('apres'), '', 'Titre suivant')].filter(Boolean); };

// Bandeau sur la carte.
const bar = $('lecteur'), open = button([el('i', 'cover'), el('span')], () => musique(), 'song', 'Musique'); bar.append(open, ...keys(false));
// Fiche.
const box = $('musiqueBox'), disc = el('i', 'cover'), title = el('b'), who = el('span'), row = el('div', 'keys'), card = el('div', 'playing'), text = el('span', 'about'); text.append(title, who); row.append(...keys(true)); card.append(disc, text, row);
const note = el('p', 'note', 'Ta musique continue pendant que tu roules. Les boutons pour la commander d’ici n’existent que dans l’application Android de Rallypote.'), how = el('p', 'note'), stuck = el('div', 'stuck'), access = button('Afficher le titre en cours', () => { tried = true; dire({ t: 'musique', fait: 'acces' }); }), apps = el('div', 'apps');
stuck.append(el('p', 'note', 'Android bloque ce réglage ? Ouvre les réglages de Rallypote, touche les trois points en haut à droite, puis « Autoriser les paramètres restreints ». Reviens ici et recommence.'), button('Ouvrir les réglages', () => dire({ t: 'reglages' }))); stuck.hidden = true;
const bold = el('b', '', 'Lecteur sur la carte'), hint = el('span', '', 'Le titre et les boutons, pendant que tu roules.'), sw = button('', () => { shown = !shown; try { localStorage.setItem('lecteur', shown ? '1' : '0'); } catch {} paint(); }, '', 'Lecteur sur la carte'), goal = el('div', 'goal'), left = el('span'); sw.setAttribute('role', 'switch'); left.append(bold, hint); goal.append(left, sw);
box.append(...(natif ? [card] : []), apps, ...(natif ? [goal, how, access, stuck] : [note]));
apps.append(...APPS.map(([k, l, url]) => { const b = natif ? button(l, () => dire({ t: 'musique', fait: 'ouvre', app: k })) : Object.assign(el('a', '', l), { href: url, target: '_blank', rel: 'noopener' }); b.dataset.app = k; return b; }));

function paint() {
  const on = !!now?.joue, name = now?.titre || (on ? 'Musique en cours' : now?.acces ? 'Aucune musique' : 'Ta musique'), by = now?.titre ? now.artiste || now.app || '' : on ? '' : 'Lance une application ci-dessous, puis commande-la d’ici';
  $('lecteur').hidden = !natif || !shown || (now?.acces && !on && !now.titre);
  write(open.lastChild, name); write(title, name); write(who, by);
  for (const c of document.querySelectorAll('#lecteur .cover, #musiqueBox .cover')) { c.style.backgroundImage = now?.image ? `url("${now.image}")` : ''; if (now?.image) c.replaceChildren(); else if (!c.firstChild) c.append(line('musique')); }
  for (const b of document.querySelectorAll('.play')) { const k = on ? 'pause2' : 'lecture'; if (b.dataset.k !== k) { b.dataset.k = k; b.replaceChildren(line(k)); b.setAttribute('aria-label', on ? 'Pause' : now?.acces ? 'Lecture' : 'Lecture ou pause'); } }
  sw.setAttribute('aria-checked', shown); write(sw, shown ? 'Activé' : 'Désactivé'); access.hidden = !!now?.acces;
  write(how, now?.acces ? 'La musique baisse quand le GPS parle.' : 'Les boutons marchent déjà, et la musique baisse quand le GPS parle. Pour voir aussi le titre, Android demande un droit très large : il va te prévenir que Rallypote pourrait lire toutes tes notifications. Rallypote ne s’en sert que pour le titre, l’artiste et la pochette, et rien ne part de ton téléphone.');
  stuck.hidden = !tried || !!now?.acces;
  for (const b of apps.children) b.classList.toggle('here', got.includes(b.dataset.app));
}
quand('musique', m => { const cover = m.image ?? (now && m.titre === now.titre && m.titre ? now.image : null); now = { ...m, image: cover }; got = m.apps ?? got; paint(); });
export function musique() { dire({ t: 'musique', fait: 'etat' }); paint(); if (!$('musique').open) $('musique').showModal(); }
paint();
