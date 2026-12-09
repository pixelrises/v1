// Animated doors and gates: dynamic meshes, swinging colliders, nav-grid blocking and lock state.
import { Geo, M, box, cylinder, card, T, UVMODE } from '../render/geometry.js';
import { mat4, damp } from '../core/math.js';

const OPEN_ANGLE = 1.75;

// Leaf geometry with the hinge at the origin, extending along +X, bottom at y=0.
export function doorGeometry(style, w, h) {
  const o = new Geo(), c = new Geo();
  const add = (g, pos, ry = 0, s = 1, rx = 0, rz = 0) => o.append(g, T(pos, ry, s, rx, rz));
  if (style === 'gate' || style === 'cage') {
    const col = style === 'gate' ? [0.55, 0.57, 0.58] : [0.35, 0.38, 0.36];
    const r = style === 'gate' ? 0.04 : 0.035;
    add(cylinder(r, r, h, 6, M.METAL, col), [0.05, 0, 0]);
    add(cylinder(r, r, h, 6, M.METAL, col), [w - 0.05, 0, 0]);
    for (const y of [0.08, h * 0.5, h - 0.05]) add(cylinder(r * 0.85, r * 0.85, w - 0.1, 5, M.METAL, col, { caps: false }), [0.05, y, 0], 0, 1, 0, -Math.PI / 2);
    add(cylinder(r * 0.6, r * 0.6, Math.hypot(w, h) * 0.95, 4, M.METAL, col, { caps: false }), [0.08, 0.1, 0], 0, 1, 0, -Math.atan2(w, h));
    c.append(card(w - 0.1, h - 0.15, (style === 'gate' ? M.CHAINLINK : M.GRATE) | UVMODE, [0.9, 0.9, 0.9], 0, (w - 0.1) / 2.6), T([w / 2, 0.08, 0]));
  } else {
    const t = style === 'wood' ? 0.05 : 0.06;
    const mat = style === 'wood' ? M.WOOD : M.METAL;
    const col = style === 'wood' ? [0.62, 0.48, 0.34] : style === 'security' ? [0.36, 0.4, 0.46] : [0.48, 0.5, 0.48];
    o.append(box(w - 0.04, h - 0.02, t, mat, col, { bottom: true }), T([w / 2, 0.01, 0]));
    // panels / kick plate
    o.append(box(w * 0.75, 0.02 + h * 0.3, t + 0.012, mat, col.map((v) => v * 0.85), { bottom: true }), T([w / 2, h * 0.55, 0]));
    if (style !== 'wood') o.append(box(w - 0.1, 0.25, t + 0.01, M.METAL, [0.3, 0.3, 0.3], { bottom: true }), T([w / 2, 0.04, 0]));
    if (style === 'security') o.append(box(0.32, 0.22, t + 0.02, M.PLAIN, [0.92, 0.82, 0.12], { bottom: true }), T([w / 2, 1.5, 0]));
    if (style === 'metal') o.append(box(w * 0.5, 0.3, t + 0.015, M.PLAIN, [0.08, 0.1, 0.12], { bottom: true }), T([w / 2, 1.55, 0])); // wired window
    // handles (both sides)
    for (const s of [-1, 1]) o.append(box(0.14, 0.03, 0.03, M.METAL, [0.75, 0.72, 0.65]), T([w - 0.16, 1.02, s * (t / 2 + 0.03)]));
    o.append(box(0.04, 0.12, t + 0.04, M.METAL, [0.6, 0.6, 0.6], { bottom: true }), T([w - 0.16, 0.96, 0]));
  }
  return { o, c };
}

