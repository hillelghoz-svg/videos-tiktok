import { metres, km, live, watch, track, remaining, ahead } from './logic.js';
import { Live } from './live.js';
import { Demo, SPEEDUP } from './demo.js';
import { CarMap } from './map.js';
import { Talk } from './talk.js';
import { Trip, recover, trips, forget, time, title, publicTitle, poster, laggard } from './trip.js';
import { icon, car } from './icons.js';

const $ = id => document.getElementById(id);
const CODE = 8;
const COLORS = ['#ffd23f', '#ff6fae', '#5be08f', '#b39bff', '#ff8a4d', '#6cc4ff', '#dcec5a', '#f3a6ff'];
const COLOR_NAMES = ['jaune', 'rose', 'vert', 'violet', 'orange', 'bleu', 'citron', 'mauve'];
const VEHICLES = { auto: 'Voiture', moto: 'Moto', van: 'Van', scoot: 'Scooter' };
const LIMITS = [500, 1000, 2000, 5000];
const QUICK = { essence: "Besoin d'essence", pause: 'On fait une pause ?', attendez: 'Attendez-moi', devant: 'Passez devant', ok: 'Tout va bien', merci: 'Merci' };
const STOPS = { essence: 'Essence', cafe: 'Café', manger: 'Manger', toilettes: 'Toilettes' };
const HAZARDS = { controle: ['Contrôle', 'Contrôle sur votre trajet', 'un contrôle'], accident: ['Accident', 'Accident', 'un accident'], objet: ['Objet sur la route', 'Objet sur la route', 'un objet sur la route'], bouchon: ['Bouchon', 'Bouchon', 'un bouchon'], travaux: ['Travaux', 'Travaux', 'des travaux'] };
const VOICES = { tout: 'Toutes', important: 'Importantes', muet: 'Aucune' };
const REFUSED = { gone: 'Ce groupe n’existe plus. Crée-en un nouveau et renvoie le code.', removed: 'Le chef de file t’a retiré du groupe.', ended: 'Ce groupe est terminé.', code: "Ce code n'existe pas. Vérifie les huit caractères avec ton groupe.", full: 'Ce groupe est complet.', slow: 'Trop d’essais. Attends une minute puis recommence.', elsewhere: 'Ton groupe est ouvert dans un autre onglet.' };
let link = null, map = null, state = null, demo = false, server = false, down = false, joined = false, pinged = 0, later, red = 0;
let status = new Map(), known = new Set(), sound, alertTimer, trip = null, path = null, talk = null, talker = null;
let told = new Set(), helped = new Set(), arrived = false, choosing = null, helping = null, there = false, lastWord = 0, warned = -1e9;

const load = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
// N'écrit que si le texte change, sinon les lecteurs d'écran relisent tout sans arrêt.
const write = (e, t) => { if (e.textContent !== t) e.textContent = t; };
const store = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (kids, act, cls) => { const b = el('button', cls); b.type = 'button'; b.append(...[kids].flat()); b.addEventListener('click', act); return b; };
// Bouton qui demande un second appui avant d'agir.
function twice(b, sure, act) {
  const text = b.textContent; let t;
  const reset = () => { clearTimeout(t); b.classList.remove('sure'); b.textContent = text; };
  b.addEventListener('click', () => { if (b.classList.contains('sure')) { reset(); act(); } else { b.classList.add('sure'); b.textContent = sure; t = setTimeout(reset, 4000); } });
}
const colorOf = p => COLORS[p.color] ?? COLORS[0];
function dot(p) { const d = el('span', 'dot', [...p.name][0].toUpperCase()); d.style.setProperty('--c', colorOf(p)); return d; }

/* Accueil */
$('name').value = load('prenom', '');
let mine = { car: load('vehicule', 'auto'), color: Number(load('couleur', Math.floor(Math.random() * COLORS.length))) };
if (!VEHICLES[mine.car]) mine.car = 'auto';
if (!COLORS[mine.color]) mine.color = 0;
function radios(box, list, key, saved) {
  const all = list.map(([v, label, kid]) => { const b = button(kid ?? [], () => { mine[key] = v; store(saved, v); show(); }); b.setAttribute('role', 'radio'); b.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = all.findIndex(a => a[1] === b), n = all[(i + d + all.length) % all.length][1]; n.click(); n.focus(); }); b.setAttribute('aria-label', label); return [v, b]; });
  const show = () => { for (const [v, b] of all) { b.setAttribute('aria-checked', v === mine[key]); b.tabIndex = v === mine[key] ? 0 : -1; } $('cars').style.setProperty('--c', COLORS[mine.color]); };
  box.append(...all.map(a => a[1])); show();
}
radios($('cars'), Object.entries(VEHICLES).map(([k, l]) => [k, l, car(k)]), 'car', 'vehicule');
radios($('colors'), COLORS.map((c, i) => { const s = el('span'); s.style.background = c; return [i, COLOR_NAMES[i], s]; }), 'color', 'couleur');
const clean = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE);
$('code').addEventListener('input', () => { $('code').value = clean($('code').value); });
const hash = clean(location.hash.slice(1));
if (hash.length === CODE) { // invité par un lien : rejoindre devient le bouton principal
  $('code').value = hash; $('start').classList.add('invited');
  $('join').classList.add('main'); $('create').classList.remove('main');
}

