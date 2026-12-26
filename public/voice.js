// Voix de l'application : des morceaux enregistrés à l'avance (tools/voix.py), assemblés comme en gare.
// `script` traduit une annonce en morceaux ; si une phrase n'est pas prévue, il renvoie null
// et l'application se rabat sur la voix du téléphone.
export const TIMBRES = { f1: 'Femme douce', m1: 'Homme chaleureux', m2: 'Homme posé' };
const U = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize'], D = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];
export function words(n) {
  if (n < 17) return U[n];
  if (n < 20) return 'dix-' + U[n - 10];
  if (n < 100) { const d = n / 10 | 0, base = d === 7 || d === 9 ? (d - 1) * 10 : d * 10, r = n - base; return r === 0 ? D[d] + (n === 80 ? 's' : '') : (r === 1 || r === 11) && d < 8 ? `${D[d]} et ${words(r)}` : `${D[d]}-${words(r)}`; }
  if (n < 1000) { const c = n / 100 | 0, r = n % 100; return (c > 1 ? U[c] + ' cent' + (r ? '' : 's') : 'cent') + (r ? ' ' + words(r) : ''); }
  return n === 1000 ? 'mille' : String(n);
}
const plural = (n, w) => `${n === 1 && w === 'heure' ? 'une' : words(n)} ${w}${n > 1 ? 's' : ''}`;
const FAR = [50, 100, 150, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000, 15000, 20000, 30000, 50000, 100000];
const LEFT = [100, 200, 300, 400, 500, 600, 700, 800, 900, ...Array.from({ length: 20 }, (_, i) => (i + 1) * 1000), ...Array.from({ length: 16 }, (_, i) => (25 + i * 5) * 1000), ...Array.from({ length: 20 }, (_, i) => (110 + i * 10) * 1000), ...Array.from({ length: 14 }, (_, i) => (350 + i * 50) * 1000)];
const length = m => m < 1000 ? plural(m, 'mètre') : m % 1000 ? `${plural(m / 1000 | 0, 'kilomètre')} et demi` : plural(m / 1000, 'kilomètre');
const near = (list, m) => list.reduce((a, b) => Math.abs(Math.log(b / m)) < Math.abs(Math.log(a / m)) ? b : a);
const STOP = { essence: 'essence', cafe: 'café', manger: 'pour manger', toilettes: 'toilettes' };
const WARN = { prudence: ['Zone de prudence', 'une zone de prudence'], accident: ['Accident', 'un accident'], objet: ['Objet sur la route', 'un objet sur la route'], bouchon: ['Bouchon', 'un bouchon'], travaux: ['Travaux', 'des travaux'], glisse: ['Ça glisse', 'une route glissante'] };

