// Procedural prop library. Each factory returns { o: opaque Geo, c: cutout Geo } in local space.
import { Geo, M, box, cylinder, lathe, sphere, card, branchCard, tube, T, UVMODE, EMISSIVE } from '../render/geometry.js';
import { fbm } from '../core/noise.js';
import { mulberry32 } from '../core/noise.js';

export const part = () => ({ o: new Geo(), c: new Geo() });
const add = (g, src, pos = [0, 0, 0], ry = 0, s = 1, rx = 0, rz = 0) => g.append(src, T(pos, ry, s, rx, rz));

// ---------------- Vegetation ----------------
export function spruce(seed, height = 14) {
  const r = mulberry32(seed); const p = part();
  const trunkR = 0.18 + height * 0.012;
  add(p.o, cylinder(trunkR, 0.04, height, 7, M.BARK, [0.9, 0.85, 0.8], { caps: false }));
  // root flare
  add(p.o, cylinder(trunkR * 1.7, trunkR, 0.6, 7, M.BARK, [0.8, 0.75, 0.7], { caps: false }));
  // dark core cone to give mass
  add(p.o, cylinder(height * 0.13, 0.15, height * 0.78, 6, M.NEEDLES, [0.7, 0.8, 0.75], { caps: false }), [0, height * 0.2, 0]);
  const start = 1.6 + r() * 1.5;
  for (let y = start; y < height - 0.6; y += 0.75 + r() * 0.35) {
    const t = (y - start) / (height - start);
    const len = (1 - t) * height * 0.24 + 0.5;
    const n = 5 + Math.floor(r() * 3);
    const off = r() * Math.PI * 2;
    for (let k = 0; k < n; k++) {
      const a = off + (k / n) * Math.PI * 2 + (r() - 0.5) * 0.4;
      const tint = 0.75 + r() * 0.35;
      add(p.c, branchCard(len, len * 0.75, len * (0.25 + r() * 0.2), M.BRANCH_CARD | UVMODE, [tint * 0.9, tint, tint * 0.9]), [0, y, 0], a, 1, 0, 0.12);
    }
  }
  // tip
  add(p.c, card(0.8, 1.6, M.BRANCH_CARD | UVMODE, [0.9, 1, 0.9]), [0, height - 1.2, 0], 0);
  add(p.c, card(0.8, 1.6, M.BRANCH_CARD | UVMODE, [0.9, 1, 0.9]), [0, height - 1.2, 0], Math.PI / 2);
  return p;
}

export function deadTree(seed, height = 11, pale = false) {
  const r = mulberry32(seed); const p = part();
  const col = pale ? [1.6, 1.55, 1.45] : [0.75, 0.7, 0.65];
  add(p.o, cylinder(0.26, 0.05, height, 7, M.BARK, col, { caps: false }), [0, 0, 0], 0, 1, (r() - 0.5) * 0.06, (r() - 0.5) * 0.06);
  for (let i = 0; i < 9; i++) {
    const y = height * (0.3 + r() * 0.6); const a = r() * Math.PI * 2; const l = 1 + r() * 2.5 * (1 - y / height + 0.3);
    add(p.o, cylinder(0.07, 0.015, l, 4, M.BARK, col, { caps: false }), [0, y, 0], a, 1, 0, -1.0 - r() * 0.5);
    add(p.c, card(0.9, l * 0.9, M.DEADBRANCH_CARD | UVMODE, col), [Math.cos(-a) * l * 0.4, y + 0.2, Math.sin(-a) * l * 0.4], a, 1, 0, 0);
  }
  return p;
}

export function rock(seed, size = 1.5, mat = M.ROCK) {
  const r = mulberry32(seed); const p = part();
  const sx = 0.8 + r() * 0.6, sy = 0.5 + r() * 0.4, sz = 0.8 + r() * 0.6;
  const g = sphere(size, 10, 7, mat, [0.95, 0.95, 0.95], (d) => 0.75 + fbm(d[0] * 2 + seed, d[2] * 2 + d[1] * 1.7, 3, seed) * 0.5);
  p.o.append(g, T([0, size * sy * 0.35, 0], r() * 6, [sx, sy, sz]));
  return p;
}

