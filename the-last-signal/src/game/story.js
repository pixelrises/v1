// All narrative text. The story is told by what the team left behind.
export const NOTES = {
  n_road: { title: 'Feuille arrachée d\'un carnet', from: 'Sans signature — écriture pressée', body: [
    'Si tu lis ça, tu es venu par la route. Moi je n\'ai pas pu la reprendre.',
    'Elle n\'a pas d\'yeux. Elle ENTEND. Les pas, les moteurs, les portes. Et elle voit la lumière — rien d\'autre.',
    'Marche. Ne cours que si tu n\'as plus le choix. Accroupi, tu n\'existes presque pas.',
    'Les petits postes de poche : allume-en un, jette-le loin. Elle ira le chercher avant toi.' ] },
  n_guard: { title: 'Main courante — poste de garde', from: 'HALDEN-7 · registre des passages', body: [
    'J-6, 21 h 40 — Varga ordonne l\'arrêt de l\'émetteur. « On ne lui répond plus. »',
    'J-5, 03 h 10 — Groupe électrogène à sec. Reste du gazole dans le conteneur C-2, côté ouest. Personne ne veut traverser la cour.',
    'J-5, 06 h 00 — Sans courant, le lecteur de badge du bâtiment technique est mort. De toute façon le badge de service est avec Noor.',
    'J-4, 17 h 25 — Noor Achter quitte le site par la brèche de la clôture est. Elle suit les piquets orange. Elle dit qu\'elle ramènera du monde.',
    'J-4, 17 h 31 — On l\'a entendue courir. Puis on n\'a plus rien entendu.' ] },
  n_gen: { title: 'Fiche d\'entretien — groupe électrogène', from: 'T. Reyl', body: [
    'Démarrage à froid, DANS L\'ORDRE du panneau :',
    '1 — ouvrir la vanne carburant (volant rouge). 2 — tirer le starter. 3 — contact. 4 — lanceur.',
    'Sans starter, le moteur se noie : il tousse, il cale, et tout le massif t\'a entendu pour rien.',
    'Une fois lancé, il s\'entend jusqu\'à la route. Ne reste pas à côté.' ] },
  n_decoy: { title: 'Mémo scotché sur une caisse', from: 'T. Reyl', body: [
    'Ce qui émet l\'attire plus que ce qui bouge. J\'ai testé avec un poste de poche : elle a traversé toute la cour pour lui.',
    'Trente secondes de répit par poste, pas plus. Après elle le casse, et elle cherche qui l\'a lancé.',
    'J\'en ai laissé partout où on passe. Prenez-les.' ] },
  n_suv: { title: 'Écrit au doigt sur le pare-brise', from: '', body: [ 'ÉTEINS TA LAMPE', 'NE COURS PAS', 'ELLE EST DÉJÀ DANS LA COUR' ] },
  n_achter: { title: 'Dernière page du carnet de Noor', from: 'N. Achter', body: [
    'Je n\'irai pas plus loin. Elle a planté ses tiges tout autour de l\'arbre et elle y accroche ce qu\'elle nous prend. Les postes grésillent encore. Je crois qu\'elle les écoute comme on écoute des coquillages.',
    'Le badge est dans ma veste. Je la laisse ici, bien en vue.',
    'Ilse avait raison : ce n\'est pas nous qu\'elle veut. C\'est ce qu\'on envoie. Tant que l\'antenne se tait, elle tourne en rond.',
    'Si quelqu\'un rallume l\'émetteur, qu\'il soit prêt à courir.' ] },
  n_board: { title: 'Carte d\'anniversaire, jamais signée', from: 'Salle de repos', body: [
    '« Pour Tomas — 17 mars. Encore un an de nuits blanches dans la galerie ! »',
    'Deux signatures seulement. La troisième case est vide.',
    'Au dos, au crayon : « Ilse, arrête de mettre ma date de naissance comme code partout. — T. »' ] },
  n_locker: { title: 'Étiquette sur le casier', from: 'I. Varga', body: [ 'Fusible n° 1 du relais — sous clé.', 'Le code, Tomas le connaît mieux que personne : c\'est son jour à lui.' ] },
  n_varga_ctrl: { title: 'Journal de station', from: 'Ilse Varga, cheffe de station', body: [
    'J\'ai retiré les trois fusibles du relais. Sans eux, l\'émetteur ne peut plus rien envoyer, même par accident.',
    'Le premier est dans mon casier, au vestiaire. Le deuxième est descendu avec Tomas dans la galerie — il a aussi ouvert le couplage de la ligne principale, il faudra le refermer. Le troisième, je le garde sur moi. Je monte au pylône couper l\'arrivée d\'antenne.',
    'Si un jour il faut vraiment appeler : canal de secours, 151,30 MHz. Rien d\'autre. Elle répond sur tout le reste.',
    'Celui qui émettra aura quelques minutes. Le portail nord se déverrouille avec l\'émetteur. L\'hélisurface est au bout du sentier.' ] },
  n_server: { title: 'Sortie d\'imprimante — analyse du signal', from: 'Baie 3', body: [
    'Source : aucune. Corrélation avec NOS PROPRES émissions : 0,998.',
    'Délai : négatif. L\'écho arrive AVANT l\'émission. −4,21 s, puis −9,80 s, puis des heures.',
    'Annotation manuscrite : « Elle n\'imite pas. Elle nous rend ce qu\'on n\'a pas encore dit. »',
    'Dernière ligne décodée, voix inconnue : « …ici relais Halden… ne venez pas par la r— »' ] },
  n_reyl: { title: 'Carnet de Tomas', from: 'T. Reyl — galerie technique', body: [
    'J\'ai ouvert le couplage. Pour le refermer : L1 sur B, L2 sur C, L3 sur A, PUIS le levier. Dans un autre ordre le disjoncteur saute et ça s\'entend de là-haut.',
    'Ce que j\'ai appris en restant ici : elle ne sait pas monter aux échelles. L\'escalier, oui. L\'échelle du puits ouest, non. J\'ai laissé la trappe verrouillée de l\'intérieur — tire le verrou avant de grimper.',
    'Elle entend l\'eau. Le tronçon inondé est le plus court et le plus bruyant.',
    'Je n\'ai plus de piles. Je vais essayer par l\'escalier pendant qu\'elle est dehors.' ] },
  n_varga_top: { title: 'Bloc-notes, coincé sous une botte', from: 'I. Varga — plateforme du pylône', body: [
    'J\'ai coupé l\'arrivée. D\'ici on voit toute la cour. Elle est en bas, elle ne monte pas. Elle attend.',
    'Elle n\'attend pas que je descende. Elle attend que quelqu\'un parle.',
    'Le fusible est dans la poche du harnais. À celui qui le prendra : tu vas émettre, je le sais, je l\'ai déjà entendu. C\'était ta voix dans l\'écho.',
    'Alors fais-le bien. Dis-leur de ne pas venir par la route.' ] },
  n_pad: { title: 'Consigne d\'hélisurface H7', from: 'Affichée sur le coffre', body: [
    'Aucun appareil ne se pose sans balisage au sol. Fusées dans le coffre rouge.',
    'Planter les fusées AU CENTRE du H, à l\'approche de l\'appareil — pas avant : elles brûlent quatre minutes.',
    'Elles se voient et s\'entendent de très loin.' ] },
};
export const NOTE_COUNT = Object.keys(NOTES).length;

