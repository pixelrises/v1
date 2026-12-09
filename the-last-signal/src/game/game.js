// Game orchestrator: owns world, player, creature, doors, items and progression; builds the render
// scene each frame; talks to the UI and audio layers through small interfaces.
import { buildWorld } from '../world/world.js';
import { generateTextureLayersAsync } from '../render/textures.js';
import { Renderer } from '../render/renderer.js';
import { ITEM_MODELS } from '../world/props.js';
import { T } from '../render/geometry.js';
import { mat4, clamp, dist, damp, lerp, norm } from '../core/math.js';
import { SPOTS, UG, inRect, COMPOUND, PLATEAU, HELIPAD, HOLES } from '../world/layout.js';
import { UNDERGROUND_Y } from '../world/builder.js';
import { Player } from '../player/player.js';
import { Doors } from './doors.js';
import { Creature, regionOf } from '../ai/creature.js';
import { CreatureRig } from '../ai/creatureRig.js';
import { PICKUPS, helicopterGeo, rotorGeo, viewFlashlightGeo } from './content.js';
import { NOTES, RADIO, STAGES, STAGE, ITEM_INFO } from './story.js';
import { Inventory, DIFFICULTY, SAVE_KEY, serializeSave, parseSave } from './state.js';

const REACH = 2.4;
const SURVIVE_TIME = 85;
const TRANSMIT_TIME = 24;
const RELAY_CODE = [3, 1, 4, 2];

export class Game {
  constructor({ canvas, ui, audio, input, settings, storage, test = false }) {
    this.canvas = canvas; this.ui = ui; this.audio = audio; this.input = input; this.settings = settings; this.storage = storage; this.test = test;
    this.state = 'boot'; this.time = 0; this.realTime = 0; this.frameTimes = [];
    this.noiseMeter = 0; this.fear = 0; this.fade = 1; this.static = 0;
  }

  // ---------- Loading ----------
  async load(onProgress = () => {}) {
    onProgress(0.02, 'Initialising renderer');
    this.renderer = new Renderer(this.canvas);
    this.applySettings(this.settings);
    onProgress(0.05, 'Generating textures');
    const layers = await generateTextureLayersAsync((p) => onProgress(0.05 + p * 0.35, 'Generating textures'));
    this.renderer.uploadTextures(layers);
    await new Promise((r) => setTimeout(r, 0));
    onProgress(0.42, 'Growing the forest');
    const stages = { terrain: 0.45, underground: 0.5, compound: 0.55, ridge: 0.58, forest: 0.72, terrainMesh: 0.8, nav: 0.86 };
    this.world = buildWorld((k) => onProgress(stages[k] || 0.8, 'Building the world'));
    await new Promise((r) => setTimeout(r, 0));
    onProgress(0.88, 'Uploading geometry');
    this.renderer.setStaticChunks(this.world.chunks);
    // portals between the surface and the underground (both levels are drawn near them only)
    const es = this.world.exitStair;
    this.renderer.setInteriors([{ ...SPOTS.tech, dist: 55 }]);
    this.renderer.setPortals([...HOLES, ...(es ? [{ minX: es.x0 - 4, maxX: es.x1 + 4, minZ: es.z0 - 2, maxZ: es.z1 + 2 }] : [])], UNDERGROUND_Y);
    this.world.chunks = null; // free CPU copies
    onProgress(0.94, 'Waking things up');
    this._initDynamic();
    onProgress(1, 'Ready');
    this.state = 'menu';
  }

  _initDynamic() {
    const R = this.renderer, W = this.world;
    this.doors = new Doors(W, R, W.nav);
    this.rig = new CreatureRig(R);
    this.itemMeshes = {}; for (const k in ITEM_MODELS) this.itemMeshes[k] = R.createMesh(ITEM_MODELS[k]());
    this.pickups = PICKUPS.map((p) => {
      const a = W.anchors[p.anchor]; if (!a) { console.warn('missing anchor', p.anchor); return null; }
      const o = p.ofs || [0, 0, 0];
      const pos = [a.pos[0] + o[0], a.pos[1] + o[1], a.pos[2] + o[2]];
      const model = T(pos, p.ry || 0, 1, p.rx || 0, p.rz || 0);
      return { ...p, pos, obj: { mesh: this.itemMeshes[p.model], model, visible: true, castShadow: false, tint: [1, 1, 1], bsphere: [pos[0], pos[1], pos[2], 0.5] } };
    }).filter(Boolean);
    this.groupObjs = {};
    for (const name in W.groups) { const g = W.groups[name]; if (!g.idx.length) continue; this.groupObjs[name] = { mesh: R.createMesh(g), model: mat4.create(), visible: true, castShadow: false, emissive: 1, tint: [1, 1, 1] }; }
    this.vmFlash = { mesh: R.createMesh(viewFlashlightGeo()), model: mat4.create(), visible: false, viewmodel: true, castShadow: false, tint: [1, 1, 1] };
    this.bottleObj = { mesh: this.itemMeshes.bottle, model: mat4.create(), visible: false, castShadow: false };
    this.heli = { body: { mesh: R.createMesh(helicopterGeo()), model: mat4.create(), visible: false, castShadow: true, bsphere: [0, 0, 0, 8] }, rotor: { mesh: R.createMesh(rotorGeo()), model: mat4.create(), visible: false, castShadow: false, bsphere: [0, 0, 0, 8] } };
    this.heliLight = { pos: [0, -100, 0], color: [1, 0.95, 0.85], radius: 30, intensity: 0, on: false };
    this.heliGlow = { pos: [0, -100, 0], color: [1, 0.95, 0.85], size: 1.3, intensity: 0, on: false, fogScale: 0.2 };
    this.world.lights.push(this.heliLight); this.world.glows.push(this.heliGlow);
    this.dynamicStatic = [...this.doors.objects(), ...Object.values(this.groupObjs), ...this.pickups.map((p) => p.obj), ...this.rig.objects, this.bottleObj, this.heli.body, this.heli.rotor, this.vmFlash];
    this.scene = {
      time: 0, wind: 1, moonDir: norm([-0.42, 0.62, 0.66]), moonColor: [0.15, 0.18, 0.26],
      flashlight: { on: false, pos: [0, 0, 0], dir: [0, 0, -1], color: [1.0, 0.9, 0.74], intensity: 5, coneOuter: Math.cos(0.42), coneInner: Math.cos(0.2), range: 32, beam: 1 },
      lights: this.world.lights, glows: this.world.glows, dynamic: this.dynamicStatic,
      ambSky: [0.03, 0.036, 0.055], ambGround: [0.012, 0.012, 0.014], fogColor: [0.02, 0.025, 0.035], fog: [0.025, 0.4, 2], skyBright: 1,
      post: { exposure: 1.2, fear: 0, damage: 0, fade: 1, gamma: 1, grain: 0.06, health: 1, static: 0 },
    };
    this.flashDir = [0, 0, -1];
    this._buildInteractables();
  }

