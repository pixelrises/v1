// Sub-level B2: corridors, the flooded maintenance cistern (the creature's lair), the relay chamber,
// storage, and the service stairs that climb to the ridge trail.
import { M, box, cylinder, tube, sagPoints, sphere, T, UVMODE, EMISSIVE } from '../../render/geometry.js';
import * as P from '../props.js';
import { UG, exitMouth, HOLES } from '../layout.js';
import { mulberry32 } from '../../core/noise.js';

const WC = [0.62, 0.63, 0.6];

function room(b, r, h, open = {}, opts = {}) {
  const fy = UG.floorY; const mat = opts.mat ?? M.CONCRETE, c = opts.color ?? WC;
  const { minX, maxX, minZ, maxZ } = r;
  b.solid((minX + maxX) / 2, fy - 0.15, (minZ + maxZ) / 2, maxX - minX + 0.5, 0.3, maxZ - minZ + 0.5, 0, opts.floorMat ?? M.CONCRETE, opts.floorColor ?? [0.55, 0.55, 0.53], { surface: opts.surface || 'concrete' });
  b.solid((minX + maxX) / 2, fy + h + 0.15, (minZ + maxZ) / 2, maxX - minX + 0.5, 0.3, maxZ - minZ + 0.5, 0, M.CONCRETE, [0.45, 0.45, 0.44], { noCollide: false });
  b.navFloor(minX, maxX, minZ, maxZ, fy);
  const w = (side) => (open[side] === true ? null : open[side] || []);
  if (w('s')) b.wallWithOpenings('x', maxZ, minX, maxX, fy, h, w('s'), 0.3, mat, c);
  if (w('n')) b.wallWithOpenings('x', minZ, minX, maxX, fy, h, w('n'), 0.3, mat, c);
  if (w('w')) b.wallWithOpenings('z', minX, minZ, maxZ, fy, h, w('w'), 0.3, mat, c);
  if (w('e')) b.wallWithOpenings('z', maxX, minZ, maxZ, fy, h, w('e'), 0.3, mat, c);
}

function emergencyLight(b, x, y, z, ry = 0) {
  b.group('ug').append(box(0.28, 0.12, 0.1, M.PLAIN | EMISSIVE, [1, 0.12, 0.05]), T([x, y, z], ry));
  // housing frame and wire guard (symmetric, so it reads the same whichever wall it is on)
  const dark = [0.16, 0.16, 0.17];
  b.addGeo(box(0.36, 0.2, 0.06, M.METAL, dark), T([x, y, z], ry));
  for (const d of [-0.058, 0.058]) for (const oy of [-0.035, 0.035]) b.addGeo(box(0.32, 0.014, 0.014, M.METAL, dark), T([x + Math.sin(ry) * d, y + oy, z + Math.cos(ry) * d], ry));
  b.light([x, y - 0.3, z], [1.0, 0.22, 0.12], 8, 0.85, 'ug', { flicker: 0.12 });
}

