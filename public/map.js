/* global maplibregl */
// Carte : fond, voitures, caméra.
const ROAD = { 3: ['#ffb347', 3], 2: ['#d9cfe6', 2.4], 1: ['#8d84a3', 1.6], 0: ['#4d4763', 1] };
const width = (w, k = 1) => ['interpolate', ['exponential', 1.6], ['zoom'], 10, w * .5 * k, 14, w * 1.7 * k, 17, w * 7 * k];
const PLACES = [['Nice', 7.2684, 43.7009], ['Villefranche-sur-Mer', 7.3085, 43.7062], ['Saint-Jean-Cap-Ferrat', 7.3327, 43.69], ['Beaulieu-sur-Mer', 7.3315, 43.7098], ['Èze', 7.3621, 43.7289], ['La Turbie', 7.4011, 43.7453], ["Cap-d'Ail", 7.3969, 43.7255], ['Monaco', 7.4246, 43.7385], ['La Trinité', 7.3134, 43.7431]];

// Démo : routes locales. Vrai groupe : tuiles OpenFreeMap, le monde entier, sans clé.
const demoStyle = () => ({
  version: 8,
  sources: { z: { type: 'geojson', data: new URL('data/zone.json', location.href).href }, r: { type: 'geojson', data: new URL('data/line.json', location.href).href } },
  layers: [
    { id: 'bg', type: 'background', paint: { 'background-color': '#2a2538' } },
    { id: 'green', type: 'fill', source: 'z', filter: ['==', ['get', 'k'], 'green'], paint: { 'fill-color': '#24493f' } },
    { id: 'sea', type: 'fill', source: 'z', filter: ['==', ['get', 'k'], 'sea'], paint: { 'fill-color': '#11708a' } },
    { id: 'coast', type: 'line', source: 'z', filter: ['==', ['get', 'k'], 'sea'], paint: { 'line-color': '#8ff0d0', 'line-width': 1.5 } },
    ...[0, 1, 2, 3].map(r => ({ id: 'r' + r, type: 'line', source: 'z', minzoom: r ? 0 : 12.5, filter: ['all', ['==', ['get', 'k'], 'road'], ['==', ['get', 'r'], r]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ROAD[r][0], 'line-width': width(ROAD[r][1]) } })),
    { id: 'glow', type: 'line', source: 'r', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#0c0a12', 'line-width': width(4.6) } },
    { id: 'route', type: 'line', source: 'r', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ff4f9e', 'line-width': width(2.6) } },
  ],
});
const worldStyle = () => {
  const road = (id, cls, r) => ({ id, type: 'line', source: 'o', 'source-layer': 'transportation', minzoom: r ? 5 : 12.5, filter: ['match', ['get', 'class'], cls, true, false], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ROAD[r][0], 'line-width': width(ROAD[r][1]) } });
  const text = { 'text-color': '#ffffff', 'text-halo-color': '#0c0a12', 'text-halo-width': 1.5 };
  return {
    version: 8, glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: { o: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': '#2a2538' } },
      { id: 'green', type: 'fill', source: 'o', 'source-layer': 'landcover', filter: ['match', ['get', 'class'], ['wood', 'grass'], true, false], paint: { 'fill-color': '#24493f' } },
      { id: 'water', type: 'fill', source: 'o', 'source-layer': 'water', paint: { 'fill-color': '#11708a' } },
      road('r0', ['minor', 'service'], 0), road('r1', ['tertiary'], 1), road('r2', ['primary', 'secondary'], 2), road('r3', ['motorway', 'trunk'], 3),
      { id: 'names', type: 'symbol', source: 'o', 'source-layer': 'transportation_name', minzoom: 14, layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 13 }, paint: text },
      { id: 'places', type: 'symbol', source: 'o', 'source-layer': 'place', filter: ['match', ['get', 'class'], ['city', 'town', 'village'], true, false], layout: { 'text-field': ['coalesce', ['get', 'name:fr'], ['get', 'name']], 'text-font': ['Noto Sans Bold'], 'text-size': 15, 'text-max-width': 8 }, paint: text },
    ],
  };
};
const turn = (a, b) => ((b - a + 540) % 360) - 180;

