// Images à partager, dessinées sur ce téléphone : « Notre année » et la carte d'invitation. Jamais de vitesse, jamais d'adresse.
import { km as far } from './logic.js';
import { outline, publicTitle, ROUTE_BOX, sheet, trimmed } from './trip.js';
const $ = id => document.getElementById(id), W = 1080, MIN = 1000, SHOWN = 12, FULL = 50; // FULL : le téléphone garde 50 virées de chaque sorte
const km = m => far(m).replace(/^(\d+)(\d{3}) /, '$1\u00a0$2 '), s = n => (n > 1 ? 's' : ''), low = t => t[0].toLowerCase() + t.slice(1), month = d => d.toLocaleDateString('fr-FR', { month: 'long' }), since = m => (/^[ao]/.test(m) ? 'D’' : 'De ') + m; // d'avril, d'août, d'octobre

/* Notre année. Les virées à plusieurs d'abord ; qui roule toujours seul a quand même la sienne. Rien roulé cette année : rien à montrer. */
export function yearly(trips, now = Date.now()) {
  const n = new Date(now), real = trips.filter(t => !t.demo && t.m >= MIN && t.pts.length > 1), during = y => real.filter(t => new Date(t.start).getFullYear() === y);
  const last = n.getMonth() === 0 && during(n.getFullYear() - 1), all = last?.length ? last : during(n.getFullYear()); if (!all.length) return null; // en janvier, c'est l'année finie qui se raconte
  const year = new Date(all[0].start).getFullYear(), group = all.filter(t => t.friends.length), together = group.length > 0, list = (together ? group : all).sort((a, b) => a.start - b.start);
  // Un ami qui a changé de prénom reste une seule personne ; sans compte, le prénom suffit.
  const names = new Map(), pals = new Map(); for (const t of list) for (const [id, name] of Object.entries(t.ids ?? {})) names.set(id, name);
  for (const t of list) { const ids = Object.entries(t.ids ?? {}), known = new Set(ids.map(e => e[1])); for (const p of new Set([...ids.map(([id]) => names.get(id)), ...t.friends.filter(f => !known.has(f))])) pals.set(p, (pals.get(p) ?? 0) + 1); }
  const friends = [...pals].sort((a, b) => b[1] - a[1]), m = list.reduce((a, t) => a + t.m, 0), longest = list.reduce((a, t) => (t.m > a.m ? t : a)), title = `${together ? 'Notre' : 'Mon'} année ${year}`, what = together ? 'virée' : 'trajet', capped = trips.filter(t => !!t.friends.length === together).length >= FULL;
  return { year, together, title, list, m, friends, longest, stops: list.reduce((a, t) => a + t.stops, 0),
    alt: `${title} : ${list.length} ${what}${s(list.length)}, ${km(m)}${friends.length ? `, avec ${friends.slice(0, 3).map(f => f[0]).join(', ')}` : ''}.`,
    note: `Calculé sur ton téléphone${capped ? `, qui garde ${together ? 'tes 50 dernières virées à plusieurs' : 'tes 50 derniers trajets'}` : ''}. Les départs, les arrivées et les adresses n’y sont pas.` };
}
// Une case par virée, douze au plus : les plus longues, dans l'ordre de l'année. La dernière rangée est centrée.
export function cells(n) {
  if (n < 2) return n ? [ROUTE_BOX] : [];
  const w = 960, h = 830, cols = n === 2 ? 1 : Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols), cw = w / cols, ch = h / rows;
  return Array.from({ length: n }, (_, i) => { const r = Math.floor(i / cols), k = r === rows - 1 ? n - r * cols : cols; return { x: W / 2 + (i % cols - (k - 1) / 2) * cw, y: 90 + (r + .5) * ch, w: cw * .68, h: ch * .66 }; });
}
const COLORS = ['#ff3d6e', '#ff8f3f', '#ffc94d', '#56ccff'];
const pic = async src => { const i = new Image(); i.src = src; await i.decode().catch(() => {}); return i.naturalWidth ? i : null; };
const cover = (x, i, h, at = .5) => { if (!i) return; const k = Math.max(W / i.naturalWidth, h / i.naturalHeight); x.drawImage(i, (W - i.naturalWidth * k) / 2, (h - i.naturalHeight * k) * at, i.naturalWidth * k, i.naturalHeight * k); };
function foot(x, name, y) { if (name) x.drawImage(name, 70, y, 278, 86); x.save(); x.textAlign = 'right'; x.fillStyle = '#e6e9f6'; x.font = '600 40px Lexend, sans-serif'; x.fillText('rallypote.com', W - 80, y + 58); x.restore(); }
const out = (c, type) => new Promise(r => c.toBlob(r, type, .9));

