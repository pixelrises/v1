# THE LAST SIGNAL

Jeu d'horreur de survie à la première personne, jouable dans le navigateur (≈ 15–25 min). Moteur WebGL2 écrit à la main : **aucune dépendance d'exécution**, modules ES natifs, pas d'étape de build. Tout (monde, créature, textures, sons) est procédural — aucun asset externe.

**Scénario** : la station de relais KESTREL-9 ne répond plus. Vous devez rétablir le courant, descendre dans le sous-sol technique, réparer l'émetteur, envoyer le signal, puis rejoindre la zone d'évacuation — sans attirer *L'Écouteur*, une créature aveugle qui chasse au bruit.

## Lancer
```bash
cd last-signal
npx http-server -p 8765 -c-1 -s .      # ou : python3 -m http.server 8765
# ouvrir http://localhost:8765/   (Chrome/Edge/Firefox récents avec WebGL2)
```
Un serveur HTTP est nécessaire (modules ES) ; `file://` ne fonctionne pas. `?debug` expose `window.__game` (utilisé par les tests).

## Contrôles
ZQSD/WASD/flèches (touches physiques, compatible AZERTY) · Maj sprint · Ctrl/C accroupi · E interagir (maintenir pour les actions longues) · F lampe · B pile · H soin · G fusée · Tab/I inventaire & journal · Échap pause · F3 compteur de performance. Souris pour regarder (verrouillage du pointeur ; pause automatique si perdu).
Manette (mapping standard, détectée automatiquement) : stick gauche déplacer · stick droit regarder · A interagir · X lampe · Y pile · B soin · RB fusée · LB/LT sprint · L3 accroupi · Start pause.

## Boucle de jeu
Cisaille (abri à outils du poste forestier) → couper le cadenas du portail → bidon de carburant (garage) → démarrer le groupe (très bruyant) → code du clavier (indice dans le journal du garde : *19 mars* → `0319`) → terminal → trappe vers le sous-sol → disjoncteurs (5 interrupteurs, puzzle logique) → fusible dans la chambre de résonance → installer l'amplificateur → régler 140,7 MHz (plaque sur la tour) → émettre (38 s, très bruyant) → zone d'évacuation → allumer la balise → tenir 60 s → hélicoptère.

Ressources limitées : piles (4 max), trousses (2), fusées (3). Pas de régénération de santé. Points de contrôle automatiques aux étapes clés (`localStorage`), **Continuer** dans le menu.

## Tests
```bash
node --test tests/unit/sim.test.mjs            # 11 tests unitaires (Node, sans DOM)
npx http-server -p 8765 -c-1 -s . &   # puis :
NODE_PATH=$(npm root -g) node tests/e2e/run.cjs   # e2e Chromium réel (Playwright requis, non inclus)
```
Résultats : `docs/e2e-results.json`, `docs/perf.json`, captures dans `screenshots/`.

Documentation : `docs/DESIGN.md` (conception), `docs/ARCHITECTURE.md`, `docs/REPORT.md` (rapport de livraison, mesures, limites).
