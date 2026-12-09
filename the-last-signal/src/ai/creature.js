// Creature AI: finite-state machine driven by perception (hearing with occlusion, cone vision with
// line of sight, proximity) plus a "director" that paces encounters with fuzzy hints, never the
// player's exact position. Rules are readable and exploitable by the player:
//  - it hears footsteps (sprint >> walk >> crouch), doors, machines and thrown glass;
//  - it sees ~11 m in the dark, ~24 m if your flashlight is on, half that if you crouch;
//  - it cannot open locked doors, it loses you if you break line of sight and stay quiet;
//  - lockers hide you unless it watched you get in; a bottle hit staggers it.
import { clamp, angleDiff, dist, lerp } from '../core/math.js';
import { inRect, COMPOUND, TRAIL, PLATEAU, UG, SPOTS } from '../world/layout.js';

export const STATES = ['dormant', 'scripted', 'patrol', 'listen', 'investigate', 'alert', 'chase', 'search', 'attack', 'retreat', 'stunned', 'return'];

const SPEED = { patrol: 1.5, investigate: 2.3, search: 1.7, retreat: 2.6, return: 1.9, scripted: 2.4 };
const VISION = { dark: 11, flash: 24, lit: 18, fovCos: 0.42, near: 2.0 };

export function regionOf(p) {
  if (p[1] < -3) return 'underground';
  if (inRect(COMPOUND, p[0], p[2], 2)) return 'compound';
  if (p[0] > 50 && p[2] < -95) return 'ridge';
  return 'forest';
}

export function patrolPoints() {
  const ug = UG.floorY;
  return {
    compound: [[-30, 0, -50], [-8, 0, -60], [-22, 0, -78], [28, 0, -56], [-30, 0, -94], [2, 0, -46], [34, 0, -76], [10, 0, -76], [33, 0, -102], [-12, 0, -102], [15, 0.12, -93.5], [9, 0.12, -104], [16, 0.12, -98.5], [6, 0.12, -93], [24, 0.12, -93], [20, 0.12, -106]],
    underground: [[21, ug, -125], [21, ug, -142], [10, ug, -142], [-8, ug, -141], [-12, ug, -136], [28, ug, -142], [40, ug, -141], [36, ug, -146], [21, ug, -166], [16, ug, -164], [21, ug, -153], [52, ug, -138]],
    ridge: [...TRAIL.map(([x, z, y]) => [x, y, z]), [PLATEAU.x + 10, PLATEAU.h, PLATEAU.z + 4], [PLATEAU.x - 10, PLATEAU.h, PLATEAU.z - 3], [PLATEAU.x + 3, PLATEAU.h, PLATEAU.z - 11]],
    forest: [[0, 0, -20], [-2, 0, 10], [5, 0, 45], [-48, 0, 38], [62, 0, 8], [15, 0, 80], [-20, 0, -10], [30, 0, -20]],
  };
}

export class Creature {
  constructor(world, nav, difficulty) {
    this.world = world; this.nav = nav; this.col = world.collision; this.diff = difficulty;
    this.points = patrolPoints();
    for (const k in this.points) this.points[k] = this.points[k].map((p) => { const w = nav.nearestWalkable(p[0], p[2], 6, p[1]); return w ? [w[0], w[1], w[2]] : p; });
    this.pos = [0, -500, 0]; this.yaw = 0; this.speed = 0; this.vy = 0;
    this.state = 'dormant'; this.stateT = 0; this.path = null; this.pathI = 0; this.target = null; this.repathT = 0;
    this.awareness = 0; this.lastKnown = null; this.lastSeenT = -99; this.seesPlayer = false; this.memory = 0;
    this.attackT = 0; this.attackHit = false; this.screechT = 0; this.flinchT = 0; this.cooldown = 0;
    this.stuckT = 0; this.stuckRef = [0, 0, 0]; this.stuckCount = 0;
    this.events = []; this.clickT = 2; this.stepD = 0; this.visible = false;
    this.mode = 'normal'; // 'normal' | 'frenzy'
    this.menace = 0; this.calmUntil = 0; this.lastHint = 0; this.time = 0; this.region = 'forest';
    this.sawHide = false; this.script = null; this.debug = {};
  }
  get active() { return this.state !== 'dormant'; }

