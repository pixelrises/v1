// Placement of collectible items and documents (by world anchor), plus the rescue helicopter model.
import { Geo, M, EMISSIVE, box, cylinder, lathe, T } from '../render/geometry.js';

// model: key of ITEM_MODELS; item: inventory id (+n); note: NOTES id; ofs: offset from anchor
export const PICKUPS = [
  // road & forest
  { id: 'p_vanNote', anchor: 'vanSeat', note: 'duval3', model: 'note', ofs: [0, 0.02, 0], ry: 0.4 },
  { id: 'p_vanBandage', anchor: 'vanGround', item: 'bandage', model: 'bandage', ry: 0.3 },
  { id: 'p_campNote', anchor: 'campTable', note: 'duval5', model: 'note', ofs: [-0.25, 0, 0.05], ry: -0.3 },
  { id: 'p_campBattery', anchor: 'campTable', item: 'battery', model: 'battery', ofs: [0.3, 0, -0.1] },
  { id: 'p_campCan', anchor: 'campTent', item: 'jerrycan', model: 'jerrycan', ry: 1.2 },
  { id: 'p_campBottle', anchor: 'campCrate', item: 'bottle', model: 'bottle', ofs: [0.1, 0, 0] },
  { id: 'p_standNote', anchor: 'standFloor', note: 'okafor', model: 'note', ry: 1.1 },
  { id: 'p_standBottle', anchor: 'standFloor2', item: 'bottle', model: 'bottle', n: 2 },
  // compound
  { id: 'p_boothMemo', anchor: 'boothDesk', note: 'boothMemo', model: 'note', ry: 0.2 },
  { id: 'p_genTag', anchor: 'shedBench', note: 'genTag', model: 'note', ry: -0.2 },
  { id: 'p_shedBottle', anchor: 'shedShelf', item: 'bottle', model: 'bottle' },
  { id: 'p_fuse', anchor: 'containerShelf', item: 'fuse', model: 'fuse', ry: 1.57, rz: 1.57, ofs: [0, 0.03, 0] },
  { id: 'p_containerBandage', anchor: 'containerShelf2', item: 'bandage', model: 'bandage' },
  // technical building
  { id: 'p_lobbyBattery', anchor: 'lobbyDesk', item: 'battery', model: 'battery' },
  { id: 'p_tomNote', anchor: 'bunkBed', note: 'tom', model: 'note', ofs: [0.15, 0, 0], ry: 0.6 },
  { id: 'p_officeKey', anchor: 'bunkBed', item: 'officeKey', model: 'key', ofs: [-0.25, 0, 0.1] },
  { id: 'p_bunkBottle', anchor: 'bunkTable', item: 'bottle', model: 'bottle' },
  { id: 'p_haleNote', anchor: 'officeDesk', note: 'hale', model: 'note', ry: -0.2 },
  { id: 'p_keycard', anchor: 'officeDesk2', item: 'keycard', model: 'keycard', ry: 0.5 },
  { id: 'p_radioBandage', anchor: 'radioDesk', item: 'bandage', model: 'bandage', ofs: [0.4, 0, 0] },
  { id: 'p_stairBattery', anchor: 'stairShelf', item: 'battery', model: 'battery' },
  // underground
  { id: 'p_corrBottle', anchor: 'corridorFloor', item: 'bottle', model: 'bottle' },
  { id: 'p_badge', anchor: 'lairNest', note: 'badge', model: 'keycard', ry: 2.1 },
  { id: 'p_lairBattery', anchor: 'lairNest', item: 'battery', model: 'battery', ofs: [0.5, -0.05, -0.3] },
  { id: 'p_procedure', anchor: 'relayDesk', note: 'procedure', model: 'note', ry: 0.1 },
  { id: 'p_ruizNote', anchor: 'storageTable', note: 'ruiz', model: 'note', ry: -0.5 },
  { id: 'p_storageBandage', anchor: 'storageShelf', item: 'bandage', model: 'bandage' },
  { id: 'p_storageBattery', anchor: 'storageShelf2', item: 'battery', model: 'battery' },
  { id: 'p_storageBottle', anchor: 'storageBed', item: 'bottle', model: 'bottle', ofs: [0.3, 0, 0] },
];

