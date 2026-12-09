// Technical building: exterior shell, roof plant, and the furnished interior
// (hall, break room, locker room, corridor, control room, server room, stairwell).
import { M } from '../render/meshbuilder.js';
import { mat4 } from '../core/math.js';
import { C, LIGHT } from './palette.js';
import { BUILDING as B, UNDER_Y } from './layout.js';
import * as P from './props.js';

const k3 = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export const STAIR = { x0: 15.3, x1: 17.7, zTop: -27, zBot: -34.6 };

export function buildBuilding(ctx) {
  const co = ctx.coll, r = ctx.rnd, F = B.floor, H = B.h, { x0, x1, z0, z1 } = B;
  const ext = ctx.geo('building-ext'), g = ctx.geo('building-int', { interior: true });
  const wall = C.panel, th = 0.3;

  // ---------- exterior shell ----------
  ext.use(M.CONCRETE, 0);
  ext.slab(x0 - 0.5, -0.4, z0 - 0.5, x1 + 0.5, F - 0.02, z1 + 0.5, C.concreteDark);             // plinth
  ext.use(M.GENERIC, 0);
  const win = (a, b) => ({ a, b, y0: F + 1.0, y1: F + 2.2 });
  // south wall (z1): windows + main door at x 5.4..6.6
  P.wallRun(ext, co, x0, z1, x1, z1, F, H, th, wall, [win(1.5, 4.5), { a: 11.4, b: 12.6, y0: F, y1: F + 2.15 }, win(18, 21)]);
  // north wall (z0): control room panorama window
  P.wallRun(ext, co, x0, z0, x1, z0, F, H, th, wall, [win(2, 10)]);
  // west wall (x0): emergency exit at z -31.6..-30.6
  P.wallRun(ext, co, x0, z0, x0, z1, F, H, th, wall, [{ a: 2.4, b: 3.4, y0: F, y1: F + 2.15 }]);
  P.wallRun(ext, co, x1, z0, x1, z1, F, H, th, wall, []);
  // livery: teal band, dark skirt, window mullions
  for (const [ax, az, bx, bz] of [[x0, z1 + 0.16, x1, z1 + 0.16], [x0, z0 - 0.16, x1, z0 - 0.16]]) { ext.box((ax + bx) / 2, H - 0.35, az, bx - ax + 0.34, 0.5, 0.02, C.teal); ext.box((ax + bx) / 2, F + 0.25, az, bx - ax + 0.34, 0.5, 0.02, C.panelDark); }
  for (const xx of [x0 - 0.16, x1 + 0.16]) { ext.box(xx, H - 0.35, (z0 + z1) / 2, 0.02, 0.5, z1 - z0 + 0.34, C.teal); ext.box(xx, F + 0.25, (z0 + z1) / 2, 0.02, 0.5, z1 - z0 + 0.34, C.panelDark); }
  ext.use(M.METAL, 0);
  const mull = (xa, xb, z) => { for (let x = xa; x <= xb + 0.01; x += 1) ext.box(x, F + 1.6, z, 0.05, 1.2, 0.08, C.metalDark); ext.box((xa + xb) / 2, F + 1.6, z, xb - xa, 0.05, 0.08, C.metalDark); };
  mull(x0 + 1.5, x0 + 4.5, z1); mull(x0 + 18, x0 + 21, z1); mull(x0 + 2, x0 + 10, z0);
  // roof: slab, parapet, plant
  ext.use(M.CONCRETE, 0); ext.slab(x0 - 0.3, H, z0 - 0.3, x1 + 0.3, H + 0.18, z1 + 0.3, C.concreteDark);
  ext.use(M.METAL, 0);
  ext.box((x0 + x1) / 2, H + 0.38, z1 + 0.25, x1 - x0 + 0.6, 0.4, 0.08, C.panelDark); ext.box((x0 + x1) / 2, H + 0.38, z0 - 0.25, x1 - x0 + 0.6, 0.4, 0.08, C.panelDark);
  ext.box(x0 - 0.25, H + 0.38, (z0 + z1) / 2, 0.08, 0.4, z1 - z0 + 0.6, C.panelDark); ext.box(x1 + 0.25, H + 0.38, (z0 + z1) / 2, 0.08, 0.4, z1 - z0 + 0.6, C.panelDark);
  for (const [x, z] of [[2, -22], [12, -29]]) { ext.box(x, H + 0.75, z, 2.2, 1.1, 1.6, C.panel); for (let i = 0; i < 6; i++) ext.box(x, H + 0.4 + i * 0.14, z + 0.81, 2.0, 0.04, 0.03, C.metalDark); ext.cyl(x, H + 1.3, z, 0.12, 0.6, 0.6, 10, C.metalDark, { caps: true }); }
  ext.at(-3, H + 0.18, -30, 2.4, (q) => { q.use(M.METAL, 0); q.cyl(0, 0, 0, 1.4, 0.05, 0.05, 5, C.metal); q.at(0, 1.5, 0, 0, (m) => P.dish(m, 0.8), -0.5); });
  ext.at(15, H + 0.18, -21, -0.7, (q) => { q.use(M.METAL, 0); q.cyl(0, 0, 0, 2.6, 0.04, 0.04, 5, C.metal); q.at(0, 2.5, 0, 0, (m) => P.yagi(m, 1.4)); });
  for (const x of [7, 8.2]) ext.cyl(x, H + 0.18, -32, 0.9, 0.12, 0.12, 6, C.metal, { caps: true });
  // entrance: canopy, lamp, badge reader, station name
  ext.use(M.METAL, 0); ext.box(6, F + 2.5, z1 + 0.9, 3.2, 0.1, 1.8, C.tealDark);
  ext.tube(4.6, F, z1 + 1.7, 4.6, F + 2.5, z1 + 1.7, 0.04, 0.04, 5, C.metal); ext.tube(7.4, F, z1 + 1.7, 7.4, F + 2.5, z1 + 1.7, 0.04, 0.04, 5, C.metal);
  ext.at(6, F + 2.42, z1 + 0.9, 0, (q) => P.ceilingLight(q, 0.8, M.LAMP, C.lampWarm)); ctx.addLight(6, F + 2.1, z1 + 1.1, LIGHT.warm, 10, 1.4);
  ext.at(6, F + 2.85, z1 + 0.17, 0, (q) => P.sign(q, 4.4, 0.5, C.tealDark, ['HALDEN-7 - BATIMENT TECHNIQUE'], C.white, 0.13));
  ext.use(M.METAL, 0); ext.box(7.0, F + 1.25, z1 + 0.19, 0.16, 0.24, 0.06, C.metalDark); ext.use(M.LAMP, 1); ext.box(7.0, F + 1.31, z1 + 0.225, 0.05, 0.03, 0.01, [1, 0.2, 0.1]);
  ext.use(M.CONCRETE, 0); ext.slab(4.8, -0.2, z1 + 0.5, 7.2, F - 0.02, z1 + 2.2, C.concrete);
  co.addFloor({ x0: 4.8, x1: 7.2, z0: z1, z1: z1 + 2.2, y: F - 0.02, surface: 'concrete' });
  ctx.addFixture('badge_reader', 7.0, F + 1.25, z1 + 0.4, { r: 1.8 });
  // emergency exit step + sign (west)
  ext.slab(x0 - 1.6, -0.2, -31.9, x0 - 0.15, F - 0.02, -30.3, C.concrete); co.addFloor({ x0: x0 - 1.6, x1: x0, z0: -31.9, z1: -30.3, y: F - 0.02, surface: 'concrete' });
  ext.at(x0 - 0.17, F + 2.4, -31.1, -Math.PI / 2, (q) => P.sign(q, 1.2, 0.3, [0.1, 0.4, 0.2], ['ISSUE DE SECOURS'], C.white, 0.07));
  // lit windows glow (thin emissive strips at the lintels read as interior light once power returns)
  ext.use(M.LAMP, 0.35);
  ext.box(x0 + 3, F + 2.26, z1 - 0.1, 3, 0.05, 0.05, C.lampCold); ext.box(x0 + 19.5, F + 2.26, z1 - 0.1, 3, 0.05, 0.05, C.lampCold); ext.box(x0 + 6, F + 2.26, z0 + 0.1, 8, 0.05, 0.05, C.lampCold);

  // ---------- floors / ceiling ----------
  g.use(M.CONCRETE, 0);
  const fl = k3(C.floor, 0.9);
  g.slab(x0, F - 0.05, z0, STAIR.x0, F, z1, fl, { skip: 'b' }); g.slab(STAIR.x0, F - 0.05, STAIR.zTop, x1, F, z1, fl, { skip: 'b' });
  co.addFloor({ x0, x1: STAIR.x0, z0, z1, y: F, surface: 'lino' }); co.addFloor({ x0: STAIR.x0, x1, z0: STAIR.zTop, z1, y: F, surface: 'lino' });
  g.use(M.GENERIC, 0); g.slab(x0, H - 0.15, z0, x1, H - 0.1, z1, k3(C.panel, 0.7), { skip: 't' });
  co.addHole(14, -34, 18, -26);
  // floor guide stripe (amber) from the entrance to the control room: wayfinding
  g.box(6, F + 0.004, -21.5, 0.12, 0.006, 5, k3(C.amber, 0.7)); g.box(3.3, F + 0.004, -25, 5.5, 0.006, 0.12, k3(C.amber, 0.7));

  // ---------- partitions ----------
  const iw = k3(C.panel, 0.92), t2 = 0.15, top = H - 0.15;
  const DADO = { dado: { h: 1.05, col: k3(C.tealDark, 0.9), rail: k3(C.panelDark, 0.7) } };
  const door = (a, b) => ({ a, b, y0: F, y1: F + 2.15 });
  P.wallRun(g, co, x0, -24, x1, -24, F, top, t2, iw, [door(10.5, 13.5)], DADO);                       // hall <-> corridor (wide opening)
  P.wallRun(g, co, 2, -24, 2, z1, F, top, t2, iw, [door(2.5, 3.5)], DADO);                            // break room
  P.wallRun(g, co, 10, -24, 10, z1, F, top, t2, iw, [door(2.5, 3.5)], DADO);                          // locker room
  P.wallRun(g, co, x0, -26, x1, -26, F, top, t2, iw, [door(6, 7), door(14.5, 15.5), door(19, 20)], DADO); // control / server / stairs
  P.wallRun(g, co, 6, z0, 6, -26, F, top, t2, iw, [{ a: 2, b: 6, y0: F + 1.1, y1: F + 2.1 }], DADO);    // control | server (observation window)
  P.wallRun(g, co, 12, z0, 12, -26, F, top, t2, iw, [], DADO);
  // same dado on the inside face of the outer walls, split around the two outside doors
  { const dc = DADO.dado.col, rc = DADO.dado.rail, e = 0.16, h = 1.05; g.use(M.GENERIC, 0);
    const runX = (a, b, z) => { g.box((a + b) / 2, F + h / 2, z, b - a, h, 0.02, dc); g.box((a + b) / 2, F + h, z, b - a, 0.05, 0.035, rc); };
    const runZ = (a, b, x) => { g.box(x, F + h / 2, (a + b) / 2, 0.02, h, b - a, dc); g.box(x, F + h, (a + b) / 2, 0.035, 0.05, b - a, rc); };
    runX(x0 + e, x1 - e, z0 + e); runX(x0 + e, 5.3, z1 - e); runX(6.7, x1 - e, z1 - e);
    runZ(z0 + e, z1 - e, x1 - e); runZ(z0 + e, -31.7, x0 + e); runZ(-30.5, z1 - e, x0 + e); }
  // skirting + door frames
  g.use(M.METAL, 0);
  for (const [dx, dz, ry, w] of [[0.5, -26, 0, 1], [9, -26, 0, 1], [13.5, -26, 0, 1], [2, -21, Math.PI / 2, 1], [10, -21, Math.PI / 2, 1], [6, z1, 0, 1.2], [x0, -31.1, Math.PI / 2, 1]]) g.at(dx, F, dz, ry, (q) => P.doorFrame(q, w, C.tealDark));

  // ---------- doors ----------
  ctx.addDoor({ id: 'door_main', x: 5.4, y: F, z: z1, w: 1.2, rot: 0, swing: -1.6, style: 'window', col: C.teal, locked: 'badge' });
  ctx.addDoor({ id: 'door_exit', x: x0, y: F, z: -31.6, w: 1.0, rot: -Math.PI / 2, swing: -1.6, style: 'hazard', col: [0.1, 0.35, 0.2], locked: 'inside' });
  ctx.addDoor({ id: 'door_break', x: 2, y: F, z: -21.5, w: 1.0, rot: -Math.PI / 2, swing: 1.5 });
  ctx.addDoor({ id: 'door_locker', x: 10, y: F, z: -21.5, w: 1.0, rot: -Math.PI / 2, swing: -1.5 });
  ctx.addDoor({ id: 'door_control', x: 0, y: F, z: -26, w: 1.0, rot: 0, swing: 1.5, style: 'window' });
  ctx.addDoor({ id: 'door_server', x: 8.5, y: F, z: -26, w: 1.0, rot: 0, swing: 1.5 });
  ctx.addDoor({ id: 'door_stairs', x: 13, y: F, z: -26, w: 1.0, rot: 0, swing: 1.5, style: 'hazard' });

  const furn = (x, z, hx, hz, h = 1.0) => co.addBox(x, z, hx, hz, 0, F, F + h, 'furn');
  const lightAt = (x, z, range = 8, o = {}) => { g.at(x, top - 0.03, z, o.ry || 0, (q) => P.ceilingLight(q, 1.2, M.LAMP, C.lampCold, o.broken ? 0.05 : 0.75)); if (!o.broken) ctx.addLight(x, top - 0.5, z, LIGHT.cold, range, o.i || 1.1, { flicker: o.flicker || 0.02 }); };

  // ---------- entrance hall ----------
  lightAt(6, -21, 8, { flicker: 0.35 });
  g.at(8.6, F, -19.0, Math.PI, (q) => { P.desk(q, 1.8, 0.7); q.at(-0.2, 0.76, 0, 0, (m) => P.monitor(m, false)); }); furn(8.6, -19, 0.9, 0.38, 0.85);
  g.at(3.0, F, -18.6, 0, (q) => { q.use(M.GENERIC, 0); q.box(0, 0.25, 0, 0.9, 0.5, 0.5, C.cloth); q.box(1.0, 0.25, 0, 0.9, 0.5, 0.5, C.cloth); q.box(0.5, 0.65, -0.2, 1.9, 0.5, 0.1, C.cloth); }); furn(3.5, -18.6, 1.0, 0.3, 0.6);
  g.at(9.9, F + 1.6, -22.8, -Math.PI / 2, (q) => P.sign(q, 1.5, 0.9, C.panelDark, ['VESTIAIRE >', '< REPOS', 'CONTROLE ^'], C.white, 0.09));
  g.at(2.6, F, -23.3, 0.4, (q) => P.crate(q, 0.6, r)); g.at(3.3, F, -23.4, 1.2, (q) => P.crate(q, 0.5, r)); furn(2.9, -23.35, 0.6, 0.35, 0.6);
  g.use(M.GENERIC, 0); for (let i = 0; i < 6; i++) g.at(4 + r() * 4, F + 0.003, -23.5 + r() * 4, 0, (q) => P.paper(q, r));
  // ---------- break room (west) ----------
  lightAt(-2, -21, 8);
  g.at(-3.6, F, -19.2, 0, (q) => P.bunk(q)); furn(-3.6, -19.2, 1.0, 0.48, 1.9); g.at(-3.6, F, -22.9, 0, (q) => P.bunk(q)); furn(-3.6, -22.9, 1.0, 0.48, 1.9);
  g.at(-0.2, F, -21.0, 0.1, (q) => { P.table(q, 1.4, 0.8); q.use(M.GENERIC, 0); q.cyl(0.3, 0.77, 0.1, 0.1, 0.04, 0.035, 6, C.white, { caps: true }); q.cyl(-0.3, 0.77, -0.2, 0.1, 0.04, 0.035, 6, C.teal, { caps: true }); q.box(-0.1, 0.78, 0.2, 0.24, 0.02, 0.18, C.white); }); furn(-0.2, -21, 0.72, 0.42, 0.85);
  g.at(0.5, F, -20.1, 2.5, (q) => P.chair(q)); g.at(-0.9, F, -21.8, -0.6, (q) => P.chair(q, 0.2));
  // whiteboard on the west wall with the shift rota (the locker code clue lives here)
  g.at(x0 + 0.17, F + 1.5, -21, Math.PI / 2, (q) => { q.use(M.GENERIC, 0); q.box(0, 0, -0.01, 2.2, 1.2, 0.02, C.white); q.use(M.METAL, 0); q.box(0, -0.63, 0.02, 2.2, 0.05, 0.06, C.metal);
    q.use(M.GENERIC, 0); q.push(mat4.trs(mat4.create(), 0, 0, 0.004)); P.text(q, 'ROULEMENT', -1.0, 0.38, 0.09, C.tealDark); P.text(q, 'I.VARGA  JOUR', -1.0, 0.2, 0.06, C.black); P.text(q, 'T.REYL   NUIT', -1.0, 0.08, 0.06, C.black); P.text(q, 'N.ACHTER RELEVE', -1.0, -0.04, 0.06, C.black);
    P.text(q, 'ANNIV. TOMAS', 0.1, -0.28, 0.07, C.red); P.text(q, '17/03 !', 0.3, -0.42, 0.09, C.red); q.pop(); });
  ctx.addNote('n_board', -0.1, F + 0.8, -20.85, 0.4);
  ctx.addPickup('medkit', -3.6, F + 0.6, -19.2); ctx.addPickup('battery', -0.5, F + 0.8, -21.2);
  // kitchenette
  g.at(1.4, F, -18.55, 0, (q) => { q.use(M.METAL, 0); q.box(0, 0.45, 0, 1.0, 0.9, 0.55, C.metal); q.box(0, 1.7, 0.08, 1.0, 0.6, 0.35, C.panelDark); q.box(0.2, 1.0, 0, 0.3, 0.22, 0.3, C.black); }); furn(1.4, -18.55, 0.5, 0.3, 2);
  // ---------- locker room (east) ----------
  lightAt(14, -21, 8, { broken: true });
  ctx.addLight(14, F + 2.3, -21, LIGHT.red, 6, 0.7, { group: 'always' }); g.at(14, top - 0.03, -19.4, 0, (q) => P.ceilingLight(q, 0.5, M.EMERG, C.lampRed, 0.5));
  for (let i = 0; i < 6; i++) g.at(17.55, F, -18.6 - i * 0.5, -Math.PI / 2, (q) => P.locker(q, i === 3 ? C.hazard : C.tealDark)); furn(17.55, -19.85, 0.28, 1.55, 2);
  // Varga's secured locker (keypad) on the north wall
  g.at(11.2, F, -23.6, 0, (q) => { P.locker(q, C.panelDark, 0.7); q.use(M.METAL, 0); q.box(0.2, 1.25, 0.27, 0.14, 0.2, 0.03, C.black); q.use(M.EMERG, 0.7); q.box(0.2, 1.38, 0.287, 0.03, 0.02, 0.005, C.amber);
    q.use(M.GENERIC, 0); q.push(mat4.trs(mat4.create(), 0, 1.62, 0.262)); P.text(q, 'I.VARGA', 0, 0, 0.05, C.white, 'center'); q.pop(); }); furn(11.2, -23.6, 0.37, 0.28, 2);
  ctx.addFixture('locker_keypad', 11.3, F + 1.25, -23.2, { r: 1.7 });
  ctx.addNote('n_locker', 11.02, F + 1.05, -23.32, 0, true);
  g.at(12.8, F, -18.6, 0, (q) => { q.use(M.WOOD, 0); q.box(0, 0.42, 0, 1.6, 0.06, 0.4, C.wood); q.use(M.METAL, 0); q.box(-0.7, 0.2, 0, 0.05, 0.4, 0.36, C.metalDark); q.box(0.7, 0.2, 0, 0.05, 0.4, 0.36, C.metalDark); }); furn(12.8, -18.6, 0.8, 0.22, 0.5);
  g.at(15.5, F, -23.3, 0.2, (q) => P.shelf(q, r, 1.6, 1.9, 0.45)); furn(15.5, -23.3, 0.8, 0.28, 2);
  g.use(M.GENERIC, 0); g.box(13.2, F + 0.06, -21.5, 0.3, 0.12, 0.12, k3(C.woodDark, 0.7)); g.box(13.6, F + 0.06, -21.3, 0.3, 0.12, 0.12, k3(C.woodDark, 0.7)); g.box(12.6, F + 0.5, -18.6, 0.45, 0.1, 0.3, C.orange);
  ctx.addPickup('decoy', 15.4, F + 0.82, -23.3);
  // ---------- corridor ----------
  ctx.addLight(4, F + 2.6, -25, LIGHT.red, 7, 0.75, { group: 'always' }); g.at(4, top - 0.03, -25, 0, (q) => P.ceilingLight(q, 0.5, M.EMERG, C.lampRed, 0.5));
  lightAt(13, -25, 7, { flicker: 0.5 }); lightAt(-3, -25, 7);
  P.pipeRun(g, x0 + 0.2, top - 0.25, -25.75, x1 - 0.2, top - 0.25, -25.75, 0.05, C.metal);
  g.use(M.GENERIC, 0); g.cable([x0 + 0.3, top - 0.12, -24.3], [x1 - 0.3, top - 0.12, -24.3], 0.05, 0.03, C.cable, 12);
  g.at(17.4, F, -25, 0, (q) => { q.use(M.METAL, 0); q.box(0, 0.6, 0, 0.5, 1.2, 0.5, C.red); }); furn(17.4, -25, 0.26, 0.26, 1.3);
  g.at(-5.2, F, -25.5, 0, (q) => P.drum(q, r, C.panelDark));
  g.at(13.5, F + 2.4, -25.9, 0, (q) => P.sign(q, 1.2, 0.3, C.hazard, ['GALERIE -1'], C.black, 0.08));
  g.at(0.5, F + 2.4, -25.9, 0, (q) => P.sign(q, 1.2, 0.3, C.tealDark, ['CONTROLE'], C.white, 0.08));
  g.at(9, F + 2.4, -25.9, 0, (q) => P.sign(q, 1.2, 0.3, C.tealDark, ['SERVEURS'], C.white, 0.08));
  // ---------- control room (north-west) ----------
  lightAt(-2, -30, 9, { i: 0.9 }); lightAt(3, -30, 9, { broken: true });
  // main transmitter console along the north window
  g.at(0, F, -33.1, 0, (q) => {
    q.use(M.METAL, 0); q.box(0, 0.45, 0, 7.5, 0.9, 0.9, C.panelDark); q.push(mat4.rotateX(mat4.trs(mat4.create(), 0, 0.98, 0.1), -0.45)); q.box(0, 0, 0, 7.5, 0.05, 0.8, C.metalDark);
    for (let i = 0; i < 30; i++) { q.use(M.SCREEN, 0.9); q.box(-3.5 + (i % 15) * 0.5, 0.03, -0.2 + Math.floor(i / 15) * 0.3, 0.04, 0.02, 0.04, i % 4 ? C.screen : C.amber); }
    q.pop();
    for (const [x, on, lines] of [[-2.6, true, ['RELAIS HORS LIGNE', 'FUSIBLES 0/3', 'LIGNE -1 COUPEE']], [-1.2, true, ['RX 1420.4', 'ECHO +0.00S', '> ECHO -4.21S', '> ECHO -9.80S']], [1.2, false], [2.6, true, ['PORTAIL N: FERME', 'HELISURFACE: --']]]) q.at(x, 0.9, -0.2, 0, (m) => P.monitor(m, on, lines));
    q.at(0, 0.9, -0.15, 0, (m) => { m.use(M.METAL, 0); m.box(0, 0.25, 0, 1.2, 0.5, 0.3, C.black); m.use(M.SCREEN, 0.5); m.box(0, 0.32, 0.153, 0.9, 0.2, 0.004, [0.05, 0.2, 0.15]); m.use(M.GENERIC, 0); m.cyl(0.3, 0.12, 0.15, 0.0, 0, 0, 3, C.black);
      m.push(mat4.rotateX(mat4.trs(mat4.create(), -0.35, 0.12, 0.16), Math.PI / 2)); m.use(M.METAL, 0); m.cyl(0, 0, 0, 0.05, 0.07, 0.06, 10, C.steel, { caps: true }); m.pop(); m.push(mat4.rotateX(mat4.trs(mat4.create(), 0.35, 0.12, 0.16), Math.PI / 2)); m.cyl(0, 0, 0, 0.05, 0.05, 0.045, 10, C.red, { caps: true }); m.pop(); });
  });
  furn(0, -33.1, 3.8, 0.5, 1.4);
  ctx.addFixture('console', 0, F + 1.2, -32.4, { r: 2.0 });
  ctx.addLight(0, F + 1.5, -32.2, LIGHT.screen, 5, 0.8, { flicker: 0.1 });
  for (const [x, ry] of [[-2.2, 3.0], [0.4, 3.4], [2.5, 2.7]]) g.at(x, F, -31.6, ry, (q) => P.chair(q, x === 2.5 ? 0.5 : 0));
  g.at(-5.2, F, -28.5, Math.PI / 2, (q) => { P.desk(q, 1.8, 0.7); q.at(0.1, 0.76, 0, 0, (m) => P.monitor(m, true, ['JOURNAL', 'I.VARGA'])); q.at(-0.55, 0.76, 0.1, 0, (m) => P.paper(m, r)); }); furn(-5.2, -28.5, 0.4, 0.9, 0.85);
  ctx.addNote('n_varga_ctrl', -5.15, F + 0.8, -27.85, 1.2);
  g.at(4.6, F, -27.0, Math.PI, (q) => P.shelf(q, r, 2.2, 2.0, 0.45)); furn(4.6, -27, 1.1, 0.28, 2);
  // wall map of the site + frequency card
  g.at(-2.5, F + 1.7, -26.1, Math.PI, (q) => { q.use(M.GENERIC, 0); q.box(0, 0, -0.01, 1.8, 1.1, 0.02, k3(C.paper, 0.85)); q.push(mat4.trs(mat4.create(), 0, 0, 0.004)); q.box(0, 0, 0, 1.0, 0.7, 0.002, k3(C.moss, 1.4)); q.box(0.05, -0.05, 0.001, 0.3, 0.2, 0.002, C.panelDark); q.box(-0.25, -0.2, 0.001, 0.06, 0.06, 0.002, C.red); q.box(-0.4, -0.45, 0.001, 0.14, 0.14, 0.002, C.hazard); P.text(q, 'HALDEN-7 PLAN DE SITE', 0, 0.42, 0.06, C.black, 'center'); P.text(q, 'H', -0.4, -0.48, 0.07, C.black, 'center'); q.pop(); });
  g.use(M.GENERIC, 0); g.cable([1.5, F + 0.02, -32.6], [5.4, F + 0.02, -28], 0, 0.03, C.cable, 8); g.cable([-3, F + 0.02, -32.6], [-5.7, F + 0.02, -30], 0, 0.025, C.yellowCable, 6);
  ctx.addPickup('battery', -5.3, F + 0.8, -29.1);
  // ---------- server room ----------
  ctx.addLight(9, F + 1.4, -30, LIGHT.screen, 6, 0.9, { flicker: 0.2 });
  for (let i = 0; i < 4; i++) { g.at(7.2, F, -27.4 - i * 1.5, Math.PI / 2, (q) => P.rack(q, r)); g.at(10.9, F, -27.4 - i * 1.5, -Math.PI / 2, (q) => P.rack(q, r)); }
  furn(7.05, -29.65, 0.45, 2.7, 2.1); furn(11.05, -29.65, 0.45, 2.7, 2.1);
  g.use(M.METAL, 0); for (let z = -33.4; z < -26.4; z += 0.6) g.box(9, F + 0.006, z, 2.6, 0.012, 0.5, k3(C.metalDark, 1.3));
  g.at(9, F, -33.5, 0, (q) => { P.table(q, 1.4, 0.6); q.at(0, 0.78, 0, 0, (m) => P.monitor(m, true, ['ANALYSE SIGNAL', 'CORRELATION 0.998', 'DELAI NEGATIF'])); }); furn(9, -33.5, 0.7, 0.32, 0.85);
  ctx.addNote('n_server', 9.45, F + 0.8, -33.4, -0.3);
  // ---------- stairwell ----------
  lightAt(13.6, -30, 7, { flicker: 0.6, i: 0.8 });
  g.at(12.25, F + 1.6, -30, Math.PI / 2, (q) => P.sign(q, 1.6, 0.5, C.hazard, ['GALERIE TECHNIQUE', 'NIVEAU -1'], C.black, 0.08));
  // stairs (visual steps; physics uses a ramp)
  const steps = 24, run = (STAIR.zTop - STAIR.zBot) / steps, rise = (F - UNDER_Y) / steps;
  g.use(M.CONCRETE, 0);
  for (let i = 0; i < steps; i++) { const zs = STAIR.zTop - i * run, y = F - (i + 1) * rise; g.slab(STAIR.x0, UNDER_Y - 0.3, zs - run, STAIR.x1, y + rise * 0.999, zs, k3(C.concrete, 0.8 + (i % 2) * 0.08), { skip: 'b' }); }
  co.addFloor({ x0: STAIR.x0, x1: STAIR.x1, z0: STAIR.zBot, z1: STAIR.zTop, y: UNDER_Y, y2: F, axis: 'z', surface: 'metal' });
  // shaft walls below floor level + rails
  g.slab(STAIR.x0 - 0.3, UNDER_Y, STAIR.zBot + 0.6, STAIR.x0, F - 0.05, STAIR.zTop, C.concreteDark); g.slab(STAIR.x1, UNDER_Y, STAIR.zBot + 0.6, STAIR.x1 + 0.3, F - 0.05, STAIR.zTop, C.concreteDark);
  g.slab(STAIR.x0 - 0.3, -2.4, z0 - 0.75, STAIR.x1 + 0.3, F - 0.05, z0 - 0.15, C.concreteDark);
  co.addBox(STAIR.x0 - 0.15, (STAIR.zBot + 0.6 + STAIR.zTop) / 2, 0.15, (STAIR.zTop - STAIR.zBot - 0.6) / 2, 0, UNDER_Y - 1, F - 0.3, 'wall'); co.addBox(STAIR.x1 + 0.15, (STAIR.zBot + 0.6 + STAIR.zTop) / 2, 0.15, (STAIR.zTop - STAIR.zBot - 0.6) / 2, 0, UNDER_Y - 1, F - 0.3, 'wall');
  g.use(M.METAL, 0);
  g.tube(STAIR.x0 - 0.05, F + 1.0, STAIR.zTop, STAIR.x0 - 0.05, F + 1.0, z0 + 0.3, 0.03, 0.03, 4, C.hazard); g.tube(STAIR.x0 - 0.05, F + 0.5, STAIR.zTop, STAIR.x0 - 0.05, F + 0.5, z0 + 0.3, 0.02, 0.02, 4, C.hazard);
  for (let z = STAIR.zTop; z > z0 + 0.2; z -= 1.3) g.tube(STAIR.x0 - 0.05, F, z, STAIR.x0 - 0.05, F + 1.0, z, 0.025, 0.025, 4, C.hazard);
  co.addBox(STAIR.x0 - 0.05, (STAIR.zTop + z0) / 2, 0.06, (STAIR.zTop - z0) / 2, 0, F - 0.2, F + 1.2, 'rail');
  ctx.addLight(16.5, -1.6, -31, LIGHT.red, 7, 0.8, { group: 'always' }); g.use(M.EMERG, 0.6); g.box(STAIR.x1 - 0.04, -1.3, -31, 0.06, 0.1, 0.3, C.lampRed);
  g.at(12.6, F, -33.2, 0, (q) => { P.crate(q, 0.8, r); q.at(0.1, 0.8, 0, 0.5, (m) => P.crate(m, 0.5, r)); }); furn(12.7, -33.2, 0.45, 0.45, 1.4);
}