  setState(s, info = '') {
    if (this.state === s) return;
    this.state = s; this.stateT = 0; this.path = null; this.debug.lastChange = `${s}${info ? ' ' + info : ''}`;
    if (s === 'chase') { this.screechT = this.prevChaseEnd && this.time - this.prevChaseEnd < 6 ? 0 : 1.1; this.events.push({ type: this.screechT > 0 ? 'screech' : 'growl' }); }
    if (s === 'alert') this.events.push({ type: 'alertClick' });
    if (s === 'listen') this.events.push({ type: 'listen' });
  }
  placeAt(p, yaw = 0) { this.pos = [p[0], p[1], p[2]]; this.yaw = yaw; this.path = null; this.vy = 0; }
  spawn(p, state = 'patrol') { this.placeAt(p); this.awareness = 0; this.lastKnown = null; this.setState(state); this.visible = true; }
  despawn() { this.state = 'dormant'; this.visible = false; this.pos = [0, -500, 0]; this.path = null; }

  // ---------- Perception ----------
  hear(noise, player) {
    if (!this.active || this.state === 'scripted' || this.state === 'stunned') return;
    const d = dist(this.pos, noise.pos);
    let r = noise.radius * this.diff.hearing * (this.state === 'listen' ? 1.6 : 1) * (this.mode === 'frenzy' ? 1.4 : 1);
    const ears = [this.pos[0], this.pos[1] + 2.2, this.pos[2]];
    if (d > r) return;
    if (!this.col.lineOfSight(ears, [noise.pos[0], noise.pos[1] + 0.3, noise.pos[2]])) r *= 0.6; // walls muffle
    if (Math.abs(noise.pos[1] - this.pos[1]) > 4) r *= 0.45; // floors muffle a lot more
    if (d > r) return;
    const strength = 1 - d / r;
    // Imprecise localisation: error grows with distance and softness
    const err = (1 - strength) * Math.min(6, d * 0.25);
    const a = Math.random() * Math.PI * 2;
    const guess = [noise.pos[0] + Math.cos(a) * err, noise.pos[1], noise.pos[2] + Math.sin(a) * err];
    this.debug.lastHeard = `${noise.kind} d=${d.toFixed(1)} r=${r.toFixed(1)}`;
    if (this.state === 'chase') { if (noise.fromPlayer && strength > 0.3) { this.lastKnown = guess; this.memory = Math.max(this.memory, 1.2); } return; }
    if (this.state === 'attack' || this.state === 'retreat') return;
    if (strength > 0.65 && noise.fromPlayer && d < 8) { this.lastKnown = noise.pos.slice(); this.setState('chase', 'heard close'); this.memory = 2; return; }
    if (noise.lure || strength > 0.25 || ['patrol', 'listen', 'return', 'search'].includes(this.state)) {
      this.lastKnown = guess; this.investigateKind = noise.kind;
      if (this.state === 'investigate' || this.state === 'search') { this.target = guess; this.path = null; this.stateT = 0; if (this.state === 'search') this.setState('investigate', noise.kind); }
      else { this.setState('alert', noise.kind); this.alertNext = 'investigate'; }
    }
  }

  _see(player, game, dt) {
    this.seesPlayer = false;
    if (player.dead) return;
    const eyeP = player.eye;
    const head = [this.pos[0], this.pos[1] + 2.25, this.pos[2]];
    const dx = eyeP[0] - head[0], dz = eyeP[2] - head[2], dy = eyeP[1] - head[1];
    const d = Math.hypot(dx, dy, dz);
    if (player.hidden) { // in a locker: invisible unless it watched you get in
      if (this.sawHide && d < 6 && (this.state === 'chase' || this.state === 'search')) { this.seesPlayer = true; this.lastKnown = player.hidden.pos.slice(); }
      return;
    }
    let range = VISION.dark;
    if (player.flashOn) {
      // the beam itself is visible: brighter range, especially if pointed toward it
      const f = player.forward(); const toC = [-dx / d, -dy / d, -dz / d];
      const facing = f[0] * toC[0] + f[1] * toC[1] + f[2] * toC[2];
      range = lerp(VISION.lit, VISION.flash, clamp(facing, 0, 1));
    }
    if (game.playerLit) range = Math.max(range, VISION.lit);
    if (player.crouching) range *= 0.55;
    if (player.sprinting) range *= 1.15;
    range *= this.diff.sight * (this.mode === 'frenzy' ? 1.25 : 1);
    if (d > range) return;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const cosA = (dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1);
    if (d > VISION.near && cosA < VISION.fovCos) return;
    if (!this.col.lineOfSight(head, eyeP) && !this.col.lineOfSight(head, [player.pos[0], player.pos[1] + 0.9, player.pos[2]])) return;
    this.seesPlayer = true;
    // awareness fills faster up close and in the centre of view
    const rate = (d < VISION.near ? 6 : 0.6 + 2.6 * (1 - d / range)) * (0.6 + 0.4 * Math.max(0, cosA)) * (this.state === 'search' || this.state === 'investigate' ? 1.6 : 1);
    this.awareness = Math.min(1.2, this.awareness + rate * dt * 1.8);
    this.lastKnown = [player.pos[0], player.pos[1], player.pos[2]];
    this.lastSeenT = this.time;
  }

