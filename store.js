// Mémoire permanente : comptes, amis, messages, kilomètres. Postgres si DATABASE_URL existe,
// sinon SQLite en mémoire (essais) : les mêmes requêtes servent aux deux.
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { memory, TABLES as RESPECT } from './respect.js';
import { logins, TABLES as ACCES } from './acces.js';
import { model, PAINTS } from './public/voitures.js';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DAY = 86_400_000, KEEP = 90 * DAY, MAX_FRIENDS = 200, MAX_INVITES = 10, MAX_NOTES = 500; // messages par jour
const DAILY = 500_000, LISTED = 1000; // mètres comptés par jour au plus ; mètres pour entrer au classement
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, secret TEXT NOT NULL UNIQUE, name TEXT NOT NULL, skin INTEGER NOT NULL DEFAULT 0, photo TEXT, picture TEXT, metres BIGINT NOT NULL DEFAULT 0, shown INTEGER NOT NULL DEFAULT 1, seen BIGINT NOT NULL, day INTEGER NOT NULL DEFAULT 0, today BIGINT NOT NULL DEFAULT 0, rides INTEGER NOT NULL DEFAULT 0, rode INTEGER NOT NULL DEFAULT 0, cleaned INTEGER NOT NULL DEFAULT 0, model TEXT, paint INTEGER)`,
  'CREATE UNIQUE INDEX IF NOT EXISTS accounts_photo ON accounts (photo)',
  'CREATE INDEX IF NOT EXISTS accounts_metres ON accounts (metres)',
  'CREATE TABLE IF NOT EXISTS meter (month TEXT PRIMARY KEY, bytes BIGINT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS days (day TEXT NOT NULL, what TEXT NOT NULL, n BIGINT NOT NULL, PRIMARY KEY (day, what))', // totaux par jour, sans personne dedans (compte.js)
  `CREATE TABLE IF NOT EXISTS friends (a TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, b TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, state TEXT NOT NULL, at BIGINT NOT NULL, PRIMARY KEY (a, b))`,
  `CREATE TABLE IF NOT EXISTS notes (id TEXT PRIMARY KEY, src TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, dst TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, body TEXT NOT NULL, at BIGINT NOT NULL, seen INTEGER NOT NULL DEFAULT 0)`,
  'CREATE INDEX IF NOT EXISTS friends_b ON friends (b)',
  `CREATE TABLE IF NOT EXISTS outings (id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, title TEXT NOT NULL, at BIGINT NOT NULL, place TEXT NOT NULL, lat DOUBLE PRECISION, lon DOUBLE PRECISION, body TEXT NOT NULL, code TEXT, cancelled INTEGER NOT NULL DEFAULT 0, made BIGINT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS comers (outing TEXT NOT NULL REFERENCES outings(id) ON DELETE CASCADE, account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, answer TEXT NOT NULL, at BIGINT NOT NULL, PRIMARY KEY (outing, account))`,
  // Ce qu'on dit d'une sortie en plus de sa réponse : « Je pars », « en retard », « J'y suis » (v = 0), ou un créneau qui convient (v = l'heure).
  `CREATE TABLE IF NOT EXISTS marks (outing TEXT NOT NULL REFERENCES outings(id) ON DELETE CASCADE, account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, what TEXT NOT NULL, v BIGINT NOT NULL DEFAULT 0, PRIMARY KEY (outing, account, what, v))`,
  'CREATE INDEX IF NOT EXISTS comers_account ON comers (account)', 'CREATE INDEX IF NOT EXISTS outings_owner ON outings (owner)',
  // Garage : une ligne par vidéo regardée jusqu'au bout. Les billets ne servent qu'à relier l'appel de Google au compte, sans rien lui dire de la personne.
  'CREATE TABLE IF NOT EXISTS billets (id TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, model TEXT NOT NULL, at BIGINT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS gains (tx TEXT PRIMARY KEY, billet TEXT NOT NULL UNIQUE, account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, model TEXT NOT NULL, at BIGINT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS gains_account ON gains (account)',
  'CREATE INDEX IF NOT EXISTS notes_dst ON notes (dst, seen)', 'CREATE INDEX IF NOT EXISTS notes_pair ON notes (src, dst, at)',
  'CREATE TABLE IF NOT EXISTS news (id TEXT PRIMARY KEY, at BIGINT NOT NULL, body TEXT NOT NULL)', // messages de Rallypote à tout le monde
  ...RESPECT, ...ACCES,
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
// Sorties : vingt places comme dans un groupe ; le jour même s'ouvre 3 h avant, un participant peut lancer le groupe 15 min avant.
const SEATS = 20, SOON = 3 * 3600_000, LATE = 2 * 3600_000, ALONE = 15 * 60_000, NOWHERE = 'À décider ensemble', RANK = ['yes', 'maybe', 'ask', 'invited', 'no'];
const hash = k => createHash('sha256').update(k).digest('hex');
export const clean = (v, max) => [...(typeof v === 'string' ? v : '').replace(/(?!\u200d)[\p{C}\p{Zl}\p{Zp}]/gu, ' ').replace(/(?<!\p{Extended_Pictographic}\ufe0f?|\p{Emoji_Modifier})\u200d|\u200d(?!\p{Extended_Pictographic})/gu, '').replace(/\s+/g, ' ').trim()].slice(0, max).join('');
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
const TABLES = { accounts: 'id', friends: 'a, b', notes: 'id', outings: 'id', comers: 'outing, account', marks: 'outing, account, what, v', blocks: 'a, b', reports: 'id', billets: 'id', gains: 'tx', days: 'day, what', news: 'id', logins: 'account', devices: 'secret' }, NEW = ['marks', 'blocks', 'reports', 'billets', 'gains', 'days', 'news', 'logins', 'devices']; // dans cet ordre : une ligne ne peut citer qu'un compte déjà copié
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
  if (db.later) for (const c of ['day INTEGER', 'today BIGINT', 'rides INTEGER', 'rode INTEGER', 'cleaned INTEGER']) await db.all(`ALTER TABLE accounts ADD COLUMN IF NOT EXISTS ${c} NOT NULL DEFAULT 0`);
  if (db.later) for (const c of ['model TEXT', 'paint INTEGER']) await db.all(`ALTER TABLE accounts ADD COLUMN IF NOT EXISTS ${c}`); // la voiture suit le compte d'un téléphone à l'autre
  if (db.later) await db.all('ALTER TABLE reports ADD COLUMN IF NOT EXISTS picture TEXT');
  if (from) await move(from, db);
  const one = async (q, v) => (await db.all(q, v))[0];
  const card = r => ({ code: r.code, name: r.name, skin: Number(r.skin), photo: r.photo ?? null });
  const mine = r => ({ ...card(r), id: r.id, metres: Number(r.metres), rides: Number(r.rides), shown: Number(r.shown) === 1, ...(r.model && { car: { model: r.model, paint: r.paint == null ? null : Number(r.paint) } }), ...(Number(r.cleaned) && { cleaned: true }) });
  const byKey = async key => (typeof key === 'string' && /^[\w-]{22,64}$/.test(key) ? one('SELECT id, code, name, skin, photo, metres, rides, shown, cleaned, model, paint, seen FROM accounts WHERE secret = $1 OR id = (SELECT account FROM devices WHERE secret = $1)', [hash(key)]) : undefined);
  // `at` : depuis quand ils sont amis. Les messages d'une amitié d'avant restent cachés ; ils ne servent qu'à un signalement.
  const link = (a, b) => one('SELECT state, at FROM friends WHERE a = $1 AND b = $2', [a, b]);
  const put = (a, b, state) => db.all('INSERT INTO friends (a, b, state, at) VALUES ($1, $2, $3, $4) ON CONFLICT (a, b) DO UPDATE SET state = excluded.state, at = excluded.at', [a, b, state, Date.now()]);
  const store = {
    persistent: !!url, ...memory(db, one, clean, () => store), ...logins(db, one),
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
      if ('name' in m) { const n = firstName(m.name), kept = n && await one('SELECT 1 AS n FROM accounts a JOIN reports r ON r.dst = a.id WHERE a.id = $1 AND a.cleaned = 1 AND r.done = 1 AND LOWER(r.name) = LOWER($2) LIMIT 1', [id, n]); if (n && !kept) await db.all('UPDATE accounts SET name = $1, cleaned = 0 WHERE id = $2', [n, id]); } // un prénom retiré ne revient pas tel quel
      if (skin(m.skin) != null) await db.all('UPDATE accounts SET skin = $1, photo = NULL, picture = NULL WHERE id = $2', [m.skin, id]);
      { const c = m.car && model(m.car.model); if (c) await db.all('UPDATE accounts SET model = $1, paint = $2 WHERE id = $3', [c.id, Number.isInteger(m.car.paint) && PAINTS[m.car.paint] ? m.car.paint : null, id]); }
      if (typeof m.shown === 'boolean') await db.all('UPDATE accounts SET shown = $1 WHERE id = $2', [m.shown ? 1 : 0, id]);
      if (m.picture) { const p = picture(m.picture); if (!p) return null; await db.all('UPDATE accounts SET photo = $1, picture = $2 WHERE id = $3', [randomUUID(), p, id]); }
      return mine(await one('SELECT * FROM accounts WHERE id = $1', [id]));
    },
    // L'adresse d'une photo est impossible à deviner et n'est donnée qu'aux amis et au groupe.
    async photo(p) { const r = await one('SELECT picture FROM accounts WHERE photo = $1', [p]); return r?.picture ? Buffer.from(r.picture, 'base64') : null; },
    async erase(id) { await store.forget(id); for (const q of ['DELETE FROM notes WHERE src = $1 OR dst = $1', 'DELETE FROM friends WHERE a = $1 OR b = $1', 'DELETE FROM accounts WHERE id = $1']) await db.all(q, [id]); },
    // « Télécharger mes données » : ce qui est à cette personne. Jamais la clé, ni ce que d'autres ont écrit, ni qui l'a bloquée ou signalée.
    async copy(id) {
      const a = await one('SELECT * FROM accounts WHERE id = $1', [id]), d = t => (Number(t) ? new Date(Number(t)).toISOString() : null), jour = n => (Number(n) ? d(Number(n) * DAY)?.slice(0, 10) : null), l = (q) => db.all(q, [id]);
      const ETAT = { ok: 'ami', sent: 'demande envoyée', asked: 'demande reçue', blocked: 'refusé ou retiré par toi' }, REP = { yes: 'oui', maybe: 'peut-être', no: 'non', invited: 'invitation reçue', ask: 'à confirmer' }, DIT = { slot: 'créneau qui me va' };
      const marks = await l('SELECT outing, what, v FROM marks WHERE account = $1');
      return {
        a_savoir: 'Copie de ce que le serveur de Rallypote garde à ton sujet. Garde ce fichier pour toi. Il ne contient ni ta clé secrète, ni ton mot de passe, ni les messages écrits par d’autres, que tu peux lire dans l’application. Il ne dit pas si quelqu’un t’a bloqué ou signalé. Ta position et les messages de groupe ne sont pas conservés après le trajet. Tes trajets et tes lieux favoris sont sur ton téléphone, pas dans ce fichier.',
        fait_le: d(Date.now()),
        profil: { prenom: a.name, code_ami: a.code, identifiant: await store.login(id), personnage: Number(a.skin), voiture: model(a.model)?.name ?? null, couleur: PAINTS[a.paint]?.[0] ?? null, photo: a.picture ? 'data:image/jpeg;base64,' + a.picture : null, metres: Number(a.metres), metres_du_dernier_jour: Number(a.today), dernier_jour_compte: jour(a.day), virees: Number(a.rides), derniere_viree: jour(a.rode), visible_au_classement: Number(a.shown) === 1, derniere_utilisation: d(a.seen) },
        amis: (await l("SELECT c.name, c.code, f.state, f.at FROM friends f JOIN accounts c ON c.id = f.b WHERE f.a = $1 ORDER BY f.at")).map(r => ({ prenom: r.name, code_ami: r.code, etat: ETAT[r.state] ?? r.state, depuis: d(r.at) })),
        personnes_que_tu_as_bloquees: (await l('SELECT c.name, c.code, b.at FROM blocks b JOIN accounts c ON c.id = b.b WHERE b.a = $1 ORDER BY b.at')).map(r => ({ prenom: r.name, code_ami: r.code, le: d(r.at) })),
        messages_envoyes: (await l('SELECT c.name, n.body, n.at FROM notes n JOIN accounts c ON c.id = n.dst WHERE n.src = $1 ORDER BY n.at')).map(r => ({ a: r.name, le: d(r.at), texte: r.body })),
        messages_recus: { nombre: Number((await one('SELECT COUNT(*) AS n FROM notes WHERE dst = $1', [id])).n) },
        sorties_organisees: (await l('SELECT id, title, at, place, lat, lon, body, cancelled, made FROM outings WHERE owner = $1 ORDER BY at')).map(r => ({ titre: r.title, date: d(r.at), lieu: r.place, lat: r.lat, lon: r.lon, mot: r.body, annulee: Number(r.cancelled) === 1, creee_le: d(r.made) })),
        reponses_aux_sorties: (await l("SELECT o.id, o.title, o.at AS quand, c.answer, c.at FROM comers c JOIN outings o ON o.id = c.outing WHERE c.account = $1 AND c.answer <> 'out' ORDER BY o.at")).map(r => ({ titre: r.title, date: d(r.quand), reponse: REP[r.answer] ?? r.answer, le: d(r.at), precisions: marks.filter(m => m.outing === r.id).map(m => (m.what === 'slot' ? { [DIT.slot]: d(m.v) } : { etat: m.what })) })),
        voitures_gagnees_en_video: (await l('SELECT model, at FROM gains WHERE account = $1 ORDER BY at')).map(r => ({ voiture: r.model, le: d(r.at) })),
        signalements_envoyes: (await l('SELECT at, place, why, body FROM reports WHERE src = $1 ORDER BY at')).map(r => ({ le: d(r.at), endroit: r.place, motif: r.why, explication: r.body })),
      };
    },
    async drive(id, metres) {
      const day = Math.floor(Date.now() / DAY), r = metres > 0 && await one('SELECT day, today FROM accounts WHERE id = $1', [id]); if (!r) return;
      const had = Number(r.day) === day ? Number(r.today) : 0, add = Math.min(Math.round(metres), Math.max(0, DAILY - had));
      await db.all('UPDATE accounts SET metres = metres + $1, seen = $2, day = $3, today = $4 WHERE id = $5', [add, Date.now(), day, had + add, id]);
    },
    // Une virée ensemble : une par jour au plus, et seulement avec un ami accepté. On ne garde que le nombre et le dernier jour compté.
    async ride(id, others) {
      const day = Math.floor(Date.now() / DAY), ok = !!await one(`SELECT 1 AS n FROM friends WHERE a = $1 AND state = 'ok' AND b IN (${others.map((_, i) => '$' + (i + 2)).join(', ')}) LIMIT 1`, [id, ...others]);
      if (ok) await db.all('UPDATE accounts SET rides = rides + 1, rode = $1 WHERE id = $2 AND rode < $3', [day, id, day]); return ok;
    },
    async garage(id) {
      const rows = await db.all('SELECT g.model, g.at FROM gains g WHERE g.account = $1', [id]), vues = {}, since = Date.now() - DAY; for (const r of rows) vues[r.model] = (vues[r.model] ?? 0) + 1;
      return { virees: Number((await one('SELECT rides FROM accounts WHERE id = $1', [id]))?.rides ?? 0), vues, jour: rows.filter(r => Number(r.at) > since).length };
    },
    async ticket(id, account, model) { await db.all('INSERT INTO billets (id, account, model, at) VALUES ($1, $2, $3, $4)', [id, account, model, Date.now()]); },
    // Un seul gain par appel de Google et par billet, en une écriture : un appel répété ne compte pas deux fois.
    async reward(tx, ticket, at) { return (await db.all(`INSERT INTO gains (tx, billet, account, model, at) SELECT $1, id, account, model, ${Math.floor(Date.now())} FROM billets WHERE id = $2 AND at > $3 AND (SELECT COUNT(*) FROM gains g WHERE g.account = billets.account AND g.at > ${Math.floor(Date.now()) - DAY}) < 3 ON CONFLICT DO NOTHING RETURNING tx`, [tx, ticket, Math.floor(at) - 3600_000])).length > 0; },
    // Classement public : prénom, avatar dessiné et kilomètres. Jamais la photo ni le code ami.
    // Arrondi au kilomètre : sinon, en le relisant sans cesse, on verrait qui roule et à quelle vitesse.
    async ranking(id) {
      const top = await db.all(`SELECT id, name, skin, metres FROM accounts WHERE shown = 1 AND metres >= ${LISTED} ORDER BY metres DESC, id LIMIT 100`);
      const me = await one('SELECT metres, shown FROM accounts WHERE id = $1', [id]), n = Number((await one(`SELECT COUNT(*) AS n FROM accounts WHERE shown = 1 AND metres >= ${LISTED}`)).n);
      const rank = me && Number(me.shown) && Number(me.metres) >= LISTED ? Number((await one('SELECT COUNT(*) AS n FROM accounts WHERE shown = 1 AND (metres > $1 OR (metres = $1 AND id < $2))', [Number(me.metres), id])).n) + 1 : null;
      return { total: n, rank, metres: Number(me?.metres ?? 0), top: top.map(r => ({ name: r.name, skin: Number(r.skin), metres: r.id === id ? Number(r.metres) : Math.floor(Number(r.metres) / 1000) * 1000, ...(r.id === id && { me: true }) })) };
    },
    async friends(id) {
      const rows = await db.all(`SELECT c.code, c.name, c.skin, c.photo, c.metres, c.shown, f.state, f.at,
        (SELECT CASE WHEN n.src = $1 THEN '>' ELSE '<' END || SUBSTR(n.body, 1, 90) FROM notes n WHERE ((n.src = c.id AND n.dst = $1) OR (n.src = $1 AND n.dst = c.id)) AND n.at >= f.at ORDER BY n.at DESC, n.id DESC LIMIT 1) AS said,
        (SELECT COUNT(*) FROM notes n WHERE n.src = c.id AND n.dst = $1 AND n.seen = 0 AND n.at >= f.at) AS fresh,
        (SELECT MAX(n.at) FROM notes n WHERE ((n.src = c.id AND n.dst = $1) OR (n.src = $1 AND n.dst = c.id)) AND n.at >= f.at) AS last
        FROM friends f JOIN accounts c ON c.id = f.b WHERE f.a = $1 AND f.state <> 'blocked' AND f.state <> 'refused' ORDER BY CASE f.state WHEN 'ok' THEN 0 WHEN 'sent' THEN 1 ELSE 2 END, c.name LIMIT 400`, [id]);
      return rows.map(r => ({ ...card(r), ...(r.state !== 'ok' && { photo: null }), state: r.state, ...(r.state === 'ok' && { metres: Number(r.shown) ? Math.floor(Number(r.metres) / 1000) * 1000 : null }), fresh: Number(r.fresh), last: Number(r.last ?? 0), ...(r.state === 'asked' && { at: Number(r.at) }), ...(r.state === 'ok' && r.said && { said: r.said.slice(1), ...(r.said[0] === '>' && { mine: true }) }) })); // said : dernier message, pour la liste des conversations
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
      if (m.state === 'sent') await db.all('DELETE FROM friends WHERE a = $1 AND b = $2', [id, o.id]); else await put(id, o.id, 'blocked');
      if (m.state !== 'blocked') await db.all("DELETE FROM friends WHERE a = $1 AND b = $2 AND state <> 'blocked'", [o.id, id]);
      for (const [x, y] of [[id, o.id], [o.id, id]]) await db.all("DELETE FROM comers WHERE account = $1 AND answer = 'invited' AND outing IN (SELECT id FROM outings WHERE owner = $2)", [x, y]);
      // L'ancienne adresse de la photo ne doit plus s'ouvrir chez l'ex-ami.
      if (m.state === 'ok') for (const x of [id, o.id]) await db.all('UPDATE accounts SET photo = $1 WHERE id = $2 AND photo IS NOT NULL', [randomUUID(), x]);
      return true;
    },
    async talk(id, code, after = 0, before = 1e15) {
      const o = await one('SELECT id FROM accounts WHERE code = $1', [code]);
      const f = o && await link(id, o.id); if (f?.state !== 'ok') return null;
      const rows = await db.all('SELECT id, src, body, at FROM notes WHERE ((src = $1 AND dst = $2) OR (src = $2 AND dst = $1)) AND at > $3 AND at < $4 ORDER BY at DESC, id LIMIT 100', [id, o.id, Math.max(after, Number(f.at) - 1), before]);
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
      const all = await db.all("SELECT c.account, c.answer, a.name, a.skin FROM comers c JOIN accounts a ON a.id = c.account WHERE c.outing = $1 ORDER BY c.at LIMIT 300", [o]), marks = await db.all("SELECT account, what, v FROM marks WHERE outing = $1", [o]);
      const own = r.owner === id, me = all.find(c => c.account === id)?.answer, there = all.filter(c => c.answer !== 'out' && (own || c.answer !== 'invited')).sort((a, b) => RANK.indexOf(a.answer) - RANK.indexOf(b.answer)).slice(0, 60); // « invité » n'est pas une réponse : seul l'organisateur le voit
      const at = Number(r.at), now = Date.now(), open = marks.filter(m => m.what === 'slot' && m.account === r.owner).map(m => Number(m.v)).sort((a, b) => a - b), picks = (c, t) => marks.some(m => m.what === 'slot' && m.account === c && Number(m.v) === t); // créneaux proposés : la date n'est pas encore choisie
      const soon = !open.length && now > at - SOON && now < at + DAY / 2, day = soon && now < at + LATE, going = c => day && c.answer === 'yes' && marks.find(m => m.account === c.account && m.what !== 'slot')?.what;
      return { id: r.id, title: r.title, at, place: r.place, ...(r.lat != null && { lat: Number(r.lat), lon: Number(r.lon) }), text: r.body, host: r.host, skin: Number(r.face), n: there.filter(c => c.answer === 'yes').length, ...(own && { own }), ...(me && { me }), ...(me === 'yes' && going({ account: id, answer: me }) && { go: going({ account: id, answer: me }) }), ...(Number(r.cancelled) && { cancelled: true }),
        ...(open.length && { slots: open.map(t => ({ at: t, n: all.filter(c => ['yes', 'maybe'].includes(c.answer) && picks(c.account, t)).length, ...(id && picks(id, t) && { mine: true }) })) }),
        ...(!own && me === 'yes' && soon && now > at - ALONE && { may: true }), // l'organisateur n'est pas là : un participant peut ouvrir le groupe
        // Les prénoms ne sont montrés qu'après avoir répondu ; le code du convoi, à ceux qui viennent et le jour même.
        ...((own || (me && !['out', 'invited'].includes(me))) && { people: there.map(c => ({ name: c.name, skin: Number(c.skin), answer: c.answer, ...(going(c) && { go: going(c) }), ...(own && c.account !== id && { ref: hash(o + c.account).slice(0, 16) }) })) }),
        ...(r.code && soon && (own || me === 'yes' || me === 'maybe') && { code: r.code }) };
    },
    async outings(id) {
      const l = await db.all("SELECT id FROM outings WHERE at > $2 AND ((owner = $1 AND cancelled = 0) OR id IN (SELECT outing FROM comers WHERE account = $1 AND answer NOT IN ('no', 'out', 'invited')) OR (cancelled = 0 AND id IN (SELECT outing FROM comers WHERE account = $1 AND answer = 'invited'))) ORDER BY at LIMIT 30", [id, Date.now() - DAY / 2]);
      return Promise.all(l.map(r => store.outing(r.id, id)));
    },
    async plan(id, m) {
      const at = Number(m.at), title = clean(m.title, 40), place = clean(m.place, 100), ok = (v, x) => typeof v === 'number' && Math.abs(v) <= x, pin = ok(m.lat, 85) && ok(m.lon, 180);
      const o = m.id && await one('SELECT id, at, place FROM outings WHERE id = $1 AND owner = $2', [String(m.id), id]); if (m.id && !o) return { why: 'sortie' };
      const was = Number(o?.at), same = o && Math.abs(at - was) < 60_000; // déjà en retard : on peut encore corriger le lieu ou le texte
      if (!title || !place || !(at > Date.now() - (same ? DAY / 2 : DAY / 24) && at < Date.now() + 400 * DAY)) return { why: 'incomplet' };
      const v = [title, Math.round(at), place, pin ? m.lat : null, pin ? m.lon : null, clean(m.text, 200)];
      if (o) {
        await db.all('UPDATE outings SET title = $1, at = $2, place = $3, lat = $4, lon = $5, body = $6 WHERE id = $7', [...v, o.id]);
        const slots = await db.all("SELECT account, v FROM marks WHERE outing = $1 AND what = 'slot'", [o.id]), far = t => Math.abs(t - at), best = slots.filter(x => x.account === id).map(x => Number(x.v)).sort((a, b) => far(a) - far(b))[0];
        // La date ou le lieu a changé : un « oui » donné pour autre chose ne vaut plus, on redemande. Un lieu enfin choisi ne change rien.
        if (slots.length || far(was) >= 1800_000 || (o.place !== place && o.place !== NOWHERE)) {
          await db.all("UPDATE comers SET answer = 'ask' WHERE outing = $1 AND account <> $2 AND answer IN ('yes', 'maybe')", [o.id, id]);
          if (far(best) < DAY / 2) for (const x of (await db.all("SELECT c.account FROM comers c JOIN marks m ON m.outing = c.outing AND m.account = c.account AND m.what = 'slot' AND m.v = $2 WHERE c.outing = $1 AND c.answer = 'ask' ORDER BY c.at", [o.id, best])).slice(0, SEATS - 1)) await db.all("UPDATE comers SET answer = 'yes' WHERE outing = $1 AND account = $2", [o.id, x.account]);
          await db.all('DELETE FROM marks WHERE outing = $1', [o.id]);
        }
        const skipped = await store.invite(id, o.id, m.invite); return { ...await store.outing(o.id, id), ...(skipped && { skipped }) };
      }
      const mine = await one('SELECT COUNT(CASE WHEN cancelled = 0 AND at > $2 THEN 1 END) AS n, COUNT(CASE WHEN made > $2 THEN 1 END) AS made FROM outings WHERE owner = $1', [id, Date.now() - DAY]); if (Number(mine.n) >= 10) return { why: 'trop' }; if (Number(mine.made) >= 30) return { why: 'jour' };
      const n = randomBytes(12).toString('base64url');
      await db.all('INSERT INTO outings (title, at, place, lat, lon, body, id, owner, made) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)', [...v, n, id, Date.now()]);
      await db.all("INSERT INTO comers (outing, account, answer, at) VALUES ($1, $2, 'yes', $3)", [n, id, Date.now()]);
      if (Array.isArray(m.slots)) for (const t of new Set(m.slots.slice(0, 3).map(t => Math.round(Number(t))))) if (t > Date.now() && t <= at) await store.mark(id, n, 'slot', t);
      const skipped = await store.invite(id, n, m.invite);
      return { ...await store.outing(n, id), ...(skipped && { skipped }) };
    },
    // Invite des amis dans l'application : dix par sortie, et une seule fois chacun (un « non » ou un retrait reste).
    async invite(id, o, codes) {
      if (!Array.isArray(codes)) return 0; let skipped = 0; // ceux qui dépassent dix réponses en attente : l'organisateur doit le savoir
      for (const code of codes.slice(0, MAX_INVITES)) {
        const f = await one('SELECT id FROM accounts WHERE code = $1', [String(code).slice(0, 12)]); if (!f || f.id === id || await one('SELECT 1 AS n FROM comers WHERE outing = $1 AND account = $2', [o, f.id])) continue;
        if (Number((await one("SELECT COUNT(*) AS n FROM comers WHERE outing = $1 AND answer = 'invited'", [o])).n) >= MAX_INVITES) { skipped++; continue; }
        const [m, t] = await Promise.all([link(id, f.id), link(f.id, id)]);
        if (m?.state === 'ok' && t?.state === 'ok') await db.all("INSERT INTO comers (outing, account, answer, at) VALUES ($1, $2, 'invited', $3) ON CONFLICT (outing, account) DO NOTHING", [o, f.id, Date.now()]);
      }
      return skipped;
    },
    // Quelqu'un est retiré du groupe : il sort aussi de la sortie, puis seulement après elle reçoit le nouveau code.
    // Seul l'organisateur retire de la sortie elle-même ; un remplaçant ne retire que de son groupe.
    async recode(o, gone, code, by, was) {
      const r = await one('SELECT owner FROM outings WHERE id = $1', [o]); if (!r) return;
      if (gone && gone !== r.owner && by === r.owner) await db.all("INSERT INTO comers (outing, account, answer, at) VALUES ($1, $2, 'out', $3) ON CONFLICT (outing, account) DO UPDATE SET answer = 'out'", [o, gone, Date.now()]);
      await db.all('UPDATE outings SET code = $1 WHERE id = $2 AND code = $3', [gone === r.owner ? null : code, o, was]);
    },
    async boss(o) { return (await one('SELECT owner FROM outings WHERE id = $1', [o]))?.owner; },
    // Le groupe s'ouvre : par l'organisateur, ou par un « Je viens » un quart d'heure avant. Le premier groupe encore ouvert gagne, les autres le rejoignent.
    async start(id, o, code, live) {
      const r = await one('SELECT owner, at, code, cancelled FROM outings WHERE id = $1', [o]), at = Number(r?.at), now = Date.now(); if (!r || Number(r.cancelled) || now > at + DAY / 2 || await store.barred(id, r.owner)) return { why: 'sortie' };
      if (r.owner !== id && !((await one("SELECT answer FROM comers WHERE outing = $1 AND account = $2", [o, id]))?.answer === 'yes' && now > at - ALONE && now < at + DAY / 2)) return { why: 'sortie' };
      if (await one("SELECT v FROM marks WHERE outing = $1 AND what = 'slot' LIMIT 1", [o])) return { why: 'sortie' };
      if (!r.code) await db.all('UPDATE outings SET code = $1 WHERE id = $2 AND code IS NULL', [code, o]);
      else if (!live(r.code)) await db.all('UPDATE outings SET code = $1 WHERE id = $2 AND code = $3', [code, o, r.code]);
      return { code: (await one('SELECT code FROM outings WHERE id = $1', [o]))?.code, o: await store.outing(o, id) };
    },
    async mark(id, o, what, v = 0) { // « Je pars », « en retard », « J'y suis » : une seule de ces trois à la fois
      if (what !== 'slot') await db.all("DELETE FROM marks WHERE outing = $1 AND account = $2 AND what <> 'slot'", [o, id]);
      if (what) await db.all('INSERT INTO marks (outing, account, what, v) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING', [o, id, what, v]);
    },
    async go(id, o, what) {
      const r = await store.outing(o, id), now = Date.now(); if (!r || r.cancelled || r.slots || r.me !== 'yes' || !(now > r.at - SOON && now < r.at + LATE)) return { why: 'sortie' };
      await store.mark(id, o, ['go', 'late', 'here'].includes(what) ? what : null); return store.outing(o, id);
    },
    async come(id, o, what, slots) {
      const r = await one('SELECT cancelled, at, owner FROM outings WHERE id = $1', [o]); if (!r || await store.barred(id, r.owner) || (Number(r.cancelled) && what !== 'no') || Number(r.at) < Date.now() - DAY / 2) return { why: 'sortie' };
      const had = await one('SELECT answer FROM comers WHERE outing = $1 AND account = $2', [o, id]);
      if (had?.answer === 'out') return { why: 'retire' };
      const open = Array.isArray(slots) && (await db.all("SELECT v FROM marks WHERE outing = $1 AND account = $2 AND what = 'slot'", [o, r.owner])).map(x => Number(x.v)), good = open?.length ? open.filter(t => slots.includes(t)) : null;
      if (good) what = good.length ? 'maybe' : 'no'; else if (!['yes', 'maybe'].includes(what)) what = 'no';
      // Une place est prise par « je viens » et « peut-être », jamais par un « non » : vingt en tout, comme dans un groupe.
      if (what !== 'no' && !['yes', 'maybe', 'ask'].includes(had?.answer) && Number((await one("SELECT COUNT(*) AS n FROM comers WHERE outing = $1 AND answer IN ('yes', 'maybe', 'ask')", [o])).n) >= SEATS) return { why: 'plein' };
      if (!had && Number((await one('SELECT COUNT(*) AS n FROM comers WHERE outing = $1', [o])).n) >= 200) await db.all("DELETE FROM comers WHERE outing = $1 AND answer = 'no'", [o]);
      await db.all('INSERT INTO comers (outing, account, answer, at) VALUES ($1, $2, $3, $4) ON CONFLICT (outing, account) DO UPDATE SET answer = excluded.answer', [o, id, what, Date.now()]);
      if (what !== 'yes') await store.mark(id, o, null);
      if (good && id !== r.owner) { await db.all("DELETE FROM marks WHERE outing = $1 AND account = $2 AND what = 'slot'", [o, id]); for (const t of good) await store.mark(id, o, 'slot', t); }
      return store.outing(o, id);
    },
    async host(id, o, m, leads = () => false, out = () => {}) { // réservé à l'organisateur : annuler, retirer quelqu'un
      if (!(await one('SELECT id FROM outings WHERE id = $1 AND owner = $2', [o, id]))) return { why: 'sortie' };
      if (m.what === 'cancel') await db.all('UPDATE outings SET cancelled = 1, code = NULL WHERE id = $1', [o]);
      if (m.what === 'out') for (const c of await db.all('SELECT account FROM comers WHERE outing = $1', [o])) if (c.account !== id && hash(o + c.account).slice(0, 16) === m.ref) {
        await db.all("UPDATE comers SET answer = 'out' WHERE outing = $1 AND account = $2", [o, c.account]);
        const { code } = await one('SELECT code FROM outings WHERE id = $1', [o]); if (code && leads(code, c.account)) await db.all('UPDATE outings SET code = NULL WHERE id = $1', [o]); /* le groupe était le sien : l'organisateur peut en ouvrir un autre */ else if (code) out(code, c.account); // déjà dans le groupe ouvert : il en sort aussi, et le code change
      }
      return store.outing(o, id);
    },
    async fresh(id) { const trips = Number((await one("SELECT COUNT(*) AS n FROM comers c JOIN outings o ON o.id = c.outing WHERE c.account = $1 AND c.answer IN ('invited', 'ask') AND o.cancelled = 0 AND o.at > $2", [id, Date.now()])).n); const off = Number((await one("SELECT COUNT(*) AS n FROM comers c JOIN outings o ON o.id = c.outing WHERE c.account = $1 AND c.answer IN ('yes', 'maybe', 'ask') AND o.owner <> $1 AND o.cancelled = 1 AND o.at > $2", [id, Date.now()])).n); const pals = Number((await one("SELECT COUNT(*) AS n FROM friends WHERE a = $1 AND state = 'ok'", [id])).n); return { ...(trips && { trips }), ...(off && { off }), ...(pals && { pals }), notes: Number((await one('SELECT COUNT(*) AS n FROM notes n JOIN friends f ON f.a = n.dst AND f.b = n.src WHERE n.dst = $1 AND n.seen = 0 AND n.at >= f.at AND f.state = \'ok\'', [id])).n), asks: Number((await one("SELECT COUNT(*) AS n FROM friends WHERE a = $1 AND state = 'asked'", [id])).n) }; },
    // Octets envoyés depuis le début du mois (toutes personnes confondues).
    async meter(n) { const m = new Date().toISOString().slice(0, 7); if (n) await db.all('INSERT INTO meter (month, bytes) VALUES ($1, $2) ON CONFLICT (month) DO UPDATE SET bytes = meter.bytes + excluded.bytes', [m, Math.round(n)]); return Number((await one('SELECT bytes FROM meter WHERE month = $1', [m]))?.bytes ?? 0); },
    async count(day, what, n, most) { await db.all(`INSERT INTO days (day, what, n) VALUES ($1, $2, $3) ON CONFLICT (day, what) DO UPDATE SET n = ${most ? 'CASE WHEN excluded.n > days.n THEN excluded.n ELSE days.n END' : 'days.n + excluded.n'}`, [day, what, n]); },
    async days(since) { const by = {}; for (const r of await db.all('SELECT day, what, n FROM days WHERE day >= $1 ORDER BY day DESC', [since])) (by[r.day] ??= {})[r.what] = Number(r.n); return Object.entries(by).map(([day, l]) => ({ day, ...l })); },
    async sweep() { await store.tidy(); await db.all('DELETE FROM days WHERE day < $1', [new Date(Date.now() - 365 * DAY).toISOString().slice(0, 10)]); await db.all('DELETE FROM outings WHERE at < $1', [Date.now() - 2 * DAY]); await db.all('DELETE FROM notes WHERE at < $1', [Date.now() - KEEP]); await db.all('DELETE FROM billets WHERE at < $1', [Date.now() - 2 * DAY]); await db.all('DELETE FROM accounts WHERE metres < 1000 AND seen < $1 AND id NOT IN (SELECT a FROM friends) AND id NOT IN (SELECT account FROM comers) AND id NOT IN (SELECT account FROM gains)', [Date.now() - 30 * DAY]); await db.all('DELETE FROM accounts WHERE seen < $1', [Date.now() - 365 * DAY]); },
    close: () => db.close(),
  };
  return store;
}
const skin = v => (Number.isInteger(v) && v >= 0 && v < SKINS ? v : null);
