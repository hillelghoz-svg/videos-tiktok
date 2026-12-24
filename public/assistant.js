// Assistant vocal : le navigateur transforme la voix en texte, et `understand` en tire une demande.
// Une liste de demandes reconnues, immédiate et gratuite. Ce qu'elle ne connaît pas part vers l'IA du serveur (ia.js).
const flat = s => [...s.toLowerCase()].map(c => c.normalize('NFD')[0]).join('').replace(/[’'\-]/g, ' ');
const WAKE = /\b(?:(?:ok|okay|hey|eh|dis|dit|salut|allo)\s+)?(?:mon\s+)?(?:co\s?pilot(?:e|es)?|compilotes?|copie lot(?:e|te)s?)\b[\s,.!?]*/;
// Renvoie ce qui suit « copilote », ou null si le mot n'a pas été dit.
let callname = null; // autre nom choisi dans le Menu, sans accents ; null : « copilote »
export function rebaptize(name) { const n = flat(name ?? '').replace(/[^a-z ]/g, ' ').trim().replace(/ +/g, ' '); callname = !n || WAKE.exec(n)?.[0] === n ? null : n; }
// Le nom proposé convient-il ? Trop court ou trop courant, il se déclencherait pendant les conversations.
const COMMON = 'alors aussi avec bien bonjour comme dans demain droite encore gauche merci mais maintenant non oui pour quand route salut tout tourne voila voiture maman papa'.split(' ');
export function fitName(name) { const n = flat(name).replace(/[^a-z ]/g, '').trim(); return n.replace(/ /g, '').length < 4 ? 'court' : COMMON.includes(n) ? 'courant' : null; }
// La reconnaissance vocale écrit un prénom de plusieurs façons : une lettre d'écart est acceptée à partir de cinq lettres.
function close(a, b) {
  if (a === b) return true; if (b.length < 5 || a[0] !== b[0] || Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
}
export function wake(text) {
  const t = flat(text);
  if (!callname) { const m = WAKE.exec(t); return m ? text.slice(m.index + m[0].length).trim() : null; }
  const said = [...t.matchAll(/[a-z0-9]+/g)], want = callname.replace(/ /g, ''), n = callname.split(' ').length;
  for (let i = 0; i < said.length; i++) for (const k of [n, n + 1, n - 1]) {
    if (k < 1 || i + k > said.length) continue;
    const last = said[i + k - 1], word = said.slice(i, i + k).map(m => m[0]).join('');
    if (k === n ? close(word, want) : word === want) return text.slice(last.index + last[0].length).replace(/^[\s,.!?]+/, '').trim();
  }
  return null;
}

const THINGS = { controle: /controle|police|gendarme|radar|flic/, accident: /accident/, bouchon: /bouchon|embouteillage|ralentissement/, travaux: /travaux|chantier/, objet: /objet|obstacle|debris/,
  glisse: /gravillon|gravier|\bboue\b|verglas|(route|sol|chaussee|virage|ca|c est|tres) (est )?(tres |super )?(gliss(e|ant|ante)|gras|grasse)\b|(flaque|tache)s? d |(attention|signale|il y a).*\b(gasoil|gazole|diesel|huile)\b|\b(gasoil|gazole|diesel|huile)\b.*\b(route|sol|terre|chaussee|virage|rond point)\b/ };
// « On fait une pause » se dit au groupe ; « quand fait-on une pause » est une question.
const REST = /\b(fai\w*|faudrait|faut|besoin|prend\w*|envie|propose\w*)\b.*\bpause\b|^(une |petite |la )*pause\b|\bon s arrete(?! (a|au|aux|chez|pour|ou|la ou) )|\barretons nous\b/;
const DRY = /\b(suis|est|roule|passe|sommes) (bientot |presque )?(sur la |en )reserve\b|\b(bientot|presque|suis|est) a sec\b|\b(ai|a|avons) (presque |bientot )?plus (beaucoup |assez |trop )?(d essence|de carburant|de gasoil|de gazole)/;
const STOPS = { essence: /essence|station|carburant|gasoil|gazole|plein|recharge/, cafe: /cafe/, manger: /manger|restaurant|resto|dejeuner|diner|faim/, toilettes: /toilette|pipi|wc/ };
const SAY = { attendez: /attendez|attends|m attendre/, devant: /passez devant|passe devant|allez devant/, merci: /merci/, ok: /tout va bien|ca va/, pause: /pause/, essence: /essence/ };
const pickOf = (o, t) => Object.keys(o).find(k => o[k].test(t));
const TO = "(?:a la|a l|au|aux|a|vers|chez|jusqu a|jusqu au|pour|sur|en direction de|direction|dans)";
// Un refus, même au milieu d'une phrase qui commence par « oui » ou « ok ».
export const refuses = said => /\b(non|pas|annule[rsz]?|laisse tomber|erreur|surtout pas|arrete|stop)\b/.test(flat(said));
const home = p => (/^(la |a la )?maison$|^chez (moi|nous)$|^(moi|nous)$/.test(p) ? 'maison' : /^(le |mon |au )?(travail|boulot|bureau)$/.test(p) ? 'travail' : null);
const GO = [
  new RegExp(`\\b(?:emmenes?|amenes?|conduis|conduisez|guides?|ramenes?|diriges?)(?: (?:moi|nous))?(?: ${TO})?\\s+(.+)`),
  new RegExp(`\\b(?:change[rz]?|modifie[rz]?|mets?|mettre|mettez|met)\\b.*\\b(?:destination|gps|itineraire|route|cap|direction|adresse)(?: a jour)?(?: ${TO})?\\s+(.+)`),
  /\b(?:nouvelle destination|destination|itineraire|direction|navigation|cap)(?: (?:vers|pour|jusqu a|jusqu au|sur|a|au|de|d))?\s+(.+)/,
  new RegExp(`\\b(?:on va|je vais|allons|va|vas|aller|partons|on part|rentrer|rentrons|on rentre)(?: y)?(?: ${TO})\\s+(.+)`),
  /\b(?:cherche[rz]?|trouve[rz]?|recherche)(?: moi| nous)?\s+(.+)/,
];
export function understand(said) {
  const text = said.replace(/[.!?…]+\s*$/, '').trim(), t = flat(text);
  if (!t) return { do: 'none' };
  // « Ok, emmène-nous à Nice », « Non, plutôt Cannes » : la vraie demande vient après.
  const lead = /^(oui|ouais|ok|d accord|non)\b[\s,]*(.+)$/.exec(t);
  if (lead) {
    const rest = text.slice(text.length - lead[2].length), rather = /^plutot (?:a |au |aux |vers )?(.+)$/.exec(lead[2]);
    if (rather) { const slot = home(rather[1]); return slot ? { do: 'go', slot } : { do: 'go', place: rest.slice(rest.length - rather[1].length) }; }
    if (lead[1] !== 'non' && /^(annule|laisse tomber|stop|non)\b/.test(lead[2]) && !/destination|itineraire|gps/.test(t)) return { do: 'no' };
    const c = understand(rest); if ((lead[1] === 'non' ? ['go', 'repeat'] : ['go', 'sos', 'stop', 'where', 'eta', 'clear', 'hazard', 'status', 'repeat']).includes(c.do)) return { ...c, ...(lead[1] !== 'non' && { yes: true }) };
    if (lead[1] !== 'non') return { do: 'yes' };
  }
  // Une adresse dite telle quelle.
  if (/^\d+ (?!minute|heure|seconde|kilometre|metre|km\b)(bis |ter )?.*\b(rue|avenue|boulevard|chemin|place|impasse|allee|route|quai|cours)\b/.test(t)) return { do: 'go', place: text };
  const moving = /\b(emmene|amene|conduis|ramene|destination|itineraire|on va|cherche|trouve)/.test(t), asking = /^(est ce|y a t il|il y a t il|c est quoi|combien|pourquoi)|\?/.test(t) || /\?\s*$/.test(said), not = /\b(pas|plus|aucun|aucune|jamais)\b/.test(t);
  if (/^(oui|ouais|ok|d accord|vas y|confirme)\b/.test(t) && t.length < 22) return { do: 'yes' };
  if (/^(non|annule|laisse tomber|stop|tais toi|rien|c est bon)\b/.test(t) && t.length < 22 && !/destination|itineraire|gps/.test(t)) return { do: 'no' };
  if (!moving && !/\b(pas|plus|aucun)\b.*(besoin|aide|panne|urgence)/.test(t) && /besoin d aide|au secours|\bsos\b|en panne|crevaison|pneu|(on|j) (a|ai) creve|urgence/.test(t) && !/annul|arret/.test(t)) return { do: 'sos' };
  // « J'ai eu un accident » parle de soi, « il y a un accident » de la route.
  if (!moving && !asking && !/\b(pas|plus|aucun)\b|failli/.test(t) && /\b(j|on|nous) (ai|a|avons|viens d|vient d) ?(eu|avoir|fait|faire) (un accident|une chute|un malaise)|\b(fais|fait) un malaise|\b(suis|est) (tombee?(?! (sur|d |dans|amoureu|en rade))|blessee?)|(appel\w*|previen\w*) les (secours|pompiers)|appel\w* (une ambulance|le samu)/.test(t)) return { do: 'sos' };
  if (/\bou (est ce que |est ce qu )?(je |on |tu |il faut |faut il |dois je |doit on )*(tournes?|tourner)\b|prochain virage/.test(t)) return { do: 'repeat', k: 'turn' };
  if (/^(tu peux |peux tu |vous pouvez )?(repetes?|repeter|repetez|redis|redire)\b(?! (a|au|aux) )|^(pardon|quoi|hein|comment)$|^(tu as dit quoi|qu est ce que tu (as dit|dis))/.test(t)) return { do: 'repeat' };
  if (/(annule|retire|supprime|enleve|arrete).*(destination|itineraire|gps|guidage|navigation)/.test(t)) return { do: 'clear' };
  if (/(combien de temps|quand (est ce qu |est ce que )?(on|j|nous|tu).*arriv|heure.*arriv|arriv.*heure|dans combien|combien de k|quelle distance|distance|il reste combien|reste t il|on arrive quand|bientot arriv)/.test(t) && !/\b(sam|ou est)\b/.test(t)) return { do: 'eta' };
  if (/quelle heure|l heure/.test(t)) return { do: 'time' };
  if (/qui (a |est |manque)|tout le monde|au complet|perdu quelqu/.test(t)) return { do: 'status' };
  const kind = pickOf(THINGS, t);
  if (kind && !moving && !asking && !(not && !/pas loin/.test(t)) && (kind === 'glisse' || /signal|il y a|attention|previens|un |une |des /.test(t)) && !/\b(rue|avenue)\b/.test(t)) return { do: 'hazard', k: kind };
  const where = /\bou (?:est|en est|se trouve|sont|es)\s+(.+)/.exec(t);
  if (where) return { do: 'where', name: text.slice(where.index + where[0].length - where[1].length) };
  const stop = pickOf(STOPS, t);
  if (stop && /arret|pause|propose|faut|besoin|envie|vote|on s |faim/.test(t)) return { do: 'stop', k: stop };
  if (DRY.test(t) && !/\bpas\b|\bou\b/.test(t)) return { do: 'stop', k: 'essence' };
  if (REST.test(t) && !/\b(pas|plus|aucune|jamais|quand|combien|pourquoi|depuis|apres|ou|qui)\b/.test(t) && !/\b(emmen|amen|condui|ramen|destination|itineraire|cherche|trouve)/.test(t)) return { do: 'say', k: 'pause' };
  if (/\b(dis|dites|envoie|previens|message)\b/.test(t) || /^(attendez|passez|passe devant|allez devant|merci|tout va)/.test(t)) { const k = pickOf(SAY, t); if (k && !(not && ['ok', 'attendez'].includes(k))) return { do: 'say', k }; }
  if (/(montre|affiche|vois|voir).*(groupe|tous|tout|monde|amis)/.test(t)) return { do: 'view', mode: 'all' };
  if (/recentre|(montre|affiche|voir).*(position|moi)|suis moi/.test(t)) return { do: 'view', mode: 'me' };
  if (/que (peux|sais) tu|tu peux faire quoi|tu sais faire/.test(t)) return { do: 'help' };
  for (const r of GO) {
    const m = r.exec(t);
    if (!m) continue;
    // Même longueur que le texte d'origine : on y reprend l'adresse avec ses accents.
    let place = text.slice(m.index + m[0].length - m[1].length).replace(/\s*(s['’]il (?:te|vous) pla[iî]t|stp|merci)$/i, '').trim();
    const p = flat(place);
    const slot = home(p); if (slot) return { do: 'go', slot };
    place = place.replace(/^(?:(?:à|a|au|aux|vers)\s+|l['’]\s*)/i, '');
    if (p.length > 1) return { do: 'go', place };
  }
  if (/(a la|rentre.*) maison|chez moi/.test(t)) return { do: 'go', slot: 'maison' };
  return { do: 'unknown', text };
}

const Engine = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;
// Écoute. `once` : une demande après appui. `free` : écoute continue du mot « copilote ».
export class Ears {
  static ok = !!Engine;
  constructor(on) { this.on = on; this.free = this.paused = false; this.tries = 0; }
  once() { this.open = Date.now() + 9000; this.on.state('listen'); if (this.rec) return; this.start(); }
  hands(on) { this.free = on; this.tries = 0; if (on) this.start(); else if (!this.open) this.halt(); }
  // Le talkie et la voix de l'application passent avant : deux micros en même temps ne marchent pas.
  pause(p) { if (this.paused === p) return; this.paused = p; if (p) this.halt(); else if (this.free || this.open) this.start(); }
  halt() { clearTimeout(this.timer); const r = this.rec; this.rec = null; if (r) { r.onresult = r.onend = r.onerror = null; try { r.abort(); } catch {} } }
  stop() { this.open = 0; this.halt(); if (this.free) this.start(); }
  start() {
    clearTimeout(this.timer);
    if (!Engine || this.rec || (this.paused && !this.open) || document.hidden || (!this.free && !this.open)) return;
    const r = this.rec = new Engine();
    r.lang = 'fr-FR'; r.interimResults = true; r.continuous = this.free && !this.open; r.maxAlternatives = 1;
    const born = Date.now();
    r.onresult = e => {
      this.tries = 0;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const text = e.results[i][0].transcript.trim(), done = e.results[i].isFinal, after = wake(text);
        const cmd = this.open > Date.now() ? after ?? text : this.free ? after : null;
        if (cmd == null) continue;
        if (!done) { this.open = Math.max(this.open ?? 0, Date.now() + 4000); this.on.partial(cmd); continue; }
        if (cmd) { this.open = 0; this.on.heard(cmd); } else { this.open = Date.now() + 9000; this.on.state('wake'); }
      }
    };
    r.onerror = e => {
      if (['not-allowed', 'service-not-allowed', 'language-not-supported', 'audio-capture'].includes(e.error)) { this.free = false; this.open = 0; this.rec = null; r.onend = null; this.on.state('denied'); }
      else if (e.error === 'network') this.on.state('network');
    };
    r.onend = () => {
      if (this.rec !== r) return;
      this.rec = null;
      if (this.open && this.open < Date.now() + 500 || (!this.free && this.open)) { this.open = 0; this.on.state('idle'); }
      // Relance de plus en plus espacée si le navigateur coupe aussitôt.
      if (this.free) { this.tries = Date.now() - born < 1500 ? this.tries + 1 : 0; if (this.tries > 8) { this.free = false; return this.on.state('denied'); } this.timer = setTimeout(() => this.start(), 250 + this.tries * 500); }
    };
    try { r.start(); } catch { this.rec = null; }
  }
}
