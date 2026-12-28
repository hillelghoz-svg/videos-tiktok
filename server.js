// Serveur : fichiers de l'application + positions en direct (WebSocket).
// Les groupes et les positions restent en mémoire. Seuls les comptes sont gardés (store.js) : profil, amis, messages, total de kilomètres.
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { pipeline } from 'node:stream';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import { WebSocketServer } from 'ws';
import * as maps from './geo.js';
import { metres, track, remaining, against } from './public/logic.js';
import { clean, firstName, openStore, SKINS } from './store.js';
import { accounts, body as readBody } from './accounts.js';
import { copilot } from './ia.js';
import { chatFor, cut, live, moderation, muted, setMute } from './respect.js';
import { tickets, SHARED, mark } from './billet.js';
import { inFrance } from './public/france.js';
import { hidden } from './prives.js';
import { unpack, shut } from './public/salon.js';
import { shell } from './coquille.js';
import { pub } from './pub.js';
import { tally as totals, today } from './compte.js';
import { clips } from './voix.js';
import { model, owned, PAINTS } from './public/voitures.js';

const PUBLIC = join(fileURLToPath(new URL('.', import.meta.url)), 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.apk': 'application/vnd.android.package-archive', '.mp3': 'audio/mpeg' };
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sans I, O, 0, 1 : trop faciles à confondre
const LIMITS = [500, 1000, 2000, 5000];
const MAX_MEMBERS = 20;
const MAX_GROUPS = 5000;
const CODE_LENGTH = 8;
const VEHICLES = ['auto', 'moto', 'van', 'scoot'];
const COLORS = 8;
const MAX_TALKERS = 4;
const SALON = 32, MAX_VOICES = 6; // salon vocal : numéros à partir de 32 (le talkie prend les premiers), six voix à la fois
const QUICK = ['essence', 'pause', 'attendez', 'ok', 'devant', 'merci'], ORDERS = ['arret', 'repart']; // consignes : le chef de file ou son bras droit
const LOTS = ['musique', 'cafe', 'arret']; // tirage au sort : qui choisit la musique, qui paie le café, qui choisit le prochain arrêt
const STOPS = ['essence', 'cafe', 'manger', 'toilettes'];
// Durée de vie d'un signalement. « controle » est une zone, jamais un point exact.
const THANKS = ['copilote', 'guide', 'ambiance', 'pause']; // remerciements de fin de virée
const HAZARDS = { controle: 30, accident: 60, objet: 45, bouchon: 30, travaux: 180, glisse: 120 };
const ZONE_M = 1500, GRID_M = 2000; // zone de 1,5 km de rayon, posée sur une grille fixe
const POS_MS = 2 * 60_000; // une position sans nouvelles est effacée au bout de 2 minutes
const GROUP_MS = 12 * 3600_000; // un groupe se termine tout seul après 12 heures, sauf si quelqu'un appuie sur « On continue »
const MORE_MS = 6 * 3600_000, MOST_MS = 24 * 3600_000; // six heures de plus à chaque fois, un jour au plus
const FAR_M = 50_000; // une virée ensemble : pas à plus de 50 km l'un de l'autre
const SMALL = 5; // jusqu'à cinq, une position par seconde ; au-delà, toutes les deux secondes

// NEON_URL remplace DATABASE_URL après avoir tout copié. On accepte la commande « psql '…' » que Neon propose de copier.
const NEON = /postgres(?:ql)?:\/\/[^\s'"]+/.exec(process.env.NEON_URL ?? '')?.[0];
// CONTACT : adresse publique des pages confidentialité, règles et suppression. Vide : les pages disent qu'elle n'est pas encore en place.
const CONTACT = /^[\w.+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.exec((process.env.CONTACT ?? '').trim())?.[0] ?? '';
// ADRESSE : la nouvelle adresse de l'application, que l'ancienne propose à ses habitués (public/arrive.js).
const HOME = /^https:\/\/[a-z0-9.-]+$/.exec(process.env.ADRESSE ?? '')?.[0] ?? '';
// RESPONSABLE : nom de la personne responsable, affiché sur les pages confidentialité et règles. Vide : rien n'est affiché.
const OWNER = (process.env.RESPONSABLE ?? '').replace(/[\p{C}<>]/gu, '').trim().slice(0, 80);
// Lien entre le site et l'appli Android. Empreintes SHA-256 séparées par des virgules : clé de signature Google Play, et clé d'envoi. Vide ou mal écrit : 404.
export function assetlinks(pack = process.env.ANDROID_PAQUET, prints = process.env.ANDROID_EMPREINTES) {
  const name = (pack ?? '').trim(), keys = (prints ?? '').toUpperCase().split(/[\s,]+/).filter(k => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(k));
  if (!/^[a-z]\w*(\.[a-z]\w*)+$/i.test(name) || !keys.length) return null;
  return JSON.stringify([{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: name, sha256_cert_fingerprints: keys } }]);
}
const gzip = promisify(zlib.gzip), brotli = promisify(zlib.brotliCompress);
// L'hébergeur gratuit donne 5 Go par mois, puis coupe tout le site. Passé 70 %, les voix et l'application Android ne partent plus : la voix du téléphone prend le relais, le GPS continue.
const QUOTA = (Number(process.env.QUOTA_GO) || 5) * 1e9, HEAVY = .7;
export function startServer({ port = 0, absentMs = 10 * 60_000, handoverMs = 3 * 60_000, tickMs = 1000, joinsPerMinute = 60, createsPerMinute = 120, socketsPerIp = 300, strangers = 60, helloMs = 10_000, apartMs = 60_000, posMs = POS_MS, groupMs = GROUP_MS, moreMs = MORE_MS, mostMs = MOST_MS, warnMs = 15 * 60_000, maxGroups = MAX_GROUPS, restMs = 20_000, voteMs = 45_000, readyMs = 120_000, blinkMs = 4000, drawMs = 20_000, talkMs = 60_000, byeMs = 90_000, finishMs = 120_000, saveMs = 15 * 60_000, topSpeed = 45, geo = maps, base = NEON || process.env.DATABASE_URL, from = NEON && process.env.DATABASE_URL, db, quota = QUOTA, secret = base, ia = copilot(), contact = CONTACT, modKey = process.env.CLE_MODERATION?.trim(), ads: adOptions } = {}) {
  const groups = new Map(); // code -> { code, lead, limit, members: Map }
  const former = new Map(); // ancien code -> groupe : sert seulement à ceux qui ont déjà un jeton
  const dead = new Map(); // code d'un groupe terminé -> jusqu'à quand on refuse ses billets
  const asleep = new Map(); // groupe vide effacé faute de place -> jusqu'à quand ses billets le recréent
  const slips = tickets(secret), prints = new Map(), kept = shell(PUBLIC), clip = clips(PUBLIC); // empreintes des fichiers, copie gardée par les téléphones
  const tries = new Map(); // adresse -> { n, until } : freine ceux qui devinent les codes
  const sockets = new Map(); // adresse -> connexions ouvertes
  const waiting = new Map(); // adresse -> connexions qui n'ont encore ni groupe ni place
  // Un opérateur mobile peut donner la même adresse à beaucoup d'abonnés : large pour ceux qui roulent, serré pour ceux qui ne disent rien. Le journal compte les refus, sans l'adresse.
  let turned = 0; const tallyUp = (m, k, d) => { const n = (m.get(k) ?? 0) + d; n > 0 ? m.set(k, n) : m.delete(k); return n; };

  // La base peut dormir ou manquer : l'application marche sans, et on réessaie plus tard.
  let opened = null, retry = 0;
  const store = async () => {
    if (!opened && Date.now() > retry) { retry = Date.now() + 15_000; opened = openStore(base, db, from).catch(e => { console.error('base', e.message); opened = null; return null; }); }
    return opened;
  };
  store();
  // Compte supprimé (ou, avec `face`, prénom et photo retirés) : plus rien de lui ne doit rester dans les groupes ouverts.
  const gone = (id, face) => {
    for (const g of groups.values()) {
      if (!face) { g.chat = g.chat.filter(l => l.who !== id && g.members.get(l.by)?.account !== id); g.mutes?.delete(id); }
      for (const p of g.members.values()) if (p.account === id) { Object.assign(p, face ? { name: 'Anonyme', photo: null } : { name: 'Anonyme', account: null, uid: null, photo: null, blocks: null, drove: 0, garage: null }); g.dirty = true; }
      for (const [k, p] of g.gone ?? []) if (p.account === id) face ? Object.assign(p, { name: 'Anonyme', photo: null }) : g.gone.delete(k);
    }
    if (!face) driving.delete(id);
  };
  const respect = live(store, groups), days = totals(store), desk = moderation(store, modKey, tooMany, gone, async s => { await days.save(); return s.days(today(Date.now() - 29 * 864e5)); }, () => { said = null; });
  // Messages de Rallypote : une lecture de la base par minute au plus, quel que soit le monde.
  let said = null; const news = async () => { if (!desk.on) return []; if (!said || Date.now() - said.at > 60_000) { try { const s = await store(); said = { at: Date.now(), list: s ? await s.news() : said?.list ?? [] }; } catch (e) { console.error('nouvelles', e.message); said = { at: Date.now(), list: said?.list ?? [] }; } } return said.list; };
  // Pas de vidéo en groupe, ni en roulant. Seul et à l'arrêt, l'application est reliée au serveur aussi : cela ne compte pas.
  const busy = id => { const p = driving.get(id); return !!p?.ws && ((p.pos?.speed > 1.5 && Date.now() - p.seen < 15_000) || [...groups.values()].some(g => g.members.get(p.id) === p && g.members.size > 1)); };
  const ads = pub({ store, read: readBody, tooMany, busy, stale: () => account.stale(), ...adOptions });
  const account = accounts(store, tooMany, gone, async (id, other, still) => { if (!still) await respect.changed(id, other); await respect.faces(id, other); }, {
    // Sorties prévues : le code n'est montré que si le groupe existe encore, et le groupe retient de quelle sortie il vient.
    live: (code, id) => groups.has(code) && !(id && groups.get(code).banned?.has(id)),
    out: (code, id, by) => { const g = groups.get(code); if (g) expel(g, [...g.members.values()].find(p => p.account === id), id, by); },
    leads: (code, id) => { const g = groups.get(code); return g?.members.get(g.lead)?.account === id; },
    start: async (s, id, outing, code) => { // d'abord la preuve que ce groupe est bien mené par cette personne, ensuite seulement son code est écrit
      const g = groups.get(code), lead = g?.members.get(g.lead);
      for (let i = 0; i < 20 && lead && !lead.account; i++) await new Promise(r => setTimeout(r, 200)); // compte pas encore relié
      if (lead?.account !== id || !groups.has(code) || g.lead !== lead.id) return { why: 'groupe' };
      const r = await s.start(id, outing, code, c => groups.has(c)); if (r.why) return r;
      if (r.code !== code) return groups.get(r.code)?.banned?.has(id) ? { why: 'retire' } : r.o;
      g.outing = outing; await boss(g); if (g.code !== code) recode(g, code); // quelqu'un a été retiré entre-temps
      return r.o;
    },
  });
  const driving = new Map(); // compte -> personne : un seul trajet compté à la fois

  const http = createServer(async (req, res) => {
    for (const [k, v] of Object.entries(headers(req))) res.setHeader(k, v);
    try {
      const url = new URL(req.url, 'http://x'), path = decodeURIComponent(url.pathname);
      // L'ancienne adresse ne doit plus pouvoir être installée sur un téléphone.
      if (path === '/manifest.webmanifest' && HOME && /\.onrender\.com$/.test(req.headers.host ?? '')) return res.writeHead(404).end();
      if (path === '/.well-known/assetlinks.json') { const l = assetlinks(); return l ? res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'public, max-age=300' }).end(l) : res.writeHead(404).end(); }
      if (path === '/api/health') return res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(`{"app":"convoi","ia":${ia.on}${ads.on ? `,"pub":true` : ``}${HOME && `,"home":"${HOME}"`}}`);
      // Ce que les pages publiques ne peuvent pas deviner : elles n'affirment que ce qui est vrai de ce serveur-là.
      if (path === '/api/infos') return res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify({ contact, owner: OWNER, ia: ia.on, reports: desk.on, news: (await news())[0]?.at ?? 0, version: (await kept())?.version?.slice(0, 6), old: !!from }));
      if (path === '/api/nouvelles') return res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(await news()));
      if (path === '/api/moderation') return sameOrigin(req) ? desk.handle(req, res, network(address(req)), readBody).finally(account.stale) : res.writeHead(403).end();
      if (path === '/api/visites') return sameOrigin(req) && ['GET', 'POST'].includes(req.method) ? desk.count(req, res, network(address(req)), async () => ({ ...await days.live(), online: wss.clients.size, groups: [...groups.values()].filter(g => [...g.members.values()].filter(p => p.ws).length > 1).length }), readBody) : res.writeHead(403).end();
      if (/^\/(moderation|visites)\b/.test(path) && !desk.on) return res.writeHead(404).end();
      // Un problème, une idée : sans compte, sans position ni prénom. Lu sur la page de modération, donc seulement si elle est ouverte.
      if (path === '/api/avis') {
        const json = (n, b) => res.writeHead(n, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(b)), who = network(address(req));
        if (req.method !== 'POST' || !sameOrigin(req)) return res.writeHead(403).end(); if (!desk.on) return json(404, { why: 'off' }); if (tooMany('avis' + who, 10, 3600_000)) return json(429, { why: 'slow' });
        try { const b = await readBody(req, 4000), t = String(b.text ?? '').trim(); if (t.length < 3) return json(400, { why: 'vide' }); const s = await store(); if (!s) return json(503, { why: 'off' }); await s.opinion(b.why === 'idee' ? 'idee' : 'probleme', t, `Version ${(await kept())?.version?.slice(0, 6) ?? '?'}, ${b.group === true ? 'en groupe' : 'seul'}, ${String(req.headers['user-agent'] ?? '').slice(0, 160)}`); desk.news(); return json(200, { ok: true }); } catch (e) { return json(e.code ?? 503, { why: 'off' }); }
      }
      if (path === '/api/search') {
        const q = (url.searchParams.get('q') ?? '').trim().slice(0, 100), json = (n, b) => res.writeHead(n, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(b));
        if (q.length < 3 && !/^(bp|bk|hm)$/i.test(q)) return json(200, []);
        const typing = url.searchParams.has('s');
        if (tooMany((typing ? '~' : '?') + network(address(req)), typing ? 200 : 40)) return json(429, []);
        try { return json(200, await geo.search(q, parseFloat(url.searchParams.get('lat')), parseFloat(url.searchParams.get('lon')), typing)); } catch (e) { console.error('recherche', e.message); return json(502, []); }
      }
      // Avant d'entrer : qui invite, et le groupe existe-t-il encore ? Mêmes freins que pour entrer, pour ne pas aider à deviner les codes.
      if (path === '/api/apercu') {
        const json = (n, b) => res.writeHead(n, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(b)), who = network(address(req));
        if (req.method !== 'POST' || !sameOrigin(req)) return res.writeHead(403).end();
        if (tooMany('^' + who, 120) || (tries.get(who)?.until > Date.now() && tries.get(who).n >= joinsPerMinute)) return json(429, { why: 'slow' });
        let b; try { b = await readBody(req, 200); } catch { return json(400, { why: 'illisible' }); }
        const g = groups.get(text(b.code).toUpperCase());
        if (!g) { tooMany(who, joinsPerMinute); return json(404, { why: 'code' }); }
        if (g.closed) return json(403, { why: 'closed' });
        if (g.members.size >= MAX_MEMBERS) return json(403, { why: 'full' });
        return json(200, { host: g.members.get(g.lead)?.name ?? 'Un ami', n: g.members.size });
      }
      if (path === '/api/ask') {
        const json = (n, b) => res.writeHead(n, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(b)), who = network(address(req));
        if (req.method !== 'POST' || !sameOrigin(req)) return res.writeHead(403).end();
        if (tooMany('$' + who, 8) || tooMany('$j' + who, 60, 864e5)) return json(429, { why: 'slow' });
        try { return json(200, await ia.answer(await readBody(req, 6000))); } catch (e) { console.error('ia', e.message); return json(502, { why: 'panne' }); }
      }
      if (await ads.serve(req, res, url, network(address(req)))) return; // avant le contrôle d'origine : c'est Google qui appelle
      if (path.startsWith('/api/')) return sameOrigin(req) ? account(req, res, url, network(address(req))) : res.writeHead(403).end();
      if (/^\/voix\/|\.apk$/.test(path) && await spent() > quota * HEAVY) return res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }).end('Téléchargement en pause jusqu’au mois prochain.');
      if (path.startsWith('/p/')) { // par morceaux si le lecteur le demande : Safari ne lit une vidéo qu'ainsi
        const b = await hidden(path); if (!b) return res.writeHead(404).end();
        const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? ''), from = m ? +m[1] : 0, to = Math.min(m?.[2] ? +m[2] : Infinity, b.length - 1); if (from > to) return res.writeHead(416, { 'content-range': `bytes */${b.length}` }).end();
        return res.writeHead(m ? 206 : 200, { 'content-type': 'video/mp4', 'content-length': to - from + 1, 'accept-ranges': 'bytes', ...(m && { 'content-range': `bytes ${from}-${to}/${b.length}` }), 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer', 'content-security-policy': `default-src 'none'; media-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'` }).end(req.method === 'HEAD' ? undefined : b.subarray(from, to + 1)); // la règle du site interdit toute vidéo, même ouverte seule
      }
      const bit = await clip(path); if (bit) return res.writeHead(200, { 'content-type': 'audio/mpeg', 'content-length': bit.length, 'cache-control': 'public, max-age=31536000, immutable' }).end(bit);
      const file = normalize(join(PUBLIC, path === '/' ? 'index.html' : /^\/(confidentialite|regles|suppression|moderation|visites)$/.test(path) ? path + '.html' : path));
      if (!file.startsWith(PUBLIC + sep)) return res.writeHead(403).end();
      // Empreinte du contenu : un fichier inchangé n'est pas renvoyé.
      const zip = /\.(js|css|html|json|svg|webmanifest)$/.test(file) && ['br', 'gzip'].find(k => (req.headers['accept-encoding'] ?? '').includes(k)); if (zip) res.setHeader('vary', 'accept-encoding');
      const at = await stat(file), key = `${at.mtimeMs}|${at.size}`; let body, tag = prints.get(file);
      if (tag?.key !== key) { body = await readFile(file); prints.set(file, tag = { key, v: `W/"${createHash('sha256').update(body).digest('base64url').slice(0, 20)}"` }); }
      // La page porte le numéro de la version entière ; sw.js reçoit la liste des fichiers à garder.
      if (path === '/' && req.method === 'GET' && req.headers['sec-fetch-mode'] === 'navigate') days.one('pages'); // une vraie visite : ni robot d'aperçu, ni copie gardée par le téléphone
      const whole = /^\/(index\.html|sw\.js)?$/.test(path) && await kept();
      if (whole) { tag = { v: `W/"${whole.version}-${tag.v.slice(3)}` }; res.setHeader('x-version', whole.version); if (path === '/sw.js') body = (body ?? await readFile(file)).toString().replace(/\/\*COQUILLE\*\/\{.*?\}/, () => JSON.stringify(whole)); }
      res.setHeader('etag', tag.v); res.setHeader('cache-control', url.searchParams.has('v') ? 'public, max-age=31536000, immutable' : 'no-cache');
      if (req.headers['if-none-match']?.split(/, */).includes(tag.v)) return res.writeHead(304).end();
      // Gros fichier (application Android, voix) : par morceaux, sinon quarante téléchargements lents rempliraient la mémoire.
      if (!zip && !whole && at.size > 256e3) { body = null; res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'content-length': at.size }); return req.method === 'HEAD' ? res.end() : pipeline(createReadStream(file), res, () => {}); }
      body ??= await readFile(file);
      // Brotli : un cinquième de moins que gzip. MapLibre, le plus lourd, est compressé d'avance (maplibre-gl.js.br) : au niveau maximal, l'hébergement gratuit y passerait dix secondes.
      if (zip) { const p = prints.get(file); body = !whole && p[zip] || (zip === 'gzip' ? await gzip(body) : await readFile(file + '.br').catch(() => brotli(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: whole ? 5 : 9 } }))); if (!whole) p[zip] = body; res.setHeader('content-encoding', zip); }
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });

  // Octets envoyés ce mois-ci : l'hébergement gratuit a un plafond. Rangé en base avec les kilomètres, jamais par un réveil à part.
  const lines = new Set(); let sent = 0, known = null, month = ''; // known : ce que la base a déjà compté ce mois-ci, relu au démarrage
  const weigh = c => { sent += c.bytesWritten - (c.told ?? 0); c.told = c.bytesWritten; };
  http.on('connection', c => { lines.add(c); c.on('close', () => { weigh(c); lines.delete(c); }); });
  const meter = async last => { for (const c of lines) weigh(c); if (sent < (last ? 1 : 1e6)) return; const n = sent; sent = 0; onway += n; try { const s = await store(); if (!s) throw 0; const all = await s.meter(n), was = all - n; known = all; for (const x of [.5, HEAVY, .85]) if (was < x * quota && all >= x * quota) console.warn(`trafic : ${(all / 1e9).toFixed(1)} Go ce mois-ci`); } catch { sent += n; } onway -= n; };
  let onway = 0;
  // Total du mois, même juste après un redémarrage. Sans base, on ne compte que depuis le démarrage.
  const spent = async () => {
    const m = new Date().toISOString().slice(0, 7); if (m !== month) { month = m; known = null; }
    for (const c of lines) weigh(c);
    if (known == null) { const read = async () => { const s = await store(); if (s) try { const n = await s.meter(0); known ??= n; } catch {} }; await Promise.race([read(), new Promise(r => setTimeout(r, 2000))]); } // base endormie : on n'attend pas
    return (known ?? 0) + sent + onway;
  };

  const wss = new WebSocketServer({ server: http, path: '/live', maxPayload: 4096,
    // Positions et états, très répétitifs : trois fois moins d'octets. La voix, elle, ne se compresse pas (voir `binary`).
    perMessageDeflate: { threshold: 150, serverMaxWindowBits: 12, clientNoContextTakeover: true, zlibDeflateOptions: { level: 1, memLevel: 5 }, concurrencyLimit: 4 }, verifyClient: ({ req }) => sameOrigin(req) });

  wss.on('connection', (ws, req) => {
    const who = network(address(req));
    let unknown = true; const named = () => { if (unknown) { unknown = false; tallyUp(waiting, who, -1); } };
    const open = tallyUp(sockets, who, 1), mute = tallyUp(waiting, who, 1);
    ws.on('close', () => { tallyUp(sockets, who, -1); named(); });
    ws.on('error', () => {});
    if (open > socketsPerIp || mute > strangers) { turned++; return ws.close(4008, 'trop de connexions'); }
    const hello = setTimeout(() => { if (!me) ws.close(4008, 'rien reçu'); }, helloMs);
    let bye = null; // parti du groupe, mais la ligne reste ouverte un moment pour les mercis
    let group = null, me = null, v = 1, alive = true, budget = 20, sound = 70;
    const refill = setInterval(() => {
      budget = 20; sound = 70;
    }, 5000);
    const ping = setInterval(() => {
      if (!alive) return ws.terminate();
      alive = false;
      ws.ping();
    }, 15_000);
    const picks = () => me.id === group.lead || me.id === group.helper; // le chef, ou son bras droit
    const send = m => ws.readyState === 1 && ws.send(JSON.stringify(m));
    const history = (g, p) => { const list = chatFor(g, p); if (list.length) p.ws?.readyState === 1 && p.ws.send(JSON.stringify({ t: 'chats', list })); };
    const enter = (g, m, later, back) => { // later : son compte n'est pas encore lu, donc on ne sait pas encore qui est bloqué
      hush(g, m.id); m.salon = null; // l'ancienne ligne ne rendra plus rien ; une page encore au salon le redit au retour
      if (m.ws && m.ws !== ws) m.ws.close(4000, 'remplacé'); named();
      if (g.deputy === m.id) crown(g, m.id); // le chef d'origine est revenu
      group = g; me = m; m.ws = ws; m.net = who; m.left = null; m.lost = back ? 1 : 0; m.v = v; m.vague = false; m.slip = null; m.behind = false;
      send({ t: 'in', code: g.code, id: m.id, token: m.token, v: 2, ...(back && { back }) }); // back : la place vient d'un billet, le serveur a tout oublié
      tellOff(m);
      send({ t: 'route', route: g.route, ...(!g.route && g.dest && !g.dest.libre && { same: g.dest }) }); // même vide : l'ancien tracé a pu être retiré pendant une coupure ; `same` : à garder si c'est encore cette destination
      if (g.talkers.size) send(speaking(g));
      if (!later) history(g, m); respect.notify(g, m);
      if (g.thanks.size) send(podium(g));
      broadcast(g);
    };

    // Relie la personne à son compte : avatar, photo et kilomètres.
    const link = async (p, key, left = 20, fresh) => {
      const g = group; if (typeof key !== 'string') return;
      if (p.gone) return; p.key = key; clearTimeout(p.again);
      try {
        const s = await store(); if (!s) throw new Error('indisponible');
        const a = await s.who(key); if (!a || p.key !== key || p.gone) return;
        // Changement de compte en route : les kilomètres déjà faits vont à l'ancien.
        if (p.account && p.account !== a.id) { save(p); p.along = 0; p.beside = null; p.rode = false; if (driving.get(p.account) === p) driving.delete(p.account); }
        Object.assign(p, { account: a.id, skin: a.skin, photo: a.photo, uid: a.code, ...(a.cleaned && { name: 'Anonyme' }) });
        p.garage = await s.garage(a.id); if (p.key !== key || p.gone) return;
        if (driving.get(a.id) !== p) { const o = driving.get(a.id); if (o) save(o); driving.set(a.id, p); }
        if (p === me) group.dirty = true;
        await respect.linked(s, g, p);
      } catch (e) { console.error('compte', e.message); if (left && p.ws && !p.gone) { p.again = setTimeout(() => p.ws && link(p, key, left - 1), 20_000); p.again.unref(); } } finally { if (fresh) history(g, p); } // la base peut revenir en route
    };
    ws.on('pong', () => { alive = true; });
    ws.on('close', () => {
      clearTimeout(hello); clearInterval(refill); clearInterval(ping);
      if (me?.ws === ws) { save(me); me.ws = me.salon = null; me.left = Date.now(); hush(group, me.id); group.vote ? count(group) : group.dirty = true; if (group.ready) gather(group); }
    });
    ws.on('message', (raw, binary) => { try { binary ? voice(raw) : read(raw); } catch (e) { console.error(e); ws.close(1011); } });
    // Talkie : plusieurs personnes peuvent parler en même temps, comme au téléphone. Le son est relayé
    // en direct, jamais gardé ; le premier octet dit qui parle, pour que chaque téléphone mélange les voix.
    function voice(raw) {
      if (!me || me.ws !== ws) return;
      const t = group.talkers.get(me.id);
      if (!t) return salon(raw);
      if (raw.length > 8192 || --sound < 0 || Date.now() > t.until || muted(group, me)) return;
      t.heard = Date.now(); t.loud = true;
      const out = Buffer.concat([Buffer.of(t.slot), raw]), light = raw.length === 803; let old = out; // 803 : son léger, illisible pour les anciennes pages
      if (light && [...group.members.values()].some(p => p !== me && p.ws && p.v < 2)) { const f = unpack(raw); if (!f) return; old = Buffer.concat([Buffer.of(t.slot), shut(f)]); }
      for (const p of group.members.values()) if (p !== me && !cut(me, p) && !together(me, p) && p.ws?.readyState === 1 && p.ws.bufferedAmount < 65536) p.ws.send(p.v < 2 ? old : out, { binary: true, compress: false });
    }
    // Salon : la voix ne va qu'à ceux qui y sont, et pas à ceux qui ont coupé cette personne.
    function salon(raw) {
      const now = Date.now(), on = group.air ??= new Map();
      if (!me.salon?.mic || muted(group, me) || raw.length > 1200 || --sound < 0) return;
      for (const [id, at] of on) if (now - at > 700) on.delete(id);
      if (!on.has(me.id) && on.size >= MAX_VOICES) return;
      on.set(me.id, now);
      const out = Buffer.concat([Buffer.of(me.salon.slot), raw]);
      for (const p of group.members.values()) if (p !== me && !cut(me, p) && !together(me, p) && p.salon && !p.salon.deaf.has(me.id) && p.ws?.readyState === 1 && p.ws.bufferedAmount < 65536) p.ws.send(out, { binary: true, compress: false });
    }
    // Lieu choisi par le chef, ou par son bras droit (`by`) : dans ce cas, un chef coupé garde le droit de reprendre son rôle.
    function decided(m) { const p = place(m), own = me.id !== group.helper; if (own) group.deputy = null; else if (p) p.by = me.id; return p; }
    function read(raw) {
      if (raw.length > (me ? 2048 : 4096)) return; // un billet peut accompagner l'arrivée
      if (--budget < 0) { // des appuis rapides sont ignorés, un abus est coupé ; un appel à l'aide et un départ passent toujours
        if (budget < -200) return ws.close(4008, 'trop de messages');
        if (raw.length > 400 || !/"t":"(sos|saw|leave)"/.test(raw)) return;
      }
      let m;
      try { m = JSON.parse(raw); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (bye) return void (m.t === 'thank' && thank(bye.g, bye.p, m));

      if (!me) v = m.v === 2 ? 2 : 1; // les pages restées ouvertes en ancienne version gardent l'ancien format
      if (!me && m.t === 'create') {
        if (tooMany('+' + who, createsPerMinute)) return send({ t: 'no', why: 'slow' });
        if (!space()) return send({ t: 'no', why: 'foule' }); // c'est le serveur qui est plein, pas un groupe
        const g = fresh(newCode(groups, former));
        const p = person(g, m); p.once = text(m.once).slice(0, 40);
        g.lead = p.id;
        groups.set(g.code, g);
        days.one('cartes'); days.most(wss.clients.size); enter(g, p); return void link(p, m.key);
      }
      if (!me && m.t === 'join') {
        const code = text(m.code).toUpperCase(), g = groups.get(code), known = g ?? former.get(code);
        const back = known && [...known.members.values()].find(p => p.token === m.token), once = text(m.once).slice(0, 40), linking = typeof m.key === 'string';
        // Départ redit après une coupure : la personne sort sans être revenue, et les autres le voient tout de suite.
        if (back && m.leaving === true) { back.ws?.close(4000, 'parti'); back.ws = null; tell(known, { t: back.sos ? 'sosleft' : 'left', name: back.name }, back); remove(known, back.id); return ws.close(1000); }
        if (back) { if (known.members.size === 1) dress(back, m); else garb(back, m); enter(known, back); return void link(back, m.key); }
        if (m.leaving === true) return ws.close(1000); // déjà parti : on ne le fait pas revenir pour ressortir
        if (known?.out.has(mark(m.token))) return send({ t: 'no', why: 'removed' }); // retiré pendant une coupure : son jeton prouve que c'est lui
        // La réponse à sa première demande s'est perdue : même demande, même place.
        const same = known && once.length > 15 && [...known.members.values()].find(p => p.once === once);
        if (same) { enter(known, same, linking); return void link(same, m.key, 20, linking); }
        const t = !dead.has(code) && slips.read(m.ticket, code, asleep.has(code)), sure = t && !dead.has('#' + t.num);
        // Même groupe sous un autre code : quelqu'un a été retiré avant le redémarrage, et tous ne l'ont pas su.
        const was = known ?? (sure && t.num && [...groups.values()].find(g => g.num === t.num)) ?? null;
        const cast = sure && !!was?.out.has(mark(t.token)); if (cast && m.token === t.token) return send({ t: 'no', why: 'removed' });
        if (sure && !was && !space()) return send({ t: 'no', why: 'foule' });
        if (sure && !cast && !was?.members.has(t.id) && (!was || seat(was))) { const [h, p] = revive(was, t); garb(p, m); enter(h, p, false, true); return void link(p, m.key); }
        // Seuls les codes faux comptent, mais une fois freiné, même un bon code est refusé.
        if ((tries.get(who)?.until > Date.now() ? tries.get(who).n : 0) >= joinsPerMinute) return send({ t: 'no', why: 'slow' });
        if (!g) { tooMany(who, joinsPerMinute); return send({ t: 'no', why: 'code' }); }
        if (g.closed) return send({ t: 'no', why: 'closed' });
        if (!seat(g)) return send({ t: 'no', why: 'full' });
        const p = person(g, m); p.once = once; days.one('entrees'); days.most(wss.clients.size); if (g.members.size === 2 && !g.paired) { g.paired = true; days.one('groupes'); } if (g.hushed?.has(who) && !linking) setMute(g, p, true); enter(g, p, linking); return void link(p, m.key, 20, linking);
      }
      if (!me || me.ws !== ws) return;
      const noted = x => { if (Number.isInteger(m.r)) send({ t: 'noted', r: m.r, ...x }); }; // le téléphone attend cette réponse avant de dire « fait »
      if (m.t === 'pos' && inRange(m.lat, 85) && inRange(m.lon, 180)) {
        // Kilomètres du compte : au moins 25 m d'un point à l'autre (le GPS tremble à l'arrêt), et pas de saut impossible.
        const now = Date.now(), from = me.anchor, d = from ? apart(from, m) : 0;
        // Deux points éloignés de suite : à l'arrêt, le GPS saute et revient.
        if (!from || now - from.at > 120_000) { me.anchor = { lat: m.lat, lon: m.lon, at: now }; me.away = 0; }
        else if (d > 25 && !me.away) me.away = d;
        else if (d <= 25) me.away = 0;
        else { if (d / Math.max(1, now - from.at) * 1000 < topSpeed && driving.get(me.account) === me) { me.drove = (me.drove ?? 0) + d; const by = [...group.members.values()].filter(p => p !== me && p.ws && p.account && p.pos && apart(p.pos, m) < FAR_M); if (by.length) { me.along = (me.along ?? 0) + d; me.beside ??= new Map(); for (const p of by) me.beside.set(p.id, (me.beside.get(p.id) ?? 0) + d); } } me.anchor = { lat: m.lat, lon: m.lon, at: now }; me.away = 0; }
        const was = me.pos; me.pos = { lat: near(m.lat, 1e5), lon: near(m.lon, 1e5), speed: inRange(m.speed, 150) ? near(Math.max(0, m.speed), 10) : 0, heading: inRange(m.heading, 360) ? Math.round(m.heading) : null }; // au mètre près
        me.seen = Date.now(); if (!was || was.speed >= 1 || me.pos.speed >= 1 || apart(was, me.pos) > 5) group.moved = true; /* à l'arrêt, l'envoi des 5 s suffit */ if (me.vague) { me.vague = false; group.dirty = true; }
        if (me.sos) { if (me.sos.lat == null || me.sos.acc) group.dirty = true; Object.assign(me.sos, { lat: me.pos.lat, lon: me.pos.lon, at: me.seen, acc: undefined }); } // le lieu de l'appel suit la personne
      } else if (m.t === 'vague') { if (!me.vague) { me.vague = true; group.dirty = true; } // son GPS est trop imprécis : aucun point n'est envoyé, les autres savent pourquoi
      } else if (m.t === 'limit' && me.id === group.lead && LIMITS.includes(m.limit)) {
        group.limit = m.limit;
        broadcast(group);
      } else if (m.t === 'say' && (QUICK.includes(m.k) || (ORDERS.includes(m.k) && picks()))) {
        if (ORDERS.includes(m.k)) { const o = group.ordered; if (o?.k === m.k && Date.now() - o.at < 5000) return noted({ no: 'vite' }); group.ordered = { k: m.k, at: Date.now() }; } // la même consigne répétée attend ; la consigne contraire corrige la première, elle passe
        tell(group, { t: 'said', id: me.id, k: m.k }, me, me); send({ t: 'sent', k: m.k }); noted();
      } else if (m.t === 'chat') {
        const body = clean(m.text, 300), n = text(m.n).slice(0, 20); if (!body) return noted();
        if (n && me.wrote?.includes(n)) return noted(); // la réponse s'était perdue : ce message est déjà parti
        if (tooMany('c' + me.id, 12)) return Number.isInteger(m.r) ? noted({ no: 'vite' }) : send({ t: 'chatslow' });
        if (n) me.wrote = [...(me.wrote ?? []).slice(-19), n];
        const line = { id: randomUUID().slice(0, 8), by: me.id, name: me.name, text: body, at: Date.now() };
        group.chat = [...group.chat.slice(-199), { ...line, who: me.account }]; tell(group, { t: 'chat', ...line }, null, me); noted();
      } else if (m.t === 'face') { // profil modifié en route
        if (Number.isInteger(m.skin) && m.skin >= 0 && m.skin < SKINS) { me.skin = m.skin; me.photo = null; }
        // Seul dans son groupe, on peut encore choisir son prénom et son véhicule : c'est ce qui se passe en ouvrant le groupe.
        if (group.members.size === 1) dress(me, m); else garb(me, m);
        group.dirty = true; link(me, m.key);
      } else if (m.t === 'sos') {
        // La position est gardée à part : elle doit rester visible même si le téléphone s'éteint.
        // `n` numérote l'appel : renvoyé, il ne repart pas de zéro ; arrêté, il ne renaît pas.
        const n = text(m.n).slice(0, 12);
        if (m.on === true) {
          if (n && n === me.ended) return tellOff(me);
          if (!me.sos || (n && me.sos.n !== n)) { me.sos = { n: n || randomUUID().slice(0, 8), got: new Set(), coming: new Set() }; me.off = null; }
          const at = Date.now() - (inRange(m.ago, 864e5) ? Math.max(0, m.ago) : 0), c = me.sos;
          if (me.pos) Object.assign(c, { lat: me.pos.lat, lon: me.pos.lon, at: me.seen, acc: undefined });
          else if (place(m) && !(c.at >= at) && !(c.lat != null && (c.acc ?? 0) <= m.acc && metres(c, m) <= m.acc)) Object.assign(c, { lat: near(m.lat, 1e5), lon: near(m.lon, 1e5), at, acc: inRange(m.acc, 1e5) && m.acc > 100 ? Math.round(m.acc) : undefined }); // dernier point connu du téléphone, même imprécis ; un cercle flou qui contient un lieu plus précis n'apprend rien
        } else {
          const p = group.members.get(m.id); if (!p?.sos || (p !== me && me.id !== group.lead) || (n && n !== p.sos.n)) return;
          p.ended = p.sos.n; p.sos = null; if (p !== me) { p.off = { t: 'sosoff', n: p.ended, name: me.name }; tellOff(p); }
        }
        group.dirty = true;
      } else if (m.t === 'helper' && me.id === group.lead && (m.id == null || (m.id !== me.id && group.members.has(m.id)))) { // le bras droit choisit où l'on va à la place du chef, qui conduit
        group.helper = m.id ?? null; group.deputy = null; broadcast(group);
      } else if (m.t === 'lead' && me.id === group.lead && m.id !== me.id && group.members.get(m.id)?.ws) { // tête confiée : pas de retour automatique
        group.helper = null; group.claimed ||= 1; crown(group, m.id); if (group.tail === m.id) group.tail = null; broadcast(group);
      } else if (m.t === 'ride') { // « Je suis dans sa voiture » ; `off` : le conducteur dit que non
        const d = group.members.get(m.id), out = group.members.get(m.off), all = [...group.members.values()];
        if (out?.ride === me.id) out.ride = null;
        else if (m.off != null) return;
        else if (m.id == null) me.ride = null;
        else if (!d || d === me || group.members.has(d.ride) || all.some(p => p.ride === me.id) || cut(me, d) || (me.pos && d.pos && metres(me.pos, d.pos) > 300)) return;
        else { d.ride = null; me.ride = d.id; } // le conducteur de `d` n'est pas revenu : ce lien est fini
        (out ?? me).apart = 0; group.dirty = true;
      } else if (m.t === 'saw') { // le téléphone de l'ami a reçu l'appel ; `go` : il y va
        const p = group.members.get(m.id), c = p?.sos; if (!c || p === me || m.n !== c.n) return;
        if (typeof m.go === 'boolean' && c.coming.has(me.id) !== m.go) { m.go ? c.coming.add(me.id) : c.coming.delete(me.id); group.dirty = true; }
        if (!c.got.has(me.id)) { c.got.add(me.id); group.dirty = true; }
      } else if (m.t === 'meet' && picks()) {
        group.meet = decided(m);
        broadcast(group);
      } else if (m.t === 'dest' && picks()) {
        group.dest = decided(m); group.route = null; if (group.fails) group.planned = Date.now(); group.fails = 0; group.again = false;
        if (group.dest) group.dest.name = clean(m.name, 60) || 'Destination';
        tell(group, { t: 'route', route: null }); broadcast(group);
        plan(group);
      } else if (m.t === 'libre' && picks() && group.dest) { // trajet libre : l'arrivée reste, sans itinéraire imposé
        if (!!group.dest.libre === (m.on === true)) return;
        const { libre, ...d } = group.dest; group.dest = m.on === true ? { ...d, libre: true } : d; // objet neuf : un calcul en cours est abandonné
        group.route = null; if (group.fails) group.planned = Date.now(); group.fails = 0; group.again = false;
        tell(group, { t: 'route', route: null }); broadcast(group); plan(group);
      } else if (m.t === 'reroute' && me.id === group.lead && group.route) {
        group.asks = (group.asks ?? 0) + 1; if (!group.again || group.fails >= 3) { group.again = true; group.fails = 0; } plan(group); // le chef a quitté la route : l'ancien tracé reste affiché en attendant le nouveau
      } else if (m.t === 'hazard' && Object.hasOwn(HAZARDS, m.k) && Date.now() - (me.warned ?? 0) > 3000) {
        if (!me.pos || Date.now() - me.seen > 20_000) return noted({ no: 'pos' }); // le danger serait posé à un ancien endroit
        me.warned = Date.now();
        const h = { id: randomUUID().slice(0, 8), k: m.k, by: me.id, lat: me.pos.lat, lon: me.pos.lon, until: Date.now() + HAZARDS[m.k] * 60_000 };
        if (h.k === 'controle') {
          // La zone contient l'endroit sans dire où il est, ni qui l'a signalé ; répéter n'apprend rien de plus.
          const snap = (v, step) => Math.round(v / step) * step;
          h.r = ZONE_M; delete h.by;
          h.lat = snap(h.lat, GRID_M / 111195); h.lon = snap(h.lon, GRID_M / (111195 * Math.cos(h.lat * Math.PI / 180)));
          if (process.env.CONTROLES === 'non' || !inFrance(me.pos)) return;
          const same = group.hazards.find(x => x.r && x.lat === h.lat && x.lon === h.lon);
          if (same) { same.until = h.until; return noted(); }
        }
        // Dix motos passent sur les mêmes gravillons : un seul danger, prolongé, donc une seule annonce.
        const twin = !h.r && group.hazards.find(x => x.k === h.k && metres(x, h) < 150);
        if (twin) { twin.until = h.until; return noted({ id: twin.id, twin: true }); }
        group.hazards = [...group.hazards.slice(-29), h];
        broadcast(group); noted({ id: h.id });
      } else if (m.t === 'hazards' && me.lost && Array.isArray(m.list)) { // serveur redémarré : chacun rend, une seule fois, les dangers qu'il avait signalés
        me.lost = 0;
        for (const x of m.list.slice(0, 15)) {
          if (!x || !Object.hasOwn(HAZARDS, x.k) || x.k === 'controle' || !place(x) || !/^[0-9a-f]{8}$/.test(x.id) || !(x.left > 0)) continue;
          if (group.hazards.length >= 30 || group.hazards.some(h => h.id === x.id || (h.k === x.k && metres(h, x) < 150))) continue;
          group.hazards.push({ id: x.id, k: x.k, by: me.id, lat: x.lat, lon: x.lon, until: Date.now() + Math.min(x.left, HAZARDS[x.k] * 60_000) }); group.dirty = true;
        }
      } else if (m.t === 'clear') {
        const h = group.hazards.find(h => h.id === m.id);
        if (h) { group.hazards = group.hazards.filter(x => x !== h); group.dirty = true; } noted();
      } else if (m.t === 'vote' && STOPS.includes(m.k)) {
        if (group.vote) return send({ t: 'voting' });
        if (group.members.size > 1 && ![...group.members.values()].some(p => p !== me && p.ws)) return send({ t: 'voting', alone: true });
        group.vote = { k: m.k, by: me.id, name: me.name, yes: [me.id], no: [], until: Date.now() + voteMs };
        count(group);
      } else if (m.t === 'ballot' && group.vote) {
        const v = group.vote;
        for (const k of ['yes', 'no']) v[k] = v[k].filter(id => id !== me.id);
        v[m.yes === true ? 'yes' : 'no'].push(me.id);
        count(group);
      } else if (m.t === 'ready') { // « Tout le monde est prêt ? » : lancé par le chef, chacun répond
        if (m.ask === true) { if (!picks() || group.ready) return; group.ready = { ok: [me.id], until: Date.now() + readyMs }; }
        else if (!group.ready) return;
        else if (!group.ready.ok.includes(me.id)) group.ready.ok.push(me.id);
        gather(group);
      } else if (m.t === 'tirage' && LOTS.includes(m.k)) { // entre ceux qui sont là ; jamais demandé par quelqu'un qui conduit
        if (!me.ride && me.pos?.speed > 1.5) return noted({ no: 'roule' });
        const all = [...group.members.values()].filter(p => p === me || (p.ws && !cut(me, p))); if (all.length < 2) return noted({ no: 'seul' });
        if (Date.now() - (group.drawn ?? 0) < drawMs) return noted({ no: 'vite' }); group.drawn = Date.now();
        const p = all[randomInt(all.length)]; tell(group, { t: 'tirage', k: m.k, id: p.id, by: me.id }, null, me); noted();
      } else if (m.t === 'rejoin') { rejoin(me, group, m.to === 'dest');
      } else if (m.t === 'wait' && me.id === group.lead && m.id !== me.id && group.members.has(m.id)) { // « On l'attend » : dit à cette personne seulement
        const p = group.members.get(m.id); if (cut(me, p) || Date.now() - (p.waited ?? 0) < 10_000 || p.ws?.readyState !== 1) return;
        p.waited = Date.now(); p.ws.send(JSON.stringify({ t: 'waited' }));
      } else if (m.t === 'thank') { thank(group, me, m);
      } else if (m.t === 'talk') {
        const now = Date.now(), all = group.talkers, t = all.get(me.id);
        if (m.on !== true) hush(group, me.id);
        else if (muted(group, me)) send({ t: 'muted' });
        else if (t && now < t.until) return; // déjà la parole : seul le son la garde
        else if (now < (me.rest ?? 0)) send({ t: 'busy', why: 'muet' });
        else if (!t && all.size >= MAX_TALKERS) send({ t: 'busy' });
        else { const used = [...all.values()].map(x => x.slot); let slot = t?.slot ?? 0; if (!t) while (used.includes(slot)) slot++; all.set(me.id, { slot, since: now, heard: now, until: now + talkMs }); tell(group, speaking(group)); }
      } else if (m.t === 'salon') { // entrer, sortir, ouvrir ou fermer son micro, ne plus entendre quelqu'un
        const used = [...group.members.values()].map(p => p.salon?.slot), was = me.salon; let slot = was?.slot ?? SALON; if (!was) while (used.includes(slot)) slot++;
        me.salon = m.on === true ? { slot, mic: m.mic === true, deaf: new Set(Array.isArray(m.deaf) ? m.deaf.slice(0, MAX_MEMBERS).filter(x => typeof x === 'string') : []) } : null;
        if (!!was !== !!me.salon || was?.mic !== me.salon?.mic) broadcast(group);
      } else if (m.t === 'block' && m.id !== me.id && (group.members.has(m.id) || group.gone?.has(m.id))) {
        if (tooMany('b' + who, 60)) return send({ t: 'blocked', slow: true });
        respect.block(group, me, group.members.get(m.id) ?? group.gone.get(m.id), m.on !== false);
      } else if (m.t === 'report') {
        if (tooMany('r' + (me.account ?? who), 10, 3600_000) || tooMany('rr' + who, 40, 3600_000)) return send({ t: 'reported', ok: false, slow: true });
        respect.report(group, me, m);
      } else if (m.t === 'close' && me.id === group.lead) { // plus personne n'entre avec le code ; ceux qui y sont peuvent revenir
        group.closed = m.on !== false; broadcast(group);
      } else if (m.t === 'mute' && me.id === group.lead && m.id !== me.id && group.members.has(m.id)) {
        const p = group.members.get(m.id); setMute(group, p, m.on !== false); if (m.on === false) group.hushed?.delete(p.net); if (muted(group, p)) hush(group, p.id);
        broadcast(group);
      } else if (m.t === 'finish' && me.id === group.lead && group.members.size > 1 && !group.over) { // terminer pour tout le monde : deux minutes pendant lesquelles chacun peut dire « On continue »
        const all = [...group.members.values()], end = Date.now() + finishMs, no = group.deputy ? 'remplace' : (me.pos?.speed ?? 0) >= 2 ? 'roule' : all.some(p => p.sos) ? 'aide' : group.boss && me.account !== group.boss && all.some(p => p.account === group.boss) ? 'organise' : null;
        if (no) return send({ t: 'nofinish', why: no }); if (end >= group.until) return;
        group.over = group.until; group.until = end; tell(group, { t: 'finish', name: me.name, by: me.id }); broadcast(group);
      } else if (m.t === 'stay' && group.over) { group.until = group.over; group.over = 0; tell(group, { t: 'stayed', by: me.id }); broadcast(group);
      } else if (m.t === 'stay' && ending(group) && group.until < group.born + mostMs) { // « On continue »
        group.until = Math.min(group.until + moreMs, group.born + mostMs); tell(group, { t: 'stayed', by: me.id }); broadcast(group);
      } else if (m.t === 'leave') {
        const g = group, id = me.id, left = me;
        me = group = null; tell(g, { t: left.sos ? 'sosleft' : 'left', name: left.name }, left);
        remove(g, id);
        // La personne est vraiment partie (plus de position) ; seuls ses mercis passent encore.
        if (m.thanks !== true || !g.members.size) return ws.close(1000);
        clearTimeout(hello); bye = { g, p: left }; (g.leaving ??= new Map()).set(id, { p: left, ws }); setTimeout(() => g.leaving.delete(id), byeMs).unref(); send({ t: 'bye' }); setTimeout(() => ws.close(1000), byeMs).unref();
      } else if (m.t === 'tail' && me.id === group.lead && (m.id == null || (m.id !== me.id && group.members.has(m.id)))) { // serre-file : celui qui roule en dernier
        group.tail = m.id ?? null; group.deputy = null; broadcast(group);
      } else if (m.t === 'kick' && me.id === group.lead && m.id !== me.id && group.members.has(m.id) && !(group.boss && group.members.get(m.id).account === group.boss)) { // jamais l'organisateur de la sortie
        expel(group, group.members.get(m.id), null, me.account);
      }
    }
  });

  function tell(g, m, except, from) { // from : l'auteur, que ceux qui le bloquent (ou qu'il bloque) n'entendent pas
    const s = JSON.stringify(m);
    for (const p of g.members.values()) if (p !== except && !(from && cut(from, p)) && p.ws?.readyState === 1) p.ws.send(s);
  }
  // Libère la parole quand celui qui la tenait s'en va.
  // Garder la parole sans rien dire (4 s en tout) met au repos (sauf au salon, où le micro reste ouvert exprès) : sinon quatre personnes muettes bloquent le talkie.
  function hush(g, id) {
    const t = g.talkers.get(id), p = g.members.get(id), now = Date.now(); if (!t) return;
    if (p && !p.salon?.mic) { p.idle = t.loud ? 0 : (p.idle ?? 0) + now - t.since; if (p.idle >= 4000) { p.idle = 0; p.rest = now + restMs; } }
    g.talkers.delete(id); tell(g, speaking(g));
  }
  function speaking(g) { return { t: 'talk', on: [...g.talkers].map(([id, x]) => [id, x.slot]) }; }
  function count(g) {
    const v = g.vote, here = [...g.members.values()].filter(p => p.ws).map(p => p.id);
    if (Date.now() >= v.until || ((here.length > 1 || g.members.size < 2) && here.every(id => v.yes.includes(id) || v.no.includes(id)))) {
      g.vote = null; const heard = v.yes.length + v.no.length > 1 || g.members.size < 2; // ma seule voix ne décide pas pour les autres
      tell(g, { t: 'voted', k: v.k, ok: heard && v.yes.length > v.no.length, yes: v.yes.length, no: v.no.length });
    }
    broadcast(g);
  }
  function gather(g) {
    const r = g.ready, late = [...g.members.values()].filter(p => !r.ok.includes(p.id));
    if (settled(g)) { g.ready = null; tell(g, { t: 'gathered', late: late.map(p => p.id) }); }
    broadcast(g);
  }
  // Tous ceux qui sont là ont répondu : un absent est nommé, mais ne fait attendre personne. Une coupure de quelques secondes n'est pas une absence.
  const settled = g => Date.now() >= g.ready.until || [...g.members.values()].every(p => g.ready.ok.includes(p.id) || (!p.ws && Date.now() - p.left > blinkMs));
  // Un remerciement de chaque sorte par personne ; le nom est gardé pour ceux qui partent avant la fin.
  function thank(g, from, m) {
    const to = m.id !== from.id && THANKS.includes(m.k) && (g.members.get(m.id) ?? g.leaving?.get(m.id)?.p); if (!to || cut(from, to)) return;
    g.thanks.set(from.id + to.id + m.k, { k: m.k, id: to.id, name: to.name, skin: to.skin });
    if (g.thanks.size <= 1600) { tell(g, podium(g)); const l = g.leaving?.get(to.id)?.ws; if (l?.readyState === 1) l.send(JSON.stringify(podium(g))); }
  }
  // Groupe lancé depuis une sortie : la personne retirée sort de la sortie AVANT que le nouveau code y soit écrit. L'un après l'autre.
  async function boss(g) { const s = await store(); if (s && g.outing) { g.boss = await s.boss(g.outing); g.dirty = true; } }
  // Retiré du groupe, ou de la sortie d'où vient ce groupe. Même absente, la personne connaît le code : le groupe en change.
  function expel(g, out, id, by) {
    g.deputy = null; const line = out?.ws;
    if (out) { g.out.add(mark(out.token)); out.ws = null; } g.turn++; // son billet ne vaut plus rien ici, et plus rien de cette connexion n'est accepté, même si elle tarde à se fermer
    groups.delete(g.code); former.set(g.code, g);
    const old = [...former].filter(([, x]) => x === g); if (old.length > 20) { former.delete(old[0][0]); dead.set(old[0][0], Date.now() + mostMs); }
    const was = g.code; g.code = newCode(groups, former); groups.set(g.code, g);
    if (g.outing) recode(g, was, out ?? { account: id }, by);
    if (out?.sos) tell(g, { t: 'sosleft', name: out.name }, out);
    if (out) remove(g, out.id); else broadcast(g);
    line?.close(4001, 'retiré');
  }
  function recode(g, was, out, by) {
    const { code, outing } = g; g.banned ??= new Set(); if (out?.account) g.banned.add(out.account);
    g.recoding = Promise.resolve(g.recoding).then(async () => {
      const s = await store(); if (!s) throw new Error('indisponible');
      const id = out && (out.account ?? (out.key && (await s.who(out.key))?.id)); if (id) g.banned.add(id);
      await s.recode(outing, id, code, by, was); account.stale();
    }).catch(e => console.error('sortie', e.message)); // sans base, l'ancien code ne mène plus nulle part : personne n'entre par erreur
  }
  function podium(g) {
    const n = new Map(); for (const x of g.thanks.values()) { const e = n.get(x.id + x.k) ?? { ...x, n: 0 }; e.n++; n.set(x.id + x.k, e); }
    return { t: 'podium', list: [...n.values()].sort((a, b) => b.n - a.n) };
  }
  // Attente annoncée seulement si elle se remarque.
  const patience = say => n => { if (n > 10) say({ t: 'queue', s: n }); };
  // Ramène une personne perdue : un itinéraire pour elle seule, vers le chef de file, sinon vers la destination (`goal` : directement la destination).
  // Une réponse part toujours ; redemander trop vite renvoie le dernier calcul.
  async function rejoin(p, g, goal) {
    const send = m => p.ws?.readyState === 1 && p.ws.send(JSON.stringify(m)); // sa connexion du moment : elle a pu changer pendant le calcul
    const ahead = () => (!goal && g.members.get(g.lead) !== p && front(g)?.pos) || g.dest, kind = goal && { to: 'dest' }, dest = g.dest, k = goal ? 'dest' : 'lead';
    if (p.id === g.lead) return;
    if (!p.pos || !ahead() || (goal && dest?.libre)) return send({ t: 'mine', route: null, ...kind });
    if (p.seeking) { if (p.seeking !== k) p.then = goal; return; } // la réponse arrive
    const had = p.back?.[k]; if (had && had.dest === dest && Date.now() - had.at < (had.r ? 20_000 : 8000) && (!goal || !had.r || remaining(had.way ??= track(had.r.line), p.pos).off < 60)) return send({ t: 'mine', route: had.r, ...kind });
    p.seeking = k; p.then = undefined; let r = null;
    const keep = r => { (p.back ??= {})[k] = { r, dest, at: Date.now() }; };
    try {
      // Plusieurs suiveurs partis par la même route : un seul calcul.
      const near = goal && (g.tours ??= []).find(x => x.dest === dest && Date.now() - x.at < (x.r.secours ? 45_000 : 300_000) && remaining(x.way, p.pos).off < 60 && !against(x.way, p.pos));
      if (!near) { // deux vrais calculs de suite, puis un toutes les sept secondes : alterner « vers le chef » et « vers l'arrivée » ne prend pas la place des autres
        const [a, b] = p.calls ?? [0, 0], rest = a + 14_000 - Date.now(); if (rest > 0) await new Promise(r => setTimeout(r, rest).unref());
        if (p.then === undefined) p.calls = [b, Date.now()];
      }
      if (near || p.then === undefined) r = near?.r ?? await geo.route(bound(p), ahead(), { from: () => bound(p), to: ahead, key: g.code, still: () => g.members.has(p.id) && reached(p) && (!goal || g.dest === dest), wait: patience(send) });
      if (goal && r && !near) g.tours = [...g.tours.slice(-4), { r, dest, at: Date.now(), way: track(r.line) }];
      if (r) keep(r);
    } catch (e) { if (!e.dropped) { console.error('retour', e.message); keep(null); } }
    p.seeking = null;
    if (!g.members.has(p.id)) return;
    if (p.then !== undefined) return rejoin(p, g, p.then); // elle a changé d'avis entre-temps
    if (goal && g.dest !== dest) r = null;
    send({ t: 'mine', route: r, ...kind });
  }
  // Téléphone relié, ou coupé depuis un instant (un tunnel, un changement d'antenne) : on ne calcule pas pour ceux qui sont partis.
  const reached = p => !!p.ws || Date.now() - p.left < 10_000;
  // Un seul itinéraire pour tout le groupe, calculé depuis le chef de file.
  const bound = p => (p?.pos && Date.now() - p.seen > 10_000 ? { ...p.pos, heading: null } : p?.pos); // un vieux cap ne compte plus
  async function plan(g) {
    // Tracé de secours, sans virages : dès qu'OSRM répond de nouveau, le vrai le remplace.
    const spare = !!g.route?.secours && !g.again && Date.now() - g.planned > 45_000;
    const again = g.again || spare, to = g.dest;
    if (!to || to.libre || (g.route && !again) || (g.route && g.fails >= 3) || g.planning || !front(g) || Date.now() - (g.planned ?? 0) < (!g.route ? 5000 : g.fails ? (g.fails < 3 ? 8000 : 30_000) : g.members.size < 2 ? 7000 : 14_000)) return;
    g.planning = true; g.planned = Date.now(); let asks = g.asks;
    try {
      const r = await geo.route(bound(front(g)), to, { from: () => { asks = g.asks; return bound(front(g)); }, solo: g.members.size < 2, key: g.code, ...(spare && { secours: false }), still: () => g.dest === to && groups.get(g.code) === g && [...g.members.values()].some(reached), wait: spare ? null : patience(m => tell(g, m)) });
      if (g.dest === to && groups.get(g.code) === g) {
        // Une demande arrivée pendant le calcul : le chef a pu quitter aussi cette route-là. S'il est dessus, c'est réglé.
        const at = g.asks !== asks && front(g)?.pos, way = at && track(r.line); g.again = !!at && (remaining(way, at).off > 60 || against(way, at));
        g.route = r; g.fails = 0; tell(g, { t: 'route', route: r });
      }
    } catch (e) { if (e.busy) g.planned = Date.now() + 10_000; if (e.busy || e.dropped || spare) return; // file pleine ou destination changée : pas un échec
      console.error('itinéraire', e.message); g.fails = (g.fails ?? 0) + 1;
      // On quitte la route : chaque seconde compte, deux essais rapprochés. Sans aucun tracé : 8 s, 30 s, puis 2, 4 et 8 minutes, sans jamais abandonner.
      g.planned = g.route ? Date.now() : Date.now() - 5000 + (g.fails < 2 ? 8000 : g.fails < 3 ? 30_000 : Math.min(8, 2 ** (g.fails - 2)) * 60_000); }
    finally { g.planning = false; }
  }
  function save(p) {
    const n = p.drove ?? 0, id = p.account; if (!id || n < 1) return; // `id` : le compte peut changer pendant l'attente
    p.drove = 0;
    store().then(s => { if (!s) throw new Error('indisponible'); return s.drive(id, n); }).then(account.stale).catch(e => { if (p.account === id) p.drove += n; console.error('kilomètres', e.message); });
  }
  // Virée à plusieurs : cinq kilomètres, dont trois à moins de 50 km d'un ami qui roule aussi. La base vérifie que c'est un ami.
  function tally(g, p) {
    if (!p.account || (p.along ?? 0) < 5000 || p.rode) return;
    const id = p.account, near = [...g.members.values()].filter(o => o !== p && o.account && o.account !== id && (o.along ?? 0) >= 3000 && p.beside?.get(o.id) >= 3000).map(o => o.account), key = near.join();
    if (!near.length || (key === p.tried && Date.now() < p.retry)) return; p.tried = key; p.retry = Date.now() + 600_000; // pas encore amis : on redemande dix minutes plus tard
    store().then(s => s?.ride(id, near)).then(ok => { account.stale(); if (ok && p.account === id) p.rode = true; }).catch(e => console.error('virées', e.message));
  }
  function tooMany(ip, max, span = 60_000) {
    const now = Date.now();
    let t = tries.get(ip);
    if (!t || t.until < now) tries.set(ip, t = { n: 0, until: now + span });
    return ++t.n > max;
  }
  const garb = (p, m) => { if ('model' in m) { if (VEHICLES.includes(m.car)) p.car = m.car; wish(p, m); } }; // seulement la voiture : changée pendant une coupure, les amis doivent la voir
  function dress(p, m) { p.name = firstName(m.name) || p.name; if (VEHICLES.includes(m.car)) p.car = m.car; if (Number.isInteger(m.color) && m.color >= 0 && m.color < COLORS) p.color = m.color; wish(p, m); }
  function remove(g, id) {
    const gone = g.members.get(id); if (gone) { gone.gone = true; clearTimeout(gone.again); save(gone); if (driving.get(gone.account) === gone) driving.delete(gone.account); }
    if (gone && !gone.account && gone.net && muted(g, gone)) (g.hushed ??= new Set()).add(gone.net); // sans compte, sortir et revenir ne rend pas la parole
    if (gone) { (g.gone ??= new Map()).delete(id); g.gone.set(id, { id, name: gone.name, account: gone.account, photo: gone.photo }); if (g.gone.size > 30) g.gone.delete(g.gone.keys().next().value); }
    g.members.delete(id); hush(g, id); for (const p of g.members.values()) if (p.ride === id) p.ride = null;
    if (!g.members.size) return end(g);
    // Le chef est parti : on passe le rôle au plus ancien encore connecté.
    if (g.deputy === id) g.deputy = null;
    if (g.lead === id) crown(g, (heir(g) ?? g.members.values().next().value).id, g.deputy);
    if (g.helper === id || (g.helper === g.lead && !g.deputy)) g.helper = null;
    if ([id, g.lead].includes(g.tail)) g.tail = null;
    if (g.ready) gather(g);
    if (g.vote) { for (const k of ['yes', 'no']) g.vote[k] = g.vote[k].filter(x => x !== id); return count(g); }
    broadcast(g);
  }
  function end(g) {
    for (const p of g.members.values()) { save(p); if (driving.get(p.account) === p) driving.delete(p.account); p.ws?.close(4002, 'terminé'); }
    g.members.clear();
    groups.delete(g.code); for (const k of [g.code, '#' + g.num]) dead.set(k, Date.now() + mostMs);
    for (const [c, x] of former) if (x === g) { former.delete(c); dead.set(c, Date.now() + mostMs); }
  }
  function fresh(code) { const now = Date.now(); return { code, num: randomUUID().slice(0, 8), turn: 0, out: new Set(), born: now, until: now + groupMs, lead: null, led: now, claimed: now, limit: 1000, members: new Map(), helper: null, tail: null, meet: null, dest: null, route: null, hazards: [], vote: null, talkers: new Map(), chat: [], ready: null, thanks: new Map() }; }
  // `led` : depuis quand ce chef l'est. `claimed` vaut 0 tant que le chef d'un groupe retrouvé n'est pas revenu.
  // `deputy` : chef coupé, remplacé en attendant ; il reprend son rôle au retour, sauf si le remplaçant a décidé quelque chose.
  function crown(g, id, deputy = null) { g.lead = id; g.deputy = deputy; if (g.claimed) g.led = g.claimed = Date.now(); }
  // Même voiture : la voix ne passe pas d'un téléphone à l'autre, elle reviendrait en écho.
  const together = (a, b) => !!(a.ride || b.ride) && (a.ride ?? a.id) === (b.ride ?? b.id);
  // Où est le chef : son téléphone, sinon celui d'un passager de sa voiture.
  const front = g => { const l = g.members.get(g.lead); return l?.pos ? l : l && [...g.members.values()].find(p => p.ws && p.pos && together(l, p)); };
  // Personne ne pense à dire qu'il est descendu : deux positions fraîches qui restent loin l'une de l'autre séparent les téléphones.
  function parted(g, now) {
    for (const p of g.members.values()) {
      const d = p.ride && g.members.get(p.ride); if (!d?.pos || !p.pos || Math.max(now - d.seen, now - p.seen) > 15_000) continue;
      if (metres(p.pos, d.pos) < 500) p.apart = 0; else if (now - (p.apart ||= now) >= apartMs) { p.ride = null; p.apart = 0; g.dirty = true; }
    }
  }
  // Qui remplace le chef : son bras droit s'il est là, sinon le plus ancien encore connecté.
  const heir = g => { const h = g.members.get(g.helper); if (h?.ws && h.id !== g.lead) return h; const l = [...g.members.values()].filter(p => p.ws); return l.find(p => p.pos && Date.now() - p.seen < 60_000) ?? l[0]; }; // sans GPS, il ne peut guider personne
  const lapsed = (p, now = Date.now()) => !p.ws && !p.sos && now - p.left > absentMs;
  // Une place pour un nouveau : au besoin, celle de l'absent parti depuis le plus longtemps.
  function seat(g) {
    if (g.members.size < MAX_MEMBERS) return true;
    const old = [...g.members.values()].filter(p => lapsed(p)).sort((a, b) => a.left - b.left)[0]; if (old) remove(g, old.id);
    return !!old;
  }
  // Trop de groupes : on efface celui qui est vide depuis le plus longtemps. Les billets de ses membres le recréeront.
  function space() {
    if (groups.size < maxGroups) return true;
    let old = null, since = Infinity;
    for (const g of groups.values()) { let last = 0; for (const p of g.members.values()) last = Math.max(last, lapsed(p) ? p.left : Infinity); if (last < since) { since = last; old = g; } }
    if (!old) return false;
    const { code, num, until } = old; end(old); dead.delete(code); dead.delete('#' + num); asleep.set(code, until); return true;
  }
  const ending = g => g.until - Date.now() < warnMs;
  // Après un redémarrage : le premier billet recrée le groupe, les suivants y reprennent leur place.
  function revive(g, t) {
    if (!g) { g = { ...fresh(t.code), ...(t.num && { num: t.num }), turn: t.turn ?? 0, born: t.born, led: t.led, claimed: 0, setAt: 0 }; groups.set(g.code, g); }
    const p = person(g, t, t); for (const x of t.out ?? []) g.out.add(x);
    // Chaque retrait change le code (`turn` les compte) : le plus récent l'emporte, l'ancien y mène, et qui était retiré ressort.
    if (t.code !== g.code && !groups.has(t.code)) {
      const newer = (t.turn ?? 0) > g.turn, old = newer ? g.code : t.code;
      if (newer) { groups.delete(old); g.code = t.code; g.turn = t.turn; former.delete(t.code); groups.set(g.code, g); }
      former.set(old, g);
    }
    for (const x of [...g.members.values()]) if (x !== p && g.out.has(mark(x.token))) { const line = x.ws; x.ws = null; remove(g, x.id); line?.close(4001, 'retiré'); }
    if (t.mute) setMute(g, p, true);
    if (t.setAt > g.setAt) { const old = g.dest, to = t.set.dest; if (JSON.stringify(old) === JSON.stringify(to ?? null)) t.set.dest = old; else { g.route = null; g.fails = 0; g.again = false; tell(g, { t: 'route', route: null }); } // autre destination : l'ancien tracé ne vaut plus rien
      for (const k of SHARED) g[k] = t.set[k] ?? null; g.setAt = t.setAt; g.setKey = settings(g); if (g.outing) boss(g).catch(() => {}); } // le billet le plus récent dit où on va
    if (!g.lead || (t.lead && t.led > g.claimed)) { if (!t.lead || !g.members.get(t.was)?.ws) { g.lead = p.id; g.deputy = t.was ?? null; } if (t.lead) g.led = g.claimed = t.led; }
    return [g, p];
  }
  const settings = g => JSON.stringify(SHARED.map(k => g[k]));
  // Un téléphone lent ne reçoit pas une pile de vieux états : on saute, et le prochain envoi sera complet.
  function give(p, msg) {
    if (p.ws?.readyState !== 1) return;
    const late = p.ws.bufferedAmount; if (late > 262144) return p.ws.terminate();
    p.behind = late > 16384; if (!p.behind) p.ws.send(msg);
  }
  // Entre deux états complets : seulement [rang, latitude, longitude, vitesse, cap, âge en dixièmes de seconde].
  function positions(g, short) {
    const now = Date.now(), all = [...g.members.values()]; if (all.some(p => p.pos && now - p.seen > posMs)) return broadcast(g);
    const row = (x, i) => [i, x.pos.lat, x.pos.lon, x.pos.speed, x.pos.heading, Math.round((now - x.seen) / 100)];
    let full = null, mini = null; if (short) g.moved = false;
    for (const [n, p] of all.entries()) {
      if (p.v < 2 || p.behind) give(p, full ??= whole(g));
      else if (short) give(p, mini ??= JSON.stringify({ t: 'p', p: all.flatMap((x, i) => (x.pos ? [row(x, i)] : [])) }));
      else if (p.pos) give(p, JSON.stringify({ t: 'p', p: [row(p, n)] })); // la sienne chaque seconde : les virages en dépendent
      if (p.behind) g.moved = true;
    }
  }
  function broadcast(g) {
    const key = settings(g); if (key !== g.setKey) { g.setKey = key; g.setAt = Date.now(); }
    const msg = whole(g); g.dirty = g.moved = false;
    for (const p of g.members.values()) {
      give(p, msg); if (p.behind) g.moved = true;
      if (p.v < 2 || p.ws?.readyState !== 1) continue;
      const slip = slips.content(g, p); if (slip !== p.slip) { p.slip = slip; p.ws.send(JSON.stringify({ t: 'ticket', ticket: slips.issue(slip) })); }
    }
  }
  const help = (c, now) => ({ n: c.n, lat: c.lat, lon: c.lon, ...(c.at && { ago: now - c.at }), ...(c.acc && { acc: c.acc }), got: [...c.got], coming: [...c.coming] });
  function tellOff(p) { if (p.off && p.ws?.readyState === 1) p.ws.send(JSON.stringify(p.off)); } // « ton appel a été arrêté »
  function whole(g) {
    const now = Date.now();
    for (const p of g.members.values()) if (p.pos && now - p.seen > posMs) p.pos = p.anchor = null;
    const members = [...g.members.values()].map(p => ({ id: p.id, name: p.name, car: p.car, color: p.color, ...ridden(p), skin: p.skin, ...(p.photo && { photo: p.photo }), ...(p.uid && { uid: p.uid }), ...(g.boss && p.account === g.boss && { boss: true }), ...(p.sos && { sos: help(p.sos, now) }), ...(g.members.has(p.ride) && { ride: p.ride }), ...p.pos, ...(p.vague && { vague: true }), age: p.pos ? now - p.seen : null, online: !!p.ws, ...(p.salon && { salon: p.salon.mic && !muted(g, p) ? 2 : 1, slot: p.salon.slot }), ...(muted(g, p) && { muted: true }) }));
    return JSON.stringify({ t: 'state', code: g.code, lead: g.lead, limit: g.limit, ...(g.closed && { closed: true }), ...(process.env.CONTROLES === 'non' && { noControl: true }), helper: g.helper === g.lead ? null : g.helper ?? null, tail: g.tail === g.lead ? null : g.tail ?? null, meet: g.meet, dest: g.dest, ...((g.dest?.libre || (g.fails >= 3 && !g.route)) && { noRoute: true }), hazards: g.hazards.map(({ until, ...h }) => ({ ...h, left: until - now })), vote: g.vote && { ...g.vote, left: g.vote.until - now }, ready: g.ready && { ok: g.ready.ok, left: g.ready.until - now }, ...(ending(g) && { ends: { left: g.until - now, more: !!g.over || g.until < g.born + mostMs, ...(g.over && { over: true }) } }), members });
  }

  let n = 0, saved = Date.now(), swept = 0, told = 0;
  const tick = setInterval(() => {
    const now = Date.now(), all = ++n % 5 === 0;
    for (const g of groups.values()) {
      if (now > g.until) {
        if (now >= g.born + mostMs || ![...g.members.values()].some(p => p.sos)) { end(g); continue; }
        g.until = Math.min(now + 30 * 60_000, g.born + mostMs); g.over = 0; g.dirty = true; // on ne ferme pas un groupe pendant un appel à l'aide
      }
      if (ending(g) !== !!g.warned) { g.warned = !g.warned; g.dirty = true; }
      // Les absents gardent leur place jusqu'à la fin du groupe (pause déjeuner, téléphones verrouillés), sans position.
      const folk = [...g.members.values()], empty = folk.every(p => !p.ws);
      // Itinéraires personnels, lourds : rendus dès qu'ils ne peuvent plus resservir.
      if (g.tours?.length) g.tours = g.tours.filter(x => now - x.at < 300_000); for (const p of folk) for (const k in p.back) if (now - p.back[k].at > 20_000) delete p.back[k];
      if (empty) { for (const p of folk) if (p.pos && now - p.seen > posMs) p.pos = p.anchor = null; if (folk.every(p => lapsed(p, now))) g.route = null; continue; } // personne à prévenir ; le tracé, lourd, sera recalculé
      const lead = g.members.get(g.lead), next = heir(g);
      if (lead && !lead.ws && now - lead.left > handoverMs && next) { crown(g, next.id, g.deputy ?? lead.id); g.dirty = true; } // chef injoignable
      const alive = g.hazards.filter(h => h.until > now);
      if (alive.length < g.hazards.length) { g.hazards = alive; g.dirty = true; }
      for (const [id, x] of g.talkers) if (now >= x.until || now - x.heard > 4000) hush(g, id); // temps écoulé, ou plus aucun son
      parted(g, now);
      if (g.vote && now >= g.vote.until) count(g);
      if (g.ready && settled(g)) gather(g);
      if (g.dest && (!g.route || g.again || g.route.secours)) plan(g);
      // Un envoi régulier même sans mouvement : l'âge des positions doit continuer à avancer.
      if (!groups.has(g.code)) continue;
      if (g.dirty || n % 30 === 0) broadcast(g); else if (g.moved || all) positions(g, all || g.members.size <= SMALL || n % 2 === 0);
    }
    if (turned && now - told > 60_000) { console.warn(`connexions refusées, adresse trop chargée : ${turned}`); turned = 0; told = now; }
    if (now - saved > saveMs || sent > 5e7) { if (driving.size || sent > 5e7) { meter(); days.save(); } } // jamais pour rien : la base dort quand personne ne roule
    if (now - saved > saveMs) { saved = now; for (const p of driving.values()) save(p); for (const g of groups.values()) if (g.members.size > 1) for (const p of g.members.values()) tally(g, p); }
    if (now - swept > 6 * 3600_000) { swept = now; store().then(s => s?.sweep()).catch(e => console.error('ménage', e.message)); }
    if (all) for (const [ip, t] of tries) if (t.until < now) tries.delete(ip);
    if (all) for (const l of [dead, asleep]) for (const [c, t] of l) if (t < now) l.delete(c);
  }, tickMs);

  return new Promise(ok => http.listen(port, () => ok({
    port: http.address().port, groups,
    // Render prévient avant d'arrêter : on range les kilomètres en cours.
    flush: async () => { meter(true); days.save(); for (const p of driving.values()) save(p); for (const c of wss.clients) c.close(1012, 'redémarrage'); await new Promise(r => setTimeout(r, 800)); },
    close: () => { clearInterval(tick); if (!db) opened?.then(s => s?.close()); for (const c of wss.clients) c.terminate(); wss.close(); http.close(); },
  })));
}

