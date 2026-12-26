// All sound in the game, synthesised at run time with Web Audio: no samples, no downloads.
// Engines are played the way sampled engines are: short seamless loops are computed for several rpm points,
// on-throttle and off-throttle, then cross-faded and pitch-bent by the current rpm.
// Units: rpm/throttle/nitro/tunnel/slip/wet are 0..1, speed is m/s, dist is metres, pan is -1..1.

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x || 0);
const TAU = Math.PI * 2, HZ = m => 440 * Math.pow(2, (m - 69) / 12);
const rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// ------------------------------------------------ offline DSP helpers (plain arrays)
function biquad(type, f, q, sr) {
  const w = TAU * Math.min(f, sr * .46) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q); let b0, b1, b2;
  if (type === 'lp') { b0 = b2 = (1 - c) / 2; b1 = 1 - c; } else if (type === 'hp') { b0 = b2 = (1 + c) / 2; b1 = -(1 + c); } else { b0 = al; b1 = 0; b2 = -al; }
  const a0 = 1 + al, a1 = -2 * c / a0, a2 = (1 - al) / a0; b0 /= a0; b1 /= a0; b2 /= a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return x => { const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
}
// filter a loop so that its end joins its start: run once to warm the state, keep the second pass
function loopFilter(a, make) { const f = make(), o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) f(a[i]); for (let i = 0; i < a.length; i++) o[i] = f(a[i]); return o; }
function level(a, rms, peak = .95) { let s = 0, p = 0; for (const v of a) { s += v * v; const q = Math.abs(v); if (q > p) p = q; } const k = Math.min(rms / (Math.sqrt(s / a.length) || 1), peak / (p || 1)); for (let i = 0; i < a.length; i++) a[i] *= k; return a; }

// One engine loop: firing pulses into exhaust resonances. `load` 0 or 1.
const ENG = {
  gt: { idle: 950, red: 8300, refs: [1300, 2600, 4400, 6300, 8300], cyl: 6, uneven: [0, .018, -.012, .02, -.016, .008], amp: [1.05, .68, .92, .6, 1.12, .74], tau: .00115, noise: .32,
    form: [[92, 1.6, 1.25], [188, 2.4, 1.1], [395, 2.6, 1.0], [810, 2.6, .8], [1650, 2.2, .62], [3100, 1.8, .34]], drive: 2.6 },
  v8: { idle: 780, red: 7200, refs: [1000, 2000, 3500, 5200, 7200], cyl: 8, uneven: [0, .10, -.05, .05, .02, -.09, .07, -.04], amp: [1.15, .7, 1.0, .85, 1.2, .72, .95, .8], tau: .0016, noise: .36,
    form: [[68, 1.5, 1.6], [140, 2.2, 1.4], [290, 2.4, 1.05], [620, 2.4, .72], [1300, 2, .45], [2500, 1.8, .22]], drive: 3.1 },
  truck: { idle: 900, red: 6400, refs: [1100, 2200, 3600, 5000, 6400], cyl: 3, uneven: [0, .03, -.02], amp: [1, .72, .9], tau: .0008, noise: .22,
    form: [[150, 3, .8], [420, 4.5, 1.2], [980, 5, 1.25], [1750, 4.5, .95], [2900, 4, .6], [4600, 3, .3]], drive: 2.2, clatter: 1 },
};
function engineLoop(E, rpm, load, sr, seed) {
  const r = rng(seed), cyc = 120 / rpm, K = Math.max(8, Math.round(.95 / cyc)), L = Math.round(K * cyc * sr), e = new Float32Array(L), cl = L / K;
  const add = (pos, amp, tau, ns) => { const n = Math.min(L, Math.ceil(tau * 9 * sr)); const o = Math.floor(pos); for (let i = 0; i < n; i++) { const t = i / sr / tau; e[(o + i + L) % L] += amp * ((1 - t) * Math.exp(-t) + ns * (r() * 2 - 1) * Math.exp(-t * .42)); } };
  for (let j = 0; j < K * E.cyl; j++) { const c = j % E.cyl, p = (j + E.uneven[c]) / E.cyl * cl, wob = 1 + (r() - .5) * (load ? .16 : .34); add(p, E.amp[c] * wob, E.tau * (load ? 1 : 1.9), E.noise * (load ? 1 : .6)); }
  if (E.clatter) for (let j = 0; j < K * 4; j++) add((j + .5 + (r() - .5) * .06) / 4 * cl, .28 * (.6 + r() * .6), .00022, .9);
  const out = new Float32Array(L); for (const [f, q, g] of E.form) { const hi = f > 700, G = g * (hi ? (load ? 1 : .22) : (load ? 1 : .8)); const b = loopFilter(e, () => biquad('bp', f, q, sr)); for (let i = 0; i < L; i++) out[i] += b[i] * G; }
  level(out, .3, 9); const d = load ? E.drive : 1.1; for (let i = 0; i < L; i++) { const x = out[i] * d; out[i] = Math.tanh(x + .18 * x * x) - .03; }
  const hp = loopFilter(out, () => biquad('hp', 45, .7, sr)); return { data: level(hp, load ? .22 : .17, .9), rpm: K * 120 * sr / L };
}

