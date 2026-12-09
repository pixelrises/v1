// Entrées clavier / souris (pointer lock). Produit l'objet d'entrée consommé par la simulation.
export class Input {
  constructor(canvas) {
    this.cv = canvas; this.keys = new Set(); this.I = { mx: 0, mz: 0, dyaw: 0, dpitch: 0, sprint: false, crouch: false, interactHeld: false, interactPressed: false, flashPressed: false, batPressed: false, medPressed: false, flarePressed: false };
    this.sens = 1; this.invertY = false; this.locked = false; this.enabled = false; this.handlers = {}; this.crouchToggle = false; this.crouchState = false;
    addEventListener('keydown', (e) => this.key(e, true)); addEventListener('keyup', (e) => this.key(e, false)); addEventListener('blur', () => { this.keys.clear(); this.I.interactHeld = false; });
    addEventListener('mousemove', (e) => { if (!this.enabled || !(this.locked || this.fakeLock)) return; this.I.dyaw += e.movementX * 0.0022 * this.sens; this.I.dpitch += e.movementY * 0.0022 * this.sens * (this.invertY ? -1 : 1); });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === this.cv; if (was && !this.locked && this.handlers.lost) this.handlers.lost(); });
    document.addEventListener('pointerlockerror', () => { this.fakeLock = true; });
  }
  on(n, f) { this.handlers[n] = f; }
  lock() { try { const r = this.cv.requestPointerLock && this.cv.requestPointerLock(); if (r && r.catch) r.catch(() => { this.fakeLock = true; }); } catch { this.fakeLock = true; } }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); this.fakeLock = false; }
  key(e, down) {
    const c = e.code; if (down && !e.repeat && this.handlers.key && this.handlers.key(c, e)) { e.preventDefault(); return; }
    if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c) && this.enabled) e.preventDefault();
    if (down) this.keys.add(c); else this.keys.delete(c);
    if (!this.enabled) return; const I = this.I;
    if (down && !e.repeat) { if (c === 'KeyE') { I.interactPressed = true; } if (c === 'KeyF') I.flashPressed = true; if (c === 'KeyB') I.batPressed = true; if (c === 'KeyH') I.medPressed = true; if (c === 'KeyG') I.flarePressed = true; if (c === 'KeyC' && this.crouchToggle) this.crouchState = !this.crouchState; }
    if (c === 'KeyE') I.interactHeld = down;
  }
  poll(dt) {
    const k = this.keys, I = this.I; if (!this.enabled) { I.mx = I.mz = 0; I.sprint = false; I.crouch = false; return I; }
    I.mx = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0); I.mz = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);
    I.sprint = k.has('ShiftLeft') || k.has('ShiftRight'); I.crouch = this.crouchToggle ? this.crouchState : (k.has('ControlLeft') || k.has('KeyC') || k.has('ControlRight'));
    const ar = (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0), au = (k.has('ArrowDown') ? 1 : 0) - (k.has('ArrowUp') ? 1 : 0); I.dyaw += ar * 1.9 * dt * this.sens; I.dpitch += au * 1.5 * dt * this.sens;
    this.pad(dt, I);
    return I;
  }
  // Manette (mapping standard) : stick gauche = déplacement, stick droit = regard, A = interagir (maintenir), X = lampe,
  // Y = pile, B = trousse de soin, RB = fusée, LB/LT = sprint, L3 = accroupi, Start = pause. Zone morte 0,18, courbe quadratique.
  pad(dt, I) {
    const list = navigator.getGamepads ? navigator.getGamepads() : []; let g = null; for (const x of list) if (x && x.connected && x.mapping === 'standard') { g = x; break; }
    if (!g) { this.padPrev = null; return; }
    const dz = (v) => { const a = Math.abs(v); return a < 0.18 ? 0 : Math.sign(v) * ((a - 0.18) / 0.82) ** 2; }, b = g.buttons.map((x) => x.pressed), pv = this.padPrev || [], edge = (i) => b[i] && !pv[i];
    const mx = dz(g.axes[0]), mz = -dz(g.axes[1]); I.mx = Math.max(-1, Math.min(1, I.mx + mx)); I.mz = Math.max(-1, Math.min(1, I.mz + mz));
    I.dyaw += dz(g.axes[2]) * 2.6 * dt * this.sens; I.dpitch += dz(g.axes[3]) * 2.0 * dt * this.sens * (this.invertY ? -1 : 1);
    if (b[4] || b[6]) I.sprint = true;
    if (this.crouchToggle) { if (edge(10)) this.crouchState = !this.crouchState; } else if (b[10]) I.crouch = true;
    if (edge(0)) I.interactPressed = true; if (b[0]) I.interactHeld = true; else if (pv[0]) I.interactHeld = false;
    if (edge(2)) I.flashPressed = true; if (edge(3)) I.batPressed = true; if (edge(1)) I.medPressed = true; if (edge(5)) I.flarePressed = true;
    if (edge(9) && this.handlers.key) this.handlers.key('Escape', { preventDefault() {} });
    this.padPrev = b;
  }
  reset() { this.keys.clear(); const I = this.I; I.dyaw = I.dpitch = 0; I.interactPressed = I.interactHeld = I.flashPressed = I.batPressed = I.medPressed = I.flarePressed = false; this.crouchState = false; }
}
