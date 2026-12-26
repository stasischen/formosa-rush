// Volumetric-cloud sky, marched once per track into an equirect HDR map and reused for lighting.
import { THREE, RNG, mod, clamp, nextFrame, U } from './core.js';

let noise3;
function cloudNoise() {
  if (noise3) return noise3; const N = 48, d = new Uint8Array(N * N * N * 4), r = RNG(99);
  const W = [4, 8, 16].map(C => { const p = new Float32Array(C * C * C * 3); for (let i = 0; i < p.length; i++)p[i] = r(); return { C, p }; });
  const V = [4, 8, 16].map(C => { const p = new Float32Array(C * C * C); for (let i = 0; i < p.length; i++)p[i] = r(); return { C, p }; });
  const wor = ({ C, p }, x, y, z) => { x *= C; y *= C; z *= C; const X = x | 0, Y = y | 0, Z = z | 0; let m = 9; for (let k = -1; k < 2; k++)for (let j = -1; j < 2; j++)for (let i = -1; i < 2; i++) { const a = X + i, b = Y + j, c = Z + k, q = (mod(a, C) + C * (mod(b, C) + C * mod(c, C))) * 3; const dx = a + p[q] - x, dy = b + p[q + 1] - y, dz = c + p[q + 2] - z, e = dx * dx + dy * dy + dz * dz; if (e < m) m = e; } return 1 - Math.min(1, Math.sqrt(m)); };
  const val = ({ C, p }, x, y, z) => { x *= C; y *= C; z *= C; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let a = x - X, b = y - Y, c = z - Z; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c); const G = (i, j, k) => p[mod(X + i, C) + C * (mod(Y + j, C) + C * mod(Z + k, C))]; const l = (q, w, t) => q + (w - q) * t; return l(l(l(G(0, 0, 0), G(1, 0, 0), a), l(G(0, 1, 0), G(1, 1, 0), a), b), l(l(G(0, 0, 1), G(1, 0, 1), a), l(G(0, 1, 1), G(1, 1, 1), a), b), c); };
  let o = 0; for (let k = 0; k < N; k++)for (let j = 0; j < N; j++)for (let i = 0; i < N; i++) { const x = i / N, y = j / N, z = k / N; const w0 = wor(W[0], x, y, z), w1 = wor(W[1], x, y, z), w2 = wor(W[2], x, y, z); const f = val(V[0], x, y, z) * .55 + val(V[1], x, y, z) * .3 + val(V[2], x, y, z) * .15; d[o++] = clamp((f * .5 + (w0 * .6 + w1 * .3 + w2 * .1) * .5) * 1.15 * 255, 0, 255); d[o++] = clamp((w1 * .65 + w2 * .35) * 255, 0, 255); d[o++] = f * 255; d[o++] = 255; }
  noise3 = new THREE.Data3DTexture(d, N, N, N); noise3.wrapS = noise3.wrapT = noise3.wrapR = THREE.RepeatWrapping; noise3.minFilter = noise3.magFilter = THREE.LinearFilter; noise3.format = THREE.RGBAFormat; noise3.needsUpdate = true; return noise3;
}

const FS = /* glsl */`
precision highp float; precision highp sampler3D;
uniform sampler3D uN; uniform vec3 uSun,uSunCol,uZen,uMid,uHor,uGnd,uCl,uCs,uAmb; uniform vec4 uC; uniform vec4 uGlow; uniform float uCirrus; uniform vec2 uRes; uniform float uSeed;
varying vec2 vUv;
#define PI 3.14159265
float dens(vec3 p,bool hi){ float h=(p.y-uC.z)/uC.w; if(h<0.||h>1.)return 0.;
  vec3 q=p*.00011+uSeed; float b=texture(uN,q*vec3(1,1.6,1)).r; float big=texture(uN,q*.23+.4).b; float cov=uC.x+(big-.5)*.55;
  float prof=smoothstep(0.,.12,h)*smoothstep(1.,.35,h); float d=b*prof-(1.-cov); if(d<=0.)return 0.;
  if(hi){ d-=(1.-texture(uN,q*5.3).g)*.16*(1.-d); d-=(1.-texture(uN,q*17.).g)*.05; }
  return clamp(d*uC.y,0.,1.); }
void main(){
  float th=(vUv.x-.5)*2.*PI, ph=(vUv.y-.5)*PI; vec3 rd=vec3(cos(ph)*cos(th),sin(ph),cos(ph)*sin(th));
  float y=max(rd.y,0.); vec3 c=mix(uHor,uMid,smoothstep(0.,.22,y)); c=mix(c,uZen,smoothstep(.12,.75,y));
  float sd=max(dot(rd,uSun),0.); c+=uSunCol*(pow(sd,6.)*.10+pow(sd,48.)*.35+pow(sd,400.)*1.2)*smoothstep(-.12,.05,rd.y);
  c+=uGlow.rgb*exp(-abs(rd.y)*uGlow.w);
  if(rd.y>.005&&uCirrus>0.){ vec2 q=rd.xz/(rd.y+.12); float a=texture(uN,vec3(q*vec2(.05,.16)+.2,.3)).b*.6+texture(uN,vec3(q*vec2(.2,.7),.7)).b*.4; a=smoothstep(.46,.8,a)*uCirrus*smoothstep(0.,.25,rd.y); c=mix(c,uCl*(.55+.6*pow(sd,3.)),a); }
  if(rd.y>.012){ float t0=uC.z/rd.y,t1=(uC.z+uC.w)/rd.y; t1=min(t1,t0+9000.); const int N=56; float dt=(t1-t0)/float(N); float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);
    float T=1.; vec3 L=vec3(0); float ph1=.35+.9*pow(sd,5.)+.25*pow(sd,40.); float dist=0.;
    for(int i=0;i<N;i++){ float t=t0+(float(i)+j)*dt; vec3 p=rd*t; float d=dens(p,true); if(d>.003){ float s=0.; for(int k=1;k<=5;k++)s+=dens(p+uSun*float(k*k)*28.,false)*float(k)*11.; float h=(p.y-uC.z)/uC.w;
        float be=exp(-s*.075); float pw=1.-exp(-s*.12-d*2.); vec3 li=uCl*(be*mix(.65,1.,pw)*ph1*2.3+.10*exp(-s*.015))+mix(uCs,uAmb,h)*(.55+.6*h);
        float a=1.-exp(-d*dt*.02); L+=T*a*li; if(dist==0.)dist=t; T*=1.-a; if(T<.01)break; } }
    float fade=exp(-max(dist-1500.,0.)*.000085); c=mix(c,c*T+L,fade*smoothstep(.012,.07,rd.y)); }
  if(rd.y<0.)c=mix(c,uGnd,smoothstep(0.,-.06,rd.y));
  gl_FragColor=vec4(max(c,0.),1.);
}`;

