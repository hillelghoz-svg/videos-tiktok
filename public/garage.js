// Le garage : choisir sa voiture et sa peinture, voir ce qu'il reste à faire pour gagner les autres.
// Chaque véhicule est une planche d'images : reflets sur peinture noire d'un côté, lumière sur peinture blanche de l'autre. On mélange les deux avec la couleur choisie.
import { MODELS, PAINTS, KINDS, LOOK, model, owned } from './voitures.js';
import { line } from './icons.js';
import { natif, dire, quand } from './natif.js';
const $ = id => document.getElementById(id), el = (t, c = '', s = '') => { const e = document.createElement(t); e.className = c; e.textContent = s; return e; };
const pics = new Map(), quiet = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
function pic(src, keep = true) {
  let p = pics.get(src); if (p) return p;
  p = new Promise((ok, no) => { const i = new Image(); i.onload = () => (i.decode?.() ?? Promise.resolve()).then(() => ok(i), () => ok(i)); i.onerror = () => { pics.delete(src); no(new Error('image')); }; i.src = src; });
  if (keep) pics.set(src, p); return p;
}
const hex = i => PAINTS[i]?.[1] ?? PAINTS[0][1], SMALL = 176, SHEET = 'img/v/vignettes.webp?v=2', shelf = []; // shelf : cases du garage pas encore dessinées
// Une case de la planche, peinte. `half` : décalage entre les deux moitiés.
let spare = null;
function paint(c, img, x, y, w, h, half, tint) {
  spare ??= document.createElement('canvas');   if (c.width !== w) c.width = w; if (c.height !== h) c.height = h; if (spare.width !== w || spare.height !== h) { spare.width = w; spare.height = h; }
  const g = c.getContext('2d'), s = spare.getContext('2d'); s.globalCompositeOperation = 'source-over'; s.clearRect(0, 0, w, h); s.drawImage(img, x, y + half, w, h, 0, 0, w, h);
  s.globalCompositeOperation = 'source-in'; s.fillStyle = tint; s.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h); g.drawImage(img, x, y, w, h, 0, 0, w, h); g.globalCompositeOperation = 'lighter'; g.drawImage(spare, 0, 0);
}
// Ce que montre quelqu'un : sa voiture du garage, sinon celle de son ancien choix (voiture, van, moto, scooter).
export const shown = p => { const id = model(p.model)?.id ?? KINDS[p.car] ?? 'quartier'; return { id, paint: PAINTS[p.paint] ? p.paint : LOOK[id] }; };
// Une petite image par voiture (7 Ko) ; la planche des trente-quatre (177 Ko) attend l'ouverture du garage : `later` garde la case vide jusque-là.
export function thumb(p, later) {
  const { id, paint: k } = shown(p), c = el('canvas', 'thumb'); c.width = 168; c.height = 106; c.setAttribute('aria-hidden', 'true');
  const all = later || pics.has(SHEET), go = () => pic(all ? SHEET : `img/v/${id}-p.webp?v=1`).then(i => paint(c, i, all ? MODELS.findIndex(m => m.id === id) * 168 : 0, 0, 168, 106, 106, hex(k)), () => setTimeout(() => c.isConnected && go(), 8000)); if (later) later.push(go); else go(); return c;
}
// Voiture posée sur la carte : 24 angles en relief, et vue de dessus (24) à plat.
export function onMap(p) {
  const { id, paint: k } = shown(p), c = el('canvas', 'veh' + (/^(moto|scoot)$/.test(model(id).kind) ? ' two' : '')); let img = null, view = 24, asked = 0;
  const draw = () => { if (img) paint(c, img, view % 6 * SMALL, Math.floor(view / 6) * SMALL, SMALL, SMALL, SMALL * 5, hex(k)); else if (Date.now() - asked > 5000) { asked = Date.now(); pic(`img/v/${id}.webp?v=1`).then(i => { img = i; draw(); }, () => {}); } }; // réseau absent : on réessaie en roulant
  c.turn = v => { if (v !== view || !img) { view = v; draw(); } }; draw(); return c;
}

