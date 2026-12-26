import { labelWidth } from './locale.js';
const { t: tr } = MGI18N;
// Procedural road cars. A body is two implicit shells (lower body and cabin) described by a few curves; panels, glass
// and lamps are patches laid on those shells, so every highlight comes from the exact surface normal and not from the mesh.
import { THREE, Geo, clamp, lerp, cv, canvasTex, TC, LUB, LAT } from './core.js';

const curve = pts => { // natural cubic spline through [x, y], straight beyond the ends
  const n = pts.length, X = pts.map(p => p[0]), Y = pts.map(p => p[1]), m = new Array(n).fill(0), u = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) { const s = (X[i] - X[i - 1]) / (X[i + 1] - X[i - 1]), p = s * m[i - 1] + 2; m[i] = (s - 1) / p; u[i] = (6 * ((Y[i + 1] - Y[i]) / (X[i + 1] - X[i]) - (Y[i] - Y[i - 1]) / (X[i] - X[i - 1])) / (X[i + 1] - X[i - 1]) - s * u[i - 1]) / p; }
  m[n - 1] = 0; for (let i = n - 2; i >= 0; i--) m[i] = m[i] * m[i + 1] + u[i];
  return x => {
    let i = 0; while (i < n - 2 && x > X[i + 1]) i++; const h = X[i + 1] - X[i];
    if (x < X[0]) return Y[0] + (x - X[0]) * ((Y[1] - Y[0]) / h - h * m[1] / 6); if (x > X[n - 1]) return Y[n - 1] + (x - X[n - 1]) * ((Y[n - 1] - Y[n - 2]) / h + h * m[n - 2] / 6);
    const a = (X[i + 1] - x) / h, b = 1 - a; return a * Y[i] + b * Y[i + 1] + ((a * a * a - a) * m[i] + (b * b * b - b) * m[i + 1]) * h * h / 6;
  };
};
const unit = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/* One shell: half width W(y,z), nose zf(y), tail zr(y). In plan the sides run straight between cr and cf and close to the ends as superellipses. */
function shell({ W, zf, zr, cf, cr, pf, pr, q }) {
  const F = (x, y, z) => { let t = 0, p = 2; if (z > cf) { t = (z - cf) / (zf(y) - cf); p = pf; } else if (z < cr) { t = (cr - z) / (cr - zr(y)); p = pr; } return Math.pow(Math.abs(x) / W(y, z), q) + Math.pow(t, p) - 1; };
  const e = .0015, nrm = ([x, y, z]) => unit(F(x + e, y, z) - F(x - e, y, z), F(x, y + e, z) - F(x, y - e, z), F(x, y, z + e) - F(x, y, z - e));
  const side = (y, z) => [W(y, z) * Math.pow(Math.max(0, 1 - Math.pow(z > cf ? (z - cf) / (zf(y) - cf) : z < cr ? (cr - z) / (cr - zr(y)) : 0, z > cf ? pf : pr)), 1 / q), y, z];
  const end = (x, y, f) => { const c = f ? cf : cr, E = f ? zf(y) : zr(y); let z = E; for (let i = 0; i < 4; i++) z = c + (E - c) * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(x) / W(y, z)), q)), 1 / (f ? pf : pr)); return [x, y, z]; };
  // l runs from the flank at zs (0) round the corner to the centre line (1)
  const corner = (l, y, f, zs) => { const c = f ? cf : cr, E = f ? zf(y) : zr(y), p = f ? pf : pr, a = lerp(Math.asin(Math.pow(clamp((zs - c) / (E - c), 0, 1), p / 2)), Math.PI / 2, l), z = c + (E - c) * Math.pow(Math.sin(a), 2 / p); return [W(y, z) * Math.pow(Math.max(0, Math.cos(a)), 2 / q), y, z]; };
  const wrap = (f, zs, y) => { const n = 240, len = [0]; let a = corner(0, y, f, zs); for (let i = 1; i <= n; i++) { const b = corner(i / n, y, f, zs); len.push(len[i - 1] + Math.hypot(b[0] - a[0], b[2] - a[2])); a = b; } return s => { const w = s * len[n]; let i = 1; while (i < n && len[i] < w) i++; return (i - 1 + (w - len[i - 1]) / (len[i] - len[i - 1] || 1)) / n; }; }; // even steps along the bumper
  return { F, nrm, side, end, corner, wrap, W, zf, zr };
}

// rows x columns of {p, n}; drawn on both sides of the car, facing whichever way the normals point
function sheet(g, S, { mirror = true, off = 0, skip } = {}) {
  for (const s of mirror ? [1, -1] : [1]) {
    const id = S.map(r => r.map(({ p, n }) => g.v((p[0] + n[0] * off) * s, p[1] + n[1] * off, p[2] + n[2] * off, n[0] * s, n[1], n[2])));
    for (let r = 0; r < S.length - 1; r++) for (let c = 0; c < S[r].length - 1; c++) {
      const a = S[r][c], b = S[r][c + 1], d = S[r + 1][c], e = S[r + 1][c + 1]; if (skip?.(a, b, d, e)) continue;
      const u = [e.p[0] - a.p[0], e.p[1] - a.p[1], e.p[2] - a.p[2]], v = [d.p[0] - b.p[0], d.p[1] - b.p[1], d.p[2] - b.p[2]], k = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (Math.hypot(...k) < 1e-8) continue;
      const w = (k[0] * (a.n[0] + e.n[0]) + k[1] * (a.n[1] + e.n[1]) + k[2] * (a.n[2] + e.n[2])) * s > 0, A = id[r][c], B = id[r][c + 1], D = id[r + 1][c], E = id[r + 1][c + 1]; w ? g.i.push(A, B, E, A, E, D) : g.i.push(A, E, B, A, D, E);
    }
  }
}
let lift = 0; // the coarse model's flat facets need its trim held a little further off
const patch = (g, sh, fn, nu, nv, o) => { const S = []; for (let j = 0; j <= nv; j++) { const r = []; for (let i = 0; i <= nu; i++) { const p = fn(i / nu, j / nv); r.push({ p, n: sh.nrm(p) }); } S.push(r); } sheet(g, S, { ...o, off: (o?.off || 0) + lift }); };
const disc = (g, sh, at, R, n, o) => patch(g, sh, (u, v) => at(Math.cos(u * 6.2832) * R * v, Math.sin(u * 6.2832) * R * v), n, 1, o);

