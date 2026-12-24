// Spectators. person() returns one figure to be drawn with world.js instances(); its material gives every instance its own
// colours, build and movement, so a whole row costs one draw call per figure type.
import { THREE, Geo, MAT, propMaterial, clamp, lerp } from './core.js';

// slots: which palette recolours a vertex per instance. 0 keeps its own colour
const TOP = 1, PANTS = 2, HAIR = 3, SKIN = 4, COAT = 5, UMB = 6, FLORAL = 7, HELMET = 8;
const PAL = {
  [TOP]: ['#c8372d', '#e7e3d8', '#2c5c9e', '#e0a92e', '#2f8068', '#d8698f', '#39404c', '#7a5aa8', '#6fa9c9', '#b9552b'],
  [PANTS]: ['#262b36', '#3b4d6b', '#5c5140', '#1d1f23', '#4d5a4a', '#77706a'],
  [COAT]: ['#f3cf3a', '#ef8fb0', '#7fc4e8', '#a9dcb4', '#e9ecee', '#b79be0'],
  [UMB]: ['#cf2f55', '#eab52a', '#2a9fb8', '#e9e9e6', '#2b3a63', '#5e9a4d', '#1d1f25', '#d9722c'],
  [FLORAL]: ['#7b2f59', '#2f4f7e', '#8f2f2f', '#326a5b', '#5a4a86'],
  [HELMET]: ['#d8342c', '#f0efe9', '#6fb3a0', '#2b66b0', '#f09bb8', '#e8b62a']
};
const LOOKS = { // o.top as the stages pass it -> outfit and pose; anything else is picked from the colour
  '#2b5fb0': 'ama umbrella', '#d8d4c8': 'coat film', '#7a1f2a': 'coatrider wave', '#e8e8e8': 'student umbrella', '#ffb300': 'girl cheer', '#c4122b': 'uncle cheer',
  '#c9402e': 'guy cheer', '#e8e2d2': 'ama wave', '#2f5d8a': 'hiker film', '#d9a441': 'girl cheer',
  '#e8442e': 'guy cheer', '#f4b61c': 'hiker film', '#2f7fd0': 'student cheer', '#f2efe6': 'ama umbrella', '#24a07a': 'rider wave', '#d85a9a': 'girl tea', '#3a3f48': 'student umbrella', '#8a5ad0': 'uncle behind'
};
const ANY = ['guy wave', 'girl film', 'uncle tea', 'student cheer', 'ama behind', 'rider wave', 'hiker tea'];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(q => q / l); };
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

class Figure {
  constructor(o) { this.g = new Geo(); this.f = []; this.o = o; this.n = 0; this.bounce = 0; this.rate = 2; }
  // everything added since the last call belongs to this slot; move = [amount(x,y,z), pivotX, pivotY] swings it
  end(slot, move, shade) { const p = this.g.p, c = this.g.c; for (let i = this.n; i < p.length / 3; i++) { const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]; let k = .8 + .2 * clamp(y / 1.2, 0, 1); if (y < .82) k *= .68 + .32 * clamp(Math.abs(x) / .11, 0, 1); if (shade) k *= shade(x, y, z); for (let j = 0; j < 3; j++) c[i * 3 + j] *= k; this.f.push(slot + clamp(k, 0, 1) * .9, move ? move[0](x, y, z) : 0, move ? move[1] : 0, move ? move[2] : 0); } this.n = p.length / 3; return this; }
  mat(hex, rough, layer) { this.g.color(hex).pbr(rough); if (layer) this.g.tex(layer); return this; }
  // rings along y: [y, half width, half depth, z offset]; fold wrinkles the cloth a little
  body(rows, seg = 8, fold = 0) { this.g.loft(rows.map(([y, w, d, z = 0], j) => Array.from({ length: seg }, (_, i) => { const a = i / seg * 6.2832, q = 1 + fold * Math.sin(a * 3 + j * 1.9); return [Math.sin(a) * w * q, y, Math.cos(a) * d * q + z]; })), true, true); return this; }
  // tapered tube through points; r is a radius or [across, front-back]
  tube(pts, r, seg = 6) {
    this.g.loft(pts.map((p, i) => { const T = unit(sub(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)])), R = Math.abs(T[2]) > .85 ? [0, 1, 0] : [0, 0, 1], A = unit(cross(T, R)), B = cross(A, T), [ra, rb] = Array.isArray(r[i]) ? r[i] : [r[i], r[i]]; return Array.from({ length: seg }, (_, k) => { const a = k / seg * 6.2832, s = Math.sin(a) * ra, c = Math.cos(a) * rb; return [p[0] + A[0] * s + B[0] * c, p[1] + A[1] * s + B[1] * c, p[2] + A[2] * s + B[2] * c]; }); }), true, true); return this;
  }
}

