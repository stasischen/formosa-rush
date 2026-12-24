// Boot, screens, frame loop, quality control.
import { THREE, U, clamp, lerp, damp, sstep, mod, nextFrame } from './core.js';
import * as Core from './core.js';
import { loadFonts } from './fonts.js';
import { Post } from './post.js';
import { loadStage } from './stage.js';
import { CARS, TINTS, CarModel } from './cars.js';
import { FX } from './fx.js';
import { Race, PTS, fmt } from './game.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { Audio } from './audio.js';
import taipei from './stage-taipei.js';
import jiufen from './stage-jiufen.js';
import taroko from './stage-taroko.js';

const STAGES = [taipei, jiufen, taroko]; const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('rush.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('rush.' + k, JSON.stringify(v)); } catch { } } };
const coarse = matchMedia('(pointer:coarse)').matches; const settings = { quality: 'auto', master: .8, music: .55, sfx: .85, help: coarse ? 'easy' : 'normal', steer: 'pads', camera: 0, ...store.get('settings', {}) }; settings.still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const audio = new Audio(); let ui, renderer, post, cam, stage = null, stageIdx = -1, race = null, show = null, state = 'boot', paused = false, sel = { mode: 'tour', car: 0, stage: 0, ...store.get('sel', {}) }, tour = null, busy = false, q = 1, scale = 1, fx, input, orbit = 0, tun = 0, last = 0;
sel.car = clamp(sel.car | 0, 0, CARS.length - 1); sel.stage = clamp(sel.stage | 0, 0, 2);

function pickQuality() { const s = settings.quality; if (s === 'low') return 0; if (s === 'medium') return 1; if (s === 'high') return 2; let n = ''; try { const g = renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); n = e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; } catch { } if (/swiftshader|llvmpipe|software/i.test(n)) return 0; if (coarse) return /apple/i.test(n) ? 1 : 0; if (/nvidia|geforce|rtx|radeon rx|radeon pro|apple m|arc/i.test(n)) return 2; return 1; }
function applyQuality() { q = pickQuality(); Core.MAT && (Core.MAT.detail = q > 0); const o = post.opt; o.msaa = q >= 2 ? 4 : q ? 2 : 0; o.blur = q > 0 && !settings.still; o.shafts = q > 0; renderer.shadowMap.enabled = q > 0; fx = new FX(q); }
function maxPR() { const d = devicePixelRatio || 1; return Math.min(d, q >= 2 ? 1.75 : q ? 1.35 : 1); }
function resize() { const w = innerWidth, h = innerHeight; if (!w || !h) return; renderer.setPixelRatio(maxPR() * scale); renderer.setSize(w, h, false); const s = renderer.getDrawingBufferSize(new THREE.Vector2()); post.resize(s.x, s.y); stage?.resize(s.x, s.y); cam.aspect = w / h; cam.updateProjectionMatrix(); }
let rsT; addEventListener('resize', () => { clearTimeout(rsT); rsT = setTimeout(() => renderer && resize(), 120); });

