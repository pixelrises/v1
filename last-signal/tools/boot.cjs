const { chromium } = require('playwright');
(async () => {
  const [url = 'http://localhost:8765/index.html?debug', out = 'screenshots/dev_menu.png'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const logs = []; p.on('console', (m) => { if (m.type() !== 'warning') logs.push(m.type() + ': ' + m.text()); }); p.on('pageerror', (e) => logs.push('PAGEERROR: ' + e.message));
  await p.goto(url); await p.waitForFunction(() => window.__ready || window.__err, null, { timeout: 120000 }).catch(() => logs.push('timeout'));
  await p.waitForTimeout(1500); await p.screenshot({ path: out }); console.log(await p.evaluate(() => window.__err || 'ready')); console.log(logs.slice(0, 20).join('\n')); await b.close();
})();
