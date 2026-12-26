import { labelWidth } from './locale.js';
const { t: tr } = MGI18N;
// Hand-drawn wraps. Canvas layout (2048x2048): left flank 0-512, right flank 512-1024, top view 1024-1984.
import { THREE, cv, canvasTex, RNG, TC, LUB, KAI, LAT } from './core.js';
const S = 2048 / 4.8; // px per metre along the car

function peony(x, cx, cy, r, tone, rnd) {
  x.save(); x.translate(cx, cy); x.rotate(rnd() * 6.3);
  const [a, b, c] = tone; for (let k = 0; k < 3; k++) { const n = 9 - k * 2, R = r * (1 - k * .28); for (let i = 0; i < n; i++) { x.save(); x.rotate(i / n * Math.PI * 2 + k * .35); const g = x.createRadialGradient(R * .3, 0, 0, R * .45, 0, R * .75); g.addColorStop(0, c); g.addColorStop(.55, b); g.addColorStop(1, a); x.fillStyle = g; x.strokeStyle = 'rgba(120,0,40,.35)'; x.lineWidth = r * .02; x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(R * .35, -R * .55, R * .95, -R * .5, R * .98, -R * .12); x.quadraticCurveTo(R * .86, 0, R * .98, R * .14); x.bezierCurveTo(R * .95, R * .5, R * .35, R * .55, 0, 0); x.fill(); x.stroke(); x.restore(); } }
  for (let i = 0; i < 16; i++) { const t = rnd() * 6.3, q = rnd() * r * .16; x.fillStyle = i % 2 ? '#ffd23c' : '#f59a00'; x.beginPath(); x.arc(Math.cos(t) * q, Math.sin(t) * q, r * .035, 0, 7); x.fill(); } x.restore();
}
function leaf(x, cx, cy, r, t) { x.save(); x.translate(cx, cy); x.rotate(t); const g = x.createLinearGradient(0, 0, r, 0); g.addColorStop(0, '#0d5a35'); g.addColorStop(1, '#49a868'); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(r * .5, -r * .42, r, 0); x.quadraticCurveTo(r * .5, r * .42, 0, 0); x.fill(); x.strokeStyle = 'rgba(210,255,200,.55)'; x.lineWidth = r * .03; x.beginPath(); x.moveTo(0, 0); x.lineTo(r * .92, 0); x.stroke(); x.restore(); }
function floral(x, w, h, seed) {
  const r = RNG(seed); x.fillStyle = '#c4122b'; x.fillRect(0, 0, w, h); const T = [['#ff6f9f', '#ffb3cb', '#fff3f6'], ['#ffd9e4', '#fff', '#ffe9b0'], ['#f0478a', '#ff8fb8', '#ffe0ea'], ['#7a4fd0', '#b79bf0', '#f0e8ff']]; const pts = [];
  for (let i = 0; i < 900 && pts.length < w * h / 21000; i++) { const R = r.r(62, 118), px = r.r(0, w), py = r.r(0, h); if (pts.every(p => Math.hypot(p[0] - px, p[1] - py) > (p[2] + R) * .82)) pts.push([px, py, R]); }
  for (const [px, py, R] of pts) for (let k = 0; k < 6; k++) { const t = r() * 6.3; leaf(x, px + Math.cos(t) * R * .7, py + Math.sin(t) * R * .7, R * r.r(.7, 1.05), t + r.r(-.5, .5)); }
  for (const [px, py, R] of pts) peony(x, px, py, R, T[r.i(4)], r); for (let i = 0; i < w * h / 9000; i++) { const px = r.r(0, w), py = r.r(0, h); x.fillStyle = '#ffd964'; for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(px + Math.cos(k * 1.257) * 6, py + Math.sin(k * 1.257) * 6, 5, 0, 7); x.fill(); } x.fillStyle = '#e8590c'; x.beginPath(); x.arc(px, py, 4, 0, 7); x.fill(); }
}
function clouded(x, w, h, seed) {
  const r = RNG(seed); const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#d9a441'); g.addColorStop(1, '#e8c98b'); x.fillStyle = g; x.fillRect(0, 0, w, h); const pts = [];
  for (let i = 0; i < 1600 && pts.length < w * h / 9500; i++) { const R = r.r(34, 74), px = r.r(0, w), py = r.r(0, h); if (pts.every(p => Math.hypot(p[0] - px, (p[1] - py) * 1.25) > (p[2] + R) * .96)) pts.push([px, py, R]); }
  for (const [px, py, R] of pts) { const n = 9, sh = []; for (let i = 0; i < n; i++) { const t = i / n * 6.283; const q = R * r.r(.72, 1.08); sh.push([px + Math.cos(t) * q * 1.18, py + Math.sin(t) * q * .82]); } const path = k => { x.beginPath(); for (let i = 0; i <= n; i++) { const a = sh[i % n], b = sh[(i + 1) % n]; const ax = px + (a[0] - px) * k, ay = py + (a[1] - py) * k, bx = px + (b[0] - px) * k, by = py + (b[1] - py) * k; i ? x.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2) : x.moveTo((ax + bx) / 2, (ay + by) / 2); } x.closePath(); };
    x.fillStyle = '#1d140c'; path(1); x.fill(); x.fillStyle = '#a06a24'; path(.74); x.fill(); x.fillStyle = 'rgba(217,164,65,.55)'; x.beginPath(); x.ellipse(px + R * .12, py - R * .1, R * .45, R * .3, .2, 0, 7); x.fill(); x.fillStyle = '#1d140c'; x.beginPath(); x.arc(px - R * .1, py + R * .1, R * .1, 0, 7); x.fill(); }
}
const txt = (x, s, px, py, size, col, font = LAT, w = 900, max = 320) => { x.save(); x.translate(px, py); x.font = `${w} ${size}px ${font}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = col; x.fillText(s, 0, 0, labelWidth(max)); x.restore(); };
function stickers(x, list, px, py) { for (const [t, bg, fg] of list) { x.font = `900 26px ${TC}`; const w = x.measureText(t).width + 22; x.fillStyle = bg; x.fillRect(px, py, w, 36); x.fillStyle = fg; x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillText(t, px + 11, py + 19); py += 42; } }
const SP = [[tr('paint.pork'), '#fff', '#c4122b'], [tr('paint.hero'), '#5a2e14', '#ffe9c9'], [tr('paint.stirFry'), '#ffd400', '#111']];

// each entry: paint colours, plus side(ctx, fwd) with x increasing toward the nose, and top(ctx) nose at right
export const LIVERY = {
  leopard: { a: '#d9a441', b: '#0c0c0d', num: tr('paint.leopardNo'), numCol: '#fff', side(x) { clouded(x, 2048, 512, 5); }, top(x) { clouded(x, 2048, 960, 9); }, over(x) { txt(x, tr('paint.leopard'), 1240, 250, 150, '#fff', LUB, 400); } },
  magpie: { a: '#0f46c9', b: '#07080c', num: tr('paint.magpieNo'), numCol: '#fff', side(x) { x.fillStyle = '#0b3fc4'; x.fillRect(0, 0, 2048, 512); x.fillStyle = '#06070b'; x.beginPath(); x.moveTo(1380, 0); x.lineTo(2048, 0); x.lineTo(2048, 512); x.lineTo(1640, 512); x.quadraticCurveTo(1500, 200, 1380, 0); x.fill(); x.fillStyle = '#f4f6fa'; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(0, 330 + i * 34); x.lineTo(700 - i * 60, 300 + i * 40); x.lineTo(680 - i * 60, 314 + i * 40); x.lineTo(0, 350 + i * 34); x.fill(); } x.fillStyle = '#e0301e'; x.beginPath(); x.moveTo(1310, 0); x.lineTo(1368, 0); x.quadraticCurveTo(1490, 200, 1628, 512); x.lineTo(1590, 512); x.quadraticCurveTo(1430, 200, 1310, 0); x.fill(); },
    top(x) { x.fillStyle = '#0b3fc4'; x.fillRect(0, 0, 2048, 960); x.fillStyle = '#06070b'; x.beginPath(); x.moveTo(2048, 0); x.lineTo(1380, 0); x.quadraticCurveTo(1560, 480, 1380, 960); x.lineTo(2048, 960); x.fill(); x.fillStyle = '#e0301e'; x.beginPath(); x.moveTo(1310, 0); x.lineTo(1368, 0); x.quadraticCurveTo(1548, 480, 1368, 960); x.lineTo(1310, 960); x.quadraticCurveTo(1490, 480, 1310, 0); x.fill(); x.fillStyle = '#f4f6fa'; x.fillRect(0, 430, 1100, 22); x.fillRect(0, 508, 1100, 22); }, over(x) { txt(x, tr('paint.magpie'), 1050, 220, 130, '#fff', LUB, 400, 155); } },
  bear: { a: '#141416', b: '#070708', num: 'V', numCol: '#111', side(x) { x.fillStyle = '#121214'; x.fillRect(0, 0, 2048, 512); x.fillStyle = '#f3efe4'; x.beginPath(); x.moveTo(520, 512); x.lineTo(1000, 40); x.lineTo(1130, 40); x.lineTo(640, 512); x.fill(); x.fillStyle = '#c8362a'; x.beginPath(); x.moveTo(690, 512); x.lineTo(1170, 40); x.lineTo(1196, 40); x.lineTo(716, 512); x.fill(); },
    top(x) { x.fillStyle = '#121214'; x.fillRect(0, 0, 2048, 960); x.fillStyle = '#f3efe4'; x.beginPath(); x.moveTo(1990, 130); x.lineTo(1500, 440); x.quadraticCurveTo(1440, 480, 1500, 520); x.lineTo(1990, 830); x.lineTo(1990, 690); x.lineTo(1640, 480); x.lineTo(1990, 270); x.fill(); }, over(x) { txt(x, tr('paint.bear'), 1330, 270, 92, '#f3efe4', LUB, 400); } },
  taxi: { a: '#ffb300', b: '#101010', num: tr('paint.taxiNo'), numCol: '#111', side(x) { x.fillStyle = '#ffae00'; x.fillRect(0, 0, 2048, 512); for (let j = 0; j < 2; j++)for (let i = 0; i < 64; i++) { if ((i + j) % 2) continue; x.fillStyle = '#111'; x.fillRect(i * 32, 326 + j * 32, 32, 32); } }, top(x) { x.fillStyle = '#ffae00'; x.fillRect(0, 0, 2048, 960); for (let j = 0; j < 4; j++)for (let i = 0; i < 64; i++) { if ((i + j) % 2) continue; x.fillStyle = '#111'; x.fillRect(i * 32, 416 + j * 32, 32, 32); } }, over(x) { txt(x, tr('paint.taxi'), 1140, 218, 130, '#111', LAT); txt(x, tr('paint.fare'), 1500, 232, 54, '#c4122b', TC); } },
  floral: { a: '#c4122b', b: '#f2c14e', num: tr('paint.floralNo'), numCol: '#fff', side(x) { floral(x, 2048, 512, 3); }, top(x) { floral(x, 2048, 960, 12); }, over() { } },
  jade: { a: '#0c8a6a', b: '#0a0d0c', num: tr('paint.jadeNo'), numCol: '#fff', side(x) { const g = x.createLinearGradient(0, 0, 2048, 0); g.addColorStop(0, '#04382c'); g.addColorStop(1, '#17b58c'); x.fillStyle = g; x.fillRect(0, 0, 2048, 512); x.strokeStyle = 'rgba(220,255,240,.7)'; for (let i = 0; i < 9; i++) { x.lineWidth = 3 + i % 3 * 4; x.beginPath(); for (let k = 0; k <= 60; k++) { const q = k / 60 * 2048; x.lineTo(q, 330 + i * 18 + Math.sin(q * .004 + i * .5) * 60); } x.stroke(); } }, top(x) { const g = x.createLinearGradient(0, 0, 2048, 0); g.addColorStop(0, '#04382c'); g.addColorStop(1, '#17b58c'); x.fillStyle = g; x.fillRect(0, 0, 2048, 960); }, over(x) { txt(x, tr('paint.jade'), 1100, 230, 100, '#fff', LUB, 400, 248); } },
};
const cache = {};
export function liveryTexture(id, size = 2048) {
  const key = id + size; if (cache[key]) return cache[key]; const L = LIVERY[id]; const c = cv(size, size), x = c.getContext('2d'); x.scale(size / 2048, size / 2048);
  const clip = (y, h, f) => { x.save(); x.beginPath(); x.rect(0, y, 2048, h); x.clip(); x.translate(0, y); f(); x.restore(); };
  for (const right of [0, 1]) clip(right * 512, 512, () => {
    x.save(); if (!right) { x.translate(2048, 0); x.scale(-1, 1); } L.side(x); x.restore(); // art runs nose-right on the right flank, nose-left on the left flank
    // text is always drawn unmirrored: remap positions
    const mx = q => right ? q : 2048 - q; const ox = { save: () => x.save(), restore: () => x.restore() };
    const P = new Proxy(x, { get(t, k) { if (k === 'translate') return (a, b) => t.translate(mx(a), b); const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; }, set(t, k, v) { t[k] = v; return true; } }); L.over(P);
    if (L.num !== 'V') { const nx = mx(880), ny = 235; x.fillStyle = L.numCol === '#fff' ? 'rgba(10,10,12,.92)' : '#fff'; x.beginPath(); x.arc(nx, ny, 84, 0, 7); x.fill(); txt(x, L.num, nx, ny + 8, 118, L.numCol === '#fff' ? '#fff' : '#111', LAT, 900, 150); }
    stickers(x, SP, right ? 330 : 1560, 190);
  });
  clip(1024, 1024, () => { L.top(x); if (L.num !== 'V') { x.save(); x.translate(760, 480); x.rotate(Math.PI / 2); x.fillStyle = L.numCol === '#fff' ? 'rgba(10,10,12,.9)' : '#fff'; x.beginPath(); x.arc(0, 0, 120, 0, 7); x.fill(); txt(x, L.num, 0, 10, 165, L.numCol === '#fff' ? '#fff' : '#111', LAT, 900, 210); x.restore(); } });
  const t = canvasTex(c); t.flipY = false; return cache[key] = t;
}
const plates = {}; export function plateTexture(s) { if (plates[s]) return plates[s]; const c = cv(384, 160), x = c.getContext('2d'); x.fillStyle = '#f2f2ee'; x.fillRect(0, 0, 384, 160); x.strokeStyle = '#222'; x.lineWidth = 5; x.strokeRect(8, 8, 368, 144); x.fillStyle = '#111'; x.font = `700 96px ${LAT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, 192, 88, 336); return plates[s] = canvasTex(c); }
