// Procedural geometry construction. Pure JS (no GL), so it runs in Node for tests.
// Vertex = position(3) normal(3) color(3, linear tint 0..1) material(1 byte id) uv(2)
import { mat4, norm, cross, sub } from '../core/math.js';

// Material id byte layout: bits 0-5 = texture layer, bit 6 = UV-mapped (else triplanar), bit 7 = emissive.
export const UVMODE = 64;
export const EMISSIVE = 128;
export const M = {
  GROUND: 0, ROCK: 1, BARK: 2, CONCRETE: 3, METAL: 4, RUST: 5, ASPHALT: 6, WOOD: 7, TILE: 8,
  FLESH: 9, BONE: 10, NEEDLES: 11, FABRIC: 12, MOSS: 13, PLAIN: 14, WET: 15,
  ROAD: 16, GRASS_CARD: 17, FERN_CARD: 18, BRANCH_CARD: 19, DEADBRANCH_CARD: 20, CHAINLINK: 21, GRATE: 22,
  SIGN_STATION: 23, SIGN_DANGER: 24, SIGN_RELAY: 25, SIGN_EVAC: 26, SIGN_CAMP: 27, SCREEN: 28, SIGN_B2: 29, POSTER: 30, PAPER: 31,
  TERRAIN: 63,
};
export const LAYER_COUNT = 32;

export class Geo {
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.mat = []; this.uv = []; this.idx = []; }
  get vertexCount() { return this.pos.length / 3; }
  vert(p, n, c, m, uv = [0, 0]) {
    this.pos.push(p[0], p[1], p[2]); this.nrm.push(n[0], n[1], n[2]);
    this.col.push(c[0], c[1], c[2]); this.mat.push(m); this.uv.push(uv[0], uv[1]);
    return this.vertexCount - 1;
  }
  tri(a, b, c) { this.idx.push(a, b, c); }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
  // Append another Geo transformed by matrix m (normal transformed by upper 3x3, renormalized).
  append(g, m = null, colorMul = null, matOverride = null) {
    const base = this.vertexCount;
    const n = g.vertexCount;
    for (let i = 0; i < n; i++) {
      let p = [g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]];
      let q = [g.nrm[i * 3], g.nrm[i * 3 + 1], g.nrm[i * 3 + 2]];
      if (m) { p = mat4.transformPoint(m, p); q = norm(mat4.transformDir(m, q)); }
      this.pos.push(p[0], p[1], p[2]); this.nrm.push(q[0], q[1], q[2]);
      if (colorMul) this.col.push(g.col[i * 3] * colorMul[0], g.col[i * 3 + 1] * colorMul[1], g.col[i * 3 + 2] * colorMul[2]);
      else this.col.push(g.col[i * 3], g.col[i * 3 + 1], g.col[i * 3 + 2]);
      this.mat.push(matOverride ?? g.mat[i]); this.uv.push(g.uv[i * 2], g.uv[i * 2 + 1]);
    }
    for (const k of g.idx) this.idx.push(k + base);
    return this;
  }
  bounds() {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < this.pos.length; i += 3) for (let k = 0; k < 3; k++) {
      const v = this.pos[i + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v;
    }
    return { min, max };
  }
  // Pack into interleaved typed arrays for upload.
  pack() {
    const n = this.vertexCount;
    const buf = new ArrayBuffer(n * 28);
    const f = new Float32Array(buf), i8 = new Int8Array(buf), u8 = new Uint8Array(buf);
    for (let i = 0; i < n; i++) {
      const o = i * 7;
      f[o] = this.pos[i * 3]; f[o + 1] = this.pos[i * 3 + 1]; f[o + 2] = this.pos[i * 3 + 2];
      const b = i * 28 + 12;
      i8[b] = Math.round(this.nrm[i * 3] * 127); i8[b + 1] = Math.round(this.nrm[i * 3 + 1] * 127); i8[b + 2] = Math.round(this.nrm[i * 3 + 2] * 127); i8[b + 3] = 0;
      const c = i * 28 + 16;
      u8[c] = Math.max(0, Math.min(255, Math.round(this.col[i * 3] * 255)));
      u8[c + 1] = Math.max(0, Math.min(255, Math.round(this.col[i * 3 + 1] * 255)));
      u8[c + 2] = Math.max(0, Math.min(255, Math.round(this.col[i * 3 + 2] * 255)));
      u8[c + 3] = this.mat[i];
      f[o + 5] = this.uv[i * 2]; f[o + 6] = this.uv[i * 2 + 1];
    }
    return { vertices: buf, indices: new Uint32Array(this.idx), count: this.idx.length };
  }
}

