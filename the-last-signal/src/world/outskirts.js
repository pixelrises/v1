// Everything outside the fence: the arrival point, the road dressing, the east trail to
// Achter's last camp (the "cable tree"), the north trail and the helipad.
import { Geo, M } from '../render/meshbuilder.js';
import { mat4 } from '../core/math.js';
import { C, LIGHT } from './palette.js';
import { terrainHeight as TH, roadX, TRUCK, ACHTER, HELIPAD, TRAIL_E, TRAIL_N, FALLEN_TREE_Z } from './layout.js';
import * as P from './props.js';
import { snag } from './forest.js';

const k3 = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

export function buildOutskirts(ctx) {
  const co = ctx.coll, r = ctx.rnd;
  ctx.clearings = [[TRUCK.x, TRUCK.z, 7]];
  // ---- arrival: service pickup, headlights still on ----
  {
    const y = TH(TRUCK.x, TRUCK.z), g = ctx.chunkFor(TRUCK.x, TRUCK.z);
    g.at(TRUCK.x, y, TRUCK.z, Math.PI + 0.12, (q) => { P.vehicle(q, 'pickup', C.teal, 0.9); q.at(0.3, 0.9, -1.6, 0.3, (m) => P.crate(m, 0.5, r)); q.at(-0.4, 0.9, -1.3, 0, (m) => P.jerrycan(m, C.hazard)); });
    co.addBox(TRUCK.x, TRUCK.z, 1.0, 2.5, -0.12, y - 1, y + 2, 'car');
    const fx = TRUCK.x + Math.sin(Math.PI + 0.12) * 3.2, fz = TRUCK.z + Math.cos(Math.PI + 0.12) * 3.2;
    ctx.addLight(fx, y + 0.9, fz, LIGHT.warm, 20, 2.2, { group: 'always', id: 'truck' });
    ctx.addLight(fx - 0.5, y + 1.0, fz - 9, LIGHT.warm, 16, 1.2, { group: 'always' });
    g.at(roadX(128) + 4.4, TH(roadX(128) + 4.4, 128), 128, -0.5, (q) => { q.use(M.METAL, 0); q.cyl(-0.9, 0, 0, 2.3, 0.04, 0.04, 5, C.metal); q.cyl(0.9, 0, 0, 2.3, 0.04, 0.04, 5, C.metal); q.at(0, 1.8, 0.05, 0, (m) => P.sign(m, 2.4, 0.9, C.tealDark, ['RELAIS HALDEN-7', 'ROUTE PRIVEE', '600 M'], C.white, 0.13)); });
    ctx.addPickup('battery', TRUCK.x - 1.6, y + 0.02, TRUCK.z - 2.6);
  }
  // ---- road dressing: reflective delineators (breadcrumbs in the dark), guard rail, wreckage ----
  for (let z = 22; z < 150; z += 9) for (const s of [-1, 1]) {
    if (r() < 0.2) continue;
    const x = roadX(z) + s * 4.0, y = TH(x, z), g = ctx.chunkFor(x, z), lean = (r() - 0.5) * 0.25;
    g.use(M.GENERIC, 0); g.tube(x, y - 0.1, z, x + lean, y + 0.95, z, 0.045, 0.04, 4, C.white);
    g.use(M.EMERG, 0.12); g.box(x + lean, y + 0.8, z, 0.1, 0.12, 0.1, s < 0 ? C.amber : [0.9, 0.9, 0.8]);
  }
  for (let z = 96; z < 118; z += 3) { const x = roadX(z) - 4.6, y = TH(x, z), x2 = roadX(z + 3) - 4.6, y2 = TH(x2, z + 3), g = ctx.chunkFor(x, z); g.use(M.RUST, 0); g.tube(x, y - 0.2, z, x, y + 0.7, z, 0.05, 0.05, 4, C.metal); g.quad([x, y + 0.45, z], [x2, y2 + 0.45, z + 3], [x2, y2 + 0.72, z + 3], [x, y + 0.72, z], C.metal); g.quad([x2, y2 + 0.45, z + 3], [x, y + 0.45, z], [x, y + 0.72, z], [x2, y2 + 0.72, z + 3], C.metal); }
  co.addBox(roadX(107) - 4.6, 107, 0.1, 11.5, 0.05, TH(roadX(107) - 4.6, 107) - 1, TH(roadX(107) - 4.6, 107) + 0.8);
  { // just past the fallen tree: dropped gear from someone who ran the other way
    const z = FALLEN_TREE_Z - 9, x = roadX(z) + 1.2, y = TH(x, z), g = ctx.chunkFor(x, z);
    g.at(x, y + 0.05, z, 0.8, (q) => P.backpack(q, k3(C.teal, 1.2)));
    g.use(M.GENERIC, 0); for (let i = 0; i < 5; i++) g.at(x - 1 + r() * 2.4, y + 0.06, z - 1 + r() * 2.4, 0, (q) => P.paper(q, r));
    ctx.addPickup('decoy', x + 0.5, y + 0.06, z + 0.4); ctx.addNote('n_road', x - 0.45, y + 0.07, z - 0.2, 0.3);
    ctx.addZone('sighting_road', roadX(z - 4), z - 4, 10, { once: true });
  }
  ctx.addZone('radio_intro', TRUCK.x - 2.5, TRUCK.z - 12, 6, { once: true });
  ctx.addZone('arrive_gate', 0, 24, 7, { once: true });
  // ---- east trail markers ----
  const stake = (x, z, col) => { const y = TH(x, z), g = ctx.chunkFor(x, z); g.use(M.WOOD, 0); g.tube(x, y - 0.1, z, x + (r() - 0.5) * 0.1, y + 1.2, z, 0.03, 0.025, 4, C.wood); g.use(M.EMERG, 0.3); g.box(x, y + 1.1, z, 0.06, 0.16, 0.06, col); };
  for (let i = 0; i < TRAIL_E.length - 1; i++) for (let t = 0.15; t < 1; t += 0.4) stake(TRAIL_E[i][0] + (TRAIL_E[i + 1][0] - TRAIL_E[i][0]) * t + 1.5, TRAIL_E[i][1] + (TRAIL_E[i + 1][1] - TRAIL_E[i][1]) * t + 1.2, C.orange);
  for (let i = 0; i < TRAIL_N.length - 1; i++) for (let t = 0.2; t < 1; t += 0.45) stake(TRAIL_N[i][0] + (TRAIL_N[i + 1][0] - TRAIL_N[i][0]) * t + 1.6, TRAIL_N[i][1] + (TRAIL_N[i + 1][1] - TRAIL_N[i][1]) * t, [0.9, 0.9, 0.8]);
  // ---- Achter's camp and the cable tree ----
  {
    const { x, z } = ACHTER, y = TH(x, z), g = ctx.geo('cable-tree');
    snag(g, x + 2.5, y, z - 1.5, r, 1.7); co.addCircle(x + 2.5, z - 1.5, 0.55, y - 1, y + 10);
    // cables wound around the trunk and strung to neighbouring stakes; handsets hung like fruit
    g.use(M.GENERIC, 0);
    for (let i = 0; i < 14; i++) { const a = i * 0.9, a2 = a + 0.9, h = 0.6 + i * 0.42; g.tube(x + 2.5 + Math.cos(a) * 0.42, y + h, z - 1.5 + Math.sin(a) * 0.42, x + 2.5 + Math.cos(a2) * 0.4, y + h + 0.42, z - 1.5 + Math.sin(a2) * 0.4, 0.025, 0.025, 3, i % 3 ? C.cable : C.yellowCable); }
    const anchors = [];
    for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, d = 3.5 + r() * 3, ax = x + 2.5 + Math.cos(a) * d, az = z - 1.5 + Math.sin(a) * d, ay = TH(ax, az); anchors.push([ax, ay, az]); g.cable([x + 2.5, y + 3 + r() * 3.5, z - 1.5], [ax, ay + 0.1, az], 0.7, 0.02, i % 2 ? C.cable : C.yellowCable, 7); }
    for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = 0.8 + r() * 1.6, hx = x + 2.5 + Math.cos(a) * d, hz = z - 1.5 + Math.sin(a) * d, hy = y + 1.5 + r() * 2.2;
      g.use(M.GENERIC, 0); g.tube(hx, hy + 0.2, hz, hx - Math.cos(a) * d * 0.4, hy + 1.2 + r(), hz - Math.sin(a) * d * 0.4, 0.008, 0.008, 3, C.cable);
      g.at(hx, hy, hz, r() * 6, (q) => P.handRadio(q, i % 2 ? 0.9 : 0)); }
    // a ring of bent antenna rods planted in the soil
    for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283, d = 4.6, px = x + 2.5 + Math.cos(a) * d, pz = z - 1.5 + Math.sin(a) * d, py = TH(px, pz); g.use(M.RUST, 0); g.tube(px, py - 0.2, pz, px + Math.cos(a) * 0.5, py + 1.6 + r(), pz + Math.sin(a) * 0.5, 0.02, 0.008, 3, C.steel); }
    ctx.addLight(x + 2.5, y + 2.4, z - 1.5, LIGHT.sodium, 8, 0.7, { group: 'always', flicker: 0.8 });
    // collapsed tent, pack, jacket
    const c = ctx.chunkFor(x, z); c.use(M.GENERIC, 0);
    c.at(x - 2.2, y, z + 1.6, 0.6, (q) => { // ridge tent: one pole still standing, the far end collapsed
      const t = k3(C.orange, 0.7), sh = k3(t, 0.55), A = [0, 1.05, 0.95], Bq = [0.15, 0.22, -1.0]; // ridge: high front → sagging back
      const L0 = [-0.95, 0, 1.0], R0 = [0.95, 0, 1.0], L1 = [-1.0, 0, -1.2], R1 = [0.85, 0, -1.25], Lm = [-1.05, 0, -0.1], Rm = [1.0, 0, -0.15], Mid = [0.05, 0.5, -0.1];
      const two = (a, b, c2, d, col) => { q.quad(a, b, c2, d, col); q.quad(d, c2, b, a, k3(col, 0.45)); };
      two(L0, Lm, Mid, A, t); two(Lm, L1, Bq, Mid, k3(t, 0.8)); two(A, Mid, Rm, R0, sh); two(Mid, Bq, R1, Rm, k3(sh, 0.8));   // two slopes, each in two folds
      q.tri(L1, R1, Bq, k3(t, 0.6)); q.tri(R1, L1, Bq, k3(t, 0.3));                                                   // back wall
      two(L0, [-0.35, 0, 1.0], [-0.12, 0.62, 0.97], A, k3(t, 0.9)); two([0.5, 0, 1.6], R0, A, [0.3, 0.5, 1.3], k3(t, 0.65)); // door: one flap closed, one thrown open
      q.box(0, 0.012, -0.1, 1.7, 0.02, 2.0, [0.1, 0.12, 0.12]);                                                       // groundsheet
      q.blob(-0.25, 0.1, 0.2, 0.3, 0.1, 0.85, [0.1, 0.2, 0.26], r, { rings: 4, segs: 7, noise: 0.12 });                // sleeping bag
      q.use(M.METAL, 0); q.tube(0, 0, 0.97, 0, 1.08, 0.95, 0.014, 0.014, 4, C.steel); q.tube(0.2, 0.02, -1.05, 0.9, 0.05, -1.7, 0.014, 0.014, 4, C.steel); // standing pole, fallen pole
      for (const [gx, gz] of [[-1.5, 1.7], [1.5, 1.7], [0, 2.2]]) { q.tube(0, 1.05, 0.95, gx, 0.02, gz, 0.004, 0.004, 3, [0.5, 0.5, 0.45]); q.tube(gx, 0.14, gz, gx * 1.03, -0.05, gz * 1.02, 0.012, 0.006, 3, C.steel); } // guy lines + pegs
      q.use(M.GENERIC, 0); q.box(0.75, 0.09, 1.55, 0.1, 0.18, 0.1, [0.14, 0.15, 0.15]); q.box(0.75, 0.2, 1.55, 0.13, 0.03, 0.13, C.metalDark); // dead lantern
      q.box(1.05, 0.05, 1.2, 0.16, 0.1, 0.16, C.metal); q.box(1.3, 0.035, 1.42, 0.09, 0.07, 0.09, [0.55, 0.52, 0.45]); });  // stove, mug
    c.at(x - 0.3, y + 0.03, z + 0.6, 2.2, (q) => P.backpack(q));
    c.use(M.GENERIC, 0); c.blob(x + 0.5, y + 0.07, z + 0.2, 0.5, 0.08, 0.3, k3(C.teal, 1.1), r, { rings: 3, segs: 6, noise: 0.2 });
    ctx.addPickup('keycard', x + 0.5, y + 0.16, z + 0.2, { id: 'keycard', ry: 0.6 });
    ctx.addPickup('medkit', x - 1.0, y + 0.03, z + 1.0); ctx.addPickup('decoy', x - 0.2, y + 0.03, z - 0.5);
    ctx.addNote('n_achter', x - 0.5, y + 0.05, z + 1.3, 1.1);
    ctx.addZone('achter_site', x, z, 9, { once: true });
    ctx.addFixture('cable_tree', x + 2.5, y + 2, z - 1.5, { r: 0 });
  }
  // ---- helipad ----
  {
    const { x, z, y, r: R } = HELIPAD, g = ctx.geo('helipad');
    g.use(M.CONCRETE, 0);
    const n = 20; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, b = ((i + 1) / n) * 6.283; g.tri([x, y + 0.06, z], [x + Math.cos(b) * R, y + 0.06, z + Math.sin(b) * R], [x + Math.cos(a) * R, y + 0.06, z + Math.sin(a) * R], k3(C.concrete, 0.75 + (i % 2) * 0.06));
      g.quad([x + Math.cos(a) * R, y - 0.5, z + Math.sin(a) * R], [x + Math.cos(a) * R, y + 0.06, z + Math.sin(a) * R], [x + Math.cos(b) * R, y + 0.06, z + Math.sin(b) * R], [x + Math.cos(b) * R, y - 0.5, z + Math.sin(b) * R], C.concreteDark); }
    co.addFloor({ x0: x - R * 0.7, x1: x + R * 0.7, z0: z - R * 0.7, z1: z + R * 0.7, y: y + 0.06, surface: 'concrete' });
    g.use(M.GENERIC, 0);
    for (let i = 0; i < 28; i++) { if (i % 2) continue; const a = (i / 28) * 6.283, b = ((i + 1) / 28) * 6.283, r0 = R - 1.3, r1 = R - 0.9; g.quad([x + Math.cos(a) * r0, y + 0.068, z + Math.sin(a) * r0], [x + Math.cos(b) * r0, y + 0.068, z + Math.sin(b) * r0], [x + Math.cos(b) * r1, y + 0.068, z + Math.sin(b) * r1], [x + Math.cos(a) * r1, y + 0.068, z + Math.sin(a) * r1], k3(C.hazard, 0.8)); }
    g.box(x - 1.3, y + 0.068, z, 0.5, 0.01, 4.2, C.white); g.box(x + 1.3, y + 0.068, z, 0.5, 0.01, 4.2, C.white); g.box(x, y + 0.068, z, 2.2, 0.01, 0.5, C.white);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.39, lx = x + Math.cos(a) * (R - 0.35), lz = z + Math.sin(a) * (R - 0.35); g.use(M.METAL, 0); g.cyl(lx, y + 0.06, lz, 0.12, 0.09, 0.07, 6, C.metalDark); g.use(M.LAMP, 0.9); g.cyl(lx, y + 0.18, lz, 0.06, 0.06, 0.03, 6, [0.4, 1, 0.6]); if (i % 3 === 0) ctx.addLight(lx, y + 0.6, lz, [0.3, 1, 0.55], 9, 0.8); }
    // windsock, flare locker, bench and procedure board at the trail head (east side)
    const wx = x + R + 2.5, wz = z - 3, wy = TH(wx, wz);
    g.use(M.METAL, 0); g.cyl(wx, wy, wz, 5.5, 0.05, 0.035, 5, C.white); g.use(M.FOLIAGE, 0);
    g.tri3([wx, wy + 5.4, wz], [wx, wy + 4.9, wz], [wx + 1.6, wy + 5.0, wz + 0.5], [0, 0, 1], [0, 0, 1], [0, 0, 1], C.orange, C.orange, C.white, 0, 0, 1); g.tri3([wx, wy + 4.9, wz], [wx, wy + 5.4, wz], [wx + 1.6, wy + 5.0, wz + 0.5], [0, 0, -1], [0, 0, -1], [0, 0, -1], C.orange, C.orange, C.white, 0, 0, 1);
    const bx = x + R + 1.4, bz = z + 2.2, by = TH(bx, bz);
    g.at(bx, by, bz, -Math.PI / 2, (q) => { q.use(M.METAL, 0); q.box(0, 0.55, 0, 0.9, 1.1, 0.45, C.red); q.box(0, 0.6, 0.23, 0.8, 0.9, 0.02, k3(C.red, 0.8)); q.at(0, 0.75, 0.245, 0, (m) => { m.use(M.GENERIC, 0); P.text(m, 'FUSEES', 0, 0.08, 0.08, C.white, 'center'); P.text(m, 'DE BALISAGE', 0, -0.08, 0.06, C.white, 'center'); }); });
    co.addBox(bx, bz, 0.25, 0.48, 0, by - 1, by + 1.3);
    ctx.addFixture('flare_box', bx - 0.4, by + 0.8, bz, { r: 1.9 });
    ctx.addFixture('flare_spot', x, y + 0.3, z, { r: 2.6 });
    ctx.addFixture('heli_board', x + 3, y + 1.2, z + 1.2, { r: 3.2 });
    g.at(bx + 0.2, by, bz - 2.4, -Math.PI / 2, (q) => { q.use(M.METAL, 0); q.cyl(-0.7, 0, 0, 1.9, 0.035, 0.035, 5, C.metal); q.cyl(0.7, 0, 0, 1.9, 0.035, 0.035, 5, C.metal); q.at(0, 1.45, 0.04, 0, (m) => P.sign(m, 1.7, 0.9, C.tealDark, ['HELISURFACE H7', 'BALISER AVANT', 'TOUTE APPROCHE'], C.white, 0.09)); });
    ctx.addNote('n_pad', bx - 0.35, by + 1.12, bz - 0.1, 0.4);
    ctx.addPickup('medkit', bx - 0.5, by + 0.02, bz + 0.9);
    ctx.addZone('helipad', x, z, R + 1, {});
  }
  // helicopter (dynamic, hidden until the finale)
  {
    const h = new Geo(); h.use(M.METAL, 0);
    h.blob(0, 0, 0.4, 1.1, 1.0, 2.4, C.orange, r, { rings: 5, segs: 8, noise: 0.03 });
    h.tube(0, 0.2, -1.6, 0, 0.5, -6.4, 0.35, 0.12, 6, C.orange, { caps: true }); h.box(0, 1.1, -6.4, 0.08, 1.2, 0.6, C.white);
    h.use(M.GLASS, 0); h.box(0, 0.15, 2.2, 1.3, 0.8, 0.7, C.glass);
    h.use(M.METAL, 0); for (const s of [-1, 1]) { h.tube(s * 0.95, -1.35, -1.3, s * 0.95, -1.35, 1.9, 0.05, 0.05, 5, C.metalDark); h.tube(s * 0.6, -0.8, 0.9, s * 0.95, -1.35, 0.9, 0.04, 0.04, 4, C.metalDark); h.tube(s * 0.6, -0.8, -0.6, s * 0.95, -1.35, -0.6, 0.04, 0.04, 4, C.metalDark); }
    h.cyl(0, 0.9, 0.2, 0.5, 0.12, 0.08, 6, C.metalDark);
    h.use(M.EMERG, 1); h.box(0, -0.9, 1.6, 0.3, 0.14, 0.3, C.lampWarm); h.box(0, 1.75, -6.4, 0.1, 0.1, 0.1, C.lampRed);
    ctx.addDyn('heli', h, HELIPAD.x, HELIPAD.y + 60, HELIPAD.z, 0, { visible: false, noShadow: true });
    const rot = new Geo(); rot.use(M.METAL, 0); for (let i = 0; i < 4; i++) rot.at(0, 0, 0, i * Math.PI / 2, (q) => q.box(0, 0, 2.7, 0.24, 0.03, 5.2, C.metalDark));
    ctx.addDyn('heli_rotor', rot, HELIPAD.x, HELIPAD.y + 61.45, HELIPAD.z, 0, { visible: false, noShadow: true });
  }
  void mat4;
}
