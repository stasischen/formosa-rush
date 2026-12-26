// County Road 203 – distances along the road are in metres.
import { THREE, Geo, propMaterial, RNG, cv, canvasTex, SER } from './core.js';
import { buildSea, Batch, signMaterial } from './world.js';
import { chevrons } from './props.js';

const route = [[-700,-200,140],[760,-200,106],[900,-52,73],[776,94,64],
  [844,235,62],[690,375,84],[536,270,67],[402,345,92],[195,268,130],
  [-65,402,142],[-370,290,115],[-575,380,104],[-872,180,122],[-850,-170,124]];
const white = '#fff9e5', blue = '#0785b6', red = '#ed3f16';
let plaque;
function gateway(ctx,s) {
  const a=ctx.trk.at(s), g=ctx.props.g(a.x,a.z).at(a.x,0,a.z,a.yaw+Math.PI);
  for(const side of [-1,1]){
    g.color('#d9cec0').box(side*10.45,-1,0,2.1,3,3);
    g.color(white).box(side*10.45,2,0,1.55,2,2.2);
    g.color(blue).box(side*10.45,1.7,0,2.15,.25,3.05);
  }
  const pt=(i,d,z)=>[(10.45+d)*Math.cos(i*Math.PI/40),4+(6.9+d)*Math.sin(i*Math.PI/40),z];
  g.color(white).pbr(.65,0,.35);
  for(let i=0;i<40;i++){
    for(const z of [-1,1])g.quad2(pt(i,-.78,z),pt(i,.78,z),pt(i+1,.78,z),pt(i+1,-.78,z));
    for(const d of [-.78,.78])g.quad2(pt(i,d,-1),pt(i,d,1),pt(i+1,d,1),pt(i+1,d,-1));
  }
  g.at();
  if(!plaque){
    const c=cv(1024,160),x=c.getContext('2d');
    x.fillStyle='#fff9e5';x.fillRect(0,0,1024,160);x.fillStyle='#b72316';
    x.font='900 132px '+SER;x.textAlign='center';
    [...'澎湖跨海大橋'].forEach((t,i)=>x.fillText(t,92+i*168,129));
    plaque=new THREE.MeshBasicMaterial({map:canvasTex(c,true,false,8)});
  }
  const m=new THREE.Mesh(new THREE.PlaneGeometry(10.6,1.66),plaque);
  m.position.set(a.x-a.tx*1.02,10,a.z-a.tz*1.02);m.rotation.y=a.yaw+Math.PI;ctx.scene.add(m);
}
function turbines({scene,props},pm){
  const rotors=[];
  for(const [x,z,h] of [[-555,-279,52],[-380,-310,59],[-118,-115,49],[91,-87,58],[366,-282,64],[550,-310,52],[-620,196,50]]){
    const g=props.g(x,z),b=new Geo();
    g.color('#626465').cyl(x,-6,z,9,6,7,8);
    g.color(white).pbr(.6,0,.35).cyl(x,1,z,2,.95,h-1,10).box(x-1,h-1,z,6,2.4,2.5);
    g.color(red).cyl(x,2,z,2,1.98,1,10);
    for(let i=0;i<3;i++){
      const a=i*2*Math.PI/3,pt=(r,w)=>[r*Math.cos(a)-w*Math.sin(a),r*Math.sin(a)+w*Math.cos(a),0];
      b.color(white).pbr(.6,0,.48).quad2(pt(0,-.6),pt(.16*h,-1.6),pt(.62*h,.1),pt(.62*h,.7));
      b.quad2(pt(0,-.6),pt(.62*h,.7),pt(.16*h,1.3),pt(0,.6));
      b.color(red).quad2(pt(.62*h,.1),pt(.67*h,.35),pt(.67*h,.7),pt(.62*h,.7));
    }
    b.color(white).rod([0,0,-1],[0,0,1],1.4,10);
    const m=new THREE.Mesh(b.build(),pm);m.position.set(x-4,h,z);m.rotation.order='YXZ';m.rotation.y=-1.2;
    scene.add(m);rotors.push(m);
  }
  return (dt,t)=>rotors.forEach((m,i)=>m.rotation.z=i*1.4+t*(.56+.04*i));
}
const gusts=[[320,465,1],[690,855,-1],[1060,1200,1]];
function windsocks({trk,props}){
  for(const [start,end,dir] of gusts)for(let s=start-110;s<end;s+=55){
    const a=trk.at(s,-dir*9.1),g=props.g(a.x,a.z).at(a.x,0,a.z,a.yaw);
    g.color('#e2e9ee').cyl(0,0,0,.088,.06,5.1);
    for(let i=0;i<5;i++){
      const pt=j=>[-dir*j*.78,5-j*.09,0];
      g.color(i%2?white:red).pbr(.7,0,.25).rod(pt(i),pt(i+1),.52-.068*i,8);
    }
    g.at();
  }
}
function house(g,r){
  const h=r.r(3.3,4.6),trim=r()<.5?'#009597':'#ab2e20';
  g.color(r()<.6?'#e6d5b7':'#c59475').pbr(.96).tex('stone').box(0,-.2,0,10,h+.2,7);
  g.color(trim).pbr(.72).tex('wood').box(0,0,3.55,2,2.9,.2);
  for(const e of [-1,1]){
    for(const x of [1.24,4.8])g.color('#a9452e').box(x*e,0,3.57,.32,h,.23);
    g.color('#273638').box(3*e,1.24,3.55,1.68,1.5,.12);
    for(const y of [1.16,2.73])g.color(white).box(3*e,y,3.63,1.98,.12,.2);
    for(let j=-2;j<=2;j++)g.color(trim).box(3*e+.33*j,1.24,3.66,.075,1.54,.1);
    g.color('#9a3b29').quad2([5*e,h,-3.5],[5*e,h,3.5],[5*e,h+1.7,0],[5*e,h+1.7,0]);
    g.color('#b03219').pbr(.78).tex('ceramic').quad2([-5.6,h+1.8,0],[5.6,h+1.8,0],[5.6,h,4.4*e],[-5.6,h,4.4*e]);
    for(let j=-12;j<=12;j++)g.color('#ec6232',r.r(.72,1.1)).rod([j*.46,h+1.8,0],[j*.46,h,4.4*e],.11,4);
    g.color('#e55e28').rod([4*e,h+1.9,0],[5.8*e,h+2.52,0],.18);
    g.color('#65261b').box(0,h-.22,e*4.25,11.3,.26,.24);
  }
  g.color('#df5825').box(0,h+1.72,0,10,.38,.38);
  g.color('#fa3420').pbr(.72,0,.3);
  for(const x of [-1.3,1.3])g.cyl(x,h-1.04,4,.33,.38,.74,8);
}
function shore({props,trk}){
  const r=RNG(203);
  for(let s=1400;s<4320;s+=8){
    const a=trk.at(s),g=props.g(a.x,a.z),town=s<2600;
    for(const e of [-1,1]){
      const pt=(t,l,y)=>{const q=trk.at(t,l*e);return [q.x,y,q.z]};
      const width=t=>(t<2600?30:16)+4*Math.sin(t*.046+e);
      const strip=(l,h,m,k)=>g.quad2(pt(s,l(s),h),pt(s+8,l(s+8),h),pt(s+8,m(s+8),k),pt(s,m(s),k));
      g.color(town?'#afae72':'#f2ce83').pbr(.95).tex('concrete');
      strip(()=>5,-.11,width,-.11);
      strip(width,-.11,t=>width(t)+16,-5);
      if(town&&s%24==0&&r()<.8){
        const q=trk.at(s,(a.hw+r.r(6.8,10))*e);
        house(g.at(q.x,0,q.z,a.yaw+e*Math.PI/2),r);g.at();
      }else if(r()<(town?.26:.09)){
        const q=trk.at(s,(a.hw+r.r(5,10))*e);
        g.at(q.x,0,q.z,a.yaw).pbr(.95).tex('concrete');
        for(let j=-3;j<=3;j++)for(let k=0;k<2;k++){
          const h=(4-Math.abs(j))*r.r(.65,1.75)+k*.65;
          g.color('#514e4e',r.r(.6,1.4)).cyl(k*1.42,-2,j*1.58+k*.79,.98,.92,h+2,6,true,Math.PI/6);
        }
        g.at();
      }
    }
  }
}
function bridge({trk,props}){
  for(let i=0;i<trk.n;i+=2){
    const s=i*trk.ds,a=trk.at(s),b=trk.at(Math.min(s+2*trk.ds,trk.length)),g=props.g(a.x,a.z);
    const d=Math.hypot(a.x-b.x,a.z-b.z),w=(a.hw+b.hw)/2;
    g.at((a.x+b.x)/2,0,(a.z+b.z)/2,Math.atan2(b.x-a.x,b.z-a.z));
    g.color('#a89e8c').box(0,-1.1,0,w*2+2,1.07,d+.25);
    if(i%18===0)g.box(0,-6,0,5,5,2.6);
    for(const e of [-1,1]){
      const x=e*(w+.73);
      if(s>=1440&&s<2590){
        g.color('#746e5c').pbr(.98).tex('stone').box(x,-.2,0,.55,1.22,d+.19);
        for(let j=0;j<3;j++)for(let k=0;k<4;k++){
          const col=['#d0b893','#a39d88','#b8ad94','#868278'][(i+j*5+k*3)%4];
          const z=k-1.7+(j%2)*.4,y=j*.355,l=x-e*.34;
          g.color(col).quad2([l,y,z],[l,y,z+.96],[l,y+.33,z+.91],[l,y+.33,z+.04]);
          if(j===2)g.box(x,1,z,.68,.09,.98,'b');
        }
        continue;
      }
      g.color(white).box(x,-.08,0,.5,.36,d+.14);
      g.box(x,.23,0,.29,.84,.4);
      g.color(blue).box(x,.52,0,.14,.095,d+.11).box(x,.94,0,.24,.145,d+.11);
      g.color('#ff9e03').box(x,.72,-.21,.24,.14,.035);
    }
    g.at();
  }
}
export default {
  id:'penghu', name:'澎湖', en:'Penghu', route:'縣道 203', shield:'c203', laps:2,
  desc:'穿過澎湖跨海大橋白拱，留意側風。收油切入漁村連彎，再沿沙岸甩尾。',
  track:{fillet:route, hw:8.5, widths:[[.35,.615,5.9],[.62,.958,7]], lanes:4, easyMargin:1.25, fourLaneEnd:1430, gusts, sand:[[2640,2740],[2920,3030],[3260,3350],[3460,3540],[3830,3935]], lampK:0, lampGap:40, bank:0, asphalt:1.6},
  sky:{sun:new THREE.Vector3(.48,.58,-.85),sunCol:'#ffde94',zenith:'#0358b4',mid:'#279ee6',horizon:'#ffe8bd',ground:'#82959a',
    cloudLit:'#fff6de',cloudShade:'#98badb',cloudAmb:'#deecff',cover:.43,dens:3.7,base:920,thick:1240,cirrus:.22,disc:75,sunGlow:.47,seed:5.8},
  light:{sun:'#ffdf9e',sunK:4.3,shadow:true,hemiSky:'#e2f2ff',hemiGround:'#c8ab89',hemiK:.65,env:.8},
  fog:{color:'#b1ddec',density:.00068,falloff:.003,max:.97,sun:'#ffe0a8',sunK:.17},
  grade:{exposure:1,bloom:.31,bloomTh:1.5,vig:.21,sat:1.14,con:1.07},
  weather:'clear',ambience:'sea',headlights:0,traffic:[],
  async build(ctx){
    const {scene,trk,props,tick}=ctx,pm=propMaterial(),signs=new Batch(480);
    await tick('架設跨海大橋');
    buildSea(scene,(x,z)=>-10-4*Math.sin(x*.016+z*.03),{x0:-2400,x1:2400,z0:-2000,z1:2000,y:-4,step:50,shallow:'#00cdbf',deep:'#02549c',dd:14,env:.48});
    bridge(ctx);windsocks(ctx);gateway(ctx,53);gateway(ctx,1390);
    shore(ctx);
    const update=turbines(ctx,pm);
    chevrons(props,signs,trk,1.18);
    props.build(scene,pm);signs.build(scene,signMaterial(1));
    const v=(s,l,y)=>{const a=trk.at(s,l);return [a.x,y,a.z]};
    return {update,shots:[
      {from:v(0,-38,21),to:v(21,-13,9),look:v(65,0,5),look2:v(75,0,4),dur:3},
      {from:v(225,-76,38),to:v(362,-59,19),look:v(365,0,2),look2:v(466,0,3),dur:3},
      {from:v(2080,-24,19),to:v(2140,-15,8),look:v(2160,0,2),look2:v(2190,0,2),dur:2.6}
    ]};
  }
};
