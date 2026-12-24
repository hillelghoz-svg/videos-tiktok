// Musique : dans l'application Android, on commande le lecteur déjà ouvert sur le téléphone (Spotify, Deezer, YouTube Music…), sans compte ni clé.
// Dans un navigateur, un site n'a pas le droit de toucher aux autres applications : on ouvre seulement le service choisi.
import { natif, dire, quand } from './natif.js';
import { line } from './icons.js';
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (kids, act, cls, label) => { const b = el('button', cls); b.type = 'button'; b.append(...[kids].flat()); if (label) b.setAttribute('aria-label', label); b.addEventListener('click', act); return b; };
const write = (e, t) => { if (e.textContent !== t) e.textContent = t; };
const APPS = [['spotify', 'Spotify', 'https://open.spotify.com/'], ['deezer', 'Deezer', 'https://www.deezer.com/'], ['youtube', 'YouTube Music', 'https://music.youtube.com/'], ['apple', 'Apple Music', 'https://music.apple.com/']];
let got = [], plays = false, name = '', by = '', used = 0, old = false, blind = 0, timer, count = 0;
// `plays` : ce qu'on croit ; corrigé par le téléphone. Une phrase du GPS compte aussi comme un son : pendant qu'elle passe (et trente secondes après), on n'en déduit rien.
export const sonne = () => { blind = performance.now() + 35_000; };
const send = f => () => {
  used = Date.now(); const before = count;
  if (f === 'lecture') plays = !plays; else { plays = true; name = by = ''; }
  dire({ t: 'musique', fait: f }); paint(); clearTimeout(timer);
  timer = setTimeout(() => { if (f === 'lecture' && !name && performance.now() > blind && (plays ? count <= before : count >= before)) { plays = count > 0; paint(); } }, 1500);
};
const play = button([line('lecture'), line('pause2')], send('lecture'), 'play'), box = $('musiqueBox');
const title = el('b'), who = el('span'), about = el('span', 'about'), row = el('div', 'keys'), card = el('div', 'playing'), apps = el('div', 'apps'), how = el('p', 'note');
about.append(title, who); row.append(button(line('avant'), send('avant'), '', 'Titre précédent'), play, button(line('apres'), send('apres'), '', 'Titre suivant')); card.append(about, row);
const hint = el('details', 'note'); hint.append(el('summary', '', 'Afficher le nom de la chanson'), el('p', '', 'Avec Spotify : ouvre ses réglages, partie Lecture, et active « Statut de diffusion de l’appareil ». Si la ligne manque ou reste grise, Spotify ne donne pas le titre sur ce téléphone.'));
box.append(...(natif ? [card, apps, hint] : [apps, how])); write(how, 'Les boutons pour commander la musique n’existent que dans l’application Android de Rallypote.');
apps.append(...APPS.map(([k, l, url]) => { const b = natif ? button(l, () => { used = Date.now(); dire({ t: 'musique', fait: 'ouvre', app: k }); }) : Object.assign(el('a', '', l), { href: url, target: '_blank', rel: 'noopener' }); b.dataset.app = k; return b; }));
function paint() {
  const b = $('music'); b.hidden = !natif || !(old || plays || Date.now() - used < 600_000); b.classList.toggle('on', plays); b.setAttribute('aria-label', plays ? `Musique en cours${name ? ` : ${name}` : ''}` : 'Musique');
  play.classList.toggle('on', plays); play.setAttribute('aria-label', plays ? 'Pause' : 'Lecture');
  write(title, name || (plays ? 'Musique en cours' : 'Musique en pause')); write(who, name ? by : ''); hint.hidden = !!name || !got.includes('spotify');
  for (const a of apps.children) { a.classList.toggle('here', got.includes(a.dataset.app)); a.hidden = natif && got.length > 0 && !got.includes(a.dataset.app); }
}
quand('musique', m => {
  if (m.apps) old = m.n == null; // application d'avant : elle ne sait pas dire si ça joue
  got = m.apps ?? got; count = m.n ?? count;
  if (m.titre != null) { name = String(m.titre).slice(0, 120); by = String(m.artiste ?? '').slice(0, 120); }
  if (typeof m.joue === 'boolean') plays = m.joue; else if (m.n != null && performance.now() > blind) plays = m.n > 0;
  paint();
});
setInterval(paint, 60_000);
export function musique() { dire({ t: 'musique', fait: 'etat' }); paint(); if (!$('musique').open) $('musique').showModal(); }
paint();
