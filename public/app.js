import { moving } from './arrive.js'; // en premier : il range les réglages venus de l'ancienne adresse
import { metres, km, live, watch, carpool, remaining, ahead, onRoad } from './logic.js';
import { Rear } from './ferme.js';
import { fresher, way, sameWay, keeps, strays } from './guidage.js';
import { Live, kept, pledge } from './live.js';
import { mine as myCall, spotOf, aged, lasting, openUrgence, OLD } from './urgence.js';
import { Demo, SPEEDUP } from './demo.js';
import { CarMap, sun, light } from './map.js';
import { Talk } from './talk.js';
import { chosen as ownMic, tryMic } from './micro.js';
import { Gate, pack, open as unfold } from './salon.js';
import { Trip, recover, usual, trips, forget, time, title, publicTitle, poster, laggard, trimmed, outline, ROUTE_BOX } from './trip.js';
import { newThanks, part, bande, together, summary, openPhoto } from './bande.js';
import { icon, line, car, solid } from './icons.js';
import { installable } from './install.js';
import { agreed, accept, consent, forget as noAccord } from './accord.js';
import { look, openInvite, closeInvite, deadInvite, isDead, deadText, invitedNow } from './invite.js';
import { placeHelp, placeAnswer } from './position.js';
import { outings, outingLink, openOuting, toMeet, again, paintOutings } from './outing.js';
import { Announcements } from './annonces.js';
import { Voice, TIMBRES, PHRASES, script, slug, phoneVoice } from './voice.js';
import { S, start as social, avatar, myFace, rename, ensure, addFriend, loadFriends, groupLine, groupReset, groupForget, openProfile, openChat, ask } from './social.js';
import { respect, respectState, respectReset, paintRespect, personNote, heed, isBlocked, openFlag, paintChat } from './respect.js';
import { Ears, understand, refuses, rebaptize, fitName } from './assistant.js';

const $ = id => document.getElementById(id);
const CODE = 8;
const COLORS = ['#ffd23f', '#ff6fae', '#5be08f', '#b39bff', '#ff8a4d', '#6cc4ff', '#dcec5a', '#f3a6ff'];
const COLOR_NAMES = ['jaune', 'rose', 'vert', 'violet', 'orange', 'bleu', 'citron', 'mauve'];
const VEHICLES = { auto: 'Voiture', moto: 'Moto', van: 'Van', scoot: 'Scooter' };
const LIMITS = [500, 1000, 2000, 5000];
const QUICK = { essence: "Besoin d'essence", pause: 'On fait une pause ?', attendez: 'Attendez-moi', devant: 'Passez devant', ok: 'Tout va bien', merci: 'Merci' };
const STOPS = { essence: 'Essence', cafe: 'Café', manger: 'Manger', toilettes: 'Toilettes' };
const HAZARDS = { controle: ['Contrôle', 'Contrôle sur votre trajet', 'un contrôle'], accident: ['Accident', 'Accident', 'un accident'], objet: ['Objet sur la route', 'Objet sur la route', 'un objet sur la route'], bouchon: ['Bouchon', 'Bouchon', 'un bouchon'], travaux: ['Travaux', 'Travaux', 'des travaux'], glisse: ['Ça glisse', 'Ça glisse', 'une route glissante'] };
const VOICES = { tout: 'Toutes', important: 'Importantes', alertes: 'Alertes seules', muet: 'Aucune' };
const VOICE_NOTES = { tout: 'Virages, alertes, messages et nouvelles du groupe.', important: 'Virages et alertes.', alertes: 'Quelqu’un décroche, danger ou appel à l’aide. Pas de virages.', muet: 'Aucune voix. Les bips des alertes restent.' };
const LOUD = { bas: .35, moyen: .65, fort: 1 };
const REFUSED = { gone: 'Ce groupe n’existe plus. Crée-en un nouveau et renvoie le code.', removed: 'Le chef de file t’a retiré du groupe.', ended: 'Ce groupe est terminé.', code: "Ce code n'existe pas. Vérifie les huit caractères avec ton groupe.", full: 'Ce groupe est complet.', closed: 'Le chef a fermé ce groupe. Demande-lui de le rouvrir.', slow: 'Trop d’essais. Attends une minute puis recommence.', elsewhere: 'Ton groupe est ouvert dans un autre onglet.' };
let link = null, map = null, state = null, demo = false, server = false, down = false, joined = false, pinged = 0, later, red = 0;
let status = new Map(), known = new Set(), sound, trip = null, path = null, talk = null, talkers = [], tab = 'carte', aloud = null;
let told = new Set(), helped = new Set(), arrived = false, choosing = null, helping = null, there = false, lastWord = 0, warned = -1e9;

const load = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
// N'écrit que si le texte change, sinon les lecteurs d'écran relisent tout sans arrêt.
const write = (e, t) => { if (e.textContent !== t) e.textContent = t; };
const store = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const button = (kids, act, cls) => { const b = el('button', cls); b.type = 'button'; b.append(...[kids].flat()); b.addEventListener('click', act); return b; };
// Bouton qui demande un second appui avant d'agir.
function twice(b, sure, act, ms = 4000) {
  const heard = el('span', 'sr'); heard.setAttribute('role', 'status'); b.parentNode.append(heard); // un bouton qui change de texte n'est pas relu tout seul
  let t, text; // le texte peut changer entre deux appuis (« Quitter le groupe »)
  const reset = () => { clearTimeout(t); if (b.classList.contains('sure')) b.textContent = text; b.classList.remove('sure'); heard.textContent = ''; };
  b.addEventListener('click', () => { if (b.classList.contains('sure')) { reset(); act(); } else { text = b.textContent; b.classList.add('sure'); b.textContent = heard.textContent = sure; t = setTimeout(reset, ms); } });
  return reset;
}
const colorOf = p => COLORS[p.color] ?? COLORS[0];
const dot = p => avatar({ ...p, tint: colorOf(p), ...(p.id && p.id === state?.me && myFace()) });

/* Accueil */
const myName = () => S.me.name || load('prenom', ''); // le profil fait foi ; « prenom » vient des anciennes versions
$('name').value = myName();
$('name').addEventListener('change', () => rename($('name').value.trim()));
let mine = { car: load('vehicule', 'auto'), color: Number(load('couleur', Math.floor(Math.random() * COLORS.length))) };
if (!VEHICLES[mine.car]) mine.car = 'auto';
if (!COLORS[mine.color]) mine.color = 0;
function radios(box, list, key, saved) {
  const all = list.map(([v, label, kid]) => { const b = button(kid ?? [], () => { mine[key] = v; store(saved, v); show(); if (link && solo) { Object.assign(link.hello, mine); link.keep(); link.send({ t: 'face', key: S.key ?? undefined, ...mine }); } }); b.setAttribute('role', 'radio'); b.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = all.findIndex(a => a[1] === b), n = all[(i + d + all.length) % all.length][1]; n.click(); n.focus(); }); b.setAttribute('aria-label', label); return [v, b]; });
  const show = () => { for (const [v, b] of all) { b.setAttribute('aria-checked', v === mine[key]); b.tabIndex = v === mine[key] ? 0 : -1; } $('mycar').style.setProperty('--c', COLORS[mine.color]); $('carNow').replaceChildren(car(mine.car)); };
  box.append(...all.map(a => a[1])); show();
}
radios($('cars'), Object.entries(VEHICLES).map(([k, l]) => [k, l, car(k)]), 'car', 'vehicule');
radios($('colors'), COLORS.map((c, i) => { const s = el('span'); s.style.background = c; return [i, COLOR_NAMES[i], s]; }), 'color', 'couleur');
const clean = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE);
$('code').addEventListener('input', () => { $('code').value = clean($('code').value); });
let hash = '';
function invited() { // invité par un lien : rejoindre devient le bouton principal
  const o = outingLink(); if (o) { openOuting(o); return history.replaceState(null, '', location.pathname); }
  hash = clean(location.hash.slice(1)); if (hash.length !== CODE) return;
  noAccord(); $('code').value = hash; if (resuming() === hash) return; // page rechargée en route : on revient tout seul
  $('home').classList.remove('boot'); openInvite(hash, !!tokenOf(hash));
}
const resuming = () => { try { return JSON.parse(sessionStorage.getItem('groupe'))?.code; } catch { return null; } };
const tokenOf = code => { const l = kept('dernier'); return l?.code === code ? l.token : null; };
function noInvite() { closeInvite(); $('code').value = ''; $('err').textContent = ''; if (!link && location.hash) history.replaceState(null, '', location.pathname); }
$('deadCode').addEventListener('click', () => { noInvite(); $('code').focus(); });
$('deadAlone').addEventListener('click', () => { noInvite(); startSolo(); });
const linked = () => { const c = clean(location.hash.slice(1)); return c.length === CODE && c !== state?.code ? c : null; }; // code d'un autre groupe dans l'adresse
// Lien d'un autre groupe touché en route : l'adresse reste celle du groupe actuel, et rien ne change sans deux appuis.
function otherGroup(code) {
  history.replaceState(null, '', demo || !state ? location.pathname : '#' + state.code); if (!code) return;
  const follow = () => { link.leave(); quit(); history.replaceState(null, '', '#' + code); invited(); };
  if (demo) return follow();
  if (!state) return;
  say('Tu es déjà dans un groupe', 'info', '', '');
  act('Changer', () => {
    say('Quitter ce groupe pour l’autre ?', 'info', '', '');
    act('Oui, changer', async () => {
      const l = link, a = await look(code); if (link !== l || solo) return;
      if (!a || (a.why && a.why !== 'closed')) return say(a ? deadText(a.why) : 'Pas de réponse. Tu restes dans ton groupe', 'info', '', ''); // rien ne vaut la peine de quitter
      follow();
    });
  });
}
addEventListener('hashchange', () => {
  if (link && !solo && !outingLink()) return otherGroup(linked());
  if (link && solo && !outingLink()) { if (clean(location.hash.slice(1)).length !== CODE) return; const to = location.hash; dropSolo(); history.replaceState(null, '', to); }
  if (!link || outingLink()) invited();
});

/* Seul au volant : l'application s'ouvre directement sur la carte. En coulisses, c'est un groupe d'une personne, dont le code reste caché tant qu'on ne l'ouvre pas aux autres. */
let carry = null; // destination choisie seul, à remettre après un changement de groupe ou une coupure
let want = new URLSearchParams(location.search).get('va'); if (want) history.replaceState(null, '', location.pathname + location.hash); // raccourci de l'icône : Maison, Travail, Créer un groupe
let solo = false, word = null; // word : phrase à dire une fois la carte prête
const whoami = () => ({ name: myName() || 'Moi', ...mine, skin: S.me.skin, ...(S.key && { key: S.key }) });
function startSolo() { if (link || !server) return; solo = true; $('code').value = ''; $('err').textContent = ''; go('create', '', whoami()); }
function dropSolo() { const o = starting; link.leave(); quit(); starting = o; }
function settle() { // le formulaire « créer ou rejoindre » passe de l'accueil à l'onglet Groupe
  const alone = solo && !!link, box = alone ? $('soloBox') : $('home');
  if ($('start').parentNode !== box) box.append($('start'));
  $(alone ? 'leaveSolo' : 'leaveGroup').prepend($('leave')); if (!$('leave').classList.contains('sure')) $('leave').textContent = alone ? 'Terminer le trajet' : 'Quitter le groupe';
  $('drive').classList.toggle('solo', alone); $('t-convoi').textContent = alone ? 'Rouler en groupe' : 'Ton groupe';
}
function openGroup() {
  const name = $('name').value.trim() || S.me.name; $('err').textContent = '';
  if (!state) return void ($('err').textContent = 'Connexion en cours, réessaie dans un instant.');
  if (!name) { show('convoi'); $('err').textContent = 'Écris ton prénom pour que tes amis te reconnaissent.'; return void $('name').focus(); }
  $('name').value = name; store('prenom', name); rename(name);
  delete trip.d.park; delete trip.d.mark; solo = link.alone = false; try { localStorage.removeItem('seul'); } catch {} store('ouvert', state.code); settle(); history.replaceState(null, '', '#' + state.code);
  const me = { name, ...mine, skin: S.me.skin }; Object.assign(link.hello, me); link.keep(); link.send({ t: 'face', key: S.key ?? undefined, ...me });
  map.fresh(state.me); attach(); if (load('mainslibres', '') === '1' && Ears.ok) hands(true);
  show('convoi'); paint(); launch(); showQr(true); return true;
}
// Compte créé après le départ : on le rattache dès qu'il arrive, sinon les kilomètres ne compteraient pas.
function attach() { if (S.account) return; const retry = n => ensure().then(() => { if (link && !demo) faceChanged(); }).catch(e => { if (n && link && e.why !== 'efface') setTimeout(retry, 20_000, n - 1); }); setTimeout(retry, 0, 20); }
function launch() { // groupe ouvert depuis une sortie prévue
  if (!starting) return; const o = starting, d = toMeet(o); starting = null; if (demo) return;
  const code = state.code, here = () => link && !solo && state?.code === code, open = n => ask('outings', { id: o.id, what: 'start', code }).then(r => {
    if (!here()) return;
    if (r.code && r.code !== code) { link.leave(); quit(); $('code').value = r.code; return void enter('join'); } // quelqu'un l'a ouvert juste avant : on le rejoint
    say('Groupe ouvert', 'back', 'tes amis peuvent le rejoindre depuis la sortie');
  }).catch(e => { if (!here()) return; if (n && e.why !== 'sortie' && e.why !== 'retire') return void setTimeout(open, 5000, n - 1); say('Envoie le code à tes amis', 'info', 'la sortie n’a pas pu être mise à jour'); });
  if (d) link.send(d); open(2);
}

let socialized = false;
function faceChanged() { if (!state) return; if (!demo) link?.send({ t: 'face', key: S.key ?? undefined, skin: S.me.skin }); map?.fresh(state.me); $('strip').replaceChildren(); $('list').replaceChildren(); paint(); }
let starting = null; // sortie prévue dont on lance le convoi
let brain = false; // le serveur a-t-il une IA branchée ?
// 404 : page d'essai sans serveur, donc démo. Autre échec : le serveur existe mais ne répond pas.
const probe = () => fetch('api/health', { cache: 'no-store' }).then(r => r.ok ? r.json() : { down: r.status !== 404 }).catch(() => ({ down: true })).then(h => {
  server = h?.app === 'convoi' || (server && !!h?.down); down = !!h?.down; brain = !!h?.ia; setTimeout(() => moving(h?.home, link && !solo), 1500); if (server && !down) store('serveur', '1');
  if (!down) $('home').classList.remove('boot');
  $('try').hidden = !server && !down; if (server) installable();
  if (!h?.down && !socialized) { socialized = true; social({ trips: paintOutings, changed: faceChanged, synced: faceChanged, group: t => demo ? (groupLine({ id: Math.random(), text: t, at: Date.now() }, true), true) : link?.send({ t: 'chat', text: t }), flag: openFlag, chat: paintChat }, !server); outings({ places, name: n => { $('name').value ||= n; rename(n); }, join: code => { if (link && !solo) return say('Termine d’abord ce trajet', 'info'); for (const d of document.querySelectorAll('dialog[open]')) d.close(); $('code').value = code; enter('join'); }, create: async o => { if (link && !solo) return say('Termine d’abord ce trajet', 'info'); for (const d of document.querySelectorAll('dialog[open]')) d.close(); $('name').value ||= S.me.name; starting = o; await enter('create'); if (!link || solo) { starting = null; if (solo && link && $('err').textContent) show('convoi'); } }, // rien ne s'est ouvert : la sortie est oubliée, sinon le prochain groupe s'y rattacherait
    grouped: () => !!link && !solo, rolling: () => !!here && Date.now() - here.at < 15_000 && here.speed > 2.8, go: a => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); if (link) return void travel(a); carry = a; startSolo(); } }); invited(); if (link && (S.key || S.me.name)) attach(); }
  $('mode').textContent = down ? '' : server ? "En groupe, tes amis voient ta position jusqu'à ce que tu termines le trajet ou que tu fermes l'application. Garde l'écran allumé, et au volant laisse un passager s'en servir. Ton prénom, ton personnage et tes kilomètres apparaissent au classement ; tu peux l'éviter dans ton profil." : "Version d'essai : tes amis et ta position sont simulés entre Nice et Monaco.";
});
let resumed = false;
function resumeOnce() { // une seule fois, dès que le serveur répond
  if (resumed || down || link) return; resumed = true; hash = outingLink() ? '' : clean(location.hash.slice(1));
  let old; try { old = JSON.parse(sessionStorage.getItem('groupe')); } catch {}
  const resume = server && old?.code && (hash.length !== CODE || hash === old.code), opened = load('ouvert', '');
  recover(resume ? old.code : null);
  let last = kept('dernier'), alone = kept('seul');
  if (last?.code && last.code !== opened) { alone ??= last; last = null; try { localStorage.setItem('seul', JSON.stringify(alone)); localStorage.removeItem('dernier'); } catch {} } // rangé par une version d'avant
  if (!resume && server && hash.length !== CODE) {
    const recent = (x, h) => x?.code && Date.now() - x.at < h * 3600_000, mineAgain = recent(alone, 2);
    if (recent(last, 12)) { const back = () => { $('rejoin').hidden = true; if (link && !solo) return; if (link) dropSolo(); solo = false; go('join', last.code, whoami(), last.token); }; const c = pledge(last.token); if ((c?.on || c?.sent) && Date.now() - c.at < OLD) return back(); /* un appel à l'aide en attente : on y retourne sans demander */ $('rejoin').hidden = false; $('rejoin').onclick = back; if (!mineAgain) word = () => { say('Ton groupe est peut-être encore ouvert', 'info', '', ''); act('Y revenir', back); }; }
    if (mineAgain) { solo = true; return void go('join', alone.code, whoami(), alone.token); }
    return startSolo();
  }
  if (resume) solo = old.code !== opened;
  if (resume) go('join', old.code, { name: old.name, car: old.car, color: old.color, skin: S.me.skin, ...(S.key && { key: S.key }) }, old.token); // page rechargée en route
}
// Déjà venu : on ouvre la carte tout de suite, sans attendre que le serveur gratuit se réveille.
if (load('serveur', '') === '1' && !outingLink() && clean(location.hash.slice(1)).length !== CODE) Promise.resolve().then(() => { server = true; resumeOnce(); });
let ready = probe().then(() => { resumeOnce(); countTrips(); if (down) retry(); });
if (!outingLink() && clean(location.hash.slice(1)).length === CODE) invited(); // sans attendre que le serveur se réveille
// Le serveur gratuit peut mettre une minute à se réveiller : on réessaie tout seul.
const WAITING = 'Connexion au serveur…';
function retry() { if (!$('err').textContent) $('err').textContent = WAITING; setTimeout(() => { if (link && socialized) return; ready = probe().then(() => { if (down) return retry(); if ($('err').textContent === WAITING) $('err').textContent = ''; resumeOnce(); }); }, 2500); }

