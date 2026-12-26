import './locale.js';
const { t: tr } = MGI18N;
// Stage: 九份暮色 — county road 102 from the coast up to the lantern-lit hill town and back at dusk.
import { THREE, Geo, propMaterial, RNG, clamp, lerp, sstep, mod, noise2, fbm2, ridge2, U, noiseTexture } from './core.js';
import { Batch, plant, terrainMaterial, buildTerrain, buildSea, signAtlas, signMaterial, instances } from './world.js';
import { facadeAtlas, facadeMaterial, temple, lampPost, barriers, chevrons, gantry, person, sign } from './props.js';

const POINTS = [[330, -420, 20], [352, -210, 16], [334, 10, 17], [347, 190, 22], [330, 315, 31], [282, 372, 37], [231, 345, 42], [219, 272, 49], [217, 203, 55], [181, 160, 61], [140, 200, 67], [139, 275, 73], [128, 345, 80], [90, 376, 85], [52, 345, 89], [34, 255, 95], [-14, 180, 101], [-104, 196, 106], [-196, 206, 111], [-262, 122, 116], [-238, -10, 120], [-262, -150, 118], [-206, -272, 110], [-100, -300, 100], [-26, -236, 91], [-2, -150, 83], [34, -104, 77], [78, -116, 72], [100, -180, 65], [88, -268, 57], [112, -352, 49], [168, -425, 41], [245, -490, 31], [306, -486, 24]];
const TOWN = [.505, .725];
const SUN = new THREE.Vector3(.70, .155, .66);
const RUIN = { x0: 176, x1: 284, z0: -108, z1: 62, y0: 21, n: 10 }; // terraces climb toward -x
const ruinY = x => RUIN.y0 + Math.floor(clamp((RUIN.x1 - x) / (RUIN.x1 - RUIN.x0), 0, .999) * RUIN.n + 1) * 4.1;

const prof = [[-1400, 380], [-760, 360], [-460, 246], [-350, 172], [-250, 119], [-100, 98], [60, 82], [160, 62], [260, 38], [352, 14], [386, 2], [430, -9], [700, -30]];
function natural(x, z) {
  const xs = x + 20 * noise2(z * .0072, 3.3) * sstep(120, 380, x); let i = 0; while (i < prof.length - 2 && prof[i + 1][0] < xs) i++; const a = prof[i], b = prof[i + 1]; const t = clamp((xs - a[0]) / (b[0] - a[0]), 0, 1); let h = lerp(a[1], b[1], t);
  const am = sstep(395, 200, x) * 7 + sstep(-180, -480, x) * 34; h += (ridge2(x * .0052 + 4, z * .0052 - 7, 5) - .55) * am * 2.1 + fbm2(x * .021, z * .021, 3) * (2 + am * .18);
  h -= 27 * Math.exp(-(((x + 108) / 74) ** 2 + ((z + 50) / 105) ** 2)); // ravine inside the loop, where the mist collects
  const d = Math.hypot(x + 345, (z - 590) * .94) / 330; if (d < 1) { const e = 1 - d; h += 285 * e * e * (1.9 - .9 * e) * (.82 + .36 * ridge2(x * .008, z * .008, 4)); } // Mt. Keelung's cone
  return h;
}
function makeHF(trk, pads) {
  return (x, z) => {
    let h = natural(x, z); const c = trk.cell, cx = Math.floor(x / c), cz = Math.floor(z / c); let sw = 0, sy = 0, dm = 1e9, di = -1;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const l = trk.hash.get((cx + i) * 7919 + cz + j); if (l) for (const q of l) { const dx = trk.x[q] - x, dz = trk.z[q] - z, d2 = dx * dx + dz * dz; if (d2 > 6400) continue; const w = 1 / ((d2 + 6) * (d2 + 6)); sw += w; sy += w * trk.y[q]; if (d2 < dm) { dm = d2; di = q; } } }
    let ao = 1;
    for (const p of pads) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.r + p.b) h = lerp(p.y, h, sstep(p.r, p.r + p.b, d)); }
    const rx = Math.max(RUIN.x0 - x, x - RUIN.x1, 0), rz = Math.max(RUIN.z0 - z, z - RUIN.z1, 0), rd = Math.hypot(rx, rz); if (rd < 26) { const y = rx > 0 && x > RUIN.x1 ? RUIN.y0 - 1 : ruinY(clamp(x, RUIN.x0, RUIN.x1)) - 4.6; h = lerp(Math.min(h, y), h, sstep(2, 26, rd)); }
    if (di >= 0) { dm = Math.sqrt(dm); const hw = trk.hw[di], ry = sy / sw - .55 - Math.abs(trk.gr[di]) * 1.5 - Math.abs(trk.bank[di]) * 4; h = lerp(ry, h, sstep(hw + 3.2, h > ry ? 25 : 48, dm)); ao = lerp(.72, 1, sstep(hw, hw + 16, dm)); }
    return { h, r: 0, s: sstep(3.2, 1.2, h), ao };
  };
}