  applySettings(s) {
    this.settings = s;
    if (this.renderer) { this.renderer.setQuality(s.quality); }
    this.audio?.apply(s);
  }

  // ---------- Session ----------
  newGame() {
    this.storage?.removeItem(SAVE_KEY);
    this._reset({ stage: 0, flags: {}, inventory: {}, picked: [], notes: [], doors: null, player: { pos: [SPOTS.start[0], 0, SPOTS.start[1]], yaw: 0.08, health: 100, battery: 0 }, stats: { time: 0, deaths: 0, notes: 0, chases: 0 }, difficulty: this.settings.difficulty });
    this.radio(RADIO.intro, 2.5);
    this.ui.objective(STAGES[0]);
  }
  hasSave() { return !!parseSave(this.storage?.getItem(SAVE_KEY)); }
  continueGame() { const s = parseSave(this.storage?.getItem(SAVE_KEY)); if (!s) return false; this._reset(s); this.toast('Checkpoint loaded'); return true; }
  retry() { const s = this.checkpoint || parseSave(this.storage?.getItem(SAVE_KEY)); if (!s) { this.newGame(); return; } s.stats = { ...s.stats, deaths: this.stats?.deaths || 0 }; this._reset(JSON.parse(JSON.stringify(s))); }

  _reset(s) {
    this.stage = s.stage; this.flags = { ...s.flags }; this.inv = new Inventory(s.inventory);
    this.picked = new Set(s.picked); this.notesRead = s.notes.slice(); this.stats = { time: 0, deaths: 0, notes: 0, chases: 0, ...s.stats };
    this.diff = DIFFICULTY[s.difficulty || this.settings.difficulty] || DIFFICULTY.normal; this.difficultyName = s.difficulty || this.settings.difficulty;
    for (const p of this.pickups) p.obj.visible = !this.picked.has(p.id);
    // doors: defaults then saved state
    for (const d of this.doors.list) { d.locked = d.lock !== 'none'; this.doors.setOpen(d, false, true); }
    if (s.doors) this.doors.restore(s.doors);
    this.player = new Player(this.world);
    this.player.spawn(s.player.pos, s.player.yaw); this.player.health = s.player.health; this.player.battery = s.player.battery;
    this.player.hasFlashlight = this.stage > STAGE.gear;
    this.creature = new Creature(this.world, this.world.nav, this.diff);
    this.thrown = null; this.noises = []; this.radioQueue = []; this.subT = 0; this.puzzle = null; this.hold = null;
    this.transmitT = this.flags.transmitted ? TRANSMIT_TIME : 0; this.surviveT = 0; this.heliT = 0;
    this.audio?.stopAllLoops();
    this._creatureForStage(true);
    this.checkpoint = JSON.parse(this._snapshot());
    this.state = 'playing'; this.fade = 1; this.deadT = 0; this.time = 0;
    this.ui.objective(STAGES[this.stage], this._objectiveExtra());
    this.ui.closeAll?.();
  }
  _snapshot() {
    return serializeSave({ stage: this.stage, flags: this.flags, inventory: this.inv.toJSON(), picked: [...this.picked], notes: this.notesRead, doors: this.doors.serialize(), player: this.player.serialize(), stats: this.stats, difficulty: this.difficultyName });
  }
  saveCheckpoint(label = 'Checkpoint saved') {
    const raw = this._snapshot(); this.checkpoint = JSON.parse(raw);
    try { this.storage?.setItem(SAVE_KEY, raw); } catch { /* storage full or disabled */ }
    this.ui.saving?.(label);
  }

  setStage(id, opts = {}) {
    const i = typeof id === 'number' ? id : STAGE[id];
    if (i <= this.stage && !opts.force) return;
    this.stage = i; this.ui.objective(STAGES[i], this._objectiveExtra());
    if (!opts.silent) this.audio?.play('signal');
    if (opts.save !== false && !['survive', 'board', 'done'].includes(STAGES[i].id)) this.saveCheckpoint();
  }
  _objectiveExtra() {
    if (STAGES[this.stage]?.id === 'repairs') return [`${this.flags.relay ? '✓' : '○'} Reset relay B2 (sub-level, via the stair room)`, `${this.flags.mast ? '✓' : '○'} Realign the mast (panel at the mast base)`];
    if (STAGES[this.stage]?.id === 'power') return [`${this.flags.fuel ? '✓' : '○'} Refuel the generator`, `${this.flags.fuse ? '✓' : '○'} Replace the main fuse`];
    return null;
  }
  refreshObjective() { this.ui.objective(STAGES[this.stage], this._objectiveExtra()); }

  // Creature presence per stage (after loading a checkpoint or a stage change)
  _creatureForStage(onLoad = false) {
    const c = this.creature; const st = STAGES[this.stage].id;
    if (STAGE[st] < STAGE.door && !this.flags.generator) { c.despawn(); return; }
    if (onLoad) {
      const region = regionOf(this.player.pos);
      if (!c.relocate(this.player, region === 'forest' ? 'compound' : region, true)) c.relocate(this.player, 'compound', true);
      c.setState('patrol');
    }
    c.mode = st === 'survive' || st === 'board' ? 'frenzy' : 'normal';
  }

  // ---------- Messaging ----------
  toast(t) { this.ui.toast(t); }
  radio(lines, delay = 0) { let d = delay; for (const [who, text] of lines) { this.radioQueue.push({ at: this.time + d, who, text }); d += Math.max(2.8, text.length * 0.065); } }
  noise(pos, radius, kind, fromPlayer = false, lure = false) {
    const n = { pos: pos.slice(), radius, kind, fromPlayer, lure };
    if (fromPlayer) this.noiseMeter = Math.max(this.noiseMeter, radius);
    this.creature?.hear(n, this.player);
  }

