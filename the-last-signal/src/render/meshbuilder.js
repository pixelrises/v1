// Procedural geometry builder. Everything in the game is built from code:
// flat-shaded triangle soups with per-vertex colour + material id, packed to 20 bytes/vertex.
import { mat4 } from '../core/math.js';

export const M = {
  GENERIC: 0, GROUND: 1, BARK: 2, FOLIAGE: 3, CONCRETE: 4, METAL: 5, RUST: 6, ASPHALT: 7,
  FLESH: 8, LAMP: 9, WATER: 10, EMERG: 11, SCREEN: 12, WOOD: 13, GLASS: 14, BONE: 15,
};

export class Geo {
  constructor() {
    this.p = []; this.n = []; this.c = []; this.mt = [];
    this.m = null; this.stack = []; this.mat = M.GENERIC; this.emi = 0;
  }
  get count() { return this.p.length / 3; }
  push(m) { this.stack.push(this.m); this.m = this.m ? mat4.multiply(mat4.create(), this.m, m) : m; return this; }
  pop() { this.m = this.stack.pop(); return this; }
  // run fn with a local transform: translate + yaw (+ optional pitch/roll/scale)
  at(x, y, z, ry, fn, rx = 0, rz = 0, s = 1) { this.push(mat4.trs(mat4.create(), x, y, z, ry, rx, rz, s)); fn(this); this.pop(); return this; }
  use(mat, emi = 0) { this.mat = mat; this.emi = emi; return this; }

