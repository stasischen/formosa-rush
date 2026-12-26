// Time trial, saved record and ghost: node tools/test-timetrial.mjs <stage 0-2> <car 0-5> <output prefix> 0 <quality 0-2> time
import { watchScores } from './check-scores.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';import http from 'http';import fs from 'fs';import path from 'path';import {fileURLToPath} from 'url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');const mt={'.html':'text/html','.js':'text/javascript','.css':'text/css'};
const srv=http.createServer((q,r)=>{const p=path.join(root,decodeURIComponent(q.url.split('?')[0]));fs.readFile(p.endsWith('/')?p+'index.html':p,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':mt[path.extname(p)]||'text/html'});r.end(d)})});await new Promise(r=>srv.listen(0,r));
const [,,si='0',ci='0',pre='e2e/a',times='1,8,20',q='1',mode='single']=process.argv;const W=+(process.env.W||1280),H=+(process.env.H||720);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'],...(process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY,bypass:'localhost,127.0.0.1'}}:{})});const c=await b.newContext({viewport:{width:W,height:H},ignoreHTTPSErrors:true,hasTouch:!!process.env.TOUCH,isMobile:!!process.env.TOUCH});const p=await c.newPage();
const standalone = process.env.STANDALONE === '1';
const checkScores = await watchScores(p, standalone);
p.on('console',m=>{const t=m.text();if(!/GPU stall|unable to serialize/i.test(t))console.log('['+m.type()+']',t.slice(0,900))});p.on('pageerror',e=>console.log('PAGEERR',e.message,(e.stack||'').slice(0,500)));
await p.addInitScript(({q})=>{globalThis.__noLoop=1;try{localStorage.setItem('rush.settings',JSON.stringify({quality:['low','medium','high'][q]}))}catch{}},{q:+q});
await p.goto('http://localhost:'+srv.address().port+'/');const t0=Date.now();await p.waitForFunction(()=>window.__rush,null,{timeout:400000}).catch(()=>console.log('BOOT TIMEOUT'));console.log('boot ms',Date.now()-t0);
await p.evaluate(()=>{for(let i=0;i<3;i++)__rush.tick(.016,{steer:0,gas:0,brake:0})});if(process.env.MENU){await p.screenshot({path:pre+'_title.png'});await p.keyboard.press('Enter');await p.waitForTimeout(700);await p.evaluate(()=>__rush.tick(.016,{steer:0,gas:0,brake:0}));await p.screenshot({path:pre+'_menu.png'})}
await p.evaluate(async({si,ci,mode})=>{await __rush.begin({mode,car:ci,stage:si});__rush.startRace()},{si:+si,ci:+ci,mode});
const r=await p.evaluate(async()=>{const R=__rush,g=R.race;const sv=R.post.render;R.post.render=()=>{};R.stage.prerender=()=>{};g.live=null;const log=[];const ot=R.ui.toast.bind(R.ui);R.ui.toast=(a,b,c)=>{log.push(g.t.toFixed(1)+' '+a+' '+b);ot(a,b,c)};let bad=0,slow=0,oor=0,n=0,maxLat=0,nan=0,lastPos=0,ch=0;const dt=1/60;const c0=performance.now();while(R.state!=='results'&&n<30000){const p=g.p,tr=g.trk;const la=tr.at(p.loc.s+8+p.speed*.42,0),tl0=tr.line[la.i];let tl=tl0;for(const o of [...g.traffic,...g.rivals]){const d=((o.total-p.total)%tr.length+tr.length*1.5)%tr.length-tr.length/2;if(d>0&&d<12+p.speed*.9&&o.v<p.speed+2&&Math.abs(o.lat-tl)<(o.w||1)+1.9)tl=o.lat>0?o.lat-(o.w||1)-2.3:o.lat+(o.w||1)+2.3}const e=((((p.yaw-Math.atan2(la.x-la.tz*tl-p.x,la.z+la.tx*tl-p.z)+Math.PI)%(Math.PI*2))+Math.PI*2)%(Math.PI*2))-Math.PI;const vt=tr.vmax[tr.at(p.loc.s+6+p.speed*.3).i];const k=tr.k[la.i];R.tick(dt,{steer:Math.max(-1,Math.min(1,e*3)),gas:p.speed<vt?1:0,brake:p.speed>vt+3?1:0,drift:Math.abs(k)>1/60&&p.speed>18&&!p.drift,nitro:p.nitro>.35&&vt>60,assist:.2});maxLat=Math.max(maxLat,Math.abs(p.loc.lat)-p.loc.hw);if(!isFinite(p.x+p.z+p.nitro))nan++;{const h=Math.sin(p.yaw)*p.loc.tx+Math.cos(p.yaw)*p.loc.tz;if(h<0&&g.t>5){bad=(bad||0)+dt}if(p.speed<6&&g.t>5)slow+=dt}const ps=g.places();if(ps!==lastPos){ch++;lastPos=ps}n++;if(n%400===0)await new Promise(r=>setTimeout(r))}R.post.render=sv;return{bad:bad.toFixed(1),slow:slow.toFixed(1),state:R.state,frames:n,msPerFrame:((performance.now()-c0)/n).toFixed(2),finish:g.p.finish,laps:g.p.lapT.map(x=>x.toFixed(1)),pos:g.pos,posChanges:ch,score:g.score,maxOver:maxLat.toFixed(2),nan,rows:g.results().map(r=>r.pos+r.name+' '+r.time.toFixed(1)),log:log.slice(0,14),mem:R.renderer.info.memory}});console.log(JSON.stringify(r,null,1));await p.waitForTimeout(500);await p.screenshot({path:pre+'_res.png'});
assert.equal(r.state, 'results');
assert.equal(r.laps.length, 3);
const shown = await p.locator('#rFacts dd').first().textContent();
const [minutes, seconds, hundredths] = shown.split(/[:.]/).map(Number);
const displayed = minutes * 6000 + seconds * 100 + hundredths;
assert.equal(displayed, Math.round(r.finish * 100));
const score = Math.round(displayed / 10);
const expected = +si === 0 && !standalone ? [['formosa-rush', score, {board:'main'}]] : [];
await checkScores(expected);
console.log({shown, score, submissions: expected.length});
if(process.env.EVAL)console.log(JSON.stringify(await p.evaluate(process.env.EVAL)));
console.log('saved',await p.evaluate(()=>{const v=JSON.parse(localStorage.getItem('rush.best.'+__rush.stage.def.id));return v&&[v.t,v.car,v.rec.length]}));
await p.evaluate(async()=>{await __rush.begin({mode:'time',car:0,stage:+__rush.race.si});__rush.startRace()});console.log('ghost',await p.evaluate(()=>[!!__rush.race.ghost,__rush.race.ghost?.length,__rush.race.best,__rush.race.rivals.length]));
// Abandon the next run with the saved ghost on track.
await p.evaluate(() => {
  __rush.post.render = () => {};
  __rush.race.live = null;
  for (let i=0; i<360; i++) __rush.tick(1/60, {steer:0, gas:1, brake:0});
  if (__rush.race.state !== 'race' || !__rush.race.ghost) throw Error('expected active ghost run');
  __rush.ui.on.quit();
});
await p.waitForFunction(() => __rush.state === 'menu');
await checkScores(expected);
await b.close();srv.close();
