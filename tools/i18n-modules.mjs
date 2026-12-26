// From mini-games: node games/formosa-rush/tools/i18n-modules.mjs
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync, readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
await import(resolve('tools/test-lock.mjs'));

const dir='games/formosa-rush/', url='http://127.0.0.1:8080/'+dir;
const git=(...args)=>execFileSync('git',args,{maxBuffer:4e6});
// A single matrix covers both baselines only while their racing files match.
git('diff','--exit-code','a451367','f547ce3','--',dir);
const old=new Map(git('ls-tree','-r','--name-only','a451367',dir).toString().trim().split('\n')
  .map(file=>[file,git('show','a451367:'+file)]));
const modules=readdirSync(dir+'js').map(f=>dir+'js/'+f).filter(file=>
  old.has(file) && /['"]\.\/locale\.js['"]/.test(readFileSync(file,'utf8')));
assert(modules.includes(dir+'js/main.js') && modules.includes(dir+'js/core.js'));
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
async function run(mode, target) {
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width:844,height:390}});
  const errors=[], builds=new Map();
  let broken=mode==='503';
  try {
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{
      if(m.type()==='error' && !(m.text().startsWith('Failed to load resource:') &&
          m.location().url.endsWith('/'+target) && mode==='503')) errors.push(m.text());
    });
    await page.addInitScript(()=>{ window.__noLoop=1; });
    await page.route('**/*',async route=>{
      const u=new URL(route.request().url());
      if (u.hostname==='fonts.googleapis.com') return route.fulfill({contentType:'text/css',body:''});
      assert.equal(u.origin,new URL(url).origin);
      const file=u.pathname.slice(1)+(u.pathname.endsWith('/')?'index.html':'');
      if (file==='favicon.ico') return route.fulfill({status:204});
      if (broken && file===target) {
        builds.set(file,'503');
        return route.fulfill({status:503});
      }
      const prior=mode==='only-new' ? old.has(file) && file!==target : mode==='only-old' && file===target;
      builds.set(file,prior?'old':'new');
      const contentType=file.endsWith('.html')?'text/html':file.endsWith('.css')?'text/css':'text/javascript';
      await route.fulfill({contentType,body:prior?old.get(file):readFileSync(file)});
    });
    await page.goto(url);
    if (broken) {
      const prompt=page.locator(target===dir+'js/main.js' ? '#loadError' : '#mgLoadError');
      await prompt.waitFor();
      assert.equal(builds.get(target),'503');
      assert.equal(await prompt.innerText(),await page.evaluate(()=>MGI18N.t('loadError')));
      assert(await page.evaluate(()=>!window.__rush));
      await page.context().setOffline(true);
      broken=false;
      const reload=page.waitForEvent('domcontentloaded');
      await page.context().setOffline(false);
      await reload;
    }
    await page.waitForFunction(()=>window.__rush && document.querySelector('#title.on'),null,{timeout:90000});
    assert.equal(builds.get(target),mode==='only-old'?'old':'new');
    assert.equal(builds.get(dir+'index.html'),mode==='only-new'?'old':'new');
    assert(await page.evaluate(()=>MGI18N.has('formosa-rush')));
    await page.keyboard.press('Enter');
    await page.locator('#menu.on').waitFor();
    for (const selector of ['#plateName','#stage-taipei','#mGo'])
      assert.match(await page.locator(selector).innerText(),/\p{Script=Han}/u);
    assert.deepEqual(errors,[]);
    console.log('PASS',mode,target);
  } catch (e) {
    console.error('FAIL',mode,target,errors);
    throw e;
  } finally { await page.close(); }
}
try {
  for (const file of modules) {
    await run('only-new',file);
    await run('only-old',file);
  }
  for (const file of [...modules,dir+'js/app.js',dir+'js/locale.js',dir+'vendor/three.module.min.js',dir+'js/carmesh.js'])
    await run('503',file);
} finally { await browser.close(); }