export const RADIO = {
  intro: ['RÉCEPTEUR', '« …ici relais Halden… équipe… ne venez pas par la r— » Le reste se perd dans le souffle. La voix a quelque chose de familier.'],
  gate: ['RÉCEPTEUR', 'Plus de porteuse. La station ne dit plus rien depuis six jours.'],
  sighting: ['RÉCEPTEUR', 'Le souffle monte d\'un coup. Quelque chose traverse la route, plus haut.'],
  power: ['RÉCEPTEUR', 'Le groupe couvre tout. Puis, dessous, des cliquetis qui se rapprochent. Ne restez pas ici.'],
  achter: ['RÉCEPTEUR', 'Tous les postes de l\'arbre grésillent en même temps.'],
  line: ['RÉCEPTEUR', 'La ligne est sous tension. Là-haut, quelque chose vient de s\'arrêter de marcher.'],
  fuses: ['RÉCEPTEUR', 'Porteuse rétablie. Le relais est armé : il ne reste qu\'à émettre, depuis la salle de contrôle.'],
  tx: ['SECOURS MONTAGNE', '« Halden-7, on vous reçoit. Hélico en route, deux minutes trente. Balisez la zone, on ne se pose pas à l\'aveugle. »'],
  txSelf: ['VOTRE VOIX', '« Ici relais Halden-7. Équipe disparue. Demande évacuation immédiate. Ne venez pas par la route. » — Vous connaissez cette phrase. Vous l\'avez entendue en arrivant.'],
  heliNear: ['SECOURS MONTAGNE', '« On est sur zone. On ne voit rien. Balisez ! »'],
  heliDown: ['SECOURS MONTAGNE', '« Visuel sur les fusées. On descend. Tenez bon. »'],
  heliLanded: ['SECOURS MONTAGNE', '« Au sol ! Montez, montez ! »'],
};

