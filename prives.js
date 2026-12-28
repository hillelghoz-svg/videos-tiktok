// Fichiers montrés à une seule personne (les vidéos demandées par le Play Store). Ce dépôt est public : ils y sont chiffrés,
// et la clé n'est que dans l'adresse, /p/<clé>/<nom>. Sans elle, le site répond comme si rien n'existait.
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const DIR = fileURLToPath(new URL('./prives/', import.meta.url)), sha = (...a) => { const h = createHash('sha256'); for (const x of a) h.update(x); return h.digest(); };
const print = key => sha('empreinte ', key), kept = new Map();
export function lock(body, key) { // empreinte de la clé (32), départ (12), sceau (16), puis le fichier
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', sha('fichier ', key), iv), out = Buffer.concat([c.update(body), c.final()]);
  return Buffer.concat([print(key), iv, c.getAuthTag(), out]);
}
export function unlock(b, key) {
  if (!timingSafeEqual(b.subarray(0, 32), print(key))) return null; // mauvaise clé : on s'arrête là, sans rien déchiffrer
  const d = createDecipheriv('aes-256-gcm', sha('fichier ', key), b.subarray(32, 44)); d.setAuthTag(b.subarray(44, 60));
  return Buffer.concat([d.update(b.subarray(60)), d.final()]);
}
export async function hidden(path, dir = DIR) {
  const [, key, name] = /^\/p\/([\w-]{20,60})\/([a-z]{1,20})\.mp4$/.exec(path) ?? []; if (!name) return null;
  const at = dir + name; if (!kept.has(at)) { const b = await readFile(at).catch(() => null); if (!b) return null; kept.set(at, b); }
  return unlock(kept.get(at), key);
}
