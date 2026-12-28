// Vidéos à adresse secrète : illisibles sans la clé, dans le dépôt comme sur le site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { lock, hidden } from '../prives.js';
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
