// Mémoire permanente : comptes, amis, messages, kilomètres. Postgres si DATABASE_URL existe,
// sinon SQLite en mémoire (essais) : les mêmes requêtes servent aux deux.
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DAY = 86_400_000, KEEP = 90 * DAY, MAX_FRIENDS = 200, MAX_NOTES = 500; // messages par jour
const DAILY = 1_000_000, LISTED = 1000; // mètres comptés par jour au plus ; mètres pour entrer au classement
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, secret TEXT NOT NULL UNIQUE, name TEXT NOT NULL, skin INTEGER NOT NULL DEFAULT 0, photo TEXT, picture TEXT, metres BIGINT NOT NULL DEFAULT 0, shown INTEGER NOT NULL DEFAULT 1, seen BIGINT NOT NULL, day INTEGER NOT NULL DEFAULT 0, today BIGINT NOT NULL DEFAULT 0)`,
  'CREATE UNIQUE INDEX IF NOT EXISTS accounts_photo ON accounts (photo)',
  'CREATE INDEX IF NOT EXISTS accounts_metres ON accounts (metres)',
  `CREATE TABLE IF NOT EXISTS friends (a TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, b TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, state TEXT NOT NULL, at BIGINT NOT NULL, PRIMARY KEY (a, b))`,
  `CREATE TABLE IF NOT EXISTS notes (id TEXT PRIMARY KEY, src TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, dst TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, body TEXT NOT NULL, at BIGINT NOT NULL, seen INTEGER NOT NULL DEFAULT 0)`,
  'CREATE INDEX IF NOT EXISTS friends_b ON friends (b)',
  'CREATE INDEX IF NOT EXISTS notes_dst ON notes (dst, seen)', 'CREATE INDEX IF NOT EXISTS notes_pair ON notes (src, dst, at)',
];
async function connect(url) {
  if (url) {
    const { default: pg } = await import('pg');
    const pool = new pg.Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 8000, idleTimeoutMillis: 30_000, statement_timeout: 8000 });
    pool.on('error', e => console.error('base', e.message));
    return { later: true, all: async (q, v = []) => (await pool.query(q, v)).rows, close: () => pool.end() };
  }
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  return { all: async (q, v = []) => db.prepare(q.replace(/\$(\d+)/g, '?$1')).all(...v), close: () => db.close() };
}
const hash = k => createHash('sha256').update(k).digest('hex');
const clean = (v, max) => [...(typeof v === 'string' ? v : '').replace(/(?!\u200d)[\p{C}\p{Zl}\p{Zp}]/gu, ' ').replace(/(?<!\p{Extended_Pictographic}\ufe0f?|\p{Emoji_Modifier})\u200d|\u200d(?!\p{Extended_Pictographic})/gu, '').replace(/\s+/g, ' ').trim()].slice(0, max).join('');
export const SKINS = 12;
// Une photo est un petit JPEG carré déjà réduit par le téléphone (donc sans lieu ni date de prise de vue).
function picture(v) {
  if (typeof v !== 'string' || v.length > 60_000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(v)) return null;
  const b = Buffer.from(v.slice(23), 'base64');
  return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff && b.at(-2) === 0xff && b.at(-1) === 0xd9 ? b.toString('base64') : null;
}
export async function openStore(url, db) {
  db ??= await connect(url);
  for (const q of SCHEMA) await db.all(q);
  // Base créée avant ces colonnes.
  if (db.later) for (const c of ['day INTEGER', 'today BIGINT']) await db.all(`ALTER TABLE accounts ADD COLUMN IF NOT EXISTS ${c} NOT NULL DEFAULT 0`);
  const one = async (q, v) => (await db.all(q, v))[0];
  const card = r => ({ code: r.code, name: r.name, skin: Number(r.skin), photo: r.photo ?? null });
  const mine = r => ({ ...card(r), id: r.id, metres: Number(r.metres), shown: Number(r.shown) === 1 });
  const byKey = async key => (typeof key === 'string' && /^[\w-]{22,64}$/.test(key) ? one('SELECT id, code, name, skin, photo, metres, shown, seen FROM accounts WHERE secret = $1', [hash(key)]) : undefined);
  const link = (a, b) => one('SELECT state FROM friends WHERE a = $1 AND b = $2', [a, b]);
  const put = (a, b, state) => db.all('INSERT INTO friends (a, b, state, at) VALUES ($1, $2, $3, $4) ON CONFLICT (a, b) DO UPDATE SET state = excluded.state, at = excluded.at', [a, b, state, Date.now()]);
  const store = {
    persistent: !!url,
    async create(m) {
      const name = clean(m.name, 16) || 'Anonyme', key = randomBytes(18).toString('base64url');
      for (let i = 0; ; i++) {
        const code = Array.from({ length: 7 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
        try { await db.all('INSERT INTO accounts (id, code, secret, name, skin, seen) VALUES ($1, $2, $3, $4, $5, $6)', [randomUUID(), code, hash(key), name, skin(m.skin) ?? 0, Date.now()]); break; } catch (e) { if (i > 4) throw e; }
      }
      return { key, me: mine(await byKey(key)) };
    },
    async who(key) {
      const r = await byKey(key); if (!r) return null;
      if (Date.now() - Number(r.seen) > DAY / 24) await db.all('UPDATE accounts SET seen = $1 WHERE id = $2', [Date.now(), r.id]);
      return mine(r);
    },
    async update(id, m) {
      if ('name' in m) { const n = clean(m.name, 16); if (n) await db.all('UPDATE accounts SET name = $1 WHERE id = $2', [n, id]); }
      if (skin(m.skin) != null) await db.all('UPDATE accounts SET skin = $1, photo = NULL, picture = NULL WHERE id = $2', [m.skin, id]);
      if (typeof m.shown === 'boolean') await db.all('UPDATE accounts SET shown = $1 WHERE id = $2', [m.shown ? 1 : 0, id]);
      if (m.picture) { const p = picture(m.picture); if (!p) return null; await db.all('UPDATE accounts SET photo = $1, picture = $2 WHERE id = $3', [randomUUID(), p, id]); }
      return mine(await one('SELECT * FROM accounts WHERE id = $1', [id]));
    },
    // L'adresse d'une photo est impossible à deviner et n'est donnée qu'aux amis et au groupe.
    async photo(p) { const r = await one('SELECT picture FROM accounts WHERE photo = $1', [p]); return r?.picture ? Buffer.from(r.picture, 'base64') : null; },
    async erase(id) { for (const q of ['DELETE FROM notes WHERE src = $1 OR dst = $1', 'DELETE FROM friends WHERE a = $1 OR b = $1', 'DELETE FROM accounts WHERE id = $1']) await db.all(q, [id]); },
    async drive(id, metres) {
      const day = Math.floor(Date.now() / DAY), r = metres > 0 && await one('SELECT day, today FROM accounts WHERE id = $1', [id]); if (!r) return;
      const had = Number(r.day) === day ? Number(r.today) : 0, add = Math.min(Math.round(metres), Math.max(0, DAILY - had));
      await db.all('UPDATE accounts SET metres = metres + $1, seen = $2, day = $3, today = $4 WHERE id = $5', [add, Date.now(), day, had + add, id]);
    },
    // Classement public : prénom, avatar dessiné et kilomètres. Jamais la photo ni le code ami.
    // Arrondi au kilomètre : sinon, en le relisant sans cesse, on verrait qui roule et à quelle vitesse.
    async ranking(id) {
      const top = await db.all(`SELECT id, name, skin, metres FROM accounts WHERE shown = 1 AND metres >= ${LISTED} ORDER BY metres DESC, id LIMIT 100`);
      const me = await one('SELECT metres, shown FROM accounts WHERE id = $1', [id]), n = Number((await one(`SELECT COUNT(*) AS n FROM accounts WHERE shown = 1 AND metres >= ${LISTED}`)).n);
      const rank = me && Number(me.shown) && Number(me.metres) >= LISTED ? Number((await one('SELECT COUNT(*) AS n FROM accounts WHERE shown = 1 AND (metres > $1 OR (metres = $1 AND id < $2))', [Number(me.metres), id])).n) + 1 : null;
      return { total: n, rank, metres: Number(me?.metres ?? 0), top: top.map(r => ({ name: r.name, skin: Number(r.skin), metres: r.id === id ? Number(r.metres) : Math.floor(Number(r.metres) / 1000) * 1000, ...(r.id === id && { me: true }) })) };
    },
    async friends(id) {
      const rows = await db.all(`SELECT c.code, c.name, c.skin, c.photo, c.metres, c.shown, f.state,
        (SELECT COUNT(*) FROM notes n WHERE n.src = c.id AND n.dst = $1 AND n.seen = 0) AS fresh,
        (SELECT MAX(n.at) FROM notes n WHERE (n.src = c.id AND n.dst = $1) OR (n.src = $1 AND n.dst = c.id)) AS last
        FROM friends f JOIN accounts c ON c.id = f.b WHERE f.a = $1 AND f.state <> 'blocked' AND f.state <> 'refused' ORDER BY c.name LIMIT 400`, [id]);
      return rows.map(r => ({ ...card(r), ...(r.state !== 'ok' && { photo: null }), state: r.state, ...(r.state === 'ok' && { metres: Number(r.shown) ? Math.floor(Number(r.metres) / 1000) * 1000 : null }), fresh: Number(r.fresh), last: Number(r.last ?? 0) }));
    },
    // Demande d'ami. L'autre doit accepter avant tout message ; une demande croisée vaut accord.
    async ask(id, code) {
      const o = await one('SELECT id FROM accounts WHERE code = $1', [clean(code, 12).toUpperCase().replace(/[^A-Z0-9]/g, '')]);
      if (!o) return 'code'; if (o.id === id) return 'self';
      const [m, t] = await Promise.all([link(id, o.id), link(o.id, id)]);
      if (m?.state === 'ok') return 'ok';
      if (Number((await one('SELECT COUNT(*) AS n FROM friends WHERE a = $1', [id])).n) >= MAX_FRIENDS) return 'full';
      if (t?.state === 'blocked') { await put(id, o.id, 'sent'); return 'sent'; } // l'autre a bloqué : tout doit ressembler à une vraie demande
      if (t?.state === 'sent') { await put(id, o.id, 'ok'); await put(o.id, id, 'ok'); return 'ok'; }
      await put(id, o.id, 'sent'); await put(o.id, id, 'asked'); return 'sent';
    },
    async answer(id, code, what) {
      const o = await one('SELECT id FROM accounts WHERE code = $1', [code]); if (!o) return false;
      const m = await link(id, o.id); if (!m) return false;
      if (what === 'yes') { if (m.state !== 'asked') return false; await put(id, o.id, 'ok'); await put(o.id, id, 'ok'); return true; }
      // Refuser ou retirer bloque aussi les nouvelles demandes de cette personne ; la rajouter soi-même débloque.
      await db.all('DELETE FROM notes WHERE (src = $1 AND dst = $2) OR (src = $2 AND dst = $1)', [id, o.id]);
      if (m.state === 'sent') await db.all('DELETE FROM friends WHERE a = $1 AND b = $2', [id, o.id]); else await put(id, o.id, 'blocked');
      if (m.state !== 'blocked') await db.all("DELETE FROM friends WHERE a = $1 AND b = $2 AND state <> 'blocked'", [o.id, id]);
      // L'ancienne adresse de la photo ne doit plus s'ouvrir chez l'ex-ami.
      if (m.state === 'ok') for (const x of [id, o.id]) await db.all('UPDATE accounts SET photo = $1 WHERE id = $2 AND photo IS NOT NULL', [randomUUID(), x]);
      return true;
    },
    async talk(id, code, after = 0) {
      const o = await one('SELECT id FROM accounts WHERE code = $1', [code]);
      if (!o || (await link(id, o.id))?.state !== 'ok') return null;
      const rows = await db.all('SELECT id, src, body, at FROM notes WHERE ((src = $1 AND dst = $2) OR (src = $2 AND dst = $1)) AND at > $3 ORDER BY at DESC, id LIMIT 100', [id, o.id, after]);
      if (rows.some(r => r.src !== id)) await db.all('UPDATE notes SET seen = 1 WHERE src = $1 AND dst = $2 AND seen = 0', [o.id, id]);
      return rows.reverse().map(r => ({ id: r.id, mine: r.src === id, text: r.body, at: Number(r.at) }));
    },
    async write(id, code, body) {
      const o = await one('SELECT id FROM accounts WHERE code = $1', [code]), text = clean(body, 500);
      if (!text || !o || (await link(id, o.id))?.state !== 'ok') return null;
      const n = { id: randomUUID(), at: Date.now() };
      if (Number((await one('SELECT COUNT(*) AS n FROM notes WHERE src = $1 AND at > $2', [id, n.at - DAY])).n) >= MAX_NOTES) return 'slow';
      await db.all('INSERT INTO notes (id, src, dst, body, at) VALUES ($1, $2, $3, $4, $5)', [n.id, id, o.id, text, n.at]);
      return { ...n, mine: true, text };
    },
    async fresh(id) { return { notes: Number((await one('SELECT COUNT(*) AS n FROM notes WHERE dst = $1 AND seen = 0', [id])).n), asks: Number((await one("SELECT COUNT(*) AS n FROM friends WHERE a = $1 AND state = 'asked'", [id])).n) }; },
    async sweep() { await db.all('DELETE FROM notes WHERE at < $1', [Date.now() - KEEP]); await db.all('DELETE FROM accounts WHERE metres < 1000 AND seen < $1 AND id NOT IN (SELECT a FROM friends)', [Date.now() - 30 * DAY]); await db.all('DELETE FROM accounts WHERE seen < $1', [Date.now() - 365 * DAY]); },
    close: () => db.close(),
  };
  return store;
}
const skin = v => (Number.isInteger(v) && v >= 0 && v < SKINS ? v : null);
