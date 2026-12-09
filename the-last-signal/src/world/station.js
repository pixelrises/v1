// Station compound exterior: fence, gates, guardhouse, generator shed, containers, vehicles, antenna tower.
import { Geo, M } from '../render/meshbuilder.js';
import { mat4 } from '../core/math.js';
import { C, LIGHT } from './palette.js';
import { COMPOUND as CP, GUARD, GEN_SHED as GS, TOWER, HATCH, GATE_N, BREACH } from './layout.js';
import * as P from './props.js';

const k3 = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

function fenceRun(ctx, ax, az, bx, bz) {
  const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 3)), dx = (bx - ax) / len, dz = (bz - az) / len;
  for (let i = 0; i < n; i++) {
    const t0 = (i / n) * len, t1 = ((i + 1) / n) * len, x0 = ax + dx * t0, z0 = az + dz * t0, x1 = ax + dx * t1, z1 = az + dz * t1;
    const g = ctx.chunkFor((x0 + x1) / 2, (z0 + z1) / 2); g.use(M.RUST, 0);
    g.tube(x0, -0.2, z0, x0, 2.5, z0, 0.045, 0.045, 4, C.metal);
    if (i === n - 1) g.tube(x1, -0.2, z1, x1, 2.5, z1, 0.045, 0.045, 4, C.metal);
    g.tube(x0, 0.25, z0, x1, 0.25, z1, 0.025, 0.025, 3, C.metal); g.tube(x0, 2.15, z0, x1, 2.15, z1, 0.025, 0.025, 3, C.metal);
    const bars = Math.round((t1 - t0) / 0.3);
    for (let b = 1; b < bars; b++) { const t = b / bars, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; g.tube(x, 0.1, z, x, 2.3 + (b % 2) * 0.06, z, 0.012, 0.012, 3, k3(C.metal, 0.8), { flat: true }); }
    g.use(M.GENERIC, 0); g.cable([x0, 2.5, z0], [x1, 2.5, z1], 0.06, 0.008, C.cable, 3);
  }
  ctx.coll.addBox((ax + bx) / 2, (az + bz) / 2, len / 2, 0.08, Math.atan2(dz, dx), -1, 3.2, 'fence');
}

function gateLeaf(g, w) { // local: hinge at origin, extends +X
  g.use(M.RUST, 0);
  g.box(w / 2, 0.15, 0, w, 0.08, 0.06, C.metal); g.box(w / 2, 2.2, 0, w, 0.08, 0.06, C.metal);
  g.box(0.04, 1.2, 0, 0.08, 2.2, 0.08, C.metal); g.box(w - 0.04, 1.2, 0, 0.08, 2.2, 0.08, C.metal);
  for (let x = 0.3; x < w - 0.1; x += 0.3) g.tube(x, 0.15, 0, x, 2.2, 0, 0.014, 0.014, 3, k3(C.metal, 0.8), { flat: true });
  g.tube(0.04, 0.2, 0, w - 0.04, 2.15, 0, 0.02, 0.02, 3, C.metal);
  g.use(M.GENERIC, 0); g.box(w / 2, 1.25, 0.03, 0.9, 0.3, 0.02, C.hazard);
}

function guardhouse(ctx) {
  const g = ctx.chunkFor(7, 12), co = ctx.coll, { x0, x1, z0, z1 } = GUARD, h = 2.6, th = 0.14;
  g.use(M.CONCRETE, 0); g.slab(x0 - 0.3, -0.2, z0 - 0.3, x1 + 0.3, 0.08, z1 + 0.3, C.concreteDark);
  ctx.coll.addFloor({ x0: x0 - 0.3, x1: x1 + 0.3, z0: z0 - 0.3, z1: z1 + 0.3, y: 0.08, surface: 'concrete' });
  g.use(M.GENERIC, 0);
  P.wallRun(g, co, x0, z0, x1, z0, 0.08, h, th, C.panel, [{ a: 1, b: 3, y0: 1.0, y1: 2.0 }]);
  P.wallRun(g, co, x0, z1, x1, z1, 0.08, h, th, C.panel, [{ a: 1, b: 3, y0: 1.0, y1: 2.0 }]);
  P.wallRun(g, co, x1, z0, x1, z1, 0.08, h, th, C.panel, []);
  P.wallRun(g, co, x0, z0, x0, z1, 0.08, h, th, C.panel, [{ a: 1.4, b: 2.4, y0: 0.08, y1: 2.15 }, { a: 2.8, b: 3.6, y0: 1.0, y1: 2.0 }]);
  g.box((x0 + x1) / 2, h + 0.06, (z0 + z1) / 2, x1 - x0 + 0.9, 0.12, z1 - z0 + 0.9, C.tealDark);
  g.box((x0 + x1) / 2, 2.35, z1 + 0.075, x1 - x0, 0.3, 0.02, C.teal); g.box((x0 + x1) / 2, 2.35, z0 - 0.075, x1 - x0, 0.3, 0.02, C.teal);
  g.at(x1 - 0.5, 0.08, z0 + 2, -Math.PI / 2, (q) => { P.desk(q, 2.2, 0.7); q.at(0.3, 0.76, 0, 0, (m) => P.monitor(m, false)); q.at(-0.6, 0.76, 0.05, 0, (m) => P.paper(m, ctx.rnd)); });
  g.at(x1 - 1.4, 0.08, z0 + 1.7, 2.2, (q) => P.chair(q, 0.3));
  g.at(x0 + 0.6, 0.08, z0 + 0.35, 0, (q) => P.locker(q, C.tealDark));
  g.at((x0 + x1) / 2, h - 0.04, (z0 + z1) / 2, 0, (q) => P.ceilingLight(q, 0.9, M.LAMP, C.lampWarm));
  ctx.addLight((x0 + x1) / 2, 2.3, (z0 + z1) / 2, LIGHT.warm, 7, 1.3);
  g.at(x0 - 0.08, 1.75, z0 + 0.8, -Math.PI / 2, (q) => P.sign(q, 1.1, 0.36, C.tealDark, ['ACCUEIL'], C.white, 0.11));
  co.addBox(x1 - 0.5, z0 + 2, 0.38, 1.1, 0, 0, 0.85, 'furn'); co.addBox(x0 + 0.6, z0 + 0.35, 0.25, 0.27, 0, 0, 2);
  ctx.addNote('n_guard', x1 - 0.55, 0.86, z0 + 1.5, 0.3);
  ctx.addPickup('battery', x1 - 0.5, 0.86, z0 + 2.9);
  ctx.addPickup('decoy', x1 - 0.45, 0.86, z0 + 2.3);
}

