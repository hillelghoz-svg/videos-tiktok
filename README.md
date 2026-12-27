# Rallypote

Rouler à plusieurs sans se perdre : un code, tout le groupe sur la carte en direct, une alerte quand quelqu'un décroche du chef de file.

    npm install
    npm start      # http://localhost:3000
    npm test

- `server.js` : fichiers + positions en direct, gardées en mémoire seulement.
- `public/arrive.js` : passage de l'ancienne adresse à la nouvelle (`ADRESSE`) avec le compte et les réglages du téléphone.
- `tools/logo.cjs` : dessine le logo, les icônes et `store/icone-512.png` (Play Store, sans étoiles). Police Racing Sans One, licence OFL.
- `store.js`, `accounts.js` : comptes (prénom, personnage ou photo, amis, messages, total de kilomètres). Postgres si `DATABASE_URL` existe (ou `NEON_URL`, qui la remplace après y avoir copié les données une seule fois), sinon SQLite en mémoire, effacé à chaque redémarrage. Pas de mot de passe : une clé secrète reste sur le téléphone, le serveur n'en garde que l'empreinte. Messages effacés après 90 jours. La photo n'est donnée qu'aux amis et au convoi ; le classement ne montre que prénom, personnage et kilomètres.
- `public/outing.js` : sorties prévues (table `outings`). Le lien `#s=…` vaut invitation ; prénoms visibles après avoir répondu, code du convoi donné aux participants à partir de trois heures avant. Tout est effacé deux jours après.
- `public/faces.js`, `public/icons.js`, `public/img/` : personnages, véhicules et décor en 3D, images originales fabriquées par `tools/images.py` avec FLUX.2 klein 4B (Black Forest Labs, Apache 2.0). Aucun vrai visage, aucune marque. Pictogrammes : Lucide (ISC). Si une image change, augmenter son `?v=`. `public/social.js` : profil, amis, messages, classement.
- `geo.js` : recherche d'adresses (Géoplateforme de l'IGN pour la France et les propositions pendant la frappe, Photon pour les magasins et enseignes, Nominatim pour le reste du monde, seulement après « Chercher » ; `enseignes.js` comprend « noroto » ou « macdo ») et itinéraire (OSRM ; s'il ne répond pas, en France, le tracé de la Géoplateforme de l'IGN, sans les virages car elle ne connaît pas les ronds-points ; `SECOURS_URL` vide la coupe). Ce sont des serveurs publics : pour beaucoup d'utilisateurs, régler `GEOPF_URL`, `PHOTON_URL`, `NOMINATIM_URL` et `OSRM_URL` vers d'autres.
- `public/voice.js`, `public/voix/` : voix de synthèse enregistrées à l'avance avec VoxCPM2 (OpenBMB, licence Apache-2.0) par `tools/voix.py`, à relancer si `PHRASES` ou `NAMES` changent (et augmenter le `?v=`). Trois paquets par voix, rangés par `tools/voix-paquets.mjs` : « noyau » (guidage, 2,5 Mo, chargé en roulant vers une destination), « groupe » (0,3 Mo, dès qu'on est deux), « reste » (jamais d'un bloc : `voix.js` en sert un morceau à la fois).
- `public/assistant.js` : copilote vocal. Il écoute dès l'ouverture d'un convoi et ne réagit qu'à son nom, « Jarvis » (réglable dans le Menu). Le navigateur transforme la voix en texte, puis une liste de règles reconnaît la demande.
- `ia.js` : ce que la liste ne connaît pas part vers une IA, si `IA_CLE` est réglée. Une clé « gsk_… » utilise Groq (offre gratuite), une autre Mistral (payant à l’usage) (`IA_URL`, `IA_MODELE` pour un autre service compatible « chat/completions »). Envoyé : la question, les trois derniers échanges, l'heure, la destination, la distance restante et la taille du groupe. Jamais la position exacte ni les prénoms du groupe. Les réponses passent par un filtre : seules des actions connues sont exécutées.
- `billet.js` : billet signé gardé par chaque téléphone, pour retrouver son groupe quand le serveur redémarre.
- `trace.js`, `public/guidage.js` : itinéraires allégés, tracé gardé hors réseau, repérage de ceux qui prennent une autre route.
- `pub.js` : vidéos regardées volontairement pour gagner une voiture du garage (`public/voitures.js`). Éteint tant que `PUB_BLOC` (numéro du bloc AdMob) n’est pas réglé ; il faut aussi une version Android qui sait montrer la vidéo, et changer la page de confidentialité avant d’allumer.
- `respect.js` : blocage, signalements (90 jours), fermeture du groupe, micro coupé par le chef. `CLE_MODERATION` (16 caractères au moins) ouvre `/moderation` ; `RESPONSABLE` est le nom de la personne responsable, `CONTACT` l'adresse, affichés sur `confidentialite`, `regles` et `suppression`. Ces pages doivent rester vraies : les relire à chaque changement de ce qui est gardé ou envoyé.
- `public/accord.js`, `public/invite.js`, `public/position.js` : premier accord, écran d'invitation, position refusée.
- `public/annonces.js` : file des annonces à l'écran (aide, danger, perte, info). Tout passe par `say` et `act`.
- `public/urgence.js` : états d'un appel à l'aide et fiche Urgence. L'appel est numéroté et répété jusqu'à confirmation du serveur.
- `public/ferme.js` : serre-file. `carpool` (logic.js) : plusieurs téléphones dans une voiture.
- `public/micro.js` : essai du micro, à l'arrêt.
- `acces.js` et `public/acces.js` : identifiant et mot de passe facultatifs (empreinte scrypt, table `logins`), une clé par téléphone (table `devices`). Sans e-mail : un mot de passe oublié ne se change que depuis un téléphone encore connecté.
- `public/aide.js` : « Comment ça marche » et « Ton avis » (`/api/avis`, lu dans `/moderation`), avec les messages de Rallypote (`/api/nouvelles`, écrits dans `/moderation`). `public/france.js` : contour du pays, pour les zones de prudence. `public/vieux.js` : message pour un navigateur trop ancien.
- `coquille.js`, `public/sw.js` : copie gardée sur le téléphone. Le serveur calcule la liste et la version ; rien à changer à la main, sauf le `?v=` d'une image ou d'une voix modifiée.
- `public/bande.js` : merci, affiche du trajet, « On remet ça ».
- `public/manifest.webmanifest`, `public/sw.js`, `public/install.js` : installation sur l'écran d'accueil. Le serveur est toujours lu d'abord ; les copies ne servent que sans réseau.
- `public/` : l'application. Sans serveur, elle passe seule en démo (amis simulés Nice → Monaco).
- `tools/` : fabrication de la carte de démo (Overture Maps / OpenStreetMap).

Talkie : jusqu'à quatre personnes parlent en même temps. Le serveur relaie le son sans le garder, chaque téléphone mélange les voix. Un appui bref sur « Parler » fait entrer au salon vocal, micro ouvert, et un autre le coupe ; un appui tenu parle tant qu'on tient.

Signalement « Zone de prudence » : une zone de 3 km de large posée sur une grille fixe, sans nom ni endroit exact, visible du groupe seulement (les autres membres peuvent deviner qui signale : ce n’est pas anonyme) et en France seulement. `CONTROLES=non` l'enlève partout. Avant une ouverture au public, vérifier les règles en vigueur (interdictions temporaires de diffusion).

Fin de groupe : le chef peut terminer pour tout le monde ; chacun a deux minutes pour dire « On continue ». Avec son bras droit, il peut aussi envoyer deux consignes (arrêt, départ).

En ligne, il faut du **https** (sinon le téléphone refuse la localisation) et une seule instance du serveur. Derrière le proxy d'un hébergeur, définir `TRUST_PROXY=1` (dernière adresse de `X-Forwarded-For`) ou le nom de l'en-tête fiable, par exemple `cf-connecting-ip` sur Render (`render.yaml`).

Cartes : © OpenStreetMap (ODbL), Overture Maps (carte de démo, magasins de France), OpenFreeMap. Affichage : MapLibre GL JS. QR code : qrcode-generator (MIT). Écoute du nom du copilote : Vosk (Apache-2.0). Véhicules du garage (`public/img/v`, noms à nous, aucune marque ; fabriqués par `tools/vehicules`) d’après des modèles 3D sous licence CC BY 4.0, modifiés et repeints : « Generic passenger car pack » de Comrade1280, https://sketchfab.com/3d-models/20f9af9b8a404d5cb022ac6fe87f21f5 ; « Generic Group B Hatchback » de Daniel Zhabotinsky, https://sketchfab.com/3d-models/generic-group-b-hatchback-d78bdfc34e024ac7926853f9ae863190 ; « Classic Muscle car » de Lexyc16, https://sketchfab.com/3d-models/classic-muscle-car-641efc889e5f4543bae51d0922e6f4b3 ; « Concept Car 002 », « 039 » et « 040 » de Unity Fan youtube channel, https://sketchfab.com/unityfan777 ; « Vespa 150 highpoly » de Alex_Z, https://sketchfab.com/3d-models/7ca014ea716c4439bbc504ecdcd33629 ; « Motorcycle » de animanyarty, https://sketchfab.com/3d-models/38404e2077ca4b209cd2f1db30541b94 ; « Concept Car 038  - public domain » de Unity Fan youtube channel, https://sketchfab.com/3d-models/0b4ca2a15ba7478db2a42ac9f0e687bf ; « Concept Car 037 - public domain » de Unity Fan youtube channel, https://sketchfab.com/3d-models/646a3a31b0224379b6e767abc34d58dd ; « Concept Car 001  - public domain » de Unity Fan youtube channel, https://sketchfab.com/3d-models/af71d64a89c04f5fb62a06bdd92c045b ; « Concept Car 033  - public domain » de Unity Fan youtube channel, https://sketchfab.com/3d-models/58f9d30f8e734de8ba05fa64e0e6584a ; « Substance Futuristic Sports Car » de Samize (modèle de départ de Dennis Haupt, 3DHaupt), https://sketchfab.com/3d-models/1eee26c0b72342ddbec8601a6d05620d ; « motorcycle » de JOHNFX, https://sketchfab.com/3d-models/0d0aee26d32c487fb8c440e6c987d18d ; « Free Concept Sport Bike » de 3DHorse, https://sketchfab.com/3d-models/57b48aa4e3e441868123f47a7145fe87 ; « Classic Motorcycle » de Mora, https://sketchfab.com/3d-models/4b76c94d593b4dc297d91c5c545193da ; « Sci-Fi Tron Car » de Mora, https://sketchfab.com/3d-models/e93e415df9b2447e97b60ff068e9b18a ; « Classic racing car » de Devekros, https://sketchfab.com/3d-models/9d1d8218772f402e8f928b0d516b5289 ; « Golf car - Low Poly model » de Daniel Zhabotinsky, https://sketchfab.com/3d-models/5c3f4d1c558746808711eb84ec4b5731 ; « [Monster Truck Game] Lunchbox Van » de Jorma Rysky (Joona Venäläinen), https://sketchfab.com/3d-models/70a16d116a594328a701a7c079044ad6 ; « Hover car » de Ihor SDK, https://sketchfab.com/3d-models/703eba5d2b60405dbeaf53552331ec24 ; « Sci-fi / Retro Future Car » de Erdem Dağdelen, https://sketchfab.com/3d-models/8f8c913bce29419397f9a18c2a92dd6d ; « Green Bug Stylized Scifi Car Free » de ferofluid, https://sketchfab.com/3d-models/34f1a7734d474b34a8291f613a581ccb ; « Fancy Car » de rajibkc, https://sketchfab.com/3d-models/780c75b7713b4811b0f7b447df310889 ; « Cicada - Retro Cartoon Car » de RCC Design, https://sketchfab.com/3d-models/135b16b4f77249d8ad13185270f94251 ; « Scooter » de ZIRODESIGN, https://sketchfab.com/3d-models/27346d353af74ef3bd6ab71fe33377f5.

## Réglages et navigation

Les cinq fenêtres défilent au doigt, vers la gauche ou la droite (sur la carte, on glisse sur le bandeau du bas). Le Menu regroupe les réglages, gardés sur le téléphone : annonces, volume, voix, couleurs de la carte (jour et nuit selon le soleil), vue, nord en haut, zoom automatique, dangers annoncés.

Les kilomètres sont comptés par le serveur : au plus 162 km/h et 500 km par jour, rien à l'arrêt. Ils donnent un niveau, sans avantage ni score de vitesse.

`render.yaml` crée aussi la base Postgres gratuite. Render l'efface 30 jours après sa création si elle n'est pas passée en formule payante.

## Mise en ligne et retour en arrière

L'offre gratuite donne 5 Go de trafic sortant par mois, puis tout le site est coupé jusqu'au mois suivant. Le serveur compte ses octets (table `meter`, relue au démarrage) : passé 70 %, il refuse les voix et l'application Android, et la voix du téléphone prend le relais. `QUOTA_GO` change le plafond si la formule change. `/moderation` montre le total. MapLibre est compressé d'avance (`public/vendor/maplibre-gl.js.br`) : à refaire si on change `maplibre-gl.js`, un essai le vérifie.

Rien ne part tout seul : `autoDeployTrigger: off`. Lancer `npm test`, pousser, puis déployer à la main depuis Render.

En cas de problème : Render, service, « Events », choisir le dernier déploiement qui marchait, « Rollback ». Les groupes ouverts se retrouvent seuls grâce au billet de chaque téléphone. La base n'est pas touchée : un changement de table doit donc rester lisible par la version d'avant. Le trafic du mois est affiché dans `/moderation`.

## Application Android

Le dossier `android/` contient l'application Android (Java, sans bibliothèque). Elle affiche rallypote.com : une mise en ligne du site met donc aussi l'application à jour, sans repasser par le Play Store. Elle ajoute ce qu'un site ne peut pas faire :

- `RouteService` garde GPS, réseau et groupe en vie quand l'application est réduite ou l'écran éteint, avec une notification permanente et son bouton « Éteindre » ;
- `MainActivity` montre la petite carte par-dessus les autres applications (« picture-in-picture ») ;
- `Musique` commande le lecteur déjà ouvert (Spotify, Deezer…). Pas de titre affiché : il faudrait l'accès aux notifications, et Play Protect bloque alors l'installation à la main ; `Oreille` est vide exprès, aucune notification n'est lue ;
- `Page` tient la page et le pont : la page envoie `{ t: … }` par `RallypoteNatif.dire`, le téléphone répond par `natifRecoit({ e: … })`. Le pendant côté site est `public/natif.js`. Un message inconnu est ignoré des deux côtés : le site peut avancer plus vite que l'application installée.

Compiler : `cd android && gradle assembleRelease` (JDK 17 ou plus, SDK Android 36). Signature : `RALLYPOTE_CLE` (chemin du fichier de clé) et `RALLYPOTE_PASSE`, jamais dans ce dépôt, qui est public. Avec la clé, définir sur le serveur `ANDROID_PAQUET=com.rallypote.app` et `ANDROID_EMPREINTES` (empreintes SHA-256) pour que les invitations s'ouvrent dans l'application.

Play Store : déclarer les services au premier plan « position » et « micro », avec une vidéo pour chacun montrant la personne qui lance l'action. La position exacte se déclare à partir de l'API 37.
