// Full playthrough WITH THE CREATURE ACTIVE. Usage: node tests/e2e/survival.mjs [runs]
// The bot plays the whole game the way a careful player would, using only what a player perceives:
//   - the receiver interference shown in the HUD (game.interference), its own health, its inventory;
//   - it never reads the creature's position or state to decide anything.
// Policy: walk with the lamp on; when the receiver crackles, stop, crouch, lamp off and wait;
// when hit, sprint on and throw a decoy behind; heal / swap batteries when needed; after a death,
// click "Reprendre au point de contrôle" and carry on. No teleport, no forced state.
// The simulation is stepped at 1/60 s (accelerated, not real time). Results: docs/survival-results.json
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { boot } from './helpers.mjs';
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const RUNS = +(process.argv[2] || 1), MAX_DEATHS = 25;

const POLICY = `(() => {
  const g = window.__game, T = window.T, p = g.player;
  const S = T.surv = { hides: 0, hideTime: 0, flees: 0, decoys: 0, heals: 0, batteries: 0, lastHealth: 100, fleeT: 0, log: [] };
  const upkeep = () => {
    if (p.health <= 60 && g.state.inv.medkit > 0) { T.key('KeyH'); S.heals++; }
    if (p.battery < 22 && g.state.inv.battery > 0) { T.key('KeyR'); S.batteries++; }
  };
  const setCrouch = (on) => { if (p.crouched !== on) T.key('KeyC'); };
  const setLight = (on) => { if (p.light !== on) T.key('KeyF'); };
  // one policy tick; returns false if the game left play mode
  T.sneakTo = (x, z, o = {}) => {
    const layer = o.layer === undefined ? p.layer : o.layer; let t = 0, limit = o.limit || 600, stuck = 0, lx = p.pos.x, lz = p.pos.z, repath = 0, path = null, i = 1, hideT = 0, creep = 0, spin = 0;
    const plan = () => { path = g.nav.findPath({ layer: p.layer, x: p.pos.x, z: p.pos.z }, { layer, x, z }); i = 1; return !!path; };
    if (!plan()) return { ok: false, reason: 'no path', from: T.pos() };
    S.lastHealth = p.health;
    while (t < limit) {
      if (g.mode !== 'play') { T.release(); return { ok: false, reason: g.mode, at: T.pos() }; }
      if (Math.hypot(x - p.pos.x, z - p.pos.z) < 0.6 && p.layer === layer) break;
      if (i >= path.length) { if (Math.hypot(x - p.pos.x, z - p.pos.z) < 1.0 || ++spin > 20 || !plan() || path.length < 2) break; }
      upkeep();
      const I = g.interference, hurt = p.health < S.lastHealth - 1; S.lastHealth = p.health;
      if (hurt) { S.flees++; S.fleeT = 7; hideT = 0; if (g.state.inv.decoy > 0) { const y0 = p.yaw; p.yaw = y0 + Math.PI; p.pitch = 0.2; T.key('KeyG'); p.yaw = y0; S.decoys++; } }
      let mode = 'walk';
      if (S.fleeT > 0) { S.fleeT -= 1 / 60; mode = 'flee'; }
      else if (I > 0.42 && hideT < 22) { mode = 'hide'; }
      else if (I > 0.25 || creep > 0) { mode = 'creep'; }
      if (mode === 'hide') { if (hideT === 0) S.hides++; hideT += 1 / 60; S.hideTime += 1 / 60; creep = 6; T.release(); setCrouch(true); setLight(false); if (!T.tick(1)) { T.release(); return { ok: false, reason: g.mode !== 'play' ? g.mode : 'modal', at: T.pos() }; } t += 1 / 60; continue; }
      if (I < 0.2) hideT = Math.max(0, hideT - 1 / 30);
      if (mode === 'creep') { creep -= 1 / 60; setCrouch(true); setLight(false); }
      else { setCrouch(false); setLight(o.dark ? false : true); }
      const w = path[i];
      if (Math.hypot(w.x - p.pos.x, w.z - p.pos.z) < 0.5) { i++; continue; }
      p.yaw = Math.atan2(-(w.x - p.pos.x), -(w.z - p.pos.z)); p.pitch = 0;
      T.hold('KeyW', true); T.hold('ShiftLeft', mode === 'flee' || (o.sprint && mode === 'walk'));
      // doors: open like a player
      if (stuck % 10 === 0) { const d = g.world.doors.find((d) => !d.open && !d.broken && Math.hypot(d.cx - p.pos.x, d.cz - p.pos.z) < 1.5); if (d) { T.aim(d.cx, d.y + 1.15, d.cz); T.tick(2); if (g.prompt === 'Ouvrir la porte') T.key('KeyE'); p.pitch = 0; } }
      if (!T.tick(1)) { T.release(); return { ok: false, reason: g.mode !== 'play' ? g.mode : 'modal', at: T.pos() }; } t += 1 / 60;
      if (++stuck % 60 === 0) {
        if (Math.hypot(p.pos.x - lx, p.pos.z - lz) < 0.15) {
          const d = g.world.doors.filter((d) => d.open || d.broken).sort((u, v) => Math.hypot(u.cx - p.pos.x, u.cz - p.pos.z) - Math.hypot(v.cx - p.pos.x, v.cz - p.pos.z))[0];
          if (d && Math.hypot(d.cx - p.pos.x, d.cz - p.pos.z) < 2) for (let k = 0; k < 50 && Math.hypot(d.cx - p.pos.x, d.cz - p.pos.z) > 0.12; k++) { p.yaw = Math.atan2(-(d.cx - p.pos.x), -(d.cz - p.pos.z)); T.tick(1); }
          if (++repath > 6) { T.release(); return { ok: false, reason: 'stuck', at: T.pos(), wp: w }; }
          plan();
        }
        lx = p.pos.x; lz = p.pos.z;
      }
    }
    T.release(); setCrouch(false);
    if (t >= limit) return { ok: false, reason: 'timeout', at: T.pos() };
    T.tick(10); return { ok: g.mode === 'play', t: +t.toFixed(1), at: T.pos() };
  };
  // stand still, hidden, until cond() or timeout (used while waiting for the helicopter)
  T.waitHidden = (seconds, cond) => { T.release(); let t = 0; while (t < seconds && g.mode === 'play' && !cond()) { upkeep(); const hurt = p.health < S.lastHealth - 1; S.lastHealth = p.health; if (hurt) return 'hurt'; setCrouch(true); setLight(false); T.tick(1); t += 1 / 60; } return g.mode !== 'play' ? g.mode : cond() ? 'ok' : 'timeout'; };
})()`;