// ------------------------------------------------ one-shot buffers
const SHOT = {
  noise(sr) { const r = rng(1), a = new Float32Array(sr * 2.5 | 0); for (let i = 0; i < a.length; i++) a[i] = r() * 2 - 1; return a; },
  pink(sr) { const r = rng(2), n = sr * 4 | 0, a = new Float32Array(n), x = sr * .4 | 0; let b0 = 0, b1 = 0, b2 = 0; const raw = new Float32Array(n + x); for (let i = 0; i < raw.length; i++) { const w = r() * 2 - 1; b0 = .99765 * b0 + w * .099; b1 = .963 * b1 + w * .2965; b2 = .57 * b2 + w * 1.0527; raw[i] = (b0 + b1 + b2 + w * .1848) * .18; } for (let i = 0; i < n; i++) { const k = i < x ? i / x : 1; a[i] = i < x ? raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k) : raw[i]; } return a; },
  kick(sr) { const a = new Float32Array(sr * .42 | 0); let p = 0; for (let i = 0; i < a.length; i++) { const t = i / sr; p += (46 + 130 * Math.exp(-t * 34)) / sr * TAU; a[i] = Math.tanh(1.5 * Math.sin(p) * Math.exp(-t * 7.5)) * .9 + (t < .004 ? (1 - t / .004) * .25 : 0); } return a; },
  snare(sr) { const r = rng(3), a = new Float32Array(sr * .3 | 0), h = biquad('hp', 1500, .7, sr); for (let i = 0; i < a.length; i++) { const t = i / sr; a[i] = .5 * Math.sin(TAU * (182 * t + 3 * (1 - Math.exp(-t * 40)))) * Math.exp(-t * 22) + .62 * h(r() * 2 - 1) * Math.exp(-t * 15); } return a; },
  gated(sr) { const r = rng(4), a = new Float32Array(sr * .36 | 0), h = biquad('bp', 1700, .5, sr); for (let i = 0; i < a.length; i++) { const t = i / sr, g = t < .2 ? 1 - t * 1.8 : Math.max(0, .64 - (t - .2) * 7); a[i] = .5 * Math.sin(TAU * 170 * t) * Math.exp(-t * 18) + .95 * h(r() * 2 - 1) * g; } return a; },
  clap(sr) { const r = rng(5), a = new Float32Array(sr * .28 | 0), h = biquad('bp', 1500, 1.1, sr); for (let i = 0; i < a.length; i++) { const t = i / sr; let g = 0; for (const o of [0, .011, .022]) if (t >= o) g += Math.exp(-(t - o) * 190); if (t > .03) g += .8 * Math.exp(-(t - .03) * 20); a[i] = 1.5 * h(r() * 2 - 1) * g; } return a; },
  hat(sr) { const r = rng(6), a = new Float32Array(sr * .06 | 0), h = biquad('hp', 8200, .8, sr); for (let i = 0; i < a.length; i++) a[i] = h(r() * 2 - 1) * Math.exp(-i / sr * 75); return a; },
  ohat(sr) { const r = rng(7), a = new Float32Array(sr * .32 | 0), h = biquad('hp', 7200, .8, sr); for (let i = 0; i < a.length; i++) a[i] = h(r() * 2 - 1) * Math.exp(-i / sr * 11); return a; },
  shaker(sr) { const r = rng(8), a = new Float32Array(sr * .1 | 0), h = biquad('bp', 6200, .9, sr); for (let i = 0; i < a.length; i++) { const t = i / sr; a[i] = 1.4 * h(r() * 2 - 1) * Math.min(1, t / .025) * Math.exp(-t * 34); } return a; },
  crash(sr) { const r = rng(9), a = new Float32Array(sr * 1.9 | 0), h = biquad('hp', 4200, .6, sr), F = [3170, 4230, 5430, 6790, 8110]; for (let i = 0; i < a.length; i++) { const t = i / sr; let m = 0; for (const f of F) m += Math.sign(Math.sin(TAU * f * t)); a[i] = (h(r() * 2 - 1) * .7 + h(m * .06)) * Math.exp(-t * 2.5) * .8; } return a; },
  // hide drum, small rising gong, large falling gong, hand cymbals, woodblock
  drum(sr) { const r = rng(10), a = new Float32Array(sr * .7 | 0), l = biquad('lp', 1300, .7, sr); let p = 0; for (let i = 0; i < a.length; i++) { const t = i / sr; p += (104 + 66 * Math.exp(-t * 26)) / sr * TAU; a[i] = Math.tanh(1.4 * (Math.sin(p) * Math.exp(-t * 6.5) + .4 * Math.sin(p * 1.59) * Math.exp(-t * 13) + .7 * l(r() * 2 - 1) * Math.exp(-t * 70))) * .85; } return a; },
  luo(sr) { return gong(sr, 1.0, 590, .11, 16, 5.2, 11); }, daluo(sr) { return gong(sr, 3.2, 172, -.10, 5, 1.35, 12); },
  bo(sr) { const r = rng(13), a = new Float32Array(sr * .55 | 0), h = biquad('bp', 4300, .5, sr); const F = [1870, 2410, 3130, 3890, 5210]; for (let i = 0; i < a.length; i++) { const t = i / sr; let m = 0; for (const f of F) m += Math.sin(TAU * f * t + 2.2 * Math.sin(TAU * f * .37 * t)); a[i] = (m * .13 + h(r() * 2 - 1) * 1.1) * Math.exp(-t * 9) * Math.min(1, t / .002); } return a; },
  block(sr) { const a = new Float32Array(sr * .12 | 0); for (let i = 0; i < a.length; i++) { const t = i / sr; a[i] = (Math.sin(TAU * 890 * t) + .6 * Math.sin(TAU * 1430 * t)) * Math.exp(-t * 55) * .6; } return a; },
  pluck(sr) { const r = rng(14), f = 220, N = Math.round(sr / f), d = new Float32Array(N), a = new Float32Array(sr * 1.5 | 0); let s = 0; for (let i = 0; i < N; i++) { s = s * .35 + (r() * 2 - 1) * .65; d[i] = s; } let q = 0; for (let i = 0; i < a.length; i++) { const v = d[q], n = d[(q + 1) % N]; a[i] = v; d[q] = (v * .5 + n * .5) * .9965; q = (q + 1) % N; } return level(a, .2, .9); },
  pop(sr) { const r = rng(15), a = new Float32Array(sr * .09 | 0), l = biquad('bp', 950, .6, sr); for (let i = 0; i < a.length; i++) { const t = i / sr; a[i] = Math.tanh(3.4 * l(r() * 2 - 1) * Math.exp(-t * 85) + .9 * Math.sin(TAU * 120 * t) * Math.exp(-t * 60)); } return a; },
  crackle(sr) { const r = rng(16), a = new Float32Array(sr * 1.8 | 0), h = biquad('hp', 2600, .7, sr); for (let k = 0; k < 150; k++) { const o = Math.pow(r(), .8) * 1.6 * sr | 0, g = (.25 + r() * .75) * (1 - o / a.length), n = (.002 + r() * .006) * sr | 0; for (let i = 0; i < n * 4 && o + i < a.length; i++) a[o + i] += (r() * 2 - 1) * g * Math.exp(-i / n); } for (let i = 0; i < a.length; i++) a[i] = h(a[i]) * .9; return a; },
  boom(sr) { const r = rng(17), a = new Float32Array(sr * 1.9 | 0), l = biquad('lp', 420, .7, sr), m = biquad('bp', 1200, .5, sr); let p = 0; for (let i = 0; i < a.length; i++) { const t = i / sr; p += (38 + 62 * Math.exp(-t * 11)) / sr * TAU; const n = r() * 2 - 1; a[i] = Math.tanh(1.7 * (Math.sin(p) * Math.exp(-t * 4) + 2.2 * l(n) * Math.exp(-t * 2.8) + 1.1 * m(n) * Math.exp(-t * 26))) * .85; } return a; },
  crunch(sr) { const r = rng(18), a = new Float32Array(sr * .55 | 0), l = biquad('lp', 2400, .7, sr), F = [212, 347, 518, 803, 1290, 2070]; for (let i = 0; i < a.length; i++) { const t = i / sr; let m = 0; F.forEach((f, k) => m += Math.sin(TAU * f * t * (1 - t * .05) + k) * Math.exp(-t * (9 + k * 4)) / (1 + k * .4)); a[i] = Math.tanh(1.7 * (l(r() * 2 - 1) * Math.exp(-t * 17) * 1.4 + m * .32 + Math.sin(TAU * (66 * t + 1.4 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * 13))) * .85; } return a; },
  crowd(sr) { const n = sr * 3.2 | 0, a = new Float32Array(n), r = rng(19); for (let v = 0; v < 46; v++) { const f0 = 170 + r() * 330, o = r() * .5, d = 1.2 + r() * 1.5, vib = 4 + r() * 3, f = biquad('bp', 700 + r() * 900, 2.4, sr); let p = r() * 7; for (let i = 0; i < n; i++) { const t = i / sr - o; if (t < 0) continue; const g = Math.min(1, t / .18) * Math.exp(-Math.max(0, t - .3) / d); p += f0 * (1 + .22 * Math.min(1, t * 2) - .12 * t + .02 * Math.sin(TAU * vib * t)) / sr; a[i] += f((p % 1) * 2 - 1) * g; } } const h = biquad('bp', 1500, .4, sr); for (let i = 0; i < n; i++) { const t = i / sr; a[i] += h(r() * 2 - 1) * 5 * Math.min(1, t / .25) * Math.exp(-t * 1.1); } const e = sr * .4 | 0; for (let i = 0; i < e; i++) a[n - 1 - i] *= i / e; return level(a, .2, .9); },
  squeal(sr) { const n = sr * 1.6 | 0, x = sr * .25 | 0, r = rng(20), raw = new Float32Array(n + x), f1 = biquad('bp', 1120, 9, sr), f2 = biquad('bp', 1710, 11, sr), f3 = biquad('bp', 2650, 7, sr), lp = biquad('lp', 9, .7, sr); let p = 0; for (let i = 0; i < n + x; i++) { const w = r() * 2 - 1, j = lp(w) * 34; p += (565 * (1 + j * .055)) / sr; const s = (p % 1) * 2 - 1; raw[i] = f1(s + w * 1.3) * 1.1 + f2(s + w * 1.1) * .9 + f3(s * .7 + w) * .5; } const a = new Float32Array(n); for (let i = 0; i < n; i++) { const k = i < x ? i / x : 1; a[i] = i < x ? raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k) : raw[i]; } return level(a, .22, .9); },
  // Beethoven's "Für Elise" as a refuse truck's worn chime speaker plays it
  elise(sr) {
    const S = .168, T = 'E5 D#5|E5 D#5 E5 B4 D5 C5|A4:2 - C4 E4 A4|B4:2 - E4 G#4 B4|C5:2 - E4 E5 D#5|E5 D#5 E5 B4 D5 C5|A4:2 - C4 E4 A4|B4:2 - E4 C5 B4|A4:5 -', B = '- -|- - - - - -|A2 E3 A3 - - -|E2 E3 G#3 - - -|A2 E3 A3 - - -|- - - - - -|A2 E3 A3 - - -|E2 E3 G#3 - - -|A2 E3 A3 - - -';
    const tot = 2 + 6 * 8 + 6, a = new Float32Array(Math.round(tot * S * sr)); const put = (str, g, dec) => { let st = 0; for (const tk of str.split(/[| ]+/)) { const [n, d] = tk.split(':'), D = +(d || 1); if (n !== '-') { const f = HZ(midi(n)), o = Math.round(st * S * sr); const len = Math.min(a.length, Math.round(sr * .9)); for (let i = 0; i < len; i++) { const t = i / sr, s = Math.sin(TAU * f * t); a[(o + i) % a.length] += g * (Math.tanh(s * 3) * .5 + .4 * Math.sin(TAU * f * 2 * t) * Math.exp(-t * 6) + .28 * Math.sin(TAU * f * 5.4 * t) * Math.exp(-t * 22)) * Math.min(1, t / .003) * Math.exp(-t * dec); } } st += D; } }; put(T, .42, 4.2); put(B, .2, 5); return level(a, .16, .9);
  },
  rain(sr) { const n = sr * 4 | 0, r = rng(21), x = sr * .3 | 0, raw = new Float32Array(n + x), h = biquad('hp', 1100, .6, sr), l = biquad('lp', 7600, .6, sr); for (let i = 0; i < n + x; i++) raw[i] = l(h(r() * 2 - 1)) * .3; for (let k = 0; k < 520; k++) { const o = r() * n | 0, f = 900 + r() * 3400, g = Math.pow(r(), 3) * .5, m = sr * .02 | 0; for (let i = 0; i < m && o + i < n + x; i++) raw[o + i] += Math.sin(TAU * f * i / sr * (1 + i / m * .5)) * g * Math.exp(-i / m * 6); } const a = new Float32Array(n); for (let i = 0; i < n; i++) { const k = i < x ? i / x : 1; a[i] = i < x ? raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k) : raw[i]; } return level(a, .16, .9); },
  forest(sr) { // evening insects and a few bird calls, 9 s loop
    const n = sr * 9 | 0, a = new Float32Array(n), r = rng(22), h = biquad('bp', 5200, 2.2, sr); for (let i = 0; i < n; i++) { const t = i / sr, am = .55 + .45 * Math.sin(TAU * 41 * t) * (.5 + .5 * Math.sin(TAU * t / 4.5)); a[i] = h(r() * 2 - 1) * am * (.5 + .5 * Math.sin(TAU * t / 9 * 2 - 1)) * .5; }
    for (let k = 0; k < 24; k++) { const o = r() * 8.2, f = 3900 + r() * 700, m = .16; for (let q = 0; q < 3; q++) { const s = (o + q * .055) * sr | 0, L = .035 * sr | 0; for (let i = 0; i < L; i++) a[(s + i) % n] += Math.sin(TAU * f * i / sr) * Math.sin(Math.PI * i / L) * m; } }
    for (let k = 0; k < 7; k++) { const o = r() * 8, f0 = 1900 + r() * 1300, c = 2 + (r() * 4 | 0); for (let q = 0; q < c; q++) { const s = (o + q * .17) * sr | 0, L = (.07 + r() * .06) * sr | 0, sl = (r() - .3) * 900; let p = 0; for (let i = 0; i < L; i++) { p += (f0 + sl * i / L + q * 90) / sr * TAU; a[(s + i) % n] += Math.sin(p) * Math.sin(Math.PI * i / L) * .17; } } } return level(a, .1, .8);
  },
};
function gong(sr, len, f, bend, rate, dec, seed) { const a = new Float32Array(sr * len | 0), P = [[1, 1], [1.483, .6], [1.932, .55], [2.546, .5], [2.63, .34], [3.39, .32], [4.31, .22], [5.63, .14]], r = rng(seed), ph = P.map(() => r() * 6); for (let i = 0; i < a.length; i++) { const t = i / sr, k = 1 + bend * (1 - Math.exp(-t * rate)); let s = 0; P.forEach(([m, g], j) => { ph[j] += f * m * k / sr * TAU; s += Math.sin(ph[j]) * g * Math.exp(-t * dec * (1 + j * .28)) * (j > 1 ? Math.min(1, t * (bend < 0 ? 14 : 90)) : 1); }); a[i] = Math.tanh(s * .7 + (r() * 2 - 1) * Math.exp(-t * 60) * .5) * Math.min(1, t / .002) * .8; } const e = sr * .05 | 0; for (let i = 0; i < e; i++) a[a.length - 1 - i] *= i / e; return a; }
function impulse(ctx, len, dec, bright, early, seed, channels = 2) { const sr = ctx.sampleRate, n = sr * len | 0, b = ctx.createBuffer(channels, n, sr); for (let c = 0; c < channels; c++) { const d = b.getChannelData(c), r = rng(seed + c * 77); let l = 0; for (let i = 0; i < n; i++) { const t = i / sr, k = bright * Math.exp(-t * 1.6); l += ((r() * 2 - 1) - l) * k; d[i] = l * Math.exp(-t * dec) * Math.min(1, t / .012); } if (early) for (let q = 1; q < 14; q++) { const o = (.011 * q + r() * .006) * sr | 0; if (o < n) d[o] += (r() > .5 ? 1 : -1) * .5 * Math.exp(-q * .22); } } return b; }

