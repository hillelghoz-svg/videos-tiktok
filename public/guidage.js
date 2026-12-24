// Guidage : ma position suivie sur place, tracés gardés, et ceux qui prennent une autre route. Calculs purs, sans affichage.
import { live, remaining, track } from './logic.js';

// Dernier état du serveur + ma position du téléphone, plus fraîche. Sans nouvelles du serveur, les positions des autres vieillissent.
export function fresher(base, here, now) {
  const wait = Math.max(0, now - base.got);
  return { ...base, members: base.members.map(p => p.id === base.me && here && now - here.at < 30_000 ? { ...p, lat: here.lat, lon: here.lon, speed: here.speed, heading: here.heading, age: now - here.at, online: true } : wait > 1500 && p.age != null ? { ...p, age: p.age + wait } : p) };
}
// Itinéraire reçu -> tracé suivi. `at` : mètres depuis le départ, à l'échelle du tracé.
export function way(r) {
  const w = { ...track(r.line), seconds: r.seconds, line: r.line };
  w.steps = (r.steps ?? []).map(([k, at, name]) => ({ k, name, at: at * w.len / (r.metres || w.len), told: 0 }));
  return w;
}
// Le même tracé revient après chaque coupure : le refaire répéterait les virages déjà annoncés.
export const sameWay = (w, r) => !!w && !!r && w.seconds === r.seconds && w.line.length === r.line.length && [0, r.line.length >> 1, r.line.length - 1].every(i => w.line[i][0] === r.line[i][0] && w.line[i][1] === r.line[i][1]);
// Nouveau tracé parti du chef : derrière lui, l'ancien reste le bon tant qu'on est dessus et loin du nouveau.
export const keeps = (old, now, me) => !!old && !!now && me?.lat != null && remaining(old, me).off < 60 && remaining(now, me).off > 120;

// Qui a quitté tous les tracés du groupe, en roulant, depuis `ms` ? `seen` garde l'heure de départ ; on ne le redit qu'après un retour sur la route.
export function strays(seen, members, ways, lead, now, ms = 15_000) {
  const out = [];
  for (const id of seen.keys()) if (!members.some(p => p.id === id)) seen.delete(id);
  for (const p of members) {
    if (p.id === lead || !live(p)) continue;
    const off = Math.min(...ways.map(w => remaining(w, p).off)), x = seen.get(p.id);
    if (off < 150) seen.delete(p.id);
    else if (off > 250 && (p.speed > 4 || x?.told)) { if (!x) seen.set(p.id, { from: now, told: false }); else if (!x.told && now - x.from >= ms) { x.told = true; out.push(p.id); } }
    else if (x && !x.told) seen.delete(p.id); // arrêté tout près (station-service) : on recommence à compter
  }
  return out;
}
