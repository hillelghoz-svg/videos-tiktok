// Guidage : ma position suivie sur place, tracés gardés, et ceux qui prennent une autre route. Calculs purs, sans affichage.
import { abreast, against, along, live, metres, remaining, spot, track, turned } from './logic.js';

// Dernier état du serveur + ma position du téléphone, plus fraîche. Sans nouvelles du serveur, les positions des autres vieillissent.
export function fresher(base, here, now) {
  const wait = Math.max(0, now - base.got);
  const old = p => wait > 1500 && p.sos?.ago != null ? { ...p, sos: { ...p.sos, ago: p.sos.ago + wait } } : p; // le lieu d'un appel vieillit aussi
  return { ...base, members: base.members.map(old).map(p => p.id === base.me && here && now - here.at < 30_000 ? { ...p, lat: here.lat, lon: here.lon, speed: here.speed, heading: here.heading, acc: here.acc ?? null, age: now - here.at, online: true } : wait > 1500 && p.age != null ? { ...p, age: p.age + wait } : p) };
}
// Itinéraire reçu -> tracé suivi. `at` : mètres depuis le départ, à l'échelle du tracé.
export function way(r) {
  const w = { ...track(r.line), seconds: r.seconds, line: r.line, ...(r.secours && { secours: true }) };
  w.steps = (r.steps ?? []).map(([k, at, name, ring, lanes]) => ({ k, name, at: at * w.len / (r.metres || w.len), told: 0, ...(ring && { ring }), ...(lanes && { lanes }) })); // ring : longueur dans le rond-point, où l'on montre encore la sortie
  if (r.pace?.length) w.pace = r.pace.map(([at, s]) => [at * w.len / (r.metres || w.len), s]);
  return w;
}
// Le même tracé revient après chaque coupure : le refaire répéterait les virages déjà annoncés.
export const sameWay = (w, r) => !!w && !!r && w.seconds === r.seconds && w.line.length === r.line.length && [0, r.line.length >> 1, r.line.length - 1].every(i => w.line[i][0] === r.line[i][0] && w.line[i][1] === r.line[i][1]);
// Nouveau tracé parti du chef : derrière lui, l'ancien reste le bon tant qu'on est dessus et loin du nouveau.
export const keeps = (old, now, me) => !!old && !!now && me?.lat != null && remaining(old, me).off < 60 && remaining(now, me).off > 120;

// Tunnel : le GPS se tait alors qu'on roulait sur le tracé. On avance dessus à la dernière vitesse, 90 secondes au plus, jamais jusqu'au but.
// Cette position reste sur ce téléphone : ni le groupe, ni un appel à l'aide, ni les kilomètres ne la reçoivent.
export function blind(road, here, now) {
  const dt = now - here.at; if (!road?.len || dt < 4000 || dt > 90_000 || !(here.speed > 8)) return null;
  if (here.on?.road !== road) here.on = { road, ok: abreast(road, here), at: along(road, here).at };
  const at = here.on.at + here.speed * dt / 1000; if (!here.on.ok || at > road.len - 200) return null;
  return { ...spot(road, at), speed: here.speed, acc: null, at: now, guess: true };
}

// Faut-il un nouvel itinéraire ? Rend 'off' (hors du tracé), 'back' (à contresens) ou ''. Arrêté : jamais.
// Pour soi et GPS net : dès 35 m si on roule dans une autre direction, sinon 60 m. Le chef d'un groupe attend 100 m : le tracé change pour tout le monde.
// Près du but (on cherche une place), 250 m.
// Au pas (bouchon, vieille ville) : seulement avec un bon GPS et après 80 m, pour ne pas confondre avec un parking.
// Les relances s'espacent, et repartent de zéro après 20 s sur la route. `more` : patience en plus, pour un suiveur.
const PACE = [15, 30, 60, 180, 300], QUICK = [8, 12, 20, 60, 180, 300]; // secondes
export class Stray {
  constructor(more = 0) { this.more = more; this.clear(); }
  clear() { this.n = this.last = this.good = 0; this.from = []; }
  step(ways, p, now, { goal = Infinity, alone = false } = {}) {
    if (!(p.speed > (p.acc != null && p.acc <= 15 && goal > 300 ? 1.8 : 4)) || p.age > 3000) return '';
    const least = p.speed > 4 ? 0 : 80;
    const off = Math.min(...ways.map(w => along(w, p, now).off)), sure = p.acc != null && p.acc <= 25 && goal > 300, pace = alone ? QUICK : PACE;
    const rules = [[off > 250, 'off', 8000, 0], [sure && off > 100, 'off', 10_000, 100], [sure && off > 70, 'off', 20_000, 200], [sure && alone && off > 60, 'off', 4000, 40], [sure && alone && off > 35 && !ways.some(w => p.heading != null && turned(p.heading, spot(w, along(w, p, now).at).heading) < 35), 'off', 2500, 25],
      [sure && p.speed > 3 && off < 60 && ways.every(w => against(w, p)), 'back', alone ? 8000 : 20_000, alone ? 100 : 300]];
    let kind = '', any = false;
    rules.forEach(([on, k, ms, m], i) => {
      if (!on) return void (this.from[i] = null);
      any = true; const f = this.from[i] ??= { lat: p.lat, lon: p.lon, at: now };
      if (now - f.at >= ms + this.more && metres(f, p) >= Math.max(m, least)) kind ||= k;
    });
    if (!any) { if (off < 40) { this.good ||= now; if (now - this.good > 20_000) this.n = 0; } return ''; }
    this.good = 0;
    if (!kind || now - this.last < pace[Math.min(pace.length - 1, this.n)] * 1000) return '';
    this.was = this.last; this.last = now; this.n++; return kind;
  }
  // Un nouveau tracé est arrivé et je suis dessus : la prochaine erreur n'attendra pas des minutes. Sans réponse, les relances restent espacées.
  served(alone) { this.n = Math.min(this.n, alone ? 2 : 1); }
  undo() { this.n--; this.last = this.was; } // rien n'est parti (pas de réseau) : on redemandera
}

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
