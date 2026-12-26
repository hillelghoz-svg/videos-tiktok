// Services de cartes externes (gratuits, OpenStreetMap). Ils ne reçoivent que l'adresse
// cherchée, une zone arrondie et les deux bouts du trajet : ni prénom, ni code de groupe.
import { shape, queue } from './trace.js';
import { brand } from './enseignes.js';
import { near as stores } from './magasins.js';
import { inFrance } from './public/france.js';
const NOMINATIM = process.env.NOMINATIM_URL ?? 'https://nominatim.openstreetmap.org';
const OSRM = process.env.OSRM_URL ?? 'https://router.project-osrm.org';
const PHOTON = process.env.PHOTON_URL ?? 'https://photon.komoot.io';
const GEOPF = process.env.GEOPF_URL ?? 'https://data.geopf.fr/geocodage';
const get = async (url, ms = 8000) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: { 'user-agent': 'Rallypote/1.0 (+https://rallypote.com)' } });
  if (!r.ok) { r.body?.cancel().catch(() => {}); throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status, after: +r.headers.get('retry-after') || 0 }); }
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
const french = (q, near, at) => cached(`f${q.toLowerCase()}|${near?.lat}|${near?.lon}|${at ?? ''}`, async () => {
  const ask = more => quick(() => get(`${GEOPF}/search?${new URLSearchParams({ q, limit: '20', index: 'address,poi', autocomplete: '1', ...near, ...more })}`, 5000));
  const local = async () => { const c = at && await town(...at); return c ? ask({ citycode: c }) : null; };
  const [all, mine] = await Promise.all([ask(), local().catch(() => null)]);
  // Dans ma commune, le géocodeur rend toujours quelque chose (« tour eiffel » → un réservoir de Nice) : chaque mot doit y être.
  const words = plain(q).split(' ').filter(w => w.length > 2), has = p => { const t = ' ' + plain([p?.name, p?.toponym, p?.label, p?.postcode, p?.city].flat().filter(Boolean).join(' ')); return words.every(w => t.includes(' ' + w)); };
  if (Array.isArray(mine?.features)) mine.features = mine.features.filter(f => has(f?.properties));
  const l = parse({ features: [...(Array.isArray(mine?.features) ? mine.features : []), ...(Array.isArray(all?.features) ? all.features : [])] }, a => ({ name: one(a.name) ?? one(a.toponym) ?? a.label, where: [one(a.postcode), one(a.city)] }), a => a.score ?? 0);
  return l;
}).then(l => { // hors du cache : l'ordre dépend de l'endroit exact, pas du point arrondi envoyé dehors
  const from = at && { lat: +at[0], lon: +at[1] }, away = r => (from ? apart(r, from) : 0);
  const bonus = r => { const d = from ? away(r) : 999; return r.score + (d < 40 ? .2 : d < 120 ? .1 : 0) + (q.trim().includes(' ') && plain(r.name) === plain(q) ? .4 : 0); }, rank = r => Math.floor(bonus(r) * 10);
  return [...l].sort((a, b) => rank(b) - rank(a) || away(a) - away(b) || b.score - a.score);
});
// Une adresse sans nom commence par son numéro : on y joint la rue, sinon on lirait « 23 · Turin ».
const named = (r, first, rest) => String(r?.name || (/^\d+\s?\w{0,3}([-/]\d+\w?)?$/.test(first) && rest.length ? `${first} ${rest.shift()}` : first));
// Le reste du monde : Nominatim (OpenStreetMap). Interdit pour les propositions pendant la frappe.
const world = (q, near) => cached(`w${q.toLowerCase()}|${near?.lat}|${near?.lon}`, async () => {
  const box = near && { viewbox: [+near.lon - .6, +near.lat + .5, +near.lon + .6, +near.lat - .5].map(v => v.toFixed(2)).join() };
  const j = await asked(() => get(`${NOMINATIM}/search?${new URLSearchParams({ q, format: 'jsonv2', limit: '5', 'accept-language': 'fr', ...box })}`, 5000));
  return (Array.isArray(j) ? j : []).map(r => { const [first, ...rest] = String(r?.display_name ?? '').split(', '); return { name: named(r, first, rest).slice(0, 80), away: true, where: [...new Set(rest)].filter(v => !/^France métro|^\d/.test(v)).slice(-3).join(', ').slice(0, 120), lat: +r?.lat, lon: +r?.lon, score: +r?.importance || 0 }; })
    .filter(r => r.name && Number.isFinite(r.lat) && Number.isFinite(r.lon));
});
// Un besoin de route plutôt qu'une adresse : les plus proches d'ici, triés sur notre serveur. OpenStreetMap ne reçoit que le mot et la zone arrondie.
const NEEDS = [[/^(station|essence|station[ -](service|essence))$/, 'fuel', 'Station-service'], [/^parking$/, 'parking', 'Parking'], [/^pharmacie$/, 'pharmacy', 'Pharmacie'], [/^supermarche$/, 'supermarket', 'Supermarché'], [/^boulangerie$/, 'bakery', 'Boulangerie'], [/^cafe$/, 'cafe', 'Café'], [/^(restaurant|resto)$/, 'restaurant', 'Restaurant'], [/^(toilette|toilettes|wc)$/, 'toilets', 'Toilettes']];
const need = q => { const w = q.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' ').trim().replace(/^(une?|la|le|les|des|de l) +/, '').replace(/ +(la |le )?(plus )?proche$/, '').replace(/stations/, 'station').replace(/(\w{5})s$/, '$1'); return NEEDS.find(([r]) => r.test(w)); };
const around = async ([, kind, label], near, lat, lon) => {
  const ask = half => cached(`n${kind}${half}|${near.lat}|${near.lon}`, async () => {
    const box = [+near.lon - half, +near.lat + half, +near.lon + half, +near.lat - half].map(v => v.toFixed(2)).join();
    const j = await asked(() => get(`${NOMINATIM}/search?${new URLSearchParams({ q: kind, format: 'jsonv2', limit: '40', bounded: '1', viewbox: box, addressdetails: '1', 'accept-language': 'fr' })}`, 5000));
    return (Array.isArray(j) ? j : []).filter(r => r?.type === kind && ['amenity', 'shop'].includes(r.category)).map(({ name, lat, lon, address: a = {} }) => ({ name: String(name || label).slice(0, 80), where: [a.road, a.city ?? a.town ?? a.village ?? a.municipality].filter(Boolean).join(', ').slice(0, 120), lat: +lat, lon: +lon })).filter(r => Number.isFinite(r.lat) && Number.isFinite(r.lon));
  });
  let l = await ask(.1); if (l.length < 3) l = await ask(.4);
  return l.map(r => [apart(r, { lat, lon }), r]).sort((a, b) => a[0] - b[0]).slice(0, 8).map(x => x[1]);
};
// Magasins et enseignes par leur nom : Photon (OpenStreetMap), qui accepte les propositions pendant la frappe. Les plus proches d'abord.
const KINDS = new Set(['shop', 'amenity', 'tourism', 'leisure', 'office', 'craft', 'healthcare', 'historic', 'aeroway', 'railway']), TOWN = /^(city|town|country)$/, SKIP = /^(parking|parking_space|bicycle_parking|charging_station|atm|bench|waste_basket|recycling|post_box|platform|stop|tram_stop|vending_machine)$/;
const shops = (q, near, lat, lon) => cached(`p${q.toLowerCase()}|${near?.lat}|${near?.lon}`, async () => {
  const ask = () => quick(() => get(`${PHOTON}/api/?${new URLSearchParams({ q, limit: '15', lang: 'fr', ...near, ...(near && { zoom: '11', location_bias_scale: '0.1' }) })}`, 2500));
  const j = await ask();
  return parse({ features: (Array.isArray(j?.features) ? j.features : []).filter(f => TOWN.test(f?.properties?.osm_value) || (KINDS.has(f?.properties?.osm_key) && !SKIP.test(f.properties.osm_value))) }, a => ({ name: a.name, where: [[a.housenumber, a.street].filter(Boolean).join(' '), a.city ?? a.town ?? a.village, a.countrycode && a.countrycode !== 'FR' ? a.country : ''] }), a => (TOWN.test(a.osm_value) ? 1 : .5)).map(r => ({ ...r, town: r.score === 1, abroad: !inFrance(r) }));
}).then(l => (near ? l.map(r => [apart(r, { lat, lon }), r]).sort((a, b) => a[0] - b[0]).map(x => x[1]) : l));
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// Une rue ou un numéro : c'est une adresse, inutile de chercher un magasin.
const street = q => /^\d|\b(rue|avenue|av|boulevard|bd|chemin|impasse|allee|route|place|quai|cours|square)\b/.test(plain(q));
// « Orange » : la ville, ou la boutique ? Seulement pour les enseignes qui portent un nom de commune ; la ville passe alors en tête.
const TWINS = new Set(['orange', 'mercure', 'casino', 'cassis', 'aubert', 'cora', 'vence', 'gap', 'gan', 'leon', 'baccarat', 'etain', 'les vans', 'saint laurent', 'saint james', 'saint hilaire', 'seilh', 'la celle', 'patay', 'hermes', 'montblanc', 'lacoste', 'mercurey']);
const homonym = async q => TWINS.has(plain(q)) && (await french(q).catch(() => [])).some(r => plain(r.name) === plain(q) && /^\d{5}$/.test(r.where));
// `typing` : propositions pendant la frappe.
export async function search(q, lat, lon, typing) {
  // D'abord nos magasins : une enseigne reconnue ne donne que des magasins, du plus proche au plus loin, jamais une adresse qui y ressemble.
  const own = street(q) ? null : await stores(q, lat, lon, typing ? 6 : 8, async t => (await french(t).catch(() => [])).find(r => plain(r.name) === t && /^\d{5}$/.test(r.where))).catch(e => { console.error('magasins', e.message); return null; });
  const near = Number.isFinite(lat) && Number.isFinite(lon) ? { lat: lat.toFixed(1), lon: lon.toFixed(1) } : undefined, want = near && need(q);
  // Hors de France, nos magasins sont ceux d'en face : OpenStreetMap d'abord, qui connaît les deux côtés.
  if (own?.sure && own.list[0]?.proche && near && !inFrance({ lat, lon }) && (await town(lat.toFixed(2), lon.toFixed(2)).catch(() => 1)) === null) {
    const b = plain(brand(q)?.name ?? q), l = want ? (typing ? [] : await around(want, near, lat, lon).catch(() => [])) : (await shops(brand(q)?.name ?? q, near, lat, lon).catch(() => [])).filter(r => !r.town && plain(r.name).startsWith(b));
    if (l.length) return l.slice(0, typing ? 6 : 8).map(({ score, town, ...r }) => ({ ...r, proche: true }));
  }
  if (own?.sure && !(await homonym(q, lat, lon))) return own.list;
  if (want) return typing ? [] : around(want, near, lat, lon);
  const hit = brand(q), known = hit && `${hit.name} ${hit.rest}`.trim(), asks = known ?? q;
  const [f, w, s] = await Promise.allSettled([french(q, near, near && [lat.toFixed(2), lon.toFixed(2)]), typing ? [] : world(asks, near), street(q) ? [] : own ? own.list : shops(asks, near, lat, lon)]);
  // Le magasin passe devant quand son nom contient ce qui est écrit. Une enseigne reconnue (« noroto ») vaut toujours.
  const guessed = own && !own.sure && !own.list.some(r => (' ' + plain(r.name)).includes(' ' + plain(q))), wanted = plain(asks).split(' '), fits = r => { if (guessed) return true; const t = plain(`${r.name} ${r.where}`); return wanted.every(x => t.includes(x)) && plain(r.name).includes(wanted[0]); };
  const whole = r => (plain(r.name) + ' ').startsWith(plain(hit?.name ?? q) + ' ');
  let found = (s.value ?? []).filter(r => !r.town && fits(r)); found = [...found.filter(whole), ...found.filter(r => !whole(r))]; const loose = own && !own.sure ? found.filter(r => !plain(r.name).startsWith(plain(q)) && !guessed) : []; found = found.filter(r => !loose.includes(r));
  // « Norauto Cannes » alors que le magasin est dans la commune d'à côté : les plus proches de cette ville.
  const city = hit?.rest && !found.length && (f.value ?? []).find(r => plain(r.name) === plain(hit.rest));
  if (city) found = (await shops(hit.name, { lat: city.lat.toFixed(1), lon: city.lon.toFixed(1) }, city.lat, city.lon).catch(() => [])).filter(r => !r.town && plain(r.name).includes(plain(hit.name)) && apart(r, city) < 40);
  if (found.length && f.status === 'rejected') { f.status = 'fulfilled'; f.value = []; }
  if (f.status === 'rejected' && (typing || w.status === 'rejected')) throw f.reason;
  const here = f.value ?? [], away = w.value ?? [], out = [], max = typing ? 6 : 8;
  // Hors de France, ou rien de ressemblant en France : l'étranger d'abord.
  const abroad = away.length && (!here.some(r => r.score >= .5) || (near && await town(lat.toFixed(2), lon.toFixed(2)).catch(() => 1)) === null);
  const foreign = r => r.away && !/France$/.test(r.where);
  // Deux services décrivent le même lieu : une seule ligne. Deux villes voisines ont la même rue : deux lignes.
  // Une ville qui porte exactement ce nom reste en tête ; sinon les magasins, puis les adresses.
  const exact = known && plain(known) !== plain(q) ? [] : [...here, ...(s.value ?? []).filter(r => r.town)].filter(r => (r.town || /^\d{5}$/.test(r.where) || (near && !street(q) && apart(r, { lat, lon }) < 40)) && plain(r.name) === plain(q)).slice(0, 1);
  if (own?.list.length > 2) here.splice(0, here.length, ...here.filter(r => plain(r.name).includes(plain(q)))); // un vrai magasin trouvé : pas d'adresses qui y ressemblent vaguement
  for (const r of [...exact, ...found.slice(0, known ? max : 4), ...away.filter(r => (abroad && foreign(r)) || r.score > .4), ...here, ...loose, ...away]) if (!out.some(o => o === r || apart(o, r) < .15 || (o.name === r.name && apart(o, r) < 5 && (o.away || r.away || o.where === r.where)))) out.push(r);
  // « Disneyland » depuis Nice : pas Amsterdam ni la Californie tant qu'un lieu de France porte ce nom.
  const asked = plain(q).split(' '), says = r => { const t = ' ' + plain(`${r.name} ${r.where}`); return asked.every(x => t.includes(' ' + x)); }, abroadFar = r => !!(foreign(r) || r.abroad) && !(near && apart(r, { lat, lon }) < 150);
  if (out.some(r => !abroadFar(r) && says(r)) && inFrance({ lat, lon })) out.sort((a, b) => abroadFar(a) - abroadFar(b));
  let room = max - Math.min(3, out.filter(foreign).length); // trois places gardées hors de France
  return out.filter(r => foreign(r) || room-- > 0).slice(0, max).map(({ score, away, town, abroad, ...r }) => r);
}
// Virages à annoncer : [sorte, mètres depuis le départ, rue]. Les simples changements de nom de rue sont ignorés.
// `places`, si on le donne, reçoit l'endroit de chaque virage gardé.
// Bretelle ou fourche : ce qu'on lit sur le panneau (« Sortie 50, Nice-centre, Nice-ouest »). Le numéro seulement quand on sort.
const sign = (s, type) => {
  const [a, b] = /^(fork|off ramp|on ramp)$/.test(type) && s.destinations ? String(s.destinations).split(': ') : [], to = (b ?? a)?.split(', ').slice(0, 2).join(', ');
  return [type === 'off ramp' && s.exits && `Sortie ${String(s.exits).split(';')[0]}`, b && a, to || s.name || s.ref].filter(Boolean).join(', ').slice(0, 60);
};
// Les voies peintes au sol avant un virage : [flèche, bonne ou pas], de gauche à droite. Gardées seulement si tout concorde :
// les bonnes se touchent, vont jusqu'au bord du côté où l'on tourne, et une au moins est mauvaise. Dans le doute, rien.
const ARROWS = { left: 'g', 'sharp left': 'g', 'slight left': 'lg', right: 'd', 'sharp right': 'd', 'slight right': 'ld' };
export function lanes(list, k) {
  if (!/^l?[dg]$/.test(k) || !Array.isArray(list) || list.length < 2 || list.length > 7) return null;
  const right = /d$/.test(k), l = list.map(x => { const all = (Array.isArray(x?.indications) ? x.indications : []).map(i => ARROWS[i] ?? (i === 'uturn' ? 'u' : 's')), ok = x?.valid === true, mine = all.find(a => a.endsWith(k.at(-1))); return [(ok ? mine : all.find(a => a !== mine)) ?? all[0] ?? 's', ok ? 1 : 0]; });
  const good = l.filter(x => x[1]), side = right ? [...l].reverse() : l, run = side.findIndex(x => !x[1]);
  if (run < 1 || run !== good.length) return null; // aucune mauvaise, trou au milieu, ou pas du bon côté
  return good.every(([a]) => a.endsWith(k.at(-1)) || (k[0] === 'l' && a === 's')) ? l : null;
}
export function turns(legs, places) {
  const out = []; let at = 0;
  for (const s of legs?.[0]?.steps ?? []) {
    const { type, modifier: m = '', exit } = s.maneuver ?? {}, side = /right/.test(m) ? 'd' : /left/.test(m) ? 'g' : '';
    const k = /^(roundabout|rotary)$/.test(type) ? 'r' + Math.max(1, Math.min(8, exit || 1)) : type === 'arrive' ? 'fin' : m === 'uturn' ? 'u' : !side || /^(depart|exit|merge|new name|notification)/.test(type ?? '') ? null : /^(fork|off ramp|on ramp)$/.test(type) || /slight/.test(m) ? 'l' + side : side;
    const ring = k?.[0] === 'r' && s.distance > 0 ? Math.round(s.distance) : 0, ways = k && lanes(s.intersections?.[0]?.lanes, k);
    if (k) { out.push([k, Math.round(at), sign(s, type), ...(ring || ways ? [ring] : []), ...(ways ? [ways] : [])]); places?.push(s.maneuver.location); }
    at += s.distance || 0;
  }
  return out.slice(0, 400);
}
// L'autoroute va plus vite que la ville : temps écoulé à une quarantaine d'endroits, pour une heure d'arrivée juste. [mètres, secondes]
export function pace(legs, len) {
  const out = [], gap = Math.max(500, len / 40); let at = 0, t = 0;
  for (const s of legs?.[0]?.steps ?? []) { at += s.distance || 0; t += s.duration || 0; if (at - (out.at(-1)?.[0] ?? 0) >= gap && len - at > 100) out.push([Math.round(at), Math.round(t)]); }
  return out;
}
// OSRM muet ou qui refuse : toute la file s'arrête un moment au lieu d'insister (30 s, 60 s, puis 2 min, ou ce qu'il demande).
let sick = 0, misses = 0;
const hurt = e => {
  if (/trop grande/.test(e.message)) return;
  if (e.status === 429 || e.status === 503) misses = 3; else if (e.status && e.status < 500) return; // il a répondu : la demande était mauvaise, pas le service
  else if (++misses < 3) return;
  queued.hold(Math.max(5, Math.min(300, e.after || 30 * 2 ** Math.min(sick, 2))) * 1000); sick++;
};
const SPARE = process.env.SECOURS_URL ?? 'https://data.geopf.fr/navigation/itineraire', spare = queue(60, 1100);
// Secours, en France seulement : le service public de l'IGN. Il ne connaît pas les ronds-points et se trompe de consigne à cet endroit :
// on n'en garde que le tracé, la durée et l'arrivée. Un tracé sans virages vaut mieux que rien, ou que des virages faux.
async function rescue(from, to, opts) {
  let p; const pt = p => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`;
  const j = await spare(() => { p = now(from); return get(`${SPARE}?${new URLSearchParams({ resource: 'bdtopo-osrm', profile: 'car', optimization: 'fastest', start: pt(p), end: pt(now(to)), crs: 'EPSG:4326', geometryFormat: 'geojson', getSteps: 'true', getBbox: 'false', timeUnit: 'second', distanceUnit: 'meter' })}`, 7000); }, { ...opts, wait: null });
  const l = j?.geometry?.coordinates, steps = j?.portions?.[0]?.steps, near = ([lon, lat], q) => apart({ lat, lon }, q);
  if (!Array.isArray(l) || l.length < 2 || !(j.distance > 0) || !(j.duration > 0)) throw new Error('secours : réponse illisible');
  // Hors de ses routes, il part de la plus proche qu'il connaît, parfois à des kilomètres.
  if (near(l[0], p) > .5 || near(l.at(-1), now(to)) > 1.5) throw new Error('secours : trop loin de ses routes');
  // Il ne reçoit pas mon sens : sur voie rapide, un tracé parti sur la chaussée d'en face est pire que l'ancien.
  if (p.speed > 17 && p.heading != null) { const q = l.find(c => near(c, p) > .1) ?? l.at(-1), g = Math.atan2((q[0] - p.lon) * Math.cos(p.lat * Math.PI / 180), q[1] - p.lat) * 180 / Math.PI; if (Math.abs((g - p.heading + 540) % 360 - 180) > 100) throw new Error('secours : dans l’autre sens'); }
  const { line } = shape(l, [], j.distance);
  return { line, metres: j.distance, seconds: j.duration, pace: pace([{ steps: Array.isArray(steps) ? steps : [] }], j.distance), steps: [['fin', Math.round(j.distance), '']], secours: true };
}
const now = f => { const p = f(); if (!p) throw Object.assign(new Error('demande abandonnée'), { dropped: true }); return p; };
// `opts` : voir `queue` (trace.js). `secours: false` : OSRM ou rien. `from` et `to` relisent les deux bouts au moment où la demande
// part : la voiture roule pendant l'attente, un tracé parti de l'ancien endroit serait déjà faux.
export async function route(start, end, { secours = true, from = () => start, to = () => end, ...opts } = {}) {
  const pt = p => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`;
  // En roulant, on donne le cap : sinon le trajet peut partir dans mon dos. Sans rayon, un cap faux ferait partir d'une autre route.
  const load = (view, o, aim) => queued(async () => {
    const p = now(from), way = aim && p.speed > 5 && p.heading != null ? `&bearings=${Math.round(p.heading) % 360},45;&radiuses=60;unlimited` : '';
    try { const j = await get(`${OSRM}/route/v1/driving/${pt(p)};${pt(now(to))}?overview=${view}&geometries=geojson&steps=true${way}`, 8000); sick = misses = 0; return j; } catch (e) { if (!e.dropped) hurt(e); throw e; }
  }, o);
  const help = secours && SPARE && inFrance(start) && inFrance(end), aid = () => rescue(from, to, opts).catch(e => { if (e.dropped) throw e; console.error('itinéraire', e.message); return null; });
  let r = help && queued.held() && await aid(); if (r) return r;
  let j; try { j = await load('full', opts, true); } catch (e) {
    if (e.busy || e.dropped) throw e;
    // Un raté du service : le secours d'abord, puis un second essai (inutile s'il vient de demander une pause). Réponse énorme (milliers de km) : tracé simplifié.
    const big = /trop grande/.test(e.message), refused = e.status >= 400 && e.status < 500 && e.status !== 429;
    r = help && !big && !refused && await aid(); if (r) return r; if (queued.held()) throw e;
    if (!help || big || refused) await new Promise(r => setTimeout(r, 1200)); j = await load(big ? 'simplified' : 'full', { ...opts, solo: false, wait: null });
  }
  const best = j.routes[0], places = [], steps = turns(best.legs, places), { line, at } = shape(best.geometry.coordinates, places, best.distance);
  return { line, metres: best.distance, seconds: best.duration, pace: pace(best.legs, best.distance), steps: steps.map(([k, d, name, ring, lanes], i) => [k, Math.round(at[i] ?? d), name, ...(ring || lanes ? [ring || 0] : []), ...(lanes ? [lanes] : [])]) };
}
