// Shared helpers for browser tests: resolves the preinstalled Playwright (no project dependency),
// starts the static server and launches Chromium with a software WebGL2 backend.
import { createRequire } from 'module';
import { execSync } from 'child_process';
import { startServer } from '../../tools/serve.mjs';

export function loadPlaywright() {
  const candidates = [process.cwd() + '/', import.meta.url];
  try { candidates.push(execSync('npm root -g').toString().trim() + '/'); } catch { /* npm missing */ }
  for (const base of candidates) { try { return createRequire(base)('playwright'); } catch { /* next */ } }
  throw new Error('Playwright not found (expected a global install).');
}

export async function launch({ port = 5190, width = 1280, height = 720, query = '?test=1' } = {}) {
  const { chromium } = loadPlaywright();
  const server = await startServer(port);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  const errors = [], warnings = [];
  page.on('console', (m) => { const t = m.text(); if (m.type() === 'error') errors.push(t); else if (m.type() === 'warning' && !t.includes('GL Driver') && !t.includes('GPU stall')) warnings.push(t); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  const url = `http://127.0.0.1:${port}/${query}`;
  const t0 = Date.now();
  await page.goto(url);
  await page.waitForFunction(() => window.__TLS_READY || (document.getElementById('loadError') && !document.getElementById('loadError').hidden), null, { timeout: 180000 });
  const loadMs = Date.now() - t0;
  return { browser, context, page, server, errors, warnings, loadMs, url, async close() { await browser.close(); server.close(); } };
}
