// Performance measurement in a real browser: frame time per quality preset and viewpoint, plus
// the cost of the simulation alone (no rendering). Usage: node tests/e2e/perf.mjs
// Writes docs/perf-results.json. IMPORTANT: in this sandbox Chromium renders WebGL2 through
// SwiftShader (CPU software rasteriser). Numbers here are a worst case and are NOT representative
// of a machine with a GPU; they are reported as measured.
import fs from 'node:fs';
import os from 'node:os';
import { launch } from './lib.mjs';

const SECONDS = +(process.env.PERF_SECONDS || 6);
const VIEWS = [
  { name: 'forest road', p: [6, 0, 120], yaw: 0, flash: true },
  { name: 'compound gate', p: [2, 0, -24], yaw: 0.1, flash: false },
  { name: 'technical building', p: [15, 0.12, -93], yaw: Math.PI, flash: true },
  { name: 'underground relay', p: [40, -8, -141], yaw: Math.PI, flash: true },
];
const QUALITIES = (process.env.PERF_QUALITIES || 'low,medium,high').split(',');
const W = +(process.env.PERF_W || 1280), H = +(process.env.PERF_H || 720);

const ctx = await launch({ port: 5197, width: W, height: H });
const { page } = ctx;
const out = { date: new Date().toISOString(), seconds: SECONDS, viewport: [W, H], loadMs: ctx.loadMs, cpu: os.cpus()[0]?.model, cores: os.cpus().length,
  renderer: await page.evaluate(() => { const gl = window.__TLS.game.renderer.gl; const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); }),
  results: [], simulation: null };
console.log(`renderer: ${out.renderer} · viewport ${W}×${H} · ${SECONDS}s per sample`);

await page.evaluate(() => { const T = window.__TLS; T.startNew(); T.game.player.hasFlashlight = true; T.game.flags.power = true; });
for (const q of QUALITIES) {
  await page.evaluate((q) => { const T = window.__TLS; T.settings.quality = q; T.game.applySettings?.(T.settings); T.game.renderer.setQuality(q); }, q);
  for (const v of VIEWS) {
    await page.evaluate((v) => { const T = window.__TLS; T.teleport(v.p[0], v.p[1], v.p[2], v.yaw); T.game.player.flashOn = v.flash; T.game.player.battery = 100; }, v);
    await page.waitForTimeout(1500); // warm-up (shader/texture uploads, chunk streaming)
    await page.evaluate(() => window.__TLS.resetPerf());
    await page.waitForTimeout(SECONDS * 1000);
    const r = await page.evaluate(() => ({ ...window.__TLS.perf(), stats: { ...window.__TLS.game.renderer.stats } }));
    const fps = r.frame.avg ? 1000 / r.frame.avg : 0;
    out.results.push({ quality: q, view: v.name, fps: +fps.toFixed(1), frameMs: r.frame, cpuMs: r.cpu, canvas: r.size, draws: r.stats.draws, tris: r.stats.tris });
    console.log(`${q.padEnd(6)} ${v.name.padEnd(20)} ${fps.toFixed(1).padStart(5)} fps · frame p50 ${r.frame.p50} ms p95 ${r.frame.p95} ms · main-thread ${r.cpu.avg} ms · ${r.stats.draws} draws · ${(r.stats.tris / 1000).toFixed(0)}k tris`);
  }
}
// simulation cost alone (AI chase + player + audio-less update), measured with the deterministic step
out.simulation = await page.evaluate(() => {
  const T = window.__TLS; const g = T.game;
  T.teleport(-20, 0, -60, 0); g.player.health = 1e9;
  g.creature.spawn([-20, 0, -75], 'chase'); g.creature.lastKnown = g.player.pos.slice(); g.creature.memory = 5;
  const n = 600; const t0 = performance.now(); T.step(n / 60); const ms = (performance.now() - t0) / n;
  return { framesSimulated: n, msPerUpdate: +ms.toFixed(3), creatureState: g.creature.state };
});
console.log(`simulation: ${out.simulation.msPerUpdate} ms per 60 Hz update (creature ${out.simulation.creatureState})`);
fs.writeFileSync(new URL('../../docs/perf-results.json', import.meta.url), JSON.stringify(out, null, 2));
await ctx.close();
