// Taroko-only pieces: wind-shaped cliff trees and the half-open Swallow Grotto (燕子口) rock gallery.
import { THREE, Geo, RNG, clamp, lerp, sstep, noise2 } from './core.js';
import { foliageMaterial } from './world.js';

// ---- trees. Crowns are uneven clumps with sky between them, never one ball on a stick.
function leaf(g, r, x, y, z, w, h, ry, tilt, c, shade) { // one leaf card; it takes a random piece of the leaf picture so its outline is not a disc
  const cx = Math.cos(ry), sx = Math.sin(ry), ct = Math.cos(tilt), st = Math.sin(tilt), P = [sx * st, ct, cx * st]; const u0 = r.r(0, .34), v0 = r.r(0, .34), du = r.r(.52, .66), fl = r() > .5;
  const id = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const p = [x + cx * a * w / 2 + P[0] * b * h / 2, y + P[1] * b * h / 2, z - sx * a * w / 2 + P[2] * b * h / 2]; const nx = p[0] - c[0], ny = p[1] - c[1] + .5, nz = p[2] - c[2], l = Math.hypot(nx, ny, nz) || 1, ao = clamp(.42 + (p[1] - c[1] + 1.4) * .17, .32, 1) * shade; g.col = [ao, ao, ao]; return g.v(...p, nx / l, ny / l, nz / l, u0 + (fl ? 1 - a : 1 + a) / 2 * du, v0 + (b + 1) / 2 * du); });
  g.i.push(id[0], id[1], id[2], id[0], id[2], id[3]);
}
const clump = (g, r, x, y, z, R, n, flat = 1) => { for (let k = 0; k < n; k++) { const a = k / n * 6.283 + r.r(-.5, .5), e = r.r(-.35, .5), s = r.r(.75, 1.2); leaf(g, r, x + Math.cos(a) * R * .34, y + e * R * .45 * flat, z + Math.sin(a) * R * .34, R * 1.75 * s, R * 1.5 * flat * s, a + r.r(-.7, .7), r.r(-.6, .6) + (1 - flat) * 1.0, [x, y - R * .55, z], r.r(.68, 1.05)); } };
const limb = (t, a, b, r0, r1, n = 5) => { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - .12, (a[2] + b[2]) / 2]; t.rod(a, m, r0, n); t.rod(m, b, r1, n); };
const SHAPES = [
  (g, t, r) => { // broad, two-headed crown
    t.rod([0, -.6, 0], [.25, 2.1, .1], .24, 6); t.rod([.25, 2.1, .1], [-.05, 4.2, .3], .18, 6); limb(t, [.2, 2.3, .1], [2.0, 4.3, -.5], .12, .08); limb(t, [0, 3.4, .2], [-1.7, 5.0, .9], .10, .07); clump(g, r, -.2, 6.1, .3, 1.75, 7); clump(g, r, 2.2, 4.9, -.6, 1.35, 6, .8); clump(g, r, -1.9, 5.4, 1.0, 1.25, 5, .85); clump(g, r, .7, 7.4, -.3, 1.05, 4); clump(g, r, -.6, 4.5, -1.5, .95, 4, .8); },
  (g, t, r) => { // leaning out from the rock, foliage in flat shelves
    let p = [0, -.6, 0]; for (const [q, w] of [[[.7, 1.6, 0], .22], [[1.9, 3.3, .2], .18], [[3.0, 5.2, .1], .13], [[3.5, 6.6, -.2], .08]]) { t.rod(p, q, w, 6); p = q; } limb(t, [1.9, 3.3, .2], [3.9, 4.0, 1.2], .08, .05); limb(t, [2.6, 4.5, .1], [1.1, 5.6, -1.2], .08, .05); clump(g, r, 3.7, 6.9, -.2, 1.5, 6, .55); clump(g, r, 4.2, 4.3, 1.3, 1.25, 5, .5); clump(g, r, .9, 5.8, -1.3, 1.3, 5, .5); clump(g, r, 2.7, 5.7, .6, 1.0, 4, .6); },
  (g, t, r) => { // tall and thin with a bare lower trunk
    t.rod([0, -.6, 0], [-.12, 3.4, .1], .19, 6); t.rod([-.12, 3.4, .1], [.22, 7.4, -.1], .13, 6); t.rod([.22, 7.4, -.1], [.1, 9.6, .1], .06, 5); for (const [y, a, l] of [[4.9, .6, 1.5], [6.1, 3.5, 1.7], [7.3, 1.9, 1.3], [8.2, 5.0, 1.1]]) { const e = [Math.cos(a) * l, y + .45, Math.sin(a) * l]; t.rod([.1, y, 0], e, .05, 4); clump(g, r, e[0] * 1.05, e[1] + .25, e[2] * 1.05, l * .74, 5, .55); } clump(g, r, .1, 9.7, .1, .95, 4, .9); },
  (g, t, r) => { // almost bare: dead limbs with a few tufts
    t.color('#8f877a'); t.rod([0, -.6, 0], [.3, 2.8, -.1], .17, 6); t.rod([.3, 2.8, -.1], [0, 5.4, .3], .11, 5); for (const [a, b, w] of [[[.3, 2.8, -.1], [1.9, 4.6, .5], .07], [[.2, 3.7, 0], [-1.5, 5.3, -.6], .06], [[0, 5.4, .3], [.8, 7.2, -.2], .05], [[0, 5.4, .3], [-.7, 6.7, .9], .045], [[1.9, 4.6, .5], [2.7, 5.9, .2], .035], [[-1.5, 5.3, -.6], [-2.0, 6.4, -.2], .03]]) t.rod(a, b, w, 4); clump(g, r, .8, 7.0, -.2, .6, 3, .7); clump(g, r, 2.5, 5.6, .3, .55, 3, .6); },
];
export const TREES = SHAPES.length;
let _bark; // read once from the shared leaf picture
// lists[k] = [[x, y, z, scale, lean, leanDirection], ...]; far trees skip their trunks
export function plantTrees(scene, lists, { cell = 400, shadow = true, wind = .1, trunks = true, tint = [1, 1, 1] } = {}) {
  const mat = foliageMaterial('broad', wind), bark = _bark ??= (() => { const c = mat.map.image, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let b = 0, bi = 0; for (let y = 200; y < 312; y += 3) for (let x = 200; x < 312; x += 3) { const i = (y * c.width + x) * 4, v = d[i + 3] < 255 ? 0 : Math.min(d[i], d[i + 1], d[i + 2] * 2); if (v > b) { b = v; bi = i; } } const lin = v => Math.max(.01, Math.pow(v / 255, 2.2)), p = bi / 4; return { uv: [(p % c.width + .5) / c.width, 1 - (Math.floor(p / c.width) + .5) / c.height], k: [lin(d[bi]), lin(d[bi + 1]), lin(d[bi + 2])] }; })();
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), T = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), ax = new THREE.Vector3(), col = new THREE.Color();
  lists.forEach((list, k) => {
    if (!list.length) return; const r = RNG(91 + k * 13), g = new Geo(), t = new Geo(); t.color('#564f46').pbr(.92); SHAPES[k](g, t, r); if (trunks) { const o = g.p.length / 3; for (let i = 0; i < t.p.length; i++) { g.p.push(t.p[i]); g.n.push(t.n[i]); g.m.push(t.m[i]); g.c.push(Math.min(9, t.c[i] / bark.k[i % 3] / tint[i % 3])); } for (let i = 0; i < t.p.length / 3; i++) g.uv.push(...bark.uv); for (const i of t.i) g.i.push(i + o); } const lg = g.build(); const cells = new Map(); for (const q of list) { const c = Math.floor(q[0] / cell) + ',' + Math.floor(q[2] / cell); (cells.get(c) || cells.set(c, []).get(c)).push(q); }
    for (const l of cells.values()) {
      const a = new THREE.InstancedMesh(lg, mat, l.length);
      l.forEach((q, i) => { const dir = q[5] ?? r() * 6.283, spin = k === 1 ? r.r(-.5, .5) : r() * 6.283; Q.setFromAxisAngle(Y, k === 1 ? -dir + spin : spin); T.setFromAxisAngle(ax.set(Math.sin(dir), 0, -Math.cos(dir)), q[4] || 0); Q.premultiply(T); S.set(r.r(.85, 1.2), r.r(.8, 1.2), r.r(.85, 1.2)).multiplyScalar(q[3]); M.compose(P.set(q[0], q[1], q[2]), Q, S); a.setMatrixAt(i, M); const v = r.r(.62, 1.12), w = r.r(-.10, .16); col.setRGB(v * tint[0] * (1 + w), v * tint[1], v * tint[2] * (1 - w * .5)); a.setColorAt(i, col); });
      a.computeBoundingSphere(); a.castShadow = shadow; a.receiveShadow = true; a.layers.enable(2); scene.add(a);
    }
  });
}

