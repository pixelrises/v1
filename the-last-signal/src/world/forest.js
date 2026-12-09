// Forest generation: spruces with bare lower trunks (readable sight-lines between trunks),
// dead snags, rocks, ferns, logs. Deterministic.
import { M } from '../render/meshbuilder.js';
import { hash2, noise2 } from '../core/rng.js';
import { C } from './palette.js';
import { terrainHeight, roadDist, compoundDist, trailDist, WORLD, HELIPAD, ACHTER, FALLEN_TREE_Z, roadX } from './layout.js';

const k3 = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

export function spruce(g, x, y, z, rnd, s = 1) {
  const h = (9 + rnd() * 8) * s, r = (0.2 + rnd() * 0.14) * s, lean = (rnd() - 0.5) * 0.5, lean2 = (rnd() - 0.5) * 0.5;
  const tx = x + lean, tz = z + lean2, bk = 0.8 + rnd() * 0.4;
  g.use(M.BARK, 0);
  g.tube(x, y - 0.4, z, x, y + 0.7, z, r * 1.9, r * 1.05, 5, k3(C.barkDark, bk), { phase: rnd() * 6 });
  g.tube(x, y + 0.7, z, tx, y + h, tz, r * 1.05, 0.03, 5, k3(C.bark, bk), { col2: k3(C.barkDark, bk), phase: rnd() * 6 });
  // dead lower branches
  const start = h * (0.26 + rnd() * 0.14), nb = 2 + Math.floor(rnd() * 4);
  for (let i = 0; i < nb; i++) {
    const by = y + 1.4 + rnd() * (start - 1.2), a = rnd() * 6.28, l = 0.5 + rnd() * 1.3;
    g.tube(x, by, z, x + Math.cos(a) * l, by - 0.1 - rnd() * 0.3, z + Math.sin(a) * l, 0.035, 0.008, 3, C.barkDark);
  }
  // foliage tiers
  g.use(M.FOLIAGE, 0);
  const tiers = 5 + Math.floor(rnd() * 2), R = (1.9 + rnd() * 1.1) * s, seg = 7, tone = 0.75 + rnd() * 0.5;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1), yy = y + start + (h - start) * t * 0.92, rad = R * (1 - t * 0.86) * (0.9 + rnd() * 0.2);
    const th = ((h - start) / tiers) * 1.7, f = (yy - y) / h, cx = x + (tx - x) * f, cz = z + (tz - z) * f;
    const sw = 0.15 + f * f * 0.9, a0 = rnd() * 6.28;
    const apex = [cx, yy + th, cz], rim = [];
    for (let j = 0; j < seg; j++) {
      const a = a0 + (j / seg) * 6.283, rr = rad * (0.72 + rnd() * 0.5);
      rim.push([cx + Math.cos(a) * rr, yy - 0.25 - rnd() * 0.7 * (1 - t), cz + Math.sin(a) * rr, Math.cos(a), Math.sin(a)]);
    }
    const cTop = k3(C.needleLit, tone), cRim = k3(C.needle, tone * (0.75 + rnd() * 0.3)), cUnder = k3(C.needleDark, tone);
    const under = [cx, yy + th * 0.12, cz];
    for (let j = 0; j < seg; j++) {
      const p = rim[j], q = rim[(j + 1) % seg];
      const np = [p[3] * 0.75, 0.66, p[4] * 0.75], nq = [q[3] * 0.75, 0.66, q[4] * 0.75], na = [(p[3] + q[3]) * 0.3, 0.85, (p[4] + q[4]) * 0.3];
      g.tri3(apex, q, p, na, nq, np, cTop, cRim, cRim, sw * 0.6, sw, sw);
      g.tri3(under, p, q, [0, -1, 0], [p[3] * 0.4, -0.9, p[4] * 0.4], [q[3] * 0.4, -0.9, q[4] * 0.4], cUnder, cUnder, cUnder, sw * 0.5, sw, sw);
    }
  }
  return r;
}