// 404 : page d'essai sans serveur, donc démo. Autre échec : le serveur existe mais ne répond pas.
const probe = () => fetch('api/health', { cache: 'no-store' }).then(r => r.ok ? r.json() : { down: r.status !== 404 }).catch(() => ({ down: true })).then(h => {
  server = h?.app === 'convoi'; down = !!h?.down;
  $('try').hidden = !server && !down;
  $('mode').textContent = down ? '' : server ? "Ton groupe voit ta position jusqu'à ce que tu termines le trajet ou que tu fermes l'application. Garde l'écran allumé, et au volant laisse un passager s'en servir." : "Version d'essai : tes amis et ta position sont simulés entre Nice et Monaco.";
});
let ready = probe().then(() => {
  let old; try { old = JSON.parse(sessionStorage.getItem('groupe')); } catch {}
  const resume = server && old?.code && (hash.length !== CODE || hash === old.code);
  recover(resume ? old.code : null); countTrips();
  if (resume) go('join', old.code, { name: old.name, car: old.car, color: old.color }, old.token); // page rechargée en route
});

$('start').addEventListener('submit', e => { e.preventDefault(); enter($('code').value ? 'join' : 'create'); });
$('create').addEventListener('click', () => enter('create'));
$('try').addEventListener('click', () => enter('create', true));

// Le navigateur n'autorise le son et la voix qu'après un appui, y compris après un rechargement en route.
// Sur iPhone c'est le relâchement du doigt qui compte, et la voix se débloque à part.
let voiced = false;
function unlock() {
  try { if (!sound) { audioMode('playback'); sound = new AudioContext(); } if (sound.state !== 'running') sound.resume(); } catch {}
  talk ??= sound && new Talk(sound, b => talker === state?.me && link?.sound(b));
  if (voiced) return;
  try { const u = new SpeechSynthesisUtterance('ok'); u.volume = 0; u.lang = 'fr-FR'; u.onstart = () => { voiced = true; }; speechSynthesis.speak(u); } catch {}
}
for (const ev of ['pointerup', 'keyup']) addEventListener(ev, unlock);
// Sans cela, le bouton silencieux de l'iPhone coupe aussi le talkie et les alertes.
function audioMode(type) { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch {} }

async function enter(what, simulate) {
  await ready;
  if (down && !simulate) { await (ready = probe()); if (down) { $('err').textContent = 'Le serveur ne répond pas. Vérifie ta connexion et réessaie.'; return; } }
  if (link) return;
  const name = $('name').value.trim(), code = clean($('code').value);
  $('err').textContent = '';
  if (!name && !simulate) { $('err').textContent = "Écris ton prénom pour que tes amis te reconnaissent."; return $('name').focus(); }
  if (what === 'join' && code.length !== CODE) { $('err').textContent = 'Le code fait huit caractères.'; return $('code').focus(); }
  store('prenom', name);
  go(what, code, { name: name || 'Toi', ...mine }, null, simulate || !server);
}
async function go(what, code, who, token, simulate = false) {
  if (link) return;
  demo = simulate;
  if (!demo && !(isSecureContext && navigator.geolocation)) { $('err').textContent = "La position n'est pas disponible : ouvre l'application en https."; return; }
  const on = { state: onState, event: onEvent, sound: b => talk?.play(b), refused, fix: p => trip?.add(p, Date.now()), link: ok => { $('pill').classList.toggle('off', !ok); warn('net', ok ? '' : 'Connexion perdue. Nouvel essai en cours…'); if (!ok) { endTalk(true); setTalker(null); } }, gps: (ok, denied) => warn('gps', ok ? '' : denied ? 'Position refusée. Autorise la localisation dans les réglages du navigateur.' : 'Signal GPS introuvable pour le moment.') };
  status = new Map(); known = new Set(); told = new Set(); helped = new Set(); joined = arrived = there = false; warns = {}; warn(); path = null; trip = null; setTalker(null);
  link = {};
  try {
    link = demo ? new Demo(on, await fetch('data/route.json').then(r => r.json())) : new Live(on);
    $('home').hidden = true; $('drive').hidden = false;
    map = new CarMap($('map'), { demo, onFree: paintView });
  } catch (e) { console.error(e); quit("La carte n'a pas pu s'ouvrir sur cet appareil."); return; }
  $('online').textContent = $('sum').firstChild.textContent = 'Connexion…'; $('codeTop').textContent = $('bigcode').textContent = $('clock').textContent = $('sum').lastChild.textContent = ''; $('strip').replaceChildren();
  paintView();
  $('drop').hidden = !demo; label();
  $('credit').innerHTML = (demo ? `Démo accélérée ×${SPEEDUP}. ` : '') + '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' + (demo ? ', <a href="https://overturemaps.org" target="_blank" rel="noopener">Overture Maps</a>' : ', <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>, OSRM, Photon');
  what === 'create' ? link.create(who) : link.join(code, who, token);
}
function refused(why) { quit(REFUSED[why] ?? 'Impossible de rejoindre ce groupe.'); }
function quit(msg = '') {
  clearTimeout(later); red = 0; endTalk(); speech(null);
  if (!demo && location.hash) history.replaceState(null, '', location.pathname);
  const done = trip?.finish();
  if (choosing) pick(null);
  map?.close(); map = link = state = trip = null;
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  $('list').replaceChildren(); for (const i of ['alert', 'sos', 'vote']) $(i).hidden = true;
  $('drive').hidden = true; $('home').hidden = false; $('err').textContent = msg;
  countTrips();
  if (done) openTrip(done, true);
}

