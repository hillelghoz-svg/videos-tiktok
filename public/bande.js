// La bande : mercis en partant, carnet des virées ensemble, photo sur l'affiche.
import { km } from './logic.js';

/* Mercis */
// Le serveur renvoie toute la liste à chaque merci : on ne garde que celui que je viens de recevoir, s'il y en a un.
export const newThanks = (old, list, me) => list.find(x => x.id === me && x.n > (old.find(o => o.id === me && o.k === x.k)?.n ?? 0)) ?? null;
// Quitte le groupe tout de suite, position comprise ; `ready(ligne)` si le serveur garde la ligne ouverte pour les mercis.
export function part(link, ready) {
  const ws = link.ws;
  if (ws?.readyState !== 1 || !link.id) return link.leave();
  const closed = ws.onclose, drop = setTimeout(() => { ws.onclose = ws.onmessage = null; ws.close(); link.lost(); }, 2500); // pas de réponse : la connexion redira le départ
  ws.onclose = e => { clearTimeout(drop); closed(e); };
  ws.onmessage = e => { if (typeof e.data !== 'string' || JSON.parse(e.data).t !== 'bye') return; clearTimeout(drop); ws.onclose = ws.onmessage = null; link.ws = null; link.stop(); ready(ws); };
  ws.send(JSON.stringify({ t: 'leave', thanks: true })); link.owing(); link.quiet(); link.leaving = 1;
}

/* Carnet : calculé sur ce téléphone, par compte et non par prénom. Les trajets d'avant n'ont pas de comptes. */
const FAR = 5000;
const real = t => !t.demo && t.ids && t.m >= FAR;
export function bande(trips) {
  const by = new Map();
  for (const t of trips.filter(real).sort((a, b) => b.start - a.start)) for (const [uid, name] of Object.entries(t.ids)) { const e = by.get(uid) ?? { uid, name, n: 0, m: 0 }; e.n++; e.m += t.m; by.set(uid, e); }
  return [...by.values()].filter(e => e.n > 1).sort((a, b) => b.n - a.n || b.m - a.m);
}
// « Votre 5e virée ensemble » : tous ceux de ce trajet, sinon l'ami le plus fidèle.
export function together(trips, t) {
  if (!real(t)) return '';
  const past = trips.filter(x => real(x) && x.start <= t.start), ids = Object.keys(t.ids), times = l => past.filter(x => l.every(id => id in x.ids)).length;
  if (ids.length > 1 && times(ids) > 1) return `Votre ${times(ids)}e virée ensemble`;
  const [best] = ids.map(id => [id, times([id])]).sort((a, b) => b[1] - a[1]);
  return best?.[1] > 1 ? `Ta ${best[1]}e virée avec ${t.ids[best[0]]}` : '';
}
export const summary = e => `${e.n} virées, ${km(e.m)}`;

/* Photo de l'affiche : elle reste sur le téléphone. */
export async function openPhoto(file) {
  const url = URL.createObjectURL(file), i = new Image();
  try { await new Promise((ok, no) => { i.onload = ok; i.onerror = no; i.src = url; }); return i; } finally { setTimeout(() => URL.revokeObjectURL(url), 60_000); }
}
