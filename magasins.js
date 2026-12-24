// Magasins et enseignes de France, chez nous (data/magasins.br, tiré d'Overture Maps par tools/magasins/) : rien à demander à personne, et toujours du plus proche au plus loin.
import { readFile } from 'node:fs/promises';
import { brotliDecompress } from 'node:zlib';
import { promisify } from 'node:util';
import { brand, debut } from './enseignes.js';
export const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const KIND = { F: ['Station-service', 'station|stations|essence|station service|station essence|carburant|pompe a essence|diesel'], P: ['Pharmacie', 'pharmacie|pharmacies'], B: ['Boulangerie', 'boulangerie|boulangeries|boulanger patissier|du pain'], S: ['Supermarché', 'supermarche|supermarches|courses|faire les courses'] };
const need = new Map(Object.entries(KIND).flatMap(([k, [, w]]) => w.split('|').map(x => [x, k])));
const VILLE = /^(orange|mercure|cassis|vence|gap|gan|leon|etain|patay|lacoste|cora|aubert|casino)$/; // des communes portent ce nom
const SIDE = /\b(location|voyages?|traiteur|spectacles|manege|drive|parapharmacie|optique|optic|station|service|banque|assurances?|culturel|billetterie|pro|vacances|fleurs|recharge|lavage|kiosque)\b/;
const SUPER = /^ (lidl|aldi|carrefour( market| city| contact| express)?|auchan( supermarche)?|e leclerc|intermarche( super| hyper| contact| express)?|super u|hyper u|u express|casino|casino shop|petit casino|monoprix|franprix|netto|cora|supermarche match|spar|vival|biocoop|grand frais|naturalia|colruyt|g20|proxi|utile) $/;
let ready; // { names, keys, buf, at, lat, lon, chain, kind }
// Le texte reste en un seul bloc, avec la place de chaque ligne : 300 000 lieux pour une vingtaine de mégaoctets.
const open = () => (ready ??= readFile(new URL('./data/magasins.br', import.meta.url)).then(promisify(brotliDecompress)).then(buf => {
  const cut = buf.indexOf('\n\n'), names = buf.subarray(0, cut).toString().split('\n'); let n = 1; for (let i = cut + 2; (i = buf.indexOf(10, i)) >= 0; i++) n++;
  const d = { buf, names, keys: names.map(x => ` ${plain(x)} `), at: new Uint32Array(n + 1), lat: new Int32Array(n), lon: new Int32Array(n), chain: new Uint16Array(n), kind: new Uint8Array(n), n };
  let p = cut + 2;
  const num = () => { let v = 0, s = 1; if (buf[p] === 45) { s = -1; p++; } while (buf[p] !== 9) v = v * 10 + buf[p++] - 48; p++; return v * s; };
  for (let i = 0; i < n; i++) { d.chain[i] = num(); d.kind[i] = buf[p]; p += 2; d.lat[i] = num(); d.lon[i] = num(); d.at[i] = p; const e = buf.indexOf(10, p); p = e < 0 ? buf.length + 1 : e + 1; }
  const sup = new Set(d.keys.flatMap((k, i) => (SUPER.test(k) ? [i] : []))); for (let i = 0; i < n; i++) if (d.kind[i] === 45 && sup.has(d.chain[i])) d.kind[i] = 83; // le fichier ne dit pas « supermarché »
  d.at[n] = buf.length + 1; return d;
}).catch(e => { ready = null; throw e; }));
const line = (d, i) => { let e = d.buf.indexOf(10, d.at[i]); if (e < 0) e = d.buf.length; const [n, a, l] = d.buf.subarray(d.at[i], e).toString().split('\t'), c = d.names[d.chain[i]]; return { name: n || (c[0] === '=' ? KIND[c[1]][0] : c), where: [a, l].filter(Boolean).join(', '), town: plain(l), lat: d.lat[i] / 1e4, lon: d.lon[i] / 1e4, chain: d.chain[i] }; };
const apart = (a, b) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180)) * 111;
/** Quelles enseignes sont voulues : { ids, kind, rest, sure } ou null. `sure` : reconnue, donc inutile de chercher des adresses. */
function wanted(d, q) {
  const text = plain(q).replace(/^(?:(?:un|une|le|la|les|des|au|aux|chez|du) )+(?=.{3})/, '').replace(/ (?:la |le )?(?:plus )?proches?$/, ''), kind = need.get(text);
  if (kind) return { kind: kind.charCodeAt(0), rest: '', sure: true };
  { const w = text.split(' '); for (let n = Math.min(4, w.length - 1); n; n--) { const k = need.get(w.slice(0, n).join(' ')); if (k) { const rest = w.slice(n).join(' '), hit = rest.length > 2 && !VILLE.test(rest) && brand(rest), of = hit && !hit.rest && (` ${plain(hit.name)} `.includes(` ${rest} `) || (rest.length > 4 && plain(hit.name).startsWith(rest))); // « boulangerie paul », « station total »
    if (of) { const b = plain(hit.name), ids = new Set(d.keys.flatMap((x, i) => (x.includes(` ${b} `) ? [i] : []))); if (ids.size) return { ids, kind: k.charCodeAt(0), rest: '', sure: true }; } return { kind: k.charCodeAt(0), rest: w.slice(n).join(' ').replace(/^(?:a|de|du|vers|pres de) /, ''), sure: true }; } } } // « pharmacie toulon »
  const all = f => { const s = new Set(); d.keys.forEach((k, i) => { if (d.names[i][0] !== '=' && f(k)) s.add(i); }); return s; };
  // Une enseigne bien écrite, même longue (« Carrefour Market »), puis ce qu'on reconnaît à l'oreille, puis un début de mot.
  const words = text.split(' '), family = k => all(x => x.startsWith(k) && (x === k || !SIDE.test(x.slice(k.length)))); // « Carrefour » : pas ses voyages ni sa bijouterie
  for (let n = Math.min(5, words.length); n; n--) { const k = ` ${words.slice(0, n).join(' ')} `; if (k.length > 3 && d.keys.includes(k)) return { ids: family(k), rest: words.slice(n).join(' ').replace(/^(?:a|de|du|vers|pres de) /, ''), sure: true }; }
  const hit = brand(q); if (hit) { const k = ` ${plain(hit.name)} `, ids = family(k); if (ids.size) return { ids, rest: plain(hit.rest), sure: true }; }
  if (text.length < 3) return null; let ids = all(k => k.includes(' ' + text)); const guess = !ids.size && debut(text); if (guess) ids = family(` ${plain(guess)} `); return ids.size ? { ids, rest: '', sure: false } : null;
}
/** Les plus proches d'ici. `where` : retrouve une ville (« lidl cannes ») quand aucun magasin n'y est. Sans position : la ville seulement. */
export async function near(q, lat, lon, max = 8, where) {
  const d = await open(), w = wanted(d, q); if (!w) return null;
  const nearest = (from, far, town) => {
    const cos = Math.cos(from.lat * Math.PI / 180), y = from.lat * 1e4, x = from.lon * 1e4, lim = far * 90.1, best = []; let worst = lim * lim;
    for (let i = 0; i < d.n; i++) {
      if ((w.kind && d.kind[i] !== w.kind) || (w.ids && !w.ids.has(d.chain[i]))) continue;
      const a = d.lat[i] - y, b = (d.lon[i] - x) * cos, s = a * a + b * b; if (s >= worst || (town && !town.test(line(d, i).town))) continue;
      let k = best.length; while (k && best[k - 1][0] > s) k--; best.splice(k, 0, [s, i]); if (best.length > 40) { best.pop(); worst = best.at(-1)[0]; }
    }
    // Plusieurs lignes au même endroit (le magasin, son rayon voyages, son drive) : la plus simple.
    const out = []; for (const [, i] of best) { const r = line(d, i), k = out.findIndex(o => apart(o, r) < .2 && (w.kind ? apart(o, r) < .04 : true)); if (k < 0) out.push(r); else if (r.name.length < out[k].name.length) out[k] = r; }
    return out.sort((a, b) => apart(from, a) - apart(from, b));
  };
  let city; const here = Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null; let l;
  if (w.rest) {
    for (const end of ['( \\d.*)?$', '']) if (!l?.length) l = nearest(here ?? { lat: 46.6, lon: 2.4 }, 2000, new RegExp('^' + w.rest + end)); // « pau » avant « pauillac »
    if (!l.length) { const c = await where?.(w.rest); if (!c) return null; l = nearest(c, 40); city = true; }
  } else if (here) { if (w.kind && w.ids && !nearest(here, 60).length) w.kind = 0; l = nearest(here, w.sure ? 150 : 40); if (!l.length && w.sure && w.ids) l = nearest(here, 2000); } else return w.sure ? { list: [], sure: true } : null; // sans position, « le plus proche » n'a pas de sens
  return l.length ? { list: l.slice(0, max).map(({ town, chain, ...r }) => ({ ...r, ...(!city && { proche: true }) })), sure: w.sure } : null;
}
