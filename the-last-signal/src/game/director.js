// Pacing: story zones, the creature's phases, the leash that keeps it relevant without making it
// omniscient, and the finale (transmission, gate, helicopter, flares, boarding).
import { mat4, clamp, lerp, smoothstep } from '../core/math.js';
import { ST } from '../ai/creature.js';
import { GATE_N, HELIPAD, GEN_SHED, BUILDING, roadX } from '../world/layout.js';
import { MSG } from './story.js';

const EVAC_TIME = 150;
const YARD = [[-20, -8], [0, -8], [20, -12], [30, -30], [10, -42], [-12, -44], [-30, -24], [-32, 6], [14, 6], [-5, -52], [34, -50]];

export class Director {
  constructor(game) { this.g = game; this.heliLanded = false; this.heli = { t: 0, state: 'away', x: 0, y: 80, z: 0, yaw: 0, rotor: 0 }; this.wakeIn = -1; this.hintIn = 0; this.zonesDone = {}; this.calmT = 0; this.sighted = false; }

  reset() { this.heliLanded = false; this.heli = { t: 0, state: 'away', x: HELIPAD.x + 90, y: 70, z: HELIPAD.z - 60, yaw: 0, rotor: 0 }; this.wakeIn = -1; this.hintIn = 12; this.zonesDone = {}; this.sighted = false; }

  // after loading / starting: bring the world in line with state.phase
  restore() {
    const g = this.g, s = g.state, c = g.creature; this.reset();
    for (const z of g.world.zones) if (z.once && s.flags['z_' + z.id]) this.zonesDone[z.id] = true;
    c.sleep(); c.aggro = s.phase >= 3 ? 1.3 : 1; c.awareness = 0;
    if (s.phase >= 1) { const p = this.farPoint(); c.wake(p.x, p.z, 0); }
    if (s.flags.transmitted) { this.heli.state = s.evac > 25 ? 'away' : 'inbound'; }
  }
  farPoint() { // a yard waypoint far from the player
    const p = this.g.player.pos; let best = YARD[0], bd = -1;
    for (const w of YARD) { const d = Math.hypot(w[0] - p.x, w[1] - p.z); if (d > bd && this.g.nav.walkableAt(0, w[0], w[1])) { bd = d; best = w; } }
    return { x: best[0], z: best[1] };
  }

  // patrol target chooser handed to the creature: mostly a loose orbit around where the player is,
  // so that sneaking matters, sometimes a fixed yard waypoint. It never gets the exact position.
  pickPatrol(c) {
    const g = this.g, s = g.state, p = g.player.pos, pl = g.player.layer, nav = g.nav, rnd = g.rnd;
    const canUnder = s.phase >= 2;
    if (pl === 1 && !canUnder) { // it stays above, pacing over the galleries
      return nav.randomNear(0, clamp(p.x, -30, 30), clamp(p.z, -55, -22), 4, 16, rnd) || { x: 10, z: -42, layer: 0 };
    }
    if (rnd() < (s.phase >= 3 ? 0.8 : 0.6)) {
      const rMin = s.phase >= 3 ? 8 : 13, rMax = s.phase >= 3 ? 22 : 32;
      const q = nav.randomNear(pl, p.x, p.z, rMin, rMax, rnd); if (q) return q;
    }
    const w = YARD[Math.floor(rnd() * YARD.length)]; return { x: w[0], z: w[1], layer: 0 };
  }

  zone(z) {
    const g = this.g, s = g.state;
    switch (z.id) {
      case 'radio_intro': g.radio('intro'); break;
      case 'sighting_road': this.sighting(); break;
      case 'arrive_gate': s.flags.arrived = true; g.radio('gate'); break;
      case 'achter_site': g.radio('achter'); g.audio.play('moan', { x: z.x, y: g.player.pos.y + 2, z: z.z, ref: 12 }, 0.8); break;
      case 'helipad': if (s.flags.transmitted) s.flags.atPad = true; break;
    }
  }
  // scripted: it crosses the road ahead of you, once, and does not look back
  sighting() {
    const g = this.g, p = g.player.pos, z = p.z - 24, x = roadX(z);
    if (g.state.phase > 0) return;
    g.creature.script([{ x: x + 15, z: z - 3 }, { x: x + 5, z: z - 1 }, { x: x - 4, z: z + 0.5 }, { x: x - 16, z: z - 4 }], 0, () => {});
    g.audio.play('stinger', null, 0.7); g.radio('sighting', 0.6); this.sighted = true;
  }

  onPower() {
    const g = this.g, s = g.state; s.flags.power = true; if (s.phase < 1) s.phase = 1;
    g.flash(0.35); this.wakeIn = 7; g.radio('power', 3.5);
  }
  onLine() { const g = this.g, s = g.state; if (s.phase < 2) s.phase = 2; g.radio('line', 1.2); g.creature.hear({ x: 16.5, z: -30, layer: 0, radius: 400, kind: 'machine' }); }
  onTransmit() {
    const g = this.g, s = g.state, c = g.creature; s.phase = 3; s.evac = EVAC_TIME; c.aggro = 1.3;
    g.audio.play('voice'); g.radio('txSelf', 0.3); g.radio('tx', 7.5);
    setTimeout(() => { if (g.state === s) { g.audio.play('gate', { x: GATE_N.x, y: 1, z: GATE_N.z, ref: 30, max: 200 }); g.toast(MSG.gateOpen); g.audio.play('screech', { x: c.pos.x, y: c.pos.y, z: c.pos.z, ref: 40, max: 300 }, 0.9); } }, 9000);
    g.interact.syncDyn(); g.setGateNav(true);
    if (!c.active) { const p = this.farPoint(); c.wake(p.x, p.z, 0); }
    c.hear({ x: 0, z: -31, layer: 0, radius: 500, kind: 'machine' });
    this.heli.state = 'away';
  }
  onFlares() { const g = this.g; g.noise(HELIPAD.x, HELIPAD.z, 0, 220, 'machine'); this.hintIn = 14; if (g.state.evac <= 0 || this.heli.state === 'hover') g.radio('heliDown'); }
  board() { const g = this.g; if (!this.heliLanded) return; g.state.flags.won = true; g.win(); }

