// Arcade handling: grip driving with a lateral-acceleration budget, plus a steerable drift state.
import { clamp, lerp, damp, mod, angDiff, sstep } from './core.js';

export const GEARS = [0, 13, 24, 36, 49, 63, 90];
export class PlayerCar {
  constructor(def, trk) { this.def = def; this.trk = trk; this.loc = {}; this.half = def.body === 'truck' ? .9 : 1.05; this.reset(0, 0); this.nitro = .35; this.top = def.top / 3.6; this.events = []; }
  reset(s, lat) { const a = this.trk.at(s, lat); this.x = a.x; this.z = a.z; this.y = a.y; this.yaw = a.yaw; this.vx = this.vz = 0; this.steer = 0; this.w = 0; this.gear = 1; this.rpm = .15; this.shiftT = 0; this.drift = 0; this.beta = 0; this.driftT = 0; this.neutral = 0; this.slip = 0; this.hitCd = 0; this.scrape = 0; this.ax = this.az = 0; this.nitroOn = false; this.brk = false; this.v = 0; this.trk.locate(this.x, this.z, a.i, this.loc); }
  endDrift() { if (this.drift) { this.events.push(['driftEnd', 0]); this.drift = 0; } }
  get speed() { return Math.hypot(this.vx, this.vz); }
  step(dt, inp) {
    const d = this.def, L = this.loc; let fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); let vf = this.vx * fx + this.vz * fz, vs = this.vx * -fz + this.vz * fx; const V = Math.hypot(this.vx, this.vz), v0 = V;
    this.steer = damp(this.steer, inp.steer, Math.abs(inp.steer) > Math.abs(this.steer) ? 9 : 13, dt); const st = this.steer; this.hitCd -= dt; this.shiftT -= dt; this.brk = inp.brake > .1 && vf > .5;
    // engine and gears
    let g = 1; while (g < 6 && V > GEARS[g] * (this.top / 80)) g++; if (g !== this.gear) { if (g > this.gear) { this.shiftT = .13; this.events.push(['shift']); } this.gear = g; } const g0 = GEARS[g - 1] * (this.top / 80), g1 = GEARS[g] * (this.top / 80); const rt = clamp(.28 + .72 * (V - g0 * .62) / (g1 - g0 * .62), .12, 1.02); this.rpm = damp(this.rpm, V < 3 ? .14 + inp.gas * .55 : rt - (this.shiftT > 0 ? .1 : 0), 12, dt);
    this.nitroOn = inp.nitro && this.nitro > 0 && V > 6 && !this.lock; if (this.nitroOn) this.nitro = Math.max(0, this.nitro - dt / (3.6 * d.nitro)); const T = this.top * (this.nitroOn ? 1.17 : 1);
    let a = 0; if (inp.gas > 0 && vf > -1) a = 13.4 * d.acc * inp.gas * Math.pow(clamp(1 - V / T, 0, 1), .85) * (this.shiftT > 0 ? .25 : 1); if (this.nitroOn) a += 10; if (V > T) a -= (V - T) * 1.4; a -= .22 + V * V * .00042; if (inp.gas < .05) a -= 1.6 + V * .035; if (this.draft > 0) a += 2.6 * this.draft;
    a -= 5.6 * L.gr * Math.cos(angDiff(this.yaw, Math.atan2(L.tx, L.tz))) ; if (this.lock) a = -V * 4;
    const sandy = this.trk.sandAt(L.s,L.lat);
    const aLat = 23.5 * d.grip * (this.brk ? .93 : 1) * (sandy ? .86 : 1);
    // drift entry: tap the handbrake while steering
    const off = Math.abs(angDiff(V > 4 ? Math.atan2(this.vx, this.vz) : this.yaw, Math.atan2(L.tx, L.tz)));
    if (!this.drift && off < .8 && this.hitCd <= 0 && inp.drift && Math.abs(st) > (sandy ? .16 : .22) && V > 15) { this.drift = Math.sign(st); this.driftT = 0; this.neutral = 0; this.beta = clamp(-vs / Math.max(V, 1), -.2, .2); this.events.push(['drift']); }
    if (this.drift) {
      const q = this.drift, into = st * q; this.driftT += dt; this.neutral = into < .06 && !inp.drift ? this.neutral + dt : 0; const bt = clamp(.40 + .30 * into + (inp.drift ? .1 : 0), .1, .78); this.beta = damp(this.beta, q * bt, 4.2, dt);
      let th = Math.atan2(this.vx, this.vz); const wv = q * (aLat * .98 / Math.max(V, 9)) * clamp(.52 + .62 * into, -.12, 1.16); th -= wv * dt; let sp = V + (a * .86 - 2.5 * Math.abs(this.beta) / d.drift - (inp.brake > .1 ? 13 : 0)) * dt; sp = Math.max(0, sp); this.vx = Math.sin(th) * sp; this.vz = Math.cos(th) * sp; const ty = th - this.beta; this.w = -angDiff(ty, this.yaw) * 7; this.yaw -= this.w * dt; this.slip = Math.abs(this.beta); this.nitro = Math.min(1, this.nitro + dt * .115 * d.nitro * d.drift * Math.abs(this.beta) / .5);
      if (this.neutral > .16 || sp < 11 || off > 1.15 || into < -.75 && this.driftT > .25) { this.events.push(['driftEnd', this.driftT]); this.drift = 0; } this.ax = -wv * V;
    } else {
      if (inp.brake > .1) { if (vf > .6) a -= 23 * inp.brake; else a = vf > -9 ? -7 * inp.brake : 0; } vf += a * dt; if (vf < 0 && inp.brake < .1) vf = Math.min(0, vf + 9 * dt);
      const wm = Math.min(aLat / Math.max(Math.abs(vf), 5), Math.abs(vf) / 6.5); let w = st * wm * Math.sign(vf || 1);
      if (inp.assist > 0 && vf > 12) { const da = angDiff(Math.atan2(L.tx, L.tz), this.yaw); const ahead = L.k * vf; w += inp.assist * (ahead * .72 * (1 - Math.abs(st) * .5) - clamp(da, -.5, .5) * 1.6 * (1 - Math.abs(st))); }
      w = clamp(w, -wm * 1.1, wm * 1.1); if (off > 1.0 && V < 16 && inp.gas > .3) w -= clamp(angDiff(Math.atan2(L.tx, L.tz), this.yaw), -1, 1) * 1.7; this.w = damp(this.w, w, 11, dt); this.yaw -= this.w * dt; const th = Math.atan2(this.vx, this.vz); if (this.beta) { this.beta = damp(this.beta, 0, 4, dt); if (V > 5) this.yaw += angDiff(th, this.yaw) * (inp.align || 2.2) * Math.min(1, Math.abs(this.beta) * 5) * dt; if (Math.abs(this.beta) < .01) this.beta = 0; }
      // rotate basis, then bleed sideways speed within the tyre budget and hand most of it to forward motion
      fx = Math.sin(this.yaw); fz = Math.cos(this.yaw); const nx = Math.sin(this.yaw + this.w * dt) * vf + -Math.cos(this.yaw + this.w * dt) * vs, nz = Math.cos(this.yaw + this.w * dt) * vf + Math.sin(this.yaw + this.w * dt) * vs; vf = nx * fx + nz * fz; vs = nx * -fz + nz * fx; const dv = clamp(vs * 10, -aLat * 1.25, aLat * 1.25) * dt; const e0 = Math.hypot(vf, vs); vs = Math.abs(dv) > Math.abs(vs) ? 0 : vs - dv; if (vf > 4) vf = Math.sqrt(Math.max(0, e0 * e0 - vs * vs)) - Math.abs(dv) * .045; this.vx = fx * vf + -fz * vs; this.vz = fz * vf + fx * vs; this.slip = Math.abs(vs) / Math.max(V, 8); this.ax = -this.w * vf;
    }
    if (this.trk.def.gusts) {
      const shift = this.trk.wind(L.s,V)*dt;
      this.x -= L.tz*shift; this.z += L.tx*shift;
    }
    this.x += this.vx * dt; this.z += this.vz * dt; this.trk.locate(this.x, this.z, L.i, L); this.collideRail(dt); this.y = L.y; const v1 = Math.hypot(this.vx, this.vz); this.az = damp(this.az, (v1 - v0) / dt, 10, dt); this.v = this.vx * Math.sin(this.yaw) + this.vz * Math.cos(this.yaw);
  }
  collideRail(dt) {
    const L = this.loc; const rel = angDiff(this.yaw, Math.atan2(L.tx, L.tz)); const ext = this.half + Math.abs(Math.sin(rel)) * 1.5, lim = L.hw + .5 - ext; this.scrape = 0; if (Math.abs(L.lat) <= lim) return;
    const sd = Math.sign(L.lat), pen = Math.abs(L.lat) - lim, rx = -L.tz, rz = L.tx; this.x -= rx * sd * pen; this.z -= rz * sd * pen; L.lat = sd * lim; let vn = (this.vx * rx + this.vz * rz) * sd, vt = this.vx * L.tx + this.vz * L.tz; if (vn > 0) { const fresh = this.hitCd <= 0; if (vn > 2.6 && fresh) { this.events.push(['hit', clamp(vn / 16, .15, 1), sd]); this.hitCd = .35; if (vn > 4.5) this.endDrift(); } vt *= 1 - (fresh ? Math.min(.3, vn * .016) : Math.min(.004, vn * .0008)); vn = -vn * .22; this.scrape = 1; } vt -= Math.sign(vt) * Math.min(Math.abs(vt), 5 * dt); this.vx = L.tx * vt + rx * sd * vn; this.vz = L.tz * vt + rz * sd * vn; const ty = Math.atan2(L.tx, L.tz) + (vt < 0 ? Math.PI : 0); if (Math.abs(rel) < 1.3) this.yaw += angDiff(ty, this.yaw) * Math.min(1, dt * 7);
  }
}

