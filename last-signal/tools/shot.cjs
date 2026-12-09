// usage: node shot.cjs "<url>" out.png [w h]
const { chromium } = require('playwright');
(async () => {
  const [url, out, w = 1280, h = 720] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: +w, height: +h } });
  const logs = []; p.on('console', (m) => logs.push(m.type() + ': ' + m.text())); p.on('pageerror', (e) => logs.push('PAGEERROR: ' + e.message));
  await p.goto(url); await p.waitForFunction(() => window.__done || window.__err, null, { timeout: 120000 }).catch((e) => logs.push('timeout'));
  console.log(JSON.stringify(await p.evaluate(() => window.__done || window.__err)));
  await p.screenshot({ path: out }); console.log(logs.slice(0, 15).join('\n')); await b.close();
})();
