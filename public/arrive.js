// Changement d'adresse : le compte et les réglages sont gardés par le téléphone, un par adresse.
// L'ancienne adresse les confie à la nouvelle dans la partie du lien après « # », qui n'est jamais envoyée au serveur.
const OLD = 'https://gps-entre-amis.onrender.com', MAX = 1_400_000;

import './natif.js'; // avant tout : dans l'application Android, il remplace ce que la vue ne sait pas faire
// À l'arrivée : importé en premier par app.js, donc avant que quiconque lise les réglages.
// Seul un lien ouvert depuis l'ancienne adresse est accepté : sinon, on pourrait faire ouvrir à quelqu'un le compte d'un autre.
export let moved = false; // vient d'arriver de l'ancienne adresse avec son compte
const m = /^#t=([^&]+)(?:&(.*))?$/.exec(location.hash);
if (m) {
  try {
    moved = document.referrer.startsWith(OLD + '/');
    if (moved && !localStorage.getItem('venu')) {
      const all = JSON.parse(decodeURIComponent(m[1]));
      for (const [k, v] of Object.entries(all)) if (typeof v === 'string') try { localStorage.setItem(k, v); } catch {}
      localStorage.setItem('venu', '1');
    }
  } catch (e) { console.warn('arrivée', e.message); }
  history.replaceState(null, '', location.pathname + (m[2] ? '#' + m[2] : ''));
}

// Au départ, du plus petit au plus gros : si tout ne tient pas dans un lien, ce sont les vieux trajets qui restent.
export function luggage(hash = location.hash, box = localStorage) {
  const all = {}; let size = 0;
  for (const [k, v] of Object.entries({ ...box }).sort((a, b) => a[1].length - b[1].length)) {
    if (['venu', 'parti', 'serveur', 'copilotevu'].includes(k) || (size += encodeURIComponent(k + v).length + 20) > MAX) continue; all[k] = v;
  }
  return '#t=' + encodeURIComponent(JSON.stringify(all)) + (hash.length > 1 ? '&' + hash.slice(1) : '');
}
let told = false;
export function moving(home, busy) {
  if (told || location.origin !== OLD || !/^https:\/\/[\w.-]+$/.test(home ?? '') || home === OLD || busy) return; told = true;
  if (!localStorage.getItem('compte')) return location.replace(home + '/' + location.hash); // rien à emporter
  const go = document.createElement('a'); go.className = 'main'; go.referrerPolicy = 'origin'; go.href = home;
  go.addEventListener('click', () => { go.href = home + '/' + luggage(); try { localStorage.setItem('parti', '1'); } catch {} });
  const app = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (!app) { go.hidden = true; document.body.append(go); go.click(); return; } // simple onglet : on y va directement
  // Application installée : l'ancienne ne sert plus qu'à passer à la nouvelle.
  const gone = localStorage.getItem('parti'), d = document.createElement('dialog'), h = document.createElement('h2'), p = document.createElement('p');
  d.id = 'moving'; d.addEventListener('cancel', e => e.preventDefault()); d.addEventListener('close', () => d.showModal());
  h.textContent = gone ? 'C’est l’ancienne application' : 'Rallypote change d’application';
  p.textContent = gone ? 'Ouvre la nouvelle, avec le logo R et les étoiles. Quand ton compte y est bien, supprime cette ancienne icône.' : 'Cette ancienne version ne sert plus. Ton profil, tes amis et tes réglages partent avec toi. Un onglet va s’ouvrir : appuie ensuite sur « Installer Rallypote ».';
  go.textContent = gone ? 'Ouvrir la nouvelle' : 'Passer à la nouvelle'; d.append(h, p, go); document.body.append(d); d.showModal();
}
