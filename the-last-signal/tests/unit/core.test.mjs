// Unit tests for the pure modules: math, collision, navigation, inventory, settings and saves.
// Run with: npm test   (node --test, no dependencies)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clamp, lerp, smoothstep, angleDiff, mat4, dist, directionLabel } from '../../src/core/math.js';
import { CollisionWorld } from '../../src/physics/collision.js';
import { NavGrid } from '../../src/ai/navgrid.js';
import { Inventory, serializeSave, parseSave, loadSettings, saveSettings, DEFAULT_SETTINGS, SETTINGS_KEY, SAVE_VERSION } from '../../src/game/state.js';

const near = (a, b, eps = 1e-5) => Math.abs(a - b) < eps;
const flat = { heightAt: () => 0, inHole: () => false };

test('math: clamp, lerp, smoothstep, angleDiff', () => {
  assert.equal(clamp(5, 0, 1), 1); assert.equal(clamp(-1, 0, 1), 0); assert.equal(lerp(2, 4, 0.5), 3);
  assert.equal(smoothstep(0, 1, 0.5), 0.5); assert.equal(smoothstep(0, 1, 2), 1);
  assert.ok(near(angleDiff(0.1, -0.1), -0.2));
  assert.ok(near(Math.abs(angleDiff(3.0, -3.0)), 2 * Math.PI - 6.0)); // wraps the short way round
});

test('math: matrix invert × compose is identity; transformPoint', () => {
  const m = mat4.compose(mat4.create(), [3, -2, 5], 0.3, 1.1, -0.4, [1, 1, 1]);
  const inv = mat4.invert(mat4.create(), m);
  const id = mat4.multiply(mat4.create(), m, inv);
  for (let i = 0; i < 16; i++) assert.ok(near(id[i], i % 5 === 0 ? 1 : 0, 1e-4), `cell ${i}`);
  const p = mat4.transformPoint(mat4.compose(mat4.create(), [1, 2, 3]), [1, 1, 1]);
  assert.deepEqual([...p].slice(0, 3).map((v) => +v.toFixed(5)), [2, 3, 4]);
});

test('collision: a wall pushes a circle out and blocks movement', () => {
  const cw = new CollisionWorld(flat);
  cw.addBox(0, 1.5, 0, 4, 3, 0.4); // wall along X at z=0
  const p = { x: 0, y: 0, z: 0.3 };  // overlapping (radius 0.35, wall half-depth 0.2)
  const hit = cw.resolveCircle(p, 0.35, 1.7);
  assert.ok(hit, 'should report a hit');
  assert.ok(p.z >= 0.2 + 0.35 - 1e-3, `pushed out to z=${p.z}`);
  // a raycast through the wall stops at its face
  const r = cw.raycast([0, 1, 5], [0, 0, -1], 20, { noTerrain: true });
  assert.ok(r && near(r.t, 4.8, 1e-3), 'ray hit at ' + (r && r.t));
  assert.equal(cw.lineOfSight([0, 1, 5], [0, 1, -5]), false);
  assert.equal(cw.lineOfSight([0, 1, 5], [10, 1, 5]), true);
});

test('collision: groundAt steps onto low boxes but not high ones; cylinders block', () => {
  const cw = new CollisionWorld(flat);
  cw.addBox(0, 0.15, 0, 2, 0.3, 2);   // step 0.3 m
  cw.addBox(5, 0.5, 0, 2, 1.0, 2);    // crate 1 m
  assert.ok(near(cw.groundAt(0, 0, 0).y, 0.3));
  assert.ok(near(cw.groundAt(5, 0, 0).y, 0), 'cannot step onto a 1 m crate');
  cw.addCylinder(10, 0, 0.5, 0, 6);
  const p = { x: 10.6, y: 0, z: 0 }; cw.resolveCircle(p, 0.3, 1.7);
  assert.ok(Math.hypot(p.x - 10, p.z) >= 0.8 - 1e-3);
});

test('navgrid: A* routes around an obstacle and door blocks are honoured', () => {
  const cw = new CollisionWorld(flat);
  cw.addBox(0, 1.5, 0, 12, 3, 1); // wall between (0,-6) and (0,6)
  const nav = new NavGrid(flat, cw, []);
  assert.equal(nav.isWalkable(0, 0), false);
  const path = nav.findPath([0, 0, 6], [0, 0, -6]);
  assert.ok(path && path.length >= 2 && !path.partial, 'path found');
  for (let i = 1; i < path.length; i++) {           // every segment stays clear of the wall
    const a = path[i - 1], b = path[i];
    for (let t = 0; t <= 1; t += 0.05) assert.ok(nav.isWalkable(lerp(a[0], b[0], t), lerp(a[2], b[2], t)), 'segment crosses an obstacle');
  }
  const L = path.reduce((s, p, i) => (i ? s + dist(p, path[i - 1]) : 0), 0);
  assert.ok(L > 12 && L < 30, 'detour length ' + L.toFixed(1));
  // close a corridor with a dynamic block (like a locked door)
  nav.setBlockedRect(-200, 200, -0.25, 0.25, true);
  const blocked = nav.findPath([0, 0, 6], [0, 0, -6]);
  assert.ok(!blocked || blocked.partial, 'should not find a full path through a blocked line');
  nav.setBlockedRect(-200, 200, -0.25, 0.25, false);
  assert.ok(!nav.findPath([0, 0, 6], [0, 0, -6]).partial);
});

