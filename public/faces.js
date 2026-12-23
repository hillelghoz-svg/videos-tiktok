// Avatars dessinés, 64 x 64 : fond de couleur, contours noirs, aplats d'ombre. Personnages originaux.
const HEAD = 'M20 25c0-14 24-14 24 0v8c0 9-6 15-12 15s-12-6-12-15z', BODY = 'M6 68c0-14 11-19 20-20h12c9 1 20 6 20 20z', NECK = 'M26 42h12v8l-6 5-6-5z';
const p = (d, fill, o = '') => `<path d="${d}" fill="${fill}" ${o}/>`, none = 'stroke="none"', thin = 'fill="none" stroke-width="2"';
const eyes = '<path d="M26 31v1.500M38 31v1.500" stroke-width="3.400"/>', brows = `<path d="M23.500 26.500l5-.8M40.500 26.500l-5-.8" ${thin}/>`, smile = `<path d="M27.500 40c3 2.200 6 2.200 9 0" ${thin}/>`, smirk = `<path d="M28 40.500c3 1 6 .3 8.500-1.800" ${thin}/>`;
const shade = c => p('M36 13c8 1 8 7 8 12v8c0 9-6 15-12 15 6-6 8-22 4-35z', c, none);
const shades = c => `<path d="M21 28h10l-1 6.500c-1.500 2-6.500 2-8 0zM33 28h10l-1 6.500c-1.500 2-6.500 2-8 0z" fill="${c}"/><path d="M30 29.500h4" ${thin}/><path d="M23.500 30l2.500 3M35.500 30l2.500 3" stroke="#fff" stroke-width="1.400" opacity=".8"/>`;
const man = (skin, dark, top, rest) => p(BODY, top) + p('M40 49c10 2 18 7 18 19H46z', '#0c0a12', none + ' opacity=".22"') + p(NECK, dark) + p(HEAD, skin) + shade(dark) + p(HEAD, 'none') + rest;
export const FACES = [
  ['Aviateur', '#ff4f9e', man('#f2b48a', '#d98e63', '#2b2f55', p('M18 26c-2-16 8-20 16-19 9 0 13 7 12 18l-3-7c-6 1-13 1-19-2z', '#3a2318') + shades('#17222e') + smirk + p('M20 50l12 10 12-10 5 4-17 14L15 54z', '#f4efe6'))],
  ['Afro', '#17c3b2', man('#8d5a3c', '#6d4128', '#ffd23f', p('M20 30C8 28 8 12 19 9 24 1 40 1 45 9c11 3 11 19-1 21 0-8-3-11-6-12-5 2-10 2-14 0-2 2-4 5-4 12z', '#1d1420') + eyes + brows + smile + '<circle cx="19.500" cy="39" r="2.600" fill="#ffd23f"/><circle cx="44.500" cy="39" r="2.600" fill="#ffd23f"/>')],
  ['Casque', '#ffd23f', p(BODY, '#d81e3a') + p('M26 48h6v20H20z', '#fff', none) + p('M14 30C14 10 26 6 32 6s18 4 18 24v9c0 9-8 13-18 13S14 48 14 39z', '#f4efe6') + p('M36 6.500C46 8 50 18 50 30v9c0 9-8 13-18 13 8-8 10-30 4-45.500z', '#c9c2d6', none) + p('M18 25h28c2 4 1 10-1 13H19c-2-3-3-9-1-13z', '#17222e') + '<path d="M23 28l5 7M29 28l3 4" stroke="#5ee0ff" stroke-width="2.400"/>' + p('M29 6.500h6V22h-6z', '#ff4f9e')],
  ['Bonnet', '#6cc4ff', man('#f6c7a1', '#dda077', '#5a3f8f', p('M18 25c-1-14 7-19 14-19s15 5 14 19z', '#ff8a4d') + p('M16 21h32v7H16z', '#d9603c') + '<circle cx="32" cy="5" r="3.500" fill="#f4efe6"/>' + eyes + p('M20.500 36c4 4 19 4 23 0-1 9-6 14.500-11.500 14.500S21.500 45 20.500 36z', '#6b3a22') + `<path d="M28 41.500h8" stroke="#f6c7a1" stroke-width="2.200"/>`)],
  ['Queue de cheval', '#b39bff', p('M44 12c12 0 14 14 8 30-1-9-4-14-10-17z', '#e0a23c') + man('#fad0ae', '#e3a981', '#0f8f88', p('M19 28c-2-18 8-21 14-21 10 0 14 8 12 20-3-3-5-8-6-11-6 4-13 5-18 4-1 3-1 5-2 8z', '#ffc65c') + eyes + brows + smile)],
  ['Bandana', '#5be08f', man('#c98a5e', '#a4683f', '#1f1b2c', p('M18 24c0-13 7-17 14-17s14 4 14 17c-9-4-19-4-28 0z', '#d81e3a') + '<path d="M25 13h.1M32 11h.1M39 13h.1M28 18h.1M36 18h.1" stroke="#fff" stroke-width="3"/>' + p('M45 21l9 1-3 4 4 5-10-4z', '#d81e3a') + eyes + brows + p('M25 38c3-3 5-2 7-1 2-1 4-2 7 1-3 1-5 1-7 .5-2 .5-4 .5-7-.5z', '#2a1a12') + `<path d="M29 43h6" ${thin}/>`)],
  ['Carré', '#ff8a4d', p('M15 44C10 10 24 5 32 5s22 5 17 39z', '#2a1420') + man('#e9b28c', '#c98863', '#ff5a9e', p('M20 27c-1-13 6-16 12-16s13 3 12 16c-4-6-6-8-8-9-3 4-10 7-16 9z', '#2a1420') + eyes + `<path d="M23 29l-2-1M41 29l2-1" ${thin}/>` + p('M28.500 39.500c1.500-1 2.500-1 3.500-.3 1-.7 2-.7 3.500.3-1 2.500-6 2.500-7 0z', '#d42a4e', 'stroke-width="1.500"'))],
  ['Casquette', '#dcec5a', man('#a8714a', '#83522f', '#2f6fd6', p('M19 22c0-11 6-15 13-15s13 4 13 15z', '#1f1b2c') + p('M17 20h32c5 1 7 3 7 5-9-1-28-1-38 1z', '#ff4f9e') + eyes + smile + '<path d="M22 46l10 13 10-13" fill="none" stroke="#ffd23f" stroke-width="2.600"/>')],
  ['Crête', '#5ee0ff', man('#f3bd97', '#d5946c', '#1f1b2c', p('M27 14L24 2l6 5 2-7 3 7 5-4-2 11c-3-2-8-2-11 0z', '#e8368f') + p('M20 28v-6l3-4M44 28v-6l-3-4', 'none', 'stroke="#6b3a22"') + eyes + brows + smirk + '<path d="M44 37v3" stroke="#ffd23f" stroke-width="3"/>' + p('M20 50l6 18M44 50l-6 18', 'none', 'stroke="#c9c2d6"'))],
  ['Voile', '#f3a6ff', p('M14 46C8 8 26 4 32 4s24 4 18 42l8 22H6z', '#0f8f88') + p('M36 5c12 1 20 9 14 41l8 22H42c6-20 4-46-6-63z', '#0b6b66', none) + p('M22 26c0-10 20-10 20 0v7c0 8-5 12-10 12s-10-4-10-12z', '#efc09b') + eyes + brows + smile],
  ['Robot', '#8d84a3', p(BODY, '#5a5470') + p('M26 44h12v8H26z', '#38334a') + '<path d="M32 12V5" stroke-width="3"/><circle cx="32" cy="4.500" r="3" fill="#ff4b4b"/>' + p('M14 14h36v30H14z', '#c9c2d6', 'stroke-linejoin="round"') + p('M40 14h10v30H34z', '#9d95b3', none) + p('M18 21h28v10H18z', '#17222e') + '<path d="M25 26h.1M39 26h.1" stroke="#5be08f" stroke-width="6"/>' + `<path d="M24 38h16M28 36v4M32 36v4M36 36v4" ${thin}/>` + p('M10 23h4v11h-4zM50 23h4v11h-4z', '#5a5470')],
  ['Tigre', '#2f6fd6', p(BODY, '#ffd23f') + p('M15 20L13 6l12 6h14l12-6-2 14c4 14-4 28-17 28S11 34 15 20z', '#ff9a4d') + p('M23 34c4-3 14-3 18 0 1 8-4 12-9 12s-10-4-9-12z', '#fff3e0', none) + '<path d="M32 12v8M26 13l1.500 5M38 13l-1.500 5M15 28l5 1M15 34l5-1M49 28l-5 1M49 34l-5-1" stroke-width="2.600"/><path d="M25 27v2M39 27v2" stroke-width="3.600"/>' + p('M29.500 34h5l-2.500 3z', '#e8368f', 'stroke-width="1.500"') + `<path d="M32 37v2.500c-1.500 2-4 2-5 .5M32 39.500c1.500 2 4 2 5 .5" ${thin}/>`],
];
export function drawn(n) {
  const f = FACES[n] ?? FACES[0], t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 64 64" class="face" aria-hidden="true"><path d="M0 0h64v64H0z" fill="${f[1]}"/><path d="M0 40L64 8v14L0 54zM0 64L64 32v8L16 64z" fill="#fff" opacity=".22"/><g stroke="#0c0a12" stroke-width="2.600" stroke-linejoin="round" stroke-linecap="round">${f[2]}</g></svg>`;
  return t.content.firstChild;
}
// Photo si on y a droit, sinon le personnage choisi.
export function face(p) {
  const src = p.local ?? (p.photo && `api/photo/${p.photo}`);
  if (!src) return drawn(p.skin ?? 0);
  const i = document.createElement('img'); i.className = 'face'; i.alt = ''; i.decoding = 'async'; i.onerror = () => i.replaceWith(drawn(p.skin ?? 0)); i.src = src;
  return i;
}