const face = (g, x0, x1, y0, y1, z, uv) => g.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], uv);
// timber / brick hill house: local +z is the front, y=0 the front door, walls continue down the slope
function house(f, p, s, o) {
  const { w, d, floors, r, uv, skirt = 5, shop = false, lit = .62 } = o; const fh = 3.05, H = floors * fh, n = Math.max(2, Math.round(w / 3.1)), bw = w / n, Z = d / 2; const wall = uv([7, 3, 6, 2, 0][r.i(5)], 6), t = r.r(.55, .95), T = [t, t * r.r(.92, 1), t * r.r(.86, .98)]; const wood = r() < .55;
  for (let j = 0; j < floors; j++) for (let i = 0; i < n; i++) { const L = r() < lit; f.col = [1, 1, 1]; let c; if (shop && j === 0) { c = r() < .35 ? uv(4 + r.i(2), 6) : uv([0, 3, 5, 6][r.i(4)], 4 + r.i(2)); f.mat = [.5, 0, r.r(1.1, 1.9)]; } else if (wood) { c = uv(4 + r.i(2), 6); f.mat = [.6, 0, L ? r.r(.7, 1.5) : .05]; } else { f.col = T; c = uv(r.i(8), L ? 1 : 0); f.mat = [.8, 0, L ? r.r(.7, 1.4) : 0]; } face(f, -w / 2 + i * bw, -w / 2 + (i + 1) * bw, j * fh, (j + 1) * fh, Z, c); }
  f.col = T; f.mat = [.85, 0, 0]; const m = Math.max(1, Math.round(d / 3.6)); for (const q of [1, -1]) for (let i = 0; i < m; i++) { const a = -Z + i * d / m, b = a + d / m; for (let j = 0; j < floors; j++) { const L = r() < .3; f.mat[2] = L ? .9 : 0; const c = L ? uv(r.i(8), 1) : wall; const y0 = j * fh, y1 = y0 + fh; q > 0 ? f.quad([w / 2, y0, b], [w / 2, y0, a], [w / 2, y1, a], [w / 2, y1, b], c) : f.quad([-w / 2, y0, a], [-w / 2, y0, b], [-w / 2, y1, b], [-w / 2, y1, a], c); } }
  f.mat[2] = 0; f.quad([w / 2, 0, -Z], [-w / 2, 0, -Z], [-w / 2, H, -Z], [w / 2, H, -Z], wall);
  if (skirt > 0) { const c = uv(3, 6), k = -skirt; f.col = [.62, .6, .56]; face(f, -w / 2, w / 2, k, 0, Z, c); f.quad([w / 2, k, Z], [w / 2, k, -Z], [w / 2, 0, -Z], [w / 2, 0, Z], c); f.quad([-w / 2, k, -Z], [-w / 2, k, Z], [-w / 2, 0, Z], [-w / 2, 0, -Z], c); f.quad([w / 2, k, -Z], [-w / 2, k, -Z], [-w / 2, 0, -Z], [w / 2, 0, -Z], c); }
  // black tar-felt roof, low pitch
  const rt = r(), R = rt < .72 ? uv(6, 7) : uv([0, 1, 3][r.i(3)], 7), pk = d * r.r(.16, .24), e = .7; f.col = rt < .72 ? [.9, .9, .95] : [.6, .6, .6]; f.mat = [.62, .1, 0]; const A = [-w / 2 - .4, H - .1, Z + e], B = [w / 2 + .4, H - .1, Z + e], C = [w / 2 + .4, H + pk, 0], D = [-w / 2 - .4, H + pk, 0], E = [w / 2 + .4, H - .1, -Z - e], F = [-w / 2 - .4, H - .1, -Z - e]; f.quad2(A, B, C, D, R); f.quad(E, F, D, C, R);
  p.color('#4b4238').pbr(.9); p.quad([w / 2, H, Z], [w / 2, H, -Z], [w / 2, H + pk, 0], [w / 2, H, Z]); p.quad([-w / 2, H, -Z], [-w / 2, H, Z], [-w / 2, H + pk, 0], [-w / 2, H, -Z]); p.color('#2a1a10').pbr(.8); p.box(0, H - .25, Z + .06, w, .2, .14); if (floors > 1) p.box(0, fh - .12, Z + .1, w + .1, .2, .3);
  if (floors > 1 && r() < .5) { p.color('#3a2112').pbr(.7); const y = fh + .1; p.box(0, y - .12, Z + .55, w, .12, 1.1); for (const yy of [.45, .95]) p.rod([-w / 2, y + yy, Z + 1.05], [w / 2, y + yy, Z + 1.05], .035, 4); for (let i = 0; i <= n * 2; i++)p.box(-w / 2 + i * w / n / 2, y, Z + 1.05, .05, .95, .05, 'tb'); }
  if (shop) { p.color(['#7c1f18', '#2c4a3a', '#5a3a1e', '#33405a'][r.i(4)]).pbr(.7); p.quad2([-w / 2, 2.55, Z + 1.35], [w / 2, 2.55, Z + 1.35], [w / 2, 3.0, Z], [-w / 2, 3.0, Z]); if (s && r() < .8) sign(s, p, -w * .36, w * .36, 3.08, 3.08 + clamp(w * .72 / 4, .8, 1.35), Z + .3, r() < .25 ? signAtlas().B.plaqueJ : r.pick(signAtlas().H), r, .75); }
  if (r() < .3) { p.color('#c6cace').pbr(.25, .85); p.cyl(r.r(-w * .3, w * .3), H + pk * .4, -Z * .5, .6, .6, 1.5, 9); }
  return H + pk;
}

// glazed swallowtail roof centred on x, eaves at y; ridge along local x
function tileRoof(f, p, uv, cx, y, w, d, h, up) {
  const N = 20, U0 = uv(7, 7), g = (u, q, sd) => { const lift = Math.pow(Math.abs(u), 3) * up; return [cx + u * w / 2, y + h * (1 - Math.pow(q, .7)) + lift * (.5 + .5 * q), sd * q * d / 2]; };
  for (const sd of [1, -1]) for (let i = 0; i < N; i++) { const u0 = i / N * 2 - 1, u1 = (i + 1) / N * 2 - 1; f.col = [1, .92, .85]; f.mat = [.36, .1, 0]; for (let j = 0; j < 3; j++) { const a = g(u0, (j + 1) / 3, sd), b = g(u1, (j + 1) / 3, sd), c = g(u1, j / 3, sd), e = g(u0, j / 3, sd); sd > 0 ? f.quad(a, b, c, e, U0) : f.quad(b, a, e, c, U0); } const a = g(u0, 1, sd), b = g(u1, 1, sd); p.color('#0f6a52').pbr(.4, .1, .05); p.quad2([a[0], a[1] - .26, a[2]], [b[0], b[1] - .26, b[2]], [b[0], b[1] + .03, b[2]], [a[0], a[1] + .03, a[2]]); p.color('#2a120c').pbr(.9); const c = g(u1, 0, sd), e = g(u0, 0, sd); for (const v of [a, b, c, e]) v[1] -= .27; sd > 0 ? p.quad(b, a, e, c) : p.quad(a, b, c, e); }
  let pr = null; for (let i = 0; i <= 24; i++) { const u = i / 12 - 1, v = [cx + u * w * .53, y + h + .12 + Math.pow(Math.abs(u), 3.2) * (up + .7), 0]; if (pr) { p.color('#d8d0bc').pbr(.6); p.rod([pr[0], pr[1] - .12, 0], [v[0], v[1] - .12, 0], .26, 6); if (i % 2) { p.color(['#1c9a7a', '#e0b02a', '#d8391f', '#2c6fd0'][(i >> 1) % 4]).pbr(.35, .1, .15); p.box((pr[0] + v[0]) / 2, (pr[1] + v[1]) / 2 + .08, 0, .26, .3, .2); } } pr = v; }
}
// tiered wooden teahouse; +z front. Returns lantern anchor points in local space.
function teahouse(f, p, s, uv, r) {
  const L = [], T = 5; let y = 0; f.col = [.6, .58, .54]; f.mat = [.9, 0, 0]; const W0 = 21; for (const [a, b] of [[[-W0 / 2, -9, 7], [W0 / 2, -9, 7]], [[W0 / 2, -9, 7], [W0 / 2, -9, -8]], [[-W0 / 2, -9, -8], [-W0 / 2, -9, 7]]]) f.quad(a, b, [b[0], 0, b[2]], [a[0], 0, a[2]], uv(3, 6));
  for (let k = 0; k < T; k++) {
    const w = W0 - k * 2.5, zf = 6.6 - k * 1.7, d = 13 - k * 1.7, h = k === 0 ? 3.7 : 3.25, n = Math.round(w / 3), x0 = -w / 2; f.col = [1, 1, 1];
    for (let i = 0; i < n; i++) { f.mat = [.5, 0, r.r(1.0, 1.7)]; face(f, x0 + i * w / n, x0 + (i + 1) * w / n, y, y + h, zf, uv(4 + r.i(2), 6)); } f.mat[2] = .9; const m = Math.max(2, Math.round(d / 3.2)); for (let i = 0; i < m; i++) { const a = zf - i * d / m, b = zf - (i + 1) * d / m; f.mat[2] = r() < .6 ? 1.1 : .05; f.quad([w / 2, y, a], [w / 2, y, b], [w / 2, y + h, b], [w / 2, y + h, a], uv(4, 6)); f.quad([-w / 2, y, b], [-w / 2, y, a], [-w / 2, y + h, a], [-w / 2, y + h, b], uv(5, 6)); }
    // balcony with rails, posts and a skirt roof of dark green tile
    p.color('#3a1c0e').pbr(.65); p.box(0, y - .16, zf + .75, w + 1.6, .18, 1.9); if (k) { for (const q of [.4, .72, 1.02]) p.rod([-w / 2 - .75, y + q, zf + 1.6], [w / 2 + .75, y + q, zf + 1.6], .04, 4); for (let i = 0; i <= n * 3; i++) p.box(-w / 2 - .75 + i * (w + 1.5) / n / 3, y, zf + 1.6, .055, 1.0, .055, 'tb'); } for (let i = 0; i <= n; i++) p.box(x0 + i * w / n, y, zf + .06, .22, h, .2, 'tb'); for (let i = 0; i <= n; i += 2) p.box(x0 + i * w / n, y, zf + 1.55, .16, h, .16, 'tb');
    const ye = y + h - .05, ex = w / 2 + 1.5, ez = zf + 2.3, ey = ye - .55; f.col = [.38, .62, .5]; f.mat = [.55, .1, 0]; const U = uv(6, 7), cuts = 12; for (let i = 0; i < cuts; i++) { const u0 = i / cuts * 2 - 1, u1 = (i + 1) / cuts * 2 - 1, up = u => Math.pow(Math.abs(u), 4) * .55; f.quad2([u0 * ex, ey + up(u0), ez], [u1 * ex, ey + up(u1), ez], [u1 * w / 2, ye + .3, zf - .4], [u0 * w / 2, ye + .3, zf - .4], U); } for (const q of [1, -1]) f.quad2([q * ex, ey + .55, ez], [q * ex, ey + .3, zf - d], [q * w / 2, ye + .3, zf - d], [q * w / 2, ye + .3, zf - .4], U);
    const nl = Math.round(w / 1.45); for (let i = 0; i <= nl; i++) L.push([-ex + .5 + i * (ex * 2 - 1) / nl, ey - .32, ez - .25]); if (k < 3) for (let i = 1; i < 5; i++) for (const q of [1, -1]) L.push([q * (ex - .2), ey - .1, ez - i * 1.9]); y += h;
  }
  // crowning gable
  const w = 11, zf = -1.4; f.col = [.38, .6, .5]; f.mat = [.55, .1, 0]; const U = uv(6, 7); f.quad2([-w / 2 - 1.2, y - .1, zf + 2.4], [w / 2 + 1.2, y - .1, zf + 2.4], [w / 2 + .6, y + 2.3, zf - 2], [-w / 2 - .6, y + 2.3, zf - 2], U); f.quad2([w / 2 + 1.2, y - .1, zf - 6.4], [-w / 2 - 1.2, y - .1, zf - 6.4], [-w / 2 - .6, y + 2.3, zf - 2], [w / 2 + .6, y + 2.3, zf - 2], U); p.color('#4b2a16').pbr(.8); for (const q of [1, -1]) { p.quad2([q * w / 2, y - .1, zf + 1.6], [q * w / 2, y - .1, zf - 5.6], [q * w / 2, y + 2.1, zf - 2], [q * w / 2, y + 2.1, zf - 2]); }
  sign(s, p, -3, 3, 3.9, 5.4, 6.95 + 1.75, signAtlas().B.plaqueJ, r, 1.4); return L;
}