const B = await boot(); const { page, errors } = B;
const ev = (fn, arg) => page.evaluate(fn, arg), sleep = (ms) => page.waitForTimeout(ms);
const go = async (x, z, o) => { let r; for (let k = 0; k < 6; k++) { r = await ev(([x, z, o]) => T.sneakTo(x, z, o), [x, z, o || {}]); if (r.reason !== 'modal') break; await closeModal(); } return r; };
const use = (kind, id) => ev(([kind, id]) => { const g = __game; let f; if (kind === 'fix') f = T.fix(id); else if (kind === 'note') f = T.note(id); else { const k = g.world.pickups.find((q) => (q.id === id || q.kind === id) && !q.taken && Math.hypot(q.x - g.player.pos.x, q.z - g.player.pos.z) < 3); if (!k) return ''; f = [k.x, k.y + 0.08, k.z]; } return T.useAt(f[0], f[1], f[2]); }, [kind, id]);
const closeModal = async () => { if (await ev(() => __game.ui.modalOpen)) { await page.keyboard.press('Escape'); await sleep(150); } };
const st = () => ev(() => ({ ...T.state(), mode: __game.mode, pos: T.pos(), health: __game.player.health, taken: __game.state.taken.slice() }));
const took = (s, id) => s.taken.includes(id);

