// Test e2e navigateur réel (Chromium + SwiftShader). usage: node tests/e2e/run.cjs   (serveur sur :8765)
const { chromium } = require('playwright'); const fs = require('fs');
const URL = process.env.URL || 'http://localhost:8765/index.html?debug&fixedres'; const R = []; const logs = [];
const ok = (n, c, d = '') => { R.push({ n, ok: !!c, d }); console.log((c ? 'PASS ' : 'FAIL ') + n + (d ? ' — ' + d : '')); };
(async () => {
  fs.mkdirSync('screenshots', { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); }); p.on('pageerror', (e) => logs.push('PAGEERROR ' + e.message));
  const shot = (n) => p.screenshot({ path: `screenshots/e2e_${n}.png` });
  const G = (f, a) => p.evaluate(f, a); const st = () => G(() => window.__game.state);
  await p.goto(URL); await p.waitForFunction(() => window.__ready || window.__err, null, { timeout: 120000 });
  ok('démarrage sans erreur', await G(() => !!window.__ready && !window.__err)); await p.waitForTimeout(800); await shot('menu');
  ok('menu : 4 boutons', (await p.locator('[data-id=new],[data-id=howto],[data-id=settings],[data-id=continue]').count()) === 4);
  ok('Continuer désactivé sans sauvegarde', await p.locator('[data-id=continue]').isDisabled().catch(() => true));
  await p.click('[data-id=howto]'); ok('instructions', await p.locator('text=/Z|W/').count() > 0); await shot('howto'); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await p.click('[data-id=settings]'); await p.selectOption('#set-quality', 'low'); ok('qualité basse appliquée', await G(() => window.__game.renderer.quality === 'low')); await shot('settings');
  await G(() => { window.__game.setSetting('quality', 'medium'); window.__game.setSetting('sens', 1.4); window.__game.setSetting('reduceMotion', true); });
  ok('réglages persistés', await G(() => JSON.parse(localStorage.getItem('lastsignal.save.v1.settings')).sens === 1.4)); await G(() => window.__game.setSetting('reduceMotion', false));
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await p.click('[data-id=new]'); await p.waitForTimeout(1200); ok('nouvelle partie → play', (await st()) === 'play'); await shot('play_start');
  // mouvement
  const pos = () => G(() => { const q = window.__game.sim.player; return [q.x, q.z]; }); const a = await pos();
  await p.keyboard.down('KeyW'); await p.waitForTimeout(2500); await p.keyboard.up('KeyW'); const b2 = await pos();
  ok('déplacement clavier (W)', Math.hypot(b2[0] - a[0], b2[1] - a[1]) > 1.5, `Δ=${Math.hypot(b2[0] - a[0], b2[1] - a[1]).toFixed(2)} m`);
  await p.keyboard.down('ShiftLeft'); await p.keyboard.down('KeyW'); await p.waitForTimeout(1500); const stam = await G(() => window.__game.sim.player.stamina); await p.keyboard.up('KeyW'); await p.keyboard.up('ShiftLeft'); ok('sprint draine l\'endurance', stam < 100, stam.toFixed(0));
  await p.keyboard.press('KeyF'); await p.waitForTimeout(300); ok('lampe F', await G(() => window.__game.sim.flash.on)); await shot('flashlight');
  await G(() => { const s = window.__game.sim; s.player.health = 50; s.inv.add('medkit'); s.inv.add('battery'); });
  await p.keyboard.press('Tab'); await p.waitForTimeout(300); ok('inventaire Tab', (await st()) === 'panel'); await shot('inventory');
  await p.click('[data-id=use-medkit]'); await p.waitForTimeout(400); ok('trousse de soin utilisée', (await G(() => window.__game.sim.player.health)) >= 99, String(await G(() => window.__game.sim.player.health))); ok('panneau fermé après usage', (await st()) === 'play');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); ok('pause Esc', (await st()) === 'paused'); await shot('pause');
  const t0 = await G(() => window.__game.sim.playTime); await p.waitForTimeout(700); ok('simulation gelée en pause', Math.abs((await G(() => window.__game.sim.playTime)) - t0) < 0.01);
  await p.click('[data-id=resume]'); await p.waitForTimeout(300); ok('reprise', (await st()) === 'play');
  // collisions : le portail
  await G(() => { const g = window.__game, pl = g.sim.player; pl.x = 0; pl.z = -9; pl.y = g.level.H.at(0, -9); pl.yaw = 0; g.sim.creature.relocT = 999; g.sim.creature.update = () => {}; });
  await p.keyboard.down('KeyW'); await p.waitForTimeout(4000); await p.keyboard.up('KeyW'); const gz = (await pos())[1]; ok('collision : portail fermé', gz > -14.1, `z=${gz.toFixed(2)}`); await shot('gate_blocked');
  // interaction réelle : la cisaille
  await G(() => { const g = window.__game, s = g.sim, c = s.pickups.find((x) => x.id === 'cutters'); const pl = s.player; pl.x = c.x; pl.z = c.z - 0.8; pl.y = g.level.H.at(pl.x, pl.z); pl.yaw = Math.PI; pl.pitch = -0.5; });
  await p.waitForTimeout(500); await shot('pickup_target'); const tgt = await G(() => window.__game.sim.target && window.__game.sim.target.kind); ok('cible d\'interaction détectée', tgt === 'pickup', String(tgt));
  await p.keyboard.press('KeyE'); await p.waitForTimeout(400); ok('ramassage via E', await G(() => window.__game.sim.inv.has('cutters')));
  // sauvegarde / continuer
  await G(() => window.__game.sim.completeHold('bolt')); await p.waitForTimeout(300); ok('checkpoint écrit', await G(() => !!localStorage.getItem('lastsignal.save.v1')));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.click('[data-id=tomenu]'); await p.waitForTimeout(500); ok('retour menu', (await st()) === 'menu'); await shot('menu_with_save');
  ok('Continuer actif', !(await p.locator('[data-id=continue]').isDisabled())); await p.click('[data-id=continue]'); await p.waitForTimeout(800);
  ok('continuer restaure la progression', await G(() => window.__game.sim.flags.boltCut && window.__game.sim.inv.has('cutters')));
  // défaite
  await G(() => window.__game.sim.hurt(100, 'creature')); await p.waitForTimeout(2600); ok('défaite', (await st()) === 'defeat'); await shot('defeat');
  await p.click('[data-id=retry]'); await p.waitForTimeout(800); ok('reprise après défaite', (await st()) === 'play' && await G(() => window.__game.sim.player.health === 100));
  // victoire scriptée (progression via flags + temps réel court)
  await G(() => { const s = window.__game.sim, g = window.__game; s.creature.update = () => {}; const P = s.level; s.setFlag('transmitted'); const lz = s.level.ctx; void lz; s.player.x = 0; });
  await G(() => { const s = window.__game.sim; const L = window.__LM; void L; });
  const lz = await G(async () => { const m = await import('/src/world/zones.js'); return m.P.lz; });
  await G((lz) => { const g = window.__game, s = g.sim; s.player.x = lz.x - 8; s.player.z = lz.z; s.player.y = g.level.H.at(s.player.x, s.player.z); s.flags.beaconOn = true; s.flags.heliLanded = true; }, lz);
  await p.waitForTimeout(1500); ok('victoire', (await st()) === 'victory'); await p.waitForTimeout(3000); await shot('victory');
  ok('victoire : écran + bouton menu', await p.locator('[data-id=victory-again], [data-id=victory-menu]').count() > 0);
  await p.click('[data-id=victory-again]'); await p.waitForTimeout(800); ok('Rejouer après victoire', (await st()) === 'play' && await G(() => window.__game.sim.player.health === 100 && !window.__game.sim.flags.victory));
  // viewports
  for (const [w, h, n] of [[1920, 1080, 'xl'], [820, 1180, 'tab'], [390, 844, 'phone'], [320, 640, 'narrow']]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(600); const ov = await G(() => document.documentElement.scrollWidth > innerWidth + 1); ok(`viewport ${w}×${h} sans débordement`, !ov); await shot('vp_' + n); }
  await p.setViewportSize({ width: 1280, height: 720 });
  // perf
  await G(() => { const g = window.__game; g.sim.mode === 'play' || g.newGame(); }); await p.waitForTimeout(500);
  const perf = {}; for (const q of ['low', 'medium', 'high']) { await G((q) => { window.__game.setSetting('quality', q); window.__game.perf.n = 0; window.__game.perf.i = 0; }, q); await p.waitForTimeout(1500); await p.keyboard.down('KeyW'); await p.waitForTimeout(6000); await p.keyboard.up('KeyW'); perf[q] = await G(() => { const s = window.__game.perfStats(); return { avgFps: +s.avgFps.toFixed(1), p95ms: +s.p95ms.toFixed(1), worstMs: +s.worstMs.toFixed(1), cpuMs: +s.cpuMs.toFixed(1), draws: s.draws, tris: s.tris, scale: s.scale }; }); }
  fs.writeFileSync('docs/perf.json', JSON.stringify({ note: 'Chromium headless + SwiftShader (rendu logiciel) — NON représentatif d\'un GPU réel', viewport: '1280x720', perf }, null, 2)); console.log('perf', JSON.stringify(perf));
  const real = logs.filter((l) => !/GPU stall|ReadPixels|Autoplay|AudioContext/i.test(l)); ok('aucune erreur console', real.length === 0, real.slice(0, 3).join(' | '));
  const f = R.filter((r) => !r.ok); console.log(`\n${R.length - f.length}/${R.length} OK`); fs.writeFileSync('docs/e2e-results.json', JSON.stringify(R, null, 2)); await b.close(); process.exit(f.length ? 1 : 0);
})().catch((e) => { console.error('CRASH', e); process.exit(2); });