/* En route */
let warns = {};
function warn(k, text) { if (k) warns[k] = text; const t = warns.net || warns.gps || ''; $('warn').textContent = t; $('warn').hidden = !t; }
const nameOf = id => state?.members.find(p => p.id === id)?.name ?? 'Quelqu’un';

function onState(s) {
  if (!map) return;
  const first = !state, me = s.members.find(p => p.id === s.me);
  if (!demo && state?.code !== s.code) history.replaceState(null, '', '#' + s.code); // un rechargement revient dans ce groupe
  const old = state; state = s;
  trip ??= (!demo && Trip.resume(s.code)) || new Trip({ demo });
  if (trip.d.code !== s.code) { trip.d.code = s.code; trip.save(); } trip.d.dest = s.dest?.name ?? trip.d.dest;
  trip.add((demo || first) && me && live(me) ? me : null, s.clock ?? Date.now()); // en vrai, les points viennent directement du GPS
  trip.met(s.members.filter(p => p !== me).map(p => p.name));
  for (const p of s.members) if (!known.has(p.id)) { known.add(p.id); if (joined && p !== me) say(`${p.name} a rejoint le groupe`, 'back'); }
  joined = true;
  const events = watch(status, s).filter(e => !(e.id === s.me && e.type === 'back' && e.was !== 'far'));
  for (const e of events) if (e.type === 'far') trip.far(e.name);
  const gone = events.filter(e => e.type === 'far' && e.id !== s.me);
  if (gone.length > 1) say(`${gone.length} personnes ont décroché`, 'far');
  else for (const e of events.sort((a, b) => (b.type === 'far') - (a.type === 'far'))) {
    const self = e.id === s.me;
    if (self && e.type === 'lost') continue; // déjà signalé par l'avertissement GPS
    const far = e.type !== 'far' ? '' : s.me === s.lead ? `à ${km(e.d)} de toi` : `à ${km(e.d)} du chef de file`;
    say(e.type === 'far' ? `${self ? 'Tu as' : e.name + ' a'} décroché` : e.type === 'lost' ? `${e.name} n'envoie plus sa position` : self ? 'Tu as rattrapé le groupe' : `${e.name} est de retour`, e.type, far);
  }
  if (!first) {
    if (s.meet && (s.meet.lat !== old.meet?.lat || s.meet.lon !== old.meet?.lon)) { arrived = false; say('Point de regroupement placé', 'info', me?.lat != null ? `à ${km(metres(me, s.meet))} de toi` : ''); }
    if (s.dest && (s.dest.lat !== old.dest?.lat || s.dest.lon !== old.dest?.lon)) there = false, say(`Direction ${s.dest.name}`, 'info');
    if (s.lead !== old.lead) say(s.lead === s.me ? 'Tu es le nouveau chef de file' : `${nameOf(s.lead)} est le nouveau chef de file`, 'info');
    if (s.vote && !old.vote && s.vote.by !== s.me) { chime('info'); speech(`${nameOf(s.vote.by)} propose un arrêt : ${STOPS[s.vote.k]}`, true); }
  }
  for (const p of s.members) {
    if (p.sos && !helped.has(p.id)) { helped.add(p.id); if (p !== me) { chime('far'); try { navigator.vibrate?.([400, 150, 400, 150, 400]); } catch {} speech(`${p.name} a besoin d'aide`, true); lastWord = performance.now(); } else if (!first) { red = 0; $('alert').hidden = true; } } else if (!p.sos) helped.delete(p.id);
  }
  if (me && live(me)) {
    for (const h of s.hazards ?? []) {
      if (told.has(h.id) || !HAZARDS[h.k]) continue;
      if (h.by === s.me || (h.r && performance.now() - warned < 4000)) { told.add(h.id); continue; }
      const d = ahead(me, h);
      if (d != null) { told.add(h.id); say(HAZARDS[h.k][1], 'danger', h.r ? 'zone de prudence, ralentis' : d < 50 ? 'ici' : `à ${km(d)}`); } else if (!told.has('n' + h.id)) { told.add('n' + h.id); say(`${nameOf(h.by)} signale ${HAZARDS[h.k][2]}`, 'info'); }
    }
    if (s.meet && !arrived && metres(me, s.meet) < 150) { arrived = true; say('Tu es au point de regroupement', 'back'); }
    if (s.dest && !there && !demo && metres(me, s.dest) < 150) { there = true; say('Tu es arrivé', 'back', s.dest.name); }
  }
  const pin = (id, p, ic, cls, label, tap) => ({ id, lat: p.lat, lon: p.lon, r: p.r, icon: ic, cls, label, tap });
  map.marks([
    ...(s.dest ? [pin('dest' + s.dest.lat + s.dest.lon, s.dest, 'but', 'goal', s.dest.name, openGroup)] : []), ...(s.meet ? [pin('meet', s.meet, 'drapeau', 'meet', 'Point de regroupement', openGroup)] : []),
    ...(s.hazards ?? []).filter(h => HAZARDS[h.k]).map(h => pin(h.id, h, h.k, 'danger', HAZARDS[h.k][0], () => askClear(h))),
    ...s.members.filter(p => p.sos?.lat != null).map(p => pin('sos' + p.id, p.sos, 'sos', 'help', `${p.name} a besoin d'aide`, () => map.look(p.sos))),
  ]);
  map.update(s.members.map(p => ({ ...p, mine: p === me, color: colorOf(p), status: status.get(p.id), talking: talker === p.id })));
  clearTimeout(later);
  const draw = () => { pinged = performance.now(); if (state) paint(); };
  first || performance.now() - pinged > 450 ? draw() : later = setTimeout(draw, 450);
  if (first && s.members.length === 1) openGroup();
}
function onEvent(m) {
  if (!map) return;
  if (m.t === 'route') { path = m.route && { ...track(m.route.line), seconds: m.route.seconds }; map.route(m.route?.line); if (state) paint(); }
  else if (m.t === 'said' && QUICK[m.k]) say(QUICK[m.k], 'info', nameOf(m.id), `${nameOf(m.id)} : ${QUICK[m.k]}`);
  else if (m.t === 'voted') say(m.ok ? `Arrêt ${STOPS[m.k]} validé` : `Pas d'arrêt ${STOPS[m.k]}`, m.ok ? 'back' : 'info', `${m.yes} oui, ${m.no} non`);
  else if (m.t === 'talk') {
    if (pressing && talker === state?.me && m.id !== talker && !demo) { endTalk(true); say('Parole rendue', 'info', 'Appuie à nouveau pour continuer', ''); }
    setTalker(m.id);
  } else if (m.t === 'voting') say('Un vote est déjà en cours', 'info');
  else if (m.t === 'busy') { endTalk(); say('Quelqu’un parle déjà', 'info'); }
  else if (m.t === 'demoReply') { setTalker(m.id); speech('Bien reçu, on te suit !', true); setTimeout(() => setTalker(null), 2500); }
}
function paint() {
  const s = state, me = s.members.find(p => p.id === s.me), leading = s.me === s.lead, lead = s.members.find(p => p.id === s.lead);
  const urgent = p => ['far', 'lost'].indexOf(status.get(p.id)) >>> 0;
  const others = s.members.filter(p => p !== me).sort((a, b) => urgent(a) - urgent(b)); // ceux qui décrochent d'abord
  const dist = p => !live(p) ? (p.lat == null ? 'en attente' : 'hors ligne') : me?.lat == null ? '' : km(metres(me, p));
  $('online').textContent = `${s.members.filter(p => p === me || live(p)).length}/${s.members.length} en ligne`;
  $('codeTop').textContent = s.code;
  $('bigcode').textContent = s.code.slice(0, 4) + ' ' + s.code.slice(4);
  $('clock').textContent = `${time(trip.d.ms)} · ${km(trip.d.m)}`;
  $('speed').firstChild.textContent = Math.round((me?.speed ?? 0) * 3.6);
  const out = s.members.filter(p => status.get(p.id) === 'far');
  const calls = s.members.filter(p => p.sos);
  document.querySelector('footer').classList.toggle('far', out.length > 0 || calls.length > 0);
  $('sum').firstChild.textContent = calls.length ? (calls.includes(me) ? 'Tu as demandé de l’aide' : `${calls[0].name} a besoin d'aide`) : !others.length ? "Tu es seul pour l'instant" : out.length ? (out.length > 1 ? `${out.length} ont décroché` : out[0] === me ? 'Tu as décroché' : `${out[0].name} a décroché`) : others.some(p => !live(p)) ? 'Il manque du monde' : 'Groupe au complet';
  // Arrivée : part de route restante x durée totale prévue.
  const eta = p => { if (!path?.len || !s.dest || p?.lat == null) return null; const r = remaining(path, p); return { ...r, at: Date.now() + r.left / path.len * path.seconds * 1000 }; };
  const hour = t => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }), my = eta(me);
  const came = s.meet ? s.members.filter(p => live(p) && metres(p, s.meet) < 150).length : 0;
  $('sum').lastChild.textContent = !others.length ? 'Partage le code' : s.meet && me?.lat != null ? `Regroupement à ${km(metres(me, s.meet))}, ${came}/${s.members.length} arrivés` : my ? `${s.dest.name} ${km(my.left)}, arrivée ${hour(my.at)}` : s.dest ? `Direction ${s.dest.name}` : leading ? 'Tu es le chef de file' : `Chef de file : ${lead?.name ?? ''}`;
  $('strip').replaceChildren(...others.map(p => { const li = el('li', status.get(p.id)); li.append(dot(p), `${p.name} ${dist(p)}`); return li; }));
  $('strip').hidden = !others.length;

  const helps = s.members.filter(p => p.sos), h = helps.find(p => p === me) ?? helps[0];
  const other = helps.find(p => p !== me), where = other?.sos.lat != null ? other.sos : null; // si on est deux à appeler, l'autre reste visible
  $('sos').hidden = !h;
  if (h) {
    write($('sos').firstChild, h === me ? 'Le groupe est prévenu' : `${h.name} a besoin d'aide`);
    write($('sos').children[1], h === me ? 'Danger immédiat ? Appelle le 112.' + (other ? ` ${other.name} a aussi besoin d'aide.` : '') : (where && me?.lat != null ? `à ${km(metres(me, where))} de toi` : 'position inconnue') + (helps.length > 1 ? `, et ${helps.length - 1} autre` : ''));
    $('sosSee').hidden = !where; $('call').hidden = false; $('sosEnd').hidden = h !== me && !leading;
    $('sosSee').onclick = () => { map.look(where); paintView(); };
    helping = h.id;
  }
  const v = s.vote;
  $('vote').hidden = !v || !!h;
  $('drive').classList.toggle('busy', !!(h || v)); $('drive').classList.toggle('calling', !!h);
  if (v) {
    write($('vote').firstChild, `Arrêt ${STOPS[v.k]} ?`);
    write($('vote').children[1], `Proposé par ${v.by === s.me ? 'toi' : nameOf(v.by)}. ${v.yes.length} oui, ${v.no.length} non`);
    write($('vote').children[2], `, encore ${Math.max(0, Math.ceil(v.left / 1000))} s`);
    $('yes').setAttribute('aria-pressed', v.yes.includes(s.me)); $('no').setAttribute('aria-pressed', v.no.includes(s.me));
  }

  if (!$('group').open) return;
  const all = s.members.map(eta).filter(e => e), last = Math.max(...all.map(e => e.at));
  $('destText').textContent = !s.dest ? 'Aucune' : my ? `${s.dest.name}, tout le groupe vers ${hour(last)}` : `${s.dest.name}, ${s.noRoute ? 'itinéraire indisponible' : 'itinéraire en cours de calcul'}`;
  $('meetText').textContent = s.meet ? `${came}/${s.members.length} arrivés` : 'Aucun';
  $('destSet').hidden = $('meetSet').hidden = !leading;
  $('destOff').hidden = !leading || !s.dest; $('meetOff').hidden = !leading || !s.meet;
  // On met à jour les lignes au lieu de les recréer, sinon un appui sur « Retirer » pourrait se perdre.
  const rows = new Map([...$('list').children].map(li => [li.dataset.id, li]));
  for (const p of s.members) {
    let li = rows.get(p.id);
    if (!li) {
      li = el('li'); li.dataset.id = p.id;
      const n = el('span', '', p.name), k = el('button', 'kick', 'Retirer');
      n.append(el('small', '', 'chef de file')); k.type = 'button'; k.setAttribute('aria-label', `Retirer ${p.name}`);
      twice(k, 'Sûr ?', () => link?.send({ t: 'kick', id: p.id }));
      li.append(dot(p), n, el('b'), k); $('list').append(li);
    }
    rows.delete(p.id);
    li.className = status.get(p.id) ?? '';
    li.querySelector('small').hidden = p.id !== s.lead;
    li.querySelector('b').textContent = p === me ? 'toi' : dist(p);
    li.querySelector('.kick').hidden = !leading || p === me;
  }
  for (const li of rows.values()) li.remove();
  $('limits').disabled = !leading;
  $('limitNote').textContent = leading ? 'Distance à vol d’oiseau par rapport à toi, le chef de file.' : 'Seul le chef de file peut changer cette distance.';
  for (const b of $('limits').querySelectorAll('button')) b.setAttribute('aria-pressed', +b.value === s.limit);
}

