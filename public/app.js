import { moving } from './arrive.js'; // en premier : il range les réglages venus de l'ancienne adresse
import { metres, km, live, watch, carpool, remaining, along, against, abreast, ahead, onRoad, timeLeft } from './logic.js';
import { Rear } from './ferme.js';
import { fresher, way, sameWay, keeps, strays, Stray, blind } from './guidage.js';
import { find as findHalt, label as haltLabel } from './halte.js';
import { qr } from './qr.js';
import { Live, kept, pledge, since } from './live.js';
import { mine as myCall, spotOf, aged, lasting, openUrgence, OLD } from './urgence.js';
import { Demo, SPEEDUP } from './demo.js';
import { CarMap, sun, light, lib } from './map.js';
import { Talk } from './talk.js';
import { chosen as ownMic, tryMic } from './micro.js';
import { Gate, pack, open as unfold } from './salon.js';
import { Trip, recover, usual, trips, forget, time, title, publicTitle, poster, laggard, trimmed, outline, ROUTE_BOX } from './trip.js';
import { inFrance } from './france.js';
import { helpSheet, newsRow, opinionSheet } from './aide.js';
import { yearly, yearPoster, openSouvenir, sendPicture } from './souvenirs.js';
import { newThanks, part, bande, together, summary, openPhoto } from './bande.js';
import { natif, dire, quand, fond } from './natif.js';
import { musique, sonne } from './musique.js';
import { icon, line, solid } from './icons.js';
import { garage, garageChanged, thumb, shown as rides } from './garage.js';
import { model, KINDS } from './voitures.js';
import { installable, offer as offerApp } from './install.js';
import { desk } from './bureau.js';
import { agreed, accept, consent, forget as noAccord } from './accord.js';
import { look, openInvite, closeInvite, deadInvite, isDead, deadText, invitedNow } from './invite.js';
import { micHelp, placeHelp, placeAnswer } from './position.js';
import { outings, outingLink, openOuting, toMeet, again, paintOutings } from './outing.js';
import { Announcements } from './annonces.js';
import { Voice, TIMBRES, PHRASES, turning, script, slug, who as naming, phoneVoice } from './voice.js';
import { S, start as social, avatar, myFace, rename, ensure, addFriend, invitePal, saveCar, loadFriends, groupLine, groupReset, groupForget, openProfile, openChat, ask, hub, refresh as refreshMe } from './social.js';
import { paint as paintAcces } from './acces.js';
import { respect, respectState, respectReset, paintRespect, personNote, heed, isBlocked, openFlag, paintChat } from './respect.js';
import { Ears, understand, answer, rebaptize, fitName } from './assistant.js';

const $ = id => document.getElementById(id);
const CODE = 8;
const COLORS = ['#ffd23f', '#ff6fae', '#5be08f', '#b39bff', '#ff8a4d', '#6cc4ff', '#dcec5a', '#f3a6ff'];
const COLOR_NAMES = ['jaune', 'rose', 'vert', 'violet', 'orange', 'bleu', 'citron', 'mauve'];
const VEHICLES = { auto: 'Voiture', moto: 'Moto', van: 'Van', scoot: 'Scooter' };
const LIMITS = [500, 1000, 2000, 5000];
const QUICK = { essence: "Besoin d'essence", pause: 'On fait une pause ?', attendez: 'Attendez-moi', devant: 'Passez devant', ok: 'Tout va bien', merci: 'Merci' };
const ORDERS = { arret: 'On s’arrête au prochain endroit sûr', repart: 'On repart' }; // consignes : chef de file ou bras droit seulement
const STOPS = { essence: 'Essence', cafe: 'Café', manger: 'Manger', toilettes: 'Toilettes' };
const HAZARDS = { controle: ['Zone de prudence', 'Zone de prudence', 'une zone de prudence'], accident: ['Accident', 'Accident', 'un accident'], objet: ['Objet sur la route', 'Objet sur la route', 'un objet sur la route'], bouchon: ['Bouchon', 'Bouchon', 'un bouchon'], travaux: ['Travaux', 'Travaux', 'des travaux'], glisse: ['Ça glisse', 'Ça glisse', 'une route glissante'] };
const VOICES = { tout: 'Toutes', important: 'Importantes', alertes: 'Alertes seules', muet: 'Aucune' };
const VOICE_NOTES = { tout: 'Virages, alertes, messages et nouvelles du groupe.', important: 'Virages et alertes.', alertes: 'Quelqu’un décroche, danger ou appel à l’aide. Pas de virages.', muet: 'Aucune voix. Les bips des alertes restent.' };
const LOUD = { bas: .35, moyen: .65, fort: 1 };
const REFUSED = { gone: 'Ce groupe n’existe plus. Crée-en un nouveau et renvoie le code.', removed: 'Le chef de file t’a retiré du groupe.', ended: 'Ce groupe est terminé. Crée-en un nouveau.', code: "Ce code n'existe pas. Vérifie les huit caractères avec ton groupe.", full: 'Ce groupe est complet. Réessaie quand quelqu’un sera parti.', closed: 'L’entrée de ce groupe est fermée. Demande au chef de file de la rouvrir.', slow: 'Trop d’essais. Attends une minute puis recommence.', elsewhere: 'Ton groupe est ouvert dans un autre onglet.' };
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
const mine = { car: load('vehicule', 'auto'), color: Number(load('couleur', Math.floor(Math.random() * COLORS.length))) };
if (!VEHICLES[mine.car]) mine.car = 'auto';
mine.model = model(load('modele'))?.id ?? KINDS[mine.car]; mine.car = model(mine.model).kind; mine.paint = !load('peinture') ? rides(mine).paint : rides({ ...mine, paint: Number(load('peinture')) }).paint;
if (!COLORS[mine.color]) mine.color = 0;
function radios(box, list, key, saved) {
  const all = list.map(([v, label, kid]) => { const b = button(kid ?? [], () => { mine[key] = v; store(saved, v); show(); if (link && solo) { Object.assign(link.hello, mine); link.keep(); link.send({ t: 'face', key: S.key ?? undefined, ...mine }); } }); b.setAttribute('role', 'radio'); b.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = all.findIndex(a => a[1] === b), n = all[(i + d + all.length) % all.length][1]; n.click(); n.focus(); }); b.setAttribute('aria-label', label); return [v, b]; });
  const show = () => { for (const [v, b] of all) { b.setAttribute('aria-checked', v === mine[key]); b.tabIndex = v === mine[key] ? 0 : -1; }  };
  box.append(...all.map(a => a[1])); show();
}
radios($('colors'), COLORS.map((c, i) => { const s = el('span'); s.style.background = c; return [i, COLOR_NAMES[i], s]; }), 'color', 'couleur');
garage({
  mine, account: () => S.account, keepCar: c => saveCar(c), purse: () => S.garage, ads: () => ads, ask: (p, b) => ask(p, b), sync: () => refreshMe(), say: (t, more) => say(t, 'info', more),
  rolling: () => !demo && !!here && Date.now() - here.at < 15_000 && here.speed > 1.5,
  save() { store('modele', mine.model); store('peinture', mine.paint ?? ''); store('vehicule', mine.car); if (link) { const { car, model, paint } = mine; Object.assign(link.hello, { car, model, paint }); link.keep(); link.send({ t: 'face', key: S.key ?? undefined, car, model, paint }); if (state) refresh(); } },
});
const clean = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE);
// Lien entier collé, ou message avec le lien dedans : on n'en garde que le code.
const codeIn = t => /#([a-z0-9]{8})(?![a-z0-9])/i.exec(t)?.[1] ?? (/[/:]/.test(t) ? '' : t);
$('code').addEventListener('input', () => { const t = $('code').value; $('code').value = clean(codeIn(t)); if (t.length > 20) $('err').textContent = $('code').value ? '' : 'Je ne trouve pas de code dans ce que tu as collé.'; });
// Lien d'ami (#a=CODE) : il n'interrompt rien. La demande attend que l'application soit prête, et rien ne part sans un appui.
let palWait = 0;
function takePal() {
  const code = /^#a=([A-Z0-9]{7})$/i.exec(location.hash)?.[1]?.toUpperCase(); if (!code) return false;
  history.replaceState(null, '', location.pathname + location.search + (link && !solo && !demo && state ? '#' + state.code : ''));
  clearInterval(palWait); palWait = setInterval(() => { if (!agreed() || !socialized || document.querySelector('dialog[open]')) return; clearInterval(palWait); invitePal(code); }, 400); return true;
}
let hash = '', byOuting = false; // byOuting : arrivé par le lien d'une sortie, l'accord attend que l'invitation soit lue
function invited() { // invité par un lien : rejoindre devient le bouton principal
  const o = outingLink(); if (o) { byOuting = true; openOuting(o); $('outing').addEventListener('close', () => { setTimeout(() => { byOuting = false; if (!link && !down && !starting && !document.querySelector('dialog[open]')) begin(); }, 600); }, { once: true }); return history.replaceState(null, '', location.pathname); }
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
  if (takePal()) return;
  if (link && !solo && !outingLink()) return otherGroup(linked());
  if (link && solo && !outingLink()) { if (clean(location.hash.slice(1)).length !== CODE) return; const to = location.hash; dropSolo(); history.replaceState(null, '', to); }
  if (!link || outingLink()) invited();
});

/* Seul au volant : l'application s'ouvre directement sur la carte. En coulisses, c'est un groupe d'une personne, dont le code reste caché tant qu'on ne l'ouvre pas aux autres. */
let carry = null; // destination choisie seul, à remettre après un changement de groupe ou une coupure
const reprise = natif && new URLSearchParams(location.search).has('reprise'); // Android a dû recréer la page en route : on retourne au groupe sans demander
let want = new URLSearchParams(location.search).get('va'); if (want || reprise) history.replaceState(null, '', location.pathname + location.hash); // raccourci de l'icône : Maison, Travail, Créer un groupe
let solo = false, word = null; // word : phrase à dire une fois la carte prête
const whoami = () => ({ name: myName() || 'Moi', ...mine, skin: S.me.skin, ...(S.key && { key: S.key }) });
function startSolo() { if (link || !server) return; solo = true; $('code').value = ''; $('err').textContent = ''; go('create', '', whoami()); }
const begin = () => { if (agreed() || !desk(startSolo)) startSolo(); }; // premier passage sur un ordinateur : le téléphone d'abord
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
  if (!name) { show('convoi'); return void nameless(); }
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
let ads = false; // le serveur accepte-t-il les vidéos à récompense ? (éteint par défaut)
let brain = false; // le serveur a-t-il une IA branchée ?
// 404 : page d'essai sans serveur, donc démo. Autre échec : le serveur existe mais ne répond pas.
const probe = () => fetch('api/health', { cache: 'no-store' }).then(r => r.ok ? r.json() : { down: r.status !== 404 }).catch(() => ({ down: true })).then(h => {
  if (h?.app) fetch('api/infos', { cache: 'no-store' }).then(r => r.json()).then(i => { $('opinion').hidden = !i.reports; newsRow(i.news ?? 0); $('version').textContent = i.version ? `Version ${i.version}.` : ''; }).catch(() => {});
  server = h?.app === 'convoi' || (server && !!h?.down); down = !!h?.down; brain = !!h?.ia; ads = !!h?.pub; setTimeout(() => moving(h?.home, link && !solo), 1500); if (server && !down) store('serveur', '1');
  if (!down) $('home').classList.remove('boot');
  $('try').hidden = !server && !down; if (server) installable();
  if (!h?.down && !socialized) { socialized = true; social({ acces: paintAcces, trips: paintOutings, garage: garageChanged, changed: faceChanged, synced: faceChanged, group: (t, n, done) => demo ? (groupLine({ id: Math.random(), text: t, at: Date.now() }, true), true) : link?.ws?.readyState === 1 && sure({ t: 'chat', text: t, n }, done), unsent: () => say('Message pas confirmé', 'info', 'il t’attend dans la discussion', ''), flag: openFlag, chat: paintChat, save: saveFile }, !server); outings({ places, name: n => { $('name').value ||= n; rename(n); }, join: code => { if (link && !solo) return say('Termine d’abord ce trajet', 'info'); for (const d of document.querySelectorAll('dialog[open]')) d.close(); $('code').value = code; enter('join'); }, create: async o => { if (link && !solo) return say('Termine d’abord ce trajet', 'info'); for (const d of document.querySelectorAll('dialog[open]')) d.close(); $('name').value ||= S.me.name; starting = o; await enter('create'); if (!link || solo) { starting = null; if (solo && link && $('err').textContent) show('convoi'); } }, // rien ne s'est ouvert : la sortie est oubliée, sinon le prochain groupe s'y rattacherait
    say: (t, more) => say(t, 'info', more), grouped: () => !!link && !solo, rolling: () => !!here && Date.now() - here.at < 15_000 && here.speed > 2.8, go: a => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); if (link) return void travel(a); carry = a; startSolo(); } }); invited(); if (link && (S.key || S.me.name)) attach(); }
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
    if (recent(last, 12)) { const back = () => { $('rejoin').hidden = true; if (link && !solo) return; if (link) dropSolo(); solo = false; go('join', last.code, whoami(), last.token); }; const c = pledge(last.token); if ((c?.on || c?.sent) && Date.now() - c.at < OLD || reprise) return back(); /* un appel à l'aide en attente : on y retourne sans demander */ $('rejoin').hidden = false; $('rejoin').onclick = back; if (!mineAgain) backTo = back; }
    if (mineAgain) { solo = true; return void go('join', alone.code, whoami(), alone.token); }
    return byOuting ? (agreed() ? startSolo() : undefined) : void offerApp().then(begin);
  }
  if (resume) solo = old.code !== opened;
  if (resume) go('join', old.code, { name: old.name, ...mine, color: old.color, skin: S.me.skin, ...(S.key && { key: S.key }) }, old.token); // page rechargée en route
}
takePal(); // avant tout le reste : son code ne doit pas passer pour celui d'un groupe
// Déjà venu : on ouvre la carte tout de suite, sans attendre que le serveur gratuit se réveille.
if (load('serveur', '') === '1' && !outingLink() && clean(location.hash.slice(1)).length !== CODE) Promise.resolve().then(() => { server = true; resumeOnce(); });
let ready = probe().then(() => { resumeOnce(); countTrips(); if (down) retry(); });
if (!outingLink() && clean(location.hash.slice(1)).length === CODE) invited(); // sans attendre que le serveur se réveille
// Le serveur gratuit peut mettre une minute à se réveiller : on réessaie tout seul.
const WAITING = 'Connexion au serveur…';
function retry() { if (!$('err').textContent) $('err').textContent = WAITING; setTimeout(() => { if (link && socialized) return; ready = probe().then(() => { if (down) return retry(); if ($('err').textContent === WAITING) $('err').textContent = ''; resumeOnce(); }); }, 2500); }

$('start').addEventListener('submit', e => { e.preventDefault(); if (document.activeElement === $('name') && !$('code').value) return $('name').blur(); enter('join'); });
// Depuis la carte, le groupe s'ouvre dans l'appui même : le téléphone accepte alors d'ouvrir aussitôt sa fenêtre d'envoi. Pas pour une sortie prévue, dont les amis sont déjà prévenus.
$('create').addEventListener('click', () => { const send = link && solo && !starting && navigator.share; unlock(); enter('create'); if (send && link && !solo) $('invite').click(); });
// Prénom oublié : la phrase se met juste sous le champ, et part dès qu'on écrit.
function nameless() { $('start').querySelector('.who-row').after($('err')); $('err').textContent = 'Écris ton prénom pour que tes amis te reconnaissent.'; $('name').focus(); }
function named() { const row = $('start').querySelector('.join'); if (row.nextElementSibling === $('err')) return; $('err').textContent = ''; row.after($('err')); }
$('name').addEventListener('input', named);
for (const b of ['try', 'deskTry']) $(b).addEventListener('click', () => enter('create', true));

// Le navigateur n'autorise le son et la voix qu'après un appui, y compris après un rechargement en route.
// Sur iPhone c'est le relâchement du doigt qui compte, et la voix se débloque à part.
let voiced = false;
function unlock() {
  try { if (sound?.state !== 'running') sonne(); if (!sound) { audioMode(); sound = new AudioContext(); } if (sound.state !== 'running') sound.resume(); } catch {}
  talk ??= sound && new Talk(sound, b => { if (listen?.push(unfold(b), false, gpsTalks()).length) voicedAt = performance.now(); if (talkers.includes(state?.me)) link?.sound(link.light ? lighter(b) : b); });
  if (sound && !aloud) { aloud = new Voice(sound); const play = aloud.play; aloud.play = (...a) => { sonne(); return play.apply(aloud, a); }; mix(); loadVoice(); }
  if (voiced) return;
  try { const u = new SpeechSynthesisUtterance('ok'); u.volume = 0; u.lang = 'fr-FR'; u.onstart = () => { voiced = true; }; speechSynthesis.speak(u); } catch {}
}
for (const ev of ['pointerup', 'keyup']) addEventListener(ev, unlock);
// Une voix entière pèse 11 Mo, et l'hébergement gratuit en donne 5 000 par mois à tout le monde. Le paquet du guidage (2,5 Mo) n'est donc chargé que
// quand on roule vers une destination, ou s'il est déjà sur ce téléphone ; celui du groupe et les prénoms (0,3 Mo), dès qu'on est deux. Le reste, morceau par morceau.
// La première carte passe avant : la voix attend qu'elle soit dessinée, huit secondes au plus (d'ici là, celle du téléphone).
let roomy = false;
function mapFirst(m) { const go = () => { if (!roomy) { roomy = true; loadVoice(); } }; m.once('idle', go); setTimeout(go, 8000); }
function loadVoice() {
  const v = load('voix', 'tout'); if (!aloud) return; aloud.pick(timbre()); if (!link || !roomy || v === 'muet' || !aloud.open) return;
  if (!solo && state?.members.length > 1) { aloud.load('groupe'); const n = state.members.filter(p => p.id !== state.me).map(p => naming(p.name)); if (!aloud.has(n)) aloud.want(n); }
  if (v === 'alertes' || !state?.dest || there || aloud.packs.noyau) return; // sans les virages, les alertes se demandent une par une
  if (here?.speed > 2) aloud.load(); else { const a = aloud, id = a.id; if (a.looked !== id) { a.looked = id; a.kept().then(ok => { if (ok && a.id === id) a.load(); }); } }
}
// iPhone, première destination : dit une seule fois, à l'arrêt.
const muted = 'Sur iPhone, enlève le mode silencieux, sinon tu n’entends pas le GPS.', iphone = !!navigator.audioSession && !natif;
function hint(me) { if (!iphone || demo || !state.dest || !sound || (me?.speed ?? 0) > 1.5 || load('voix', 'tout') === 'muet' || load('silence', '')) return; store('silence', '1'); say('Enlève le mode silencieux', 'info', 'sinon tu n’entends pas le GPS. Ta musique, elle, continue', ''); }
let grain = 0; const lighter = b => { const p = pack(unfold(b), grain); grain = p.i; return p.bytes; }; // talkie : moitié moins de données
// iPhone : « ambient » laisse jouer Spotify ou Apple Music, que « playback » arrêtait au premier appui. En échange, le mode silencieux coupe aussi le GPS : on le dit.
function audioMode(type = 'ambient') { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch {} }

