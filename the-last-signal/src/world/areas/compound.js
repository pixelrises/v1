// The relay station compound: perimeter fence, gates, guard booth, generator shed, container,
// mast, dish, fuel depot, floodlights and the technical building (with the B2 stairwell).
import { M, box, cylinder, tube, sagPoints, card, T, UVMODE, EMISSIVE, Geo } from '../../render/geometry.js';
import * as P from '../props.js';
import { COMPOUND, GATE, BREACH, NE_GATE, SPOTS, UG } from '../layout.js';
import { signPost } from './forest.js';

const WALL_C = [0.86, 0.85, 0.8];
const TRIM_C = [0.45, 0.5, 0.52];

function fenceRun(b, axis, fixed, a0, a1, gaps = []) {
  // panels every ~3 m, skipping gaps [[a,b]]
  const inGap = (a, c) => gaps.some(([g0, g1]) => c > g0 + 0.01 && a < g1 - 0.01);
  let a = a0;
  while (a < a1 - 0.01) {
    const c = Math.min(a + 3, a1);
    if (!inGap(a, c)) {
      const len = c - a, mid = (a + c) / 2;
      const ry = axis === 'x' ? 0 : Math.PI / 2;
      const pos = axis === 'x' ? [mid, 0, fixed] : [fixed, 0, mid];
      b.place(P.fencePanel(len), pos, ry);
      b.col.addBox(pos[0], 1.45, pos[2], axis === 'x' ? len : 0.12, 2.9, axis === 'x' ? 0.12 : len, 0, { surface: 'metal', blocksSight: false });
    }
    a = c;
  }
}

function simpleBuilding(b, cx, cz, w, d, h, openings, opts = {}) {
  // openings: { s:[[a,b,bot,top]], n:[], e:[], w:[] } along local axes
  const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
  const mat = opts.mat ?? M.CONCRETE, color = opts.color ?? WALL_C;
  b.solid(cx, 0.06, cz, w, 0.12, d, 0, M.CONCRETE, [0.7, 0.7, 0.68], { surface: 'concrete' });
  b.navFloor(x0, x1, z0, z1, 0.12);
  b.wallWithOpenings('x', z1, x0, x1, 0.12, h, openings.s || [], 0.22, mat, color, { surface: 'concrete' });
  b.wallWithOpenings('x', z0, x0, x1, 0.12, h, openings.n || [], 0.22, mat, color, { surface: 'concrete' });
  b.wallWithOpenings('z', x0, z0, z1, 0.12, h, openings.w || [], 0.22, mat, color, { surface: 'concrete' });
  b.wallWithOpenings('z', x1, z0, z1, 0.12, h, openings.e || [], 0.22, mat, color, { surface: 'concrete' });
  b.solid(cx, h + 0.22, cz, w + 0.5, 0.2, d + 0.5, 0, opts.roofMat ?? M.RUST, opts.roofColor ?? [0.55, 0.55, 0.55], { surface: 'metal' });
}

