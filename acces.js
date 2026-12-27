// Identifiant et mot de passe, facultatifs : retrouver son compte sur un autre téléphone. Sans e-mail, donc sans rien à renvoyer.
// Le mot de passe n'est jamais gardé : seulement son empreinte scrypt, avec un sel par compte. Chaque téléphone reçoit sa propre clé.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
const hash = k => createHash('sha256').update(k).digest('hex'), DEVICES = 10, HOUR = 3600_000;
export const TABLES = [
  'CREATE TABLE IF NOT EXISTS logins (account TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE, login TEXT NOT NULL UNIQUE, pass TEXT NOT NULL, at BIGINT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS devices (secret TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, at BIGINT NOT NULL)', 'CREATE INDEX IF NOT EXISTS devices_account ON devices (account)',
];
// « Élodie » et « elodie » : le même identifiant. Lettres, chiffres, point, tiret, souligné.
export const loginOf = v => { const t = String(v ?? '').normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase(); return /^[a-z0-9][a-z0-9._-]{2,23}$/.test(t) ? t : null; };
const EASY = /^(?:(.)\1+|12345678\d*|0123456789?|azertyui\w*|qwertyui\w*|motdepasse\d*|password\d*|rallypote\d*)$/i;
export const passFault = (p, login) => (typeof p !== 'string' || [...p].length < 8 || p.length > 100 ? 'court' : EASY.test(p) || p.toLowerCase() === login ? 'facile' : null);
// Un calcul lourd fait exprès (16 Mo) : deux à la fois au plus, et une file courte, pour que le guidage des autres n'attende pas.
let busy = 0; const line = [];
async function grind(pass, salt) {
  if (busy >= 2) { if (line.length >= 20) throw Object.assign(new Error('trop de monde'), { code: 429 }); await new Promise(ok => line.push(ok)); } else busy++;
  try { return await new Promise((ok, no) => scrypt(pass.normalize('NFKC'), salt, 32, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? no(e) : ok(k)))); } finally { const next = line.shift(); if (next) next(); else busy--; }
}
const seal = async pass => { const salt = randomBytes(16); return `s1$${salt.toString('base64url')}$${(await grind(pass, salt)).toString('base64url')}`; };
const NOBODY = `s1$${randomBytes(16).toString('base64url')}$${randomBytes(32).toString('base64url')}`; // identifiant inconnu : même temps de réponse
const fits = async (pass, sealed) => { const [, salt, want] = sealed.split('$'); return timingSafeEqual(await grind(pass, Buffer.from(salt, 'base64url')), Buffer.from(want, 'base64url')); };
export function logins(db, one) {
  return {
    async login(id) { return (await one('SELECT login FROM logins WHERE account = $1', [id]))?.login ?? null; },
    // Première fois : l'identifiant et le mot de passe. Ensuite : seulement le mot de passe, et les autres téléphones sont déconnectés.
    async lock(id, key, name, pass) {
      const had = (await one('SELECT login FROM logins WHERE account = $1', [id]))?.login, login = had ?? loginOf(name); if (!login) return { why: 'identifiant' };
      const bad = passFault(pass, login); if (bad) return { why: bad };
      if (!had && (await one('SELECT 1 AS n FROM logins WHERE login = $1', [login]))) return { why: 'pris' };
      const pass1 = await seal(pass);
      if (had) { await db.all('UPDATE logins SET pass = $1, at = $2 WHERE account = $3', [pass1, Date.now(), id]); await db.all('UPDATE accounts SET secret = $1 WHERE id = $2', [hash(randomBytes(18)), id]); await db.all('DELETE FROM devices WHERE account = $1 AND secret <> $2', [id, hash(key)]); await db.all('INSERT INTO devices (secret, account, at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [hash(key), id, Date.now()]); }
      else if (!(await db.all('INSERT INTO logins (account, login, pass, at) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING login', [id, login, pass1, Date.now()])).length) return { why: 'pris' }; // deux personnes au même instant
      return { login };
    },
    async enter(name, pass) {
      const login = loginOf(name), r = login && (await one('SELECT account, pass FROM logins WHERE login = $1', [login])), ok = await fits(String(pass ?? '').slice(0, 100), r?.pass ?? NOBODY); if (!r || !ok) return null;
      const key = randomBytes(18).toString('base64url'); await db.all('INSERT INTO devices (secret, account, at) VALUES ($1, $2, $3)', [hash(key), r.account, Date.now()]);
      await db.all('DELETE FROM devices WHERE account = $1 AND secret NOT IN (SELECT secret FROM devices WHERE account = $1 ORDER BY at DESC LIMIT ' + DEVICES + ')', [r.account]);
      return { key, login };
    },
    // Ce téléphone seulement. Refusé sans mot de passe : le compte serait perdu.
    async leave(id, key) { if (!(await one('SELECT 1 AS n FROM logins WHERE account = $1', [id]))) return false; await db.all('DELETE FROM devices WHERE secret = $1', [hash(key)]); await db.all('UPDATE accounts SET secret = $1 WHERE id = $2 AND secret = $3', [hash(randomBytes(18)), id, hash(key)]); return true; },
  };
}
// Se connecter. Freins : par réseau et par identifiant.
export async function enter({ s, b, who, json, slow }) {
  const name = loginOf(b.login) ?? '?'; if (slow('e' + who, 30, HOUR) || slow('en' + name, 30, HOUR)) return json(429, { why: 'essais' });
  const r = await s.enter(b.login, b.pass); if (!r) return json(401, { why: 'refus' });
  const { id, ...me } = await s.who(r.key); return json(200, { ...r, me });
}
export async function own({ s, id, key, method, body, json, slow }) {
  if (method === 'DELETE') return json(...(await s.leave(id, key) ? [200, {}] : [400, { why: 'sauver' }]));
  if (method !== 'POST') return json(404, {});
  if (slow('l' + id, 10, HOUR)) return json(429, { why: 'essais' });
  const b = await body(1000), r = await s.lock(id, key, b.login, b.pass); return json(r.why ? 400 : 200, r);
}
