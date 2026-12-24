// Bloquer, signaler, et la page où les signalements sont traités. Le salon, le talkie et les messages passent par cut().
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';

const DAY = 86_400_000, KEEP = 90 * DAY, MAX_BLOCKS = 500;
export const REASONS = ['harcelement', 'insultes', 'danger', 'photo', 'identite', 'mineur', 'autre'];
export const TABLES = [
  // Bloquer est à part de la liste d'amis : refuser ou retirer un ami n'a jamais voulu dire « ne plus l'entendre dans un groupe ».
  'CREATE TABLE IF NOT EXISTS blocks (a TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, b TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, at BIGINT NOT NULL, PRIMARY KEY (a, b))',
  'CREATE INDEX IF NOT EXISTS blocks_b ON blocks (b)',
  // src et dst ne sont pas liés aux comptes : effacer son compte ne doit pas effacer un signalement encore à lire.
  `CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, at BIGINT NOT NULL, place TEXT NOT NULL, why TEXT NOT NULL, src TEXT, dst TEXT, name TEXT NOT NULL, photo TEXT, body TEXT NOT NULL, proof TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0)`,
  'CREATE INDEX IF NOT EXISTS reports_at ON reports (at)', 'CREATE INDEX IF NOT EXISTS reports_dst ON reports (dst)',
];

