// Procedural texture synthesis. Every texture in the game is generated here at load time — no image files.
// Triplanar layers: RGB = albedo (sRGB-ish), A = specular/roughness mask (255 = glossy).
// Card / cutout layers: A = coverage mask (alpha-tested).
import { fbmTile, vnoiseTile, worleyTile, mulberry32 } from '../core/noise.js';
import { M, LAYER_COUNT } from './geometry.js';

export const TEX_SIZE = 256;
const S = TEX_SIZE;
const cl = (v) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);

function makeLayer(fn) {
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S;
    const [r, g, b, a] = fn(u, v, x, y);
    const o = (y * S + x) * 4;
    data[o] = cl(r); data[o + 1] = cl(g); data[o + 2] = cl(b); data[o + 3] = cl(a);
  }
  return data;
}

const lerp = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

const generators = {
  [M.GROUND]: (u, v) => {
    const n = fbmTile(u * 8, v * 8, 8, 5, 1);
    const twigs = vnoiseTile(u * 64, v * 16, 64, 7) > 0.8 ? 0.6 : 1;
    const needles = Math.pow(vnoiseTile(u * 48 + n * 3, v * 48, 48, 9), 3);
    let c = mix3([48, 40, 30], [82, 70, 52], n);
    c = mix3(c, [96, 70, 40], needles * 0.8);
    return [c[0] * twigs, c[1] * twigs, c[2] * twigs, 30 + n * 30];
  },
  [M.ROCK]: (u, v) => {
    const n = fbmTile(u * 6, v * 6, 6, 5, 2);
    const [d1, d2] = worleyTile(u * 5, v * 5, 5, 3);
    // fractures fade in and out along their length (a uniform worley net reads as paving at wall scale)
    const mask = Math.min(1, Math.max(0, (fbmTile(u * 4, v * 4, 4, 3, 18) - 0.42) / 0.2));
    const crack = 1 - (1 - Math.min(1, (d2 - d1) * 6)) * mask;
    const lichen = fbmTile(u * 10, v * 10, 10, 3, 4) > 0.62 ? 1 : 0;
    let c = mix3([70, 70, 72], [128, 126, 120], n);
    c = mix3(c, [96, 104, 80], lichen * 0.5);
    const k = 0.72 + crack * 0.28;
    return [c[0] * k, c[1] * k, c[2] * k, 40 + n * 60];
  },
  [M.BARK]: (u, v) => {
    const n = fbmTile(u * 16, v * 2, 16, 4, 5);
    const ridges = Math.abs(Math.sin((u * 18 + n * 1.5) * Math.PI));
    let c = mix3([40, 30, 24], [92, 76, 60], ridges * 0.7 + n * 0.3);
    return [c[0], c[1], c[2], 20];
  },
  [M.CONCRETE]: (u, v) => {
    const n = fbmTile(u * 8, v * 8, 8, 5, 6);
    const pits = vnoiseTile(u * 96, v * 96, 96, 7) > 0.86 ? 0.75 : 1;
    const stain = fbmTile(u * 3, v * 3, 3, 3, 8);
    const seam = (v * 4) % 1 < 0.012 ? 0.7 : 1;
    let c = mix3([110, 108, 102], [150, 146, 138], n);
    c = mix3(c, [70, 66, 58], Math.max(0, stain - 0.55) * 1.6);
    const k = pits * seam;
    return [c[0] * k, c[1] * k, c[2] * k, 50 + n * 40];
  },
  [M.METAL]: (u, v) => {
    const n = fbmTile(u * 6, v * 6, 6, 4, 9);
    const sn = vnoiseTile(u * 128, v * 6, 128, 10); const scratches = 1 + 0.08 * Math.min(1, Math.max(0, (sn - 0.8) / 0.12)); // faint, soft-edged brushed scratches
    // small, soft-edged paint chips with a rust halo (not big black blots)
    const f = fbmTile(u * 24, v * 24, 24, 3, 11);
    const chip = Math.min(1, Math.max(0, (f - 0.75) / 0.05));
    const halo = Math.min(1, Math.max(0, (f - 0.69) / 0.06)) * (1 - chip);
    let c = mix3([150, 150, 146], [176, 176, 170], n);
    c = mix3(c, [128, 104, 84], halo * 0.5);
    c = mix3(c, [96, 70, 52], chip);
    const k = scratches * (0.94 + n * 0.08);
    return [c[0] * k, c[1] * k, c[2] * k, 170 + n * 50 - chip * 110];
  },
  [M.RUST]: (u, v) => {
    // weathered steel: grey base, rust streaking downward (v) and blooming from soft-edged patches
    const n = fbmTile(u * 8, v * 8, 8, 5, 12);
    const r = fbmTile(u * 6, v * 6, 6, 4, 13);
    const streak = fbmTile(u * 24, v * 3, 24, 3, 16);
    const rust = Math.min(1, Math.max(0, (r - 0.5) / 0.18) * 0.8 + Math.max(0, streak - 0.55) * 1.2);
    let c = mix3([104, 102, 98], [124, 122, 117], n);
    c = mix3(c, mix3([92, 56, 34], [128, 74, 40], n), rust * 0.85);
    return [c[0], c[1], c[2], 150 - rust * 120];
  },
  [M.ASPHALT]: (u, v) => {
    const n = fbmTile(u * 16, v * 16, 16, 4, 14);
    const grain = vnoiseTile(u * 128, v * 128, 128, 15);
    const [d1, d2] = worleyTile(u * 4, v * 4, 4, 16);
    const crack = d2 - d1 < 0.03 ? 0.4 : 1;
    const c = 38 + n * 30 + grain * 18;
    return [c * crack, c * crack, (c + 3) * crack, 60 + grain * 60];
  },
  [M.WOOD]: (u, v) => {
    const plank = Math.floor(v * 6);
    const n = fbmTile(u * 3, v * 40 + plank * 3, 3, 4, 17 + plank);
    const grain = Math.sin((v * 6 % 1) * 30 + n * 12) * 0.5 + 0.5;
    const gap = (v * 6) % 1 < 0.05 ? 0.35 : 1;
    let c = mix3([70, 50, 34], [120, 90, 60], grain * 0.6 + n * 0.4);
    return [c[0] * gap, c[1] * gap, c[2] * gap, 50];
  },
  [M.TILE]: (u, v) => {
    const tu = (u * 8) % 1, tv = (v * 8) % 1;
    const grout = tu < 0.04 || tv < 0.04;
    const n = fbmTile(u * 8, v * 8, 8, 3, 18);
    const tileId = Math.floor(u * 8) * 13 + Math.floor(v * 8) * 7;
    const tint = 0.92 + ((tileId * 37) % 11) / 100;
    const dirt = fbmTile(u * 2, v * 2, 2, 4, 19);
    const base = grout ? [60, 60, 56] : [150 * tint, 152 * tint, 146 * tint];
    const c = mix3(base, [70, 66, 56], Math.max(0, dirt - 0.5) * 1.4 + n * 0.1);
    return [c[0], c[1], c[2], grout ? 20 : 150];
  },
  [M.FLESH]: (u, v) => {
    const n = fbmTile(u * 6, v * 6, 6, 5, 20);
    const [d1, d2] = worleyTile(u * 7, v * 7, 7, 21);
    const vein = d2 - d1 < 0.06 ? 1 : 0;
    let c = mix3([118, 110, 100], [170, 160, 146], n);
    c = mix3(c, [60, 40, 46], vein * 0.7);
    return [c[0], c[1], c[2], 150 + n * 80];
  },
  [M.BONE]: (u, v) => {
    const n = fbmTile(u * 4, v * 12, 4, 4, 22);
    const ring = Math.sin(v * 60 + n * 8) * 0.5 + 0.5;
    const c = mix3([150, 140, 118], [210, 200, 176], n * 0.7 + ring * 0.3);
    return [c[0], c[1], c[2], 110];
  },
  [M.NEEDLES]: (u, v) => {
    const n = fbmTile(u * 12, v * 12, 12, 4, 23);
    const s = vnoiseTile(u * 96, v * 96, 96, 24);
    const c = mix3([16, 30, 22], [40, 64, 44], n * 0.6 + s * 0.4);
    return [c[0], c[1], c[2], 30];
  },
  [M.FABRIC]: (u, v, x, y) => {
    const weave = ((x >> 1) + (y >> 1)) % 2 ? 1 : 0.88;
    const n = fbmTile(u * 4, v * 4, 4, 4, 25);
    const c = mix3([60, 72, 52], [86, 96, 70], n);
    return [c[0] * weave, c[1] * weave, c[2] * weave, 20];
  },
  [M.MOSS]: (u, v) => {
    const n = fbmTile(u * 10, v * 10, 10, 5, 26);
    const c = mix3([30, 44, 22], [66, 84, 40], n);
    return [c[0], c[1], c[2], 25];
  },
  [M.PLAIN]: (u, v) => {
    const n = fbmTile(u * 4, v * 4, 4, 3, 27);
    const c = 200 + n * 40;
    return [c, c, c, 120];
  },
  [M.WET]: (u, v) => {
    const n = fbmTile(u * 6, v * 6, 6, 4, 28);
    const c = 30 + n * 20;
    return [c, c + 2, c + 4, 245];
  },
  [M.ROAD]: (u, v) => {
    // u across the road (0..1), v along (tiles)
    const n = fbmTile(u * 4, v * 16, 4, 4, 29);
    const grain = vnoiseTile(u * 64, v * 128, 64, 30);
    // sparse, wandering cracks: domain-warped cells, thin seams, masked so most of the surface is intact
    const w = fbmTile(u * 8, v * 8, 8, 3, 33) - 0.5;
    const [d1, d2] = worleyTile(u * 3 + w * 0.35, v * 6 + w * 0.5, 3, 31);
    const mask = Math.max(0, fbmTile(u * 2, v * 3, 2, 3, 34) - 0.52) * 4;
    const seam = Math.max(0, 1 - (d2 - d1) / 0.014);
    const crack = 1 - Math.min(1, mask) * seam * 0.5;
    let c = 36 + n * 28 + grain * 16;
    const center = Math.abs(u - 0.5) < 0.012 && (v * 4) % 1 < 0.55;
    const edge = Math.abs(u - 0.06) < 0.01 || Math.abs(u - 0.94) < 0.01;
    const wear = fbmTile(u * 8, v * 32, 8, 3, 32);
    if ((center || edge) && wear > 0.42) c = lerp(c, 170, 0.8);
    const shoulder = u < 0.03 || u > 0.97 ? 0.75 : 1;
    return [c * crack * shoulder, c * crack * shoulder, (c + 2) * crack * shoulder, 70 + grain * 60];
  },
  [M.GRASS_CARD]: (u, v) => {
    // blades: alpha from thin vertical shapes tapering upward
    let a = 0;
    for (let i = 0; i < 9; i++) {
      const cx = 0.08 + i * 0.105 + Math.sin(i * 7.3) * 0.03;
      const h = 0.45 + ((i * 37) % 10) / 20;
      const lean = (1 - v) * Math.sin(i * 3.1) * 0.12;
      const w = 0.03 * v + 0.004;
      if (1 - v < h && Math.abs(u - cx - lean) < w) a = 255;
    }
    const c = mix3([40, 52, 30], [90, 100, 56], 1 - v);
    return [c[0], c[1], c[2], a];
  },
  [M.FERN_CARD]: (u, v) => {
    // central stem with leaflets, frond pointing up
    const t = 1 - v; // 0 bottom, 1 top
    const stem = Math.abs(u - 0.5) < 0.012;
    const width = 0.42 * Math.sin(Math.min(1, t * 1.1) * Math.PI) * (t > 0.08 ? 1 : 0);
    const dx = Math.abs(u - 0.5);
    const leaflet = dx < width && Math.sin((t * 26 + dx * 10) * Math.PI) > -0.2;
    const a = stem || leaflet ? 255 : 0;
    const c = mix3([24, 46, 22], [70, 96, 46], t * 0.6 + dx);
    return [c[0], c[1], c[2], a];
  },
  [M.BRANCH_CARD]: (u, v) => {
    // spruce branch seen from above: v = along branch (0 trunk -> 1 tip), u across
    const along = v, across = Math.abs(u - 0.5) * 2;
    const env = (1 - along * 0.75) * (along < 0.04 ? 0 : 1);
    const twig = Math.abs(Math.sin(along * 40) ) < 0.25 && across < env;
    const needles = vnoiseTile(u * 64, v * 64, 64, 33) > 0.38 && across < env * (0.85 + 0.15 * Math.sin(along * 40));
    const stem = across < 0.04;
    const a = needles || twig || stem ? 255 : 0;
    const n = vnoiseTile(u * 16, v * 16, 16, 34);
    const c = stem ? [50, 36, 26] : mix3([14, 30, 20], [42, 66, 42], n * 0.7 + along * 0.3);
    return [c[0], c[1], c[2], a];
  },
  [M.DEADBRANCH_CARD]: (u, v) => {
    const along = v, across = Math.abs(u - 0.5) * 2;
    const stem = across < 0.035 + (1 - along) * 0.02;
    let twig = false;
    for (let i = 1; i < 7; i++) {
      const p = i / 7; const side = i % 2 ? 1 : -1;
      const dx = (u - 0.5) * side; const dv = along - p;
      if (dv > 0 && dv < 0.25 && dx > 0 && Math.abs(dx - dv * 1.4) < 0.025) twig = true;
    }
    return [56, 48, 40, stem || twig ? 255 : 0];
  },
  [M.CHAINLINK]: (u, v) => {
    const k = 22;
    const a1 = Math.abs(((u + v) * k) % 1 - 0.5), a2 = Math.abs(((u - v + 4) * k) % 1 - 0.5);
    const wire = a1 > 0.43 || a2 > 0.43;
    const post = u < 0.03 || u > 0.97;
    const rust = vnoiseTile(u * 16, v * 16, 16, 35);
    return wire || post ? [110 + rust * 30, 106 + rust * 10, 98, 255] : [0, 0, 0, 0];
  },
  [M.GRATE]: (u, v) => {
    const bar = (u * 10) % 1 < 0.22 || (v * 3) % 1 < 0.08;
    const n = vnoiseTile(u * 32, v * 32, 32, 36);
    return bar ? [90 + n * 40, 80 + n * 30, 70, 255] : [0, 0, 0, 0];
  },
};

