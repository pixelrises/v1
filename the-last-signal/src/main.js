// The Last Signal — game shell: owns the modules, the state machine and the frame loop.
import { mat4, clamp, damp, lerp } from './core/math.js';
import { mulberry32 } from './core/rng.js';
import { Renderer, QUALITY } from './render/renderer.js';
import { buildWorld } from './world/world.js';
import { BUILDING, UNDER_Y, START, GATE_N, GEN_SHED, HELIPAD, terrainHeight, isUnder } from './world/layout.js';
import { STAIR } from './world/building.js';
import { buildNav } from './ai/navgrid.js';
import { Creature, ST } from './ai/creature.js';
import { CreatureModel } from './ai/creatureModel.js';
import { AudioEngine } from './audio/audio.js';
import { Input } from './game/input.js';
import { Player } from './game/player.js';
import { newState, useBattery, useMedkit, progressKey, stageIndex, STAGES } from './game/state.js';
import { saveGame, loadGame, hasSave, clearSave, loadSettings, saveSettings, DEFAULT_SETTINGS } from './game/save.js';
import { NOTES, RADIO, MSG } from './game/story.js';
import { Interactions } from './game/interactions.js';
import { Director } from './game/director.js';
import { UI } from './ui/ui.js';
import { LIGHT } from './world/palette.js';

const ENV = {
  out: { fogColor: [0.016, 0.03, 0.037], fogDensity: 0.03, ambSky: [0.034, 0.058, 0.075], ambGnd: [0.012, 0.017, 0.016], moonColor: [0.075, 0.115, 0.15], skyVis: 1, dust: 0.7 },
  in: { fogColor: [0.006, 0.01, 0.011], fogDensity: 0.012, ambSky: [0.016, 0.022, 0.025], ambGnd: [0.009, 0.011, 0.011], moonColor: [0, 0, 0], skyVis: 0.5, dust: 0.9 },
  under: { fogColor: [0.005, 0.009, 0.009], fogDensity: 0.013, ambSky: [0.017, 0.024, 0.025], ambGnd: [0.01, 0.012, 0.012], moonColor: [0, 0, 0], skyVis: 0, dust: 1.0 },
};
const TIPS = { decoy: 'Leurre radio — [G] pour le lancer. Elle ira vers lui avant vous.', battery: 'Pile — [R] pour remplacer celle de la lampe.', medkit: 'Trousse de soins — [H] pour l\'utiliser.', fuel: 'Jerrycan — à verser dans le réservoir du groupe électrogène.', keycard: 'Badge de service — le lecteur du bâtiment technique a besoin de courant.', fuse: 'Fusible de relais — il en faut trois dans l\'armoire au pied du pylône.', flare: 'Fusées — à planter au centre du H.' };
const DEATHS = ['La dernière chose que vous entendez, c\'est votre propre souffle, renvoyé avec une demi-seconde d\'avance.', 'Le récepteur grésille encore un moment dans l\'herbe. Puis quelqu\'un le ramasse.', 'Elle penche sa face creuse vers vous, comme on colle l\'oreille à un mur.'];

