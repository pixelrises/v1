// Tests unitaires Node (aucune dépendance) : node --test tests/unit
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../../src/gameplay/sim.js';
import { SaveStore, MemStore } from '../../src/save/save.js';
import { S } from '../../src/ai/creature.js';
import { breakerStart, breakerToggle, breakerSolved, checkCode, checkFreq } from '../../src/gameplay/puzzles.js';
import { Inventory } from '../../src/gameplay/items.js';
import { P as LM } from '../../src/world/zones.js';
import { buildLevel } from '../../src/world/level.js';

const mk = () => { const s = new Sim({ store: new SaveStore(new MemStore()) }); s.startNew(); return s; };
const tp = (s, x, z, y) => { s.player.x = x; s.player.z = z; s.player.y = y ?? s.level.H.at(x, z); };
const run = (s, secs, inp = {}) => { for (let i = 0; i < secs * 60; i++) s.update(1 / 60, { ...inp }); };
const pk = (s, id) => s.pickup(s.pickups.find((p) => p.id === id));
const it = (s, id) => s.interacts.find((i) => i.id === id);

test('terrain/level déterministe', () => {
  const a = buildLevel({}), b = buildLevel({});
  for (const [x, z] of [[0, 0], [30, -40], [-50, 20], [80, -90]]) assert.equal(a.H.at(x, z), b.H.at(x, z));
});

test('puzzles : disjoncteurs solubles, code et fréquence', () => {
  assert.equal(checkCode('0319'), true); assert.equal(checkCode('1234'), false);
  assert.equal(checkFreq(140.7), true); assert.equal(checkFreq(120), false);
  let b = breakerStart(); assert.equal(breakerSolved(b), false);
  b = breakerToggle(breakerToggle(b, 0), 3); assert.equal(breakerSolved(b), true);
});

test('inventaire : plafonds et retrait', () => {
  const inv = new Inventory(); for (let i = 0; i < 4; i++) assert.ok(inv.add('battery'));
  assert.equal(inv.add('battery'), false); assert.ok(inv.remove('battery')); assert.equal(inv.has('battery'), true);
});

test('collisions : le portail fermé bloque, ouvert il laisse passer', () => {
  const s = mk(); s.creature.update = () => {}; const gz = s.doorById.get('gate').z;
  tp(s, 0, gz + 5); s.player.yaw = 0; run(s, 5, { mz: 1 });
  assert.ok(s.player.z > gz, 'bloqué côté sud du portail (z=' + s.player.z.toFixed(2) + ')');
  s.setFlag('boltCut'); s.setDoor(s.doorById.get('gate'), true); run(s, 6, { mz: 1 });
  assert.ok(s.player.z < gz - 1, 'passé après ouverture (z=' + s.player.z.toFixed(2) + ')');
});

test('endurance : le sprint draine, le repos régénère', () => {
  const s = mk(); s.creature.update = () => {}; run(s, 3, { mz: 1, sprint: true }); const low = s.player.stamina; assert.ok(low < 100);
  run(s, 6, {}); assert.ok(s.player.stamina > low);
});

test('lampe : drain, pile, trousse de soin', () => {
  const s = mk(); s.creature.update = () => {}; s.toggleFlash(); assert.ok(s.flash.on); run(s, 20); assert.ok(s.flash.charge < 100);
  pk(s, 'bat_guard'); const c0 = s.flash.charge, n0 = s.inv.count ? s.inv.count('battery') : null; s.useBattery(); assert.ok(s.flash.charge > c0); void n0;
  s.player.health = 40; pk(s, 'med_break'); s.useMedkit(); assert.equal(s.player.health, 90);
});

test('bruit : sprinter est plus bruyant que marcher accroupi', () => {
  const s = mk(); s.creature.update = () => {}; run(s, 1, { mz: 1, sprint: true }); const a = s.player.noiseNow;
  run(s, 1, { mz: 1, crouch: true }); const b = s.player.noiseNow; assert.ok(a > b);
});