export class Doors {
  constructor(world, renderer, nav) {
    this.list = []; this.byId = {}; this.nav = nav; this.col = world.collision;
    for (const spec of world.doors) {
      const g = doorGeometry(spec.style, spec.width, spec.height);
      const d = {
        ...spec, angle: 0, target: 0, locked: spec.lock !== 'none', open: false, broken: false,
        model: mat4.create(), objects: [], lastNoise: 0,
      };
      if (renderer) {
        if (g.o.idx.length) d.objects.push({ mesh: renderer.createMesh(g.o), model: d.model, visible: true, cutout: false, castShadow: true, bsphere: [spec.hinge[0], spec.hinge[1] + 1, spec.hinge[2], spec.width + 1] });
        if (g.c.idx.length) d.objects.push({ mesh: renderer.createMesh(g.c), model: d.model, visible: true, cutout: true, castShadow: true, bsphere: [spec.hinge[0], spec.hinge[1] + 1, spec.hinge[2], spec.width + 1] });
      }
      // collider covering the leaf; inserted with an enlarged radius so it stays in the hash while swinging
      const t = spec.style === 'gate' || spec.style === 'cage' ? 0.12 : 0.1;
      const cx = spec.hinge[0] + Math.cos(spec.closedYaw) * spec.width / 2, cz = spec.hinge[2] - Math.sin(spec.closedYaw) * spec.width / 2;
      d.collider = this.col.addBox(cx, spec.hinge[1] + spec.height / 2, cz, spec.width, spec.height, t, spec.closedYaw, {
        surface: spec.style === 'wood' ? 'wood' : 'metal', door: spec.id, blocksSight: !(spec.style === 'gate' || spec.style === 'cage'), walkable: false,
      });
      const r0 = d.collider.rad; d.collider.rad = spec.width * 1.1; this.col._insert(d.collider); d.collider.rad = r0;
      // closed-door footprint for the nav grid
      const ex = Math.cos(spec.closedYaw) * spec.width, ez = -Math.sin(spec.closedYaw) * spec.width;
      d.rect = {
        minX: Math.min(spec.hinge[0], spec.hinge[0] + ex) - 0.3, maxX: Math.max(spec.hinge[0], spec.hinge[0] + ex) + 0.3,
        minZ: Math.min(spec.hinge[2], spec.hinge[2] + ez) - 0.3, maxZ: Math.max(spec.hinge[2], spec.hinge[2] + ez) + 0.3,
      };
      this.list.push(d); this.byId[d.id] = d;
      this._apply(d); this._navBlock(d);
    }
  }
  get(id) { return this.byId[id]; }
  // Center of the doorway (for interaction prompts and AI).
  center(d) { return [d.hinge[0] + Math.cos(d.closedYaw) * d.width / 2, d.hinge[1] + 1.1, d.hinge[2] - Math.sin(d.closedYaw) * d.width / 2]; }
  setOpen(d, open, instant = false) {
    d.open = open; d.target = open ? 1 : 0; if (instant) d.angle = d.target;
    this._navBlock(d); this._apply(d);
  }
  unlock(d) { d.locked = false; this._navBlock(d); }
  _navBlock(d) {
    if (!this.nav) return;
    // Locked doors block AI paths; unlocked ones can be pushed open by the creature.
    this.nav.setBlockedRect(d.rect.minX, d.rect.maxX, d.rect.minZ, d.rect.maxZ, d.locked && !d.open);
  }
  _apply(d) {
    const yaw = d.closedYaw + d.openDir * OPEN_ANGLE * d.angle;
    mat4.compose(d.model, d.hinge, 0, yaw, 0);
    const c = d.collider; const w = d.width;
    c.cx = d.hinge[0] + Math.cos(yaw) * w / 2; c.cz = d.hinge[2] - Math.sin(yaw) * w / 2;
    c.cos = Math.cos(yaw); c.sin = Math.sin(yaw); c.ry = yaw;
  }
  update(dt) {
    for (const d of this.list) {
      if (Math.abs(d.angle - d.target) < 1e-3) continue;
      d.angle = damp(d.angle, d.target, d.speed || 4.5, dt);
      if (Math.abs(d.angle - d.target) < 2e-3) d.angle = d.target;
      this._apply(d);
    }
  }
  objects() { const out = []; for (const d of this.list) out.push(...d.objects); return out; }
  serialize() { const s = {}; for (const d of this.list) s[d.id] = { open: d.open, locked: d.locked }; return s; }
  restore(s) { for (const d of this.list) { const v = s?.[d.id]; if (!v) continue; d.locked = v.locked; this.setOpen(d, v.open, true); this._navBlock(d); } }
}
