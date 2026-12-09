// Collision, navigation and creature AI against the real generated world (no browser, no GL).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld } from '../../src/physics/collision.js';
import { buildWorld } from '../../src/world/world.js';
import { buildNav } from '../../src/ai/navgrid.js';
import { terrainHeight } from '../../src/world/layout.js';
import { STAIR } from '../../src/world/building.js';
import { Creature, ST, TUNE } from '../../src/ai/creature.js';
import { mulberry32 } from '../../src/core/rng.js';

const W = buildWorld();
const nav = buildNav(W.coll, terrainHeight, W.underCells, { top: [16.5, STAIR.zTop - 0.25], bot: [16.5, STAIR.zBot - 0.9] });
const path = (a, b) => nav.findPath({ layer: a[0], x: a[1], z: a[2] }, { layer: b[0], x: b[1], z: b[2] });

test('collision primitives: push-out, blocking, line of sight', () => {
  const c = new CollisionWorld(); c.setTerrain(() => 0, () => 'grass'); c.addBox(0, 0, 1, 1, 0, 0, 3, 'wall'); c.addCircle(10, 0, 1, 0, 3, 'tree');
  assert.equal(c.blocked(0, 0, 0.3, 0, 1.8), true); assert.equal(c.blocked(5, 5, 0.3, 0, 1.8), false); assert.equal(c.blocked(10.5, 0, 0.3, 0, 1.8), true);
  assert.equal(c.blocked(0, 0, 0.3, 4, 5), false, 'colliders have a height span');
  assert.equal(c.lineOfSight(-5, 1, 0, 5, 1, 0), false); assert.equal(c.lineOfSight(-5, 1, 3, 5, 1, 3), true);
  const p = { x: 1.1, y: 0, z: 0 }; c.resolve(p, 0.35, 1.8); assert.ok(p.x >= 1.34, 'pushed out of the box: ' + p.x);
  const door = c.addBox(0, 6, 1, 0.1, 0, 0, 3, 'door'); assert.equal(c.blocked(0, 6, 0.3, 0, 1.8), true); door.enabled = false; assert.equal(c.blocked(0, 6, 0.3, 0, 1.8), false);
});
test('world content is complete', () => {
  for (const id of ['gen_fuel', 'gen_valve', 'gen_choke', 'gen_switch', 'gen_starter', 'badge_reader', 'locker_keypad', 'console', 'fusebox', 'sel_0', 'sel_1', 'sel_2', 'coupling_lever', 'under_ladder', 'tower_ladder_bottom', 'tower_ladder_top', 'flare_box', 'flare_spot', 'heli_board']) assert.ok(W.fixtures[id], 'fixture ' + id);
  for (const id of ['keycard', 'fuse_under', 'fuse_tower']) assert.ok(W.pickups.find((p) => p.id === id), 'pickup ' + id);
  assert.ok(W.pickups.find((p) => p.kind === 'fuel')); assert.ok(W.notes.length >= 13); assert.ok(W.doors.length >= 8); assert.ok(W.lights.length > 20);
  const ids = W.pickups.map((p) => p.id); assert.equal(new Set(ids).size, ids.length, 'pickup ids are unique (the save relies on it)');
});
test('every objective is reachable on the navigation mesh', () => {
  const gate = [0, 0, 24];
  const goals = { start: [0, -1.2, 133], guardhouse: [0, 7.5, 12.5], container: [0, -29.5, 3], generator: [0, 29, -5], achter: [0, 90, -18.5], towerFoot: [0, -24, -41.8], fusebox: [0, -21.8, -40.4] };
  for (const k in goals) assert.ok(path(gate, goals[k]), 'gate → ' + k);
  // sealing: the game closes these cells while a door is locked / the north gate is shut (same call as Game.setDoorNav)
  const main = W.doors.find((d) => d.id === 'door_main'), exit = W.doors.find((d) => d.id === 'door_exit');
  for (const d of [main, exit]) nav.setRect(0, d.cx - 1, d.cz - 1, d.cx + 1, d.cz + 1, false);
  assert.equal(path(gate, [0, 0, -30]), null, 'the building is sealed while both outside doors are locked');
  for (const d of [main, exit]) nav.setRect(0, d.cx - 1, d.cz - 1, d.cx + 1, d.cz + 1, true);
  assert.ok(path(gate, [0, 0, -30]), 'and reachable once unlocked');
});
test('underground is reached through the stair link once doors are open', () => {
  for (const d of W.doors) { const hx = d.w ? d.w / 2 + 0.6 : 1.2; nav.setRect(d.layer || 0, d.cx - hx, d.cz - hx, d.cx + hx, d.cz + hx, true); }
  const p = path([0, 6, -20], [1, 4, -56]); assert.ok(p, 'hall → coupling room'); assert.ok(p.some((n) => n.layer === 0) && p.some((n) => n.layer === 1));
  assert.ok(path([1, 4, -56], [1, -30.6, -36]), 'coupling room → west shaft');
});

