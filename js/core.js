// Shared maths, noise, geometry builder and the global shader patches (height fog, sun scattering).
import * as THREE from 'three';
import { detailArray, DET, DET_SIZE } from './textures.js';
export { THREE };

// Preserve the original artwork exactly. Longer labels must fit the same atlas cells.
export const labelWidth = pixels => MGI18N.lang === 'zh-Hant' ? undefined : pixels;

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const mod = (a, n) => ((a % n) + n) % n;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angDiff = (a, b) => { let d = mod(a - b + Math.PI, Math.PI * 2) - Math.PI; return d; };
export const nextFrame = () => new Promise(r => { let done = 0; const f = () => { if (!done) { done = 1; r(); } }; requestAnimationFrame(f); setTimeout(f, 60); });

export function RNG(seed) {
  let a = seed >>> 0;
  const f = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.r = (lo, hi) => lo + (hi - lo) * f();
  f.i = (n) => Math.floor(f() * n);
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  return f;
}

const h2 = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  return lerp(lerp(h2(xi, yi), h2(xi + 1, yi), u), lerp(h2(xi, yi + 1), h2(xi + 1, yi + 1), u), v) * 2 - 1;
}
export function fbm2(x, y, o = 5) { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * noise2(x, y); x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; a *= 0.5; } return s; }
export function ridge2(x, y, o = 5) { let s = 0, a = 0.5, p = 1; for (let i = 0; i < o; i++) { const n = 1 - Math.abs(noise2(x, y)); s += a * n * n * p; p = clamp(n * n * 1.4, 0, 1); x = x * 2.07 + 31.7; y = y * 2.07 + 11.3; a *= 0.5; } return s; }

// ---------------------------------------------------------------- shared uniforms
// Plain {x,y,z,w} objects survive THREE's uniform cloning by reference, so every material sees one copy.
export const U = {
  fogA: { x: 0.002, y: 0.01, z: 0, w: 1 },     // density, height falloff, base height, max opacity
  fogC: { x: 0.2, y: 0.1, z: 0.05, w: 8 },     // sun in-scatter colour, exponent
  sun: { x: 0, y: 1, z: 0, w: 0 },             // direction to sun, w = time
};
for (const k of ['basic', 'lambert', 'phong', 'standard', 'physical', 'toon', 'matcap', 'points', 'dashed', 'sprite']) {
  const s = THREE.ShaderLib[k]; if (!s) continue;
  s.uniforms.uFogA = { value: U.fogA }; s.uniforms.uFogC = { value: U.fogC }; s.uniforms.uSunT = { value: U.sun };
}
export const FOG_FN = /* glsl */`
uniform vec4 uFogA, uFogC, uSunT;
float fogAmount(vec3 rd, float d){
  float ry = abs(rd.y) < 1e-3 ? 1e-3 : rd.y;
  float h = cameraPosition.y - uFogA.z;
  float e = exp(-clamp(h*uFogA.y,-4.,40.))*(1.-exp(-clamp(d*ry*uFogA.y,-30.,60.)))/(ry*uFogA.y);
  return min(1.-exp(-uFogA.x*max(e,0.)), uFogA.w);
}
vec3 fogTint(vec3 base, vec3 rd){ return base + uFogC.rgb*pow(max(dot(rd,uSunT.xyz),0.),uFogC.w); }
`;
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
varying vec3 vFogV;
#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
vFogV = mvPosition.xyz;
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor; varying vec3 vFogV;
#ifdef FOG_EXP2
uniform float fogDensity;
#else
uniform float fogNear; uniform float fogFar;
#endif
${FOG_FN}
#else
uniform vec4 uSunT;
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
{ vec3 rd=(vec4(vFogV,0.)*viewMatrix).xyz; float d=length(rd); rd/=max(d,.001);
  float f=fogAmount(rd,d);
  #ifdef FOG_FADE
  gl_FragColor.rgb*=1.-f;
  #else
  gl_FragColor.rgb=mix(gl_FragColor.rgb,fogTint(fogColor,rd),f);
  #endif
}
#endif`;

export const NOISE_GLSL = /* glsl */`
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x),mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x),f.y); }
`;