  // ---------- Movement ----------
  _goTo(target, speed, dt, stopDist = 0.6) {
    this.target = target;
    this.repathT -= dt;
    if (!this.path || this.repathT <= 0) {
      this.path = this.nav.findPath(this.pos, target, 40000) || null; this.pathI = 1; this.repathT = this.state === 'chase' ? 0.35 : 2.5;
      if (!this.path) { this.speed = 0; return 'nopath'; }
    }
    // skip reached waypoints
    while (this.path && this.pathI < this.path.length) {
      const w = this.path[this.pathI];
      if (Math.hypot(w[0] - this.pos[0], w[2] - this.pos[2]) < 0.45) this.pathI++; else break;
    }
    const last = this.path[this.path.length - 1];
    const dEnd = Math.hypot(last[0] - this.pos[0], last[2] - this.pos[2]);
    if (this.pathI >= this.path.length || dEnd < stopDist) { this.speed = lerp(this.speed, 0, 1 - Math.exp(-10 * dt)); return this.path.partial ? 'partial' : 'arrived'; }
    const w = this.path[this.pathI];
    const dx = w[0] - this.pos[0], dz = w[2] - this.pos[2]; const d = Math.hypot(dx, dz) || 1;
    const want = Math.atan2(dx, dz);
    const turn = angleDiff(this.yaw, want);
    const maxTurn = (this.state === 'chase' ? 7 : 3.2) * dt;
    this.yaw += clamp(turn, -maxTurn, maxTurn);
    const slow = Math.abs(turn) > 1.2 ? 0.35 : 1;
    this.speed = lerp(this.speed, speed * slow, 1 - Math.exp(-6 * dt));
    const step = Math.min(d, this.speed * dt);
    this.pos[0] += dx / d * step; this.pos[2] += dz / d * step;
    // doors in the way: unlocked ones are thrown open, locked ones stop it
    this._doors();
    // floor height from the nav grid (smooth)
    const h = this.nav.heightAt(this.pos[0], this.pos[2]);
    if (h > -500) this.pos[1] = Math.abs(h - this.pos[1]) > 1.5 ? h : lerp(this.pos[1], h, 1 - Math.exp(-14 * dt));
    this.stepD += step;
    if (this.stepD > lerp(0.75, 1.3, clamp((this.speed - 2) / 3, 0, 1))) { this.stepD = 0; this.events.push({ type: 'step', speed: this.speed }); }
    return 'moving';
  }
  _doors() {
    const doors = this.game?.doors; if (!doors) return;
    for (const d of doors.list) {
      if (d.open || d.locked) continue;
      const c = doors.center(d);
      if (Math.hypot(c[0] - this.pos[0], c[2] - this.pos[2]) < 1.6 && Math.abs(c[1] - 1.1 - this.pos[1]) < 2) {
        doors.setOpen(d, true); d.speed = 9; this.events.push({ type: 'doorBang', pos: c });
      }
    }
  }
  _stuck(dt) {
    if (this.speed < 0.3 && !['listen', 'alert', 'attack', 'stunned'].includes(this.state)) this.stuckT += dt * 0.5;
    this.stuckT += dt;
    if (this.stuckT > 2.5) {
      const moved = Math.hypot(this.pos[0] - this.stuckRef[0], this.pos[2] - this.stuckRef[2]);
      if (moved < 0.4 && this.target && !['listen', 'alert', 'attack', 'stunned', 'dormant', 'scripted'].includes(this.state)) {
        this.stuckCount++; this.path = null; this.debug.stuck = this.stuckCount;
        if (this.stuckCount >= 3) { // last resort: snap to nearest walkable cell
          const w = this.nav.nearestWalkable(this.pos[0], this.pos[2], 4, this.pos[1]);
          if (w) this.pos = [w[0], w[1], w[2]];
          this.stuckCount = 0;
          if (this.state === 'investigate' || this.state === 'return') this.setState('search', 'unstuck');
        }
      } else this.stuckCount = 0;
      this.stuckT = 0; this.stuckRef = this.pos.slice();
    }
  }

