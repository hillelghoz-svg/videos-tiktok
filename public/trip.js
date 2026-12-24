// Trajets : mesure pendant la route, historique gardé sur ce téléphone seulement, affiche à partager.
import { metres, km } from './logic.js';
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const STOP_MS = 3 * 60_000;

export class Trip {
  constructor(d) { this.d = { start: Date.now(), ms: 0, m: 0, stops: 0, stopped: 0, pts: [], friends: [], far: {}, dest: null, ...d }; this.saved = 0; }
  static resume(code) { const d = read('trajet'); return sound(d) && d.code === code ? new Trip(d) : null; }
  // `t` : horloge du trajet en ms (accélérée dans la démo).
  add(p, t) {
    const d = this.d;
    this.t ??= d.last; // après un rechargement, le temps passé entre-temps compte aussi
    if (this.t != null && t > this.t) d.ms += t - this.t;
    this.t = d.last = t;
    if (p?.lat == null) return;
    const last = this.at ?? (d.pts.length ? { lon: d.pts.at(-1)[0], lat: d.pts.at(-1)[1] } : null), step = last ? metres(last, p) : Infinity;
    // Plus de 250 km/h : saut du GPS. S'il se confirme, on repart de là sans compter la distance.
    if (last && this.when != null && step > 100 && step / Math.max(1, (t - this.when) / 1000) > 70) {
      const near = this.jump && metres(this.jump, p) < 300; this.jump = p;
      this.jumps = near ? this.jumps + 1 : 1;
      if (this.jumps < 4) return;
      this.at = { lat: p.lat, lon: p.lon }; this.when = t; this.moved = d.ms; this.jump = null; return;
    }
    this.jump = null;
    if (step <= 15) this.when = t;
    if (step > 15) { // en dessous, c'est le GPS qui tremble
      if (last) {
        d.m += step;
        const idle = d.ms - (this.moved ?? d.ms);
        if (idle >= STOP_MS && step < 300) { // plus loin, c'est qu'on roulait sans GPS
          d.stops++; d.stopped += idle; }
      }
      this.moved = d.ms; this.when = t; this.at = { lat: p.lat, lon: p.lon };
      d.pts.push([+p.lon.toFixed(5), +p.lat.toFixed(5)]);
      if (d.pts.length > 1200) d.pts = d.pts.filter((_, i) => i % 2 === 0 || i === d.pts.length - 1);
    }
    if (Date.now() - this.saved > 10_000) this.save();
  }
  save() { if (!this.d.demo) { this.saved = Date.now(); write('trajet', this.d); } }
  meet(people) { this.d.ids ??= {}; for (const p of people) if (p.uid && (p.uid in this.d.ids || Object.keys(this.d.ids).length < 20)) this.d.ids[p.uid] = p.name; } // pour le carnet
  met(names) { this.d.friends = [...new Set([...this.d.friends, ...names])].slice(0, 20); }
  far(name) { this.d.far[name] = (this.d.far[name] ?? 0) + 1; }
  finish() { return keep(this.d); }
}
const sound = d => !!d && [d.m, d.ms, d.start, d.stops, d.stopped].every(Number.isFinite) && Array.isArray(d.pts) && Array.isArray(d.friends) && !!d.far;
function keep(d) {
  write('trajet', null);
  if (!sound(d) || d.m < 300) return null; // pas vraiment roulé
  const k = Math.ceil(d.pts.length / 300), { code, last, ...t } = d;
  t.id = d.start; t.pts = d.pts.filter((_, i) => i % k === 0 || i === d.pts.length - 1);
  // Mémoire du téléphone pleine : on garde moins d'anciens trajets plutôt que de perdre celui-ci.
  const all = [t, ...trips().filter(x => x.id !== t.id)];
  return { ...t, lost: ![50, 20, 5, 1].some(n => write('trajets', all.slice(0, n))) };
}
// Application fermée en pleine route : le trajet entamé rejoint l'historique.
export const recover = code => { const d = read('trajet'); if (d && d.code !== code) keep(d); };
export const trips = () => { const l = read('trajets', []); return Array.isArray(l) ? l.filter(sound) : []; };
export const forget = id => write('trajets', trips().filter(t => t.id !== id));
export function time(ms) { const m = Math.round(ms / 60_000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; }
export const title = t => t.dest ? `Direction ${t.dest}` : `Virée du ${new Date(t.start).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`;
export const laggard = t => Object.entries(t.far).sort((a, b) => b[1] - a[1])[0];

// L'affiche se partage : ni l'adresse exacte, ni le début et la fin du tracé (souvent la maison).
const ADDRESS = /\d|point choisi|\b(rue|avenue|av|boulevard|bd|chemin|all[ée]es?|impasse|place|route|quai|lotissement|r[ée]sidence|square|cours|passage|mont[ée]e|sentier|traverse|villa|maison|chez)\b/i;
export const publicTitle = t => title({ ...t, dest: t.dest && !ADDRESS.test(t.dest) ? t.dest : null });
export function trimmed(pts, m) {
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + metres({ lon: pts[i - 1][0], lat: pts[i - 1][1] }, { lon: pts[i][0], lat: pts[i][1] }));
  const cut = Math.min(m, at.at(-1) * .2);
  return pts.filter((_, i) => at[i] >= cut && at[i] <= at.at(-1) - cut);
}

