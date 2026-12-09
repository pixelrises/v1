// Ridge trail and the helipad bowl (evacuation zone).
import { M, box, cylinder, lathe, card, T, UVMODE, EMISSIVE, Geo } from '../../render/geometry.js';
import * as P from '../props.js';
import { TRAIL, TRAIL_INFO, PLATEAU, HELIPAD } from '../layout.js';
import { mulberry32 } from '../../core/noise.js';

export function buildRidge(b) {
  const t = b.terrain; const rng = mulberry32(808);
  // trail markers: short posts with reflective caps every ~12 m, alternating sides
  let side = 1;
  for (let s = 8; s < TRAIL_INFO.total - 4; s += 12) {
    let seg = TRAIL_INFO.segs[0];
    for (const sg of TRAIL_INFO.segs) if (s <= sg.s0 + sg.l) { seg = sg; break; }
    const k = (s - seg.s0) / seg.l;
    const x = seg.a[0] + (seg.b[0] - seg.a[0]) * k, z = seg.a[1] + (seg.b[1] - seg.a[1]) * k;
    const dx = seg.b[0] - seg.a[0], dz = seg.b[1] - seg.a[1]; const l = Math.hypot(dx, dz);
    const px = x + (-dz / l) * 2.6 * side, pz = z + (dx / l) * 2.6 * side;
    const y = t.heightAt(px, pz);
    b.place({ o: cylinder(0.07, 0.07, 1.1, 6, M.WOOD, [0.6, 0.5, 0.4]) }, [px, y - 0.1, pz]);
    b.place({ o: box(0.08, 0.15, 0.03, M.PLAIN, [1.4, 0.4, 0.2]) }, [px, y + 0.85, pz]);
    b.col.addCylinder(px, pz, 0.1, y - 0.5, y + 1.0, { navIgnore: true });
    side = -side;
  }
  // boulders along the gorge edges
  const rockP = [P.rock(1201, 1.4), P.rock(1202, 1.9), P.rock(1203, 1.1)];
  for (let i = 0; i < 40; i++) {
    const s = rng() * TRAIL_INFO.total;
    let seg = TRAIL_INFO.segs[0];
    for (const sg of TRAIL_INFO.segs) if (s <= sg.s0 + sg.l) { seg = sg; break; }
    const k = (s - seg.s0) / seg.l;
    const x = seg.a[0] + (seg.b[0] - seg.a[0]) * k, z = seg.a[1] + (seg.b[1] - seg.a[1]) * k;
    const dx = seg.b[0] - seg.a[0], dz = seg.b[1] - seg.a[1]; const l = Math.hypot(dx, dz);
    const sd = rng() < 0.5 ? -1 : 1; const off = 4.5 + rng() * 2;
    const px = x + (-dz / l) * off * sd, pz = z + (dx / l) * off * sd;
    const sc = 0.8 + rng() * 0.8;
    b.place(rockP[i % 3], [px, t.heightAt(px, pz) - 0.4, pz], rng() * 6, sc);
  }

  // ---------- helipad bowl ----------
  const hx = HELIPAD.x, hz = HELIPAD.z, hy = PLATEAU.h;
  b.addGeo(cylinder(9, 9.2, 0.3, 40, M.CONCRETE, [0.75, 0.75, 0.72]), T([hx, hy - 0.15, hz]));
  b.col.addBox(hx, hy - 0.05, hz, 12.6, 0.3, 12.6, Math.PI / 4, { surface: 'concrete' });
  b.col.addBox(hx, hy - 0.05, hz, 12.6, 0.3, 12.6, 0, { surface: 'concrete' });
  const paint = [0.95, 0.8, 0.2];
  // painted ring (segments) and "H"
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    b.place({ o: box(1.5, 0.02, 0.35, M.PLAIN, paint) }, [hx + Math.cos(a) * 7.4, hy + 0.02, hz + Math.sin(a) * 7.4], -a + Math.PI / 2);
  }
  b.place({ o: box(0.7, 0.02, 5, M.PLAIN, paint) }, [hx - 1.6, hy + 0.02, hz]);
  b.place({ o: box(0.7, 0.02, 5, M.PLAIN, paint) }, [hx + 1.6, hy + 0.02, hz]);
  b.place({ o: box(2.6, 0.02, 0.7, M.PLAIN, paint) }, [hx, hy + 0.02, hz]);
  // perimeter lights (lit by the beacon)
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const x = hx + Math.cos(a) * 9.6, z = hz + Math.sin(a) * 9.6;
    b.place({ o: cylinder(0.1, 0.12, 0.35, 8, M.METAL, [0.3, 0.3, 0.3]) }, [x, hy, z]);
    b.group('beacon').append(cylinder(0.09, 0.09, 0.12, 8, M.PLAIN | EMISSIVE, [0.2, 1.0, 0.35]), T([x, hy + 0.35, z]));
    b.glow([x, hy + 0.45, z], [0.2, 1.0, 0.35], 0.7, 1.2, 'beacon');
  }
  b.light([hx, hy + 2.5, hz], [0.3, 1.0, 0.45], 18, 2.4, 'beacon');
  // beacon console in a small concrete hut at the bowl edge
  const bx = hx - 12.5, bz = hz + 7;
  const by = t.heightAt(bx, bz);
  b.solid(bx, by + 1.25, bz - 1.3, 3.2, 2.5, 0.25, 0, M.CONCRETE, [0.6, 0.62, 0.58]);
  b.solid(bx - 1.6, by + 1.25, bz, 0.25, 2.5, 2.6, 0, M.CONCRETE, [0.6, 0.62, 0.58]);
  b.solid(bx + 1.6, by + 1.25, bz, 0.25, 2.5, 2.6, 0, M.CONCRETE, [0.6, 0.62, 0.58]);
  b.solid(bx, by + 2.6, bz, 3.6, 0.2, 3.0, 0, M.RUST, [0.5, 0.5, 0.5]);
  b.place({ o: box(1.0, 1.1, 0.5, M.METAL, [0.55, 0.15, 0.1], { bottom: true }) }, [bx, by, bz - 0.95]);
  b.col.addBox(bx, by + 0.55, bz - 0.95, 1.0, 1.1, 0.5);
  b.anchor('beacon', [bx, by + 1.0, bz - 0.6], 0);
  b.group('beaconLed').append(box(0.08, 0.08, 0.02, M.PLAIN | EMISSIVE, [1, 0.2, 0.05]), T([bx + 0.3, by + 0.95, bz - 0.69]));
  // windsock
  const wx = hx + 11, wz = hz - 8, wy = t.heightAt(wx, wz);
  b.place({ o: cylinder(0.06, 0.05, 5, 6, M.METAL, [0.7, 0.7, 0.7]) }, [wx, wy, wz]);
  b.place({ o: cylinder(0.3, 0.12, 1.6, 10, M.FABRIC, [1.4, 0.5, 0.15], { caps: false }) }, [wx, wy + 4.8, wz], 0.8, 1, 0, -1.35);
  b.col.addCylinder(wx, wz, 0.1, wy, wy + 5);
  // supply crates
  b.place(P.crate(1.0), [hx + 9, t.heightAt(hx + 9, hz + 9), hz + 9], 0.3); b.col.addCylinder(hx + 9.5, hz + 9.5, 0.8, hy - 1, hy + 1);
  b.place(P.barrel([0.5, 0.2, 0.15]), [hx + 10.5, t.heightAt(hx + 10.5, hz + 8), hz + 8]);
  b.anchor('helipad', [hx, hy, hz]);
  b.zones.push({ id: 'helipad', x: hx, z: hz, r: PLATEAU.r });
}