  // ---------- Director: pacing without omniscience ----------
  _director(player, dt) {
    const d = dist(this.pos, player.pos);
    // menace rises when it is close or hunting, falls slowly otherwise
    const near = clamp(1 - d / 25, 0, 1);
    this.menace = clamp(this.menace + (near * 0.25 + (this.state === 'chase' ? 0.35 : 0) - 0.06) * dt, 0, 1);
    if (this.menace > 0.92 && this.state !== 'chase' && this.time > this.calmUntil) { this.calmUntil = this.time + 35; this.debug.director = 'breather'; }
  }
  _patrolTarget(player) {
    const pr = regionOf(player.pos);
    const pts = this.points[this.region] || this.points.compound;
    const calm = this.time < this.calmUntil;
    // Hint: during tension phases bias toward points near (not at) the player's area
    const scored = pts.map((p) => {
      const dp = dist(p, player.pos), ds = dist(p, this.pos);
      let s = Math.random() * 10 + (ds < 4 ? 100 : 0);
      if (this.region === pr) s += calm ? (dp < 25 ? 40 : 0) : Math.abs(dp - 14) * 0.9;
      return [s, p];
    }).sort((a, b) => a[0] - b[0]);
    return scored[0][1];
  }

  // Move between regions "through the cable tunnels": only while unseen and far away.
  relocate(player, region, force = false) {
    const pts = this.points[region]; if (!pts) return false;
    if (!force && (this.visible && this.seesPlayer)) return false;
    const cands = pts.filter((p) => dist(p, player.pos) > 24 && !this.col.lineOfSight([p[0], p[1] + 2, p[2]], player.eye));
    if (!cands.length) return false;
    cands.sort((a, b) => dist(a, player.pos) - dist(b, player.pos));
    const p = cands[Math.min(cands.length - 1, Math.floor(Math.random() * Math.min(3, cands.length)))];
    this.placeAt(p, Math.random() * 6.28); this.region = region; this.visible = true;
    this.setState('patrol', 'relocated'); this.debug.director = 'relocate ' + region;
    return true;
  }