// ---------------------------------------------------------------- geometry builder
const _c = new THREE.Color();
export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.uv = []; this.i = []; this.col = [1, 1, 1]; this.mat = [0.8, 0, 0]; this.M = null; this.e = new THREE.Matrix4().elements; this.id = true; }
  color(hex, k = 1) { _c.set(hex); this.col = [_c.r * k, _c.g * k, _c.b * k]; return this; }
  pbr(rough = 0.8, metal = 0, glow = 0) { this.mat = [rough, metal, glow]; return this; }
  // force a surface layer for what follows (after pbr): paint galv concrete wood ceramic fabric brushed rubber scratch stone plastic
  tex(name) { this.mat[1] = this.mat[1] % 2 + 2 * (DET[name] + 1); return this; }
  at(x = 0, y = 0, z = 0, ry = 0, s = 1) { const c = Math.cos(ry) * s, n = Math.sin(ry) * s; this.e = [c, 0, -n, 0, 0, s, 0, 0, n, 0, c, 0, x, y, z, 1]; this.id = false; return this; }
  mtx(m) { this.e = m.elements.slice(); this.id = false; return this; }
  v(x, y, z, nx, ny, nz, u = 0, w = 0) {
    const e = this.e;
    if (!this.id) {
      const X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
      const NX = e[0] * nx + e[4] * ny + e[8] * nz, NY = e[1] * nx + e[5] * ny + e[9] * nz, NZ = e[2] * nx + e[6] * ny + e[10] * nz;
      x = X; y = Y; z = Z; const l = Math.hypot(NX, NY, NZ) || 1; nx = NX / l; ny = NY / l; nz = NZ / l;
    }
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(this.col[0], this.col[1], this.col[2]); this.m.push(this.mat[0], this.mat[1], this.mat[2]); this.uv.push(u, w);
    return this.p.length / 3 - 1;
  }
  tri(a, b, c) { this.i.push(a, b, c); }
  // a,b,c,d counter-clockwise from the front; uv rect u0,v0,u1,v1
  quad(a, b, c, d, r = [0, 0, 1, 1]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (nx * nx + ny * ny + nz * nz < 1e-14) { const px = c[0] - a[0], py = c[1] - a[1], pz = c[2] - a[2], qx = d[0] - b[0], qy = d[1] - b[1], qz = d[2] - b[2]; nx = py * qz - pz * qy; ny = pz * qx - px * qz; nz = px * qy - py * qx; } const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; // the diagonal form covers triangles passed as a===d
    const i0 = this.v(...a, nx, ny, nz, r[0], r[1]), i1 = this.v(...b, nx, ny, nz, r[2], r[1]), i2 = this.v(...c, nx, ny, nz, r[2], r[3]), i3 = this.v(...d, nx, ny, nz, r[0], r[3]);
    this.i.push(i0, i1, i2, i0, i2, i3); return this;
  }
  quad2(a, b, c, d, r) { this.quad(a, b, c, d, r); this.quad(b, a, d, c, r ? [r[2], r[1], r[0], r[3]] : undefined); return this; }
  // axis box centred at x,z with base y; skip is a string of faces to omit: 'b' bottom, 't' top
  box(x, y, z, sx, sy, sz, skip = '') {
    const a = x - sx / 2, b = x + sx / 2, c = y, d = y + sy, e = z - sz / 2, f = z + sz / 2;
    this.quad([a, c, f], [b, c, f], [b, d, f], [a, d, f]); this.quad([b, c, e], [a, c, e], [a, d, e], [b, d, e]);
    this.quad([b, c, f], [b, c, e], [b, d, e], [b, d, f]); this.quad([a, c, e], [a, c, f], [a, d, f], [a, d, e]);
    if (!skip.includes('t')) this.quad([a, d, f], [b, d, f], [b, d, e], [a, d, e]);
    if (!skip.includes('b')) this.quad([a, c, e], [b, c, e], [b, c, f], [a, c, f]);
    return this;
  }
  // tapered prism along y with n sides
  cyl(x, y, z, r0, r1, h, seg = 8, caps = true, rot = 0) {
    const k = (r0 - r1) / h, l = Math.hypot(1, k); let i0 = this.p.length / 3;
    for (let i = 0; i <= seg; i++) { const a = rot + i / seg * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); this.v(x + s * r0, y, z + c * r0, s / l, k / l, c / l, i / seg, 0); this.v(x + s * r1, y + h, z + c * r1, s / l, k / l, c / l, i / seg, 1); }
    for (let i = 0; i < seg; i++) { const q = i0 + i * 2; this.i.push(q, q + 2, q + 3, q, q + 3, q + 1); }
    if (caps) for (const [yy, r, up] of [[y, r0, -1], [y + h, r1, 1]]) { if (r < 1e-3) continue; const c0 = this.v(x, yy, z, 0, up, 0); let f = null, p = null; for (let i = 0; i <= seg; i++) { const a = rot + i / seg * Math.PI * 2; const q = this.v(x + Math.sin(a) * r, yy, z + Math.cos(a) * r, 0, up, 0); if (p !== null) up > 0 ? this.i.push(c0, p, q) : this.i.push(c0, q, p); p = q; } }
    return this;
  }
  // tube between two points
  rod(a, b, r = 0.05, seg = 5) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d); d[0] /= L; d[1] /= L; d[2] /= L;
    let up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; let u = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]]; const ul = Math.hypot(...u); u = u.map(q => q / ul);
    const w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]]; const i0 = this.p.length / 3;
    for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, s = Math.sin(t), c = Math.cos(t); const n = [u[0] * c + w[0] * s, u[1] * c + w[1] * s, u[2] * c + w[2] * s]; this.v(a[0] + n[0] * r, a[1] + n[1] * r, a[2] + n[2] * r, ...n); this.v(b[0] + n[0] * r, b[1] + n[1] * r, b[2] + n[2] * r, ...n); }
    for (let i = 0; i < seg; i++) { const q = i0 + i * 2; this.i.push(q, q + 1, q + 3, q, q + 3, q + 2); }
    return this;
  }
  // smooth lofted surface: rings is an array of arrays of [x,y,z]; closed around
  loft(rings, close = true, flip = false, capA = false, capB = false) {
    const R = rings.length, S = rings[0].length, base = this.p.length / 3; const P = (r, s) => rings[clamp(r, 0, R - 1)][close ? mod(s, S) : clamp(s, 0, S - 1)];
    for (let r = 0; r < R; r++) for (let s = 0; s < S; s++) {
      const a = P(r - 1, s), b = P(r + 1, s), c = P(r, s - 1), d = P(r, s + 1); const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; let l = Math.hypot(nx, ny, nz) * (flip ? -1 : 1); const q = rings[r][s]; if (Math.abs(l) < 1e-9) { const g = rings[r ? r - 1 : 1]; nx = q[0]; ny = q[1]; nz = q[2]; for (const o of g) { nx -= o[0] / S; ny -= o[1] / S; nz -= o[2] / S; } l = Math.hypot(nx, ny, nz) || 1; } /* a pole faces away from its neighbour ring */ this.v(q[0], q[1], q[2], nx / l, ny / l, nz / l, s / (close ? S : S - 1), r / (R - 1));
    }
    const lim = close ? S : S - 1;
    for (let r = 0; r < R - 1; r++) for (let s = 0; s < lim; s++) { const a = base + r * S + s, b = base + r * S + (s + 1) % S, c = a + S, d = b + S; flip ? this.i.push(a, b, d, a, d, c) : this.i.push(a, d, b, a, c, d); }
    for (const [on, r, f] of [[capA, 0, !flip], [capB, R - 1, flip]]) if (on) {
      const g = rings[r]; let cx = 0, cy = 0, cz = 0; g.forEach(q => { cx += q[0]; cy += q[1]; cz += q[2]; }); cx /= S; cy /= S; cz /= S; const q0 = rings[r === 0 ? 1 : R - 2][0]; const s = Math.sign(g[0][2] - q0[2]) || 1; const c0 = this.v(cx, cy, cz, 0, 0, s); let ids = g.map(q => this.v(q[0], q[1], q[2], 0, 0, s)); for (let k = 0; k < S; k++) { const a = ids[k], b = ids[(k + 1) % S]; f ? this.i.push(c0, a, b) : this.i.push(c0, b, a); }
    }
    return this;
  }
  get empty() { return !this.i.length; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.m, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); return g;
  }
}

