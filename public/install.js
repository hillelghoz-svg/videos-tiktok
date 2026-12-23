// Installer l'application sur l'écran d'accueil du téléphone.
const $ = id => document.getElementById(id);
const alone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let ask = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; paint(); });
addEventListener('appinstalled', () => { ask = null; for (const b of ['install', 'install2']) $(b).hidden = true; });
let on = false;
function paint() { for (const b of ['install', 'install2']) $(b).hidden = !on || alone(); }
export function installable() {
  if (on) return; on = true; paint();
  navigator.serviceWorker?.register('sw.js').catch(e => console.warn('installation', e.message));
}
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
for (const b of ['install', 'install2']) $(b).addEventListener('click', async () => {
  if (ask) { const a = ask; ask = null; await a.prompt(); return; }
  $('howIos').hidden = !ios; $('howOther').hidden = ios; $('how').showModal();
});