async function ensureStage(i) {
  if (pickQuality() !== q) { applyQuality(); scale = 1; resize(); }
  if (stageIdx === i && stage && stage.q === q) return; ui.loading(0, '前往' + STAGES[i].name); await nextFrame(); dropRace(); dropShow(); stage?.dispose(); stage = null; stageIdx = -1; const d = STAGES[i]; stage = await loadStage(d, renderer, q, (p, t) => ui.loading(p, t)); stageIdx = i; Object.assign(post.g, { exposure: 1, bloom: .6, bloomTh: 1, vig: .35, sat: 1.08, con: 1.04, shaft: 0, ca: 0, flash: 0, fade: 0, wet: 0 }); post.g.lift.set(0, 0, 0); post.g.gain.set(1, 1, 1); post.g.shaftCol.set(1, .8, .6); Object.assign(post.g, d.grade || {}); for (const k of ['lift', 'gain', 'shaftCol']) if (d.grade?.[k]) post.final.uniforms[{ lift: 'lift', gain: 'gain', shaftCol: 'shc' }[k]].value = post.g[k]; else post.final.uniforms[{ lift: 'lift', gain: 'gain', shaftCol: 'shc' }[k]].value = post.g[k]; stage.baseExp = post.g.exposure; stage.baseEnv = stage.scene.environmentIntensity; stage.baseHemi = stage.hemi.intensity; tun = 0; const s = renderer.getDrawingBufferSize(new THREE.Vector2()); stage.resize(s.x, s.y); post.first = true;
}
function dropRace() { if (race) { race.dispose(); race = null; } }
function dropShow() { if (show) { stage?.scene.remove(show.root); show.dispose(); show = null; } }
function showcase() { dropShow(); if (!stage) return; show = new CarModel(CARS[sel.car], true); const a = stage.trk.at(stage.def.showS ?? 26, 0); show.root.position.set(a.x, a.y, a.z); show.root.rotation.set(-Math.atan(a.gr), a.yaw, 0, 'YXZ'); show.at = a; stage.scene.add(show.root); }
const idle = { steer: 0, gas: 0, brake: 0 }; let warming = false; async function warm() { // compile every shader and draw one frame while the loading screen is still up
  warming = true; try { cam.updateMatrixWorld(); renderer.setRenderTarget(post.rt); const p = renderer.compileAsync(stage.scene, cam); renderer.setRenderTarget(null); await Promise.race([p, new Promise(r => setTimeout(r, 9000))]); tick(.016, idle); } catch (e) { console.warn('warm', e); } finally { renderer.setRenderTarget(null); warming = false; last = performance.now(); ri = 0; }
}
async function toMenu() { state = 'menu'; paused = false; dropRace(); await ensureStage(sel.stage); showcase(); await warm(); ui.hudHide(); ui.hideLoading(); ui.menu(); ui.records(recs()); audio.ambience(null); audio.music('menu'); }

const recs = () => Object.fromEntries(STAGES.map(d => [d.id, store.get('best.' + d.id, null)?.t]).filter(x => x[1])); const RECKEY = (s, c) => `best.${STAGES[s].id}`;
async function begin(o) {
  if (busy) return; busy = true; sel = { mode: o.mode, car: o.car, stage: o.stage }; store.set('sel', sel); if (o.mode === 'tour' && !o.cont) { tour = { i: 0, legs: [] }; } const si = o.mode === 'tour' ? tour.i : o.stage; await ensureStage(si); dropRace(); dropShow(); const best = store.get(RECKEY(si), null);
  race = new Race({ renderer, stage, cam, ui, audio, mode: o.mode, car: o.car, settings, fx, ghost: o.mode === 'time' ? best?.rec : null }); if (o.mode === 'time' && best) race.best = best.t; race.si = si;
  race.onLap = (t, rec, isRec) => { const b = store.get(RECKEY(si), null); if (o.mode === 'time' && (!b || t < b.t)) { store.set(RECKEY(si), { t, car: o.car, rec }); if (rec.length > 10) race.setGhost(rec.slice()); race.newRec = true; } };
  race.onFinish = r => { const rows = r.results(); if (o.mode === 'tour') { tour.legs[tour.i] = Object.fromEntries(rows.map(x => [x.carId, x.points])); for (const x of rows) x.total = tour.legs.reduce((a, l) => a + (l[x.carId] || 0), 0); if (tour.i === 2) rows.sort((a, b) => b.total - a.total || a.time - b.time).forEach((x, i) => x.pos = i + 1); } state = 'results'; ui.hudHide(); ui.results({ mode: o.mode, stage: stage.def, rows, final: o.mode === 'tour' && tour.i === 2, hasNext: o.mode === 'tour' && tour.i < 2, driftScore: r.score, topSpeed: Math.round(r.topV), record: !!r.newRec, best: r.best < 1e9 ? r.best : null }); };
  { const s = stage.shots[0]; if (s) { cam.position.set(...arr(s.from)); cam.lookAt(...arr(s.look)); } } await warm(); ui.hideLoading(); state = 'intro'; introT = 0; introI = 0; ui.intro?.(stage.def); audio.music(stage.def.id); audio.ambience({ rain: 'rain', clear: stage.def.id === 'taroko' ? 'sea' : null, mist: 'forest' }[stage.def.weather] ?? null); post.first = true; if (!stage.shots.length || settings.still || o.quick) startRace(); busy = false;
}
let introT = 0, introI = 0; function startRace() { if (state !== 'intro') return; state = 'race'; ui.intro?.(null); race.start(); post.first = true; }
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(); const arr = a => Array.isArray(a) ? a : [a.x, a.y, a.z];

