// Forest, road and roadside set dressing: vegetation scatter, the stalled truck, the crashed survey van,
// the survey camp, the hunting stand, the fallen tree, power line and signage.
import { M, box, cylinder, card, tube, sagPoints, sphere, T, UVMODE, EMISSIVE, Geo } from '../../render/geometry.js';
import * as P from '../props.js';
import { mulberry32, fbm } from '../../core/noise.js';
import { MAP, ROAD_INFO, COMPOUND, SPOTS, PLATEAU, TRAIL_INFO, closestOnPolyline, inRect, exitMouth } from '../layout.js';

function signPost(b, x, z, ry, mat, w = 1.4, h = 1.1, postH = 1.4) {
  const y = b.terrain.heightAt(x, z);
  b.place({ o: cylinder(0.06, 0.06, postH + h, 6, M.WOOD, [0.6, 0.5, 0.4]) }, [x, y, z], ry);
  const g = box(w, h, 0.05, mat | UVMODE, [1, 1, 1]);
  // UV: map the whole face 0..1
  for (let i = 0; i < g.uv.length; i += 2) { g.uv[i] = g.uv[i] / w; g.uv[i + 1] = 1 - g.uv[i + 1] / h; }
  b.addGeo(g, T([x, y + postH + h / 2, z + 0.0], ry));
  b.col.addCylinder(x, z, 0.12, y, y + postH + h);
}
export { signPost };

