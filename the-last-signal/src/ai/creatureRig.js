// "The Receiver": procedural creature model built from bone segments, animated procedurally.
// Silhouette: very tall, emaciated, digitigrade legs, arms to the knees, and a head crowned by a
// fan of bone plates that opens like a dish when it listens. A cold core glows through the ribs.
import { Geo, M, EMISSIVE, box, cylinder, sphere, T } from '../render/geometry.js';
import { mat4, lerp, clamp } from '../core/math.js';

// dark, damp hide; bone is yellowed and only catches the light at the edges (no white stick figure)
const SKIN = [0.2, 0.19, 0.2], SKIN_D = [0.12, 0.115, 0.12], BONE = [0.5, 0.46, 0.39];

function seg(len, r0, r1, mat = M.FLESH, col = SKIN, segs = 7) {
  // limb segment hanging from the origin down to y = -len
  const g = new Geo();
  g.append(cylinder(r0, r1, len, segs, mat, col), T([0, 0, 0], 0, 1, Math.PI));
  g.append(sphere(r0 * 1.15, 7, 5, mat, col), T([0, 0, 0]));
  return g;
}
const bumpy = (k) => (p) => 1 + 0.12 * Math.sin(p[0] * k * 7.1 + p[1] * 9.3) * Math.sin(p[2] * k * 6.7 + p[1] * 3.1);