function build(sp, hq) {
  lift = hq ? 0 : .006; const K = hq ? 1 : .42, N = (n, m = 1) => Math.max(m, Math.round(n * K)); const body = new Geo(), prop = new Geo(), glass = new Geo(), brake = new Geo(); const { arch: { R, y: ya, front, rear }, sill } = sp;
  const yt = curve(sp.top), yc = curve(sp.crease), lo = curve(sp.flankLow), hi = curve(sp.flankHigh), plan = curve(sp.plan), crown = curve(sp.crown);
  const flare = (y, z) => { let f = 0; for (const w of [front, rear]) { const d = Math.max(0, Math.hypot(z - w, y - ya) - R); f += sp.flare * Math.exp(-d * d / .0072); } return f; };
  const L = shell({ W: (y, z) => { const c = yc(z); return (y < c ? lo((y - sill) / (c - sill)) : hi((y - c) / (yt(z) - c))) * plan(z) + flare(y, z); }, zf: curve(sp.nose), zr: curve(sp.tail), cf: .95, cr: -.95, pf: 3.6, pr: sp.tailBow ?? 3.8, q: 2.5 });
  const H = shell({ W: curve(sp.cabin), zf: curve(sp.screen), zr: curve(sp.back), cf: sp.cabF, cr: sp.cabR, pf: 7, pr: sp.backBow ?? 6, q: 3.2 });
  const cap = (x, z) => yt(z) - crown(z) * L.F(x, yt(z), z), ry = curve(sp.roof), roof = (x, z) => ry(z) - sp.roofCrown * H.F(x, ry(z), z);
  const up = g => ([x, , z]) => { const e = .004; return unit(g(x - e, z) - g(x + e, z), 2 * e, g(x, z - e) - g(x, z + e)); };

  // A column climbs from its lower edge over the rounded shoulder to the spine of the bonnet, roof or boot
  function hull(sh, cols, { base, mid, top, cover, r, rows, spine, skip }) {
    const S = cols.map(c => {
      const at = y => c.f ? sh.corner(c.l, y, c.f > 0, c.zs) : sh.side(y, c.z); let y1 = 1; for (let i = 0; i < 14; i++) y1 = lerp(y1, top(at(y1)[2]), .7); let ym = y1; if (mid) for (let i = 0; i < 14; i++) ym = lerp(ym, mid(at(ym)[2]), .7); const y0 = base(c, at), out = [], put = p => out.push({ p, n: sh.nrm(p) });
      if (mid) { for (let i = 0; i < rows[0]; i++) put(at(lerp(y0, ym, i / rows[0]))); for (let i = 0; i <= rows[1]; i++) put(at(lerp(ym, y1 - r, i / rows[1]))); } else for (let i = 0; i <= rows[0]; i++) put(at(lerp(y0, y1 - r, i / rows[0])));
      const E = at(y1), T = [0, 0, clamp(E[2], spine[0], spine[1])], len = Math.hypot(E[0], E[2] - T[2]) || 1, un = up(cover), on = k => { const x = lerp(E[0], T[0], k), z = lerp(E[2], T[2], k); return [x, cover(x, z), z]; }; const A = out[out.length - 1], B = on(r / len), nB = un(B);
      for (let i = 1; i < rows[2]; i++) { const t = i / rows[2], a = mix3(A.p, E, t), b = mix3(E, B, t); out.push({ p: mix3(a, b, t), n: unit(...mix3(A.n, nB, t)) }); } for (let i = 0; i <= rows[3]; i++) { const p = on(lerp(r / len, 1, Math.pow(i / rows[3], .85))); out.push({ p, n: un(p) }); } return out;
    });
    sheet(body, S[0].map((_, r) => S.map(c => c[r])), { skip }); return S;
  }
  const seg = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => ({ z: lerp(a, b, i / n) })), arc = (w, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n * Math.PI; return { z: w + R * Math.cos(t), b: ya + R * Math.sin(t) }; });
  const zF = front + R + .03, zR = rear - R - .03, wf = L.wrap(true, zF, .5), wr = L.wrap(false, zR, .5); const nf = N(30, 9), nr = N(26, 8); const ends = (n, w, f, zs) => Array.from({ length: n }, (_, i) => ({ f, zs, l: w(f > 0 ? 1 - i / n : (i + 1) / n) }));
  const cols = [...ends(nf, wf, 1, zF), ...seg(zF, front + R, 1), ...arc(front, N(26, 10)), ...seg(front - R, rear + R, N(20, 6)), ...arc(rear, N(26, 10)), ...seg(rear - R, zR, 1), ...ends(nr, wr, -1, zR)];
  body.color('#fff'); const low = hull(L, cols, { base: c => c.b ?? sill, mid: yc, top: yt, cover: cap, r: .04, rows: [N(16, 5), N(6, 2), N(5, 2), N(12, 4)], spine: [rear, front - .1], skip: (a, b, d, e) => [a, b, d, e].every(v => v.n[1] > .7 && H.F(v.p[0], v.p[1], v.p[2]) < -.32) });
  const hf = H.wrap(true, sp.cabF, 1.1), hr = H.wrap(false, sp.cabR, 1.1), sit = (at, g = .015) => { let y = .95; for (let i = 0; i < 8; i++) { const p = at(y); y = cap(p[0], p[2]) - g; } return y; };
  hull(H, [...ends(N(24, 8), hf, 1, sp.cabF), ...seg(sp.cabF, sp.cabR, N(4, 1)), ...ends(N(22, 7), hr, -1, sp.cabR)], { base: (c, at) => sit(at), top: ry, cover: roof, r: .045, rows: [N(10, 3), 0, N(5, 2), N(8, 3)], spine: sp.roofSpine });

  // inside of the wheel arches, rolled lips and floor
  const dark = () => prop.color('#0a0a0b').pbr(.8); dark(); for (const w of [front, rear]) {
    const n = N(20, 8), ring = Array.from({ length: n + 1 }, (_, i) => { const t = i / n * Math.PI, z = w + R * Math.cos(t), y = ya + R * Math.sin(t); return { x: L.side(y, z)[0], y, z, n: [0, -Math.sin(t), -Math.cos(t)] }; }); const row = (x, dy = 0) => ring.map(q => ({ p: [x(q), q.y + dy, q.z], n: q.n }));
    sheet(prop, [row(q => q.x - .001), row(q => q.x - .03), row(q => .46)]); sheet(prop, [ring.map(q => ({ p: [.47, q.y, q.z], n: [1, 0, 0] })), ring.map(q => ({ p: [.47, .12, q.z], n: [1, 0, 0] }))]);
    for (const s of [1, -1]) for (const e of [1, -1]) { const z = w + e * R, x = Math.min(L.side(sill, z)[0], L.side(ya, z)[0]) - .012; prop.quad2([s * .47, .13, z], [s * x, .15, z], [s * x, ya, z], [s * .47, ya, z]); }
  }
  prop.box(0, .15, (front + rear) / 2, 1.5, .03, front - rear - 2 * R); for (const [a, b] of [[front + R, L.zf(sill) - .16], [rear - R, L.zr(sill) + .12]]) prop.box(0, .172, (a + b) / 2, 1.0, .02, Math.abs(b - a));

  // aero trim follows the lower edge: lip, side blades, rear valance
  const rail = (from, to, y, out, th, g = body) => { const C = cols.slice(from, to).filter((c, i, a) => c.b === undefined && (!i || c.f || Math.abs(c.z - (a[i - 1].z ?? 9)) > 1e-4)), P = C.map(c => { const p = c.f ? L.corner(c.l, sill + .01, c.f > 0, c.zs) : L.side(sill + .01, c.z), n = L.nrm(p), m = unit(n[0], 0, n[2]); return { p, m }; }); const T = [[-.03, th, [0, 1, 0]], [out, th, [0, 1, 0]], [out, th, null], [out, 0, null], [out, 0, [0, -1, 0]], [-.06, 0, [0, -1, 0]]]; const rows = T.map(([d, h, n]) => P.map(({ p, m }) => ({ p: [p[0] + m[0] * d, y + h, p[2] + m[2] * d], n: n || m }))); for (const i of [0, 2, 4]) sheet(g, [rows[i], rows[i + 1]]); };
  const iF = nf + 2, iA = iF + N(26, 10) + 1, iB = iA + N(20, 6) + 1; body.color('#000'); rail(0, iF, .135, .035, .035); rail(iA, iB, .135, .03, .05); rail(cols.length - nr - 2, cols.length, .15, .012, .03);

  // ---------------- glass: one black frame patch with the panes just above it
  const solve = (f, target, a, b) => { for (let i = 0; i < 30; i++) { const m = (a + b) / 2; f(m) > target ? a = m : b = m; } return (a + b) / 2; }; // f falls with y
  const smin = (a, b, k) => { const h = clamp(.5 + .5 * (b - a) / k, 0, 1); return lerp(b, a, h) - k * h * (1 - h); }; const G = sp.glass;
  const belt = z => sit(y => H.side(y, z), -G.belt), headT = z => ry(z) - G.head, pA = z => z <= sp.cabF ? 9 : solve(y => H.zf(y), sp.cabF + (z - sp.cabF) / G.a, .8, 1.5), pC = z => z >= sp.cabR ? 9 : solve(y => -H.zr(y), (sp.cabR - z) / G.c - sp.cabR, .8, 1.5), roofline = z => smin(smin(headT(z), pA(z), .05), pC(z), .07);
  const span = (z0, z1, dy) => (u, v) => { const z = lerp(z1, z0, u), a = belt(z) + dy, b = Math.max(a + .002, roofline(z) - dy); return H.side(lerp(a, b, v), z); }; const lim = s => { let z = s > 0 ? sp.cabF : sp.cabR; while (roofline(z) - belt(z) > .03 && Math.abs(z) < 2.4) z += s * .01; return z; }; const zA = lim(1), zC = lim(-1);
  prop.color('#0b0c0e').pbr(.28, .1); patch(prop, H, span(zC - .01, zA + .01, -.014), N(40, 14), N(6, 3), { off: .0025 }); if (G.chrome) { prop.color('#c9ced4').pbr(.12, 1); patch(prop, H, (u, v) => { const z = lerp(zA + .01, zC - .01, u); return H.side(belt(z) - .024 + v * .013, z); }, N(40, 12), 1, { off: .005 }); }
  glass.color('#000'); const cut = [zC, ...G.posts.flatMap(([z, w]) => [z - w / 2, z + w / 2]), zA]; for (let i = 0; i < cut.length; i += 2) patch(glass, H, span(cut[i], cut[i + 1], .006), N(16, 6), N(6, 3), { off: .0055 });
  const screen = (f, kx, y1, dy) => (u, v) => { const s = u * 2 - 1, w = y => H.W(y) * kx - dy; let y0 = sit(y => H.end(s * w(y), y, f), -.012 - dy); const top = y1 - dy - .02 * s ** 4, y = lerp(y0, top, v); return H.end(s * w(y), y, f); };
  prop.color('#0b0c0e').pbr(.25, .1); patch(prop, H, screen(true, G.fx, G.fy, -.018), N(28, 10), N(10, 4), { mirror: false, off: .0025 }); patch(prop, H, screen(false, G.rx, G.ry, -.018), N(26, 10), N(10, 4), { mirror: false, off: .0025 }); patch(glass, H, screen(true, G.fx, G.fy, .012), N(28, 10), N(10, 4), { mirror: false, off: .006 }); patch(glass, H, screen(false, G.rx, G.ry, .012), N(26, 10), N(10, 4), { mirror: false, off: .006 });

  // ---------------- helpers for the faces: s runs along the bumper from the wheel arch (0) to the centre (1)
  const face = f => { const w = f ? wf : wr, zs = f ? zF : zR; const at = (s, y) => L.corner(w(clamp(s, 0, 1)), y, f, zs); return { at, rim: s => { let y = .8; for (let i = 0; i < 10; i++) y = lerp(y, yt(at(s, y)[2]), .7); return y; }, band: (s0, s1, a, b) => (u, v) => { const s = lerp(s0, s1, u); return at(s, lerp(a(s), b(s), v)); }, strip: (x0, x1, a, b) => (u, v) => { const y = lerp(a, b, v), k = lerp(x0, x1, v); return L.end(lerp(-k, k, u), y, f); } }; };
  const kit = { L, H, hq, N, body, prop, glass, brake, front: face(true), rear: face(false), cap, roof, yt, belt, patch, disc, sheet, curve, low };
  // mirrors, handles, wipers, aerial
  const loft = (g, c, sx, sy, sz, n, m, sq = 2.3) => { const se = (a, p) => Math.sign(a) * Math.pow(Math.abs(a), 2 / p), rs = []; for (let j = 0; j <= m; j++) { const k = j / m * 2 - 1, t = Math.sign(k) * (1 - Math.pow(1 - Math.abs(k), 1.9)) * Math.PI / 2, r = []; for (let i = 0; i < n; i++) { const a = i / n * 6.2832; r.push([c[0] + sx * se(Math.cos(t), sq) * se(Math.cos(a), sq), c[1] + sy * se(Math.cos(t), sq) * se(Math.sin(a), sq), c[2] + sz * se(Math.sin(t), sq)]); } rs.push(r); } g.loft(rs, true, false); };
  for (const s of [1, -1]) {
    const mz = zA - .09, mb = H.side(belt(mz) + .03, mz); body.color('#fff'); loft(body, [s * (mb[0] + .185), mb[1] + .075, mz + .02], .098, .066, .07, N(20, 8), N(12, 5)); dark(); prop.pbr(.4, .2); prop.quad2([s * (mb[0] - .01), mb[1] - .01, mz + .06], [s * (mb[0] + .16), mb[1] + .035, mz + .05], [s * (mb[0] + .16), mb[1] + .035, mz - .03], [s * (mb[0] - .01), mb[1] - .01, mz - .06]); prop.rod([s * (mb[0] - .02), mb[1] + .005, mz], [s * (mb[0] + .15), mb[1] + .04, mz + .01], .02, 6);
    prop.color('#8d98a3').pbr(.04, 1).tex('ceramic'); prop.quad([s * (mb[0] + .185) + .078, mb[1] + .03, mz - .0535], [s * (mb[0] + .185) - .078, mb[1] + .03, mz - .0535], [s * (mb[0] + .185) - .078, mb[1] + .12, mz - .0535], [s * (mb[0] + .185) + .078, mb[1] + .12, mz - .0535]);
    for (const z of sp.handles) { const y = yc(z) + .035, p = L.side(y, z); body.color('#fff'); loft(body, [s * (p[0] + .012), y, z], .02, .016, .1, N(10, 6), N(8, 4), 3); dark(); prop.box(s * (p[0] + .001), y - .022, z + .015, .008, .04, .12); }
    if (hq) { dark(); prop.pbr(.5); const w0 = H.end(s * .1 + .28, sit(y => H.end(.2, y, true), -.02), true), w1 = H.end(s * .1 - .3, w0[1] + .12, true); prop.rod([w0[0], w0[1] + .012, w0[2] + .012], [w1[0], w1[1] + .014, w1[2] + .012], .007, 4); }
  }
  { const z = sp.roofSpine[0] - .05, y = roof(0, z); body.color('#000'); body.loft([[-.09, .012], [-.05, .035], [.0, .05], [.05, .03], [.1, .004]].map(([d, h]) => [[-.018, 0], [-.006, h], [.006, h], [.018, 0]].map(q => [q[0], y + q[1] - .004, z - d])), true, true); }
  sp.faces(kit); return { body: body.build(), prop: prop.build(), glass: glass.build(), brake: brake.build(), at: { L, H, roof, front: kit.front, rear: kit.rear } };
}

