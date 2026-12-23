# GPS entre amis (nom provisoire)

Rouler à plusieurs sans se perdre : un code, tout le groupe sur la carte en direct, une alerte quand quelqu'un décroche du chef de file.

    npm install
    npm start      # http://localhost:3000
    npm test

- `server.js` : fichiers + positions en direct. Tout est en mémoire, aucune position n'est enregistrée.
- `geo.js` : recherche d'adresses (Géoplateforme de l'IGN pour la France et les propositions pendant la frappe, Nominatim pour le reste du monde, seulement après « Chercher ») et itinéraire (OSRM). Ce sont des serveurs publics : pour beaucoup d'utilisateurs, régler `GEOPF_URL`, `NOMINATIM_URL` et `OSRM_URL` vers d'autres.
- `public/voice.js`, `public/voix/` : voix de synthèse enregistrées à l'avance avec Supertonic 3 (Supertone, licence OpenRAIL-M) par `tools/voix.py`, à relancer si `PHRASES` ou `NAMES` changent (et augmenter le `?v=`).
- `public/assistant.js` : copilote vocal. Le navigateur transforme la voix en texte, puis une liste de règles reconnaît la demande. Aucun service payant.
- `public/` : l'application. Sans serveur, elle passe seule en démo (amis simulés Nice → Monaco).
- `tools/` : fabrication de la carte de démo (Overture Maps / OpenStreetMap).

Talkie : jusqu'à quatre personnes parlent en même temps. Le serveur relaie le son sans le garder, chaque téléphone mélange les voix.

Signalement « contrôle » : une zone de 3 km de large posée sur une grille fixe, sans nom, visible du groupe seulement (les autres membres peuvent deviner qui signale : ce n’est pas anonyme). Avant une ouverture au public en France, vérifier les règles en vigueur (zones de danger, interdictions temporaires de diffusion).

En ligne, il faut du **https** (sinon le téléphone refuse la localisation) et une seule instance du serveur. Derrière le proxy d'un hébergeur, définir `TRUST_PROXY=1` (dernière adresse de `X-Forwarded-For`) ou le nom de l'en-tête fiable, par exemple `cf-connecting-ip` sur Render (`render.yaml`).

Cartes : © OpenStreetMap (ODbL), Overture Maps, OpenFreeMap. Affichage : MapLibre GL JS.
