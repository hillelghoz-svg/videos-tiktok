import { metres, km, live, watch } from './logic.js';
import { Live } from './live.js';
import { Demo, SPEEDUP } from './demo.js';
import { CarMap } from './map.js';

const $ = id => document.getElementById(id);
const COLORS = ['#ffd23f', '#ff6fae', '#5be08f', '#b39bff', '#ff8a4d', '#6cc4ff', '#dcec5a', '#f3a6ff'];
const LIMITS = [500, 1000, 2000, 5000];
const CODE = 8;
const REFUSED = { gone: 'Ce groupe n’existe plus. Crée-en un nouveau et renvoie le code.', removed: 'Le chef de file t’a retiré du groupe.', ended: 'Ce groupe est terminé.', code: "Ce code n'existe pas. Vérifie les huit caractères avec ton groupe.", full: 'Ce groupe est complet.', slow: 'Trop d’essais. Attends une minute puis recommence.', elsewhere: 'Ton groupe est ouvert dans un autre onglet.' };
let link = null, map = null, state = null, demo = false, server = false, joined = false, pinged = 0, later, red = 0, down = false;
let status = new Map(), colors = new Map(), sound, alertTimer;

/* Accueil */
try { $('name').value = localStorage.getItem('prenom') ?? ''; } catch {}
const clean = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE);
$('code').addEventListener('input', () => { $('code').value = clean($('code').value); });
const hash = clean(location.hash.slice(1));
if (hash.length === CODE) $('code').value = hash;

// 404 : page d'essai sans serveur, donc démo. Autre échec : le serveur existe mais ne répond pas.
const probe = () => fetch('api/health', { cache: 'no-store' }).then(r => r.ok ? r.json() : { down: r.status !== 404 }).catch(() => ({ down: true })).then(h => {
  server = h?.app === 'convoi'; down = !!h?.down;
  $('try').hidden = !server && !down;
  $('mode').textContent = down ? '' : server ? "Ton groupe voit ta position jusqu'à ce que tu touches « Quitter » ou que tu fermes l'application." : "Version d'essai : tes amis et ta position sont simulés entre Nice et Monaco.";
});
let ready = probe().then(() => {
  if (!server) return;
  let old; try { old = JSON.parse(sessionStorage.getItem('groupe')); } catch {}
  if (old?.code && (hash.length !== CODE || hash === old.code)) go('join', old.code, old.name, old.token); // page rechargée en route
});

$('start').addEventListener('submit', e => { e.preventDefault(); enter($('code').value ? 'join' : 'create'); });
$('create').addEventListener('click', () => enter('create'));
$('try').addEventListener('click', () => enter('create', true));

// Le navigateur n'autorise le son qu'après un appui, y compris après un rechargement en route.
addEventListener('pointerdown', () => { try { sound ??= new AudioContext(); if (sound.state !== 'running') sound.resume(); } catch {} });

async function enter(what, simulate) {
  await ready;
  if (down && !simulate) { await (ready = probe()); if (down) { $('err').textContent = 'Le serveur ne répond pas. Vérifie ta connexion et réessaie.'; return; } }
  if (link) return;
  const name = $('name').value.trim(), code = clean($('code').value);
  $('err').textContent = '';
  if (!name && !simulate) { $('err').textContent = "Écris ton prénom pour que tes amis te reconnaissent."; return $('name').focus(); }
  if (what === 'join' && code.length !== CODE) { $('err').textContent = 'Le code fait huit caractères.'; return $('code').focus(); }
  try { localStorage.setItem('prenom', name); } catch {}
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
  $('online').textContent = 'Connexion…'; $('codeTop').textContent = $('bigcode').textContent = ''; $('strip').replaceChildren();
  $('sum').firstChild.textContent = 'Connexion…'; $('sum').lastChild.textContent = '';
  paintView();
  $('drop').hidden = !demo; label();
  $('credit').innerHTML = (demo ? `Démo accélérée ×${SPEEDUP}. ` : '') + 'Carte © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' + (demo ? ', <a href="https://overturemaps.org" target="_blank" rel="noopener">Overture Maps</a>' : ', <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>');
  what === 'create' ? link.create(name) : link.join(code, name, token);
}
function refused(why) { quit(REFUSED[why] ?? 'Impossible de rejoindre ce groupe.'); }
function quit(msg = '') {
  clearTimeout(later); red = 0;
  if (!demo && location.hash) history.replaceState(null, '', location.pathname);
  map?.close(); map = link = state = null;
  if ($('group').open) $('group').close();
  $('list').replaceChildren(); $('alert').hidden = true; $('drive').hidden = true; $('home').hidden = false; $('err').textContent = msg;
}

