// "L'Écouteur" — behaviour logic only (no rendering), so it can be unit-tested headlessly.
// Senses: hearing first (noise events with a radius), then light (it sees a lit flashlight far
// better than a body in the dark), then touch range. It is never told where the player is.
import { angleDiff, yawTo, clamp } from '../core/math.js';

export const ST = { DORMANT: 'dormant', PATROL: 'patrol', LISTEN: 'listen', INVESTIGATE: 'investigate', ALERT: 'alert', CHASE: 'chase', SEARCH: 'search', ATTACK: 'attack', RECOVER: 'recover', BASH: 'bash', SCRIPTED: 'scripted' };
export const TUNE = {
  speed: { patrol: 1.7, investigate: 3.0, chase: 5.3, search: 2.3, scripted: 2.4 },
  sightDark: 7, sightLit: 24, fov: Math.cos(1.05), touch: 1.9, eye: 2.1,
  hearMult: 1, crossLayer: 0.35, attackRange: 1.8, hitRange: 2.5, damage: 40,
  alertTime: 1.1, attackWindup: 0.55, recoverTime: 2.8, searchTime: 20, lostAfter: 2.2, bashTime: 2.2,
};

export class Creature {
  constructor(env) {
    this.env = env; // { nav, coll, rnd, doors, groundY(x,z,y), pickPatrol(c), emit(type,data) }
    this.pos = { x: 0, y: 0, z: 0 }; this.yaw = 0; this.layer = 0;
    this.state = ST.DORMANT; this.t = 0; this.awareness = 0; this.speed = 0; this.moveSpeed = 0;
    this.path = null; this.pi = 0; this.goal = null; this.repath = 0;
    this.lastKnown = null; this.sinceSeen = 99; this.sinceHeard = 99; this.seesPlayer = false;
    this.searchLeft = 0; this.listenFor = 0; this.afterListen = null; this.hearing = 1; this.aggro = 1;
    this.sightTick = 0; this.stuck = 0; this.lastPos = { x: 0, z: 0 }; this.stride = 0; this.linkT = -1; this.bashDoor = null;
    this.decoy = null; this.scriptDone = null; this.headYaw = 0; this.hitDone = false;
  }
  emit(type, data) { if (this.env.emit) this.env.emit(type, data); }
  place(x, z, layer = 0) { this.pos.x = x; this.pos.z = z; this.layer = layer; this.pos.y = this.env.groundY(x, z, layer); this.path = null; this.lastPos = { x, z }; }
  setState(s) { if (this.state !== s) { const prev = this.state; this.state = s; this.t = 0; this.nextPick = 0; this.emit('state', { state: s, prev }); } }
  get active() { return this.state !== ST.DORMANT; }

  goTo(x, z, layer, force = false) {
    if (!force && this.repath > 0 && this.path) return !!this.path;
    this.repath = 0.45;
    const p = this.env.nav.findPath({ layer: this.layer, x: this.pos.x, z: this.pos.z }, { layer, x, z });
    this.path = p; this.pi = p && p.length > 1 ? 1 : 0; this.goal = { x, z, layer };
    return !!p;
  }
  arrived() { return !this.path || this.pi >= this.path.length; }

  // ---- senses ----
  hear(n) { // n: {x,z,layer,radius,kind}
    if (!this.active || this.state === ST.SCRIPTED || this.state === ST.RECOVER) return false;
    let R = n.radius * TUNE.hearMult * this.hearing; if (n.layer !== this.layer) R *= TUNE.crossLayer;
    const d = Math.hypot(n.x - this.pos.x, n.z - this.pos.z); if (d > R) return false;
    const s = 1 - d / R, isDecoy = n.kind === 'decoy';
    if (this.state === ST.CHASE || this.state === ST.ALERT || this.state === ST.ATTACK) {
      if (isDecoy && !(this.seesPlayer && this.distTo < 6)) { this.decoy = n; this.investigate(n.x, n.z, n.layer, 0); return true; }
      if (n.kind === 'player') { this.lastKnown = { x: n.x, z: n.z, layer: n.layer }; this.sinceHeard = 0; }
      return true;
    }
    if (this.state === ST.BASH) return true;
    if (this.decoy && !isDecoy && s < 0.75) return true; // a live decoy holds its attention unless you are very loud / close
    if (isDecoy) this.decoy = n;
    if (n.kind === 'player') { this.awareness = clamp(this.awareness + s * 0.55, 0, 1); this.sinceHeard = 0; if (s > 0.8 && d < 6) { this.lastKnown = { x: n.x, z: n.z, layer: n.layer }; this.alert(); return true; } }
    const err = isDecoy ? 0 : d * 0.18;
    this.investigate(n.x + (this.env.rnd() - 0.5) * 2 * err, n.z + (this.env.rnd() - 0.5) * 2 * err, n.layer, s < 0.3 && !isDecoy ? 1.6 : 0);
    return true;
  }
  investigate(x, z, layer, listenFirst) {
    this.invTarget = { x, z, layer };
    if (listenFirst > 0 && (this.state === ST.PATROL || this.state === ST.LISTEN)) { this.listenFor = listenFirst; this.afterListen = ST.INVESTIGATE; this.faceTo = { x, z }; this.setState(ST.LISTEN); this.t = 0; return; }
    this.setState(ST.INVESTIGATE); this.goTo(x, z, layer, true);
  }
  alert() { if (this.state === ST.ALERT || this.state === ST.CHASE || this.state === ST.ATTACK) return; this.decoy = null; this.setState(ST.ALERT); this.emit('alert'); }

