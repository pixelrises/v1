// Serializable game state + pure rules (inventory limits, objectives). No DOM / GL here.
export const ITEM = {
  battery: { name: 'Pile', plural: 'Piles', max: 5, desc: 'Recharge complète de la lampe. [R]' },
  medkit: { name: 'Trousse de soins', plural: 'Trousses de soins', max: 3, desc: 'Rend 50 points de santé. [H]' },
  decoy: { name: 'Leurre radio', plural: 'Leurres radio', max: 4, desc: 'Poste de poche allumé. Lancé, il attire ce qui écoute. [G]' },
  fuel: { name: 'Jerrycan', plural: 'Jerrycans', max: 1, desc: 'Gazole pour le groupe électrogène.' },
  keycard: { name: 'Badge de N. Achter', plural: 'Badges', max: 1, desc: 'Ouvre le bâtiment technique, si le lecteur est alimenté.' },
  fuse: { name: 'Fusible de relais', plural: 'Fusibles de relais', max: 3, desc: 'Cartouche céramique. Il en faut trois dans l\'armoire du pylône.' },
  flare: { name: 'Fusées de balisage', plural: 'Fusées de balisage', max: 1, desc: 'Pour marquer l\'hélisurface. Très lumineuses, très bruyantes.' },
};

export function newState() {
  return {
    v: 1, flags: {}, inv: { battery: 1, medkit: 0, decoy: 0, fuel: 0, keycard: 0, fuse: 0, flare: 0 },
    notes: [], taken: [], doors: {}, sel: [0, 0, 0], gen: { fuel: false, valve: false, choke: false, ignition: false },
    player: { x: 0, y: 0, z: 0, yaw: 0, health: 100, battery: 100, stamina: 100, light: true },
    time: 0, stats: { hits: 0, decoys: 0, deaths: 0 }, evac: -1, phase: 0,
  };
}

export function canAdd(state, kind) { return (state.inv[kind] || 0) < ITEM[kind].max; }
export function addItem(state, kind, n = 1) {
  if (!ITEM[kind]) return false;
  if (!canAdd(state, kind)) return false;
  state.inv[kind] = Math.min(ITEM[kind].max, (state.inv[kind] || 0) + n); return true;
}
export function useItem(state, kind) { if ((state.inv[kind] || 0) <= 0) return false; state.inv[kind]--; return true; }

// consumables: return a result string id or null
export function useBattery(state) { if (state.player.battery > 85) return 'full'; if (!useItem(state, 'battery')) return 'none'; state.player.battery = 100; return 'ok'; }
export function useMedkit(state) { if (state.player.health >= 100) return 'full'; if (!useItem(state, 'medkit')) return 'none'; state.player.health = Math.min(100, state.player.health + 50); return 'ok'; }

// generator start rule: fuel, then valve + choke + ignition, then pull the starter
export function tryStartGenerator(state) {
  const g = state.gen;
  if (!g.fuel) return 'empty';
  if (!g.valve) return 'novalve';
  if (!g.ignition) return 'noignition';
  if (!g.choke) return 'flooded';
  state.flags.power = true; return 'ok';
}
export const COUPLING = [1, 2, 0]; // L1>B, L2>C, L3>A
export function tryCoupling(state) { if (state.sel.every((v, i) => v === COUPLING[i])) { state.flags.line = true; return true; } return false; }
export const LOCKER_CODE = '1703';
export const FREQ = 151.3;

// ---- objectives: stages of parallel tasks, all derived from state ----
export const STAGES = [
  { id: 'road', title: 'Rejoindre la station', tasks: [{ id: 'arrive', text: 'Suivre la route jusqu\'au portail de HALDEN-7', done: (s) => !!s.flags.arrived }] },
  { id: 'guard', title: 'Comprendre ce qui s\'est passé', tasks: [{ id: 'log', text: 'Fouiller le poste de garde, à droite du portail', done: (s) => s.notes.includes('n_guard') }] },
  { id: 'power', title: 'Rouvrir le bâtiment technique', tasks: [
    { id: 'gen', text: 'Rétablir le courant : gazole (conteneur C-2), puis groupe électrogène', done: (s) => !!s.flags.power },
    { id: 'badge', text: 'Retrouver le badge de Noor Achter — piste est, par la brèche de la clôture', done: (s) => s.inv.keycard > 0 || !!s.flags.entered }] },
  { id: 'enter', title: 'Rouvrir le bâtiment technique', tasks: [{ id: 'door', text: 'Entrer dans le bâtiment technique avec le badge', done: (s) => !!s.flags.entered }] },
  { id: 'console', title: 'Rétablir les communications', tasks: [{ id: 'console', text: 'Consulter la console d\'émission, en salle de contrôle', done: (s) => !!s.flags.console }] },
  { id: 'relay', title: 'Remettre le relais en service', tasks: [
    { id: 'f1', text: 'Fusible du vestiaire (casier de Varga, à code)', done: (s) => !!s.flags.locker },
    { id: 'f2', text: 'Fusible de la galerie -1, et recoupler la ligne principale', done: (s) => s.taken.includes('fuse_under') && !!s.flags.line },
    { id: 'f3', text: 'Fusible resté sur le pylône avec Varga', done: (s) => s.taken.includes('fuse_tower') },
    { id: 'box', text: 'Poser les trois fusibles dans l\'armoire au pied du pylône', done: (s) => !!s.flags.fuses }] },
  { id: 'transmit', title: 'Appeler les secours', tasks: [{ id: 'tx', text: 'Accorder l\'émetteur sur le canal de secours et émettre', done: (s) => !!s.flags.transmitted }] },
  { id: 'evac', title: 'Évacuer', tasks: [
    { id: 'pad', text: 'Rejoindre l\'hélisurface par le portail nord', done: (s) => !!s.flags.atPad || !!s.flags.flares },
    { id: 'flares', text: 'Baliser la zone avec les fusées', done: (s) => !!s.flags.flares },
    { id: 'board', text: 'Monter à bord', done: (s) => !!s.flags.won }] },
];
export function stageIndex(state) { for (let i = 0; i < STAGES.length; i++) if (!STAGES[i].tasks.every((t) => t.done(state))) return i; return STAGES.length; }
export function objectiveView(state) {
  const i = stageIndex(state); if (i >= STAGES.length) return { index: i, title: 'Terminé', tasks: [] };
  return { index: i, title: STAGES[i].title, tasks: STAGES[i].tasks.map((t) => ({ id: t.id, text: t.text, done: t.done(state) })) };
}
export function progressKey(state) { let k = ''; for (const st of STAGES) for (const t of st.tasks) k += t.done(state) ? '1' : '0'; return k; }
