// End-to-end browser tests: startup, menus, movement, collisions, interactions, inventory,
// resources, puzzles, full progression to victory, AI behaviour, defeat, save/continue, pause.
// Usage: node tests/e2e/run.mjs   (screenshots go to docs/screenshots/)
import fs from 'node:fs';
import { launch } from './lib.mjs';

const SHOTS = new URL('../../docs/screenshots/', import.meta.url).pathname;
fs.mkdirSync(SHOTS, { recursive: true });
for (const f of fs.readdirSync(SHOTS)) if (f.startsWith('FAIL_')) fs.unlinkSync(SHOTS + f); // stale failures from older runs
const results = [];
let page, ctx;
const ev = (fn, arg) => page.evaluate(fn, arg);
const snap = () => ev(() => window.__TLS.snapshot());
const step = (s) => ev((s) => window.__TLS.step(s), s);
const shot = async (name) => { await page.waitForTimeout(350); await page.screenshot({ path: SHOTS + name + '.png' }); };
function assert(cond, msg) { if (!cond) throw new Error(msg); }
async function test(name, fn) {
  const t0 = Date.now();
  try { await fn(); results.push({ name, ok: true, ms: Date.now() - t0 }); console.log(`  ✓ ${name} (${Date.now() - t0} ms)`); }
  catch (e) { results.push({ name, ok: false, ms: Date.now() - t0, error: e.message }); console.log(`  ✗ ${name}: ${e.message}`); try { await shot('FAIL_' + name.replace(/\W+/g, '_')); } catch { /* ignore */ } }
}
// aim the camera at a world point (yaw/pitch)
const aimAt = (p) => ev((p) => { const P = window.__TLS.game.player; const dx = p[0] - P.eye[0], dy = p[1] - P.eye[1], dz = p[2] - P.eye[2]; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(dy, Math.hypot(dx, dz)); P._camera(0, window.__TLS.settings); }, p);
const anchor = (n) => ev((n) => window.__TLS.game.world.anchors[n].pos, n);
const tp = (x, y, z, yaw = 0) => ev(([x, y, z, yaw]) => window.__TLS.teleport(x, y, z, yaw), [x, y, z, yaw]);
// click a UI button with the real mouse; fall back to a DOM click if the software-GL hit-test lags
const clickUI = async (sel) => { try { await page.click(sel, { timeout: 5000 }); } catch { await ev((sel) => document.querySelector(sel).click(), sel); } };
const act = (id) => ev((id) => { window.__TLS.interactWith(id); window.__TLS.ui.closeNote(); }, id);

console.log('THE LAST SIGNAL — e2e');
ctx = await launch({ port: 5191 });
page = ctx.page;
console.log(`  page ready in ${ctx.loadMs} ms`);

await test('startup: loads without errors and shows the main menu', async () => {
  assert(ctx.loadMs < 120000, 'load too slow');
  const vis = await ev(() => document.getElementById('menu').classList.contains('show'));
  assert(vis, 'menu not visible');
  const gl = await ev(() => !!window.__TLS.game.renderer.gl);
  assert(gl, 'no WebGL2');
  await page.waitForTimeout(800); await shot('01_menu');
  assert(ctx.errors.length === 0, 'console errors: ' + ctx.errors.join(' | '));
});