export function bush(seed, size = 1) {
  const r = mulberry32(seed); const p = part();
  for (let i = 0; i < 3; i++) {
    const g = sphere(0.6 * size, 7, 5, M.NEEDLES, [0.6, 0.75, 0.55], (d) => 0.7 + fbm(d[0] * 3 + i, d[2] * 3 + d[1], 2, seed + i) * 0.6);
    p.o.append(g, T([(r() - 0.5) * size, 0.35 * size, (r() - 0.5) * size], r() * 6, [1, 0.8, 1]));
  }
  for (let i = 0; i < 6; i++) add(p.c, card(1.1 * size, 0.9 * size, M.FERN_CARD | UVMODE, [0.8, 0.9, 0.75]), [0, 0, 0], (i / 6) * Math.PI * 2 + r(), 1, 0.5, 0);
  return p;
}

export function fern(seed, size = 1) {
  const r = mulberry32(seed); const p = part();
  const n = 5 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.5;
    p.c.append(card(0.5 * size, 1.1 * size, M.FERN_CARD | UVMODE, [0.75 + r() * 0.3, 0.9, 0.75], 0, 1, 0.25 * size), T([0, 0, 0], a, 1, -0.55 - r() * 0.35, 0));
  }
  return p;
}

export function grassTuft(seed, size = 1) {
  const r = mulberry32(seed); const p = part();
  for (let i = 0; i < 3; i++) add(p.c, card(0.9 * size, 0.6 * size, M.GRASS_CARD | UVMODE, [0.75 + r() * 0.3, 0.85, 0.7]), [0, 0, 0], (i / 3) * Math.PI + r() * 0.4);
  return p;
}

export function log(seed, length = 6) {
  const r = mulberry32(seed); const p = part();
  add(p.o, cylinder(0.35, 0.28, length, 8, M.BARK, [0.7, 0.65, 0.6]), [0, 0.3, -length / 2], 0, 1, Math.PI / 2, 0);
  add(p.o, cylinder(0.06, 0.02, 1.2, 4, M.BARK, [0.7, 0.65, 0.6]), [0.2, 0.45, length * (r() - 0.5) * 0.6], 0, 1, 0, -0.9);
  add(p.o, sphere(0.4, 6, 4, M.MOSS, [0.8, 0.9, 0.7]), [0, 0.45, length * 0.2], 0, [1, 0.35, 2]);
  return p;
}

export function stump(seed) {
  const r = mulberry32(seed); const p = part();
  add(p.o, cylinder(0.45, 0.38, 0.5 + r() * 0.4, 8, M.BARK, [0.7, 0.62, 0.55]));
  add(p.o, cylinder(0.36, 0.36, 0.02, 8, M.WOOD, [1.2, 1.0, 0.8]), [0, 0.5, 0]);
  return p;
}

