import './locale.js';
const { t: tr } = MGI18N;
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
import penghu from './stage-penghu.js';
import taroko from './stage-taroko.js';
import { Tuner } from './perf.js';
import { Career } from './career.js';
import { Podium } from './podium.js';

const STAGES = [taipei, jiufen, taroko, penghu]; const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('rush.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('rush.' + k, JSON.stringify(v)); } catch { } } };
const coarse = matchMedia('(pointer:coarse)').matches; const settings = { quality: 'auto', master: .8, music: .55, sfx: .85, help: coarse ? 'easy' : 'normal', steer: 'pads', camera: 0, ...store.get('settings', {}) }; settings.still = matchMedia('(prefers-reduced-motion:reduce)').matches;
const audio = new Audio(); let ui, renderer, post, cam, stage = null, stageIdx = -1, race = null, show = null, state = 'boot', paused = false, sel = { mode: 'tour', car: 0, stage: 0, ...store.get('sel', {}) }, tour = null, podium = null, board = null, podT = 0, stageShow = null, busy = false, q = 1, tuner = null, maxS = 4, fx, input, orbit = 0, tun = 0, last = 0;
const career = new Career(store); sel.car = clamp(sel.car | 0, 0, CARS.length - 1); if (!career.has(CARS[sel.car].id)) sel.car = 0; sel.tier = clamp(sel.tier | 0, 0, career.d.open); sel.stage = clamp(sel.stage | 0, 0, STAGES.length - 1);

function pickQuality() { const s = settings.quality; if (s === 'low') return 0; if (s === 'medium') return 1; if (s === 'high') return 2; let n = ''; try { const g = renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); n = e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; } catch { } if (/swiftshader|llvmpipe|software/i.test(n) || navigator.deviceMemory <= 2 || store.get('weak', 0)) return 0; if (coarse) return 1; if (/nvidia|geforce|rtx|radeon rx|radeon pro|apple m|arc/i.test(n)) return 2; return 1; }
function applyQuality() { q = pickQuality(); Core.MAT && (Core.MAT.detail = q > 0); post.opt.msaa = Math.min(maxS, q >= 2 ? 4 : q ? 2 : 0); renderer.shadowMap.enabled = q > 0; fx = new FX(q); const p = store.get('perf', null); tuner = new Tuner(p?.q === q ? p.rung : coarse && q ? 2 : 0); applyTuner(); }
// phones start at 80% scale and climb from there; effects follow the tuner
function applyTuner() { const o = post.opt, e = tuner.eco; o.blur = q > 0 && !settings.still && e < 2; o.shafts = q > 0 && e < 1; if (e < 2) renderer.shadowMap.autoUpdate = true; }
function maxPR() { const d = devicePixelRatio || 1; return Math.min(d, coarse ? (q ? 2 : 1.35) : q >= 2 ? 1.75 : q ? 1.35 : 1); }
function resize() { const w = innerWidth, h = innerHeight; if (!w || !h) return; renderer.setPixelRatio(maxPR() * tuner.scale); renderer.setSize(w, h, false); const s = renderer.getDrawingBufferSize(new THREE.Vector2()); post.resize(s.x, s.y); stage?.resize(s.x, s.y); cam.aspect = w / h; cam.updateProjectionMatrix(); }
let rsT; addEventListener('resize', () => { clearTimeout(rsT); rsT = setTimeout(() => renderer && resize(), 120); });

