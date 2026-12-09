// Extérieur : fourgon de départ, route et décor, poste forestier (cabane), zone d'évacuation (hélisurface).
import { MAT, rgb } from '../render/builder.js';
import { P, ROAD, TRAIL_W, TRAIL_E } from './zones.js';
import { COL, solid, wall, floorSlab, ceilSlab, inside, lamp, door, box, crate, barrel, desk, chair, shelf, locker, cable, sign, post, pole, addPickup, addNote, gable } from './arch.js';
import { vehicle } from './station.js';
import { TAU } from '../core/math.js';

function van(ctx, x, z, ry) {
  const { B, C } = ctx; B.use(x, z); B.push(x, 0, z, ry); const body = rgb(0xc9c7bb), dark = rgb(0x0a1014), rubber = rgb(0x121212);
  B.aabb(-1.0, 0.45, -2.6, 1.0, 1.95, 2.0, body, MAT.PAINT, { ao: 0.7 }); B.aabb(-0.96, 1.15, 1.98, 0.96, 1.75, 2.02, dark, MAT.WET, { ao: 1 }); // pare-brise
  B.aabb(-1.02, 1.1, 0.9, -0.99, 1.7, 1.9, dark, MAT.WET, { ao: 1 }); B.aabb(0.99, 1.1, 0.9, 1.02, 1.7, 1.9, dark, MAT.WET, { ao: 1 });
  B.aabb(-1.01, 0.9, -2.2, -0.99, 1.4, -0.6, rgb(0x1b4a8a), MAT.PAINT, { ao: 1 }); B.aabb(0.99, 0.9, -2.2, 1.01, 1.4, -0.6, rgb(0x1b4a8a), MAT.PAINT, { ao: 1 }); // bandes bleues
  // face arrière : double porte, joint, poignées, feux, plaque, pare-chocs
  B.aabb(-0.98, 0.55, -2.62, 0.98, 1.9, -2.59, rgb(0xb4b2a6), MAT.PAINT, { ao: 1 }); B.aabb(-0.012, 0.55, -2.64, 0.012, 1.9, -2.6, rubber, MAT.PAINT, { ao: 1 });
  B.aabb(-0.1, 1.05, -2.66, -0.05, 1.3, -2.6, rgb(0x2a2a2a), MAT.METAL, { ao: 1 }); B.aabb(0.05, 1.05, -2.66, 0.1, 1.3, -2.6, rgb(0x2a2a2a), MAT.METAL, { ao: 1 });
  B.aabb(-0.9, 1.25, -2.63, -0.7, 1.6, -2.6, rgb(0x6a1410), MAT.EMIT, { ao: 1 }); B.aabb(0.7, 1.25, -2.63, 0.9, 1.6, -2.6, rgb(0x6a1410), MAT.EMIT, { ao: 1 });
  B.aabb(-0.28, 0.62, -2.63, 0.28, 0.78, -2.6, rgb(0xd8d4c0), MAT.PAINT, { ao: 1 }); B.aabb(-0.95, 0.38, -2.75, 0.95, 0.55, -2.58, rgb(0x2c2c2c), MAT.METAL);
  // rétroviseurs
  for (const s of [-1, 1]) { B.aabb(s * 1.0, 1.35, 1.6, s * 1.22, 1.6, 1.7, rubber, MAT.PAINT, { ao: 1 }); }
  for (const [wx, wz] of [[-1.0, -1.6], [1.0, -1.6], [-1.0, 1.1], [1.0, 1.1]]) { B.limb([wx > 0 ? -0.1 : 0.1, 0.38, wz], [wx > 0 ? 0.14 : -0.14, 0.38, wz], 0.38, 0.38, 8, rubber, MAT.FABRIC); }
  B.aabb(-0.9, 0.2, 1.9, 0.9, 0.5, 2.15, COL.metalDark, MAT.METAL); B.pop();
  C.addBox(x - 1.1, 0, z - 2.1, x + 1.1, 2.0, z + 2.7, 'van', { floor: false });
  sign(ctx, 'van_decal', x + 1.03, 1.55, z - 1.1, 0.9, 0.45, Math.PI / 2, [1, 1, 1]);
  lamp(ctx, { x: x - 0.6, y: 0.85, z: z + 2.3, kind: 'none', group: 'always', rad: 18, color: [1, 0.92, 0.7], intensity: 0.9 });
  lamp(ctx, { x: x + 0.6, y: 0.85, z: z + 2.3, kind: 'none', group: 'always', rad: 18, color: [1, 0.92, 0.7], intensity: 0.9 });
  B.use(x, z); B.aabb(x - 0.78, 0.7, z + 2.0, x - 0.5, 0.88, z + 2.06, rgb(1, 0.95, 0.8), MAT.EMIT, { ao: 1 }); B.aabb(x + 0.5, 0.7, z + 2.0, x + 0.78, 0.88, z + 2.06, rgb(1, 0.95, 0.8), MAT.EMIT, { ao: 1 });
}

