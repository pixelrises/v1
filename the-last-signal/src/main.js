// Entry point: wires settings, input, audio, UI and the game together; runs the frame loop and
// the screen state machine (menu → playing ↔ paused/journal/note/puzzle → dead/victory).
import { Game } from './game/game.js';
import { UI } from './ui/ui.js';
import { Input } from './player/input.js';
import { AudioEngine } from './audio/audio.js';
import { loadSettings, saveSettings, DEFAULT_SETTINGS, SAVE_KEY, SETTINGS_KEY, parseSave } from './game/state.js';
import { STAGES, NOTES } from './game/story.js';

const params = new URLSearchParams(location.search);
const TEST = params.has('test') || params.has('debug');
let storage = null; try { storage = window.localStorage; storage.getItem('x'); } catch { storage = null; }

const canvas = document.getElementById('view');
const ui = new UI();
const input = new Input(canvas);
const audio = new AudioEngine();
const settings = loadSettings(storage);
// first launch: follow the OS "reduce motion" preference until the player chooses otherwise
try { if (!storage?.getItem(SETTINGS_KEY) && window.matchMedia('(prefers-reduced-motion: reduce)').matches) settings.reduceMotion = true; } catch { /* matchMedia unavailable */ }
const game = new Game({ canvas, ui, audio, input, settings, storage, test: TEST });
let mode = 'loading'; // loading | menu | playing | paused | journal | over
let returnTo = 'menu';

ui.onUiSound = () => audio.play('ui', null, { freq: 760 });
ui.bindSettings(settings, (k, v) => {
  settings[k] = v; saveSettings(storage, settings); game.applySettings(settings);
});
input.onLockChange = (locked) => {
  ui.show('clickResume', false);
  if (!locked && mode === 'playing' && game.state === 'playing' && !TEST) pause();
};

function refreshContinue() {
  const s = parseSave(storage?.getItem(SAVE_KEY));
  ui.setContinue(s ? `${STAGES[s.stage]?.title || ''}` : null);
}
function toMenu() {
  mode = 'menu'; game.state = 'menu'; audio.stopAllLoops(); input.unlock(); input.clear();
  ui.only('menu'); ui.hud(false); refreshContinue(); ui.focusFirst('menu');
  game.player = null;
}
function startPlaying() {
  mode = 'playing'; ui.only(); ui.hud(true); input.clear(); audio.init(); audio.resume(); input.lock(); canvas.focus();
}
function pause() {
  if (mode !== 'playing') return;
  game.closePuzzle(); ui.closeNote();
  mode = 'paused'; input.unlock(); input.clear(); audio.suspend();
  ui.only('pause'); ui.focusFirst('pause');
}
function resume() {
  mode = 'playing'; ui.only(); ui.hud(true); input.clear(); audio.resume(); input.lock();
}
function openJournal() {
  if (game.state !== 'playing') return;
  mode = 'journal'; input.unlock(); input.clear(); ui.hud(true); ui.openJournal(game);
}
function closeJournal() { ui.show('journal', false); if (mode === 'journal') { resume(); } else if (mode === 'paused') ui.show('pause'); }

ui.on('new', () => { audio.init(); game.newGame(); startPlaying(); });
ui.on('continue', () => { audio.init(); if (game.continueGame()) startPlaying(); });
ui.on('settings', () => { returnTo = mode === 'paused' ? 'pause' : 'menu'; ui.fillSettings(settings); ui.only('settings'); ui.focusFirst('settings'); });
ui.on('help', () => { returnTo = mode === 'paused' ? 'pause' : 'menu'; ui.keyLabels(input); ui.only('help'); ui.focusFirst('help'); });
ui.on('back', () => { ui.only(returnTo); ui.focusFirst(returnTo); });
ui.on('resetSettings', () => { Object.assign(settings, DEFAULT_SETTINGS); saveSettings(storage, settings); ui.fillSettings(settings); game.applySettings(settings); });
ui.on('resume', resume);
ui.on('journal', () => { ui.openJournal(game); });
ui.on('closeJournal', closeJournal);
ui.on('readNote', (el) => { const id = el.dataset.note; ui.show('journal', false); game.audio.play('paper'); ui.openNote(NOTES[id], () => { ui.openJournal(game); }); });
ui.on('closeNote', () => { ui.closeNote(); input.clear(); if (mode === 'playing') input.lock(); });
ui.on('retry', () => { ui.only(); game.retry(); startPlaying(); });
ui.on('quit', toMenu);
document.getElementById('clickResume').addEventListener('click', () => { input.lock(); ui.show('clickResume', false); });
canvas.addEventListener('click', () => { if (mode === 'playing' && game.state === 'playing') { audio.resume(); input.lock(); } });


