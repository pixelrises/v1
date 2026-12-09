// Helpers d'architecture et de props (murs avec ouvertures, dalles, portes, lampes, mobilier).
import { MeshBuilder, MAT, rgb } from '../render/builder.js';
import { labelUV } from '../data/labels.js';

export const COL = {
  concrete: rgb(0x5b5e60), concreteDark: rgb(0x3d4042), trim: rgb(0x2a2c2e), plaster: rgb(0x6c6a62), metal: rgb(0x555b60), metalDark: rgb(0x34383c),
  rust: rgb(0x6a4a34), wood: rgb(0x5a4128), woodDark: rgb(0x3a2a1a), floor: rgb(0x3a3b3a), tile: rgb(0x6e716f), yellow: rgb(0xb59a2a), red: rgb(0x8a2a22), green: rgb(0x2d5a3a), blue: rgb(0x2c4466), white: rgb(0xb8b8b0), black: rgb(0x151617),
  cloth: rgb(0x4a4e52), cabinWood: rgb(0x6b4a2c), asphalt: rgb(0x2b2c2e),
};

export function solid(ctx, x0, y0, z0, x1, y1, z1, col, mat = 0, o = {}) {
  ctx.B.use((x0 + x1) / 2, (z0 + z1) / 2); ctx.B.aabb(x0, y0, z0, x1, y1, z1, col, mat, o);
  return o.noCol ? null : ctx.C.addBox(x0, y0, z0, x1, y1, z1, o.tag || null, { floor: o.floor });
}
// mur axial avec ouvertures. axis 'x' : mur le long de x à z=fixed ; 'z' : le long de z à x=fixed.
// side : face intérieure ('pos'|'neg'|'both'|'none') pour l'exposition (lumière lunaire)
export function wall(ctx, axis, a0, a1, fixed, t, y0, h, openings, col, mat, o = {}) {
  const ops = (openings || []).map((p) => ({ a: p.c - p.w / 2, b: p.c + p.w / 2, h: p.h ?? 2.5 })).sort((p, q) => p.a - q.a);
  const half = t / 2; let cur = a0; const side = o.side || 'both';
  const fe = (axis === 'x') ? { '+z': (side === 'pos' || side === 'both') ? 0 : 1, '-z': (side === 'neg' || side === 'both') ? 0 : 1 } : { '+x': (side === 'pos' || side === 'both') ? 0 : 1, '-x': (side === 'neg' || side === 'both') ? 0 : 1 };
  const seg = (s, e, yy0, yy1, collide = true) => {
    if (e - s < 0.01) return;
    if (axis === 'x') solid(ctx, s, yy0, fixed - half, e, yy1, fixed + half, col, mat, { fe, ao: 0.85, noCol: !collide, tag: 'wall' });
    else solid(ctx, fixed - half, yy0, s, fixed + half, yy1, e, col, mat, { fe, ao: 0.85, noCol: !collide, tag: 'wall' });
  };
  for (const p of ops) { seg(cur, p.a, y0, y0 + h); seg(p.a, p.b, y0 + p.h, y0 + h); cur = p.b; } // linteau au-dessus de l'ouverture
  seg(cur, a1, y0, y0 + h);
}
export function floorSlab(ctx, x0, z0, x1, z1, y = 0.06, col = COL.floor, mat = 0, o = {}) {
  return solid(ctx, x0, y - 0.3, z0, x1, y, z1, col, mat, { ao: 1, fe: { '+y': 0 }, tag: 'floor', ...o });
}
export function ceilSlab(ctx, x0, z0, x1, z1, y, th = 0.3, col = COL.concreteDark, o = {}) {
  ctx.B.use((x0 + x1) / 2, (z0 + z1) / 2); ctx.B.aabb(x0, y, z0, x1, y + th, z1, col, 0, { bottom: true, ao: 1, fe: { '-y': 0, '+y': 1 }, ...o });
  if (!o.noCol) ctx.C.addBox(x0, y, z0, x1, y + th, z1, 'roof', { floor: false });
}
export function inside(ctx, fn) { const e = ctx.B.exp; ctx.B.exp = 0; fn(); ctx.B.exp = e; }