  // ---------- Update ----------
  update(dt, player, game) {
    this.time += dt; this.game = game;
    this.events.length = 0;
    this.stateT += dt;
    this.attackT = Math.max(0, this.attackT - dt); this.screechT = Math.max(0, this.screechT - dt); this.flinchT = Math.max(0, this.flinchT - dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.state === 'dormant') return;
    if (this.state === 'scripted') { this._scripted(dt, player); return; }
    this.region = regionOf(this.pos);
    this._see(player, game, dt);
    if (!this.seesPlayer) this.awareness = Math.max(0, this.awareness - dt * (this.state === 'chase' ? 0.25 : 0.35));
    this._director(player, dt);
    const dP = dist(this.pos, player.pos);
    // echolocation clicks: the player's main warning
    this.clickT -= dt;
    if (this.clickT <= 0) { this.events.push({ type: 'click', burst: this.state === 'chase' || this.state === 'alert' ? 5 : this.state === 'investigate' || this.state === 'search' ? 3 : 2 }); this.clickT = this.state === 'chase' ? 0.9 + Math.random() * 0.6 : this.state === 'patrol' ? 3.5 + Math.random() * 3 : 1.8 + Math.random() * 1.5; }

    // detection thresholds (except during attack/retreat/stun)
    if (!['chase', 'attack', 'retreat', 'stunned'].includes(this.state)) {
      if (this.awareness >= 1) { this.setState('chase', 'seen'); this.memory = 2.5; }
      else if (this.seesPlayer && this.awareness > 0.35 && !['alert', 'investigate'].includes(this.state)) { this.setState('alert', 'glimpse'); this.alertNext = 'investigate'; }
    }

    switch (this.state) {
      case 'patrol': {
        if (!this.target || this.stateT > 40) { this.target = this._patrolTarget(player); this.path = null; this.stateT = 0; }
        const r = this._goTo(this.target, SPEED.patrol, dt, 1.2);
        if (r !== 'moving') { this.setState(Math.random() < 0.6 ? 'listen' : 'patrol'); this.target = null; }
        break;
      }
      case 'listen':
        this.speed = lerp(this.speed, 0, 1 - Math.exp(-8 * dt));
        this.yaw += Math.sin(this.time * 0.6) * dt * 0.4;
        if (this.stateT > 2.5 + Math.random() * 0.02) { this.setState(this.lastKnown && this.investigateKind ? 'investigate' : 'patrol'); }
        break;
      case 'alert': {
        // stop, turn toward the stimulus, decide
        this.speed = lerp(this.speed, 0, 1 - Math.exp(-10 * dt));
        if (this.lastKnown) { const want = Math.atan2(this.lastKnown[0] - this.pos[0], this.lastKnown[2] - this.pos[2]); this.yaw += clamp(angleDiff(this.yaw, want), -4 * dt, 4 * dt); }
        if (this.stateT > 0.9) this.setState(this.alertNext || 'investigate');
        break;
      }
      case 'investigate': {
        if (!this.lastKnown) { this.setState('search'); break; }
        const r = this._goTo(this.lastKnown, SPEED.investigate, dt, 1.0);
        if (r !== 'moving' || this.stateT > 30) { this.searchCenter = this.lastKnown.slice(); this.setState('search', r); }
        break;
      }
      case 'chase': {
        if (this.seesPlayer) this.memory = 2.5; else this.memory -= dt;
        // short tracking memory after line of sight breaks (it "feels" you for a moment)
        if (this.memory > 0 && !player.hidden) this.lastKnown = [player.pos[0], player.pos[1], player.pos[2]];
        if (!this.lastKnown) { this.setState('search'); break; }
        const sp = this.diff.chaseSpeed * (this.mode === 'frenzy' ? 1.06 : 1) * (this.screechT > 0 ? 0.0 : 1);
        if (this.screechT > 0) { this.speed = lerp(this.speed, 0, 1 - Math.exp(-10 * dt)); const want = Math.atan2(player.pos[0] - this.pos[0], player.pos[2] - this.pos[2]); this.yaw += clamp(angleDiff(this.yaw, want), -5 * dt, 5 * dt); break; }
        const r = this._goTo(this.lastKnown, sp, dt, 0.8);
        if (dP < 1.7 && this.seesPlayer && this.cooldown <= 0 && Math.abs(player.pos[1] - this.pos[1]) < 1.5) { this.setState('attack'); this.attackT = 0.95; this.attackHit = false; this.events.push({ type: 'attackWindup' }); break; }
        if (player.hidden && this.sawHide && dist(this.pos, player.hidden.pos) < 1.8 && this.cooldown <= 0) { this.setState('attack', 'locker'); this.attackT = 0.95; this.attackHit = false; this.events.push({ type: 'attackWindup' }); break; }
        if (this.memory <= 0 && (r !== 'moving' || !this.seesPlayer)) { this.searchCenter = this.lastKnown.slice(); this.prevChaseEnd = this.time; this.setState('search', 'lost'); this.events.push({ type: 'lost' }); }
        if (r === 'nopath' || r === 'partial') { this.searchCenter = this.lastKnown.slice(); this.prevChaseEnd = this.time; this.setState('search', 'unreachable'); }
        break;
      }
      case 'attack': {
        this.speed = lerp(this.speed, 0, 1 - Math.exp(-8 * dt));
        const tgt = player.hidden ? player.hidden.pos : player.pos;
        const want = Math.atan2(tgt[0] - this.pos[0], tgt[2] - this.pos[2]); this.yaw += clamp(angleDiff(this.yaw, want), -6 * dt, 6 * dt);
        if (!this.attackHit && this.attackT < 0.45) {
          this.attackHit = true;
          const dd = Math.hypot(tgt[0] - this.pos[0], tgt[2] - this.pos[2]);
          if (dd < 2.3) this.events.push({ type: 'hit', damage: this.diff.damage, pullOut: !!player.hidden });
          else this.events.push({ type: 'miss' });
        }
        if (this.attackT <= 0) { this.cooldown = this.mode === 'frenzy' ? 2.5 : 4; this.sawHide = false; this.setState('retreat'); }
        break;
      }
      case 'retreat': {
        // back off after a strike so the player can escape (no stun-lock deaths)
        if (!this.target || this.stateT < 0.05) {
          const a = this.yaw + Math.PI + (Math.random() - 0.5);
          const p = this.nav.randomPointNear(this.pos[0] + Math.sin(a) * 9, this.pos[2] + Math.cos(a) * 9, 4, Math.random, this.pos[1]);
          this.target = p || this.pos.slice(); this.path = null;
        }
        const r = this._goTo(this.target, SPEED.retreat, dt, 1);
        if (r !== 'moving' || this.stateT > (this.mode === 'frenzy' ? 2.5 : 4.5)) { this.searchCenter = player.pos.slice(); this.setState('search', 'after attack'); }
        break;
      }
      case 'stunned':
        this.speed = lerp(this.speed, 0, 1 - Math.exp(-12 * dt));
        if (this.stateT > 2.6) { this.searchCenter = this.lastKnown || this.pos.slice(); this.awareness = 0.6; this.setState('search', 'recovered'); }
        break;
      case 'search': {
        const c = this.searchCenter || this.lastKnown || this.pos;
        if (!this.target || this.stateT % 6 < dt) {
          const p = this.nav.randomPointNear(c[0], c[2], 7, Math.random, c[1]);
          this.target = p || c; this.path = null;
        }
        const r = this._goTo(this.target, SPEED.search, dt, 0.8);
        if (r !== 'moving' && Math.random() < dt * 0.8) { this.setState('listen'); this.investigateKind = null; this.lastKnown = null; this.searchLeft = (this.searchLeft || 0) + 1; break; }
        if (this.stateT > 16) { this.setState('return'); this.lastKnown = null; }
        break;
      }
      case 'return': {
        if (!this.target) this.target = this._patrolTarget(player);
        const r = this._goTo(this.target, SPEED.return, dt, 1.2);
        if (r !== 'moving') this.setState('patrol');
        break;
      }
      default: break;
    }
    this._stuck(dt);
    this.debug.state = this.state; this.debug.aw = +this.awareness.toFixed(2); this.debug.menace = +this.menace.toFixed(2);
  }

