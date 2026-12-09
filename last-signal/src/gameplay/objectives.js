// Chaîne d'objectifs. Chaque objectif est dérivé des drapeaux de progression (jamais stocké en double).
export const OBJECTIVES = [
  { id: 'cutters', text: 'Trouver de quoi couper le cadenas du portail', hint: 'Le poste forestier, à l\'ouest de la route, a un abri à outils.', done: (s) => s.flags.boltCut || s.inv.has('cutters') },
  { id: 'gate', text: 'Ouvrir le portail de la station', hint: 'Le portail est au nord de la route. Maintenez E sur le cadenas.', done: (s) => s.flags.boltCut },
  { id: 'fuel', text: 'Trouver du carburant pour le groupe électrogène', hint: 'L\'atelier-garage, à l\'ouest de l\'enceinte.', done: (s) => s.flags.genOn || s.inv.has('fuel') },
  { id: 'gen', text: 'Démarrer le groupe électrogène', hint: 'Le local technique à l\'est de l\'enceinte. Le bruit portera très loin.', done: (s) => s.flags.genOn },
  { id: 'door', text: 'Entrer dans le bâtiment technique', hint: 'Le code est quelque part dans le journal du garde-forestier (date de l\'incident).', done: (s) => s.flags.keypadOpen },
  { id: 'term', text: 'Consulter le terminal de la salle de contrôle', hint: 'Salle de contrôle, au fond du couloir à gauche.', done: (s) => s.flags.termRead },
  { id: 'down', text: 'Descendre dans le sous-sol technique', hint: 'La trappe du local technique est maintenant alimentée.', done: (s) => s.flags.underground },
  { id: 'breaker', text: 'Rétablir le disjoncteur de la chambre forte', hint: 'Armoire électrique du couloir souterrain.', done: (s) => s.flags.breakerSolved },
  { id: 'fuse', text: 'Récupérer le fusible dans la chambre de résonance', hint: 'Au-delà de la chambre forte. Un conduit bas n\'est franchissable qu\'accroupi.', done: (s) => s.flags.fuseTaken },
  { id: 'amp', text: 'Installer le fusible dans l\'amplificateur', hint: 'Salle serveur du bâtiment technique.', done: (s) => s.flags.ampInstalled },
  { id: 'tune', text: 'Régler le récepteur sur la fréquence de la balise', hint: 'La plaque au pied de la tour donne la fréquence.', done: (s) => s.flags.tuned },
  { id: 'send', text: 'Émettre le signal depuis le terminal', hint: 'Le terminal de la salle de contrôle. Ça fera du bruit.', done: (s) => s.flags.transmitted },
  { id: 'lz', text: 'Rejoindre la zone d\'évacuation', hint: 'À l\'est — par la route de service ou le sentier nord (certains passages se font accroupi).', done: (s) => s.flags.reachedLZ },
  { id: 'beacon', text: 'Allumer la balise d\'extraction', hint: 'La console au centre de la zone d\'évacuation.', done: (s) => s.flags.beaconOn },
  { id: 'heli', text: 'Tenir jusqu\'à l\'arrivée de l\'hélicoptère', hint: 'Restez dans la lumière de la zone et faites le moins de bruit possible.', done: (s) => s.flags.victory },
];
export function currentObjective(s) { for (const o of OBJECTIVES) if (!o.done(s)) return o; return null; }
export function progress(s) { let n = 0; for (const o of OBJECTIVES) if (o.done(s)) n++; return { done: n, total: OBJECTIVES.length }; }
