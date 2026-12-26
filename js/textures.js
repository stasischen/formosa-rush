import './locale.js';
const { t: tr } = MGI18N;
// Procedural surface textures: tileable detail layers (albedo, normal, roughness) packed in texture arrays.
import * as THREE from 'three';

const rng = s => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };

// ---- tileable building blocks over an N x N field
export class Field {
  constructor(N) { this.N = N; }
  make(v = 0) { return new Float32Array(this.N * this.N).fill(v); }
  // value noise with independent x / y frequencies, added into out
  noise(out, fx, fy, amp, seed) {
    const N = this.N, r = rng(seed), g = new Float32Array(fx * fy); for (let i = 0; i < g.length; i++) g[i] = (r() * 2 - 1) * amp;
    const xi = new Int32Array(N), xj = new Int32Array(N), xu = new Float32Array(N); for (let x = 0; x < N; x++) { const X = x * fx / N, i = Math.floor(X), t = X - i; xi[x] = i % fx; xj[x] = (i + 1) % fx; xu[x] = t * t * (3 - 2 * t); }
    for (let y = 0, o = 0; y < N; y++) { const Y = y * fy / N, j = Math.floor(Y), t = Y - j, v = t * t * (3 - 2 * t), a = (j % fy) * fx, b = ((j + 1) % fy) * fx; for (let x = 0; x < N; x++, o++) { const i = xi[x], k = xj[x], u = xu[x]; const p = g[a + i] + (g[a + k] - g[a + i]) * u, q = g[b + i] + (g[b + k] - g[b + i]) * u; out[o] += p + (q - p) * v; } } return out;
  }
  fbm(f, oct, seed, gain = .5, sx = 1) { const o = this.make(); let a = 1, s = 0; for (let i = 0; i < oct; i++) { const q = f << i; if (q > this.N) break; this.noise(o, q * sx, q, a, seed + i * 17); s += a; a *= gain; } for (let i = 0; i < o.length; i++) o[i] = o[i] / s * .5 + .5; return o; }
  grain(seed) { const o = this.make(), r = rng(seed); for (let i = 0; i < o.length; i++) o[i] = r(); return o; }
  // cellular: returns {f1, edge, id}; warp is an optional field pair amplitude in cells
  cells(c, seed, warp = null, wa = 0, sy = 1) {
    const N = this.N, cy = Math.round(c * sy), r = rng(seed), P = new Float32Array(c * cy * 3); for (let i = 0; i < c * cy; i++) { P[i * 3] = r(); P[i * 3 + 1] = r(); P[i * 3 + 2] = r(); } const f1 = this.make(), ed = this.make(), id = this.make(); const pad = 4, ti = new Int32Array(c + pad * 2), tj = new Int32Array(cy + pad * 2); for (let i = 0; i < ti.length; i++) ti[i] = ((i - pad) % c + c) % c * 3; for (let j = 0; j < tj.length; j++) tj[j] = ((j - pad) % cy + cy) % cy * c * 3;
    for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o++) { let X = x * c / N, Y = y * cy / N; if (warp) { X += (warp[o] - .5) * wa; Y += (warp[(o + N * (N >> 1) + 77) % warp.length] - .5) * wa; } const i = Math.floor(X), j = Math.floor(Y); let a = 9, b = 9, q = 0; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const k = ti[i + u + pad] + tj[j + v + pad], dx = i + u + P[k] - X, dy = j + v + P[k + 1] - Y, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; q = P[k + 2]; } else if (d < b) b = d; } a = Math.sqrt(a); f1[o] = a; ed[o] = Math.sqrt(b) - a; id[o] = q; } return { f1, ed, id };
  }
}
// pack albedo multiplier (mean 0.5), normal from height, roughness offset
function pack(D, l, N, alb, h, rough, amp, keepMean = true) {
  const n = N * N, o0 = l * n * 4; let m = 0; for (let i = 0; i < n; i++) m += alb[i]; m = keepMean ? .5 / (m / n) : 1;
  for (let y = 0, i = 0; y < N; y++) { const u = ((y + 1) % N) * N, d = ((y + N - 1) % N) * N; for (let x = 0; x < N; x++, i++) { const dx = (h[y * N + (x + N - 1) % N] - h[y * N + (x + 1) % N]) * amp, dy = (h[d + x] - h[u + x]) * amp, o = o0 + i * 4; D[o] = cl(alb[i] * m) * 255; D[o + 1] = cl(dx * .5 + .5) * 255; D[o + 2] = cl(dy * .5 + .5) * 255; D[o + 3] = cl(rough[i]) * 255; } }
}
function arrayTex(D, N, L) { const t = new THREE.DataArrayTexture(D, N, N, L); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }

