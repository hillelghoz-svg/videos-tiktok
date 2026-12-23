// Serveur : fichiers de l'application + positions en direct (WebSocket).
// Tout reste en mémoire : aucune position n'est écrite sur le disque.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomInt, randomUUID } from 'node:crypto';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const PUBLIC = join(fileURLToPath(new URL('.', import.meta.url)), 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2' };
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sans I, O, 0, 1 : trop faciles à confondre
const LIMITS = [500, 1000, 2000, 5000];
const MAX_MEMBERS = 20;
const MAX_GROUPS = 5000;
const CODE_LENGTH = 8;
const POS_MS = 2 * 60_000; // une position sans nouvelles est effacée au bout de 2 minutes
const GROUP_MS = 12 * 3600_000; // un groupe se termine tout seul après 12 heures

export function startServer({ port = 0, absentMs = 10 * 60_000, handoverMs = 60_000, tickMs = 1000, joinsPerMinute = 20, createsPerMinute = 10, socketsPerIp = 60, helloMs = 10_000, posMs = POS_MS, groupMs = GROUP_MS } = {}) {
  const groups = new Map(); // code -> { code, lead, limit, members: Map }
  const former = new Map(); // ancien code -> groupe : sert seulement à ceux qui ont déjà un jeton
  const tries = new Map(); // adresse -> { n, until } : freine ceux qui devinent les codes
  const sockets = new Map(); // adresse -> connexions ouvertes

  const http = createServer(async (req, res) => {
    for (const [k, v] of Object.entries(headers(req))) res.setHeader(k, v);
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (path === '/api/health') return res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end('{"app":"convoi"}');
      const file = normalize(join(PUBLIC, path === '/' ? 'index.html' : path));
      if (!file.startsWith(PUBLIC + sep)) return res.writeHead(403).end();
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });

  const wss = new WebSocketServer({ server: http, path: '/live', maxPayload: 1024, verifyClient: ({ req }) => sameOrigin(req) });

  wss.on('connection', (ws, req) => {
    // Derrière un hébergeur, la dernière adresse de X-Forwarded-For est celle ajoutée par son proxy.
    const ip = (process.env.TRUST_PROXY && req.headers['x-forwarded-for']?.split(',').pop().trim()) || req.socket.remoteAddress;
    const who = network(ip);
    sockets.set(who, (sockets.get(who) ?? 0) + 1);
    ws.on('close', () => { const n = sockets.get(who) - 1; n ? sockets.set(who, n) : sockets.delete(who); });
    ws.on('error', () => {});
    if (sockets.get(who) > socketsPerIp) return ws.close(4008, 'trop de connexions');
    const hello = setTimeout(() => { if (!me) ws.close(4008, 'rien reçu'); }, helloMs);
    let group = null, me = null, alive = true, budget = 20;
    const refill = setInterval(() => {
      budget = 20;
    }, 5000);
    const ping = setInterval(() => {
      if (!alive) return ws.terminate();
      alive = false;
      ws.ping();
    }, 15_000);
    const send = m => ws.readyState === 1 && ws.send(JSON.stringify(m));
    const enter = (g, m) => {
      if (m.ws && m.ws !== ws) m.ws.close(4000, 'remplacé');
      group = g; me = m; m.ws = ws; m.left = null;
      send({ t: 'in', code: g.code, id: m.id, token: m.token });
      broadcast(g);
    };

    ws.on('pong', () => { alive = true; });
    ws.on('close', () => {
      clearTimeout(hello); clearInterval(refill); clearInterval(ping);
      if (me?.ws === ws) { me.ws = null; me.left = Date.now(); broadcast(group); }
    });
    ws.on('message', raw => { try { read(raw); } catch (e) { console.error(e); ws.close(1011); } });
    function read(raw) {
      if (--budget < 0) return ws.close(4008, 'trop de messages');
      let m;
      try { m = JSON.parse(raw); } catch { return; }
      if (!m || typeof m !== 'object') return;

      if (!me && m.t === 'create') {
        if (tooMany('+' + who, createsPerMinute)) return send({ t: 'no', why: 'slow' });
        if (groups.size >= MAX_GROUPS) return send({ t: 'no', why: 'full' });
        const g = { code: newCode(groups, former), born: Date.now(), lead: null, limit: 1000, members: new Map() };
        const p = person(g, m.name);
        g.lead = p.id;
        groups.set(g.code, g);
        return enter(g, p);
      }
      if (!me && m.t === 'join') {
        const code = text(m.code).toUpperCase(), g = groups.get(code), known = g ?? former.get(code);
        const back = known && [...known.members.values()].find(p => p.token === m.token);
        if (back) return enter(known, back);
        // Seuls les codes faux comptent, mais une fois freiné, même un bon code est refusé.
        if ((tries.get(who)?.until > Date.now() ? tries.get(who).n : 0) >= joinsPerMinute) return send({ t: 'no', why: 'slow' });
        if (!g) { tooMany(who, joinsPerMinute); return send({ t: 'no', why: 'code' }); }
        if (g.members.size >= MAX_MEMBERS) return send({ t: 'no', why: 'full' });
        return enter(g, person(g, m.name));
      }
      if (!me || me.ws !== ws) return;
      if (m.t === 'pos' && inRange(m.lat, 90) && inRange(m.lon, 180)) {
        me.pos = { lat: m.lat, lon: m.lon, speed: inRange(m.speed, 150) ? Math.max(0, m.speed) : 0, heading: inRange(m.heading, 360) ? m.heading : null };
        me.seen = Date.now();
        group.dirty = true;
      } else if (m.t === 'limit' && me.id === group.lead && LIMITS.includes(m.limit)) {
        group.limit = m.limit;
        broadcast(group);
      } else if (m.t === 'leave') {
        const g = group, id = me.id;
        me = group = null;
        remove(g, id);
        ws.close(1000);
      } else if (m.t === 'kick' && me.id === group.lead && m.id !== me.id && group.members.has(m.id)) {
        // La personne retirée connaît le code : on en donne un nouveau au groupe.
        const out = group.members.get(m.id);
        groups.delete(group.code); former.set(group.code, group);
        group.code = newCode(groups, former); groups.set(group.code, group);
        remove(group, m.id);
        out.ws?.close(4001, 'retiré');
      }
    }
  });

  function tooMany(ip, max) {
    const now = Date.now();
    let t = tries.get(ip);
    if (!t || t.until < now) tries.set(ip, t = { n: 0, until: now + 60_000 });
    return ++t.n > max;
  }
  function remove(g, id) {
    g.members.delete(id);
    if (!g.members.size) return end(g);
    // Le chef est parti : on passe le rôle au plus ancien encore connecté.
    if (g.lead === id) g.lead = ([...g.members.values()].find(p => p.ws) ?? g.members.values().next().value).id;
    broadcast(g);
  }
  function end(g) {
    for (const p of g.members.values()) p.ws?.close(4002, 'terminé');
    g.members.clear();
    groups.delete(g.code);
    for (const [c, x] of former) if (x === g) former.delete(c);
  }
  function broadcast(g) {
    g.dirty = false;
    const now = Date.now();
    for (const p of g.members.values()) if (p.pos && now - p.seen > posMs) p.pos = null;
    const members = [...g.members.values()].map(p => ({ id: p.id, name: p.name, ...p.pos, age: p.pos ? now - p.seen : null, online: !!p.ws }));
    const msg = JSON.stringify({ t: 'state', code: g.code, lead: g.lead, limit: g.limit, members });
    for (const p of g.members.values()) if (p.ws?.readyState === 1) p.ws.bufferedAmount > 262144 ? p.ws.terminate() : p.ws.send(msg);
  }

  let n = 0;
  const tick = setInterval(() => {
    const now = Date.now(), all = ++n % 5 === 0;
    for (const g of groups.values()) {
      if (now - g.born > groupMs) { end(g); continue; }
      for (const p of [...g.members.values()]) if (!p.ws && now - p.left > absentMs) remove(g, p.id);
      const lead = g.members.get(g.lead), next = [...g.members.values()].find(p => p.ws);
      if (lead && !lead.ws && now - lead.left > handoverMs && next) { g.lead = next.id; g.dirty = true; } // chef injoignable
      // Un envoi régulier même sans mouvement : l'âge des positions doit continuer à avancer.
      if (groups.has(g.code) && (g.dirty || all)) broadcast(g);
    }
    if (all) for (const [ip, t] of tries) if (t.until < now) tries.delete(ip);
  }, tickMs);

  return new Promise(ok => http.listen(port, () => ok({
    port: http.address().port, groups,
    close: () => { clearInterval(tick); for (const c of wss.clients) c.terminate(); wss.close(); http.close(); },
  })));
}

