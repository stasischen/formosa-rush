import './locale.js';
const { t: tr } = MGI18N;
// What the player has earned: medals, unlocked cars, difficulty levels and personal bests. No drawing here.
export const TIERS = MGI18N.get('career.tiers');
export const MEDALS = ['', ...MGI18N.get('career.medals')];
export const DRIFT_GOAL = 100000;
// Best-lap targets in seconds for the time trial: gold, silver, bronze.
export const GOALS = { taipei: [62.5, 65.5, 70], jiufen: [69, 72, 76], taroko: [62, 65, 69], penghu: [81.5, 84, 89] };
// Cars that are not free from the start.
export const UNLOCK = {
  magpie: { text: tr('career.magpie') },
  floral: { text: tr('career.floral', { points: DRIFT_GOAL.toLocaleString('en-US') }), at: d => [d.drift, DRIFT_GOAL] },
  bear: { text: tr('career.bear') },
};
const num = (x, d = 0) => Number.isFinite(x) ? x : d;

export class Career {
  constructor(store) {
    this.store = store; const s = store.get('career', null) || {};
    this.d = { open: Math.min(2, Math.max(0, num(s.open))), cars: Array.isArray(s.cars) ? s.cars.filter(c => UNLOCK[c]) : [], medals: { ...s.medals }, tour: [0, 1, 2].map(i => num(s.tour?.[i])), drift: num(s.drift), topDrift: { ...s.topDrift }, races: num(s.races), wins: num(s.wins) };
  }
  has(car) { return !UNLOCK[car] || this.d.cars.includes(car); }
  medal(stage, tier) { return num(this.d.medals[stage]?.[tier]); }
  timeMedal(stage, best) { const g = GOALS[stage]; if (!g || !(best > 0)) return 0; const i = g.findIndex(t => best <= t); return i + 1; }
  // o: { mode, stage, tier, pos, drift, tourPos (last leg only), lap, prevLap }. Returns what is new, best first.
  award(o) {
    const d = this.d, news = [], open = id => { if (!this.has(id)) { d.cars.push(id); news.push({ type: 'car', id }); } }; d.races++; d.drift += Math.max(0, Math.round(num(o.drift)));
    if (o.mode === 'time') { const m = this.timeMedal(o.stage, o.lap), was = this.timeMedal(o.stage, o.prevLap); if (m && (!was || m < was)) news.push({ type: 'time', medal: m }); }
    else {
      if (o.pos <= 3) { const l = d.medals[o.stage] = [0, 1, 2].map(i => num(d.medals[o.stage]?.[i])), was = l[o.tier]; if (!was || o.pos < was) { l[o.tier] = o.pos; news.push({ type: 'medal', medal: o.pos }); } open('magpie'); }
      if (o.pos === 1) { d.wins++; if (o.tier === d.open && d.open < 2) { d.open++; news.push({ type: 'tier', tier: d.open }); } }
      if (o.tourPos) { const was = d.tour[o.tier]; if (!was || o.tourPos < was) d.tour[o.tier] = o.tourPos; if (o.tourPos === 1) open('bear'); }
    }
    if (d.drift >= DRIFT_GOAL) open('floral');
    if (o.drift > num(d.topDrift[o.stage])) { if (d.topDrift[o.stage]) news.push({ type: 'drift' }); d.topDrift[o.stage] = Math.round(o.drift); }
    this.store.set('career', d); const rank = ['tier', 'car', 'medal', 'time', 'drift']; return news.sort((a, b) => rank.indexOf(a.type) - rank.indexOf(b.type));
  }
}
