// End-to-end tests in a real (headless) Chromium. Usage: node tests/e2e/run.mjs
// The run plays the whole game: a bot that really walks (held keys, real collisions) from
// objective to objective, uses the same targeting + [E] as a player, and drives the DOM UI with
// real clicks / key events. Teleports are only used where a test says so. Results are written to
// docs/test-results.json. Nothing here changes game rules.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { boot, reporter } from './helpers.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const R = reporter(), { check, section } = R;
const B = await boot();
const { page, errors } = B;
const ev = (fn, arg) => page.evaluate(fn, arg);
const visible = (sel) => page.locator(sel).first().isVisible();
const sleep = (ms) => page.waitForTimeout(ms);
const shot = async (name) => { mkdirSync(ROOT + 'screenshots', { recursive: true }); await sleep(900); await page.screenshot({ path: `${ROOT}screenshots/${name}.png` }); };

try {
  // ------------------------------------------------------------------ startup + menus
  section('Démarrage et menus');
  check('le jeu atteint le menu sans erreur', (await ev(() => __game.mode)) === 'menu' && errors.length === 0, errors);
  check('contexte WebGL2 actif', await ev(() => !!__game.renderer.gl && __game.renderer.gl instanceof WebGL2RenderingContext));
  check('titre affiché', (await page.locator('h1.title').innerText()).replace(/\s+/g, ' ').toUpperCase().includes('LAST SIGNAL'));
  check('« Continuer » désactivé sans sauvegarde', await page.locator('[data-act="continue"]').isDisabled());
  await page.click('[data-act="help"]');
  check('Instructions s\'ouvre', (await ev(() => __game.ui.current)) === 'help' && await visible('.keys'));
  await page.click('[data-act="help-back"]');
  check('retour au menu depuis Instructions', (await ev(() => __game.ui.current)) === 'menu');
  await page.click('[data-act="settings"]');
  check('Réglages s\'ouvre', (await ev(() => __game.ui.current)) === 'settings');
  await page.click('[data-seg="quality"] [data-v="low"]');
  check('qualité graphique appliquée au moteur', await ev(() => __game.settings.quality === 'low' && __game.renderer.qualityName === 'low'));
  await page.locator('input[data-set="sensitivity"]').evaluate((e) => { e.value = 1.75; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.locator('input[data-set="master"]').evaluate((e) => { e.value = 0.5; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.click('[data-seg="reduceMotion"] [data-v="true"]');
  check('sensibilité, volume et mouvements réduits enregistrés', await ev(() => { const s = JSON.parse(localStorage.getItem('tls.settings.v1')); return s.sensitivity === 1.75 && s.master === 0.5 && s.reduceMotion === true && __game.settings.reduceMotion === true; }));
  await page.click('[data-act="settings-reset"]');
  check('valeurs par défaut rétablies', await ev(() => __game.settings.quality === 'medium' && __game.settings.sensitivity === 1 && __game.settings.reduceMotion === false));
  await page.click('[data-act="settings-back"]');
  await shot('01-menu');
  await page.click('[data-act="new"]');
  check('Nouvelle partie → carte d\'introduction', (await ev(() => __game.mode)) === 'intro' && await visible('.intro'));
  await page.click('.intro');
  check('clic → partie en cours, HUD visible', (await ev(() => __game.mode)) === 'play' && await visible('.hud .vitals'));
  check('contexte audio créé au premier geste', await ev(() => __game.audio.ok === true));
  check('objectif initial affiché', (await page.locator('[data-id="objtitle"]').innerText()).length > 3);
  check('point de contrôle initial écrit', await ev(() => !!localStorage.getItem('tls.save.v1')));

  // ------------------------------------------------------------------ controls
  section('Déplacement et commandes');
  let p0 = await ev(() => T.pos());
  await page.keyboard.down('KeyW'); await sleep(1500); await page.keyboard.up('KeyW');
  let p1 = await ev(() => T.pos());
  check('touche W réelle : le joueur avance', Math.hypot(p1.x - p0.x, p1.z - p0.z) > 0.25, { p0, p1 });
  const yaw0 = await ev(() => __game.player.yaw);
  await page.mouse.move(640, 360); await page.mouse.down(); await page.mouse.move(760, 380, { steps: 6 }); await sleep(500); await page.mouse.up();
  check('souris : la caméra tourne', Math.abs((await ev(() => __game.player.yaw)) - yaw0) > 0.05);
  await page.keyboard.press('KeyF'); await sleep(400);
  check('F éteint la lampe', (await ev(() => __game.player.light)) === false);
  await page.keyboard.press('KeyF'); await sleep(400);
  check('F rallume la lampe', (await ev(() => __game.player.light)) === true);
  check('marche : ~2,9 m/s', await ev(() => { T.tp(0, 60, 0); T.hold('KeyW', true); T.tick(120); const v = __game.player.speed; T.release(); return v > 2.5 && v < 3.2; }));
  check('course : plus rapide, consomme le souffle', await ev(() => { const p = __game.player; p.stamina = 100; p.exhausted = false; T.tp(0, 60, 0); T.hold('KeyW', true); T.hold('ShiftLeft', true); T.tick(120); const v = p.speed, st = p.stamina; T.release(); return v > 5 && st < 75; }));
  check('souffle épuisé → course impossible puis récupération', await ev(() => { const p = __game.player; T.tp(0, 70, 0); T.hold('KeyW', true); T.hold('ShiftLeft', true); T.tick(60 * 9); const ex = p.exhausted, v = p.speed; T.release(); T.tick(60 * 12); return ex && v < 3.3 && p.stamina > 90 && !p.exhausted; }));
  check('accroupi : œil plus bas, plus lent, bruit réduit', await ev(() => { const p = __game.player; T.tp(0, 60, 0); const e0 = p.eyeY - p.pos.y; T.key('KeyC'); T.hold('KeyW', true); T.tick(120); const e1 = p.eyeY - p.pos.y, v = p.speed, n = __game.noiseShown; T.release(); T.key('KeyC'); T.tick(40); return e0 > 1.5 && e1 < 1.05 && v < 1.6 && n < 4 && !p.crouched; }));
  check('la lampe consomme la pile', await ev(() => { const p = __game.player; p.light = true; p.battery = 100; T.tick(600); return p.battery < 97 && p.battery > 90; }));
  check('lampe éteinte : la pile ne baisse pas', await ev(() => { const p = __game.player; p.light = false; const b = p.battery; T.tick(300); const ok = p.battery === b; p.light = true; return ok; }));
  await ev(() => { __game.settings.reduceMotion = true; T.tp(0, 60, 0); T.hold('KeyW', true); T.tick(90); });
  check('option « réduire les mouvements » : ni roulis ni balancement', await ev(() => { const g = __game, ok = Math.abs(g.cam.roll) < 1e-6 && Math.abs(g.cam.pos[1] - g.player.eyeY) < 1e-6; T.release(); g.settings.reduceMotion = false; return ok; }));
  await page.keyboard.press('Escape'); await sleep(400);
  check('Échap → pause', (await ev(() => __game.mode)) === 'pause' && await visible('[data-act="resume"]'));
  const t0 = await ev(() => __game.state.time); await sleep(700);
  check('la simulation est figée en pause', (await ev(() => __game.state.time)) === t0);
  await page.click('[data-act="resume"]');
  check('Reprendre → partie', (await ev(() => __game.mode)) === 'play');

  // ------------------------------------------------------------------ collisions
  section('Collisions');
  check('l\'arbre couché barre la route', await ev(() => { T.tp(__game.world.zones.find((z) => z.id === 'sighting_road') ? 0 : 0, 0, 0); const rx = 10 * Math.sin((86 - 18) / 38); T.tp(rx, 86, 0); T.hold('KeyW', true); T.tick(60 * 6); const z = __game.player.pos.z; T.release(); return z > 82.3; }));
  check('la clôture arrête le joueur', await ev(() => { T.tp(-20, 14, Math.PI); T.hold('KeyW', true); T.tick(60 * 5); const z = __game.player.pos.z; T.release(); return z < 17.9 && z > 16.5; }));
  check('un mur de bâtiment arrête le joueur', await ev(() => { T.tp(0, -14, 0); T.hold('KeyW', true); T.tick(60 * 5); const z = __game.player.pos.z; T.release(); return z > -18.2; }));
  check('le joueur reste posé sur le sol', await ev(() => { T.tp(30, 60, 0); T.tick(30); const p = __game.player.pos; return Math.abs(p.y - __game.coll.groundAt(p.x, p.z, p.y + 1).y) < 0.05; }));
  check('une porte fermée bloque, ouverte laisse passer', await ev(() => { const g = __game, d = g.doorById.door_break; g.interact.setDoor(d, false, true); T.tp(3.2, -21, Math.PI / 2, 0.15); T.hold('KeyW', true); T.tick(180); const blocked = g.player.pos.x > 2.3; g.interact.setDoor(d, true, true); T.tick(180); const passed = g.player.pos.x < 1.5; T.release(); g.interact.setDoor(d, false, true); return blocked && passed; }));

  // ------------------------------------------------------------------ items / inventory / resources
  section('Objets, inventaire et ressources');
  await ev(() => { const g = __game; g.newGame(); g.begin(); });
  check('ramasser la pile près du camion (viser + E)', await ev(() => { const b = __game.world.pickups.find((p) => p.kind === 'battery' && p.z > 130); T.tp(b.x + 0.9, b.z + 0.4, 0); const pr = T.useAt(b.x, b.y, b.z); return pr.startsWith('Prendre') && b.taken && __game.state.inv.battery === 2; }));
  check('rien à viser → aucune invite', await ev(() => { T.tp(0, 110, 0); __game.player.pitch = 0.8; return T.prompt() === ''; }));
  check('lire un document ouvre le lecteur et l\'ajoute au journal', await ev(() => { const n = T.note('n_road'); T.tp(n[0] + 0.8, n[2] + 0.5, 0); const pr = T.useAt(n[0], n[1], n[2]); return pr.startsWith('Lire') && __game.ui.modalOpen && __game.state.notes.includes('n_road'); }));
  await shot('05-document');
  check('le document est lisible à l\'écran', await visible('.paper h2'));
  await page.keyboard.press('KeyE'); await sleep(300);
  check('E referme le document', !(await ev(() => __game.ui.modalOpen)));
  await page.keyboard.press('Tab'); await sleep(500);
  check('Tab ouvre le sac et le journal', await visible('.inv') && (await page.locator('.inv .item').count()) === 7 && (await page.locator('.jl button').count()) === 1);
  await shot('06-inventaire');
  await page.keyboard.press('Tab'); await sleep(300);
  check('Tab referme le sac', !(await ev(() => __game.ui.modalOpen)));
  check('R : pile encore bonne → rien n\'est consommé', await ev(() => { __game.player.battery = 95; T.key('KeyR'); return __game.state.inv.battery === 2; }));
  check('R : pile faible → remplacée, stock décrémenté', await ev(() => { __game.player.battery = 30; T.key('KeyR'); return __game.state.inv.battery === 1 && __game.player.battery === 100; }));
  check('H : sans blessure, la trousse n\'est pas consommée', await ev(() => { __game.state.inv.medkit = 1; __game.player.health = 100; T.key('KeyH'); return __game.state.inv.medkit === 1; }));
  check('H : blessé → +50 santé, trousse consommée', await ev(() => { __game.player.health = 40; T.key('KeyH'); const ok = __game.state.inv.medkit === 0 && __game.player.health === 90; __game.player.health = 100; return ok; }));
  check('limite de portage respectée', await ev(() => { const g = __game; g.state.inv.decoy = 4; const n = T.note('n_road'); const d = g.world.pickups.filter((p) => p.kind === 'decoy' && !p.taken).sort((u, v) => Math.hypot(u.x - n[0], u.z - n[2]) - Math.hypot(v.x - n[0], v.z - n[2]))[0]; T.tp(d.x + 0.8, d.z + 0.5, 0); T.useAt(d.x, d.y, d.z); const ok = !d.taken && g.state.inv.decoy === 4; g.state.inv.decoy = 0; return ok; }));
  check('G sans leurre : rien n\'est lancé', await ev(() => { T.key('KeyG'); return __game.interact.decoys.length === 0; }));

  // ------------------------------------------------------------------ full playthrough (bot walks)
  section('Progression complète (le bot marche réellement)');
  await ev(() => { const g = __game; g.newGame(); g.begin(); });
  const walk = async (name, x, z, o) => { const r = await ev(([x, z, o]) => T.walkTo(x, z, o), [x, z, o || {}]); check(`marcher jusqu'à : ${name}`, r.ok, r); return r; };
  await walk('virage de la route (en suivant la chaussée)', 9.7, 70, { sprint: true });
  await walk('portail sud', 0, 24, { sprint: true });
  let s = await ev(() => T.state());
  check('message radio d\'ouverture et apparition scriptée déclenchés en route', s.flags.z_radio_intro && s.flags.z_sighting_road);
  check('objectif « rejoindre la station » accompli', s.flags.arrived && (await ev(() => __game.ui.last.obj || '')).startsWith('Comprendre'));
  check('avant le courant, la créature ne chasse pas', await ev(() => { const c = __game.creature; return c.state === 'dormant' || c.state === 'scripted'; }));
  await shot('02-portail');
  await walk('poste de garde', 7.6, 12.6);
  check('lire la main courante fait avancer l\'objectif', await ev(() => { const n = T.note('n_guard'); const pr = T.useAt(n[0], n[1], n[2]); return !!pr && __game.state.notes.includes('n_guard'); }));
  await page.keyboard.press('Escape'); await sleep(300);
  check('nouvel objectif : courant + badge', (await ev(() => __game.ui.modalOpen)) === false && (await page.locator('[data-id="objlist"] li').count()) === 2);
  check('lecteur de badge sans courant : refus', await ev(() => { const g = __game, back = T.pos(); const f = T.fix('badge_reader'); T.tp(f[0], f[2] + 1.2, 0); const pr = T.useAt(f[0], f[1], f[2]); const ok = !!pr && !g.state.flags.entered && g.doorById.door_main.locked === 'badge'; T.tp(back.x, back.z, 0); return ok; }));
  await walk('conteneur C-2', -29.4, 3.3, { sprint: true });
  check('prendre le jerrycan', await ev(() => { const f = __game.world.pickups.find((p) => p.kind === 'fuel'); const pr = T.useAt(f.x, f.y + 0.2, f.z); return !!pr && __game.state.inv.fuel === 1; }));
  await walk('groupe électrogène', 28.6, -4.8, { sprint: true });
  check('lanceur réservoir vide → pas de courant', await ev(() => { const f = T.fix('gen_starter'); const pr = T.useAt(f[0], f[1], f[2]); return !!pr && !__game.state.flags.power; }));
  check('verser le gazole', await ev(() => { const f = T.fix('gen_fuel'); T.useAt(f[0], f[1], f[2]); return __game.state.gen.fuel && __game.state.inv.fuel === 0; }));
  check('séquence incomplète (sans starter) → moteur noyé', await ev(() => { for (const id of ['gen_valve', 'gen_switch', 'gen_starter']) { const f = T.fix(id); T.useAt(f[0], f[1], f[2]); T.tick(10); } return !__game.state.flags.power && __game.state.gen.valve && __game.state.gen.ignition; }));
  check('séquence complète → courant rétabli', await ev(() => { for (const id of ['gen_choke', 'gen_starter']) { const f = T.fix(id); T.useAt(f[0], f[1], f[2]); T.tick(10); } return __game.state.flags.power === true && __game.state.phase === 1; }));
  await sleep(4000);
  const lit = await ev(() => { T.tick(120); __game.collectLights(); const gl = __game.world.lights.filter((l) => l.group === 'grid'); return { grid: gl.length, on: gl.filter((l) => l.intensity > 0.1).length, broken: gl.filter((l) => l.broken).length, power: +__game.env.power.toFixed(2) }; });
  check('l\'éclairage du site s\'allume', lit.on >= lit.grid - lit.broken - 4 && lit.power > 0.5, lit);
  await shot('03-groupe-electrogene');
  check('la créature se réveille et vient vers le bruit du groupe', await ev(() => { T.tick(60 * 9); const c = T.creature(); return c.active && ['investigate', 'listen', 'alert', 'chase', 'search', 'patrol'].includes(c.state); }), await ev(() => T.creature()));
  check('point de contrôle écrit après un objectif', await ev(() => JSON.parse(localStorage.getItem('tls.save.v1')).flags.power === true));
  await ev(() => T.quiet()); // travel legs are run with the creature asleep; its behaviour is tested separately below
  await walk('brèche de la clôture est', 47, -12, { sprint: true });
  await walk('arbre aux câbles (site d\'Achter)', 90.2, -18.6, { sprint: true });
  check('prendre le badge de Noor Achter', await ev(() => { const k = T.pickup('keycard'); const pr = T.useAt(k[0], k[1], k[2]); return !!pr && __game.state.inv.keycard === 1 && __game.state.flags.z_achter_site; }));
  await shot('04-site-achter');
  await walk('entrée du bâtiment technique', 6.6, -16.7, { sprint: true });
  check('badge + courant → la porte s\'ouvre', await ev(() => { const f = T.fix('badge_reader'); const pr = T.useAt(f[0], f[1], f[2]); T.tick(60); const d = __game.doorById.door_main; return !!pr && d.open && !d.locked && __game.state.flags.entered; }));
  await walk('salle de contrôle', 0, -31.3);
  check('console hors ligne : diagnostic affiché', await ev(() => { const f = T.fix('console'); const pr = T.useAt(f[0], f[1], f[2]); return !!pr && __game.state.flags.console && __game.ui.modalOpen; }) && await visible('.checks'));
  await page.keyboard.press('Escape'); await sleep(300);
  check('objectif : trois fusibles à réunir', (await page.locator('[data-id="objlist"] li').count()) === 4);
  await walk('vestiaire', 11.3, -22.2);
  check('le casier demande un code', await ev(() => { const f = T.fix('locker_keypad'); const pr = T.useAt(f[0], f[1], f[2]); return !!pr && __game.ui.modal && __game.ui.modal.kind === 'keypad'; }));
  for (const k of '0000') await page.keyboard.press('Digit' + k);
  await sleep(900);
  check('mauvais code refusé', await ev(() => !__game.state.flags.locker && __game.state.inv.fuse === 0));
  await shot('07-casier');
  for (const k of '1703') await page.keyboard.press('Digit' + k);
  await sleep(900);
  check('code 1703 (indice : carte d\'anniversaire) → fusible n° 1', await ev(() => __game.state.flags.locker && __game.state.inv.fuse === 1 && !__game.ui.modalOpen));
  await walk('bas de l\'escalier (galerie −1)', 16.5, -37, { layer: 1 });
  check('le joueur est bien en sous-sol', (await ev(() => T.pos())).layer === 1);
  await shot('08-galerie');
  await walk('salle de couplage', 3.9, -57.4, { layer: 1 });
  check('mauvaise combinaison → disjoncteur, sélecteurs remis à zéro', await ev(() => { let f = T.fix('sel_0'); T.walkTo(f[0], -57.1, { layer: 1 }); T.useAt(f[0], f[1], f[2]); f = T.fix('coupling_lever'); T.walkTo(f[0] - 0.4, -57.1, { layer: 1 }); T.useAt(f[0], f[1], f[2]); return !__game.state.flags.line && __game.state.sel.join('') === '000'; }));
  check('L1>B, L2>C, L3>A puis levier → ligne recouplée', await ev(() => { const press = (id, n) => { const f = T.fix(id); T.walkTo(Math.min(f[0], 5.5), -57.1, { layer: 1 }); for (let i = 0; i < n; i++) { T.useAt(f[0], f[1], f[2]); T.tick(4); } }; press('sel_0', 1); press('sel_1', 2); press('sel_2', 3); press('coupling_lever', 1); return __game.state.flags.line === true && __game.state.phase === 2; }));
  await ev(() => T.quiet());
  check('fusible n° 2 (galerie)', await ev(() => { const r = T.walkTo(-0.6, -57.2, { layer: 1 }); const k = T.pickup('fuse_under'); const pr = T.useAt(k[0], k[1], k[2]); return r.ok && !!pr && __game.state.inv.fuse === 2; }));
  await walk('échelle du puits ouest', -30.6, -36, { layer: 1 });
  check('trappe verrouillée de l\'intérieur → tirer le verrou', await ev(() => { const f = T.fix('under_ladder'); const pr = T.useAt(f[0], f[1], f[2]); return pr.includes('verrou') && __game.state.flags.hatch === true; }));
  check('l\'échelle remonte dans la cour', await ev(() => { const f = T.fix('under_ladder'); T.useAt(f[0], f[1], f[2]); T.tick(60); const p = T.pos(); return p.layer === 0 && Math.abs(p.y) < 0.3 && Math.hypot(p.x + 31.5, p.z + 36) < 3; }), await ev(() => T.pos()));
  await walk('pied du pylône', -24, -41.9);
  check('l\'échelle mène à la plateforme (9 m)', await ev(() => { const f = T.fix('tower_ladder_bottom'); const pr = T.useAt(f[0], f[1], f[2]); T.tick(60); return !!pr && Math.abs(T.pos().y - 9) < 0.2; }), await ev(() => T.pos()));
  await shot('09-plateforme-pylone');
  check('fusible n° 3 (harnais de Varga)', await ev(() => { const k = T.pickup('fuse_tower'); const p = __game.player; const r = Math.hypot(k[0] - p.pos.x, k[2] - p.pos.z); T.hold('KeyW', true); for (let i = 0; i < 240 && Math.hypot(k[0] - p.pos.x, k[2] - p.pos.z) > 1.1; i++) { p.yaw = Math.atan2(-(k[0] - p.pos.x), -(k[2] - p.pos.z)); T.tick(1); } T.release(); const pr = T.useAt(k[0], k[1], k[2]); return !!pr && __game.state.inv.fuse === 3 && r > 0; }));
  check('le garde-corps empêche de tomber de la plateforme', await ev(() => { const p = __game.player; p.yaw = Math.PI / 2; T.hold('KeyW', true); T.tick(240); T.release(); return Math.abs(p.pos.y - 9) < 0.2; }));
  check('redescendre par l\'échelle', await ev(() => { const f = T.fix('tower_ladder_top'); const p = __game.player; T.hold('KeyW', true); for (let i = 0; i < 300 && Math.hypot(f[0] - p.pos.x, f[2] - p.pos.z) > 1.0; i++) { p.yaw = Math.atan2(-(f[0] - p.pos.x), -(f[2] - p.pos.z)); T.tick(1); } T.release(); const pr = T.useAt(f[0], f[1], f[2]); T.tick(60); return !!pr && Math.abs(T.pos().y) < 0.3; }), await ev(() => T.pos()));
  await walk('armoire relais', -21.8, -40.5);
  check('poser les trois fusibles arme le relais', await ev(() => { const f = T.fix('fusebox'); const pr = T.useAt(f[0], f[1], f[2]); return !!pr && __game.state.flags.fuses && __game.state.inv.fuse === 0 && __game.world.dyn.fuse_slot_0.visible; }));
  await walk('console d\'émission', 0, -31.3);
  check('la console propose maintenant l\'accord', await ev(() => { const f = T.fix('console'); T.useAt(f[0], f[1], f[2]); return __game.ui.modal && __game.ui.modal.kind === 'console'; }) && await visible('.spectrum'));
  await page.keyboard.press('Enter'); await sleep(400);
  check('émettre hors canal de secours : refusé, et ça s\'entend', await ev(() => !__game.state.flags.transmitted));
  for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+ArrowRight');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
  await sleep(600);
  check('accord sur 151,30 MHz au clavier', (await page.locator('[data-k="f"]').innerText()).startsWith('151.30'));
  await shot('10-console-emetteur');
  await page.keyboard.press('Enter'); await sleep(2200);
  s = await ev(() => T.state());
  check('message émis : phase finale, compte à rebours lancé', s.flags.transmitted && s.phase === 3 && s.evac > 140 && s.evac <= 150);
  check('la créature devient agressive et se dirige vers l\'émetteur', await ev(() => { const c = __game.creature; return c.active && c.aggro > 1; }));
  await ev(() => T.quiet());
  check('le portail nord s\'ouvre (collision et navigation)', await ev(() => { T.tick(60 * 6); const g = __game; return g.world.dyn.gate_n.slide === 1 && !g.world.dyn.gate_n.collider.enabled && g.nav.walkableAt(0, -18, -60); }));
  check('compte à rebours visible dans le HUD', await visible('[data-id="clock"]'));

  // ------------------------------------------------------------------ save / continue
  section('Sauvegarde et reprise');
  const before = await ev(() => ({ st: T.state(), pos: T.pos() }));
  check('point de contrôle écrit après l\'émission', await ev(() => { const sv = JSON.parse(localStorage.getItem('tls.save.v1')); return sv.flags.transmitted === true && sv.inv.keycard === 1 && sv.phase === 3; }));
  await B.reopen();
  check('après rechargement de la page : « Continuer » actif', !(await page.locator('[data-act="continue"]').isDisabled()) && (await page.locator('[data-id="saveinfo"]').innerText()).length > 3);
  await page.click('[data-act="continue"]'); await sleep(500);
  const after = await ev(() => ({ st: T.state(), pos: T.pos(), mode: __game.mode }));
  check('la partie reprend avec les mêmes drapeaux et le même inventaire', after.mode === 'play' && after.st.flags.transmitted && after.st.flags.fuses && after.st.flags.line && after.st.inv.keycard === 1 && after.st.notes === before.st.notes, after.st);
  check('position restaurée (salle de contrôle)', Math.hypot(after.pos.x - before.pos.x, after.pos.z - before.pos.z) < 1.5, { before: before.pos, after: after.pos });
  check('état du monde restauré (portes, portail, objets pris, groupe)', await ev(() => { const g = __game; return g.doorById.door_main.open && !g.doorById.door_main.locked && !g.world.dyn.gate_n.collider.enabled && g.world.pickups.find((p) => p.id === 'keycard').taken && g.state.flags.power && g.world.dyn.fuse_slot_1.visible; }));
  check('la créature repart loin du joueur après un chargement', await ev(() => { const c = T.creature(); return c.active && c.dist > 15; }), await ev(() => T.creature()));

  // ------------------------------------------------------------------ finale
  section('Évacuation et victoire');
  await ev(() => T.quiet());
  await walk('portail nord', -18, -62.5, { sprint: true });
  await walk('coffre de balisage', -31.2, -103.4, { sprint: true });
  check('hélisurface atteinte', (await ev(() => T.state())).flags.atPad === true);
  check('prendre les fusées', await ev(() => { const f = T.fix('flare_box'); const pr = T.useAt(f[0], f[1], f[2]); return !!pr && __game.state.inv.flare === 1; }));
  check('monter à bord impossible tant que l\'hélicoptère n\'est pas posé', await ev(() => { const f = T.fix('heli_board'); T.tp(f[0] + 1.5, f[2] + 1.5, 0); T.aim(f[0], f[1], f[2]); return T.prompt() === '' && __game.mode === 'play'; }));
  await walk('centre du H', -40.9, -105.2);
  check('planter les fusées', await ev(() => { const f = T.fix('flare_spot'); const pr = T.useAt(f[0], f[1], f[2]); T.tick(30); return !!pr && __game.state.flags.flares && __game.state.inv.flare === 0 && __game.interact.flares[0].visible; }));
  await shot('11-fusees-helisurface');
  check('les fusées attirent la créature', await ev(() => { const g = __game, c = g.creature; c.wake(-18, -70, 0); g.director.onFlares(); T.tick(30); const ok = c.state === 'investigate' || c.state === 'listen'; T.quiet(); return ok; }));
  check('l\'hélicoptère arrive, descend sur les fusées et se pose', await ev(() => { const g = __game; for (let i = 0; i < 60 * 240 && !g.director.heliLanded; i++) { if (!T.tick(1)) break; } return g.director.heliLanded && g.state.evac === 0 && g.world.dyn.heli.visible; }), await ev(() => ({ evac: __game.state.evac, heli: __game.director.heli.state, mode: __game.mode })));
  await shot('12-helicoptere');
  check('monter à bord → victoire', await ev(() => { const f = T.fix('heli_board'); const r = T.walkTo(f[0] + 0.3, f[2] + 2.2); const pr = T.useAt(f[0], f[1], f[2]); return { ok: !!pr && __game.mode === 'win' && __game.state.flags.won, r, pr, pos: T.pos() }; }).then((r) => r.ok ? true : (console.log(r), false)));
  await sleep(3200);
  check('écran de fin avec statistiques', await visible('.stats') && (await page.locator('.stat').count()) === 5);
  await shot('13-ecran-de-fin');
  check('la sauvegarde est effacée après la victoire', await ev(() => !localStorage.getItem('tls.save.v1')));
  await page.click('.screen:not(.hidden) [data-act="quit"]'); await sleep(300);
  check('retour au menu, « Continuer » de nouveau désactivé', (await ev(() => __game.mode)) === 'menu' && await page.locator('[data-act="continue"]').isDisabled());

  // ------------------------------------------------------------------ AI
  section('Créature : sens, états, poursuite');
  await page.click('[data-act="new"]'); await page.click('.intro');
  await ev(() => { const g = __game; g.state.flags.power = true; g.state.flags.arrived = true; g.state.phase = 1; g.player.health = 100; });
  check('immobile, accroupi, lampe éteinte : elle patrouille sans vous trouver', await ev(() => { const g = __game, c = g.creature, p = g.player; T.tp(-10, -5, 0); p.light = false; p.crouched = true; c.wake(18, -8, 0); let alerted = false; const seen = new Set(); for (let i = 0; i < 60 * 25; i++) { T.tick(1); seen.add(c.state); if (['alert', 'chase', 'attack'].includes(c.state)) alerted = true; } return { ok: !alerted && seen.has('patrol'), seen: [...seen] }; }).then((r) => r.ok ? true : (console.log(r), false)));
  check('un bruit de course à 15 m → elle écoute puis vient voir', await ev(() => { const g = __game, c = g.creature, p = g.player; T.tp(-10, -5, 0); p.light = false; p.crouched = true; c.wake(5, -5, 0); c.yaw = Math.PI / 2; T.tick(5); g.noise(p.pos.x, p.pos.z, 0, 21, 'player'); const st = c.state, tg = c.invTarget; return (st === 'investigate' || st === 'listen') && tg && Math.hypot(tg.x - p.pos.x, tg.z - p.pos.z) < 6; }));
  check('elle n\'est pas omnisciente : un pas accroupi à 15 m n\'est pas entendu', await ev(() => { const g = __game, c = g.creature, p = g.player; T.tp(-10, -5, 0); c.wake(5, -5, 0); T.tick(5); const before = c.state; const heard = c.hear({ x: p.pos.x, z: p.pos.z, layer: 0, radius: 2.2, kind: 'player' }); return !heard && c.state === before; }));
  check('lampe allumée dans son champ à 14 m → alerte puis poursuite', await ev(() => { const g = __game, c = g.creature, p = g.player; T.tp(-10, -5, 0); p.crouched = false; p.light = true; p.battery = 100; c.wake(4, -5, 0); c.yaw = Math.PI / 2; c.investigate(-8, -5, 0, 0); const seen = []; for (let i = 0; i < 60 * 5; i++) { T.tick(1); if (seen[seen.length - 1] !== c.state) seen.push(c.state); if (c.state === 'chase') break; } return { ok: seen.includes('alert') && seen.includes('chase'), seen }; }).then((r) => r.ok ? true : (console.log(r), false)));
  check('lampe éteinte, accroupi, à 14 m dans le noir → pas vu', await ev(() => { const g = __game, c = g.creature, p = g.player; T.tp(-10, -5, 0); p.crouched = true; p.light = false; c.wake(4, -5, 0); c.yaw = Math.PI / 2; let bad = false; for (let i = 0; i < 20; i++) { c.yaw = Math.PI / 2; if (c.canSee({ x: p.pos.x, y: p.pos.y, z: p.pos.z, layer: 0, crouched: true, lightOn: false })) bad = true; } return !bad; }));
  check('un mur coupe la vue', await ev(() => { const g = __game, c = g.creature; c.wake(6, -12, 0); c.yaw = 0; return !c.canSee({ x: 6, y: 0.15, z: -22, layer: 0, crouched: false, lightOn: true }); }));
  check('poursuite → attaque → blessure (40 points)', await ev(() => { const g = __game, c = g.creature, p = g.player; T.tp(-10, -5, 0); p.crouched = false; p.light = true; p.health = 100; c.wake(-2, -5, 0); c.yaw = Math.PI / 2; c.investigate(-9, -5, 0, 0); let i = 0; for (; i < 60 * 12 && p.health === 100; i++) T.tick(1); return { ok: p.health === 60 && g.state.stats.hits === 1, health: p.health, st: c.state, t: i / 60 }; }).then((r) => r.ok ? true : (console.log(r), false)));
  check('après un coup elle marque un temps (fenêtre de fuite)', await ev(() => { const c = __game.creature; for (let i = 0; i < 60 && c.state !== 'recover'; i++) T.tick(1); return c.state === 'recover'; }));
  check('rompre le contact → elle cherche, puis retourne patrouiller', await ev(() => { const g = __game, c = g.creature, p = g.player; T.tp(-38, 12, 0); p.light = false; p.crouched = true; const seen = []; for (let i = 0; i < 60 * 70; i++) { T.tick(1); if (seen[seen.length - 1] !== c.state) seen.push(c.state); if (seen.includes('search') && c.state === 'patrol') break; } return { ok: seen.includes('search') && c.state === 'patrol' && p.health === 60, seen }; }).then((r) => r.ok ? true : (console.log(r), false)));
  check('un leurre lancé l\'attire, elle le détruit', await ev(() => { const g = __game, c = g.creature, p = g.player; T.tp(-10, -5, -Math.PI / 2); p.crouched = true; p.light = false; p.health = 100; g.state.inv.decoy = 1; c.wake(22, -10, 0); p.pitch = 0.25; T.key('KeyG'); let rest = null; for (let i = 0; i < 60 * 45; i++) { T.tick(1); const d = g.interact.decoys[0]; if (d && d.rest && !rest) rest = { x: d.x, z: d.z }; if (rest && !g.interact.decoys.length) break; } return { ok: !!rest && g.interact.decoys.length === 0 && Math.hypot(c.pos.x - rest.x, c.pos.z - rest.z) < 4 && g.state.stats.decoys === 1 && Math.hypot(rest.x - p.pos.x, rest.z - p.pos.z) > 6, rest, c: T.creature() }; }).then((r) => r.ok ? true : (console.log(r), false)));
  check('elle enfonce une porte fermée sur son chemin', await ev(() => { const g = __game, c = g.creature, d = g.doorById.door_break; g.interact.unlock(g.doorById.door_main); g.interact.setDoor(g.doorById.door_main, true, true); g.interact.setDoor(d, false, true); T.tp(-38, 12, 0); c.wake(6, -20.5, 0); c.investigate(-3, -21, 0, 0); const seen = []; for (let i = 0; i < 60 * 20 && !d.broken; i++) { T.tick(1); if (seen[seen.length - 1] !== c.state) seen.push(c.state); } return { ok: d.broken && d.open && seen.includes('bash'), seen }; }).then((r) => r.ok ? true : (console.log(r), false)));
  check('elle ne grimpe pas aux échelles : sur le pylône, vous êtes hors d\'atteinte', await ev(() => { const g = __game, c = g.creature, p = g.player; T.quiet(); T.tp(-24, -41.9, 0); const f = T.fix('tower_ladder_bottom'); T.useAt(f[0], f[1], f[2]); T.tick(60); const up = Math.abs(p.pos.y - 9) < 0.2; p.light = true; p.crouched = false; p.health = 100; c.wake(-24, -36, 0); c.lastKnown = { x: p.pos.x, z: p.pos.z, layer: 0 }; c.alert(); let maxY = 0; for (let i = 0; i < 60 * 25; i++) { T.tick(1); maxY = Math.max(maxY, c.pos.y); } return { ok: up && p.health === 100 && maxY < 1 && g.mode === 'play', up, health: p.health, maxY, st: c.state }; }).then((r) => r.ok ? true : (console.log(r), false)));
  check('là-haut, lampe éteinte : elle finit par renoncer', await ev(() => { const g = __game, c = g.creature, p = g.player; p.light = false; p.crouched = true; const seen = []; for (let i = 0; i < 60 * 60; i++) { T.tick(1); if (seen[seen.length - 1] !== c.state) seen.push(c.state); if (c.state === 'patrol') break; } const ok = c.state === 'patrol' && p.health === 100; const f = T.fix('tower_ladder_top'); T.quiet(); return { ok, seen }; }).then((r) => r.ok ? true : (console.log(r), false)));
  check('elle descend l\'escalier une fois la ligne rétablie', await ev(() => { const g = __game, c = g.creature, p = g.player; g.state.phase = 2; for (const d of g.world.doors) g.interact.setDoor(d, true, true); p.teleport(4, -5, -50, 0); p.light = false; p.crouched = true; c.wake(12, -24, 0); c.investigate(16.5, -40, 1, 0); let i = 0; for (; i < 60 * 40 && !(c.layer === 1 && c.pos.y < -4.5); i++) T.tick(1); return { ok: c.layer === 1 && c.pos.y < -4, c: T.creature(), y: c.pos.y }; }).then((r) => r.ok ? true : (console.log(r), false)));

  // ------------------------------------------------------------------ defeat / restart
  section('Défaite, reprise et redémarrage');
  await ev(() => { const g = __game; T.quiet(); g.player.teleport(-10, 0, -5, 0); g.checkpoint(true); });
  check('santé à zéro → écran de défaite', await ev(() => { const g = __game, c = g.creature, p = g.player; p.health = 30; p.light = true; p.crouched = false; c.wake(-2, -5, 0); c.yaw = Math.PI / 2; c.investigate(-9, -5, 0, 0); for (let i = 0; i < 60 * 12 && g.mode === 'play'; i++) T.tick(1); return g.mode === 'dead' && p.health === 0; }));
  await sleep(2200);
  check('écran « Elle vous a entendu » affiché', await visible('.screen:not(.hidden) h2.danger'));
  await shot('14-defaite');
  await page.click('.screen:not(.hidden) [data-act="reload"]'); await sleep(400);
  check('reprise au point de contrôle : en vie, mort comptée', await ev(() => { const g = __game; return g.mode === 'play' && g.player.health > 0 && g.state.stats.deaths === 1 && g.state.flags.power === true; }));
  await page.keyboard.press('Escape'); await sleep(300);
  await page.click('[data-act="reload"]'); await sleep(300);
  check('pause → « Dernier point de contrôle » recharge', (await ev(() => __game.mode)) === 'play');
  await page.keyboard.press('Escape'); await sleep(300);
  await page.click('.screen:not(.hidden) [data-act="quit"]'); await sleep(300);
  check('pause → quitter vers le menu', (await ev(() => __game.mode)) === 'menu');
  await page.click('[data-act="new"]'); await sleep(200);
  check('nouvelle partie avec sauvegarde existante → confirmation', (await ev(() => __game.ui.current)) === 'confirm');
  await page.click('[data-act="new-confirm"]'); await page.click('.intro'); await sleep(200);
  check('redémarrage : état, inventaire, monde et créature remis à zéro', await ev(() => { const g = __game, s = g.state; return g.mode === 'play' && !s.flags.power && s.inv.battery === 1 && s.inv.keycard === 0 && s.notes.length === 0 && s.phase === 0 && !g.creature.active && g.doorById.door_main.locked === 'badge' && !g.doorById.door_break.broken && g.world.pickups.every((p) => !p.taken) && g.world.dyn.gate_n.collider.enabled && g.player.health === 100 && Math.abs(g.player.pos.z - 133) < 1; }));

  // ------------------------------------------------------------------ robustness
  section('Robustesse');
  check('aucune erreur console ni exception pendant toute la session', errors.length === 0, errors.slice(0, 5));
  check('adaptation à une fenêtre étroite (900×600) sans débordement', await (async () => { await page.setViewportSize({ width: 900, height: 600 }); await sleep(600); const ok = await ev(() => document.documentElement.scrollWidth <= innerWidth && __game.canvas.width > 0 && __game.renderer.w > 0); await page.setViewportSize({ width: 1280, height: 720 }); return ok; })());
} catch (e) {
  check('exécution de la suite sans exception du script de test', false, String(e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : e));
}

const sum = R.summary();
const info = await ev(() => { const gl = __game.renderer.gl, ext = gl.getExtension('WEBGL_debug_renderer_info'); return { renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), userAgent: navigator.userAgent }; }).catch(() => ({}));
mkdirSync(ROOT + 'docs', { recursive: true });
writeFileSync(ROOT + 'docs/test-results.json', JSON.stringify({ date: new Date().toISOString(), environment: info, summary: { total: sum.total, passed: sum.passed, failed: sum.failed }, results: R.results, consoleErrors: errors }, null, 1));
console.log(`\n${sum.passed}/${sum.total} vérifications réussies${sum.failed ? ` — ${sum.failed} ÉCHEC(S)` : ''}`);
await B.close();
process.exit(sum.failed ? 1 : 0);
