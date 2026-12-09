// Simulation complète (sans DOM ni rendu) : joueur, interactions, énigmes, survie, IA, sauvegarde. Pilotée par `update(dt, input)`.
import { buildLevel } from '../world/level.js';
import { NavGrid } from '../ai/nav.js';
import { Creature, S } from '../ai/creature.js';
import { Inventory, ITEMS } from './items.js';
import { currentObjective } from './objectives.js';
import { breakerStart, breakerToggle, breakerSolved, checkCode, checkFreq } from './puzzles.js';
import { rng, clamp, damp } from '../core/math.js';
import { P as LM, UNDER } from '../world/zones.js';

export const CFG = { walk: 2.9, sprint: 5.2, crouch: 1.45, eyeStand: 1.62, eyeCrouch: 1.0, hHurt: 45, flashDrain: 0.28, genNoiseT: 7 };
const KEY_FLAGS = ['boltCut', 'genOn', 'keypadOpen', 'underground', 'breakerSolved', 'fuseTaken', 'ampInstalled', 'tuned', 'transmitted', 'reachedLZ', 'beaconOn'];
const MSG = {
  bolt: 'Un cadenas épais ferme le portail. Il faut une cisaille.', power: 'Hors tension. Le voyant rouge clignote.', duct: 'Verrouillé. Le mécanisme se commande de l\'autre côté.', breaker: 'La porte blindée est verrouillée. Elle dépend d\'un disjoncteur.',
};

const CP_NAMES = { 'Départ': 'Départ', boltCut: 'Portail ouvert', genOn: 'Groupe électrogène en marche', keypadOpen: 'Bâtiment technique déverrouillé', underground: 'Sous-sol technique', breakerSolved: 'Chambre forte ouverte', fuseTaken: 'Fusible récupéré', ampInstalled: 'Amplificateur réparé', tuned: 'Récepteur calé', transmitted: 'Signal émis', reachedLZ: 'Zone d\'évacuation', beaconOn: 'Balise allumée' };

