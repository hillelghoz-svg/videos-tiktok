// Vidéos à adresse secrète : illisibles sans la clé, dans le dépôt comme sur le site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lock, hidden } from '../prives.js';
import { unlink } from 'node:fs/promises';
import { startServer } from '../server.js';
test('fichier privé : la bonne clé l’ouvre, une autre non', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'p-')) + '/', key = 'cle-d-essai-assez-longue-01', body = Buffer.from('une vidéo'.repeat(50));
  await writeFile(dir + 'essai', lock(body, key));
  assert.deepEqual(await hidden(`/p/${key}/essai.mp4`, dir), body);
  for (const p of [`/p/${key}x/essai.mp4`, `/p/${key}/autre.mp4`, '/p/essai.mp4', `/p/${key}/../essai.mp4`]) assert.equal(await hidden(p, dir), null, p);
});
test('site : rien sans la clé, et les fichiers du dépôt sont chiffrés', async () => {
  const s = await startServer({ base: null });
  try {
    for (const p of ['/p/', '/p/une-cle-au-hasard-0123456789/micro.mp4', '/p/une-cle-au-hasard-0123456789/localisation.mp4', '/prives/micro', '/p/x/micro.mp4']) assert.equal((await fetch(`http://localhost:${s.port}${p}`)).status, 404, p);
    for (const n of ['micro', 'localisation']) assert.ok(!(await readFile(new URL('../prives/' + n, import.meta.url))).subarray(0, 4000).includes('ftyp'));
  } finally { s.close(); }
});
test('la vidéo a le droit de se lire dans le navigateur, par morceaux aussi', async () => {
  const s = await startServer({ base: null }), key = 'cle-d-essai-assez-longue-02', at = new URL('../prives/essaitemporaire', import.meta.url);
  try {
    await writeFile(at, lock(Buffer.from('0123456789'), key)); const go = h => fetch(`http://localhost:${s.port}/p/${key}/essaitemporaire.mp4`, { headers: h });
    const r = await go({}); assert.equal(r.status, 200); assert.match(r.headers.get('content-security-policy'), /media-src 'self'/); assert.match(r.headers.get('x-robots-tag'), /noindex/); assert.equal(await r.text(), '0123456789');
    const m = await go({ range: 'bytes=2-4' }); assert.equal(m.status, 206); assert.equal(m.headers.get('content-range'), 'bytes 2-4/10'); assert.equal(await m.text(), '234'); assert.equal((await go({ range: 'bytes=50-' })).status, 416);
    assert.doesNotMatch((await fetch(`http://localhost:${s.port}/`)).headers.get('content-security-policy'), /media-src|unsafe-inline/, 'le reste du site garde sa règle');
  } finally { s.close(); await unlink(at).catch(() => {}); }
});