async function enter(what, simulate) {
  if (link && solo && what === 'create') return openGroup();
  await ready;
  if (down && !simulate) { await (ready = probe()); if (down) { $('err').textContent = 'Le serveur ne répond pas. Vérifie ta connexion et réessaie.'; return; } if (!link) resumeOnce(); }
  if (link && !solo) return;
  const name = $('name').value.trim() || (simulate ? '' : S.me.name ?? ''), code = clean($('code').value);
  named(); $('err').textContent = ''; if (name) $('name').value = name;
  if (solo && link && (!name || code.length !== CODE)) show('convoi');
  if (!name && !simulate) return nameless();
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
let opening = null;
async function go(what, code, who, token, simulate = false) {
  if (link) return;
  if (!simulate && !agreed()) { if (!await consent()) { if (!link) { solo = false; starting = null; $('home').classList.remove('boot'); settle(); } return; } if (link) return; }
  if (!window.maplibregl) { const mine = opening = {}; try { await lib(); } catch { if (opening === mine && !link) { solo = false; starting = null; $('home').classList.remove('boot'); settle(); $('err').textContent = 'La carte ne s’est pas chargée. Vérifie ta connexion et réessaie.'; } return; } if (link || opening !== mine) return; } // deux demandes pendant l'attente : la dernière gagne
  demo = simulate;
  if (!demo && !(isSecureContext && navigator.geolocation)) { $('err').textContent = "La position n'est pas disponible : ouvre l'application en https."; return; }
  const on = { state: onState, event: onEvent, sound: b => hear(b), refused, fix: p => { roll(p); here = { ...p, at: Date.now() }; if (state) refresh(); else map?.update([{ id: 'moi', name: 'Toi', mine: true, ...mine, color: COLORS[mine.color], ...p }]); }, link: ok => { $('pill').classList.toggle('off', !ok); if (ok) offRoad = ''; warn('net', ok ? '' : link?.crowd ? CROWD : offRoad ? offRoad : !here || !state ? 'Connexion perdue. Nouvel essai en cours…' : netText()); if (!ok) { if (hail) hail.lost = true; endTalk(true); setTalkers([]); } else if (party) tellParty(); }, gps: (ok, no, rough, off) => { if (guessing && !no && !off && !(here && Date.now() - here.at < 4000)) return; if (ok) unseen = false; denied = !ok && !!no; placeAnswer(ok); warn('gps', ok || (no && unseen) ? '' : off ? 'La localisation du téléphone est éteinte. Allume-la dans ses réglages.' : no ? (solo ? 'Position refusée' : 'Le groupe ne te voit pas') : rough > 1000 ? 'Position trop vague. Active la position exacte.' : rough ? 'Signal GPS trop faible pour te situer.' : 'Signal GPS introuvable pour le moment.'); } };
  denied = unseen = framed = renewed = false; looked = null; lately.clear(); lostCalls.clear(); going.clear(); replies.clear(); closeInvite();
  rear.clear(); rearNow = null; status = new Map(); known = new Set(); coming.clear(); still.clear(); hail = null; newcomer = what === 'join' && !token; told = new Set(); helped = new Set(); joined = arrived = there = false; warns = {}; warn(); path = own = facing = here = base = before = halt = null; guessing = false; astray = new Map(); queued = 0; stray.clear(); drift.clear(); aimed = null; joins = null; offRoad = ''; cutAt = 0; hushed = 0; lit = false; seeking = 0; podiumList = []; trip = null; goal = null; groupReset(); setTalkers([]); leaveParty(true); show('carte');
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
  $('sources').innerHTML = 'Cartes ' + $('credit').innerHTML.replace(/^Démo[^.]*\. /, '') + '. Itinéraires : OSRM ; en secours, IGN (BD TOPO)'; setTimeout(() => { $('credit').hidden = true; }, 1000); // la licence des cartes veut leur nom visible : un instant à l'ouverture, puis dans le menu
  settle(); asked = what; const l = link; setTimeout(() => { if (link === l && !state) warn('net', link.crowd ? CROWD : 'Connexion au serveur…'); }, 4000);
  what === 'create' ? link.create(who) : link.join(code, who, token);
}
let asked = ''; const CROWD = 'Beaucoup de monde en ce moment. On réessaie tout seul.';
function refused(why) {
  if (asked === 'join' && !solo && !state && isDead(why)) { const code = clean($('code').value); quit(); hash = code; $('code').value = code; return deadInvite(why, code); }
  const alone = why !== 'elsewhere' && !solo && (link?.urgent?.on || link?.call);
  if (['ended', 'gone'].includes(why) && state && !solo && !demo) return finished(why);
  const text = why === 'elsewhere' && solo ? 'L’application est déjà ouverte dans un autre onglet.' : REFUSED[why] ?? 'Impossible de rejoindre ce groupe.', silent = solo, had = !!state; carry = there ? null : state?.dest ?? carry; quit(text); // déjà arrivé : pas de nouveau trajet vers le même endroit
  // Retour au GPS seul, sauf si c'est lui qui est refusé (il tournerait en boucle).
  if (server && why !== 'elsewhere' && (asked !== 'create' || had)) { word = silent ? null : () => say(text, 'info', '', ''); startSolo(); }
  if (alone) setTimeout(() => urgence('Tu n’es plus dans le groupe : tes amis ne voient pas ton appel à l’aide.'));
}
// Le groupe s'est terminé pour tout le monde : le récapitulatif s'ouvre comme en partant soi-même. En roulant, un bouton seulement ; la destination reste si on n'y est pas.
const moves = () => !!here && Date.now() - here.at < 15_000 && here.speed > 1.5;
function finished(why) {
  const rolling = moves(), help = link?.urgent?.on || link?.call, to = there ? null : state.dest ?? carry, text = why === 'ended' ? 'Sortie terminée' : 'Ce groupe n’existe plus', done = quit(text); carry = to;
  if (done && !rolling) openTrip(done, true);
  word = () => { say(text, 'info', '', ''); if (done && rolling) act('Voir le trajet', () => openTrip(done, true)); }; startSolo();
  if (help) setTimeout(() => urgence('Tu n’es plus dans le groupe : tes amis ne voient pas ton appel à l’aide.'));
}
// Seul, un trajet se termine sans qu'on y pense : à l'arrivée, ou après une heure garé. Le suivant commence quand on repart.
function roll(p) { if (trip && solo && !demo && p?.lat != null && trip.parked(p, Date.now())) tidy(); trip?.add(p, Date.now()); }
function tidy() { trip.finish(); trip = new Trip({ code: state?.code, wait: true }); trip.save(); countTrips(); }
function quit(msg = '', left = false) {
  clearTimeout(later); red = 0; alerts.drop(() => true); endTalk(true); leaveParty(true); speech(null);
  if (!demo && !solo && location.hash) history.replaceState(null, '', location.pathname); // seul, l'adresse ne peut contenir qu'une invitation qui arrive : on la garde, même un instant
  const done = trip?.finish();
  if (choosing) pick(null);
  ears.free = false; ears.stop(); paintHands(); hideEars(); show('carte');
  map?.close(); map = link = state = trip = null;
  for (const d of document.querySelectorAll('dialog[open]:not(#urgence)')) d.close();
  $('list').replaceChildren(); for (const i of ['alert', 'sos', 'vote']) $(i).hidden = true;
  $('drive').hidden = true; $('home').hidden = false; $('home').classList.remove('boot'); settle(); $('err').textContent = msg;
  countTrips();
  if (done && left) openTrip(done, true); else if (left) $('err').textContent = 'Trajet terminé. Moins de 300 m parcourus : il n’est pas enregistré.';
  if (left) carry = null;
  if (left && server && !demo) { if (!done) word = () => say('Trajet terminé', 'info', 'moins de 300 m : il n’est pas enregistré', ''); startSolo(); }
  return done;
}

/* En route */
let warns = {}, denied = false, unseen = false, framed = false; // unseen : « continuer sans ma position » ; framed : la carte a déjà montré les autres
$('warnHow').addEventListener('click', () => placeHelp({ retry: () => link?.follow?.(), skip: () => { unseen = true; warn('gps', ''); } }));
function warn(k, text) { if (k) warns[k] = text; const t = warns.net || warns.gps || ''; write($('warn').firstChild, t); $('warnHow').hidden = !!warns.net || !denied; $('warn').classList.toggle('slim', !$('warnHow').hidden); $('warn').hidden = !t; $('drive').classList.toggle('warned', !!t); }
const nameOf = id => state?.members.find(p => p.id === id)?.name ?? 'Quelqu’un';

let here = null, base = null; // ma position lue sur le téléphone, dernier état du serveur
let before = null, astray = new Map(), queued = 0; // tracé précédent, qui est ailleurs, fin de l'attente d'itinéraire
// Entre deux messages du serveur, ou sans réseau : l'écran suit ma position, et les amis vieillissent.
function refresh() { if (base && map && !demo) onState(fresher(base, guessed(Date.now()), Date.now()), true); }
// Sans GPS sur la route (tunnel) : une position estimée, pour l'écran et les annonces seulement.
let guessing = false;
function guessed(now) {
  const g = here && !demo && !there && !denied && (natif || !document.hidden) ? blind(own ?? path, here, now) : null;
  if (g) { guessing = true; warn('gps', 'Signal GPS perdu. Position estimée.'); } else if (guessing) { guessing = false; warn('gps', now - here?.at < 4000 ? '' : 'Signal GPS introuvable pour le moment.'); }
  return g ?? here;
}
let bared = false; // fond de carte muet : dit une fois
setInterval(() => { if (base && (Date.now() - base.got > 6000 || (here && here.speed > 8 && Date.now() - here.at > 3900 && (guessing || Date.now() - here.at < 95_000)))) refresh(); if (map?.bare && !bared && navigator.onLine && link?.ws?.readyState === 1) { bared = true; say('Fond de carte indisponible', 'info', 'ton guidage continue', ''); } }, 1000);
// Dernier endroit connu de chacun : gardé dans ce téléphone seulement, oublié quand la personne part ou que le trajet finit.
const rear = new Rear(); let rearNow = null; // serre-file : où il est, qui est derrière lui
const going = new Map(); // appel -> j'ai dit que j'y vais (ou non) : redit au serveur s'il l'a oublié
let looked = null, lately = new Map(), lostCalls = new Map(), renewed = false, seen = new Map();
const spot = () => demo ? spotOf(myself()) && { ...spotOf(myself()), at: Date.now() } : link?.spot ?? (here ? { lat: here.lat, lon: here.lon, at: here.at } : null);
function keepCalls(s) {
  // Serveur redémarré : il a oublié l'appel d'un ami pas encore revenu. On le garde à l'écran.
  if (renewed) { renewed = false; for (const p of base?.members ?? []) if (p.sos && p.id !== s.me) lostCalls.set(p.id, { ...p, ...(p.lat != null && { sos: { ...p.sos, lat: p.lat, lon: p.lon, ago: p.age } }), lat: undefined, lon: undefined, age: null, online: false, since: Date.now() - (spotOf(p)?.ago ?? 0) }); }
  for (const p of s.members) lostCalls.delete(p.id);
  for (const p of s.members) {
    if (p.lat != null) lately.set(p.id, { lat: p.lat, lon: p.lon, at: Date.now() - p.age });
    // Accusé de réception : ce téléphone a bien l'appel (répété si le serveur ne l'a pas vu).
    const go = going.get(p.sos?.n);
    if (p.sos?.got && p.id !== s.me && (!p.sos.got.includes(s.me) || (go != null && go !== p.sos.coming.includes(s.me))) && Date.now() - (seen.get(p.sos.n) ?? 0) > 3000) { seen.set(p.sos.n, Date.now()); link?.send({ t: 'saw', id: p.id, n: p.sos.n, ...(go != null && { go }) }); }
  }
  for (const id of lately.keys()) if (!s.members.some(p => p.id === id) && !lostCalls.has(id)) lately.delete(id);
  return lostCalls.size ? { ...s, members: [...s.members, ...[...lostCalls.values()].map(p => ({ ...p, sos: { ...p.sos, ago: Date.now() - p.since } }))] } : s;
}
// Après un redémarrage, la personne revient un instant avant son appel : on attend d'être sûr qu'il est fini.
const over = (p, went) => { const l = link; setTimeout(() => { const still = () => link === l && !!state?.members.some(x => x.id === p.id && !x.sos); if (still()) say(`L’appel ${of(p.name)} est terminé`, 'info', '', went ? undefined : '', still); }, 2500); };
function onState(s, local) {
  if (!map) return;
  if (!local && !demo) { s = keepCalls(s); base = s; s.got = Date.now(); s = fresher(s, guessed(s.got), s.got); }
  { const ok = zones(s); if (!ok && s.hazards?.some(h => h.k === 'controle')) s = { ...s, hazards: s.hazards.filter(h => h.k !== 'controle') }; $('kinds').querySelector('[data-k=controle]').hidden = !ok; $('zoneNote').hidden = !ok; }
  const first = !state, me = s.members.find(p => p.id === s.me); if (!local && !demo) resend(s);
  if (!demo && !solo && state?.code !== s.code) { store('ouvert', s.code); history.replaceState(null, '', '#' + s.code); } // un rechargement revient dans ce groupe
  const old = state; state = s; respectState(s, me);
  trip ??= (!demo && Trip.resume(s.code)) || (demo || recover(s.code), new Trip({ demo, ...(solo && { wait: true }) })); // l'ancien, d'un autre groupe, est rangé avant d'être remplacé
  if (trip.d.code !== s.code) { trip.d.code = s.code; trip.save(); } trip.d.dest = s.dest?.name ?? (trip.d.wait ? null : trip.d.dest);
  trip.add((demo || first) && me && live(me) ? me : null, s.clock ?? Date.now()); // en vrai, les points viennent directement du GPS
  trip.met(s.members.filter(p => p !== me).map(p => p.name)); trip.meet(s.members.filter(p => p !== me));
  for (const p of s.members) if (!known.has(p.id)) { known.add(p.id); if (joined && p !== me) { say(`${p.name} a rejoint le groupe`, 'back'); if (!demo) coming.add(p.id); } else if (p === me && newcomer && !demo && s.lead !== s.me) { coming.add(p.id); say('Tu es dans le groupe', 'back', s.dest ? '' : `${nameOf(s.lead)} choisit la route`, ''); } }
  // J'arrive (ou je rouvre) et quelqu'un est déjà loin : il est en route, il n'a pas « décroché ».
  if (first && !demo && !local) { const h = s.members.find(p => p.id === s.lead); for (const p of s.members) if (p !== me && p !== h && live(p) && h && live(h) && metres(p, h) > s.limit) coming.add(p.id); }
  newcomer = false; if (!local) stopped(s);
  joined = true; loadVoice(); hint(me); closing(s);
  const apart = local || demo || s.lead !== s.me || !path ? [] : strays(astray, s.members.filter(p => !carpool(s).hidden.has(p.id)), [path, before].filter(Boolean), s.lead, Date.now()).filter(id => status.get(id) !== 'far');
  const events = (local ? [] : watch(status, s, demo ? 0 : 8000)).filter(e => !(e.id === s.me && e.type === 'back' && e.was !== 'far'));
  for (const e of events) if (e.type === 'far' && !coming.has(e.id)) trip.far(e.name);
  const gone = events.filter(e => e.type === 'far' && e.id !== s.me && !coming.has(e.id));
  if (gone.length > 1) say(`${gone.length} personnes ont décroché`, 'far', '', undefined, () => [...status.values()].includes('far'));
  else for (const e of events.sort((a, b) => (b.type === 'far') - (a.type === 'far'))) {
    const self = e.id === s.me;
    if (self && e.type === 'lost') continue; // déjà signalé par l'avertissement GPS
    if (coming.has(e.id) && e.type !== 'lost') { // pas encore rejoint : personne n'a « décroché »
      if (e.type === 'far') say(self ? (s.dest && !s.dest.libre ? 'Tu es en route' : 'Tu es en route vers le groupe') : `${e.name} est en route`, 'info', s.me === s.lead ? `à ${km(e.d)} de toi` : self && s.dest && !s.dest.libre ? `vers ${s.dest.name}, à ${km(e.d)} du chef de file` : `à ${km(e.d)} du chef de file`, ''); else say(self ? 'Tu as retrouvé le groupe' : `${e.name} a retrouvé le groupe`, 'back', '', '');
      continue;
    }
    if (e.type === 'lost' && s.members.find(p => p.id === e.id)?.vague) { say(`${e.name} : GPS imprécis`, 'info', '', ''); continue; }
    const other = e.type === 'far' && s.me === s.lead && astray.get(e.id); if (other?.told) continue; // déjà dit : une seule alerte
    if (other && Date.now() - other.from > 5000) other.told = true;
    const far = e.type !== 'far' ? '' : other?.told ? 'a pris une autre route' : s.me === s.lead ? `à ${km(e.d)} de toi` : `à ${km(e.d)} du chef de file`;
    say(e.type === 'far' ? `${self ? 'Tu as' : e.name + ' a'} décroché` : e.type === 'lost' ? `${e.name} n'envoie plus sa position` : self ? 'Tu as rattrapé le groupe' : `${e.name} est de retour`, e.type, far, undefined, ['far', 'lost'].includes(e.type) ? () => status.get(e.id) === e.type : undefined);
    if (e.type === 'far' && !self) { if (s.me === s.lead) act('On l’attend', () => waitFor(e.id)); act('Voir', () => find(e.id)); }
  }
  const ahead0 = s.members.find(p => p.id === s.lead);
  for (const id of coming) { const p = s.members.find(p => p.id === id); if (!p || p === ahead0 || (live(p) && ahead0 && live(ahead0) && metres(p, ahead0) < s.limit)) coming.delete(id); }
  const pool = s.tail && carpool(s), end = pool && s.members.find(p => p.id === s.tail);
  rearNow = end ? rear.look({ ...s, path, now: Date.now(), skip: p => !!p.sos || pool.hidden.has(p.id) || ['far', 'lost'].includes(status.get(p.id)) || pool.rides(p) === pool.rides(end) }) : null;
  if (rearNow && !there && [s.lead, s.tail].includes(s.me)) for (const id of rearNow.late) {
    const n = nameOf(id), still = () => !!rear.seen.get(id)?.told;
    if (id === s.me) say(`Tu es derrière ${end.name}`, 'info', '', 'Tu es derrière le serre-file', still);
    else { say(`${n} est derrière ${s.tail === s.me ? 'toi' : end.name}`, 'info', '', s.tail === s.me ? undefined : `${n} est derrière le serre-file`, still); act('Voir', () => find(id)); }
  }
  for (const id of apart) { say(`${nameOf(id)} a pris une autre route`, 'info', me?.lat != null ? `à ${km(metres(me, s.members.find(p => p.id === id)))} de toi` : '', ''); act('On l’attend', () => waitFor(id)); act('Voir', () => find(id)); }
  if (!first) {
    if (s.meet && (s.meet.lat !== old.meet?.lat || s.meet.lon !== old.meet?.lon)) { arrived = false; say('Point de regroupement placé', 'info', [picked(s.meet, s), me?.lat != null && `à ${km(metres(me, s.meet))} de toi`].filter(Boolean).join(', ')); }
    if (s.dest && (s.dest.lat !== old.dest?.lat || s.dest.lon !== old.dest?.lon)) there = false, say(`Direction ${s.dest.name}`, 'info', picked(s.dest, s), performance.now() - chosen < 6000 ? '' : undefined);
    else if (s.dest && !!s.dest.libre !== !!old.dest?.libre) s.dest.libre ? say('Trajet libre', 'info', solo ? 'prends la route que tu veux' : `chacun va à ${s.dest.name} par où il veut`, '') : say('Guidage repris', 'info', '', PHRASES.calcul);
    const quietly = Date.now() < hushed, head = hushed ? headWas : old.lead; if (!quietly) hushed = 0;
    if (!quietly && head && s.lead !== head) say(s.lead === s.me ? 'Tu es le nouveau chef de file' : `${nameOf(s.lead)} est le nouveau chef de file`, 'info');
    else if ((s.tail ?? null) !== (old.tail ?? null) && [s.tail, old.tail].includes(s.me)) s.tail === s.me ? say('Tu fermes la route', 'info', 'reste en dernier') : say('Tu ne fermes plus la route', 'info', '', '');
    else if (s.helper !== old.helper && [s.helper, old.helper].includes(s.me)) s.helper === s.me ? say(`Tu es le bras droit ${of(nameOf(s.lead))}`, 'info', 'choisis où va le groupe') : say('Tu n’es plus le bras droit', 'info', '', '');
    for (const p of s.members) {
      const was = old.members.find(x => x.id === p.id)?.ride, now = p.ride; if (was === now) continue;
      if (now === s.me) say(`${p.name} est dans ta voiture`, 'info', '', ''); else if (p === me && now) say(`Tu es avec ${nameOf(now)}`, 'info', 'son téléphone dit les virages', '');
      else if (p === me) say(`Tu n’es plus avec ${old.members.find(x => x.id === was)?.name ?? 'cette voiture'}`, 'info', 'ton téléphone redit les virages'); else if (was === s.me) say(`${p.name} n’est plus avec toi`, 'info', '', '');
    }
    if (s.ready && !old.ready && !s.ready.ok.includes(s.me)) { chime('info'); speech(`${nameOf(s.ready.ok[0])} demande si tout le monde est prêt`); }
    if (s.vote && !old.vote && s.vote.by !== s.me) { chime('info'); speech(`${nameOf(s.vote.by)} propose un arrêt : ${STOPS[s.vote.k]}`); if (fond) dire({ t: 'alerte', titre: `${nameOf(s.vote.by)} propose un arrêt`, texte: 'Touche pour répondre.' }); }
  }
  for (const p of s.members) {
    if (p.sos && !helped.has(p.id)) { helped.add(p.id); if (p !== me) { for (const d of document.querySelectorAll('dialog[open]:not(#urgence)')) d.close(); chime('far'); try { navigator.vibrate?.([400, 150, 400, 150, 400]); } catch {} speech(`${p.name} a besoin d'aide`, true); if (fond) dire({ t: 'alerte', titre: `${p.name} a besoin d’aide`, texte: 'Touche pour voir où.' }); lastWord = performance.now(); } else if (!first) { red = 0; alerts.drop(i => i.type !== 'danger'); } } else if (!p.sos && helped.delete(p.id) && p !== me && !first) over(p, going.get(old.members.find(x => x.id === p.id)?.sos?.n));
    if (p === me && p.sos && !first) for (const id of p.sos.coming ?? []) if (!old.members.find(q => q.id === s.me)?.sos?.coming?.includes(id)) speech(`${nameOf(id)} arrive`, true);
  }
  if (me && live(me)) {
    for (const h of s.hazards ?? []) {
      if (told.has(h.id) || !HAZARDS[h.k] || quiet().includes(h.k)) continue;
      if (h.by === s.me || (h.r && performance.now() - warned < 4000)) { told.add(h.id); continue; }
      const d = ahead(me, h);
      if (d != null) { told.add(h.id); const at = d => (h.r ? 'ralentis' : d < 50 ? 'ici' : `à ${km(d)}`); say(HAZARDS[h.k][1], 'danger', at(d), undefined, () => { const m = myself(), d = state?.hazards?.some(x => x.id === h.id) && m?.lat != null ? ahead(m, h) : null; return d != null && at(d); }); } else if (!told.has('n' + h.id)) { told.add('n' + h.id); say(`${nameOf(h.by)} signale ${HAZARDS[h.k][2]}`, 'info'); }
    }
    if (s.meet && !arrived && !guessing && metres(me, s.meet) < 150) { arrived = true; say('Tu es au point de regroupement', 'back'); }
    // Arrivé : près du but, et plus de route à faire (la rue d'à côté peut demander un détour).
    const gap = s.dest && !demo ? metres(me, s.dest) : null, way = own?.goal ? own : path, road = gap != null && way ? along(way, me) : null;
    // Plage, parc, lac : la route s'arrête avant le but. On est arrivé au bout du tracé, une fois arrêté.
    const end = road ? metres(me, way.pts.at(-1)) : Infinity, near = Math.min(gap ?? Infinity, end), foot = road && me.speed < 1.5 && end < 150 && road.left - road.off < 40;
    // En groupe, resté là trois minutes puis reparti : le but reste pour les autres, mais plus question d'y ramener celui qui s'en va.
    if (there && near > 300 && !(departed && !solo)) { if (!solo && Date.now() - parkedAt > 180_000) moveOn(s); else there = false; }
    if (gap != null && !there && (foot || (gap < 150 && ((!road && s.noRoute && (!s.dest.libre || gap < 60 || (me.speed ?? 0) < 1.5)) || (gap < 40 && (!road || road.off > 60 || (me.speed ?? 0) < 1.5 || me.age > 6000 || road.left - road.off < 150)) /* longer le but sur la voie rapide n'est pas y être */ || (road?.off < 60 && road.left - road.off < 60))))) { there = true; departed = false; parkedAt = Date.now(); if (solo) trip.arrive(s.dest); say('Tu es arrivé', 'back', gap > 150 ? `${s.dest.name}, à ${km(gap)} d’ici` : s.dest.name); if (s.members.length > 1) act('Remercier mes amis', openPodium); }
    // Seul et arrivé depuis trois minutes (ou reparti ailleurs) : le trajet est rangé et la destination retirée.
    const k = solo && !demo && trip.d.mark, still = k && s.dest?.lat === k.lat && s.dest.lon === k.lon;
    if (k && still && near > 300 && Date.now() - k.at < 180_000) delete trip.d.mark; // passé tout près, sans s'arrêter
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
  if (first) { if (carry && solo && !s.dest) link.send({ t: 'dest', lat: carry.lat, lon: carry.lon, name: carry.name }), carry.libre && link.send({ t: 'libre', on: true }); carry = null; }
  if (first && s.members.length === 1 && !solo) { show('convoi'); showQr(true); }
  if (first && word) { const w = word; word = null; w(); }
  paintReady(s); homeward(me); callParty(s); paintParty();
  // Seul, on n'écoute que si le micro est déjà permis : pas de question au premier lancement.
  if (first && solo) navigator.permissions?.query({ name: 'microphone' }).then(p => { if ((p.state === 'granted' || veilleur) && link && load('mainslibres', '') === '1' && Ears.ok) hands(true); }).catch(() => {});
  if (first && !solo && load('mainslibres', '') === '1' && !demo && Ears.ok) hands(true); // seulement si la personne l'a choisi : il écoute en continu
  if (s.dest?.libre) { if (own || seeking) { letGo(); homeward(me); } if (path) newPath(null); }
  detour(me); roam(me); cutOff(me); guide(me); rest(me);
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
  map.update(s.members.filter(p => !pool.hidden.has(p.id)).map(p => ({ ...(p === me && live(p) ? onRoad(own ?? path, demo ? p : { ...p, heading: facing }) : p), ...(p === me && { model: mine.model, paint: mine.paint, car: mine.car }), mine: p === me, face: () => dot(p).firstChild, color: colorOf(p), status: p !== me && p.lat != null && !live(p) ? 'lost' : status.get(p.id), tag: !live(p) && p.lat != null ? `${p.name}, ${ago(p)}` : p.name + plus(pool, p), talking: talkers.includes(p.id) || airing(p.id) })));
  const w = own ?? path, on = w && me?.lat != null && live(me) ? along(w, me) : null; if (on?.off < 60) map.passed(on.at);
}
// Serveur redémarré : chacun revient à son tour, le rôle de chef passe de l'un à l'autre. On se tait vingt secondes, puis on ne dit que ce qui a vraiment changé.
let hushed = 0, headWas = null;
// Le serveur a aussi oublié les dangers : chaque téléphone rend ceux qu'il avait signalés, avec le temps qui leur reste.
function giveHazards() {
  const gone = Date.now() - (base?.got ?? 0), l = (base?.hazards ?? []).filter(h => h.by && h.by === base.me && h.left - gone > 0).slice(-15).map(h => ({ id: h.id, k: h.k, lat: h.lat, lon: h.lon, left: Math.round(h.left - gone) }));
  if (l.length) link?.send({ t: 'hazards', list: l });
}
const picked = (x, s) => (x.by && x.by !== s.me && s.me === s.lead ? `choisi par ${nameOf(x.by)}` : ''); // le chef sait qui a décidé
function onEvent(m) {
  if (!map || heed(m)) return;
  if (m.t === 'noted') return void replies.get(m.r)?.(m);
  if (m.t === 'route') { if (!m.route && m.same && (path || own?.goal) && state?.dest?.lat === m.same.lat && state.dest.lon === m.same.lon) return; // serveur redémarré : même destination, on garde le tracé
    if (!sameWay(path, m.route)) newPath(m.route); }
  else if (m.t === 'mine') m.to === 'dest' ? goalRoute(m.route) : ownRoute(m.route);
  else if (m.t === 'queue') { queued = Date.now() + m.s * 1000; say('Beaucoup de demandes', 'info', `ton itinéraire arrive dans ${lasts(m.s * 1000)} environ`, ''); }
  else if (m.t === 'waited') { eased(); say('Le groupe t’attend', 'back', 'prends ton temps'); }
  else if (m.t === 'podium') { const thanks = newThanks(podiumList, m.list, state?.me); podiumList = m.list; if (trip) trip.d.podium = m.list.slice(0, 4).map(x => [x.name, x.k]); if ($('podium').open) paintPodium(); else if (thanks && THANKS[thanks.k]) say(`On te remercie : ${THANKS[thanks.k][0].toLowerCase()}`, 'back', '', ''); }
  else if (m.t === 'tirage') drawLot(m);
  else if (m.t === 'gathered') { const late = m.late.map(id => nameOf(id) + (state?.members.find(p => p.id === id)?.online === false ? ' (hors ligne)' : '')); late.length ? say(`Pas encore prêt : ${late.join(', ')}`, 'info') : say('Tout le monde est prêt', 'back', 'bonne route !'); }
  else if (m.t === 'said' && ORDERS[m.k]) say(ORDERS[m.k], 'info', nameOf(m.id), `${nameOf(m.id)} : ${ORDERS[m.k]}`);
  else if (m.t === 'sent') { if (m.k === 'attendez') hail = null; }
  else if (m.t === 'said' && QUICK[m.k]) say(QUICK[m.k], 'info', nameOf(m.id), m.k === 'ok' && state?.lead !== state?.me ? '' : `${nameOf(m.id)} : ${QUICK[m.k]}`), ['ok', 'merci'].includes(m.k) || (m.k === 'attendez' && state?.lead === state?.me && !demo ? act('On l’attend', () => waitFor(m.id)) : act('Répondre OK', () => post({ t: 'say', k: 'ok' })));
  else if (m.t === 'chats') groupReset(m.list, link.id);
  else if (m.t === 'chat') { const mine = m.by === state?.me; if (!groupLine(m, mine) && !mine) say(m.name, 'info', m.text, `${m.name} a envoyé un message`); }
  else if (m.t === 'back') { renewed = true; if (!hushed) headWas = state?.lead; hushed = Date.now() + 20_000; giveHazards(); }
  else if (m.t === 'sosoff') { say(`${m.name} a arrêté ton appel à l’aide`, 'info'); act('Rappeler', callHelp); paint(); }
  else if (m.t === 'left') { say(`${m.name} a quitté le groupe`, 'info', '', there ? '' : undefined); }
  else if (m.t === 'finish') { say(m.by === state?.me ? 'Le groupe se termine' : `${m.name} termine la sortie`, 'info', 'dans deux minutes', m.by === state?.me ? '' : `${m.name} termine la sortie dans deux minutes`); act('On continue', () => post({ t: 'stay' })); if (!moves()) act('Dire merci', openPodium); latest.over = true; }
  else if (m.t === 'nofinish') say({ roule: 'Arrête-toi d’abord', aide: 'Un appel à l’aide est en cours', organise: 'Seul l’organisateur peut terminer', remplace: 'Le chef de file va revenir' }[m.why] ?? 'Pas possible maintenant', 'info', '', '');
  else if (m.t === 'sosleft') say(`${m.name} a quitté le groupe, son appel est terminé`, 'info', '', '');
  else if (m.t === 'chatslow') say('Message non envoyé', 'info', 'douze par minute au plus', '');
  else if (m.t === 'voted' && m.ok && state?.lead === state?.me && !demo) { say(`Arrêt ${STOPS[m.k]} validé`, 'back', `${m.yes} oui, ${m.no} non`); offer(m.k); }
  else if (m.t === 'voted') say(m.ok ? `Arrêt ${STOPS[m.k]} validé` : `Pas d'arrêt ${STOPS[m.k]}`, m.ok ? 'back' : 'info', `${m.yes} oui, ${m.no} non`);
  else if (m.t === 'talk') {
    const on = m.on.map(x => x[0]);
    if (pressing && talkers.includes(state?.me) && !on.includes(state?.me) && !demo) { endTalk(true); say('Parole rendue', 'info', 'Appuie à nouveau pour continuer', ''); }
    const was = talkers.includes(state?.me); slots = new Map(m.on.map(([id, n]) => [n, id])); setTalkers(on);
    if (was && !on.includes(state?.me) && micOn() && !state.members.some(p => p.salon && p.id !== state.me)) say('Personne au salon pour l’instant', 'info', 'tes amis peuvent te rejoindre', '');
  } else if (m.t === 'voting') say(m.alone ? 'Personne d’autre n’est connecté' : 'Un vote est déjà en cours', 'info');
  else if (m.t === 'stayed') alerts.drop(i => i.over), solo || say('On continue', 'back', 'le groupe reste ouvert', '');
  else if (m.t === 'busy' && m.why === 'muet') { endTalk(true); say('On ne t’entend pas', 'info', 'vérifie ton micro et réessaie dans un instant', ''); }
  else if (m.t === 'busy') { endTalk(); say(PHRASES.plein.slice(0, -1), 'info', '', PHRASES.plein); }
  else if (m.t === 'demoReply') { setTalkers([m.id]); speech('Bien reçu, on te suit !', true); setTimeout(() => setTalkers([]), 2500); }
}
// Arrivée : part de route restante x durée totale prévue.
const eta = p => { const w = own?.goal && p?.id === state?.me ? own : path; if (!w?.len || !state?.dest || p?.lat == null) return null; const r = (p.id === state.me ? along : remaining)(w, p); return { ...r, at: Date.now() + (timeLeft(w, r.at) + (r.left - (w.len - r.at)) / w.len * w.seconds) * 1000 }; };
const hour = t => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const lasts = ms => { const m = Math.max(1, Math.round(ms / 60_000)); return m < 60 ? `${m} min` : `${m / 60 | 0} h ${String(m % 60).padStart(2, '0')}`; };
// Prochain virage : annoncé une première fois à l'avance, puis juste avant.
// Trajet libre : pas d'itinéraire, seulement la direction et la distance de l'arrivée à vol d'oiseau.
const free = on => state?.dest && post({ t: 'libre', on });
function compass(me) {
  corner = null; bend = Infinity; if (map) { map.near = false; map.bendAt = undefined; } if ($('etapes').open) $('etapes').close();
  const d = state.dest, on = !there && me?.lat != null && live(me); $('turn').hidden = !on; if (!on) return;
  $('turnNext').hidden = true; paintLanes(null); $('turn').classList.remove('soon', 'then');
  if ($('turnIcon').dataset.k !== 'libre') { $('turnIcon').dataset.k = 'libre'; $('turnIcon').replaceChildren(line('v-libre')); }
  const a = Math.atan2((d.lon - me.lon) * Math.cos(me.lat * Math.PI / 180), d.lat - me.lat) * 180 / Math.PI;
  $('turnIcon').firstChild.style.transform = `rotate(${Math.round(a - map.map.getBearing())}deg)`;
  write($('turnDir'), 'Direction, '); write($('turnSay'), ''); write($('turnFar'), km(metres(me, d))); write($('turnName'), `${d.name}, à vol d’oiseau`);
}
function guide(me) {
  if (state.dest?.libre) return compass(me);
  const road = own ?? path, on = road?.steps?.length && me?.lat != null && live(me) ? along(road, me) : null, at = on?.at;
  const s = on && on.off < 120 && !there ? road.steps.find(x => x.at + (x.ring ?? 0) > at - 5) : null;
  corner = s; $('turn').hidden = !s; if (map) { map.near = !!s && s.at - at < 250; map.bendAt = s ? Math.max(0, s.at - at) : undefined; } bend = s ? (s.at - at) / Math.max(8, me.speed ?? 0) : Infinity; if (!s) return void ($('etapes').open && $('etapes').close());
  if ($('etapes').open) paintSteps();
  const d = Math.max(0, s.at - at), v = me.speed ?? 0, key = 'v-' + s.k, meet = homing(s);
  // Revenu en arrière (virage raté, tour du pâté) : il faudra le redire, mais seulement en s'en rapprochant pour de bon.
  if (d > (s.low ?? d) + 100) { s.told = 0; s.low = s.top = d; }
  s.low = Math.min(s.low ?? d, d); if (s.top) s.top = Math.max(s.top, d);
  if ($('turnIcon').dataset.k !== s.k) { $('turnIcon').dataset.k = s.k; $('turnIcon').replaceChildren(icon(s.k[0] === 'r' ? 'v-r' : key)); }
  write($('turnFar'), d < 30 ? document.documentElement.classList.contains('mini') ? 'Ici' : 'Maintenant' : km(d)); write($('turnName'), s.k[0] === 'r' ? `Sortie ${s.k[1]}${s.name ? ', ' + s.name : ''}` : s.k === 'fin' ? own && !own.goal ? 'Le groupe' : state.dest?.name ?? '' : s.name);
  const early = Math.max(200, Math.min(1500, v * 24)), soon = Math.max(35, v * 6), dir = meet ? '' : (PHRASES[key] ?? '').slice(0, -1);
  write($('turnDir'), dir && dir + ', '); write($('turnSay'), [dir, $('turnName').textContent].filter(Boolean).join(', ')); // la direction n'était qu'un dessin
  $('turn').classList.toggle('soon', d < soon);
  // Deux virages collés : le suivant, en petit, pour se placer à temps.
  const next = d < 500 && road.steps[road.steps.indexOf(s) + 1], then = next && next.k !== 'fin' && next.at - s.at < 150 ? next.k : '';
  $('turnNext').hidden = !then; $('turn').classList.toggle('then', !!then);
  if (then && $('turnNext').dataset.k !== then) { $('turnNext').dataset.k = then; $('turnNext').replaceChildren(icon(then[0] === 'r' ? 'v-r' : 'v-' + then)); }
  paintLanes(d < (v > 24 ? 2000 : 800) ? s.lanes : null);
  if (v < 1.5 || meet || (s.top && d > s.top - 30)) return;
  if (seated()) return;
  if (d < soon && s.told < 2) { s.told = 2; speech(PHRASES[key], 'turn'); }
  else if (v > 24 && d < 2200 && d > 1700 && d > early && s.told < .5 && /^l[dg]$/.test(s.k)) { if (speech(...turnWords(2000, key)) !== false) s.told = .5; } // sur l'autoroute : le temps de se rabattre
  else if (d < early && d > soon * 1.8 && s.told < 1) { if (speech(...turnWords(d, key)) !== false) s.told = 1; } // voix occupée : redit à la position suivante, avec la bonne distance
}
// Quelle voie prendre : les bonnes en couleur, les autres effacées. Rien quand le service n'est pas sûr.
function paintLanes(l) {
  const e = $('lanes'), key = l ? l.join('|') : ''; e.hidden = !l; if (e.dataset.k === key) return; e.dataset.k = key;
  e.replaceChildren(...(l ?? []).map(([a, ok]) => { const i = line(a === 's' ? 'v-libre' : 'v-' + a); if (ok) i.classList.add('ok'); return i; }));
}
const homing = s => s.k === 'fin' && !!own && !own.goal; // « Me ramener au groupe » : le bout du tracé est un ami, pas la destination
const turnWords = (d, key, how = 'turn') => [`Dans ${km(d)}, ${PHRASES[key][0].toLowerCase()}${PHRASES[key].slice(1)}`, how, turning(d, key)];
let corner = null; // prochain virage affiché
// « Répète » : la distance est recalculée, jamais rejouée. Rend le texte dit, ou rien.
function repeat(turnOnly) {
  const ill = !turnOnly && state?.members.find(p => p.sos && p.id !== state.me); if (ill) { const t = `${ill.name} a besoin d'aide`; speech(t, true); return t; }
  const age = turnOnly || !lastSaid ? Infinity : performance.now() - lastSaid.at, old = age < 60_000 ? lastSaid.words() : null;
  if (old && (age < 15_000 || !corner)) { speech(old, true); return old; }
  const road = own ?? path, me = myself(); if (!corner || homing(corner) || !road || me?.lat == null) return '';
  const d = Math.max(0, corner.at - along(road, me).at), key = 'v-' + corner.k;
  if (d < 30) { speech(PHRASES[key], true); return PHRASES[key]; }
  const w = turnWords(d, key, true); speech(...w); return w[0];
}
$('turn').addEventListener('click', () => openSteps());
$('stepsSay').addEventListener('click', () => repeat(true));
$('turn').addEventListener('keydown', e => { if (['Enter', ' '].includes(e.key)) { e.preventDefault(); openSteps(); } });
// Toute la suite du trajet : distance depuis l'étape d'avant, comme sur les autres GPS. La première se compte depuis ma place.
let stepsTab = 'turns', stepsKey = '';
function openSteps() { if (state?.dest?.libre) return; stepsTab = 'turns'; stepsKey = ''; paintSteps(); if (!$('etapes').open) $('etapes').showModal(); $('stepsList').scrollTop = 0; }
for (const [id, k] of [['stepsTurns', 'turns'], ['stepsNear', 'near']]) $(id).addEventListener('click', () => { stepsTab = k; stepsKey = ''; paintSteps(); $('stepsList').scrollTop = 0; });
function stepRow(pic, far, name, tip) { const li = el('li'), i = el('span', 'pic'), t = el('div'); i.append(HAZARDS[pic] ? icon(pic) : line(pic)); if (tip) i.append(el('b', '', tip)); t.append(el('b', '', far), el('span', '', name)); li.append(i, t); return li; }
function paintSteps() {
  const road = own ?? path, me = myself(), at = road && me?.lat != null ? along(road, me).at : null; if (at == null || !road.steps?.length) return void $('etapes').close();
  $('stepsTurns').setAttribute('aria-pressed', stepsTab === 'turns'); $('stepsNear').setAttribute('aria-pressed', stepsTab === 'near');
  if (stepsTab === 'near') {
    const l = (state?.hazards ?? []).filter(h => HAZARDS[h.k]).map(h => ({ h, on: remaining(road, h) })).filter(x => x.on.off < (x.h.r ?? 150) && x.on.at > at - 30).sort((a, b) => a.on.at - b.on.at), key = 'near' + l.map(x => x.h.id + km(Math.max(0, x.on.at - at))).join();
    if (key === stepsKey) return; stepsKey = key;
    return $('stepsList').replaceChildren(...(l.length ? l.map(x => stepRow(x.h.k, km(Math.max(0, x.on.at - at)), HAZARDS[x.h.k][0])) : [el('li', 'none', 'Rien de signalé sur ta route par ton groupe.')]));
  }
  const l = road.steps.filter(s => s.at > at - 5), first = l[0] ? km(Math.max(0, l[0].at - at)) : '', key = l.length + '|' + l[0]?.at;
  if (key === stepsKey) return void ($('stepsList').querySelector('div>b') && write($('stepsList').querySelector('div>b'), first));
  stepsKey = key;
  $('stepsList').replaceChildren(...l.map((s, i) => {
    const round = s.k[0] === 'r', end = s.k === 'fin' ? (homing(s) ? 'Le groupe' : state.dest?.name || 'Arrivée') : '', way = (PHRASES['v-' + s.k] ?? '').slice(0, -1);
    return stepRow(s.k === 'fin' ? 'drapeau' : round ? 'v-r' : 'v-' + s.k, i ? km(Math.max(0, s.at - l[i - 1].at)) : first, end || (round ? `Sortie ${s.k[1]}${s.name ? ', ' + s.name : ''}` : s.name || way), round ? s.k[1] : '');
  }));
}
let bend = Infinity; // secondes avant le prochain virage
// Vrai si un son en plus gênerait : virage proche, voix du GPS, alerte rouge ou danger, appel à l'aide.
function roadBusy() { return bend < 15 || performance.now() < red || IMPORTANT.includes(alerts.now?.type) || !!state?.members.some(p => p.sos) || speechSynthesis.speaking || aloud?.until > sound?.currentTime; }
let departed = false, parkedAt = 0; // reparti du but ; heure d'arrivée
function moveOn(s) {
  departed = true; const next = onward?.code === s.code && able(s) && onward.dest;
  say('Trajet terminé', 'info', s.dest.name, '');
  if (next) act(`Repartir vers ${next.name}`, () => $('onward').click()); else if (able(s)) act('Retirer pour tous', () => post({ t: 'dest' }));
  act('Y retourner', () => { there = departed = false; stray.clear(); drift.clear(); });
}
// Nouveau tracé du groupe. L'ancien sert encore à ceux qui sont derrière le chef, et à ne pas les croire perdus.
function newPath(r) {
  const old = path, me = myself(); path = r ? way(r) : null; if (path && departed) there = departed = false; /* la même destination choisie à nouveau */ drift.clear(); joins = null; queued = 0; if (path && me?.lat != null && remaining(path, me).off < 60) stray.served(state?.members.length === 1);
  before = path && old && metres(old.pts.at(-1), path.pts.at(-1)) < 400 ? old : null;
  if (own?.goal && (!path || metres(own.pts.at(-1), path.pts.at(-1)) > 400 || remaining(path, me ?? own.pts[0]).off < 60)) own = null; // autre destination, ou déjà sur le nouveau tracé
  if (!own && !demo && before && state?.lead !== state?.me && keeps(before, path, me)) { own = before; own.goal = true; }
  trace(); if (state) { paint(); cars(state); }
  if (path && before && !demo && (Date.now() - fixing < 60_000 || (!own && state && state.lead !== state.me))) recalculated(); fixing = 0;
  if (path?.secours && !old?.secours) say('Itinéraire de secours', 'info', 'suis la ligne sur la carte, les virages reviennent bientôt', 'Itinéraire de secours. Suis la ligne sur la carte.');
}
// Le nouveau tracé est là : un petit son à lui, même quand la voix ne garde que l'important.
let fixing = 0;
function recalculated(spoken = '') { tune = 'recalcul'; say('Itinéraire recalculé', 'back', '', spoken); }
// Suiveur sorti de tous les tracés : son propre itinéraire vers la même destination, sans rien demander au chef.
function goalRoute(r) {
  if (!r || (own && !own.goal) || !state?.dest || state.dest.libre || state.lead === state.me || there || metres(state.dest, { lon: r.line.at(-1)[0], lat: r.line.at(-1)[1] }) > 3000) return;
  const me = myself(); if (me?.lat != null && [path, own?.secours && !r.secours ? null : own].some(w => w && remaining(w, me).off < 60 && !against(w, me))) return; // revenu entre-temps
  const same = own?.secours && !r.secours, begin = !own && !aimed?.on; own = way(r); own.goal = true; own.since = Date.now(); if (me?.lat != null && remaining(own, me).off < 60) drift.served(true); trace(); paint(); if (begin) say('Ton itinéraire est prêt', 'back', `${state.dest.name}, ${km(own.len)}`); else if (!same) recalculated(drift.n < 2 ? PHRASES.detour : '');
}
const drift = new Stray(3000); // un peu plus patient que le chef : s'il a pris la même route, son nouveau tracé suffit
let joins = null; // endroit où ma route à moi a commencé à se confondre avec celle du groupe
const goalGap = me => Math.min(state.dest ? metres(me, state.dest) : Infinity, metres(me, (path ?? own).pts.at(-1)));
// La ligne sur la carte : ma route, coupée à ma place. Hors du tracé, elle reste comme elle était.
function trace() { const w = own ?? path, me = myself(), on = w && me?.lat != null ? along(w, me) : null; map.route(w, on?.off < 60 ? on.at : 0); }
// Le tracé du groupe part du chef. Qui rejoint d'ailleurs (de chez soi, plus tard) n'y est pas : il lui faut, sans attendre qu'il roule, sa route à lui vers la même adresse.
// Vaut aussi quand le chef n'a pas de position, donc pas de tracé. Une fois passé sur la route, c'est `drift` qui surveille.
let aimed = null; // { key, since, next, n, on }
function aimAt(me) {
  const d = state.dest, key = `${d.lat},${d.lon}`, now = Date.now(); if (aimed?.key !== key) aimed = { key, since: now, next: 0, n: 0, on: false };
  const off = path ? along(path, me).off : Infinity; if (off < 60) aimed.on = true;
  if (own || aimed.on || off < 150 || metres(me, d) < 300) return false;
  if (now < queued || now < aimed.next || (!path && now - aimed.since < 5000)) return true; // le tracé du groupe est peut-être en route
  if (link.send({ t: 'rejoin', to: 'dest' })) aimed.next = now + [8, 15, 30, 60][Math.min(3, aimed.n++)] * 1000;
  return true;
}
function roam(me) {
  if (demo || there || seated() || !state.dest || state.dest.libre || me?.lat == null || !live(me) || state.lead === me.id || (own && !own.goal) || seeking) return void drift.clear();
  if (aimAt(me) || !(path || own)) return;
  if (own && path) { // ma route rejoint celle du groupe ; la croiser sur un pont ne compte pas
    const on = along(path, me).off < 40;
    if (on && along(own, me).off > 40) letGo();
    else if (!on || (me.speed > 3 && !abreast(path, me))) joins = null;
    else if (me.speed > 3) { joins ??= { lat: me.lat, lon: me.lon }; if (metres(joins, me) > 200) letGo(); }
  }
  if (own?.secours && Date.now() - own.since > 60_000) { own.since = Date.now(); link.send({ t: 'rejoin', to: 'dest' }); } // tracé sans virages : on redemande le vrai
  if (Date.now() > queued && drift.step([path, own].filter(Boolean), me, Date.now(), { goal: goalGap(me), alone: true }) && !link.send({ t: 'rejoin', to: 'dest' })) drift.undo();
}
// Sans réseau et loin du tracé, aucun virage à donner : on dit où est la route, sans donner d'ordre.
let offRoad = '', cutAt = 0;
const netText = () => (state?.dest?.libre ? 'Hors réseau. Ta destination reste affichée.' : solo ? 'Hors réseau. Ton guidage continue.' : 'Hors réseau. Ton guidage continue, tes amis sont figés.');
function cutOff(me) {
  if (demo || !link || link.ws?.readyState === 1 || !path || there || me?.lat == null || !live(me)) { cutAt = 0; return; }
  const off = Math.min(...[path, own].filter(Boolean).map(w => along(w, me).off));
  if (off < 150) { cutAt = 0; if (offRoad) { offRoad = ''; warn('net', netText()); } return; }
  if (!(off > 250) || !(offRoad || me.speed > 4)) return;
  cutAt ||= Date.now(); if (Date.now() - cutAt < 12_000) return;
  if (!offRoad && !seated()) speech(PHRASES.reseau);
  offRoad = `Hors réseau. Ta route est à ${km(Math.round(off / 100) * 100)}, suis les panneaux.`; if (warns.net !== offRoad) warn('net', offRoad);
}
// Le chef dit à une seule personne qu'on l'attend.
function waitFor(id) { if (post({ t: 'wait', id })) eased(), say('Envoyé', 'back', `à ${nameOf(id)} : on t’attend`, ''); }
let hailed = 0;
// « Attendez-moi » se dit surtout là où le réseau manque : gardé cinq minutes, il repart au retour de la ligne.
let hail = null; // { at, lost } : appel sans réponse du serveur
function hailAgain(first) { hail.lost = true; if (first) say('Pas de réseau', 'info', 'Je l’envoie dès qu’il revient', ''); }
function resend(s) { if (!hail?.lost) return; if (Date.now() - hail.at > 300_000 || s.members.length < 2) return void (hail = null); if (link.send({ t: 'say', k: 'attendez' })) { hail = null; hailed = performance.now(); say('Envoyé au groupe', 'back', QUICK.attendez, ''); } }
// Qui vient d'entrer sans avoir encore rejoint les autres ; depuis quand chacun n'a pas bougé.
const coming = new Set(), still = new Map(); let newcomer = false;
function stopped(s) {
  const now = Date.now(); for (const id of still.keys()) if (!s.members.some(p => p.id === id)) still.delete(id);
  for (const p of s.members) if (live(p)) { const x = still.get(p.id); if (!x || metres(x, p) > 60) still.set(p.id, { lat: p.lat, lon: p.lon, at: now }); }
}
const parked = p => { const now = Date.now(), x = still.get(p.id); return x && live(p) && !(p.speed >= 1.5) && now - x.at >= 180_000 && [...still].some(([id, y]) => id !== p.id && now - y.at < 60_000) ? `à l’arrêt depuis ${lasts(now - x.at)}` : ''; };
$('waitMe').addEventListener('click', () => { if (performance.now() - hailed < 8000) return say('Déjà envoyé au groupe', 'info', '', ''); red = 0; const h = hail = { at: Date.now(), lost: false };
  if (!demo && link?.ws?.readyState !== 1) return hailAgain(true);
  if (sure({ t: 'say', k: 'attendez' }, a => { if (a) { if (hail === h) hail = null; say('Envoyé au groupe', 'back', QUICK.attendez, ''); } else if (hail === h && !h.lost && link) hailAgain(true); })) hailed = performance.now(); });
/* Me ramener au groupe : un itinéraire pour moi seul, qui s'efface dès que j'ai rejoint les autres. */
let own = null, seeking = 0; // seeking : heure de la dernière demande, 0 si je ne demande rien
function ownRoute(r) {
  if (!seeking) return;
  if (!r) { if (!own || own.goal) { seeking = 0; say('Itinéraire introuvable', 'info', 'réessaie dans un moment'); } return homeward(myself()); }
  const fresh = !own || own.goal; own = way(r); trace(); if (fresh) { show('carte'); say('Je te ramène au groupe', 'back', `${km(own.len)} à faire`); }
  homeward(myself());
}
function letGo() { own = joins = null; seeking = 0; if (map) trace(); }
function homeward(me) {
  const lead = state?.members.find(p => p.id === state.lead), b = $('backHome');
  if (demo || !me || !lead || lead === me || seated() || me.lat == null) { if (own && !(own.goal && lead && lead !== me)) letGo(); return void (b.hidden = true); }
  const gap = lead.lat != null ? metres(me, lead) : null, off = path ? remaining(path, me).off : null;
  if (own && !own.goal && ((gap != null && gap < 300) || (off != null && off < 50 && Date.now() - seeking > 15_000 && remaining(own, me).off > 40))) { letGo(); say('Tu as retrouvé le groupe', 'back'); }
  // Le groupe avance : on refait le calcul de temps en temps, ou si je quitte la route proposée.
  if (own && !own.goal && Date.now() - seeking > (remaining(own, me).off > 150 ? 25_000 : 75_000)) { seeking = Date.now(); link.send({ t: 'rejoin' }); }
  const lost = status.get(me.id) === 'far' || (!own?.goal && off != null && off > 300 && (gap == null || gap > 500));
  b.hidden = !seeking && !lost; if (!b.hidden) write(b.lastChild, own && !own.goal ? 'Arrêter le retour au groupe' : seeking ? 'Je cherche la route…' : own?.goal ? 'Rejoindre le chef de file' : 'Me ramener au groupe');
}
$('backHome').addEventListener('click', () => {
  if (own && !own.goal) { letGo(); return homeward(myself()); }
  if (seeking) return; if (post({ t: 'rejoin' })) { seeking = Date.now(); homeward(myself()); const at = seeking, late = () => { if (seeking === at && (!own || own.goal)) { if (Date.now() < queued + 10_000) return void setTimeout(late, 15_000); seeking = 0; if (state) { say('Pas de réponse', 'info', 'réessaie dans un moment'); homeward(myself()); } } }; setTimeout(late, 15_000); }
});

/* Tout le monde est prêt ? */
function paintReady(s) {
  const r = s.ready; $('ready').hidden = !r; $('readyAsk').hidden = !able(s) || s.members.length < 2; if (!r) return;
  const mine = r.ok.includes(s.me), n = s.members.length; $('readyYes').hidden = mine; write($('ready').children[1], `${r.ok.length} sur ${n}`);
  const key = r.ok.join() + s.members.map(p => p.id).join(), ul = $('ready').querySelector('ul');
  if (ul.dataset.k !== key) { ul.dataset.k = key; ul.replaceChildren(...s.members.map(p => { const li = el('li', r.ok.includes(p.id) ? 'ok' : ''); li.append(dot(p)); li.title = p.name; return li; })); }
}
$('readyAsk').addEventListener('click', () => { if (demo) return demoReady(); if (post({ t: 'ready', ask: true })) show('carte'); });
$('sum').addEventListener('click', () => { const far = state?.members.filter(p => p.id !== state.me && status.get(p.id) === 'far') ?? []; far.length ? find(far[0].id) : show('convoi'); });
$('inviteNow').addEventListener('click', () => { show('convoi'); if (!solo) $('invite').click(); });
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
    if (ws.readyState !== 1) return write($('byeNote'), 'Le groupe est terminé, le merci n’est pas parti.');
    ws.send(JSON.stringify({ t: 'thank', k, id: to.id })); write($('byeNote'), `Merci envoyé à ${to.name} : ${t}.`); $('byeEnd').textContent = 'Terminé';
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
// Le chef a quitté la route, ou la prend à l'envers : nouvel itinéraire, annoncé une seule fois tant qu'il n'y est pas revenu.
const stray = new Stray();
function detour(me) {
  if (demo || there || !path || me?.lat == null || !live(me) || state.lead !== me.id || Date.now() < queued) return;
  const why = stray.step([path], me, Date.now(), { goal: goalGap(me), alone: state.members.length === 1 }); if (!why) return;
  if (!link.send({ t: 'reroute' })) stray.undo();
  else { fixing = Date.now(); if (stray.n === 1) speech(why === 'back' ? PHRASES.calcul : PHRASES.detour); }
}
// Avatar changé : on ne remplace que la pastille.
function fresh(li, p) { const look = `${p.photo ?? ''}|${p.skin}|${p.color}`; if (li.dataset.look && li.dataset.look !== look) li.querySelector('.dot').replaceWith(dot(p)); li.dataset.look = look; }
function startOf(d, left) { if (goal?.d !== d) { try { goal = JSON.parse(sessionStorage.getItem('depart')); } catch {} if (goal?.d !== d) { goal = { d, from: left }; try { sessionStorage.setItem('depart', JSON.stringify(goal)); } catch {} } } return goal.from; }
// Application fermée en route : à la réouverture, on propose de revenir dans le groupe, sinon de reprendre la destination.
let undone = kept('encours'), backTo = null, noted = 0, notedAt = ''; // backTo : retour dans le groupe laissé ouvert
const dropWay = () => { undone = null; noted = 0; try { localStorage.removeItem('encours'); } catch {} };
function offerAgain(s, me) {
  if (demo) return !($('retake').hidden = true);
  if (s.dest) { backTo = null; undone = null; if (there) { if (noted) dropWay(); } else if (Date.now() - noted > 60_000 || notedAt !== `${s.dest.lat},${s.dest.lon},${!!s.dest.libre}`) { notedAt = `${s.dest.lat},${s.dest.lon},${!!s.dest.libre}`; noted = Date.now(); store('encours', JSON.stringify({ lat: s.dest.lat, lon: s.dest.lon, name: s.dest.name, ...(s.dest.libre && { libre: true }), at: noted })); } }
  else if (noted) dropWay(); // destination retirée
  if (undone && (!(Date.now() - undone.at < 12 * 3600_000) || (me?.lat != null && metres(me, undone) < 300))) dropWay();
  const on = solo && !s.dest && !!(backTo || undone); $('retake').hidden = !on;
  if (on) { write($('retakeT'), backTo ? 'Revenir dans ton groupe ?' : undone.name === 'Point choisi' ? 'Tu vas toujours au même endroit ?' : `Tu vas toujours à ${undone.name} ?`); write($('retakeYes'), backTo ? 'Revenir' : 'Reprendre le trajet'); }
  return on;
}
$('retakeNo').addEventListener('click', () => { if (backTo) backTo = null; else dropWay(); paint(); });
$('retakeYes').addEventListener('click', () => { if (backTo) { const f = backTo; backTo = null; return f(); } const { lat, lon, name, libre } = undone; if (travel({ lat, lon, name })) { undone = null; if (libre) post({ t: 'libre', on: true }); } });
let goal = null; // longueur au départ, pour que la barre ne recule pas après un nouvel itinéraire
// Le serveur efface une position au bout de deux minutes : au-delà, plus de lieu, donc plus de « vu il y a ».
const ago = p => `vu il y a ${p.age < 60_000 ? Math.max(1, Math.floor(p.age / 10_000)) * 10 + ' s' : Math.floor(p.age / 60_000) + ' min'}`;
let crowd = 0;
function paint() {
  const s = state, me = s.members.find(p => p.id === s.me), leading = s.me === s.lead, picks = able(s), lead = s.members.find(p => p.id === s.lead);
  const urgent = p => ['far', 'lost'].indexOf(status.get(p.id)) >>> 0;
  const pool = carpool(s), tail = s.members.find(p => p.id === s.tail), closes = p => !!tail && pool.rides(p) === pool.rides(tail), others = s.members.filter(p => p !== me).sort((a, b) => urgent(a) - urgent(b) || (leading || rearNow?.waiting || rearNow?.passed ? closes(b) - closes(a) : 0)); // ceux qui décrochent d'abord, puis le serre-file pour le chef et pour qui l'attend
  const dist = p => !live(p) ? (p.lat != null ? ago(p) : p.vague ? 'GPS imprécis' : p.online ? 'sans position' : 'hors ligne') : me?.lat == null ? '' : km(metres(me, p));
  $('online').textContent = `${s.members.filter(p => p === me || live(p)).length}/${s.members.length} en ligne${pool.cars < s.members.length ? `, ${pool.cars} voiture${pool.cars > 1 ? 's' : ''}` : ''}`;
  $('codeTop').textContent = s.code;
  $('bigcode').textContent = s.code.slice(0, 4) + ' ' + s.code.slice(4); if (!$('qr').hidden) drawQr();
  $('clock').textContent = `Trajet ${time(trip.d.ms)} · ${km(trip.d.m)}`;
  $('speed').firstChild.textContent = Math.round((me?.speed ?? 0) * 3.6);
  const out = s.members.filter(p => status.get(p.id) === 'far' && !coming.has(p.id));
  const calls = s.members.filter(p => p.sos);
  document.querySelector('footer').classList.toggle('far', out.length > 0 || calls.length > 0);
  $('sum').firstChild.textContent = calls.length ? (calls.includes(me) ? 'Tu as demandé de l’aide' : `${calls[0].name} a besoin d'aide`) : !others.length ? "Tu es seul pour l'instant" : out.length ? (out.length > 1 ? `${out.length} ont décroché` : out[0] === me ? 'Tu as décroché' : `${out[0].name} a décroché`) : others.some(p => !live(p)) ? 'Il manque du monde' : 'Groupe au complet';
  const my = there ? null : eta(me);
  if (my) { const total = startOf(`${s.code}${s.dest?.lat},${s.dest?.lon}`, my.left); $('way').value = Math.max(0, Math.min(1, 1 - my.left / Math.max(total, my.left, 1))); }
  $('stop').hidden = solo && !s.dest && !demo; tellPhone(s, my);
  $('way').hidden = !my; $('eta').hidden = !my; $('goto').hidden = !!my;
  if (my) { const c = $('eta').classList; write($('etaAt'), hour(my.at)); write($('etaKm'), km(my.left)); write($('etaMin'), lasts(my.at - Date.now())); c.toggle('long', my.at - Date.now() > 36e5); }
  else write($('goto').lastChild, there && s.dest ? 'Arrivé !' : s.dest ? (s.dest.libre ? (picks ? 'Me guider' : 'Trajet libre') : s.noRoute ? 'Itinéraire indisponible' : lead?.lat == null ? `${lead?.name ?? 'Chef'}\nsans GPS` : 'Calcul de l’itinéraire…') : picks ? 'Où va-t-on ?' : `${lead?.name ?? 'Le chef'}\nchoisit`);
  // Maison et Travail en un appui : seul, à l'arrêt, sans destination, et pas là où on est déjà.
  const near = k => !lieux[k] || (me?.lat != null && metres(me, lieux[k]) < 300), calm = solo && !demo && !s.dest && !!slow && !Object.keys(SLOTS).every(near); const undoing = offerAgain(s, me); $('daily').hidden = !calm || undoing;
  if (calm) for (const k in SLOTS) $('go-' + k).hidden = near(k);
  $('goto').classList.toggle('la', !!(there && s.dest));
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
    fresh(li, p); chips.delete(p.id); li.className = status.get(p.id) ?? ''; write(li.firstChild.lastChild, rearNow && closes(p) && rearNow.gap != null && !['far', 'lost'].includes(li.className) ? (rearNow.passed ? `${p.name} est passé` : `${p.name} ${km(rearNow.gap)}, ${rearNow.waiting ? 'arrive' : 'ferme'}`) : `${place(p) ? place(p) + '. ' : ''}${p.name}${plus(pool, p)}${pool.more.has(p.id) ? ',' : ''} ${dist(p)}`);
    if ($('strip').children[i] !== li) $('strip').insertBefore(li, $('strip').children[i] ?? null);
  });
  for (const li of chips.values()) li.remove();
  $('waitMe').hidden = !others.length; $('strip').hidden = !others.length; $('inviteNow').hidden = others.length > 0 || demo || (solo && (!!s.dest || !slow || undoing)); write($('inviteNow'), solo ? 'Rouler à plusieurs' : 'Inviter mes amis');
  $('p-convoi').classList.toggle('empty', !others.length && !party); if (others.length && !crowd) showQr(false); crowd = others.length; // le premier ami est là : le code n'est plus le plus utile

  const h = paintSos(s, me); paintHalt(s, me, h);
  $('lots').hidden = solo || !handsFree() || s.members.filter(p => p.online).length < 2; if ($('drawn').open && (h || !handsFree())) $('drawn').close(); // on repart : la fiche s'efface
  const v = s.vote;
  $('vote').hidden = !v || !!h; $('vote').classList.toggle('brief', !!v && [...v.yes, ...v.no].includes(s.me));
  $('drive').classList.toggle('busy', !!(h || v || halt)); $('drive').classList.toggle('calling', !!h);
  if (v) {
    write($('vote').firstChild, `Arrêt ${STOPS[v.k]} ?`);
    write($('vote').children[1], `Proposé par ${v.by === s.me ? 'toi' : s.members.find(p => p.id === v.by)?.name ?? v.name ?? 'Quelqu’un'}. ${v.yes.length} oui, ${v.no.length} non`);
    write($('vote').children[2], `, encore ${Math.max(0, Math.ceil(v.left / 1000))} s`);
    $('yes').setAttribute('aria-pressed', v.yes.includes(s.me)); $('no').setAttribute('aria-pressed', v.no.includes(s.me));
  }

  if (tab === 'carte') return;
  $('finish').hidden = $('finishNote').hidden = !leading || demo || solo || !others.length || !!s.ends?.over; $('orders').hidden = !picks || solo || demo;
  const all = s.members.map(p => { const e = eta(p); return e && { ...e, fresh: live(p) }; }).filter(e => e), last = Math.max(...(all.some(e => e.fresh) ? all.filter(e => e.fresh) : all).map(e => e.at)); // un ami sans réseau ne repousse pas l'heure du groupe
  $('destText').textContent = $('destToo').textContent = there && s.dest ? `${s.dest.name}, tu es arrivé` : !s.dest ? (picks ? 'Aucune pour l’instant' : 'Pas encore choisie') : my ? `${s.dest.name}, tout le groupe vers ${hour(last)}` : `${s.dest.name}, ${s.dest.libre ? 'trajet libre' : s.noRoute ? 'itinéraire indisponible' : lead?.lat == null ? `on attend la position ${of(lead?.name ?? 'ton chef')}` : 'itinéraire en cours de calcul'}`;
  write($('t-lieux'), picks ? 'Où va-t-on ?' : 'Tes lieux'); $('led').hidden = picks; $('onMap').hidden = !picks && !slotting;
  if (!picks) write($('led'), `${lead?.name ?? 'Le chef de file'} choisit la destination du groupe. Ici, tu peux préparer tes adresses pour plus tard.`);
  $('meetText').textContent = s.meet ? `${came}/${s.members.length} arrivés` : 'Aucun';
  $('destSet').hidden = $('meetSet').hidden = !picks;
  $('destOff').hidden = !picks || !s.dest; $('noJam').hidden = !s.dest || !!s.dest.libre; $('meetOff').hidden = !picks || !s.meet;
  // On met à jour les lignes au lieu de les recréer, sinon un appui sur « Retirer » pourrait se perdre.
  const rows = new Map([...$('list').children].map(li => [li.dataset.id, li]));
  for (const p of s.members) {
    let li = rows.get(p.id);
    if (!li) {
      li = el('li'); li.dataset.id = p.id;
      const n = el('span', '', p.name);
      n.append(' ', el('small', '', 'chef de file'), el('em'));
      li.append(button([dot(p), n, el('span', 'ride'), el('b')], () => openPerson(p.id), 'who')); $('list').append(li);
    }
    rows.delete(p.id); fresh(li, p); const called = li.firstChild.children[1].firstChild; if (called.data !== p.name) called.data = p.name; // prénom écrit en ouvrant le groupe
    li.className = `${status.get(p.id) ?? ''}${p === me ? ' me' : ''}`; li.style.setProperty('--c', colorOf(p)); li.firstChild.dataset.place = place(p) || '';
    const role = li.querySelector('small'), is = [p.id === s.lead && 'chef de file', p.id === s.helper && 'bras droit', p.id === s.tail && 'serre-file'].filter(Boolean); role.hidden = !is.length; write(role, is.join(', '));
    { const c = li.querySelector('.ride'), k = p === me ? rides(mine) : rides(p), was = `${k.id},${k.paint}`; if (c.dataset.k !== was) { c.dataset.k = was; c.replaceChildren(thumb(p === me ? mine : p)); } }
    li.querySelector('b').textContent = p === me ? 'toi' : dist(p);
    const e = eta(p); li.querySelector('em').textContent = p.sos ? 'a besoin d’aide' : status.get(p.id) === 'far' ? [coming.has(p.id) ? 'en route' : 'a décroché', parked(p)].filter(Boolean).join(', ') : !live(p) ? (p === me && denied ? 'le groupe ne te voit pas' : p !== me && p.vague && p.lat != null ? 'GPS imprécis' : p !== me && p.lat == null && lately.has(p.id) ? `${p.online ? 'sans position' : 'sans nouvelles'} depuis ${lasting(Date.now() - lately.get(p.id).at)}` : '') : pool.rides(p) !== p.id ? `avec ${pool.rides(p) === s.me ? 'toi' : nameOf(pool.rides(p))}` : [p.id === s.tail && rearNow?.alone ? 'personne derrière' : place(p) === 1 ? 'en tête' : rankOf(p), parked(p) || (e && `arrive vers ${hour(e.at)}`)].filter(Boolean).join(', ');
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
  latest = alerts.push({ text, type, more, still, mine: touched, role: /^Tu (fermes la route|es le (nouveau chef|bras droit))/.test(text) });
  if (IMPORTANT.includes(type)) { try { navigator.vibrate?.([200, 100, 200]); } catch {} if (fond) dire({ t: 'alerte', titre: text, texte: more ?? '' }); }
  chime(type);
}
let tune = '';
function chime(type) {
  const own = tune, how = load('voix', 'tout'); tune = ''; if (sound?.state !== 'running' || (own ? how === 'muet' : ['muet', 'alertes'].includes(how) && !IMPORTANT.includes(type))) return;
  sonne(); if (own) return void [523, 659, 988].forEach((f, i) => { // recalcul : trois notes claires qui montent
    const o = sound.createOscillator(), g = sound.createGain(), t = sound.currentTime + i * .11, end = i === 2 ? .5 : .2;
    o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.22, t + .012); g.gain.exponentialRampToValueAtTime(.001, t + end); o.connect(g).connect(sound.destination); o.start(t); o.stop(t + end + .02);
  });
  ({ back: [660, 880], info: [780] }[type] ?? [740, 520, 740]).forEach((f, i) => {
    const o = sound.createOscillator(), g = sound.createGain(), t = sound.currentTime + i * .17;
    o.frequency.value = f; g.gain.setValueAtTime(IMPORTANT.includes(type) ? .2 : .08, t); g.gain.exponentialRampToValueAtTime(.001, t + .16);
    o.connect(g).connect(sound.destination); o.start(t); o.stop(t + .17);
  });
}
const timbre = () => { const t = load('timbre', 'f1'); return t === 'm3' ? 'm2' : TIMBRES[t] ? t : 'f1'; };
// La fiche du dessus est la dernière ouverte, pas la dernière écrite dans la page.
const sheets = []; { const show = HTMLDialogElement.prototype.showModal; HTMLDialogElement.prototype.showModal = function () { const i = sheets.indexOf(this); if (i >= 0) sheets.splice(i, 1); sheets.push(this); return show.call(this); }; }
const topSheet = () => sheets.findLast(d => d.open) ?? [...document.querySelectorAll('dialog[open]')].at(-1);
let voice, voiceTimer, queuedVoice; // garder l'annonce en mémoire évite que certains navigateurs la coupent
let hushes = 0, lagging = null; // phrases en attente de leurs morceaux : dites dans l'ordre, oubliées si on coupe la voix
function speech(text, important, parts, late) {
  try {
    if (text == null) { hushes++; lagging = null; clearTimeout(queuedVoice); aloud?.stop(); return speechSynthesis.cancel(); }
    const v = load('voix', 'tout');
    if (pending && !important) return; // rien ne couvre la réponse à la question d'aide
    if (!text || v === 'muet' || (v !== 'tout' && !important) || (v === 'alertes' && important === 'turn')) return;
    if (important === 'turn' && (talkers.length || (aloud && sound && aloud.until - sound.currentTime > 2.5))) { if (parts) return false; } // un rappel lointain peut attendre, pas le virage lui-même
    const first = important && performance.now() - lastWord > 5000; // jamais par-dessus un appel à l'aide
    const keys = parts ?? (Object.values(PHRASES).includes(text) ? [Object.keys(PHRASES).find(k => PHRASES[k] === text)] : script(text));
    // Morceaux pas encore sur le téléphone : une seconde pour arriver, sinon la voix du téléphone dit la phrase entière. Un virage, lui, n'attend jamais.
    if (keys && !late && important !== 'turn' && sound?.state === 'running' && (lagging || (aloud?.open && !aloud.has(keys)))) {
      const n = hushes, mine = lagging = Promise.all([lagging, aloud.want(keys, 1100)]).then(() => { if (lagging === mine) lagging = null; if (n === hushes) speech(text, important, parts, true); }); return;
    }
    const phone = speechSynthesis.speaking || speechSynthesis.pending; clearTimeout(queuedVoice);
    if (keys && aloud?.has(keys) && sound.state === 'running') {
      if (phone) { if (!important) return; speechSynthesis.cancel(); } // jamais deux voix à la fois
      if (!important && aloud.until - sound.currentTime > 6) return; // pas de file d'attente interminable
      return void aloud.play(keys, first).catch(e => console.warn('voix', e));
    }
    const busy = phone, rest = aloud && sound ? (aloud.until - sound.currentTime) * 1000 : 0;
    if ((busy || rest > 6000) && !important) return;
    const u = voice = new SpeechSynthesisUtterance(text.replace(/(\d) km/g, '$1 kilomètres').replace(/(\d) m\b/g, '$1 mètres').replace(/(\d) min\b/g, '$1 minutes'));
    u.volume = LOUD[load('volume', 'fort')] ?? 1; u.lang = 'fr-FR'; const best = phoneVoice(); if (best) u.voice = best;
    u.onend = u.onerror = () => clearTimeout(voiceTimer);
    clearTimeout(voiceTimer);
    const start = () => { speechSynthesis.speak(u); voiceTimer = setTimeout(() => speechSynthesis.cancel(), Math.max(12_000, text.length * 120)); };
    if (busy && first) { speechSynthesis.cancel(); setTimeout(start, 120); } else if (rest > 0 && first) { aloud.stop(); start(); } else if (rest > 0) queuedVoice = setTimeout(start, rest + 80); else start();
  } catch {}
}