// ------------------------------------------------ 小黃: a four-door saloon on lowered springs
const lamp = (k, f, s0, s1, a, b, o) => k.patch(k.prop, k.L, f.band(s0, s1, a, b), k.N(18, 7), k.N(4, 2), o);
const SEDAN = {
  sill: .17, flare: .02, arch: { R: .378, y: .342, front: 1.38, rear: -1.31 },
  top: [[-2.25, .965], [-1.7, .968], [-1, .94], [0, .915], [.95, .888], [1.4, .858], [1.8, .805], [2.15, .725]], crease: [[-2.25, .865], [-1.31, .83], [0, .795], [1.38, .775], [1.8, .735], [2.2, .655]],
  flankLow: [[0, .852], [.12, .886], [.35, .908], [.6, .908], [.8, .898], [1, .912]], flankHigh: [[0, .912], [.4, .893], [1, .842]], plan: [[-2.2, .97], [-1.2, .99], [0, 1], [1.2, .99], [2.2, .965]],
  nose: [[.17, 2.125], [.24, 2.19], [.36, 2.225], [.5, 2.228], [.6, 2.21], [.68, 2.165], [.75, 2.095], [.82, 1.98]], tail: [[.17, -2.09], [.26, -2.165], [.4, -2.215], [.52, -2.222], [.62, -2.185], [.72, -2.15], [.86, -2.135], [.97, -2.125]], crown: [[-2.2, .03], [-1.5, .045], [.6, .06], [1.4, .062], [2.1, .04]],
  cabin: [[.85, .812], [.95, .796], [1.1, .758], [1.27, .698], [1.39, .636]], screen: [[.85, 1.13], [.95, .965], [1.1, .715], [1.27, .4], [1.39, .13]], back: [[.9, -1.66], [1.0, -1.525], [1.12, -1.345], [1.26, -1.1], [1.385, -.82]], cabF: -.15, cabR: -.3, roof: [[-1, 1.345], [-.6, 1.37], [-.1, 1.38], [.4, 1.355]], roofCrown: .058, roofSpine: [-.62, -.02],
  glass: { belt: .036, head: .036, a: .74, c: .68, chrome: 1, posts: [[-.085, .075], [-.93, .035]], fx: .885, fy: 1.342, rx: .84, ry: 1.318 }, handles: [.06, -.86],
  faces(k) {
    const { prop: p, brake: br, body: bd, front: F, rear: B, L, hq, N } = k, c = v => () => v, wide = { mirror: false };
    // nose: grille, intake, lamps
    p.color('#0a0b0c').pbr(.35, .3); k.patch(p, L, F.strip(.36, .47, .588, .668), N(22, 8), 2, { ...wide, off: .003 }); k.patch(p, L, F.strip(.47, .62, .205, .405), N(26, 9), N(4, 2), { ...wide, off: .003 }); lamp(k, F, .37, .53, s => .25 - (s - .37) * .1, s => .40, { off: .003 });
    if (hq) { p.color('#23262a').pbr(.4, .5); for (let i = 0; i < 4; i++) k.patch(p, L, F.strip(.42 + i * .03, .43 + i * .03, .235 + i * .043, .246 + i * .043), 20, 1, { ...wide, off: .011 }); }
    p.color('#d3d8dd').pbr(.1, 1); k.patch(p, L, F.strip(.40, .42, .636, .650), N(22, 8), 1, { ...wide, off: .012 }); k.patch(p, L, F.strip(.355, .37, .588, .597), N(22, 8), 1, { ...wide, off: .009 }); lamp(k, F, .375, .525, s => .245 - (s - .37) * .1, s => .257 - (s - .37) * .1, { off: .008 });
    const hi = s => F.rim(s) - .034 - Math.max(0, s - .4) * .13, lo = s => hi(s) - .012 - .098 * Math.pow(clamp((s - .1) / .2, 0, 1), .8) * (1 - .32 * clamp((s - .38) / .22, 0, 1)); // a blade that opens toward the grille
    p.color('#0c0e11').pbr(.05, .3); lamp(k, F, .1, .6, lo, hi, { off: .004 }); p.color('#d3d8dd').pbr(.1, 1); lamp(k, F, .13, .6, s => lo(s) - .006, s => lo(s) + .003, { off: .0065 });
    p.color('#eaf3ff').pbr(.2, 0, 2.6); lamp(k, F, .16, .59, s => lo(s) + .008, s => lo(s) + .02, { off: .008 }); for (const s of [.365, .485]) { const y = (lo(s) + hi(s)) / 2 + .008, at = q => (a, b) => F.at(s + a / 1.2 * q, y + b * q); p.color('#c4cbd2').pbr(.08, 1); k.disc(p, L, at(1), .034, N(18, 8), { off: .0075 }); p.color('#f3f8ff').pbr(.1, 0, 2.2); k.disc(p, L, at(1), .023, N(16, 7), { off: .0095 }); }
    p.color('#ff8a1a').pbr(.3, 0, .7); lamp(k, F, .125, .2, s => lerp(lo(s), hi(s), .55), s => lerp(lo(s), hi(s), .8), { off: .0075 }); p.color('#fff3d6').pbr(.15, 0, 1.2); k.disc(p, L, (a, b) => F.at(.435 + a / 1.2, .325 + b), .03, N(16, 7), { off: .008 });
    // tail: wraparound lamps, plate recess, valance
    const th = s => B.rim(s) - .062 - .012 * clamp((s - .3) / .3, 0, 1), tl = s => th(s) - .05 - .085 * Math.pow(clamp((s - .06) / .22, 0, 1), .7) + .03 * clamp((s - .44) / .16, 0, 1);
    p.color('#3d0506').pbr(.06, .2); lamp(k, B, .08, .62, tl, th, { off: .004 }); p.color('#ff2a18').pbr(.2, 0, .55); lamp(k, B, .12, .6, s => th(s) - .017, s => th(s) - .008, { off: .008 }); p.color('#e9e6df').pbr(.12, .3, .15); lamp(k, B, .47, .6, s => tl(s) + .012, s => tl(s) + .036, { off: .008 }); p.color('#ff8a1a').pbr(.2, 0, .35); lamp(k, B, .15, .27, s => tl(s) + .014, s => tl(s) + .04, { off: .008 });
    br.color('#fff'); lamp({ ...k, prop: br }, B, .14, .44, s => lerp(tl(s), th(s), .48), s => lerp(tl(s), th(s), .7), { off: .0085 }); k.patch(br, k.H, (u, v) => k.H.end(lerp(-.17, .17, u), 1.292 + v * .012, false), 6, 1, { ...wide, off: .012 });
    p.color('#d3d8dd').pbr(.1, 1); k.patch(p, L, B.strip(.36, .36, .742, .758), N(16, 6), 1, { ...wide, off: .01 }); p.color('#0b0c0d').pbr(.5, .1); k.patch(p, L, B.strip(.29, .27, .535, .725), N(12, 5), 2, { ...wide, off: .003 }); k.patch(p, L, B.strip(.56, .64, .175, .335), N(24, 8), N(3, 2), { ...wide, off: .003 });
    p.color('#8e0f0c').pbr(.25, .1, .12); lamp(k, B, .28, .4, c(.385), c(.408), { off: .005 }); bd.color('#000'); if (hq) for (const x of [-.36, -.12, .12, .36]) { const z = L.end(x, .22, false)[2]; bd.quad2([x, .14, z + .12], [x, .14, z - .035], [x, .27, z - .03], [x, .3, z + .12]); }
    // a small ducktail along the boot edge
    const e = Array.from({ length: N(18, 7) + 1 }, (_, i) => { const s = lerp(.26, 1, i / N(18, 7)), y = B.rim(s), q = B.at(s, y), n = L.nrm(q), m = Math.hypot(n[0], n[2]) || 1; return { q, m: [n[0] / m, 0, n[2] / m], h: .034 * Math.min(1, (s - .26) * 9) }; }); bd.color('#000'); const R = (d, h, n) => e.map(({ q, m, h: g }) => ({ p: [q[0] + m[0] * d, q[1] + .012 + h * g - (g < .005 ? .02 : 0), q[2] + m[2] * d], n: n(m) }));
    k.sheet(bd, [R(-.1, -.1, m => unit(-m[0] * .3, 1, -m[2] * .3)), R(-.04, .4, m => unit(-m[0] * .4, 1, -m[2] * .4)), R(.012, 1, m => unit(-m[0] * .5, 1, -m[2] * .5))]); k.sheet(bd, [R(.012, 1, m => unit(m[0], .3, m[2])), R(.01, -.9, m => unit(m[0], -.3, m[2]))]);
  },
};

