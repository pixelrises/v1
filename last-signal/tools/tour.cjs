// Visite guidée de débogage : téléporte le joueur et capture des images. usage: node tools/tour.cjs scenes.json
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const scenes = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); const W = +process.argv[3] || 1280, H = +process.argv[4] || 720;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: W, height: H } }); const logs = [];
  p.on('console', (m) => { if (m.type() === 'error') logs.push('E: ' + m.text()); }); p.on('pageerror', (e) => logs.push('PAGEERROR: ' + e.message));
  await p.goto('http://localhost:8765/index.html?debug'); await p.waitForFunction(() => window.__ready || window.__err, null, { timeout: 120000 });
  await p.click('[data-id=new]'); await p.waitForTimeout(500);
  for (const s of scenes) {
    await p.evaluate((s) => { const g = window.__game, sim = g.sim, pl = sim.player; for (const k in (s.flags || {})) sim.setFlag(k, s.flags[k]); if (s.inv) for (const k in s.inv) sim.inv.items[k] = s.inv[k]; pl.x = s.x; pl.z = s.z; pl.y = s.y ?? g.level.H.at(s.x, s.z); pl.yaw = s.yaw ?? 0; pl.pitch = s.pitch ?? 0; pl.vy = 0; if (s.flash !== undefined) sim.flash.on = !!s.flash; sim.creature.state = 'patrol'; if (s.creature) { const c = sim.creature; c.e.x = s.creature[0]; c.e.z = s.creature[1]; c.e.y = s.creature[2] ?? pl.y; c.yaw = s.cyaw ?? 0; if (s.cstate) c.state = s.cstate; } sim.creature.relocT = 999; g.debugCam = s.cam ? { x: s.cam[0], y: s.cam[1], z: s.cam[2], yaw: s.cam[3], pitch: s.cam[4] } : null; if (s.hp !== undefined) pl.health = s.hp; }, s);
    await p.waitForTimeout(s.wait || 900); await p.screenshot({ path: `screenshots/${s.name}.png` }); console.log('shot', s.name);
  }
  console.log(logs.join('\n')); await b.close();
})();
