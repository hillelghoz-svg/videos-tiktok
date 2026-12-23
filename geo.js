// Services de cartes externes (gratuits, OpenStreetMap). Ils ne reçoivent que l'adresse
// cherchée, une zone arrondie et les deux bouts du trajet : ni prénom, ni code de groupe.
const PHOTON = process.env.PHOTON_URL ?? 'https://photon.komoot.io';
const OSRM = process.env.OSRM_URL ?? 'https://router.project-osrm.org';
const get = async url => {
  const r = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'group-gps/0.2' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};
export async function search(q, lat, lon) {
  const p = new URLSearchParams({ q, limit: '6', lang: 'fr' });
  if (Number.isFinite(lat) && Number.isFinite(lon)) { p.set('lat', lat.toFixed(1)); p.set('lon', lon.toFixed(1)); }
  const seen = new Set();
  return (await get(`${PHOTON}/api/?${p}`)).features.map(({ geometry: { coordinates: [x, y] }, properties: a }) => {
    const name = a.name ?? [a.housenumber, a.street].filter(Boolean).join(' ');
    return { name, where: [...new Set([a.name && a.street, a.city ?? a.county, a.country])].filter(v => v && v !== name).join(', '), lat: y, lon: x };
  }).filter(r => r.name && !seen.has(r.name + r.where) && seen.add(r.name + r.where));
}
export async function route(a, b) {
  const pt = p => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`;
  const near = Math.hypot(a.lat - b.lat, a.lon - b.lon) < 1.5; // tracé détaillé seulement pour les trajets courts
  const j = await get(`${OSRM}/route/v1/driving/${pt(a)};${pt(b)}?overview=${near ? 'full' : 'simplified'}&geometries=geojson`);
  const r = j.routes[0];
  let line = r.geometry.coordinates;
  if (line.length > 3000) { const k = Math.ceil(line.length / 3000); line = line.filter((_, i) => i % k === 0 || i === line.length - 1); }
  return { line: line.map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)]), metres: r.distance, seconds: r.duration };
}