export function buildUnderground(b) {
  const R = UG.rooms; const fy = UG.floorY; const h = UG.height;
  room(b, R.corridorN, h, { s: [[19.3, 22.7, 0, h]], n: true });
  room(b, R.junction, h, { s: [[19, 23, 0, h]], n: [[19.5, 22.5, 0, h]], w: [[-143.5, -140.5, 0, h]], e: [[-143.5, -140.5, 0, h]] });
  room(b, R.westHall, h, { w: true, e: true });
  room(b, R.lair, 4.6, { e: [[-143.5, -140.5, 0, h]] }, { floorMat: M.WET, floorColor: [0.5, 0.5, 0.5], surface: 'water', color: [0.5, 0.52, 0.48] });
  room(b, R.eastHall, h, { w: true, e: true });
  room(b, R.relay, 5.2, { w: [[-143.5, -140.5, 0, h]], e: [[-139.5, -136.5, 0, 2.6]] });
  room(b, R.northHall, h, { n: true, s: true });
  room(b, R.storage, h, { s: [[19.5, 22.5, 0, h]] });
  room(b, R.exitHall, 3.0, { w: true, e: true });
  // header between the corridor ceiling and the taller stair tunnel
  b.solid(21, fy + h + 1.15, UG.stairZ1 - 0.15, 4.4, 2.3, 0.3, 0, M.CONCRETE, WC);

  // ---------- corridor dressing ----------
  const rng = mulberry32(55);
  for (const x of [19.25, 22.75]) b.addGeo(tube([[x, fy + 2.9, -114.2], [x, fy + 2.9, -137.8]], 0.08, 6, M.RUST, [0.5, 0.5, 0.5]), T([0, 0, 0]));
  b.addGeo(tube([[22.7, fy + 2.5, -114.2], [22.7, fy + 2.5, -137.8]], 0.05, 5, M.METAL, [0.3, 0.45, 0.3]), T([0, 0, 0]));
  for (let z = -118; z > -138; z -= 7) emergencyLight(b, 19.2, fy + 2.6, z, Math.PI / 2);
  emergencyLight(b, 21, fy + 3.2, -142);
  emergencyLight(b, 21, fy + 3.2, -153);
  emergencyLight(b, 10, fy + 3.2, -142);
  emergencyLight(b, 28.5, fy + 3.2, -142);
  for (const [x, z] of [[20.2, -123], [21.8, -131], [21, -141]]) b.place({ o: box(1.6, 0.01, 1.2, M.WET, [0.8, 0.8, 0.8]) }, [x, fy + 0.01, z], rng() * 3);
  b.place(P.locker([0.35, 0.4, 0.38]), [22.3, fy, -127.5], -Math.PI / 2, 1, 0, 0.0);
  b.solid(22.3, fy + 0.95, -127.5, 0.55, 1.9, 0.6, 0, M.METAL, [1, 1, 1], { noRender: true, walkable: false });
  b.hidingSpots.push({ id: 'lockerTunnel', pos: [22.3, fy, -127.5], ry: -Math.PI / 2, exit: [21.4, -127.5] });
  b.place({ o: box(0.04, 0.9, 1.2, M.SIGN_RELAY | UVMODE, [1, 1, 1], { fit: true }) }, [24.83, fy + 1.7, -139.2], Math.PI);
  b.anchor('corridorFloor', [20.0, fy + 0.02, -133.5]);

  // ---------- the lair (flooded cistern) ----------
  const L = R.lair;
  b.place({ o: box(L.maxX - L.minX, 0.02, L.maxZ - L.minZ, M.WET, [0.35, 0.4, 0.42]) }, [(L.minX + L.maxX) / 2, fy + 0.12, (L.minZ + L.maxZ) / 2]);
  for (const [x, z] of [[-5, -136], [-5, -146], [-12, -136], [-12, -146]]) b.solid(x, fy + 2.3, z, 0.8, 4.6, 0.8, 0, M.CONCRETE, [0.5, 0.5, 0.48]);
  // nest: tangled cable, torn clothing, bones, the chief's helmet and radio
  const nx = -10, nz = -141.5;
  for (let i = 0; i < 26; i++) {
    const a = rng() * Math.PI * 2, r = 1.2 + rng() * 1.6;
    const p0 = [nx + Math.cos(a) * r, fy + 0.15, nz + Math.sin(a) * r];
    const p1 = [nx + Math.cos(a + 1.2) * r * 0.8, fy + 0.15 + rng() * 0.6, nz + Math.sin(a + 1.2) * r * 0.8];
    b.addGeo(tube(sagPoints(p0, p1, -0.3, 6), 0.03 + rng() * 0.03, 4, M.PLAIN, [0.06, 0.06, 0.06]), T([0, 0, 0]));
  }
  for (let i = 0; i < 9; i++) b.place({ o: cylinder(0.03, 0.025, 0.4 + rng() * 0.4, 5, M.BONE, [0.9, 0.86, 0.78]) }, [nx + (rng() - 0.5) * 3, fy + 0.18, nz + (rng() - 0.5) * 3], rng() * 6, 1, Math.PI / 2, 0);
  b.place({ o: box(0.5, 0.06, 0.7, M.FABRIC, [0.9, 0.5, 0.15]) }, [nx + 1.1, fy + 0.17, nz + 0.6], 0.7);
  b.place({ o: box(0.4, 0.06, 0.5, M.FABRIC, [0.2, 0.25, 0.4]) }, [nx - 1.0, fy + 0.17, nz - 0.4], -0.4);
  b.place({ o: sphere(0.16, 8, 5, M.PLAIN, [0.95, 0.85, 0.1]) }, [nx + 0.4, fy + 0.2, nz - 0.9], 0, [1, 0.7, 1.1]);
  b.place(P.radioSet(), [nx - 0.6, fy + 0.15, nz + 1.2], 2.3, 0.6);
  b.sounds.push({ kind: 'radioStatic', pos: [nx - 0.6, fy + 0.4, nz + 1.2], group: 'ug' });
  b.anchor('lairNest', [nx + 0.2, fy + 0.18, nz + 0.4]);
  b.anchor('lairCenter', [nx, fy, nz]);
  // collapsed west end
  const rockP = P.rock(901, 1.3);
  for (let i = 0; i < 6; i++) b.place(rockP, [L.minX + 1 + rng() * 2, fy, -148 + i * 3], rng() * 6, 0.9 + rng() * 0.6);
  b.col.addBox(L.minX + 2, fy + 1, -141, 3, 2, 20, 0, { surface: 'concrete' });
  // a single dying lamp
  b.light([-4, fy + 4.0, -138], [0.6, 0.75, 1.0], 9, 0.9, 'ug', { flicker: 0.9 });
  b.zones.push({ id: 'lair', ...L });

  // ---------- relay chamber ----------
  const Rr = R.relay;
  for (let i = 0; i < 5; i++) {
    const x = 34 + i * 1.0;
    b.place(P.serverRack(10 + i), [x, fy, Rr.minZ + 0.6], 0);
    b.group('relayLeds').append(P.rackLeds(10 + i, [0.2, 0.6, 1.0]), T([x, fy, Rr.minZ + 0.6], 0));
  }
  b.solid(36, fy + 1.05, Rr.minZ + 0.6, 5.2, 2.1, 0.95, 0, M.METAL, [1, 1, 1], { noRender: true, walkable: false });
  for (let i = 0; i < 4; i++) {
    const z = -134 - i * 2.6;
    b.place({ o: cylinder(0.55, 0.55, 2.6, 14, M.METAL, [0.55, 0.42, 0.25]) }, [46.4, fy, z]);
    b.place({ o: cylinder(0.6, 0.6, 0.15, 14, M.PLAIN, [0.6, 0.45, 0.35]) }, [46.4, fy + 2.6, z]);
    b.col.addCylinder(46.4, z, 0.6, fy, fy + 2.8, { surface: 'metal' });
  }
  for (let i = 0; i < 6; i++) b.addGeo(tube([[32.2, fy + 4.4 - i * 0.15, -132.2], [47.8, fy + 4.4 - i * 0.15, -132.2 - i * 0.05]], 0.06, 5, i % 2 ? M.RUST : M.METAL, [0.5, 0.5, 0.5]), T([0, 0, 0]));
  // control panel (puzzle)
  b.place({ o: box(2.6, 1.6, 0.4, M.METAL, [0.4, 0.42, 0.4]) }, [41.5, fy + 0.8, Rr.minZ + 0.25]);
  b.col.addBox(41.5, fy + 0.8, Rr.minZ + 0.25, 2.6, 1.6, 0.4);
  b.anchor('relayPanel', [41.5, fy + 1.15, Rr.minZ + 0.5], 0);
  b.place({ o: box(0.04, 0.9, 1.2, M.SIGN_DANGER | UVMODE, [1, 1, 1], { fit: true }) }, [Rr.minX + 0.18, fy + 1.8, -136]);
  b.place(P.desk(), [35, fy, -135.5], Math.PI); b.solid(35, fy + 0.38, -135.5, 1.6, 0.76, 0.75, 0, M.WOOD, [1, 1, 1], { noRender: true, walkable: false });
  b.anchor('relayDesk', [35.3, fy + 0.77, -135.6]);
  emergencyLight(b, 40, fy + 4.8, -141);
  for (const [x, z] of [[36, -137], [44, -137], [36, -146], [44, -146]]) {
    b.group('relayLights').append(box(1.2, 0.05, 0.3, M.PLAIN | EMISSIVE, [0.85, 0.95, 1.0]), T([x, fy + 5.1, z]));
    b.light([x, fy + 4.6, z], [0.85, 0.95, 1.0], 11, 2.2, 'relay');
  }
  b.sounds.push({ kind: 'relayHum', pos: [40, fy + 2, -141], group: 'relay' });
  b.doors.push({ id: 'ugExit', hinge: [Rr.maxX, fy, -136.5], width: 3, height: 2.6, closedYaw: Math.PI / 2, openDir: -1, lock: 'relay', style: 'cage' });
  b.zones.push({ id: 'relay', ...Rr });

  // ---------- storage ----------
  const S = R.storage;
  for (const [x, z, ry] of [[14, -170.8, 0], [17, -170.8, 0], [25, -170.8, 0], [28, -170.8, 0], [12.8, -165, Math.PI / 2]]) {
    b.place(P.shelf(2.2, 2.2), [x, fy, z], ry);
    b.solid(x, fy + 1.1, z, ry ? 0.5 : 2.3, 2.2, ry ? 2.3 : 0.5, 0, M.METAL, [1, 1, 1], { noRender: true, walkable: false });
  }
  for (const [x, z] of [[27, -163], [28.2, -163.4], [27.6, -164.6]]) { b.place(P.crate(0.9), [x, fy, z], rng()); }
  b.col.addCylinder(27.6, -163.8, 1.3, fy, fy + 1);
  b.place(P.foldingTable(), [21, fy, -166], 0); b.solid(21, fy + 0.36, -166, 1.2, 0.72, 0.7, 0, M.PLAIN, [1, 1, 1], { noRender: true, walkable: false });
  b.place(P.bed(), [15.5, fy, -162], Math.PI / 2);
  b.solid(15.5, fy + 0.3, -162, 2.0, 0.6, 0.95, 0, M.METAL, [1, 1, 1], { noRender: true, walkable: false });
  b.place(P.lantern(), [21.4, fy + 0.74, -166.1]);
  b.light([21.4, fy + 1.1, -166.1], [1.0, 0.6, 0.3], 7, 1.2, 'always', { flicker: 0.3 });
  b.anchor('storageTable', [20.7, fy + 0.75, -166.0]);
  b.anchor('storageShelf', [14, fy + 0.85, -170.8]);
  b.anchor('storageShelf2', [25, fy + 1.55, -170.8]);
  b.anchor('storageBed', [15.6, fy + 0.6, -161.9]);
  emergencyLight(b, 21, fy + 3.2, -161);

  // ---------- service exit stairs to the ridge trail ----------
  const mouth = exitMouth();
  const z0 = R.exitHall.minZ, z1 = R.exitHall.maxZ, cz = (z0 + z1) / 2, w = z1 - z0;
  let x = R.exitHall.maxX, y = fy;
  const run = 0.3, rise = 0.2;
  let i = 0;
  while (y + rise <= mouth.y + 0.01) {
    y += rise;
    b.solid(x + run / 2, y - 0.35, cz, run, 0.7, w, 0, M.CONCRETE, [0.6, 0.6, 0.58], { surface: 'concrete' });
    x += run; i++;
  }
  const stairEndX = x;
  b.navFloor(R.exitHall.maxX, stairEndX, z0, z1, fy, y, 'x');
  // landing to the mouth
  const landEnd = mouth.x + 2.2;
  b.solid((stairEndX + landEnd) / 2, y - 0.2, cz, landEnd - stairEndX, 0.4, w, 0, M.CONCRETE, [0.6, 0.6, 0.58], { surface: 'concrete' });
  b.navFloor(stairEndX, landEnd, z0, z1, y);
  // side walls along the climb and a stepped ceiling
  const sx0 = R.exitHall.maxX, sx1 = landEnd;
  for (const zz of [z0 - 0.15, z1 + 0.15]) b.solid((sx0 + sx1) / 2, (fy + y + 3.2) / 2, zz, sx1 - sx0, y + 3.2 - fy, 0.3, 0, M.CONCRETE, WC);
  const segs = 6;
  for (let k = 0; k < segs; k++) {
    const xa = sx0 + (stairEndX - sx0) * k / segs, xb = sx0 + (stairEndX - sx0) * (k + 1) / segs;
    const ya = fy + (y - fy) * (k + 1) / segs + 3.0;
    b.solid((xa + xb) / 2, ya + 0.15, cz, xb - xa + 0.05, 0.3, w + 0.6, 0, M.CONCRETE, [0.45, 0.45, 0.44], { noCollide: true });
    b.solid(xb, ya - (y - fy) / segs / 2 + 0.15, cz, 0.3, (y - fy) / segs + 0.3, w + 0.6, 0, M.CONCRETE, [0.45, 0.45, 0.44], { noCollide: true });
  }
  b.solid((stairEndX + landEnd) / 2, y + 3.15, cz, landEnd - stairEndX, 0.3, w + 0.6, 0, M.CONCRETE, [0.45, 0.45, 0.44], { noCollide: true });
  // portal headwall on the trail side
  const hx = mouth.x + 1.1;
  b.wallWithOpenings('z', hx, cz - 5, cz + 5, y - 1.0, 9, [[z0, z1, 1.0, 1.0 + 2.6]], 0.6, M.CONCRETE, [0.55, 0.56, 0.52]);
  b.place({ o: box(0.2, 0.6, 3.6, M.METAL, [0.4, 0.4, 0.4]) }, [hx + 0.35, y + 2.9, cz]);
  HOLES.push({ minX: mouth.x - 0.5, maxX: hx + 0.4, minZ: z0 - 0.6, maxZ: z1 + 0.6 });
  for (let k = 0; k < 3; k++) emergencyLight(b, sx0 + 4 + k * 7, fy + (y - fy) * (4 + k * 7) / (stairEndX - sx0) + 2.7, z0 + 0.1, 0);
  b.anchor('exitMouth', [landEnd, y, cz]);
  b.exitStair = { x0: sx0, x1: landEnd, y0: fy, y1: y, z0, z1 };
}
