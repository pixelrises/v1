// Fully procedural audio (WebAudio): no samples. Three buses (ambience / effects / master),
// continuous beds driven by game state, and one-shot synth voices with simple 2D spatialisation.
import { clamp } from '../core/math.js';

// Per-sound trim from measured peaks (tools/audio-probe.mjs): the creature cry and swipe were buried, impacts clipped.
const LOUD = { screech: 1.7, swipe: 1.8, crash: 0.6, bash: 0.8, hurt: 0.85, bolt: 0.85, stinger: 0.85 };
export class AudioEngine {
  constructor() { this.ok = false; this.lis = { x: 0, y: 0, z: 0, yaw: 0 }; this.t = 0; this.next = { forest: 4, drip: 3, groan: 9, click: 1, heart: 0, pulse: 0 }; this.vol = { master: 0.8, ambience: 0.8, effects: 0.9 }; this.muffle = 0; }
  init() {
    if (this.ok) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      const c = (this.c = new AC());
      this.master = c.createGain(); const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
      const lim = c.createDynamicsCompressor(); lim.threshold.value = -6; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08; // brick-wall-ish limiter: stacked impacts must not clip
      this.master.connect(comp); comp.connect(lim); lim.connect(c.destination); this.outNode = lim;
      this.amb = c.createGain(); this.fxLP = c.createBiquadFilter(); this.fxLP.type = 'lowpass'; this.fxLP.frequency.value = 18000; this.fx = c.createGain();
      this.amb.connect(this.master); this.fx.connect(this.fxLP); this.fxLP.connect(this.master);
      // noise sources
      const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0;
      const pink = c.createBuffer(1, len, c.sampleRate), p = pink.getChannelData(0);
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; d[i] = w; b0 = 0.997 * b0 + w * 0.03; b1 = 0.985 * b1 + w * 0.05; b2 = 0.95 * b2 + w * 0.08; p[i] = (b0 + b1 + b2) * 1.6; }
      this.white = buf; this.pink = pink;
      this.beds = {};
      const bed = (name, src, type, freq, q, dest) => { const s = c.createBufferSource(); s.buffer = src; s.loop = true; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(dest); s.start(); this.beds[name] = { f, g }; return this.beds[name]; };
      bed('wind', this.pink, 'bandpass', 420, 0.6, this.amb); bed('windHi', this.white, 'bandpass', 2600, 1.4, this.amb); bed('trees', this.white, 'highpass', 5200, 0.3, this.amb);
      bed('room', this.pink, 'lowpass', 180, 0.4, this.amb); bed('static', this.white, 'bandpass', 2900, 0.8, this.fx); bed('water', this.white, 'bandpass', 900, 0.5, this.amb);
      bed('heli', this.pink, 'lowpass', 260, 0.8, this.fx); bed('gen', this.pink, 'lowpass', 500, 1.2, this.fx); bed('flare', this.white, 'bandpass', 4200, 0.7, this.fx);
      const osc = (name, type, freq, dest, lp) => { const o = c.createOscillator(); o.type = type; o.frequency.value = freq; const g = c.createGain(); g.gain.value = 0; if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); f.connect(g); } else o.connect(g); g.connect(dest); o.start(); this.beds[name] = { o, g }; };
      osc('hum', 'sawtooth', 50, this.amb, 240); osc('hum2', 'sine', 100.4, this.amb); osc('drone1', 'sawtooth', 41.2, this.amb, 170); osc('drone2', 'sawtooth', 43.9, this.amb, 220); osc('droneHi', 'sine', 622, this.amb);
      osc('genTone', 'sawtooth', 46, this.fx, 320); osc('whine', 'sine', 3100, this.fx);
      // rotor chop + generator pulse via LFO on gain
      const lfo = (target, rate, depth) => { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = rate; const g = c.createGain(); g.gain.value = depth; o.connect(g); g.connect(target); o.start(); return { o, g }; };
      this.heliLfo = lfo(this.beds.heli.g.gain, 19, 0); this.genLfo = lfo(this.beds.gen.g.gain, 23, 0);
      this.pan = {}; for (const n of ['gen', 'heli', 'flare']) { /* beds are mono-centred; distance carries position */ }
      this.ok = true; this.setVolumes(this.vol); return true;
    } catch (e) { this.ok = false; return false; }
  }
  resume() { if (this.ok && this.c.state === 'suspended') this.c.resume().catch(() => {}); }
  suspend() { if (this.ok && this.c.state === 'running') this.c.suspend().catch(() => {}); }
  setVolumes(s) { this.vol = { master: s.master, ambience: s.ambience, effects: s.effects }; if (!this.ok) return; const t = this.c.currentTime; this.master.gain.setTargetAtTime(s.master, t, 0.05); this.amb.gain.setTargetAtTime(s.ambience, t, 0.05); this.fx.gain.setTargetAtTime(s.effects, t, 0.05); }
  setListener(x, y, z, yaw) { const l = this.lis; l.x = x; l.y = y; l.z = z; l.yaw = yaw; }
  // gain + pan for a world position
  spat(x, y, z, ref = 5, max = 60) {
    const l = this.lis, dx = x - l.x, dz = z - l.z, dy = (y || 0) - l.y, d = Math.hypot(dx, dz, dy * 1.5);
    const g = d > max ? 0 : (ref / (ref + d)) * (1 - d / max) * (Math.abs(dy) > 3 ? 0.45 : 1);
    const rx = Math.cos(l.yaw) * dx - Math.sin(l.yaw) * dz; // + = right
    return { gain: g, pan: clamp(rx / (Math.hypot(dx, dz) + 2), -1, 1), dist: d };
  }
  out(pos, vol) { // returns a gain node routed (optionally spatially) to the fx bus
    const c = this.c, g = c.createGain();
    if (pos) { const s = this.spat(pos.x, pos.y, pos.z, pos.ref || 5, pos.max || 60); g.gain.value = vol * s.gain; if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = s.pan; g.connect(p); p.connect(this.fx); } else g.connect(this.fx); g._audible = s.gain > 0.002; }
    else { g.gain.value = vol; g.connect(this.fx); g._audible = true; }
    return g;
  }
  noise(dest, o) { // filtered noise burst
    const c = this.c, t = c.currentTime + (o.delay || 0), s = c.createBufferSource(); s.buffer = o.pink ? this.pink : this.white; s.playbackRate.value = o.rate || 1;
    const f = c.createBiquadFilter(); f.type = o.type || 'bandpass'; f.frequency.setValueAtTime(o.freq, t); if (o.freq2) f.frequency.exponentialRampToValueAtTime(o.freq2, t + o.dur); f.Q.value = o.q || 1;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.vol, t + (o.att || 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 1.5); s.stop(t + o.dur + 0.05);
  }
  tone(dest, o) {
    const c = this.c, t = c.currentTime + (o.delay || 0), s = c.createOscillator(); s.type = o.wave || 'sine'; s.frequency.setValueAtTime(o.freq, t); if (o.freq2) s.frequency.exponentialRampToValueAtTime(o.freq2, t + o.dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.vol, t + (o.att || 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    let node = s; if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; s.connect(f); node = f; }
    node.connect(g); g.connect(dest); s.start(t); s.stop(t + o.dur + 0.05);
    if (o.fm) { const m = c.createOscillator(), mg = c.createGain(); m.frequency.value = o.fm; mg.gain.value = o.fmDepth || 100; m.connect(mg); mg.connect(s.frequency); m.start(t); m.stop(t + o.dur + 0.05); }
  }

  // ---- one shots ----
  play(name, pos, vol = 1) {
    if (!this.ok) return; const d = this.out(pos, vol * (LOUD[name] || 1)); if (!d._audible) return; const N = (o) => this.noise(d, o), T = (o) => this.tone(d, o);
    switch (name) {
      case 'click': N({ freq: 3200, q: 3, vol: 0.5, dur: 0.03 }); T({ freq: 1400, vol: 0.12, dur: 0.02, wave: 'square' }); break;
      case 'pickup': N({ freq: 1800, q: 1, vol: 0.25, dur: 0.09 }); T({ freq: 660, freq2: 990, vol: 0.1, dur: 0.12 }); break;
      case 'paper': N({ freq: 4200, freq2: 2400, q: 0.7, vol: 0.3, dur: 0.22, att: 0.03 }); break;
      case 'door': N({ freq: 300, freq2: 140, q: 2, vol: 0.5, dur: 0.5, att: 0.05, pink: true }); T({ freq: 520, freq2: 380, vol: 0.05, dur: 0.45, wave: 'sawtooth', fm: 31, fmDepth: 60 }); N({ freq: 1500, vol: 0.25, dur: 0.05, q: 2 }); break;
      case 'doorClose': N({ freq: 180, type: 'lowpass', vol: 0.9, dur: 0.22, pink: true }); N({ freq: 1200, vol: 0.2, dur: 0.05, q: 2, delay: 0.02 }); break;
      case 'locked': for (let i = 0; i < 3; i++) N({ freq: 900 + i * 150, q: 3, vol: 0.4, dur: 0.06, delay: i * 0.09 }); break;
      case 'beep': T({ freq: 1320, vol: 0.12, dur: 0.07, wave: 'square', lp: 4000 }); break;
      case 'ok': T({ freq: 880, vol: 0.12, dur: 0.1, wave: 'square', lp: 3000 }); T({ freq: 1320, vol: 0.12, dur: 0.16, wave: 'square', lp: 3000, delay: 0.1 }); break;
      case 'deny': T({ freq: 196, vol: 0.2, dur: 0.28, wave: 'square', lp: 1200 }); T({ freq: 185, vol: 0.2, dur: 0.28, wave: 'square', lp: 1200 }); break;
      case 'switch': N({ freq: 2200, q: 2, vol: 0.5, dur: 0.035 }); N({ freq: 500, q: 1, vol: 0.4, dur: 0.06, delay: 0.01 }); break;
      case 'valve': T({ freq: 700, freq2: 1150, vol: 0.06, dur: 0.6, wave: 'sawtooth', fm: 13, fmDepth: 140, lp: 2600 }); N({ freq: 800, vol: 0.12, dur: 0.6, att: 0.1 }); break;
      case 'pour': N({ freq: 700, freq2: 1500, q: 1.5, vol: 0.35, dur: 2.2, att: 0.2 }); for (let i = 0; i < 9; i++) T({ freq: 300 + Math.random() * 500, freq2: 700 + Math.random() * 400, vol: 0.05, dur: 0.1, delay: 0.2 + i * 0.2 }); break;
      case 'starter': N({ freq: 600, freq2: 1500, q: 2, vol: 0.5, dur: 0.35, att: 0.03 }); for (let i = 0; i < 5; i++) T({ freq: 60 + i * 6, vol: 0.3, dur: 0.1, wave: 'sawtooth', lp: 500, delay: 0.25 + i * 0.11 }); break;
      case 'cough': for (let i = 0; i < 7; i++) T({ freq: 70 - i * 5, vol: 0.4 - i * 0.04, dur: 0.12, wave: 'sawtooth', lp: 600, delay: 0.35 + i * (0.12 + i * 0.03) }); N({ freq: 300, type: 'lowpass', vol: 0.5, dur: 0.5, delay: 1.4, pink: true }); break;
      case 'genStart': for (let i = 0; i < 12; i++) T({ freq: 34 + i * 1.2, vol: 0.45, dur: 0.13, wave: 'sawtooth', lp: 500, delay: 0.3 + i * Math.max(0.05, 0.14 - i * 0.008) }); N({ freq: 2500, freq2: 500, vol: 0.2, dur: 1.4, delay: 0.3 }); break;
      case 'power': T({ freq: 50, vol: 0.5, dur: 1.6, wave: 'sawtooth', lp: 300, att: 0.3 }); N({ freq: 1500, q: 4, vol: 0.5, dur: 0.05 }); N({ freq: 2100, q: 4, vol: 0.4, dur: 0.05, delay: 0.25 }); N({ freq: 1800, q: 4, vol: 0.4, dur: 0.05, delay: 0.6 }); T({ freq: 3000, freq2: 6000, vol: 0.03, dur: 1.2, delay: 0.2 }); break;
      case 'breaker': N({ freq: 900, type: 'lowpass', vol: 1.0, dur: 0.18 }); N({ freq: 4000, q: 1, vol: 0.5, dur: 0.05 }); T({ freq: 90, freq2: 40, vol: 0.6, dur: 0.4, wave: 'square', lp: 400 }); break;
      case 'lever': N({ freq: 400, type: 'lowpass', vol: 0.8, dur: 0.15, pink: true }); N({ freq: 1800, q: 3, vol: 0.4, dur: 0.05, delay: 0.1 }); break;
      case 'fuse': N({ freq: 2600, q: 3, vol: 0.4, dur: 0.04 }); T({ freq: 240, vol: 0.2, dur: 0.1, wave: 'triangle', delay: 0.03 }); break;
      case 'gate': T({ freq: 85, vol: 0.3, dur: 4.5, wave: 'sawtooth', lp: 380, att: 0.4 }); N({ freq: 2400, freq2: 1500, q: 6, vol: 0.14, dur: 4.5, att: 0.5 }); N({ freq: 200, type: 'lowpass', vol: 0.8, dur: 0.3, delay: 4.3, pink: true }); break;
      case 'ladder': for (let i = 0; i < 5; i++) { N({ freq: 1700 + (i % 2) * 300, q: 6, vol: 0.3, dur: 0.12, delay: i * 0.3 }); T({ freq: 410 + (i % 2) * 60, vol: 0.07, dur: 0.25, delay: i * 0.3 }); } break;
      case 'bolt': N({ freq: 1300, q: 4, vol: 0.6, dur: 0.1 }); T({ freq: 300, freq2: 180, vol: 0.15, dur: 0.3, wave: 'sawtooth', fm: 40, fmDepth: 50, lp: 1500 }); N({ freq: 300, type: 'lowpass', vol: 0.7, dur: 0.15, delay: 0.3 }); break;
      case 'throw': N({ freq: 500, freq2: 1800, q: 1, vol: 0.25, dur: 0.25, att: 0.08 }); break;
      case 'clatter': for (let i = 0; i < 3; i++) N({ freq: 2100 - i * 300, q: 3, vol: 0.5 - i * 0.12, dur: 0.07, delay: i * 0.11 }); break;
      case 'decoy': for (let i = 0; i < 4; i++) { T({ freq: 1200 + (i % 2) * 400, vol: 0.14, dur: 0.09, wave: 'square', lp: 3500, delay: i * 0.16 }); } N({ freq: 3000, q: 1.2, vol: 0.12, dur: 0.75, att: 0.05 }); break;
      case 'decoyBreak': N({ freq: 2500, freq2: 400, q: 0.8, vol: 0.9, dur: 0.3 }); T({ freq: 1600, freq2: 80, vol: 0.2, dur: 0.35, wave: 'square' }); break;
      case 'heal': N({ freq: 3000, q: 0.8, vol: 0.2, dur: 0.5, att: 0.1 }); N({ freq: 1200, q: 2, vol: 0.3, dur: 0.06, delay: 0.5 }); break;
      case 'hurt': N({ freq: 220, type: 'lowpass', vol: 1.2, dur: 0.35, pink: true }); T({ freq: 110, freq2: 45, vol: 0.7, dur: 0.5, wave: 'sawtooth', lp: 500 }); N({ freq: 3400, q: 2, vol: 0.4, dur: 0.12 }); break;
      case 'radio': N({ freq: 2400, q: 1.5, vol: 0.3, dur: 0.14 }); T({ freq: 1750, vol: 0.06, dur: 0.1, wave: 'square', delay: 0.14 }); N({ freq: 2000, q: 0.7, vol: 0.12, dur: 1.2, delay: 0.2, att: 0.05 }); break;
      case 'voice': for (let i = 0; i < 14; i++) T({ freq: 140 + Math.random() * 120, freq2: 120 + Math.random() * 140, vol: 0.09, dur: 0.11, wave: 'sawtooth', lp: 1500, delay: 0.25 + i * 0.13 + Math.random() * 0.04 }); N({ freq: 2200, q: 0.8, vol: 0.1, dur: 2.3, att: 0.1 }); break;
      case 'checkpoint': T({ freq: 523, vol: 0.05, dur: 0.5 }); T({ freq: 784, vol: 0.05, dur: 0.7, delay: 0.12 }); break;
      case 'stinger': T({ freq: 62, freq2: 38, vol: 0.7, dur: 3.2, wave: 'sawtooth', lp: 260, att: 0.02 }); T({ freq: 1244, freq2: 1175, vol: 0.05, dur: 3.5, att: 0.8 }); T({ freq: 1318, freq2: 1397, vol: 0.05, dur: 3.5, att: 0.8 }); N({ freq: 180, type: 'lowpass', vol: 0.9, dur: 0.6, pink: true }); break;
      case 'screech': T({ freq: 520, freq2: 1900, vol: 0.28, dur: 1.0, wave: 'sawtooth', fm: 87, fmDepth: 380, att: 0.04, lp: 5000 }); T({ freq: 1560, freq2: 760, vol: 0.14, dur: 1.1, wave: 'square', fm: 43, fmDepth: 500, lp: 6000 }); N({ freq: 900, freq2: 4200, q: 2.5, vol: 0.5, dur: 1.0, att: 0.05 }); break;
      case 'tick': N({ freq: 2600 + Math.random() * 900, q: 9, vol: 0.5, dur: 0.022, att: 0.001 }); break;
      case 'rattle': for (let i = 0; i < 9; i++) N({ freq: 2200 + Math.random() * 1500, q: 8, vol: 0.4, dur: 0.02, att: 0.001, delay: i * 0.045 * (1 + i * 0.07) }); break;
      case 'cstep': N({ freq: 110, type: 'lowpass', vol: 1.1, dur: 0.16, pink: true }); N({ freq: 1900, q: 5, vol: 0.2, dur: 0.03, delay: 0.02 }); break;
      case 'swipe': N({ freq: 600, freq2: 3200, q: 1.2, vol: 0.8, dur: 0.28, att: 0.1 }); break;
      case 'bash': N({ freq: 160, type: 'lowpass', vol: 1.4, dur: 0.3, pink: true }); N({ freq: 800, q: 2, vol: 0.5, dur: 0.1 }); T({ freq: 70, freq2: 40, vol: 0.6, dur: 0.3, wave: 'square', lp: 300 }); break;
      case 'crash': N({ freq: 300, type: 'lowpass', vol: 1.5, dur: 0.6, pink: true }); for (let i = 0; i < 5; i++) N({ freq: 1200 + Math.random() * 2000, q: 3, vol: 0.5, dur: 0.08, delay: 0.05 + i * 0.07 }); break;
      case 'moan': T({ freq: 96, freq2: 71, vol: 0.3, dur: 2.6, wave: 'sawtooth', lp: 420, fm: 5, fmDepth: 6, att: 0.5 }); T({ freq: 143, freq2: 108, vol: 0.14, dur: 2.4, wave: 'triangle', fm: 7, fmDepth: 9, att: 0.6 }); break;
      case 'branch': N({ freq: 1600, q: 2, vol: 0.5, dur: 0.05 }); N({ freq: 900, q: 2, vol: 0.35, dur: 0.07, delay: 0.06 + Math.random() * 0.1 }); break;
      case 'owl': T({ freq: 410, freq2: 380, vol: 0.12, dur: 0.3, att: 0.06 }); T({ freq: 400, freq2: 350, vol: 0.14, dur: 0.55, att: 0.06, delay: 0.45 }); break;
      case 'creak': T({ freq: 210, freq2: 330, vol: 0.05, dur: 1.1, wave: 'sawtooth', fm: 17, fmDepth: 40, lp: 1200, att: 0.3 }); break;
      case 'drip': T({ freq: 1500 + Math.random() * 900, freq2: 700, vol: 0.14, dur: 0.09 }); T({ freq: 2400, freq2: 1300, vol: 0.05, dur: 0.2, delay: 0.07 }); break;
      case 'groan': T({ freq: 58, freq2: 49, vol: 0.4, dur: 2.8, wave: 'sawtooth', lp: 240, fm: 3, fmDepth: 4, att: 0.8 }); break;
      case 'flare': N({ freq: 3000, freq2: 6000, q: 0.6, vol: 0.9, dur: 0.9, att: 0.05 }); T({ freq: 200, freq2: 900, vol: 0.2, dur: 0.5, wave: 'sawtooth', lp: 3000 }); break;
      case 'death': T({ freq: 80, freq2: 28, vol: 0.9, dur: 3.5, wave: 'sawtooth', lp: 300 }); N({ freq: 2800, freq2: 300, q: 0.7, vol: 0.6, dur: 2.2 }); break;
      case 'win': for (const [f, dl] of [[196, 0], [293.7, 0.5], [392, 1.0], [493.9, 1.6]]) { T({ freq: f, vol: 0.09, dur: 5, att: 1.2, delay: dl }); T({ freq: f * 1.003, vol: 0.06, dur: 5, att: 1.2, delay: dl, wave: 'triangle' }); } break;
      case 'ui': T({ freq: 520, vol: 0.04, dur: 0.05, wave: 'triangle' }); break;
      case 'uiOk': T({ freq: 392, vol: 0.05, dur: 0.09, wave: 'triangle' }); T({ freq: 587, vol: 0.05, dur: 0.14, wave: 'triangle', delay: 0.07 }); break;
    }
  }
  footstep(surface, strength) {
    if (!this.ok) return; const d = this.out(null, 0.5 + strength * 0.7), r = 0.9 + Math.random() * 0.2;
    const S = { dirt: [420, 0.9, 0.11, true], gravel: [1900, 0.7, 0.12, false], asphalt: [900, 1.2, 0.07, false], concrete: [1100, 1.4, 0.06, false], lino: [700, 1.6, 0.06, true], metal: [1500, 4, 0.1, false], water: [800, 0.6, 0.28, false] }[surface] || [600, 1, 0.08, true];
    this.noise(d, { freq: S[0] * r, q: S[1], vol: 0.5, dur: S[2], pink: S[3], att: 0.003 });
    this.noise(d, { freq: 140, type: 'lowpass', vol: 0.45, dur: 0.08, pink: true });
    if (surface === 'gravel') this.noise(d, { freq: 3400 * r, q: 1.5, vol: 0.2, dur: 0.09, delay: 0.03 });
    if (surface === 'metal') this.tone(d, { freq: 310 * r, vol: 0.08, dur: 0.3 });
    if (surface === 'water') this.noise(d, { freq: 2400, freq2: 900, q: 0.8, vol: 0.3, dur: 0.3, delay: 0.04, att: 0.03 });
  }

  // ---- continuous beds; m = mix description from the game ----
  update(dt, m) {
    if (!this.ok) return; const c = this.c, t = c.currentTime, B = this.beds; this.t += dt;
    const set = (b, v, tc = 0.25) => b.g.gain.setTargetAtTime(Math.max(0, v), t, tc);
    const out = m.outdoor, gust = 0.55 + 0.45 * Math.sin(this.t * 0.23) * Math.sin(this.t * 0.071 + 1.3);
    set(B.wind, (0.05 + 0.3 * out) * (0.6 + 0.6 * gust), 0.8); B.wind.f.frequency.setTargetAtTime(300 + 380 * gust, t, 1.2);
    set(B.windHi, 0.035 * out * Math.max(0, gust - 0.3), 1.0); set(B.trees, 0.035 * out * (0.4 + gust), 1.0);
    set(B.room, 0.3 * (1 - out) + 0.12 * m.under, 0.6);
    set(B.hum, 0.035 * m.hum, 0.4); set(B.hum2, 0.03 * m.hum, 0.4);
    set(B.water, 0.12 * (m.water || 0), 0.5);
    // radio static: the receiver on your belt hisses when it is close
    const I = m.interference; set(B.static, 0.02 + I * I * 0.42, 0.12); B.static.f.frequency.setTargetAtTime(1800 + I * 2600 + Math.sin(this.t * 9) * 300 * I, t, 0.1); set(B.whine, I > 0.55 ? (I - 0.55) * 0.03 : 0, 0.2);
    // tension drone
    const T = m.tension; set(B.drone1, 0.16 * T, 1.2); set(B.drone2, 0.14 * T, 1.2); set(B.droneHi, 0.012 * Math.max(0, T - 0.4), 1.5);
    B.drone2.o.frequency.setTargetAtTime(43.9 + T * 2.2, t, 1);
    // generator (positional by distance) and helicopter
    const gg = m.gen || 0; set(B.gen, gg * 0.5, 0.3); set(B.genTone, gg * 0.28, 0.3); this.genLfo.g.gain.setTargetAtTime(gg * 0.22, t, 0.3);
    const hg = m.heli || 0; set(B.heli, hg * 0.9, 0.4); this.heliLfo.g.gain.setTargetAtTime(hg * 0.7, t, 0.4);
    set(B.flare, (m.flare || 0) * 0.3, 0.3);
    // muffle effects underground/indoors slightly, and heavily when dying
    this.fxLP.frequency.setTargetAtTime(m.dead ? 500 : 18000, t, 0.3);
    // scheduled ambience one-shots
    const N = this.next;
    if (out > 0.5) { N.forest -= dt; if (N.forest <= 0) { N.forest = 5 + Math.random() * 13; const a = Math.random() * 6.28, r = 14 + Math.random() * 26, pos = { x: this.lis.x + Math.cos(a) * r, y: this.lis.y, z: this.lis.z + Math.sin(a) * r, ref: 14, max: 70 }; this.play(['branch', 'branch', 'owl', 'creak', 'creak'][Math.floor(Math.random() * 5)], pos, 0.8); } }
    if (m.under > 0.5) { N.drip -= dt; if (N.drip <= 0) { N.drip = 0.6 + Math.random() * 3.5; const a = Math.random() * 6.28; this.play('drip', { x: this.lis.x + Math.cos(a) * 5, y: this.lis.y, z: this.lis.z + Math.sin(a) * 5, ref: 6 }, 0.7); } }
    if (m.under > 0.5 || m.interior > 0.5) { N.groan -= dt; if (N.groan <= 0) { N.groan = 14 + Math.random() * 22; const a = Math.random() * 6.28; this.play(Math.random() < 0.5 ? 'groan' : 'creak', { x: this.lis.x + Math.cos(a) * 9, y: this.lis.y, z: this.lis.z + Math.sin(a) * 9, ref: 9 }, 0.6); } }
    // creature voice: echolocation ticks whose rate tells you its state
    const cr = m.creature;
    if (cr && cr.active) {
      N.click -= dt;
      if (N.click <= 0) {
        const rate = { patrol: 1.5, listen: 0.35, investigate: 0.7, search: 0.55, alert: 0.07, chase: 0.16, attack: 0.1, recover: 0.9, bash: 0.3, scripted: 1.1 }[cr.state] || 1.5;
        N.click = rate * (0.6 + Math.random() * 0.8);
        const pos = { x: cr.x, y: cr.y + 2, z: cr.z, ref: cr.state === 'chase' ? 9 : 6, max: 55 };
        this.play(cr.state === 'listen' || (cr.state === 'patrol' && Math.random() < 0.25) ? 'rattle' : 'tick', pos, 0.9);
      }
    }
    // heartbeat
    const hb = Math.max(m.fear || 0, m.lowHealth || 0);
    if (hb > 0.05) { N.heart -= dt; if (N.heart <= 0) { N.heart = 1.05 - hb * 0.55; const d = this.out(null, 0.5 * hb); this.tone(d, { freq: 62, freq2: 40, vol: 0.9, dur: 0.14, lp: 200 }); this.tone(d, { freq: 55, freq2: 36, vol: 0.6, dur: 0.14, lp: 200, delay: 0.17 }); } }
    // chase pulse
    if (m.chase > 0.5) { N.pulse -= dt; if (N.pulse <= 0) { N.pulse = 0.42; const d = this.out(null, 0.5); this.tone(d, { freq: 49, freq2: 41, vol: 0.9, dur: 0.24, wave: 'sawtooth', lp: 190 }); this.noise(d, { freq: 6000, q: 2, vol: 0.05, dur: 0.03, delay: 0.21 }); } }
  }
}