// ---- Swallow Grotto: the road runs in a slot under overhanging marble, open to the river between rock pillars
// side: +1 when the cliff stands on the right. Everything stays outside the barrier line and above 6 m over the road.
export function swallowGallery(scene, trk, hAt, mat, props, { s0, s1, side = 1, q = 1 }) {
  const r = RNG(77), n = Math.round((s1 - s0) / 3), Pn = [], C = [], I = [], K = 15; // K points from the cliff foot, over the road, to the open lip
  const nz = (a, b) => noise2(a * .13 + 11, b * 1.7) * .9 + noise2(a * .41 + 3, b * 3.1) * .45;
  const at = (s, lat, h, y0) => { const p = trk.at(s, lat * side); return [p.x, y0 + h, p.z]; };
  const prof = s => {
    const a = trk.at(s), w = a.hw, e = Math.min(s - s0, s1 - s), rag = sstep(9, 0, e); const inn = [], out = []; const tp = trk.at(s, (w + 15) * side), top = Math.max(9, hAt(tp.x, tp.z) - a.y - 1.2);
    const base = [[w + 2.5, -.7], [w + 2.9, .7], [w + 3.3, 1.9], [w + 3.35, 3.1], [w + 2.9, 4.3], [w + 2.0, 5.4], [w + .7, 6.3], [w * .62, 7.1], [w * .28, 7.6], [-w * .08, 7.75], [-w * .42, 7.6], [-w * .75, 7.2], [-w - .3, 6.75], [-w - 1.7, 6.45], [-w - 3.0, 6.5]];
    const lip = 1.0 * noise2(s * .09, 4) + .8 * noise2(s * .31, 9);
    base.forEach(([l, h], k) => { const d = (.38 + nz(s, k * .37)) * .55, wall = k < 6; const L = wall ? l + Math.max(0, d) : l - (k > 11 ? lip * (k - 11) / 3 : 0), H = wall ? h : h + Math.max(0, d) * .9 + rag * 1.3 * Math.abs(noise2(k * .9, s0)); inn.push([L, H]); });
    // outside: from the hillside down over the brow to the same lip
    const T = K - 1, l0 = w + 15, l1 = inn[T][0] - .25, h1 = inn[T][1] + .25; for (let k = 0; k < K; k++) { const t = k / T, l = lerp(l0, l1, Math.pow(t, .82)); const brow = 3.6 * Math.pow(Math.sin(Math.min(1, t * 1.02) * Math.PI), .7) + (t > .5 ? 2.2 * (1 - t) : 0); out.push([l, lerp(top, h1 + 2.6 * sstep(1, .93, t), sstep(0, 1, t)) + brow + (k && k < T ? 1.5 * noise2(s * .07 + 5, k * .55) + .7 * noise2(s * .21, k * 1.3) : 0)]); }
    return { a, inn, out };
  };
  const ring = (s, pts, y0, ao) => pts.forEach(([l, h], k) => { Pn.push(...at(s, l, h, y0)); C.push(1, 0, ao(k)); });
  const strip = (a, b, K, flip) => { for (let k = 0; k < K - 1; k++) { const p = a + k, q2 = b + k; flip ? I.push(p, q2, p + 1, p + 1, q2, q2 + 1) : I.push(p, p + 1, q2, p + 1, q2 + 1, q2); } };
  const R = side < 0, rows = []; for (let i = 0; i <= n; i++) rows.push(prof(lerp(s0, s1, i / n)));
  const end = i => Math.min(i, n - i) * 3, dim = i => lerp(.95, .62, sstep(0, 16, end(i)));
  rows.forEach((p, i) => ring(lerp(s0, s1, i / n), p.inn, p.a.y, k => dim(i) * lerp(1, 1.35, sstep(9, 14, k)))); for (let i = 0; i < n; i++) strip(i * K, (i + 1) * K, K, R);
  const o = Pn.length / 3; rows.forEach((p, i) => ring(lerp(s0, s1, i / n), p.out, p.a.y, () => 1)); for (let i = 0; i < n; i++) strip(o + i * K, o + (i + 1) * K, K, !R);
  // the lip itself, then the two mouths
  const lp = Pn.length / 3; rows.forEach((p, i) => { ring(lerp(s0, s1, i / n), [p.inn[K - 1], p.out[K - 1]], p.a.y, () => .9); }); for (let i = 0; i < n; i++) { const a = lp + i * 2; R ? I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) : I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  for (const i of [0, n]) { // three rings so the brow juts out and the face breaks up
    const p = rows[i], b = Pn.length / 3, s = i ? s1 : s0, o = i ? 1 : -1, f = (i === 0) === R, mid = p.inn.map(([l, h], k) => { const u = p.out[k]; return [lerp(l, u[0], .42), lerp(h, u[1], .42)]; });
    [[p.inn, 0, .8], [mid, 1.7, .95], [p.out, -2.5, 1]].forEach(([q2, d, ao], m) => q2.forEach(([l, h], k) => { const w = k && k < K - 1 && m ? 1.5 * noise2(k * .8 + m * 5, i + 2) : 0; Pn.push(...at(s + o * (d + w), l, h, p.a.y)); C.push(1, 0, ao); }));
    for (let m = 0; m < 2; m++) for (let k = 0; k < K - 1; k++) { const x = b + m * K + k, y = x + K; f ? I.push(x, x + 1, y, x + 1, y + 1, y) : I.push(x, y, x + 1, x + 1, y, y + 1); }
  }
  // pillars left standing on the river side
  const N8 = 8; for (let s = s0 + 5; s < s1 - 3; s += r.r(12, 17)) {
    const a = trk.at(s), w = a.hw, wd = r.r(.85, 1.35), ln = r.r(.95, 1.9), cx = -(w + 2.45 + wd * .35), k = Math.round(clamp((s - s0) / (s1 - s0), 0, 1) * n), hTop = rows[k].inn[K - 2][1] + .7, b = Pn.length / 3, sk = r.r(-.5, .5); const lv = [-5, -.4, 1.1, 2.6, 4.2, 5.5, hTop];
    lv.forEach((h, j) => { const t = Math.max(0, h) / hTop, f = 1.12 - .42 * Math.sin(clamp(t, 0, 1) * Math.PI) + (j === 6 ? .5 : 0); for (let m = 0; m < N8; m++) { const u = m / N8 * 6.283, d = f * (1 + .26 * noise2(m * 1.9 + s, h * .5)); const lt = Math.min(cx + Math.cos(u) * wd * d, -(w + 1.35)); Pn.push(...at(s + Math.sin(u) * ln * d + sk * t, lt, h, a.y)); C.push(1, 0, .92); } });
    for (let j = 0; j < 6; j++) for (let m = 0; m < N8; m++) { const p = b + j * N8 + m, p1 = b + j * N8 + (m + 1) % N8; R ? I.push(p, p + N8, p1, p1, p + N8, p1 + N8) : I.push(p, p1, p + N8, p1, p1 + N8, p + N8); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Pn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.layers.enable(2); scene.add(m);
  // swallow holes: dark sockets worn into the wall and the ceiling, in loose rows along the bedding
  const pt = (s, k) => { const f = clamp((s - s0) / (s1 - s0), 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), t = f - i, j = Math.min(K - 2, Math.floor(k)), v = k - j, A = rows[i], B = rows[i + 1]; const L = c => { const u = c.inn[j], w = c.inn[j + 1]; return [lerp(u[0], w[0], v), lerp(u[1], w[1], v)]; }; const a = L(A), b = L(B); return at(s, lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(A.a.y, B.a.y, t)); };
  const cnt = Math.round((q ? 210 : 90) * (s1 - s0) / 150); for (let i = 0; i < cnt; i++) {
    const row = Math.floor(r() * 5), s = r.r(s0 + 3, s1 - 3), k = clamp([2.4, 3.1, 3.9, 4.8, 5.9][row] + .5 * noise2(s * .05, row * 3) + r.r(-.22, .22), 1.8, 9.5), R0 = Math.pow(r(), 2.4) * .26 + .09; const c = pt(s, k), u = pt(s + .5, k), v = pt(s, k + .2); const U = [u[0] - c[0], u[1] - c[1], u[2] - c[2]], V = [v[0] - c[0], v[1] - c[1], v[2] - c[2]]; const nrm = a => { const l = Math.hypot(...a) || 1; return a.map(z => z / l); }, X = nrm(U), Y0 = nrm(V); let Z = nrm([X[1] * Y0[2] - X[2] * Y0[1], X[2] * Y0[0] - X[0] * Y0[2], X[0] * Y0[1] - X[1] * Y0[0]]); const mid = trk.at(s); if (Z[0] * (mid.x - c[0]) + Z[1] * (mid.y + 3 - c[1]) + Z[2] * (mid.z - c[2]) < 0) Z = Z.map(z => -z);
    const G = props.g(c[0], c[2]), e = r.r(1.1, 2.0), off = .05, O = (a, f) => [c[0] + X[0] * Math.cos(a) * R0 * e * f + Y0[0] * Math.sin(a) * R0 * f + Z[0] * off, c[1] + X[1] * Math.cos(a) * R0 * e * f + Y0[1] * Math.sin(a) * R0 * f + Z[1] * off, c[2] + X[2] * Math.cos(a) * R0 * e * f + Y0[2] * Math.sin(a) * R0 * f + Z[2] * off]; G.at(); G.pbr(1); const ids = []; G.color('#26221d'); const ctr = G.v(c[0] + Z[0] * off, c[1] + Z[1] * off, c[2] + Z[2] * off, ...Z); G.color('#4d473e'); for (let a = 0; a < 9; a++) ids.push(G.v(...O(a / 9 * 6.283, 1 + .3 * noise2(a * 1.3, i)), ...Z)); const fw = (() => { const p = O(0, 1), q2 = O(1, 1), d1 = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], d2 = [q2[0] - c[0], q2[1] - c[1], q2[2] - c[2]]; return (d1[1] * d2[2] - d1[2] * d2[1]) * Z[0] + (d1[2] * d2[0] - d1[0] * d2[2]) * Z[1] + (d1[0] * d2[1] - d1[1] * d2[0]) * Z[2] > 0; })(); for (let a = 0; a < 9; a++) fw ? G.tri(ctr, ids[a], ids[(a + 1) % 9]) : G.tri(ctr, ids[(a + 1) % 9], ids[a]);
  }
  return m;
}
