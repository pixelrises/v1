// First-person controller: acceleration-based movement, sprint/crouch/stamina, flashlight + battery,
// footstep cadence, noise emission and camera feel (bob, sway, sprint FOV, flashlight lag, hit shake).
import { clamp, damp, lerp } from '../core/math.js';
import { isUnder } from '../world/layout.js';

export const PL = { walk: 2.9, sprint: 5.6, crouch: 1.4, radius: 0.34, eye: 1.62, eyeCrouch: 0.95, height: 1.75, heightCrouch: 1.1, batteryLife: 280 };
const NOISE = { crouch: 2.2, walk: 8, sprint: 21 };
const SURF = { dirt: 0.85, gravel: 1.25, asphalt: 1.0, concrete: 1.0, lino: 0.9, metal: 1.55, water: 1.9 };

export class Player {
  constructor(coll) {
    this.coll = coll; this.pos = { x: 0, y: 0, z: 0 }; this.vx = 0; this.vz = 0; this.vy = 0; this.yaw = 0; this.pitch = 0;
    this.crouched = false; this.crouchT = 0; this.sprinting = false; this.stamina = 100; this.exhausted = false; this.regenDelay = 0;
    this.health = 100; this.battery = 100; this.light = true; this.lightDir = [0, 0, -1]; this.flick = 1;
    this.bob = 0; this.stepAcc = 0; this.surface = 'dirt'; this.grounded = true; this.shake = 0; this.kick = 0; this.fovKick = 0; this.roll = 0;
    this.loudness = 0; this.speed = 0; this.frozen = false; this.onStep = null; this.breath = 0; this.dmgFx = 0; this.time = 0;
  }
  get layer() { return isUnder(this.pos.x, this.pos.y, this.pos.z) ? 1 : 0; }
  get eyeY() { return this.pos.y + lerp(PL.eye, PL.eyeCrouch, this.crouchT); }
  teleport(x, y, z, yaw) { this.pos.x = x; this.pos.y = y; this.pos.z = z; if (yaw !== undefined) this.yaw = yaw; this.vx = this.vz = this.vy = 0; }

  look(dx, dy, s) {
    const k = 0.0022 * s.sensitivity;
    this.yaw -= dx * k; this.pitch = clamp(this.pitch - dy * k * (s.invertY ? -1 : 1), -1.45, 1.45);
  }

  update(dt, input, s) {
    this.time += dt;
    const [f, r] = this.frozen ? [0, 0] : input.axis();
    if (!this.frozen && input.pressed('KeyC')) this.crouched = !this.crouched;
    const moving = f !== 0 || r !== 0;
    const wantSprint = !this.frozen && (input.held('ShiftLeft') || input.held('ShiftRight')) && moving && f > 0 && !this.exhausted;
    if (wantSprint && this.crouched) this.crouched = false;
    this.sprinting = wantSprint && this.stamina > 0;
    this.crouchT = damp(this.crouchT, this.crouched ? 1 : 0, 10, dt);
    // stamina
    if (this.sprinting) { this.stamina = Math.max(0, this.stamina - 16 * dt); this.regenDelay = 1.1; if (this.stamina <= 0) this.exhausted = true; }
    else { this.regenDelay -= dt; if (this.regenDelay <= 0) this.stamina = Math.min(100, this.stamina + (moving ? 8 : 14) * dt); if (this.exhausted && this.stamina > 30) this.exhausted = false; }
    // desired velocity
    let sp = this.sprinting ? PL.sprint : this.crouched ? PL.crouch : PL.walk;
    if (this.surface === 'water') sp *= 0.68; if (this.health < 35) sp *= 0.92;
    const l = Math.hypot(f, r) || 1, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const wx = ((-sy * f + cy * r) / l) * sp * (moving ? 1 : 0), wz = ((-cy * f - sy * r) / l) * sp * (moving ? 1 : 0);
    const acc = moving ? 11 : 9;
    this.vx = damp(this.vx, wx, acc, dt); this.vz = damp(this.vz, wz, acc, dt);
    // integrate with sub-steps + collision
    const dist = Math.hypot(this.vx, this.vz) * dt, n = Math.max(1, Math.ceil(dist / 0.15)), h = this.crouched ? PL.heightCrouch : PL.height;
    const ox = this.pos.x, oz = this.pos.z;
    for (let i = 0; i < n; i++) { this.pos.x += (this.vx * dt) / n; this.pos.z += (this.vz * dt) / n; this.coll.resolve(this.pos, PL.radius, h); }
    const moved = Math.hypot(this.pos.x - ox, this.pos.z - oz); this.speed = moved / Math.max(dt, 1e-4);
    // ground
    const g = this.coll.groundAt(this.pos.x, this.pos.z, this.pos.y);
    if (this.pos.y <= g.y + 0.02 || (this.grounded && this.pos.y - g.y < 0.45)) { this.pos.y = g.y; this.vy = 0; this.grounded = true; this.surface = g.surface; }
    else { this.vy -= 18 * dt; this.pos.y += this.vy * dt; this.grounded = false; if (this.pos.y < g.y) { this.pos.y = g.y; this.vy = 0; this.grounded = true; } }
    // footsteps + noise
    this.loudness = Math.max(0, this.loudness - dt * 14);
    if (this.grounded && this.speed > 0.4) {
      const stride = this.sprinting ? 1.15 : this.crouched ? 0.62 : 0.8;
      this.stepAcc += moved; this.bob += (moved / stride) * Math.PI;
      if (this.stepAcc >= stride) {
        this.stepAcc = 0;
        const base = this.sprinting ? NOISE.sprint : this.crouched ? NOISE.crouch : NOISE.walk, rad = base * (SURF[this.surface] || 1);
        this.loudness = Math.max(this.loudness, rad);
        if (this.onStep) this.onStep(this.surface, rad, this.sprinting ? 1 : this.crouched ? 0.3 : 0.6);
      }
    } else this.stepAcc = Math.min(this.stepAcc, 0.4);
    // flashlight
    if (!this.frozen && input.pressed('KeyF')) { this.light = !this.light; this.toggled = true; }
    if (this.light && this.battery > 0) { this.battery = Math.max(0, this.battery - (100 / PL.batteryLife) * dt); if (this.battery <= 0) this.died = true; }
    const low = this.battery < 18;
    this.flick = low ? (Math.sin(this.time * 31) * Math.sin(this.time * 7.3) > 0.55 ? 0.25 : 0.7 + 0.3 * (this.battery / 18)) : 1;
    // camera feel
    const rm = s.reduceMotion;
    this.fovKick = damp(this.fovKick, this.sprinting && !rm ? 7 : 0, 5, dt);
    this.roll = damp(this.roll, rm ? 0 : -r * 0.012 * (moving ? 1 : 0), 6, dt);
    this.shake = Math.max(0, this.shake - dt * 2.2); this.kick = damp(this.kick, 0, 7, dt); this.dmgFx = Math.max(0, this.dmgFx - dt * 0.7);
    this.breath += dt * (this.exhausted || this.stamina < 35 ? 5.5 : 1.3);
    const fx = -Math.sin(this.yaw) * Math.cos(this.pitch), fy = Math.sin(this.pitch), fz = -Math.cos(this.yaw) * Math.cos(this.pitch);
    const k = rm ? 1 : 1 - Math.exp(-13 * dt);
    this.lightDir[0] += (fx - this.lightDir[0]) * k; this.lightDir[1] += (fy - this.lightDir[1]) * k; this.lightDir[2] += (fz - this.lightDir[2]) * k;
    const ll = Math.hypot(...this.lightDir) || 1; this.lightDir[0] /= ll; this.lightDir[1] /= ll; this.lightDir[2] /= ll;
  }

