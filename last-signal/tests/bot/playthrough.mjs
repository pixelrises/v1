// Bot de parcours : suit les chemins A* avec la VRAIE physique du joueur (collisions, portes, escaliers),
// dans l'ordre de la boucle de jeu. Prouve que chaque objectif est atteignable à pied, créature désactivée par défaut.
// usage: node tests/bot/playthrough.mjs [--creature]
import { Sim } from '../../src/gameplay/sim.js';
import { P as LM } from '../../src/world/zones.js';
const withCreature = process.argv.includes('--creature');
const s = new Sim({ seed: +(process.argv.find((a) => a.startsWith('--seed='))?.slice(7) ?? 7) }); s.startNew(); if (!withCreature) s.creature.update = () => {};
const p = s.player; let log = [];
const it = (id) => s.interacts.find((i) => i.id === id), pk = (id) => s.pickups.find((x) => x.id === id);
function walk(gx, gy, gz, tag, maxS = 240, R = 1.4) {
  let t = 0, stuckT = 0, lx = p.x, lz = p.z, path = [], pi = 0, repath = 0;
  while (t < maxS) {
    if (s.mode !== 'play') return false;
    if (Math.hypot(p.x - gx, p.z - gz) < R && Math.abs(p.y - gy) < 2.5) return true;
    repath -= 1 / 60; if (repath <= 0 || pi >= path.length) { path = s.nav.path(p.x, p.y, p.z, gx, gy, gz); pi = 0; repath = 1.5; if (!path.length) { log.push(`NOPATH ${tag} from ${p.x.toFixed(1)},${p.z.toFixed(1)}`); return false; } }
    while (pi < path.length - 1 && Math.hypot(path[pi].x - p.x, path[pi].z - p.z) < 0.45) pi++;
    const n = path[pi]; p.yaw = Math.atan2(n.x - p.x, -(n.z - p.z)); // ouvre les portes proches
    for (const d of s.doors) if (!d.locked && !d.target && Math.hypot(d.cx - p.x, d.cz - p.z) < 3.2) s.setDoor(d, true, 'player');
    s.update(1 / 60, { mz: 1, sprint: false }); t += 1 / 60; s.drain();
    if (Math.floor(t * 2) !== Math.floor((t - 1 / 60) * 2)) { if (Math.hypot(p.x - lx, p.z - lz) < 0.25) { stuckT += 0.5; } else stuckT = 0; lx = p.x; lz = p.z; if (stuckT >= 4) { if (Math.hypot(p.x - gx, p.z - gz) < 2.3) return true; log.push(`STUCK ${tag} at ${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)} -> ${n.x.toFixed(1)},${n.z.toFixed(1)}`); return false; } }
  }
  log.push(`TIMEOUT ${tag}`); return false;
}
const steps = [];
const go = (name, fn) => steps.push([name, fn]);
const toPick = (id) => () => { const o = pk(id); if (!walk(o.x, o.y, o.z, id, 240, 2.1)) return false; s.pickup(o); return s.inv.count(o.item) > 0 || s.picked.has(id); };
go('cisaille', toPick('cutters'));
go('portail', () => { if (!walk(0, 0, -9, 'gate')) return false; s.completeHold('bolt'); return s.flags.boltCut; });
go('carburant', toPick('fuel_can'));
go('groupe', () => { const g = it('generator'); if (!walk(g.x, 0, g.z + 1.8, 'generator')) return false; s.completeHold('gen'); return s.flags.genOn; });
go('clavier', () => { const k = it('keypad'); if (!walk(k.x, 0, k.z + 1.5, 'keypad')) return false; return s.tryCode('0319'); });
go('terminal', () => { const k = it('terminal'); if (!walk(k.x, 0, k.z + 1.2, 'terminal')) return false; s.useInteract(k); return !!s.flags.termRead; });
go('sous-sol', () => { const b = it('breaker'); if (!walk(b.x, b.y - 1.2, b.z + 1.5, 'breaker')) return false; return !!s.flags.underground; });
go('disjoncteurs', () => { s.toggleBreaker(0); s.toggleBreaker(3); return s.flags.breakerSolved; });
go('fusible', toPick('fuse'));
go('amplificateur', () => { const a = it('amp'); if (!walk(a.x, a.y - 1.2, a.z + 1.5, 'amp')) return false; s.completeHold('amp'); return s.flags.ampInstalled; });
go('retour terminal', () => { s.setFreq(140.7); s.lockFreq(); const k = it('terminal'); if (!walk(k.x, 0, k.z + 1.2, 'terminal2')) return false; return s.startTransmit(); });
go('émission', () => { for (let i = 0; i < 60 * 40; i++) { s.update(1 / 60, {}); s.drain(); } return s.flags.transmitted; });
go('zone évacuation', () => { if (!walk(LM.lz.x - 6, 0, LM.lz.z, 'lz')) return false; return !!s.flags.reachedLZ; });
go('balise', () => { const b = it('beacon'); if (!walk(b.x, 0, b.z + 1.5, 'beacon')) return false; s.useBeacon(); return !!s.flags.beaconOn; });
go('hélico', () => { for (let i = 0; i < 60 * 70 && s.mode === 'play'; i++) { s.update(1 / 60, {}); s.drain(); } return s.flags.heliLanded; });
go('victoire', () => { walk(LM.lz.x - 3, 0, LM.lz.z, 'heli'); for (let i = 0; i < 300 && s.mode === 'play'; i++) { s.update(1 / 60, {}); s.drain(); } return s.mode === 'victory'; });
let ok = true; for (const [n, f] of steps) { const t0 = s.playTime; const r = f(); console.log((r ? 'OK   ' : 'FAIL ') + n + `  (t=${s.playTime.toFixed(0)}s, hp=${p.health})`); if (!r) { ok = false; console.log(log.join('\n')); break; } }
console.log(ok ? 'PARCOURS COMPLET' : 'PARCOURS INTERROMPU', 'temps de jeu', (s.playTime / 60).toFixed(1), 'min', 'mode', s.mode);
process.exit(ok ? 0 : 1);
