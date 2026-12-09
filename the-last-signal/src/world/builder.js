// WorldBuilder: accumulates static geometry into spatial chunks (frustum-culled, few draw calls),
// registers colliders, navigation floors, lights, glows, anchors and dynamic-object specs.
import { Geo, M, box, T, UVMODE } from '../render/geometry.js';
import { mat4 } from '../core/math.js';
import { fbm } from '../core/noise.js';
import { MAP, ROAD_INFO, ROAD_WIDTH, COMPOUND, inRect, closestOnPolyline, TRAIL_INFO } from './layout.js';
import { highMask } from './terrain.js';

export const CHUNK = 32;
export const UNDERGROUND_Y = -3.2; // geometry below this belongs to the underground layer

export class WorldBuilder {
  constructor(terrain, collision) {
    this.terrain = terrain; this.col = collision;
    this.chunks = new Map();
    this.navFloors = []; this.lights = []; this.glows = []; this.anchors = {};
    this.doors = []; this.groups = {}; this.sounds = []; this.hidingSpots = []; this.zones = [];
  }
  // layer 0 = surface, 1 = underground (lets the renderer skip a whole level that cannot be seen)
  _chunk(x, z, y = 0) {
    const ix = Math.floor((x - MAP.minX) / CHUNK), iz = Math.floor((z - MAP.minZ) / CHUNK);
    const layer = this.forceLayer ?? (y < UNDERGROUND_Y ? 1 : 0);
    const k = ix + ',' + iz + ',' + layer;
    let c = this.chunks.get(k);
    if (!c) { c = { opaque: new Geo(), cutout: new Geo(), min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], layer }; this.chunks.set(k, c); }
    return c;
  }
  _grow(c, g, from) {
    for (let i = from * 3; i < g.pos.length; i += 3) for (let k = 0; k < 3; k++) {
      const v = g.pos[i + k]; if (v < c.min[k]) c.min[k] = v; if (v > c.max[k]) c.max[k] = v;
    }
  }
  // Add a prop part {o, c} with matrix m. Chunk chosen by the transformed origin.
  add(p, m) {
    const x = m[12], z = m[14]; const c = this._chunk(x, z, m[13]);
    if (p.o && p.o.idx.length) { const n = c.opaque.vertexCount; c.opaque.append(p.o, m); this._grow(c, c.opaque, n); }
    if (p.c && p.c.idx.length) { const n = c.cutout.vertexCount; c.cutout.append(p.c, m); this._grow(c, c.cutout, n); }
  }
  addGeo(g, m, cutout = false) { this.add(cutout ? { c: g } : { o: g }, m); }
  place(p, pos, ry = 0, s = 1, rx = 0, rz = 0) { this.add(p, T(pos, ry, s, rx, rz)); }

  // Render + collide a box (center position). opts: surface, noCollide, navIgnore, uvScale, skip, tag
  solid(cx, cy, cz, w, h, d, ry = 0, mat = M.CONCRETE, color = [1, 1, 1], opts = {}) {
    if (!opts.noRender) this.addGeo(box(w, h, d, mat, color, { uvScale: opts.uvScale, skip: opts.skip }), T([cx, cy, cz], ry), !!opts.cutout);
    if (!opts.noCollide) return this.col.addBox(cx, cy, cz, w, h, d, ry, opts);
    return null;
  }
  // Wall segment from (x0,z0) to (x1,z1), with base y, height h, thickness t.
  wall(x0, z0, x1, z1, y, h, t = 0.25, mat = M.CONCRETE, color = [1, 1, 1], opts = {}) {
    const l = Math.hypot(x1 - x0, z1 - z0); if (l < 0.01) return null;
    const ry = -Math.atan2(z1 - z0, x1 - x0);
    return this.solid((x0 + x1) / 2, y + h / 2, (z0 + z1) / 2, l, h, t, ry, mat, color, opts);
  }
  // Axis-aligned wall with openings: along X (z fixed) or along Z (x fixed). openings: [[a,b,bottom,top]]
  wallWithOpenings(axis, fixed, a0, a1, y, h, openings = [], t = 0.25, mat = M.CONCRETE, color = [1, 1, 1], opts = {}) {
    const ops = openings.slice().sort((p, q) => p[0] - q[0]);
    let cur = a0;
    const seg = (s0, s1, yb, hh) => {
      if (s1 - s0 < 0.01 || hh <= 0.01) return;
      if (axis === 'x') this.solid((s0 + s1) / 2, yb + hh / 2, fixed, s1 - s0, hh, t, 0, mat, color, opts);
      else this.solid(fixed, yb + hh / 2, (s0 + s1) / 2, t, hh, s1 - s0, 0, mat, color, opts);
    };
    for (const [oa, ob, bot = 0, top = 2.2] of ops) {
      seg(cur, oa, y, h);
      if (bot > 0.01) seg(oa, ob, y, bot);
      if (top < h) seg(oa, ob, y + top, h - top);
      cur = ob;
    }
    seg(cur, a1, y, h);
  }
  navFloor(minX, maxX, minZ, maxZ, y0, y1 = y0, axis = 'z') { this.navFloors.push({ minX, maxX, minZ, maxZ, y0, y1, axis }); }
  light(pos, color, radius, intensity, group = 'always', extra = {}) { const l = { pos, color, radius, intensity, base: intensity, group, on: true, ...extra }; this.lights.push(l); return l; }
  glow(pos, color, size, intensity, group = 'always', extra = {}) { const g = { pos, color, size, intensity, base: intensity, group, on: true, ...extra }; this.glows.push(g); return g; }
  group(name) { return this.groups[name] || (this.groups[name] = new Geo()); }
  anchor(name, pos, ry = 0) { this.anchors[name] = { pos, ry }; }

  finishChunks() {
    const out = [];
    for (const c of this.chunks.values()) {
      if (!isFinite(c.min[0])) continue;
      out.push(c);
    }
    return out;
  }

  // ---------- Terrain mesh, per chunk ----------
  buildTerrain() {
    const t = this.terrain; const res = t.res;
    for (let cz = MAP.minZ; cz < MAP.maxZ; cz += CHUNK) for (let cx = MAP.minX; cx < MAP.maxX; cx += CHUNK) {
      const g = new Geo();
      const x1 = Math.min(cx + CHUNK, MAP.maxX), z1 = Math.min(cz + CHUNK, MAP.maxZ);
      const nx = Math.round((x1 - cx) / res), nz = Math.round((z1 - cz) / res);
      const idx = [];
      for (let j = 0; j <= nz; j++) {
        const row = [];
        for (let i = 0; i <= nx; i++) {
          const x = cx + i * res, z = cz + j * res;
          const y = t.heightAt(x, z), n = t.normalAt(x, z);
          row.push(g.vert([x, y, z], n, this._splat(x, z, n, y), M.TERRAIN));
        }
        idx.push(row);
      }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const x = cx + (i + 0.5) * res, z = cz + (j + 0.5) * res;
        if (t.inHole(x, z)) continue;
        const a = idx[j][i], b = idx[j][i + 1], c = idx[j + 1][i], d = idx[j + 1][i + 1];
        g.tri(a, c, d); g.tri(a, d, b);
      }
      const ch = this._chunk(cx + 1, cz + 1); const n0 = ch.opaque.vertexCount;
      ch.opaque.append(g); this._grow(ch, ch.opaque, n0);
    }
  }
  _splat(x, z, n, y) {
    const slope = 1 - n[1];
    let rock = Math.min(1, Math.max(0, (slope - 0.18) * 3.2)) + highMask(x, z) * 0.25;
    let moss = Math.max(0, fbm(x * 0.05, z * 0.05, 3, 404) - 0.45) * 2.2;
    let mud = 0;
    const rc = closestOnPolyline(ROAD_INFO, x, z);
    if (rc.d > 3.2 && rc.d < 6.5) mud = 0.45;
    const tc = closestOnPolyline(TRAIL_INFO, x, z);
    if (tc.d < 2.6) { mud = Math.max(mud, 0.55 - tc.d * 0.12); rock *= 0.5; moss *= 0.3; }
    if (inRect(COMPOUND, x, z, 1)) { mud = 0.3; moss *= 0.2; rock = Math.max(rock, 0.32); }
    if (y < -1.8) mud = Math.max(mud, 0.5);
    return [Math.min(1, rock), Math.min(1, moss), Math.min(1, mud)];
  }

  // ---------- Road strip (UV mapped asphalt with markings) ----------
  buildRoad() {
    const g = new Geo(); const t = this.terrain;
    const total = ROAD_INFO.total; const step = 2; const across = 4;
    let prevRow = null;
    for (let s = 0; s <= total + 0.01; s += step) {
      // point at arc length s
      let seg = ROAD_INFO.segs[ROAD_INFO.segs.length - 1];
      for (const sg of ROAD_INFO.segs) if (s <= sg.s0 + sg.l) { seg = sg; break; }
      const k = Math.min(1, (s - seg.s0) / seg.l);
      const px = seg.a[0] + (seg.b[0] - seg.a[0]) * k, pz = seg.a[1] + (seg.b[1] - seg.a[1]) * k;
      // smoothed tangent
      const e = 3; const p0 = this._roadPoint(Math.max(0, s - e)), p1 = this._roadPoint(Math.min(total, s + e));
      let tx = p1[0] - p0[0], tz = p1[1] - p0[1]; const tl = Math.hypot(tx, tz); tx /= tl; tz /= tl;
      const nx = -tz, nz = tx;
      const row = [];
      for (let i = 0; i <= across; i++) {
        const u = i / across; const off = (u - 0.5) * ROAD_WIDTH;
        const x = px + nx * off, z = pz + nz * off;
        row.push(g.vert([x, t.heightAt(x, z) + 0.06, z], t.normalAt(x, z), [1, 1, 1], M.ROAD | UVMODE, [u, s / 9]));
      }
      if (prevRow) for (let i = 0; i < across; i++) g.quad(prevRow[i], prevRow[i + 1], row[i + 1], row[i]);
      prevRow = row;
    }
    // split into chunks by distributing per-segment pieces: simple approach — one road object per 64 m
    this._addSplit(g, 64);
  }
  _roadPoint(s) {
    for (const sg of ROAD_INFO.segs) if (s <= sg.s0 + sg.l) { const k = (s - sg.s0) / sg.l; return [sg.a[0] + (sg.b[0] - sg.a[0]) * k, sg.a[1] + (sg.b[1] - sg.a[1]) * k]; }
    const l = ROAD_INFO.segs[ROAD_INFO.segs.length - 1]; return [l.b[0], l.b[1]];
  }
  // Split a world-space Geo into chunk buckets by triangle centroid.
  _addSplit(g) {
    const buckets = new Map();
    for (let i = 0; i < g.idx.length; i += 3) {
      const a = g.idx[i], b = g.idx[i + 1], c = g.idx[i + 2];
      const x = (g.pos[a * 3] + g.pos[b * 3] + g.pos[c * 3]) / 3, z = (g.pos[a * 3 + 2] + g.pos[b * 3 + 2] + g.pos[c * 3 + 2]) / 3;
      const y = (g.pos[a * 3 + 1] + g.pos[b * 3 + 1] + g.pos[c * 3 + 1]) / 3;
      const ch = this._chunk(x, z, y);
      let bk = buckets.get(ch); if (!bk) { bk = { map: new Map(), geo: new Geo() }; buckets.set(ch, bk); }
      const nidx = [];
      for (const v of [a, b, c]) {
        let nv = bk.map.get(v);
        if (nv === undefined) {
          nv = bk.geo.vert([g.pos[v * 3], g.pos[v * 3 + 1], g.pos[v * 3 + 2]], [g.nrm[v * 3], g.nrm[v * 3 + 1], g.nrm[v * 3 + 2]], [g.col[v * 3], g.col[v * 3 + 1], g.col[v * 3 + 2]], g.mat[v], [g.uv[v * 2], g.uv[v * 2 + 1]]);
          bk.map.set(v, nv);
        }
        nidx.push(nv);
      }
      bk.geo.tri(nidx[0], nidx[1], nidx[2]);
    }
    for (const [ch, bk] of buckets) { const n = ch.opaque.vertexCount; ch.opaque.append(bk.geo); this._grow(ch, ch.opaque, n); }
  }
}