export function buildForest(b) {
  const t = b.terrain; const col = b.col;
  const rng = mulberry32(2024);
  const gy = (x, z) => t.heightAt(x, z);

  // ---------- prebuilt variants ----------
  const spruces = [0, 1, 2, 3, 4, 5].map((i) => P.spruce(100 + i, 12 + i * 1.3));
  const deads = [0, 1, 2].map((i) => P.deadTree(200 + i, 9 + i * 2));
  const pales = [0, 1].map((i) => P.deadTree(300 + i, 10 + i * 3, true));
  const bushes = [0, 1, 2, 3].map((i) => P.bush(400 + i, 0.8 + i * 0.15));
  const ferns = [0, 1, 2].map((i) => P.fern(500 + i, 0.9 + i * 0.2));
  const grasses = [0, 1].map((i) => P.grassTuft(600 + i, 0.9 + i * 0.3));
  const rocks = [0, 1, 2, 3, 4].map((i) => P.rock(700 + i, 0.8 + i * 0.35));

  const camp = SPOTS.camp, stand = SPOTS.huntStand;
  const mouth = exitMouth();
  const clear = (x, z, margin) => {
    if (x < MAP.minX + 3 || x > MAP.maxX - 3 || z < MAP.minZ + 3 || z > MAP.maxZ - 3) return false;
    if (closestOnPolyline(ROAD_INFO, x, z).d < 5.2 + margin) return false;
    if (inRect(COMPOUND, x, z, 3.5 + margin)) return false;
    if (Math.hypot(x - camp[0], z - camp[1]) < 10 + margin) return false;
    if (Math.hypot(x - stand[0], z - stand[1]) < 5 + margin) return false;
    if (Math.hypot(x - SPOTS.truck[0], z - SPOTS.truck[1]) < 7) return false;
    if (Math.hypot(x - SPOTS.van[0], z - SPOTS.van[1]) < 5) return false;
    if (closestOnPolyline(TRAIL_INFO, x, z).d < 4.2 + margin) return false;
    if (Math.hypot(x - PLATEAU.x, z - PLATEAU.z) < PLATEAU.r + 2 + margin) return false;
    if (Math.hypot(x - mouth.x, z - mouth.z) < 6) return false;
    if (x > 9 && x < 26 && z > -36 && z < -24) return false; // transformer yard
    return true;
  };
  const slopeOK = (x, z, lim) => t.normalAt(x, z)[1] > lim;

  // ---------- trees (jittered grid + density noise) ----------
  const cell = 6.5;
  let treeCount = 0;
  for (let z = MAP.minZ + 4; z < MAP.maxZ - 4; z += cell) for (let x = MAP.minX + 4; x < MAP.maxX - 4; x += cell) {
    const px = x + rng() * cell, pz = z + rng() * cell;
    const dens = 0.45 + fbm(px * 0.02, pz * 0.02, 3, 91) * 0.6;
    if (rng() > dens) continue;
    if (!clear(px, pz, 0) || !slopeOK(px, pz, 0.8)) continue;
    const y = gy(px, pz) - 0.15;
    const r = rng();
    let p, rad = 0.32;
    if (r < 0.74) p = spruces[Math.floor(rng() * spruces.length)];
    else if (r < 0.92) { p = deads[Math.floor(rng() * deads.length)]; rad = 0.28; }
    else { p = pales[Math.floor(rng() * pales.length)]; rad = 0.28; }
    const s = 0.8 + rng() * 0.45;
    b.place(p, [px, y, pz], rng() * Math.PI * 2, s);
    col.addCylinder(px, pz, rad * s, y, y + 12, { surface: 'wood' });
    treeCount++;
  }
  b.stats = { ...(b.stats || {}), trees: treeCount };

  // ---------- undergrowth ----------
  for (let i = 0; i < 5200; i++) {
    const x = MAP.minX + 6 + rng() * (MAP.maxX - MAP.minX - 12), z = MAP.minZ + 6 + rng() * (MAP.maxZ - MAP.minZ - 12);
    if (!clear(x, z, -1.5) || !slopeOK(x, z, 0.82)) continue;
    const y = gy(x, z);
    const near = closestOnPolyline(ROAD_INFO, x, z).d < 40 || Math.hypot(x - camp[0], z - camp[1]) < 40 || inRect(COMPOUND, x, z, 40);
    const r = rng();
    if (r < 0.26) { b.place(ferns[i % ferns.length], [x, y - 0.05, z], rng() * 6, 0.8 + rng() * 0.6); }
    else if (r < 0.42) { b.place(grasses[i % grasses.length], [x, y - 0.03, z], rng() * 6, 0.8 + rng() * 0.5); }
    else if (r < 0.52 && near) { b.place(bushes[i % bushes.length], [x, y - 0.1, z], rng() * 6, 0.8 + rng() * 0.5); }
    else if (r < 0.56) {
      const s = 0.6 + rng() * 1.0; b.place(rocks[i % rocks.length], [x, y - 0.25 * s, z], rng() * 6, s);
      if (s > 0.9) col.addCylinder(x, z, 0.9 * s, y - 1, y + 0.9 * s, { surface: 'concrete' });
    } else if (r < 0.575) {
      const ry = rng() * Math.PI; b.place(P.log(i, 4 + rng() * 4), [x, y, z], ry);
    } else if (r < 0.595) { b.place(P.stump(i), [x, y - 0.05, z], rng() * 6); col.addCylinder(x, z, 0.42, y, y + 0.7, { navIgnore: true }); }
  }
  // roadside grass and ferns hugging the asphalt edge (reads the road at night)
  for (let s = 4; s < ROAD_INFO.total - 4; s += 1.6) {
    const pt = b._roadPoint(s), p2 = b._roadPoint(s + 1);
    let nx = -(p2[1] - pt[1]), nz = p2[0] - pt[0]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    for (const side of [-1, 1]) {
      const off = side * (4.1 + rng() * 1.6); const x = pt[0] + nx * off, z = pt[1] + nz * off;
      if (inRect(COMPOUND, x, z, 2)) continue;
      b.place(rng() < 0.6 ? grasses[0] : ferns[1], [x, gy(x, z) - 0.04, z], rng() * 6, 0.7 + rng() * 0.6);
    }
  }

  buildTruck(b); buildVan(b); buildCamp(b); buildHuntStand(b); buildFallenTree(b, spruces[2]); buildPowerLine(b);
  signPost(b, SPOTS.campSign[0], SPOTS.campSign[1], -Math.PI / 2, M.SIGN_CAMP);
}

function buildTruck(b) {
  const [x, z] = SPOTS.truck; const y = b.terrain.heightAt(x, z);
  const ry = 0.05;
  b.place(P.pickupTruck([0.25, 0.3, 0.32]), [x, y, z], ry);
  b.solid(x, y + 1.1, z, 2.05, 2.0, 5.3, ry, M.METAL, [1, 1, 1], { noRender: true, surface: 'metal' });
  // hazard lights (blinking group)
  const hz = b.group('hazard');
  for (const [lx, lz] of [[-0.85, 2.63], [0.85, 2.63], [-0.9, -2.47], [0.9, -2.47]]) hz.append(box(0.16, 0.1, 0.04, M.PLAIN | EMISSIVE, [1.0, 0.45, 0.05]), T([x + lx, y + 1.0, z + lz], ry));
  b.light([x, y + 1.2, z + 3.3], [1.0, 0.5, 0.12], 9, 2.2, 'hazard');
  b.light([x, y + 1.2, z - 3.1], [1.0, 0.5, 0.12], 9, 2.2, 'hazard');
  b.anchor('truckDoor', [x - 1.15, y + 1.0, z + 0.2], Math.PI / 2);
  b.anchor('truckBed', [x + 0.2, y + 1.5, z + 1.9]);
  b.zones.push({ id: 'truck', x, z, r: 6 });
  // traffic cone and reflective triangle behind the truck
  b.place({ o: cylinder(0.18, 0.02, 0.55, 8, M.PLAIN, [0.9, 0.25, 0.05]) }, [x - 0.5, y + 0.06, z + 6]);
}

