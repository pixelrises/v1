// Pure rules: inventory, resources, generator, coupling, objectives, save. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { newState, ITEM, addItem, useItem, canAdd, useBattery, useMedkit, tryStartGenerator, tryCoupling, COUPLING, STAGES, stageIndex, objectiveView, progressKey } from '../../src/game/state.js';
import { saveGame, loadGame, hasSave, clearSave, loadSettings, saveSettings, DEFAULT_SETTINGS } from '../../src/game/save.js';
import { clamp, damp, angleDiff, yawTo, yawForward, smoothstep } from '../../src/core/math.js';
import { mulberry32 } from '../../src/core/rng.js';

test('math helpers', () => {
  assert.equal(clamp(5, 0, 1), 1); assert.equal(clamp(-5, 0, 1), 0); assert.equal(smoothstep(0, 1, 0.5), 0.5);
  assert.ok(Math.abs(angleDiff(3, -3) - (2 * Math.PI - 6)) < 1e-9, 'shortest way round');
  const f = yawForward(yawTo(3, -4)); assert.ok(Math.abs(f[0] - 0.6) < 1e-9 && Math.abs(f[2] + 0.8) < 1e-9, 'yawTo and yawForward agree');
  assert.ok(damp(0, 1, 5, 0.1) > 0 && damp(0, 1, 5, 0.1) < 1);
});
test('seeded rng is deterministic (the world is the same on every launch)', () => {
  const a = mulberry32(7), b = mulberry32(7); for (let i = 0; i < 50; i++) { const v = a(); assert.equal(v, b()); assert.ok(v >= 0 && v < 1); }
});
test('inventory respects carry limits', () => {
  const s = newState(); assert.equal(s.inv.battery, 1);
  for (let i = 0; i < 10; i++) addItem(s, 'battery');
  assert.equal(s.inv.battery, ITEM.battery.max); assert.equal(canAdd(s, 'battery'), false); assert.equal(addItem(s, 'battery'), false);
  assert.equal(useItem(s, 'decoy'), false, 'cannot use what you do not carry'); assert.equal(s.inv.decoy, 0);
});
test('battery and medkit are only consumed when useful', () => {
  const s = newState(); s.player.battery = 95; assert.equal(useBattery(s), 'full'); assert.equal(s.inv.battery, 1);
  s.player.battery = 20; assert.equal(useBattery(s), 'ok'); assert.equal(s.player.battery, 100); assert.equal(s.inv.battery, 0); s.player.battery = 5; assert.equal(useBattery(s), 'none');
  assert.equal(useMedkit(s), 'full'); s.player.health = 70; assert.equal(useMedkit(s), 'none'); addItem(s, 'medkit'); assert.equal(useMedkit(s), 'ok'); assert.equal(s.player.health, 100); assert.equal(s.inv.medkit, 0);
});
test('generator needs fuel, valve, ignition and choke', () => {
  const s = newState(); assert.equal(tryStartGenerator(s), 'empty'); s.gen.fuel = true; assert.equal(tryStartGenerator(s), 'novalve');
  s.gen.valve = true; assert.equal(tryStartGenerator(s), 'noignition'); s.gen.ignition = true; assert.equal(tryStartGenerator(s), 'flooded'); assert.ok(!s.flags.power);
  s.gen.choke = true; assert.equal(tryStartGenerator(s), 'ok'); assert.equal(s.flags.power, true);
});
test('coupling accepts exactly one combination out of 27', () => {
  let ok = 0; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 3; c++) { const s = newState(); s.sel = [a, b, c]; if (tryCoupling(s)) { ok++; assert.deepEqual([a, b, c], COUPLING); assert.equal(s.flags.line, true); } }
  assert.equal(ok, 1);
});
test('objectives advance in order and the save key follows progress', () => {
  const s = newState(); assert.equal(stageIndex(s), 0); const k0 = progressKey(s); const v0 = objectiveView(s); assert.ok(v0 && v0.title);
  s.flags.arrived = true; assert.equal(stageIndex(s), 1); assert.notEqual(progressKey(s), k0);
  assert.ok(STAGES.length >= 5); for (const st of STAGES) { assert.ok(st.title && st.tasks.length); for (const t of st.tasks) assert.equal(typeof t.done(newState()), 'boolean'); }
});
test('checkpoint save: round trip, rejection of foreign data, clear', () => {
  clearSave(); assert.equal(hasSave(), false); assert.equal(loadGame(), null);
  const s = newState(); s.flags.power = true; s.inv.fuse = 2; s.player.x = 12; assert.equal(saveGame(s), true);
  const l = loadGame(); assert.equal(l.flags.power, true); assert.equal(l.inv.fuse, 2); assert.equal(l.player.x, 12); assert.ok(l.savedAt > 0); assert.equal(hasSave(), true);
  saveGame({ v: 99, nonsense: true }); assert.equal(loadGame(), null, 'unknown version is ignored, not crashed on');
  clearSave(); assert.equal(hasSave(), false);
});
test('settings merge over defaults', () => {
  saveSettings({ sensitivity: 2, quality: 'low' }); const s = loadSettings(); assert.equal(s.sensitivity, 2); assert.equal(s.quality, 'low'); assert.equal(s.master, DEFAULT_SETTINGS.master); assert.equal(s.reduceMotion, false);
});
