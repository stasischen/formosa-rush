import { labelWidth } from './locale.js';
const { t: tr } = MGI18N;
// Vehicles: the GT body (two detail levels), the little blue truck, and Taiwanese traffic.
import { THREE, Geo, propMaterial, clamp, lerp, damp, RNG, NOISE_GLSL, cv, canvasTex, TC, LUB, LAT } from './core.js';
import { META, DATA } from './carmesh.js';
import { MAT } from './core.js';
import { DET, DET_SIZE, detailArray } from './textures.js';
import { liveryTexture, plateTexture, LIVERY } from './livery.js';
import { BODIES } from './car-body.js';

export const CARS = [
  { id: 'leopard', name: tr('car.leopard.name'), en: tr('car.leopard.en'), body: 'gt', livery: 'leopard', plate: tr('car.leopard.plate'), top: 286, acc: 1.0, grip: 1.0, drift: 1.0, nitro: 1.0, stat: [8, 8, 8, 7], desc: tr('car.leopard.desc') },
  { id: 'magpie', name: tr('car.magpie.name'), en: tr('car.magpie.en'), body: 'gt', livery: 'magpie', plate: tr('car.magpie.plate'), top: 302, acc: 0.95, grip: 0.96, drift: 0.95, nitro: 1.0, stat: [10, 7, 7, 6], desc: tr('car.magpie.desc') },
  { id: 'bear', name: tr('car.bear.name'), en: tr('car.bear.en'), body: 'gt', livery: 'bear', plate: tr('car.bear.plate'), top: 280, acc: 1.1, grip: 0.95, drift: 1.06, nitro: 1.05, stat: [7, 10, 6, 8], desc: tr('car.bear.desc') },
  { id: 'taxi', name: tr('car.taxi.name'), en: tr('car.taxi.en'), body: 'sedan', livery: 'taxi', plate: tr('car.taxi.plate'), top: 274, acc: 1.05, grip: 1.1, drift: 0.9, nitro: 0.95, stat: [6, 9, 10, 5], desc: tr('car.taxi.desc') },
  { id: 'floral', name: tr('car.floral.name'), en: tr('car.floral.en'), body: 'hatch', livery: 'floral', plate: tr('car.floral.plate'), top: 278, acc: 1.02, grip: 0.94, drift: 1.2, nitro: 1.2, stat: [7, 8, 5, 10], desc: tr('car.floral.desc') },
  { id: 'truck', name: tr('car.truck.name'), en: tr('car.truck.en'), body: 'truck', livery: null, plate: tr('car.truck.plate'), top: 262, acc: 1.12, grip: 1.02, drift: 1.08, nitro: 1.3, stat: [5, 10, 7, 9], desc: tr('car.truck.desc') },
];
export const TINTS = { leopard: '#d9a441', magpie: '#2a63ff', bear: '#e9e4d6', taxi: '#ffc21a', floral: '#ff4d6d', truck: '#3f7fe0' };

let buf; const bytes = () => { if (buf) return buf; const s = atob(DATA), n = s.length, a = new Uint8Array(n); for (let i = 0; i < n; i++)a[i] = s.charCodeAt(i); return buf = a.buffer; };
const part = (lod, k) => { const m = META[lod][k], b = bytes(); const P = new Int16Array(b, m.p, m.v * 3), N = new Int8Array(b, m.q, m.v * 3), I = m.b ? new Uint32Array(b, m.i, m.n) : new Uint16Array(b, m.i, m.n); return { P, N, I, v: m.v }; };
const LOOK = { black: ['#0f0f11', .45, .2, 0, 'plastic'], trim: ['#3a0b10', .5, 0, 0, 'fabric'], chrome: ['#cfd6de', .06, 1, 0, 'ceramic'], signal: ['#ff8a1a', .4, 0, .5], head: ['#dff0ff', .3, 0, 1], rimS: ['#c9ced6', .2, 1, 0, 'brushed'], rimB: ['#1c1d21', .3, .8, 0, 'brushed'], caliper: ['#d8231b', .35, .3, 0, 'plastic'], disc: ['#8b8f94', .34, 1, 0, 'brushed'], tire: ['#121213', .39, 0, 0, 'tyre'] };
function mergeParts(lod, keys, over = {}) {
  const p = [], n = [], c = [], m = [], ix = []; const C = new THREE.Color();
  for (const k of keys) { const name = k.slice(2), g = part(lod, k), o = p.length / 3, L = over[name] || LOOK[name]; C.set(L[0]); for (let i = 0; i < g.v; i++) { p.push(g.P[i * 3] / 32767 * 2.6, g.P[i * 3 + 1] / 32767 * 2.6, g.P[i * 3 + 2] / 32767 * 2.6); n.push(g.N[i * 3] / 127, g.N[i * 3 + 1] / 127, g.N[i * 3 + 2] / 127); c.push(C.r, C.g, C.b); m.push(L[1], L[2] + (L[4] ? 2 * (DET[L[4]] + 1) : 0), L[3]); } for (let i = 0; i < g.I.length; i++)ix.push(g.I[i] + o); }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); G.setAttribute('aMat', new THREE.Float32BufferAttribute(m, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); G.setIndex(ix); return G;
}
const simple = (lod, ks) => { const G = mergeParts(lod, ks.map(k => k), Object.fromEntries(ks.map(k => [k.slice(2), [k.includes('paint2') ? '#000' : '#fff', .5, 0, 0]]))); return G; };
const geoCache = {}; const G = (k, f) => geoCache[k] ??= f();

