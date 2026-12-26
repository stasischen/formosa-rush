import './locale.js';
const { t: tr } = MGI18N;
// Loads a stage definition: sky, light, fog, road, reflections, then the stage's own scenery.
import { THREE, U, clamp, nextFrame } from './core.js';
import { bakeSky, skyDome } from './sky.js';
import { Track, roadMaterial, roadMesh, decalMesh, PlanarReflection } from './track.js';
import { Glows, Batch, useSigns } from './world.js';

/* Stage definition (default export of each stage-*.js):
 { id, name, en, route, shield, laps, desc, ambience, headlights, traffic,
   track: { fillet|points, hw, widths, tunnels, lampGap, lampK, lampCol, lanes, fourLaneEnd, redLine, wet, bank, gusts, sand, easyMargin },
   sky: {...bakeSky options, disc}, light: { sun, sunK, shadow, hemiSky, hemiGround, hemiK, env, capture },
   fog: { color, density, falloff, base, max, sun, sunPow }, grade: {post.g overrides}, weather: 'rain'|'mist'|'clear', signs: 'city'|'jiufen',
   build: async (ctx) => ({ update(dt, t, camera, info), shots: [{from,to,look,look2,dur}] }) }
 ctx = { scene, trk, renderer, q, glows, props:Batch, decals:[], roadMat, tick(text) }  */
export async function loadStage(def, renderer, q = 2, onProgress = () => { }) {
  const scene = new THREE.Scene(); let step = 0; const tick = async (txt) => { onProgress(clamp(++step / 12, 0, .97), txt); await nextFrame(); };
  await tick(tr('load.road')); const trk = new Track(def.track);
  const f = def.fog, fc = new THREE.Color(f.color), fs = new THREE.Color(f.sun || '#000'); scene.fog = new THREE.FogExp2(f.color, f.density); Object.assign(U.fogA, { x: f.density, y: f.falloff ?? .01, z: f.base ?? 0, w: f.max ?? 1 }); Object.assign(U.fogC, { x: fs.r * (f.sunK ?? 1), y: fs.g * (f.sunK ?? 1), z: fs.b * (f.sunK ?? 1), w: f.sunPow ?? 8 }); if (f.k) scene.fog.color.multiplyScalar(f.k);
  const sd = def.sky.sun.clone().normalize(); U.sun.x = sd.x; U.sun.y = sd.y; U.sun.z = sd.z;
  await tick(tr('load.clouds')); const skyRT = await bakeSky(renderer, def.sky, q); const dome = skyDome(skyRT.texture, def.sky); scene.add(dome);
  const pm = new THREE.PMREMGenerator(renderer); let env = pm.fromEquirectangular(skyRT.texture); scene.environment = env.texture; scene.environmentIntensity = def.light.env ?? 1;
  const L = def.light, sun = new THREE.DirectionalLight(L.sun, L.sunK); sun.layers.enableAll(); sun.castShadow = !!L.shadow && q > 0; const SR = q >= 2 ? 3072 : 2048, ext = q >= 2 ? 95 : 70; sun.shadow.mapSize.set(SR, SR); Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 10, far: 900 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .12; scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(L.hemiSky || '#fff', L.hemiGround || '#444', L.hemiK ?? 0); hemi.layers.enableAll(); scene.add(hemi);
  const size = renderer.getDrawingBufferSize(new THREE.Vector2()); const refl = def.track.wet && q > 0 ? new PlanarReflection(renderer, size.x >> 1, size.y >> 1) : null;
  const roadMat = roadMaterial(trk, refl); if (q === 0 && def.track.wet) roadMat.roughness = .5; const road = roadMesh(trk, roadMat); scene.add(road);
  const glows = new Glows(), props = new Batch(), decals = []; const ctx = { scene, trk, renderer, q, glows, props, decals, roadMat, tick };
  useSigns(def.signs); const parts = (await def.build(ctx)) || {}; if (decals.length) scene.add(decalMesh(trk, roadMat, decals)); scene.add(glows.mesh); glows.freeze(); glows.end();
  if (L.capture) { await tick(tr('load.lights')); const cr = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); const cc = new THREE.CubeCamera(.5, 3000, cr); cc.layers.set(2); const a = trk.at(L.captureS ?? 40, 0); cc.position.set(a.x, a.y + 2.2, a.z); scene.add(cc); cc.update(renderer, scene); const e2 = pm.fromCubemap(cr.texture); scene.remove(cc); cr.dispose(); env.dispose(); env = e2; scene.environment = env.texture; }
  onProgress(1, tr('load.start')); const tmp = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), right = new THREE.Vector3(), fwd = new THREE.Vector3();
  return {
    def, scene, trk, glows, sun, hemi, roadMat, refl, shots: parts.shots || [], pm, q, ctx, parts,
    update(dt, camera, info = {}) {
      U.sun.w += dt; camera.getWorldDirection(fwd); // keep the shadow box just ahead of the camera, snapped to texels
      if (sun.castShadow) { tmp.copy(camera.position).addScaledVector(fwd, ext * .62); right.crossVectors(up, sd).normalize(); const u2 = new THREE.Vector3().crossVectors(sd, right); const t = ext * 2 / SR; const a = Math.round(tmp.dot(right) / t) * t, b = Math.round(tmp.dot(u2) / t) * t, c = tmp.dot(sd); tmp.copy(right).multiplyScalar(a).addScaledVector(u2, b).addScaledVector(sd, c); }
      else tmp.copy(camera.position); sun.target.position.copy(tmp); sun.position.copy(tmp).addScaledVector(sd, 420); parts.update?.(dt, U.sun.w, camera, info);
    },
    prerender(camera) { refl?.render(scene, camera); },
    resize(w, h) { refl?.resize(w >> 1, h >> 1); },
    dispose() { scene.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.isMesh && !o.userData.keep) o.geometry?.dispose(); }); skyRT.dispose(); env.dispose(); pm.dispose(); refl?.dispose(); sun.shadow.dispose(); roadMat.dispose(); }
  };
}
