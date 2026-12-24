// Sorties prévues : on propose un jour et un lieu, les amis répondent, et le jour venu le convoi s'ouvre en un appui.
import { ask, avatar, S, FAIL, loadFriends, refresh } from './social.js';
import { openFlag } from './respect.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (text, act, cls) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', act); return b; };
const day = t => new Date(t).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }), hour = t => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const WHY = { ...FAIL, sortie: 'Cette sortie n’existe plus.', retire: 'L’organisateur t’a retiré de cette sortie.', plein: 'Cette sortie est complète.', trop: 'Tu as déjà dix sorties prévues.', incomplet: 'Il manque le nom, le lieu ou une date à venir.' };
const note = (id, t) => { $(id).textContent = t ?? ''; };
let picked = new Set(), hooks = {}, now = null, spot = null, editing = null, typing, turn = 0, picking = 0;

export async function paintOutings() {
  let l; try { l = S.key || S.simulated ? await ask('outings') : []; } catch { return; }
  for (const box of document.querySelectorAll('.outings')) box.replaceChildren(...l.map(o => {
    const b = button('', () => openOuting(o.id), 'outing'), d = el('span', 'date'), t = el('span', 'what'), at = new Date(o.at);
    d.append(el('b', '', at.getDate()), el('small', '', at.toLocaleDateString('fr-FR', { month: 'short' })));
    t.append(el('b', '', o.title), el('small', '', o.cancelled ? 'Annulée' : o.me === 'invited' ? `${o.host} t’invite, ${hour(o.at)}` : `${hour(o.at)}, ${o.place}`));
    const who = el('span', 'who3'); who.append(...(o.people ?? []).slice(0, 3).map(p => avatar(p))); b.append(d, t, who); return b;
  }));
}
export async function openOuting(id) {
  note('outNote', 'Chargement…'); $('outBody').replaceChildren(); $('outTitle').textContent = 'Sortie'; if (!$('outing').open) $('outing').showModal();
  try { const o = await ask('outing?id=' + encodeURIComponent(id), undefined, 'GET', true); note('outNote'); paint(o); } catch (e) { note('outNote', WHY[e.why] ?? FAIL.error); }
}
function paint(o) {
  now = o; $('outTitle').textContent = o.title; const box = $('outBody'), row = (k, v) => { const p = el('p', 'fact'); p.append(el('small', '', k), el('b', '', v)); return p; };
  const act = async (body, after) => { try { const r = await ask('outings', { id: o.id, ...body }); note('outNote'); paint(r); after?.(r); paintOutings(); if (body.what === 'come') refresh(); } catch (e) { note('outNote', WHY[e.why] ?? FAIL.error); } };
  const parts = [row(day(o.at), hour(o.at)), row('Rendez-vous', o.place)];
  if (o.text) parts.push(el('p', 'say', o.text));
  if (o.cancelled) parts.push(el('p', 'say off', 'Cette sortie est annulée.'));
  else {
    if (o.me === 'invited') parts.unshift(el('p', 'say', `${o.host} t’invite. Tu viens ?`));
    if (!o.own) {
      const g = el('div', 'three'); for (const [k, l] of [['yes', 'Je viens'], ['maybe', 'Peut-être'], ['no', 'Non']]) { const b = button(l, () => { const n = $('name').value.trim(); if (n) hooks.name(n); else if (!S.me.name) { const x = $('outName'); if (!x.value.trim()) { note('outNote', 'Écris d’abord ton prénom.'); return x.focus(); } hooks.name(x.value.trim()); } act({ what: 'come', answer: k }); }); b.setAttribute('aria-pressed', o.me === k); g.append(b); }
      if (!S.me.name && !$('name').value.trim()) { const i = el('input'); i.id = 'outName'; i.maxLength = 16; i.placeholder = 'Ton prénom'; i.setAttribute('aria-label', 'Ton prénom'); parts.push(i); }
      parts.push(el('p', 'note', `Proposée par ${o.host}. Ta réponse affiche ton prénom et ton personnage aux autres participants.`), g);
    }
    if (o.code) parts.push(button('Rejoindre le groupe', () => { $('outing').close(); hooks.join(o.code); }, 'main'));
    else if (o.closed && !o.own) parts.push(el('p', 'note', `Le groupe n’est pas ouvert en ce moment. Reviens dans un instant, ou demande à ${o.host}.`));
    else if (o.own && Date.now() > o.at - 3 * 3600_000) parts.push(button(o.closed ? 'Relancer le groupe' : 'Lancer le groupe', () => { $('outing').close(); hooks.create(o); }, 'main'));
    else if (o.own) parts.push(el('p', 'note', 'Le bouton pour lancer le groupe apparaît trois heures avant le départ.'));
    parts.push(button('Inviter des amis', share, o.own && !o.code ? 'main' : ''), button('Ajouter à mon agenda', calendar));
  }
  const l = o.people ?? []; parts.push(el('h3', '', `${o.n} ${o.n > 1 ? 'viennent' : 'vient'}`));
  if (l.length) { const ul = el('ul', 'comers'); for (const p of l) { const li = el('li', p.answer), b = el('b', '', p.name); li.append(avatar(p), b, el('small', '', { yes: 'vient', maybe: 'peut-être', no: 'ne vient pas', invited: 'pas encore répondu' }[p.answer])); if (p.ref) { const x = button('Retirer', () => { if (x.classList.contains('sure')) return act({ what: 'out', ref: p.ref }); x.classList.add('sure'); x.textContent = 'Sûr ?'; }); li.append(x); } ul.append(li); } parts.push(ul); }
  if (o.own && !o.cancelled) { const g = el('div', 'duo-row'), x = button('Annuler la sortie', () => { if (x.classList.contains('sure')) return act({ what: 'cancel' }); x.classList.add('sure'); x.textContent = 'Sûr ?'; }); g.append(button('Modifier', () => { $('outing').close(); openPlan(o); }), x); parts.push(g); }
  if (!o.own && !S.simulated) parts.push(button('Signaler cette sortie', () => { $('outing').close(); openFlag({ outing: o.id, name: o.host }); }, 'link'));
  box.replaceChildren(...parts);
}
const link = () => `${location.origin}/#s=${now.id}`;
async function share() {
  const text = `${now.title}\n${day(now.at)} à ${hour(now.at)}\nRendez-vous : ${now.place}\nTu viens ?`;
  try { if (navigator.share) return void await navigator.share({ title: now.title, text, url: link() }); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(`${text}\n${link()}`); note('outNote', 'Invitation copiée. Colle-la dans un message.'); } catch { note('outNote', link()); }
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
  editing = o?.id ?? null; $('planTitle').textContent = o?.id ? 'Modifier la sortie' : o ? 'On remet ça' : 'Prévoir une sortie'; paintPick(o?.with);
  const d = new Date(o?.at ?? (() => { const x = new Date(); x.setDate(x.getDate() + ((6 - x.getDay() + 7) % 7 || 7)); x.setHours(10, 0, 0, 0); return x; })()), local = x => new Date(x - x.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  $('pWhat').value = o?.title ?? ''; $('pWhen').value = local(d); $('pWhen').min = local(new Date()); $('pWhere').value = o?.place ?? ''; $('pText').value = o?.text ?? ''; spot = o?.lat != null ? { name: o.place, lat: o.lat, lon: o.lon } : null;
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
  if (!($('pWhat').value.trim() && $('pWhere').value.trim() && at > Date.now() - 3600_000)) return note('planNote', WHY.incomplet);
  const n = $('name').value.trim(); if (n) hooks.name(n);
  b.disabled = true;
  try { const o = await ask('outings', { what: 'plan', ...(editing && { id: editing }), title: $('pWhat').value, at, place: $('pWhere').value, text: $('pText').value, ...(picked.size && { invite: [...picked] }), ...(spot && { lat: spot.lat, lon: spot.lon }) }); $('plan').close(); $('outing').showModal(); note('outNote'); paint(o); paintOutings(); } catch (x) { note('planNote', WHY[x.why] ?? FAIL.error); } finally { b.disabled = false; }
});
for (const b of document.querySelectorAll('[data-plan]')) b.addEventListener('click', () => { $('outingsBox').open && $('outingsBox').close(); openPlan(); });
$('outingsOpen').addEventListener('click', () => { paintOutings(); $('outingsBox').showModal(); });
export function outings(h) { hooks = h; paintOutings(); }
export const outingLink = () => /^#s=([\w-]{10,40})$/.exec(location.hash)?.[1] ?? null;
export const toMeet = o => (o.lat != null ? { t: 'dest', lat: o.lat, lon: o.lon, name: o.place.split(',')[0].slice(0, 60) } : null);