async function ensureStage(i) {
  if (pickQuality() !== q) { applyQuality(); resize(); }
  if (stageIdx === i && stage && stage.q === q) return; ui.loading(0, tr('boot.travel', { stage: STAGES[i].name })); await nextFrame(); dropRace(); dropShow(); stage?.dispose(); stage = null; stageIdx = -1; const d = STAGES[i]; stage = await loadStage(d, renderer, q, (p, t) => ui.loading(p, t)); stageIdx = i; Object.assign(post.g, { exposure: 1, bloom: .6, bloomTh: 1, vig: .35, sat: 1.08, con: 1.04, shaft: 0, ca: 0, flash: 0, fade: 0, wet: 0 }); post.g.lift.set(0, 0, 0); post.g.gain.set(1, 1, 1); post.g.shaftCol.set(1, .8, .6); Object.assign(post.g, d.grade || {}); for (const k of ['lift', 'gain', 'shaftCol']) if (d.grade?.[k]) post.final.uniforms[{ lift: 'lift', gain: 'gain', shaftCol: 'shc' }[k]].value = post.g[k]; else post.final.uniforms[{ lift: 'lift', gain: 'gain', shaftCol: 'shc' }[k]].value = post.g[k]; stage.baseExp = post.g.exposure; stage.baseEnv = stage.scene.environmentIntensity; stage.baseHemi = stage.hemi.intensity; tun = 0; const s = renderer.getDrawingBufferSize(new THREE.Vector2()); stage.resize(s.x, s.y); post.first = true;
}
function dropRace() { podium?.dispose(); podium = board = stageShow = null; if (race) { race.dispose(); race = null; } }
function dropShow() { if (show) { stage?.scene.remove(show.root); show.dispose(); show = null; } }
function showcase() { dropShow(); if (!stage) return; show = new CarModel(CARS[sel.car], true); const a = stage.trk.at(stage.def.showS ?? 26, 0); show.root.position.set(a.x, a.y, a.z); show.root.rotation.set(-Math.atan(a.gr), a.yaw, 0, 'YXZ'); show.at = a; stage.scene.add(show.root); }
const idle = { steer: 0, gas: 0, brake: 0 }; let warming = false; async function warm() { // compile every shader and draw one frame while the loading screen is still up
  warming = true; try { cam.updateMatrixWorld(); renderer.setRenderTarget(post.rt); const p = renderer.compileAsync(stage.scene, cam); renderer.setRenderTarget(null); await Promise.race([p, new Promise(r => setTimeout(r, 9000))]); tick(.016, idle); } catch (e) { console.warn('warm', e); } finally { renderer.setRenderTarget(null); warming = false; last = performance.now(); tuner.clear(); }
}
async function toMenu() { state = 'menu'; paused = false; dropRace(); await ensureStage(sel.stage); showcase(); await warm(); ui.hudHide(); ui.hideLoading(); ui.sel = { ...ui.sel, ...sel }; ui.career(career); ui.menu(); ui.records(recs()); audio.ambience(null); audio.music('menu'); }

const recs = () => Object.fromEntries(STAGES.map(d => [d.id, store.get('best.' + d.id, null)?.t]).filter(x => x[1])); const RECKEY = (s, c) => `best.${STAGES[s].id}`;
async function begin(o) {
  if (busy) return; busy = true; sel = { mode: o.mode, car: o.car, stage: o.stage, tier: clamp(o.tier ?? sel.tier ?? 0, 0, 2) }; store.set('sel', sel); if (o.mode === 'tour' && !o.cont) { tour = { i: 0, legs: [] }; } const si = o.mode === 'tour' ? tour.i : o.stage; await ensureStage(si); dropRace(); dropShow(); const best = store.get(RECKEY(si), null);
  race = new Race({ renderer, stage, cam, ui, audio, mode: o.mode, car: o.car, tier: sel.tier, settings, fx, ghost: o.mode === 'time' ? best?.rec : null }); if (o.mode === 'time' && best) race.best = best.t; race.si = si; race.prevBest = best?.t;
  race.onLap = (t, rec, isRec) => { const b = store.get(RECKEY(si), null); if (o.mode === 'time' && (!b || t < b.t)) { store.set(RECKEY(si), { t, car: o.car, rec }); if (rec.length > 10) race.setGhost(rec.slice()); race.newRec = true; } };
  race.onFinish = r => finished(r, o);
  { const s = stage.shots[0]; if (s) { cam.position.set(...arr(s.from)); cam.lookAt(...arr(s.look)); } } await warm(); ui.hideLoading(); state = 'intro'; introT = 0; introI = 0; ui.intro?.(stage.def); audio.music(stage.def.id); audio.ambience(stage.def.ambience ?? { rain: 'rain', mist: 'forest' }[stage.def.weather] ?? null); post.first = true; if (!stage.shots.length || settings.still || o.quick) startRace(); busy = false;
}

