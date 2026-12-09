# THE LAST SIGNAL : rapport de livraison

Rapport factuel du benchmark. Tout ce qui est affirmé ici a été exécuté dans ce dépôt. Ce qui n'a pas pu être vérifié est listé à part, en fin de document.

## 1. Environnement de test

| Élément | Valeur |
|---|---|
| Machine | conteneur Linux, Intel Xeon 2,30 GHz, 4 cœurs, **aucun GPU** |
| Navigateur | Chromium préinstallé, piloté par Playwright (installation globale, aucune dépendance ajoutée) |
| WebGL | ANGLE sur **SwiftShader** (rastériseur logiciel, CPU) |
| Node.js | serveur statique `tools/serve.mjs`, tests unitaires `node --test` |

Conséquence : tous les chiffres de FPS ci-dessous mesurent un rendu **logiciel**. Ils ne disent rien du FPS sur une vraie carte graphique (voir § 8).

## 2. Commandes

```bash
npm start            # jeu sur http://localhost:5173
npm test             # tests unitaires
npm run test:e2e     # scénarios navigateur + captures → docs/screenshots/, résultats → docs/e2e-results.json
npm run perf         # mesure par preset et par zone → docs/perf-results.json
```

## 3. Tests exécutés

### Tests unitaires (`tests/unit/core.test.mjs`)

11 tests, **11 réussis** : maths (clamp, lerp, smoothstep, angleDiff, inversion de matrice, direction des sous-titres de bruitages), collisions (mur, marches basses franchissables et hautes bloquantes, cylindres), navigation (A* qui contourne un obstacle, portes bloquantes, `nearestWalkablePoint`), inventaire, sauvegardes (aller-retour, contrôle de version, données corrompues), réglages (valeurs par défaut, persistance, stockage corrompu), modèles procéduraux (sommets finis, indices valides).

### Tests navigateur (`tests/e2e/run.mjs`)

19 scénarios dans un vrai Chromium. Les messages `console.error` et les `pageerror` sont collectés sur toute la session ; le dernier scénario échoue s'il y en a un seul. Un scénario en échec laisse une capture `FAIL_*.png`.

**19/19 réussis** (dernière exécution complète du 2026-12-09, après toutes les corrections de ce rapport ; page prête en 1418 ms).

| Scénario | Résultat | Durée |
|---|---|---|
| startup: loads without errors and shows the main menu | réussi | 7.8 s |
| menus: settings, how-to-play and persistence | réussi | 50.2 s |
| new game: HUD, objective and intro radio | réussi | 14.4 s |
| movement: walk, sprint (stamina), crouch with real key events | réussi | 20.4 s |
| collisions: walls stop the player; crouching passes under the fallen tree | réussi | 24.5 s |
| interaction: aim at the truck, take the flashlight (real E key), read and close the note | réussi | 24.2 s |
| inventory & resources: pickups, bandage heals, battery swap, bottle throw | réussi | 17.8 s |
| pause: Escape pauses and Resume returns to play | réussi | 21.2 s |
| scripted sighting on the road | réussi | 15.9 s |
| progression: compound entry, power, keypad, console | réussi | 106.0 s |
| progression: keys, keycard, relay breakers (wrong order alarms), mast dial | réussi | 38.2 s |
| progression: transmission, evacuation, beacon, survival, victory | réussi | 33.7 s |
| AI: hears noise, investigates, chases on sight, loses the player, searches | réussi | 45.2 s |
| AI: lockers hide an unseen player | réussi | 12.5 s |
| accessibility: creature sounds are captioned with a direction | réussi | 0.9 s |
| defeat: the creature kills the player; retry restores the checkpoint | réussi | 16.6 s |
| save & continue across a page reload | réussi | 35.9 s |
| AI soak: 180 s of simulated play — no NaN, no fall-through, no long stalls, varied states | réussi | 2.5 s |
| no console errors during the whole session | réussi | 0.0 s |

Le soak dure 1,7 s réelles parce qu'il simule 180 s de jeu en pas fixes, sans attendre le rendu. Les résultats bruts sont dans `docs/e2e-results.json`.

**Couverture par exigence du brief** :