/* Base */
export function memory(db, one, clean, store) {
  const idOf = async code => (await one('SELECT id FROM accounts WHERE code = $1', [clean(code, 12).toUpperCase()]))?.id;
  return {
    idOf,
    async blocks(id) { return new Set((await db.all('SELECT b FROM blocks WHERE a = $1', [id])).map(r => r.b)); },
    // Vrai si l'un des deux a bloqué l'autre.
    async barred(a, b) { return !!(await one('SELECT 1 AS n FROM blocks WHERE (a = $1 AND b = $2) OR (a = $2 AND b = $1) LIMIT 1', [a, b])); },
    async blocked(id) { return (await db.all('SELECT c.code, c.name, c.skin FROM blocks b JOIN accounts c ON c.id = b.b WHERE b.a = $1 ORDER BY b.at DESC', [id])).map(r => ({ code: r.code, name: r.name, skin: Number(r.skin) })); },
    async block(a, b) {
      if (a === b) return false;
      if (Number((await one('SELECT COUNT(*) AS n FROM blocks WHERE a = $1', [a])).n) >= MAX_BLOCKS) return false;
      await db.all('INSERT INTO blocks (a, b, at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [a, b, Date.now()]);
      const were = (await db.all("SELECT a FROM friends WHERE a = $1 AND b = $2 AND state = 'ok'", [a, b])).length;
      await db.all('DELETE FROM notes WHERE (src = $1 AND dst = $2) OR (src = $2 AND dst = $1)', [a, b]);
      await db.all("DELETE FROM friends WHERE (a = $1 AND b = $2) OR (a = $2 AND b = $1 AND state <> 'blocked')", [a, b]);
      // Chacun quitte les sorties de l'autre : le code du groupe y est écrit.
      for (const [x, y] of [[a, b], [b, a]]) await db.all('DELETE FROM comers WHERE account = $1 AND outing IN (SELECT id FROM outings WHERE owner = $2)', [x, y]);
      // L'ancienne adresse de la photo ne doit plus s'ouvrir chez l'ex-ami.
      if (were) for (const x of [a, b]) await db.all('UPDATE accounts SET photo = $1 WHERE id = $2 AND photo IS NOT NULL', [randomUUID(), x]);
      return true;
    },
    async unblock(a, b) { await db.all('DELETE FROM blocks WHERE a = $1 AND b = $2', [a, b]); },
    async nameOf(id) { return (await one('SELECT name FROM accounts WHERE id = $1', [id]))?.name; },
    async photoOf(id) { return (await one('SELECT photo FROM accounts WHERE id = $1', [id]))?.photo ?? null; },
    async report(r) {
      const id = randomUUID();
      await db.all('INSERT INTO reports (id, at, place, why, src, dst, name, photo, body, proof) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)', [id, Date.now(), r.place, r.why, r.src ?? null, r.dst ?? null, clean(r.name, 40) || 'Anonyme', r.photo ?? null, clean(r.text, 300), JSON.stringify(r.proof ?? [])]);
      return id;
    },
    // Ce que la personne signalée a écrit à celle qui signale, et rien d'autre de la discussion.
    async said(src, dst) { return (await db.all('SELECT body, at FROM notes WHERE src = $1 AND dst = $2 ORDER BY at DESC LIMIT 10', [src, dst])).reverse().map(r => ({ at: Number(r.at), text: r.body })); },
    async planned(o) { const r = await one('SELECT o.owner, o.title, o.place, o.body, o.at, a.name, a.photo FROM outings o JOIN accounts a ON a.id = o.owner WHERE o.id = $1', [o]); return r && { dst: r.owner, name: r.name, photo: r.photo, proof: [r.title, r.place, r.body].filter(Boolean).map(text => ({ at: Number(r.at), text })) }; },
    async reports() {
      const l = await db.all('SELECT r.*, a.name AS now, (SELECT COUNT(*) FROM reports x WHERE x.dst = r.dst) AS n FROM reports r LEFT JOIN accounts a ON a.id = r.dst ORDER BY r.done, r.at DESC LIMIT 200');
      const tag = v => v && createHash('sha256').update('r' + v).digest('hex').slice(0, 6); // reconnaître un même plaignant sans dire qui c'est
      return l.map(r => ({ id: r.id, at: Number(r.at), place: r.place, why: r.why, name: r.name, now: r.now ?? null, photo: r.photo, text: r.body, proof: JSON.parse(r.proof), done: Number(r.done) === 1, n: Number(r.n) || 1, by: tag(r.src) ?? null }));
    },
    async settle(id, what) { // renvoie le compte touché, ou null
      const r = await one('SELECT dst FROM reports WHERE id = $1', [id]); if (!r) return null;
      if (what === 'clean' && r.dst) await db.all("UPDATE accounts SET name = 'Anonyme', photo = NULL, picture = NULL WHERE id = $1", [r.dst]);
      if (what === 'erase' && r.dst) await store().erase(r.dst);
      await db.all('UPDATE reports SET done = $1 WHERE id = $2', [what === 'open' ? 0 : 1, id]);
      return { dst: r.dst };
    },
    // Le signalement reste, mais plus rien ne le relie à la personne qui l'a envoyé.
    async forget(id) { await db.all('DELETE FROM blocks WHERE a = $1 OR b = $1', [id]); await db.all('UPDATE reports SET src = NULL WHERE src = $1', [id]); },
    async tidy() { await db.all('DELETE FROM reports WHERE at < $1', [Date.now() - KEEP]); },
  };
}

/* En direct, dans un groupe. Une personne a : cuts (numéros bloqués pour ce trajet) et blocks (comptes bloqués, venus de la base). */
const holds = (a, b) => !!(a.cuts?.has(b.id) || (b.account && a.blocks?.has(b.account)));
export const cut = (a, b) => a !== b && (holds(a, b) || holds(b, a));
// Le chef coupe un micro : retenu par compte aussi, sinon sortir et revenir suffirait. Devenir chef rend la parole.
export const muted = (g, p) => p.id !== g.lead && !!(g.mutes?.has(p.id) || (p.account && g.mutes?.has(p.account)));
export function setMute(g, p, on) { g.mutes ??= new Set(); for (const k of [p.id, p.account]) if (k) on ? g.mutes.add(k) : g.mutes.delete(k); }
// Les messages gardés du groupe, tels que cette personne a le droit de les lire. `who` (le compte) ne sort jamais du serveur.
export const chatFor = (g, p) => g.chat.filter(l => { const by = g.members.get(l.by); return !(p.cuts?.has(l.by) || (l.who && p.blocks?.has(l.who)) || (by && cut(by, p))); }).map(({ who, ...l }) => l);

export function live(store, groups) {
  const send = (p, m) => { if (p.ws?.readyState === 1) p.ws.send(JSON.stringify(m)); };
  // Dit à une personne, et à elle seule, qui elle bloque dans ce groupe.
  function notify(g, p, more) { const ids = [...g.members.values()].filter(q => q !== p && holds(p, q)).map(q => q.id); if (more || ids.length || p.barring) send(p, { t: 'blocked', ids, ...more }); p.barring = ids.length > 0; }
  async function keep(s, a, b) { if (!await s.block(a.account, b.account)) return false; (a.blocks ??= new Set()).add(b.account); for (const p of [a, b]) if (p.photo) { p.photo = await s.photoOf(p.account); } return true; }
  return {
    notify,
    // Le compte de p vient d'être reconnu : on charge ses blocages, et on range ceux décidés avant.
    async linked(s, g, p) {
      p.blocks = await s.blocks(p.account);
      for (const q of g.members.values()) if (q !== p && q.account) for (const [a, b] of [[p, q], [q, p]]) if (a.cuts?.has(b.id) && !a.blocks?.has(b.account)) await keep(s, a, b);
      for (const q of g.members.values()) if (q === p || holds(q, p)) notify(g, q);
    },
    async block(g, a, b, on) {
      let kept = false; on ? (a.cuts ??= new Set()).add(b.id) : a.cuts?.delete(b.id);
      if (!on && b.account) a.blocks?.delete(b.account);
      notify(g, a);
      try { const s = a.account && b.account && await store(); if (s) { on ? kept = await keep(s, a, b) : (await s.unblock(a.account, b.account), kept = true); } } catch (e) { console.error('blocage', e.message); }
      g.dirty = true; notify(g, a, { id: b.id, on, kept });
    },
    // Blocage changé ailleurs que dans le groupe (liste d'amis, menu).
    async changed(id, other) {
      const s = await store(); if (!s) return; const l = await s.blocks(id);
      for (const g of groups.values()) for (const p of g.members.values()) if (p.account === id) { p.blocks = l; for (const q of g.members.values()) if (q.account === other && !l.has(other)) p.cuts?.delete(q.id); notify(g, p); }
    },
    // Signaler quelqu'un du groupe : c'est le serveur qui joint ses derniers messages, pas la personne qui se plaint.
    async report(g, me, m) {
      let ok = false;
      try {
        const line = g.chat.find(l => l.id === m.line), p = g.members.get(line?.by ?? m.id), by = line?.by ?? p?.id;
        if (by && by !== me.id && REASONS.includes(m.why)) {
          const s = await store(), own = g.chat.filter(l => l.by === by), last = own.slice(-10), proof = (line && !last.includes(line) ? [line, ...last.slice(1)] : last).map(l => ({ at: l.at, text: l.text, ...(l === line && { this: true }) }));
          if (s) { await s.report({ place: 'groupe', why: m.why, src: me.account, dst: p?.account ?? line?.who, name: p?.name ?? line?.name, photo: p?.photo, text: m.text, proof }); ok = true; }
        }
      } catch (e) { console.error('signalement', e.message); }
      send(me, { t: 'reported', ok });
    },
  };
}

/* Par internet */
export async function routes({ s, id, me, path, method, body, json, slow, changed }) { // compte reconnu ; vrai si la demande a été traitée
  if (path === '/api/blocks') {
    if (method === 'GET') return json(200, await s.blocked(id)), true;
    if (method === 'POST') {
      if (slow('b' + id, 30)) return json(429, { why: 'slow' }), true;
      const b = await body(500), o = await s.idOf(b.code); if (!o || o === id) return json(404, { why: 'code' }), true;
      const ok = b.on === false ? (await s.unblock(id, o), true) : await s.block(id, o);
      if (ok) await changed(id, o); return json(200, { ok }), true;
    }
  }
  if (path === '/api/report' && method === 'POST') {
    if (slow('r' + id, 10, DAY / 24)) return json(429, { why: 'slow' }), true;
    const b = await body(2000); if (!REASONS.includes(b.why)) return json(400, { why: 'motif' }), true;
    let r; if (b.outing) r = await s.planned(String(b.outing).slice(0, 40)); else { const o = await s.idOf(b.code); if (o) { r = { dst: o, name: await s.nameOf(o), photo: await s.photoOf(o), proof: await s.said(o, id) }; } }
    if (!r || r.dst === id) return json(404, { why: 'code' }), true;
    await s.report({ ...r, place: b.outing ? 'sortie' : 'messages', why: b.why, src: id, text: b.text }); return json(200, { ok: true }), true;
  }
  return false;
}
const same = (a, b) => { const h = v => createHash('sha256').update(String(v)).digest(); return timingSafeEqual(h(a), h(b)); };
// CLE_MODERATION vide ou trop courte : la page et ses adresses n'existent pas. Les signalements sont gardés quand même.
export function moderation(store, key, tooMany, gone) {
  const on = typeof key === 'string' && key.length >= 16; if (key && !on) console.error('CLE_MODERATION trop courte : 16 caractères au moins, page fermée');
  return { on, async handle(req, res, who, read) {
    const json = (n, b) => res.writeHead(n, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(b));
    if (!on) return json(404, {});
    try {
      if (tooMany('m' + who, 120)) return json(429, { why: 'slow' });
      if (!same(/^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? '', key)) return json(tooMany('mx' + who, 10, DAY / 24) ? 429 : 401, { why: 'cle' });
      const s = await store(); if (!s) return json(503, { why: 'off' });
      if (req.method === 'POST') {
        const b = await read(req, 500); if (!['done', 'open', 'clean', 'erase'].includes(b.what)) return json(400, {});
        const r = await s.settle(String(b.id), b.what); if (!r) return json(404, {});
        if (r.dst && b.what === 'erase') gone(r.dst); if (r.dst && b.what === 'clean') gone(r.dst, true);
      }
      return json(200, await s.reports());
    } catch (e) { console.error('modération', e.message); if (!res.headersSent) json(500, { why: 'error' }); }
  } };
}