test('IA : un bruit proche déclenche une réaction, jamais omnisciente à distance', () => {
  const s = mk(); const c = s.creature; tp(s, 0, 60); c.place({ x: 70, y: 0, z: 60 }, 0); c.state = S.PATROL;
  s.player.hidden = false; run(s, 10); assert.ok([S.PATROL, S.LISTEN].includes(c.state), 'immobile à 70 m : pas de chasse (' + c.state + ')');
  s.noise(s.player.x, s.player.y, s.player.z, 12, 'test'); // trop loin pour entendre
  assert.ok(c.state !== S.CHASE);
  c.place({ x: s.player.x + 6, y: s.player.y, z: s.player.z }, 0); c.stunCd = 0; s.noise(s.player.x, s.player.y, s.player.z, 25, 'flare');
  run(s, 2); assert.ok(c.state !== S.PATROL, 'bruit proche : réaction (' + c.state + ')');
});

test('défaite puis nouvelle partie', () => {
  const s = mk(); s.hurt(100, 'test'); assert.equal(s.mode, 'defeat'); s.startNew(); assert.equal(s.mode, 'play'); assert.equal(s.player.health, 100);
});

test('sauvegarde : checkpoint puis restauration', () => {
  const s = mk(); s.creature.update = () => {}; pk(s, 'cutters'); s.completeHold('bolt'); assert.ok(s.flags.boltCut);
  const s2 = new Sim({ store: s.store }); s2.initNav(); assert.ok(s2.loadSaved()); assert.ok(s2.flags.boltCut); assert.ok(s2.inv.has('cutters'));
});

test('boucle complète : du portail à la victoire', () => {
  const s = mk(); s.creature.update = () => {}; s.mode = 'play';
  // portail
  pk(s, 'cutters'); s.completeHold('bolt'); assert.ok(s.flags.boltCut);
  // carburant + groupe
  pk(s, 'fuel_can'); assert.equal(it(s, 'generator').type, 'generator'); s.completeHold('gen'); assert.ok(s.flags.genOn);
  // clavier
  assert.equal(s.tryCode('0000'), false); assert.equal(s.tryCode('0319'), true); assert.ok(s.flags.keypadOpen);
  // terminal & trappe alimentés
  s.useInteract(it(s, 'terminal')); assert.ok(s.flags.termRead);
  assert.equal(s.doorById.get('hatch').locked, false);
  // sous-sol
  tp(s, 55, -36, -9); run(s, 0.2); assert.ok(s.flags.underground);
  // disjoncteurs -> chambre forte
  s.toggleBreaker(0); s.toggleBreaker(3); assert.ok(s.flags.breakerSolved); assert.equal(s.doorById.get('d_vault').locked, false);
  // fusible + amplificateur
  pk(s, 'fuse'); assert.ok(s.flags.fuseTaken); s.completeHold('amp'); assert.ok(s.flags.ampInstalled);
  // fréquence + émission
  s.setFreq(140.7); assert.ok(s.lockFreq()); assert.ok(s.startTransmit()); run(s, 40); assert.ok(s.flags.transmitted);
  // évacuation
  tp(s, LM.lz.x - 20, LM.lz.z, 0); run(s, 0.2); s.useBeacon(); assert.ok(s.flags.beaconOn);
  tp(s, LM.lz.x - 10, LM.lz.z, 0); run(s, 62); assert.ok(s.flags.heliLanded); assert.equal(s.mode, 'victory');
});

test('cachette : sûre si non vu, dangereuse si la créature vous voit entrer', () => {
  const outcome = (dist) => { const s = mk(); const h = s.hides.get('cabin_wardrobe'), p = s.player; p.x = h.ex; p.z = h.ez; p.y = h.y ?? s.level.H.at(p.x, p.z); const c = s.creature; c.place({ x: h.x + dist, y: p.y, z: h.z }, 0); c.state = S.CHASE; s.enterHide(h); let hit = false; for (let i = 0; i < 60 * 20; i++) { s.update(1 / 60, {}); if (p.health < 100) { hit = true; break; } s.drain(); } return hit; };
  assert.equal(outcome(18), false, 'hors de portée de vue : la cachette protège');
  assert.equal(outcome(5), true, 'vu en train de se cacher : la créature vérifie et frappe');
});