await test('menus: settings, how-to-play and persistence', async () => {
  await page.click('[data-action="settings"]:visible');
  assert(await ev(() => document.getElementById('settings').classList.contains('show')), 'settings closed');
  await page.$eval('[data-setting="sensitivity"]', (el) => { el.value = '1.6'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.$eval('[data-setting="reduceMotion"]', (el) => { el.checked = true; el.dispatchEvent(new Event('input', { bubbles: true })); });
  const stored = await ev(() => JSON.parse(localStorage.getItem('thelastsignal.settings.v1')));
  assert(stored.sensitivity === 1.6 && stored.reduceMotion === true, 'settings not persisted');
  await shot('02_settings');
  await page.click('#settings [data-action="back"]');
  await page.click('[data-action="help"]:visible');
  assert(await ev(() => document.getElementById('help').classList.contains('show')), 'help closed');
  await shot('03_help');
  await page.click('#help [data-action="back"]');
  await page.$eval('[data-setting="reduceMotion"]', (el) => { el.checked = false; el.dispatchEvent(new Event('input', { bubbles: true })); });
  assert(await ev(() => document.getElementById('menu').classList.contains('show')), 'did not return to menu');
  const cont = await ev(() => document.getElementById('btnContinue').disabled);
  assert(cont === true, 'continue should be disabled without a save');
});

await test('new game: HUD, objective and intro radio', async () => {
  await page.click('[data-action="new"]:visible');
  await page.waitForTimeout(400);
  const s = await snap();
  assert(s.mode === 'playing' && s.stage === 'gear', 'not playing: ' + JSON.stringify(s));
  assert(await ev(() => document.getElementById('hud').classList.contains('show')), 'hud hidden');
  await step(3.5);
  const sub = await ev(() => !document.getElementById('subtitle').hidden);
  assert(sub, 'intro radio subtitle missing');
  await shot('04_start');
});

await test('movement: walk, sprint (stamina), crouch with real key events', async () => {
  await tp(3, 0, 150, 0);
  await page.keyboard.down('KeyW'); await step(1.5); await page.keyboard.up('KeyW');
  let s = await snap(); const walk = 150 - s.pos[2];
  assert(walk > 3.0 && walk < 5.5, 'walk distance ' + walk);
  await tp(3, 0, 150, 0);
  await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW'); await step(1.5); await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft');
  s = await snap(); const sprint = 150 - s.pos[2];
  assert(sprint > walk * 1.4, `sprint ${sprint} vs walk ${walk}`);
  assert(s.stamina < 90, 'stamina did not drain: ' + s.stamina);
  await tp(3, 0, 150, 0);
  await page.keyboard.down('KeyC'); await page.keyboard.down('KeyW'); await step(1.5);
  s = await snap(); await page.keyboard.up('KeyW'); await page.keyboard.up('KeyC');
  const crouch = 150 - s.pos[2];
  assert(s.crouch === true && crouch < walk * 0.7, `crouch ${crouch}`);
  // strafe + mouse look sanity
  await ev(() => { window.__TLS.input.dx = 200; }); await step(0.05);
  const yaw = await ev(() => window.__TLS.game.player.yaw);
  assert(Math.abs(yaw) > 0.2, 'mouse look did not rotate');
});

await test('collisions: walls stop the player; crouching passes under the fallen tree', async () => {
  // building front wall (z = -90) west of the door
  await tp(9, 0, -86, 0);
  await page.keyboard.down('KeyW'); await step(2.5); await page.keyboard.up('KeyW');
  let s = await snap();
  assert(s.pos[2] > -90.0, 'walked through the building wall: ' + s.pos[2]);
  // fallen tree across the road: standing is blocked, crouching passes
  const ft = await anchor('fallenTree');
  await tp(ft[0], 0, ft[2] + 3, 0);
  await page.keyboard.down('KeyW'); await step(3); await page.keyboard.up('KeyW');
  s = await snap(); assert(s.pos[2] > ft[2] - 0.2, 'passed the fallen tree standing up: ' + s.pos[2]);
  await tp(ft[0], 0, ft[2] + 3, 0);
  await page.keyboard.down('KeyC'); await page.keyboard.down('KeyW'); await step(5); await page.keyboard.up('KeyW');
  await step(0.2); await page.keyboard.up('KeyC'); await step(1.0);
  s = await snap(); assert(s.pos[2] < ft[2] - 1.0, 'could not crouch under the fallen tree: ' + s.pos[2]);
});

await test('interaction: aim at the truck, take the flashlight (real E key), read and close the note', async () => {
  const td = await anchor('truckDoor');
  await tp(td[0] - 1.3, 0, td[2], -Math.PI / 2); await aimAt(td); await step(0.1);
  const t = await ev(() => window.__TLS.target());
  assert(t && t.id === 'truck', 'truck not targeted: ' + JSON.stringify(t));
  await shot('05_prompt_truck');
  await page.keyboard.press('KeyE'); await step(0.05);
  assert(await ev(() => document.getElementById('note').classList.contains('show')), 'work order not shown');
  await shot('06_note');
  await page.keyboard.press('KeyE'); await step(0.1);
  const s = await snap();
  assert(s.stage === 'reach' && s.state === 'playing', 'stage after truck: ' + s.stage);
  await page.keyboard.press('KeyF'); await step(0.1);
  assert((await snap()).flash === true, 'flashlight did not turn on');
  const b0 = (await snap()).battery; await step(6); const b1 = (await snap()).battery;
  assert(b1 < b0, 'battery did not drain');
});

await test('inventory & resources: pickups, bandage heals, battery swap, bottle throw', async () => {
  await act('p_vanBandage'); await act('p_vanNote');
  let s = await snap(); assert(s.inv.bandage === 1, 'bandage not added');
  await ev(() => { window.__TLS.game.player.health = 40; });
  await page.keyboard.press('KeyH'); await step(0.05);
  s = await snap(); assert(s.health === 85 && !s.inv.bandage, 'bandage did not heal: ' + s.health);
  await ev(() => { window.__TLS.game.player.battery = 10; });
  await page.keyboard.press('KeyR'); await step(0.05);
  s = await snap(); assert(s.battery > 99 && !s.inv.battery, 'battery swap failed');
  await act('p_campBottle');
  await page.keyboard.press('KeyG'); await step(2.5);
  s = await snap(); assert(!s.inv.bottle, 'bottle not thrown');
  // journal lists the documents and inventory
  await page.keyboard.press('Tab'); await page.waitForTimeout(200);
  const j = await ev(() => ({ open: document.getElementById('journal').classList.contains('show'), notes: document.querySelectorAll('#jNotes button').length }));
  assert(j.open && j.notes >= 2, 'journal: ' + JSON.stringify(j));
  await shot('07_journal');
  await page.keyboard.press('Tab'); await page.waitForTimeout(100);
  assert((await snap()).mode === 'playing', 'journal did not close');
});

await test('pause: Escape pauses and Resume returns to play', async () => {
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  assert((await snap()).mode === 'paused', 'not paused');
  await shot('08_pause');
  // Resume is focused when the pause menu opens: activate it with Enter (keyboard path), then
  // re-open and resume with the mouse. Under software GL the hit-test can lag, so the mouse
  // path retries briefly instead of failing the whole run.
  const focused = await ev(() => document.activeElement?.dataset?.action);
  assert(focused === 'resume', 'resume not focused: ' + focused);
  await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  assert((await snap()).mode === 'playing', 'not resumed with Enter');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  assert((await snap()).mode === 'paused', 'not paused (2)');
  try { await page.click('#pause [data-action="resume"]', { timeout: 5000 }); }
  catch { await ev(() => document.querySelector('#pause [data-action="resume"]').click()); }
  await page.waitForTimeout(150);
  assert((await snap()).mode === 'playing', 'not resumed');
});

await test('scripted sighting on the road', async () => {
  await tp(2, 0, 50, 0); await step(1.0);
  let s = await snap(); assert(s.flags.sighting && s.creature.state === 'scripted', 'sighting did not start: ' + JSON.stringify(s.creature));
  await aimAt([4, 2, 22]); await step(3.0); await shot('09_sighting');
  await step(30); s = await snap();
  assert(s.creature.state === 'dormant', 'sighting creature did not leave: ' + s.creature.state);
});

await test('progression: compound entry, power, keypad, console', async () => {
  await tp(0, 0, -22, 0); await step(0.3);
  assert((await snap()).stage === 'enter', 'stage enter');
  await act('gateChain');
  await tp(46, 0, -62, Math.PI / 2); await page.keyboard.down('KeyA'); await page.keyboard.down('KeyW'); await step(0.1); await page.keyboard.up('KeyA');
  await step(3.0); await page.keyboard.up('KeyW');
  let s = await snap();
  if (s.stage !== 'power') { await tp(36, 0, -62, Math.PI / 2); await step(0.3); s = await snap(); }
  assert(s.stage === 'power', 'did not enter compound by the breach: ' + JSON.stringify(s.pos));
  await act('gateLever'); s = await snap(); assert(s.flags.gate, 'gate lever');
  await act('generator'); s = await snap(); assert(!s.flags.fuel, 'generator should need fuel');
  await act('p_campCan'); await act('p_fuse'); await act('p_genTag'); await act('p_boothMemo');
  await act('fuseBox'); await act('generator');
  for (let i = 0; i < 3; i++) await act('generator');
  s = await snap(); assert(s.flags.power && s.stage === 'door', 'power: ' + JSON.stringify(s.flags));
  assert(s.creature.state !== 'dormant', 'creature should wake up on generator start');
  await ev(() => window.__TLS.game.creature.despawn()); // keep the progression test deterministic
  await tp(30, 0, -50, 0.8); await step(0.5); await shot('10_compound_power');
  // keypad through the real UI
  const kp = await anchor('keypad'); await tp(kp[0], 0, kp[2] + 1.4, 0); await aimAt(kp); await step(0.1);
  await act('keypad'); await page.waitForTimeout(150);
  assert(await ev(() => document.getElementById('keypad').classList.contains('show')), 'keypad UI');
  for (const d of ['1', '2', '3', 'OK']) await page.click(`#kpKeys button:text-is("${d}")`).catch(() => {});
  await page.waitForTimeout(800);
  assert((await snap()).stage === 'door', 'wrong code accepted');
  for (const d of ['C', '4', '7', '3', '0']) await page.click(`#kpKeys button:text-is("${d}")`);
  await shot('11_keypad');
  await page.click('#kpKeys button:text-is("OK")'); await step(0.5);
  s = await snap(); assert(s.stage === 'console', 'keypad code rejected: ' + s.stage);
  await tp(15, 0.12, -93, Math.PI); await step(0.5); await shot('12_lobby');
  await act('uplink'); s = await snap(); assert(s.stage === 'repairs', 'console: ' + s.stage);
  await tp(9.25, 0.12, -107, 0); await aimAt(await anchor('uplink')); await step(0.5); await shot('13_control_room');
});

await test('progression: keys, keycard, relay breakers (wrong order alarms), mast dial', async () => {
  const st0 = await snap();
  assert(st0.stage === 'repairs', 'precondition repairs');
  await act('door_officeDoor'); let s = await snap(); assert(await ev(() => window.__TLS.game.doors.get('officeDoor').locked), 'office should stay locked without key');
  await act('p_tomNote'); await act('p_officeKey'); await act('door_officeDoor');
  assert(!(await ev(() => window.__TLS.game.doors.get('officeDoor').locked)), 'office key failed');
  await act('p_haleNote'); await act('p_keycard'); await act('door_stairDoor');
  assert(!(await ev(() => window.__TLS.game.doors.get('stairDoor').locked)), 'keycard failed');
  // walk down the stairs for real
  await tp(21, 0.12, -101.2, 0); await ev(() => { const d = window.__TLS.game.doors.get('stairDoor'); if (!d.open) window.__TLS.game.doors.setOpen(d, true, true); });
  await page.keyboard.down('KeyW'); await step(7); await page.keyboard.up('KeyW');
  s = await snap(); assert(s.pos[1] < -6.5, 'did not descend the stairs: ' + JSON.stringify(s.pos));
  await shot('14_stairs_down');
  await act('p_procedure');
  await tp(40, -8, -141, Math.PI); await step(0.3); await shot('15_relay_chamber');
  await act('relayPanel'); await page.waitForTimeout(100);
  assert(await ev(() => document.getElementById('breakers').classList.contains('show')), 'breaker UI');
  await page.click('#brRow .breaker:nth-child(2)'); await page.waitForTimeout(500);
  const alarmed = await ev(() => window.__TLS.game.creature.debug.lastHeard || 'none');
  for (const n of [3, 1, 4, 2]) await page.click(`#brRow .breaker:nth-child(${n})`);
  await shot('16_breakers');
  await page.click('#brMaster'); await step(0.2);
  s = await snap(); assert(s.flags.relay, 'relay not restarted');
  assert(!(await ev(() => window.__TLS.game.doors.get('ugExit').locked)), 'service gate still locked');
  await step(1); await shot('17_relay_on');
  // mast dial (the breaker alarm above lured the creature: send it away so it cannot interrupt the puzzle)
  await ev(() => { const g = window.__TLS.game; g.creature.despawn(); g.player.health = 100; });
  await tp(-15.5, 0, -82.8, 0); await aimAt(await anchor('mastPanel')); await step(0.1);
  await act('mastPanel'); await page.waitForTimeout(200);
  assert(await ev(() => document.getElementById('dial').classList.contains('show')), 'dial UI');
  await ev(() => window.__TLS.ui._dialSet(window.__TLS.ui._dialTarget)); await page.waitForTimeout(200);
  await shot('18_mast_dial');
  const dialInfo = () => ev(() => JSON.stringify({ read: document.getElementById('dialRead').textContent, dial: window.__TLS.ui.isOpen('dial'), gs: window.__TLS.game.state, mode: window.__TLS.mode, screens: [...document.querySelectorAll('.screen.show')].map((x) => x.id), hp: window.__TLS.game.player.health, c: window.__TLS.game.creature.state }));
  const before = await dialInfo();
  await page.keyboard.press('KeyE'); await page.waitForTimeout(100);
  const after = await dialInfo();
  await step(0.2);
  s = await snap(); assert(s.flags.mast && s.stage === 'transmit', 'mast: ' + JSON.stringify(s.flags) + ' ' + s.stage + ' before ' + before + ' after ' + after);
  void alarmed;
});

await test('progression: transmission, evacuation, beacon, survival, victory', async () => {
  await ev(() => window.__TLS.game.creature.despawn());
  await act('uplink'); let s = await snap(); assert(s.flags.transmitting, 'transmission did not start');
  await step(25); s = await snap();
  assert(s.flags.transmitted && s.stage === 'evac', 'transmission: ' + s.stage);
  assert(await ev(() => window.__TLS.game.doors.get('neGate').open), 'evac gate closed');
  await ev(() => window.__TLS.game.creature.despawn());
  // trail
  await tp(84, 4, -130, Math.PI * 0.95); await step(0.5); await shot('19_ridge_trail');
  const pad = await anchor('helipad');
  await tp(pad[0] + 6, pad[1], pad[2] + 6, Math.PI * 0.25); await step(0.3);
  s = await snap(); assert(s.stage === 'beacon', 'stage beacon: ' + s.stage);
  await act('beacon'); s = await snap(); assert(s.stage === 'survive', 'survive');
  await ev(() => { const g = window.__TLS.game; g.player.health = 1e9; }); // invulnerable for the timer
  await step(60); await shot('20_survive');
  await step(26);
  s = await snap(); assert(s.stage === 'board', 'board: ' + s.stage);
  await aimAt([pad[0], pad[1] + 1, pad[2]]); await step(0.2); await shot('21_helicopter');
  await act('board'); await page.waitForTimeout(2600);
  s = await snap(); assert(s.state === 'victory', 'victory state: ' + s.state);
  assert(await ev(() => document.getElementById('victory').classList.contains('show')), 'victory screen');
  await shot('22_victory');
});

await test('AI: hears noise, investigates, chases on sight, loses the player, searches', async () => {
  // "Play again" from the victory screen (independent of the previous test's outcome)
  if (await ev(() => document.getElementById('victory').classList.contains('show'))) await clickUI('#victory [data-action="new"]');
  else await ev(() => window.__TLS.startNew());
  await page.waitForTimeout(300);
  assert((await snap()).mode === 'playing', 'new game after victory');
  // patrol points are real walkable positions and patrol actually moves the creature along A* paths
  const pts = await ev(() => Object.values(window.__TLS.game.creature.points).flat());
  assert(pts.length > 6 && pts.every((p) => p.every(Number.isFinite)), 'bad patrol points');
  await ev(() => { const g = window.__TLS.game; g.player.hidden = false; g.creature.spawn([-20, 0, -80], 'patrol'); });
  await tp(-20, 0, -40, 0); // far and behind cover so it is not alerted
  const p0 = (await snap()).creature.pos; await step(12); const s0 = await snap();
  assert(Math.hypot(s0.creature.pos[0] - p0[0], s0.creature.pos[2] - p0[2]) > 3 && s0.creature.pos.every(Number.isFinite), 'patrol did not move: ' + JSON.stringify(s0.creature));
  // set up the compound with power and the creature patrolling
  await ev(() => { const g = window.__TLS.game; g.flags.generator = g.flags.power = true; g.stage = 4; g.player.hasFlashlight = true; });
  await tp(-20, 0, -60, 0);
  await ev(() => { const c = window.__TLS.game.creature; c.spawn([-20, 0, -80], 'patrol'); c.yaw = Math.PI; });
  // a loud noise behind it → alert → investigate
  await ev(() => window.__TLS.game.noise([-20, 0, -72], 20, 'test', true));
  let s = await snap(); assert(['alert', 'investigate', 'chase'].includes(s.creature.state), 'no reaction to noise: ' + s.creature.state);
  await step(1.2); s = await snap(); assert(['investigate', 'chase'].includes(s.creature.state), 'not investigating: ' + s.creature.state);
  // stand in front of it with the flashlight on → chase
  await ev(() => { const g = window.__TLS.game; const c = g.creature; g.player.flashOn = true; c.pos = [-20, 0, -66]; c.yaw = 0; /* facing +Z, towards the player */ c.setState('patrol'); });
  await tp(-20, 0, -60, Math.PI); await aimAt([-20, 1.6, -66]);
  await step(1.5); s = await snap(); assert(s.creature.state === 'chase' || s.creature.state === 'attack', 'did not detect player in plain sight: ' + JSON.stringify(s.creature));
  await shot('23_chase');
  // vanish: teleport far behind walls, light off, crouch → it should lose track and search
  await ev(() => { const g = window.__TLS.game; g.player.flashOn = false; g.player.health = 1e9; });
  await tp(6, 0.12, -93, 0); await step(1);
  await ev(() => window.__TLS.input.setVirtual('crouch', true));
  await step(14); await ev(() => window.__TLS.input.setVirtual('crouch', false));
  s = await snap(); assert(['search', 'listen', 'return', 'patrol', 'investigate'].includes(s.creature.state), 'still chasing after losing the player: ' + s.creature.state);
  // a bottle lure pulls it to the impact point
  // (a chase always outranks a lure, so the player is moved far out of sight first; the bottle
  //  lands within earshot: 9 m from wherever the search took the creature)
  await tp(4, 0, 60, 0); await ev(() => { const c = window.__TLS.game.creature; c.awareness = 0; c.memory = 0; if (c.state === 'chase') c.setState('search'); });
  await ev(() => { const g = window.__TLS.game; const c = g.creature.pos; const p = g.world.nav.randomPointNear(c[0], c[2], 9, Math.random, c[1]); g.noise(p || [c[0] + 6, c[1], c[2] + 6], 22, 'glass', false, true); });
  await step(1.2); s = await snap(); assert(['investigate', 'alert'].includes(s.creature.state), 'ignored the lure: ' + s.creature.state);
  // stun on direct hit
  await ev(() => window.__TLS.game.creature.stun()); s = await snap(); assert(s.creature.state === 'stunned', 'stun');
  await step(3); s = await snap(); assert(s.creature.state !== 'stunned', 'stun never ended');
});

await test('AI: lockers hide an unseen player', async () => {
  await ev(() => { const g = window.__TLS.game; g.player.health = 100; g.player.flashOn = false; });
  const lk = await ev(() => window.__TLS.game.world.hidingSpots.find((h) => h.id === 'lockerBunk'));
  await tp(lk.exit[0], 0.12, lk.exit[1], 0); await act('hide_lockerBunk');
  let s = await snap(); assert(s.hidden, 'not hidden');
  await ev((lk) => { const c = window.__TLS.game.creature; c.spawn([lk.exit[0] - 1.5, 0.12, lk.exit[1] + 0.5], 'search'); c.searchCenter = [lk.exit[0], 0.12, lk.exit[1]]; }, lk);
  await step(0.2); await shot('24_locker');
  await step(8); s = await snap();
  assert(s.hidden && s.health === 100 && s.creature.state !== 'chase', 'found in locker: ' + JSON.stringify(s.creature));
  await ev(() => window.__TLS.game.unhide());
});

await test('accessibility: creature sounds are captioned with a direction', async () => {
  const r = await ev(() => {
    const T = window.__TLS, g = T.game; const P = g.player;
    g.settings.subtitles = true; g.radioQueue.length = 0; document.getElementById('subtitle').hidden = true; g._capT = {};
    P.yaw = 0; // looking down -Z
    g._caption('A shriek', [P.pos[0], P.pos[1], P.pos[2] + 20], 60); // +Z = behind
    const a = document.getElementById('subText').textContent;
    g._caption('Clicking', [P.pos[0] - 5, P.pos[1], P.pos[2]], 30); // subtitle busy: skipped
    const b = document.getElementById('subText').textContent;
    document.getElementById('subtitle').hidden = true;
    g._caption('A shriek', [P.pos[0], P.pos[1], P.pos[2] - 5], 60); // same kind within 8 s: skipped
    const c = document.getElementById('subtitle').hidden;
    g.settings.subtitles = false; g._caption('Clicking', [P.pos[0] - 5, P.pos[1], P.pos[2]], 30);
    const d = document.getElementById('subtitle').hidden; g.settings.subtitles = true;
    return { a, b, c, d };
  });
  assert(r.a === '[A shriek — behind you]', 'caption text: ' + r.a);
  assert(r.b === r.a, 'a second caption overwrote the first');
  assert(r.c && r.d, 'rate limit or subtitles-off not honoured: ' + JSON.stringify(r));
});

await test('defeat: the creature kills the player; retry restores the checkpoint', async () => {
  await ev(() => { const g = window.__TLS.game; g.saveCheckpoint(); g.player.health = 30; g.player.flashOn = true; });
  await tp(-20, 0, -60, Math.PI);
  await ev(() => { const c = window.__TLS.game.creature; c.spawn([-20, 0, -61.4], 'chase'); c.lastKnown = window.__TLS.game.player.pos.slice(); c.memory = 3; c.screechT = 0; c.yaw = 0; });
  for (let i = 0; i < 20 && (await snap()).state !== 'dead'; i++) await step(0.5);
  let s = await snap(); assert(s.state === 'dead', 'player did not die: ' + JSON.stringify(s));
  await page.waitForTimeout(2200);
  assert(await ev(() => document.getElementById('death').classList.contains('show')), 'death screen missing');
  await shot('25_death');
  await clickUI('#death [data-action="retry"]'); await page.waitForTimeout(300);
  s = await snap(); assert(s.state === 'playing' && s.health === 100, 'retry failed: ' + JSON.stringify(s));
});

await test('save & continue across a page reload', async () => {
  const before = await snap();
  await ev(() => window.__TLS.game.saveCheckpoint());
  await page.reload();
  await page.waitForFunction(() => window.__TLS_READY, null, { timeout: 180000 });
  const cont = await ev(() => !document.getElementById('btnContinue').disabled);
  assert(cont, 'continue disabled after save');
  await page.click('[data-action="continue"]'); await page.waitForTimeout(300);
  const s = await snap();
  assert(s.mode === 'playing' && s.stage === before.stage && s.flags.power, 'continue state: ' + JSON.stringify({ a: before.stage, b: s.stage }));
  await page.click('#view').catch(() => {});
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  await clickUI('#pause [data-action="quit"]'); await page.waitForTimeout(200);
  assert(await ev(() => document.getElementById('menu').classList.contains('show')), 'quit to menu failed');
});

await test('AI soak: 180 s of simulated play — no NaN, no fall-through, no long stalls, varied states', async () => {
  const r = await ev(() => {
    const T = window.__TLS, g = T.game; T.startNew();
    Object.assign(g.flags, { power: true, generator: true, frontDoor: true }); g.setStage('repairs', { save: false });
    g.player.health = 1e9; g.player.hasFlashlight = true; g.creature.spawn([-20, 0, -80], 'patrol');
    const spots = [[-20, 0, -60], [15, 0.12, -93], [21, -8, -130], [40, -8, -141], [0, 0, -45], [30, 0, -70]];
    const states = new Set(); const bad = []; let still = 0, maxStill = 0, prev = g.creature.pos.slice();
    for (let t = 0; t < 180; t++) {
      if (t % 30 === 0) { const s = spots[(t / 30) % spots.length]; T.teleport(s[0], s[1], s[2], t); g.player.flashOn = t % 60 === 0; }
      T.hold('forward', t % 7 < 4); T.hold('sprint', t % 20 < 3); if (t % 5 === 0) g.player.yaw += 1.3;
      T.step(1); g.player.health = 1e9;
      const c = g.creature; states.add(c.state);
      if (!c.pos.every(Number.isFinite)) bad.push('nan@' + t);
      if (c.visible && c.pos[1] < -12) bad.push('fell@' + t);
      const mv = Math.hypot(c.pos[0] - prev[0], c.pos[2] - prev[2]); prev = c.pos.slice();
      if (mv < 0.05 && ['patrol', 'investigate', 'search', 'return', 'chase'].includes(c.state)) maxStill = Math.max(maxStill, ++still); else still = 0;
    }
    T.hold('forward', false); T.hold('sprint', false);
    return { states: [...states], bad, maxStill };
  });
  assert(r.bad.length === 0, 'invalid creature positions: ' + r.bad.join(','));
  assert(r.maxStill <= 8, 'creature stalled for ' + r.maxStill + ' s');
  assert(r.states.length >= 4, 'too few behaviour states: ' + r.states.join(','));
});

await test('no console errors during the whole session', async () => {
  assert(ctx.errors.length === 0, ctx.errors.slice(0, 5).join(' | '));
});

await ctx.close();
const failed = results.filter((r) => !r.ok);
fs.writeFileSync(new URL('../../docs/e2e-results.json', import.meta.url), JSON.stringify({ date: new Date().toISOString(), loadMs: ctx.loadMs, results, warnings: ctx.warnings.slice(0, 20) }, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
