/* global maplibregl */
import { fond, mini } from './natif.js';
import { icon } from './icons.js';
import { onMap } from './garage.js';
import { metres, piece } from './logic.js';
// Carte : fond, voitures, caméra.
// MapLibre (225 Ko) n'est demandé qu'au moment d'ouvrir une carte : l'accueil n'attend plus, et qui ne fait que passer ne le télécharge pas. Trois essais.
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.onload = ok; s.onerror = () => { s.remove(); no(new Error(src)); }; s.src = src; document.head.append(s); });
let got = null;
export const lib = () => got ??= (async () => { for (let i = 0; !window.maplibregl; i++) try { await script('vendor/maplibre-gl.js'); } catch (e) { if (i > 1) { got = null; throw e; } await new Promise(r => setTimeout(r, 1500)); } dispatchEvent(new Event('carte')); })();
const ROAD = { 3: ['#e8a552', 3], 2: ['#6f7ba8', 2.4], 1: ['#515c86', 1.7], 0: ['#3b4468', 1.1] };
const width = (w, k = 1) => ['interpolate', ['exponential', 1.6], ['zoom'], 10, w * .5 * k, 14, w * 1.7 * k, 17, w * 7 * k];
const PLACES = [['Nice', 7.2684, 43.7009], ['Villefranche-sur-Mer', 7.3085, 43.7062], ['Saint-Jean-Cap-Ferrat', 7.3327, 43.69], ['Beaulieu-sur-Mer', 7.3315, 43.7098], ['Èze', 7.3621, 43.7289], ['La Turbie', 7.4011, 43.7453], ["Cap-d'Ail", 7.3969, 43.7255], ['Monaco', 7.4246, 43.7385], ['La Trinité', 7.3134, 43.7431]];