$('start').addEventListener('submit', e => { e.preventDefault(); if (document.activeElement === $('name') && !$('code').value) return $('name').blur(); enter('join'); });
$('create').addEventListener('click', () => { unlock(); enter('create'); });
$('try').addEventListener('click', () => enter('create', true));

// Le navigateur n'autorise le son et la voix qu'après un appui, y compris après un rechargement en route.
// Sur iPhone c'est le relâchement du doigt qui compte, et la voix se débloque à part.
let voiced = false;
function unlock() {
  try { if (!sound) { audioMode('playback'); sound = new AudioContext(); } if (sound.state !== 'running') sound.resume(); } catch {}
  talk ??= sound && new Talk(sound, b => { if (listen?.push(unfold(b), false, gpsTalks()).length) voicedAt = performance.now(); if (talkers.includes(state?.me)) link?.sound(link.light ? lighter(b) : b); });
  if (sound && !aloud) { aloud = new Voice(sound); mix(); loadVoice(); }
  if (voiced) return;
  try { const u = new SpeechSynthesisUtterance('ok'); u.volume = 0; u.lang = 'fr-FR'; u.onstart = () => { voiced = true; }; speechSynthesis.speak(u); } catch {}
}
for (const ev of ['pointerup', 'keyup']) addEventListener(ev, unlock);
// La voix pèse 3 Mo : seulement en groupe ou avec une destination. Après un échec, un essai par minute.
// La première carte passe avant : la voix attend qu'elle soit dessinée, huit secondes au plus (d'ici là, celle du téléphone).
let voiceAt = -1e9, roomy = false;
function mapFirst(m) { const go = () => { if (!roomy) { roomy = true; loadVoice(); } }; m.once('idle', go); setTimeout(go, 8000); }
function loadVoice() {
  if (!aloud || !link || !roomy || load('voix', 'tout') === 'muet' || (solo && !state?.dest) || (aloud.failed && performance.now() - voiceAt < 60_000)) return;
  voiceAt = performance.now(); aloud.load(timbre());
}
let grain = 0; const lighter = b => { const p = pack(unfold(b), grain); grain = p.i; return p.bytes; }; // talkie : moitié moins de données
// Sans cela, le bouton silencieux de l'iPhone coupe aussi le talkie et les alertes.
function audioMode(type) { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch {} }

async function enter(what, simulate) {
  if (link && solo && what === 'create') return openGroup();
  await ready;
  if (down && !simulate) { await (ready = probe()); if (down) { $('err').textContent = 'Le serveur ne répond pas. Vérifie ta connexion et réessaie.'; return; } if (!link) resumeOnce(); }
  if (link && !solo) return;
  const name = $('name').value.trim() || (simulate ? '' : S.me.name ?? ''), code = clean($('code').value);
  $('err').textContent = ''; if (name) $('name').value = name;
  if (solo && link && (!name || code.length !== CODE)) show('convoi');
  if (!name && !simulate) { $('err').textContent = "Écris ton prénom pour que tes amis te reconnaissent."; return $('name').focus(); }
  if (what === 'join' && code.length !== CODE) { $('err').textContent = 'Le code fait huit caractères.'; return $('code').focus(); }
  // Le code est vérifié avant de quitter la carte et de demander la position. « Fermé » : c'est l'entrée qui tranche, certains y ont droit.
  const mineToo = what === 'join' && tokenOf(code), guest = what === 'join' && invitedNow();
  if (what === 'join' && !simulate && server && !mineToo) { const a = await look(code); if (link && !solo) return; if (a?.why && a.why !== 'closed') return code === hash && !link ? deadInvite(a.why, code) : (solo && link && show('convoi'), $('err').textContent = deadText(a.why)); }
  if (guest) accept(); else if (!simulate && server && !(await consent())) return void (starting = null);
  if (link && !solo) return;
  store('prenom', name); if (name) rename(name);
  // Le compte sert aux kilomètres et aux amis ; s'il ne répond pas, on part quand même.
  if (!simulate && server) await Promise.race([ensure().catch(() => {}), new Promise(r => setTimeout(r, 2500))]);
  if (link) { if (!solo) return; carry = state?.dest ?? carry; dropSolo(); } // un code faux nous ramènera ici, avec la destination
  solo = false; $('rejoin').hidden = true; if (!simulate && server) attach();
  go(what, code, { name: name || 'Toi', ...mine, skin: S.me.skin, ...(!simulate && S.key && { key: S.key }) }, what === 'join' ? tokenOf(code) : null, simulate || !server); // même groupe : on reprend sa place au lieu d'y entrer en double
}
async function go(what, code, who, token, simulate = false) {
  if (link) return;
  if (!simulate && !agreed()) { if (!await consent()) { if (!link) { solo = false; starting = null; $('home').classList.remove('boot'); settle(); } return; } if (link) return; }
  demo = simulate;
  if (!demo && !(isSecureContext && navigator.geolocation)) { $('err').textContent = "La position n'est pas disponible : ouvre l'application en https."; return; }
  const on = { state: onState, event: onEvent, sound: b => hear(b), refused, fix: p => { roll(p); here = { ...p, at: Date.now() }; if (state) refresh(); else map?.update([{ id: 'moi', name: 'Toi', mine: true, car: mine.car, color: COLORS[mine.color], ...p }]); }, link: ok => { $('pill').classList.toggle('off', !ok); warn('net', ok ? '' : !here || !state ? 'Connexion perdue. Nouvel essai en cours…' : solo ? 'Hors réseau. Ton guidage continue.' : 'Hors réseau. Ton guidage continue, tes amis sont figés.'); if (!ok) { endTalk(true); setTalkers([]); } else if (party) tellParty(); }, gps: (ok, no, rough) => { if (ok) unseen = false; denied = !ok && !!no; placeAnswer(ok); warn('gps', ok || (no && unseen) ? '' : no ? (solo ? 'Position refusée' : 'Le groupe ne te voit pas') : rough > 1000 ? 'Position trop vague. Active la position exacte.' : rough ? 'Signal GPS trop faible pour te situer.' : 'Signal GPS introuvable pour le moment.'); } };
  denied = unseen = framed = renewed = false; looked = null; lately.clear(); lostCalls.clear(); closeInvite();
  rear.clear(); rearNow = null; status = new Map(); known = new Set(); told = new Set(); helped = new Set(); joined = arrived = there = false; warns = {}; warn(); path = own = facing = here = base = before = null; astray = new Map(); queued = roamed = 0; lit = false; seeking = 0; podiumList = []; trip = null; goal = null; strayed = 0; groupReset(); setTalkers([]); leaveParty(true); show('carte');
  respectReset(); link = {};
  try {
    link = demo ? new Demo(on, await fetch('data/route.json').then(r => r.json())) : new Live(on); link.alone = solo;
    $('home').hidden = true; $('drive').hidden = false; history.pushState(null, '', location.href); wheel = Date.now();
    map = new CarMap($('map'), { demo, onFree: paintView, prefs: mapPrefs() }); mapFirst(map.map); daylight();
  } catch (e) { console.error(e); quit("La carte n'a pas pu s'ouvrir sur cet appareil."); return; }
  $('online').textContent = $('sum').firstChild.textContent = 'Connexion…'; $('codeTop').textContent = $('bigcode').textContent = $('clock').textContent = $('sum').lastChild.textContent = ''; $('strip').replaceChildren();
  paintView();
  $('drop').hidden = !demo; label();
  $('credit').innerHTML = (demo ? `Démo accélérée ×${SPEEDUP}. ` : '') + '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' + (demo ? ', <a href="https://overturemaps.org" target="_blank" rel="noopener">Overture Maps</a>' : ', <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>, OSRM, <a href="https://geoservices.ign.fr" target="_blank" rel="noopener">IGN</a>, BAN');
  settle(); asked = what; const l = link; setTimeout(() => { if (link === l && !state) warn('net', 'Connexion au serveur…'); }, 4000);
  what === 'create' ? link.create(who) : link.join(code, who, token);
}
let asked = '';
function refused(why) {
  if (asked === 'join' && !solo && !state && isDead(why)) { const code = clean($('code').value); quit(); hash = code; $('code').value = code; return deadInvite(why, code); }
  const alone = why !== 'elsewhere' && !solo && (link?.urgent?.on || link?.call);
  const text = why === 'elsewhere' && solo ? 'L’application est déjà ouverte dans un autre onglet.' : REFUSED[why] ?? 'Impossible de rejoindre ce groupe.', silent = solo, had = !!state; carry = state?.dest ?? carry; quit(text);
  // Retour au GPS seul, sauf si c'est lui qui est refusé (il tournerait en boucle).
  if (server && why !== 'elsewhere' && (asked !== 'create' || had)) { word = silent ? null : () => say(text, 'info', '', ''); startSolo(); }
  if (alone) setTimeout(() => urgence('Tu n’es plus dans le groupe : tes amis ne voient pas ton appel à l’aide.'));
}
// Seul, un trajet se termine sans qu'on y pense : à l'arrivée, ou après une heure garé. Le suivant commence quand on repart.
function roll(p) { if (trip && solo && !demo && p?.lat != null && trip.parked(p, Date.now())) tidy(); trip?.add(p, Date.now()); }
function tidy() { trip.finish(); trip = new Trip({ code: state?.code, wait: true }); trip.save(); countTrips(); }
function quit(msg = '', left = false) {
  clearTimeout(later); red = 0; alerts.drop(() => true); endTalk(true); leaveParty(true); speech(null);
  if (!demo && location.hash) history.replaceState(null, '', location.pathname);
  const done = trip?.finish();
  if (choosing) pick(null);
  ears.free = false; ears.stop(); paintHands(); hideEars(); show('carte');
  map?.close(); map = link = state = trip = null;
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  $('list').replaceChildren(); for (const i of ['alert', 'sos', 'vote']) $(i).hidden = true;
  $('drive').hidden = true; $('home').hidden = false; $('home').classList.remove('boot'); settle(); $('err').textContent = msg;
  countTrips();
  if (done && left) openTrip(done, true); else if (left) $('err').textContent = 'Trajet terminé. Moins de 300 m parcourus : il n’est pas enregistré.';
  if (left) carry = null;
  if (left && server && !demo) { if (!done) word = () => say('Trajet terminé', 'info', 'moins de 300 m : il n’est pas enregistré', ''); startSolo(); }
}

/* En route */
let warns = {}, denied = false, unseen = false, framed = false; // unseen : « continuer sans ma position » ; framed : la carte a déjà montré les autres
$('warnHow').addEventListener('click', () => placeHelp({ retry: () => link?.follow?.(), skip: () => { unseen = true; warn('gps', ''); } }));
function warn(k, text) { if (k) warns[k] = text; const t = warns.net || warns.gps || ''; write($('warn').firstChild, t); $('warnHow').hidden = !!warns.net || !denied; $('warn').classList.toggle('slim', !$('warnHow').hidden); $('warn').hidden = !t; $('drive').classList.toggle('warned', !!t); }
const nameOf = id => state?.members.find(p => p.id === id)?.name ?? 'Quelqu’un';