function ruin(p, glows, r) { // the thirteen-level copper refinery, floodlit gold
  const { x0, x1, z0, z1, y0, n } = RUIN, st = (x1 - x0) / n, W = z1 - z0; p.color('#8d8069').pbr(.92);
  const lit = (a, b, c, d, g0, g1) => { const k = p.p.length / 3; p.quad(a, b, c, d); const M = p.m; for (const [i, g] of [[k, g0], [k + 1, g0], [k + 2, g1], [k + 3, g1]]) M[i * 3 + 2] = g; };
  for (let k = 0; k < n; k++) {
    const x = x1 - k * st, yb = y0 + k * 4.1, yt = yb + 4.1; const a = z0 + 2 + k * 3.1 + [0, 9, 3, 0, 14, 4, 8, 0, 6, 2][k], b = z1 - 2 - k * 2.6 - [6, 0, 12, 2, 0, 9, 0, 5, 12, 0][k], m = Math.round((b - a) / 5.2), bw = (b - a) / m; const G = [1.05 - k * .03, .10];
    p.color('#b98a50').pbr(.9); // columned wall: openings show a deep, warm interior
    for (let i = 0; i < m; i++) { const za = b - i * bw, zb = za - bw, pw = .75; const open = (i * 7 + k * 5) % 11 > 1; lit([x, yb - 1.2, za], [x, yb - 1.2, za - pw], [x, yt, za - pw], [x, yt, za], G[0], G[1]); if (open) { lit([x, yt - 1.0, za - pw], [x, yt - 1.0, zb], [x, yt, zb], [x, yt, za - pw], .30, .08); p.color('#ff9440'); lit([x - 3.2, yb - 1.2, za - pw], [x - 3.2, yb - 1.2, zb], [x - 3.2, yt - 1, zb], [x - 3.2, yt - 1, za - pw], .70, .02); p.color('#a87440'); lit([x, yb - 1.2, za - pw], [x - 3.2, yb - 1.2, za - pw], [x - 3.2, yt - 1, za - pw], [x, yt - 1, za - pw], .55, .04); p.color('#b98a50'); } else lit([x, yb - 1.2, za - pw], [x, yb - 1.2, zb], [x, yt, zb], [x, yt, za - pw], G[0], G[1]); }
    p.color('#6f6a5b').pbr(.95); p.quad([x + .5, yt, b], [x + .5, yt, a], [x - st - .2, yt, a], [x - st - .2, yt, b]); p.color('#8a7a5e').pbr(.9, 0, .02); p.box(x + .15, yt - .1, (a + b) / 2, .7, .55, b - a + .4); for (const q of [a, b]) { p.color('#8d7c5c').pbr(.92, 0, .03); p.box(x - st / 2, yb - 3, q, st, 7.1, .7, 'b'); }
    if (glows) for (let i = 0; i < 5; i++)glows.add(x + 2.2, yb + .6, lerp(a, b, (i + .5) / 5), 5.5, '#ff9a3a', .16); // floodlights
    if (k % 2 === 0) for (let i = 0; i < 6; i++) { p.color('#3f5a2a').pbr(1); p.box(x - st * .5, yt, lerp(a, b, r()), r.r(1, 3), r.r(.3, 1), r.r(2, 5), 'b'); }
  }
  // inclined haulage ways and stub towers break up the terraces
  for (const [zc, w] of [[z0 + 62, 6], [z0 + 118, 4.5]]) { const A = x1 + 6, B = x0 - 2, ya = y0 - 3, yb = y0 + n * 4.1 + 2; const L = (x, dy) => lerp(ya, yb, (A - x) / (A - B)) + dy; p.color('#94805c').pbr(.92, 0, .10); p.quad([A, L(A, 2.6), zc + w / 2], [A, L(A, 2.6), zc - w / 2], [B, L(B, 2.6), zc - w / 2], [B, L(B, 2.6), zc + w / 2]); p.color('#b98a50').pbr(.92, 0, .38); p.quad([A, L(A, -3), zc + w / 2], [A, L(A, 2.6), zc + w / 2], [B, L(B, 2.6), zc + w / 2], [B, L(B, -3), zc + w / 2]); p.quad([A, L(A, 2.6), zc - w / 2], [A, L(A, -3), zc - w / 2], [B, L(B, -3), zc - w / 2], [B, L(B, 2.6), zc - w / 2]); p.color('#5a4c38').pbr(.9); for (let i = 0; i < 16; i++) { const x = lerp(A, B, (i + .5) / 16); p.box(x, L(x, 2.6), zc, .5, .3, w * .9, 'b'); } }
  for (const [k, z, w, h] of [[2, z0 + 34, 9, 8], [4, z0 + 95, 11, 7.5], [6, z0 + 48, 7, 9], [7, z0 + 104, 8, 6.5], [1, z1 - 22, 8, 7]]) { const x = x1 - (k + .55) * st, y = y0 + (k + 1) * 4.1; p.color('#a5804c').pbr(.92); lit([x + 3, y, z + w / 2], [x + 3, y, z - w / 2], [x + 3, y + h, z - w / 2], [x + 3, y + h, z + w / 2], .85, .05); p.color('#7d6b4c').pbr(.92, 0, .05); p.box(x - .1, y, z, 6, h, w, 'b'); p.color('#1a120a').pbr(1); for (let i = 0; i < 3; i++) p.box(x + 3, y + h * .52, z + (i - 1) * w * .3, .1, h * .3, w * .17); }
  const yt = y0 + n * 4.1; p.color('#a88850').pbr(.9, 0, .10); for (let i = 0; i < 5; i++) { const z = z0 + 44 + i * 18; p.box(x0 - 2, yt, z, 6, 6 + (i % 2) * 3, 1.2, 'b'); } p.box(x0 - 3, yt + 5, z0 + 80, 5, 1.2, 74);
}
function ranges(scene, mat, layers) { // soft-crested mountain strips fading into the haze
  const crest = (x, sd) => { let v = 0, a = .55, f = 1; for (let i = 0; i < 6; i++) { const n = noise2(x * f + sd * 7.3, sd * 3.1 + i * 5.7); v += a * (1 - Math.sqrt(n * n * 1.6 + .035)); a *= .48; f *= 2.05; } return v; };
  for (const L of layers) { const g = new Geo(), n = 200, R = 7; g.color(L.color).pbr(1); for (let i = 0; i <= n; i++) { const t = i / n, a = lerp(L.a0, L.a1, t), env = sstep(0, 1 / L.edge, Math.min(t, 1 - t)), h = L.h * crest(a * L.f, L.seed) * env; for (let k = 0; k <= R; k++) { const e = k / R, rr = L.r * (.80 + .20 * e) + noise2(a * 55 + k * 3, L.seed + k) * L.r * .012, y = lerp(-40, h, Math.pow(e, .85)) + (k && k < R ? noise2(a * 38 + k, k * 2.7) * L.h * .06 * env : 0); g.v(Math.cos(a) * rr, y, Math.sin(a) * rr, -Math.cos(a) * .6 + noise2(a * 70, k * 1.7) * .7, .7, -Math.sin(a) * .6 + noise2(a * 70 + 40, k * 1.7) * .7); } } for (let i = 0; i < n; i++) for (let k = 0; k < R; k++) { const q = i * (R + 1) + k; g.i.push(q, q + R + 1, q + R + 2, q, q + R + 2, q + 1); g.i.push(q, q + R + 2, q + R + 1, q, q + 1, q + R + 2); } const m = new THREE.Mesh(g.build(), mat); m.layers.enable(2); m.frustumCulled = false; scene.add(m); } }
