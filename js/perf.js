// Keeps the frame rate up by moving along a ladder of render scales, and climbs back when there is room.
// eco 1: no sun shafts, reflections every other frame. eco 2: also no motion blur, shadows every other frame.
export const RUNGS = [{ s: 1, eco: 0 }, { s: .9, eco: 0 }, { s: .8, eco: 0 }, { s: .7, eco: 0 }, { s: .62, eco: 1 }, { s: .55, eco: 2 }, { s: .5, eco: 2 }];
const MAX = RUNGS.length - 1, median = (a, q) => [...a].sort((x, y) => x - y)[Math.floor(a.length * q)];

export class Tuner {
  constructor(rung = 0) { this.rung = Math.min(MAX, Math.max(0, rung | 0)); this.cpuEco = 0; this.wait = 7; this.cap = 0; this.stuck = 0; this.from = null; this.probe = 0; this.ok = 0; this.clear(); }
  get scale() { return RUNGS[this.rung].s; }
  get eco() { return Math.max(RUNGS[this.rung].eco, this.cpuEco); }
  clear() { this.f = []; this.c = []; this.t = 0; }
  // ms: time since the last frame, cpu: script time spent on this one. True when scale or eco changed.
  sample(ms, cpu = 0) {
    this.f.push(ms); this.c.push(cpu); this.t += ms / 1000; if (this.t < 1.2 || this.f.length < 24) return false;
    const a = median(this.f, .6), c = median(this.c, .5), span = this.t; this.clear();
    if (this.cap && a < this.cap * .8) this.cap = 0; const goal = this.cap || 16.7;
    if (a > goal * 1.17) return this.slow(a, c, goal);
    this.from = null; this.stuck = 0; this.ok += span; if (this.probe && this.ok > 4) { this.probe = 0; this.wait = Math.max(5, this.wait * .7); }
    if (this.ok < (a < 13.5 ? 1 : this.wait) || !(this.rung || this.cpuEco)) return false;
    this.ok = 0; this.probe = this.rung ? 1 : 2; if (this.rung) this.rung--; else this.cpuEco--; return true;
  }
  slow(a, c, goal) {
    this.ok = 0; if (this.probe) { if (this.probe === 1) this.rung = Math.min(MAX, this.rung + 1); else this.cpuEco++; this.probe = 0; this.wait = Math.min(120, this.wait * 2); return true; } // that step up was too much
    if (c > goal * .7 && this.cpuEco < 2) { this.cpuEco++; return true; } // the script is the slow part, so fewer pixels will not help
    // A quarter of the pixels and no faster: the browser is holding the rate (battery saver), so give the detail back.
    if (this.from && a > 28 && a < 56 && Math.abs(a - this.from.a) < this.from.a * .08 && (this.rung - this.from.rung >= 4 || this.rung === MAX)) { this.cap = a; this.rung = this.from.rung; this.from = null; return true; }
    this.from ||= { a, rung: this.rung }; if (this.rung === MAX) { this.stuck++; return false; }
    this.rung = Math.min(MAX, this.rung + (a > goal * 1.6 ? 2 : 1)); return true;
  }
}
