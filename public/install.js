// Installer l'application sur l'écran d'accueil du téléphone.
import { moved } from './arrive.js';
const $ = id => document.getElementById(id);
const alone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// Sur iPhone, les navigateurs cachés dans TikTok, Instagram, Snapchat… n'ont pas « Sur l'écran d'accueil ».
const inside = ios && (/tiktok|musical_ly|bytedance|instagram|fban|fbav|snapchat|twitter|linkedin|pinterest/i.test(navigator.userAgent) || (/iphone|ipad|ipod/i.test(navigator.userAgent) && !/safari\//i.test(navigator.userAgent)));
let ask = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; paint(); });
addEventListener('appinstalled', () => { ask = null; keep({ n: 9 }); $('welcome')?.close(); for (const b of ['install', 'install2']) $(b).hidden = true; });
let on = false;
function paint() { for (const b of ['install', 'install2']) $(b).hidden = !on || alone(); }
export function installable() {
  if (on) return; on = true; paint(); if (moved && !alone()) setTimeout(welcome, 1500, 'Ton compte est arrivé', 'Dernière étape : installe Rallypote pour retrouver ton application en plein écran, sans la barre du navigateur. Tu pourras ensuite supprimer l’ancienne icône.');
  // Une nouvelle copie est prête : elle peut servir, cette page-ci a fini de charger.
  const go = w => { const ready = () => w.state === 'installed' && w.postMessage('prêt'); ready(); w.addEventListener('statechange', ready); };
  setTimeout(() => navigator.serviceWorker?.register('sw.js').then(r => { if (r.waiting) go(r.waiting); if (r.installing) go(r.installing); r.addEventListener('updatefound', () => r.installing && go(r.installing)); return r.update(); }).catch(e => console.warn('installation', e.message)), 3000); // la carte d'abord
}
// En arrivant sur le site avec un téléphone, on propose de l'installer. Pas à un invité qui rejoint un groupe, ni à qui
// revient dans un trajet. « Continuer sur le site » : on attend trois jours, et on n'insiste plus après trois refus.
const phone = ios || /android/i.test(navigator.userAgent), seen = () => { try { return JSON.parse(localStorage.getItem('offre')) ?? {}; } catch { return {}; } };
const keep = v => { try { localStorage.setItem('offre', JSON.stringify(v)); } catch {} };
const bare = !location.hash; // un lien d'invitation, d'ami ou de sortie passe avant
// Promesse tenue quand la fenêtre se ferme, ou tout de suite s'il n'y a rien à proposer : l'accord et la carte viennent après.
export function offer() {
  const { n = 0, at = 0 } = seen();
  if (!phone || !bare || moved || alone() || n > 2 || Date.now() - at < 3 * 864e5 || document.querySelector('dialog[open]')) return Promise.resolve();
  keep({ n: n + 1, at: Date.now() });
  return new Promise(done => welcome('Installe Rallypote', 'Gratuit et sans compte. L’icône se range avec tes autres applis et s’ouvre en plein écran.', 'Continuer sur le site').addEventListener('close', () => $('how').open ? $('how').addEventListener('close', done, { once: true }) : done()));
}
addEventListener('hashchange', () => $('welcome')?.close());
// L'onglet du navigateur surprend quand on avait déjà l'application : on propose aussi de la remettre.
function welcome(title, text, later = 'Plus tard') {
  const d = document.createElement('dialog'), i = document.createElement('img'), h = document.createElement('h2'), p = document.createElement('p'), yes = document.createElement('button'), no = document.createElement('button');
  d.id = 'welcome'; d.setAttribute('aria-labelledby', 'welcomeT'); h.id = 'welcomeT'; h.textContent = title; p.textContent = text; i.src = 'img/nom.webp?v=1'; i.alt = ''; i.width = 808; i.height = 250;
  yes.type = no.type = 'button'; yes.className = 'main'; yes.textContent = 'Installer Rallypote'; no.textContent = later;
  yes.addEventListener('click', async () => { yes.disabled = true; try { await start(); } finally { d.close(); } }); no.addEventListener('click', () => d.close()); d.addEventListener('close', () => d.remove());
  d.append(i, h, p, yes, no); document.body.append(d); d.showModal(); return d;
}
async function start() {
  if (!ask && phone && !ios) await new Promise(r => { addEventListener('beforeinstallprompt', r, { once: true }); setTimeout(r, 1200); }); // Chrome l'annonce parfois un peu tard
  if (ask) { const a = ask; ask = null; await a.prompt(); return; }
  $('howIos').hidden = !ios; $('howOther').hidden = ios; $('howOut').hidden = !inside; $('how').showModal();
}
$('howCopy').addEventListener('click', async e => {
  const url = location.origin + '/', b = e.currentTarget; let ok = false; try { await navigator.clipboard.writeText(url); ok = true; } catch {}
  b.textContent = ok ? 'Adresse copiée' : url.replace(/^https?:\/\/|\/$/g, ''); setTimeout(() => { b.textContent = 'Copier l’adresse'; }, 6000);
});
for (const b of ['install', 'install2']) $(b).addEventListener('click', start);
