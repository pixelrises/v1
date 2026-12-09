// Fully procedural audio (no sample files): WebAudio synthesis, HRTF spatialisation, four buses.
// Ambience (wind, insects that fall silent near the creature, drips underground), machines,
// footsteps per surface, the creature's click/screech identity and a reactive tension score.

export class AudioEngine {
  constructor() {
    this.ctx = null; this.ok = false; this.loops = {}; this.t = 0; this.tension = 0; this.chase = 0;
    this.settings = { master: 0.85, music: 0.7, sfx: 0.9, ambience: 0.8 };
  }
  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC(); } catch { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.connect(c.destination);
    // gentle bus compression keeps screeches from clipping
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(this.master);
    this.buses = {};
    for (const k of ['music', 'sfx', 'ambience', 'ui']) { const g = c.createGain(); g.connect(k === 'ui' ? this.master : comp); this.buses[k] = g; }
    // noise buffers
    const len = c.sampleRate * 2; this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.brown = c.createBuffer(1, len, c.sampleRate); const b = this.brown.getChannelData(0); let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; b[i] = last * 3.5; }
    this.ok = true; this.apply(this.settings);
    this._ambience(); this._score();
  }
  resume() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); }
  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {}); }
  apply(s) {
    this.settings = s; if (!this.ok) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.master, t, 0.05);
    this.buses.music.gain.setTargetAtTime(s.music, t, 0.05);
    this.buses.sfx.gain.setTargetAtTime(s.sfx, t, 0.05);
    this.buses.ambience.gain.setTargetAtTime(s.ambience, t, 0.05);
    this.buses.ui.gain.setTargetAtTime(Math.min(1, s.sfx + 0.1), t, 0.05);
  }
  get now() { return this.ctx ? this.ctx.currentTime : 0; }

  // ---------- helpers ----------
  _src(buf = this.noise, loop = true) { const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = loop; s.loopStart = Math.random(); return s; }
  _panner(pos, ref = 2, roll = 1.2, max = 120) {
    const p = this.ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse';
    p.refDistance = ref; p.rolloffFactor = roll; p.maxDistance = max;
    this._setPos(p, pos); return p;
  }
  _setPos(p, pos) { if (p.positionX) { p.positionX.value = pos[0]; p.positionY.value = pos[1]; p.positionZ.value = pos[2]; } else p.setPosition(pos[0], pos[1], pos[2]); }
  _out(bus, pos, ref, roll) { if (!pos) return this.buses[bus]; const p = this._panner(pos, ref, roll); p.connect(this.buses[bus]); return p; }
  _env(g, t, a, peak, dcy, sustain = 0.0001) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(Math.max(sustain, 0.0001), t + a + dcy); }
  _noiseHit(out, t, { type = 'bandpass', freq = 800, q = 1, a = 0.003, peak = 0.5, dcy = 0.12, buf } = {}) {
    const s = this._src(buf || this.noise, false); const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain(); this._env(g, t, a, peak, dcy); s.connect(f); f.connect(g); g.connect(out);
    s.start(t, Math.random() * 1.5); s.stop(t + a + dcy + 0.05); return { s, f, g };
  }
  _tone(out, t, { type = 'sine', freq = 440, to = null, a = 0.005, peak = 0.3, dcy = 0.3, detune = 0 } = {}) {
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + a + dcy); o.detune.value = detune;
    const g = this.ctx.createGain(); this._env(g, t, a, peak, dcy); o.connect(g); g.connect(out); o.start(t); o.stop(t + a + dcy + 0.05); return { o, g };
  }

  listener(pos, fwd) {
    if (!this.ok) return; const l = this.ctx.listener;
    if (l.positionX) {
      const t = this.ctx.currentTime;
      l.positionX.setTargetAtTime(pos[0], t, 0.02); l.positionY.setTargetAtTime(pos[1], t, 0.02); l.positionZ.setTargetAtTime(pos[2], t, 0.02);
      l.forwardX.setTargetAtTime(fwd[0], t, 0.02); l.forwardY.setTargetAtTime(fwd[1], t, 0.02); l.forwardZ.setTargetAtTime(fwd[2], t, 0.02);
      l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
    } else { l.setPosition(pos[0], pos[1], pos[2]); l.setOrientation(fwd[0], fwd[1], fwd[2], 0, 1, 0); }
  }

  // ---------- ambience ----------
  _ambience() {
    const c = this.ctx, out = this.buses.ambience;
    // wind: two band-limited noise layers with slow gusting
    const wind = this._src(this.brown); const wf = c.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 500;
    const wg = c.createGain(); wg.gain.value = 0.0; wind.connect(wf); wf.connect(wg); wg.connect(out); wind.start();
    const hiss = this._src(); const hf = c.createBiquadFilter(); hf.type = 'bandpass'; hf.frequency.value = 1800; hf.Q.value = 0.6;
    const hg = c.createGain(); hg.gain.value = 0; hiss.connect(hf); hf.connect(hg); hg.connect(out); hiss.start();
    // underground room tone
    const rum = this._src(this.brown); const rf = c.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 120;
    const rg = c.createGain(); rg.gain.value = 0; rum.connect(rf); rf.connect(rg); rg.connect(out); rum.start();
    this.amb = { wg, wf, hg, hf, rg, insects: 1, outdoor: 1, underground: 0, nextChirp: 0, nextDrip: 0, nextCreak: 3, nextOwl: 20 };
  }
  // ---------- tension score ----------
  _score() {
    const c = this.ctx, out = this.buses.music;
    const drone = c.createGain(); drone.gain.value = 0; drone.connect(out);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300; lp.connect(drone);
    this.droneOsc = [55, 55 * 1.007, 82.4, 116.5].map((f, i) => { const o = c.createOscillator(); o.type = i < 2 ? 'sawtooth' : 'triangle'; o.frequency.value = f; const g = c.createGain(); g.gain.value = i < 2 ? 0.18 : 0.08; o.connect(g); g.connect(lp); o.start(); return o; });
    // high dissonant shimmer that creeps in with tension
    const shim = c.createGain(); shim.gain.value = 0; shim.connect(out);
    const sf = c.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 2400; sf.Q.value = 8; sf.connect(shim);
    const sn = this._src(); sn.connect(sf); sn.start();
    [1760, 1864.7].forEach((f) => { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = c.createGain(); g.gain.value = 0.02; o.connect(g); g.connect(shim); o.start(); });
    this.score = { drone, lp, shim, pulseT: 0, beat: 0 };
  }

  // ---------- positional loops (machines, radios) ----------
  loop(id, kind, pos, on) {
    if (!this.ok) return;
    let L = this.loops[id];
    if (!on) { if (L) { L.g.gain.setTargetAtTime(0, this.now, 0.3); L.on = false; } return; }
    if (!L) {
      const c = this.ctx; const p = this._panner(pos, kind === 'helicopter' ? 12 : 3, kind === 'helicopter' ? 0.6 : 1.3); p.connect(this.buses[kind === 'radioStatic' || kind === 'relayHum' || kind === 'generator' ? 'sfx' : 'sfx']);
      const g = c.createGain(); g.gain.value = 0; g.connect(p); L = { p, g, kind, nodes: [] };
      if (kind === 'generator') {
        const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 29; const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = 58.3;
        const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380; const og = c.createGain(); og.gain.value = 0.35; o2.connect(og);
        const lfo = c.createOscillator(); lfo.frequency.value = 7.3; const lg = c.createGain(); lg.gain.value = 3; lfo.connect(lg); lg.connect(o.frequency);
        const n = this._src(); const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 900; const ng = c.createGain(); ng.gain.value = 0.12; n.connect(nf); nf.connect(ng); ng.connect(g);
        o.connect(f); og.connect(f); f.connect(g); o.start(); o2.start(); lfo.start(); n.start(); L.nodes.push(o, o2, lfo, n); L.level = 0.55;
      } else if (kind === 'radioStatic') {
        const n = this._src(); const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.8;
        const am = c.createGain(); am.gain.value = 0.5; const lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 0.37; const lg = c.createGain(); lg.gain.value = 0.35; lfo.connect(lg); lg.connect(am.gain);
        n.connect(f); f.connect(am); am.connect(g); n.start(); lfo.start(); L.nodes.push(n, lfo);
        // a faint carrier tone hidden in the static (147.30 motif)
        const o = c.createOscillator(); o.frequency.value = 1473; const og = c.createGain(); og.gain.value = 0.015; o.connect(og); og.connect(g); o.start(); L.nodes.push(o); L.level = 0.22;
      } else if (kind === 'relayHum') {
        [60, 120, 180, 241].forEach((fr, i) => { const o = c.createOscillator(); o.type = i ? 'sine' : 'sawtooth'; o.frequency.value = fr; const og = c.createGain(); og.gain.value = 0.25 / (i + 1); o.connect(og); og.connect(g); o.start(); L.nodes.push(o); });
        L.level = 0.3;
      } else if (kind === 'helicopter') {
        const n = this._src(this.brown); const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220; const am = c.createGain(); am.gain.value = 0.6;
        const lfo = c.createOscillator(); lfo.type = 'sawtooth'; lfo.frequency.value = 11; const lg = c.createGain(); lg.gain.value = 0.55; lfo.connect(lg); lg.connect(am.gain);
        n.connect(f); f.connect(am); am.connect(g); n.start(); lfo.start(); L.nodes.push(n, lfo);
        const w = this._src(); const wf = c.createBiquadFilter(); wf.type = 'highpass'; wf.frequency.value = 3000; const wg = c.createGain(); wg.gain.value = 0.05; w.connect(wf); wf.connect(wg); wg.connect(g); w.start(); L.nodes.push(w);
        L.level = 1.4;
      } else if (kind === 'transmit') {
        const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 1473; const am = c.createGain(); am.gain.value = 0;
        const lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 3; const lg = c.createGain(); lg.gain.value = 0.5; lfo.connect(lg); lg.connect(am.gain);
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 3; o.connect(f); f.connect(am); am.connect(g); o.start(); lfo.start(); L.nodes.push(o, lfo); L.level = 0.18;
      }
      this.loops[id] = L;
    }
    this._setPos(L.p, pos);
    if (!L.on) { L.g.gain.setTargetAtTime(L.level, this.now, 0.4); L.on = true; }
  }
  stopAllLoops() { for (const id in this.loops) this.loop(id, null, null, false); }

  // ---------- one-shots ----------
  play(name, pos = null, opts = {}) {
    if (!this.ok) return;
    const t = this.now + (opts.delay || 0); const c = this.ctx;
    const sfx = (ref = 2, roll = 1.3) => this._out('sfx', pos, ref, roll);
    switch (name) {
      case 'step': {
        const out = sfx(1.5, 1.6); const s = opts.surface || 'dirt'; const v = opts.vol ?? 0.5;
        if (s === 'water') { this._noiseHit(out, t, { type: 'bandpass', freq: 1200 + Math.random() * 600, q: 0.7, peak: v * 0.7, dcy: 0.25 }); this._noiseHit(out, t + 0.04, { type: 'highpass', freq: 3000, peak: v * 0.25, dcy: 0.18 }); }
        else if (s === 'metal' || s === 'grate') { this._noiseHit(out, t, { freq: 2500, q: 2, peak: v * 0.5, dcy: 0.06 }); this._tone(out, t, { type: 'triangle', freq: 420 + Math.random() * 80, peak: v * 0.12, dcy: 0.18 }); }
        else if (s === 'concrete' || s === 'tile' || s === 'asphalt') { this._noiseHit(out, t, { freq: 1500 + Math.random() * 400, q: 1.2, peak: v * 0.45, dcy: 0.07 }); this._noiseHit(out, t, { type: 'lowpass', freq: 250, peak: v * 0.4, dcy: 0.08 }); }
        else if (s === 'wood') { this._noiseHit(out, t, { freq: 600, q: 1.5, peak: v * 0.5, dcy: 0.1 }); this._tone(out, t, { type: 'sine', freq: 160, to: 120, peak: v * 0.25, dcy: 0.12 }); }
        else { this._noiseHit(out, t, { type: 'lowpass', freq: 500 + Math.random() * 300, peak: v * 0.55, dcy: 0.14 }); this._noiseHit(out, t + 0.02, { freq: 2800, q: 0.6, peak: v * 0.12, dcy: 0.12 }); } // dirt, leaves, needles
        break;
      }
      case 'land': this._noiseHit(sfx(), t, { type: 'lowpass', freq: 300, peak: 0.7, dcy: 0.25 }); break;
      case 'cStep': { // creature: heavy padded thud + keratin tick
        const out = sfx(3, 1.1); const v = opts.vol ?? 0.8;
        this._noiseHit(out, t, { type: 'lowpass', freq: 160, peak: v * 0.9, dcy: 0.22, buf: this.brown });
        this._noiseHit(out, t + 0.03, { freq: 3800, q: 6, peak: v * 0.25, dcy: 0.03 });
        break;
      }
      case 'click': { // echolocation: tight ratcheting clicks
        const out = sfx(4, 0.9); const n = opts.burst || 3;
        for (let i = 0; i < n; i++) { const tt = t + i * (0.06 + Math.random() * 0.03); this._noiseHit(out, tt, { freq: 3200 + Math.random() * 1200, q: 9, a: 0.001, peak: 0.9, dcy: 0.025 }); this._tone(out, tt, { type: 'square', freq: 1900, peak: 0.06, dcy: 0.015 }); }
        break;
      }
      case 'screech': { // FM screech: a broken radio voice
        const out = sfx(6, 0.7);
        const car = c.createOscillator(); car.type = 'sawtooth'; car.frequency.setValueAtTime(380, t); car.frequency.exponentialRampToValueAtTime(1300, t + 0.35); car.frequency.exponentialRampToValueAtTime(520, t + 1.2);
        const mod = c.createOscillator(); mod.frequency.value = 147.3; const mg = c.createGain(); mg.gain.value = 700; mod.connect(mg); mg.connect(car.frequency);
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 1.4;
        const g = c.createGain(); this._env(g, t, 0.06, 0.55, 1.2); car.connect(f); f.connect(g); g.connect(out); car.start(t); mod.start(t); car.stop(t + 1.4); mod.stop(t + 1.4);
        this._noiseHit(out, t, { freq: 2500, q: 0.8, a: 0.05, peak: 0.35, dcy: 1.0 });
        break;
      }
      case 'growl': {
        const out = sfx(3, 1.0);
        const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(70, t); o.frequency.linearRampToValueAtTime(52, t + 1.2);
        const lfo = c.createOscillator(); lfo.frequency.value = 23; const lg = c.createGain(); lg.gain.value = 18; lfo.connect(lg); lg.connect(o.frequency);
        const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; const g = c.createGain(); this._env(g, t, 0.12, 0.5, 1.1);
        o.connect(f); f.connect(g); g.connect(out); o.start(t); lfo.start(t); o.stop(t + 1.4); lfo.stop(t + 1.4);
        break;
      }
      case 'pain': this._tone(sfx(4, 0.9), t, { type: 'sawtooth', freq: 900, to: 300, peak: 0.4, dcy: 0.5 }); this._noiseHit(sfx(4, 0.9), t, { freq: 2000, q: 1, peak: 0.3, dcy: 0.4 }); break;
      case 'windup': this._noiseHit(sfx(3, 1), t, { freq: 900, q: 0.7, a: 0.2, peak: 0.35, dcy: 0.3 }); break;
      case 'hit': { const out = this.buses.sfx; this._noiseHit(out, t, { type: 'lowpass', freq: 400, peak: 1.0, dcy: 0.3, buf: this.brown }); this._noiseHit(out, t, { freq: 1800, q: 0.7, peak: 0.6, dcy: 0.2 }); this._tone(out, t + 0.02, { type: 'sawtooth', freq: 220, to: 140, peak: 0.18, dcy: 0.35 }); break; }
      case 'swish': this._noiseHit(sfx(), t, { freq: 1200, q: 0.5, a: 0.05, peak: 0.25, dcy: 0.15 }); break;
      case 'doorOpen': { const out = sfx(2, 1.2); this._tone(out, t, { type: 'sawtooth', freq: 180 + Math.random() * 60, to: 120, a: 0.1, peak: 0.07, dcy: 0.6 }); this._noiseHit(out, t, { freq: 600, q: 3, a: 0.05, peak: 0.12, dcy: 0.5 }); this._noiseHit(out, t + 0.55, { type: 'lowpass', freq: 250, peak: 0.25, dcy: 0.1 }); break; }
      case 'doorBang': { const out = sfx(4, 1); this._noiseHit(out, t, { type: 'lowpass', freq: 350, peak: 1.0, dcy: 0.35, buf: this.brown }); this._tone(out, t, { type: 'triangle', freq: 140, to: 90, peak: 0.3, dcy: 0.4 }); break; }
      case 'gate': { const out = sfx(4, 1); for (let i = 0; i < 4; i++) this._tone(out, t + i * 0.09, { type: 'square', freq: 700 + Math.random() * 500, peak: 0.08, dcy: 0.2 }); this._tone(out, t, { type: 'sawtooth', freq: 90, to: 70, a: 0.2, peak: 0.12, dcy: 1.2 }); break; }
      case 'locked': { const out = sfx(); this._noiseHit(out, t, { freq: 1100, q: 4, peak: 0.3, dcy: 0.05 }); this._noiseHit(out, t + 0.12, { freq: 1000, q: 4, peak: 0.3, dcy: 0.05 }); break; }
      case 'beep': this._tone(this.buses.ui, t, { type: 'square', freq: opts.freq || 1200, peak: 0.06, dcy: 0.08 }); break;
      case 'deny': this._tone(this.buses.ui, t, { type: 'square', freq: 220, peak: 0.08, dcy: 0.3 }); break;
      case 'accept': [880, 1320].forEach((f, i) => this._tone(this.buses.ui, t + i * 0.1, { type: 'square', freq: f, peak: 0.06, dcy: 0.12 })); break;
      case 'pickup': this._noiseHit(this.buses.ui, t, { freq: 2500, q: 2, peak: 0.12, dcy: 0.05 }); this._tone(this.buses.ui, t, { type: 'sine', freq: 660, to: 990, peak: 0.08, dcy: 0.15 }); break;
      case 'paper': for (let i = 0; i < 3; i++) this._noiseHit(this.buses.ui, t + i * 0.07, { type: 'highpass', freq: 3500, peak: 0.12, dcy: 0.06 }); break;
      case 'flashOn': this._noiseHit(this.buses.ui, t, { freq: 3500, q: 3, a: 0.001, peak: 0.25, dcy: 0.02 }); break;
      case 'battery': this._noiseHit(this.buses.ui, t, { freq: 2200, q: 3, peak: 0.2, dcy: 0.04 }); this._noiseHit(this.buses.ui, t + 0.25, { freq: 1500, q: 3, peak: 0.25, dcy: 0.05 }); break;
      case 'bandage': for (let i = 0; i < 5; i++) this._noiseHit(this.buses.ui, t + i * 0.12, { freq: 4000, q: 0.5, peak: 0.08, dcy: 0.1 }); break;
      case 'throw': this._noiseHit(this.buses.sfx, t, { freq: 900, q: 0.6, a: 0.04, peak: 0.25, dcy: 0.15 }); break;
      case 'glass': { const out = sfx(3, 1); this._noiseHit(out, t, { type: 'highpass', freq: 2500, peak: 0.8, dcy: 0.35 }); for (let i = 0; i < 6; i++) this._tone(out, t + Math.random() * 0.15, { type: 'sine', freq: 3000 + Math.random() * 3000, peak: 0.08, dcy: 0.15 }); break; }
      case 'thud': this._noiseHit(sfx(), t, { type: 'lowpass', freq: 400, peak: 0.4, dcy: 0.12 }); break;
      case 'pull': { const out = sfx(2, 1); this._noiseHit(out, t, { freq: 700, q: 1.2, a: 0.08, peak: 0.4, dcy: 0.4 }); this._tone(out, t + 0.1, { type: 'sawtooth', freq: 40, to: 25, a: 0.05, peak: 0.25, dcy: 0.5 }); break; }
      case 'genStart': { const out = sfx(4, 0.9); this._tone(out, t, { type: 'sawtooth', freq: 18, to: 30, a: 0.3, peak: 0.6, dcy: 1.4 }); this._noiseHit(out, t, { type: 'lowpass', freq: 600, peak: 0.6, dcy: 1.0, buf: this.brown }); break; }
      case 'powerOn': { const out = this.buses.sfx; this._tone(out, t, { type: 'sine', freq: 60, to: 120, a: 0.4, peak: 0.25, dcy: 1.5 }); for (let i = 0; i < 6; i++) this._noiseHit(out, t + 0.3 + i * 0.18, { freq: 1500, q: 4, peak: 0.12, dcy: 0.03 }); break; }
      case 'clunk': { const out = sfx(2, 1); this._noiseHit(out, t, { type: 'lowpass', freq: 500, peak: 0.6, dcy: 0.12 }); this._tone(out, t, { type: 'square', freq: 120, peak: 0.1, dcy: 0.1 }); break; }
      case 'alarm': { const out = sfx(8, 0.6); for (let i = 0; i < 10; i++) this._tone(out, t + i * 0.45, { type: 'square', freq: i % 2 ? 660 : 880, a: 0.01, peak: 0.18, dcy: 0.4 }); break; }
      case 'signal': { const out = this.buses.music; [1473, 1104, 1473, 1655].forEach((f, i) => this._tone(out, t + i * 0.22, { type: 'sine', freq: f, peak: 0.07, dcy: 0.25 })); break; }
      case 'radio': { const out = this.buses.ui; this._noiseHit(out, t, { freq: 2000, q: 0.8, peak: 0.25, dcy: 0.25 }); this._tone(out, t + 0.05, { type: 'square', freq: 1000, peak: 0.04, dcy: 0.08 }); break; }
      case 'heart': { const out = this.buses.music; const v = opts.vol ?? 0.5; this._tone(out, t, { type: 'sine', freq: 55, to: 40, peak: v * 0.5, dcy: 0.12 }); this._tone(out, t + 0.16, { type: 'sine', freq: 50, to: 38, peak: v * 0.35, dcy: 0.14 }); break; }
      case 'sting': { const out = this.buses.music; this._tone(out, t, { type: 'sawtooth', freq: 110, peak: 0.25, a: 0.01, dcy: 1.6 }); this._tone(out, t, { type: 'sawtooth', freq: 116.5, peak: 0.25, a: 0.01, dcy: 1.6 }); this._noiseHit(out, t, { freq: 3000, q: 1, a: 0.01, peak: 0.25, dcy: 1.2 }); break; }
      case 'ui': this._tone(this.buses.ui, t, { type: 'sine', freq: opts.freq || 880, peak: 0.05, dcy: 0.06 }); break;
      case 'lockerIn': case 'lockerOut': { const out = sfx(); this._noiseHit(out, t, { freq: 900, q: 2, peak: 0.35, dcy: 0.15 }); this._tone(out, t, { type: 'triangle', freq: 200, to: 160, peak: 0.12, dcy: 0.25 }); break; }
      case 'breaker': { const out = sfx(); this._noiseHit(out, t, { freq: 1800, q: 2, a: 0.001, peak: 0.5, dcy: 0.05 }); this._noiseHit(out, t, { type: 'lowpass', freq: 300, peak: 0.4, dcy: 0.1 }); break; }
      case 'drip': { const out = sfx(1, 1.5); this._tone(out, t, { type: 'sine', freq: 1400 + Math.random() * 900, to: 600, peak: 0.12, dcy: 0.08 }); break; }
      default: break;
    }
  }

  // Per-frame ambience/score mix. env: { outdoor, underground, creatureDist, tension, chase, health, insectsOk }
  update(dt, env) {
    if (!this.ok) return;
    const t = this.now; const A = this.amb; this.t += dt;
    const k = 1 - Math.exp(-dt * 1.5);
    A.outdoor += (env.outdoor - A.outdoor) * k; A.underground += (env.underground - A.underground) * k;
    // insects fall silent when the creature is within ~35 m (a learnable warning)
    const insectsTarget = env.creatureDist < 35 ? 0 : 1;
    A.insects += (insectsTarget - A.insects) * (1 - Math.exp(-dt * (insectsTarget ? 0.3 : 2.5)));
    const gust = 0.5 + 0.5 * Math.sin(this.t * 0.13) * Math.sin(this.t * 0.31 + 1);
    A.wg.gain.setTargetAtTime(A.outdoor * (0.12 + gust * 0.16), t, 0.3); A.wf.frequency.setTargetAtTime(300 + gust * 500, t, 0.5);
    A.hg.gain.setTargetAtTime(A.outdoor * (0.012 + gust * 0.025), t, 0.3);
    A.rg.gain.setTargetAtTime(A.underground * 0.35 + (1 - A.outdoor) * 0.05, t, 0.4);
    const out = this.buses.ambience;
    if (A.outdoor > 0.5 && A.insects > 0.05 && this.t > A.nextChirp) { // crickets
      const f = 4200 + Math.random() * 600, pan = this._panner([env.pos[0] + (Math.random() - 0.5) * 30, env.pos[1], env.pos[2] + (Math.random() - 0.5) * 30], 6, 1); pan.connect(out);
      for (let i = 0; i < 3; i++) this._tone(pan, t + i * 0.05, { type: 'sine', freq: f, peak: 0.025 * A.insects, dcy: 0.03 });
      A.nextChirp = this.t + 0.12 + Math.random() * 0.5;
    }
    if (A.underground > 0.5 && this.t > A.nextDrip) { this.play('drip', [env.pos[0] + (Math.random() - 0.5) * 12, env.pos[1] + 2, env.pos[2] + (Math.random() - 0.5) * 12]); A.nextDrip = this.t + 0.8 + Math.random() * 3; }
    if (A.outdoor > 0.5 && this.t > A.nextCreak) { // distant tree creaks / branch snaps
      const p = [env.pos[0] + (Math.random() - 0.5) * 60, env.pos[1] + 6, env.pos[2] + (Math.random() - 0.5) * 60];
      const pan = this._panner(p, 8, 1); pan.connect(out);
      this._tone(pan, t, { type: 'sawtooth', freq: 90 + Math.random() * 60, to: 70, a: 0.3, peak: 0.03, dcy: 0.9 });
      A.nextCreak = this.t + 7 + Math.random() * 12;
    }
    if (A.outdoor > 0.5 && A.insects > 0.5 && this.t > A.nextOwl) {
      const p = [env.pos[0] + (Math.random() - 0.5) * 80, env.pos[1] + 10, env.pos[2] + (Math.random() - 0.5) * 80]; const pan = this._panner(p, 10, 1); pan.connect(out);
      [0, 0.45, 0.62].forEach((d, i) => this._tone(pan, t + d, { type: 'sine', freq: i ? 380 : 400, to: i ? 360 : 380, a: 0.04, peak: 0.04, dcy: 0.3 }));
      A.nextOwl = this.t + 25 + Math.random() * 30;
    }
    // score: drone follows tension, shimmer at high tension, pulse during chases
    const S = this.score;
    this.tension += (env.tension - this.tension) * (1 - Math.exp(-dt * 0.8));
    this.chase += ((env.chase ? 1 : 0) - this.chase) * (1 - Math.exp(-dt * (env.chase ? 3 : 0.5)));
    S.drone.gain.setTargetAtTime(0.03 + this.tension * 0.16 + this.chase * 0.08, t, 0.3);
    S.lp.frequency.setTargetAtTime(180 + this.tension * 500 + this.chase * 700, t, 0.3);
    S.shim.gain.setTargetAtTime(Math.max(0, this.tension - 0.45) * 0.45 + this.chase * 0.15, t, 0.4);
    S.pulseT -= dt;
    if (this.chase > 0.3 && S.pulseT <= 0) { // chase percussion
      const o = this.buses.music; S.beat++;
      this._noiseHit(o, t, { type: 'lowpass', freq: 140, peak: 0.6 * this.chase, dcy: 0.18, buf: this.brown });
      if (S.beat % 2) this._tone(o, t, { type: 'sawtooth', freq: 55 * (S.beat % 4 === 1 ? 1 : 1.06), peak: 0.08 * this.chase, dcy: 0.25 });
      S.pulseT = 0.28;
    }
    // heartbeat when hurt or when the creature is very close
    const hb = Math.max(env.health < 35 ? (35 - env.health) / 35 : 0, env.creatureDist < 10 ? 1 - env.creatureDist / 10 : 0);
    this.hbT = (this.hbT || 0) - dt;
    if (hb > 0.05 && this.hbT <= 0) { this.play('heart', null, { vol: 0.3 + hb * 0.7 }); this.hbT = 1.0 - hb * 0.45; }
  }
}
