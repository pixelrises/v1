# THE LAST SIGNAL

Survival horror à la première personne, en 3D, jouable dans le navigateur. Durée visée : 15–25 minutes, un joueur.

> Un technicien de maintenance est envoyé à la station de transmission isolée de Kestrel Ridge après la disparition de l'équipe. Il doit réparer les installations, rétablir les communications et s'enfuir, pendant que quelque chose écoute dans la forêt.

- Moteur WebGL2 écrit pour le projet, **zéro dépendance** à l'exécution, modules ES natifs, aucune étape de build.
- Monde, textures, créature, sons et musique **entièrement procéduraux** : aucun asset binaire.
- Interface en anglais (choix de direction artistique) ; documentation en français.

## Lancer le jeu

Prérequis : Node.js ≥ 18 (pour le petit serveur statique) et un navigateur récent avec WebGL2 (Chrome, Edge, Firefox, Safari 15+ ; seul Chromium a été testé).

```bash
cd the-last-signal
npm start            # http://localhost:5173
```

N'importe quel serveur statique convient aussi (`python3 -m http.server`). Ouvrir `index.html` en `file://` ne fonctionne pas : les modules ES l'interdisent.

Cliquez sur **New game**. Le pointeur est capturé ; `Esc` met en pause.

## Commandes

Les touches sont physiques (`KeyboardEvent.code`). Sur un clavier AZERTY, ZQSD marchent donc d'office, et l'aide affiche les libellés réels du clavier.

| Action | Touche |
|---|---|
| Se déplacer | W A S D / flèches (ZQSD en AZERTY) |
| Regarder | Souris |
| Sprinter (endurance, très bruyant) | Shift |
| S'accroupir (silencieux, moins visible) | Ctrl / C (bascule possible dans les réglages) |
| Interagir / ramasser / maintenir | E |
| Lampe torche | F |
| Changer la pile | R |
| Bandage | H |
| Lancer une bouteille | G |
| Journal (objectifs, inventaire, documents) | Tab / J |
| Pause | Esc / P |

Réglages persistants (`localStorage`) :
- sensibilité, inversion de l'axe Y, champ de vision ;
- **réduction des mouvements de caméra** (supprime le head-bob, le balancement de la lampe et les secousses) ;
- accroupi en bascule ;
- volumes général, musique, effets et ambiance ;
- qualité graphique (low, medium, high) et luminosité ;
- sous-titres (radio, plus bruits de la créature avec leur direction : « [A shriek — behind you] ») et difficulté.

## Commandes de développement

```bash
npm test             # tests unitaires Node (maths, collisions, A*, inventaire, sauvegarde, réglages)
npm run test:e2e     # 19 scénarios (dont un soak IA de 180 s) dans un vrai Chromium (Playwright) + captures dans docs/screenshots/
npm run perf         # mesure des temps de frame par preset et par zone → docs/perf-results.json
```

Les tests navigateur utilisent le Playwright préinstallé globalement, sans dépendance ajoutée au projet. `?test=1` dans l'URL expose un hook de test `window.__TLS`, et `?debug` fait de même.

## Documentation

- [docs/DESIGN.md](docs/DESIGN.md) : intention, monde, progression, puzzles, créature, audio, direction artistique.
- [docs/TECHNICAL.md](docs/TECHNICAL.md) : architecture, moteur, IA, sauvegarde, hook de test.
- [docs/REPORT.md](docs/REPORT.md) : tests, captures, performance mesurée, auto-critique, limites, fait et non fait, preuves.

## Solution (spoilers)

<details><summary>Afficher la progression complète</summary>

1. **Camion** : prendre la lampe dans la boîte à gants et lire l'ordre de mission.
2. **Route vers le nord** : observation scriptée de la créature sur la route ; un arbre tombé se passe accroupi.
3. **Portail coincé** : la brèche de la clôture est à l'est ; le levier du portail s'ouvre de l'intérieur (maintenir E).
4. **Courant** :
   - le fusible est sur l'étagère du conteneur ;
   - le jerrican est au campement abandonné, à l'ouest de la route (panneau « camp ») ;
   - remplir le générateur, puis tirer trois fois le lanceur ;
   - le bruit attire la créature.
5. **Digicode** : le code se trouve dans les documents de l'équipe.
6. **Console uplink** : elle donne deux réparations à faire.
   - **Relais B2** :
     - la clé du bureau est sur la couchette du dortoir, à côté de la note de Tom ;
     - le badge est sur le bureau, à côté de la note de Hale ;
     - prendre l'escalier jusqu'au sous-sol ;
     - fermer les disjoncteurs dans l'ordre de la procédure affichée au mur (un mauvais ordre déclenche une alarme qui attire la créature) ;
     - abaisser le MASTER.
   - **Mât** : tourner le cadran jusqu'au pic du signal, puis verrouiller avec E.
7. **Transmission** : tenir 24 s pendant que la console émet, ce qui est bruyant.
8. **Évacuation** : passer la porte nord-est, puis le sentier de la crête. Allumer la balise et survivre 85 s jusqu'à l'atterrissage, puis embarquer.

</details>
