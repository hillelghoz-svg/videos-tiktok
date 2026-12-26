// Range chaque voix en trois paquets, sans jamais la réencoder : les morceaux gardent exactement leurs octets.
// node tools/voix-paquets.mjs DOSSIER public/voix f1 m1 m2     (DOSSIER contient f1.mp3 et f1.json, écrits par tools/voix.py)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { paquet } from '../public/voice.js';
const [from, to, ...ids] = process.argv.slice(2);
for (const v of ids) {
  const index = JSON.parse(readFileSync(join(from, v + '.json'))), data = readFileSync(join(from, v + '.mp3')), out = {};
  for (const [k, [at, n]] of Object.entries(index)) { const p = out[paquet(k)] ??= { index: {}, parts: [], n: 0 }; p.index[k] = [p.n, n]; p.parts.push(data.subarray(at, at + n)); p.n += n; }
  mkdirSync(join(to, v), { recursive: true });
  for (const [name, p] of Object.entries(out)) { writeFileSync(join(to, v, name + '.mp3'), Buffer.concat(p.parts)); writeFileSync(join(to, v, name + '.json'), JSON.stringify(p.index)); console.log(v, name, p.parts.length, 'morceaux', p.n, 'octets'); }
}