export async function yearPoster(y) {
  const { c, x, grad, line } = await sheet(W, 1920), [back, name] = await Promise.all(['img/decor.webp?v=1', 'img/nom.webp?v=1'].map(pic));
  x.save(); x.beginPath(); [[0, 0], [W, 0], [W, 1010], [0, 1130]].forEach(p => x.lineTo(...p)); x.clip(); cover(x, back, 1130);
  x.fillStyle = grad(0, 1130, '#0d1022bb', '#0d102277', '#0d1022dd'); x.fillRect(0, 0, W, 1130); x.lineJoin = x.lineCap = 'round';
  const drawn = [...y.list].sort((a, b) => b.m - a.m).slice(0, SHOWN).sort((a, b) => a.start - b.start), box = cells(drawn.length), fat = Math.max(.42, Math.min(1, box[0].w / 700));
  drawn.forEach((t, i) => { const Q = outline(trimmed(t.pts, 500), box[i]); if (Q.length > 1) for (const [lw, col] of [[34, '#ffffff'], [20, COLORS[i % 4]]]) { x.beginPath(); Q.forEach(p => x.lineTo(...p)); x.lineWidth = lw * fat; x.strokeStyle = col; x.stroke(); } });
  x.restore();
  const n = y.list.length, from = new Date(y.list[0].start), to = new Date(y.list.at(-1).start), a = month(from), b = month(to);
  line(y.title, 1270, 112, '#fff');
  line(n === 1 ? `Le ${from.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}` : a === b ? `En ${a}` : `${since(a)} à ${b}`, 1332, 38, '#b6bdd6', 'fin');
  [[String(n), (y.together ? 'virée' : 'trajet') + s(n)], [km(y.m), y.together ? 'ensemble' : 'de route'], y.together ? [String(y.friends.length), `ami${s(y.friends.length)}`] : [String(y.stops), `pause${s(y.stops)}`]].forEach(([v, l], i) => {
    x.save(); x.translate([0, 270, 700][i], 0); line(v, 1490, 88, '#ffc94d', 'gras', [240, 400, 220][i]); line(l, 1542, 38, '#fff', 'fin', [240, 400, 220][i]); x.restore();
  });
  const bar = x.createLinearGradient(80, 0, W - 80, 0); bar.addColorStop(0, '#ff4d6d'); bar.addColorStop(1, '#ff8f3f'); x.fillStyle = bar; x.fillRect(80, 1590, W - 160, 8);
  const [best, next] = y.friends, long = n > 1 && `La plus longue : ${km(y.longest.m)}, ${low(publicTitle(y.longest)).replace(/^virée du/, 'le')}`;
  if (best && best[1] > 1 && best[1] > (next?.[1] ?? 0)) line(`Surtout avec ${best[0]} : ${best[1]} virées`, 1680, 46, '#fff', 'fin');
  else if (best) { let k = y.friends.length; const l = () => `Avec ${y.friends.slice(0, k).map(f => f[0]).join(', ')}${k < y.friends.length ? ` et ${y.friends.length - k} autre${s(y.friends.length - k)}` : ''}`; x.font = '600 46px Lexend, sans-serif'; while (k > 1 && x.measureText(l()).width > W - 160) k--; line(l(), 1680, 46, '#fff', 'fin'); }
  if (long) line(long, best ? 1750 : 1680, 46, '#ffc94d', 'fin');
  foot(x, name, 1794); return out(c, 'image/png');
}

