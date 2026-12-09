// Petits modèles procéduraux des objets ramassables / dynamiques (un maillage par type).
import { MeshBuilder, MAT, rgb } from '../render/builder.js';
export const one = (fn) => { const B = new MeshBuilder(0); B.use(0, 0); fn(B); return B.finalize()[0]; };
// Écran texturé (quad unitaire) : texte du label, légèrement sur-éclairé pour l'émission.
export const buildScreenMesh = (uv) => one((B) => B.label(0, 0, 0.012, 1, 1, uv, [1.3, 1.3, 1.3]));
export function buildItemMeshes() {
  const m = {};
  m.battery = one((B) => { B.cyl(0, 0, 0, 0.045, 0.045, 0.16, 8, rgb(0x2a6a3a), MAT.METAL, { capTop: true, capBot: true }); B.cyl(0, 0.16, 0, 0.022, 0.022, 0.02, 6, rgb(0xb0b0a8), MAT.METAL, { capTop: true }); B.cyl(0, 0.06, 0, 0.047, 0.047, 0.05, 8, rgb(0xd8c030), MAT.STONE); });
  m.medkit = one((B) => { B.aabb(-0.14, 0, -0.1, 0.14, 0.12, 0.1, rgb(0xb8b8b0), MAT.STONE, { ao: 0.9 }); B.aabb(-0.03, 0.121, -0.08, 0.03, 0.125, 0.08, rgb(0xa02020), MAT.STONE, { ao: 1 }); B.aabb(-0.08, 0.121, -0.03, 0.08, 0.125, 0.03, rgb(0xa02020), MAT.STONE, { ao: 1 }); });
  m.flare = one((B) => { B.cyl(0, 0, 0, 0.02, 0.02, 0.26, 6, rgb(0xb0281c), MAT.STONE, { capTop: true, capBot: true }); B.cyl(0, 0.26, 0, 0.016, 0.014, 0.04, 6, rgb(0x303030), MAT.STONE, { capTop: true }); });
  m.fuel = one((B) => { B.aabb(-0.17, 0, -0.07, 0.17, 0.4, 0.07, rgb(0x9a2a1e), MAT.METAL, { ao: 0.8 }); B.aabb(0.04, 0.4, -0.03, 0.14, 0.46, 0.03, rgb(0x2a2a2a), MAT.METAL); B.cyl(-0.1, 0.4, 0, 0.03, 0.03, 0.1, 6, rgb(0xd8c030), MAT.METAL, { capTop: true }); B.aabb(-0.1, 0.4, -0.012, 0.1, 0.44, 0.012, rgb(0x2a2a2a), MAT.METAL); });
  m.cutters = one((B) => { B.limb([0, 0, 0], [0.55, 0.05, 0.02], 0.016, 0.016, 5, rgb(0x9a2a1e), MAT.METAL); B.limb([0, 0, 0.06], [0.55, 0.05, 0.04], 0.016, 0.016, 5, rgb(0x9a2a1e), MAT.METAL); B.aabb(0.55, 0.0, 0.0, 0.66, 0.1, 0.07, rgb(0x888c90), MAT.METAL); });
  m.fuse = one((B) => { B.cyl(0, 0, 0, 0.028, 0.028, 0.11, 8, rgb(0xd0c8b8), MAT.STONE); B.cyl(0, -0.02, 0, 0.03, 0.03, 0.025, 8, rgb(0xb89b3a), MAT.METAL, { capBot: true }); B.cyl(0, 0.105, 0, 0.03, 0.03, 0.025, 8, rgb(0xb89b3a), MAT.METAL, { capTop: true }); });
  m.paper = one((B) => { B.aabb(-0.11, 0, -0.15, 0.11, 0.006, 0.15, rgb(0xd0c8a8), MAT.STONE, { ao: 1, bottom: true }); B.aabb(-0.08, 0.006, -0.1, 0.06, 0.008, -0.095, rgb(0x303030), MAT.STONE, { ao: 1 }); B.aabb(-0.08, 0.006, -0.05, 0.08, 0.008, -0.045, rgb(0x303030), MAT.STONE, { ao: 1 }); B.aabb(-0.08, 0.006, 0.0, 0.03, 0.008, 0.005, rgb(0x303030), MAT.STONE, { ao: 1 }); });
  m.flareLit = one((B) => { B.cyl(0, 0, 0, 0.022, 0.022, 0.24, 6, rgb(0xd03020), MAT.STONE, { capTop: true }); B.sphere(0, 0.26, 0, 0.05, 0.07, 0.05, 6, 4, rgb(1, 0.6, 0.3), MAT.EMIT); });
  m.lamp = one((B) => { B.sphere(0, 0, 0, 0.1, 0.1, 0.1, 6, 4, rgb(1, 0.9, 0.7), MAT.EMIT); });
  m.tube = one((B) => { B.aabb(-0.6, -0.03, -0.07, 0.6, 0.0, 0.07, rgb(0.9, 0.95, 1), MAT.EMIT, { ao: 1 }); });
  m.flood = one((B) => { B.aabb(-0.26, -0.16, 0.12, 0.26, 0.16, 0.135, rgb(1, 0.96, 0.85), MAT.EMIT, { ao: 1 }); });
  m.redlamp = one((B) => { B.sphere(0, 0, 0, 0.09, 0.09, 0.09, 6, 4, rgb(1, 0.15, 0.1), MAT.EMIT); });
  m.screen = one((B) => { B.aabb(-0.5, -0.5, 0, 0.5, 0.5, 0.01, rgb(0.5, 0.9, 1), MAT.SCREEN, { ao: 1 }); });
  m.glowdisc = one((B) => { B.disc(0, 0.02, 0, 1, 18, rgb(1, 0.9, 0.6), MAT.EMIT); });
  return m;
}