// Each step: done(state) → skip; run() → try to make progress. The loop restarts from the first unfinished step after a death.
const STEPS = [
  { name: 'rejoindre le portail', done: (s) => s.flags.arrived, run: async () => { await go(9.7, 70, { sprint: true }); await go(0, 24, { sprint: true }); } },
  { name: 'lire la main courante', done: (s) => s.flags.n_guard_read, run: async () => { await go(7.6, 12.6); await use('note', 'n_guard'); await closeModal(); } },
  { name: 'prendre le jerrycan', done: (s) => s.inv.fuel > 0 || s.gen.fuel, run: async () => { await go(-29.4, 3.3); await use('pick', 'fuel'); } },
  { name: 'démarrer le groupe', done: (s) => s.flags.power, run: async () => { const r = await go(28.6, -4.8); if (!r.ok) return; const s = await st(); const seq = []; if (!s.gen.fuel) seq.push('gen_fuel'); if (!s.gen.valve) seq.push('gen_valve'); if (!s.gen.choke) seq.push('gen_choke'); if (!s.gen.ignition) seq.push('gen_switch'); seq.push('gen_starter'); for (const id of seq) { await use('fix', id); await ev(() => T.tick(12)); } } },
  { name: 'trouver le badge', done: (s) => s.inv.keycard > 0, run: async () => { await go(47, -12); const r = await go(90.2, -18.6); if (r.ok) { await use('pick', 'keycard'); await use('pick', 'medkit'); await use('pick', 'decoy'); } } },
  { name: 'entrer dans le bâtiment', done: (s) => s.flags.entered, run: async () => { await go(47, -12); const r = await go(6.6, -16.7); if (r.ok) { await use('fix', 'badge_reader'); await ev(() => T.tick(40)); } } },
  { name: 'diagnostic à la console', done: (s) => s.flags.console, run: async () => { const r = await go(0, -31.3); if (r.ok) { await use('fix', 'console'); await sleep(200); await closeModal(); } } },
  { name: 'casier de Varga', done: (s) => s.flags.locker, run: async () => { const r = await go(11.3, -22.2); if (!r.ok) return; await use('fix', 'locker_keypad'); await sleep(200); if (await ev(() => __game.ui.modal && __game.ui.modal.kind === 'keypad')) { for (const k of '1703') await page.keyboard.press('Digit' + k); await sleep(900); } await closeModal(); } },
  { name: 'recoupler la ligne', done: (s) => s.flags.line, run: async () => {
    let r = await go(16.5, -37, { layer: 1 }); if (!r.ok) return;
    const want = [1, 2, 0];
    for (let i = 0; i < 3; i++) { const f = await ev((i) => T.fix('sel_' + i), i); r = await go(f[0], -57.1, { layer: 1 }); if (!r.ok) return; for (let k = 0; k < 3; k++) { const cur = (await st()).sel[i]; if (cur === want[i]) break; await use('fix', 'sel_' + i); await ev(() => T.tick(6)); } }
    const f = await ev(() => T.fix('coupling_lever')); r = await go(f[0] - 0.4, -57.1, { layer: 1 }); if (r.ok) await use('fix', 'coupling_lever'); } },
  { name: 'fusible de la galerie', done: (s) => took(s, 'fuse_under'), run: async () => { let r = await go(16.5, -37, { layer: 1 }); if (!r.ok && (await st()).pos.layer !== 1) return; r = await go(-0.6, -57.2, { layer: 1 }); if (r.ok) await use('pick', 'fuse_under'); } },
  { name: 'fusible du pylône', done: (s) => took(s, 'fuse_tower'), run: async () => {
    let s = await st();
    if (s.pos.layer === 1) { let r = await go(-30.6, -36, { layer: 1 }); if (!r.ok) return; await use('fix', 'under_ladder'); await ev(() => T.tick(20)); if ((await st()).pos.layer === 1) { await use('fix', 'under_ladder'); } await ev(() => T.tick(70)); }
    s = await st(); if (s.pos.y < 5) { const r = await go(-24, -41.9); if (!r.ok) return; await use('fix', 'tower_ladder_bottom'); await ev(() => T.tick(70)); }
    s = await st(); if (s.pos.y < 8) return;
    await ev(() => { const g = __game, p = g.player, k = T.pickup('fuse_tower'); T.hold('KeyW', true); for (let i = 0; i < 300 && Math.hypot(k[0] - p.pos.x, k[2] - p.pos.z) > 1.1 && g.mode === 'play'; i++) { p.yaw = Math.atan2(-(k[0] - p.pos.x), -(k[2] - p.pos.z)); T.tick(1); } T.release(); T.useAt(k[0], k[1], k[2]); });
  } },
  { name: 'poser les fusibles', done: (s) => s.flags.fuses, run: async () => {
    let s = await st();
    if (s.pos.y > 8) { // wait up there, lamp off, until the receiver is quiet, then climb down
      await ev(() => T.waitHidden(40, () => __game.interference < 0.2));
      await ev(() => { const g = __game, p = g.player, f = T.fix('tower_ladder_top'); T.hold('KeyW', true); for (let i = 0; i < 400 && Math.hypot(f[0] - p.pos.x, f[2] - p.pos.z) > 1.0 && g.mode === 'play'; i++) { p.yaw = Math.atan2(-(f[0] - p.pos.x), -(f[2] - p.pos.z)); T.tick(1); } T.release(); T.useAt(f[0], f[1], f[2]); T.tick(70); });
    }
    const r = await go(-21.8, -40.5); if (r.ok) await use('fix', 'fusebox'); } },
  { name: 'émettre sur 151,30', done: (s) => s.flags.transmitted, run: async () => {
    const r = await go(0, -31.3); if (!r.ok) return; await use('fix', 'console'); await sleep(250);
    if (!(await ev(() => __game.ui.modal && __game.ui.modal.kind === 'console'))) return;
    for (let n = 0; n < 60; n++) { const f = parseFloat(await page.locator('[data-k="f"]').innerText()); const d = 151.3 - f; if (Math.abs(d) < 0.004) break; await page.keyboard.press(Math.abs(d) >= 0.99 ? (d > 0 ? 'Shift+ArrowRight' : 'Shift+ArrowLeft') : (d > 0 ? 'ArrowRight' : 'ArrowLeft')); }
    await page.keyboard.press('Enter'); await sleep(1900); await closeModal(); } },
  { name: 'prendre les fusées', done: (s) => s.inv.flare > 0 || s.flags.flares, run: async () => { await ev(() => T.tick(60 * 6)); let r = await go(-18, -62.5, { sprint: true }); if (!r.ok) return; r = await go(-31.2, -103.4, { sprint: true }); if (r.ok) await use('fix', 'flare_box'); } },
  { name: 'baliser la zone', done: (s) => s.flags.flares, run: async () => { const r = await go(-40.9, -105.2); if (r.ok) await use('fix', 'flare_spot'); } },
  { name: 'embarquer', done: (s) => s.flags.won || s.mode === 'win', run: async () => {
    // get away from the flares (they call it), hide, come back when the helicopter is down
    if (!(await ev(() => __game.director.heliLanded))) { await go(-31.2, -112, { dark: true }); await ev(() => T.waitHidden(200, () => __game.director.heliLanded)); }
    if (!(await ev(() => __game.director.heliLanded))) return;
    const f = await ev(() => T.fix('heli_board')); const r = await go(f[0] + 0.3, f[2] + 2.2, { sprint: true }); if (r.ok || (await st()).mode === 'play') await use('fix', 'heli_board'); } },
];

