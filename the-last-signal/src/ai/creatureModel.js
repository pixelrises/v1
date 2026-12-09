// L'Écouteur — procedural model + procedural animation.
// Silhouette: tall, starved, digitigrade; a concave "dish" for a face (no eyes, no mouth);
// yagi-like antenna spines grown out of its back and a mast between the shoulders.
// Small embers along the spines show its state: dim amber when calm, hard red when hunting.
import { Geo, M } from '../render/meshbuilder.js';
import { mat4, damp, clamp } from '../core/math.js';
import { mulberry32 } from '../core/rng.js';
import { ST } from './creature.js';

const FLESH = [0.09, 0.085, 0.09], FLESH2 = [0.16, 0.13, 0.12], BONE = [0.62, 0.58, 0.5], ROD = [0.2, 0.2, 0.22], EMBER = [1.0, 0.45, 0.12];

function limb(len, r0, r1, joint = true) { // extends along -Y from the origin
  const g = new Geo(); g.use(M.FLESH, 0);
  g.tube(0, 0, 0, 0, -len, 0, r0, r1, 6, FLESH2, { col2: FLESH });
  g.tube(0.012, -len * 0.1, r0 * 0.7, 0.01, -len * 0.9, r1 * 0.8, 0.012, 0.01, 3, FLESH); // tendon
  if (joint) { g.use(M.BONE, 0); g.blob(0, -len, 0, r1 * 1.5, r1 * 1.5, r1 * 1.5, BONE, mulberry32(len * 1000), { rings: 3, segs: 5, noise: 0.15 }); }
  return g;
}