export function buildCompound(b) {
  const t = b.terrain;
  // ---------------- Fence ----------------
  fenceRun(b, 'x', COMPOUND.maxZ, COMPOUND.minX, COMPOUND.maxX, [[GATE.x - GATE.width / 2, GATE.x + GATE.width / 2]]);
  fenceRun(b, 'x', COMPOUND.minZ, COMPOUND.minX, COMPOUND.maxX);
  fenceRun(b, 'z', COMPOUND.minX, COMPOUND.minZ, COMPOUND.maxZ);
  fenceRun(b, 'z', COMPOUND.maxX, COMPOUND.minZ, COMPOUND.maxZ, [[BREACH.z - 1.5, BREACH.z + 1.5], [NE_GATE.z - NE_GATE.width / 2, NE_GATE.z + NE_GATE.width / 2]]);
  // breach: peeled-back panel, ground scrapes, painted arrow on a sign
  b.place(P.fencePanel(3), [BREACH.x + 1.2, 0.05, BREACH.z - 1.2], Math.PI / 2 + 0.9, 1, 0.25, 0);
  b.place({ o: box(0.3, 0.05, 2.5, M.WET, [0.6, 0.5, 0.4]) }, [BREACH.x + 3, t.heightAt(BREACH.x + 3, BREACH.z) + 0.02, BREACH.z], 0.2);
  b.anchor('breach', [BREACH.x, 0, BREACH.z]);
  // gate posts + station sign
  for (const x of [GATE.x - GATE.width / 2 - 0.15, GATE.x + GATE.width / 2 + 0.15]) b.solid(x, 1.6, GATE.maxZ ?? COMPOUND.maxZ, 0.3, 3.2, 0.3, 0, M.METAL, TRIM_C, { surface: 'metal' });
  signPost(b, -7.5, -33.5, 0, M.SIGN_STATION, 2.4, 2.4, 0.6);
  b.place({ o: box(0.6, 0.6, 0.04, M.SIGN_DANGER | UVMODE, [1, 1, 1], { fit: true }) }, [5.2, 1.6, -35.85]);
  // NE gate posts + evac sign (outside, on the trail side)
  for (const z of [NE_GATE.z - NE_GATE.width / 2 - 0.15, NE_GATE.z + NE_GATE.width / 2 + 0.15]) b.solid(COMPOUND.maxX, 1.6, z, 0.3, 3.2, 0.3, 0, M.METAL, TRIM_C, { surface: 'metal' });
  signPost(b, 39.5, -95.6, Math.PI, M.SIGN_EVAC, 1.6, 1.4, 0.9);
  b.doors.push({ id: 'neGate', hinge: [COMPOUND.maxX, 0.02, NE_GATE.z + NE_GATE.width / 2], width: NE_GATE.width, height: 2.6, closedYaw: Math.PI / 2, openDir: -1, lock: 'transmit', style: 'gate' });
  b.doors.push({ id: 'gateW', hinge: [GATE.x - GATE.width / 2, 0.02, COMPOUND.maxZ], width: GATE.width / 2, height: 2.6, closedYaw: 0, openDir: 1, lock: 'lever', style: 'gate' });
  b.doors.push({ id: 'gateE', hinge: [GATE.x + GATE.width / 2, 0.02, COMPOUND.maxZ], width: GATE.width / 2, height: 2.6, closedYaw: Math.PI, openDir: -1, lock: 'lever', style: 'gate', chain: true });
  b.anchor('gateChain', [GATE.x, 1.1, COMPOUND.maxZ + 0.1]);
  b.anchor('gateOutside', [GATE.x, 1.2, COMPOUND.maxZ + 1.2]);

  // transformer yard outside the gate (end of the power line)
  b.place(P.transformer(), [14, t.heightAt(14, -30), -30], 0.1);
  b.solid(14, t.heightAt(14, -30) + 1, -30, 1.9, 2.0, 1.5, 0.1, M.METAL, [1, 1, 1], { noRender: true, surface: 'metal' });

  // ---------------- Guard booth ----------------
  const [gx, gz] = SPOTS.guardBooth;
  simpleBuilding(b, gx, gz, 3.4, 3.4, 2.6, { e: [[gz - 0.8, gz + 0.8, 0, 2.2]], s: [[gx - 1.2, gx + 1.2, 1.0, 2.1]], w: [[gz - 1, gz + 1, 1.0, 2.1]] }, { color: [0.75, 0.78, 0.72] });
  b.place(P.desk(), [gx - 0.6, 0.12, gz - 1.0], Math.PI);
  b.place(P.chair(), [gx - 0.7, 0.12, gz - 0.2], 0.4);
  b.place({ o: box(0.25, 0.4, 0.15, M.METAL, [0.5, 0.5, 0.2]) }, [gx - 1.55, 1.3, gz + 0.6], Math.PI / 2);
  b.anchor('gateLever', [gx - 1.45, 1.25, gz + 0.6], Math.PI / 2);
  b.anchor('boothDesk', [gx - 0.3, 0.88, gz - 1.0]);
  b.light([gx, 2.3, gz], [1, 0.92, 0.8], 6, 1.6, 'power');
  b.group('power').append(box(0.6, 0.04, 0.2, M.PLAIN | EMISSIVE, [1, 0.95, 0.85]), T([gx, 2.69, gz]));

  // ---------------- Generator shed ----------------
  const [sx, sz] = SPOTS.generatorShed;
  simpleBuilding(b, sx, sz, 7, 5, 3.0, { e: [[sz - 0.9, sz + 0.9, 0, 2.3]], s: [[sx - 2, sx - 0.5, 1.2, 2.0]] }, { color: [0.7, 0.72, 0.66] });
  b.place(P.generator(), [sx - 1, 0.12, sz - 0.6]);
  b.solid(sx - 1, 0.7, sz - 0.6, 1.9, 1.2, 1.1, 0, M.METAL, [1, 1, 1], { noRender: true, surface: 'metal' });
  b.anchor('generator', [sx - 0.3, 0.9, sz - 0.1]);
  b.place({ o: box(0.5, 0.7, 0.18, M.METAL, [0.4, 0.45, 0.42]) }, [sx + 1.6, 1.5, sz - 2.38]);
  b.anchor('fuseBox', [sx + 1.6, 1.5, sz - 2.2]);
  b.place(P.shelf(1.6, 1.8), [sx - 2.6, 0.12, sz + 1.9]);
  b.solid(sx - 2.6, 1.0, sz + 1.9, 1.7, 1.8, 0.5, 0, M.METAL, [1, 1, 1], { noRender: true, surface: 'metal' });
  b.place(P.barrel([0.5, 0.2, 0.15]), [sx + 2.6, 0.12, sz + 1.6]);
  b.place(P.barrel([0.3, 0.35, 0.3]), [sx + 2.9, 0.12, sz + 0.9]);
  b.col.addCylinder(sx + 2.7, sz + 1.25, 0.65, 0, 1.0);
  b.place(P.desk(), [sx + 1.3, 0.12, sz + 1.9], Math.PI);
  b.solid(sx + 1.3, 0.4, sz + 1.9, 1.6, 0.8, 0.75, 0, M.WOOD, [1, 1, 1], { noRender: true, walkable: false });
  b.anchor('shedBench', [sx + 1.0, 0.89, sz + 1.8]);
  b.anchor('shedShelf', [sx - 2.6, 0.75, sz + 1.85]);
  b.light([sx, 2.7, sz], [1, 0.9, 0.75], 7, 1.8, 'power');
  b.group('power').append(box(0.9, 0.04, 0.2, M.PLAIN | EMISSIVE, [1, 0.95, 0.85]), T([sx, 3.08, sz]));
  b.sounds.push({ kind: 'generator', pos: [sx - 1, 0.8, sz - 0.6] });

  // ---------------- Shipping container ----------------
  const [kx, kz] = SPOTS.container;
  const cl = 6.1, cw = 2.44, ch = 2.6, cc = [0.2, 0.36, 0.42];
  b.solid(kx, 0.06, kz, cl, 0.12, cw, 0, M.METAL, [0.4, 0.4, 0.4], { surface: 'metal' });
  b.navFloor(kx - cl / 2, kx + cl / 2, kz - cw / 2, kz + cw / 2, 0.12);
  b.solid(kx, ch / 2, kz - cw / 2, cl, ch, 0.08, 0, M.RUST, cc, { surface: 'metal' });
  b.solid(kx, ch / 2, kz + cw / 2, cl, ch, 0.08, 0, M.RUST, cc, { surface: 'metal' });
  b.solid(kx - cl / 2, ch / 2, kz, 0.08, ch, cw, 0, M.RUST, cc, { surface: 'metal' });
  b.solid(kx, ch + 0.04, kz, cl, 0.08, cw, 0, M.RUST, cc, { surface: 'metal' });
  // swung-open doors
  b.solid(kx + cl / 2 + 0.6, ch / 2, kz + cw / 2 + 0.55, 0.06, ch - 0.1, 1.2, -0.3, M.RUST, cc, { surface: 'metal' });
  b.solid(kx + cl / 2 + 0.6, ch / 2, kz - cw / 2 - 0.55, 0.06, ch - 0.1, 1.2, 0.3, M.RUST, cc, { surface: 'metal' });
  for (let i = 0; i < 9; i++) b.place({ o: box(0.04, ch, 0.05, M.RUST, [0.15, 0.28, 0.33]) }, [kx - cl / 2 + 0.3 + i * 0.7, ch / 2, kz + cw / 2 + 0.06]);
  b.place(P.shelf(2.2, 2.0), [kx - 1.5, 0.12, kz - 0.9]);
  b.solid(kx - 1.5, 1.0, kz - 0.9, 2.3, 2.0, 0.5, 0, M.METAL, [1, 1, 1], { noRender: true, surface: 'metal' });
  b.place(P.crate(0.7), [kx + 1.2, 0.12, kz - 0.7], 0.1);
  b.solid(kx + 1.2, 0.47, kz - 0.7, 0.75, 0.7, 0.75, 0.1, M.WOOD, [1, 1, 1], { noRender: true, walkable: false });
  b.anchor('containerShelf', [kx - 1.9, 0.83, kz - 0.85]);
  b.anchor('containerShelf2', [kx - 1.0, 1.43, kz - 0.85]);

  // ---------------- Mast ----------------
  const [mx, mz] = SPOTS.mast;
  b.place(P.mast(46), [mx, 0, mz]);
  for (const dx of [-3.2, 3.2]) for (const dz of [-3.2, 3.2]) {
    b.col.addCylinder(mx + dx, mz + dz, 0.35, 0, 40, { surface: 'metal' });
    b.place({ o: box(1.0, 0.5, 1.0, M.CONCRETE, [0.8, 0.8, 0.8], { bottom: true }) }, [mx + dx, 0, mz + dz]);
  }
  b.glow([mx, 46.2, mz], [1, 0.08, 0.04], 2.8, 2.4, 'aviation', { fogScale: 0.12 });
  b.glow([mx + 0.9, 30.5, mz], [1, 0.08, 0.04], 1.6, 1.4, 'aviation', { fogScale: 0.15 });
  b.light([mx, 45.5, mz], [1, 0.1, 0.05], 30, 3.5, 'aviation');
  // alignment control cabinet with cable run to mast
  const [px, pz] = SPOTS.mastPanel;
  b.solid(px, 0.8, pz, 0.9, 1.6, 0.5, Math.PI / 4, M.METAL, [0.55, 0.58, 0.55], { surface: 'metal' });
  b.place({ o: box(0.5, 0.35, 0.02, M.PLAIN, [0.15, 0.15, 0.15]) }, [px + 0.19, 1.25, pz + 0.19], Math.PI / 4);
  b.anchor('mastPanel', [px + 0.45, 1.2, pz + 0.45], Math.PI / 4);
  b.addGeo(tube(sagPoints([px, 0.2, pz], [mx + 3, 0.1, mz + 3], -0.05, 6), 0.05, 4, M.PLAIN, [0.06, 0.06, 0.06]), T([0, 0, 0]));
  b.group('mastPanelLed').append(box(0.06, 0.06, 0.02, M.PLAIN | EMISSIVE, [1, 0.6, 0.1]), T([px + 0.3, 1.5, pz + 0.3], Math.PI / 4));

  // ---------------- Dish, fuel depot, misc ----------------
  const [dx, dz] = SPOTS.dish;
  b.place(P.dish(), [dx, 0, dz], -0.6);
  b.col.addBox(dx, 0.3, dz, 1.2, 0.6, 1.2, -0.6, { surface: 'concrete' }); b.col.addCylinder(dx, dz, 0.3, 0, 6);
  const [fx, fz] = SPOTS.fuelTanks;
  b.place(P.fuelTank(), [fx + 3, 0, fz], 0); b.col.addBox(fx, 1.6, fz, 6.4, 3.2, 3.0, 0, { surface: 'metal' });
  b.place(P.fuelTank(), [fx + 3, 0, fz - 4.2], 0); b.col.addBox(fx, 1.6, fz - 4.2, 6.4, 3.2, 3.0, 0, { surface: 'metal' });
  b.place(P.transformer(), [-22, 0, -62], Math.PI / 2); b.col.addBox(-22, 1, -62, 1.5, 2, 1.9, 0, { surface: 'metal' });
  b.place({ o: box(0.5, 0.5, 0.04, M.SIGN_DANGER | UVMODE, [1, 1, 1], { fit: true }) }, [-21.2, 1.4, -62], Math.PI / 2);
  // pallets, spools, barrels and crates break up the yard and create cover
  const clutter = [
    [P.cableSpool(), -14, -50, 0.4, 1.0], [P.cableSpool(), 30, -82, 1.2, 1.0], [P.crate(1.0), 18, -64, 0.3, 0.6], [P.crate(0.8), 19.1, -64.3, 0.9, 0.5],
    [P.crate(1.0), -35, -72, 0.1, 0.6], [P.barrel(), -36.5, -74, 0, 0.35], [P.barrel([0.5, 0.25, 0.15]), -37.2, -73.2, 0, 0.35],
    [P.crate(1.2), 34, -104, 0.2, 0.7], [P.barrel(), 36, -106, 0, 0.35], [P.crate(0.9), 0, -80, 0.6, 0.55],
  ];
  for (const [p, x, z, ry, r] of clutter) { b.place(p, [x, 0, z], ry); b.col.addCylinder(x + 0.3, z, r + 0.2, 0, 1.2, { surface: 'wood' }); }
  // pickup trucks of the team? one parked company truck
  b.place(P.pickupTruck([0.6, 0.6, 0.58]), [-16, 0, -72], 1.2);
  b.solid(-16, 1.1, -72, 2.05, 2.0, 5.3, 1.2, M.METAL, [1, 1, 1], { noRender: true, surface: 'metal' });

  // ---------------- Floodlights (powered) ----------------
  const floods = [[-30, -40, 0.6], [30, -40, 2.5], [-38, -76, 0], [38, -78, Math.PI], [-6, -84, 1.6], [30, -86, 2.8], [-30, -106, 0.4], [36, -98, Math.PI]];
  for (const [x, z, ry] of floods) {
    b.place(P.lampPost(7), [x, 0, z], ry); b.col.addCylinder(x, z, 0.14, 0, 7);
    const lx = x + Math.cos(ry) * 1.15, lz = z - Math.sin(ry) * 1.15;
    b.group('power').append(P.lampLens(), T([lx, 7.06, lz], ry));
    b.light([lx, 6.6, lz], [1.0, 0.78, 0.5], 24, 2.8, 'power');
    b.glow([lx, 6.95, lz], [1.0, 0.75, 0.45], 1.4, 0.9, 'power');
  }
  // overhead cables from booth/shed to the building
  for (const [a, c] of [[[-8, 2.7, -40.4], [2, 3.2, -90]], [[-30, 3.0, -49.5], [2, 3.2, -95]], [[mx + 3, 4, mz + 3], [2, 3.0, -104]]]) {
    b.addGeo(tube(sagPoints(a, c, 1.6, 16), 0.03, 4, M.PLAIN, [0.05, 0.05, 0.05]), T([0, 0, 0]));
  }

  buildTechBuilding(b);
  b.zones.push({ id: 'compound', ...COMPOUND });
}