const SK = '#dba985', HY = 1.49; // chin height
const headR = [[0, .036, .036, .032], [.035, .066, .074, .014], [.085, .081, .09, .004], [.15, .086, .098, 0], [.215, .074, .087, -.006], [.262, .002, .002, -.01]];

function head(F, kind) {
  const g = F.g, o = F.o; F.mat(SK, .55, 'plastic').tube([[0, 1.4, -.012], [0, 1.53, .004]], [.05, .046]).end(SKIN, null, () => .74);
  F.mat(SK, .52, 'plastic').body(headR.map(([y, w, d, z]) => [HY + y, w, d, z]), 8); g.tri(...[[-.013, 1.592, .093], [.013, 1.592, .093], [0, 1.6, .117]].map(v => g.v(...v, 0, -.3, .95))); g.tri(...[[0, 1.6, .117], [.013, 1.592, .093], [0, 1.64, .094]].map(v => g.v(...v, .6, .2, .75))); g.tri(...[[-.013, 1.592, .093], [0, 1.6, .117], [0, 1.64, .094]].map(v => g.v(...v, -.6, .2, .75))); F.end(SKIN, null, (x, y, z) => z < 0 ? .85 : y < 1.52 ? .82 : 1);
  const patch = (x, y, w, h, z, tilt = 0) => g.quad([x - w, y - h - tilt, z - (x < 0 ? .008 : 0)], [x + w, y - h + tilt, z - (x > 0 ? .008 : 0)], [x + w, y + h + tilt, z - (x > 0 ? .008 : 0)], [x - w, y + h - tilt, z - (x < 0 ? .008 : 0)]);
  F.mat('#17110e', .25, 'plastic'); for (const s of [1, -1]) patch(s * .034, 1.628, .0115, .0115, .094); F.mat('#2a1d16', .8, 'plastic'); for (const s of [1, -1]) patch(s * .035, 1.657, .018, .0034, .0945, s * -.0008); F.end(0);
  const mask = kind === 'rider' || kind === 'coatrider'; if (mask) { F.mat('#9ec7d8', .85, 'fabric').g.loft([1.505, 1.545, 1.6].map((y, j) => Array.from({ length: 6 }, (_, i) => { const a = (i / 5 - .5) * 2.7, r = [.074, .087, .1][j]; return [Math.sin(a) * r * .93, y, Math.cos(a) * r + [.012, .012, .002][j]]; })), false, true); F.end(0); }
  else { F.mat(F.cheer ? '#6d1f1d' : '#a5524a', .5, 'plastic'); const mw = F.cheer ? [.012, .026, 1.545, 1.566] : [.011, .023, 1.552, 1.561]; g.quad([-mw[0], mw[2], .0945], [mw[0], mw[2], .0945], [mw[1], mw[3], .0925], [-mw[1], mw[3], .0925]); F.end(0); for (const s of [1, -1]) F.mat(SK, .55, 'plastic').g.quad2([s * .079, 1.597, .012], [s * .094, 1.6, -.012], [s * .096, 1.65, -.014], [s * .08, 1.648, .012]); F.end(SKIN, null, () => .9); }
  // hair: a shell with a hairline that drops from forehead to nape
  const shell = (r, front, side, back, top, seg = 8, rows = 3, lump = 0) => g.loft(Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: seg }, (_, i) => { const a = i / seg * 6.2832, c = Math.cos(a), rim = c > 0 ? lerp(side, front, c ** 1.4) : lerp(side, back, (-c) ** .8), q0 = Math.sin(j / rows * 1.5708), y = lerp(rim, top, q0), k = j === rows ? .001 : Math.pow(1 - q0 ** 2.6, .4545), q = 1 + (j ? lump : lump * .4) * Math.sin(a * 4 + j * 2.4); return [Math.sin(a) * (.086 + r) * k * q, y, (c * (.098 + r + (c < 0 ? .014 : 0)) - .004) * k * q]; })), true, true);
  const hair = (hex) => F.mat(hex, .48, 'brushed');
  if (kind === 'ama') { F.mat('#8d8a86', .8, 'stone'); shell(.03, 1.688, 1.63, 1.55, 1.802, 11, 4, .075); F.end(HAIR, null, (x, y) => y < 1.6 ? .7 : 1); }
  else if (kind === 'uncle') { hair('#6e6a66'); shell(.006, 1.715, 1.63, 1.56, 1.765); F.end(HAIR); }
  else if (kind === 'girl') { hair(o.hair); shell(.012, 1.69, 1.6, 1.5, 1.78, 9); F.end(HAIR); hair(o.hair).g.loft([[1.7, .086, -.03], [1.55, .1, -.045], [1.24, .08, -.088]].map(([y, w, z]) => Array.from({ length: 7 }, (_, i) => { const a = i / 7 * 6.2832; return [Math.sin(a) * w, y, Math.cos(a) * .05 + z]; })), true, false); F.end(HAIR, null, (x, y) => y < 1.4 ? .8 : 1); }
  else if (kind === 'coat') { hair(o.hair); shell(.006, 1.69, 1.64, 1.6, 1.77, 8, 2); F.end(HAIR); }
  else { hair(o.hair); const hat = mask || kind === 'guy' || kind === 'hiker'; if (hat) g.loft([[1.55, .08, .09], [1.7, .093, .105]].map(([y, w, d]) => Array.from({ length: 7 }, (_, i) => { const a = 1.25 + i / 6 * 3.78; return [Math.sin(a) * w, y, Math.cos(a) * d - .004]; })), false, true); else shell(.012, 1.695, 1.61, 1.535, 1.78, 9); F.end(HAIR); }
  if (mask) { // 西瓜皮: half-shell helmet with a short peak and chin strap
    F.mat('#e9e9e4', .16, 'plastic'); shell(.031, 1.692, 1.668, 1.64, 1.812, 10, 3); F.end(HELMET); F.mat('#16181b', .3, 'plastic'); g.loft([[.128, 1.694, 0], [.182, 1.678, 0]].map(([r, y]) => Array.from({ length: 6 }, (_, i) => { const a = (i / 5 - .5) * 1.9; return [Math.sin(a) * r * .84, y - Math.abs(a) * .006, Math.cos(a) * r - .004]; })), false, false); g.loft([[.182, 1.678, 0], [.128, 1.69, 0]].map(([r, y]) => Array.from({ length: 6 }, (_, i) => { const a = (i / 5 - .5) * 1.9; return [Math.sin(a) * r * .84, y - Math.abs(a) * .006, Math.cos(a) * r - .004]; })), false, false); for (const s of [1, -1]) g.quad2([s * .104, 1.66, .012], [s * .104, 1.66, -.006], [s * .03, 1.487, .03], [s * .03, 1.487, .045]); F.end(0);
  }
  if (kind === 'guy' || kind === 'hiker') { const hk = kind === 'hiker'; F.mat(hk ? '#b8a27c' : '#2a3140', .85, 'fabric'); shell(.016, 1.695, 1.685, 1.67, 1.79, 9, 3); if (hk) for (const f of [false, true]) g.loft([[.108, 1.702], [.182, 1.668]].map(([r, y]) => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * 6.2832; return [Math.sin(a) * r * .93, y, Math.cos(a) * r - .004]; })), true, f); else for (const f of [false, true]) g.loft([[.1, 1.7], [.19, 1.682]].map(([r, y]) => Array.from({ length: 5 }, (_, i) => { const a = (i / 4 - .5) * 1.5; return [Math.sin(a) * r * .84, y - Math.abs(a) * .008, Math.cos(a) * r]; })), false, f); F.end(hk ? 0 : TOP, null, () => hk ? 1 : .8); }
}