function cabinetScore(r, seconds) {
  if (r.mode !== 'time' || r.stage.def.id !== 'taipei' || r.laps !== 3 || !r.p.done) return null;
  // Round the hundredths shown by ui.fmt to tenths.
  const score = Math.round(Math.round(seconds * 100) / 10);
  return Number.isSafeInteger(score) && score >= 600 && score <= 18000 ? score : null;
}

async function submitTime(score) {
  try {
    await window.GameCabinet?.submit('formosa-rush', score, { board: 'main' });
  } catch { /* The results screen also works offline. */ }
}

// Points, medals and unlocks, then the ceremony (top three, or the end of a tour) and the results board.
function finished(r, o) {
  const rows = r.results(), me = rows.find(x => x.me), pos = me.pos, isTour = o.mode === 'tour', final = isTour && tour.i === STAGES.length - 1; let tourPos = 0;
  if (isTour) { tour.legs[tour.i] = Object.fromEntries(rows.map(x => [x.carId, [x.points, x.time]])); for (const x of rows) { x.total = tour.legs.reduce((a, l) => a + (l[x.carId]?.[0] || 0), 0); x.sum = tour.legs.reduce((a, l) => a + (l[x.carId]?.[1] || 0), 0); } if (final) { rows.sort((a, b) => b.total - a.total || a.sum - b.sum).forEach((x, i) => x.pos = i + 1); tourPos = me.pos; } }
  const news = career.award({ mode: o.mode, stage: stage.def.id, tier: sel.tier, pos, tourPos, drift: r.score, lap: r.best < 1e9 ? r.best : 0, prevLap: r.prevBest });
  board = { mode: o.mode, stage: stage.def, tier: sel.tier, rows, final, hasNext: isTour && !final, driftScore: r.score, topSpeed: Math.round(r.topV), record: !!r.newRec, best: r.best < 1e9 ? r.best : null, news };
  board.score = cabinetScore(r, me.time);
  if (o.mode === 'time' || (!final && pos > 3)) { showBoard(); return; }
  const model = new Map([[r.p.def.id, r.model], ...r.rivals.map(x => [x.def.id, x.model])]); stageShow = () => { r.group.visible = false; if (r.spot) r.spot.intensity = 0; audio.garbage(null); podium = new Podium({ stage, cam, fx, audio, top: rows.slice(0, 3).map(x => model.get(x.carId)), mine: me.pos <= 3 ? me.pos : 0, still: settings.still }); podT = 0; post.first = true; state = 'podium'; ui.ceremony(board); }; // built once this frame's race update is over
}
function showBoard() {
  if (!board) return;
  const b = board; board = null; state = 'results'; ui.intro(null); ui.career(career); ui.results(b, !!podium);
  if (b.score != null) submitTime(b.score);
}
let introT = 0, introI = 0; function startRace() { if (state !== 'intro') return; state = 'race'; ui.intro?.(null); race.start(); post.first = true; }
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(); const arr = a => Array.isArray(a) ? a : [a.x, a.y, a.z];

function setPause(on) { if (state !== 'race' || !race || race.state === 'done') on = false; if (on === paused) return; paused = on; ui.pause(on); audio.pause(on); }
function saveSettings(s) { const oq = settings.quality; if (s.quality && s.quality !== oq) store.set('weak', 0); Object.assign(settings, s); const { still, ...keep } = settings; store.set('settings', keep); audio.volumes(settings); if (race) race.camMode = settings.camera | 0; if (settings.quality !== oq && state === 'menu' && !busy) toMenu(); }