export const PHRASES = {
  ami: 'Un membre du groupe', rejoint: 'a rejoint le groupe.', decroche: 'a décroché.', perdu: "n'envoie plus sa position.", retour: 'est de retour.', chef: 'est le nouveau chef de file.', aide: "a besoin d'aide !",
  derriere: 'est derrière le serre-file.', derrieretoi: 'est derrière toi.', tuderriere: 'Tu es derrière le serre-file.', tufermes: 'Tu fermes la route. Reste en dernier.',
  tudecroche: 'Tu as décroché.', turattrape: 'Tu as rattrapé le groupe.', tuchef: 'Tu es le nouveau chef de file.', plusieurs: 'Plusieurs personnes ont décroché.',
  regroupement: 'Point de regroupement placé.', auregroupement: 'Tu es au point de regroupement.', arrive: 'Tu es arrivé !', destination: 'Nouvelle destination.', prudence: 'Zone de prudence, ralentis.', ici: 'Ici.',
  'dit-essence': "J'ai besoin d'essence.", 'dit-pause': 'On fait une pause ?', 'dit-attendez': 'Attendez-moi.', 'dit-devant': 'Passez devant.', 'dit-ok': 'Tout va bien.', 'dit-merci': 'Merci !', 'dit-arret': "On s'arrête au prochain endroit sûr.", 'dit-repart': 'On repart.', quitte: 'a quitté le groupe.', fin: 'Le groupe se termine dans deux minutes.',
  'v-d': "Tourne à droite.", 'v-g': "Tourne à gauche.", 'v-ld': "Reste à droite.", 'v-lg': "Reste à gauche.", 'v-u': "Fais demi-tour dès que possible.", 'v-fin': "Tu arrives à destination.", 'v-r1': "Au rond-point, prends la première sortie.", 'v-r2': "Au rond-point, prends la deuxième sortie.", 'v-r3': "Au rond-point, prends la troisième sortie.", 'v-r4': "Au rond-point, prends la quatrième sortie.", 'v-r5': "Au rond-point, prends la cinquième sortie.", 'v-r6': "Au rond-point, prends la sixième sortie.", 'v-r7': "Au rond-point, prends la septième sortie.", 'v-r8': "Au rond-point, prends la huitième sortie.", ecrit: 'a envoyé un message.', recu: 'Bien reçu, on te suit !', vote: 'Un vote est déjà en cours.', parle: "Quelqu'un parle déjà.", reseau: 'Pas de réseau.', gps: 'Il faut ta position pour ça.', test: 'Bonjour ! Je serai ta voix pendant le trajet.',
  ecoute: "Je t'écoute.", compris: "Je n'ai pas compris. Répète, s'il te plaît.", cherche: 'Je cherche.', rien: "Je n'ai rien trouvé.", okdest: "C'est parti. Je mets l'itinéraire à jour.", sansdest: "Aucune destination n'est choisie.", calcul: "L'itinéraire est en cours de calcul.", retire: 'Destination retirée.', cheffile: 'Seul le chef de file peut changer la destination.',
  reste: 'Il reste', et: 'et', arrivee: 'Arrivée vers', complet: 'Le groupe est au complet.', manque: 'Il manque du monde.', seul: "Tu es seul pour l'instant.", inconnu: 'Je ne sais pas où est cette personne.', signale: "C'est signalé au groupe.", envoye: "C'est envoyé au groupe.", propose: 'Je propose un arrêt au groupe.', sosconfirme: "Veux-tu prévenir le groupe que tu as besoin d'aide ? Réponds oui ou non.", sosok: "J'ai prévenu le groupe. En cas de danger, appelle le cent douze.", annule: "D'accord, j'annule.", dessus: 'Voilà sur la carte.', heure: 'Il est', aidez: 'Tu peux me dire : emmène-nous à Monaco, combien de temps il reste, ou où est Sam.', maison: "Tu n'as pas encore enregistré cette adresse. Ajoute-la dans l'onglet Lieux.", demo: 'Dans la démo, la destination ne change pas.', regle: 'La destination est réglée.', detour: "Tu as quitté la route. Je recalcule l'itinéraire.", plein: 'Quatre personnes parlent déjà.',
  vient: 'arrive pour t’aider.', pret: 'demande si tout le monde est prêt.', pasrepeter: 'Je n’ai rien à répéter.', pasrecherche: 'La recherche ne répond pas.', pasfait: 'Je n’ai pas pu le faire.', pasappel: 'Aucun appel à l’aide en cours.', pasparti: 'Je n’ai pas compris : ton appel n’est pas parti. Appuie sur « J’ai besoin d’aide », ou appelle le 112 en cas de danger.',
};
for (let n = 2; n <= 10; n++) PHRASES['ont' + n] = `${words(n)[0].toUpperCase() + words(n).slice(1)} personnes ont décroché.`;
for (const [k, w] of Object.entries(STOP)) Object.assign(PHRASES, { ['propose-' + k]: `propose un arrêt ${w}.`, ['valide-' + k]: `Arrêt ${w} validé.`, ['refuse-' + k]: `Pas d'arrêt ${w}.` });
for (const [k, [a, b]] of Object.entries(WARN)) Object.assign(PHRASES, { ['danger-' + k]: a + '.', ['signale-' + k]: `signale ${b}.` });
for (const m of FAR) { PHRASES['a' + m] = `À ${length(m)}.`; PHRASES['t' + m] = `À ${length(m)} de toi.`; PHRASES['c' + m] = `À ${length(m)} du chef de file.`; }
for (const m of LEFT) PHRASES['k' + m] = length(m);
for (let n = 1; n < 60; n++) { PHRASES['min' + n] = `${n === 1 || (n % 10 === 1 && n < 60 && n !== 11) ? words(n).replace(/un$/, 'une') : words(n)} minute${n > 1 ? 's' : ''}`; PHRASES['n' + n] = words(n); }
for (let n = 1; n < 24; n++) PHRASES['h' + n] = n === 21 ? 'vingt et une heures' : plural(n, 'heure');
PHRASES.h0 = 'minuit';
// Des phrases entières plutôt que des mots collés bout à bout : c'est ce qui s'entendait le plus.
for (const m of LEFT) PHRASES['k' + m] = `Il reste ${length(m)}`;
for (let n = 1; n < 60; n++) PHRASES['em' + n] = `et ${PHRASES['min' + n]} de route.`;
for (let n = 1; n < 24; n++) PHRASES['eh' + n] = `et ${PHRASES['h' + n]}`;
for (let n = 0; n < 24; n++) { PHRASES['ah' + n] = `Arrivée vers ${PHRASES['h' + n]}`; PHRASES['ih' + n] = `Il est ${PHRASES['h' + n]}`; }
for (const m of [100, 150, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1500]) for (const v of ['d', 'g', 'ld', 'lg', 'r1', 'r2', 'r3', 'r4', 'fin']) { const t = PHRASES['v-' + v]; PHRASES[`a${m}v-${v}`] = `Dans ${length(m)}, ${t[0].toLowerCase()}${t.slice(1)}`; }
for (let n = 0; n < 24; n++) delete PHRASES['h' + n];
for (const k of ['reste', 'et', 'arrivee', 'heure']) delete PHRASES[k];
// Annonce d'un virage à `m` mètres : d'un seul tenant si elle est enregistrée.
export const turning = (m, key) => { const a = near(FAR, Math.max(10, m)); return PHRASES[`a${a}${key}`] ? [`a${a}${key}`] : ['a' + a, key]; };