function arm(F, s, E, H, st) { // st: sleeve 0 none, .5 short, 1 long
  const S = [s * .163, 1.352, 0], d = unit(sub(H, E)), at = q => [H[0] + d[0] * q, H[1] + d[1] * q, H[2] + d[2] * q]; const mv = st.move && st.move(S, E, H);
  const w = st.wide || 1; if (st.sleeve) { F.mat(st.hex, st.rough ?? .85, st.layer || 'fabric'); const long = st.sleeve > .7; const s1 = [s * .085, 1.388, 0], s2 = mix3(S, E, .16); F.tube(long ? [s1, S, s2, E, mix3(E, H, .92)] : [s1, S, s2, mix3(S, E, .64)], long ? [.03, .05, .058 * w, .052 * w, .047 * w] : [.03, .05, .06, .063], 5); F.end(st.slot, mv, st.shade); }
  const a0 = st.sleeve > .7 ? mix3(E, H, .84) : st.sleeve ? mix3(S, E, .5) : S; F.mat(SK, .55, 'plastic'); const up = st.sleeve > .7 ? [a0] : [a0, E], ur = st.sleeve > .7 ? [.027] : [st.sleeve ? .042 : .047, .037]; if (!st.sleeve) { up.unshift([s * .1, 1.385, 0], [s * .15, 1.36, 0]); ur.unshift(.03, .046); }
  F.tube([...up, H, at(.055), at(.112)], [...ur, .026, [.038, .02], [.016, .012]], 5); F.end(SKIN, mv); if (st.floral) { F.mat('#7b2f59', .85, 'fabric').tube([mix3(E, H, -.02), mix3(E, H, .45), mix3(E, H, .93)], [.047, .045, .035]); F.end(FLORAL, mv); }
  return { S, mv, tip: at(.05), d };
}