// Le tracé mis à l'échelle dans une case (centre x, y ; taille au plus w × h), le nord en haut.
export const ROUTE_BOX = { x: 540, y: 500, w: 760, h: 600 };
export function outline(pts, b) {
  if (pts.length < 2) return [];
  const k = Math.cos(pts[0][1] * Math.PI / 180), P = pts.map(([a, c]) => [a * k, -c]), xs = P.map(p => p[0]), ys = P.map(p => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, s = Math.min(b.w / (w || 1e-9), b.h / (h || 1e-9));
  return P.map(([a, c]) => [b.x + (a - x0 - w / 2) * s, b.y + (c - y0 - h / 2) * s]);
}

const TITLES = { copilote: 'Super copilote', guide: 'Meilleur guide', ambiance: 'Roi de l’ambiance', pause: 'As de la pause' };
export async function poster(t, photo) { // photo : image choisie par la personne, à la place du décor
  await Promise.all(['800 90px Lexend', '600 40px Lexend'].map(f => document.fonts.load(f, 'Aé').catch(() => {})));
  const c = document.createElement('canvas'), W = c.width = 1080, H = c.height = 1920, x = c.getContext('2d');
  const grad = (y0, y1, ...s) => { const g = x.createLinearGradient(0, y0, 0, y1); s.forEach((v, i) => g.addColorStop(i / (s.length - 1), v)); return g; };
  const poly = (p, fill) => { x.beginPath(); p.forEach(([a, b]) => x.lineTo(a, b)); x.closePath(); x.fillStyle = fill; x.fill(); };
  const line = (s, y, size, color, font = 'gras', max = W - 160) => {
    x.fillStyle = color;
    do x.font = `${font === 'gras' ? 800 : 600} ${size}px Lexend, sans-serif`; while (x.measureText(s).width > max && (size -= 4) > 24);
    x.fillText(s, 80, y);
  };
  x.fillStyle = '#0d1022'; x.fillRect(0, 0, W, H);
  // Case du haut : le tracé sur fond de coucher de soleil
  x.save(); x.beginPath(); [[0, 0], [W, 0], [W, 1010], [0, 1130]].forEach(([a, b]) => x.lineTo(a, b)); x.clip();
  const back = photo ?? new Image(), name = new Image(); if (!photo) back.src = 'img/decor.webp?v=1'; name.src = 'img/nom.webp?v=1'; await Promise.all([back, name].map(i => i.decode().catch(() => {})));
  if (back.naturalWidth) { const s = Math.max(W / back.naturalWidth, 1130 / back.naturalHeight), h = back.naturalHeight * s; x.drawImage(back, (W - back.naturalWidth * s) / 2, (1130 - h) * .5, back.naturalWidth * s, h); }
  x.fillStyle = photo ? grad(0, 1130, '#0d102240', '#0d102233', '#0d1022ee') : grad(0, 1130, '#0d1022aa', '#0d102255', '#0d1022dd'); x.fillRect(0, 0, W, 1130);
  const Q = outline(trimmed(t.pts, 500), photo ? { x: 540, y: 830, w: 640, h: 260 } : ROUTE_BOX); // sur une photo, le tracé reste en bas pour laisser voir les visages
  if (Q.length) {
    x.lineJoin = x.lineCap = 'round';
    for (const [lw, col] of [[34, '#ffffff'], [20, '#ff3d6e']]) { x.beginPath(); Q.forEach(([a, b]) => x.lineTo(a, b)); x.lineWidth = lw; x.strokeStyle = col; x.stroke(); }
    for (const [[a, b], col] of [[Q[0], '#56ccff'], [Q.at(-1), '#ffc94d']]) { x.beginPath(); x.arc(a, b, 28, 0, 7); x.fillStyle = col; x.fill(); x.lineWidth = 9; x.strokeStyle = '#0d1022'; x.stroke(); }
  }
  x.restore();
  x.save(); if (!t.friends.length) x.translate(0, 70); // texte moins haut quand on roule seul
  // Titre long : deux lignes plutôt que minuscule.
  const T = publicTitle(t); x.font = '800 104px Lexend, sans-serif';
  if (x.measureText(T).width > (W - 160) * 1.35) { const w = T.split(' '); let i = 1; while (i < w.length && w.slice(0, i + 1).join(' ').length <= T.length * .55) i++; line(w.slice(0, i).join(' '), 1200, 84, '#fff'); if (i < w.length) line(w.slice(i).join(' '), 1284, 84, '#fff'); } else line(T, 1270, 112, '#fff');
  line(new Date(t.start).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + (t.demo ? ' (démo)' : ''), 1332, 38, '#b6bdd6', 'fin');
  [[km(t.m), 'de route'], [time(t.ms), 'au total'], [String(t.stops), t.stops > 1 ? 'pauses' : 'pause']].forEach(([v, l], i) => {
    x.save(); x.translate(i * 320, 0); line(v, 1490, 88, '#ffc94d', 'gras', 285); line(l, 1542, 38, '#fff', 'fin', 285); x.restore();
  });
  const bar = x.createLinearGradient(80, 0, W - 80, 0); bar.addColorStop(0, '#ff4d6d'); bar.addColorStop(1, '#ff8f3f'); x.fillStyle = bar; x.fillRect(80, 1590, W - 160, 8);
  x.font = '600 40px Lexend, sans-serif';
  let n = t.friends.length;
  const withText = () => `Avec ${t.friends.slice(0, n).join(', ')}${n < t.friends.length ? ` et ${t.friends.length - n} autre${t.friends.length - n > 1 ? 's' : ''}` : ''}`;
  while (n > 1 && x.measureText(withText()).width > W - 160) n--;
  if (t.friends.length) line(withText(), 1680, 46, '#fff', 'fin');
  const best = t.podium?.[0]; if (best && TITLES[best[1]]) line(`${TITLES[best[1]]} : ${best[0]}`, 1750, 46, '#ffc94d', 'fin');
  x.restore();
  if (name.naturalWidth) x.drawImage(name, 70, 1794, 278, 86);
  x.save(); x.textAlign = 'right'; x.fillStyle = '#b6bdd6'; x.font = '600 40px Lexend, sans-serif'; x.fillText('rallypote.com', W - 80, 1852); x.restore();
  return new Promise(r => photo ? c.toBlob(r, 'image/jpeg', .88) : c.toBlob(r, 'image/png'));
}
