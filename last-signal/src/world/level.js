// Assemble le niveau : géométrie statique par chunks, collisions, lumières, interactifs, nav.
import { MeshBuilder } from '../render/builder.js';
import { Collision } from '../physics/collision.js';
import { HeightGrid, inHole } from './zones.js';
import { rng } from '../core/math.js';
import { buildTerrain, buildRoads } from './terrain.js';
import { buildForest } from './forest.js';
import { buildStation } from './station.js';
import { buildRoadside, buildCabin, buildLZ } from './outdoor.js';
import { buildUnderground } from './underground.js';
import { buildItemMeshes } from './itemMeshes.js';

export function buildLevel(opts = {}) {
  const seed = opts.seed ?? 20260;
  const H = new HeightGrid(), C = new Collision(6), B = new MeshBuilder(32), rnd = rng(seed);
  C.terrain = { h: (x, z) => H.at(x, z), hole: inHole };
  const ctx = {
    B, C, H, rnd, lights: [], lamps: [], screens: [], dyn: {}, interact: [], pickups: [], doors: [], hides: [], noTreeRects: [], stats: {},
    noTree(x, z, m) { for (const r of this.noTreeRects) { if (r.c) { if (Math.hypot(x - r.x, z - r.z) < r.r + m) return true; } else if (x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m) return true; } return false; },
  };
  buildStation(ctx); buildRoadside(ctx); buildCabin(ctx); buildLZ(ctx); buildUnderground(ctx);
  buildTerrain(ctx); buildRoads(ctx); buildForest(ctx);
  const chunks = B.finalize();
  const items = buildItemMeshes();
  ctx.stats.chunks = chunks.length; ctx.stats.tris = chunks.reduce((a, c) => a + c.tris, 0); ctx.stats.colliders = C.boxes.length + C.cyls.length;
  ctx.stats.doors = ctx.doors.length; ctx.stats.pickups = ctx.pickups.length; ctx.stats.lamps = ctx.lamps.length; ctx.stats.interactables = ctx.interact.length; ctx.stats.hides = ctx.hides.length;
  return { chunks, C, H, ctx, items, dynMeshes: ctx.dyn, stats: ctx.stats };
}
