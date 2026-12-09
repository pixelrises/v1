// Station KESTREL-9 : enceinte, bâtiment technique, atelier, groupe électrogène, tour, poste de garde.
import { MAT, rgb } from '../render/builder.js';
import { P, HOLES } from './zones.js';
import { COL, solid, wall, floorSlab, ceilSlab, inside, lamp, door, box, crate, barrel, desk, chair, shelf, locker, rack, pipeRun, cable, sign, post, pole, addPickup, addNote, stepsDown } from './arch.js';

const WT = 0.3, WH = 3.4;

function fence(ctx, ax, az, bx, bz, gaps = []) {
  const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 3), dx = (bx - ax) / L, dz = (bz - az) / L, { B, C } = ctx;
  for (let i = 0; i <= n; i++) {
    const x = ax + dx * (i * L / n), z = az + dz * (i * L / n); B.use(x, z);
    B.aabb(x - 0.06, 0, z - 0.06, x + 0.06, 2.7, z + 0.06, COL.metalDark, MAT.METAL, { ao: 0.8 });
    if (i === n) break;
    const x2 = ax + dx * ((i + 1) * L / n), z2 = az + dz * ((i + 1) * L / n), mx = (x + x2) / 2, mz = (z + z2) / 2;
    if (gaps.some((g) => mx > g.x0 && mx < g.x1 && mz > g.z0 && mz < g.z1)) continue;
    for (const hh of [0.12, 1.4, 2.62]) B.limb([x, hh, z], [x2, hh, z2], 0.018, 0.018, 4, COL.metal, MAT.METAL, false);
    for (let k = 0; k < 3; k++) { const t0 = k / 3, t1 = (k + 1) / 3; B.limb([x + (x2 - x) * t0, 0.15, z + (z2 - z) * t0], [x + (x2 - x) * t1, 2.6, z + (z2 - z) * t1], 0.01, 0.01, 3, rgb(0x6a6e70), MAT.METAL, false); B.limb([x + (x2 - x) * t1, 0.15, z + (z2 - z) * t1], [x + (x2 - x) * t0, 2.6, z + (z2 - z) * t0], 0.01, 0.01, 3, rgb(0x6a6e70), MAT.METAL, false); }
    // fil barbelé
    B.limb([x, 2.78, z], [x2, 2.78, z2], 0.012, 0.012, 3, rgb(0x2a2a2a), MAT.METAL, false);
    C.addBox(Math.min(x, x2) - 0.08, 0, Math.min(z, z2) - 0.08, Math.max(x, x2) + 0.08, 2.8, Math.max(z, z2) + 0.08, 'fence', { floor: false });
  }
}

export function vehicle(ctx, x, z, ry, col, o = {}) {
  const { B, C } = ctx; B.use(x, z); B.push(x, 0, z, ry);
  B.aabb(-1.0, 0.45, -2.1, 1.0, 1.15, 0.6, col, MAT.METAL, { ao: 0.7 }); B.aabb(-0.95, 1.15, -0.9, 0.95, 1.85, 0.55, col, MAT.METAL, { ao: 0.9 });
  B.aabb(-0.9, 1.25, 0.56, 0.9, 1.75, 0.6, rgb(0x0a1014), MAT.WET, { ao: 1 }); B.aabb(-0.96, 1.2, -0.7, -0.93, 1.75, 0.3, rgb(0x0a1014), MAT.WET, { ao: 1 }); B.aabb(0.93, 1.2, -0.7, 0.96, 1.75, 0.3, rgb(0x0a1014), MAT.WET, { ao: 1 });
  for (const [wx, wz] of [[-1.0, -1.5], [1.0, -1.5], [-1.0, 0.1], [1.0, 0.1]]) { B.push(wx, 0.38, wz); B.limb([wx > 0 ? -0.1 : 0.1, 0, 0], [wx > 0 ? 0.12 : -0.12, 0, 0], 0.38, 0.38, 8, rgb(0x141414), MAT.FABRIC); B.pop(); }
  B.pop();
  const c = Math.cos(ry), s = Math.sin(ry), ex = Math.abs(c) * 1.05 + Math.abs(s) * 1.4, ez = Math.abs(s) * 1.05 + Math.abs(c) * 1.4;
  C.addBox(x - ex, 0, z - ez - 0.4 * (Math.abs(c)), x + ex, 1.9, z + ez - 0.4 * (Math.abs(c)) + 0.01, 'vehicle', { floor: false });
}