  canSee(pl) {
    if (pl.layer !== this.layer || pl.hidden) return false;
    const dx = pl.x - this.pos.x, dz = pl.z - this.pos.z, dy = Math.abs((pl.y || 0) - this.pos.y), d = Math.hypot(dx, dz, dy > 2 ? dy : 0); // height counts: a platform 9 m up is 9 m away
    if (d < TUNE.touch) return true;
    let range = pl.lightOn ? TUNE.sightLit : TUNE.sightDark; if (pl.crouched) range *= pl.lightOn ? 0.8 : 0.55; range *= this.aggro > 1 ? 1.15 : 1;
    if (d > range) return false;
    const fx = -Math.sin(this.yaw + this.headYaw), fz = -Math.cos(this.yaw + this.headYaw);
    if ((dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1) < TUNE.fov) return false;
    return this.env.coll.lineOfSight(this.pos.x, this.pos.y + TUNE.eye, this.pos.z, pl.x, pl.y + (pl.crouched ? 0.9 : 1.55), pl.z);
  }

  // ---- update ----
  update(dt, pl) {
    if (!this.active) return;
    this.t += dt; this.repath -= dt; this.sinceSeen += dt; this.sinceHeard += dt;
    const dyP = Math.abs((pl.y || 0) - this.pos.y);
    this.distTo = pl.layer === this.layer ? Math.hypot(pl.x - this.pos.x, pl.z - this.pos.z, dyP > 2 ? dyP : 0) : 999;
    const S = this.state;
    if (S !== ST.SCRIPTED) {
      this.sightTick -= dt;
      if (this.sightTick <= 0) {
        this.sightTick = 0.1; this.seesPlayer = this.canSee(pl);
        if (this.seesPlayer) {
          this.sinceSeen = 0; this.lastKnown = { x: pl.x, z: pl.z, layer: pl.layer };
          const range = pl.lightOn ? TUNE.sightLit : TUNE.sightDark;
          this.awareness = clamp(this.awareness + 0.1 * (0.35 + 1.9 * clamp(1 - this.distTo / range, 0, 1)) * this.aggro, 0, 1);
          if (this.distTo < TUNE.touch) this.awareness = 1;
        } else if (S !== ST.CHASE) this.awareness = Math.max(0, this.awareness - 0.1 * 0.22);
      }
      if (this.awareness >= 1 && (S === ST.PATROL || S === ST.LISTEN || S === ST.INVESTIGATE || S === ST.SEARCH || S === ST.BASH)) this.alert();
    }
    let speed = 0;
    switch (this.state) {
      case ST.PATROL: {
        speed = TUNE.speed.patrol;
        if (this.arrived()) {
          if (this.t > 1.2 && this.env.rnd() < 0.35) { this.listenFor = 1.5 + this.env.rnd() * 2.5; this.afterListen = ST.PATROL; this.faceTo = null; this.setState(ST.LISTEN); break; }
          if (this.t > (this.nextPick || 0)) { this.nextPick = this.t + 0.6; const p = this.env.pickPatrol(this); if (p) this.goTo(p.x, p.z, p.layer, true); }
        }
        break;
      }
      case ST.LISTEN: {
        if (this.faceTo) this.turnTo(yawTo(this.faceTo.x - this.pos.x, this.faceTo.z - this.pos.z), dt, 2.5);
        this.headYaw = Math.sin(this.t * 1.7) * 0.7;
        if (this.t > this.listenFor) {
          this.headYaw = 0;
          if (this.afterListen === ST.INVESTIGATE && this.invTarget) { this.setState(ST.INVESTIGATE); this.goTo(this.invTarget.x, this.invTarget.z, this.invTarget.layer, true); }
          else if (this.afterListen === ST.SEARCH) this.setState(ST.SEARCH);
          else { this.setState(ST.PATROL); this.path = null; }
        }
        break;
      }
      case ST.INVESTIGATE: {
        speed = TUNE.speed.investigate * (this.aggro > 1 ? 1.25 : 1);
        if (this.decoy && this.decoy.dead) { this.decoy = null; }
        if (this.arrived()) {
          if (this.decoy && Math.hypot(this.decoy.x - this.pos.x, this.decoy.z - this.pos.z) < 2.2) { this.emit('decoyDestroyed', this.decoy); this.decoy.dead = true; this.decoy = null; this.setState(ST.RECOVER); this.recoverFor = 3.5; this.thenSearch = true; this.lastKnown = { x: this.pos.x, z: this.pos.z, layer: this.layer }; break; }
          this.lastKnown = this.invTarget || { x: this.pos.x, z: this.pos.z, layer: this.layer };
          this.searchLeft = 9; this.listenFor = 2.4; this.afterListen = ST.SEARCH; this.faceTo = null; this.setState(ST.LISTEN);
        } else if (this.t > 30) { this.setState(ST.PATROL); this.path = null; }
        break;
      }
      case ST.ALERT: {
        if (this.lastKnown) this.turnTo(yawTo(this.lastKnown.x - this.pos.x, this.lastKnown.z - this.pos.z), dt, 7);
        if (this.t > TUNE.alertTime) { this.setState(ST.CHASE); this.lostT = 0; this.repath = 0; }
        break;
      }
      case ST.CHASE: {
        speed = TUNE.speed.chase * (this.aggro > 1 ? 1.06 : 1);
        const tracking = this.sinceSeen < 1.2 || this.sinceHeard < 1.4;
        if (tracking) { this.lostT = 0; this.goTo(pl.x, pl.z, pl.layer); if (this.sinceSeen < 0.3 || this.distTo < 4) this.lastKnown = { x: pl.x, z: pl.z, layer: pl.layer }; }
        else {
          this.lostT += dt;
          if (this.lastKnown && (!this.goal || Math.hypot(this.goal.x - this.lastKnown.x, this.goal.z - this.lastKnown.z) > 1)) this.goTo(this.lastKnown.x, this.lastKnown.z, this.lastKnown.layer, true);
          if (this.arrived() && this.lostT > TUNE.lostAfter) { this.searchLeft = TUNE.searchTime; this.awareness = 0.5; this.setState(ST.SEARCH); this.emit('lost'); this.path = null; break; }
          if (this.lostT > 14) { this.searchLeft = TUNE.searchTime; this.setState(ST.SEARCH); this.emit('lost'); this.path = null; break; }
        }
        if (this.distTo < TUNE.attackRange && this.seesPlayer) { this.hitDone = false; this.setState(ST.ATTACK); this.emit('attack'); }
        break;
      }
      case ST.ATTACK: {
        this.turnTo(yawTo(pl.x - this.pos.x, pl.z - this.pos.z), dt, 8);
        if (!this.hitDone && this.t > TUNE.attackWindup) {
          this.hitDone = true;
          if (this.distTo < TUNE.hitRange && pl.layer === this.layer) this.emit('hit', { damage: TUNE.damage, fx: pl.x - this.pos.x, fz: pl.z - this.pos.z });
        }
        if (this.t > TUNE.attackWindup + 0.35) { this.recoverFor = TUNE.recoverTime; this.thenSearch = false; this.setState(ST.RECOVER); }
        break;
      }
      case ST.RECOVER: {
        if (this.t > this.recoverFor) {
          if (this.thenSearch) { this.searchLeft = 8; this.setState(ST.SEARCH); } else { this.sinceSeen = 0.5; this.setState(ST.CHASE); this.lostT = 0; this.repath = 0; }
        }
        break;
      }
      case ST.SEARCH: {
        speed = TUNE.speed.search; this.searchLeft -= dt; this.headYaw = Math.sin(this.t * 2.1) * 0.5;
        if (this.searchLeft <= 0) { this.headYaw = 0; this.setState(ST.PATROL); this.path = null; this.emit('calm'); break; }
        if (this.arrived()) {
          const c = this.lastKnown || this.pos, p = this.env.nav.randomNear(c.layer === undefined ? this.layer : c.layer, c.x, c.z, 3, 11, this.env.rnd);
          if (p) this.goTo(p.x, p.z, p.layer, true);
        }
        break;
      }
      case ST.BASH: {
        if (this.bashDoor) this.turnTo(yawTo(this.bashDoor.cx - this.pos.x, this.bashDoor.cz - this.pos.z), dt, 6);
        if (Math.floor(this.t / 0.7) !== Math.floor((this.t - dt) / 0.7)) this.emit('bash', this.bashDoor);
        if (this.t > TUNE.bashTime || (this.bashDoor && this.bashDoor.open)) { if (this.bashDoor && !this.bashDoor.open) this.emit('doorBroken', this.bashDoor); this.bashDoor = null; this.setState(this.prevState || ST.SEARCH); }
        break;
      }
      case ST.SCRIPTED: {
        speed = TUNE.speed.scripted;
        if (this.arrived()) { const cb = this.scriptDone; this.scriptDone = null; this.setState(ST.DORMANT); if (cb) cb(); return; }
        break;
      }
    }
    this.move(dt, speed);
  }

