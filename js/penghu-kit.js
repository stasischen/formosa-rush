// Short-range surfaces keep their colour relief even when global prop detail is off.
import { THREE, RNG, noise2, sstep } from './core.js';
import { Field } from './textures.js';
import { Batch } from './world.js';

const clamp = x => Math.max(0, Math.min(1, x));
const maps = new Map();
function surface(kind) {
  if (maps.has(kind)) return maps.get(kind);
  const n = 256, f = new Field(n), data = new Uint8Array(n*n*4);
  const grain = f.grain(201), cloud = f.fbm(4,6,75,.72), wear = f.fbm(3,6,19,.68);
  const {ed,id} = f.cells(10,23,cloud,.95,1.36);
  const runs = f.noise(f.make(),72,4,1,53);
  for(let i=0;i<n*n;i++){
    const u=i%n/n,v=Math.floor(i/n)/n, grit=grain[i]-.5;
    const pores=grit*.35 + (cloud[i]-.5)*.9;
    const seam=clamp(ed[i]*10), stone=(.44+id[i]*.56+pores)*(.42+.58*seam);
    let c;
    if(kind==='lime'){
      const damp=clamp(1.38-v*3.7+runs[i]*.21+pores);
      const chip=clamp((wear[i]+.17*damp+.24*pores-.575)*23);
      const lime=(1.03+pores*.44+runs[i]*.05)*(1-.46*damp);
      c=[1,.9,.76].map(k=>lime*(1-chip)+k*stone*.71*chip);
    }else if(kind==='tile'){
      const wave=Math.cos(u*Math.PI*16), joint=(v*8)%1;
      const shade=.71+.32*wave+.17*Math.sin(u*Math.PI*16)+pores*.23;
      const t=shade*(joint<.09?.39:joint<.18?1.23:1);
      c=[t,t*.94,t*.87];
    }else if(kind==='basalt'){
      const fissure=clamp(.54+runs[i]*.51+pores*.63);
      const rust=clamp((wear[i]-.52+pores*.24)*6);
      const moss=clamp((cloud[i]-.636+grit*.17+runs[i]*.06)*12);
      const t=(.26+fissure*.54+pores*.45)*(.66+.34*seam);
      c=[t*(.67+.35*rust)+moss*.21,t*.78+moss*.32,t*(.96-.34*rust)-moss*.12];
    }else if(kind==='fracture'){
      const face=(.64+.13*id[i]+pores)*(ed[i]<.027?.31:1);
      c=[face,face*.97,face*.88];
    }else if(kind==='foam'){
      const spray=clamp((cloud[i]+.5*pores-.22-Math.abs(v-.5)*.95)*5);
      c=[.82,.98,1];
      data[i*4+3]=255*spray;
    }else{
      c=[stone,stone*.97,stone*.89];
    }
    for(let k=0;k<3;k++)data[i*4+k]=255*clamp(c[k]);
    if(kind!=='foam')data[i*4+3]=255;
  }
  const t=new THREE.DataTexture(data,n,n);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.generateMipmaps=true;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;
  t.anisotropy=4;t.needsUpdate=true;maps.set(kind,t);
  return t;
}

// World projection keeps masonry continuous across adjoining shapes. Roof UVs follow the slope.
export class Finish extends Batch {
  constructor(kind){super(320);this.kind=kind;}
  addTo(scene){
    const kind=this.kind;
    if(kind!=='tile')for(const g of this.m.values()){
      for(let i=0,j=0;i<g.p.length;i+=3,j+=2){
        const x=g.p[i],y=g.p[i+1],z=g.p[i+2],flat=Math.abs(g.n[i+1])>.72;
        const scale=kind==='lime'?6:kind==='basalt'?4.6:3.6;
        g.uv[j]=(flat||Math.abs(g.n[i])<Math.abs(g.n[i+2])?x:z)/scale;
        g.uv[j+1]=(flat?z:y)/scale;
      }
    }
    this.build(scene,new THREE.MeshStandardMaterial({map:surface(kind),vertexColors:true,roughness:.94}));
  }
}

export function yard(g,stone,seed){
  const r=RNG(seed);
  stone.color('#e8cea0').quad([-8,-.06,1.2],[8,-.06,1.2],[8,-.06,-13],[-8,-.06,-13]);
  for(let i=0;i<6;i++){
    const x=6.6+r.r(-.2,.2),z=-i*1.19;
    g.color(r.pick(['#bfb79c','#c5b89e','#a39c8f'])).box(x,-.08,z,1.77,.09,1.12,'b');
  }
  for(let i=0;i<28;i++){
    const a=r.r(-9,9),b=r.r(-18,-9),h=r.r(.23,.77);
    for(let k=-1;k<=1;k++){
      const tip=[a+.32*k,h,b+.18];
      g.color(k?'#799137':'#96a432').quad2([a-.15,0,b],[a+.15,0,b],tip,tip);
    }
  }
  for(let j=0;j<6;j++){
    const x=j<3?r.r(7.7,9.3):r.r(-5,5),z=j<3?r.r(-9,0):.88;
    const h=r.r(1.12,1.68);
    for(let k=0;k<10;k++){
      const a=x+r.r(-.44,.44),b=z+r.r(-.19,.19),tip=[a+r.r(-.48,.48),h*r.r(.48,.97),b+.14];
      g.color(r.pick(['#a9b32b','#55762b','#799537','#395e34'])).quad2([a-.09,0,b],[a+.09,0,b],tip,tip);
    }
    for(let k=0;k<2;k++){
      const a=x+r.r(-.38,.38),b=z+.16,y=h*r.r(.83,1.15);
      g.color('#5a722e').quad2([a-.024,0,b],[a+.024,0,b],[a+.016,y,b],[a-.016,y,b]);
      const petal=(t,r)=>[a+Math.cos(t)*r,y+Math.sin(t)*r,b+.38*Math.sin(t)*r];
      for(let m=0;m<7;m++){
        const t=m*.898;
        g.color('#ffca22').quad(petal(t-.38,.074),petal(t-.27,.17),petal(t+.27,.17),petal(t+.38,.074));
        g.color('#d6350d').quad([a,y,b],petal(t-.49,.101),petal(t+.49,.101),[a,y,b]);
      }
    }
  }
}