function skyLantern() { const g = new Geo(), rg = (y, q) => Array.from({ length: 8 }, (_, i) => { const a = i / 8 * 6.283 + .39; return [Math.sin(a) * q, y, Math.cos(a) * q]; }); g.color('#ff8a2a'); const R = [[-.95, .5, 5], [-.4, .66, 3.4], [.3, .8, 2.1], [.85, .62, 1.5], [1.05, .2, 1.2]]; g.pbr(.9, 0, 1); g.loft(R.map(q => rg(q[0], q[1])), true, true, false, true); for (let i = 0; i < R.length; i++)for (let k = 0; k < 8; k++)g.m[(i * 8 + k) * 3 + 2] = R[i][2]; for (let i = R.length * 8 * 3 + 2; i < g.m.length; i += 3)g.m[i] = 1.2; return g.build(); }
function lantern(n = 9) { const g = new Geo(), R = []; for (let q = 0; q <= 4; q++) { const t = q / 4 * Math.PI, rr = .36 * (.25 + .75 * Math.sin(t)); R.push(Array.from({ length: n }, (_, s) => { const a = s / n * 6.283; return [Math.sin(a) * rr, -Math.cos(t) * .31, Math.cos(a) * rr]; })); } g.color('#ff2408').pbr(.55, 0, 3.0); g.loft(R, true, true); g.color('#e0a020').pbr(.4, .3, .5); g.cyl(0, .28, 0, .1, .1, .08, 5, false); g.cyl(0, -.72, 0, .03, .06, .4, 3, false); return g.build(); }

function mistField(list, col) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(list.flat()), 4)); g.instanceCount = list.length; const c = new THREE.Color(col);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { n: { value: noiseTexture() }, uSunT: { value: U.sun }, c: { value: new THREE.Vector3(c.r, c.g, c.b) } },
    vertexShader: 'attribute vec4 aP;varying vec2 v;varying float s,d,up;uniform vec4 uSunT;void main(){v=position.xy;s=fract(aP.x*.137+aP.z*.071);vec3 p=aP.xyz;p.x+=sin(uSunT.w*.03+s*6.)*22.;p.z+=uSunT.w*(.6+s)*.8-floor(uSunT.w*(.6+s)*.8/90.)*0.;vec4 m=viewMatrix*vec4(p,1.);m.xy+=position.xy*vec2(aP.w,aP.w*.34);d=-m.z;up=position.y;gl_Position=projectionMatrix*m;}',
    fragmentShader: 'varying vec2 v;varying float s,d,up;uniform sampler2D n;uniform vec4 uSunT;uniform vec3 c;void main(){float a=texture2D(n,v*vec2(.22,.10)+s+uSunT.w*.0035).g*.6+texture2D(n,v*vec2(.5,.22)-s*3.-uSunT.w*.005).g*.5;float r=1.-smoothstep(.25,1.,length(v));a=smoothstep(.42,.85,a)*r*smoothstep(18.,85.,d)*smoothstep(1500.,500.,d)*.42;gl_FragColor=vec4(c*(1.+.25*up),a);}' });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 6; return o;
}