// ---- layers for props, vehicles and street furniture
export const DET = { paint: 0, galv: 1, concrete: 2, wood: 3, ceramic: 4, fabric: 5, brushed: 6, rubber: 7, tyre: 8, scratch: 9, stone: 10, plastic: 11, carbon: 12 };
export const DET_SIZE = [1.1, .7, 2.4, .8, 1.0, .22, .5, .25, 1, 1.0, 1.9, .3, .13]; // metres per tile
let _det; export function detailArray() {
  if (_det) return _det; const N = 256, n = N * N, F = new Field(N), D = new Uint8Array(n * 4 * 13); const A = F.make(), H = F.make(), R = F.make();
  const g1 = F.grain(3), f4 = F.fbm(4, 5, 11), f8 = F.fbm(8, 5, 29), f16 = F.fbm(16, 4, 41); const st = F.fbm(16, 3, 51, .5, 1); const put = (l, amp) => pack(D, l, N, A, H, R, amp);
  { // 0 sprayed steel: orange peel, sparse chips down to primer and rust
    const chip = F.cells(17, 5, f8, 2.2); for (let i = 0; i < n; i++) { const c = ss(.20, .13, chip.f1[i]) * (chip.id[i] > .93 ? 1 : 0) * ss(.42, .55, f16[i] + .1); A[i] = (.5 + (f4[i] - .5) * .16 + (g1[i] - .5) * .02) * (1 - c * .72); H[i] = f16[i] * .07 + f4[i] * .25 + (1 - c) * .12; R[i] = .5 + (f8[i] - .5) * .5 + c * .5; } put(0, 1.5); }
  { // 1 galvanised steel: crystal spangle, runs, rust blooms
    const c = F.cells(11, 9, f16, 1.1), v = F.make(.5); F.noise(v, 32, 2, .16, 61); F.noise(v, 64, 3, .1, 62); for (let i = 0; i < n; i++) { const ru = ss(.66, .80, f4[i] * .7 + v[i] * .35); A[i] = (.40 + c.id[i] * .20 + (v[i] - .5) * .22) * (1 - ru * .62); H[i] = c.id[i] * .12 + ru * f16[i] * .5; R[i] = .38 + c.id[i] * .3 + ru * .55; } put(1, 1.1); }
  { // 2 cast concrete: form panels, tie holes, pores, damp runs
    const pore = F.cells(44, 13, f16, .6), v = F.make(.5); F.noise(v, 24, 2, .2, 71); F.noise(v, 60, 4, .1, 72); for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const px = x % 128, py = y; const sx = Math.min(px, 128 - px), sy = Math.min(py, 256 - py); const seam = Math.max(ss(2.2, .6, sx), ss(2.2, .6, sy)); const hx = Math.abs(px - 64) - 34, hy = Math.abs(py - 128) - 78, th = ss(5, 3, Math.hypot(hx, hy)); const p = ss(.30, .10, pore.f1[i]) * (pore.id[i] > .80 ? .7 : 0); const panel = ((x >> 7) ? .02 : -.02); A[i] = (.5 + panel + (f4[i] - .5) * .42 + (g1[i] - .5) * .07 - (1 - v[i]) * .12) * (1 - seam * .35) * (1 - th * .28) * (1 - p * .42); H[i] = .6 - seam * .35 - th * .4 - p * .5 + (f16[i] - .5) * .3 + (g1[i] - .5) * .05; R[i] = .55 + (f8[i] - .5) * .3; } put(2, 1.6); }
  { // 3 planed boards with grain, knots and gaps
    const w = F.make(); F.noise(w, 3, 2, 1, 81); F.noise(w, 6, 3, .5, 82); const fi = F.make(); F.noise(fi, 128, 4, 1, 83); F.noise(fi, 64, 3, .7, 84); for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const b = Math.floor(x / 64), px = x % 64; const gap = ss(2.2, .5, Math.min(px, 64 - px)); const ring = Math.sin((px * .11 + w[i] * 2.6 + b * 2.3) * 5) * .5 + .5; const tone = [.0, .09, -.07, .05][b]; A[i] = (.5 + tone + (ring - .5) * .22 + fi[i] * .07) * (1 - gap * .7); H[i] = .5 + ring * .14 + fi[i] * .10 - gap * 1.1; R[i] = .5 + (ring - .5) * -.3 + fi[i] * .1; } put(3, 1.7); }
  { // 4 glazed surface: faint pooling and hairline craze
    const c = F.cells(8, 21, f8, 2); for (let i = 0; i < n; i++) { const k = ss(.05, .0, c.ed[i]); A[i] = (.5 + (f4[i] - .5) * .2) * (1 - k * .16); H[i] = f4[i] * .5 - k * .12; R[i] = .5 + (f8[i] - .5) * .5 + k * .2; } put(4, .9); }
  { // 5 woven cloth
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const u = x * 32 / N, v = y * 32 / N, o = (Math.floor(u) + Math.floor(v)) & 1; const a = Math.sin(Math.PI * (u % 1)), b = Math.sin(Math.PI * (v % 1)); const h = o ? a * .9 + b * .25 : b * .9 + a * .25; H[i] = h * .55 + (f8[i] - .5) * 1.2; A[i] = .38 + h * .16 + (f8[i] - .5) * .3 + (g1[i] - .5) * .08; R[i] = .55 + (h - .5) * .1; } put(5, .8); }
  { // 6 brushed metal
    const b = F.make(); F.noise(b, 2, 256, 1, 91); F.noise(b, 4, 128, .8, 92); F.noise(b, 8, 256, .6, 93); for (let i = 0; i < n; i++) { A[i] = .5 + b[i] * .05 + (f4[i] - .5) * .08; H[i] = b[i] * .22; R[i] = .5 + b[i] * .16 + (f4[i] - .5) * .5; } put(6, .8); }
  { // 7 plain rubber
    for (let i = 0; i < n; i++) { A[i] = .5 + (f8[i] - .5) * .5 + (g1[i] - .5) * .16; H[i] = f16[i] * .5 + g1[i] * .16; R[i] = .5 + (f8[i] - .5) * .4; } put(7, 1); }
  { // 8 tyre: lower half tread blocks, upper half sidewall ribs with raised lettering
    const c = document.createElement('canvas'); c.width = N; c.height = 128; const k = c.getContext('2d', { willReadFrequently: true }); k.fillStyle = '#000'; k.fillRect(0, 0, N, 128); k.fillStyle = '#fff'; k.font = '900 34px "Overpass",Arial,sans-serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(tr('tire.brand'), 92, 66, MGI18N.lang === 'zh-Hant' ? undefined : 158); k.font = '700 17px "Overpass",Arial,sans-serif'; k.fillText(tr('tire.size'), 212, 58); k.fillText(tr('tire.rating'), 212, 78); const im = k.getImageData(0, 0, N, 128).data;
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { if (y < 128) { const t = y / 128, s = Math.abs(t - .5) * 2; const gr = Math.max(ss(.035, .015, Math.abs(s - .12)), ss(.035, .015, Math.abs(s - .52))); const u = (x / N * 8 + s * 1.5) % 1, u2 = (x / N * 16 + s * 2) % 1; const sl = s > .56 ? ss(.12, .06, Math.abs(u2 - .5)) : s > .15 ? ss(.09, .05, Math.abs(u - .5)) : ss(.05, .02, Math.abs(u - .5)) * .5; const g = Math.max(gr, sl); H[i] = 1 - g; A[i] = .5 * (1 - g * .62) + (g1[i] - .5) * .05; R[i] = .45 + g * .3; } else { const t = (y - 128) / 128, q = im[((127 - (y - 128)) * N + x) * 4] / 255; const rib = ss(.03, .012, Math.abs(t - .16)) + ss(.03, .012, Math.abs(t - .24)) + ss(.05, .02, Math.abs(t - .88)); const fine = t > .9 ? .5 + .5 * Math.sin(x / N * Math.PI * 2 * 64) : 0; H[i] = rib * .5 + q * .6 + fine * .3; A[i] = .5 + rib * .04 + q * .22 + (g1[i] - .5) * .04; R[i] = .5 - q * .12; } } pack(D, 8, N, A, H, R, 1.2, false); }
  { // 9 worked truck bed: long scratches, dents, scuffs to bare metal
    const s = F.make(), r = rng(7); for (let q = 0; q < 170; q++) { let x = r() * N, y = r() * N; const a = r() < .75 ? (r() - .5) * .3 : r() * 3.1, L = 14 + r() * 120, d = .35 + r() * .65; for (let t = 0; t < L; t++) { const X = ((x + Math.cos(a) * t) | 0) & 255, Y = ((y + Math.sin(a) * t) | 0) & 255; s[Y * N + X] = Math.max(s[Y * N + X], d * Math.min(1, (L - t) / 12)); } } for (let i = 0; i < n; i++) { const sc = ss(.60, .72, f8[i]); A[i] = .42 + s[i] * .22 + sc * .16 + (f4[i] - .5) * .3; H[i] = .5 - s[i] * .12 + f4[i] * .7; R[i] = .5 + sc * .25 - s[i] * .15; } put(9, .9); }
  { // 10 dressed stone courses
    const w = F.fbm(6, 4, 101); const rowH = 64; for (let y = 0, i = 0; y < N; y++) { const row = Math.floor(y / rowH), py = y % rowH; for (let x = 0; x < N; x++, i++) { const off = [0, 37, 90, 58][row], cuts = [0, 74, 128, 206, 256]; const X = (x + off) % 256; let k = 0; while (X >= cuts[k + 1]) k++; const wob = (w[i] - .5) * 9; const ex = Math.min(X - cuts[k], cuts[k + 1] - X) + wob, ey = Math.min(py, rowH - py) + wob; const e = Math.min(ex, ey), j = ss(5, 1.4, e); const t = ((row * 7 + k * 5) % 9) / 9; A[i] = (.42 + t * .18 + (f8[i] - .5) * .5 + (g1[i] - .5) * .08) * (1 - j * .55); H[i] = ss(0, 12, e) * 1.1 + (f8[i] - .5) * 1.1 + (f16[i] - .5) * .4; R[i] = .6 + j * .2; } } put(10, 1.8); }
  { // 11 grained plastic
    const c = F.cells(40, 31); for (let i = 0; i < n; i++) { A[i] = .5 + (f4[i] - .5) * .1 + (c.f1[i] - .5) * .05; H[i] = Math.min(1, c.f1[i] * 1.4) * .4; R[i] = .5 + (f8[i] - .5) * .3; } put(11, .7); }
  { // 12 carbon fibre, 2x2 twill
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const u = x / 16, v = y / 16, a = Math.floor(u), b = Math.floor(v), warp = ((a + b) & 3) < 2; const fu = u - a, fv = v - b; const t = warp ? fu : fv; const cr = Math.sin(Math.PI * cl(t * .94 + .03)); const run = warp ? ((b + a) & 3) + (warp ? fv : fu) : ((a + b) & 3) - 2 + fu; const over = Math.sin(Math.PI * cl(run / 2)); const th = Math.sin((warp ? fu : fv) * Math.PI * 10) * .06; A[i] = warp ? .62 + cr * .16 + th : .26 + cr * .12 + th * .6; H[i] = cr * .30 + over * .22; R[i] = warp ? .42 : .58; } put(12, 1.5); }
  return _det = arrayTex(D, N, 13);
}