function autoscale(ms, cpu) { const s0 = tuner.scale; if (tuner.sample(ms, cpu)) { applyTuner(); if (tuner.scale !== s0) resize(); store.set('perf', { q, rung: tuner.rung }); } if (tuner.stuck > 4 && q === 1 && settings.quality === 'auto') { tuner.stuck = 0; store.set('weak', 1); } } // still slow at the bottom: Low from the next stage on

let fc = 0; function frame(now) {
  requestAnimationFrame(frame); const c0 = performance.now(), raw = now - last; last = now; let dt = clamp(raw / 1000, .001, .05); if (!stage || warming || document.hidden) return; const inp = input.read(dt); if (inp.pause && state === 'race') setPause(!paused); if (inp.cam && race && state === 'race') { settings.camera = race.camMode = (race.camMode + 1) % 3; store.set('settings', settings); } input.block = state === 'race' && !paused; if (paused) { input.end(); return; } tick(dt, inp); input.end(); if (raw < 400) autoscale(raw, performance.now() - c0);
}
function tick(dt, inp) {
  if (podium) { podium.update(dt, state === 'results'); tun = 0; post.g.ca = 0; post.g.flash = 0; post.g.wet = 0; post.final.uniforms.car.value.set(.5, .5, .45, .45); if (state === 'podium' && ((podT += dt) > 5 || inp.gas > .5 && podT > .8 || input.hit('Enter', 'Space'))) showBoard(); }
  else if (state === 'race' || state === 'results') { race?.update(dt, state === 'race' ? inp : { steer: 0, gas: 0, brake: 0 }); race?.post(post, dt); if (stageShow) { stageShow(); stageShow = null; podium.update(0, false); } }
  else if (state === 'intro') { stage.update(dt, cam, { s: 0, car: race.model.root.position }); const S = stage.shots, s = S[introI]; introT += dt; const d = s.dur || 2.6, k = sstep(-.15, 1.15, introT / d); v1.set(...arr(s.from)).lerp(v2.set(...arr(s.to)), k); cam.position.copy(v1); v1.set(...arr(s.look)).lerp(v2.set(...arr(s.look2 || s.look)), k); cam.up.set(0, 1, 0); cam.lookAt(v1); cam.fov = s.fov || 48; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); post.g.fade = Math.max(0, 1 - introT / .25, 1 - (d - introT) / .2); post.final.uniforms.car.value.set(.5, -2, .01, .01); post.g.ca = 0; if (introT > d) { introT = 0; introI++; post.first = true; if (introI >= S.length) { introI = 0; post.g.fade = 0; startRace(); } } if (state === 'intro' && (inp.gas > .5 || input.hit('Enter', 'Space'))) { post.g.fade = 0; startRace(); } }
  else if (show) { orbit += settings.still ? 0 : dt; const a = show.at, p = cam.aspect < .9; const an = a.yaw + .62 + Math.sin(orbit * .13) * .34, R = p ? 9.4 : 7.4; const hy = 1.15 + Math.sin(orbit * .1) * .25; cam.position.set(a.x + Math.sin(an) * R, a.y + hy, a.z + Math.cos(an) * R); cam.up.set(0, 1, 0); cam.fov = p ? 46 : 38; cam.lookAt(a.x, a.y + (p ? .2 : .55), a.z); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); show.animate(dt, 0, Math.sin(orbit * .4) * .25, 0, 0, false); stage.update(dt, cam, { s: 0, car: show.root.position }); post.final.uniforms.car.value.set(.5, .5, .4, .4); post.g.ca = 0; post.g.flash = 0; }
  const tt = race && !podium && state !== 'intro' ? race.p.loc.tun || 0 : 0; tun = damp(tun, tt, 5, dt); stage.scene.environmentIntensity = stage.baseEnv * lerp(1, .10, tun); stage.hemi.intensity = stage.baseHemi * lerp(1, .15, tun); post.g.exposure = stage.baseExp * lerp(1, 1.4, tun); post.g.wet = race && stage.def.weather === 'rain' && state === 'race' && race.camMode !== 2 ? .55 * (1 - tun) : 0; if (race?.live && state === 'race') { race.live.update(race.model.root.position, race.paints); for (const m of race.paints) m.envMapIntensity = stage.baseEnv; }
  fc++; if (tuner.eco < 1 || fc & 1) stage.prerender(cam); if (tuner.eco > 1) { renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = !(fc & 1); } post.render(stage.scene, cam, dt);
}

