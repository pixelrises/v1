// Builds the complete world (pure data, no GL): terrain, static geometry chunks, colliders,
// navigation grid, lights, glows, anchors and dynamic-object specs.
import { Terrain } from './terrain.js';
import { CollisionWorld } from '../physics/collision.js';
import { WorldBuilder } from './builder.js';
import { buildForest } from './areas/forest.js';
import { buildCompound } from './areas/compound.js';
import { buildUnderground } from './areas/underground.js';
import { buildRidge } from './areas/ridge.js';
import { NavGrid } from '../ai/navgrid.js';

export function buildWorld(onStage = () => {}) {
  const t0 = Date.now(); const timings = {};
  const mark = (k) => { timings[k] = Date.now() - t0; onStage(k); };
  const terrain = new Terrain(1);
  mark('terrain');
  const collision = new CollisionWorld(terrain);
  const b = new WorldBuilder(terrain, collision);
  // underground first: it registers the service-exit terrain hole before the terrain mesh is built
  b.forceLayer = 1; buildUnderground(b); b.forceLayer = null; mark('underground');
  buildCompound(b); mark('compound');
  buildRidge(b); mark('ridge');
  buildForest(b); mark('forest');
  b.buildTerrain(); b.buildRoad(); mark('terrainMesh');
  const nav = new NavGrid(terrain, collision, b.navFloors); mark('nav');
  const chunks = b.finishChunks();
  let tris = 0; for (const c of chunks) tris += (c.opaque.idx.length + c.cutout.idx.length) / 3;
  return {
    terrain, collision, nav, chunks,
    lights: b.lights, glows: b.glows, anchors: b.anchors, doors: b.doors, groups: b.groups,
    sounds: b.sounds, hidingSpots: b.hidingSpots, zones: b.zones, exitStair: b.exitStair,
    stats: { ...b.stats, chunks: chunks.length, tris, colliders: collision.colliders.length, ms: Date.now() - t0, timings },
  };
}