function paper(u, v) {
  const n = fbmTile(u * 4, v * 4, 4, 3, 40);
  const c = mix3([196, 186, 160], [222, 214, 190], n);
  return [c[0], c[1], c[2], 60];
}

// Canvas-drawn signage layers (browser only). Falls back to plain panels in Node.
function canvasLayer(draw) {
  if (typeof document === 'undefined') return makeLayer(() => [120, 120, 120, 80]);
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  draw(ctx);
  // grime overlay
  const img = ctx.getImageData(0, 0, S, S);
  const rng = mulberry32(77);
  for (let i = 0; i < S * S; i++) {
    const x = i % S, y = (i / S) | 0;
    const g = 0.78 + fbmTile(x / S * 6, y / S * 6, 6, 3, 41) * 0.3 + (rng() - 0.5) * 0.06;
    img.data[i * 4] *= g; img.data[i * 4 + 1] *= g; img.data[i * 4 + 2] *= g;
    if (img.data[i * 4 + 3] === 255) img.data[i * 4 + 3] = 90;
  }
  return new Uint8Array(img.data.buffer.slice(0));
}

const FONT = '"Arial Narrow", "Helvetica Neue", Arial, sans-serif';
function signBase(ctx, bg, border) {
  ctx.fillStyle = bg; ctx.fillRect(0, 0, S, S);
  if (border) { ctx.strokeStyle = border; ctx.lineWidth = 8; ctx.strokeRect(10, 10, S - 20, S - 20); }
}
function text(ctx, str, y, size, color, weight = '700') {
  ctx.fillStyle = color; ctx.font = `${weight} ${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(str, S / 2, y);
}

const signs = {
  [M.SIGN_STATION]: (ctx) => {
    signBase(ctx, '#d9d4c4', '#2b3a4a');
    ctx.fillStyle = '#2b3a4a'; ctx.fillRect(10, 10, S - 20, 64);
    text(ctx, 'KESTREL RIDGE', 44, 30, '#d9d4c4');
    text(ctx, 'RELAY STATION 7', 110, 26, '#2b3a4a');
    text(ctx, 'NORTHERN TELECOM', 150, 16, '#2b3a4a', '400');
    text(ctx, 'AUTHORIZED PERSONNEL ONLY', 200, 16, '#8a2a20');
  },
  [M.SIGN_DANGER]: (ctx) => {
    signBase(ctx, '#e8c33a', '#151515');
    ctx.fillStyle = '#151515';
    ctx.beginPath(); ctx.moveTo(128, 40); ctx.lineTo(200, 160); ctx.lineTo(56, 160); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8c33a';
    ctx.beginPath(); ctx.moveTo(138, 70); ctx.lineTo(116, 118); ctx.lineTo(132, 118); ctx.lineTo(118, 150); ctx.lineTo(146, 104); ctx.lineTo(130, 104); ctx.closePath(); ctx.fill();
    text(ctx, 'DANGER', 196, 34, '#151515');
    text(ctx, 'HIGH VOLTAGE', 228, 20, '#151515');
  },
  [M.SIGN_RELAY]: (ctx) => {
    signBase(ctx, '#2f3b2f', '#c9c2a8');
    text(ctx, 'LEVEL B2', 70, 34, '#c9c2a8');
    text(ctx, 'RELAY CHAMBER', 120, 24, '#c9c2a8');
    text(ctx, '→', 180, 60, '#e0b04a');
  },
  [M.SIGN_EVAC]: (ctx) => {
    signBase(ctx, '#1f5a3a', '#e6e2d6');
    text(ctx, 'EMERGENCY', 60, 28, '#e6e2d6');
    text(ctx, 'LANDING ZONE', 100, 28, '#e6e2d6');
    text(ctx, 'NORTH RIDGE  →', 160, 24, '#e6e2d6');
    text(ctx, '1.2 KM', 205, 18, '#cfe8d8', '400');
  },
  [M.SIGN_CAMP]: (ctx) => {
    signBase(ctx, '#6b4a2e', '#3a2616');
    text(ctx, 'SURVEY CAMP', 96, 30, '#e8dcc0');
    text(ctx, '← 200 M', 150, 28, '#e8dcc0');
  },
  [M.SCREEN]: (ctx) => {
    ctx.fillStyle = '#04100a'; ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#5dffa8'; ctx.font = `14px monospace`; ctx.textAlign = 'left';
    const lines = ['KR-7 UPLINK CONSOLE', '> CARRIER .... LOST', '> RELAY B2 ... ERR', '> MAST ALIGN . ---', '', '147.30 MHz', '....', '> _'];
    lines.forEach((l, i) => ctx.fillText(l, 16, 30 + i * 26));
  },
  [M.SIGN_B2]: (ctx) => {
    signBase(ctx, '#3a3a3a', '#d0c060');
    ctx.fillStyle = '#d0c060';
    for (let i = -4; i < 8; i++) { ctx.beginPath(); ctx.moveTo(i * 40, 256); ctx.lineTo(i * 40 + 20, 256); ctx.lineTo(i * 40 + 120, 200); ctx.lineTo(i * 40 + 100, 200); ctx.fill(); }
    text(ctx, 'NO ENTRY', 70, 36, '#e8e2d0');
    text(ctx, 'SERVICE TUNNEL', 120, 22, '#e8e2d0');
    text(ctx, 'B-LEVEL', 155, 18, '#d0c060', '400');
  },
  [M.POSTER]: (ctx) => {
    signBase(ctx, '#cfc8b4', null);
    text(ctx, 'SHIFT ROTA — WEEK 41', 30, 16, '#222');
    ctx.strokeStyle = '#444'; ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(20, 60 + i * 30); ctx.lineTo(236, 60 + i * 30); ctx.stroke(); }
    const names = ['HALE  — CHIEF', 'DUVAL — TECH', 'OKAFOR— TECH', 'RUIZ  — RADIO'];
    ctx.font = `14px monospace`; ctx.fillStyle = '#222'; ctx.textAlign = 'left';
    names.forEach((n, i) => ctx.fillText(n, 26, 80 + i * 30));
    ctx.fillStyle = '#8a2a20'; ctx.font = `bold 18px ${FONT}`; ctx.fillText('DON\'T ANSWER IT', 40, 228);
  },
};

export function generateTextureLayers(onProgress) {
  const layers = [];
  for (let i = 0; i < LAYER_COUNT; i++) {
    if (generators[i]) layers.push(makeLayer(generators[i]));
    else if (signs[i]) layers.push(canvasLayer(signs[i]));
    else layers.push(makeLayer(paper));
    if (onProgress) onProgress((i + 1) / LAYER_COUNT);
  }
  return layers;
}

export function generateTextureLayersAsync(onProgress) {
  return new Promise((resolve) => {
    const layers = []; let i = 0;
    const step = () => {
      const t0 = performance.now();
      while (i < LAYER_COUNT && performance.now() - t0 < 30) {
        if (generators[i]) layers.push(makeLayer(generators[i]));
        else if (signs[i]) layers.push(canvasLayer(signs[i]));
        else layers.push(makeLayer(paper));
        i++;
      }
      if (onProgress) onProgress(i / LAYER_COUNT);
      if (i < LAYER_COUNT) setTimeout(step, 0); else resolve(layers);
    };
    step();
  });
}
