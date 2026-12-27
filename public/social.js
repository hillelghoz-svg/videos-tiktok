// Compte, amis, messages et classement. Sans serveur (démo), tout est simulé sur le téléphone.
import { fond } from './natif.js';
import { face, drawn, FACES } from './faces.js';
import { km, level } from './logic.js';
import { consent } from './accord.js';
import { qr } from './qr.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (kids, act, cls) => { const b = el('button', cls); b.type = 'button'; b.append(...[kids].flat()); b.addEventListener('click', act); return b; };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const keep = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };
export const avatar = (p, cls = 'dot') => { const d = el('span', cls); d.append(face(p)); if (p.tint) d.style.setProperty('--c', p.tint); return d; };
export const FAIL = { accord: 'Accepte d’abord les règles pour continuer.', efface: 'Tu n’as plus de compte. Tu peux en créer un dans ton profil.', off: 'Les comptes sont indisponibles pour le moment. Réessaie dans une minute.', slow: 'Trop d’essais. Attends une minute.', error: 'Ça n’a pas marché. Vérifie ta connexion.' };

function demoApi() {
  const talk = { LEADEMO: [{ id: '1', mine: false, text: 'On se retrouve où samedi ?', at: Date.now() - 6e5 }] }; let fresh = 1; const last = k => { const n = talk[k]?.at(-1); return n ? { last: n.at, said: n.text, mine: n.mine } : {}; };
  const next = new Date(); next.setDate(next.getDate() + ((7 - next.getDay()) % 7 || 7)); next.setHours(10, 0, 0, 0);
  const trips = [{ id: 'demo-corniche-1', title: 'Balade sur la corniche', at: +next, place: 'Port de Nice', text: 'On prend le café avant de partir.', host: 'Léa', skin: 6, n: 3, me: 'yes', people: [{ name: 'Léa', skin: 6, answer: 'yes' }, { name: 'Max', skin: 5, answer: 'yes' }, { name: 'Inès', skin: 9, answer: 'yes' }, { name: 'Sam', skin: 7, answer: 'maybe' }] }];
  const people = [['Sofiane', 3, 1840e3], ['Maëlle', 4, 1212e3], ['Léa', 6, 986e3], ['Karim', 2, 754e3], ['Max', 5, 611e3], ['Inès', 9, 402e3], ['Tom', 11, 95e3]];
  return async (path, body) => {
    const [p, q] = path.split('?'), code = new URLSearchParams(q).get('with') ?? body?.with ?? body?.code;
    if (p === 'ranking') { const top = [...people.map(([name, skin, metres]) => ({ name, skin, metres })), { name: S.me.name || 'Toi', skin: S.me.skin, metres: 126e3, me: true }].sort((a, b) => b.metres - a.metres); return { total: top.length, rank: top.findIndex(r => r.me) + 1, metres: 126e3, top }; }
    if (p === 'friends') return body ? { why: 'code', ok: true } : [{ code: 'LEADEMO', name: 'Léa', skin: 6, state: 'ok', fresh, metres: 986e3, ...last('LEADEMO') }, { code: 'MAXDEMO', name: 'Max', skin: 5, state: 'ok', fresh: 0, metres: 611e3, ...last('MAXDEMO') }];
    if (p === 'talk') { const l = talk[code] ??= []; if (body) { const n = { id: Math.random() + '', mine: true, text: body.text, at: Date.now() }; l.push(n); setTimeout(() => l.push({ id: Math.random() + '', mine: false, text: 'Reçu ! (réponse simulée)', at: Date.now() }), 2500); return n; } if (code === 'LEADEMO') fresh = 0; return l.filter(n => n.at > +(new URLSearchParams(q).get('after') ?? 0)); }
    if (p === 'outings' || p === 'outing') {
      if (body?.what === 'plan') { const o = { id: 'demo' + Math.random(), own: true, me: 'yes', n: 1, host: 'Toi', people: [{ name: S.me.name || 'Toi', skin: S.me.skin, answer: 'yes' }], ...body, ...(body.slots && { slots: body.slots.map(at => ({ at, n: 1, mine: true })) }) }, old = trips.find(x => x.id === body.id); if (old) { delete old.slots; return Object.assign(old, body); } trips.unshift(o); return o; }
      const o = trips.find(x => x.id === (body?.id ?? new URLSearchParams(q).get('id'))); if (body?.what === 'come') { o.me = body.slots ? 'maybe' : body.answer; for (const s of (body.slots && o.slots) || []) { const y = body.slots.includes(s.at); s.n += y - !!s.mine; s.mine = y; } } if (body?.what === 'go') { const p = o.people?.find(p => p.name === (S.me.name || 'Toi')); if (p) p.go = body.go; } if (body?.what === 'cancel') o.cancelled = true;
      return o ?? trips;
    }
    if (p === 'me') return { me: { code: 'DEMO', shown: true }, fresh: { notes: fresh, asks: 0 } };
    return {};
  };
}
// me : ce que le téléphone sait de moi, même sans réseau.
export const S = { me: { name: '', skin: 0, picture: null, ...read('profil', {}) }, key: read('compte', null), account: null, login: null, fresh: { notes: 0, asks: 0 }, friends: [], group: [], groupFresh: 0, garage: null };
if (!FACES[S.me.skin]) S.me.skin = 0;
if (!read('profil', null)) { const free = FACES.map((_, i) => i).filter(i => ![5, 6, 7, 9].includes(i)); S.me.skin = free[Math.floor(Math.random() * free.length)]; } // pas le visage d'un ami de la démo
let api = null, hooks = {}, simulated = false;
export const myFace = () => ({ skin: S.me.skin, local: S.me.picture, photo: S.account?.photo });