function buildParts() {
  const rnd = mulberry32(99), P = {};
  // pelvis
  let g = new Geo(); g.use(M.FLESH, 0); g.blob(0, 0, 0, 0.26, 0.2, 0.24, FLESH2, rnd, { rings: 4, segs: 7, noise: 0.12 });
  g.use(M.BONE, 0); for (const s of [-1, 1]) g.blob(s * 0.2, 0.02, 0, 0.09, 0.12, 0.1, BONE, rnd, { rings: 3, segs: 5, noise: 0.2 });
  P.pelvis = g;
  // torso: spine + ribcage hoops over a sunken core (extends +Y)
  g = new Geo(); g.use(M.FLESH, 0);
  g.tube(0, 0, 0.02, 0, 0.55, 0, 0.13, 0.2, 7, FLESH, { col2: FLESH2 }); g.tube(0, 0.55, 0, 0, 1.1, -0.03, 0.2, 0.15, 7, FLESH2, { col2: FLESH });
  g.use(M.BONE, 0);
  for (let i = 0; i < 9; i++) g.blob(0, 0.08 + i * 0.125, 0.14 + Math.sin(i * 0.4) * 0.03, 0.045, 0.04, 0.05, BONE, rnd, { rings: 3, segs: 5, noise: 0.2 }); // vertebrae (on the back = +Z)
  for (let i = 0; i < 6; i++) { // ribs
    const y = 0.5 + i * 0.1, w = 0.3 - Math.abs(i - 2.5) * 0.03;
    for (const s of [-1, 1]) { let px = 0, pz = 0.13, py = y; for (let k = 1; k <= 5; k++) { const a = (k / 5) * 2.6, nx = s * Math.sin(a) * w, nz = 0.13 * Math.cos(a) - 0.06 * Math.sin(a / 2), ny = y - k * 0.022; g.tube(px, py, pz, nx, ny, nz, 0.016, 0.014, 3, BONE); px = nx; py = ny; pz = nz; } }
  }
  g.use(M.FLESH, 0); for (const s of [-1, 1]) g.blob(s * 0.26, 1.04, 0, 0.11, 0.09, 0.11, FLESH2, rnd, { rings: 3, segs: 6, noise: 0.15 }); // shoulders
  P.torso = g;
  // antenna spines (child of torso): yagi rods + shoulder mast
  g = new Geo(); g.use(M.METAL, 0);
  const emb = new Geo(); emb.use(M.GENERIC, 0);
  const rods = [[0.3, 0.5, -0.5], [0.52, 0.75, -0.25], [0.74, 0.95, 0.0], [0.94, 0.7, 0.3]];
  for (const [y, len, tilt] of rods) for (const s of [-0.5, 0.5]) {
    const bx = s * 0.1, bz = 0.15, ex = s * (0.1 + len * 0.5), ey = y + len * (0.75 + tilt * 0.2), ez = 0.15 + len * (0.55 - tilt * 0.4);
    g.tube(bx, y, bz, ex, ey, ez, 0.018, 0.008, 4, ROD);
    const n = 3 + Math.floor(len * 4);
    for (let k = 1; k <= n; k++) { const t = k / (n + 0.5), cx = bx + (ex - bx) * t, cy = y + (ey - y) * t, cz = bz + (ez - bz) * t, w = 0.16 * (1 - t * 0.6); g.tube(cx - w, cy, cz - w * 0.2, cx + w, cy, cz + w * 0.2, 0.006, 0.006, 3, ROD); }
    emb.blob(ex, ey, ez, 0.022, 0.022, 0.022, EMBER, rnd, { rings: 3, segs: 5, noise: 0 });
  }
  g.tube(0, 1.05, 0.12, 0.03, 2.25, 0.3, 0.022, 0.006, 4, ROD);
  for (let k = 0; k < 6; k++) { const t = 0.25 + k * 0.13, cy = 1.05 + 1.2 * t, cz = 0.12 + 0.18 * t, w = 0.26 - k * 0.03; g.tube(-w, cy, cz, w, cy, cz, 0.006, 0.006, 3, ROD); }
  emb.blob(0.03, 2.25, 0.3, 0.03, 0.03, 0.03, EMBER, rnd, { rings: 3, segs: 5, noise: 0 });
  for (let i = 0; i < 7; i++) emb.blob(0, 0.16 + i * 0.14, 0.19, 0.014, 0.014, 0.014, EMBER, rnd, { rings: 3, segs: 4, noise: 0 });
  P.spines = g; P.embers = emb;
  // neck (+Y)
  g = new Geo(); g.use(M.FLESH, 0); g.tube(0, 0, 0, 0, 0.42, 0, 0.065, 0.05, 6, FLESH2, { col2: FLESH });
  g.use(M.BONE, 0); for (let i = 0; i < 4; i++) g.blob(0, 0.06 + i * 0.1, 0.055, 0.03, 0.03, 0.035, BONE, rnd, { rings: 3, segs: 4, noise: 0.2 });
  P.neck = g;
  // head: a bone dish facing -Z with a dark throat and a feed horn; no face
  g = new Geo(); const R = 0.36, D = 0.13, N = 14;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 6.283, b = ((i + 1) / N) * 6.283, k = 0.9 + rnd() * 0.25, kb = 0.9 + rnd() * 0.25;
    const rim0 = [Math.cos(a) * R * k, Math.sin(a) * R * k * 1.12, -D], rim1 = [Math.cos(b) * R * kb, Math.sin(b) * R * kb * 1.12, -D];
    const mid0 = [Math.cos(a) * R * 0.45, Math.sin(a) * R * 0.5, -0.02], mid1 = [Math.cos(b) * R * 0.45, Math.sin(b) * R * 0.5, -0.02];
    g.use(M.BONE, 0); g.quad(mid0, mid1, rim1, rim0, [BONE[0] * k, BONE[1] * k, BONE[2] * k]); g.tri([0, 0, 0.03], mid1, mid0, [0.02, 0.015, 0.015]);
    g.use(M.FLESH, 0); g.quad(rim0, rim1, [mid1[0] * 0.8, mid1[1] * 0.8, 0.12], [mid0[0] * 0.8, mid0[1] * 0.8, 0.12], FLESH2); g.tri([0, 0, 0.2], [mid0[0] * 0.8, mid0[1] * 0.8, 0.12], [mid1[0] * 0.8, mid1[1] * 0.8, 0.12], FLESH);
    if (i % 2 === 0) { g.use(M.BONE, 0); g.tube(mid0[0], mid0[1], -0.03, rim0[0], rim0[1], -D - 0.01, 0.008, 0.006, 3, [0.4, 0.36, 0.3]); }
  }
  g.use(M.METAL, 0); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; g.tube(Math.cos(a) * R * 0.7, Math.sin(a) * R * 0.75, -D * 0.8, 0, 0, -D - 0.22, 0.007, 0.007, 3, ROD); }
  g.use(M.BONE, 0); g.blob(0, 0, -D - 0.22, 0.03, 0.03, 0.05, BONE, rnd, { rings: 3, segs: 5, noise: 0.1 });
  P.head = g;
  g = new Geo(); g.use(M.GENERIC, 0); g.blob(0, 0, 0.0, 0.05, 0.05, 0.03, EMBER, rnd, { rings: 3, segs: 6, noise: 0 }); P.throat = g;
  // limbs
  P.uarm = limb(0.78, 0.085, 0.052); P.farm = limb(0.86, 0.055, 0.036);
  g = new Geo(); g.use(M.FLESH, 0); g.blob(0, -0.05, 0, 0.05, 0.07, 0.035, FLESH2, rnd, { rings: 3, segs: 5, noise: 0.15 });
  g.use(M.BONE, 0); for (let i = -1; i <= 1; i++) { g.tube(i * 0.035, -0.09, 0, i * 0.07, -0.3, -0.03, 0.014, 0.01, 4, BONE); g.tube(i * 0.07, -0.3, -0.03, i * 0.08, -0.47, -0.1, 0.01, 0.002, 4, BONE); }
  P.hand = g;
  P.thigh = limb(0.62, 0.125, 0.07); P.shin = limb(0.66, 0.072, 0.046); P.meta = limb(0.46, 0.04, 0.03, false);
  g = new Geo(); g.use(M.BONE, 0); for (let i = -1; i <= 1; i++) g.tube(0, 0, 0, i * 0.09, -0.03, -0.26, 0.022, 0.006, 4, BONE); g.tube(0, 0, 0, 0, -0.02, 0.12, 0.02, 0.006, 4, BONE);
  P.foot = g;
  return P;
}

