import { Game } from './game.js';
const cv = document.getElementById('gl');
async function boot() {
  const test = document.createElement('canvas'); if (!test.getContext('webgl2')) { document.getElementById('nogl').classList.remove('hidden'); return; }
  const game = new Game(cv); window.__game = game;
  // l'écran de chargement n'existe qu'une fois l'UI construite ; on utilise un indicateur minimal avant
  try { await game.init((v, t) => { const el = document.getElementById('boot'); if (el) el.textContent = `${t} ${Math.round(v * 100)} %`; }); window.__ready = true; }
  catch (e) { console.error(e); window.__err = String(e && e.stack || e); document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;inset:0;margin:0;padding:2rem;color:#f88;background:#100;white-space:pre-wrap;z-index:99">Erreur au démarrage :\n${String(e && e.stack || e)}</pre>`); }
}
document.body.insertAdjacentHTML('beforeend', '<div id="boot" style="position:fixed;left:0;right:0;top:50%;text-align:center;color:#8a877c;font:12px ui-monospace,monospace;letter-spacing:.2em">CHARGEMENT…</div>');
boot().then(() => { const b = document.getElementById('boot'); if (b) b.remove(); });
