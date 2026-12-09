// Reusable procedural props. All take a Geo `g` (and local coordinates) — callers position with g.at().
import { M } from '../render/meshbuilder.js';
import { C } from './palette.js';

const k3 = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

// ---- 5x7 stencil font rendered as geometry (signage, screens, placards) ----
const F = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16], G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 25, 21, 19, 17, 17, 17], O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 27, 17], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  0: [14, 17, 19, 21, 25, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 2, 4, 8, 31], 3: [30, 1, 1, 14, 1, 1, 30], 4: [2, 6, 10, 18, 31, 2, 2],
  5: [31, 16, 30, 1, 1, 17, 14], 6: [6, 8, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 8, 8, 8], 8: [14, 17, 17, 14, 17, 17, 14], 9: [14, 17, 17, 15, 1, 2, 12],
  '-': [0, 0, 0, 31, 0, 0, 0], '.': [0, 0, 0, 0, 0, 12, 12], ':': [0, 12, 12, 0, 12, 12, 0], '/': [1, 1, 2, 4, 8, 16, 16], '!': [4, 4, 4, 4, 4, 0, 4],
  '>': [8, 4, 2, 1, 2, 4, 8], "'": [4, 4, 8, 0, 0, 0, 0], '+': [0, 4, 4, 31, 4, 4, 0], '=': [0, 0, 31, 0, 31, 0, 0], '<': [2, 4, 8, 16, 8, 4, 2],
};
// text in the local XY plane facing +Z; `size` = glyph height; returns width
export function text(g, str, x, y, size, col, align = 'left') {
  const px = size / 7, adv = px * 6, w = str.length * adv - px;
  let cx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  for (const ch of str.toUpperCase()) {
    const gl = F[ch];
    if (gl) for (let r = 0; r < 7; r++) {
      const bits = gl[r]; let c0 = -1;
      for (let c = 0; c <= 5; c++) {
        const on = c < 5 && (bits >> (4 - c)) & 1;
        if (on && c0 < 0) c0 = c;
        if (!on && c0 >= 0) {
          const x0 = cx + c0 * px, x1 = cx + c * px, y1 = y + (7 - r) * px, y0 = y1 - px;
          g.quad([x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0], col); c0 = -1;
        }
      }
    }
    cx += adv;
  }
  return w;
}
// flat sign plate (facing +Z) with text lines
export function sign(g, w, h, plate, lines, tcol, size = 0.09, emi = 0) {
  g.use(M.METAL, 0); g.box(0, 0, -0.015, w, h, 0.03, plate);
  g.use(M.GENERIC, emi);
  const lh = size * 1.55; let y = ((lines.length - 1) * lh) / 2 - size / 2;
  g.push(mat(0, 0, 0.004));
  for (const l of lines) { text(g, l, 0, y, size, tcol, 'center'); y -= lh; }
  g.pop();
}
import { mat4 } from '../core/math.js';
const mat = (x, y, z) => mat4.trs(mat4.create(), x, y, z);

