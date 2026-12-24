// Bloquer, signaler, fermer le groupe, couper un micro : tout ce qui protège les gens entre eux.
import { S, ask, avatar, FAIL } from './social.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (text, act, cls) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', act); return b; };
const REASONS = { harcelement: 'Harcèlement ou menaces', insultes: 'Insultes ou haine', danger: 'Conduite ou rendez-vous dangereux', photo: 'Photo ou contenu choquant', identite: 'Se fait passer pour quelqu’un', mineur: 'Un mineur est en danger', autre: 'Autre chose' };
const IA = { danger: 'Conseil dangereux', insultes: 'Insultes ou haine', photo: 'Contenu choquant', autre: 'Fausse ou autre problème' };
const WHY = { ...FAIL, slow: 'Trop de demandes. Réessaie plus tard.', code: 'Cette personne ou cette sortie n’existe plus.' };
let hooks = null, ids = new Set(), greet = new Set(), quiet = false, target = null, why = '', waiting;

/* Fiches, créées ici pour ne pas alourdir la page */
function sheet(id, title) {
  const d = el('dialog'), top = el('div', 'top'), h = el('h2', '', title), x = button('', () => {}, 'x'), box = el('div', 'respect-box'); h.id = id + 'T'; d.id = id; d.setAttribute('aria-labelledby', h.id); x.setAttribute('aria-label', 'Fermer');
  top.append(h, x); d.append(top, box); document.body.append(d); return box;
}
const flagBox = sheet('flag', 'Signaler'), blocksBox = sheet('blocks', 'Personnes bloquées');
const personRow = el('div', 'duo-row respect-row'), muteBtn = button('', () => { const p = them(); if (p) hooks.send({ t: 'mute', id: p.id, on: !p.muted }); });
const personFlag = button('Signaler', () => { const p = them(); $('person').close(); openFlag({ id: p?.id, name: p?.name }); }), personBlock = sure('Bloquer', () => { const p = them(); if (p) toggleBlock(p.id, !ids.has(p.id)); });
personRow.append(personFlag, personBlock); muteBtn.id = 'personMute'; personFlag.id = 'personFlag'; personBlock.id = 'personBlock'; $('personOut').before(muteBtn, personRow);
const chatRow = el('div', 'duo-row respect-row'); let friend = null; chatRow.id = 'chatRespect';
chatRow.append(button('Signaler', () => friend && openFlag({ code: friend.code, name: friend.name })), sure('Bloquer', () => friend && blockCode(friend.code, true), () => hint('Un message à signaler ? Fais-le d’abord : une fois la personne bloquée, tu ne verras plus votre discussion.'))); $('chatbox').querySelector('.top').after(chatRow);
const lock = el('div', 'goal'), lockText = el('span'), lockBtn = button('', () => hooks.send({ t: 'close', on: !hooks.state()?.closed })); lock.id = 'lock'; lock.hidden = true;
lockText.append(el('b', '', 'Fermer l’entrée du groupe'), el('span')); lockBtn.setAttribute('role', 'switch'); lockBtn.setAttribute('aria-label', 'Fermer l’entrée du groupe'); lock.append(lockText, lockBtn); $('meetSet').closest('.goal').after(lock);

// Un second appui confirme.
const hint = t => { const n = $('chatNote'); n.textContent = t; setTimeout(() => { if (n.textContent === t) n.textContent = ''; }, 6000); };
function sure(text, act, first) { let t; const b = button(text, () => { if (b.dataset.free || b.classList.contains('sure')) { b.reset(); act(); } else { first?.(); b.classList.add('sure'); b.textContent = 'Appuie encore'; t = setTimeout(b.reset, 4000); } }); b.label = text; b.reset = () => { clearTimeout(t); b.classList.remove('sure'); b.textContent = b.label; }; return b; }
const them = () => hooks?.person();
const write = (e, t) => { if (e.textContent !== t) e.textContent = t; };