export function snag(g, x, y, z, rnd, s = 1) {
  const h = (5 + rnd() * 6) * s, r = (0.16 + rnd() * 0.12) * s; g.use(M.BARK, 0);
  const lx = (rnd() - 0.5) * 1.2, lz = (rnd() - 0.5) * 1.2, col = k3(C.dead, 0.7 + rnd() * 0.4);
  g.tube(x, y - 0.4, z, x, y + 0.6, z, r * 1.8, r, 5, k3(col, 0.7));
  g.tube(x, y + 0.6, z, x + lx, y + h, z + lz, r, r * 0.35, 5, col, { caps: true });
  const nb = 4 + Math.floor(rnd() * 5);
  for (let i = 0; i < nb; i++) {
    const f = 0.35 + rnd() * 0.6, bx = x + lx * f, by = y + h * f, bz = z + lz * f, a = rnd() * 6.28, l = 0.8 + rnd() * 1.8;
    const mx = bx + Math.cos(a) * l, my = by + 0.2 + rnd() * 0.7, mz = bz + Math.sin(a) * l;
    g.tube(bx, by, bz, mx, my, mz, 0.06 * s, 0.03, 3, col);
    const a2 = a + (rnd() - 0.5) * 1.6, l2 = 0.5 + rnd() * 1.2;
    g.tube(mx, my, mz, mx + Math.cos(a2) * l2, my + (rnd() - 0.2) * 0.9, mz + Math.sin(a2) * l2, 0.03, 0.006, 3, col);
  }
  return r;
}

export function rock(g, x, y, z, rnd, s = 1) {
  g.use(M.GENERIC, 0);
  const rx = (0.4 + rnd() * 0.9) * s, ry = (0.3 + rnd() * 0.5) * s, rz = (0.4 + rnd() * 0.9) * s;
  const col = k3(C.rock, 0.6 + rnd() * 0.5);
  g.blob(x, y + ry * 0.35, z, rx, ry, rz, [col[0] * 0.9, col[1], col[2] * 0.95], rnd, { rings: 4, segs: 6 });
  return Math.max(rx, rz);
}

export function fern(g, x, y, z, rnd) {
  g.use(M.FOLIAGE, 0);
  const n = 5 + Math.floor(rnd() * 3), tone = 0.6 + rnd() * 0.6, a0 = rnd() * 6.28;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * 6.283 + rnd() * 0.5, l = 0.45 + rnd() * 0.5, c = Math.cos(a), s = Math.sin(a), w = 0.12;
    const m = [x + c * l * 0.55, y + 0.38 + rnd() * 0.15, z + s * l * 0.55], e = [x + c * l, y + 0.18, z + s * l];
    const b0 = [x - s * 0.03, y, z + c * 0.03], b1 = [x + s * 0.03, y, z - c * 0.03], m0 = [m[0] - s * w, m[1], m[2] + c * w], m1 = [m[0] + s * w, m[1], m[2] - c * w];
    const col = k3(C.fern, tone), col2 = k3(C.fern, tone * 0.6), up = [0, 1, 0];
    g.tri3(b0, m0, m1, up, up, up, col2, col, col, 0, 0.25, 0.25); g.tri3(b0, m1, b1, up, up, up, col2, col, col2, 0, 0.25, 0);
    g.tri3(m0, e, m1, up, up, up, col, col, col, 0.25, 0.4, 0.25);
    // underside
    g.tri3(b0, m1, m0, up, up, up, col2, col2, col2, 0, 0.25, 0.25); g.tri3(m0, m1, e, up, up, up, col2, col2, col2, 0.25, 0.25, 0.4);
  }
}

export function log(g, x, y, z, ang, len, r, rnd) {
  g.use(M.BARK, 0);
  const c = Math.cos(ang), s = Math.sin(ang), col = k3(C.bark, 0.6 + rnd() * 0.4);
  const ax = x - c * len / 2, az = z - s * len / 2, bx = x + c * len / 2, bz = z + s * len / 2;
  g.tube(ax, terrainHeight(ax, az) + r * 0.7, az, bx, terrainHeight(bx, bz) + r * 0.6, bz, r, r * 0.8, 6, col, { caps: true, capCol: C.wood });
  for (let i = 0; i < 4; i++) { const t = rnd(), px = ax + (bx - ax) * t, pz = az + (bz - az) * t, py = terrainHeight(px, pz) + r; g.tube(px, py, pz, px + (rnd() - 0.5), py + 0.3 + rnd() * 0.7, pz + (rnd() - 0.5), 0.05, 0.01, 3, col); }
}

