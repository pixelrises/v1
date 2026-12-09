# Performance — mesures réelles

## Ce qui a été mesuré, et où
`node tools/perf.mjs`, Chromium headless 158, 1280×720, 6 s par vue, 4 cœurs CPU.
**Cet environnement n'a pas de GPU** : WebGL est exécuté par **SwiftShader**, un rastériseur
logiciel (`ANGLE … SwiftShader Device (Subzero)`). Les chiffres ci-dessous sont donc un pire cas
CPU. **Aucune mesure sur carte graphique réelle n'a pu être faite** ; je ne donne pas d'estimation chiffrée pour un GPU.

| Qualité | Vue | i/s | Image médiane (ms) | Pire image (ms) | Appels de dessin | Triangles |
|---|---|---|---|---|---|---|
| basse | forêt / route | 10,1 | 100 | 150 | 70 | 144 454 |
| basse | cour, courant rétabli | 14,2 | 67 | 100 | 72 | 134 223 |
| basse | salle de contrôle | 10,4 | 100 | 133 | 67 | 92 465 |
| basse | galerie −1 | 10,5 | 100 | 117 | 59 | 35 578 |
| moyenne | forêt / route | 4,8 | 200 | 233 | 72 | 162 116 |
| moyenne | cour, courant rétabli | 6,2 | 167 | 217 | 76 | 160 797 |
| moyenne | salle de contrôle | 4,7 | 217 | 250 | 67 | 92 465 |
| moyenne | galerie −1 | 4,7 | 217 | 283 | 59 | 35 578 |
| haute | forêt / route | 3,5 | 283 | 333 | 80 | 217 098 |
| haute | cour, courant rétabli | 4,5 | 217 | 250 | 83 | 220 098 |
| haute | salle de contrôle | 3,2 | 317 | 350 | 67 | 92 465 |
| haute | galerie −1 | 3,2 | 317 | 350 | 59 | 35 578 |

Mesures refaites après la passe de finition (objets remodelés, shader de la lampe et de la rouille modifiés) : écarts dans la marge de bruit par rapport à la série précédente (±0,5 i/s), +3 à 5 k triangles dus aux nouveaux objets.

Autres mesures : génération du monde + maillage de navigation ≈ 0,6–0,7 s ; page → menu ≈ 1,3–1,6 s ; tas JS ≈ 228 Mo.
Données brutes : `docs/perf-results.json`.

## Lecture honnête
- En rendu logiciel le jeu **n'est pas fluide** (3–14 i/s). La galerie (31 k triangles) n'est pas plus rapide que la forêt (159 k) : le coût est dans le **remplissage de pixels** (shader par fragment), ce qu'un GPU traite en parallèle et pas un CPU.
- Le budget géométrique (≤ ~220 k triangles, ≤ 83 appels de dessin) est modeste pour un GPU courant, mais **cela reste à vérifier sur du matériel réel**.
- Le pas de simulation est borné à 50 ms par image : sous 20 i/s (donc partout dans ce tableau) le jeu tourne **au ralenti** au lieu de sauter des étapes.

## Optimisations en place
- Géométrie statique fusionnée par secteur et matériau (peu d'appels de dessin).
- Culling frustum + distance ; distance réduite à 50 m en intérieur (triangles salle de contrôle : ≈ 167 000 → ≈ 92 000, mesuré).
- Sous-sol et surface masqués mutuellement.
- Une seule lumière à ombre (lampe) ; 8 lumières ponctuelles maximum, triées.
- Résolution interne réduite selon la qualité (0,6 / 0,8 / 1,0), DPR plafonné.
- Navigation : A* borné, recalcul de chemin limité à ~2 fois par seconde.
- Aucune allocation de géométrie pendant le jeu.