export function paintMaterial(liv, texSize, hq = true, own) { // own: { art, slot } from a body that brings its own artwork
  const L = LIVERY[liv]; const M = hq ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new M({ color: '#fff', metalness: own?.metal ?? .35, roughness: .38, ...(hq ? { clearcoat: 1, clearcoatRoughness: .04 } : { roughness: .2 }) });
  const b = new THREE.Color(own?.slot || L.b), t = own ? G('art' + liv + texSize, () => own.art(texSize)) : liveryTexture(liv, texSize), det = MAT.detail; const carb = Math.max(b.r, b.g, b.b) < .06 ? 1 : 0; // dark secondary panels are bare carbon
  m.onBeforeCompile = s => {
    s.uniforms.uLiv = { value: t }; s.uniforms.uB = { value: b }; if (det) { s.uniforms.uDet = { value: detailArray() }; s.uniforms.uCarb = { value: carb }; }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 color; varying float vSlot; varying vec3 vOp,vOn; flat varying vec3 vTx,vTy,vTz;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSlot=color.r; vOp=position; vOn=normal; vTx=normalize(normalMatrix[0]); vTy=normalize(normalMatrix[1]); vTz=normalize(normalMatrix[2]);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vSlot; varying vec3 vOp,vOn; uniform sampler2D uLiv; uniform vec3 uB; flat varying vec3 vTx,vTy,vTz; ${det ? 'uniform highp sampler2DArray uDet; uniform float uCarb; vec3 pN,pF; float pD,pC;' : ''}\n${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `{ vec3 n=normalize(vOn); float z=vOp.z/4.8; float r=step(n.x,0.);
        vec2 su=vec2(.5+(r*2.-1.)*z, clamp(abs(.99-vOp.y/1.2)+.01,.01,.99)*.25+r*.25); vec2 tu=vec2(.5+z,.5+clamp((1.125-vOp.x)/2.25,.003,.997)*.46875);
        vec2 dx=dFdx(vOp.zy)/vec2(4.8,4.8), dy=dFdy(vOp.zy)/vec2(4.8,4.8);
        vec3 cs=textureGrad(uLiv,su,dx,dy).rgb; vec2 tx=dFdx(vOp.zx)/vec2(4.8,4.8), ty=dFdy(vOp.zx)/vec2(4.8,4.8); vec3 ct=textureGrad(uLiv,tu,tx,ty).rgb;
        float w=smoothstep(.42,.58,abs(n.x)); vec3 qa=abs(n); // nose and tail take the top artwork folded over the edge instead of smearing it
        float wf=smoothstep(.45,.66,qa.z)*(1.-w); ${own ? 'wf=0.;' : ''} if(wf>0.){ float fz=(2.3-(.95-vOp.y))*sign(n.z); vec2 fu=vec2(.5+fz/4.8,tu.y); vec2 fx=dFdx(vOp.yx)/vec2(4.8,4.8), fy=dFdy(vOp.yx)/vec2(4.8,4.8); ct=mix(ct,textureGrad(uLiv,fu,fx,fy).rgb,wf); }
        vec3 lc=mix(ct,cs,w); diffuseColor.rgb=mix(uB,lc,vSlot);
        ${det ? `vec3 an=abs(n), qx=dFdx(vOp), qy=dFdy(vOp); int ax=an.x>an.y&&an.x>an.z?0:an.y>an.z?1:2; vec2 q=ax==0?vOp.zy:ax==1?vOp.xz:vOp.xy, gx=ax==0?qx.zy:ax==1?qx.xz:qx.xy, gy=ax==0?qy.zy:ax==1?qy.xz:qy.xy;
        pC=uCarb*(1.-step(.5,vSlot)); float ds=mix(.42,.13,pC); vec4 dt=textureGrad(uDet,vec3(q/ds,mix(4.,12.,pC)),gx/ds,gy/ds); vec2 dn=dt.gb-.5; pN=ax==0?vec3(0.,dn.y,dn.x):ax==1?vec3(dn.x,0.,dn.y):vec3(dn,0.);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.052,.054,.058)*dt.r*dt.r*2.6,pC); diffuseColor.rgb*=mix(.94+.12*dt.r,1.,pC);
        // metallic flake: one tilted mirror per cell, dissolved into roughness before the cells drop below a pixel
        float px=max(length(qx),length(qy)), fk=(1.-smoothstep(.25,.9,px*520.))*(1.-pC); vec3 ce=floor(vOp*520.); vec3 fr=vec3(hash12(ce.xy+ce.z*1.7),hash12(ce.yz+ce.x*2.3),hash12(ce.zx+ce.y*3.1))-.5; pF=fr*fk*.34;
        // road film: low on the flanks, thrown back from the wheels
        float wz=min(abs(vOp.z-1.0),abs(vOp.z+1.85)); float nz=vnoise(vOp.zy*vec2(2.2,7.)+vOp.x*3.)*.6+vnoise(vOp.zy*vec2(9.,21.))*.4; pD=smoothstep(.62,.16,vOp.y+(nz-.5)*.42+smoothstep(0.,.55,wz)*.14)*(.25+.6*nz)*.62; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.046,.037),pD);` : ''} }`)
      .replace('#include <roughnessmap_fragment>', det ? '#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(roughnessFactor,.30,pC),.9,pD*.8);' : '#include <roughnessmap_fragment>\nfloat flk=hash12(floor(vOp.zx*420.)+floor(vOp.y*420.)); roughnessFactor*=.85+.4*flk;')
      .replace('#include <metalnessmap_fragment>', det ? '#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,.55,pC)*(1.-pD);' : '#include <metalnessmap_fragment>')
      .replace('#include <normal_fragment_maps>', det ? '{ vec3 dv=pN*pC*2.2+pF; normal=normalize(normal+vTx*dv.x+vTy*dv.y+vTz*dv.z); }' : '#include <normal_fragment_maps>')
      .replace('#include <clearcoat_normal_fragment_begin>', det ? '#include <clearcoat_normal_fragment_begin>\n#ifdef USE_CLEARCOAT\nclearcoatNormal=normalize(clearcoatNormal+(vTx*pN.x+vTy*pN.y+vTz*pN.z)*.05*(1.-pC));\n#endif' : '#include <clearcoat_normal_fragment_begin>')
      .replace('#include <lights_physical_fragment>', det ? '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=1.-pD*.85;\n#endif' : '#include <lights_physical_fragment>');
  };
  m.customProgramCacheKey = () => 'paint' + hq + det + !!own; return m;
}

