// Mémoire permanente : comptes, amis, messages, kilomètres. Postgres si DATABASE_URL existe,
// sinon SQLite en mémoire (essais) : les mêmes requêtes servent aux deux.
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { memory, TABLES as RESPECT } from './respect.js';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DAY = 86_400_000, KEEP = 90 * DAY, MAX_FRIENDS = 200, MAX_INVITES = 10, MAX_NOTES = 500; // messages par jour
const DAILY = 1_000_000, LISTED = 1000; // mètres comptés par jour au plus ; mètres pour entrer au classement
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, secret TEXT NOT NULL UNIQUE, name TEXT NOT NULL, skin INTEGER NOT NULL DEFAULT 0, photo TEXT, picture TEXT, metres BIGINT NOT NULL DEFAULT 0, shown INTEGER NOT NULL DEFAULT 1, seen BIGINT NOT NULL, day INTEGER NOT NULL DEFAULT 0, today BIGINT NOT NULL DEFAULT 0)`,
  'CREATE UNIQUE INDEX IF NOT EXISTS accounts_photo ON accounts (photo)',
  'CREATE INDEX IF NOT EXISTS accounts_metres ON accounts (metres)',
  `CREATE TABLE IF NOT EXISTS friends (a TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, b TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, state TEXT NOT NULL, at BIGINT NOT NULL, PRIMARY KEY (a, b))`,
  `CREATE TABLE IF NOT EXISTS notes (id TEXT PRIMARY KEY, src TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, dst TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, body TEXT NOT NULL, at BIGINT NOT NULL, seen INTEGER NOT NULL DEFAULT 0)`,
  'CREATE INDEX IF NOT EXISTS friends_b ON friends (b)',
  `CREATE TABLE IF NOT EXISTS outings (id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, title TEXT NOT NULL, at BIGINT NOT NULL, place TEXT NOT NULL, lat DOUBLE PRECISION, lon DOUBLE PRECISION, body TEXT NOT NULL, code TEXT, cancelled INTEGER NOT NULL DEFAULT 0, made BIGINT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS comers (outing TEXT NOT NULL REFERENCES outings(id) ON DELETE CASCADE, account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, answer TEXT NOT NULL, at BIGINT NOT NULL, PRIMARY KEY (outing, account))`,
  'CREATE INDEX IF NOT EXISTS comers_account ON comers (account)', 'CREATE INDEX IF NOT EXISTS outings_owner ON outings (owner)',
  'CREATE INDEX IF NOT EXISTS notes_dst ON notes (dst, seen)', 'CREATE INDEX IF NOT EXISTS notes_pair ON notes (src, dst, at)',
  ...RESPECT,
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
// Prénom : une seule écriture pour un même mot, rien d'invisible, pas d'accents empilés. Sinon on pourrait se faire passer pour quelqu'un d'autre.
export const firstName = v => {
  const n = [...(typeof v === 'string' ? v : '').normalize('NFKC').replace(/[\p{Zl}\p{Zp}\t\n\r]/gu, ' ').replace(/[\p{C}\p{Default_Ignorable_Code_Point}\u2800]/gu, '').replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/\s+/g, ' ').trim()].slice(0, 16).join('').trim();
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(n) ? n : '';
};
export const SKINS = 16;
// Une photo est un petit JPEG carré déjà réduit par le téléphone (donc sans lieu ni date de prise de vue).
function picture(v) {
  if (typeof v !== 'string' || v.length > 60_000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(v)) return null;
  const b = Buffer.from(v.slice(23), 'base64');
  return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff && b.at(-2) === 0xff && b.at(-1) === 0xd9 ? b.toString('base64') : null;
}
// Déménagement vers une autre base (NEON_URL) : tout est copié une seule fois, l'ancienne n'est jamais modifiée.
const TABLES = { accounts: 'id', friends: 'a, b', notes: 'id', outings: 'id', comers: 'outing, account', blocks: 'a, b', reports: 'id' }, NEW = ['blocks', 'reports']; // dans cet ordre : une ligne ne peut citer qu'un compte déjà copié
export async function move(from, to) {
  await to.all('CREATE TABLE IF NOT EXISTS moved (at BIGINT NOT NULL)');
  if ((await to.all('SELECT at FROM moved')).length) return null;
  const old = typeof from === 'string' ? await connect(from) : from, count = {};
  try {
    for (const [t, key] of Object.entries(TABLES)) {
      // Une base plus ancienne n'a pas encore ces tables-là.
      if (NEW.includes(t) && await old.all(`SELECT 1 FROM ${t} LIMIT 1`).then(() => false, e => { if (e.code !== '42P01') throw e; return true; })) continue;
      count[t] = 0;
      for (let rows; (rows = await old.all(`SELECT * FROM ${t} ORDER BY ${key} LIMIT 200 OFFSET ${count[t]}`)).length; count[t] += rows.length) {
        const names = Object.keys(rows[0]), v = rows.flatMap(r => names.map(n => r[n]));
        await to.all(`INSERT INTO ${t} (${names.join(', ')}) VALUES ${rows.map((_, i) => `(${names.map((_, j) => '$' + (i * names.length + j + 1)).join(', ')})`).join(', ')} ON CONFLICT DO NOTHING`, v);
      }
      const kept = Number((await to.all(`SELECT COUNT(*) AS n FROM ${t}`))[0].n);
      if (kept < count[t]) throw new Error(`copie incomplète : ${t} ${kept}/${count[t]}`);
    }
    await to.all('INSERT INTO moved (at) VALUES ($1)', [Date.now()]);
    console.log('base copiée', JSON.stringify(count));
  } finally { if (typeof from === 'string') await old.close(); }
  return count;
}
export async function openStore(url, db, from) {
  db ??= await connect(url);
  for (const q of SCHEMA) await db.all(q);
  // Base créée avant ces colonnes.
  if (db.later) for (const c of ['day INTEGER', 'today BIGINT']) await db.all(`ALTER TABLE accounts ADD COLUMN IF NOT EXISTS ${c} NOT NULL DEFAULT 0`);
  if (from) await move(from, db);
  const one = async (q, v) => (await db.all(q, v))[0];
  const card = r => ({ code: r.code, name: r.name, skin: Number(r.skin), photo: r.photo ?? null });
  const mine = r => ({ ...card(r), id: r.id, metres: Number(r.metres), shown: Number(r.shown) === 1 });
  const byKey = async key => (typeof key === 'string' && /^[\w-]{22,64}$/.test(key) ? one('SELECT id, code, name, skin, photo, metres, shown, seen FROM accounts WHERE secret = $1', [hash(key)]) : undefined);
  const link = (a, b) => one('SELECT state FROM friends WHERE a = $1 AND b = $2', [a, b]);
  const put = (a, b, state) => db.all('INSERT INTO friends (a, b, state, at) VALUES ($1, $2, $3, $4) ON CONFLICT (a, b) DO UPDATE SET state = excluded.state, at = excluded.at', [a, b, state, Date.now()]);
  const store = {
    persistent: !!url, ...memory(db, one, clean, () => store),
    async create(m) {
      const name = firstName(m.name) || 'Anonyme', key = randomBytes(18).toString('base64url');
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
      if ('name' in m) { const n = firstName(m.name); if (n) await db.all('UPDATE accounts SET name = $1 WHERE id = $2', [n, id]); }
      if (skin(m.skin) != null) await db.all('UPDATE accounts SET skin = $1, photo = NULL, picture = NULL WHERE id = $2', [m.skin, id]);
      if (typeof m.shown === 'boolean') await db.all('UPDATE accounts SET shown = $1 WHERE id = $2', [m.shown ? 1 : 0, id]);
      if (m.picture) { const p = picture(m.picture); if (!p) return null; await db.all('UPDATE accounts SET photo = $1, picture = $2 WHERE id = $3', [randomUUID(), p, id]); }
      return mine(await one('SELECT * FROM accounts WHERE id = $1', [id]));
    },
    // L'adresse d'une photo est impossible à deviner et n'est donnée qu'aux amis et au groupe.
    async photo(p) { const r = await one('SELECT picture FROM accounts WHERE photo = $1', [p]); return r?.picture ? Buffer.from(r.picture, 'base64') : null; },
    async erase(id) { await store.forget(id); for (const q of ['DELETE FROM notes WHERE src = $1 OR dst = $1', 'DELETE FROM friends WHERE a = $1 OR b = $1', 'DELETE FROM accounts WHERE id = $1']) await db.all(q, [id]); },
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
        FROM friends f JOIN accounts c ON c.id = f.b WHERE f.a = $1 AND f.state <> 'blocked' AND f.state <> 'refused' ORDER BY CASE f.state WHEN 'ok' THEN 0 WHEN 'sent' THEN 1 ELSE 2 END, c.name LIMIT 400`, [id]);
      return rows.map(r => ({ ...card(r), ...(r.state !== 'ok' && { photo: null }), state: r.state, ...(r.state === 'ok' && { metres: Number(r.shown) ? Math.floor(Number(r.metres) / 1000) * 1000 : null }), fresh: Number(r.fresh), last: Number(r.last ?? 0) }));
    },
    // Demande d'ami. L'autre doit accepter avant tout message ; une demande croisée vaut accord.
    async ask(id, code) {
      const o = await one('SELECT id FROM accounts WHERE code = $1', [clean(code, 12).toUpperCase().replace(/[^A-Z0-9]/g, '')]);
      if (!o) return 'code'; if (o.id === id) return 'self';
      if ((await store.blocks(id)).has(o.id)) return 'blocked';
      if ((await store.blocks(o.id)).has(id)) { await put(id, o.id, 'sent'); return 'sent'; } // comme ci-dessous : rien ne le lui dit
      const [m, t] = await Promise.all([link(id, o.id), link(o.id, id)]);
      if (m?.state === 'ok') return 'ok';
      if (Number((await one("SELECT COUNT(*) AS n FROM friends WHERE a = $1 AND state IN ('ok', 'sent')", [id])).n) >= MAX_FRIENDS) return 'full'; // les refus et les demandes d'inconnus ne prennent pas de place
      if (t?.state === 'blocked') { await put(id, o.id, 'sent'); return 'sent'; } // l'autre a bloqué : tout doit ressembler à une vraie demande
      if (t?.state === 'sent') { await put(id, o.id, 'ok'); await put(o.id, id, 'ok'); return 'ok'; }
      await put(id, o.id, 'sent');
      // Déjà trop de demandes en attente chez l'autre : celle-ci ne s'y ajoute pas, et rien ne le dit.
      if (t || Number((await one("SELECT COUNT(*) AS n FROM friends WHERE a = $1 AND state = 'asked'", [o.id])).n) < MAX_FRIENDS) await put(o.id, id, 'asked');
      return 'sent';
    },
    async answer(id, code, what) {
      const o = await one('SELECT id FROM accounts WHERE code = $1', [code]); if (!o) return false;
      const m = await link(id, o.id); if (!m) return false;
      if (what === 'yes') { if (m.state !== 'asked') return false; await put(id, o.id, 'ok'); await put(o.id, id, 'ok'); return true; }
      // Refuser ou retirer bloque aussi les nouvelles demandes de cette personne ; la rajouter soi-même débloque.
      await db.all('DELETE FROM notes WHERE (src = $1 AND dst = $2) OR (src = $2 AND dst = $1)', [id, o.id]);
      if (m.state === 'sent') await db.all('DELETE FROM friends WHERE a = $1 AND b = $2', [id, o.id]); else await put(id, o.id, 'blocked');
      if (m.state !== 'blocked') await db.all("DELETE FROM friends WHERE a = $1 AND b = $2 AND state <> 'blocked'", [o.id, id]);
      for (const [x, y] of [[id, o.id], [o.id, id]]) await db.all("DELETE FROM comers WHERE account = $1 AND answer = 'invited' AND outing IN (SELECT id FROM outings WHERE owner = $2)", [x, y]);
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
    /* Sorties prévues. Le lien vaut invitation : son numéro est impossible à deviner. */
    async outing(o, id) {
      const r = await one('SELECT o.*, a.name AS host, a.skin AS face FROM outings o JOIN accounts a ON a.id = o.owner WHERE o.id = $1', [o]); if (!r || (id && await store.barred(id, r.owner))) return null;
      const all = await db.all("SELECT c.account, c.answer, a.name, a.skin FROM comers c JOIN accounts a ON a.id = c.account WHERE c.outing = $1 ORDER BY c.at LIMIT 60", [o]);
      const own = r.owner === id, me = all.find(c => c.account === id)?.answer, there = all.filter(c => c.answer !== 'out' && (own || c.answer !== 'invited')); // « invité » n'est pas une réponse : seul l'organisateur le voit
      const soon = Date.now() > Number(r.at) - 3 * 3600_000 && Date.now() < Number(r.at) + 12 * 3600_000;
      return { id: r.id, title: r.title, at: Number(r.at), place: r.place, ...(r.lat != null && { lat: Number(r.lat), lon: Number(r.lon) }), text: r.body, host: r.host, skin: Number(r.face), n: there.filter(c => c.answer === 'yes').length, ...(own && { own }), ...(me && { me }), ...(Number(r.cancelled) && { cancelled: true }),
        // Les prénoms ne sont montrés qu'après avoir répondu ; le code du convoi, à ceux qui viennent et le jour même.
        ...((own || (me && !['out', 'invited'].includes(me))) && { people: there.map(c => ({ name: c.name, skin: Number(c.skin), answer: c.answer, ...(own && c.account !== id && { ref: hash(o + c.account).slice(0, 16) }) })) }),
        ...(r.code && soon && (own || me === 'yes' || me === 'maybe') && { code: r.code }) };
    },
    async outings(id) {
      const l = await db.all("SELECT id FROM outings WHERE at > $2 AND (owner = $1 OR id IN (SELECT outing FROM comers WHERE account = $1 AND answer NOT IN ('no', 'out', 'invited')) OR (cancelled = 0 AND id IN (SELECT outing FROM comers WHERE account = $1 AND answer = 'invited'))) ORDER BY at LIMIT 30", [id, Date.now() - DAY / 2]);
      return Promise.all(l.map(r => store.outing(r.id, id)));
    },
    async plan(id, m) {
      const at = Number(m.at), title = clean(m.title, 40), place = clean(m.place, 100), ok = (v, x) => typeof v === 'number' && Math.abs(v) <= x, pin = ok(m.lat, 85) && ok(m.lon, 180);
      if (!title || !place || !(at > Date.now() - DAY / 24 && at < Date.now() + 200 * DAY)) return { why: 'incomplet' };
      const v = [title, Math.round(at), place, pin ? m.lat : null, pin ? m.lon : null, clean(m.text, 200)];
      if (m.id) { if (!(await one('SELECT id FROM outings WHERE id = $1 AND owner = $2', [String(m.id), id]))) return { why: 'sortie' }; await db.all('UPDATE outings SET title = $1, at = $2, place = $3, lat = $4, lon = $5, body = $6 WHERE id = $7', [...v, String(m.id)]); await store.invite(id, String(m.id), m.invite); return store.outing(String(m.id), id); }
      if (Number((await one('SELECT COUNT(*) AS n FROM outings WHERE owner = $1 AND at > $2', [id, Date.now() - DAY])).n) >= 10) return { why: 'trop' };
      const o = randomBytes(12).toString('base64url');
      await db.all('INSERT INTO outings (title, at, place, lat, lon, body, id, owner, made) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)', [...v, o, id, Date.now()]);
      await db.all("INSERT INTO comers (outing, account, answer, at) VALUES ($1, $2, 'yes', $3)", [o, id, Date.now()]);
      await store.invite(id, o, m.invite);
      return store.outing(o, id);
    },
    // Invite des amis dans l'application : dix par sortie, et une seule fois chacun (un « non » ou un retrait reste).
    async invite(id, o, codes) {
      if (!Array.isArray(codes)) return;
      for (const code of codes.slice(0, MAX_INVITES)) {
        if (Number((await one("SELECT COUNT(*) AS n FROM comers WHERE outing = $1 AND answer = 'invited'", [o])).n) >= MAX_INVITES) return;
        const f = await one('SELECT id FROM accounts WHERE code = $1', [String(code).slice(0, 12)]); if (!f || f.id === id) continue;
        const [m, t] = await Promise.all([link(id, f.id), link(f.id, id)]);
        if (m?.state === 'ok' && t?.state === 'ok') await db.all("INSERT INTO comers (outing, account, answer, at) VALUES ($1, $2, 'invited', $3) ON CONFLICT (outing, account) DO NOTHING", [o, f.id, Date.now()]);
      }
    },
    // Quelqu'un est retiré du groupe : il sort aussi de la sortie, puis seulement après elle reçoit le nouveau code.
    async recode(o, gone, code) {
      const r = await one('SELECT owner FROM outings WHERE id = $1', [o]); if (!r) return;
      if (gone && gone !== r.owner) await db.all("INSERT INTO comers (outing, account, answer, at) VALUES ($1, $2, 'out', $3) ON CONFLICT (outing, account) DO UPDATE SET answer = 'out'", [o, gone, Date.now()]);
      await db.all('UPDATE outings SET code = $1 WHERE id = $2', [gone === r.owner ? null : code, o]);
    },
    async come(id, o, what) {
      const r = await one('SELECT cancelled, at, owner FROM outings WHERE id = $1', [o]); if (!r || await store.barred(id, r.owner) || Number(r.cancelled) || Number(r.at) < Date.now() - DAY / 2) return { why: 'sortie' };
      const had = await one('SELECT answer FROM comers WHERE outing = $1 AND account = $2', [o, id]);
      if (had?.answer === 'out') return { why: 'retire' };
      if (!had && Number((await one('SELECT COUNT(*) AS n FROM comers WHERE outing = $1', [o])).n) >= 40) return { why: 'plein' };
      await db.all('INSERT INTO comers (outing, account, answer, at) VALUES ($1, $2, $3, $4) ON CONFLICT (outing, account) DO UPDATE SET answer = excluded.answer', [o, id, ['yes', 'maybe', 'no'].includes(what) ? what : 'no', Date.now()]);
      return store.outing(o, id);
    },
    async host(id, o, m) { // réservé à l'organisateur : annuler, retirer quelqu'un, donner le code du convoi
      if (!(await one('SELECT id FROM outings WHERE id = $1 AND owner = $2', [o, id]))) return { why: 'sortie' };
      if (m.what === 'cancel') await db.all('UPDATE outings SET cancelled = 1, code = NULL WHERE id = $1', [o]);
      if (m.what === 'start' && /^[A-Z0-9]{8}$/.test(m.code)) await db.all('UPDATE outings SET code = $1 WHERE id = $2', [m.code, o]);
      if (m.what === 'out') for (const c of await db.all('SELECT account FROM comers WHERE outing = $1', [o])) if (c.account !== id && hash(o + c.account).slice(0, 16) === m.ref) await db.all("UPDATE comers SET answer = 'out' WHERE outing = $1 AND account = $2", [o, c.account]);
      return store.outing(o, id);
    },
    async fresh(id) { const trips = Number((await one("SELECT COUNT(*) AS n FROM comers c JOIN outings o ON o.id = c.outing WHERE c.account = $1 AND c.answer = 'invited' AND o.cancelled = 0 AND o.at > $2", [id, Date.now()])).n); return { ...(trips && { trips }), notes: Number((await one('SELECT COUNT(*) AS n FROM notes WHERE dst = $1 AND seen = 0', [id])).n), asks: Number((await one("SELECT COUNT(*) AS n FROM friends WHERE a = $1 AND state = 'asked'", [id])).n) }; },
    async sweep() { await store.tidy(); await db.all('DELETE FROM outings WHERE at < $1', [Date.now() - 2 * DAY]); await db.all('DELETE FROM notes WHERE at < $1', [Date.now() - KEEP]); await db.all('DELETE FROM accounts WHERE metres < 1000 AND seen < $1 AND id NOT IN (SELECT a FROM friends) AND id NOT IN (SELECT account FROM comers)', [Date.now() - 30 * DAY]); await db.all('DELETE FROM accounts WHERE seen < $1', [Date.now() - 365 * DAY]); },
    close: () => db.close(),
  };
  return store;
}
const skin = v => (Number.isInteger(v) && v >= 0 && v < SKINS ? v : null);
