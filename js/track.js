import { labelWidth } from './locale.js';
const { t: tr } = MGI18N;
// Track centreline, queries, racing line, road surface shader, barriers.
import { THREE, clamp, lerp, mod, sstep, U, noiseTexture, cv, canvasTex, TC, LAT, FOG_FN } from './core.js';

export class Track {
  constructor(def) {
    this.def = def; const pts = def.fillet ? fillet(def.fillet) : spline(def.points); this.closed = true;
    // resample evenly
    const L = [0]; for (let i = 1; i <= pts.length; i++) { const a = pts[i - 1], b = pts[i % pts.length]; L.push(L[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    this.length = L[pts.length]; const N = this.n = Math.round(this.length / 2); this.ds = this.length / N;
    const F = k => this[k] = new Float32Array(N); ['x', 'y', 'z', 'tx', 'tz', 'k', 'hw', 'bank', 'gr', 'line', 'vmax', 'tun'].forEach(F);
    let j = 0; for (let i = 0; i < N; i++) { const s = i * this.ds; while (L[j + 1] < s) j++; const t = (s - L[j]) / (L[j + 1] - L[j] || 1), a = pts[j % pts.length], b = pts[(j + 1) % pts.length]; this.x[i] = lerp(a[0], b[0], t); this.z[i] = lerp(a[1], b[1], t); this.y[i] = lerp(a[2], b[2], t); }
    this.smoothArr(this.x, 2); this.smoothArr(this.z, 2); this.smoothArr(this.y, 14);
    for (let i = 0; i < N; i++) { const a = (i + N - 1) % N, b = (i + 1) % N; const dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = Math.hypot(dx, dz); this.tx[i] = dx / l; this.tz[i] = dz / l; this.gr[i] = (this.y[b] - this.y[a]) / l; }
    for (let i = 0; i < N; i++) { const a = (i + N - 2) % N, b = (i + 2) % N; const c = this.tx[a] * this.tz[b] - this.tz[a] * this.tx[b]; this.k[i] = Math.asin(clamp(c, -1, 1)) / (4 * this.ds); } // + = turning right
    this.smoothArr(this.k, 4); const hw = def.hw; for (let i = 0; i < N; i++) { const s = i / N; let w = hw; for (const [a, b, q] of def.widths || []) { const e = .012; w = lerp(w, q, sstep(a - e, a + e, s) * (1 - sstep(b - e, b + e, s))); } this.hw[i] = w; for (const [a, b] of def.tunnels || []) if (s >= a && s <= b) this.tun[i] = 1; }
    for (let i = 0; i < N; i++) this.bank[i] = clamp(this.k[i] * (def.bank ?? 0), -.09, .09); this.smoothArr(this.bank, 12);
    // spatial hash for off-track queries
    this.cell = 40; this.hash = new Map(); for (let i = 0; i < N; i += 2) { const k = this.hk(this.x[i], this.z[i]); (this.hash.get(k) || this.hash.set(k, []).get(k)).push(i); }
    this.racingLine();
  }
  sandAt(s,lat) {
    const x=s+lat*2;
    return this.def.sand?.some(([a,b])=>x>=a&&x<=b) ?? false;
  }
  gustAt(s,lead=0) {
    return this.def.gusts?.find(([a,b])=>s>=a-lead&&s<b);
  }
  // Lateral drift in m/s, with smooth entry and exit. Positive means right.
  wind(s,speed) {
    const gust=this.gustAt(s);
    if(!gust)return 0;
    const [a,b,dir]=gust;
    return dir*1.15*sstep(0,28,Math.min(s-a,b-s))*sstep(5,40,speed);
  }
  smoothArr(a, r, it = 2) { const N = a.length; for (let q = 0; q < it; q++) { const b = a.slice(); for (let i = 0; i < N; i++) { let s = 0; for (let k = -r; k <= r; k++)s += b[(i + k + N) % N]; a[i] = s / (2 * r + 1); } } }
  hk(x, z) { return Math.floor(x / this.cell) * 7919 + Math.floor(z / this.cell); }
  // nearest sample anywhere; returns [distance, index, signed lateral (+ = right)]
  near(x, z, maxR = 80) {
    let bd = 1e9, bi = -1; const c = this.cell, R = Math.ceil(maxR / c), cx = Math.floor(x / c), cz = Math.floor(z / c);
    for (let r = 0; r <= R; r++) { for (let i = -r; i <= r; i++)for (let j = -r; j <= r; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const l = this.hash.get((cx + i) * 7919 + cz + j); if (l) for (const q of l) { const d = (this.x[q] - x) ** 2 + (this.z[q] - z) ** 2; if (d < bd) { bd = d; bi = q; } } } if (bi >= 0 && Math.sqrt(bd) < r * c) break; }
    if (bi < 0) return null; for (const q of [bi - 1, bi + 1]) { const i = mod(q, this.n), d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
    return { d: Math.sqrt(bd), i: bi, lat: (x - this.x[bi]) * -this.tz[bi] + (z - this.z[bi]) * this.tx[bi] };
  }
  // precise locate with a hint index
  locate(x, z, hint, out = {}) {
    const N = this.n; let bi = hint, bd = 1e12; for (let k = -12; k <= 12; k++) { const i = mod(hint + k, N), d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
    if (bd > 900) { const q = this.near(x, z, 200); if (q) bi = q.i; }
    const dx = x - this.x[bi], dz = z - this.z[bi]; const al = dx * this.tx[bi] + dz * this.tz[bi]; let f = bi + al / this.ds; const i0 = mod(Math.floor(f), N), i1 = (i0 + 1) % N, t = f - Math.floor(f);
    const px = lerp(this.x[i0], this.x[i1], t), pz = lerp(this.z[i0], this.z[i1], t); let tx = lerp(this.tx[i0], this.tx[i1], t), tz = lerp(this.tz[i0], this.tz[i1], t); const l = Math.hypot(tx, tz); tx /= l; tz /= l;
    out.i = bi; out.s = mod(f, N) * this.ds; out.tx = tx; out.tz = tz; out.lat = (x - px) * -tz + (z - pz) * tx; out.hw = lerp(this.hw[i0], this.hw[i1], t); out.gr = lerp(this.gr[i0], this.gr[i1], t); out.bank = lerp(this.bank[i0], this.bank[i1], t); out.k = lerp(this.k[i0], this.k[i1], t); out.tun = lerp(this.tun[i0], this.tun[i1], t); out.y = lerp(this.y[i0], this.y[i1], t) - out.lat * out.bank; return out;
  }
  at(s, lat = 0, o = {}) { const N = this.n, f = mod(s, this.length) / this.ds, i0 = Math.floor(f) % N, i1 = (i0 + 1) % N, t = f - Math.floor(f); let tx = lerp(this.tx[i0], this.tx[i1], t), tz = lerp(this.tz[i0], this.tz[i1], t); const l = Math.hypot(tx, tz); tx /= l; tz /= l; o.i = i0; o.tx = tx; o.tz = tz; const b = lerp(this.bank[i0], this.bank[i1], t); o.x = lerp(this.x[i0], this.x[i1], t) - tz * lat; o.z = lerp(this.z[i0], this.z[i1], t) + tx * lat; o.y = lerp(this.y[i0], this.y[i1], t) - lat * b; o.bank = b; o.gr = lerp(this.gr[i0], this.gr[i1], t); o.k = lerp(this.k[i0], this.k[i1], t); o.hw = lerp(this.hw[i0], this.hw[i1], t); o.yaw = Math.atan2(tx, tz); return o; }
  racingLine() {
    const N = this.n, st = 3, M = Math.floor(N / st), o = new Float32Array(M); const lim = i => this.hw[i * st] - 2.1; const P = (i, k) => { const q = (i * st) % N; return k ? this.z[q] + this.tx[q] * o[i] : this.x[q] - this.tz[q] * o[i]; };
    for (let it = 0; it < 900; it++) for (let i = 0; i < M; i++) { const a = (i + M - 1) % M, b = (i + 1) % M, q = i * st; const mx = (P(a, 0) + P(b, 0)) / 2 - this.x[q], mz = (P(a, 1) + P(b, 1)) / 2 - this.z[q]; const t = mx * -this.tz[q] + mz * this.tx[q]; o[i] = clamp(lerp(o[i], t, .85), -lim(i), lim(i)); }
    for (let i = 0; i < N; i++) { const f = i / st, a = Math.floor(f) % M, b = (a + 1) % M; this.line[i] = lerp(o[a], o[b], f - Math.floor(f)); } this.smoothArr(this.line, 6);
    // speed profile from line curvature, then braking pass
    const X = new Float32Array(N), Z = new Float32Array(N); for (let i = 0; i < N; i++) { X[i] = this.x[i] - this.tz[i] * this.line[i]; Z[i] = this.z[i] + this.tx[i] * this.line[i]; } const kk = new Float32Array(N);
    for (let i = 0; i < N; i++) { const a = (i + N - 5) % N, b = (i + 5) % N; const ax = X[i] - X[a], az = Z[i] - Z[a], bx = X[b] - X[i], bz = Z[b] - Z[i]; const c = (ax * bz - az * bx) / ((Math.hypot(ax, az) * Math.hypot(bx, bz)) || 1); kk[i] = Math.abs(Math.asin(clamp(c, -1, 1))) / (5 * this.ds); } this.smoothArr(kk, 3); this.lk = kk;
    for (let i = 0; i < N; i++) this.vmax[i] = Math.min(82, Math.sqrt(21 / Math.max(kk[i], 1e-4))); for (let q = 0; q < 2; q++) for (let i = N - 1; i >= 0; i--) { const b = (i + 1) % N; this.vmax[i] = Math.min(this.vmax[i], Math.sqrt(this.vmax[b] ** 2 + 2 * 15 * this.ds)); }
  }
}
function fillet(P) { const out = [], n = P.length; for (let i = 0; i < n; i++) { const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n]; const u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]]; const lu = Math.hypot(...u), lv = Math.hypot(...v); u[0] /= lu; u[1] /= lu; v[0] /= lv; v[1] /= lv; const cos = u[0] * v[0] + u[1] * v[1], th = Math.acos(clamp(cos, -1, 1)); const r = b[2], t = Math.min(r / Math.tan(th / 2), lu * .49, lv * .49), R = t * Math.tan(th / 2); const p0 = [b[0] + u[0] * t, b[1] + u[1] * t], p1 = [b[0] + v[0] * t, b[1] + v[1] * t]; const bis = [u[0] + v[0], u[1] + v[1]], bl = Math.hypot(...bis); const D = R / Math.sin(th / 2); const cx = b[0] + bis[0] / bl * D, cy = b[1] + bis[1] / bl * D; let a0 = Math.atan2(p0[1] - cy, p0[0] - cx), a1 = Math.atan2(p1[1] - cy, p1[0] - cx); let d = a1 - a0; while (d > Math.PI) d -= 6.28318530718; while (d < -Math.PI) d += 6.28318530718; const m = Math.max(6, Math.ceil(Math.abs(d) * R / 2.5)); for (let k = 0; k <= m; k++) { const q = a0 + d * k / m; out.push([cx + Math.cos(q) * R, cy + Math.sin(q) * R, b[3] || 0]); } } const o2 = []; for (let i = 0; i < out.length; i++) { const a = out[i], b = out[(i + 1) % out.length]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.round(l / 4)); for (let k = 0; k < m; k++) { const t = k / m; o2.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]); } } return o2; }
function spline(P) { const c = new THREE.CatmullRomCurve3(P.map(p => new THREE.Vector3(p[0], p[2], p[1])), true, 'centripetal'); return c.getPoints(P.length * 60).slice(0, -1).map(v => [v.x, v.z, v.y]); }

