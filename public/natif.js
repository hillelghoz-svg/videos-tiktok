// Lien avec l'application Android (dossier android/). Dans un navigateur, rien ne change : `natif` est faux et ce fichier ne fait rien.
// La page parle au téléphone par messages ({ t: … }), le téléphone répond par `natifRecoit`. Ce que la vue Android ne sait pas faire
// (GPS en arrière-plan, voix, dictée, partage, fichiers) est remplacé ici sous le même nom que dans un navigateur : le reste de l'application n'en sait rien.
const pont = globalThis.RallypoteNatif;
export const natif = !!pont;
export const dire = m => { if (pont) try { pont.dire(JSON.stringify(m)); } catch (e) { console.warn('natif', e.message); } };
const list = new Map();
export const quand = (e, f) => { (list.get(e) ?? list.set(e, []).get(e)).push(f); };
export let fond = false; // l'application n'est plus à l'écran (ni en grand, ni en petit) ; le trajet continue

export let mini = false; // petite carte par-dessus une autre application : on ne peut pas y toucher la page

if (natif) {
  const root = document.documentElement; root.classList.add('natif');
  globalThis.natifRecoit = m => { for (const f of list.get(m.e) ?? []) try { f(m); } catch (e) { console.warn('natif', m.e, e); } };
  quand('fond', m => { fond = m.on; root.classList.toggle('fond', m.on); });
  quand('mini', m => { mini = m.on; root.classList.toggle('mini', m.on); dispatchEvent(new Event('resize')); });
  const swap = (o, k, value) => Object.defineProperty(o, k, { value, configurable: true, writable: true });

  // L'application est installée : pas de « Installer sur mon téléphone ».
  const media = matchMedia.bind(globalThis); swap(globalThis, 'matchMedia', q => (/display-mode: standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : media(q)));

  /* Position : elle vient du service Android, qui continue écran éteint. */
  const eyes = new Map(); let n = 0, off, last = null, rights = { geolocation: 'prompt', microphone: 'prompt' }; const asked = [];
  const wrong = (code, message) => ({ code, message, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 });
  const late = x => { clearTimeout(x.t); if (x.wait) x.t = setTimeout(() => { x.no?.(wrong(3, 'délai')); late(x); }, x.wait); };
  // Avant la question d'Android : dire que la position sert aussi en arrière-plan. Une seule fois.
  const told = () => { try { return localStorage.getItem('accordpos') === '1'; } catch { return false; } }, sheet = document.getElementById('accordPos'); let yes = false;
  const start = () => { if (told() || yes || rights.geolocation === 'granted') return dire({ t: 'gps', on: true }); for (const x of eyes.values()) clearTimeout(x.t); if (!sheet.open) sheet.showModal(); };
  document.getElementById('posYes').addEventListener('click', () => { yes = true; try { localStorage.setItem('accordpos', '1'); } catch {} sheet.close(); });
  document.getElementById('posNo').addEventListener('click', () => sheet.close());
  sheet.addEventListener('close', () => { if (yes) { if (eyes.size) start(); for (const x of eyes.values()) late(x); } else for (const [i, x] of [...eyes]) { eyes.delete(i); x.no?.(wrong(1, 'pas maintenant')); } });
  const geolocation = {
    watchPosition(ok, no, o = {}) { const x = { ok, no, wait: o.timeout }; const id = ++n; eyes.set(id, x); clearTimeout(off); late(x); start(); if (last && Date.now() - last.timestamp <= (o.maximumAge ?? 0)) setTimeout(() => eyes.has(id) && ok(last)); return id; },
    // La page relâche puis reprend le GPS d'un même geste : on attend un peu (réponse du serveur comprise) avant d'arrêter le service.
    clearWatch(i) { clearTimeout(eyes.get(i)?.t); eyes.delete(i); if (!eyes.size) { clearTimeout(off); off = setTimeout(() => eyes.size || dire({ t: 'gps', on: false }), 15_000); } },
    getCurrentPosition(ok, no, o) { const i = geolocation.watchPosition(p => { geolocation.clearWatch(i); ok(p); }, e => { geolocation.clearWatch(i); no?.(e); }, o); },
  };
  swap(navigator, 'geolocation', geolocation);
  quand('fix', m => { last = { timestamp: m.at, coords: { latitude: m.lat, longitude: m.lon, accuracy: m.acc, speed: m.v ?? null, heading: m.cap ?? null, altitude: null, altitudeAccuracy: null } }; for (const x of [...eyes.values()]) { late(x); x.ok(last); } });
  quand('gpsnon', m => { for (const [i, x] of [...eyes]) { if (m.refus) { clearTimeout(x.t); eyes.delete(i); } x.no?.({ ...wrong(m.refus ? 1 : 2, 'gps'), off: !!m.eteint }); } }); // comme un navigateur, un refus termine la surveillance
  quand('droits', m => { const was = rights; rights = { geolocation: m.gps, microphone: m.micro }; for (const s of asked) if (was[s.name] !== rights[s.name]) s.onchange?.(); });
  const old = navigator.permissions, query = old?.query?.bind(old); // absent de certaines vues Android
  const ask = d => { if (!Object.hasOwn(rights, d.name)) return query ? query(d) : Promise.reject(new TypeError(d.name)); const s = { name: d.name, get state() { return rights[d.name]; }, onchange: null }; asked.push(s); return Promise.resolve(s); };
  old ? swap(old, 'query', ask) : swap(navigator, 'permissions', { query: ask });
  let lock = null; swap(navigator, 'wakeLock', { request: async () => { const l = lock = { released: false, addEventListener() {}, release: async () => { l.released = true; if (lock === l) { lock = null; dire({ t: 'ecran', on: false }); } } }; dire({ t: 'ecran', on: true }); return l; } }); // seul le dernier verrou demandé compte

  /* Voix du téléphone, pour les phrases qui ne sont pas enregistrées. */
  const says = new Map(); let u = 0;
  class Utterance { constructor(text = '') { this.text = text; this.volume = 1; this.lang = 'fr-FR'; } }
  swap(globalThis, 'SpeechSynthesisUtterance', Utterance);
  swap(globalThis, 'speechSynthesis', {
    pending: false, get speaking() { return says.size > 0; }, getVoices: () => [], addEventListener() {},
    speak(x) { if (!x.volume) return void setTimeout(() => { x.onstart?.(); x.onend?.(); }); const id = ++u; says.set(id, x); setTimeout(() => { if (says.delete(id)) x.onend?.(); }, 30_000 + x.text.length * 120); dire({ t: 'dis', id, texte: x.text, volume: x.volume }); }, // moteur de voix muet : on ne reste pas bloqué
    cancel() { if (!says.size) return; const all = [...says.values()]; says.clear(); dire({ t: 'taire' }); for (const x of all) x.onend?.(); },
  });
  quand('dit', m => { const x = says.get(m.id); if (!x) return; if (m.debut) return x.onstart?.(); says.delete(m.id); (m.rate ? x.onerror ?? x.onend : x.onend)?.call(x); });

  /* Dictée, pour le copilote. */
  let ear = null, earT; const deaf = r => { clearTimeout(earT); if (ear !== r) return; ear = null; dire({ t: 'ecoute', on: false }); r.onend?.(); }, wait = () => { clearTimeout(earT); const r = ear; if (r) earT = setTimeout(deaf, 20_000, r); };
  class Dictee {
    start() { if (ear) throw new Error('déjà en écoute'); ear = this; dire({ t: 'ecoute', on: true, longue: !!this.continuous }); wait(); }
    stop() { setTimeout(deaf, 0, this); }
    abort() { if (ear === this) { clearTimeout(earT); ear = null; dire({ t: 'ecoute', on: false }); } }
  }
  swap(globalThis, 'SpeechRecognition', Dictee);
  quand('entendu', m => { wait(); const text = [{ transcript: m.texte }]; text.isFinal = !!m.fini; ear?.onresult?.({ resultIndex: 0, results: [text] }); });
  quand('sourd', m => { clearTimeout(earT); const r = ear; ear = null; if (m.erreur) r?.onerror?.({ error: m.erreur }); r?.onend?.(); });

  /* Micro : le service Android doit savoir qu'il sert, sinon il est coupé dès que l'application est réduite. */
  const real = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices); let live = 0;
  if (real) swap(navigator.mediaDevices, 'getUserMedia', async o => {
    const s = await real(o).catch(e => { if (o?.audio && !live) dire({ t: 'micro', on: false }); throw e; }); if (!o?.audio) return s;
    for (const t of s.getAudioTracks()) { let on = true; const done = () => { if (on) { on = false; if (!--live) dire({ t: 'micro', on: false }); } }, stop = t.stop.bind(t); if (!live++) dire({ t: 'micro', on: true }); t.stop = () => { stop(); done(); }; t.addEventListener('ended', done); }
    return s;
  });

  /* Partage, copie, fichiers. */
  const blobs = new Map(), make = URL.createObjectURL.bind(URL), drop = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = b => { const l = make(b); if (b instanceof Blob) blobs.set(l, b); return l; };
  URL.revokeObjectURL = l => { blobs.delete(l); drop(l); };
  const base = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = no; r.readAsDataURL(b); });
  const file = async (b, nom, but) => dire({ t: 'fichier', but, nom, mime: b.type || 'application/octet-stream', data: await base(b) });
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (!this.hasAttribute('download')) return click.call(this);
    const b = blobs.get(this.href), d = /^data:([^;,]+);base64,(.*)$/s.exec(this.href);
    if (b) file(b, this.download, 'garder'); else if (d) dire({ t: 'fichier', but: 'garder', nom: this.download, mime: d[1], data: d[2] }); else click.call(this);
  };
  swap(navigator, 'canShare', () => true);
  swap(navigator, 'share', async o => { if (o.files?.length) return file(o.files[0], o.files[0].name, 'partager'); dire({ t: 'partage', titre: o.title ?? '', texte: [o.text, o.url].filter(Boolean).join('\n') }); });
  swap(navigator, 'clipboard', { writeText: async texte => dire({ t: 'copie', texte: String(texte) }) });
  dire({ t: 'pret' });
}
