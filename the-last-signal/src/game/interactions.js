// Everything the player can do to the world with [E] / [G]: pickups, notes, doors, machines,
// ladders, the relay puzzle, flares and the helicopter. Reads/writes the serialisable state only.
import { mat4, clamp } from '../core/math.js';
import { ITEM, addItem, useItem, tryStartGenerator, tryCoupling, LOCKER_CODE, FREQ } from './state.js';
import { NOTES, MSG } from './story.js';
import { BUILDING, GATE_N, GEN_SHED, isUnder } from '../world/layout.js';

const SEL_ANGLE = [0.85, 0, -0.85];
const LABEL = {
  gen_fuel: 'Réservoir du groupe', gen_valve: '1 · Vanne carburant', gen_choke: '2 · Starter', gen_switch: '3 · Contact', gen_starter: '4 · Lanceur',
  badge_reader: 'Lecteur de badge', locker_keypad: 'Casier à code', console: 'Console d\'émission', hatch_top: 'Trappe — galerie technique', under_ladder: 'Échelle du puits',
  tower_ladder_bottom: 'Monter au pylône', tower_ladder_top: 'Redescendre', fusebox: 'Armoire relais — fusibles', sel_0: 'Sélecteur L1', sel_1: 'Sélecteur L2', sel_2: 'Sélecteur L3',
  coupling_lever: 'Levier de couplage', flare_box: 'Coffre de balisage', flare_spot: 'Planter les fusées', heli_board: 'Monter à bord',
};

export class Interactions {
  constructor(game) { this.g = game; this.target = null; this.decoys = []; this.flares = []; }

  reset() { this.decoys.length = 0; this.target = null; }

  // ---- targeting: best candidate in front of the camera ----
  find(cam) {
    const g = this.g, W = g.world, s = g.state, px = cam.pos[0], py = cam.pos[1], pz = cam.pos[2];
    const fx = -Math.sin(cam.yaw) * Math.cos(cam.pitch), fy = Math.sin(cam.pitch), fz = -Math.cos(cam.yaw) * Math.cos(cam.pitch);
    let best = null, bestScore = -1;
    const consider = (x, y, z, r, make, own) => {
      const dx = x - px, dy = y - py, dz = z - pz, d = Math.hypot(dx, dy, dz); if (d > r || d < 1e-3) return;
      const dot = (dx * fx + dy * fy + dz * fz) / d, need = d < 0.8 ? 0.55 : 0.84; if (dot < need) return;
      const score = dot - d * 0.03; /* aim decides; distance only breaks near-ties */ if (score <= bestScore) return;
      const k = Math.max(0, 1 - 0.3 / d); // stop a little short of the object so its own collider is ignored
      // a door's own leaf must never hide the door from the player standing next to it
      const was = own && own.enabled; if (was) own.enabled = false;
      const los = g.coll.lineOfSight(px, py, pz, px + dx * k, py + dy * k, pz + dz * k); if (was) own.enabled = true;
      if (!los) return;
      bestScore = score; best = make();
    };
    for (const p of W.pickups) if (!p.taken) consider(p.x, p.y + 0.08, p.z, 2.1, () => ({ type: 'pickup', ref: p, prompt: 'Prendre — ' + ITEM[p.kind].name }));
    for (const n of W.notes) consider(n.x, n.y + 0.03, n.z, 2.1, () => ({ type: 'note', ref: n, prompt: 'Lire — ' + NOTES[n.id].title }));
    for (const d of W.doors) { if (d.broken) continue; consider(d.cx, d.y + 1.15, d.cz, 2.3, () => ({ type: 'door', ref: d, prompt: d.open ? 'Fermer la porte' : 'Ouvrir la porte' }), d.collider); }
    for (const id in W.fixtures) {
      const f = W.fixtures[id]; if (!f.r || id === 'hatch_bolt' || !LABEL[id]) continue;
      if (id === 'heli_board' && !g.director.heliLanded) continue;
      if (id === 'flare_spot' && (s.flags.flares || !s.flags.transmitted)) continue;
      if (id === 'flare_box' && s.flags.flareTaken) continue;
      if (id === 'locker_keypad' && s.flags.locker) continue;
      if (id === 'fusebox' && s.flags.fuses) continue;
      let label = LABEL[id];
      if (id === 'under_ladder' && !s.flags.hatch) label = 'Tirer le verrou de la trappe';
      consider(f.x, f.y, f.z, f.r + 0.3, () => ({ type: 'fixture', ref: f, prompt: label }));
    }
    this.target = best; return best;
  }