const runs = [];
for (let n = 0; n < RUNS; n++) {
  if (n > 0) await B.reopen();
  await ev(() => localStorage.removeItem('tls.save.v1'));
  await B.reopen(); await ev(POLICY);
  await page.click('[data-act="new"]'); await page.click('.intro');
  const rec = { run: n + 1, deaths: 0, stalls: 0, steps: [], won: false };
  let guard = 0, lastStep = '', sameCount = 0;
  while (guard++ < 400) {
    let s = await st();
    if (s.mode === 'win') { rec.won = true; break; }
    if (s.mode === 'dead') {
      rec.deaths++; rec.steps.push({ death: rec.deaths, during: lastStep, at: s.pos, time: +s.time.toFixed(0) }); console.log(`   ✝ mort n° ${rec.deaths} pendant « ${lastStep} » en (${s.pos.x}, ${s.pos.z})`);
      if (rec.deaths >= MAX_DEATHS) break;
      await sleep(2000); await page.click('.screen:not(.hidden) [data-act="reload"]'); await sleep(400); await ev(POLICY); continue;
    }
    if (s.mode !== 'play') { await closeModal(); await sleep(200); if ((await st()).mode === 'pause') await page.click('[data-act="resume"]'); continue; }
    // "read the guard log" has no flag of its own: derive it from the journal
    s.flags.n_guard_read = await ev(() => __game.state.notes.includes('n_guard'));
    const step = STEPS.find((x) => !x.done(s)); if (!step) break;
    if (step.name === lastStep) { if (++sameCount > 8) { rec.stalls++; rec.steps.push({ stalled: step.name, at: s.pos }); console.log('   ! blocage sur', step.name, JSON.stringify(s.pos)); break; } } else { sameCount = 0; console.log(` → ${step.name}  (t=${s.time.toFixed(0)} s, santé ${s.health})`); }
    lastStep = step.name;
    await step.run();
  }
  const s = await st(), surv = await ev(() => ({ ...T.surv, log: undefined }));
  Object.assign(rec, { won: s.mode === 'win' || !!s.flags.won, gameTime: +s.time.toFixed(0), hits: s.stats.hits, decoysThrown: s.stats.decoys, notes: s.notes, policy: surv });
  console.log(`Partie ${n + 1} : ${rec.won ? 'VICTOIRE' : 'non terminée'} — ${Math.floor(rec.gameTime / 60)} min ${rec.gameTime % 60} s de jeu, ${rec.deaths} mort(s), ${rec.hits} coup(s) reçus, ${surv.hides} mises à couvert`);
  runs.push(rec);
}
writeFileSync(ROOT + 'docs/survival-results.json', JSON.stringify({ date: new Date().toISOString(), note: 'Creature active for the whole run. Bot decisions use only HUD-visible information. Simulation stepped at 1/60 s.', consoleErrors: errors, runs }, null, 1));
console.log('erreurs console :', errors.length, errors.slice(0, 3));
await B.close();
process.exit(runs.every((r) => r.won) && !errors.length ? 0 : 1);