// ---------------- Vehicles ----------------
function wheel(g, pos) {
  add(g, cylinder(0.42, 0.42, 0.28, 12, M.PLAIN, [0.05, 0.05, 0.05]), pos, 0, 1, 0, Math.PI / 2);
  add(g, cylinder(0.22, 0.22, 0.3, 8, M.METAL, [0.5, 0.5, 0.5]), pos, 0, 1, 0, Math.PI / 2);
}
export function pickupTruck(color = [0.32, 0.36, 0.34]) {
  const p = part(); const o = p.o;
  add(o, box(2.0, 0.55, 5.2, M.METAL, color), [0, 0.75, 0]);
  add(o, box(1.95, 0.8, 2.0, M.METAL, color), [0, 1.42, 0.2]);
  add(o, box(1.8, 0.62, 0.05, M.WET, [0.3, 0.35, 0.4]), [0, 1.48, -0.82], 0, 1, -0.3);
  add(o, box(2.0, 0.5, 1.4, M.METAL, color), [0, 1.2, -1.75]);
  add(o, box(1.9, 0.45, 2.2, M.RUST, [0.6, 0.6, 0.6]), [0, 1.25, 1.9]);
  add(o, box(2.05, 0.15, 0.2, M.METAL, [0.4, 0.4, 0.4]), [0, 0.6, -2.62]);
  add(o, box(2.05, 0.15, 0.2, M.METAL, [0.4, 0.4, 0.4]), [0, 0.6, 2.62]);
  for (const x of [-0.95, 0.95]) for (const z of [-1.7, 1.75]) wheel(o, [x, 0.42, z]);
  // headlights (dead) and tail lights
  add(o, box(0.3, 0.15, 0.05, M.PLAIN, [0.8, 0.8, 0.7]), [-0.7, 1.15, -2.46]);
  add(o, box(0.3, 0.15, 0.05, M.PLAIN, [0.8, 0.8, 0.7]), [0.7, 1.15, -2.46]);
  add(o, box(0.2, 0.2, 0.05, M.PLAIN | EMISSIVE, [0.25, 0.01, 0.01]), [-0.85, 1.2, 2.62]);
  add(o, box(0.2, 0.2, 0.05, M.PLAIN | EMISSIVE, [0.25, 0.01, 0.01]), [0.85, 1.2, 2.62]);
  return p;
}
export function van(color = [0.78, 0.78, 0.74]) {
  const p = part(); const o = p.o;
  add(o, box(2.1, 2.0, 5.4, M.METAL, color), [0, 1.45, 0.3]);
  add(o, box(2.1, 1.1, 1.0, M.METAL, color), [0, 1.0, -2.75]);
  add(o, box(1.9, 0.8, 0.05, M.WET, [0.3, 0.35, 0.4]), [0, 1.95, -2.32], 0, 1, -0.35);
  add(o, box(0.8, 0.5, 0.05, M.PLAIN, [0.2, 0.3, 0.6]), [0, 1.8, 2.99]);
  add(o, box(2.12, 0.3, 4.0, M.PLAIN, [0.15, 0.3, 0.55]), [0, 1.3, 0.6]); // livery stripe
  for (const x of [-0.98, 0.98]) for (const z of [-2.0, 1.9]) wheel(o, [x, 0.42, z]);
  add(o, cylinder(0.04, 0.04, 1.4, 5, M.METAL, [0.3, 0.3, 0.3]), [0.6, 2.4, 1.5]); // antenna
  return p;
}

// ---------------- Architecture helpers ----------------
export function fencePanel(len, h = 2.6) {
  const p = part();
  p.c.append(card(len, h, M.CHAINLINK | UVMODE, [0.9, 0.9, 0.9], 0, len / 2.6));
  add(p.o, cylinder(0.05, 0.05, h + 0.3, 6, M.METAL, [0.6, 0.6, 0.6]), [-len / 2, 0, 0]);
  add(p.o, cylinder(0.035, 0.035, len, 5, M.METAL, [0.6, 0.6, 0.6], { caps: false }), [-len / 2, h, 0], 0, 1, 0, -Math.PI / 2);
  // barbed wire strands
  for (const dy of [0.15, 0.3]) add(p.o, cylinder(0.012, 0.012, len, 3, M.METAL, [0.4, 0.4, 0.4], { caps: false }), [-len / 2, h + dy, -0.12], 0, 1, 0, -Math.PI / 2);
  return p;
}

export function woodPole(h = 9) {
  const p = part();
  add(p.o, cylinder(0.16, 0.13, h, 8, M.WOOD, [0.6, 0.5, 0.4]));
  add(p.o, box(2.2, 0.14, 0.14, M.WOOD, [0.6, 0.5, 0.4]), [0, h - 0.6, 0]);
  for (const x of [-0.9, 0, 0.9]) add(p.o, cylinder(0.05, 0.04, 0.2, 6, M.PLAIN, [0.5, 0.6, 0.55]), [x, h - 0.53, 0]);
  return p;
}

