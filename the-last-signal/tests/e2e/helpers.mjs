// Shared Playwright plumbing for the browser tests. Chromium + Playwright are expected to be
// installed globally in the environment (nothing is downloaded here).
import { createRequire } from 'node:module';
import { startServer } from '../../tools/serve.mjs';

export function loadPlaywright() {
  const req = createRequire(import.meta.url);
  try { return req('playwright'); } catch (e) { throw new Error('Playwright introuvable dans cet environnement (require("playwright")). Les tests navigateur ne peuvent pas tourner.'); }
}

export async function boot(opts = {}) {
  const { chromium } = loadPlaywright();
  const port = 5200 + Math.floor(Math.random() * 700), server = await startServer(port);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ viewport: { width: opts.w || 1280, height: opts.h || 720 }, deviceScaleFactor: opts.dpr || 1 });
  const page = await context.newPage();
  const errors = [], logs = [];
  page.on('console', (m) => { const t = m.text(); if (/GPU stall|GL Driver Message/.test(t)) return; logs.push(m.type() + ': ' + t); if (m.type() === 'error') errors.push(t); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
  const url = `http://127.0.0.1:${port}/?nolock${opts.q || ''}`;
  const open = async () => { await page.goto(url); await page.waitForFunction(() => window.__game && window.__game.mode === 'menu', null, { timeout: 90000 }); await page.evaluate(INSTALL); };
  await open();
  return { page, context, errors, logs, url, reopen: open, close: async () => { await browser.close(); server.close(); } };
}

// In-page test driver. It only uses the same inputs a player has (keys held / pressed, where the
// camera points), plus teleports when a test explicitly wants to skip travel.
export const INSTALL = `(() => {
  const g = window.__game;
  const T = window.T = {
    tick(n = 1) { for (let i = 0; i < n; i++) { if (g.mode !== 'play' || g.ui.modalOpen) return false; g.step(1 / 60); g.input.endFrame(); } return true; },
    hold(code, on) { if (on) g.input.down.add(code); else g.input.down.delete(code); },
    release() { g.input.down.clear(); },
    key(code) { g.input.hit.add(code); T.tick(1); },
    aim(x, y, z) { const p = g.player, dx = x - p.pos.x, dy = y - p.eyeY, dz = z - p.pos.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); p.lightDir = [-Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch)]; },
    prompt() { T.tick(2); return g.prompt; },
    useAt(x, y, z) { T.aim(x, y, z); T.tick(2); const pr = g.prompt; if (pr) T.key('KeyE'); return pr; },
    tp(x, z, yaw = 0, y) { const p = g.player; p.teleport(x, y === undefined ? g.coll.groundAt(x, z, 3).y : y, z, yaw); p.pitch = 0; T.tick(2); },
    pos() { const p = g.player.pos; return { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), layer: g.player.layer }; },
    // walk (really walk: held keys + collisions) along a nav path to a point
    walkTo(x, z, o = {}) {
      const p = g.player, layer = o.layer === undefined ? p.layer : o.layer;
      const path = g.nav.findPath({ layer: p.layer, x: p.pos.x, z: p.pos.z }, { layer, x, z });
      if (!path) return { ok: false, reason: 'no path', from: T.pos() };
      let t = 0, doors = 0; T.hold('KeyW', true); if (o.sprint) T.hold('ShiftLeft', true);
      for (let i = 1; i < path.length; i++) {
        const w = path[i]; let budget = 8 + Math.hypot(w.x - p.pos.x, w.z - p.pos.z) / 0.9, stuck = 0, recentred = 0, lx = p.pos.x, lz = p.pos.z;
        while (Math.hypot(w.x - p.pos.x, w.z - p.pos.z) > 0.5) {
          p.yaw = Math.atan2(-(w.x - p.pos.x), -(w.z - p.pos.z)); p.pitch = 0;
          if (!T.tick(1)) { T.release(); return { ok: false, reason: 'interrupted: ' + g.mode, at: T.pos() }; }
          t += 1 / 60; budget -= 1 / 60;
          if (stuck % 10 === 0) { const d = g.world.doors.find((d) => !d.open && !d.broken && !d.locked && Math.hypot(d.cx - p.pos.x, d.cz - p.pos.z) < 1.5); if (d) { T.aim(d.cx, d.y + 1.15, d.cz); T.tick(2); if (g.prompt === 'Ouvrir la porte') { T.key('KeyE'); doors++; } } }
          if (++stuck % 60 === 0) { if (Math.hypot(p.pos.x - lx, p.pos.z - lz) < 0.15 && !recentred) { const d = g.world.doors.filter((d) => d.open || d.broken).sort((u, v) => Math.hypot(u.cx - p.pos.x, u.cz - p.pos.z) - Math.hypot(v.cx - p.pos.x, v.cz - p.pos.z))[0]; if (d && Math.hypot(d.cx - p.pos.x, d.cz - p.pos.z) < 2) { recentred = 1; for (let k = 0; k < 50 && Math.hypot(d.cx - p.pos.x, d.cz - p.pos.z) > 0.12; k++) { p.yaw = Math.atan2(-(d.cx - p.pos.x), -(d.cz - p.pos.z)); T.tick(1); } lx = 1e9; } }
            else if (Math.hypot(p.pos.x - lx, p.pos.z - lz) < 0.15) { T.release(); return { ok: false, reason: 'stuck', at: T.pos(), wp: w, prompt: g.prompt, doors: g.world.doors.filter((d) => Math.hypot(d.cx - p.pos.x, d.cz - p.pos.z) < 3).map((d) => [d.id, d.open, d.locked, d.broken]) }; } lx = p.pos.x; lz = p.pos.z; }
          if (budget < 0) { T.release(); return { ok: false, reason: 'timeout', at: T.pos(), wp: w }; }
        }
      }
      T.release(); T.tick(20);
      return { ok: true, t: +t.toFixed(1), len: path.length, doors, at: T.pos() };
    },
    state() { const s = g.state; return JSON.parse(JSON.stringify({ flags: s.flags, inv: s.inv, notes: s.notes.length, phase: s.phase, evac: s.evac, gen: s.gen, sel: s.sel, time: s.time, stats: s.stats })); },
    creature() { const c = g.creature; return { state: c.state, active: c.active, x: +c.pos.x.toFixed(1), z: +c.pos.z.toFixed(1), layer: c.layer, awareness: +c.awareness.toFixed(2), dist: +Math.hypot(c.pos.x - g.player.pos.x, c.pos.z - g.player.pos.z).toFixed(1) }; },
    fix(id) { const f = g.world.fixtures[id]; return [f.x, f.y, f.z]; },
    pickup(id) { const p = g.world.pickups.find((q) => q.id === id); return p ? [p.x, p.y, p.z, p.taken] : null; },
    note(id) { const n = g.world.notes.find((q) => q.id === id); return [n.x, n.y, n.z]; },
    quiet() { g.creature.sleep(); g.director.wakeIn = -1; },
  };
})()`;

export function reporter() {
  const results = []; let group = '';
  return {
    results,
    section(name) { group = name; console.log('\n' + name); },
    check(name, cond, detail) { const pass = !!cond; results.push({ group, name, pass, detail: detail === undefined ? undefined : detail }); console.log(`  ${pass ? 'ok  ' : 'FAIL'} ${name}${detail !== undefined && !pass ? '  → ' + JSON.stringify(detail) : ''}`); return pass; },
    summary() { const failed = results.filter((r) => !r.pass); return { total: results.length, passed: results.length - failed.length, failed: failed.length, failures: failed }; },
  };
}