  _v(px, py, pz, nx, ny, nz, col, e) {
    const m = this.m;
    if (m) {
      const x = m[0] * px + m[4] * py + m[8] * pz + m[12], y = m[1] * px + m[5] * py + m[9] * pz + m[13], z = m[2] * px + m[6] * py + m[10] * pz + m[14];
      const a = m[0] * nx + m[4] * ny + m[8] * nz, b = m[1] * nx + m[5] * ny + m[9] * nz, c = m[2] * nx + m[6] * ny + m[10] * nz;
      const l = Math.hypot(a, b, c) || 1;
      this.p.push(x, y, z); this.n.push(a / l, b / l, c / l);
    } else { this.p.push(px, py, pz); this.n.push(nx, ny, nz); }
    this.c.push(col[0], col[1], col[2], e === undefined ? this.emi : e); this.mt.push(this.mat);
  }
  tri(a, b, c, col, e) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    this._v(a[0], a[1], a[2], nx, ny, nz, col, e); this._v(b[0], b[1], b[2], nx, ny, nz, col, e); this._v(c[0], c[1], c[2], nx, ny, nz, col, e);
  }
  // smooth triangle with explicit normals (and optional per-vertex colours / extra)
  tri3(a, b, c, na, nb, nc, ca, cb = ca, cc = ca, ea, eb = ea, ec = ea) {
    this._v(a[0], a[1], a[2], na[0], na[1], na[2], ca, ea); this._v(b[0], b[1], b[2], nb[0], nb[1], nb[2], cb, eb); this._v(c[0], c[1], c[2], nc[0], nc[1], nc[2], cc, ec);
  }
  quad(a, b, c, d, col, e) { this.tri(a, b, c, col, e); this.tri(a, c, d, col, e); }
  // axis-aligned box (in local space) centred at cx,cy,cz
  box(cx, cy, cz, sx, sy, sz, col, o = {}) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    const top = o.top || col, side = col, bot = o.bottom || col, sk = o.skip || '';
    if (!sk.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top);
    if (!sk.includes('b')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], bot);
    if (!sk.includes('s')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], side); // +z south
    if (!sk.includes('n')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], side); // -z north
    if (!sk.includes('e')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], side); // +x east
    if (!sk.includes('w')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], side); // -x west
    return this;
  }
  // box defined by min/max corners
  slab(x0, y0, z0, x1, y1, z1, col, o) { return this.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, col, o); }
  // tapered tube between two arbitrary points
  tube(ax, ay, az, bx, by, bz, r0, r1, sides, col, o = {}) {
    let dx = bx - ax, dy = by - ay, dz = bz - az; const len = Math.hypot(dx, dy, dz) || 1; dx /= len; dy /= len; dz /= len;
    let ux, uy, uz; if (Math.abs(dy) > 0.9) { ux = 1; uy = 0; uz = 0; } else { ux = 0; uy = 1; uz = 0; }
    let sx = uy * dz - uz * dy, sy = uz * dx - ux * dz, sz = ux * dy - uy * dx; let l = Math.hypot(sx, sy, sz); sx /= l; sy /= l; sz /= l;
    const tx = dy * sz - dz * sy, ty = dz * sx - dx * sz, tz = dx * sy - dy * sx;
    const col2 = o.col2 || col, e0 = o.e0, e1 = o.e1 === undefined ? o.e0 : o.e1, ph = o.phase || 0;
    const ring = (i) => { const a = ph + (i / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [c * sx + s * tx, c * sy + s * ty, c * sz + s * tz]; };
    for (let i = 0; i < sides; i++) {
      const n0 = ring(i), n1 = ring(i + 1);
      const a0 = [ax + n0[0] * r0, ay + n0[1] * r0, az + n0[2] * r0], a1 = [ax + n1[0] * r0, ay + n1[1] * r0, az + n1[2] * r0];
      const b0 = [bx + n0[0] * r1, by + n0[1] * r1, bz + n0[2] * r1], b1 = [bx + n1[0] * r1, by + n1[1] * r1, bz + n1[2] * r1];
      if (o.flat) { this.tri(a0, a1, b1, col, e0); if (r1 > 0) this.tri(a0, b1, b0, col2, e1); }
      else { this.tri3(a0, a1, b1, n0, n1, n1, col, col, col2, e0, e0, e1); if (r1 > 0) this.tri3(a0, b1, b0, n0, n1, n0, col, col2, col2, e0, e1, e1); }
      if (o.caps) {
        if (r1 > 0) this.tri([bx, by, bz], b0, b1, o.capCol || col2, e1);
        this.tri([ax, ay, az], a1, a0, o.capCol || col, e0);
      }
    }
    return this;
  }
  cyl(x, y, z, h, r0, r1, sides, col, o) { return this.tube(x, y, z, x, y + h, z, r0, r1, sides, col, o); }
  // noisy ellipsoid (rocks, lumps). flat shaded.
  blob(cx, cy, cz, rx, ry, rz, col, rnd, o = {}) {
    const rings = o.rings || 4, segs = o.segs || 6, nz = o.noise === undefined ? 0.28 : o.noise, P = [];
    for (let i = 0; i <= rings; i++) {
      const row = []; const v = (i / rings) * Math.PI;
      for (let j = 0; j < segs; j++) {
        const u = (j / segs) * Math.PI * 2, k = 1 + (rnd() - 0.5) * 2 * nz * (i === 0 || i === rings ? 0.3 : 1);
        row.push([cx + Math.sin(v) * Math.cos(u) * rx * k, cy + Math.cos(v) * ry * k, cz + Math.sin(v) * Math.sin(u) * rz * k]);
      }
      P.push(row);
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
      const a = P[i][j], b = P[i][(j + 1) % segs], c = P[i + 1][(j + 1) % segs], d = P[i + 1][j];
      const k = 0.85 + rnd() * 0.3, cc = [col[0] * k, col[1] * k, col[2] * k];
      if (i > 0) this.tri(a, b, c, cc); if (i < rings - 1) this.tri(a, c, d, cc);
    }
    return this;
  }
  // hanging cable between two points
  cable(a, b, sag, r, col, segs = 6) {
    let prev = a;
    for (let i = 1; i <= segs; i++) {
      const t = i / segs, s = 4 * t * (1 - t) * sag;
      const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - s, a[2] + (b[2] - a[2]) * t];
      this.tube(prev[0], prev[1], prev[2], p[0], p[1], p[2], r, r, 3, col); prev = p;
    }
    return this;
  }
  merge(g) { for (const k of ['p', 'n', 'c', 'mt']) { const a = this[k], b = g[k]; for (let i = 0; i < b.length; i++) a.push(b[i]); } return this; }

  pack() {
    const n = this.count, buf = new ArrayBuffer(n * 20), f = new Float32Array(buf), i8 = new Int8Array(buf), u8 = new Uint8Array(buf);
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    const { p, c, mt } = this, nn = this.n;
    for (let i = 0; i < n; i++) {
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
      f[i * 5] = x; f[i * 5 + 1] = y; f[i * 5 + 2] = z;
      if (x < min[0]) min[0] = x; if (y < min[1]) min[1] = y; if (z < min[2]) min[2] = z;
      if (x > max[0]) max[0] = x; if (y > max[1]) max[1] = y; if (z > max[2]) max[2] = z;
      const o = i * 20 + 12;
      i8[o] = Math.round(nn[i * 3] * 127); i8[o + 1] = Math.round(nn[i * 3 + 1] * 127); i8[o + 2] = Math.round(nn[i * 3 + 2] * 127); i8[o + 3] = mt[i];
      u8[o + 4] = Math.min(255, Math.max(0, c[i * 4] * 255)); u8[o + 5] = Math.min(255, Math.max(0, c[i * 4 + 1] * 255));
      u8[o + 6] = Math.min(255, Math.max(0, c[i * 4 + 2] * 255)); u8[o + 7] = Math.min(255, Math.max(0, c[i * 4 + 3] * 255));
    }
    if (!n) { min.fill(0); max.fill(0); }
    const center = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
    const radius = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2;
    return { buffer: buf, count: n, min, max, center, radius };
  }
}

// colour helpers
export const rgb = (r, g, b) => [r / 255, g / 255, b / 255];
export const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