export function respect(h) { hooks = h; $('blocksOpen').addEventListener('click', openBlocks); }
export const isBlocked = id => ids.has(id);
// À chaque nouvel état du groupe.
export function respectState(s, me) {
  departed(s); const lead = s.lead === s.me;
  lock.hidden = hooks.alone() || (!lead && !s.closed); lockBtn.hidden = !lead; lockBtn.setAttribute('aria-checked', !!s.closed); write(lockBtn, s.closed ? 'Oui' : 'Non');
  write(lockText.firstChild, lead ? 'Fermer l’entrée du groupe' : 'Entrée fermée'); write(lockText.lastChild, s.closed ? 'Plus personne n’entre avec le code. Ceux qui sont là peuvent revenir.' : 'Plus personne ne pourra entrer avec le code.');
  if (!!me?.muted !== quiet) { quiet = !!me?.muted; if (quiet) hooks.hush(); hooks.say(quiet ? 'Le chef de file a coupé ton micro' : 'Tu peux de nouveau parler', 'info', quiet ? 'tu entends toujours, et l’appel à l’aide marche' : ''); }
  for (const id of greet) { const p = s.members.find(p => p.id === id); if (p) { greet.delete(id); hooks.say(`${p.name} est dans ce groupe`, 'info', 'tu bloques cette personne : ni voix ni messages entre vous', ''); } }
}
// Ceux qui viennent de partir ou d'être exclus : encore possibles à signaler ou à bloquer. Lus dans les états déjà reçus, jamais demandés au serveur.
const left = new Map(); let last = [];
const gone = el('details', 'fold'), goneList = el('ul', 'gone'), goneTitle = el('summary', '', 'Partis'); gone.id = 'gone'; gone.hidden = true; gone.append(goneTitle, goneList); $('leaveGroup').before(gone);
function departed(s) {
  if (hooks.alone() || S.simulated) return void (gone.hidden = true);
  let turn = false; for (const p of last) if (p.id !== s.me && !s.members.some(x => x.id === p.id)) { left.set(p.id, p); turn = true; }
  for (const p of s.members) turn = left.delete(p.id) || turn; last = s.members; while (left.size > 30) left.delete(left.keys().next().value);
  if (turn) paintGone();
}
function paintGone() {
  gone.hidden = !left.size; goneTitle.textContent = `Partis (${left.size})`;
  goneList.replaceChildren(...[...left.values()].map(p => { const li = el('li'), on = ids.has(p.id); li.append(avatar(p), el('b', '', p.name), button('Signaler', () => openFlag({ id: p.id, name: p.name, left: true })), on ? button('Débloquer', () => toggleBlock(p.id, false)) : sure('Bloquer', () => toggleBlock(p.id, true))); return li; }));
}
export function respectReset() { left.clear(); last = []; gone.hidden = true; ids = new Set(); greet = new Set(); quiet = false; }
export function paintRespect(p) {
  const off = hooks.alone() || !p; personRow.hidden = off; muteBtn.hidden = off || hooks.state()?.lead !== hooks.state()?.me; if (off) return;
  const t = ids.has(p.id) ? 'Débloquer' : 'Bloquer'; if (personBlock.label !== t) { personBlock.label = t; personBlock.reset(); } t === 'Débloquer' ? personBlock.dataset.free = '1' : delete personBlock.dataset.free;
  if (ids.has(p.id)) $('personAdd').hidden = $('personWrite').hidden = true;
  write(muteBtn, p.muted ? 'Rendre son micro' : 'Couper son micro pour tous');
}
export const personNote = p => (ids.has(p?.id) ? 'Personne bloquée : ni voix ni messages entre vous. Sa position et un appel à l’aide restent visibles.' : p?.muted ? 'Micro coupé par le chef de file.' : '');
export function paintChat(f) { friend = f && !S.simulated && f.code ? f : null; chatRow.hidden = !friend; chatRow.lastChild.reset(); }

const slow = f => { clearTimeout(waiting); waiting = setTimeout(f, 6000); };
function toggleBlock(id, on) { if (on) quietly.add(id); if (hooks.send({ t: 'block', id, on })) slow(() => hooks.say('Pas de réponse', 'info', 'réessaie dans un moment', '')); }
// Messages du serveur qui ne regardent que cette page. Vrai si le message est pour elle.
export function heed(m) {
  if (m.t === 'muted') { hooks.hush(); hooks.say('Le chef de file a coupé ton micro', 'info', '', ''); return true; }
  if (m.t === 'reported') { clearTimeout(waiting); m.ok ? thanks() : note(m.slow ? WHY.slow : target?.left ? 'Cette personne a supprimé son compte.' : 'Le signalement n’est pas parti. Réessaie dans une minute.'); return true; }
  if (m.t !== 'blocked') return false;
  clearTimeout(waiting); if (m.slow) { hooks.say('Trop de demandes', 'info', 'attends une minute', ''); return true; }
  const now = new Set(m.ids); for (const id of now) if (!ids.has(id) && !quietly.has(id)) greet.add(id); ids = now; quietly = new Set();
  hooks.forgetLines(ids); if (m.id && m.on !== false) hooks.say('Personne bloquée', 'info', m.kept ? 'vous ne pouvez plus vous parler ni vous écrire' : 'dans ce groupe seulement', ''); else if (m.id) hooks.say('Personne débloquée', 'info', '', '');
  if (m.id) greet.delete(m.id); if (left.size) paintGone(); hooks.paint(); return true;
}
let quietly = new Set(); // ceux que je viens de bloquer moi-même : pas besoin de me dire qu'ils sont là

