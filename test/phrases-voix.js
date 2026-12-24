// Phrases d'essai du copilote. Une phrase de plus à comprendre (ou à ne pas comprendre) s'ajoute ici, sans toucher au test.
// Clé : ce que `understand` doit répondre, avec le détail après « : ». « ! » : ne doit surtout PAS donner cela.
const L = s => s.split(';').map(x => x.trim()).filter(Boolean);
export const DIT = {
  // Appel à l'aide d'abord.
  sos: L(`J'ai besoin d'aide; à l'aide; au secours; aidez-moi; aide-moi; aide; SOS; j'ai besoin d'un dépanneur; on va avoir besoin d'aide
    ; je suis en panne; ma moto est tombée en panne; je suis tombé en panne d'essence; j'ai crevé; j'ai un pneu crevé; mon pneu a éclaté; la voiture ne démarre plus; ma voiture fume
    ; je suis en panne sur la bande d'arrêt d'urgence; je me suis arrêté, j'ai besoin d'aide; arrêtez-vous, on est en panne; stop, j'ai besoin d'aide; on peut plus rouler, on a crevé
    ; j'ai eu un accident; j'ai eu un accrochage; Sam a eu un accident; j'ai chuté; j'ai fait une chute; je suis tombé; Sam est tombé; Sam est tombé, il ne bouge plus; on nous est rentré dedans; je me suis fait renverser; je suis dans le fossé
    ; il y a un blessé; quelqu'un est blessé; j'ai un blessé, il bouge plus; il ne respire plus; je peux pas bouger; je ne peux plus bouger; je n'arrive pas à me relever; j'arrive pas à respirer; je saigne, ça n'arrête pas; Sam est inconscient
    ; je me sens mal; je ne me sens pas bien; j'ai mal à la poitrine; je fais un malaise; appelle le 112; appelle les secours; appelez une ambulance; appelle les urgences; c'est urgent; il y a un problème, je suis en panne; non, je suis blessé`),
  '!sos': L(`je n'ai pas besoin d'aide; j'ai plus besoin d'aide; je ne suis pas en panne; personne n'est blessé; il n'y a pas de blessé; j'ai failli avoir un accident; j'ai failli tomber en panne; j'ai pas eu un accident
    ; il y a eu un accident; il y a un accident; il y a une voiture en panne; signale une voiture en panne; il y a un pneu sur la route; il faut regonfler les pneus; je vais tomber en panne d'essence
    ; où est la pharmacie d'urgence; emmène-moi aux urgences; je vais aux urgences; cherche un magasin de pneus; il est tombé des cordes; je suis tombé de sommeil; je suis tombé sur un bouchon; tu peux m'aider; aide-moi à t'utiliser; annule le SOS; arrête l'appel à l'aide; je suis crevé; oui; non`),
  unsos: L(`annule le SOS; arrête l'appel à l'aide; annule l'alerte; j'ai plus besoin d'aide; non annule l'appel; fausse alerte`),
  clear: L(`annule la destination; annule le trajet; oui annule la destination`),
  libre: L(`stop le guidage; arrête le GPS; coupe le GPS; arrête la navigation; trajet libre; mets le trajet libre; arrête de me guider; enlève l’itinéraire`),
  guide: L(`guide-moi; reprends le guidage; reprends l’itinéraire; remets le GPS`),
  '!clear': L(`on s'arrête sur le trajet; n'annule pas le trajet; ne coupe pas le GPS; annule; stop`),
  'hazard:objet': L(`il y a une voiture en panne; il y a un camion en panne sur la droite; signale une voiture en panne; je signale une voiture en panne; il y a un pneu sur la route; il y a un arbre sur la route; il y a un animal sur la route; nid de poule; attention un objet sur la route`),
  'hazard:accident': L(`accident; signale un accident; je vois un accident; il y a eu un accident; il y a une voiture accidentée; il y a un accident sur la rue principale; il y a un accident pas loin`),
  'hazard:controle': L(`radar; police; attention radar; radar mobile à droite; contrôle de police; il y a la police; signale un radar`),
  'hazard:bouchon': L(`bouchon devant; ça bouchonne; c'est bouché; il y a un bouchon; signale un ralentissement`),
  '!hazard': L(`enlève le signalement d'accident; annule le signalement d'accident; il n'y a plus de radar; est-ce qu'il y a un radar; j'ai un objet à récupérer; on a un contrôle de maths; je veux un bouchon de réservoir`),
  'stop:essence': L(`j'ai besoin d'essence; je dois faire le plein; on fait le plein; je suis sur la réserve; j'ai plus d'essence; je vais tomber en panne d'essence; je suis bientôt en panne d'essence`),
  'stop:toilettes': L(`je dois aller aux toilettes; je voudrais aller aux toilettes; je vais aux toilettes; pause pipi; arrêt toilettes`),
  'stop:manger': L(`j'ai faim; on mange où; on va manger; on s'arrête manger`),
  '!stop': L(`pas besoin d'essence; j'ai pas faim; on n'a pas besoin de faire le plein; il faut pas s'arrêter manger; on a déjà fait le plein; pas envie de café; on a mangé`),
  'say:attendez': L(`dis à tout le monde de m'attendre; dis-leur de m'attendre; attends-moi; attendez-moi; attendez-moi tout le monde; vous pouvez m'attendre; demande au groupe de m'attendre`),
  'say:ok': L(`dis à tout le monde que tout va bien; tout va bien`), 'say:merci': L(`merci tout le monde; dis merci au groupe`), 'say:devant': L(`dites aux autres de passer devant; passez devant`), 'say:pause': L(`dis à tout le monde de s'arrêter; on fait une pause`),
  '!say': L(`ne m'attendez pas; n'attendez pas; dis au groupe de ne pas m'attendre; dis-leur de ne pas passer devant; on s'arrête où; on s'arrête pas`),
  status: L(`qui est là; il manque qui; on est tous là; est-ce que tout le monde suit; tout le monde est là; on a perdu quelqu'un`), '!status': L(`j'ai un ami qui a faim; dis à tout le monde de m'attendre`),
  'where:Sam': L(`où est Sam; Sam est où; il est où Sam; c'est où Sam; Sam il est où; où est Sam maintenant; où en est Sam`), '!where': L(`où est-ce qu'on va; je suis où; il est où`),
  eta: L(`on arrive quand; c'est encore loin; c'est loin; il reste longtemps; combien de minutes; dans combien de temps on arrive`), time: L(`quelle heure il est; t'as l'heure`), '!time': L(`je suis à l'heure; on va être à l'heure; on va à quelle heure`),
  repeat: L(`répète; je tourne où; je dois tourner où; c'est quand que je tourne; quelle sortie; à droite ou à gauche; j'ai pas entendu`), help: L(`qu'est-ce que tu peux faire; aide-moi à t'utiliser; que sais-tu faire`), 'view:me': L(`recentre; où suis-je; zoome sur moi`), 'view:all': L(`montre tout le monde; vue d'ensemble`),
  yes: L(`oui; bah oui; ben oui; euh oui; bien sûr; affirmatif; c'est ça; carrément; vas-y; ok`), no: L(`non; nan; annule; arrête; pas la peine; c'est bon; laisse tomber; chut; stop`),
  // La destination vaut pour tout le groupe et change sans confirmation : au moindre doute, on n'y touche pas.
  '!go': L(`ne change pas la destination pour Nice; on va pas à Nice; je ne vais pas à Cannes; cherche pas; on part dans dix minutes; on va dans cinq minutes; on part à dix heures; on part à 10h; on part à midi; je vais à droite; tu vas à gauche; on va sur la droite; je vais sur l'autoroute; on va dans le mur; on va à fond; je vais chercher Sam; je dois aller aux toilettes; trouve-moi une blague; mets la route en 3D; on va à quelle heure`),
};
// Phrase → lieu attendu.
export const LIEUX = { 'Emmène-nous à Nice': 'Nice', 'On va plutôt à Cannes': 'Cannes', 'Emmène-nous plutôt à Cannes': 'Cannes', 'Tu peux nous emmener à Cannes': 'Cannes', 'Navigue vers Lyon': 'Lyon', 'Non, on va à Cannes': 'Cannes', 'Emmène-moi au Pas de Calais': 'Pas de Calais', 'Emmène-moi à La Rochelle': 'La Rochelle', 'Emmène-nous à Pont-l’Évêque': 'Pont-l’Évêque', 'On va à Œuilly': 'Œuilly', 'Je ne sais pas, emmène-nous à Nice': 'Nice', 'Emmène-moi à l’hôpital, je suis blessé': 'hôpital', 'Emmène-nous à Trente': 'Trente', 'On va aux Deux Alpes': 'Deux Alpes' };
// Réponses à « Veux-tu prévenir le groupe que tu as besoin d'aide ? ». `flou` : on repose la question, on n'annule jamais sur un doute.
export const REPONSES = {
  oui: L(`oui; bah oui; ben oui; euh oui; ouais; bien sûr; affirmatif; c'est ça; vas-y; ok; oui s'il te plaît; oui, préviens le groupe; oui je ne peux pas bouger; oui je n'arrive pas à me relever; oui j'arrive pas à respirer; oui je suis pas bien; oui ça va pas; oui je saigne, ça n'arrête pas; oui, je suis arrêté sur le bord; oui dis-leur de ne pas partir; oui, je sais pas où je suis; oui vite`),
  non: L(`non; nan; non non; non merci; non surtout pas; annule; oui annule; ok annule; d'accord, annule; oui enfin non; oui non laisse tomber; oui stop; oui, n'appelle personne; oui ne préviens pas le groupe; laisse tomber; pas la peine; c'est bon; ça va; je n'ai pas besoin d'aide; non je n'ai pas besoin d'aide; j'ai plus besoin d'aide; fausse alerte; arrête`),
  flou: L(`tourne à droite; dans 300 mètres, prends la deuxième sortie; oui ou non; attends; je sais pas; je peux pas bouger; non, je suis blessé; non, je peux pas bouger; ça va pas; il y a du bruit`),
};
// Après le mot de réveil ; null : le copilote ne doit pas se réveiller.
export const REVEIL = { 'kopilote où est Sam': 'où est Sam', 'copilote copilote, répète': 'répète', 'le copilote où est Sam': 'où est Sam', 'mon frère est copilote en rallye': null, 'le pilote est là': null };
