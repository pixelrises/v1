// Static/dynamic collision world: yaw-rotated boxes and vertical cylinders in a spatial hash,
// plus the terrain heightfield. Provides character resolution, ground probing and raycasts.

const CELL = 8;

export class CollisionWorld {
  constructor(terrain) {
    this.terrain = terrain;
    this.colliders = [];
    this.grid = new Map();
    this.stamp = 0;
  }

  _key(ix, iz) { return ix * 73856093 ^ iz * 19349663; }
  _insert(c) {
    const x0 = Math.floor((c.cx - c.rad) / CELL), x1 = Math.floor((c.cx + c.rad) / CELL);
    const z0 = Math.floor((c.cz - c.rad) / CELL), z1 = Math.floor((c.cz + c.rad) / CELL);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const k = this._key(i, j); let a = this.grid.get(k); if (!a) this.grid.set(k, (a = [])); a.push(c);
    }
  }

  // Box centered at (cx, cy, cz) with full sizes (w, h, d) rotated by ry about Y.
  addBox(cx, cy, cz, w, h, d, ry = 0, opts = {}) {
    const c = {
      type: 'box', cx, cz, minY: cy - h / 2, maxY: cy + h / 2, hx: w / 2, hz: d / 2,
      cos: Math.cos(ry), sin: Math.sin(ry), ry, rad: Math.hypot(w, d) / 2,
      surface: opts.surface || 'concrete', tag: opts.tag || null, enabled: true,
      navIgnore: !!opts.navIgnore, door: opts.door || null, blocksSight: opts.blocksSight !== false, walkable: opts.walkable !== false,
      _s: 0,
    };
    this.colliders.push(c); this._insert(c); return c;
  }
  addCylinder(x, z, r, y0, y1, opts = {}) {
    const c = { type: 'cyl', cx: x, cz: z, r, rad: r, minY: y0, maxY: y1, surface: opts.surface || 'wood', tag: opts.tag || null, enabled: true, navIgnore: !!opts.navIgnore, blocksSight: opts.blocksSight !== false, walkable: false, _s: 0 };
    this.colliders.push(c); this._insert(c); return c;
  }

  query(x, z, r) {
    this.stamp++;
    const out = [];
    const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL);
    const z0 = Math.floor((z - r) / CELL), z1 = Math.floor((z + r) / CELL);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const a = this.grid.get(this._key(i, j)); if (!a) continue;
      for (const c of a) { if (c._s === this.stamp || !c.enabled) continue; c._s = this.stamp; out.push(c); }
    }
    return out;
  }

  // local coordinates of a point relative to a box
  _local(c, x, z) {
    const dx = x - c.cx, dz = z - c.cz;
    return [dx * c.cos - dz * c.sin, dx * c.sin + dz * c.cos];
  }
  _world(c, lx, lz) {
    return [c.cx + lx * c.cos + lz * c.sin, c.cz - lx * c.sin + lz * c.cos];
  }

  // Push a vertical capsule-ish cylinder (feet y, height h) out of colliders. Mutates p. Returns hit normals.
  resolveCircle(p, radius, height, stepH = 0.45, filter = null) {
    let hit = false;
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (const c of this.query(p.x, p.z, radius + 0.5)) {
        if (filter && !filter(c)) continue;
        if (c.maxY <= p.y + stepH || c.minY >= p.y + height) continue;
        if (c.type === 'cyl') {
          const dx = p.x - c.cx, dz = p.z - c.cz; const d = Math.hypot(dx, dz); const m = radius + c.r;
          if (d < m) { const nx = d > 1e-5 ? dx / d : 1, nz = d > 1e-5 ? dz / d : 0; p.x = c.cx + nx * m; p.z = c.cz + nz * m; moved = hit = true; }
        } else {
          const [lx, lz] = this._local(c, p.x, p.z);
          const qx = Math.max(-c.hx, Math.min(c.hx, lx)), qz = Math.max(-c.hz, Math.min(c.hz, lz));
          let dx = lx - qx, dz = lz - qz; const d = Math.hypot(dx, dz);
          if (d < radius) {
            let nlx, nlz;
            if (d > 1e-5) { nlx = qx + dx / d * radius; nlz = qz + dz / d * radius; }
            else {
              // center inside: exit along the smallest penetration axis
              const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz);
              if (px < pz) { nlx = Math.sign(lx || 1) * (c.hx + radius); nlz = lz; } else { nlx = lx; nlz = Math.sign(lz || 1) * (c.hz + radius); }
            }
            const [wx, wz] = this._world(c, nlx, nlz); p.x = wx; p.z = wz; moved = hit = true;
          }
        }
      }
      if (!moved) break;
    }
    return hit;
  }

  // Highest support surface under (x,z) not higher than y + stepUp. Returns { y, surface }.
  groundAt(x, z, y, stepUp = 0.45, radius = 0.2) {
    let best = -Infinity, surface = 'dirt';
    if (!this.terrain.inHole(x, z)) {
      const th = this.terrain.heightAt(x, z);
      if (th <= y + stepUp) { best = th; surface = 'dirt'; }
    }
    for (const c of this.query(x, z, radius + 0.1)) {
      if (!c.walkable || c.maxY > y + stepUp || c.maxY <= best) continue;
      if (c.type === 'box') {
        const [lx, lz] = this._local(c, x, z);
        if (Math.abs(lx) <= c.hx + radius * 0.5 && Math.abs(lz) <= c.hz + radius * 0.5) { best = c.maxY; surface = c.surface; }
      }
    }
    return { y: best, surface };
  }

  // Lowest ceiling above y at (x,z) (used for crouch/stand checks).
  ceilingAt(x, z, y, radius = 0.3) {
    let best = Infinity;
    for (const c of this.query(x, z, radius + 0.1)) {
      if (c.minY < y + 0.3) continue;
      if (c.type === 'box') {
        const [lx, lz] = this._local(c, x, z);
        if (Math.abs(lx) <= c.hx + radius && Math.abs(lz) <= c.hz + radius && c.minY < best) best = c.minY;
      } else if (Math.hypot(x - c.cx, z - c.cz) < c.r + radius && c.minY < best) best = c.minY;
    }
    return best;
  }

  // Ray vs world. dir must be normalized. Returns { t, point, collider, terrain } or null.
  raycast(o, dir, maxDist, opts = {}) {
    let bestT = maxDist, best = null;
    // broadphase: sample cells along the ray
    const steps = Math.ceil(maxDist / (CELL * 0.5)) + 1;
    this.stamp++; const stamp = this.stamp; const cand = [];
    for (let s = 0; s <= steps; s++) {
      const t = Math.min(maxDist, s * CELL * 0.5);
      const x = o[0] + dir[0] * t, z = o[2] + dir[2] * t;
      const ix = Math.floor(x / CELL), iz = Math.floor(z / CELL);
      for (let i = ix - 1; i <= ix + 1; i++) for (let j = iz - 1; j <= iz + 1; j++) {
        const a = this.grid.get(this._key(i, j)); if (!a) continue;
        for (const c of a) { if (c._s === stamp || !c.enabled) continue; c._s = stamp; cand.push(c); }
      }
    }
    for (const c of cand) {
      if (opts.sight && !c.blocksSight) continue;
      if (opts.filter && !opts.filter(c)) continue;
      let t = null;
      if (c.type === 'box') t = this._rayBox(c, o, dir, bestT);
      else t = this._rayCyl(c, o, dir, bestT);
      if (t !== null && t < bestT) { bestT = t; best = { t, collider: c }; }
    }
    if (!opts.noTerrain) {
      const tt = this._rayTerrain(o, dir, bestT);
      if (tt !== null && tt < bestT) { bestT = tt; best = { t: tt, terrain: true }; }
    }
    if (best) best.point = [o[0] + dir[0] * best.t, o[1] + dir[1] * best.t, o[2] + dir[2] * best.t];
    return best;
  }
  _rayBox(c, o, d, maxT) {
    const [lx, lz] = this._local(c, o[0], o[2]);
    const ldx = d[0] * c.cos - d[2] * c.sin, ldz = d[0] * c.sin + d[2] * c.cos;
    const cy = (c.minY + c.maxY) / 2, hy = (c.maxY - c.minY) / 2;
    const ro = [lx, o[1] - cy, lz], rd = [ldx, d[1], ldz], ext = [c.hx, hy, c.hz];
    let t0 = 0, t1 = maxT;
    for (let k = 0; k < 3; k++) {
      if (Math.abs(rd[k]) < 1e-9) { if (ro[k] < -ext[k] || ro[k] > ext[k]) return null; continue; }
      let a = (-ext[k] - ro[k]) / rd[k], b = (ext[k] - ro[k]) / rd[k];
      if (a > b) { const tmp = a; a = b; b = tmp; }
      if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return null;
    }
    return t0;
  }
  _rayCyl(c, o, d, maxT) {
    const ox = o[0] - c.cx, oz = o[2] - c.cz;
    const a = d[0] * d[0] + d[2] * d[2]; if (a < 1e-9) return null;
    const b = 2 * (ox * d[0] + oz * d[2]), cc = ox * ox + oz * oz - c.r * c.r;
    const disc = b * b - 4 * a * cc; if (disc < 0) return null;
    const t = (-b - Math.sqrt(disc)) / (2 * a);
    if (t < 0 || t > maxT) return cc < 0 ? 0 : null;
    const y = o[1] + d[1] * t; if (y < c.minY || y > c.maxY) return null;
    return t;
  }
  _rayTerrain(o, d, maxT) {
    const step = 0.5; let prevT = 0;
    let prevAbove = o[1] - this.terrain.heightAt(o[0], o[2]);
    if (prevAbove < 0) return null; // started below terrain (underground)
    for (let t = step; t <= maxT; t += step) {
      const x = o[0] + d[0] * t, z = o[2] + d[2] * t, y = o[1] + d[1] * t;
      if (this.terrain.inHole(x, z)) { prevT = t; continue; }
      const above = y - this.terrain.heightAt(x, z);
      if (above < 0) { const f = prevAbove / (prevAbove - above); return prevT + (t - prevT) * f; }
      prevAbove = above; prevT = t;
    }
    return null;
  }

  lineOfSight(a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const l = Math.hypot(dx, dy, dz); if (l < 1e-4) return true;
    const hit = this.raycast(a, [dx / l, dy / l, dz / l], l - 0.05, { sight: true });
    return !hit;
  }
}
