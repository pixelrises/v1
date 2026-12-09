// Capture des panneaux d'interface (clavier, disjoncteurs, tuner, terminal, note, cible d'interaction).
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const logs = [];
  p.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); }); p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
  await p.goto('http://localhost:8765/index.html?debug'); await p.waitForFunction(() => window.__ready || window.__err, null, { timeout: 120000 });
  await p.click('[data-id=new]'); await p.waitForTimeout(800);
  await p.evaluate(() => { window.__game.sim.creature.update = () => {}; });
  for (const k of ['keypad', 'breaker', 'tuner', 'terminal']) {
    await p.evaluate((k) => { const g = window.__game; g.sim.setFlag('genOn'); g.openPanel(k, k === 'terminal' ? undefined : undefined); }, k); await p.waitForTimeout(500); await p.screenshot({ path: `screenshots/panel_${k}.png` });
    await p.evaluate(() => window.__game.closePanel()); await p.waitForTimeout(300);
  }
  await p.evaluate(() => { const g = window.__game; g.sim.readNote('ranger_log'); }); await p.waitForTimeout(500); await p.screenshot({ path: 'screenshots/panel_note.png' });
  console.log(logs.join('\n') || 'no errors'); await b.close();
})();
