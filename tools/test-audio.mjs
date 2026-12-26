import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ args: ['--autoplay-policy=document-user-activation-required'] });
try {
  const page = await browser.newPage({ hasTouch: true });
  const code = readFileSync('js/audio.js', 'utf8');
  await page.route('http://**/*', route => route.fulfill(route.request().url().endsWith('.js')
    ? { contentType: 'text/javascript', body: code }
    : { contentType: 'text/html', body: `<button>Play</button><script type="module">
      import { Audio } from '/audio.js';
      window.listeners = new Set();
      for (const [method, op] of [['addEventListener', 'add'], ['removeEventListener', 'delete']]) {
        const original = document[method].bind(document);
        document[method] = (type, fn, ...args) => {
          if (type === 'visibilitychange') listeners[op](fn);
          return original(type, fn, ...args);
        };
      }
      window.A = new Audio();
      A.music('taipei');
      document.onclick = () => A.unlock();
      if (location.search) { A.unlock(); window.first = A.ctx; }
    </script>` }));
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'log') console.log(m.text()); });
  await page.goto('http://localhost/');
  await page.click('button');
  await page.evaluate(async () => {
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
    function check(ok, label) { if (!ok) throw Error(label); }
    async function until(ok, label, timeout = 6500) {
      const end = performance.now() + timeout;
      while (!ok()) { check(performance.now() < end, label); await sleep(40); }
    }
    const data = new Float32Array(512);
    function audible(meter = A.meter) {
      meter.getFloatTimeDomainData(data);
      return data.some(x => Number.isFinite(x) && Math.abs(x) > .00001);
    }
    const logs = () => JSON.parse(localStorage.getItem('rush.audiolog') || '[]');
    A.volumes({ master: .65, music: .54, sfx: .81 });
    A.ambience('rain'); A.engineStart('gt'); A.engine({ rpm: .7, speed: 40, throttle: 1 });
    await until(() => A.ready && audible(), 'initial output');
    const first = A.ctx;
    check(A.mobile && A.hall.buffer.numberOfChannels === 1 && A.tun.buffer.duration <= 1, 'mobile reverb');
    await first.suspend();
    await until(() => A.ready && audible(), 'suspend', 2500);
    check(A.ctx === first, 'unnecessary rebuild');
    console.log('PASS suspend');
    async function recover(reason, trigger) {
      const old = A.ctx, start = performance.now();
      await trigger(old);
      await until(() => A.ctx !== old && A.ready && audible(), reason);
      check(old.state === 'closed', 'old context live');
      check(listeners.size === 1, 'visibility listener leak');
      if (reason === 'silent') check(performance.now() - start >= 3000, 'early silence');
      const entry = logs().findLast(e => e.reason === reason);
      check(entry?.time && entry.state && Number.isFinite(entry.currentTime) && entry.attempt, 'log ' + reason);
      check(A.bandId === A.want.music && A.band.c === A.ctx && A.ambId === A.want.amb, 'music/ambience');
      check(Math.abs(A.master.gain.value - .65) < .001 && Math.abs(A.musicVol.gain.value - .54) < .001 && Math.abs(A.sfxVol.gain.value - .81) < .001, 'volumes');
      if (A.bandId !== 'menu') check(A.motor?.out.context === A.ctx && A.motor.out.gain.value > 0, 'engine');
      console.log('PASS', reason, Math.round(performance.now() - start), 'ms');
    }
    await recover('clock stalled', c => Object.defineProperty(c, 'currentTime', { value: c.currentTime }));
    await recover('silent', () => { A.output.gain.value = 0; });
    await recover('closed', c => c.close());
    let hidden = false;
    Object.defineProperty(document, 'hidden', { get: () => hidden });
    const show = value => { hidden = !value; document.dispatchEvent(new Event('visibilitychange')); };
    const c = A.ctx;
    for (let i = 0; i < 20; i++) {
      show(false);
      await until(() => c.state === 'suspended', 'hide suspend', 1500);
      if (i === 19) {
        show(true);
        await until(() => A.ready && audible(), 'foreground resume', 2000);
        continue;
      }
      await c.resume(); // host resumes early
      await sleep(i ? 60 : 3300);
      check(A.ctx === c && !audible(), 'hidden output');
      show(true);
      await until(() => audible(), 'foreground output', 1500);
    }
    console.log('PASS background x20');
    A.pause(true);
    await recover('error', c => c.dispatchEvent(new Event('error')));
    check(A.world.gain.value === 0 && A.musicLP.frequency.value < 1800, 'pause');
    A.pause(false); A.engineStop(); A.music('menu'); A.ambience(null);
    let tries = 0;
    await recover('resume failed', async c => {
      c.resume = async () => { tries++; throw Error('device'); };
      await c.suspend();
    });
    check(tries === 3 && logs().length === 10, 'resume limit/log ring');
    check(!A.motor && !A.road && !A.gb && !A.rv?.some(Boolean) && A.bandId === 'menu', 'menu engine');
    console.log('PASS pause, menu, log');
    A.engineStart('gt');
    const rival = [{ dist: 8 }];
    A.rivals(rival);
    const voice = A.rv[0].s;
    let ended = false, detached = false;
    voice.addEventListener('ended', () => { ended = true; });
    const disconnect = voice.disconnect.bind(voice);
    voice.disconnect = () => { detached = true; disconnect(); };
    A.rivals([{ dist: 100 }]);
    const wet = A.ctx.createAnalyser();
    A.tunLP.connect(wet);
    let unplugged = false;
    const unplug = A.tun.disconnect.bind(A.tun);
    A.tun.disconnect = () => { unplugged = true; unplug(); };
    A.engine({ rpm: .6, tunnel: 1 });
    await until(() => audible(wet), 'tunnel entry');
    A.engine({ rpm: .6, tunnel: 0 });
    await sleep(150);
    check(audible(wet), 'tail cut');
    await until(() => !A.tail && !audible(wet), 'tunnel exit', 3000);
    check(unplugged, 'tunnel disconnected');
    check(!A.rv[0] && ended && detached, 'rival cleanup');
    console.log('PASS tunnel, rival cleanup');
    const effects = A.ctx.createAnalyser();
    effects.fftSize = 2048; A.hits.connect(effects);
    const pcm = new Float32Array(2048);
    let peak = 0, starts = 0;
    const sweep = A.sweep.bind(A);
    A.sweep = (dest, opts) => { if (opts.d === 1) starts++; sweep(dest, opts); };
    const drive = nitro => { A.engine({ rpm: .6, nitro }); if (nitro) A.sfx('nitro'); };
    const t = performance.now();
    for (let i = 0; performance.now() - t < 2000; i++) {
      drive(i % 2 === 0); await sleep(17);
      effects.getFloatTimeDomainData(pcm);
      for (const x of pcm) peak = Math.max(peak, Math.abs(x));
    }
    check(peak > .1 && peak <= .6, 'nitro peak');
    check(starts === 1, 'nitro retrigger');
    check(A.motor.boost > .3 && A.motor.boost < .95, 'boost smoothing');
    drive(false); await sleep(850); drive(true);
    check(starts === 2, 'nitro reset');
    effects.fftSize = 8192;
    const overlap = new Float32Array(8192);
    A.sfx('hit');
    await until(() => {
      effects.getFloatTimeDomainData(overlap);
      return overlap.some(x => Math.abs(x) > .4);
    }, 'collision', 1000);
    check(overlap.every(x => Math.abs(x) <= .6), 'overlap peak');
    console.log('PASS nitro x1 in 2s, rearmed, overlap peak');
    A.meter.getFloatTimeDomainData = a => a.fill(NaN);
    await recover('silent', () => {});
    const last = A.ctx;
    last.dispatchEvent(new Event('error'));
    await sleep(4300);
    check(last === A.ctx && A.rebuilds === 6, 'rebuild cap');
    console.log('PASS nonfinite, cap');
    check(!A.errors, 'audio errors');
    A.dispose();
  });
  await page.goto('http://127.0.0.1/?blocked');
  await page.waitForTimeout(4500);
  assert.equal(await page.evaluate(() => first === A.ctx && !A.rebuilds && A.failures === 1 && first.state === 'suspended'), true, 'autoplay spin');
  await page.click('button');
  await page.waitForFunction(() => A.ready && first.currentTime > .2, null, { timeout: 2500 });
  assert.deepEqual(errors, []);
  console.log('PASS gesture');
} finally { await browser.close(); }
