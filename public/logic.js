// Calculs purs, sans affichage : distances et détection de ceux qui décrochent.
export const STALE_MS = 30_000;

export function metres(a, b) {
  const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function km(m) {
  return m < 1000 ? `${Math.round(m / 10) * 10} m`.replace('1000 m', '1,0 km') : `${(m / 1000).toFixed(m < 10000 ? 1 : 0).replace('.', ',')} km`;
}
// Avancée le long d'un itinéraire : distance restante, et écart avec la route.
export function track(line) {
  const pts = line.map(([lon, lat]) => ({ lon, lat })), at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + metres(pts[i - 1], pts[i]));
  return { pts, at, len: at.at(-1) };
}
export function remaining(t, p) {
  const k = Math.cos(p.lat * Math.PI / 180), M = 111195;
  let best = Infinity, pos = 0;
  for (let i = 1; i < t.pts.length; i++) {
    const a = t.pts[i - 1], b = t.pts[i], dx = (b.lon - a.lon) * k, dy = b.lat - a.lat, px = (p.lon - a.lon) * k, py = p.lat - a.lat;
    const u = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(px - u * dx, py - u * dy) * M;
    if (d < best) { best = d; pos = t.at[i - 1] + u * (t.at[i] - t.at[i - 1]); }
  }
  return { left: t.len - pos + best, off: best };
}
// Un danger est « devant » s'il est à portée et dans la direction où l'on roule.
export function ahead(me, h) {
  const d = metres(me, h);
  if (d > (h.r ?? 0) + 1200) return null;
  if (me.speed > 3 && me.heading != null && d > (h.r ?? 0)) {
    const b = Math.atan2((h.lon - me.lon) * Math.cos(me.lat * Math.PI / 180), h.lat - me.lat) * 180 / Math.PI;
    if (Math.abs(((b - me.heading + 540) % 360) - 180) > 75) return null;
  }
  return Math.max(0, d - (h.r ?? 0));
}
export const live = p => p.online && p.lat != null && p.age < STALE_MS;

// Compare deux instants et dit ce qui vient de changer.
// `status` garde l'état de chacun : ok | far | lost. On ne redevient « ok » qu'à 80 %
// de la limite, sinon quelqu'un pile à la limite déclencherait des alertes en boucle.
export function watch(status, state) {
  const lead = state.members.find(p => p.id === state.lead), out = [];
  const sameLead = status.lead === state.lead, sameLimit = status.limit === state.limit;
  status.lead = state.lead; status.limit = state.limit;
  for (const p of state.members) {
    const was = status.get(p.id);
    let now = was ?? 'ok', d = null;
    if (p.lat == null) continue;
    if (!live(p)) now = 'lost';
    else if (p.id === state.lead) now = 'ok';
    else if (lead && live(lead)) {
      d = metres(p, lead);
      now = d > state.limit ? 'far' : was === 'far' && sameLimit && d > state.limit * .8 ? 'far' : 'ok';
    } else if (was === 'lost') now = 'ok';
    // Changement de chef : personne n'a « rattrapé » personne, on n'annonce rien.
    if (now === 'ok' && was === 'far' && !sameLead) { status.set(p.id, now); continue; }
    if (now !== (was ?? 'ok')) out.push({ id: p.id, name: p.name, type: now === 'ok' ? 'back' : now, was, d });
    status.set(p.id, now);
  }
  for (const id of status.keys()) if (!state.members.some(p => p.id === id)) status.delete(id);
  return out;
}

// Niveaux de route : ils ne comptent que des kilomètres, jamais la vitesse.
const STEPS = [0, 20, 60, 150, 300, 600, 1200, 2500, 5000, 10_000], TITLES = ['Passager', 'Débutant', 'Baladeur', 'Équipier', 'Voyageur', 'Routard', 'Éclaireur', 'Capitaine', 'Grand voyageur', 'Légende de la route'];
export function level(m = 0) { const k = m / 1000; let i = STEPS.length - 1; while (k < STEPS[i]) i--; const next = STEPS[i + 1]; return { n: i + 1, title: TITLES[i], left: next ? (next - k) * 1000 : 0, part: next ? (k - STEPS[i]) / (next - STEPS[i]) : 1 }; }