let here = null, base = null; // ma position lue sur le téléphone, dernier état du serveur
let before = null, astray = new Map(), queued = 0, roamed = 0; // tracé précédent, qui est ailleurs, fin de l'attente d'itinéraire, depuis quand je suis hors du tracé
// Entre deux messages du serveur, ou sans réseau : l'écran suit ma position, et les amis vieillissent.
function refresh() { if (base && map && !demo) onState(fresher(base, here, Date.now()), true); }
setInterval(() => { if (base && Date.now() - base.got > 6000) refresh(); }, 1000);
// Dernier endroit connu de chacun : gardé dans ce téléphone seulement, oublié quand la personne part ou que le trajet finit.
const rear = new Rear(); let rearNow = null; // serre-file : où il est, qui est derrière lui
let looked = null, lately = new Map(), lostCalls = new Map(), renewed = false, seen = new Map();
const spot = () => demo ? spotOf(myself()) && { ...spotOf(myself()), at: Date.now() } : link?.spot ?? (here ? { lat: here.lat, lon: here.lon, at: here.at } : null);
function keepCalls(s) {
  // Serveur redémarré : il a oublié l'appel d'un ami pas encore revenu. On le garde à l'écran.
  if (renewed) { renewed = false; for (const p of base?.members ?? []) if (p.sos && p.id !== s.me) lostCalls.set(p.id, { ...p, ...(p.lat != null && { sos: { ...p.sos, lat: p.lat, lon: p.lon, ago: p.age } }), lat: undefined, lon: undefined, age: null, online: false, since: Date.now() - (spotOf(p)?.ago ?? 0) }); }
  for (const p of s.members) lostCalls.delete(p.id);
  for (const p of s.members) {
    if (p.lat != null) lately.set(p.id, { lat: p.lat, lon: p.lon, at: Date.now() - p.age });
    // Accusé de réception : ce téléphone a bien l'appel (répété si le serveur ne l'a pas vu).
    if (p.sos?.got && p.id !== s.me && !p.sos.got.includes(s.me) && Date.now() - (seen.get(p.sos.n) ?? 0) > 3000) { seen.set(p.sos.n, Date.now()); link?.send({ t: 'saw', id: p.id, n: p.sos.n }); }
  }
  for (const id of lately.keys()) if (!s.members.some(p => p.id === id) && !lostCalls.has(id)) lately.delete(id);
  return lostCalls.size ? { ...s, members: [...s.members, ...[...lostCalls.values()].map(p => ({ ...p, sos: { ...p.sos, ago: Date.now() - p.since } }))] } : s;
}
function onState(s, local) {
  if (!map) return;
  if (!local && !demo) { s = keepCalls(s); base = s; s.got = Date.now(); s = fresher(s, here, s.got); }
  const first = !state, me = s.members.find(p => p.id === s.me);
  if (!demo && !solo && state?.code !== s.code) { store('ouvert', s.code); history.replaceState(null, '', '#' + s.code); } // un rechargement revient dans ce groupe
  const old = state; state = s; respectState(s, me);
  trip ??= (!demo && Trip.resume(s.code)) || (demo || recover(s.code), new Trip({ demo, ...(solo && { wait: true }) })); // l'ancien, d'un autre groupe, est rangé avant d'être remplacé
  if (trip.d.code !== s.code) { trip.d.code = s.code; trip.save(); } trip.d.dest = s.dest?.name ?? (trip.d.wait ? null : trip.d.dest);
  trip.add((demo || first) && me && live(me) ? me : null, s.clock ?? Date.now()); // en vrai, les points viennent directement du GPS
  trip.met(s.members.filter(p => p !== me).map(p => p.name)); trip.meet(s.members.filter(p => p !== me));
  for (const p of s.members) if (!known.has(p.id)) { known.add(p.id); if (joined && p !== me) say(`${p.name} a rejoint le groupe`, 'back'); }
  joined = true; loadVoice(); closing(s);
  const apart = local || demo || s.lead !== s.me || !path ? [] : strays(astray, s.members.filter(p => !carpool(s).hidden.has(p.id)), [path, before].filter(Boolean), s.lead, Date.now()).filter(id => status.get(id) !== 'far');
  const events = (local ? [] : watch(status, s, demo ? 0 : 8000)).filter(e => !(e.id === s.me && e.type === 'back' && e.was !== 'far'));
  for (const e of events) if (e.type === 'far') trip.far(e.name);
  const gone = events.filter(e => e.type === 'far' && e.id !== s.me);
  if (gone.length > 1) say(`${gone.length} personnes ont décroché`, 'far', '', undefined, () => [...status.values()].includes('far'));
  else for (const e of events.sort((a, b) => (b.type === 'far') - (a.type === 'far'))) {
    const self = e.id === s.me;
    if (self && e.type === 'lost') continue; // déjà signalé par l'avertissement GPS
    if (e.type === 'lost' && s.members.find(p => p.id === e.id)?.vague) { say(`${e.name} : GPS imprécis`, 'info', '', ''); continue; }
    const other = e.type === 'far' && s.me === s.lead && astray.get(e.id); if (other?.told) continue; // déjà dit : une seule alerte
    if (other && Date.now() - other.from > 5000) other.told = true;
    const far = e.type !== 'far' ? '' : other?.told ? 'a pris une autre route' : s.me === s.lead ? `à ${km(e.d)} de toi` : `à ${km(e.d)} du chef de file`;
    say(e.type === 'far' ? `${self ? 'Tu as' : e.name + ' a'} décroché` : e.type === 'lost' ? `${e.name} n'envoie plus sa position` : self ? 'Tu as rattrapé le groupe' : `${e.name} est de retour`, e.type, far, undefined, ['far', 'lost'].includes(e.type) ? () => status.get(e.id) === e.type : undefined);
    if (e.type === 'far' && !self) { if (s.me === s.lead) act('On l’attend', () => waitFor(e.id)); act('Voir', () => find(e.id)); }
  }
  const pool = s.tail && carpool(s), end = pool && s.members.find(p => p.id === s.tail);
  rearNow = end ? rear.look({ ...s, path, now: Date.now(), skip: p => !!p.sos || ['far', 'lost'].includes(status.get(p.id)) || pool.rides(p) === pool.rides(end) }) : null;
  if (rearNow && !there && [s.lead, s.tail].includes(s.me)) for (const id of rearNow.late) {
    const n = nameOf(id), still = () => !!rear.seen.get(id)?.told;
    if (id === s.me) say(`Tu es derrière ${end.name}`, 'info', '', 'Tu es derrière le serre-file', still);
    else { say(`${n} est derrière ${s.tail === s.me ? 'toi' : end.name}`, 'info', '', s.tail === s.me ? undefined : `${n} est derrière le serre-file`, still); act('Voir', () => find(id)); }
  }
  for (const id of apart) { say(`${nameOf(id)} a pris une autre route`, 'info', me?.lat != null ? `à ${km(metres(me, s.members.find(p => p.id === id)))} de toi` : '', ''); act('On l’attend', () => waitFor(id)); act('Voir', () => find(id)); }
  if (!first) {
    if (s.meet && (s.meet.lat !== old.meet?.lat || s.meet.lon !== old.meet?.lon)) { arrived = false; say('Point de regroupement placé', 'info', [picked(s.meet, s), me?.lat != null && `à ${km(metres(me, s.meet))} de toi`].filter(Boolean).join(', ')); }
    if (s.dest && (s.dest.lat !== old.dest?.lat || s.dest.lon !== old.dest?.lon)) there = false, say(`Direction ${s.dest.name}`, 'info', picked(s.dest, s), performance.now() - chosen < 6000 ? '' : undefined);
    if (s.lead !== old.lead) say(s.lead === s.me ? 'Tu es le nouveau chef de file' : `${nameOf(s.lead)} est le nouveau chef de file`, 'info');
    else if ((s.tail ?? null) !== (old.tail ?? null) && [s.tail, old.tail].includes(s.me)) s.tail === s.me ? say('Tu fermes la route', 'info', 'reste en dernier') : say('Tu ne fermes plus la route', 'info', '', '');
    else if (s.helper !== old.helper && [s.helper, old.helper].includes(s.me)) s.helper === s.me ? say(`Tu es le bras droit ${of(nameOf(s.lead))}`, 'info', 'choisis où va le groupe') : say('Tu n’es plus le bras droit', 'info', '', '');
    for (const p of s.members) {
      const was = old.members.find(x => x.id === p.id)?.ride, now = p.ride; if (was === now) continue;
      if (now === s.me) say(`${p.name} est dans ta voiture`, 'info', '', ''); else if (p === me && now) say(`Tu es avec ${nameOf(now)}`, 'info', 'son téléphone dit les virages', '');
      else if (p === me) say(`Tu n’es plus avec ${old.members.find(x => x.id === was)?.name ?? 'cette voiture'}`, 'info', 'ton téléphone redit les virages'); else if (was === s.me) say(`${p.name} n’est plus avec toi`, 'info', '', '');
    }
    if (s.vote && !old.vote && s.vote.by !== s.me) { chime('info'); speech(`${nameOf(s.vote.by)} propose un arrêt : ${STOPS[s.vote.k]}`); }
  }
  for (const p of s.members) {
    if (p.sos && !helped.has(p.id)) { helped.add(p.id); if (p !== me) { for (const d of document.querySelectorAll('dialog[open]')) d.close(); chime('far'); try { navigator.vibrate?.([400, 150, 400, 150, 400]); } catch {} speech(`${p.name} a besoin d'aide`, true); lastWord = performance.now(); } else if (!first) { red = 0; alerts.drop(i => i.type !== 'danger'); } } else if (!p.sos) helped.delete(p.id);
    if (p === me && p.sos && !first) for (const id of p.sos.coming ?? []) if (!old.members.find(q => q.id === s.me)?.sos?.coming?.includes(id)) speech(`${nameOf(id)} arrive`, true);
  }
  if (me && live(me)) {
    for (const h of s.hazards ?? []) {
      if (told.has(h.id) || !HAZARDS[h.k] || quiet().includes(h.k)) continue;
      if (h.by === s.me || (h.r && performance.now() - warned < 4000)) { told.add(h.id); continue; }
      const d = ahead(me, h);
      if (d != null) { told.add(h.id); const at = d => (h.r ? 'zone de prudence, ralentis' : d < 50 ? 'ici' : `à ${km(d)}`); say(HAZARDS[h.k][1], 'danger', at(d), undefined, () => { const m = myself(), d = state?.hazards?.some(x => x.id === h.id) && m?.lat != null ? ahead(m, h) : null; return d != null && at(d); }); } else if (!told.has('n' + h.id)) { told.add('n' + h.id); say(`${nameOf(h.by)} signale ${HAZARDS[h.k][2]}`, 'info'); }
    }
    if (s.meet && !arrived && metres(me, s.meet) < 150) { arrived = true; say('Tu es au point de regroupement', 'back'); }
    // Arrivé : près du but, et plus de route à faire (la rue d'à côté peut demander un détour).
    const gap = s.dest && !demo ? metres(me, s.dest) : null, road = gap != null && path ? remaining(own?.goal ? own : path, me) : null;
    if (there && gap > 300) there = false;
    if (gap != null && !there && gap < 150 && ((!road && s.noRoute) || gap < 40 || (road?.off < 60 && road.left - road.off < 60))) { there = true; if (solo) trip.arrive(s.dest); say('Tu es arrivé', 'back', s.dest.name); if (s.members.length > 1) act('Remercier mes amis', openPodium); }
    // Seul et arrivé depuis trois minutes (ou reparti ailleurs) : le trajet est rangé et la destination retirée.
    const k = solo && !demo && trip.d.mark, still = k && s.dest?.lat === k.lat && s.dest.lon === k.lon;
    if (k && still && gap > 300 && Date.now() - k.at < 180_000) delete trip.d.mark; // passé tout près, sans s'arrêter
    else if (k && (!still || Date.now() - k.at > 180_000) && link.ws?.readyState === 1) { tidy(); if (still) link.send({ t: 'dest' }); }
  }
  const pin = (id, p, ic, cls, label, tap) => ({ id, lat: p.lat, lon: p.lon, r: p.r, icon: ic, cls, label, tap });
  map.marks([
    ...(s.dest ? [pin('dest' + s.dest.lat + s.dest.lon, s.dest, 'but', 'goal', s.dest.name, () => show('lieux'))] : []), ...(s.meet ? [pin('meet', s.meet, 'drapeau', 'meet', 'Point de regroupement', () => show('convoi'))] : []),
    ...(s.hazards ?? []).filter(h => HAZARDS[h.k]).map(h => pin(h.id, h, h.k, 'danger', HAZARDS[h.k][0], () => askClear(h))),
    ...s.members.filter(p => p.sos && spotOf(p)).map(p => pin('sos' + p.id, spotOf(p), 'sos', 'help', `${p.name} a besoin d'aide`, () => map.look(spotOf(p)))),
    ...(looked && lately.has(looked) && !live(s.members.find(p => p.id === looked) ?? {}) ? [pin('last' + looked, lately.get(looked), 'but', 'last', `Dernier endroit connu de ${nameOf(looked)}`, () => openPerson(looked))] : []),
  ]);
  if (denied && !framed && s.members.some(p => p !== me && p.lat != null)) { framed = true; map.show('all'); paintView(); } // sans ma position, montrer au moins les autres
  if (me?.heading != null && me.speed > 2) facing = me.heading;
  if (me?.lat != null && !lit) { lit = true; daylight(); }
  cars(s);
  clearTimeout(later);
  const draw = () => { pinged = performance.now(); if (state) paint(); };
  first || performance.now() - pinged > 450 ? draw() : later = setTimeout(draw, 450);
  if (first && !demo && S.key && S.account && me && me.uid !== S.account.code) faceChanged(); // compte arrivé pendant l'entrée
  if (first) launch();
  if (first && want) { const k = want; want = null; if (k === 'groupe') solo && show('convoi'); else if (lieux[k] && Object.hasOwn(SLOTS, k)) { if (travel(lieux[k])) carry = null; } else if (Object.hasOwn(SLOTS, k)) { show('lieux'); slot(k); } }
  if (first) { if (carry && solo && !s.dest) link.send({ t: 'dest', lat: carry.lat, lon: carry.lon, name: carry.name }); carry = null; }
  if (first && s.members.length === 1 && !solo) { show('convoi'); showQr(true); }
  if (first && word) { const w = word; word = null; w(); }
  paintReady(s); homeward(me); callParty(s); paintParty();
  // Seul, on n'écoute que si le micro est déjà permis : pas de question au premier lancement.
  if (first && solo) navigator.permissions?.query({ name: 'microphone' }).then(p => { if (p.state === 'granted' && link && load('mainslibres', '') === '1' && Ears.ok) hands(true); }).catch(() => {});
  if (first && !solo && load('mainslibres', '') === '1' && !demo && Ears.ok) hands(true); // seulement si la personne l'a choisi : il écoute en continu
  detour(me); roam(me); guide(me); rest(me);
}
let lit = false; // couleurs de jour ou de nuit calées sur la vraie position
const of = n => (/^[aeiouyhœ]/i.test(n.normalize('NFD')) ? 'd’' : 'de ') + n;
const plus = (pool, p) => (pool.more.has(p.id) ? ` +${pool.more.get(p.id)}` : ''); // « Ana +2 »
// Passager d'une voiture suivie : le téléphone du conducteur guide, celui-ci se tait et ne demande pas de route à lui.
const seated = () => { const d = myself()?.ride; return !!d && live(state.members.find(p => p.id === d) ?? {}); };
let facing = null; // dernier sens de marche connu : à l'arrêt, le GPS n'en donne plus
function cars(s) {
  const me = s.members.find(p => p.id === s.me);
  const pool = carpool(s);
  map.update(s.members.filter(p => !pool.hidden.has(p.id)).map(p => ({ ...(p === me && live(p) ? onRoad(own ?? path, demo ? p : { ...p, heading: facing }) : p), mine: p === me, face: () => dot(p).firstChild, color: colorOf(p), status: p !== me && p.lat != null && !live(p) ? 'lost' : status.get(p.id), tag: !live(p) && p.lat != null ? `${p.name}, ${ago(p)}` : p.name + plus(pool, p), talking: talkers.includes(p.id) || airing(p.id) })));
}
const picked = (x, s) => (x.by && x.by !== s.me && s.me === s.lead ? `choisi par ${nameOf(x.by)}` : ''); // le chef sait qui a décidé
function onEvent(m) {
  if (!map || heed(m)) return;
  if (m.t === 'route') { if (!m.route && m.same && path && state?.dest?.lat === m.same.lat && state.dest.lon === m.same.lon) return; // serveur redémarré : même destination, on garde le tracé
    if (!sameWay(path, m.route)) newPath(m.route); }
  else if (m.t === 'mine') m.to === 'dest' ? goalRoute(m.route) : ownRoute(m.route);
  else if (m.t === 'queue') { queued = Date.now() + m.s * 1000; say('Beaucoup de demandes', 'info', `ton itinéraire arrive dans ${lasts(m.s * 1000)} environ`, ''); }
  else if (m.t === 'waited') { eased(); say('Le groupe t’attend', 'back', 'prends ton temps'); }
  else if (m.t === 'podium') { const thanks = newThanks(podiumList, m.list, state?.me); podiumList = m.list; if (trip) trip.d.podium = m.list.slice(0, 4).map(x => [x.name, x.k]); if ($('podium').open) paintPodium(); else if (thanks && THANKS[thanks.k]) say(`On te remercie : ${THANKS[thanks.k][0].toLowerCase()}`, 'back', '', ''); }
  else if (m.t === 'gathered') { const late = m.late.map(nameOf); late.length ? say(`Pas encore prêt : ${late.join(', ')}`, 'info') : say('Tout le monde est prêt', 'back', 'bonne route !'); }
  else if (m.t === 'said' && QUICK[m.k]) say(QUICK[m.k], 'info', nameOf(m.id), `${nameOf(m.id)} : ${QUICK[m.k]}`), ['ok', 'merci'].includes(m.k) || (m.k === 'attendez' && state?.lead === state?.me && !demo ? act('On l’attend', () => waitFor(m.id)) : act('Répondre OK', () => post({ t: 'say', k: 'ok' })));
  else if (m.t === 'chats') groupReset(m.list, link.id);
  else if (m.t === 'chat') { const mine = m.by === state?.me; if (!groupLine(m, mine) && !mine) say(m.name, 'info', m.text, `${m.name} a envoyé un message`); }
  else if (m.t === 'back') renewed = true;
  else if (m.t === 'sosoff') { say(`${m.name} a arrêté ton appel à l’aide`, 'info', '', ''); act('Rappeler', callHelp); paint(); }
  else if (m.t === 'sosleft') say(`${m.name} a quitté le groupe, son appel est terminé`, 'info', '', '');
  else if (m.t === 'voted') say(m.ok ? `Arrêt ${STOPS[m.k]} validé` : `Pas d'arrêt ${STOPS[m.k]}`, m.ok ? 'back' : 'info', `${m.yes} oui, ${m.no} non`);
  else if (m.t === 'talk') {
    const on = m.on.map(x => x[0]);
    if (pressing && talkers.includes(state?.me) && !on.includes(state?.me) && !demo) { endTalk(true); say('Parole rendue', 'info', 'Appuie à nouveau pour continuer', ''); }
    slots = new Map(m.on.map(([id, n]) => [n, id])); setTalkers(on);
  } else if (m.t === 'voting') say('Un vote est déjà en cours', 'info');
  else if (m.t === 'stayed') solo || say('On continue', 'back', 'le groupe reste ouvert', '');
  else if (m.t === 'busy' && m.why === 'muet') { endTalk(true); say('On ne t’entend pas', 'info', 'vérifie ton micro et réessaie dans un instant', ''); }
  else if (m.t === 'busy') { endTalk(); say(PHRASES.plein.slice(0, -1), 'info', '', PHRASES.plein); }
  else if (m.t === 'demoReply') { setTalkers([m.id]); speech('Bien reçu, on te suit !', true); setTimeout(() => setTalkers([]), 2500); }
}
// Arrivée : part de route restante x durée totale prévue.
const eta = p => { if (!path?.len || !state?.dest || p?.lat == null) return null; const w = own?.goal && p.id === state.me ? own : path, r = remaining(w, p); return { ...r, at: Date.now() + r.left / w.len * w.seconds * 1000 }; };
const hour = t => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const lasts = ms => { const m = Math.max(1, Math.round(ms / 60_000)); return m < 60 ? `${m} min` : `${m / 60 | 0} h ${String(m % 60).padStart(2, '0')}`; };
// Prochain virage : annoncé une première fois à l'avance, puis juste avant.
function guide(me) {
  const road = own ?? path, on = road?.steps?.length && me?.lat != null && live(me) ? remaining(road, me) : null, at = on?.at;
  const s = on && on.off < 120 && !there ? road.steps.find(x => x.at > at - 5) : null;
  corner = s; $('turn').hidden = !s; if (map) map.near = !!s && s.at - at < 250; bend = s ? (s.at - at) / Math.max(8, me.speed ?? 0) : Infinity; if (!s) return;
  const d = Math.max(0, s.at - at), v = me.speed ?? 0, key = 'v-' + s.k;
  if ($('turnIcon').dataset.k !== s.k) { $('turnIcon').dataset.k = s.k; $('turnIcon').replaceChildren(icon(s.k[0] === 'r' ? 'v-r' : key)); }
  write($('turnFar'), d < 30 ? 'Maintenant' : km(d)); write($('turnName'), s.k[0] === 'r' ? `Sortie ${s.k[1]}${s.name ? ', ' + s.name : ''}` : s.k === 'fin' ? own && !own.goal ? 'Le groupe' : state.dest?.name ?? '' : s.name);
  const early = Math.max(200, Math.min(1500, v * 24)), soon = Math.max(35, v * 6), dir = (PHRASES[key] ?? '').slice(0, -1);
  write($('turnDir'), dir + ', '); write($('turnSay'), [dir, $('turnName').textContent].filter(Boolean).join(', ')); // la direction n'était qu'un dessin
  $('turn').classList.toggle('soon', d < soon);
  if (v < 1.5) return;
  if (seated()) return;
  if (d < soon && s.told < 2) { s.told = 2; speech(PHRASES[key], 'turn'); }
  else if (d < early && d > soon * 1.8 && s.told < 1) { s.told = 1; speech(...turnWords(d, key)); }
}
const turnWords = (d, key, how = 'turn') => [`À ${km(d)}, ${PHRASES[key]}`, how, [...script(`x est à ${km(Math.max(10, d))} de toi`).slice(1).map(k => 'a' + k.slice(1)), key]];
let corner = null; // prochain virage affiché
// « Répète » : la distance est recalculée, jamais rejouée. Rend le texte dit, ou rien.
function repeat(turnOnly) {
  const ill = !turnOnly && state?.members.find(p => p.sos && p.id !== state.me); if (ill) { const t = `${ill.name} a besoin d'aide`; speech(t, true); return t; }
  const age = turnOnly || !lastSaid ? Infinity : performance.now() - lastSaid.at, old = age < 60_000 ? lastSaid.words() : null;
  if (old && (age < 15_000 || !corner)) { speech(old, true); return old; }
  const road = own ?? path, me = myself(); if (!corner || !road || me?.lat == null) return '';
  const d = Math.max(0, corner.at - remaining(road, me).at), key = 'v-' + corner.k;
  if (d < 30) { speech(PHRASES[key], true); return PHRASES[key]; }
  const w = turnWords(d, key, true); speech(...w); return w[0];
}
$('turn').addEventListener('click', () => repeat(true));
$('turn').addEventListener('keydown', e => { if (['Enter', ' '].includes(e.key)) { e.preventDefault(); repeat(true); } });
let bend = Infinity; // secondes avant le prochain virage
// Vrai si un son en plus gênerait : virage proche, voix du GPS, alerte rouge ou danger, appel à l'aide.
function roadBusy() { return bend < 15 || performance.now() < red || IMPORTANT.includes(alerts.now?.type) || !!state?.members.some(p => p.sos) || speechSynthesis.speaking || aloud?.until > sound?.currentTime; }
// Nouveau tracé du groupe. L'ancien sert encore à ceux qui sont derrière le chef, et à ne pas les croire perdus.
function newPath(r) {
  const old = path, me = myself(); path = r ? way(r) : null; roamed = 0; queued = 0;
  before = path && old && metres(old.pts.at(-1), path.pts.at(-1)) < 400 ? old : null;
  if (own?.goal && (!before || remaining(path, me ?? own.pts[0]).off < 60)) own = null; // autre destination, ou déjà sur le nouveau tracé
  if (!own && !demo && before && state?.lead !== state?.me && keeps(before, path, me)) { own = before; own.goal = true; }
  map.route((own ?? path)?.line); if (state) { paint(); cars(state); }
}
// Suiveur sorti de tous les tracés : son propre itinéraire vers la même destination, sans rien demander au chef.
function goalRoute(r) {
  if (!r || (own && !own.goal) || !path || !state?.dest || there || metres(state.dest, { lon: r.line.at(-1)[0], lat: r.line.at(-1)[1] }) > 3000) return;
  const me = myself(); if (me?.lat != null && (remaining(path, me).off < 60 || (own && remaining(own, me).off < 60))) return; // revenu entre-temps
  own = way(r); own.goal = true; map.route(own.line); say('Nouvel itinéraire', 'info', '', PHRASES.detour);
}
function roam(me) {
  if (demo || there || seated() || !path || me?.lat == null || !live(me) || state.lead === me.id || (own && !own.goal) || seeking) return void (roamed = 0);
  const off = remaining(path, me).off;
  if (own && off < 40) letGo(); // l'ancien tracé rejoint le nouveau
  if (Math.min(off, own ? remaining(own, me).off : Infinity) < 150) return void (roamed = 0);
  // Un peu plus patient que le chef : s'il a pris la même route, son nouveau tracé suffit.
  if (roamed < 0) { if (Date.now() + roamed > 45_000 && me.speed > 4 && Date.now() > queued) roamed = Date.now() - 20_000; }
  else if (Math.min(off, own ? remaining(own, me).off : Infinity) > 250 && me.speed > 4) { roamed ||= Date.now(); if (Date.now() - roamed >= 20_000 && link.send({ t: 'rejoin', to: 'dest' })) roamed = -Date.now(); }
}
// Le chef dit à une seule personne qu'on l'attend.
function waitFor(id) { if (post({ t: 'wait', id })) eased(), say('Envoyé', 'back', `à ${nameOf(id)} : on t’attend`, ''); }
let hailed = 0;
$('waitMe').addEventListener('click', () => { if (performance.now() - hailed < 8000) return say('Déjà envoyé au groupe', 'info', '', ''); if (post({ t: 'say', k: 'attendez' })) { hailed = performance.now(); red = 0; say('Envoyé au groupe', 'back', QUICK.attendez, ''); } });
/* Me ramener au groupe : un itinéraire pour moi seul, qui s'efface dès que j'ai rejoint les autres. */
let own = null, seeking = 0; // seeking : heure de la dernière demande, 0 si je ne demande rien
function ownRoute(r) {
  if (!seeking) return;
  if (!r) { if (!own || own.goal) { seeking = 0; say('Itinéraire introuvable', 'info', 'réessaie dans un moment'); } return homeward(myself()); }
  const fresh = !own || own.goal; own = way(r); map.route(r.line); if (fresh) { show('carte'); say('Je te ramène au groupe', 'back', `${km(own.len)} à faire`); }
  homeward(myself());
}
function letGo() { own = null; seeking = 0; if (map) map.route(path?.line); }
function homeward(me) {
  const lead = state?.members.find(p => p.id === state.lead), b = $('backHome');
  if (demo || !me || !lead || lead === me || seated() || me.lat == null) { if (own && !(own.goal && lead && lead !== me)) letGo(); return void (b.hidden = true); }
  const gap = lead.lat != null ? metres(me, lead) : null, off = path ? remaining(path, me).off : null;
  if (own && !own.goal && ((gap != null && gap < 300) || (off != null && off < 50 && Date.now() - seeking > 15_000 && remaining(own, me).off > 40))) { letGo(); say('Tu as retrouvé le groupe', 'back'); }
  // Le groupe avance : on refait le calcul de temps en temps, ou si je quitte la route proposée.
  if (own && !own.goal && Date.now() - seeking > (remaining(own, me).off > 150 ? 25_000 : 75_000)) { seeking = Date.now(); link.send({ t: 'rejoin' }); }
  const lost = status.get(me.id) === 'far' || (!own?.goal && off != null && off > 300 && (gap == null || gap > 500));
  b.hidden = !seeking && !lost; if (!b.hidden) write(b.lastChild, own && !own.goal ? 'Arrêter le retour au groupe' : seeking ? 'Je cherche la route…' : 'Me ramener au groupe');
}
$('backHome').addEventListener('click', () => {
  if (own && !own.goal) { letGo(); return homeward(myself()); }
  if (seeking) return; if (post({ t: 'rejoin' })) { seeking = Date.now(); homeward(myself()); const at = seeking, late = () => { if (seeking === at && (!own || own.goal)) { if (Date.now() < queued + 10_000) return void setTimeout(late, 15_000); seeking = 0; if (state) { say('Pas de réponse', 'info', 'réessaie dans un moment'); homeward(myself()); } } }; setTimeout(late, 15_000); }
});

