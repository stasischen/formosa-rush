// Rules for medals, unlocks and saved data: node tools/test-career.mjs
import fs from 'fs'; const { Career, DRIFT_GOAL, GOALS } = await import('data:text/javascript;base64,' + fs.readFileSync(new URL('../js/career.js', import.meta.url)).toString('base64'));
const mem = (init) => { const m = init === undefined ? {} : { career: JSON.stringify(init) }; return { get: (k, d) => k in m ? JSON.parse(m[k]) : d, set: (k, v) => { m[k] = JSON.stringify(v); }, m }; };
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, c ? '' : JSON.stringify(x)); }, types = n => n.map(x => x.id || x.type).join();
{ const s = mem(), c = new Career(s); ok('three cars free, three locked', c.has('leopard') && c.has('taxi') && c.has('truck') && !c.has('magpie') && !c.has('floral') && !c.has('bear'));
  let n = c.award({ mode: 'race', stage: 'taipei', tier: 0, pos: 5, drift: 100 }); ok('fifth earns nothing', !n.length, n);
  n = c.award({ mode: 'race', stage: 'taipei', tier: 0, pos: 3, drift: 50 }); ok('third: bronze and the magpie', types(n) === 'magpie,medal', n);
  n = c.award({ mode: 'race', stage: 'taipei', tier: 0, pos: 3, drift: 50 }); ok('third again: nothing new', !n.length, n);
  n = c.award({ mode: 'race', stage: 'taipei', tier: 0, pos: 1, drift: 200 }); ok('win: next level, gold, drift record', types(n) === 'tier,medal,drift' && c.d.open === 1 && c.medal('taipei', 0) === 1, n);
  n = c.award({ mode: 'race', stage: 'jiufen', tier: 0, pos: 1, drift: 0 }); ok('win on the old level does not open another', c.d.open === 1 && types(n) === 'medal', n);
  c.award({ mode: 'race', stage: 'taipei', tier: 0, pos: 2, drift: 0 }); ok('a worse finish keeps gold', c.medal('taipei', 0) === 1);
  n = c.award({ mode: 'tour', stage: 'taroko', tier: 1, pos: 2, tourPos: 1, drift: DRIFT_GOAL }); ok('tour champion: bear, and floral by drift total', types(n).includes('bear') && types(n).includes('floral'), n);
  const again = new Career(s); ok('reloads what was saved', again.has('bear') && again.d.open === 1 && again.medal('taroko', 1) === 2 && again.d.tour[1] === 1, again.d); }
{ const c = new Career(mem()); const [g, , b] = GOALS.jiufen; let n = c.award({ mode: 'time', stage: 'jiufen', lap: b - .1, drift: 0 }); ok('time trial bronze', n[0]?.medal === 3, n); n = c.award({ mode: 'time', stage: 'jiufen', lap: g, prevLap: b - .1, drift: 0 }); ok('time trial gold', n[0]?.medal === 1, n); n = c.award({ mode: 'time', stage: 'jiufen', lap: g + .5, prevLap: g, drift: 0 }); ok('slower lap: nothing', !n.length, n); ok('time trials do not unlock cars', !c.d.cars.length); }
for (const junk of [null, 5, 'x', [], { open: 'a', cars: 'b', medals: 3, tour: null, drift: 'z' }, { cars: ['nope', 'bear'], open: 9 }]) { try { const c = new Career(mem(junk)); c.award({ mode: 'race', stage: 'taipei', tier: 0, pos: 1, drift: 5 }); ok('survives saved ' + JSON.stringify(junk), c.medal('taipei', 0) === 1 && c.d.drift === 5 && c.d.open <= 2, c.d); } catch (e) { ok('survives saved ' + JSON.stringify(junk), false, e.message); } }
process.exit(bad ? 1 : 0);