function legs(F, kind, slot, hex) {
  const bare = kind === 'uncle' || kind === 'coat' || kind === 'girl', g = F.g; if (kind !== 'coat') F.mat(hex, .88, 'fabric').body([[.765, .095, .08], [.84, .15, .106], [.95, .14, .1]], 8); F.end(slot, null, () => .8);
  for (const s of [1, -1]) {
    const f = s > 0 ? .03 : -.035, kn = [s * .098, .47, f + .035], an = [s * .108, .085, f - .012], hip = [s * .072, .87, 0];
    if (bare) { if (kind !== 'coat') F.mat(hex, .88, 'fabric').tube([hip, [kn[0], .5, kn[2] - .004]], [.086, .09], 5); F.end(slot); F.mat(SK, .55, 'plastic').tube([[kn[0], .56, kn[2] - .008], kn, mix3(kn, an, .35).map((v, i) => i === 2 ? v - .014 : v), an], [.052, .05, .052, .031], 5); F.end(SKIN); }
    else { F.mat(hex, .88, 'fabric').tube([hip, mix3(hip, kn, .5), kn, [an[0], .06, an[2]]], [.086, .081, .062, .058], 5); F.end(slot); }
    const foot = (h, w, z0, z1) => g.loft([[z0, .8, .8], [lerp(z0, z1, .4), 1, 1], [z1 - .03, .85, .55], [z1, .45, .3]].map(([z, a, b]) => [[1, 0], [.95, .6], [0, 1], [-.95, .6], [-1, 0]].map(([x, y]) => [an[0] + x * w * a, .008 + y * h * b, an[2] + z])), true, true, true, true);
    if (kind === 'uncle' || kind === 'coat') { // 藍白拖
      F.mat('#eceae2', .6, 'plastic').g.box(an[0], 0, an[2] + .05, .092, .024, .25, 'b'); F.end(0); F.mat(SK, .55, 'plastic'); g.at(0, .018, 0); foot(.062, .036, -.055, .155); g.at(); F.end(SKIN); F.mat('#2458b8', .4, 'plastic').g.loft([.055, .125].map(z => [[-.048, .02], [-.034, .066], [.034, .066], [.048, .02]].map(([x, y]) => [an[0] + x, y - (z > .1 ? .014 : 0), an[2] + z])), false, false); F.end(0);
    } else { const dark = kind === 'student' || kind === 'ama'; F.mat(dark ? '#1b1a1c' : '#e4e1da', .5, 'plastic'); foot(.085, .044, -.07, .18); F.end(0); }
  }
}