// ---- architecture helpers ----
// Axis-aligned wall run from (x0,z0) to (x1,z1) (one of the axes constant) with openings
// [{a,b,y0,y1}] measured along the run. Adds geometry + colliders. Doors: y0=floor.
export function wallRun(g, coll, x0, z0, x1, z1, yb, yt, th, col, openings = [], o = {}) {
  const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), L = alongX ? x1 - x0 : z1 - z0, sgn = Math.sign(L), len = Math.abs(L);
  const ops = openings.slice().sort((a, b) => a.a - b.a);
  const piece = (a, b, ya, yb2, solid = true) => {
    if (b - a < 0.01 || yb2 - ya < 0.01) return;
    const pa = (alongX ? x0 : z0) + sgn * a, pb = (alongX ? x0 : z0) + sgn * b, mid = (pa + pb) / 2, l = Math.abs(pb - pa);
    if (alongX) { g.box(mid, (ya + yb2) / 2, z0, l, yb2 - ya, th, col, o.box); if (solid && coll) coll.addBox(mid, z0, l / 2, th / 2, 0, ya, yb2, o.tag || 'wall'); }
    else { g.box(x0, (ya + yb2) / 2, mid, th, yb2 - ya, l, col, o.box); if (solid && coll) coll.addBox(x0, mid, th / 2, l / 2, 0, ya, yb2, o.tag || 'wall'); }
    // painted dado + rail: a cheap way to give long interior walls scale and a horizon line
    if (o.dado && ya < yb + o.dado.h) { const h1 = Math.min(yb2, yb + o.dado.h), e = 0.012;
      if (alongX) { g.box(mid, (ya + h1) / 2, z0, l, h1 - ya, th + e, o.dado.col); if (h1 === yb + o.dado.h) g.box(mid, h1, z0, l, 0.05, th + e * 2.5, o.dado.rail); }
      else { g.box(x0, (ya + h1) / 2, mid, th + e, h1 - ya, l, o.dado.col); if (h1 === yb + o.dado.h) g.box(x0, h1, mid, th + e * 2.5, 0.05, l, o.dado.rail); } }
  };
  let cur = 0;
  for (const op of ops) {
    piece(cur, op.a, yb, yt);
    piece(op.a, op.b, yb, op.y0 === undefined ? yb : op.y0); piece(op.a, op.b, op.y1 === undefined ? 2.1 + yb : op.y1, yt);
    cur = op.b;
  }
  piece(cur, len, yb, yt);
}
// door leaf: hinge at local origin, extends +X, height 2.1
export function doorLeaf(g, w, col, style = 'metal') {
  g.use(M.METAL, 0);
  g.box(w / 2, 1.05, 0, w, 2.1, 0.06, col);
  g.box(w / 2, 1.05, 0, w - 0.2, 1.7, 0.08, k3(col, 0.82));
  if (style === 'window') { g.use(M.GLASS, 0); g.box(w / 2, 1.5, 0, w * 0.5, 0.5, 0.09, C.glass); }
  if (style === 'hazard') { g.use(M.GENERIC, 0); g.box(w / 2, 1.2, 0, w - 0.1, 0.16, 0.085, C.hazard); }
  g.use(M.METAL, 0);
  g.box(w - 0.14, 1.02, 0.07, 0.04, 0.2, 0.06, C.steel); g.box(w - 0.14, 1.02, -0.07, 0.04, 0.2, 0.06, C.steel);
}
export function doorFrame(g, w, col) { // around an opening centred on local origin along X
  g.use(M.METAL, 0);
  g.box(-w / 2 - 0.05, 1.08, 0, 0.1, 2.16, 0.36, col); g.box(w / 2 + 0.05, 1.08, 0, 0.1, 2.16, 0.36, col); g.box(0, 2.15, 0, w + 0.2, 0.1, 0.36, col);
}