function truckWreck(ctx, x, z) {
  const { B, C } = ctx; B.use(x, z); B.push(x, 0, z, 0.35, 0, 0.04); const body = rgb(0x6a2a24);
  B.aabb(-1.2, 0.5, -3.8, 1.2, 2.5, 0.2, rgb(0x6a7a72), MAT.METAL, { ao: 0.7 }); B.aabb(-1.15, 0.6, 0.25, 1.15, 2.2, 2.2, body, MAT.METAL, { ao: 0.8 });
  B.aabb(-1.0, 1.3, 2.18, 1.0, 2.0, 2.22, rgb(0x080c10), MAT.WET, { ao: 1 });
  for (const [wx, wz] of [[-1.2, -2.8], [1.2, -2.8], [-1.2, 1.4], [1.2, 1.4]]) B.limb([wx > 0 ? -0.15 : 0.15, 0.55, wz], [wx > 0 ? 0.2 : -0.2, 0.55, wz], 0.55, 0.55, 8, rgb(0x121212), MAT.FABRIC);
  B.pop(); C.addBox(x - 2.8, 0, z - 3.6, x + 2.8, 2.5, z + 3.2, 'truck', { floor: false });
}

function jersey(ctx, x, z, ry) { box(ctx, x, 0, z, 2.2, 0.8, 0.5, rgb(0x7a7a74), MAT.STONE, { ry, tag: 'barrier' }); }
function cone(ctx, x, z) { ctx.B.use(x, z); ctx.B.cone(x, 0, z, 0.2, 0.65, 7, rgb(0xb0501e), MAT.STONE); ctx.B.cyl(x, 0.2, z, 0.12, 0.1, 0.1, 7, rgb(0xd8d8d0), MAT.STONE); }