export function lampPost(h = 6) {
  const p = part();
  add(p.o, cylinder(0.09, 0.07, h, 8, M.METAL, [0.45, 0.47, 0.48]));
  add(p.o, cylinder(0.05, 0.05, 1.2, 6, M.METAL, [0.45, 0.47, 0.48]), [0, h, 0], 0, 1, 0, -Math.PI / 2 + 0.2);
  add(p.o, box(0.5, 0.18, 0.3, M.METAL, [0.3, 0.3, 0.3]), [1.15, h + 0.15, 0]);
  return p;
}
// emissive lamp lens (separate so it can be toggled by power)
export function lampLens() { const g = new Geo(); g.append(box(0.42, 0.04, 0.24, M.PLAIN | EMISSIVE, [1, 0.9, 0.7])); return g; }

export function crate(size = 1) {
  const p = part();
  add(p.o, box(size, size, size, M.WOOD, [0.9, 0.8, 0.65], { bottom: true }));
  for (const s of [-1, 1]) add(p.o, box(size * 1.02, size * 0.12, size * 0.12, M.WOOD, [0.7, 0.6, 0.45]), [0, size / 2, s * size * 0.45]);
  return p;
}
export function barrel(color = [0.3, 0.38, 0.5]) {
  const p = part();
  add(p.o, cylinder(0.3, 0.3, 0.9, 12, M.RUST, color));
  for (const y of [0.25, 0.65]) add(p.o, cylinder(0.31, 0.31, 0.04, 12, M.METAL, [0.4, 0.4, 0.4], { caps: false }), [0, y, 0]);
  return p;
}
export function jerrycan() {
  const p = part();
  add(p.o, box(0.17, 0.45, 0.34, M.METAL, [0.55, 0.12, 0.08], { bottom: true }));
  add(p.o, box(0.04, 0.06, 0.22, M.METAL, [0.3, 0.3, 0.3]), [0, 0.48, -0.02]);
  add(p.o, cylinder(0.025, 0.025, 0.06, 6, M.METAL, [0.4, 0.4, 0.4]), [0, 0.45, 0.13]);
  return p;
}
export function cableSpool() {
  const p = part();
  add(p.o, cylinder(0.75, 0.75, 0.08, 14, M.WOOD, [0.7, 0.6, 0.45]), [0, 0, 0], 0, 1, 0, Math.PI / 2);
  add(p.o, cylinder(0.75, 0.75, 0.08, 14, M.WOOD, [0.7, 0.6, 0.45]), [1.0, 0, 0], 0, 1, 0, Math.PI / 2);
  add(p.o, cylinder(0.55, 0.55, 0.9, 12, M.PLAIN, [0.08, 0.08, 0.08]), [0.05, 0, 0], 0, 1, 0, -Math.PI / 2);
  return p;
}

