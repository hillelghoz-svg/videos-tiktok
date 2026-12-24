// Arrêt voté : trois endroits proches, devant nous sur la route. Le chef en touche un, et on pourra repartir vers la destination d'avant.
import { km, metres, remaining, along, spot } from './logic.js';
const WORDS = { essence: 'station essence', cafe: 'cafe', manger: 'restaurant', toilettes: 'toilettes' };
// Où chercher : un peu plus loin sur la route plutôt qu'ici, où tout est peut-être déjà derrière nous.
export function ahead(road, me) {
  if (!road?.len) return [me];
  const r = along(road, me); if (r.off > 200) return [me];
  const l = [1500, 15_000, 40_000].filter(d => d < road.len - r.at).map(d => spot(road, r.at + d)); return l.length ? l : [me];
}
// Ce qui est près de la route et devant, dans l'ordre où on le croise ; à défaut, le plus proche d'ici.
export function best(road, me, list, n = 3) {
  const seen = [], uniq = list.filter(a => !seen.some(b => metres(a, b) < 60) && seen.push(a)), near = [...uniq].sort((a, b) => metres(me, a) - metres(me, b)).map(a => ({ ...a, far: metres(me, a) }));
  if (!road?.len) return near.slice(0, n);
  const at = along(road, me), gap = Math.max(300, (me.speed ?? 0) * 20); if (at.off > 200) return near.slice(0, n);
  const on = uniq.map(a => ({ a, r: remaining(road, a) })).filter(x => x.r.off < 1500 && x.r.at > at.at + gap).sort((x, y) => x.r.at + x.r.off * 3 - y.r.at - y.r.off * 3).map(({ a, r }) => ({ ...a, far: r.at - at.at + r.off, way: true }));
  return [...on, ...near.filter(a => !on.some(b => metres(a, b) < 60) && !uniq.some(b => b === a && remaining(road, b).at <= at.at + gap))].slice(0, n);
}
export async function find(k, road, me) {
  const out = []; let ok = false;
  for (const p of ahead(road, me)) {
    try { const r = await fetch('api/search?' + new URLSearchParams({ q: WORDS[k], lat: p.lat.toFixed(2), lon: p.lon.toFixed(2) })); if (r.ok) { ok = true; out.push(...await r.json()); } } catch {}
    if (best(road, me, out).filter(a => a.way).length > 2) break;
  }
  if (!ok) throw new Error('recherche'); return best(road, me, out);
}
export const label = a => `à ${km(a.far)}${a.way ? ', sur ta route' : ''}`;