function generatorShed(ctx) {
  const g = ctx.chunkFor(30, -5), co = ctx.coll, { x0, x1, z0, z1 } = GS, h = 3.0, th = 0.12, wall = k3(C.panelDark, 1.1);
  g.use(M.CONCRETE, 0); g.slab(x0 - 0.4, -0.2, z0 - 0.4, x1 + 0.4, 0.06, z1 + 0.4, C.concreteDark);
  co.addFloor({ x0: x0 - 0.4, x1: x1 + 0.4, z0: z0 - 0.4, z1: z1 + 0.4, y: 0.06, surface: 'concrete' });
  g.use(M.RUST, 0);
  P.wallRun(g, co, x0, z0, x1, z0, 0.06, h, th, wall, []); P.wallRun(g, co, x0, z1, x1, z1, 0.06, h, th, wall, []);
  P.wallRun(g, co, x1, z0, x1, z1, 0.06, h, th, wall, [{ a: 3, b: 5, y0: 2.0, y1: 2.6 }]);
  P.wallRun(g, co, x0, z0, x0, z1, 0.06, h, th, wall, [{ a: 3, b: 5, y0: 0.06, y1: 2.3 }]);
  for (let x = x0 + 0.5; x < x1; x += 0.5) { g.box(x, 1.5, z0 - 0.07, 0.08, 2.9, 0.03, k3(wall, 0.8)); g.box(x, 1.5, z1 + 0.07, 0.08, 2.9, 0.03, k3(wall, 0.8)); }
  g.push(mat4.rotateZ(mat4.trs(mat4.create(), (x0 + x1) / 2, h + 0.25, (z0 + z1) / 2), 0.07)); g.box(0, 0, 0, x1 - x0 + 0.8, 0.1, z1 - z0 + 0.8, k3(C.rust, 0.8)); g.pop();
  // open double doors
  g.at(x0, 0.06, z0 + 3, Math.PI / 2 + 1.9, (q) => P.doorLeaf(q, 1.0, C.tealDark, 'hazard')); g.at(x0, 0.06, z0 + 5, -Math.PI / 2 - 1.9, (q) => P.doorLeaf(q, 1.0, C.tealDark, 'hazard'));
  g.at(x0 - 0.07, 2.62, z0 + 4, -Math.PI / 2, (q) => P.sign(q, 1.9, 0.34, C.hazard, ['GROUPE ELECTROGENE'], C.black, 0.1));
  // generator set: skid, engine block, alternator, radiator, control panel on the west face
  const gx = 30.4, gz = -5;
  g.use(M.METAL, 0); g.box(gx, 0.16, gz, 1.5, 0.2, 3.4, C.metalDark);
  g.use(M.RUST, 0); g.box(gx, 0.85, gz - 0.3, 1.2, 1.2, 2.0, C.teal); g.box(gx, 0.75, gz + 1.2, 1.0, 1.0, 0.9, k3(C.teal, 0.8));
  g.use(M.METAL, 0); g.box(gx, 0.9, gz - 1.5, 1.3, 1.3, 0.2, C.metalDark);
  for (let i = 0; i < 9; i++) g.box(gx, 0.4 + i * 0.12, gz - 1.61, 1.2, 0.04, 0.03, C.metal);
  g.cyl(gx + 0.3, 1.45, gz - 0.6, 1.9, 0.07, 0.07, 6, k3(C.rust, 0.7)); g.cyl(gx + 0.3, 3.3, gz - 0.6, 0.4, 0.1, 0.1, 6, C.metalDark, { caps: true });
  g.box(gx - 0.25, 1.52, gz + 0.2, 0.5, 0.14, 0.5, C.metalDark); // fuel filler housing
  g.use(M.GENERIC, 0); g.cyl(gx - 0.25, 1.59, gz + 0.2, 0.05, 0.07, 0.07, 8, C.hazard, { caps: true });
  // control panel (faces west / -X)
  const px = gx - 0.62;
  g.use(M.METAL, 0); g.box(px, 1.05, gz - 0.2, 0.06, 0.9, 1.9, C.metalDark);
  g.at(px - 0.04, 1.42, gz - 0.2, -Math.PI / 2, (q) => { q.use(M.GENERIC, 0); P.text(q, '1 VANNE  2 STARTER  3 CONTACT  4 LANCEUR', 0, 0, 0.045, C.hazard, 'center'); });
  // 1 fuel valve (red wheel), 2 choke pull, 3 ignition key switch, 4 starter handle
  g.push(mat4.rotateZ(mat4.trs(mat4.create(), px - 0.04, 1.0, gz - 0.95), Math.PI / 2)); P.valve(g, C.red); g.pop();
  g.use(M.METAL, 0); g.tube(px - 0.03, 1.05, gz - 0.4, px - 0.16, 1.05, gz - 0.4, 0.018, 0.018, 5, C.steel); g.box(px - 0.18, 1.05, gz - 0.4, 0.04, 0.09, 0.09, C.black);
  g.box(px - 0.05, 1.05, gz + 0.1, 0.04, 0.14, 0.14, C.metal); g.use(M.GENERIC, 0); g.box(px - 0.08, 1.05, gz + 0.1, 0.03, 0.03, 0.08, C.amber);
  g.use(M.METAL, 0); g.box(px - 0.05, 0.95, gz + 0.6, 0.05, 0.2, 0.16, C.metal); g.tube(px - 0.08, 0.95, gz + 0.6, px - 0.2, 0.85, gz + 0.6, 0.012, 0.012, 4, C.black); g.box(px - 0.22, 0.83, gz + 0.6, 0.04, 0.05, 0.13, C.red);
  g.at(px - 0.04, 0.74, gz - 0.95, -Math.PI / 2, (q) => { q.use(M.GENERIC, 0); P.text(q, '1', 0, 0, 0.06, C.white, 'center'); });
  g.at(px - 0.04, 0.82, gz - 0.4, -Math.PI / 2, (q) => { q.use(M.GENERIC, 0); P.text(q, '2', 0, 0, 0.06, C.white, 'center'); });
  g.at(px - 0.04, 0.82, gz + 0.1, -Math.PI / 2, (q) => { q.use(M.GENERIC, 0); P.text(q, '3', 0, 0, 0.06, C.white, 'center'); });
  g.at(px - 0.04, 0.66, gz + 0.6, -Math.PI / 2, (q) => { q.use(M.GENERIC, 0); P.text(q, '4', 0, 0, 0.06, C.white, 'center'); });
  // status lamp + cables
  g.use(M.LAMP, 1); g.box(px - 0.04, 1.3, gz + 0.6, 0.02, 0.07, 0.07, [0.3, 1, 0.4]);
  g.use(M.GENERIC, 0); g.cable([gx, 1.4, gz + 1.5], [gx, 2.7, z1 - 0.2], 0.25, 0.03, C.cable); g.cable([gx + 0.4, 1.3, gz + 1.5], [x1 - 0.3, 2.2, z1 - 0.3], 0.4, 0.025, C.yellowCable);
  co.addBox(gx, gz, 0.78, 1.75, 0, 0, 2.2, 'gen');
  ctx.addFixture('gen_fuel', gx - 0.5, 1.5, gz + 0.2, { r: 1.9 });
  ctx.addFixture('gen_valve', px - 0.1, 1.0, gz - 0.95, { r: 1.7 }); ctx.addFixture('gen_choke', px - 0.15, 1.05, gz - 0.4, { r: 1.7 });
  ctx.addFixture('gen_switch', px - 0.1, 1.05, gz + 0.1, { r: 1.7 }); ctx.addFixture('gen_starter', px - 0.2, 0.9, gz + 0.6, { r: 1.7 });
  // workbench, shelves, fuel drums, wall lamp
  g.at(x0 + 1.6, 0.06, z0 + 0.55, 0, (q) => { P.table(q, 2.2, 0.8); q.at(0.5, 0.78, 0, 0, (m) => P.paper(m, ctx.rnd)); q.use(M.METAL, 0); q.box(-0.6, 0.86, 0, 0.5, 0.18, 0.3, C.red); });
  co.addBox(x0 + 1.6, z0 + 0.55, 1.1, 0.42, 0, 0, 0.9, 'furn');
  g.at(x0 + 1.3, 0.06, z1 - 0.4, Math.PI, (q) => P.shelf(q, ctx.rnd, 1.8, 2.0, 0.5)); co.addBox(x0 + 1.3, z1 - 0.4, 0.9, 0.28, 0, 0, 2.1);
  for (const [dx, dz] of [[x1 - 0.7, z1 - 0.7], [x1 - 0.7, z1 - 1.4], [x1 - 1.4, z1 - 0.6]]) { g.at(dx, 0.06, dz, 0, (q) => P.drum(q, ctx.rnd, C.red)); co.addCircle(dx, dz, 0.3, 0, 1); }
  g.at(x1 - 0.07, 2.5, z0 + 1.3, -Math.PI / 2, (q) => P.wallLamp(q)); ctx.addLight(x1 - 0.9, 2.3, z0 + 1.6, LIGHT.sodium, 9, 1.5, { flicker: 0.15 });
  g.at(x0 - 0.07, 2.2, z0 + 1.2, -Math.PI / 2, (q) => P.wallLamp(q)); ctx.addLight(x0 - 1.2, 2.1, z0 + 1.2, LIGHT.sodium, 11, 1.4);
  // external fuel tank on the east side + conduit to the technical building
  g.use(M.RUST, 0); g.push(mat4.rotateX(mat4.trs(mat4.create(), x1 + 1.3, 1.0, z0 + 1.2), Math.PI / 2)); g.cyl(0, 0, 0, 3.2, 0.6, 0.6, 10, C.panel, { caps: true }); g.pop();
  g.use(M.METAL, 0); g.box(x1 + 1.3, 0.25, z0 + 1.8, 1.0, 0.5, 0.2, C.metalDark); g.box(x1 + 1.3, 0.25, z0 + 3.8, 1.0, 0.5, 0.2, C.metalDark);
  co.addBox(x1 + 1.3, z0 + 2.8, 0.65, 1.7, 0, 0, 1.7);
  P.pipeRun(g, x0 - 0.1, 0.12, z0 + 1, 18.2, 0.12, -17, 0.06, C.metalDark, false);
  ctx.addNote('n_gen', x0 + 2.1, 0.86, z0 + 0.55, 0.2);
  ctx.addPickup('battery', x0 + 1.2, 0.3, z1 - 0.45);
}

