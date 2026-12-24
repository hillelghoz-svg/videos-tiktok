// Serre-file : le dernier du groupe, nommé par le chef. Où est-il, et quelqu'un est-il derrière lui ? Calculs purs, sans affichage.
// Tout se mesure le long du tracé ; sans tracé ou sans position fraîche, on ne dit rien plutôt que de se tromper.
import { live, metres, remaining } from './logic.js';
const NEAR = 200, LATE = 200;
export class Rear {
  constructor() { this.clear(); }
  clear() { this.seen = new Map(); this.stop = null; }
  // skip(p) : passager de la même voiture, déjà annoncé perdu ou à l'aide. Rend { gap, alone, late, waiting, passed }, ou null.
  look({ members, tail, me, path, now, skip = () => false }) {
    const t = members.find(p => p.id === tail); if (this.tail !== tail) { this.clear(); this.tail = tail; }
    if (!t || !live(t)) return null; // tunnel : on garde ce qu'on savait, pour ne pas le redire à la sortie
    const mine = members.find(p => p.id === me), at = new Map();
    if (path) for (const p of members) if (live(p)) { const r = remaining(path, p); if (r.off < NEAR) at.set(p.id, r); }
    const T = at.get(tail), M = at.get(me), late = [];
    const out = { gap: mine === t || !live(mine ?? {}) ? null : T && M ? Math.abs(M.at - T.at) : metres(mine, t), alone: false, late, waiting: false, passed: false };
    if (!T) return out; // hors du tracé
    if (T.left < 300) { this.clear(); return out; } // arrivé
    const others = members.filter(p => p !== t && !skip(p));
    out.alone = members.every(p => p === t || at.has(p.id)) && others.every(p => T.at - at.get(p.id).at < 50);
    for (const id of this.seen.keys()) if (!others.some(p => p.id === id)) this.seen.delete(id);
    for (const p of others) { // vingt secondes de suite : un dépassement ou un lacet ne compte pas
      const r = at.get(p.id), x = this.seen.get(p.id); if (!r) continue; if (T.at - r.at < (x?.told ? 50 : LATE)) { this.seen.delete(p.id); continue; }
      if (!x) this.seen.set(p.id, { from: now, told: false }); else if (!x.told && now - x.from >= 20_000) { x.told = true; late.push(p.id); }
    }
    // Arrêté au bord du tracé, devant lui : on attend à un croisement pour montrer la route.
    if (mine === t || !M || M.off > 60 || (mine.speed ?? 0) > 1.5) this.stop = null;
    else {
      const s = this.stop ??= { from: now, ahead: false, passed: 0 }, d = M.at - T.at;
      if (d > 50) { s.ahead = true; s.passed = 0; } else if (s.ahead && d < -30) s.passed ||= now;
      if (now - s.from >= 20_000) { out.waiting = s.ahead && d > 50; out.passed = !!s.passed && now - s.passed < 60_000; }
    }
    return out;
  }
}