const col = h => new THREE.Color(h);
export async function bakeSky(renderer, s, quality = 1) {
  const W = quality >= 2 ? 4096 : quality >= 1 ? 2048 : 1024, H = W / 2;
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
  const k = (h, m = 1) => { const c = col(h); return new THREE.Vector3(c.r * m, c.g * m, c.b * m); };
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, fragmentShader: FS, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', uniforms: {
    uN: { value: cloudNoise() }, uSun: { value: s.sun.clone().normalize() }, uSunCol: { value: k(s.sunCol, s.sunGlow ?? 1) }, uZen: { value: k(s.zenith, s.k ?? 1) }, uMid: { value: k(s.mid, s.k ?? 1) }, uHor: { value: k(s.horizon, s.k ?? 1) }, uGnd: { value: k(s.ground, s.k ?? 1) },
    uCl: { value: k(s.cloudLit, s.ck ?? 1) }, uCs: { value: k(s.cloudShade, s.ck ?? 1) }, uAmb: { value: k(s.cloudAmb, s.ck ?? 1) }, uC: { value: new THREE.Vector4(s.cover, s.dens ?? 3, s.base ?? 1100, s.thick ?? 1300) }, uGlow: { value: new THREE.Vector4(...k(s.glow || '#000', s.glowK ?? 1).toArray(), s.glowF ?? 9) }, uCirrus: { value: s.cirrus ?? 0.5 }, uRes: { value: new THREE.Vector2(W, H) }, uSeed: { value: s.seed ?? 0 } } });
  const sc = new THREE.Scene(), cam = new THREE.Camera(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); q.frustumCulled = false; sc.add(q);
  const S = quality >= 1 ? 8 : 3; rt.scissorTest = true; const ac = renderer.autoClear; renderer.autoClear = false;
  // Low quality splits 512 rows three ways. Rounding position and height
  // separately leaves an unpainted latitude across the sky.
  for (let i = 0; i < S; i++) {
    const y = Math.floor(i * H / S);
    rt.scissor.set(0, y, W, Math.floor((i + 1) * H / S) - y); renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(null); if (i % 2) await nextFrame(); }
  renderer.autoClear = ac; rt.scissorTest = false; rt.scissor.set(0, 0, W, H); mat.dispose(); q.geometry.dispose();
  rt.texture.mapping = THREE.EquirectangularReflectionMapping; return rt;
}

export function skyDome(tex, s) {
  const c = col(s.sunCol);
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: tex }, sun: { value: s.sun.clone().normalize() }, sc: { value: new THREE.Vector3(c.r, c.g, c.b).multiplyScalar(s.disc ?? 0) }, st: { value: s.stars ?? 0 }, ds: { value: s.discSize ?? 0.99975 }, uT: { value: U.sun } },
    vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 d;uniform sampler2D t;uniform vec3 sun,sc;uniform float st,ds;uniform vec4 uT;
    float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    void main(){vec3 r=normalize(d);vec2 u=vec2(atan(r.z,r.x)*.15915494+.5,asin(clamp(r.y,-1.,1.))*.31830989+.5);vec3 c=textureLod(t,u,0.).rgb;
    float s=dot(r,sun);float lum=dot(c,vec3(.3));c+=sc*smoothstep(ds,ds+.00012,s)*smoothstep(3.5,.6,lum);
    if(st>0.&&r.y>0.){vec3 g=floor(r*190.);float n=h(g);if(n>.9965){float tw=.6+.4*sin(uT.w*3.+n*4000.);vec3 q=fract(r*190.)-.5;c+=st*tw*smoothstep(.35,0.,length(q))*r.y*smoothstep(.12,.0,lum);}}
    gl_FragColor=vec4(c,1.);}` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.layers.enable(1); mesh.layers.enable(2); return mesh;
}
