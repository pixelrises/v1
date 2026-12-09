// Constructeur de maillages procéduraux (sans dépendance DOM : utilisable en Node pour les tests).
// Format de sommet (13 floats) : pos3 nrm3 col3 mat1 uv2 exposition1
import { M4, rng } from '../core/math.js';

export const MAT = { STONE: 0, GROUND: 1, FOLIAGE: 2, BARK: 3, METAL: 4, EMIT: 5, SKIN: 6, WOOD: 7, ASPHALT: 8, SKY: 9, WET: 10, LABEL: 11, BLINK: 12, SCREEN: 13, FLUO: 14, FABRIC: 15, PAINT: 16 };
export const STRIDE = 13;
export const rgb = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const mulc = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

class Bucket {
  constructor(key, cx, cz) { this.key = key; this.cx = cx; this.cz = cz; this.v = []; this.i = []; this.n = 0; this.min = [1e9, 1e9, 1e9]; this.max = [-1e9, -1e9, -1e9]; }
}

export class MeshBuilder {
  constructor(chunk = 32) {
    this.chunk = chunk; this.buckets = new Map(); this.cur = null; this.m = M4.create(); this.stack = []; this.exp = 1; this.jit = 0; this.rnd = rng(1234);
    this.single = chunk <= 0;
    this._t = [0, 0, 0];
  }
  bucketAt(x, z) {
    const cs = this.single ? 1e9 : this.chunk, ix = this.single ? 0 : Math.floor(x / cs), iz = this.single ? 0 : Math.floor(z / cs), key = ix + ',' + iz;
    let b = this.buckets.get(key); if (!b) { b = new Bucket(key, ix, iz); this.buckets.set(key, b); } return b;
  }
  use(x, z) { this.cur = this.bucketAt(x, z); return this; }
  push(tx = 0, ty = 0, tz = 0, ry = 0, rx = 0, rz = 0) {
    this.stack.push(this.m.slice());
    const l = M4.trs(M4.create(), tx, ty, tz, rx, ry, rz); M4.mul(this.m, this.m, l); return this;
  }
  pop() { this.m = this.stack.pop(); return this; }
  // transforme un point local → monde
  tp(x, y, z, out = this._t) { const m = this.m; out[0] = m[0] * x + m[4] * y + m[8] * z + m[12]; out[1] = m[1] * x + m[5] * y + m[9] * z + m[13]; out[2] = m[2] * x + m[6] * y + m[10] * z + m[14]; return out; }
  // sommet brut (coordonnées locales)
  vert(x, y, z, nx, ny, nz, c, mat, u = 0, v = 0) {
    const b = this.cur, m = this.m;
    const wx = m[0] * x + m[4] * y + m[8] * z + m[12], wy = m[1] * x + m[5] * y + m[9] * z + m[13], wz = m[2] * x + m[6] * y + m[10] * z + m[14];
    let wnx = m[0] * nx + m[4] * ny + m[8] * nz, wny = m[1] * nx + m[5] * ny + m[9] * nz, wnz = m[2] * nx + m[6] * ny + m[10] * nz;
    const l = Math.hypot(wnx, wny, wnz) || 1; wnx /= l; wny /= l; wnz /= l;
    b.v.push(wx, wy, wz, wnx, wny, wnz, c[0], c[1], c[2], mat, u, v, this.exp);
    if (wx < b.min[0]) b.min[0] = wx; if (wy < b.min[1]) b.min[1] = wy; if (wz < b.min[2]) b.min[2] = wz;
    if (wx > b.max[0]) b.max[0] = wx; if (wy > b.max[1]) b.max[1] = wy; if (wz > b.max[2]) b.max[2] = wz;
    return b.n++;
  }
  idx(a, b, c) { this.cur.i.push(a, b, c); }
  _col(col, k = 1) { if (!this.jit) return k === 1 ? col : mulc(col, k); const j = 1 + (this.rnd() - 0.5) * this.jit; return mulc(col, j * k); }
  // quad (a,b,c,d en sens trigo vu du côté de la normale), couleurs par sommet optionnelles
  quad(a, b, c, d, col, mat, o = {}) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const k = o.k || [1, 1, 1, 1], uv = o.uv || [0, 0, 1, 0, 1, 1, 0, 1];
    const i0 = this.vert(a[0], a[1], a[2], nx, ny, nz, mulc(col, k[0]), mat, uv[0], uv[1]);
    const i1 = this.vert(b[0], b[1], b[2], nx, ny, nz, mulc(col, k[1]), mat, uv[2], uv[3]);
    const i2 = this.vert(c[0], c[1], c[2], nx, ny, nz, mulc(col, k[2]), mat, uv[4], uv[5]);
    const i3 = this.vert(d[0], d[1], d[2], nx, ny, nz, mulc(col, k[3]), mat, uv[6], uv[7]);
    this.idx(i0, i1, i2); this.idx(i0, i2, i3);
  }
  tri(a, b, c, col, mat) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const i0 = this.vert(a[0], a[1], a[2], nx, ny, nz, col, mat), i1 = this.vert(b[0], b[1], b[2], nx, ny, nz, col, mat), i2 = this.vert(c[0], c[1], c[2], nx, ny, nz, col, mat);
    this.idx(i0, i1, i2);
  }
  // boîte par coins (architecture). o.ao : assombrissement du bas, o.bottom : dessiner le dessous,
  // o.skip : ['+x','-x','+y','-y','+z','-z'], o.fe : exposition par face ({'+z':0,...})
  aabb(x0, y0, z0, x1, y1, z1, col, mat = 0, o = {}) {
    col = this._col(col); const ao = o.ao ?? 0.8, sk = o.skip || [], fe = o.fe, k = [ao, ao, 1, 1], ex0 = this.exp;
    const faces = [
      ['+z', [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], k], ['-z', [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], k],
      ['+x', [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], k], ['-x', [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], k],
      ['+y', [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], null],
    ];
    if (o.bottom) faces.push(['-y', [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0.6, 0.6, 0.6, 0.6]]);
    for (const [n, a, b, c, d, kk] of faces) {
      if (sk.includes(n)) continue; if (fe && fe[n] !== undefined) this.exp = fe[n];
      this.quad(a, b, c, d, col, mat, { k: kk || undefined, uv: o.uv }); this.exp = ex0;
    }
  }
  // boîte bas-centre
  box(cx, by, cz, w, h, d, col, mat = 0, o = {}) { this.aabb(cx - w / 2, by, cz - d / 2, cx + w / 2, by + h, cz + d / 2, col, mat, o); }
  // cylindre/cône vertical lisse
  cyl(cx, by, cz, rb, rt, h, seg, col, mat = 0, o = {}) {
    col = this._col(col); const ao = o.ao ?? 0.8, sl = (rb - rt) / h, nl = Math.hypot(1, sl), ph = o.phase || 0;
    for (let s = 0; s < seg; s++) {
      const a0 = ph + (s / seg) * Math.PI * 2, a1 = ph + ((s + 1) / seg) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const i0 = this.vert(cx + c0 * rb, by, cz + s0 * rb, c0 / nl, sl / nl, s0 / nl, mulc(col, ao), mat, s / seg, 0);
      const i1 = this.vert(cx + c1 * rb, by, cz + s1 * rb, c1 / nl, sl / nl, s1 / nl, mulc(col, ao), mat, (s + 1) / seg, 0);
      const i2 = this.vert(cx + c1 * rt, by + h, cz + s1 * rt, c1 / nl, sl / nl, s1 / nl, col, mat, (s + 1) / seg, 1);
      const i3 = this.vert(cx + c0 * rt, by + h, cz + s0 * rt, c0 / nl, sl / nl, s0 / nl, col, mat, s / seg, 1);
      this.idx(i1, i0, i3); this.idx(i1, i3, i2);
      if (o.capTop && rt > 0) { const t0 = this.vert(cx, by + h, cz, 0, 1, 0, col, mat), t1 = this.vert(cx + c0 * rt, by + h, cz + s0 * rt, 0, 1, 0, col, mat), t2 = this.vert(cx + c1 * rt, by + h, cz + s1 * rt, 0, 1, 0, col, mat); this.idx(t0, t2, t1); }
      if (o.capBot && rb > 0) { const t0 = this.vert(cx, by, cz, 0, -1, 0, mulc(col, 0.5), mat), t1 = this.vert(cx + c0 * rb, by, cz + s0 * rb, 0, -1, 0, mulc(col, 0.5), mat), t2 = this.vert(cx + c1 * rb, by, cz + s1 * rb, 0, -1, 0, mulc(col, 0.5), mat); this.idx(t0, t1, t2); }
    }
  }
  // cône lisse (1 triangle par segment), base en bas
  cone(cx, by, cz, r, h, seg, col, mat = 0, o = {}) {
    col = this._col(col); const ao = o.ao ?? 0.85, nl = Math.hypot(h, r), ny = r / nl, nh = h / nl, ph = o.phase || 0;
    for (let s = 0; s < seg; s++) {
      const a0 = ph + (s / seg) * Math.PI * 2, a1 = ph + ((s + 1) / seg) * Math.PI * 2, am = (a0 + a1) / 2;
      const i0 = this.vert(cx + Math.cos(a0) * r, by, cz + Math.sin(a0) * r, Math.cos(a0) * nh, ny, Math.sin(a0) * nh, mulc(col, ao), mat);
      const i1 = this.vert(cx + Math.cos(a1) * r, by, cz + Math.sin(a1) * r, Math.cos(a1) * nh, ny, Math.sin(a1) * nh, mulc(col, ao), mat);
      const i2 = this.vert(cx, by + h, cz, Math.cos(am) * nh, ny, Math.sin(am) * nh, col, mat);
      this.idx(i1, i0, i2);
    }
  }
  // ellipsoïde lisse
  sphere(cx, cy, cz, rx, ry, rz, su, sv, col, mat = 0) {
    col = this._col(col); const rows = [];
    for (let j = 0; j <= sv; j++) {
      const t = (j / sv) * Math.PI, y = Math.cos(t), r = Math.sin(t), row = [];
      for (let i = 0; i <= su; i++) {
        const a = (i / su) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
        const nx = x / rx, ny = y / ry, nz = z / rz;
        row.push(this.vert(cx + x * rx, cy + y * ry, cz + z * rz, nx, ny, nz, col, mat, i / su, j / sv));
      }
      rows.push(row);
    }
    for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) {
      const a = rows[j][i], b = rows[j][i + 1], c = rows[j + 1][i + 1], d = rows[j + 1][i];
      if (j > 0) this.idx(a, b, d); if (j < sv - 1) this.idx(b, c, d);
    }
  }
  // cylindre orienté entre deux points (membres, câbles, tuyaux)
  limb(p0, p1, r0, r1, seg, col, mat = 0, caps = true) {
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2], L = Math.hypot(dx, dy, dz) || 1e-6;
    const fx = dx / L, fy = dy / L, fz = dz / L;
    let ax = 0, ay = 1, az = 0; if (Math.abs(fy) > 0.95) { ax = 1; ay = 0; }
    let sx = fy * az - fz * ay, sy = fz * ax - fx * az, sz = fx * ay - fy * ax; const sl = Math.hypot(sx, sy, sz); sx /= sl; sy /= sl; sz /= sl;
    const tx = fy * sz - fz * sy, ty = fz * sx - fx * sz, tz = fx * sy - fy * sx;
    col = this._col(col);
    const ring0 = [], ring1 = [], sl2 = (r0 - r1) / L, nl = Math.hypot(1, sl2);
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * Math.PI * 2, c = Math.cos(a), si = Math.sin(a);
      const ox = sx * c + tx * si, oy = sy * c + ty * si, oz = sz * c + tz * si;
      const nx = (ox + fx * sl2) / nl, ny = (oy + fy * sl2) / nl, nz = (oz + fz * sl2) / nl;
      ring0.push(this.vert(p0[0] + ox * r0, p0[1] + oy * r0, p0[2] + oz * r0, nx, ny, nz, col, mat, s / seg, 0));
      ring1.push(this.vert(p1[0] + ox * r1, p1[1] + oy * r1, p1[2] + oz * r1, nx, ny, nz, col, mat, s / seg, 1));
    }
    for (let s = 0; s < seg; s++) { const n = (s + 1) % seg; this.idx(ring0[s], ring1[n], ring1[s]); this.idx(ring0[s], ring0[n], ring1[n]); }
    if (caps) {
      for (const [p, r, sg] of [[p0, r0, -1], [p1, r1, 1]]) {
        if (r <= 0) continue; const c = this.vert(p[0], p[1], p[2], fx * sg, fy * sg, fz * sg, col, mat), ring = [];
        for (let s = 0; s < seg; s++) { const a = (s / seg) * Math.PI * 2, cc = Math.cos(a), si = Math.sin(a); ring.push(this.vert(p[0] + (sx * cc + tx * si) * r, p[1] + (sy * cc + ty * si) * r, p[2] + (sz * cc + tz * si) * r, fx * sg, fy * sg, fz * sg, col, mat)); }
        for (let s = 0; s < seg; s++) { const n = (s + 1) % seg; if (sg > 0) this.idx(c, ring[s], ring[n]); else this.idx(c, ring[n], ring[s]); }
      }
    }
  }
  // tube le long d'une polyligne (câbles)
  tube(pts, r, seg, col, mat = 0) { for (let i = 0; i < pts.length - 1; i++) this.limb(pts[i], pts[i + 1], r, r, seg, col, mat, i === 0 || i === pts.length - 2); }
  // ruban horizontal le long d'un chemin 2D (route, marquages)
  ribbon(pts, w, y, col, mat = 0, o = {}) {
    const n = pts.length; let prev = null;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const px = -dz, pz = dx, hw = (o.widthFn ? o.widthFn(i) : w) / 2, py = o.yFn ? o.yFn(pts[i][0], pts[i][1]) : y;
      const off = o.offset || 0;
      const cx = pts[i][0] + px * off, cz = pts[i][1] + pz * off;
      const l0 = [cx - px * hw, py, cz - pz * hw], r0 = [cx + px * hw, py, cz + pz * hw];
      if (prev) this.quad(prev[0], prev[1], r0, l0, col, mat, { k: o.k });
      prev = [l0, r0];
    }
  }
  disc(cx, y, cz, r, seg, col, mat = 0) {
    for (let s = 0; s < seg; s++) {
      const a0 = (s / seg) * Math.PI * 2, a1 = ((s + 1) / seg) * Math.PI * 2;
      this.tri([cx, y, cz], [cx + Math.cos(a1) * r, y, cz + Math.sin(a1) * r], [cx + Math.cos(a0) * r, y, cz + Math.sin(a0) * r], col, mat);
    }
  }
  // anneau plat (marquage hélipad)
  annulus(cx, y, cz, r0, r1, seg, col, mat = 0) {
    for (let s = 0; s < seg; s++) {
      const a0 = (s / seg) * Math.PI * 2, a1 = ((s + 1) / seg) * Math.PI * 2, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      this.quad([cx + c0 * r0, y, cz + s0 * r0], [cx + c1 * r0, y, cz + s1 * r0], [cx + c1 * r1, y, cz + s1 * r1], [cx + c0 * r1, y, cz + s0 * r1], col, mat);
    }
  }
  // panneau texturé (atlas de libellés) — plan vertical local (face +z), centré
  label(cx, cy, cz, w, h, uvRect, tint = [1, 1, 1], o = {}) {
    const [u0, v0, u1, v1] = uvRect, hw = w / 2, hh = h / 2;
    this.quad([cx - hw, cy - hh, cz], [cx + hw, cy - hh, cz], [cx + hw, cy + hh, cz], [cx - hw, cy + hh, cz], tint, MAT.LABEL, { uv: [u0, v1, u1, v1, u1, v0, u0, v0] });
    if (o.double) this.quad([cx + hw, cy - hh, cz - 0.002], [cx - hw, cy - hh, cz - 0.002], [cx - hw, cy + hh, cz - 0.002], [cx + hw, cy + hh, cz - 0.002], tint, MAT.LABEL, { uv: [u1, v1, u0, v1, u0, v0, u1, v0] });
  }
  // finalise : tableaux typés par bucket
  finalize() {
    const out = [];
    for (const b of this.buckets.values()) {
      if (!b.n) continue;
      const min = b.min, max = b.max, c = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
      out.push({ key: b.key, vertices: new Float32Array(b.v), indices: new Uint32Array(b.i), min, max, center: c, radius: Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2, tris: b.i.length / 3 });
    }
    return out;
  }
}