// One material for nearly every static prop: colour, roughness, metalness and glow come from vertices,
// so whole neighbourhoods merge into a single draw call. A surface layer (steel, concrete, wood, cloth...) is
// picked per face from those same values, or forced with Geo.tex(name), and mapped triplanar in object space.
export const MAT = { detail: true }; // read when a material is created; false = no surface textures (low quality)
const DETAIL_VS = /* glsl */`
flat varying float vLay; flat varying float vSd; flat varying vec3 vTx,vTy,vTz;
float pickLayer(vec3 c, vec3 m){
  if(m.y>=2.) return floor(m.y*.5)-1.;
  float mx=max(c.r,max(c.g,c.b)), mn=min(c.r,min(c.g,c.b)), sat=(mx-mn)/max(mx,1e-4);
  if(m.y>.75) return m.x<.24?6.:1.;
  if(m.y>.12) return mx<.02?11.:0.;
  if(mx<.02) return m.x>.78?7.:11.;
  if(m.x<.3) return 4.;
  if(sat<.30&&m.x>=.55) return 2.;
  if(c.r>c.g&&c.g>c.b&&c.b<c.r*.62&&mx<.33&&m.x>.55) return 3.;
  return m.x>.7?5.:0.; }`;
const DETAIL_FS = /* glsl */`
flat varying float vLay; flat varying float vSd; flat varying vec3 vTx,vTy,vTz;
uniform highp sampler2DArray uDet; uniform float uDS[13];
vec3 dN; float dA, dR, dRust, dRough, dMetal;
void surface(vec3 op, vec3 on, vec3 m){
  dN=vec3(0.); vec4 t; int L=int(vLay+.5); dRust=0.;
  if(L==8){ // tyres: polar around the hub; roughness slot carries the radius
    float r=length(op.yz), th=atan(op.y,op.z), u=th*.9549; vec2 e=op.zy/max(r,1e-3); // e = cos, sin
    float w=max(length(dFdx(op)),length(dFdy(op))); float lod=log2(max(w*530.,1.)); float side=step(.62,abs(on.x));
    float v=side>.5?.5+.5*clamp((r/m.x-.69)/.31,.02,.98):clamp(op.x/.27+.5,.03,.97)*.5;
    t=textureLod(uDet,vec3(u,v,8.),lod); vec2 g=(t.gb-.5)*2.2; vec3 eT=vec3(0.,e.x,-e.y), eR=vec3(0.,e.y,e.x); dN=eT*g.x+(side>.5?eR:vec3(1.,0.,0.))*g.y; dRough=.82; }
  else { vec3 b=abs(on); b*=b; b*=b; b/=b.x+b.y+b.z; vec3 q=op/uDS[L]+vec3(vSd,vSd*1.7,vSd*.6)*step(.5,abs(float(L)-2.)); float l=vLay;
    vec4 x=texture(uDet,vec3(q.zy,l)), y=texture(uDet,vec3(q.xz,l)), z=texture(uDet,vec3(q.xy,l)); t=x*b.x+y*b.y+z*b.z;
    vec2 gx=x.gb-.5, gy=y.gb-.5, gz=z.gb-.5; dN=vec3(0.,gx.y,gx.x)*b.x+vec3(gy.x,0.,gy.y)*b.y+vec3(gz.xy,0.)*b.z; dN*=1.7; dRough=m.x; }
  dA=t.r*2.; dR=(t.a-.5);
  if(L==0) dRust=smoothstep(.27,.17,t.r)*smoothstep(.38,.60,m.x); if(L==1) dRust=smoothstep(.29,.19,t.r)*.9; }`;
