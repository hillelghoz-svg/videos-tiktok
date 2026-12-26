// Tracés d'itinéraire : allégés selon la forme de la route, et file d'attente du service public.
const M = 111195;
const far = (p, a, b, k) => {
  const dx = (b[0] - a[0]) * k, dy = b[1] - a[1], px = (p[0] - a[0]) * k, py = p[1] - a[1], u = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - u * dx, py - u * dy) * M;
};
// Garde les points utiles (Douglas-Peucker) : aucun point retiré n'est à plus de `tol` mètres du tracé rendu. `fixed` : indices gardés quoi qu'il arrive.
export function thin(pts, tol, fixed = []) {
  if (pts.length < 3) return pts.map((_, i) => i);
  const keep = new Set([0, pts.length - 1, ...fixed]), ends = [...keep].sort((a, b) => a - b), todo = ends.slice(1).map((b, i) => [ends[i], b]);
  while (todo.length) {
    const [a, b] = todo.pop(), k = Math.cos(pts[a][1] * Math.PI / 180); let worst = tol, at = -1;
    for (let i = a + 1; i < b; i++) { const d = far(pts[i], pts[a], pts[b], k); if (d > worst) { worst = d; at = i; } }
    if (at > 0) { keep.add(at); todo.push([a, at], [at, b]); }
  }
  return [...keep].sort((a, b) => a - b);
}
const step = (a, b) => { const k = Math.cos((a[1] + b[1]) / 2 * Math.PI / 180); return Math.hypot((a[0] - b[0]) * k, a[1] - b[1]) * M; };
// Tracé allégé, et place exacte de chaque virage sur ce tracé (la longueur change un peu quand on retire des points).
export function shape(pts, places, metres, most = 2500) {
  const fixed = []; let from = 0;
  const found = places.map(p => { if (!p) return -1; for (let i = from; i < pts.length; i++) if (Math.abs(pts[i][0] - p[0]) < 2e-6 && Math.abs(pts[i][1] - p[1]) < 2e-6) { fixed.push(i); return from = i; } return -1; });
  let tol = 5, kept = thin(pts, tol, fixed); while (kept.length > most && tol < 200) kept = thin(pts, tol *= 1.6, fixed);
  const at = new Map(); let n = 0; kept.forEach((i, j) => { if (j) n += step(pts[kept[j - 1]], pts[i]); at.set(i, n); });
  return { line: kept.map(i => [+pts[i][0].toFixed(5), +pts[i][1].toFixed(5)]), at: found.map(i => (i < 0 ? null : at.get(i) * metres / (n || 1))) };
}

// Une demande à la fois, espacées de `gap` ms. Les groupes passent avant ceux qui roulent seuls, qui gardent un tour sur quatre.
export function queue(max, gap, each = gap + 400) {
  const wait = [], served = new Map(); let busy = false, running = false, held = 0, n = 0;
  const nap = ms => new Promise(r => setTimeout(r, ms));
  const sweep = () => { for (let i = wait.length; i--;) if (wait[i].still && !wait[i].still()) wait.splice(i, 1)[0].no(Object.assign(new Error('demande abandonnée'), { dropped: true })); };
  const next = async () => {
    if (busy) return; busy = true;
    while (wait.length) {
      sweep(); if (!wait.length) break;
      const rest = held - Date.now(); if (rest > 0) { await nap(Math.min(rest, 1000)); continue; } // le service demande une pause
      const alone = ++n % 4 === 0, some = wait.some(x => !!x.solo === alone), line = some ? wait.filter(x => !!x.solo === alone) : wait;
      // Parmi eux, le groupe servi il y a le plus longtemps : vingt égarés du même groupe ne font pas attendre tous les autres.
      const last = x => served.get(x.key) ?? 0, x = line.reduce((a, b) => (last(b) < last(a) ? b : a)); wait.splice(wait.indexOf(x), 1);
      if (x.key != null) served.set(x.key, n); for (const k of served.keys()) if (k !== x.key && !wait.some(y => y.key === k)) served.delete(k);
      running = true; try { x.ok(await x.f()); } catch (e) { x.no(e); } running = false;
      await nap(gap);
    }
    busy = false;
  };
  // `solo` : passe après les groupes ; `key` : son groupe ; `still` : la demande sert-elle encore ? ; `wait` : reçoit l'attente estimée, en secondes.
  const ask = (f, { solo, key, still, wait: tell } = {}) => new Promise((ok, no) => {
    if (wait.length >= max) return no(Object.assign(new Error('trop de demandes en attente'), { busy: true }));
    const groups = wait.filter(x => !x.solo).length, before = (solo ? Math.min(wait.length, (wait.length - groups + 1) * 4) : Math.ceil(groups * 4 / 3)) + running;
    wait.push({ f, solo, key, still, ok, no }); tell?.(Math.round((before * each + Math.max(0, held - Date.now())) / 1000)); next();
  });
  // Pause de toute la file, demandée par le service.
  return Object.assign(ask, { hold: ms => { held = Math.max(held, Date.now() + ms); }, held: () => held > Date.now() });
}
