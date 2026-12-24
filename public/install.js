// Installer l'application sur l'écran d'accueil du téléphone.
import { moved } from './arrive.js';
const $ = id => document.getElementById(id);
const alone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let ask = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; paint(); });
addEventListener('appinstalled', () => { ask = null; for (const b of ['install', 'install2']) $(b).hidden = true; });
let on = false;
function paint() { for (const b of ['install', 'install2']) $(b).hidden = !on || alone(); }
export function installable() {
  if (on) return; on = true; paint(); if (moved && !alone()) setTimeout(welcome, 1500);
  // Une nouvelle copie est prête : elle peut servir, cette page-ci a fini de charger.
  const go = w => { const ready = () => w.state === 'installed' && w.postMessage('prêt'); ready(); w.addEventListener('statechange', ready); };
  setTimeout(() => navigator.serviceWorker?.register('sw.js').then(r => { if (r.waiting) go(r.waiting); if (r.installing) go(r.installing); r.addEventListener('updatefound', () => r.installing && go(r.installing)); return r.update(); }).catch(e => console.warn('installation', e.message)), 3000); // la carte d'abord
}
// L'onglet du navigateur surprend quand on avait déjà l'application : on propose tout de suite de la remettre.
function welcome() {
  const d = document.createElement('dialog'), h = document.createElement('h2'), p = document.createElement('p'), yes = document.createElement('button'), no = document.createElement('button');
  d.id = 'welcome'; h.textContent = 'Ton compte est arrivé'; p.textContent = 'Dernière étape : installe Rallypote pour retrouver ton application en plein écran, sans la barre du navigateur. Tu pourras ensuite supprimer l’ancienne icône.';
  yes.type = no.type = 'button'; yes.className = 'main'; yes.textContent = 'Installer Rallypote'; no.textContent = 'Plus tard';
  yes.addEventListener('click', () => { d.close(); $('install2').click(); }); no.addEventListener('click', () => d.close());
  d.append(h, p, yes, no); document.body.append(d); d.showModal();
}
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
for (const b of ['install', 'install2']) $(b).addEventListener('click', async () => {
  if (ask) { const a = ask; ask = null; await a.prompt(); return; }
  $('howIos').hidden = !ios; $('howOther').hidden = ios; $('how').showModal();
});