const inRange = (v, max) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= max;
function sameOrigin(req) {
  if (!req.headers.origin) return true; // pas un navigateur
  try { return new URL(req.headers.origin).host === req.headers.host; } catch { return false; }
}
const text = v => typeof v === 'string' ? v : '';
// En IPv6 un seul abonné possède des milliards d'adresses : on compte par réseau /64.
function network(ip) {
  if (!ip?.includes(':') || ip.startsWith('::ffff:')) return ip;
  const [a, b] = ip.split('::'), left = a ? a.split(':') : [], right = b ? b.split(':') : [];
  const all = b === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return all.slice(0, 4).join(':');
}
function headers(req) {
  const host = /^[\w.:-]+$/.test(req.headers.host ?? '') ? req.headers.host : '';
  return {
    'content-security-policy': `default-src 'none'; script-src 'self'; worker-src blob:; child-src blob:; style-src 'self'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self' ${host && `ws://${host} wss://${host}`} https://tiles.openfreemap.org; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`,
    'permissions-policy': 'geolocation=(self), screen-wake-lock=(self)',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    ...(req.headers['x-forwarded-proto'] === 'https' && { 'strict-transport-security': 'max-age=31536000' }),
  };
}
function newCode(groups, former) {
  let c;
  do c = Array.from({ length: CODE_LENGTH }, () => LETTERS[randomInt(LETTERS.length)]).join(''); while (groups.has(c) || former.has(c));
  return c;
}
function person(g, name) {
  // \p{C} : caractères invisibles, qui permettraient d'imiter le prénom d'un autre.
  const base = text(name).replace(/\p{C}/gu, '').replace(/\s+/g, ' ').trim(), short = [...base].slice(0, 16).join('') || 'Anonyme';
  const taken = new Set([...g.members.values()].map(p => p.name.toLowerCase()));
  let unique = short;
  for (let i = 2; taken.has(unique.toLowerCase()); i++) unique = `${short} ${i}`;
  const p = { id: randomUUID().slice(0, 8), token: randomUUID(), name: unique, pos: null, seen: 0, ws: null, left: null };
  g.members.set(p.id, p);
  return p;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { port } = await startServer({ port: Number(process.env.PORT) || 3000 });
  console.log(`Application prête : http://localhost:${port}`);
}
