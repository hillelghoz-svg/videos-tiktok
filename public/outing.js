// Sorties prévues : on propose un jour et un lieu, les amis répondent, et le jour venu le convoi s'ouvre en un appui.
import { ask, avatar, S, FAIL, loadFriends, refresh, invited } from './social.js';
import { openFlag } from './respect.js';
import { invitation, openSouvenir } from './souvenirs.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (text, act, cls) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', act); return b; };
const day = t => new Date(t).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }), hour = t => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const WHY = { ...FAIL, sortie: 'Cette sortie n’existe plus.', retire: 'L’organisateur t’a retiré de cette sortie.', plein: 'Cette sortie est complète.', trop: 'Tu as déjà dix sorties prévues.', jour: 'Trop de sorties créées aujourd’hui. Réessaie demain.', incomplet: 'Il manque le nom, le lieu ou une date à venir.', groupe: 'Le groupe n’a pas pu être relié à la sortie.' };
const note = (id, t) => { $(id).textContent = t ?? ''; };
const SAID = { yes: 'vient', maybe: 'peut-être', ask: 'à reconfirmer', no: 'ne vient pas', invited: 'pas encore répondu' }, WAY = { go: 'en route', late: '10 min de retard', here: 'sur place' }, HOUR = 3600_000;
const sure = (text, act, cls, again = 'Sûr ?') => { const b = button(text, () => { if (b.classList.contains('sure')) return act(); b.classList.add('sure'); b.textContent = again; setTimeout(() => { b.classList.remove('sure'); b.textContent = text; }, 5000); }, cls); return b; };
// Le prénom déjà connu, ou celui écrit dans ce champ. Sans prénom, rien n'est envoyé : les autres liraient « Anonyme ».
function named(id, where) {
  const n = $('name').value.trim() || S.me.name || $(id)?.value.trim(); if (n) { hooks.name(n); return true; }
  note(where, 'Écris d’abord ton prénom.'); $(id)?.focus(); return false;
}
let picked = new Set(), hooks = {}, now = null, spot = null, editing = null, typing, turn = 0, picking = 0, original = 0;