  use() { const t = this.target; if (!t) return false; if (t.type === 'pickup') this.pickup(t.ref); else if (t.type === 'note') this.readNote(t.ref.id); else if (t.type === 'door') this.door(t.ref); else this.fixture(t.ref.id); return true; }

  pickup(p) {
    const g = this.g, s = g.state;
    if (!addItem(s, p.kind)) { g.toast(MSG.full); g.audio.play('deny', null, 0.5); return false; }
    p.taken = true; s.taken.push(p.id); g.audio.play('pickup');
    g.toast(p.kind === 'fuse' ? `Fusible de relais (${s.inv.fuse}/3)` : '+ ' + ITEM[p.kind].name, 'item');
    if (!s.flags['tip_' + p.kind]) { s.flags['tip_' + p.kind] = true; g.tip(p.kind); }
    return true;
  }
  readNote(id) { const g = this.g, s = g.state; if (!s.notes.includes(id)) s.notes.push(id); g.audio.play('paper'); g.openNote(id); }

  setDoor(d, open, silent) {
    d.open = open; d.collider.enabled = !open;
    if (!silent) { this.g.audio.play(open ? 'door' : 'doorClose', { x: d.cx, y: d.y + 1, z: d.cz }); this.g.noise(d.cx, d.cz, d.layer, open ? 9 : 12, 'player'); }
    this.g.state.doors[d.id] = { open, unlocked: !d.locked, broken: !!d.broken };
  }
  unlock(d) { if (!d.locked) return; d.locked = null; this.g.setDoorNav(d, true); }
  door(d) {
    const g = this.g, s = g.state;
    if (d.locked === 'badge') return this.badge();
    if (d.locked === 'inside') {
      if (g.player.pos.x > BUILDING.x0) { this.unlock(d); } else { g.toast(MSG.exitLocked); g.audio.play('locked', { x: d.cx, y: 1, z: d.cz }); g.noise(d.cx, d.cz, 0, 7, 'player'); return; }
    }
    if (d.open) { const p = g.player.pos; if (Math.hypot(p.x - d.cx, p.z - d.cz) < 0.55) return; }
    this.setDoor(d, !d.open); void s;
  }
  badge() {
    const g = this.g, s = g.state, d = g.doorById.door_main;
    if (!d.locked) { this.setDoor(d, !d.open); return; }
    if (!s.flags.power) { g.toast(MSG.badgeNoPower); g.audio.play('locked', { x: d.cx, y: 1, z: d.cz }); return; }
    if (!s.inv.keycard) { g.toast(MSG.badgeNone); g.audio.play('deny', { x: d.cx, y: 1, z: d.cz }); return; }
    this.unlock(d); s.flags.entered = true; g.audio.play('ok', { x: d.cx, y: 1, z: d.cz }); g.toast(MSG.badgeOk); this.setDoor(d, true);
  }

  climb(x, y, z, yaw, sound = 'ladder') { const g = this.g; g.audio.play(sound); g.noise(g.player.pos.x, g.player.pos.z, g.player.layer, 9, 'player'); g.transition(() => g.player.teleport(x, y, z, yaw)); }

