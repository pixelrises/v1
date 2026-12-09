// Pure game-state containers: settings, inventory and save serialization (no DOM / GL).

export const SETTINGS_KEY = 'thelastsignal.settings.v1';
export const SAVE_KEY = 'thelastsignal.save.v1';
export const SAVE_VERSION = 3;

export const DEFAULT_SETTINGS = {
  sensitivity: 1.0, invertY: false, fov: 75, reduceMotion: false, crouchToggle: false,
  master: 0.85, music: 0.7, sfx: 0.9, ambience: 0.8,
  quality: 'high', brightness: 1.0, subtitles: true, difficulty: 'normal',
};

export function loadSettings(storage) {
  try { const raw = storage?.getItem(SETTINGS_KEY); if (!raw) return { ...DEFAULT_SETTINGS }; return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }; }
  catch { return { ...DEFAULT_SETTINGS }; }
}
export function saveSettings(storage, s) { try { storage?.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* storage unavailable */ } }

export const DIFFICULTY = {
  easy: { damage: 30, hearing: 0.75, sight: 0.8, chaseSpeed: 4.9, regenCap: 50 },
  normal: { damage: 40, hearing: 1.0, sight: 1.0, chaseSpeed: 5.3, regenCap: 30 },
  hard: { damage: 55, hearing: 1.25, sight: 1.2, chaseSpeed: 5.8, regenCap: 0 },
};

export class Inventory {
  constructor(data) { this.items = { ...(data || {}) }; }
  count(id) { return this.items[id] || 0; }
  has(id) { return this.count(id) > 0; }
  add(id, n = 1) { this.items[id] = this.count(id) + n; return this.items[id]; }
  remove(id, n = 1) { if (this.count(id) < n) return false; this.items[id] -= n; if (!this.items[id]) delete this.items[id]; return true; }
  list() { return Object.entries(this.items).filter(([, n]) => n > 0); }
  toJSON() { return { ...this.items }; }
}

// Snapshot of everything needed to resume from a checkpoint.
export function serializeSave(s) {
  return JSON.stringify({
    v: SAVE_VERSION, t: Date.now(), stage: s.stage, flags: s.flags, inventory: s.inventory,
    picked: s.picked, notes: s.notes, doors: s.doors,
    player: { pos: s.player.pos.map((v) => +v.toFixed(3)), yaw: +s.player.yaw.toFixed(4), health: s.player.health, battery: s.player.battery },
    stats: s.stats, difficulty: s.difficulty,
  });
}
export function parseSave(raw) {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw);
    if (d.v !== SAVE_VERSION || typeof d.stage !== 'number' || !d.player || !Array.isArray(d.player.pos)) return null;
    return d;
  } catch { return null; }
}
