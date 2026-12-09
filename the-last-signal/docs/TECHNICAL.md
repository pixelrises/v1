# THE LAST SIGNAL : documentation technique

## Principes

- **Aucune dépendance à l'exécution.** Le projet est en modules ES natifs, servis tels quels, sans bundler ni build. `package.json` ne contient que des scripts.
- **Tout est procédural.** Géométrie, textures (canvas et fonctions de bruit), créature, sons et musique sont générés au chargement, en 2 à 8 s selon la machine. Le dépôt ne contient aucun asset binaire.
- **Simulation séparée du rendu.** `game.update(dt)` ne touche jamais le GPU. Cela permet de faire avancer le jeu de façon déterministe dans les tests (`__TLS.step(s)`) et de mesurer le coût de la simulation seule.
- **Modules purs testables sous Node** : maths, géométrie, collisions, grille de navigation et état de sauvegarde.

## Arborescence (6 500 lignes environ)

```
index.html          écrans DOM (menu, réglages, aide, HUD, journal, note, puzzles, pause, fin)
styles.css          direction UI (blanc cassé, ambre, mono), états focus clavier
src/main.js         machine d'états de l'application (loading/menu/playing/paused/journal/over),
                    boucle de frame, mesures perf, hook de test
src/core/           math.js (vecteurs, mat4, frustum), noise.js (RNG déterministe, bruit valeur/gradient)
src/render/
  geometry.js       construction de maillages (box, cylindre, cône, plan, extrusions), format de vertex
  textures.js       atlas de matériaux procéduraux (texture array 2D) : sol, roche, écorce, béton,
                    métal, rouille, asphalte, route, cartes de végétation, panneaux, affiches…
  shaders.js        GLSL ES 3.0 : monde, ombres, ciel, faisceau volumétrique, poussières, glows, post
  renderer.js       renderer forward WebGL2, presets de qualité, passes d'ombres, post-process HDR
src/world/
  layout.js         plan du niveau (route, enceinte, sous-sol, plateau, points clés)
  terrain.js        heightfield 1 m (bruit + formes authored : talus, route, plateau, trous)
  builder.js        accumulation en chunks de 32 m + colliders + sols de navigation + lumières
  props.js          bibliothèque de props procéduraux (arbres, véhicules, mobilier, clôture…)
  areas/            forest, compound (dont bâtiment technique), underground, ridge
  world.js          assemblage, puis grille de navigation
src/physics/collision.js   boîtes orientées et cylindres dans un hash 8 m : résolution de cercle,
                           sol et plafond, raycast, ligne de vue
src/player/         input.js (bindings physiques, pointer lock, entrées virtuelles), player.js
src/ai/             navgrid.js (A*), creature.js (perception + FSM), creatureRig.js (squelette)
src/audio/audio.js  moteur audio WebAudio procédural (bus, HRTF, ambiance, musique adaptative)
src/game/           game.js (orchestration), story.js (textes et étapes), state.js (réglages,
                    inventaire, sauvegarde), doors.js, content.js (pickups, hélicoptère, viewmodel)
src/ui/ui.js        couche DOM, sans logique de jeu
tests/unit/         node --test
tests/e2e/          run.mjs (19 scénarios), perf.mjs, lib.mjs (Playwright préinstallé)
tools/serve.mjs     serveur statique minimal (no-cache)
```

## Rendu

- **Forward renderer WebGL2.** Géométrie statique regroupée en chunks de 32 m, avec culling au frustum et à la distance (`drawDist` selon le preset). Le format de vertex est position, normale, teinte linéaire, id de matériau (1 octet) et UV. Les matériaux vivent dans une `TEXTURE_2D_ARRAY` générée au chargement, avec mipmaps. Le canal alpha porte la brillance spéculaire.
- **Éclairage** :
  - lune directionnelle avec shadow map (PCF), sauf en preset low ;
  - lampe torche en spot avec shadow map perspective propre, PCF et léger cookie de réflecteur ;
  - jusqu'à 12 lumières ponctuelles triées par pertinence ;
  - ambiance ciel et sol avec un mélange spécifique au sous-sol.