function setPause(on) { if (state !== 'race' || !race || race.state === 'done') on = false; if (on === paused) return; paused = on; ui.pause(on); audio.pause(on); }
function saveSettings(s) { const oq = settings.quality; Object.assign(settings, s); const { still, ...keep } = settings; store.set('settings', keep); audio.volumes(settings); if (race) race.camMode = settings.camera | 0; if (settings.quality !== oq && state === 'menu' && !busy) toMenu(); }

const ring = new Array(50).fill(16); let ri = 0, tuneT = 0;
function autoscale(ms, dt) { ring[ri++ % 50] = ms; tuneT += dt; if (tuneT < 1.6 || ri < 50) return; tuneT = 0; const a = [...ring].sort((x, y) => x - y)[30]; const min = q ? .6 : .5; let ns = scale; if (a > 19.5 && scale > min) ns = Math.max(min, scale * clamp(16.8 / a, .72, .93)); else if (a < 13.5 && scale < 1) ns = Math.min(1, scale * 1.08); if (a > 24 && scale <= min + .01) { post.opt.shafts = false; if (post.opt.blur) post.opt.blur = false; else if (stage?.refl) stage.reflEvery = 2; } if (Math.abs(ns - scale) > .025) { scale = ns; resize(); ri = 0; } }

let fc = 0; function frame(now) {
  requestAnimationFrame(frame); const raw = now - last; last = now; let dt = clamp(raw / 1000, .001, .05); if (!stage || warming || document.hidden) return; const inp = input.read(dt); if (inp.pause && state === 'race') setPause(!paused); if (inp.cam && race && state === 'race') { settings.camera = race.camMode = (race.camMode + 1) % 3; store.set('settings', settings); } input.block = state === 'race' && !paused; if (paused) { input.end(); return; } tick(dt, inp); input.end(); if (raw < 400) autoscale(raw, dt);
}
function tick(dt, inp) {
  if (state === 'race' || state === 'results') { race?.update(dt, state === 'race' ? inp : { steer: 0, gas: 0, brake: 0 }); race?.post(post, dt); }
  else if (state === 'intro') { stage.update(dt, cam, { s: 0, car: race.model.root.position }); const S = stage.shots, s = S[introI]; introT += dt; const d = s.dur || 2.6, k = sstep(-.15, 1.15, introT / d); v1.set(...arr(s.from)).lerp(v2.set(...arr(s.to)), k); cam.position.copy(v1); v1.set(...arr(s.look)).lerp(v2.set(...arr(s.look2 || s.look)), k); cam.up.set(0, 1, 0); cam.lookAt(v1); cam.fov = s.fov || 48; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); post.g.fade = Math.max(0, 1 - introT / .25, 1 - (d - introT) / .2); post.final.uniforms.car.value.set(.5, -2, .01, .01); post.g.ca = 0; if (introT > d) { introT = 0; introI++; post.first = true; if (introI >= S.length) { introI = 0; post.g.fade = 0; startRace(); } } if (state === 'intro' && (inp.gas > .5 || input.hit('Enter', 'Space'))) { post.g.fade = 0; startRace(); } }
  else if (show) { orbit += settings.still ? 0 : dt; const a = show.at, p = cam.aspect < .9; const an = a.yaw + .62 + Math.sin(orbit * .13) * .34, R = p ? 9.4 : 7.4; const hy = 1.15 + Math.sin(orbit * .1) * .25; cam.position.set(a.x + Math.sin(an) * R, a.y + hy, a.z + Math.cos(an) * R); cam.up.set(0, 1, 0); cam.fov = p ? 46 : 38; cam.lookAt(a.x, a.y + (p ? .2 : .55), a.z); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); show.animate(dt, 0, Math.sin(orbit * .4) * .25, 0, 0, false); stage.update(dt, cam, { s: 0, car: show.root.position }); post.final.uniforms.car.value.set(.5, .5, .4, .4); post.g.ca = 0; post.g.flash = 0; }
  const tt = race && state !== 'intro' ? race.p.loc.tun || 0 : 0; tun = damp(tun, tt, 5, dt); stage.scene.environmentIntensity = stage.baseEnv * lerp(1, .10, tun); stage.hemi.intensity = stage.baseHemi * lerp(1, .15, tun); post.g.exposure = stage.baseExp * lerp(1, 1.4, tun); post.g.wet = race && stage.def.weather === 'rain' && state === 'race' && race.camMode !== 2 ? .55 * (1 - tun) : 0; if (race?.live && state === 'race') { race.live.update(race.model.root.position, race.paints); for (const m of race.paints) m.envMapIntensity = stage.baseEnv; }
  fc++; if (!(stage.reflEvery && fc % stage.reflEvery)) stage.prerender(cam); post.render(stage.scene, cam, dt);
}