export class CreatureModel {
  constructor(renderer) {
    const geos = buildParts(); this.mesh = {}; for (const k in geos) this.mesh[k] = renderer.createMesh(geos[k]);
    const mk = (mesh) => ({ mesh: this.mesh[mesh], matrix: mat4.create(), visible: false, tint: [1, 1, 1, 0] });
    this.o = { pelvis: mk('pelvis'), torso: mk('torso'), spines: mk('spines'), embers: mk('embers'), neck: mk('neck'), head: mk('head'), throat: mk('throat') };
    for (const s of ['L', 'R']) for (const p of ['uarm', 'farm', 'hand', 'thigh', 'shin', 'meta', 'foot']) this.o[p + s] = mk(p);
    this.objects = Object.values(this.o);
    this.phase = 0; this.pose = { lean: 0.45, height: 1.42, armF: 0.2, armOut: 0.12, elbow: 0.6, headPitch: 0.3, flare: 0, shiver: 0 };
    this.ember = 0.15; this.t = 0; this.attackT = 0;
  }
  update(dt, c) {
    const vis = c.active; for (const o of this.objects) o.visible = vis; if (!vis) return;
    this.t += dt; this.phase += (c.speed * dt / 3.0) * Math.PI * 2;
    const S = c.state, P = this.pose, T = { lean: 0.5, height: 1.42, armF: 0.15, armOut: 0.12, elbow: 0.55, headPitch: 0.35, flare: 0, shiver: 0 };
    if (S === ST.LISTEN) Object.assign(T, { lean: 0.12, height: 1.5, armF: 0.05, armOut: 0.2, elbow: 0.25, headPitch: -0.05, flare: 0.5 });
    else if (S === ST.INVESTIGATE) Object.assign(T, { lean: 0.62, height: 1.34, armF: 0.35, elbow: 0.7, headPitch: 0.5, flare: 0.3 });
    else if (S === ST.ALERT) Object.assign(T, { lean: -0.18, height: 1.56, armF: -0.3, armOut: 1.0, elbow: 0.5, headPitch: -0.25, flare: 1, shiver: 1 });
    else if (S === ST.CHASE) Object.assign(T, { lean: 0.95, height: 1.2, armF: 1.0, armOut: 0.2, elbow: 0.5, headPitch: 0.85, flare: 0.8 });
    else if (S === ST.ATTACK) Object.assign(T, { lean: 0.7, height: 1.3, armF: 1.7 - Math.min(1, c.t / 0.5) * 1.3, armOut: 0.5, elbow: 0.2, headPitch: 0.6, flare: 1 });
    else if (S === ST.RECOVER) Object.assign(T, { lean: 0.85, height: 1.05, armF: 0.7, armOut: 0.3, elbow: 1.0, headPitch: 0.2, flare: 0.6, shiver: 0.7 });
    else if (S === ST.SEARCH) Object.assign(T, { lean: 0.75, height: 1.15, armF: 0.5, elbow: 0.8, headPitch: 0.55, flare: 0.4 });
    else if (S === ST.BASH) Object.assign(T, { lean: 0.5 + Math.sin(c.t * 9) * 0.3, height: 1.4, armF: 1.2 + Math.sin(c.t * 9) * 0.5, armOut: 0.3, elbow: 0.3, headPitch: 0.5, flare: 0.9 });
    const k = S === ST.ATTACK || S === ST.ALERT ? 12 : 5; for (const key in T) P[key] = damp(P[key], T[key], k, dt);
    const hot = S === ST.CHASE || S === ST.ATTACK || S === ST.ALERT || S === ST.BASH;
    this.ember = damp(this.ember, hot ? 1.6 + Math.sin(this.t * 22) * 0.6 : S === ST.PATROL ? 0.18 + Math.sin(this.t * 1.5) * 0.06 : 0.5 + Math.sin(this.t * 6) * 0.2, 8, dt);
    const et = this.o.embers.tint, tt = this.o.throat.tint; et[3] = tt[3] = this.ember; et[1] = tt[1] = hot ? 0.25 : 1; et[2] = tt[2] = hot ? 0.2 : 1;
    const ph = this.phase, gait = clamp(c.speed / 1.5, 0, 1), run = clamp((c.speed - 2.5) / 2.5, 0, 1);
    const shv = P.shiver * Math.sin(this.t * 47) * 0.03;
    const o = this.o, m = o.pelvis.matrix;
    mat4.trs(m, c.pos.x, c.pos.y + P.height + Math.abs(Math.sin(ph)) * 0.07 * gait, c.pos.z, c.yaw + Math.sin(ph) * 0.06 * gait + shv);
    const child = (obj, parent, x, y, z, rx = 0, ry = 0, rz = 0) => { const mm = obj.matrix; mat4.copy(mm, parent); mat4.translate(mm, x, y, z); if (ry) mat4.rotateY(mm, ry); if (rx) mat4.rotateX(mm, rx); if (rz) mat4.rotateZ(mm, rz); return mm; };
    const breathe = Math.sin(this.t * (hot ? 7 : 2)) * 0.02;
    const torso = child(o.torso, m, 0, 0.1, 0, -P.lean + breathe, Math.sin(ph + 1.57) * 0.08 * gait, shv);
    mat4.copy(o.spines.matrix, torso); mat4.rotateX(o.spines.matrix, P.flare * 0.35 + Math.sin(this.t * 31) * 0.02 * P.flare);
    mat4.copy(o.embers.matrix, o.spines.matrix);
    const neck = child(o.neck, torso, 0, 1.08, -0.04, -0.5 - P.headPitch * 0.3, c.headYaw * 0.5);
    const head = child(o.head, neck, 0, 0.42, 0, P.lean + 0.5 + P.headPitch * 0.3 - P.headPitch + Math.sin(this.t * 0.9) * 0.05, c.headYaw * 0.5, Math.sin(this.t * 0.6) * 0.15 + shv * 3);
    child(o.throat, head, 0, 0, 0);
    for (const [s, sg] of [['L', -1], ['R', 1]]) {
      const sw = Math.sin(ph + (sg > 0 ? 0 : Math.PI));
      // arms swing opposite to the same-side leg
      const ua = child(o['uarm' + s], torso, sg * 0.3, 1.02, 0, P.lean + P.armF - sw * 0.45 * gait, 0, sg * (P.armOut + 0.05));
      const fa = child(o['farm' + s], ua, 0, -0.78, 0, P.elbow + Math.max(0, -sw) * 0.3 * gait);
      child(o['hand' + s], fa, 0, -0.86, 0, 0.3 + Math.sin(this.t * 3 + sg) * 0.08);
      // digitigrade leg
      const lift = Math.max(0, Math.cos(ph + (sg > 0 ? 0 : Math.PI)));
      const th = child(o['thigh' + s], m, sg * 0.19, -0.05, 0, 0.75 - (P.height - 1.05) * 0.9 + sw * (0.5 + run * 0.25) * gait, 0, sg * 0.06);
      const sh = child(o['shin' + s], th, 0, -0.62, 0, -1.25 + (P.height - 1.05) * 0.8 - lift * 0.5 * gait);
      const mt = child(o['meta' + s], sh, 0, -0.66, 0, 1.05 - (P.height - 1.05) * 0.5 + lift * 0.45 * gait);
      child(o['foot' + s], mt, 0, -0.46, 0, -0.5 - sw * 0.2 * gait);
    }
  }
  // world position of the head (for audio + lighting)
  headPos(out) { const m = this.o.head.matrix; out[0] = m[12]; out[1] = m[13]; out[2] = m[14]; return out; }
}