const HATCH = {
  sill: .17, flare: .034, tailBow: 5, arch: { R: .374, y: .335, front: 1.28, rear: -1.24 },
  top: [[-1.95, .945], [-1.2, .925], [0, .9], [.9, .868], [1.35, .835], [1.7, .778], [1.95, .712]], crease: [[-1.95, .85], [-1.24, .815], [0, .775], [1.28, .757], [1.6, .72], [1.95, .645]],
  flankLow: [[0, .845], [.12, .876], [.35, .892], [.6, .888], [.8, .882], [1, .9]], flankHigh: [[0, .9], [.4, .882], [1, .835]], plan: [[-1.95, .985], [-1.1, .995], [0, 1], [1.1, .99], [1.95, .96]],
  nose: [[.17, 1.865], [.24, 1.93], [.36, 1.972], [.5, 1.98], [.6, 1.962], [.68, 1.918], [.75, 1.85], [.82, 1.74]], tail: [[.17, -1.80], [.26, -1.875], [.4, -1.918], [.52, -1.925], [.64, -1.9], [.76, -1.882], [.95, -1.868]], crown: [[-1.9, .02], [-1.2, .04], [.6, .055], [1.3, .058], [1.85, .036]],
  cabin: [[.85, .806], [.95, .79], [1.1, .757], [1.27, .705], [1.4, .64]], screen: [[.85, 1.04], [.95, .885], [1.1, .655], [1.27, .37], [1.4, .1]], back: [[.9, -1.795], [1.0, -1.765], [1.12, -1.705], [1.27, -1.595], [1.4, -1.42]], cabF: -.15, cabR: -.3, backBow: 9, roof: [[-1.5, 1.345], [-1, 1.375], [-.3, 1.388], [.4, 1.36]], roofCrown: .05, roofSpine: [-1.15, -.05],
  glass: { belt: .034, head: .036, a: .74, c: .84, chrome: 0, posts: [[-.34, .085]], fx: .885, fy: 1.347, rx: .8, ry: 1.3 }, handles: [-.2],
  faces(k) {
    const { prop: p, brake: br, body: bd, glass: gl, front: F, rear: B, L, H, hq, N } = k, wide = { mirror: false }, c = v => () => v;
    // shut lines are thin ribbons, because this car wears a wrap drawn for another body
    const rib = (z, y0, y1) => k.patch(p, L, (u, v) => { const y = lerp(y0, y1, v); return L.side(y, z(y) + (u - .5) * .008); }, 1, N(14, 5), { off: .0022 }), line = (y, z0, z1) => k.patch(p, L, (u, v) => { const z = lerp(z0, z1, u); return L.side(y(z) + (v - .5) * .008, z); }, N(16, 5), 1, { off: .0022 });
    p.color('#120d0c').pbr(.8); rib(k.curve([[.24, .72], [.5, .8], [.7, .8], [.87, .77]]), .24, .868); rib(k.curve([[.24, -.3], [.5, -.36], [.87, -.37]]), .24, .885); line(c(.24), -.3, .72); rib(k.curve([[.56, 1.66], [.68, 1.72]]), .56, .68);
    // nose
    p.color('#0a0b0c').pbr(.35, .3); k.patch(p, L, F.strip(.40, .46, .575, .652), N(22, 8), 2, { ...wide, off: .003 }); k.patch(p, L, F.strip(.40, .58, .20, .42), N(26, 9), N(4, 2), { ...wide, off: .003 }); lamp(k, F, .33, .47, s => .25, s => .39, { off: .003 });
    if (hq) { p.color('#2a2c30').pbr(.35, .6); for (let i = 0; i < 9; i++) { const x = -.4 + i * .1; k.patch(p, L, (u, v) => L.end(x + (u - .5) * .008 + (v - .5) * .1, lerp(.215, .405, v), true), 1, 5, { ...wide, off: .009 }); k.patch(p, L, (u, v) => L.end(x + (u - .5) * .008 - (v - .5) * .1, lerp(.215, .405, v), true), 1, 5, { ...wide, off: .009 }); } }
    p.color('#d7322a').pbr(.3, .1); k.patch(p, L, F.strip(.43, .435, .612, .620), N(22, 8), 1, { ...wide, off: .009 }); p.color('#fff3d6').pbr(.15, 0, 1.2); k.disc(p, L, (a, b) => F.at(.4 + a / 1.1, .32 + b), .036, N(18, 8), { off: .008 });
    const hi = s => F.rim(s) - .03 - Math.max(0, s - .42) * .1, lo = s => hi(s) - .02 - .125 * Math.pow(clamp((s - .08) / .16, 0, 1), .6) * (1 - .25 * clamp((s - .4) / .2, 0, 1));
    p.color('#0c0e11').pbr(.05, .3); lamp(k, F, .08, .56, lo, hi, { off: .004 }); for (const [s, R] of [[.27, .05], [.43, .043]]) { const y = (lo(s) + hi(s)) / 2, at = (a, b) => F.at(s + a / 1.1, y + b); p.color('#f1f7ff').pbr(.2, 0, 2.6); k.disc(p, L, at, R, N(26, 10), { off: .007 }); p.color('#101215').pbr(.08, .4); k.disc(p, L, at, R * .8, N(26, 10), { off: .0085 }); p.color('#eef5ff').pbr(.1, 0, 1.8); k.disc(p, L, at, R * .5, N(18, 8), { off: .01 }); }
    p.color('#ff8a1a').pbr(.3, 0, .8); lamp(k, F, .1, .17, s => lerp(lo(s), hi(s), .3), s => lerp(lo(s), hi(s), .75), { off: .0075 });
    if (hq) { p.color('#101114').pbr(.5, .2); for (const s of [1, -1]) for (let i = 0; i < 3; i++) { const z = 1.42 - i * .085, x = s * .3, P = (dx, dz, h) => { const X = x + dx, Z = z + dz; return [X, k.cap(X, Z) + h, Z]; }; p.quad2(P(-.12, .012, .004), P(.12, .012, .004), P(.12, -.045, .014), P(-.12, -.045, .014)); } }
    // tail
    const th = s => B.rim(s) - .05, tl = s => th(s) - .07 - .11 * Math.pow(clamp((s - .05) / .15, 0, 1), .6);
    p.color('#3d0506').pbr(.06, .2); lamp(k, B, .08, .46, tl, th, { off: .004 }); for (const [s, dy] of [[.25, 0], [.38, 0]]) { const y = (tl(s) + th(s)) / 2 + dy, at = (a, b) => B.at(s + a / 1.05, y + b); p.color('#ff2a18').pbr(.2, 0, .6); k.disc(p, L, at, .056, N(24, 9), { off: .007 }); p.color('#4a0708').pbr(.08, .2); k.disc(p, L, at, .046, N(24, 9), { off: .0085 }); br.color('#fff'); k.disc(br, L, at, .036, N(20, 8), { off: .01 }); } p.color('#ff8a1a').pbr(.2, 0, .4); lamp(k, B, .11, .165, s => lerp(tl(s), th(s), .25), s => lerp(tl(s), th(s), .8), { off: .008 });
    p.color('#120d0c').pbr(.8); k.patch(p, L, B.strip(.6, .6, .634, .642), N(20, 7), 1, { ...wide, off: .0025 }); p.color('#0b0c0d').pbr(.5, .1); k.patch(p, L, B.strip(.25, .24, .67, .84), N(12, 5), 2, { ...wide, off: .003 }); k.patch(p, L, B.strip(.5, .58, .175, .35), N(24, 8), N(3, 2), { ...wide, off: .003 }); br.color('#fff'); k.patch(br, H, (u, v) => H.end(lerp(-.16, .16, u), 1.262 + v * .012, false), 6, 1, { ...wide, off: .013 });
    // roof wing on two stands
    const wy = z => k.roof(0, z), z0 = -1.36, W = N(16, 7), sec = [[.11, .0], [.03, .026], [-.12, .03], [-.21, .042], [-.2, .03], [-.1, .012], [.04, .002]], rs = []; for (let i = 0; i <= W; i++) { const t = i / W * 2 - 1, d = Math.pow(Math.abs(t), 4) * .055; rs.push(sec.map(([z, h]) => [t * .62, wy(z0 + .05) + .03 + h - d, z0 + z + Math.abs(t) ** 3 * .05])); } bd.color('#000'); bd.loft(rs, true, true, false, false); for (const s of [1, -1]) { const e = rs[s > 0 ? W : 0]; for (let i = 1; i < e.length - 1; i++) bd.quad2(e[0], e[i], e[i + 1], e[0]); bd.box(s * .4, wy(z0) - .03, z0 + .02, .02, .075, .1); }
  },
};

