// World assembly: builds every zone into chunked static geometry + colliders + lights +
// interactable markers. Pure data (no GL) so it can also be built headlessly in tests.
import { Geo } from '../render/meshbuilder.js';
import { mulberry32 } from '../core/rng.js';
import { mat4 } from '../core/math.js';
import { CollisionWorld } from '../physics/collision.js';
import { terrainHeight, surfaceAt, WORLD } from './layout.js';
import { buildTerrain, buildRoad } from './terrain.js';
import { populateForest } from './forest.js';
import { buildStation } from './station.js';
import { buildBuilding } from './building.js';
import { buildUnderground } from './underground.js';
import { buildOutskirts } from './outskirts.js';
import { buildItemGeos } from './items.js';
import { doorLeaf } from './props.js';
import { C } from './palette.js';

const CHUNK = 40;

export function buildWorld() {
  const rnd = mulberry32(7741);
  const coll = new CollisionWorld(4);
  coll.setTerrain(terrainHeight, surfaceAt);
  const chunks = new Map(), groups = [];
  const ctx = {
    rnd, coll, lights: [], doors: [], pickups: [], notes: [], fixtures: {}, dyn: {}, zones: [], underCells: null,
    chunkFor(x, z) {
      const k = Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK);
      let g = chunks.get(k); if (!g) chunks.set(k, (g = new Geo())); return g;
    },
    geo(name, flags = {}) { const g = new Geo(); groups.push({ name, geo: g, ...flags }); return g; },
    addLight(x, y, z, color, range, intensity, o = {}) {
      const l = { pos: [x, y, z], color, range, base: intensity, intensity, group: o.group || 'grid', flicker: o.flicker || 0, id: o.id, priority: o.priority || 0, broken: !!o.broken, seed: rnd() * 100 };
      ctx.lights.push(l); return l;
    },
    // hinged door: hinge at (x,z), leaf extends along local +X rotated by rot
    addDoor(d) {
      const g = new Geo(); doorLeaf(g, d.w, d.col || C.panelDark, d.style);
      const dx = Math.cos(d.rot), dz = -Math.sin(d.rot);
      const col = coll.addBox(d.x + dx * d.w / 2, d.z + dz * d.w / 2, d.w / 2, 0.09, -d.rot, d.y - 0.2, d.y + 2.2, 'door');
      const door = { id: d.id, x: d.x, y: d.y, z: d.z, w: d.w, rot: d.rot, swing: d.swing || 1.5, t: 0, open: false, locked: d.locked || null, collider: col,
        cx: d.x + dx * d.w / 2, cz: d.z + dz * d.w / 2, geo: g, matrix: mat4.create(), layer: d.y < -2 ? 1 : 0 };
      ctx.doors.push(door); return door;
    },
    addPickup(kind, x, y, z, o = {}) {
      const id = o.id || kind + '_' + ctx.pickups.filter((p) => p.kind === kind).length;
      ctx.pickups.push({ id, kind, x, y, z, ry: o.ry === undefined ? rnd() * 6.28 : o.ry, taken: false, matrix: mat4.create() });
    },
    addNote(id, x, y, z, ry = 0, wall = false) { ctx.notes.push({ id, x, y, z, ry, wall, matrix: mat4.create() }); },
    addFixture(id, x, y, z, o = {}) { ctx.fixtures[id] = { id, x, y, z, r: o.r || 2.0, ...o }; },
    addDyn(name, geo, x, y, z, ry = 0, o = {}) { const d = { name, geo, x, y, z, ry, matrix: mat4.trs(mat4.create(), x, y, z, ry), visible: o.visible !== false, ...o }; ctx.dyn[name] = d; return d; },
    addZone(id, x, z, r, o = {}) { ctx.zones.push({ id, x, z, r, ...o }); },
  };

  buildStation(ctx);
  buildBuilding(ctx);
  buildUnderground(ctx);
  buildOutskirts(ctx);
  buildTerrain(ctx.chunkFor, coll.holes.map((h) => h.slice()));
  buildRoad(ctx.chunkFor, rnd);
  const trees = populateForest(ctx.chunkFor, coll, rnd, ctx.clearings || []);

  // world boundary (the forest closes in)
  const B = WORLD - 8;
  coll.addBox(0, -B - 2, WORLD, 2, 0, -50, 80, 'bound'); coll.addBox(0, B + 2, WORLD, 2, 0, -50, 80, 'bound');
  coll.addBox(-B - 2, 0, 2, WORLD, 0, -50, 80, 'bound'); coll.addBox(B + 2, 0, 2, WORLD, 0, -50, 80, 'bound');

  const statics = [];
  for (const [k, g] of chunks) statics.push({ name: 'chunk:' + k, geo: g });
  for (const gr of groups) statics.push(gr);
  return { ctx, coll, statics, trees, items: buildItemGeos(), lights: ctx.lights, doors: ctx.doors, pickups: ctx.pickups, notes: ctx.notes, fixtures: ctx.fixtures, dyn: ctx.dyn, zones: ctx.zones, underCells: ctx.underCells };
}