/* Talkie */
function mix() { if (aloud) aloud.out.gain.value = LOUD[load('volume', 'fort')] ?? 1; }
function setTalkers(ids) {
  talkers = ids;
  const me = ids.includes(state?.me), others = ids.filter(id => id !== state?.me).map(nameOf);
  const names = others.length > 1 ? `${others.slice(0, -1).join(', ')} et ${others.at(-1)}` : others[0];
  $('talking').hidden = !ids.length || (me && !names && micOn()); // micro ouvert au salon : son annonce suffit
  paintTalk();
  if (ids.length) write($('talking'), me ? (latched ? 'Tu parles, touche « Finir » pour rendre la parole' : micOn() ? `Tu parles avec ${names}` : demo ? 'Tu parles (démo : ta voix n’est pas envoyée)' : names ? `Tu parles avec ${names}` : state?.members.some(p => p.id !== state.me && p.online) ? 'Tes amis t’entendent' : 'Aucun ami connecté') : `${names} ${others.length > 1 ? 'parlent' : 'parle'}…`);
  if (ids.length && me && !latched && !demo && !micOn()) $('talking').append(el('small', '', 'Lâche pour couper. Pour garder le micro ouvert, touche juste une fois.'));
  $('talk').classList.toggle('on', me);
  beat();
  hush();
}
// Une seule règle : toucher ouvre le micro (au salon), retoucher le coupe. Tenir parle tant qu'on tient, et l'écran le dit.
let lockedAt = -1e9; // moment où un appui bref a ouvert le micro
// En démo il n'y a pas de salon : l'appui bref ouvre le micro, le suivant le ferme, et 4 s sans voix aussi.
let latched = 0, voicedAt = 0, listen = null;
const paintTalk = () => { write($('talk').querySelector('span'), latched ? 'Finir' : 'Parler'); $('talk').setAttribute('aria-label', latched ? 'Finir de parler' : 'Parler'); };
function release(e) {
  if (!pressing || latched) return;
  if (!['pointerup', 'keyup'].includes(e.type) || performance.now() - pressed > 400) return endTalk();
  if (!demo) return stayOpen();
  voicedAt = performance.now();
  latched = setInterval(() => { if (performance.now() - voicedAt > 4000) { endTalk(); bip(550); } }, 300); setTalkers(talkers);
}
// Le micro du talkie passe au salon sans se fermer : pas un mot de perdu. Le serveur garde la parole ouverte à tout le groupe
// jusqu'à 4 s de silence, puis seuls ceux du salon entendent : ainsi on ne parle jamais dans le vide en entrant.
function stayOpen() {
  if (state?.members.find(p => p.id === state.me)?.muted) { endTalk(true); return void joinParty(true); }
  const m = talk; pressing = false; $('talk').classList.remove('hold'); lockedAt = spokenAt = performance.now();
  talk = Object.assign(new Talk(sound, m.send), { next: m.next, calm: m.calm, out: m.out, vol: m.vol }); // la file des voix reçues continue
  gate = listen; openMic = m; m.send = toParty(m); party = { mic: true, deaf: new Set() }; lost = null; tellParty(); const key = document.activeElement === $('talk'); paintParty(); if (key) $('partyMic').focus();
  say('Micro ouvert', 'back', 'touche le micro pour couper', ''); latest.mic = true; setTalkers(talkers);
}
// Bip : le micro est vraiment ouvert. Utile en Bluetooth, où il met du temps. `sure` : verrouillé ou coupé, on le dit même si la voix du GPS est muette.
function bip(f = 1100, sure = false) {
  if (sound?.state !== 'running' || (!sure && load('voix', 'tout') === 'muet')) return; sonne();
  const o = sound.createOscillator(), g = sound.createGain(), t = sound.currentTime; o.frequency.value = f; g.gain.setValueAtTime(.08, t); g.gain.exponentialRampToValueAtTime(.001, t + .07); o.connect(g).connect(sound.destination); o.start(t); o.stop(t + .08);
}
let pressing = false, pressed = 0, tail = 0; // tail : la fin de la phrase part encore 0,2 s après le relâchement
async function startTalk() {
  if (latched) return endTalk();
  if (pressing || !link || !state) return;
  if (solo) { say('Tu roules seul', 'info', 'crée un groupe pour parler à tes amis', ''); latest.still = () => solo; return act('Rouler en groupe', () => show('convoi')); }
  pressing = true; pressed = performance.now(); voicedAt = Infinity; listen = new Gate(); speech(null); ears.open = 0; hideEars(); hush(); partyMic(); $('talk').classList.add('hold');
  if (tail) { clearTimeout(tail); tail = 0; if (talk?.node && !talk.dead && talkers.includes(state.me)) return void (voicedAt = performance.now()); talk?.stop(); } // repris aussitôt : le micro n'a pas été fermé
  if (demo) return void link.send({ t: 'talk', on: true });
  unlock(); // premier appui après un rechargement
  if (!sound || !navigator.mediaDevices) { endTalk(); return say('Micro indisponible', 'info', 'Écris un message à l’arrêt', 'Micro indisponible'); }
  const m = talk, on = () => pressing || openMic === m;
  try {
    audioMode('play-and-record');
    if (!await m.start() || !on()) return;
    if (!link?.send({ t: 'talk', on: true })) { endTalk(); return say('Pas de réseau', 'info', 'Ta voix n’est pas partie, réessaie', 'Pas de réseau'); }
    voicedAt = performance.now(); if (openMic === m) { bip(880, true); setTimeout(bip, 130, 1320, true); } else bip();
  } catch (e) { console.warn('micro', e.name); if (!on()) return; if (openMic === m) { m.stop(); openMic = null; setMic(false); } endTalk(); say('Micro refusé', 'info', 'Autorise-le pour parler au groupe', 'Micro refusé'); act('Comment faire', () => micHelp(() => startTalk().then(() => endTalk(true)))); }
}
function endTalk(quiet) {
  if (!pressing) return;
  pressing = false; clearInterval(latched); latched = 0; $('talk').classList.remove('hold'); paintTalk();
  const end = () => { tail = 0; talk?.stop(); audioMode(party?.mic ? 'play-and-record' : undefined); hush(); partyMic(); link?.send?.({ t: 'talk', on: false }); };
  if (quiet !== true && talk?.node && talkers.includes(state?.me)) tail = setTimeout(end, 200); else end();
}
$('talk').addEventListener('pointerdown', e => { e.preventDefault(); $('talk').setPointerCapture?.(e.pointerId); startTalk(); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) $('talk').addEventListener(ev, release);
$('talk').addEventListener('contextmenu', e => e.preventDefault());
$('talk').addEventListener('keydown', e => { if ([' ', 'Enter'].includes(e.key)) { e.preventDefault(); if (!e.repeat) startTalk(); } });
$('talk').addEventListener('keyup', release); $('talk').addEventListener('blur', release);
let freed = -1e9; for (const i of ['talk', 'partyMic']) for (const ev of ['pointerup', 'keyup']) $(i).addEventListener(ev, e => { freed = e.timeStamp; });
const alone = f => e => { if (e.timeStamp - freed > 700) f(); }; // lecteur d'écran : un clic, sans doigt ni touche. L'heure est celle du geste : sur un téléphone lent, le clic du même appui arrive bien plus tard
$('talk').addEventListener('click', alone(() => { if (latched) return endTalk(); startTalk(); release({ type: 'keyup' }); }));
addEventListener('pagehide', () => trip?.save());
let away = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) away = Date.now(); else if (link && !solo && !demo && state && here && Date.now() - away > 30_000 && Date.now() - here.at > 30_000) say('Te revoilà', 'info', 'Ta position ne bougeait plus pour le groupe', '');
  if (document.hidden) { endTalk(true); trip?.save(); } else { if (sound && sound.state !== 'running') sound.resume().catch(() => {}); ears.start(); } }); // le téléphone coupe l'écoute quand l'écran est caché

