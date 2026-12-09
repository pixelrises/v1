# Conception

## Intention
Un survival horror d'écoute. Le joueur est un technicien venu seul rétablir une station relais
muette. La menace, « l'Écouteur », perçoit d'abord le **son**, ensuite la **lumière** : chaque
confort du joueur (courir, s'éclairer) est exactement ce qui le trahit.

## Boucle de jeu
explorer → lire les indices → comprendre l'objectif → trouver les ressources → réparer →
éviter la créature → ouvrir la zone suivante → rétablir la liaison → évacuer.

## Déroulé (une partie)
1. **Route forestière** — camion en panne, arbre couché, première silhouette au loin (scriptée, inoffensive).
2. **Portail et poste de garde** — la main courante explique : plus de courant, bâtiment verrouillé par badge.
3. **Courant** — jerrycan dans le conteneur C-2 ; groupe électrogène : réservoir, vanne, starter, contact, lanceur (dans le mauvais ordre le moteur se noie, bruyamment). Le courant réveille la créature.
4. **Badge** — par la brèche de la clôture est, piste jusqu'à l'arbre aux câbles : le badge de Noor Achter.
5. **Bâtiment technique** — la console diagnostique trois fusibles de relais manquants.
6. **Trois fusibles** — casier de Varga (code déductible de deux documents), galerie −1 (recoupler la ligne : L1>B, L2>C, L3>A, schéma gravé au mur), plateforme du pylône (échelle).
7. **Émission** — poser les fusibles, accorder l'émetteur sur 151,30 MHz, émettre. La créature devient agressive.
8. **Évacuation** — portail nord, hélisurface, fusées de balisage (qui l'attirent), hélicoptère, embarquement.

Chemins alternatifs : trappe ouest (galerie ↔ cour, verrou intérieur), brèche est, sortie de secours du bâtiment (s'ouvre de l'intérieur), escalier ou échelle pour le sous-sol.

Systèmes : santé (3 coups), souffle, pile de lampe, inventaire à capacité limitée (piles, trousses, leurres), bruit affiché au HUD, 13 documents, point de contrôle automatique à chaque objectif (jamais pendant une poursuite), défaite → reprise au point de contrôle.

## Direction artistique
Nuit bleu-pétrole, brouillard dense, géométrie facettée volontairement sobre. Trois sources seulement portent la couleur : le **sodium ambré** du site alimenté, le **rouge de secours**, le **vert des écrans**. La lampe torche (ombres portées, diffusion dans le brouillard) est l'outil de lecture principal — et le risque principal. Interface : encre chaude sur noir, capitales espacées, un seul accent ambre, rouge réservé au danger. Polices système uniquement.

## La créature
Haute, décharnée, digitigrade. Pas de visage : une **parabole d'os** tournée vers ce qu'elle écoute, des antennes Yagi poussées dans le dos, des braises le long des tiges — ambre au calme, rouge en chasse. Modèle et animation procéduraux (poses par état, marche liée à la vitesse réelle). À son approche l'image se dégrade comme un signal perdu.

## Son
Tout est synthétisé (Web Audio) : vent, forêt, bourdon électrique, gouttes, pas selon la surface, groupe électrogène, voix radio brouillées, et la signature de la créature (cliquetis d'écholocalisation, crissement d'alerte). Le récepteur est un instrument de jeu : il renseigne la distance.