function containers(ctx) {
  const g = ctx.chunkFor(-30, 3), co = ctx.coll, r = ctx.rnd;
  const box = (x0, z0, x1, z1, y0, col, open, cc = co) => {
    const co = cc; const h = 2.5; g.use(M.RUST, 0);
    g.slab(x0, y0, z0, x1, y0 + 0.12, z1, k3(col, 0.6)); g.slab(x0, y0 + h, z0, x1, y0 + h + 0.08, z1, col);
    P.wallRun(g, co, x0, z0, x1, z0, y0, y0 + h, 0.08, col, []); P.wallRun(g, co, x0, z1, x1, z1, y0, y0 + h, 0.08, col, []);
    P.wallRun(g, co, x0, z0, x0, z1, y0, y0 + h, 0.08, col, []);
    if (!open) P.wallRun(g, co, x1, z0, x1, z1, y0, y0 + h, 0.08, col, []);
    for (let x = x0 + 0.3; x < x1; x += 0.3) { g.box(x, y0 + h / 2, z0 - 0.05, 0.1, h - 0.3, 0.03, k3(col, 0.82)); g.box(x, y0 + h / 2, z1 + 0.05, 0.1, h - 0.3, 0.03, k3(col, 0.82)); }
    for (const [cx, cz] of [[x0, z0], [x0, z1], [x1, z0], [x1, z1]]) g.box(cx, y0 + h / 2, cz, 0.14, h + 0.1, 0.14, k3(col, 0.7));
  };
  box(-33, 1.8, -27, 4.2, 0, C.teal, true);
  co.addFloor({ x0: -33, x1: -27, z0: 1.8, z1: 4.2, y: 0.12, surface: 'metal' });
  g.at(-27, 0, 1.8, -Math.PI / 2 + 2.0, (q) => P.doorLeaf(q, 1.2, C.teal)); g.at(-27, 0, 4.2, Math.PI / 2 - 2.2, (q) => P.doorLeaf(q, 1.2, C.teal));
  g.at(-26.96, 2.1, 3, Math.PI / 2, (q) => { q.use(M.GENERIC, 0); P.text(q, 'C-2 CARBURANT', 0, 0, 0.12, C.white, 'center'); });
  box(-34, 5.2, -28, 7.6, 0, k3(C.rust, 1.2), false);
  g.push(mat4.rotateY(mat4.trs(mat4.create(), -31, 2.58, 5.9), 0.22)); g.push(mat4.trs(mat4.create(), 31, 0, -5.9)); box(-34, 4.7, -28, 7.1, 0, C.hazard, false, null); g.pop(); g.pop();
  g.at(-32.3, 0.12, 2.3, 0, (q) => P.shelf(q, r, 1.2, 1.9, 0.45)); co.addBox(-32.3, 2.3, 0.6, 0.25, 0, 0, 2);
  g.at(-30.4, 0.12, 3.7, 0.3, (q) => P.crate(q, 0.7, r)); co.addBox(-30.4, 3.7, 0.4, 0.4, 0, 0, 0.9);
  g.at(-31.5, 0.12, 3.75, 0, (q) => P.jerrycan(q, k3(C.red, 0.6))); g.at(-31.9, 0.12, 3.8, 0.5, (q) => P.jerrycan(q, k3(C.red, 0.5)));
  g.at(-29.2, 2.35, 3, 0, (q) => P.ceilingLight(q, 0.6, M.EMERG, C.lampRed, 0.5)); ctx.addLight(-29.5, 2.1, 3, LIGHT.red, 6, 0.8, { group: 'always' });
  ctx.addPickup('fuel', -29.3, 0.12, 2.35, { ry: 0.4 });
  ctx.addPickup('decoy', -30.4, 0.84, 3.7); ctx.addPickup('battery', -32.3, 0.8, 2.3);
  ctx.addNote('n_decoy', -30.2, 0.84, 3.55, 1.0);
  // yard clutter
  for (const [x, z, s] of [[-25, 6.5, 0.9], [-24.1, 6.2, 0.6], [-24.9, 6.6, 0.55]]) { g.at(x, s > 0.8 ? 0 : (s === 0.55 ? 0.9 : 0), z, r() * 3, (q) => P.crate(q, s, r)); if (s > 0.56) co.addBox(x, z, s / 2, s / 2, 0, 0, s + 0.1); }
}

