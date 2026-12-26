// Vrai groupe : positions GPS du téléphone, envoyées au serveur.
import { natif, quand } from './natif.js';
import { metres } from './logic.js';
import { OLD } from './urgence.js';
export const pledge = token => { try { const c = JSON.parse(localStorage.getItem('appel')); return c?.token === token && token ? c : null; } catch { return null; } };
// Le jeton d'un vrai groupe (« dernier ») et celui du trajet seul (« seul ») sont rangés à part : rouler seul ne fait pas perdre sa place dans le groupe.
export const kept = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
// Temps écoulé même si l'heure du téléphone est corrigée en route ; la seconde horloge peut, elle, s'arrêter quand il dort : on croit la plus grande.
const stamp = () => ({ d: Date.now(), p: performance.now() });
export const since = s => (s ? Math.max(Date.now() - s.d, performance.now() - s.p) : Infinity);
// Format court : on remet les nouvelles positions dans le dernier état complet, `gone` secondes plus tôt.
export function merge(full, list, gone) {
  const at = new Map(list.map(x => [x[0], x])), less = o => o && { ...o, left: Math.max(0, o.left - gone * 1000) };
  return { ...full, vote: less(full.vote), ready: less(full.ready), ...(full.ends && { ends: less(full.ends) }), ...(full.hazards && { hazards: full.hazards.map(h => (h.left == null ? h : less(h))) }), members: full.members.map((p, i) => { const x = at.get(i); return x ? { ...p, lat: x[1], lon: x[2], speed: x[3], heading: x[4], age: x[5] * 100 } : p.age == null ? p : { ...p, age: p.age + gone * 1000 }; }) };
}
// Départs que le serveur n'a pas confirmés (réseau coupé, page fermée) : gardés douze heures et redits dès qu'il répond, sinon les autres verraient un absent jusqu'à la fin.
const owed = () => { const l = kept('departs'); return Array.isArray(l) ? l.filter(x => x?.token && Date.now() - x.at < 12 * 3600_000) : []; };
const owe = l => { try { l.length ? localStorage.setItem('departs', JSON.stringify(l.slice(-5))) : localStorage.removeItem('departs'); } catch {} };
const paid = token => { if (kept('departs')) owe(owed().filter(x => x.token !== token)); };
const telling = new Set(); // jetons dont le départ est en train d'être dit
const address = () => { const url = new URL('live', location.href); url.protocol = url.protocol.replace('http', 'ws'); url.hash = ''; return url; };
function settleUp(mine) {
  paid(); // les trop vieux s'effacent
  for (const { code, token } of owed()) {
    if (token === mine) { paid(token); continue; } // revenu à cette place entre-temps
    if (telling.has(token)) continue; telling.add(token);
    const ws = new WebSocket(address()), t = setTimeout(() => ws.close(), 10_000);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'join', code, token, leaving: true, v: 2 }));
    ws.onclose = e => { clearTimeout(t); telling.delete(token); if (e.code === 1000) paid(token); };
  }
}
// Avant iOS 18.4, l'iPhone accorde l'écran allumé à une application de l'écran d'accueil, mais ne le fait pas (bug WebKit 254545).
const asleep = (ua = navigator.userAgent) => { const v = /(?:iPhone|iPad|iPod).* OS (\d+)_(\d+)/.exec(ua); return !!v && navigator.standalone === true && +v[1] * 100 + +v[2] < 1804; };
let current = null; quand('tic', () => current?.tick());
export class Live {
  constructor(on) { this.on = on; this.wait = 1000; current = this; }
  // Application Android sans fenêtre : ses minuteries dorment, le téléphone donne le rythme.
  tick() { if (this.over) return; if (this.due && Date.now() >= this.due) { clearTimeout(this.timer); this.due = 0; return this.open(); } this.watch?.(); this.redo?.(); if (!this.leaving) this.pulse?.(); }
  create(who) { this.hello = { t: 'create', once: crypto.randomUUID(), ...who }; this.open(); this.locate(); }
  join(code, who, token) { this.hello = { t: 'join', code, token, once: crypto.randomUUID(), ...who }; const s = token && [kept('dernier'), kept('seul')].find(x => x?.token === token); if (s?.ticket) this.hello.ticket = s.ticket; this.recall(token); this.open(); if (token) this.locate(); } // nouveau venu : la position attend que le code soit bon
  open() {
    const ws = this.ws = new WebSocket(address());
    ws.binaryType = 'arraybuffer';
    this.heard = stamp();
    // Le serveur parle toutes les 5 s : un long silence veut dire que le réseau est mort sans prévenir.
    this.guard ??= setInterval(this.watch = () => {
      if (this.over || since(this.heard) < 12_000 || this.ws.readyState > 1) return;
      const dead = this.ws; dead.onmessage = dead.onopen = dead.onclose = null; dead.close();
      this.lost();
    }, 2000);
    this.again ??= setInterval(this.redo = () => { this.push(); if (this.id && !this.leaving && since(this.saved) > 300_000) this.keep(); }, 3000); // l'heure gardée est celle de la dernière activité
    ws.onopen = () => ws.send(JSON.stringify({ ...this.hello, v: 2, ...(this.leaving && { leaving: true }) })); // v : je sais lire le format court
    ws.onmessage = e => {
      this.heard = stamp();
      if (typeof e.data !== 'string') return void (this.leaving || this.on.sound(e.data));
      let m = JSON.parse(e.data);
      if (m.t === 'p') { if (!this.full) return; m = merge(this.full, m.p, since(this.fullAt) / 1000); }
      if (m.t === 'state') { this.full = m; this.fullAt = stamp(); }
      if (m.t === 'in') {
        this.wait = 1000; this.crowd = false; this.id = m.id; this.light = m.v === 2; this.full = null;
        this.hello = { ...this.hello, t: 'join', code: m.code, token: m.token };
        if (!this.leaving) this.keep();
        if (this.leaving) return void this.send({ t: 'leave' }); // la fermeture dira que c'est reçu
        this.on.link(true); settleUp(m.token); if (!this.vis) this.locate();
        if (this.vague) this.send({ t: 'vague' }); else if (this.last && since(this.fix) < 60_000) this.send(this.last);
        // Serveur redémarré : il a oublié l'appel que le groupe voyait encore, on le remet.
        if (m.back) this.on.event({ t: 'back' });
        if (m.back && this.call && !this.urgent) { this.urgent = { t: 'sos', on: true, ...this.call }; this.call = null; }
        this.push();
      } else if (m.t === 'ticket') { if (!this.leaving) { this.hello.ticket = m.ticket; this.keep(); }
      } else if (m.t === 'state') {
        if (this.leaving) return;
        if (m.code !== this.hello.code) { this.hello.code = m.code; this.keep(); }
        // L'appel à l'aide n'est considéré comme parti que lorsque le serveur le montre.
        this.settle(m.members.find(p => p.id === this.id)?.sos);
        this.on.state({ ...m, me: this.id });
      }
      // Trop de monde : la place n'est pas perdue, on revient tout seul.
      else if (m.t === 'no' && !this.leaving && (m.why === 'foule' || (m.why === 'slow' && (this.hello.token || this.hello.t === 'create')))) { this.crowd = true; ws.close(); }
      else if (m.t === 'no') { const quiet = this.leaving; this.stop(); if (!quiet) this.on.refused(m.why === 'code' && (this.id || this.hello.token) ? 'gone' : m.why); }
      else if (m.t === 'sosoff') { if (this.leaving || m.n !== (this.urgent?.n ?? this.call?.n)) return; this.urgent = this.call = null; this.note(); this.on.event(m); } // arrêté par le chef : on ne le renvoie plus
      else if (!this.leaving) this.on.event(m);
    };
    ws.onclose = e => {
      if (this.over) return;
      const why = { 4000: 'elsewhere', 4001: 'removed', 4002: 'ended' }[e.code];
      if (this.leaving && (why || e.code === 1000)) return this.stop(); // départ reçu ; l'écran est déjà ailleurs, il n'a rien à apprendre
      if (why) { this.stop(e.code === 4000); return this.on.refused(why); }
      if (e.code === 4008 && e.reason === 'trop de connexions') this.crowd = true;
      if (this.crowd) this.wait = Math.max(this.wait, 5000);
      if (e.code === 1012) this.wait = 1000 + Math.random() * 4000; // le serveur redémarre : on ne revient pas tous à la même seconde
      this.lost();
    };
  }
  lost() {
    if (this.leaving && ++this.leaving > 12) return this.stop(false, true); // on le redira plus tard
    if (!this.leaving) this.on.link(false);
    this.due = Date.now() + this.wait; this.timer = setTimeout(() => { this.due = 0; this.open(); }, this.wait);
    this.wait = Math.min(this.wait * (1.4 + Math.random() * .6), 15_000);
  }
  // Le second exemplaire sert à revenir si l'onglet a été fermé par erreur.
  keep() { this.saved = stamp(); try { sessionStorage.setItem('groupe', JSON.stringify(this.hello)); localStorage.setItem(this.alone ? 'seul' : 'dernier', JSON.stringify({ code: this.hello.code, token: this.hello.token, ticket: this.hello.ticket, at: Date.now() })); } catch {} }
  // Renvoie faux si rien n'est parti ; un appel à l'aide, lui, est répété jusqu'à ce que le serveur le montre.
  send(m) {
    if (m.t === 'sos' && (m.on || m.id === this.id)) { this.urgent = { ...m, n: m.on ? Math.random().toString(36).slice(2, 10) : this.urgent?.n ?? this.call?.n, at: Date.now() }; this.note(); return this.push(); }
    if (this.ws?.readyState !== 1) return false;
    this.ws.send(JSON.stringify(m)); return true;
  }
  push() {
    const u = this.urgent; if (this.leaving || this.over) return false;
    if (!u) return this.place();
    if (u.late || !this.id || this.ws?.readyState !== 1) return false;
    const { at, late, ...m } = u, s = this.spot;
    this.ws.send(JSON.stringify({ ...m, ...(!u.on && { id: this.id }), ...(u.on && s && { lat: s.lat, lon: s.lon, acc: s.acc, ago: Math.max(0, Date.now() - s.at) }) })); return true;
  }
  // Appel déjà parti, GPS imprécis : aucun point ordinaire ne part, on redonne donc le lieu approximatif avec le même appel (dix secondes au moins entre deux envois).
  place() {
    const c = this.full?.members.find(p => p.id === this.id)?.sos, s = this.spot;
    if (!c?.n || c.n !== this.call?.n || !s || (!(s.acc > 100) && c.lat != null) || (s.at === this.placed?.at && c.lat != null) || since(this.placed?.sent) < 10_000 || this.ws?.readyState !== 1) return false;
    this.placed = { at: s.at, sent: stamp() };
    this.ws.send(JSON.stringify({ t: 'sos', on: true, n: c.n, lat: s.lat, lon: s.lon, acc: s.acc, ago: Math.max(0, Date.now() - s.at) })); return true;
  }
  settle(sos) {
    const u = this.urgent, now = Date.now();
    if (u && (u.on ? sos && (!sos.n || sos.n === u.n) : !sos)) { this.urgent = null; this.call = u.on ? { n: u.n, at: now } : null; this.note(); }
    else if (!u && sos) { if (sos.n && (this.call?.n !== sos.n || now - this.call.at > 60_000)) { this.call = { n: sos.n, at: now }; this.note(); } } // `at` : dernière fois que le groupe le voyait
    else if (!u && this.call) { this.call = null; this.note(); }
  }
  // L'appel est gardé sur le téléphone : une page rechargée ne le perd pas.
  note() { const u = this.urgent, c = u ? { on: u.on, n: u.n, at: u.at } : this.call && { n: this.call.n, at: this.call.at, sent: true }; try { c ? localStorage.setItem('appel', JSON.stringify({ ...c, token: this.hello?.token })) : localStorage.removeItem('appel'); } catch {} }
  recall(token) { const c = pledge(token); if (!c) return; const late = (c.sent || c.on) && Date.now() - c.at > OLD && { late: true }, x = { n: c.n, at: c.at, ...late }; c.sent ? this.call = x : this.urgent = { t: 'sos', on: c.on, ...x }; } // `late` : application rouverte longtemps après, on demande avant d'envoyer
  sound(b) { if (this.ws?.readyState === 1 && this.ws.bufferedAmount < 65536) this.ws.send(b); }
  follow() {
    if (this.geo != null) navigator.geolocation.clearWatch(this.geo);
    this.geo = navigator.geolocation.watchPosition(p => {
      const c = p.coords;
      this.denied = false;
      // Trop imprécis (antenne du réseau, « position exacte » éteinte) : ce point ferait croire que la personne est ailleurs. Il ne part pas,
      // et ne rajeunit pas l'ancien. `rough` : pour un appel à l'aide, où un lieu approximatif vaut mieux que rien.
      if (c.accuracy > 100) {
        this.rough = { lat: c.latitude, lon: c.longitude, acc: Math.round(c.accuracy), at: Date.now() };
        if (!(this.spot?.acc <= 100 && Date.now() - this.spot.at < 120_000)) this.spot = this.rough; // un point grossier n'en remplace pas un bon et récent
        if (this.vague) this.on.gps(false, false, c.accuracy); else { this.on.gps(true); this.haze ??= setTimeout(() => { this.vague = true; this.on.gps(false, false, this.rough.acc); if (this.id) this.send({ t: 'vague' }); }, 10_000); }
        return;
      }
      clearTimeout(this.haze); this.haze = this.rough = null; this.vague = false;
      this.on.gps(true); this.fix = stamp();
      // Certains téléphones ne donnent pas la vitesse : on la déduit de deux points.
      const here = { lat: c.latitude, lon: c.longitude }, dt = since(this.was?.at) / 1000, v = c.speed ?? (dt < 10 && metres(this.was, here) > 5 ? Math.min(60, metres(this.was, here) / dt) : 0);
      this.spot = { ...here, acc: c.accuracy ?? null, at: Date.now() }; // dernier point connu : il sert à l'appel à l'aide
      // À l'arrêt, le cap du GPS part dans tous les sens : on ne le croit qu'en roulant.
      const dir = v < 1.5 ? null : c.heading ?? (dt < 10 && metres(this.was, here) > 5 ? (Math.atan2((here.lon - this.was.lon) * Math.cos(here.lat * Math.PI / 180), here.lat - this.was.lat) * 180 / Math.PI + 360) % 360 : null);
      // L'application suit sa propre position sans attendre le serveur ni le réseau.
      this.on.fix({ ...here, speed: v, heading: dir, acc: c.accuracy ?? null });
      if (since(this.sent) < 900) return;
      this.sent = stamp(); this.was = { ...here, at: this.sent };
      this.last = { t: 'pos', ...here, speed: v, heading: dir };
      if (this.id) this.send(this.last);
    }, e => { if (e.code !== 3) this.last = null; this.denied = e.code === 1; this.on.gps(false, e.code === 1, undefined, e.off); }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 20_000 });
  }
  locate() {
    this.follow(); this.awake();
    // Écran verrouillé, le téléphone coupe le GPS : on le relance au retour.
    this.vis = () => { if (document.visibilityState === 'visible') { this.awake(); this.follow(); } };
    document.addEventListener('visibilitychange', this.vis);
    this.tap = () => this.awake(true); for (const e of ['pointerup', 'keyup']) document.addEventListener(e, this.tap);
    // Refusée puis accordée sans quitter la page : on repart tout seul.
    navigator.permissions?.query({ name: 'geolocation' }).then(p => { if (this.over || this.leaving) return; this.perm = p; p.onchange = () => { if (this.denied && p.state !== 'denied') this.follow(); }; }).catch(() => {});
    // À l'arrêt le GPS peut se taire : on répète la dernière position, mais une minute au plus,
    // sinon un chef sans GPS semblerait immobile et déclencherait de fausses alertes.
    this.beat = setInterval(this.pulse = () => { if (this.last && this.id && !this.vague && since(this.sent) > 8000 && since(this.fix) < 60_000 && (natif || document.visibilityState === 'visible')) { this.sent = stamp(); this.send(this.last); } }, 4000);
  }
  // iPhone : refusé tant qu'on n'a pas touché l'écran. On redemande donc à chaque appui, jusqu'à l'obtenir ; on ne prévient que si un appui n'y change rien.
  async awake(touched) {
    if (this.waking || (this.lock && !this.lock.released)) return; this.waking = true;
    try {
      const l = this.lock = await navigator.wakeLock.request('screen'), at = performance.now(); if (this.over || this.leaving) l.release();
      l.addEventListener?.('release', () => { if (performance.now() - at > 5000 && document.visibilityState === 'visible' && !this.over && !this.leaving) this.awake(); });
      if (asleep()) this.doze('ios');
    } catch { if (document.visibilityState === 'visible' && (touched || !navigator.wakeLock)) this.doze(); }
    this.waking = false;
  }
  doze(why) { if (!this.dozy) { this.dozy = true; dispatchEvent(new CustomEvent('veille', { detail: why })); } }
  leave() {
    // On cesse d'émettre tout de suite. Le départ n'est acquis que lorsque le serveur ferme la ligne : sinon on le redit dès que le réseau revient.
    if (this.id) this.send({ t: 'leave' });
    this.owing(); this.quiet(); this.leaving = 1;
    if (!this.id && !this.hello.token) this.stop();
  }
  owing() { const { code, token } = this.hello ?? {}; if (!token || this.alone) return; telling.add(token); owe([...owed().filter(x => x.token !== token), { code, token, at: Date.now() }]); }
  stop(elsewhere, later) { // elsewhere : la même place est ouverte dans un autre onglet, qui se sert de ce qui est gardé
    this.over = true; telling.delete(this.hello?.token); if (this.leaving && !later) paid(this.hello?.token);
    clearInterval(this.guard); clearInterval(this.again);
    clearTimeout(this.timer);
    this.quiet(elsewhere);
    this.ws?.close();
  }
  quiet(elsewhere) {
    clearInterval(this.beat); clearTimeout(this.haze); this.haze = null; if (this.perm) this.perm.onchange = null;
    navigator.geolocation.clearWatch(this.geo);
    document.removeEventListener('visibilitychange', this.vis); for (const e of ['pointerup', 'keyup']) document.removeEventListener(e, this.tap);
    this.lock?.release?.().catch(() => {});
    // Un départ peut finir alors qu'on roule déjà dans un autre groupe : on n'efface que sa propre place.
    const drop = (box, k) => { if (JSON.parse(box.getItem(k))?.token === this.hello?.token) box.removeItem(k); };
    try { drop(sessionStorage, 'groupe'); if (elsewhere) return; drop(localStorage, this.alone ? 'seul' : 'dernier'); if (pledge(this.hello?.token)) localStorage.removeItem('appel'); } catch {}
  }
}
