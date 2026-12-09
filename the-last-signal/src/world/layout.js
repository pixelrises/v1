// Single source of truth for where things are. x = east, z = south (north is -z), y = up.
import { fbm2 } from '../core/rng.js';
import { smoothstep, lerp } from '../core/math.js';

export const WORLD = 160;               // half extent of the playable terrain
export const COMPOUND = { x0: -45, x1: 45, z0: -60, z1: 18 };
export const BUILDING = { x0: -6, x1: 18, z0: -34, z1: -18, h: 3.4, floor: 0.15 };
export const UNDER_Y = -5;              // underground floor level
// true when a point is inside the underground galleries (not merely in a low part of the forest)
export const isUnder = (x, y, z) => y < -1.5 && x > -36 && x < 22 && z > -64 && z < -26;
export const START = { x: -1.2, z: 133, yaw: 0.05 };
export const TRUCK = { x: 1.6, z: 139 };
export const FALLEN_TREE_Z = 82;
export const GATE_S = { x: 0, z: 18 };
export const GATE_N = { x: -18, z: -60 };
export const GUARD = { x0: 5.5, x1: 9.5, z0: 10.5, z1: 14.5 };
export const GEN_SHED = { x0: 26, x1: 34, z0: -9, z1: -1 };
export const CONTAINER = { x: -30, z: 3 };
export const TOWER = { x: -24, z: -46 };
export const HATCH = { x: -31.5, z: -36 };
export const HELIPAD = { x: -40, z: -106, y: 2.5, r: 9 };
export const BREACH = { x: 45, z: -12 };
export const ACHTER = { x: 90, z: -20 };
export const TRAIL_E = [[45, -12], [58, -9], [72, -16], [90, -20]];
export const TRAIL_N = [[-18, -60], [-22, -74], [-33, -88], [-40, -98]];

export const roadX = (z) => 10 * Math.sin((z - 18) / 38);

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}
export function trailDist(x, z) {
  let d = 1e9;
  for (const tr of [TRAIL_E, TRAIL_N]) for (let i = 0; i < tr.length - 1; i++) d = Math.min(d, segDist(x, z, tr[i][0], tr[i][1], tr[i + 1][0], tr[i + 1][1]));
  return d;
}
export const roadDist = (x, z) => (z < 16 || z > 156 ? 1e9 : Math.abs(x - roadX(z)));
export function compoundDist(x, z) { // signed distance to the plateau rectangle
  const cx = (COMPOUND.x0 + COMPOUND.x1) / 2, cz = (COMPOUND.z0 + COMPOUND.z1) / 2;
  const dx = Math.abs(x - cx) - (COMPOUND.x1 - COMPOUND.x0) / 2, dz = Math.abs(z - cz) - (COMPOUND.z1 - COMPOUND.z0) / 2;
  return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0);
}

const rough = (x, z) => fbm2(x * 0.011 + 3.3, z * 0.011 - 1.7, 4) * 10;
export function terrainHeight(x, z) {
  let h = rough(x, z) + fbm2(x * 0.06, z * 0.06, 3) * 1.3;
  const edge = Math.max(Math.abs(x), Math.abs(z)); h += smoothstep(118, 160, edge) * 16;
  // road bed
  if (z > 10) {
    const rz = Math.min(z, 156), rx = roadX(rz), hr = lerp(0, rough(rx, rz) * 0.75, smoothstep(18, 50, rz));
    h = lerp(hr, h, smoothstep(3.4, 10, Math.abs(x - rx)));
  }
  // helipad knoll + Achter's clearing
  const dh = Math.hypot(x - HELIPAD.x, z - HELIPAD.z); h = lerp(HELIPAD.y, h, smoothstep(HELIPAD.r + 2, HELIPAD.r + 16, dh));
  const da = Math.hypot(x - ACHTER.x, z - ACHTER.z); h = lerp(rough(ACHTER.x, ACHTER.z), h, smoothstep(6, 16, da));
  // compound plateau
  h = lerp(0, h, smoothstep(0, 20, compoundDist(x, z)));
  return h;
}
export function surfaceAt(x, z) {
  if (roadDist(x, z) < 3.2) return 'asphalt';
  if (compoundDist(x, z) < 0) return 'gravel';
  if (Math.hypot(x - HELIPAD.x, z - HELIPAD.z) < HELIPAD.r) return 'concrete';
  return 'dirt';
}