export function buildRoadside(ctx) {
  const { B, C, H } = ctx;
  // fourgon + éclairage de départ
  van(ctx, P.van.x, P.van.z, Math.PI);
  ctx.noTreeRects.push({ c: true, x: P.spawn.x, z: P.spawn.z, r: 9 });
  ctx.interact.push({ id: 'van_radio', type: 'note', note: 'dispatch', x: 0.9, y: 1.1, z: 134.4, r: 2.6, auto: true });
  // panneau d'entrée de zone
  post(ctx, 5.2, 112, 2.4, 0.06); post(ctx, 7.2, 112, 2.4, 0.06); sign(ctx, 'road_restricted', 6.2, 1.9, 112.06, 1.7, 0.85, 0);
  // fourche : panneau vers l'évacuation (est) et poste forestier (ouest)
  post(ctx, 3.6, 107, 2.2, 0.05); sign(ctx, 'exit_arrow', 3.6, 1.85, 107.05, 0.8, 0.4, 0.4);
  post(ctx, -15.6, 77, 2.2, 0.05); sign(ctx, 'cabin_sign', -15.6, 1.85, 77.05, 0.7, 0.45, -0.3);
  // camion épave sur la route + carnet
  truckWreck(ctx, P.truck.x, P.truck.z);
  addNote(ctx, 'note_truck', 'road_truck', -4.4, 1.1, 71.2, { r: 1.6 });
  addPickup(ctx, 'flare_truck', 'flare', -4.2, 0.12, 69.5, { rot: 0.4, ground: true });
  // barrières, cônes
  jersey(ctx, -1.8, 44, 0.2); jersey(ctx, 0.5, 43.6, -0.1); jersey(ctx, -4.4, 44.4, 0.3); cone(ctx, 2.4, 45); cone(ctx, 3.6, 46.2); cone(ctx, 4.6, 48); cone(ctx, -6.6, 45);
  jersey(ctx, 1.9, 20.8, 0.9);
  addPickup(ctx, 'bat_road', 'battery', -3.6, 0.2, 30.5, { ground: true });
  // glissières le long des virages
  for (const [i0, i1] of [[18, 34], [40, 52]]) for (let i = i0; i < i1; i += 2) { const a = ROAD[i], b = ROAD[i + 2]; if (!b) break; const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l; B.use(a[0], a[1]); B.limb([a[0] + nx * 3.9, 0.7, a[1] + nz * 3.9], [b[0] + nx * 3.9, 0.7, b[1] + nz * 3.9], 0.1, 0.1, 4, rgb(0x6a6e70), MAT.METAL); B.limb([a[0] + nx * 3.9, 0.0, a[1] + nz * 3.9], [a[0] + nx * 3.9, 0.7, a[1] + nz * 3.9], 0.05, 0.05, 4, rgb(0x3a3c3c), MAT.METAL); C.addCyl(a[0] + nx * 3.9, a[1] + nz * 3.9, 0.12, 0, 1, 'rail'); }
  // poteaux électriques le long de la route
  const pts = []; for (let i = 6; i < ROAD.length - 8; i += 14) { const p = ROAD[i], q = ROAD[i + 1]; const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz); const x = p[0] + (-dz / l) * 5.6, z = p[1] + (dx / l) * 5.6; pts.push([x, z, pole(ctx, x, z, 8.5)]); }
  for (let i = 0; i < pts.length - 1; i++) for (const dy of [0, 0.3]) cable(ctx, [pts[i][0], pts[i][2] + dy, pts[i][1]], [pts[i + 1][0], pts[i + 1][2] + dy, pts[i + 1][1]], 1.0, 0.02);
  // bidons / pneus / sacs
  for (let k = 0; k < 6; k++) { const i = 6 + k * 8, p = ROAD[i]; B.use(p[0], p[1]); B.cyl(p[0] + 3.3, 0.04, p[1] + 1, 0.4, 0.4, 0.25, 9, rgb(0x141414), MAT.FABRIC, { capTop: true }); }
  // sentier est : une pancarte repère
}

function cabinInterior(ctx, cb) {
  inside(ctx, () => {
    box(ctx, -86.4, 0.1, 49.2, 1.6, 0.5, 2.2, COL.cloth, MAT.FABRIC, { tag: 'bunk' }); box(ctx, -86.4, 0.1, 49.2, 0.1, 1.0, 2.2, COL.woodDark, MAT.WOOD, { noCol: true });
    desk(ctx, -83.3, 51.6, 1.5, 0.8, 0, 0.1); chair(ctx, -83.3, 50.6, 0, 0.1);
    box(ctx, -86.6, 0.1, 52.3, 0.9, 0.9, 0.6, rgb(0x2a2a2a), MAT.METAL, { tag: 'stove' }); ctx.B.use(-86.6, 52.3); ctx.B.cyl(-86.6, 1.0, 52.3, 0.07, 0.07, 1.8, 6, COL.metalDark, MAT.METAL);
    locker(ctx, -84.2, 47.45, 0, 0.1, 'cabin_wardrobe');
    shelf(ctx, -81.1, 51.7, 2.2, 'z', 0.1, { face: -1, h: 1.7 });
    addNote(ctx, 'note_ranger', 'ranger_log', -83.0, 0.92, 51.5, { r: 1.2 }); addPickup(ctx, 'bat_cabin', 'battery', -83.7, 0.92, 51.7); addPickup(ctx, 'med_cabin', 'medkit', -81.15, 1.1, 51.1); addPickup(ctx, 'flare_cabin', 'flare', -81.15, 1.55, 52.0);
  });
  sign(ctx, 'cabin_rules', -87.3, 1.7, 50.6, 1.4, 0.7, Math.PI / 2);
  ctx.interact.push({ id: 'note_rules', type: 'note', note: 'ranger_rules', x: -86.9, y: 1.6, z: 50.6, r: 1.4 });
  lamp(ctx, { x: -83.3, y: 1.6, z: 51.4, kind: 'bulb', group: 'cabin', rad: 8, color: [1, 0.7, 0.35], intensity: 1.1, flicker: 0.12 });
}