function buildParts() {
  const P = {};
  // pelvis: narrow bony hip
  P.pelvis = new Geo();
  P.pelvis.append(sphere(0.17, 9, 6, M.FLESH, SKIN_D, bumpy(1)), T([0, 0, 0], 0, [1.3, 0.75, 0.9]));
  P.pelvis.append(box(0.42, 0.06, 0.08, M.BONE, BONE), T([0, -0.02, -0.06]));
  // spine (abdomen): vertebrae ridge + sunken belly
  P.spine = new Geo();
  P.spine.append(cylinder(0.1, 0.13, 0.5, 8, M.FLESH, SKIN), T([0, 0, 0.02]));
  for (let i = 0; i < 5; i++) P.spine.append(box(0.05, 0.05, 0.07, M.BONE, BONE), T([0, 0.05 + i * 0.1, -0.12]));
  // chest: ribcage of curved bone bands around a hollow body
  P.chest = new Geo();
  P.chest.append(sphere(0.2, 10, 7, M.FLESH, SKIN_D, bumpy(2)), T([0, 0.2, 0.02], 0, [1.15, 1.25, 0.8]));
  for (let i = 0; i < 6; i++) {
    const y = 0.04 + i * 0.065, w = 0.25 - Math.abs(i - 2.5) * 0.02;
    for (const s of [-1, 1]) P.chest.append(box(0.04, 0.025, 0.24, M.BONE, BONE), T([s * w, y, 0.06], s * 0.5, 1, 0, s * 0.25));
  }
  for (let i = 0; i < 4; i++) P.chest.append(box(0.06, 0.05, 0.08, M.BONE, BONE), T([0, 0.08 + i * 0.1, -0.15]));
  // shoulders blades
  for (const s of [-1, 1]) P.chest.append(box(0.16, 0.2, 0.03, M.BONE, BONE), T([s * 0.17, 0.33, -0.13], s * 0.4, 1, 0.2, 0));
  // core (separate emissive)
  P.core = new Geo(); P.core.append(sphere(0.07, 8, 6, M.PLAIN | EMISSIVE, [0.55, 0.85, 1.0]));
  // neck: long and thin, forward-leaning
  P.neck = new Geo();
  P.neck.append(cylinder(0.06, 0.05, 0.36, 7, M.FLESH, SKIN));
  for (let i = 0; i < 3; i++) P.neck.append(box(0.04, 0.04, 0.05, M.BONE, BONE), T([0, 0.06 + i * 0.11, -0.06]));
  // head: eyeless elongated skull with a lipless jaw slit
  P.head = new Geo();
  P.head.append(sphere(0.11, 10, 7, M.BONE, [0.55, 0.51, 0.45], bumpy(3)), T([0, 0.06, 0.07], 0, [0.9, 1.0, 1.55]));
  P.head.append(box(0.13, 0.025, 0.2, M.FLESH, [0.05, 0.03, 0.03]), T([0, 0.0, 0.14]));
  P.head.append(sphere(0.06, 7, 5, M.FLESH, SKIN_D), T([0, -0.03, 0.12], 0, [1, 0.6, 1.6]));
  // the fan: a crown of bone plates radiating around the back of the skull (spread by scaling)
  P.fan = new Geo();
  // irregular plates (broken, uneven lengths) joined by a dark membrane: reads as an organ, not a sun
  const N = 9, LEN = [0.3, 0.42, 0.36, 0.5, 0.44, 0.52, 0.34, 0.4, 0.28];
  const MEMB = [0.16, 0.09, 0.09];
  for (let i = 0; i < N; i++) {
    const a = -Math.PI * 0.58 + (i / (N - 1)) * Math.PI * 1.16;
    const len = LEN[i];
    const g = new Geo();
    g.append(box(0.026, len, 0.012, M.BONE, BONE, { bottom: true }));
    g.append(cylinder(0.013, 0.0, 0.06, 4, M.BONE, BONE), T([0, len, 0])); // barbed tip
    P.fan.append(g, T([0, 0, 0], 0, 1, -0.35, -a));
    if (i < N - 1) { // membrane between this plate and the next, slightly recessed
      const a2 = -Math.PI * 0.58 + ((i + 0.5) / (N - 1)) * Math.PI * 1.16;
      const ml = Math.min(LEN[i], LEN[i + 1]) * 0.78;
      P.fan.append(box(0.15 * ml / 0.4, ml, 0.006, M.FLESH, MEMB, { bottom: true }), T([0, 0, -0.008], 0, 1, -0.35, -a2));
    }
  }
  P.fan.append(sphere(0.05, 6, 4, M.BONE, BONE));
  // limbs
  P.upperArm = seg(0.62, 0.045, 0.035);
  P.foreArm = seg(0.62, 0.038, 0.028);
  P.hand = new Geo();
  P.hand.append(box(0.07, 0.12, 0.04, M.FLESH, SKIN, { bottom: false }), T([0, -0.06, 0]));
  for (let i = 0; i < 4; i++) {
    const x = -0.03 + i * 0.02;
    P.hand.append(seg(0.22, 0.011, 0.006, M.FLESH, SKIN_D, 4), T([x, -0.12, 0], 0, 1, 0.15 * (i - 1.5) * 0.3, (i - 1.5) * 0.08));
    P.hand.append(cylinder(0.008, 0.0, 0.08, 4, M.BONE, [0.2, 0.18, 0.16]), T([x, -0.34, 0.02], 0, 1, Math.PI * 0.9));
  }
  P.thigh = seg(0.56, 0.08, 0.05);
  P.shin = seg(0.58, 0.05, 0.035);
  P.meta = seg(0.4, 0.035, 0.03);
  P.foot = new Geo();
  for (let i = 0; i < 3; i++) P.foot.append(seg(0.16, 0.02, 0.012, M.FLESH, SKIN_D, 4), T([(i - 1) * 0.035, 0, 0], 0, 1, -1.35, (i - 1) * 0.2));
  return P;
}

// Bone definitions: [name, parent, part, offset]
const BONES = [
  ['pelvis', null, 'pelvis', [0, 1.38, 0]],
  ['spine', 'pelvis', 'spine', [0, 0.06, 0]],
  ['chest', 'spine', 'chest', [0, 0.48, 0.02]],
  ['core', 'chest', 'core', [0, 0.2, 0.05]],
  ['neck', 'chest', 'neck', [0, 0.42, 0.06]],
  ['head', 'neck', 'head', [0, 0.36, 0.02]],
  ['fan', 'head', 'fan', [0, 0.09, -0.06]],
  ['uArmL', 'chest', 'upperArm', [0.26, 0.36, -0.02]], ['fArmL', 'uArmL', 'foreArm', [0, -0.62, 0]], ['handL', 'fArmL', 'hand', [0, -0.62, 0]],
  ['uArmR', 'chest', 'upperArm', [-0.26, 0.36, -0.02]], ['fArmR', 'uArmR', 'foreArm', [0, -0.62, 0]], ['handR', 'fArmR', 'hand', [0, -0.62, 0]],
  ['thighL', 'pelvis', 'thigh', [0.14, -0.02, 0]], ['shinL', 'thighL', 'shin', [0, -0.56, 0]], ['metaL', 'shinL', 'meta', [0, -0.58, 0]], ['footL', 'metaL', 'foot', [0, -0.4, 0]],
  ['thighR', 'pelvis', 'thigh', [-0.14, -0.02, 0]], ['shinR', 'thighR', 'shin', [0, -0.58 + 0.02, 0]], ['metaR', 'shinR', 'meta', [0, -0.58, 0]], ['footR', 'metaR', 'foot', [0, -0.4, 0]],
];

