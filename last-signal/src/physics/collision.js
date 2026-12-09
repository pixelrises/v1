// Monde de collision : boîtes AABB + cylindres verticaux, grille spatiale, sol (terrain + dalles), rayons.
export class Collision {
  constructor(cell = 6) {
    this.cell = cell; this.boxes = []; this.cyls = []; this.grid = new Map(); this.stamp = 0;
    this.terrain = { h: () => 0, hole: () => false };
    this._tmp = [];
  }
  _key(ix, iz) { return (ix + 2048) * 4096 + (iz + 2048); }
  _insert(o, x0, z0, x1, z1) {
    const c = this.cell, ix0 = Math.floor(x0 / c), ix1 = Math.floor(x1 / c), iz0 = Math.floor(z0 / c), iz1 = Math.floor(z1 / c);
    for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) { const k = this._key(ix, iz); let a = this.grid.get(k); if (!a) { a = []; this.grid.set(k, a); } a.push(o); }
  }
  addBox(x0, y0, z0, x1, y1, z1, tag = null, o = {}) {
    const b = { t: 0, x0, y0, z0, x1, y1, z1, on: true, tag, floor: o.floor !== false, st: 0, id: this.boxes.length };
    this.boxes.push(b); this._insert(b, x0, z0, x1, z1); return b;
  }
  addCyl(x, z, r, y0, y1, tag = null) {
    const c = { t: 1, x, z, r, y0, y1, on: true, tag, st: 0, floor: false };
    this.cyls.push(c); this._insert(c, x - r, z - r, x + r, z + r); return c;
  }
  // obstacles actifs dont l'emprise XZ touche le rectangle
  query(x0, z0, x1, z1, out = this._tmp) {
    out.length = 0; const c = this.cell, st = ++this.stamp;
    const ix0 = Math.floor(x0 / c), ix1 = Math.floor(x1 / c), iz0 = Math.floor(z0 / c), iz1 = Math.floor(z1 / c);
    for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
      const a = this.grid.get(this._key(ix, iz)); if (!a) continue;
      for (let i = 0; i < a.length; i++) { const o = a[i]; if (o.st === st || !o.on) continue; o.st = st; out.push(o); }
    }
    return out;
  }
  // hauteur du sol sous (x,z) pour une entité dont les pieds sont à y (marche max = step)
  ground(x, z, y, step = 0.45, r = 0.2) {
    let g = -1e9; const T = this.terrain;
    if (!T.hole(x, z)) { const th = T.h(x, z); if (th <= y + step + 1.2 && th >= y - 400) { if (y >= th - 1.2) g = th; } }
    const q = this.query(x - r, z - r, x + r, z + r);
    for (let i = 0; i < q.length; i++) {
      const o = q[i]; if (o.t !== 0 || !o.floor) continue;
      if (x + r < o.x0 || x - r > o.x1 || z + r < o.z0 || z - r > o.z1) continue;
      if (o.y1 <= y + step && o.y1 > g) g = o.y1;
    }
    return g;
  }
  // un obstacle gêne-t-il le cylindre (x,z,r) sur [y0,y1] ?
  blocked(x, z, r, y0, y1) {
    const q = this.query(x - r, z - r, x + r, z + r);
    for (let i = 0; i < q.length; i++) {
      const o = q[i]; if (o.y1 <= y0 || o.y0 >= y1) continue;
      if (o.t === 0) { const cx = Math.max(o.x0, Math.min(x, o.x1)), cz = Math.max(o.z0, Math.min(z, o.z1)); if ((x - cx) ** 2 + (z - cz) ** 2 < r * r) return true; }
      else if ((x - o.x) ** 2 + (z - o.z) ** 2 < (r + o.r) ** 2) return true;
    }
    return false;
  }
  // repousse l'entité hors des obstacles ; renvoie true si contact
  _resolve(e, yLo, yHi) {
    let hit = false; const r = e.r;
    for (let pass = 0; pass < 2; pass++) {
      const q = this.query(e.x - r, e.z - r, e.x + r, e.z + r);
      for (let i = 0; i < q.length; i++) {
        const o = q[i]; if (o.y1 <= yLo || o.y0 >= yHi) continue;
        if (o.t === 0) {
          const cx = Math.max(o.x0, Math.min(e.x, o.x1)), cz = Math.max(o.z0, Math.min(e.z, o.z1));
          let dx = e.x - cx, dz = e.z - cz; const d2 = dx * dx + dz * dz;
          if (d2 >= r * r) continue; hit = true;
          if (d2 > 1e-8) { const d = Math.sqrt(d2), p = (r - d) / d; e.x += dx * p; e.z += dz * p; }
          else { // centre dans la boîte : sortie par le bord le plus proche
            const l = e.x - o.x0, rr = o.x1 - e.x, t = e.z - o.z0, b = o.z1 - e.z, m = Math.min(l, rr, t, b);
            if (m === l) e.x = o.x0 - r; else if (m === rr) e.x = o.x1 + r; else if (m === t) e.z = o.z0 - r; else e.z = o.z1 + r;
          }
        } else {
          const dx = e.x - o.x, dz = e.z - o.z, rr = r + o.r, d2 = dx * dx + dz * dz; if (d2 >= rr * rr) continue; hit = true;
          const d = Math.sqrt(d2) || 1e-4, p = (rr - d) / d; e.x += dx * p; e.z += dz * p;
        }
      }
    }
    return hit;
  }
  // déplacement horizontal avec glissement + gestion du sol/gravité. e : {x,y,z,r,h,vy,step,ground}
  move(e, dx, dz, dt) {
    const step = e.step ?? 0.45; let hit = false;
    for (let axis = 0; axis < 2; axis++) {
      const ox = e.x, oz = e.z;
      if (axis === 0) e.x += dx; else e.z += dz;
      if (this._resolve(e, e.y + step, e.y + e.h)) hit = true;
      // pente trop raide / mur de terrain
      const g = this.ground(e.x, e.z, e.y, step, 0.05);
      const th = this.terrain.h(e.x, e.z);
      if (!this.terrain.hole(e.x, e.z) && e.y >= th - 1.2 && th > e.y + step + 0.001) { e.x = ox; e.z = oz; hit = true; continue; }
      if (g < e.y - 3 && g < -1e8) { /* vide : on laisse tomber */ }
    }
    // verticale
    const g = this.ground(e.x, e.z, e.y, step, 0.05);
    if (g > -1e8) {
      if (e.y - g > 0.3) { e.vy = (e.vy || 0) - 18 * dt; e.y += e.vy * dt; if (e.y <= g) { e.y = g; e.vy = 0; e.grounded = true; } else e.grounded = false; }
      else { e.y = g; e.vy = 0; e.grounded = true; }
    } else { e.vy = (e.vy || 0) - 18 * dt; e.y += e.vy * dt; e.grounded = false; if (e.y < -60) { e.y = this.terrain.h(e.x, e.z); e.vy = 0; } }
    return hit;
  }
  // rayon contre obstacles actifs → plus petite distance t (ou Infinity)
  raycast(ox, oy, oz, dx, dy, dz, maxT = 50, ignore = null) {
    const ex = ox + dx * maxT, ez = oz + dz * maxT;
    const q = this.query(Math.min(ox, ex) - 0.1, Math.min(oz, ez) - 0.1, Math.max(ox, ex) + 0.1, Math.max(oz, ez) + 0.1, []);
    let best = Infinity;
    for (let i = 0; i < q.length; i++) {
      const o = q[i]; if (ignore && ignore(o)) continue;
      if (o.t === 0) {
        let t0 = 0, t1 = maxT;
        const sl = (p, d, lo, hi) => { if (Math.abs(d) < 1e-9) return p >= lo && p <= hi; let a = (lo - p) / d, b = (hi - p) / d; if (a > b) { const t = a; a = b; b = t; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); return t0 <= t1; };
        if (sl(ox, dx, o.x0, o.x1) && sl(oy, dy, o.y0, o.y1) && sl(oz, dz, o.z0, o.z1) && t0 < best) best = t0;
      } else {
        // cylindre vertical : intersection cercle XZ puis test hauteur
        const fx = ox - o.x, fz = oz - o.z, a = dx * dx + dz * dz; if (a < 1e-9) continue;
        const b = 2 * (fx * dx + fz * dz), c = fx * fx + fz * fz - o.r * o.r, disc = b * b - 4 * a * c; if (disc < 0) continue;
        const t = (-b - Math.sqrt(disc)) / (2 * a); if (t < 0 || t > maxT) continue; const y = oy + dy * t; if (y < o.y0 || y > o.y1) continue; if (t < best) best = t;
      }
    }
    return best;
  }
  // nombre d'obstacles entre deux points (occultation sonore) — chaque boîte compte une fois
  countBlockers(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz); if (L < 0.01) return 0;
    const ux = dx / L, uy = dy / L, uz = dz / L; let n = 0;
    const q = this.query(Math.min(ax, bx) - 0.1, Math.min(az, bz) - 0.1, Math.max(ax, bx) + 0.1, Math.max(az, bz) + 0.1, []);
    for (const o of q) {
      if (o.t !== 0 || o.noSound) continue; let t0 = 0, t1 = L;
      const sl = (p, d, lo, hi) => { if (Math.abs(d) < 1e-9) return p >= lo && p <= hi; let a = (lo - p) / d, b = (hi - p) / d; if (a > b) { const t = a; a = b; b = t; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); return t0 <= t1; };
      if (sl(ax, ux, o.x0, o.x1) && sl(ay, uy, o.y0, o.y1) && sl(az, uz, o.z0, o.z1)) n++;
    }
    return n;
  }
}
