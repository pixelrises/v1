// Frame-rate measurement in the browser available here. Usage: node tools/perf.mjs
// IMPORTANT: in this environment Chromium has no GPU — WebGL runs on SwiftShader (CPU software
// rasteriser). The numbers written to docs/perf-results.json are therefore a worst-case CPU
// measurement, NOT what a real GPU gives. The renderer string is recorded with the results.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { boot } from '../tests/e2e/helpers.mjs';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const VIEWS = [['forêt / route', 3, 118, 6, 1.2, 100], ['cour (courant rétabli)', -4, 10, -20, 6, -40], ['salle de contrôle', 1.5, -27.5, 0, 1.2, -32], ['galerie -1', 12, -36, -10, -3.8, -36]];
const out = { date: new Date().toISOString(), viewport: '1280x720 @1x', results: [] };
for (const quality of ['low', 'medium', 'high']) {
  const B = await boot(); const { page } = B;
  const t0 = Date.now(); await B.reopen(); out.loadMs = Date.now() - t0;
  await page.click('[data-act="new"]'); await page.click('.intro');
  await page.evaluate((q) => { const g = __game; g.settings.quality = q; g.renderer.setQuality(q); g.state.flags.power = true; g.state.phase = 1; for (const d of g.world.doors) { if (d.locked) g.interact.unlock(d); g.interact.setDoor(d, true, true); } T.quiet(); }, quality);
  for (const [name, x, z, lx, ly, lz] of VIEWS) {
    await page.evaluate(([x, z, lx, ly, lz]) => { const p = __game.player; if (ly < -1) p.teleport(x, -5, z, 0); else T.tp(x, z, 0); T.aim(lx, ly, lz); T.tick(20); T.aim(lx, ly, lz); }, [x, z, lx, ly, lz]);
    await page.waitForTimeout(1500);
    const r = await page.evaluate(() => new Promise((res) => { const ts = []; let n = 0; const t0 = performance.now(); const f = (t) => { ts.push(t); n++; if (performance.now() - t0 < 6000) requestAnimationFrame(f); else { const d = []; for (let i = 1; i < ts.length; i++) d.push(ts[i] - ts[i - 1]); d.sort((a, b) => a - b); const g = __game; res({ frames: n, fps: +((n - 1) / ((ts[ts.length - 1] - ts[0]) / 1000)).toFixed(2), frameMsMedian: +d[Math.floor(d.length / 2)].toFixed(1), frameMsWorst: +d[d.length - 1].toFixed(1), draws: g.renderer.stats.draws, tris: g.renderer.stats.tris, canvas: [g.canvas.width, g.canvas.height] }); } }; requestAnimationFrame(f); }));
    out.results.push({ quality, view: name, ...r }); console.log(quality.padEnd(7), name.padEnd(24), JSON.stringify(r));
  }
  const info = await page.evaluate(() => { const g = __game, gl = g.renderer.gl, ext = gl.getExtension('WEBGL_debug_renderer_info'); return { renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), buildMs: g.buildMs, userAgent: navigator.userAgent, cores: navigator.hardwareConcurrency, heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null }; });
  Object.assign(out, info); await B.close();
}
mkdirSync(ROOT + 'docs', { recursive: true }); writeFileSync(ROOT + 'docs/perf-results.json', JSON.stringify(out, null, 1));
console.log('renderer:', out.renderer, '| world build ms:', out.buildMs, '| page load→menu ms:', out.loadMs);