/* Tout le monde est prêt ? */
function paintReady(s) {
  const r = s.ready; $('ready').hidden = !r; $('readyAsk').hidden = !able(s) || s.members.length < 2; if (!r) return;
  const mine = r.ok.includes(s.me), n = s.members.filter(p => p.online !== false).length; $('readyYes').hidden = mine; write($('ready').children[1], `${r.ok.length} sur ${n}`);
  const key = r.ok.join() + s.members.map(p => p.id).join(), ul = $('ready').querySelector('ul');
  if (ul.dataset.k !== key) { ul.dataset.k = key; ul.replaceChildren(...s.members.map(p => { const li = el('li', r.ok.includes(p.id) ? 'ok' : ''); li.append(dot(p)); li.title = p.name; return li; })); }
}
$('readyAsk').addEventListener('click', () => { if (demo) return demoReady(); if (post({ t: 'ready', ask: true })) show('carte'); });
$('sum').addEventListener('click', () => { const far = state?.members.filter(p => p.id !== state.me && status.get(p.id) === 'far') ?? []; far.length ? find(far[0].id) : show('convoi'); });
$('inviteNow').addEventListener('click', () => { show('convoi'); $('invite').click(); });
$('readyYes').addEventListener('click', () => post({ t: 'ready' }));
function demoReady() { show('carte'); const l = state.members, r = { ok: [state.me] }; paintReady({ ...state, ready: r }); let i = 1; const go = setInterval(() => { if (!state || i >= l.length) { clearInterval(go); if (state) { $('ready').hidden = true; say('Tout le monde est prêt', 'back', 'bonne route !'); } return; } r.ok.push(l.filter(p => p.id !== state.me)[i++ - 1]?.id); paintReady({ ...state, ready: r }); }, 900); }

/* Podium : à la fin, chacun remercie un ami. Aucun prix de vitesse ni de distance. */
const THANKS = { copilote: ['Super copilote', 'copilote'], guide: ['Meilleur guide', 'carte'], ambiance: ['Roi de l’ambiance', 'parler'], pause: ['As de la pause', 'cafe'] };
let podiumList = [], thanked = null;
function paintPodium() {
  const by = new Map(); for (const x of podiumList) { const e = by.get(x.id) ?? { ...x, n: 0, titles: [] }; e.n += x.n; e.titles.push(THANKS[x.k][0]); by.set(x.id, e); }
  const top = [...by.values()].sort((a, b) => b.n - a.n).slice(0, 3), place = [top[1], top[0], top[2]];
  $('steps').replaceChildren(...place.map((x, i) => { const d = el('div', 'step s' + [2, 1, 3][i]); if (x) { const p = state?.members.find(p => p.id === x.id) ?? x; d.append(dot(p), el('b', '', x.name), el('small', '', x.titles.join(', '))); } d.append(el('i', '', [2, 1, 3][i])); return d; }));
  $('steps').hidden = !top.length;
  const l = (state?.members ?? []).filter(p => p.id !== state.me); if (!l.some(p => p.id === thanked)) thanked = l[0]?.id;
  $('podT').textContent = top.length || !l.length ? 'Bien roulé !' : 'Qui mérite un merci ?';
  $('thankTitle').textContent = l.length ? 'Dis merci à un ami' : 'Personne d’autre dans le groupe';
  $('thankWho').replaceChildren(...l.map(p => { const b = button([dot(p), el('span', '', p.name)], () => { thanked = p.id; paintPodium(); }); b.setAttribute('aria-pressed', p.id === thanked); return b; }));
  $('thankWhat').hidden = !l.length;
}
$('thankWhat').append(...Object.entries(THANKS).map(([k, [t, i]]) => button([solid(i), t], () => {
  const p = state?.members.find(p => p.id === thanked); if (!p) return;
  if (demo) podiumList = [...podiumList.filter(x => x.k !== k), { k, id: p.id, name: p.name, skin: p.skin, n: 1 }]; else if (!link?.send({ t: 'thank', k, id: p.id })) return write($('thankNote'), 'Pas de réseau, rien n’est parti.');
  if (demo) paintPodium(); write($('thankNote'), `${p.name} reçoit : ${t}.`);
})));
function openPodium() { write($('thankNote'), ''); paintPodium(); $('podium').showModal(); }
$('podiumOpen').addEventListener('click', openPodium);
// En partant : on a déjà quitté le groupe, et la ligne reste ouverte une minute pour un merci. Un merci par ami et par titre.
let parting = null;
function farewell(ws, crew) {
  if (document.querySelector('dialog[open]:not(#recap)')) return ws.close();
  let to = crew[0]; parting = ws; write($('byeNote'), ''); $('byeEnd').textContent = 'Passer';
  $('byeWho').replaceChildren(...crew.map(p => { const b = button([dot(p), el('span', '', p.name)], () => { to = p; for (const x of $('byeWho').children) x.setAttribute('aria-pressed', x === b); }); b.setAttribute('aria-pressed', p === to); return b; }));
  $('byeWhat').replaceChildren(...Object.entries(THANKS).map(([k, [t, i]]) => button([solid(i), t], () => {
    if (ws.readyState !== 1) return write($('byeNote'), 'Le groupe est fermé, le merci n’est pas parti.');
    ws.send(JSON.stringify({ t: 'thank', k, id: to.id })); write($('byeNote'), `${to.name} reçoit : ${t}.`); $('byeEnd').textContent = 'Terminé';
  })));
  $('bye').showModal();
}
$('byeEnd').addEventListener('click', () => $('bye').close());
$('bye').addEventListener('close', () => { parting?.close(); parting = null; });

// Deux heures de conduite sans arrêt de dix minutes : on propose une pause.
let wheel = Date.now(), slow = 0;
function rest(me) {
  const now = Date.now(); if (demo || !me) return;
  if ((me.speed ?? 0) > 2) slow = 0; else { slow ||= now; if (now - slow > 600_000) wheel = now; }
  if (now - wheel > 7_200_000 && performance.now() > red) { wheel = now; say('Deux heures de route', 'info', 'On fait une pause ?', PHRASES['dit-pause']); if (!solo) act('Proposer un arrêt', () => $('messages').showModal()); }
}
// Ajoute un gros bouton à l'annonce affichée.
// Ajoute un bouton à la dernière annonce, même si elle attend son tour.
function act(label, f) { if (latest) alerts.act(latest, [label, f]); }
// Le chef a quitté la route : on demande un nouvel itinéraire, une seule fois tant qu'il n'y est pas revenu.
let strayed = 0;
function detour(me) {
  if (demo || there || !path || !me || state.lead !== me.id) return;
  const off = remaining(path, me).off;
  if (off < 150) strayed = 0;
  else if (strayed < 0) { if (off > 250 && Date.now() + strayed > 45_000) { strayed = -Date.now(); link.send({ t: 'reroute' }); } } // pas encore de nouvel itinéraire : on redemande sans le redire
  else if (off > 250 && me.speed > 4 && strayed >= 0) { strayed ||= Date.now(); if (Date.now() - strayed > 12_000) { strayed = -Date.now(); if (link.send({ t: 'reroute' })) say('Nouvel itinéraire', 'info', '', PHRASES.detour); } }
}
// Avatar changé : on ne remplace que la pastille.
function fresh(li, p) { const look = `${p.photo ?? ''}|${p.skin}|${p.color}`; if (li.dataset.look && li.dataset.look !== look) li.querySelector('.dot').replaceWith(dot(p)); li.dataset.look = look; }
function startOf(d, left) { if (goal?.d !== d) { try { goal = JSON.parse(sessionStorage.getItem('depart')); } catch {} if (goal?.d !== d) { goal = { d, from: left }; try { sessionStorage.setItem('depart', JSON.stringify(goal)); } catch {} } } return goal.from; }
let goal = null; // longueur au départ, pour que la barre ne recule pas après un nouvel itinéraire
// Le serveur efface une position au bout de deux minutes : au-delà, plus de lieu, donc plus de « vu il y a ».
const ago = p => `vu il y a ${p.age < 60_000 ? Math.max(1, Math.floor(p.age / 10_000)) * 10 + ' s' : Math.floor(p.age / 60_000) + ' min'}`;
function paint() {
  const s = state, me = s.members.find(p => p.id === s.me), leading = s.me === s.lead, picks = able(s), lead = s.members.find(p => p.id === s.lead);
  const urgent = p => ['far', 'lost'].indexOf(status.get(p.id)) >>> 0;
  const pool = carpool(s), others = s.members.filter(p => p !== me).sort((a, b) => urgent(a) - urgent(b) || (leading || rearNow?.waiting || rearNow?.passed ? (b.id === s.tail) - (a.id === s.tail) : 0)); // ceux qui décrochent d'abord, puis le serre-file pour le chef et pour qui l'attend
  const dist = p => !live(p) ? (p.lat != null ? ago(p) : p.vague ? 'GPS imprécis' : p.online ? 'sans position' : 'hors ligne') : me?.lat == null ? '' : km(metres(me, p));
  $('online').textContent = `${s.members.filter(p => p === me || live(p)).length}/${s.members.length} en ligne${pool.cars < s.members.length ? `, ${pool.cars} voiture${pool.cars > 1 ? 's' : ''}` : ''}`;
  $('codeTop').textContent = s.code;
  $('bigcode').textContent = s.code.slice(0, 4) + ' ' + s.code.slice(4); if (!$('qr').hidden) drawQr();
  $('clock').textContent = `Trajet ${time(trip.d.ms)} · ${km(trip.d.m)}`;
  $('speed').firstChild.textContent = Math.round((me?.speed ?? 0) * 3.6);
  const out = s.members.filter(p => status.get(p.id) === 'far');
  const calls = s.members.filter(p => p.sos);
  document.querySelector('footer').classList.toggle('far', out.length > 0 || calls.length > 0);
  $('sum').firstChild.textContent = calls.length ? (calls.includes(me) ? 'Tu as demandé de l’aide' : `${calls[0].name} a besoin d'aide`) : !others.length ? "Tu es seul pour l'instant" : out.length ? (out.length > 1 ? `${out.length} ont décroché` : out[0] === me ? 'Tu as décroché' : `${out[0].name} a décroché`) : others.some(p => !live(p)) ? 'Il manque du monde' : 'Groupe au complet';
  const my = there ? null : eta(me);
  if (my) { const total = startOf(`${s.code}${s.dest?.lat},${s.dest?.lon}`, my.left); $('way').value = Math.max(0, Math.min(1, 1 - my.left / Math.max(total, my.left, 1))); }
  $('way').hidden = !my; $('eta').hidden = !my; $('goto').hidden = !!my;
  if (my) { const c = $('eta').classList; write($('etaAt'), hour(my.at)); write($('etaKm'), km(my.left)); write($('etaMin'), lasts(my.at - Date.now())); c.toggle('long', my.at - Date.now() > 36e5); }
  else write($('goto').lastChild, there && s.dest ? 'Arrivé !' : s.dest ? (s.noRoute ? 'Itinéraire indisponible' : 'Calcul de l’itinéraire…') : picks ? 'Où va-t-on ?' : `${lead?.name ?? 'Le chef'}\nchoisit`);
  // Maison et Travail en un appui : seul, à l'arrêt, sans destination, et pas là où on est déjà.
  const near = k => !lieux[k] || (me?.lat != null && metres(me, lieux[k]) < 300), calm = solo && !demo && !s.dest && !!slow && !Object.keys(SLOTS).every(near); $('daily').hidden = !calm;
  if (calm) for (const k in SLOTS) $('go-' + k).hidden = near(k);
  $('tellEta').hidden = !solo || !my;
  $('goto').classList.toggle('led', !picks); $('goto').classList.toggle('two', !picks && !s.dest);
  const came = s.meet ? s.members.filter(p => live(p) && metres(p, s.meet) < 150).length : 0;
  $('sum').lastChild.textContent = !others.length ? 'Partage le code avec tes amis' : s.meet && me?.lat != null ? `Regroupement à ${km(metres(me, s.meet))}, ${came}/${s.members.length} arrivés` : s.dest ? `Direction ${s.dest.name}` : leading ? 'Tu es le chef de file' : picks ? `Tu es le bras droit ${of(lead?.name ?? 'ton chef')}` : `Chef de file : ${lead?.name ?? ''}`;
  // Ordre sur la route : seulement si tout le monde suit l'itinéraire.
  const road = s.members.filter(p => !pool.hidden.has(p.id)), spots = path && road.every(live) ? road.map(p => ({ id: p.id, ...remaining(path, p) })) : [];
  const line = spots.length > 1 && spots.every(x => x.off < 200) ? spots.sort((a, b) => a.left - b.left).map(x => x.id) : [];
  const place = p => (line.length ? line.indexOf(p.id) + 1 : 0), rankOf = p => (place(p) ? `${place(p)}${place(p) === 1 ? 'er' : 'e'}` : '');
  // Pastilles mises à jour sur place, sinon un appui pourrait se perdre.
  const chips = new Map([...$('strip').children].map(li => [li.dataset.id, li]));
  others.filter(p => !pool.hidden.has(p.id)).forEach((p, i) => {
    let li = chips.get(p.id); if (!li) { li = el('li'); li.dataset.id = p.id; li.append(button([dot(p), el('span')], () => find(p.id))); }
    fresh(li, p); chips.delete(p.id); li.className = status.get(p.id) ?? ''; write(li.firstChild.lastChild, rearNow && p.id === s.tail && rearNow.gap != null && !['far', 'lost'].includes(li.className) ? (rearNow.passed ? `${p.name} est passé` : `${p.name} ${km(rearNow.gap)}, ${rearNow.waiting ? 'arrive' : 'ferme'}`) : `${place(p) ? place(p) + '. ' : ''}${p.name}${plus(pool, p)}${pool.more.has(p.id) ? ',' : ''} ${dist(p)}`);
    if ($('strip').children[i] !== li) $('strip').insertBefore(li, $('strip').children[i] ?? null);
  });
  for (const li of chips.values()) li.remove();
  $('waitMe').hidden = !others.length; $('strip').hidden = !others.length; $('inviteNow').hidden = others.length > 0 || demo || solo;

  const h = paintSos(s, me);
  const v = s.vote;
  $('vote').hidden = !v || !!h;
  $('drive').classList.toggle('busy', !!(h || v)); $('drive').classList.toggle('calling', !!h);
  if (v) {
    write($('vote').firstChild, `Arrêt ${STOPS[v.k]} ?`);
    write($('vote').children[1], `Proposé par ${v.by === s.me ? 'toi' : nameOf(v.by)}. ${v.yes.length} oui, ${v.no.length} non`);
    write($('vote').children[2], `, encore ${Math.max(0, Math.ceil(v.left / 1000))} s`);
    $('yes').setAttribute('aria-pressed', v.yes.includes(s.me)); $('no').setAttribute('aria-pressed', v.no.includes(s.me));
  }

  if (tab === 'carte') return;
  const all = s.members.map(eta).filter(e => e), last = Math.max(...all.map(e => e.at));
  $('destText').textContent = $('destToo').textContent = there && s.dest ? `${s.dest.name}, tu es arrivé` : !s.dest ? (picks ? 'Aucune pour l’instant' : 'Pas encore choisie') : my ? `${s.dest.name}, tout le groupe vers ${hour(last)}` : `${s.dest.name}, ${s.noRoute ? 'itinéraire indisponible' : 'itinéraire en cours de calcul'}`;
  write($('t-lieux'), picks ? 'Où va-t-on ?' : 'Tes lieux'); $('led').hidden = picks; $('onMap').hidden = !picks && !slotting;
  if (!picks) write($('led'), `${lead?.name ?? 'Le chef de file'} choisit la destination du groupe. Ici, tu peux préparer tes adresses pour plus tard.`);
  $('meetText').textContent = s.meet ? `${came}/${s.members.length} arrivés` : 'Aucun';
  $('destSet').hidden = $('meetSet').hidden = !picks;
  $('destOff').hidden = !picks || !s.dest; $('meetOff').hidden = !picks || !s.meet;
  // On met à jour les lignes au lieu de les recréer, sinon un appui sur « Retirer » pourrait se perdre.
  const rows = new Map([...$('list').children].map(li => [li.dataset.id, li]));
  for (const p of s.members) {
    let li = rows.get(p.id);
    if (!li) {
      li = el('li'); li.dataset.id = p.id;
      const n = el('span', '', p.name);
      n.append(' ', el('small', '', 'chef de file'), el('em'));
      li.append(button([dot(p), n, el('b')], () => openPerson(p.id), 'who')); $('list').append(li);
    }
    rows.delete(p.id); fresh(li, p); const called = li.firstChild.children[1].firstChild; if (called.data !== p.name) called.data = p.name; // prénom écrit en ouvrant le groupe
    li.className = `${status.get(p.id) ?? ''}${p === me ? ' me' : ''}`; li.style.setProperty('--c', colorOf(p)); li.firstChild.dataset.place = place(p) || '';
    const role = li.querySelector('small'), is = [p.id === s.lead && 'chef de file', p.id === s.helper && 'bras droit', p.id === s.tail && 'serre-file'].filter(Boolean); role.hidden = !is.length; write(role, is.join(', '));
    li.querySelector('b').textContent = p === me ? 'toi' : dist(p);
    const e = eta(p); li.querySelector('em').textContent = p.sos ? 'a besoin d’aide' : status.get(p.id) === 'far' ? 'a décroché' : !live(p) ? (p === me && denied ? 'le groupe ne te voit pas' : p !== me && p.vague && p.lat != null ? 'GPS imprécis' : p !== me && p.lat == null && lately.has(p.id) ? `${p.online ? 'sans position' : 'sans nouvelles'} depuis ${lasting(Date.now() - lately.get(p.id).at)}` : '') : pool.rides(p) !== p.id ? `avec ${pool.rides(p) === s.me ? 'toi' : nameOf(pool.rides(p))}` : [p.id === s.tail && rearNow?.alone ? 'personne derrière' : place(p) === 1 ? 'en tête' : rankOf(p), e && `arrive vers ${hour(e.at)}`].filter(Boolean).join(', ');
  }
  for (const li of rows.values()) li.remove();
  if ($('person').open) paintPerson();
  write($('sumLimit'), km(s.limit).replace(',0', '')); $('limits').disabled = !leading;
  $('limitNote').textContent = leading ? 'Distance à vol d’oiseau par rapport à toi, le chef de file.' : 'Seul le chef de file peut changer cette distance.';
  for (const b of $('limits').querySelectorAll('button')) b.setAttribute('aria-pressed', +b.value === s.limit);
}