let _prop; const propM = () => _prop ??= propertyMat(); function propertyMat() { const m = propMaterial(); m.envMapIntensity = 1; return m; }
export const sharedProp = propM;
const glassM = () => geoCache.glassM ??= new THREE.MeshPhysicalMaterial({ color: '#05070a', roughness: .03, metalness: .2, transparent: true, opacity: .82, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 1.5, side: THREE.DoubleSide });

// ------------------------------------------------ blue truck (built, not modelled)
function rbox(g, x0, x1, y0, y1, z0, z1, r = .06) { // box with chamfered vertical and top edges
  const ring = (y, i) => [[x0 + i + r, z0 + i], [x1 - i - r, z0 + i], [x1 - i, z0 + i + r], [x1 - i, z1 - i - r], [x1 - i - r, z1 - i], [x0 + i + r, z1 - i], [x0 + i, z1 - i - r], [x0 + i, z0 + i + r]].map(q => [q[0], y, q[1]]);
  const R = [ring(y0, 0), ring(y1 - r, 0), ring(y1, r * .8)]; for (let k = 0; k < 2; k++)for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; g.quad(R[k][j], R[k][i], R[k + 1][i], R[k + 1][j]); } const t = R[2]; for (let i = 1; i < 7; i++) { g.quad(t[0], t[i + 1], t[i], t[0]); }
}
function truckGeo(parts) {
  const g = new Geo(), gl = new Geo(), br = new Geo(); const blue = '#1f55b5';
  // chassis
  g.color('#101114').pbr(.7, .3); g.box(-.42, .38, 0, .12, .16, 4.2); g.box(.42, .38, 0, .12, .16, 4.2); g.box(0, .3, 1.35, 1.3, .25, .9);
  // cab: side silhouette extruded with inset upper half
  const W = .8, prof = [[.62, .42], [2.12, .42], [2.16, .62], [2.13, .98], [1.78, 1.72], [1.62, 1.84], [.72, 1.86], [.62, 1.78]]; const w = y => y > 1 ? W - (y - 1) * .14 : W; g.color(blue).pbr(.32, .25);
  for (const s of [1, -1]) for (let i = 1; i < prof.length - 1; i++) { const a = prof[0], b = prof[i], c = prof[i + 1]; const q = p => [s * w(p[1]), p[1], p[0]]; s > 0 ? g.quad(q(a), q(c), q(b), q(a)) : g.quad(q(a), q(b), q(c), q(a)); }
  for (let i = 0; i < prof.length; i++) { const a = prof[i], b = prof[(i + 1) % prof.length]; g.quad([w(a[1]), a[1], a[0]], [w(b[1]), b[1], b[0]], [-w(b[1]), b[1], b[0]], [-w(a[1]), a[1], a[0]]); }
  // glass
  const gl2 = (a, b, c, d) => gl.quad(a, b, c, d); gl2([.70, 1.03, 2.115], [-.70, 1.03, 2.115], [-.63, 1.66, 1.815], [.63, 1.66, 1.815].map((v, i) => v));
  gl.i.length = 0; gl.p.length = 0; gl.n.length = 0; gl.c.length = 0; gl.m.length = 0; gl.uv.length = 0; gl.color('#05070a').pbr(.05, .2);
  gl.quad([-.70, 1.03, 2.125], [-.62, 1.66, 1.83], [.62, 1.66, 1.83], [.70, 1.03, 2.125]); { const n = gl.i; for (let i = 0; i < n.length; i += 3) { const t = n[i + 1]; n[i + 1] = n[i + 2]; n[i + 2] = t; } for (let i = 0; i < gl.n.length; i++)gl.n[i] *= -1; }
  for (const s of [1, -1]) { const X = y => s * (w(y) + .008); const a = [X(1.04), 1.04, 1.98], b = [X(1.04), 1.04, .86], c = [X(1.68), 1.68, .86], d = [X(1.68), 1.68, 1.68]; s > 0 ? gl.quad(a, b, c, d) : gl.quad(b, a, d, c); }
  gl.quad([.6, 1.15, .612], [-.6, 1.15, .612], [-.58, 1.62, .612], [.58, 1.62, .612]);
  // face
  g.color('#e8ecef').pbr(.3, .1); g.box(0, .72, 2.14, 1.5, .1, .06); g.color('#15171a').pbr(.6, .1); g.box(0, .42, 2.17, 1.62, .22, .12); g.color('#dff0ff').pbr(.2, 0, 1.2); g.box(.62, .82, 2.13, .26, .15, .07); g.box(-.62, .82, 2.13, .26, .15, .07); g.color('#ff8a1a').pbr(.3, 0, .5); g.box(.79, .82, 2.1, .06, .13, .08); g.box(-.79, .82, 2.1, .06, .13, .08);
  g.color('#111').pbr(.5, .3); for (const s of [1, -1]) { g.rod([s * .78, 1.35, 1.95], [s * 1.02, 1.42, 2.05], .015); rbox(g, s * 1.02 - .07, s * 1.02 + .07, 1.12, 1.45, 2.02, 2.08, .02); }
  // cargo bed with stake sides
  g.color(blue).pbr(.42, .2).tex('scratch'); g.box(0, .72, -.75, 1.68, .08, 2.7); for (const s of [1, -1]) { g.box(s * .83, .8, -.75, .045, .36, 2.7); for (let i = 0; i < 6; i++)g.box(s * .862, .8, -2.02 + i * .51, .03, .36, .05); } g.box(0, .8, -2.09, 1.7, .36, .045); g.box(0, .8, .57, 1.7, .62, .05);
  g.color('#c9cdd2').pbr(.35, .9); for (const s of [1, -1]) { g.rod([s * .8, 1.42, .55], [s * .8, 2.0, .55], .025); g.rod([s * .8, 1.16, -2.06], [s * .8, 1.5, -2.06], .022); g.rod([s * .8, 1.45, .55], [s * .8, 1.45, -2.06], .022); } g.rod([-.8, 2.0, .55], [.8, 2.0, .55], .025);
  // cabbages in crates
  const r = RNG(4); for (let i = 0; i < 6; i++) { const cx = (i % 2 ? .4 : -.4), cz = -.06 - Math.floor(i / 2) * .8; const col = ['#c9341f', '#1b7f4b', '#e0a11b'][i % 3]; g.color(col).pbr(.6).tex('plastic'); for (const s of [1, -1]) { g.box(cx + s * .36, .82, cz, .03, .34, .74); g.box(cx, .82, cz + s * .36, .74, .34, .03); } for (let k = 0; k < 9; k++) { const px = cx + (k % 3 - 1) * .22 + r.r(-.02, .02), pz = cz + (Math.floor(k / 3) - 1) * .22, py = 1.12 + r.r(-.03, .05), R = .135; g.color(r() > .5 ? '#8fc25a' : '#b4d67c').pbr(.65).tex('plastic'); const rings = []; for (let q = 0; q <= 5; q++) { const t = q / 5 * Math.PI, ring = []; for (let s = 0; s < 8; s++) { const a = s / 8 * 6.283; const rr = R * Math.sin(t) * (1 + .1 * Math.sin(a * 4)); ring.push([px + Math.sin(a) * rr, py - Math.cos(t) * R * .85, pz + Math.cos(a) * rr]); } rings.push(ring); } g.loft(rings, true, true); } }
  // underride, spare, exhaust, mud flaps
  g.color('#15171a').pbr(.7, .2); g.box(0, .45, -2.12, 1.5, .1, .08); for (const s of [1, -1]) g.box(s * .7, .2, -1.75, .3, .42, .02); g.color('#8c9095').pbr(.3, .9); g.rod([.45, .36, -1.2], [.45, .36, -2.2], .045, 8); g.rod([.62, .36, -1.4], [.62, .36, -2.2], .045, 8);
  br.color('#ff1408').pbr(.4, 0, 1); for (const s of [1, -1]) br.box(s * .68, .56, -2.13, .3, .13, .05); br.box(0, 1.2, -2.115, .5, .05, .02);
  g.color('#ffb020').pbr(.4, 0, .6); for (const s of [1, -1]) g.box(s * .49, .56, -2.13, .07, .13, .05); g.color('#f6f6f6').pbr(.4, 0, .5); for (let i = 0; i < 5; i++)g.box(-.5 + i * .25, 1.88, 1.5, .12, .06, .1);
  // wheels
  const wh = new Geo(); wh.M = 1; const th = new THREE.Matrix4().makeRotationZ(-Math.PI / 2); const m0 = new THREE.Matrix4().makeTranslation(-.1, 0, 0).multiply(th); wh.mtx(m0); wh.color('#121213').pbr(.31).tex('tyre'); wh.cyl(0, 0, 0, .29, .31, .03, 22, false); wh.cyl(0, .03, 0, .31, .31, .14, 22, false); wh.cyl(0, .17, 0, .31, .28, .03, 22, true); wh.color('#dfe3e8').pbr(.25, .9).tex('brushed'); wh.cyl(0, .195, 0, .2, .17, .012, 18, true); wh.color('#26282c').pbr(.5, .6); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; wh.cyl(Math.sin(a) * .125, .205, Math.cos(a) * .125, .026, .026, .006, 7, true); } wh.color('#c4122b').pbr(.3, .4); wh.cyl(0, .205, 0, .055, .04, .03, 10, true);
  return { body: g.build(), glass: gl.build(), brake: br.build(), wheel: wh.build() };
}

