# GPS entre amis (nom provisoire)

Rouler à plusieurs sans se perdre : un code, tout le groupe sur la carte en direct, une alerte quand quelqu'un décroche du chef de file.

    npm install
    npm start      # http://localhost:3000
    npm test

- `server.js` : fichiers + positions en direct. Tout est en mémoire, aucune position n'est enregistrée.
- `geo.js` : recherche d'adresses (Photon) et itinéraire (OSRM). Ce sont des serveurs publics de démonstration : pour beaucoup d'utilisateurs, régler `PHOTON_URL` et `OSRM_URL` vers d'autres.
- `public/` : l'application. Sans serveur, elle passe seule en démo (amis simulés Nice → Monaco).
- `tools/` : fabrication de la carte de démo (Overture Maps / OpenStreetMap).

Signalement « contrôle » : une zone de 3 km de large posée sur une grille fixe, sans nom, visible du groupe seulement (les autres membres peuvent deviner qui signale : ce n’est pas anonyme). Avant une ouverture au public en France, vérifier les règles en vigueur (zones de danger, interdictions temporaires de diffusion).

En ligne, il faut du **https** (sinon le téléphone refuse la localisation) et une seule instance du serveur. Derrière le proxy d'un hébergeur, définir `TRUST_PROXY=1` (dernière adresse de `X-Forwarded-For`) ou le nom de l'en-tête fiable, par exemple `cf-connecting-ip` sur Render (`render.yaml`).

Cartes : © OpenStreetMap (ODbL), Overture Maps, OpenFreeMap. Affichage : MapLibre GL JS.
