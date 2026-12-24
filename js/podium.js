// The ceremony after a good finish: the top three on numbered blocks, a trophy for the player, confetti and fireworks.
import { THREE, Geo, RNG, clamp, damp, sstep, cv, canvasTex, LAT } from './core.js';

const G = {}, once = (k, f) => G[k] ??= f();
const METAL = [null, '#ffc53a', '#dfe6ee', '#d98a4e'], H = [0, .95, .62, .38], LAT_AT = [0, 0, -3.35, 3.35];
// a bubble-tea cup cast in metal, on a black base
function trophy() {
  const g = new Geo(), R = (y, r) => Array.from({ length: 28 }, (_, i) => { const a = i / 28 * 6.283; return [Math.sin(a) * r, y, Math.cos(a) * r]; });
  g.color('#fff').pbr(.16, 1, .05); g.loft([R(.34, .1), R(.42, .24), R(.5, .3), R(.95, .37), R(1.36, .44), R(1.4, .46)], true, true, true, false); g.cyl(0, 1.38, 0, .48, .48, .07, 28); g.rod([.05, 1.38, 0], [.27, 2.02, 0], .055, 10);
  for (let i = 0; i < 22; i++) { const a = i * 2.4, y = .52 + (i % 5) * .085, r = .275 + (y - .5) * .155; g.box(Math.sin(a) * r, y, Math.cos(a) * r, .09, .09, .09); }
  g.cyl(0, .1, 0, .13, .09, .28, 16); g.color('#15171a').pbr(.3, .2); g.cyl(0, -.12, 0, .36, .31, .22, 24); return g.build();
}
const face = n => once('n' + n, () => { const c = cv(256, 128), x = c.getContext('2d'); x.fillStyle = '#00643c'; x.fillRect(0, 0, 256, 128); x.strokeStyle = '#fff'; x.lineWidth = 6; x.strokeRect(8, 8, 240, 112); x.fillStyle = METAL[n]; x.font = `900 104px ${LAT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n, 128, 74); return canvasTex(c); });

export class Podium {
  // top: up to three CarModels in finishing order; mine: the player's place among them, 0 if none
  constructor({ stage, cam, fx, audio, top, mine, still }) {
    Object.assign(this, { stage, cam, fx, audio, still }); this.t = 0; this.fw = .2; this.shift = 0; this.side = 0; this.r = RNG(9); const T = stage.trk, a = this.at = T.at(stage.def.showS ?? 26, 0); const g = this.group = new THREE.Group(); g.position.set(a.x, a.y, a.z); g.rotation.set(-Math.atan(a.gr), a.yaw, 0, 'YXZ'); stage.scene.add(g); this.cars = top;
    top.forEach((m, i) => {
      const n = i + 1, h = H[n], x = LAT_AT[n], z = i ? -1.1 : 0; const b = new THREE.Mesh(once('b' + n, () => { const q = new Geo(); q.color('#e9ebe6').pbr(.5); q.box(0, 0, 0, 2.9, h, 5.3, 'nb'); q.color(METAL[n]).pbr(.25, .9); q.box(0, h - .07, 0, 2.96, .08, 5.36); return q.build(); }), once('bm', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .05 }))); b.position.set(x, 0, z); b.castShadow = b.receiveShadow = true; b.layers.enable(1); g.add(b);
      const f = new THREE.Mesh(once('f', () => new THREE.PlaneGeometry(1, .5)), new THREE.MeshStandardMaterial({ map: face(n), roughness: .5, emissive: '#fff', emissiveMap: face(n), emissiveIntensity: .35 })); const k = Math.min(1.6, h * 1.7); f.scale.set(k, k, 1); f.position.set(x, h * .46, z + 2.66); g.add(f);
      m.root.position.set(x, h, z); m.root.rotation.set(0, i ? (i === 1 ? .16 : -.16) : 0, 0, 'YXZ'); m.root.visible = true; m.body.visible = true; g.add(m.root);
    });
    if (mine) { const c = this.cup = new THREE.Mesh(once('t', trophy), new THREE.MeshStandardMaterial({ color: METAL[mine], metalness: 1, roughness: .18, vertexColors: true, emissive: METAL[mine], emissiveIntensity: .12 })); c.position.set(LAT_AT[mine], H[mine] + 1.75, mine > 1 ? -1.1 : 0); c.castShadow = true; this.cy = c.position.y; g.add(c); }
    const n = 150, C = this.conf = new THREE.InstancedMesh(once('c', () => new THREE.PlaneGeometry(.13, .08)), once('cm', () => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), n); C.frustumCulled = false; this.bits = Array.from({ length: n }, (_, i) => { C.setColorAt(i, new THREE.Color(['#ffd23c', '#ff4a5a', '#3ec7ff', '#59e08a', '#ff7ae0', '#fff'][i % 6])); return { x: this.r.r(-9, 9), y: this.r.r(3, 13), z: this.r.r(-5, 7), v: this.r.r(1.1, 2.2), p: this.r() * 6.28, w: this.r.r(2, 6) }; }); g.add(C);
  }
  // panel: the results board covers the left side, so the picture moves right
  update(dt, panel) {
    this.t += dt; const a = this.at, c = this.cam, t = this.t, tall = c.aspect < .9, k = this.still ? 1 : sstep(0, 3.2, t); const R = (tall ? 9 : 5.6) + k * (tall ? 9 : 5.4), an = a.yaw + (this.still ? .25 : .62 - .5 * k + Math.sin(t * .16) * .16); c.position.set(a.x + Math.sin(an) * R, a.y + .75 + k * 1.35, a.z + Math.cos(an) * R); c.up.set(0, 1, 0); c.fov = tall ? 50 : 42; c.lookAt(a.x, a.y + 1.15 + (tall ? -.6 : 0), a.z);
    this.side = damp(this.side, c.aspect > 1.3 ? (panel ? 1 : .5) : 0, 3, dt); if (this.side > .002) c.setViewOffset(1000, 1000, -190 * this.side, 0, 1000, 1000); else if (c.view?.enabled) c.clearViewOffset(); c.updateProjectionMatrix(); c.updateMatrixWorld();
    if (this.cup) { this.cup.rotation.y += dt * 1.1; this.cup.position.y = this.cy + Math.sin(t * 1.8) * .06; }
    const M = this._m ??= new THREE.Matrix4(), Q = this._q ??= new THREE.Quaternion(), E = this._e ??= new THREE.Euler(), V = this._v ??= new THREE.Vector3(), S = this._s ??= new THREE.Vector3(1, 1, 1); this.bits.forEach((b, i) => { b.y -= b.v * dt; if (b.y < .05) b.y += 12; V.set(b.x + Math.sin(t * .9 + b.p) * .5, b.y, b.z + Math.cos(t * .7 + b.p) * .4); E.set(t * b.w, b.p, t * b.w * .7); this.conf.setMatrixAt(i, M.compose(V, Q.setFromEuler(E), S)); }); this.conf.instanceMatrix.needsUpdate = true;
    if ((this.fw -= dt) < 0) { this.fw = this.r.r(.35, .9); const p = this.stage.parts.fireworksAt; if (p) this.fx.firework(this.r.pick(p)); else { const d = this.r.r(60, 110), y = a.yaw + Math.PI + this.r.r(-.6, .6); this.fx.firework([a.x + Math.sin(y) * d, a.y + 18, a.z + Math.cos(y) * d]); } }
    this.fx.update(dt, s => { const d = Math.hypot(s.x - c.position.x, s.z - c.position.z); this.audio.sfx('firework', { gain: clamp(120 / (d + 60), .1, .7), pan: 0 }); }); this.stage.update(dt, c, { s: 0, car: this.group.position }); const L = this.stage.glows; L.begin(); L.end();
  }
  dispose() { this.stage.scene.remove(this.group); this.conf.dispose(); this.cam.clearViewOffset(); }
}