export const MSG = {
  genEmpty: 'Le réservoir est vide. Il faut du gazole.', genFuel: 'Vous videz le jerrycan dans le réservoir.',
  genNoValve: 'Le lanceur tourne dans le vide : la vanne carburant est fermée.', genNoIgn: 'Rien. Le contact n\'est pas mis.',
  genFlooded: 'Le moteur tousse, se noie et cale. Il manque le starter.', genOk: 'Le groupe démarre. Toute la station s\'allume — et s\'entend.',
  badgeNoPower: 'Le lecteur de badge est éteint. Pas de courant.', badgeNone: 'Porte verrouillée. Il faut un badge de service.', badgeOk: 'Le lecteur passe au vert.',
  exitLocked: 'Issue de secours : pas de poignée de ce côté.', lockerOpen: 'Le casier s\'ouvre. Un fusible de relais, et une pile.', lockerBad: 'Code refusé.',
  couplingBad: 'Le disjoncteur saute avec un claquement sec. Mauvaise combinaison.', couplingOk: 'Le couplage se referme. La ligne principale est sous tension.',
  hatchLocked: 'La trappe est verrouillée de l\'intérieur.', hatchUnbolt: 'Vous tirez le verrou. La trappe est libre.',
  fuseMissing: (n) => `Trois logements vides. Vous avez ${n} fusible${n > 1 ? 's' : ''} sur trois.`, fuseOk: 'Les trois fusibles sont en place. Le relais est armé.',
  consoleNotReady: 'Le relais est hors ligne. Inutile d\'émettre.', gateOpen: 'Le portail nord se déverrouille.',
  flareTake: 'Vous prenez les fusées de balisage.', flareNone: 'Il faut des fusées de balisage. Coffre rouge, au bord de l\'aire.', flareLit: 'Les fusées s\'embrasent. Tout le versant vous voit.',
  full: 'Vous ne pouvez pas en porter davantage.', battFull: 'La pile en place est encore bonne.', battNone: 'Plus de pile de rechange.', battOk: 'Pile remplacée.',
  medFull: 'Vous n\'êtes pas blessé.', medNone: 'Plus de trousse de soins.', medOk: 'Vous serrez le pansement. Ça ira.', decoyNone: 'Plus de leurre.',
  saved: 'Point de contrôle', doorBroken: 'La porte cède.',
};