/* Salon vocal : on y reste, micro ouvert ou non, et chacun choisit qui il entend. */
// Les amis baissent pendant que le GPS parle, au salon comme au talkie : le virage passe d'abord.
let party = null, openMic = null, gate = null, chatty = false, invitedTo = false, lost = null, ringing = false, spokenAt = 0; // spokenAt : dernière voix, la mienne ou celle d'un ami ; lost : micro perdu tout seul, { tries, at } ; party : { mic, deaf: Set }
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
  if (n >= 32) { const p = state?.members.find(p => p.slot === n); if (!party || !p || party.deaf.has(p.id)) return; heard.set(p.id, Date.now()); spokenAt = performance.now(); beat(); }
  else if (party?.deaf.has(slots.get(n))) return;
  talk?.play(b);
}
async function joinParty(mic) {
  if (!link || !state || demo || solo) return;
  unlock(); if (!sound) return say('Son indisponible sur ce téléphone', 'info', 'Ferme puis rouvre l’application', 'Son indisponible sur ce téléphone');
  const fresh = !party; party ??= { mic: false, deaf: new Set() };
  if (fresh) { tellParty(); if (!mic) say('Tu es dans le salon', 'back', 'tu écoutes, micro coupé', ''); }
  setMic(mic);
}
function setMic(on, ring) { if (!party) return; if (on && state?.members.find(p => p.id === state.me)?.muted) { on = false; say('Le chef de file a coupé ton micro', 'info', 'tu peux écouter', ''); } lost = null; ringing = !!ring && on; spokenAt = performance.now(); alerts.drop(i => i.mic); if (party.mic && !on) { bip(440, true); link?.send?.({ t: 'talk', on: false }); } party.mic = on; tellParty(); hush(); partyMic(); paintParty(); }
function leaveParty(quiet) { if (!party) return; alerts.drop(i => i.mic); if (!quiet && party.mic) link?.send?.({ t: 'talk', on: false }); party = lost = null; heard.clear(); partyMic(); hush(); if (!quiet) tellParty(); beat(); paintParty(); }
const toParty = m => b => { // ce que capte le micro du salon : seule la voix part
  if (openMic !== m || !party?.mic) return;
  if (lost && !m.dead) { lost = null; tellParty(); paintParty(); }
  for (const x of gate.push(unfold(b), chatty && [...heard.keys()].some(id => id !== state?.me && airing(id)), gpsTalks() && !state?.members.some(p => p.sos))) { link?.sound?.(x); heard.set(state?.me, Date.now()); spokenAt = performance.now(); beat(); }
};
// Ouvre ou ferme vraiment le micro : fermé pendant le talkie et quand on parle au copilote.
async function partyMic() {
  const want = !!party?.mic && !pressing && !(ears?.open > Date.now());
  if (openMic?.dead && want) { // un appel l'a coupé : on dit « Coupé », et on le rouvre
    openMic.stop(); openMic = null; heard.delete(state?.me); lost = { tries: lost?.tries ?? 0, at: performance.now() + 2000 * (lost?.tries ?? 0) }; tellParty(); paintParty();
  }
  if (want === !!openMic) return;
  if (!want) { openMic.stop(); openMic = null; if (!pressing) audioMode(); heard.delete(state?.me); return; }
  if (!navigator.mediaDevices) { setMic(false); return say('Micro indisponible', 'info', 'Tu peux quand même écouter', 'Micro indisponible'); }
  if (lost) {
    if (document.hidden || performance.now() < lost.at) return;
    if (++lost.tries > 3) { setMic(false); return say('Micro coupé', 'info', 'touche « Coupé » pour le rouvrir', ''); }
  }
  gate = new Gate(); audioMode('play-and-record');
  const m = openMic = new Talk(sound); m.send = toParty(m);
  try { if (await m.start() && openMic === m && ringing) { ringing = false; bip(); } } catch (e) { console.warn('micro', e.name); if (openMic !== m) return; m.stop(); openMic = null; if (lost) return void (lost.at = performance.now() + lost.tries * 2000); setMic(false); say('Micro refusé', 'info', 'Tu peux quand même écouter le salon', 'Micro refusé'); act('Comment faire', () => micHelp(() => setMic(true))); }
}
// Fin des douze heures : prévenu 15, 10 puis 5 minutes avant. Seul, on continue sans rien demander (un jour au plus).
let warnedAt = 0, stayed = -1e9;
function closing(s) {
  const e = s.ends; $('stay').hidden = !e?.more || solo; if (!e) return void (warnedAt = 0);
  write($('stay'), e.over ? 'On continue' : 'On continue 6 h de plus'); if (e.over) return;
  if (solo) { if (e.more && performance.now() - stayed > 10_000) { stayed = performance.now(); link.send({ t: 'stay' }); } return; }
  const k = Math.ceil(e.left / 300_000) * 5; if (k === warnedAt || performance.now() < red) return; warnedAt = k;
  say(`Le groupe se termine dans ${k} min`, 'info', e.more ? '' : 'c’est la limite d’un jour, ouvrez-en un autre'); if (e.more) act('On continue', () => post({ t: 'stay' }));
}
$('stay').addEventListener('click', () => post({ t: 'stay' }));
const QUIET = 90_000; // micro oublié ouvert : coupé quand plus personne ne parle
let beating;
function beat() { // qui parle en ce moment : un simple passage toutes les 0,3 s tant qu'il y a du son
  if (beating) return; const turn = () => { chatty = [...heard.keys()].some(airing); talk?.duck(gpsTalks()); paintParty(); if (state && map && (chatty || !talkers.length)) cars(state); beating = chatty || talkers.length ? setTimeout(turn, 300) : 0; }; beating = 1; turn();
}
setInterval(() => { if (link && sound && sound.state !== 'running' && !document.hidden) sound.resume().catch(() => {}); if (party) partyMic();
  if (party?.mic && performance.now() - spokenAt > QUIET) { setMic(false); say('Micro coupé', 'info', 'plus personne ne parlait ; tu écoutes toujours', 'Micro coupé'); } }, 700); // un appel suspend aussi le son