export class CreatureRig {
  constructor(renderer) {
    const parts = buildParts();
    this.meshes = {};
    if (renderer) for (const k in parts) this.meshes[k] = renderer.createMesh(parts[k]);
    this.bones = BONES.map(([name, parent, part, off]) => ({ name, parent, part, off, rx: 0, ry: 0, rz: 0, s: [1, 1, 1], local: mat4.create(), world: mat4.create() }));
    this.byName = Object.fromEntries(this.bones.map((b) => [b.name, b]));
    this.root = mat4.create();
    this.objects = this.bones.map((b) => ({ mesh: this.meshes[b.part], model: b.world, visible: false, castShadow: true, tint: [1, 1, 1], emissive: b.part === 'core' ? 1 : 1, bsphere: [0, 0, 0, 2.5], bone: b }));
    this.coreObj = this.objects.find((o) => o.bone.part === 'core');
    this.t = 0; this.phase = 0;
    this.blend = { walk: 0, run: 0, listen: 0, attack: 0, screech: 0, flinch: 0, crouch: 0, idle: 1 };
    this.headLook = [0, 0];
  }
  setVisible(v) { for (const o of this.objects) o.visible = v; }

  // a: { speed, state, attackT, screechT, flinchT, lookYaw, lookPitch }
  update(dt, pos, yaw, a) {
    this.t += dt;
    const speed = a.speed || 0;
    const B = this.blend; const k = 1 - Math.exp(-8 * dt);
    const tgt = { walk: clamp(speed / 2.2, 0, 1) * (speed < 3.6 ? 1 : 0), run: clamp((speed - 2.8) / 2.5, 0, 1), listen: a.state === 'listen' ? 1 : 0,
      attack: a.attackT > 0 ? 1 : 0, screech: a.screechT > 0 ? 1 : 0, flinch: a.flinchT > 0 ? 1 : 0, crouch: a.state === 'search' || a.state === 'investigate' ? 0.4 : 0 };
    for (const n in tgt) B[n] = lerp(B[n], tgt[n], k);
    // gait phase advances with distance travelled (stride ~1.5 m walking, 2.6 m running)
    const stride = lerp(1.5, 2.7, B.run);
    this.phase += (speed * dt) / stride * Math.PI * 2;
    const p = this.phase, t = this.t;
    const R = (n) => this.byName[n];
    for (const b of this.bones) { b.rx = b.ry = b.rz = 0; b.s[0] = b.s[1] = b.s[2] = 1; }
    const walk = Math.max(B.walk, B.run); const run = B.run;
    // breathing / idle twitch
    const breathe = Math.sin(t * 1.7) * 0.03;
    const twitch = Math.sin(t * 13.0) * Math.max(0, Math.sin(t * 0.9) - 0.85) * 4;
    // body posture
    const lean = 0.18 + run * 0.55 + B.crouch * 0.35 + B.attack * 0.25 - B.screech * 0.25;
    R('pelvis').off[1] = 1.38 - run * 0.22 - B.crouch * 0.25 + Math.abs(Math.sin(p)) * 0.05 * walk;
    R('pelvis').rx = lean * 0.5; R('pelvis').rz = Math.sin(p) * 0.05 * walk;
    R('spine').rx = lean * 0.4 + breathe; R('chest').rx = lean * 0.35 - breathe * 0.5;
    R('chest').ry = -Math.sin(p) * 0.12 * walk;
    // head: always seeking, cocks sideways when listening, thrown back to screech
    const look = this.headLook;
    look[0] = lerp(look[0], clamp(a.lookYaw || 0, -1, 1), k * 0.5); look[1] = lerp(look[1], clamp(a.lookPitch || 0, -0.6, 0.6), k * 0.5);
    R('neck').rx = 0.55 - lean * 0.9 + B.listen * 0.2 - B.screech * 0.9;
    R('head').rx = -0.35 + look[1] * 0.6 + B.listen * 0.15 - B.screech * 0.5 + twitch * 0.1;
    R('head').ry = look[0] * 0.8 + Math.sin(t * 0.7) * 0.15 * (1 - walk);
    R('head').rz = B.listen * 0.45 * Math.sin(t * 0.8 + 1) + twitch * 0.2;
    // fan spreads to listen / screech, folds while running
    const spread = clamp(0.45 + B.listen * 0.65 + B.screech * 0.75 - run * 0.3 + Math.sin(t * 2.3) * 0.04, 0.25, 1.35);
    R('fan').s[0] = spread; R('fan').s[1] = 0.7 + spread * 0.35; R('fan').rx = -0.4 + B.listen * 0.25 + B.screech * 0.3;
    // legs: digitigrade, knees bend forward, metatarsus angled back
    for (const [side, ph] of [['L', 0], ['R', Math.PI]]) {
      const s = Math.sin(p + ph), c = Math.cos(p + ph);
      const sw = (0.45 + run * 0.35) * walk;
      R('thigh' + side).rx = -0.55 - lean * 0.4 + s * sw - B.crouch * 0.6;
      R('shin' + side).rx = 1.25 + Math.max(0, c) * 0.5 * walk + B.crouch * 0.8 + run * 0.2;
      R('meta' + side).rx = -1.25 + Math.max(0, -c) * 0.3 * walk - B.crouch * 0.4;
      R('foot' + side).rx = 0.3 - Math.max(0, c) * 0.4 * walk;
      R('thigh' + side).rz = (side === 'L' ? -1 : 1) * 0.06;
      // arms: long and loose; dragged while stalking, swung while running, raised to strike
      const armSw = (0.25 + run * 0.6) * walk;
      const sideSign = side === 'L' ? 1 : -1;
      const strike = B.attack * (side === 'R' ? 1 : 0.6);
      R('uArm' + side).rx = 0.1 - s * armSw - strike * 2.4 + B.screech * -0.6 + run * -0.5;
      R('uArm' + side).rz = sideSign * (0.12 + B.screech * 0.5 + B.listen * 0.15);
      R('fArm' + side).rx = -0.25 - Math.max(0, s) * 0.4 * walk - strike * 0.8 - run * 0.5 + Math.sin(t * 2 + ph) * 0.05;
      R('hand' + side).rx = -0.2 + strike * 0.5; R('hand' + side).rz = sideSign * twitch * 0.3;
    }
    // flinch recoil
    if (B.flinch > 0.01) { R('chest').rx -= B.flinch * 0.6; R('head').rx -= B.flinch * 0.5; R('pelvis').off[1] -= B.flinch * 0.15; R('uArmL').rx -= B.flinch * 1.5; R('uArmR').rx -= B.flinch * 1.5; }
    // compute matrices
    mat4.compose(this.root, pos, 0, yaw, 0);
    for (const b of this.bones) {
      mat4.compose(b.local, b.off, b.rx, b.ry, b.rz, b.s);
      mat4.multiply(b.world, b.parent ? this.byName[b.parent].world : this.root, b.local);
    }
    // core pulse: brighter when agitated
    const agit = Math.max(B.run, B.screech, B.attack);
    this.coreObj.emissive = (0.5 + 0.5 * Math.sin(t * (2 + agit * 8))) * (0.6 + agit * 1.6) + 0.25;
    for (const o of this.objects) { o.bsphere[0] = pos[0]; o.bsphere[1] = pos[1] + 1.4; o.bsphere[2] = pos[2]; }
  }
  headPos() { const m = this.byName.head.world; return [m[12], m[13], m[14]]; }
  handPos() { const m = this.byName.handR.world; return [m[12], m[13], m[14]]; }
}