export class Sim {
  get checkpointName() { return CP_NAMES[this.checkpointLabel] || this.checkpointLabel; }
  constructor(opts = {}) {
    this.level = opts.level || buildLevel(opts); this.seed = opts.seed ?? 7; this.rnd = rng(this.seed); this.events = []; this.onEvent = null; this.store = opts.store || null;
    this.nav = new NavGrid(this.level.C); this.doors = this.level.ctx.doors; this.doorById = new Map(this.doors.map((d) => [d.id, d])); this.hides = new Map(this.level.ctx.hides.map((h) => [h.id, h]));
    this.pickups = this.level.ctx.pickups; this.interacts = this.level.ctx.interact; this.lamps = this.level.ctx.lamps; this.creature = new Creature(this);
    this.navReady = false; this.mode = 'menu'; this.reset();
  }
  initNav() { if (this.navReady) return; const sp = LM.spawn; this.nav.build(this.doors, [{ x: sp.x, z: sp.z, y: this.level.H.at(sp.x, sp.z) }, { x: 25, z: -36, y: 0 }, { x: 55, z: -36, y: -9 }]); this.navReady = true; }
  emit(type, data = {}) { const ev = { type, ...data }; this.events.push(ev); if (this.onEvent) this.onEvent(ev); }
  drain() { const e = this.events; this.events = []; return e; }
  reset() {
    this.flags = {}; this.inv = new Inventory(); this.notes = new Set(); this.picked = new Set(); this.time = 0; this.playTime = 0; this.deaths = 0; this.stats = { noises: 0, hits: 0, pickups: 0, hides: 0, flaresUsed: 0, medsUsed: 0 };
    const sp = LM.spawn, H = this.level.H; this.player = { x: sp.x, y: H.at(sp.x, sp.z), z: sp.z, yaw: Math.PI, pitch: 0, r: 0.3, h: 1.75, step: 0.45, vy: 0, eye: CFG.eyeStand, crouch: false, sprint: false, stamina: 100, exhausted: false, regenT: 0, health: 100, hidden: false, hideId: null, noiseNow: 0, speed: 0, fear: 0, stepT: 0, bob: 0, grounded: true, moving: false, lastHurt: -99, vx: 0, vz: 0 };
    this.flash = { on: false, charge: 100, flick: 1, dying: 0 }; this.flares = []; this.breaker = breakerStart(); this.freq = 128.0; this.hold = { id: null, t: 0 }; this.msgT = 0; this.noiseClock = 0;
    this.genT = 0; this.transmitT = 0; this.heliT = 0; this.target = null; this.checkpointLabel = 'Départ'; this.mode = this.mode === 'menu' ? 'menu' : 'play'; this.result = null; this.cdBat = 0; this.cdMed = 0; this.cdFlare = 0;
    for (const d of this.doors) { d.t = 0; d.target = 0; d.collider.on = true; } this.syncLocks();
    const c = this.creature; c.terr = null; c.pts = {}; c.state = S.PATROL; c.exposure = 0; c.stunCd = 0; this.creatureHome = true;
  }
  startNew() { this.reset(); this.mode = 'play'; this.initNav(); this.placeCreature(); this.emit('newgame'); }
  placeCreature() { const c = this.creature; c.terr = null; c.relocT = 0; if (!c.relocate(true)) c.place(this.nav.pos(this.nav.find(-10, 70, 0, 20)), 0); c.terr = this.territory(); }
  territory() { const p = this.player, f = this.flags; if (p.y < -4) return 'under'; if (f.transmitted && p.x > 55) return 'lz'; if (f.boltCut && p.z < -10 && p.x > -45 && p.x < 48) return 'compound'; if (f.transmitted && p.z < -10) return 'compound'; return 'forest'; }
  zoneName() {
    const p = this.player; if (p.y < -4) return p.x > 70 ? 'Chambre de résonance' : 'Sous-sol technique'; const T = LM.tech, g = LM.garage, s = LM.shed, c = LM.compound;
    if (p.x > T.x0 && p.x < T.x1 && p.z > T.z0 && p.z < T.z1) return 'Bâtiment technique'; if (p.x > g.x0 && p.x < g.x1 && p.z > g.z0 && p.z < g.z1) return 'Atelier'; if (p.x > s.x0 && p.x < s.x1 && p.z > s.z0 && p.z < s.z1) return 'Groupe électrogène';
    if (Math.hypot(p.x - LM.lz.x, p.z - LM.lz.z) < LM.lz.r + 6) return 'Zone d\'évacuation'; if (p.x > c.x0 && p.x < c.x1 && p.z > c.z0 && p.z < c.z1) return 'Station KESTREL-9'; if (Math.hypot(p.x - LM.cabin.x, p.z - LM.cabin.z) < 14) return 'Poste forestier'; if (p.z > 20 && Math.abs(p.x) < 14) return 'Route forestière'; return 'Forêt';
  }
  groupOn(g) {
    const f = this.flags; switch (g) { case 'always': case 'cabin': return true; case 'power': return !!f.genOn; case 'lz': return !!f.beaconOn; case 'hatchLocked': case 'rearLocked': return !f.genOn; default: return true; }
  }
  doorLocked(d) { const f = this.flags; switch (d.lock) { case 'bolt': return !f.boltCut; case 'power': return !f.genOn; case 'keypad': return !f.keypadOpen; case 'duct': return !f.ductOpen; case 'breaker': return !f.breakerSolved; default: return false; } }
  syncLocks() { for (const d of this.doors) d.locked = this.doorLocked(d); }
  setFlag(k, v = true) { if (this.flags[k] === v) return; this.flags[k] = v; this.syncLocks(); this.emit('flag', { key: k, value: v }); if (v && KEY_FLAGS.includes(k)) this.checkpoint(k); }
  msg(text, dur = 3.5) { this.emit('msg', { text, dur }); }
  // ---------- bruit ----------
  noise(x, y, z, r, kind = 'event') { this.stats.noises++; this.emit('noise', { x, y, z, r, kind }); this.creature.hear({ x, y, z, r, kind }); }
  hurt(dmg, src = '') {
    const p = this.player; if (this.mode !== 'play') return; p.health = Math.max(0, p.health - dmg); p.lastHurt = this.time; this.stats.hits++; this.emit('hurt', { dmg, src, health: p.health });
    if (p.health <= 0) this.die(src);
  }
  die(src) { if (this.mode !== 'play') return; this.mode = 'defeat'; this.deaths++; this.result = { cause: src }; this.emit('defeat', { cause: src }); }
  // ---------- portes ----------
  setDoor(d, open, by = 'player') {
    if (open && d.locked) return false; if (d.target === (open ? 1 : 0)) return true; d.target = open ? 1 : 0;
    this.emit('door', { id: d.id, open, by, x: d.cx, y: (d.y ?? 0) + 1, z: d.cz, kind: d.kind }); if (by === 'player') this.noise(d.cx, d.y ?? 0, d.cz, 12, 'door'); return true;
  }
  updateDoors(dt) {
    for (const d of this.doors) {
      if (d.t === d.target) continue; const rate = d.kind === 'slide' ? 1.0 : 2.4; d.t += clamp(d.target - d.t, -rate * dt, rate * dt);
      const open = d.kind === 'slide' ? d.t > 0.8 : d.t > 0.55; d.collider.on = !open;
    }
  }
  // ---------- interaction ----------
  findTarget() {
    const p = this.player, ex = p.x, ey = p.y + p.eye, ez = p.z, fx = Math.sin(p.yaw) * Math.cos(p.pitch), fy = Math.sin(p.pitch), fz = -Math.cos(p.yaw) * Math.cos(p.pitch); let best = null, bs = -1e9;
    const consider = (kind, obj, x, y, z, reach, label, extra = {}) => {
      const dx = x - ex, dy = y - ey, dz = z - ez, d = Math.hypot(dx, dy, dz); if (d > reach) return; const dot = (dx * fx + dy * fy + dz * fz) / (d || 1); if (dot < 0.86 && d > 0.7) return;
      const sc = dot * 2 - d * 0.35; if (sc <= bs) return; if (this.level.C.raycast(ex, ey, ez, dx / d, dy / d, dz / d, d - 0.15, (o) => o.tag && (String(o.tag).startsWith('door:') || o.tag === 'lever_box')) < Infinity) return;
      bs = sc; best = { kind, obj, label, ...extra };
    };
    if (p.hidden) { const h = this.hides.get(p.hideId); return { kind: 'unhide', obj: h, label: 'Sortir de la cachette' }; }
    for (const pk of this.pickups) { if (pk.decor || this.picked.has(pk.id) || pk.hidden) continue; consider('pickup', pk, pk.x, pk.y + 0.1, pk.z, 2.3, `Ramasser — ${ITEMS[pk.item].name}`); }
    for (const it of this.interacts) { if (it.hidden) continue; consider('interact', it, it.x, it.y, it.z, Math.max(1.6, (it.r || 1) + 0.9), this.labelFor(it)); }
    for (const d of this.doors) { consider('door', d, d.cx, (d.y ?? 0) + Math.min(1.2, d.h * 0.5), d.cz, d.kind === 'slide' ? 3.0 : 2.5, d.locked ? 'Examiner' : (d.target ? 'Fermer' : 'Ouvrir')); }
    for (const h of this.hides.values()) consider('hide', h, h.x, h.y + 1.0, h.z, 2.0, 'Se cacher');
    return best;
  }
  labelFor(it) {
    switch (it.type) {
      case 'note': return 'Lire'; case 'keypad': return this.flags.keypadOpen ? 'Clavier — déverrouillé' : 'Saisir le code'; case 'terminal': return 'Utiliser le terminal'; case 'tuner': return 'Régler le récepteur'; case 'amp': return this.flags.ampInstalled ? 'Amplificateur — en service' : 'Examiner l\'amplificateur';
      case 'generator': return this.flags.genOn ? 'Groupe électrogène — en marche' : (this.inv.has('fuel') ? 'Démarrer le groupe (maintenir)' : 'Examiner le groupe'); case 'breaker': return 'Armoire de disjoncteurs'; case 'ductLever': return this.flags.ductOpen ? 'Levier — abaissé' : 'Actionner le levier'; case 'beacon': return this.flags.beaconOn ? 'Balise active' : 'Allumer la balise'; default: return 'Examiner';
    }
  }
  // interaction instantanée (touche E)
  interact() {
    const t = this.target; if (!t || this.mode !== 'play') return;
    switch (t.kind) {
      case 'unhide': this.exitHide(); break;
      case 'hide': this.enterHide(t.obj); break;
      case 'pickup': this.pickup(t.obj); break;
      case 'door': this.useDoor(t.obj); break;
      case 'interact': this.useInteract(t.obj); break;
      default: break;
    }
  }
  pickup(pk) {
    if (!this.inv.add(pk.item)) { this.msg(`${ITEMS[pk.item].name} : vous ne pouvez pas en porter davantage.`); return; }
    this.picked.add(pk.id); this.stats.pickups++; this.emit('pickup', { id: pk.id, item: pk.item }); this.msg(`+ ${ITEMS[pk.item].name}`, 2.2);
    if (pk.item === 'fuse') this.setFlag('fuseTaken'); this.noise(pk.x, pk.y, pk.z, 3, 'pickup');
  }
  useDoor(d) {
    if (d.locked) {
      if (d.lock === 'keypad') { this.emit('ui', { panel: 'keypad' }); return; }
      if (d.lock === 'bolt') { if (this.inv.has('cutters')) { this.hold = { id: 'bolt', t: 0 }; this.msg('Maintenez E pour couper le cadenas.', 2); } else this.msg(MSG.bolt); return; }
      this.emit('locked', { id: d.id }); this.msg(MSG[d.lock] || 'Verrouillé.'); return;
    }
    this.setDoor(d, !d.target, 'player');
  }
  holdAction() { // actions à maintenir : renvoie {id, dur} pour la cible courante
    const t = this.target; if (!t) return null; if (t.kind === 'door' && t.obj.locked && t.obj.lock === 'bolt' && this.inv.has('cutters')) return { id: 'bolt', dur: 2.2 };
    if (t.kind === 'interact' && t.obj.type === 'generator' && !this.flags.genOn && this.inv.has('fuel')) return { id: 'gen', dur: 3.2 };
    if (t.kind === 'interact' && t.obj.type === 'amp' && !this.flags.ampInstalled && this.inv.has('fuse')) return { id: 'amp', dur: 2.4 };
    return null;
  }
  completeHold(id) {
    const p = this.player;
    if (id === 'bolt') { this.setFlag('boltCut'); this.setDoor(this.doorById.get('gate'), true, 'player'); this.msg('Le cadenas cède. Le portail coulisse.'); this.emit('sfx', { name: 'bolt' }); this.noise(LM.gate.x, 0, LM.gate.z, 20, 'bolt'); }
    if (id === 'gen') { this.inv.remove('fuel'); this.setFlag('genOn'); this.genT = 0; this.msg('Le groupe démarre — ça s\'entend à des centaines de mètres.'); this.emit('sfx', { name: 'genstart' }); }
    if (id === 'amp') { this.inv.remove('fuse'); this.setFlag('ampInstalled'); this.msg('Fusible installé. L\'amplificateur monte en charge.'); this.emit('sfx', { name: 'amp' }); void p; }
  }
  useInteract(it) {
    const f = this.flags;
    switch (it.type) {
      case 'note': this.readNote(it.note); if (it.id === 'van_radio') this.setFlag('heardRadio'); break;
      case 'inspect': this.msg(it.text, 7); if (it.flag) this.setFlag(it.flag); break;
      case 'keypad': if (f.keypadOpen) this.msg('Le clavier est déverrouillé.'); else this.emit('ui', { panel: 'keypad' }); break;
      case 'terminal': if (!f.genOn) this.msg('Le terminal est éteint. Pas de courant.'); else { this.setFlag('termRead'); this.readNote('terminal_logs', true); this.emit('ui', { panel: 'terminal' }); } break;
      case 'tuner': if (!f.genOn) this.msg('Le récepteur est éteint. Pas de courant.'); else this.emit('ui', { panel: 'tuner' }); break;
      case 'amp': if (f.ampInstalled) this.msg('L\'amplificateur est en service.'); else if (!this.inv.has('fuse')) this.msg('Le fusible est grillé (trace noire). Un fusible de rechange est indiqué dans le sous-sol.'); break;
      case 'generator': if (f.genOn) this.msg('Le groupe tourne.'); else if (!this.inv.has('fuel')) this.msg('Le réservoir est vide. Il faut du carburant.'); break;
      case 'breaker': if (f.breakerSolved) this.msg('Les cinq disjoncteurs sont rétablis.'); else this.emit('ui', { panel: 'breaker' }); break;
      case 'ductLever': if (f.ductOpen) this.msg('Le levier est déjà abaissé.'); else { this.setFlag('ductOpen'); this.msg('Un claquement sourd dans les murs : le conduit est déverrouillé.'); this.emit('sfx', { name: 'lever' }); this.noise(it.x, it.y, it.z, 14, 'lever'); } break;
      case 'beacon': this.useBeacon(); break;
      default: break;
    }
  }
  readNote(id, silent = false) { if (!this.notes.has(id)) { this.notes.add(id); this.emit('noteNew', { id }); } if (!silent) this.emit('ui', { panel: 'note', id }); }
  enterHide(h) { const p = this.player; p.hidden = true; p.hideId = h.id; p.x = h.x; p.z = h.z; p.y = h.y ?? p.y; p.yaw = h.yaw ?? p.yaw; this.stats.hides++; { const c = this.creature, d = Math.hypot(c.x - p.x, c.z - p.z); c.knowsHide = (c.state === S.CHASE || c.state === S.DETECT || c.state === S.ATTACK) && d < 10 && Math.abs(c.y - p.y) < 2.5; } this.flash.wasOn = this.flash.on; this.flash.on = false; this.emit('hide', { in: true }); }
  exitHide() { const p = this.player, h = this.hides.get(p.hideId); p.hidden = false; if (h) { p.x = h.ex; p.z = h.ez; } p.hideId = null; if (this.flash.wasOn && this.flash.charge > 0) this.flash.on = true; this.emit('hide', { in: false }); }
  // ---------- énigmes (appelées par l'UI) ----------
  tryCode(s) { if (checkCode(s)) { this.setFlag('keypadOpen'); this.setDoor(this.doorById.get('d_front'), true, 'player'); this.emit('sfx', { name: 'keyok' }); this.msg('Code accepté.'); return true; } this.emit('sfx', { name: 'keybad' }); return false; }
  toggleBreaker(i) { this.breaker = breakerToggle(this.breaker, i); this.emit('sfx', { name: 'switch' }); this.noise(66, -9, -36, 6, 'switch'); if (breakerSolved(this.breaker)) { this.setFlag('breakerSolved'); this.setDoor(this.doorById.get('d_vault'), true, 'player'); this.msg('Un lourd verrou se retire : la porte de la chambre forte s\'ouvre.'); } return this.breaker; }
  setFreq(f) { this.freq = clamp(Math.round(f * 10) / 10, 100, 180); }
  lockFreq() { if (checkFreq(this.freq)) { this.setFlag('tuned'); this.emit('sfx', { name: 'tuned' }); this.msg('Récepteur calé sur 140,7 MHz — la balise répond.'); return true; } this.emit('sfx', { name: 'keybad' }); this.msg('Parasites. Ce n\'est pas la bonne fréquence.'); return false; }
  canTransmit() { return !!(this.flags.ampInstalled && this.flags.tuned && !this.flags.transmitted && !this.flags.transmitting); }
  startTransmit() { if (!this.canTransmit()) return false; this.setFlag('transmitting'); this.transmitT = 38; this.tNoise = 0; this.msg('ÉMISSION EN COURS — le signal attire tout ce qui écoute.', 5); this.emit('sfx', { name: 'transmit' }); return true; }
  useBeacon() {
    const f = this.flags; if (f.beaconOn) { this.msg(f.heliLanded ? 'L\'hélicoptère est là. Courez.' : 'La balise émet. Tenez bon.'); return; }
    if (!f.transmitted) { this.msg('La balise ne répond pas : le signal de KESTREL-9 n\'a pas été émis depuis la station.', 5); return; }
    this.setFlag('beaconOn'); this.heliT = 60; this.msg('Balise activée. L\'hélicoptère arrive dans une minute. Restez dans la lumière — et silencieux.', 6); this.emit('sfx', { name: 'beacon' });
  }
  // ---------- objets utilisables ----------
  useBattery() { const c = this.cdBat; if (c > 0 || !this.inv.has('battery')) { if (!this.inv.has('battery')) this.msg('Plus de pile.'); return; } if (this.flash.charge >= 99) { this.msg('La lampe est déjà pleine.'); return; } this.inv.remove('battery'); this.flash.charge = Math.min(100, this.flash.charge + 60); this.cdBat = 1.0; this.emit('sfx', { name: 'battery' }); this.noise(this.player.x, this.player.y, this.player.z, 4, 'item'); }
  useMedkit() { const p = this.player; if (this.cdMed > 0) return; if (!this.inv.has('medkit')) { this.msg('Plus de trousse de soin.'); return; } if (p.health >= 100) { this.msg('Vous êtes en pleine forme.'); return; } this.inv.remove('medkit'); p.health = Math.min(100, p.health + 50); this.cdMed = 1.5; this.stats.medsUsed++; this.emit('sfx', { name: 'medkit' }); this.noise(p.x, p.y, p.z, 5, 'item'); }
  throwFlare() {
    const p = this.player; if (this.cdFlare > 0 || p.hidden) return; if (!this.inv.has('flare')) { this.msg('Plus de fusée.'); return; } this.inv.remove('flare'); this.cdFlare = 1.2; this.stats.flaresUsed++;
    const fx = Math.sin(p.yaw), fz = -Math.cos(p.yaw), C = this.level.C; let d = 9; const t = C.raycast(p.x, p.y + p.eye, p.z, fx, 0, fz, 9); if (t < d) d = Math.max(1, t - 0.5);
    const x = p.x + fx * d, z = p.z + fz * d, y = Math.max(C.ground(x, z, p.y + 0.5, 0.5, 0.1), p.y);
    this.flares.push({ x, y: y + 0.08, z, t: 0, life: 28, pulse: 0 }); this.emit('sfx', { name: 'flare' }); this.noise(x, y, z, 25, 'flare');
  }
  toggleFlash() { const f = this.flash, p = this.player; if (p.hidden) return; if (f.on) { f.on = false; this.emit('sfx', { name: 'click' }); } else if (f.charge > 0) { f.on = true; this.emit('sfx', { name: 'click' }); } else this.msg('Plus de batterie. Une pile ?'); }
  // ---------- sauvegarde ----------
  snapshot(label) {
    const p = this.player; return { label: label || this.checkpointLabel, flags: { ...this.flags, transmitting: false }, inv: this.inv.toJSON(), notes: [...this.notes], picked: [...this.picked], breaker: this.breaker, freq: this.freq,
      pos: { x: p.x, y: p.y, z: p.z, yaw: p.yaw }, health: Math.max(p.health, 60), charge: this.flash.charge, stamina: 100, time: this.time, playTime: this.playTime, deaths: this.deaths, stats: this.stats, doors: this.doors.filter((d) => d.target).map((d) => d.id), heliT: this.flags.beaconOn && !this.flags.heliLanded ? this.heliT : 0 };
  }
  checkpoint(label) { this.checkpointLabel = label; if (this.store && this.mode === 'play') { const ok = this.store.write(this.snapshot(label)); if (ok) this.emit('saved', { label }); } }
  restore(d) {
    this.reset(); this.mode = 'play'; this.initNav(); this.flags = { ...d.flags }; this.inv = new Inventory(d.inv); this.notes = new Set(d.notes); this.picked = new Set(d.picked); this.breaker = d.breaker || breakerStart(); this.freq = d.freq || 128;
    const p = this.player; Object.assign(p, { x: d.pos.x, y: d.pos.y, z: d.pos.z, yaw: d.pos.yaw, health: d.health, stamina: 100, vy: 0 }); this.flash.charge = d.charge; this.time = d.time; this.playTime = d.playTime || 0; this.deaths = d.deaths || 0; this.stats = { ...this.stats, ...d.stats };
    this.syncLocks(); for (const id of d.doors || []) { const dd = this.doorById.get(id); if (dd && !dd.locked) { dd.target = 1; dd.t = 1; dd.collider.on = false; } } if (d.heliT > 0) this.heliT = d.heliT; this.checkpointLabel = d.label; this.placeCreature(); this.emit('loaded', { label: d.label });
  }
  loadSaved() { const d = this.store && this.store.read(); if (!d) return false; this.restore(d); return true; }
  // ---------- boucle ----------
  update(dt, input) { if (this.mode !== 'play') return; this.input = input || this.input || {}; const n = Math.max(1, Math.ceil(dt / 0.034)); for (let i = 0; i < n; i++) this.step(dt / n); }
  step(dt) {
    const p = this.player, I = this.input || {}, C = this.level.C; this.time += dt; this.playTime += dt;
    this.cdBat = Math.max(0, this.cdBat - dt); this.cdMed = Math.max(0, this.cdMed - dt); this.cdFlare = Math.max(0, this.cdFlare - dt);
    // regard
    if (!p.hidden) { p.yaw += I.dyaw || 0; p.pitch = clamp(p.pitch + (I.dpitch || 0), -1.45, 1.45); } else { p.pitch = clamp(p.pitch + (I.dpitch || 0), -0.5, 0.5); p.yaw += clamp(I.dyaw || 0, -0.05, 0.05); } if (I.dyaw || I.dpitch) { I.dyaw = 0; I.dpitch = 0; }
    // accroupi
    const wantCrouch = !!I.crouch && !p.hidden; if (wantCrouch !== p.crouch) { if (wantCrouch) { p.crouch = true; p.h = 1.15; } else if (!C.blocked(p.x, p.z, 0.3, p.y + 0.5, p.y + 1.78)) { p.crouch = false; p.h = 1.75; } }
    p.eye = damp(p.eye, p.crouch ? CFG.eyeCrouch : CFG.eyeStand, 10, dt);
    // déplacement
    let mx = I.mx || 0, mz = I.mz || 0; const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; } if (p.hidden) { mx = mz = 0; }
    const moving = ml > 0.1; const canSprint = !p.crouch && !p.exhausted && p.stamina > 0 && mz > 0.1;
    p.sprint = !!I.sprint && moving && canSprint; const spd = p.crouch ? CFG.crouch : p.sprint ? CFG.sprint : CFG.walk;
    const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw), wx = sy * mz + cy * mx, wz = -cy * mz + sy * mx;
    p.vx = damp(p.vx, wx * spd, 12, dt); p.vz = damp(p.vz, wz * spd, 12, dt); const ox = p.x, oz = p.z;
    if (!p.hidden) C.move(p, p.vx * dt, p.vz * dt, dt);
    const sp = Math.hypot(p.x - ox, p.z - oz) / dt; p.speed = sp; p.moving = sp > 0.3;
    // endurance
    if (p.sprint) { p.stamina = Math.max(0, p.stamina - 17 * dt); p.regenT = 0.9; if (p.stamina <= 0) { p.exhausted = true; this.emit('winded', {}); } } else { p.regenT -= dt; if (p.regenT <= 0) p.stamina = Math.min(100, p.stamina + (moving ? 10 : 18) * dt); if (p.exhausted && p.stamina > 28) p.exhausted = false; }
    // bruit courant
    p.noiseNow = p.hidden ? 0 : !p.moving ? 1 : p.crouch ? 3 : p.sprint ? 22 : 8;
    if (p.moving && !p.hidden) { p.bob += sp * dt * (p.crouch ? 1.5 : 1.25); p.stepT -= sp * dt; if (p.stepT <= 0) { p.stepT = p.crouch ? 1.2 : p.sprint ? 1.9 : 1.5; this.emit('step', { sprint: p.sprint, crouch: p.crouch, surf: this.surface() }); } }
    this.noiseClock -= dt; if (this.noiseClock <= 0 && p.noiseNow >= 3) { this.noiseClock = 0.45; this.creature.hear({ x: p.x, y: p.y, z: p.z, r: p.noiseNow, kind: 'player' }); }
    // lampe
    const f = this.flash; if (f.on) { f.charge = Math.max(0, f.charge - CFG.flashDrain * dt); if (f.charge <= 0) { f.on = false; this.emit('sfx', { name: 'click' }); this.msg('La lampe s\'éteint. Plus de batterie.'); } }
    const cd = Math.hypot(this.creature.x - p.x, this.creature.z - p.z), crea = this.creature;
    f.flick = f.on ? (f.charge < 14 ? 0.55 + 0.45 * Math.sin(this.time * 31) * Math.sin(this.time * 7.3) : (cd < 9 && crea.state !== S.PATROL && Math.abs(p.y - crea.y) < 2.5 ? 0.82 + 0.18 * Math.sin(this.time * 45) : 1)) : 0; if (f.flick < 0) f.flick = 0.1;
    // actions
    if (I.flashPressed) { this.toggleFlash(); I.flashPressed = false; } if (I.batPressed) { this.useBattery(); I.batPressed = false; } if (I.medPressed) { this.useMedkit(); I.medPressed = false; } if (I.flarePressed) { this.throwFlare(); I.flarePressed = false; }
    this.target = this.findTarget(); const h = this.holdAction();
    if (I.interactHeld && h && this.target) { if (this.hold.id !== h.id) this.hold = { id: h.id, t: 0 }; this.hold.t += dt; if (this.hold.t >= h.dur) { this.completeHold(h.id); this.hold = { id: null, t: 0 }; I.interactHeld = false; I.interactPressed = false; } } else this.hold = { id: null, t: 0 };
    if (I.interactPressed) { I.interactPressed = false; if (!h || !I.interactHeld) this.interact(); }
    this.holdProgress = h && this.hold.id === h.id ? this.hold.t / h.dur : 0; this.holdDef = h;
    // groupe électrogène : grondement fort au démarrage puis bourdonnement
    if (this.flags.genOn) { this.genT += dt; this.genPulse = (this.genPulse || 0) - dt; if (this.genPulse <= 0) { this.genPulse = this.genT < CFG.genNoiseT ? 1.6 : 6; this.noise(27, 0, -30, this.genT < CFG.genNoiseT ? 70 : 16, 'generator'); } }
    // émission
    if (this.flags.transmitting) { this.transmitT -= dt; this.tNoise = (this.tNoise || 0) - dt; if (this.tNoise <= 0) { this.tNoise = 4; this.noise(-9, 0, -60, 60, 'transmit'); } if (this.transmitT <= 0) { this.setFlag('transmitting', false); this.setFlag('transmitted'); this.msg('SIGNAL ÉMIS. La balise de la zone d\'évacuation peut maintenant être allumée.', 6); this.emit('sfx', { name: 'sent' }); } }
    // balise / hélico
    if (this.flags.beaconOn && !this.flags.heliLanded) { this.heliT -= dt; this.beaconPulse = (this.beaconPulse || 0) - dt; if (this.beaconPulse <= 0) { this.beaconPulse = 7; this.noise(LM.lz.x, 0, LM.lz.z, 40, 'beacon'); } if (this.heliT <= 0) { this.setFlag('heliLanded'); this.msg('L\'hélicoptère se pose ! Rejoignez-le.', 6); this.emit('sfx', { name: 'heli' }); } }
    if (this.flags.heliLanded && !this.flags.victory) { const d = Math.hypot(p.x - LM.lz.x, p.z - LM.lz.z); if (d < 14) { this.setFlag('victory'); this.mode = 'victory'; this.emit('victory', {}); } }
    // zones & drapeaux
    if (p.y < -4 && !this.flags.underground) this.setFlag('underground'); if (Math.hypot(p.x - LM.lz.x, p.z - LM.lz.z) < LM.lz.r + 4 && !this.flags.reachedLZ) this.setFlag('reachedLZ');
    // fusées
    for (const fl of this.flares) { fl.t += dt; fl.pulse -= dt; if (fl.pulse <= 0 && fl.t < fl.life) { fl.pulse = 2.2; this.creature.hear({ x: fl.x, y: fl.y, z: fl.z, r: 25, kind: 'flare' }); } } this.flares = this.flares.filter((fl) => fl.t < fl.life + 2);
    this.updateDoors(dt);
    this.creature.update(dt);
    // peur (musique / effets)
    const c = this.creature, same = Math.abs(p.y - c.y) < 3; let fear = 0; if (same) { fear = clamp(1 - cd / 26, 0, 1) * (c.state === S.PATROL || c.state === S.LISTEN ? 0.45 : 1); if (c.state === S.CHASE || c.state === S.DETECT || c.state === S.ATTACK) fear = Math.max(fear, 0.75 + 0.25 * clamp(1 - cd / 14, 0, 1)); } p.fear = damp(p.fear, fear, fear > p.fear ? 3 : 0.8, dt);
    if (this.time - p.lastHurt > 0 && p.health < 100 && false) p.health += 0; // pas de régénération : les trousses sont rares par construction
  }
  surface() { const p = this.player; if (p.y < -4) return 'concrete'; const T = LM.tech; if (p.x > T.x0 && p.x < T.x1 && p.z > T.z0 && p.z < T.z1) return 'tile'; if (p.x > LM.garage.x0 && p.x < LM.garage.x1 && p.z > LM.garage.z0 && p.z < LM.garage.z1) return 'concrete'; if (p.x > LM.shed.x0 && p.x < LM.shed.x1 && p.z > LM.shed.z0 && p.z < LM.shed.z1) return 'concrete'; if (Math.hypot(p.x - LM.cabin.x, p.z - LM.cabin.z) < 5) return 'wood'; return p.z < -12 && p.z > -88 && Math.abs(p.x) < 42 ? 'gravel' : 'dirt'; }
  objective() { return currentObjective({ flags: this.flags, inv: this.inv }); }
}
export { S };
export const UNDERGROUND = UNDER;
