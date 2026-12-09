# THE LAST SIGNAL : document de design

## Intention

Une peur faite d'**écoute** plutôt que de sursauts. Le joueur n'est pas un combattant. C'est un technicien qui doit faire du bruit pour réparer (générateur, disjoncteurs, émission) dans un lieu où le bruit attire le danger. La tension naît de cette contradiction, et le jeu la fait monter étape par étape.

Principes retenus :
- **La menace est lisible.** Le jeu donne des signaux qui permettent d'anticiper : clics d'écholocalisation spatialisés, grillons qui se taisent, jauge de bruit au HUD, crâne qui se déploie quand la créature écoute.
- **Pas de jumpscare répétitif.** Il y a une seule apparition scriptée, l'observation sur la route, qui montre la créature à distance avant de la rendre dangereuse. Tout le reste est systémique.
- **Histoire racontée par l'environnement.** Elle passe par onze documents (ordre de mission, journaux de terrain, mémo de sécurité, étiquette de maintenance, notes, procédure, dernier message), les messages radio du dispatch et la mise en scène des lieux : van accidenté, campement abandonné, nid au sous-sol.
- **Le joueur doit toujours savoir quoi faire.** Un objectif et un indice sont toujours affichés, avec des sous-tâches cochées pendant les réparations et un journal relisible.

Références étudiées pour leurs **principes** seulement, sans reprise de contenu :
- les articles publics de conception sur l'IA d'*Alien: Isolation* : directeur de menace, deux « cerveaux », règles de perception partagées et lisibles ;
- la grammaire de la vulnérabilité d'*Amnesia* : se cacher, briser la ligne de vue ;
- la lecture de la lumière comme ressource et comme risque.

La créature, le monde, les textes et les sons sont originaux.

## Monde (environ 300 × 425 m, connexe)

```
            [Plateau / héliport]  ← sentier de la crête
                     │
  [Sous-sol B2] ─ sortie de service ─ [Porte NE]
        │                               │
  [Escalier] ── [Bâtiment technique] ── [Enceinte de la station]
                                         │  (portail coincé, brèche Est)
            [Campement] ─ panneau ─ [Route forestière]
                                         │
                       [Van accidenté] ─ [Arbre tombé]
                                         │
                                   [Camion en panne]  ← départ
```

| Zone | Rôle | Ambiance |
|---|---|---|
| Route forestière | Tutoriel diffus : marcher, s'accroupir sous l'arbre tombé, lampe | Brouillard, pins, poteaux électriques qui guident vers la lumière rouge du mât |
| Campement et mirador | Exploration optionnelle : jerrican, bouteilles, documents | Silence, tente renversée |
| Enceinte | Premier hub : brèche, levier, générateur, conteneur, guérite | Projecteurs morts, clôture, antenne parabolique |
| Bâtiment technique | Lobby, dortoir, bureau, salle radio, salle de contrôle, cage d'escalier | Néons, carrelage, portes verrouillées |
| Sous-sol B2 | Couloirs, nid de la créature, salle du relais, stockage, sortie de service | Éclairage de secours rouge, gouttes, grondement |
| Crête et héliport | Final : balise, survie, embarquement | Vent, hélicoptère, projecteur |

Le monde est **logiquement connecté** : la route mène au portail, le portail à l'enceinte, l'escalier du bâtiment au sous-sol, et la sortie de service du sous-sol à la porte nord-est puis à la crête. Aucun téléport n'est utilisé.

## Progression (13 étapes, 15 à 25 min)

1. **Équipement** : lampe dans le camion.
2. **Route** : observation de la créature, puis radio du dispatch.
3. **Entrer dans l'enceinte** : portail coincé, chercher le long de la clôture (brèche), puis levier de l'intérieur.
4. **Courant** : fusible et carburant (sous-tâches), puis trois tirages du lanceur. Le générateur est **bruyant** : la créature arrive en enquête.
5. **Porte du bâtiment** : digicode, dont le code se déduit d'un document.
6. **Console** : diagnostic, deux réparations.
7. **Réparations**, dans n'importe quel ordre :
   - *Relais B2* : clé du bureau, badge, escalier, procédure, puis disjoncteurs dans l'ordre et MASTER. Une erreur déclenche une alarme et un leurre puissant.
   - *Mât* : cadran radio avec oscilloscope. Le bruit devient porteuse propre à l'alignement.
8. **Transmettre** : 24 s d'émission audible de loin. Il faut tenir.
9. **Évacuation** : porte nord-est puis sentier.
10. **Balise.**
11. **Survivre** 85 s : la créature chasse activement, il faut bouger et se cacher.
12. **Embarquer.**
13. **Victoire**, avec statistiques : temps, morts, documents, poursuites.

