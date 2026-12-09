# Rapport de test et état du projet

## Résultats
| Suite | Commande | Résultat |
|---|---|---|
| Unitaire (Node 22, sans navigateur) | `npm test` | **19 / 19** |
| Navigateur (Chromium headless 158, Playwright) | `npm run test:e2e` | **144 / 144**, 0 erreur console |

Détail vérification par vérification : `docs/test-results.json` (écrit par la suite elle-même).

Répartition des 144 vérifications : démarrage et menus 15 · déplacement et commandes 14 ·
collisions 5 · objets/inventaire/ressources 13 · progression complète 55 · sauvegarde et reprise 6 ·
évacuation et victoire 13 · créature 14 · défaite/reprise/redémarrage 7 · robustesse 2.

## Comment la partie est jouée par le test
Un bot **marche réellement** : touches maintenues, collisions réelles, chemin issu du maillage de
navigation, portes ouvertes en visant + E, objets pris et commandes actionnées par le même ciblage
que le joueur, pavé numérique et console pilotés au clavier, menus cliqués. Il enchaîne route →
portail → poste de garde → conteneur → groupe (mauvaise puis bonne séquence) → site d'Achter →
badge → console → casier (mauvais code puis 1703) → escalier → couplage (mauvais puis bon) →
fusible → trappe → pylône → armoire → accord 151,30 → émission → rechargement de la page et
« Continuer » → portail nord → fusées → hélicoptère → embarquement → écran de fin.

**Ce que le test ne fait pas comme un humain — à lire avant de s'y fier :**
- La simulation est avancée en accéléré (pas fixes de 1/60 s), pas en temps réel.
- Pendant les **trajets** du parcours, la créature est **endormie** par le test. Son comportement est vérifié à part (14 vérifications + 6 tests unitaires). Une partie complète **avec la créature active n'a donc été jouée ni par le bot ni par un humain**.
- Les sections « commandes », « collisions », « créature » et « défaite » utilisent des téléportations et des états forcés pour isoler chaque règle.
- La souris est capturée différemment (`?nolock`).

## Défauts trouvés par les tests et corrigés
- Joueur classé « en sous-sol » au site d'Achter (terrain sous −2 m).
- Ciblage : la distance l'emportait sur la visée (impossible de viser la vanne à côté du starter).
- Porte impossible à cibler de près en biais (masquée par son propre battant).
- Sauvegarde réécrite juste après la victoire.
- La créature pouvait frapper à la verticale un joueur 9 m au-dessus (pylône) : la hauteur compte désormais.
- Maillage de navigation trop grossier : la créature ne pouvait pas entrer dans plusieurs pièces.
- Apparition scriptée de la route manquée en coupant le virage (zone élargie).

## Passe d'auto-critique (captures inspectées une à une)
Corrigé : lampe qui brûlait les surfaces proches (courbe d'atténuation + reflet spéculaire) ;
galeries souterraines presque illisibles (brouillard, ambiance, rouge de secours) ; intérieurs
sans échelle (soubassement peint + cimaise) ; pupitre de couplage aux repères illisibles ;
interférences qui masquaient la créature ; membres de la créature trop filiformes.
Reste perfectible : voir « Limites connues ».

## Séance de finition (objets, lampe, partie avec créature active)
- **Objets remodelés** : caisses (planches, montants, sangles acier), tente du bivouac (faîtière, rabats, tapis de sol, sac de couchage, haubans, piquets, lanterne, réchaud), sac à dos, trousse de soin, pile. Vérifiés sur les vues `vue-crates`, `vue-bivouac`, `vue-achter`.
- **Lampe torche** : la passe précédente l'avait rendue trop faible dehors (le sol du site d'Achter restait noir). Puissance relevée (1,3 → 2,0) et épaulement resserré dans le shader pour que les murs proches ne brûlent pas. Compromis assumé : un point chaud subsiste au centre du faisceau à moins d'un mètre d'une surface claire.
- **Partie complète avec la créature active** (`node tests/e2e/survival.mjs`, résultat dans `docs/survival-results.json`, `docs/audio-results.json`) : un bot qui ne lit que ce qu'un joueur perçoit (interférences du récepteur, santé, inventaire), sans téléportation ni état forcé. Dernière exécution : **victoire, 7 min 1 s de temps de jeu, 1 mort** (dans le hall, pendant le trajet vers la console), 0 blocage, 0 erreur console. Une seule partie a été jouée : ce n'est pas une mesure statistique de la difficulté. Le bot sprinte et ne lit pas les documents, d'où une durée bien inférieure aux 15–25 min visées pour un humain. Les compteurs « coups reçus / mises à couvert » du fichier sont remis à zéro au rechargement du point de contrôle et sous-estiment donc la partie.
- **Défauts du bot corrigés en route** (pas du jeu) : boucle infinie quand une fenêtre de document était ouverte, et boucle infinie en fin de chemin quand le joueur se trouvait entre 0,5 et 0,6 m de la cible. Une première exécution a tourné 30 min sans rien produire à cause de cela.

