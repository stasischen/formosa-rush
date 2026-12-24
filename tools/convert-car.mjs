// Rebuilds js/carmesh.js from the Khronos "Car Concept" sample (CC BY 4.0): node tools/convert-car.mjs path/to/CarConcept.glb
import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';import {weld,dequantize} from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';import {MeshoptDecoder,MeshoptSimplifier as S} from 'meshoptimizer';import fs from 'fs';
await S.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'draco3d.decoder':await draco3d.createDecoderModule(),'meshopt.decoder':MeshoptDecoder});
const d=await io.read(process.argv[2]);await d.transform(dequantize());
const skip=/HoodInterior|HoodUnder|RearHatch|DoorR06|DoorL06|Emblem|License|SteeringHandle|PedalAccel|PedalBrake|SteeringCylinder|SteeringWheel03/;
const cls=(m,n)=>{m=m||'';if(/Rim1/.test(m))return'rimB';if(/Rim2/.test(m))return'rimS';if(/Tire/.test(m))return'tire';if(/Paint 1/.test(m))return'paint1';if(/Paint 2/.test(m))return'paint2';if(/Glass/.test(m))return'glass';if(/Headlight/.test(m))return'head';if(/Brakelight/.test(m))return'brake';if(/Signal/.test(m))return'signal';if(/Interior 3/.test(m))return'trim';if(/^Brake$/.test(m))return'caliper';if(/Disc/.test(m))return'disc';if(/Mirror/.test(m))return'chrome';return'black'};
const mulN=(m,v)=>{const x=m[0]*v[0]+m[4]*v[1]+m[8]*v[2],y=m[1]*v[0]+m[5]*v[1]+m[9]*v[2],z=m[2]*v[0]+m[6]*v[1]+m[10]*v[2];const l=Math.hypot(x,y,z)||1;return[x/l,y/l,z/l]};
const mul=(m,v)=>[m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12],m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13],m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14]];
function gather(ratioFn){const G={};
 const visit=(n,wheel)=>{const nm=n.getName();if(skip.test(nm))return n.listChildren().forEach(c=>visit(c,wheel));
  const w=/^Wheel/.test(nm)?nm.slice(0,nm.startsWith('WheelFront')?11:10):wheel;
  if(!(w&&!/^WheelRearL/.test(w))){const me=n.getMesh();if(me)for(const p of me.listPrimitives()){const c=cls(p.getMaterial()?.getName(),nm);
    const P=p.getAttribute('POSITION'),N=p.getAttribute('NORMAL'),I=p.getIndices();const M=n.getWorldMatrix();
    const pos=new Float32Array(P.getCount()*3),nor=new Float32Array(P.getCount()*3);const t=[];
    const off=w?[0.98,0.38,-1.31]:[0,0,0];
    for(let i=0;i<P.getCount();i++){const q=mul(M,P.getElement(i,t));pos.set([q[0]-off[0],q[1]-off[1],q[2]-off[2]],i*3);nor.set(mulN(M,N.getElement(i,t)),i*3)}
    let idx=new Uint32Array(I?I.getArray():[...Array(P.getCount()).keys()]);
    const r=ratioFn(nm,c,idx.length/3);
    if(r.t===0)continue;
    if(r.t<idx.length/3){const tgt=Math.floor(r.t)*3;const [ni]=r.sloppy?S.simplifySloppy(idx,pos,3,null,tgt,r.e):S.simplify(idx,pos,3,tgt,r.e,r.lock?['LockBorder']:[]);idx=ni}
    if(!idx.length)continue;
    const key=(w?'w_':'b_')+c;(G[key]??=[]).push({pos,nor,idx})}}
  n.listChildren().forEach(c=>visit(c,w))};
 d.getRoot().listScenes()[0].listChildren().forEach(c=>visit(c,null));
 const out={};for(const k in G){const map=new Map(),p=[],n=[],ix=[];let tri=0;for(const g of G[k])for(const i of g.idx){const a=[...g.pos.subarray(i*3,i*3+3)],b=[...g.nor.subarray(i*3,i*3+3)];const key=a.map(x=>Math.round(x*5000)).join()+'|'+b.map(x=>Math.round(x*30)).join();let q=map.get(key);if(q===undefined){q=p.length/3;map.set(key,q);p.push(...a);n.push(...b)}ix.push(q)}
  const ii=[];for(let i=0;i<ix.length;i+=3)if(ix[i]!==ix[i+1]&&ix[i+1]!==ix[i+2]&&ix[i]!==ix[i+2])ii.push(ix[i],ix[i+1],ix[i+2]);out[k]={p,n,i:ii}}
 return out}
const lod0=gather((n,c,t)=>{if(/Wipers$/.test(n))return{t:500,e:.02};if(c==='rimB')return{t:2600,e:.01};if(c==='caliper')return{t:260,e:.05};if(c==='rimS')return{t:700,e:.01};if(/Interior|Cage|Pillar/.test(n))return{t:t*.22,e:.02};if(c.startsWith('paint'))return{t:t*.42,e:.0012,lock:true};if(c==='glass')return{t:t*.35,e:.002,lock:true};return{t:t*.35,e:.006}});
const lod1=gather((n,c,t)=>{if(/Wiper|DoorHandle|Handle/.test(n))return{t:0,e:1};if(c==='rimB')return{t:420,e:.05};if(c==='caliper'||c==='disc')return{t:40,e:.3};if(c==='rimS')return{t:120,e:.1};if(c==='tire')return{t:140,e:.1};if(/Seats/.test(n))return{t:t*.03,e:.1};if(/InteriorFloor$/.test(n))return{t:t*.1,e:.2,sloppy:1};if(/Interior|Cage|Pillar|Pedal/.test(n)&&c==='black')return{t:0,e:1};if(c==='black')return{t:t*.12,e:.03,sloppy:1};if(/Interior/.test(n))return{t:t*.05,e:.1,sloppy:1};if(c.startsWith('paint'))return{t:t*.07,e:.012,lock:false};if(c==='glass')return{t:t*.05,e:.02};return{t:t*.05,e:.05}});
// encode
let meta={},bufs=[],off=0;const put=(ta)=>{const b=Buffer.from(ta.buffer,ta.byteOffset,ta.byteLength);const pad=(4-(b.length%4))%4;bufs.push(b,Buffer.alloc(pad));const o=off;off+=b.length+pad;return o};
for(const [L,o] of [['l0',lod0],['l1',lod1]]){meta[L]={};let T=0;for(const k in o){const g=o[k];const nv=g.p.length/3;T+=g.i.length/3;
 const q=new Int16Array(g.p.map(x=>Math.round(x/2.6*32767)));const nn=new Int8Array(g.n.map(x=>Math.round(x*127)));const big=nv>65535;const ii=big?new Uint32Array(g.i):new Uint16Array(g.i);
 meta[L][k]={v:nv,n:g.i.length,p:put(q),q:put(nn),i:put(ii),b:big?1:0};console.log(L,k,nv,g.i.length/3)}console.log(L,'TOTAL',T)}
const all=Buffer.concat(bufs);console.log('bytes',all.length);
fs.writeFileSync(new URL('../js/carmesh.js',import.meta.url),`// Car body mesh, quantised. Derived from "Car Concept" (Khronos glTF Sample Assets, CC BY 4.0),\n// itself based on a public-domain model by Unity Fan. Logos and textures removed; simplified into two levels of detail.\nexport const META=${JSON.stringify(meta)};\nexport const DATA="${all.toString('base64')}";\n`);
