// Page de traitement des signalements. La clé reste dans la mémoire de l'onglet : elle n'est écrite nulle part.
const $ = id => document.getElementById(id), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const WHY = { harcelement: 'Harcèlement ou menaces', insultes: 'Insultes ou haine', danger: 'Conduite ou rendez-vous dangereux', photo: 'Photo ou contenu choquant', identite: 'Se fait passer pour quelqu’un', mineur: 'Un mineur est en danger', autre: 'Autre chose', probleme: 'Un problème', idee: 'Une idée' };
const WHERE = { ia: 'Jarvis (IA)', groupe: 'dans un groupe', messages: 'en messages privés ou depuis le profil', sortie: 'dans une sortie prévue' };
let key = '', pics = new Map(); // repère de la photo -> image gardée avec le signalement
async function load(body) {
  $('state').textContent = 'Chargement…';
  try {
    const r = await fetch('api/moderation', { method: body ? 'POST' : 'GET', cache: 'no-store', headers: { authorization: 'Bearer ' + key }, body: body && JSON.stringify(body) });
    if (!r.ok) throw new Error(r.status === 401 ? 'Clé refusée.' : r.status === 429 ? 'Trop d’essais. Attends un moment.' : 'Le service ne répond pas. Réessaie dans une minute.');
    const go = Number(r.headers.get('x-trafic')); $('traffic').textContent = go ? `Trafic du mois : ${(go / 1e9).toFixed(2).replace('.', ',')} Go envoyés.` : ''; const l = await r.json(); $('door').hidden = true; const n = l.filter(x => !x.done).length; $('state').textContent = !l.length ? 'Aucun signalement.' : n ? `${n} à lire.` : 'Tout est classé.'; pics = new Map(l.filter(x => x.picture).map(x => [x.photo, x.picture])); $('list').replaceChildren(...l.map(card)); if (!body) { count(); $('tell').hidden = false; told(); }
  } catch (e) { $('state').textContent = e.message; }
}
// Totaux par jour, sans personne dedans. S'ils manquent, les signalements restent lisibles.
async function count() {
  try {
    const l = await (await fetch('api/moderation?jours', { cache: 'no-store', headers: { authorization: 'Bearer ' + key } })).json(), n = v => (v ?? 0).toLocaleString('fr-FR'); if (!l.length) return;
    $('dayList').replaceChildren(...l.map(d => { const r = el('tr'), h = el('th', '', new Date(d.day + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })); h.scope = 'row'; r.append(h, ...['pages', 'cartes', 'groupes', 'entrees', 'pic'].map(k => el('td', '', n(d[k])))); return r; })); $('days').hidden = false;
  } catch {}
}
function act(text, what, id, twice) { const b = el('button', twice ? 'danger' : '', text); b.type = 'button'; b.addEventListener('click', () => { if (twice && !b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Appuie encore'; return setTimeout(() => { b.classList.remove('sure'); b.textContent = text; }, 4000); } load({ id, what }); }); return b; }
function card(r) {
  const c = el('section', 'card' + (r.done ? ' done' : '')), when = t => new Date(t).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }), acts = el('div', 'acts');
  c.append(el('h2', '', WHY[r.why] ?? r.why), el('p', '', r.place === 'avis' ? `Avis reçu le ${when(r.at)}.` : `${r.name}, ${WHERE[r.place] ?? r.place}, le ${when(r.at)}.`), el('p', 'soft', r.place === 'avis' ? 'Sans prénom ni position.' : `${r.now == null ? 'Compte inconnu ou supprimé.' : r.now !== r.name ? `S’appelle maintenant ${r.now}.` : ''} ${r.n > 1 ? `${r.n} signalements en tout contre cette personne.` : ''} ${r.by ? `Plaignant ${r.by}.` : 'Plaignant sans compte.'}`.trim()));
  if (r.photo) { const i = el('img', 'face'); i.src = r.photo.startsWith('data:') ? r.photo : pics.has(r.photo) && !r.done ? 'data:image/jpeg;base64,' + pics.get(r.photo) : 'api/photo/' + r.photo; i.alt = 'Photo au moment du signalement'; i.addEventListener('error', () => i.replaceWith(el('p', 'soft', r.done ? 'Rouvre le signalement pour revoir la photo.' : 'La photo a été changée ou retirée depuis.'))); c.append(i); }
  if (r.text) c.append(el('p', '', r.place === 'avis' ? r.text : `Explication : ${r.text}`));
  for (const p of r.proof) { const q = el('blockquote', p.this ? 'this' : '', p.text); q.append(el('br'), el('small', 'soft', (r.place === 'sortie' ? 'prévu le ' : '') + when(p.at) + (p.this ? ', message signalé' : ''))); c.append(q); }
  if (!r.proof.length) c.append(el('p', 'soft', 'Aucun message écrit joint.'));
  if (r.done) acts.append(act('Rouvrir', 'open', r.id)); else { acts.append(act('Classer', 'done', r.id)); if (r.now != null) acts.append(act(r.place === 'sortie' ? 'Retirer prénom, photo et sortie' : 'Retirer prénom et photo', 'clean', r.id, true), act('Supprimer le compte', 'erase', r.id, true)); }
  c.append(acts); return c;
}
// Messages à tout le monde : publier, retirer.
async function told(body) {
  try {
    const r = body ? await fetch('api/moderation', { method: 'POST', headers: { authorization: 'Bearer ' + key }, body: JSON.stringify(body) }) : await fetch('api/nouvelles', { cache: 'no-store' }); if (!r.ok) throw r.status;
    $('told').replaceChildren(...(await r.json()).map(m => { const q = el('blockquote', '', m.text), b = el('button', '', 'Retirer'); b.type = 'button'; b.addEventListener('click', () => { if (b.classList.contains('sure')) return told({ what: 'untell', id: m.id }); b.classList.add('sure'); b.textContent = 'Appuie encore'; setTimeout(() => { b.classList.remove('sure'); b.textContent = 'Retirer'; }, 4000); }); q.append(el('br'), el('small', 'soft', new Date(m.at).toLocaleDateString('fr-FR', { dateStyle: 'medium' })), el('br'), b); return q; }));
    if (body?.what === 'tell') { $('tellText').value = ''; $('tellNote').textContent = 'Publié.'; } else if (body) $('tellNote').textContent = 'Retiré.';
  } catch { $('tellNote').textContent = 'Rien n’a changé. Réessaie.'; }
}
$('tell').addEventListener('submit', e => { e.preventDefault(); const t = $('tellText').value.trim(); t.length < 3 ? $('tellNote').textContent = 'Écris quelques mots.' : told({ what: 'tell', text: t }); });
$('door').addEventListener('submit', e => { e.preventDefault(); key = $('key').value.trim(); $('key').value = ''; if (key) load(); });
