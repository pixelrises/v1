// Keyboard + mouse. Uses physical key codes, so WASD and ZQSD (AZERTY) both work untouched.
export class Input {
  constructor(canvas) {
    this.canvas = canvas; this.down = new Set(); this.hit = new Set(); this.dx = 0; this.dy = 0; this.locked = false; this.enabled = false;
    this.noLock = new URLSearchParams(location.search).has('nolock'); this.dragging = false;
    this.onLockChange = null;
    addEventListener('keydown', (e) => {
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown'].includes(e.code) && this.enabled) e.preventDefault();
      if (!e.repeat) this.hit.add(e.code); this.down.add(e.code);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.down.clear());
    document.addEventListener('mousemove', (e) => { if (this.locked || (this.noLock && this.dragging)) { this.dx += e.movementX || 0; this.dy += e.movementY || 0; } });
    canvas.addEventListener('mousedown', () => { this.dragging = true; if (this.enabled && !this.locked && !this.noLock) this.lock(); });
    addEventListener('mouseup', () => (this.dragging = false));
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; if (this.onLockChange) this.onLockChange(this.locked); });
    document.addEventListener('pointerlockerror', () => { this.lockDenied(); });
  }
  lock() { if (this.noLock) return; try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { this.lockDenied(); }); } catch (e) { this.lockDenied(); } }
  // pointer lock refused (sandboxed frame, embedded viewer): fall back to click-and-drag look instead of blocking the game
  lockDenied() { this.lockFailed = true; this.noLock = true; if (this.onLockFail) this.onLockFail(); }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  pressed(code) { return this.hit.has(code); }
  held(code) { return this.down.has(code); }
  axis() {
    const f = (this.held('KeyW') || this.held('ArrowUp') ? 1 : 0) - (this.held('KeyS') || this.held('ArrowDown') ? 1 : 0);
    const r = (this.held('KeyD') || this.held('ArrowRight') ? 1 : 0) - (this.held('KeyA') || this.held('ArrowLeft') ? 1 : 0);
    return [f, r];
  }
  endFrame() { this.hit.clear(); this.dx = 0; this.dy = 0; }
}