export default {
  id: 'jiufen', name: tr('jiufen.name'), en: tr('jiufen.en'), route: tr('jiufen.route'), shield: 'c102', laps: 2, desc: tr('jiufen.desc'),
  track: { points: POINTS, hw: 6.6, widths: [[TOWN[0] + .01, TOWN[1] - .012, 5.9]], lampGap: 38, lampK: 3.2, lampCol: '#ffb060', lanes: 2, redLine: false, wet: false, bank: 1.6, asphalt: 1.75 },
  sky: { sun: SUN, sunCol: '#ff8a3c', sunGlow: 1.25, zenith: '#33508f', mid: '#a9749a', horizon: '#ffb072', ground: '#3a2e36', cloudLit: '#ffa468', cloudShade: '#5d4a74', cloudAmb: '#86699a', cover: .60, dens: 3.2, base: 1200, thick: 1200, cirrus: .8, disc: 16, discSize: .99985, stars: .5, seed: .35 },
  light: { sun: '#ff9a56', sunK: 3.4, shadow: true, hemiSky: '#a593c8', hemiGround: '#5c463c', hemiK: 1.5, env: 1.45 },
  fog: { color: '#7d6380', density: .00115, falloff: .0052, base: 0, max: .93, sun: '#ff8a48', sunK: .5, sunPow: 5 },
  grade: { exposure: 1.3, bloom: .75, bloomTh: 1.1, vig: .34, sat: 1.06, con: 1.03, shaft: .42, shaftCol: new THREE.Vector3(1, .58, .30), lift: new THREE.Vector3(.012, .004, .022), gain: new THREE.Vector3(1.03, 1, .98) },
  weather: 'mist', signs: 'jiufen',
  async build(ctx) {
    const { scene, trk, q, glows, props, decals, tick } = ctx, r = RNG(1027), N = trk.n, uv = facadeAtlas().uv, sg = signAtlas(), K = [.4, .66, .92][q]; const pm = propMaterial(), F = new Batch(300), S = new Batch(400), P = new Batch(300);
    const inTown = i => i / N > TOWN[0] && i / N < TOWN[1]; const len = trk.length, at = (f, l) => trk.at(f * len, l);
    // pads carved flat for landmarks
    const tq = at(.688, -(trk.hw[Math.floor(.688 * N)] + 13)), kq = at(.568, -(trk.hw[Math.floor(.568 * N)] + 16)); const pads = [{ x: tq.x, z: tq.z, r: 13, b: 14, y: tq.y - .5 }, { x: kq.x, z: kq.z, r: 14, b: 14, y: kq.y - .4 }];
    const hf = makeHF(trk, pads);
    await tick(tr('jiufen.mountains'));
    const tmat = terrainMaterial({ rockA: '#4b443c', rockB: '#8a7d6b', grassA: '#2c4f1e', grassB: '#5f7a30', dry: '#8f8a48', sand: '#8c6a3a', rockLo: .40, rockHi: .60, strata: 1.4, bump: 2.6 });
    const ter = buildTerrain(scene, trk, hf, tmat, { x0: -960, x1: 480, z0: -960, z1: 960, chunk: 160, fine: q === 0 ? 5 : 4, coarse: 20, nearR: 100 }); const H = (x, z) => hf(x, z).h;
    await tick(tr('jiufen.sea')); buildSea(scene, natural, { x0: 300, x1: 1500, z0: -1100, z1: 1200, step: 30, shallow: '#8f6a30', deep: '#123248', tint2: '#96631f', dd: 34, rough: .15, env: 1.0 });
    // Keelung Islet and the ranges behind town
    { const g = new Geo(), R = [], ns = 40; for (let k = 0; k <= 9; k++) { const t = k / 9, ring = []; for (let s = 0; s < ns; s++) { const a = s / ns * 6.283, pk = 1 + .28 * noise2(Math.cos(a) * 2 + 3, Math.sin(a) * 2 + t * 3) + .12 * noise2(a * 6, t * 9); const rr = lerp(210, 12, Math.pow(t, .82)) * pk; ring.push([Math.sin(a) * rr * .72 + t * 14, lerp(-6, 168, t) + noise2(a * 5, t * 7) * 9 * (1 - t), Math.cos(a) * rr * 1.25 + (t > .5 ? 26 * (t - .5) : 0)]); } R.push(ring); } g.color('#2f3f2c').pbr(1); g.at(1180, 0, 1010, .4); g.loft(R, true, true, false, true); const m = new THREE.Mesh(g.build(), pm); m.layers.enable(2); scene.add(m); }
    ranges(scene, pm, [{ r: 2300, a0: 2.0, a1: 4.5, f: 5, seed: 4, h: 620, color: '#3b3b55', edge: 4 }, { r: 3400, a0: 1.7, a1: 4.9, f: 4, seed: 11, h: 1050, color: '#4a4568', edge: 4 }, { r: 4300, a0: -1.45, a1: -.55, f: 6, seed: 21, h: 360, color: '#4a4468', edge: 4 }]);

    await tick(tr('jiufen.walls'));
    // shoulders, walls, kerbs
    const gutter = '#7d7a72', dirt = '#3b3a22'; const wallAt = [new Uint8Array(N), new Uint8Array(N)];
    for (const sd of [1, -1]) for (let i = 0; i < N; i++) { if (inTown(i)) continue; const a = trk.at(i * trk.ds, sd * (trk.hw[i] + 12)); wallAt[sd > 0 ? 0 : 1][i] = H(a.x, a.z) > trk.y[i] + 1.7 ? 1 : 0; }
    for (const W of wallAt) { let run = 0; for (let i = 0; i <= N; i++) { if (i < N && W[i]) run++; else { if (run && run < 9) for (let k = 1; k <= run; k++)W[i - k] = 0; run = 0; } } }
    for (const sd of [1, -1]) { const W = wallAt[sd > 0 ? 0 : 1]; for (let i = 0; i < N; i += 2) { const j = (i + 2) % N, s0 = i * trk.ds, s1 = s0 + 2 * trk.ds; const pt = (s, l, dy = 0) => { const o = trk.at(s, sd * l); return [o.x, o.y + dy, o.z]; }; const g = P.g(trk.x[i], trk.z[i]), h0 = trk.hw[i], h1 = trk.hw[j]; const up = (l0, d0, l1, d1) => { const A = pt(s0, h0 + l0, d0), B = pt(s0, h0 + l1, d1), C = pt(s1, h1 + l1, d1), D = pt(s1, h1 + l0, d0); sd > 0 ? g.quad(A, B, C, D) : g.quad(B, A, D, C); }; const wl = (l, y0, y1a, y1b, lean = 0) => { const a = pt(s0, h0 + l, y0), b = pt(s1, h1 + l, y0), c = pt(s1, h1 + l + lean, y1b), d = pt(s0, h0 + l + lean, y1a); sd > 0 ? g.quad(b, a, d, c) : g.quad(a, b, c, d); };
        if (inTown(i)) {
          g.color('#8a857a').pbr(.85); wl(.3, -.1, .16, .16); up(.3, .16, 2.4, .17); g.color('#5d584f'); up(2.4, .17, 3.4, -.9);
          // The road-facing stone parapet follows PlayerCar.collideRail's hw + .5 boundary.
          g.color('#82796d').pbr(.92); wl(.5, -.1, .72, .72); up(.5, .72, .78, .72); wl(.78, .72, .15, .15);
          continue;
        }
        g.color(gutter).pbr(.88); up(.3, -.02, 1.15, -.06); g.color(dirt).pbr(.95); up(1.15, -.06, 3.0, -.75); up(3.0, -.75, 4.6, -1.7);
        if (W[i]) { const hh = k => { const o = trk.at(k * trk.ds, sd * (trk.hw[k % N] + 9)); return clamp(H(o.x, o.z) - trk.y[k % N] + .5, 1.6, 4.2); }; const ea = !W[(i + N - 2) % N] ? .3 : 1, eb = !W[j] ? .3 : 1; const ya = hh(i) * ea, yb = hh(i + 2) * eb; // dressed-stone courses
          const c = 5; for (let k = 0; k < c; k++) { g.color(['#6c675d', '#716b61', '#68645b', '#6e685d'][(k * 3 + (i >> 1) * 5) % 4], .9 + .16 * r()).pbr(.92); const l0 = 1.5 + k * .12, a0 = -.4 + (ya + .4) * k / c, a1 = -.4 + (ya + .4) * (k + 1) / c, b0 = -.4 + (yb + .4) * k / c, b1 = -.4 + (yb + .4) * (k + 1) / c; const a = pt(s0, h0 + l0, a0), b = pt(s1, h1 + l0, b0), d = pt(s0, h0 + l0 + .12, a1), e = pt(s1, h1 + l0 + .12, b1); sd > 0 ? g.quad(b, a, d, e) : g.quad(a, b, e, d); } g.color('#8b867b').pbr(.9); const A = pt(s0, h0 + 1.95, ya), B = pt(s0, h0 + 2.7, ya), C = pt(s1, h1 + 2.7, yb), D = pt(s1, h1 + 1.95, yb); sd > 0 ? g.quad(A, B, C, D) : g.quad(B, A, D, C); }
      } }
    barriers(P, trk, (i, sd) => { if (inTown(i)) return null; if (wallAt[sd > 0 ? 0 : 1][i]) return null; const f = i / N; return f < .2 || f > .965 ? 'parapet' : 'beam'; });
    chevrons(P, S, trk);
    // lamps line up with the light pools drawn by the road shader
    const lamps = Math.floor(len / 38); for (let k = 0; k <= lamps; k++) { const sd = k % 2 ? -1 : 1, s = k * 38; if (s > len - 8) break; const b = trk.at(s), i = b.i, o = trk.at(s, sd * (trk.hw[i] + 1.25)); const h = lampPost(P.g(o.x, o.z), o.x, o.y - .3, o.z, b.tz * sd, -b.tx * sd, '#ffb463'); glows.add(...h, 1.7, '#ffa54e', .9); }

    await tick(tr('jiufen.village')); const spots = []; const lan = [], eaves = []; const free = (x, z, rad) => spots.every(p => Math.hypot(p[0] - x, p[1] - z) > (p[2] + rad)); spots.push([tq.x, tq.z, 14], [kq.x, kq.z, 14]);
    const put = (x, y, z, ry, o, w2) => { const f = F.g(x, z), p = P.g(x, z), s = S.g(x, z); for (const k of [f, p, s]) k.at(x, y, z, ry); const h = house(f, p, o.shop ? s : null, { ...o, r, uv }); for (const k of [f, p, s]) k.at(); return h; };
    // street frontage
    for (const sd of [1, -1]) { let s = (TOWN[0] + .006) * len; while (s < (TOWN[1] - .008) * len) { const w = r.r(6.2, 9.4), d = r.r(7, 9), c = s + w / 2; const b = trk.at(c, 0), lat = b.hw + 2.7 + d / 2, o = trk.at(c, sd * lat); s += w + (r() < .16 ? r.r(3, 8) : .25); const n = trk.near(o.x, o.z); if (n.d < b.hw + 2 + d / 2 - .8) continue; if (!free(o.x, o.z, w * .46)) continue; const kk = b.k * sd; if (kk > .02) continue; spots.push([o.x, o.z, w * .5]); const ry = b.yaw + (sd > 0 ? Math.PI / 2 : -Math.PI / 2); const fl = 1 + r.i(3); put(o.x, b.y + .12, o.z, ry, { w, d, floors: fl, shop: true, skirt: 12, lit: .7 }); if (r() < .75) { const nx = Math.round(w / 1.7); for (let i = 0; i <= nx; i++) { const u = -w / 2 + .4 + i * (w - .8) / nx, Z = d / 2 + 1.45; lan.push([o.x + Math.cos(ry) * u + Math.sin(ry) * Z, b.y + 2.35, o.z - Math.sin(ry) * u + Math.cos(ry) * Z, 0, .62]); } } } }
    // houses stacked up and down the slope behind the street
    const want = Math.round(380 * K); let got = 0; for (let t = 0; t < 9000 && got < want; t++) { const i = Math.floor(lerp(TOWN[0] - .03, TOWN[1] + .02, r()) * N), sd = r() < .62 ? -1 : 1, o = trk.at(i * trk.ds, sd * (17 + Math.pow(r(), 1.5) * (sd < 0 ? 135 : 85))); const n = trk.near(o.x, o.z, 120); const w = r.r(6, 10), d = r.r(6.5, 9); if (!n || n.d < 7 + 3 + d * .7 || !free(o.x, o.z, w * .5)) continue; const h = H(o.x, o.z), gx = H(o.x + 5, o.z) - H(o.x - 5, o.z), gz = H(o.x, o.z + 5) - H(o.x, o.z - 5), sl = Math.hypot(gx, gz) / 10; if (sl > 1.0 || h < 60) continue; let ry = Math.atan2(-gx, -gz); if (sl < .12) ry = Math.PI / 2; ry = Math.round(ry / .35) * .35 + r.r(-.08, .08); spots.push([o.x, o.z, w * .5]); put(o.x, h + sl * d * .18, o.z, ry, { w, d, floors: 1 + r.i(3), skirt: 4 + sl * d, lit: .58 }); if (r() < .22) { const Z = d / 2 + .8; for (let k = 0; k < 4; k++) { const u = (k - 1.5) * w * .24; lan.push([o.x + Math.cos(ry) * u + Math.sin(ry) * Z, h + sl * d * .18 + 2.5, o.z - Math.sin(ry) * u + Math.cos(ry) * Z, 0, .8]); } } got++; }
    // teahouse, temple
    { const ry = tq.yaw - Math.PI / 2 + .55 * 0; const f = F.g(tq.x, tq.z), p = P.g(tq.x, tq.z), s = S.g(tq.x, tq.z), a = tq.yaw - Math.PI / 2 - .5; for (const k of [f, p, s]) k.at(tq.x, tq.y + .1, tq.z, a); const L = teahouse(f, p, s, uv, r); for (const k of [f, p, s]) k.at(); L.forEach((l, i) => { const x = tq.x + Math.cos(a) * l[0] + Math.sin(a) * l[2], z = tq.z - Math.sin(a) * l[0] + Math.cos(a) * l[2]; lan.push([x, tq.y + .1 + l[1], z, 0, .95]); if (i % 3 === 0) glows.add(x, tq.y + l[1], z, 1.5, '#ff3a14', .4); }); }
    { const a = kq.yaw - Math.PI / 2, f = F.g(kq.x, kq.z), p = P.g(kq.x, kq.z); f.at(kq.x, kq.y - .3, kq.z, a); p.at(kq.x, kq.y - .3, kq.z, a); temple(p, f, null, { w: 17, d: 11, lit: .8 }); f.at(); p.at(); for (let i = 0; i < 7; i++) { const u = -7.2 + i * 2.4, Z = 6.6; lan.push([kq.x + Math.cos(a) * u + Math.sin(a) * Z, kq.y + 4.7, kq.z - Math.sin(a) * u + Math.cos(a) * Z, 0, 1.15]); } }
    // strings of lanterns over the old street
    { let s = (TOWN[0] + .012) * len; const end = (TOWN[1] - .01) * len; while (s < end) { const b = trk.at(s), W = b.hw + 2.9, g = P.g(b.x, b.z), y0 = b.y + 6.2, n = 7, sag = u => -.95 * (1 - u * u); let pr = null; for (let k = 0; k <= 10; k++) { const u = k / 5 - 1, o = trk.at(s + u * 1.4, u * W), v = [o.x, y0 + sag(u), o.z]; if (pr) { g.color('#1b1512').pbr(.9); g.rod(pr, v, .02, 3); } pr = v; } for (let k = 0; k < n; k++) { const u = (k + .5) / n * 1.8 - .9, o = trk.at(s + u * 1.4, u * W); lan.push([o.x, y0 + sag(u) - .42, o.z, 0, 1.0]); if (k % 2) glows.add(o.x, y0 + sag(u) - .42, o.z, 1.3, '#ff3210', .42); } for (const sd of [1, -1]) { const o = trk.at(s + sd * 1.4, sd * W); g.color('#33251a').pbr(.9); g.cyl(o.x, b.y - .5, o.z, .09, .07, 7, 5, false); } s += q === 0 ? 20 : 13; } }

    await tick(tr('jiufen.ruins')); ruin(P.g(230, -20), q ? glows : null, r);
    // start gate
    { const b = trk.at(3), y = b.y, W = b.hw + 1.7, W2 = W + 4.2, p = P.g(b.x, b.z), s = S.g(b.x, b.z), f = F.g(b.x, b.z); p.at(b.x, y, b.z, b.yaw); f.at(b.x, y, b.z, b.yaw); s.at(b.x, y, b.z, b.yaw + Math.PI);
      for (const e of [1, -1]) for (const [x, h, q0] of [[e * W, 9.6, .62], [e * W2, 6.6, .46]]) { p.color('#8b877c').pbr(.85); p.box(x, -2, 0, q0 * 3, 3.2, q0 * 3.4, 'b'); p.color('#a5231a').pbr(.38); p.cyl(x, 1.2, 0, q0, q0 * .92, h - 1.2, 16, false); p.color('#d9a020').pbr(.3, .6, .12); p.cyl(x, h - .5, 0, q0 * 1.3, q0 * 1.6, .5, 10); p.color('#0f6a52').pbr(.4, .1); p.cyl(x, h * .62, 0, q0 * 1.04, q0 * 1.04, .5, 16, false); }
      p.color('#0c5b4a').pbr(.45, .05, .05); p.box(0, 6.55, 0, W * 2, .5, .8); p.box(0, 9.5, 0, W * 2 + .8, .5, .9); for (const e of [1, -1]) { p.box(e * (W + W2) / 2, 4.9, 0, W2 - W, .4, .6); p.box(e * (W + W2) / 2, 6.4, 0, W2 - W + .6, .4, .7); p.color('#7c1a12'); p.box(e * (W + W2) / 2, 5.3, 0, W2 - W, 1.1, .3); p.color('#e0a92a').pbr(.35, .5, .2); p.box(e * (W + W2) / 2, 5.5, 0, 2.2, .7, .4); p.color('#0c5b4a').pbr(.45, .05, .05); }
      p.color('#7c1a12').pbr(.5); p.box(0, 7.05, 0, W * 2, 2.45, .34); p.color('#d9a020').pbr(.3, .6, .15); for (const yy of [7.05, 9.38]) p.box(0, yy, 0, W * 2, .12, .5);
      const col = ['#1c9a7a', '#e0b02a', '#d8391f', '#2c6fd0']; for (let i = 0; i < 17; i++) { p.color(col[i % 4]).pbr(.4, .1, .12); p.box((i / 8 - 1) * W * .94, 10, 0, .5, .45, 1.2); }
      tileRoof(f, p, uv, 0, 10.35, W * 2 + 3.0, 4.2, 1.9, 1.5); for (const e of [1, -1]) tileRoof(f, p, uv, e * (W + W2) / 2 + e * .4, 6.8, W2 - W + 2.6, 3.0, 1.25, .8);
      s.col = [1, 1, 1]; s.mat = [0, 0, .95]; const lw = 2.75; face(s, -lw, lw, 7.2, 7.2 + lw * .8, .24, sg.B.led1); for (const e of [1, -1]) face(s, e * 5.4 - 1.75, e * 5.4 + 1.75, 7.45, 9.2, .24, sg.B.plaqueJ); p.at(); f.at(); s.at(); for (let i = 0; i < 9; i++) { const o = trk.at(2, (i / 8 * 2 - 1) * W * .88); lan.push([o.x, y + 5.95, o.z, 0, 1.2]); if (i % 2) glows.add(o.x, y + 5.95, o.z, 1.8, '#ff3210', .4); } }
    // road signs
    const B = sg.B; gantry(P, S, at(.20, 0), 8.4, 6.2, [[B.gjf, 3.2, 5.4, 2.7, .35]]); gantry(P, S, at(.487, 0), 8.4, 6.0, [[B.gjf, -3, 5.2, 2.6, .35], [B.c102, 2.6, 1.8, 1.8, .4]]);
    const post = (f, key, sz = 1.1) => { const b = trk.at(f * len), o = trk.at(f * len, b.hw + 1.6), p = P.g(o.x, o.z), s = S.g(o.x, o.z); p.at(o.x, o.y, o.z, b.yaw); p.color('#9aa0a5').pbr(.4, .8); p.box(0, -.8, .06, .08, 3.4 + sz * .5, .08); p.box(0, 2.5 - .03, .05, sz * .9, sz * .9, .02); p.at(); s.at(o.x, o.y, o.z, b.yaw + Math.PI); s.col = [1, 1, 1]; s.mat = [0, 0, .3]; face(s, -sz / 2, sz / 2, 2.5, 2.5 + sz, .03, B[key]); s.at(); }; for (const [f, k] of [[.05, 'c102'], [.14, 'speed'], [.225, 'rock'], [.30, 'c102'], [.385, 'rock'], [.455, 'c102'], [.74, 'c102'], [.80, 'rock'], [.90, 'c102']]) post(f, k);
    for (const f of [.215, .30, .375, .50, .655, .755, .795, .945]) decals.push([0, f * len, trk.hw[0] * .5, 2.2, 5.5]); for (const f of [.035, .42, .87]) decals.push([5, f * len, trk.hw[0] * .5, 2.2, 5]); for (const f of [.535, .62, .70]) decals.push([6, f * len, 0, 11, 3.2]);

    await tick(tr('jiufen.plants')); const L = { grass: [], bush: [], broad: [], betel: [], fern: [] }; const ok = (x, z, rad) => { const n = trk.near(x, z, 60); return (!n || n.d > trk.hw[n.i] + rad) && !(x > RUIN.x0 - 8 && x < RUIN.x1 + 6 && z > RUIN.z0 && z < RUIN.z1); }; const near = (x, z, rad) => { for (const p of spots) if (Math.hypot(p[0] - x, p[1] - z) < p[2] + rad) return true; return false; };
    const slope = (x, z) => Math.hypot(H(x + 2, z) - H(x - 2, z), H(x, z + 2) - H(x, z - 2)) / 4;
    for (let k = 0; k < 5200 * K; k++) { const i = r.i(N); if (inTown(i) && r() < .85) continue; const sd = r() < .5 ? 1 : -1; const W = wallAt[sd > 0 ? 0 : 1][i]; const l = trk.hw[i] + (W ? 3.0 : 2.3) + Math.pow(r(), 1.7) * 26, o = trk.at(i * trk.ds, sd * l); if (!ok(o.x, o.z, 2.1) || near(o.x, o.z, 1)) continue; const h = H(o.x, o.z); if (h < 2.5) continue; (r() < .74 ? L.grass : L.bush).push([o.x, h - .12, o.z, r.r(.75, 1.45)]); }
    for (let k = 0; k < 3700 * K; k++) { const i = r.i(N), sd = r() < .5 ? 1 : -1, l = trk.hw[i] + 7 + Math.pow(r(), 1.25) * 150, o = trk.at(i * trk.ds, sd * l); if (!ok(o.x, o.z, 6.2) || near(o.x, o.z, 3)) continue; const h = H(o.x, o.z); if (h < 5 || slope(o.x, o.z) > 1.15) continue; const den = noise2(o.x * .013 + 5, o.z * .013); const t = r(); if (t < .13 && l < 70) L.betel.push([o.x, h - .2, o.z, r.r(.75, 1.1)]); else if (t < .30 && l < 60) L.fern.push([o.x, h - .2, o.z, r.r(.75, 1.25)]); else if (den > -.25 || l > 60) L.broad.push([o.x, h - .4, o.z, r.r(.6, 1.15) * (l > 70 ? 1.25 : 1)]); else L.bush.push([o.x, h - .2, o.z, r.r(1.2, 2.2)]); }
    for (let k = 0; k < 1050 * K; k++) { const x = r.r(-640, 300), z = r.r(-620, 640), n = trk.near(x, z, 200); if (!n || n.d < 60 || !ok(x, z, 6)) continue; if (near(x, z, 4)) continue; const h = H(x, z); if (h < 6) continue; L.broad.push([x, h - .6, z, r.r(1.15, 1.9)]); }
    for (let k = 0; k < 3600 * K; k++) { const i = r.i(N), sd = r() < .5 ? 1 : -1, o = trk.at(i * trk.ds, sd * (trk.hw[i] + 6 + r() * 95)); if (!ok(o.x, o.z, 5) || near(o.x, o.z, .5)) continue; const h = H(o.x, o.z); if (h < 5) continue; (r() < .3 ? L.grass : L.bush).push([o.x, h - .35, o.z, r.r(1.3, 2.9)]); }
    const dim = new THREE.Color(1.35, 1.32, 1.15); plant(scene, 'grass', L.grass, pm, { shadow: false, cell: 420, wind: .3, tint: new THREE.Color(1.15, 1.02, .82) }); plant(scene, 'bush', L.bush, pm, { shadow: false, cell: 420, tint: new THREE.Color(2.1, 2.1, 1.7) }); plant(scene, 'broad', L.broad, pm, { cell: 360, tint: dim, shadow: q > 0 }); plant(scene, 'betel', L.betel, pm, { cell: 520, wind: .1, tint: dim }); plant(scene, 'fern', L.fern, pm, { cell: 520, tint: dim, shadow: false });

    await tick(tr('jiufen.crowd')); const folk = [{ pants: '#23262e', top: '#c9402e', hair: '#15100c', cheer: 1, stick: '#ff5a2a' }, { pants: '#3b3f52', top: '#e8e2d2', hair: '#1a1410', cheer: 1 }, { pants: '#4a3b2c', top: '#2f5d8a', hair: '#0f0d0c' }, { pants: '#1f1f24', top: '#d9a441', hair: '#20150e', cheer: 1, stick: '#ffd23c' }]; const pl = folk.map(() => []); const crowd = (a, b, n, l0) => { for (let k = 0; k < n; k++) { const s = lerp(a, b, r()) * len, sd = r() < .5 ? 1 : -1, b0 = trk.at(s), o = trk.at(s, sd * (b0.hw + l0 + r() * .8)); pl[r.i(4)].push([o.x, o.y + (inTown(b0.i) ? .16 : -.12), o.z, b0.yaw + (sd > 0 ? Math.PI / 2 : -Math.PI / 2) + r.r(-.4, .4), r.r(.92, 1.06)]); } }; crowd(TOWN[0] + .01, TOWN[1] - .01, Math.round(130 * K), 1.2); crowd(0, .012, Math.round(26 * K), 1.35); pl.forEach((l, i) => instances(scene, person(folk[i]), pm, l, { cell: 420 }));
    instances(scene, lantern(q === 2 ? 9 : 8), pm, lan, { cell: 260 });
    // squid boats working the horizon
    for (let i = 0; i < 9; i++) { const x = r.r(900, 1500), z = r.r(-700, 1100); const p = P.g(x, z); p.at(x, 0, z, r() * 6); p.color('#20242c').pbr(.8); p.box(0, -.5, 0, 4, 3, 16); p.color('#e8e4d8').pbr(.6, 0, .4); p.box(0, 2.5, 2, 3, 3, 5); p.at(); for (let k = 0; k < 3; k++)glows.add(x + r.r(-4, 4), 7, z + r.r(-6, 6), 7, '#c8fff0', .7); }
    P.build(scene, pm); F.build(scene, facadeMaterial(1.35)); S.build(scene, signMaterial(1.9), { shadow: false });

    // mist pooled in the ravine and trailing off the hills
    let mist = null; if (q > 0) { const ml = []; for (let i = 0; i < 26; i++) { const t = i < 11; const x = t ? r.r(-175, -40) : r.r(-560, 230), z = t ? r.r(-170, 90) : r.r(-520, 640); const h = H(x, z); const n = trk.near(x, z, 40); if (!t && n && n.d < 34) continue; ml.push([x, h + r.r(10, 26), z, r.r(55, t ? 85 : 130)]); } for (let i = 0; i < 9; i++) { const a = r() * 6.28; ml.push([-345 + Math.cos(a) * 190, 215 + r.r(-20, 70), 590 + Math.sin(a) * 190, r.r(110, 190)]); } mist = mistField(ml, '#b08a9c'); scene.add(mist); }
    // sky lanterns: far off over the inland ridge, where Pingxi is
    const nl = [26, 60, 90][q], lm = new THREE.InstancedMesh(skyLantern(), pm, nl), st = []; for (let i = 0; i < nl; i++) { st.push({ x: r.r(-1050, -620), z: r.r(-520, 420), y: r.r(0, 260), v: r.r(2.2, 4.2), p: r() * 6.28, s: r.r(2.2, 3.4) }); } lm.frustumCulled = false; lm.layers.enable(1); scene.add(lm); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E3 = new THREE.Euler(), V = new THREE.Vector3(), C = new THREE.Vector3(); let lt = 0;
    const move = t => { for (let i = 0; i < nl; i++) { const o = st[i], y = mod(o.y + t * o.v, 270), k = sstep(0, 12, y) * sstep(270, 235, y) * o.s; V.set(o.x + Math.sin(t * .13 + o.p) * 9 + y * .16, 112 + y, o.z + Math.cos(t * .1 + o.p) * 8 - y * .1); E3.set(Math.sin(t * .7 + o.p) * .07, o.p, Math.cos(t * .6 + o.p) * .07); M.compose(V, Q.setFromEuler(E3), C.setScalar(Math.max(k, .001))); lm.setMatrixAt(i, M); } lm.instanceMatrix.needsUpdate = true; }; move(0);
    const w = (f, l, y) => { const o = trk.at(f * len, l); return [o.x, o.y + y, o.z]; };
    return {
      update(dt, t) { if ((lt += dt) > .03) { lt = 0; move(t); } },
      shots: [
        { from: [470, 44, -300], to: [452, 30, -120], look: [230, 40, -20], look2: [235, 38, 40], dur: 4 },
        { from: w(.60, 3, 14), to: w(.635, 2, 7), look: [tq.x, tq.y + 8, tq.z], look2: [tq.x, tq.y + 8, tq.z], dur: 4 },
        { from: w(-.012, -9, 9), to: w(-.004, 6, 3), look: w(.012, 0, 6), look2: w(.004, 0, 3), dur: 3.2 },
      ],
      teahouse: [tq.x, tq.y, tq.z], heightAt: H,
    };
  },
};
