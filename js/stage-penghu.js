// County Road 203 – distances along the road are in metres.
import { THREE, Geo, propMaterial, RNG, cv, canvasTex, SER } from './core.js';
import { buildSea, Batch, signMaterial } from './world.js';
import { Finish, yard } from './penghu-kit.js';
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
// Local +z faces the road. The lane-facing end walls matter as much as the doors.
function homestead(g,type,side,r,lime,tile,stone,paper){
  const plaster=['#f4ddb4','#d68d68','#f3e8d5'][type], trim=['#126962','#315e84','#ad3022'][type];
  const h=[3.9,3.2,4.8][type]+r.r(-.25,.25), front=type===2?0:-5.8;
  const span=type===2?5.5:6;
  const roof=r.pick(['#c44a26','#99351e','#ce562c']);
  function windowAt(x,z){
    g.pbr(.8).color('#eed6aa').box(x,1.12,z,1.98,1.87,.22);
    g.color('#202e32').box(x,1.26,z+.1,1.68,1.56,.1);
    for(let i=-2;i<=2;i++)g.color(trim).box(x+i*.34,1.27,z+.19,.09,1.56,.1);
    g.color('#4c2d21').box(x,1.13,z+.2,2.16,.12,.42);
    for(const y of [1.7,2.46])g.color(trim).box(x,y,z+.2,1.8,.074,.12);
    g.color(trim).box(x,2.98,z+.12,2.25,.15,.6);
  }
  // Main hall and tiled slopes.
  lime.color(plaster).box(0,-.22,front-3,11,h-.36,6);
  // Cast shade from projecting tiles, also visible without a shadow map.
  lime.color(plaster,.54).box(0,h-.58,front-3,11,.58,6);
  stone.color('#8e7561').box(0,0,front-3,11.12,1.12,6.1);
  for(const e of [-1,1]){
    const z=front-3;
    tile.color(roof).quad2([-span,h+1.95,z],[span,h+1.95,z],[span,h,z+3.75*e],[-span,h,z+3.75*e],[0,0,5,1.8]);
    for(let i=-11;i<=11;i++)g.color('#f4824a').rod([i*span/11.5,h+1.95,z],[i*span/11.5,h,z+3.75*e],.085,4);
    g.color('#722f24').box(0,h-.23,z+3.68*e,12,.26,.22);
    g.color(white).box(e*1.3,0,front+.08,.24,h,.33);
    g.color(trim).box(e*1.1,0,front+.24,.19,h,.3);
    if(type===2||type===1&&e===side)windowAt(e*3.65,front);
    // Curved saddle crest on the tall firewalls, brick coping over limewash.
    const x=e*5.54, profile=type===2?[.2,.6,.93,1.6,2.65,2.85,2.65,1.6,.93,.6,.2]:[.1,2.08,.1];
    const top=i=>[x,h+profile[i],z-3.6+7.2*i/(profile.length-1)];
    for(let i=1;i<profile.length;i++){
      const a=top(i-1),b=top(i);
      lime.color(white).quad2([x,h-.1,a[2]],[x,h-.1,b[2]],b,a);
      g.color('#ad321c').rod(a,b,.16,5);
    }
    if(type===2){
      g.color('#762920').box(x,0,z, .16,h, .3);
      for(const j of [-1,1]){
        const u=z+j*1.49;
        g.color('#162e35').box(x,1.42,u,.18,1.65,1.3);
        for(let k=-2;k<=2;k++)g.color(trim).box(x,1.42,u+k*.3,.24,1.65,.095);
        for(const y of [1.39,2.3,3.06])g.color('#94361e').box(x,y,u,.32,.11,1.48);
        g.color('#ddac68').box(x,3.18,u,.48,.095,1.64);
      }
    }
  }
  g.color(trim).box(0,0,front+.1,2.25,3,.24);
  g.color('#7f291b').box(0,3,front+.25,2.4,.34,.18);
  const crest=t=>[span*t,h+2.08+.72*t**8,front-3];
  for(let k=-8;k<8;k++){
    const a=crest(k/8),b=crest((k+1)/8);
    g.color('#852916').quad2([a[0],h+1.9,a[2]],[b[0],h+1.9,b[2]],b,a);
    g.color('#c84625').rod(a,b,.155,6);
  }
  for(const e of [-1,1]){
    g.color('#672818').box(e*.054,.08,front+.24,.043,2.96,.035);
    g.color('#f0b537').cyl(e*.24,1.78,front+.27,.079,.079,.14,7);
    const x=e*1.32;
    paper.color('#ffffff').quad([x-.15,.55,front+.32],[x+.15,.55,front+.32],[x+.15,3.24,front+.32],[x-.15,3.24,front+.32],e>0?[0,0,.5,1]:[.5,0,1,1]);
  }
  g.color('#11655c').box(0,3.17,front+.35,2.56,.33,.14);
  for(let j=-4;j<=4;j++){
    const x=j*.275;
    g.color(j%2?'#f79428':'#ffe3a0').quad([x-.105,3.34,front+.43],[x,3.23,front+.43],[x+.105,3.34,front+.43],[x,3.45,front+.43]);
  }
  // Two projecting wings form a courtyard. A single wing leaves an open work yard.
  for(const e of type===0?[-1,1]:type===1?[-side]:[]){
    const x=3.65*e,y=h-.35;
    lime.color(plaster).box(x,-.18,-2.85,3.72,y-.21,5.9);
    lime.color(plaster,.55).box(x,y-.39,-2.85,3.72,.39,5.9);
    lime.color(white).quad2([x-1.86,y,.1],[x+1.86,y,.1],[x,y+1.35,.1],[x,y+1.35,.1]);
    for(const j of [-1,1]){
      tile.color(roof).quad2([x,y+1.42,-6],[x,y+1.42,.55],[x+j*2.24,y,.55],[x+j*2.24,y,-6],[0,0,3,1.2]);
      for(let k=0;k<10;k++)g.color('#e46a38').rod([x,y+1.43,-k*.62+.48],[x+j*2.24,y,-k*.62+.48],.064,4);
      g.color('#d5562d').rod([x,y+1.42,.55],[x+j*2.24,y,.55],.15);
      g.color('#ab4830').box(x+1.76*j,0,.12,.21,y,.19);
    }
    windowAt(x,.1);
  }
  for(const e of [-1,1]){
    g.color('#fc3817').pbr(.7,0,.28).cyl(e*1.35,h-1.02,front+.64,.34,.39,.86,8);
    g.color('#ffbc42').cyl(e*1.35,h-1.25,front+.64,.065,.1,.26,5);
  }
}
function fishingRack(g,net){
  g.pbr(.87).tex('wood').color('#704023');
  for(const x of [-2.3,2.3])g.box(x,-.2,0,.14,3.42,.15);
  g.box(0,2.86,0,5.28,.14,.14);
  for(let i=-5;i<=5;i++){
    const x=i*.41,y=2.85-.48*(1-(i/5)**2);
    if(net){
      g.color('#1e6b68').rod([x,2.9,0],[x-.55,1.05,0],.028,3).rod([x-.55,2.9,0],[x,1.05,0],.028,3);
      g.color(i%2?white:'#ff6918').pbr(.55,0,.15).cyl(x,y,.1,.175,.14,.3,6);
    }else{
      const t=2.7-.09*(i%3);
      g.color('#473331').rod([x,2.9,0],[x,t,0],.018,3);
      g.color(i%2?'#d2d6c9':'#dba85b').quad2([x,t,0],[x+.16,t-.4,.02],[x,t-.83,0],[x-.16,t-.4,-.02]);
      g.color('#43342b').box(x,t-.24,.027,.068,.068,.042);
      g.color('#aa6631').quad2([x,t-.77,0],[x+.17,t-1.04,0],[x,t-.99,0],[x-.17,t-1.04,0]);
    }
  }
}
function village({props,trk,scene},stonework){
  const walls=new Finish('lime'),roofs=new Finish('tile'),couplets=new Batch(400);
  const c=cv(128,512),ink=c.getContext('2d');
  ink.fillStyle='#ce200e';ink.fillRect(0,0,128,512);
  ink.fillStyle='#ffdd79';ink.font='bold 56px '+SER;ink.textAlign='center';
  ['一帆風順年年好','萬事如意步步高'].forEach((line,k)=>
    [...line].forEach((ch,j)=>ink.fillText(ch,k*64+32,58+j*72)));

  const r=RNG(203);
  for(const side of [-1,1]){
    let i=0;
    for(let s=1460+(side>0?6:0);s<2580;s+=s>=1800&&s<2250?18:24){
      const lane=s>=1800&&s<2250;
      if(s>2380&&s<2540 || !lane&&r()<.21)continue;
      const type=([0,2,1,0,1,2,1,0,2,0,1][i++%11]+(side>0?1:0))%3, a=trk.at(s),yaw=a.yaw+side*Math.PI/2;
      const q=trk.at(s,side*(a.hw+(lane?2.12:r.r(2.8,5.5))));
      const g=props.g(q.x,q.z);
      const local=batch=>batch.g(q.x,q.z).at(q.x,0,q.z,yaw);
      const stone=local(stonework);
      homestead(local(props),type,side,r,local(walls),local(roofs),stone,local(couplets));
      yard(g,stone,s*3+side);
      if(type!==2){
        const along=type===1?side*3.1:0;
        const t=trk.at(s-side*along,side*(a.hw+1.58));
        fishingRack(g.at(t.x,0,t.z,yaw),type===1);
      }
      g.at();
    }
  }
  walls.addTo(scene);roofs.addTo(scene);
  couplets.build(scene,new THREE.MeshStandardMaterial({map:canvasTex(c,true,false,4)}));
}
// Flat normals on each of the six faces keep the joints visible without
// surface textures. A sloping fracture and pale lip break up the skyline.
function column(g,x,z,h,radius,r){
  const tilt=r.r(-.17,.17), lean=r.r(-.055,.055);
  const ring=(size,base)=>Array.from({length:6},(_,i)=>{
    const a=i*Math.PI/3+Math.PI/6, dx=radius*Math.sin(a),dz=radius*Math.cos(a);
    return [x+size*dx+(base<0?0:lean),base+(base<0?0:tilt*dx+.09*dz),z+size*dz];
  });
  const foot=ring(1,-1.8),edge=ring(.99,h-.14*radius),top=ring(.91,h);
  const tone=r.r(.75,1.25);
  for(let i=0;i<6;i++){
    const j=(i+1)%6;
    g.color('#535865',tone*(i%2?.84:1.07)).quad(foot[i],foot[j],edge[j],edge[i]);
    g.color('#999387',tone).quad(edge[i],edge[j],top[j],top[i]);
  }
  g.color('#b2a590',tone).quad(top[0],top[1],top[2],top[3]).quad(top[3],top[4],top[5],top[0]);
}
function basalt({trk,props}){
  const r=RNG(719);
  for(const [s,e,n,height] of [[2412,1,8,6],[2440,-1,14,10],[2498,-1,16,12],[2518,1,9,5]]){
    const a=trk.at(s,e*10.6);
    const g=props.g(a.x,a.z).at(a.x,0,a.z,a.yaw).pbr(.94).tex('concrete');
    for(let k=0;k<4;k++)for(let j=-n;j<=n;j++){
      const taper=Math.max(.08,1-(j/n)**2),h=height*taper*(.13+.26*k)*r.r(.63,1.18);
      column(g,-e*k*1.35,(j+(k%2)*.5)*1.56,.38+h,.88,r);
    }
    g.at();
  }
}
function shore({props,trk}){
  const r=RNG(203);
  // Exposed tips in a low fan at the beach, with sand between the rows.
  const fan=trk.at(3319,-11.8),bank=props.g(fan.x,fan.z).at(fan.x,0,fan.z,fan.yaw);
  const chips=RNG(28);
  for(let i=-8;i<=8;i++)for(let k=0;k<3;k++){
    const h=(.5+k*1.14)*(1-Math.abs(i)/9)*chips.r(.68,1.05);
    column(bank,k*1.28,h*.55+i*1.53+.76*(k%2),h,.78,chips);
  }
  bank.at();
  for(let s=1400;s<4320;s+=8){
    const a=trk.at(s),g=props.g(a.x,a.z),town=s<2600;
    for(const e of [-1,1]){
      const pt=(t,l,y)=>{const q=trk.at(t,l*e);return [q.x,y,q.z]};
      const width=t=>(t<2600?30:16)+4*Math.sin(t*.046+e);
      const strip=(l,h,m,k)=>g.quad2(pt(s,l(s),h),pt(s+8,l(s+8),h),pt(s+8,m(s+8),k),pt(s,m(s),k));
      g.color(town?'#afae72':'#f2ce83').pbr(.95).tex('concrete');
      strip(()=>5,-.11,width,-.11);
      strip(width,-.11,t=>width(t)+16,-5);
      if(!town&&r()<.09){
        // Small outcrops get lower towards the road, leaving a sandy verge.
        const q=trk.at(s,(a.hw+5.6)*e);
        g.at(q.x,0,q.z,a.yaw);
        for(let j=-4;j<=4;j++)for(let k=0;k<3;k++){
          const h=.12+(1-Math.abs(j)/5)*(.4+k*.73)*r.r(.5,1.1);
          column(g,-e*k*.88,j*1.02+(k%2)*.51,h,.56,r);
        }
        g.at();
      }
    }
  }
}
function oysterBeds({trk,props}){
  for(const [s,side] of [[2680,-1],[2970,1],[3360,1],[3520,-1],[3890,1]]){
    const a=trk.at(s,side*51),g=props.g(a.x,a.z).at(a.x,-4,a.z,a.yaw+.46);
    for(let row=-1;row<=1;row++){
      const x=row*8;
      g.pbr(.92).tex('wood').color('#735035');
      for(const e of [-1,1])g.box(x+e*1.65,.98,0,.23,.22,27);
      g.color('#995330').cyl(x,0,-12,.11,.11,5.7);
      g.color(row===0?white:red).quad2([x,5.7,-12],[x+1,5.1,-8.8],[x,4.42,-12],[x,4.42,-12]);
      for(let j=-3;j<=3;j++){
        const z=j*4.1;
        g.color('#9a7045').box(x,1.2,z,4.2,.16,.22);
        for(const e of [-1,1]){
          g.color('#544333').cyl(x+e*1.63,-.6,z,.14,.12,3.1+.54*Math.cos(j+e),5);
          if(j%2)g.color(e===1?'#df4a17':'#1074ac').rod([x+e*1.4,.38,z-.6],[x+e*1.4,.38,z+.6],.61,7);
        }
      }
    }
    g.at();
  }
}
function bridge({trk,props},stonework){
  const r=RNG(445);
  for(let i=0;i<trk.n;i+=2){
    const s=i*trk.ds,a=trk.at(s),b=trk.at(Math.min(s+2*trk.ds,trk.length)),g=props.g(a.x,a.z);
    const d=Math.hypot(a.x-b.x,a.z-b.z),w=(a.hw+b.hw)/2;
    g.at((a.x+b.x)/2,0,(a.z+b.z)/2,Math.atan2(b.x-a.x,b.z-a.z));
    g.color('#a89e8c').box(0,-1.1,0,w*2+2,1.07,d+.25);
    if(i%18===0)g.box(0,-6,0,5,5,2.6);
    for(const e of [-1,1]){
      const x=e*(w+.73);
      if(s>=1440&&s<2590){
        const wall=stonework.g(a.x,a.z).at((a.x+b.x)/2,0,(a.z+b.z)/2,Math.atan2(b.x-a.x,b.z-a.z));
        wall.color('#dcc8a6').box(x,-.2,0,.6,1.13,d+.16,'b');
        for(let k=0;k<6;k++){
          const z=d*((k+.5)/6-.5),l=d/12+.018,h=r.r(1,1.22),w=r.r(.3,.39);
          const top=[[-w,h-.065,-l],[-w,h,l],[w,h+.045,l],[w,h-.02,-l]].map(([u,y,v])=>[x+u,y,z+v]);
          wall.color(r.pick(['#eadbbb','#c1ae8d','#beb498','#f0d3a2'])).quad(...top);
          for(let m=0;m<4;m++){
            const A=top[m],B=top[(m+1)%4];
            wall.quad(B,A,[A[0],.86,A[2]],[B[0],.86,B[2]]);
          }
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
    const stonework=new Finish('stone');
    bridge(ctx,stonework);windsocks(ctx);gateway(ctx,53);gateway(ctx,1390);
    shore(ctx);oysterBeds(ctx);village(ctx,stonework);stonework.addTo(scene);basalt(ctx);
    const update=turbines(ctx,pm);
    chevrons(props,signs,trk,1.18);
    props.build(scene,pm);signs.build(scene,signMaterial(1));
    const v=(s,l,y)=>{const a=trk.at(s,l);return [a.x,y,a.z]};
    return {update,shots:[
      {from:v(0,-38,21),to:v(21,-13,9),look:v(65,0,5),look2:v(75,0,4),dur:3},
      {from:v(2478,5,23),to:v(2503,1,16),look:v(2497,-12,5),look2:v(2511,-13,4),dur:2.7},
      {from:v(225,-76,38),to:v(362,-59,19),look:v(365,0,2),look2:v(466,0,3),dur:3},
      {from:v(2080,-24,19),to:v(2140,-15,8),look:v(2160,0,2),look2:v(2190,0,2),dur:2.6}
    ]};
  }
};