export function person(o) {
  let look = o.look || LOOKS[o.top]; if (!look) { let h = 7; for (const c of o.top + (o.umb || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; look = ANY[h % ANY.length]; } let [kind, pose] = look.split(' '); if (o.umb && !look.startsWith('coat')) pose = 'umbrella';
  const F = new Figure(o), g = F.g, coat = kind === 'coat' || kind === 'coatrider', K = coat ? 'coat' : kind; F.cheer = pose === 'cheer';
  legs(F, K, kind === 'student' ? 0 : PANTS, kind === 'student' ? '#1f2a47' : o.pants);
  // ---- torso
  const fat = kind === 'uncle' ? 1 : 0, wom = kind === 'girl'; const T = [[.8, .178, .13], [.93, .163 + fat * .012, .12 + fat * .03, fat * .02], [1.06, (wom ? .138 : .152) + fat * .018, .112 + fat * .036, fat * .026], [1.22, .168, .122, .006], [1.335, .162, .1], [1.415, .082, .07, -.004]];
  let st = { sleeve: .5, slot: TOP, hex: o.top };
  if (coat) { F.mat(o.umb || '#f3cf3a', .24, 'plastic').body([[.5, .262, .2], [.8, .22, .172], [1.2, .192, .15], [1.335, .174, .118], [1.415, .1, .088]], 10, .03); F.end(COAT, null, (x, y) => y < .6 ? .9 : 1); st = { sleeve: 1, slot: COAT, hex: o.umb || '#f3cf3a', rough: .24, layer: 'plastic', wide: 1.25 };
    if (kind === 'coat') { F.mat(st.hex, .24, 'plastic'); const hood = [[1.37, .098, .096, -.012], [1.48, .1, .11, -.01], [1.64, .12, .13, -.014], [1.76, .092, .112, -.014], [1.808, .02, .05, -.014]]; for (const f of [true, false]) g.loft(hood.map(([y, w, d, z], j) => Array.from({ length: 8 }, (_, i) => { const a = .78 + i / 7 * (6.2832 - 1.56), e = f ? 1 : .97; return [Math.sin(a) * w * e, y, Math.cos(a) * d * e + z + (i === 0 || i === 7 ? .012 : 0)]; })), false, f); F.end(COAT, null, () => .95); } }
  else if (kind === 'ama') { F.mat('#7b2f59', .85, 'fabric').body(T, 8, .02); F.end(FLORAL); st = { sleeve: .5, slot: FLORAL, hex: '#7b2f59' }; }
  else if (kind === 'uncle') { F.mat('#efece4', .88, 'fabric').body(T.slice(0, 4).concat([[1.33, .152, .1]]), 8, .015); F.end(0); F.mat(SK, .55, 'plastic').body([[1.3, .16, .1], [1.36, .148, .086], [1.42, .078, .062, -.004]], 8); F.end(SKIN); F.mat('#efece4', .88, 'fabric'); for (const s of [1, -1]) for (const z of [1, -1]) { const a = [s * .092, 1.325, z * .1], b = [s * .09, 1.425, z * .004]; z * s > 0 ? g.quad([a[0] - .032, a[1], a[2]], [a[0] + .032, a[1], a[2]], [b[0] + .032, b[1], b[2]], [b[0] - .032, b[1], b[2]]) : g.quad2([a[0] + .032, a[1], a[2]], [a[0] - .032, a[1], a[2]], [b[0] - .032, b[1], b[2]], [b[0] + .032, b[1], b[2]]); } F.end(0); F.mat('#c9d9df', .95, 'fabric').tube([[-.085, 1.2, .135], [-.075, 1.38, .08], [0, 1.45, -.062], [.075, 1.38, .08], [.09, 1.12, .15]], [[.03, .012], [.03, .016], [.03, .02], [.03, .016], [.03, .012]], 5); F.end(0); st = { sleeve: 0 }; }
  else if (kind === 'student') { F.mat('#e9e9e6', .85, 'fabric').body(T, 8, .02); F.end(0); st = { sleeve: .5, slot: 0, hex: '#e9e9e6' }; const bx = .215; F.mat('#3f6b3c', .9, 'fabric').g.box(bx, .72, -.015, .075, .25, .3); g.box(bx + .042, .8, -.015, .012, .17, .3, ''); F.mat('#34582f', .9, 'fabric'); for (const z of [1, -1]) { const p = [[bx - .02, .95, z * .1], [.075, 1.19, z * .138], [-.02, 1.33, z * .118], [-.085, 1.425, z * .03]]; for (let i = 0; i < 3; i++) { const [a, b] = [p[i], p[i + 1]]; g.quad2([a[0] - .02, a[1] - .014, a[2]], [a[0] + .02, a[1] + .014, a[2]], [b[0] + .02, b[1] + .014, b[2]], [b[0] - .02, b[1] - .014, b[2]]); } } F.end(0); }
  else { F.mat(o.top, .85, 'fabric').body(T, 8, .02); F.end(TOP, null, (x, y) => y < .86 ? .85 : 1); if (kind === 'rider') { st.sleeve = 1; st.wide = 1.12; F.mat('#d8d8d2', .5, 'plastic'); for (const [a, b] of [[[.82, .136], [1.06, .12]], [[1.06, .12], [1.23, .137]], [[1.23, .137], [1.39, .09]]]) g.quad([-.006, a[0], a[1]], [.006, a[0], a[1]], [.006, b[0], b[1]], [-.006, b[0], b[1]]); F.end(0); } if (kind === 'hiker') { F.mat('#3b4652', .85, 'fabric').g.box(0, .98, -.2, .27, .4, .15); g.box(0, 1.02, -.285, .2, .2, .05); for (const s of [1, -1]) g.loft([[1.05, .125], [1.25, .136], [1.39, .07], [1.36, -.12]].map(([y, z]) => [[s * .1 - .02 * s, y, z], [s * .1 + .022 * s, y, z]]), false, s > 0); F.end(0); } }
  { const n0 = g.p.length; head(F, kind); for (let i = n0; i < g.p.length; i += 3) { g.p[i] *= 1.08; g.p[i + 1] = 1.468 + (g.p[i + 1] - HY) * 1.08; g.p[i + 2] = g.p[i + 2] * 1.08 + .006; } } // a slightly large head reads better from the road
  // ---- pose: elbow and wrist targets on the +x side, mirrored for the other arm
  const rest = [[.232, 1.1, -.02], [.246, .875, .05]], m = (a, s) => [a[0] * s, a[1], a[2]]; const swing = (amp, elbow) => (S, E, H) => { const P = elbow ? E : S, d = sub(H, P), L = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; return [(x, y, z) => amp * clamp(((x - P[0]) * d[0] + (y - P[1]) * d[1] + (z - P[2]) * d[2]) / L * 2.5, 0, 1), P[0], P[1]]; };
  if (kind === 'ama') st.floral = true; const A = (s, E, H, move) => arm(F, s, m(E, s), m(H, s), { ...st, move }), hold = a => a.mv && [() => a.mv[0](...a.tip), a.mv[1], a.mv[2]];
  if (pose === 'umbrella') {
    const a = A(1, [.225, 1.12, .06], [.13, 1.2, .24]); A(-1, ...rest); const h = a.tip, top = [.05, 2.03, .06], c = mix3(h, top, -.1); F.mat('#b9bdc0', .3, 'brushed').tube([mix3(h, top, .02), top], [.008, .007], 4); F.mat('#22242a', .5, 'plastic').tube([c, mix3(h, top, .07)], [.014, .014], 4); F.end(0);
    F.mat(o.umb, .34, 'plastic'); for (const f of [true, false]) g.loft((f ? [[.55, -.25], [.37, -.082], [.003, .012]] : [[.545, -.25], [.003, -.02]]).map(([r, y], j) => Array.from({ length: 16 }, (_, i) => { const e = i % 2 ? .93 : 1, a = i / 16 * 6.2832; return [top[0] + Math.sin(a) * r * (!j ? e : 1), top[1] + y + (i % 2 && !j ? .022 : 0), top[2] + Math.cos(a) * r * (!j ? e : 1)]; })), true, f); F.end(UMB, null, (x, y, z) => .9 + .1 * Math.cos(Math.atan2(x - top[0], z - top[2]) * 8)); F.rate = 1.1;
  } else if (pose === 'film') {
    for (const s of [1, -1]) A(s, [.215, 1.15, .11], [.075, 1.405, .29]); F.mat('#15171b', .2, 'plastic').g.box(0, 1.44, .335, .155, .078, .009); F.end(0); g.color('#bcd4ff').pbr(.2, 0, 1.1); g.quad([.071, 1.446, .3295], [-.071, 1.446, .3295], [-.071, 1.512, .3295], [.071, 1.512, .3295]); g.color('#fff3d6').pbr(.2, 0, 2.2); g.quad([.05, 1.492, .3405], [.062, 1.492, .3405], [.062, 1.504, .3405], [.05, 1.504, .3405]); F.end(0); F.rate = 1.2;
  } else if (pose === 'cheer') {
    const mv = swing(.24, false); F.bounce = .035; F.rate = 7.5; const a = A(1, [.33, 1.52, .05], [.27, 1.76, .1], mv); A(-1, [.345, 1.5, .03], [.3, 1.74, .09], mv); if (o.stick) { g.color(o.stick).pbr(.35, 0, 3.2); const t = a.tip; F.tube([[t[0] + .01, t[1] - .05, t[2]], [t[0] - .03, t[1] + .3, t[2] + .05], [t[0] - .032, t[1] + .32, t[2] + .053]], [.017, .021, .004], 5); F.end(0, hold(a)); }
  } else if (pose === 'wave') {
    const a = A(1, [.385, 1.45, .05], [.37, 1.68, .09], swing(.42, true)); F.rate = 6; if (coat) A(-1, [.25, 1.12, .03], [.16, 1.0, .19]); else A(-1, ...rest); if (o.stick) { g.color(o.stick).pbr(.35, 0, 3.2); const t = a.tip; F.tube([[t[0], t[1] - .05, t[2]], [t[0] - .02, t[1] + .3, t[2] + .04]], [.017, .02], 5); F.end(0, hold(a)); }
  } else if (pose === 'tea') {
    const a = A(1, [.23, 1.11, .03], [.12, 1.2, .21]); A(-1, ...rest); const [x, y, z] = [a.tip[0] - .012, a.tip[1] - .055, a.tip[2] + .035]; F.mat('#b98352', .25, 'plastic').g.cyl(x, y, z, .031, .037, .085, 8); F.mat('#2a1a12', .3, 'plastic').g.cyl(x, y, z, .0325, .034, .028, 8, false); F.mat('#f1ede4', .3, 'plastic').g.cyl(x, y + .085, z, .038, .039, .03, 8); F.mat('#e0458a', .4, 'plastic').tube([[x, y + .1, z], [x - .008, y + .19, z - .012]], [.007, .007], 4); F.end(0); F.rate = 1.3;
  } else { for (const s of [1, -1]) A(s, [.255, 1.13, -.09], [.06, 1.0, -.165]); F.rate = 1; }
  if (kind === 'ama') for (let i = 1; i < g.p.length; i += 3) g.p[i] *= .94; const P = g.p, I = []; for (let i = 0; i < g.i.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => P.slice(g.i[i + k] * 3, g.i[i + k] * 3 + 3)); if (Math.hypot(...cross(sub(b, a), sub(c, a))) > 2e-6) I.push(g.i[i], g.i[i + 1], g.i[i + 2]); } g.i = I;
  const geo = g.build(); geo.setAttribute('aFig', new THREE.Float32BufferAttribute(F.f, 4)); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, F.bounce, F.rate); geo.userData.mat = peopleMaterial; return geo;
}

