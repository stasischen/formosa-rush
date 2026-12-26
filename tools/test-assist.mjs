// Compares driving-help levels with clumsy thumbs (full left / full right / nothing, late reactions): node tools/test-assist.mjs <stage 0-3> <car 0-5> x 0 0 race
import {chromium} from 'playwright';import http from 'http';import fs from 'fs';import path from 'path';import {fileURLToPath} from 'url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');const mt={'.html':'text/html','.js':'text/javascript','.css':'text/css'};
const srv=http.createServer((q,r)=>{const p=path.join(root,decodeURIComponent(q.url.split('?')[0]));fs.readFile(p.endsWith('/')?p+'index.html':p,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':mt[path.extname(p)]||'text/html'});r.end(d)})});await new Promise(r=>srv.listen(0,r));
const [,,si='0',ci='0',pre='e2e/a',times='1,8,20',q='1',mode='single']=process.argv;const W=+(process.env.W||1280),H=+(process.env.H||720);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'],...(process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY,bypass:'localhost,127.0.0.1'}}:{})});const c=await b.newContext({viewport:{width:W,height:H},ignoreHTTPSErrors:true,hasTouch:!!process.env.TOUCH,isMobile:!!process.env.TOUCH});const p=await c.newPage();
p.on('console',m=>{const t=m.text();if(!/GPU stall|unable to serialize/i.test(t))console.log('['+m.type()+']',t.slice(0,900))});p.on('pageerror',e=>console.log('PAGEERR',e.message,(e.stack||'').slice(0,500)));
await p.addInitScript(({q})=>{globalThis.__noLoop=1;try{localStorage.setItem('rush.settings',JSON.stringify({quality:['low','medium','high'][q]}))}catch{}},{q:+q});
await p.goto('http://localhost:'+srv.address().port+'/');const t0=Date.now();await p.waitForFunction(()=>window.__rush,null,{timeout:400000}).catch(()=>console.log('BOOT TIMEOUT'));console.log('boot ms',Date.now()-t0);
await p.evaluate(()=>{for(let i=0;i<3;i++)__rush.tick(.016,{steer:0,gas:0,brake:0})});if(process.env.MENU){await p.screenshot({path:pre+'_title.png'});await p.keyboard.press('Enter');await p.waitForTimeout(700);await p.evaluate(()=>__rush.tick(.016,{steer:0,gas:0,brake:0}));await p.screenshot({path:pre+'_menu.png'})}
const run = ({ si, ci, help, bot, mode, tier, log: want }) => (async () => {
  const R = __rush; R.settings.help = help; await R.begin({ mode, car: ci, stage: si, quick: true, tier }); const g = R.race, p = g.p, T = g.trk; R.post.render = () => { }; R.stage.prerender = () => { }; R.ui.toast = () => { }; g.live = null;
  const log = []; let hits = 0, rail = 0, n = 0, drifts = 0, held = 0, turn = 0; const col = p.collideRail.bind(p); p.collideRail = dt => { const k = p.events.length, V = p.speed; col(dt); if (p.events.length > k) { hits++; if (log.length < 14) log.push([g.t.toFixed(0), 's' + (p.loc.s / T.length).toFixed(3), 'v' + V.toFixed(0), 'hit' + p.events.at(-1)[1].toFixed(2), 'k' + T.k[p.loc.i].toFixed(3), 'lat' + p.loc.lat.toFixed(1), 'beta' + p.beta.toFixed(2), p.drift ? 'D' : ''].join(' ')); } if (p.scrape) rail += dt; }; const dt = 1 / 60, late = [];
  while (R.state !== 'results' && n < 30000) {
    const i = { steer: 0, gas: 1, brake: 0, drift: false, nitro: false };
    if (bot !== 'none') { // a thumb: aims for the middle of the road, 0.18 s late, only ever full lock
      const la = T.at(p.loc.s + 7 + p.speed * .38, 0), e = Math.atan2(Math.sin(p.yaw - Math.atan2(la.x - p.x, la.z - p.z)), Math.cos(p.yaw - Math.atan2(la.x - p.x, la.z - p.z))), off = p.loc.lat; let s = help === 'easy' ? (Math.abs(off) > 2.4 ? -Math.sign(off) : 0) : Math.abs(e) > .045 ? Math.sign(e) : 0;
      late.push(s); s = late.length > 11 ? late.shift() : 0; i.steer = s; if (s !== held) { held = s; turn++; } const k = Math.abs(T.k[T.at(p.loc.s + p.speed * .3, 0).i]); i.drift = bot === 'drift' && k > 1 / 90 && p.speed > 18; i.nitro = p.nitro > .4;
    }
    const was = p.drift; R.tick(dt, i); if (p.drift && !was) drifts++; n++; if (n % 500 === 0) await new Promise(r => setTimeout(r));
  }
  const res = g.results(), me = res.find(r => r.me); return { help, bot, tier, time: +me.time.toFixed(1), lap: me.best ? +me.best.toFixed(1) : null, score: Math.round(g.score), behind: res[1] ? +(me.time - res.find(r => !r.me).time).toFixed(1) : null, pos: me.pos, wallHits: hits, wallSec: +rail.toFixed(1), drifts, steerChanges: turn, log: want ? log : undefined, ok: isFinite(p.x + p.z) && R.state === 'results' };
})();
for (const [help, bot] of (process.env.ONLY ? JSON.parse(process.env.ONLY) : [['easy', 'none'], ['easy', 'steer'], ['easy', 'drift'], ['normal', 'steer'], ['normal', 'drift'], ['pro', 'steer']])) console.log(si, JSON.stringify(await p.evaluate(run, { si: +si, ci: +ci, help, bot, mode, tier: +(process.env.TIER || 0), log: !!process.env.LOG })));
await b.close(); srv.close();
