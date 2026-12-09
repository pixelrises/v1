// Authoritative level layout: every key location in the world is defined here so that
// geometry, collision, navigation, gameplay scripting and tests agree on positions.

export const MAP = { minX: -150, maxX: 150, minZ: -235, maxZ: 190 };

// Abandoned road from the stalled truck (south) to the station gate (north).
export const ROAD = [[6, 182], [5, 160], [8, 132], [16, 104], [15, 76], [6, 50], [-2, 24], [-1, -4], [0, -36]];
export const ROAD_WIDTH = 7;

// Ridge trail from the compound NE gate up to the helipad bowl. [x, z, height]
export const TRAIL = [[43, -100, 0.2], [60, -100, 0.6], [79, -104, 1.6], [84, -120, 3.4], [84, -140, 7.2], [86, -160, 12], [92, -176, 15.2], [99, -186, 16]];
export const TRAIL_WIDTH = 6;

export const COMPOUND = { minX: -42, maxX: 42, minZ: -112, maxZ: -36 };
export const GATE = { x: 0, z: -36, width: 8 };
export const BREACH = { x: 42, z: -62 };
export const NE_GATE = { x: 42, z: -100, width: 5 };

export const PLATEAU = { x: 102, z: -196, r: 17, h: 16 };
export const HELIPAD = { x: 102, z: -198 };

export const SPOTS = {
  start: [4.5, 166],
  truck: [6.2, 162],
  fallenTree: [15.2, 77],
  van: [-7.5, 31],
  campSign: [-5, 40],
  camp: [-48, 38],
  huntStand: [62, 8],
  guardBooth: [-8, -42],
  generatorShed: [-30, -52],
  container: [-8, -64],
  fuelTanks: [-33, -98],
  mast: [-20, -88],
  mastPanel: [-15.5, -84.5],
  dish: [28, -54],
  tech: { minX: 2, maxX: 28, minZ: -110, maxZ: -90 }, // technical building footprint
  stairTop: [21, -101],
  sighting: [6, -2],
};

// Underground (sub-level B2). Floor height and rooms (axis aligned rectangles).
export const UG = {
  floorY: -8,
  height: 3.4,
  stairX: 21, stairZ0: -102, stairZ1: -114, // stair run (40 steps) from the building down into the hill
  rooms: {
    corridorN: { minX: 19, maxX: 23, minZ: -138, maxZ: -114 },
    junction: { minX: 17, maxX: 25, minZ: -146, maxZ: -138 },
    westHall: { minX: 2, maxX: 17, minZ: -143.5, maxZ: -140.5 },
    lair: { minX: -18, maxX: 2, minZ: -152, maxZ: -130 },
    eastHall: { minX: 25, maxX: 32, minZ: -143.5, maxZ: -140.5 },
    relay: { minX: 32, maxX: 48, minZ: -150, maxZ: -132 },
    northHall: { minX: 19.5, maxX: 22.5, minZ: -160, maxZ: -146 },
    storage: { minX: 12, maxX: 30, minZ: -172, maxZ: -160 },
    exitHall: { minX: 48, maxX: 56, minZ: -139.5, maxZ: -136.5 },
  },
  exitZ: -138,
};

export const HOLES = [
  // terrain cut for the building stairwell
  { minX: 19.2, maxX: 22.8, minZ: -113, maxZ: -101.8 },
];

export function polylineInfo(pts) {
  const segs = []; let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push({ a, b, l, s0: total }); total += l;
  }
  return { segs, total };
}

// Closest point on a polyline of [x, z, ...] points: returns { d, s, x, z, t, seg }
export function closestOnPolyline(info, x, z) {
  let best = { d: Infinity };
  for (const sg of info.segs) {
    const { a, b, l } = sg;
    const dx = b[0] - a[0], dz = b[1] - a[1];
    let t = ((x - a[0]) * dx + (z - a[1]) * dz) / (l * l); t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = a[0] + dx * t, pz = a[1] + dz * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < best.d) best = { d, s: sg.s0 + l * t, x: px, z: pz, t, seg: sg };
  }
  return best;
}

export const ROAD_INFO = polylineInfo(ROAD);
export const TRAIL_INFO = polylineInfo(TRAIL.map((p) => [p[0], p[1]]));

export function trailHeightAt(x, z) {
  const c = closestOnPolyline(TRAIL_INFO, x, z);
  const i = TRAIL_INFO.segs.indexOf(c.seg);
  const h0 = TRAIL[i][2], h1 = TRAIL[i + 1][2];
  return { h: h0 + (h1 - h0) * c.t, d: c.d };
}

export function inRect(r, x, z, m = 0) { return x >= r.minX - m && x <= r.maxX + m && z >= r.minZ - m && z <= r.maxZ + m; }

// Exit mouth of the underground service stairs on the ridge trail.
export function exitMouth() {
  const x = 79.5; const { h } = trailHeightAt(x + 3.5, UG.exitZ);
  return { x, z: UG.exitZ, y: h };
}
