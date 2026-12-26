// Driving help between the controls and the car.
//  easy   the car follows the road and slows for corners; left/right only picks where on the road to run
//  normal the player steers; the car slows for corners and leans away from the barriers
//  pro    nothing is touched
import { clamp, angDiff } from './core.js';
export class Pilot {
  constructor(car, trk) { this.p = car; this.trk = trk; this.reset();
    // corner speeds for a car that stays in its own lane; trk.vmax is for the racing line, which is wider
    const N = trk.n, v = this.vc = new Float32Array(N), R = Math.max(1, Math.round(5 / trk.ds)); for (let i = 0; i < N; i++) { let k = 0; for (let j = -R; j <= R; j++) k += trk.k[(i + j + N) % N]; v[i] = Math.min(82, Math.sqrt(20.5 / Math.max(Math.abs(k) / (2 * R + 1), 1e-4))); }
    for (let q = 0; q < 2; q++) for (let i = N - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[(i + 1) % N] ** 2 + 2 * 15 * trk.ds)); }
  reset() { this.want = null; this.was = 0; this.free = 9; }
  drive(inp, mode, dt = 1 / 60) {
    if (mode === 'pro') return { ...inp, assist: 0 };
    const p = this.p, T = this.trk, L = p.loc, V = p.speed, easy = mode === 'easy', c = { ...inp, assist: easy ? 0 : .6 };
    // On exposed courses reserve room for crosswind, a sideways car and contact.
    const margin = easy ? T.def.easyMargin || 0 : 0;
    const surface = T.sandAt(L.s,L.lat) ? .86 : 1;
    // corner speed: the track already knows the braking distance to every bend
    const j = T.at(L.s + 5 + V * .28, 0).i, onLine = clamp(1.6 - Math.abs(L.lat - T.line[j]) * .5, 0, 1); const vt = (this.vc[j] + (Math.max(T.vmax[j], this.vc[j]) - this.vc[j]) * onLine) * Math.sqrt(p.def.grip * (T.sandAt(j*T.ds,L.lat) ? .86 : 1)) * (easy ? p.drift ? 1.06 : .975 : 1.07);
    if (V > vt) { c.gas = 0; c.brake = Math.max(c.brake, clamp((V - vt - 1) / 5, 0, 1)); } if (V > vt - 2) c.nitro = false;
    const rx = -L.tz, rz = L.tx, vl = p.vx * rx + p.vz * rz + (T.def.gusts ? T.wind(L.s,V) : 0), edge = L.hw - p.half - .35;
    const n = T.at(L.s + V * .3, 0).i, k = T.k[n], room = Math.min(edge, T.hw[n] - p.half - .35) - margin, grip = 23.5 * p.def.grip * surface * (c.brake > .1 ? .93 : 1), have = Math.min((p.drift ? 23 * p.def.grip * surface : grip) / Math.max(V, 5), V / 6.5);
    // fastest sideways speed that can still be stopped before the barrier with the grip the bend leaves over
    const kk = [k, T.k[T.at(L.s + V * .6, 0).i], T.k[T.at(L.s + V * .95, 0).i]]; const most = d => { const x = Math.max(0, room - d * (L.lat + vl * .2)), a = Math.max(1.5, grip - V * V * Math.max(0, ...kk.map(q => -d * q))); return Math.min(x * 1.4, Math.sqrt(1.2 * a * x)); }, hi = most(1), lo = -most(-1); c.align = easy ? 4 : 3;
    if (!easy) { const over = vl > hi ? hi - vl : vl < lo ? lo - vl : 0; if (over && V > 8) c.steer = clamp(c.steer + clamp(3 * over / V / have, -1.3, 1.3) * (p.drift ? .6 : 1), -1, 1); return c; }
    // At a sand exit the tyres recover before the drift angle has faded.
    // Ease the alignment rate to avoid snapping across the opposite lane.
    if (p.beta && T.def.sand?.some(([,end]) => L.s >= end - 20 && L.s <= end + 70)) c.align = 3.5;
    // lane keeping: a damped slide towards the wanted distance from the centre line, on top of the road's own bend.
    // Sideways speed is capped and fades out near the barrier, so holding a direction never ends in the wall.
    const s = inp.steer, ty = Math.atan2(L.tx, L.tz), off = angDiff(V > 5 ? Math.atan2(p.vx, p.vz) : p.yaw, ty);
    if (this.want === null) this.want = L.lat; if (s) this.want = L.lat; else if (this.was) this.want = L.lat + vl * .3; this.was = s;
    this.free = s ? 0 : this.free + dt; if (this.free > .7) this.want += (T.line[T.at(L.s + 6 + V * .36, 0).i] * .9 - this.want) * Math.min(1, dt * 1.3); // left alone, ease back to the racing line
    this.want = clamp(this.want, -room, room); let vd = s ? s * Math.min(8, 2 + V * .2) : clamp((this.want - L.lat) * 1.1, -5, 5); vd = clamp(vd, lo, hi);
    const need = V * k + 3 * (vd - vl) / Math.max(V, 8); // turn rate, right positive
    if (p.drift) c.steer = clamp((need * p.drift / have - .52) / .62, -1, 1) * p.drift;
    else {
      c.steer = V < 6 || Math.abs(off) > .7 ? clamp(off * 3, -1, 1) : clamp(need / have, -1, 1);
      if (inp.drift) { const dir = Math.abs(k) > 1 / 240 ? Math.sign(k) : Math.sign(s); if (dir) c.steer = dir * Math.max(.6, Math.abs(c.steer)); else c.drift = false; }
    }
    return c;
  }
}
