// Géographie du monde : coordonnées partagées (monde, IA, audio, objectifs). +Z = sud, -Z = nord. Unités = mètres.
import { clamp, smooth, noise2, fbm } from '../core/math.js';

export const WORLD = { half: 160, grid: 2 }; // terrain [-160,160]² maillé à 2 m
export const FLOOR_U = -9; // sol du souterrain

// Route (polyligne Catmull-Rom échantillonnée)
const ROAD_CTRL = [[0, 140], [3, 118], [-4, 96], [-12, 74], [-9, 52], [-1, 34], [3, 16], [0, -8]];
function catmull(p, n = 10) {
  const out = [];
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[Math.max(0, i - 1)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(p.length - 1, i + 2)];
    for (let s = 0; s < n; s++) {
      const t = s / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((k) => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  out.push(p[p.length - 1].slice()); return out;
}
export const ROAD = catmull(ROAD_CTRL, 8);
// sentier ouest (cabane) et est (zone d'évacuation, long détour)
export const TRAIL_W = catmull([[-12, 74], [-30, 72], [-50, 62], [-70, 58], [-80, 50]], 8);
export const TRAIL_E = catmull([[1, 112], [24, 104], [50, 96], [78, 76], [96, 40], [108, 0], [112, -30], [108, -56]], 8);
// route de service nord-est : compound (porte arrière) → zone d'évacuation
export const SERVICE = catmull([[40, -62], [58, -66], [80, -68], [96, -64], [108, -58]], 8);
// sentier forestier nord : tour → zone d'évacuation (route alternative)
export const TRAIL_N = catmull([[14, -86], [24, -108], [52, -116], [84, -106], [106, -84], [110, -66]], 8);
export const TRAILS = [TRAIL_W, TRAIL_E, SERVICE, TRAIL_N];

export const P = {
  spawn: { x: 1, z: 132 }, van: { x: 0, z: 137.5 },
  gate: { x: 0, z: -12 },
  cabin: { x: -84, z: 50 },
  truck: { x: -7, z: 72 },
  compound: { x0: -42, x1: 42, z0: -88, z1: -12 },
  tech: { x0: -16, x1: 6, z0: -62, z1: -44 },
  garage: { x0: -37, x1: -21, z0: -38, z1: -26 },
  shed: { x0: 18, x1: 32, z0: -42, z1: -28 },
  tower: { x: 18, z: -74 },
  lz: { x: 108, z: -62, r: 17 },
  rearGate: { x: 42, z: -62 },
};
// emprise du souterrain (pour indications de zone)
export const UNDER = { x0: 24, x1: 104, z0: -56, z1: -8 };

// zones plates (y=0) : disques/rectangles avec bordure douce
function rectFlat(x, z, x0, z0, x1, z1, m) {
  const dx = Math.max(x0 - x, 0, x - x1), dz = Math.max(z0 - z, 0, z - z1); return 1 - smooth(0, m, Math.hypot(dx, dz));
}
function discFlat(x, z, cx, cz, r, m) { return 1 - smooth(r, r + m, Math.hypot(x - cx, z - cz)); }
function polyDist(pts, x, z) {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
    let t = l2 ? ((x - a[0]) * dx + (z - a[1]) * dz) / l2 : 0; t = clamp(t, 0, 1);
    const d = Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t)); if (d < best) best = d;
  }
  return best;
}
export const roadDist = (x, z) => polyDist(ROAD, x, z);
export function trailDist(x, z) { let d = 1e9; for (const t of TRAILS) { const v = polyDist(t, x, z); if (v < d) d = v; } return d; }

// masque de platitude [0..1] (1 = plat)
export function flatMask(x, z) {
  let f = 0;
  f = Math.max(f, 1 - smooth(3.5, 11, roadDist(x, z)));
  f = Math.max(f, 1 - smooth(1.8, 6, trailDist(x, z)) * 1);
  const c = P.compound; f = Math.max(f, rectFlat(x, z, c.x0 - 4, c.z0 - 4, c.x1 + 6, c.z1 + 4, 12));
  f = Math.max(f, discFlat(x, z, P.cabin.x, P.cabin.z, 13, 10));
  f = Math.max(f, discFlat(x, z, P.lz.x, P.lz.z, P.lz.r + 4, 12));
  f = Math.max(f, discFlat(x, z, P.spawn.x, P.spawn.z, 9, 9));
  return f;
}
// relief brut
export function hills(x, z) {
  const r = Math.hypot(x, z);
  let h = fbm(x * 0.018 + 11.3, z * 0.018 - 4.1, 4) * 12 - 3.5;
  h += (noise2(x * 0.09, z * 0.09) - 0.5) * 1.6;
  h = Math.max(h, 0) + smooth(135, 195, r) * 17 + smooth(100, 140, Math.hypot(x, z * 0.8)) * 4;
  return h;
}
export function rawHeight(x, z) { return hills(x, z) * (1 - flatMask(x, z)); }

// trous dans le terrain (escalier du souterrain)
export const HOLES = [{ x0: 22.2, x1: 28.2, z0: -37.6, z1: -34.4 }];
export const inHole = (x, z) => { for (const h of HOLES) if (x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1) return true; return false; };

// grille de hauteurs pré-calculée (cohérence rendu/physique)
export class HeightGrid {
  constructor() {
    const n = (WORLD.half * 2) / WORLD.grid + 1; this.n = n; this.h = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.h[j * n + i] = rawHeight(-WORLD.half + i * WORLD.grid, -WORLD.half + j * WORLD.grid);
  }
  at(x, z) {
    const g = WORLD.grid, n = this.n; let fx = (x + WORLD.half) / g, fz = (z + WORLD.half) / g;
    fx = clamp(fx, 0, n - 1.001); fz = clamp(fz, 0, n - 1.001); const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, h = this.h;
    // triangulation cohérente avec le maillage (diagonale i,j+1 → i+1,j)
    const a = h[j * n + i], b = h[j * n + i + 1], c = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1];
    return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (b - d) * (1 - v) + (c - d) * (1 - u);
  }
}
