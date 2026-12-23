/* global maplibregl */
import { icon } from './icons.js';
// Carte : fond, voitures, caméra.
const ROAD = { 3: ['#ffb347', 3], 2: ['#d9cfe6', 2.4], 1: ['#8d84a3', 1.6], 0: ['#4d4763', 1] };
const width = (w, k = 1) => ['interpolate', ['exponential', 1.6], ['zoom'], 10, w * .5 * k, 14, w * 1.7 * k, 17, w * 7 * k];
const PLACES = [['Nice', 7.2684, 43.7009], ['Villefranche-sur-Mer', 7.3085, 43.7062], ['Saint-Jean-Cap-Ferrat', 7.3327, 43.69], ['Beaulieu-sur-Mer', 7.3315, 43.7098], ['Èze', 7.3621, 43.7289], ['La Turbie', 7.4011, 43.7453], ["Cap-d'Ail", 7.3969, 43.7255], ['Monaco', 7.4246, 43.7385], ['La Trinité', 7.3134, 43.7431]];

const empty = { type: 'FeatureCollection', features: [] };
const overlays = { r: { type: 'geojson', data: empty }, zones: { type: 'geojson', data: empty } };
const overlayLayers = [
  { id: 'glow', type: 'line', source: 'r', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#0c0a12', 'line-width': width(4.6) } },
  { id: 'route', type: 'line', source: 'r', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ff4f9e', 'line-width': width(2.6) } },
  { id: 'zone', type: 'fill', source: 'zones', paint: { 'fill-color': '#ffd23f', 'fill-opacity': .16 } },
  { id: 'zoneEdge', type: 'line', source: 'zones', paint: { 'line-color': '#ffd23f', 'line-width': 2.5, 'line-dasharray': [2, 1.500] } },
];
const TOP = { // véhicules vus de dessus
  auto: '<path d="M27 8c7 0 9 6 9 12v18c0 5-3 7-9 7s-9-2-9-7V20c0-6 2-12 9-12z"/><path class="g" d="M20 23c4-3 10-3 14 0l-1.500 6h-11zM21.500 38h11l1-4.500h-13z"/>',
  van: '<path d="M20 7h14q3 0 3 3v34q0 3-3 3H20q-3 0-3-3V10q0-3 3-3z"/><path class="g" d="M20 12h14v6H20z"/>',
  moto: '<path d="M27 5q3 0 3 5v5h7v3h-6l1 10-2 8v8q0 4-3 4t-3-4v-8l-2-8 1-10h-6v-3h7v-5q0-5 3-5z"/><circle class="g" cx="27" cy="27" r="4.500"/>',
  scoot: '<path d="M27 8q3 0 3 5l7 1v3l-6 1v6l3 3v13q0 5-7 5t-7-5V27l3-3v-6l-6-1v-3l7-1q0-5 3-5z"/><circle class="g" cx="27" cy="30" r="4.500"/>',
};

// Démo : routes locales. Vrai groupe : tuiles OpenFreeMap, le monde entier, sans clé.
const demoStyle = () => ({
  version: 8,
  sources: { z: { type: 'geojson', data: new URL('data/zone.json', location.href).href }, ...overlays },
  layers: [
    { id: 'bg', type: 'background', paint: { 'background-color': '#2a2538' } },
    { id: 'green', type: 'fill', source: 'z', filter: ['==', ['get', 'k'], 'green'], paint: { 'fill-color': '#24493f' } },
    { id: 'sea', type: 'fill', source: 'z', filter: ['==', ['get', 'k'], 'sea'], paint: { 'fill-color': '#11708a' } },
    { id: 'coast', type: 'line', source: 'z', filter: ['==', ['get', 'k'], 'sea'], paint: { 'line-color': '#8ff0d0', 'line-width': 1.5 } },
    ...[0, 1, 2, 3].map(r => ({ id: 'r' + r, type: 'line', source: 'z', minzoom: r ? 0 : 12.5, filter: ['all', ['==', ['get', 'k'], 'road'], ['==', ['get', 'r'], r]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ROAD[r][0], 'line-width': width(ROAD[r][1]) } })),
    ...overlayLayers,
  ],
});
const worldStyle = () => {
  const road = (id, cls, r) => ({ id, type: 'line', source: 'o', 'source-layer': 'transportation', minzoom: r ? 5 : 12.5, filter: ['match', ['get', 'class'], cls, true, false], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ROAD[r][0], 'line-width': width(ROAD[r][1]) } });
  const text = { 'text-color': '#ffffff', 'text-halo-color': '#0c0a12', 'text-halo-width': 1.5 };
  return {
    version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: { o: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' }, ...overlays },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#2a2538' } },
      { id: 'green', type: 'fill', source: 'o', 'source-layer': 'landcover', filter: ['match', ['get', 'class'], ['wood', 'grass'], true, false], paint: { 'fill-color': '#24493f' } },
      { id: 'water', type: 'fill', source: 'o', 'source-layer': 'water', paint: { 'fill-color': '#11708a' } },
      road('r0', ['minor', 'service'], 0), road('r1', ['tertiary'], 1), road('r2', ['primary', 'secondary'], 2), road('r3', ['motorway', 'trunk'], 3),
      { id: 'names', type: 'symbol', source: 'o', 'source-layer': 'transportation_name', minzoom: 14, layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 13 }, paint: text },
      ...overlayLayers,
      { id: 'places', type: 'symbol', source: 'o', 'source-layer': 'place', filter: ['match', ['get', 'class'], ['city', 'town', 'village'], true, false], layout: { 'text-field': ['coalesce', ['get', 'name:fr'], ['get', 'name']], 'text-font': ['Noto Sans Bold'], 'text-size': 15, 'text-max-width': 8 }, paint: text },
    ],
  };
};
// Couleurs de jour et de nuit, calque par calque : changer tout le style effacerait le trajet.
const DAY = { bg: '#f3ecdf', green: '#bfe0b0', sea: '#7fd3e6', water: '#7fd3e6', coast: '#2a8fa8', r0: '#ffffff', r1: '#ffffff', r2: '#ffd98a', r3: '#ff9a3d' };
const NIGHT = { bg: '#2a2538', green: '#24493f', sea: '#11708a', water: '#11708a', coast: '#8ff0d0', r0: ROAD[0][0], r1: ROAD[1][0], r2: ROAD[2][0], r3: ROAD[3][0] };
// Le soleil est-il levé ici ? (formule simple, à quelques minutes près)
export function sunny(lat, lon, now = Date.now()) {
  const rad = Math.PI / 180, day = (now - Date.UTC(new Date(now).getUTCFullYear(), 0, 1)) / 864e5, g = 2 * Math.PI * day / 365;
  const tilt = -23.44 * rad * Math.cos(g + 2 * Math.PI * 10 / 365), eq = 9.87 * Math.sin(2 * g - 2.78) - 7.53 * Math.cos(g - 1.41) - 1.5 * Math.sin(g - 1.41);
  const hour = ((now / 36e5) % 24 + lon / 15 + eq / 60 - 12) * 15 * rad;
  return Math.sin(lat * rad) * Math.sin(tilt) + Math.cos(lat * rad) * Math.cos(tilt) * Math.cos(hour) > -.0145;
}
const turn = (a, b) => ((b - a + 540) % 360) - 180;

