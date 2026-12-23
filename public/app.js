import { metres, km, live, watch } from './logic.js';
import { Live } from './live.js';
import { Demo, SPEEDUP } from './demo.js';
import { CarMap } from './map.js';

const $ = id => document.getElementById(id);
const COLORS = ['#ffc24d', '#ff7ac0', '#7df0b0', '#a99bff', '#ff9166', '#7cc8ff', '#e6f06a', '#f0a0ff'];
const LIMITS = [500, 1000, 2000, 5000];
const REFUSED = { code: "Ce code n'existe pas. Vérifie les six caractères avec ton groupe.", full: 'Ce groupe est complet.', slow: 'Trop d’essais. Attends une minute puis recommence.', elsewhere: 'Ton groupe est ouvert dans un autre onglet.' };
let link = null, map = null, state = null, demo = false, server = false, joined = false, pinged = 0;
let status = new Map(), colors = new Map(), sound, alertTimer;

/* Accueil */
$('stars').innerHTML = Array.from({ length: 34 }, (_, i) => `<circle cx="${i * 97 % 400}" cy="${i * 53 % 165}" r="${i % 3 ? .8 : 1.4}" opacity="${.4 + i % 5 / 8}"/>`).join('');
$('cars').innerHTML = [[262, 480, 1.5, '#ffc24d'], [306, 425, 1.05, '#ff7ac0'], [262, 393, .75, '#35e0ee'], [330, 362, .55, '#7df0b0']].map(([x, y, s, c]) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cy="11" rx="21" ry="5" fill="#0a0418" opacity=".6"/><path d="M-11-9Q0-13 11-9l5 9H-16z" fill="#1c0d3d"/><path d="M-19 0Q-18-4-14-4h28q4 0 5 4v8q0 3-3 3h-32q-3 0-3-3z" fill="${c}"/><path d="M-17 1h10v4h-10zM7 1h10v4H7z" fill="#ff2d55"/><path d="M-6 2H6v5H-6z" fill="#fff" opacity=".85"/></g>`).join('');
try { $('name').value = localStorage.getItem('prenom') ?? ''; } catch {}
const clean = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
$('code').addEventListener('input', () => { $('code').value = clean($('code').value); });
const hash = clean(location.hash.slice(1));
if (hash.length === 6) $('code').value = hash;

const ready = fetch('api/health').then(r => r.ok ? r.json() : null).catch(() => null).then(h => {
  server = h?.app === 'convoi';
  $('try').hidden = !server;
  $('mode').textContent = server ? 'Ta position est partagée avec ton groupe, seulement pendant le trajet.' : "Version d'essai : tes amis et ta position sont simulés entre Nice et Monaco.";
  if (!server) return;
  let old; try { old = JSON.parse(sessionStorage.getItem('groupe')); } catch {}
  if (old?.code && (hash.length !== 6 || hash === old.code)) go('join', old.code, old.name, old.token); // page rechargée en route
});

$('start').addEventListener('submit', e => { e.preventDefault(); if ($('code').value.length === 6 && document.activeElement === $('code')) return enter('join'); enter('create'); });
$('join').addEventListener('click', () => enter('join'));
$('try').addEventListener('click', () => enter('create', true));

async function enter(what, simulate) {
  await ready;
  if (link) return;
  const name = $('name').value.trim(), code = clean($('code').value);
  $('err').textContent = '';
  if (!name && !simulate) { $('err').textContent = "Écris ton prénom pour que tes amis te reconnaissent."; return $('name').focus(); }
  if (what === 'join' && code.length !== 6) { $('err').textContent = 'Le code fait six caractères.'; return $('code').focus(); }
  try { localStorage.setItem('prenom', name); } catch {}
  try { sound ??= new AudioContext(); sound.resume(); } catch {}
  go(what, code, name || 'Toi', null, simulate || !server);
}
async function go(what, code, name, token, simulate = false) {
  if (link) return;
  demo = simulate;
  if (!demo && !(isSecureContext && navigator.geolocation)) { $('err').textContent = "La position n'est pas disponible : ouvre l'application en https."; return; }
  const on = { state: onState, refused, link: ok => { $('pill').classList.toggle('off', !ok); warn('net', ok ? '' : 'Connexion perdue. Nouvel essai en cours…'); }, gps: (ok, denied) => warn('gps', ok ? '' : denied ? 'Position refusée. Autorise la localisation dans les réglages du navigateur.' : 'Signal GPS introuvable pour le moment.') };
  status = new Map(); colors = new Map(); joined = false; warns = {}; warn();
  link = {};
  try {
    link = demo ? new Demo(on, await fetch('data/route.json').then(r => r.json())) : new Live(on);
    $('home').hidden = true; $('drive').hidden = false;
    map = new CarMap($('map'), { demo, onFree: paintView });
  } catch (e) { console.error(e); quit("La carte n'a pas pu s'ouvrir sur cet appareil."); return; }
  paintView();
  $('drop').hidden = !demo; label();
  $('credit').innerHTML = (demo ? `Démo accélérée ×${SPEEDUP}. ` : '') + 'Carte © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' + (demo ? ', <a href="https://overturemaps.org" target="_blank" rel="noopener">Overture Maps</a>' : ', <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>');
  what === 'create' ? link.create(name) : link.join(code, name, token);
}
function refused(why) { quit(REFUSED[why] ?? 'Impossible de rejoindre ce groupe.'); }
function quit(msg = '') {
  map?.close(); map = link = state = null;
  if ($('group').open) $('group').close();
  $('alert').hidden = true; $('drive').hidden = true; $('home').hidden = false; $('err').textContent = msg;
}

/* En route */
let warns = {};
function warn(k, text) { if (k) warns[k] = text; const t = warns.net || warns.gps || ''; $('warn').textContent = t; $('warn').hidden = !t; }

function onState(s) {
  if (!map) return;
  const first = !state;
  state = s;
  for (const p of s.members) if (!colors.has(p.id)) {
    colors.set(p.id, COLORS[[...colors.keys()].filter(i => i !== s.me).length % COLORS.length]);
    if (joined && p.id !== s.me) say(`${p.name} a rejoint le groupe`, 'back');
  }
  joined = true;
  for (const e of watch(status, s)) {
    const mine = e.id === s.me;
    if (mine && e.type === 'lost') continue; // déjà signalé par l'avertissement GPS
    const far = e.d == null ? '' : ` : ${km(e.d)} du chef`;
    say(e.type === 'far' ? `${mine ? 'Tu as' : e.name + ' a'} décroché${far}` : e.type === 'lost' ? `${e.name} n'envoie plus sa position` : mine ? 'Tu as rattrapé le groupe' : `${e.name} est de retour`, e.type);
  }
  map.update(s.members.map(p => ({ ...p, mine: p.id === s.me, color: colors.get(p.id), letter: [...p.name][0].toUpperCase(), status: status.get(p.id) })));
  if (first || performance.now() - pinged > 450) { pinged = performance.now(); paint(); }
  if (first && s.members.length === 1) $('group').showModal();
}
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
function paint() {
  const s = state, me = s.members.find(p => p.id === s.me), others = s.members.filter(p => p !== me);
  const lead = s.members.find(p => p.id === s.lead), leading = s.me === s.lead;
  const dist = p => !live(p) ? (p.lat == null ? 'en attente' : 'hors ligne') : me?.lat == null ? '' : km(metres(me, p));
  $('online').textContent = `${s.members.filter(p => p === me || live(p)).length}/${s.members.length} en ligne`;
  $('codeTop').textContent = $('bigcode').textContent = s.code;
  $('speed').firstChild.textContent = Math.round((me?.speed ?? 0) * 3.6);
  const out = s.members.filter(p => status.get(p.id) === 'far');
  $('sum').firstChild.textContent = !others.length ? "Tu es seul pour l'instant" : out.length ? (out.length > 1 ? `${out.length} ont décroché` : out[0] === me ? 'Tu as décroché' : `${out[0].name} a décroché`) : 'Groupe au complet';
  if (others.length && !out.length && others.some(p => !live(p))) $('sum').firstChild.textContent = 'Il manque du monde';
  $('sum').lastChild.textContent = !others.length ? 'Partage le code' : leading ? 'Tu es le chef de file' : `Chef de file : ${lead?.name ?? ''}`;
  $('strip').replaceChildren(...others.map(p => {
    const li = el('li', status.get(p.id)), d = el('span', 'dot', [...p.name][0].toUpperCase());
    d.style.setProperty('--c', colors.get(p.id)); li.append(d, `${p.name} ${dist(p)}`); return li;
  }));
  $('strip').hidden = !others.length;
  if (!$('group').open) return;
  $('list').replaceChildren(...s.members.map(p => {
    const li = el('li', status.get(p.id)), d = el('span', 'dot', [...p.name][0].toUpperCase()), n = el('span', '', p.name);
    d.style.setProperty('--c', p === me ? '#35e0ee' : colors.get(p.id));
    if (p.id === s.lead) n.append(el('small', '', 'chef de file'));
    li.append(d, n, el('b', '', p === me ? 'toi' : dist(p))); return li;
  }));
  $('limits').disabled = !leading;
  $('limitNote').textContent = leading ? 'Distance à vol d’oiseau par rapport à toi, le chef de file.' : 'Seul le chef de file peut changer cette distance.';
  for (const b of $('limits').querySelectorAll('button')) b.setAttribute('aria-pressed', +b.value === s.limit);
}
function say(text, type) {
  $('alert').textContent = text; $('alert').className = type; $('alert').hidden = false;
  clearTimeout(alertTimer); alertTimer = setTimeout(() => { $('alert').hidden = true; }, type === 'back' ? 3500 : 7000);
  if (type !== 'back') { try { navigator.vibrate?.([200, 100, 200]); } catch {} }
  if (sound?.state !== 'running') return;
  (type === 'back' ? [660, 880] : [740, 520, 740]).forEach((f, i) => {
    const o = sound.createOscillator(), g = sound.createGain(), t = sound.currentTime + i * .17;
    o.frequency.value = f; g.gain.setValueAtTime(type === 'back' ? .08 : .2, t); g.gain.exponentialRampToValueAtTime(.001, t + .16);
    o.connect(g).connect(sound.destination); o.start(t); o.stop(t + .17);
  });
}
function paintView() {
  const me = map?.mode === 'me';
  $('viewText').textContent = me ? 'Voir tous' : 'Me suivre';
  $('viewIcon').setAttribute('d', me ? 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5' : 'M12 3l7 17-7-4-7 4z');
}
$('view').addEventListener('click', () => { map.show(map.mode === 'me' ? 'all' : 'me'); paintView(); });
$('zin').addEventListener('click', () => { map.zoomBy(1); paintView(); });
$('zout').addEventListener('click', () => { map.zoomBy(-1); paintView(); });

/* Fiche du groupe */
const openGroup = () => { $('group').showModal(); if (state) paint(); };
$('open').addEventListener('click', openGroup); $('pill').addEventListener('click', openGroup);
$('close').addEventListener('click', () => $('group').close());
$('group').addEventListener('click', e => { if (e.target === $('group')) $('group').close(); });
$('limits').append(...LIMITS.map(v => { const b = el('button', '', km(v).replace(',0', '')); b.type = 'button'; b.value = v; b.addEventListener('click', () => link.limit(v)); return b; }));
$('drop').addEventListener('click', () => { link.drop(); $('group').close(); });
$('leave').addEventListener('click', () => { link.leave(); quit(); });
$('invite').addEventListener('click', async () => {
  const url = `${location.origin}/#${state.code}`, done = t => { $('invite').textContent = t; setTimeout(label, 2000); };
  if (!demo && navigator.share) { try { await navigator.share({ title: 'Rejoins mon groupe', text: `Code : ${state.code}`, url }); } catch {} return; }
  try { await navigator.clipboard.writeText(demo ? state.code : url); done('Copié'); } catch { done('Appuie longuement sur le code pour le copier'); }
});
function label() { $('invite').textContent = demo ? 'Copier le code' : 'Inviter des amis'; }

