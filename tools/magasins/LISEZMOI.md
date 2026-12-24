Fabrique `data/magasins.br` (enseignes, stations, pharmacies et boulangeries de France) à partir d'Overture Maps, à refaire une ou deux fois par an.

1. `pip install duckdb pyarrow brotli`, puis dans un dossier de travail : la liste des fichiers « places » de la dernière version dans `files.txt` (adresse, tabulation, taille).
2. `pull.py` (environ 8 minutes, attendre « FIN »), `base.py`, puis `build.py`.

Données : Overture Maps Foundation (CDLA-Permissive-2.0, Apache-2.0, CC0).