/* Alertes : écran, son, voix */
const IMPORTANT = ['far', 'lost', 'danger'];
function say(text, type, more, spoken) {
  // Une alerte rouge reste à l'écran : une bonne nouvelle ou une perte de signal ne la recouvre pas.
  speech(spoken ?? [text, more].filter(Boolean).join(', '), IMPORTANT.includes(type));
  if (type !== 'far' && performance.now() < red) return;
  if (type === 'far') red = performance.now() + 7000;
  $('alert').textContent = text; if (more) $('alert').append(' ', el('small', '', more));
  $('alert').className = type; $('alert').hidden = false;
  clearTimeout(alertTimer); alertTimer = setTimeout(() => { $('alert').hidden = true; }, type === 'back' ? 3500 : 7000);
  if (IMPORTANT.includes(type)) { try { navigator.vibrate?.([200, 100, 200]); } catch {} }
  chime(type);
}
function chime(type) {
  if (sound?.state !== 'running' || (load('voix', 'tout') === 'muet' && !IMPORTANT.includes(type))) return;
  ({ back: [660, 880], info: [780] }[type] ?? [740, 520, 740]).forEach((f, i) => {
    const o = sound.createOscillator(), g = sound.createGain(), t = sound.currentTime + i * .17;
    o.frequency.value = f; g.gain.setValueAtTime(IMPORTANT.includes(type) ? .2 : .08, t); g.gain.exponentialRampToValueAtTime(.001, t + .16);
    o.connect(g).connect(sound.destination); o.start(t); o.stop(t + .17);
  });
}
let voice, voiceTimer, waiting = 0; // garder l'annonce en mémoire évite que certains navigateurs la coupent
function speech(text, important) {
  try {
    if (text == null) return speechSynthesis.cancel();
    const v = load('voix', 'tout');
    if (v === 'muet' || (v === 'important' && !important)) return;
    const busy = speechSynthesis.speaking || speechSynthesis.pending;
    if (busy && !important && waiting > 2) return; // pas de file d'attente interminable
    const u = voice = new SpeechSynthesisUtterance(text.replace(/(\d) km/g, '$1 kilomètres').replace(/(\d) m\b/g, '$1 mètres'));
    u.lang = 'fr-FR'; u.rate = 1.05;
    waiting++; u.onend = u.onerror = () => { waiting = Math.max(0, waiting - 1); clearTimeout(voiceTimer); };
    clearTimeout(voiceTimer);
    const start = () => { speechSynthesis.speak(u); voiceTimer = setTimeout(() => { waiting = 0; speechSynthesis.cancel(); }, 12_000); };
    // L'important passe devant ce qui attend ; il faut une courte pause après l'interruption.
    if (busy && important && performance.now() - lastWord > 5000) { // jamais par-dessus un appel à l'aide
      waiting = 1; speechSynthesis.cancel(); setTimeout(start, 120); } else start();
  } catch {}
}