  damage(n, fx, fz) {
    this.health = Math.max(0, this.health - n); this.shake = 1; this.dmgFx = 1; this.kick = 0.25;
    const l = Math.hypot(fx, fz) || 1; this.vx += (fx / l) * 7; this.vz += (fz / l) * 7;
  }

  camera(s, out) {
    const rm = s.reduceMotion, amp = rm ? 0 : clamp(this.speed / PL.walk, 0, 1.6) * (this.crouched ? 0.6 : 1);
    const bobY = Math.sin(this.bob * 2) * 0.028 * amp, bobX = Math.cos(this.bob) * 0.02 * amp;
    const br = rm ? 0 : Math.sin(this.breath) * (this.stamina < 35 ? 0.012 : 0.004);
    const sh = rm ? this.shake * 0.15 : this.shake;
    const sx = (Math.sin(this.time * 61) + Math.sin(this.time * 37.7)) * 0.03 * sh, sy2 = (Math.sin(this.time * 53) + Math.cos(this.time * 41.3)) * 0.03 * sh;
    const cy = Math.cos(this.yaw), syw = Math.sin(this.yaw);
    out.pos[0] = this.pos.x + cy * bobX + sx; out.pos[1] = this.eyeY + bobY + br + sy2; out.pos[2] = this.pos.z - syw * bobX;
    out.yaw = this.yaw + sx * 0.4; out.pitch = this.pitch - this.kick + sy2 * 0.4; out.roll = this.roll + (rm ? 0 : Math.cos(this.bob) * 0.004 * amp) + sx * 0.5;
    out.fov = ((s.fov + this.fovKick) * Math.PI) / 180;
    return out;
  }
  // hand-held light: offset to the lower right of the eye so shadows shear visibly
  spot(cam, out) {
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    out.pos[0] = cam.pos[0] + cy * 0.2 + this.lightDir[0] * 0.15; out.pos[1] = cam.pos[1] - 0.2; out.pos[2] = cam.pos[2] - sy * 0.2 + this.lightDir[2] * 0.15;
    out.dir[0] = this.lightDir[0]; out.dir[1] = this.lightDir[1]; out.dir[2] = this.lightDir[2];
    out.intensity = this.light && this.battery > 0 ? 2.0 * this.flick * (0.55 + 0.45 * clamp(this.battery / 35, 0, 1)) : 0;
    return out;
  }
}