// ---------------- Interior furniture ----------------
export function desk() {
  const p = part();
  add(p.o, box(1.6, 0.05, 0.75, M.WOOD, [0.75, 0.65, 0.55]), [0, 0.74, 0]);
  for (const x of [-0.75, 0.75]) add(p.o, box(0.05, 0.72, 0.7, M.METAL, [0.4, 0.42, 0.44], { bottom: true }), [x, 0, 0]);
  add(p.o, box(0.45, 0.6, 0.65, M.METAL, [0.45, 0.47, 0.5], { bottom: true }), [0.5, 0.05, 0]);
  return p;
}
export function chair() {
  const p = part();
  add(p.o, box(0.45, 0.05, 0.45, M.FABRIC, [0.3, 0.3, 0.35]), [0, 0.46, 0]);
  add(p.o, box(0.45, 0.5, 0.05, M.FABRIC, [0.3, 0.3, 0.35]), [0, 0.75, 0.21]);
  add(p.o, cylinder(0.03, 0.03, 0.45, 5, M.METAL, [0.4, 0.4, 0.4]));
  add(p.o, box(0.5, 0.03, 0.06, M.METAL, [0.3, 0.3, 0.3]), [0, 0.02, 0]);
  add(p.o, box(0.06, 0.03, 0.5, M.METAL, [0.3, 0.3, 0.3]), [0, 0.02, 0]);
  return p;
}
export function bed() {
  const p = part();
  add(p.o, box(0.9, 0.08, 2.0, M.METAL, [0.35, 0.38, 0.36]), [0, 0.42, 0]);
  add(p.o, box(0.85, 0.15, 1.95, M.FABRIC, [0.55, 0.55, 0.5]), [0, 0.53, 0]);
  add(p.o, box(0.5, 0.1, 0.35, M.PLAIN, [0.8, 0.8, 0.76]), [0, 0.66, -0.75]);
  for (const x of [-0.42, 0.42]) for (const z of [-0.95, 0.95]) add(p.o, box(0.04, 0.42, 0.04, M.METAL, [0.3, 0.3, 0.3], { bottom: true }), [x, 0, z]);
  return p;
}
export function locker(color = [0.4, 0.46, 0.44]) {
  const p = part();
  add(p.o, box(0.6, 1.9, 0.55, M.METAL, color, { bottom: true }));
  for (let i = 0; i < 4; i++) add(p.o, box(0.4, 0.02, 0.01, M.PLAIN, [0.1, 0.1, 0.1]), [0, 1.55 + i * 0.05, 0.28]);
  add(p.o, box(0.03, 0.12, 0.03, M.METAL, [0.7, 0.7, 0.7]), [0.22, 1.0, 0.29]);
  return p;
}
export function shelf(w = 1.8, h = 2.0) {
  const p = part();
  for (const x of [-w / 2, w / 2]) add(p.o, box(0.05, h, 0.5, M.METAL, [0.45, 0.45, 0.45], { bottom: true }), [x, 0, 0]);
  for (let i = 0; i < 4; i++) add(p.o, box(w, 0.03, 0.5, M.METAL, [0.5, 0.5, 0.48]), [0, 0.15 + i * (h - 0.3) / 3, 0]);
  return p;
}
export function serverRack(seed = 1) {
  const r = mulberry32(seed); const p = part();
  add(p.o, box(0.7, 2.1, 0.9, M.METAL, [0.12, 0.13, 0.14], { bottom: true }));
  for (let i = 0; i < 9; i++) add(p.o, box(0.62, 0.16, 0.02, M.METAL, [0.22, 0.23, 0.25]), [0, 0.2 + i * 0.21, 0.455]);
  return p;
}
export function rackLeds(seed = 1, color = [0.1, 1, 0.4]) {
  const r = mulberry32(seed); const g = new Geo();
  for (let i = 0; i < 9; i++) for (let k = 0; k < 3; k++) if (r() > 0.35) g.append(box(0.03, 0.02, 0.01, M.PLAIN | EMISSIVE, r() > 0.85 ? [1, 0.3, 0.1] : color), T([-0.24 + k * 0.05, 0.22 + i * 0.21, 0.468]));
  return g;
}
export function consoleDesk() {
  const p = part();
  add(p.o, box(2.6, 0.9, 0.8, M.METAL, [0.35, 0.37, 0.38], { bottom: true }));
  add(p.o, box(2.6, 0.08, 0.6, M.METAL, [0.25, 0.26, 0.27]), [0, 0.95, -0.05], 0, 1, -0.25);
  add(p.o, box(2.4, 0.7, 0.12, M.METAL, [0.2, 0.21, 0.22], { bottom: true }), [0, 0.95, -0.4]);
  return p;
}
export function screenQuad(w = 0.8, h = 0.55) { const g = new Geo(); g.append(box(w, h, 0.02, M.SCREEN | UVMODE | EMISSIVE, [0.9, 1, 0.9], { fit: true })); return g; }

export function generator() {
  const p = part();
  add(p.o, box(1.8, 0.2, 1.0, M.METAL, [0.3, 0.3, 0.3], { bottom: true }));
  add(p.o, box(1.2, 0.8, 0.8, M.METAL, [0.62, 0.48, 0.12], { bottom: true }), [-0.15, 0.2, 0]);
  add(p.o, cylinder(0.32, 0.32, 0.6, 12, M.METAL, [0.55, 0.42, 0.1]), [0.6, 0.55, 0], 0, 1, 0, Math.PI / 2);
  add(p.o, box(0.5, 0.25, 0.5, M.RUST, [0.6, 0.6, 0.6]), [-0.2, 1.05, 0]);
  add(p.o, cylinder(0.06, 0.06, 0.9, 6, M.RUST, [0.5, 0.5, 0.5]), [-0.6, 1.0, 0.25]);
  add(p.o, box(0.3, 0.2, 0.05, M.PLAIN, [0.1, 0.1, 0.1]), [-0.5, 0.6, 0.42]);
  return p;
}