## Pistes restantes traitées
- **Rouille des tôles** : les grandes taches « camouflage » du hangar sont remplacées par des coulures plus fines et verticales (shader). Vue `vue-shed` ajoutée à la visite.
- **Portes du hangar** : angles vérifiés par le calcul et sur capture — les deux vantaux s'ouvrent vers l'extérieur, symétriques (≈ 71°). Rien à corriger.
- **Note murale** (casier de Varga) : vérifiée sur `vue-locker`, posée à plat sur la porte du casier. Rien à corriger.
- **Niveaux audio** (`node tools/audio-probe.mjs` → `docs/audio-results.json`) : mesure sur le thread audio (AudioWorklet) de la crête et du RMS de l'ambiance et des 50 sons. Constat : plusieurs impacts **saturaient** (crête ≥ 1,0 ; « crash » 1,4 ; 2,3 quand cinq sons forts se superposaient) tandis que le cri et le coup de griffe de la créature étaient enfouis dans l'ambiance (0,45 et 0,33). Corrigé : gains par son ajustés et limiteur en sortie. Après correction, crête maximale en sortie **0,91**, pire cas empilé compris ; aucun son muet. Ma première version de la sonde (analyseur interrogé depuis le thread principal) ratait les sons courts et m'avait conduit à un diagnostic inverse ; elle a été remplacée. Limite : c'est une mesure de niveau, pas une écoute — le rendu perçu (timbre, équilibre) n'a été jugé par personne.
- **Performances** : re-mesurées, voir `docs/PERFORMANCE.md`.

## Ce qui n'a PAS pu être testé
- **Le son à l'oreille.** Le test vérifie seulement que le contexte audio démarre et qu'aucune erreur n'est levée. Mixage, niveaux et qualité de la synthèse n'ont été entendus par personne.
- **Les performances sur GPU réel** (voir PERFORMANCE.md : rendu logiciel uniquement).
- **La capture de souris** (Pointer Lock) et la sensation des commandes à la main.
- **Un humain n'a pas joué.** Durée, difficulté et peur ressentie ne sont pas validées. Le bot termine en 6 min 31 s de temps de jeu en courant sans lire ; la cible de 15–25 min pour un joueur est une **estimation de conception, non mesurée**.
- Autres navigateurs (Firefox, Safari), autres systèmes, écrans tactiles.
- Le rendu en mouvement : seules des images fixes ont été inspectées.

## Fonctionnalités
**Réalisées** : monde connecté (forêt, route, station, bâtiment, sous-sol, pylône, hélisurface) ;
vue subjective, course, accroupi, souffle, lampe, collisions ; interactions, documents,
inventaire ; ressources limitées ; boucle complète avec fin ; créature procédurale animée, IA à
états fondée sur le son et la lumière ; santé, défaite, points de contrôle, sauvegarde locale ;
audio procédural avec trois volumes ; menu, réglages, instructions, HUD, objectifs, pause,
défaite, victoire, redémarrage ; trois niveaux de qualité ; option de réduction des mouvements.

**Non réalisées** : manette et tactile ; remappage des touches ; plusieurs emplacements de
sauvegarde ; niveaux de difficulté ; localisation (français uniquement) ; sous-titres réglables.

## Limites connues
- Style visuel facetté, sans textures peintes ni modèles importés : sobre, pas photoréaliste. Certains accessoires (tente, caisses) restent sommaires.
- Une seule créature, un seul parcours ; rejouabilité faible une fois les solutions connues.
- Le maillage de navigation serre les chambranles : la créature peut frôler un montant.
- Sur le pylône, lampe allumée, la créature attend dessous tant qu'elle vous voit ; il faut éteindre pour qu'elle renonce (testé).
- Clavier + souris obligatoires ; interface prévue pour ≥ 900×600.
- Sans GPU, le jeu n'est pas fluide.

## Commandes exécutées pour produire ce rapport
```
npm test
npm run test:e2e
node tools/perf.mjs
node tools/screenshots.mjs
node tests/e2e/survival.mjs 1
node tools/audio-probe.mjs
```

## Preuves
- `docs/test-results.json`, `docs/perf-results.json`, `docs/survival-results.json` (générés par les commandes ci-dessus).
- `screenshots/01…14-*.png` : pris **pendant** la partie jouée par le bot (cadrage brut du bot ; les sous-titres s'y accumulent parce que la simulation est accélérée).
- `screenshots/vue-*.jpg` : vues **mises en scène** (téléportation, état forcé) pour montrer chaque zone.
