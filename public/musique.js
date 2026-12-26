// Musique : dans l'application Android, on commande le lecteur déjà ouvert sur le téléphone (Spotify, Deezer, YouTube Music…), sans compte ni clé.
// Dans un navigateur, un site n'a pas le droit de toucher aux autres applications : on ouvre seulement le service choisi.
import { natif, dire, quand } from './natif.js';
import { line } from './icons.js';
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (kids, act, cls, label) => { const b = el('button', cls); b.type = 'button'; b.append(...[kids].flat()); if (label) b.setAttribute('aria-label', label); b.addEventListener('click', act); return b; };
const write = (e, t) => { if (e.textContent !== t) e.textContent = t; };
const APPS = [['spotify', 'Spotify', 'https://open.spotify.com/'], ['deezer', 'Deezer', 'https://www.deezer.com/'], ['youtube', 'YouTube Music', 'https://music.youtube.com/'], ['apple', 'Apple Music', 'https://music.apple.com/']];
let got = [], plays = false, name = '', by = '', used = 0, old = false, blind = 0, settle = 0, count = 0, told = null, nous = -1e9, ouvert = -1e9, neuf = -1e9, timer;
// Android dit combien de lecteurs jouent, sans dire lesquels : nos propres phrases comptent, et trente secondes après (le son de la page reste ouvert). Pendant ce temps, un seul lecteur ne prouve rien.
export const sonne = () => { const t = performance.now(); if (t > nous + 28_000) ouvert = t; nous = t; blind = nous + 35_000; clearTimeout(timer); timer = setTimeout(judge, 35_100); };
// Ce qui joue vraiment. Juste après un appui, on laisse au lecteur le temps d'obéir.
function judge() {
  if (old || performance.now() < settle) return; const was = plays;
  if (!count) plays = false; else if (performance.now() > blind || count > 1) plays = true; else if (told != null) plays = told;
  if (plays && !was && performance.now() - neuf > 3000 && Date.now() - used > 10_000) name = by = ''; // relancée ailleurs : le titre gardé est peut-être celui d'un autre lecteur
  if (was !== plays) paint();
}
// Un ordre franc, jamais « l'inverse » : le bouton fait toujours ce que montre son dessin. L'ancienne application ne connaît que « l'inverse », et ne sait pas ce qui joue : son bouton montre alors les deux.
const send = f => () => {
  used = Date.now(); if (f !== 'lecture') { name = by = ''; plays = true; dire({ t: 'musique', fait: f }); } else if (old) dire({ t: 'musique', fait: f }); else { plays = !plays; dire({ t: 'musique', fait: plays ? 'joue' : 'pause' }); }
  told = null; settle = performance.now() + 2000; setTimeout(() => { dire({ t: 'musique', fait: 'etat' }); judge(); }, 2050); paint();
};
const play = button([line('lecture'), line('pause2')], send('lecture'), 'play'), box = $('musiqueBox');
const title = el('b'), who = el('span'), about = el('span', 'about'), row = el('div', 'keys'), card = el('div', 'playing'), apps = el('div', 'apps'), how = el('p', 'note');
about.append(title, who); row.append(button(line('avant'), send('avant'), '', 'Titre précédent'), play, button(line('apres'), send('apres'), '', 'Titre suivant')); card.append(about, row);
const hint = el('details', 'note'); hint.append(el('summary', '', 'Afficher le nom de la chanson'), el('p', '', 'Avec Spotify : ouvre ses réglages, partie Lecture, et active « Statut de diffusion de l’appareil ». Si la ligne manque ou reste grise, Spotify ne donne pas le titre sur ce téléphone.'));
box.append(...(natif ? [card, apps, hint] : [apps, how])); write(how, (navigator.audioSession ? 'Lance ta musique, puis reviens ici : elle continue pendant que le GPS parle. Ouvrir ton micro peut la couper. ' : '') + 'Les boutons pour commander la musique n’existent que dans l’application Android de Rallypote.');
apps.append(...APPS.map(([k, l, url]) => { const b = natif ? button(l, () => { used = Date.now(); dire({ t: 'musique', fait: 'ouvre', app: k }); }) : Object.assign(el('a', '', l), { href: url, target: '_blank', rel: 'noopener' }); b.dataset.app = k; return b; }));
function paint() {
  const b = $('music'); b.classList.toggle('on', plays && !old); b.setAttribute('aria-label', plays ? `Musique en cours${name ? ` : ${name}` : ''}` : 'Musique');
  play.classList.toggle('on', plays && !old); play.classList.toggle('both', old); play.setAttribute('aria-label', old ? 'Lecture ou pause' : plays ? 'Pause' : 'Lecture');
  write(title, name || (old ? 'Ta musique' : plays ? 'Musique en cours' : 'Musique en pause')); write(who, name ? by : ''); hint.hidden = !!name || !got.includes('spotify');
  for (const a of apps.children) { a.classList.toggle('here', got.includes(a.dataset.app)); a.hidden = natif && got.length > 0 && !got.includes(a.dataset.app); }
}
quand('musique', m => {
  if (m.apps) old = m.n == null; // application d'avant : elle ne sait pas dire si ça joue
  got = m.apps ?? got; const avant = count; count = m.n ?? count;
  // Notre son reste ouvert 30 s : un lecteur de moins avant cela, c'est la musique qui s'arrête.
  if (!count) told = null; else if (count > avant) told = !avant && performance.now() > ouvert + 1500 ? true : null; else if (count === 1 && avant > 1 && performance.now() < nous + 28_000) told = false;
  if (m.titre != null && (m.joue !== false || !plays)) { neuf = performance.now(); name = String(m.titre).slice(0, 120); by = String(m.artiste ?? '').slice(0, 120); }
  if (typeof m.joue === 'boolean') told = m.joue;
  judge(); paint();
});
setInterval(paint, 60_000); setInterval(() => { if (natif && $('musique').open && !old) dire({ t: 'musique', fait: 'etat' }); }, 2000);
export function musique() { dire({ t: 'musique', fait: 'etat' }); paint(); if (!$('musique').open) $('musique').showModal(); }
paint();