// ---- lampes (visuel statique du boîtier + objet « lamp » dynamique : lueur + lumière ponctuelle) ----
export function lamp(ctx, l) {
  const o = { kind: 'bulb', group: 'power', color: [1, 0.85, 0.6], rad: 7, intensity: 1, flicker: 0, yaw: 0, ...l };
  ctx.lamps.push(o);
  const { B } = ctx;
  B.use(o.x, o.z);
  if (o.kind === 'tube') { B.push(o.x, o.y, o.z, o.yaw); B.aabb(-0.65, 0.0, -0.1, 0.65, 0.05, 0.1, COL.metalDark, 4, { ao: 1 }); B.pop(); }
  else if (o.kind === 'flood') { B.push(o.x, o.y, o.z, o.yaw); B.aabb(-0.3, -0.2, -0.12, 0.3, 0.2, 0.12, COL.metalDark, 4, { ao: 1 }); B.pop(); }
  else if (o.kind === 'bulb') { B.sphere(o.x, o.y + 0.12, o.z, 0.05, 0.05, 0.05, 5, 3, COL.metalDark, 4); }
  return o;
}
// ---- portes ----
function doorMeshData(ctx, key, w, h, style) {
  if (ctx.dyn[key]) return key;
  const B = new MeshBuilder(0); B.use(0, 0);
  const th = 0.05;
  if (style === 'wood') { B.aabb(0, 0, -th, w, h, th, COL.cabinWood, MAT.WOOD, { ao: 0.9, bottom: true }); B.aabb(0.1, 0.1, th, w - 0.1, h * 0.45, th + 0.01, rgb(0x4d351f), MAT.WOOD, { ao: 1 }); B.aabb(0.1, h * 0.52, th, w - 0.1, h - 0.1, th + 0.01, rgb(0x4d351f), MAT.WOOD, { ao: 1 }); B.aabb(w - 0.22, h * 0.48, th, w - 0.1, h * 0.5, th + 0.08, COL.metal, 4); }
  else if (style === 'metal') { B.aabb(0, 0, -th, w, h, th, COL.metal, MAT.METAL, { ao: 0.9, bottom: true }); for (let i = 1; i < 4; i++) B.aabb(0.06, h * i / 4, th, w - 0.06, h * i / 4 + 0.05, th + 0.02, COL.metalDark, 4, { ao: 1 }); B.aabb(w - 0.3, h * 0.46, th, w - 0.1, h * 0.5, th + 0.1, rgb(0x8a8e90), 4); }
  else if (style === 'fence' || style === 'grate') {
    const bar = style === 'fence' ? 0.05 : 0.04, step = style === 'fence' ? 0.5 : 0.16;
    B.aabb(0, 0, -0.05, 0.08, h, 0.05, COL.metalDark, 4); B.aabb(w - 0.08, 0, -0.05, w, h, 0.05, COL.metalDark, 4); B.aabb(0, h - 0.08, -0.05, w, h, 0.05, COL.metalDark, 4); B.aabb(0, 0.0, -0.05, w, 0.08, 0.05, COL.metalDark, 4);
    if (style === 'grate') { for (let x = 0.2; x < w - 0.1; x += step) B.aabb(x, 0.08, -bar / 2, x + bar, h - 0.08, bar / 2, COL.metal, 4); }
    else { for (let x = 0.3; x < w - 0.1; x += step) { B.limb([x, 0.1, 0], [x + 0.35, h - 0.1, 0], 0.012, 0.012, 3, COL.metal, 4, false); B.limb([x + 0.35, 0.1, 0], [x, h - 0.1, 0], 0.012, 0.012, 3, COL.metal, 4, false); } B.aabb(0, h * 0.5, -0.03, w, h * 0.5 + 0.05, 0.03, COL.metalDark, 4); }
  }
  ctx.dyn[key] = B.finalize()[0]; return key;
}
// d : {id, axis:'x'|'z', x, z, dir:+1|-1 (sens d'extension depuis la charnière), w, h, style, kind:'swing'|'slide', swing:+1|-1, lock, y}
export function door(ctx, d) {
  const o = { y: 0.06, h: 2.4, w: 1.4, kind: 'swing', swing: 1, dir: 1, style: 'wood', lock: null, ...d };
  o.mesh = doorMeshData(ctx, `door_${o.style}_${o.w}_${o.h}`, o.w, o.h, o.style);
  o.yaw = o.axis === 'x' ? (o.dir > 0 ? 0 : Math.PI) : (o.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
  const x0 = o.axis === 'x' ? Math.min(o.x, o.x + o.dir * o.w) : o.x - 0.07, x1 = o.axis === 'x' ? Math.max(o.x, o.x + o.dir * o.w) : o.x + 0.07;
  const z0 = o.axis === 'z' ? Math.min(o.z, o.z + o.dir * o.w) : o.z - 0.07, z1 = o.axis === 'z' ? Math.max(o.z, o.z + o.dir * o.w) : o.z + 0.07;
  o.collider = ctx.C.addBox(x0, o.y, z0, x1, o.y + o.h, z1, 'door:' + o.id, { floor: false });
  o.cx = (x0 + x1) / 2; o.cz = (z0 + z1) / 2; o.t = 0; o.target = 0; o.locked = !!o.lock;
  ctx.doors.push(o); return o;
}
// ---- mobilier & props ----
export function box(ctx, cx, by, cz, w, h, d, col, mat = 0, o = {}) {
  ctx.B.use(cx, cz);
  if (o.ry) { ctx.B.push(cx, by, cz, o.ry); ctx.B.aabb(-w / 2, 0, -d / 2, w / 2, h, d / 2, col, mat, o); ctx.B.pop(); const r = Math.abs(Math.cos(o.ry)) * w / 2 + Math.abs(Math.sin(o.ry)) * d / 2, s = Math.abs(Math.sin(o.ry)) * w / 2 + Math.abs(Math.cos(o.ry)) * d / 2; if (!o.noCol) return ctx.C.addBox(cx - r, by, cz - s, cx + r, by + h, cz + s, o.tag, { floor: o.floor }); return null; }
  ctx.B.aabb(cx - w / 2, by, cz - d / 2, cx + w / 2, by + h, cz + d / 2, col, mat, o);
  return o.noCol ? null : ctx.C.addBox(cx - w / 2, by, cz - d / 2, cx + w / 2, by + h, cz + d / 2, o.tag, { floor: o.floor });
}
export function crate(ctx, x, z, s = 1, ry = 0, by = 0.06) { return box(ctx, x, by, z, s, s * 0.9, s, ctx.rnd() < 0.5 ? COL.wood : rgb(0x4d3a22), MAT.WOOD, { ry, tag: 'crate' }); }
export function barrel(ctx, x, z, col = COL.blue, by = 0.06) { ctx.B.use(x, z); ctx.B.cyl(x, by, z, 0.3, 0.3, 0.9, 9, col, MAT.METAL, { capTop: true }); ctx.B.cyl(x, by + 0.88, z, 0.31, 0.31, 0.05, 9, COL.metalDark, MAT.METAL); ctx.C.addCyl(x, z, 0.3, by, by + 0.9, 'barrel'); }
export function desk(ctx, x, z, w = 1.8, d = 0.8, ry = 0, by = 0.06) { box(ctx, x, by + 0.7, z, w, 0.06, d, COL.woodDark, MAT.WOOD, { ry, noCol: true }); return box(ctx, x, by, z, w - 0.1, 0.72, d - 0.1, COL.metalDark, MAT.METAL, { ry, tag: 'desk', ao: 0.7 }); }
export function chair(ctx, x, z, ry = 0, by = 0.06) { ctx.B.use(x, z); ctx.B.push(x, by, z, ry); ctx.B.aabb(-0.22, 0.42, -0.22, 0.22, 0.48, 0.22, COL.cloth, MAT.FABRIC); ctx.B.aabb(-0.22, 0.48, 0.18, 0.22, 0.95, 0.22, COL.cloth, MAT.FABRIC); ctx.B.cyl(0, 0, 0, 0.03, 0.03, 0.42, 5, COL.metalDark, 4); ctx.B.pop(); }
export function shelf(ctx, x, z, len, axis = 'x', by = 0.06, o = {}) {
  const w = axis === 'x' ? len : 0.5, d = axis === 'x' ? 0.5 : len, h = o.h || 2.0;
  box(ctx, x, by, z, w, h, d, COL.metalDark, MAT.METAL, { tag: 'shelf', ao: 0.7, skip: ['+y'] }); // coque pleine, simple et robuste
  // rayons + objets
  for (let i = 0; i < 4; i++) { const yy = by + 0.35 + i * 0.5; for (let k = 0; k < Math.floor(len / 0.6); k++) { const t = -len / 2 + 0.3 + k * 0.6, bx = axis === 'x' ? x + t : x, bz = axis === 'x' ? z : z + t; const side = o.face ?? 1; const px = axis === 'x' ? bx : x + side * 0.27, pz = axis === 'x' ? z + side * 0.27 : bz; ctx.B.use(bx, bz); ctx.B.aabb(px - 0.2, yy, pz - 0.05, px + 0.2, yy + 0.22 * (0.5 + ctx.rnd()), pz + 0.05, [0.22 + ctx.rnd() * 0.3, 0.2 + ctx.rnd() * 0.2, 0.16 + ctx.rnd() * 0.15], 0, { ao: 1 }); } }
}
export function locker(ctx, x, z, ry = 0, by = 0.06, hide = null) {
  box(ctx, x, by, z, 0.55, 1.95, 0.55, rgb(0x3d5148), MAT.METAL, { ry, tag: 'locker' });
  ctx.B.use(x, z); ctx.B.push(x, by, z, ry); ctx.B.aabb(-0.2, 1.5, 0.275, 0.2, 1.68, 0.285, COL.black, 0); for (let i = 0; i < 3; i++) ctx.B.aabb(-0.18, 1.55 + i * 0.04, 0.285, 0.18, 1.57 + i * 0.04, 0.29, rgb(0x1a2420), 4); ctx.B.pop();
  if (hide) ctx.hides.push({ id: hide, x, y: by, z, yaw: ry, ex: x + Math.sin(ry) * 0.9, ez: z + Math.cos(ry) * 0.9, kind: 'locker' });
}
export function rack(ctx, x, z, ry = 0, by = 0.06) {
  box(ctx, x, by, z, 0.8, 2.1, 0.9, rgb(0x1f2224), MAT.METAL, { ry, tag: 'rack' });
  ctx.B.use(x, z); ctx.B.push(x, by, z, ry);
  for (let i = 0; i < 9; i++) { ctx.B.aabb(-0.34, 0.2 + i * 0.2, 0.45, 0.34, 0.3 + i * 0.2, 0.46, rgb(0x2b3034), 4); ctx.B.aabb(0.2, 0.24 + i * 0.2, 0.455, 0.24, 0.27 + i * 0.2, 0.46, i % 3 === 0 ? rgb(0x2a7a3a) : rgb(0x7a3a2a), MAT.EMIT); }
  ctx.B.pop();
}
export function pipeRun(ctx, pts, r = 0.07, col = COL.metal) { ctx.B.use(pts[0][0], pts[0][2]); ctx.B.tube(pts, r, 6, col, MAT.METAL); }
export function cable(ctx, a, b, sag = 0.4, r = 0.02, col = COL.black, n = 6) {
  const pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t]); }
  ctx.B.use((a[0] + b[0]) / 2, (a[2] + b[2]) / 2); ctx.B.tube(pts, r, 4, col, 0);
}
export function sign(ctx, id, cx, cy, cz, w, h, ry = 0, tint = [1, 1, 1], o = {}) {
  ctx.B.use(cx, cz); ctx.B.push(cx, cy, cz, ry); ctx.B.label(0, 0, 0.01, w, h, labelUV(id), tint, o); ctx.B.aabb(-w / 2 - 0.02, -h / 2 - 0.02, -0.015, w / 2 + 0.02, h / 2 + 0.02, 0.008, COL.metalDark, 4, { ao: 1 }); ctx.B.pop();
}
export function post(ctx, x, z, h = 2.5, r = 0.07, col = COL.metalDark, by = 0) { ctx.B.use(x, z); ctx.B.cyl(x, by, z, r, r, h, 6, col, MAT.METAL); }
export function pole(ctx, x, z, h = 8, y = null) { const by = y ?? ctx.H.at(x, z); ctx.B.use(x, z); ctx.B.cyl(x, by - 0.2, z, 0.16, 0.11, h, 6, rgb(0x3a2e22), MAT.BARK); ctx.B.aabb(x - 0.9, by + h - 0.5, z - 0.05, x + 0.9, by + h - 0.4, z + 0.05, rgb(0x3a2e22), MAT.WOOD); ctx.C.addCyl(x, z, 0.18, by - 1, by + 3, 'pole'); return by + h - 0.45; }
export function addPickup(ctx, id, item, x, y, z, o = {}) { const p = { id, item, x, y, z, rot: o.rot ?? ctx.rnd() * 6.28, hidden: false, ...o }; ctx.pickups.push(p); return p; }
export function addNote(ctx, id, noteId, x, y, z, o = {}) { ctx.interact.push({ id, type: 'note', note: noteId, x, y, z, r: o.r ?? 1.0, ...o }); ctx.pickups.push({ id: 'paper:' + id, item: 'paper', x, y, z, rot: ctx.rnd() * 6.28, decor: true, link: id, noteId }); }
export function stepsDown(ctx, x0, z0, z1, y0, n, run, rise, col = COL.concrete) {
  // escalier orienté +x ; chaque marche descend jusqu'au fond (pas de vide visible)
  const out = [], ybot = y0 - n * rise - 0.4;
  for (let i = 1; i <= n; i++) { const xs = x0 + (i - 1) * run, y = y0 - i * rise; out.push(solid(ctx, xs, ybot, z0, xs + run, y, z1, col, 0, { ao: 1, tag: 'stairs', fe: { '+y': 0, '+z': 0, '-z': 0, '-x': 0, '+x': 0 } })); }
  return out;
}
// toit à deux pans (faîtage le long de x), avec sous-face visible de l'intérieur
export function gable(ctx, x0, z0, x1, z1, y, h, col = COL.woodDark, over = 0.5) {
  const { B } = ctx, zm = (z0 + z1) / 2, ex = B.exp, inner = rgb(0x2e2218), gcol = rgb(0x4a3a28); B.use((x0 + x1) / 2, zm);
  const a = [x0 - over, y, z0 - over], b = [x1 + over, y, z0 - over], c = [x1 + over, y + h, zm], d = [x0 - over, y + h, zm], a2 = [x0 - over, y, z1 + over], b2 = [x1 + over, y, z1 + over];
  B.exp = 0; B.quad(a, b, c, d, inner, MAT.WOOD); B.quad(b2, a2, d, c, inner, MAT.WOOD); B.exp = ex;
  B.quad(d, c, b, a, col, MAT.WOOD); B.quad(c, d, a2, b2, col, MAT.WOOD);
  B.tri([x0, y, z0], [x0, y, z1], [x0, y + h * 0.9, zm], gcol, MAT.WOOD); B.tri([x1, y, z1], [x1, y, z0], [x1, y + h * 0.9, zm], gcol, MAT.WOOD);
  B.exp = 0; B.tri([x0, y, z1], [x0, y, z0], [x0, y + h * 0.9, zm], inner, MAT.WOOD); B.tri([x1, y, z0], [x1, y, z1], [x1, y + h * 0.9, zm], inner, MAT.WOOD); B.exp = ex;
}
export const mk = { MeshBuilder, MAT, rgb };