export function tent(torn = false) {
  const p = part();
  const g = new Geo();
  // A-frame tent from two slanted panels + back
  const w = 2.2, l = 2.6, h = 1.5;
  // simpler explicit panels:
  const L = (side) => box(l, 0.04, Math.hypot(w / 2, h), M.FABRIC, torn ? [0.8, 0.62, 0.42] : [0.55, 0.66, 0.5]);
  const ang = Math.atan2(h, w / 2);
  g.append(L(1), T([0, h / 2, w / 4], 0, 1, -(Math.PI / 2 - ang), 0));
  g.append(L(-1), T([0, h / 2, -w / 4], 0, 1, (Math.PI / 2 - ang), 0));
  if (!torn) g.append(box(0.04, h * 0.9, w * 0.5, M.FABRIC, [0.5, 0.6, 0.45]), T([l / 2, h * 0.45, 0]));
  p.o.append(g);
  add(p.o, cylinder(0.02, 0.02, h, 4, M.METAL, [0.5, 0.5, 0.5]), [l / 2, 0, 0]);
  add(p.o, cylinder(0.02, 0.02, h, 4, M.METAL, [0.5, 0.5, 0.5]), [-l / 2, 0, 0]);
  return p;
}

export function campfire() {
  const p = part();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; add(p.o, sphere(0.18, 6, 4, M.ROCK, [0.6, 0.6, 0.6]), [Math.cos(a) * 0.55, 0.08, Math.sin(a) * 0.55]); }
  for (let i = 0; i < 4; i++) add(p.o, cylinder(0.05, 0.04, 0.8, 5, M.BARK, [0.2, 0.15, 0.12]), [0, 0.1, 0], i * 0.8, 1, 0, 1.3);
  add(p.o, cylinder(0.4, 0.4, 0.02, 10, M.WET, [0.3, 0.3, 0.3]));
  return p;
}

export function foldingTable() {
  const p = part();
  add(p.o, box(1.2, 0.04, 0.7, M.PLAIN, [0.7, 0.7, 0.68]), [0, 0.72, 0]);
  add(p.o, box(0.04, 0.72, 0.6, M.METAL, [0.4, 0.4, 0.4], { bottom: true }), [-0.5, 0, 0], 0, 1, 0, 0.12);
  add(p.o, box(0.04, 0.72, 0.6, M.METAL, [0.4, 0.4, 0.4], { bottom: true }), [0.5, 0, 0], 0, 1, 0, -0.12);
  return p;
}

export function lantern() {
  const p = part();
  add(p.o, cylinder(0.08, 0.08, 0.04, 8, M.METAL, [0.3, 0.3, 0.3]));
  add(p.o, cylinder(0.065, 0.065, 0.16, 8, M.PLAIN | EMISSIVE, [1.0, 0.7, 0.35]), [0, 0.04, 0]);
  add(p.o, cylinder(0.07, 0.04, 0.05, 8, M.METAL, [0.3, 0.3, 0.3]), [0, 0.2, 0]);
  return p;
}

export function radioSet() {
  const p = part();
  add(p.o, box(0.5, 0.25, 0.3, M.METAL, [0.2, 0.22, 0.2], { bottom: true }));
  add(p.o, box(0.3, 0.12, 0.01, M.PLAIN | EMISSIVE, [0.6, 0.4, 0.1]), [-0.05, 0.14, 0.152]);
  add(p.o, cylinder(0.03, 0.03, 0.03, 8, M.METAL, [0.6, 0.6, 0.6]), [0.17, 0.12, 0.15], 0, 1, Math.PI / 2);
  add(p.o, cylinder(0.008, 0.008, 0.7, 4, M.METAL, [0.6, 0.6, 0.6]), [0.2, 0.25, -0.1], 0, 1, 0, 0.3);
  return p;
}