function callParty(s) { // un ami ouvre le salon : on le propose une fois
  const there = s.members.filter(p => p.salon && p.id !== s.me); if (!there.length) invitedTo = false;
  else if (!party && !invitedTo && !demo && !solo) { invitedTo = true; say(`${there[0].name} est dans le salon vocal`, 'info', '', ''); act('Rejoindre', () => joinParty(false)); latest.invite = true; }
}
function paintParty() {
  if (party) alerts.drop(i => i.invite); // on y est déjà
  $('party').hidden = demo || solo || !state; const b = $('partyMic'); b.hidden = !party; $('talk').hidden = !!party; $('partyTop').hidden = $('party').hidden;
  if (!state || demo) return;
  const all = state.members.filter(p => p.salon), mic = micOn(), key = JSON.stringify([!!party, mic, [...party?.deaf ?? []], all.map(p => [p.id, p.name, p.skin, p.photo, p.salon, p.muted, isBlocked(p.id), airing(p.id)])]);
  if ($('party').dataset.key === key) return; $('party').dataset.key = key;
  b.replaceChildren(line(mic ? 'parler' : 'microff'), el('span', '', mic ? 'Ouvert' : 'Coupé'));
  $('partyTop').lastChild.replaceChildren(...all.length ? [...all.slice(0, 3).map(p => { const d = dot(p); d.classList.toggle('air', airing(p.id)); return d; }), el('b', '', String(all.length))] : ['Salon vocal']); $('partyQuit').hidden = !party; $('partyTop').classList.toggle('on', !!party); $('partyTop').setAttribute('aria-label', `${party ? 'Voir le salon vocal' : 'Écouter le salon vocal'}${all.length ? `, ${all.length} dedans` : ''}`); b.classList.toggle('open', mic); b.classList.toggle('air', airing(state.me)); b.setAttribute('aria-label', mic ? 'Couper mon micro' : 'Ouvrir mon micro');
  $('partyN').textContent = all.length ? `${all.length} dedans` : '';
  $('partyNote').textContent = party ? mic ? 'Ton micro est ouvert : parle normalement. ' + pilot() + ' est en pause.' : 'Tu entends tout le monde, personne ne t’entend. Sur la carte, garde le doigt sur « Coupé » pour dire un mot.' : all.length ? 'Entre pour les entendre.' : 'Sur la carte, touche « Parler » : ton micro reste ouvert. Garde le doigt dessus pour dire juste un mot.';
  $('partyOut').hidden = !!party; $('partyIn').hidden = !party;
  $('partyMe').textContent = mic ? 'Couper mon micro' : 'Ouvrir mon micro'; $('partyMe').classList.toggle('open', mic);
  const focus = document.activeElement?.dataset?.hear;
  $('partyList').replaceChildren(...all.map(p => {
    const li = el('li', airing(p.id) ? 'air' : ''), me = p.id === state.me, off = party?.deaf.has(p.id), n = el('span', '', me ? 'Toi' : p.name);
    n.append(el('small', '', isBlocked(p.id) ? 'bloqué par toi' : p.muted ? 'micro coupé par le chef de file' : off ? 'coupé pour toi' : airing(p.id) ? 'parle' : p.salon === 2 ? 'micro ouvert' : 'écoute')); li.append(dot(p), n);
    if (party && !me) { const x = button([line(off ? 'microff' : 'casque')], () => { off ? party.deaf.delete(p.id) : party.deaf.add(p.id); heard.delete(p.id); tellParty(); paintParty(); }, off ? 'off' : ''); x.dataset.hear = p.id; x.setAttribute('aria-pressed', !!off); x.setAttribute('aria-label', off ? `Réentendre ${p.name}` : `Ne plus entendre ${p.name}`); li.append(x); }
    return li;
  }));
  if (focus) $('partyList').querySelector(`[data-hear="${CSS.escape(focus)}"]`)?.focus();
}
$('partyJoin').addEventListener('click', () => joinParty(true)); $('partyHear').addEventListener('click', () => joinParty(false));
$('partyQuit').addEventListener('click', () => { leaveParty(); say('Tu as quitté le salon', 'info', '', ''); latest.invite = true; });
$('partyTop').addEventListener('click', () => { if (!party) return joinParty(false); show('convoi'); $('party').scrollIntoView({ block: 'center' }); });
$('partyLeave').addEventListener('click', () => leaveParty()); $('partyMe').addEventListener('click', () => setMic(!micOn()));
// Même geste qu'au talkie : appui bref, le micro s'ouvre ou se ferme ; appui long micro coupé, il reste ouvert tant qu'on tient.
{ const b = $('partyMic'), told = () => { if (party && !micOn()) { say('Micro coupé', 'info', 'tu entends toujours tes amis ; touche le micro pour parler', ''); latest.mic = true; } }, flip = () => { setMic(!micOn(), true); told(); }; let from = null; // { at, open } : début de l'appui, micro déjà ouvert ou non
  const down = () => { from = { at: performance.now(), open: micOn() }; if (!from.open) setMic(true, true); };
  const up = e => { if (!from) return; const f = from, short = performance.now() - f.at < 400 && ['pointerup', 'keyup'].includes(e.type); from = null; if (short && f.open) { setMic(false); told(); } else if (!short && !f.open) setTimeout(() => { if (!from) setMic(false); }, 200); };
  b.addEventListener('pointerdown', e => { e.preventDefault(); if (performance.now() - lockedAt < 500) return; b.setPointerCapture?.(e.pointerId); down(); }); // double appui : le second ne coupe pas ce que le premier vient d'ouvrir
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture', 'keyup', 'blur']) b.addEventListener(ev, up);
  b.addEventListener('keydown', e => { if ([' ', 'Enter'].includes(e.key)) { e.preventDefault(); if (!e.repeat) down(); } }); b.addEventListener('contextmenu', e => e.preventDefault()); b.addEventListener('click', alone(flip)); }