export class CarMap {
  constructor(box, { demo, onFree, prefs = {} }) {
    this.prefs = prefs; this.day = false;
    this.pins = new Map(); this.onMode = onFree; this.data = { r: empty, zones: empty }; this.cars = new Map(); this.mode = 'me'; this.hold = 0;
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.map = new maplibregl.Map({ container: box, style: demo ? demoStyle() : worldStyle(), center: demo ? [7.2885, 43.6975] : [2.4, 46.6], zoom: demo ? 14.7 : 5, attributionControl: false, maxPitch: 60, fadeDuration: 0 });
    this.map.on('error', e => console.warn('carte', e.error?.message));
    if (demo) for (const [n, x, y] of PLACES) { const el = document.createElement('div'); el.className = 'place'; el.textContent = n; new maplibregl.Marker({ element: el }).setLngLat([x, y]).addTo(this.map); el.setAttribute('aria-hidden', 'true'); }
    this.map.on('style.load', () => { this.paint(); for (const k in this.data) this.map.getSource(k).setData(this.data[k]); });
    // Dès que l'utilisateur bouge la carte, on arrête de la recentrer.
    for (const ev of ['dragstart', 'zoomstart', 'rotatestart', 'pitchstart']) this.map.on(ev, e => { if (e.originalEvent) { this.mode = 'free'; onFree(); } });
    // La caméra se pose un instant dès qu'on touche la carte, sinon elle annule le geste.
    const pause = () => { this.hold = performance.now() + 400; };
    for (const ev of ['mousedown', 'touchstart', 'touchmove', 'wheel']) this.map.getCanvasContainer().addEventListener(ev, pause, { passive: true });
    let prev = performance.now();
    const frame = n => { this.raf = requestAnimationFrame(frame); this.tick(Math.min(.2, (n - prev) / 1000)); prev = n; };
    this.raf = requestAnimationFrame(frame);
  }
  theme(day) { if (day !== this.day) { this.day = day; this.paint(); } }
  paint() {
    this.map.getContainer().classList.toggle('day', this.day);
    for (const [id, c] of Object.entries(this.day ? DAY : NIGHT)) { const l = this.map.getLayer(id); if (l) this.map.setPaintProperty(id, `${l.type}-color`, c); }
    for (const id of ['names', 'places']) if (this.map.getLayer(id)) { this.map.setPaintProperty(id, 'text-color', this.day ? '#1c1730' : '#ffffff'); this.map.setPaintProperty(id, 'text-halo-color', this.day ? '#ffffff' : '#0c0a12'); }
  }
  // De près en ville et avant un virage, de loin sur autoroute.
  auto(speed, dt) {
    if (!this.prefs.zoom) return 14.8;
    const want = Math.max(14, Math.min(16.3, 16.3 - (speed - 8) * .09)) + (this.near ? .5 : 0);
    return this.eased = (this.eased ?? want) + (want - (this.eased ?? want)) * Math.min(1, dt * .8);
  }
  put(k, features) { this.data[k] = { type: 'FeatureCollection', features }; this.map.getSource(k)?.setData(this.data[k]); }
  route(line) { this.put('r', line ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } }] : []); }
  // Repères : regroupement, arrivée, dangers, appels à l'aide. `r` dessine une zone.
  marks(list) {
    const key = list.map(p => p.id).join();
    if (key !== this.key) {
      this.key = key;
      this.put('zones', list.filter(p => p.r).map(p => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [Array.from({ length: 49 }, (_, i) => { const a = i / 24 * Math.PI; return [p.lon + p.r * Math.sin(a) / (111195 * Math.cos(p.lat * Math.PI / 180)), p.lat + p.r * Math.cos(a) / 111195]; })] } })));
    }
    const seen = new Set();
    for (const p of list) {
      seen.add(p.id);
      let m = this.pins.get(p.id);
      if (!m) {
        const el = document.createElement('button');
        el.type = 'button'; el.className = 'pin ' + p.cls; el.append(icon(p.icon)); el.addEventListener('click', p.tap);
        this.pins.set(p.id, m = new maplibregl.Marker({ element: el }).setLngLat([p.lon, p.lat]).addTo(this.map));
        el.setAttribute('role', 'button'); el.setAttribute('aria-label', p.label);
      }
      m.setLngLat([p.lon, p.lat]);
    }
    for (const [id, m] of this.pins) if (!seen.has(id)) { m.remove(); this.pins.delete(id); }
  }
  // Suit un ami ; en roulant, la carte revient sur toi au bout de vingt secondes.
  follow(id) { this.mode = 'friend'; this.friend = id; this.since = performance.now(); this.hold = 0; this.map.stop(); }
  look(p) { this.mode = 'free'; this.map.stop(); this.map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }); this.map.easeTo({ center: [p.lon, p.lat], zoom: Math.max(13.5, this.map.getZoom()), bearing: 0, pitch: 0, duration: this.still ? 0 : 700 }); }
  center() { const c = this.map.getCenter(); return { lat: c.lat, lon: ((c.lng + 540) % 360) - 180 }; }
  update(people) {
    const seen = new Set();
    for (const p of people) {
      if (p.lat == null) continue;
      seen.add(p.id);
      let c = this.cars.get(p.id); const look = `${p.photo}|${p.skin}`;
      if (c && !p.mine && c.look !== look) { c.look = look; c.el.firstChild.replaceChildren(p.face()); }
      if (!c) {
        const el = document.createElement('div');
        if (p.mine) { el.innerHTML = `<svg viewBox="0 0 54 54"><circle cx="27" cy="27" r="24" class="halo"/><g stroke="#0c0a12" stroke-width="3" stroke-linejoin="round">${TOP[p.car] ?? TOP.auto}</g></svg>`; el.style.setProperty('--c', p.color); }
        else {
          el.innerHTML = '<span class="dot"></span><em></em>';
          el.style.setProperty('--c', p.color);
          el.firstChild.append(p.face()); el.lastChild.textContent = p.name;
        }
        c = { look, lat: p.lat, lon: p.lon, h: p.heading ?? 0, el, m: new maplibregl.Marker({ element: el, rotationAlignment: p.mine ? 'map' : 'viewport', pitchAlignment: p.mine ? 'map' : 'viewport' }).setLngLat([p.lon, p.lat]).addTo(this.map) };
        el.setAttribute('role', 'img'); el.setAttribute('aria-label', p.mine ? 'Toi' : p.name);
        if (p.mine) el.style.zIndex = 5;
        this.cars.set(p.id, c);
      }
      Object.assign(c, { to: p, mine: p.mine });
      for (const k of ['far', 'lost']) c.el.classList.toggle(k, p.status === k);
      c.el.classList.toggle('talking', !!p.talking);
      c.el.classList.add('car'); c.el.classList.toggle('me', !!p.mine);
    }
    for (const [id, c] of this.cars) if (!seen.has(id)) { c.m.remove(); this.cars.delete(id); }
  }
  // Avatar changé : on refait la pastille au prochain passage.
  fresh(id) { this.cars.get(id)?.m.remove(); this.cars.delete(id); }
  tick(dt) {
    const k = 1 - Math.exp(-dt * 5);
    let me = null;
    for (const c of this.cars.values()) {
      const jump = Math.abs(c.to.lat - c.lat) + Math.abs(c.to.lon - c.lon) > .02;
      c.lat += (c.to.lat - c.lat) * (jump ? 1 : k); c.lon += (c.to.lon - c.lon) * (jump ? 1 : k);
      if (c.to.heading != null) c.h += turn(c.h, c.to.heading) * k * .6;
      c.m.setLngLat([c.lon, c.lat]);
      if (c.mine) { c.m.setRotation(c.h); me = c; }
    }
    if (performance.now() < this.hold) return;
    const w = this.map.getContainer().clientWidth, h = this.map.getContainer().clientHeight, wide = w > h, side = wide && h <= 520; // side : panneau à gauche
    const foot = document.querySelector('footer').offsetHeight, head = document.querySelector('header').offsetHeight;
    if (this.mode === 'me' && me) {
      this.map.jumpTo({ center: [me.lon, me.lat], zoom: this.zoom ?? this.auto(me.to.speed ?? 0, dt), bearing: this.still || this.prefs.north ? 0 : me.h, pitch: this.still || this.prefs.flat ? 0 : 48, padding: { top: h * (wide ? .3 : .25), bottom: side ? 0 : foot, left: side ? Math.min(400, w * .52) : 0, right: 0 } });
    } else if (this.mode === 'friend') {
      const c = this.cars.get(this.friend);
      if (!c || (me?.to.speed > 3 && performance.now() - this.since > 20_000)) { this.mode = 'me'; this.onMode?.(); return; }
      const now = this.map.getCenter(), k2 = Math.min(1, dt * 6);
      this.map.jumpTo({ center: [now.lng + (c.lon - now.lng) * k2, now.lat + (c.lat - now.lat) * k2], zoom: Math.max(14, this.map.getZoom()), bearing: 0, pitch: 0, padding: { top: Math.min(head, h * .3), bottom: side ? 0 : foot, left: side ? Math.min(400, w * .52) : 0, right: 0 } });
    } else if (this.mode === 'all' && this.cars.size && performance.now() > (this.next ?? 0)) {
      this.next = performance.now() + 1500;
      const b = new maplibregl.LngLatBounds();
      for (const c of this.cars.values()) b.extend([c.to.lon, c.to.lat]);
      this.map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
      this.map.fitBounds(b, { padding: side ? { top: Math.min(head + 40, h * .45), bottom: 40, left: Math.min(440, w * .56), right: 190 } : { top: Math.min(head + 40, h * .45), bottom: foot + 40, left: 40, right: Math.min(150, w * .36) }, maxZoom: 15.5, bearing: 0, pitch: 0, duration: this.still ? 0 : 900 });
    }
  }
  show(mode) {
    this.mode = mode; this.zoom = null; this.next = 0; this.hold = 0; this.map.stop();
  }
  zoomBy(d) {
    if (this.mode === 'me') this.zoom = Math.max(10, Math.min(17.5, this.map.getZoom() + d));
    else { this.mode = 'free'; this.map.easeTo({ zoom: this.map.getZoom() + d, duration: 200 }); }
    return this.mode;
  }
  close() { cancelAnimationFrame(this.raf); this.map.remove(); }
}