// ------------------------------------------------ road decals (painted lettering)
const DEC = [['慢', 1], ['禁行機車', 1], ['待轉', 2], ['arrow', 3], ['台9', 1], ['102', 1], ['zebra', 4], ['停', 1]];
let _dec; function decalTexture() {
  if (_dec) return _dec; const c = cv(1024, 1024), x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 1024); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const cell = (i, f) => { x.save(); x.translate((i % 4) * 256, Math.floor(i / 4) * 512); f(); x.restore(); }; const col = (s, h) => { const n = s.length, q = h / n; [...s].forEach((ch, k) => { x.save(); x.translate(128, 20 + q * (k + .5)); x.scale(220 / 200, q / 215); x.font = `900 200px ${TC}`; x.fillText(ch, 0, 0); x.restore(); }); };
  cell(0, () => col(tr('road.slow'), 470)); cell(1, () => col(tr('road.forbidden'), 480));
  cell(2, () => { x.lineWidth = 16; x.strokeStyle = '#fff'; x.strokeRect(14, 14, 228, 484); x.save(); x.translate(128, 250); x.scale(1, 1.5); x.font = `900 120px ${TC}`; x.fillText(tr('road.scooter'), 0, -70, labelWidth(230)); x.fillText(tr('road.turn'), 0, 70, labelWidth(230)); x.restore(); });
  cell(3, () => { x.fillRect(108, 190, 40, 310); x.beginPath(); x.moveTo(128, 10); x.lineTo(210, 220); x.lineTo(46, 220); x.fill(); });
  cell(4, () => { x.save(); x.translate(128, 256); x.scale(1, 2); x.font = `900 100px ${LAT}`; x.fillText(tr('road.nine'), 0, 0, labelWidth(230)); x.restore(); }); cell(5, () => { x.save(); x.translate(128, 256); x.scale(1, 2); x.font = `900 110px ${LAT}`; x.fillText(tr('road.county'), 0, 0, labelWidth(230)); x.restore(); });
  cell(6, () => { x.fillRect(0, 0, 256, 512); }); cell(7, () => col(tr('road.stop'), 470)); return _dec = canvasTex(c, false);
}

