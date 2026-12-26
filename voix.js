// Voix enregistrées : un morceau à la fois, pris dans les paquets de public/voix (voir tools/voix-paquets.mjs). Un prénom pèse 7 Ko, la voix entière 11 Mo.
import { open, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { paquet } from './public/voice.js';
export function clips(dir) {
  const lists = new Map(); // paquet -> où commence chaque morceau
  return async path => {
    const m = /^\/voix\/([a-z]\d)\/(@?[a-z0-9-]+)\.mp3$/.exec(path); if (!m || ['noyau', 'groupe'].includes(m[2])) return null; // « reste » ne part jamais d'un bloc : introuvable
    const [, id, k] = m, at = join(dir, 'voix', id, paquet(k));
    if (!lists.has(at)) lists.set(at, JSON.parse(await readFile(at + '.json')));
    const list = lists.get(at); if (!Object.hasOwn(list, k)) throw new Error('voix');
    const f = await open(at + '.mp3'); try { const b = Buffer.alloc(list[k][1]); await f.read(b, 0, b.length, list[k][0]); return b; } finally { await f.close(); }
  };
}
