# Performance — mesures réelles

## Ce qui a été mesuré, et où
`node tools/perf.mjs`, Chromium headless 158, 1280×720, 6 s par vue, 4 cœurs CPU.
**Cet environnement n'a pas de GPU** : WebGL est exécuté par **SwiftShader**, un rastériseur
logiciel (`ANGLE … SwiftShader Device (Subzero)`). Les chiffres ci-dessous sont donc un pire cas
CPU. **Aucune mesure sur carte graphique réelle n'a pu être faite** ; je ne donne pas d'estimation chiffrée pour un GPU.

| Qualité | Vue | i/s | Image médiane (ms) | Pire image (ms) | Appels de dessin | Triangles |
|---|---|---|---|---|---|---|
| basse | forêt / route | 10,7 | 100 | 133 | 70 | 141 812 |
| basse | cour, courant rétabli | 13,9 | 67 | 100 | 72 | 128 978 |
| basse | salle de contrôle | 10,6 | 100 | 133 | 67 | 87 983 |
| basse | galerie −1 | 10,6 | 100 | 117 | 59 | 31 714 |
| moyenne | forêt / route | 5,1 | 200 | 233 | 72 | 159 093 |
| moyenne | cour, courant rétabli | 6,3 | 150 | 183 | 76 | 155 418 |
| moyenne | salle de contrôle | 4,7 | 217 | 234 | 67 | 87 983 |
| moyenne | galerie −1 | 4,7 | 217 | 233 | 59 | 31 714 |
| haute | forêt / route | 3,6 | 267 | 350 | 81 | 221 695 |
| haute | cour, courant rétabli | 4,6 | 217 | 250 | 83 | 215 206 |
| haute | salle de contrôle | 3,3 | 300 | 333 | 67 | 87 983 |
| haute | galerie −1 | 3,3 | 300 | 317 | 59 | 31 714 |

Autres mesures : génération du monde + maillage de navigation ≈ 0,6–0,7 s ; page → menu ≈ 1,3–1,6 s ; tas JS ≈ 228 Mo.
Données brutes : `docs/perf-results.json`.

## Lecture honnête
- En rendu logiciel le jeu **n'est pas fluide** (3–14 i/s). La galerie (31 k triangles) n'est pas plus rapide que la forêt (159 k) : le coût est dans le **remplissage de pixels** (shader par fragment), ce qu'un GPU traite en parallèle et pas un CPU.
- Le budget géométrique (≤ ~220 k triangles, ≤ 83 appels de dessin) est modeste pour un GPU courant, mais **cela reste à vérifier sur du matériel réel**.
- La simulation étant à pas fixe, un faible débit d'images ne change pas les règles ; au-delà de 5 pas en retard la simulation ralentit plutôt que de sauter.

## Optimisations en place
- Géométrie statique fusionnée par secteur et matériau (peu d'appels de dessin).
- Culling frustum + distance ; distance réduite à 50 m en intérieur (triangles salle de contrôle : 166 790 → 87 983, mesuré).
- Sous-sol et surface masqués mutuellement.
- Une seule lumière à ombre (lampe) ; 8 lumières ponctuelles maximum, triées.
- Résolution interne réduite selon la qualité (0,6 / 0,8 / 1,0), DPR plafonné.
- Navigation : A* borné, recalcul de chemin limité à ~2 fois par seconde.
- Aucune allocation de géométrie pendant le jeu.
