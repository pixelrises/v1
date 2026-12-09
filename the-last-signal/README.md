# THE LAST SIGNAL

Survival horror 3D à la première personne, jouable dans le navigateur. Solo, une partie complète
(menu → fin). Moteur WebGL2 écrit pour ce projet : **aucune dépendance**, aucun build, aucun asset
externe (géométrie, textures, créature et son sont procéduraux).

> Six jours sans nouvelles de la station relais HALDEN-7. Un camion, une lampe, une route qui
> monte. Là-haut, quelque chose écoute.

![Portail de la station](screenshots/vue-gate.jpg)

## Lancer le jeu

Prérequis : Node.js ≥ 18 (testé avec v22) et un navigateur avec WebGL2.

```bash
npm start            # sert le dossier sur http://localhost:5173
# ou : node tools/serve.mjs 8080
```

Ouvrir l'adresse, **Nouvelle partie**, cliquer pour capturer la souris. Casque recommandé.
`?nolock` dans l'URL désactive la capture de souris (utilisé par les tests ; on tourne alors la vue en glissant).

## Commandes

| Action | Touche |
|---|---|
| Se déplacer | Z Q S D / W A S D / flèches |
| Regarder | Souris |
| Courir (consomme le souffle, bruyant) | Maj |
| S'accroupir (lent, presque silencieux) | C |
| Lampe | F |
| Interagir / prendre / lire | E |
| Lancer un leurre radio | G |
| Changer la pile | R |
| Trousse de soins | H |
| Sac et journal | Tab |
| Pause | Échap |

Réglages : sensibilité, inversion Y, champ de vision, luminosité, réduction des mouvements,
trois volumes (général, ambiance, effets), qualité graphique (basse / moyenne / haute).

## Règles de la créature (exploitables)

- Elle **entend** avant de voir : courir porte loin, marcher peu, s'accroupir presque pas.
- Elle voit une **lampe allumée** à ~24 m, un corps dans le noir à ~7 m, accroupi à ~4 m ; jamais dans son dos ni à travers un mur.
- Elle va vers la **dernière position perçue**, pas vers vous : rompez la ligne de vue, éteignez, changez de direction.
- Un **leurre radio** l'attire et l'occupe quelques secondes ; elle le détruit.
- Elle enfonce les portes fermées (bruit, délai) ; elle **ne grimpe pas aux échelles**.
- Le groupe électrogène couvre vos pas à proximité. Le récepteur (en bas à droite) grésille quand elle approche.
- Après un coup (40 points) elle marque un temps : c'est la fenêtre pour fuir.

## Tests

```bash
npm test             # 19 tests unitaires Node (règles, collisions, navigation, IA) — sans navigateur
npm run test:e2e     # 144 vérifications dans Chromium headless : la partie entière jouée par un bot
node tests/e2e/survival.mjs   # partie complète avec la créature active (bot limité aux informations du joueur)
node tools/perf.mjs  # mesure des images/seconde → docs/perf-results.json
node tools/screenshots.mjs   # captures cadrées → screenshots/vue-*.jpg
```

Les tests navigateur utilisent le Playwright + Chromium déjà présents dans l'environnement (rien n'est téléchargé).

## Documentation

- [docs/DESIGN.md](docs/DESIGN.md) — intention, boucle de jeu, déroulé, direction artistique et sonore
- [docs/TECH.md](docs/TECH.md) — architecture du code
- [docs/TEST_REPORT.md](docs/TEST_REPORT.md) — ce qui a été testé, comment, résultats, **ce qui n'a pas pu l'être**, limites connues
- [docs/PERFORMANCE.md](docs/PERFORMANCE.md) — mesures et optimisations