// Global keys (menus / pause / journal / notes)
window.addEventListener('keydown', (e) => {
  if (e.code === 'Tab') e.preventDefault();
  if (mode === 'loading' || mode === 'menu') return;
  if (ui.isOpen('note') && (e.code === 'KeyE' || e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter')) {
    e.preventDefault(); ui.closeNote(); input.clear(); if (mode === 'playing') input.lock(); return;
  }
  if (mode === 'playing' && game.state === 'playing') {
    if (e.code === 'Escape' || e.code === 'KeyP') { pause(); return; }
    if (e.code === 'Tab' || e.code === 'KeyJ') { openJournal(); return; }
  } else if (mode === 'journal' && (e.code === 'Tab' || e.code === 'KeyJ' || e.code === 'Escape')) { closeJournal(); return; }
  else if (mode === 'paused' && (e.code === 'Escape' || e.code === 'KeyP') && ui.isOpen('pause')) { resume(); return; }
  else if (mode === 'paused' && e.code === 'Escape' && (ui.isOpen('settings') || ui.isOpen('help'))) { ui.only('pause'); return; }
});
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'playing' && !TEST) pause(); });

// ---------- Frame loop ----------
let last = performance.now();
const perf = { frames: [], cpu: [] };
function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = (now - last) / 1000; last = now;
  const dt = Math.min(0.05, Math.max(0.0005, rawDt));
  if (mode === 'loading') return;
  const t0 = performance.now();
  game.realTime += dt;
  try {
    if (mode === 'menu') game.renderMenu(dt);
    else {
      if (mode === 'playing') {
        game.update(dt);
        if (game.state === 'dead' && mode !== 'over') { mode = 'over'; }
        if (game.state === 'victory') mode = 'over';
      } else if (mode === 'over') game.update(dt);
      game.render(mode === 'paused' || mode === 'journal' ? 0 : dt);
    }
  } catch (err) { console.error(err); }
  input.endFrame();
  perf.frames.push(rawDt * 1000); perf.cpu.push(performance.now() - t0);
  if (perf.frames.length > 600) { perf.frames.shift(); perf.cpu.shift(); }
}

// ---------- Boot ----------
(async () => {
  try {
    await game.load((f, text) => ui.loading(f, text));
  } catch (err) {
    console.error(err); ui.loadError(String(err && err.message || err)); return;
  }
  ui.keyLabels(input);
  toMenu();
  requestAnimationFrame((t) => { last = t; frame(t); });
  if (TEST) installTestHook();
})();

// ---------- Test / debug hook (only with ?test=1 or ?debug) ----------
function installTestHook() {
  const stats = (arr) => { const s = arr.slice().sort((a, b) => a - b); const avg = s.reduce((a, b) => a + b, 0) / (s.length || 1); return { n: s.length, avg: +avg.toFixed(2), p50: +(s[Math.floor(s.length * 0.5)] || 0).toFixed(2), p95: +(s[Math.floor(s.length * 0.95)] || 0).toFixed(2), max: +(s[s.length - 1] || 0).toFixed(2) }; };
  window.__TLS = {
    game, ui, input, audio, settings,
    get mode() { return mode; },
    // advance the simulation deterministically (no rendering) by `seconds`
    step(seconds, dt = 1 / 60) { const n = Math.round(seconds / dt); for (let i = 0; i < n; i++) { game.realTime += dt; game.update(dt); input.endFrame(); if (game.state === 'dead' || game.state === 'victory') { mode = 'over'; } } },
    teleport(x, y, z, yaw) { const P = game.player; P.spawn([x, y, z], yaw ?? P.yaw); },
    look(yaw, pitch = 0) { game.player.yaw = yaw; game.player.pitch = pitch; game.player._camera(0, settings); },
    hold(action, on) { input.setVirtual(action, on); },
    tap(action) { input.tap(action); },
    interactWith(id) { const it = game.interactables.find((i) => i.id === id); if (!it) throw new Error('no interactable ' + id); it.act(); return true; },
    target() { return game.target ? { id: game.target.id, prompt: game.target._prompt } : null; },
    snapshot() { const P = game.player, c = game.creature; return { mode, state: game.state, stage: STAGES[game.stage]?.id, pos: P.pos.map((v) => +v.toFixed(2)), health: P.health, stamina: +P.stamina.toFixed(1), battery: +P.battery.toFixed(1), flash: P.flashOn, crouch: P.crouching, hidden: !!P.hidden, inv: game.inv.toJSON(), flags: { ...game.flags }, creature: { state: c.state, pos: c.pos.map((v) => +v.toFixed(2)), aw: +(c.awareness || 0).toFixed(2), visible: c.visible }, renderer: { ...game.renderer.stats } }; },
    perf() { return { frame: stats(perf.frames), cpu: stats(perf.cpu), quality: game.renderer.qualityName, size: [game.canvas.width, game.canvas.height] }; },
    resetPerf() { perf.frames.length = 0; perf.cpu.length = 0; },
    startNew() { audio.init(); game.newGame(); startPlaying(); },
    pause, resume, toMenu, openJournal, closeJournal,
  };
  window.__TLS_READY = true;
}