- **Atmosphère** : brouillard exponentiel teinté, ciel procédural (lune, nuages), faisceau volumétrique de la lampe (cône additif atténué), particules de poussière dans le faisceau, glows (billboards) des ampoules.
- **Post-process HDR** : bloom (downsample et flou), aberration chromatique modulée par la peur et les dégâts, exposition, tonemapping ACES, encodage sRGB, vignette, grain, voile rouge de dégâts, parasites « signal ».
- **Presets** :

  | preset | échelle de rendu | ombre lune | shadow map lampe | bloom | distance |
  |---|---|---|---|---|---|
  | low | 0,70 | non | 512 | non | 70 m |
  | medium | 0,85 | 1536 | 1024 | oui | 95 m |
  | high | 1,0 | 2048 | 1024 | oui | 120 m |

- **Culling par couche (surface / sous-sol).** Chaque chunk statique porte une couche : 0 pour la surface, 1 pour le sous-sol. Toute la géométrie souterraine est forcée en couche 1 (`builder.forceLayer`), même la partie haute d'une salle dont l'origine dépasse `UNDERGROUND_Y`. Le renderer reçoit des « portails » (`setPortals`) : les trémies d'escalier (`HOLES`) et la rampe d'évacuation. À moins de 12 m d'un portail, les deux couches sont dessinées ; ailleurs, seule celle de la caméra l'est. Mesuré sous SwiftShader : environ 780 000 triangles soumis dans la salle des relais avant, 13 000 à 20 000 après.
- **Intérieurs** : dans le bâtiment technique, la distance d'affichage de la passe principale est ramenée à 55 m (`setInteriors`). Les fenêtres ne donnent que sur l'enceinte, et le brouillard masque le reste. Mesuré : 15 à 25 % de triangles en moins selon la vue ; le reste vient surtout des ombres de la lune, conservées pour éviter les fuites de lumière.
- **Objets dynamiques** (portes, créature, pickups, hélicoptère, viewmodel) : liste `scene.dynamic`, avec culling par sphère englobante. Le viewmodel est rendu dans une passe à part, avec un near plane court, pour ne pas traverser les murs.

## Collisions et déplacement

- `CollisionWorld` : boîtes orientées (rotation Y) et cylindres, indexés dans un hash spatial de 8 m.
- Le joueur est un cylindre (rayon 0,32 m), avec sous-pas de collision à vitesse élevée. Il monte les marches jusqu'à 0,45 m, gère la gravité, détecte le plafond (impossible de se relever sous l'arbre tombé) et suit la hauteur réelle du sol, terrain ou surfaces praticables.
- Les surfaces (terre, béton, métal, eau, bois) changent le son des pas **et** le bruit émis.
- Les portes sont des colliders pivotants réinsérés dans le hash. Une porte verrouillée et fermée bloque aussi la navigation de la créature.

## Navigation

- `NavGrid` : grille de 0,5 m sur toute la carte (600 × 850 cellules), avec une hauteur de sol par cellule (terrain, planchers, escaliers inclinés).
- Les obstacles sont rastérisés avec une érosion du rayon de la créature. Une couche de blocage dynamique gère les portes.
- A* octile sur tableaux typés avec tas binaire, puis lissage du chemin par ligne de vue. `findPath` renvoie un chemin partiel (`.partial`) s'il ne trouve pas de chemin complet.
- `nearestWalkable` renvoie un **index** de cellule (ou -1) ; `nearestWalkablePoint` renvoie le centre `[x, y, z]` de cette cellule (ou `null`). Les points de patrouille et la récupération quand la créature est bloquée passent par `nearestWalkablePoint` : l'ancien usage d'un index comme vecteur produisait des points `NaN`.
- `nearestWalkable` et `randomPointNear` font les recherches locales, filtrées par bande de hauteur pour distinguer surface et sous-sol.

## IA de la créature (`src/ai/creature.js`)

**Machine à états** :

| État | Rôle |
|---|---|
| `dormant` | inactive |
| `scripted` | observation scriptée sur la route |
| `patrol` | patrouille |
| `listen` | écoute |
| `alert` | se tourne vers le stimulus et décide |
| `investigate` | va voir l'origine d'un bruit ou d'une vue |
| `chase` | poursuite |
| `search` | ratisse autour de la dernière position connue |
| `attack` | attaque |
| `retreat` | recul après un coup |
| `stunned` | sonnée |
| `return` | retour vers sa zone |

**Perception, jamais omnisciente.**

*Ouïe.* Le jeu émet des événements de bruit (`noise(pos, radius, kind)`) :
- les pas ont un rayon de 2,5 m accroupi, 8 m en marche, 19 m en sprint et 10 m à la réception d'un saut, modulé par la surface ;
- les objets, alarmes, générateur, verre brisé et la transmission émettent aussi.

Le rayon effectif est atténué :
- ×0,6 si un mur se trouve entre la source et la créature ;
- ×0,45 si elle est sur un autre niveau ;
- puis multiplié par la difficulté.

