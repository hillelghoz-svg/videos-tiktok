// Installer l'application sur l'écran d'accueil du téléphone.
import { moved } from './arrive.js';
const $ = id => document.getElementById(id);
const alone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// Les navigateurs cachés dans TikTok, Instagram, Snapchat… ne savent pas installer, et refusent souvent la position ou le micro.
const UA = navigator.userAgent;
export const inside = !window.RallypoteNatif && (/tiktok|musical_ly|bytedance|instagram|fban|fbav|fb_iab|snapchat|twitter|linkedin|pinterest/i.test(UA) || /; wv\)/.test(UA) || (/iphone|ipad|ipod/i.test(UA) && !/safari\//i.test(UA) && !alone()));
const browser = ios ? 'Safari' : 'Chrome', address = () => `${location.origin}/${/^#[A-Z0-9]{8}$/i.test(location.hash) ? location.hash : ''}`;
// Bouton « Copier » : si le téléphone refuse, on montre le texte pour le recopier.
export function copier(label, text) {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = label; let t;
  b.addEventListener('click', async () => { const v = text(); let ok = false; try { await navigator.clipboard.writeText(v); ok = true; } catch {} b.textContent = ok ? 'Copié' : v.replace(/^https?:\/\//, ''); clearTimeout(t); t = setTimeout(() => { b.textContent = label; }, 6000); }); return b;
}
const box = (id, text, b) => { const d = document.createElement('div'), p = document.createElement('p'); d.id = id; d.className = 'ailleurs'; p.append(...text); d.append(p, b); return d; };
const bold = t => { const b = document.createElement('b'); b.textContent = t; return b; };
// Même aide pour un invité et quand la position est refusée. Rejoindre d'ici reste possible.
export function outside(at) {
  document.getElementById('ailleurs')?.remove(); if (!inside) return false;
  at.append(box('ailleurs', ['Cette page est ouverte dans une autre appli, où le GPS et le micro peuvent être bloqués. Mieux : copie le lien, ouvre ', bold(browser), ' et colle-le.'], copier('Copier le lien', address))); return true;
}
// iPhone : un lien n'ouvre jamais l'application de l'écran d'accueil. Montré seulement à qui a suivi l'aide d'installation ici.
export function moveCode(at, code) {
  document.getElementById('dejaLa')?.remove(); let had = false; try { had = localStorage.getItem('installe') === '1'; } catch {}
  if (ios && had && !inside && !alone()) at.append(box('dejaLa', ['Rallypote est sur ton écran d’accueil ? Copie le code, ouvre l’appli et colle-le dans ', bold('Groupe'), '.'], copier('Copier le code', () => code)));
}
let ask = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; paint(); });
addEventListener('appinstalled', () => { ask = null; keep({ n: 9 }); $('welcome')?.close(); for (const b of ['install', 'install2']) $(b).hidden = true; });
let on = false;
function paint() { for (const b of ['install', 'install2']) $(b).hidden = !on || alone(); }
export function installable() {
  if (on) return; on = true; paint(); if (moved && !alone()) setTimeout(welcome, 1500, 'Ton compte est arrivé', 'Dernière étape : installe Rallypote pour retrouver ton application en plein écran, sans la barre du navigateur. Tu pourras ensuite supprimer l’ancienne icône.');
  // Une nouvelle copie est prête : elle peut servir, cette page-ci a fini de charger.
  const go = w => { const ready = () => w.state === 'installed' && w.postMessage('prêt'); ready(); w.addEventListener('statechange', ready); };
  const keepCopy = () => setTimeout(() => navigator.serviceWorker?.register('sw.js').then(r => { if (r.waiting) go(r.waiting); if (r.installing) go(r.installing); r.addEventListener('updatefound', () => r.installing && go(r.installing)); return r.update(); }).catch(e => console.warn('installation', e.message)), 3000); // la carte d'abord
  // La copie hors réseau contient MapLibre : elle attend une carte ouverte, ou une vraie visite de vingt secondes. Android en a parfois besoin pour proposer l'installation.
  if (window.maplibregl || (/android/i.test(UA) && !inside)) keepCopy(); else { let once = () => { once = () => {}; keepCopy(); }; addEventListener('carte', () => once()); setTimeout(() => once(), 20_000); }
  // Un compte existe : on demande au navigateur de ne pas l'effacer tout seul. Firefox poserait une question, on s'en passe.
  try { if (localStorage.getItem('compte') && !/firefox/i.test(UA)) navigator.storage?.persist?.().catch(() => {}); } catch {}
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
  let key = null; try { key = JSON.parse(localStorage.getItem('compte')); if (ios) localStorage.setItem('installe', '1'); } catch {}
  $('howIos').hidden = !ios; $('howOther').hidden = ios; $('howOut').hidden = !(ios && inside); $('howKey').hidden = !(ios && key); $('how').showModal(); // sur iPhone, l'application installée a sa propre mémoire
}
$('howCopy').replaceWith(Object.assign(copier('Copier l’adresse', address), { id: 'howCopy', className: 'main' }));
$('howKeyCopy').replaceWith(Object.assign(copier('Copier ma clé secrète', () => JSON.parse(localStorage.getItem('compte'))), { id: 'howKeyCopy' }));
for (const b of ['install', 'install2']) $(b).addEventListener('click', start);
