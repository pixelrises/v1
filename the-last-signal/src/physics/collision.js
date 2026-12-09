// 2.5D collision world: vertical-extent circles and oriented boxes in a spatial hash,
// plus "floors" (terrain heightfield + flat/ramped platforms) for multi-level ground queries.
export class CollisionWorld {
  constructor(cell = 4) {
    this.cell = cell; this.grid = new Map(); this.colliders = []; this.floors = [];
    this.terrain = null; this.holes = []; this.stamp = 0;
  }
  _key(ix, iz) { return ix * 73856093 ^ iz * 19349663; }
  _insert(c, x0, z0, x1, z1) {
    const s = this.cell;
    for (let ix = Math.floor(x0 / s); ix <= Math.floor(x1 / s); ix++) for (let iz = Math.floor(z0 / s); iz <= Math.floor(z1 / s); iz++) {
      const k = this._key(ix, iz); let b = this.grid.get(k); if (!b) this.grid.set(k, (b = [])); b.push(c);
    }
    c._s = 0; c.enabled = true; this.colliders.push(c); return c;
  }
  addCircle(x, z, r, y0 = -100, y1 = 100, tag = '') { return this._insert({ type: 0, x, z, r, y0, y1, tag }, x - r, z - r, x + r, z + r); }
  addBox(x, z, hx, hz, rot = 0, y0 = -100, y1 = 100, tag = '') {
    const c = Math.cos(rot), s = Math.sin(rot), ex = Math.abs(c * hx) + Math.abs(s * hz), ez = Math.abs(s * hx) + Math.abs(c * hz);
    return this._insert({ type: 1, x, z, hx, hz, c, s, y0, y1, tag }, x - ex, z - ez, x + ex, z + ez);
  }
  // axis-aligned wall from corner to corner
  addRect(x0, z0, x1, z1, y0, y1, tag) { return this.addBox((x0 + x1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0) / 2, Math.abs(z1 - z0) / 2, 0, y0, y1, tag); }
  // floor: {x0,x1,z0,z1,y, y2?, axis?('x'|'z'), surface}
  addFloor(f) { this.floors.push(f); return f; }
  setTerrain(heightFn, surfaceFn) { this.terrain = heightFn; this.surfaceFn = surfaceFn; }
  addHole(x0, z0, x1, z1) { this.holes.push([x0, z0, x1, z1]); }
  inHole(x, z) { for (const h of this.holes) if (x > h[0] && x < h[2] && z > h[1] && z < h[3]) return true; return false; }

  // highest walkable surface at or below y + step
  groundAt(x, z, y, step = 0.6) {
    let best = -1000, surf = 'dirt';
    if (this.terrain && !this.inHole(x, z)) { const h = this.terrain(x, z); if (h <= y + step) { best = h; surf = this.surfaceFn ? this.surfaceFn(x, z) : 'dirt'; } }
    for (const f of this.floors) {
      if (x < f.x0 || x > f.x1 || z < f.z0 || z > f.z1) continue;
      let h = f.y;
      if (f.y2 !== undefined) { const t = f.axis === 'x' ? (x - f.x0) / (f.x1 - f.x0) : (z - f.z0) / (f.z1 - f.z0); h = f.y + (f.y2 - f.y) * t; }
      if (h <= y + step && h > best) { best = h; surf = f.surface || 'concrete'; }
    }
    return { y: best, surface: surf };
  }

  _near(x, z, r, out) {
    const s = this.cell; this.stamp++; out.length = 0;
    for (let ix = Math.floor((x - r) / s); ix <= Math.floor((x + r) / s); ix++) for (let iz = Math.floor((z - r) / s); iz <= Math.floor((z + r) / s); iz++) {
      const b = this.grid.get(this._key(ix, iz)); if (!b) continue;
      for (const c of b) if (c._s !== this.stamp) { c._s = this.stamp; if (c.enabled) out.push(c); }
    }
    return out;
  }