La localisation est imprécise : la créature enquête autour du point, pas sur le joueur.

*Vue.*
- Portée de 11 m dans le noir, 18 m si le joueur est éclairé et 24 m s'il porte la lampe allumée.
- ×0,55 si le joueur est accroupi.
- Cône de cos 0,42 et raycast d'occlusion réel (les murs, conteneurs et feuillages denses bloquent).
- Une jauge de conscience monte progressivement : un coup d'œil donne `alert`, une jauge pleine donne `chase`. Sous 2 m, la détection est automatique.

*Mémoire.* La créature garde 2,5 s de poursuite après la perte de vue, puis passe en recherche autour de la dernière position connue, puis abandonne.

**Règles exploitables par le joueur** :
- les casiers cachent, sauf si la créature vous a vu entrer ;
- elle ne peut pas ouvrir une porte verrouillée ;
- la bouteille lancée crée un leurre sonore de 22 m, et un tir direct la sonne ;
- les grillons se taisent à moins de 35 m d'elle ;
- ses clics d'écholocalisation sont spatialisés.

**Mouvement** : elle suit des chemins A*, ouvre les portes déverrouillées, se dépanne si elle est bloquée (recalcul, puis téléport hors champ), et son attaque a une anticipation de 0,95 s qui laisse le temps de réagir.

**Directeur de tension.** Une jauge de menace la relocalise près de la zone du joueur, uniquement hors de vue et à distance. Les étapes scénarisées (générateur, transmission, survie) forcent des enquêtes. Cela évite à la fois l'absence totale de menace et le harcèlement permanent.

**Rig.** 21 os procéduraux :
- démarche à deux temps synchronisée à la vitesse ;
- poses d'écoute (éventail crânien déployé), de cri, d'attaque et de recul ;
- noyau émissif pulsant.

## Audio (`src/audio/audio.js`)

WebAudio pur, sans fichiers. Quatre bus (musique, effets, ambiance, UI) sont reliés aux volumes réglables. Les sources du monde passent par des panners HRTF.

- **Ambiance** : vent filtré, souffle, grondement souterrain, grillons (réactifs à la créature), gouttes, craquements, hibou.
- **Musique adaptative** : drone et harmoniques selon la tension, pulsation de poursuite, battement cardiaque selon la peur.
- **Boucles spatialisées** : générateur, parasites radio, bourdonnement du relais, émission, hélicoptère.
- **Plus de 40 one-shots synthétisés** : pas par surface, clics, cri, grognement, portes, bips, disjoncteurs, verre, etc.

## Sauvegarde

- Checkpoints automatiques aux étapes clés : arrivée, courant rétabli, console, relais, transmission, crête.
- La sauvegarde est sérialisée en JSON versionné (`SAVE_VERSION`) dans `localStorage`. Elle contient l'étape, les flags, l'inventaire, les objets ramassés, les documents lus, l'état des portes, le joueur et les statistiques.
- `parseSave` rejette une version différente ou des données corrompues.
- Après une défaite, *Retry* recharge le dernier checkpoint. *Continue* (menu principal) le recharge après rechargement de la page.

## Hook de test (`?test=1`)

`window.__TLS` expose :
- `step(seconds)` : simulation déterministe à 60 Hz sans rendu ;
- `teleport`, `look`, `hold` et `tap` (entrées virtuelles), `interactWith(id)` ;
- `snapshot()` : état complet sérialisable ;
- `perf()` et `resetPerf()` : temps de frame réels (rAF) et coût du thread principal ;
- les transitions d'interface.

En mode test, la perte du pointer lock ne met pas le jeu en pause : les navigateurs headless ne le capturent pas.

## Choix et compromis

- **WebGL2 « fait main » plutôt que Three.js** : pas de dépendance autorisée, contrôle total du budget (≈ 200 à 270 draw calls par frame mesurés), et des ombres et effets dimensionnés pour ce jeu précis.
- **Forward plutôt que deferred** : peu de lumières, beaucoup d'alpha-test (végétation). Forward reste simple et compatible avec les GPU intégrés.
- **Grille de navigation plutôt que navmesh polygonal** : génération triviale depuis les colliders, multi-niveaux par bande de hauteur, A* rapide sur tableaux typés. Le coût est la mémoire (≈ 6 Mo de tableaux).
- **Tout procédural** : temps de chargement de quelques secondes, en échange d'un téléchargement de quelques centaines de Ko.