async function boot() {
  ui = new UI({ cars: CARS, stages: STAGES, settings, sel, tints: TINTS, on: {
    sound: n => { audio.unlock(); audio.sfx(n); }, preview: async o => { if (busy || state !== 'menu') return; const cs = o.stage ?? sel.stage, cc = o.car ?? sel.car; const st = cs !== sel.stage, ca = cc !== sel.car; sel.stage = cs; sel.car = cc; if (o.mode) sel.mode = o.mode; store.set('sel', sel); if (st) { busy = true; try { while (stageIdx !== sel.stage) await ensureStage(sel.stage); showcase(); await warm(); } finally { busy = false; } ui.hideLoading(); } else if (ca) showcase(); },
    start: o => career.has(CARS[o.car].id) && begin({ mode: o.mode, car: o.car, stage: o.stage, tier: Math.min(o.tier | 0, career.d.open) }), resume: () => setPause(false), restart: () => { setPause(false); const o = { mode: sel.mode, car: sel.car, tier: sel.tier, stage: race?.si ?? sel.stage, quick: true, cont: !(state === 'results' && tour?.i === STAGES.length - 1) }; begin(o); }, quit: () => { setPause(false); paused = false; if (sel.mode === 'tour' && tour) sel.stage = Math.min(tour.i, STAGES.length - 1); toMenu(); }, next: () => { if (busy || !tour || tour.i >= STAGES.length - 1) return; tour.i++; begin({ mode: 'tour', car: sel.car, tier: sel.tier, stage: tour.i, cont: true }); }, settings: saveSettings, skip: () => state === 'podium' ? showBoard() : state === 'intro' && (post.g.fade = 0, startRace()), tier: t => { sel.tier = t; store.set('sel', sel); }, pause: () => setPause(true), camera: () => race && (settings.camera = race.camMode = (race.camMode + 1) % 3) } });
  ui.loading(.02, tr('boot.warm')); const canvas = document.getElementById('view') || document.body.appendChild(Object.assign(document.createElement('canvas'), { id: 'view' }));
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); } catch (e) { ui.fatal(tr('boot.webgl')); return; }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ui.fatal(tr('boot.lost')); });
  { const gl = renderer.getContext(); if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) { ui.fatal(tr('boot.gpu')); return; } maxS = Math.max(0, ...(gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) || [])); }
  renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false; cam = new THREE.PerspectiveCamera(60, 1, .3, 7000); post = new Post(renderer); input = new Input(ui); applyQuality(); resize(); audio.volumes(settings); const un = () => audio.unlock(); addEventListener('pointerdown', un, { passive: true }); addEventListener('keydown', un);
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPause(true); }); ui.loading(.05, tr('boot.paint')); await loadFonts(); await ensureStage(sel.stage); state = 'menu'; showcase(); await warm(); if (!globalThis.__noLoop) requestAnimationFrame(frame); ui.career(career); ui.records(recs()); ui.hideLoading(); ui.title(); audio.music('menu');
  globalThis.__rush = { get race() { return race; }, get stage() { return stage; }, get state() { return state; }, get post() { return post; }, renderer, ui, audio, settings, begin, startRace, setPause, tick, toMenu, THREE, U, get scale() { return tuner.scale; }, get tuner() { return tuner; }, career, get podium() { return podium; }, get q() { return q; } };
}
boot().catch(e => { console.error(e); ui?.fatal?.(tr('boot.error', { message: e.message })); });