function buildVan(b) {
  const [x, z] = SPOTS.van; const y = b.terrain.heightAt(x, z) - 0.2;
  const ry = 0.55;
  b.place(P.van(), [x, y, z], ry, 1, 0.04, -0.07);
  b.solid(x, y + 1.4, z, 2.1, 2.6, 6.2, ry, M.METAL, [1, 1, 1], { noRender: true, surface: 'metal' });
  // open sliding door
  b.place({ o: box(0.06, 1.7, 1.3, M.METAL, [0.78, 0.78, 0.74]) }, [x - 1.3 * Math.cos(ry) + 0.6, y + 1.3, z + 1.3 * Math.sin(ry) + 0.4], ry + 0.15);
  // scattered gear
  b.place(P.crate(0.5), [x - 2.0, b.terrain.heightAt(x - 2, z + 1) - 0.05, z + 1.0], 0.4);
  b.place({ o: P.ITEM_MODELS.note() }, [x - 2.4, b.terrain.heightAt(x - 2.4, z - 0.6) + 0.02, z - 0.6], 0.2);
  b.anchor('vanSeat', [x - 1.9, b.terrain.heightAt(x - 1.9, z + 1.0) + 0.5, z + 1.0]);
  b.anchor('vanGround', [x - 2.6, b.terrain.heightAt(x - 2.6, z - 1.4) + 0.05, z - 1.4]);
  // the tree it hit
  const tx = x - 2.6 * Math.sin(ry) * -1, tz = z - 3.6;
  b.place(P.spruce(888, 15), [tx, b.terrain.heightAt(tx, tz) - 0.2, tz], 1.2);
  b.col.addCylinder(tx, tz, 0.4, -5, 15);
  // weak flickering interior light (battery dying)
  b.light([x, y + 1.9, z + 0.5], [0.85, 0.9, 1.0], 6, 0.9, 'vanlight', { flicker: 0.6 });
}