/* Carte d'invitation d'une sortie : quoi, quand, qui. Le lieu reste derrière le lien. */
export async function invitation({ title, at, host }) {
  const H = 1350, { c, x, grad, line } = await sheet(W, H), [back, name] = await Promise.all(['img/decor.webp?v=1', 'img/nom.webp?v=1'].map(pic)), d = new Date(at);
  cover(x, back, H, .3); x.fillStyle = grad(0, H, '#0d102244', '#0d102233', '#0d1022dd', '#0d1022'); x.fillRect(0, 0, W, H);
  const wrap = px => { x.font = `800 ${px}px Lexend, sans-serif`; const r = []; for (const w of title.replace(/ ([!?:;])/g, '\u00a0$1').split(' ')) r.length && x.measureText(`${r.at(-1)} ${w}`).width <= W - 160 ? r.push(`${r.pop()} ${w}`) : r.push(w); return r; };
  let size = 104, rows = wrap(size); if (rows.length > 2) rows = wrap(size = 84); const y = 985 - (rows.length - 1) * size * 1.08; if (host) line(`${host} t’invite`, y - size - 14, 46, '#fff', 'fin'); rows.forEach((r, i) => line(r, y + i * size * 1.08, size, '#fff'));
  const day = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); line(`${day[0].toUpperCase()}${day.slice(1)}, ${d.getHours()} h${d.getMinutes() ? ' ' + String(d.getMinutes()).padStart(2, '0') : ''}`, 1085, 60, '#ffc94d');
  const bar = x.createLinearGradient(80, 0, W - 80, 0); bar.addColorStop(0, '#ff4d6d'); bar.addColorStop(1, '#ff8f3f'); x.fillStyle = bar; x.fillRect(80, 1130, W - 160, 8);
  foot(x, name, 1206); return out(c, 'image/jpeg');
}

/* La fiche qui montre l'image avant de l'envoyer */
let turn = 0;
export async function openSouvenir({ title, alt, note, name, make, send = 'Partager l’affiche', text, link }) {
  const n = ++turn, i = $('souvenirPic'), b = $('souvenirSend'); $('souvenirT').textContent = title; $('souvenirNote').textContent = note; i.alt = alt; i.removeAttribute('src'); b.textContent = send; b.disabled = true; b.onclick = null; if (!$('souvenir').open) $('souvenir').showModal();
  let p; try { p = await make(); } catch (e) { console.error(e); } if (n !== turn) return; if (!p) return void ($('souvenirNote').textContent = 'L’image n’a pas pu être dessinée. Réessaie.');
  const r = new FileReader(); r.onload = () => { if (n === turn) { i.src = r.result; b.disabled = false; } }; r.readAsDataURL(p);
  // Beaucoup de messageries, et l'application Android, ne gardent que l'image : le lien est aussi copié, prêt à coller dessous. Sans attendre, sinon l'iPhone refuse le partage.
  b.onclick = () => { if (link) navigator.clipboard?.writeText(text).then(() => { $('souvenirNote').textContent = 'Le lien est copié : colle-le sous l’image s’il n’y est pas.'; }, () => { $('souvenirNote').textContent = link; }); sendPicture(p, name, b, send, text); };
}
export async function sendPicture(picture, name, b, was, text) {
  const f = new File([picture], name, { type: picture.type }), done = t => { b.textContent = t; setTimeout(() => { b.textContent = was; }, 2500); }, all = { files: [f], ...(text && { text }) };
  try {
    if (navigator.canShare?.(all)) return await navigator.share(all);
  } catch (e) { if (e.name === 'AbortError') return; }
  if (window.claude?.use) {
    try { const d = await window.claude.use('downloads'); if (d) { await d.save({ filename: name, data: picture }); return done('Enregistrée'); } } catch { return; }
    return done("Appuie longuement sur l'affiche pour l'enregistrer");
  }
  const a = document.createElement('a'), url = URL.createObjectURL(picture); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); done('Enregistrée');
}