export function buildCabin(ctx) {
  const { B, C } = ctx, cx = P.cabin.x, cz = P.cabin.z; ctx.noTreeRects.push({ c: true, x: cx, z: cz, r: 14 });
  const x0 = -87.5, x1 = -80.5, z0 = 47, z1 = 53;
  floorSlab(ctx, x0, z0, x1, z1, 0.1, rgb(0x4a3a28), MAT.WOOD);
  wall(ctx, 'x', x0, x1, z0, 0.25, 0, 2.7, [], COL.cabinWood, MAT.WOOD, { side: 'pos' }); wall(ctx, 'x', x0, x1, z1, 0.25, 0, 2.7, [], COL.cabinWood, MAT.WOOD, { side: 'neg' });
  wall(ctx, 'z', z0, z1, x0, 0.25, 0, 2.7, [], COL.cabinWood, MAT.WOOD, { side: 'pos' }); wall(ctx, 'z', z0, z1, x1, 0.25, 0, 2.7, [{ c: 50, w: 1.2, h: 2.2 }], COL.cabinWood, MAT.WOOD, { side: 'neg' });
  gable(ctx, x0, z0, x1, z1, 2.7, 1.6, rgb(0x3a2e24), 0.6);
  door(ctx, { id: 'd_cabin', axis: 'z', x: x1, z: 49.4, dir: 1, w: 1.2, h: 2.2, y: 0.1, style: 'wood', swing: 1, noCreature: true });
  sign(ctx, 'cabin_sign', x1 + 0.2, 2.45, 50, 0.7, 0.45, Math.PI / 2);
  // fenêtre éclairée de l'intérieur
  B.use(cx, cz); B.aabb(x1 + 0.13, 1.2, 51.2, x1 + 0.16, 1.9, 52.5, rgb(1, 0.65, 0.3), MAT.EMIT, { ao: 1 });
  // porche
  floorSlab(ctx, x1, 48.3, x1 + 2.2, 51.7, 0.1, rgb(0x4a3a28), MAT.WOOD); post(ctx, x1 + 2.1, 48.4, 2.6, 0.08, COL.woodDark); post(ctx, x1 + 2.1, 51.6, 2.6, 0.08, COL.woodDark);
  B.use(cx, cz); B.aabb(x1, 2.6, 48.3, x1 + 2.4, 2.7, 51.7, COL.woodDark, MAT.WOOD, { bottom: true });
  cabinInterior(ctx, { x0, x1, z0, z1 });
  // abri à outils (cisaille) : porte côté cabane
  const sx0 = -77, sx1 = -73.5, sz0 = 54.5, sz1 = 57.5;
  floorSlab(ctx, sx0, sz0, sx1, sz1, 0.1, rgb(0x3a2e22), MAT.WOOD);
  wall(ctx, 'x', sx0, sx1, sz0, 0.2, 0, 2.4, [{ c: -75.2, w: 1.0, h: 2.0 }], COL.woodDark, MAT.WOOD, { side: 'neg' }); wall(ctx, 'x', sx0, sx1, sz1, 0.2, 0, 2.4, [], COL.woodDark, MAT.WOOD, { side: 'pos' });
  wall(ctx, 'z', sz0, sz1, sx0, 0.2, 0, 2.4, [], COL.woodDark, MAT.WOOD, { side: 'pos' }); wall(ctx, 'z', sz0, sz1, sx1, 0.2, 0, 2.4, [], COL.woodDark, MAT.WOOD, { side: 'neg' });
  gable(ctx, sx0, sz0, sx1, sz1, 2.4, 1.0, rgb(0x2e2820), 0.3);
  door(ctx, { id: 'd_toolshed', axis: 'x', x: -75.7, z: sz0, dir: 1, w: 1.0, h: 2.0, y: 0.1, style: 'wood', swing: -1 });
  inside(ctx, () => { box(ctx, -75.5, 0.1, 57.0, 2.8, 0.85, 0.6, COL.woodDark, MAT.WOOD, { tag: 'bench' }); box(ctx, -76.5, 0.1, 55.4, 0.5, 0.5, 0.5, COL.metal, MAT.METAL, { tag: 'tool' }); addPickup(ctx, 'cutters', 'cutters', -75.6, 0.98, 56.95, { rot: 0.3 }); addPickup(ctx, 'bat_toolshed', 'battery', -74.2, 0.98, 56.9); });
  lamp(ctx, { x: -75.2, y: 2.2, z: 56, kind: 'bulb', group: 'cabin', rad: 5, color: [1, 0.7, 0.35], intensity: 0.7, flicker: 0.2 });
  // feu de camp (braises) + bûches
  const fx = cx + 5, fz = cz + 8; ctx.fire = { x: fx, z: fz };
  B.use(fx, fz); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; B.sphere(fx + Math.cos(a) * 0.7, 0.12, fz + Math.sin(a) * 0.7, 0.2, 0.15, 0.2, 5, 3, rgb(0x3a3a3a), MAT.STONE); }
  B.sphere(fx, 0.08, fz, 0.4, 0.1, 0.4, 7, 3, rgb(1, 0.35, 0.08), MAT.EMIT); B.limb([fx - 0.3, 0.2, fz - 0.2], [fx + 0.3, 0.3, fz + 0.2], 0.07, 0.06, 5, rgb(0x2a1a10), MAT.BARK); B.limb([fx - 0.3, 0.3, fz + 0.2], [fx + 0.3, 0.2, fz - 0.2], 0.07, 0.06, 5, rgb(0x2a1a10), MAT.BARK);
  lamp(ctx, { x: fx, y: 0.7, z: fz, kind: 'none', group: 'cabin', rad: 15, color: [1, 0.5, 0.18], intensity: 1.3, flicker: 0.4 });
  for (const [dx, dz, ry] of [[-1.6, 0.4, 0.3], [0.5, -1.8, 1.4], [1.8, 0.3, 0.1]]) box(ctx, fx + dx, 0, fz + dz, 1.3, 0.38, 0.4, rgb(0x3a2a1a), MAT.BARK, { ry, tag: 'seat', noCol: false });
  // tas de bois, billot, latrines
  box(ctx, -79.2, 0, 46.2, 2.0, 1.0, 0.8, rgb(0x3a2a1a), MAT.BARK, { tag: 'wood' }); box(ctx, -90.5, 0, 55, 1.2, 2.2, 1.2, COL.woodDark, MAT.WOOD, { tag: 'outhouse' });
  barrel(ctx, -79.5, 56, COL.green, 0); crate(ctx, -78, 58, 0.8, 0.3, 0);
}