  // ---------- Interactables ----------
  _buildInteractables() {
    const A = this.world.anchors; const G = this;
    const list = [];
    const add = (o) => { list.push(o); return o; };
    // pickups
    for (const p of this.pickups) add({
      id: p.id, pos: p.pos, kind: 'pickup', pickup: p,
      prompt: () => (this.picked.has(p.id) ? null : p.note ? `Read: ${NOTES[p.note].title}` : `Take ${ITEM_INFO[p.item].name}${(p.n || 1) > 1 ? ` ×${p.n}` : ''}`),
      act: () => this.takePickup(p),
    });
    // truck cab: flashlight + work order
    add({ id: 'truck', pos: A.truckDoor.pos, prompt: () => (this.stage === STAGE.gear ? 'Search the glovebox' : null), act: () => {
      this.player.hasFlashlight = true; this.player.battery = 85; this.inv.add('battery', 1);
      this.audio.play('pickup'); this.toast('Flashlight  ·  [' + this.input.label('flashlight') + '] toggle');
      this.readNote('workorder'); this.setStage('reach');
    } });
    // compound gate (chained from inside)
    add({ id: 'gateChain', pos: A.gateOutside.pos, prompt: () => (this.doors.get('gateW').open ? null : 'Gate'), act: () => {
      this.audio.play('gate', A.gateChain.pos); this.noise(A.gateChain.pos, 12, 'gate', true);
      this.toast(this.player.pos[2] < -36 ? 'Chained from this side. The release lever is in the guard booth.' : 'Chained shut from the inside. The fence must have a gap somewhere.');
    } });
    add({ id: 'gateLever', pos: A.gateLever.pos, prompt: () => (this.doors.get('gateW').open ? null : 'Pull gate release'), hold: 0.8, act: () => {
      for (const id of ['gateW', 'gateE']) { const d = this.doors.get(id); this.doors.unlock(d); this.doors.setOpen(d, true); }
      this.audio.play('gate', A.gateChain.pos); this.noise(A.gateChain.pos, 22, 'gate', true); this.flags.gate = true; this.toast('Main gate released — a shortcut to the road.');
    } });
    // generator chain
    add({ id: 'fuseBox', pos: A.fuseBox.pos, prompt: () => (this.flags.fuse ? null : this.inv.has('fuse') ? 'Insert main fuse' : 'Fuse box (main fuse missing)'), act: () => {
      if (!this.inv.has('fuse')) { this.audio.play('locked', A.fuseBox.pos); this.toast('The 400 A slot is empty. Check the maintenance tag.'); return; }
      this.inv.remove('fuse'); this.flags.fuse = true; this.audio.play('clunk', A.fuseBox.pos); this.refreshObjective();
    } });
    add({ id: 'generator', pos: A.generator.pos, hold: () => (this.flags.fuel && this.flags.fuse ? 0.9 : this.inv.has('jerrycan') ? 2.2 : 0), prompt: () => {
      if (this.flags.generator) return null;
      if (!this.flags.fuel) return this.inv.has('jerrycan') ? 'Refuel generator' : 'Generator (tank empty)';
      if (!this.flags.fuse) return 'Generator (no fuse)';
      return `Pull starter cord (${this.flags.pulls || 0}/3)`;
    }, act: () => this.useGenerator() });
    // keypad
    add({ id: 'keypad', pos: A.keypad.pos, prompt: () => (this.doors.get('frontDoor').locked ? 'Use keypad' : null), act: () => {
      if (!this.flags.power) { this.audio.play('locked', A.keypad.pos); this.toast('The keypad is dead. No power.'); return; }
      this.openPuzzle('keypad');
    } });
    // uplink console
    add({ id: 'uplink', pos: A.uplink.pos, prompt: () => {
      if (!this.flags.power) return 'Uplink console (no power)';
      const st = STAGES[this.stage].id;
      if (st === 'console') return 'Check the uplink console';
      if (st === 'repairs') return 'Uplink console — status';
      if (st === 'transmit' && !this.flags.transmitting) return 'Transmit distress call';
      return null;
    }, act: () => this.useConsole() });
    // mast alignment panel
    add({ id: 'mastPanel', pos: A.mastPanel.pos, prompt: () => (this.flags.mast ? null : this.flags.power ? 'Mast alignment panel' : 'Mast panel (no power)'), act: () => {
      if (!this.flags.power) { this.audio.play('locked', A.mastPanel.pos); return; }
      if (this.stage < STAGE.repairs) { this.toast('Readings mean nothing yet. Check the uplink console first.'); return; }
      this.openPuzzle('dial');
    } });
    // relay cabinet
    add({ id: 'relayPanel', pos: A.relayPanel.pos, prompt: () => (this.flags.relay ? null : 'Relay cabinet'), act: () => this.openPuzzle('breakers') });
    // beacon & helicopter
    add({ id: 'beacon', pos: A.beacon.pos, prompt: () => (STAGES[this.stage].id === 'beacon' ? 'Light the landing beacon' : STAGES[this.stage].id === 'evac' ? 'Landing beacon (call for rescue first)' : null), hold: 1.2, act: () => this.lightBeacon() });
    add({ id: 'board', pos: [HELIPAD.x, PLATEAU.h + 1.2, HELIPAD.z], radius: 6, prompt: () => (STAGES[this.stage].id === 'board' ? 'Board the helicopter' : null), act: () => this.victory() });
    // doors
    for (const d of this.doors.list) {
      if (d.lock === 'lever' || d.lock === 'transmit') continue; // operated elsewhere
      add({ id: 'door_' + d.id, door: d, pos: this.doors.center(d), radius: 2.6, prompt: () => this._doorPrompt(d), act: () => this._useDoor(d) });
    }
    // lockers
    for (const h of this.world.hidingSpots) add({ id: 'hide_' + h.id, spot: h, pos: [h.pos[0], h.pos[1] + 1.1, h.pos[2]], prompt: () => (this.player.hidden ? null : 'Hide in locker'), act: () => this.hide(h) });
    this.interactables = list;
  }
  _doorPrompt(d) {
    if (d.open) return d.lock === 'relay' ? null : 'Close door';
    if (!d.locked) return 'Open door';
    if (d.lock === 'keypad') return null; // keypad itself is the interaction
    if (d.lock === 'key' || d.lock === 'keycard') return this.inv.has(d.keyItem) ? `Unlock (${ITEM_INFO[d.keyItem].name})` : 'Locked';
    if (d.lock === 'relay') return 'Service gate (locked)';
    return 'Locked';
  }
  _useDoor(d) {
    const c = this.doors.center(d);
    if (d.locked) {
      if ((d.lock === 'key' || d.lock === 'keycard') && this.inv.has(d.keyItem)) {
        this.doors.unlock(d); this.audio.play(d.lock === 'keycard' ? 'accept' : 'clunk', c);
        if (d.lock === 'keycard') this.toast('Access granted — B2'); else this.toast('Unlocked');
      } else {
        this.audio.play('locked', c);
        if (d.lock === 'keycard') this.toast('A card reader. "B2 — AUTHORISED STAFF".');
        else if (d.lock === 'key') this.toast('Locked. A brass plate reads "M. HALE".');
        else if (d.lock === 'relay') this.toast('Service gate. Interlocked with the relay — it opens when the relay is restarted.');
        return;
      }
    }
    // keep the player from closing a door into themselves
    this.doors.setOpen(d, !d.open); this.audio.play('doorOpen', c);
    this.noise(c, d.style === 'wood' ? 5 : 7, 'door', true);
  }