/* Alertes : écran, son, voix */
const IMPORTANT = ['far', 'lost', 'danger'];
let latest = null, lastSaid = null, touched = false; // dernière annonce, dernière dite, et vrai pendant un appui seulement
for (const ev of ['click', 'pointerup']) addEventListener(ev, () => { touched = true; setTimeout(() => { touched = false; }); }, true);
const alerts = new Announcements((i, swap) => {
  const a = $('alert'); a.hidden = !i; if (!i) return;
  const from = performance.now() + (swap ? 400 : 0); // le doigt visait l'annonce d'avant
  a.className = i.type; a.replaceChildren(i.text, ...(i.more ? [' ', el('small', '', i.more)] : []), ...i.acts.map(([label, f]) => button(label, () => { if (performance.now() < from) return; alerts.next(); f(); })));
});
const eased = () => { red = 0; alerts.drop(i => i.type === 'far'); };
// still : dit si l'annonce est encore vraie quand vient son tour, ou rend son détail à jour.
function say(text, type, more, spoken, still) {
  const words = m => spoken ?? [text, m].filter(Boolean).join(', ');
  speech(words(more), IMPORTANT.includes(type));
  if (words(more)) lastSaid = { at: performance.now(), words: () => { const s = still?.(); return s === false ? null : words(typeof s === 'string' ? s : more); } };
  if (type === 'far') red = performance.now() + 7000;
  latest = alerts.push({ text, type, more, still, mine: touched });
  if (IMPORTANT.includes(type)) { try { navigator.vibrate?.([200, 100, 200]); } catch {} }
  chime(type);
}
function chime(type) {
  if (sound?.state !== 'running' || (['muet', 'alertes'].includes(load('voix', 'tout')) && !IMPORTANT.includes(type))) return;
  ({ back: [660, 880], info: [780] }[type] ?? [740, 520, 740]).forEach((f, i) => {
    const o = sound.createOscillator(), g = sound.createGain(), t = sound.currentTime + i * .17;
    o.frequency.value = f; g.gain.setValueAtTime(IMPORTANT.includes(type) ? .2 : .08, t); g.gain.exponentialRampToValueAtTime(.001, t + .16);
    o.connect(g).connect(sound.destination); o.start(t); o.stop(t + .17);
  });
}
const timbre = () => (TIMBRES[load('timbre', 'f1')] ? load('timbre', 'f1') : 'f1');
let voice, voiceTimer; // garder l'annonce en mémoire évite que certains navigateurs la coupent
function speech(text, important, parts) {
  try {
    if (text == null) { aloud?.stop(); return speechSynthesis.cancel(); }
    const v = load('voix', 'tout');
    if (!text || v === 'muet' || (v !== 'tout' && !important) || (v === 'alertes' && important === 'turn')) return;
    if (important === 'turn' && (talkers.length || (aloud && sound && aloud.until - sound.currentTime > 2.5))) { if (parts) return; } // un rappel lointain peut attendre, pas le virage lui-même
    const first = important && performance.now() - lastWord > 5000; // jamais par-dessus un appel à l'aide
    const keys = parts ?? (Object.values(PHRASES).includes(text) ? [Object.keys(PHRASES).find(k => PHRASES[k] === text)] : script(text));
    if (keys && aloud?.has(keys) && sound.state === 'running') {
      if (!important && aloud.until - sound.currentTime > 6) return; // pas de file d'attente interminable
      return void aloud.play(keys, first).catch(e => console.warn('voix', e));
    }
    const busy = speechSynthesis.speaking || speechSynthesis.pending;
    if (busy && !important) return;
    const u = voice = new SpeechSynthesisUtterance(text.replace(/(\d) km/g, '$1 kilomètres').replace(/(\d) m\b/g, '$1 mètres').replace(/(\d) min\b/g, '$1 minutes'));
    u.volume = LOUD[load('volume', 'fort')] ?? 1; u.lang = 'fr-FR'; const best = phoneVoice(); if (best) u.voice = best;
    u.onend = u.onerror = () => clearTimeout(voiceTimer);
    clearTimeout(voiceTimer);
    const start = () => { speechSynthesis.speak(u); voiceTimer = setTimeout(() => speechSynthesis.cancel(), Math.max(12_000, text.length * 120)); };
    if (busy && first) { speechSynthesis.cancel(); setTimeout(start, 120); } else start();
  } catch {}
}

/* Talkie */
function mix() { if (aloud) aloud.out.gain.value = LOUD[load('volume', 'fort')] ?? 1; }
function setTalkers(ids) {
  talkers = ids;
  const me = ids.includes(state?.me), others = ids.filter(id => id !== state?.me).map(nameOf);
  const names = others.length > 1 ? `${others.slice(0, -1).join(', ')} et ${others.at(-1)}` : others[0];
  $('talking').hidden = !ids.length; paintTalk();
  if (ids.length) write($('talking'), me ? (latched ? 'Tu parles, touche « Finir » pour rendre la parole' : demo ? 'Tu parles (démo : ta voix n’est pas envoyée)' : names ? `Tu parles avec ${names}` : 'Le groupe t’écoute') : `${names} ${others.length > 1 ? 'parlent' : 'parle'}…`);
  $('talk').classList.toggle('on', me);
  beat();
  hush();
}
// Un appui long parle tant qu'on tient ; un appui bref ouvre le micro, le suivant le ferme, et 4 s sans voix aussi.
let latched = 0, voicedAt = 0, listen = null;
const paintTalk = () => { write($('talk').querySelector('span'), latched ? 'Finir' : 'Parler'); $('talk').setAttribute('aria-label', latched ? 'Finir de parler' : 'Parler'); };
function release(e) {
  if (!pressing || latched) return;
  if (!['pointerup', 'keyup'].includes(e.type) || performance.now() - pressed > 400) return endTalk();
  if (demo) voicedAt = performance.now();
  latched = setInterval(() => { if (performance.now() - voicedAt > 4000) { endTalk(); bip(550); } }, 300); setTalkers(talkers);
}
// Bip : le micro est vraiment ouvert. Utile en Bluetooth, où il met du temps.
function bip(f = 1100) {
  if (sound?.state !== 'running' || load('voix', 'tout') === 'muet') return;
  const o = sound.createOscillator(), g = sound.createGain(), t = sound.currentTime; o.frequency.value = f; g.gain.setValueAtTime(.08, t); g.gain.exponentialRampToValueAtTime(.001, t + .07); o.connect(g).connect(sound.destination); o.start(t); o.stop(t + .08);
}
let pressing = false, pressed = 0, tail = 0; // tail : la fin de la phrase part encore 0,2 s après le relâchement
async function startTalk() {
  if (latched) return endTalk();
  if (pressing || !link || !state) return;
  pressing = true; pressed = performance.now(); voicedAt = Infinity; listen = new Gate(); speech(null); ears.open = 0; hideEars(); hush(); partyMic(); $('talk').classList.add('hold');
  if (tail) { clearTimeout(tail); tail = 0; if (talk?.node && !talk.dead && talkers.includes(state.me)) return void (voicedAt = performance.now()); talk?.stop(); } // repris aussitôt : le micro n'a pas été fermé
  if (demo) return void link.send({ t: 'talk', on: true });
  unlock(); // premier appui après un rechargement
  if (!sound || !navigator.mediaDevices) { endTalk(); return say('Micro indisponible', 'info'); }
  try {
    audioMode('play-and-record');
    if (!await talk.start() || !pressing) return;
    if (!link?.send({ t: 'talk', on: true })) { endTalk(); return say('Pas de réseau', 'info'); }
    voicedAt = performance.now(); bip();
  } catch (e) { console.warn('micro', e.name); if (!pressing) return; endTalk(); say('Micro refusé', 'info', 'Autorise-le dans les réglages du navigateur'); }
}
function endTalk(quiet) {
  if (!pressing) return;
  pressing = false; clearInterval(latched); latched = 0; $('talk').classList.remove('hold'); paintTalk();
  const end = () => { tail = 0; talk?.stop(); audioMode(party?.mic ? 'play-and-record' : 'playback'); hush(); partyMic(); link?.send?.({ t: 'talk', on: false }); };
  if (quiet !== true && talk?.node && talkers.includes(state?.me)) tail = setTimeout(end, 200); else end();
}
$('talk').addEventListener('pointerdown', e => { e.preventDefault(); $('talk').setPointerCapture?.(e.pointerId); startTalk(); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) $('talk').addEventListener(ev, release);
$('talk').addEventListener('contextmenu', e => e.preventDefault());
$('talk').addEventListener('keydown', e => { if ([' ', 'Enter'].includes(e.key)) { e.preventDefault(); if (!e.repeat) startTalk(); } });
$('talk').addEventListener('keyup', release); $('talk').addEventListener('blur', release);
let freed = -1e9; for (const i of ['talk', 'partyMic']) for (const ev of ['pointerup', 'keyup']) $(i).addEventListener(ev, () => { freed = performance.now(); });
const alone = f => () => { if (performance.now() - freed > 700) f(); }; // lecteur d'écran : un clic, sans doigt ni touche
$('talk').addEventListener('click', alone(() => { if (latched) return endTalk(); startTalk(); release({ type: 'keyup' }); }));
addEventListener('pagehide', () => trip?.save());
document.addEventListener('visibilitychange', () => { if (document.hidden) { endTalk(true); trip?.save(); } else if (sound && sound.state !== 'running') sound.resume().catch(() => {}); });

/* Salon vocal : on y reste, micro ouvert ou non, et chacun choisit qui il entend. */
// Les amis baissent pendant que le GPS parle, au salon comme au talkie : le virage passe d'abord.
let party = null, openMic = null, gate = null, chatty = false, invitedTo = false, lost = null, ringing = false; // lost : micro perdu tout seul, { tries, at } ; party : { mic, deaf: Set }
let slots = new Map(); // numéro de talkie -> personne
const heard = new Map(); // personne -> heure du dernier son reçu
const airing = id => Date.now() - (heard.get(id) ?? 0) < 600;
// Deux micros en même temps ne marchent pas : le copilote n'écoute pas tant que le salon ou le talkie parle.
const micOn = () => !!party?.mic && !lost;
let spoke = 0; // le GPS parle, ou vient de finir : son écho arrive un peu après
const gpsTalks = () => { const t = performance.now(); if ((sound && aloud?.until > sound.currentTime) || globalThis.speechSynthesis?.speaking) spoke = t + 400; return t < spoke; };
const hush = () => ears?.pause(pressing || talkers.length > 0 || !!party?.mic);
const tellParty = () => link?.send?.(party ? { t: 'salon', on: true, mic: micOn(), deaf: [...party.deaf] } : { t: 'salon', on: false });
function hear(b) {
  const n = new Uint8Array(b, 0, 1)[0];
  if (n >= 32) { const p = state?.members.find(p => p.slot === n); if (!party || !p || party.deaf.has(p.id)) return; heard.set(p.id, Date.now()); beat(); }
  else if (party?.deaf.has(slots.get(n))) return;
  talk?.play(b);
}
async function joinParty(mic) {
  if (!link || !state || demo || solo) return;
  unlock(); if (!sound) return say('Son indisponible sur ce téléphone', 'info');
  const fresh = !party; party ??= { mic: false, deaf: new Set() };
  if (fresh) { tellParty(); if (!mic) say('Tu es dans le salon', 'back', 'tu écoutes, micro coupé', ''); }
  setMic(mic);
}
function setMic(on, ring) { if (!party) return; if (on && state?.members.find(p => p.id === state.me)?.muted) { on = false; say('Le chef a coupé ton micro', 'info', 'tu peux écouter', ''); } lost = null; ringing = !!ring && on; party.mic = on; tellParty(); hush(); partyMic(); paintParty(); }
function leaveParty(quiet) { if (!party) return; party = lost = null; heard.clear(); partyMic(); hush(); if (!quiet) tellParty(); beat(); paintParty(); }
// Ouvre ou ferme vraiment le micro : fermé pendant le talkie et quand on parle au copilote.
async function partyMic() {
  const want = !!party?.mic && !pressing && !(ears?.open > Date.now());
  if (openMic?.dead && want) { // un appel l'a coupé : on dit « Coupé », et on le rouvre
    openMic.stop(); openMic = null; heard.delete(state?.me); lost = { tries: lost?.tries ?? 0, at: performance.now() + 2000 * (lost?.tries ?? 0) }; tellParty(); paintParty();
  }
  if (want === !!openMic) return;
  if (!want) { openMic.stop(); openMic = null; if (!pressing) audioMode('playback'); heard.delete(state?.me); return; }
  if (!navigator.mediaDevices) { setMic(false); return say('Micro indisponible', 'info'); }
  if (lost) {
    if (document.hidden || performance.now() < lost.at) return;
    if (++lost.tries > 3) { setMic(false); return say('Micro coupé', 'info', 'touche « Coupé » pour le rouvrir', ''); }
  }
  gate = new Gate(); audioMode('play-and-record');
  const m = openMic = new Talk(sound, b => {
    if (openMic !== m || !party?.mic) return;
    if (lost && !m.dead) { lost = null; tellParty(); paintParty(); }
    for (const x of gate.push(unfold(b), chatty && [...heard.keys()].some(id => id !== state?.me && airing(id)), gpsTalks() && !state?.members.some(p => p.sos))) { link?.sound?.(x); heard.set(state?.me, Date.now()); beat(); }
  });
  try { if (await m.start() && openMic === m && ringing) { ringing = false; bip(); } } catch (e) { console.warn('micro', e.name); if (openMic !== m) return; m.stop(); openMic = null; if (lost) return void (lost.at = performance.now() + lost.tries * 2000); setMic(false); say('Micro refusé', 'info', 'tu peux quand même écouter le salon'); }
}
// Fin des douze heures : prévenu 15, 10 puis 5 minutes avant. Seul, on continue sans rien demander (un jour au plus).
let warnedAt = 0, stayed = -1e9;
function closing(s) {
  const e = s.ends; $('stay').hidden = !e?.more || solo; if (!e) return void (warnedAt = 0);
  if (solo) { if (e.more && performance.now() - stayed > 10_000) { stayed = performance.now(); link.send({ t: 'stay' }); } return; }
  const k = Math.ceil(e.left / 300_000) * 5; if (k === warnedAt || performance.now() < red) return; warnedAt = k;
  say(`Le groupe se ferme dans ${k} min`, 'info', e.more ? '' : 'c’est la limite d’un jour, ouvrez-en un autre'); if (e.more) act('On continue', () => post({ t: 'stay' }));
}
$('stay').addEventListener('click', () => post({ t: 'stay' }));
let beating;
function beat() { // qui parle en ce moment : un simple passage toutes les 0,3 s tant qu'il y a du son
  if (beating) return; const turn = () => { chatty = [...heard.keys()].some(airing); talk?.duck(gpsTalks()); paintParty(); if (state && map && (chatty || !talkers.length)) cars(state); beating = chatty || talkers.length ? setTimeout(turn, 300) : 0; }; beating = 1; turn();
}
setInterval(() => { if (link && sound && sound.state !== 'running' && !document.hidden) sound.resume().catch(() => {}); if (party) partyMic(); }, 700); // un appel suspend aussi le son
function callParty(s) { // un ami ouvre le salon : on le propose une fois
  const there = s.members.filter(p => p.salon && p.id !== s.me); if (!there.length) invitedTo = false;
  else if (!party && !invitedTo && !demo && !solo) { invitedTo = true; say(`${there[0].name} est dans le salon vocal`, 'info', '', ''); act('Rejoindre', () => { joinParty(false); show('convoi'); }); }
}
function paintParty() {
  $('party').hidden = demo || solo || !state; const b = $('partyMic'); b.hidden = !party; $('talk').hidden = !!party; $('partyTop').hidden = $('party').hidden;
  if (!state || demo) return;
  const all = state.members.filter(p => p.salon), mic = micOn(), key = JSON.stringify([!!party, mic, [...party?.deaf ?? []], all.map(p => [p.id, p.name, p.skin, p.photo, p.salon, p.muted, isBlocked(p.id), airing(p.id)])]);
  if ($('party').dataset.key === key) return; $('party').dataset.key = key;
  b.replaceChildren(line(mic ? 'parler' : 'microff'), el('span', '', mic ? 'Ouvert' : 'Coupé')); $('partyTop').lastChild.textContent = all.length || 'Salon'; $('partyTop').classList.toggle('on', !!party); $('partyTop').setAttribute('aria-label', `Salon vocal${all.length ? `, ${all.length} dedans` : ''}`); b.classList.toggle('open', mic); b.classList.toggle('air', airing(state.me)); b.setAttribute('aria-label', mic ? 'Couper mon micro' : 'Ouvrir mon micro');
  $('partyN').textContent = all.length ? `${all.length} dedans` : '';
  $('partyNote').textContent = party ? mic ? 'Ton micro est ouvert : parle normalement. Le copilote à la voix est en pause.' : 'Tu entends tout le monde, personne ne t’entend. Sur la carte, garde le doigt sur « Coupé » pour dire un mot.' : all.length ? 'Entre pour les entendre.' : 'Parlez librement, sans tenir de bouton.';
  $('partyOut').hidden = !!party; $('partyIn').hidden = !party;
  $('partyMe').textContent = mic ? 'Couper mon micro' : 'Ouvrir mon micro'; $('partyMe').classList.toggle('open', mic);
  const focus = document.activeElement?.dataset?.hear;
  $('partyList').replaceChildren(...all.map(p => {
    const li = el('li', airing(p.id) ? 'air' : ''), me = p.id === state.me, off = party?.deaf.has(p.id), n = el('span', '', me ? 'Toi' : p.name);
    n.append(el('small', '', isBlocked(p.id) ? 'bloqué par toi' : p.muted ? 'micro coupé par le chef' : off ? 'coupé pour toi' : airing(p.id) ? 'parle' : p.salon === 2 ? 'micro ouvert' : 'écoute')); li.append(dot(p), n);
    if (party && !me) { const x = button([line(off ? 'microff' : 'casque')], () => { off ? party.deaf.delete(p.id) : party.deaf.add(p.id); heard.delete(p.id); tellParty(); paintParty(); }, off ? 'off' : ''); x.dataset.hear = p.id; x.setAttribute('aria-pressed', !!off); x.setAttribute('aria-label', off ? `Réentendre ${p.name}` : `Ne plus entendre ${p.name}`); li.append(x); }
    return li;
  }));
  if (focus) $('partyList').querySelector(`[data-hear="${CSS.escape(focus)}"]`)?.focus();
}
$('partyJoin').addEventListener('click', () => joinParty(true)); $('partyHear').addEventListener('click', () => joinParty(false));
$('partyTop').addEventListener('click', () => { show('convoi'); $('party').scrollIntoView({ block: 'center' }); });
$('partyLeave').addEventListener('click', () => leaveParty()); $('partyMe').addEventListener('click', () => setMic(!micOn()));
// Même geste qu'au talkie : appui bref, le micro s'ouvre ou se ferme ; appui long micro coupé, il reste ouvert tant qu'on tient.
{ const b = $('partyMic'), flip = () => setMic(!micOn(), true); let from = null; // { at, open } : début de l'appui, micro déjà ouvert ou non
  const down = () => { from = { at: performance.now(), open: micOn() }; if (!from.open) setMic(true, true); };
  const up = e => { if (!from) return; const f = from, short = performance.now() - f.at < 400 && ['pointerup', 'keyup'].includes(e.type); from = null; if (short ? f.open : !f.open) setTimeout(() => { if (!from) setMic(false); }, short ? 0 : 200); };
  b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); down(); }); for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture', 'keyup', 'blur']) b.addEventListener(ev, up);
  b.addEventListener('keydown', e => { if ([' ', 'Enter'].includes(e.key)) { e.preventDefault(); if (!e.repeat) down(); } }); b.addEventListener('contextmenu', e => e.preventDefault()); b.addEventListener('click', alone(flip)); }