function tower(ctx) {
  const g = ctx.geo('tower', { cullRadiusPad: 0 }), co = ctx.coll, { x: tx, z: tz } = TOWER, H = 38, B = 3, T = 0.55;
  const leg = (sx, sz, y) => { const f = y / H; return [tx + sx * (B - (B - T) * f), y, tz + sz * (B - (B - T) * f)]; };
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  g.use(M.RUST, 0);
  for (const [sx, sz] of corners) {
    const a = leg(sx, sz, 0), b = leg(sx, sz, H);
    g.tube(a[0], a[1], a[2], b[0], b[1], b[2], 0.11, 0.06, 5, C.metal);
    g.use(M.CONCRETE, 0); g.box(a[0], 0.1, a[2], 0.9, 0.6, 0.9, C.concrete); g.use(M.RUST, 0);
    co.addBox(a[0], a[2], 0.45, 0.45, 0, -1, 1.2); co.addCircle(a[0], a[2], 0.2, -1, 9);
  }
  for (let y = 0; y < H; y += 4) {
    const y2 = Math.min(H, y + 4);
    for (let i = 0; i < 4; i++) {
      const c0 = corners[i], c1 = corners[(i + 1) % 4], a0 = leg(c0[0], c0[1], y), a1 = leg(c1[0], c1[1], y), b0 = leg(c0[0], c0[1], y2), b1 = leg(c1[0], c1[1], y2);
      const col = y % 8 === 0 ? k3(C.red, 0.9) : C.white;
      g.tube(b0[0], b0[1], b0[2], b1[0], b1[1], b1[2], 0.04, 0.04, 3, col);
      if (y === 8 && i === 2) continue; // ladder access bay
      g.tube(a0[0], a0[1], a0[2], b1[0], b1[1], b1[2], 0.035, 0.035, 3, col); g.tube(a1[0], a1[1], a1[2], b0[0], b0[1], b0[2], 0.035, 0.035, 3, col);
    }
  }
  // work platform at 9 m
  const py = 9, hs = 2.2;
  g.use(M.METAL, 0); g.box(tx, py - 0.04, tz, hs * 2, 0.08, hs * 2, C.metalDark);
  for (let i = -4; i <= 4; i++) g.box(tx + i * 0.5, py + 0.005, tz, 0.04, 0.01, hs * 2, C.metal);
  for (const [sx, sz, lx, lz] of [[0, -1, hs, 0], [0, 1, hs, 0], [-1, 0, 0, hs], [1, 0, 0, hs]]) {
    const cx = tx + sx * hs, cz = tz + sz * hs;
    if (sz === 1) { // south side has the ladder gap
      g.box(cx - 1.4, py + 1.05, cz, 1.6, 0.05, 0.05, C.hazard); g.box(cx + 1.4, py + 1.05, cz, 1.6, 0.05, 0.05, C.hazard);
      g.box(cx - 1.4, py + 0.55, cz, 1.6, 0.04, 0.04, C.hazard); g.box(cx + 1.4, py + 0.55, cz, 1.6, 0.04, 0.04, C.hazard);
      co.addBox(cx - 1.4, cz, 0.8, 0.06, 0, py - 0.5, py + 1.3); co.addBox(cx + 1.4, cz, 0.8, 0.06, 0, py - 0.5, py + 1.3); co.addBox(cx, cz + 0.25, 0.7, 0.06, 0, py - 0.5, py + 1.3);
    } else {
      g.box(cx, py + 1.05, cz, lx * 2 + 0.05, 0.05, lz * 2 + 0.05, C.hazard); g.box(cx, py + 0.55, cz, lx * 2 + 0.04, 0.04, lz * 2 + 0.04, C.hazard);
      co.addBox(cx, cz, lx + 0.06, lz + 0.06, 0, py - 0.5, py + 1.3);
    }
  }
  for (const [sx, sz] of corners) g.box(tx + sx * hs, py + 0.55, tz + sz * hs, 0.06, 1.1, 0.06, C.hazard);
  co.addFloor({ x0: tx - hs, x1: tx + hs, z0: tz - hs, z1: tz + hs, y: py, surface: 'metal' });
  // ladder (south face)
  const lz = tz + B + 0.05;
  for (const s of [-0.22, 0.22]) g.tube(tx + s, 0, lz, tx + s, py + 1.1, tz + hs + 0.12, 0.025, 0.025, 4, C.hazard);
  for (let y = 0.3; y < py + 0.9; y += 0.3) { const f = y / (py + 1.1), z = lz + (tz + hs + 0.12 - lz) * f; g.tube(tx - 0.22, y, z, tx + 0.22, y, z, 0.015, 0.015, 3, C.metal); }
  ctx.addFixture('tower_ladder_bottom', tx, 1.2, lz + 0.3, { r: 2.0 }); ctx.addFixture('tower_ladder_top', tx, py + 0.9, tz + hs - 0.2, { r: 1.8 });
  // antennas
  g.at(tx + 1.9, 14, tz + 1.9, Math.PI * 0.25, (q) => P.dish(q, 1.3)); g.at(tx - 1.7, 19, tz + 1.4, -Math.PI * 0.3, (q) => P.dish(q, 0.9, C.panel)); g.at(tx + 1.2, 23, tz - 1.4, Math.PI * 0.8, (q) => P.dish(q, 1.1));
  for (let i = 0; i < 4; i++) g.at(tx, 27 + i * 2.2, tz, i * 1.57 + 0.4, (q) => q.at(0, 0, 0.8, 0, (m) => P.yagi(m, 1.8)));
  g.use(M.RUST, 0); g.tube(tx, H, tz, tx, H + 5, tz, 0.05, 0.02, 4, C.metal);
  g.use(M.EMERG, 1); g.blob(tx, H + 5.1, tz, 0.22, 0.22, 0.22, C.lampRed, ctx.rnd, { rings: 3, segs: 6, noise: 0 });
  g.blob(tx + 0.5, 20, tz + 0.9, 0.1, 0.1, 0.1, C.lampRed, ctx.rnd, { rings: 3, segs: 5, noise: 0 });
  ctx.addLight(tx, H + 5, tz, LIGHT.red, 26, 2.0, { group: 'beacon', id: 'beacon' });
  // feed cables down the tower and across to the building roof
  g.use(M.GENERIC, 0); g.cable([tx + 0.4, 26, tz + 0.4], [tx + 1.2, 1.2, tz + 3.2], 0.3, 0.03, C.cable, 8); g.cable([tx + 0.6, 12, tz + 0.6], [-6, 3.6, -31], 1.6, 0.03, C.cable, 10);
  // relay junction cabinet at the south-east footing
  const jx = tx + 2.2, jz = tz + 4.2;
  g.use(M.METAL, 0); g.box(jx, 0.95, jz, 0.9, 1.5, 0.45, C.panel); g.box(jx, 0.1, jz, 1.1, 0.2, 0.6, C.concrete);
  g.box(jx, 1.0, jz + 0.235, 0.74, 1.2, 0.02, C.panelDark);
  for (let i = 0; i < 3; i++) { g.use(M.METAL, 0); g.box(jx - 0.22 + i * 0.22, 1.2, jz + 0.25, 0.12, 0.3, 0.03, C.black); }
  g.at(jx, 1.56, jz + 0.25, 0, (q) => { q.use(M.GENERIC, 0); P.text(q, 'RELAIS - FUSIBLES', 0, 0, 0.05, C.hazard, 'center'); });
  g.use(M.LAMP, 1); g.box(jx + 0.3, 0.7, jz + 0.25, 0.05, 0.05, 0.02, [1, 0.25, 0.1]);
  co.addBox(jx, jz, 0.5, 0.27, 0, 0, 1.8);
  ctx.addFixture('fusebox', jx, 1.1, jz + 0.5, { r: 1.9 });
  for (let i = 0; i < 3; i++) { const fg = new Geo(); fg.use(M.BONE, 0); fg.cyl(0, -0.11, 0, 0.22, 0.04, 0.04, 8, C.white, { caps: true }); fg.use(M.GENERIC, 0); fg.cyl(0, -0.02, 0, 0.04, 0.043, 0.043, 8, C.amber); ctx.addDyn('fuse_slot_' + i, fg, jx - 0.22 + i * 0.22, 1.2, jz + 0.28, 0, { visible: false }); }
  // platform dressing: Varga's harness still clipped to the rail, cut feed line
  g.use(M.GENERIC, 0); g.cable([tx - hs, py + 1.05, tz - 0.6], [tx - hs + 0.5, py + 0.1, tz - 0.3], 0.2, 0.02, C.hazard, 5);
  g.box(tx - hs + 0.6, py + 0.08, tz - 0.3, 0.5, 0.12, 0.4, C.orange); g.box(tx - hs + 0.9, py + 0.1, tz + 0.3, 0.3, 0.18, 0.12, k3(C.woodDark, 0.8)); g.box(tx - hs + 0.9, py + 0.1, tz + 0.5, 0.3, 0.18, 0.12, k3(C.woodDark, 0.8));
  g.cable([tx + 1.5, py + 3, tz - 1.5], [tx + 1.0, py + 0.05, tz - 1.2], 0.1, 0.035, C.cable, 4);
  ctx.addNote('n_varga_top', tx - hs + 0.9, py + 0.02, tz - 0.9, 0.8);
  ctx.addPickup('fuse', tx - hs + 0.55, py + 0.15, tz - 0.3, { id: 'fuse_tower', ry: 0 });
  ctx.addPickup('battery', tx + 1.2, py + 0.02, tz + 0.9);
  ctx.addLight(tx, py + 2.2, tz, LIGHT.red, 9, 0.9, { group: 'always' });
  g.use(M.EMERG, 0.6); g.box(tx, py + 3.9, tz + 1.7, 0.2, 0.1, 0.1, C.lampRed);
}

