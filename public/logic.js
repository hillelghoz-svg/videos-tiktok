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
  return { left: t.len - pos + best, off: best, at: pos };
}
const aim = (dx, dy) => Math.atan2(dx, dy) * 180 / Math.PI;
// Angle entre deux caps, de 0 à 180.
export const turned = (a, b) => Math.abs((((a - b + 540) % 360) + 360) % 360 - 180);
// Ma place sur MON tracé. Là où il repasse près de lui-même (aller-retour, lacets, boucle), le bout le plus proche change à chaque
// écart du GPS : on préfère celui qui va dans mon sens, puis celui qui suit ma place d'avant. Partout ailleurs : comme `remaining`.
export function along(t, p, now = Date.now()) {
  const had = t.had, key = `${p.lat},${p.lon},${p.heading}`; if (had?.key === key) return had.r;
  const k = Math.cos(p.lat * Math.PI / 180), M = 111195, rolls = p.speed > 3 && p.heading != null, spots = []; let best = Infinity, end = true, was = 180;
  for (let i = 1, n = t.pts.length; i < n; i++) {
    const a = t.pts[i - 1], b = t.pts[i], dx = (b.lon - a.lon) * k, dy = b.lat - a.lat, px = (p.lon - a.lon) * k, py = p.lat - a.lat; if (!dx && !dy && n > 2) continue;
    const u = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(px - u * dx, py - u * dy) * M, g = rolls ? turned(p.heading, aim(dx, dy)) : 0;
    if (d < best) best = d;
    // Un vrai creux de distance : au milieu d'un bout, ou à la pointe entre deux bouts. Le reste n'est que le bord d'un voisin.
    if ((u > 0 && u < 1) || (u === 0 && end) || (u === 1 && i === n - 1)) spots.push({ d, g: u === 0 ? Math.min(g, was) : g, at: t.at[i - 1] + u * (t.at[i] - t.at[i - 1]) });
    end = u === 1; was = g;
  }
  const from = had && now - had.now < 60_000 ? had.r.at : null, cost = s => s.d + (s.g > 100 ? 1000 : 0) + (from == null ? 0 : Math.min(1500, Math.abs(s.at - from)) / 5);
  const near = spots.filter(s => s.d <= best + 25), one = near.length ? near.reduce((a, b) => (cost(b) < cost(a) ? b : a)) : remaining(t, p), r = { left: t.len - one.at + best, off: best, at: one.at };
  t.had = { key, now, r }; return r;
}
// À contresens : un bout du tracé, tout près, va dans l'autre sens, et aucun autour ne va dans le mien (chaussée d'en face, lacets).
// Secondes restantes à `at` mètres du départ : les tronçons lents et rapides comptent chacun pour leur durée.
export function timeLeft(w, at, len = w.len) {
  const l = [[0, 0], ...(w.pace ?? []).filter(x => x[0] < len), [len, w.seconds]], i = l.findIndex(x => x[0] >= at); if (i < 0) return 0; if (!i) return w.seconds;
  const [a, s] = l[i - 1], [b, t] = l[i]; return w.seconds - s - (t - s) * (at - a) / (b - a || 1);
}
export function against(t, p) {
  if (p.heading == null) return false;
  const k = Math.cos(p.lat * Math.PI / 180); let opposite = false;
  for (let i = 1; i < t.pts.length; i++) {
    const a = t.pts[i - 1], b = t.pts[i], dx = (b.lon - a.lon) * k, dy = b.lat - a.lat, px = (p.lon - a.lon) * k, py = p.lat - a.lat; if (!dx && !dy) continue;
    const u = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy))), d = Math.hypot(px - u * dx, py - u * dy) * 111195; if (d > 60) continue;
    const g = turned(p.heading, aim(dx, dy)); if (g < 90) return false; if (d < 35 && g > 135) opposite = true;
  }
  return opposite;
}
// Sur ce tracé et dans son sens.
export function abreast(t, p) { const r = along(t, p); return r.off < 40 && p.heading != null && turned(p.heading, spot(t, r.at).heading) < 30; }
// Point de la route à `at` mètres du départ, et sens de la route à cet endroit.
export function spot(t, at) {
  const point = d => { let i = 1; while (i < t.at.length - 1 && t.at[i] < d) i++; const a = t.pts[i - 1], b = t.pts[i], u = Math.max(0, Math.min(1, (d - t.at[i - 1]) / (t.at[i] - t.at[i - 1] || 1))); return { lat: a.lat + (b.lat - a.lat) * u, lon: a.lon + (b.lon - a.lon) * u }; };
  const p = point(at), a = point(Math.max(0, Math.min(at, t.len - 12))), b = point(Math.min(t.len, Math.min(at, t.len - 12) + 12));
  return { ...p, heading: (Math.atan2((b.lon - a.lon) * Math.cos(p.lat * Math.PI / 180), b.lat - a.lat) * 180 / Math.PI + 360) % 360 };
}
// Morceau du tracé entre `a` et `b` mètres du départ, prêt à dessiner.
export function piece(t, a, b) {
  a = Math.max(0, a); b = Math.min(t.len, b); if (!(b - a > 1)) return [];
  const put = p => [p.lon, p.lat], out = [put(spot(t, a))]; for (let i = 0; i < t.at.length && t.at[i] < b; i++) if (t.at[i] > a) out.push(put(t.pts[i]));
  out.push(put(spot(t, b))); return out;
}
// Où dessiner ma voiture : posée sur la route et dans son sens, sauf si je roule clairement ailleurs.
export function onRoad(t, me) {
  const r = t && me?.lat != null ? remaining(t, me) : null; if (!r || r.off > 60) return me;
  const s = spot(t, r.at), turn = me.heading == null ? 0 : Math.abs(((((me.heading - s.heading + 540) % 360) + 360) % 360) - 180);
  if (turn > 70) return me;
  return { ...me, heading: s.heading, ...(r.off < 35 && { lat: s.lat, lon: s.lon }) };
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
// Plusieurs téléphones dans une voiture : un seul est montré. `rides(p)` dit dans quelle voiture est quelqu'un,
// `hidden` qui ne pas montrer, `more` combien de personnes en plus. On remontre un passager si son conducteur n'a plus de position, ou s'il demande de l'aide.
export function carpool(s) {
  const by = new Map(s.members.map(p => [p.id, p])), me = by.get(s.me), rides = p => (by.has(p.ride) ? p.ride : p.id), hidden = new Set(), more = new Map();
  for (const p of s.members) {
    const face = me && live(me) && rides(me) === rides(p) ? me : by.get(rides(p)); // dans ma voiture, c'est moi qu'on montre
    if (p !== face && p !== me && !p.sos && live(face)) { hidden.add(p.id); more.set(face.id, (more.get(face.id) ?? 0) + 1); }
  }
  return { rides, hidden, more, cars: new Set(s.members.map(rides)).size };
}
// `status` garde l'état de chacun : ok | far | lost. On ne redevient « ok » qu'à 80 %
// de la limite, sinon quelqu'un pile à la limite déclencherait des alertes en boucle.
// `ms` : durée à confirmer avant de dire que quelqu'un a décroché (feu rouge, péage).
export function watch(status, state, ms = 0, now = Date.now()) {
  const boss = state.members.find(p => p.id === state.lead), car = p => p.ride ?? p.id, out = [];
  const lead = boss && !live(boss) ? state.members.find(p => live(p) && car(p) === car(boss)) : boss; // GPS du chef muet : celui d'un passager de sa voiture
  const free = !!state.dest?.libre, sameLead = status.lead === state.lead, sameLimit = status.limit === state.limit;
  status.lead = state.lead; status.limit = state.limit;
  for (const p of state.members) {
    const was = status.get(p.id);
    let is = was ?? 'ok', d = null;
    // Une seule alerte par voiture : le passager se tait si son conducteur est suivi ; il compte pour lui si le téléphone du conducteur s'est tu.
    const d0 = p.ride && state.members.find(x => x.id === p.ride);
    if (d0 ? live(d0) || !live(p) : !live(p) && state.members.some(x => x.ride === p.id && live(x))) { status.delete(p.id); status.since?.delete(p.id); continue; }
    if (p.lat == null) continue;
    if (!live(p)) is = 'lost';
    else if (p.id === state.lead || free) is = 'ok'; // trajet libre : s'éloigner du chef est normal
    else if (lead && live(lead)) {
      d = metres(p, lead);
      is = d > state.limit ? 'far' : was === 'far' && sameLimit && d > state.limit * .8 ? 'far' : 'ok';
    } else if (was === 'lost') is = 'ok';
    const since = status.since ??= new Map();
    if (is !== 'far' || was === 'far') since.delete(p.id);
    else if (ms) { if (!since.has(p.id)) since.set(p.id, now); if (now - since.get(p.id) < ms) { if (was !== 'lost') continue; is = 'ok'; } else since.delete(p.id); }
    // Changement de chef : personne n'a « rattrapé » personne, on n'annonce rien.
    if (is === 'ok' && was === 'far' && (free || !sameLead)) { status.set(p.id, is); continue; }
    if (is !== (was ?? 'ok')) out.push({ id: p.id, name: p.name, type: is === 'ok' ? 'back' : is, was, d });
    status.set(p.id, is);
  }
  for (const id of status.keys()) if (!state.members.some(p => p.id === id)) status.delete(id);
  return out;
}

// Niveaux de route : ils ne comptent que des kilomètres, jamais la vitesse.
const STEPS = [0, 20, 60, 150, 300, 600, 1200, 2500, 5000, 10_000], TITLES = ['Passager', 'Débutant', 'Baladeur', 'Équipier', 'Voyageur', 'Routard', 'Éclaireur', 'Capitaine', 'Grand voyageur', 'Légende de la route'];
export function level(m = 0) { const k = m / 1000; let i = STEPS.length - 1; while (k < STEPS[i]) i--; const next = STEPS[i + 1]; return { n: i + 1, title: TITLES[i], left: next ? (next - k) * 1000 : 0, part: next ? (k - STEPS[i]) / (next - STEPS[i]) : 1 }; }