  update(dt) {
    const g = this.g, s = g.state, c = g.creature, p = g.player.pos;
    // zones
    for (const z of g.world.zones) {
      if (z.once && this.zonesDone[z.id]) continue;
      if (Math.hypot(p.x - z.x, p.z - z.z) < z.r && g.player.layer === 0) { if (z.once) { this.zonesDone[z.id] = true; s.flags['z_' + z.id] = true; } this.zone(z); }
    }
    if (!s.flags.arrived && p.z < 20) s.flags.arrived = true;
    // wake after the generator starts: it comes for the noise
    if (this.wakeIn > 0) { this.wakeIn -= dt; if (this.wakeIn <= 0) { const far = Math.hypot(p.x + 20, p.z + 52) > 30 ? { x: -20, z: -52 } : { x: 34, z: -50 }; c.wake(far.x, far.z, 0); c.hear({ x: GEN_SHED.x0 - 2, z: (GEN_SHED.z0 + GEN_SHED.z1) / 2, layer: 0, radius: 400, kind: 'machine' }); g.audio.play('screech', { x: far.x, y: 2, z: far.z, ref: 30, max: 250 }, 0.7); } }
    // finale pressure: the transmitter, then the flares, keep pulling it toward you (roughly)
    if (s.phase >= 3 && c.active) {
      this.hintIn -= dt;
      if (this.hintIn <= 0) { this.hintIn = s.flags.flares ? 16 : 24; if (c.state === ST.PATROL || c.state === ST.SEARCH) { const a = g.rnd() * 6.28, r = 6 + g.rnd() * 9; c.investigate(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, g.player.layer, 0); } }
    }
    // evacuation clock + helicopter
    if (s.flags.transmitted && !s.flags.won) {
      if (s.evac > 0) s.evac = Math.max(0, s.evac - dt);
      this.updateHeli(dt);
    }
    // sliding north gate
    const gate = g.world.dyn.gate_n; if (gate.slide === undefined) gate.slide = s.flags.transmitted ? 1 : 0;
    const tgt = s.flags.transmitted ? 1 : 0; if (gate.slide !== tgt) { gate.slide = clamp(gate.slide + Math.sign(tgt - gate.slide) * dt / 4.5, 0, 1); }
    mat4.trs(gate.matrix, gate.x - gate.slide * 5.7, gate.y, gate.z, 0);
    void BUILDING;
  }

  updateHeli(dt) {
    const g = this.g, s = g.state, h = this.heli, D = g.world.dyn, pad = HELIPAD;
    h.rotor += dt * 26;
    if (h.state === 'away' && s.evac <= 25) { h.state = 'inbound'; h.t = 0; g.radio('heliNear'); }
    if (h.state === 'inbound') {
      h.t += dt; const k = smoothstep(0, 25, h.t), a = 2.2 - k * 2.2;
      h.x = pad.x + Math.cos(a) * lerp(120, 16, k) + 0; h.z = pad.z - Math.sin(a) * lerp(120, 16, k); h.y = pad.y + lerp(70, 30, k); h.yaw = a + Math.PI / 2;
      if (h.t >= 25) { h.state = 'hover'; h.t = 0; h.a = a; if (!s.flags.flares) g.radio('heliNear'); }
    } else if (h.state === 'hover') {
      h.t += dt; h.a = (h.a || 0) + dt * 0.25; h.x = pad.x + Math.cos(h.a) * 16; h.z = pad.z - Math.sin(h.a) * 16; h.y = pad.y + 30 + Math.sin(h.t) * 0.8; h.yaw = h.a + Math.PI / 2;
      if (s.flags.flares) { h.state = 'descend'; h.t = 0; h.sx = h.x; h.sz = h.z; h.sy = h.y; g.radio('heliDown'); }
      else if (h.t > 22) { h.t = 0; g.radio('heliNear'); }
    } else if (h.state === 'descend') {
      h.t += dt; const k = smoothstep(0, 14, h.t); h.x = lerp(h.sx, pad.x + 3, k); h.z = lerp(h.sz, pad.z - 1, k); h.y = lerp(h.sy, pad.y + 1.42, k * k * (3 - 2 * k)); h.yaw = lerp(h.yaw, 0.6, dt);
      if (h.t >= 14) { h.state = 'landed'; this.heliLanded = true; g.radio('heliLanded'); g.setHeliCollider(true); }
    }
    const vis = h.state !== 'away'; D.heli.visible = vis; D.heli_rotor.visible = vis;
    if (vis) { mat4.trs(D.heli.matrix, h.x, h.y, h.z, h.yaw); mat4.trs(D.heli_rotor.matrix, h.x, h.y + 1.45, h.z, h.rotor); }
  }
  heliDist() { const h = this.heli, p = this.g.player.pos; return h.state === 'away' ? 999 : Math.hypot(h.x - p.x, h.y - p.y, h.z - p.z); }
}
export { EVAC_TIME };