/* Talkie */
function setTalker(id) {
  talker = id;
  $('talking').hidden = !id;
  if (id) $('talking').textContent = id === state?.me ? (demo ? 'Tu parles (démo : ta voix n’est pas envoyée)' : 'Le groupe t’écoute') : `${nameOf(id)} parle…`;
  $('talk').classList.toggle('on', !!id && id === state?.me);
}
let pressing = false, pressed = 0;
async function startTalk() {
  if (pressing || !link || !state) return;
  pressing = true; pressed = performance.now(); speech(null); $('talk').classList.add('hold');
  if (demo) return void link.send({ t: 'talk', on: true });
  if (!sound || !navigator.mediaDevices) { endTalk(); return say('Micro indisponible', 'info'); }
  try {
    audioMode('play-and-record');
    if (await talk.start() && pressing && !link?.send({ t: 'talk', on: true })) { endTalk(); say('Pas de réseau', 'info'); }
  } catch (e) { console.warn('micro', e.name); if (!pressing) return; endTalk(); say('Micro refusé', 'info', 'Autorise-le dans les réglages du navigateur'); }
}
function endTalk(quiet) {
  if (!pressing) return;
  pressing = false; $('talk').classList.remove('hold');
  if (quiet !== true && performance.now() - pressed < 400) say('Reste appuyé pour parler', 'info', '', '');
  talk?.stop(); audioMode('playback'); link?.send?.({ t: 'talk', on: false });
}
$('talk').addEventListener('pointerdown', e => { e.preventDefault(); $('talk').setPointerCapture?.(e.pointerId); startTalk(); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) $('talk').addEventListener(ev, endTalk);
$('talk').addEventListener('contextmenu', e => e.preventDefault());
$('talk').addEventListener('keydown', e => { if ([' ', 'Enter'].includes(e.key)) { e.preventDefault(); if (!e.repeat) startTalk(); } });
$('talk').addEventListener('keyup', endTalk); $('talk').addEventListener('blur', endTalk);
addEventListener('pagehide', () => trip?.save());
document.addEventListener('visibilitychange', () => { if (document.hidden) { endTalk(); trip?.save(); } else if (sound && sound.state !== 'running') sound.resume().catch(() => {}); });

/* Messages et signalements */
const post = (m, d) => { if (d) $(d).close(); if (!link?.send(m)) say(m.t === 'sos' ? "Pas de réseau : l'appel partira dès son retour" : 'Pas de réseau, rien n’est parti', m.t === 'sos' ? 'far' : 'info'); else return true; };
$('quick').append(...Object.entries(QUICK).map(([k, l]) => button([icon(k), l], () => post({ t: 'say', k }, 'messages') && say('Envoyé au groupe', 'back', l, ''))));
$('stops').append(...Object.entries(STOPS).map(([k, l]) => button([icon(k), l], () => state?.vote ? ($('messages').close(), say('Un vote est déjà en cours', 'info')) : post({ t: 'vote', k }, 'messages'))));
const reported = k => {
  $('hazards').close();
  if (state?.members.find(p => p.id === state.me)?.lat == null) return say('Il faut ta position pour signaler', 'info');
  if (performance.now() - warned < 3500) return say('Attends un instant avant un autre signalement', 'info');
  if (post({ t: 'hazard', k })) { warned = performance.now(); say('Signalé au groupe', 'back', HAZARDS[k][0], ''); }
};
$('kinds').append(...Object.entries(HAZARDS).map(([k, l]) => button([icon(k), l[0]], () => reported(k))));
twice($('help'), "Appuie encore pour prévenir le groupe", () => { if (post({ t: 'sos', on: true }, 'messages') && !demo) say("Envoi de l'appel à l'aide…", 'far', '', ''); });
twice($('sosEnd'), 'Sûr ?', () => link?.send({ t: 'sos', on: false, id: helping }));
$('yes').addEventListener('click', () => link?.send({ t: 'ballot', yes: true })); $('no').addEventListener('click', () => link?.send({ t: 'ballot', yes: false }));
function askClear(h) {
  const b = button("Ce n'est plus là", () => { link?.send({ t: 'clear', id: h.id }); $('alert').hidden = true; });
  say(HAZARDS[h.k][0], 'info', h.r ? 'zone approximative' : `signalé par ${h.by === state.me ? 'toi' : nameOf(h.by)}`, '');
  if (!$('alert').classList.contains('far')) $('alert').append(b);
}

/* Destination et regroupement */
function pick(kind) {
  choosing = kind;
  for (const i of ['cross', 'pick']) $(i).hidden = !kind;
  document.querySelector('footer').hidden = $('tools').hidden = !!kind;
  if (!kind) return;
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  const me = state.members.find(p => p.id === state.me);
  $('pick').firstChild.textContent = kind === 'meet' ? 'Place le point de regroupement' : 'Place la destination';
  if (me?.lat != null) map.look(me);
}
$('pickOk').addEventListener('click', () => { const c = map.center(); post(choosing === 'meet' ? { t: 'meet', ...c } : { t: 'dest', ...c, name: 'Point choisi' }); pick(null); map.show('me'); paintView(); });
$('pickNo').addEventListener('click', () => { pick(null); map.show('me'); paintView(); });
$('meetSet').addEventListener('click', () => pick('meet')); $('onMap').addEventListener('click', () => pick('dest'));
$('meetOff').addEventListener('click', () => link?.send({ t: 'meet' })); $('destOff').addEventListener('click', () => link?.send({ t: 'dest' }));
$('destSet').addEventListener('click', () => {
  if (demo) { $('group').close(); return say('Destination fixée : Monaco', 'info', 'Tu pourras la choisir dans la vraie version'); }
  $('group').close(); $('where').showModal(); $('q').focus();
});
$('find').addEventListener('submit', async e => {
  e.preventDefault();
  const q = $('q').value.trim(), me = state?.members.find(p => p.id === state.me);
  if (q.length < 3) return void ($('findNote').textContent = 'Écris au moins trois lettres.');
  $('findNote').textContent = 'Recherche…'; $('found').replaceChildren();
  try {
    const p = new URLSearchParams({ q }); if (me?.lat != null) { p.set('lat', me.lat.toFixed(1)); p.set('lon', me.lon.toFixed(1)); }
    const r = await fetch('api/search?' + p); if (!r.ok) throw 0;
    const list = await r.json();
    $('findNote').textContent = list.length ? '' : 'Rien trouvé. Essaie avec la ville.';
    $('found').replaceChildren(...list.map(a => { const li = el('li'); li.append(button([el('b', '', a.name), el('span', '', a.where)], () => post({ t: 'dest', lat: a.lat, lon: a.lon, name: a.name }, 'where'))); return li; }));
  } catch { $('findNote').textContent = 'La recherche ne répond pas. Tu peux choisir sur la carte.'; }
});

/* Carte */
function paintView() {
  const me = map?.mode === 'me';
  $('viewText').textContent = me ? 'Voir tous' : 'Me suivre';
  $('viewIcon').setAttribute('d', me ? 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5' : 'M12 3l7 17-7-4-7 4z');
}
$('view').addEventListener('click', () => { map.show(map.mode === 'me' ? 'all' : 'me'); paintView(); });
$('zin').addEventListener('click', () => { map.zoomBy(1); paintView(); });
$('zout').addEventListener('click', () => { map.zoomBy(-1); paintView(); });
const foot = new ResizeObserver(() => $('drive').style.setProperty('--foot', document.querySelector('footer').offsetHeight + 'px'));
foot.observe(document.querySelector('footer'));

/* Fiches */
const CROSS = 'M6 6l12 12M18 6L6 18';
for (const b of [...document.querySelectorAll('.x'), $('destOff'), $('meetOff')]) b.innerHTML = `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${CROSS}"/></svg>`;
for (const d of document.querySelectorAll('dialog')) { d.querySelector('.x').addEventListener('click', () => d.close()); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
function openGroup() { if (!$('group').open) $('group').showModal(); if (state) paint(); }
$('open').addEventListener('click', openGroup); $('pill').addEventListener('click', openGroup);
$('chat').addEventListener('click', () => $('messages').showModal()); $('report').addEventListener('click', () => $('hazards').showModal());
$('limits').append(...LIMITS.map(v => { const b = button(km(v).replace(',0', ''), () => link?.send({ t: 'limit', limit: v })); b.value = v; return b; }));
$('voices').append(...Object.entries(VOICES).map(([k, l]) => { const b = button(l, () => { store('voix', k); voices(); if (k === 'muet') speech(null); }); b.value = k; return b; }));
const voices = () => { for (const b of $('voices').querySelectorAll('button')) b.setAttribute('aria-pressed', b.value === load('voix', 'tout')); };
voices();
$('drop').addEventListener('click', () => { link?.drop(); $('group').close(); });
twice($('leave'), 'Appuie encore pour terminer', () => { if (!link) return; link.leave(); quit(); });
$('invite').addEventListener('click', async () => {
  if (!state) return;
  const url = new URL('.', location.href).href + '#' + state.code, done = t => { $('invite').textContent = t; setTimeout(label, 2000); };
  if (!demo && navigator.share) { try { await navigator.share({ title: 'Rejoins mon groupe', text: `Code : ${state.code}`, url }); } catch {} return; }
  try { await navigator.clipboard.writeText(demo ? state.code : url); done('Copié'); } catch { done('Appuie longuement sur le code pour le copier'); }
});
function label() { $('invite').textContent = demo ? 'Copier le code' : 'Inviter des amis'; }

/* Historique et affiche */
let shown = null, picture = null;
function countTrips() { const n = trips().length; $('history').textContent = n ? `Mes trajets (${n})` : 'Mes trajets'; }
function listTrips() {
  const l = trips(), sum = k => l.reduce((a, t) => a + t[k], 0);
  $('totals').replaceChildren(...[[time(sum('ms')), 'sur la route'], [km(sum('m')), 'parcourus'], [String(l.length), l.length > 1 ? 'trajets' : 'trajet']].map(([v, t]) => { const d = el('div'); d.append(el('b', '', v), el('span', '', t)); return d; }));
  $('tripList').replaceChildren(...l.map(t => { const li = el('li'), when = new Date(t.start).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }); li.append(button([el('b', '', title(t)), el('span', '', `${t.demo ? 'Démo, ' : ''}${when} · ${time(t.ms)} · ${km(t.m)}`)], () => openTrip(t))); return li; }));
  if (!l.length) $('tripList').append(el('li', 'none', 'Ton premier trajet apparaîtra ici, avec son temps, sa distance et son affiche.'));
}
$('history').addEventListener('click', () => { listTrips(); $('trips').showModal(); });
async function openTrip(t, fresh) {
  shown = t; picture = null;
  $('rt').textContent = t.lost ? 'Trajet terminé, mais pas enregistré : mémoire du téléphone pleine' : fresh ? 'Trajet terminé' : title(t);
  const lag = laggard(t);
  $('poster').alt = `${publicTitle(t)} : ${km(t.m)} en ${time(t.ms)}, dont ${time(t.ms - t.stopped)} en roulant.${lag ? ` Le retardataire : ${lag[0]}.` : ''}`;
  $('poster').removeAttribute('src'); $('share').disabled = true;
  if (!$('recap').open) $('recap').showModal();
  picture = await poster(t);
  if (shown !== t || !picture) return;
  const r = new FileReader(); r.onload = () => { $('poster').src = r.result; $('share').disabled = false; }; r.readAsDataURL(picture);
}
$('share').addEventListener('click', async () => {
  const f = new File([picture], 'virée.png', { type: 'image/png' }), done = t => { $('share').textContent = t; setTimeout(() => { $('share').textContent = "Partager l'affiche"; }, 2500); };
  try {
    if (navigator.canShare?.({ files: [f] })) return await navigator.share({ files: [f] });
  } catch (e) { if (e.name === 'AbortError') return; }
  if (window.claude?.use) {
    try { const d = await window.claude.use('downloads'); if (d) { await d.save({ filename: 'viree.png', data: picture }); return done('Enregistrée'); } } catch { return; }
    return done("Appuie longuement sur l'affiche pour l'enregistrer");
  }
  const a = el('a'); a.href = $('poster').src; a.download = 'viree.png'; a.click(); done('Enregistrée');
});
twice($('erase'), 'Appuie encore pour supprimer', () => { forget(shown.id); $('recap').close(); countTrips(); if ($('trips').open) listTrips(); });