/* Messages et signalements */
const reached = () => demo || !!state?.members.some(p => p.id !== state.me && p.online); // un ami au moins peut voir l'appel à l'aide
const post = (m, d) => { if (d) $(d).close(); if (!link?.send(m)) say('Pas de réseau, rien n’est parti', 'info'); else return true; };
$('quick').append(...Object.entries(QUICK).map(([k, l]) => button([icon(k), l], () => post({ t: 'say', k }, 'messages') && say('Envoyé au groupe', 'back', l, ''))));
$('stops').append(...Object.entries(STOPS).map(([k, l]) => button([icon(k), l], () => state?.vote ? ($('messages').close(), say('Un vote est déjà en cours', 'info')) : post({ t: 'vote', k }, 'messages'))));
const reported = k => {
  $('hazards').close();
  if (state?.members.find(p => p.id === state.me)?.lat == null) return say('Il faut ta position pour signaler', 'info');
  if (performance.now() - warned < 3500) return say('Attends un instant avant un autre signalement', 'info');
  if (post({ t: 'hazard', k })) { warned = performance.now(); say('Signalé au groupe', 'back', HAZARDS[k][0], '');
    // Un appui de travers se rattrape. Pas pour « contrôle » : le serveur en a déjà effacé l'auteur.
    if (k !== 'controle' && !demo) act('Annuler', () => { const h = state?.hazards.findLast(h => h.k === k && h.by === state.me); if (h) { post({ t: 'clear', id: h.id }); say('Signalement retiré', 'back', '', ''); } });
  }
};
$('kinds').append(...Object.entries(HAZARDS).map(([k, l]) => button([icon(k), l[0]], () => reported(k))));
twice($('help'), "Appuie encore pour prévenir le groupe", () => { $('messages').close(); callHelp(); }, 10_000);
twice($('helpToo'), 'Appuie encore pour prévenir le groupe', () => callHelp(), 10_000);
// Appel à l'aide. La carte rouge dit où il en est ; elle marche aussi avant la première réponse du serveur.
const calling = () => link?.urgent ? link.urgent.on : !!myself()?.sos;
function callHelp() { if (!link?.send || solo) return urgence(); if (!calling()) link.send({ t: 'sos', on: true }); show('carte'); paintSos(); }
const urgence = note => openUrgence(spot, note);
$('urgOpen').addEventListener('click', () => urgence());
function paintSos(s = state, me = myself()) {
  const ask = link?.urgent, on = calling(), helps = (s?.members ?? []).filter(p => p.sos && p !== me), h = on ? me ?? { id: s?.me ?? 'moi' } : helps[0]; $('sos').hidden = !h;
  if (helping !== (h?.id ?? null)) { unsure(); helping = h?.id ?? null; } // « Sûr ? » visait quelqu'un d'autre
  $('drive').classList.toggle('calling', !!h); if (!h) return false;
  $('drive').classList.add('busy'); $('vote').hidden = true;
  const mine = on, p = mine ? helps[0] : h, where = spotOf(p), name = id => s?.members.find(x => x.id === id)?.name, also = mine ? helps.length : helps.length - 1;
  const text = mine && myCall({ urgent: ask, sos: ask ? null : me?.sos, name, online: reached(), now: Date.now() }), coming = (p?.sos?.coming ?? []).map(id => id === s.me ? 'tu y vas' : name(id) && `${name(id)} y va`).filter(Boolean);
  write($('sos').children[0], mine ? text[0] : `${h.name} a besoin d'aide`);
  write($('sos').children[1], mine ? text[1] + (p ? ` ${p.name} a aussi besoin d'aide.` : '') : [where ? (me?.lat != null ? `à ${km(metres(me, where))} de toi` : '') : 'position inconnue', where && aged(where), ...coming, also > 0 && `et ${also} autre${also > 1 ? 's' : ''}`].filter(Boolean).join(', '));
  const late = mine && text[2] === 'late', go = !mine && !!h.sos.got && !lostCalls.has(h.id), going = go && h.sos.coming.includes(s.me);
  write($('sosSee'), late ? 'Envoyer' : p ? 'Voir' : 'Ma position'); $('sosSee').hidden = !late && !!p && !where;
  $('sosSee').onclick = () => { if (late) { link.send({ t: 'sos', on: true }); return paintSos(); } if (!p) return urgence(); show('carte'); map.look(where); paintView(); };
  $('sosGo').hidden = !go; $('sosGo').setAttribute('aria-pressed', going); write($('sosGo'), going ? 'Tu y vas' : 'J’y vais'); $('sosGo').onclick = () => post({ t: 'saw', id: h.id, n: h.sos.n, go: !going });
  if (!$('sosEnd').classList.contains('sure')) write($('sosEnd'), late ? 'Annuler' : lostCalls.has(h.id) ? 'Masquer' : 'Fin de l’alerte'); $('sosEnd').hidden = !mine && s.lead !== s.me && !lostCalls.has(h.id);
  return true;
}
const unsure = twice($('sosEnd'), 'Sûr ?', () => {
  if (lostCalls.delete(helping)) { base.members = base.members.filter(p => p.id !== helping); return refresh(); }
  const p = state?.members.find(p => p.id === helping), own = calling();
  if (!link.send({ t: 'sos', on: false, id: own ? link.id : helping, ...(!own && p?.sos?.n && { n: p.sos.n }) }) && !demo) say(own ? 'Appel arrêté' : 'Pas de réseau, rien n’est parti', 'info', own ? 'le groupe le saura au retour du réseau' : '', '');
  paintSos();
});
setInterval(() => { if (link?.urgent && !demo) paintSos(); }, 1000);
$('yes').addEventListener('click', () => post({ t: 'ballot', yes: true })); $('no').addEventListener('click', () => post({ t: 'ballot', yes: false }));
function askClear(h) {
  say(HAZARDS[h.k][0], 'info', h.r ? 'zone approximative' : `signalé par ${h.by === state.me ? 'toi' : nameOf(h.by)}`, '');
  act("Ce n'est plus là", () => post({ t: 'clear', id: h.id }));
}

/* Destination et regroupement */
function pick(kind) {
  if (kind && !state) return void say('Connexion au serveur…', 'info', 'réessaie dans un instant', '');
  choosing = kind;
  for (const i of ['cross', 'pick']) $(i).hidden = !kind;
  document.querySelector('footer').hidden = $('tools').hidden = !!kind;
  if (!kind) return; show('carte');
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  const me = state.members.find(p => p.id === state.me);
  $('pick').firstChild.textContent = kind === 'meet' ? 'Place le point de regroupement' : slotting ? `Place ${SLOTS[slotting].toLowerCase()}` : 'Place la destination';
  if (me?.lat != null) map.look(me);
  $('pickOk').focus({ preventScroll: true });
}
$('pickOk').addEventListener('click', () => {
  const c = map.center(), kind = choosing; pick(null); map.show('me'); paintView();
  if (kind === 'meet') post({ t: 'meet', ...c }); else choose({ ...c, name: 'Point choisi', where: '' });
});
$('pickNo').addEventListener('click', () => { slotting = null; pick(null); map.show('me'); paintView(); });
$('meetSet').addEventListener('click', () => pick('meet')); $('onMap').addEventListener('click', () => (slotting || mayGo()) && pick('dest'));
$('meetOff').addEventListener('click', () => post({ t: 'meet' })); twice($('destOff'), 'Sûr ?', () => post({ t: 'dest' }));
for (const e of ['click', 'keydown']) $('eta').addEventListener(e, x => { if (e === 'click' || ['Enter', ' '].includes(x.key)) { x.preventDefault(); show('lieux'); } });
for (const i of ['destSet', 'goto']) $(i).addEventListener('click', () => { show('lieux'); if (able()) $('q').focus(); });

/* Lieux : recherche, maison, travail, favoris, derniers. Gardés sur ce téléphone. */
const SLOTS = { maison: 'Maison', travail: 'Travail' };
const NEARBY = [['Monaco', 'Principauté de Monaco', 43.7385, 7.4246], ['Gare de Nice', '06000 Nice', 43.7045, 7.2619], ['Promenade des Anglais', '06000 Nice', 43.6947, 7.2653], ['Villefranche-sur-Mer', '06230', 43.7042, 7.3117], ['Èze', '06360', 43.7279, 7.3617], ['Beaulieu-sur-Mer', '06310', 43.7078, 7.3318], ['La Turbie', '06320', 43.7455, 7.4003], ["Cap-d'Ail", '06320', 43.7212, 7.4067]].map(([name, where, lat, lon]) => ({ name, where, lat, lon }));
let slotting = null, looking = null, typing;
const lieux = (() => { try { const l = JSON.parse(load('lieux', '{}')); return { stars: [], recent: [], ...l }; } catch { return { stars: [], recent: [] }; } })();
const keepPlaces = () => store('lieux', JSON.stringify(lieux));
const same = (a, b) => metres(a, b) < 30;
const myself = () => state?.members.find(p => p.id === state.me);
const able = (s = state) => !!s && (s.me === s.lead || (s.helper != null && s.me === s.helper)); // chef, ou son bras droit
function mayGo() {
  if (able()) return true;
  say(`${nameOf(state?.lead)} choisit la destination`, 'info', '', PHRASES.cheffile); return false;
}
// Renvoie vrai si la destination est partie.
function travel(a, quiet) {
  if (!state && link && solo) { carry = a; show('carte'); say(`Destination : ${a.name}`, 'info', 'je lance l’itinéraire dès que le serveur répond', ''); return false; }
  if (!state || !mayGo()) return false;
  if (demo) { show('carte'); if (!quiet) say(`Destination : ${a.name}`, 'info', 'Dans la démo, le trajet ne change pas', PHRASES.demo); return false; }
  if (!post({ t: 'dest', lat: a.lat, lon: a.lon, name: a.name })) return false;
  if (a.name !== 'Point choisi') { lieux.recent = [a, ...lieux.recent.filter(b => !same(a, b))].slice(0, 6); keepPlaces(); }
  show('carte'); return true;
}
function choose(a) {
  const { name, where, lat, lon } = a, place = { name, where, lat, lon };
  clearSearch();
  if (!slotting) return void travel(place);
  lieux[slotting] = place; const k = slotting; slotting = null; keepPlaces(); show('lieux'); say(`${SLOTS[k]} enregistré${k === 'maison' ? 'e' : ''}`, 'back', name, '');
}
function row(a, star = true) {
  const li = el('li'), me = myself(), on = lieux.stars.some(b => same(a, b));
  li.append(button([el('b', '', a.name), el('span', '', [a.where, me?.lat != null && km(metres(me, a))].filter(Boolean).join(' · '))], () => choose(a), 'place-go'));
  if (star) { const b = button(icon('etoile'), () => { lieux.stars = on ? lieux.stars.filter(b => !same(a, b)) : [{ name: a.name, where: a.where, lat: a.lat, lon: a.lon }, ...lieux.stars].slice(0, 20); keepPlaces(); li.replaceWith(row(a)); paintPlaces(); }, 'fav'); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', `${a.name} dans les favoris`); li.append(b); }
  return li;
}
function paintPlaces() {
  const past = trips(), often = a => { const u = a && usual(past, myself(), a); return u && `D’habitude ${u[0]} à ${u[1]} min`; };
  $('slots').replaceChildren(...Object.entries(SLOTS).map(([k, l]) => {
    const a = lieux[k], b = button([icon(k), el('b', '', l), el('span', '', slotting === k ? 'cherche l’adresse ci-dessus' : a ? a.name : 'Ajouter'), ...(slotting !== k && often(a) ? [el('span', 'often', often(a))] : [])], () => { if (a && slotting !== k) return void travel(a); slot(slotting === k ? null : k); });
    b.setAttribute('aria-pressed', slotting === k);
    const box = el('div', 'slot'); box.append(b);
    if (a) { const x = button('Changer', () => slot(k), 'change'); x.setAttribute('aria-label', `Changer ${l}`); box.append(x); }
    return box;
  }));
  $('stars').replaceChildren(...lieux.stars.map(a => row(a))); $('recent').replaceChildren(...lieux.recent.map(a => row(a)));
  $('starsTitle').hidden = !lieux.stars.length; $('recentTitle').hidden = !lieux.recent.length;
}
for (const k in SLOTS) $('go-' + k).addEventListener('click', () => lieux[k] && travel(lieux[k]));
$('tellEta').addEventListener('click', async () => {
  const my = eta(myself()); if (!my) return; const text = `J’arrive vers ${hour(Math.ceil(my.at / 300_000) * 300_000).replace(':', ' h ')}. Envoyé avec rallypote.com`;
  try { if (navigator.share) return void await navigator.share({ text }); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); say('Message copié', 'back', 'colle-le où tu veux', ''); } catch { say(text, 'info', '', ''); }
});
function slot(k) { slotting = k; paintPlaces(); $('findNote').textContent = k ? `Cherche l'adresse, puis touche-la pour l'enregistrer comme ${SLOTS[k]}.` : ''; if (k) $('q').focus(); }
function clearSearch() { clearTimeout(typing); looking?.abort(); $('q').value = ''; $('found').replaceChildren(); $('findNote').textContent = ''; $('saved').hidden = false; }
async function places(q, quick, signal) {
  if (demo && !server) { const k = slug(q); return NEARBY.filter(a => slug(a.name + a.where).includes(k)); }
  const p = new URLSearchParams({ q }), me = myself(); if (quick) p.set('s', '1');
  if (me?.lat != null) { p.set('lat', me.lat.toFixed(2)); p.set('lon', me.lon.toFixed(2)); }
  const r = await fetch('api/search?' + p, { signal }); if (!r.ok) throw new Error(r.status);
  return r.json();
}
async function suggest(quick) {
  clearTimeout(typing); looking?.abort();
  const q = $('q').value.trim(), me = looking = new AbortController();
  $('saved').hidden = q.length > 0;
  if (q.length < 3) { $('found').replaceChildren(); $('findNote').textContent = q || !quick ? 'Écris au moins trois lettres.' : ''; return; }
  if (!quick) $('findNote').textContent = 'Recherche…';
  try {
    const list = await places(q, quick, me.signal);
    if (me !== looking) return;
    $('found').replaceChildren(...list.map(a => row(a)));
    $('findNote').textContent = list.length ? 'Touche une adresse pour la choisir.' : quick ? 'Rien pour l’instant. Appuie sur Chercher pour regarder plus loin.' : 'Rien trouvé. Essaie avec la ville.';
  } catch (e) { if (e.name !== 'AbortError' && me === looking && !quick) $('findNote').textContent = 'La recherche ne répond pas. Tu peux choisir sur la carte.'; }
}
$('q').addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(() => suggest(true), 250); if (!$('q').value) suggest(true); });
$('find').addEventListener('submit', e => { e.preventDefault(); $('q').blur(); suggest(false); });

/* Copilote vocal */
function pilot() { return load('nomcopilote', '') || 'Copilote'; } // le nom que la personne lui a donné
let earsTimer, pending = null, chosen = -1e9; // chosen : destination déjà annoncée par le copilote
const hideEars = () => { clearTimeout(earsTimer); $('ears').hidden = true; };
function showEars(title, text, ms) { write($('ears').firstChild, title); write($('ears').children[1], text); $('ears').hidden = false; clearTimeout(earsTimer); if (ms) earsTimer = setTimeout(hideEars, ms); }
const reply = (text, spoken = text) => { showEars(pilot(), text, Math.max(7000, text.length * 90)); speech(spoken, true); };
const ears = new Ears({
  state: s => {
    if (s === 'listen' || s === 'wake') { chime('info'); showEars('Je t’écoute', pending ? 'Réponds oui ou non' : state && !able() ? `Exemple : où est ${nameOf(state.lead)} ?` : 'Exemple : emmène-nous à Monaco', 12_000); }
    else if (s === 'idle') { pending = null; if ($('ears').firstChild.textContent === 'Je t’écoute') showEars(pilot(), 'Je n’ai rien entendu. Appuie pour réessayer.', 4000); }
    else if (s === 'network') showEars(pilot(), 'La reconnaissance vocale a besoin du réseau.', 6000);
    else { if (load('micro', '') === 'non') store('mainslibres', ''); store('micro', 'non'); paintHands(); // deux refus : on ne redemande plus
      showEars(pilot(), 'Le micro ou la reconnaissance vocale est refusé par ce navigateur.', 7000); }
  },
  partial: t => { if (t) showEars('Je t’écoute', t, 12_000); }, heard: t => { showEars(pilot(), t, 7000); obey(understand(t), t).then(offerHands).catch(e => { console.warn(e); reply('Je n’ai pas pu le faire.', PHRASES.compris); }); },
});
// Ce que la liste ne connaît pas part vers l'IA du serveur, avec les derniers échanges pour suivre la conversation.
let past = [];
async function think(q) {
  const s = state, e = eta(myself());
  showEars(pilot(), 'Je réfléchis…', 12_000);
  let r; try { const a = await fetch('api/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ q, me: pilot(), past: past.filter(p => Date.now() - p.at < 180_000), n: s.members.length, hour: hour(Date.now()), dest: s.dest?.name, left: e && `${km(e.left)}, arrivée vers ${hour(e.at)}` }) }); r = await a.json(); } catch { r = { why: 'panne' }; }
  if (!state) return;
  if (r.why) return reply(r.why === 'slow' ? 'J’ai beaucoup de questions en ce moment. Réessaie dans une minute.' : 'Je n’arrive pas à réfléchir pour l’instant. Réessaie dans un moment.');
  past = [...past, { q, a: r.said, at: Date.now() }].slice(-3);
  if (r.act === 'none') return reply(r.said);
  return obey({ do: r.act, k: r.k, mode: r.k, place: r.place, name: r.place }, q);
}
async function obey(c, raw = '') {
  if (!state) return;
  const s = state, me = myself(), was = pending; pending = null;
  if (c.do === 'repeat') { if (was?.sos) return askHelp(was); pending = was; const t = repeat(c.k === 'turn'); return t ? showEars(pilot(), t, 7000) : reply('Je n’ai rien à répéter.'); }
  if (was && c.do !== 'go' && refuses(raw)) return reply(PHRASES.annule); // dans le doute, on n'envoie rien
  if (was && (c.do === 'yes' || (c.do === 'sos' && was.sos) || (c.yes && c.do !== 'go') || /^\s*(oui|ouais|vas-y|confirme)\b/i.test(raw) && c.do !== 'go')) return was();
  if (c.do === 'no' || (was && ['unknown', 'none'].includes(c.do))) return reply(PHRASES.annule);
  if (c.do === 'go') {
    if (!able(s)) return reply(PHRASES.cheffile);
    if (c.slot) return lieux[c.slot] ? arrive(lieux[c.slot]) : reply(PHRASES.maison);
    showEars(pilot(), `Je cherche ${c.place}…`, 12_000);
    let list; try { list = await places(c.place); } catch { return reply('La recherche ne répond pas.', PHRASES.reseau); }
    return list.length ? arrive(list[0]) : reply(`Je n’ai rien trouvé pour ${c.place}.`, PHRASES.rien);
  }
  if (c.do === 'eta') {
    const e = eta(me); if (!s.dest) return reply(PHRASES.sansdest); if (!e) return reply(PHRASES.calcul);
    const ms = e.at - Date.now(); return reply(`Il reste ${km(e.left)}, soit ${lasts(ms)}. Arrivée vers ${hour(e.at)}.`, `Il reste ${km(Math.max(10, e.left))}, ${Math.max(1, Math.round(ms / 60_000))} min, ${hour(e.at)}`);
  }
  if (c.do === 'time') return reply(`Il est ${hour(Date.now())}`);
  if (c.do === 'where') {
    const k = slug(c.name), p = s.members.find(p => p !== me && slug(p.name) === k) ?? s.members.find(p => p !== me && k && (slug(p.name).startsWith(k) || k.startsWith(slug(p.name))));
    if (!p || p.lat == null || me?.lat == null) return reply(PHRASES.inconnu);
    find(p.id); return reply(`${p.name} est à ${km(Math.max(10, metres(me, p)))} de toi`);
  }
  if (c.do === 'status') { if (s.members.length === 1) return reply(PHRASES.seul); return reply(s.members.every(p => p === me || (live(p) && !status.has(p.id)) || status.get(p.id) === 'ok') ? PHRASES.complet : PHRASES.manque); }
  if (c.do === 'clear') { if (!able(s)) return reply(PHRASES.cheffile); if (post({ t: 'dest' })) reply(PHRASES.retire); return; }
  if (c.do === 'stop') { if (s.vote) return reply(PHRASES.vote); if (post({ t: 'vote', k: c.k })) reply(`Je propose un arrêt : ${STOPS[c.k]}`, PHRASES.propose); return; }
  if (solo && c.do === 'sos') urgence();
  if (solo && ['hazard', 'say', 'stop', 'sos'].includes(c.do)) return reply(c.do === 'sos' ? 'Tu roules seul, personne ne serait prévenu. En cas de danger, appelle le 112.' : 'Tu roules seul pour l’instant. Ouvre un groupe pour prévenir tes amis.', PHRASES.seul);
  if (c.do === 'hazard') { if (me?.lat == null) return reply(PHRASES.gps); if (performance.now() - warned > 3500 && post({ t: 'hazard', k: c.k })) { warned = performance.now(); reply(`Signalé au groupe : ${HAZARDS[c.k][0]}`, PHRASES.signale); } return; }
  if (c.do === 'say') { if (post({ t: 'say', k: c.k })) reply(`Envoyé au groupe : ${QUICK[c.k]}`, PHRASES.envoye); return; }
  if (c.do === 'view') { show('carte'); map.show(c.mode); paintView(); return reply(PHRASES.dessus); }
  if (c.do === 'sos') { // on confirme : un appel à l'aide déclenché par erreur affolerait tout le groupe
    if (calling()) return reply($('sos').children[0].textContent + '. En cas de danger, appelle le 112.');
    const call = () => { callHelp(); const l = link, end = performance.now() + 3500; // on ne dit « prévenu » qu'une fois l'appel confirmé
      const wait = () => { if (link !== l) return; if (l.urgent && performance.now() < end) return void setTimeout(wait, 150); reply(l.urgent ? 'Ton appel n’est pas encore parti. Je réessaie tout seul. En cas de danger, appelle le 112.' : reached() ? PHRASES.sosok : 'Personne n’est connecté pour l’instant. En cas de danger, appelle le 112.'); }; wait(); }; call.sos = true; return askHelp(call);
  }
  if (c.do === 'unknown' && c.text && brain && !demo) return think(c.text);
  if (c.do === 'help') return reply(PHRASES.aidez);
  reply(c.text ? `J’ai entendu « ${c.text} », mais je ne sais pas faire ça.` : PHRASES.compris, PHRASES.compris);
}
let asking; // « Répète » repose la question au lieu d'annuler l'appel
function askHelp(call) { reply(PHRASES.sosconfirme); pending = call; clearTimeout(asking); asking = setTimeout(() => { if (pending === call) ears.once(); }, 5200); }
function arrive(a) { if (demo) { reply(`${a.name} : dans la démo, le trajet ne change pas.`, PHRASES.demo); return; } if (travel(a, true)) chosen = performance.now(), reply(`${a.name}${a.where ? ', ' + a.where : ''}. C’est parti !`, PHRASES.okdest); }
$('ask').addEventListener('click', () => {
  if (!Ears.ok) return say('Ce navigateur ne reconnaît pas la voix', 'info', 'Essaie avec Chrome ou Safari à jour', '');
  if (!$('ears').hidden && ears.open) { ears.stop(); return hideEars(); }
  speech(null); pending = null; ears.open = Date.now() + 9000; partyMic(); ears.once(); // libère d'abord le micro du salon
});
$('earsOff').addEventListener('click', () => { pending = null; ears.stop(); hideEars(); });
const paintHands = () => { write($('sumCopilote'), ears.free ? 'Mains libres' : 'Avec le bouton'); const on = ears.free; $('hands').setAttribute('aria-checked', on); $('hands').textContent = on ? 'Activé' : 'Désactivé'; };
function hands(on) { if (on && !Ears.ok) return void write($('handsText'), 'Ce navigateur ne reconnaît pas la voix. Essaie avec Chrome ou Safari.'); ears.hands(on); paintHands(); }
$('hands').addEventListener('click', () => { hands(!ears.free); store('mainslibres', ears.free ? '1' : ''); });
paintHands();
// Proposé une seule fois, à l'arrêt, à quelqu'un qui vient de se servir du copilote.
function offerHands() {
  if (demo || solo || !state || ears.free || load('copilotevu', '') === '2' || load('mainslibres', '-') !== '-' || (myself()?.speed ?? 0) > 1.5) return;
  store('copilotevu', '2'); setTimeout(() => { if (!state || ears.free) return; say('Copilote mains libres ?', 'info', 'il écoute alors en continu ; réglable dans Menu', ''); act('Activer', () => { hands(true); store('mainslibres', ears.free ? '1' : ''); }); }, 7500);
}
function christen() { rebaptize(pilot()); if (Ears.ok) write($('handsText'), `Dis « ${pilot()} », puis ta demande.`); $('ask').lastChild.textContent = pilot(); $('pilotName').value = pilot(); }
$('pilotForm').addEventListener('submit', e => {
  e.preventDefault(); $('pilotName').blur();
  const n = $('pilotName').value.replace(/[^\p{L} '’-]/gu, '').replace(/\s+/g, ' ').trim(), bad = n ? fitName(n) : null;
  if (bad) return void ($('pilotNote').textContent = bad === 'court' ? 'Trop court : choisis un nom d’au moins quatre lettres, il sera mieux reconnu.' : 'Ce mot revient trop souvent dans les conversations. Choisis-en un autre.');
  store('nomcopilote', n && n.toLowerCase() !== 'copilote' ? n[0].toUpperCase() + n.slice(1) : ''); christen();
  $('pilotNote').textContent = `C’est noté. Dis « ${pilot()}, on arrive quand ? » pour essayer.`;
});
christen();

/* Carte */
function paintView() {
  const me = map?.mode === 'me';
  $('view').setAttribute('aria-label', me ? 'Voir tout le groupe' : 'Me suivre');
  $('viewIcon').setAttribute('d', me ? 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5' : 'M12 3l7 17-7-4-7 4z');
}
$('view').addEventListener('click', () => { map.show(map.mode === 'me' ? 'all' : 'me'); paintView(); });
$('zin').addEventListener('click', () => { map.zoomBy(1); paintView(); });
$('zout').addEventListener('click', () => { map.zoomBy(-1); paintView(); });
const sizes = new ResizeObserver(() => { for (const [k, e] of [['--foot', document.querySelector('footer')], ['--tabs', $('tabs')], ['--head', document.querySelector('header')]]) $('drive').style.setProperty(k, e.offsetHeight + 'px'); });
for (const e of [document.querySelector('footer'), $('tabs'), document.querySelector('header')]) sizes.observe(e);

/* Onglets : la carte est la fenêtre principale, les autres s'ouvrent par-dessus. */
const mark = to => { for (const b of $('tabs').children) b.dataset.tab === to ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); };
function show(to, dragged) {
  finish?.();
  if (to !== 'lieux' && !choosing) { slotting = null; clearSearch(); }
  if (tab !== to) { ears.open || hideEars(); }
  const moved = tab !== to, way = ORDER.indexOf(to) - ORDER.indexOf(tab); tab = to;
  $('drive').classList.toggle('paged', to !== 'carte');
  for (const p of document.querySelectorAll('.page')) p.hidden = p.id !== 'p-' + to;
  mark(to);
  if (to === 'lieux') paintPlaces();
  if (to !== 'carte' && moved) { if (!dragged && !calm.matches) $('p-' + to).animate([{ transform: `translateX(${Math.sign(way) * 60}px)`, opacity: .3 }, { transform: 'none', opacity: 1 }], { duration: 170, easing: 'ease-out' }); $('p-' + to).scrollTop = 0; $('t-' + to).focus({ preventScroll: true }); }
  if (state) paint();
}
// Glisser d'un menu à l'autre : la fenêtre suit le doigt. Sur la carte elle-même, le doigt déplace la carte ; on glisse sur le bandeau du bas.
const ORDER = [...$('tabs').children].map(b => b.dataset.tab), calm = matchMedia('(prefers-reduced-motion: reduce)');
let drag = null, slid = 0, finish = null;
const pageOf = t => (t && t !== 'carte' ? $('p-' + t) : null);
const slideTo = (p, x) => { if (p) p.style.transform = x == null ? '' : `translateX(${x}px)`; };
function dragStart(e) {
  finish?.();
  if (e.touches.length > 1) return dragEnd(true);
  if (!link || drag || choosing || e.target === document.activeElement && e.target.matches('input') || e.target.closest('#talk,#strip,dialog,.pin')) return;
  const t = e.touches[0]; drag = { x: t.clientX, y: t.clientY, at: e.timeStamp, dx: 0, on: false };
}
function dragMove(e) {
  if (!drag || e.touches.length > 1) return;
  const t = e.touches[0], dx = t.clientX - drag.x, dy = t.clientY - drag.y;
  if (!drag.on) {
    if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
    if (Math.abs(dx) < 14 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    drag.on = true; drag.x = t.clientX; drag.at = e.timeStamp; drag.wide = innerWidth - (matchMedia('(orientation:landscape) and (max-height:520px)').matches ? document.querySelector('footer').offsetWidth : 0); return;
  }
  const next = ORDER[ORDER.indexOf(tab) + (dx < 0 ? 1 : -1)];
  if (next !== drag.next) { const old = pageOf(drag.next); if (old) { old.hidden = true; slideTo(old); } drag.next = next; const p = pageOf(next); if (p) { if (next === 'lieux') paintPlaces(); p.hidden = false; p.scrollTop = 0; } }
  drag.dx = next ? dx : dx / 4; // au bout de la rangée, ça résiste
  slideTo(pageOf(tab), drag.dx); slideTo(pageOf(next), drag.dx + (dx < 0 ? drag.wide : -drag.wide));
  if (e.cancelable) e.preventDefault();
}
function dragEnd(cancel, e) {
  const d = drag; drag = null; if (!d?.on) return;
  slid = performance.now();
  const from = pageOf(tab), to = pageOf(d.next), side = d.dx < 0 ? 1 : -1, speed = Math.abs(d.dx) / Math.max(1, (e?.timeStamp ?? 0) - d.at);
  const go = !cancel && d.next && (Math.abs(d.dx) > d.wide * .28 || (speed > .45 && Math.abs(d.dx) > 30)), goal = tab, next = d.next;
  const clean = () => { for (const p of [from, to]) { slideTo(p); p?.classList.remove('slide'); } };
  const end = () => { if (finish !== end) return; finish = null; clearTimeout(timer); if (tab === goal) { if (go) show(next, true); else if (to) to.hidden = true; } clean(); };
  let timer; finish = end;
  if (calm.matches) return end();
  for (const p of [from, to]) p?.classList.add('slide');
  requestAnimationFrame(() => { slideTo(from, go ? -side * d.wide : 0); slideTo(to, go ? 0 : side * d.wide); });
  if (go) mark(next);
  timer = setTimeout(end, 210);
}
$('drive').addEventListener('touchstart', e => { if (e.target.closest('.page,footer')) dragStart(e); }, { passive: true });
$('drive').addEventListener('touchmove', dragMove, { passive: false });
$('drive').addEventListener('touchend', e => dragEnd(false, e)); $('drive').addEventListener('touchcancel', () => dragEnd(true));
$('drive').addEventListener('click', e => { if (performance.now() - slid < 60) { e.stopPropagation(); e.preventDefault(); } }, true); // un glissement n'est pas un appui
for (const b of $('tabs').children) b.addEventListener('click', () => { if (tab === 'carte' && b.dataset.tab === 'carte') { map?.show('me'); paintView(); } show(b.dataset.tab); });
function find(id) { const p = state?.members.find(p => p.id === id); if (p?.lat == null && lately.has(id)) { looked = id; show('carte'); refresh(); map.look(lately.get(id)); return paintView(); } if (p?.lat == null) return say('Position inconnue pour le moment', 'info', '', ''); show('carte'); if (id === state.me) map.show('me'); else if (live(p)) map.follow(id); else map.look(p); paintView(); }

$('alert').addEventListener('click', e => { if (!e.target.closest('button')) alerts.next(); }); // toucher l'annonce la ferme
/* Fiche d'une personne du convoi */
let person = null;
const them = () => state?.members.find(p => p.id === person);
let unarm;
function openPerson(id) { if (id === state?.me) return openProfile(); person = id; unarm(); if (!demo && S.key) loadFriends().then(() => { if ($('person').open) paintPerson(); }).catch(() => {}); const p = them(); if (!p) return; unarmLead(); write($('personNote'), personNote(p)); $('personFace').replaceChildren(dot(p)); $('personName').textContent = p.name; paintPerson(); $('person').showModal(); }
function paintPerson() {
  const p = them(); if (!p) return void $('person').close();
  const f = p.uid && S.friends.find(x => x.code === p.uid);
  const w = !live(p) && lately.get(p.id); $('personLast').hidden = !w; if (w) write($('personLast'), p.online ? `Connecté, mais sans position depuis ${lasting(Date.now() - w.at)}.` : `Sans nouvelles depuis ${lasting(Date.now() - w.at)}. Son écran est peut-être verrouillé, ou le réseau absent.`);
  write($('personSee'), w ? 'Dernier endroit connu' : 'Voir sur la carte'); $('personGo').hidden = !w || demo || !able();
  $('personSee').hidden = p.lat == null && !w; $('personWrite').hidden = !demo && f?.state !== 'ok'; $('personAdd').hidden = demo || !p.uid || ['ok', 'sent'].includes(f?.state); $('personOut').hidden = state.lead !== state.me || !!p.boss; paintRole(p); paintRide(p); paintRespect(p); const t = personNote(p); if (t || /^(Personne bloquée|Micro)/.test($('personNote').textContent)) write($('personNote'), t);
}
$('personSee').addEventListener('click', () => { $('person').close(); find(person); });
$('personGo').addEventListener('click', () => { const w = lately.get(person), p = them(); if (!w || !p) return; $('person').close(); if (post({ t: 'dest', name: `Dernier endroit de ${p.name}`, lat: w.lat, lon: w.lon })) show('carte'); /* pas `travel` : ce lieu n'entre pas dans les lieux récents */ });
$('personWrite').addEventListener('click', () => { const p = them(); $('person').close(); openChat(S.friends.find(x => x.code === p?.uid) ?? { code: 'DEMO' + p?.id, name: p?.name, skin: p?.skin }); });
$('personAdd').addEventListener('click', async () => { const p = them(); if (!p) return; $('personAdd').disabled = true; write($('personNote'), await addFriend(p.uid)); $('personAdd').disabled = false; if (them()) paintPerson(); });
// Rôles : le chef confie le choix du trajet à un passager, ou toute la tête du groupe. Absents si le serveur ne les connaît pas.
function paintRole(p) {
  const on = state.helper === p.id, off = demo || solo || state.helper === undefined || state.lead !== state.me; $('roles').hidden = off; if (off) return;
  $('roleHelper').setAttribute('aria-pressed', on); $('roleTail').hidden = state.tail === undefined; $('roleTail').setAttribute('aria-pressed', state.tail === p.id); $('roleLead').hidden = !p.online;
  write($('roleNote'), on ? `${p.name} peut choisir la destination et le regroupement à ta place.` : 'Serre-file : il roule en dernier. Bras droit : un passager choisit où aller.');
}
// « Je suis dans sa voiture » : proposé si aucun des deux n'est déjà passager ailleurs, ou n'a de passager à moi.
function paintRide(p) {
  const me = myself(), mine = me?.ride === p.id, hers = p.ride === state.me, b = $('personRide');
  b.hidden = demo || solo || state.helper === undefined || !(mine || hers || (!me?.ride && !p.ride && !state.members.some(x => x.ride === state.me)));
  write(b, mine ? `Je ne suis plus avec ${p.name}` : hers ? `${p.name} n’est pas dans ma voiture` : 'Je suis dans sa voiture');
}
$('personRide').addEventListener('click', () => {
  const me = myself(), p = them(); if (!me || !p) return; const mine = me.ride === p.id, hers = p.ride === me.id;
  if (!mine && !hers && me.lat != null && p.lat != null && metres(me, p) > 300) return write($('personNote'), `${p.name} est trop loin d’ici. Réessaie quand vous êtes ensemble.`);
  if (post(hers ? { t: 'ride', off: p.id } : { t: 'ride', id: mine ? null : p.id })) $('person').close();
});
$('roleTail').addEventListener('click', () => post({ t: 'tail', id: state.tail === person ? null : person }));
$('roleHelper').addEventListener('click', () => post({ t: 'helper', id: state.helper === person ? null : person }));
const unarmLead = twice($('roleLead'), 'Appuie encore', () => { post({ t: 'lead', id: person }); $('person').close(); });
unarm = twice($('personOut'), 'Appuie encore pour exclure', () => { post({ t: 'kick', id: person }); $('person').close(); });

respect({ say, send: m => post(m), state: () => state, person: them, alone: () => demo || solo, hush: () => { endTalk(true); if (party?.mic) setMic(false); }, forgetLines: ids => groupForget(ids), paint: () => { if ($('person').open) { write($('personNote'), personNote(them())); paintPerson(); } paintParty(); } });
/* Fiches */
const CROSS = 'M6 6l12 12M18 6L6 18';
for (const b of [...document.querySelectorAll('.x'), $('meetOff'), $('earsOff')]) b.innerHTML = `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${CROSS}"/></svg>`;
for (const d of document.querySelectorAll('dialog')) { d.querySelector('.x')?.addEventListener('click', () => d.close()); d.addEventListener('click', e => { if (e.target === d) d.close(); }); }
$('pill').addEventListener('click', () => show('convoi'));
$('tripsOpen').addEventListener('click', () => { listTrips(); $('trips').showModal(); });
$('chat').addEventListener('click', () => $('messages').showModal()); $('report').addEventListener('click', () => $('hazards').showModal());
$('limits').append(...LIMITS.map(v => { const b = button(km(v).replace(',0', ''), () => post({ t: 'limit', limit: v })); b.value = v; return b; }));
/* Réglages, gardés sur ce téléphone */
// Un choix parmi quelques boutons.
function choice(id, key, options, base, done) {
  $(id).append(...Object.entries(options).map(([k, l]) => { const b = button(l, () => { store(key, k); show(); done?.(k); sums(); }); b.value = k; return b; }));
  const show = () => { for (const b of $(id).querySelectorAll('button')) b.setAttribute('aria-pressed', b.value === load(key, base)); };
  show(); return show;
}
// Un interrupteur Oui / Non.
function toggle(b, key, base, done) {
  const show = () => { const on = load(key, base) === '1'; b.setAttribute('aria-checked', on); b.textContent = on ? 'Oui' : 'Non'; };
  b.addEventListener('click', () => { store(key, load(key, base) === '1' ? '0' : '1'); show(); done?.(); sums(); }); show();
}
const COLORS_OF = { auto: 'Auto', jour: 'Jour', nuit: 'Nuit' }, VOLUMES = { bas: 'Bas', moyen: 'Moyen', fort: 'Fort' };
const quiet = () => load('dangers', '').split(',').filter(Boolean);
const mapPrefs = () => ({ flat: load('vue', '3d') === '2d', north: load('nord', '0') === '1', zoom: load('zoomauto', '1') === '1' });
// En automatique, la carte suit le soleil là où tu es : claire, dorée quand il est bas, sombre.
function daylight() {
  if (!map) return;
  const me = state?.members.find(p => p.id === state.me), c = me?.lat != null ? me : { lat: 46.6, lon: 2.4 }, pick = load('couleurs', 'auto');
  map.theme(pick !== 'auto' ? pick : demo ? 'doree' : light(sun(c.lat, c.lon), map.light)); // la démo s'ouvre au coucher du soleil
}
setInterval(daylight, 60_000);
const remap = () => { if (!map) return; map.tune(mapPrefs()); paintView(); };
function sums() {
  const v = load('voix', 'tout'), off = quiet().length;
  write($('sumSon'), VOICES[v] + (v === 'muet' ? '' : `, volume ${VOLUMES[load('volume', 'fort')].toLowerCase()}`)); write($('voicesNote'), VOICE_NOTES[v]);
  write($('sumCarte'), `${COLORS_OF[load('couleurs', 'auto')]}, ${load('vue', '3d') === '2d' ? 'à plat' : 'en relief'}`);
  write($('sumDangers'), off ? `${5 - off} sur 5` : 'Tous'); paintHands();
  $('mute').replaceChildren(icon(v)); $('mute').setAttribute('aria-label', v === 'muet' ? 'Remettre la voix' : 'Couper la voix');
}
const spoken = k => { if (k === 'muet') speech(null); else loadVoice(); };
const voices = choice('voices', 'voix', VOICES, 'tout', spoken);
choice('volume', 'volume', VOLUMES, 'fort', async () => { mix(); if (!aloud || load('voix', 'tout') === 'muet') return; aloud.stop(); await aloud.load(timbre()); if (aloud.ready) aloud.play(['test'], true); });
ownMic(); tryMic({ ctx: () => { unlock(); return sound; }, mode: audioMode, quiet: q => (q ? (speech(null), ears?.pause(true)) : hush()), busy: () => party || pressing ? 'Quitte d’abord le salon vocal.' : myself()?.speed > 2 ? 'À faire à l’arrêt.' : '' });
choice('colors3', 'couleurs', COLORS_OF, 'auto', daylight);
choice('tilt', 'vue', { '3d': 'En relief', '2d': 'À plat' }, '3d', remap);
toggle($('zoomAuto'), 'zoomauto', '1', () => { remap(); if (map) map.zoom = null; }); toggle($('northUp'), 'nord', '0', remap);
$('warns').append(...Object.entries(HAZARDS).map(([k, [l]]) => {
  const b = el('button'), row = el('div', 'goal'); b.type = 'button'; b.setAttribute('role', 'switch'); b.setAttribute('aria-label', l);
  const show = () => { const on = !quiet().includes(k); b.setAttribute('aria-checked', on); b.textContent = on ? 'Oui' : 'Non'; };
  b.addEventListener('click', () => { const q = quiet(); store('dangers', (q.includes(k) ? q.filter(x => x !== k) : [...q, k]).join()); show(); sums(); });
  show(); row.append(el('span', '', l), b); return row;
}));
// Bouton son sur la carte : un appui coupe la voix, un autre la remet comme avant.
$('mute').addEventListener('click', () => {
  const was = load('voix', 'tout'), back = load('avant', 'tout'), v = was !== 'muet' ? 'muet' : VOICES[back] && back !== 'muet' ? back : 'tout';
  if (was !== 'muet') store('avant', was);
  store('voix', v); voices(); spoken(v); sums();
  if (performance.now() > red) say(v === 'muet' ? 'Voix coupée' : 'Voix remise', 'info', VOICE_NOTES[v], '');
});
sums();
addEventListener('veille', () => setTimeout(() => { if (link && performance.now() > red) say('Garde l’écran allumé', 'info', 'Ton téléphone refuse de le faire seul, souvent à cause de l’économie de batterie', ''); }, 3000));
$('timbres').append(...Object.entries(TIMBRES).map(([k, l]) => { const b = button(l, async () => {
  store('timbre', k); tones(); if (!aloud) return;
  b.classList.add('wait'); aloud.stop(); await aloud.load(k); b.classList.remove('wait');
  if (timbre() !== k) return;
  if (aloud.failed) return say('Cette voix ne se charge pas', 'info', 'Vérifie ta connexion', '');
  aloud.play(['test'], true);
}); b.value = k; return b; }));
function tones() { for (const b of $('timbres').querySelectorAll('button')) b.setAttribute('aria-pressed', b.value === timbre()); }
tones();
$('drop').addEventListener('click', () => { link?.drop(); show('carte'); });
twice($('leave'), 'Appuie encore pour terminer', () => { if (!link) return; const crew = demo || solo ? [] : state?.members.filter(p => p.id !== state.me && p.online) ?? []; crew.length ? part(link, ws => farewell(ws, crew)) : link.leave(); quit('', true); });
$('leave').addEventListener('click', e => { if (calling() && e.currentTarget.classList.contains('sure')) e.currentTarget.textContent = 'Arrêter ton appel et quitter ?'; });
// Bouton retour du téléphone : ferme la fiche ou revient à la carte au lieu de quitter le trajet.
addEventListener('popstate', () => {
  if (!link || linked()) return; // un lien touché n'est pas un retour : « hashchange » s'en occupe
  history.pushState(null, '', location.href);
  const top = [...document.querySelectorAll('dialog[open]')].at(-1);
  if (top) top.close(); else if (choosing) { slotting = null; pick(null); map.show('me'); paintView(); } else if (tab !== 'carte') show('carte'); else say(solo ? 'Pour quitter, ouvre Menu' : 'Pour quitter, ouvre Groupe', 'info', solo ? 'puis Terminer le trajet' : 'puis Quitter le groupe', '');
});
$('invite').addEventListener('click', async () => {
  if (!state) return;
  const url = new URL('.', location.href).href + '#' + state.code, done = t => { $('invite').textContent = t; setTimeout(label, 2000); };
  if (!demo && navigator.share) { try { await navigator.share({ title: 'Rejoins mon groupe', text: `Code : ${state.code}`, url }); } catch {} return; }
  try { await navigator.clipboard.writeText(demo ? state.code : url); done('Copié'); } catch { done('Appuie longuement sur le code pour le copier'); }
});
$('qrShow').addEventListener('click', () => showQr($('qr').hidden));
function showQr(on) {
  $('qr').hidden = !on; $('qrShow').setAttribute('aria-expanded', on); $('qrShow').textContent = on ? 'Cacher le QR code' : 'Montrer le QR code';
  if (on && state) drawQr();
}
let qrOf = '';
async function drawQr() {
  const text = new URL('.', location.href).href + (demo ? '' : '#' + state.code); if (qrOf === text) return;
  const { default: qrcode } = await import('./vendor/qrcode.mjs'), q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
  $('qr').innerHTML = `<svg viewBox="0 0 ${n + 8} ${n + 8}" role="img" aria-label="QR code pour rejoindre le groupe" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n + 8}v${n + 8}H0z"/><path fill="#0c0a12" d="${d}"/></svg>`; qrOf = text;
}
function label() { $('invite').textContent = demo ? 'Copier le code' : 'Inviter des amis'; }

/* Historique et affiche */
let shown = null, picture = null, shot = null; // shot : photo choisie pour l'affiche, oubliée à la fermeture
function countTrips() { const n = trips().length; $('history').lastChild.textContent = n ? `Trajets (${n})` : 'Trajets'; }
const SVG = 'http://www.w3.org/2000/svg';
// Le vrai tracé en petit, sans le début ni la fin (souvent la maison).
function sketch(pts, w = 96, h = 64, box) {
  const s = document.createElementNS(SVG, 'svg'), p = document.createElementNS(SVG, 'path'), Q = outline(trimmed(pts, 500), box ?? { x: w / 2, y: h / 2, w: w - 28, h: h - 24 });
  s.setAttribute('viewBox', `0 0 ${w} ${h}`); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'sketch');
  if (Q.length > 1) { p.setAttribute('d', 'M' + Q.map(q => q.map(v => v.toFixed(1)).join(' ')).join('L')); p.setAttribute('pathLength', '1'); s.append(p); }
  return s;
}
function listTrips() {
  const l = trips(), real = l.filter(t => !t.demo), sum = k => real.reduce((a, t) => a + t[k], 0);
  $('totals').hidden = !real.length; $('totals').replaceChildren(...[[time(sum('ms')), 'sur la route'], [km(sum('m')), 'parcourus'], [String(real.length), real.length > 1 ? 'trajets' : 'trajet']].map(([v, t]) => { const d = el('div'); d.append(el('b', '', v), el('span', '', t)); return d; }));
  const crew = bande(l).slice(0, 8); $('crew').hidden = !crew.length; $('crewList').replaceChildren(...crew.map(e => { const li = el('li'); li.append(el('b', '', e.name), el('span', '', summary(e))); return li; }));
  $('tripList').replaceChildren(...l.map(t => { const li = el('li'), d = new Date(t.start), when = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) }); li.append(button([sketch(t.pts), el('b', '', title(t)), el('span', '', `${t.demo ? 'Démo, ' : ''}${when} · ${time(t.ms)} · ${km(t.m)}`)], () => openTrip(t))); return li; }));
  if (!l.length) $('tripList').append(el('li', 'first', 'Ta première virée s’affichera ici'));
}
$('history').addEventListener('click', () => { listTrips(); $('trips').showModal(); });
async function openTrip(t, fresh) {
  shown = t; shot = null; $('shotFile').value = '';
  $('rt').textContent = t.lost ? 'Trajet terminé, mais pas enregistré : mémoire du téléphone pleine' : fresh ? 'Trajet terminé' : title(t);
  const lag = laggard(t);
  $('poster').alt = `${publicTitle(t)} : ${km(t.m)} en ${time(t.ms)}, dont ${time(t.ms - t.stopped)} en roulant.`;
  $('recapNote').textContent = [together(trips(), t), lag && `Le plus souvent décroché : ${lag[0]}`].filter(Boolean).join('. ');
  $('again').hidden = !server || demo || !t.friends.length || !!t.demo;
  if (!$('recap').open) $('recap').showModal();
  await paintPoster();
}
let painting = 0;
async function paintPoster() {
  const t = shown, n = ++painting, began = performance.now(); picture = null; $('poster').removeAttribute('src'); $('frame').querySelector('svg')?.remove(); if (!shot) $('frame').prepend(sketch(t.pts, 1080, 1920, ROUTE_BOX)); $('share').disabled = true; $('shot').textContent = shot ? 'Enlever la photo' : 'Votre photo';
  const blob = await poster(t, shot); if (n !== painting || !blob) return; picture = blob;
  const r = new FileReader(); r.onload = () => { $('frame').style.setProperty('--wait', `${Math.max(0, 1300 - performance.now() + began)}ms`); $('poster').src = r.result; $('share').disabled = false; }; r.readAsDataURL(picture);
}
$('shot').addEventListener('click', () => { if (!shot) return $('shotFile').click(); shot = null; $('shotFile').value = ''; paintPoster(); });
$('shotFile').addEventListener('change', async () => {
  const f = $('shotFile').files[0], t = shown; if (!f) return;
  try { const i = await openPhoto(f); if (shown !== t || !$('recap').open) return; shot = i; await paintPoster(); } catch { $('recapNote').textContent = 'Cette image ne s’ouvre pas. Essaie une autre photo.'; }
});
$('recap').addEventListener('close', () => { shot = null; });
$('again').addEventListener('click', () => again(shown));
const posterName = () => picture?.type === 'image/jpeg' ? 'viree.jpg' : 'viree.png';
async function saveFile(name, blob, b, was) {
  const done = t => { b.textContent = t; setTimeout(() => { b.textContent = was; }, 2500); };
  if (window.claude?.use) { try { const d = await window.claude.use('downloads'); if (d) { await d.save({ filename: name, data: blob }); done('Enregistré'); } } catch {} return; }
  const a = el('a'), url = URL.createObjectURL(blob); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000); done('Enregistré');
}
$('gpx').addEventListener('click', () => {
  const pts = trimmed(shown.pts, shown.m); if (pts.length < 2) return void ($('gpx').textContent = 'Trajet trop court');
  const x = s => s.replace(/[<>&"]/g, c => `&#${c.charCodeAt(0)};`);
  saveFile('trajet.gpx', new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Rallypote" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${x(publicTitle(shown))}</name><trkseg>${pts.map(([lon, lat]) => `<trkpt lat="${lat}" lon="${lon}"/>`).join('')}</trkseg></trk></gpx>`], { type: 'application/gpx+xml' }), $('gpx'), 'Enregistrer le tracé (GPX)');
});
$('share').addEventListener('click', async () => {
  const f = new File([picture], posterName(), { type: picture.type }), done = t => { $('share').textContent = t; setTimeout(() => { $('share').textContent = "Partager l'affiche"; }, 2500); };
  try {
    if (navigator.canShare?.({ files: [f] })) return await navigator.share({ files: [f] });
  } catch (e) { if (e.name === 'AbortError') return; }
  if (window.claude?.use) {
    try { const d = await window.claude.use('downloads'); if (d) { await d.save({ filename: posterName(), data: picture }); return done('Enregistrée'); } } catch { return; }
    return done("Appuie longuement sur l'affiche pour l'enregistrer");
  }
  const a = el('a'); a.href = $('poster').src; a.download = posterName(); a.click(); done('Enregistrée');
});
twice($('erase'), 'Appuie encore pour supprimer', () => { forget(shown.id); $('recap').close(); countTrips(); if ($('trips').open) listTrips(); });