test('inventory: add, remove, count, list, JSON', () => {
  const inv = new Inventory({ battery: 1 });
  inv.add('battery'); inv.add('bandage', 2);
  assert.equal(inv.count('battery'), 2);
  assert.equal(inv.remove('bandage', 3), false);
  assert.equal(inv.remove('bandage', 2), true);
  assert.equal(inv.has('bandage'), false);
  assert.deepEqual(inv.list(), [['battery', 2]]);
  assert.deepEqual(new Inventory(JSON.parse(JSON.stringify(inv))).toJSON(), { battery: 2 });
});

test('saves: round trip, version check and corrupt data', () => {
  const s = { stage: 5, flags: { power: true }, inventory: { fuse: 1 }, picked: ['b1'], notes: ['tom'], doors: { front: { open: true } },
    player: { pos: [1.23456, 0.5, -9.87654], yaw: 1.234567, health: 80, battery: 55 }, stats: { deaths: 1 }, difficulty: 'normal' };
  const d = parseSave(serializeSave(s));
  assert.equal(d.v, SAVE_VERSION); assert.equal(d.stage, 5); assert.deepEqual(d.flags, { power: true });
  assert.deepEqual(d.player.pos, [1.235, 0.5, -9.877]);
  assert.equal(parseSave('{not json'), null);
  assert.equal(parseSave(JSON.stringify({ ...d, v: SAVE_VERSION - 1 })), null);
  assert.equal(parseSave(null), null);
});

test('settings: defaults, persistence and corrupt storage', () => {
  const store = new Map(); const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.deepEqual(loadSettings(storage), DEFAULT_SETTINGS);
  saveSettings(storage, { ...DEFAULT_SETTINGS, sensitivity: 1.6 });
  assert.equal(loadSettings(storage).sensitivity, 1.6);
  store.set(SETTINGS_KEY, '}}');
  assert.deepEqual(loadSettings(storage), DEFAULT_SETTINGS);
  assert.deepEqual(loadSettings(null), DEFAULT_SETTINGS);
});

test('navgrid: nearestWalkablePoint returns a finite world point next to an obstacle', () => {
  const cw = new CollisionWorld(flat);
  cw.addBox(10, 1.5, 10, 4, 3, 4);
  const nav = new NavGrid(flat, cw, []);
  assert.equal(nav.isWalkable(10, 10), false);
  const p = nav.nearestWalkablePoint(10, 10, 8, 0);
  assert.ok(Array.isArray(p) && p.every(Number.isFinite), 'point: ' + JSON.stringify(p));
  assert.ok(nav.isWalkable(p[0], p[2]));
  assert.ok(Math.hypot(p[0] - 10, p[2] - 10) < 3.5);
  assert.equal(nav.nearestWalkablePoint(10, 10, 1, 0), null); // nothing walkable within 1 cell
});

test('models: procedural props have finite vertices and in-range indices', async () => {
  const { helicopterGeo, rotorGeo, viewFlashlightGeo } = await import('../../src/game/content.js');
  for (const [name, g] of [['helicopter', helicopterGeo()], ['rotor', rotorGeo()], ['flashlight', viewFlashlightGeo()]]) {
    const n = g.pos.length / 3;
    assert.ok(n > 0, `${name}: empty`);
    assert.ok(g.pos.every(Number.isFinite) && g.nrm.every(Number.isFinite), `${name}: non-finite vertex data`);
    assert.ok(g.idx.length % 3 === 0 && g.idx.every((i) => i >= 0 && i < n), `${name}: bad index`);
  }
});

test('math: directionLabel places sounds ahead, left, right and behind', () => {
  // viewer at the origin looking down -Z (yaw 0); +X is to the right
  assert.equal(directionLabel(0, -10, 0), 'ahead');
  assert.equal(directionLabel(0, 10, 0), 'behind you');
  assert.equal(directionLabel(-10, 0, 0), 'to the left');
  assert.equal(directionLabel(10, 0, 0), 'to the right');
  // turned 90° left (now looking down -X): -X is ahead, -Z is to the right
  assert.equal(directionLabel(-10, 0, Math.PI / 2), 'ahead');
  assert.equal(directionLabel(0, -10, Math.PI / 2), 'to the right');
});
