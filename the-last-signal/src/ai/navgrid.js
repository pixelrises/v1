// Multi-layer grid navigation with A*. Layer 0 = surface (1 m cells), layer 1 = underground.
// Layers are joined by explicit links (the stairwell). Ladders are deliberately NOT links:
// the creature cannot climb, and the player can rely on it.
export class NavGrid {
  constructor() { this.layers = []; this.total = 0; this.links = new Map(); }
  addLayer(x0, z0, w, h, cell = 1) {
    const L = { x0, z0, w, h, cell, offset: this.total, cells: new Uint8Array(w * h), id: this.layers.length };
    this.layers.push(L); this.total += w * h; this._alloc(); return L;
  }
  _alloc() { this.g = new Float32Array(this.total); this.f = new Float32Array(this.total); this.came = new Int32Array(this.total); this.mark = new Uint32Array(this.total); this.run = 0; }
  cellOf(layer, x, z) { const L = this.layers[layer]; return [Math.floor((x - L.x0) / L.cell), Math.floor((z - L.z0) / L.cell)]; }
  walkable(layer, ix, iz) { const L = this.layers[layer]; return ix >= 0 && iz >= 0 && ix < L.w && iz < L.h && L.cells[iz * L.w + ix] === 1; }
  walkableAt(layer, x, z) { const [ix, iz] = this.cellOf(layer, x, z); return this.walkable(layer, ix, iz); }
  node(layer, ix, iz) { const L = this.layers[layer]; return L.offset + iz * L.w + ix; }
  decode(n) {
    let L = this.layers[0]; for (const l of this.layers) if (n >= l.offset) L = l;
    const k = n - L.offset, ix = k % L.w, iz = (k - ix) / L.w;
    return { layer: L.id, ix, iz, x: L.x0 + (ix + 0.5) * L.cell, z: L.z0 + (iz + 0.5) * L.cell };
  }
  setRect(layer, x0, z0, x1, z1, walk) {
    const L = this.layers[layer];
    for (let iz = Math.max(0, Math.floor((z0 - L.z0) / L.cell)); iz <= Math.min(L.h - 1, Math.floor((z1 - L.z0) / L.cell)); iz++)
      for (let ix = Math.max(0, Math.floor((x0 - L.x0) / L.cell)); ix <= Math.min(L.w - 1, Math.floor((x1 - L.x0) / L.cell)); ix++) L.cells[iz * L.w + ix] = walk ? 1 : 0;
  }
  addLink(la, xa, za, lb, xb, zb, cost) {
    const a = this.node(la, ...this.cellOf(la, xa, za)), b = this.node(lb, ...this.cellOf(lb, xb, zb));
    for (const [p, q] of [[a, b], [b, a]]) { if (!this.links.has(p)) this.links.set(p, []); this.links.get(p).push({ to: q, cost }); }
    this.linkList = (this.linkList || []).concat([{ la, xa, za, lb, xb, zb }, { la: lb, xa: xb, za: zb, lb: la, xb: xa, zb: za }]);
  }
  nearest(layer, x, z, maxR = 14) {
    const [cx, cz] = this.cellOf(layer, x, z);
    if (this.walkable(layer, cx, cz)) return [cx, cz];
    for (let r = 1; r <= maxR; r++) {
      let best = null, bd = 1e9;
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r || !this.walkable(layer, cx + dx, cz + dz)) continue;
        const d = dx * dx + dz * dz; if (d < bd) { bd = d; best = [cx + dx, cz + dz]; }
      }
      if (best) return best;
    }
    return null;
  }
  // straight-line walkability on one layer (used for path smoothing)
  lineClear(layer, ax, az, bx, bz) {
    const L = this.layers[layer], d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / (L.cell * 0.4));
    for (let i = 0; i <= n; i++) {
      const t = n ? i / n : 0, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      for (const [ox, oz] of [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) if (!this.walkableAt(layer, x + ox, z + oz)) return false;
    }
    return true;
  }
  findPath(from, to, maxExpand = 320000) {
    const s = this.nearest(from.layer, from.x, from.z), e = this.nearest(to.layer, to.x, to.z);
    if (!s || !e) return null;
    const start = this.node(from.layer, s[0], s[1]), goal = this.node(to.layer, e[0], e[1]);
    const { g, f, came, mark } = this; const run = (this.run += 2), OPEN = run, CLOSED = run + 1;
    const gp = this.decode(goal);
    const heur = (n) => {
      const p = this.decode(n);
      if (p.layer === gp.layer) { const dx = Math.abs(p.x - gp.x), dz = Math.abs(p.z - gp.z); return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz); }
      let m = 1e9; for (const l of this.linkList || []) if (l.la === p.layer) m = Math.min(m, Math.hypot(p.x - l.xa, p.z - l.za)); return m === 1e9 ? 0 : m;
    };
    const heap = []; // binary heap of node ids ordered by f
    const push = (n) => { heap.push(n); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (f[heap[p]] <= f[heap[i]]) break; const t = heap[p]; heap[p] = heap[i]; heap[i] = t; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let l = i * 2 + 1, r = l + 1, m = i; if (l < heap.length && f[heap[l]] < f[heap[m]]) m = l; if (r < heap.length && f[heap[r]] < f[heap[m]]) m = r; if (m === i) break; const t = heap[m]; heap[m] = heap[i]; heap[i] = t; i = m; } } return top; };
    g[start] = 0; f[start] = heur(start); came[start] = -1; mark[start] = OPEN; push(start);
    let expanded = 0, found = false;
    while (heap.length) {
      const cur = pop(); if (mark[cur] === CLOSED) continue; mark[cur] = CLOSED;
      if (cur === goal) { found = true; break; }
      if (++expanded > maxExpand) break;
      const p = this.decode(cur), L = this.layers[p.layer];
      const relax = (n, cost) => { const ng = g[cur] + cost; if (mark[n] === CLOSED) return; if (mark[n] !== OPEN || ng < g[n]) { g[n] = ng; f[n] = ng + heur(n); came[n] = cur; mark[n] = OPEN; push(n); } };
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue; const nx = p.ix + dx, nz = p.iz + dz;
        if (!this.walkable(p.layer, nx, nz)) continue;
        if (dx && dz && (!this.walkable(p.layer, p.ix + dx, p.iz) || !this.walkable(p.layer, p.ix, p.iz + dz))) continue;
        relax(L.offset + nz * L.w + nx, dx && dz ? 1.4142 : 1);
      }
      const lk = this.links.get(cur); if (lk) for (const l of lk) relax(l.to, l.cost);
    }
    if (!found) return null;
    const raw = []; for (let n = goal; n !== -1; n = came[n]) raw.push(this.decode(n)); raw.reverse();
    // string-pull within each layer
    const out = [raw[0]]; let a = 0;
    while (a < raw.length - 1) {
      let b = a + 1;
      for (let j = Math.min(raw.length - 1, a + 70); j > a + 1; j--) { if (raw[j].layer === raw[a].layer && this._sameRun(raw, a, j) && this.lineClear(raw[a].layer, raw[a].x, raw[a].z, raw[j].x, raw[j].z)) { b = j; break; } }
      out.push(raw[b]); a = b;
    }
    return out.map((p) => ({ x: p.x, z: p.z, layer: p.layer }));
  }
  _sameRun(raw, a, b) { for (let i = a; i <= b; i++) if (raw[i].layer !== raw[a].layer) return false; return true; }
  randomNear(layer, x, z, rMin, rMax, rnd, tries = 30) {
    for (let i = 0; i < tries; i++) {
      const a = rnd() * Math.PI * 2, d = rMin + rnd() * (rMax - rMin), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (this.walkableAt(layer, px, pz)) return { x: px, z: pz, layer };
    }
    return null;
  }
}

