// Script classique, avant tout le reste. Il parle quand l'application ne peut pas : navigateur trop ancien, ou fichier perdu en route.
(() => {
  const err = document.getElementById('err');
  if (!([].at && Object.hasOwn && window.AbortSignal && AbortSignal.timeout && CSS.supports('color', 'color-mix(in srgb,red,blue)') && CSS.supports('selector(:has(a))'))) {
    err.textContent = window.RallypoteNatif ? 'Il manque une mise à jour : dans le Play Store, cherche « Android System WebView », mets-le à jour, puis rouvre Rallypote.' : 'Ton navigateur est trop ancien pour Rallypote. Mets-le à jour, puis rouvre la page.'; return;
  }
  // `copie` demande au service worker la version gardée sur le téléphone, complète (sw.js). L'adresse redevient propre tout de suite ; le code d'une invitation reste.
  const u = new URL(location.href), KEY = 'secours'; if (u.searchParams.has('copie')) { u.searchParams.delete('copie'); history.replaceState(null, '', u); }
  const again = () => { u.searchParams.set('copie', '1'); u.hash = location.hash; location.replace(u); };
  let gone = false, told = false;
  const tell = text => { if (window.parti || gone) return; told = true; const b = document.createElement('button'); b.type = 'button'; b.className = 'main'; b.textContent = 'Réessayer'; b.addEventListener('click', again); err.replaceChildren(text, b); };
  const lost = () => { // un seul nouvel essai tout seul, jamais de boucle ; sans mémoire ou sans réseau, on laisse le bouton
    if (window.parti || gone) return; let was = Date.now(); try { was = +sessionStorage.getItem(KEY) || 0; sessionStorage.setItem(KEY, Date.now()); } catch {}
    if (Date.now() - was > 60_000 && (navigator.onLine || navigator.serviceWorker?.controller)) { gone = true; return again(); }
    tell('Rallypote ne s’est pas chargé en entier. Vérifie ta connexion.');
  };
  // Fichier introuvable : l'erreur est sur la balise. Autre erreur avant le départ : on laisse quatre secondes, elle vient peut-être du navigateur.
  addEventListener('error', e => { if (e.target?.id === 'app') lost(); else if (e.target === window) setTimeout(lost, 4000); }, true);
  const slow = setTimeout(tell, 25_000, 'C’est long : ton réseau est peut-être faible.');
  addEventListener('parti', () => { window.parti = true; clearTimeout(slow); if (told) err.textContent = ''; try { sessionStorage.removeItem(KEY); } catch {} });
})();