// ------------------------------------------------ playable / AI car
export class CarModel {
  constructor(def, hq = true) {
    this.def = def; this.hq = hq; const root = this.root = new THREE.Group(), body = this.body = new THREE.Group(); root.add(body); this.wheels = []; const lod = hq ? 'l0' : 'l1';
    this.brakeMat = new THREE.MeshStandardMaterial({ color: '#200000', emissive: '#ff1408', emissiveIntensity: 1, roughness: .4 });
    const add = (g, m, shadow = true) => { const x = new THREE.Mesh(g, m); x.castShadow = shadow; x.receiveShadow = true; x.layers.enable(1); body.add(x); return x; };
    if (def.body === 'gt') {
      this.paint = paintMaterial(def.livery, hq ? 2048 : 1024, hq);
      add(G(lod + 'paint', () => simple(lod, ['b_paint1', 'b_paint2'])), this.paint); add(G(lod + 'misc', () => mergeParts(lod, ['b_black', 'b_trim', 'b_chrome', 'b_signal', 'b_head'])), propM()); add(G(lod + 'glass', () => mergeParts(lod, ['b_glass'], { glass: ['#000', 0, 0, 0] })), glassM(), false).renderOrder = 2; add(G(lod + 'brake', () => mergeParts(lod, ['b_brake'], { brake: ['#fff', 0, 0, 0] })), this.brakeMat, false);
      const wg = G(lod + 'wheel', () => mergeParts(lod, ['w_rimS', 'w_rimB', 'w_caliper', 'w_disc', 'w_tire'])); this.wr = .38;
      for (const [x, z, st] of [[.98, 1.49, 1], [-.98, 1.48, 1], [.98, -1.31, 0], [-.98, -1.31, 0]]) this.addWheel(wg, x, .38, z, st);
      this.exh = [[.42, .33, -2.18], [-.42, .33, -2.18]]; this.lights = [[.72, .62, 2.12], [-.72, .62, 2.12]]; this.tails = [[.7, .72, -2.15], [-.7, .72, -2.15]]; this.size = [2.1, 4.6];
      const x = G('extra' + def.id, () => { const g = new Geo(); g.color('#0b0b0d').pbr(.35, .4); // exhausts, diffuser, wing
        for (const s of [1, -1]) { g.mtx(new THREE.Matrix4().makeTranslation(s * .42, .33, -1.98).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2))); g.color('#9aa0a8').pbr(.2, 1); g.cyl(0, 0, 0, .065, .07, .2, 14, false); g.color('#050505').pbr(.9); g.cyl(0, .15, 0, .062, .062, .02, 14, true); }
        g.at(); { const wy = 1.13, wz = -1.93; const af = [[-.18, .0], [-.05, .035], [.1, .03], [.2, -.01], [.05, -.012], [-.1, -.012]]; const rings = []; for (let i = 0; i <= 14; i++) { const t = i / 14 * 2 - 1; const drop = Math.pow(Math.abs(t), 6) * .05; rings.push(af.map(q => [t * .92, wy + q[1] - drop, wz + q[0] * (1 - .15 * t * t)])); } g.color('#26282d').pbr(.24, .35).tex('carbon'); g.loft(rings, true, true, false, false); for (const s of [1, -1]) { g.box(s * .925, wy - .12, wz, .02, .2, .44); g.quad2([s * .5, .86, wz + .14], [s * .5, .86, wz - .06], [s * .5, wy - .01, wz - .12], [s * .5, wy - .01, wz + .06]); } }
        return g.build(); }); add(x, propM());
      this.addPlate(def.plate, .36, -2.115, 0);
    } else if (BODIES[def.body]) {
      const B = BODIES[def.body], T = G(lod + def.body, () => B.make(hq)), W = G(lod + 'wheel' + def.body, () => mergeParts(lod, ['w_rimS', 'w_rimB', 'w_caliper', 'w_disc', 'w_tire'], B.rim).scale(B.wheel, B.wheel, B.wheel)), A = T.at;
      this.paint = paintMaterial(def.livery, hq ? 2048 : 1024, hq, B.art && B); add(T.body, this.paint); add(T.prop, propM()); add(T.glass, G('paneM', () => new THREE.MeshPhysicalMaterial({ color: '#06080b', roughness: .04, metalness: .1, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 1.4 }))); add(T.brake, this.brakeMat, false); if (B.lit) add(G('litg' + def.body, () => B.litGeo(A)), G('litm' + def.body, B.lit));
      this.wr = .38 * B.wheel; const [fx, fz, rx, rz] = B.track; for (const [x, z, st] of [[fx, fz, 1], [-fx, fz, 1], [rx, rz, 0], [-rx, rz, 0]]) this.addWheel(W, x, this.wr, z, st);
      const [ex, ey] = B.exh, ez = A.L.end(ex, ey, false)[2]; add(G('exh' + def.body, () => { const g = new Geo(); for (const s of [1, -1]) { g.mtx(new THREE.Matrix4().makeTranslation(s * ex, ey, ez + .1).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2))); g.color('#aab0b8').pbr(.16, 1); g.cyl(0, 0, 0, .046, .05, .16, 16, false); g.color('#050505').pbr(.9); g.cyl(0, .12, 0, .043, .043, .02, 14, true); } return g.build(); }), propM());
      const l = A.front.at(.42, .66), t = A.rear.at(.3, .82); this.exh = [[ex, ey, ez - .07], [-ex, ey, ez - .07]]; this.lights = [[l[0], l[1], l[2] + .03], [-l[0], l[1], l[2] + .03]]; this.tails = [[t[0], t[1], t[2] - .03], [-t[0], t[1], t[2] - .03]]; this.size = B.size;
      const [pr, pf] = B.plate; const out = (y, f) => [-.08, 0, .08].map(d => A.L.end(.12, y + d, f)[2]).reduce((a, b) => f ? Math.max(a, b) : Math.min(a, b)); this.addPlate(def.plate, pr, out(pr, false) - .008); const f = this.plate.clone(); f.rotation.y = Math.PI; f.position.set(0, pf, out(pf, true) + .012); this.body.add(f);
    } else {
      const T = G('truck', () => truckGeo()); add(T.body, propM()); add(T.glass, glassM(), false).renderOrder = 2; add(T.brake, this.brakeMat, false); this.wr = .31; for (const [x, z, st] of [[.7, 1.42, 1], [-.7, 1.42, 1], [.7, -1.25, 0], [-.7, -1.25, 0]]) this.addWheel(T.wheel, x, .31, z, st);
      const mt = G('tsignm', () => { const c = cv(1024, 128), k = c.getContext('2d'); k.fillStyle = '#fff'; k.font = `400 92px ${LUB}`; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(tr('truck.cabbage'), 512, 68, labelWidth(990)); return new THREE.MeshStandardMaterial({ map: canvasTex(c), transparent: true, roughness: .5, polygonOffset: true, polygonOffsetFactor: -2 }); });
      for (const s of [1, -1]) { const q = new THREE.Mesh(G('tsign', () => new THREE.PlaneGeometry(2.3, .29)), mt); q.position.set(s * .884, .98, -.75); q.rotation.y = s * Math.PI / 2; body.add(q); }
      this.exh = [[.45, .36, -2.22], [.62, .36, -2.22]]; this.lights = [[.62, .9, 2.2], [-.62, .9, 2.2]]; this.tails = [[.68, .62, -2.2], [-.68, .62, -2.2]]; this.size = [1.8, 4.5]; this.addPlate(def.plate, .6, -2.165, 0);
    }
    // contact shadow
    const sh = new THREE.Mesh(G('blobg', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), G('blobm', () => { const c = cv(128, 256), x = c.getContext('2d'); x.filter = 'blur(13px)'; x.fillStyle = 'rgba(0,0,0,1)'; x.beginPath(); x.roundRect(28, 28, 72, 200, 20); x.fill(); const t = canvasTex(c); return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: .82, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); })); sh.scale.set(this.size[0] * 1.5, 1, this.size[1] * 1.32); sh.position.y = .025; sh.renderOrder = 1; root.add(sh); this.blob = sh;
    this.roll = 0; this.pitch = 0; this.rv = 0; this.pv = 0; this.heave = 0; this.hv = 0; this.spin = 0; this.steer = 0;
  }
  addPlate(s, y, z) { const m = new THREE.Mesh(G('plate', () => new THREE.PlaneGeometry(.38, .16).rotateY(Math.PI)), new THREE.MeshStandardMaterial({ map: plateTexture(s), roughness: .5, emissive: '#fff', emissiveMap: plateTexture(s), emissiveIntensity: .05 })); m.position.set(0, y, z); this.body.add(m); this.plate = m; }
  addWheel(g, x, y, z, steer) { const h = new THREE.Group(), m = new THREE.Mesh(g, propM()); h.position.set(x, y, z); if (x < 0) m.rotation.y = Math.PI; const s = new THREE.Group(); s.add(m); h.add(s); m.castShadow = true; m.layers.enable(1); this.root.add(h); this.wheels.push({ h, s, steer, y }); }
  // ax: lateral accel (m/s2, + = pushed to +x), az: longitudinal accel
  animate(dt, speed, steer, ax, az, braking, bump = 0) {
    this.steer = damp(this.steer, steer, 14, dt); this.spin = (this.spin + speed * dt / this.wr) % (Math.PI * 2);
    for (const w of this.wheels) { w.h.rotation.y = w.steer ? this.steer : 0; w.s.rotation.x = this.spin; }
    const kR = 90, dR = 9; const tr = clamp(ax * .0062, -.075, .075), tp = clamp(-az * .0042, -.045, .05); const h = Math.min(dt, .033);
    this.rv += ((tr - this.roll) * kR - this.rv * dR) * h; this.roll += this.rv * h; this.pv += ((tp - this.pitch) * kR - this.pv * dR) * h; this.pitch += this.pv * h; this.hv += ((bump - this.heave) * 160 - this.hv * 12) * h; this.heave += this.hv * h;
    this.body.rotation.set(this.pitch, 0, this.roll); this.body.position.y = this.heave; this.brakeMat.emissiveIntensity = damp(this.brakeMat.emissiveIntensity, braking ? 9 : 1.6, 25, dt);
  }
  dispose() { this.brakeMat.dispose(); this.paint?.dispose(); }
}

