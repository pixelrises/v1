// « L'Écouteur » : modèle articulé procédural (pièces rigides + pose analytique). Aveugle : crâne lisse, deux grandes ouïes nervurées.
import { MeshBuilder, MAT, rgb } from './builder.js';
import { M4 } from '../core/math.js';
import { S } from '../ai/creature.js';

const SKIN = rgb(0x4d463f), SKIN2 = rgb(0x2f2a26), TEND = rgb(0x2e1415), BONE = rgb(0x8f8878), MEMB = rgb(0x5a1618);
const one = (fn) => { const B = new MeshBuilder(0); B.use(0, 0); B.exp = 1; fn(B); const m = B.finalize()[0]; return m; };

export function buildCreatureMeshes() {
  const m = {};
  m.torso = one((B) => {
    B.limb([0, 0, 0], [0, 0.34, 0.02], 0.19, 0.25, 8, SKIN, MAT.SKIN, true); B.limb([0, 0.34, 0.02], [0, 0.68, 0.0], 0.25, 0.16, 8, SKIN, MAT.SKIN, true);
    B.sphere(0, 0.0, 0, 0.17, 0.12, 0.14, 7, 5, SKIN2, MAT.SKIN);
    for (let i = 0; i < 6; i++) { const y = 0.08 + i * 0.1; B.sphere(0, y, -0.17 + (i > 3 ? 0.03 : 0), 0.035, 0.03, 0.03, 5, 4, BONE, MAT.SKIN); }
    for (let i = 0; i < 4; i++) { const y = 0.22 + i * 0.1, w = 0.22 - i * 0.015; for (const s of [-1, 1]) B.limb([s * 0.04, y, -0.05], [s * w, y - 0.05, 0.06], 0.014, 0.01, 4, BONE, MAT.SKIN, false); }
    B.sphere(0, 0.46, 0.11, 0.1, 0.18, 0.05, 6, 4, TEND, MAT.SKIN); // sternum creusé
  });
  m.neck = one((B) => { B.limb([0, 0, 0], [0, 0.34, 0.1], 0.085, 0.055, 6, SKIN, MAT.SKIN, true); B.limb([0.03, 0, 0.0], [0.03, 0.34, 0.09], 0.014, 0.01, 4, TEND, MAT.SKIN, false); });
  m.head = one((B) => {
    B.sphere(0, 0.14, 0.07, 0.11, 0.2, 0.15, 10, 8, SKIN, MAT.SKIN); B.sphere(0, 0.04, 0.17, 0.075, 0.08, 0.08, 7, 5, SKIN2, MAT.SKIN); // museau
    B.limb([0, 0.02, 0.22], [0, 0.02, 0.26], 0.012, 0.005, 4, TEND, MAT.SKIN, true); // narines/fente (pas d'yeux)
    for (const s of [-1, 1]) { // grandes ouïes : rayons + membrane
      const o = [s * 0.1, 0.17, 0.02], tips = [], N = 5;
      for (let i = 0; i < N; i++) { const a = -0.55 + (i / (N - 1)) * 1.45, L = 0.52 - Math.abs(i - 1.6) * 0.04, tip = [s * (0.1 + Math.cos(a) * L), 0.17 + Math.sin(a) * L, 0.02 - 0.12 * (i / N)]; tips.push(tip); B.limb(o, tip, 0.012, 0.006, 4, BONE, MAT.SKIN, false); }
      for (let i = 0; i < N - 1; i++) { B.tri(o, tips[i], tips[i + 1], MEMB, MAT.FABRIC); B.tri(o, tips[i + 1], tips[i], MEMB, MAT.FABRIC); }
    }
  });
  m.jaw = one((B) => {
    B.limb([0, 0, 0], [0, -0.1, 0.17], 0.03, 0.022, 6, SKIN2, MAT.SKIN, true); B.limb([-0.05, 0, 0.01], [0, -0.1, 0.17], 0.012, 0.012, 4, BONE, MAT.SKIN, false); B.limb([0.05, 0, 0.01], [0, -0.1, 0.17], 0.012, 0.012, 4, BONE, MAT.SKIN, false);
    for (let i = 0; i < 6; i++) { const z = 0.03 + i * 0.026, x = (i % 2 ? 1 : -1) * 0.03; B.cone(x, -0.06 - i * 0.003, z, 0.008, 0.06, 4, BONE, MAT.SKIN, { }); }
  });
  m.upperArm = one((B) => { B.limb([0, 0, 0], [0, -0.62, 0.03], 0.07, 0.048, 6, SKIN, MAT.SKIN, true); B.sphere(0, 0, 0, 0.07, 0.07, 0.07, 6, 4, SKIN2, MAT.SKIN); });
  m.foreArm = one((B) => { B.limb([0, 0, 0], [0, -0.7, 0.0], 0.046, 0.03, 6, SKIN, MAT.SKIN, true); B.sphere(0, 0, 0, 0.045, 0.045, 0.045, 5, 4, SKIN2, MAT.SKIN); B.limb([0.025, 0, 0], [0.025, -0.7, 0.0], 0.008, 0.006, 4, TEND, MAT.SKIN, false); });
  m.hand = one((B) => { B.sphere(0, -0.03, 0, 0.04, 0.05, 0.035, 5, 4, SKIN2, MAT.SKIN); for (let i = 0; i < 3; i++) { const a = (i - 1) * 0.35; B.limb([Math.sin(a) * 0.02, -0.05, 0], [Math.sin(a) * 0.075, -0.3, 0.05], 0.012, 0.003, 4, BONE, MAT.SKIN, true); } });
  m.thigh = one((B) => { B.limb([0, 0, 0], [0, -0.5, 0.12], 0.095, 0.062, 6, SKIN, MAT.SKIN, true); B.sphere(0, 0, 0, 0.085, 0.085, 0.085, 6, 4, SKIN2, MAT.SKIN); });
  m.shin = one((B) => { B.limb([0, 0, 0], [0, -0.52, -0.14], 0.056, 0.035, 6, SKIN, MAT.SKIN, true); B.sphere(0, 0, 0, 0.055, 0.055, 0.055, 5, 4, SKIN2, MAT.SKIN); });
  m.foot = one((B) => { B.limb([0, 0, 0], [0, -0.04, 0.22], 0.03, 0.02, 5, SKIN2, MAT.SKIN, true); for (let i = -1; i <= 1; i++) B.limb([i * 0.025, -0.03, 0.2], [i * 0.04, -0.05, 0.34], 0.012, 0.004, 4, BONE, MAT.SKIN, true); });
  return m;
}

