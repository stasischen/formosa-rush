// Drives the four-stage tour and prints the points table: node tools/test-tour.mjs 0 <car 0-5> <output prefix> 0 <quality 0-2> tour
import assert from 'node:assert/strict';
import { watchScores } from './check-scores.mjs';
import {chromium} from 'playwright';import http from 'http';import fs from 'fs';import path from 'path';import {fileURLToPath} from 'url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');const mt={'.html':'text/html','.js':'text/javascript','.css':'text/css'};
const srv=http.createServer((q,r)=>{const p=path.join(root,decodeURIComponent(q.url.split('?')[0]));fs.readFile(p.endsWith('/')?p+'index.html':p,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':mt[path.extname(p)]||'text/html'});r.end(d)})});await new Promise(r=>srv.listen(0,r));
const [,,si='0',ci='0',pre='e2e/a',times='1,8,20',q='1',mode='single']=process.argv;const W=+(process.env.W||1280),H=+(process.env.H||720);
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'],...(process.env.HTTPS_PROXY?{proxy:{server:process.env.HTTPS_PROXY,bypass:'localhost,127.0.0.1'}}:{})});const c=await b.newContext({viewport:{width:W,height:H},ignoreHTTPSErrors:true,hasTouch:!!process.env.TOUCH,isMobile:!!process.env.TOUCH});const p=await c.newPage();
const checkScores = await watchScores(p);
p.on('console',m=>{const t=m.text();if(!/GPU stall|unable to serialize/i.test(t))console.log('['+m.type()+']',t.slice(0,900))});p.on('pageerror',e=>console.log('PAGEERR',e.message,(e.stack||'').slice(0,500)));
await p.addInitScript(({q})=>{globalThis.__noLoop=1;
const ids=['taipei','jiufen','taroko'];
localStorage.setItem('rush.career',JSON.stringify({medals:{taipei:[3],jiufen:[2],taroko:[1]},open:1,cars:['magpie']}));
ids.forEach((id,i)=>localStorage.setItem('rush.best.'+id,JSON.stringify({t:67+i,car:0,rec:[]})));
try{localStorage.setItem('rush.settings',JSON.stringify({quality:['low','medium','high'][q]}))}catch{}},{q:+q});
await p.goto('http://localhost:'+srv.address().port+'/');const t0=Date.now();await p.waitForFunction(()=>window.__rush,null,{timeout:400000}).catch(()=>console.log('BOOT TIMEOUT'));console.log('boot ms',Date.now()-t0);
await p.evaluate(()=>{for(let i=0;i<3;i++)__rush.tick(.016,{steer:0,gas:0,brake:0})});if(process.env.MENU){await p.screenshot({path:pre+'_title.png'});await p.keyboard.press('Enter');await p.waitForTimeout(700);await p.evaluate(()=>__rush.tick(.016,{steer:0,gas:0,brake:0}));await p.screenshot({path:pre+'_menu.png'})}
await p.evaluate(async({si,ci,mode})=>{await __rush.begin({mode,car:ci,stage:si});__rush.startRace()},{si:+si,ci:+ci,mode});
const run=async()=>{const R=__rush,g=R.race;const sv=R.post.render;R.post.render=()=>{};R.stage.prerender=()=>{};g.live=null;const log=[];const ot=R.ui.toast.bind(R.ui);R.ui.toast=(a,b,c)=>{log.push(g.t.toFixed(1)+' '+a+' '+b);ot(a,b,c)};let bad=0,slow=0,oor=0,n=0,maxLat=0,nan=0,lastPos=0,ch=0;const dt=1/60;const c0=performance.now();while(R.state!=='results'&&n<30000){const p=g.p,tr=g.trk;const la=tr.at(p.loc.s+8+p.speed*.42,0),tl0=tr.line[la.i];let tl=tl0;for(const o of [...g.traffic,...g.rivals]){const d=((o.total-p.total)%tr.length+tr.length*1.5)%tr.length-tr.length/2;if(d>0&&d<12+p.speed*.9&&o.v<p.speed+2&&Math.abs(o.lat-tl)<(o.w||1)+1.9)tl=o.lat>0?o.lat-(o.w||1)-2.3:o.lat+(o.w||1)+2.3}const e=((((p.yaw-Math.atan2(la.x-la.tz*tl-p.x,la.z+la.tx*tl-p.z)+Math.PI)%(Math.PI*2))+Math.PI*2)%(Math.PI*2))-Math.PI;const vt=tr.vmax[tr.at(p.loc.s+6+p.speed*.3).i];const k=tr.k[la.i];R.tick(dt,{steer:Math.max(-1,Math.min(1,e*3)),gas:p.speed<vt?1:0,brake:p.speed>vt+3?1:0,drift:Math.abs(k)>1/60&&p.speed>18&&!p.drift,nitro:p.nitro>.35&&vt>60,assist:.2});maxLat=Math.max(maxLat,Math.abs(p.loc.lat)-p.loc.hw);if(!isFinite(p.x+p.z+p.nitro))nan++;{const h=Math.sin(p.yaw)*p.loc.tx+Math.cos(p.yaw)*p.loc.tz;if(h<0&&g.t>5){bad=(bad||0)+dt}if(p.speed<6&&g.t>5)slow+=dt}const ps=g.places();if(ps!==lastPos){ch++;lastPos=ps}n++;if(n%400===0)await new Promise(r=>setTimeout(r))}R.post.render=sv;return{bad:bad.toFixed(1),slow:slow.toFixed(1),state:R.state,frames:n,msPerFrame:((performance.now()-c0)/n).toFixed(2),finish:g.p.finish,laps:g.p.lapT.map(x=>x.toFixed(1)),pos:g.pos,posChanges:ch,score:g.score,maxOver:maxLat.toFixed(2),nan,rows:g.results().map(r=>r.pos+r.name+' '+r.time.toFixed(1)),log:log.slice(0,14),mem:R.renderer.info.memory}};
await p.evaluate(()=>{
  const ui=__rush.ui, show=ui.results.bind(ui);
  if(__rush.career.medal('taroko',0)!==1||__rush.career.medal('penghu',0)!==0)throw Error('legacy medals');
  if(!['taipei','jiufen','taroko'].every((id,i)=>ui._rec[id]===67+i)||ui._rec.penghu)throw Error('legacy records');
  ui.results=data=>{window.board=data;show(data)};
});
const stages=['taipei','jiufen','taroko','penghu'], sums={};
// The second leg must survive opening Settings, including the first leg's totals.
async function checkPausedLanguage() {
  const race = await p.evaluateHandle(() => {
    const R = __rush;
    R.tick(1/60, {steer:0,gas:1,brake:0});
    document.querySelector('#tPause').click();
    return R.race;
  });
  await p.locator('#pSet').click();
  const select = p.locator('#language');
  const other = await p.evaluate(() => MGI18N.lang === 'en' ? 'zh-Hant' : 'en');
  if (await select.isVisible() && await select.isEnabled()) {
    await select.selectOption(other);
    assert.fail('Language change allowed during the Jiufen leg');
  }
  assert(await p.locator('#languageNote').isVisible());
  // Even a queued change must not trigger a reload.
  await select.evaluate((el, code) => {
    el.value = code;
    el.dispatchEvent(new Event('change'));
  }, other);
  await p.locator('#dlgSet .close').click();
  await p.locator('#pGo').click();
  assert(await p.evaluate(saved => saved === __rush.race && saved.mode === 'tour' &&
    __rush.stage.def.id === 'jiufen' && __rush.ui.screen === 'race' &&
    !localStorage.getItem('mg:lang'), race));
  await race.dispose();
}
for(let leg=0;leg<stages.length;leg++){
if(leg===1) await checkPausedLanguage();
const r=await p.evaluate(run);console.log('leg',leg,JSON.stringify({stage:await p.evaluate(()=>__rush.stage.def.id),state:r.state,finish:+(+r.finish).toFixed(1),pos:r.pos,bad:r.bad,slow:r.slow,nan:r.nan}));await p.waitForTimeout(700);console.log(await p.evaluate(()=>[...document.querySelectorAll('#rRows li')].map(x=>x.textContent.replace(/\s+/g,' ')).join(' | ')+' || '+rTitle.textContent+' / '+rSub.textContent));await p.screenshot({path:pre+'_leg'+leg+'.png'});
const b=await p.evaluate(()=>({id:board.stage.id,rows:board.rows,final:board.final,next:!rNext.hidden,bear:__rush.career.has('bear')}));
const last=leg===stages.length-1;
if(b.id!==stages[leg]||b.final!==last||b.next===last||r.state!=='results'||r.nan)throw Error('tour flow '+leg);
if(b.bear!==(last&&b.rows[0].me))throw Error('bear unlock '+leg);
for(const row of b.rows){
  const s=sums[row.carId]??={points:0,time:0};
  s.points+=row.points;s.time+=row.time;
  if(s.points!==row.total||s.time!==row.sum)throw Error('incorrect totals');
}
if(last&&b.rows.some((x,i,a)=>i&&(a[i-1].total<x.total||a[i-1].total===x.total&&a[i-1].sum>x.sum)))throw Error('final ranking');
if(!last){await p.locator('#rNext').click();await p.waitForFunction(()=>__rush.state==='intro'&&__rush.race?.state,null,{timeout:40000});await p.evaluate(()=>__rush.startRace())}}
await p.locator('#rAgain').click();await p.waitForFunction(()=>['intro','race'].includes(__rush.state),null,{timeout:40000});if(await p.evaluate(()=>__rush.stage.def.id!=='taipei'))throw Error('tour restart');console.log('again',await p.evaluate(()=>__rush.stage.def.id+' '+__rush.race.mode+' '+__rush.state));
await checkScores();
await p.evaluate(() => document.querySelector('#tPause').click());
await p.locator('#pQuit').click();
await p.locator('#mSet').click();
const initial = await p.evaluate(() => MGI18N.lang);
const other = initial === 'en' ? 'zh-Hant' : 'en';
assert(await p.locator('#language').isVisible());
assert(await p.locator('#languageNote').isHidden());
await p.selectOption('#language', other);
await p.waitForFunction(lang => window.__rush && MGI18N.lang === lang, other);
await p.locator('#titleLang').click();
await p.waitForFunction(lang => window.__rush && MGI18N.lang === lang, initial);
assert.equal(await p.evaluate(() => localStorage.getItem('mg:lang')), initial);
console.log('PASS tour language lock, cumulative totals, menu and title switching');
await b.close();srv.close();
