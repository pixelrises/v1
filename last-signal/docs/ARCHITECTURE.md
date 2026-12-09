# Architecture

Zéro dépendance, ES modules, pas de build. ≈ 2 900 lignes de JS.

| Couche | Fichiers | Rôle |
|---|---|---|
| core | `src/core/math.js` | vec/mat, RNG déterministe, bruit |
| rendu | `src/render/{renderer,shaders,builder,sky,creatureModel,atlasPainter}.js` | WebGL2 : shading avant (ambiance hémisphérique, lune, lampe torche avec ombre PCF 1024², 8 lumières ponctuelles, brouillard), post-process (vignette, grain, aberration, dégâts), particules, atlas d'étiquettes |
| monde | `src/world/*.js` | terrain, forêt, station, bâtiment technique, sous-sol, zone d'évacuation, props, hélico ; maillage statique en chunks de 32 m (culling) |
| physique | `src/physics/collision.js` | AABB + cylindres, hachage spatial, raycast, comptage d'obstacles |
| IA | `src/ai/nav.js`, `src/ai/creature.js` | grille de navigation 0,75 m sur 2 niveaux + A* ; machine à états (patrouille, écoute, enquête, détection, poursuite, recherche, perte, retour, attaque, étourdi) |
| gameplay | `src/gameplay/{sim,items,objectives,puzzles}.js` | `Sim` : simulation sans DOM (joueur, interactions, énigmes, survie, sauvegarde) pilotée par `update(dt, input)` — testable sous Node |
| audio | `src/audio/audio.js` | WebAudio 100 % procédural (vent, grillons, bourdonnements, pas par surface, créature, radio, tension, hélico) |
| UI | `src/ui/{ui,input}.js`, `style.css` | menus, HUD, panneaux ; entrée clavier/souris, pointer-lock |
| orchestration | `src/game.js`, `src/main.js` | boucle, états (menu/play/paused/panel/defeat/victory), réglages |
| sauvegarde | `src/save/save.js` | `localStorage`, magasin mémoire pour tests |

Principes : `Sim` n'émet que des événements (`emit/drain`) consommés par audio/UI/rendu ; le rendu ne modifie jamais l'état de jeu. Qualité graphique : basse (55 % de résolution, sans ombres) / moyenne (75 %) / haute (100 %).

## IA — non omnisciente
La créature n'a ni vue ni position joueur : elle reçoit uniquement des événements sonores (`hear`) avec un rayon (accroupi 3, marche 8, sprint 22, porte 12, fusée 25, groupe 70 puis 16, émission 60, balise 40), atténués ×0,55 par obstacle. Détection par contact de proximité ; la lampe l'étourdit (recul de la lumière). Anti-blocage, relocalisation hors de vue au changement de territoire, découverte des cachettes après 3 s.
