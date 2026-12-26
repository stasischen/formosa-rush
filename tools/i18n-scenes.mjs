import assert from 'node:assert/strict';

// Use the same local fonts on both builds, including when the checker blocks DNS.
export async function setup(page) {
  await page.route('https://fonts.googleapis.com/**', r => r.fulfill({contentType:'text/css', body:''}));
  await page.addInitScript(() => {
    window.__noLoop = 1;
    // Keep 2D textures on one raster path across successive WebGL scenes.
    const context = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, options) {
      return context.call(this, type, type === '2d' ? {...options, willReadFrequently:true} : options);
    };
    let seed=17;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    localStorage.setItem('rush.settings', JSON.stringify({quality:'low'}));
    document.addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      // Composite the translucent rounded tier panel separately from the road.
      style.textContent = '#mTierBox{will-change:transform}' + '*,*::before,*::after{animation:none!important;transition:none!important}';
      document.head.append(style);
    });
  });
}

const until = (page, fn) => page.waitForFunction(fn, null, {polling:50, timeout:240000});
export async function ready(page) {
  await until(page, () => !!window.__rush);
  await renderMenu(page);
}

function renderMenu(page) {
  return page.evaluate(() => __rush.tick(.016, {steer:0,gas:0,brake:0}));
}

// Use easy steering and drift through bends. Render the sampled frames and skip
// intermediate GPU work. All laps, positions and awards come from the game.
function drive(frames) {
  const R = __rush, g = R.race, tr = g.trk;
  const render = R.post.render, pre = R.stage.prerender;
  R.post.render = R.stage.prerender = () => {};
  try {
    for (let i=0; i<frames && R.state==='race'; i++) {
      if (i%3===0) window.advance?.(1);
      const p=g.p, bend=tr.k[tr.at(p.loc.s+p.speed*.3).i];
      R.tick(1/60, {steer:0,gas:1,brake:0,drift:Math.abs(bend)>1/90 && p.speed>18, nitro:p.nitro>.4});
    }
  } finally {
    R.post.render=render;
    R.stage.prerender=pre;
  }
  R.tick(1/60,{steer:0,gas:1,brake:0});
  return R.state;
}

export async function play(page, shot) {
  const click = selector => page.evaluate(s => document.querySelector(s).click(), selector);
  await click('#titleGo');
  await click('#mode-race');
  await click('#carNext');
  await renderMenu(page);
  await shot('locked-car');
  await click('#carPrev');
  await click('#stage-taipei');
  await renderMenu(page);
  await shot('stage');
  for (const name of ['Set','Help','Cred']) {
    await click('#m'+name);
    if (name==='Set') await click('#help-easy');
    await shot(name);
    await click('#dlg'+name+' .close');
    await renderMenu(page);
  }
  await click('#mGo');
  await until(page, () => __rush.state==='intro');
  await shot('intro');
  await page.evaluate(() => __rush.startRace());
  await page.evaluate(drive, 30);
  await shot('countdown');
  await page.evaluate(drive, 360);
  // The animated GO light uses a real timer, independent of simulation time.
  await until(page, () => !document.querySelector('#count.on'));
  await shot('race');
  await click('#tPause');
  assert(await page.locator('#pause').isVisible());
  await shot('pause');
  await click('#pGo');
  assert.equal(await page.evaluate(drive, 30000), 'podium');
  await until(page, () => !document.querySelector('#toasts .toast'));
  await shot('podium');
  await page.evaluate(() => __rush.ui.on.skip());
  assert.equal(await page.evaluate(() => __rush.state), 'results');
  await shot('results');
  await click('#rQuit');
  await until(page, () => __rush.ui.screen==='menu');
  await click('#carNext');
  assert(await page.evaluate(() => __rush.career.has('magpie')));
  await renderMenu(page);
  await shot('career');
  await click('#stage-jiufen');
  await until(page, () => __rush.stage?.def.id==='jiufen' && __rush.ui.screen==='menu');
  await shot('jiufen');
}