const apart = (a, b) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180)) * 111_195;
const inRange = (v, max) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= max;
function sameOrigin(req) {
  if (!req.headers.origin) return true; // pas un navigateur
  try { return new URL(req.headers.origin).host === req.headers.host; } catch { return false; }
}
const near = (v, n) => Math.round(v * n) / n;
const place = m => inRange(m.lat, 85) && inRange(m.lon, 180) ? { lat: m.lat, lon: m.lon } : null;
// Derrière un hébergeur, la dernière adresse de X-Forwarded-For est celle ajoutée par son proxy.
// Certains hébergeurs (Render) ont plusieurs relais : TRUST_PROXY peut nommer l'en-tête fiable.
const PROXY = process.env.TRUST_PROXY;
const address = req => (PROXY && req.headers[PROXY === '1' ? 'x-forwarded-for' : PROXY.toLowerCase()]?.split(',').pop().trim()) || req.socket.remoteAddress;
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
    'content-security-policy': `default-src 'none'; script-src 'self'; worker-src 'self' blob:; manifest-src 'self'; child-src blob:; style-src 'self'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self' ${host && `ws://${host} wss://${host}`} https://tiles.openfreemap.org; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`,
    'permissions-policy': 'geolocation=(self), microphone=(self), screen-wake-lock=(self)',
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
function person(g, m, old) { // old : billet de quelqu'un qui revient
  const short = firstName(m.name) || 'Anonyme';
  const taken = new Set([...g.members.values()].map(p => p.name.toLowerCase()));
  let unique = short;
  for (let i = 2; taken.has(unique.toLowerCase()); i++) unique = `${short} ${i}`;
  // Deux amis de la même couleur se confondent sur la carte : le second reçoit la couleur libre suivante.
  const used = new Set([...g.members.values()].map(p => p.color)); let color = Number.isInteger(m.color) && m.color >= 0 && m.color < COLORS ? m.color : g.members.size % COLORS;
  for (let i = 0; used.has(color) && used.size < COLORS && i < COLORS; i++) color = (color + 1) % COLORS;
  const p = { id: old?.id ?? randomUUID().slice(0, 8), token: old?.token ?? randomUUID(), name: unique, car: VEHICLES.includes(m.car) ? m.car : 'auto', color, skin: Number.isInteger(m.skin) && m.skin >= 0 && m.skin < SKINS ? m.skin : 0, sos: null, ride: old?.ride ?? null, pos: null, seen: 0, ws: null, left: null };
  wish(p, m); g.members.set(p.id, p);
  return p;
}
// La voiture du garage : le téléphone dit laquelle il veut, le serveur ne la montre que si elle est gratuite ou gagnée. Une ancienne version n'envoie rien et ne voit que `car`.
function wish(p, m) { if ('model' in m) p.model = model(m.model)?.id ?? null; if ('paint' in m) p.paint = Number.isInteger(m.paint) && m.paint >= 0 && m.paint < PAINTS.length ? m.paint : null; }
const ridden = p => ({ ...(p.model && model(p.model).kind === p.car && owned(p.model, p.garage) && { model: p.model }), ...(p.paint != null && { paint: p.paint }) });

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await startServer({ port: Number(process.env.PORT) || 3000 }), { port } = server;
  process.on('SIGTERM', async () => { await server.flush(); process.exit(0); });
  console.log(`Application prête : http://localhost:${port}`);
}