function makeCreature(x, z) {
  const events = [];
  const c = new Creature({ nav, coll: W.coll, rnd: mulberry32(3), doors: W.doors, groundY: (x, z, layer) => (layer === 1 ? W.underCells.y : terrainHeight(x, z)), pickPatrol: () => ({ x: -20, z: 0, layer: 0 }), emit: (t, d) => events.push([t, d]) });
  c.wake(x, z, 0); return { c, events };
}
const player = (o) => ({ x: -10, y: 0, z: -5, layer: 0, crouched: false, lightOn: false, hidden: false, ...o });
const run = (c, pl, s, until) => { for (let i = 0; i < s * 60; i++) { c.update(1 / 60, pl); if (until && until()) return i / 60; } return -1; };

test('creature: dormant ignores everything; hearing depends on distance and loudness', () => {
  const { c } = makeCreature(5, -5); c.sleep(); assert.equal(c.hear({ x: 5, z: -5, layer: 0, radius: 50, kind: 'player' }), false); assert.equal(c.state, ST.DORMANT);
  c.wake(5, -5, 0);
  assert.equal(c.hear({ x: -10, z: -5, layer: 0, radius: 2.2, kind: 'player' }), false, 'a crouched step 15 m away is not heard');
  assert.equal(c.hear({ x: -10, z: -5, layer: 0, radius: 21, kind: 'player' }), true, 'a sprint 15 m away is heard');
  assert.ok(c.state === ST.LISTEN || c.state === ST.INVESTIGATE); assert.ok(Math.hypot(c.invTarget.x + 10, c.invTarget.z + 5) < 6, 'it gets an approximate position, not the exact one');
  const b = makeCreature(5, -5).c; assert.equal(b.hear({ x: -10, z: -5, layer: 1, radius: 21, kind: 'player' }), false, 'floors muffle sound');
});
test('creature: sight needs light, facing and a clear line', () => {
  const { c } = makeCreature(4, -5); c.yaw = Math.PI / 2; // facing west, toward the player
  assert.equal(c.canSee(player({ lightOn: true })), true, 'lit flashlight at 14 m');
  assert.equal(c.canSee(player({ lightOn: false })), false, 'dark body at 14 m');
  assert.equal(c.canSee(player({ lightOn: false, x: -1 })), true, 'dark body at 5 m');
  assert.equal(c.canSee(player({ lightOn: false, crouched: true, x: -1 })), false, 'crouched in the dark at 5 m');
  c.yaw = -Math.PI / 2; assert.equal(c.canSee(player({ lightOn: true })), false, 'behind its back');
  c.yaw = Math.PI / 2; assert.equal(c.canSee(player({ lightOn: true, y: 9, x: 3 })), true, 'a light on the tower is seen…');
  assert.equal(c.canSee(player({ lightOn: false, y: 9, x: 3 })), false, '…a dark body 9 m up is not');
  assert.equal(c.canSee(player({ lightOn: true, layer: 1 })), false, 'other level');
});
test('creature: investigate → alert → chase → attack → hit → recover', () => {
  const { c, events } = makeCreature(-2, -5); const pl = player({ lightOn: true }); c.yaw = Math.PI / 2; c.investigate(-9, -5, 0, 0);
  const seen = new Set(); const t = run(c, pl, 15, () => { seen.add(c.state); return events.some((e) => e[0] === 'hit'); });
  assert.ok(t > 0, 'it lands a hit: ' + [...seen]); for (const s of [ST.ALERT, ST.CHASE, ST.ATTACK]) assert.ok(seen.has(s), 'passed through ' + s);
  assert.equal(events.find((e) => e[0] === 'hit')[1].damage, TUNE.damage);
  run(c, pl, 1, () => c.state === ST.RECOVER); assert.equal(c.state, ST.RECOVER, 'it pauses after a hit: the escape window');
});
test('creature: loses the player, searches, then goes back to patrol', () => {
  const { c, events } = makeCreature(-2, -5); c.yaw = Math.PI / 2; c.lastKnown = { x: -10, z: -5, layer: 0 }; c.alert();
  const far = player({ x: -38, z: 12, crouched: true }); const seen = [];
  const t = run(c, far, 80, () => { if (seen[seen.length - 1] !== c.state) seen.push(c.state); return seen.includes(ST.SEARCH) && c.state === ST.PATROL; });
  assert.ok(t > 0, 'states: ' + seen); assert.ok(events.some((e) => e[0] === 'lost')); assert.ok(events.some((e) => e[0] === 'calm'));
});
test('creature: a decoy pulls it away and gets destroyed', () => {
  const { c, events } = makeCreature(22, -10); const decoy = { x: 1, z: -5, layer: 0, radius: 40, kind: 'decoy' };
  assert.equal(c.hear(decoy), true); assert.equal(c.state, ST.INVESTIGATE);
  const t = run(c, player({ crouched: true }), 40, () => events.some((e) => e[0] === 'decoyDestroyed'));
  assert.ok(t > 0); assert.ok(Math.hypot(c.pos.x - 1, c.pos.z + 5) < 3); assert.equal(decoy.dead, true);
});
test('creature: out of reach on the tower platform', () => {
  const { c, events } = makeCreature(-24, -38); const up = player({ x: -24, y: 9, z: -44, lightOn: true }); c.lastKnown = { x: up.x, z: up.z, layer: 0 }; c.alert();
  run(c, up, 25); assert.equal(events.some((e) => e[0] === 'hit'), false); assert.ok(c.pos.y < 1);
});
