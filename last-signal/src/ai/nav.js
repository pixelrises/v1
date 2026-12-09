// Grille de navigation 1,5 m à deux niveaux (surface / souterrain), construite par propagation depuis un point de départ
// en testant le même moteur de collision que le joueur. A* avec portes verrouillées comme obstacles dynamiques.
const inStairs = (x, z) => x > 21.4 && x < 36.6 && z > -38.2 && z < -33.8;
const inShaft = (x, z) => x > 21.4 && x < 36.6 && z > -37.6 && z < -34.4;
const CELL = 0.75, X0 = -106, Z0 = -126, NX = 312, NZ = 368, N = NX * NZ;
class Heap {
  constructor() { this.a = []; }
  push(k, v) { const a = this.a; a.push([k, v]); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a, top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; }
  get size() { return this.a.length; }
}
export class NavGrid {
  constructor(C) { this.C = C; this.walk = new Uint8Array(2 * N); this.Y = new Float32Array(2 * N); this.doorAt = new Map(); this.doors = []; this.count = 0; }
  static cellOf(x, z) { return [Math.floor((x - X0) / CELL), Math.floor((z - Z0) / CELL)]; }
  center(ix, iz) { return [X0 + (ix + 0.5) * CELL, Z0 + (iz + 0.5) * CELL]; }
  layerOf(y) { return y < -1.1 ? 1 : 0; }
  idx(ix, iz, L) { return L * N + iz * NX + ix; }
  inb(ix, iz) { return ix >= 0 && iz >= 0 && ix < NX && iz < NZ; }
  // test d'une position pour une entité de rayon .42 et haut 2 m ; renvoie la hauteur de sol ou null
  probe(x, z, y) {
    if (x > 21.9 && x < 36.3 && ((z > -34.5 && z < -33.9) || (z > -38.1 && z < -37.5))) return null; // dessus des murs du puits : pas un chemin
    const C = this.C, st = inStairs(x, z), up = st ? 0.78 : 0.62, g = C.ground(x, z, y, up, 0.1);
    if (g < -1e8 || g > y + up + 0.04 || g < y - (st ? 1.5 : 0.8)) return null;
    if (C.blocked(x, z, 0.34, g + 0.62, g + 1.95)) return null;
    return g;
  }
  build(doors, seeds) {
    this.doors = doors; const saved = doors.map((d) => d.collider.on);
    for (const d of doors) d.collider.on = false; // portes considérées ouvertes pour la connectivité
    const stack = [];
    for (const s of seeds) { const [ix, iz] = NavGrid.cellOf(s.x, s.z), y = this.probe(...this.center(ix, iz), s.y) ?? s.y, L = this.layerOf(y), k = this.idx(ix, iz, L); if (!this.walk[k]) { this.walk[k] = 1; this.Y[k] = y; stack.push(k); this.count++; } }
    while (stack.length) {
      const k = stack.pop(), L = k >= N ? 1 : 0, r = k - L * N, iz = (r / NX) | 0, ix = r - iz * NX, y = this.Y[k];
      for (let d = 0; d < 4; d++) {
        const nx = ix + (d === 0) - (d === 1), nz = iz + (d === 2) - (d === 3); if (!this.inb(nx, nz)) continue;
        const [wx, wz] = this.center(nx, nz), g = this.probe(wx, wz, y); if (g === null) continue;
        const nL = this.layerOf(g), nk = this.idx(nx, nz, nL); if (this.walk[nk]) continue;
        this.walk[nk] = 1; this.Y[nk] = g; stack.push(nk); this.count++;
      }
    }
    // cellules de porte
    for (const d of doors) {
      const x0 = d.collider.x0 - 0.7, x1 = d.collider.x1 + 0.7, z0 = d.collider.z0 - 0.7, z1 = d.collider.z1 + 0.7;
      const a = NavGrid.cellOf(x0, z0), b = NavGrid.cellOf(x1, z1);
      for (let iz = a[1]; iz <= b[1]; iz++) for (let ix = a[0]; ix <= b[0]; ix++) for (let L = 0; L < 2; L++) { const k = this.idx(ix, iz, L); if (this.walk[k]) this.doorAt.set(k, d); }
    }
    doors.forEach((d, i) => { d.collider.on = saved[i]; });
    return this.count;
  }
  passable(k) { const d = this.doorAt.get(k); return !d || (!d.noCreature && !d.locked); }
  find(x, z, y, maxR = 12) { // cellule praticable la plus proche
    const L0 = this.layerOf(y); const [cx, cz] = NavGrid.cellOf(x, z);
    for (let r = 0; r <= maxR; r++) {
      let best = -1, bd = 1e9;
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue; const ix = cx + dx, iz = cz + dz; if (!this.inb(ix, iz)) continue;
        for (let L = 0; L < 2; L++) { const k = this.idx(ix, iz, L); if (!this.walk[k] || !this.passable(k)) continue; const dy = Math.abs(this.Y[k] - y); if (L !== L0 && dy > 2.5) continue; const [wx, wz] = this.center(ix, iz), d = (wx - x) ** 2 + (wz - z) ** 2 + dy * dy * 4; if (d < bd) { bd = d; best = k; } }
      }
      if (best >= 0) return best;
    }
    return -1;
  }
  pos(k) { const L = k >= N ? 1 : 0, r = k - L * N, iz = (r / NX) | 0, ix = r - iz * NX, [x, z] = this.center(ix, iz); return { x, z, y: this.Y[k] }; }
  // A* : renvoie une liste de points {x,y,z} (vide si inaccessible)
  path(sx, sy, sz, gx, gy, gz, budget = 60000) {
    const s = this.find(sx, sz, sy, 4), g = this.find(gx, gz, gy, 14); if (s < 0 || g < 0) return [];
    if (s === g) return [this.pos(g)];
    const gp = this.pos(g), open = new Heap(), came = new Map(), cost = new Map([[s, 0]]); open.push(0, s); let best = s, bestH = 1e9, n = 0;
    while (open.size && n++ < budget) {
      const [, k] = open.pop(); if (k === g) { best = g; break; }
      const L = k >= N ? 1 : 0, r = k - L * N, iz = (r / NX) | 0, ix = r - iz * NX, y = this.Y[k], c0 = cost.get(k);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue; const nx = ix + dx, nz = iz + dz; if (!this.inb(nx, nz)) continue;
        let nk = -1; for (let nL = 0; nL < 2; nL++) { const kk = this.idx(nx, nz, nL); if (this.walk[kk] && Math.abs(this.Y[kk] - y) <= (inShaft(...this.center(nx, nz)) && inShaft(...this.center(ix, iz)) ? 1.4 : 0.7)) { nk = kk; break; } }
        if (nk < 0 || !this.passable(nk)) continue;
        if (dx && dz) { // diagonale : les deux voisins orthogonaux doivent être praticables
          const a = this.walk[this.idx(nx, iz, L)] || this.walk[this.idx(nx, iz, 1 - L)], b = this.walk[this.idx(ix, nz, L)] || this.walk[this.idx(ix, nz, 1 - L)]; if (!a || !b) continue;
        }
        const nc = c0 + (dx && dz ? 1.414 : 1) + (this.doorAt.has(nk) ? 2 : 0) + Math.abs(this.Y[nk] - y) * 0.5;
        if (nc < (cost.get(nk) ?? 1e9)) {
          cost.set(nk, nc); came.set(nk, k); const p = this.pos(nk), h = Math.hypot(p.x - gp.x, p.z - gp.z) / CELL * 1.0;
          if (h < bestH) { bestH = h; best = nk; } open.push(nc + h * 1.5, nk);
        }
      }
    }
    const out = []; for (let k = best; k !== undefined; k = came.get(k)) out.push(this.pos(k)); return out.reverse();
  }
  randomNear(x, z, y, r, rnd) { // point praticable aléatoire (même niveau) dans un rayon
    for (let i = 0; i < 24; i++) {
      const a = rnd() * 6.283, d = Math.sqrt(rnd()) * r, k = this.find(x + Math.cos(a) * d, z + Math.sin(a) * d, y, 2);
      if (k >= 0 && Math.abs(this.Y[k] - y) < 2.5) return this.pos(k);
    }
    return null;
  }
  randomIn(rect, y, rnd) { for (let i = 0; i < 40; i++) { const k = this.find(rect.x0 + rnd() * (rect.x1 - rect.x0), rect.z0 + rnd() * (rect.z1 - rect.z0), y, 1); if (k >= 0 && Math.abs(this.Y[k] - y) < 2.5) return this.pos(k); } return null; }
}
