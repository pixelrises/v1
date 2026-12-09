// First-person character: movement with collision and steps, stamina, crouch, flashlight battery,
// footsteps per surface, noise emission, damage and hiding in lockers.
import { clamp, damp, lerp, mat4 } from '../core/math.js';

export const PLAYER = {
  radius: 0.32, standH: 1.75, crouchH: 1.12, eyeStand: 1.62, eyeCrouch: 1.0, step: 0.45,
  walk: 3.0, sprint: 5.6, crouch: 1.5, back: 0.75,
  staminaDrain: 17, staminaRegen: 13, exhaustedUntil: 30,
  batteryDrain: 100 / 300, // full battery lasts 5 minutes of light
};
// Footstep loudness = radius (m) at which the creature can hear it (before occlusion).
export const NOISE = { crouch: 2.5, walk: 8, sprint: 19, water: 1.6, land: 10 };

export class Player {
  constructor(world) {
    this.world = world; this.col = world.collision;
    this.pos = [0, 0, 0]; this.vel = [0, 0, 0]; this.yaw = 0; this.pitch = 0;
    this.health = 100; this.stamina = 100; this.battery = 100; this.exhausted = false;
    this.crouching = false; this.crouchT = 0; this.grounded = true; this.flashOn = false; this.hasFlashlight = false;
    this.bobT = 0; this.bobAmt = 0; this.stepDist = 0; this.surface = 'dirt';
    this.hidden = null; this.dead = false; this.damageFlash = 0; this.lastHurt = -99; this.sprinting = false; this.moving = false;
    this.lookLag = [0, 0]; this.landShake = 0; this.flicker = 1; this.fallStartY = 0;
    this.camWorld = mat4.create(); this.view = mat4.create(); this.eye = [0, 0, 0];
    this.events = []; // { type: 'step'|'land'|'flash'|'exhausted', surface, noise }
  }
  spawn(pos, yaw) {
    this.pos = [pos[0], pos[1], pos[2]]; this.yaw = yaw; this.pitch = 0; this.vel = [0, 0, 0];
    const g = this.col.groundAt(pos[0], pos[2], pos[1] + 1.0, 1.2, PLAYER.radius);
    if (isFinite(g.y)) this.pos[1] = g.y;
    this.grounded = true; this.hidden = null; this.dead = false; this.crouching = false; this.crouchT = 0;
  }
  get height() { return lerp(PLAYER.standH, PLAYER.crouchH, this.crouchT); }
  forward() { return [-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)]; }

  look(dx, dy, settings) {
    const s = 0.0022 * settings.sensitivity;
    this.yaw -= dx * s; this.pitch -= dy * s * (settings.invertY ? -1 : 1);
    this.pitch = clamp(this.pitch, -1.45, 1.45);
    if (this.hidden) { // limited look from inside a locker
      const d = ((this.yaw - this.hidden.ry + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      this.yaw = this.hidden.ry + clamp(d, -0.5, 0.5); this.pitch = clamp(this.pitch, -0.35, 0.3);
    }
    this.lookLag[0] = clamp(this.lookLag[0] + dx * 0.0004, -0.06, 0.06); this.lookLag[1] = clamp(this.lookLag[1] + dy * 0.0004, -0.06, 0.06);
  }

  update(dt, input, settings, mods = {}) {
    this.events.length = 0;
    this.damageFlash = Math.max(0, this.damageFlash - dt * 1.6);
    this.lookLag[0] = damp(this.lookLag[0], 0, 8, dt); this.lookLag[1] = damp(this.lookLag[1], 0, 8, dt);
    this._battery(dt);
    if (this.dead) { this._camera(dt, settings); return; }
    if (this.hidden) {
      this.moving = false; this.sprinting = false; this.stamina = Math.min(100, this.stamina + PLAYER.staminaRegen * dt);
      this._camera(dt, settings); return;
    }
    // crouch (hold or toggle)
    if (settings.crouchToggle) { if (input.hit('crouch')) this.wantCrouch = !this.wantCrouch; } else this.wantCrouch = input.held('crouch');
    let crouch = this.wantCrouch;
    if (!crouch && this.crouching) { // need headroom to stand
      const ceil = this.col.ceilingAt(this.pos[0], this.pos[2], this.pos[1], PLAYER.radius * 0.9);
      if (ceil < this.pos[1] + PLAYER.standH + 0.02) crouch = true;
    }
    this.crouching = crouch;
    this.crouchT = damp(this.crouchT, crouch ? 1 : 0, 12, dt);

    // wish direction
    let fx = 0, fz = 0;
    if (input.held('forward')) fz += 1; if (input.held('back')) fz -= 1;
    if (input.held('right')) fx += 1; if (input.held('left')) fx -= 1;
    const l = Math.hypot(fx, fz); if (l > 0) { fx /= l; fz /= l; }
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const wx = -sy * fz + cy * fx, wz = -cy * fz - sy * fx;
    const wantsSprint = input.held('sprint') && fz > 0.3 && !crouch && !this.exhausted && l > 0;
    this.sprinting = wantsSprint;
    let speed = crouch ? PLAYER.crouch : wantsSprint ? PLAYER.sprint : PLAYER.walk;
    if (fz < -0.3) speed *= PLAYER.back;
    if (this.health < 30) speed *= 0.88;
    speed *= mods.speedMul ?? 1;
    if (this.surface === 'water') speed *= 0.8;
    // stamina
    if (wantsSprint) { this.stamina -= PLAYER.staminaDrain * dt; if (this.stamina <= 0) { this.stamina = 0; this.exhausted = true; this.events.push({ type: 'exhausted' }); } }
    else { this.stamina = Math.min(100, this.stamina + PLAYER.staminaRegen * (this.moving ? 0.7 : 1) * dt); if (this.exhausted && this.stamina > PLAYER.exhaustedUntil) this.exhausted = false; }

    const accel = this.grounded ? 14 : 2.5;
    this.vel[0] = damp(this.vel[0], wx * speed * (l > 0 ? 1 : 0), accel, dt);
    this.vel[2] = damp(this.vel[2], wz * speed * (l > 0 ? 1 : 0), accel, dt);
    const hs = Math.hypot(this.vel[0], this.vel[2]);
    this.moving = hs > 0.4;

    // integrate in sub-steps to avoid tunnelling through thin walls
    const steps = Math.max(1, Math.ceil((hs * dt) / 0.15));
    const h = this.height; const filter = (c) => c.enabled;
    const p = { x: this.pos[0], y: this.pos[1], z: this.pos[2] };
    for (let i = 0; i < steps; i++) {
      p.x += this.vel[0] * dt / steps; p.z += this.vel[2] * dt / steps;
      this.col.resolveCircle(p, PLAYER.radius, h, PLAYER.step, filter);
    }
    // vertical: ground snap / gravity
    const g = this.col.groundAt(p.x, p.z, p.y, PLAYER.step, PLAYER.radius);
    const wasGrounded = this.grounded;
    if (this.grounded && g.y <= p.y + PLAYER.step && g.y >= p.y - 0.55) { // follow slopes and stairs down
      p.y = g.y; this.vel[1] = 0; this.surface = g.surface;
    } else {
      this.vel[1] -= 22 * dt; p.y += this.vel[1] * dt;
      if (p.y <= g.y) { p.y = g.y; this.surface = g.surface; this.grounded = true; this.vel[1] = 0; } else this.grounded = false;
    }
    if (!wasGrounded && this.grounded) {
      const fall = this.fallStartY - p.y;
      if (fall > 1.2) { this.events.push({ type: 'land', surface: this.surface, noise: NOISE.land }); this.landShake = Math.min(1, fall / 4); }
      if (fall > 4.5) this.hurt((fall - 4.5) * 18, null, 'fall');
    }
    if (this.grounded) this.fallStartY = p.y;
    // ceiling clamp (e.g. stairwells)
    const ceil = this.col.ceilingAt(p.x, p.z, p.y, PLAYER.radius * 0.7);
    if (p.y + h > ceil && this.vel[1] > 0) this.vel[1] = 0;
    this.pos[0] = p.x; this.pos[1] = p.y; this.pos[2] = p.z;

    // footsteps
    if (this.grounded && this.moving) {
      const stride = crouch ? 0.62 : wantsSprint ? 1.05 : 0.8;
      this.stepDist += hs * dt;
      if (this.stepDist > stride) {
        this.stepDist = 0;
        let noise = crouch ? NOISE.crouch : wantsSprint ? NOISE.sprint : NOISE.walk;
        if (this.surface === 'water') noise += crouch ? 1.5 : 4;
        if (this.surface === 'metal' || this.surface === 'grate') noise *= 1.25;
        noise *= mods.noiseMul ?? 1;
        this.events.push({ type: 'step', surface: this.surface, noise, speed: hs });
      }
    }
    this.bobT += hs * dt * (crouch ? 1.6 : 2.1);
    this.bobAmt = damp(this.bobAmt, this.grounded && this.moving ? Math.min(1, hs / PLAYER.sprint + 0.25) : 0, 8, dt);
    this.landShake = Math.max(0, this.landShake - dt * 3);
    if (this.pos[1] < -40) this.hurt(999, null, 'fall');
    this._camera(dt, settings);
  }

  _battery(dt) {
    if (!this.flashOn) { this.flicker = 1; return; }
    this.battery = Math.max(0, this.battery - PLAYER.batteryDrain * dt);
    if (this.battery <= 0) { this.flashOn = false; this.events.push({ type: 'flash', on: false, reason: 'empty' }); return; }
    // weak battery: unstable output with occasional dips
    const t = performance.now() / 1000;
    if (this.battery < 15) this.flicker = 0.55 + 0.45 * (Math.sin(t * 23) * Math.sin(t * 7.3) > -0.6 ? 1 : 0.2) * (0.7 + this.battery / 50);
    else this.flicker = 1;
  }
  toggleFlash() {
    if (!this.hasFlashlight) return false;
    if (!this.flashOn && this.battery <= 0) { this.events.push({ type: 'flash', on: false, reason: 'empty' }); return false; }
    this.flashOn = !this.flashOn; this.events.push({ type: 'flash', on: this.flashOn }); return true;
  }

  hurt(amount, from, kind = 'hit') {
    if (this.dead) return;
    this.health = Math.max(0, this.health - amount); this.damageFlash = 1; this.lastHurt = performance.now() / 1000;
    if (from) { const dx = this.pos[0] - from[0], dz = this.pos[2] - from[2]; const d = Math.hypot(dx, dz) || 1; this.vel[0] += dx / d * 4; this.vel[2] += dz / d * 4; }
    this.events.push({ type: 'hurt', amount, kind });
    if (this.health <= 0) { this.dead = true; this.flashOn = false; }
  }

  _camera(dt, settings) {
    const rm = settings.reduceMotion;
    const eyeH = this.hidden ? 1.55 : lerp(PLAYER.eyeStand, PLAYER.eyeCrouch, this.crouchT);
    const bobScale = rm ? 0 : 1;
    const bx = Math.cos(this.bobT) * 0.035 * this.bobAmt * bobScale, by = Math.abs(Math.sin(this.bobT)) * 0.05 * this.bobAmt * bobScale;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    let ex = this.pos[0] + cy * bx, ez = this.pos[2] - sy * bx, ey = this.pos[1] + eyeH + by - this.landShake * 0.12 * bobScale;
    if (this.hidden) { ex = this.hidden.pos[0]; ez = this.hidden.pos[2]; ey = this.hidden.pos[1] + 1.55; }
    if (this.dead) ey = this.pos[1] + 0.35;
    this.eye = [ex, ey, ez];
    const roll = (rm ? 0 : Math.cos(this.bobT) * 0.006 * this.bobAmt) + (this.dead ? 0.6 : 0);
    mat4.compose(this.camWorld, this.eye, this.pitch, this.yaw, roll);
    mat4.invert(this.view, this.camWorld);
  }

  serialize() { return { pos: this.pos.slice(), yaw: this.yaw, health: this.health, battery: this.battery }; }
}