const tmp = Array.from({ length: 24 }, () => new Float32Array(16)), loc = new Float32Array(16);
// compose parent × T·R(local) dans out
function link(out, parent, tx, ty, tz, rx = 0, ry = 0, rz = 0) { M4.trs(loc, tx, ty, tz, rx, ry, rz); return M4.mul(out, parent, loc); }

// Retourne la liste des pièces à dessiner (réutilise des matrices statiques → à consommer dans la frame)
export function poseCreature(c, meshes, time, out) {
  const st = c.state, ph = c.phase, sp = c.speed, k = Math.min(Math.max(sp / 2.2, 0.0), 1.3), run = sp > 3.4;
  let lean = 0.16 + 0.12 * k + (run ? 0.38 : 0), bob = (Math.abs(Math.sin(ph)) * 0.045 * k), jaw = 0.05 + 0.04 * Math.sin(time * 1.3), ear = 0.5, headYaw = c.head || 0, headTilt = 0, armRaise = 0, armSpread = 0.1, shake = 0, crouch = 0;
  if (st === S.LISTEN || st === S.SEARCH && sp < 0.2) { ear = 1; headTilt = Math.sin(time * 1.1) * 0.35; headYaw = (c.head || 0) * 0.8; }
  if (st === S.INVESTIGATE) { ear = 0.9; headTilt = Math.sin(time * 4) * 0.12; }
  if (st === S.DETECT) { lean = -0.35; headTilt = -0.9; jaw = 0.85 + 0.12 * Math.sin(time * 55); ear = 1; armSpread = 0.7; armRaise = 0.7; shake = 0.012; }
  if (st === S.CHASE) { lean += 0.1; jaw = 0.35 + 0.25 * Math.sin(time * 18); ear = 0.1; armRaise = 1.0; headTilt = 0.3; }
  if (st === S.ATTACK) { const w = c.sub === 'windup' ? Math.min(c.atkT / 0.5, 1) : 1; lean = 0.55 - 0.35 * w; armRaise = c.sub === 'windup' ? 2.3 * w : 1.2 - 1.4 * Math.min(c.atkT * 2.2, 1); jaw = 0.9; ear = 0; armSpread = 0.4; }
  if (st === S.STUNNED) { crouch = 0.22; lean = 0.7; shake = 0.03; jaw = 0.8; armRaise = 2.4; ear = 0; headTilt = 0.5; armSpread = 0.1; }
  if (st === S.LOSE) { ear = 1; headTilt = Math.sin(time * 2.6) * 0.4; headYaw = Math.sin(time * 3) * 0.7; }
  const sx = shake ? Math.sin(time * 90) * shake : 0;
  const root = tmp[0]; M4.trs(root, c.x + sx, c.y - crouch * 0.4, c.z, 0, c.yaw, 0, 1.06, 1.06, 1.06);
  const hip = link(tmp[1], root, 0, 1.02 + bob - crouch * 0.3, 0);
  const torso = link(tmp[2], hip, 0, 0, 0, lean, 0, 0);
  const neck = link(tmp[3], torso, 0, 0.66, 0.02, lean * 0.5 - 0.2, headYaw * 0.4, 0);
  const head = link(tmp[4], neck, 0, 0.32, 0.1, -lean * 0.6 + headTilt - 0.1, headYaw * 0.6, headTilt * 0.5 * 0);
  const jawm = link(tmp[5], head, 0, 0.03, 0.06, jaw, 0, 0);
  out.push({ mesh: meshes.torso, model: torso, radius: 2.5 }, { mesh: meshes.neck, model: neck, radius: 2 }, { mesh: meshes.head, model: head, radius: 2, ear }, { mesh: meshes.jaw, model: jawm, radius: 2 });
  for (let s = 0; s < 2; s++) {
    const sg = s ? 1 : -1, sw = Math.sin(ph + s * Math.PI), cw = Math.cos(ph + s * Math.PI);
    // jambes (digitigrades)
    const hp = link(tmp[6 + s * 3], hip, sg * 0.13, -0.02, 0, -sw * 0.62 * k - 0.15 - crouch, 0, 0);
    const kn = link(tmp[7 + s * 3], hp, 0, -0.5, 0.12, Math.max(0, -cw) * 0.95 * k + 0.5 + crouch * 1.5, 0, 0);
    const ft = link(tmp[8 + s * 3], kn, 0, -0.52, -0.14, sw * 0.4 * k - 0.35, 0, 0);
    out.push({ mesh: meshes.thigh, model: hp, radius: 2 }, { mesh: meshes.shin, model: kn, radius: 2 }, { mesh: meshes.foot, model: ft, radius: 1.5 });
    // bras longs
    const sh = link(tmp[12 + s * 3], torso, sg * 0.22, 0.62, 0.02, sw * 0.45 * k * (1 - Math.min(armRaise, 1)) - 0.12 - armRaise * 0.9, 0, sg * (armSpread));
    const el = link(tmp[13 + s * 3], sh, 0, -0.62, 0.03, -0.25 - armRaise * 0.45 - 0.2 * k, 0, 0);
    const hd = link(tmp[14 + s * 3], el, 0, -0.7, 0, -0.1, 0, 0);
    out.push({ mesh: meshes.upperArm, model: sh, radius: 2 }, { mesh: meshes.foreArm, model: el, radius: 2 }, { mesh: meshes.hand, model: hd, radius: 1.5 });
  }
  return out;
}
