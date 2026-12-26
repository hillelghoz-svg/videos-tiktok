// Ce qu'il faut garder sur le téléphone pour ouvrir l'application sans réseau : la page, puis tout ce qu'elle appelle. La liste se lit dans les fichiers, elle ne s'écrit jamais à la main.
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { join, posix } from 'node:path';
const LINKS = { '.html': /<(?:script|link)\b[^>]*?(?:src|href)="([^":#]+\.(?:js|css))"/g, '.js': /(?:\bfrom|\bimport|\b(?:addModule|script)\()\s*\(?\s*'((?:\.{1,2}\/)?[\w./-]+\.m?js)'/g, '.css': /url\(['"]?([^'")?:]+\.woff2)['"]?\)/g };
export function shell(dir) {
  const read = new Map(); let last = null, at = 0;
  async function one(name) {
    const s = await stat(join(dir, name)), key = `${s.mtimeMs}|${s.size}`, old = read.get(name); if (old?.key === key) return old;
    const body = await readFile(join(dir, name)), kind = LINKS[posix.extname(name)], text = kind ? body.toString() : '';
    // Un module nomme ses voisins depuis son dossier ; addModule, depuis la page. Tout est à la racine : même résultat.
    const calls = kind ? [...text.matchAll(kind)].map(m => posix.join(posix.dirname(name), m[1])) : [];
    const pics = [...text.matchAll(/(?:src="|url\()(img\/[\w.-]+\?v=\d+)/g)].map(m => m[1]);
    const it = { key, print: createHash('sha256').update(body).digest('hex'), calls, pics }; read.set(name, it); return it;
  }
  async function build() {
    const files = new Map(), pics = new Set(), todo = ['index.html'];
    for (const name of todo) { if (files.has(name)) continue; const f = await one(name); files.set(name, f.print); f.calls.forEach(c => todo.push(c)); f.pics.forEach(p => pics.add(p)); }
    const list = [...files].map(([n, p]) => [n === 'index.html' ? './' : n, p]);
    return { version: createHash('sha256').update(JSON.stringify(list)).digest('hex').slice(0, 16), files: list, pics: [...pics] };
  }
  return () => { if (!last || Date.now() - at > 1000) { at = Date.now(); last = build(); last.catch(() => { last = null; }); } return last; };
}