| Exigence | Où c'est vérifié |
|---|---|
| Démarrage, menus | startup, menus (réglages, aide, persistance après rechargement) |
| Déplacements, collisions | movement (marche, sprint et endurance, accroupi, vraies touches clavier), collisions (murs ; l'arbre tombé ne se passe qu'accroupi) |
| Interactions, inventaire, ressources | interaction (viser le camion, prendre la lampe avec la vraie touche E, lire et fermer la note), inventory & resources (ramassages, bandage, changement de pile, lancer de bouteille) |
| Objectifs, progression | new game (HUD, objectif, radio d'intro), apparition scriptée, trois scénarios de progression : enceinte, courant, clavier, console, clés, badge, relais, disjoncteurs (mauvais ordre = alarme), cadran du mât, transmission, balise, survie, victoire |
| IA | AI (entend un bruit, enquête, poursuit à vue, perd le joueur, cherche), cachettes (un joueur caché et non vu n'est pas trouvé), soak de 180 s |
| Défaite, checkpoint, redémarrage | defeat (la créature tue le joueur, retry restaure le checkpoint) |
| Sauvegarde | save (Continue après rechargement complet de la page) |
| Pause | pause (Esc, puis reprise) |
| Accessibilité | sous-titres de bruitages : texte et direction, pas d'écrasement d'un sous-titre en cours, limite de fréquence, respect du réglage |
| Erreurs console | scénario final sur toute la session |

### Soak de l'IA

En plus du test de 180 s intégré à la suite, un soak de 600 s simulées a été lancé à part (script de travail, non livré). Résultat : tous les états visités, aucune position `NaN`, aucune chute sous le terrain, blocages de 3 s au maximum (récupérés par la logique anti-blocage), distance médiane au joueur de 27 m.

## 4. Captures

Générées par la suite e2e dans `docs/screenshots/`, puis **inspectées visuellement** sur des planches de contrôle. Plusieurs défauts du § 6 ont été trouvés ainsi (clavier resté affiché, écrans à l'envers, image postérisée) :

| Fichier | Contenu |
|---|---|
| 01_menu, 02_settings, 03_help | menu principal, réglages, aide |
| 04_start, 05_prompt_truck, 06_note, 07_journal | début de partie, prompt d'interaction, document, journal |
| 08_pause | pause |
| 09_sighting | apparition scriptée sur la route |
| 10_compound_power, 11_keypad | enceinte, clavier à code |
| 12_lobby, 13_control_room | intérieur du bâtiment technique |
| 14_stairs_down, 15_relay_chamber, 16_breakers, 17_relay_on | sous-sol, salle des relais, disjoncteurs |
| 18_mast_dial | puzzle du cadran du mât |
| 19_ridge_trail, 20_survive, 21_helicopter, 22_victory | chemin de crête, attente sur l'héliport, hélicoptère, victoire |
| 23_chase, 24_locker, 25_death | poursuite (avec le sous-titre de bruitage « [A shriek, close — ahead] »), cachette, mort |

## 5. Performance mesurée

`npm run perf` : 1280 × 720, 6 s d'échantillonnage par vue, 4 vues (route en forêt, portail de l'enceinte, salle de contrôle, salle des relais), 3 presets.

| Preset | Vue | FPS | Frame p50 | Frame p95 | CPU thread principal | Draw calls | Triangles |
|---|---|---|---|---|---|---|---|
| low | forest road | 2.9 | 300 ms | 700 ms | 1.76 ms | 105 | 233 k |
| low | compound gate | 3.9 | 167 ms | 917 ms | 1.74 ms | 79 | 100 k |
| low | technical building | 5 | 150 ms | 467 ms | 1.43 ms | 66 | 113 k |
| low | underground relay | 6 | 117 ms | 367 ms | 1.51 ms | 66 | 12 k |
| medium | forest road | 1.1 | 850 ms | 1317 ms | 1.24 ms | 200 | 699 k |
| medium | compound gate | 1.7 | 567 ms | 650 ms | 1.33 ms | 205 | 677 k |
| medium | technical building | 2.1 | 467 ms | 517 ms | 1.55 ms | 200 | 648 k |
| medium | underground relay | 6.2 | 133 ms | 317 ms | 1.78 ms | 95 | 20 k |
| high | forest road | 0.8 | 1250 ms | 1567 ms | 1.50 ms | 209 | 727 k |
| high | compound gate | 0.8 | 1333 ms | 1916 ms | 1.87 ms | 213 | 710 k |
| high | technical building | 1 | 967 ms | 1417 ms | 2.21 ms | 198 | 648 k |
| high | underground relay | 4.7 | 200 ms | 300 ms | 1.29 ms | 95 | 20 k |

- **Coût CPU du thread principal** (simulation, IA, culling, préparation des draw calls, hors attente du GPU) : de 1,24 à 2,21 ms en moyenne par frame.
- **Coût d'une mise à jour de simulation seule** : 0,146 ms par mise à jour à 60 Hz (600 mises à jour, créature en état « listen »).
- Chargement complet (génération du monde, des textures et de la navigation) : 1 328 ms.

**Lecture honnête.** Sous SwiftShader, les mesures varient d'une exécution à l'autre (jusqu'à 50 % d'écart sur une même vue entre deux passes) : seuls les ordres de grandeur comptent. Le budget CPU du jeu tient largement dans 16,7 ms. En sous-sol, le culling par couche ramène la géométrie de 700 000 à 21 000 triangles environ, et le FPS y est 4 à 6 fois plus élevé qu'en forêt aux presets medium et high. Le FPS observé est entièrement limité par le rastériseur logiciel : SwiftShader dessine chaque pixel sur le CPU. **Aucun objectif de 60 FPS n'est revendiqué**, car il n'a pas pu être mesuré sur un GPU.

## 6. Auto-critique et corrections

Passes successives de QA (captures, soak, lecture du code), dont une session d'amélioration d'une heure (19 h 39 – 20 h 40 UTC) consacrée aux bugs et aux détails. Après chaque lot de corrections, les tests unitaires et la suite e2e complète ont été relancés. Problèmes trouvés et corrigés :

| Problème | Cause | Correction |
|---|---|---|
| Le clavier à code restait affiché dans le hall et la salle de contrôle ; le cadran du mât se refermait sans valider | après un code juste, le panneau ne se fermait pas, et son écouteur clavier restait actif et capturait les touches du puzzle suivant | fermeture automatique après succès ; un seul écouteur de puzzle à la fois ; nettoyage du `keyup` du cadran |
| Cadran du mât sensible au framerate | rotation intégrée par frame | accumulateur à pas fixe de 1/60 s |
| Patrouille de la créature avec des points `NaN` | un index de cellule utilisé comme vecteur | `NavGrid.nearestWalkablePoint` |
| La créature de l'apparition scriptée pouvait rester sur la route | vitesse trop faible, délai trop long | vitesse 2,4 m/s, retrait au bout de 30 s |
| ≈ 780 000 triangles soumis dans le sous-sol | toute la surface était dessinée sous terre | culling par couche avec portails (13 000 à 20 000 triangles) |
| Plafond de la salle des relais absent (ciel visible) après ce culling | une partie de la salle était classée en surface | toute la géométrie souterraine forcée en couche 1 |
| Image postérisée et couleurs saturées en cas de santé hors bornes | santé non bornée envoyée au shader | bornes 0 à 1 dans le jeu, le shader et la barre de vie |
| Clic sur « Resume » parfois intercepté | translation du bouton au survol | survol en couleur seulement |
| Hall trop sombre, plafonds noirs | lumières trop hautes, plafonds trop sombres | lumières abaissées, plafonds éclaircis |
| Créature peu lisible | silhouette trop simple | collerette de 9 plaques barbelées avec membranes, palette os et peau retravaillée |
| Textures métal, rouille et route trop uniformes | bruit trop régulier | éclats et halos, acier patiné, fissures déformées |
| Écrans de console et panneaux muraux à l'envers (triangle « danger » pointe en bas, texte des consoles illisible) | UV des boîtes en mètres, origine en bas, alors que les textures canvas ont l'origine en haut | option `fit` de `box()` : une copie de la texture par face, à l'endroit |
| Intérieur du bâtiment : toute la forêt dessinée derrière les murs | une seule distance d'affichage pour tout le monde | distance ramenée à 55 m à l'intérieur (15 à 25 % de triangles en moins) |
| Bruits de la créature inaccessibles sans le son | sous-titres limités à la radio | sous-titres de bruitages avec direction, limités en fréquence, jamais par-dessus la radio |
| Rayures du métal en tirets blancs durs | seuil binaire sur le bruit | rayures légères à bords doux |
| Nombre de morts perdu en quittant puis en reprenant la partie | compteur gardé seulement en mémoire | compteur réécrit dans la sauvegarde |
| Réglage système « réduire les animations » ignoré | aucune lecture de `prefers-reduced-motion` | appliqué au premier lancement, tant que le joueur n'a rien choisi |
| Lampes de secours du sous-sol en simples pavés lumineux | modèle réduit à une boîte émissive | boîtier métallique et grille de protection |
| Parois rocheuses de la crête en « dallage » de cellules géantes | réseau de fractures uniforme et très sombre | fractures qui s'estompent le long de leur tracé, contraste réduit |
| Aide : touche d'accroupissement affichée « Ctrl / Ctrl » | le libellé prenait toujours la première touche de l'action | `input.label(action, index)` ; l'aide affiche « Ctrl / C » |
| Hélicoptère en « boîte rouge » | modèle fait de boîtes | fuselage de révolution, verrière, poutre de queue effilée, patins, livrée et feux de navigation |

## 7. Fonctionnalités

### Fait

- Monde continu : route en forêt, enceinte, bâtiment technique, sous-sol, chemin de crête, héliport (zone d'évacuation).
- Contrôles complets : marche, sprint avec endurance, accroupi (maintien ou bascule), lampe torche avec batterie, interaction et maintien, regard à la souris, pause, sensibilité, inversion Y, FOV, réduction des mouvements de caméra.
- Puzzles intégrés au lieu : clés, badge, code trouvé dans un document, ordre des disjoncteurs (l'erreur déclenche une alarme), cadran de fréquence du mât, transmission, balise.
- Créature originale procédurale (modèle, rig animé, sons), IA à états (patrouille, écoute, enquête, détection, poursuite, recherche, perte, retour), non omnisciente (vue en cône, occlusion, ouïe atténuée), navigation A*, règles exploitables : bouteilles lancées, cachettes, accroupi, lumière éteinte.
- Survie : santé, endurance, batterie, bandages, piles, inventaire, bruit, défaite, checkpoints et sauvegarde persistante.
- Audio procédural (WebAudio) : ambiance, pas selon la surface, créature, radio, musique dynamique, quatre volumes.
- UI complète : menu, réglages, aide, HUD, journal, documents, prompts, sous-titres (radio, et bruits de la créature avec leur direction), pause, mort, victoire.
- Code modulaire, sans dépendance, tests unitaires et e2e, mesure de performance.

### Non fait ou partiel

- Pas de manette.
- Pas de traduction de l'interface (anglais seulement).
- Aucun mixage audio validé à l'oreille (voir § 8).
- Les arbres sont des modèles procéduraux simples, sans LOD dédié ni instanciation.
- Un seul emplacement de sauvegarde.

## 8. Limites et ce qui n'a pas pu être testé

- **FPS sur un vrai GPU** : non mesuré, aucun GPU dans l'environnement. Les chiffres du § 5 sont ceux d'un rastériseur logiciel.
- **Audio** : le code WebAudio s'exécute pendant toute la suite e2e sans erreur console. En revanche, aucun test ne vérifie le signal produit, et personne n'a écouté le rendu (mixage, niveaux, spatialisation).
- **Pointer lock réel** : les navigateurs headless ne le capturent pas. En mode test, sa perte ne met pas le jeu en pause. Le chemin réel (clic, capture, `Esc`) est codé mais n'a pas été vérifié par un humain.
- **Playtest humain** : la durée de 15 à 25 minutes est une estimation construite à partir des distances et des puzzles, pas une mesure sur des joueurs. La difficulté de la créature n'a pas été éprouvée par des joueurs.
- **Navigateurs autres que Chromium** : non testés.
- Le hall du bâtiment garde une bande de plafond claire près des lampes, jugée acceptable.
