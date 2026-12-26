import test from 'node:test';
import assert from 'node:assert/strict';
import { along, against, abreast, remaining, track } from '../public/logic.js';
import { fresher, way, Stray } from '../public/guidage.js';
import { search, route } from '../geo.js';
import { brand } from '../enseignes.js';
import { startServer } from '../server.js';

const M = 111195, K = Math.cos(48 * Math.PI / 180), at = (x, y) => [2 + x / M / K, 48 + y / M], line = (...l) => l.map(p => at(...p));
const me = (x, y, o) => ({ lon: at(x, y)[0], lat: at(x, y)[1], speed: 14, heading: 0, acc: 8, age: 0, ...o });
// Fait rouler `f(seconde)` et rend les demandes : [seconde, sorte].
const ride = (l, f, secs, o, s = new Stray(o?.more)) => { const w = way({ line: line(...l), metres: 0, seconds: 1 }), out = []; for (let i = 0; i < secs; i++) { const k = s.step([w], f(i), 1e9 + i * 1000, o); if (k) out.push([i, k]); } return out; };
const L = [[0, 0], [0, 5000]], solo = { alone: true, goal: 5000 };

test('aller-retour et lacets : ma place suit mon sens et ma place d’avant', () => {
  const t = track(line([0, 0], [0, 1500], [-8, 1500], [-8, -1000]));
  for (let y = 100; y < 1400; y += 14) assert.ok(Math.abs(along(t, me(y % 4 ? -7 : 1, y), y * 100).at - y) < 2, `aller ${y}`);
  assert.ok(Math.abs(along(t, me(-1, 700, { heading: 180 }), 2e5).at - 2308) < 2, 'retour, malgré l’écart du GPS');
  // Même carrefour pris deux fois dans le même sens : la place d'avant décide.
  const b = track(line([0, 0], [0, 500], [300, 500], [300, 200], [5, 200], [5, 900])); along(b, me(0, 150), 0); assert.ok(along(b, me(4, 210), 1000).at < 260); assert.ok(remaining(b, me(4, 210)).at > 260);
  const s = track(line([0, 0], [0, 2000])); for (const p of [me(3, 0), me(3, 700, { heading: null }), me(40, 2100), me(300, 900)]) assert.deepEqual(along(s, p, 0), remaining(s, p), 'route simple : rien ne change');
});
test('recalcul : une rue voisine ou un GPS qui saute ne déclenche rien, un second écart repart vite', () => {
  assert.deepEqual(ride(L, i => me(45, i * 14), 120, solo), [], 'contre-allée, même sens'); assert.deepEqual(ride(L, i => me(i % 6 ? 4 : 70, i * 14), 120, solo), [], 'saut du GPS');
  const l = ride(L, i => me(i * 12, 1000, { speed: 12, heading: 90 }), 40, solo).map(x => x[0]); assert.ok(l[0] <= 6 && l[1] - l[0] <= 13, String(l));
});
test('à contresens : jamais sur un aller-retour ni la chaussée d’en face', () => {
  const t = track(line(...L)); assert.ok(against(t, me(3, 900, { heading: 180 }))); assert.ok(!against(t, me(3, 900)) && !against(t, me(3, 900, { heading: 90 })) && !against(t, me(3, 900, { heading: null })) && !against(t, me(50, 900, { heading: 180 })));
  assert.ok(!against(track(line([0, 0], [0, 900], [25, 900], [25, 0])), me(0, 300, { heading: 180 })));
  assert.ok(abreast(t, me(3, 900)) && !abreast(t, me(3, 900, { heading: 90 })) && !abreast(t, me(90, 900)), 'un pont qui croise ne compte pas');
});
test('nouvel itinéraire : vite quand on est seul, patient en groupe, jamais à l’arrêt', () => {
  assert.deepEqual(ride(L, i => me(0, i * 14), 300, solo), []);
  const miss = i => me(i * 10, 1000, { speed: 10, heading: 90 }); // quitte la route à t = 0
  assert.ok(ride(L, miss, 60, solo)[0][0] <= 7); const g = ride(L, miss, 60, { goal: 5000 })[0]; assert.ok(g[0] > 15 && g[0] < 25);
  assert.ok(ride(L, miss, 60, { goal: 5000, more: 8000 })[0][0] > g[0], 'le suiveur laisse passer le chef');
  assert.ok(ride(L, i => miss(i).lon && { ...miss(i), acc: 60 }, 60, solo)[0][0] > 30, 'GPS imprécis : on attend'); assert.ok(ride(L, i => ({ ...miss(i), acc: null }), 60, solo)[0][0] > 30);
  assert.deepEqual(ride(L, () => me(300, 900, { speed: 0, heading: null }), 1200, solo), [], 'garé loin du tracé');
  assert.deepEqual(ride(L, i => me(150, 900 + i % 9), 600, { alone: true, goal: 200 }), [], 'cherche une place');
  assert.deepEqual(ride(L, i => me(200, i * 5.2), 900, { goal: 5000 }).map(x => x[0]), [20, 50, 110, 290, 590, 890], 'route parallèle : relances de plus en plus espacées');
  assert.deepEqual(ride(L, i => me(0, 4000 - i * 14, { heading: 180 }), 20, solo), [[8, 'back']]); assert.equal(ride(L, i => me(0, 4000 - i * 14, { heading: 180 }), 60, { goal: 4000 })[0][0], 22);
  const s = new Stray(); assert.equal(ride(L, miss, 15, solo, s).length, 1); s.undo(); assert.equal(s.n, 0, 'rien n’est parti : on redemandera');
  assert.equal(fresher({ me: 'a', got: 0, members: [{ id: 'a' }] }, { lat: 1, lon: 1, acc: 7, at: 0 }, 1).members[0].acc, 7);
});
const faked = async (answer, f) => { const real = globalThis.fetch, seen = []; globalThis.fetch = async u => { seen.push(new URL(u)); const r = answer(new URL(u)); return new Response(JSON.stringify(r ?? {}), { status: r ? 200 : 400 }); }; try { await f(seen); } finally { globalThis.fetch = real; } };
test('cap envoyé en roulant ; refusé, le second essai part sans lui', async () => {
  const ok = { routes: [{ distance: 1000, duration: 60, legs: [], geometry: { coordinates: line([0, 0], [0, 1000]) } }] };
  await faked(u => (u.searchParams.has('bearings') ? null : ok), async seen => {
    assert.equal((await route({ lat: 48, lon: 2, speed: 14, heading: 222 }, { lat: 48.01, lon: 2 })).metres, 1000);
    assert.deepEqual(seen.map(u => [u.searchParams.get('bearings'), u.searchParams.get('radiuses')]), [['222,45;', '60;unlimited'], [null, null]]);
    seen.length = 0; for (const a of [{ speed: 2, heading: 90 }, { speed: 14, heading: null }]) await route({ lat: 48, lon: 2, ...a }, { lat: 48.01, lon: 2 }); assert.ok(seen.every(u => !u.searchParams.has('bearings')));
  });
});
test('« station service » : les plus proches, position exacte jamais envoyée, rien pendant la frappe', async () => {
  const p = (name, lat, o) => ({ name, lat: String(lat), lon: '12.21', category: 'amenity', type: 'fuel', address: { road: 'Rue A', town: 'Mende' }, ...o });
  await faked(u => (/nominatim/.test(u.host) ? [p('Loin', 44.55), p('', 44.525), p('Arrêt de bus', 44.52, { type: 'bus_stop' }), p('Milieu', 44.53)] : { features: [] }), async seen => {
    assert.deepEqual(await search('station service', 44.521, 12.214, true), []); assert.equal(seen.length, 0);
    assert.deepEqual((await search('Une station-service', 44.521, 12.214)).map(r => [r.name, r.where]), [['Station-service', 'Rue A, Mende'], ['Milieu', 'Rue A, Mende'], ['Loin', 'Rue A, Mende']]);
    assert.equal(seen.length, 1); assert.equal(seen[0].searchParams.get('bounded'), '1'); assert.equal(seen[0].searchParams.get('viewbox'), '12.10,44.60,12.30,44.40'); assert.ok(!/44\.521|12\.214/.test(seen[0].href));
    await search('rue de la station service', 44.521, 12.214); assert.ok(seen.length > 1 && !seen.at(-1).searchParams.has('bounded'), 'une vraie adresse reste une adresse');
  });
});
test('adresses : deux villes voisines, l’étranger d’abord quand on y est, le numéro avec sa rue', async () => {
  const f = (city, lat, score = .9, name = '10 Rue Pasteur') => ({ geometry: { coordinates: [2.25, lat] }, properties: { name, postcode: '9', city, score } }), w = (display_name, lat, importance = .1) => ({ name: '', display_name, lat, lon: 4.35, importance });
  let here = [f('Argenteuil', 48.95), f('Colombes', 48.92)], away = [w('10, Rue Pasteur, Colombes, Hauts-de-Seine, France', 48.9)], town = true;
  await faked(u => (/nominatim/.test(u.host) ? away : /reverse/.test(u.pathname) ? { features: town ? [{ properties: { citycode: '1' } }] : [] } : { features: here }), async () => {
    assert.deepEqual((await search('10 rue pasteur', 48.9, 2.2)).slice(0, 2).map(r => r.where), ['9 Colombes', '9 Argenteuil']);
    here = Array.from({ length: 12 }, (_, i) => f('Ville ' + i, 43 + i / 5)); away = [w('23, Corso Francia, Turin, Piémont, Italie', 45), w('24, Corso Francia, Turin, Piémont, Italie', 45.1)];
    const l = await search('corso francia', 48.9, 2.2); assert.equal(l.length, 8); assert.deepEqual(l.slice(6).map(r => r.name + ' ' + r.where), ['23 Corso Francia Turin, Piémont, Italie', '24 Corso Francia Turin, Piémont, Italie']);
    town = false; assert.equal((await search('rue neuve', 50.8, 4.3))[0].name, '23 Corso Francia', 'hors de France');
    town = true; here = [f('Lille', 50, .49, 'Rue de Bruxelles')]; assert.equal((await search('rue neuve 50', 48.9, 2.2))[0].name, '23 Corso Francia', 'rien de ressemblant en France');
  });
});
test('enseignes de France : chez nous, du plus proche au plus loin, sans rien demander à personne', async () => {
  const gap = (r, lat, lon) => Math.hypot(r.lat - lat, (r.lon - lon) * Math.cos(lat * Math.PI / 180)) * 111, cities = [[48.86, 2.35], [45.76, 4.83], [43.6, 1.44], [50.63, 3.06], [43.55, 7.01]];
  await faked(() => { throw new Error('aucune demande dehors'); }, async seen => {
    for (const [q, n, far] of [['noroto', 'Norauto', 40], ['lidl', 'Lidl', 12], ['macdo', "McDonald's", 5], ['leroy merlin', 'Leroy Merlin', 40], ['pharmacie', '', 3], ['station essence', '', 12]]) for (const [lat, lon] of cities) {
      const l = await search(q, lat, lon, true), d = l.map(r => gap(r, lat, lon)); assert.ok(l.length >= 4 && l.every(r => r.name.startsWith(n)), `${q} ${lat}`); assert.deepEqual(d, [...d].sort((a, b) => a - b), `${q} ${lat} : ordre`); assert.ok(d[0] < far, `${q} ${lat} : ${d[0]} km`);
    }
    assert.match((await search('lidl cannes', 48.86, 2.35))[0].where, /Cannes/); assert.deepEqual(await search('norauto', NaN, NaN, true), [], 'sans position, pas de magasin au hasard'); assert.equal(seen.length, 0);
  });
});
test('enseignes hors de France : mal écrites, les plus proches d’abord, dans la ville demandée ou juste à côté', async () => {
  for (const [q, n, rest = ''] of [['noroto', 'Norauto'], ['le roi merlin', 'Leroy Merlin'], ['un macdo à Nice', "McDonald's", 'Nice'], ['ochan', 'Auchan'], ['lidle', 'Lidl']]) assert.deepEqual(brand(q), { name: n, rest }, q);
  for (const q of ['Cannes', 'Menton', 'rue de Rivoli', 'gare de Nice', 'Lens', 'piscine', 'la plage']) assert.equal(brand(q), null, q);
  const p = (name, lat, city, o) => ({ geometry: { coordinates: [12, lat] }, properties: { name, city, osm_key: 'shop', osm_value: 'car_repair', countrycode: 'FR', ...o } }), t = (name, lat) => ({ geometry: { coordinates: [12, lat] }, properties: { name, postcode: '06400', city: name, score: .9 } });
  await faked(u => (/photon/.test(u.host) ? { features: /Cannes/.test(u.searchParams.get('q')) ? [] : [p('Norauto', 44, 'Loin'), p('Norauto', 43.6, 'Mandelieu'), p('Norauto', 43.601, 'Mandelieu', { osm_value: 'parking', osm_key: 'amenity' })] } : /reverse/.test(u.pathname) ? { features: [] } : { features: [t('Cannes', 43.55)] }), async seen => {
    assert.deepEqual((await search('noroto', 43.521, 12.014, true)).slice(0, 2).map(r => r.where), ['Mandelieu', 'Loin']); assert.ok(seen.every(u => !/43\.521|12\.014/.test(u.href)), 'position exacte jamais envoyée');
    assert.equal((await search('noroto cannes', 43.521, 12.014, true))[0].where, 'Mandelieu'); seen.length = 0; await search('12 rue des Lilas', 43.521, 12.014, true); assert.ok(!seen.some(u => /photon/.test(u.host)), 'une adresse ne part pas chez Photon');
  });
});
test('trois pannes sans tracé : on réessaie, de plus en plus rarement', async () => {
  let n = 0, down = true; const quiet = console.error; console.error = () => {};
  const geo = { search: async () => [], route: async () => { n++; if (down) throw new Error('504'); return { line: line(...L), metres: 5000, seconds: 300, steps: [] }; } }, s = await startServer({ base: null, tickMs: 20, geo });
  const until = async f => { for (let i = 0; i < 200; i++) { if (f()) return; await new Promise(r => setTimeout(r, 20)); } throw new Error('rien : ' + f); };
  try {
    const { WebSocket } = await import('ws'), ws = new WebSocket(`ws://localhost:${s.port}/live`), got = []; ws.on('message', (d, b) => b || got.push(JSON.parse(d))); await new Promise(r => ws.on('open', r));
    for (const m of [{ t: 'create', name: 'Ana' }]) ws.send(JSON.stringify(m)); await until(() => got.find(m => m.t === 'in')); for (const m of [{ t: 'pos', lat: 48, lon: 2, speed: 14, heading: 10 }, { t: 'dest', lat: 48.1, lon: 2, name: 'But' }]) ws.send(JSON.stringify(m));
    await until(() => s.groups.size && [...s.groups.values()][0].fails === 1); const g = [...s.groups.values()][0], waits = [];
    for (let i = 2; i < 7; i++) { g.planned = 0; await until(() => g.fails === i && !g.planning); waits.push(Math.round((g.planned + 5000 - Date.now()) / 1000)); }
    assert.deepEqual(waits, [30, 120, 240, 480, 480]); await until(() => got.at(-1).noRoute || got.some(m => m.noRoute)); down = false; g.planned = 0; await until(() => g.route); assert.equal(n, 7); assert.equal(g.fails, 0); ws.close();
  } finally { console.error = quiet; await s.close(); }
});