// Build the two layers from the collision world. Cells are 0.5 m with a 0.24 m clearance test:
// fine enough that every 1 m doorway yields a walkable column whatever its alignment, while any
// wall (even one lying exactly on a cell border) still blocks at least one full row.
export const NAV_CELL = 0.5, NAV_CLEAR = 0.24;
export function buildNav(coll, terrainHeight, under, stair) {
  const nav = new NavGrid(), c = NAV_CELL;
  const S = nav.addLayer(-160, -160, Math.round(320 / c), Math.round(320 / c), c);
  for (let iz = 0; iz < S.h; iz++) for (let ix = 0; ix < S.w; ix++) {
    const x = S.x0 + (ix + 0.5) * c, z = S.z0 + (iz + 0.5) * c;
    let y;
    if (x > -50 && x < 50 && z > -66 && z < 24) { // the compound: floors, stairwell hole, platforms
      y = coll.groundAt(x, z, 1.0).y; if (y < -0.3 || y > 5) continue;
    } else y = terrainHeight(x, z);
    S.cells[iz * S.w + ix] = coll.blocked(x, z, NAV_CLEAR, y + 0.4, y + 1.8, 'door') ? 0 : 1;
  }
  const U = nav.addLayer(under.x0, under.z0, Math.round(under.w / c), Math.round(under.h / c), c);
  for (let iz = 0; iz < U.h; iz++) for (let ix = 0; ix < U.w; ix++) {
    const x = U.x0 + (ix + 0.5) * c, z = U.z0 + (iz + 0.5) * c;
    if (!under.open[Math.floor(z - under.z0) * under.w + Math.floor(x - under.x0)]) continue;
    U.cells[iz * U.w + ix] = coll.blocked(x, z, NAV_CLEAR, under.y + 0.4, under.y + 1.8, 'door') ? 0 : 1;
  }
  nav.addLink(0, stair.top[0], stair.top[1], 1, stair.bot[0], stair.bot[1], 10);
  nav.setRect(0, stair.top[0] - 0.3, stair.top[1] - 0.3, stair.top[0] + 0.3, stair.top[1] + 0.3, true);
  nav.setRect(1, stair.bot[0] - 0.3, stair.bot[1] - 0.3, stair.bot[0] + 0.3, stair.bot[1] + 0.3, true);
  return nav;
}