export function buildLZ(ctx) {
  const { B, C } = ctx, lx = P.lz.x, lz = P.lz.z; ctx.noTreeRects.push({ c: true, x: lx, z: lz, r: P.lz.r + 1 });
  // hélisurface béton + marquages
  B.use(lx, lz); B.cyl(lx, 0.0, lz, 8.2, 8.2, 0.12, 24, rgb(0x4a4c4c), MAT.STONE, { capTop: true }); B.annulus(lx, 0.13, lz, 6.8, 7.2, 24, rgb(0xb8b6a8), MAT.STONE);
  B.aabb(lx - 1.8, 0.13, lz - 2.2, lx - 1.3, 0.135, lz + 2.2, rgb(0xb8b6a8), MAT.STONE, { ao: 1 }); B.aabb(lx + 1.3, 0.13, lz - 2.2, lx + 1.8, 0.135, lz + 2.2, rgb(0xb8b6a8), MAT.STONE, { ao: 1 }); B.aabb(lx - 1.4, 0.13, lz - 0.25, lx + 1.4, 0.135, lz + 0.25, rgb(0xb8b6a8), MAT.STONE, { ao: 1 });
  C.addCyl(lx, lz, 8.2, 0, 0.12, 'pad');
  // feux d'atterrissage (s'allument avec la balise)
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, x = lx + Math.cos(a) * 7.6, z = lz + Math.sin(a) * 7.6; B.use(x, z); B.cyl(x, 0.1, z, 0.1, 0.08, 0.3, 6, COL.metalDark, MAT.METAL); lamp(ctx, { x, y: 0.5, z, kind: 'bulb', group: 'lz', rad: 6, color: [1, 0.75, 0.2], intensity: 0.9 }); }
  // projecteurs
  for (const [dx, dz] of [[-12, -8], [-12, 10], [13, 2]]) { const x = lx + dx, z = lz + dz; B.use(x, z); B.cyl(x, 0, z, 0.1, 0.08, 6.4, 6, COL.metalDark, MAT.METAL); C.addCyl(x, z, 0.14, 0, 3, 'pole'); lamp(ctx, { x, y: 6.2, z, kind: 'flood', group: 'lz', rad: 24, color: [1, 0.95, 0.85], intensity: 1.2, yaw: dx < 0 ? -Math.PI / 2 : Math.PI / 2 }); }
  // console de balise
  const bx = lx - 8.6, bz = lz + 4.4; box(ctx, bx, 0, bz, 0.9, 1.15, 0.6, COL.metal, MAT.METAL, { tag: 'beaconcab' }); sign(ctx, 'beacon', bx, 1.0, bz + 0.31, 0.6, 0.3, 0);
  B.use(bx, bz); B.aabb(bx - 0.3, 1.15, bz - 0.2, bx + 0.3, 1.2, bz + 0.2, COL.metalDark, MAT.METAL); B.limb([bx, 1.2, bz], [bx, 4.6, bz], 0.04, 0.02, 5, COL.metal, MAT.METAL); B.sphere(bx, 4.7, bz, 0.12, 0.12, 0.12, 6, 4, rgb(1, 0.2, 0.1), MAT.BLINK);
  ctx.interact.push({ id: 'beacon', type: 'beacon', x: bx, y: 1.0, z: bz + 0.9, r: 1.9 }); ctx.beaconPos = { x: bx, z: bz };
  // abri avec consigne + casier
  const ax = lx - 4, az = lz - 13;
  floorSlab(ctx, ax - 2, az - 1.6, ax + 2, az + 1.6, 0.06, rgb(0x303230)); wall(ctx, 'x', ax - 2, ax + 2, az - 1.6, 0.2, 0, 2.5, [], COL.concrete, 0, { side: 'pos' }); wall(ctx, 'z', az - 1.6, az + 1.6, ax - 2, 0.2, 0, 2.5, [], COL.concrete, 0, { side: 'pos' }); wall(ctx, 'z', az - 1.6, az + 1.6, ax + 2, 0.2, 0, 2.5, [], COL.concrete, 0, { side: 'neg' });
  ceilSlab(ctx, ax - 2.2, az - 1.8, ax + 2.2, az + 1.8, 2.5, 0.25);
  inside(ctx, () => { locker(ctx, ax + 1.6, az - 1.2, 0, 0.06, 'lz_locker'); box(ctx, ax - 0.6, 0.06, az - 1.2, 1.6, 0.45, 0.5, COL.woodDark, MAT.WOOD, { tag: 'bench' }); addNote(ctx, 'note_lz', 'lz_sign_note', ax - 0.6, 0.55, az - 1.1, { r: 1.3 }); addPickup(ctx, 'bat_lz', 'battery', ax + 0.8, 0.52, az - 1.2); addPickup(ctx, 'med_lz', 'medkit', ax - 1.4, 0.52, az - 1.2); });
  sign(ctx, 'lz_sign', lx - 15.5, 1.7, lz + 0.5, 1.6, 0.8, Math.PI / 2); post(ctx, lx - 15.4, lz - 0.2, 2.2, 0.05); post(ctx, lx - 15.4, lz + 1.2, 2.2, 0.05);
  lamp(ctx, { x: ax, y: 2.3, z: az, kind: 'bulb', group: 'lz', rad: 6, color: [1, 0.85, 0.6] });
  // manche à air + rochers pour couvrir
  B.use(lx + 14, lz + 5); B.cyl(lx + 14, 0, lz + 5, 0.06, 0.05, 5, 5, COL.metalDark, MAT.METAL); B.cone(lx + 14.7, 4.5, lz + 5, 0.3, 1.3, 7, rgb(0xb0501e), MAT.FABRIC);
  for (const [dx, dz, s] of [[10, -9, 1.4], [-7, 12, 1.1], [12, 8, 1.6]]) { B.use(lx + dx, lz + dz); B.sphere(lx + dx, s * 0.3, lz + dz, s * 1.2, s * 0.8, s, 6, 4, rgb(0x2f3033), MAT.STONE); C.addCyl(lx + dx, lz + dz, s * 0.95, 0, s * 0.8, 'rock'); }
  barrel(ctx, lx - 9.5, lz - 5.5, COL.red, 0.0); barrel(ctx, lx - 9.6, lz - 6.3, COL.red, 0.0); crate(ctx, lx - 10.5, lz + 7, 1.0, 0.3, 0); crate(ctx, lx - 9.7, lz + 7.4, 0.8, 1.1, 0);
}