  takePickup(p) {
    if (this.picked.has(p.id)) return;
    this.picked.add(p.id); p.obj.visible = false;
    if (p.note) { this.readNote(p.note); this.stats.notes++; }
    if (p.item) {
      const n = p.n || 1; this.inv.add(p.item, n); this.audio.play('pickup');
      this.toast(`${ITEM_INFO[p.item].name}${n > 1 ? ` ×${n}` : ''}`);
      if (p.item === 'jerrycan' || p.item === 'fuse') this.refreshObjective();
      if (p.item === 'battery' && this.player.battery < 20) this.toast(`Press [${this.input.label('reload')}] to swap the battery`);
    }
  }
  readNote(id) {
    if (!this.notesRead.includes(id)) this.notesRead.push(id);
    this.audio.play('paper'); this.state = 'note'; this.ui.openNote(NOTES[id], () => { this.state = 'playing'; });
    this.input.unlock?.();
  }

  useGenerator() {
    const A = this.world.anchors; const pos = A.generator.pos;
    if (this.flags.generator) return;
    if (!this.flags.fuel) {
      if (!this.inv.has('jerrycan')) { this.audio.play('thud', pos); this.toast('The tank is bone dry. The tag says to use a jerrycan.'); return; }
      this.inv.remove('jerrycan'); this.flags.fuel = true; this.audio.play('pull', pos); this.toast('Generator refuelled'); this.refreshObjective(); return;
    }
    if (!this.flags.fuse) { this.audio.play('thud', pos); this.toast('Nothing happens. The fuse box next to it is empty.'); return; }
    this.flags.pulls = (this.flags.pulls || 0) + 1; this.audio.play('pull', pos); this.noise(pos, 14, 'generator', true);
    if (this.flags.pulls < 3) { this.toast(this.flags.pulls === 1 ? 'It coughs…' : 'Almost…'); return; }
    // it starts — loud, and it carries
    this.flags.generator = true; this.flags.power = true;
    this.audio.play('genStart', pos); this.audio.play('powerOn', null, { delay: 0.8 });
    setTimeout(() => this.audio.play('sting'), 1600);
    this.radio(RADIO.power, 2.5);
    this.toast('Power restored');
    this.setStage('door', { save: false });
    // the noise wakes it: it comes up from the tunnels and investigates
    const c = this.creature;
    c.relocate(this.player, 'compound', true);
    c.lastKnown = pos.slice(); c.investigateKind = 'generator'; c.setState('investigate', 'generator');
    this.saveCheckpoint();
  }
  useConsole() {
    const st = STAGES[this.stage].id; const pos = this.world.anchors.uplink.pos;
    if (!this.flags.power) { this.audio.play('locked', pos); return; }
    if (st === 'console') { this.audio.play('beep'); this.radio(RADIO.console, 0.2); this.setStage('repairs'); return; }
    if (st === 'repairs') { this.audio.play('deny'); this.toast(`Relay B2: ${this.flags.relay ? 'OK' : 'FAULT'}   ·   Mast: ${this.flags.mast ? 'ALIGNED' : 'OUT OF TOLERANCE'}`); return; }
    if (st === 'transmit' && !this.flags.transmitting) {
      this.flags.transmitting = true; this.transmitT = 0; this.audio.play('accept');
      this.radio(RADIO.transmit.slice(0, 1), 0.3); this.toast('Transmitting… the signal is loud. It will hear it.');
    }
  }
  lightBeacon() {
    if (STAGES[this.stage].id !== 'beacon') { this.audio.play('deny'); return; }
    this.flags.beacon = true; this.audio.play('powerOn'); this.audio.play('sting');
    this.radio(RADIO.beacon, 1.0); this.saveCheckpoint('Checkpoint saved');
    this.setStage('survive', { save: false });
    this.surviveT = 0; this.creature.mode = 'frenzy';
    // it is drawn to the beacon
    const c = this.creature;
    if (!c.active || dist(c.pos, this.player.pos) > 60) c.relocate(this.player, 'ridge', true);
    c.lastKnown = this.world.anchors.beacon.pos.slice(); c.setState('investigate', 'beacon');
  }
  victory() {
    if (this.state !== 'playing') return;
    this.state = 'victory'; this.setStage('done', { save: false, silent: true });
    this.storage?.removeItem(SAVE_KEY);
    this.input.unlock?.();
    this.audio.play('signal');
    this.ui.showVictory({ time: this.stats.time, deaths: this.stats.deaths, notes: this.notesRead.length, totalNotes: Object.keys(NOTES).length, chases: this.stats.chases, difficulty: this.difficultyName });
  }
  hide(spot) {
    const p = this.player; if (p.hidden) return;
    this.creature.noticeHide(p);
    p.hidden = spot; p.yaw = spot.ry; p.pitch = 0; p.flashWasOn = p.flashOn; p.flashOn = false;
    this.audio.play('lockerIn', spot.pos); this.noise(spot.pos, 4, 'locker', true);
    this.toast(`Hidden. [${this.input.label('interact')}] to leave`);
  }
  unhide() {
    const p = this.player; const s = p.hidden; if (!s) return;
    p.hidden = null; p.pos = [s.exit[0], s.pos[1], s.exit[1]]; p.vel = [0, 0, 0];
    this.audio.play('lockerOut', s.pos); this.noise(s.pos, 4, 'locker', true);
  }

  // ---------- Puzzles (UI overlays; the world keeps running) ----------
  openPuzzle(kind) {
    this.puzzle = kind; this.state = 'puzzle'; this.input.unlock?.();
    const done = () => { this.puzzle = null; if (this.state === 'puzzle') this.state = 'playing'; this.input.lock?.(); };
    if (kind === 'keypad') this.ui.openKeypad({
      beep: () => this.audio.play('beep'),
      submit: (code) => {
        if (code === this.doors.get('frontDoor').code) {
          this.audio.play('accept'); const d = this.doors.get('frontDoor'); this.doors.unlock(d); this.doors.setOpen(d, true);
          this.flags.frontDoor = true; this.setStage('console'); done(); return true;
        }
        this.audio.play('deny'); this.noise(this.world.anchors.keypad.pos, 6, 'beep', true); return false;
      }, close: done,
    });
    if (kind === 'breakers') this.ui.openBreakers({
      click: () => this.audio.play('breaker', this.world.anchors.relayPanel.pos),
      check: (seq) => {
        const ok = seq.every((v, i) => v === RELAY_CODE[i]);
        if (!ok) { // surge alarm: very loud
          this.audio.play('alarm', this.world.anchors.relayPanel.pos); this.noise(this.world.anchors.relayPanel.pos, 45, 'alarm', false, true);
          return false;
        }
        return seq.length === 4 ? 'armed' : true;
      },
      master: () => {
        this.flags.relay = true; this.audio.play('powerOn'); this.audio.play('clunk', this.world.anchors.relayPanel.pos);
        const d = this.doors.get('ugExit'); this.doors.unlock(d); this.doors.setOpen(d, true); this.audio.play('gate', this.doors.center(d));
        this.noise(this.world.anchors.relayPanel.pos, 30, 'relay', false, true);
        this.toast('Relay restarted. The service gate grinds open.'); this._repairsDone(); done();
      }, close: done,
    });
    if (kind === 'dial') {
      const target = 0.62 + (Math.random() - 0.5) * 0.2;
      this.ui.openDial({
        target, start: 0.18,
        tick: (strength) => { if (Math.random() < 0.3) this.audio.play('beep', null, { freq: 400 + strength * 1400 }); },
        lock: () => { this.flags.mast = true; this.audio.play('accept'); this.audio.play('clunk', this.world.anchors.mastPanel.pos); this.noise(this.world.anchors.mastPanel.pos, 12, 'mast', true); this.toast('Mast locked on carrier: 99.2%'); this._repairsDone(); done(); },
        close: done,
      });
    }
  }
  closePuzzle() { if (this.puzzle) { this.ui.closePuzzle(); this.puzzle = null; this.state = 'playing'; } }
  _repairsDone() { this.refreshObjective(); if (this.flags.relay && this.flags.mast) { this.radio([['UPLINK', 'RELAY B2: OK. MAST: ALIGNED. UPLINK READY.']], 0.5); this.setStage('transmit'); } }