let hooks = null, at = null, tint = 0, view = 14, big = null, ready = false, waiting = null, spin = 0, watch = 0;
const mine = () => hooks.mine, purse = () => hooks.purse() ?? read('garage', null), mineToo = id => owned(id, purse());
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
function row() { $('carNow').replaceChildren(thumb(mine())); $('carName').textContent = model(shown(mine()).id).name; $('carRow').replaceChildren(thumb(mine())); }
const draw = () => { if (big?.id === at) paint($('turner'), big.img, view % 6 * 420, Math.floor(view / 6) * 264, 420, 264, 1056, hex(tint)); };
async function stage(tour) {
  const id = at, c = $('turner'); clearInterval(spin);
  if (big?.id !== id) {
    big = null; c.classList.add('soon');
    const img = await pic(`img/v/${id}-g.webp`, false).catch(() => null); if (at !== id || !$('garage').open) return; if (!img) return void (c.getContext('2d').clearRect(0, 0, 420, 264), $('garageNote').textContent = 'Image indisponible sans réseau.');
    big = { id, img }; c.classList.remove('soon');
  }
  if (!tour || quiet()) { draw(); return; }
  let n = 24; spin = setInterval(() => { view = (14 + n) % 24; draw(); if (--n < 0) clearInterval(spin); }, 45); // un tour, puis elle s'arrête
}
function pick(id, tour = true) {
  at = id; if (id === shown(mine()).id) tint = shown(mine()).paint; else tint = LOOK[id]; $('garageNote').textContent = ''; view = 14; stage(tour); fill();
}
function fill() {
  const m = model(at), g = purse(), has = mineToo(at), now = at === shown(mine()).id;
  $('garageName').textContent = m.name; $('garage').classList.toggle('locked', !has);
  for (const b of $('garageCars').children) { const id = b.dataset.id, ok = mineToo(id); b.setAttribute('aria-checked', id === at); b.tabIndex = id === at ? 0 : -1; b.classList.toggle('shut', !ok); b.setAttribute('aria-label', model(id).name + (ok ? '' : ', à gagner')); }
  [...$('paints').children].forEach((b, i) => { b.setAttribute('aria-checked', i === tint); b.tabIndex = i === tint ? 0 : -1; });
  $('garageGet').hidden = has;
  if (!has) {
    const n = Math.min(g?.virees ?? 0, m.virees), left = m.virees - n; $('garageBar').max = m.virees; $('garageBar').value = n;
    $('garageLeft').textContent = left > 1 ? `Encore ${left} virées avec un ami` : 'Encore une virée avec un ami';
    const seen = g?.vues?.[at] ?? 0, can = ready && !!g; $('garageAd').hidden = !can; $('garageAd').disabled = !!waiting; $('garageAd').textContent = waiting ? 'Un instant…' : m.pubs > 1 ? `Ou regarder une vidéo (${seen} sur ${m.pubs})` : 'Ou regarder une vidéo';
  }
  const same = now && tint === shown(mine()).paint, b = $('garageOk'); b.disabled = !has || same; b.textContent = !has ? 'À gagner' : same ? 'C’est ta voiture' : now ? 'Garder cette couleur' : 'Rouler avec';
}
// La voiture suit le compte. Un choix fait ici l'emporte et part au serveur ; sinon on reprend celle du compte (téléphone neuf, autre compte).
let sending = false;
function follow(g) {
  const a = hooks.account?.(), me = mine(); if (!a || sending) return;
  if (read('voitureDue', false) || (!a.car && me.model)) { sending = true; const car = { model: shown(me).id, paint: me.paint ?? null }; hooks.keepCar(car).then(() => { if (shown(mine()).id === car.model && (mine().paint ?? null) === car.paint) keep('voitureDue', false); }, () => {}).finally(() => { sending = false; }); return; }
  if (a.car && owned(a.car.model, g) && (a.car.model !== shown(me).id || (a.car.paint ?? null) !== (me.paint ?? null))) { Object.assign(me, { model: a.car.model, paint: a.car.paint, car: model(a.car.model).kind }); hooks.save(); row(); if ($('garage').open) fill(); }
}
function choose() { if (!mineToo(at)) return; Object.assign(mine(), { model: at, paint: tint, car: model(at).kind }); hooks.save(); keep('voitureDue', true); if (purse()) follow(purse()); row(); fill(); $('garageCars').querySelector(`[data-id=${at}] .thumb`).replaceWith(thumb(mine())); $('garageNote').textContent = 'C’est noté : tes amis la verront aussi.'; }
export function openGarage() {
  if (hooks.rolling()) return hooks.say('Le garage s’ouvre à l’arrêt'); hooks.sync();
  for (const go of shelf.splice(0)) go(); if (!$('garage').open) $('garage').showModal(); clearInterval(watch); watch = setInterval(() => { if (hooks.rolling()) $('garage').close(); }, 2000);
  if (natif && hooks.ads()) dire({ t: 'pub', quoi: 'pret' }); pick(shown(mine()).id); { const l = $('garageCars'), b = l.querySelector('[aria-checked=true]'); l.scrollLeft = b.offsetLeft - l.offsetLeft - (l.clientWidth - b.offsetWidth) / 2; }
}
// Le compte a répondu : une voiture vient peut-être de s'ouvrir, ou n'est plus à cette personne (compte effacé).
export function garageChanged() { // au volant, on attend l'arrêt pour l'annoncer
  const g = hooks?.purse(); if (!g) return; keep('garage', g); if (hooks.rolling()) return; const who = hooks.account?.()?.code, book = who ? 'gagnees:' + who : 'gagnees'; const won = MODELS.filter(m => m.virees && owned(m.id, g)).map(m => m.id), had = read(book, null) ?? read('gagnees', null), fresh = won.filter(i => !had?.includes(i)); keep(book, won); // par compte : revenir au premier ne réannonce rien
  follow(g); const m = model(mine().model); if (m && !owned(m.id, g)) { Object.assign(mine(), { model: 'quartier', paint: null, car: 'auto' }); hooks.save(); row(); }
  if ($('garage').open) { if (fresh.includes(at)) { $('garage').classList.remove('won'); void $('garage').offsetWidth; $('garage').classList.add('won'); $('garageNote').textContent = `${model(at).name} est à toi !`; if (waiting) waiting = null; stage(true); } else if (fresh.length) $('garageNote').textContent = fresh.length > 1 ? `${fresh.length} autres voitures gagnées !` : `${model(fresh[0]).name} est à toi !`; fill(); } 
  else if (fresh.length) hooks.say(fresh.length > 1 ? `${fresh.length} voitures gagnées` : `Voiture gagnée : ${model(fresh[0]).name}`, fresh.length > 1 ? 'elles t’attendent dans ton garage' : 'elle t’attend dans ton garage');
}
const WHY = { route: 'Pas pendant un trajet.', demain: 'C’est tout pour aujourd’hui. Reviens demain.', deja: 'Cette voiture est déjà à toi.', slow: 'Attends un peu avant de recommencer.' };
async function video() {
  if (waiting || !ready) return; const me = waiting = { id: at, was: purse()?.vues?.[at] ?? 0 }; fill(); $('garageNote').textContent = '';
  try { const { billet } = await hooks.ask('pub/billet', { model: at }); if (waiting !== me) return; dire({ t: 'pub', quoi: 'voir', billet }); } catch (e) { if (waiting === me) waiting = null; $('garageNote').textContent = WHY[e.why] ?? 'Aucune vidéo pour l’instant.'; fill(); }
}
// Fin de la vidéo : c'est Google qui prévient le serveur ; on lui laisse une vingtaine de secondes.
async function after(m) {
  const me = waiting; if (!me) return; if (!m.vue) { waiting = null; $('garageNote').textContent = m.erreur ? 'Aucune vidéo pour l’instant.' : 'Vidéo arrêtée avant la fin : rien n’est compté.'; return fill(); }
  const was = me.was; for (let i = 0; i < 10 && waiting === me; i++) { await hooks.sync(); if ((purse()?.vues?.[me.id] ?? 0) > was) { if (waiting === me) waiting = null; if (!mineToo(me.id)) $('garageNote').textContent = 'Vidéo comptée.'; return fill(); } await new Promise(r => setTimeout(r, 2000)); }
  if (waiting === me) { waiting = null; $('garageNote').textContent = 'La vidéo sera comptée dans quelques minutes.'; fill(); }
}
const arrows = (box, go) => box.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const l = [...box.children], b = l[(l.indexOf(document.activeElement) + d + l.length) % l.length]; go(b); b.focus(); });
export function garage(h) {
  hooks = h; tint = shown(mine()).paint; row();
  $('garageCars').append(...MODELS.map(m => { const b = el('button'); b.type = 'button'; b.dataset.id = m.id; b.setAttribute('role', 'radio'); b.append(thumb(m.id === shown(mine()).id ? mine() : { model: m.id }, shelf), el('span', '', m.name), line('cadenas')); b.addEventListener('click', () => pick(m.id)); return b; }));
  $('paints').append(...PAINTS.map(([n, c], i) => { const b = el('button'), s = el('span'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', n); s.style.background = c; b.append(s); b.addEventListener('click', () => { tint = i; draw(); fill(); }); return b; }));
  arrows($('garageCars'), b => b.click()); arrows($('paints'), b => b.click());
  for (const i of ['mycar', 'carMenu']) $(i).addEventListener('click', openGarage); $('garageOk').addEventListener('click', choose); $('garageAd').addEventListener('click', video);
  // Le doigt fait tourner la voiture : une image tous les 14 points.
  let from = null; const t = $('turner'); t.addEventListener('pointerdown', e => { clearInterval(spin); from = { x: e.clientX, v: view }; try { t.setPointerCapture(e.pointerId); } catch {} });
  t.addEventListener('pointermove', e => { if (!from) return; const v = ((from.v - Math.round((e.clientX - from.x) / 14)) % 24 + 24) % 24; if (v !== view) { view = v; draw(); } }); for (const k of ['pointerup', 'pointercancel']) t.addEventListener(k, () => { from = null; });
  t.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); clearInterval(spin); view = (view + d + 24) % 24; draw(); } });
  $('garage').addEventListener('close', () => { clearInterval(spin); clearInterval(watch); big = null; waiting = null; $('garage').classList.remove('won'); });
  quand('pub', m => { if ('pret' in m) { ready = !!m.pret; if ($('garage').open) fill(); } else after(m); });
}