export function populateForest(chunkFor, coll, rnd, extraClear) {
  const trees = [];
  const clear = (x, z) => {
    if (compoundDist(x, z) < 5) return false;
    if (roadDist(x, z) < 5.2) return false;
    if (trailDist(x, z) < 2.6) return false;
    if (Math.hypot(x - HELIPAD.x, z - HELIPAD.z) < HELIPAD.r + 5) return false;
    if (Math.hypot(x - ACHTER.x, z - ACHTER.z) < 6.5) return false;
    for (const e of extraClear) if (Math.hypot(x - e[0], z - e[1]) < e[2]) return false;
    return true;
  };
  const S = 4.6;
  for (let gx = -WORLD + 2; gx < WORLD - 2; gx += S) for (let gz = -WORLD + 2; gz < WORLD - 2; gz += S) {
    const i = Math.round(gx * 10), j = Math.round(gz * 10);
    const dens = 0.42 + 0.4 * noise2(gx * 0.02 + 9, gz * 0.02 + 4);
    if (hash2(i, j) > dens) continue;
    const x = gx + (hash2(i + 7, j) - 0.5) * S * 0.85, z = gz + (hash2(i, j + 13) - 0.5) * S * 0.85;
    if (!clear(x, z)) continue;
    const y = terrainHeight(x, z), g = chunkFor(x, z), dead = hash2(i + 3, j + 5) < 0.1;
    const r = dead ? snag(g, x, y, z, rnd) : spruce(g, x, y, z, rnd, 0.8 + hash2(i + 1, j + 1) * 0.45);
    coll.addCircle(x, z, r + 0.08, y - 2, y + 12, 'tree'); trees.push([x, z]);
  }
  // undergrowth
  for (let n = 0; n < 5200; n++) {
    const x = (rnd() * 2 - 1) * (WORLD - 6), z = (rnd() * 2 - 1) * (WORLD - 6);
    if (compoundDist(x, z) < 1 || roadDist(x, z) < 3.4 || trailDist(x, z) < 1 || Math.hypot(x - HELIPAD.x, z - HELIPAD.z) < HELIPAD.r) continue;
    const y = terrainHeight(x, z), g = chunkFor(x, z), k = rnd();
    if (k < 0.7) fern(g, x, y, z, rnd);
    else if (k < 0.9) { if (clear(x, z)) { const r = rock(g, x, y, z, rnd, 0.5 + rnd() * 1.3); if (r > 0.75) coll.addCircle(x, z, r * 0.8, y - 1, y + 1.2, 'rock'); } }
    else if (clear(x, z)) log(g, x, y, z, rnd() * 6.28, 3 + rnd() * 4, 0.16 + rnd() * 0.14, rnd);
  }
  // the fallen tree blocking the road (forces the first detour through the trees)
  {
    const z = FALLEN_TREE_Z, x = roadX(z), g = chunkFor(x, z), y = terrainHeight(x, z);
    g.use(M.BARK, 0);
    g.tube(x - 9, y + 0.9, z - 1.2, x + 8.5, y + 0.55, z + 1.0, 0.5, 0.2, 7, C.bark, { caps: true, capCol: C.wood });
    for (let i = 0; i < 14; i++) {
      const t = 0.2 + rnd() * 0.8, bx = x - 9 + 17.5 * t, bz = z - 1.2 + 2.2 * t, a = rnd() * 6.28, l = 1 + rnd() * 2.2;
      g.tube(bx, y + 0.8, bz, bx + Math.cos(a) * 0.6, y + 0.8 + Math.abs(Math.sin(a)) * l + 0.3, bz + Math.sin(a) * l, 0.07, 0.01, 3, C.barkDark);
    }
    g.use(M.FOLIAGE, 0);
    for (let i = 0; i < 9; i++) { const t = 0.45 + rnd() * 0.55, bx = x - 9 + 17.5 * t, bz = z - 1.2 + 2.2 * t; g.blob(bx, y + 0.9 + rnd() * 0.8, bz + (rnd() - 0.5) * 2, 0.9, 0.5, 1.1, C.needle, rnd, { rings: 3, segs: 5 }); }
    coll.addBox(x - 0.2, z - 0.1, 9.2, 0.75, Math.atan2(2.2, 17.5), y - 1, y + 2.4, 'log');
    g.use(M.BARK, 0); g.tube(x - 10.5, y - 0.3, z - 1.4, x - 10.3, y + 1.3, z - 1.3, 0.6, 0.45, 7, C.barkDark, { caps: true, capCol: C.wood });
    coll.addCircle(x - 10.4, z - 1.35, 0.6, y - 1, y + 2);
  }
  return trees;
}