class Game {
  constructor() {
    this.canvas = document.getElementById('view'); this.settings = loadSettings(); this.mode = 'loading'; this.time = 0; this.rnd = mulberry32(20261209);
    this.ui = new UI(document.getElementById('ui'), this.handlers()); this.ui.show('loading');
    this.input = new Input(this.canvas); this.audio = new AudioEngine();
    this.cam = { pos: [0, 2, 0], yaw: 0, pitch: 0, roll: 0, fov: 1.2 }; this.spot = { pos: [0, 0, 0], dir: [0, 0, -1], intensity: 0, color: [1.0, 0.93, 0.8], inner: 0.2, outer: 0.47 };
    this.env = { fogColor: [0, 0, 0], fogDensity: 0.03, ambSky: [0, 0, 0], ambGnd: [0, 0, 0], moonDir: norm([0.35, 0.78, 0.5]), moonColor: [0, 0, 0], power: 0, brightness: 1, skyVis: 1, dust: 0.7, drawDist: 0 };
    this.fx = { interference: 0, damage: 0, fade: 1, grain: 0.05, health: 1, flash: 0 }; this.fadeT = 1; this.trans = null; this.flashV = 0;
    this.zone = { in: 0, under: 0 }; this.interference = 0; this.tension = 0; this.noiseShown = 0; this.saveKey = ''; this.pendingSave = false; this.fps = { t: 0, n: 0, v: 0, samples: [] };
    this.state = newState();
  }
  handlers() {
    return {
      settings: () => this.settings, state: () => this.state, hasSave, sound: (n) => this.audio.play(n, null, 0.8),
      saveInfo: () => { const s = loadGame(); if (!s) return ''; const i = Math.min(stageIndex(s), STAGES.length - 1); return STAGES[i].title.toLowerCase() + ' · ' + Math.floor(s.time / 60) + ' min'; },
      setSetting: (k, v) => { if (v === 'true') v = true; if (v === 'false') v = false; this.settings[k] = v; saveSettings(this.settings); this.applySettings(); },
      resetSettings: () => { Object.assign(this.settings, DEFAULT_SETTINGS); saveSettings(this.settings); this.applySettings(); },
      newGame: () => this.newGame(), continue: () => this.continueGame(), begin: () => this.begin(), resume: () => this.resume(), reload: () => this.reload(), quit: () => this.quit(),
      relock: () => this.input.lock(), modal: (open) => this.onModal(open), transmit: (f) => this.interact.transmit(f),
    };
  }
  applySettings() { if (this.renderer) this.renderer.setQuality(this.settings.quality); this.audio.setVolumes(this.settings); }