// Rescue helicopter (low-detail, seen at night under its own lights)
export function helicopterGeo() {
  const g = new Geo(); const body = [0.78, 0.24, 0.1], dark = [0.1, 0.1, 0.11], glass = [0.04, 0.055, 0.07], white = [0.86, 0.86, 0.84];
  const FWD = -Math.PI / 2, BACK = Math.PI / 2, cy = 1.2;
  // fuselage: surface of revolution from the tail joint (z=+2) to the nose (z=-2.7), slightly taller than wide
  const prof = [[0.0, -0.01], [0.5, 0], [0.88, 0.5], [1.0, 1.4], [1.0, 2.9], [0.86, 3.75], [0.55, 4.4], [0.12, 4.7]];
  g.append(lathe(prof, 18, M.PLAIN, body), T([0, cy, 2.0], 0, [0.9, 1, 1.08], FWD));
  // tinted canopy: same profile, raised so only its upper front shows
  g.append(lathe([[0.0, 2.6], [0.9, 2.75], [0.88, 3.7], [0.56, 4.3], [0.1, 4.62]], 18, M.PLAIN, glass), T([0, cy + 0.2, 2.0], 0, [0.87, 1, 0.98], FWD));
  // white livery band
  g.append(cylinder(1.012, 1.012, 0.28, 18, M.PLAIN, white, { caps: false }), T([0, cy, 0.2], 0, [0.9, 1, 1.08], FWD));
  // engine housing and mast
  g.append(box(1.0, 0.42, 1.9, M.PLAIN, body, { bottom: true }), T([0, cy + 0.95, 0.6]));
  g.append(box(0.8, 0.12, 0.5, M.METAL, dark, { bottom: true }), T([0, cy + 1.2, 1.35]));
  g.append(cylinder(0.11, 0.09, 0.42, 8, M.METAL, dark), T([0, cy + 1.08, 0.1]));
  // tail boom, fin, stabiliser, tail rotor
  g.append(cylinder(0.34, 0.13, 4.6, 10, M.PLAIN, body), T([0, cy + 0.4, 1.8], 0, 1, BACK));
  g.append(box(0.1, 1.3, 0.75, M.PLAIN, body, { bottom: true }), T([0, cy + 0.45, 6.25]));
  g.append(box(1.5, 0.06, 0.38, M.PLAIN, body), T([0, cy + 0.45, 5.6]));
  g.append(box(0.04, 1.1, 0.14, M.METAL, dark), T([0.12, cy + 1.15, 6.35]));
  g.append(box(0.04, 0.14, 1.1, M.METAL, dark), T([0.12, cy + 1.15, 6.35]));
  // skids on struts
  for (const s of [-1, 1]) {
    g.append(cylinder(0.055, 0.055, 3.7, 8, M.METAL, dark), T([s * 0.98, 0.06, 1.75], 0, 1, FWD));
    g.append(cylinder(0.05, 0.05, 0.3, 6, M.METAL, dark), T([s * 0.98, 0.06, -1.95], 0, 1, -0.9));
    for (const z of [-1.05, 0.95]) g.append(box(0.07, 0.52, 0.07, M.METAL, dark, { bottom: true }), T([s * 0.84, 0.05, z], 0, 1, 0, s * 0.35));
  }
  // nav lights: red port, green starboard, white tail
  g.append(box(0.08, 0.08, 0.16, M.PLAIN | EMISSIVE, [1, 0.1, 0.05]), T([-0.93, cy + 0.1, -0.6]));
  g.append(box(0.08, 0.08, 0.16, M.PLAIN | EMISSIVE, [0.1, 1, 0.2]), T([0.93, cy + 0.1, -0.6]));
  g.append(box(0.08, 0.08, 0.08, M.PLAIN | EMISSIVE, [1, 1, 0.95]), T([0, cy + 1.12, 6.62]));
  return g;
}
export function rotorGeo() {
  const g = new Geo();
  // four separate blades around a hub (two full-length boxes would duplicate each other)
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.3; g.append(box(2.9, 0.04, 0.3, M.METAL, [0.1, 0.1, 0.1], { bottom: true }), T([Math.cos(a) * 1.55, 0, -Math.sin(a) * 1.55], a)); }
  g.append(cylinder(0.2, 0.14, 0.16, 10, M.METAL, [0.14, 0.14, 0.15]), T([0, -0.04, 0]));
  return g;
}

// First-person flashlight (points down -Z, lens emissive) with a gloved hand
export function viewFlashlightGeo() {
  const g = new Geo(); const R = -Math.PI / 2;
  g.append(cylinder(0.021, 0.021, 0.21, 12, M.METAL, [0.13, 0.13, 0.14]), T([0, 0, 0.11], 0, 1, R));
  g.append(cylinder(0.024, 0.036, 0.055, 12, M.METAL, [0.2, 0.2, 0.21]), T([0, 0, -0.1], 0, 1, R));
  g.append(cylinder(0.037, 0.037, 0.012, 12, M.METAL, [0.5, 0.5, 0.5]), T([0, 0, -0.152], 0, 1, R));
  g.append(cylinder(0.031, 0.031, 0.004, 12, M.PLAIN | EMISSIVE, [1, 0.92, 0.75]), T([0, 0, -0.163], 0, 1, R));
  g.append(box(0.012, 0.01, 0.03, M.PLAIN, [0.08, 0.08, 0.08]), T([0, 0.022, -0.02]));
  // glove wrapped around the grip
  g.append(box(0.075, 0.06, 0.1, M.FABRIC, [0.09, 0.085, 0.08]), T([0.005, -0.012, 0.04]));
  g.append(box(0.07, 0.03, 0.05, M.FABRIC, [0.09, 0.085, 0.08]), T([0.02, -0.035, 0.11], 0.2));
  return g;
}
