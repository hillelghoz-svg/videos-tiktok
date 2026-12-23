// Pictogrammes au trait, 24 x 24.
const P = {
  essence: 'M4 21V5a2 2 0 012-2h6a2 2 0 012 2v16M3 21h12M7 7h4v4H7zM14 12h2a2 2 0 012 2v3a1.500 1.500 0 003 0V9l-3-3',
  pause: 'M8 5v14M16 5v14', attendez: 'M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18', ok: 'M5 13l5 5L20 7', devant: 'M4 12h15M13 6l6 6-6 6',
  merci: 'M12 20S4 15 4 9.500A4 4 0 0112 8a4 4 0 018 1.500C20 15 12 20 12 20z', cafe: 'M4 9h13v6a5 5 0 01-5 5H9a5 5 0 01-5-5zM17 10h2a2 2 0 010 5h-2M8 3v3M12 3v3',
  manger: 'M7 3v18M4 3v5a3 3 0 006 0V3M17 21V3c-3 2-4 6-3 10h3', toilettes: 'M7 6a1.500 1.500 0 100-3 1.500 1.500 0 000 3M5 9h4v6H8v6H6v-6H5zM17 6a1.500 1.500 0 100-3 1.500 1.500 0 000 3M17 9l-3 7h2v5h2v-5h2z',
  controle: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM12 8v5M12 16v.5', accident: 'M12 3l10 18H2zM12 10v5M12 18v.5', objet: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
  bouchon: 'M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v3M17 16v3', travaux: 'M9 4h6l4 16H5zM7.500 11h9M6.200 16h11.500M3 20h18',
  'v-d': 'M7 21v-8a4 4 0 014-4h8M14 4l5 5-5 5', 'v-g': 'M17 21v-8a4 4 0 00-4-4H5M10 4L5 9l5 5', 'v-ld': 'M9 21v-7l7-8M9.500 6H16v6.500', 'v-lg': 'M15 21v-7L8 6M14.500 6H8v6.500', 'v-u': 'M7 21V9a5 5 0 0110 0v8M13 13l4 4 4-4', 'v-r': 'M10 21v-4M10 17a5 5 0 100-10 5 5 0 000 10M14 8l5-5M19 8V3h-5', 'v-fin': 'M5 21V4h13l-3 4 3 4H5',
  tout: 'M4 9.500v5h3.500L12 19V5L7.500 9.500zM15.500 9a4 4 0 010 6M18 6a8 8 0 010 12', important: 'M4 9.500v5h3.500L12 19V5L7.500 9.500zM15.500 9a4 4 0 010 6', alertes: 'M4 9.500v5h3.500L12 19V5L7.500 9.500zM17.500 6v7M17.500 17v.5', muet: 'M4 9.500v5h3.500L12 19V5L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5',
  ajout: 'M9 11.500a3.500 3.500 0 100-7 3.500 3.500 0 000 7M2.500 20c.5-4 3-6 6.500-6 1.500 0 2.800.4 3.900 1M18 13v8M14 17h8',
  etoile: 'M12 3l2.700 5.700 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.8z', maison: 'M3 11l9-8 9 8M6 9v11h12V9M10 20v-6h4v6', travail: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16',
  drapeau: 'M5 21V4h13l-3 4 3 4H5', but: 'M12 21s7-6 7-12a7 7 0 10-14 0c0 6 7 12 7 12zM12 11a2 2 0 100-4 2 2 0 000 4', sos: 'M12 3a9 9 0 100 18 9 9 0 000-18M12 7v6M12 16.500v.5',
};
// Objets en 3D (tools/images.py) : tout ce qui n'est pas dans la liste reste un pictogramme au trait.
const SOLID = new Set(['controle', 'accident', 'objet', 'bouchon', 'travaux', 'essence', 'cafe', 'manger', 'toilettes', 'maison', 'travail', 'pause', 'attendez', 'devant', 'merci', 'ok', 'sos', 'drapeau']);
const svg = (d, attr) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', attr); p.setAttribute('d', d); s.append(p); return s; };
export function solid(k) { const i = document.createElement('img'); i.className = 'i3'; i.alt = ''; i.draggable = false; i.decoding = 'async'; i.src = `img/i-${k}.webp?v=1`; return i; }
export const icon = k => (SOLID.has(k) ? solid(k) : svg(P[k], 'i'));
// Véhicule en 3D, peint en blanc : la couleur choisie (--c) est appliquée par la feuille de style.
export const car = (k, top) => { const s = document.createElement('span'); s.className = `veh ${top ? 't' : 'v'}-${['auto', 'van', 'moto', 'scoot'].includes(k) ? k : 'auto'}`; return s; };