export async function call(path, body, method = body ? 'POST' : 'GET', key = S.key) {
  const r = await fetch('api/' + path, { method, cache: 'no-store', headers: key ? { authorization: 'Bearer ' + key } : {}, body: body && JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (r.ok) return j;
  throw Object.assign(new Error(j.why ?? 'error'), { status: r.status, why: j.why ?? 'error' });
}
// Crée le compte au premier besoin. Mais un compte supprimé, d'ici ou d'ailleurs, ne renaît jamais tout seul : il faut « Créer un compte ».
let making = null;
export function ensure() {
  if (simulated) return Promise.resolve();
  return making ??= (async () => {
    if (S.key && S.account) return;
    if (S.key) { try { const r = await call('me'); S.account = r.me; S.login = r.login ?? null; S.fresh = r.fresh; pocket(r.garage); badge(); return; } catch (e) { if (e.status !== 401) throw e; keep('ancien', S.key); keep('efface', 1); keep('compte', null); S.key = S.login = null; S.friends = []; pocket({ virees: 0, vues: {} }); S.fresh = { notes: 0, asks: 0 }; badge(); paintProfile(); } }
    if (read('efface')) throw Object.assign(new Error('efface'), { why: 'efface' });
    if (!await consent()) throw Object.assign(new Error('accord'), { why: 'accord' }); // pas de compte, donc rien d'écrit aux autres, sans accord
    const r = await call('account', { name: S.me.name, skin: S.me.skin });
    S.key = r.key; S.account = r.me; S.login = null; keep('compte', S.key); pocket({ virees: 0, vues: {} }); left.clear(); keep('attente', null);
    if (S.me.picture) owe('picture'); if (S.me.shown === false) owe('shown'); if (left.size) flush();
  })().finally(() => { making = null; });
}
// `open` : lecture permise sans compte, on n'en crée pas un pour si peu.
export const ask = async (path, body, method, open) => { if (simulated) return api(path, body); if (!open || S.key) await ensure(); try { return await call(path, body, method); } catch (e) { if (e.status !== 401) throw e; S.account = null; await ensure(); return call(path, body, method); } };
let pushing = Promise.resolve();
const left = new Set(read('attente', []));
const owe = (...k) => { for (const x of k) left.add(x); keep('attente', [...left]); };
function flush() {
  pushing = pushing.then(async () => {
    await ensure(); if (!left.size) return;
    const sent = [...left], was = { ...S.me }, has = k => left.has(k);
    try { S.account = (await call('me', { ...(has('name') && { name: was.name }), ...(has('shown') && { shown: was.shown !== false }), ...((has('skin') || has('picture')) && (was.picture ? { picture: was.picture } : { skin: was.skin })) })).me; } catch (e) { if (e.status !== 400) throw e; }
    for (const k of sent) if (S.me[k] === was[k]) left.delete(k); keep('attente', left.size ? [...left] : null);
    paintProfile(); hooks.synced?.();
  }).catch(e => note('profileNote', FAIL[e.why] ?? (e.status ? FAIL.error : 'Gardé sur ton téléphone. Ce sera envoyé au retour du réseau.')));
}
function push(change) { // modifications du profil : gardées ici d'abord, puis envoyées si le compte existe
  Object.assign(S.me, change); const { name, skin, picture, shown } = S.me; keep('profil', { name, skin, picture, shown }); hooks.changed?.(); paintProfile();
  if (simulated || !S.key) return;
  owe(...Object.keys(change)); flush();
}
export function rename(name) { if (name && name !== S.me.name) push({ name }); }
const note = (id, t) => { $(id).textContent = t ?? ''; };
const when = t => new Date(t).toLocaleString('fr-FR', { ...(Date.now() - t > 72e6 && { day: 'numeric', month: 'short' }), hour: '2-digit', minute: '2-digit' });
const open = id => { if (!$(id).open) $(id).showModal(); };

function badge() {
  const n = S.fresh.notes + S.fresh.asks + (S.fresh.trips ?? 0);
  for (const b of document.querySelectorAll('.badge')) { const v = b.dataset.of === 'group' ? S.groupFresh : n; b.hidden = !v; b.textContent = v > 9 ? '9+' : v; b.setAttribute('aria-label', `${v} non lu${v > 1 ? 's' : ''}`); }
}

/* Profil */
let shownFace = null;
export function openProfile() { drawSkins(); paintProfile(); note('profileNote'); open('profile'); if (!simulated) ensure().then(paintProfile).catch(e => { if (e.why !== 'efface') note('profileNote', FAIL[e.why] ?? FAIL.error); }); }
function paintProfile() {
  $('myface').replaceChildren(avatar(myFace(), 'big')); const look = `${S.me.skin}${S.me.picture ?? S.account?.photo ?? ''}`, photo = !!(S.me.picture || S.account?.photo);
  const lv = level(simulated ? 126e3 : S.account?.metres ?? 0); $('levelName').textContent = `Niveau ${lv.n} · ${lv.title}`; $('levelBar').value = lv.part; $('levelLeft').textContent = lv.left ? `Encore ${km(lv.left)} pour le niveau ${lv.n + 1}` : 'Dernier niveau atteint';
  const n = simulated ? 0 : S.account?.rides ?? 0; $('rides').hidden = !n; $('rides').textContent = n > 1 ? `${n} virées ensemble` : 'Une virée ensemble';
  for (const e of document.querySelectorAll('.my-level')) e.textContent = `Niveau ${lv.n} · ${lv.title}`;
  // On ne redessine que si l'avatar change : refaire le bouton pendant un appui ferait perdre cet appui.
  if (look !== shownFace) { shownFace = look; for (const b of document.querySelectorAll('.me-face')) b.replaceChildren(avatar(myFace())); }
  for (const b of $('skins').children) b.setAttribute('aria-pressed', !photo && +b.value === S.me.skin);
  $('photoOff').hidden = !photo;
  $('mycode').textContent = simulated ? 'DÉMO' : S.account?.code ?? '…';
  const on = S.me.shown !== false; $('shown').setAttribute('aria-checked', on); $('shown').textContent = on ? 'Oui' : 'Non';
  $('account').hidden = simulated; const none = !simulated && !S.key && !!read('efface');
  $('noAccount').hidden = !none; for (const i of ['codeRow', 'shownRow', 'copyKey', 'dataBox']) $(i).hidden = none; hooks.acces?.();
}
// Réduit la photo sur le téléphone : carré de 160 points. Le lieu et la date contenus dans l'original disparaissent.
async function shrink(file) {
  const url = URL.createObjectURL(file), i = new Image();
  try { await new Promise((ok, no) => { i.onload = ok; i.onerror = no; i.src = url; }); } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  const n = Math.min(i.naturalWidth, i.naturalHeight), c = document.createElement('canvas'); c.width = c.height = 160;
  const x = c.getContext('2d'); x.fillStyle = '#262033'; x.fillRect(0, 0, 160, 160); x.imageSmoothingQuality = 'high';
  x.drawImage(i, (i.naturalWidth - n) / 2, (i.naturalHeight - n) / 2, n, n, 0, 0, 160, 160);
  return c.toDataURL('image/jpeg', .82);
}

/* Classement */
let all = false;
// Entre amis : les kilomètres sont déjà dans la liste d'amis.
function among(r) { const l = [...S.friends.filter(f => f.state === 'ok' && f.metres != null), ...(S.me.shown === false ? [] : [{ name: S.me.name || 'Toi', skin: S.me.skin, metres: r.metres >= 10_000 ? Math.floor(r.metres / 1000) * 1000 : r.metres, me: true }])].sort((a, b) => b.metres - a.metres); return { top: l, total: l.length, rank: l.findIndex(p => p.me) + 1 || null }; }
export async function openRanking(wide) {
  if (typeof wide === 'boolean') all = wide; open('ranking'); $('rows').replaceChildren(); note('rankNote', 'Chargement…');
  try {
    const [r] = await Promise.all([ask('ranking'), all ? 0 : loadFriends()]);
    for (const b of $('scope').children) b.setAttribute('aria-pressed', (b.value === 'tous') === all);
    if (!all) Object.assign(r, among(r));
    $('myrank').replaceChildren(el('b', '', r.rank ? `${r.rank}${r.rank === 1 ? 'er' : 'e'}` : '–'), el('span', '', r.rank ? `sur ${r.total}, avec ${km(r.metres)}` : S.me.shown === false ? 'Tu as choisi de ne pas apparaître.' : `${km(r.metres)} parcourus. Le classement commence à 1 km.`));
    $('rows').replaceChildren(...r.top.map((p, i) => { const li = el('li', p.me ? 'me' : ''); li.append(el('b', 'rank', i + 1), avatar({ ...p, ...(p.me && myFace()) }), el('span', '', p.name), el('b', '', km(p.metres))); const bar = r.top[0].metres ? Math.round(100 * p.metres / r.top[0].metres) : 0; li.style.setProperty('--p', bar + '%'); return li; }));
    if (!all && r.top.length < 2) $('rows').append(el('li', 'none', 'Ajoute des amis pour vous comparer.'));
    note('rankNote', (simulated ? 'Démo : classement inventé. ' : '') + 'Kilomètres comptés pendant les trajets avec l’application. Seuls le prénom, le personnage et les kilomètres sont visibles, jamais ta photo ni tes trajets.');
  } catch (e) { note('rankNote', FAIL[e.why] ?? FAIL.error); }
}

/* Amis */
export async function loadFriends() { S.friends = await ask('friends'); return S.friends; }
export async function openFriends(add) { $('friends').classList.toggle('add', add === true); $('ft').textContent = add === true ? 'Ajouter un ami' : 'Mes amis'; open('friends'); note('friendNote'); await paintFriends(); }
async function paintFriends() {
  try {
    await loadFriends(); $('friendCode').textContent = simulated ? 'DÉMO' : S.account?.code ?? '';
    const order = f => (f.state === 'asked' ? 0 : f.fresh ? 1 : f.state === 'ok' ? 2 : 3);
    $('friendList').replaceChildren(...[...S.friends].sort((a, b) => order(a) - order(b) || (b.last ?? 0) - (a.last ?? 0)).map(f => {
      const li = el('li'), t = el('span', '', f.name), say = f.state === 'asked' ? 'veut être ton ami' : f.state === 'sent' ? 'demande envoyée' : f.metres != null ? `Niveau ${level(f.metres).n} · ${km(f.metres)}` : 'ami';
      t.append(el('small', '', say));
      if (f.state === 'asked') li.append(avatar(f), t, button('Accepter', () => answer(f, 'yes'), 'yes'), button('Refuser', () => answer(f, 'no')));
      else if (f.state === 'sent') li.append(avatar(f), t, button('Annuler', () => answer(f, 'no')));
      else { const b = button([avatar(f), t], () => openChat(f), 'who'); if (f.fresh) b.append(el('i', 'count', f.fresh)); li.append(b); }
      return li;
    }));
    if (!S.friends.length) $('friendList').append(el('li', 'none', 'Aucun ami pour l’instant. Donne ton code à un ami, ou écris le sien.'));
    refresh();
  } catch (e) { note('friendNote', FAIL[e.why] ?? FAIL.error); }
}
async function answer(f, what) { try { await ask('friends', { code: f.code, what }); } catch (e) { note('friendNote', FAIL[e.why] ?? FAIL.error); note('hubNote', FAIL[e.why] ?? FAIL.error); } if ($('friends').open) paintFriends(); else refresh(); hub(true); }
const ASKED = { sent: 'Demande envoyée. Vous pourrez vous écrire dès qu’elle est acceptée.', ok: 'Vous êtes amis !', code: 'Aucun compte avec ce code. Vérifie les sept caractères.', self: 'C’est ton propre code.', blocked: 'Tu as bloqué cette personne. Débloque-la d’abord dans Menu, Respect et vie privée.', full: 'Ta liste d’amis est pleine.' };
// Lien d'ami reçu : le code est déjà écrit, il reste à toucher « Ajouter ».
export async function invitePal(code) { await openFriends(true); $('theirCode').value = code; note('friendNote', 'Touche « Ajouter » pour envoyer ta demande d’ami.'); }
const palLink = async () => { if (!simulated) await ensure(); return new URL('.', location.href).href + '#a=' + (S.account?.code ?? ''); };
$('palShare').addEventListener('click', async e => {
  if (simulated) return note('friendNote', 'Dans la démo, il n’y a pas de lien d’ami.'); const b = e.currentTarget;
  try { const url = await palLink(), text = 'Ajoute-moi comme ami sur Rallypote, le GPS pour rouler à plusieurs.'; if (navigator.share) return void await navigator.share({ title: 'Deviens mon ami', text, url }).catch(() => {}); copy(b, `${text}\n${url}`); } catch (x) { note('friendNote', FAIL[x.why] ?? FAIL.error); }
});
$('palShow').addEventListener('click', async e => {
  const b = e.currentTarget, on = $('palQr').hidden; if (simulated) return note('friendNote', 'Dans la démo, il n’y a pas de lien d’ami.');
  try { if (on) $('palQr').innerHTML = await qr(await palLink(), 'QR code pour m’ajouter en ami'); } catch (x) { return note('friendNote', FAIL[x.why] ?? FAIL.error); }
  $('palQr').hidden = !on; b.setAttribute('aria-expanded', on); b.textContent = on ? 'Cacher mon QR code' : 'Montrer mon QR code'; if (on) $('palQr').scrollIntoView({ block: 'nearest' });
});
export async function addFriend(code) { try { const r = await ask('friends', { code }); await loadFriends().catch(() => {}); return simulated ? 'Dans la démo, on ne peut pas ajouter d’amis.' : ASKED[r.why] ?? FAIL.error; } catch (e) { return FAIL[e.why] ?? FAIL.error; } }

/* Onglet Amis : le podium, puis une ligne par personne. Ce qui attend une réponse passe devant, puis les plus récents. */
let wide = null, stood = '', invites = [], turnHub = 0; // wide : null tant que la personne n'a pas choisi
const shownHub = () => !$('p-amis').hidden && !$('drive').hidden;
const ago = t => { const d = new Date(t), n = new Date(), day = Math.round((new Date(n).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5); return !day ? d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : day === 1 ? 'hier' : day < 7 ? d.toLocaleDateString('fr-FR', { weekday: 'long' }) : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }); };
export function invited(l, see) { invites = l.map(o => ({ o, see })); if (shownHub()) paintTalks(); }
export async function hub(again) {
  if (!shownHub()) return; const mine = ++turnHub; if (!again) stood = '';
  if (!simulated && !S.key) { paintSteps(null); paintTalks(); return; } // regarder l'onglet ne crée pas de compte
  if (S.friends.length) paintTalks();
  const [r] = await Promise.all([ask('ranking').catch(() => null), loadFriends().then(() => note('hubNote'), e => note('hubNote', FAIL[e.why] ?? FAIL.error))]);
  if (mine !== turnHub || !shownHub()) return; if (r) paintSteps(r); paintTalks();
}
let rankings = null;
function paintSteps(r) {
  rankings = r; const near = r ? among(r) : { top: [], total: 0, rank: null }, far = wide ?? near.top.length < 2, v = far && r ? r : near;
  for (const b of $('hubScope').children) b.setAttribute('aria-pressed', (b.value === 'tous') === far);
  const me = v.rank, look = JSON.stringify([far, v.top.slice(0, 3).map(p => [p.name, p.skin, p.metres, p.photo]), S.me.skin, S.account?.photo]);
  const line = $('hubMine'); line.replaceChildren(el('span', '', !r ? 'Roule avec tes amis pour entrer au classement.' : me ? `Tu es ${me}${me === 1 ? 'er' : 'e'} sur ${v.total}, avec ${km(r.metres)}` : S.me.shown === false ? 'Tu as choisi de ne pas apparaître.' : `${km(r.metres)} parcourus. Le classement commence à 1 km.`), el('b', '', 'Tout voir'));
  if (look === stood) return; stood = look; // l'animation ne rejoue pas à chaque relecture
  const box = $('hubSteps');
  box.replaceChildren(...[1, 0, 2].map(i => {
    const p = v.top[i], d = el('div', `step s${i + 1}${p ? '' : ' empty'}${p?.me ? ' me' : ''}`), top = el('span', 'on'), n = el('small', '', p ? km(p.metres) : '');
    top.append(p ? avatar({ ...p, ...(p.me && myFace()) }) : el('span', 'dot', '?'));
    if (!i && p) { const c = el('span', 'crown'); c.innerHTML = '<svg viewBox="0 0 48 34" aria-hidden="true"><path d="M5 30 2 8l12 9L24 2l10 15 12-9-3 22z" fill="#ffc94d" stroke="#fff3c4" stroke-width="2.5" stroke-linejoin="round"/><path d="M6 30h36" stroke="#d98a1c" stroke-width="4" stroke-linecap="round"/></svg>'; top.append(c, ...[0, 1, 2, 3, 4, 5].map(k => { const s = el('i', 'spark'); s.style.setProperty('--k', k); return s; })); }
    d.append(top, el('b', '', p ? (p.me ? 'Toi' : p.name) : 'Libre'), n, el('i', 'block', i + 1)); if (p) count(n, p.metres, i); return d;
  }));
}
// Les kilomètres montent jusqu'à leur valeur pendant que les marches se lèvent.
function count(e, to, i) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; const from = performance.now() + 150 * (2 - i), ms = 900; e.setAttribute('aria-label', km(to));
  const go = t => { const x = Math.min(1, Math.max(0, (t - from) / ms)); e.textContent = km(to * (1 - (1 - x) ** 3)); if (x < 1 && e.isConnected) requestAnimationFrame(go); else e.textContent = km(to); }; requestAnimationFrame(go);
}
function paintTalks() {
  const row = (face, name, say, t, act, n) => { const li = el('li', n ? 'new' : ''), w = el('span', 'say3', ''), b = button([face, w], act, 'who'); w.append(el('b', '', name), el('small', '', say)); const e = el('span', 'end'); if (t) e.append(el('time', '', ago(t))); if (n) { const c = el('i', 'count', n > 9 ? '9+' : n); c.setAttribute('aria-label', `${n} non lu${n > 1 ? 's' : ''}`); e.append(c); } b.append(e); li.append(b); return li; };
  const asks = S.friends.filter(f => f.state === 'asked').sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).map(f => {
    const li = el('li', 'ask new'), w = el('span', 'say3', ''); w.append(el('b', '', f.name), el('small', '', 'veut être ton ami')); const e = el('span', 'end'); if (f.at) e.append(el('time', '', ago(f.at)));
    const two = el('div', 'two'); two.append(button('Accepter', () => answer(f, 'yes'), 'yes'), button('Refuser', () => answer(f, 'no'))); li.append(avatar(f), w, e, two); return li;
  });
  const calls = invites.map(({ o, see }) => { const li = row(avatar({ name: o.host, skin: o.skin ?? 0 }), o.title, o.me === 'ask' ? 'La sortie a changé : tu viens toujours ?' : `${o.host} t’invite à une sortie`, 0, () => see(o.id)); li.classList.add('new', 'call'); return li; });
  const talks = S.friends.filter(f => f.state === 'ok').sort((a, b) => (b.last ?? 0) - (a.last ?? 0) || a.name.localeCompare(b.name)).map(f => row(avatar(f), f.name, f.said ? (f.mine ? 'Toi : ' : '') + f.said : 'Écris-lui le premier message', f.last, () => openChat(f), f.fresh));
  const sent = S.friends.filter(f => f.state === 'sent').map(f => { const li = el('li', 'sent'), w = el('span', 'say3', ''); w.append(el('b', '', f.name), el('small', '', 'Demande envoyée')); li.append(avatar(f), w, button('Annuler', () => answer(f, 'no'))); return li; });
  const l = [...asks, ...calls, ...talks, ...sent]; if (!asks.length && !talks.length && !sent.length) l.push(el('li', 'none', 'Ajoute un ami : vos messages s’afficheront ici.'));
  $('hubList').classList.toggle('still', !!$('hubList').firstChild); $('hubList').replaceChildren(...l); // l'entrée ne s'anime qu'une fois
}

