// Règles pures des énigmes (clavier, disjoncteurs, fréquence).
export const KEYPAD_CODE = '0319';
export const TARGET_FREQ = 140.7;
export const FREQ_RANGE = [100.0, 180.0];
export const checkCode = (s) => s === KEYPAD_CODE;
export const checkFreq = (f) => Math.abs(f - TARGET_FREQ) <= 0.06;
// 5 disjoncteurs ; basculer i bascule aussi i-1 et i+1 ; but : tous activés.
export function breakerToggle(st, i) { const o = st.slice(); for (const k of [i - 1, i, i + 1]) if (k >= 0 && k < o.length) o[k] = o[k] ? 0 : 1; return o; }
export const breakerSolved = (st) => st.every((v) => v === 1);
export function breakerStart() { let s = [1, 1, 1, 1, 1]; for (const i of [0, 3]) s = breakerToggle(s, i); return s; } // solvable par construction
