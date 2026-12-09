// Orchestration navigateur : rendu, entrées, audio, interface, boucle de jeu. La logique vit dans Sim (testable sans DOM).
import { Renderer, QUALITY } from './render/renderer.js';
import { buildSky } from './render/sky.js';
import { paintAtlas } from './render/atlasPainter.js';
import { buildCreatureMeshes, poseCreature } from './render/creatureModel.js';
import { buildHeli } from './world/heli.js';
import { labelUV } from './data/labels.js';
import { buildScreenMesh } from './world/itemMeshes.js';
import { buildLevel } from './world/level.js';
import { Sim } from './gameplay/sim.js';
import { SaveStore } from './save/save.js';
import { AudioEngine } from './audio/audio.js';
import { Input } from './ui/input.js';
import { UI } from './ui/ui.js';
import { M4, clamp, lerp, damp } from './core/math.js';
import { P as LM } from './world/zones.js';
import { S } from './ai/creature.js';

const DEFAULTS = { sens: 1, invertY: false, crouchToggle: false, reduceMotion: false, master: 0.8, sfx: 1, amb: 1, quality: 'medium', fov: 66, bright: 1, showPerf: false };
const LAMP_MESH = { tube: 'tube', flood: 'flood', bulb: 'lamp', redlamp: 'redlamp', greenlamp: 'redlamp' };
const hash = (a) => { const s = Math.sin(a * 127.1) * 43758.5453; return s - Math.floor(s); };

