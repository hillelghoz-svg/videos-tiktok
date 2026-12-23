// Changement d'adresse : le compte et les réglages sont gardés par le téléphone, un par adresse.
// L'ancienne adresse les confie à la nouvelle dans la partie du lien après « # », qui n'est jamais envoyée au serveur.
const OLD = 'https://gps-entre-amis.onrender.com', MAX = 1_400_000;

// À l'arrivée : importé en premier par app.js, donc avant que quiconque lise les réglages.
// Seul un lien ouvert depuis l'ancienne adresse est accepté : sinon, on pourrait faire ouvrir à quelqu'un le compte d'un autre.
const m = /^#t=([^&]+)(?:&(.*))?$/.exec(location.hash);
if (m) {
  try {
    if (document.referrer.startsWith(OLD + '/') && !localStorage.getItem('venu')) {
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
    if (['venu', 'serveur', 'copilotevu'].includes(k) || (size += encodeURIComponent(k + v).length + 20) > MAX) continue; all[k] = v;
  }
  return '#t=' + encodeURIComponent(JSON.stringify(all)) + (hash.length > 1 ? '&' + hash.slice(1) : '');
}
let told = false;
export function moving(home, busy) {
  if (told || location.origin !== OLD || !/^https:\/\/[\w.-]+$/.test(home ?? '') || home === OLD || busy) return; told = true;
  if (!localStorage.getItem('compte')) return location.replace(home + '/' + location.hash); // rien à emporter
  const d = document.createElement('dialog'), h = document.createElement('h2'), p = document.createElement('p'), go = document.createElement('a'), no = document.createElement('button');
  d.id = 'moving'; h.textContent = 'Rallypote a sa propre adresse'; p.textContent = `Continue sur ${home.slice(8)} : ton profil, tes amis et tes réglages te suivent. Installe ensuite l’application depuis la nouvelle adresse.`;
  go.className = 'main'; go.textContent = 'Y aller avec mon compte'; go.referrerPolicy = 'origin'; go.href = home; go.addEventListener('click', () => { go.href = home + '/' + luggage(); });
  no.type = 'button'; no.textContent = 'Plus tard'; no.addEventListener('click', () => d.close());
  d.append(h, p, go, no); document.body.append(d); d.showModal();
}