const C = (c) => (Array.isArray(c) ? c : [1, 1, 1]);

// Axis-aligned box centered at origin (or bottom-origin with opts.bottom).
export function box(w, h, d, mat = M.CONCRETE, color = [1, 1, 1], opts = {}) {
  const g = new Geo(); const c = C(color);
  const x = w / 2, z = d / 2, y0 = opts.bottom ? 0 : -h / 2, y1 = y0 + h;
  const faces = [
    [[1, 0, 0], [[x, y0, z], [x, y0, -z], [x, y1, -z], [x, y1, z]], [d, h]],
    [[-1, 0, 0], [[-x, y0, -z], [-x, y0, z], [-x, y1, z], [-x, y1, -z]], [d, h]],
    [[0, 1, 0], [[-x, y1, z], [x, y1, z], [x, y1, -z], [-x, y1, -z]], [w, d]],
    [[0, -1, 0], [[-x, y0, -z], [x, y0, -z], [x, y0, z], [-x, y0, z]], [w, d]],
    [[0, 0, 1], [[-x, y0, z], [x, y0, z], [x, y1, z], [-x, y1, z]], [w, h]],
    [[0, 0, -1], [[x, y0, -z], [-x, y0, -z], [-x, y1, -z], [x, y1, -z]], [w, h]],
  ];
  const us = opts.uvScale || 1;
  for (const [n, v, s] of faces) {
    if (opts.skip && opts.skip.includes(n.join(','))) continue;
    // opts.fit: the texture covers each face once, upright (canvas textures have v=0 at the top)
    const [u1, v0, v1] = opts.fit ? [1, 1, 0] : [s[0] * us, 0, s[1] * us];
    const a = g.vert(v[0], n, c, mat, [0, v0]), b = g.vert(v[1], n, c, mat, [u1, v0]);
    const cc = g.vert(v[2], n, c, mat, [u1, v1]), dd = g.vert(v[3], n, c, mat, [0, v1]);
    g.quad(a, b, cc, dd);
  }
  return g;
}

// Cylinder/cone along +Y from y=0 to y=h.
export function cylinder(rb, rt, h, seg = 12, mat = M.METAL, color = [1, 1, 1], opts = {}) {
  const g = new Geo(); const c = C(color);
  const slope = (rb - rt) / h;
  const ring0 = [], ring1 = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    const n = norm([ca, slope, sa]);
    ring0.push(g.vert([ca * rb, 0, sa * rb], n, c, mat, [i / seg * (opts.uRepeat || 1), 0]));
    ring1.push(g.vert([ca * rt, h, sa * rt], n, c, mat, [i / seg * (opts.uRepeat || 1), h]));
  }
  for (let i = 0; i < seg; i++) g.quad(ring0[i], ring1[i], ring1[i + 1], ring0[i + 1]);
  if (opts.caps !== false) {
    for (const [y, r, ny] of [[0, rb, -1], [h, rt, 1]]) {
      if (r <= 0.0001) continue;
      const center = g.vert([0, y, 0], [0, ny, 0], c, mat);
      const ring = [];
      for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; ring.push(g.vert([Math.cos(a) * r, y, Math.sin(a) * r], [0, ny, 0], c, mat)); }
      for (let i = 0; i < seg; i++) ny > 0 ? g.tri(center, ring[i + 1], ring[i]) : g.tri(center, ring[i], ring[i + 1]);
    }
  }
  return g;
}

// Surface of revolution; profile = [[radius, y], ...] bottom to top.
export function lathe(profile, seg = 16, mat = M.METAL, color = [1, 1, 1]) {
  const g = new Geo(); const c = C(color);
  const rings = [];
  for (let j = 0; j < profile.length; j++) {
    const [r, y] = profile[j];
    const prev = profile[Math.max(0, j - 1)], next = profile[Math.min(profile.length - 1, j + 1)];
    const dr = next[0] - prev[0], dy = next[1] - prev[1];
    const ring = [];
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const n = norm([ca * dy, -dr, sa * dy]);
      ring.push(g.vert([ca * r, y, sa * r], n, c, mat, [i / seg, y]));
    }
    rings.push(ring);
  }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) g.quad(rings[j][i], rings[j + 1][i], rings[j + 1][i + 1], rings[j][i + 1]);
  return g;
}