// ------------------------------------------------ note parsing
const NN = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = s => { const m = /^([A-G])([#b]?)(-?\d)$/.exec(s); return NN[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1); };
// "A5:2 -:2 | ..." -> Map(step -> [midi, dur]); dur in sixteenths
const line = str => { const o = new Map(); let s = 0; for (const k of str.replace(/\|/g, ' ').trim().split(/\s+/)) { const [n, d] = k.split(':'), D = +(d || 1); if (n !== '-') o.set(s, [midi(n), D]); s += D; } o.len = s; return o; };
const pat = s => { const q = s.replace(/[\s|]/g, ''); return i => { const c = q[i % q.length]; return c === 'x' ? 1 : c === 'o' ? .6 : c === '-' ? .32 : 0; }; };
const chord = str => str.split('|').map(b => b.trim().split(/\s+/).map(midi));

// ------------------------------------------------ the scores (all original)
const SONGS = {
  menu: () => { // warm city-pop
    const C = chord('G3 B3 D4 F#4 A4|A3 C#4 E4 G4 B4|F#3 A3 C#4 E4|B3 D4 F#4 A4|E3 G3 B3 D4 F#4|A3 C#4 E4 G4|D3 F#3 A3 C#4 E4|D3 F#3 A3 C4 E4'), R = [43, 45, 42, 47, 40, 45, 38, 38];
    const lead = line('F#5:3 A5:3 B5:4 A5:2 F#5:4 | E5:3 F#5:3 E5:2 C#5:4 -:4 | A4:2 C#5:2 E5:3 F#5:3 E5:2 C#5:4 | D5:6 B4:2 -:8 | G5:3 F#5:3 E5:2 D5:4 B4:4 | C#5:3 E5:3 A5:6 G5:4 | F#5:8 E5:3 D5:5 | -:4 A4:2 B4:2 D5:2 E5:2 F#5:4');
    const lead2 = line('D6:4 B5:2 A5:2 -:2 F#5:2 A5:4 | G5:3 E5:3 C#5:2 E5:8 | F#5:2 E5:2 C#5:2 A4:2 C#5:4 E5:4 | F#5:3 A5:3 B5:10 | -:2 B4:2 D5:2 E5:2 G5:3 F#5:5 | E5:3 C#5:3 A4:2 B4:2 C#5:2 E5:4 | D5:12 -:4 | C5:3 D5:3 E5:2 F#5:4 A5:4');
    const K = pat('x...x...x...x..-'), S = pat('....x.......x...'), H = pat('-.x.-.x.-.x.-.x-'), E = pat('..x..x....x..x..'), G = pat('-.-x-.x-.-x-.x-.'), BO = [0, null, null, 12, null, null, 7, 0, null, 0, null, 12, null, 10, 12, null];
    return { bpm: 106, swing: .1, bars: 40, from: 8, rev: .24, step(v, s, b, t) { const c = C[b % 8], r = R[b % 8], full = b >= 4, vox = b >= 8, B = b >= 24 && b < 32;
      if (K(s) && b > 1) v.hit('kick', t, .8 * K(s), 1, 0, 1); if (S(s) && full) v.hit('clap', t, .34); if (S(s) && full) v.hit('snare', t, .3); if (b > 1) v.hit(s % 4 === 2 && full ? 'ohat' : 'hat', t, H(s) * .2, 1, .25); if (full) v.hit('shaker', t, s % 2 ? .05 : .1, 1, -.35); if (b % 8 === 0 && s === 0 && b) v.hit('crash', t, .17);
      const bo = BO[s]; if (bo !== null && b > 1) v.bass(t, r + bo, bo === 12 || bo === 10 ? .7 : 1.6, bo === 12 ? .3 : .38, 1500); if (E(s)) c.slice(1).forEach((n, i) => v.ep(t + i * .004, n + 12, 2.2, .075)); if (s === 0) v.pad(t, c, 16, .042, 1500); if (full && G(s)) v.pluck(t, c[(s * 3 + b) % c.length] + 12, .07 * (G(s) + .4), .4);
      const L = (B ? lead2 : lead).get((b % 8) * 16 + s); if (L && vox && b < 32) v.sax(t, L[0], L[1], .15); if (b >= 32) { const q = lead.get((b % 8) * 16 + s); if (q) v.ep(t, q[0], q[1], .13); } } };
  },
  taipei: () => { // temple-parade techno
    const L1 = line('A5:2 A5 C6 A5:2 G5:2 F5:2 G5:2 A5:4 | D5:2 F5:2 G5:4 A5:2 G5:2 F5:2 D5:2 | C5:2 D5:2 F5:4 G5:2 A5:2 C6:4 | A5:8 G5:2 A5:2 -:4 | D6:3 C6 A5:4 C6:2 A5:2 G5:4 | F5:2 G5:2 A5:2 C6:2 A5:4 G5:2 F5:2 | G5:3 A5 G5:2 F5:2 D5:2 C5:2 D5:2 F5:2 | D5:10 -:6');
    const L2 = line('D6 -:1 D6 C6 A5:2 C6:2 D6:6 -:2 | F6:2 D6:2 C6:2 A5:2 C6:8 | A5 -:1 A5 G5 F5:2 G5:2 A5:6 -:2 | C6:2 A5:2 G5:2 F5:2 G5:8 | D6 -:1 D6 F6 D6:2 C6:2 A5:4 C6:4 | D6:4 C6:2 A5:2 G5:4 F5:4 | G5:2 A5:2 C6:2 D6:2 F6:4 D6:4 | D6:12 -:4');
    const RT = [38, 38, 41, 36, 38, 41, 43, 38], C = chord('D4 F4 A4|D4 F4 A4|F4 A4 C5|E4 G4 C5|D4 F4 A4|F4 A4 C5|G4 A#4 D5|D4 F4 A4'); const LU = pat('x..x..x.x..xx.x.'), LU2 = pat('x.x.xx.xx.x.xxx.'), DR = pat('x..xx.x...xxx.x.'), DR2 = pat('x.xxx.xxx.xxxxxx'), BO = pat('..x...x...x...x.'), A = pat('x.xx.xx.x.xx.xxx'); const ac = [0, 0, 12, 0, 3, 0, 12, 10, 0, 0, 7, 0, 12, 0, 10, 3];
    return { bpm: 138, bars: 48, from: 0, rev: .16, step(v, s, b, t) { const intro = b < 4, brk = b >= 28 && b < 32, main = !intro && !brk, B = b >= 20 && b < 28 || b >= 40, r = RT[b % 8];
      if (main || (intro && b > 1)) { if (s % 4 === 0) v.hit('kick', t, .92, 1, 0, 1); if (s % 4 === 2) v.hit('ohat', t, .17, 1, .15); if (s % 8 === 4) v.hit('clap', t, .4); v.hit('hat', t, s % 2 ? .07 : .11, 1.1, -.2); }
      if (LU(s) && (b % 4 < 3)) v.hit('luo', t, .13 * LU(s), 1, .3); if (LU2(s) && b % 4 === 3) v.hit('luo', t, .14, s > 11 ? 1.06 : 1, .3); if (BO(s) || (b % 4 === 3 && s > 7)) v.hit('bo', t, .15, 1, -.32); if ((b % 2 ? DR2 : DR)(s)) v.hit('drum', t, (brk || intro ? .42 : .24) * (s % 4 ? .75 : 1), [1, 1.26, .84, 1.12][(s + b) % 4], -.12); if (s === 0 && (b % 8 === 0 || brk)) v.hit('daluo', t, .42, brk ? [1, 1.12, .9, 1.2][b % 4] : 1, 0); if (brk && b === 31 && s >= 8) v.hit('snare', t, .12 + (s - 8) * .035);
      if (main) { if (s % 4) v.bass(t, r + (s % 4 === 3 ? 12 : 0), .85, .36, 900 + 500 * Math.sin(b * .7)); if (A(s)) v.acid(t, r + 24 + ac[(s + b * 5) % 16], .8, .062, 500 + 2100 * (.5 + .5 * Math.sin((b * 16 + s) * .031)), s % 4 === 0); if (s === 2 || s === 5 || s === 10) C[b % 8].forEach(n => v.stab(t, n, 1.1, .05)); if (s === 0 && B) v.pad(t, C[b % 8], 16, .035, 2400); }
      if (b >= 4 && !brk && !(b >= 16 && b < 20)) { const q = (B ? L2 : L1).get((b % 8) * 16 + s); if (q) v.suona(t, q[0], q[1], .27); } } };
  },
  jiufen: () => { // dusk synthwave with a bowed two-string voice
    const C = chord('E3 B3 E4 G4|C3 G3 E4 B4|G3 D4 G4 B4|D3 A3 F#4 A4|A3 E4 G4 C5|E3 B3 G4 B4|C3 G3 E4 G4|B3 D4 F#4 A4'), R = [40, 36, 43, 38, 45, 40, 36, 47 - 12];
    const L1 = line('B4:6 D5:2 E5:8 | G5:4 E5:4 D5:2 E5:2 B4:4 | D5:6 B4:2 A4:4 G4:4 | A4:12 -:4 | E5:6 G5:2 A5:6 G5:2 | B5:8 G5:4 E5:4 | D5:4 E5:4 G5:4 E5:2 D5:2 | B4:12 -:4'), L2 = line('E5:4 G5:4 B5:6 A5:2 | G5:10 E5:2 D5:4 | B4:4 D5:4 G5:6 A5:2 | F#5:8 E5:4 D5:4 | C6:6 B5:2 A5:8 | G5:4 A5:2 B5:6 E5:4 | G5:3 E5:3 D5:2 E5:8 | D5:4 B4:4 A4:2 B4:6');
    const AR = [0, 2, 3, 1, 2, 3, 0, 2, 3, 1, 3, 2, 0, 3, 2, 1], H = pat('x.-.x.-.x.-.x.--');
    return { bpm: 98, bars: 40, from: 4, rev: .34, step(v, s, b, t) { const c = C[b % 8], dr = b >= 4, brk = b >= 28 && b < 32, B = b >= 20 && b < 28; if (dr && !brk) { if (s === 0 || s === 8 || (s === 10 && b % 2)) v.hit('kick', t, .85, 1, 0, 1); if (s === 4 || s === 12) v.hit('gated', t, .42); v.hit('hat', t, H(s) * .17, 1, .22); if (b % 8 === 7 && s >= 10) v.hit('drum', t, .36, [1.5, 1.5, 1.25, 1.25, 1, .85][s - 10], (s - 12) * .15); if (b % 8 === 0 && s === 0) v.hit('crash', t, .16); }
      if (s % 2 === 0 && b >= 2 && !brk) v.bass(t, R[b % 8] + (s % 8 === 6 ? 12 : 0), 1.7, .34, 760); if (s === 0) v.pad(t, c, 16, .055, brk ? 900 : 1500); if (b >= 1) v.arp(t, c[AR[s]] + 12, 1.1, brk ? .05 : .034, .35 * Math.sin(s * .8)); if (s === 0 && b % 2 === 0) v.pluck(t, c[3] + 12, .1, -.4); if (brk && s % 8 === 0) v.pluck(t, c[s ? 2 : 3] + 12, .16, .3);
      if (b >= 4 && !brk) { const q = (B ? L2 : L1).get((b % 8) * 16 + s); if (q) v.erhu(t, q[0], q[1], .2); } else if (brk) { const q = L1.get((b % 8) * 16 + s); if (q) v.ep(t, q[0], q[1], .12); } } };
  },
  taroko: () => { // coast-road anthem
    const C = chord('D4 F#4 A4 D5|C#4 E4 A4 C#5|D4 F#4 B4 D5|D4 G4 B4 D5|D4 F#4 A4 E5|C#4 E4 A4 B4|D4 G4 B4 F#5|D4 E4 A4 D5'), R = [38, 45 - 12, 47 - 12, 43 - 12, 38, 33, 31, 33];
    const L1 = line('A4:2 D5:2 E5:2 F#5:6 E5:2 D5:2 | E5:8 A4:4 B4:4 | D5:2 E5:2 F#5:4 A5:6 F#5:2 | E5:4 D5:4 B4:8 | A5:4 B5:2 A5:2 F#5:4 D5:4 | E5:6 F#5:2 E5:4 A4:4 | B4:2 D5:2 E5:4 F#5:4 E5:4 | D5:10 -:6'), L2 = line('D6:6 B5:2 A5:8 | B5:2 A5:2 F#5:4 E5:8 | F#5:4 A5:4 B5:4 D6:4 | B5:6 A5:2 F#5:8 | D6:4 E6:2 D6:2 B5:4 A5:4 | F#5:4 A5:4 E5:8 | D5:2 E5:2 F#5:2 A5:2 B5:4 A5:4 | A5:12 -:4');
    const T = pat('x..x..x.x..x.xx.'), T2 = pat('x.xx..x.x.xx.xxx'), H = pat('-.x.-.x.-.x.-.x.'), P = [0, 1, 2, 3, 2, 1, 3, 2, 0, 1, 2, 3, 1, 2, 3, 1];
    return { bpm: 130, bars: 48, from: 0, rev: .26, step(v, s, b, t) { const c = C[b % 8], intro = b < 4, brk = b >= 28 && b < 32, main = !intro && !brk, B = b >= 20 && b < 28 || b >= 40;
      if ((b % 2 ? T2 : T)(s)) v.hit('drum', t, (main ? .3 : .5) * (s % 8 ? .72 : 1), [.8, 1, 1.2, .9][(s * 3 + b) % 4], ((s * 7) % 5 - 2) * .14); if (s % 4 === 2 && !main) v.hit('block', t, .13, 1, .4); if (main) { if (s % 4 === 0) v.hit('kick', t, .88, 1, 0, 1); if (s % 8 === 4) { v.hit('snare', t, .36); v.hit('clap', t, .22); } v.hit(H(s) === 1 ? 'ohat' : 'hat', t, H(s) * .14, 1, .2); if (s % 2) v.hit('shaker', t, .09, 1, -.3); } if (s === 0 && b % 8 === 0 && b) v.hit('crash', t, .24); if (b % 8 === 7 && s > 7 && main) v.hit('drum', t, .36, .8 + (15 - s) * .07, 0); if (b === 31 && s % 2 === 0) v.hit('snare', t, .1 + s * .02);
      if (main) v.bass(t, R[b % 8] + (s % 4 === 2 ? 12 : 0), .85, s % 4 ? .3 : .16, 1050); if (s === 0) v.pad(t, c, 16, main ? .05 : .062, B ? 2600 : 1700); if (b > 1) v.pluck(t, c[P[s]] + 12, main ? .085 : .12, .45 * Math.sin(s * .9 + b)); if (B && (s === 0 || s === 6 || s === 12)) c.forEach(n => v.stab(t, n, 2.2, .04));
      if (b >= 4 && !brk) { const q = (B ? L2 : L1).get((b % 8) * 16 + s); if (q) v.flute(t, q[0], q[1], .24); } else if (brk) { const q = L1.get((b % 8) * 16 + s); if (q) v.flute(t, q[0], q[1], .15); } } };
  },
  penghu: () => { // syncopated island groove, alternating flute and plucked answers
    const C=chord('G3 B3 D4 A4|A3 C4 E4 G4|F#3 A3 D4 E4|G3 B3 E4 D5');
    const L=line('-:2 B4:3 D5:1 A5:4 G5:3 E5:3 | -:3 C5:2 E5:3 G5:2 E5:2 A4:4 | F#5:3 E5:3 A4:2 D5:5 -:3 | B4:2 D5:2 E5:3 G5:2 B5:3 -:4');
    return { bpm:124, bars:32, from:0, rev:.24, step(v,s,b,t) {
      const i=b%4,c=C[i],breakdown=b>=20&&b<24;
      if(!breakdown && [0,6,8,11].includes(s)) v.hit('kick',t,.76,1,0,1);
      if(s%8===4) v.hit('clap',t,.29);
      if(s%2) v.hit('shaker',t,s%4===3?.14:.07,1,.32);
      if([3,10,14].includes(s)) v.hit('block',t,.12,s===10?.84:1.18,-.32);
      if([0,6,11].includes(s)) v.bass(t,[31,33,38,40][i]+(s===6?12:0),3,.29,960);
      if(s%4===2) c.forEach(n=>v.ep(t,n,1.5,.072));
      if([0,3,7,10,12].includes(s)) v.pluck(t,c[(s+b)%4]+12,.14,.34*Math.cos(s));
      if(!s && b>=8) v.pad(t,c,16,.042,1900);
      const note=L.get(i*16+s);
      if(note && b%8>=4) v.flute(t,note[0],note[1],.18);
    }};
  },
  win: () => { // podium fanfare, then a light groove under the results
    const F = { 0: ['C5 E5 G5', 3], 3: ['C5 E5 G5', 1], 4: ['D5 G5 B5', 4], 8: ['E5 G5 C6', 4], 12: ['F5 A5 D6', 4], 16: ['G5 C6 E6', 12], 32: ['F5 A5 C6', 3], 35: ['F5 A5 C6', 1], 36: ['G5 B5 D6', 4], 40: ['A5 C6 E6', 4], 44: ['B5 D6 G6', 4], 48: ['C6 E6 G6', 16] }; const C = chord('C4 E4 G4 D5|A3 C4 E4 G4|F3 A3 C4 E4|G3 B3 D4 A4'), R = [36, 45, 41, 43];
    const L = line('E5:3 G5:3 A5:6 G5:4 | E5:3 D5:3 C5:6 D5:4 | A4:2 C5:2 D5:4 E5:4 G5:4 | D5:12 -:4 | E5:3 G5:3 C6:6 A5:4 | G5:3 E5:3 D5:2 E5:8 | F5:4 E5:4 D5:4 C5:4 | D5:6 E5:2 D5:8'); const E = pat('x..x..x...x..x..');
    return { bpm: 112, bars: 20, from: 4, rev: .28, step(v, s, b, t) { if (b < 4) { const q = F[b * 16 + s]; if (q) { q[0].split(' ').forEach(n => v.brass(t, midi(n), q[1], .09)); v.brass(t, midi(q[0].split(' ')[0]) - 24, q[1], .12); if (q[1] > 1) v.hit('drum', t, .5, .8); } if (s === 0 && b % 2 === 0) { v.hit('crash', t, .3); v.hit('daluo', t, .4); } if (b % 2 && s >= 8) v.hit('snare', t, .1 + (s - 8) * .025); return; }
      const c = C[b % 4]; if (s === 0 || s === 8 || s === 11) v.hit('kick', t, .7, 1, 0, 1); if (s === 4 || s === 12) v.hit('clap', t, .3); v.hit('hat', t, s % 2 ? .05 : .11, 1, .2); if (E(s)) c.forEach(n => v.ep(t, n + 12, 2, .06)); if (s === 0) v.pad(t, c, 16, .04, 1600); if (s % 4 === 0 || s === 11) v.bass(t, R[b % 4], 2, .32, 900); v.pluck(t, c[(s * 3) % 4] + 12, .05, .4); const q = L.get(((b - 4) % 8) * 16 + s); if (q) v.sax(t, q[0], q[1], .13); } };
  },
};

// ------------------------------------------------ instruments
function source(c, oscillator = false) {
  const s = oscillator ? c.createOscillator() : c.createBufferSource();
  s.onended = () => s.disconnect();
  return s;
}

class Band {
  constructor(A, song, t0) {
    const c = this.c = A.ctx; this.A = A; this.S = song; this.spb = 60 / song.bpm / 4; this.t = t0; this.i = 0; this.live = true;
    this.out = c.createGain(); this.out.gain.value = 1; this.out.connect(A.musicIn); this.dry = c.createGain(); this.dry.connect(this.out); this.pump = c.createGain(); this.pump.connect(this.out);
    this.rev = c.createGain(); this.rev.gain.value = song.rev; this.rev.connect(A.hall); this.wet = c.createGain(); this.wet.connect(this.out); this.hallTap = A.hall; A.hall.connect(this.wet); // hall is shared; taps close with the song
    const d1 = c.createDelay(1.5), d2 = c.createDelay(1.5), fb = c.createGain(), dl = c.createGain(), p1 = c.createStereoPanner(), p2 = c.createStereoPanner(), lp = c.createBiquadFilter(); lp.frequency.value = 3200; d1.delayTime.value = d2.delayTime.value = this.spb * 3; fb.gain.value = .34; dl.gain.value = .5; p1.pan.value = -.6; p2.pan.value = .6; this.echo = c.createGain(); this.echo.gain.value = .3; this.echo.connect(lp).connect(d1); d1.connect(p1).connect(dl); d1.connect(d2); d2.connect(p2).connect(dl); d2.connect(fb).connect(d1); this.feedback = fb; this.delayOut = dl; dl.connect(this.out);
    if (A.reduced) this.dropEffects();
    this.voice = {}; this.last = {};
  }
  dropEffects() {
    if (!this.hallTap) return;
    this.hallTap.disconnect(this.wet); this.hallTap = null;
    this.rev.disconnect(); this.echo.disconnect(); this.feedback.disconnect(); this.delayOut.disconnect();
  }
  dispose() { this.live = false; this.dropEffects(); this.out.disconnect(); }
  // schedule every sixteenth that starts before `until`
  run(until) {
    const S = this.S, n = this.c.currentTime; if (this.t < n - .02) { const k = Math.ceil((n + .03 - this.t) / this.spb); this.t += k * this.spb; for (let q = 0; q < k; q++) this.adv(); } // tab slept: rejoin in tempo
    while (this.t < until) { const s = this.i % 16, b = this.i >> 4; S.step(this, s, b, this.t + (s % 2 ? (S.swing || 0) * this.spb : 0)); this.adv(); this.t += this.spb; }
  }
  adv() { if (++this.i >= this.S.bars * 16) this.i = (this.S.from || 0) * 16; }
  g(t, a, d, v, s, r, dest) { // attack, hold, value, sustain ratio, release
    const g = this.c.createGain(), p = g.gain; p.setValueAtTime(0, t); p.linearRampToValueAtTime(v, t + a); p.setTargetAtTime(v * s, t + a, Math.max(.02, d * .3)); p.setTargetAtTime(0, t + d, r / 3); if (dest) g.connect(dest); return g;
  }
  o(type, f, t, end, dest, det = 0) { const o = source(this.c, true); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(dest); o.start(t); o.stop(end); return o; }
  send(n, e = 0, r = 1) { if (!this.hallTap) return; if (e) { const g = this.c.createGain(); g.gain.value = e; n.connect(g).connect(this.echo); } if (r) { const g = this.c.createGain(); g.gain.value = r; n.connect(g).connect(this.rev); } }
  hit(name, t, v, rate = 1, pan = 0, pump = 0) {
    if (v <= 0) return; const b = this.A.buf(name), s = source(this.c); s.buffer = b; s.playbackRate.value = rate; const g = this.c.createGain(); g.gain.value = v; s.connect(g); if (pan) { const p = this.c.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(this.dry); } else g.connect(this.dry); if (name === 'luo' || name === 'daluo' || name === 'drum' || name === 'snare' || name === 'clap' || name === 'gated') this.send(g, 0, name === 'gated' ? 1.2 : .7); s.start(t);
    if (pump) { const p = this.pump.gain; p.setValueAtTime(.42, t); p.linearRampToValueAtTime(1, t + this.spb * 3.4); }
  }
  bass(t, m, d, v, cut) { v *= .68; const D = d * this.spb, e = t + D + .1, g = this.g(t, .004, D, v, .7, .06, this.dry), f = this.c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 3; f.frequency.setValueAtTime(cut * 1.6, t); f.frequency.setTargetAtTime(cut * .35, t, .07); f.connect(g); this.o('sawtooth', HZ(m), t, e, f); this.o('square', HZ(m), t, e, f, -7); const sg = this.g(t, .004, D, v * .8, .8, .05, this.dry); this.o('sine', HZ(m), t, e, sg); }
  pad(t, ns, d, v, cut) { const D = d * this.spb, e = t + D + .5, g = this.g(t, .12, D, v, .85, .4, this.pump), f = this.c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(cut * .55, t); f.frequency.linearRampToValueAtTime(cut, t + D * .6); f.Q.value = .8; f.connect(g); this.send(g, 0, 1); for (const m of ns) { this.o('sawtooth', HZ(m), t, e, f, -9); this.o('sawtooth', HZ(m), t, e, f, 8); } }
  ep(t, m, d, v) { const D = d * this.spb, e = t + D + .5, f = HZ(m), g = this.g(t, .003, D, v, .35, .3, this.pump), c = this.o('sine', f, t, e, g), mg = this.c.createGain(); mg.gain.setValueAtTime(f * 1.9, t); mg.gain.setTargetAtTime(f * .25, t, .14); mg.connect(c.frequency); this.o('sine', f, t, e, mg); const h = this.g(t, .001, .05, v * .22, .1, .06, this.pump); this.o('sine', f * 7.02, t, t + .3, h); this.send(g, .25, .7); }
  pluck(t, m, v, pan = 0) { const s = source(this.c); s.buffer = this.A.buf('pluck'); s.playbackRate.value = HZ(m) / 220; const g = this.c.createGain(); g.gain.value = v * 1.6; const p = this.c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); s.connect(g).connect(p).connect(this.pump); this.send(g, .5, .5); s.start(t); }
  arp(t, m, d, v, pan) { const D = d * this.spb, e = t + D + .15, g = this.g(t, .003, D * .5, v, .4, .1, null), f = this.c.createBiquadFilter(), p = this.c.createStereoPanner(); p.pan.value = pan; f.type = 'lowpass'; f.Q.value = 5; f.frequency.setValueAtTime(3400, t); f.frequency.setTargetAtTime(700, t, .06); f.connect(g); g.connect(p).connect(this.pump); this.send(g, .7, .4); this.o('sawtooth', HZ(m), t, e, f); this.o('square', HZ(m), t, e, f, 6); }
  stab(t, m, d, v) { const D = d * this.spb, e = t + D + .2, g = this.g(t, .004, D, v, .5, .12, this.pump), f = this.c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1.5; f.frequency.setValueAtTime(4600, t); f.frequency.setTargetAtTime(1100, t, .08); f.connect(g); for (const q of [-14, 0, 13]) this.o('sawtooth', HZ(m), t, e, f, q); this.send(g, .35, .6); }
  acid(t, m, d, v, cut, acc) { const D = d * this.spb, e = t + D + .08, g = this.g(t, .003, D, acc ? v * 1.4 : v, .6, .05, this.dry), f = this.c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 13; f.frequency.setValueAtTime(cut * (acc ? 2.4 : 1.7), t); f.frequency.setTargetAtTime(cut * .5, t, .055); f.connect(g); this.o('sawtooth', HZ(m), t, e, f); this.send(g, .25, 0); }
  // --- expressive leads share a fixed body filter per voice
  body(k, peaks, lp, drive = 0, e = .35, r = .9) { return this.voice[k] ??= (() => { const c = this.c, i = c.createGain(); let n = i; if (drive) { const w = c.createWaveShaper(), a = new Float32Array(513); for (let q = 0; q < 513; q++) a[q] = Math.tanh((q / 256 - 1) * drive) / Math.tanh(drive); w.curve = a; n = n.connect(w); } for (const [f, q, g] of peaks) { const b = c.createBiquadFilter(); b.type = 'peaking'; b.frequency.value = f; b.Q.value = q; b.gain.value = g; n = n.connect(b); } const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = lp; n = n.connect(l); n.connect(this.dry); this.send(n, e, r); return i; })(); }
  vib(t, e, rate, cents, delay, os) { const l = source(this.c, true), g = this.c.createGain(); l.frequency.value = rate; g.gain.setValueAtTime(0, t); g.gain.setValueAtTime(0, t + delay); g.gain.linearRampToValueAtTime(cents, t + delay + .16); l.connect(g); for (const o of os) g.connect(o.detune); l.start(t); l.stop(e); }
  suona(t, m, d, v) { const D = d * this.spb * .94, e = t + D + .12, b = this.body('su', [[900, 1.4, 7], [1950, 2.2, 9], [3300, 2.4, 8], [220, .8, -10]], 7200, 0, .3, .7), g = this.g(t, .012, D, v * .42, .82, .05, b), f = HZ(m); const a = this.o('sawtooth', f, t, e, g), pg = this.c.createGain(); pg.gain.value = .5; pg.connect(g); const c = this.o('square', f, t, e, pg, 4); for (const o of [a, c]) { o.frequency.setValueAtTime(f * (d > 2 ? .94 : .975), t); o.frequency.exponentialRampToValueAtTime(f * 1.004, t + (d > 2 ? .07 : .03)); o.frequency.setTargetAtTime(f, t + .08, .02); if (d >= 6) { o.frequency.setValueAtTime(f, t + D * .82); o.frequency.exponentialRampToValueAtTime(f * .965, t + D); } } if (d > 2) this.vib(t, e, 6.4, 30, .1, [a, c]); if (d >= 4) { const n = this.g(t - .0, .004, .045, v * .3, .6, .02, b); this.o('sawtooth', HZ(m + (m % 12 === 0 || m % 12 === 5 ? 2 : 3)), t, t + .09, n); } }
  erhu(t, m, d, v) { const D = d * this.spb, e = t + D + .3, b = this.body('er', [[470, 2, 6], [1180, 2.6, 7], [2500, 2.4, 5], [160, .7, -8]], 4800, 0, .4, 1.2), f = HZ(m), pr = this.last.er; const g = this.g(t, d > 4 ? .1 : .05, D, v * .55, .9, .14, b); const o = this.o('sawtooth', f, t, e, g), tr = this.c.createGain(); tr.gain.value = .5; tr.connect(g); const o2 = this.o('triangle', f, t, e, tr); const from = pr && Math.abs(pr[0] - m) < 8 && t - pr[1] < .08 ? HZ(pr[0]) : f * .955; for (const q of [o, o2]) { q.frequency.setValueAtTime(from, t); q.frequency.exponentialRampToValueAtTime(f, t + .085); } this.vib(t, e, 5.6, 26, d > 4 ? .2 : .1, [o, o2]); const bn = this.noise(t, e, 2600, 1.2, this.g(t, .03, D, v * .05, .7, .1, b)); this.last.er = [m, t + D]; return bn; }
  flute(t, m, d, v) { const D = d * this.spb * .97, e = t + D + .2, f = HZ(m), b = this.body('fl', [[1100, 1, 3], [3000, 1.2, 3]], 7000, 0, .45, 1.2), g = this.g(t, .035, D, v, .84, .09, b); const a = this.o('sine', f, t, e, g), g2 = this.c.createGain(); g2.gain.value = .3; g2.connect(g); const c = this.o('triangle', f * 2, t, e, g2), g3 = this.c.createGain(); g3.gain.value = .16; g3.connect(g); const h = this.o('sawtooth', f, t, e, g3); for (const o of [a, c, h]) { const k = o === c ? 2 : 1; o.frequency.setValueAtTime(f * k * .97, t); o.frequency.exponentialRampToValueAtTime(f * k, t + .05); if (d >= 8) { o.frequency.setValueAtTime(f * k, t + D * .85); o.frequency.exponentialRampToValueAtTime(f * k * .972, t + D); } } if (d > 2) this.vib(t, e, 5.1, 22, .14, [a, c, h]); this.noise(t, e, f * 2.1, 3, this.g(t, .012, D, v * .42, .3, .06, b)); }
  sax(t, m, d, v) { const D = d * this.spb * .92, e = t + D + .2, f = HZ(m), b = this.body('sx', [[620, 1.6, 6], [1450, 2, 6], [2800, 2, 3]], 3900, 2, .4, .8), g = this.g(t, .03, D, v * .7, .8, .09, b); const o = this.o('sawtooth', f, t, e, g), o2 = this.o('sawtooth', f, t, e, g, 9); for (const q of [o, o2]) { q.frequency.setValueAtTime(f * .97, t); q.frequency.exponentialRampToValueAtTime(f, t + .06); } if (d > 3) this.vib(t, e, 5, 16, .2, [o, o2]); }
  brass(t, m, d, v) { const D = d * this.spb * .9, e = t + D + .3, g = this.g(t, .03, D, v, .75, .16, this.dry), f = this.c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(3600, t + .07); f.frequency.setTargetAtTime(1900, t + .08, .2); f.connect(g); for (const q of [-8, 7]) this.o('sawtooth', HZ(m), t, e, f, q); this.send(g, .15, 1); }
  noise(t, e, f, q, dest) { const s = source(this.c); s.buffer = this.A.buf('noise'); s.loop = true; const b = this.c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; s.connect(b).connect(dest); s.start(t, (t * 7.3) % 2); s.stop(e); return s; }
}

// ------------------------------------------------ engine voice
class Motor {
  constructor(A, kind) {
    const c = A.ctx; this.A = A; this.E = ENG[kind]; this.kind = kind; this.src = []; const E = this.E; this.out = c.createGain(); this.out.gain.value = 0; this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 2000; this.lp.Q.value = .6; this.mix = c.createGain(); this.mix.connect(this.lp).connect(this.out); this.out.connect(A.engBus);
    this.lay = []; const t = c.currentTime + .02; for (const load of [1, 0]) E.refs.forEach((r, i) => { const b = A.engBuf(kind, i, load), s = source(c), g = c.createGain(); s.buffer = b.buffer; s.loop = true; g.gain.value = 0; s.connect(g).connect(this.mix); s.start(t, (i * .137) % b.buffer.duration); this.src.push(s); this.lay.push({ s, g, load, i, rpm: b.rpm }); });
    const N = (f, q, type = 'bandpass') => { const s = source(c), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = A.buf('pink'); s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(this.out); s.start(t, Math.random() * 3); this.src.push(s); return { b, g }; };
    this.intake = N(900, 1.4); this.jet = N(1400, .6); this.wh = c.createGain(); this.wh.gain.value = 0; this.wh.connect(this.out); this.w1 = source(c, true); this.w2 = source(c, true); this.w2.type = 'triangle'; const wg = c.createGain(); wg.gain.value = .35; this.w1.connect(this.wh); this.w2.connect(wg).connect(this.wh); this.w1.start(t); this.w2.start(t); this.src.push(this.w1, this.w2);
    this.boost = 0; this.spool = 0; this.thr = 0; this.gear = null; this.dip = 0; this.tl = c.currentTime; this.popT = 0; this.popN = 0;
  }
  set(s) {
    const A = this.A, c = A.ctx, n = c.currentTime, dt = clamp(n - this.tl, 0, .1); this.tl = n; const E = this.E, r = clamp(s.rpm), th = clamp(s.throttle ?? 0), S = (p, v, k = .025) => p.setTargetAtTime(v, n, k); const truck = this.kind === 'truck';
    this.boost += (clamp(+s.nitro) - this.boost) * (1 - Math.exp(-dt / (s.nitro ? .08 : .18)));
    const nit = this.boost;
    if (this.gear !== null && s.gear !== undefined && s.gear !== this.gear && s.gear > 0 && this.gear > 0) { this.dip = 1; if (s.gear > this.gear && r > .5) this.pops(2 + Math.random() * 2, n + .03); } if (s.gear !== undefined) this.gear = s.gear; this.dip = Math.max(0, this.dip - dt * 9);
    if (th < .15 && this.thr > .6) { if (this.spool > .45) A.blow(.5 * this.spool, truck); if (r > .5) this.pops(4 + r * 8, n + .05); } if (dt > 0 || th > this.thr) this.thr += (th - this.thr) * (th > this.thr ? 1 - Math.exp(-dt * 22) : 1 - Math.exp(-dt * 12)); const lo = this.thr;
    this.spool += ((lo > .4 ? clamp(r * 1.25) * lo : .06) - this.spool) * (1 - Math.exp(-dt * (lo > .4 ? 2.4 : 5)));
    const rpm = E.idle + (E.red - E.idle) * r * (1 + (r > .985 && lo > .7 ? -.022 * (Math.sin(n * 95) > 0) : 0)), R = E.refs; let k = 0; while (k < R.length - 2 && rpm > R[k + 1]) k++; const x = clamp((rpm - R[k]) / (R[k + 1] - R[k])), wob = 1 + .004 * Math.sin(n * 8.3) + .003 * Math.sin(n * 21.7) + (1 - r) * .006 * Math.sin(n * 3.1); const on = Math.sqrt(lo), off = Math.sqrt(1 - lo);
    for (const l of this.lay) { const w = l.i === k ? Math.cos(x * Math.PI / 2) : l.i === k + 1 ? Math.sin(x * Math.PI / 2) : 0; S(l.g.gain, w * (l.load ? on : off * .8)); if (w > 0 || !l.t) { l.t = 1; S(l.s.playbackRate, clamp(rpm / l.rpm * wob, .3, 3.2), .02); } }
    const loud = (.3 + .28 * r + .34 * lo + .12 * nit) * (1 - this.dip * .72); S(this.out.gain, loud * (truck ? .72 : .8), .02); S(this.lp.frequency, (truck ? 1500 : 1100) + (900 + 7800 * lo) * (.35 + .65 * r) + nit * 2500, .04);
    const fire = rpm / 120 * E.cyl; S(this.intake.b.frequency, clamp(fire * 2.6, 300, 2600)); S(this.intake.g.gain, (truck ? .10 : .16) * lo * (.3 + r)); S(this.jet.g.gain, nit * .5, .08); S(this.jet.b.frequency, 900 + 1900 * nit, .25);
    const wf = (truck ? 3600 : 4300) + (truck ? 2600 : 5600) * this.spool; S(this.w1.frequency, wf, .05); S(this.w2.frequency, wf * 1.507, .05); S(this.wh.gain, (truck ? .008 : .016) * Math.pow(this.spool, 2) * (.35 + .65 * lo), .05);
  }
  pops(n, t) { const now = this.A.ctx.currentTime; if (now < this.popT) return; this.popT = now + .16; for (let i = 0; i < Math.min(12, n); i++) { t += .018 + Math.random() * .075; this.A.shot('pop', this.A.engBus, { t, gain: (this.kind === 'truck' ? .2 : .34) * (.35 + Math.random() * .65), rate: .7 + Math.random() * .8, pan: Math.random() * .3 - .15 }); } }
  stop() { const n = this.A.ctx.currentTime; this.out.gain.cancelScheduledValues(n); this.out.gain.setTargetAtTime(0, n, .08); for (const s of this.src) s.stop(n + .6); this.src[0].onended = () => { this.src[0].disconnect(); this.out.disconnect(); }; }
}

// ------------------------------------------------ public class
export class Audio {
  constructor() { this.ctx = null; this.vol = { master: .85, music: .7, sfx: .9 }; this.want = { music: null, amb: null, eng: null, paused: false }; this.B = {}; this.EB = {}; this.lastT = {}; this.warned = 0; }
  get ready() { return !!this.ctx && this.ctx.state === 'running'; }

  // Call from a user gesture (any number of times). A context may be passed in for offline rendering.
  unlock(given) {
    if (this.ctx) {
      if (!this.offline && !document.hidden && !this.ready) this.resume(true);
      return;
    }
    this.mobile = !!globalThis.matchMedia?.('(pointer: coarse)').matches;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; let c = given?.createGain ? given : null;
    if (!c && AC) {
      const latencyHint = this.mobile ? 'balanced' : 'interactive';
      try { c = new AC({ latencyHint, sampleRate: 44100 }); }
      catch (e) {
        if (e.name === 'NotSupportedError') c = new AC({ latencyHint });
        else if (e instanceof TypeError) c = new AC();
        else throw e;
      }
    }
    if (!c) return;
    this.ctx = c; this.offline = !!c.startRendering;
    const G = (v, d) => { const g = c.createGain(); g.gain.value = v; if (d) g.connect(d); return g; }; const cp = (th, r, a, rel, k) => { const q = c.createDynamicsCompressor(); q.threshold.value = th; q.ratio.value = r; q.attack.value = a; q.release.value = rel; q.knee.value = k; return q; };
    // master -> glue compressor -> limiter -> gentle ceiling
    const clip = c.createWaveShaper(), cu = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 1; const a = Math.abs(x); cu[i] = Math.sign(x) * (a < .7 ? a : .7 + .27 * Math.tanh((a - .7) / .27)); } clip.curve = cu; this.output = G(1, c.destination); clip.connect(this.output); const pre = G(.82, clip), lim = cp(-5, 20, .002, .12, 2); lim.connect(pre); const glue = cp(-15, 2.4, .012, .22, 14); glue.connect(lim); const sub = c.createBiquadFilter(); sub.type = 'highpass'; sub.frequency.value = 28; sub.connect(glue); this.master = G(this.vol.master, sub);
    this.musicVol = G(this.vol.music, this.master); this.duckG = G(1, this.musicVol); this.musicLP = c.createBiquadFilter(); this.musicLP.type = 'lowpass'; this.openHz = Math.min(20000, c.sampleRate * .45); this.musicLP.frequency.value = this.want.paused ? 620 : this.openHz; this.musicLP.connect(this.duckG); const shelf = (type, f, g) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.gain.value = g; return b; }; const hs = shelf('highshelf', 2400, 5), ls = shelf('lowshelf', 130, -4.5); ls.connect(hs).connect(this.musicLP); this.musicIn = G(this.want.paused ? .36 : .62, ls);
    this.sfxVol = G(this.vol.sfx, this.master); this.ui = G(1, this.sfxVol); this.bass = shelf('lowshelf', 220, 0); this.bass.connect(this.sfxVol); this.world = G(this.want.paused ? 0 : 1, this.bass); this.engBus = G(.62, this.world); this.tyre = G(1, this.world); this.amb = G(0, this.world); this.hits = c.createWaveShaper();
    // Leave quiet effects linear, soften coincident transients before the tunnel send.
    const curve = new Float32Array(1025);
    for (let i = 0; i < curve.length; i++) {
      const x = i / 512 - 1, a = Math.abs(x);
      curve[i] = Math.sign(x) * (a < .4 ? a : .4 + .2 * Math.tanh((a - .4) / .2));
    }
    this.hits.curve = curve; this.hits.connect(this.world);
    this.hall = c.createConvolver(); this.hall.buffer = impulse(c, this.mobile ? .38 : 1.6, this.mobile ? 10 : 2.6, .75, false, 31, this.mobile ? 1 : 2);
    if (this.mobile) { this.hall.channelCount = 1; this.hall.channelCountMode = 'explicit'; }
    this.tunSend = G(0); this.tun = c.createConvolver(); this.tun.buffer = impulse(c, this.mobile ? 1 : 2.8, this.mobile ? 5 : 1.9, .5, true, 57); const tl = c.createBiquadFilter(); tl.type = 'lowpass'; tl.frequency.value = 3800; this.tunSend.connect(this.tun); this.tunLP = tl; tl.connect(this.world);
    if (!this.offline) {
      this.meter = c.createAnalyser(); this.meter.fftSize = 512; this.output.connect(this.meter);
      this.samples = this.meter.getFloatTimeDomainData ? new Float32Array(512) : new Uint8Array(512);
      this.watchAt = this.retryAt = this.failures = 0;
      this.waitGesture = false; this.started = this.ready;
      this.onError = () => { this.fault = 'error'; };
      c.addEventListener('error', this.onError);
      this.visibility = () => {
        this.syncOutput();
        this.rateWindow = null;
        this.stall = this.silent = this.clock = null;
        if (document.hidden) c.suspend?.()?.catch?.(e => console.warn('audio.suspend', e));
        else if (!this.ready) this.resume();
      };
      document.addEventListener('visibilitychange', this.visibility);
      this.visibility();
      this.timer = setInterval(() => this.tick(), 50);
      const Q = ['noise', 'pink', 'kick', 'snare', 'hat', 'ohat', 'clap', 'luo', 'daluo', 'bo', 'drum', 'pluck', 'crash', 'shaker', 'gated', 'pop', 'squeal', 'crunch', 'elise']; const warm = () => { const k = Q.shift(); if (k) { this.buf(k); this.warmTimer = setTimeout(warm, 25); } }; this.warmTimer = setTimeout(warm, 60); }
    if (this.want.music) this.music(this.want.music);
    if (this.want.amb) this.ambience(this.want.amb);
    if (this.want.eng) {
      this.engineStart(this.want.eng);
      if (this.lastEngine) this.engine(this.lastEngine);
      this.rivals(this.lastRivals); this.garbage(this.lastGarbage);
    }
  }
  buf(name) { return this.B[name] ??= (() => { const sr = this.ctx.sampleRate, d = SHOT[name](sr), b = this.ctx.createBuffer(1, d.length, sr); b.copyToChannel(d, 0); return b; })(); }
  engBuf(kind, i, load) { const k = kind + i + load; return this.EB[k] ??= (() => { const sr = this.ctx.sampleRate, E = ENG[kind], q = engineLoop(E, E.refs[i], load, sr, 40 + i * 2 + load); const b = this.ctx.createBuffer(1, q.data.length, sr); b.copyToChannel(q.data, 0); return { buffer: b, rpm: q.rpm }; })(); }
  syncOutput() {
    this.output.gain.value = document.hidden || (this.reduced && this.want.paused) ? 0 : 1;
  }
  log(reason, attempt, rate) {
    const { state, currentTime } = this.ctx, entry = { time: Date.now(), reason, state, currentTime, attempt, rate };
    console.info('rush.audiolog', entry);
    try {
      const key = 'rush.audiolog', entries = JSON.parse(localStorage.getItem(key) || '[]');
      localStorage.setItem(key, JSON.stringify([...entries.slice(-9), entry]));
    } catch (e) { console.warn('audio.log', e); }
  }
  resume(gesture = false) {
    const c = this.ctx, now = performance.now();
    if (document.hidden || c.state === 'closed' || (this.waitGesture && !gesture)) return;
    if (now < this.retryAt && !(gesture && this.waitGesture)) return;
    this.retryAt = now + 1000;
    // A policy-blocked resume can stay pending forever on a fresh context.
    this.waitGesture = !this.started || this.waitGesture;
    this.log('resume', ++this.failures);
    const failed = e => {
      if (c !== this.ctx || this.ready) return;
      this.waitGesture = e.name === 'NotAllowedError';
      this.log(e.name || 'resume failed', this.failures);
    };
    try {
      c.resume()?.then(() => {
        if (this.ctx === c && this.ready) { this.started = true; this.waitGesture = false; this.failures = 0; }
      }, failed);
    } catch (e) { failed(e); }
  }
  rebuild(reason, rate) {
    const now = performance.now();
    if (document.hidden || now < (this.nextBuild || 0) || this.rebuilds >= 6) return;
    this.nextBuild = now + 4000;
    this.rebuilds = (this.rebuilds || 0) + 1;
    this.log(reason, this.rebuilds, rate);
    this.dispose();
    this.unlock();
  }
  checkRate(now, time) {
    const w = this.rateWindow;
    // Discard startup, resume and delayed main-thread samples. Only compare continuous playback.
    if (!w || now - w.last > 650) {
      this.rateWindow = { last: now, from: now + 750 };
      return;
    }
    w.last = now;
    if (now < w.from) return;
    if (w.audio == null) { w.from = now; w.audio = time; return; }
    if (now - w.from < (this.reduced ? 1500 : 2000)) return;
    const rate = (time - w.audio) * 1000 / (now - w.from);
    w.from = now; w.audio = time;
    if (rate >= (this.reduced ? .9 : .8) || rate <= 0) return;
    if (this.reduced) return this.rebuild('clock slow after reduction', rate);
    this.log('clock slow: reduce effects', 1, rate);
    this.reduced = true;
    this.syncOutput();
    this.band?.dropEffects(); this.fading?.forEach(b => b.dropEffects());
    this.endTail(Infinity);
    this.rivals(this.lastRivals);
    this.rateWindow = { last: now, from: now + 250 };
  }
  watch(now) {
    const c = this.ctx;
    this.watchAt = now + 250;
    if (this.fault || c.state === 'closed') return this.rebuild(this.fault || 'closed');
    if (!this.ready) {
      this.rateWindow = this.silent = this.stall = null;
      if (!this.waitGesture && this.failures >= 3 && now >= this.retryAt) return this.rebuild('resume failed');
      return this.resume();
    }
    this.started = true; this.waitGesture = false; this.failures = 0;
    if (this.rateWindow && now - this.rateWindow.last > 650) this.stall = this.clock = null;
    if (this.clock === c.currentTime) {
      this.stall ??= now;
      if (now - this.stall >= 1500) return this.rebuild('clock stalled');
    } else { this.clock = c.currentTime; this.stall = null; }
    this.checkRate(now, c.currentTime);
    if (c !== this.ctx) return;
    const a = this.samples;
    if (this.band && !this.want.paused && this.vol.master && this.vol.music) {
      if (a instanceof Float32Array) this.meter.getFloatTimeDomainData(a);
      else this.meter.getByteTimeDomainData(a);
      const zero = a instanceof Float32Array ? 0 : 128;
      if (!a.some(x => Number.isFinite(x) && x !== zero)) {
        this.silent ??= now;
        if (now - this.silent >= 3000) this.rebuild('silent');
        return;
      }
    }
    this.silent = null;
  }
  tick() {
    const c = this.ctx;
    if (!c || (!this.offline && document.hidden)) return;
    if (!this.offline && performance.now() >= this.watchAt) this.watch(performance.now());
    if (c !== this.ctx || !this.ready) return;
    this.endTail(c.currentTime);
    if (this.fading?.size) for (const b of this.fading) if (c.currentTime >= b.until) { b.dispose(); this.fading.delete(b); }
    this.band?.run(c.currentTime + .28);
  }

  volumes(v = {}) { for (const k of ['master', 'music', 'sfx']) if (v[k] !== undefined && isFinite(v[k])) this.vol[k] = clamp(+v[k]); if (!this.ctx) return; const n = this.ctx.currentTime; this.master.gain.setTargetAtTime(this.vol.master, n, .03); this.musicVol.gain.setTargetAtTime(this.vol.music, n, .03); this.sfxVol.gain.setTargetAtTime(this.vol.sfx, n, .03); }

  music(id) {
    id = SONGS[id] ? id : null; this.want.music = id; if (!this.ctx || (this.band && this.bandId === id)) return; const n = this.ctx.currentTime; if (this.band) { const b = this.band; b.out.gain.setTargetAtTime(0, n, .22); this.fading ??= new Set(); this.fading.add(b); b.until = n + 1.5; this.band = null; } this.bandId = id; if (id) { this.band = new Band(this, SONGS[id](), n + (n > .1 ? .25 : .06)); this.tick(); }
  }
  duck(depth = .5, hold = .15, rel = .35) { if (!this.ctx) return; const n = this.ctx.currentTime, g = this.duckG.gain; g.cancelScheduledValues(n); g.setTargetAtTime(1 - depth, n, .02); g.setTargetAtTime(1, n + hold, rel); }

  engineStart(kind = 'gt') {
    kind = kind === 'truck' ? 'truck' : kind === 'v8' || kind === 'bear' ? 'v8' : 'gt'; this.want.eng = kind; if (!this.ctx) return; this.motor?.stop(); this.motor = new Motor(this, kind); if (this.road) return; const c = this.ctx, t = c.currentTime + .02;
    const N = (buf, type, f, q) => { const s = source(c), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.buf(buf); s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(this.tyre); s.start(t, Math.random()); return { s, b, g }; };
    this.road = { sq: N('squeal', 'highpass', 500, .7), hiss: N('noise', 'highpass', 3600, .6), roll: N('pink', 'lowpass', 260, .7), wind: N('pink', 'bandpass', 520, .7), scrub: N('pink', 'bandpass', 1500, .8) };
  }
  engine(s = {}) {
    if (!this.motor) return; const c = this.ctx, n = c.currentTime; if (this.lastEngine?.nitro && !s.nitro) this.nitroOff = n;
    this.lastEngine = s; this.motor.set(s); const v = clamp((s.speed || 0) / 80, 0, 1.2), sl = clamp(s.slip), w = clamp(s.wet ? +s.wet : 0), tn = this.reduced ? 0 : clamp(s.tunnel ? +s.tunnel : 0), S = (p, q, k = .04) => p.setTargetAtTime(q, n, k), R = this.road, mv = clamp(v * 6), e = Math.pow(clamp((sl - .12) / .88), 1.25) * mv;
    S(R.sq.g.gain, e * (.5 - .36 * w), .05); S(R.sq.s.playbackRate, .82 + .22 * v + .16 * sl, .06); S(R.scrub.g.gain, e * (.22 + .2 * w)); S(R.hiss.g.gain, w * (.035 * v + .1 * e) + e * .02); S(R.roll.g.gain, .17 * clamp(v * 1.5) * (.6 + .4 * v)); S(R.roll.b.frequency, 150 + 330 * v); S(R.wind.g.gain, .17 * v * v * (1 - tn * .5), .1); S(R.wind.b.frequency, 380 + 760 * v + 60 * Math.sin(n * 1.7), .2);
    if (tn && !this.tail) {
      for (const b of [this.engBus, this.hits, this.tyre]) b.connect(this.tunSend);
      this.tun.connect(this.tunLP);
    }
    if (tn) this.tail = n + .9 + this.tun.buffer.duration;
    else this.endTail(n);
    S(this.tunSend.gain, tn * .55, .1); S(this.engBus.gain, .62 * (1 + tn * .18), .1);
  }
  endTail(n) {
    if (!this.tail || n < this.tail) return;
    this.tun.disconnect();
    for (const b of [this.engBus, this.hits, this.tyre]) b.disconnect(this.tunSend);
    this.tail = 0;
  }
  engineStop() { this.want.eng = this.lastEngine = null; this.nitroOff = null; if (!this.ctx) return; this.motor?.stop(); this.motor = null; const n = this.ctx.currentTime; if (this.road) for (const k in this.road) { this.road[k].g.gain.cancelScheduledValues(n); this.road[k].g.gain.setTargetAtTime(0, n, .1); this.road[k].s.stop(n + .8); } this.road = null; this.tunSend.gain.setTargetAtTime(0, n, .1); this.rivals([]); this.garbage(null); }

  rivals(list = []) { // nearest three; index is the voice
    this.lastRivals = list; if (!this.ctx) return; const c = this.ctx, n = c.currentTime; this.rv ??= []; list = this.reduced ? [] : [...(list || [])].slice(0, 3); for (let i = 0; i < 3; i++) {
      const q = list[i]; let v = this.rv[i]; if (!q || Math.abs(q.dist ?? 99) > 90) { if (v) { v.g.gain.setTargetAtTime(0, n, .08); v.s.stop(n + .6); this.rv[i] = null; } continue; } if (!v) { const b = this.engBuf(i === 1 ? 'v8' : 'gt', 2, 1), s = source(c), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = b.buffer; s.loop = true; f.type = 'lowpass'; g.gain.value = 0; s.connect(f).connect(g).connect(p).connect(this.engBus); s.start(n + .01, i * .21); v = this.rv[i] = { s, f, g, p, d: null, t: n, dop: 1, ref: b.rpm }; }
      const d = Math.max(1.5, Math.abs(q.dist ?? 99)), dt = n - v.t; if (v.d !== null && dt > .004) { const u = clamp((v.d - d) / dt, -45, 45); v.dop += (1 / (1 - u / 343) - v.dop) * .25; } v.d = d; v.t = n; const r = clamp(q.rpm ?? .6); S(v.s.playbackRate, clamp((1500 + 6200 * r) / v.ref * v.dop * [1, 1.0, .96][i], .3, 2.6)); S(v.g.gain, d > 90 ? 0 : .72 / (1 + d * .16) * (.6 + .4 * r)); S(v.f.frequency, clamp(9000 / (1 + d * .07), 500, 9000)); S(v.p.pan, clamp(q.pan ?? 0, -1, 1)); function S(p, x) { p.setTargetAtTime(x, n, .05); }
    }
  }
  garbage(q) { this.lastGarbage = q; if (!this.ctx) return; const c = this.ctx, n = c.currentTime; if (!q || (q.dist ?? 0) > 170) { if (this.gb) { this.gb.g.gain.setTargetAtTime(0, n, .15); this.gb.s.stop(n + 1.2); this.gb = null; } return; } if (!this.gb) { const s = source(c), h = c.createBiquadFilter(), p1 = c.createBiquadFilter(), l = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.buf('elise'); s.loop = true; h.type = 'highpass'; h.frequency.value = 420; p1.type = 'peaking'; p1.frequency.value = 1500; p1.gain.value = 7; p1.Q.value = 1.1; l.type = 'lowpass'; g.gain.value = 0; s.connect(h).connect(p1).connect(l).connect(g).connect(p); p.connect(this.hits); s.start(n + .01); this.gb = { s, l, g, p, d: null, t: n, dop: 1 }; }
    const G = this.gb, d = Math.max(2, Math.abs(q.dist)), dt = n - G.t; if (G.d !== null && dt > .004) G.dop += (1 / (1 - clamp((G.d - d) / dt, -60, 60) / 343) - G.dop) * .2; G.d = d; G.t = n; G.s.playbackRate.setTargetAtTime(clamp(G.dop, .8, 1.25), n, .06); G.g.gain.setTargetAtTime(1.5 / (1 + d * .075) * clamp((170 - d) / 40), n, .08); G.l.frequency.setTargetAtTime(clamp(7000 / (1 + d * .02), 900, 7000), n, .1); G.p.pan.setTargetAtTime(clamp(q.pan ?? 0, -1, 1), n, .06); }

  ambience(name) {
    name = ['rain', 'sea', 'forest'].includes(name) ? name : null; this.want.amb = name; if (!this.ctx || this.ambId === name) return; const c = this.ctx, n = c.currentTime; if (this.ambN) { const o = this.ambN; o.g.gain.setTargetAtTime(0, n, .3); o.src.forEach(s => s.stop(n + 1.6)); } this.ambN = null; this.ambId = name; this.amb.gain.value = 1; if (!name) return; const g = c.createGain(); g.gain.value = 0; g.connect(this.amb); const src = []; const loop = (b, v, off, type, f, pan = 0, rate = 1) => { const s = source(c), q = c.createBiquadFilter(), k = c.createGain(), p = c.createStereoPanner(); s.buffer = this.buf(b); s.loop = true; s.playbackRate.value = rate; q.type = type; q.frequency.value = f; k.gain.value = v; p.pan.value = pan; s.connect(q).connect(k).connect(p).connect(g); s.start(n + .02, off); src.push(s); return k; }; const lfo = (p, hz, d) => { const o = source(c, true), k = c.createGain(); o.frequency.value = hz; k.gain.value = d; o.connect(k).connect(p); o.start(n); src.push(o); };
    if (name === 'rain') { loop('rain', .42, 0, 'highpass', 500, -.7); loop('rain', .42, 1.9, 'highpass', 500, .7, .94); loop('pink', .16, 0, 'lowpass', 420); } if (name === 'sea') { lfo(loop('pink', .32, 0, 'lowpass', 620, -.35).gain, .083, .2); lfo(loop('pink', .13, 1.5, 'bandpass', 2300, .4).gain, .121, .1); loop('pink', .1, 2.2, 'lowpass', 180); } if (name === 'forest') { loop('forest', .55, 0, 'highpass', 900, -.4); loop('forest', .4, 4.3, 'highpass', 900, .5, .93); loop('pink', .07, 0, 'lowpass', 500); } g.gain.setTargetAtTime(name === 'rain' ? .5 : .55, n, .5); this.ambN = { g, src };
  }
  pause(on) { this.want.paused = !!on; if (!this.ctx) return; if (this.reduced) this.syncOutput(); const n = this.ctx.currentTime; this.world.gain.setTargetAtTime(on ? 0 : 1, n, .06); this.musicLP.frequency.setTargetAtTime(on ? 620 : this.openHz, n, .09); this.musicIn.gain.setTargetAtTime(on ? .36 : .62, n, .09); }

  // ---- one-shots
  shot(name, dest, { t = this.ctx.currentTime, gain = 1, rate = 1, pan = 0, off = 0, dur, filter } = {}) { const c = this.ctx, s = source(c), g = c.createGain(); s.buffer = this.buf(name); s.playbackRate.value = rate; g.gain.value = gain; let n = s; if (filter) { const f = c.createBiquadFilter(); f.type = filter[0]; f.frequency.value = filter[1]; f.Q.value = filter[2] ?? .7; n = n.connect(f); } n = n.connect(g); if (pan) { const p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); n = n.connect(p); } n.connect(dest); s.start(t, off); if (dur) { g.gain.setValueAtTime(gain, t + dur * .6); g.gain.linearRampToValueAtTime(0, t + dur); s.stop(t + dur + .02); } return s; }
  tone(dest, { t = this.ctx.currentTime, type = 'sine', f = 440, f2, d = .2, gain = .2, a = .004, pan = 0 }) { const c = this.ctx, o = source(c, true), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + a); g.gain.setTargetAtTime(0, t + a, d / 3.2); let n = o.connect(g); if (pan) { const p = c.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); n = n.connect(p); } n.connect(dest); o.start(t); o.stop(t + d * 1.7 + .05); }
  sweep(dest, { t = this.ctx.currentTime, f = 500, f2 = 3000, q = 1, d = .5, gain = .3, a = .03, pan = 0, type = 'bandpass' }) { const c = this.ctx, s = source(c), b = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.buf('noise'); s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + a); g.gain.setValueAtTime(gain, t + Math.max(a, d * .35)); g.gain.linearRampToValueAtTime(0, t + d); p.pan.value = clamp(pan, -1, 1); s.connect(b).connect(g).connect(p).connect(dest); s.start(t, Math.random() * 2); s.stop(t + d + .05); }
  blow(g = .5, truck) { const n = this.ctx.currentTime; if (n - (this.lastT.blow ?? -9) < .5) return; this.lastT.blow = n; this.sweep(this.hits, { f: truck ? 5200 : 4300, f2: truck ? 2600 : 1300, q: 1.6, d: truck ? .16 : .34, gain: .42 * g, a: .006 }); if (!truck) for (let i = 0; i < 4; i++) this.sweep(this.hits, { t: n + .1 + i * .05, f: 2700 - i * 260, f2: 1500, q: 3, d: .05, gain: .2 * g, a: .004 }); }

  sfx(name, { gain = 1, pan = 0 } = {}) {
    if (!this.ctx) return; const n = this.ctx.currentTime, H = this.hits, U = this.ui, gap = { hover: .03, scrape: .09, hit: .07, firework: .05, near: .12, blowoff: .3, nitro: .8 }[name] ?? .035; if (name === 'nitro' && n - (this.nitroOff ?? -9) < .8) return; if (n - (this.lastT[name] ?? -9) < gap) return; this.lastT[name] = n; gain = clamp(gain, 0, 2); if (gain <= 0) return; const G = gain, rnd = (a, b) => a + Math.random() * (b - a), T = (d, o) => this.tone(d, { pan, ...o, gain: (o.gain ?? .2) * G }), W = (d, o) => this.sweep(d, { pan, ...o, gain: (o.gain ?? .2) * G }), B = (k, d, o = {}) => this.shot(k, d, { pan, ...o, gain: (o.gain ?? 1) * G });
    switch (name) {
      case 'hover': T(U, { f: 1250, d: .035, gain: .045, type: 'triangle' }); break;
      case 'click': T(U, { f: 660, f2: 990, d: .06, gain: .13, type: 'triangle' }); B('block', U, { gain: .16, rate: 1.3 }); break;
      case 'beep': for (const [f, g] of [[587, .3], [1174, .12]]) T(U, { f, d: .3, gain: g, type: 'triangle', a: .003 }); B('luo', U, { gain: .12, rate: .9 }); this.duck(.35, .12); break;
      case 'go': for (const [f, g] of [[880, .2], [1174.7, .15], [1760, .08]]) T(U, { f, d: .8, gain: g, type: 'triangle' }); B('luo', U, { gain: .32 }); B('daluo', U, { gain: .3 }); B('crowd', H, { gain: .3 }); this.duck(.45, .3); break;
      case 'shift': B('pop', H, { gain: .2, rate: .8 }); T(H, { f: 150, f2: 70, d: .07, gain: .22 }); W(H, { f: 2600, f2: 1100, d: .07, gain: .06, a: .005 }); break;
      case 'blowoff': this.blow(1 * G); break;
      case 'hit': B('crunch', H, { gain: .85, rate: rnd(.82, 1.15) }); if (G > .5) B('boom', H, { gain: .22, rate: 1.5, dur: .5 }); this.duck(.3 * clamp(G), .12); break;
      case 'scrape': B('noise', H, { gain: .26, rate: rnd(.8, 1.2), off: rnd(0, 2), dur: .2, filter: ['bandpass', rnd(2300, 3600), 2.2] }); B('squeal', H, { gain: .17, rate: rnd(1.5, 1.9), off: rnd(0, 1), dur: .18 }); break;
      case 'pickup': [74, 78, 81, 86].forEach((m, i) => { T(H, { t: n + i * .055, f: HZ(m), d: .3, gain: .24, type: 'triangle' }); T(H, { t: n + i * .055, f: HZ(m) * 2.76, d: .1, gain: .09 }); }); W(H, { t: n, f: 700, f2: 2400, d: .22, gain: .07, q: 6 }); break;
      case 'nitro': {
        W(H, { f: 1300, f2: 3000, d: 1, gain: .85, q: 2, a: .08 });
        W(H, { f: 3600, f2: 1400, d: .55, gain: .16, q: 1.8, a: .05 });
        const bass = this.bass.gain;
        bass.cancelScheduledValues(n); bass.setTargetAtTime(-4, n, .05); bass.setTargetAtTime(0, n + .65, .16);
        this.duck(.3, .25); break;
      }
      case 'near': W(H, { f: 700, f2: 2100, d: .16, gain: .5, q: 1.1, a: .06 }); W(H, { t: n + .13, f: 1900, f2: 420, d: .3, gain: .56, q: 1.1, a: .02 }); break;
      case 'lap': [79, 84, 88].forEach((m, i) => { T(U, { t: n + i * .09, f: HZ(m), d: .45, gain: .13, type: 'triangle' }); T(U, { t: n + i * .09, f: HZ(m) * 2, d: .2, gain: .05 }); }); B('luo', U, { gain: .2, t: n + .2 }); B('crowd', H, { gain: .22 }); this.duck(.3, .3); break;
      case 'crowd': B('crowd', H, { gain: .5, rate: rnd(.95, 1.06) }); break;
      case 'firework': { const r = rnd(.85, 1.15), t = n + .5; T(H, { f: 900 * r, f2: 2600 * r, d: .5, gain: .035, a: .1 }); B('boom', H, { t, gain: .62, rate: r }); B('crackle', H, { t: t + .16, gain: .3, rate: rnd(.8, 1.2) }); this.duck(.15, .5); break; }
      case 'horn': for (const f of [392, 494]) { T(H, { f, d: .5, gain: .12, type: 'sawtooth', a: .012 }); T(H, { f: f * 1.004, d: .5, gain: .09, type: 'square', a: .012 }); } break;
    }
  }
  dispose() {
    const c = this.ctx;
    if (!c) return;
    clearInterval(this.timer); clearTimeout(this.warmTimer);
    this.band?.dispose(); this.fading?.forEach(b => b.dispose()); this.fading?.clear();
    this.output.disconnect();
    if (!this.offline) {
      document.removeEventListener('visibilitychange', this.visibility);
      c.removeEventListener('error', this.onError);
      if (c.state !== 'closed') {
        const closing = c.close ? c.close() : c.suspend?.();
        closing?.catch?.(e => console.warn('audio.close', e));
      }
    }
    this.ctx = this.band = this.motor = this.road = this.rv = this.gb = null;
    this.ambId = this.ambN = this.fault = this.tail = this.nitroOff = null;
    this.lastT = {};
  }
}
// Sound must never take the game down: every public call is guarded.
for (const k of ['unlock', 'volumes', 'music', 'engineStart', 'engine', 'engineStop', 'rivals', 'garbage', 'sfx', 'ambience', 'pause', 'tick', 'duck', 'dispose']) { const f = Audio.prototype[k]; Audio.prototype[k] = function (...a) { try { return f.apply(this, a); } catch (e) { this.errors = (this.errors || 0) + 1; if (this.warned++ < 3) console.warn('audio.' + k, e); } }; }
