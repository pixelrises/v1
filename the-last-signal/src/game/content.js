// Placement of collectible items and documents (by world anchor), plus the rescue helicopter model.
import { Geo, M, EMISSIVE, box, cylinder, T } from '../render/geometry.js';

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
  const g = new Geo(); const body = [0.85, 0.32, 0.12], dark = [0.12, 0.12, 0.13];
  g.append(box(2.2, 1.7, 4.2, M.METAL, body, { bottom: true }), T([0, 0.55, 0]));
  g.append(box(1.9, 1.1, 1.4, M.PLAIN, [0.05, 0.07, 0.09], { bottom: true }), T([0, 0.95, -2.2]));
  g.append(box(0.5, 0.6, 5.0, M.METAL, body, { bottom: true }), T([0, 1.35, 4.4]));
  g.append(box(0.12, 1.6, 0.9, M.METAL, body, { bottom: true }), T([0, 1.5, 6.7]));
  g.append(box(2.6, 0.1, 0.2, M.METAL, [0.95, 0.95, 0.95], { bottom: true }), T([0, 1.4, 0.4]));
  for (const s of [-1, 1]) { g.append(box(0.1, 0.1, 3.6, M.METAL, dark, { bottom: true }), T([s * 1.05, 0, 0])); g.append(box(0.08, 0.6, 0.08, M.METAL, dark, { bottom: true }), T([s * 1.0, 0.05, -1])); g.append(box(0.08, 0.6, 0.08, M.METAL, dark, { bottom: true }), T([s * 1.0, 0.05, 1])); }
  g.append(cylinder(0.12, 0.12, 0.5, 8, M.METAL, dark), T([0, 2.25, 0]));
  g.append(box(0.3, 0.06, 0.12, M.PLAIN | EMISSIVE, [1, 0.1, 0.05]), T([-1.12, 1.3, -1.8]));
  g.append(box(0.3, 0.06, 0.12, M.PLAIN | EMISSIVE, [0.1, 1, 0.2]), T([1.12, 1.3, -1.8]));
  return g;
}
export function rotorGeo() {
  const g = new Geo();
  for (let i = 0; i < 4; i++) g.append(box(5.4, 0.04, 0.32, M.METAL, [0.1, 0.1, 0.1], { bottom: true }), T([0, 0, 0], i * Math.PI / 2, 1), null);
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
