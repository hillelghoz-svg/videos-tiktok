// Assistant vocal : le navigateur transforme la voix en texte, et `understand` en tire une demande.
// Une liste de demandes reconnues, immédiate et gratuite. Ce qu'elle ne connaît pas part vers l'IA du serveur (ia.js).
const flat = s => [...s.toLowerCase()].map(c => c.normalize('NFD')[0]).join('').replace(/[’'\-]/g, ' ');
const WAKE = /\b(?:(?:ok|okay|hey|eh|dis|dit|salut|allo)\s+)?(?:mon\s+)?(?:[ck]o\s?pilot(?:e|es)?|compilotes?|copie lot(?:e|te)s?)\b[\s,.!?]*/;
// Renvoie ce qui suit le nom de l'assistant, ou null s'il n'a pas été dit. Son nom d'origine est « Jarvis » (app.js) ; « copilote » marche encore si la personne le choisit.
let callname = null, spoken = ''; // autre nom choisi dans le Menu, sans accents ; null : « copilote »
export function rebaptize(name) { const n = flat(name ?? '').replace(/[^a-z ]/g, ' ').trim().replace(/ +/g, ' '); callname = !n || WAKE.exec(n)?.[0] === n ? null : n; spoken = callname ? name.trim().toLowerCase() : ''; }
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
  if (!callname) { const m = WAKE.exec(t); if (!m || /\b(est|etait|suis|es|un|une|son|sa|comme)\s$/.test(t.slice(0, m.index))) return null; // « mon frère est copilote »
    const rest = text.slice(m.index + m[0].length).trim(), twice = WAKE.exec(flat(rest)); return twice?.index === 0 ? rest.slice(twice[0].length).trim() : rest; }
  const said = [...t.matchAll(/[a-z0-9]+/g)], want = callname.replace(/ /g, ''), n = callname.split(' ').length;
  for (let i = 0; i < said.length; i++) for (const k of [n, n + 1, n - 1]) {
    if (k < 1 || i + k > said.length) continue;
    const last = said[i + k - 1], word = said.slice(i, i + k).map(m => m[0]).join('');
    if (k === n ? close(word, want) || (want === 'jarvis' && /^(?:d?j|t?ch)arvis+e?$/.test(word)) : word === want) return text.slice(last.index + last[0].length).replace(/^[\s,.!?]+/, '').trim();
  }
  return null;
}

const THINGS = { controle: /controle|police|gendarme|radar|flic/, accident: /accident/, bouchon: /bouchon|embouteillage|ralentissement/, travaux: /travaux|chantier/, objet: /objet|obstacle|debris/,
  glisse: /gravillon|gravier|\bboue\b|verglas|(route|sol|chaussee|virage|ca|c est|tres) (est )?(tres |super )?(gliss(e|ant|ante)|gras|grasse)\b|(flaque|tache)s? d |(attention|signale|il y a).*\b(gasoil|gazole|diesel|huile)\b|\b(gasoil|gazole|diesel|huile)\b.*\b(route|sol|terre|chaussee|virage|rond point)\b/ };
// « On fait une pause » se dit au groupe ; « quand fait-on une pause » est une question.
const REST = /\b(fai\w*|faudrait|faut|besoin|prend\w*|envie|propose\w*)\b.*\bpause\b|^(une |petite |la )*pause\b|\bon s arrete(?! (a|au|aux|chez|pour|ou|la ou) )|\barretons nous\b/;
const DRY = /\b(suis|est|roule|passe|sommes) (bientot |presque )?(sur la |en )reserve\b|\b(bientot|presque|suis|est) a sec\b|\b(ai|a|avons) (presque |bientot )?plus (beaucoup |assez |trop )?(d essence|de carburant|de gasoil|de gazole)/;
const STOPS = { essence: /essence|station|carburant|gasoil|gazole|plein|recharge/, cafe: /cafe/, manger: /manger|restaurant|resto|dejeuner|diner|faim/, toilettes: /toilette|pipi|wc/ };
const SAY = { attendez: /attendez|attends|(m|nous) attendre/, devant: /(passez|passe|passer|allez) devant/, merci: /merci/, ok: /tout va bien|ca va/, pause: /pause|\bs arreter\b/, essence: /essence/ };
const pickOf = (o, t) => Object.keys(o).find(k => o[k].test(t));
const TO = "(?:a la|a l|au|aux|a|vers|chez|jusqu a|jusqu au|pour|sur|en direction de|direction|dans)";
// Réponse à « Veux-tu prévenir le groupe ? » : 'oui', 'non', ou null si ce n'est pas clair (on repose alors la question).
// « Oui, je ne peux pas bouger » est un oui : après un oui, seuls les vrais refus comptent.
const YES = /^(?:(?:ah|bah|ben|bon|euh|eh|mais|hein)[\s,]+)*(?:oui|ouais|ouaip|ok|okay|d accord|vas y|allez y|confirme[rz]?|bien sur|affirmatif|c est ca|exactement|absolument|evidemment|carrement|volontiers)\b[\s,.!]*/;
const NOPE = /^(?:(?:ah|bah|ben|bon|euh|eh|mais)[\s,]+)*(?:non|nan|annule[rsz]?|laisse(?:z)? tomber|stop|arrete[rz]?|tais toi|chut|rien|surtout pas|pas la peine|pas besoin|c est bon|ca va(?! pas| mal)|erreur|fausse alerte)\b[\s,.!]*/;
const DENY = /\b(non|nan|annule[rsz]?|laisse tomber|surtout pas|pas la peine|(pas|plus) (du tout )?besoin|fausse alerte|c est une erreur|ne? (?:les? |l )?(?:previens?|prevenez|preven\w+|appelle[sz]?|appelez|envoie[sz]?|envoyez|derange[sz]?) (?:pas|personne|rien))\b|^(stop|arrete[rz]?)\b/;
export function answer(said) {
  const t = flat(said).trim(), yes = YES.exec(t);
  if (/^(.*\breponds )?(par )?oui ou non\b/.test(t)) return null; // l'écho de la question
  if (yes) return DENY.test(t.slice(yes[0].length)) ? 'non' : 'oui';
  const no = NOPE.exec(t);
  if (no) return understand(said.trim().slice(no[0].length)).do === 'sos' ? null : 'non'; // « Non, je suis blessé »
  return DENY.test(t) ? 'non' : null;
}
export const refuses = said => answer(said) === 'non';

// Appels à l'aide. Une question est toujours posée ensuite : mieux vaut la poser une fois de trop.
// GRAVE : ces phrases contiennent souvent « pas » ou « plus », qui n'y sont pas des négations.
const GRAVE = /\b(?:peux|peut|arrive|arrivons) (?:(?:plus|pas|meme pas|meme plus) )(?:a )?(?:me |m |se |s )?(?:bouger|respirer|relever|lever|marcher|degager)\b|\b(?:respire|bouge) (?:plus|pas)\b|\b(?:me sens|suis|se sent) (?:vraiment )?(?:pas (?:tres )?bien(?: du tout)?$|(?:tres )?mal$)|\bsaigne\w*\b|\binconscient|perdu connaissance|\bevanoui|douleur (?:a la|dans la) poitrine|mal (?:a la|dans la) poitrine|crise cardiaque|\binfarctus\b/;
const HELP = [
  /\ba l aide\b(?! d)|^aide[rz]?$|\baide[rz]? (?:moi|nous)(?! (?:a|au) )|\bau secours\b|\bsos\b|besoin (?:d aide|de secours|d (?:un |une )?(?:depann|ambulance|medecin|docteur))/,
  /\ben panne\b|\bcrevaison\b|\b(?:on|j|nous) (?:a|ai|avons) creve\b|\bpneu\w*\b.{0,15}\b(?:creve|eclate|explose|degonfle|a plat)|\b(?:creve|eclate|explose|probleme)\w* .{0,12}\b(?:pneu|roue)|\b(?:mon|notre) pneu\b/,
  /\b(?:voiture|moto|scooter|camion|moteur|elle|il) (?:ne |veut )?(?:re)?demarre[rz]? (?:plus|pas)|\b(?:voiture|moto|scooter|camion|moteur) (?:fume|brule|prend feu|est en feu)\b/,
  /\bblessee?s?\b/,
  /\b(?!y )\w+ (?:ai|a|as|avons|ont|viens d|vient d|venons d) ?(?:eu|avoir|fait|faire) (?:un (?:\w+ )?(?:accident|accrochage|malaise)|une (?:\w+ )?(?:chute|collision))|\b(?:fais|fait) un malaise\b/,
  /\b(?!y )\w+ (?:ai|a|as|avons) chute\b|\b(?:suis|est|sommes|es) tombee?s?\b(?! (?:sur |d |des |dans l |dans les (?!pommes)|amoureu|en rade|de sommeil|de fatigue|malade|bien|par hasard))/,
  /\b(?:fait|faite|ete) (?:renvers|percut|fauch)\w+|\brentree? dedans\b|\bme suis plantee?$|\b(?:suis|est|sommes|partie?s?|tombee?s?) dans le (?:fosse|ravin|decor)\b/,
  /\b(?:appel\w*|previen\w*) (?:moi )?(?:les (?:secours|pompiers|urgences)|une (?:ambulance|depanneuse)|un (?:depanneur|medecin)|le (?:samu|112|15|18|cent douze))\b|\bc est (?:une urgence|(?:tres )?urgent)\b/,
];
const UNHURT = /\b(?:pas|plus|aucune?|jamais|personne) (?:\w+ ){0,2}(?:besoin|aide|panne|urgence|urgent|bless\w+|tombe\w*|chute|accident|accrochage|malaise|creve|crevaison|pneu)\b|\bfailli\b/;
// La voiture de quelqu'un d'autre, au bord de la route : un danger à signaler, pas un appel à l'aide.
const STRAY = /\b(?:il y a|y a|signale[rz]?|attention|je vois|on voit)\b.*\b(?:une?|des) (?:voiture|camion|moto|vehicule|bus|car|scooter|camionnette|poids lourd)s? (?:est |sont )?(?:en panne|arretee?s?|accidentee?s?)\b|\b(?:pneu|arbre|branche|animal|sanglier|chevreuil|chien|vache|pierre|rocher|carton)s? (?:\w+ )?(?:sur|au milieu de|en travers de) la (?:route|voie|chaussee)\b|\bnids? de poule\b/;
const LEAVE = /^(?:\w+ ){0,3}(?:emmene[sr]?|amene[sr]?|condui\w+|ramene[sr]?|cherche[rz]?|trouve[rz]?|destination|itineraire|direction)\b|\b(?:va|vais|aller|allons) (?:aux|a l|a la|au|chez|vers) /;
const CARE = "(?:(?:le|la|l|les|mon|ma|notre|cet|cette|ce|d|tout) )*";
const UNSOS = new RegExp(`\\b(?:annule[rz]?|arrete[rz]?|stoppe[rz]?|stop|coupe[rz]?|enleve[rz]?|retire[rz]?|termine[rz]?) ${CARE}(?:appel(?:er)?|sos|alerte|demande d aide|aide|secours)\\b|\\bplus besoin d aide\\b|\\bfin de l alerte\\b|\\bfausse alerte\\b`);
const CLEAR = new RegExp(`\\b(?:annule[rz]?|retire[rz]?|supprime[rz]?|enleve[rz]?|arrete[rz]?|stoppe[rz]?|stop|coupe[rz]?) ${CARE}(?:destination|trajet)\\b`), FREE = new RegExp(`\\b(?:annule[rz]?|retire[rz]?|supprime[rz]?|enleve[rz]?|arrete[rz]?|stoppe[rz]?|stop|coupe[rz]?) ${CARE}(?:itineraire|gps|guidage|navigation)\\b|\\b(?:trajet|route|mode) libre\\b|\\barrete[rz]? de me guider\\b`), GUIDE = /^(?:\w+ )?(?:guide[rz]? moi|reprend[srez]* (?:le guidage|l itineraire|la navigation)|remets? (?:le guidage|l itineraire|le gps))$/;
// Ce qui suit « on va… » sans être un lieu : une durée, une heure, un côté, une question.
const NOPLACE = /^(?:pas|plus|rien|ca|fond|la?|bas|(?:la )?(?:droite|gauche)|tout droit|(?:le |la |l )?(?:mur|autoroute|route|voie|bouchon)|en 3d|une? (?:blague|histoire|jeu|solution)|midi|minuit|demain|ce soir|tout a l heure|toilettes|wc)$|^(?:\d+|une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|quinze|vingt|trente|quelques|peu pres) ?(?:petites? |bonnes? )?(?:minutes?|min|heures?|h|secondes?|km|kilometres?|metres|jours?)\b|^(?:quelle?|combien|quand|ou|qui)\b/;
const NOGO = /\b(?:emmene[sr]?|amene[sr]?|change[rz]?|modifie[rz]?|mets|va|vais|vas|allons|cherche[rz]?|trouve[rz]?|rentre|part)(?: y| moi| nous)? (?:pas|plus|jamais)\b(?! (?:de calais|a jour))|\b(?:va|vais|vas|allons|aller|viens?|venir) chercher\b/;
const NOSTOP = /\b(?:pas|plus|jamais|aucune?) (?:\w+ ){0,2}(?:besoin|envie|faim|soif|faire|arret\w*|manger|cafe|pause|toilettes|pipi|plein)\b/;
const home = p => (/^(la |a la )?maison$|^chez (moi|nous)$|^(moi|nous)$/.test(p) ? 'maison' : /^(le |mon |au )?(travail|boulot|bureau)$/.test(p) ? 'travail' : null);
const GO = [
  new RegExp(`\\b(?:emmene[srz]?|amene[srz]?|conduis|conduisez|conduire|guide[srz]?|ramene[srz]?|dirige[srz]?|navigue[srz]?|retourne[srz]?)(?: (?:moi|nous))?(?: plutot)?(?: ${TO})?\\s+(.+)`),
  new RegExp(`\\b(?:change[rz]?|modifie[rz]?|mets?|mettre|mettez|met)\\b.*\\b(?:destination|gps|itineraire|route|cap|direction|adresse)(?: a jour)?(?: ${TO})?\\s+(.+)`),
  /\b(?:nouvelle destination|destination|itineraire|direction|navigation|cap)(?: (?:vers|pour|jusqu a|jusqu au|sur|a|au|de|d))?\s+(.+)/,
  new RegExp(`\\b(?:on va|je vais|allons|va|vas|aller|partons|on part|rentrer|rentrons|on rentre)(?: y)?(?: plutot)?(?: ${TO})\\s+(.+)`),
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
    if (lead[1] !== 'non' && /^(annule|laisse tomber|stop|non)\b/.test(lead[2]) && !CLEAR.test(t) && !UNSOS.test(t)) return { do: 'no' };
    const c = understand(rest); if ((lead[1] === 'non' ? ['go', 'repeat', 'sos', 'clear', 'libre', 'unsos'] : ['go', 'sos', 'stop', 'where', 'eta', 'clear', 'libre', 'hazard', 'status', 'repeat', 'unsos']).includes(c.do)) return { ...c, ...(lead[1] !== 'non' && { yes: true }) };
    if (lead[1] !== 'non') return { do: 'yes' };
  }
  // Une adresse dite telle quelle.
  if (/^\d+ (?!minute|heure|seconde|kilometre|metre|km\b)(bis |ter )?.*\b(rue|avenue|boulevard|chemin|place|impasse|allee|route|quai|cours)\b/.test(t)) return { do: 'go', place: text };
  const moving = /\b(emmene|amene|conduis|ramene|destination|itineraire|on va|cherche|trouve)/.test(t), asking = /^(est ce|y a t il|il y a t il|c est quoi|combien|pourquoi)|\?/.test(t) || /\?\s*$/.test(said), not = /\b(pas|plus|aucun|aucune|jamais)\b/.test(t);
  if (UNSOS.test(t)) return { do: 'unsos' };
  if (GUIDE.test(t)) return { do: 'guide' };
  if (FREE.test(t) && !/\b(pas|jamais)\b/.test(t)) return { do: 'libre' };
  if (CLEAR.test(t) && !/\b(pas|jamais)\b/.test(t)) return { do: 'clear' };
  // L'appel à l'aide passe avant tout le reste, même au milieu d'une phrase (« … sur la bande d'arrêt d'urgence »).
  if (!asking && STRAY.test(t) && !/\b(ma|mon|notre)\b|\b(suis|sommes|on est)\b|bless/.test(t) && !not) return { do: 'hazard', k: /accidente/.test(t) ? 'accident' : 'objet' };
  const dry = /\b(vais|va|bientot|presque|risque\w*|peur)\b.*\ben panne d (essence|carburant|gasoil|gazole)/.test(t);
  if (!asking && !dry && !LEAVE.test(t) && (GRAVE.test(t) || (!UNHURT.test(t) && HELP.some(r => r.test(t))))) return { do: 'sos' };
  if (dry && !/\b(pas|plus)\b/.test(t)) return { do: 'stop', k: 'essence' };
  if (YES.test(t) && t.length < 22) return { do: 'yes' };
  if (/^(non|nan|annule[rz]?|laisse tomber|stop|tais toi|chut|rien|c est bon|pas la peine|arrete$)(?![a-z])/.test(t) && t.length < 22) return { do: 'no' };
  if (/\bou (est ce que |est ce qu )?(je |on |tu |il faut |faut il |dois je |doit on )*(tournes?|tourner)\b|prochain virage|\b(tournes?|tourner) ou\b|\b(ou|quand) (est ce )?que? (je|on) tourne|^(je prends |on prend |c est )?quelle sortie|^(c est )?a droite ou a gauche/.test(t)) return { do: 'repeat', k: 'turn' };
  if (/^(tu peux |peux tu |vous pouvez )?(repetes?|repeter|repetez|redis|redire)\b(?! (a|au|aux) )|^(pardon|quoi|hein|comment)$|\b(pas|rien) (entendu|compris)\b|^(tu as dit quoi|qu est ce que tu (as dit|dis))/.test(t)) return { do: 'repeat' };
  if (/(combien de temps|quand (est ce qu |est ce que )?(on|j|nous|tu).*arriv|heure.*arriv|arriv.*heure|dans combien|combien de k|quelle distance|distance|il reste combien|reste t il|on arrive quand|bientot arriv|^combien de minutes|^(est ce qu )?(c est|on est) (encore |toujours )?loin$|il reste (encore )?longtemps)/.test(t) && !/\b(sam|ou est)\b/.test(t)) return { do: 'eta' };
  if (/^quelle heure|\b(il est|dis moi) quelle heure|\b(as|avez|donne[rz]?( moi)?) l heure|^l heure\b/.test(t)) return { do: 'time' };
  if (/\b(musique|chanson|morceau)\b/.test(t) && /\b(pause|arrete|coupe|stop|suivante?|passe)\b/.test(t)) return { do: 'unknown', text }; // « pause musique » n'est pas « on fait une pause »
  const kind = pickOf(THINGS, t);
  if (kind && /\b(annule|enleve|retire|supprime|efface)[rz]?\b/.test(t)) return { do: 'unknown', text }; // « enlève le signalement d'accident »
  if (/^(alerte |attention )?(un |une |des |au )?(radar|police|controle( de police)?|accident|bouchon|travaux|obstacle)( (mobile|fixe|devant|a droite|a gauche|sur la (route|voie|droite|gauche)))*$|^ca bouchonne$|^c est bouche$/.test(t)) return { do: 'hazard', k: kind ?? 'bouchon' };
  if (kind && !moving && !asking && !(not && !/pas loin/.test(t)) && (kind === 'glisse' || /signal|il y a|attention|\by a\b|previens|je vois|on voit|^(un|une|des) |\b(un|une|des) .*\b(devant|sur la route)/.test(t)) && (!/\b(rue|avenue)\b/.test(t) || /^(il y a|signale|attention)/.test(t))) return { do: 'hazard', k: kind };
  const after = /^(?:il|elle|ils|elles|c) (?:est|sont) ou (.+)$/.exec(t), before = /^(?!(?:je|tu|on|c|il|elle|ca)\b)(.+?)(?: il| elle)? (?:est|sont) ou$/.exec(t);
  if (after) return { do: 'where', name: text.slice(text.length - after[1].length) };
  if (before) return { do: 'where', name: text.slice(0, before[1].length) };
  const where = /\bou (?:est|en est|se trouve|sont|es)\s+(?!ce qu)(.+?)(?= (?:maintenant|exactement|en ce moment|la)$|$)/.exec(t);
  if (where) return { do: 'where', name: text.slice(where.index + where[0].length - where[1].length, where.index + where[0].length) };
  const stop = pickOf(STOPS, t);
  if (NOSTOP.test(t) && !DRY.test(t)) return { do: 'unknown', text };
  if (/\b(fais|fait|faire|fasse|faisons) le plein\b/.test(t) && !asking && !/\b(a|ai|avons|deja) fait le plein/.test(t)) return { do: 'stop', k: 'essence' };
  if (/\b(vais|aller|aille) (aux?|a la) toilettes?\b/.test(t)) return { do: 'stop', k: 'toilettes' };
  if (/^on mange( ou| quand)?$|\b(on va|allons) manger$/.test(t)) return { do: 'stop', k: 'manger' };
  if (/^on (prend|va prendre|va boire) un cafe$/.test(t)) return { do: 'stop', k: 'cafe' };
  if (stop && /arret|pause|propose|faut|besoin|envie|vote|on s |faim/.test(t)) return { do: 'stop', k: stop };
  if (DRY.test(t) && !/\bpas\b|\bou\b/.test(t)) return { do: 'stop', k: 'essence' };
  if (REST.test(t) && !/\b(pas|plus|aucune|jamais|quand|combien|pourquoi|depuis|apres|ou|qui)\b/.test(t) && !/\b(emmen|amen|condui|ramen|destination|itineraire|cherche|trouve)/.test(t)) return { do: 'say', k: 'pause' };
  if (/^((tu peux |vous pouvez |peux tu )?m attendre|(attends|attendez) (moi|nous))\b/.test(t)) return { do: 'say', k: 'attendez' };
  if (/\b(dis|dites|envoie|previens|demande|message)\b/.test(t) || /^(attendez|passez|passe devant|allez devant|merci|tout va)/.test(t)) { const k = pickOf(SAY, t); if (k && !(not && k !== 'merci')) return { do: 'say', k }; }
  if (/^(est ce qu )?(il )?(manque qui|qui (a |est |manque))|\bqui manque|\btout le monde (est|suit|a suivi)\b|au complet|perdu quelqu|^on est tous la$/.test(t)) return { do: 'status' };
  if (/^(on est ou|je suis ou|ou (suis je|je suis|on est|sommes nous))$|\bzoome\w* sur moi/.test(t)) return { do: 'view', mode: 'me' };
  if (/vue d ensemble/.test(t)) return { do: 'view', mode: 'all' };
  if (/(montre|affiche|vois|voir).*(groupe|tous|tout|monde|amis)/.test(t)) return { do: 'view', mode: 'all' };
  if (/recentre|(montre|affiche|voir).*(position|moi)|suis moi/.test(t)) return { do: 'view', mode: 'me' };
  if (/que (peux|sais) tu|qu est ce que tu (peux|sais) faire|aide[rz]? moi a (t utiliser|comprendre)|tu peux faire quoi|tu sais faire/.test(t)) return { do: 'help' };
  if (NOGO.test(t)) return { do: 'unknown', text };
  for (const r of GO) {
    const m = r.exec(t);
    if (!m || NOPLACE.test(m[1])) continue;
    // Même longueur que le texte d'origine : on y reprend l'adresse avec ses accents.
    let place = text.slice(m.index + m[0].length - m[1].length).replace(/\s*(s['’]il (?:te|vous) pla[iî]t|stp|merci)$/i, '').replace(/[\s,]+(?:je suis|j['’]ai|on est|on a)\s.*$/i, '').trim();
    const p = flat(place);
    const slot = home(p); if (slot) return { do: 'go', slot };
    place = place.replace(/^(?:(?:à|a|au|aux|vers)\s+|l['’]\s*)/i, '');
    const article = /(?:^|\s)(L(?:a|es?)\s+|L['’]\s*)$/.exec(text.slice(0, m.index + m[0].length - m[1].length)); // « à La Rochelle » garde son article
    if (p.length > 1) return { do: 'go', place: (article?.[1] ?? '') + place };
  }
  if (/(a la|rentre.*) maison|chez moi/.test(t)) return { do: 'go', slot: 'maison' };
  return { do: 'unknown', text };
}

import { fond, natif, dire } from './natif.js';
const Engine = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;
// Écoute. `once` : une demande après appui. `free` : écoute continue du mot « copilote ».
export class Ears {
  static ok = !!Engine;
  constructor(on) { this.on = on; this.free = this.paused = false; this.tries = 0; }
  // Application Android : le téléphone attend le nom tout seul, sans bip (Veille.java) ; la dictée ne sert qu'à la question.
  guet(on) { if (!!this.guette === on) return; this.guette = on; dire({ t: 'veille', on, nom: spoken }); }
  appel(text) { // le téléphone a entendu le nom, et a rendu le micro
    this.guette = false; if (!this.free || this.paused || this.open) return this.start();
    if (this.on.bavard?.() || (!callname && /(^| )(et|est|suis|un) copilote/.test(text))) return this.start(); // la voix du GPS, ou « mon frère est copilote »
    this.tries = 0; this.open = Date.now() + 9000; this.on.state('wake'); this.start();
  }
  once() { this.open = Date.now() + 9000; this.on.state('listen'); if (this.rec) return; this.start(); }
  hands(on) { this.free = on; this.tries = 0; if (on) this.start(); else if (!this.open) this.halt(); }
  // Le talkie et la voix de l'application passent avant : deux micros en même temps ne marchent pas.
  pause(p) { if (p && !(this.open > Date.now())) { this.open = 0; this.halt(); } if (this.paused === p) return; this.paused = p; if (!p && (this.free || this.open)) this.start(); }
  halt() { clearTimeout(this.timer); if (natif) this.guet(false); const r = this.rec; this.rec = null; if (r) { r.onresult = r.onend = r.onerror = null; try { r.abort(); } catch {} } }
  stop() { this.open = 0; this.halt(); if (this.free) this.start(); }
  start() {
    clearTimeout(this.timer);
    if (!Engine || this.rec || (this.paused && !this.open) || document.hidden || fond || (!this.free && !this.open)) return;
    if (natif) { if (!this.open) return this.guet(true); this.guet(false); }
    const r = this.rec = new Engine();
    r.lang = 'fr-FR'; r.interimResults = true; r.continuous = this.free && !this.open; r.maxAlternatives = 1;
    const born = Date.now();
    r.onresult = e => {
      this.tries = 0; this.deaf = false;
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
      else if (e.error === 'network') { r.net = true; if (!this.deaf || this.open) { this.deaf = true; this.on.state('network'); } }
    };
    r.onend = () => {
      if (this.rec !== r) return;
      this.rec = null;
      if (this.open && (natif || this.open < Date.now() + 500 || !this.free)) { this.open = 0; this.on.state('idle'); }
      if (natif) { if (this.free) this.timer = setTimeout(() => this.start(), 250); return; } // retour à l'attente du nom, sans bip ni réseau
      // Relance de plus en plus espacée si le navigateur coupe aussitôt.
      if (this.free && r.net) { this.timer = setTimeout(() => this.start(), 15_000); return; } // un tunnel n'est pas un refus
      if (this.free) { this.tries = Date.now() - born < 1500 ? this.tries + 1 : 0; if (this.tries > 8) { this.free = false; return this.on.state('denied'); } this.timer = setTimeout(() => this.start(), 250 + this.tries * 500); }
    };
    try { r.start(); } catch { this.rec = null; }
  }
}
