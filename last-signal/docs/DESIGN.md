# THE LAST SIGNAL — Conception (concise)

## Principes de survival horror retenus (extraits, aucune source protégée copiée)
- **Tension = anticipation + incertitude** : la menace est souvent *indiquée* (clics, statique radio, silence soudain) avant d'être *vue*.
- **Vulnérabilité** : aucune arme. Outils = silence, diversion (fusées), lumière brève, cachettes, portes.
- **Ressources rares** : batteries, trousses de soins, fusées. Chacune force un arbitrage (lampe éteinte vs visibilité).
- **Rythme** : alternance zones de respiration (cabane, bureau éclairé) / zones de pression (forêt, souterrain, finale).
- **IA lisible et équitable** : la créature « voit par le bruit ». Règles apprenables → comportement exploitable.
- **Narration environnementale** : 14 documents, panneaux, traces, mise en scène des lieux. Pas de cinématique.
- **Game feel** : inertie, bob/sway réductible, endurance, bruits de pas dépendant de la surface.

## Identité
- Direction artistique : **nuit froide**, bleu-minéral (lune) vs **tungstène chaud** (lampe/ampoules) vs **rouge signal** (balise). Forêt de conifères, béton brut, métal rouillé.
- Créature : **l'Écouteur** — aveugle, silhouette longue, oreilles-paraboles membraneuses, bras trop longs, mâchoire verticale. Chasse à l'ouïe, craint la lumière directe prolongée.

## Boucle de jeu (15–25 min)
Route → Cabane (cisaille + code) → Portail → Carburant → Groupe électrogène (bruyant) → Bâtiment technique (digicode) → Terminal → Sous-sol (disjoncteurs) → Fusible dans la chambre de résonance → Remonter → Amplificateur → Accorder 140,7 MHz → Émettre → Zone d'évacuation → Balise → Hélicoptère.

## Règles de la créature (pour le joueur)
1. Elle entend : course >> marche >> accroupi. Les portes fermées étouffent.
2. Ses **clics** cessent quand elle *écoute* : le silence est un avertissement.
3. Statique de la radio proportionnelle à la proximité.
4. Lumière directe >1 s : elle recule (cooldown) — coûte de la batterie.
5. Une fusée jetée l'attire à l'impact.
6. Les conduits bas (accroupi) lui sont inaccessibles.

## Budget de performance (cibles, à vérifier par mesure)
- ≤ 14 draw calls monde (chunks) + ~30 dynamiques ; ≤ 250k triangles scène totale ; 1 passe d'ombre (lampe) 1024² ; 8 lumières ponctuelles ; facteur de rendu réglable.
- Aucune allocation par frame dans les chemins chauds de gameplay.

## Critères de réussite
Partie complète jouable de bout en bout, 0 erreur console bloquante, tests unitaires + e2e verts, captures réelles inspectées, mesures de perf honnêtes.
