// « L'Écouteur » — IA de la créature. Aveugle : n'entend que le bruit (événements), sent la proximité et recule devant la lumière.
// DOM-free : dépend de `sim` (joueur, niveau, nav, événements) — testable en Node.
export const S = { PATROL: 'patrol', LISTEN: 'listen', INVESTIGATE: 'investigate', DETECT: 'detect', CHASE: 'chase', SEARCH: 'search', LOSE: 'lose', RETURN: 'return', ATTACK: 'attack', STUNNED: 'stunned' };
const SPEED = { patrol: 1.5, investigate: 2.8, chase: 4.7, search: 2.2, return: 2.0, flee: 3.8 };
const TERR = {
  forest: [{ x0: -50, x1: 50, z0: 38, z1: 112 }],
  compound: [{ x0: -38, x1: 38, z0: -84, z1: -16 }, { x0: -30, x1: 30, z0: -60, z1: -46 }],
  under: [{ x0: 38, x1: 68, z0: -37, z1: -35 }, { x0: 44, x1: 62, z0: -19, z1: -9 }, { x0: 74, x1: 97, z0: -50, z1: -24 }],
  lz: [{ x0: 85, x1: 120, z0: -85, z1: -40 }],
};
export class Creature {
  constructor(sim) {
    this.sim = sim; this.rnd = sim.rnd; this.e = { x: 0, y: 0, z: 0, r: 0.34, h: 2.0, step: 0.6, vy: 0 };
    this.yaw = 0; this.state = S.PATROL; this.st = 0; this.path = []; this.pi = 0; this.goal = null; this.last = null; this.loseT = 0;
    this.speed = 0; this.phase = 0; this.head = 0; this.exposure = 0; this.stunCd = 0; this.hideT = 0; this.atkT = 0; this.struck = false; this.stuckT = 0; this.stuckPos = [0, 0]; this.stuckClock = 0;
    this.terr = null; this.pts = {}; this.repathT = 0; this.waitT = 0; this.searchT = 0; this.nextListen = 8; this.relocT = 0; this.fleeDir = [0, 0]; this.t = 0; this.state0 = null; this.sub = '';
  }
  get x() { return this.e.x; } get y() { return this.e.y; } get z() { return this.e.z; }
  place(p, yaw = 0) { this.e.x = p.x; this.e.y = p.y; this.e.z = p.z; this.e.vy = 0; this.yaw = yaw; this.path = []; this.pi = 0; this.setState(S.PATROL); }
  setState(s) { if (this.state === s) return; this.state0 = this.state; this.state = s; this.st = 0; this.sub = ''; this.sim.emit('cstate', { from: this.state0, to: s }); }
  dist2d(x, z) { return Math.hypot(this.e.x - x, this.e.z - z); }
  // ---------- perception ----------
  hear(n) {
    if (this.state === S.STUNNED || this.state === S.ATTACK || this.state === S.DETECT) return;
    const e = this.e, d = Math.hypot(n.x - e.x, n.z - e.z, (n.y - e.y) * 0.8); if (d > n.r) return;
    let r = n.r; const blk = this.sim.level.C.countBlockers(e.x, e.y + 1.6, e.z, n.x, n.y + 1, n.z); r *= Math.pow(0.55, Math.min(blk, 3));
    if (Math.abs(n.y - e.y) > 4) r *= 0.4; if (this.sim.time < 40) r *= 0.6;
    if (d > r) return;
    if (this.state === S.CHASE) { if (n.kind === 'player') this.noteTarget(n.x, n.z, n.y); return; }
    const p = this.sim.player, err = d * 0.12, tx = n.x + (this.rnd() - 0.5) * err * 2, tz = n.z + (this.rnd() - 0.5) * err * 2;
    if (n.kind === 'player' && n.r >= 20 && d < r * 0.5 && !p.hidden) { this.noteTarget(p.x, p.z, p.y); this.setState(S.DETECT); this.sim.emit('screech', { x: e.x, z: e.z }); return; }
    this.last = { x: tx, z: tz, y: n.y }; this.goal = this.last; this.searchT = 0; this.setState(S.INVESTIGATE); this.repath();
  }
  noteTarget(x, z, y) { this.last = { x, z, y }; this.loseT = 0; }
  // ---------- navigation ----------
  repath() {
    if (!this.goal) { this.path = []; return; } const e = this.e;
    this.path = this.sim.nav.path(e.x, e.y, e.z, this.goal.x, this.goal.y ?? e.y, this.goal.z); this.pi = 0; this.repathT = 0;
  }
  follow(speed, dt, turn = 5) {
    const e = this.e, P = this.path; if (!P.length || this.pi >= P.length) { this.speed = 0; return true; }
    while (this.pi < P.length - 1 && Math.hypot(P[this.pi].x - e.x, P[this.pi].z - e.z) < 0.55) this.pi++;
    const w = P[Math.min(this.pi + 1, P.length - 1)]; let dx = w.x - e.x, dz = w.z - e.z; const d = Math.hypot(dx, dz);
    if (this.pi >= P.length - 1 && d < 0.5) { this.speed = 0; return true; }
    const want = Math.atan2(dx, dz); let da = want - this.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); this.yaw += Math.max(-turn * dt, Math.min(turn * dt, da));
    const align = Math.max(0, Math.cos(da)); this.speed = speed * (0.25 + 0.75 * align);
    this.openDoors();
    this.sim.level.C.move(e, Math.sin(this.yaw) * this.speed * dt, Math.cos(this.yaw) * this.speed * dt, dt);
    return false;
  }
  openDoors() { for (const d of this.sim.level.ctx.doors) if (!d.locked && !d.noCreature && d.target < 1 && Math.hypot(d.cx - this.e.x, d.cz - this.e.z) < 2.4 && Math.abs((d.y ?? 0) - this.e.y) < 3) this.sim.setDoor(d, true, 'creature'); }
  stuckCheck(dt) {
    this.stuckClock += dt; if (this.stuckClock < 1) return; this.stuckClock = 0; const e = this.e, moved = Math.hypot(e.x - this.stuckPos[0], e.z - this.stuckPos[1]);
    const moving = [S.PATROL, S.INVESTIGATE, S.CHASE, S.SEARCH, S.RETURN].includes(this.state) && this.path.length && this.pi < this.path.length - 1;
    if (moving && moved < 0.3) { this.stuckT++; if (this.stuckT >= 2) { this.repath(); } if (this.stuckT >= 4) { const k = this.sim.nav.find(e.x + (this.rnd() - 0.5) * 3, e.z + (this.rnd() - 0.5) * 3, e.y, 3); if (k >= 0) { const p = this.sim.nav.pos(k); e.x = p.x; e.z = p.z; e.y = p.y; } } if (this.stuckT >= 8) { this.stuckT = 0; this.relocate(true); } } else this.stuckT = 0;
    this.stuckPos = [e.x, e.z];
  }
  patrolPoints(t) {
    if (this.pts[t]) return this.pts[t]; const out = []; const nav = this.sim.nav, y = t === 'under' ? -9 : 0;
    for (let i = 0; i < 16; i++) { const r = TERR[t][i % TERR[t].length], p = nav.randomIn(r, y, this.rnd); if (p) out.push(p); }
    return (this.pts[t] = out);
  }
  // téléporte hors de vue vers le territoire courant
  relocate(force = false) {
    const t = this.sim.territory(), pl = this.sim.player, C = this.sim.level.C; const pts = this.patrolPoints(t).slice().sort(() => this.rnd() - 0.5);
    for (const p of pts) {
      const d = Math.hypot(p.x - pl.x, p.z - pl.z); if (d < 32 && !force) continue; if (d < 18) continue;
      if (!force && C.countBlockers(pl.x, pl.y + 1.6, pl.z, p.x, p.y + 1.6, p.z) === 0 && d < 60) continue;
      this.place(p, this.rnd() * 6.28); this.terr = t; this.sim.emit('creatureRelocated', { terr: t }); return true;
    }
    return false;
  }
  // ---------- mise à jour ----------
  update(dt) {
    const sim = this.sim, p = sim.player, e = this.e; this.t += dt; this.st += dt; this.stunCd = Math.max(0, this.stunCd - dt);
    // zone / directeur
    this.relocT -= dt; if (this.relocT <= 0) { this.relocT = 2; const t = sim.territory(); if (t !== this.terr && this.state !== S.CHASE) { if (this.terr === null) { this.relocate(true); } else this.relocate(false); } }
    const dx = p.x - e.x, dz = p.z - e.z, dist = Math.hypot(dx, dz), dy = Math.abs(p.y - e.y), near = dy < 2.4;
    // proximité (toucher) — jamais omniscient : seulement à portée de bras
    if (near && ![S.STUNNED, S.ATTACK, S.DETECT, S.CHASE].includes(this.state)) {
      const touch = p.hidden ? 0.9 : (p.noiseNow > 1 ? 2.1 : 1.3);
      if (dist < touch) { this.noteTarget(p.x, p.z, p.y); this.setState(S.DETECT); sim.emit('screech', { x: e.x, z: e.z }); }
    }
    // lumière : recul
    this.lightUpdate(dt, dx, dz, dist, near);
    if (p.hidden && dist < 2.4) this.hideT += dt * (this.knowsHide ? 3 : 1); else this.hideT = Math.max(0, this.hideT - dt * 0.5);
    switch (this.state) {
      case S.PATROL: {
        this.nextListen -= dt;
        if (this.nextListen <= 0) { this.nextListen = 9 + this.rnd() * 8; this.setState(S.LISTEN); break; }
        if (!this.path.length || this.pi >= this.path.length - 1) { const pts = this.patrolPoints(sim.territory()); if (pts.length) { this.goal = pts[(this.rnd() * pts.length) | 0]; this.repath(); } this.waitT = 0.4; }
        if (this.waitT > 0) { this.waitT -= dt; this.speed = 0; break; }
        this.follow(SPEED.patrol, dt, 2.5); break;
      }
      case S.LISTEN: this.speed = 0; this.head = Math.sin(this.t * 1.7) * 0.5; if (this.st > 2.4) this.setState(S.PATROL); break;
      case S.INVESTIGATE: {
        if (this.follow(SPEED.investigate, dt, 4) || this.st > 25) { this.searchT = 0; this.sub = ''; this.setState(S.SEARCH); this.goal = null; this.path = []; }
        break;
      }
      case S.DETECT: this.speed = 0; { const w = Math.atan2(this.last ? this.last.x - e.x : dx, this.last ? this.last.z - e.z : dz); let da = w - this.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); this.yaw += da * Math.min(1, dt * 8); }
        if (this.st > 0.95) { this.setState(S.CHASE); this.repath(); } break;
      case S.CHASE: this.chase(dt, dist, near); break;
      case S.LOSE: this.speed = 0; this.head = Math.sin(this.t * 3) * 0.7; if (this.st > 1.8) { this.searchT = 0; this.setState(S.SEARCH); this.goal = null; this.path = []; } break;
      case S.SEARCH: this.search(dt); break;
      case S.RETURN: {
        if (!this.path.length) { const pts = this.patrolPoints(sim.territory()); const q = pts.slice().sort((a, b) => Math.hypot(a.x - e.x, a.z - e.z) - Math.hypot(b.x - e.x, b.z - e.z))[0]; if (q) { this.goal = q; this.repath(); } else this.setState(S.PATROL); }
        if (this.follow(SPEED.return, dt, 3) || this.st > 20) { this.path = []; this.setState(S.PATROL); }
        break;
      }
      case S.ATTACK: this.attack(dt, dist, near); break;
      case S.STUNNED: this.stunned(dt); break;
      default: break;
    }
    this.stuckCheck(dt);
    this.phase += this.speed * dt * 1.6; const step = Math.floor(this.phase / Math.PI); if (step !== this._step) { this._step = step; if (this.speed > 0.5) sim.emit('cstep', { x: e.x, y: e.y, z: e.z, run: this.speed > 3.5 }); }
  }
  lightUpdate(dt, dx, dz, dist, near) {
    const sim = this.sim, p = sim.player, f = sim.flash; let lit = false;
    if (f.on && f.charge > 0 && !p.hidden && near && dist < 13 && this.state !== S.STUNNED) {
      const fx = Math.sin(p.yaw) * Math.cos(p.pitch), fz = -Math.cos(p.yaw) * Math.cos(p.pitch); // même convention que la caméra
      const dot = (dx * fx + dz * fz) / (dist || 1);
      if (dot > 0.93 && sim.level.C.raycast(p.x, p.y + p.eye, p.z, dx / dist, 0, dz / dist, dist - 0.4) === Infinity) lit = true;
    }
    this.exposure = lit ? this.exposure + dt : Math.max(0, this.exposure - dt * 1.5);
    this.lit = lit;
    if (this.exposure > 0.9 && this.stunCd <= 0) { this.stunCd = 11; this.exposure = 0; this.setState(S.STUNNED); this.fleeDir = dist > 0.1 ? [-dx / dist, -dz / dist] : [0, 1]; sim.emit('cstun', {}); }
  }
  stunned(dt) {
    const e = this.e; if (this.st < 1.1) { this.speed = 0; return; }
    if (this.st < 4.2) { this.speed = SPEED.flee; const yaw = Math.atan2(this.fleeDir[0], this.fleeDir[1]); let da = yaw - this.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); this.yaw += da * Math.min(1, dt * 6); const C = this.sim.level.C; const hit = C.move(e, this.fleeDir[0] * this.speed * dt, this.fleeDir[1] * this.speed * dt, dt); if (hit) this.fleeDir = [-this.fleeDir[1], this.fleeDir[0]]; return; }
    this.searchT = 0; this.last = { x: e.x, z: e.z, y: e.y }; this.setState(S.SEARCH); this.goal = null; this.path = [];
  }
  chase(dt, dist, near) {
    const sim = this.sim, p = sim.player, e = this.e, n = p.noiseNow;
    // perçoit-il le joueur ce tick ? (bruit courant avec occultation, ou contact)
    let r = n * (this.sim.time < 40 ? 0.6 : 1); if (r > 0) { const blk = sim.level.C.countBlockers(e.x, e.y + 1.6, e.z, p.x, p.y + 1.2, p.z); r *= Math.pow(0.6, Math.min(blk, 3)); }
    const perceives = near && !p.hidden && (dist < r * 1.2 || dist < 3.0);
    if (perceives) this.noteTarget(p.x, p.z, p.y); else this.loseT += dt;
    if (p.hidden && this.knowsHide) { this.loseT = 0; this.last = { x: p.x, z: p.z, y: p.y }; }
    if (!p.hidden) this.knowsHide = false;
    if (p.hidden && this.hideT > 3.2) { this.hideT = 0; this.setState(S.ATTACK); this.sub = 'windup'; this.atkT = 0; this.struck = false; sim.emit('cattack', {}); return; }
    if (!this.last) this.last = { x: p.x, z: p.z, y: p.y };
    this.goal = this.last; this.repathT += dt;
    if (this.repathT > 0.45 || !this.path.length) this.repath();
    if (near && dist < 1.7 && !p.hidden && perceives) { this.setState(S.ATTACK); this.sub = 'windup'; this.atkT = 0; this.struck = false; sim.emit('cattack', {}); return; }
    const arrived = this.follow(SPEED.chase * (perceives ? 1 : 0.8), dt, 6);
    if (!perceives && (this.loseT > 5.5 || (arrived && this.loseT > 1.2))) { this.setState(S.LOSE); sim.emit('clost', {}); }
  }
  attack(dt, dist, near) {
    const sim = this.sim, p = sim.player, e = this.e; this.atkT += dt; this.speed = 0;
    if (this.sub === 'windup') {
      const w = Math.atan2(p.x - e.x, p.z - e.z); let da = w - this.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); this.yaw += da * Math.min(1, dt * 10);
      if (this.atkT > 0.5) { this.sub = 'recover'; this.atkT = 0; if (dist < 2.3 && near) { if (p.hidden) sim.exitHide(); sim.hurt(45, 'creature'); } }
    } else if (this.atkT > 2.0) { this.noteTarget(p.x, p.z, p.y); this.setState(S.CHASE); this.repath(); }
  }
  search(dt) {
    this.searchT += dt; const e = this.e, c = this.last || { x: e.x, z: e.z, y: e.y };
    if (this.searchT > 15) { this.path = []; this.goal = null; this.setState(S.RETURN); return; }
    if (this.waitT > 0) { this.waitT -= dt; this.speed = 0; this.head = Math.sin(this.t * 2.3) * 0.8; return; }
    if (!this.path.length || this.pi >= this.path.length - 1) { const q = this.sim.nav.randomNear(c.x, c.z, e.y, 9, this.rnd); if (q) { this.goal = q; this.repath(); } this.waitT = 1.2 + this.rnd() * 1.4; return; }
    this.follow(SPEED.search, dt, 3.5);
  }
}