const TALL = ['interpolate', ['linear'], ['zoom'], 14.5, 0, 15.5, ['coalesce', ['get', 'render_height'], 8]];
const empty = { type: 'FeatureCollection', features: [] };
const overlays = { r: { type: 'geojson', data: empty }, n: { type: 'geojson', data: empty }, zones: { type: 'geojson', data: empty } };
const overlayLayers = [
  { id: 'halo', type: 'line', source: 'r', layout: { 'line-cap': 'butt', 'line-join': 'round' }, paint: { 'line-color': '#ff3d6e', 'line-width': width(9), 'line-blur': width(6), 'line-opacity': .45 } },
  { id: 'halo-n', type: 'line', source: 'n', layout: { 'line-cap': 'butt', 'line-join': 'round' }, paint: { 'line-color': '#ff3d6e', 'line-width': width(9), 'line-blur': width(6), 'line-opacity': .45 } },
  { id: 'glow', type: 'line', source: 'r', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': width(3.7) } },
  { id: 'glow-n', type: 'line', source: 'n', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': width(3.7) } },
  { id: 'route', type: 'line', source: 'r', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ff3d6e', 'line-width': width(2.7) } },
  { id: 'route-n', type: 'line', source: 'n', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ff3d6e', 'line-width': width(2.7) } },
  { id: 'zone', type: 'fill', source: 'zones', paint: { 'fill-color': '#4c8dff', 'fill-opacity': .16 } },
  { id: 'zoneEdge', type: 'line', source: 'zones', paint: { 'line-color': '#4c8dff', 'line-width': 2.5, 'line-dasharray': [2, 1.500] } },
];
// Démo : routes locales. Vrai groupe : tuiles OpenFreeMap, le monde entier, sans clé.
const demoStyle = () => ({
  version: 8,
  sources: { z: { type: 'geojson', data: new URL('data/zone.json', location.href).href }, ...overlays },
  layers: [
    { id: 'bg', type: 'background', paint: { 'background-color': '#1b2140' } },
    { id: 'green', type: 'fill', source: 'z', filter: ['==', ['get', 'k'], 'green'], paint: { 'fill-color': '#1d3f46' } },
    { id: 'sea', type: 'fill', source: 'z', filter: ['==', ['get', 'k'], 'sea'], paint: { 'fill-color': '#0f3d6b' } },
    { id: 'coast', type: 'line', source: 'z', filter: ['==', ['get', 'k'], 'sea'], paint: { 'line-color': '#3f86c4', 'line-width': 2 } },
    ...[0, 1, 2, 3].map(r => ({ id: 'c' + r, type: 'line', source: 'z', minzoom: r ? 0 : 12.5, filter: ['all', ['==', ['get', 'k'], 'road'], ['==', ['get', 'r'], r]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#10142a', 'line-width': width(ROAD[r][1] * 1.45) } })),
    ...[0, 1, 2, 3].map(r => ({ id: 'r' + r, type: 'line', source: 'z', minzoom: r ? 0 : 12.5, filter: ['all', ['==', ['get', 'k'], 'road'], ['==', ['get', 'r'], r]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ROAD[r][0], 'line-width': width(ROAD[r][1]) } })),
    ...overlayLayers,
  ],
});
const worldStyle = () => {
  const road = (id, cls, r, k = 1) => ({ id, type: 'line', source: 'o', 'source-layer': 'transportation', minzoom: r ? 5 : 12.5, filter: ['match', ['get', 'class'], cls, true, false], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': k > 1 ? '#10142a' : ROAD[r][0], 'line-width': width(ROAD[r][1] * k) } });
  const text = { 'text-color': '#ffffff', 'text-halo-color': '#10142a', 'text-halo-width': 1.5 };
  return {
    version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: { o: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' }, ...overlays },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#1b2140' } },
      { id: 'green', type: 'fill', source: 'o', 'source-layer': 'landcover', filter: ['match', ['get', 'class'], ['wood', 'grass'], true, false], paint: { 'fill-color': '#1d3f46' } },
      { id: 'water', type: 'fill', source: 'o', 'source-layer': 'water', paint: { 'fill-color': '#0f3d6b' } },
      road('c0', ['minor', 'service'], 0, 1.45), road('c1', ['tertiary'], 1, 1.45), road('c2', ['primary', 'secondary'], 2, 1.4), road('c3', ['motorway', 'trunk'], 3, 1.35),
      road('r0', ['minor', 'service'], 0), road('r1', ['tertiary'], 1), road('r2', ['primary', 'secondary'], 2), road('r3', ['motorway', 'trunk'], 3),
      { id: 'names', type: 'symbol', source: 'o', 'source-layer': 'transportation_name', minzoom: 14, layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 13 }, paint: text },
      ...overlayLayers,
      { id: 'blocks', type: 'fill-extrusion', source: 'o', 'source-layer': 'building', minzoom: 14.5, paint: { 'fill-extrusion-color': '#2f3860', 'fill-extrusion-height': TALL, 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': .72 } },
      { id: 'places', type: 'symbol', maxzoom: 13.5, source: 'o', 'source-layer': 'place', filter: ['match', ['get', 'class'], ['city', 'town', 'village'], true, false], layout: { 'text-field': ['coalesce', ['get', 'name:fr'], ['get', 'name']], 'text-font': ['Noto Sans Bold'], 'text-size': 15, 'text-max-width': 8 }, paint: text },
    ],
  };
};
// Trois lumières, calque par calque : changer tout le style effacerait le trajet. `glow` : bord du trajet, `text` et `edge` : noms, `sky` : ciel, horizon, brume.
export const LIGHTS = {
  jour: { bg: '#eef0f4', green: '#c9e8bd', sea: '#8fd3f7', water: '#8fd3f7', coast: '#ffffff', r0: '#ffffff', r1: '#ffffff', r2: '#ffffff', r3: '#ffc96b', c0: '#d5dae6', c1: '#c3cadb', c2: '#b4bdd3', c3: '#e08f2c', blocks: '#dfe3ee', glow: '#5c0f2c', text: '#1b2140', edge: '#ffffff', sky: ['#7cc4f5', '#e8f3fb', '#eef0f4'] },
  doree: { bg: '#2e1a44', green: '#33403f', sea: '#4d326c', water: '#4d326c', coast: '#ffb37a', r0: '#6f4f85', r1: '#95608c', r2: '#c07f8c', r3: '#f5a75c', c0: '#1b1030', c1: '#1b1030', c2: '#1b1030', c3: '#1b1030', blocks: '#4a3163', glow: '#ffffff', text: '#ffffff', edge: '#1b1030', sky: ['#5a3a86', '#ff9a62', '#7d4468'] },
  nuit: { bg: '#1b2140', green: '#1d3f46', sea: '#0f3d6b', water: '#0f3d6b', coast: '#3f86c4', r0: ROAD[0][0], r1: ROAD[1][0], r2: ROAD[2][0], r3: ROAD[3][0], c0: '#12172f', c1: '#12172f', c2: '#12172f', c3: '#12172f', blocks: '#2f3860', glow: '#ffffff', text: '#ffffff', edge: '#10142a', sky: ['#0b1030', '#5b3a78', '#1b2140'] },
};
// Hauteur du soleil ici, en degrés (formule simple, à quelques minutes près).
export function sun(lat, lon, now = Date.now()) {
  const rad = Math.PI / 180, day = (now - Date.UTC(new Date(now).getUTCFullYear(), 0, 1)) / 864e5, g = 2 * Math.PI * day / 365;
  const tilt = -23.44 * rad * Math.cos(g + 2 * Math.PI * 10 / 365), eq = 9.87 * Math.sin(2 * g - 2.78) - 7.53 * Math.cos(g - 1.41) - 1.5 * Math.sin(g - 1.41);
  const hour = ((now / 36e5) % 24 + lon / 15 + eq / 60 - 12) * 15 * rad;
  return Math.asin(Math.sin(lat * rad) * Math.sin(tilt) + Math.cos(lat * rad) * Math.cos(tilt) * Math.cos(hour)) / rad;
}
// Carte dorée soleil bas, de +3° à -6°. Plus haut il éblouit : la carte claire se lit mieux. `was` : la lumière en place tient un demi-degré de plus, pour ne pas clignoter.
export function light(h, was) {
  const up = was === 'jour' ? 2.5 : 3, down = was === 'nuit' ? -5.5 : -6;
  return h > up ? 'jour' : h > down ? 'doree' : 'nuit';
}
const turn = (a, b) => ((((b - a + 540) % 360) + 360) % 360) - 180;

// Dans un grand groupe, un ami donne sa position toutes les deux secondes : entre deux, son point continue tout droit (dessin seulement).
export function glide(p, s) {
  if (p.speed < 3 || p.heading == null || p.status === 'lost') return p;
  const d = p.speed * Math.min(2.2, Math.max(0, s)) / 111_195, a = p.heading * Math.PI / 180;
  return { lat: p.lat + d * Math.cos(a), lon: p.lon + d * Math.sin(a) / Math.cos(p.lat * Math.PI / 180) };
}
// À l'arrêt, le GPS tremble : ma voiture reste posée tant que l'écart est petit (dessin seulement, la position envoyée reste la vraie).
export const parked = (was, p) => was?.lat != null && p.lat != null && (p.speed ?? 0) < 1.5 && metres(was, p) < 5;
export class CarMap {
  constructor(box, { demo, onFree, prefs = {} }) {
    this.prefs = prefs; this.light = 'nuit';
    this.pins = new Map(); this.onMode = onFree; this.data = { r: empty, n: empty, zones: empty }; this.cars = new Map(); this.mode = 'me'; this.hold = 0;
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.map = new maplibregl.Map({ container: box, style: demo ? demoStyle() : worldStyle(), center: demo ? [7.2885, 43.6975] : [2.4, 46.6], zoom: demo ? 14.7 : 5, attributionControl: false, maxPitch: 60, fadeDuration: 0, pixelRatio: Math.min(devicePixelRatio, 2) });
    this.map.on('error', e => console.warn('carte', e.error?.message));
    // Adresse des tuiles demandée une seule fois par MapLibre : un raté au départ laissait le fond vide pour tout le trajet.
    if (!demo) this.wake = setInterval(() => { const o = this.map.getSource('o'); this.bare = !!o && !o.tiles; if (o?.tiles) clearInterval(this.wake); else o?.setUrl('https://tiles.openfreemap.org/planet'); }, 10_000);
    if (demo) for (const [n, x, y] of PLACES) { const el = document.createElement('div'); el.className = 'place'; el.textContent = n; new maplibregl.Marker({ element: el }).setLngLat([x, y]).addTo(this.map); el.setAttribute('aria-hidden', 'true'); }
    this.map.on('style.load', () => { this.ready = true; this.paint(); this.relief(); if (this.fast) this.blocks(); if (mini) this.bare2(true); for (const k in this.data) this.map.getSource(k).setData(this.data[k]); });
    // Dès que l'utilisateur bouge la carte, on arrête de la recentrer.
    for (const ev of ['dragstart', 'zoomstart', 'rotatestart', 'pitchstart']) this.map.on(ev, e => { if (e.originalEvent) { this.mode = 'free'; onFree(); } });
    // La caméra se pose un instant dès qu'on touche la carte, sinon elle annule le geste.
    const pause = () => { this.hold = performance.now() + 400; };
    for (const ev of ['mousedown', 'touchstart', 'touchmove', 'wheel']) this.map.getCanvasContainer().addEventListener(ev, pause, { passive: true });
    this.map.getCanvasContainer().addEventListener('wheel', () => { if (this.mode !== 'free') { this.mode = 'free'; onFree(); } }, { passive: true });
    // Tailles lues quand elles changent, pas à chaque image : la carte peut ainsi se reposer.
    this.size = { w: 0, h: 0, foot: 0, head: 0, alert: 0, sos: 0 };
    const parts = [[box, 'h'], [document.querySelector('footer'), 'foot'], [document.querySelector('header'), 'head'], [document.getElementById('alert'), 'alert'], [document.getElementById('sos'), 'sos']], read = () => { for (const [el, k] of parts) this.size[k] = k === 'h' ? el.clientHeight : el.offsetHeight; this.size.w = box.clientWidth; };
    read(); this.eye = new ResizeObserver(read); for (const [el] of parts) this.eye.observe(el, { box: 'border-box' });
    let prev = performance.now();
    const frame = n => { this.raf = requestAnimationFrame(frame); if (!fond) this.tick(Math.min(.2, (n - prev) / 1000)); prev = n; };
    this.raf = requestAnimationFrame(frame);
  }
  // En relief ou à plat : réglage du menu, appliqué même si le téléphone réduit les animations (fréquent en économie de batterie).
  pitch() { return this.prefs.flat ? 0 : 54; }
  relief() { if (this.map.getLayer('blocks')) this.map.setPaintProperty('blocks', 'fill-extrusion-height', this.prefs.flat ? 0 : TALL); }
  tune(prefs) { this.prefs = prefs; this.relief(); this.show('me'); }
  // Les immeubles en relief coûtent presque la moitié du dessin. Au-dessus de 70 km/h, ils défilent sans aider : on les retire, et ils reviennent sous 60.
  rush(speed) { const fast = speed > (this.fast ? 16.7 : 19.5); if (fast !== !!this.fast) { this.fast = fast; this.blocks(); } }
  blocks() { if (this.map.getLayer('blocks')) this.map.setLayoutProperty('blocks', 'visibility', this.fast || this.little ? 'none' : 'visible'); }
  theme(l) { if (l !== this.light) { this.light = l; this.paint(); } }
  paint() {
    const L = LIGHTS[this.light], [sky, horizon, fog] = L.sky, set = (id, k, c) => { if (this.map.getLayer(id)) this.map.setPaintProperty(id, k, c); };
    this.map.getContainer().classList.toggle('day', this.light === 'jour'); this.map.getContainer().classList.toggle('gold', this.light === 'doree');
    for (const id in L) { const l = this.map.getLayer(id); if (l) set(id, `${l.type}-color`, L[id]); }
    set('glow-n', 'line-color', L.glow);
    for (const id of ['names', 'places']) { set(id, 'text-color', L.text); set(id, 'text-halo-color', L.edge); }
    if (this.ready) this.map.setSky?.({ 'sky-color': sky, 'horizon-color': horizon, 'fog-color': fog, 'sky-horizon-blend': this.light === 'jour' ? .6 : .7, 'horizon-fog-blend': .6, 'fog-ground-blend': .7 });
  }
  // De près en ville et avant un virage, de loin sur autoroute.
  auto(speed, dt) {
    if (!this.prefs.zoom) return 14.8;
    const want = Math.max(14, Math.min(16.3, 16.3 - (speed - 8) * .09)) + (this.near ? .5 : 0);
    return this.eased = (this.eased ?? want) + (want - (this.eased ?? want)) * Math.min(1, dt * .8);
  }
  put(k, features) { this.data[k] = { type: 'FeatureCollection', features }; this.map.getSource(k)?.setData(this.data[k]); }
  // Le tracé s'efface derrière ma voiture. Une longue route coûte cher à redessiner : seuls les trois premiers kilomètres (`n`) le sont en roulant, le reste (`r`) attend.
  route(way, at = 0) { this.way = way?.len ? way : null; this.cut = this.to = at; this.seam = this.far = -1; this.sew(); }
  passed(at) { this.to = at; }
  sew() {
    const w = this.way, line = (k, a, b) => { const l = w ? piece(w, a, b) : []; this.put(k, l.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: l } }] : []); };
    if (!w) { line('n'); return line('r'); }
    this.cutAt = performance.now(); this.drawn = this.cut;
    if (this.seam < 0 || (this.seam < w.len && this.cut > this.seam - 800) || this.cut < this.seam - 8000) this.seam = this.cut + 4000 > w.len ? w.len : this.cut + 3000;
    line('n', this.cut, this.seam); if (this.far < 0) { line('r', this.seam, w.len); this.far = this.seam; }
  }
  // Suit la voiture dessinée. Le raccord avec la suite change en deux temps : jamais de trou entre les deux.
  fade(k) {
    if (!this.way) return; const d = this.to - this.cut; this.cut += Math.abs(d) > 2000 ? d : d * k;
    if (performance.now() - this.cutAt < 150) return;
    if (this.far !== this.seam) { const l = piece(this.way, this.seam, this.way.len); this.put('r', l.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: l } }] : []); this.far = this.seam; }
    if (Math.abs(this.cut - this.drawn) > 1.5) this.sew();
  }
  // Repères : regroupement, arrivée, dangers, appels à l'aide. `r` dessine une zone.
  marks(list) {
    const key = list.map(p => p.id).join();
    if (key !== this.key) {
      this.key = key;
      this.put('zones', list.filter(p => p.r).map(p => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [Array.from({ length: 49 }, (_, i) => { const a = i / 24 * Math.PI; return [p.lon + p.r * Math.sin(a) / (111195 * Math.cos(p.lat * Math.PI / 180)), p.lat + p.r * Math.cos(a) / 111195]; })] } })));
    }
    this.alarm = list.some(p => p.cls === 'help'); // appel à l'aide : aucune économie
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
    for (let p of people) {
      if (p.lat == null) continue;
      seen.add(p.id);
      let c = this.cars.get(p.id); const look = `${p.photo}|${p.skin}`, ride = [p.car, p.model, p.paint, p.color].join();
      if (c && p.mine && c.ride !== ride) { c.m.remove(); this.cars.delete(p.id); c = null; }
      if (c && !p.mine && c.ride !== ride) { c.ride = ride; c.car?.remove(); c.car = null; c.el.style.setProperty('--c', p.color); }
      if (c && !p.mine && c.look !== look) { c.look = look; c.el.firstChild.replaceChildren(p.face()); }
      if (!c) {
        const el = document.createElement('div');
        if (p.mine) { el.append(document.createElement('i'), onMap(p)); el.style.setProperty('--c', p.color); }
        else {
          el.innerHTML = '<span class="dot"></span><em></em>';
          el.style.setProperty('--c', p.color);
          el.firstChild.append(p.face()); el.lastChild.textContent = p.name;
        }
        c = { look, ride, lat: p.lat, lon: p.lon, h: p.heading ?? 0, el, m: new maplibregl.Marker({ element: el, rotationAlignment: p.mine ? 'map' : 'viewport', pitchAlignment: p.mine ? 'map' : 'viewport' }).setLngLat([p.lon, p.lat]).addTo(this.map) };
        el.setAttribute('role', 'img'); el.setAttribute('aria-label', p.mine ? 'Toi' : p.name);
        if (p.mine) el.style.zIndex = 5;
        this.cars.set(p.id, c);
      }
      if (p.mine && this.mode === 'me' && !this.alarm && parked(c.to, p)) Object.assign(p = { ...p }, { lat: c.to.lat, lon: c.to.lon });
      if (c.to?.lat !== p.lat || c.to?.lon !== p.lon) c.got = performance.now();
      Object.assign(c, { to: p, mine: p.mine });
      for (const k of ['far', 'lost']) c.el.classList.toggle(k, p.status === k);
      if (!p.mine) { const t = p.tag ?? p.name; if (c.el.lastChild.textContent !== t) c.el.lastChild.textContent = t; }
      c.el.classList.toggle('talking', !!p.talking);
      c.el.classList.add('car'); c.el.classList.toggle('me', !!p.mine);
    }
    for (const [id, c] of this.cars) if (!seen.has(id)) { c.m.remove(); this.cars.delete(id); }
  }
  // Avatar changé : on refait la pastille au prochain passage.
  fresh(id) { this.cars.get(id)?.m.remove(); this.cars.delete(id); }
  // Une page couvre toute la carte (jamais en paysage, ni pendant qu'on la fait glisser).
  covered() { const { w, h } = this.size, d = this.map.getContainer().closest('.paged'); return !!d && !this.alarm && !(w > h && h <= 520) && !d.querySelector('.page:not([hidden])')?.style.transform; }
  // Ne bouge la caméra que si l'image change : sinon la carte est redessinée sans fin, même au feu rouge.
  shoot(want) {
    const m = this.map, at = m.getCenter(), pad = m.getPadding(), [lon, lat] = want.center;
    if (Math.abs(at.lng - lon) + Math.abs(at.lat - lat) < 2e-7 && Math.abs(m.getZoom() - want.zoom) < .002 && Math.abs(turn(m.getBearing(), want.bearing)) < .05 && Math.abs(m.getPitch() - want.pitch) < .01 && Object.keys(want.padding).every(k => Math.abs((pad[k] ?? 0) - want.padding[k]) < .5)) return;
    m.jumpTo(want);
  }
  // Ma voiture. À plat : vue de dessus, posée sur la carte. En relief : vraie vue de derrière, dessinée sous 24 angles, debout face à l'écran ; la vue de dessus, écrasée par l'inclinaison, semblait se cabrer.
  pose(c) {
    const up = this.map.getPitch() > 25;
    if (c.up !== up) { c.up = up; c.turned = c.view = null; c.el.classList.toggle('up', up); c.m.setPitchAlignment(up ? 'viewport' : 'map'); c.m.setRotationAlignment(up ? 'viewport' : 'map'); if (up) c.m.setRotation(0); }
    if (!up) { c.el.lastChild.turn(24); if (c.turned == null || Math.abs(turn(c.h, c.turned)) >= .05) c.m.setRotation(c.turned = c.h); return; }
    const a = ((c.h - this.map.getBearing()) % 360 + 360) % 360; if (c.view != null && Math.abs(turn(a, c.view * 15)) < 9) return void c.el.lastChild.turn(c.view); // un peu de marge : pas d'hésitation entre deux angles
    c.view = Math.round(a / 15) % 24; const s = c.el.style; s.setProperty('--a', c.view * 15 + 'deg'); c.el.lastChild.turn(c.view);
  }
  // La voiture d'un ami, vue de près : posée sur la route, sa photo au-dessus. De loin, la photo seule reste plus lisible.
  mate(c) {
    const z = this.map.getZoom(), near = z > (c.near ? 13.4 : 13.7); // en roulant, la carte ne descend pas sous 14
    if (near !== c.near) { c.near = near; c.el.classList.toggle('near', near); }
    if (!near) return;
    if (!c.car) { c.car = onMap(c.to); c.el.insertBefore(c.car, c.el.lastChild); c.up = c.turned = c.view = null; }
    const up = this.map.getPitch() > 25, a = ((c.h - this.map.getBearing()) % 360 + 360) % 360;
    if (c.up !== up) { c.up = up; c.turned = c.view = null; c.el.classList.toggle('up', up); if (up) c.car.style.rotate = ''; }
    if (!up) { c.car.turn(24); if (c.turned == null || Math.abs(turn(a, c.turned)) >= .5) c.car.style.rotate = `${c.turned = a}deg`; return; }
    if (c.view == null || Math.abs(turn(a, c.view * 15)) >= 9) { c.view = Math.round(a / 15) % 24; c.el.style.setProperty('--a', c.view * 15 + 'deg'); }
    c.car.turn(c.view);
  }
  tick(dt) {
    if (this.covered()) { this.slept = true; return; }
    const k = this.slept ? 1 : 1 - Math.exp(-dt * 5); this.slept = false;
    let me = null;
    for (const c of this.cars.values()) {
      const to = c.mine ? c.to : glide(c.to, (performance.now() - c.got) / 1000), jump = Math.abs(to.lat - c.lat) + Math.abs(to.lon - c.lon) > .02;
      c.lat += (to.lat - c.lat) * (jump ? 1 : k); c.lon += (to.lon - c.lon) * (jump ? 1 : k);
      if (c.to.heading != null) c.h += turn(c.h, c.to.heading) * k * .6;
      if (Math.abs(c.lat - (c.at?.[1] ?? 99)) + Math.abs(c.lon - (c.at?.[0] ?? 999)) > 1e-7) c.m.setLngLat(c.at = [c.lon, c.lat]);
      if (c.mine) { this.pose(c); me = c; this.rush(c.to.speed ?? 0); } else this.mate(c);
    }
    this.fade(k);
    if (performance.now() < this.hold) return;
    const { w, h, foot, head } = this.size, wide = w > h, side = wide && h <= 520; // side : panneau à gauche
    if (mini && me) return this.small(me, dt, w, h, Math.max(foot, this.size.alert, this.size.sos), head); // une annonce en bas ne cache pas la voiture
    if (this.mode === 'me' && me) {
      this.shoot({ center: [me.lon, me.lat], zoom: this.zoom ?? this.auto(me.to.speed ?? 0, dt), bearing: this.prefs.north ? 0 : me.h, pitch: this.pitch(), padding: { top: h * (wide ? .3 : .25), bottom: side ? 0 : foot, left: side ? Math.min(400, w * .52) : 0, right: 0 } });
    } else if (this.mode === 'friend') {
      const c = this.cars.get(this.friend);
      if (!c || (me?.to.speed > 3 && performance.now() - this.since > 20_000)) { this.mode = 'me'; this.onMode?.(); return; }
      const now = this.map.getCenter(), k2 = Math.min(1, dt * 6);
      this.shoot({ center: [now.lng + (c.lon - now.lng) * k2, now.lat + (c.lat - now.lat) * k2], zoom: Math.max(14, this.map.getZoom()), bearing: 0, pitch: this.pitch(), padding: { top: Math.min(head, h * .3), bottom: side ? 0 : foot, left: side ? Math.min(400, w * .52) : 0, right: 0 } });
    } else if (this.mode === 'all' && this.cars.size && performance.now() > (this.next ?? 0)) {
      this.next = performance.now() + 1500;
      const b = new maplibregl.LngLatBounds();
      for (const c of this.cars.values()) b.extend([c.to.lon, c.to.lat]);
      const frame = [...b.toArray().flat(), w, h, foot, head]; if (this.framed?.every((x, i) => Math.abs(x - frame[i]) < (i < 4 ? 5e-5 : .5))) return; // personne n'a bougé
      this.framed = frame;
      this.map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 }); // en bas : au-dessus du compteur et de la bande des amis
      this.map.fitBounds(b, { padding: side ? { top: Math.min(head + 40, h * .45), bottom: 100, left: Math.min(440, w * .56), right: 190 } : { top: Math.min(head + 40, h * .45), bottom: Math.min(foot + 124, h * .48), left: 40, right: Math.min(150, w * .36) }, maxZoom: 15.5, bearing: 0, pitch: 0, duration: this.still ? 0 : 900 });
    }
  }
  // Petite carte : toujours centrée sur moi, de face, assez large pour voir le prochain virage au-dessus de la voiture.
  small(me, dt, w, h, foot, head) {
    const room = Math.max(40, h - head - foot), low = foot + room * .24, up = room * .76 - 16; // voiture au quart bas de la carte visible
    const fit = Math.log2(78271.5 * Math.cos(me.lat * Math.PI / 180) * up / Math.max(40, this.bendAt ?? 150)), want = Math.max(15, Math.min(17.2, fit));
    this.tiny = (this.tiny ?? want) + (want - (this.tiny ?? want)) * Math.min(1, dt * 1.5);
    this.shoot({ center: [me.lon, me.lat], zoom: this.tiny, bearing: this.prefs.north ? 0 : me.h, pitch: 0, padding: { top: Math.max(0, h - 2 * low), bottom: 0, left: 0, right: 0 } });
  }
  // Petite carte : ni immeubles ni noms de rue, illisibles à cette taille.
  bare2(on) { this.little = on; this.blocks(); for (const id of ['names', 'places']) if (this.map.getLayer(id)) this.map.setLayoutProperty(id, 'visibility', on ? 'none' : 'visible'); if (this.map.getLayer('blocks')) this.relief(); this.tiny = undefined; }
  show(mode) {
    this.mode = mode; this.zoom = null; this.next = 0; this.framed = null; this.hold = 0; this.map.stop();
  }
  zoomBy(d) {
    if (this.mode === 'me') this.zoom = Math.max(10, Math.min(17.5, this.map.getZoom() + d));
    else { this.mode = 'free'; this.map.easeTo({ zoom: this.map.getZoom() + d, duration: 200 }); }
    return this.mode;
  }
  close() { clearInterval(this.wake); this.eye.disconnect(); cancelAnimationFrame(this.raf); this.map.remove(); }
}