  fixture(id) {
    const g = this.g, s = g.state, W = g.world, f = W.fixtures[id], P = { x: f.x, y: f.y, z: f.z }, A = g.audio;
    switch (id) {
      case 'gen_fuel':
        if (s.gen.fuel) g.toast('Le réservoir est plein.'); else if (useItem(s, 'fuel')) { s.gen.fuel = true; A.play('pour', P); g.toast(MSG.genFuel); g.noise(f.x, f.z, 0, 8, 'player'); } else g.toast(MSG.genEmpty);
        break;
      case 'gen_valve': s.gen.valve = !s.gen.valve; A.play('valve', P); g.toast(s.gen.valve ? 'Vanne carburant : ouverte.' : 'Vanne carburant : fermée.'); break;
      case 'gen_choke': s.gen.choke = !s.gen.choke; A.play('switch', P); g.toast(s.gen.choke ? 'Starter : tiré.' : 'Starter : repoussé.'); break;
      case 'gen_switch': s.gen.ignition = !s.gen.ignition; A.play('switch', P); g.toast(s.gen.ignition ? 'Contact : mis.' : 'Contact : coupé.'); break;
      case 'gen_starter': {
        if (s.flags.power) { g.toast('Le groupe tourne.'); break; }
        const r = tryStartGenerator(s); A.play('starter', P);
        if (r === 'empty') g.toast(MSG.genEmpty); else if (r === 'novalve') g.toast(MSG.genNoValve); else if (r === 'noignition') g.toast(MSG.genNoIgn);
        else if (r === 'flooded') { A.play('cough', P); g.toast(MSG.genFlooded); g.noise(f.x, f.z, 0, 45, 'machine'); }
        else { A.play('genStart', P); g.toast(MSG.genOk); g.director.onPower(); }
        break;
      }
      case 'badge_reader': this.badge(); break;
      case 'locker_keypad':
        g.openKeypad((code) => {
          if (code === LOCKER_CODE) { s.flags.locker = true; addItem(s, 'fuse'); addItem(s, 'battery'); A.play('ok'); g.toast(MSG.lockerOpen, 'item'); g.toast(`Fusible de relais (${s.inv.fuse}/3)`, 'item'); return true; }
          A.play('deny'); g.noise(f.x, f.z, 0, 10, 'player'); return false;
        });
        break;
      case 'console': s.flags.console = true; g.openConsole(); break;
      case 'hatch_top':
        if (!s.flags.hatch) { g.toast(MSG.hatchLocked); A.play('locked', P); g.noise(f.x, f.z, 0, 8, 'player'); }
        else this.climb(-30.6, -5, -36, -Math.PI / 2);
        break;
      case 'under_ladder':
        if (!s.flags.hatch) { s.flags.hatch = true; A.play('bolt', P); g.toast(MSG.hatchUnbolt); g.noise(f.x, f.z, 1, 14, 'player'); this.syncDyn(); }
        else this.climb(W.fixtures.hatch_top.x + 0.2, 0, W.fixtures.hatch_top.z + 1.75, Math.PI);
        break;
      case 'tower_ladder_bottom': { const t = W.fixtures.tower_ladder_top; this.climb(t.x, t.y - 0.9, t.z - 0.75, 0); break; }
      case 'tower_ladder_top': { const b = W.fixtures.tower_ladder_bottom; this.climb(b.x, 0, b.z + 0.7, Math.PI); break; }
      case 'fusebox':
        if (s.inv.fuse >= 3) { s.inv.fuse = 0; s.flags.fuses = true; A.play('fuse', P); setTimeout(() => A.play('fuse', P), 260); setTimeout(() => A.play('power', P), 560); g.toast(MSG.fuseOk); g.radio('fuses', 1.4); g.noise(f.x, f.z, 0, 18, 'machine'); this.syncDyn(); }
        else { g.toast(MSG.fuseMissing(s.inv.fuse)); A.play('deny', P, 0.5); }
        break;
      case 'sel_0': case 'sel_1': case 'sel_2': { if (s.flags.line) break; const i = +id[4]; s.sel[i] = (s.sel[i] + 1) % 3; A.play('switch', P); this.syncDyn(); g.toast(`L${i + 1} sur ${'ABC'[s.sel[i]]}`); break; }
      case 'coupling_lever':
        if (s.flags.line) { g.toast('La ligne est sous tension.'); break; }
        if (tryCoupling(s)) { A.play('lever', P); A.play('power', P); g.toast(MSG.couplingOk); g.director.onLine(); }
        else { A.play('breaker', P); g.toast(MSG.couplingBad); s.sel = [0, 0, 0]; g.noise(f.x, f.z, 1, 60, 'machine'); g.flash(0.5); }
        this.syncDyn();
        break;
      case 'flare_box': if (addItem(s, 'flare')) { s.flags.flareTaken = true; A.play('pickup', P); g.toast(MSG.flareTake, 'item'); } break;
      case 'flare_spot':
        if (!s.inv.flare) { g.toast(MSG.flareNone); break; }
        useItem(s, 'flare'); s.flags.flares = true; A.play('flare', P); g.toast(MSG.flareLit); g.flash(0.8); g.director.onFlares(); this.syncDyn();
        break;
      case 'heli_board': g.director.board(); break;
    }
  }

