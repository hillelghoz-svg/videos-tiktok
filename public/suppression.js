// Supprimer son compte sans ouvrir l'application : avec la clé gardée sur ce téléphone, sinon en la collant, ou avec l'identifiant et le mot de passe.
const $ = id => document.getElementById(id), say = t => { $('state').textContent = t; };
const read = () => { try { return JSON.parse(localStorage.getItem('compte')); } catch { return null; } };
let key = null, sure;
const call = async method => { const r = await fetch('api/me', { method, cache: 'no-store', headers: { authorization: 'Bearer ' + key } }); if (!r.ok) throw Object.assign(new Error(), { status: r.status }); return r.json(); };
const FAIL = e => (e.status === 401 ? 'Clé inconnue. Vérifie que tu l’as copiée en entier.' : e.status === 429 ? 'Trop d’essais. Attends une minute.' : 'Le service ne répond pas. Réessaie dans une minute.');
const label = () => { clearTimeout(sure); $('go').classList.remove('sure'); $('go').textContent = 'Supprimer ce compte'; };
const ask = on => { $('keyForm').hidden = $('passForm').hidden = !on; };
async function find(k, mine) {
  key = k; $('go').hidden = true;
  try { const { me } = await call('GET'); say(`Compte trouvé : ${me.name}, code ami ${me.code}.`); label(); $('go').hidden = false; ask(false); }
  catch (e) { say(mine && e.status === 401 ? 'Le compte de ce téléphone est déjà supprimé.' : FAIL(e)); ask(true); }
}
$('keyForm').addEventListener('submit', e => { e.preventDefault(); const k = $('key').value.trim(); /^[\w-]{22,64}$/.test(k) ? find(k) : say('Clé inconnue. Vérifie que tu l’as copiée en entier.'); });
$('passForm').addEventListener('submit', async e => {
  e.preventDefault(); const login = $('login').value.trim(), pass = $('pass').value; if (!login || !pass) return say('Remplis les deux cases.'); say('Recherche…');
  try { const r = await fetch('api/account/entrer', { method: 'POST', cache: 'no-store', body: JSON.stringify({ login, pass }) }), j = await r.json(); if (!r.ok) return say(r.status === 401 ? 'Identifiant ou mot de passe incorrect.' : r.status === 429 ? 'Trop d’essais. Réessaie dans une heure.' : FAIL({})); $('pass').value = ''; find(j.key); } catch { say(FAIL({})); }
});
$('go').addEventListener('click', async () => {
  if (!$('go').classList.contains('sure')) { $('go').classList.add('sure'); $('go').textContent = 'Appuie encore : c’est définitif'; sure = setTimeout(label, 5000); return; }
  label(); $('go').disabled = true;
  try {
    // La clé quitte d'abord ce téléphone : sinon l'application, ouverte à côté, recréerait un compte aussitôt.
    const own = read() === key; if (own) try { localStorage.setItem('efface', '1'); localStorage.removeItem('compte'); } catch {}
    try { await call('DELETE'); } catch (e) { if (own) try { localStorage.setItem('compte', JSON.stringify(key)); localStorage.removeItem('efface'); } catch {} throw e; }
    if (own) try { localStorage.removeItem('ancien'); const p = JSON.parse(localStorage.getItem('profil')); if (p) { delete p.picture; localStorage.setItem('profil', JSON.stringify(p)); } } catch {}
    $('go').hidden = true; key = null; say('Ton compte est supprimé.');
  } catch (e) { say(FAIL(e)); } finally { $('go').disabled = false; }
});
const k = read(); if (typeof k === 'string') find(k, true); else { say('Pas de compte sur ce téléphone. Colle ta clé secrète, ou connecte-toi.'); ask(true); }
