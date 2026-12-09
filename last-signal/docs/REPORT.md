# Rapport de livraison — THE LAST SIGNAL

## Livré
Jeu complet jouable de bout en bout (menu → partie → victoire/défaite → rejouer), 100 % procédural, sans dépendance, sans appel réseau, sans IA tierce, confiné au dossier `last-signal/`.

Fait : monde (forêt, route, station, bâtiment technique, sous-sol, zone d'évacuation) ; contrôles FPS (marche, sprint, accroupi, endurance, lampe/batterie, interactions, collisions, pointer-lock, pause, sensibilité, réduction des mouvements de caméra) ; boucle complète (15 objectifs) ; créature procédurale « L'Écouteur » (modèle articulé, animations par état, identité sonore) ; IA à états avec navigation et anti-blocage ; survie (santé, endurance, batterie, piles/trousses/fusées limitées, bruit, défaite) ; audio procédural avec volumes ; UI complète (menu, nouvelle partie, continuer, paramètres, instructions, HUD, inventaire/journal, pause, défaite, victoire, rejouer) ; sauvegarde locale ; 3 niveaux de qualité.

Non fait / limites connues : pas de contrôles tactiles (clavier + souris, manette standard basique non testée sur matériel réel) ; pas de traduction (français seulement) ; textures et sons procéduraux, donc plus abstraits que des assets réalisés ; une seule créature ; pas de mode difficulté ; foliage plat (billboards/plans) ; pas de profilage GPU réel.

## Tests exécutés
- `node --test tests/unit/sim.test.mjs` : **11/11** (terrain déterministe, puzzles, inventaire, collision portail, endurance, lampe/pile/soin, bruit, IA réactive et non omnisciente, défaite/rejeu, sauvegarde, boucle complète portail→hélico→victoire).
- `node tests/e2e/run.cjs` (Chromium + Playwright réels, 1280×720) : **33/33** — démarrage, menus, instructions, réglages persistés, déplacement clavier, sprint, lampe, inventaire, utilisation de soin, pause (simulation gelée), collision du portail, ciblage + ramassage par `E`, checkpoint, retour menu, Continuer (progression restaurée), défaite, reprise, victoire, Rejouer, 4 viewports sans débordement (1920×1080, 820×1180, 390×844, 320×640), aucune erreur console. Détails : `docs/e2e-results.json`. Captures inspectées : `screenshots/e2e_*.png`, `t_*.png`.

## Performance mesurée (honnêtement)
Mesures faites uniquement en **Chromium headless avec SwiftShader (rendu logiciel CPU)** : elles ne représentent PAS un GPU réel. Aucun objectif de FPS n'est revendiqué.

| Qualité | FPS moyen | p95 ms | pire ms | JS/frame ms | draws | triangles |
|---|---|---|---|---|---|---|
| low | 7.6 | 316.6 | 400 | 0.9 | 44 | 99132 |
| medium | 6.4 | 383.3 | 450 | 1 | 44 | 99132 |
| high | 3.7 | 866.6 | 1000 | 1 | 44 | 99132 |

À retenir : le coût JS par frame est ≈ 1 ms ; le goulot en rendu logiciel est le fragment shading (il croît avec la résolution : 0,55 → 1,0). Le comportement sur GPU matériel n'a pas pu être testé ici.

## Non testé
GPU réel, mobile/tactile, Firefox/Safari, casque audio/spatialisation à l'oreille (l'audio n'est vérifié que par absence d'erreur), parties longues > 25 min, ressenti de difficulté de l'IA par un joueur humain.

## Commandes exécutées
`npx http-server -p 8765 -c-1 -s .` · `node --test tests/unit/sim.test.mjs` · `NODE_PATH=$(npm root -g) node tests/e2e/run.cjs` · `node tools/tour.cjs scenes.json` (visites guidées pour captures).

## Assets utilisés
Aucun asset externe : géométrie, textures (bruit procédural + atlas d'étiquettes dessiné en canvas 2D), sons (WebAudio) générés au démarrage. Polices : piles système.

## Passe d'auto-critique et de polish
- Corrigé : l'écran de défaite, le menu pause et le message de reprise affichaient l'identifiant interne du point de contrôle (« Reprendre : boltCut ») → noms français (« Portail ouvert », « Sous-sol technique », …) ; espacement du texte/boutons de la carte de défaite ; commande de test unitaire (`node --test tests/unit/sim.test.mjs`).
- Corrigé : les écrans muraux de la salle de contrôle affichent désormais du texte (labels dynamiques) ; constaté, non corrigé : mobile/tactile non géré.
- Re-vérifié après modifications : unitaires 11/11, e2e 33/33.
- Deuxième passe : créature (peau plus sombre et granuleuse, veinage fin, reflets réduits, membres et torse ~25 % plus épais) ; canopée (pins à 7 étages irrégulières + sous-étages d'ombre, couleur dégradée par étage, texture d'aiguilles dans le shader). Vérifié par captures (`screenshots/p_*.png`), unitaires 11/11, e2e 33/33. Les reflets et le grain restent évalués en rendu logiciel uniquement.

## Session de peaufinage n°2 (correctifs et vérifications)

- **Bug moteur majeur corrigé** : `M4.mul(o, a, b)` n'était pas sûr quand `o` était aussi `a` ou `b` (alias). `MeshBuilder.push` s'en servait : la transformation cumulée était corrompue, ce qui décalait/miroitait le fourgon et plaçait certains arbres hors de leurs colliders. Désormais alias-safe (matrice temporaire).
- Spawn orienté vers la route (yaw 0), fourgon détaillé (matériau PAINT), crête adoucie.
- IA : cachette = pari (la créature qui vous a vu entrer fouille la cachette et vous en éjecte), rayon de perception ajusté, anti-blocage, navigation escaliers/trappe corrigée (le bot physique termine la boucle complète).
- Identifiant d'interaction dupliqué `note_rules` (poste forestier / porte du bâtiment) renommé ; la cachette dupliquée n'était pas atteignable mais faussait les index.
- Vérifications : test audio hors-écran (18 sons nommés, aucune exception, aucun NaN, crête 0,51 avant sortie), tests unitaires 12/12, e2e navigateur 33/33 (captures `screenshots/`), erreurs console : aucune.
- Limites inchangées : mesures FPS faites sous SwiftShader (logiciel), pas de tactile ; manette ajoutée (mapping standard : sticks, A interagir, X lampe, Y pile, B soins, RB fusée, LB sprint, L3 accroupi, Start pause), vérifiée seulement avec une manette simulée, intérieurs volontairement très sombres (lampe indispensable).

## Performance — retour d'un test réel (« ça rame un peu »)
- Ajout d'une **résolution dynamique** (`Game.adaptRes`) : mesure le temps d'image par fenêtre de 1,2 s en jeu ; au-dessus de ~21 ms l'échelle de rendu baisse par pas de 0,05–0,1 (plancher 0,4, puis ombres de la lampe coupées en dernier recours), elle remonte sous ~13,5 ms jusqu'au plafond de la qualité choisie. Désactivable avec `?fixedres` (utilisé par l'e2e pour des mesures stables).
- **Budget de pixels** : rendu interne plafonné à 1,5 Mpx (2,6 Mpx en Haute) pour les écrans 2K/4K à DPR élevé.
- Culling des chunks au-delà de la distance où le brouillard masque tout.
- Mesure sous SwiftShader inchangée en ordre de grandeur (pas de GPU) : l'effet réel de ces correctifs n'est pas chiffré ; à confirmer par un nouveau test sur machine réelle.