// ---- small props (local origin on the floor) ----
export function crate(g, s, rnd, col = C.wood) {
  g.use(M.WOOD, 0); const c = k3(col, 0.7 + rnd() * 0.5), d = k3(c, 0.68), e = s * 0.012;
  g.box(0, s / 2, 0, s * 0.94, s * 0.94, s * 0.94, k3(c, 0.82)); // recessed core
  for (let i = 0; i < 4; i++) { const y = s * (0.14 + i * 0.24); // four boards per side, with gaps
    g.box(0, y, s * 0.48, s * 0.96, s * 0.2, e * 2, c); g.box(0, y, -s * 0.48, s * 0.96, s * 0.2, e * 2, c);
    g.box(s * 0.48, y, 0, e * 2, s * 0.2, s * 0.96, k3(c, 0.92)); g.box(-s * 0.48, y, 0, e * 2, s * 0.2, s * 0.96, k3(c, 0.92)); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * s * 0.47, s / 2, sz * s * 0.47, s * 0.09, s * 1.02, s * 0.09, d); // corner posts
  g.box(0, s * 0.985, 0, s * 1.03, s * 0.06, s * 1.03, k3(c, 0.8)); // lid
  for (const sx of [-0.3, 0.3]) g.box(sx * s, s * 1.02, 0, s * 0.1, s * 0.03, s * 1.03, d); // lid battens
  g.use(M.METAL, 0); for (const sx of [-1, 1]) g.box(sx * s * 0.3, s * 0.5, s * 0.5, s * 0.04, s * 0.98, e, C.metalDark); // steel straps
}
export function drum(g, rnd, col = C.teal) {
  g.use(M.RUST, 0); const c = k3(col, 0.7 + rnd() * 0.5);
  g.cyl(0, 0, 0, 0.9, 0.29, 0.29, 10, c, { caps: true, capCol: k3(c, 0.7) });
  g.cyl(0, 0.28, 0, 0.04, 0.305, 0.305, 10, k3(c, 0.8)); g.cyl(0, 0.6, 0, 0.04, 0.305, 0.305, 10, k3(c, 0.8));
}
export function cableDrum(g) {
  g.use(M.WOOD, 0);
  g.push(mat4.rotateZ(mat(0, 0.7, 0), Math.PI / 2));
  g.cyl(0, -0.4, 0, 0.06, 0.7, 0.7, 12, C.wood, { caps: true }); g.cyl(0, 0.34, 0, 0.06, 0.7, 0.7, 12, C.wood, { caps: true });
  g.use(M.GENERIC, 0); g.cyl(0, -0.34, 0, 0.68, 0.42, 0.42, 12, C.cable);
  g.pop();
}
export function jerrycan(g, col = C.red) {
  g.use(M.METAL, 0); g.box(0, 0.22, 0, 0.32, 0.44, 0.16, col); g.box(0.08, 0.47, 0, 0.08, 0.07, 0.07, C.metalDark);
  g.box(-0.04, 0.49, 0, 0.18, 0.03, 0.05, k3(col, 0.7));
}
export function lampPost(g, h, head = 'flood') {
  g.use(M.METAL, 0);
  g.box(0, 0.15, 0, 0.5, 0.3, 0.5, C.concreteDark);
  g.cyl(0, 0.3, 0, h - 0.3, 0.08, 0.055, 6, C.metalDark);
  g.box(0, h, 0.25, 0.1, 0.08, 0.6, C.metalDark);
  g.box(0, h - 0.06, 0.55, 0.5, 0.14, 0.3, C.metalDark);
  g.use(M.LAMP, 0.9); g.box(0, h - 0.14, 0.55, 0.42, 0.03, 0.24, C.lampWarm);
}
export function wallLamp(g, mat_ = M.LAMP, col = C.lampWarm, emi = 0.8) {
  g.use(M.METAL, 0); g.box(0, 0, 0.05, 0.32, 0.12, 0.1, C.metalDark);
  g.use(mat_, emi); g.box(0, -0.03, 0.09, 0.26, 0.07, 0.07, col);
}
export function ceilingLight(g, len = 1.2, mat_ = M.LAMP, col = C.lampCold, emi = 0.75) {
  g.use(M.METAL, 0); g.box(0, 0, 0, len + 0.1, 0.06, 0.22, C.metal);
  g.use(mat_, emi); g.box(0, -0.045, 0, len, 0.04, 0.14, col);
}
export function desk(g, w = 1.6, d = 0.75) {
  g.use(M.METAL, 0);
  g.box(0, 0.74, 0, w, 0.04, d, C.panel);
  for (const sx of [-1, 1]) g.box(sx * (w / 2 - 0.03), 0.36, 0, 0.04, 0.72, d - 0.06, C.metalDark);
  g.box(w / 2 - 0.25, 0.48, 0, 0.42, 0.46, d - 0.1, C.metal);
}
export function chair(g, tilt = 0) {
  g.use(M.METAL, 0);
  g.cyl(0, 0, 0, 0.45, 0.03, 0.03, 5, C.metalDark);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28; g.tube(0, 0.06, 0, Math.cos(a) * 0.28, 0.03, Math.sin(a) * 0.28, 0.02, 0.02, 3, C.metalDark); }
  g.use(M.GENERIC, 0); g.box(0, 0.48, 0, 0.44, 0.07, 0.44, C.cloth);
  g.push(mat4.rotateX(mat(0, 0.5, -0.2), -0.12 - tilt)); g.box(0, 0.32, 0, 0.4, 0.5, 0.06, C.cloth); g.pop();
}
export function monitor(g, on = true, lines = null) {
  g.use(M.METAL, 0); g.box(0, 0.02, 0, 0.22, 0.03, 0.16, C.metalDark); g.box(0, 0.12, -0.02, 0.05, 0.2, 0.04, C.metalDark);
  g.box(0, 0.33, 0, 0.56, 0.36, 0.05, C.metalDark);
  g.use(on ? M.SCREEN : M.GLASS, on ? 0.16 : 0); g.box(0, 0.33, 0.028, 0.5, 0.3, 0.006, on ? [0.05, 0.22, 0.16] : C.glass);
  if (on && lines) { g.use(M.SCREEN, 0.8); g.push(mat(-0.22, 0.42, 0.034)); let y = 0; for (const l of lines) { text(g, l, 0, y, 0.028, C.screen); y -= 0.05; } g.pop(); }
}
export function rack(g, rnd, h = 2.0) {
  g.use(M.METAL, 0); g.box(0, h / 2, 0, 0.62, h, 0.85, C.metalDark);
  for (let i = 0; i < 9; i++) {
    const y = 0.2 + i * (h - 0.35) / 9;
    g.use(M.METAL, 0); g.box(0, y + 0.07, 0.43, 0.54, 0.13, 0.02, k3(C.metal, 0.5 + rnd() * 0.3));
    g.use(M.SCREEN, 0.9);
    for (let j = 0; j < 4; j++) if (rnd() > 0.4) g.box(-0.2 + j * 0.06, y + 0.07, 0.442, 0.022, 0.022, 0.004, rnd() > 0.25 ? C.screen : C.amber);
  }
}
export function locker(g, col = C.tealDark, w = 0.45) {
  g.use(M.METAL, 0); g.box(0, 0.95, 0, w, 1.9, 0.5, col);
  g.box(0, 0.95, 0.255, w - 0.05, 1.8, 0.01, k3(col, 1.25));
  for (let i = 0; i < 3; i++) g.box(0, 1.6 - i * 0.05, 0.262, w * 0.5, 0.012, 0.004, C.black);
  g.box(w * 0.3, 1.0, 0.265, 0.03, 0.1, 0.02, C.steel);
}
export function shelf(g, rnd, w = 1.6, h = 2.0, d = 0.5, fill = true) {
  g.use(M.METAL, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * (w / 2 - 0.02), h / 2, sz * (d / 2 - 0.02), 0.04, h, 0.04, C.metalDark);
  for (let i = 0; i < 4; i++) {
    const y = 0.15 + i * (h - 0.25) / 3; g.use(M.METAL, 0); g.box(0, y, 0, w, 0.03, d, C.metal);
    if (!fill || i === 3) continue;
    let x = -w / 2 + 0.15;
    while (x < w / 2 - 0.2) {
      const bw = 0.18 + rnd() * 0.3, bh = 0.14 + rnd() * 0.3;
      if (rnd() > 0.25) { g.use(rnd() > 0.5 ? M.WOOD : M.GENERIC, 0); g.box(x + bw / 2, y + 0.015 + bh / 2, (rnd() - 0.5) * 0.1, bw, bh, d * 0.7, rnd() > 0.5 ? k3(C.wood, 0.6 + rnd() * 0.6) : k3(C.panelDark, 0.6 + rnd() * 0.8)); }
      x += bw + 0.05 + rnd() * 0.15;
    }
  }
}
export function bunk(g) {
  g.use(M.METAL, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * 0.95, 0.9, sz * 0.42, 0.05, 1.8, 0.05, C.metalDark);
  for (const y of [0.4, 1.3]) {
    g.use(M.METAL, 0); g.box(0, y, 0, 1.95, 0.05, 0.9, C.metalDark);
    g.use(M.GENERIC, 0); g.box(0, y + 0.09, 0, 1.85, 0.12, 0.82, C.cloth); g.box(-0.72, y + 0.18, 0, 0.36, 0.08, 0.6, C.white);
  }
  g.use(M.GENERIC, 0); g.box(0.3, 0.56, 0.05, 1.1, 0.06, 0.7, k3(C.teal, 0.8));
}
export function table(g, w = 1.8, d = 0.9) {
  g.use(M.WOOD, 0); g.box(0, 0.74, 0, w, 0.05, d, C.wood);
  g.use(M.METAL, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(sx * (w / 2 - 0.06), 0.36, sz * (d / 2 - 0.06), 0.05, 0.72, 0.05, C.metalDark);
}
export function paper(g, rnd, w = 0.21, h = 0.3) { g.use(M.GENERIC, 0); g.push(mat4.rotateY(mat(0, 0.004, 0), rnd() * 6)); g.box(0, 0, 0, w, 0.004, h, k3(C.paper, 0.8 + rnd() * 0.2)); g.pop(); }
export function pipeRun(g, ax, ay, az, bx, by, bz, r, col, clamps = true) {
  g.use(M.RUST, 0); g.tube(ax, ay, az, bx, by, bz, r, r, 6, col);
  if (clamps) { const n = Math.max(1, Math.floor(Math.hypot(bx - ax, by - ay, bz - az) / 2.5)); for (let i = 0; i <= n; i++) { const t = i / n; g.tube(ax + (bx - ax) * t - 0.001, ay + (by - ay) * t, az + (bz - az) * t, ax + (bx - ax) * Math.min(1, t + 0.04 / n + 0.02), ay + (by - ay) * Math.min(1, t + 0.04 / n + 0.02), az + (bz - az) * Math.min(1, t + 0.04 / n + 0.02), r * 1.35, r * 1.35, 6, C.metalDark); } }
}
export function valve(g, col = C.red) {
  g.use(M.METAL, 0); g.cyl(0, 0, 0, 0.12, 0.02, 0.02, 5, C.metalDark);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, b = ((i + 1) / 8) * 6.283; g.tube(Math.cos(a) * 0.12, 0.12, Math.sin(a) * 0.12, Math.cos(b) * 0.12, 0.12, Math.sin(b) * 0.12, 0.015, 0.015, 4, col); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283; g.tube(0, 0.12, 0, Math.cos(a) * 0.12, 0.12, Math.sin(a) * 0.12, 0.01, 0.01, 3, col); }
}
// box-built vehicle; local +Z is the front. kind: 'pickup' | 'suv'
export function vehicle(g, kind, body, lights = 0) {
  const W = 1.9, L = 4.9;
  g.use(M.METAL, 0);
  g.box(0, 0.62, 0, W, 0.5, L, body);                         // lower body
  g.box(0, 0.42, 0, W - 0.2, 0.2, L - 0.5, C.metalDark);      // chassis
  if (kind === 'pickup') {
    g.box(0, 1.2, 0.35, W - 0.12, 0.66, 1.7, body);           // cab
    g.box(0, 0.98, -1.55, W, 0.26, 1.7, body, { skip: 't' }); // bed walls
    g.box(0, 0.88, -1.55, W - 0.14, 0.04, 1.56, C.metalDark);
    g.use(M.GLASS, 0); g.box(0, 1.27, 1.21, W - 0.3, 0.44, 0.02, C.glass); g.box(0, 1.27, -0.51, W - 0.3, 0.4, 0.02, C.glass);
    for (const s of [-1, 1]) g.box(s * (W / 2 - 0.055), 1.28, 0.35, 0.02, 0.4, 1.4, C.glass);
  } else {
    g.box(0, 1.22, -0.45, W - 0.12, 0.7, 3.2, body);
    g.use(M.GLASS, 0); g.box(0, 1.28, 1.16, W - 0.3, 0.46, 0.02, C.glass); g.box(0, 1.28, -2.06, W - 0.3, 0.42, 0.02, C.glass);
    for (const s of [-1, 1]) g.box(s * (W / 2 - 0.055), 1.3, -0.45, 0.02, 0.4, 2.9, C.glass);
    g.use(M.METAL, 0); for (const s of [-1, 1]) g.box(s * 0.6, 1.62, -0.45, 0.04, 0.05, 2.6, C.metalDark);
  }
  g.use(M.METAL, 0);
  g.box(0, 0.5, L / 2 + 0.04, W + 0.04, 0.2, 0.12, C.metalDark); g.box(0, 0.5, -L / 2 - 0.04, W + 0.04, 0.2, 0.12, C.metalDark);
  g.box(0, 0.74, L / 2 + 0.01, 0.9, 0.2, 0.04, C.black);
  g.use(lights ? M.EMERG : M.GLASS, lights); for (const s of [-1, 1]) g.box(s * 0.68, 0.74, L / 2 + 0.015, 0.34, 0.16, 0.04, lights ? C.lampWarm : C.white);
  g.use(M.GENERIC, lights ? 0.25 : 0); for (const s of [-1, 1]) g.box(s * 0.76, 0.76, -L / 2 - 0.015, 0.22, 0.14, 0.04, C.red);
  g.use(M.GENERIC, 0);
  for (const s of [-1, 1]) for (const z of [1.5, -1.5]) {
    g.push(mat4.rotateZ(mat(s * (W / 2 - 0.12), 0.38, z), Math.PI / 2));
    g.cyl(0, -0.13, 0, 0.26, 0.38, 0.38, 10, C.rubber, { caps: true, capCol: C.metalDark }); g.pop();
  }
}
export function tarpShape(g, rnd, col = C.cloth) { // something left under a tarp
  g.use(M.GENERIC, 0); g.blob(0, 0.16, 0, 0.95, 0.24, 0.42, col, rnd, { rings: 4, segs: 8, noise: 0.18 });
}
export function backpack(g, col = C.orange) {
  const d = k3(col, 0.6), k = C.black;
  g.use(M.GENERIC, 0);
  g.box(0, 0.25, 0, 0.36, 0.5, 0.2, col); g.box(0, 0.5, 0, 0.3, 0.07, 0.17, k3(col, 0.85));       // body + lid
  g.box(0, 0.19, 0.125, 0.27, 0.24, 0.06, k3(col, 0.75)); g.box(0, 0.3, 0.157, 0.2, 0.012, 0.004, k); // front pocket + zip
  for (const sx of [-1, 1]) { g.box(sx * 0.2, 0.18, 0.02, 0.05, 0.2, 0.12, d);                      // side pockets
    g.box(sx * 0.1, 0.27, -0.108, 0.045, 0.42, 0.016, k); g.box(sx * 0.1, 0.5, 0.0, 0.03, 0.02, 0.2, k); } // shoulder straps + lid straps
  g.box(0, 0.56, -0.02, 0.4, 0.11, 0.11, [0.12, 0.2, 0.16]);                                       // rolled mat on top
  for (const sx of [-0.13, 0.13]) g.box(sx, 0.56, -0.02, 0.02, 0.12, 0.12, k);
  g.use(M.METAL, 0); g.box(0.2, 0.36, 0.09, 0.012, 0.05, 0.03, C.steel);                            // carabiner
}
export function handRadio(g, emi = 0) {
  g.use(M.METAL, 0); g.box(0, 0.09, 0, 0.07, 0.18, 0.04, C.metalDark); g.cyl(0.02, 0.18, 0, 0.14, 0.006, 0.004, 4, C.black);
  g.use(M.EMERG, emi); g.box(-0.015, 0.15, 0.021, 0.014, 0.014, 0.004, C.amber);
}
export function dish(g, r, col = C.white) { // parabolic dish facing +Z
  g.use(M.METAL, 0); const n = 12, d = r * 0.3;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283, b = ((i + 1) / n) * 6.283, p = [Math.cos(a) * r, Math.sin(a) * r, d], q = [Math.cos(b) * r, Math.sin(b) * r, d];
    g.tri([0, 0, 0], p, q, col); g.tri([0, 0, -0.02], q, p, k3(col, 0.6));
  }
  for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + 0.5; g.tube(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85, d * 0.8, 0, 0, d + r * 0.45, 0.012, 0.012, 3, C.metalDark); }
  g.box(0, 0, d + r * 0.45, 0.07, 0.07, 0.1, C.metalDark);
}
export function yagi(g, len, col = C.steel) { // yagi antenna along +Z
  g.use(M.METAL, 0); g.tube(0, 0, 0, 0, 0, len, 0.014, 0.014, 4, col);
  const n = Math.floor(len / 0.22);
  for (let i = 0; i <= n; i++) { const z = (i / n) * len, w = 0.42 - (i / n) * 0.2; g.tube(-w, 0, z, w, 0, z, 0.008, 0.008, 3, col); }
}
