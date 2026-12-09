# Architecture technique

Modules ES natifs, pas de bundler, pas de dépendance d'exécution. ~4 800 lignes (source, outils, tests).

```
index.html, styles/ui.css      interface DOM
src/main.js                    Game : modes, boucle (un pas de simulation par image), assemblage des systèmes
src/core/      math.js, rng.js            mat4, interpolation, RNG déterministe, bruit
src/render/    renderer.js, shaders.js, meshbuilder.js
src/physics/   collision.js               grille spatiale, sol, résolution, ligne de vue
src/world/     layout, palette, terrain, forest, props, items, station, building,
               underground, outskirts, world      génération du site (graine fixe)
src/ai/        navgrid.js, creature.js, creatureModel.js
src/game/      state.js (règles pures), save.js, story.js (textes), input.js, player.js,
               interactions.js, director.js (rythme, scripts, hélicoptère)
src/audio/     audio.js                   synthèse Web Audio
src/ui/        ui.js                      menus, HUD, modales
tools/         serve.mjs, perf.mjs, screenshots.mjs
tests/         unit/*.test.mjs, e2e/run.mjs + helpers.mjs
```

## Rendu
WebGL2. Géométrie statique regroupée par secteurs et matériaux ; culling par frustum et distance
(réduite en intérieur). Une passe d'ombre pour la lampe torche (shadow map, PCF 4 échantillons),
jusqu'à 8 lumières ponctuelles triées par importance, brouillard exponentiel avec diffusion de la
lampe, détail de matière procédural dans le fragment shader, tone mapping ACES, post-traitement
(bloom léger, grain, aberration, interférences liées à la créature, vignette de dégâts).
Trois préréglages : échelle de résolution, ombres, bloom, poussière, distance d'affichage.

## Collisions et navigation
`CollisionWorld` : cercles et boîtes orientées dans une grille, sols à plusieurs niveaux, trous
(escalier), `resolve` (glissement), `lineOfSight`. `NavGrid` : cellules de 0,5 m sur deux
couches (surface 640×640, sous-sol) reliées par l'escalier ; A* ; portes verrouillées et portail
nord fermés dans le maillage jusqu'à leur ouverture.

## IA
`Creature` ne contient que de la logique (testable sans navigateur). États : dormant, patrol,
listen, investigate, alert, chase, attack, recover, search, bash, scripted. Elle ne reçoit jamais
la position du joueur : seulement des **événements sonores** (position, rayon, type) et un test de
**vision** (portée selon lampe/posture, cône, ligne de vue, hauteur). `Director` règle le rythme :
réveil après le groupe, zones de patrouille par phase, pression en fin de partie.

## État et sauvegarde
`state.js` : état sérialisable + règles pures (inventaire, générateur, couplage, objectifs).
Sauvegarde locale à un emplacement (`localStorage`, repli mémoire), versionnée, écrite aux
changements d'objectif. Réglages persistés séparément.

## Temps
Un pas de simulation par image, de durée égale au temps écoulé, **borné à 50 ms** : sous 20 i/s
le jeu ralentit au lieu de faire de grands sauts (pas de traversée de mur). La simulation
(`Game.step(dt)`) est séparée du rendu : les tests appellent ce même `step` à 1/60 s pour jouer
une partie entière en accéléré avec les règles du jeu.
