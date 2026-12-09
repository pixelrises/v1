// Forêt : conifères, bouleaux, arbres morts, rochers, troncs, fougères. Colliders = cylindres.
import { MAT, rgb } from '../render/builder.js';
import { noise2, fbm, smooth, TAU } from '../core/math.js';
import { roadDist, trailDist, WORLD, TRAIL_N, TRAIL_E } from './zones.js';

const PINE_DARK = [rgb(0x0f1d14), rgb(0x12231a), rgb(0x10201a), rgb(0x16261a)];
const BARK = [rgb(0x2a1f17), rgb(0x30241a), rgb(0x241a14)];

export function buildForest(ctx) {
  const { B, C, H, rnd } = ctx; let count = 0;
  const cell = 4.3, R = 158;
  const tree = (x, z, type, s) => {
    const y = H.at(x, z); B.use(x, z); B.push(x, y - 0.15, z, rnd() * TAU, (rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.05);
    const bark = BARK[(rnd() * 3) | 0];
    if (type === 0) { // pin
      const h = (9 + rnd() * 7) * s, tr = 0.22 * s + 0.08;
      B.cyl(0, 0, 0, tr * 1.5, tr * 0.7, h * 0.95, 6, bark, MAT.BARK);
      const g = PINE_DARK[(rnd() * 4) | 0], tiers = 7;
      for (let t = 0; t < tiers; t++) { const f = t / tiers, rr = (3.1 * s) * (1 - f * 0.82) * (0.9 + rnd() * 0.2), by = h * (0.14 + f * 0.7), sh = 0.72 + 0.3 * f + (rnd() - 0.5) * 0.1; B.cone(0, by, 0, rr, h * 0.2, 9, [g[0] * sh, g[1] * sh, g[2] * sh], MAT.FOLIAGE, { phase: t }); if (t < 4) B.cone(0, by - h * 0.03, 0, rr * 0.62, h * 0.1, 7, [g[0] * 0.5, g[1] * 0.5, g[2] * 0.5], MAT.FOLIAGE); }
      C.addCyl(x, z, tr * 1.6, y - 1, y + 6, 'tree');
    } else if (type === 1) { // jeune pin
      const h = (4 + rnd() * 3) * s; B.cyl(0, 0, 0, 0.12, 0.06, h, 5, bark, MAT.BARK);
      B.cone(0, h * 0.25, 0, 1.5 * s, h * 0.8, 6, PINE_DARK[(rnd() * 4) | 0], MAT.FOLIAGE); C.addCyl(x, z, 0.22, y - 1, y + 4, 'tree');
    } else if (type === 2) { // arbre mort
      const h = (6 + rnd() * 5) * s; B.cyl(0, 0, 0, 0.3 * s, 0.1, h, 5, rgb(0x3b332c), MAT.BARK);
      const nb = 4 + ((rnd() * 4) | 0);
      for (let k = 0; k < nb; k++) { const a = rnd() * TAU, by = h * (0.35 + rnd() * 0.6), L = (1.2 + rnd() * 2) * s; B.limb([0, by, 0], [Math.cos(a) * L, by + L * 0.55, Math.sin(a) * L], 0.07, 0.02, 4, rgb(0x3b332c), MAT.BARK, false); }
      C.addCyl(x, z, 0.32 * s, y - 1, y + 6, 'tree');
    } else { // bouleau pâle
      const h = (6 + rnd() * 4) * s; B.cyl(0, 0, 0, 0.16, 0.08, h, 6, rgb(0x8d8f86), MAT.BARK);
      for (let k = 0; k < 3; k++) B.sphere((rnd() - 0.5) * 1.1, h * (0.62 + k * 0.14), (rnd() - 0.5) * 1.1, 1.3, 0.9, 1.3, 6, 4, rgb(0x2b3a1c), MAT.FOLIAGE);
      C.addCyl(x, z, 0.2, y - 1, y + 6, 'tree');
    }
    B.pop(); count++;
  };
  for (let gz = -R; gz < R; gz += cell) for (let gx = -R; gx < R; gx += cell) {
    const x = gx + rnd() * cell, z = gz + rnd() * cell, r = Math.hypot(x, z);
    if (r > R) continue;
    if (roadDist(x, z) < 5.2 || trailDist(x, z) < 2.8 || ctx.noTree(x, z, 1.2)) continue;
    const d = fbm(x * 0.03 + 7, z * 0.03 - 3, 3); // clairières naturelles
    if (d < 0.33 && rnd() < 0.8) continue;
    if (rnd() > 0.78 + d * 0.3) continue;
    const t = rnd(), type = t < 0.58 ? 0 : t < 0.7 ? 1 : t < 0.85 ? 2 : 3, sc = 0.85 + rnd() * 0.5;
    if (type === 0 && (roadDist(x, z) < 3.2 + sc * 3.0 || trailDist(x, z) < 1.8 + sc * 1.8)) continue; // les étages basses des pins ne surplombent pas la route
    tree(x, z, type, sc);
  }
  // rochers
  for (let k = 0; k < 320; k++) {
    const x = (rnd() - 0.5) * 2 * 138, z = (rnd() - 0.5) * 2 * 138; if (roadDist(x, z) < 4.5 || trailDist(x, z) < 2 || ctx.noTree(x, z, 0)) continue;
    const s = 0.4 + rnd() * rnd() * 2.2, y = H.at(x, z); B.use(x, z);
    B.sphere(x, y + s * 0.25, z, s * 1.2, s * 0.8, s, 6, 4, [0.2 + rnd() * 0.06, 0.21 + rnd() * 0.05, 0.22 + rnd() * 0.05], MAT.STONE);
    if (s > 0.8) C.addCyl(x, z, s * 0.95, y - 1, y + s * 0.8, 'rock');
  }
  // fougères / touffes (3 lames croisées)
  for (let k = 0; k < 2600; k++) {
    const x = (rnd() - 0.5) * 2 * 120, z = (rnd() - 0.5) * 2 * 120; if (roadDist(x, z) < 3.4 || ctx.noTree(x, z, -1)) continue;
    const y = H.at(x, z), h = 0.5 + rnd() * 0.6, col = rnd() < 0.5 ? rgb(0x1d3320) : rgb(0x2a3a1a); B.use(x, z);
    for (let b = 0; b < 3; b++) { const a = rnd() * TAU, ca = Math.cos(a), sa = Math.sin(a), ww = 0.18 + rnd() * 0.1; B.tri([x - sa * ww, y, z + ca * ww], [x + sa * ww, y, z - ca * ww], [x + ca * 0.5, y + h, z + sa * 0.5], col, MAT.FOLIAGE); B.tri([x + sa * ww, y, z - ca * ww], [x - sa * ww, y, z + ca * ww], [x + ca * 0.5, y + h, z + sa * 0.5], col, MAT.FOLIAGE); }
  }
  // troncs au sol (alignés sur les axes pour des colliders propres)
  for (let k = 0; k < 70; k++) {
    const x = (rnd() - 0.5) * 2 * 128, z = (rnd() - 0.5) * 2 * 128; if (roadDist(x, z) < 6 || trailDist(x, z) < 3.5 || ctx.noTree(x, z, 1.5)) continue;
    const L = 3 + rnd() * 4, rr = 0.22 + rnd() * 0.2, alongX = rnd() < 0.5, y = H.at(x, z); B.use(x, z);
    const a = [alongX ? x - L / 2 : x, y + rr, alongX ? z : z - L / 2], b = [alongX ? x + L / 2 : x, y + rr, alongX ? z : z + L / 2];
    B.limb(a, b, rr, rr * 0.9, 7, rgb(0x2c2118), MAT.BARK);
    C.addBox(Math.min(a[0], b[0]) - rr, y, Math.min(a[2], b[2]) - rr, Math.max(a[0], b[0]) + rr, y + rr * 2, Math.max(a[2], b[2]) + rr, 'log');
  }
  // souches
  for (let k = 0; k < 60; k++) {
    const x = (rnd() - 0.5) * 2 * 120, z = (rnd() - 0.5) * 2 * 120; if (roadDist(x, z) < 5 || trailDist(x, z) < 2.5 || ctx.noTree(x, z, 1)) continue;
    const y = H.at(x, z), r = 0.25 + rnd() * 0.25; B.use(x, z); B.cyl(x, y - 0.1, z, r * 1.2, r, 0.5 + rnd() * 0.4, 7, rgb(0x2b2118), MAT.BARK, { capTop: true }); C.addCyl(x, z, r, y - 1, y + 0.7, 'stump');
  }
  // passages accroupis : tronc couché en travers des sentiers (hauteur 1.15–1.7 m)
  const gates = [[TRAIL_N, 14], [TRAIL_N, 30], [TRAIL_E, 22], [TRAIL_E, 44]];
  ctx.crouchGates = [];
  for (const [tr, i] of gates) {
    const a = tr[i], b = tr[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), px = -dz / l, pz = dx / l, y = H.at(a[0], a[1]);
    const hw = 3.6; B.use(a[0], a[1]);
    B.limb([a[0] - px * hw, y + 1.4, a[1] - pz * hw], [a[0] + px * hw, y + 1.45, a[1] + pz * hw], 0.27, 0.22, 7, rgb(0x2f241a), MAT.BARK);
    B.limb([a[0] - px * hw, y + 1.4, a[1] - pz * hw], [a[0] - px * (hw + 0.5), y, a[1] - pz * (hw + 0.5)], 0.18, 0.2, 5, rgb(0x2f241a), MAT.BARK);
    B.limb([a[0] + px * hw, y + 1.45, a[1] + pz * hw], [a[0] + px * (hw + 0.5), y, a[1] + pz * (hw + 0.5)], 0.18, 0.2, 5, rgb(0x2f241a), MAT.BARK);
    // collider : série de petites boîtes le long du tronc (y+1.15 → y+1.75)
    const nseg = Math.ceil((hw * 2) / 0.8);
    for (let q = 0; q <= nseg; q++) { const t = -hw + (q / nseg) * hw * 2, cx = a[0] + px * t, cz = a[1] + pz * t; C.addBox(cx - 0.45, y + 1.15, cz - 0.45, cx + 0.45, y + 1.75, cz + 0.45, 'crouchgate', { floor: false }); }
    ctx.crouchGates.push({ x: a[0], z: a[1] });
  }
  ctx.stats.trees = count;
}
export { WORLD, noise2, smooth };
