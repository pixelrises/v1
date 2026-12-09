import { MeshBuilder, MAT } from './builder.js';
// Dôme de ciel (sphère inversée centrée caméra)
export function buildSky() {
  const B = new MeshBuilder(0); B.use(0, 0); B.sphere(0, 0, 0, 150, 150, 150, 24, 14, [1, 1, 1], MAT.SKY);
  return B.finalize()[0];
}