// Pull the turf back to the basalt here. The road and the sandy coast keep their original profiles.
export const inlet=s=>sstep(2350,2407,s)*sstep(2600,2517,s);

export function shoreEdge(t,e){
  const width=(t<2550?30:t<2600?16+.28*(2600-t):16)+4*Math.sin(t*.046+e);
  return width*(1-inlet(t))+inlet(t)*(12+.84*Math.sin(t*.31));
}

function joint(g,cap,h,radius,r){
  const spin=r.r(-.36,.36),lean=r.r(-.055,.055),tilt=r.r(-.31,.31);
  const corners=Array.from({length:6},(_,i)=>{
    const t=i*Math.PI/3+spin,d=radius*r.r(.89,1.1);
    return [Math.sin(t)*d,Math.cos(t)*d];
  });
  const ring=(y,k)=>corners.map(([x,z])=>[x*k+lean*y,y+tilt*x+.14*z+r.r(-.05,.05),z*k]);
  const foot=ring(-4.6,1.19),mid=ring(h*.39,1.05),rim=ring(h-.19*radius,.99),top=ring(h,.84);
  const tone=r.r(.74,1.18);
  for(let i=0;i<6;i++){
    const j=(i+1)%6, shade=tone*r.r(.78,1.16);
    // Vertex shading fades into the damp recesses without a horizontal seam.
    for(const [a,b,c,d] of [[foot,mid,.32,.73],[mid,rim,.73,1.08]]){
      const start=g.c.length;
      g.color('#999593',shade).quad(a[i],a[j],b[j],b[i]);
      for(let k=0;k<12;k++)g.c[start+k]*=k<6?c:d;
    }
    g.color(r.pick(['#bc926f','#bed185','#c7b59a']),tone).quad(rim[i],rim[j],top[j],top[i]);
  }
  cap.color('#ac9d8b',tone).quad(top[0],top[1],top[2],top[3]).quad(top[3],top[4],top[5],top[0]);
}

export function basalt({trk,scene}){
  const r=RNG(719),rock=new Finish('basalt'),caps=new Finish('fracture'),foam=new Batch(360);
  for(const e of [-1,1]){
    const place=(s,l,y=0,batch=rock)=>{
      const a=trk.at(s,l*e);
      return batch.g(a.x,a.z).at(a.x,y,a.z,a.yaw);
    };
    for(let s=2402;s<2529;s+=1.52){
      const peak=e===1?6:12, ridge=.53+.36*noise2(s*.056,e)+.17*Math.sin(s*.089);
      const envelope=sstep(2402,2417,s)*sstep(2529,2510,s);
      for(let k=0;k<5;k++){
        const l=9.8+k*1.42+r.r(-.34,.34)+noise2(s*.14,1.7*k)*.54;
        const t=s+k%2*.76+r.r(-.32,.32);
        const height=peak*envelope*(ridge+.32*noise2(t*.25,k*.64))*[.34,.67,1,.95,.55][k];
        joint(place(t,l),place(t,l,0,caps),Math.max(.18,height*r.r(.67,1.34)),r.r(.76,1.12),r);
      }
      // Broken talus at the road and in the surf.
      for(let j=0;j<7;j++){
        const wet=j<3,l=wet?r.r(16,19.6):r.r(7.65,9.7),d=r.r(.21,.89);
        const g=place(s+r.r(-.87,.87),l,wet?-4.26:-.2);
        const peak=[r.r(-.4,.4)*d,d*r.r(.75,1.9),0];
        const chips=Array.from({length:5},(_,i)=>{
          const a=i*1.257;
          return [Math.sin(a)*d,r.r(.1,.73)*d,Math.cos(a)*d];
        });
        g.color(r.pick(['#8e8574','#96918e','#655f54','#b3ac8a']));
        chips.forEach((a,i)=>{
          const b=chips[(i+1)%5];
          g.quad(a,b,peak,peak).quad([a[0],-.9,a[2]],[b[0],-.9,b[2]],b,a);
        });
      }
    }
    // Continue the scree around both headlands beyond the main colonnade.
    const beach=t=>shoreEdge(t,e)+.8*(16-10*inlet(t))+.93+noise2(t*.19,e);
    for(let t=2368;t<2588;t+=1.2){
      if(t>2402&&t<2528)continue;
      for(let j=0;j<4;j++){
        const l=beach(t)-j*2+r.r(-1,1),d=r.r(.7,1.95);
        joint(place(t,l),place(t,l,0,caps),-3.6+j*.86+r.r(-.42,1.1),d,r);
      }
    }
    const point=(s,l)=>{const a=trk.at(s,e*l);return [a.x,-3.94,a.z]};
    for(let s=2368;s<2588;s+=2){
      const a=trk.at(s),g=foam.g(a.x,a.z);

      const p=(t,k)=>point(t,beach(t)+k);
      g.quad2(p(s,-3),p(s+2,-3),p(s+2,4),p(s,4),[s/9,0,(s+2)/9,1]);
    }
  }
  rock.addTo(scene);caps.addTo(scene);
  foam.build(scene,new THREE.MeshBasicMaterial({map:surface('foam'),transparent:true,depthWrite:false}),{shadow:false});
}
