// Curated camera tour for the documentation screenshots (2x). Usage: node tools/screenshots.mjs [names...]
// These views are STAGED: the script teleports the player and forces game state (power on, doors
// open, creature placed) to frame each zone. They show real rendering, not a played sequence —
// the played sequence is tests/e2e/run.mjs, which writes screenshots/01…14.
import { boot } from '../tests/e2e/helpers.mjs';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';
const oi = process.argv.indexOf('--out'); const out = oi > 0 ? process.argv[oi + 1] : fileURLToPath(new URL('../screenshots', import.meta.url)); const only = process.argv.slice(2).filter((a, i, arr) => a !== '--out' && arr[i - 1] !== '--out'); mkdirSync(out, { recursive: true });
const B = await boot({ dpr: process.env.DPR ? +process.env.DPR : 2 }); const { page, errors } = B;
await page.click('[data-act="new"]'); await page.click('.intro');
await page.evaluate(() => { const g = __game; g.ui.clearTransient(); });
// [name, x, z, lookX, lookY, lookZ, opts]
const V = [
  ['road', 3, 118, 6, 1.2, 100, {}],
  ['tree', 9, 92, 8, 1, 86, {}],
  ['gate', 0, 30, 0, 1.6, 18, {}],
  ['yard_off', -4, 10, -20, 6, -40, {}],
  ['guard', 6.2, 13.6, 8.5, 1.1, 11.5, {}],
  ['gen', 27.6, -3.6, 29.7, 1.1, -5.2, {}],
  ['shed', 21.5, -1.5, 27, 1.3, -5, {}],
  ['yard_on', -4, 10, -20, 6, -40, { power: 1 }],
  ['building', 14, -8, 5, 1.6, -18, { power: 1 }],
  ['achter', 84.6, -14.2, 88.2, -5.6, -18.4, { power: 1 }],
  ['bivouac', 90.6, -17.4, 89.9, -6.1, -19.6, { power: 1 }],
  ['crates', 5.2, -21, 3.2, 0.45, -22.6, { power: 1, doors: 1 }],
  ['hall', 6, -19.5, 6, 1.5, -25, { power: 1, doors: 1 }],
  ['control', 1.5, -27.5, 0, 1.2, -32, { power: 1, doors: 1 }],
  ['locker', 10.5, -21.8, 12, 1.3, -24, { power: 1, doors: 1 }],
  ['stairs', 16.5, -27.5, 16.5, -1, -34, { power: 1, doors: 1 }],
  ['under1', 12, -36, -10, -3.8, -36, { power: 1, y: -5 }],
  ['coupling', 3.9, -55.6, 4.2, -3.7, -58.1, { power: 1, y: -5 }],
  ['under2', 4, -40, 4, -3.8, -55, { power: 1, y: -5 }],
  ['tower', -17, -36, -24, 12, -45, { power: 1 }],
  ['ngate', -18, -56, -18, 1.5, -64, { power: 1, tx: 1 }],
  ['pad', -30, -98, -41, 0.5, -106, { power: 1, tx: 1 }],
  ['creature', -6, 2, -6, 1.6, -3, { power: 1, creature: [-6, -3.2] }],
  ['creature_far', -6, 5, -6, 1.7, -3, { power: 1, creature: [-6, -1.5] }],
];
for (const [name, x, z, lx, ly, lz, o] of V) {
  if (only.length && !only.includes(name)) continue;
  await page.evaluate(([x, z, lx, ly, lz, o]) => { const g = __game, s = g.state, p = g.player; T.quiet(); p.health = 100; p.battery = 100; p.light = !o.off; p.crouched = false;
    if (o.power && !s.flags.power) { s.flags.power = true; s.phase = 1; }
    if (o.doors) for (const d of g.world.doors) { if (d.locked) g.interact.unlock(d); g.interact.setDoor(d, true, true); }
    if (o.tx && !s.flags.transmitted) { s.flags.transmitted = true; s.phase = 3; s.evac = 120; g.setGateNav && g.setGateNav(true); g.world.dyn.gate_n.collider.enabled = false; g.world.dyn.gate_n.slide = 1; }
    if (o.y !== undefined) p.teleport(x, o.y, z, 0); else T.tp(x, z, 0);
    T.aim(lx, ly, lz); T.tick(30); T.aim(lx, ly, lz);
    if (o.creature) { const c = g.creature; c.wake(o.creature[0], o.creature[1], 0); c.yaw = Math.PI; c.setState('listen'); c.listenFor = 999; c.faceTo = { x: p.pos.x, z: p.pos.z }; g.freeze = true; }
    g.ui.clearTransient(); g.__hold = true; }, [x, z, lx, ly, lz, o]);
  await page.waitForTimeout(1500);
  await page.evaluate(() => __game.ui.clearTransient());
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/vue-${name}.jpg`, type: 'jpeg', quality: 86 });
}
console.log('errors', errors.length, errors.slice(0, 3));
await B.close();
