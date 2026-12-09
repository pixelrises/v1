// Souterrain technique (Vault B) + chambre de résonance + conduit bas. Sol à y = -9.
import { MAT, rgb } from '../render/builder.js';
import { FLOOR_U } from './zones.js';
import { COL, solid, wall, inside, lamp, door, box, crate, barrel, shelf, locker, rack, pipeRun, cable, sign, addPickup, addNote } from './arch.js';
import { TAU } from '../core/math.js';

const Y = FLOOR_U, CH = 3.0; // hauteur de couloir
const ROCK = rgb(0x3a3b3d), ROCK2 = rgb(0x2c2d30), CONC = rgb(0x4b4d4e);

function ugFloor(ctx, x0, z0, x1, z1, col = rgb(0x333536)) { solid(ctx, x0, Y - 0.6, z0, x1, Y, z1, col, MAT.STONE, { ao: 1, fe: { '+y': 0 }, tag: 'ugfloor' }); }
function ugCeil(ctx, x0, z0, x1, z1, y, col = ROCK2) { ctx.B.use((x0 + x1) / 2, (z0 + z1) / 2); ctx.B.exp = 0; ctx.B.aabb(x0, y, z0, x1, y + 0.6, z1, col, MAT.STONE, { bottom: true, ao: 1, fe: { '-y': 0, '+y': 0 } }); ctx.C.addBox(x0, y, z0, x1, y + 0.6, z1, 'ugceil', { floor: false }); }
function wallU(ctx, axis, a0, a1, fixed, h, openings, col = CONC) { wall(ctx, axis, a0, a1, fixed, 0.4, Y - 0.6, h + 0.6, openings, col, MAT.STONE, { side: 'both' }); }