// ---------------- Technical building ----------------
function buildTechBuilding(b) {
  const { minX: x0, maxX: x1, minZ: z0, maxZ: z1 } = SPOTS.tech; // 2..28, -110..-90
  const fy = 0.12, H = 3.2, top = fy + H;
  const col = WALL_C, ins = [0.72, 0.74, 0.72];
  const hole = { minX: 19.3, maxX: 22.7, minZ: -110, maxZ: -102 };
  // floor slab split around the stairwell hole
  const slab = (ax, bx, az, bz, mat = M.TILE, c = [0.9, 0.9, 0.88]) => b.solid((ax + bx) / 2, 0.06, (az + bz) / 2, bx - ax, 0.12, bz - az, 0, mat, c, { surface: 'concrete' });
  slab(x0, x1, hole.maxZ, z1);
  slab(x0, hole.minX, z0, hole.maxZ); slab(hole.maxX, x1, z0, hole.maxZ);
  b.navFloor(x0, x1, z0, z1, fy);
  // exterior walls
  const ext = { surface: 'concrete' };
  b.wallWithOpenings('x', z1, x0, x1, fy, H, [[14.2, 15.8, 0, 2.3], [4, 7, 1.1, 2.2], [23, 26, 1.1, 2.2]], 0.3, M.CONCRETE, col, ext);
  b.wallWithOpenings('x', z0, x0, x1, fy, H, [], 0.3, M.CONCRETE, col, ext);
  b.wallWithOpenings('z', x0, z0, z1, fy, H, [[-106, -103, 1.1, 2.2], [-94.5, -92.5, 1.1, 2.2]], 0.3, M.CONCRETE, col, ext);
  b.wallWithOpenings('z', x1, z0, z1, fy, H, [[-94.5, -92, 1.1, 2.2]], 0.3, M.CONCRETE, col, ext);
  // interior walls
  b.wallWithOpenings('x', -97, x0, x1, fy, H, [[5.2, 6.8], [12, 18, 0, 2.6], [23.2, 24.8]], 0.2, M.CONCRETE, ins, ext);
  b.wallWithOpenings('x', -100, x0, x1, fy, H, [[8.2, 9.8], [24.7, 26.3]], 0.2, M.CONCRETE, ins, ext);
  b.wallWithOpenings('z', 10, -97, z1, fy, H, [], 0.2, M.CONCRETE, ins, ext);
  b.wallWithOpenings('z', 20, -97, z1, fy, H, [], 0.2, M.CONCRETE, ins, ext);
  b.wallWithOpenings('z', 16, z0, -100, fy, H, [], 0.2, M.CONCRETE, ins, ext);
  // window frames (visual)
  for (const [x, z, w, ry] of [[5.5, z1, 3, 0], [24.5, z1, 3, 0], [x0, -104.5, 3, Math.PI / 2], [x0, -93.5, 2, Math.PI / 2], [x1, -93.25, 2.5, Math.PI / 2]]) {
    b.place({ o: box(w, 0.08, 0.36, M.METAL, TRIM_C) }, [x, fy + 1.1, z], ry);
    b.place({ o: box(w, 0.08, 0.36, M.METAL, TRIM_C) }, [x, fy + 2.2, z], ry);
    b.place({ o: box(0.05, 1.1, 0.05, M.METAL, TRIM_C) }, [x, fy + 1.65, z], ry);
  }
  // roof + parapet + rooftop units
  b.solid((x0 + x1) / 2, top + 0.12, (z0 + z1) / 2, x1 - x0 + 0.4, 0.24, z1 - z0 + 0.4, 0, M.CONCRETE, [0.6, 0.6, 0.58], { surface: 'concrete' });
  b.place({ o: box(x1 - x0 + 0.4, 0.5, 0.2, M.CONCRETE, col, { bottom: true }) }, [(x0 + x1) / 2, top + 0.24, z1 + 0.1]);
  b.place({ o: box(2.2, 1.0, 1.4, M.METAL, [0.6, 0.62, 0.6], { bottom: true }) }, [8, top + 0.24, -104]);
  b.place({ o: cylinder(0.25, 0.25, 1.4, 10, M.METAL, [0.6, 0.6, 0.6]) }, [22, top + 0.24, -95]);
  // ceiling (inside) — thin slab under the roof gives interiors a proper ceiling
  b.place({ o: box(x1 - x0, 0.04, z1 - z0, M.PLAIN, [0.42, 0.42, 0.41]) }, [(x0 + x1) / 2, top - 0.02, (z0 + z1) / 2]);
  // entrance canopy + step
  b.place({ o: box(3.4, 0.15, 1.6, M.CONCRETE, [0.7, 0.7, 0.68]) }, [15, fy + 2.7, z1 + 0.8]);
  b.light([15, fy + 2.4, z1 + 1.0], [1, 0.9, 0.75], 7, 1.8, 'power');
  b.group('power').append(box(0.5, 0.04, 0.2, M.PLAIN | EMISSIVE, [1, 0.95, 0.85]), T([15, fy + 2.62, z1 + 1.0]));
  b.anchor('keypad', [16.25, 1.35, z1 + 0.2], 0);
  b.place({ o: box(0.18, 0.26, 0.05, M.METAL, [0.25, 0.25, 0.27]) }, [16.25, 1.35, z1 + 0.17]);
  b.group('keypadLed').append(box(0.04, 0.03, 0.02, M.PLAIN | EMISSIVE, [1, 0.15, 0.05]), T([16.25, 1.45, z1 + 0.2]));

  // doors
  b.doors.push({ id: 'frontDoor', hinge: [14.2, fy, z1], width: 1.6, height: 2.3, closedYaw: 0, openDir: 1, lock: 'keypad', code: '4730', style: 'metal' });
  b.doors.push({ id: 'bunkDoor', hinge: [5.2, fy, -97], width: 1.6, height: 2.2, closedYaw: 0, openDir: -1, lock: 'none', style: 'wood' });
  b.doors.push({ id: 'officeDoor', hinge: [23.2, fy, -97], width: 1.6, height: 2.2, closedYaw: 0, openDir: -1, lock: 'key', keyItem: 'officeKey', style: 'wood' });
  b.doors.push({ id: 'controlDoor', hinge: [8.2, fy, -100], width: 1.6, height: 2.2, closedYaw: 0, openDir: 1, lock: 'none', style: 'metal' });
  b.doors.push({ id: 'stairDoor', hinge: [24.7, fy, -100], width: 1.6, height: 2.2, closedYaw: 0, openDir: 1, lock: 'keycard', keyItem: 'keycard', style: 'security' });

  // ceiling lights per room (powered)
  const roomLights = [[15, -93.5], [6, -93.5], [24, -93.5], [9, -98.5], [20, -98.5], [6, -105], [12, -105], [22, -105]];
  for (const [x, z] of roomLights) {
    b.group('power').append(box(1.2, 0.04, 0.3, M.PLAIN | EMISSIVE, [0.95, 1.0, 0.95]), T([x, top - 0.05, z]));
    b.light([x, top - 0.9, z], [0.92, 0.97, 1.0], 8, 1.35, 'power', { flicker: x === 20 ? 0.5 : 0 });
  }

  // ---- Lobby ----
  b.place(P.desk(), [17.6, fy, -93.2], Math.PI / 2); b.solid(17.6, fy + 0.38, -93.2, 0.75, 0.76, 1.6, 0, M.WOOD, [1, 1, 1], { noRender: true, walkable: false });
  b.place(P.chair(), [18.4, fy, -93.0], -Math.PI / 2);
  b.place({ o: box(0.04, 1.0, 1.4, M.POSTER | UVMODE, [1, 1, 1], { fit: true }) }, [10.13, fy + 1.55, -93.5]);
  for (const z of [-91, -92]) b.place(P.chair(), [10.6, fy, z], Math.PI / 2);
  b.place({ o: cylinder(0.16, 0.16, 1.1, 10, M.PLAIN, [0.8, 0.82, 0.85]) }, [19.5, fy, -90.6]);
  b.anchor('lobbyDesk', [17.5, fy + 0.77, -93.6]);
  // ---- Bunk room ----
  for (const z of [-91.5, -95.3]) {
    b.place(P.bed(), [3.1, fy, z], Math.PI / 2); b.place(P.bed(), [3.1, fy + 1.2, z], Math.PI / 2);
    b.solid(3.1, fy + 0.9, z, 2.0, 1.8, 0.95, 0, M.METAL, [1, 1, 1], { noRender: true, walkable: false });
  }
  b.place({ o: box(0.04, 1.7, 0.04, M.METAL, [0.3, 0.3, 0.3], { bottom: true }) }, [4.05, fy, -91]);
  b.place(P.locker([0.42, 0.45, 0.4]), [9.55, fy, -92.0], -Math.PI / 2);
  b.place(P.locker([0.4, 0.42, 0.46]), [9.55, fy, -92.7], -Math.PI / 2);
  b.place(P.locker([0.42, 0.45, 0.4]), [9.55, fy, -93.4], -Math.PI / 2);
  b.solid(9.55, fy + 0.95, -92.7, 0.55, 1.9, 2.1, 0, M.METAL, [1, 1, 1], { noRender: true, walkable: false });
  b.hidingSpots.push({ id: 'lockerBunk', pos: [9.55, fy, -92.7], ry: -Math.PI / 2, exit: [8.8, -92.7] });
  b.place(P.foldingTable(), [6.4, fy, -93.6], 0.1); b.solid(6.4, fy + 0.36, -93.6, 1.2, 0.72, 0.7, 0.1, M.PLAIN, [1, 1, 1], { noRender: true, walkable: false });
  b.place(P.chair(), [6.0, fy, -92.8], 2.9);
  b.anchor('bunkBed', [3.3, fy + 0.62, -95.4]);
  b.anchor('bunkTable', [6.6, fy + 0.75, -93.7]);
  // ---- Office ----
  b.place(P.desk(), [24.0, fy, -92.0], 0); b.solid(24, fy + 0.38, -92.0, 1.6, 0.76, 0.75, 0, M.WOOD, [1, 1, 1], { noRender: true, walkable: false });
  b.place(P.chair(), [24.0, fy, -92.9], Math.PI);
  b.place(P.locker([0.45, 0.45, 0.42]), [27.55, fy, -94.5], -Math.PI / 2); b.place(P.locker([0.45, 0.45, 0.42]), [27.55, fy, -95.2], -Math.PI / 2);
  b.solid(27.55, fy + 0.95, -94.85, 0.55, 1.9, 1.4, 0, M.METAL, [1, 1, 1], { noRender: true, walkable: false });
  b.place(P.shelf(1.4, 1.9), [21.0, fy, -96.5], 0); b.solid(21, fy + 0.95, -96.5, 1.5, 1.9, 0.5, 0, M.METAL, [1, 1, 1], { noRender: true, walkable: false });
  b.anchor('officeDesk', [23.6, fy + 0.77, -91.9]);
  b.anchor('officeDesk2', [24.5, fy + 0.77, -91.8]);
  // ---- Control room ----
  b.place(P.consoleDesk(), [6.5, fy, -109.1], 0); b.solid(6.5, fy + 0.6, -109.2, 2.6, 1.2, 0.9, 0, M.METAL, [1, 1, 1], { noRender: true, walkable: false });
  b.place(P.consoleDesk(), [12.0, fy, -109.1], 0); b.solid(12.0, fy + 0.6, -109.2, 2.6, 1.2, 0.9, 0, M.METAL, [1, 1, 1], { noRender: true, walkable: false });
  for (const [x, w] of [[5.6, 0.8], [7.4, 0.8], [11.1, 0.8], [12.9, 0.8]]) b.group('power').append(P.screenQuad(w, 0.55), T([x, fy + 1.35, -109.42]));
  b.group('uplinkScreen').append(P.screenQuad(1.4, 0.8), T([9.25, fy + 1.9, -109.75]));
  b.place({ o: box(1.6, 1.0, 0.08, M.METAL, [0.15, 0.15, 0.16]) }, [9.25, fy + 1.9, -109.82]);
  b.anchor('uplink', [9.25, fy + 1.2, -108.5], 0);
  b.place(P.chair(), [9.2, fy, -107.8], Math.PI + 0.3);
  for (let i = 0; i < 4; i++) {
    const z = -101.6 - i * 0.95;
    b.place(P.serverRack(i + 1), [2.6, fy, z], Math.PI / 2);
    b.group('power').append(P.rackLeds(i + 1), T([2.6, fy, z], Math.PI / 2));
  }
  b.solid(2.6, fy + 1.05, -103.0, 0.95, 2.1, 3.9, 0, M.METAL, [1, 1, 1], { noRender: true, walkable: false });
  b.place(P.desk(), [14.6, fy, -101.2], Math.PI); b.solid(14.6, fy + 0.38, -101.2, 1.6, 0.76, 0.75, 0, M.WOOD, [1, 1, 1], { noRender: true, walkable: false });
  b.place(P.radioSet(), [14.8, fy + 0.77, -101.1], Math.PI + 0.2);
  b.anchor('radioDesk', [14.2, fy + 0.77, -101.3]);
  b.sounds.push({ kind: 'radioStatic', pos: [14.8, fy + 1.0, -101.1], group: 'power' });
  b.place(P.locker([0.4, 0.44, 0.42]), [15.55, fy, -105.5], -Math.PI / 2);
  b.solid(15.55, fy + 0.95, -105.5, 0.55, 1.9, 0.6, 0, M.METAL, [1, 1, 1], { noRender: true, walkable: false });
  b.hidingSpots.push({ id: 'lockerControl', pos: [15.55, fy, -105.5], ry: -Math.PI / 2, exit: [14.8, -105.5] });
  // ---- Stair room ----
  for (const x of [hole.minX - 0.06, hole.maxX + 0.06]) {
    b.solid(x, fy + 0.5, (hole.minZ + hole.maxZ) / 2, 0.06, 1.0, hole.maxZ - hole.minZ, 0, M.METAL, [0.8, 0.65, 0.15], { surface: 'metal' });
    for (let z = hole.maxZ; z >= hole.minZ; z -= 1) b.place({ o: box(0.05, 1.0, 0.05, M.METAL, [0.8, 0.65, 0.15], { bottom: true }) }, [x, fy, z]);
  }
  b.place({ o: box(0.04, 0.9, 1.2, M.SIGN_B2 | UVMODE, [1, 1, 1], { fit: true }) }, [27.83, fy + 1.6, -103]);
  b.place({ o: box(0.04, 0.9, 1.2, M.SIGN_DANGER | UVMODE, [1, 1, 1], { fit: true }) }, [16.13, fy + 1.6, -106]);
  for (let i = 0; i < 3; i++) b.place({ o: box(0.25, 1.0, 0.7, M.METAL, [0.5, 0.52, 0.5]) }, [27.7, fy + 1.4, -106 - i * 1.0]);
  b.solid(27.6, fy + 1.0, -107, 0.45, 2.0, 3.0, 0, M.METAL, [1, 1, 1], { noRender: true, walkable: false });
  b.place(P.shelf(1.6, 2.0), [17.2, fy, -109.5], 0); b.solid(17.2, fy + 1, -109.5, 1.7, 2, 0.5, 0, M.METAL, [1, 1, 1], { noRender: true, walkable: false });
  b.anchor('stairShelf', [17.0, fy + 1.37, -109.5]);
  // cable tray in corridor
  b.place({ o: box(26, 0.08, 0.4, M.GRATE | UVMODE, [1, 1, 1]) }, [15, top - 0.4, -98.5]);

  buildStairs(b, hole, fy);
}

