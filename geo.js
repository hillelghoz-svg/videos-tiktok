// Services de cartes externes (gratuits, OpenStreetMap). Ils ne reçoivent que l'adresse
// cherchée, une zone arrondie et les deux bouts du trajet : ni prénom, ni code de groupe.
const PHOTON = process.env.PHOTON_URL ?? 'https://photon.komoot.io';
const OSRM = process.env.OSRM_URL ?? 'https://router.project-osrm.org';
const GEOPF = process.env.GEOPF_URL ?? 'https://data.geopf.fr/geocodage';
const get = async (url, ms = 8000) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: { 'user-agent': 'group-gps/0.2' } });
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
const queued = line(20, 1100), asked = line(6, 1000);
const one = v => (Array.isArray(v) ? v[0] : v);
const parse = (j, read) => {
  const seen = new Set();
  return (Array.isArray(j?.features) ? j.features : []).map(f => {
    const [lon, lat] = f?.geometry?.coordinates ?? [], { name, where } = read(f?.properties ?? {});
    return { name: String(name ?? '').slice(0, 80), where: [...new Set(where)].filter(v => v && v !== name).join(', ').slice(0, 120), lat, lon };
  }).filter(r => r.name && Number.isFinite(r.lat) && Number.isFinite(r.lon) && !seen.has(r.name + r.where) && seen.add(r.name + r.where)).slice(0, 6);
};
// Photon connaît le monde entier ; s'il ne répond pas, le géocodeur public français prend le relais.
export async function search(q, lat, lon) {
  const near = Number.isFinite(lat) && Number.isFinite(lon) ? { lat: lat.toFixed(1), lon: lon.toFixed(1) } : {};
  try {
    const l = parse(await asked(() => get(`${PHOTON}/api/?${new URLSearchParams({ q, limit: '6', lang: 'fr', ...near })}`, 3000)), a => ({ name: a.name ?? [a.housenumber, a.street].filter(Boolean).join(' '), where: [a.name && a.street, a.city ?? a.county, a.country] }));
    if (l.length) return l;
  } catch (e) { console.error('photon', e.message); }
  return parse(await get(`${GEOPF}/search?${new URLSearchParams({ q, limit: '6', index: 'address,poi', ...near })}`, 5000), a => ({ name: one(a.name) ?? one(a.toponym) ?? a.label, where: [one(a.postcode), one(a.city)] }));
}
export async function route(a, b) {
  const pt = p => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`;
  const near = Math.hypot(a.lat - b.lat, a.lon - b.lon) < 1.5; // tracé détaillé seulement pour les trajets courts
  const j = await queued(() => get(`${OSRM}/route/v1/driving/${pt(a)};${pt(b)}?overview=${near ? 'full' : 'simplified'}&geometries=geojson`));
  const r = j.routes[0];
  let line = r.geometry.coordinates;
  if (line.length > 3000) { const k = Math.ceil(line.length / 3000); line = line.filter((_, i) => i % k === 0 || i === line.length - 1); }
  return { line: line.map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)]), metres: r.distance, seconds: r.duration };
}