function hatch(ctx) {
  const g = ctx.chunkFor(HATCH.x, HATCH.z), { x, z } = HATCH;
  g.use(M.CONCRETE, 0);
  g.box(x, 0.12, z - 0.95, 2.1, 0.5, 0.25, C.concrete); g.box(x, 0.12, z + 0.95, 2.1, 0.5, 0.25, C.concrete); g.box(x - 0.95, 0.12, z, 0.25, 0.5, 1.7, C.concrete); g.box(x + 0.95, 0.12, z, 0.25, 0.5, 1.7, C.concrete);
  g.use(M.GENERIC, 0); g.box(x, 0.03, z, 1.7, 0.04, 1.7, C.black);
  ctx.coll.addBox(x, z, 1.05, 1.05, 0, -0.5, 0.75, 'hatch');
  const lid = new Geo(); lid.use(M.RUST, 0); lid.box(0.85, 0.03, 0, 1.7, 0.07, 1.7, C.hazard); lid.box(0.85, 0.08, 0, 1.5, 0.03, 0.12, C.metalDark); lid.box(1.5, 0.1, 0, 0.1, 0.06, 0.4, C.metalDark);
  ctx.addDyn('hatch_lid', lid, x - 0.85, 0.38, z, 0);
  g.at(x + 1.3, 0, z - 1.2, 0.5, (q) => { q.use(M.METAL, 0); q.cyl(0, 0, 0, 1.3, 0.03, 0.03, 4, C.metal); q.at(0, 1.25, 0.03, 0, (m) => P.sign(m, 0.9, 0.34, C.hazard, ['GALERIE', 'TECHNIQUE'], C.black, 0.07)); });
  ctx.addFixture('hatch_top', x, 0.6, z, { r: 2.2 });
}