// UV sphere with optional radial displacement function f(dir) -> scale.
export function sphere(r, wseg = 10, hseg = 7, mat = M.ROCK, color = [1, 1, 1], displace = null) {
  const g = new Geo(); const c = C(color);
  const grid = [];
  const P = [];
  for (let j = 0; j <= hseg; j++) {
    const row = []; const v = j / hseg; const th = v * Math.PI;
    for (let i = 0; i <= wseg; i++) {
      const u = (i % wseg) / wseg; const ph = u * Math.PI * 2;
      const d = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
      const s = displace ? displace(d) : 1;
      row.push([d[0] * r * s, d[1] * r * s, d[2] * r * s]);
    }
    P.push(row);
  }
  // normals from neighbours
  for (let j = 0; j <= hseg; j++) {
    const row = [];
    for (let i = 0; i <= wseg; i++) {
      const p = P[j][i];
      const pu = P[j][(i + 1) % (wseg + 1)], pv = P[Math.min(hseg, j + 1)][i], pd = P[Math.max(0, j - 1)][i];
      let n = norm(cross(sub(pv, pd), sub(pu, p)));
      if (!isFinite(n[0]) || (n[0] === 0 && n[1] === 0 && n[2] === 0) || j === 0 || j === hseg) n = norm(p);
      if (n[0] * p[0] + n[1] * p[1] + n[2] * p[2] < 0) n = [-n[0], -n[1], -n[2]];
      row.push(g.vert(p, n, c, mat, [i / wseg, j / hseg]));
    }
    grid.push(row);
  }
  for (let j = 0; j < hseg; j++) for (let i = 0; i < wseg; i++) g.quad(grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]);
  return g;
}

// Vertical card (quad) facing +Z, bottom at y=0, uv mapped 0..1 (u0..u1 subrange optional).
export function card(w, h, mat, color = [1, 1, 1], u0 = 0, u1 = 1, bend = 0) {
  const g = new Geo(); const c = C(color);
  const n = norm([0, bend, 1]);
  const a = g.vert([-w / 2, 0, 0], n, c, mat, [u0, 1]), b = g.vert([w / 2, 0, 0], n, c, mat, [u1, 1]);
  const cc = g.vert([w / 2, h, bend], n, c, mat, [u1, 0]), d = g.vert([-w / 2, h, bend], n, c, mat, [u0, 0]);
  g.quad(a, b, cc, d);
  return g;
}

// Horizontal card (drooping branch), extends along +X from origin, uv: u along length.
export function branchCard(len, width, droop, mat, color = [1, 1, 1]) {
  const g = new Geo(); const c = C(color);
  const segs = 3; const rows = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs; const x = t * len; const y = -droop * t * t;
    const n = norm([droop * 2 * t / len, 1, 0]);
    rows.push([g.vert([x, y, -width / 2 * (1 - t * 0.5)], n, c, mat, [0, t]), g.vert([x, y, width / 2 * (1 - t * 0.5)], n, c, mat, [1, t])]);
  }
  for (let i = 0; i < segs; i++) g.quad(rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0]);
  return g;
}

// Tube following a polyline (used for cables and pipes).
export function tube(points, radius, seg = 5, mat = M.PLAIN, color = [0.05, 0.05, 0.05]) {
  const g = new Geo(); const c = C(color);
  const rings = [];
  for (let k = 0; k < points.length; k++) {
    const p = points[k];
    const a = points[Math.max(0, k - 1)], b = points[Math.min(points.length - 1, k + 1)];
    const t = norm(sub(b, a));
    let up = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const u = norm(cross(t, up)), v = cross(u, t);
    const ring = [];
    for (let i = 0; i <= seg; i++) {
      const ang = (i / seg) * Math.PI * 2; const ca = Math.cos(ang), sa = Math.sin(ang);
      const n = [u[0] * ca + v[0] * sa, u[1] * ca + v[1] * sa, u[2] * ca + v[2] * sa];
      ring.push(g.vert([p[0] + n[0] * radius, p[1] + n[1] * radius, p[2] + n[2] * radius], n, c, mat, [i / seg, k]));
    }
    rings.push(ring);
  }
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < seg; i++) g.quad(rings[k][i], rings[k + 1][i], rings[k + 1][i + 1], rings[k][i + 1]);
  return g;
}

// Catenary-like sag between two points.
export function sagPoints(a, b, sag, n = 10) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]);
  }
  return pts;
}

export const T = (pos, ry = 0, s = 1, rx = 0, rz = 0) => mat4.compose(mat4.create(), pos, rx, ry, rz, Array.isArray(s) ? s : [s, s, s]);
