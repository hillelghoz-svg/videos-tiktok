// Services de cartes externes (gratuits, OpenStreetMap). Ils ne reçoivent que l'adresse
// cherchée, une zone arrondie et les deux bouts du trajet : ni prénom, ni code de groupe.
import { shape, queue } from './trace.js';
const NOMINATIM = process.env.NOMINATIM_URL ?? 'https://nominatim.openstreetmap.org';
const OSRM = process.env.OSRM_URL ?? 'https://router.project-osrm.org';
const GEOPF = process.env.GEOPF_URL ?? 'https://data.geopf.fr/geocodage';
const get = async (url, ms = 8000) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: { 'user-agent': 'group-gps/0.3' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  // Réponse limitée à 3 Mo, pour ne pas saturer la mémoire du serveur.
  const parts = []; let n = 0;
  for await (const c of r.body) { if ((n += c.length) > 3e6) throw new Error('réponse trop grande'); parts.push(c); }
  return JSON.parse(Buffer.concat(parts).toString());
};
// Les serveurs publics demandent de rester discret : une demande à la fois, une par seconde au plus.
const line = (max, gap) => {
  let turn = Promise.resolve(), n = 0;
  return f => {
    if (n >= max) return Promise.reject(new Error('trop de demandes en attente'));
    n++;
    const p = turn.then(f);
    turn = p.catch(() => {}).then(() => { n--; return new Promise(r => setTimeout(r, gap)); });
    return p;
  };
};
const queued = queue(300, 1100), asked = line(8, 1100), quick = f => (busy >= 30 ? Promise.reject(new Error('trop de demandes en attente')) : (busy++, f().finally(() => { busy--; })));
let busy = 0;
const one = v => (Array.isArray(v) ? v[0] : v);
const parse = (j, read, note) => {
  const seen = new Set();
  return (Array.isArray(j?.features) ? j.features : []).map(f => {
    const [lon, lat] = f?.geometry?.coordinates ?? [], { name, where } = read(f?.properties ?? {});
    return { name: String(name ?? '').slice(0, 80), where: [...new Set(where)].filter(v => v && v !== name).join(' ').slice(0, 120), lat, lon, score: note(f?.properties ?? {}) };
  }).filter(r => r.name && Number.isFinite(r.lat) && Number.isFinite(r.lon) && !seen.has(r.name + r.where) && seen.add(r.name + r.where));
};
// Réponses récentes gardées dix minutes : moins de demandes, et des propositions plus rapides.
const memo = new Map();
const cached = async (key, f) => {
  const had = memo.get(key);
  if (had && had.until > Date.now()) return had.list;
  const list = await f();
  memo.delete(key); memo.set(key, { list, until: Date.now() + 600_000 });
  if (memo.size > 500) memo.delete(memo.keys().next().value);
  return list;
};
const apart = (a, b) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180)) * 111;
// Commune où l'on se trouve (point arrondi à 1 km) : le géocodeur ne met pas assez en avant ce qui est tout près.
const town = (lat, lon) => cached(`t${lat}|${lon}`, async () => { const j = await quick(() => get(`${GEOPF}/reverse?lat=${lat}&lon=${lon}&index=address&limit=1`, 3000)); return j?.features?.[0]?.properties?.citycode ?? null; });
// France : géocodeur public (IGN et Base adresse nationale). À note égale, le plus proche d'abord.
const french = (q, near, at) => cached(`f${q.toLowerCase()}|${near?.lat}|${near?.lon}`, async () => {
  const ask = more => quick(() => get(`${GEOPF}/search?${new URLSearchParams({ q, limit: '20', index: 'address,poi', autocomplete: '1', ...near, ...more })}`, 5000));
  const local = async () => { const c = at && await town(...at); return c ? ask({ citycode: c }) : null; };
  const [all, mine] = await Promise.all([ask(), local().catch(() => null)]);
  const l = parse({ features: [...(Array.isArray(mine?.features) ? mine.features : []), ...(Array.isArray(all?.features) ? all.features : [])] }, a => ({ name: one(a.name) ?? one(a.toponym) ?? a.label, where: [one(a.postcode), one(a.city)] }), a => a.score ?? 0);
  const bonus = r => { const d = near ? apart(r, { lat: +near.lat, lon: +near.lon }) : 999; return r.score + (d < 40 ? .2 : d < 120 ? .1 : 0); };
  return l.sort((a, b) => bonus(b) - bonus(a));
});
// Le reste du monde : Nominatim (OpenStreetMap). Interdit pour les propositions pendant la frappe.
const world = (q, near) => cached(`w${q.toLowerCase()}|${near?.lat}|${near?.lon}`, async () => {
  const box = near && { viewbox: [+near.lon - .6, +near.lat + .5, +near.lon + .6, +near.lat - .5].map(v => v.toFixed(2)).join() };
  const j = await asked(() => get(`${NOMINATIM}/search?${new URLSearchParams({ q, format: 'jsonv2', limit: '5', 'accept-language': 'fr', ...box })}`, 5000));
  return (Array.isArray(j) ? j : []).map(r => { const [first, ...rest] = String(r?.display_name ?? '').split(', '); return { name: String(r?.name || first).slice(0, 80), where: [...new Set(rest)].filter(v => !/^France métro|^\d/.test(v)).slice(-3).join(', ').slice(0, 120), lat: +r?.lat, lon: +r?.lon, score: +r?.importance || 0 }; })
    .filter(r => r.name && Number.isFinite(r.lat) && Number.isFinite(r.lon));
});
// `typing` : propositions pendant la frappe, en France seulement.
export async function search(q, lat, lon, typing) {
  const near = Number.isFinite(lat) && Number.isFinite(lon) ? { lat: lat.toFixed(1), lon: lon.toFixed(1) } : undefined;
  const [f, w] = await Promise.allSettled([french(q, near, near && [lat.toFixed(2), lon.toFixed(2)]), typing ? [] : world(q, near)]);
  if (f.status === 'rejected' && (typing || w.status === 'rejected')) throw f.reason;
  const here = f.value ?? [], away = w.value ?? [], out = [];
  for (const r of [...away.filter(r => r.score > .4), ...here, ...away]) if (!out.some(o => o === r || apart(o, r) < .15 || (o.name === r.name && apart(o, r) < 5))) out.push(r);
  return out.slice(0, typing ? 6 : 8).map(({ score, ...r }) => r);
}
// Virages à annoncer : [sorte, mètres depuis le départ, rue]. Les simples changements de nom de rue sont ignorés.
// `places`, si on le donne, reçoit l'endroit de chaque virage gardé.
export function turns(legs, places) {
  const out = []; let at = 0;
  for (const s of legs?.[0]?.steps ?? []) {
    const { type, modifier: m = '', exit } = s.maneuver ?? {}, side = /right/.test(m) ? 'd' : /left/.test(m) ? 'g' : '';
    const k = /^(roundabout|rotary)$/.test(type) ? 'r' + Math.max(1, Math.min(8, exit || 1)) : type === 'arrive' ? 'fin' : m === 'uturn' ? 'u' : !side || /^(depart|exit|merge|new name|notification)/.test(type ?? '') ? null : /^(fork|off ramp|on ramp)$/.test(type) || /slight/.test(m) ? 'l' + side : side;
    if (k) { out.push([k, Math.round(at), String(s.name || s.ref || '').slice(0, 60)]); places?.push(s.maneuver.location); }
    at += s.distance || 0;
  }
  return out.slice(0, 400);
}
// `opts` : voir `queue` (trace.js).
export async function route(a, b, opts) {
  const pt = p => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`;
  const load = (view, o) => queued(() => get(`${OSRM}/route/v1/driving/${pt(a)};${pt(b)}?overview=${view}&geometries=geojson&steps=true`, 15_000), o);
  // Le service public a parfois un raté : un second essai suffit le plus souvent. Réponse énorme (milliers de km) : tracé simplifié.
  let j; try { j = await load('full', opts); } catch (e) { if (e.busy || e.dropped) throw e; await new Promise(r => setTimeout(r, 1200)); j = await load(/trop grande/.test(e.message) ? 'simplified' : 'full', { ...opts, solo: false, wait: null }); }
  const r = j.routes[0], places = [], steps = turns(r.legs, places), { line, at } = shape(r.geometry.coordinates, places, r.distance);
  return { line, metres: r.distance, seconds: r.duration, steps: steps.map(([k, d, name], i) => [k, Math.round(at[i] ?? d), name]) };
}