export function buildStation(ctx) {
  const co = ctx.coll, r = ctx.rnd;
  // perimeter fence with south gate, north gate and the east breach
  fenceRun(ctx, CP.x0, CP.z1, -3, CP.z1); fenceRun(ctx, 3, CP.z1, CP.x1, CP.z1);
  fenceRun(ctx, CP.x1, CP.z1, CP.x1, BREACH.z + 2.2); fenceRun(ctx, CP.x1, BREACH.z - 2.2, CP.x1, CP.z0);
  fenceRun(ctx, CP.x1, CP.z0, GATE_N.x + 3, CP.z0); fenceRun(ctx, GATE_N.x - 3, CP.z0, CP.x0, CP.z0);
  fenceRun(ctx, CP.x0, CP.z0, CP.x0, CP.z1);
  { // breach: bars torn outward, flattened panel, snagged cloth
    const g = ctx.chunkFor(46, -12); g.use(M.RUST, 0);
    for (let i = 0; i < 9; i++) { const z = BREACH.z - 2 + i * 0.5; g.tube(45, 0.1, z, 45.4 + r() * 1.6, 0.25 + r() * 1.1, z + (r() - 0.5), 0.012, 0.012, 3, C.metal); }
    g.tube(45, 2.15, BREACH.z - 2.2, 46.3, 0.5, BREACH.z - 0.6, 0.025, 0.025, 3, C.metal); g.tube(45, 2.15, BREACH.z + 2.2, 46.0, 0.9, BREACH.z + 0.9, 0.025, 0.025, 3, C.metal);
    g.use(M.GENERIC, 0); g.box(45.6, 0.6, BREACH.z + 0.9, 0.3, 0.25, 0.02, C.orange);
  }
  { // south gate: west leaf nearly shut, east leaf forced open inward
    const g = ctx.chunkFor(0, 17);
    g.use(M.RUST, 0); g.box(-3, 1.35, 18, 0.2, 2.7, 0.2, C.metalDark); g.box(3, 1.35, 18, 0.2, 2.7, 0.2, C.metalDark);
    g.at(-3, 0, 18, 0.12, (q) => gateLeaf(q, 2.95)); co.addBox(-1.55, 17.82, 1.5, 0.1, -0.12, -1, 3, 'fence');
    g.at(3, 0, 18, Math.PI - 1.35, (q) => gateLeaf(q, 2.95)); co.addBox(2.68, 16.55, 1.5, 0.1, 1.35 - Math.PI, -1, 3, 'fence');
    g.at(-5.6, 1.5, 18.08, 0, (q) => P.sign(q, 2.6, 1.0, C.tealDark, ['HALDEN-7', 'STATION RELAIS', 'ACCES RESTREINT'], C.white, 0.15));
    g.at(5.2, 1.6, 18.08, 0, (q) => P.sign(q, 1.5, 0.5, C.hazard, ['DANGER', 'RAYONNEMENT RF'], C.black, 0.09));
    // barrier arm, snapped
    g.use(M.METAL, 0); g.box(4.2, 0.55, 20.5, 0.4, 1.1, 0.4, C.hazard); g.tube(4.2, 1.0, 20.5, 2.2, 2.6, 20.6, 0.05, 0.04, 5, C.white); co.addBox(4.2, 20.5, 0.25, 0.25, 0, -1, 1.2);
  }
  { // north gate (sliding, motorised: opens from the control room once power is back)
    const lg = new Geo(); gateLeaf(lg, 6);
    const d = ctx.addDyn('gate_n', lg, GATE_N.x - 3, 0, GATE_N.z, 0);
    d.collider = co.addBox(GATE_N.x, GATE_N.z, 3, 0.12, 0, -1, 3, 'gate');
    const g = ctx.chunkFor(GATE_N.x, GATE_N.z + 1);
    g.use(M.METAL, 0); g.box(GATE_N.x + 3.6, 0.5, GATE_N.z + 0.6, 0.7, 1.0, 0.5, C.panelDark); g.use(M.LAMP, 0.9); g.box(GATE_N.x + 3.6, 1.06, GATE_N.z + 0.6, 0.12, 0.1, 0.12, C.amber);
    g.at(GATE_N.x + 5.2, 1.6, GATE_N.z + 0.1, 0, (q) => P.sign(q, 1.9, 0.5, C.tealDark, ['HELISURFACE >'], C.white, 0.12));
    co.addBox(GATE_N.x + 3.6, GATE_N.z + 0.6, 0.38, 0.28, 0, -1, 1.2);
  }
  // floodlights
  for (const [x, z, ry] of [[-36, 9, -2.3], [36, 9, 2.3], [38, -50, 0.8], [-38, -22, -1.57], [12, -8, 3.14], [-10, -52, 0.4], [22, -40, 1.2]]) {
    const g = ctx.chunkFor(x, z); g.at(x, 0, z, ry, (q) => P.lampPost(q, 6.5)); co.addCircle(x, z, 0.28, -1, 7);
    ctx.addLight(x + Math.sin(ry) * 0.6, 6.2, z + Math.cos(ry) * 0.6, LIGHT.sodium, 24, 1.7, { flicker: (x === 38 || x === -10) ? 0.5 : 0.04 });
  }
  guardhouse(ctx); generatorShed(ctx); containers(ctx); tower(ctx); hatch(ctx);
  { // the team's 4x4, abandoned mid-yard with a door open
    const g = ctx.chunkFor(9, 1);
    g.at(9, 0, 1, 0.55, (q) => { P.vehicle(q, 'suv', k3(C.white, 0.75)); q.at(-0.97, 0.55, 0.5, -1.1, (m) => { m.use(M.METAL, 0); m.box(0.5, 0.45, 0, 1.0, 0.9, 0.05, k3(C.white, 0.75)); }); });
    co.addBox(9, 1, 1.0, 2.5, -0.55, -1, 1.9, 'car');
    ctx.addNote('n_suv', 8.2, 0.9, 2.1, 0.5); ctx.addPickup('medkit', 9.6, 0.02, 4.0);
    g.use(M.GENERIC, 0); g.cable([8, 0.03, 2.5], [4, 0.03, 6], 0, 0.03, C.cable, 6);
  }
  { // cable drums, crates and drums across the yard
    const g1 = ctx.chunkFor(-15, -36);
    for (const [x, z, ry] of [[-16, -37, 0.2], [-14.6, -38.2, 1.1]]) { g1.at(x, 0, z, ry, (q) => P.cableDrum(q)); co.addCircle(x, z, 0.75, -1, 1.5); }
    const g2 = ctx.chunkFor(21, -14);
    for (const [x, z, s] of [[21, -14, 0.9], [22, -14.2, 0.8], [21.4, -13.1, 0.7], [21.3, -14.1, 0.6]]) { g2.at(x, s === 0.6 ? 0.9 : 0, z, r(), (q) => P.crate(q, s, r)); if (s > 0.6) co.addBox(x, z, s / 2, s / 2, 0, -1, s + 0.2); }
    for (const [x, z] of [[24.5, -1.2], [25.1, -0.6], [-6.8, -15.5], [19.2, -30]]) { ctx.chunkFor(x, z).at(x, 0, z, 0, (q) => P.drum(q, r)); co.addCircle(x, z, 0.3, -1, 1); }
    ctx.addPickup('decoy', 21.4, 0.72, -13.1);
    // parking slab + painted bays
    const g3 = ctx.chunkFor(5, 4); g3.use(M.GENERIC, 0);
    for (let i = 0; i < 4; i++) g3.box(3 + i * 3, 0.012, 2, 0.12, 0.02, 5, k3(C.paint, 0.6));
    // path of slabs from the gate to the building entrance
    g3.use(M.CONCRETE, 0); for (let z = 15; z > -17; z -= 2.1) ctx.chunkFor(6, z).box(6 + (Math.round(z) % 2) * 0.05, 0.015, z, 1.9, 0.04, 1.95, k3(C.concrete, 0.7 + r() * 0.2));
  }
}