export function transformer() {
  const p = part();
  add(p.o, box(1.6, 1.6, 1.2, M.METAL, [0.35, 0.42, 0.38], { bottom: true }), [0, 0.2, 0]);
  add(p.o, box(1.8, 0.2, 1.4, M.CONCRETE, [0.8, 0.8, 0.8], { bottom: true }));
  for (let i = 0; i < 5; i++) add(p.o, box(0.06, 1.2, 1.25, M.METAL, [0.3, 0.36, 0.32], { bottom: true }), [-0.6 + i * 0.3, 0.4, 0]);
  for (const x of [-0.5, 0, 0.5]) add(p.o, cylinder(0.08, 0.05, 0.5, 8, M.PLAIN, [0.6, 0.45, 0.35]), [x, 1.8, 0]);
  return p;
}

export function fuelTank() {
  const p = part();
  add(p.o, cylinder(1.4, 1.4, 6, 16, M.METAL, [0.7, 0.72, 0.7], { caps: true }), [-3, 1.6, 0], 0, 1, 0, -Math.PI / 2);
  for (const x of [-2, 2]) add(p.o, box(0.3, 1.6, 2.2, M.CONCRETE, [0.8, 0.8, 0.8], { bottom: true }), [x, 0, 0]);
  add(p.o, cylinder(0.08, 0.08, 2.5, 6, M.RUST, [0.6, 0.6, 0.6]), [2.6, 0, 0.9]);
  return p;
}

export function dish() {
  const p = part();
  add(p.o, box(1.2, 0.6, 1.2, M.CONCRETE, [0.8, 0.8, 0.8], { bottom: true }));
  add(p.o, cylinder(0.18, 0.15, 3.2, 10, M.METAL, [0.6, 0.6, 0.6]), [0, 0.6, 0]);
  const d = lathe([[0.05, 0], [1.2, 0.25], [2.3, 0.75], [3.0, 1.3]], 20, M.METAL, [0.82, 0.82, 0.8]);
  p.o.append(d, T([0, 3.6, 0], 0, 1, -0.9, 0));
  const back = lathe([[3.0, 1.29], [2.3, 0.74], [1.2, 0.24], [0.05, -0.01]], 20, M.METAL, [0.6, 0.6, 0.6]);
  p.o.append(back, T([0, 3.6, 0], 0, 1, -0.9, 0));
  add(p.o, cylinder(0.03, 0.03, 2.4, 4, M.METAL, [0.5, 0.5, 0.5]), [0, 3.7, 0], 0, 1, -0.9 + Math.PI / 2 * 0, 0);
  return p;
}

// Lattice transmission mast (~45 m) with platforms and antennas.
export function mast(height = 46) {
  const p = part(); const o = p.o;
  const legs = 4; const base = 3.2, top = 0.9;
  const halfAt = (y) => base + (top - base) * (y / height);
  const red = [0.75, 0.25, 0.2], white = [0.85, 0.85, 0.82];
  const legPts = (k) => { const a = Math.PI / 4 + (k / legs) * Math.PI * 2; return (y) => [Math.cos(a) * halfAt(y) * 1.41, y, Math.sin(a) * halfAt(y) * 1.41]; };
  const L = [0, 1, 2, 3].map(legPts);
  const segH = 3;
  for (let k = 0; k < 4; k++) o.append(tube([L[k](0), L[k](height)], 0.09, 5, M.METAL, white));
  for (let y = 0; y < height; y += segH) {
    const band = Math.floor(y / 6) % 2 ? red : white;
    for (let k = 0; k < 4; k++) {
      const a = L[k], b = L[(k + 1) % 4];
      o.append(tube([a(y), b(y)], 0.045, 4, M.METAL, band));
      o.append(tube([a(y), b(y + segH)], 0.035, 4, M.METAL, band));
      o.append(tube([b(y), a(y + segH)], 0.035, 4, M.METAL, band));
    }
  }
  // platforms
  for (const y of [15, 30, height - 1]) {
    const hw = halfAt(y) + 0.6;
    p.c.append(box(hw * 2, 0.06, hw * 2, M.GRATE | UVMODE, [1, 1, 1], { uvScale: 0.5 }), T([0, y, 0]));
  }
  // antenna arrays
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2;
    add(o, box(0.35, 2.2, 0.15, M.PLAIN, [0.85, 0.85, 0.82]), [Math.cos(a) * 1.4, height - 4, Math.sin(a) * 1.4], -a);
  }
  add(o, cylinder(0.06, 0.03, 6, 6, M.METAL, white), [0, height, 0]);
  // small drum dish at 30 m
  add(o, cylinder(0.9, 0.9, 0.6, 14, M.PLAIN, [0.8, 0.8, 0.78]), [1.6, 31, 0], 0, 1, 0, Math.PI / 2);
  // ladder
  o.append(tube([[L[0](0)[0] - 0.3, 0, L[0](0)[2] - 0.3], [L[0](height)[0] - 0.3, height, L[0](height)[2] - 0.3]], 0.03, 4, M.METAL, white));
  return p;
}