/* Signaler */
const note = t => { const n = $('flagNote'); if (n) n.textContent = t ?? ''; const b = $('flagGo'); if (b) b.disabled = false; };
export function openFlag(t) {
  if (!t || S.simulated) return; target = t; why = '';
  const reasons = el('div', 'reasons'), text = el('textarea'), label = el('label', '', 'Explique en quelques mots (facultatif)'), n = el('p', 'note'), go = button('Envoyer le signalement', sendFlag, 'main');
  reasons.setAttribute('role', 'radiogroup'); reasons.setAttribute('aria-label', 'Motif');
  reasons.append(...Object.entries(t.ia ? IA : REASONS).map(([k, l]) => { const b = button(l, () => { why = k; for (const x of reasons.children) x.setAttribute('aria-checked', x === b); note(); }); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', false); return b; }));
  text.id = 'flagText'; text.maxLength = 300; text.rows = 3; label.htmlFor = 'flagText'; n.id = 'flagNote'; n.setAttribute('role', 'status'); go.id = 'flagGo';
  $('flagT').textContent = t.ia ? 'Signaler cette réponse' : t.outing ? 'Signaler cette sortie' : `Signaler ${t.name ?? 'cette personne'}`;
  flagBox.replaceChildren(el('p', 'note', t.ia ? 'Ta question et la réponse du copilote seront jointes.' : t.outing ? 'Le nom, le lieu et le mot de la sortie seront joints.' : `Ses derniers messages écrits, ${t.code ? 'trente' : 'dix'} au plus, seront joints. La voix n’est jamais enregistrée.`), ...(t.text ? [el('blockquote', '', t.text)] : []), reasons, label, text, n, go, el('p', 'note', 'Danger immédiat ? Appelle le 112.' + (t.ia ? '' : ' La personne ne saura pas que tu l’as signalée.')));
  $('flag').showModal();
}
async function sendFlag() {
  if (!why) return note('Choisis d’abord un motif.'); const t = target, text = $('flagText').value; $('flagGo').disabled = true;
  if (t.id || t.line) { if (hooks.send({ t: 'report', id: t.id, line: t.line, why, text })) slow(() => note('Pas de réponse. Réessaie dans un moment.')); else note('Pas de réseau, rien n’est parti.'); return; }
  try { await ask('report', { code: t.code, outing: t.outing, ia: t.ia, why, text }); if (t === target) thanks(); } catch (e) { note(WHY[e.why] ?? FAIL.error); }
}
function thanks() {
  const t = target; if (!t || !$('flag').open) return;
  const l = [el('p', '', 'Signalement enregistré. Il est gardé 90 jours.')];
  if ((t.id && !ids.has(t.id)) || (t.code && !t.blocked)) l.push(el('p', 'note', 'Tu peux aussi bloquer cette personne : ni voix, ni messages, ni invitations entre vous.'), button('Bloquer aussi', () => { $('flag').close(); t.code ? blockCode(t.code, true) : toggleBlock(t.id, true); }));
  l.push(button('Terminé', () => $('flag').close(), 'main')); flagBox.replaceChildren(...l);
}

/* Liste des personnes bloquées */
async function blockCode(code, on) {
  try { const r = await ask('blocks', { code, on }); if (!r.ok) throw new Error(); if (on) { if ($('chatbox').open) $('chatbox').close(); hooks.say('Personne bloquée', 'info', 'retrouve-la dans Menu, Respect et vie privée', ''); } } catch (e) { hooks.say(WHY[e.why] ?? FAIL.error, 'info', '', ''); }
  if ($('blocks').open) paintBlocks();
}
async function openBlocks() { $('blocks').showModal(); blocksBox.replaceChildren(el('p', 'note', 'Chargement…')); paintBlocks(); }
async function paintBlocks() {
  let l; try { l = S.simulated || !S.key ? [] : await ask('blocks'); } catch (e) { return blocksBox.replaceChildren(el('p', 'note', WHY[e.why] ?? FAIL.error)); }
  const ul = el('ul'); ul.id = 'blockList';
  ul.append(...l.map(p => { const li = el('li'); li.append(avatar(p), el('span', '', p.name), button('Débloquer', async e => { e.currentTarget.disabled = true; await blockCode(p.code, false); }), button('Signaler', () => { $('blocks').close(); openFlag({ code: p.code, name: p.name, blocked: true }); })); return li; }));
  blocksBox.replaceChildren(...(l.length ? [ul] : [el('p', '', 'Tu n’as bloqué personne.')]), el('p', 'note', 'Pour bloquer quelqu’un, ouvre sa fiche dans le groupe, ou votre discussion. Un appel à l’aide reste toujours visible dans un groupe.'));
}
