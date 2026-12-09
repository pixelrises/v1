// Navigation grid (0.5 m cells) with per-cell floor height, obstacle rasterization, dynamic door
// blocking, A* (octile, binary heap, typed arrays) and line-of-sight path smoothing.
import { MAP } from '../world/layout.js';

export const NAV_CELL = 0.5;
const STEP = 0.42;          // max height change between neighbouring cells
const CLEARANCE = 0.42;     // creature radius used to erode obstacles

export class NavGrid {
  constructor(terrain, collision, navFloors) {
    this.cs = NAV_CELL;
    this.nx = Math.ceil((MAP.maxX - MAP.minX) / this.cs);
    this.nz = Math.ceil((MAP.maxZ - MAP.minZ) / this.cs);
    const n = this.nx * this.nz;
    this.h = new Float32Array(n);
    this.walk = new Uint8Array(n).fill(1);
    this.block = new Uint8Array(n);
    // floor heights
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      const x = MAP.minX + (i + 0.5) * this.cs, z = MAP.minZ + (j + 0.5) * this.cs;
      this.h[j * this.nx + i] = terrain.inHole(x, z) ? -1000 : terrain.heightAt(x, z);
    }
    for (const f of navFloors) {
      const [i0, j0] = this.cellOf(f.minX, f.minZ), [i1, j1] = this.cellOf(f.maxX - 0.01, f.maxZ - 0.01);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = MAP.minX + (i + 0.5) * this.cs, z = MAP.minZ + (j + 0.5) * this.cs;
        let y = f.y0;
        if (f.y1 !== f.y0) {
          // stairs: y0 at the far (low) end, y1 at the near (high) end along the axis
          const t = f.axis === 'z' ? (z - f.minZ) / (f.maxZ - f.minZ) : (x - f.minX) / (f.maxX - f.minX);
          y = f.axis === 'z' ? f.y0 + (f.y1 - f.y0) * t : f.y0 + (f.y1 - f.y0) * t;
        }
        this.h[j * this.nx + i] = y;
      }
    }
    for (let k = 0; k < n; k++) if (this.h[k] < -500) this.walk[k] = 0;
    // rasterize obstacles
    for (const c of collision.colliders) {
      if (c.navIgnore || !c.enabled || c.door) continue;
      const r = c.rad + CLEARANCE;
      const [i0, j0] = this.cellOf(c.cx - r, c.cz - r), [i1, j1] = this.cellOf(c.cx + r, c.cz + r);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * this.nx + i; if (!this.walk[k]) continue;
        const fy = this.h[k];
        if (c.maxY <= fy + 0.4 || c.minY >= fy + 2.1) continue;
        const x = MAP.minX + (i + 0.5) * this.cs, z = MAP.minZ + (j + 0.5) * this.cs;
        let d;
        if (c.type === 'cyl') d = Math.hypot(x - c.cx, z - c.cz) - c.r;
        else {
          const dx = x - c.cx, dz = z - c.cz;
          const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
          const qx = Math.max(Math.abs(lx) - c.hx, 0), qz = Math.max(Math.abs(lz) - c.hz, 0);
          d = Math.hypot(qx, qz);
        }
        if (d < CLEARANCE) this.walk[k] = 0;
      }
    }
    this.g = new Float32Array(n); this.came = new Int32Array(n); this.seen = new Uint32Array(n); this.closed = new Uint32Array(n);
    this.gen = 0; this.heap = new Int32Array(n); this.heapF = new Float32Array(n);
  }

  cellOf(x, z) {
    const i = Math.max(0, Math.min(this.nx - 1, Math.floor((x - MAP.minX) / this.cs)));
    const j = Math.max(0, Math.min(this.nz - 1, Math.floor((z - MAP.minZ) / this.cs)));
    return [i, j];
  }
  center(i, j) { return [MAP.minX + (i + 0.5) * this.cs, this.h[j * this.nx + i], MAP.minZ + (j + 0.5) * this.cs]; }
  ok(k) { return this.walk[k] === 1 && this.block[k] === 0; }
  isWalkable(x, z) { const [i, j] = this.cellOf(x, z); return this.ok(j * this.nx + i); }
  heightAt(x, z) { const [i, j] = this.cellOf(x, z); return this.h[j * this.nx + i]; }

  // Mark a rectangle (door) as blocked/unblocked.
  setBlockedRect(minX, maxX, minZ, maxZ, on) {
    const [i0, j0] = this.cellOf(minX, minZ), [i1, j1] = this.cellOf(maxX, maxZ);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) this.block[j * this.nx + i] = on ? 1 : 0;
  }

  // nearest walkable cell centre as a world point [x, y, z], or null
  nearestWalkablePoint(x, z, maxR = 8, nearY = null) {
    const k = this.nearestWalkable(x, z, maxR, nearY);
    return k < 0 ? null : this.center(k % this.nx, (k / this.nx) | 0);
  }
  // nearest walkable cell index (or -1)
  nearestWalkable(x, z, maxR = 8, nearY = null) {
    const [ci, cj] = this.cellOf(x, z);
    let best = -1, bd = Infinity;
    for (let r = 0; r <= maxR; r++) {
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) continue;
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue;
        const k = j * this.nx + i; if (!this.ok(k)) continue;
        if (nearY !== null && Math.abs(this.h[k] - nearY) > 2.5) continue;
        const d = (i - ci) ** 2 + (j - cj) ** 2;
        if (d < bd) { bd = d; best = k; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  _push(k, f) {
    let n = this.heapN++; this.heap[n] = k; this.heapF[n] = f;
    while (n > 0) {
      const p = (n - 1) >> 1; if (this.heapF[p] <= this.heapF[n]) break;
      const tk = this.heap[p], tf = this.heapF[p]; this.heap[p] = this.heap[n]; this.heapF[p] = this.heapF[n]; this.heap[n] = tk; this.heapF[n] = tf; n = p;
    }
  }
  _pop() {
    const top = this.heap[0]; const last = --this.heapN;
    if (last > 0) {
      this.heap[0] = this.heap[last]; this.heapF[0] = this.heapF[last];
      let n = 0;
      for (;;) {
        const l = n * 2 + 1, r = l + 1; let m = n;
        if (l < last && this.heapF[l] < this.heapF[m]) m = l;
        if (r < last && this.heapF[r] < this.heapF[m]) m = r;
        if (m === n) break;
        const tk = this.heap[m], tf = this.heapF[m]; this.heap[m] = this.heap[n]; this.heapF[m] = this.heapF[n]; this.heap[n] = tk; this.heapF[n] = tf; n = m;
      }
    }
    return top;
  }

  // Returns array of [x,y,z] waypoints or null.
  findPath(from, to, maxExpand = 90000) {
    const s = this.nearestWalkable(from[0], from[2], 6, from[1]);
    const g = this.nearestWalkable(to[0], to[2], 8, to[1]);
    if (s < 0 || g < 0) return null;
    this.gen++; const gen = this.gen;
    const nx = this.nx;
    const gi = g % nx, gj = (g / nx) | 0;
    const hfn = (k) => { const dx = Math.abs((k % nx) - gi), dz = Math.abs(((k / nx) | 0) - gj); return (dx + dz + (1.4142 - 2) * Math.min(dx, dz)); };
    this.heapN = 0;
    this.g[s] = 0; this.seen[s] = gen; this.came[s] = -1; this._push(s, hfn(s));
    const dirs = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
    let expanded = 0, found = false, bestK = s, bestH = hfn(s);
    while (this.heapN > 0) {
      const k = this._pop();
      if (this.closed[k] === gen) continue;
      this.closed[k] = gen;
      if (k === g) { found = true; break; }
      if (++expanded > maxExpand) break;
      const hk = hfn(k); if (hk < bestH) { bestH = hk; bestK = k; }
      const ci = k % nx, cj = (k / nx) | 0; const hh = this.h[k];
      for (const [di, dj, cost] of dirs) {
        const i = ci + di, j = cj + dj;
        if (i < 0 || j < 0 || i >= nx || j >= this.nz) continue;
        const q = j * nx + i;
        if (!this.ok(q) || this.closed[q] === gen) continue;
        if (Math.abs(this.h[q] - hh) > STEP * (cost > 1 ? 1.4 : 1)) continue;
        if (cost > 1 && (!this.ok(cj * nx + i) || !this.ok(j * nx + ci))) continue; // no corner cutting
        const ng = this.g[k] + cost;
        if (this.seen[q] !== gen || ng < this.g[q]) {
          this.seen[q] = gen; this.g[q] = ng; this.came[q] = k; this._push(q, ng + hfn(q) * 1.05);
        }
      }
    }
    const end = found ? g : bestK;
    if (!found && end === s) return null;
    const cells = [];
    for (let k = end; k !== -1; k = this.came[k]) cells.push(k);
    cells.reverse();
    const smooth = this._smooth(cells);
    const pts = smooth.map((k) => this.center(k % nx, (k / nx) | 0));
    pts.partial = !found;
    return pts;
  }

  // walkable straight line between cells (supercover sampling) honouring step limits
  lineClear(a, b) {
    const nx = this.nx;
    const ai = a % nx, aj = (a / nx) | 0, bi = b % nx, bj = (b / nx) | 0;
    const steps = Math.max(Math.abs(bi - ai), Math.abs(bj - aj)) * 2;
    let prevH = this.h[a];
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const fi = ai + (bi - ai) * t, fj = aj + (bj - aj) * t;
      for (const [oi, oj] of [[0, 0], [0.35, 0.35], [-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35]]) {
        const k = Math.round(fj + oj) * nx + Math.round(fi + oi);
        if (!this.ok(k)) return false;
      }
      const k = Math.round(fj) * nx + Math.round(fi);
      if (Math.abs(this.h[k] - prevH) > STEP) return false;
      prevH = this.h[k];
    }
    return true;
  }
  _smooth(cells) {
    if (cells.length <= 2) return cells;
    const out = [cells[0]]; let i = 0;
    while (i < cells.length - 1) {
      let j = Math.min(cells.length - 1, i + 60);
      while (j > i + 1 && !this.lineClear(cells[i], cells[j])) j--;
      out.push(cells[j]); i = j;
    }
    return out;
  }

  // random walkable point within radius of (x,z), reachable-ish (same floor band)
  randomPointNear(x, z, r, rng = Math.random, y = null) {
    for (let tries = 0; tries < 30; tries++) {
      const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * r;
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      const [i, j] = this.cellOf(px, pz); const k = j * this.nx + i;
      if (!this.ok(k)) continue;
      if (y !== null && Math.abs(this.h[k] - y) > 3) continue;
      return this.center(i, j);
    }
    return null;
  }
}