  // ---------- Frame update ----------
  update(dt) {
    const P = this.player, I = this.input, S = this.settings;
    this.time += dt; this.stats.time += dt;
    if (this.state === 'playing') {
      const [mx, my] = I.consumeMouse(); P.look(mx, my, S);
      if (I.hit('flashlight') && !P.hidden) { if (P.toggleFlash()) this.audio.play('flashOn'); else if (P.hasFlashlight) { this.audio.play('flashOn'); this.toast('Battery dead'); } }
      if (I.hit('reload')) this.swapBattery();
      if (I.hit('heal')) this.useBandage();
      if (I.hit('throw')) this.throwBottle();
      P.update(dt, I, S, { speedMul: 1 });
      this._interact(dt);
    } else if (this.state === 'puzzle' || this.state === 'note') {
      I.consumeMouse(); P.update(dt, { held: () => false, hit: () => false }, S);
    } else if (this.state === 'dead') {
      P.update(dt, { held: () => false, hit: () => false }, S);
    }
    // player events -> sound + noise
    for (const e of P.events) {
      if (e.type === 'step') { this.audio.play('step', [P.pos[0], P.pos[1], P.pos[2]], { surface: e.surface, vol: P.crouching ? 0.22 : P.sprinting ? 0.7 : 0.42 }); this.noise(P.pos, e.noise, 'step', true); }
      if (e.type === 'land') { this.audio.play('land', P.pos); this.noise(P.pos, e.noise, 'land', true); }
      if (e.type === 'hurt') { this.audio.play('hit'); }
      if (e.type === 'flash' && e.reason === 'empty') this.toast(this.inv.has('battery') ? `Battery dead — [${I.label('reload')}] to swap` : 'Battery dead');
    }
    if (P.dead && this.state === 'playing' || P.dead && this.state === 'puzzle') this._die();
    this.doors.update(dt);
    this._updateThrown(dt);
    this._progress(dt);
    this._updateCreature(dt);
    // radio / subtitles
    while (this.radioQueue.length && this.radioQueue[0].at <= this.time) { const r = this.radioQueue.shift(); this.audio.play('radio'); if (S.subtitles) this.ui.subtitle(r.who, r.text, Math.max(2.6, r.text.length * 0.06)); }
    this.noiseMeter = Math.max(0, this.noiseMeter - dt * 10);
    this._audioUpdate(dt);
    this._hud();
  }

  swapBattery() {
    const P = this.player; if (!P.hasFlashlight) return;
    if (!this.inv.has('battery')) { this.toast('No spare batteries'); return; }
    if (P.battery > 90) { this.toast('Battery is nearly full'); return; }
    this.inv.remove('battery'); P.battery = 100; this.audio.play('battery'); this.toast('Fresh battery');
  }
  useBandage() {
    const P = this.player;
    if (!this.inv.has('bandage')) { this.toast('No bandages'); return; }
    if (P.health >= 100) { this.toast('Not hurt'); return; }
    this.inv.remove('bandage'); P.health = Math.min(100, P.health + 45); this.audio.play('bandage'); this.toast('Wound dressed (+45)');
  }
  throwBottle() {
    if (!this.inv.has('bottle') || this.thrown || this.player.hidden) { if (!this.inv.has('bottle')) this.toast('Nothing to throw'); return; }
    this.inv.remove('bottle');
    const P = this.player, f = P.forward();
    const v = 14;
    this.thrown = { pos: [P.eye[0] + f[0] * 0.4, P.eye[1] - 0.1 + f[1] * 0.4, P.eye[2] + f[2] * 0.4], vel: [f[0] * v, f[1] * v + 3.2, f[2] * v], t: 0, spin: 0 };
    this.bottleObj.visible = true; this.audio.play('throw');
  }
  _updateThrown(dt) {
    const b = this.thrown; if (!b) return;
    const steps = 3;
    for (let s = 0; s < steps; s++) {
      const h = dt / steps; b.t += h; b.vel[1] -= 18 * h;
      const sp = Math.hypot(...b.vel); const dir = [b.vel[0] / sp, b.vel[1] / sp, b.vel[2] / sp];
      // creature body hit?
      const c = this.creature;
      if (c.active && c.state !== 'scripted') {
        const cx = c.pos[0], cz = c.pos[2];
        if (Math.hypot(b.pos[0] - cx, b.pos[2] - cz) < 0.55 && b.pos[1] > c.pos[1] + 0.3 && b.pos[1] < c.pos[1] + 2.7) { this._shatter(b.pos, true); return; }
      }
      const hit = this.world.collision.raycast(b.pos, dir, sp * h + 0.05, { filter: (cc) => cc.enabled });
      if (hit) { this._shatter(hit.point, false); return; }
      b.pos = [b.pos[0] + b.vel[0] * h, b.pos[1] + b.vel[1] * h, b.pos[2] + b.vel[2] * h]; b.spin += 12 * h;
    }
    mat4.compose(this.bottleObj.model, b.pos, b.spin, b.spin * 0.7, 0);
    if (b.t > 4) { this.thrown = null; this.bottleObj.visible = false; }
  }
  _shatter(p, hitCreature) {
    this.thrown = null; this.bottleObj.visible = false;
    this.audio.play('glass', p);
    if (hitCreature) { this.creature.stun(); this.toast('It staggers!'); }
    this.noise(p, 22, 'glass', false, true); // a lure: it goes to investigate the impact
  }