/* En route */
let warns = {};
function warn(k, text) { if (k) warns[k] = text; const t = warns.net || warns.gps || ''; $('warn').textContent = t; $('warn').hidden = !t; }

function onState(s) {
  if (!map) return;
  const first = !state;
  if (!demo && state?.code !== s.code) history.replaceState(null, '', '#' + s.code); // un rechargement revient dans ce groupe
  state = s;
  for (const p of s.members) if (!colors.has(p.id)) {
    colors.set(p.id, COLORS[[...colors.keys()].filter(i => i !== s.me).length % COLORS.length]);
    if (joined && p.id !== s.me) say(`${p.name} a rejoint le groupe`, 'back');
  }
  joined = true;
  const events = watch(status, s).filter(e => !(e.id === s.me && e.type === 'back' && e.was !== 'far'));
  const gone = events.filter(e => e.type === 'far' && e.id !== s.me);
  if (gone.length > 1) say(`${gone.length} personnes ont décroché`, 'far');
  else for (const e of events.sort((a, b) => (b.type === 'far') - (a.type === 'far'))) {
    const mine = e.id === s.me;
    if (mine && e.type === 'lost') continue; // déjà signalé par l'avertissement GPS
    const far = e.type !== 'far' ? '' : s.me === s.lead ? `à ${km(e.d)} de toi` : `à ${km(e.d)} du chef de file`;
    say(e.type === 'far' ? `${mine ? 'Tu as' : e.name + ' a'} décroché` : e.type === 'lost' ? `${e.name} n'envoie plus sa position` : mine ? 'Tu as rattrapé le groupe' : `${e.name} est de retour`, e.type, far);
  }
  map.update(s.members.map(p => ({ ...p, mine: p.id === s.me, color: colors.get(p.id), letter: [...p.name][0].toUpperCase(), status: status.get(p.id) })));
  clearTimeout(later);
  const draw = () => { pinged = performance.now(); if (state) paint(); };
  first || performance.now() - pinged > 450 ? draw() : later = setTimeout(draw, 450);
  if (first && s.members.length === 1) $('group').showModal();
}
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
function paint() {
  const s = state, me = s.members.find(p => p.id === s.me), urgent = p => ['far', 'lost'].indexOf(status.get(p.id)) >>> 0;
  const others = s.members.filter(p => p !== me).sort((a, b) => urgent(a) - urgent(b)); // ceux qui décrochent d'abord
  const lead = s.members.find(p => p.id === s.lead), leading = s.me === s.lead;
  const dist = p => !live(p) ? (p.lat == null ? 'en attente' : 'hors ligne') : me?.lat == null ? '' : km(metres(me, p));
  $('online').textContent = `${s.members.filter(p => p === me || live(p)).length}/${s.members.length} en ligne`;
  $('codeTop').textContent = s.code;
  $('bigcode').textContent = s.code.slice(0, 4) + ' ' + s.code.slice(4);
  $('speed').firstChild.textContent = Math.round((me?.speed ?? 0) * 3.6);
  const out = s.members.filter(p => status.get(p.id) === 'far');
  document.querySelector('footer').classList.toggle('far', out.length > 0);
  $('sum').firstChild.textContent = !others.length ? "Tu es seul pour l'instant" : out.length ? (out.length > 1 ? `${out.length} ont décroché` : out[0] === me ? 'Tu as décroché' : `${out[0].name} a décroché`) : 'Groupe au complet';
  if (others.length && !out.length && others.some(p => !live(p))) $('sum').firstChild.textContent = 'Il manque du monde';
  $('sum').lastChild.textContent = !others.length ? 'Partage le code' : leading ? 'Tu es le chef de file' : `Chef de file : ${lead?.name ?? ''}`;
  $('strip').replaceChildren(...others.map(p => {
    const li = el('li', status.get(p.id)), d = el('span', 'dot', [...p.name][0].toUpperCase());
    d.style.setProperty('--c', colors.get(p.id)); li.append(d, `${p.name} ${dist(p)}`); return li;
  }));
  $('strip').hidden = !others.length;
  if (!$('group').open) return;
  // On met à jour les lignes au lieu de les recréer, sinon un appui sur « Retirer » pourrait se perdre.
  const rows = new Map([...$('list').children].map(li => [li.dataset.id, li]));
  for (const p of s.members) {
    let li = rows.get(p.id);
    if (!li) {
      li = el('li'); li.dataset.id = p.id;
      const d = el('span', 'dot', [...p.name][0].toUpperCase()), n = el('span', '', p.name), k = el('button', 'kick', 'Retirer');
      d.style.setProperty('--c', p === me ? '#17c3b2' : colors.get(p.id));
      n.append(el('small', '', 'chef de file')); k.type = 'button'; k.setAttribute('aria-label', `Retirer ${p.name}`);
      k.addEventListener('click', () => {
        if (k.classList.toggle('sure')) { k.textContent = 'Sûr ?'; setTimeout(() => { k.classList.remove('sure'); k.textContent = 'Retirer'; }, 3000); } else link?.kick(p.id);
      });
      li.append(d, n, el('b'), k); $('list').append(li);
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
function say(text, type, more) {
  // Une alerte rouge reste à l'écran : une bonne nouvelle ou une perte de signal ne la recouvre pas.
  if (type !== 'far' && performance.now() < red) return;
  if (type === 'far') red = performance.now() + 7000;
  $('alert').textContent = text; if (more) $('alert').append(' ', el('small', '', more)); $('alert').className = type; $('alert').hidden = false;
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

const foot = new ResizeObserver(() => $('drive').style.setProperty('--foot', document.querySelector('footer').offsetHeight + 'px'));
foot.observe(document.querySelector('footer'));

/* Fiche du groupe */
const openGroup = () => { $('group').showModal(); if (state) paint(); };
$('open').addEventListener('click', openGroup); $('pill').addEventListener('click', openGroup);
$('close').addEventListener('click', () => $('group').close());
$('group').addEventListener('click', e => { if (e.target === $('group')) $('group').close(); });
$('limits').append(...LIMITS.map(v => { const b = el('button', '', km(v).replace(',0', '')); b.type = 'button'; b.value = v; b.addEventListener('click', () => link?.limit(v)); return b; }));
$('drop').addEventListener('click', () => { link.drop(); $('group').close(); });
$('leave').addEventListener('click', () => { if (!link) return; link.leave(); quit(); });
$('invite').addEventListener('click', async () => {
  if (!state) return;
  const url = new URL('.', location.href).href + '#' + state.code, done = t => { $('invite').textContent = t; setTimeout(label, 2000); };
  if (!demo && navigator.share) { try { await navigator.share({ title: 'Rejoins mon groupe', text: `Code : ${state.code}`, url }); } catch {} return; }
  try { await navigator.clipboard.writeText(demo ? state.code : url); done('Copié'); } catch { done('Appuie longuement sur le code pour le copier'); }
});
function label() { $('invite').textContent = demo ? 'Copier le code' : 'Inviter des amis'; }

