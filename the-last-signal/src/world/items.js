// Shared meshes for pickups, notes and thrown objects (drawn as dynamic instances).
import { Geo, M } from '../render/meshbuilder.js';
import { C } from './palette.js';
import { jerrycan, handRadio } from './props.js';

export function buildItemGeos() {
  const out = {};
  let g = new Geo(); // battery pack
  g.use(M.METAL, 0); g.box(0, 0.035, 0, 0.13, 0.07, 0.07, C.metalDark); g.use(M.GENERIC, 0); g.box(0, 0.035, 0, 0.07, 0.074, 0.074, C.amber); g.use(M.METAL, 0); g.box(0.07, 0.035, 0, 0.012, 0.03, 0.03, C.steel);
  out.battery = g;
  g = new Geo(); // medkit
  g.use(M.GENERIC, 0); g.box(0, 0.07, 0, 0.3, 0.14, 0.2, C.white); g.box(0, 0.142, 0, 0.12, 0.004, 0.04, C.red); g.box(0, 0.142, 0, 0.04, 0.004, 0.12, C.red); g.box(0, 0.07, 0.101, 0.3, 0.03, 0.004, C.red);
  out.medkit = g;
  g = new Geo(); handRadio(g, 0.6); out.decoy = g;
  g = new Geo(); jerrycan(g); out.fuel = g;
  g = new Geo(); g.use(M.GENERIC, 0); g.box(0, 0.006, 0, 0.09, 0.012, 0.055, C.white); g.box(0, 0.013, 0.012, 0.08, 0.002, 0.016, C.teal); g.use(M.EMERG, 0.3); g.box(-0.03, 0.013, -0.012, 0.012, 0.002, 0.012, C.amber); out.keycard = g;
  g = new Geo(); // relay fuse: ceramic cartridge
  g.use(M.BONE, 0); g.cyl(0, 0.02, 0, 0.16, 0.035, 0.035, 8, C.white, { caps: true }); g.use(M.METAL, 0); g.cyl(0, 0, 0, 0.035, 0.04, 0.04, 8, C.steel, { caps: true }); g.cyl(0, 0.165, 0, 0.035, 0.04, 0.04, 8, C.steel, { caps: true }); g.use(M.GENERIC, 0); g.cyl(0, 0.08, 0, 0.03, 0.037, 0.037, 8, C.amber);
  out.fuse = g;
  g = new Geo(); // note (paper sheet lying flat)
  g.use(M.GENERIC, 0); g.box(0, 0.004, 0, 0.21, 0.006, 0.29, C.paper); for (let i = 0; i < 6; i++) g.box(-0.01, 0.0075, -0.1 + i * 0.035, 0.15 - (i % 3) * 0.02, 0.001, 0.008, [0.25, 0.25, 0.3]);
  out.note = g;
  g = new Geo(); // signal flare (burning)
  g.use(M.GENERIC, 0); g.cyl(0, 0, 0, 0.26, 0.02, 0.02, 6, C.red, { caps: true }); g.use(M.EMERG, 1); g.cyl(0, 0.26, 0, 0.12, 0.03, 0.0, 6, [1, 0.5, 0.3]);
  out.flare = g;
  return out;
}
