// DOM interface: menu, settings, help, intro, HUD, inventory/journal, note reader, keypad,
// transmitter console, pause, defeat and victory. No game rules here: it renders state and
// forwards intents through the handlers object.
import { ITEM, objectiveView, FREQ } from '../game/state.js';
import { NOTES, NOTE_COUNT } from '../game/story.js';

const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const fmtTime = (s) => { s = Math.max(0, Math.floor(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const KEYS = [['Se déplacer', 'W A S D / Z Q S D'], ['Regarder', 'Souris'], ['Courir (bruyant)', 'Maj'], ['S\'accroupir (discret)', 'C'], ['Interagir', 'E'], ['Lampe torche', 'F'], ['Lancer un leurre radio', 'G'], ['Changer la pile', 'R'], ['Se soigner', 'H'], ['Sac et journal', 'Tab'], ['Pause', 'Échap']];
const RULES = ['Elle n\'a pas d\'yeux : elle entend. Courir, claquer une porte, lancer un moteur — tout porte loin.', 'Elle voit la lumière. Lampe éteinte et accroupi, vous pouvez la laisser passer à quelques mètres.', 'Le récepteur à votre ceinture grésille quand elle approche. Fiez-vous à lui plus qu\'à vos yeux.', 'Un leurre radio lancé loin l\'occupe une trentaine de secondes. Elle finit toujours par le casser.', 'Elle enfonce les portes, mais ça lui prend du temps. Elle ne grimpe pas aux échelles.', 'La progression est enregistrée à chaque objectif accompli.'];

export class UI {
  constructor(root, h) {
    this.root = root; this.h = h; this.settingsBack = 'menu'; this.modal = null; this.toastsEl = null; this.radioQ = []; this.radioT = 0; this.tipT = 0; this.last = {};
    root.innerHTML = '';
    this.build();
    addEventListener('keydown', (e) => this.onKey(e));
  }

  build() {
    const r = this.root, S = (this.s = {});
    S.loading = el(`<div class="screen loading"><div class="label">HALDEN-7 · mise sous tension</div><div class="bar"></div><div class="label" data-id="loadmsg">Construction du site…</div></div>`);
    S.menu = el(`<div class="screen menu hidden"><div class="menu-col">
      <div class="brand-kicker"><i></i><span class="label">Station relais HALDEN-7 · 151,30 MHz</span></div>
      <h1 class="title"><span class="thin">The</span><span>Last</span><span>Signal</span></h1>
      <svg class="wave" viewBox="0 0 380 34" preserveAspectRatio="none" aria-hidden="true"><path d="" fill="none" stroke="#e8a23c" stroke-width="1.2"/></svg>
      <p class="tagline">Six jours de silence. Un camion, une lampe, une route qui monte. Là-haut, quelque chose écoute.</p>
      <nav class="nav" aria-label="Menu principal">
        <button class="btn primary" data-act="continue"><span class="k">01</span>Continuer<span class="sub" data-id="saveinfo"></span></button>
        <button class="btn" data-act="new"><span class="k">02</span>Nouvelle partie</button>
        <button class="btn" data-act="help"><span class="k">03</span>Instructions</button>
        <button class="btn" data-act="settings"><span class="k">04</span>Réglages</button>
      </nav>
      <div class="foot"><span class="label">Casque recommandé</span><span class="label">Clavier + souris</span><span class="label">15 – 25 min</span></div>
    </div></div>`);
    S.confirm = el(`<div class="screen scrim hidden"><div class="panel narrow"><div class="label">Nouvelle partie</div><h2>Effacer la progression ?</h2><p class="lead">Une partie est en cours. En recommencer une efface le point de contrôle enregistré.</p>
      <nav class="nav"><button class="btn primary" data-act="new-confirm"><span class="k">01</span>Recommencer</button><button class="btn" data-act="back-menu"><span class="k">02</span>Annuler</button></nav></div></div>`);
    S.settings = el(`<div class="screen scrim hidden"><div class="panel"><div class="label">Réglages</div><h2>Réglages</h2>
      <div class="label group-title">Commandes</div><div class="rows">
        ${this.range('sensitivity', 'Sensibilité souris', 0.3, 2.5, 0.05)}
        ${this.toggle('invertY', 'Inverser l\'axe vertical')}
        ${this.toggle('reduceMotion', 'Réduire les mouvements de caméra')}
        ${this.range('fov', 'Champ de vision', 60, 95, 1)}
      </div>
      <div class="label group-title">Image</div><div class="rows">
        <div class="row"><span>Qualité graphique</span><div class="seg" data-seg="quality"><button data-v="low">Basse</button><button data-v="medium">Moyenne</button><button data-v="high">Haute</button></div><span class="val num"></span></div>
        ${this.range('brightness', 'Luminosité', 0.7, 1.5, 0.05)}
      </div>
      <div class="label group-title">Son</div><div class="rows">
        ${this.range('master', 'Volume général', 0, 1, 0.05)}${this.range('ambience', 'Ambiance', 0, 1, 0.05)}${this.range('effects', 'Effets et créature', 0, 1, 0.05)}
      </div>
      <nav class="nav"><button class="btn primary" data-act="settings-back"><span class="k">←</span>Retour</button><button class="btn" data-act="settings-reset"><span class="k">↺</span>Valeurs par défaut</button></nav></div></div>`);
    S.help = el(`<div class="screen scrim hidden"><div class="panel"><div class="label">Instructions</div><h2>Rester en vie</h2>
      <div class="keys">${KEYS.map(([a, b]) => `<div class="keyrow"><span>${a}</span><kbd>${b}</kbd></div>`).join('')}</div>
      <ul class="rules">${RULES.map((t) => `<li>${t}</li>`).join('')}</ul>
      <nav class="nav"><button class="btn primary" data-act="help-back"><span class="k">←</span>Retour</button></nav></div></div>`);
    S.intro = el(`<div class="screen intro hidden" data-act="intro-go"><div class="intro-inner"><div class="label">Col de Halden · 02 h 14</div>
      <p style="margin-top:18px">Le relais HALDEN-7 ne répond plus depuis six jours. On vous a envoyé voir. Seul, parce que la route est mauvaise et que ce n'est sans doute qu'un groupe électrogène à sec.</p>
      <p>À trois cents mètres du portail, un arbre barre la route. Le camion n'ira pas plus loin.</p>
      <p>Avant de couper le moteur, la radio de bord a craché une phrase. Une voix que vous êtes presque sûr de connaître.</p>
      <div class="label go">Cliquer pour descendre du camion</div></div></div>`);
    S.pause = el(`<div class="screen scrim hidden"><div class="panel narrow"><div class="label">Pause</div><h2>En attente</h2>
      <nav class="nav"><button class="btn primary" data-act="resume"><span class="k">01</span>Reprendre</button><button class="btn" data-act="settings"><span class="k">02</span>Réglages</button><button class="btn" data-act="help"><span class="k">03</span>Instructions</button><button class="btn" data-act="reload"><span class="k">04</span>Dernier point de contrôle</button><button class="btn" data-act="quit"><span class="k">05</span>Quitter vers le menu</button></nav></div></div>`);
    S.dead = el(`<div class="screen scrim hidden"><div class="panel narrow"><div class="label">Porteuse perdue</div><h2 class="danger">Elle vous a entendu</h2><p class="lead" data-id="deadtxt"></p>
      <nav class="nav"><button class="btn primary" data-act="reload"><span class="k">01</span>Reprendre au point de contrôle</button><button class="btn" data-act="new-confirm"><span class="k">02</span>Recommencer depuis le début</button><button class="btn" data-act="quit"><span class="k">03</span>Menu principal</button></nav></div></div>`);
    S.win = el(`<div class="screen scrim hidden"><div class="panel"><div class="label">Extraction · col de Halden</div><h2>Le dernier signal</h2>
      <p class="lead">L'appareil arrache du sol. En bas, entre les fusées, une silhouette lève vers vous un visage qui n'en est pas un, et écoute les pales s'éloigner.</p>
      <p class="lead">Dans le casque, la fréquence de secours répète encore votre message. Il partira de là-haut pendant des heures — et il est déjà arrivé, quelque part, six jours plus tôt, dans la cabine d'un camion arrêté devant un arbre.</p>
      <div class="stats" data-id="stats"></div>
      <nav class="nav"><button class="btn primary" data-act="quit"><span class="k">01</span>Menu principal</button><button class="btn" data-act="new-confirm"><span class="k">02</span>Rejouer</button></nav></div></div>`);
    S.veil = el(`<div class="screen veil hidden"><span class="label">Cliquer pour reprendre le contrôle</span></div>`);
    this.hud = el(`<div class="hud hidden">
      <div class="obj"><div class="label">Objectif</div><h3 data-id="objtitle"></h3><ul data-id="objlist"></ul></div>
      <div class="clock hidden" data-id="clock"><span class="label">Hélicoptère</span><b class="num" data-id="clockv">02:30</b></div>
      <div class="cross" data-id="cross"></div><div class="prompt hidden" data-id="prompt"><kbd>E</kbd><span></span></div>
      <div class="toasts" data-id="toasts"></div>
      <div class="radio" data-id="radio" style="opacity:0"><div class="label who"></div><p></p></div>
      <div class="tip" data-id="tip" style="opacity:0"></div>
      <div class="saved" data-id="saved"><i></i><span class="label">Point de contrôle</span></div>
      <div class="vitals">
        <div class="stance" data-id="stance"></div>
        <div class="noise"><span class="label">Bruit</span><div class="segs" data-id="noise"><i></i><i></i><i></i><i></i><i></i><i></i></div></div>
        <div class="vit" data-id="v-health"><span class="label">Santé</span><div class="track"><div class="fill"></div></div><span class="num"></span></div>
        <div class="vit" data-id="v-stamina"><span class="label">Souffle</span><div class="track"><div class="fill"></div></div><span class="num"></span></div>
        <div class="vit amber" data-id="v-battery"><span class="label">Lampe</span><div class="track"><div class="fill"></div></div><span class="num"></span></div>
      </div>
      <div class="right">
        <div class="scope" data-id="scope"><canvas width="336" height="88"></canvas><div class="line"><span class="label" data-id="scopelbl">Récepteur</span><span class="label num">151.30</span></div></div>
        <div class="slots"><span class="slot" data-id="s-decoy"><kbd>G</kbd>Leurre <b>0</b></span><span class="slot" data-id="s-battery"><kbd>R</kbd>Pile <b>0</b></span><span class="slot" data-id="s-medkit"><kbd>H</kbd>Soin <b>0</b></span></div>
      </div></div>`);
    this.modalEl = el(`<div class="modal hidden"></div>`);
    r.append(this.hud, this.modalEl, S.veil, S.menu, S.confirm, S.settings, S.help, S.intro, S.pause, S.dead, S.win, S.loading);
    this.q = (id) => r.querySelector(`[data-id="${id}"]`);
    this.toastsEl = this.q('toasts'); this.scopeCtx = this.q('scope').querySelector('canvas').getContext('2d');
    // menu waveform
    const path = S.menu.querySelector('.wave path'); let d = 'M0 17'; for (let x = 0; x <= 380; x += 2) { const k = Math.exp(-Math.pow((x - 250) / 46, 2)); d += ` L${x} ${(17 + Math.sin(x * 0.9) * 13 * k + Math.sin(x * 0.23) * 1.5).toFixed(1)}`; } path.setAttribute('d', d);
    r.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) { this.h.sound('uiOk'); this.act(b.dataset.act); } });
    r.addEventListener('mouseover', (e) => { const b = e.target.closest('.btn'); if (b && b !== this.hover) { this.hover = b; this.h.sound('ui'); } });
    S.settings.addEventListener('input', (e) => { const k = e.target.dataset.set; if (!k) return; const v = e.target.type === 'checkbox' ? e.target.checked : parseFloat(e.target.value); this.h.setSetting(k, v); this.syncSettings(); });
    S.settings.addEventListener('click', (e) => { const b = e.target.closest('[data-seg] button'); if (b) { this.h.setSetting(b.parentElement.dataset.seg, b.dataset.v); this.syncSettings(); } });
    S.veil.addEventListener('mousedown', () => this.h.relock());
  }
  range(key, label, min, max, step) { return `<label class="row"><span>${label}</span><input type="range" data-set="${key}" min="${min}" max="${max}" step="${step}" aria-label="${label}"><span class="val num" data-val="${key}"></span></label>`; }
  toggle(key, label) { return `<div class="row"><span>${label}</span><div class="seg" data-seg="${key}"><button data-v="false">Non</button><button data-v="true">Oui</button></div><span class="val num"></span></div>`; }
  syncSettings() {
    const s = this.h.settings(), S = this.s.settings;
    for (const i of S.querySelectorAll('input[data-set]')) { const k = i.dataset.set; i.value = s[k]; const v = S.querySelector(`[data-val="${k}"]`); if (v) v.textContent = k === 'fov' ? s[k] + '°' : k === 'sensitivity' || k === 'brightness' ? Number(s[k]).toFixed(2) : Math.round(s[k] * 100) + '%'; }
    for (const g of S.querySelectorAll('[data-seg]')) for (const b of g.children) b.classList.toggle('on', String(s[g.dataset.seg]) === b.dataset.v);
  }

  act(a) {
    const h = this.h;
    switch (a) {
      case 'continue': h.continue(); break;
      case 'new': if (h.hasSave()) this.show('confirm'); else h.newGame(); break;
      case 'new-confirm': h.newGame(); break;
      case 'back-menu': this.show('menu'); break;
      case 'settings': this.settingsBack = this.current; this.syncSettings(); this.show('settings'); break;
      case 'settings-back': this.show(this.settingsBack); break;
      case 'settings-reset': h.resetSettings(); this.syncSettings(); break;
      case 'help': this.helpBack = this.current; this.show('help'); break;
      case 'help-back': this.show(this.helpBack); break;
      case 'intro-go': h.begin(); break;
      case 'resume': h.resume(); break;
      case 'reload': h.reload(); break;
      case 'quit': h.quit(); break;
    }
  }
  // which full screen is visible (null = gameplay)
  show(name) {
    this.current = name;
    for (const k in this.s) if (k !== 'veil') this.s[k].classList.toggle('hidden', k !== name);
    if (name === 'menu') { const has = this.h.hasSave(), b = this.s.menu.querySelector('[data-act="continue"]'); b.disabled = !has; b.classList.toggle('primary', has); this.q('saveinfo').textContent = has ? this.h.saveInfo() : 'aucune sauvegarde'; this.s.menu.querySelector('[data-act="new"]').classList.toggle('primary', !has); }
    if (name) { const f = this.s[name].querySelector('.btn:not([disabled])'); if (f && name !== 'intro') f.focus({ preventScroll: true }); }
  }
  setLoading(msg) { this.q('loadmsg').textContent = msg; }
  fatal(msg) { this.root.append(el(`<div class="fatal"><div><div class="label">Erreur</div><p>${msg}</p></div></div>`)); }
  showHud(on) { this.hud.classList.toggle('hidden', !on); }
  veil(on) { this.s.veil.classList.toggle('hidden', !on); }
  dead(txt) { this.q('deadtxt').textContent = txt; this.show('dead'); }
  win(st) {
    this.q('stats').innerHTML = [['Durée', fmtTime(st.time)], ['Documents', `${st.notes}/${NOTE_COUNT}`], ['Blessures', st.hits], ['Leurres lancés', st.decoys], ['Morts', st.deaths]].map(([a, b]) => `<div class="stat"><span class="label">${a}</span><b>${b}</b></div>`).join('');
    this.show('win');
  }

  // ---- HUD ----
  setHud(d) {
    const L = this.last, set = (id, pct, txt, cls) => { const v = this.q(id), key = id + Math.round(pct) + txt + cls; if (L[id] === key) return; L[id] = key; v.querySelector('.fill').style.width = pct + '%'; v.querySelector('.num').textContent = txt; v.className = 'vit ' + cls; };
    set('v-health', d.health, Math.round(d.health), d.health < 35 ? 'warn' : '');
    set('v-stamina', d.stamina, '', d.exhausted ? 'warn' : '');
    set('v-battery', d.battery, d.light ? Math.round(d.battery) + '%' : 'OFF', d.battery < 18 ? 'warn' : d.light ? 'amber' : 'off');
    const n = Math.min(6, Math.ceil(d.noise / 4)); if (L.noise !== n) { L.noise = n; const segs = this.q('noise').children; for (let i = 0; i < 6; i++) segs[i].className = i < n ? (n >= 5 ? 'on loud' : 'on') : ''; }
    const st = d.crouched ? 'ACCROUPI' : d.sprinting ? 'COURSE' : ''; if (L.st !== st) { L.st = st; this.q('stance').textContent = st; }
    for (const k of ['decoy', 'battery', 'medkit']) { const key = 's' + k + d.inv[k]; if (L['s' + k] !== key) { L['s' + k] = key; const s = this.q('s-' + k); s.querySelector('b').textContent = d.inv[k]; s.classList.toggle('empty', !d.inv[k]); } }
    if (L.prompt !== d.prompt) { L.prompt = d.prompt; const p = this.q('prompt'); p.classList.toggle('hidden', !d.prompt); if (d.prompt) p.querySelector('span').textContent = d.prompt; this.q('cross').classList.toggle('hot', !!d.prompt); }
    const ck = d.evac >= 0 ? fmtTime(d.evac) : ''; if (L.ck !== ck) { L.ck = ck; this.q('clock').classList.toggle('hidden', !ck); this.q('clockv').textContent = d.evac > 0 ? ck : 'SUR ZONE'; }
    this.drawScope(d.interference, d.time);
  }
  drawScope(I, t) {
    const c = this.scopeCtx, w = 336, h = 88; c.clearRect(0, 0, w, h);
    c.strokeStyle = I > 0.6 ? '#e4442f' : I > 0.25 ? '#e8a23c' : 'rgba(220,214,200,0.7)'; c.lineWidth = 2; c.beginPath();
    for (let x = 0; x <= w; x += 4) { const n = Math.sin(x * 0.31 + t * 23) * Math.sin(x * 0.073 - t * 7) + Math.sin(x * 1.7 + t * 61) * 0.6; const y = h / 2 + n * (2 + I * I * 34) + Math.sin(x * 0.05 + t * 2) * 2; x === 0 ? c.moveTo(x, y) : c.lineTo(x, y); }
    c.stroke();
    const lbl = I > 0.6 ? 'Très proche' : I > 0.25 ? 'Interférences' : 'Récepteur'; if (this.last.sl !== lbl) { this.last.sl = lbl; this.q('scopelbl').textContent = lbl; this.q('scope').classList.toggle('danger', I > 0.6); }
  }
  setObjectives(state) {
    const v = objectiveView(state), key = v.title + v.tasks.map((t) => (t.done ? 1 : 0)).join(''); if (this.last.obj === key) return; this.last.obj = key;
    this.q('objtitle').textContent = v.title; this.q('objlist').innerHTML = v.tasks.map((t) => `<li class="${t.done ? 'done' : ''}">${t.text}</li>`).join('');
  }
  toast(text, cls = '') { const t = el(`<div class="toast ${cls}"></div>`); t.textContent = text; this.toastsEl.append(t); while (this.toastsEl.children.length > 4) this.toastsEl.firstChild.remove(); setTimeout(() => t.remove(), 4200); }
  tip(text) { const t = this.q('tip'); t.textContent = text; t.style.opacity = 1; this.tipT = 7; }
  radio(who, text, delay = 0) { this.radioQ.push({ who, text, delay }); }
  saved() { const s = this.q('saved'); s.classList.add('on'); clearTimeout(this.savedT); this.savedT = setTimeout(() => s.classList.remove('on'), 2200); }
  clearTransient() { this.radioQ.length = 0; this.radioT = 0; this.q('radio').style.opacity = 0; this.q('tip').style.opacity = 0; this.toastsEl.innerHTML = ''; this.last = {}; }
  update(dt) {
    if (this.tipT > 0) { this.tipT -= dt; if (this.tipT <= 0) this.q('tip').style.opacity = 0; }
    const R = this.q('radio');
    if (this.radioT > 0) { this.radioT -= dt; if (this.radioT <= 0) R.style.opacity = 0; }
    if (this.radioQ.length) { const n = this.radioQ[0]; n.delay -= dt; if (n.delay <= 0 && this.radioT <= 0.3) { this.radioQ.shift(); R.querySelector('.who').textContent = n.who; R.querySelector('p').textContent = n.text; R.style.opacity = 1; this.radioT = 3.5 + n.text.length * 0.045; this.h.sound('radio'); } }
  }

  // ---- modals ----
  get modalOpen() { return !!this.modal; }
  openModal(kind, node, onKey) { this.modal = { kind, onKey }; this.modalEl.innerHTML = ''; this.modalEl.append(node); this.modalEl.classList.remove('hidden'); this.h.modal(true); }
  closeModal() { if (!this.modal) return; this.modal = null; this.modalEl.classList.add('hidden'); this.modalEl.innerHTML = ''; this.h.modal(false); }
  note(id, back) {
    const n = NOTES[id];
    const node = el(`<article class="paper" role="dialog" aria-label="Document"><div class="label">Document</div><h2></h2><div class="from"></div><div class="body"></div><div class="close"><kbd>E</kbd> ou <kbd>Échap</kbd> — ${back ? 'retour au journal' : 'ranger'}</div></article>`);
    node.querySelector('h2').textContent = n.title; node.querySelector('.from').textContent = n.from; const b = node.querySelector('.body'); for (const p of n.body) { const e = document.createElement('p'); e.textContent = p; b.append(e); }
    this.openModal('note', node, (e) => { if (['KeyE', 'Escape', 'Enter', 'Space', 'Tab'].includes(e.code)) { e.preventDefault(); if (back) this.inventory(this.h.state()); else this.closeModal(); } });
    this.modalEl.onclick = (e) => { if (e.target === this.modalEl) { if (back) this.inventory(this.h.state()); else this.closeModal(); } };
  }
  inventory(state) {
    const order = ['battery', 'medkit', 'decoy', 'fuse', 'keycard', 'fuel', 'flare'];
    const items = order.map((k) => { const c = state.inv[k] || 0, it = ITEM[k]; return `<div class="item ${c ? '' : 'none'}"><span class="n">${c > 1 ? it.plural : it.name}</span><span class="c">${c} / ${it.max}</span><span class="d">${it.desc}</span></div>`; }).join('');
    const v = objectiveView(state);
    const notes = Object.keys(NOTES).filter((id) => state.notes.includes(id)).map((id) => `<li><button data-note="${id}">${NOTES[id].title}<span>${NOTES[id].from.split('—')[0].trim().slice(0, 26)}</span></button></li>`).join('');
    const node = el(`<div class="inv" role="dialog" aria-label="Sac et journal"><section><div class="label">Sac</div><h2>Matériel</h2>${items}</section>
      <section><div class="label">Journal · ${state.notes.length}/${NOTE_COUNT} documents</div><h2>${v.title}</h2>
      <ul class="rules" style="margin:0 0 18px">${v.tasks.map((t) => `<li style="${t.done ? 'opacity:.45;text-decoration:line-through' : ''}">${t.text}</li>`).join('')}</ul>
      <div class="label" style="margin-bottom:6px">Documents trouvés</div><ul class="jl">${notes || ''}${state.notes.length < NOTE_COUNT ? `<li class="missing">${NOTE_COUNT - state.notes.length} document(s) encore à trouver</li>` : ''}</ul>
      <div class="hint"><kbd>Tab</kbd> ou <kbd>Échap</kbd> — fermer</div></section></div>`);
    node.addEventListener('click', (e) => { const b = e.target.closest('[data-note]'); if (b) this.note(b.dataset.note, true); });
    this.openModal('inventory', node, (e) => { if (['Tab', 'Escape', 'KeyE'].includes(e.code)) { e.preventDefault(); this.closeModal(); } });
    this.modalEl.onclick = (e) => { if (e.target === this.modalEl) this.closeModal(); };
  }
  keypad(check) {
    let code = '';
    const node = el(`<div class="device" role="dialog" aria-label="Casier à code"><div class="label">Vestiaire · casier 3 — I. Varga</div><h2>Code à 4 chiffres</h2><div class="lcd" data-k="lcd">____<small>Saisir le code</small></div>
      <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-n="${n}">${n}</button>`).join('')}<button data-n="c">C</button><button data-n="0">0</button><button data-n="x">✕</button></div>
      <div class="hint">Le code n'est écrit nulle part sur le casier. Quelqu'un, dans le bâtiment, a dû le noter malgré lui.</div></div>`);
    const lcd = node.querySelector('[data-k="lcd"]');
    const draw = (msg, err) => { lcd.firstChild.textContent = (code + '____').slice(0, 4); lcd.querySelector('small').textContent = msg || 'Saisir le code'; lcd.classList.toggle('err', !!err); };
    const press = (n) => {
      if (n === 'x') return this.closeModal(); if (n === 'c') { code = ''; return draw(); }
      if (code.length >= 4) return; code += n; this.h.sound('beep'); draw();
      if (code.length === 4) { const ok = check(code); if (ok) { draw('Ouvert'); setTimeout(() => this.modal && this.modal.kind === 'keypad' && this.closeModal(), 500); } else { draw('Code refusé', true); setTimeout(() => { code = ''; if (this.modal && this.modal.kind === 'keypad') draw(); }, 700); } }
    };
    node.addEventListener('click', (e) => { const b = e.target.closest('[data-n]'); if (b) press(b.dataset.n); });
    this.openModal('keypad', node, (e) => { if (/^(Digit|Numpad)\d$/.test(e.code)) press(e.code.slice(-1)); else if (e.code === 'Backspace') press('c'); else if (e.code === 'Escape') { e.preventDefault(); this.closeModal(); } });
    this.modalEl.onclick = (e) => { if (e.target === this.modalEl) this.closeModal(); };
  }
  console(state) {
    const armed = !!state.flags.fuses; let freq = this.freq || 146.5, raf = 0;
    const node = el(`<div class="device wide" role="dialog" aria-label="Console d'émission"><div class="label">Salle de contrôle · émetteur VHF</div><h2>${armed ? 'Émetteur armé' : 'Relais hors ligne'}</h2>
      ${armed ? `<div class="lcd" data-k="lcd"><span data-k="f"></span><small data-k="msg">Accorder sur le canal de secours</small></div><canvas class="spectrum" width="1180" height="220"></canvas>
        <div class="dial"><button data-d="-1">◀◀ 1.00</button><button data-d="-0.05">◀ 0.05</button><button data-d="0.05">0.05 ▶</button><button data-d="1">1.00 ▶▶</button></div>
        <button class="tx" data-k="tx">Émettre</button><div class="hint">Flèches ← → pour accorder (Maj : pas de 1 MHz) · Entrée pour émettre. Toute émission hors du canal de secours ne fait qu'une chose : lui répondre.</div>`
    : `<ul class="checks"><li><span>Alimentation secteur</span><span class="ok">OK</span></li><li><span>Ligne principale (galerie −1)</span><span class="${state.flags.line ? 'ok' : 'ko'}">${state.flags.line ? 'COUPLÉE' : 'OUVERTE'}</span></li><li><span>Fusibles de relais (armoire du pylône)</span><span class="ko">0 / 3</span></li><li><span>Antenne</span><span class="ko">ISOLÉE</span></li></ul>
        <div class="hint">L'émetteur ne sortira rien tant que les trois fusibles de relais ne sont pas en place dans l'armoire au pied du pylône, et la ligne principale recouplée en galerie. Le journal de station, sur le bureau, dit où ils sont.</div>`}
      <div class="hint"><kbd>Échap</kbd> — quitter la console</div></div>`);
    const fEl = node.querySelector('[data-k="f"]'), msg = node.querySelector('[data-k="msg"]'), tx = node.querySelector('[data-k="tx"]'), lcd = node.querySelector('[data-k="lcd"]'), cv = node.querySelector('canvas');
    const done = () => !!this.h.state().flags.transmitted;
    const draw = () => {
      if (!armed) return; fEl.textContent = freq.toFixed(2) + ' MHz';
      if (done()) { msg.textContent = 'Message émis — canal de secours'; tx.disabled = true; tx.textContent = 'Émission effectuée'; }
    };
    const paint = (t) => {
      if (!this.modal || this.modal.kind !== 'console') return; raf = requestAnimationFrame(paint);
      const c = cv.getContext('2d'), w = cv.width, h = cv.height; c.clearRect(0, 0, w, h); c.strokeStyle = '#16352a'; c.lineWidth = 1; for (let i = 1; i < 12; i++) { c.beginPath(); c.moveTo((i * w) / 12, 0); c.lineTo((i * w) / 12, h); c.stroke(); }
      c.strokeStyle = '#7dffb0'; c.lineWidth = 2; c.beginPath();
      for (let x = 0; x <= w; x += 3) { const f = freq - 1.5 + (x / w) * 3, pk = Math.exp(-Math.pow((f - FREQ) / 0.05, 2)) * 150, gh = Math.exp(-Math.pow((f - 148.85) / 0.2, 2)) * 50 * (0.6 + 0.4 * Math.sin(t / 130)) + Math.exp(-Math.pow((f - 153.6) / 0.3, 2)) * 40 * (0.6 + 0.4 * Math.sin(t / 90 + 2)); const y = h - 14 - pk - gh - Math.abs(Math.sin(x * 0.7 + t / 40) * Math.sin(x * 0.13 - t / 70)) * 16; x === 0 ? c.moveTo(x, y) : c.lineTo(x, y); }
      c.stroke(); c.strokeStyle = '#e8a23c'; c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.stroke();
    };
    const tune = (d) => { if (!armed || done()) return; freq = Math.min(156, Math.max(144, Math.round((freq + d) * 100) / 100)); this.freq = freq; this.h.sound('click'); lcd.classList.remove('err'); msg.textContent = Math.abs(freq - FREQ) < 0.026 ? 'Porteuse claire' : 'Accorder sur le canal de secours'; draw(); };
    const send = () => { if (!armed || done()) return; const r = this.h.transmit(freq); if (r === 'ok') { draw(); setTimeout(() => this.modal && this.modal.kind === 'console' && this.closeModal(), 1400); } else if (r === 'wrong') { lcd.classList.add('err'); msg.textContent = 'Quelque chose répond. Mauvais canal.'; } };
    node.addEventListener('click', (e) => { const b = e.target.closest('[data-d]'); if (b) tune(parseFloat(b.dataset.d)); else if (e.target === tx) send(); });
    this.openModal('console', node, (e) => { if (e.code === 'Escape') { e.preventDefault(); cancelAnimationFrame(raf); this.closeModal(); } else if (e.code === 'ArrowLeft') tune(e.shiftKey ? -1 : -0.05); else if (e.code === 'ArrowRight') tune(e.shiftKey ? 1 : 0.05); else if (e.code === 'Enter') { e.preventDefault(); send(); } });
    this.modalEl.onclick = (e) => { if (e.target === this.modalEl) { cancelAnimationFrame(raf); this.closeModal(); } };
    draw(); if (armed) raf = requestAnimationFrame(paint);
  }
  onKey(e) { if (this.modal && this.modal.onKey) { this.modal.onKey(e); e.stopImmediatePropagation(); } }
}
