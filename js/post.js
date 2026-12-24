// HDR frame pipeline: MSAA scene -> bloom pyramid -> sun shafts -> motion blur -> grade and tone-map.
import { THREE, U } from './core.js';

const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const sm = (fs, u, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, ...extra });

export class Post {
  constructor(renderer) {
    this.r = renderer; this.cam = new THREE.Camera(); this.scene = new THREE.Scene(); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.prevVP = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.ivp = new THREE.Matrix4(); this.first = true;
    this.opt = { msaa: 4, bloom: true, blur: true, shafts: true };
    this.g = { exposure: 1, bloom: 0.6, bloomTh: 1.0, vig: 0.35, sat: 1.08, con: 1.04, lift: new THREE.Vector3(0, 0, 0), gain: new THREE.Vector3(1, 1, 1), shaft: 0, shaftCol: new THREE.Vector3(1, .8, .6), ca: 0.0, speed: 0, wet: 0, flash: 0, fade: 0 };
    this.down = sm(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float th;
      vec3 s(vec2 o){return max(textureLod(t,vUv+o*px,0.).rgb,0.);}
      vec3 k(vec3 c){return c/(1.+max(c.r,max(c.g,c.b))*.25*step(0.,th));}
      void main(){vec3 a=k(s(vec2(-1,-1)))+k(s(vec2(1,-1)))+k(s(vec2(-1,1)))+k(s(vec2(1,1)));vec3 b=k(s(vec2(-2,-2)))+k(s(vec2(2,-2)))+k(s(vec2(-2,2)))+k(s(vec2(2,2)))+2.*(k(s(vec2(0,-2)))+k(s(vec2(0,2)))+k(s(vec2(-2,0)))+k(s(vec2(2,0))))+4.*k(s(vec2(0)));
      vec3 c=a*.125+b*.03125; if(th>0.){float l=max(c.r,max(c.g,c.b));float q=clamp(l-th+.5,0.,1.);q=q*q*.5;c*=max(q,l-th)/max(l,1e-4);c=min(c,vec3(60.));}
      gl_FragColor=vec4(c,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } });
    this.up = sm(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float k;
      void main(){vec3 c=texture2D(t,vUv).rgb*4.;for(int i=0;i<4;i++){vec2 d=i==0?vec2(1,0):i==1?vec2(-1,0):i==2?vec2(0,1):vec2(0,-1);c+=2.*texture2D(t,vUv+d*px).rgb;}
      c+=texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb;gl_FragColor=vec4(c/16.*k,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });
    this.shaft = sm(`varying vec2 vUv;uniform sampler2D t,dp;uniform vec2 sp;uniform float asp;
      void main(){vec2 d=(sp-vUv);float l=length(d*vec2(asp,1.));vec2 st=d/36.;vec2 u=vUv+st*fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);float a=0.,w=1.;
      for(int i=0;i<36;i++){float z=step(.99999,textureLod(dp,u,0.).r);vec2 q=(u-sp)*vec2(asp,1.);a+=z*exp(-dot(q,q)*5.)*w;w*=.965;u+=st;}
      gl_FragColor=vec4(vec3(a/22.)*exp(-l*1.1),1.);}`, { t: { value: null }, dp: { value: null }, sp: { value: new THREE.Vector2() }, asp: { value: 1 } });
    this.final = sm(`varying vec2 vUv;uniform sampler2D t,b,s,dp;uniform vec2 res,sp;uniform mat4 ivp,pvp;uniform vec4 car;uniform vec3 camP;
      uniform float aa,ex,bk,vig,sat,con,sh,mb,ca,tm,fl,fade,spd,wet,near,far;uniform vec3 lift,gain,shc;
      float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.432951)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.);}
      vec3 tm1(vec2 p){vec3 q=textureLod(t,p,0.).rgb*ex;return sqrt(q/(1.+max(q.r,max(q.g,q.b))));}
      vec3 fxaa(vec2 p){vec2 r=1./res;const vec3 K=vec3(.299,.587,.114);vec3 m=tm1(p);float M=dot(m,K),a=dot(tm1(p+vec2(-.5,-.5)*r),K),b=dot(tm1(p+vec2(.5,-.5)*r),K),c=dot(tm1(p+vec2(-.5,.5)*r),K),e=dot(tm1(p+vec2(.5,.5)*r),K);
        float lo=min(M,min(min(a,b),min(c,e))),hi=max(M,max(max(a,b),max(c,e)));if(hi-lo>max(.03,hi*.09)){vec2 d=vec2(-((a+b)-(c+e)),(a+c)-(b+e));d=clamp(d/(min(abs(d.x),abs(d.y))+max((a+b+c+e)*.03,.004)),-6.,6.)*r;
          vec3 A=.5*(tm1(p-d/6.)+tm1(p+d/6.)),B=.5*A+.25*(tm1(p-d*.5)+tm1(p+d*.5));float l=dot(B,K);m=l<lo||l>hi?A:B;}
        m*=m;return m/max(1.-max(m.r,max(m.g,m.b)),1e-3)/ex;}
      float lin(float z){return near*far/(far-z*(far-near));}
      void main(){vec2 u=vUv;vec2 c0=u-.5;
        if(wet>0.){vec2 g=u*vec2(res.x/res.y,1.)*9.;vec2 id=floor(g);float n=h(id);vec2 q=fract(g)-.5-(vec2(h(id+3.),h(id+7.))-.5)*.6;float a=fract(tm*.23+n*7.);float r=.10*n*smoothstep(1.,.2,a)*step(.72,n);float l=length(q);u+=q*(1.-smoothstep(r*.3,r+1e-4,l))*step(1e-3,r)*-.5*wet;}
        vec3 c;float d=textureLod(dp,u,0.).r;
        vec2 v=vec2(0.);
        if(mb>0.){vec4 w=ivp*vec4(u*2.-1.,d*2.-1.,1.);w/=w.w;vec4 p=pvp*w;vec2 pu=p.xy/p.w*.5+.5;v=(u-pu)*mb;float lv=length(v);v*=min(1.,.045/max(lv,1e-5));
          vec2 e=(vUv-car.xy)/car.zw;float m=smoothstep(.75,1.25,length(e));float z=lin(d);m=max(m,smoothstep(9.,15.,z));v*=m*(1.-.9*smoothstep(22.,75.,z));}
        float j=h(gl_FragCoord.xy+fract(tm)*61.)-.5;
        vec2 o=c0*dot(c0,c0)*ca;
        if(dot(v,v)*res.x*res.x>1.){c=vec3(0.);vec3 W=vec3(0.);for(int i=0;i<12;i++){float k=(float(i)+j)/11.-.5;float ks=k*7.;float f=fract(ks)-.5;vec2 q=u+v*k-o*f*2.;vec3 sw=vec3(.5+f,1.-abs(f)*1.2,.5-f);vec2 e=(q-car.xy)/car.zw;float w=mix(.02,1.,step(.8,length(e)));c+=min(textureLod(t,q,0.).rgb,40.)*w*sw;W+=w*sw;}c/=W;}
        else if(aa>0.)c=fxaa(u);else{c=textureLod(t,u,0.).rgb;if(ca>0.){c.r=textureLod(t,u-o,0.).r;c.b=textureLod(t,u+o,0.).b;}}
        c=max(c,0.);c+=texture2D(b,u).rgb*bk;c+=texture2D(s,u).r*shc*sh;
        c*=ex;float vg=1.-vig*smoothstep(.12,.85,dot(c0,c0)*2.);c*=vg;
        c=aces(c);c=pow(c,vec3(1./2.2));
        float L=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(L),c,sat);c=(c-.5)*con+.5;c=c*gain+lift*(1.-c);
        c+=(h(gl_FragCoord.xy+fract(tm*7.)*100.)-.5)*.022;c=mix(c,vec3(1.),fl);c*=1.-fade;gl_FragColor=vec4(clamp(c,0.,1.),1.);}`, {
      t: { value: null }, b: { value: null }, s: { value: null }, dp: { value: null }, res: { value: new THREE.Vector2() }, sp: { value: new THREE.Vector2() }, ivp: { value: this.ivp }, pvp: { value: this.prevVP }, car: { value: new THREE.Vector4(.5, .35, .2, .2) }, camP: { value: new THREE.Vector3() },
      aa: { value: 0 }, ex: { value: 1 }, bk: { value: .1 }, vig: { value: .3 }, sat: { value: 1 }, con: { value: 1 }, sh: { value: 0 }, mb: { value: 0 }, ca: { value: 0 }, tm: { value: 0 }, fl: { value: 0 }, fade: { value: 0 }, spd: { value: 0 }, wet: { value: 0 }, near: { value: .1 }, far: { value: 1000 }, lift: { value: this.g.lift }, gain: { value: this.g.gain }, shc: { value: this.g.shaftCol } });
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
  }
  resize(w, h) {
    this.w = w; this.h = h; this.dispose(); const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.rt = new THREE.WebGLRenderTarget(w, h, { ...o, samples: this.opt.msaa }); this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.mips = []; let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push(new THREE.WebGLRenderTarget(a, b, { ...o, depthBuffer: false })); }
    this.srt = new THREE.WebGLRenderTarget(Math.max(2, w >> 2), Math.max(2, h >> 2), { ...o, depthBuffer: false }); this.first = true;
  }
  dispose() { this.rt?.depthTexture?.dispose(); this.rt?.dispose(); this.mips?.forEach(m => m.dispose()); this.srt?.dispose(); }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(scene, camera, dt) {
    const r = this.r, g = this.g, o = this.opt; r.setRenderTarget(this.rt); r.clear(); r.render(scene, camera); const stats = { ...r.info.render };
    this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); this.ivp.copy(this.vp).invert(); if (this.first) { this.prevVP.copy(this.vp); this.first = false; }
    const ac = r.autoClear; r.autoClear = false; const F = this.final.uniforms;
    if (o.bloom) {
      let src = this.rt; const D = this.down.uniforms; this.mips.forEach((m, i) => { D.t.value = src.texture; D.px.value.set(1 / src.width, 1 / src.height); D.th.value = i ? 0 : g.bloomTh; this.pass(this.down, m); src = m; });
      const P = this.up.uniforms; for (let i = this.mips.length - 1; i > 0; i--) { const m = this.mips[i]; P.t.value = m.texture; P.px.value.set(1 / m.width, 1 / m.height); P.k.value = 0.85; this.pass(this.up, this.mips[i - 1]); }
      F.b.value = this.mips[0].texture;
    } else F.b.value = this.black;
    let sh = 0; if (o.shafts && g.shaft > 0) { const s = this._s ??= new THREE.Vector3(); s.set(U.sun.x, U.sun.y, U.sun.z).multiplyScalar(1000).add(camera.position).project(camera); const inF = s.z < 1 && s.z > 0 ? 1 : 0; const e = Math.max(Math.abs(s.x), Math.abs(s.y)); sh = inF * g.shaft * THREE.MathUtils.clamp(2.1 - e, 0, 1); if (sh > 0.001) { const Q = this.shaft.uniforms; Q.dp.value = this.rt.depthTexture; Q.sp.value.set(s.x * .5 + .5, s.y * .5 + .5); Q.asp.value = this.w / this.h; this.pass(this.shaft, this.srt); } }
    F.s.value = sh > 0.001 ? this.srt.texture : this.black; F.sh.value = sh;
    F.aa.value = o.msaa ? 0 : 1; F.t.value = this.rt.texture; F.dp.value = this.rt.depthTexture; F.res.value.set(this.w, this.h); F.ex.value = g.exposure; F.bk.value = g.bloom * 0.3; F.vig.value = g.vig; F.sat.value = g.sat; F.con.value = g.con; F.mb.value = o.blur ? Math.min(1, 0.0085 / Math.max(dt, .004)) : 0; F.ca.value = g.ca; F.tm.value = U.sun.w % 97; F.fl.value = g.flash; F.fade.value = g.fade; F.wet.value = g.wet; F.near.value = camera.near; F.far.value = camera.far;
    this.pass(this.final, null); r.autoClear = ac; this.prevVP.copy(this.vp); return stats;
  }
}
