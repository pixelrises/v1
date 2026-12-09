// Measures the level of the procedural audio in a real browser. Usage: node tools/audio-probe.mjs
// Audio-thread meters tap the master bus (before the compressor) and the engine output node (what reaches the
// speakers), then records peak and RMS for the ambience alone and for every one-shot sound.
// Output: docs/audio-results.json. Peak ≥ 1.0 after the compressor would mean audible clipping.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { boot } from '../tests/e2e/helpers.mjs';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const B = await boot(); const { page, errors } = B;
await page.click('[data-act="new"]'); await page.click('.intro'); await page.waitForTimeout(800);
const setup = await page.evaluate(async () => {
  const A = __game.audio, c = A.c; if (!A.ok || !c) return { ok: false };
  // meters run on the audio thread (AudioWorklet): nothing is missed even when the page renders slowly
  const code = 'class M extends AudioWorkletProcessor{constructor(){super();this.p=0;this.s=0;this.n=0;this.port.onmessage=()=>{this.port.postMessage([this.p,this.s,this.n]);this.p=0;this.s=0;this.n=0;};}process(i){const ch=i[0]&&i[0][0];if(ch){for(let k=0;k<ch.length;k++){const v=Math.abs(ch[k]);if(v>this.p)this.p=v;this.s+=v*v;}this.n+=ch.length;}return true;}}registerProcessor("meter",M);';
  await c.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'application/javascript' })));
  const pre = new AudioWorkletNode(c, 'meter'), post = new AudioWorkletNode(c, 'meter');
  A.master.connect(pre); A.outNode.connect(post);
  const ask = (n) => new Promise((res) => { n.port.onmessage = (e) => res({ peak: +e.data[0].toFixed(3), rms: +Math.sqrt(e.data[1] / Math.max(1, e.data[2])).toFixed(4) }); n.port.postMessage(0); });
  window.__probe = { take: async () => ({ pre: await ask(pre), post: await ask(post) }) };
  return { ok: true, state: c.state, sampleRate: c.sampleRate };
});
if (!setup.ok) { console.log('audio non initialisé dans ce navigateur'); process.exit(1); }
const take = () => page.evaluate(() => __probe.take());
const out = { date: new Date().toISOString(), context: setup, note: 'pre = master bus, post = the node feeding the speakers (after compressor and limiter). Master volume at its default.', sections: {} };
await page.waitForTimeout(500); await take();
await page.waitForTimeout(6000); out.sections.ambience_forest = await take();
const names = await page.evaluate(async () => { const src = await (await fetch('/src/audio/audio.js')).text(); return [...new Set([...src.matchAll(/case '([A-Za-z0-9_]+)'/g)].map((m) => m[1]))]; });
out.sounds = {};
for (const n of names) { await page.evaluate((n) => __game.audio.play(n, null, 1), n); await page.waitForTimeout(1500); out.sounds[n] = await take(); }
// worst case: several loud sounds at once on top of maximum interference
await page.evaluate(() => { __game.interference = 1; for (const n of ['screech', 'hurt', 'stinger', 'crash', 'bash']) __game.audio.play(n, null, 1); });
await page.waitForTimeout(2500); out.sections.worst_case_stack = await take();
const all = [...Object.values(out.sections), ...Object.values(out.sounds)];
out.summary = { maxPostPeak: Math.max(...all.map((x) => x.post.peak)), maxPrePeak: Math.max(...all.map((x) => x.pre.peak)), silent: Object.entries(out.sounds).filter(([, v]) => v.pre.peak < 0.01).map(([k]) => k), consoleErrors: errors };
writeFileSync(ROOT + 'docs/audio-results.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out.sections), '\n', JSON.stringify(out.summary));
console.log(Object.entries(out.sounds).map(([k, v]) => `${k}:${v.pre.peak}/${v.post.peak}`).join('  '));
await B.close();
