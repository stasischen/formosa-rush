import './test-language.mjs';
// Node 22.15+ maps the same bundled three.js as index.html, without a DOM.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
registerHooks({resolve(spec,ctx,next){
  return spec==='three' ? {shortCircuit:true,url:new URL('../vendor/three.module.min.js',import.meta.url).href} : next(spec,ctx);
}});
const { Track }=await import('../js/track.js'), { PlayerCar }=await import('../js/physics.js');
const { CARS }=await import('../js/cars.js'), { Pilot }=await import('../js/assist.js');
// Two laps recorded before adding surface or wind effects. Check exact crossing frames.
const baseline={taipei:[4259,8357],jiufen:[4564,9000],taroko:[4177,8176]};
for(const id of [...Object.keys(baseline),'penghu']){
  const trk=new Track((await import('../js/stage-'+id+'.js')).default.track);
  if(id==='penghu'){
    for(const [a,b,dir] of trk.def.gusts){
      assert.equal(trk.gustAt(a-100,110)[2],dir);
      assert.equal(trk.wind(a-1,60),0);
      assert.equal(Math.sign(trk.wind((a+b)/2,60)),dir);
    }
    assert(trk.sandAt(3300,0)&&!trk.sandAt(500,0));
  }
  for(const car of (baseline[id]?CARS.slice(0,1):CARS)){
    const p=new PlayerCar(car,trk),pilot=new Pilot(p,trk),frames=[];
    let peak=0,at=0;
    for(let i=1;i<=12000&&frames.length<2;i++){
      const prev=p.loc.s,c=pilot.drive({gas:1,brake:0,steer:0,nitro:true},'easy');
      for(let j=0;j<2;j++){
        p.step(1/120,c);
        assert.equal(p.scrape,0,id+' '+car.id+' rail at '+p.loc.s);
      }
      if(p.speed>peak){peak=p.speed;at=p.loc.s}
      if(prev-p.loc.s>trk.length/2) frames.push(i);
    }
    if(baseline[id])assert.deepEqual(frames,baseline[id]);
    else {assert.equal(frames.length,2);assert(at<1400)}
    console.log(id,car.id,frames,'peak km/h',Math.round(peak*3.6),'at',Math.round(at));
  }
}

// Hold the handbrake through the left bend, then let easy steering recover.
// The original 50 ms mobile step could throw the car into the right rail at 3397 m.
const coast = new Track((await import('../js/stage-penghu.js')).default.track);
for (const fps of [20, 30, 60]) for (const lat of [-2, 0, 2]) {
  const p = new PlayerCar(CARS[0], coast), pilot = new Pilot(p, coast);
  p.reset(3240, lat);
  p.vx = p.loc.tx * 54; p.vz = p.loc.tz * 54;
  let slid = false;
  for (let i = 0; i < 8 * fps && p.loc.s < 3440; i++) {
    const drift = p.loc.s > 3265 && p.loc.s < 3305;
    const c = pilot.drive({ gas: 1, steer: 0, brake: 0, drift }, 'easy', 1 / fps);
    for (let j = 0; j < 120 / fps; j++) {
      p.step(1 / 120, c);
      if (p.drift) slid = true;
      assert.equal(p.scrape, 0, 'sand exit rail at ' + p.loc.s);
    }
  }
  assert(slid && p.loc.s >= 3440);
}
