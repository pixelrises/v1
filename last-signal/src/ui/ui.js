// Interface complète : menus, HUD, panneaux (notes, clavier, disjoncteurs, fréquence, terminal, inventaire), pause, défaite, victoire.
import { NOTES, NOTE_ORDER } from '../data/notes.js';
import { OBJECTIVES, progress } from '../gameplay/objectives.js';
import { ITEMS } from '../gameplay/items.js';
import { TARGET_FREQ } from '../gameplay/puzzles.js';

const h = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const k in attrs) { if (k === 'class') e.className = attrs[k]; else if (k === 'text') e.textContent = attrs[k]; else if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]); else if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]); } for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c)); return e; };
const fmtTime = (s) => `${Math.floor(s / 60)} min ${String(Math.floor(s % 60)).padStart(2, '0')} s`;

export class UI {
  constructor(game) {
    this.g = game; this.root = document.getElementById('ui'); this.screens = {}; this.panel = null; this.msgTimer = 0; this.lastZone = ''; this.focusStack = [];
    this.build();
  }
  build() {
    const g = this.g, r = this.root;
    // ---- HUD ----
    this.hud = h('div', { id: 'hud', class: 'hidden', 'aria-live': 'polite' },
      h('div', { class: 'hud-obj' }, h('div', { class: 'k', text: 'OBJECTIF' }), this.objText = h('div', { class: 'obj-text' }), this.objHint = h('div', { class: 'obj-hint' })),
      this.zoneEl = h('div', { class: 'hud-zone' }),
      this.promptEl = h('div', { class: 'hud-prompt' }, this.promptKey = h('span', { class: 'kbd', text: 'E' }), this.promptText = h('span')),
      this.holdEl = h('div', { class: 'hud-hold' }, this.holdBar = h('div')),
      this.msgEl = h('div', { class: 'hud-msg' }),
      h('div', { class: 'hud-vitals' },
        this.bar('SANTÉ', 'hp'), this.bar('ENDURANCE', 'st'), this.bar('LAMPE', 'bt'), this.noiseWrap = h('div', { class: 'noise' }, h('span', { class: 'k', text: 'BRUIT' }), this.noiseBars = h('div', { class: 'nbars' }, ...Array.from({ length: 8 }, () => h('i'))))),
      this.itemsEl = h('div', { class: 'hud-items' }),
      this.hideEl = h('div', { class: 'hud-hide' }, h('div', { text: 'CACHÉ' }), h('small', { text: 'Retenez votre souffle. E pour sortir.' })),
      this.perfEl = h('div', { class: 'hud-perf hidden' }));
    this.flashEl = h('div', { id: 'dmgflash' });
    r.append(this.hud, this.flashEl);
    // ---- écrans ----
    this.screens.loading = this.screen('loading', h('div', { class: 'center' }, h('div', { class: 'logo sm', text: 'THE LAST SIGNAL' }), this.loadText = h('div', { class: 'sub', text: 'Chargement du monde…' }), h('div', { class: 'loadbar' }, this.loadBar = h('div'))));
    this.menuInfo = h('div', { class: 'sub small' });
    this.btnContinue = this.btn('Continuer', () => g.continueGame(), 'continue');
    this.screens.menu = this.screen('menu', h('div', { class: 'menu-col' }, h('div', { class: 'eyebrow', text: 'PIXELRISES · BENCHMARK 001' }), h('h1', { class: 'logo', text: 'THE LAST SIGNAL' }), h('div', { class: 'tag', text: 'Station KESTREL-9. Six jours sans réponse. Quelque chose écoute.' }),
      h('div', { class: 'btns' }, this.btn('Nouvelle partie', () => g.newGame(), 'new'), this.btnContinue, this.btn('Instructions', () => this.show('howto'), 'howto'), this.btn('Paramètres', () => this.openSettings('menu'), 'settings')), this.menuInfo,
      h('div', { class: 'foot', text: 'Casque recommandé · Jeu solo · 15–25 min' })));
    this.screens.howto = this.screen('howto', h('div', { class: 'card wide' }, h('h2', { text: 'Instructions' }),
      h('div', { class: 'cols' },
        h('div', {}, h('h3', { text: 'Contrôles' }), this.table([['W A S D / ZQSD', 'Se déplacer'], ['Souris', 'Regarder'], ['Maj', 'Courir (bruyant, use l\'endurance)'], ['Ctrl / C', 'S\'accroupir (silencieux, passe les conduits bas)'], ['E', 'Interagir (maintenir pour les actions longues)'], ['F', 'Lampe torche'], ['B', 'Changer la pile'], ['H', 'Trousse de soin'], ['G', 'Lancer une fusée (leurre)'], ['Tab / I', 'Inventaire, journal, objectifs'], ['Échap', 'Pause'], ['Flèches', 'Regarder au clavier'], ['Manette', 'Sticks · A interagir · X lampe · Y pile · B soin · RB fusée · LB courir · L3 accroupi · Start pause']])),
        h('div', {}, h('h3', { text: 'Règles de survie' }), h('ul', {}, h('li', { text: 'L\'Écouteur n\'a pas d\'yeux. Il chasse au bruit : marcher, courir, ouvrir une porte, un moteur.' }), h('li', { text: 'Accroupi, vous faites presque aucun bruit. À l\'arrêt, presque rien.' }), h('li', { text: 'La lumière le fait reculer : braquez la lampe sur lui environ une seconde — il vous laissera du répit.' }), h('li', { text: 'Les casiers sont des cachettes — mais s\'il vous voit y entrer, il vous y trouvera. Cachez-vous hors de sa vue, puis restez silencieux.' }), h('li', { text: 'Les fusées attirent la créature loin de vous. Les piles et soins sont rares.' }), h('li', { text: 'Lisez tout : le monde raconte l\'histoire et donne les codes.' })))),
      h('div', { class: 'row' }, this.btn('Retour', () => this.back(), 'back'))));
    this.screens.settings = this.screen('settings', this.buildSettings());
    this.screens.pause = this.screen('pause', h('div', { class: 'card' }, h('h2', { text: 'Pause' }), this.pauseInfo = h('div', { class: 'sub small' }), h('div', { class: 'btns' }, this.btn('Reprendre', () => g.resume(), 'resume'), this.btn('Inventaire & journal', () => g.openPanel('inventory'), 'inv'), this.btn('Paramètres', () => this.openSettings('pause'), 'psettings'), this.btn('Recommencer', () => { if (confirm('Recommencer une nouvelle partie ? (la sauvegarde sera écrasée au prochain point de contrôle)')) g.newGame(); }, 'restart'), this.btn('Menu principal', () => g.toMenu(), 'tomenu'))));
    this.defeatText = h('div', { class: 'sub' }); this.btnRetry = this.btn('Reprendre au point de contrôle', () => g.retry(), 'retry');
    this.screens.defeat = this.screen('defeat', h('div', { class: 'card danger' }, h('h2', { text: 'IL VOUS A TROUVÉ' }), this.defeatText, h('div', { class: 'btns' }, this.btnRetry, this.btn('Recommencer à zéro', () => g.newGame(), 'defeat-new'), this.btn('Menu principal', () => g.toMenu(), 'defeat-menu'))));
    this.victoryStats = h('div', { class: 'stats' });
    this.screens.victory = this.screen('victory', h('div', { class: 'card win' }, h('h2', { text: 'ÉVACUÉ' }), h('div', { class: 'sub', text: 'Le signal est parti. L\'hélicoptère décolle au-dessus de la forêt. Derrière vous, KESTREL-9 retombe dans le silence — ou dans l\'écoute.' }), this.victoryStats, h('div', { class: 'btns' }, this.btn('Rejouer', () => g.newGame(), 'victory-again'), this.btn('Menu principal', () => g.toMenu(), 'victory-menu'))));
    this.panelHost = h('div', { id: 'panel', class: 'screen hidden', role: 'dialog', 'aria-modal': 'true' }); r.append(this.panelHost);
    for (const k in this.screens) r.append(this.screens[k]);
    this.toast = h('div', { id: 'toast', class: 'hidden' }); r.append(this.toast);
  }
  bar(label, id) { return h('div', { class: 'bar ' + id }, h('span', { class: 'k', text: label }), h('div', { class: 'track' }, this[id + 'Fill'] = h('div', { class: 'fill' })), this[id + 'Val'] = h('span', { class: 'val' })); }
  table(rows) { return h('table', { class: 'keys' }, ...rows.map(([a, b]) => h('tr', {}, h('td', {}, ...a.split(' / ').map((k, i) => [i ? ' / ' : '', h('span', { class: 'kbd', text: k })]).flat()), h('td', { text: b })))); }
  screen(id, content) { return h('div', { class: 'screen hidden', id: 'scr-' + id, 'data-screen': id }, content); }
  btn(text, fn, id) { return h('button', { class: 'btn', 'data-id': id, type: 'button', onclick: (e) => { e.currentTarget.blur(); fn(e); } }, text); }
  slider(label, key, min, max, step, fmt) {
    const o = this.g.settings, out = h('output'); const i = h('input', { type: 'range', min, max, step, 'data-key': key, id: 'set-' + key, value: o[key], 'aria-label': label }); const upd = () => { out.textContent = fmt ? fmt(+i.value) : i.value; }; upd();
    i.addEventListener('input', () => { upd(); this.g.setSetting(key, +i.value); }); return h('label', { class: 'set' }, h('span', { text: label }), i, out);
  }
  buildSettings() {
    const g = this.g, s = g.settings;
    const check = (label, key) => { const i = h('input', { type: 'checkbox', id: 'set-' + key }); i.checked = !!s[key]; i.addEventListener('change', () => g.setSetting(key, i.checked)); return h('label', { class: 'set chk' }, i, h('span', { text: label })); };
    const sel = h('select', { id: 'set-quality', 'aria-label': 'Qualité graphique' }, ...[['low', 'Basse (55 %, sans ombres)'], ['medium', 'Moyenne (75 %, ombres)'], ['high', 'Haute (100 %, ombres)']].map(([v, t]) => h('option', { value: v, text: t }))); sel.value = s.quality; sel.addEventListener('change', () => g.setSetting('quality', sel.value));
    return h('div', { class: 'card wide' }, h('h2', { text: 'Paramètres' }), h('div', { class: 'cols' },
      h('div', {}, h('h3', { text: 'Contrôles' }), this.slider('Sensibilité souris', 'sens', 0.3, 2.5, 0.05, (v) => v.toFixed(2) + '×'), check('Inverser l\'axe vertical', 'invertY'), check('Accroupi en bascule (au lieu de maintenir)', 'crouchToggle'), check('Réduire les mouvements de caméra (balancement, secousses, zoom)', 'reduceMotion')),
      h('div', {}, h('h3', { text: 'Audio' }), this.slider('Volume général', 'master', 0, 1, 0.05, (v) => Math.round(v * 100) + ' %'), this.slider('Effets & créature', 'sfx', 0, 1.5, 0.05, (v) => Math.round(v * 100) + ' %'), this.slider('Ambiances & musique', 'amb', 0, 1.5, 0.05, (v) => Math.round(v * 100) + ' %')),
      h('div', {}, h('h3', { text: 'Image' }), h('label', { class: 'set' }, h('span', { text: 'Qualité' }), sel), this.slider('Champ de vision', 'fov', 60, 100, 1, (v) => v + '°'), this.slider('Luminosité', 'bright', 0.7, 1.6, 0.05, (v) => v.toFixed(2)), check('Afficher les statistiques de performance (F3)', 'showPerf'))),
      h('div', { class: 'row' }, this.btn('Retour', () => this.back(), 'settings-back')));
  }
  openSettings(from) { this.settingsFrom = from; this.show('settings'); }
  back() { const f = this.settingsFrom; this.settingsFrom = null; if (f === 'pause') this.show('pause'); else this.show('menu'); }
  // ---- affichage ----
  show(id) { for (const k in this.screens) this.screens[k].classList.toggle('hidden', k !== id); this.current = id; this.hud.classList.add('hidden'); this.closePanel(true); if (id) { const f = this.screens[id].querySelector('button, input'); if (f && id !== 'loading') setTimeout(() => f.focus({ preventScroll: true }), 30); } }
  showHud() { for (const k in this.screens) this.screens[k].classList.add('hidden'); this.current = null; this.hud.classList.remove('hidden'); }
  hideAll() { for (const k in this.screens) this.screens[k].classList.add('hidden'); this.hud.classList.add('hidden'); this.current = null; }
  setLoading(p, t) { this.loadBar.style.width = Math.round(p * 100) + '%'; if (t) this.loadText.textContent = t; }
  refreshMenu() { const d = this.g.store.read(); this.btnContinue.disabled = !d; this.btnContinue.classList.toggle('dim', !d); this.menuInfo.textContent = d ? `Point de contrôle : ${d.label} — ${fmtTime(d.playTime || 0)} de jeu` : 'Aucune sauvegarde'; }
  flashDamage(k = 1) { this.flashEl.style.opacity = String(Math.min(0.9, 0.5 * k)); setTimeout(() => { this.flashEl.style.opacity = '0'; }, 120); }
  say(text, dur = 3.5) { this.msgEl.textContent = text; this.msgEl.classList.add('on'); this.msgTimer = dur; }
  notify(text) { this.toast.textContent = text; this.toast.classList.remove('hidden'); clearTimeout(this._tt); this._tt = setTimeout(() => this.toast.classList.add('hidden'), 2200); }
  // ---- HUD par frame ----
  update(sim, dt) {
    const p = sim.player, f = sim.flash;
    this.hpFill.style.width = p.health + '%'; this.hpVal.textContent = Math.ceil(p.health); this.stFill.style.width = p.stamina + '%'; this.stFill.classList.toggle('low', p.exhausted); this.btFill.style.width = f.charge + '%'; this.btVal.textContent = Math.ceil(f.charge) + '%'; this.btFill.classList.toggle('low', f.charge < 15); this.hpFill.classList.toggle('low', p.health < 35);
    const lvl = Math.min(8, Math.round(Math.log2(1 + p.noiseNow) * 2.3)); [...this.noiseBars.children].forEach((b, i) => b.classList.toggle('on', i < lvl)); this.noiseWrap.classList.toggle('loud', p.noiseNow >= 20);
    const o = sim.objective(), pr = progress({ flags: sim.flags, inv: sim.inv }); const txt = o ? o.text : 'Évacuation terminée'; if (this.objText.textContent !== txt) { this.objText.textContent = txt; this.objHint.textContent = o ? o.hint : ''; this.objText.parentElement.classList.remove('pulse'); void this.objText.offsetWidth; this.objText.parentElement.classList.add('pulse'); }
    const t = sim.target; if (t && !this.g.panelOpen) { this.promptEl.classList.add('on'); this.promptText.textContent = t.label; } else this.promptEl.classList.remove('on');
    const hd = sim.holdDef; this.holdEl.classList.toggle('on', !!hd && (sim.holdProgress > 0 || false)); this.holdBar.style.width = Math.round((sim.holdProgress || 0) * 100) + '%'; if (hd && t) this.promptText.textContent = t.label;
    const z = sim.zoneName(); if (z !== this.lastZone) { this.lastZone = z; this.zoneEl.textContent = z; this.zoneEl.classList.remove('flash'); void this.zoneEl.offsetWidth; this.zoneEl.classList.add('flash'); }
    if (this.msgTimer > 0) { this.msgTimer -= dt; if (this.msgTimer <= 0) this.msgEl.classList.remove('on'); }
    this.hideEl.classList.toggle('on', p.hidden);
    const it = ['battery', 'medkit', 'flare', 'fuel', 'cutters', 'fuse']; const sig = it.map((k) => sim.inv.count(k)).join(','); if (sig !== this._itemSig) { this._itemSig = sig; this.itemsEl.replaceChildren(...it.filter((k) => sim.inv.count(k) > 0 || ITEMS[k].key).map((k) => h('div', { class: 'it' + (sim.inv.count(k) ? '' : ' none'), title: ITEMS[k].name }, ITEMS[k].key ? h('span', { class: 'kbd', text: ITEMS[k].key }) : null, h('span', { class: 'nm', text: ITEMS[k].name }), h('b', { text: String(sim.inv.count(k)) })))); }
    void pr;
  }
  // ---- panneaux modaux ----
  openPanel(kind, data) {
    const g = this.g, sim = g.sim; this.panelKind = kind; const host = this.panelHost; host.replaceChildren(); let el;
    const close = () => g.closePanel();
    if (kind === 'note') { const n = NOTES[data.id]; el = h('div', { class: 'card paper' }, h('div', { class: 'eyebrow', text: n.where }), h('h2', { text: n.title }), h('div', { class: 'note-body', text: n.body }), h('div', { class: 'row' }, this.btn('Fermer (E)', close, 'close'))); }
    else if (kind === 'keypad') el = this.keypad(close);
    else if (kind === 'breaker') el = this.breaker(close);
    else if (kind === 'tuner') el = this.tuner(close);
    else if (kind === 'terminal') el = this.terminal(close);
    else if (kind === 'inventory') el = this.inventory(close);
    host.append(el); host.classList.remove('hidden'); this.hud.classList.add('dimmed'); const f = host.querySelector('button, input'); if (f) f.focus({ preventScroll: true });
  }
  closePanel(silent) { this.panelHost.classList.add('hidden'); this.panelHost.replaceChildren(); this.panelKind = null; this.hud.classList.remove('dimmed'); clearInterval(this._pi); }
  keypad(close) {
    const sim = this.g.sim; let code = ''; const disp = h('div', { class: 'kp-disp', 'aria-live': 'polite', text: '– – – –' }), st = h('div', { class: 'kp-st' });
    const upd = () => { disp.textContent = (code + '––––').slice(0, 4).split('').join(' '); };
    const press = (d) => { if (code.length < 4) { code += d; sim.emit('sfx', { name: 'key' }); upd(); } if (code.length === 4) setTimeout(submit, 120); };
    const submit = () => { if (code.length < 4) return; if (sim.tryCode(code)) { st.textContent = 'ACCÈS ACCORDÉ'; st.className = 'kp-st ok'; setTimeout(close, 600); } else { st.textContent = 'CODE INCORRECT'; st.className = 'kp-st bad'; code = ''; upd(); } };
    this._kpHandler = (e) => { if (/^Digit\d$|^Numpad\d$/.test(e.code)) { press(e.code.slice(-1)); return true; } if (e.code === 'Backspace') { code = code.slice(0, -1); upd(); return true; } return false; };
    return h('div', { class: 'card keypad' }, h('div', { class: 'eyebrow', text: 'PORTE — BÂTIMENT TECHNIQUE' }), h('h2', { text: 'Code d\'accès' }), disp, st,
      h('div', { class: 'kp-grid' }, ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => h('button', { class: 'kp', type: 'button', onclick: () => press(String(d)), text: d })), h('button', { class: 'kp', type: 'button', onclick: () => { code = ''; upd(); }, text: '⌫' }), h('button', { class: 'kp', type: 'button', onclick: () => press('0'), text: '0' }), h('button', { class: 'kp', type: 'button', onclick: submit, text: '↵' })),
      h('div', { class: 'sub small', text: 'Gravé sous le clavier : « JJ/MM du premier bourdonnement → MMJJ ».' }), h('div', { class: 'row' }, this.btn('Annuler', close, 'close')));
  }
  breaker(close) {
    const sim = this.g.sim; const row = h('div', { class: 'br-row' }); const st = h('div', { class: 'kp-st' });
    const draw = () => { row.replaceChildren(...sim.breaker.map((v, i) => h('button', { class: 'brk' + (v ? ' on' : ''), type: 'button', 'data-i': i, 'aria-pressed': v ? 'true' : 'false', 'aria-label': `Disjoncteur ${i + 1}`, onclick: () => { sim.toggleBreaker(i); draw(); if (sim.flags.breakerSolved) { st.textContent = 'ALIMENTATION RÉTABLIE'; st.className = 'kp-st ok'; setTimeout(close, 900); } } }, h('i'), h('span', { text: String(i + 1) })))); };
    draw(); return h('div', { class: 'card breaker' }, h('div', { class: 'eyebrow', text: 'ARMOIRE ÉLECTRIQUE — PORTE RÉSONANCE' }), h('h2', { text: 'Disjoncteurs' }), h('div', { class: 'sub', text: 'Chaque levier bascule aussi ses deux voisins. Il faut que les cinq soient au vert.' }), row, st, h('div', { class: 'row' }, this.btn('Fermer', close, 'close')));
  }
  tuner(close) {
    const sim = this.g.sim; const out = h('div', { class: 'tn-out' }), sig = h('div', { class: 'tn-sig' }, h('div')), st = h('div', { class: 'kp-st' });
    const inp = h('input', { type: 'range', id: 'tuner-range', min: 100, max: 180, step: 0.1, value: sim.freq, 'aria-label': 'Fréquence (MHz)' });
    const upd = () => { const f = +inp.value; sim.setFreq(f); out.textContent = sim.freq.toFixed(1) + ' MHz'; const q = Math.max(0, 1 - Math.abs(sim.freq - TARGET_FREQ) / 25); sig.firstChild.style.width = Math.round(q * 100) + '%'; sig.classList.toggle('lock', Math.abs(sim.freq - TARGET_FREQ) <= 0.06); };
    inp.addEventListener('input', upd); upd();
    const nudge = (d) => { inp.value = (+inp.value + d).toFixed(1); upd(); };
    this._tnHandler = (e) => { if (e.code === 'ArrowLeft' || e.code === 'KeyA') { nudge(e.shiftKey ? -1 : -0.1); return true; } if (e.code === 'ArrowRight' || e.code === 'KeyD') { nudge(e.shiftKey ? 1 : 0.1); return true; } return false; };
    const lock = () => { if (sim.lockFreq()) { st.textContent = 'VERROUILLÉ'; st.className = 'kp-st ok'; setTimeout(close, 800); } else { st.textContent = 'PARASITES'; st.className = 'kp-st bad'; } };
    return h('div', { class: 'card tuner' }, h('div', { class: 'eyebrow', text: 'RÉCEPTEUR TX' }), h('h2', { text: 'Accord de fréquence' }), out, inp, h('div', { class: 'tn-btns' }, this.btn('−1', () => nudge(-1), 'm1'), this.btn('−0,1', () => nudge(-0.1), 'm01'), this.btn('+0,1', () => nudge(0.1), 'p01'), this.btn('+1', () => nudge(1), 'p1')), h('div', { class: 'k', text: 'QUALITÉ DU SIGNAL' }), sig, st, h('div', { class: 'sub small', text: 'La fréquence de la balise est gravée sur une plaque, quelque part sur le site.' }), h('div', { class: 'row' }, this.btn('Verrouiller', lock, 'lockfreq'), this.btn('Fermer', close, 'close')));
  }
  terminal(close) {
    const sim = this.g.sim, f = sim.flags; const log = h('pre', { class: 'term-log' }), btn = this.btn('ÉMETTRE LE SIGNAL', () => { if (sim.startTransmit()) { upd(); close(); } }, 'transmit');
    const upd = () => { const lines = ['KESTREL-9 // TERMINAL DE CONTRÔLE', '', `> ALIMENTATION ........ ${f.genOn ? 'OK' : 'ABSENTE'}`, `> AMPLIFICATEUR TX .... ${f.ampInstalled ? 'OK' : 'FUSIBLE GRILLÉ'}`, `> RÉCEPTEUR ........... ${f.tuned ? 'CALÉ 140,7 MHz' : 'NON ACCORDÉ'}`, `> ÉMETTEUR ............ ${f.transmitted ? 'SIGNAL ÉMIS' : f.transmitting ? 'ÉMISSION…' : 'HORS LIGNE'}`, '', sim.canTransmit() ? '> PRÊT. L\'émission dure ~40 s et se propage à pleine puissance.\n> ATTENTION : elle sera entendue.' : f.transmitted ? '> Signal envoyé. Rejoignez la zone d\'évacuation.' : '> Conditions requises non remplies.']; log.textContent = lines.join('\n'); btn.disabled = !sim.canTransmit(); };
    upd(); return h('div', { class: 'card term' }, h('div', { class: 'eyebrow', text: 'SALLE DE CONTRÔLE' }), log, h('div', { class: 'row' }, btn, this.btn('Fermer', close, 'close')));
  }
  inventory(close) {
    const sim = this.g.sim, f = { flags: sim.flags, inv: sim.inv }; const pr = progress(f);
    const objs = OBJECTIVES.map((o) => h('li', { class: o.done(f) ? 'done' : (o === sim.objective() ? 'cur' : '') , text: o.text }));
    const items = ['battery', 'medkit', 'flare', 'fuel', 'cutters', 'fuse'].map((k) => h('div', { class: 'invit' + (sim.inv.count(k) ? '' : ' none') }, h('b', { text: ITEMS[k].name }), h('span', { text: `${sim.inv.count(k)} / ${ITEMS[k].max}` }), h('small', { text: ITEMS[k].desc }), ITEMS[k].key && sim.inv.count(k) ? this.btn(`Utiliser [${ITEMS[k].key}]`, () => { if (k === 'battery') sim.useBattery(); if (k === 'medkit') sim.useMedkit(); if (k === 'flare') sim.throwFlare(); this.g.closePanel(); }, 'use-' + k) : null));
    const notes = NOTE_ORDER.filter((id) => sim.notes.has(id)).map((id) => h('button', { class: 'note-link', type: 'button', onclick: () => this.openPanel('note', { id }), text: NOTES[id].title }));
    return h('div', { class: 'card wide inv' }, h('h2', { text: 'Inventaire & journal' }), h('div', { class: 'cols' }, h('div', {}, h('h3', { text: 'Équipement' }), h('div', { class: 'invgrid' }, items)), h('div', {}, h('h3', { text: `Objectifs (${pr.done}/${pr.total})` }), h('ol', { class: 'objs' }, objs)), h('div', {}, h('h3', { text: `Documents (${sim.notes.size}/${NOTE_ORDER.length})` }), h('div', { class: 'notelist' }, notes.length ? notes : h('div', { class: 'sub small', text: 'Aucun document trouvé.' })))), h('div', { class: 'row' }, this.btn('Fermer (Tab)', close, 'close')));
  }
  panelKey(e) { if (this.panelKind === 'keypad' && this._kpHandler) return this._kpHandler(e); if (this.panelKind === 'tuner' && this._tnHandler) return this._tnHandler(e); return false; }
}
