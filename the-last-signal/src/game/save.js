// Local checkpoint save (single slot) + settings persistence.
const KEY = 'tls.save.v1', SKEY = 'tls.settings.v1';
const mem = new Map();
const store = () => { try { if (typeof localStorage !== 'undefined') { localStorage.getItem(KEY); return localStorage; } } catch (e) { /* blocked */ } return { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) }; };

export function saveGame(state) { try { store().setItem(KEY, JSON.stringify({ ...state, savedAt: Date.now() })); return true; } catch (e) { return false; } }
export function loadGame() {
  try { const raw = store().getItem(KEY); if (!raw) return null; const s = JSON.parse(raw); if (!s || s.v !== 1 || !s.player || !s.inv) return null; return s; } catch (e) { return null; }
}
export function hasSave() { return !!loadGame(); }
export function clearSave() { store().removeItem(KEY); }

export const DEFAULT_SETTINGS = { sensitivity: 1, invertY: false, reduceMotion: false, master: 0.8, ambience: 0.8, effects: 0.9, quality: 'medium', fov: 72, brightness: 1 };
export function loadSettings() { try { return { ...DEFAULT_SETTINGS, ...(JSON.parse(store().getItem(SKEY)) || {}) }; } catch (e) { return { ...DEFAULT_SETTINGS }; } }
export function saveSettings(s) { try { store().setItem(SKEY, JSON.stringify(s)); } catch (e) { /* ignore */ } }