/* Discussion : un ami, ou tout le groupe (qui n'est pas gardé après le trajet) */
let chat = null, poll; const drafts = new Map();
const LINES = 'Effacé à la fin du trajet.';
let calmDown;
const disarm = () => { clearTimeout(calmDown); $('unfriend').classList.remove('sure'); $('unfriend').textContent = 'Retirer de mes amis'; };
export function openChat(f) {
  // Ce qui était commencé reste à la bonne personne, le temps que l'application est ouverte.
  const box = $('text'); if (chat) drafts.set(chat.code ?? 'groupe', box.value);
  disarm(); box.value = drafts.get(f?.code ?? 'groupe') ?? '';
  chat = f ? { code: f.code, last: 0, ids: new Set() } : { group: true };
  $('chatTitle').textContent = f ? f.name : 'Le groupe'; $('chatFace').replaceChildren(...(f ? [avatar(f)] : [])); $('unfriend').hidden = !f || simulated; hooks.chat?.(f);
  $('older').hidden = true; $('lines').replaceChildren(); note('chatNote', f ? '' : (S.group.length ? '' : 'Personne n’a encore écrit. ') + LINES);
  open('chatbox'); clearTimeout(poll);
  if (f) load(); else { S.group.forEach(line); S.groupFresh = 0; badge(); }
}
function line(n, old) {
  const li = el('li', n.mine ? 'mine' : ''); if (chat.group && !n.mine) li.append(el('b', '', n.name)); li.append(el('p', '', n.text), el('time', '', when(n.at)));
  if (chat.group && !n.mine && !simulated && hooks.flag) { const b = button('Signaler', () => hooks.flag({ id: n.by, line: n.id, name: n.name, text: n.text }), 'flag'); b.setAttribute('aria-label', `Signaler ce message de ${n.name}`); li.append(b); } li.dataset.by = n.by ?? '';
  const box = $('lines'), low = box.scrollHeight - box.scrollTop - box.clientHeight < 120; li.dataset.at = n.at; box.insertBefore(li, [...box.children].find(x => +x.dataset.at > n.at) ?? null); if (!old && (low || n.mine)) box.scrollTop = box.scrollHeight;
}
async function load() {
  const c = chat, first = !c.last;
  try {
    const l = await ask(`talk?with=${encodeURIComponent(c.code)}${c.last ? '&after=' + (c.last - 1) : ''}`);
    if (c !== chat) return;
    for (const n of l) { c.last = Math.max(c.last, n.at); if (c.ids.has(n.id)) continue; c.ids.add(n.id); line(n); }
    if (!first) {} else if (l.length > 99) $('older').hidden = false;
    if (!c.ids.size) note('chatNote', 'Écris le premier message.'); else note('chatNote', '');
  } catch (e) { if (c !== chat) return; note('chatNote', e.why === 'friend' ? 'Vous n’êtes plus amis.' : FAIL[e.why] ?? FAIL.error); if (e.why === 'friend') return; }
  if (c === chat && $('chatbox').open) poll = setTimeout(load, (document.hidden || fond) ? 20_000 : 4000);
}
// Remonter dans la discussion : cent messages de plus, sans faire bouger ceux qu'on lit.
$('older').addEventListener('click', async e => {
  const c = chat, b = e.currentTarget, box = $('lines'), top = +box.firstElementChild?.dataset.at; if (!c?.code || !top || b.disabled) return; b.disabled = true;
  try { const l = await ask(`talk?with=${encodeURIComponent(c.code)}&before=${top + 1}`); if (c !== chat) return; const from = box.scrollHeight - box.scrollTop; for (const n of l) if (!c.ids.has(n.id)) { c.ids.add(n.id); line(n, true); } box.scrollTop = box.scrollHeight - from; b.hidden = l.length < 100; } catch (x) { if (c === chat) note('chatNote', FAIL[x.why] ?? FAIL.error); } finally { b.disabled = false; }
});
export function groupLine(m, mine) { const n = { ...m, mine }; S.group = [...S.group.slice(-49), n]; const seen = $('chatbox').open && chat?.group; if (seen) { line(n); note('chatNote', LINES); } else if (!mine) { S.groupFresh++; badge(); } return seen; }
export function groupReset(list = [], me) { const had = new Set(S.group.map(n => n.id)), fresh = list.filter(n => !had.has(n.id)); S.group = list.map(n => ({ ...n, mine: n.by === me })); if (!list.length) { unsure.clear(); drafts.delete('groupe'); } for (const n of fresh) if (n.by === me) for (const [k, t] of unsure) if (t === n.text) sentToGroup(k); if (!list.length) S.groupFresh = 0; if ($('chatbox').open && chat?.group) { if (list.length) { fresh.forEach(n => line({ ...n, mine: n.by === me })); note('chatNote', LINES); } else $('chatbox').close(); } else S.groupFresh += list.length ? fresh.filter(n => n.by !== me).length : 0; badge(); }

