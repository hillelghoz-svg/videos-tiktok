// Groupe simulé : quatre amis roulent sur la vraie route de Nice à Monaco, en accéléré.
import { metres } from './logic.js';
export const SPEEDUP = 4;
const FRIENDS = [['lea', 'Léa', 130, 'moto', 4], ['max', 'Max', 290, 'van', 5], ['ines', 'Inès', -120, 'scoot', 2], ['sam', 'Sam', -260, 'auto', 3]];

export class Demo {
  constructor(on, route) {
    this.on = on;
    this.pts = route.map(([lon, lat]) => ({ lon, lat }));
    this.at = [0];
    for (let i = 1; i < this.pts.length; i++) this.at.push(this.at[i - 1] + metres(this.pts[i - 1], this.pts[i]));
    this.len = this.at.at(-1);
  }
  create(who) { this.start(who, 'moi', Array.from({ length: 8 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.random() * 32 | 0]).join('')); }
  join(code, who) { this.start(who, 'max', code); }
  start(who, lead, code) {
    this.hazards = []; this.plan = [[12, () => this.said('lea', 'devant')], [48, () => this.warn('ines', 'controle', 2600)], [75, () => this.poll('max', 'cafe')], [105, () => this.warn('lea', 'objet', 900)]];
    this.code = code; this.lead = lead; this.max = 1000; this.t = 0;
    this.cars = [{ id: 'moi', ...who, s: 500, gap: 0, from: 0 }, ...FRIENDS.map(([id, n, gap, car, color], i) => ({ id, name: n, car, color, skin: { lea: 6, max: 5, ines: 9, sam: 7 }[id], gap, s: 500 + gap, from: lead === 'max' ? 0 : 1.5 + i * 1.3 }))];
    this.on.link(true); this.on.gps(true);
    let prev = performance.now();
    this.timer = setInterval(() => { const n = performance.now(); this.step(Math.min(.5, (n - prev) / 1000)); prev = n; }, 100);
    this.step(0);
    const last = this.pts.at(-1);
    this.dest = { lat: last.lat, lon: last.lon, name: 'Monaco' };
    this.on.event({ t: 'route', route: { line: this.pts.map(p => [p.lon, p.lat]), metres: this.len, seconds: this.len / 15.5 } });
  }
  step(dt) {
    this.t += dt;
    const me = this.cars[0], sam = this.cars.find(c => c.id === 'sam');
    if (sam && !this.once && this.t > 22) { this.once = true; this.drop(); }
    while (this.plan.length && this.t > this.plan[0][0]) this.plan.shift()[1]();
    if (this.vote && this.t > this.vote.end) this.count();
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
      return { id: c.id, name: c.name, car: c.car, model: c.model, paint: c.paint, color: c.color, skin: c.skin, ...(c.sos && { sos: c.sos }), lon: p.lon, lat: p.lat, speed: c.v, heading, age: 0, online: true };
    });
    this.on.state({ code: this.code, me: 'moi', lead: this.lead, limit: this.max, meet: this.meet ?? null, dest: this.dest ?? null, hazards: this.hazards, vote: this.vote ? { ...this.vote, left: (this.vote.end - this.t) * 1000 } : null, clock: this.t * 1000 * SPEEDUP, members });
  }
  point(s) {
    s = Math.max(0, Math.min(this.len, s));
    let lo = 0, hi = this.at.length - 1;
    while (hi - lo > 1) { const m = lo + hi >> 1; this.at[m] <= s ? lo = m : hi = m; }
    const k = (s - this.at[lo]) / (this.at[hi] - this.at[lo] || 1), a = this.pts[lo], b = this.pts[hi];
    return { lon: a.lon + (b.lon - a.lon) * k, lat: a.lat + (b.lat - a.lat) * k };
  }
  drop() { this.stopped = true; }
  said(id, k) { if (this.cars.some(c => c.id === id)) this.on.event({ t: 'said', id, k }); }
  soon(s, f) { this.plan.push([this.t + s, f]); this.plan.sort((a, b) => a[0] - b[0]); }
  warn(by, k, far) {
    if (!this.cars.some(c => c.id === by)) return;
    const p = this.point(this.cars[0].s + far);
    this.hazards.push({ id: 'd' + Math.random(), k, ...(k !== 'controle' && { by }), lat: p.lat + (k === 'controle' ? .004 : 0), lon: p.lon, ...(k === 'controle' && { r: 1500 }) });
  }
  poll(by, k) {
    if (this.vote || !this.cars.some(c => c.id === by)) return;
    this.vote = { k, by, yes: [by], no: [], end: this.t + 30 };
    ['lea', 'ines', 'sam', 'max'].filter(id => id !== by && this.cars.some(c => c.id === id)).forEach((id, i) => this.soon(2 + i * 2, () => { this.vote?.[id === 'sam' ? 'no' : 'yes'].push(id); this.count(); }));
  }
  count() {
    const v = this.vote;
    if (!v || (this.t < v.end && v.yes.length + v.no.length < this.cars.length)) return;
    this.vote = null;
    this.on.event({ t: 'voted', k: v.k, ok: v.yes.length > v.no.length, yes: v.yes.length, no: v.no.length });
  }
  // Mêmes demandes que pour un vrai groupe, avec des amis qui répondent.
  send(m) {
    const me = this.cars[0], lead = this.lead === 'moi';
    if (m.t === 'kick') this.cars = this.cars.filter(c => c.id !== m.id);
    else if (m.t === 'limit') this.max = m.limit;
    else if (m.t === 'say') this.soon(2.500, () => this.said('lea', 'ok'));
    else if (m.t === 'sos') { const c = this.cars.find(c => c.id === (m.id ?? 'moi')); if (c) c.sos = m.on ? { ...this.point(c.s), n: 'demo', got: this.cars.filter(x => x !== c && x.from <= this.t).map(x => x.id), coming: [] } : null; if (m.on) this.soon(3, () => c.sos?.coming.push('max')); }
    else if (m.t === 'saw') { const c = this.cars.find(c => c.id === m.id)?.sos; if (c?.coming && typeof m.go === 'boolean') c.coming = m.go ? ['moi'] : []; }
    else if (m.t === 'meet' && lead) this.meet = m.lat == null ? null : { lat: m.lat, lon: m.lon };
    else if (m.t === 'dest') { this.dest = null; this.on.event({ t: 'route', route: null }); }
    else if (m.t === 'hazard') this.warn('moi', m.k, 0);
    else if (m.t === 'clear') this.hazards = this.hazards.filter(h => h.id !== m.id);
    else if (m.t === 'vote') this.poll('moi', m.k);
    else if (m.t === 'ballot' && this.vote) { for (const k of ['yes', 'no']) this.vote[k] = this.vote[k].filter(i => i !== me.id); this.vote[m.yes ? 'yes' : 'no'].push(me.id); this.count(); }
    else if (m.t === 'tirage') { const l = this.cars.filter(c => c.from <= this.t); this.on.event({ t: 'tirage', k: m.k, id: l[Math.random() * l.length | 0].id, by: 'moi' }); }
    else if (m.t === 'talk') { this.on.event({ t: 'talk', on: m.on ? [['moi', 0]] : [] }); if (!m.on) this.soon(1.200, () => this.on.event({ t: 'demoReply', id: 'lea' })); }
    return true;
  }
  leave() { clearInterval(this.timer); }
}
