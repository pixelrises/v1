// DOM layer: screens, HUD, journal, note reader and puzzle overlays. No game logic lives here.
import { ITEM_INFO, NOTES } from '../game/story.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor() {
    this.screens = {};
    for (const el of document.querySelectorAll('.screen')) this.screens[el.id] = el;
    this.hudEl = $('hud'); this.toastEl = $('toasts');
    this.handlers = {}; this.subTimer = 0; this.puzzleKeys = null; this.lastObj = '';
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-action]'); if (!b || b.disabled) return;
      this.emit(b.dataset.action, b); this.onUiSound?.();
    });
    this._noiseBars = [...$('noiseBars').children];
  }
  on(action, fn) { this.handlers[action] = fn; }
  emit(action, el) { this.handlers[action]?.(el); }
  show(id, on = true) { this.screens[id]?.classList.toggle('show', on); }
  only(...ids) { for (const k in this.screens) this.screens[k].classList.toggle('show', ids.includes(k)); }
  isOpen(id) { return this.screens[id]?.classList.contains('show'); }
  hud(visible) { if (typeof visible === 'boolean') { this.hudEl.classList.toggle('show', visible); return; } this._hud(visible); }
  focusFirst(id) { const b = this.screens[id]?.querySelector('button:not(:disabled), input, select'); b?.focus({ preventScroll: true }); }

  // ---------- loading ----------
  loading(frac, text) { $('loadFill').style.width = `${Math.round(frac * 100)}%`; if (text) $('loadText').textContent = text; }
  loadError(msg) { const e = $('loadError'); e.hidden = false; e.textContent = msg; $('loadText').textContent = 'The game could not start.'; }

  // ---------- menu ----------
  setContinue(info) { const b = $('btnContinue'); b.disabled = !info; $('continueInfo').textContent = info || ''; }

  // ---------- settings ----------
  bindSettings(settings, onChange) {
    const fmt = { sensitivity: (v) => (+v).toFixed(2), fov: (v) => `${v}°`, brightness: (v) => `${Math.round(v * 100)}%`, master: (v) => `${Math.round(v * 100)}`, music: (v) => `${Math.round(v * 100)}`, sfx: (v) => `${Math.round(v * 100)}`, ambience: (v) => `${Math.round(v * 100)}` };
    this.fillSettings = (s) => {
      for (const el of document.querySelectorAll('[data-setting]')) {
        const k = el.dataset.setting;
        if (el.type === 'checkbox') el.checked = !!s[k]; else el.value = s[k];
        const out = document.querySelector(`output[data-for="${k}"]`); if (out) out.textContent = fmt[k] ? fmt[k](s[k]) : s[k];
      }
    };
    for (const el of document.querySelectorAll('[data-setting]')) {
      el.addEventListener('input', () => {
        const k = el.dataset.setting;
        const v = el.type === 'checkbox' ? el.checked : el.type === 'range' ? parseFloat(el.value) : el.value;
        onChange(k, v);
        const out = document.querySelector(`output[data-for="${k}"]`); if (out) out.textContent = fmt[k] ? fmt[k](v) : v;
      });
    }
    this.fillSettings(settings);
  }
  keyLabels(input) { for (const k of document.querySelectorAll('kbd[data-key]')) k.textContent = input.label(k.dataset.key, +(k.dataset.index || 0)); }

  // ---------- HUD ----------
  objective(stage, extra) {
    if (!stage) return;
    $('objTitle').textContent = stage.title; $('objHint').textContent = stage.hint || '';
    const ul = $('objExtra'); ul.innerHTML = '';
    for (const line of extra || []) { const li = document.createElement('li'); li.textContent = line; ul.appendChild(li); }
    if (this.lastObj !== stage.title) { this.lastObj = stage.title; const o = document.querySelector('.objective'); o.classList.remove('flash'); void o.offsetWidth; o.classList.add('flash'); }
    this.curObjective = { stage, extra };
  }
  toast(text) {
    // avoid stacking duplicates
    for (const t of this.toastEl.children) if (t.textContent === text) t.remove();
    const d = document.createElement('div'); d.className = 'toast'; d.textContent = text; this.toastEl.appendChild(d);
    setTimeout(() => d.remove(), 4300);
    while (this.toastEl.children.length > 3) this.toastEl.firstChild.remove();
  }
  subtitle(who, text, dur) {
    const s = $('subtitle'); s.hidden = false; s.classList.toggle('caption', !who); $('subWho').textContent = who; $('subText').textContent = text;
    clearTimeout(this.subTimer); this.subTimer = setTimeout(() => { s.hidden = true; }, dur * 1000);
  }
  subtitleIdle() { return $('subtitle').hidden; }
  prompt(text, progress = 0, key = 'E', hold = false) {
    const p = $('prompt'); const ch = $('crosshair');
    if (!text) { if (!p.hidden) p.hidden = true; ch.classList.remove('active'); return; }
    p.hidden = false; ch.classList.add('active');
    if ($('promptText').textContent !== text) $('promptText').textContent = text;
    $('promptKey').textContent = key; p.classList.toggle('hold', hold);
    $('promptRing').style.strokeDashoffset = String(94.25 * (1 - Math.min(1, progress)));
  }
  progress(label, frac) {
    const p = $('progress'); if (!label) { p.hidden = true; return; }
    p.hidden = false; $('progressLabel').textContent = label; $('progressFill').style.width = `${Math.min(100, frac * 100)}%`;
  }
  saving(label) { const s = $('saving'); s.hidden = false; s.textContent = label; s.style.animation = 'none'; void s.offsetWidth; s.style.animation = ''; clearTimeout(this.saveT); this.saveT = setTimeout(() => { s.hidden = true; }, 3000); }
  _hud(h) {
    const hp = $('hpFill'); hp.style.width = `${Math.max(0, Math.min(100, h.health))}%`; hp.classList.toggle('low', h.health < 35);
    const st = $('stFill'); st.style.width = `${h.stamina}%`; st.classList.toggle('low', h.exhausted);
    const bat = $('battery'); bat.style.visibility = h.hasFlash ? 'visible' : 'hidden'; bat.classList.toggle('off', !h.flashOn);
    const bf = $('batFill'); bf.style.width = `${h.battery}%`; bf.classList.toggle('low', h.battery < 15);
    $('batCount').textContent = `×${h.batteries}`; $('cBandage').textContent = h.bandages; $('cBottle').textContent = h.bottles;
    const n = Math.round(h.noise * this._noiseBars.length);
    this._noiseBars.forEach((b, i) => { b.className = i < n ? (i >= 6 ? 'hot' : 'on') : ''; b.style.height = i < n ? `${4 + i * 1.1}px` : '2px'; });
    $('hiddenTag').hidden = !h.hidden; this.hudEl.classList.toggle('locker', h.hidden);
  }

  // ---------- journal ----------
  openJournal(game) {
    const o = this.curObjective;
    $('jObjective').textContent = o?.stage.title || ''; $('jHint').textContent = o?.stage.hint || '';
    const ex = $('jExtra'); ex.innerHTML = ''; for (const l of o?.extra || []) { const li = document.createElement('li'); li.textContent = l; ex.appendChild(li); }
    const inv = $('jInventory'); inv.innerHTML = '';
    const P = game.player;
    const rows = [];
    if (P.hasFlashlight) rows.push(['Flashlight', `Battery ${Math.round(P.battery)}%`, '']);
    for (const [id, n] of game.inv.list()) { const info = ITEM_INFO[id]; if (info) rows.push([info.name, info.desc, info.key ? '' : `×${n}`]); }
    if (!rows.length) inv.innerHTML = '<li class="empty">Empty pockets.</li>';
    for (const [name, desc, n] of rows) { const li = document.createElement('li'); li.innerHTML = `<div>${name}<small>${desc}</small></div><b>${n}</b>`; inv.appendChild(li); }
    const notes = $('jNotes'); notes.innerHTML = '';
    if (!game.notesRead.length) notes.innerHTML = '<li class="empty">No documents found yet.</li>';
    for (const id of game.notesRead) { const li = document.createElement('li'); const b = document.createElement('button'); b.textContent = NOTES[id].title; b.onclick = () => this.emit('readNote', { dataset: { note: id } }); li.appendChild(b); notes.appendChild(li); }
    this.show('journal');
  }

  // ---------- note ----------
  openNote(note, onClose) { $('noteTitle').textContent = note.title; $('noteBody').textContent = note.body; this.noteClose = onClose; this.show('note'); this.screens.note.querySelector('.paper').scrollTop = 0; }
  closeNote() { if (!this.isOpen('note')) return; this.show('note', false); const f = this.noteClose; this.noteClose = null; f?.(); }

  // ---------- puzzles ----------
  closePuzzle() { for (const id of ['keypad', 'breakers', 'dial']) this.show(id, false); if (this.puzzleKeys) { window.removeEventListener('keydown', this.puzzleKeys, true); this.puzzleKeys = null; } if (this.dialWheel) { window.removeEventListener('wheel', this.dialWheel); this.dialWheel = null; } cancelAnimationFrame(this.dialRaf); if (this.dialKeyUp) { window.removeEventListener('keyup', this.dialKeyUp); this.dialKeyUp = null; } }
  _puzzleKeys(fn) {
    if (this.puzzleKeys) window.removeEventListener('keydown', this.puzzleKeys, true); // never stack handlers
    this.puzzleKeys = (e) => { if (fn(e) !== false) { e.preventDefault(); e.stopPropagation(); } }; window.addEventListener('keydown', this.puzzleKeys, true); }

  openKeypad({ beep, submit, close }) {
    let code = ''; const disp = $('kpDisplay'); const grid = $('kpKeys');
    const render = (cls = '') => { disp.textContent = (code + '----').slice(0, 4); disp.className = 'lcd mono ' + cls; };
    const press = (k) => {
      if (k === 'C') { code = ''; render(); beep(); return; }
      if (k === 'OK') {
        if (code.length < 4) return;
        const ok = submit(code); render(ok ? 'good' : 'bad');
        // success: show the green read-out briefly, then close the panel and release its key handler
        if (ok) setTimeout(() => { if (this.isOpen('keypad')) this.closePuzzle(); }, 450);
        else setTimeout(() => { code = ''; render(); }, 700);
        return;
      }
      if (code.length < 4) { code += k; beep(); render(); }
    };
    grid.innerHTML = '';
    for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK']) { const b = document.createElement('button'); b.textContent = k; b.onclick = () => press(k); grid.appendChild(b); }
    render(); this.show('keypad');
    const exit = () => { this.closePuzzle(); close(); };
    this._puzzleKeys((e) => {
      if (e.key >= '0' && e.key <= '9') press(e.key);
      else if (e.key === 'Enter') press('OK');
      else if (e.key === 'Backspace') { code = code.slice(0, -1); render(); }
      else if (e.key === 'Escape' || e.code === 'KeyE' || e.code === 'Tab') exit();
      else return false;
    });
    this._kpExit = exit;
  }
  openBreakers({ click, check, master, close }) {
    const row = $('brRow'); const btn = $('brMaster'); const msg = $('brMsg'); let seq = [];
    const reset = () => { seq = []; for (const b of row.children) b.classList.remove('on'); btn.disabled = true; };
    row.innerHTML = '';
    for (let i = 1; i <= 4; i++) {
      const b = document.createElement('button'); b.className = 'breaker'; b.innerHTML = `<span class="led"></span><span class="lever"></span><span>${i}</span>`;
      b.onclick = () => {
        if (b.classList.contains('on')) return;
        b.classList.add('on'); click(); seq.push(i);
        const r = check(seq);
        if (r === false) { msg.textContent = 'SURGE — breakers tripped. The alarm is screaming.'; setTimeout(reset, 350); }
        else if (r === 'armed') { btn.disabled = false; msg.textContent = 'Sequence accepted. Throw MASTER.'; }
        else msg.textContent = `Breaker ${i} closed.`;
      };
      row.appendChild(b);
    }
    btn.disabled = true; btn.onclick = () => { this.closePuzzle(); master(); };
    msg.textContent = 'Close the breakers in the documented order, then throw MASTER.';
    this.show('breakers');
    this._puzzleKeys((e) => {
      if (e.key >= '1' && e.key <= '4') row.children[+e.key - 1].click();
      else if (e.key === 'Enter' && !btn.disabled) btn.click();
      else if (e.key === 'Escape' || e.code === 'KeyE' || e.code === 'Tab') { this.closePuzzle(); close(); }
      else return false;
    });
  }
  openDial({ target, start, tick, lock, close }) {
    let v = start, vel = 0; const keys = new Set();
    const cv = $('dialScope'); const ctx = cv.getContext('2d'); const needle = $('dialNeedle'); const read = $('dialRead');
    const strength = () => Math.max(0, Math.cos(Math.min(Math.PI / 2, Math.abs(v - target) * 5.2))) ** 3;
    let t = 0, tickT = 0, last = performance.now(), acc = 0;
    const frame = (now = performance.now()) => {
      // fixed 60 Hz sub-steps: the dial turns at the same speed on 60 Hz and 144 Hz screens
      acc = Math.min(0.1, acc + (now - last) / 1000); last = now;
      const dir = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      while (acc >= 1 / 60) { acc -= 1 / 60; t += 1 / 60; tickT -= 1 / 60; vel = vel * 0.86 + dir * 0.0009; v = Math.min(1, Math.max(0, v + vel)); }
      const s = strength();
      needle.style.left = `${v * 100}%`; read.textContent = `SIGNAL ${Math.round(s * 100)}%${s > 0.95 ? '  — PRESS E TO LOCK' : ''}`;
      // oscilloscope: noise collapses into a clean carrier as alignment improves
      ctx.fillStyle = 'rgba(7,16,8,0.5)'; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.strokeStyle = `rgba(140,255,150,${0.5 + s * 0.5})`; ctx.lineWidth = 1.5; ctx.beginPath();
      for (let x = 0; x < cv.width; x += 2) { const y = cv.height / 2 + Math.sin(x * 0.12 + t * 9) * 30 * s + (Math.random() - 0.5) * 70 * (1 - s); if (x) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.stroke();
      if (tickT <= 0) { tick(s); tickT = 0.25 - s * 0.15; }
      this.dialRaf = requestAnimationFrame(frame);
    };
    this.show('dial'); frame();
    const exit = () => { this.closePuzzle(); close(); };
    this.dialWheel = (e) => { v = Math.min(1, Math.max(0, v + Math.sign(e.deltaY) * 0.006)); };
    window.addEventListener('wheel', this.dialWheel, { passive: true });
    const up = (e) => keys.delete(e.code); this.dialKeyUp = up; window.addEventListener('keyup', up);
    this._puzzleKeys((e) => {
      if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(e.code)) keys.add(e.code);
      else if (e.code === 'KeyE' || e.key === 'Enter') { if (strength() > 0.95) { this.closePuzzle(); lock(); } }
      else if (e.key === 'Escape' || e.code === 'Tab') { exit(); }
      else return false;
    });
    this._dialSet = (x) => { v = x; }; this._dialTarget = target;
  }

  // ---------- end screens ----------
  showDeath() { this.only('death'); this.hud(false); this.focusFirst('death'); }
  showVictory(s) {
    const m = Math.floor(s.time / 60), sec = Math.floor(s.time % 60);
    $('stats').innerHTML = `<dt>Time</dt><dd>${m}:${String(sec).padStart(2, '0')}</dd><dt>Deaths</dt><dd>${s.deaths}</dd><dt>Documents</dt><dd>${s.notes}/${s.totalNotes}</dd><dt>Chases survived</dt><dd>${s.chases}</dd>`;
    setTimeout(() => { this.only('victory'); this.hud(false); this.focusFirst('victory'); }, 2200);
  }
  closeAll() { this.closePuzzle(); for (const id of ['note', 'journal', 'pause', 'death', 'victory', 'clickResume']) this.show(id, false); this.prompt(null); this.progress(null); }
}