// Un message du groupe n'est parti que si le serveur l'a dit. Sinon le texte revient dans le champ ; renvoyé tel quel, il garde son numéro et n'arrive pas deux fois.
const unsure = new Map(); // numéro -> texte
function toGroup(t) {
  const n = [...unsure].find(([, x]) => x === t)?.[0] ?? crypto.randomUUID().slice(0, 18); unsure.set(n, t); note('chatNote');
  if (hooks.group(t, n, a => { if (a && !a.no) return sentToGroup(n); if (unsure.has(n)) giveBack(t, a ? 'Pas parti : douze messages par minute au plus.' : 'Pas confirmé. Appuie encore sur Envoyer.'); })) return;
  unsure.delete(n); giveBack(t, 'Pas de réseau, rien n’est parti.');
}
function giveBack(t, why) {
  const box = $('text'); if (!chat?.group) { if (!drafts.get('groupe')) drafts.set('groupe', t); return void hooks.unsent?.(); }
  if (!box.value.trim() || box.value.trim() === t) { box.value = t; note('chatNote', why); } else note('chatNote', `${why.split(/[.:]/)[0].trim()} : « ${t.length > 60 ? t.slice(0, 60) + '…' : t} »`); // elle écrit déjà autre chose
}
function sentToGroup(n) { const t = unsure.get(n); if (t == null) return; unsure.delete(n); if (drafts.get('groupe') === t) drafts.delete('groupe'); if (chat?.group && $('text').value.trim() === t) { $('text').value = ''; note('chatNote'); } }
export function groupForget(ids) { S.group = S.group.filter(n => !ids.has(n.by)); if (chat?.group) for (const li of [...$('lines').children]) if (ids.has(li.dataset.by)) li.remove(); }
// Le garage de ce compte. Sans réponse du serveur, on garde ce qu'on savait.
export async function saveCar(car) { if (simulated || !S.key) return; await ensure(); S.account = (await call('me', { car })).me; }
function pocket(g) { if (!g) return; S.garage = g; if (!simulated) hooks.garage?.(); }
export async function refresh() {
  if (!simulated && !S.key) return;
  const k = S.key;
  try { const r = await ask('me'); if (S.key !== k) return; if (!simulated) { S.account = r.me; S.login = r.login ?? null; } pocket(simulated ? { virees: 2, vues: {} } : r.garage); const was = [S.fresh.trips, S.fresh.off].join(), talk = [S.fresh.notes, S.fresh.asks, S.fresh.pals].join(); S.fresh = r.fresh; if ([S.fresh.notes, S.fresh.asks, S.fresh.pals].join() !== talk) hub(true); badge(); paintProfile(); if (left.size) flush(); if ([S.fresh.trips, S.fresh.off].join() !== was) hooks.trips?.(); } catch {}
}
// Compte supprimé depuis la page web, dans un autre onglet : sans ça, celui-ci en recréerait un tout de suite.
addEventListener('storage', e => { if (e.key === 'compte' && read('compte', null) !== S.key) { S.key = read('compte', null); S.account = S.login = null; left.clear(); if (!S.key) pocket({ virees: 0, vues: {} }); S.friends = []; S.fresh = { notes: 0, asks: 0 }; badge(); paintProfile(); hooks.changed?.(); refresh(); } });
export function start(h, isDemo) {
  hooks = h; S.simulated = simulated = isDemo; if (simulated) api = demoApi();
  paintProfile(); refresh(); setInterval(() => { if (!(document.hidden || fond)) refresh(); }, 25_000);
}