// Interactive hand-held item models (pickups)
export const ITEM_MODELS = {
  battery() { const g = new Geo(); g.append(cylinder(0.035, 0.035, 0.12, 8, M.METAL, [0.15, 0.15, 0.15])); g.append(cylinder(0.036, 0.036, 0.04, 8, M.PLAIN, [0.8, 0.6, 0.1]), T([0, 0.08, 0])); g.append(cylinder(0.012, 0.012, 0.015, 6, M.METAL, [0.8, 0.8, 0.8]), T([0, 0.12, 0])); return g; },
  bandage() { const g = new Geo(); g.append(box(0.18, 0.08, 0.12, M.PLAIN, [0.85, 0.85, 0.8], { bottom: true })); g.append(box(0.06, 0.081, 0.02, M.PLAIN, [0.7, 0.05, 0.05], { bottom: true }), T([0, 0.001, 0])); g.append(box(0.02, 0.081, 0.06, M.PLAIN, [0.7, 0.05, 0.05], { bottom: true }), T([0, 0.001, 0])); return g; },
  bottle() { const g = new Geo(); g.append(lathe([[0.0, 0], [0.04, 0.0], [0.04, 0.16], [0.015, 0.22], [0.013, 0.27], [0, 0.27]], 10, M.WET, [0.25, 0.45, 0.3])); return g; },
  note() { const g = new Geo(); g.append(box(0.21, 0.004, 0.29, M.PAPER, [1, 1, 1], { bottom: true })); return g; },
  key() { const g = new Geo(); g.append(cylinder(0.025, 0.025, 0.006, 10, M.METAL, [0.8, 0.7, 0.3])); g.append(box(0.08, 0.006, 0.012, M.METAL, [0.8, 0.7, 0.3], { bottom: true }), T([0.05, 0, 0])); return g; },
  keycard() { const g = new Geo(); g.append(box(0.085, 0.004, 0.054, M.PLAIN, [0.85, 0.85, 0.9], { bottom: true })); g.append(box(0.03, 0.005, 0.054, M.PLAIN, [0.1, 0.3, 0.7], { bottom: true }), T([-0.027, 0, 0])); return g; },
  fuse() { const g = new Geo(); g.append(cylinder(0.03, 0.03, 0.14, 10, M.PLAIN, [0.85, 0.82, 0.7])); g.append(cylinder(0.034, 0.034, 0.025, 10, M.METAL, [0.7, 0.6, 0.3])); g.append(cylinder(0.034, 0.034, 0.025, 10, M.METAL, [0.7, 0.6, 0.3]), T([0, 0.115, 0])); return g; },
  jerrycan() { return jerrycan().o; },
  flashlight() { const g = new Geo(); g.append(cylinder(0.025, 0.025, 0.2, 10, M.METAL, [0.15, 0.15, 0.16]), T([0, 0, 0], 0, 1, Math.PI / 2)); g.append(cylinder(0.04, 0.027, 0.06, 10, M.METAL, [0.2, 0.2, 0.2]), T([0, 0, -0.2], 0, 1, Math.PI / 2)); return g; },
  flare() { const g = new Geo(); g.append(cylinder(0.02, 0.02, 0.25, 8, M.PLAIN, [0.8, 0.12, 0.08])); return g; },
};
