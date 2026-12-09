import { M } from '../render/meshbuilder.js';
import { fbm2, noise2 } from '../core/rng.js';
import { smoothstep } from '../core/math.js';
import { C } from './palette.js';
import { terrainHeight, roadX, roadDist, compoundDist, trailDist, WORLD, HELIPAD } from './layout.js';

const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function groundColor(x, z) {
  const n = fbm2(x * 0.07, z * 0.07, 3) * 0.5 + 0.5;
  let c = mixc(C.soil, C.moss, smoothstep(0.42, 0.7, n));
  c = mixc(c, C.soilDark, smoothstep(0.55, 0.2, noise2(x * 0.31, z * 0.31)) * 0.6);
  const td = trailDist(x, z); c = mixc(mixc(C.soil, [0.27, 0.23, 0.17], 0.7), c, smoothstep(0.8, 3.2, td));
  const cd = compoundDist(x, z); c = mixc(C.gravel, c, smoothstep(-1.5, 3, cd));
  const rd = roadDist(x, z); c = mixc([0.2, 0.19, 0.17], c, smoothstep(3.0, 6.0, rd));
  const hd = Math.hypot(x - HELIPAD.x, z - HELIPAD.z); c = mixc(C.gravel, c, smoothstep(HELIPAD.r, HELIPAD.r + 4, hd));
  return c;
}
const normalAt = (x, z) => {
  const e = 0.7, dx = terrainHeight(x + e, z) - terrainHeight(x - e, z), dz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
  const l = Math.hypot(dx, 2 * e, dz); return [-dx / l, (2 * e) / l, -dz / l];
};

// Adds terrain triangles to chunk geos. holes: array of [x0,z0,x1,z1] aligned on the 2 m grid.
export function buildTerrain(chunkFor, holes) {
  const S = 2, N = (WORLD * 2) / S;
  const hs = new Float32Array((N + 1) * (N + 1)), cols = new Array((N + 1) * (N + 1)), nrm = new Array((N + 1) * (N + 1));
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = -WORLD + i * S, z = -WORLD + j * S, k = j * (N + 1) + i;
    hs[k] = terrainHeight(x, z); cols[k] = groundColor(x, z); nrm[k] = normalAt(x, z);
  }
  const inHole = (x, z) => holes.some((h) => x >= h[0] && x < h[2] && z >= h[1] && z < h[3]);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = -WORLD + i * S, z = -WORLD + j * S;
    if (inHole(x + 1, z + 1)) continue;
    const g = chunkFor(x + 1, z + 1); g.use(M.GROUND, 0);
    const k00 = j * (N + 1) + i, k10 = k00 + 1, k01 = k00 + N + 1, k11 = k01 + 1;
    const a = [x, hs[k00], z], b = [x + S, hs[k10], z], c = [x + S, hs[k11], z + S], d = [x, hs[k01], z + S];
    g.tri3(a, d, c, nrm[k00], nrm[k01], nrm[k11], cols[k00], cols[k01], cols[k11]);
    g.tri3(a, c, b, nrm[k00], nrm[k11], nrm[k10], cols[k00], cols[k11], cols[k10]);
  }
}

// Abandoned road: cracked asphalt ribbon, faded centre dashes, crumbling shoulders.
export function buildRoad(chunkFor, rnd) {
  const w = 3.1;
  for (let z = 16; z < 156; z += 2) {
    const g = chunkFor(roadX(z + 1), z + 1);
    const x0 = roadX(z), x1 = roadX(z + 2), y0 = terrainHeight(x0, z) + 0.05, y1 = terrainHeight(x1, z + 2) + 0.05;
    const k = 0.85 + rnd() * 0.3, col = [C.asphalt[0] * k, C.asphalt[1] * k, C.asphalt[2] * k];
    g.use(M.ASPHALT, 0);
    const jl = (rnd() - 0.5) * 0.5, jr = (rnd() - 0.5) * 0.5;
    g.quad([x0 - w + jl, y0, z], [x1 - w + jl, y1, z + 2], [x1 + w + jr, y1, z + 2], [x0 + w + jr, y0, z], col);
    if (Math.floor(z / 2) % 3 === 0 && rnd() > 0.25) { // dashes
      g.use(M.GENERIC, 0);
      const pk = 0.5 + rnd() * 0.4, pc = [C.paint[0] * pk, C.paint[1] * pk, C.paint[2] * pk];
      g.quad([x0 - 0.07, y0 + 0.012, z], [x1 - 0.07, y1 + 0.012, z + 1.6], [x1 + 0.07, y1 + 0.012, z + 1.6], [x0 + 0.07, y0 + 0.012, z], pc);
    }
  }
}
