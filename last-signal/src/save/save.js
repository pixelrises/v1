// Sauvegarde locale (localStorage ou stockage injecté pour les tests).
const KEY = 'lastsignal.save.v1';
export class SaveStore {
  constructor(storage) { this.s = storage || (typeof localStorage !== 'undefined' ? localStorage : new MemStore()); }
  has() { try { return !!this.s.getItem(KEY); } catch { return false; } }
  write(data) { try { this.s.setItem(KEY, JSON.stringify({ v: 1, at: Date.now(), ...data })); return true; } catch { return false; } }
  read() { try { const t = this.s.getItem(KEY); if (!t) return null; const d = JSON.parse(t); return d && d.v === 1 ? d : null; } catch { return null; } }
  clear() { try { this.s.removeItem(KEY); } catch { /* ignore */ } }
  getSettings() { try { const t = this.s.getItem(KEY + '.settings'); return t ? JSON.parse(t) : null; } catch { return null; } }
  setSettings(o) { try { this.s.setItem(KEY + '.settings', JSON.stringify(o)); } catch { /* ignore */ } }
}
export class MemStore { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } }
