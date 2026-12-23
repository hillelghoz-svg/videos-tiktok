// Groupe simulé : quatre amis roulent sur la vraie route de Nice à Monaco, en accéléré.
import { metres } from './logic.js';
export const SPEEDUP = 4;
const FRIENDS = [['lea', 'Léa', 130], ['max', 'Max', 290], ['ines', 'Inès', -120], ['sam', 'Sam', -260]];

export class Demo {
  constructor(on, route) {
    this.on = on;
    this.pts = route.map(([lon, lat]) => ({ lon, lat }));
    this.at = [0];
    for (let i = 1; i < this.pts.length; i++) this.at.push(this.at[i - 1] + metres(this.pts[i - 1], this.pts[i]));
    this.len = this.at.at(-1);
  }
  create(name) { this.start(name, 'moi', Array.from({ length: 8 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.random() * 32 | 0]).join('')); }
  join(code, name) { this.start(name, 'max', code); }
  start(name, lead, code) {
    this.code = code; this.lead = lead; this.max = 1000; this.t = 0;
    this.cars = [{ id: 'moi', name, s: 500, gap: 0, from: 0 }, ...FRIENDS.map(([id, n, gap], i) => ({ id, name: n, gap, s: 500 + gap, from: lead === 'max' ? 0 : 1.5 + i * 1.3 }))];
    this.on.link(true); this.on.gps(true);
    let prev = performance.now();
    this.timer = setInterval(() => { const n = performance.now(); this.step(Math.min(.5, (n - prev) / 1000)); prev = n; }, 100);
    this.step(0);
  }
  step(dt) {
    this.t += dt;
    const me = this.cars[0], sam = this.cars.find(c => c.id === 'sam');
    if (sam && !this.once && this.t > 22) { this.once = true; this.drop(); }
    // Arrivés à Monaco : on repart de Nice.
    if (me.s > this.len - 600) { for (const c of this.cars) c.s = 500 + c.gap; this.stopped = false; }
    for (const c of this.cars) {
      let v = 15.5 + 1.6 * Math.sin(this.t / 3 + c.gap);
      if (c !== me) {
        const late = me.s + c.gap - c.s;
        v += Math.max(-4, Math.min(14, late * .03));
      }
      if (c === sam && this.stopped) v = 0;
      c.v = v; c.s = Math.max(0, Math.min(this.len, c.s + v * SPEEDUP * dt));
    }
    if (sam && this.stopped && metres(this.point(sam.s), this.point(this.cars.find(c => c.id === this.lead)?.s ?? me.s)) > this.max * 1.15 + 100) this.stopped = false;
    const members = this.cars.filter(c => c.from <= this.t).map(c => {
      const a = this.point(c.s - 14), b = this.point(c.s + 14), p = this.point(c.s);
      const heading = (Math.atan2((b.lon - a.lon) * Math.cos(p.lat * Math.PI / 180), b.lat - a.lat) * 180 / Math.PI + 360) % 360;
      return { id: c.id, name: c.name, lon: p.lon, lat: p.lat, speed: c.v, heading, age: 0, online: true };
    });
    this.on.state({ code: this.code, me: 'moi', lead: this.lead, limit: this.max, members });
  }
  point(s) {
    s = Math.max(0, Math.min(this.len, s));
    let lo = 0, hi = this.at.length - 1;
    while (hi - lo > 1) { const m = lo + hi >> 1; this.at[m] <= s ? lo = m : hi = m; }
    const k = (s - this.at[lo]) / (this.at[hi] - this.at[lo] || 1), a = this.pts[lo], b = this.pts[hi];
    return { lon: a.lon + (b.lon - a.lon) * k, lat: a.lat + (b.lat - a.lat) * k };
  }
  drop() { this.stopped = true; }
  kick(id) { this.cars = this.cars.filter(c => c.id !== id); }
  limit(m) { this.max = m; }
  leave() { clearInterval(this.timer); }
}