export class Game {
  constructor(canvas) {
    this.cv = canvas; this.store = new SaveStore(); this.settings = { ...DEFAULTS, ...(this.store.getSettings() || {}) }; this.state = 'boot'; this.time = 0; this.last = 0; this.panelOpen = false; this.fromInv = false;
    this.perf = { ring: new Float32Array(240), n: 0, i: 0 }; this.view = { yaw: 0, pitch: 0, eye: 1.6 }; this.shake = 0; this.dmg = 0; this.fd = [0, 0, -1]; this.fade = 0; this.under = 0; this.mpool = []; this.mi = 0; this.heliSpin = 0;
  }
  async init(progress) {
    const p = (v, t) => progress && progress(v, t); await new Promise((r) => setTimeout(r, 30));
    this.renderer = new Renderer(this.cv); this.renderer.setQuality(this.settings.quality); this.resize();
    p(0.1, 'Construction du monde…'); await new Promise((r) => setTimeout(r, 20));
    this.level = buildLevel(); p(0.5, 'Géométrie GPU…'); await new Promise((r) => setTimeout(r, 20));
    const r = this.renderer; r.setAtlas(paintAtlas());
    this.chunks = this.level.chunks.map((d) => ({ mesh: r.mesh(d), center: d.center, radius: d.radius })); this.skyMesh = r.mesh(buildSky());
    this.items = {}; for (const k in this.level.items) this.items[k] = r.mesh(this.level.items[k]);
    this.dynDoors = {}; for (const k in this.level.dynMeshes) this.dynDoors[k] = r.mesh(this.level.dynMeshes[k]);
    const cm = buildCreatureMeshes(); this.cmesh = {}; for (const k in cm) this.cmesh[k] = r.mesh(cm[k]); const hl = buildHeli(); this.heli = { body: r.mesh(hl.body), rotor: r.mesh(hl.rotor) };
    p(0.75, 'Navigation de la créature…'); await new Promise((r2) => setTimeout(r2, 20));
    this.sim = new Sim({ level: this.level, store: this.store, seed: (Date.now() & 0xffff) }); this.sim.initNav(); this.pickDoorSides();
    this.input = new Input(this.cv); this.input.sens = this.settings.sens; this.input.invertY = this.settings.invertY; this.input.crouchToggle = this.settings.crouchToggle; this.input.on('key', (c, e) => this.onKey(c, e)); this.input.on('lost', () => { if (this.state === 'play') this.pause(); });
    this.audio = new AudioEngine({ master: this.settings.master, sfx: this.settings.sfx, amb: this.settings.amb });
    this.ui = new UI(this); addEventListener('resize', () => this.resize()); document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'play') this.pause(); });
    this.ui.perfEl.classList.toggle('hidden', !this.settings.showPerf); this.sim.onEvent = null;
    p(1, 'Prêt'); this.toMenu(true); this.last = performance.now(); requestAnimationFrame((t) => this.loop(t));
  }
  // choisit pour chaque porte le sens d'ouverture qui n'entre pas dans un mur
  pickDoorSides() {
    const C = this.level.C; for (const d of this.level.ctx.doors) {
      const was = d.collider.on; d.collider.on = false; const ym = (d.y ?? 0) + Math.min(1.0, d.h * 0.5); let best = 1, bs = 1e9;
      for (const sgn of [1, -1]) {
        let n = 0;
        if (d.kind === 'slide') { for (let k = 0; k < 7; k++) { const s = (k / 6) * d.w, off = sgn * d.dir * d.slide; const x = d.axis === 'x' ? d.x + d.dir * s + off : d.x, z = d.axis === 'z' ? d.z + d.dir * s + off : d.z; if (C.blocked(x, z, 0.05, ym, ym + 0.3)) n++; } }
        else { const th = d.yaw + sgn * Math.PI / 2; for (let k = 1; k < 5; k++) { const s = (k / 4) * d.w; if (C.blocked(d.x + Math.cos(th) * s, d.z - Math.sin(th) * s, 0.05, ym, ym + 0.3)) n++; } }
        if (n < bs) { bs = n; best = sgn; }
      }
      d.side = best; d.collider.on = was;
    }
  }
  resize() { const dpr = Math.min(window.devicePixelRatio || 1, 1.5), w = Math.max(320, Math.round(innerWidth * dpr)), h = Math.max(240, Math.round(innerHeight * dpr)); this.renderer.resize(w, h); }
  setSetting(k, v) {
    this.settings[k] = v; this.store.setSettings(this.settings);
    if (k === 'sens') this.input.sens = v; else if (k === 'invertY') this.input.invertY = v; else if (k === 'crouchToggle') this.input.crouchToggle = v; else if (['master', 'sfx', 'amb'].includes(k)) this.audio.setVolume(k, v);
    else if (k === 'quality') { this.renderer.setQuality(v); this.resize(); } else if (k === 'showPerf') this.ui.perfEl.classList.toggle('hidden', !v);
  }
  // ---------- états ----------
  toMenu(first) { this.state = 'menu'; this.sim.mode = 'menu'; this.panelOpen = false; this.input.enabled = false; this.input.unlock(); this.ui.show('menu'); this.ui.refreshMenu(); if (this.audio.ready) this.audio.suspend(); this.menuT = 0; void first; }
  startAudio() { this.audio.start(); this.audio.resume(); }
  screenMesh(id) { const c = this.screenCache || (this.screenCache = {}); if (c[id] === undefined) { try { c[id] = this.renderer.mesh(buildScreenMesh(labelUV(id))); } catch { c[id] = null; } } return c[id]; }
  newGame() { this.startAudio(); this.store.clear(); this.sim.startNew(); this.enterPlay(); this.ui.say('Derrière vous, le fourgon vide. KESTREL-9 est plus loin, vers le nord.', 6); }
  continueGame() { this.startAudio(); if (!this.sim.loadSaved()) return this.newGame(); this.enterPlay(); this.ui.say('Partie reprise : ' + this.sim.checkpointName, 3); }
  retry() { this.startAudio(); if (this.store.has()) this.sim.loadSaved(); else this.sim.startNew(); this.fade = 1; this.enterPlay(); }
  enterPlay() { this.state = 'play'; this.input.reset(); this.input.enabled = true; this.view = { yaw: this.sim.player.yaw, pitch: this.sim.player.pitch, eye: this.sim.player.eye }; this.ui.showHud(); this.ui._itemSig = ''; this.ui.lastZone = ''; this.input.lock(); this.audio.resume(); this.sim.drain(); this.panelOpen = false; this.dmg = 0; }
  pause() { if (this.state !== 'play') return; this.state = 'paused'; this.input.enabled = false; this.input.unlock(); this.audio.suspend(); this.ui.pauseInfo.textContent = `Point de contrôle : ${this.sim.checkpointName} · ${Math.floor(this.sim.playTime / 60)} min de jeu`; this.ui.show('pause'); this.ui.hud.classList.remove('hidden'); }
  resume() { if (this.state !== 'paused') return; this.ui.showHud(); this.state = 'play'; this.input.reset(); this.input.enabled = true; this.input.lock(); this.audio.resume(); }
  openPanel(kind, data, fromInv = false) {
    if (this.state !== 'play' && this.state !== 'paused' && !(this.state === 'panel')) return; const wasPaused = this.state === 'paused';
    this.state = 'panel'; this.panelOpen = true; this.fromInv = fromInv || kind === 'inventory' || this.fromInv; this.panelPauses = kind === 'inventory' || this.fromInv || wasPaused; this.input.enabled = false; this.input.unlock(); this.ui.openPanel(kind, data);
    if (wasPaused) { this.ui.screens.pause.classList.add('hidden'); this.ui.hud.classList.remove('hidden'); }
  }
  closePanel() {
    if (this.state !== 'panel') return; const kind = this.ui.panelKind; this.ui.closePanel();
    if (kind === 'note' && this.fromInv) { this.openPanel('inventory'); return; }
    this.panelOpen = false; this.fromInv = false; this.state = 'play'; this.input.reset(); this.input.enabled = true; this.input.lock(); this.ui.hud.classList.remove('dimmed');
  }
  onKey(c, e) {
    if (c === 'F3') { this.setSetting('showPerf', !this.settings.showPerf); return true; }
    if (this.state === 'play') { if (c === 'Escape') { this.pause(); return true; } if (c === 'Tab' || c === 'KeyI') { this.openPanel('inventory'); return true; } return false; }
    if (this.state === 'panel') { if (this.ui.panelKey(e)) return true; if (c === 'Escape' || (c === 'KeyE' && this.ui.panelKind !== 'tuner' && this.ui.panelKind !== 'keypad') || c === 'Tab' || (c === 'KeyI' && this.ui.panelKind === 'inventory')) { this.closePanel(); return true; } return false; }
    if (this.state === 'paused' && c === 'Escape') { if (this.ui.current === 'settings') this.ui.back(); else this.resume(); return true; }
    if (this.state === 'menu' && c === 'Escape' && (this.ui.current === 'howto' || this.ui.current === 'settings')) { this.ui.back(); return true; }
    return false;
  }
  // ---------- boucle ----------
  loop(ts) {
    requestAnimationFrame((t) => this.loop(t)); this.rawDt = Math.max(0.0005, (ts - this.last) / 1000); const dt = Math.min(0.1, this.rawDt); this.last = ts; this.frame(dt);
  }
  frame(dt) {
    const sim = this.sim, t0 = performance.now(); this.time += dt;
    const live = this.state === 'play' || (this.state === 'panel' && !this.panelPauses);
    if (live) { const I = this.input.poll(dt); if (this.state === 'panel') { I.mx = I.mz = 0; I.sprint = false; I.crouch = false; I.interactHeld = false; I.interactPressed = false; I.dyaw = I.dpitch = 0; } sim.update(dt, I); this.handleEvents(sim.drain()); this.view.yaw = sim.player.yaw; this.view.pitch = sim.player.pitch; this.view.eye = sim.player.eye; this.ui.update(sim, dt); }
    else if (this.state === 'defeat') this.defeatCam(dt);
    if (this.state === 'menu') this.menuT += dt;
    this.dmg = Math.max(0, this.dmg - dt * 1.6); this.shake = Math.max(0, this.shake - dt * 2.2); this.fade = Math.max(0, this.fade - dt * 0.8);
    if (this.audio.ready && (this.state === 'play' || this.state === 'panel' || this.state === 'defeat')) { const p = sim.player; this.audio.update(sim, dt, { x: p.x, y: p.y + p.eye, z: p.z, yaw: this.view.yaw }); }
    this.draw(dt); const ms = performance.now() - t0; const P = this.perf; P.ring[P.i] = (this.rawDt || dt) * 1000; P.i = (P.i + 1) % P.ring.length; P.n = Math.min(P.n + 1, P.ring.length); P.cpu = ms;
    this.adaptRes(this.rawDt || dt);
    if (this.settings.showPerf && (P.i & 15) === 0) { const s = this.perfStats(); this.ui.perfEl.textContent = `${s.avgFps.toFixed(0)} fps (moy.)  p95 ${s.p95ms.toFixed(1)} ms\ncpu frame ${P.cpu.toFixed(1)} ms\ndraws ${s.draws}  tris ${(s.tris / 1000).toFixed(0)}k\nqualité ${s.quality} (${(s.scale * 100) | 0}%)`; }
  }
  // Résolution dynamique : vise ~60 fps en réduisant l'échelle de rendu (et les ombres en dernier recours), puis la remonte si la marge existe.
  adaptRes(rdt) {
    if (this.fixedRes === undefined) this.fixedRes = /[?&]fixedres/.test(location.search);
    if (this.fixedRes || this.state !== 'play') { this.ad = null; return; }
    const A = this.ad || (this.ad = { t: 0, n: 0, sum: 0, cool: 3 });
    if (rdt > 0.25) return; // pause d'onglet, chargement : on ignore
    A.t += rdt; A.n++; A.sum += rdt; if (A.t < 1.2) return;
    const avg = (A.sum / A.n) * 1000, r = this.renderer; A.t = A.n = A.sum = 0;
    if (A.cool > 0) { A.cool--; return; }
    if (avg > 21) { if (r.setScale(r.scale - (avg > 30 ? 0.1 : 0.05))) A.cool = 1; else if (avg > 26 && r.shadows) { r.shadows = false; A.cool = 2; } }
    else if (avg < 13.5 && r.scale < r.scaleCap) { if (r.setScale(r.scale + 0.05)) A.cool = 2; }
  }
  perfStats() { const P = this.perf, a = Array.from(P.ring.subarray(0, P.n)).sort((x, y) => x - y), avg = a.reduce((s, v) => s + v, 0) / (a.length || 1); return { avgMs: avg, avgFps: 1000 / (avg || 1), p95ms: a[Math.floor(a.length * 0.95)] || 0, worstMs: a[a.length - 1] || 0, samples: a.length, draws: this.renderer.stats.draws, tris: this.renderer.stats.tris, quality: this.renderer.quality, scale: this.renderer.scale, cpuMs: P.cpu }; }
  handleEvents(evs) {
    for (const ev of evs) {
      this.audio.onEvent(ev);
      switch (ev.type) {
        case 'msg': this.ui.say(ev.text, ev.dur); break;
        case 'ui': this.openPanel(ev.panel, ev); break;
        case 'hurt': this.dmg = 1; this.shake = 1; this.ui.flashDamage(1); break;
        case 'saved': this.ui.notify('Point de contrôle enregistré'); break;
        case 'noteNew': this.ui.notify('Document ajouté au journal'); break;
        case 'defeat': this.onDefeat(ev); break;
        case 'victory': this.onVictory(); break;
        case 'cstun': this.ui.say('Il recule devant la lumière !', 2); break;
        default: break;
      }
    }
  }
  onDefeat(ev) { this.state = 'defeat'; this.input.enabled = false; this.input.unlock(); this.closePanelSilent(); this.fade = 0; this.defT = 0; this.ui.defeatText.textContent = ev.cause === 'creature' ? 'L\'Écouteur n\'a pas besoin d\'yeux. Il vous a entendu respirer.' : 'Vous n\'avez pas survécu.'; this.ui.btnRetry.textContent = this.store.has() ? `Reprendre : ${this.sim.checkpointName}` : 'Recommencer'; setTimeout(() => { if (this.state === 'defeat') this.ui.show('defeat'); }, 1800); }
  closePanelSilent() { this.ui.closePanel(); this.panelOpen = false; this.fromInv = false; }
  onVictory() { this.state = 'victory'; this.input.enabled = false; this.input.unlock(); this.closePanelSilent(); const s = this.sim; this.ui.victoryStats.replaceChildren(...[['Durée', `${Math.floor(s.playTime / 60)} min ${String(Math.floor(s.playTime % 60)).padStart(2, '0')} s`], ['Documents lus', `${s.notes.size} / 13`], ['Morts', String(s.deaths)], ['Fusées utilisées', String(s.stats.flaresUsed)], ['Cachettes', String(s.stats.hides)]].flatMap(([a, b]) => { const x = document.createElement('span'), y = document.createElement('b'); x.textContent = a; y.textContent = b; return [x, y]; })); setTimeout(() => { if (this.state === 'victory') this.ui.show('victory'); }, 2500); this.store.clear(); }
  defeatCam(dt) {
    this.defT += dt; const p = this.sim.player, c = this.sim.creature, v = this.view; const tgt = Math.atan2(c.x - p.x, -(c.z - p.z)); let da = tgt - v.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); v.yaw += da * Math.min(1, dt * 4); v.pitch = damp(v.pitch, 0.35, 2, dt); v.eye = damp(v.eye, 0.35, 1.6, dt);
  }
  // ---------- rendu ----------
  M() { let m = this.mpool[this.mi]; if (!m) m = this.mpool[this.mi] = new Float32Array(16); this.mi++; return m; }
  draw(dt) {
    const sim = this.sim, p = sim.player, r = this.renderer, S_ = this.settings, f = sim.flags, t = this.time; this.mi = 0; const menu = this.state === 'menu';
    // caméra
    let cx, cy, cz, yaw, pitch;
    if (menu) { const a = this.menuT * 0.06; cx = 0.6 + Math.sin(a) * 1.2; cz = 118; cy = this.level.H.at(cx, cz) + 1.7; yaw = Math.sin(a * 0.7) * 0.28 - 0.1; pitch = -0.04 + Math.sin(a * 1.3) * 0.02; }
    else { cx = p.x; cz = p.z; cy = p.y + this.view.eye; yaw = this.view.yaw; pitch = this.view.pitch; if (p.hidden) { cy = p.y + 1.45; } }
    if (this.debugCam) { const d = this.debugCam; cx = d.x; cy = d.y; cz = d.z; yaw = d.yaw; pitch = d.pitch; }
    let fovDeg = S_.fov; const rm = S_.reduceMotion;
    if (!menu && !rm && this.state !== 'defeat') {
      const sp = clamp(p.speed / 5, 0, 1); cy += Math.sin(p.bob * 2.0) * 0.032 * sp * (p.crouch ? 0.6 : 1); cx += Math.cos(p.bob) * 0.012 * sp * Math.cos(yaw); cz += Math.cos(p.bob) * 0.012 * sp * Math.sin(yaw); if (p.sprint) fovDeg += 4;
      if (this.shake > 0) { cx += (Math.random() - 0.5) * 0.06 * this.shake; cy += (Math.random() - 0.5) * 0.05 * this.shake; pitch += (Math.random() - 0.5) * 0.04 * this.shake; }
    }
    const cp = Math.cos(pitch), fx = Math.sin(yaw) * cp, fy = Math.sin(pitch), fz = -Math.cos(yaw) * cp;
    const cam = { x: cx, y: cy, z: cz, fx, fy, fz, fov: fovDeg * Math.PI / 180 };
    // environnement
    const u = clamp((-p.y - 1) / 6, 0, 1); this.under = menu ? 0 : damp(this.under, u, 6, dt); const w = this.under, br = S_.bright;
    const mix = (a, b) => a.map((v, i) => lerp(v, b[i], w));
    const env = { fog: mix([0.027, 0.042, 0.064], [0.012, 0.014, 0.018]), fogDen: lerp(0.014, 0.034, w), fogH: lerp(1.5, 0, w), ambS: mix([0.1, 0.135, 0.2], [0.03, 0.034, 0.042]), ambG: mix([0.04, 0.04, 0.036], [0.02, 0.02, 0.022]), ambIn: mix([0.045, 0.047, 0.055], [0.05, 0.054, 0.064]), moonDir: [-0.5, 0.6, -0.6], moonCol: mix([0.24, 0.32, 0.52], [0, 0, 0]), exposure: lerp(2.3, 2.2, w) * br, drawDist: lerp(135, 80, w) };
    // lampe torche (retard de visée)
    const fs = this.fd, k = Math.min(1, dt * 14); fs[0] = lerp(fs[0], fx, k); fs[1] = lerp(fs[1], fy, k); fs[2] = lerp(fs[2], fz, k); const fl = Math.hypot(fs[0], fs[1], fs[2]) || 1;
    const rx = Math.cos(yaw), rz = Math.sin(yaw); const flash = { on: menu ? 0.8 : sim.flash.flick, x: cx + rx * 0.16 + fx * 0.25, y: cy - 0.14, z: cz + rz * 0.16 + fz * 0.25, dx: fs[0] / fl, dy: fs[1] / fl, dz: fs[2] / fl, col: [1, 0.93, 0.78], innerAngle: 0.2, outerAngle: 0.44, range: 36 };
    // objets dynamiques
    const dyn = []; const lights = []; const near = (x, z, d) => Math.abs(x - cx) < d && Math.abs(z - cz) < d;
    for (const d of sim.doors) {
      if (!near(d.cx, d.cz, 70)) continue; const m = this.M(); const e = d.t * d.t * (3 - 2 * d.t);
      if (d.kind === 'slide') { const off = d.side * d.dir * d.slide * e; M4.trs(m, d.x + (d.axis === 'x' ? off : 0), d.y ?? 0, d.z + (d.axis === 'z' ? off : 0), 0, d.yaw, 0); } else M4.trs(m, d.x, d.y ?? 0, d.z, 0, d.yaw + d.side * e * Math.PI * 0.5, 0);
      dyn.push({ mesh: this.dynDoors[d.mesh], model: m, radius: Math.max(d.w, d.h) + 1, shadow: true });
    }
    for (const pk of sim.pickups) {
      if (sim.picked.has(pk.id) || pk.hidden || !near(pk.x, pk.z, 45)) continue; if (pk.decor && sim.notes.has(pk.noteId) && false) continue; const m = this.M(), bob = pk.decor ? 0 : Math.sin(t * 1.8 + pk.rot) * 0.025;
      M4.trs(m, pk.x, pk.y + bob + (pk.ground ? 0 : 0.02), pk.z, pk.item === 'cutters' || pk.item === 'fuse' ? 0.2 : 0, pk.rot + (pk.decor ? 0 : t * 0.4), 0); dyn.push({ mesh: this.items[pk.item], model: m, radius: 1, emit: pk.decor ? 0.02 : 0.09 + 0.05 * Math.sin(t * 2 + pk.rot), shadow: false });
    }
    const lampCand = [];
    for (const l of sim.lamps) {
      if (!sim.groupOn(l.group) || !near(l.x, l.z, 60)) continue; const fk = l.flicker ? 1 - l.flicker * (hash(Math.floor(t * 9) + l.x * 3.1 + l.z) > 0.82 ? 0.85 : 0) * (hash(Math.floor(t * 31) + l.x) > 0.3 ? 1 : 0.4) : 1;
      const mk = LAMP_MESH[l.kind]; if (mk && this.items[mk]) { const m = this.M(); M4.trs(m, l.x, l.y, l.z, 0, l.yaw || 0, 0, l.kind === 'bulb' ? 0.7 : 1, l.kind === 'bulb' ? 0.7 : 1, l.kind === 'bulb' ? 0.7 : 1); dyn.push({ mesh: this.items[mk], model: m, radius: 1.5, emit: fk, tint: l.kind === 'greenlamp' ? [0.1, 1, 0.3] : l.kind === 'redlamp' ? [1, 0.25, 0.15] : l.color.map((v) => 0.4 + v * 0.6), shadow: false, cull: false }); }
      const dd = Math.hypot(l.x - cx, l.z - cz, l.y - cy); if (dd < l.rad + 10) lampCand.push({ dd, x: l.x, y: l.y - 0.1, z: l.z, rad: l.rad, r: l.color[0] * l.intensity * fk, g: l.color[1] * l.intensity * fk, b: l.color[2] * l.intensity * fk });
    }
    for (const sc of this.level.ctx.screens) { if (!sim.groupOn(sc.group) || !near(sc.x, sc.z, 40)) continue; const m = this.M(); M4.trs(m, sc.x, sc.y, sc.z, sc.tilt || 0, sc.ry || 0, 0, sc.w, sc.h, 1); const tn = sc.tint || [0.5, 0.9, 0.7]; const sm = sc.label ? this.screenMesh(sc.label) : null; dyn.push(sm ? { mesh: sm, model: m, radius: 2, emit: 1, shadow: false } : { mesh: this.items.screen, model: m, radius: 2, emit: 1, tint: tn, shadow: false }); lampCand.push({ dd: Math.hypot(sc.x - cx, sc.z - cz), x: sc.x, y: sc.y, z: sc.z + 0.3, rad: 3.5, r: tn[0] * 0.25, g: tn[1] * 0.25, b: tn[2] * 0.25 }); }
    for (const fr of sim.flares) { const m = this.M(); const live = fr.t < fr.life, fk = live ? 0.85 + 0.15 * Math.sin(t * 40 + fr.x) : Math.max(0, 1 - (fr.t - fr.life) / 2); M4.trs(m, fr.x, fr.y, fr.z, 0, 0, 1.45); dyn.push({ mesh: this.items.flareLit, model: m, radius: 1, emit: 0.9 * fk, shadow: false }); lampCand.push({ dd: Math.hypot(fr.x - cx, fr.z - cz), x: fr.x, y: fr.y + 0.4, z: fr.z, rad: 16, r: 1.6 * fk, g: 0.34 * fk, b: 0.16 * fk }); }
    lampCand.sort((a, b) => a.dd - b.dd); for (let i = 0; i < Math.min(8, lampCand.length); i++) lights.push(lampCand[i]);
    // créature
    const c = sim.creature; if (!menu && Math.hypot(c.x - cx, c.z - cz) < env.drawDist + 5) { const parts = poseCreature(c, this.cmesh, t, []); for (const q of parts) { const m = this.M(); m.set(q.model); dyn.push({ mesh: q.mesh, model: m, radius: q.radius, shadow: true }); } }
    // hélicoptère
    if (f.beaconOn && sim.heliT < 30) { const lz = LM.lz, a = f.heliLanded ? 1 : clamp(1 - sim.heliT / 24, 0, 1), e = a * a * (3 - 2 * a); const hx = lz.x + (1 - e) * -130, hz = lz.z + (1 - e) * 60, hy = (1 - e) * (1 - e) * 45 + 0.05; this.heliSpin += dt * (f.heliLanded ? 22 : 34); const m1 = this.M(), m2 = this.M(); M4.trs(m1, hx, hy, hz, 0.0, Math.PI * 0.85, 0); M4.trs(m2, hx, hy, hz, 0, this.heliSpin, 0); const hm = Math.hypot(hx - cx, hz - cz); if (hm < 200) { dyn.push({ mesh: this.heli.body, model: m1, radius: 7, shadow: false, cull: false }, { mesh: this.heli.rotor, model: m2, radius: 7, shadow: false, cull: false }); if (hm < 160) lights.unshift({ x: hx, y: hy + 1, z: hz, rad: 26, r: 0.9, g: 0.95, b: 1.0, dd: 0 }); lights.length = Math.min(lights.length, 8); } }
    // particules (poussière en suspension)
    const pc = Math.min(r.maxParticles, 120), pd = this.pdata || (this.pdata = new Float32Array(300 * 8)); let n = 0;
    for (let i = 0; i < pc; i++) { const s = i * 7.13; const ox = ((hash(s) * 16 + t * (0.15 + hash(s + 1) * 0.2)) % 16) - 8, oy = ((hash(s + 2) * 6 + t * 0.08) % 6) - 2.2, oz = ((hash(s + 3) * 16 + t * 0.1 * hash(s + 4)) % 16) - 8; const o = n * 8; pd[o] = cx + ox; pd[o + 1] = cy + oy; pd[o + 2] = cz + oz; pd[o + 3] = 0.035 + hash(s + 5) * 0.03; pd[o + 4] = 0.6; pd[o + 5] = 0.65; pd[o + 6] = 0.7; pd[o + 7] = 0.35 * (0.5 + 0.5 * Math.sin(t * 0.7 + s)); n++; }
    // post
    const hurt = menu ? 0 : (1 - p.health / 100); const near_c = Math.max(0, 1 - Math.hypot(c.x - p.x, c.z - p.z) / 16) * (Math.abs(c.y - p.y) < 3 ? 1 : 0);
    const post = { vig: p.hidden ? 1.0 : 0.85, grain: 0.011 + 0.02 * p.fear, aberr: 0.25 + 0.6 * p.fear + this.dmg * 0.6, hurt: clamp(hurt * 0.9 - 0.15, 0, 0.8), dmg: this.dmg * 0.8, static: clamp(near_c * 0.35 * (menu ? 0 : 1) + (c.state === S.STUNNED ? 0.5 : 0), 0, 1), fade: this.state === 'defeat' ? clamp((this.defT || 0) / 2.0, 0, 1) * 0.85 : this.fade, fear: rm ? 0 : p.fear, bright: 1.0 };
    r.render({ cam, chunks: this.chunks, dyn, lights, flash, env, particles: { data: pd, count: n }, post, time: t, sky: this.skyMesh });
  }
}
