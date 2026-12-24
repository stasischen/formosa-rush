// Runs the render-scale tuner against simple models of a device: node tools/test-tuner.mjs
import fs from 'fs'; const { Tuner, RUNGS } = await import('data:text/javascript;base64,' + fs.readFileSync(new URL('../js/perf.js', import.meta.url)).toString('base64'));
// gpu(scale): milliseconds of GPU work. hz: screen refresh. cap: a rate limit set by the browser (0 = none).
function run({ gpu, hz = 60, cap = () => 0, cpu = 3, start = 0, secs = 240 }) {
  const t = new Tuner(start); let T = 0, n = 0, slow = 0; const v = 1000 / hz, at = [];
  while (T < secs) { const work = Math.max(gpu(t.scale, T), typeof cpu === 'function' ? cpu(t.eco) : cpu); let ms = Math.ceil(work / v - 1e-6) * v; const c = cap(T); if (c) ms = Math.max(ms, 1000 / c); T += ms / 1000; n++; if (ms > 17 && !c) slow += ms / 1000; t.sample(ms, typeof cpu === 'function' ? cpu(t.eco) : cpu); at.push([T, t.scale, t.eco, ms]); }
  const avg = (a, b) => { const q = at.filter(x => x[0] >= a && x[0] < b); return q.reduce((s, x) => s + x[1], 0) / q.length; }; return { t, slow, avg, end: at.at(-1), at };
}
let bad = 0; const ok = (name, c, info) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', name, info); }, f = x => x.toFixed(2);
{ const r = run({ gpu: s => 9 * s * s + 2, start: 4 }); ok('60 Hz, plenty of power: climbs to full', r.end[1] === 1, `end ${r.end[1]}, full by ${f(r.at.find(x => x[1] === 1)?.[0] ?? -1)} s`); }
{ const r = run({ gpu: s => 9 * s * s + 2, hz: 120, start: 4 }); ok('120 Hz: climbs fast', r.at.find(x => x[1] === 1)?.[0] < 12, f(r.at.find(x => x[1] === 1)?.[0] ?? -1) + ' s'); }
{ const r = run({ gpu: s => 26 * s * s + 2 }); ok('60 Hz, GPU too slow at full: settles near .7', r.avg(120, 240) > .62 && r.avg(120, 240) < .82 && r.slow < 24, `mean ${f(r.avg(120, 240))}, ${f(r.slow)} s of 240 below 60 fps`); }
{ const r = run({ gpu: () => 6, cap: () => 30 }); ok('battery saver at 30 fps: detail is kept', r.avg(20, 240) > .97, `mean ${f(r.avg(20, 240))}`); }
{ const r = run({ gpu: () => 6, cap: T => T < 60 ? 30 : 0 }); ok('battery saver ends: back to 60 at full', r.end[1] === 1 && r.t.cap === 0, `end ${r.end[1]}`); }
{ const r = run({ gpu: (s, T) => T > 40 && T < 50 ? 60 * s * s : 8 * s * s }); ok('a short stall recovers', r.end[1] === 1, `end ${r.end[1]}, full again at ${f(r.at.find(x => x[0] > 55 && x[1] === 1)?.[0] ?? -1)} s`); }
{ const r = run({ gpu: () => 5, cpu: e => 20 - e * 4 }); ok('script is the slow part: drops effects, not pixels', r.end[2] > 0 && r.avg(60, 240) > .85, `eco ${r.end[2]}, mean ${f(r.avg(60, 240))}`); }
{ const r = run({ gpu: s => 300 * s * s + 20, secs: 60 }); ok('far too slow: goes to the bottom and says so', r.end[1] === RUNGS.at(-1).s && r.t.stuck > 3, `scale ${r.end[1]}, stuck ${r.t.stuck}`); }
process.exit(bad ? 1 : 0);