  _interact(dt) {
    const P = this.player; const I = this.input;
    if (P.hidden) { this.ui.prompt(`Leave locker`, 0, I.label('interact')); if (I.hit('interact')) this.unhide(); this.target = null; return; }
    const eye = P.eye, f = P.forward();
    let best = null, bestScore = 0;
    for (const it of this.interactables) {
      const dx = it.pos[0] - eye[0], dy = it.pos[1] - eye[1], dz = it.pos[2] - eye[2]; const d = Math.hypot(dx, dy, dz);
      const reach = it.radius || REACH;
      if (d > reach + 0.4) continue;
      const cos = (dx * f[0] + dy * f[1] + dz * f[2]) / (d || 1);
      const need = d < 0.8 ? 0.3 : it.radius ? 0.6 : 0.82;
      if (cos < need) continue;
      const pr = it.prompt(); if (!pr) continue;
      const score = cos - d * 0.05;
      if (score > bestScore) {
        // nothing solid between the eye and the object
        if (!it.radius && d > 0.6) { const hit = this.world.collision.raycast(eye, [dx / d, dy / d, dz / d], d - 0.35, { filter: (c) => c.enabled && !(it.door && c.door === it.door.id) }); if (hit) continue; }
        best = it; bestScore = score; best._prompt = pr;
      }
    }
    if (this.target && this.target.pickup) this.target.pickup.obj.tint = [1, 1, 1];
    this.target = best;
    if (!best) { this.hold = null; this.ui.prompt(null); return; }
    if (best.pickup) best.pickup.obj.tint = [1.8, 1.7, 1.5];
    const holdT = typeof best.hold === 'function' ? best.hold() : best.hold || 0;
    if (holdT > 0) {
      if (I.held('interact')) {
        if (!this.hold || this.hold.id !== best.id) this.hold = { id: best.id, t: 0 };
        this.hold.t += dt; this.ui.prompt(best._prompt, this.hold.t / holdT, I.label('interact'), true);
        if (this.hold.t >= holdT) { this.hold = null; best.act(); }
      } else { this.hold = null; this.ui.prompt(best._prompt, 0, I.label('interact'), true); }
    } else {
      this.ui.prompt(best._prompt, 0, I.label('interact'));
      if (I.hit('interact')) best.act();
    }
  }