// ---- ground layers: 0 fractured rock, 1 banded marble, 2 turf, 3 gravel and soil
let _gnd; export function groundArray() {
  if (_gnd) return _gnd; const N = 512, n = N * N, F = new Field(N), D = new Uint8Array(n * 4 * 4); const A = F.make(), H = F.make(), R = F.make(); const f4 = F.fbm(4, 7, 5), f8 = F.fbm(8, 6, 23), g = F.grain(9);
  { // fractured blocks, bedding planes, hairline cracks
    const b = F.cells(5, 3, f8, 1.1, 1.8), c = F.cells(13, 8, f8, 1.5, 1.5), d = F.cells(38, 12, f4, 2), bed = F.make(.5); F.noise(bed, 2, 24, .5, 31); F.noise(bed, 4, 48, .3, 32); F.noise(bed, 6, 96, .2, 33);
    for (let i = 0; i < n; i++) { const kf = ss(.38, .62, f4[(i + 9973) % n]), k1 = ss(.09, .0, b.ed[i]) * (.25 + .75 * kf), k2 = ss(.12, .0, c.ed[i]) * (1 - kf) ; const h = b.id[i] * .55 + c.id[i] * .30 + d.id[i] * .10 + f8[i] * .5 + (bed[i] - .5) * .28 - k1 * .5 - k2 * .28; H[i] = h; A[i] = (.32 + b.id[i] * .13 + c.id[i] * .15 + d.id[i] * .07 + (f4[i] - .5) * .5 + (bed[i] - .5) * .18 + (g[i] - .5) * .05) * (1 - k1 * .42) * (1 - k2 * .28); R[i] = .6 + (f8[i] - .5) * .4; } pack(D, 0, N, A, H, R, 2.6); }
  { // marble: folded grey-white bands, water-polished faces
    const c = F.cells(5, 15, f8, 1.3, 1.6); for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const u = (y / N * 6 + x / N * 2 + (f4[i] - .5) * 3.4) * Math.PI * 2; const s1 = Math.sin(u) * .5 + .5, s2 = Math.sin(u * 3 + (f8[i] - .5) * 9) * .5 + .5; const v = Math.pow(s1, 3) * .6 + Math.pow(s2, 5) * .35, k = ss(.07, 0, c.ed[i]) * ss(.45, .62, f4[(i + 7919) % n]); A[i] = (.62 - v * .42 + (f8[i] - .5) * .18 + (g[i] - .5) * .03) * (1 - k * .3); H[i] = c.id[i] * .7 + f4[i] * 1.1 + s1 * .16 - k * .35 + f8[i] * .3; R[i] = .38 + v * .3 + k * .2; } pack(D, 1, N, A, H, R, 2.2); }
  { // turf: tufts built from short directional strokes
    const bl = F.make(), r = rng(77); for (let q = 0; q < 15000; q++) { const x = r() * N, y = r() * N, a = -1.57 + (r() - .5) * 2.2, L = 5 + r() * 13, v = .25 + r() * .75; for (let t = 0; t < L; t++) { const X = ((x + Math.cos(a) * t) | 0) & 511, Y = ((y - Math.sin(a) * t) | 0) & 511; bl[Y * N + X] = v * (.35 + .65 * t / L); } } const c = F.cells(20, 44, f8, 1.4); for (let i = 0; i < n; i++) { const t = 1 - Math.min(1, c.f1[i] * 1.15); H[i] = bl[i] * .5 + t * .8 + f8[i] * .4; A[i] = .20 + bl[i] * .34 + t * .16 + (f4[i] - .5) * .36; R[i] = .7 - bl[i] * .15; } pack(D, 2, N, A, H, R, 1.5); }
  { // gravel in soil
    const c = F.cells(30, 61), e = F.cells(64, 62); for (let i = 0; i < n; i++) { const s = ss(.46, .26, c.f1[i]) * (c.id[i] > .45 ? 1 : 0), t = ss(.5, .3, e.f1[i]) * (e.id[i] > .5 ? 1 : 0) * (1 - s); H[i] = s * .8 + t * .35 + f8[i] * .5; A[i] = .34 + s * (.12 + c.id[i] * .18) + t * .1 + (f8[i] - .5) * .45 + (g[i] - .5) * .12; R[i] = .7 - s * .1; } pack(D, 3, N, A, H, R, 1.6); }
  return _gnd = arrayTex(D, N, 4);
}

// height in red, roughness in green -> normal.xy + roughness, for the facade atlas
export function normalAtlas(canvas, amp) {
  const W = canvas.width, Hh = canvas.height, s = canvas.getContext('2d').getImageData(0, 0, W, Hh).data, D = new Uint8Array(W * Hh * 4); const cell = W >> 3;
  for (let y = 0, i = 0; y < Hh; y++) { const v = Hh - 1 - y; for (let x = 0; x < W; x++, i++) { // rows flipped to match flipY colour canvases
    const cx = x % cell, cy = y % cell; const j = (y * W + x) * 4, l = cx ? -4 : 0, r = cx < cell - 1 ? 4 : 0, u = cy ? -W * 4 : 0, d = cy < cell - 1 ? W * 4 : 0; const o = (v * W + x) * 4; D[o] = cl((s[j + l] - s[j + r]) / 255 * amp * .5 + .5) * 255; D[o + 1] = cl((s[j + d] - s[j + u]) / 255 * amp * .5 + .5) * 255; D[o + 2] = s[j + 1]; D[o + 3] = 255; } }
  const t = new THREE.DataTexture(D, W, Hh, THREE.RGBAFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