function buildCamp(b) {
  const [cx, cz] = SPOTS.camp; const t = b.terrain; const gy = (x, z) => t.heightAt(x, z);
  const place = (p, dx, dz, ry = 0, s = 1) => b.place(p, [cx + dx, gy(cx + dx, cz + dz), cz + dz], ry, s);
  place(P.tent(false), -3.5, -3, 0.3); b.solid(cx - 3.5, gy(cx - 3.5, cz - 3) + 0.75, cz - 3, 2.7, 1.5, 2.3, 0.3, M.FABRIC, [1, 1, 1], { noRender: true, surface: 'wood' });
  place(P.tent(true), 3.2, -4, -0.6); b.solid(cx + 3.2, gy(cx + 3.2, cz - 4) + 0.75, cz - 4, 2.7, 1.5, 2.3, -0.6, M.FABRIC, [1, 1, 1], { noRender: true });
  place(P.campfire(), 0, 1);
  place(P.foldingTable(), 2.5, 2.5, 0.2); b.solid(cx + 2.5, gy(cx + 2.5, cz + 2.5) + 0.37, cz + 2.5, 1.2, 0.74, 0.7, 0.2, M.PLAIN, [1, 1, 1], { noRender: true, surface: 'metal', walkable: false });
  place(P.chair(), 1.5, 3.4, 2.6); place(P.chair(), 3.6, 1.6, 1.2, 1);
  const ty = gy(cx + 2.5, cz + 2.5) + 0.76;
  b.place(P.lantern(), [cx + 2.1, ty, cz + 2.4]);
  b.place(P.radioSet(), [cx + 2.9, ty, cz + 2.6], -0.3);
  b.light([cx + 2.1, ty + 0.35, cz + 2.4], [1.0, 0.62, 0.3], 11, 2.6, 'camp', { flicker: 0.15 });
  b.glow([cx + 2.1, ty + 0.12, cz + 2.4], [1.0, 0.6, 0.25], 0.5, 0.6, 'camp');
  b.sounds.push({ kind: 'radioStatic', pos: [cx + 2.9, ty + 0.2, cz + 2.6] });
  b.anchor('campTable', [cx + 2.4, ty + 0.01, cz + 2.7]);
  b.anchor('campTent', [cx - 3.2, gy(cx - 3.2, cz - 2.3) + 0.1, cz - 2.2]);
  b.anchor('campCrate', [cx - 1.2, gy(cx - 1.2, cz + 4.2) + 0.62, cz + 4.2]);
  place(P.crate(0.6), -1.2, 4.2, 0.3); b.solid(cx - 1.2, gy(cx - 1.2, cz + 4.2) + 0.3, cz + 4.2, 0.6, 0.6, 0.6, 0.3, M.WOOD, [1, 1, 1], { noRender: true, surface: 'wood' });
  place(P.barrel([0.25, 0.32, 0.25]), -2.4, 5.0);
  place(P.log(9, 3), -0.8, -0.8, 1.3);
  // clothesline between two trees with a hanging jacket
  const a = [cx - 6, gy(cx - 6, cz + 2) + 1.9, cz + 2], c = [cx - 6, gy(cx - 6, cz + 7) + 1.9, cz + 7];
  b.addGeo(tube(sagPoints(a, c, 0.25, 8), 0.01, 3, M.PLAIN, [0.6, 0.6, 0.55]), T([0, 0, 0]));
  b.place({ o: box(0.05, 0.7, 0.6, M.FABRIC, [0.8, 0.45, 0.15]) }, [cx - 6, gy(cx - 6, cz + 4.5) + 1.35, cz + 4.5]);
  b.zones.push({ id: 'camp', x: cx, z: cz, r: 11 });
}

function buildHuntStand(b) {
  const [x, z] = SPOTS.huntStand; const y = b.terrain.heightAt(x, z);
  const H = 1.6;
  for (const dx of [-1.2, 1.2]) for (const dz of [-1.2, 1.2]) b.solid(x + dx, y + (H + 1.1) / 2, z + dz, 0.16, H + 1.1, 0.16, 0, M.WOOD, [0.6, 0.5, 0.4], { surface: 'wood' });
  b.solid(x, y + H, z, 2.6, 0.12, 2.6, 0, M.WOOD, [0.7, 0.6, 0.45], { surface: 'wood' });
  b.navFloor(x - 1.3, x + 1.3, z - 1.3, z + 1.3, y + H + 0.06);
  // railing on 3 sides
  b.solid(x, y + H + 0.6, z - 1.25, 2.6, 0.08, 0.08, 0, M.WOOD, [0.6, 0.5, 0.4], { surface: 'wood' });
  b.solid(x - 1.25, y + H + 0.6, z, 0.08, 0.08, 2.6, 0, M.WOOD, [0.6, 0.5, 0.4], { surface: 'wood' });
  b.solid(x + 1.25, y + H + 0.6, z, 0.08, 0.08, 2.6, 0, M.WOOD, [0.6, 0.5, 0.4], { surface: 'wood' });
  b.solid(x, y + H + 0.3, z - 1.25, 2.6, 0.6, 0.04, 0, M.WOOD, [0.5, 0.42, 0.32], { surface: 'wood' });
  // steps up the south side
  for (let i = 0; i < 6; i++) {
    const sy = y + (i + 1) * (H / 7);
    b.solid(x, sy - 0.05, z + 1.5 + (5 - i) * 0.32, 1.0, 0.1, 0.32, 0, M.WOOD, [0.65, 0.55, 0.42], { surface: 'wood' });
  }
  // roof
  b.place({ o: box(2.9, 0.08, 2.9, M.RUST, [0.6, 0.6, 0.6]) }, [x, y + H + 2.1, z], 0, 1, 0.08);
  b.anchor('standFloor', [x - 0.6, y + H + 0.07, z - 0.5]);
  b.anchor('standFloor2', [x + 0.7, y + H + 0.07, z - 0.3]);
  b.place(P.crate(0.5), [x + 0.6, y + H + 0.06, z - 0.6], 0.3);
}