// Door lettering and shut lines. Same layout as livery.js: flanks 0-1024, top view 1024-1984, 426.7 px per metre.
const PX = 2048 / 4.8;
function taxiArt(size) {
  const c = cv(size, size), x = c.getContext('2d'); x.scale(size / 2048, size / 2048); const Y = '#ffc600'; x.fillStyle = Y; x.fillRect(0, 0, 2048, 2048);
  const T = (s, px, py, size, col, font = TC, w = 900, sp = 0) => { x.save(); x.font = `${w} ${size}px ${font}`; x.letterSpacing = sp + 'px'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = col; x.fillText(s, px + sp / 2, py); x.restore(); };
  const seam = f => { x.lineCap = x.lineJoin = 'round'; x.strokeStyle = 'rgba(255,236,170,.55)'; x.lineWidth = 2; x.save(); x.translate(1.6, 1.6); x.beginPath(); f(); x.stroke(); x.restore(); x.strokeStyle = 'rgba(28,16,0,.92)'; x.lineWidth = 2.8; x.beginPath(); f(); x.stroke(); };
  for (const right of [0, 1]) {
    x.save(); x.beginPath(); x.rect(0, right * 512, 2048, 512); x.clip(); const X = z => right ? 1024 + z * PX : 1024 - z * PX, V = y => right * 512 + (1 - y / 1.2) * 512, P = (z, y) => [X(z), V(y)], M = (z, y) => x.moveTo(...P(z, y)), L = (z, y) => x.lineTo(...P(z, y)), C = (a, b, z, y) => x.quadraticCurveTo(...P(a, b), ...P(z, y));
    const g = x.createLinearGradient(0, V(.5), 0, V(.16)); g.addColorStop(0, 'rgba(60,30,0,0)'); g.addColorStop(1, 'rgba(60,30,0,.28)'); x.fillStyle = g; x.fillRect(0, V(.5), 2048, V(.1) - V(.5));
    seam(() => { M(.86, .98); C(.90, .7, .87, .5); C(.85, .3, .8, .235); L(-.04, .235); C(-.09, .235, -.085, .3); L(-.09, 1.0); }); seam(() => { M(-.04, .235); L(-.74, .235); C(-.84, .25, -.875, .42); C(-.92, .62, -1.02, .7); C(-1.1, .78, -1.1, 1.0); });
    seam(() => { M(1.76, .545); C(1.86, .56, 1.9, .66); }); seam(() => { M(-1.69, .56); C(-1.8, .57, -1.85, .72); }); if (!right) seam(() => { x.roundRect(...P(-1.5, .79).map((q, i) => q - [32, 30][i]), 64, 58, 12); });
    // front door: fleet badge and name; rear door: owner-driver mark and plate number, as the rules ask
    const fd = X(.39), rd = X(-.45); x.fillStyle = '#111'; x.beginPath(); x.arc(fd, V(.70), 40, 0, 7); x.fill(); T(tr('taxi.luck'), fd, V(.70) + 2, 54, Y, LUB, 400); T(tr('taxi.team'), fd, V(.555), 47, '#111', TC, 900, 3); T(tr('taxi.cab'), fd, V(.435), 38, '#111', LAT, 900, 4);
    x.strokeStyle = '#111'; x.lineWidth = 5; x.strokeRect(rd - 66, V(.685) - 36, 132, 72); T(tr('taxi.private'), rd, V(.685) + 3, 54, '#111'); T(tr('taxi.plate'), rd, V(.535) + 2, 48, '#111', LAT, 900, 3); T(tr('taxi.fare'), X(.06) + (X(.4) - X(.06)) * 1.0, V(.31), 34, '#c4122b'); T(tr('taxi.hero'), X(-.4), V(.33), 30, '#5a2e14');
    x.fillStyle = '#111'; x.fillRect(0, V(.262), 2048, 5); x.restore();
  }
  { const X = z => 1024 + z * PX, V = u => 1504 - u * PX; const g = (z, u) => [X(z), V(u)]; for (const s of [1, -1]) { seam(() => { x.moveTo(...g(.8, s * .71)); x.quadraticCurveTo(...g(1.5, s * .70), ...g(1.98, s * .56)); }); seam(() => { x.moveTo(...g(-1.5, s * .66)); x.lineTo(...g(-2.13, s * .64)); }); x.strokeStyle = 'rgba(90,50,0,.22)'; x.lineWidth = 9; x.beginPath(); x.moveTo(...g(.9, s * .36)); x.quadraticCurveTo(...g(1.5, s * .34), ...g(2.0, s * .25)); x.stroke(); }
    x.save(); x.translate(X(1.36), V(0)); x.rotate(-Math.PI / 2); x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, 92, 0, 7); x.fill(); x.lineWidth = 7; x.strokeStyle = '#111'; x.stroke(); T(tr('taxi.number'), 0, 9, 124, '#111', LAT); x.restore(); }
  const t = canvasTex(c); t.flipY = false; return t;
}
// Lit things: roof lamp, the red 空車 board behind the windscreen, and the plate number on the rear glass.
function taxiLit() { const c = cv(256, 256), x = c.getContext('2d'); x.fillStyle = '#fff3c4'; x.fillRect(0, 0, 256, 104); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#c4122b'; x.font = `900 78px ${LAT}`; x.fillText(tr('taxi.roof'), 128, 58, labelWidth(246)); x.fillStyle = '#080303'; x.fillRect(0, 104, 256, 88); x.fillStyle = '#ff3a22'; x.font = `900 74px ${TC}`; x.fillText(tr('taxi.empty'), 128, 150, labelWidth(246)); x.fillStyle = '#050607'; x.fillRect(0, 192, 256, 64); x.fillStyle = '#b9bcb8'; x.font = `700 46px ${LAT}`; x.fillText(tr('taxi.plate'), 128, 226, labelWidth(246)); const t = canvasTex(c); return new THREE.MeshStandardMaterial({ map: t, emissive: '#fff', emissiveMap: t, emissiveIntensity: .9, roughness: .35 }); }
function taxiLitGeo({ H, roof }) {
  const g = new Geo(), z = -.18, y = roof(0, z) + .02, A = [0, .62, 1, .98], W = [.02, .9, .04, .96]; const f = (w, h, d) => [[-w, h, d], [w, h, d]], b0 = f(.27, y, .085), b1 = f(.235, y + .135, .05); const q = (p, s) => [p[0], p[1], z + p[2] * s];
  g.quad(q(b0[0], 1), q(b0[1], 1), q(b1[1], 1), q(b1[0], 1), A).quad(q(b0[1], -1), q(b0[0], -1), q(b1[0], -1), q(b1[1], -1), A).quad(q(b1[0], 1), q(b1[1], 1), q(b1[1], -1), q(b1[0], -1), W).quad(q(b0[1], 1), q(b0[1], -1), q(b1[1], -1), q(b1[1], 1), W).quad(q(b0[0], -1), q(b0[0], 1), q(b1[0], 1), q(b1[0], -1), W);
  const tag = (x0, x1, y0, y1, fr, [u0, v0, u1, v1]) => { for (let i = 0; i < 6; i++) { const P = (k, y) => { const p = H.end(lerp(x0, x1, k / 6), y, fr), n = H.nrm(p); return p.map((v, i) => v + n[i] * .011); }, a = P(i, y0), b = P(i + 1, y0), c = P(i + 1, y1), d = P(i, y1), U = k => lerp(u0, u1, fr ? k / 6 : 1 - k / 6); fr ? g.quad(a, b, c, d, [U(i), v0, U(i + 1), v1]) : g.quad(b, a, d, c, [U(i + 1), v0, U(i), v1]); } };
  tag(-.6, -.36, 1.0, 1.062, true, [0, .25, 1, .59]); tag(-.17, .17, 1.05, 1.1, false, [0, 0, 1, .25]);
  return g.build();
}
export const BODIES = {
  sedan: { make: hq => build(SEDAN, hq), art: taxiArt, slot: '#101010', metal: .04, lit: taxiLit, litGeo: taxiLitGeo, wheel: .9, rim: { rimS: ['#dfe3e8', .2, 1, 0, 'brushed'], rimB: ['#aeb4bb', .26, .95, 0, 'brushed'] }, track: [.782, 1.38, .782, -1.31], size: [1.95, 4.5], plate: [.63, .5], exh: [.47, .25] },
  hatch: { make: hq => build(HATCH, hq), wheel: .88, rim: { rimS: ['#d9a94e', .24, 1, 0, 'brushed'], rimB: ['#a67a2c', .3, .95, 0, 'brushed'] }, track: [.79, 1.28, .79, -1.24], size: [1.9, 3.95], plate: [.755, .5], exh: [.36, .25] },
};