async function boot() {
  ui = new UI({ cars: CARS, stages: STAGES, settings, sel, tints: TINTS, on: {
    sound: n => { audio.unlock(); audio.sfx(n); }, preview: async o => { if (busy || state !== 'menu') return; const cs = o.stage ?? sel.stage, cc = o.car ?? sel.car; const st = cs !== sel.stage, ca = cc !== sel.car; sel.stage = cs; sel.car = cc; if (o.mode) sel.mode = o.mode; store.set('sel', sel); if (st) { busy = true; try { while (stageIdx !== sel.stage) await ensureStage(sel.stage); showcase(); await warm(); } finally { busy = false; } ui.hideLoading(); } else if (ca) showcase(); },
    start: o => begin({ mode: o.mode, car: o.car, stage: o.stage }), resume: () => setPause(false), restart: () => { setPause(false); const o = { mode: sel.mode, car: sel.car, stage: race?.si ?? sel.stage, quick: true, cont: !(state === 'results' && tour?.i === 2) }; begin(o); }, quit: () => { setPause(false); paused = false; if (sel.mode === 'tour' && tour) sel.stage = Math.min(tour.i, 2); toMenu(); }, next: () => { if (tour) tour.i++; begin({ mode: 'tour', car: sel.car, stage: tour.i, cont: true }); }, settings: saveSettings, skip: () => state === 'intro' && (post.g.fade = 0, startRace()), pause: () => setPause(true), camera: () => race && (settings.camera = race.camMode = (race.camMode + 1) % 3) } });
  ui.loading(.02, '暖車中'); const canvas = document.getElementById('view') || document.body.appendChild(Object.assign(document.createElement('canvas'), { id: 'view' }));
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); } catch (e) { ui.fatal('這台裝置的瀏覽器沒有開啟 WebGL 2，無法執行遊戲。請更新瀏覽器或開啟硬體加速。'); return; }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ui.fatal('顯示卡連線中斷，請重新整理頁面。'); });
  renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false; cam = new THREE.PerspectiveCamera(60, 1, .3, 7000); post = new Post(renderer); input = new Input(ui); applyQuality(); resize(); audio.volumes(settings); const un = () => audio.unlock(); addEventListener('pointerdown', un, { passive: true }); addEventListener('keydown', un);
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPause(true); }); ui.loading(.05, '描繪招牌字'); await loadFonts(); await ensureStage(sel.stage); state = 'menu'; showcase(); await warm(); if (!globalThis.__noLoop) requestAnimationFrame(frame); ui.records(recs()); ui.hideLoading(); ui.title(); audio.music('menu');
  globalThis.__rush = { get race() { return race; }, get stage() { return stage; }, get state() { return state; }, get post() { return post; }, renderer, ui, audio, settings, begin, startRace, setPause, tick, toMenu, THREE, U, get scale() { return scale; }, get q() { return q; } };
}
boot().catch(e => { console.error(e); ui?.fatal?.('載入失敗，請重新整理頁面。（' + e.message + '）'); });