export const NAMES = `Aaron Abdel Abel Adam Adèle Adrien Agathe Ahmed Aïcha Alain Alban Albert Alex Alexandra Alexandre Alexis Ali Alice Alicia Aline Alix Amandine Amélie Amina Amine Amir Ana Anaïs Anas André Andréa Angèle Anis Anna Annabelle Anne Annie Anthony Antoine Antonin Ariane Ariel Armand Arnaud Arthur Assia Astrid Aubin Audrey Augustin Aurélie Aurélien Aurore Avi Ava Axel Aya Ayoub Baptiste Barbara Bastien Béatrice Ben Benjamin Benoît Bernard Bertrand Bilal Boris Brahim Brice Brigitte Bruno Bryan Camille Capucine Carine Carla Carole Caroline Cassandra Catherine Cécile Cédric Céline Chaïma Chantal Charles Charlie Charline Charlotte Chloé Christelle Christian Christine Christophe Claire Clara Clarisse Claude Claudia Clément Clémence Coline Constance Corentin Corinne Cyril Damien Dan Daniel Daniela David Déborah Delphine Denis Diane Didier Diego Dimitri Dominique Dorian Dylan Eden Édouard Éléa Élena Éléonore Éli Éliana Élias Élie Eliott Élina Élisa Élisabeth Élise Ella Élodie Éloïse Elsa Elyes Émeline Émile Émilie Émilien Emma Emmanuel Emmanuelle Enzo Éric Erwan Esteban Estelle Esther Éthan Étienne Eva Évan Ève Fabien Fabienne Fabrice Fanny Farid Farah Fatima Fatou Félix Fiona Flavie Flavien Florence Florent Florian France Francis Franck François Françoise Frédéric Gabin Gabriel Gabrielle Gaël Gaëtan Gaspard Gauthier Geoffrey Georges Gérard Ghislain Gilles Grégoire Grégory Guillaume Gustave Guy Hakim Hamza Hanna Hannah Hassan Hector Hélène Henri Hervé Hicham Hillel Hugo Ibrahim Ilan Ilyes Imane Inès Ingrid Irène Iris Isaac Isabelle Ismaël Issa Ivan Jack Jacob Jacques Jade Jason Jean Jeanne Jennifer Jérémie Jérémy Jérôme Jessica Joachim Joanna Joël Johan Johanna Jonas Jonathan Jordan Joseph Joshua Jules Julia Julie Julien Juliette Justin Justine Kader Karim Karine Katia Kelly Kenza Kévin Khadija Khalid Kylian Laetitia Laura Laure Laurence Laurent Laurie Léa Léana Leïla Léna Lenny Léo Léon Léonie Léonard Leslie Liam Lila Lilian Lily Lina Linda Lisa Livia Loan Loïc Loïs Lola Lorenzo Lou Louane Louis Louise Louna Luc Lucas Lucie Lucien Ludivine Ludovic Luna Lydia Maëlle Maël Maëlys Magali Malik Malo Manon Manu Manuel Marc Marcel Margaux Margot Maria Marianne Marie Marin Marina Marine Marion Marius Martin Martine Maryam Mathéo Mathias Mathieu Mathilde Mathis Mattéo Matthieu Maud Max Maxence Maxime Maya Mehdi Mélanie Mélina Mélissa Mia Michaël Michel Michèle Mickaël Mila Milan Milo Mina Mohamed Moïse Monique Morgan Morgane Moussa Myriam Nabil Nadia Nadine Naïm Naël Naomi Nassim Nathalie Nathan Nathanaël Nicolas Nicole Nina Ninon Nino Noa Noah Noam Noé Noémie Nolan Nora Norbert Nour Océane Olivia Olivier Omar Oriane Oscar Pascal Patricia Patrick Paul Paula Pauline Perrine Philippe Pierre Quentin Rachel Rachid Raphaël Raphaëlle Rayan Rébecca Régis Rémi Renaud René Ricardo Richard Robert Robin Rodolphe Roger Romain Romane Roméo Romy Rosalie Rose Roxane Ruben Ryan Sabine Sabrina Sacha Safia Salim Salomé Sam Samia Samir Samuel Samy Sandra Sandrine Sara Sarah Sébastien Selma Serge Séverine Shana Shirel Simon Simone Sofia Sofiane Solène Sonia Sophia Sophie Stanislas Stella Stéphane Stéphanie Steven Suzanne Sylvain Sylvie Talia Tanguy Tarek Téo Théo Théodore Thibault Thierry Thomas Tiago Tom Tony Tristan Valentin Valentine Valérie Vanessa Véronique Victor Victoire Victoria Vincent Virginie Walid William Xavier Yacine Yael Yanis Yann Yasmine Yassine Yoann Yohan Youssef Yves Yvan Zacharie Zakaria Zoé`.split(' ');
// Trois paquets, pour ne pas envoyer 11 Mo à chaque nouveau conducteur. « noyau » : tout ce que dit un guidage. « groupe » : ce qui s'entend dès qu'on est deux.
// « reste » (prénoms, distances entre amis, réponses du copilote) ne part jamais d'un bloc : chaque morceau est demandé quand il sert.
const NOYAU = 'arrive destination prudence ici detour calcul reseau gps danger-prudence danger-accident danger-objet danger-bouchon danger-travaux danger-glisse'.split(' ');
const GROUPE = 'ami rejoint decroche perdu retour chef aide derriere derrieretoi tuderriere tufermes tudecroche turattrape tuchef regroupement auregroupement quitte ecrit recu vient pret fin ont2'.split(' ');
export const paquet = k => /^(a\d+)?v-|^a(\d{2,3}|1000|1500|2000|2500)$/.test(k) || NOYAU.includes(k) ? 'noyau' : GROUPE.includes(k) ? 'groupe' : 'reste';
export const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
const known = new Set(NAMES.map(slug));
export const who = n => n && known.has(slug(n)) ? '@' + slug(n) : 'ami';
const inMetres = t => { const m = /(\d+(?:,\d+)?) (m|km)\b/.exec(t ?? ''); return m && Math.max(1, parseFloat(m[1].replace(',', '.')) * (m[2] === 'km' ? 1000 : 1)); };
// Aucun morceau enregistré assez proche du vrai chiffre : null, et la voix du téléphone le dira juste.
const off = m => { const n = near(FAR, m); return m >= 1000 && Math.max(n / m, m / n) > 1.24; };
const away = t => { const m = inMetres(t); return m && off(m) ? ['trop-loin'] : m ? [(/chef de file/.test(t) ? 'c' : /de toi/.test(t) ? 't' : 'a') + near(FAR, m)] : []; };
const span = min => (min < 60 ? ['em' + Math.max(1, min)] : ['eh' + Math.min(23, min / 60 | 0), ...(min % 60 ? ['min' + (min % 60)] : [])]);
const by = (o, v) => Object.keys(o).find(k => o[k].toLowerCase() === v.toLowerCase().replaceAll('’', "'"));
const stop = k => (STOP[slug(k)] ? slug(k) : null);
const SAID = { essence: "besoin d'essence", pause: 'on fait une pause ?', attendez: 'attendez-moi', devant: 'passez devant', ok: 'tout va bien', merci: 'merci', arret: "on s'arrête au prochain endroit sûr", repart: 'on repart' };
const FIXED = { 'Zone de prudence, ralentis': 'prudence', 'Tu es derrière le serre-file': 'tuderriere', 'Tu fermes la route, reste en dernier': 'tufermes', 'Tu es arrivé': 'arrive', 'Tu as rattrapé le groupe': 'turattrape', 'Tu es le nouveau chef de file': 'tuchef', 'Tu es au point de regroupement': 'auregroupement', 'Bien reçu, on te suit !': 'recu', 'Un vote est déjà en cours': 'vote', 'Quelqu’un parle déjà': 'parle', 'Pas de réseau': 'reseau', 'Il faut ta position pour signaler': 'gps' };
const RULES = [
  [/^Tu as décroché(.*)$/, d => ['tudecroche', ...away(d)]],
  [/^(\d+) personnes ont décroché/, n => [n <= 10 ? 'ont' + n : 'plusieurs']],
  [/^(.+) a décroché(.*)$/, (n, d) => [who(n), 'decroche', ...away(d)]],
  [/^(.+) arrive$/, n => [who(n), 'vient']], [/^(.+) demande si tout le monde est prêt$/, n => [who(n), 'pret']],
  [/^(.+) a quitté le groupe$/, n => [who(n), 'quitte']], [/^.+ termine la sortie dans deux minutes$/, () => ['fin']],
  [/^(.+) a rejoint le groupe$/, n => [who(n), 'rejoint']], [/^(.+) n'envoie plus sa position$/, n => [who(n), 'perdu']], [/^(.+) a envoyé un message$/, n => [who(n), 'ecrit']], [/^(.+) est de retour$/, n => [who(n), 'retour']],
  [/^(.+) est derrière (le serre-file|toi)$/, (n, x) => [who(n), x === 'toi' ? 'derrieretoi' : 'derriere']],
  [/^(.+) est le nouveau chef de file$/, n => [who(n), 'chef']], [/^(.+) a besoin d'aide$/, n => [who(n), 'aide']],
  [/^Point de regroupement placé(.*)$/, d => ['regroupement', ...away(d)]], [/^Direction .+$/, () => ['destination']], [/^Tu es arrivé, .+$/, () => ['arrive']], [/^Pas de réseau.*$/, () => ['reseau']],
  [/^(.+) propose un arrêt : (.+)$/, (n, k) => stop(k) && [who(n), 'propose-' + stop(k)]],
  [/^Arrêt (.+) validé/, k => stop(k) && ['valide-' + stop(k)]], [/^Pas d'arrêt ([^,]+)/, k => stop(k) && ['refuse-' + stop(k)]],
  [/^(.+) signale (.+)$/, (n, x) => { const k = Object.keys(WARN).find(k => WARN[k][1] === x); return k && [who(n), 'signale-' + k]; }],
  [/^(.+) : (.+)$/, (n, x) => by(SAID, x) && [who(n), 'dit-' + by(SAID, x)]],
  [/^(Accident|Objet sur la route|Bouchon|Travaux|Ça glisse), (.+)$/, (a, b) => ['danger-' + Object.keys(WARN).find(k => WARN[k][0] === a), ...(b === 'ici' ? ['ici'] : away(b))]],
  // Réponses de l'assistant : « Il reste 12 km, 25 min, 14:32 »
  [/^Il reste (\d+(?:,\d+)? k?m), (\d+) min, (\d+):(\d+)$/, (d, min, h, m) => ['k' + near(LEFT, inMetres(d)), ...span(+min), 'ah' + +h, ...(+m ? ['n' + +m] : [])]],
  [/^Il est (\d+):(\d+)$/, (h, m) => ['ih' + +h, ...(+m ? ['n' + +m] : [])]],
  [/^(.+) est (à .+ de toi)$/, (n, d) => [who(n), ...away(d)]],
];
export function script(text) {
  if (PHRASES[text]) return [text];
  if (FIXED[text]) return [FIXED[text]];
  for (const [r, f] of RULES) { const m = r.exec(text); if (m) { const k = f(...m.slice(1)); return k && k.every(x => x[0] === '@' || PHRASES[x]) ? k : null; } }
  return null;
}

export class Voice {
  constructor(ctx) { this.ctx = ctx; this.now = new Set(); this.until = 0; this.turn = 0; this.cut = new Map(); this.out = ctx.createGain(); this.out.gain.value = 1; this.out.connect(ctx.destination); }
  // Change de voix : rien n'est chargé tant que personne ne demande.
  pick(id) { if (this.id === id) return; this.id = id; this.cut.clear(); this.packs = {}; this.bits = new Map(); this.coming = new Map(); this.shut = 0; }
  // Le réseau manque, ou le serveur garde ses octets pour l'essentiel (503) : la voix du téléphone parle, on réessaiera.
  async get(path, kind) {
    try { const r = await fetch(`voix/${this.id}/${path}?v=3`); if (!r.ok) throw r.status; return await r[kind](); }
    catch (e) { this.shut = performance.now() + (e === 503 ? 600_000 : 60_000); throw e; }
  }
  get open() { return !!this.id && performance.now() >= this.shut; }
  // Un paquet entier : « noyau » ou « groupe ».
  load(name = 'noyau') {
    const { packs } = this; if (packs[name] || !this.open) return packs[name]?.wait;
    const p = packs[name] = {};
    return p.wait = Promise.all([this.get(name + '.json', 'json'), this.get(name + '.mp3', 'arrayBuffer')]).then(([index, data]) => Object.assign(p, { index, data }), e => { console.warn('voix', e); delete packs[name]; });
  }
  // Déjà sur ce téléphone, d'un trajet d'avant : le charger ne coûte rien.
  async kept(name = 'noyau') { try { return !!await caches.match(`voix/${this.id}/${name}.mp3?v=3`); } catch { return false; } }
  // Des morceaux seuls. Rend vrai s'ils sont tous là avant `ms` ; les retardataires serviront la prochaine fois.
  want(keys, ms = 8000) {
    const { bits, coming } = this, one = k => {
      if (this.bytes(k)) return; const p = this.packs[paquet(k)]; if (p) return p.wait.then(() => this.bytes(k) ? 0 : one(k)); // son paquet arrive
      if (!this.open) return; if (!coming.has(k)) coming.set(k, this.get(k + '.mp3', 'arrayBuffer').then(b => { bits.set(k, b); }, () => {}).finally(() => coming.delete(k)));
      return coming.get(k);
    };
    return Promise.race([Promise.all(keys.map(one)), new Promise(r => setTimeout(r, ms))]).then(() => this.has(keys));
  }
  bytes(k) { const b = this.bits?.get(k); if (b) return b; const p = this.packs?.[paquet(k)], at = p?.data && p.index[k]; return at ? p.data.slice(at[0], at[0] + at[1]) : null; }
  // Phrase pas encore enregistrée ou pas encore arrivée : la voix du téléphone la dit en entier, plutôt qu'une annonce à trous.
  has(keys) { return keys.every(k => this.cut.has(k) || this.bits?.has(k) || !!this.packs?.[paquet(k)]?.index?.[k]); }
  get busy() { return this.now.size > 0 || this.ctx.currentTime < this.until; }
  async clip(k) {
    const { cut } = this; if (!cut.has(k)) { const b = this.bytes(k); if (!b) return null; cut.set(k, await this.ctx.decodeAudioData(b.slice(0))); }
    return cut.get(k);
  }
  // `first` : passe devant ce qui est en train d'être dit.
  async play(keys, first) {
    if (first) this.stop();
    const turn = this.turn, clips = await Promise.all(keys.map(k => this.clip(k)));
    if (turn !== this.turn) return;
    let t = Math.max(this.ctx.currentTime + .05, this.until + (this.until > this.ctx.currentTime ? .25 : 0));
    for (const c of clips) {
      if (!c) continue;
      const s = this.ctx.createBufferSource(); s.buffer = c; s.connect(this.out); s.start(t);
      this.now.add(s); s.onended = () => this.now.delete(s);
      t += c.duration;
    }
    this.until = t;
  }
  stop() { this.turn++; for (const s of this.now) { try { s.stop(); } catch {} } this.now.clear(); this.until = 0; }
}
// À défaut, la moins mauvaise voix française du téléphone.
export function phoneVoice() {
  const score = v => (/premium|enhanced|natural|siri|neural|online/i.test(v.name + v.voiceURI) ? 4 : 0) + (/google/i.test(v.name) ? 2 : 0) + (/fr[-_]FR/i.test(v.lang) ? 1 : 0) - (/compact|espeak/i.test(v.voiceURI) ? 3 : 0);
  return speechSynthesis.getVoices().filter(v => /^fr/i.test(v.lang)).sort((a, b) => score(b) - score(a))[0] ?? null;
}