export function propMaterial(opts = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, ...opts.base });
  const wind = opts.wind || 0, det = MAT.detail;
  m.onBeforeCompile = s => {
    if (det) { s.uniforms.uDet = { value: detailArray() }; s.uniforms.uDS = { value: DET_SIZE }; }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 aMat; varying vec3 vMat; varying vec3 vOp,vOn; uniform vec4 uSunT;${det ? DETAIL_VS : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvMat=vec3(aMat.x,mod(aMat.y,2.),aMat.z); vOp=position; vOn=normal;${wind ? `{ float ph=dot(vec2(modelMatrix[3].x,modelMatrix[3].z),vec2(.1)); float w=pow(clamp(position.y*${(0.12).toFixed(2)},0.,2.),1.6); transformed.x+=sin(uSunT.w*1.7+position.z*.6+ph)*w*${wind.toFixed(3)}; }` : ''}
      ${det ? `{ vLay=pickLayer(color.rgb,aMat); mat3 o2v=normalMatrix; vSd=0.;\n#ifdef USE_INSTANCING\no2v=o2v*mat3(instanceMatrix); vSd=fract(float(gl_InstanceID)*.6180339);\n#endif\nvTx=normalize(o2v[0]); vTy=normalize(o2v[1]); vTz=normalize(o2v[2]); }` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMat; varying vec3 vOp,vOn;\n${NOISE_GLSL}${det ? DETAIL_FS : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n{ float gn=vnoise(vOp.xz*1.7+vOp.y*1.3)*.6+vnoise(vOp.xz*6.+vOp.yx*5.)*.4; float gl=step(.001,vMat.z); diffuseColor.rgb*=mix(.8+.34*gn,1.,gl); }${det ? `
      vec3 on=normalize(vOn); surface(vOp,on,vMat); float dK=1.-smoothstep(.12,.4,vMat.z); dMetal=vMat.y;
      { float st=step(vLay,5.5)+step(9.5,vLay)*step(vLay,10.5); // weathering: vertical runs and splash-back near the ground
        float run=vnoise(vec2((vOp.x+vOp.z)*2.6+vSd*37.,vOp.y*.24)); run=smoothstep(.52,.9,run)*(1.-abs(on.y)); float gr=smoothstep(.95,.02,vOp.y+(run-.4)*.35)*smoothstep(-6.,-.5,vOp.y);
        float dirt=clamp(run*.34+gr*.42,0.,.7)*st*dK*smoothstep(.12,.5,vMat.x); diffuseColor.rgb*=mix(1.,dA,dK); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.048,.040,.032),dirt); dRough=mix(dRough,.92,dirt); dMetal*=1.-dirt*.8;
        float ru=dRust*dK; diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.045,.018,.010),vec3(.21,.075,.022),vnoise(vOp.xy*31.+vOp.z*17.)),ru); dRough=mix(dRough,.95,ru); dMetal*=1.-ru; }` : ''}`)
      .replace('#include <roughnessmap_fragment>', det ? 'float roughnessFactor=clamp(dRough+dR*.62*dK*(.35+.65*smoothstep(.0,.3,dRough)),.04,1.);' : 'float roughnessFactor=clamp(vMat.x,.04,1.);')
      .replace('#include <metalnessmap_fragment>', det ? 'float metalnessFactor=dMetal;' : 'float metalnessFactor=vMat.y;')
      .replace('#include <normal_fragment_maps>', det ? '{ float nk=dK/(1.+length(vViewPosition)*.035); normal=normalize(normal+(vTx*dN.x+vTy*dN.y+vTz*dN.z)*nk); }' : '#include <normal_fragment_maps>')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vColor.rgb*vMat.z;');
  };
  m.customProgramCacheKey = () => 'prop' + wind + det;
  return m;
}

// ---------------------------------------------------------------- canvas helpers
export const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export function canvasTex(c, srgb = true, repeat = false, aniso = 8) {
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// tileable noise texture: R grain, G fbm, B cracks (cell borders), A cloud
let _nt; export function noiseTexture() {
  if (_nt) return _nt; const N = 256, d = new Uint8Array(N * N * 4), r = RNG(7);
  const lat = (f, seed) => { const g = new Float32Array(f * f); const q = RNG(seed); for (let i = 0; i < f * f; i++)g[i] = q(); return (x, y) => { const X = x * f / N, Y = y * f / N, xi = Math.floor(X), yi = Math.floor(Y), a = X - xi, b = Y - yi, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), G = (i, j) => g[mod(i, f) + mod(j, f) * f]; return lerp(lerp(G(xi, yi), G(xi + 1, yi), u), lerp(G(xi, yi + 1), G(xi + 1, yi + 1), u), v); }; };
  const L = [4, 8, 16, 32, 64, 128].map((f, i) => lat(f, i + 3)), pts = []; const C = 7; for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) pts.push([(i + r()) / C * N, (j + r()) / C * N]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = (y * N + x) * 4; let f = 0, a = 0.5; for (let k = 1; k < 6; k++) { f += a * L[k](x, y); a *= 0.5; }
    let c = L[0](x, y) * 0.5 + L[1](x, y) * 0.3 + L[2](x, y) * 0.2; let d1 = 1e9, d2 = 1e9; const wx = x + L[3](x, y) * 14, wy = y + L[3](y, x) * 14; for (const p of pts) { let dx = Math.abs(mod(wx - p[0] + N / 2, N) - N / 2), dy = Math.abs(mod(wy - p[1] + N / 2, N) - N / 2); const q = Math.hypot(dx, dy); if (q < d1) { d2 = d1; d1 = q; } else if (q < d2) d2 = q; }
    d[o] = clamp((L[5](x, y) * 0.55 + r() * 0.45) * 255, 0, 255); d[o + 1] = clamp(f * 262, 0, 255); d[o + 2] = clamp((d2 - d1) * 40, 0, 255); d[o + 3] = clamp((c - 0.2) * 1.7 * 255, 0, 255);
  }
  _nt = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); _nt.wrapS = _nt.wrapT = THREE.RepeatWrapping; _nt.minFilter = THREE.LinearMipmapLinearFilter; _nt.magFilter = THREE.LinearFilter; _nt.generateMipmaps = true; _nt.anisotropy = 8; _nt.needsUpdate = true; return _nt;
}
let _gt; export function glowTexture() {
  if (_gt) return _gt; const c = cv(128, 128), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, 'rgba(255,255,255,.55)'); g.addColorStop(0.35, 'rgba(255,255,255,.14)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return _gt = canvasTex(c);
}
export const TC = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif', KAI = '"LXGW WenKai TC","Kaiti TC","DFKai-SB",serif', LUB = '"WDXL Lubrifont TC","Noto Sans TC","PingFang TC",sans-serif', SER = '"Noto Serif TC","Songti TC","PMingLiU",serif', LAT = '"Overpass","Noto Sans TC",sans-serif';
