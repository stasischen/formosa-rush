// Short-range surfaces keep their colour relief even when global prop detail is off.
import { THREE, RNG } from './core.js';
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
    }else{
      c=[stone,stone*.97,stone*.89];
    }
    for(let k=0;k<3;k++)data[i*4+k]=255*clamp(c[k]);
    data[i*4+3]=255;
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
        const scale=kind==='lime'?6:3.6;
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
