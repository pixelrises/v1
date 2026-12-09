// Maillage du terrain, route, sentiers, flaques et marquages.
import { WORLD, ROAD, TRAILS, inHole, roadDist, trailDist, P } from './zones.js';
import { MAT, rgb } from '../render/builder.js';
import { fbm, noise2, smooth, clamp } from '../core/math.js';

const SOIL = rgb(0x2a2219), MOSS = rgb(0x1c2a17), LEAF = rgb(0x3a2c1c), ROCK = rgb(0x474a4e), DRY = rgb(0x4a4130);
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function groundColor(x, z, h, slope) {
  const n = fbm(x * 0.07, z * 0.07, 3), m = noise2(x * 0.3 + 40, z * 0.3);
  let c = mix(SOIL, MOSS, smooth(0.35, 0.65, n));
  c = mix(c, LEAF, smooth(0.45, 0.75, m) * 0.7);
  c = mix(c, DRY, smooth(0.55, 0.8, noise2(x * 0.12 - 9, z * 0.12 + 3)) * 0.35);
  c = mix(c, ROCK, smooth(0.28, 0.6, slope));
  return c;
}

export function buildTerrain(ctx) {
  const { B, H } = ctx, g = WORLD.grid, half = WORLD.half, n = H.n;
  const nrm = (i, j) => { // gradient fini
    const hL = H.h[j * n + Math.max(0, i - 1)], hR = H.h[j * n + Math.min(n - 1, i + 1)], hU = H.h[Math.max(0, j - 1) * n + i], hD = H.h[Math.min(n - 1, j + 1) * n + i];
    const dx = (hL - hR) / (2 * g), dz = (hU - hD) / (2 * g), l = Math.hypot(dx, 1, dz); return [dx / l, 1 / l, dz / l, Math.hypot(dx, dz)];
  };
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const x0 = -half + i * g, z0 = -half + j * g, cx = x0 + g / 2, cz = z0 + g / 2;
    if (inHole(cx, cz)) continue;
    B.use(cx, cz);
    const vs = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => {
      const x = -half + a * g, z = -half + b * g, h = H.h[b * n + a], nn = nrm(a, b);
      const c = groundColor(x, z, h, nn[3]);
      return B.vert(x, h, z, nn[0], nn[1], nn[2], c, MAT.GROUND, x * 0.25, z * 0.25);
    });
    // diagonale b–d cohérente avec HeightGrid.at()  (a=(i,j) b=(i+1,j) c'=(i,j+1) d=(i+1,j+1))
    B.idx(vs[0], vs[3], vs[1]); B.idx(vs[1], vs[3], vs[2]);
  }
}

// route asphaltée, marquages, flaques, sentiers
export function buildRoads(ctx) {
  const { B, rnd } = ctx;
  // sentiers de terre
  for (const t of TRAILS) {
    for (let i = 0; i < t.length - 1; i += 4) {
      const seg = t.slice(i, Math.min(t.length, i + 5)); if (seg.length < 2) continue;
      B.use(seg[0][0], seg[0][1]); B.ribbon(seg, 2.6, 0.03, rgb(0x3b3022), MAT.GROUND, { widthFn: (k) => 2.2 + noise2(seg[k][0] * 0.4, seg[k][1] * 0.4) * 1.2 });
    }
  }
  // asphalte
  for (let i = 0; i < ROAD.length - 1; i += 4) {
    const seg = ROAD.slice(i, Math.min(ROAD.length, i + 5)); if (seg.length < 2) continue;
    B.use(seg[0][0], seg[0][1]);
    B.ribbon(seg, 6.4, 0.04, rgb(0x2b2c2e), MAT.ASPHALT);
    B.ribbon(seg, 0.9, 0.045, rgb(0x3a352a), MAT.GROUND, { offset: 3.5 }); B.ribbon(seg, 0.9, 0.045, rgb(0x3a352a), MAT.GROUND, { offset: -3.5 });
  }
  // marquage central usé (tirets)
  for (let i = 0; i < ROAD.length - 2; i += 2) {
    if (rnd() < 0.25) continue; const a = ROAD[i], b = ROAD[i + 1]; B.use(a[0], a[1]);
    B.ribbon([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]], 0.16, 0.052, rgb(0x8a7a3a), MAT.STONE);
  }
  // flaques (surface humide)
  for (let k = 0; k < 14; k++) {
    const i = Math.floor(rnd() * (ROAD.length - 1)), p = ROAD[i], off = (rnd() - 0.5) * 4.5;
    B.use(p[0], p[1]); B.push(p[0] + off, 0.056, p[1]); B.sphere(0, 0, 0, 0.9 + rnd() * 1.3, 0.005, 0.7 + rnd(), 10, 2, rgb(0x0c1218), MAT.WET); B.pop();
  }
  // fissures / rustines
  for (let k = 0; k < 40; k++) {
    const i = Math.floor(rnd() * (ROAD.length - 1)), p = ROAD[i], off = (rnd() - 0.5) * 5;
    B.use(p[0], p[1]); B.push(p[0] + off, 0.05, p[1], rnd() * 6); B.aabb(-0.9, 0, -0.5, 0.9, 0.004, 0.5, rgb(0x232426), MAT.ASPHALT, { ao: 1 }); B.pop();
  }
}
export { roadDist, trailDist, P, clamp };