  // push a vertical capsule (feet at pos.y, given height) out of colliders. Returns true if touched.
  resolve(pos, r, height, skipTag) {
    let hit = false; const tmp = this._tmp || (this._tmp = []);
    for (let it = 0; it < 3; it++) {
      let any = false; this._near(pos.x, pos.z, r + 0.1, tmp);
      for (const c of tmp) {
        if (c.y0 >= pos.y + height || c.y1 <= pos.y + 0.35) continue;
        if (skipTag && c.tag === skipTag) continue;
        if (c.type === 0) {
          const dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz), m = r + c.r;
          if (d < m) { if (d < 1e-5) { pos.x += m; } else { pos.x += (dx / d) * (m - d); pos.z += (dz / d) * (m - d); } any = true; }
        } else {
          const dx = pos.x - c.x, dz = pos.z - c.z;
          const lx = dx * c.c + dz * c.s, lz = -dx * c.s + dz * c.c;
          const qx = Math.max(-c.hx, Math.min(c.hx, lx)), qz = Math.max(-c.hz, Math.min(c.hz, lz));
          let ox = lx - qx, oz = lz - qz; const d = Math.hypot(ox, oz);
          if (d < r) {
            let px, pz;
            if (d > 1e-5) { px = (ox / d) * (r - d); pz = (oz / d) * (r - d); }
            else { // centre is inside the box: exit through nearest face
              const ex = c.hx - Math.abs(lx), ez = c.hz - Math.abs(lz);
              if (ex < ez) { px = (lx < 0 ? -1 : 1) * (ex + r); pz = 0; } else { px = 0; pz = (lz < 0 ? -1 : 1) * (ez + r); }
            }
            pos.x += px * c.c - pz * c.s; pos.z += px * c.s + pz * c.c; any = true;
          }
        }
      }
      if (!any) break; hit = true;
    }
    return hit;
  }

  // is a disc at (x,z) overlapping any collider that spans [y0,y1]?
  blocked(x, z, r, y0, y1, ignoreTag) {
    const tmp = this._tmp2 || (this._tmp2 = []); this._near(x, z, r + 0.1, tmp);
    for (const c of tmp) {
      if (c.y0 >= y1 || c.y1 <= y0) continue; if (ignoreTag && c.tag === ignoreTag) continue;
      if (c.type === 0) { if (Math.hypot(x - c.x, z - c.z) < r + c.r) return true; }
      else {
        const dx = x - c.x, dz = z - c.z, lx = dx * c.c + dz * c.s, lz = -dx * c.s + dz * c.c;
        const ox = Math.abs(lx) - c.hx, oz = Math.abs(lz) - c.hz;
        if (ox < r && oz < r && (ox <= 0 || oz <= 0 || ox * ox + oz * oz < r * r)) return true;
      }
    }
    return false;
  }

  // segment test (a -> b, 3D heights interpolated). Returns true if nothing blocks.
  lineOfSight(ax, ay, az, bx, by, bz, ignoreTag) {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz); if (len < 1e-4) return true;
    const s = this.cell, steps = Math.ceil(len / (s * 0.5)); this.stamp++; const stamp = this.stamp;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, px = ax + dx * t, pz = az + dz * t;
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
        if (ox && oz) continue;
        const b = this.grid.get(this._key(Math.floor(px / s) + ox, Math.floor(pz / s) + oz)); if (!b) continue;
        for (const c of b) {
          if (c._s === stamp) continue; c._s = stamp; if (!c.enabled || (ignoreTag && c.tag === ignoreTag)) continue;
          let th = -1;
          if (c.type === 0) {
            const fx = ax - c.x, fz = az - c.z, A = dx * dx + dz * dz, B = 2 * (fx * dx + fz * dz), C = fx * fx + fz * fz - c.r * c.r;
            const disc = B * B - 4 * A * C; if (disc < 0) continue;
            const t0 = (-B - Math.sqrt(disc)) / (2 * A), t1 = (-B + Math.sqrt(disc)) / (2 * A);
            if (t1 < 0 || t0 > 1) continue; th = Math.max(t0, 0);
          } else {
            const fx = ax - c.x, fz = az - c.z, lx = fx * c.c + fz * c.s, lz = -fx * c.s + fz * c.c, ldx = dx * c.c + dz * c.s, ldz = -dx * c.s + dz * c.c;
            let t0 = 0, t1 = 1, ok = true;
            for (let k = 0; k < 2; k++) {
              const o = k ? lz : lx, d = k ? ldz : ldx, h = k ? c.hz : c.hx;
              if (Math.abs(d) < 1e-8) { if (Math.abs(o) > h) { ok = false; break; } }
              else { let u0 = (-h - o) / d, u1 = (h - o) / d; if (u0 > u1) { const q = u0; u0 = u1; u1 = q; } if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1; if (t0 > t1) { ok = false; break; } }
            }
            if (!ok) continue; th = t0;
          }
          const yh = ay + (by - ay) * th;
          if (yh > c.y0 && yh < c.y1) return false;
        }
      }
    }
    return true;
  }
}