  // Player watched entering a locker?
  noticeHide(player) { this.sawHide = this.active && this.seesPlayer && dist(this.pos, player.pos) < 9; }
  // Bottle impact
  stun() { if (!this.active || this.state === 'scripted') return; this.flinchT = 0.8; this.events.push({ type: 'pain' }); this.setState('stunned'); this.cooldown = 3; }

  // Scripted road crossing: it walks across the road ahead and melts into the trees.
  startScript(points) { this.script = { pts: points, i: 0 }; this.placeAt(points[0]); this.visible = true; this.state = 'scripted'; this.stateT = 0; this.path = null; }
  _scripted(dt, player) {
    const s = this.script; if (!s) { this.despawn(); return; }
    const w = s.pts[Math.min(s.i + 1, s.pts.length - 1)];
    const dx = w[0] - this.pos[0], dz = w[2] - this.pos[2], d = Math.hypot(dx, dz);
    const dP = dist(this.pos, player.pos);
    if (dP < 14 && !s.fled) { s.fled = true; this.screechT = 1.0; this.events.push({ type: 'screech' }); }
    const sp = s.fled ? (this.screechT > 0 ? 0 : 5.5) : SPEED.scripted;
    this.yaw += clamp(angleDiff(this.yaw, Math.atan2(dx, dz)), -3 * dt, 3 * dt);
    this.speed = lerp(this.speed, sp, 1 - Math.exp(-5 * dt));
    if (d > 0.3) { const st = Math.min(d, this.speed * dt); this.pos[0] += dx / d * st; this.pos[2] += dz / d * st; }
    else if (s.i < s.pts.length - 2) s.i++;
    else { this.despawn(); this.events.push({ type: 'scriptDone' }); return; }
    this.pos[1] = this.world.terrain.heightAt(this.pos[0], this.pos[2]);
    this.stepD += this.speed * dt; if (this.stepD > 1.1) { this.stepD = 0; this.events.push({ type: 'step', speed: this.speed }); }
    this.clickT -= dt; if (this.clickT <= 0) { this.events.push({ type: 'click', burst: 3 }); this.clickT = 2.2; }
    if (this.stateT > 30) { this.despawn(); this.events.push({ type: "scriptDone" }); }
  }
  animState() { return { speed: this.speed, state: this.state, attackT: this.attackT > 0.35 ? this.attackT : 0, screechT: this.screechT, flinchT: this.flinchT || (this.state === 'stunned' && this.stateT < 1.6 ? 0.5 : 0), lookYaw: 0, lookPitch: 0 }; }
  serialize() { return { state: this.state === 'dormant' ? 'dormant' : 'patrol', region: this.region }; }
}
export { SPOTS };
