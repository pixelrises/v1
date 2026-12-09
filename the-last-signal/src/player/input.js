// Keyboard / mouse input by physical key code (layout-independent: WASD works as ZQSD on AZERTY).
// Supports pointer lock for mouse look and a virtual layer for automated tests.

export const BINDINGS = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  sprint: ['ShiftLeft', 'ShiftRight'], crouch: ['ControlLeft', 'KeyC'], interact: ['KeyE'], flashlight: ['KeyF'],
  throw: ['KeyG'], heal: ['KeyH'], reload: ['KeyR'], journal: ['Tab', 'KeyJ'], pause: ['Escape', 'KeyP'],
};

export class Input {
  constructor(target) {
    this.target = target;
    this.down = new Set(); this.pressed = new Set();
    this.dx = 0; this.dy = 0; this.mouseDown = false; this.mouseClicked = false;
    this.virtual = new Set(); this.virtualPressed = new Set();
    this.enabled = true; this.labels = {};
    this._onKey = (e) => {
      if (e.type === 'keydown') {
        if (e.code === 'Tab' || (this.locked && (e.code.startsWith('Control') || e.code === 'KeyS' || e.code === 'KeyW'))) e.preventDefault();
        if (!e.repeat) this.pressed.add(e.code);
        this.down.add(e.code);
      } else this.down.delete(e.code);
    };
    this._onMove = (e) => { if (this.locked) { this.dx += e.movementX || 0; this.dy += e.movementY || 0; } };
    this._onMouse = (e) => { if (e.button !== 0) return; this.mouseDown = e.type === 'mousedown'; if (this.mouseDown) this.mouseClicked = true; };
    this._onBlur = () => { this.down.clear(); this.mouseDown = false; };
    window.addEventListener('keydown', this._onKey); window.addEventListener('keyup', this._onKey);
    window.addEventListener('mousemove', this._onMove);
    window.addEventListener('mousedown', this._onMouse); window.addEventListener('mouseup', this._onMouse);
    window.addEventListener('blur', this._onBlur);
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === this.target; this.onLockChange?.(this.locked); });
    this._loadLabels();
  }
  async _loadLabels() {
    try {
      const map = await navigator.keyboard?.getLayoutMap?.();
      if (map) for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyF', 'KeyG', 'KeyH', 'KeyR', 'KeyC', 'KeyJ']) { const k = map.get(code); if (k) this.labels[code] = k.toUpperCase(); }
    } catch { /* not supported */ }
  }
  label(action, index = 0) {
    const code = BINDINGS[action][index] || BINDINGS[action][0];
    if (this.labels[code]) return this.labels[code];
    if (code.startsWith('Key')) return code.slice(3);
    return { ShiftLeft: 'Shift', ControlLeft: 'Ctrl', Tab: 'Tab', Escape: 'Esc', ArrowUp: '↑' }[code] || code;
  }
  lock() { if (!this.locked && this.target.requestPointerLock) { try { const p = this.target.requestPointerLock({ unadjustedMovement: true }); p?.catch?.(() => { try { this.target.requestPointerLock(); } catch { /* ignored */ } }); } catch { try { this.target.requestPointerLock(); } catch { /* ignored */ } } } }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  held(action) { if (this.virtual.has(action)) return true; for (const c of BINDINGS[action]) if (this.down.has(c)) return true; return false; }
  hit(action) { if (this.virtualPressed.has(action)) return true; for (const c of BINDINGS[action]) if (this.pressed.has(c)) return true; return false; }
  consumeMouse() { const d = [this.dx, this.dy]; this.dx = 0; this.dy = 0; return d; }
  endFrame() { this.pressed.clear(); this.virtualPressed.clear(); this.mouseClicked = false; }
  // test helpers
  setVirtual(action, on) { if (on) this.virtual.add(action); else this.virtual.delete(action); }
  tap(action) { this.virtualPressed.add(action); }
  clear() { this.down.clear(); this.virtual.clear(); this.pressed.clear(); this.virtualPressed.clear(); this.dx = this.dy = 0; }
}
