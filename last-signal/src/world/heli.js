// Hélicoptère d'évacuation (corps + rotor séparés pour l'animation).
import { MeshBuilder, MAT, rgb } from '../render/builder.js';
const one = (fn) => { const B = new MeshBuilder(0); B.use(0, 0); fn(B); return B.finalize()[0]; };
export function buildHeli() {
  const body = one((B) => {
    const C = rgb(0x2c3a36), D = rgb(0x1c2220);
    B.sphere(0, 1.5, 0, 1.15, 1.0, 2.2, 10, 8, C, MAT.METAL); B.limb([0, 1.7, -1.8], [0, 1.9, -6.2], 0.4, 0.12, 8, C, MAT.METAL, true); B.aabb(-0.04, 1.8, -6.5, 0.04, 3.0, -5.9, D, MAT.METAL); B.sphere(0, 1.65, 1.4, 0.8, 0.55, 0.9, 8, 6, rgb(0x2a3d4a), MAT.WET);
    for (const s of [-1, 1]) { B.limb([s * 0.9, 0.5, -1.3], [s * 0.95, 0.12, -1.3], 0.04, 0.04, 4, D, MAT.METAL); B.limb([s * 0.9, 0.5, 1.2], [s * 0.95, 0.12, 1.2], 0.04, 0.04, 4, D, MAT.METAL); B.limb([s * 0.95, 0.12, -2.4], [s * 0.95, 0.12, 2.2], 0.05, 0.05, 5, D, MAT.METAL); }
    B.limb([0, 2.5, 0], [0, 2.9, 0], 0.12, 0.12, 6, D, MAT.METAL);
  });
  const rotor = one((B) => { const D = rgb(0x151818); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; B.limb([0, 2.92, 0], [Math.cos(a) * 5.4, 2.92, Math.sin(a) * 5.4], 0.07, 0.03, 4, D, MAT.METAL, true); } });
  return { body, rotor };
}