function buildStairs(b, hole, fy) {
  const steps = 40, run = 0.3, rise = 0.2;
  const x0 = hole.minX, x1 = hole.maxX, w = x1 - x0, cx = (x0 + x1) / 2;
  for (let i = 0; i < steps; i++) {
    const topY = fy - (i + 1) * rise;
    const zA = UG.stairZ0 - i * run, zB = zA - run;
    b.solid(cx, topY - 0.35, (zA + zB) / 2, w, 0.7, run, 0, M.CONCRETE, [0.7, 0.7, 0.68], { surface: 'concrete' });
  }
  b.navFloor(x0, x1, UG.stairZ1, UG.stairZ0, UG.floorY, fy, 'z');
  // stairwell side walls (below floor level) and ceiling under the hill
  const yb = UG.floorY, yt = fy;
  b.solid(x0 - 0.15, (yb + yt) / 2, (UG.stairZ0 + UG.stairZ1) / 2, 0.3, yt - yb, UG.stairZ0 - UG.stairZ1, 0, M.CONCRETE, [0.7, 0.7, 0.66], { surface: 'concrete' });
  b.solid(x1 + 0.15, (yb + yt) / 2, (UG.stairZ0 + UG.stairZ1) / 2, 0.3, yt - yb, UG.stairZ0 - UG.stairZ1, 0, M.CONCRETE, [0.7, 0.7, 0.66], { surface: 'concrete' });
  // header under the building's north wall and tunnel ceiling beyond it
  b.solid(cx, (-2.3 + fy) / 2, -110.0, w + 0.6, fy + 2.3, 0.3, 0, M.CONCRETE, [0.6, 0.6, 0.58]);
  b.solid(cx, -2.3 + 0.15, (-110 + UG.stairZ1) / 2, w + 0.6, 0.3, -110 - UG.stairZ1 + 0.3, 0, M.CONCRETE, [0.6, 0.6, 0.58]);
  // landing wall at the bottom of the run (front of corridor ceiling)
  b.solid(cx, (-4.6 + -2.3) / 2, UG.stairZ1, w + 0.6, 2.3, 0.3, 0, M.CONCRETE, [0.6, 0.6, 0.58]);
  // stair lights (red emergency in the shaft)
  b.light([cx, -3.5, -108], [1.0, 0.18, 0.1], 8, 0.8, 'ug', { flicker: 0.2 });
  b.group('ug').append(box(0.25, 0.1, 0.1, M.PLAIN | EMISSIVE, [1, 0.12, 0.05]), T([x0 + 0.05, -3.3, -108]));
}
