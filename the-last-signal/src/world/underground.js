// Underground service gallery (level -1). Laid out on a 1 m cell grid: walls, colliders and the
// creature's navigation layer are all derived from the same occupancy map.
import { Geo, M } from '../render/meshbuilder.js';
import { mat4 } from '../core/math.js';
import { C, LIGHT } from './palette.js';
import { UNDER_Y as Y, HATCH } from './layout.js';
import * as P from './props.js';

const k3 = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export const UG = { x0: -34, z0: -62, w: 54, h: 29, top: Y + 2.6 };
export const UG_RECTS = [
  [-32, -37, 19, -35], [15, -35, 18, -34], [3, -52, 5, -37], [-3, -59, 11, -52], [-17, -57, -3, -55], [-17, -55, -15, -37],
  [-11, -44, -6, -38], [-9, -38, -8, -37], [8, -44, 14, -38], [10, -38, 11, -37],
];
export const WATER = { x0: -17, x1: -15, z0: -52, z1: -40 };

export function buildUnderground(ctx) {
  const g = ctx.geo('underground', { under: true }), co = ctx.coll, r = ctx.rnd, T = UG.top;
  const open = new Uint8Array(UG.w * UG.h), idx = (x, z) => (z - UG.z0) * UG.w + (x - UG.x0);
  for (const [a, b, c, d] of UG_RECTS) for (let x = a; x < c; x++) for (let z = b; z < d; z++) open[idx(x, z)] = 1;
  const virt = (x, z) => x >= 15 && x < 18 && z === -34; // stair mouth
  const isOpen = (x, z) => (x >= UG.x0 && x < UG.x0 + UG.w && z >= UG.z0 && z < UG.z0 + UG.h && open[idx(x, z)]) || virt(x, z);
  const wcol = () => k3(C.concrete, 0.62 + r() * 0.18);
  g.use(M.CONCRETE, 0);
  for (let x = UG.x0; x < UG.x0 + UG.w; x++) for (let z = UG.z0; z < UG.z0 + UG.h; z++) {
    if (!open[idx(x, z)]) continue;
    g.quad([x, Y, z + 1], [x + 1, Y, z + 1], [x + 1, Y, z], [x, Y, z], k3(C.concreteDark, 0.7 + r() * 0.25));
    g.quad([x, T, z], [x + 1, T, z], [x + 1, T, z + 1], [x, T, z + 1], k3(C.concreteDark, 0.75));
    const wallQ = (a, b) => { const c = wcol(), d = k3(c, 0.6); g.quad(a, b, [b[0], Y + 0.9, b[2]], [a[0], Y + 0.9, a[2]], d); g.quad([a[0], Y + 0.9, a[2]], [b[0], Y + 0.9, b[2]], [b[0], T, b[2]], [a[0], T, a[2]], c); };
    if (!isOpen(x, z - 1)) { wallQ([x, Y, z], [x + 1, Y, z]); co.addBox(x + 0.5, z - 0.1, 0.5, 0.1, 0, Y - 1, T + 0.1, 'wall'); }
    if (!isOpen(x, z + 1)) { wallQ([x + 1, Y, z + 1], [x, Y, z + 1]); co.addBox(x + 0.5, z + 1.1, 0.5, 0.1, 0, Y - 1, T + 0.1, 'wall'); }
    if (!isOpen(x - 1, z)) { wallQ([x, Y, z + 1], [x, Y, z]); co.addBox(x - 0.1, z + 0.5, 0.1, 0.5, 0, Y - 1, T + 0.1, 'wall'); }
    if (!isOpen(x + 1, z)) { wallQ([x + 1, Y, z], [x + 1, Y, z + 1]); co.addBox(x + 1.1, z + 0.5, 0.1, 0.5, 0, Y - 1, T + 0.1, 'wall'); }
  }
  co.addFloor({ x0: WATER.x0, x1: WATER.x1, z0: WATER.z0, z1: WATER.z1, y: Y + 0.004, surface: 'water' });
  for (const [a, b, c, d] of UG_RECTS) co.addFloor({ x0: a, x1: c, z0: b, z1: d, y: Y, surface: 'concrete' });
  ctx.underCells = { ...UG, open, y: Y };

  const lamp = (x, z, kind, o = {}) => {
    if (kind === 'red') { g.at(x, T - 0.03, z, o.ry || 0, (q) => P.ceilingLight(q, 0.5, M.EMERG, C.lampRed, 0.55)); ctx.addLight(x, T - 0.5, z, LIGHT.red, o.range || 7, 0.5, { group: 'always' }); }
    else if (kind === 'dead') g.at(x, T - 0.03, z, o.ry || 0, (q) => P.ceilingLight(q, 1.0, M.GLASS, C.glass, 0));
    else { g.at(x, T - 0.03, z, o.ry || 0, (q) => P.ceilingLight(q, 1.0, M.LAMP, C.lampCold, 0.7)); ctx.addLight(x, T - 0.5, z, LIGHT.cold, o.range || 8, 1.0, { flicker: o.flicker === undefined ? 0.45 : o.flicker }); }
  };
  // ---- gallery A (east-west spine) ----
  P.pipeRun(g, -31.8, Y + 2.05, -35.14, 14.8, Y + 2.05, -35.14, 0.07, k3(C.rust, 0.9)); P.pipeRun(g, -31.8, Y + 1.75, -35.12, 14.8, Y + 1.75, -35.12, 0.045, C.teal);
  g.use(M.METAL, 0); for (let x = -31; x < 18; x += 1.5) g.box(x, T - 0.12, -36, 0.05, 0.05, 1.2, C.metalDark);
  g.box(-6.5, T - 0.16, -36, 50, 0.03, 0.4, C.metalDark); g.use(M.GENERIC, 0);
  for (let i = 0; i < 3; i++) g.cable([-31.5, T - 0.13, -36.12 + i * 0.12], [18.5, T - 0.13, -36.12 + i * 0.12], 0.02, 0.022, i === 1 ? C.yellowCable : C.cable, 16);
  lamp(-27, -36, 'red'); lamp(-19, -36, 'grid'); lamp(-9, -36, 'dead'); lamp(1, -36, 'red'); lamp(11, -36, 'grid', { flicker: 0.2 }); lamp(16.5, -34.6, 'red');
  g.at(18.95, Y + 1.6, -36, -Math.PI / 2, (q) => P.sign(q, 1.5, 0.6, C.hazard, ['< COUPLAGE', '< SORTIE PYLONE'], C.black, 0.08));
  g.at(4, Y + 2.2, -36.95, 0, (q) => P.sign(q, 1.4, 0.3, C.tealDark, ['COUPLAGE LIGNE'], C.white, 0.07));
  for (const [x, z] of [[13.2, -35.4], [-3.5, -36.6], [-22, -35.4]]) { g.at(x, Y, z, r() * 3, (q) => P.crate(q, 0.6, r)); co.addBox(x, z, 0.32, 0.32, 0, Y, Y + 0.7); }
  g.at(-13, Y, -35.45, 0, (q) => P.drum(q, r, C.hazard)); co.addCircle(-13, -35.45, 0.3, Y, Y + 1);
  // west end: ladder up to the yard hatch
  g.use(M.METAL, 0);
  for (const s of [-0.22, 0.22]) g.tube(-31.9, Y, -36 + s, -31.9, T + 0.4, -36 + s, 0.025, 0.025, 4, C.hazard);
  for (let y = Y + 0.3; y < T; y += 0.3) g.tube(-31.9, y, -36.22, -31.9, y, -35.78, 0.015, 0.015, 3, C.metal);
  g.use(M.RUST, 0); g.box(-31.4, T - 0.03, -36, 1.0, 0.05, 1.0, C.hazard);
  g.at(-31.95, Y + 2.2, -36, Math.PI / 2, (q) => P.sign(q, 0.9, 0.26, C.hazard, ['SORTIE'], C.black, 0.08));
  ctx.addFixture('under_ladder', -31.6, Y + 1.3, -36, { r: 1.9 });
  // ---- gallery B (north to the coupling room) ----
  lamp(4, -45, 'red', { ry: Math.PI / 2 });
  P.pipeRun(g, 3.12, Y + 2.0, -37, 3.12, Y + 2.0, -52, 0.06, k3(C.rust, 0.9));
  g.use(M.GENERIC, 0); g.cable([4.85, Y + 0.02, -38], [4.6, Y + 0.02, -51.5], 0, 0.035, C.cable, 8);
  // ---- coupling room ----
  lamp(4, -55.5, 'grid', { flicker: 0.3, range: 10 }); lamp(-1, -56, 'red');
  const cz = -58.7;
  g.use(M.METAL, 0); g.box(4, Y + 1.2, cz, 4.6, 2.2, 0.5, C.panelDark); g.box(4, Y + 1.3, cz + 0.26, 4.2, 1.7, 0.02, [0.1, 0.13, 0.13]);
  g.at(4, Y + 2.02, cz + 0.275, 0, (q) => { q.use(M.GENERIC, 0); P.text(q, 'COUPLAGE LIGNE PRINCIPALE', 0, 0, 0.07, C.hazard, 'center'); });
  for (let i = 0; i < 3; i++) {
    const sx = 2.8 + i * 1.0, sy = Y + 1.35;
    g.use(M.METAL, 0); g.cyl(sx, sy, cz + 0.27, 0, 0, 0, 3, C.black);
    g.at(sx, sy, cz + 0.275, 0, (q) => { q.use(M.GENERIC, 0); P.text(q, 'L' + (i + 1), 0, -0.36, 0.08, C.white, 'center'); P.text(q, 'A', -0.24, 0.2, 0.06, C.white, 'center'); P.text(q, 'B', 0, 0.27, 0.06, C.white, 'center'); P.text(q, 'C', 0.24, 0.2, 0.06, C.white, 'center'); q.box(0, 0, -0.002, 0.34, 0.34, 0.004, C.black); });
    const kg = new Geo(); kg.use(M.METAL, 0);
    kg.push(mat4.rotateX(mat4.create(), Math.PI / 2)); kg.cyl(0, 0, 0, 0.05, 0.12, 0.11, 10, C.steel, { caps: true }); kg.pop();
    kg.use(M.GENERIC, 0); kg.box(0, 0.09, 0.05, 0.035, 0.2, 0.03, C.amber);
    ctx.addDyn('sel_' + i, kg, sx, sy, cz + 0.29, 0);
    ctx.addFixture('sel_' + i, sx, sy, cz + 0.6, { r: 1.6 });
  }
  { const lg = new Geo(); lg.use(M.METAL, 0); lg.box(0, 0.3, 0.06, 0.06, 0.6, 0.06, C.steel); lg.use(M.GENERIC, 0); lg.box(0, 0.62, 0.06, 0.16, 0.1, 0.1, C.red);
    ctx.addDyn('coupling_lever', lg, 5.9, Y + 1.0, cz + 0.28, 0); ctx.addFixture('coupling_lever', 5.9, Y + 1.3, cz + 0.6, { r: 1.6 });
    g.use(M.METAL, 0); g.box(5.9, Y + 1.1, cz + 0.27, 0.3, 0.9, 0.03, C.black);
    g.use(M.LAMP, 1); g.box(5.9, Y + 1.8, cz + 0.28, 0.08, 0.08, 0.02, [1, 0.25, 0.1]); }
  co.addBox(4, cz, 2.35, 0.3, 0, Y, T);
  for (const z of [-56.8, -54.2]) { // transformers
    g.use(M.RUST, 0); g.box(9.6, Y + 0.9, z, 1.5, 1.8, 1.3, k3(C.teal, 0.8)); g.use(M.METAL, 0);
    for (let i = 0; i < 7; i++) g.box(8.8, Y + 0.9, z - 0.55 + i * 0.18, 0.12, 1.5, 0.04, C.metalDark);
    for (const s of [-0.4, 0, 0.4]) { g.use(M.BONE, 0); g.cyl(9.6 + s, Y + 1.8, z, 0.35, 0.07, 0.04, 6, C.white); }
    g.use(M.GENERIC, 0); g.cable([9.6, Y + 2.15, z], [6.2, Y + 2.3, cz + 0.2], 0.25, 0.03, C.cable, 6);
    co.addBox(9.6, z, 0.85, 0.7, 0, Y, T);
  }
  g.at(9.6, Y + 1.2, -55.5, -Math.PI / 2, (q) => P.sign(q, 0.9, 0.5, C.hazard, ['DANGER', '20 KV'], C.black, 0.09));
  g.at(-1.9, Y, -57.9, 0.1, (q) => { P.table(q, 1.8, 0.8); q.use(M.METAL, 0); q.box(-0.5, 0.86, 0, 0.5, 0.2, 0.3, C.red); q.at(0.4, 0.77, 0.1, 0, (m) => P.paper(m, r)); }); co.addBox(-1.9, -57.9, 0.95, 0.45, 0, Y, Y + 0.9);
  ctx.addPickup('fuse', -1.45, Y + 0.79, -57.95, { id: 'fuse_under', ry: 1.57 });
  ctx.addPickup('battery', -2.5, Y + 0.02, -53.0);
  g.at(10.2, Y, -52.6, 0, (q) => P.shelf(q, r, 1.4, 2.0, 0.45)); co.addBox(10.2, -52.6, 0.7, 0.28, 0, Y, T);
  // ---- gallery C (flooded loop) ----
  lamp(-10, -56, 'grid', { flicker: 0.7 }); lamp(-16, -46, 'dead', { ry: Math.PI / 2 });
  g.use(M.WATER, 0); g.quad([WATER.x0, Y + 0.2, WATER.z1], [WATER.x1, Y + 0.2, WATER.z1], [WATER.x1, Y + 0.2, WATER.z0], [WATER.x0, Y + 0.2, WATER.z0], [0.02, 0.035, 0.04]);
  P.pipeRun(g, -16.88, Y + 1.9, -55, -16.88, Y + 1.9, -37, 0.08, k3(C.rust, 0.8));
  g.use(M.RUST, 0); g.tube(-16.88, Y + 1.9, -47, -16.5, Y + 0.3, -46.6, 0.08, 0.08, 6, k3(C.rust, 0.8)); // burst pipe
  g.at(-15.05, Y + 1.5, -54, -Math.PI / 2, (q) => P.sign(q, 1.0, 0.36, C.hazard, ['INONDE'], C.black, 0.09));
  g.at(-8, Y, -55.4, 0.3, (q) => P.crate(q, 0.7, r)); co.addBox(-8, -55.4, 0.38, 0.38, 0, Y, Y + 0.8);
  ctx.addPickup('decoy', -8, Y + 0.72, -55.4);
  // ---- Reyl's refuge ----
  ctx.addDoor({ id: 'door_refuge', x: -9, y: Y, z: -37.5, w: 1.0, rot: 0, swing: 1.5, col: C.tealDark, style: 'hazard' });
  lamp(-8.5, -41, 'red');
  g.at(-10.1, Y, -42.6, 0.15, (q) => { q.use(M.GENERIC, 0); q.blob(0, 0.1, 0, 0.9, 0.13, 0.36, C.teal, r, { rings: 3, segs: 7, noise: 0.1 }); q.box(-0.75, 0.1, 0, 0.3, 0.1, 0.3, C.white); });
  g.at(-6.8, Y, -39, 0.2, (q) => { P.crate(q, 0.8, r); q.at(0, 0.8, 0, 0.6, (m) => P.crate(m, 0.55, r)); }); co.addBox(-6.8, -39, 0.42, 0.42, 0, Y, Y + 1.4);
  g.at(-7.2, Y, -43.3, 0, (q) => P.shelf(q, r, 1.6, 2.0, 0.45, true)); co.addBox(-7.2, -43.3, 0.8, 0.28, 0, Y, T);
  g.at(-10.2, Y, -39.2, 1.57, (q) => { P.table(q, 1.2, 0.6); q.at(0, 0.77, 0, 0, (m) => P.handRadio(m, 0.5)); }); co.addBox(-10.2, -39.2, 0.32, 0.62, 0, Y, Y + 0.9);
  // the coupling diagram, scratched on the north wall
  g.at(-8.6, Y + 1.5, -43.97, 0, (q) => { q.use(M.GENERIC, 0); P.text(q, 'L1 > B', -0.9, 0.28, 0.13, C.white); P.text(q, 'L2 > C', -0.9, 0.04, 0.13, C.white); P.text(q, 'L3 > A', -0.9, -0.2, 0.13, C.white); P.text(q, 'PUIS LEVIER', -0.9, -0.44, 0.08, C.hazard); });
  ctx.addNote('n_reyl', -10.15, Y + 0.79, -39.5, 0.5);
  ctx.addPickup('medkit', -10.2, Y + 0.79, -38.8); ctx.addPickup('battery', -7.2, Y + 0.85, -43.3);
  // ---- pump room ----
  lamp(11, -41, 'grid', { flicker: 0.6 });
  for (const x of [9.4, 12.6]) {
    g.use(M.RUST, 0); g.push(mat4.rotateX(mat4.trs(mat4.create(), x, Y + 0.6, -42.8), Math.PI / 2)); g.cyl(0, 0, 0, 1.3, 0.42, 0.42, 10, C.teal, { caps: true }); g.pop();
    g.use(M.METAL, 0); g.box(x, Y + 0.15, -42.2, 1.0, 0.3, 1.6, C.metalDark); g.tube(x, Y + 0.9, -42.2, x, T, -42.2, 0.09, 0.09, 6, k3(C.rust, 0.9));
    g.at(x, Y + 1.5, -42.08, 0, (q) => q.push(mat4.rotateX(mat4.create(), Math.PI / 2)) && P.valve(q, C.red) || q.pop());
    co.addBox(x, -42.3, 0.55, 0.9, 0, Y, T);
  }
  P.pipeRun(g, 8.1, Y + 0.5, -43.85, 13.9, Y + 0.5, -43.85, 0.1, k3(C.rust, 0.9));
  g.use(M.WATER, 0); g.quad([10, Y + 0.012, -39], [12.5, Y + 0.012, -39.4], [12.2, Y + 0.012, -41], [9.8, Y + 0.012, -40.6], [0.02, 0.035, 0.04]);
  ctx.addPickup('battery', 13.5, Y + 0.02, -38.6); ctx.addPickup('medkit', 8.5, Y + 0.02, -38.5);
  ctx.addFixture('hatch_bolt', -31.6, Y + 1.3, -36, { r: 1.9 });
  void HATCH;
}