  // tune + transmit (called by the console UI)
  transmit(freq) {
    const g = this.g, s = g.state;
    if (!s.flags.fuses) { g.toast(MSG.consoleNotReady); return 'offline'; }
    if (s.flags.transmitted) return 'done';
    if (Math.abs(freq - FREQ) > 0.026) { g.audio.play('deny'); g.audio.play('screech', null, 0.25); g.noise(g.player.pos.x, g.player.pos.z, 0, 40, 'machine'); return 'wrong'; }
    s.flags.transmitted = true; g.director.onTransmit(); return 'ok';
  }

  // ---- decoys ----
  throwDecoy(cam) {
    const g = this.g, s = g.state;
    if (!useItem(s, 'decoy')) { g.toast(MSG.decoyNone); return false; }
    s.stats.decoys++;
    const fx = -Math.sin(cam.yaw) * Math.cos(cam.pitch), fy = Math.sin(cam.pitch), fz = -Math.cos(cam.yaw) * Math.cos(cam.pitch);
    this.decoys.push({ x: cam.pos[0] + fx * 0.4, y: cam.pos[1] - 0.15, z: cam.pos[2] + fz * 0.4, vx: fx * 11, vy: fy * 11 + 3.2, vz: fz * 11, rest: false, life: 30, beep: 0.2, spin: 0, matrix: mat4.create(), visible: true, mesh: g.itemMesh.decoy, tint: [1, 1, 1, 0], noise: null });
    g.audio.play('throw'); return true;
  }
  updateDecoys(dt) {
    const g = this.g, co = g.coll;
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const d = this.decoys[i];
      if (!d.rest) {
        d.vy -= 16 * dt; const nx = d.x + d.vx * dt, nz = d.z + d.vz * dt; d.spin += dt * 9;
        if (co.blocked(nx, nz, 0.1, d.y - 0.05, d.y + 0.1)) { d.vx *= -0.3; d.vz *= -0.3; g.audio.play('clatter', d, 0.6); } else { d.x = nx; d.z = nz; }
        d.y += d.vy * dt; const gy = co.groundAt(d.x, d.z, d.y + 0.3).y;
        if (d.y <= gy + 0.04) { d.y = gy + 0.04; if (Math.abs(d.vy) > 2.5) { d.vy = -d.vy * 0.3; d.vx *= 0.5; d.vz *= 0.5; g.audio.play('clatter', d, 0.8); } else { d.rest = true; d.noise = { x: d.x, z: d.z, layer: isUnder(d.x, d.y, d.z) ? 1 : 0, radius: 36, kind: 'decoy', dead: false }; g.audio.play('clatter', d, 0.6); } }
      } else {
        d.life -= dt; d.beep -= dt;
        if (d.beep <= 0) { d.beep = 1.25; g.audio.play('decoy', { x: d.x, y: d.y, z: d.z, ref: 7, max: 70 }, 0.9); g.creature.hear(d.noise); d.tint[3] = 1.2; }
        d.tint[3] = Math.max(0, d.tint[3] - dt * 2);
        if (d.noise.dead || d.life <= 0) { if (d.noise.dead) g.audio.play('decoyBreak', d); d.noise.dead = true; this.decoys.splice(i, 1); continue; }
      }
      mat4.trs(d.matrix, d.x, d.y, d.z, d.spin, d.rest ? 1.45 : d.spin * 0.7);
    }
  }

  // ---- dynamic props follow the state (also used after loading a save) ----
  syncDyn() {
    const g = this.g, s = g.state, D = g.world.dyn;
    for (let i = 0; i < 3; i++) { const d = D['sel_' + i]; mat4.trs(d.matrix, d.x, d.y, d.z, 0, 0, SEL_ANGLE[s.sel[i]]); D['fuse_slot_' + i].visible = !!s.flags.fuses; }
    const lv = D.coupling_lever; mat4.trs(lv.matrix, lv.x, lv.y, lv.z, 0, s.flags.line ? 1.1 : -0.5);
    const lid = D.hatch_lid; mat4.trs(lid.matrix, lid.x, lid.y, lid.z, 0, 0, s.flags.hatch ? 1.35 : 0);
    const gate = D.gate_n, open = !!s.flags.transmitted; gate.slide = gate.slide === undefined ? (open ? 1 : 0) : gate.slide; gate.collider.enabled = !open;
    for (const f of this.flares) f.visible = !!s.flags.flares;
    void GATE_N; void GEN_SHED; void clamp;
  }
}
