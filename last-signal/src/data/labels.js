// Libellés texturés (panneaux, plaques, écrans) — atlas 2048×1024 de cellules 256×128. Pur données (utilisable en Node).
export const ATLAS = { w: 2048, h: 1024, cw: 256, ch: 128 };
// style : 'sign' (fond clair), 'plate' (plaque métal), 'warn' (jaune), 'dark' (écran), 'paper', 'chalk' (tableau), 'wood', 'red'
export const LABEL_DEFS = [
  { id: 'road_restricted', span: 2, style: 'sign', lines: ['KESTREL-9', 'ACCÈS RESTREINT', 'Personnel autorisé — 2 km'] },
  { id: 'gate_sign', span: 2, style: 'warn', lines: ['POSTE DE TRANSMISSION', 'KESTREL-9', 'FRANCHISSEMENT INTERDIT'] },
  { id: 'big_kestrel', span: 2, style: 'plate', lines: ['KESTREL-9', 'RÉSEAU BORÉAL — RELAIS NORD'] },
  { id: 'tower_plaque', span: 2, style: 'plate', lines: ['BALISE KESTREL-9', 'FRÉQUENCE : 140,7 MHz', 'NE PAS OBSTRUER'] },
  { id: 'gen_warn', span: 2, style: 'warn', lines: ['⚠ GROUPE ÉLECTROGÈNE', 'Le démarrage est audible', 'à plus de 1 km'] },
  { id: 'keypad_hint', span: 1, style: 'paper', lines: ['Code porte :', 'date du 1er bourdonnement', '(voir journal garde)', 'JJ/MM → MMJJ'] },
  { id: 'cabin_rules', span: 2, style: 'paper', lines: ['1. NE COURS PAS.', '2. NE CRIE PAS.', '3. LA LUMIÈRE LE FAIT RECULER', '4. IL N\'A PAS D\'YEUX. IL ÉCOUTE.'] },
  { id: 'whiteboard', span: 2, style: 'chalk', lines: ['JOUR 6', 'plus de réponse du Centre', 'ne PAS émettre à pleine', 'puissance — ça le rappelle', 'Fusible AMP → Vault B'] },
  { id: 'door_control', span: 1, style: 'plate', lines: ['SALLE DE CONTRÔLE', 'Accès électrique'] },
  { id: 'door_server', span: 1, style: 'plate', lines: ['ÉMETTEUR / SERVEURS'] },
  { id: 'door_break', span: 1, style: 'plate', lines: ['SALLE DE REPOS'] },
  { id: 'door_store', span: 1, style: 'plate', lines: ['STOCKAGE'] },
  { id: 'door_exit', span: 1, style: 'warn', lines: ['SORTIE', 'DE SECOURS'] },
  { id: 'vault_b', span: 2, style: 'warn', lines: ['SOUS-SOL TECHNIQUE', 'VAULT B', 'Bruit : protection auditive'] },
  { id: 'breaker', span: 1, style: 'plate', lines: ['DISJONCTEURS', 'PORTE RÉSONANCE'] },
  { id: 'resonance', span: 2, style: 'red', lines: ['CHAMBRE DE RÉSONANCE', 'NE PAS ENTRER SEULS'] },
  { id: 'amp_cab', span: 1, style: 'plate', lines: ['AMPLIFICATEUR TX', 'FUSIBLE : ABSENT'] },
  { id: 'term_screen', span: 1, style: 'dark', lines: ['KESTREL-9 // TERMINAL', '> ÉMETTEUR : HORS LIGNE', '> AMP : FUSIBLE GRILLÉ', '> SPARE : VAULT B'] },
  { id: 'wall_mon1', span: 2, style: 'dark', lines: ['RÉSEAU BORÉAL // SUPERVISION', '> LIAISON SAT : PERDUE (J-6)', '> RELAIS 2 : ÉCOUTE ACTIVE', '> ÉNERGIE : GROUPE REQUIS'] },
  { id: 'wall_mon2', span: 1, style: 'dark', lines: ['SONDE 3', '> BRUIT : ANORMAL', '> ÉCHO : +1 s'] },
  { id: 'tuner_screen', span: 1, style: 'dark', lines: ['TX // ACCORD', '> FRÉQ : ----', '> SIGNAL : FAIBLE'] },
  { id: 'lz_sign', span: 2, style: 'warn', lines: ['ZONE D\'ÉVACUATION', 'HÉLISURFACE KESTREL-9', 'Balise manuelle'] },
  { id: 'beacon', span: 1, style: 'plate', lines: ['BALISE', 'D\'EXTRACTION', 'ACTIVER'] },
  { id: 'garage_sign', span: 1, style: 'plate', lines: ['ATELIER', 'Carburant : étagère'] },
  { id: 'shed_sign', span: 1, style: 'plate', lines: ['GROUPE', 'ÉLECTROGÈNE'] },
  { id: 'cabin_sign', span: 1, style: 'wood', lines: ['POSTE', 'FORESTIER', 'N° 4'] },
  { id: 'exit_arrow', span: 1, style: 'warn', lines: ['→ ÉVACUATION', 'HÉLISURFACE'] },
  { id: 'pin_board', span: 2, style: 'paper', lines: ['Rota : T. Okafor – nuit', 'I. Varga – chambre', 'L. Brandt – carottage', 'R. Maret (renfort) ?'] },
  { id: 'poster_silence', span: 1, style: 'red', lines: ['SILENCE', 'Chuchotez.'] },
  { id: 'lockers', span: 1, style: 'plate', lines: ['CASIERS', '1 — 6'] },
  { id: 'van_decal', span: 1, style: 'sign', lines: ['RÉSEAU BORÉAL', 'Intervention'] },
];

export function labelRects() {
  const { w, h, cw, ch } = ATLAS, cols = w / cw, rects = {}; let cx = 0, cy = 0;
  for (const d of LABEL_DEFS) {
    const span = d.span || 1; if (cx + span > cols) { cx = 0; cy++; }
    const x = cx * cw, y = cy * ch, ww = span * cw; const inset = 2;
    rects[d.id] = { px: [x, y, ww, ch], uv: [(x + inset) / w, (y + inset) / h, (x + ww - inset) / w, (y + ch - inset) / h], def: d };
    cx += span;
  }
  return rects;
}
export const LABELS = labelRects();
export const labelUV = (id) => { const r = LABELS[id]; if (!r) throw new Error('label inconnu ' + id); return r.uv; };