/* Messages et signalements */
const reached = () => demo || !!state?.members.some(p => p.id !== state.me && p.online); // un ami au moins peut voir l'appel à l'aide
const post = (m, d) => { if (d) $(d).close(); if (!link?.send(m)) say('Pas de réseau, rien n’est parti', 'info'); else return true; };
// Une ligne peut être morte sans que le téléphone le sache : on n'annonce « fait » qu'à la réponse du serveur. `done` reçoit cette réponse, ou rien au bout de 4 s ; elle peut encore arriver après. `touched` est rendu : c'est bien la réponse à un appui.
const replies = new Map(); let asks = 0;
function sure(m, done, d) {
  const r = ++asks, l = link, by = touched, end = a => { const was = touched; touched = by; try { done(a); } finally { touched = was; } }; if (!post({ ...m, r }, d)) return false;
  if (demo) { end({}); return true; }
  const t = setTimeout(() => { if (link === l) end(null); }, 4000);
  replies.set(r, a => { clearTimeout(t); replies.delete(r); end(a); }); return true;
}
const doubt = () => say('Pas confirmé', 'info', 'le réseau ne répond pas, réessaie', '');
const sendQuick = (k, d) => sure({ t: 'say', k }, a => !a ? doubt() : a.no ? say('Déjà envoyé au groupe', 'info', '', '') : say('Envoyé au groupe', 'back', QUICK[k] ?? ORDERS[k], ''), d);
// Un danger se pose là où l'on est : pas de signalement sur un point trop vieux ou trop flou. À l'arrêt, le GPS peut se taire une minute.
const placed = () => demo ? myself()?.lat != null : myself()?.lat != null && !link?.vague && since(link?.fix) < (here?.speed > 1.5 ? 10_000 : 60_000);
$('quick').append(...Object.entries(QUICK).map(([k, l]) => button([icon(k), l], () => sendQuick(k, 'messages'))));
$('orders').append(...Object.entries(ORDERS).map(([k, l]) => button(l, () => sendQuick(k, 'messages'))));
// Tirage au sort : le serveur choisit, le même nom sort chez tout le monde. Une fiche pour qui est à l'arrêt ou passager ; qui conduit n'a qu'une ligne, sans voix.
const LOTS = { musique: ['La musique', 'choisit la musique', 'casque'], cafe: ['Le café', 'paie le café', 'cafe'], arret: ['L’arrêt', 'choisit le prochain arrêt', 'drapeau'] };
const handsFree = () => demo || !!myself()?.ride || !moves();
$('lotsKinds').append(...Object.entries(LOTS).map(([k, [l, , i]]) => button([solid(i), l], () => sure({ t: 'tirage', k }, a => { if (!a) doubt(); else if (a.no) say(...({ vite: ['Attends un peu avant de retirer', 'info', 'un tirage toutes les vingt secondes'], seul: ['Personne d’autre n’est connecté', 'info', ''] }[a.no] ?? ['Arrête-toi d’abord', 'info', '']), ''); }, 'messages'))));
let rollFaces = 0;
function drawLot(m) {
  const l = LOTS[m.k], p = state?.members.find(p => p.id === m.id); if (!l || !p) return;
  const text = p.id === state.me ? `Toi, tu ${m.k === 'cafe' ? 'paies' : 'choisis'} ${l[1].split(' ').slice(1).join(' ')}` : `${p.name} ${l[1]}`;
  if (!handsFree() || state.members.some(p => p.sos) || (document.querySelector('dialog[open]') && !$('drawn').open)) return say(text, 'info', 'tiré au sort', '');
  clearInterval(rollFaces); const all = state.members.filter(p => p.online), box = $('drawnFace'), end = () => { clearInterval(rollFaces); box.className = 'won'; box.replaceChildren(dot(p)); write($('drawnSay'), `${text} !`); };
  write($('drawnT'), l[0]); write($('drawnSay'), 'On mélange…'); box.className = ''; if (!$('drawn').open) $('drawn').showModal();
  if (calm.matches || all.length < 2) return end();
  let i = 0; const next = () => { if (i++ > 14) return end(); box.replaceChildren(dot(all[i % all.length])); }; next(); rollFaces = setInterval(next, 130);
}
$('drawnOk').addEventListener('click', () => $('drawn').close()); $('drawn').addEventListener('close', () => clearInterval(rollFaces));
twice($('finish'), 'Appuie encore : tout le groupe s’arrête', () => post({ t: 'finish' }));
$('stops').append(...Object.entries(STOPS).map(([k, l]) => button([icon(k), l], () => state?.vote ? ($('messages').close(), say('Un vote est déjà en cours', 'info')) : post({ t: 'vote', k }, 'messages'))));
const reported = k => {
  $('hazards').close();
  if (!placed()) return say('Il faut ta position pour signaler', 'info');
  if (k === 'controle' && !zones()) return say('Pas disponible ici', 'info', '', '');
  if (performance.now() - warned < 3500) return say('Attends un instant avant un autre signalement', 'info');
  if (sure({ t: 'hazard', k }, a => {
    if (!a) return doubt(); if (a.no) return say('Il faut ta position pour signaler', 'info');
    const h = a.id && state?.hazards.find(h => h.id === a.id);
    if (a.twin && h?.by && h.by !== state.me) return say('Déjà signalé', 'back', `par ${nameOf(h.by)}`, '');
    say('Signalé au groupe', 'back', HAZARDS[k][0], '');
    // Un appui de travers se rattrape. Pas pour « contrôle » : le serveur en a déjà effacé l'auteur.
    if (a.id && k !== 'controle') act('Annuler', () => sure({ t: 'clear', id: a.id }, b => b ? say('Signalement retiré', 'back', '', '') : say('Retrait pas confirmé', 'info', 'le danger est peut-être encore affiché', '')));
  })) warned = performance.now();
};
// Zones de prudence : en France seulement, et si le serveur les accepte. La démo n'a pas de serveur.
const zones = (s = state) => demo || (!!s && !s.noControl && inFrance(s.members.find(p => p.id === s.me)));
$('kinds').append(...Object.entries(HAZARDS).map(([k, l]) => { const b = button([icon(k), l[0]], () => reported(k)); b.dataset.k = k; return b; }));
twice($('help'), "Appuie encore pour prévenir le groupe", () => { $('messages').close(); callHelp(); }, 10_000);
twice($('helpToo'), 'Appuie encore pour prévenir le groupe', () => callHelp(), 10_000);
// Appel à l'aide. La carte rouge dit où il en est ; elle marche aussi avant la première réponse du serveur.
const silence = () => demo || !base ? 0 : Math.max(0, Date.now() - base.got); // depuis le dernier mot du serveur
const calling = () => link?.urgent ? link.urgent.on : !!myself()?.sos;
function callHelp() { if (!link?.send || solo) return urgence(); if (!calling()) link.send({ t: 'sos', on: true }); show('carte'); paintSos(); }
const urgence = note => openUrgence(spot, note);
$('urgOpen').addEventListener('click', () => urgence());
$('howTo').addEventListener('click', helpSheet);
$('opinion').addEventListener('click', () => opinionSheet(!!here && Date.now() - here.at < 15_000 && here.speed > 2.8, !!link && !solo));
function paintSos(s = state, me = myself()) {
  const ask = link?.urgent, on = calling(), helps = (s?.members ?? []).filter(p => p.sos && p !== me), self = me ?? { id: s?.me ?? 'moi' }, other = helps.find(p => p.id === helping) ?? helps[0], h = on ? self : other ?? (ask && self); $('sos').hidden = !h;
  if (helping !== (h?.id ?? null)) { unsure(); helping = h?.id ?? null; } // « Sûr ? » visait quelqu'un d'autre
  $('drive').classList.toggle('calling', !!h); if (!h) return false;
  $('drive').classList.add('busy'); $('vote').hidden = true;
  const mine = h === self, p = mine ? helps[0] : h, next = !mine && helps.length > 1 && helps[(helps.indexOf(h) + 1) % helps.length], group = demo ? null : base?.members.find(p => p.id === s?.me), where = spotOf(p), name = id => s?.members.find(x => x.id === id)?.name, also = mine ? helps.length : helps.length - 1;
  const text = mine && myCall({ urgent: ask, sos: ask ? null : me?.sos, name, online: reached(), now: Date.now(), quiet: silence(), where: demo || !group ? undefined : spotOf(group), off: id => s?.members.find(x => x.id === id)?.online === false }), coming = (p?.sos?.coming ?? []).map(id => id === s.me ? 'tu y vas' : name(id) && `${name(id)} y va`).filter(Boolean);
  write($('sos').children[0], mine ? text[0] : `${h.name} a besoin d'aide`);
  write($('sos').children[1], mine ? text[1] + (p ? ` ${p.name} a aussi besoin d'aide.` : '') : [where ? (me?.lat != null ? `à ${km(metres(me, where))} de toi` : '') : 'position inconnue', where && aged(where), ...coming, also > 0 && `et ${also} autre${also > 1 ? 's' : ''}`].filter(Boolean).join(', '));
  const late = mine && text[2] === 'late', go = !mine && !!h.sos.got && !lostCalls.has(h.id), onWay = go && h.sos.coming.includes(s.me);
  $('sos').classList.toggle('mine', mine); $('sos').classList.toggle('brief', onWay); // une fois la réponse donnée, la carte rouge se fait petite
  write($('sosSee'), late ? 'Envoyer' : p ? 'Voir' : 'Ma position'); $('sosSee').hidden = !late && !!p && !where;
  $('sosSee').onclick = () => { if (late) { link.send({ t: 'sos', on: true }); return paintSos(); } if (!p) return urgence(); show('carte'); map.look(where); paintView(); };
  $('sosGo').hidden = !go; $('sosGo').setAttribute('aria-pressed', onWay); write($('sosGo'), onWay ? 'Tu y vas' : 'J’y vais'); $('sosGo').onclick = () => { if (post({ t: 'saw', id: h.id, n: h.sos.n, go: !onWay }) && !demo) { going.set(h.sos.n, !onWay); seen.set(h.sos.n, Date.now()); } };
  if (!$('sosEnd').classList.contains('sure')) write($('sosEnd'), late ? 'Annuler' : lostCalls.has(h.id) ? 'Masquer' : 'Fin de l’alerte'); $('sosEnd').hidden = mine ? !on : s.lead !== s.me && !lostCalls.has(h.id);
  $('sosNext').hidden = !next; write($('sosNext'), next ? `Passer à ${next.name}` : ''); $('sosNext').onclick = () => { unsure(); helping = next.id; paintSos(); };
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
for (const i of ['destSet', 'goto']) $(i).addEventListener('click', () => { if (i === 'goto' && state?.dest?.libre && !there && able()) return free(false); show('lieux'); if (able()) $('q').focus(); });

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
  if (a.name !== 'Point choisi') { lieux.recent = [a, ...lieux.recent.filter(b => !same(a, b) || a.name !== b.name)].slice(0, 6); keepPlaces(); }
  show('carte'); return true;
}
function choose(a) {
  const { name, where, lat, lon } = a, place = { name, where, lat, lon };
  clearSearch();
  if (!slotting) return void travel(place);
  lieux[slotting] = place; const k = slotting; slotting = null; keepPlaces(); show('lieux'); say(`${SLOTS[k]} enregistré${k === 'maison' ? 'e' : ''}`, 'back', name, '');
}
function row(a, star = true) {
  const li = el('li'), me = whereAmI(), twin = b => same(a, b) && a.name === b.name, on = lieux.stars.some(twin);
  li.append(button([el('b', '', a.name), el('span', '', [a.where, me?.lat != null && km(metres(me, a))].filter(Boolean).join(' · '))], () => choose(a), 'place-go'));
  if (star) { const b = button(icon('etoile'), () => { lieux.stars = on ? lieux.stars.filter(b => !twin(b)) : [{ name: a.name, where: a.where, lat: a.lat, lon: a.lon }, ...lieux.stars].slice(0, 20); keepPlaces(); li.replaceWith(row(a)); paintPlaces(); }, 'fav'); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', `${a.name} dans les favoris`); li.append(b); }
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
  const p = new URLSearchParams({ q }), me = whereAmI(); if (quick) p.set('s', '1');
  if (me?.lat != null) { p.set('lat', me.lat.toFixed(2)); p.set('lon', me.lon.toFixed(2)); }
  const r = await fetch('api/search?' + p, { signal }); if (!r.ok) throw new Error(r.status);
  // Le serveur ne connaît ma position qu'à un kilomètre près : l'ordre exact des magasins se fait ici.
  const l = await r.json(), shops = me ? l.filter(a => a.proche).sort((a, b) => metres(me, a) - metres(me, b)) : []; return shops.length ? l.map(a => (a.proche ? shops.shift() : a)) : l;
}
// Où je suis : le groupe, sinon le téléphone, sinon là où j'étais la dernière fois.
function whereAmI() { const me = myself(), p = me?.lat != null ? me : here?.lat != null ? here : kept('ici'); if (p?.lat == null) return null; store('ici', JSON.stringify({ lat: +p.lat.toFixed(2), lon: +p.lon.toFixed(2) })); return p; }
async function suggest(quick) {
  clearTimeout(typing); looking?.abort();
  const q = $('q').value.trim(), me = looking = new AbortController();
  $('saved').hidden = q.length > 0;
  if (q.length < 3 && !/^(bp|bk|hm)$/i.test(q)) { $('found').replaceChildren(); $('findNote').textContent = q || !quick ? 'Écris au moins trois lettres.' : ''; return; }
  if (!quick) $('findNote').textContent = 'Recherche…';
  try {
    const list = await places(q, quick, me.signal);
    if (me !== looking) return;
    $('found').replaceChildren(...list.map(a => row(a)));
    $('findNote').textContent = list.length ? 'Touche une adresse pour la choisir.' : !whereAmI() ? 'J’attends ta position GPS pour trouver le plus proche. Tu peux aussi ajouter la ville.' : quick ? 'Rien pour l’instant. Appuie sur Chercher pour regarder plus loin.' : 'Rien trouvé. Essaie avec la ville.';
  } catch (e) { if (e.name !== 'AbortError' && me === looking && !quick) $('findNote').textContent = 'La recherche ne répond pas. Tu peux choisir sur la carte.'; }
}
$('q').addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(() => suggest(true), 250); if (!$('q').value) suggest(true); });
$('find').addEventListener('submit', e => { e.preventDefault(); $('q').blur(); suggest(false); });