  init() {
    try { this.renderer = new Renderer(this.canvas); } catch (e) { this.ui.fatal('WebGL 2 est indisponible sur ce navigateur ou cette machine. ' + (e && e.message ? e.message : '')); throw e; }
    this.renderer.setQuality(this.settings.quality);
    const t0 = performance.now(), W = (this.world = buildWorld()), R = this.renderer; this.coll = W.coll;
    this.statics = W.statics.map((s) => { const m = R.createMesh(s.geo); m.name = s.name; m.under = !!s.under; m.interior = !!s.interior; m.chunk = s.name.startsWith('chunk:'); s.geo = null; return m; });
    this.itemMesh = {}; for (const k in W.items) this.itemMesh[k] = R.createMesh(W.items[k]);
    this.dyn = [];
    for (const k in W.dyn) { const d = W.dyn[k]; d.mesh = R.createMesh(d.geo); d.tint = [1, 1, 1, 0]; this.dyn.push(d); }
    this.doorById = {}; for (const d of W.doors) { d.mesh = R.createMesh(d.geo); d.visible = true; d.lockedInit = d.locked; this.doorById[d.id] = d; this.dyn.push(d); }
    for (const p of W.pickups) { p.mesh = this.itemMesh[p.kind]; p.tint = [1, 1, 1, 0]; p.visible = true; p.noShadow = true; mat4.trs(p.matrix, p.x, p.y, p.z, p.ry); this.dyn.push(p); }
    for (const n of W.notes) { n.mesh = this.itemMesh.note; n.tint = [1, 1, 1, 0.02]; n.visible = true; n.noShadow = true; mat4.trs(n.matrix, n.x, n.y, n.z, n.ry, n.wall ? Math.PI / 2 : 0); this.dyn.push(n); }
    this.nav = buildNav(this.coll, terrainHeight, W.underCells, { top: [16.5, STAIR.zTop - 0.25], bot: [16.5, STAIR.zBot - 0.9] });
    this.player = new Player(this.coll);
    this.player.onStep = (surface, rad, strength) => { this.audio.footstep(surface, strength); this.noise(this.player.pos.x, this.player.pos.z, this.player.layer, rad, 'player'); };
    this.interact = new Interactions(this); this.director = new Director(this);
    // flares: three burning sticks at the centre of the pad
    for (let i = 0; i < 3; i++) { const a = i * 2.1, f = { mesh: this.itemMesh.flare, matrix: mat4.trs(mat4.create(), HELIPAD.x + Math.cos(a) * 0.9, HELIPAD.y + 0.02, HELIPAD.z + Math.sin(a) * 0.9, a, 0.25), visible: false, noShadow: true, tint: [1, 1, 1, 0] }; this.interact.flares.push(f); this.dyn.push(f); }
    this.heliCollider = this.coll.addBox(HELIPAD.x + 3, HELIPAD.z - 1, 1.2, 2.6, -0.6, HELIPAD.y - 1, HELIPAD.y + 3, 'heli'); this.heliCollider.enabled = false;
    this.creature = new Creature({ nav: this.nav, coll: this.coll, rnd: this.rnd, doors: W.doors, groundY: (x, z, layer) => (layer === 1 ? UNDER_Y : this.coll.groundAt(x, z, terrainHeight(x, z) + 0.5).y), pickPatrol: (c) => this.director.pickPatrol(c), emit: (t, d) => this.onCreature(t, d) });
    this.model = new CreatureModel(R); for (const o of this.model.objects) this.dyn.push(o);
    this.creatureLight = { pos: [0, 0, 0], color: [1, 0.3, 0.12], range: 5, intensity: 0, priority: 6 };
    this.flareLight = { pos: [HELIPAD.x, HELIPAD.y + 0.6, HELIPAD.z], color: LIGHT.flare, range: 30, intensity: 0, priority: 30 };
    this.heliLight = { pos: [0, 0, 0], color: [1, 0.95, 0.85], range: 34, intensity: 0, priority: 30 };
    this.buildMs = Math.round(performance.now() - t0);
    this.resetWorld(); this.applySettings();
    this.input.onLockFail = () => { this.ui.veil(false); if (this.mode === 'play') this.ui.toast && this.ui.toast('Souris non capturée : maintenez le clic et glissez pour regarder.'); };
    this.input.onLockChange = (locked) => { if (!locked && this.mode === 'play' && !this.ui.modalOpen && !this.relocking) this.pause(); this.ui.veil(false); };
    addEventListener('keydown', (e) => { if (e.code === 'Escape' && (this.mode === 'pause') && this.ui.current === 'pause') { this.resume(); } });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'play') this.pause(); });
    this.mode = 'menu'; this.ui.show('menu');
    this.last = performance.now(); requestAnimationFrame((t) => this.frame(t));
  }

  // ---- lifecycle ----
  resetWorld() { // world objects back to their initial condition, then apply this.state on top
    const W = this.world, s = this.state;
    for (const p of W.pickups) { p.taken = s.taken.includes(p.id); p.visible = !p.taken; }
    for (const d of W.doors) {
      const sv = s.doors[d.id]; d.locked = d.lockedInit; d.broken = false; d.open = false; d.t = 0;
      if (sv) { if (sv.unlocked) d.locked = null; d.broken = !!sv.broken; d.open = !!sv.open || d.broken; d.t = d.open ? 1 : 0; }
      d.collider.enabled = !d.open; if (d.lockedInit) this.setDoorNav(d, !d.locked);
    }
    this.setGateNav(!!s.flags.transmitted); this.setHeliCollider(false);
    W.dyn.gate_n.slide = s.flags.transmitted ? 1 : 0; W.dyn.heli.visible = false; W.dyn.heli_rotor.visible = false;
    this.interact.reset(); this.interact.syncDyn(); this.director.restore();
    this.saveKey = progressKey(s); this.pendingSave = false; this.ui.clearTransient(); this.ui.setObjectives(s);
  }
  setDoorNav(d, walk) { this.nav.setRect(d.layer, d.cx - 0.6, d.cz - 0.6, d.cx + 0.6, d.cz + 0.6, walk); }
  setGateNav(open) { this.nav.setRect(0, GATE_N.x - 3, GATE_N.z - 0.6, GATE_N.x + 3, GATE_N.z + 0.6, open); }
  setHeliCollider(on) { this.heliCollider.enabled = on; }
  placePlayer() { const s = this.state.player, p = this.player; p.teleport(s.x, s.y, s.z, s.yaw); p.pitch = 0; p.health = s.health; p.battery = s.battery; p.stamina = s.stamina; p.light = s.light; p.crouched = false; p.crouchT = 0; p.shake = 0; p.dmgFx = 0; p.exhausted = false; p.frozen = false; p.died = false; }
  newGame() {
    clearSave(); this.state = newState(); const s = this.state.player; s.x = START.x; s.z = START.z; s.y = terrainHeight(START.x, START.z); s.yaw = START.yaw;
    this.placePlayer(); this.resetWorld(); this.mode = 'intro'; this.ui.show('intro'); this.ui.showHud(false); this.audio.init(); this.audio.resume();
  }
  continueGame() { const s = loadGame(); if (!s) return this.newGame(); this.state = s; this.placePlayer(); this.resetWorld(); this.audio.init(); this.audio.resume(); this.startPlay(); }
  begin() { this.audio.init(); this.audio.resume(); saveGame(this.snapshot()); this.startPlay(); this.tipLater('Suivez la route. [F] lampe · [Maj] courir · [C] s\'accroupir · [Tab] sac et journal', 2.5); }
  startPlay() { this.mode = 'play'; this.ui.show(null); this.ui.showHud(true); this.fadeT = 1; this.input.enabled = true; this.input.lock(); this.audio.resume(); }
  pause() { if (this.mode !== 'play') return; this.mode = 'pause'; this.ui.show('pause'); this.input.enabled = false; this.input.unlock(); }
  resume() { if (this.mode !== 'pause') return; this.ui.show(null); this.mode = 'play'; this.input.enabled = true; this.relock(); }
  relock() { this.relocking = true; this.input.lock(); setTimeout(() => { this.relocking = false; if (this.mode === 'play' && !this.input.locked && !this.input.noLock && !this.ui.modalOpen) this.ui.veil(true); }, 350); }
  reload() { const s = loadGame(); if (!s) return this.newGame(); const deaths = this.state.stats.deaths; this.state = s; this.state.stats.deaths = Math.max(s.stats.deaths, deaths); this.placePlayer(); this.resetWorld(); this.startPlay(); }
  quit() { this.mode = 'menu'; this.input.enabled = false; this.input.unlock(); this.ui.showHud(false); this.ui.closeModal(); this.ui.show('menu'); this.creature.sleep(); }
  die() {
    if (this.mode !== 'play') return; this.mode = 'dead'; this.state.stats.deaths++; this.audio.play('death'); this.input.enabled = false; this.input.unlock(); this.ui.closeModal();
    const saved = loadGame(); if (saved) { saved.stats.deaths = this.state.stats.deaths; saveGame(saved); }
    this.deadT = 0; this.ui.showHud(false); setTimeout(() => { if (this.mode === 'dead') this.ui.dead(DEATHS[Math.floor(Math.random() * DEATHS.length)]); }, 1600);
  }
  win() { if (this.mode !== 'play') return; this.mode = 'win'; this.audio.play('win'); this.input.enabled = false; this.input.unlock(); this.ui.showHud(false); this.winT = 0; clearSave(); const s = this.state; setTimeout(() => this.ui.win({ time: s.time, notes: s.notes.length, hits: s.stats.hits, decoys: s.stats.decoys, deaths: s.stats.deaths }), 2600); }
  onModal(open) { if (open) { this.input.unlock(); this.input.enabled = false; } else if (this.mode === 'play') { this.input.enabled = true; this.relock(); } }

  // ---- services used by interactions / director ----
  toast(t, cls) { this.ui.toast(t, cls); }
  tip(kind) { if (TIPS[kind]) this.ui.tip(TIPS[kind]); }
  tipLater(t, d) { setTimeout(() => { if (this.mode === 'play') this.ui.tip(t); }, d * 1000); }
  radio(key, delay = 0) { const r = RADIO[key]; if (r) this.ui.radio(r[0], r[1], delay); }
  flash(v) { this.flashV = Math.max(this.flashV, v); }
  openNote(id) { this.ui.note(id); }
  openKeypad(cb) { this.ui.keypad(cb); }
  openConsole() { this.ui.console(this.state); }
  transition(cb) { if (this.trans) return; this.trans = { t: 0, cb, done: false }; this.player.frozen = true; }
  noise(x, z, layer, radius, kind = 'player') {
    let r = radius;
    if (kind === 'player') { // a running generator covers footsteps close to it
      if (this.state.flags.power && layer === 0) { const d = Math.hypot(x - GEN_SHED.x0 - 4, z - GEN_SHED.z0 - 4); if (d < 16) r *= 0.45 + 0.55 * (d / 16); }
      this.noiseShown = Math.max(this.noiseShown, radius);
    }
    this.creature.hear({ x, z, layer, radius: r, kind });
  }
  onCreature(type, d) {
    const c = this.creature, A = this.audio, pos = { x: c.pos.x, y: c.pos.y + 1.5, z: c.pos.z, ref: 10, max: 90 };
    switch (type) {
      case 'alert': A.play('screech', pos, 1); break;
      case 'attack': A.play('swipe', pos, 1); break;
      case 'hit': this.player.damage(d.damage, d.fx, d.fz); this.state.stats.hits++; A.play('hurt'); this.flash(0.25); if (this.player.health <= 0) this.die(); break;
      case 'lost': A.play('rattle', pos, 1); break;
      case 'bash': A.play('bash', pos, 1); break;
      case 'doorBroken': { d.broken = true; d.open = true; d.collider.enabled = false; this.state.doors[d.id] = { open: true, unlocked: !d.locked, broken: true }; A.play('crash', pos, 1); if (Math.hypot(this.player.pos.x - d.cx, this.player.pos.z - d.cz) < 14) this.toast(MSG.doorBroken); break; }
      case 'step': A.play('cstep', { ...pos, y: c.pos.y, ref: d.run ? 9 : 6, max: 45 }, d.run ? 1 : 0.6); break;
      case 'state': if (d.state === ST.RECOVER && d.prev === ST.INVESTIGATE) A.play('moan', pos, 0.8); break;
    }
  }
  snapshot() { const p = this.player, s = this.state; s.player = { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, health: p.health, battery: p.battery, stamina: p.stamina, light: p.light }; return s; }
  checkpoint(force) {
    if (this.mode !== 'play' || this.state.flags.won) return; // never write a save over a finished or dead run
    const k = progressKey(this.state); if (k !== this.saveKey) { this.saveKey = k; this.pendingSave = true; }
    if (!this.pendingSave && !force) return;
    const st = this.creature.state; if (!force && (st === ST.CHASE || st === ST.ATTACK || st === ST.ALERT || this.player.health <= 0 || this.trans)) return;
    this.pendingSave = false; if (saveGame(this.snapshot())) { this.ui.saved(); this.audio.play('checkpoint', null, 0.6); }
  }

  // ---- simulation ----
  step(dt) {
    const p = this.player, s = this.state, inp = this.input, c = this.creature;
    if (inp.locked || inp.noLock) p.look(inp.dx, inp.dy, this.settings);
    p.update(dt, inp, this.settings); s.time += dt;
    if (p.toggled) { p.toggled = false; this.audio.play('click'); }
    if (p.died) { p.died = false; this.toast('La pile est vide.'); }
    p.camera(this.settings, this.cam);
    const tgt = p.frozen ? null : this.interact.find(this.cam);
    if (!p.frozen) {
      if (inp.pressed('KeyE')) this.interact.use();
      if (inp.pressed('KeyG')) this.interact.throwDecoy(this.cam);
      if (inp.pressed('KeyR')) { s.player.battery = p.battery; const r = useBattery(s); p.battery = s.player.battery; this.toast(r === 'ok' ? MSG.battOk : r === 'full' ? MSG.battFull : MSG.battNone); if (r === 'ok') { this.audio.play('click'); p.light = true; } }
      if (inp.pressed('KeyH')) { s.player.health = p.health; const r = useMedkit(s); p.health = s.player.health; this.toast(r === 'ok' ? MSG.medOk : r === 'full' ? MSG.medFull : MSG.medNone); if (r === 'ok') this.audio.play('heal'); }
      if (inp.pressed('Tab')) this.ui.inventory(s);
      if (inp.pressed('Escape') && !inp.locked) this.pause();
    }
    this.prompt = tgt ? tgt.prompt : '';
    // ladders / fades
    if (this.trans) { const T = this.trans; T.t += dt; if (!T.done && T.t >= 0.32) { T.done = true; T.cb(); } if (T.t >= 0.75) { this.trans = null; p.frozen = false; } }
    // doors
    for (const d of this.world.doors) { const tg = d.open ? 1 : 0; if (d.t !== tg) d.t = clamp(d.t + Math.sign(tg - d.t) * dt * (d.broken ? 6 : 2.6), 0, 1); const e = d.t * d.t * (3 - 2 * d.t); mat4.trs(d.matrix, d.x, d.y, d.z, d.rot + d.swing * e); }
    this.director.update(dt); this.interact.updateDecoys(dt);
    c.update(dt, { x: p.pos.x, y: p.pos.y, z: p.pos.z, layer: p.layer, crouched: p.crouched, lightOn: p.light && p.battery > 0, hidden: false });
    // receiver interference: distance to the thing, halved through a floor
    let I = 0; if (c.active) { const d = Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z); I = clamp(1 - d / 40, 0, 1) * (c.layer === p.layer ? 1 : 0.5); if (c.state === ST.CHASE || c.state === ST.ATTACK) I = Math.max(I, 0.55); }
    this.interference = damp(this.interference, I, 4, dt);
    const hunt = c.state === ST.CHASE || c.state === ST.ATTACK || c.state === ST.ALERT;
    this.tension = damp(this.tension, hunt ? 1 : Math.max(this.interference * 0.9, s.phase >= 3 ? 0.45 : s.phase >= 1 ? 0.18 : 0.06), hunt ? 3 : 0.6, dt);
    this.noiseShown = Math.max(0, this.noiseShown - dt * 16);
    this.checkpoint(false);
    if (p.health <= 0) this.die();
  }
  // run the simulation without rendering (used by automated tests to fast-forward)
  advance(seconds, hz = 60) { const dt = 1 / hz; let n = Math.round(seconds * hz); while (n-- > 0 && this.mode === 'play' && !this.ui.modalOpen) { this.step(dt); this.input.endFrame(); } }

  updateZone(dt) {
    const p = this.cam.pos, inB = p[0] > BUILDING.x0 && p[0] < BUILDING.x1 && p[2] > BUILDING.z0 && p[2] < BUILDING.z1 && p[1] > -1.5 && p[1] < 4.5, under = isUnder(p[0], p[1], p[2]);
    this.zone.in = damp(this.zone.in, inB ? 1 : 0, 3.5, dt); this.zone.under = damp(this.zone.under, under ? 1 : 0, 3.5, dt);
    const e = this.env, a = this.zone.in, b = this.zone.under, o = Math.max(0, 1 - a - b), mixv = (k) => { for (let i = 0; i < 3; i++) e[k][i] = ENV.out[k][i] * o + ENV.in[k][i] * a + ENV.under[k][i] * b; };
    mixv('fogColor'); mixv('ambSky'); mixv('ambGnd'); mixv('moonColor');
    for (const k of ['fogDensity', 'skyVis', 'dust']) e[k] = ENV.out[k] * o + ENV.in[k] * a + ENV.under[k] * b;
    e.power = damp(e.power, this.state.flags.power ? 1 : 0, 2, dt); e.brightness = this.settings.brightness;
    const hideOut = under && p[1] < -3.2; for (const m of this.statics) m.hidden = hideOut ? m.chunk : (m.under && p[1] > 6);
    e.drawDist = a > 0.85 ? 50 : 0; // inside the building only what the windows can show is drawn
    this.outdoor = o;
  }
  collectLights() {
    const t = this.time, power = this.state.flags.power, out = (this.lights = this.lights || []); out.length = 0;
    for (const l of this.world.lights) {
      let on = l.group === 'always' || (l.group === 'grid' && power && !l.broken), k = 1;
      if (l.group === 'beacon') { const ph = (t % 2.4) / 2.4; on = ph < 0.42; k = power ? 1 : 0.55; }
      if (on && l.flicker) { const n = Math.sin(t * 13.1 + l.seed) * Math.sin(t * 7.3 + l.seed * 1.7) * Math.sin(t * 29 + l.seed * 3.1); if (n > 1 - l.flicker * 1.3) k *= 0.15; else k *= 0.92 + 0.08 * Math.sin(t * 40 + l.seed); }
      l.intensity = on ? l.base * k * (l.group === 'grid' ? this.env.power : 1) : 0;
      if (l.intensity > 0.01) out.push(l);
    }
    const c = this.creature;
    if (c.active) { const h = this.model.headPos(this.creatureLight.pos); this.creatureLight.intensity = this.model.ember * 0.5; this.creatureLight.color[1] = this.model.ember > 1 ? 0.12 : 0.4; void h; out.push(this.creatureLight); }
    for (const d of this.interact.decoys) if (d.tint[3] > 0.05) out.push({ pos: [d.x, d.y + 0.2, d.z], color: LIGHT.screen, range: 4, intensity: d.tint[3] * 0.8, priority: 3 });
    if (this.state.flags.flares) { this.flareLight.intensity = 2.6 + Math.sin(t * 37) * 0.5 + Math.sin(t * 13) * 0.4; out.push(this.flareLight); }
    const h = this.director.heli; if (h.state !== 'away' && this.mode !== 'menu') { this.heliLight.pos[0] = h.x; this.heliLight.pos[1] = h.y - 2; this.heliLight.pos[2] = h.z; this.heliLight.intensity = 2.4; out.push(this.heliLight); }
    return out;
  }

  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    const raw = (now - this.last) / 1000; this.last = now; const dt = Math.min(0.05, Math.max(0.0005, raw)); this.time += dt;
    const F = this.fps; F.t += raw; F.n++; if (F.t >= 0.5) { F.v = F.n / F.t; if (this.mode === 'play' && F.samples.length < 2400) F.samples.push(F.v); F.t = 0; F.n = 0; }
    const p = this.player, ui = this.ui;
    if (this.mode === 'play' && !ui.modalOpen) { this.step(dt); }
    else if (this.mode === 'menu' || this.mode === 'intro' || this.mode === 'loading') this.menuCamera();
    else if (this.mode === 'dead') { this.deadT += dt; this.cam.roll = damp(this.cam.roll, 0.5, 1.5, dt); this.cam.pos[1] = damp(this.cam.pos[1], p.pos.y + 0.35, 2.5, dt); this.creature.update(dt * 0.4, { x: p.pos.x, y: p.pos.y, z: p.pos.z, layer: p.layer, crouched: true, lightOn: false, hidden: true }); }
    else if (this.mode === 'win') { this.winT += dt; const h = this.director.heli; h.y += dt * 3.2; h.rotor += dt * 26; mat4.trs(this.world.dyn.heli.matrix, h.x, h.y, h.z, h.yaw); mat4.trs(this.world.dyn.heli_rotor.matrix, h.x, h.y + 1.45, h.z, h.rotor); this.cam.pos[0] = h.x; this.cam.pos[1] = h.y + 0.4; this.cam.pos[2] = h.z + 0.6; this.cam.pitch = damp(this.cam.pitch, -0.75, 0.8, dt); this.cam.roll = 0; this.creature.update(dt, { x: HELIPAD.x, y: HELIPAD.y, z: HELIPAD.z, layer: 0, crouched: false, lightOn: true, hidden: true }); if (this.winT < 0.1 && this.creature.active) this.creature.investigate(HELIPAD.x, HELIPAD.z, 0, 0); }
    this.model.update(dt, this.creature);
    this.updateZone(dt);
    // flashlight
    if (this.mode === 'menu' || this.mode === 'intro' || this.mode === 'loading') { const s = this.spot, c = this.cam; s.pos[0] = c.pos[0] + 0.3; s.pos[1] = c.pos[1] - 0.25; s.pos[2] = c.pos[2]; const sw = Math.sin(this.time * 0.21) * 0.16; s.dir[0] = -Math.sin(c.yaw + sw); s.dir[1] = -0.03 + Math.sin(this.time * 0.33) * 0.03; s.dir[2] = -Math.cos(c.yaw + sw); s.intensity = 1.5; }
    else if (this.mode === 'win') this.spot.intensity = 0; else p.spot(this.cam, this.spot);
    // post fx
    const fx = this.fx; const fadeTarget = this.mode === 'dead' ? Math.min(1, this.deadT / 1.4) : this.mode === 'win' ? clamp((this.winT - 1.2) / 1.6, 0, 1) : this.trans ? (this.trans.t < 0.32 ? this.trans.t / 0.32 : 1 - (this.trans.t - 0.32) / 0.43) : 0;
    this.fadeT = this.mode === 'play' && !this.trans ? Math.max(0, this.fadeT - dt * 0.7) : this.fadeT; fx.fade = 1 - clamp(Math.max(fadeTarget, this.mode === 'play' ? this.fadeT : 0), 0, 1);
    const inMenu = this.mode === 'menu' || this.mode === 'intro';
    fx.interference = inMenu ? 0.06 : clamp(this.interference * this.interference * 1.1, 0, 1) * (this.settings.reduceMotion ? 0.4 : 1); fx.damage = p.dmgFx; fx.health = this.mode === 'play' || this.mode === 'dead' ? p.health / 100 : 1; fx.grain = 0.05 + this.interference * 0.06;
    this.flashV = Math.max(0, this.flashV - dt * 1.6); fx.flash = this.flashV;
    // pickups glint so they can be found in the dark
    const gl = 0.03 + 0.03 * Math.sin(this.time * 3); for (const pk of this.world.pickups) { pk.visible = !pk.taken; pk.tint[3] = gl; }
    this.renderer.render({ camera: this.cam, time: this.time, statics: this.statics, dynamics: this.frameDyn(), lights: this.collectLights(), spot: this.spot, env: this.env, fx });
    // HUD + audio
    if (this.mode === 'play') {
      ui.setHud({ health: p.health, stamina: p.stamina, exhausted: p.exhausted, battery: p.battery, light: p.light && p.battery > 0, noise: this.noiseShown, crouched: p.crouched, sprinting: p.sprinting, inv: this.state.inv, prompt: ui.modalOpen || p.frozen ? '' : this.prompt, interference: this.interference, time: this.time, evac: this.state.flags.transmitted ? this.state.evac : -1 });
      ui.setObjectives(this.state);
    }
    ui.update(dt);
    this.audio.setListener(this.cam.pos[0], this.cam.pos[1], this.cam.pos[2], this.cam.yaw);
    const c = this.creature, playing = this.mode === 'play' || this.mode === 'dead' || this.mode === 'win', gd = Math.hypot(p.pos.x - GEN_SHED.x0 - 4, p.pos.z - GEN_SHED.z0 - 4, (p.pos.y) * 3), hd = this.director.heliDist(), fd = Math.hypot(p.pos.x - HELIPAD.x, p.pos.z - HELIPAD.z);
    this.audio.update(dt, {
      outdoor: this.outdoor, under: this.zone.under, interior: this.zone.in, hum: playing && this.state.flags.power ? Math.max(this.zone.in, this.zone.under * 0.7) : 0, water: this.zone.under > 0.5 && p.surface === 'water' ? 1 : 0,
      interference: inMenu ? 0.12 : playing ? this.interference : 0, tension: inMenu ? 0.35 : playing ? this.tension : 0, chase: playing && (c.state === ST.CHASE || c.state === ST.ATTACK) ? 1 : 0,
      fear: playing ? clamp(this.interference * 1.3 - 0.35, 0, 1) : 0, lowHealth: playing && p.health < 45 ? 1 - p.health / 60 : 0, dead: this.mode === 'dead',
      gen: playing && this.state.flags.power ? clamp(9 / (9 + gd), 0, 1) * (gd > 120 ? 0 : 1) : 0, heli: playing ? clamp(26 / (26 + hd), 0, 1) * (hd > 400 ? 0 : 1) : 0, flare: playing && this.state.flags.flares ? clamp(8 / (8 + fd), 0, 1) : 0,
      creature: playing && c.active ? { active: true, x: c.pos.x, y: c.pos.y, z: c.pos.z, state: c.state } : null,
    });
    this.input.endFrame();
  }
  frameDyn() { const a = (this._dyn = this._dyn || []); a.length = 0; for (const d of this.dyn) a.push(d); for (const d of this.interact.decoys) a.push(d); return a; }
  menuCamera() { const t = this.time, c = this.cam; c.pos[0] = 4.2 + Math.sin(t * 0.07) * 0.5; c.pos[1] = 1.75 + Math.sin(t * 0.11) * 0.05; c.pos[2] = 27.5 + Math.cos(t * 0.05) * 0.5; c.yaw = 0.62 + Math.sin(t * 0.06) * 0.05; c.pitch = 0.07; c.roll = 0; c.fov = 1.0; }

  // measured numbers only: frames per second averaged over half-second windows while playing
  perf() { const s = this.fps.samples.slice().sort((a, b) => a - b), n = s.length; return { samples: n, avg: n ? s.reduce((a, b) => a + b, 0) / n : 0, p05: n ? s[Math.floor(n * 0.05)] : 0, min: n ? s[0] : 0, now: this.fps.v, draws: this.renderer.stats.draws, tris: this.renderer.stats.tris, quality: this.settings.quality, size: [this.canvas.width, this.canvas.height], buildMs: this.buildMs }; }
}
function norm(v) { const l = Math.hypot(...v); return v.map((x) => x / l); }

const game = new Game(); window.__game = game; window.__tls = { NOTES, QUALITY, ST, lerp };
const fail = (e) => { console.error(e); };
addEventListener('error', (e) => fail(e.error || e.message));
setTimeout(() => { try { game.init(); } catch (e) { fail(e); } }, 30);