/* Boutons */
for (const b of $('scope').children) b.addEventListener('click', () => { all = b.value === 'tous'; openRanking(); });
// Les seize personnages pèsent 255 Ko : dessinés à la première ouverture du profil.
const drawSkins = () => $('skins').firstChild || $('skins').append(...FACES.map((label, i) => { const b = button(drawn(i), () => push({ skin: i, picture: null })); b.value = i; b.setAttribute('aria-label', label); return b; }));
$('photo').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', async () => { const f = $('file').files[0]; $('file').value = ''; if (!f) return; try { push({ picture: await shrink(f) }); note('profileNote', ''); } catch { note('profileNote', 'Cette image ne s’ouvre pas. Essaie une autre photo.'); } });
$('photoOff').addEventListener('click', () => push({ picture: null }));
$('shown').addEventListener('click', () => push({ shown: S.me.shown === false }));
const copy = async (b, t) => { if (!t) return; const was = b.dataset.was ??= b.textContent; clearTimeout(copied.get(b)); try { await navigator.clipboard.writeText(t); b.textContent = 'Copié'; } catch { b.textContent = t; } copied.set(b, setTimeout(() => { b.textContent = was; }, 2500)); }, copied = new Map();
$('copyCode').addEventListener('click', e => copy(e.currentTarget, S.account?.code ?? '')); $('copyCode2').addEventListener('click', e => copy(e.currentTarget, S.account?.code ?? ''));
$('copyKey').addEventListener('click', e => S.key && copy(e.currentTarget, S.key));
// Un autre compte prend la place de celui du téléphone : avec sa clé, ou avec son mot de passe.
export function adopt(r, k) { if (S.key && S.key !== k) keep('ancien', S.key); S.key = k; S.login = r.login ?? null; S.friends = []; left.clear(); keep('attente', null); keep('compte', k); keep('efface', null); S.account = r.me; Object.assign(S.me, { name: r.me.name, skin: r.me.skin, shown: r.me.shown, picture: null }); keep('profil', S.me); $('name').value = r.me.name; hooks.changed?.(); paintProfile(); note('profileNote', `Te revoilà, ${r.me.name} !`); refresh(); }
export function loggedOut() { S.key = S.account = S.login = null; keep('efface', 1); keep('compte', null); keep('ancien', null); keep('attente', null); left.clear(); pocket({ virees: 0, vues: {} }); S.me.picture = null; keep('profil', { name: S.me.name, skin: S.me.skin, shown: S.me.shown }); S.fresh = { notes: 0, asks: 0 }; S.friends = []; badge(); paintProfile(); hooks.changed?.(); }
$('restore').addEventListener('submit', async e => {
  e.preventDefault(); const k = $('oldKey').value.trim(), b = e.currentTarget.querySelector('button'); if (!k || b.disabled) return;
  b.disabled = true;
  try { const r = await call('me', null, 'GET', k); adopt(r, k); $('oldKey').value = ''; } catch (x) { note('profileNote', x.status === 401 ? 'Clé inconnue. Vérifie que tu l’as copiée en entier.' : FAIL[x.why] ?? FAIL.error); } finally { b.disabled = false; }
});
$('remake').addEventListener('click', async e => {
  const b = e.currentTarget; if (b.disabled) return; b.disabled = true; note('profileNote'); keep('efface', null);
  try { await ensure(); hooks.changed?.(); } catch (x) { if (!S.key) keep('efface', 1); note('profileNote', FAIL[x.why] ?? FAIL.error); } finally { b.disabled = false; paintProfile(); }
});
// Copie de ce que le serveur garde sur moi.
$('myData').addEventListener('click', async e => {
  const b = e.currentTarget; if (b.disabled || !S.key) return; b.disabled = true; note('profileNote');
  try { const r = await call('me/copie'); hooks.save?.('rallypote-mes-donnees.json', new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' }), b, 'Télécharger mes données'); } catch (x) { note('profileNote', FAIL[x.why] ?? FAIL.error); } finally { b.disabled = false; }
});
let sure;
$('eraseMe').addEventListener('click', async e => {
  const b = e.currentTarget;
  if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Appuie encore : tout sera effacé'; clearTimeout(sure); sure = setTimeout(() => { b.classList.remove('sure'); b.textContent = 'Supprimer mon compte'; }, 4000); return; }
  clearTimeout(sure); b.classList.remove('sure'); b.textContent = 'Supprimer mon compte';
  try { if (S.key) await call('me', null, 'DELETE'); S.key = S.account = S.login = null; keep('efface', 1); pocket({ virees: 0, vues: {} }); keep('compte', null); keep('ancien', null); S.me.picture = null; keep('profil', { name: S.me.name, skin: S.me.skin, shown: S.me.shown }); S.fresh = { notes: 0, asks: 0 }; S.friends = []; badge(); hooks.changed?.(); $('profile').close(); } catch { note('profileNote', FAIL.error); }
});
$('addFriend').addEventListener('submit', async e => { e.preventDefault(); const c = $('theirCode').value.trim(); if (!c) return; note('friendNote', 'Envoi…'); const t = await addFriend(c); $('theirCode').value = ''; await paintFriends(); note('friendNote', t); });
$('unfriend').addEventListener('click', async e => {
  const b = e.currentTarget; if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Sûr ?'; calmDown = setTimeout(disarm, 4000); return; }
  disarm();
  const code = chat?.code; $('chatbox').close(); await answer({ code }, 'no');
});
$('write').addEventListener('submit', async e => {
  e.preventDefault(); const t = $('text').value.trim(), c = chat; if (!t) return;
  $('text').value = ''; drafts.delete(c.code ?? 'groupe');
  if (c.group) return toGroup(t);
  try { const n = await ask('talk', { with: c.code, text: t }); if (c === chat && !c.ids.has(n.id)) { c.ids.add(n.id); line(n); note('chatNote', ''); } } catch (x) { if (c === chat) { $('text').value = t; note('chatNote', x.why === 'friend' ? 'Vous n’êtes plus amis.' : FAIL[x.why] ?? 'Pas parti. Vérifie ta connexion.'); } }
});
$('chatbox').addEventListener('close', () => { chat = null; clearTimeout(poll); if ($('friends').open) paintFriends(); else refresh(); hub(true); });
$('friends').addEventListener('close', () => hub(true));
$('hubAdd').addEventListener('click', () => openFriends(true)); $('hubMine').addEventListener('click', () => openRanking($('hubScope').lastElementChild.getAttribute('aria-pressed') === 'true'));
for (const b of $('hubScope').children) b.addEventListener('click', () => { wide = b.value === 'tous'; paintSteps(rankings); });
for (const b of document.querySelectorAll('[data-open]')) b.addEventListener('click', () => ({ profile: openProfile, ranking: () => openRanking(), friends: () => openFriends(), group: () => openChat(null) })[b.dataset.open]());
