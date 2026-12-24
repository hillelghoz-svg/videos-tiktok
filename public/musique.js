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
let shown = read(), got = [];
const go = f => () => dire({ t: 'musique', fait: f });
const keys = big => { const play = button(line('lecture'), go('lecture'), 'play', 'Lecture ou pause'); return [big && button(line('avant'), go('avant'), '', 'Titre précédent'), play, button(line('apres'), go('apres'), '', 'Titre suivant')].filter(Boolean); };

// Bandeau sur la carte.
const bar = $('lecteur'), open = button([el('i', 'cover'), el('span')], () => musique(), 'song', 'Musique'); bar.append(open, ...keys(false));
// Fiche.
const box = $('musiqueBox'), disc = el('i', 'cover'), title = el('b'), who = el('span'), row = el('div', 'keys'), card = el('div', 'playing'), text = el('span', 'about'); text.append(title, who); row.append(...keys(true)); card.append(disc, text, row);
const note = el('p', 'note', 'Ta musique continue pendant que tu roules. Les boutons pour la commander d’ici n’existent que dans l’application Android de Rallypote.'), how = el('p', 'note'), apps = el('div', 'apps');
const bold = el('b', '', 'Lecteur sur la carte'), hint = el('span', '', 'Pause et titre suivant, pendant que tu roules.'), sw = button('', () => { shown = !shown; try { localStorage.setItem('lecteur', shown ? '1' : '0'); } catch {} paint(); }, '', 'Lecteur sur la carte'), goal = el('div', 'goal'), left = el('span'); sw.setAttribute('role', 'switch'); left.append(bold, hint); goal.append(left, sw);
box.append(...(natif ? [card] : []), apps, ...(natif ? [goal, how] : [note]));
apps.append(...APPS.map(([k, l, url]) => { const b = natif ? button(l, () => dire({ t: 'musique', fait: 'ouvre', app: k })) : Object.assign(el('a', '', l), { href: url, target: '_blank', rel: 'noopener' }); b.dataset.app = k; return b; }));

write(open.lastChild, 'Ta musique'); write(title, 'Ta musique'); write(who, 'Lance une application ci-dessous, puis commande-la d’ici');
write(how, 'La musique baisse quand le GPS parle.'); for (const c of [open.firstChild, disc]) c.append(line('musique'));
function paint() {
  $('lecteur').hidden = !natif || !shown;
  sw.setAttribute('aria-checked', shown); write(sw, shown ? 'Activé' : 'Désactivé');
  for (const b of apps.children) b.classList.toggle('here', got.includes(b.dataset.app));
}
quand('musique', m => { got = m.apps ?? got; paint(); });
export function musique() { dire({ t: 'musique', fait: 'etat' }); paint(); if (!$('musique').open) $('musique').showModal(); }
paint();