export function roadMaterial(trk, reflect) {
  const d = trk.def, wet = d.wet ? 1 : 0; const m = new THREE.MeshStandardMaterial({ color: '#fff', roughness: .9, metalness: 0 });
  const u = { uN: { value: noiseTexture() }, uDec: { value: decalTexture() }, uRefl: { value: reflect?.texture || null }, uRM: { value: reflect?.matrix || new THREE.Matrix4() }, uLamp: { value: new THREE.Vector4(d.lampGap || 30, d.lampK || 0, d.hw, trk.length) }, uLampC: { value: new THREE.Color(d.lampCol || '#ffc27a') }, uLen: { value: trk.length }, uTone: { value: new THREE.Vector2(d.asphalt ?? 1, d.lanes ?? 2) }, uRed: { value: d.redLine ? 1 : 0 }, uFade: { value: 1 } };
  m.userData.u = u;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aR; attribute vec3 aD; varying vec4 vR; varying vec3 vD; varying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=aR; vD=aD; vWp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vR; varying vec3 vD; varying vec3 vWp; uniform sampler2D uN,uDec,uRefl; uniform mat4 uRM; uniform vec4 uLamp; uniform vec3 uLampC; uniform float uLen,uRed; uniform vec2 uTone; ${'' /* vR: lateral m, along m, half width, tunnel */}
      float ln(float x,float c,float w){ float a=fwidth(x)*.75; return smoothstep(w+a,w-a,abs(x-c)); }
      float gWet,gPud; vec3 gN;`)
      .replace('#include <color_fragment>', `
      float x=vR.x, sL=vR.y, hw=vR.z, tn=vR.w; vec2 p=vWp.xz;
      vec4 n1=texture2D(uN,p*.9), n2=texture2D(uN,p*.11), n3=texture2D(uN,p*.021), n4=texture2D(uN,vec2(x*.09,sL*.012));
      float grain=n1.r; float base=.052+.034*(n2.g-.5)+.03*(n3.a-.5); base*=uTone.x*(.72+.56*grain);
      float wheel=exp(-pow((abs(abs(x)-hw*.5)-.85)/.42,2.)); base*=1.-.16*wheel+.10*(n4.g-.5); // tyre-polished tracks
      float patchM=step(.82,texture2D(uN,floor(vec2(x*.32,sL*.075))*.137+.03).g+.18*step(.93,fract(sin(floor(sL*.075)*91.7)*43758.5))); base*=mix(1.,.72,patchM);
      float crack=(1.-smoothstep(.0,.055,texture2D(uN,p*.045).b))*smoothstep(.45,.7,n3.a)*(1.-patchM); base*=1.-.55*crack;
      vec3 col=vec3(base*1.0,base*1.0,base*1.03);
      float wear=smoothstep(.16,.42,n1.g*.6+n2.r*.5)*(1.-.5*wheel); float paint=0.; vec3 pc=vec3(.72);
      if(vD.z>2.5){ vec2 tq=vec2(x,sL)/vec2(.3,.3); tq.x+=.5*mod(floor(tq.y),2.); vec2 tf=abs(fract(tq)-.5); float jt=smoothstep(.5,.44,max(tf.x,tf.y)); float tv=fract(sin(dot(floor(tq),vec2(12.99,78.23)))*43758.5); vec3 pv=mix(vec3(.15,.13,.12),vec3(.20,.085,.06),step(.5,fract(floor(x/1.2)*.5))); col=pv*(.75+.4*tv)*(.7+.5*grain)*mix(.45,1.,jt); if(vD.x>.5) col=vec3(.24)*(.7+.5*grain); }
      else if(vD.z<.5){
        float dash=step(fract(sL/10.),.42);
        float cy=max(ln(x,.14,.055),ln(x,-.14,.055)); float ed=ln(abs(x),hw-.42,.075);
        paint=ed; if(uTone.y>2.5${d.fourLaneEnd ? ' && sL < '+d.fourLaneEnd.toFixed(1) : ''}) paint=max(paint,ln(abs(x),hw*.5-.1,.06)*dash);
        pc=mix(vec3(.72),vec3(.80,.47,.05),step(.001,cy)*step(abs(x),.4)); paint=max(paint,cy);
        float rd=ln(abs(x),hw-.13,.06)*uRed; pc=mix(pc,vec3(.62,.02,.02),step(.01,rd)); paint=max(paint,rd);
        float st=step(sL,1.1)+step(uLen-1.1,sL); if(st>.5){ vec2 q=floor(vec2(x,sL+uLen*step(sL,uLen*.5))*1.8); paint=1.; pc=vec3(mod(q.x+q.y,2.)<.5?.75:.02); }
      } else { vec2 q=vD.xy; paint=vD.z>1.5?step(.5,fract(q.x)):textureLod(uDec,q,max(0.,log2(max(length(dFdx(q)),length(dFdy(q)))*1024.)-.5)).r; paint=smoothstep(.3,.7,paint); pc=vec3(.74); if(paint*wear<.05)discard; }
      paint*=wear; col=mix(col,pc*(.8+.3*grain),paint);
      ${d.sand ? `float beach=sL+2.*x+(n2.g-.5)*7.;
      if(${d.sand.map(([a,b])=>`(beach>=${a.toFixed(1)} && beach<=${b.toFixed(1)})`).join(' || ')}){
        float streak=.5+.5*sin(beach*.79+5.*n3.g);
        float cover=clamp(.10+.72*n2.g+.26*streak-.28*wheel,.12,.86);
        col=mix(col,vec3(.79,.55,.245)*(.52+.64*grain+.24*n3.a),cover);
      }` : ''}
      gPud=0.; gWet=0.;
      ${wet ? `gWet=1.; gPud=smoothstep(.50,.66,n3.a*.75+n2.g*.28)*(1.-tn); col*=mix(.62,.42,gPud);` : ''}
      diffuseColor.rgb=col; vec2 e=vec2(1./256.,0.); float hx=texture2D(uN,p*.9+e.xy).r-grain, hz=texture2D(uN,p*.9+e.yx).r-grain; float nf=exp(-length(vViewPosition)*.05); gN=normalize(vec3(-hx*.8*nf*(1.-gPud)*(1.-.6*paint),1.,-hz*.8*nf*(1.-gPud)*(1.-.6*paint)));`)
      .replace('#include <normal_fragment_maps>', `normal=normalize(mat3(viewMatrix)*normalize(gN+ (inverseTransformDirection(normal,viewMatrix)-vec3(0.,1.,0.))));`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=mix(mix(.93-.14*wheel,.6,paint),mix(.34,.06,gPud),gWet);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { float g=uLamp.x, k=uLamp.y; float idx=floor(sL/g+.5); float sd=mod(idx,2.)<.5?1.:-1.; vec3 acc=vec3(0.); vec3 V=normalize(cameraPosition-vWp); vec3 Rf=reflect(-V,gN);
        if(k>0.) for(float q=-1.;q<=1.;q++){ float id=idx+q; float s2=mod(id,2.)<.5?1.:-1.; vec3 L=vec3(s2*(uLamp.z-1.2)-x, 7.6, id*g-sL); float d2=dot(L,L); float c=L.y/sqrt(d2); acc+=uLampC*k*c*c*c*60./d2; }
        reflectedLight.directDiffuse+=acc*diffuseColor.rgb*(1.-tn);
        if(tn>0.){ float a=0.; for(float q=-1.;q<=1.;q++){ float id=floor(sL/9.+.5)+q; vec3 L=vec3(-x,5.4,id*9.-sL); a+=12./dot(L,L); } reflectedLight.indirectDiffuse*=1.-tn; reflectedLight.indirectSpecular*=1.-tn; reflectedLight.directDiffuse=mix(reflectedLight.directDiffuse,vec3(0.),tn); reflectedLight.directSpecular*=1.-tn; reflectedLight.directDiffuse+=vec3(1.,.56,.2)*a*4.*diffuseColor.rgb*tn; } }`)
      .replace('#include <opaque_fragment>', `${wet ? `{ vec4 rp=uRM*vec4(vWp,1.); vec2 ru=rp.xy/rp.w; vec3 V=normalize(cameraPosition-vWp); float ds=length(cameraPosition-vWp); vec2 rip=vec2(texture2D(uN,p*.35+uSunT.w*vec2(.02,.013)).r,texture2D(uN,p*.35+.37-uSunT.w*vec2(.017,.01)).r)-.5;
        float rn=mix(.045,.008,gPud); ru+=(gN.xz*.6+rip*.25)*rn; float lod=mix(4.1,.5,gPud)*mix(.55,1.,clamp(ds/60.,0.,1.)); vec3 rc=vec3(0.); float st=mix(.10,.010,gPud); for(int i=0;i<7;i++){ float t=float(i)/6.-.35; rc+=textureLod(uRefl,ru+vec2(0.,t*st),lod).rgb; } rc/=7.;
        float fr=.045+.955*pow(1.-max(dot(V,vec3(0.,1.,0.)),0.),4.2); outgoingLight=mix(outgoingLight,outgoingLight*.55+rc,clamp(fr*mix(.46,1.25,gPud)+.03,0.,1.)*(1.-paint*.35)); }` : ''}
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'road' + wet + JSON.stringify([d.fourLaneEnd,d.sand]); return m;
}

export function roadMesh(trk, mat) {
  const N = trk.n, C = 10, chunk = 60, grp = new THREE.Group();
  for (let a = 0; a < N; a += chunk) {
    const e = Math.min(N, a + chunk), P = [], Nn = [], R = [], D = [], I = []; for (let k = a; k <= e; k++) { const i = k % N; const rx = -trk.tz[i], rz = trk.tx[i], b = trk.bank[i], g = trk.gr[i]; let nx = -trk.tx[i] * g + rx * b, nz = -trk.tz[i] * g + rz * b; const l = Math.hypot(nx, 1, nz); for (let c = 0; c <= C; c++) { const lat = (c / C * 2 - 1) * (trk.hw[i] + .35); P.push(trk.x[i] + rx * lat, trk.y[i] - lat * b, trk.z[i] + rz * lat); Nn.push(nx / l, 1 / l, nz / l); R.push(lat, k * trk.ds, trk.hw[i], trk.tun[i]); D.push(0, 0, 0); } }
    const W = C + 1; for (let r = 0; r < e - a; r++)for (let c = 0; c < C; c++) { const q = r * W + c; I.push(q, q + W, q + 1, q + 1, q + W, q + W + 1); } for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); G.setAttribute('aR', new THREE.Float32BufferAttribute(R, 4)); G.setAttribute('aD', new THREE.Float32BufferAttribute(D, 3)); G.setIndex(I); fixWinding(G); const m = new THREE.Mesh(G, mat); m.receiveShadow = true; grp.add(m);
  } return grp;
}
function fixWinding(G) { const p = G.attributes.position.array, I = G.index.array; const a = I[0] * 3, b = I[1] * 3, c = I[2] * 3; const ny = (p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]); if (ny < 0) for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } }
// painted decals share the road shader so puddles and lamps still apply. list: [cell, s, lat, w, len]
export function decalMesh(trk, mat, list) {
  const P = [], Nn = [], R = [], D = [], I = []; for (const [cell, s, lat, w, len, dir = 1] of list) { const st = Math.max(1, Math.ceil(len / 2)); const b0 = P.length / 3; for (let k = 0; k <= st; k++) { const q = trk.at(s + (k / st - .5) * len, 0); for (const e of [-1, 1]) { const l = lat + e * w / 2; const px = q.x - q.tz * l, pz = q.z + q.tx * l; P.push(px, q.y - l * q.bank + .012, pz); Nn.push(0, 1, 0); R.push(l, s + (k / st - .5) * len, q.hw, 0); let u = (e * dir * .5 + .5), v = k / st; if (dir < 0) v = 1 - v; if (cell === 6) D.push(l * .9 + .25, v, 2); else D.push((cell % 4 + .02 + u * .96) / 4, 1 - (Math.floor(cell / 4) + 1 - (.01 + v * .98)) / 2, 1); } } for (let k = 0; k < st; k++) { const q = b0 + k * 2; I.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); } }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); G.setAttribute('aR', new THREE.Float32BufferAttribute(R, 4)); G.setAttribute('aD', new THREE.Float32BufferAttribute(D, 3)); G.setIndex(I); fixWinding(G);
  const m2 = mat.clone(); m2.onBeforeCompile = mat.onBeforeCompile; m2.customProgramCacheKey = mat.customProgramCacheKey; m2.polygonOffset = true; m2.polygonOffsetFactor = -1; m2.polygonOffsetUnits = -1; const m = new THREE.Mesh(G, m2); m.receiveShadow = true; m.renderOrder = 1; return m;
}

// ------------------------------------------------ planar reflection for flat wet streets
export class PlanarReflection {
  constructor(renderer, w, h) { this.r = renderer; this.cam = new THREE.PerspectiveCamera(); this.cam.layers.set(1); this.matrix = new THREE.Matrix4(); this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); this.texture = this.rt.texture; }
  resize(w, h) { this.rt.setSize(w, h); }
  render(scene, cam) {
    const c = this.cam, e = cam.matrixWorld.elements; const pos = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld); pos.y = -pos.y; const f = new THREE.Vector3(-e[8], e[9], -e[10]), up = new THREE.Vector3(e[4], -e[5], e[6]).negate();
    c.position.copy(pos); c.up.set(e[4], -e[5], e[6]).negate(); up.copy(c.up); c.lookAt(pos.clone().add(f)); c.fov = cam.fov; c.aspect = cam.aspect; c.near = cam.near; c.far = cam.far; c.updateMatrixWorld(); c.projectionMatrix.copy(cam.projectionMatrix);
    this.matrix.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.02).applyMatrix4(c.matrixWorldInverse), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), pm = c.projectionMatrix.elements; const qx = (Math.sign(cp.x) + pm[8]) / pm[0], qy = (Math.sign(cp.y) + pm[9]) / pm[5], qw = (1 + pm[10]) / pm[14]; cp.multiplyScalar(2 / (cp.x * qx + cp.y * qy - cp.z + cp.w * qw)); pm[2] = cp.x; pm[6] = cp.y; pm[10] = cp.z + 1; pm[14] = cp.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const sh = this.r.shadowMap.autoUpdate; this.r.shadowMap.autoUpdate = false; this.r.setRenderTarget(this.rt); this.r.clear(); this.r.render(scene, c); this.r.setRenderTarget(null); this.r.shadowMap.autoUpdate = sh;
  }
  dispose() { this.rt.dispose(); }
}
