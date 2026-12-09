// Moteur audio 100 % procédural (WebAudio) : ambiances, pas, machines, créature, radio, tension, interactions. Aucun fichier audio.
import { S } from '../ai/creature.js';
import { clamp } from '../core/math.js';

const rnd = Math.random;
export class AudioEngine {
  constructor(settings) { this.set = { master: 0.8, sfx: 1, amb: 1, ...(settings || {}) }; this.ctx = null; this.ready = false; this.cam = { x: 0, y: 0, z: 0, yaw: 0 }; this.sim = null; this.clickT = 0; this.beatT = 0; this.nextAmb = 8; this.growlT = 0; this.stepSide = 0; this.lastState = null; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const c = (this.ctx = new AC());
    this.master = c.createGain(); this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 5; this.master.connect(this.comp); this.comp.connect(c.destination);
    this.sfx = c.createGain(); this.amb = c.createGain(); this.mus = c.createGain(); this.sfx.connect(this.master); this.amb.connect(this.master); this.mus.connect(this.master); this.applyVolumes();
    // bruit blanc bouclé
    const nb = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noiseBuf = nb;
    this.buildAmbience(); this.ready = true;
  }
  applyVolumes() { if (!this.ctx) return; const t = this.ctx.currentTime; this.master.gain.setTargetAtTime(this.set.master, t, 0.05); this.sfx.gain.setTargetAtTime(this.set.sfx, t, 0.05); this.amb.gain.setTargetAtTime(this.set.amb, t, 0.05); this.mus.gain.setTargetAtTime(this.set.amb, t, 0.05); }
  setVolume(k, v) { this.set[k] = v; this.applyVolumes(); }
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); } resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  noiseSrc(loop = true) { const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = loop; s.loopStart = 0; if (loop) s.start(0, Math.random() * 2); return s; }
  osc(type, f, dest) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(dest); o.start(); return o; }
  buildAmbience() {
    const c = this.ctx, A = (this.A = {});
    // vent
    A.windG = c.createGain(); A.windG.gain.value = 0; const wf = c.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 380; wf.Q.value = 0.5; this.noiseSrc().connect(wf); wf.connect(A.windG); A.windG.connect(this.amb); A.windF = wf;
    const lfo = c.createOscillator(); lfo.frequency.value = 0.13; const lg = c.createGain(); lg.gain.value = 220; lfo.connect(lg); lg.connect(wf.frequency); lfo.start();
    const w2 = c.createBiquadFilter(); w2.type = 'lowpass'; w2.frequency.value = 160; this.noiseSrc().connect(w2); A.rumbleG = c.createGain(); A.rumbleG.gain.value = 0; w2.connect(A.rumbleG); A.rumbleG.connect(this.amb);
    // grillons
    A.cricG = c.createGain(); A.cricG.gain.value = 0; for (const [f, m] of [[4300, 11], [4700, 9], [5100, 13]]) { const o = c.createOscillator(); o.frequency.value = f; const mod = c.createGain(); mod.gain.value = 0.0; const l = c.createOscillator(); l.type = 'square'; l.frequency.value = m; const lg2 = c.createGain(); lg2.gain.value = 0.012; l.connect(lg2); lg2.connect(mod.gain); o.connect(mod); mod.connect(A.cricG); o.start(); l.start(); } A.cricG.connect(this.amb);
    // bourdon intérieur / souterrain
    A.humG = c.createGain(); A.humG.gain.value = 0; const hf = c.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 220; hf.connect(A.humG); A.humG.connect(this.amb); this.osc('sawtooth', 50, hf); this.osc('sawtooth', 50.6, hf); this.osc('sine', 100, hf); A.humF = hf;
    A.droneG = c.createGain(); A.droneG.gain.value = 0; const df = c.createBiquadFilter(); df.type = 'lowpass'; df.frequency.value = 140; df.connect(A.droneG); A.droneG.connect(this.amb); this.osc('sawtooth', 34, df); this.osc('sawtooth', 34.4, df); A.droneF = df;
    // générateur (spatialisé)
    A.genG = c.createGain(); A.genG.gain.value = 0; A.genLP = c.createBiquadFilter(); A.genLP.type = 'lowpass'; A.genLP.frequency.value = 600; A.genPan = c.createStereoPanner(); A.genLP.connect(A.genG); A.genG.connect(A.genPan); A.genPan.connect(this.amb);
    const gs = this.osc('sawtooth', 46, A.genLP); const gl = c.createOscillator(); gl.frequency.value = 11; const glg = c.createGain(); glg.gain.value = 5; gl.connect(glg); glg.connect(gs.frequency); gl.start(); const gn = c.createBiquadFilter(); gn.type = 'lowpass'; gn.frequency.value = 300; this.noiseSrc().connect(gn); gn.connect(A.genLP);
    // tension
    A.tenG = c.createGain(); A.tenG.gain.value = 0; this.osc('sine', 55, A.tenG); this.osc('sine', 58.3, A.tenG); const hi = c.createGain(); hi.gain.value = 0.05; this.osc('sine', 1760, hi); const tl = c.createOscillator(); tl.frequency.value = 6.5; const tlg = c.createGain(); tlg.gain.value = 0.05; tl.connect(tlg); tlg.connect(hi.gain); tl.start(); hi.connect(A.tenG); A.tenG.connect(this.mus);
    // radio (parasites proportionnels à la proximité)
    A.radG = c.createGain(); A.radG.gain.value = 0; const rf = c.createBiquadFilter(); rf.type = 'bandpass'; rf.frequency.value = 2400; rf.Q.value = 0.8; this.noiseSrc().connect(rf); rf.connect(A.radG); A.radG.connect(this.mus); A.radF = rf;
    // créature : grondement continu en poursuite
    A.gro = c.createGain(); A.gro.gain.value = 0; A.groPan = c.createStereoPanner(); const grf = c.createBiquadFilter(); grf.type = 'lowpass'; grf.frequency.value = 420; grf.connect(A.gro); A.gro.connect(A.groPan); A.groPan.connect(this.sfx); const g1 = this.osc('sawtooth', 62, grf), g2 = this.osc('sawtooth', 65.5, grf); A.gro1 = g1; A.gro2 = g2; A.groLP = grf;
    // hélicoptère
    A.heliG = c.createGain(); A.heliG.gain.value = 0; A.heliPan = c.createStereoPanner(); const hl = c.createBiquadFilter(); hl.type = 'lowpass'; hl.frequency.value = 260; this.noiseSrc().connect(hl); const hm = c.createGain(); hm.gain.value = 0.5; hl.connect(hm); hm.connect(A.heliG); const hlf = c.createOscillator(); hlf.frequency.value = 13; const hlg = c.createGain(); hlg.gain.value = 0.5; hlf.connect(hlg); hlg.connect(hm.gain); hlf.start(); this.osc('sawtooth', 70, hl); A.heliG.connect(A.heliPan); A.heliPan.connect(this.amb);
  }
  // --- spatialisation maison : gain, panoramique, passe-bas d'occultation ---
  spat(x, y, z, ref = 5, level = 1) {
    const c = this.cam, dx = x - c.x, dy = y - c.y, dz = z - c.z, d = Math.hypot(dx, dy, dz) || 0.01; const rx = Math.cos(c.yaw), rz = Math.sin(c.yaw); let pan = clamp((dx * rx + dz * rz) / d, -1, 1) * clamp(d / 3, 0, 1);
    let gain = level / (1 + (d / ref) * (d / ref)); const blk = this.sim ? this.sim.level.C.countBlockers(c.x, c.y, c.z, x, y, z) : 0; gain *= Math.pow(0.55, Math.min(blk, 4)); return { gain, pan, lp: blk ? 700 - Math.min(blk, 4) * 120 : 16000, d, blk };
  }
  burst({ type = 'bandpass', f = 1000, q = 1, dur = 0.08, vol = 0.3, attack = 0.002, sp = null, bus = this.sfx, f2 = null, delay = 0 }) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(); s.buffer = this.noiseBuf; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur); fl.Q.value = q;
    const g = c.createGain(); const v = vol * (sp ? sp.gain : 1); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(fl); let n = fl; if (sp && sp.lp < 15000) { const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = sp.lp; fl.connect(lp); n = lp; } n.connect(g);
    let out = g; if (sp) { const p = c.createStereoPanner(); p.pan.value = sp.pan; g.connect(p); out = p; } out.connect(bus); s.start(t, Math.random() * 2, dur + 0.05);
  }
  tone({ type = 'sine', f = 440, f2 = null, dur = 0.2, vol = 0.2, attack = 0.005, sp = null, bus = this.sfx, delay = 0, dist = 0 }) {
    if (!this.ready) return; const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = c.createGain(); const v = vol * (sp ? sp.gain : 1); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); let n = o;
    if (dist) { const w = c.createWaveShaper(), k = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; k[i] = Math.tanh(x * dist); } w.curve = k; o.connect(w); n = w; } n.connect(g);
    let out = g; if (sp) { const p = c.createStereoPanner(); p.pan.value = sp.pan; g.connect(p); out = p; } out.connect(bus); o.start(t); o.stop(t + dur + 0.05);
  }
  // ---------- événements ponctuels ----------
  onEvent(ev) {
    if (!this.ready) return; const sim = this.sim, p = sim ? sim.player : null;
    switch (ev.type) {
      case 'step': {
        const s = ev.surf, v = ev.crouch ? 0.05 : ev.sprint ? 0.2 : 0.11; this.stepSide ^= 1; const j = 0.85 + rnd() * 0.3;
        if (s === 'dirt') { this.burst({ type: 'lowpass', f: 700 * j, dur: 0.12, vol: v * 2.4 }); this.burst({ type: 'highpass', f: 2500, dur: 0.05, vol: v * 0.7, delay: 0.015 }); }
        else if (s === 'gravel') { this.burst({ type: 'highpass', f: 1500 * j, q: 0.7, dur: 0.14, vol: v * 1.6 }); this.burst({ type: 'lowpass', f: 500, dur: 0.1, vol: v * 1.8 }); }
        else if (s === 'wood') { this.burst({ type: 'bandpass', f: 280 * j, q: 2, dur: 0.14, vol: v * 3 }); this.tone({ f: 110 * j, f2: 80, dur: 0.12, vol: v * 1.4 }); }
        else if (s === 'tile') { this.burst({ type: 'bandpass', f: 1800 * j, q: 1.2, dur: 0.07, vol: v * 1.8 }); this.burst({ type: 'lowpass', f: 400, dur: 0.1, vol: v * 1.6 }); }
        else { this.burst({ type: 'bandpass', f: 1000 * j, q: 0.9, dur: 0.09, vol: v * 1.9 }); this.burst({ type: 'lowpass', f: 300, dur: 0.12, vol: v * 1.6 }); }
        break;
      }
      case 'cstep': { const sp = this.spat(ev.x, ev.y + 1, ev.z, 6, ev.run ? 1.4 : 0.9); if (sp.gain > 0.01) { this.burst({ type: 'lowpass', f: 180, dur: 0.18, vol: 0.7, sp }); this.burst({ type: 'bandpass', f: 900, q: 1.5, dur: 0.05, vol: 0.25, sp }); } break; }
      case 'door': { const sp = this.spat(ev.x, ev.y, ev.z, 5, 1); if (ev.kind === 'slide') { this.burst({ type: 'lowpass', f: 400, f2: 250, dur: 1.4, vol: 0.5, sp, attack: 0.1 }); this.tone({ type: 'sawtooth', f: 60, f2: 45, dur: 1.2, vol: 0.12, sp }); } else { this.tone({ type: 'sawtooth', f: 140, f2: 210, dur: 0.5, vol: 0.05, sp, attack: 0.15 }); this.burst({ type: 'bandpass', f: 500, q: 4, f2: 900, dur: 0.5, vol: 0.2, sp, attack: 0.1 }); this.burst({ type: 'lowpass', f: 200, dur: 0.15, vol: 0.6, sp, delay: 0.45 }); } break; }
      case 'pickup': this.tone({ f: 740, dur: 0.18, vol: 0.12 }); this.tone({ f: 1110, dur: 0.3, vol: 0.09, delay: 0.07 }); break;
      case 'noteNew': this.burst({ type: 'highpass', f: 3000, dur: 0.3, vol: 0.08 }); break;
      case 'ui': if (ev.panel === 'note') this.burst({ type: 'highpass', f: 2500, dur: 0.25, vol: 0.07 }); break;
      case 'locked': this.tone({ type: 'square', f: 180, dur: 0.06, vol: 0.06 }); this.tone({ type: 'square', f: 140, dur: 0.09, vol: 0.06, delay: 0.07 }); break;
      case 'hurt': this.tone({ f: 70, f2: 40, dur: 0.4, vol: 0.5 }); this.burst({ type: 'lowpass', f: 300, dur: 0.3, vol: 0.5 }); this.tone({ f: 3400, dur: 1.2, vol: 0.02, attack: 0.05 }); break;
      case 'screech': { const sp = this.spat(ev.x, 1.4, ev.z, 14, 1.6); this.tone({ type: 'sawtooth', f: 900, f2: 2600, dur: 0.5, vol: 0.28, sp, dist: 8 }); this.tone({ type: 'sawtooth', f: 1200, f2: 500, dur: 0.7, vol: 0.2, sp, dist: 8, delay: 0.4 }); this.burst({ type: 'bandpass', f: 2500, q: 0.6, dur: 1.0, vol: 0.3, sp }); break; }
      case 'cattack': { const c = sim.creature, sp = this.spat(c.x, 1.4, c.z, 10, 1.5); this.tone({ type: 'sawtooth', f: 300, f2: 120, dur: 0.5, vol: 0.3, sp, dist: 6 }); this.burst({ type: 'bandpass', f: 1500, q: 1, f2: 400, dur: 0.5, vol: 0.4, sp }); break; }
      case 'cstun': { const c = sim.creature, sp = this.spat(c.x, 1.4, c.z, 10, 1.4); this.tone({ type: 'sawtooth', f: 2200, f2: 400, dur: 0.9, vol: 0.28, sp, dist: 5 }); this.burst({ type: 'highpass', f: 4000, dur: 0.6, vol: 0.2, sp }); break; }
      case 'clost': { const c = sim.creature, sp = this.spat(c.x, 1.4, c.z, 10, 1.2); this.tone({ type: 'sawtooth', f: 200, f2: 90, dur: 1.3, vol: 0.16, sp, dist: 3, attack: 0.2 }); break; }
      case 'defeat': this.tone({ f: 50, f2: 25, dur: 2.5, vol: 0.5 }); this.burst({ type: 'lowpass', f: 200, dur: 2.5, vol: 0.4 }); break;
      case 'victory': [392, 523, 659, 784].forEach((f, i) => this.tone({ f, dur: 2.5, vol: 0.12, attack: 0.3, delay: i * 0.25, bus: this.mus })); break;
      case 'hide': this.burst({ type: 'lowpass', f: 400, dur: 0.3, vol: 0.4 }); this.burst({ type: 'bandpass', f: 900, q: 3, dur: 0.25, vol: 0.1, delay: 0.1 }); break;
      case 'winded': this.burst({ type: 'bandpass', f: 800, q: 0.6, f2: 400, dur: 0.9, vol: 0.18, attack: 0.15 }); break;
      case 'sfx': this.sfxNamed(ev.name); break;
      default: break;
    }
  }
  sfxNamed(n) {
    const g = this.sim ? this.sim.level.ctx : null; void g;
    switch (n) {
      case 'click': this.burst({ type: 'bandpass', f: 3200, q: 4, dur: 0.025, vol: 0.2 }); this.tone({ type: 'square', f: 1200, dur: 0.012, vol: 0.05 }); break;
      case 'bolt': this.tone({ type: 'sawtooth', f: 700, f2: 250, dur: 0.12, vol: 0.2 }); this.burst({ type: 'highpass', f: 2000, dur: 0.15, vol: 0.4 }); this.tone({ f: 110, f2: 70, dur: 0.4, vol: 0.4, delay: 0.1 }); break;
      case 'genstart': for (let i = 0; i < 6; i++) { this.tone({ type: 'sawtooth', f: 38 + i * 4, f2: 52, dur: 0.35, vol: 0.28, delay: i * 0.38, attack: 0.02 }); this.burst({ type: 'lowpass', f: 400, dur: 0.3, vol: 0.5, delay: i * 0.38 }); } this.tone({ type: 'sawtooth', f: 46, dur: 3, vol: 0.25, delay: 2.3, attack: 1.2 }); break;
      case 'keyok': [660, 880, 1320].forEach((f, i) => this.tone({ f, dur: 0.15, vol: 0.12, delay: i * 0.09 })); break;
      case 'keybad': this.tone({ type: 'square', f: 140, dur: 0.35, vol: 0.12 }); break;
      case 'key': this.tone({ f: 1000, dur: 0.06, vol: 0.1 }); break;
      case 'switch': this.burst({ type: 'bandpass', f: 1800, q: 3, dur: 0.04, vol: 0.4 }); this.tone({ type: 'square', f: 300, f2: 180, dur: 0.07, vol: 0.1 }); break;
      case 'lever': this.tone({ type: 'sawtooth', f: 90, f2: 40, dur: 0.6, vol: 0.3 }); this.burst({ type: 'lowpass', f: 250, dur: 0.5, vol: 0.5, delay: 0.5 }); break;
      case 'amp': this.tone({ f: 60, f2: 400, dur: 1.4, vol: 0.2, attack: 0.5 }); this.burst({ type: 'highpass', f: 3000, dur: 0.2, vol: 0.4, delay: 1.2 }); break;
      case 'tuned': [523, 784].forEach((f, i) => this.tone({ f, dur: 0.5, vol: 0.12, delay: i * 0.15 })); break;
      case 'battery': this.burst({ type: 'bandpass', f: 1500, q: 3, dur: 0.05, vol: 0.3 }); this.tone({ type: 'square', f: 600, dur: 0.05, vol: 0.08, delay: 0.1 }); break;
      case 'medkit': this.burst({ type: 'highpass', f: 2000, dur: 0.25, vol: 0.25 }); this.tone({ f: 440, f2: 660, dur: 0.5, vol: 0.1, delay: 0.2 }); break;
      case 'flare': this.burst({ type: 'highpass', f: 1500, dur: 0.7, vol: 0.35, attack: 0.05 }); this.burst({ type: 'bandpass', f: 4000, q: 0.7, dur: 1.4, vol: 0.12, attack: 0.1, delay: 0.1 }); break;
      case 'transmit': for (let i = 0; i < 14; i++) this.tone({ f: 300 + (i % 5) * 220, dur: 0.06, vol: 0.06, delay: i * 0.11, type: 'square', bus: this.mus }); this.tone({ f: 80, f2: 900, dur: 2.2, vol: 0.12, attack: 1.0, bus: this.mus }); break;
      case 'sent': [330, 495, 660, 990].forEach((f, i) => this.tone({ f, dur: 2.2, vol: 0.1, attack: 0.2, delay: i * 0.2, bus: this.mus })); break;
      case 'beacon': for (let i = 0; i < 4; i++) this.tone({ f: 1500, dur: 0.12, vol: 0.12, delay: i * 0.5 }); break;
      case 'heli': break;
      default: break;
    }
  }
  // ---------- mise à jour continue ----------
  update(sim, dt, cam) {
    if (!this.ready) return; this.sim = sim; this.cam = cam; const A = this.A, c = this.ctx, t = c.currentTime, p = sim.player, cr = sim.creature, f = sim.flags;
    const under = p.y < -4, zone = sim.zoneName(), indoors = under || /Bâtiment|Atelier|Groupe|Poste forestier/.test(zone) && this.indoor(p); const out = under ? 0 : indoors ? 0.25 : 1;
    const set = (param, v, tc = 0.4) => param.setTargetAtTime(v, t, tc);
    set(A.windG.gain, 0.16 * out + (under ? 0 : 0.03)); set(A.rumbleG.gain, 0.2 * out + (under ? 0.05 : 0)); set(A.cricG.gain, out > 0.8 ? 0.8 : 0.0, 1.2);
    const powered = !!f.genOn; set(A.humG.gain, powered && (indoors || under) ? 0.07 : powered ? 0.012 : 0, 1); set(A.droneG.gain, under ? 0.16 : 0, 1.2); A.droneF.frequency.setTargetAtTime(110 + 40 * Math.sin(sim.time * 0.15), t, 0.5);
    // générateur
    if (f.genOn) { const sp = this.spat(27, 1, -30, 9, 1); set(A.genG.gain, 0.5 * sp.gain, 0.3); A.genLP.frequency.setTargetAtTime(Math.min(900, sp.lp), t, 0.3); A.genPan.pan.setTargetAtTime(sp.pan, t, 0.2); } else set(A.genG.gain, 0, 0.3);
    // créature : proximité
    const d = Math.hypot(cr.x - p.x, cr.y - p.y, cr.z - p.z), sc = this.spat(cr.x, cr.y + 1.2, cr.z, 7, 1);
    const chasing = cr.state === S.CHASE || cr.state === S.DETECT || cr.state === S.ATTACK;
    set(A.gro.gain, chasing ? 0.38 * sc.gain + 0.03 : cr.state === S.INVESTIGATE ? 0.12 * sc.gain : 0, 0.15); A.groPan.pan.setTargetAtTime(sc.pan, t, 0.1); A.groLP.frequency.setTargetAtTime(sc.lp < 15000 ? 300 : chasing ? 700 : 380, t, 0.1);
    A.gro1.frequency.setTargetAtTime(chasing ? 78 + 12 * Math.sin(sim.time * 5) : 58, t, 0.1); A.gro2.frequency.setTargetAtTime(chasing ? 82 + 9 * Math.sin(sim.time * 4.1) : 61, t, 0.1);
    // clics d'écholocation (silencieux quand il écoute !)
    this.clickT -= dt; const interval = { patrol: 1.1, investigate: 0.5, search: 0.8, return: 1.0, chase: 0.18, detect: 99, listen: 99, lose: 99, attack: 99, stunned: 99 }[cr.state] ?? 1; if (this.clickT <= 0 && sc.d < 70) { this.clickT = interval * (0.8 + rnd() * 0.5); const g = sc.gain * (chasing ? 1.4 : 1); if (g > 0.008) { this.burst({ type: 'bandpass', f: 2600 + rnd() * 900, q: 5, dur: 0.03, vol: 0.55, sp: { ...sc, gain: g } }); this.burst({ type: 'highpass', f: 5000, dur: 0.012, vol: 0.3, sp: { ...sc, gain: g }, delay: 0.015 }); } }
    // tension / radio / cœur
    const fear = p.fear, low = p.health < 40 ? (40 - p.health) / 40 : 0; set(A.tenG.gain, 0.16 * fear * fear + 0.05 * low, 0.5);
    const near = clamp(1 - d / 24, 0, 1) * (Math.abs(p.y - cr.y) < 4 ? 1 : 0); set(A.radG.gain, 0.045 * near * near * (cr.state === S.LISTEN ? 0.2 : 1) + (chasing ? 0.02 : 0), 0.25); A.radF.frequency.setTargetAtTime(1800 + 2200 * near, t, 0.2);
    const bpm = 55 + fear * 95 + low * 40; this.beatT -= dt; if ((fear > 0.3 || low > 0.2) && this.beatT <= 0) { this.beatT = 60 / bpm; const v = 0.12 + 0.4 * Math.max(fear, low); this.tone({ f: 58, f2: 38, dur: 0.16, vol: v, bus: this.mus }); this.tone({ f: 52, f2: 34, dur: 0.14, vol: v * 0.7, delay: 0.16, bus: this.mus }); }
    // hélicoptère
    if (f.beaconOn && sim.heliT < 24 && !f.victory) { const lz = { x: 108, z: -62 }, sp = this.spat(lz.x, 12, lz.z, 40, 1), k = f.heliLanded ? 1 : clamp(1 - sim.heliT / 24, 0, 1); set(A.heliG.gain, 0.5 * sp.gain * k, 0.5); A.heliPan.pan.setTargetAtTime(sp.pan, t, 0.2); } else set(A.heliG.gain, 0, 0.3);
    // événements d'ambiance aléatoires (extérieur)
    this.nextAmb -= dt; if (this.nextAmb <= 0 && out > 0.8) { this.nextAmb = 14 + rnd() * 22; const r = rnd(); if (r < 0.4) { this.tone({ f: 340, f2: 300, dur: 0.5, vol: 0.05, attack: 0.1 }); this.tone({ f: 330, f2: 280, dur: 0.7, vol: 0.05, attack: 0.1, delay: 0.7 }); } else if (r < 0.75) this.burst({ type: 'bandpass', f: 600, q: 6, dur: 0.12, vol: 0.18, sp: { gain: 1, pan: rnd() * 2 - 1, lp: 16000 } }); else { this.tone({ type: 'sawtooth', f: 420, f2: 180, dur: 2.2, vol: 0.03, attack: 0.8, sp: { gain: 1, pan: rnd() * 2 - 1, lp: 16000 } }); } }
  }
  indoor(p) { const T = { x0: -16, x1: 6, z0: -62, z1: -44 }; return (p.x > T.x0 && p.x < T.x1 && p.z > T.z0 && p.z < T.z1) || (p.x > -37 && p.x < -21 && p.z > -38 && p.z < -26) || (p.x > 18 && p.x < 32 && p.z > -42 && p.z < -28) || (Math.hypot(p.x + 84, p.z - 50) < 5); }
}