export class CarMap {
  constructor(box, { demo, onFree }) {
    this.cars = new Map(); this.mode = 'me'; this.hold = 0;
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.map = new maplibregl.Map({ container: box, style: demo ? demoStyle() : worldStyle(), center: demo ? [7.2885, 43.6975] : [2.4, 46.6], zoom: demo ? 14.7 : 5, attributionControl: false, maxPitch: 60, fadeDuration: 0 });
    this.map.on('error', e => console.warn('carte', e.error?.message));
    if (demo) for (const [n, x, y] of PLACES) { const el = document.createElement('div'); el.className = 'place'; el.textContent = n; new maplibregl.Marker({ element: el }).setLngLat([x, y]).addTo(this.map); el.setAttribute('aria-hidden', 'true'); }
    // Dès que l'utilisateur bouge la carte, on arrête de la recentrer.
    for (const ev of ['dragstart', 'zoomstart', 'rotatestart', 'pitchstart']) this.map.on(ev, e => { if (e.originalEvent) { this.mode = 'free'; onFree(); } });
    // La caméra se pose un instant dès qu'on touche la carte, sinon elle annule le geste.
    const pause = () => { this.hold = performance.now() + 400; };
    for (const ev of ['mousedown', 'touchstart', 'touchmove', 'wheel']) this.map.getCanvasContainer().addEventListener(ev, pause, { passive: true });
    let prev = performance.now();
    const frame = n => { this.raf = requestAnimationFrame(frame); this.tick(Math.min(.2, (n - prev) / 1000)); prev = n; };
    this.raf = requestAnimationFrame(frame);
  }
  update(people) {
    const seen = new Set();
    for (const p of people) {
      if (p.lat == null) continue;
      seen.add(p.id);
      let c = this.cars.get(p.id);
      if (!c) {
        const el = document.createElement('div');
        if (p.mine) el.innerHTML = '<svg viewBox="0 0 54 54"><circle cx="27" cy="27" r="24" fill="#ff4f9e" fill-opacity=".35"/><path d="M27 8c7 0 9 6 9 12v18c0 5-3 7-9 7s-9-2-9-7V20c0-6 2-12 9-12z" fill="#fff" stroke="#0c0a12" stroke-width="3"/><path d="M20 23c4-3 10-3 14 0l-1.500 6h-11zM21.500 38h11l1-4.500h-13z" fill="#0c0a12"/></svg>';
        else {
          el.innerHTML = '<span class="dot"></span><em></em>';
          el.style.setProperty('--c', p.color);
          el.firstChild.textContent = p.letter; el.lastChild.textContent = p.name;
        }
        c = { lat: p.lat, lon: p.lon, h: p.heading ?? 0, el, m: new maplibregl.Marker({ element: el, rotationAlignment: p.mine ? 'map' : 'viewport', pitchAlignment: p.mine ? 'map' : 'viewport' }).setLngLat([p.lon, p.lat]).addTo(this.map) };
        el.setAttribute('role', 'img'); el.setAttribute('aria-label', p.mine ? 'Toi' : p.name);
        if (p.mine) el.style.zIndex = 5;
        this.cars.set(p.id, c);
      }
      Object.assign(c, { to: p, mine: p.mine });
      for (const k of ['far', 'lost']) c.el.classList.toggle(k, p.status === k);
      c.el.classList.add('car'); c.el.classList.toggle('me', !!p.mine);
    }
    for (const [id, c] of this.cars) if (!seen.has(id)) { c.m.remove(); this.cars.delete(id); }
  }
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
    const foot = document.querySelector('footer').offsetHeight;
    if (this.mode === 'me' && me) {
      this.map.jumpTo({ center: [me.lon, me.lat], zoom: this.zoom ?? 14.8, bearing: this.still ? 0 : me.h, pitch: this.still ? 0 : 48, padding: { top: h * (wide ? .3 : .25), bottom: side ? 0 : foot, left: side ? Math.min(400, w * .52) : 0, right: 0 } });
    } else if (this.mode === 'all' && this.cars.size && performance.now() > (this.next ?? 0)) {
      this.next = performance.now() + 1500;
      const b = new maplibregl.LngLatBounds();
      for (const c of this.cars.values()) b.extend([c.to.lon, c.to.lat]);
      this.map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
      this.map.fitBounds(b, { padding: side ? { top: 40, bottom: 40, left: Math.min(440, w * .56), right: 190 } : { top: Math.min(190, h * .3), bottom: foot + 40, left: 40, right: Math.min(150, w * .36) }, maxZoom: 15.5, bearing: 0, pitch: 0, duration: this.still ? 0 : 900 });
    }
  }
  show(mode) {
    this.mode = mode; this.next = 0; this.hold = 0; this.map.stop();
  }
  zoomBy(d) {
    if (this.mode === 'me') this.zoom = Math.max(10, Math.min(17.5, (this.zoom ?? 14.8) + d));
    else { this.mode = 'free'; this.map.easeTo({ zoom: this.map.getZoom() + d, duration: 200 }); }
    return this.mode;
  }
  close() { cancelAnimationFrame(this.raf); this.map.remove(); }
}