export function buildUnderground(ctx) {
  const { B, C } = ctx; B.exp = 0;
  const zA = -37.6, zB = -34.4; // couloir principal
  // ===== couloir principal : x 35.7 → 70 =====
  ugFloor(ctx, 35.7, zA, 70.2, zB); ugCeil(ctx, 35.7, zA - 0.4, 71.0, zB + 0.4, Y + CH);
  wallU(ctx, 'x', 35.7, 70.2, zA - 0.2, CH, [], CONC); wallU(ctx, 'x', 35.7, 70.2, zB + 0.2, CH, [{ c: 52, w: 3.0, h: 2.7 }], CONC); // ouverture sud vers le vault
  // ===== branche sud + salle de stockage (Vault B) =====
  ugFloor(ctx, 50.5, zB, 53.5, -20); ugCeil(ctx, 50.1, zB, 53.9, -20, Y + CH);
  wallU(ctx, 'z', zB, -20, 50.3, CH, []); wallU(ctx, 'z', zB, -20, 53.7, CH, []);
  const V = { x0: 43, x1: 63, z0: -20, z1: -8 };
  ugFloor(ctx, V.x0, V.z0, V.x1, V.z1); ugCeil(ctx, V.x0 - 0.4, V.z0 - 0.4, V.x1 + 0.4, V.z1 + 0.4, Y + CH + 0.4);
  wallU(ctx, 'x', V.x0, V.x1, V.z0 - 0.2, CH + 0.4, [{ c: 52, w: 3.0, h: 2.7 }]); wallU(ctx, 'x', V.x0, V.x1, V.z1 + 0.2, CH + 0.4, []); wallU(ctx, 'z', V.z0, V.z1, V.x0 - 0.2, CH + 0.4, []);
  wallU(ctx, 'z', V.z0, V.z1, V.x1 + 0.2, CH + 0.4, [{ c: -14, w: 1.4, h: 1.3 }]); // sortie du conduit bas (porte basse)
  // ===== chambre de résonance =====
  const R = { x0: 71, x1: 99, z0: -52, z1: -22 };
  ugFloor(ctx, R.x0, R.z0, R.x1, R.z1, rgb(0x2a2b2d)); ugCeil(ctx, R.x0 - 0.4, R.z0 - 0.4, R.x1 + 0.4, R.z1 + 0.4, -1.4);
  wallU(ctx, 'z', R.z0, R.z1, R.x0 - 0.2, 8.0, [{ c: -36, w: 3.2, h: 2.8 }], ROCK); wallU(ctx, 'z', R.z0, R.z1, R.x1 + 0.2, 8.0, [], ROCK); wallU(ctx, 'x', R.x0, R.x1, R.z0 - 0.2, 8.0, [], ROCK); wallU(ctx, 'x', R.x0, R.x1, R.z1 + 0.2, 8.0, [{ c: 84, w: 1.4, h: 1.3 }], ROCK);
  // petit sas entre le couloir et la chambre (x 70.2 → 71)
  ugFloor(ctx, 70.2, zA, R.x0, zB);
  // ===== conduit bas (accroupi) : chambre (84,-22) → sud → ouest → salle V (63,-14) =====
  const dh = 1.25, dy1 = Y + dh;
  const duct = (x0, z0, x1, z1) => { ugFloor(ctx, x0, z0, x1, z1, rgb(0x2c2e30)); solid(ctx, x0, dy1, z0, x1, dy1 + 0.35, z1, rgb(0x3a3c3e), MAT.STONE, { ao: 1, fe: { '-y': 0, '+y': 0 }, bottom: true, tag: 'ductceil', floor: false }); };
  duct(83.4, -22.2, 84.6, -13.4); duct(63, -14.6, 84.6, -13.4);
  solid(ctx, 83.2, Y, -22.2, 83.4, dy1 + 0.3, -13.2, ROCK2, MAT.STONE, { fe: { '+x': 0 } }); solid(ctx, 84.6, Y, -22.2, 84.8, dy1 + 0.3, -14.6, ROCK2, MAT.STONE, { fe: { '-x': 0 } });
  solid(ctx, 63, Y, -13.4, 84.8, dy1 + 0.3, -13.2, ROCK2, MAT.STONE, { fe: { '-z': 0 } }); solid(ctx, 63, Y, -14.8, 83.4, dy1 + 0.3, -14.6, ROCK2, MAT.STONE, { fe: { '+z': 0 } });
  door(ctx, { id: 'd_duct', axis: 'z', x: 62.9, z: -14.6, dir: 1, w: 1.2, h: 1.25, y: Y, style: 'grate', kind: 'slide', lock: 'duct', slide: 1.3 });
  // ===== porte de la chambre (disjoncteurs) =====
  door(ctx, { id: 'd_vault', axis: 'z', x: 70.4, z: zA, dir: 1, w: zB - zA, h: 2.8, y: Y, style: 'metal', kind: 'slide', lock: 'breaker', slide: 3.4 });
  // ===== éclairage & mobilier du couloir =====
  inside(ctx, () => {
    pipeRun(ctx, [[36.5, Y + 2.7, zA + 0.15], [69.5, Y + 2.7, zA + 0.15]], 0.09, rgb(0x6a2a24)); pipeRun(ctx, [[36.5, Y + 2.45, zA + 0.15], [69.5, Y + 2.45, zA + 0.15]], 0.05, COL.metal);
    for (let i = 0; i < 7; i++) cable(ctx, [38 + i * 4.6, Y + 2.9, zB - 0.1], [41 + i * 4.6, Y + 2.9, zB - 0.1], 0.18, 0.015);
    locker(ctx, 44.5, zB - 0.45, Math.PI, Y, 'ug_locker1'); box(ctx, 60, Y, zA + 0.5, 1.2, 0.8, 0.8, COL.metalDark, MAT.METAL, { tag: 'cabinet' }); crate(ctx, 57.5, zB - 0.55, 0.8, 0.4, Y); crate(ctx, 38.5, zA + 0.6, 0.9, 0.2, Y);
    addPickup(ctx, 'bat_ug1', 'battery', 60.2, Y + 0.84, zA + 0.5);
    // armoire de disjoncteurs (énigme)
    box(ctx, 66.2, Y, zA + 0.35, 1.8, 2.0, 0.3, rgb(0x2a3034), MAT.METAL, { tag: 'breaker_cab' }); sign(ctx, 'breaker', 66.2, Y + 1.85, zA + 0.52, 0.8, 0.4, 0);
    // vault : étagères, casiers, caisses
    shelf(ctx, 48, -9.6, 6, 'x', Y, { face: -1 }); shelf(ctx, 58, -9.6, 5, 'x', Y, { face: -1 }); shelf(ctx, 43.6, -14, 5, 'z', Y, { face: 1 });
    locker(ctx, 61.9, -18.4, -Math.PI / 2, Y, 'ug_locker2'); locker(ctx, 61.9, -17.6, -Math.PI / 2, Y); crate(ctx, 56, -16, 1.0, 0.3, Y); crate(ctx, 57.1, -16.4, 0.8, 0.9, Y); barrel(ctx, 46, -18.2, COL.rust, Y); barrel(ctx, 46.8, -18.5, COL.green, Y);
    addPickup(ctx, 'flare_ug', 'flare', 47.4, Y + 1.5, -9.9); addPickup(ctx, 'med_ug', 'medkit', 57.8, Y + 0.9, -9.9); addPickup(ctx, 'bat_ug2', 'battery', 49.0, Y + 1.0, -9.95); addPickup(ctx, 'flare_ug2', 'flare', 44.3, Y + 1.0, -13.0);
  });
  sign(ctx, 'vault_b', 37.5, Y + 2.2, zA + 0.22, 1.5, 0.75, 0); sign(ctx, 'resonance', 69.6, Y + 2.7, zB - 0.2, 1.5, 0.75, Math.PI);
  ctx.interact.push({ id: 'breaker', type: 'breaker', x: 66.2, y: Y + 1.2, z: zA + 1.4, r: 1.7 });
  // lumières : fluos (alimentation), secours rouges
  for (let x = 40; x < 70; x += 8) lamp(ctx, { x, y: Y + 2.85, z: -36, kind: 'tube', group: 'power', rad: 9, color: [0.85, 0.9, 1], intensity: 0.85, flicker: x % 16 === 0 ? 0.5 : 0.08 });
  lamp(ctx, { x: 52, y: Y + 2.8, z: -27, kind: 'tube', group: 'power', rad: 8, color: [0.85, 0.9, 1], intensity: 0.8, flicker: 0.1 });
  for (const [x, z] of [[48, -14], [57, -14]]) lamp(ctx, { x, y: Y + 3.2, z, kind: 'tube', group: 'power', rad: 9, color: [0.9, 0.95, 1], intensity: 0.8, flicker: 0.3 });
  for (const [x, z] of [[38, -36], [54, -36], [52, -22], [68, -36]]) lamp(ctx, { x, y: Y + 2.6, z, kind: 'redlamp', group: 'always', rad: 5, color: [1, 0.1, 0.05], intensity: 0.7 });

  // ===== chambre : la Source, le nid, établi du fusible =====
  const sx = 91, sz = -37;
  ctx.source = { x: sx, y: Y, z: sz };
  B.use(sx, sz); B.exp = 0;
  B.cyl(sx, Y, sz, 4.6, 4.0, 0.7, 16, rgb(0x2c2a2a), MAT.SKIN, { capTop: true });
  for (let i = 0; i < 11; i++) { // côtes-pétales en arc
    const a = (i / 11) * TAU, c = Math.cos(a), s = Math.sin(a), pts = [];
    for (let k = 0; k <= 7; k++) { const t = k / 7, r = 3.6 - Math.sin(t * Math.PI * 0.5) * 2.4 + Math.sin(t * 3.1) * 0.3, y = Y + 0.6 + t * 6.3; pts.push([sx + c * r, y, sz + s * r]); }
    for (let k = 0; k < pts.length - 1; k++) B.limb(pts[k], pts[k + 1], 0.32 * (1 - k / 9), 0.32 * (1 - (k + 1) / 9), 6, rgb(0x8a8479), MAT.SKIN, k === 0);
    for (let k = 1; k < 7; k += 2) { const q = pts[k], a2 = ((i + 1) / 11) * TAU, r2 = Math.hypot(q[0] - sx, q[2] - sz); B.limb(q, [sx + Math.cos(a2) * r2, q[1], sz + Math.sin(a2) * r2], 0.07, 0.07, 4, rgb(0x6a645a), MAT.SKIN, false); }
  }
  // membranes sombres entre les côtes (anneaux) et câbles qui descendent vers le sol
  for (let k = 0; k < 4; k++) B.cyl(sx, Y + 1.2 + k * 1.3, sz, 3.0 - k * 0.55, 2.6 - k * 0.55, 0.12, 11, rgb(0x4a2a30), MAT.SKIN);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.2, e = 7 + (i % 3) * 3; const pts = []; for (let k = 0; k <= 6; k++) { const t = k / 6; pts.push([sx + Math.cos(a) * (4 + t * e), Y + 0.1 + Math.sin(t * 3) * 0.1, sz + Math.sin(a) * (4 + t * e) * 1.0]); } B.tube(pts, 0.08, 5, rgb(0x1a1a1c), MAT.FABRIC); }
  C.addCyl(sx, sz, 4.7, Y, Y + 8, 'source');
  ctx.sourceCore = { x: sx, y: Y + 3.4, z: sz };
  lamp(ctx, { x: sx, y: Y + 3.4, z: sz, kind: 'none', group: 'always', rad: 20, color: [0.25, 0.5, 1.0], intensity: 1.15, flicker: 0.0, pulse: true });
  // stalactites + rochers de la chambre
  const rr = ctx.rnd;
  for (let i = 0; i < 60; i++) { const x = R.x0 + 1 + rr() * (R.x1 - R.x0 - 2), z = R.z0 + 1 + rr() * (R.z1 - R.z0 - 2); if (Math.hypot(x - sx, z - sz) < 5) continue; B.use(x, z); B.cone(x, -1.4 - 0.1 - (0.8 + rr() * 1.8), z, 0.35 + rr() * 0.4, 0.9 + rr() * 1.8, 6, ROCK, MAT.STONE); }
  for (let i = 0; i < 18; i++) { const x = R.x0 + 1.5 + rr() * (R.x1 - R.x0 - 3), z = R.z0 + 1.5 + rr() * (R.z1 - R.z0 - 3); if (Math.hypot(x - sx, z - sz) < 6.5 || (x < 74 && z > -40 && z < -33)) continue; const s = 0.5 + rr() * 1.2; B.use(x, z); B.sphere(x, Y + s * 0.3, z, s * 1.2, s * 0.8, s, 6, 4, rgb(0x2a2c2e), MAT.STONE); C.addCyl(x, z, s * 0.95, Y, Y + s * 0.8, 'rock'); }
  // nid (NO) : tas de tissus, câbles, os
  const nx = 77, nz = -47; ctx.nest = { x: nx, z: nz };
  B.use(nx, nz); for (let i = 0; i < 18; i++) { const a = rr() * TAU, d = rr() * 2.6; B.sphere(nx + Math.cos(a) * d, Y + 0.25 + rr() * 0.3, nz + Math.sin(a) * d, 0.5 + rr() * 0.6, 0.3 + rr() * 0.3, 0.5 + rr() * 0.6, 6, 4, [0.12 + rr() * 0.12, 0.1 + rr() * 0.1, 0.1 + rr() * 0.1], MAT.FABRIC); }
  for (let i = 0; i < 10; i++) { const a = rr() * TAU, d = 0.6 + rr() * 2.2, p = [nx + Math.cos(a) * d, Y + 0.5, nz + Math.sin(a) * d]; B.limb(p, [p[0] + (rr() - 0.5) * 1.4, Y + 0.5 + rr() * 0.4, p[2] + (rr() - 0.5) * 1.4], 0.05, 0.04, 4, rgb(0xb8b2a0), MAT.STONE); }
  C.addCyl(nx, nz, 2.4, Y, Y + 0.7, 'nest');
  addNote(ctx, 'note_ines', 'vault_ines', nx + 2.9, Y + 0.12, nz + 0.6, { r: 1.5 }); addNote(ctx, 'note_nest', 'nest_note', nx + 1.0, Y + 0.12, nz + 2.8, { r: 1.5 });
  // établi (S) avec le fusible
  box(ctx, 80, Y, -23.6, 3.6, 0.9, 0.9, COL.woodDark, MAT.WOOD, { tag: 'bench' }); box(ctx, 80, Y + 0.9, -23.6, 3.7, 0.06, 1.0, COL.metalDark, MAT.METAL, { noCol: true });
  addPickup(ctx, 'fuse', 'fuse', 80.8, Y + 1.0, -23.6, { rot: 0.9 }); box(ctx, 78.4, Y + 0.96, -23.6, 0.5, 0.25, 0.3, COL.metalDark, MAT.METAL, { noCol: true });
  crate(ctx, 76.5, -23.2, 0.9, 0.2, Y); barrel(ctx, 86.4, -23.2, COL.green, Y); locker(ctx, 74.5, -23.2, 0, Y, 'ug_locker3');
  // levier du conduit (déverrouille la grille côté vault)
  box(ctx, 82.2, Y, -22.6, 0.4, 1.2, 0.3, COL.metal, MAT.METAL, { tag: 'lever_box' }); ctx.interact.push({ id: 'duct_lever', type: 'ductLever', x: 82.4, y: Y + 1.0, z: -23.4, r: 1.7 });
  // tuyaux de gros diamètre et câbles de la chambre
  pipeRun(ctx, [[R.x0 + 0.5, Y + 5.2, R.z0 + 0.6], [R.x1 - 0.5, Y + 5.2, R.z0 + 0.6]], 0.3, rgb(0x4a4c4e)); pipeRun(ctx, [[R.x1 - 0.6, Y + 0.6, R.z0 + 1], [R.x1 - 0.6, Y + 0.6, R.z1 - 1]], 0.18, rgb(0x6a2a24));
  // petits éclairages de chambre (projecteurs alimentés) — chambre sombre par défaut
  lamp(ctx, { x: 74, y: Y + 3, z: -36, kind: 'tube', group: 'power', rad: 9, color: [0.8, 0.9, 1], intensity: 0.7, flicker: 0.5 });
  lamp(ctx, { x: 80, y: Y + 2.2, z: -24.3, kind: 'bulb', group: 'power', rad: 6, color: [1, 0.8, 0.5], intensity: 0.8, flicker: 0.3 });
  B.exp = 1;
}