function buildFallenTree(b, spruceP) {
  const [x, z] = SPOTS.fallenTree; const t = b.terrain;
  const y = t.heightAt(x, z);
  const L = 17, cy = y + 1.42;
  // trunk lying across the road (east-west), roots east, crown west
  b.addGeo(cylinder(0.48, 0.3, L, 10, M.BARK, [0.8, 0.75, 0.7]), T([x + L / 2 - 1, cy, z], 0, 1, 0, Math.PI / 2));
  b.col.addBox(x - 0.5 + 1.5, cy, z, L - 3, 0.5, 0.9, 0, { surface: 'wood', navIgnore: true });
  // root ball (east)
  const rx = x + L / 2 - 0.5;
  b.place(P.rock(55, 1.0, M.GROUND), [rx, t.heightAt(rx, z) + 0.2, z], 0, [1, 1.6, 1.5]);
  b.addGeo(sphere(1.5, 9, 6, M.GROUND, [0.8, 0.7, 0.6], (d) => 0.7 + fbm(d[0] * 3, d[2] * 3 + d[1], 3, 7) * 0.6), T([rx + 0.4, cy, z], 0, [0.6, 1.2, 1.3]));
  b.col.addBox(rx + 0.3, cy, z, 1.6, 3.2, 3.4, 0, { surface: 'dirt' });
  // supporting stump/rock under the trunk (west side of road)
  b.place(P.rock(56, 1.0), [x - 5.2, t.heightAt(x - 5.2, z) - 0.2, z + 0.3], 0, [1, 1.2, 1]);
  b.col.addCylinder(x - 5.2, z + 0.3, 1.0, y - 1, y + 1.05, { navIgnore: true });
  // crown branches (west)
  const crown = P.spruce(77, 10);
  b.add(crown, T([x - L / 2 + 2, cy - 0.3, z], 0.3, 0.9, 0, Math.PI / 2 + 0.05));
  b.col.addBox(x - L / 2 - 1.5, y + 1.5, z, 7, 3, 4, 0, { surface: 'wood' });
  // dense brush on both sides to make the crawl the obvious route
  const bushP = P.bush(901, 1.3);
  for (let i = 0; i < 7; i++) {
    for (const side of [-1, 1]) {
      const bx = x + side * (6 + i * 0.9), bz = z + (i % 3 - 1) * 1.6;
      b.place(bushP, [bx, t.heightAt(bx, bz) - 0.1, bz], i * 1.3, 1.1);
    }
  }
  b.anchor('fallenTree', [x, y, z]);
}

function buildPowerLine(b) {
  const t = b.terrain; const poles = [];
  for (let s = 6; s < ROAD_INFO.total - 10; s += 30) {
    const pt = b._roadPoint(s), p2 = b._roadPoint(s + 2);
    let nx = -(p2[1] - pt[1]), nz = p2[0] - pt[0]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    const x = pt[0] - nx * 6.4, z = pt[1] - nz * 6.4; const y = t.heightAt(x, z);
    const ry = Math.atan2(nx, nz);
    const lean = (Math.sin(s * 0.37) * 0.04);
    b.place(P.woodPole(9), [x, y - 0.2, z], ry, 1, lean, 0);
    b.col.addCylinder(x, z, 0.2, y - 1, y + 9);
    poles.push({ x, y: y - 0.2 + 8.45, z, ry });
  }
  for (let i = 0; i < poles.length - 1; i++) {
    const a = poles[i], c = poles[i + 1];
    for (const k of [-0.9, 0, 0.9]) {
      const ax = a.x + Math.cos(a.ry) * k, az = a.z - Math.sin(a.ry) * k, cx = c.x + Math.cos(c.ry) * k, cz = c.z - Math.sin(c.ry) * k;
      b.addGeo(tube(sagPoints([ax, a.y, az], [cx, c.y, cz], 1.1, 12), 0.018, 3, M.PLAIN, [0.05, 0.05, 0.05]), T([0, 0, 0]));
    }
  }
  // the last span hangs broken toward the ground
  const last = poles[poles.length - 1];
  b.addGeo(tube([[last.x, last.y, last.z], [last.x + 2, last.y - 4, last.z - 3], [last.x + 3, t.heightAt(last.x + 3, last.z - 5) + 0.05, last.z - 5]], 0.02, 3, M.PLAIN, [0.05, 0.05, 0.05]), T([0, 0, 0]));
}
