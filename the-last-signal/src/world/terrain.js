// Heightfield terrain: analytic shaping (noise + authored features) baked into a 1 m grid.
import { fbm } from '../core/noise.js';
import { smoothstep, lerp, clamp } from '../core/math.js';
import { MAP, ROAD_INFO, COMPOUND, PLATEAU, closestOnPolyline, trailHeightAt, HOLES, inRect, SPOTS } from './layout.js';

const SEED = 1337;

function rectMask(x, z, r, soft) {
  const dx = Math.max(r.minX - x, 0, x - r.maxX), dz = Math.max(r.minZ - z, 0, z - r.maxZ);
  return 1 - smoothstep(0, soft, Math.hypot(dx, dz));
}

// "High ground" north of the compound: the rock hill (west) and the east ridge.
export function highMask(x, z) {
  const hill = smoothstep(-112.6, -116.5, z) * (1 - smoothstep(74, 78, x));
  const ridge = smoothstep(-96.5, -100.5, z) * smoothstep(44.5, 48.5, x);
  return Math.max(hill, ridge);
}

export function rawHeight(x, z) {
  let h = (fbm(x * 0.012, z * 0.012, 4, SEED) - 0.5) * 7 + (fbm(x * 0.05, z * 0.05, 3, SEED + 5) - 0.5) * 1.6;
  // map borders rise into steep forested slopes
  const bx = Math.max(0, MAP.minX + 22 - x, x - (MAP.maxX - 22));
  const bz = Math.max(0, MAP.minZ + 18 - z, z - (MAP.maxZ - 22));
  const b = Math.max(bx, bz);
  h += b * b * 0.06;
  // high ground
  const hm = highMask(x, z);
  if (hm > 0) h = lerp(h, 23 + (fbm(x * 0.04, z * 0.04, 4, SEED + 9) - 0.5) * 8, hm);
  // road corridor: flatten toward a smoothed road profile
  const rc = closestOnPolyline(ROAD_INFO, x, z);
  if (rc.d < 12) {
    const roadH = (fbm(rc.x * 0.012, rc.z * 0.012, 4, SEED) - 0.5) * 3.5;
    const m = 1 - smoothstep(4.2, 11, rc.d);
    h = lerp(h, roadH - (rc.d > 4 && rc.d < 6.5 ? 0.25 : 0), m);
  }
  // compound pad (flat), slightly feathered
  const cm = rectMask(x, z, { minX: COMPOUND.minX - 2, maxX: COMPOUND.maxX + 2, minZ: COMPOUND.minZ, maxZ: COMPOUND.maxZ + 4 }, 6);
  if (cm > 0 && z > -112.8) h = lerp(h, 0, cm);
  // clearings
  for (const [cx, cz, r, hh] of [[SPOTS.camp[0], SPOTS.camp[1], 11, null], [SPOTS.huntStand[0], SPOTS.huntStand[1], 7, null]]) {
    const d = Math.hypot(x - cx, z - cz);
    if (d < r * 1.8) { const target = hh ?? rawBase(cx, cz); h = lerp(h, target, 1 - smoothstep(r * 0.6, r * 1.8, d)); }
  }
  // ridge trail carve
  const t = trailHeightAt(x, z);
  if (t.d < 9) h = lerp(h, t.h, 1 - smoothstep(3.0, 6.5, t.d));
  // plateau bowl (helipad)
  const pd = Math.hypot(x - PLATEAU.x, z - PLATEAU.z);
  if (pd < PLATEAU.r + 8) h = lerp(h, PLATEAU.h, 1 - smoothstep(PLATEAU.r - 2, PLATEAU.r + 7, pd));
  return h;
}
function rawBase(x, z) { return (fbm(x * 0.012, z * 0.012, 4, SEED) - 0.5) * 7; }

export class Terrain {
  constructor(res = 1) {
    this.res = res;
    this.nx = Math.round((MAP.maxX - MAP.minX) / res) + 1;
    this.nz = Math.round((MAP.maxZ - MAP.minZ) / res) + 1;
    this.h = new Float32Array(this.nx * this.nz);
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      this.h[j * this.nx + i] = rawHeight(MAP.minX + i * res, MAP.minZ + j * res);
    }
  }
  inHole(x, z) { for (const r of HOLES) if (inRect(r, x, z)) return true; return false; }
  heightAt(x, z) {
    const fx = clamp((x - MAP.minX) / this.res, 0, this.nx - 1.001), fz = clamp((z - MAP.minZ) / this.res, 0, this.nz - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
    const a = this.h[j * this.nx + i], b = this.h[j * this.nx + i + 1], c = this.h[(j + 1) * this.nx + i], d = this.h[(j + 1) * this.nx + i + 1];
    // match the triangle split used for rendering (diagonal a-d)
    if (tx > tz) return a + (b - a) * tx + (d - b) * tz;
    return a + (d - c) * tx + (c - a) * tz;
  }
  normalAt(x, z) {
    const e = 0.75;
    const hx = this.heightAt(x + e, z) - this.heightAt(x - e, z), hz = this.heightAt(x, z + e) - this.heightAt(x, z - e);
    const n = [-hx, 2 * e, -hz]; const l = Math.hypot(n[0], n[1], n[2]);
    return [n[0] / l, n[1] / l, n[2] / l];
  }
}