export async function paintOutings() {
  let l; try { l = S.key || S.simulated ? await ask('outings') : []; } catch { return; }
  for (const box of document.querySelectorAll('.outings')) box.replaceChildren(...l.map(o => {
    const b = button('', () => openOuting(o.id), 'outing'), d = el('span', 'date'), t = el('span', 'what'), at = new Date(o.at);
    d.append(el('b', '', at.getDate()), el('small', '', at.toLocaleDateString('fr-FR', { month: 'short' })));
    t.append(el('b', '', o.title), el('small', '', o.cancelled ? 'Annulée' : o.slots ? o.at < Date.now() ? 'Créneaux passés' : 'Quel jour te va ?' : o.me === 'ask' ? 'A changé : tu viens toujours ?' : o.me === 'invited' ? `${o.host} t’invite, ${hour(o.at)}` : `${hour(o.at)}, ${o.place}`));
    const who = el('span', 'who3'); who.append(...(o.people ?? []).slice(0, 3).map(p => avatar(p))); b.append(d, t, who); return b;
  }));
  invited(l.filter(o => !o.cancelled && !o.own && ['invited', 'ask'].includes(o.me)), openOuting); tell(l);
}
// Une sortie annulée se dit une fois à ceux qui devaient venir. Tant que la carte n'est pas là, on attend.
const TOLD = 'annulees', told = () => { try { return JSON.parse(localStorage.getItem(TOLD)) ?? []; } catch { return []; } };
let telling;
function tell(l) {
  clearTimeout(telling); const seen = told(), o = l.find(o => o.cancelled && !o.own && ['yes', 'maybe', 'ask'].includes(o.me) && o.at > Date.now() && !seen.includes(o.id)); if (!o) return;
  if (!$('drive').hidden && !document.hidden && !document.querySelector('dialog[open]')) { try { localStorage.setItem(TOLD, JSON.stringify([...seen, o.id].slice(-30))); } catch {} hooks.say?.(`Sortie annulée : ${o.title}`, `${day(o.at)} à ${hour(o.at)}`); }
  telling = setTimeout(() => tell(l), 9000);
}
let asked = 0; // numéro de la dernière fiche demandée : une réponse lente ne remplace pas la suivante
export async function openOuting(id) {
  const turn = ++asked;
  note('outNote', 'Chargement…'); $('outBody').replaceChildren(); $('outTitle').textContent = 'Sortie'; if (!$('outing').open) $('outing').showModal();
  try { const o = await see(id); if (turn !== asked) return; note('outNote'); paint(o); } catch (e) { if (turn === asked) note('outNote', WHY[e.why] ?? FAIL.error); }
}
const see = id => ask('outing?id=' + encodeURIComponent(id), undefined, 'GET', true);
// Le jour même, la fiche ouverte se relit chaque minute. Fermée, cachée ou un autre jour : jamais, pour laisser dormir la base.
const near = o => !o.cancelled && !o.slots && !o.code && Date.now() > o.at - 3 * HOUR && Date.now() < o.at + 2 * HOUR;
let shown = false; // la fiche dessinée est-elle celle du jour même ?
async function reread() {
  if (!$('outing').open || document.hidden || S.simulated || !now || !(near(now) || shown) || $('outName') || $('outBody').querySelector('.sure')) return;
  const was = now; try { const o = await see(was.id); if (now === was && $('outing').open && !$('outBody').querySelector('.sure') && (near(o) !== shown || JSON.stringify(o) !== JSON.stringify(was))) paint(o); } catch {}
}
setInterval(reread, 60_000); document.addEventListener('visibilitychange', reread);
// Ouvre le groupe, sauf si quelqu'un vient de le faire : alors on le rejoint.
async function open(o) {
  if (!named('outName', 'outNote')) return; note('outNote', 'Un instant…');
  if (!S.simulated) try { o = await see(o.id); } catch (e) { return note('outNote', WHY[e.why] ?? FAIL.error); }
  note('outNote'); if (o.code) { $('outing').close(); return hooks.join(o.code); }
  if (!o.own && !o.may) return paint(o);
  $('outing').close(); hooks.create(o);
}
function paint(o) {
  now = o; shown = near(o); const past = Date.now() > o.at + 12 * HOUR; $('outTitle').textContent = o.title; const box = $('outBody'), row = (k, v) => { const p = el('p', 'fact'); p.append(el('small', '', k), el('b', '', v)); return p; };
  const act = async (body, after) => { try { const r = await ask('outings', { id: o.id, ...body }); note('outNote'); paint(r); after?.(r); paintOutings(); if (body.what === 'come') refresh(); } catch (e) { note('outNote', WHY[e.why] ?? FAIL.error); } };
  const parts = o.slots ? [] : [row(day(o.at), hour(o.at)), row('Rendez-vous', o.place)], mine = (o.people ?? []).filter(p => p.go);
  if (o.text) parts.push(el('p', 'say', o.text));
  if (o.cancelled) { parts.push(el('p', 'say off', 'Cette sortie est annulée.'), ...(o.me && o.me !== 'no' ? [button('Enlever de ma liste', async () => { try { await ask('outings', { id: o.id, what: 'come', answer: 'no' }); $('outing').close(); paintOutings(); } catch (e) { note('outNote', WHY[e.why] ?? FAIL.error); } })] : [])); if (o.own && (o.people ?? []).length > 1) parts.push(button('Prévenir mes amis', share, 'main')); }
  else if (past) parts.push(el('p', 'say off', 'Cette sortie est passée.'));
  else {
    if (o.me === 'invited') parts.unshift(el('p', 'say', `${o.host} t’invite. Tu viens ?`));
    if (o.me === 'ask') parts.unshift(el('p', 'say warn', 'La sortie a changé. Tu viens toujours ?'));
    if (o.slots) slots(o, parts, act); else if (!o.own) {
      const g = el('div', 'three'); for (const [k, l] of [['yes', 'Je viens'], ['maybe', 'Peut-être'], ['no', 'Non']]) { const b = button(l, () => { if (named('outName', 'outNote')) act({ what: 'come', answer: k }); }); b.setAttribute('aria-pressed', o.me === k); g.append(b); }
      parts.push(...nameBox());
      parts.push(el('p', 'note', `Proposée par ${o.host}. Ta réponse affiche ton prénom et ton personnage aux autres participants.`), g);
    }
    if (near(o) && o.me === 'yes' && !hooks.grouped()) {
      const g = el('div', 'three'), my = o.go; for (const [k, l] of [['go', 'Je pars'], ['late', '10 min de retard'], ['here', 'J’y suis']]) { const b = button(l, () => { if (hooks.rolling()) return note('outNote', 'À faire à l’arrêt.'); act({ what: 'go', go: my === k ? null : k }); }); b.setAttribute('aria-pressed', my === k); g.append(b); }
      const there = mine.filter(p => p.go === 'here').length, late = mine.filter(p => p.go === 'late').map(p => p.name), on = mine.filter(p => p.go === 'go').length;
      const sum = [there && `${there} sur place`, on && `${on} en route`, late.length && `${late.slice(0, 3).join(', ')}${late.length > 3 ? '…' : ''} : 10 min de retard`].filter(Boolean).join(', ');
      parts.push(g); if (sum) parts.push(el('p', 'say', sum)); if (my !== 'here' && my && o.lat != null) parts.push(button('Y aller', () => hooks.go({ name: o.place.split(',')[0].slice(0, 60), lat: o.lat, lon: o.lon })));
    }
    if (o.slots) { if (o.slots.some(s => s.at > Date.now())) parts.push(button(o.own ? 'Envoyer le lien' : 'Partager le lien', share, o.own && !o.slots.some(s => s.n > 1) ? 'main' : '')); }
    else if (o.code) parts.push(button('Rejoindre le groupe', () => { $('outing').close(); hooks.join(o.code); }, 'main'));
    else if (o.may) parts.push(sure('Ouvrir le groupe', () => open(o), 'main', `Appuie encore : ${o.host} n’est pas là`), el('p', 'note', `${o.host} n’a pas encore ouvert le groupe. Tu peux le faire à sa place : tu seras chef de file.`));
    else if (o.closed && !o.own) parts.push(el('p', 'note', `Le groupe n’est pas ouvert en ce moment. Reviens dans un instant, ou demande à ${o.host}.`));
    else if (o.own && Date.now() > o.at - 3 * 3600_000) parts.push(button(o.closed ? 'Relancer le groupe' : 'Lancer le groupe', () => open(o), 'main'));
    else if (o.own) parts.push(el('p', 'note', 'Le bouton pour lancer le groupe apparaît trois heures avant le départ.'));
    if (!o.slots) parts.push(button('Inviter des amis', share, o.own && !o.code && Date.now() < o.at - 3 * HOUR ? 'main' : ''), button('Envoyer une carte d’invitation', card), button('Ajouter à mon agenda', calendar));
  }
  const l = o.people ?? []; if (!o.slots) parts.push(el('h3', '', `${o.n} ${o.n > 1 ? 'viennent' : 'vient'}`)); else if (l.length) parts.push(el('h3', '', 'Réponses'));
  if (l.length) { const ul = el('ul', 'comers'); for (const p of l) { const li = el('li', p.answer), b = el('b', '', p.name); li.append(avatar(p), b, el('small', '', o.slots && p.answer !== 'no' && p.answer !== 'invited' ? 'a répondu' : near(o) && WAY[p.go] || SAID[p.answer])); if (p.ref) { li.append(sure('Retirer', () => act({ what: 'out', ref: p.ref }))); } ul.append(li); } parts.push(ul); }
  if (o.own && !o.cancelled) { const g = el('div', 'duo-row'), x = sure('Annuler la sortie', () => act({ what: 'cancel' })); if (o.slots) g.className = ''; else g.append(button('Modifier', () => { $('outing').close(); openPlan(o); })); g.append(x); parts.push(g); }
  if (!o.own && !S.simulated) parts.push(button('Signaler cette sortie', () => { $('outing').close(); openFlag({ outing: o.id, name: o.host }); }, 'link'));
  box.replaceChildren(...parts);
}
const nameBox = () => { if (S.me.name || $('name').value.trim()) return []; const i = el('input'); i.id = 'outName'; i.maxLength = 16; i.placeholder = 'Ton prénom'; i.setAttribute('aria-label', 'Ton prénom'); return [i]; };
/* « Chaud pour rouler ? » : trois créneaux au plus, on coche, l'organisateur choisit. Le lieu vient après. */
const when = t => new Date(t).toDateString() === new Date().toDateString() ? new Date(t).getHours() < 17 ? 'Aujourd’hui' : 'Ce soir' : day(t).replace(/^./, c => c.toUpperCase());
const chip = (t, on, act, more = '') => { const b = button('', act, 'slot'); b.append(el('b', '', when(t)), el('small', '', [hour(t), more].filter(Boolean).join(', '))); b.setAttribute('aria-pressed', on); return b; };
function slots(o, parts, act) {
  o = { ...o, slots: o.slots.filter(s => s.at > Date.now()) };
  if (!o.slots.length) {
    parts.unshift(el('p', 'say', o.own ? 'Ces créneaux sont passés.' : `Ces créneaux sont passés. ${o.host} peut choisir un autre jour.`));
    if (o.own) parts.push(button('Choisir un autre jour', () => { $('outing').close(); openPlan({ ...o, at: undefined, slots: undefined, title: o.title === HOT ? 'On roule !' : o.title }); }, 'main')); return;
  }
  const best = Math.max(...o.slots.map(s => s.n)), many = n => `${n} ${n > 1 ? 'partants' : 'partant'}`;
  parts.unshift(el('p', 'say', o.own ? 'Tes amis cochent ce qui leur va. Quand c’est clair, choisis le jour.' : `${o.host} propose de rouler. Coche tout ce qui te va.`));
  if (o.own) { let main = false; for (const s of o.slots) { const top = !main && s.n === best && best > 1; main ||= top; parts.push(button(`On fait ${when(s.at).toLowerCase()} (${s.n})`, () => { $('outing').close(); openPlan({ ...o, at: s.at, title: o.title === HOT ? 'On roule !' : o.title }); }, top ? 'main' : '')); } return; }
  const on = new Set(o.slots.filter(s => s.mine).map(s => s.at)), g = el('div', 'slots'), send = l => { if (named('outName', 'outNote')) act({ what: 'come', slots: l }, r => note('outNote', r.me === 'no' ? 'C’est noté.' : 'C’est noté. Reviens ici pour voir le jour choisi.')); };
  for (const s of o.slots) { const b = chip(s.at, on.has(s.at), () => { on.has(s.at) ? on.delete(s.at) : on.add(s.at); b.setAttribute('aria-pressed', on.has(s.at)); }, many(s.n)); g.append(b); }
  const row = el('div', 'duo-row'); row.append(button('Aucun ne me va', () => send([])), button('Envoyer', () => on.size ? send([...on]) : note('outNote', 'Coche au moins un créneau.'), 'main'));
  parts.push(...nameBox(), el('p', 'note', 'Ta réponse affiche ton prénom et ton personnage aux autres participants.'), g, row);
}
const HOT = 'Chaud pour rouler ?';
function openHot() {
  const d = new Date(), at = (n, h) => { const x = new Date(d); x.setDate(d.getDate() + n); x.setHours(h, 0, 0, 0); return x.getTime(); }, next = k => at((k - d.getDay() + 7) % 7 || 7, 10), all = [...(d.getHours() < 19 ? [at(0, 20)] : []), next(6), next(0)].sort((a, b) => a - b), on = new Set(all), g = el('div', 'slots');
  now = null; $('outTitle').textContent = HOT; note('outNote');
  for (const t of all) { const b = chip(t, true, () => { on.has(t) ? on.delete(t) : on.add(t); b.setAttribute('aria-pressed', on.has(t)); }); g.append(b); }
  const go = button('Proposer', async () => {
    if (on.size < 2) return note('outNote', 'Garde au moins deux créneaux.'); if (!named('outName', 'outNote') || go.disabled) return; go.disabled = true;
    const l = [...on].sort((a, b) => a - b);
    try { const o = await ask('outings', { what: 'plan', title: HOT, at: l.at(-1), place: 'À décider ensemble', slots: l }); note('outNote', 'C’est prêt. Envoie le lien à tes amis.'); paint(o); paintOutings(); } catch (e) { note('outNote', WHY[e.why] ?? FAIL.error); } finally { go.disabled = false; }
  }, 'main');
  $('outBody').replaceChildren(el('p', 'say', 'Propose plusieurs créneaux. Chacun coche les siens, tu choisis ensuite.'), ...nameBox(), g, go); if (!$('outing').open) $('outing').showModal();
}
$('hotOpen').addEventListener('click', () => { $('outingsBox').close(); openHot(); });
const link = () => `${location.origin}/#s=${now.id}`;
async function share() {
  const off = now.cancelled, text = off ? `Sortie annulée : ${now.title}\n${day(now.at)} à ${hour(now.at)}` : now.slots ? `${now.title}\nCoche les jours qui te vont :` : `${now.title}\n${day(now.at)} à ${hour(now.at)}\nRendez-vous : ${now.place}\nTu viens ?`;
  try { if (navigator.share) return void await navigator.share({ title: now.title, text, ...(!off && { url: link() }) }); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(off ? text : `${text}\n${link()}`); note('outNote', off ? 'Message copié. Colle-le dans ta discussion.' : 'Invitation copiée. Colle-la dans un message.'); } catch { note('outNote', link()); }
}
// La même invitation en image : sans l'adresse du rendez-vous, car une image finit vite en public. Le lien part dans le texte.
function card() {
  const o = now, host = o.own ? S.me.name || $('name').value.trim() : o.host;
  openSouvenir({ title: 'Carte d’invitation', alt: `Invitation : ${o.title}, ${day(o.at)} à ${hour(o.at)}`, note: 'Le lieu n’est pas sur l’image : tes amis le verront avec le lien.', name: 'invitation.jpg', send: 'Envoyer la carte', link: link(),
    text: `${host ? `${host} t’invite : ` : ''}${o.title}, ${day(o.at)} à ${hour(o.at)}. Tu viens ? ${link()}`, make: () => invitation({ title: o.title, at: o.at, host }) });
}
function calendar() {
  const f = t => new Date(t).toISOString().replace(/[-:]|\.\d+/g, ''), q = s => String(s).replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Rallypote//FR', 'BEGIN:VEVENT', `UID:${now.id}@gps-entre-amis`, `DTSTAMP:${f(Date.now())}`, `DTSTART:${f(now.at)}`, `DTEND:${f(now.at + 4 * 3600_000)}`, `SUMMARY:${q(now.title)}`, `LOCATION:${q(now.place)}`, `DESCRIPTION:${q(link())}`, 'BEGIN:VALARM', 'TRIGGER:-PT2H', 'ACTION:DISPLAY', `DESCRIPTION:${q(now.title)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = el('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'sortie.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
// Amis à inviter dans l'application : dix au plus. Ceux du trajet sont cochés d'avance.
async function paintPick(met = []) {
  picked = new Set(); const box = $('pFriends'), n = ++picking; box.replaceChildren(); $('pInvite').hidden = true;
  if (!(S.key || S.simulated)) return;
  let l; try { l = (await loadFriends()).filter(f => f.state === 'ok'); } catch { return; }
  if (n !== picking || !l.length) return;
  l.sort((a, b) => met.includes(b.code) - met.includes(a.code)); picked = new Set(l.filter(f => met.includes(f.code)).slice(0, 10).map(f => f.code));
  box.replaceChildren(...l.map(f => {
    const b = button('', () => { if (picked.has(f.code)) picked.delete(f.code); else if (picked.size < 10) picked.add(f.code); else return note('planNote', 'Dix amis au plus. Envoie le lien aux autres.'); b.setAttribute('aria-pressed', picked.has(f.code)); });
    b.append(avatar(f), el('span', '', f.name)); b.setAttribute('aria-pressed', picked.has(f.code)); return b;
  })); $('pInvite').hidden = false;
}
// Depuis un trajet terminé : même bande, samedi prochain. Le lieu se décide ensuite, avec « Modifier ».
export function again(t) { openPlan({ title: 'On remet ça !', place: 'À décider ensemble', with: Object.keys(t.ids ?? {}) }); }
function openPlan(o) {
  editing = o?.id ?? null; $('planTitle').textContent = o?.slots ? `On fait ${when(o.at).toLowerCase()}` : o?.id ? 'Modifier la sortie' : o ? 'On remet ça' : 'Prévoir une sortie'; paintPick(o?.with);
  const d = new Date(o?.at ?? (() => { const x = new Date(); x.setDate(x.getDate() + ((6 - x.getDay() + 7) % 7 || 7)); x.setHours(10, 0, 0, 0); return x; })()), local = x => new Date(x - x.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  $('pWhat').value = o?.title ?? ''; $('pWhen').value = local(d); $('pWhen').min = local(new Date(Math.min(Date.now(), d))); $('pMe').hidden = !!(S.me.name || $('name').value.trim()); original = d.getTime(); $('pWhere').value = o?.place ?? ''; $('pText').value = o?.text ?? ''; spot = o?.lat != null ? { name: o.place, lat: o.lat, lon: o.lon } : null;
  $('pFound').replaceChildren(); note('planNote'); $('plan').showModal();
}
for (const b of $('whens').children) b.addEventListener('click', () => {
  const d = new Date(); if (b.value === 'soir') d.setHours(d.getHours() >= 19 ? d.getHours() + 1 : 20, 0, 0, 0); else { d.setDate(d.getDate() + ((b.value - d.getDay() + 7) % 7 || 7)); d.setHours(10, 0, 0, 0); }
  $('pWhen').value = new Date(d - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
});
$('pWhere').addEventListener('input', () => {
  spot = null; clearTimeout(typing); const q = $('pWhere').value.trim(), n = ++turn; if (q.length < 3) return $('pFound').replaceChildren();
  typing = setTimeout(async () => { let l = []; try { l = await hooks.places(q, true); } catch {} if (n !== turn) return; $('pFound').replaceChildren(...l.slice(0, 5).map(a => { const li = el('li'), b = button('', () => { turn++; spot = a; $('pWhere').value = [a.name, a.where].filter(Boolean).join(', ').slice(0, 100); $('pFound').replaceChildren(); }, 'place-go'); b.append(el('b', '', a.name), el('span', '', a.where ?? '')); li.append(b); return li; })); }, 280);
});
$('planForm').addEventListener('submit', async e => {
  e.preventDefault(); const at = new Date($('pWhen').value).getTime(), b = $('planGo'); if (b.disabled) return;
  if (!($('pWhat').value.trim() && $('pWhere').value.trim() && (at > Date.now() - HOUR || (editing && Math.abs(at - original) < 60_000)))) return note('planNote', WHY.incomplet);
  if (!named('pName', 'planNote')) return;
  b.disabled = true;
  try { const o = await ask('outings', { what: 'plan', ...(editing && { id: editing }), title: $('pWhat').value, at, place: $('pWhere').value, text: $('pText').value, ...(picked.size && { invite: [...picked] }), ...(spot && { lat: spot.lat, lon: spot.lon }) }); const fresh = !editing; $('plan').close(); $('outing').showModal(); note('outNote', o.skipped ? `${o.skipped > 1 ? `${o.skipped} amis n’ont pas été invités` : 'Un ami n’a pas été invité'} : dix invitations sans réponse au plus. Envoie-leur le lien.` : fresh ? 'C’est enregistré. Il reste à inviter tes amis.' : ''); paint(o); paintOutings(); } catch (x) { note('planNote', WHY[x.why] ?? FAIL.error); } finally { b.disabled = false; }
});
for (const b of document.querySelectorAll('[data-plan]')) b.addEventListener('click', () => { $('outingsBox').open && $('outingsBox').close(); openPlan(); });
$('outingsOpen').addEventListener('click', () => { paintOutings(); $('outingsBox').showModal(); });
export function outings(h) { hooks = h; paintOutings(); }
export const outingLink = () => /^#s=([\w-]{10,40})$/.exec(location.hash)?.[1] ?? null;
export const toMeet = o => (o.lat != null ? { t: 'dest', lat: o.lat, lon: o.lon, name: o.place.split(',')[0].slice(0, 60) } : null);