  _progress(dt) {
    const P = this.player; const st = STAGES[this.stage].id;
    if (st === 'reach' && P.pos[2] < -14) this.setStage('enter');
    if ((st === 'reach' || st === 'enter') && inRect(COMPOUND, P.pos[0], P.pos[2], -0.5)) { this.setStage('enter', { save: false, silent: true }); this.setStage('power'); }
    // scripted sighting on the road
    if (!this.flags.sighting && this.stage <= STAGE.enter && P.pos[2] < 58 && P.pos[2] > 20) {
      this.flags.sighting = true;
      this.creature.startScript([[-16, 0, 16], [-4, 0, 19.5], [8, 0, 22], [22, 0, 26], [34, 0, 33]]);
      setTimeout(() => this.radio(RADIO.sighting, 0), 2500);
    }
    // transmission
    if (this.flags.transmitting && !this.flags.transmitted) {
      this.transmitT += dt;
      const pos = this.world.anchors.uplink.pos;
      this.audio.loop('transmit', 'transmit', [pos[0], pos[1] + 0.5, pos[2]], true);
      if (Math.floor(this.transmitT / 3) !== Math.floor((this.transmitT - dt) / 3)) this.noise(pos, 40, 'transmit', false, true);
      this.ui.progress('Transmitting', this.transmitT / TRANSMIT_TIME);
      if (this.transmitT >= TRANSMIT_TIME) {
        this.flags.transmitted = true; this.flags.transmitting = false; this.audio.loop('transmit', null, null, false); this.ui.progress(null);
        this.radio(RADIO.transmit.slice(1), 0.6);
        const d = this.doors.get('neGate'); this.doors.unlock(d); this.doors.setOpen(d, true); this.audio.play('gate', this.doors.center(d));
        this.setStage('evac');
      }
    }
    if (st === 'evac' && dist(P.pos, [PLATEAU.x, PLATEAU.h, PLATEAU.z]) < PLATEAU.r) this.setStage('beacon');
    // last stand on the pad
    if (st === 'survive') {
      this.surviveT += dt;
      this.ui.progress('Rescue inbound', this.surviveT / SURVIVE_TIME);
      if (this.surviveT >= SURVIVE_TIME) { this.ui.progress(null); this.radio(RADIO.landed, 0); this.setStage('board', { save: false }); }
    }
    this._heli(dt);
  }
  _heli(dt) {
    const st = STAGES[this.stage].id; const H = this.heli;
    const active = st === 'survive' || st === 'board' || st === 'done';
    H.body.visible = H.rotor.visible = active && this.surviveT > SURVIVE_TIME - 30;
    if (!active) { this.audio.loop('heli', null, null, false); this.heliLight.on = false; this.heliGlow.on = false; return; }
    const t = clamp((this.surviveT - (SURVIVE_TIME - 30)) / 30, 0, 1);
    const ease = 1 - Math.pow(1 - t, 3);
    const pad = [HELIPAD.x, PLATEAU.h, HELIPAD.z];
    const start = [pad[0] - 220, pad[1] + 70, pad[2] + 160];
    const pos = [lerp(start[0], pad[0], ease), lerp(start[1], pad[1] + 0.05, Math.pow(t, 0.6) * ease), lerp(start[2], pad[2], ease)];
    if (st === 'board' || st === 'done') { pos[0] = pad[0]; pos[1] = pad[1] + 0.05; pos[2] = pad[2]; }
    const yaw = Math.atan2(start[0] - pad[0], start[2] - pad[2]);
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw); // nose direction (model faces -Z)
    const flying = st === 'survive' ? 1 - t : 0; // nose-down while approaching, level once landed
    mat4.compose(H.body.model, pos, -0.14 * flying, yaw, 0); H.body.bsphere = [pos[0], pos[1], pos[2], 8];
    this.heliT += dt * 18; mat4.compose(H.rotor.model, [pos[0], pos[1] + 2.5, pos[2]], 0, this.heliT, 0); H.rotor.bsphere = [pos[0], pos[1], pos[2], 8];
    if (this.surviveT > SURVIVE_TIME - 45 || st !== 'survive') this.audio.loop('heli', 'helicopter', this.surviveT > SURVIVE_TIME - 30 ? pos : [pad[0] - 300, pad[1] + 80, pad[2] + 220], true);
    this.heliLight.on = H.body.visible; this.heliLight.pos = [pos[0] + fx * 1.5, pos[1] - 0.4, pos[2] + fz * 1.5]; this.heliLight.intensity = 6;
    this.heliGlow.on = H.body.visible; this.heliGlow.pos = [pos[0] + fx * 2.2, pos[1] + 0.45, pos[2] + fz * 2.2]; this.heliGlow.intensity = 1.6; // landing light under the nose
  }

  _updateCreature(dt) {
    const c = this.creature, P = this.player;
    const prevState = c.state;
    // region transitions "through the tunnels" when it is far and unseen
    if (c.active && c.state !== 'scripted' && !['chase', 'attack', 'investigate'].includes(c.state)) {
      const pr = regionOf(P.pos), cr = regionOf(c.pos);
      const far = dist(c.pos, P.pos) > 55;
      if (pr !== cr && far && pr !== 'forest' && c.stateT > 8) c.relocate(P, pr);
    }
    // playerLit: standing inside a pool of artificial light
    this.playerLit = false;
    for (const l of this.world.lights) { if (!l.on || l.intensity < 0.5) continue; if (dist(l.pos, P.pos) < l.radius * 0.35) { this.playerLit = true; break; } }
    c.update(dt, P, this);
    if (prevState !== 'chase' && c.state === 'chase') { this.stats.chases++; this.audio.play('sting'); }
    for (const e of c.events) {
      const head = [c.pos[0], c.pos[1] + 2.2, c.pos[2]];
      if (e.type === 'step') this.audio.play('cStep', c.pos, { vol: clamp(e.speed / 4, 0.4, 1.1) });
      else if (e.type === 'click' || e.type === 'alertClick') { this.audio.play('click', head, { burst: e.burst || 4 }); this._caption('Clicking', c.pos, 30); }
      else if (e.type === 'screech') { this.audio.play('screech', head); this._caption('A shriek', c.pos, 60); }
      else if (e.type === 'growl' || e.type === 'listen') { if (e.type === 'growl') this.audio.play('growl', head); }
      else if (e.type === 'pain') this.audio.play('pain', head);
      else if (e.type === 'attackWindup') this.audio.play('windup', head);
      else if (e.type === 'doorBang') { this.audio.play('doorBang', e.pos); this._caption('Something hits a door', e.pos, 35); }
      else if (e.type === 'hit') {
        if (e.pullOut) { this.unhide(); }
        P.hurt(e.damage, c.pos); this.audio.play('growl', head);
        if (!P.dead) this.toast(P.health < 40 ? `Badly hurt — bandage with [${this.input.label('heal')}]` : 'Run!');
      } else if (e.type === 'miss') this.audio.play('swish', head);
    }
    // render
    this.rig.setVisible(c.visible && c.active);
    if (c.visible && c.active) {
      const a = c.animState();
      if (c.lastKnown && (c.state === 'chase' || c.state === 'alert')) { const want = Math.atan2(P.eye[0] - c.pos[0], P.eye[2] - c.pos[2]); a.lookYaw = Math.max(-1, Math.min(1, ((want - c.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI)); }
      this.rig.update(dt, c.pos, c.yaw, a);
    }
  }
  // sound captions (with subtitles on): what was heard and roughly where; never over radio lines
  _caption(what, pos, range) {
    if (!this.settings.subtitles || this.radioQueue.length || !this.ui.subtitleIdle?.()) return;
    const P = this.player, dx = pos[0] - P.pos[0], dz = pos[2] - P.pos[2], d = Math.hypot(dx, dz);
    if (d > range) return;
    this._capT = this._capT || {};
    if (this.time - (this._capT[what] ?? -99) < 8) return;
    this._capT[what] = this.time;
    const rel = Math.atan2(-dx, -dz) - P.yaw; const a = Math.atan2(Math.sin(rel), Math.cos(rel)); // 0 = ahead, + = left
    const where = Math.abs(a) < 0.6 ? 'ahead' : Math.abs(a) > 2.4 ? 'behind you' : a > 0 ? 'to the left' : 'to the right';
    this.ui.subtitle('', `[${what}${d < 12 ? ', close' : ''} — ${where}]`, 2.4);
  }
  _die() {
    if (this.state === 'dead' || this.state === 'victory') return;
    this.closePuzzle(); this.ui.closeNote?.();
    this.state = 'dead'; this.deadT = 0; this.stats.deaths++;
    if (this.checkpoint) this.checkpoint.stats = { ...this.checkpoint.stats, deaths: this.stats.deaths };
    // keep the death count if the player quits and continues later
    const stored = parseSave(this.storage?.getItem(SAVE_KEY));
    if (stored && stored.stage === this.checkpoint?.stage) { stored.stats = { ...stored.stats, deaths: this.stats.deaths }; try { this.storage.setItem(SAVE_KEY, serializeSave(stored)); } catch { /* storage full or disabled */ } }
    this.input.unlock?.(); this.audio.play('screech', [this.creature.pos[0], this.creature.pos[1] + 2, this.creature.pos[2]]);
    setTimeout(() => this.ui.showDeath(), 1600);
  }

  _audioUpdate(dt) {
    const P = this.player, c = this.creature;
    this.audio.listener(P.eye, P.forward());
    const under = P.pos[1] < -3;
    const indoor = !under && inRect({ minX: 2, maxX: 28, minZ: -110, maxZ: -90 }, P.pos[0], P.pos[2]);
    const cd = c.active ? dist(c.pos, P.pos) : 999;
    const chase = c.state === 'chase' || c.state === 'attack';
    const tension = clamp(c.active ? (1 - cd / 40) * 0.8 + (chase ? 0.3 : 0) + (c.state === 'search' || c.state === 'investigate' ? 0.2 : 0) : 0.08, 0, 1) + (STAGES[this.stage].id === 'survive' ? 0.25 : 0);
    this.fear = damp(this.fear, clamp(tension, 0, 1), 2, dt);
    this.audio.update(dt, { pos: P.eye, outdoor: under ? 0 : indoor ? 0.35 : 1, underground: under ? 1 : 0, creatureDist: cd, tension: clamp(tension, 0, 1), chase, health: P.health });
    // world loops
    for (const s of this.world.sounds) {
      let on = this._groupOn(s.group || 'always');
      if (s.kind === 'generator') on = !!this.flags.generator;
      this.audio.loop(s.kind + s.pos.join(','), s.kind, s.pos, on && dist(s.pos, P.pos) < 70);
    }
  }

  _groupOn(name) {
    const F = this.flags, t = this.time;
    switch (name) {
      case 'power': case 'uplinkScreen': case 'keypadLed': case 'mastPanelLed': return !!F.power;
      case 'relay': case 'relayLeds': case 'relayLights': return !!F.relay;
      case 'beacon': return !!F.beacon && Math.sin(t * 5) > -0.2;
      case 'hazard': return Math.sin(t * 4.2) > 0;
      case 'aviation': return Math.sin(t * 2.2) > -0.3;
      default: return true;
    }
  }

  _hud() {
    const P = this.player;
    this.ui.hud({
      health: P.health, stamina: P.stamina, exhausted: P.exhausted, battery: P.battery, flashOn: P.flashOn, hasFlash: P.hasFlashlight,
      batteries: this.inv.count('battery'), bandages: this.inv.count('bandage'), bottles: this.inv.count('bottle'),
      noise: clamp(this.noiseMeter / 20, 0, 1), crouch: P.crouching, hidden: !!P.hidden,
    });
  }

  // ---------- Scene assembly ----------
  buildScene(dt) {
    const S = this.scene, P = this.player, set = this.settings;
    S.time = this.realTime;
    const under = P.eye[1] < -2.5;
    const indoor = !under && inRect({ minX: 2, maxX: 28, minZ: -110, maxZ: -90 }, P.pos[0], P.pos[2]);
    // environment blends
    const ug = this._ugBlend = damp(this._ugBlend ?? 0, under ? 1 : 0, 3, dt);
    S.moonColor = [0.15 * (1 - ug), 0.18 * (1 - ug), 0.27 * (1 - ug)];
    S.ambSky = [lerp(0.032, 0.012, ug), lerp(0.038, 0.012, ug), lerp(0.058, 0.016, ug)];
    S.ambGround = [lerp(0.012, 0.008, ug), lerp(0.012, 0.007, ug), lerp(0.015, 0.007, ug)];
    S.fogColor = [lerp(0.022, 0.006, ug), lerp(0.027, 0.006, ug), lerp(0.038, 0.007, ug)];
    S.fog = [lerp(indoor ? 0.03 : 0.024, 0.05, ug), lerp(0.45, 0.0, ug), 2.2];
    S.skyBright = 1 - ug;
    S.wind = 1 + Math.sin(this.realTime * 0.13) * 0.4;
    // flashlight: follows the view with a little lag
    const f = P.forward(); const lag = set.reduceMotion ? 30 : 14;
    this.flashDir = norm([damp(this.flashDir[0], f[0], lag, dt), damp(this.flashDir[1], f[1], lag, dt), damp(this.flashDir[2], f[2], lag, dt)]);
    const r = [Math.cos(P.yaw), 0, -Math.sin(P.yaw)];
    const fl = S.flashlight;
    fl.on = P.flashOn && this.state !== 'dead';
    fl.pos = [P.eye[0] + r[0] * 0.18 + f[0] * 0.25, P.eye[1] - 0.18, P.eye[2] + r[2] * 0.18 + f[2] * 0.25];
    fl.dir = this.flashDir; fl.intensity = 5.2 * P.flicker * (P.battery < 15 ? 0.7 : 1); fl.beam = under ? 1.3 : 0.9;
    // viewmodel
    const vm = this.vmFlash; vm.visible = P.hasFlashlight && !P.hidden && !P.dead && this.state !== 'victory';
    if (vm.visible) {
      const bob = set.reduceMotion ? 0 : P.bobAmt;
      const lx = 0.2 + Math.cos(P.bobT) * 0.012 * bob - P.lookLag[0] * 0.4, ly = -0.2 - Math.abs(Math.sin(P.bobT)) * 0.012 * bob + P.lookLag[1] * 0.4 - (P.sprinting ? 0.04 : 0);
      const local = T([lx + 0.02, ly - 0.02, -0.4], P.sprinting ? 0.35 : 0.06, 1, P.sprinting ? -0.3 : 0.03, 0);
      mat4.multiply(vm.model, P.camWorld, local);
      vm.emissive = fl.on ? 1 : 0;
    }
    // light groups
    const t = this.time;
    for (const l of this.world.lights) {
      if (l === this.heliLight) continue;
      l.on = this._groupOn(l.group);
      if (l.flicker) l.intensity = l.base * (1 - l.flicker * (0.5 + 0.5 * Math.sin(t * 17 + l.pos[0]) * Math.sin(t * 5.3 + l.pos[2])) * (Math.sin(t * 0.7 + l.pos[0]) > 0.6 ? 1 : 0.3));
    }
    for (const g of this.world.glows) { if (g === this.heliGlow) continue; g.on = this._groupOn(g.group); }
    for (const name in this.groupObjs) { const o = this.groupObjs[name]; const on = this._groupOn(name); o.emissive = on ? 1 : 0.0; o.visible = true; }
    if (this.groupObjs.keypadLed) this.groupObjs.keypadLed.tint = this.flags.frontDoor ? [0.1, 1, 0.3] : [1, 1, 1];
    if (this.groupObjs.beaconLed) this.groupObjs.beaconLed.tint = this.flags.beacon ? [0.2, 4, 0.5] : [1, 1, 1];
    // post
    const pp = S.post;
    pp.exposure = 1.0 * set.brightness; pp.gamma = 1;
    pp.fear = this.fear; pp.damage = P.damageFlash; pp.health = clamp(P.health / 100, 0, 1);
    pp.grain = 0.05 + this.fear * 0.04;
    const c = this.creature; const cd = c.active && c.visible ? dist(c.pos, P.pos) : 99;
    pp.static = clamp(1 - cd / 14, 0, 1) * 0.6 + (this.flags.transmitting ? 0.15 : 0);
    if (this.state === 'dead') { this.deadT += dt; this.fade = Math.min(1, this.fade + dt * 0.5); pp.fade = clamp(this.deadT / 2, 0, 1); }
    else if (this.state === 'victory') { this.fade = 0; pp.fade = Math.min(1, (pp.fade || 0) + dt * 0.4); }
    else { pp.fade = Math.max(0, pp.fade - dt * 0.8); }
    return S;
  }

  render(dt) {
    const S = this.buildScene(dt);
    const cam = { pos: this.player.eye, view: this.player.view, fov: this.settings.fov * Math.PI / 180 };
    this.renderer.render(S, cam);
  }

  // Menu backdrop: slow camera drift through the forest
  renderMenu(dt) {
    if (!this.player) { this.player = new Player(this.world); this.player.spawn([6, 0, 150], 0.3); this.flags = {}; this.creature = { active: false, visible: false, pos: [0, 0, 0] }; this.stage = 0; this.inv = new Inventory(); }
    const P = this.player;
    const t = this.realTime * 0.05;
    P.yaw = 0.25 + Math.sin(t) * 0.35; P.pitch = 0.06 + Math.sin(t * 1.3) * 0.03;
    P.pos[2] -= dt * 0.25; if (P.pos[2] < 120) P.pos[2] = 150;
    P.pos[0] = 6 + Math.sin(t * 2) * 1.5; P.pos[1] = this.world.terrain.heightAt(P.pos[0], P.pos[2]);
    P._camera(dt, this.settings);
    const fl = P.flashOn; P.flashOn = false;
    const S = this.buildScene(dt); S.post.fade = 0; S.post.fear = 0.15; S.post.static = 0;
    P.flashOn = fl;
    this.renderer.render(S, { pos: P.eye, view: P.view, fov: 70 * Math.PI / 180 });
  }
}