// ---- material: the shared prop surface plus per-instance palette, build and motion
const vec = h => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };
const pals = Object.entries(PAL).map(([s, l]) => `const vec3 pal${s}[${l.length}]=vec3[${l.length}](${l.map(vec).join(',')});`).join('\n');
const pick = Object.entries(PAL).map(([s, l]) => `if(sl==${s}) vColor.rgb=pal${s}[int(fract(h3*${(+s * 2.7 + 1).toFixed(1)})*${l.length}.)]*fk;`).join(' else ');
const cache = new Map();
export function peopleMaterial(like) {
  const key = MAT.detail + '|' + (like?.envMapIntensity ?? 1); if (cache.has(key)) return cache.get(key); const m = propMaterial(), base = m.onBeforeCompile, det = MAT.detail; m.envMapIntensity = like?.envMapIntensity ?? 1;
  m.onBeforeCompile = s => {
    base(s); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aFig; flat varying int vSlot; flat varying float vWho;\n${pals}`).replace('#include <project_vertex>', `
#ifdef USE_INSTANCING
      { float h=fract(sin(dot(floor(instanceMatrix[3].xz*8.),vec2(12.9898,78.233)))*43758.5453), h2=fract(h*61.7), h3=fract(h*379.3), h4=fract(h*1931.1), t=uSunT.w; int sl=int(aFig.x+.001); float fk=fract(aFig.x)/.9; vSlot=sl; vWho=h;
        ${pick} else if(sl==${SKIN}) vColor.rgb*=mix(vec3(.72,.66,.6),vec3(1.08),h2); else if(sl==${HAIR}) vColor.rgb*=mix(vec3(.6),vec3(1.9,1.45,1.15),h4*h4);
        float a=aFig.y*sin(t*uv.y*(.8+.4*h2)+h*6.283); vec2 pv=aFig.zw, d=transformed.xy-pv; float c=cos(a), s=sin(a); transformed.xy=pv+vec2(c*d.x-s*d.y,s*d.x+c*d.y);
        float up=smoothstep(.05,.6,position.y); transformed.y+=up*uv.x*abs(sin(t*uv.y*.5+h4*6.283)); transformed.xz+=vec2(sin(t*1.2+h2*6.283),sin(t*.9+h4*6.283))*.011*position.y*position.y;
        transformed.xz*=mix(mix(.9,1.17,h4),1.,smoothstep(1.36,1.5,position.y)); transformed.y*=mix(.93,1.05,h2); }
#endif
#include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nflat varying int vSlot; flat varying float vWho;').replace('float dirt=clamp(', 'float dirt=0.*clamp(').replace('#include <alphamap_fragment>', `
      { int sl=vSlot; vec3 q=vOp; if(sl==${FLORAL}){ vec2 f=(abs(vOn.z)>abs(vOn.x)?q.xy:q.zy)*15.; float fw=fwidth(q.y)*15.; vec2 id=floor(f); float n=fract(sin(dot(id,vec2(41.3,17.7))+vWho*9.)*917.3), n2=fract(n*37.); vec2 o=fract(f)-.5-(vec2(n,n2)-.5)*.42; float r=length(o)/((.86+.14*cos(atan(o.y,o.x)*5.+n*6.))*(.62+.38*n2)); vec3 fl=n>.6?vec3(.7,.16,.24):n>.28?vec3(.72,.66,.6):vec3(.66,.42,.2); vec3 cc=mix(diffuseColor.rgb,fl,smoothstep(.4,.33,r)); cc=mix(cc,vec3(.9,.65,.1),smoothstep(.12,.08,length(o))); diffuseColor.rgb=mix(cc,mix(diffuseColor.rgb,vec3(.7,.4,.3),.35),smoothstep(.5,1.4,fw)); }
        if(sl==${TOP}||sl==${PANTS}||sl==${FLORAL}||sl==${COAT}||sl==0&&vMat.x>.8){ float fo=vnoise(vec2((q.x-q.z)*13.+q.y*4.,q.y*7.+vWho*30.)); diffuseColor.rgb*=.74+.42*fo; }
        if(sl==${COAT}){ float fr=1.-abs(dot(normalize(vViewPosition),normalize(vNormal))); diffuseColor.rgb=mix(mix(diffuseColor.rgb,vec3(.12,.12,.15),.42),diffuseColor.rgb*1.15,smoothstep(.1,.75,fr)); }
        if(sl==${SKIN}&&q.y>1.5&&q.z>.03){ vec2 ck=vec2(abs(q.x)-.054,q.y-1.578)*vec2(26.,32.); diffuseColor.rgb*=mix(vec3(1.),vec3(1.06,.8,.76),exp(-dot(ck,ck))*.8); } }
      #include <alphamap_fragment>`);
  };
  m.customProgramCacheKey = () => 'people' + det; cache.set(key, m); return m;
}
