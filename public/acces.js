// « Sauvegarder mon compte » et « J'ai déjà un compte » : identifiant et mot de passe, facultatifs.
import { S, adopt, call, ensure, loggedOut } from './social.js';
const $ = id => document.getElementById(id), WHY = {
  identifiant: 'Identifiant : 3 à 24 lettres ou chiffres, sans espace.', court: 'Mot de passe : 8 caractères au moins.', facile: 'Trop facile à deviner. Choisis-en un autre.', pris: 'Cet identifiant est déjà pris. Essaie avec un chiffre.',
  refus: 'Identifiant ou mot de passe incorrect.', essais: 'Trop d’essais. Réessaie dans une heure.', slow: 'Trop d’essais. Attends une minute.', accord: 'Il faut d’abord accepter les règles.', efface: 'Touche d’abord « Créer un compte ».', key: 'Ce téléphone n’est plus connecté à ce compte.',
}, FAIL = 'Le service ne répond pas. Réessaie dans un moment.';
const TEXT = {
  sauver: ['Sauvegarder mon compte', 'Pour retrouver tes amis, ton niveau et ton garage sur un autre téléphone.', 'Sauvegarder'],
  entrer: ['Me connecter', 'Le compte sauvegardé remplacera celui de ce téléphone.', 'Me connecter'],
  changer: ['Changer mon mot de passe', 'Tes autres téléphones seront déconnectés.', 'Changer'],
};
let mode = 'sauver', done = null;
const tell = t => { $('accesNote').textContent = t; };
const see = on => { $('accesPass').type = on ? 'text' : 'password'; $('accesSee').textContent = on ? 'Cacher' : 'Voir'; $('accesSee').setAttribute('aria-pressed', on); };
function open(m) {
  mode = m; const [title, why, go] = TEXT[m]; $('accesT').textContent = title; $('accesWhy').textContent = m === 'entrer' && !S.key ? 'Avec l’identifiant et le mot de passe choisis sur ton autre téléphone.' : why; $('accesGo').textContent = go; tell(''); see(false);
  $('accesForm').hidden = false; $('accesDone').hidden = true; $('accesPass').value = ''; $('accesLogin').value = m === 'changer' ? S.login : ''; $('accesLogin').readOnly = m === 'changer';
  $('accesPass').autocomplete = m === 'entrer' ? 'current-password' : 'new-password'; $('accesWarn').hidden = m === 'entrer'; $('accesLost').hidden = m !== 'entrer'; $('acces').showModal();
}
$('accesSee').addEventListener('click', () => see($('accesPass').type === 'password'));
$('accesForm').addEventListener('submit', async e => {
  e.preventDefault(); const b = $('accesGo'), login = $('accesLogin').value.trim(), pass = $('accesPass').value; if (b.disabled) return; if (!login || !pass) return tell('Remplis les deux cases.');
  b.disabled = true; tell('Un instant…');
  try {
    if (mode === 'entrer') { const r = await call('account/entrer', { login, pass }, 'POST', null); adopt(r, r.key); S.login = r.login; paint(); $('acces').close(); return; }
    await ensure(); const r = await call('me/acces', { login, pass }); S.login = r.login; paint(); see(false);
    done = `Rallypote (rallypote.com)\nIdentifiant : ${r.login}\nMot de passe : ${pass}`; $('accesMine').textContent = r.login; $('accesWord').textContent = pass; $('accesForm').hidden = true; $('accesDone').hidden = false; $('accesT').textContent = mode === 'changer' ? 'Mot de passe changé' : 'Compte sauvegardé'; $('accesOk').focus();
  } catch (x) { tell(WHY[x.why] ?? FAIL); } finally { b.disabled = false; }
});
$('accesCopy').addEventListener('click', async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(done); b.textContent = 'Copié'; } catch { b.textContent = 'Copie impossible : note-les'; } setTimeout(() => { b.textContent = 'Copier les deux'; }, 2500); });
$('accesOk').addEventListener('click', () => $('acces').close());
$('acces').addEventListener('close', () => { done = null; $('accesPass').value = ''; $('accesWord').textContent = ''; }); // le mot de passe ne reste nulle part dans la page
$('saveMe').addEventListener('click', () => open('sauver')); $('passMe').addEventListener('click', () => open('changer')); for (const b of ['enterMe', 'enterToo']) $(b).addEventListener('click', () => open('entrer'));
let t; $('leaveMe').addEventListener('click', async e => {
  const b = e.currentTarget, calm = () => { clearTimeout(t); b.classList.remove('sure'); b.textContent = 'Me déconnecter'; };
  if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Tu as noté ton mot de passe ? Appuie encore'; t = setTimeout(calm, 5000); return; }
  calm(); try { await call('me/acces', null, 'DELETE'); loggedOut(); paint(); $('profileNote').textContent = 'C’est fait. Ton compte t’attend.'; } catch (x) { $('profileNote').textContent = WHY[x.why] ?? FAIL; }
});
export function paint() { const on = !!S.key && !!S.login; $('kept').hidden = !on; $('saveMe').hidden = on; $('myLogin').textContent = S.login ?? ''; const none = !$('noAccount').hidden; if (none) $('saveMe').hidden = true; $('enterMe').hidden = on || none; }
