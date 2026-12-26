import './locale.js';
const { t: tr } = MGI18N;
// Instrument cluster: brushed-metal rev counter with a lit sweep, digital speed and a gear window.
// The face is painted once per size; only the light, needle and digits are redrawn.
const T = Math.PI * 2, A0 = Math.PI * .64, SW = Math.PI * 1.28, MAX = 9, RED = 7.8, C = 100;
const F = '"Barlow Condensed","Overpass","Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
const ang = v => A0 + SW * v / MAX, px = (a, r) => C + Math.cos(a) * r, py = (a, r) => C + Math.sin(a) * r;
const GX = 157, GY = 158, GR = 29; // gear window
const ring = (x, R, w, a, b, s) => { x.lineWidth = w; x.strokeStyle = s; x.beginPath(); x.arc(C, C, R, a, b); x.stroke(); };
const disc = (x, X, Y, R, f) => { x.fillStyle = f; x.beginPath(); x.arc(X, Y, R, 0, T); x.fill(); };
function metal(x, X, Y) { const g = x.createConicGradient(-2.2, X, Y); for (const [k, c] of [[0, '#f4f7f8'], [.09, '#8b9599'], [.2, '#3b4347'], [.34, '#aeb7ba'], [.42, '#59646a'], [.55, '#1d2327'], [.7, '#7d878c'], [.8, '#2c3338'], [.92, '#c3cbce'], [1, '#f4f7f8']]) g.addColorStop(k, c); return g; }
function face(S, lite) {
  const o = document.createElement('canvas'); o.width = o.height = Math.round(200 * S); const x = o.getContext('2d'); x.scale(S, S); let g;
  const well = (X, Y, R) => { disc(x, X, Y, R + 1.2, '#06090a'); g = x.createLinearGradient(X, Y - R, X, Y + R); g.addColorStop(0, '#050708'); g.addColorStop(.55, '#0d1215'); g.addColorStop(1, '#1b2327'); disc(x, X, Y, R, g); };
  // housing
  g = x.createRadialGradient(C, C + 2, 88, C, C + 2, 100); g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); disc(x, C, C, 100, g);
  disc(x, C, C, 97, metal(x, C, C)); disc(x, C, C, 94.4, '#040606'); disc(x, C, C, 93.4, '#0b1012');
  // circular-brushed dial with two light sweeps
  g = x.createRadialGradient(C, C, 40, C, C, 93); g.addColorStop(0, '#222b30'); g.addColorStop(.7, '#151b1f'); g.addColorStop(1, '#090c0e'); disc(x, C, C, 92.6, g);
  for (let r = 50; r < 92; r += .55) ring(x, r, .35, 0, T, `rgba(${Math.sin(r * 91.7) > 0 ? '255,255,255' : '0,0,0'},${(.02 + .07 * Math.abs(Math.sin(r * 37.3))).toFixed(3)})`);
  g = x.createConicGradient(-.4, C, C); for (const [k, a] of [[0, 0], [.1, .13], [.2, 0], [.46, 0], [.58, .17], [.7, 0], [1, 0]]) g.addColorStop(k, `rgba(214,232,240,${a})`); disc(x, C, C, 92.6, g);
  // scale
  ring(x, 89, 4.6, A0 - .012, ang(MAX) + .012, '#020303'); ring(x, 89, 3.4, ang(0), ang(RED), 'rgba(226,238,242,.13)'); ring(x, 89, 3.4, ang(RED), ang(MAX), '#7d1016');
  const sub = lite ? 2 : 5; for (let i = 0; i <= MAX * sub; i++) { const v = i / sub, a = ang(v), big = i % sub === 0, hot = v >= RED - .01; x.lineCap = 'butt'; x.lineWidth = big ? (lite ? 3.4 : 2.5) : 1.1; x.strokeStyle = hot ? '#ff3b35' : big ? '#f3f6f6' : 'rgba(226,236,240,.6)'; x.beginPath(); x.moveTo(px(a, 84.5), py(a, 84.5)); x.lineTo(px(a, big ? 74.5 : 79.5), py(a, big ? 74.5 : 79.5)); x.stroke(); }
  if (!lite) { x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `italic 600 15px ${F}`; for (let i = 0; i <= MAX; i++) { const a = ang(i); x.fillStyle = i >= RED ? '#ff5049' : '#e6ecee'; x.fillText(i, px(a, 65.2), py(a, 65.2) + .8); } }
  // speed well and gear window
  const R = lite ? 66 : 54; disc(x, C, C, R + 2.4, metal(x, C, C)); well(C, C, R + .6); disc(x, GX, GY, GR + 4.5, 'rgba(0,0,0,.55)'); disc(x, GX, GY, GR + 2, metal(x, GX, GY)); well(GX, GY, GR - 1);
  // glass
  const h = document.createElement('canvas'); h.width = h.height = o.width; const y = h.getContext('2d'); y.scale(S, S); y.save(); y.beginPath(); y.arc(C, C, 92.6, 0, T); y.clip(); y.beginPath(); y.ellipse(C - 10, 26, 98, 52, -.16, 0, T); g = y.createLinearGradient(0, 4, 0, 78); g.addColorStop(0, 'rgba(255,255,255,.17)'); g.addColorStop(1, 'rgba(255,255,255,.015)'); y.fillStyle = g; y.fill(); y.restore();
  return { o, h, S, lite };
}
export class Gauge {
  constructor(canvas) { this.c = canvas; this.key = ''; this.boost = 0; }
  draw(s, force) {
    const c = this.c, S = c.width / 200, lite = c.clientWidth < 165, font = document.fonts?.check?.(`italic 600 20px "Barlow Condensed"`) ?? true; if (S < .2) return;
    const k = Math.max(0, Math.round(s.kmh || 0)), v = Math.min(1, Math.max(0, s.rpm || 0)) * 8.7, n = !!s.nitroOn, gear = s.gear === 0 ? 'N' : s.gear === -1 ? 'R' : String(s.gear ?? 'N'), hot = v > RED; const blink = hot && !this.still ? (performance.now() / 55 | 0) & 1 : 0;
    const key = [k, v.toFixed(2), gear, n, blink].join(); if (!force && key === this.key && this.f?.S === S) return; this.key = key;
    if (!this.f || this.f.S !== S || this.f.lite !== lite || this.font !== font) { this.f = face(S, lite); this.font = font; this.g = null; }
    const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.drawImage(this.f.o, 0, 0); x.setTransform(S, 0, 0, S, 0, 0);
    if (!this.g) { const mk = L => { const g = x.createConicGradient(A0 - .05, C, C); for (const [q, col] of L) g.addColorStop(q * SW / T, col); g.addColorStop(.99, L[0][1]); return g; }; this.g = [mk([[0, '#dfe9ec'], [.45, '#fff4d8'], [.7, '#ffbe3c'], [.86, '#ff5a26'], [1.05, '#ff1d25']]), mk([[0, '#7fd4ff'], [.5, '#a9f0ff'], [1.05, '#f2feff']])]; }
    const a = ang(v), G = this.g[n ? 1 : 0], tint = n ? '#7fe6ff' : hot ? '#ff2b2b' : '#ff5a2a';
    // light spill, then the bright rail
    if (v > .02) { x.lineCap = 'butt'; x.globalAlpha = .1; ring(x, 78, 18, A0, a, G); x.globalAlpha = .3; ring(x, 88, 8, A0, a, G); x.globalAlpha = 1; ring(x, 89, 3.4, A0, a, G); }
    if (blink) { x.globalAlpha = .85; ring(x, 89, 4.6, ang(RED), ang(MAX), '#ff4a42'); x.globalAlpha = 1; }
    // needle
    const r0 = lite ? 68 : 57; x.save(); x.translate(C, C); x.rotate(a); x.shadowColor = tint; x.shadowBlur = 9 * S; x.fillStyle = tint; x.beginPath(); x.moveTo(r0, -2.7); x.lineTo(90.5, -.9); x.lineTo(90.5, .9); x.lineTo(r0, 2.7); x.fill(); x.shadowBlur = 0; x.fillStyle = '#fff2ea'; x.beginPath(); x.moveTo(r0 + 2, -.8); x.lineTo(90, -.35); x.lineTo(90, .35); x.lineTo(r0 + 2, .8); x.fill(); x.restore();
    // speed: fixed digit cells, unlit zeros in front
    const z = lite ? 74 : 60, w = z * .455, d = String(k).padStart(3, '0'), lead = 3 - String(k).length, by = lite ? 121 : 114; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = `italic 600 ${z}px ${F}`;
    for (let i = 0; i < 3; i++) { x.fillStyle = i < lead ? 'rgba(220,236,242,.13)' : '#fff'; x.fillText(d[i], C - 1.5 + (i - 1) * w, by); }
    if (!lite) { x.font = `600 12.5px ${F}`; x.fillStyle = n ? '#a9f0ff' : '#aeb9bd'; x.fillText(tr('gauge.speed'), C, 132); }
    // gear
    if (hot || n) { x.lineWidth = 3; x.strokeStyle = tint; x.globalAlpha = blink || n ? 1 : .55; x.beginPath(); x.arc(GX, GY, GR + .4, 0, T); x.stroke(); x.globalAlpha = 1; }
    x.font = `italic 700 ${lite ? 46 : 42}px ${F}`; x.fillStyle = hot ? '#ff6a5c' : gear === 'R' ? '#ffc800' : '#fff'; x.fillText(gear === 'R' ? tr('gauge.reverse') : gear === 'N' ? tr('gauge.neutral') : gear, GX - 1.5, GY + (lite ? 16 : 14.5));
    x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(this.f.h, 0, 0);
  }
}