  turnTo(yaw, dt, rate) { const d = angleDiff(this.yaw, yaw), m = rate * dt; this.yaw += clamp(d, -m, m); }

  move(dt, speed) {
    this.moveSpeed += (speed - this.moveSpeed) * Math.min(1, dt * 4);
    if (speed <= 0 || this.arrived()) { this.speed = 0; this.moveSpeed *= 0.8; return; }
    const wp = this.path[this.pi], prev = this.path[this.pi - 1];
    // closed door in the way?
    if (this.state !== ST.SCRIPTED) for (const d of this.env.doors) {
      if (d.open || d.layer !== this.layer) continue;
      const dd = Math.hypot(d.cx - this.pos.x, d.cz - this.pos.z); if (dd > 1.5) continue;
      if ((d.cx - this.pos.x) * (wp.x - this.pos.x) + (d.cz - this.pos.z) * (wp.z - this.pos.z) <= 0) continue;
      this.prevState = this.state; this.bashDoor = d; this.setState(ST.BASH); this.speed = 0; return;
    }
    const dx = wp.x - this.pos.x, dz = wp.z - this.pos.z, d = Math.hypot(dx, dz), step = this.moveSpeed * dt;
    if (prev && prev.layer !== wp.layer) { // stair link: interpolate height between the two ends
      const total = Math.hypot(wp.x - prev.x, wp.z - prev.z) || 1, f = clamp(1 - d / total, 0, 1);
      this.pos.y = this.env.groundY(prev.x, prev.z, prev.layer) + (this.env.groundY(wp.x, wp.z, wp.layer) - this.env.groundY(prev.x, prev.z, prev.layer)) * f;
      this.layer = f > 0.5 ? wp.layer : prev.layer; this.onLink = true;
    } else this.onLink = false;
    if (d <= Math.max(step, 0.25)) { this.pi++; if (!this.onLink) { /* keep going */ } }
    else { this.pos.x += (dx / d) * step; this.pos.z += (dz / d) * step; this.turnTo(yawTo(dx, dz), dt, this.state === ST.CHASE ? 7 : 3.5); }
    if (!this.onLink) { this.layer = wp.layer; this.pos.y += (this.env.groundY(this.pos.x, this.pos.z, this.layer) - this.pos.y) * Math.min(1, dt * 10); }
    this.speed = this.moveSpeed;
    this.stride += step; if (this.stride > 1.5) { this.stride = 0; this.emit('step', { run: this.state === ST.CHASE }); }
    // stuck watchdog
    this.stuck += dt;
    if (this.stuck > 1.5) { const m = Math.hypot(this.pos.x - this.lastPos.x, this.pos.z - this.lastPos.z); this.lastPos = { x: this.pos.x, z: this.pos.z }; this.stuck = 0; if (m < 0.25 && this.goal) { const c = this.env.nav.nearest(this.layer, this.pos.x, this.pos.z, 4); if (c) { const p = this.env.nav.decode(this.env.nav.node(this.layer, c[0], c[1])); this.pos.x = p.x; this.pos.z = p.z; } this.goTo(this.goal.x, this.goal.z, this.goal.layer, true); } }
  }

  // scripted walk-on (used for the early sightings); ignores senses
  script(points, layer, done) { this.place(points[0].x, points[0].z, layer); this.path = points.map((p) => ({ x: p.x, z: p.z, layer })); this.pi = 1; this.scriptDone = done; this.setState(ST.SCRIPTED); }
  wake(x, z, layer = 0) { this.place(x, z, layer); this.awareness = 0; this.setState(ST.PATROL); }
  sleep() { this.setState(ST.DORMANT); this.path = null; }
}
