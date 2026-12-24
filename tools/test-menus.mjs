// Menu, locked-car and help layouts: nothing off screen, no two controls on top of each other, no name broken over lines or cut off.
//   node tools/test-menus.mjs 0 1280x720 960x540 …     (0 = mouse, 1 = touch); screenshots go to out/m_<size>_<name>.png
import http from 'http'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright'), root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const mt = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const p = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(p.endsWith('/') ? p + 'index.html' : p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': mt[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); }); await new Promise(r => srv.listen(0, r));
const [touch, ...sizes] = process.argv.slice(2), t = touch === '1', dim = s => { const [width, height] = s.split('x').map(Number); return { width, height }; }; let bad = 0; const fail = (...a) => { bad++; console.log('FAIL', ...a); };
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: dim(sizes[0]), hasTouch: t, isMobile: t })).newPage(); p.on('pageerror', e => fail('page error', e.message));
await p.addInitScript(() => localStorage.setItem('rush.settings', JSON.stringify({ quality: 'low' }))); fs.mkdirSync(path.join(root, 'out'), { recursive: true });
await p.goto(`http://localhost:${srv.address().port}/index.html`); await p.waitForFunction(() => window.__rush && __rush.state === 'menu', null, { timeout: 90000 }); await p.waitForTimeout(400); await p.keyboard.press('Enter');
await p.waitForFunction(() => { const e = document.getElementById('menu'); return e.classList.contains('on') && +getComputedStyle(e).opacity > .98; }, null, { timeout: 20000 }).catch(() => fail('the menu never came up'));
const check = async (z, n) => {
  const o = await p.evaluate(() => {
    const box = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && +s.opacity > .1 && s.display !== 'none' ? r : null; }, d = document.querySelector('dialog[open]');
    const L = [...(d || document.getElementById('menu')).querySelectorAll('button,#mTierNote,#mStages,#mCar,#mStats')].map(e => [e.id || e.textContent.trim().slice(0, 8), box(e), e]).filter(x => x[1]), out = []; if (L.length < (d ? 1 : 12)) out.push('only ' + L.length + ' controls found');
    for (const [n, r] of L) if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push('off screen: ' + n + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round));
    if (!d) for (const e of document.querySelectorAll('#mStages b,#mStages em,#plateName,#mModes b,#mTier button,#mGo span,#mGo small')) { if (!box(e) || !e.textContent.trim()) continue; const g = document.createRange(); g.selectNodeContents(e); const ys = [...g.getClientRects()].filter(r => r.width > 1).map(r => (r.top + r.bottom) / 2), fs = parseFloat(getComputedStyle(e).fontSize); if (Math.max(...ys) - Math.min(...ys) > fs * .8) out.push('broken over lines: ' + e.textContent.trim().slice(0, 12)); const h = e.closest('button,#plate'), hb = h && h.getBoundingClientRect(), tb = g.getBoundingClientRect(); if (hb && (tb.bottom > hb.bottom + 1 || tb.top < hb.top - 1 || tb.right > hb.right + 1)) out.push('outside its button: ' + e.textContent.trim().slice(0, 12)); if (e.scrollWidth > e.clientWidth + 2 && e.clientWidth) out.push('cut off: ' + e.textContent.trim().slice(0, 12)); }
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const [a, A, x] = L[i], [c, B, y] = L[j]; if (x.contains(y) || y.contains(x)) continue; const w = Math.min(A.right, B.right) - Math.max(A.left, B.left), h = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top); if (w > 2 && h > 2) out.push(`overlap: ${a} / ${c} ${Math.round(w)}x${Math.round(h)}`); } return out;
  }); if (o.length) fail(z, n, o.join(' | ')); else console.log('ok  ', z, n); await p.screenshot({ path: path.join(root, `out/m_${z}_${n}.png`) });
};
for (const z of sizes) {
  await p.setViewportSize(dim(z)); await p.evaluate(() => { __rush.ui.setCar(0); }); await p.waitForTimeout(500); await check(z, 'menu');
  await p.evaluate(() => { __rush.ui.setCar(1); }); await p.waitForTimeout(300); if (!await p.evaluate(() => document.getElementById('mGo').classList.contains('lock'))) fail(z, 'the second car is not shown as locked'); await check(z, 'locked');
  await p.evaluate(() => document.getElementById('dlgHelp').showModal()); await p.waitForTimeout(300); await check(z, 'help'); await p.evaluate(() => document.getElementById('dlgHelp').close());
}
console.log(bad ? bad + ' problems' : 'all passed'); await b.close(); srv.close(); process.exit(bad ? 1 : 0);