export function buildStation(ctx) {
  const { B, C } = ctx;
  ctx.noTreeRects.push({ x0: -46, x1: 46, z0: -94, z1: -8 });
  // dalle d'enceinte (béton/asphalte) — visuelle seulement
  solid(ctx, -40, 0, -86, 40, 0.04, -14, rgb(0x303234), MAT.ASPHALT, { ao: 1, noCol: true });
  B.use(0, -14); B.aabb(-3, 0.0, -14, 3, 0.05, 0, rgb(0x2a2b2c), MAT.ASPHALT, { ao: 1 });
  // --- enceinte ---
  const rg = { x0: 39, x1: 41, z0: -65.1, z1: -58.9 }, sg = { x0: -3.1, x1: 3.1, z0: -15, z1: -13 };
  fence(ctx, -40, -14, 40, -14, [sg]); fence(ctx, -40, -86, 40, -86); fence(ctx, -40, -14, -40, -86); fence(ctx, 40, -14, 40, -86, [rg]);
  // portail principal (coulissant, cadenas)
  door(ctx, { id: 'gate', axis: 'x', x: -3, z: -14, dir: 1, w: 6, h: 2.7, y: 0, style: 'fence', kind: 'slide', lock: 'bolt', slide: 5.8 });
  post(ctx, -3.2, -14, 2.9, 0.1); post(ctx, 3.2, -14, 2.9, 0.1);
  B.use(0, -14); B.aabb(-3.4, 3.3, -14.12, 3.4, 3.6, -13.88, COL.metalDark, MAT.METAL);
  sign(ctx, 'big_kestrel', 0, 3.45, -13.85, 2.6, 0.42, 0, [1, 1, 1]);
  sign(ctx, 'gate_sign', -4.7, 1.9, -14.12, 1.0, 0.5, 0, [1, 1, 1]);
  ctx.interact.push({ id: 'note_gate', type: 'note', note: 'gate_notice', x: -4.7, y: 1.6, z: -13.6, r: 1.4 });
  // portail arrière (électrique)
  door(ctx, { id: 'rear', axis: 'z', x: 40, z: -65, dir: 1, w: 6, h: 2.7, y: 0, style: 'fence', kind: 'slide', lock: 'power', slide: 5.8 });
  post(ctx, 40, -65.2, 2.9, 0.1); post(ctx, 40, -58.8, 2.9, 0.1);
  lamp(ctx, { x: 40.4, y: 3.3, z: -62, kind: 'redlamp', group: 'rearLocked', color: [1, 0.1, 0.05], rad: 6, intensity: 1.2 });
  lamp(ctx, { x: 40.4, y: 3.3, z: -61.5, kind: 'greenlamp', group: 'power', color: [0.1, 1, 0.3], rad: 6, intensity: 1.2 });

  // --- poste de garde ---
  const gb = { x0: 7, x1: 11, z0: -21, z1: -17 };
  floorSlab(ctx, gb.x0, gb.z0, gb.x1, gb.z1, 0.06, COL.floor);
  wall(ctx, 'x', gb.x0, gb.x1, gb.z0, 0.2, 0, 2.8, [], COL.plaster, 0, { side: 'pos' }); wall(ctx, 'x', gb.x0, gb.x1, gb.z1, 0.2, 0, 2.8, [{ c: 9, w: 1.2, h: 2.2 }], COL.plaster, 0, { side: 'neg' });
  wall(ctx, 'z', gb.z0, gb.z1, gb.x1, 0.2, 0, 2.8, [], COL.plaster, 0, { side: 'neg' }); wall(ctx, 'z', gb.z0, gb.z1, gb.x0, 0.2, 0, 2.8, [], COL.plaster, 0, { side: 'pos' });
  ceilSlab(ctx, gb.x0 - 0.2, gb.z0 - 0.2, gb.x1 + 0.2, gb.z1 + 0.2, 2.8, 0.2);
  inside(ctx, () => { desk(ctx, 9, -19.4, 1.6, 0.7, 0); chair(ctx, 9, -18.6, 0); addPickup(ctx, 'bat_guard', 'battery', 9.3, 0.82, -19.4); });
  lamp(ctx, { x: 9, y: 2.7, z: -19, kind: 'bulb', group: 'power', rad: 5, color: [1, 0.8, 0.5] });

  // --- bâtiment technique ---
  const T = P.tech; ctx.tech = T;
  floorSlab(ctx, T.x0, T.z0, T.x1, T.z1, 0.06, rgb(0x2f3130), MAT.STONE);
  const o = { side: 'both' };
  // façades (face intérieure exposition 0) — extérieur clair
  wall(ctx, 'x', T.x0, T.x1, T.z1, WT, 0, WH, [{ c: -5, w: 1.5, h: 2.3 }], COL.concrete, 0, { side: 'neg' }); // sud (z=-44) : intérieur au nord (-z) → face -z
  wall(ctx, 'x', T.x0, T.x1, T.z0, WT, 0, WH, [], COL.concrete, 0, { side: 'pos' }); // nord
  wall(ctx, 'z', T.z0, T.z1, T.x0, WT, 0, WH, [], COL.concrete, 0, { side: 'pos' }); // ouest
  wall(ctx, 'z', T.z0, T.z1, T.x1, WT, 0, WH, [{ c: -51.5, w: 1.7, h: 2.3 }], COL.concrete, 0, { side: 'neg' }); // est
  // murs intérieurs
  wall(ctx, 'x', T.x0, T.x1, -53, 0.2, 0, WH, [{ c: -10, w: 1.5, h: 2.3 }, { c: 2, w: 1.5, h: 2.3 }], COL.plaster, 0, o);
  wall(ctx, 'x', T.x0, T.x1, -50, 0.2, 0, WH, [{ c: -5, w: 4, h: 2.6 }, { c: -12.5, w: 1.5, h: 2.3 }, { c: 3, w: 1.5, h: 2.3 }], COL.plaster, 0, o);
  wall(ctx, 'z', -50, -44, -9, 0.2, 0, WH, [], COL.plaster, 0, o); wall(ctx, 'z', -50, -44, -1, 0.2, 0, WH, [], COL.plaster, 0, o); wall(ctx, 'z', T.z0, -53, -2, 0.2, 0, WH, [], COL.plaster, 0, o);
  ceilSlab(ctx, T.x0 - 0.3, T.z0 - 0.3, T.x1 + 0.3, T.z1 + 0.3, WH, 0.35, COL.concreteDark);
  // bandeau extérieur sombre
  B.use(-5, -44); B.aabb(T.x0 - 0.35, 3.0, T.z1 - 0.35, T.x1 + 0.35, 3.4, T.z1 + 0.35 + 0.15, COL.trim, 0, { ao: 1 });
  // portes
  door(ctx, { id: 'd_front', axis: 'x', x: -5.75, z: -44, dir: 1, w: 1.5, h: 2.3, style: 'metal', lock: 'keypad', swing: -1 });
  door(ctx, { id: 'd_control', axis: 'x', x: -10.75, z: -53, dir: 1, w: 1.5, h: 2.3, style: 'metal', lock: 'power', swing: -1 });
  door(ctx, { id: 'd_server', axis: 'x', x: 1.25, z: -53, dir: 1, w: 1.5, h: 2.3, style: 'metal', swing: 1 });
  door(ctx, { id: 'd_break', axis: 'x', x: -13.25, z: -50, dir: 1, w: 1.5, h: 2.3, style: 'wood', swing: 1 });
  door(ctx, { id: 'd_store', axis: 'x', x: 2.25, z: -50, dir: 1, w: 1.5, h: 2.3, style: 'wood', swing: -1 });
  door(ctx, { id: 'd_exit', axis: 'z', x: 6, z: -52.35, dir: 1, w: 1.7, h: 2.3, style: 'metal', swing: 1 });
  // clavier extérieur
  box(ctx, -3.3, 1.0, -43.7, 0.22, 0.34, 0.1, COL.metalDark, MAT.METAL, { noCol: true });
  B.use(-3.3, -43.7); B.aabb(-3.38, 1.18, -43.64, -3.22, 1.3, -43.6, rgb(0.2, 0.9, 0.3), MAT.EMIT, { ao: 1 });
  ctx.interact.push({ id: 'keypad', type: 'keypad', x: -3.3, y: 1.15, z: -43.4, r: 1.5 });
  sign(ctx, 'keypad_hint', -2.4, 1.5, -43.67, 0.55, 0.3, 0);
  sign(ctx, 'door_control', -10, 2.55, -52.88, 0.8, 0.3, Math.PI); sign(ctx, 'door_server', 2, 2.55, -52.88, 0.8, 0.3, Math.PI);
  sign(ctx, 'door_break', -12.5, 2.55, -49.88, 0.8, 0.3, 0); sign(ctx, 'door_store', 3, 2.55, -49.88, 0.8, 0.3, 0); sign(ctx, 'door_exit', 5.84, 2.55, -51.6, 0.8, 0.3, -Math.PI / 2);
  // fenêtres sombres en façade
  for (const wx of [-13, -10.5, -1.5, 1]) { B.use(wx, -44); B.aabb(wx - 0.5, 1.5, T.z1 + 0.15, wx + 0.5, 2.5, T.z1 + 0.19, rgb(0x080c10), MAT.WET, { ao: 1 }); }
  // groupe de clim sur le toit + antenne
  B.use(-8, -57); B.aabb(-10, WH + 0.35, -58, -6, WH + 1.1, -55, COL.metal, MAT.METAL); B.cyl(-8, WH + 1.1, -56.5, 0.8, 0.8, 0.08, 10, COL.metalDark, MAT.METAL);

  // ===== intérieur : couloir =====
  inside(ctx, () => {
    // couloir : câbles au plafond, tuyaux, extincteur, poubelle
    pipeRun(ctx, [[-15.7, 3.0, -52.4], [5.7, 3.0, -52.4]], 0.06, rgb(0x6a2a24)); pipeRun(ctx, [[-15.7, 2.8, -52.4], [5.7, 2.8, -52.4]], 0.04, COL.metal);
    for (let i = 0; i < 6; i++) cable(ctx, [-14 + i * 3.4, 3.2, -50.5], [-12 + i * 3.4, 3.2, -50.5], 0.15, 0.015);
    box(ctx, -15.2, 0.06, -51, 0.3, 0.55, 0.3, rgb(0x8a2a24), MAT.METAL, { noCol: true }); // extincteur
    box(ctx, 5.3, 0.06, -52.4, 0.5, 0.7, 0.5, rgb(0x2a3a2e), MAT.METAL, { tag: 'bin' });
    // ---- accueil ----
    desk(ctx, -5, -45.5, 2.6, 0.8, 0); chair(ctx, -5, -46.4, Math.PI); box(ctx, -7.8, 0.06, -46.5, 0.9, 0.45, 2.2, COL.cloth, MAT.FABRIC, { tag: 'sofa' });
    box(ctx, -2.1, 0.06, -49.4, 0.5, 1.7, 0.4, COL.metalDark, MAT.METAL, { tag: 'cab' });
    sign(ctx, 'pin_board', -8.85, 1.7, -47, 1.2, 0.6, Math.PI / 2); addNote(ctx, 'note_pin', 'storage_manifest', -8.7, 1.55, -45.2, { r: 1.2, pin: true });
    // ---- salle de repos ----
    box(ctx, -15.2, 0.06, -47.4, 1.0, 0.5, 2.0, COL.cloth, MAT.FABRIC, { tag: 'bed' }); box(ctx, -15.2, 0.9, -47.4, 1.0, 0.5, 2.0, COL.cloth, MAT.FABRIC, { tag: 'bed2', noCol: true });
    desk(ctx, -12.3, -45, 1.8, 0.8, 0); chair(ctx, -12.3, -46, Math.PI); box(ctx, -10, 0.06, -47.8, 1.0, 0.9, 0.5, COL.metal, MAT.METAL, { tag: 'fridge' });
    locker(ctx, -9.55, -45.2, -Math.PI / 2, 0.06, 'br_locker1'); locker(ctx, -9.55, -46.0, -Math.PI / 2, 0.06, 'br_locker2'); sign(ctx, 'lockers', -9.12, 1.4, -45.6, 0.5, 0.25, -Math.PI / 2);
    addNote(ctx, 'note_lena', 'lena_diary', -12.1, 0.8, -44.9, { r: 1.2 }); addPickup(ctx, 'med_break', 'medkit', -14.0, 0.82, -46.8);
    // ---- stockage ----
    shelf(ctx, 3.4, -44.5, 5.2, 'x', 0.06, { face: 1 }); shelf(ctx, 5.45, -47.5, 2.8, 'z', 0.06, { face: -1 }); crate(ctx, 0.2, -48.6, 0.9, 0.3); crate(ctx, 0.2, -47.5, 0.7, 0.1); crate(ctx, 1.1, -48.6, 0.8, 0.7);
    addPickup(ctx, 'bat_store1', 'battery', 3.0, 1.0, -44.9); addPickup(ctx, 'flare_store1', 'flare', 3.8, 1.5, -44.85); addPickup(ctx, 'flare_store2', 'flare', 4.4, 1.0, -44.85); addPickup(ctx, 'med_store', 'medkit', 5.2, 0.82, -46.3, {});
    // ---- salle de contrôle ----
    desk(ctx, -9, -60.4, 5.0, 0.9, 0); chair(ctx, -9.2, -59.2, Math.PI); chair(ctx, -6.8, -59.4, Math.PI + 0.4);
    desk(ctx, -14.8, -57.5, 0.9, 3.4, 0); box(ctx, -3.1, 0.06, -55, 0.7, 1.0, 2.2, COL.metalDark, MAT.METAL, { tag: 'cab2' });
    sign(ctx, 'whiteboard', -8, 1.7, -61.82, 2.0, 1.0, 0, [1, 1, 1]); sign(ctx, 'poster_silence', -3.0, 1.7, -61.82, 0.5, 0.3, 0);
    box(ctx, -12.5, 0.06, -56, 1.0, 0.9, 1.2, COL.metal, MAT.METAL, { tag: 'tx_console' }); // console d'accord
    pipeRun(ctx, [[-15.6, 2.9, -60], [-2.2, 2.9, -60]], 0.07, rgb(0x2a4a5a));
    // ---- salle serveurs / émetteur ----
    for (let i = 0; i < 4; i++) rack(ctx, -0.4 + i * 1.7, -61.0, 0);
    box(ctx, 4.8, 0.06, -57, 1.0, 1.9, 1.4, rgb(0x20262a), MAT.METAL, { tag: 'amp' }); // armoire amplificateur
    pipeRun(ctx, [[-1.7, 0.3, -53.6], [5.6, 0.3, -53.6], [5.6, 2.8, -53.6]], 0.08, rgb(0x6a2a24));
  });
  // lampes (groupe power) : couloir, accueil, repos, stockage, contrôle, serveurs
  for (const [x, z] of [[-12, -51.5], [-5, -51.5], [2, -51.5], [-5, -47], [-12.5, -47], [3, -47], [-9, -58], [-9, -55], [-5, -60], [0, -57.5], [3.5, -57.5]]) lamp(ctx, { x, y: 3.32, z, kind: 'tube', group: 'power', rad: 8, color: [0.85, 0.92, 1.0], intensity: 0.9, flicker: (x * 7 + z) % 3 === 0 ? 0.5 : 0.08 });
  // lampes de secours rouges (toujours allumées, faibles)
  lamp(ctx, { x: -5, y: 2.9, z: -44.4, kind: 'redlamp', group: 'always', rad: 4, color: [1, 0.12, 0.06], intensity: 0.6 });
  lamp(ctx, { x: 5.4, y: 2.9, z: -51.5, kind: 'redlamp', group: 'always', rad: 4, color: [1, 0.12, 0.06], intensity: 0.6 });
  // éléments interactifs / écrans
  ctx.interact.push({ id: 'terminal', type: 'terminal', x: -9.0, y: 1.0, z: -60.0, r: 1.8 });
  ctx.screens.push({ id: 'term', label: 'term_screen', x: -9.0, y: 1.35, z: -60.75, w: 0.8, h: 0.5, ry: 0, group: 'power' });
  ctx.screens.push({ id: 'tuner', label: 'tuner_screen', x: -12.5, y: 1.25, z: -56.45, w: 0.7, h: 0.4, ry: 0, group: 'power', tilt: -0.35 });
  ctx.interact.push({ id: 'tuner', type: 'tuner', x: -12.5, y: 1.0, z: -56.0, r: 1.6 });
  ctx.interact.push({ id: 'amp', type: 'amp', x: 4.6, y: 1.2, z: -56.3, r: 1.7 });
  sign(ctx, 'amp_cab', 4.3, 1.5, -56.28, 0.6, 0.3, 0);
  ctx.interact.push({ id: 'note_terminal', type: 'note', note: 'terminal_logs', x: -9.0, y: 1.0, z: -59.4, r: 0.01, hidden: true });
  // grands écrans muraux de la salle de contrôle (dyn, power)
  ctx.screens.push({ id: 'wall1', label: 'wall_mon1', x: -12, y: 1.9, z: -61.85, w: 1.6, h: 0.9, ry: 0, group: 'power', tint: [0.3, 0.7, 0.9] });
  ctx.screens.push({ id: 'wall2', label: 'wall_mon2', x: -4.8, y: 1.9, z: -61.85, w: 1.2, h: 0.8, ry: 0, group: 'power', tint: [0.7, 0.9, 0.5] });

  // --- atelier (garage) ---
  const G = P.garage; ctx.garage = G;
  floorSlab(ctx, G.x0, G.z0, G.x1, G.z1, 0.06, rgb(0x2c2e2e));
  wall(ctx, 'x', G.x0, G.x1, G.z1, WT, 0, 3.6, [], COL.concreteDark, 0, { side: 'neg' }); wall(ctx, 'x', G.x0, G.x1, G.z0, WT, 0, 3.6, [], COL.concreteDark, 0, { side: 'pos' });
  wall(ctx, 'z', G.z0, G.z1, G.x0, WT, 0, 3.6, [], COL.concreteDark, 0, { side: 'pos' }); wall(ctx, 'z', G.z0, G.z1, G.x1, WT, 0, 3.6, [{ c: -32, w: 1.5, h: 2.3 }], COL.concreteDark, 0, { side: 'neg' });
  ceilSlab(ctx, G.x0 - 0.3, G.z0 - 0.3, G.x1 + 0.3, G.z1 + 0.3, 3.6, 0.35);
  door(ctx, { id: 'd_garage', axis: 'z', x: G.x1, z: -32.75, dir: 1, w: 1.5, h: 2.3, style: 'metal', swing: -1 });
  // rideau métallique décoratif au sud, à moitié baissé
  B.use(-29, G.z1); B.aabb(-34, 0.06, G.z1 - 0.1, -24, 2.6, G.z1 + 0.05, rgb(0x4a4e50), MAT.METAL, { ao: 0.9 }); sign(ctx, 'garage_sign', -22.4, 2.6, G.z1 + 0.18, 0.8, 0.4, 0);
  inside(ctx, () => {
    box(ctx, -29, 0.06, -37.2, 5.5, 0.9, 0.9, COL.woodDark, MAT.WOOD, { tag: 'bench' }); box(ctx, -29, 0.96, -37.2, 5.6, 0.06, 1.0, COL.metalDark, MAT.METAL, { noCol: true });
    shelf(ctx, -35.8, -32, 6, 'z', 0.06, { face: 1 }); shelf(ctx, -26, -37.4, 3.5, 'x', 0.06, { face: 1 });
    vehicle(ctx, -28.5, -29.3, 0.1, rgb(0x5a6a58));
    for (let i = 0; i < 4; i++) { ctx.B.use(-23.6, -35 + i * 0.4); ctx.B.cyl(-23.6, 0.06 + i * 0.22, -35.2, 0.4, 0.4, 0.22, 10, rgb(0x141414), MAT.FABRIC, { capTop: true }); } ctx.C.addCyl(-23.6, -35.2, 0.4, 0.06, 1, 'tires');
    barrel(ctx, -35.2, -27.1, COL.rust); barrel(ctx, -34.4, -27.0, COL.green); locker(ctx, -35.6, -27.4, Math.PI / 2 * 0, 0.06, 'garage_locker');
    addPickup(ctx, 'fuel_can', 'fuel', -31.4, 1.05, -37.2, {}); addNote(ctx, 'note_tomas', 'garage_tomas', -27, 1.05, -37.1, { r: 1.2 }); addPickup(ctx, 'bat_garage', 'battery', -33.5, 1.0, -37.3);
  });
  for (const x of [-31, -25]) lamp(ctx, { x, y: 3.5, z: -32, kind: 'tube', group: 'power', rad: 9, color: [0.9, 0.9, 0.8], flicker: 0.3 });

  // --- abri du groupe électrogène + trappe technique ---
  const S = P.shed; ctx.shed = S;
  const [h] = HOLES;
  floorSlab(ctx, S.x0 + 0.3, S.z0 + 0.3, S.x1 - 0.3, h.z0, 0.06, rgb(0x303230)); floorSlab(ctx, S.x0 + 0.3, h.z1, S.x1 - 0.3, S.z1 - 0.3, 0.06, rgb(0x303230));
  floorSlab(ctx, S.x0 + 0.3, h.z0, h.x0, h.z1, 0.06, rgb(0x303230));
  solid(ctx, h.x1, -1.0, h.z0, S.x1 - 0.3, 0.06, h.z1, rgb(0x303230), 0, { ao: 1, bottom: true, fe: { '+y': 0, '-y': 0 }, tag: 'floor' });
  wall(ctx, 'x', S.x0, S.x1, S.z1, WT, 0, 3.4, [], COL.concrete, 0, { side: 'neg' }); wall(ctx, 'x', S.x0, S.x1, S.z0, WT, 0, 3.4, [], COL.concrete, 0, { side: 'pos' });
  wall(ctx, 'z', S.z0, S.z1, S.x0, WT, 0, 3.4, [{ c: -31, w: 1.6, h: 2.3 }], COL.concrete, 0, { side: 'pos' }); wall(ctx, 'z', S.z0, S.z1, S.x1, WT, 0, 3.4, [], COL.concrete, 0, { side: 'neg' });
  ceilSlab(ctx, S.x0 - 0.3, S.z0 - 0.3, S.x1 + 0.3, S.z1 + 0.3, 3.4, 0.35);
  door(ctx, { id: 'd_shed', axis: 'z', x: S.x0, z: -31.8, dir: 1, w: 1.6, h: 2.3, style: 'metal', swing: 1 });
  sign(ctx, 'shed_sign', S.x0 - 0.2, 2.6, -29.2, 0.7, 0.35, -Math.PI / 2);
  // escalier vers le souterrain (marches de 0.3 m / 0.45 m, 30 marches) + murs du puits
  stepsDown(ctx, h.x0, h.z0, h.z1, 0, 30, 0.45, 0.3, rgb(0x4a4c4c));
  solid(ctx, 22.0, -9.6, h.z0 - 0.4, 36.2, 0, h.z0, COL.concreteDark, 0, { ao: 1, fe: { '+z': 0, '-z': 1, '+y': 0 }, tag: 'stairwall' });
  solid(ctx, 22.0, -9.6, h.z1, 36.2, 0, h.z1 + 0.4, COL.concreteDark, 0, { ao: 1, fe: { '-z': 0, '+z': 1, '+y': 0 }, tag: 'stairwall' });
  B.use(30, -36); B.quad([28.2, -1.0, h.z0], [35.7, -6.0, h.z0], [35.7, -6.0, h.z1], [28.2, -6.0 + 5.0, h.z1], COL.concreteDark, 0); B.exp = 1; // plafond incliné du puits
  // grille de la trappe (verrouillée tant que l'alimentation est coupée)
  door(ctx, { id: 'hatch', axis: 'z', x: 21.8, z: h.z0, dir: 1, w: h.z1 - h.z0, h: 2.4, y: 0.06, style: 'grate', kind: 'slide', lock: 'power', slide: 3.3 });
  lamp(ctx, { x: 21.5, y: 2.6, z: -36, kind: 'redlamp', group: 'hatchLocked', rad: 5, color: [1, 0.1, 0.05], intensity: 1.3 });
  lamp(ctx, { x: 21.5, y: 2.6, z: -35.2, kind: 'greenlamp', group: 'power', rad: 5, color: [0.1, 1, 0.3], intensity: 1.0 });
  inside(ctx, () => {
    // groupe électrogène
    box(ctx, 27, 0.06, -29.4, 3.2, 1.3, 1.1, rgb(0x3a5a3a), MAT.METAL, { tag: 'gen' }); box(ctx, 27, 1.36, -29.4, 3.0, 0.1, 1.0, COL.metalDark, MAT.METAL, { noCol: true });
    ctx.B.use(27, -29.4); ctx.B.cyl(25.6, 1.36, -29.4, 0.12, 0.12, 1.8, 7, COL.metalDark, MAT.METAL, { capTop: true }); ctx.B.cyl(28.6, 0.06, -29.1, 0.35, 0.35, 0.9, 9, rgb(0x8a8a40), MAT.METAL, { capTop: true });
    ctx.B.aabb(26, 0.6, -28.84, 27.6, 1.15, -28.78, rgb(0x14181a), MAT.METAL, { ao: 1 }); ctx.B.aabb(26.2, 0.9, -28.78, 26.5, 1.0, -28.74, rgb(0x30e050), MAT.EMIT, { ao: 1 });
    barrel(ctx, 30.6, -41.0, COL.red); barrel(ctx, 30.6, -40.2, COL.red); barrel(ctx, 20.2, -29.2, COL.rust); shelf(ctx, 25, -41.5, 5, 'x', 0.06, { face: 1 });
    locker(ctx, 30.7, -29.2, Math.PI, 0.06, 'shed_locker'); addNote(ctx, 'note_shed', 'shed_manual', 29.5, 1.0, -41.3, { r: 1.2 });
    pipeRun(ctx, [[25.6, 3.1, -29.4], [25.6, 3.3, -29.4], [31.6, 3.3, -29.4]], 0.09, rgb(0x6a6a6a));
  });
  sign(ctx, 'gen_warn', 24.5, 1.9, -28.45, 1.1, 0.55, Math.PI);
  ctx.interact.push({ id: 'generator', type: 'generator', x: 27, y: 1.0, z: -30.3, r: 1.9 });
  lamp(ctx, { x: 25, y: 3.28, z: -32, kind: 'tube', group: 'power', rad: 9, color: [1, 0.95, 0.85], flicker: 0.15 });
  lamp(ctx, { x: 25, y: 3.0, z: -40, kind: 'redlamp', group: 'always', rad: 3, color: [1, 0.15, 0.05], intensity: 0.5 });

  // --- tour de transmission ---
  const tx = P.tower.x, tz = P.tower.z, TH = 38;
  ctx.noTreeRects.push({ c: true, x: tx, z: tz, r: 8 });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; ctx.B.use(tx, tz); ctx.B.limb([tx + Math.cos(a) * 2.6, 0, tz + Math.sin(a) * 2.6], [tx + Math.cos(a) * 0.5, TH, tz + Math.sin(a) * 0.5], 0.09, 0.06, 5, rgb(0x6a2a24), MAT.METAL); }
  for (let lvl = 0; lvl < 12; lvl++) {
    const y0 = lvl * (TH / 12), y1 = (lvl + 1) * (TH / 12), r0 = 2.6 - 2.1 * (y0 / TH), r1 = 2.6 - 2.1 * (y1 / TH);
    for (let i = 0; i < 4; i++) { const a0 = (i / 4) * Math.PI * 2 + Math.PI / 4, a1 = ((i + 1) / 4) * Math.PI * 2 + Math.PI / 4;
      ctx.B.limb([tx + Math.cos(a0) * r0, y0, tz + Math.sin(a0) * r0], [tx + Math.cos(a1) * r1, y1, tz + Math.sin(a1) * r1], 0.035, 0.035, 3, rgb(0x7a3a2a), MAT.METAL, false);
      ctx.B.limb([tx + Math.cos(a1) * r0, y0, tz + Math.sin(a1) * r0], [tx + Math.cos(a0) * r1, y1, tz + Math.sin(a0) * r1], 0.035, 0.035, 3, rgb(0x7a3a2a), MAT.METAL, false); }
  }
  ctx.B.use(tx, tz); ctx.B.sphere(tx, TH + 0.3, tz, 0.18, 0.18, 0.18, 6, 4, rgb(1, 0.1, 0.05), MAT.BLINK); ctx.B.sphere(tx, TH * 0.55, tz, 0.15, 0.15, 0.15, 6, 4, rgb(1, 0.1, 0.05), MAT.BLINK);
  ctx.B.limb([tx, TH, tz], [tx, TH + 5, tz], 0.05, 0.02, 4, rgb(0x8a8a8a), MAT.METAL);
  ctx.B.use(tx, tz); ctx.B.sphere(tx + 1.6, TH * 0.72, tz, 1.1, 0.12, 1.1, 10, 3, rgb(0x9a9a98), MAT.METAL);
  lamp(ctx, { x: tx, y: TH + 0.4, z: tz, kind: 'none', group: 'always', rad: 24, color: [1, 0.12, 0.05], intensity: 1.0, blink: true });
  ctx.towerTop = { x: tx, y: TH, z: tz };
  // base : socle béton, armoire, plaque de fréquence, clôture
  box(ctx, tx, 0, tz, 6.2, 0.5, 6.2, COL.concreteDark, 0, { tag: 'tower_base', ao: 1 });
  box(ctx, tx - 4.2, 0, tz + 1.5, 2.2, 2.2, 1.6, COL.metal, MAT.METAL, { tag: 'tx_hut' }); sign(ctx, 'tower_plaque', tx - 4.2, 1.5, tz + 2.32, 1.3, 0.7, 0, [1, 1, 1]);
  ctx.interact.push({ id: 'plaque', type: 'inspect', text: 'Plaque : « BALISE KESTREL-9 — FRÉQUENCE : 140,7 MHz — NE PAS OBSTRUER ». Un chiffre qu\'il faudra se rappeler.', x: tx - 4.2, y: 1.4, z: tz + 3.2, r: 2.0, flag: 'sawPlaque' });
  for (let i = 0; i < 3; i++) cable(ctx, [tx - 3, 1.5, tz + 0.8 + i * 0.3], [-6 + i, 3.2, -62.6], 1.0, 0.03, COL.black);
  // --- yard : poteaux d'éclairage, véhicules, caisses ---
  for (const [x, z] of [[-14, -22], [14, -22], [-14, -38], [14, -40], [-30, -70], [30, -70], [-20, -76], [34, -50]]) {
    const y = 0; ctx.B.use(x, z); ctx.B.cyl(x, y, z, 0.1, 0.08, 6.2, 6, COL.metalDark, MAT.METAL); ctx.B.aabb(x - 0.5, 6.1, z - 0.06, x + 0.5, 6.25, z + 0.06, COL.metalDark, MAT.METAL); ctx.C.addCyl(x, z, 0.14, 0, 3, 'lightpole');
    lamp(ctx, { x, y: 6.05, z, kind: 'flood', group: 'power', rad: 17, color: [1, 0.93, 0.78], intensity: 1.0, flicker: (x + z) % 5 === 0 ? 0.35 : 0, yaw: 0 });
  }
  vehicle(ctx, 12, -30, 1.2, rgb(0x4a5a6a)); vehicle(ctx, -16, -66, -0.5, rgb(0x6a5a3a)); vehicle(ctx, 28, -20, 0.3, rgb(0x5a3a3a));
  for (const [x, z, s, r] of [[-30, -45, 1.1, 0.4], [-31, -46.2, 0.9, 0.1], [-29.6, -46.2, 0.8, 0.9], [26, -52, 1, 0.2], [27.2, -52.3, 0.9, 0.7], [30, -62, 1.2, 0.1], [-34, -56, 1.0, 0.5], [-33, -55, 0.8, 1.4]]) crate(ctx, x, z, s, r, 0.04);
  barrel(ctx, 20, -50, COL.blue, 0.04); barrel(ctx, 20.7, -50.2, COL.blue, 0.04); barrel(ctx, -24, -50, COL.green, 0.04); barrel(ctx, -24.7, -49.7, COL.rust, 0.04); barrel(ctx, 33, -72, COL.red, 0.04);
  // table de pique-nique + débris
  box(ctx, -12, 0.04, -30, 1.8, 0.1, 0.8, COL.wood, MAT.WOOD, { tag: 'table' }); box(ctx, -12, 0.04, -28.9, 1.8, 0.1, 0.35, COL.wood, MAT.WOOD, { tag: 'bench1' }); box(ctx, -12, 0.04, -31.1, 1.8, 0.1, 0.35, COL.wood, MAT.WOOD, { tag: 'bench2' });
  // lignes de câbles aériens + poteaux (tour → bâtiment, bâtiment → abri groupe)
  const pa = pole(ctx, 10, -66, 7.5, 0), pb = pole(ctx, 20, -48, 7.5, 0), pc = pole(ctx, 24, -26, 7.5, 0);
  for (const dy of [0, 0.25]) { cable(ctx, [10, pa + dy, -66], [20, pb + dy, -48], 0.8, 0.02); cable(ctx, [20, pb + dy, -48], [24, pc + dy, -26], 0.9, 0.02); }
  ctx.interact.push({ id: 'door_scratch', type: 'inspect', text: 'Quelqu\'un a gravé dans la porte : « Ça apprend. » — et en dessous, plus récent : « Ne courez pas. »', x: -3.4, y: 1.2, z: -43.5, r: 0.001, hidden: true });
}