// Opponents run on the track's own coordinates: distance along, lateral offset, and a target from the racing line.
const WAIT = [.13, .09, .05]; // how much a leader eases off for a player who is behind, by level
export class Rival {
  constructor(def, trk, skill, rnd) { this.def = def; this.trk = trk; this.skill = skill; this.tier = 0; this.rnd = rnd; this.total = 0; this.lat = 0; this.lv = 0; this.v = 0; this.off = rnd.r(-1, 1); this.offT = 0; this.boost = 0; this.boostCd = rnd.r(6, 14); this.slip = 0; this.p = {}; this.spin = 0; this.gear = 1; this.rpm = .2; this.brk = false; this.done = 0; this.laps = []; }
  step(dt, t, all, traffic, player, race) {
    const T = this.trk, N = T.n, s = mod(this.total, T.length), i = Math.floor(s / T.ds) % N; const la = (i + Math.floor((6 + this.v * .22) / T.ds)) % N; let vt = T.vmax[la] * this.skill;
    const gap = this.total - player.total; const rb = gap > 0 ? 1 - WAIT[this.tier] * sstep(25, 260, gap) : 1 + .10 * sstep(15, 200, -gap); vt *= rb; const top = this.def.top / 3.6 * lerp(.93, 1.0, this.skill - .5) * rb; this.boostCd -= dt; if (this.boost > 0) { this.boost -= dt; vt *= 1.05; } else if (this.boostCd < 0 && T.vmax[(i + 60) % N] > 60 && this.v > 30) { this.boost = 1.8; this.boostCd = this.rnd.r(12, 24); } vt = Math.min(vt, top * (this.boost > 0 ? 1.13 : 1)); if (this.done) vt = Math.min(vt, 30);
    this.offT -= dt; if (this.offT < 0) { this.off = this.rnd.r(-1, 1); this.offT = this.rnd.r(3, 8); } let tl = T.line[la] * .9 + this.off * 1.1; const lim = T.hw[i] - 1.45;
    // look ahead for anything slower and choose a side
    let blocked = null, bd = 99; const scan = (o, w) => { const g = mod(o.total - this.total + T.length / 2, T.length) - T.length / 2; if (g > 0 && g < 10 + this.v * .75 && o.v < this.v + 3) { const lt = Math.abs(o.lat - lerp(this.lat, tl, .5)); if (lt < w && g < bd) { bd = g; blocked = o; } } }; for (const o of all) if (o !== this) scan(o, 2.7); for (const o of traffic) scan(o, o.w + 1.5); scan(player, 2.5);
    if (blocked) { const w = (blocked.w || 1.2) + 1.65; const R = blocked.lat + w, Lf = blocked.lat - w; const okR = R < lim, okL = Lf > -lim; tl = okR && (!okL || Math.abs(R - tl) < Math.abs(Lf - tl)) ? R : okL ? Lf : tl; if (bd < 7 && Math.abs(blocked.lat - this.lat) < 1.9) vt = Math.min(vt, blocked.v * .97); }
    tl = clamp(tl, -lim, lim); const acc = this.v < vt ? 13 * this.def.acc * Math.pow(clamp(1 - this.v / (top * 1.07), 0, 1), .85) + (this.boost > 0 ? 7 : 0) : -21; this.brk = this.v > vt + 1.5; const nv = this.v + acc * dt; const az = acc; this.v = acc > 0 ? Math.min(nv, vt) : Math.max(nv, vt); const mlv = clamp(this.v * .16, 0, 6.5); const want = clamp((tl - this.lat) * 1.5, -mlv, mlv); this.lv = damp(this.lv, want, 4.2, dt); this.lat = this.lat + this.lv * dt; if(T.def.gusts) this.lat += T.wind(s,this.v)*dt; if (Math.abs(this.lat) > lim) { this.lat = Math.sign(this.lat) * lim; this.lv *= -.3; }
    this.total += this.v * dt / Math.max(.5, 1 - T.k[i] * this.lat); const p = T.at(this.total, this.lat, this.p); const kk = T.k[i]; const tslip = clamp(kk * this.v * this.v / 21, -1, 1) * (Math.abs(kk) > 1 / 60 ? .42 : .1); this.slip = damp(this.slip, tslip, 4, dt); this.spin = damp(this.spin, 0, 2.2, dt); p.yaw = p.yaw - Math.atan2(this.lv, Math.max(this.v, 6)) * .9 - this.slip + this.spin; this.ax = -kk * this.v * this.v; this.az = az; let g = 1; while (g < 6 && this.v > GEARS[g]) g++; this.gear = g; this.rpm = clamp(.3 + .7 * (this.v - GEARS[g - 1] * .62) / (GEARS[g] - GEARS[g - 1] * .62), .15, 1);
  }
}
// Resolve a rectangle overlap in track space between the player and something on rails.
export function bump(player, o, len, wid) {
  const T = player.trk, ds = mod(o.total - player.total + T.length / 2, T.length) - T.length / 2, dl = o.lat - player.loc.lat; const pl = len - Math.abs(ds), pw = wid - Math.abs(dl); if (pl <= 0 || pw <= 0) return 0; const L = player.loc, rx = -L.tz, rz = L.tx; const pv = player.vx * L.tx + player.vz * L.tz, pn = player.vx * rx + player.vz * rz; const m = o.mass || 1, k = m / (1 + m);
  if (pw < pl * .55) { const sd = Math.sign(dl) || 1; player.x -= rx * sd * pw * k; player.z -= rz * sd * pw * k; o.lat += sd * pw * (1 - k); const rel = (pn - (o.lv || 0)) * sd; if (rel > 0) { const J = rel * 1.15; player.vx -= rx * sd * J * k; player.vz -= rz * sd * J * k; o.lv = (o.lv || 0) + sd * J * (1 - k); } return Math.min(1, Math.abs(rel) / 12 + .05) * (rel > .6 ? 1 : 0); }
  const sg = Math.sign(ds) || 1; player.x -= L.tx * sg * pl * k; player.z -= L.tz * sg * pl * k; o.total += sg * pl * (1 - k); const rel = (pv - o.v) * sg; if (rel > 0) { const J = rel * 1.12; player.vx -= L.tx * sg * J * k; player.vz -= L.tz * sg * J * k; o.v = Math.max(0, o.v + sg * J * (1 - k)); return Math.min(1, rel / 22 + .05); } return 0;
}