// ------------------------------------------------ traffic
const sect = (z, hw, y0, y1, r = .3, n = 10) => { const o = []; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2; const c = Math.cos(a), s = Math.sin(a), e = 2 / 5; o.push([Math.sign(c) * Math.pow(Math.abs(c), e) * hw, (y0 + y1) / 2 + Math.sign(s) * Math.pow(Math.abs(s), e) * (y1 - y0) / 2, z]); } return o; };
function wheelsInto(g, list, r = .32, w = .2) { for (const [x, z] of list) { const s = Math.sign(x) || 1; g.mtx(new THREE.Matrix4().makeTranslation(x - s * w / 2, r, z).multiply(new THREE.Matrix4().makeRotationZ(-s * Math.PI / 2))); g.color('#0d0d0e').pbr(.85); g.cyl(0, 0, 0, r, r, w, 16, true); g.color('#b7bcc2').pbr(.3, .8); g.cyl(0, w, 0, r * .62, r * .55, .012, 12, true); } g.at(); }
export const TRAFFIC = {
  sedan(hex, taxi) { const g = new Geo(); g.color(hex).pbr(.28, .3);
    g.loft([sect(-2.2, .78, .38, .82), sect(-2.12, .84, .3, .93), sect(-1.4, .88, .25, .98), sect(0, .89, .24, .96), sect(1.2, .88, .25, .93), sect(1.95, .84, .28, .82), sect(2.2, .74, .36, .68)], true, false, true, true);
    g.color('#07090c').pbr(.05, .3); g.loft([sect(-1.75, .62, .85, .98), sect(-1.05, .68, .85, 1.36), sect(.2, .68, .85, 1.4), sect(1.05, .66, .85, .98)], true, false, true, true); g.color(hex).pbr(.28, .3); g.loft([sect(-1.0, .6, 1.33, 1.4), sect(-.4, .63, 1.35, 1.44), sect(.2, .6, 1.35, 1.42)], true, false, true, true);
    for (const s of [1, -1]) { g.rod([s * .68, .95, 1.0], [s * .62, 1.38, .22], .035); g.rod([s * .68, .95, -1.65], [s * .62, 1.36, -1.0], .045); g.rod([s * .7, .95, -.35], [s * .64, 1.39, -.35], .03); g.box(s * .93, .92, .72, .14, .1, .08); }
    g.color('#eaf4ff').pbr(.2, 0, 2.5); g.box(.6, .62, 2.12, .34, .1, .08); g.box(-.6, .62, 2.12, .34, .1, .08); g.color('#ff1a0c').pbr(.3, 0, 2.2); g.box(.62, .74, -2.17, .32, .12, .06); g.box(-.62, .74, -2.17, .32, .12, .06); g.color('#f0f0ea').pbr(.5); g.box(0, .56, -2.21, .34, .14, .02);
    if (taxi) { g.color('#fff0b0').pbr(.4, 0, 1.6); g.box(0, 1.45, -.3, .42, .14, .16); } wheelsInto(g, [[.86, 1.35], [-.86, 1.35], [.86, -1.35], [-.86, -1.35]]); return g; },
  scooter(hex, helmet, jacket, poncho) { const g = new Geo(); g.color('#0d0d0e').pbr(.85); for (const z of [.62, -.6]) { g.mtx(new THREE.Matrix4().makeTranslation(-.05, .25, z).multiply(new THREE.Matrix4().makeRotationZ(-Math.PI / 2))); g.cyl(0, 0, 0, .25, .25, .1, 14, true); } g.at();
    g.color(hex).pbr(.25, .2); g.loft([sect(-.85, .1, .55, .72, .3, 6), sect(-.55, .2, .4, .78, .3, 6), sect(-.1, .19, .34, .74, .3, 6), sect(.05, .16, .26, .36, .3, 6), sect(.35, .16, .26, .34, .3, 6)], true, false, true, true); g.loft([sect(.34, .2, .3, .95, .3, 6), sect(.48, .2, .3, 1.0, .3, 6), sect(.62, .08, .5, .9, .3, 6)], true, false, true, true); g.color('#111').pbr(.7); g.box(0, .76, -.3, .3, .07, .75); g.rod([-.33, 1.05, .38], [.33, 1.05, .38], .02); g.rod([.28, 1.05, .4], [.34, 1.25, .42], .01); g.box(.35, 1.22, .42, .1, .07, .02); g.rod([-.28, 1.05, .4], [-.34, 1.25, .42], .01); g.box(-.35, 1.22, .42, .1, .07, .02);
    g.color('#f4f8ff').pbr(.2, 0, 3); g.box(0, .82, .6, .14, .1, .06); g.color('#ff1a0c').pbr(.3, 0, 2.6); g.box(0, .66, -.88, .18, .08, .05); g.color('#f0f0ea').pbr(.5); g.box(0, .46, -.88, .2, .13, .02);
    // rider
    g.color('#23262e').pbr(.85); for (const s of [1, -1]) { g.rod([s * .11, .84, -.2], [s * .15, .8, .2], .085, 6); g.rod([s * .15, .8, .2], [s * .13, .36, .2], .065, 6); g.color('#ddd'); g.box(s * .13, .3, .25, .1, .07, .24); g.color('#23262e'); } g.color(jacket).pbr(.75);
    if (poncho) { g.loft([sect(-.55, .3, .62, .9, .3, 6), sect(-.42, .34, .5, 1.3, .3, 6), sect(-.15, .32, .6, 1.42, .3, 6), sect(.2, .34, .75, 1.15, .3, 6), sect(.36, .3, .8, 1.02, .3, 6)], true, false, true, true); }
    else { const R = (y, hw, d, z) => { const o = []; for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; o.push([Math.sin(a) * hw, y, z + Math.cos(a) * d]); } return o; }; g.loft([R(.82, .17, .13, -.26), R(1.05, .19, .13, -.22), R(1.3, .22, .12, -.16), R(1.4, .1, .09, -.14)], true, true, false, false); for (const s of [1, -1]) { g.rod([s * .22, 1.3, -.14], [s * .29, 1.05, .08], .055, 6); g.rod([s * .29, 1.05, .08], [s * .27, 1.06, .36], .045, 6); } }
    const H = (R, y0, y1, z, sq = 1) => { const rs = []; for (let q = 0; q <= 6; q++) { const t = lerp(y0, y1, q / 6), ring = []; for (let s = 0; s < 10; s++) { const a = s / 10 * 6.283; ring.push([Math.sin(a) * R * Math.sin(t), 1.55 - Math.cos(t) * R * sq, z + Math.cos(a) * R * Math.sin(t)]); } rs.push(ring); } g.loft(rs, true, true); }; g.color('#e2b48f').pbr(.7); H(.1, .1, 3.1, -.12, 1.15); g.color(helmet).pbr(.15, .1); H(.145, 1.2, 3.14, -.13); g.color('#0a0c10').pbr(.05, .2); g.box(0, 1.5, .0, .2, .09, .03); return g; },
  bluetruck() { return null; },
  bus(hex) { const g = new Geo(); g.color(hex).pbr(.35, .1); rbox(g, -1.24, 1.24, .35, 3.05, -5.4, 5.4, .16); g.color('#f4f4f0').pbr(.35, .1); for (const s of [1, -1]) g.box(s * 1.235, .95, 0, .03, .22, 10.6); g.color('#0a0f14').pbr(.05, .2, 0); for (const s of [1, -1]) { g.box(s * 1.232, 1.4, -.1, .03, .95, 9.6); } g.box(0, 1.25, 5.39, 2.2, 1.35, .04); g.box(0, 1.6, -5.39, 2.0, .8, .04); g.color('#ffe2a8').pbr(.4, 0, .5); for (const s of [1, -1]) for (let i = 0; i < 7; i++)g.box(s * 1.24, 1.45, -4.3 + i * 1.35, .03, .85, 1.1); g.color('#ff9d1e').pbr(.4, 0, 2.2); g.box(0, 2.68, 5.4, 1.5, .24, .04); g.box(0, 2.6, -5.41, .8, .2, .04); g.color('#eaf4ff').pbr(.2, 0, 3); g.box(.9, .7, 5.4, .3, .16, .06); g.box(-.9, .7, 5.4, .3, .16, .06); g.color('#ff1a0c').pbr(.3, 0, 2.4); g.box(1, .9, -5.41, .18, .4, .05); g.box(-1, .9, -5.41, .18, .4, .05); wheelsInto(g, [[1.18, 3.4], [-1.18, 3.4], [1.18, -3.1], [-1.18, -3.1]], .48, .3); return g; },
  garbage() { const g = new Geo(); g.color('#ffc400').pbr(.4, .1); rbox(g, -1.1, 1.1, .7, 2.5, 2.2, 3.9, .14); rbox(g, -1.18, 1.18, .95, 3.0, -2.6, 2.0, .12); g.color('#1c7a45').pbr(.4); for (const s of [1, -1]) g.box(s * 1.185, 1.5, -.3, .02, .5, 4.4); g.color('#3a3d42').pbr(.6, .4); g.box(0, .5, .4, 1.9, .35, 6.6); g.loft([sect(-2.5, 1.1, .8, 2.9), sect(-3.3, 1.08, .75, 2.5), sect(-3.7, 1.0, .75, 1.6)], true, true, false, true); g.color('#07090c').pbr(.05, .2); g.box(0, 1.6, 3.9, 1.9, .75, .04); for (const s of [1, -1]) g.box(s * 1.1, 1.6, 3.05, .04, .65, 1.1); g.color('#eaf4ff').pbr(.2, 0, 3); g.box(.8, .85, 3.92, .3, .18, .06); g.box(-.8, .85, 3.92, .3, .18, .06); g.color('#ff9d1e').pbr(.3, 0, 5); g.box(.6, 2.5, 3.0, .28, .16, .28); g.box(-.6, 2.5, 3.0, .28, .16, .28); g.box(.85, 2.6, -3.1, .2, .14, .14); g.box(-.85, 2.6, -3.1, .2, .14, .14); g.color('#ff1a0c').pbr(.3, 0, 2.4); g.box(.9, .7, -3.6, .24, .14, .16); g.box(-.9, .7, -3.6, .24, .14, .16); wheelsInto(g, [[1.05, 2.9], [-1.05, 2.9], [1.05, -1.2], [-1.05, -1.2], [1.05, -2.2], [-1.05, -2.2]], .46, .3); return g; },
};
export function trafficGeo(kind, ...a) { return G('tr' + kind + a.join(), () => kind === 'bluetruck' ? null : TRAFFIC[kind](...a).build()); }
export const truckParts = () => G('truck', () => truckGeo());
