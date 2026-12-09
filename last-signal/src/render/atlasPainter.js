// Peint l'atlas de libellés (panneaux, plaques, écrans) sur un canvas 2D — aucune image externe.
import { ATLAS, LABELS } from '../data/labels.js';
const ST = {
  sign: { bg: '#d9d5c6', fg: '#1b1d1f', edge: '#7c7a70' }, plate: { bg: '#4c5357', fg: '#e4e4dc', edge: '#2a2e30' }, warn: { bg: '#c9a423', fg: '#16140a', edge: '#161309', stripes: true },
  dark: { bg: '#04100a', fg: '#7dffb0', edge: '#0b2a18', mono: true }, paper: { bg: '#cdc3a1', fg: '#2a2418', edge: '#8e8566', italic: true }, chalk: { bg: '#27362f', fg: '#e9ecdc', edge: '#4a3a24', italic: true },
  wood: { bg: '#5b3f26', fg: '#e3cfa6', edge: '#2d1d10' }, red: { bg: '#7b1d19', fg: '#f3e3dc', edge: '#3a0c0a' },
};
export function paintAtlas() {
  const cv = document.createElement('canvas'); cv.width = ATLAS.w; cv.height = ATLAS.h; const g = cv.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, cv.width, cv.height);
  for (const id in LABELS) {
    const { px, def } = LABELS[id], [x, y, w, h] = px, s = ST[def.style] || ST.sign; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.fillStyle = s.bg; g.fillRect(x, y, w, h);
    if (s.stripes) { g.fillStyle = '#16140a'; for (let i = -h; i < w + h; i += 36) { g.beginPath(); g.moveTo(x + i, y + h); g.lineTo(x + i + 18, y + h); g.lineTo(x + i + 18 + 14, y + h - 14); g.lineTo(x + i + 14, y + h - 14); g.fill(); } }
    g.strokeStyle = s.edge; g.lineWidth = 6; g.strokeRect(x + 3, y + 3, w - 6, h - 6);
    const n = def.lines.length, fam = s.mono ? 'ui-monospace, Menlo, Consolas, monospace' : s.italic ? '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive' : 'Helvetica, Arial, sans-serif';
    const lh = (h - 22) / Math.max(n, 2.2); g.fillStyle = s.fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    def.lines.forEach((t, i) => { let fs = Math.min(lh * 0.82, i === 0 && n > 1 && !s.mono ? lh * 0.95 : lh * 0.78); g.font = `${i === 0 && !s.italic && !s.mono ? 'bold ' : ''}${fs}px ${fam}`; while (g.measureText(t).width > w - 28 && fs > 8) { fs -= 1; g.font = `${i === 0 && !s.italic && !s.mono ? 'bold ' : ''}${fs}px ${fam}`; } g.fillText(t, x + w / 2, y + 12 + lh * (i + 0.5) + (n < 3 ? (h - 22 - lh * n) / 2 : 0)); });
    g.restore();
  }
  return cv;
}