/* Copilote vocal */
function pilot() { return load('nomcopilote', '') || 'Jarvis'; } // le nom que la personne lui a donné
let earsTimer, pending = null, chosen = -1e9; // chosen : destination déjà annoncée par le copilote
const hideEars = () => { clearTimeout(earsTimer); $('ears').hidden = true; };
function showEars(title, text, ms) { write($('ears').firstChild, title); write($('ears').children[1], text); $('ears').hidden = false; clearTimeout(earsTimer); if (ms) earsTimer = setTimeout(hideEars, ms); }
/* Arrêt voté : le chef choisit parmi trois endroits. La destination d'avant attend, et revient d'un appui. */
let halt = null, onward = kept('suite'), onwardAt = -1e9; // onwardAt : choix à l'instant, le serveur n'a pas encore répondu. halt : { k, list } affiché ; onward : { code, stop, dest }
async function offer(k) {
  const mine = halt = { k, list: null }; refresh();
  const end = () => { if (halt === mine) { halt = null; refresh(); } }; setTimeout(end, 90_000);
  let l = []; const me = myself(); try { l = me?.lat != null ? await findHalt(k, own?.goal ? own : path, me) : []; } catch {} if (halt !== mine) return;
  mine.list = l; if (!l.length) { end(); return say('Aucun endroit trouvé près de la route', 'info', 'cherche dans Lieux', ''); }
  refresh();
}
function paintHalt(s, me, hidden) {
  const on = halt && !hidden && !s.vote && able(s); $('halt').hidden = !on;
  if (on && $('halt').of !== halt.list) { $('halt').of = halt.list;
    write($('halt').firstElementChild, `Arrêt ${STOPS[halt.k]} : où ?`); write($('halt').children[1], halt.list ? '' : 'Je cherche sur ta route…');
    $('haltList').replaceChildren(...(halt.list ?? []).map(a => { const b = button([el('b', '', a.name), el('span', '', [haltLabel(a), a.where].filter(Boolean).join(' · '))], () => {
      // Deux arrêts de suite : le but d'avant est déjà un arrêt, la vraie destination est celle qui attend.
      const was = onward?.code === state?.code && state?.dest && metres(state.dest, onward.stop) < 30 ? onward.dest : s.dest && !s.dest.libre && state?.dest; halt = null; if (!travel({ name: a.name, where: a.where, lat: a.lat, lon: a.lon })) return refresh();
      onward = was ? { code: state.code, stop: { lat: a.lat, lon: a.lon }, dest: { name: was.name, lat: was.lat, lon: was.lon } } : null; onwardAt = performance.now(); store('suite', JSON.stringify(onward));
    }, 'place-go'); return b; }));
  }
  // Une autre destination choisie entre-temps : il n'y a plus rien à reprendre.
  if (onward && performance.now() - onwardAt > 6000 && (onward.code !== s.code || (s.dest && metres(s.dest, onward.stop) > 30 && metres(s.dest, onward.dest) > 30))) { onward = null; store('suite', ''); }
  const go = onward && able(s) && (!s.dest || metres(s.dest, onward.stop) < 30) && ((there && s.dest) || (me?.lat != null && metres(me, onward.stop) < 300)); $('onward').hidden = !go;
  if (go) write($('onward').lastElementChild, `Repartir vers ${onward.dest.name}`);
}
$('haltNo').addEventListener('click', () => { halt = null; refresh(); });
$('onward').addEventListener('click', () => { const d = onward?.dest; if (d && travel(d)) { onward = null; store('suite', ''); $('onward').hidden = true; } });
const reply = (text, spoken = text) => { showEars(pilot(), text, Math.max(7000, text.length * 90)); speech(spoken, true); };
const ears = new Ears({
  state: s => {
    if (s === 'listen' || s === 'wake') { if (natif && s === 'wake') { speech(null); partyMic(); } else chime('info'); /* le téléphone sonne déjà en ouvrant la dictée */ showEars('Je t’écoute', pending ? 'Réponds oui ou non' : state && !able() ? `Exemple : où est ${nameOf(state.lead)} ?` : 'Exemple : emmène-nous à Monaco', 12_000); }
    else if (s === 'idle') { if (pending) return unheard(pending); if ($('ears').firstChild.textContent === 'Je t’écoute') showEars(pilot(), 'Je n’ai rien entendu. Appuie pour réessayer.', 4000); }
    else if (s === 'network') showEars(pilot(), 'La reconnaissance vocale a besoin du réseau.', 6000);
    else { if (load('microrefus', '')) store('mainslibres', ''); store('microrefus', '1'); paintHands(); // deux refus : on ne redemande plus
      showEars(pilot(), 'Le micro ou la reconnaissance vocale est refusé par ce navigateur.', 7000); }
  },
  bavard: () => gpsTalks(),
  partial: t => { if (t) showEars('Je t’écoute', t, 12_000); }, heard: t => { showEars(pilot(), t, 7000); obey(understand(t), t).then(offerHands).catch(e => { console.warn(e); reply('Je n’ai pas pu le faire.', PHRASES.compris); }); },
});
// Ce que la liste ne connaît pas part vers l'IA du serveur, avec les derniers échanges pour suivre la conversation.
let past = [], heardIa = null; // heardIa : dernière réponse libre, pour pouvoir la signaler dans Menu, Copilote
$('iaFlag').addEventListener('click', () => heardIa && openFlag({ ia: heardIa, text: heardIa.a }));
async function think(q) {
  const s = state, e = eta(myself());
  showEars(pilot(), 'Je réfléchis…', 12_000);
  let r; try { const a = await fetch('api/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ q, me: pilot(), past: past.filter(p => Date.now() - p.at < 180_000), n: s.members.length, hour: hour(Date.now()), dest: s.dest?.name, left: e && `${km(e.left)}, arrivée vers ${hour(e.at)}` }) }); r = await a.json(); } catch { r = { why: 'panne' }; }
  if (!state) return;
  if (r.why) return reply(r.why === 'slow' ? 'J’ai beaucoup de questions en ce moment. Réessaie dans une minute.' : 'Je n’arrive pas à réfléchir pour l’instant. Réessaie dans un moment.');
  past = [...past, { q, a: r.said, at: Date.now() }].slice(-3);
  if (r.act === 'none') { heardIa = { q, a: r.said }; $('iaFlag').hidden = false; return reply(r.said); }
  return obey({ do: r.act, k: r.k, mode: r.k, place: r.place, name: r.place }, q);
}
const UNSURE = 'Le réseau ne répond pas. Je ne sais pas si c’est parti.';
async function obey(c, raw = '') {
  if (!state) return;
  const s = state, me = myself(), was = pending; pending = null;
  if (c.do === 'repeat') { if (was?.sos) return askHelp(was); pending = was; const t = repeat(c.k === 'turn'); return t ? showEars(pilot(), t, 7000) : reply('Je n’ai rien à répéter.'); }
  if (was && c.do === 'go') { // « Oui, emmène-moi à l'hôpital » : l'appel d'abord, la route ensuite
    if (answer(raw) === 'oui') { was(); return void setTimeout(() => state && obey(c), 5000); }
    say('Ton appel à l’aide n’est pas parti', 'info', 'touche « J’ai besoin d’aide » pour prévenir le groupe', '');
  }
  if (was && c.do !== 'go') { // la question d'aide : seul un vrai refus annule, le doute repose la question
    const a = answer(raw); if (a === 'non') return reply(PHRASES.annule);
    return a === 'oui' || c.do === 'sos' ? was() : askTwice(was);
  }
  if (c.do === 'no') return reply(/annul/i.test(raw) ? 'Il n’y a rien à annuler.' : 'D’accord.');
  if (c.do === 'unsos') { if (!calling()) return reply('Aucun appel à l’aide en cours.'); show('carte'); return reply(`Pour arrêter l’appel, touche « ${$('sosEnd').textContent} » sur la carte.`); }
  if (c.do === 'go') {
    if (!able(s)) return reply(PHRASES.cheffile);
    if (c.slot) return lieux[c.slot] ? arrive(lieux[c.slot]) : reply(PHRASES.maison);
    showEars(pilot(), `Je cherche ${c.place}…`, 12_000);
    let list; try { list = await places(c.place); } catch { return reply('La recherche ne répond pas.', PHRASES.reseau); }
    return list.length ? arrive(list[0]) : reply(`Je n’ai rien trouvé pour ${c.place}.`, PHRASES.rien);
  }
  if (c.do === 'eta') {
    const e = eta(me); if (!s.dest) return reply(PHRASES.sansdest); if (s.dest.libre && !there) return reply(me?.lat != null ? `Tu es à ${km(metres(me, s.dest))} de ${s.dest.name} à vol d’oiseau. En trajet libre, je ne calcule pas l’heure.` : 'En trajet libre, je ne calcule pas l’heure.'); if (!e) return reply(PHRASES.calcul);
    const ms = e.at - Date.now(); return reply(`Il reste ${km(e.left)}, soit ${lasts(ms)}. Arrivée vers ${hour(e.at)}.`, `Il reste ${km(Math.max(10, e.left))}, ${Math.max(1, Math.round(ms / 60_000))} min, ${hour(e.at)}`);
  }
  if (c.do === 'time') return reply(`Il est ${hour(Date.now())}`);
  if (c.do === 'where') {
    const k = slug(c.name), p = s.members.find(p => p !== me && slug(p.name) === k) ?? s.members.find(p => p !== me && k && (slug(p.name).startsWith(k) || k.startsWith(slug(p.name)))) ?? s.members.find(p => p !== me && c.name.split(/[\s’']+/).some(w => slug(w) && slug(w) === slug(p.name))); // « la voiture de Sam »
    if (!p && me?.lat != null && !demo && /^(la|le|les|l|un|une)\b/i.test(c.name)) { // « Où est la station la plus proche ? » : un lieu, pas quelqu'un
      let l = []; try { l = await places(c.name.replace(/^(la|le|les|l|un|une)\b[’' ]*/i, '')); } catch {} const r = l[0];
      return reply(r ? `${r.name}, à ${km(metres(me, r))} de toi.` : PHRASES.rien);
    }
    if (!p || p.lat == null || me?.lat == null) return reply(PHRASES.inconnu);
    find(p.id); const d = `à ${km(Math.max(10, metres(me, p)))} de toi`; return reply(live(p) ? `${p.name} est ${d}` : `${p.name} était ${d} il y a ${lasting(p.age)}`);
  }
  if (c.do === 'status') { if (s.members.length === 1) return reply(PHRASES.seul); if (silence() > 8000) return reply(`Je n’ai plus de nouvelles du groupe depuis ${lasting(silence())}.`);
    const here = p => !['far', 'lost'].includes(status.get(p.id)) && (live(p) || (p.ride && live(s.members.find(x => x.id === p.ride) ?? {}))); // un passager compte avec sa voiture
    return reply(s.members.every(p => p === me ? status.get(p.id) !== 'far' : here(p)) ? PHRASES.complet : PHRASES.manque); }
  if (c.do === 'libre' || c.do === 'guide') { if (!s.dest) return reply(PHRASES.sansdest); if (!able(s)) return reply(PHRASES.cheffile); if (!!s.dest.libre === (c.do === 'libre')) return reply(c.do === 'libre' ? 'Tu es déjà en trajet libre.' : 'Le guidage est déjà en route.'); if (free(c.do === 'libre')) reply(c.do === 'libre' ? 'Trajet libre. L’arrivée reste sur la carte.' : 'Je reprends le guidage.'); return; }
  if (c.do === 'clear') { if (!able(s)) return reply(PHRASES.cheffile); if (post({ t: 'dest' })) reply(PHRASES.retire); return; }
  if (c.do === 'stop') { if (s.vote) return reply(PHRASES.vote); if (post({ t: 'vote', k: c.k })) reply(`Je propose un arrêt : ${STOPS[c.k]}`, PHRASES.propose); return; }
  if (solo && c.do === 'sos') urgence();
  if (solo && ['hazard', 'say', 'stop', 'sos'].includes(c.do)) return reply(c.do === 'sos' ? 'Tu roules seul, personne ne serait prévenu. En cas de danger, appelle le 112.' : 'Tu roules seul pour l’instant. Ouvre un groupe pour prévenir tes amis.', PHRASES.seul);
  if (c.do === 'hazard') { if (!placed()) return reply(PHRASES.gps); if (c.k === 'controle' && !zones()) return reply('Pas disponible ici'); if (performance.now() - warned > 3500 && sure({ t: 'hazard', k: c.k }, a => reply(...(!a ? [UNSURE] : a.no ? [PHRASES.gps] : [`Signalé au groupe : ${HAZARDS[c.k][0]}`, PHRASES.signale])))) warned = performance.now(); return; }
  if (c.do === 'say') { sure({ t: 'say', k: c.k }, a => reply(...(a ? [`Envoyé au groupe : ${QUICK[c.k]}`, PHRASES.envoye] : [UNSURE]))); return; }
  if (c.do === 'view') { show('carte'); map.show(c.mode); paintView(); return reply(PHRASES.dessus); }
  if (c.do === 'sos') { // on confirme : un appel à l'aide déclenché par erreur affolerait tout le groupe
    if (calling()) return reply([...$('sos').children].slice(0, 2).map(e => e.textContent).join('. '));
    const call = () => { callHelp(); const l = link, end = performance.now() + 3500; // on ne dit « prévenu » qu'une fois l'appel confirmé
      const wait = () => { if (link !== l) return; const got = l.urgent ? 0 : myself()?.sos?.got?.filter(id => state.members.some(p => p.id === id)).length; if (!got && (l.urgent || reached()) && performance.now() < end) return void setTimeout(wait, 150); reply(l.urgent ? 'Ton appel n’est pas encore parti. Je réessaie tout seul. En cas de danger, appelle le 112.' : got ? PHRASES.sosok : [...$('sos').children].slice(0, 2).map(e => e.textContent).join('. ')); }; wait(); }; call.sos = true; return askHelp(call);
  }
  if (c.do === 'unknown' && c.text && brain && !demo) return think(c.text);
  if (c.do === 'help') return reply(PHRASES.aidez);
  reply(c.text ? `J’ai entendu « ${c.text} », mais je ne sais pas faire ça.` : PHRASES.compris, PHRASES.compris);
}
let asking; // « Répète » repose la question au lieu d'annuler l'appel
function askHelp(call) { reply(PHRASES.sosconfirme); pending = call; clearTimeout(asking); asking = setTimeout(answerNow, 5200, call); }
function answerNow(call) {
  if (pending !== call) return; clearTimeout(asking);
  if (pressing || gpsTalks()) return void (asking = setTimeout(answerNow, 500, call)); // la question n'est pas finie : le micro l'entendrait
  ears.open = Date.now() + 9000; partyMic(); ears.once(); asking = setTimeout(unheard, 9600, call); // libère d'abord le micro du salon
}
function unheard(call) { if (pending !== call) return; clearTimeout(asking); if (ears.open > Date.now()) return void (asking = setTimeout(unheard, 1000, call)); pending = null; askTwice(call); }
function askTwice(call) { // pas compris ou rien entendu : une deuxième question, puis on dit clairement que rien n'est parti
  if (call.asked) return reply('Je n’ai pas compris : ton appel n’est pas parti. Appuie sur « J’ai besoin d’aide », ou appelle le 112 en cas de danger.');
  call.asked = true; askHelp(call);
}
function arrive(a) { if (demo) { reply(`${a.name} : dans la démo, le trajet ne change pas.`, PHRASES.demo); return; } if (travel(a, true)) chosen = performance.now(), reply(`${a.name}${a.where ? ', ' + a.where : ''}. C’est parti !`, PHRASES.okdest); }
$('ask').addEventListener('click', () => {
  if (!Ears.ok) return say('Ce navigateur ne reconnaît pas la voix', 'info', 'Essaie avec Chrome ou Safari à jour', '');
  if (!$('ears').hidden && ears.open) { pending = null; ears.stop(); return hideEars(); }
  speech(null); if (pending) return answerNow(pending); // on répond sans attendre la fin de la question
  ears.open = Date.now() + 9000; partyMic(); ears.once(); // libère d'abord le micro du salon
});
$('earsOff').addEventListener('click', () => { pending = null; ears.stop(); hideEars(); });
// Application Android : le petit modèle d'écoute (42 Mo) se télécharge une fois, après accord ; les versions d'avant ne savent pas attendre le nom.
const veilleur = natif && +(/RallypoteAndroid\/(\d+)/.exec(navigator.userAgent)?.[1] ?? 0) >= 3; let oreille = '', veutMains = false;
const MAINS = { reseau: 'Le téléchargement s’est arrêté. Touche « Désactivé » pour reprendre.', place: 'Il manque de la place : libère 130 Mo.', abime: 'Le fichier reçu est abîmé. Réessaie.' };
quand('appel', m => ears.appel(m.texte));
quand('veille', m => {
  const nom = pilot(); oreille = m.etat === 'charge' || m.etat === 'absente' ? m.etat : 'prete';
  write($('handsText'), m.etat === 'charge' ? `Téléchargement : ${m.pct ?? 0} %` : m.erreur ? MAINS[m.erreur] : m.etat === 'absente' ? 'La première fois, 42 Mo à télécharger.' : m.etat === 'occupee' ? 'En attente : le micro sert ailleurs, ou il est coupé dans les réglages rapides.' : m.etat === 'panne' ? 'Le micro ne répond pas. Appuie sur le bouton de ' + pilot() + '.' : m.etat === 'refus' ? 'Micro refusé. Autorise-le dans les réglages du téléphone.'
    : m.connu === false ? `Dis « Copilote » : je ne sais pas guetter « ${nom} ».` : `Dis « ${nom} », attends le petit son, puis demande.`);
  if (m.etat === 'panne' || m.etat === 'refus') { ears.guette = false; ears.hands(false); paintHands(); }
  if (m.erreur) veutMains = false; paintHands();
  if (m.etat === 'prete' && veutMains && !ears.free) { veutMains = false; hands(true); store('mainslibres', '1'); }
});
const paintHands = () => { write($('sumCopilote'), ears.free ? 'Mains libres' : 'Avec le bouton'); const on = ears.free; $('hands').setAttribute('aria-checked', on); $('hands').textContent = on ? 'Activé' : veutMains && oreille === 'charge' ? 'En cours…' : 'Désactivé'; };
function hands(on, doigt) {
  if (on && natif && !veilleur) return void write($('handsText'), 'Mets à jour l’application Rallypote pour t’en servir.');
  if (on && natif && oreille !== 'prete') { if (oreille === 'absente' && !doigt) return; veutMains = true; if (oreille === 'absente') { oreille = 'charge'; dire({ t: 'modele', fait: 'charge' }); } return paintHands(); } // démarre tout seul une fois prêt
  if (on && !Ears.ok) return void write($('handsText'), 'Ce navigateur ne reconnaît pas la voix. Essaie avec Chrome ou Safari.'); veutMains = false; ears.hands(on); paintHands();
}
$('hands').addEventListener('click', () => { hands(!ears.free && !veutMains, true); store('mainslibres', ears.free || veutMains ? '1' : ''); });
paintHands();
// Proposé une seule fois, à l'arrêt, à quelqu'un qui vient de se servir du copilote.
function offerHands() {
  if (natif || demo || solo || !state || ears.free || load('copilotevu', '') === '2' || load('mainslibres', '-') !== '-' || (myself()?.speed ?? 0) > 1.5) return;
  store('copilotevu', '2'); setTimeout(() => { if (!state || ears.free) return; say(`${pilot()} mains libres ?`, 'info', 'il écoute alors en continu ; réglable dans Menu', ''); act('Activer', () => { hands(true); store('mainslibres', ears.free ? '1' : ''); }); }, 7500);
}
function christen() { rebaptize(pilot()); if (natif) { if (!veilleur) hands(true); else if (ears.guette) { ears.halt(); ears.start(); } else dire({ t: 'modele', fait: 'etat' }); } else if (Ears.ok) write($('handsText'), `Dis « ${pilot()} », puis ta demande.`); $('ask').lastChild.textContent = pilot(); $('pilotName').value = pilot(); for (const e of document.querySelectorAll('[data-nom]')) e.textContent = pilot(); $('hands').setAttribute('aria-label', pilot() + ' mains libres'); }
$('pilotForm').addEventListener('submit', e => {
  e.preventDefault(); $('pilotName').blur();
  const n = $('pilotName').value.replace(/[^\p{L} '’-]/gu, '').replace(/\s+/g, ' ').trim(), bad = n ? fitName(n) : null;
  if (bad) return void ($('pilotNote').textContent = bad === 'court' ? 'Trop court : choisis un nom d’au moins quatre lettres, il sera mieux reconnu.' : 'Ce mot revient trop souvent dans les conversations. Choisis-en un autre.');
  store('nomcopilote', n && n.toLowerCase() !== 'jarvis' ? n[0].toUpperCase() + n.slice(1) : ''); christen();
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
  if (to === 'lieux') paintPlaces(); if (to === 'amis' && moved) hub();
  if (to !== 'carte' && moved) { if (!dragged && !calm.matches) $('p-' + to).animate([{ transform: `translateX(${Math.sign(way) * 60}px)`, opacity: .3 }, { transform: 'none', opacity: 1 }], { duration: 170, easing: 'ease-out' }); $('p-' + to).scrollTop = 0; $('t-' + to).focus({ preventScroll: true }); }
  if (state) paint();
}
// Glisser d'un menu à l'autre : la fenêtre suit le doigt. Sur la carte elle-même, le doigt déplace la carte ; on glisse sur le bandeau du bas.
const ORDER = [...$('tabs').children].map(b => b.dataset.tab), calm = matchMedia('(prefers-reduced-motion: reduce)');
let drag = null, slid = 0, finish = null;
const pageOf = t => (t && t !== 'carte' ? $('p-' + t) : null);
const slideTo = (p, x) => { if (p) p.style.transform = x == null ? '' : `translateX(${x}px)`; };
function dragStart(e) {
  if (e.touches.length === 1) dragEnd(true); // la fin du geste d'avant s'est perdue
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
  requestAnimationFrame(() => { if (finish !== end) return; slideTo(from, go ? -side * d.wide : 0); slideTo(to, go ? 0 : side * d.wide); });
  if (go) mark(next);
  timer = setTimeout(end, 210);
}
// Une liste redessinée retire la ligne sous le doigt : ses événements n'arrivent plus qu'à elle.
const orphan = e => { if (!e.target.isConnected) e.type === 'touchmove' ? dragMove(e) : dragEnd(e.type === 'touchcancel', e); };
$('drive').addEventListener('touchstart', e => { if (!e.target.closest('.page,footer')) return; for (const k of ['touchmove', 'touchend', 'touchcancel']) e.target.addEventListener(k, orphan, { passive: false }); dragStart(e); }, { passive: true });
addEventListener('resize', () => dragEnd(true));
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
  const p = them(); if (!p) return void $('person').close(); { const c = $('personCar'), k = rides(p), was = `${k.id},${k.paint}`; c.hidden = false; if (c.dataset.k !== was) { c.dataset.k = was; c.replaceChildren(thumb(p), `Roule en ${model(k.id).name}`); } }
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
  write($('sumSon'), VOICES[v] + (v === 'muet' ? '' : `, volume ${VOLUMES[load('volume', 'fort')].toLowerCase()}`)); write($('voicesNote'), VOICE_NOTES[v] + (iphone && v !== 'muet' ? ' ' + muted : ''));
  write($('sumCarte'), `${COLORS_OF[load('couleurs', 'auto')]}, ${load('vue', '3d') === '2d' ? 'à plat' : 'en relief'}`);
  write($('sumDangers'), off ? `${Object.keys(HAZARDS).length - off} sur ${Object.keys(HAZARDS).length}` : 'Tous'); paintHands();
  $('mute').replaceChildren(icon(v)); $('mute').setAttribute('aria-label', v === 'muet' ? 'Remettre la voix' : 'Couper la voix');
}
const spoken = k => { if (k === 'muet') speech(null); else loadVoice(); };
const voices = choice('voices', 'voix', VOICES, 'tout', spoken);
choice('volume', 'volume', VOLUMES, 'fort', async () => { mix(); if (!aloud || load('voix', 'tout') === 'muet') return; aloud.pick(timbre()); aloud.stop(); if (await aloud.want(['test'])) aloud.play(['test'], true); });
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
let slept = 0; // dit une seule fois par ouverture
addEventListener('veille', e => setTimeout(() => { if (link && !slept && performance.now() > red) slept = 1, say('Garde l’écran allumé', 'info', e.detail === 'ios' ? 'Réglages, Luminosité et affichage, Verrouillage automatique : Jamais, le temps du trajet' : navigator.wakeLock ? 'Ton téléphone refuse de le faire seul, souvent à cause de l’économie de batterie' : 'Ton téléphone ne peut pas le faire seul', ''); }, 3000));
$('timbres').append(...Object.entries(TIMBRES).map(([k, l]) => { const b = button(l, async () => {
  store('timbre', k); tones(); if (!aloud) return;
  b.classList.add('wait'); aloud.stop(); aloud.pick(k); aloud.shut = 0; const ok = await aloud.want(['test']); b.classList.remove('wait'); loadVoice();
  if (timbre() !== k) return;
  if (!ok) return say('Cette voix ne se charge pas', 'info', 'La voix de ton téléphone la remplace', '');
  aloud.play(['test'], true);
}); b.value = k; return b; }));
function tones() { for (const b of $('timbres').querySelectorAll('button')) b.setAttribute('aria-pressed', b.value === timbre()); }
tones();
$('drop').addEventListener('click', () => { link?.drop(); show('carte'); });
const goodbye = () => { if (!link) return; dropWay(); const crew = demo || solo ? [] : state?.members.filter(p => p.id !== state.me && p.online) ?? []; const code = crew.length && state.code; crew.length ? part(link, ws => farewell(ws, crew)) : link.leave(); quit('', true); if (code) comeBack(code); };
twice($('leave'), 'Appuie encore pour terminer', goodbye);
// Quitter depuis la carte : une fiche, pas de second appui à deviner. Le choix le plus courant est en premier.
$('stop').addEventListener('click', () => {
  if (!link || !state) return; const crew = !demo && !solo && state.members.length > 1;
  const help = calling(), alone = solo || demo, all = crew && state.dest, [yes, route, off] = ['stopYes', 'stopRoute', 'stopOff'].map(i => (a, b) => { write($(i).firstChild, a); write($(i).lastChild, b); });
  yes(help ? `Arrêter mon appel et ${alone ? 'terminer' : 'quitter'}` : alone ? 'Terminer le trajet' : 'Quitter le groupe', help ? 'Tes amis ne seront plus prévenus' : crew ? 'Les autres continuent sans toi' : solo ? 'Gardé dans Mes trajets, à partir de 300 m' : '');
  if (state.dest?.libre) route('Reprendre le guidage', 'Affiche de nouveau l’itinéraire'); else route(all ? 'Trajet libre pour tous' : 'Trajet libre', all ? 'Même arrivée, chacun prend la route qu’il veut' : 'L’arrivée reste sur la carte, tu prends la route que tu veux');
  off('Tout éteindre', `${alone ? 'Coupe' : 'Quitte le groupe, coupe'} le GPS et ferme l’application`);
  $('stopOff').hidden = !natif || help; $('stopNo').hidden = !help;
  $('stopRoute').hidden = help || demo || there || !state.dest || !able(); $('stopBox').showModal();
});
const stopping = (id, f) => $(id).addEventListener('click', () => { $('stopBox').close(); f(); });
stopping('stopYes', goodbye); stopping('stopNo', () => {}); stopping('stopRoute', () => free(!state?.dest?.libre)); stopping('stopOff', shutdown);
$('music').addEventListener('click', musique); $('music2').addEventListener('click', musique);
/* Application Android */
// Éteindre : on quitte le groupe, on range le trajet, puis Android ferme tout (GPS, notification, page).
function shutdown() {
  document.documentElement.classList.add('fin'); dire({ t: 'sors' }); // l'écran disparaît tout de suite : on ne repasse pas par l'accueil
  // Sans réseau, le départ ne part pas : on garde de quoi revenir, et de quoi arrêter un appel à l'aide que le groupe verrait encore.
  const l = link, kept2 = ['dernier', 'appel'].map(k => [k, load(k, '')]); l?.leave(); if (l) quit(); if (l && !l.over) for (const [k, v] of kept2) if (v) store(k, v); const end = Date.now() + 2500; // remis tout de suite : rouverte aussitôt, l'application n'attendrait pas
  (function wait() { if (l && !l.over && Date.now() < end) return void setTimeout(wait, 100); dire({ t: 'fini' }); })();
}
if (natif) {
  // La page « Supprimer mon compte » s'ouvrirait dans le navigateur, qui ne connaît pas ce compte-ci : tout se fait dans Mon profil.
  for (const a of document.querySelectorAll('a[href="suppression.html"]')) a.addEventListener('click', e => { e.preventDefault(); document.querySelector('.profile-row').click(); setTimeout(() => $('eraseMe').scrollIntoView({ block: 'center' }), 300); });
  $('off').hidden = false; twice($('off'), 'Appuie encore pour éteindre', shutdown); $('off').addEventListener('click', e => { if (calling() && e.currentTarget.classList.contains('sure')) e.currentTarget.textContent = 'Arrêter ton appel à l’aide et éteindre ?'; }); // Un appel à l'aide ne s'arrête pas d'un seul appui sur la notification.
  let sureOff = 0; quand('eteindre', () => { if (calling() && Date.now() - sureOff > 15_000) { sureOff = Date.now(); return dire({ t: 'reste', texte: 'Ton appel à l’aide est en cours. Appuie encore sur Éteindre pour l’arrêter.' }); } shutdown(); });
  quand('fond', m => { if (m.on) { if (pressing || latched) endTalk(true); ears.open = 0; ears.halt(); hideEars(); trip?.save(); } else { if (sound && sound.state !== 'running') sound.resume().catch(() => {}); ears.start(); if (state) refresh(); } });
  quand('mini', m => { map?.bare2(m.on); map?.show('me'); paintView(); if (!m.on) return; for (const d of document.querySelectorAll('dialog[open]:not(#urgence)')) d.close(); if (choosing) pick(null); show('carte'); });
  quand('retour', () => { const top = topSheet(); if (top) return top.close(); if (!link) return dire({ t: 'reduire' }); if (choosing) { slotting = null; pick(null); map.show('me'); paintView(); } else if (tab !== 'carte') show('carte'); else if (calling()) $('stop').click(); else dire({ t: 'reduire' }); });
  // La musique baisse pendant qu'une voix parle.
  let low = false; setInterval(() => { const on = gpsTalks() || talkers.length > 0 || [...heard.keys()].some(id => id !== state?.me && airing(id)); if (on || party) sonne(); if (on !== low) dire({ t: 'baisse', on: low = on }); }, 200);
}
// Texte de la notification permanente ; `seul` : rien à suivre, Android peut éteindre de lui-même après un long arrêt.
let told2 = '';
function tellPhone(s, my) {
  if (!natif || demo) return; const n = s.members.length, bits = [!solo && (n > 1 ? `Groupe de ${n}` : 'Groupe ouvert'), s.dest?.libre ? 'trajet libre' : my && `arrivée vers ${hour(my.at)}`].filter(Boolean).join(', ');
  const m = { t: 'etat', titre: s.dest ? `En route vers ${s.dest.name}` : solo ? 'Rallypote est allumé' : 'Tu roules avec ton groupe', texte: bits || 'Le GPS continue. Touche pour revenir.', seul: solo && !s.dest, aide: calling() }, k = JSON.stringify(m);
  if (k !== told2) { told2 = k; dire(m); }
}
// Parti par erreur : dix minutes pour revenir.
function comeBack(code) { const b = $('rejoin'); b.hidden = false; const t = setTimeout(() => { b.hidden = true; }, 600_000); b.onclick = () => { clearTimeout(t); $('code').value = code; enter('join'); }; }
$('leave').addEventListener('click', e => { if (calling() && e.currentTarget.classList.contains('sure')) e.currentTarget.textContent = 'Arrêter ton appel et quitter ?'; });
// Bouton retour du téléphone : ferme la fiche ou revient à la carte au lieu de quitter le trajet.
addEventListener('popstate', () => {
  if (!link || linked()) return; // un lien touché n'est pas un retour : « hashchange » s'en occupe
  history.pushState(null, '', location.href);
  const top = topSheet();
  if (top) top.close(); else if (choosing) { slotting = null; pick(null); map.show('me'); paintView(); } else if (tab !== 'carte') show('carte'); else $('stop').hidden ? say('Pour quitter, ouvre Menu', 'info', 'puis Terminer le trajet', '') : $('stop').click();
});
$('invite').addEventListener('click', async () => {
  if (!state) return;
  const url = new URL('.', location.href).href + '#' + state.code, who = $('name').value.trim(), text = `${who ? `${who} t’invite à rouler` : 'Viens rouler avec moi'} sur Rallypote, le GPS où tout le groupe se voit sur la carte. Touche le lien et écris ton prénom : rien à installer.\nCode : ${state.code}`, done = t => { $('invite').textContent = t; setTimeout(label, 2000); };
  if (!demo && navigator.share) { try { await navigator.share({ title: 'Rejoins mon groupe', text, url }); } catch {} return; }
  try { await navigator.clipboard.writeText(demo ? state.code : `${text}\n${url}`); done('Copié'); } catch { done('Appuie longuement sur le code pour le copier'); }
});
$('qrShow').addEventListener('click', () => showQr($('qr').hidden));
function showQr(on) {
  $('qr').hidden = !on; $('qrShow').setAttribute('aria-expanded', on); $('qrShow').textContent = on ? 'Cacher le QR code' : 'Montrer le QR code';
  if (on && state) drawQr();
}
let qrOf = '';
async function drawQr() {
  const text = new URL('.', location.href).href + (demo ? '' : '#' + state.code); if (qrOf === text) return;
  $('qr').innerHTML = await qr(text, 'QR code pour rejoindre le groupe'); qrOf = text;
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
  const y = yearly(l); $('yearOpen').hidden = !y; if (y) { $('yearOpen').textContent = `${y.title} en affiche`; $('yearOpen').onclick = () => openSouvenir({ title: y.title, alt: y.alt, note: y.note, name: `${y.together ? 'notre' : 'mon'}-annee-${y.year}.png`, make: () => yearPoster(y) }); }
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
  const t = shown, n = ++painting, began = performance.now(); picture = null; $('poster').removeAttribute('src'); $('frame').querySelector('svg')?.remove(); if (!shot) $('frame').prepend(sketch(t.pts, 1080, 1920, ROUTE_BOX)); $('share').disabled = true; $('shot').textContent = shot ? 'Enlever la photo' : 'Ajouter ma photo';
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
$('share').addEventListener('click', () => sendPicture(picture, posterName(), $('share'), "Partager l'affiche"));
twice($('erase'), 'Appuie encore pour supprimer', () => { forget(shown.id); $('recap').close(); countTrips(); if ($('trips').open) listTrips(); });
dispatchEvent(new Event('parti')); // toujours en dernier : vieux.js sait que tout a démarré