## Puzzles

Ils sont **diégétiques et cohérents avec le métier** de technicien :

| Puzzle | Mécanique | Indice |
|---|---|---|
| Brèche et levier | Observation, maintien de E | Indice de l'objectif, clôture endommagée visible |
| Générateur | Collecte de deux composants, plusieurs actions | Étiquette de maintenance GEN-2 |
| Digicode | Déduction | Documents de l'équipe |
| Clé, puis badge | Chaînage d'accès | Notes de Tom et de Hale |
| Disjoncteurs | Ordre précis, erreur punie par du bruit | Procédure affichée dans la salle du relais |
| Cadran du mât | Réglage fin, feedback visuel et sonore | Lecture du signal en direct |

## Créature

**Le « Listener »** est une silhouette longiligne, pâle et trop haute (environ 2,4 m), avec des membres trop longs. Sa tête porte un **éventail** de lamelles qui se déploie quand elle écoute, comme une oreille-radar. Un **noyau** luit faiblement dans sa poitrine. Elle émet des clics d'écholocalisation, rapides en poursuite et lents en patrouille. Le rapport à la station est thématique : c'est un récepteur vivant, attiré par les signaux.

**Règles exploitables**, annoncées dans l'aide et dans les documents :
- elle écoute plus qu'elle ne regarde ; le sprint s'entend à 19 m, la marche à 8 m, l'accroupi à 2,5 m ;
- la lampe vous trahit : portée de vue de 11 m dans le noir, jusqu'à 24 m lampe allumée ;
- les grillons s'arrêtent quand elle est proche ;
- briser la ligne de vue, puis se taire : elle cherche où elle vous a vu, puis abandonne ;
- les casiers protègent, sauf si elle vous a vu y entrer ;
- le verre porte : une bouteille la détourne, un coup direct la sonne ;
- elle n'ouvre pas les portes verrouillées.

**Identité sonore** : clics secs, pas lourds à deux temps, grognement grave, cri modulé, souffle d'attaque. Chaque son est synthétisé et spatialisé en HRTF.

## Systèmes de survie

- **Santé** : 100. Les coups de la créature font 30 à 55 selon la difficulté. Une régénération lente remonte jusqu'à un plafond, sauf en difficulté *hard*. Les bandages soignent (H).
- **Endurance** : le sprint la consomme. À zéro, le joueur s'essouffle jusqu'à récupération partielle.
- **Batterie de la lampe** : elle se vide et clignote sous 15 %. Une pile de rechange se met avec R.
- **Inventaire** : piles, bandages, bouteilles, jerrican, fusible, clé, badge. Les documents sont rangés dans le journal.
- **Bruit** : jauge au HUD en temps réel. Elle est alimentée par les pas, la surface, le sprint, les actions et les objets.
- **Défaite** : écran « SIGNAL LOST », retry au dernier checkpoint.
- **Sauvegarde** : checkpoints automatiques et *Continue* au menu.

## Direction artistique

- **Palette** : bleu nuit et gris minéral dehors, ambre des lampes, vert phosphore des écrans, rouge de secours au sous-sol. La lumière chaude de la lampe est la seule source « rassurante ».
- **Lumière** : lune basse filtrée par le brouillard, faisceau volumétrique de la lampe avec poussières, néons qui grésillent, glows des ampoules.
- **Matériaux** :
  - béton taché ;
  - métal peint écaillé avec de petits éclats et un halo de rouille ;
  - acier patiné qui coule vers le bas ;
  - asphalte usé aux fissures rares ;
  - écorce, aiguilles, mousse.
- **Interface** : éditoriale et discrète. Typographie fine, mono pour les données, filets, aucun cadre criard. Le HUD est réduit à l'essentiel : objectif, trois jauges, ressources.
- **Post-process** : grain, vignette, ACES, aberration qui monte avec la peur, parasites « signal » quand la créature est proche.

## Accessibilité et confort

- Option **réduction des mouvements** : pas de head-bob, de balancement de lampe ni de secousses. Activée d'office au premier lancement si le système demande de réduire les animations.
- Sensibilité, inversion Y, champ de vision, luminosité.
- Accroupi en bascule.
- Sous-titres de toutes les répliques radio, et sous-titres de bruitages pour la créature (cri, cliquetis, coups dans une porte) avec leur direction approximative : devant, à gauche, à droite, derrière. Ils sont limités à un toutes les 8 s par type et ne recouvrent jamais la radio.
- Touches physiques (AZERTY compatible) et libellés réels affichés.
- Navigation clavier complète des menus, avec focus visible.
- Pause automatique si l'onglet est masqué ou si le pointeur est libéré.
