import './locale.js';
// In qps the complete sentence already has brackets. Avoid nesting the
// brackets of translated names inside it, including in aria-labels.
const tr = (key, args) => MGI18N.t(key, MGI18N.lang === 'qps' && args
  ? Object.fromEntries(Object.entries(args).map(([k, v]) => [k, typeof v === 'string' ? v.replace(/[［］]/g, '') : v]))
  : args);
// Menus, race display and touch controls. Everything on screen is a Taiwanese road sign of some kind.
import { Gauge } from './gauge.js';
import { TIERS, MEDALS, UNLOCK, GOALS } from './career.js';
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const F = '"Overpass","Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
export const fmt = t => { if (t == null || !isFinite(t) || t < 0) return tr('hud.none'); const c = Math.round(t * 100), m = Math.floor(c / 6000); return tr('hud.clock', { minutes: m, seconds: String(Math.floor(c / 100) % 60).padStart(2, '0') + '.' + String(c % 100).padStart(2, '0') }); };

const MODES = [
  { id: 'tour', name: tr('ui.tour'), sub: tr('ui.tourHint') },
  { id: 'race', name: tr('ui.race'), sub: tr('ui.raceHint') },
  { id: 'time', name: tr('ui.time'), sub: tr('ui.timeHint') },
];
const HELP = MGI18N.get('settings.hints');
const STATS = MGI18N.get('menu.stats');
const TIPS = MGI18N.get('boot.tips');
export const DEFAULT_SETTINGS = { quality: 'auto', master: .8, music: .6, sfx: .9, help: 'normal', steer: 'pads', camera: 0 };

// Route marker for a stage: provincial blue shield, county white square, or a city street sign.
export function shieldSVG(st) {
  const s = `${st?.shield || ''} ${st?.route || ''} ${st?.id || ''}`, svg = b => `<svg class="shield" viewBox="0 0 100 88" aria-hidden="true">${b}</svg>`, tx = (x, y, z, f, t) => `<text x="${x}" y="${y}" font-size="${z}" font-weight="900" fill="${f}" text-anchor="middle" font-family='${F}'>${t}</text>`;
  if (/t9|台\s*9|taroko/.test(s)) return svg(`<path d="M8 12Q50-6 92 12 104 58 50 86-4 58 8 12Z" fill="#1b4fa8" stroke="#fff" stroke-width="5"/>${tx(50, 31, 20, '#fff', tr('ui.province'))}${tx(50, 66, 40, '#fff', tr('ui.nine'))}`);
  if (/c102|102|jiufen|203|penghu/.test(s)) return svg(`<rect x="6" y="8" width="88" height="72" rx="6" fill="#fff"/><rect x="11" y="13" width="78" height="62" rx="3" fill="none" stroke="#14181b" stroke-width="4"/>${tx(50, 59, 40, '#14181b', /penghu|203/.test(s) ? tr('ui.penghu') : tr('ui.jiufen'))}`);
  return svg(`<rect x="2" y="16" width="96" height="56" rx="7" fill="#1b4fa8"/><rect x="6" y="20" width="88" height="48" rx="4" fill="none" stroke="#fff" stroke-width="3"/>${tx(50, 46, 25, '#fff', tr('ui.xinyi'))}${tx(50, 62, 13, '#fff', tr('ui.xinyiEn'))}`);
}
const medal = (m, size = '') => `<svg class="md m${m} ${size}" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.2"/>${m ? `<path d="M10 4.6l1.7 3.5 3.8.5-2.8 2.7.7 3.8-3.4-1.8-3.4 1.8.7-3.8L4.5 8.6l3.8-.5z"/>` : ''}</svg>`;
const ARROW = r => `<svg class="arw" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" transform="rotate(${r} 12 12)" d="M12 1 21 11h-6v12H9V11H3z"/></svg>`;

export class UI {
  constructor({ cars, stages, settings, sel, on = {} }) {
    this.cars = cars; this.stages = stages; this.on = on; this.s = { ...DEFAULT_SETTINGS, ...settings }; this.screen = 'boot'; this._first = true; this._h = {}; this._rec = {}; this._pearls = 0; this._t = { steer: 0, brake: false, drift: false, nitro: false };
    let v = {}; try { v = JSON.parse(localStorage.getItem('formosa.pick') || '{}'); } catch { } if (sel) v = sel; this._src = settings || {};
    this.sel = { mode: MODES.some(m => m.id === v.mode) ? v.mode : 'race', car: clamp(v.car | 0, 0, cars.length - 1), stage: clamp(v.stage | 0, 0, stages.length - 1), tier: clamp(v.tier | 0, 0, 2) };
    this.reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
    if (matchMedia('(pointer:coarse)').matches) document.body.classList.add('touch'); else addEventListener('touchstart', () => document.body.classList.add('touch'), { once: true, passive: true });
    this.buildMenu(); this.buildSettings(); this.buildCup(); this.buildTouch(); this.bind(); this.sizeCanvases(); this.paintSel();
    this._ro = new ResizeObserver(() => { this.sizeCanvases(); this.drawMapBase(); this.dial(this._d || { kmh: 0, gear: 'N', rpm: 0 }); }); this._ro.observe($('ui'));
    document.fonts?.ready.then(() => { this.dial(this._d || { kmh: 0, gear: 'N', rpm: 0 }); });
  }
  snd(n) { this.on.sound?.(n); }
  go(name) { this.screen = name; for (const s of ['boot', 'title', 'menu', 'pause', 'results']) $(s).classList.toggle('on', s === name); this.pads(); }

  // ---------------------------------------------------------------- build
  buildMenu() {
    const pick = (list, box, cls) => list.map((o, i) => { const b = el('button'); b.type = 'button'; b.setAttribute('role', 'radio'); cls(b, o, i); box.append(b); return b; });
    this.mb = pick(MODES, $('mModes'), (b, m) => { b.id = 'mode-' + m.id; b.append(m.name, el('small', '', m.sub)); b.onclick = () => this.setMode(m.id); });
    this.sb = pick(this.stages, $('mStages'), (b, s, i) => { b.id = 'stage-' + s.id; b.innerHTML = ARROW([0, 45, 90][i % 3]) + `<span class="shd">${shieldSVG(s)}</span>`; const t = el('span'); t.append(el('b', '', s.name), el('em')); b.append(t); b.onclick = () => this.setStage(i); });
    this.sdesc = el('p'); $('mStages').append(this.sdesc);
    this.tb = pick(TIERS, $('mTier'), (b, t, i) => { b.id = 'tier-' + i; b.append(el('span', '', t)); b.onclick = () => this.setTier(i); });
    this.bars = STATS.map(n => { const b = el('div', 'bar'); b.append(el('i')); $('mStats').append(el('span', '', n), b); return b; });
    for (const _ of this.cars) $('plateDots').append(el('i'));
  }
  setMode(id) { this.sel.mode = id; this.snd('click'); if (id === 'tour' && this.sel.stage) { this.sel.stage = 0; this.preview(); } this.paintSel(); this.save(); }
  setTier(i) {
    if (i > this.open) { this.snd('hover'); $('mTierNote').classList.remove('nudge'); void $('mTierNote').offsetWidth; $('mTierNote').classList.add('nudge'); return; }
    this.sel.tier = i; this.snd('click'); this.paintSel(); this.save(); this.on.tier?.(i);
  }
  career(c) { this.c = c; this.sel.tier = Math.min(this.sel.tier, this.open); if (!c.has(this.cars[this.sel.car].id)) this.sel.car = 0; this.paintSel(); }
  get open() { return this.c ? this.c.d.open : 0; }
  get locked() { const id = this.cars[this.sel.car].id; return this.c && !this.c.has(id) ? UNLOCK[id] : null; }
  setCar(i) { this.sel.car = (i + this.cars.length) % this.cars.length; this.snd('click'); this.paintSel(); this.preview(); }
  setStage(i) { this.sel.stage = (i + this.stages.length) % this.stages.length; this.snd('click'); this.paintSel(); this.preview(); }
  preview() { this.save(); this.on.preview?.({ mode: this.sel.mode, car: this.sel.car, stage: this.sel.stage }); }
  save() { try { localStorage.setItem('formosa.pick', JSON.stringify(this.sel)); } catch { } }
  paintSel() {
    const { mode, car, stage } = this.sel, tour = mode === 'tour', c = this.cars[car], st = this.stages[stage];
    MODES.forEach((m, i) => { this.mb[i].setAttribute('aria-checked', m.id === mode); this.mb[i].tabIndex = m.id === mode ? 0 : -1; });
    this.stages.forEach((s, i) => { const b = this.sb[i], r = this._rec[s.id]; b.setAttribute('aria-checked', i === stage); b.tabIndex = i === stage ? 0 : -1; const e = b.querySelector('em'), laps = s.laps || 3; if (tour) e.textContent = tr('menu.stop', { stop: i + 1, laps }); else if (mode === 'time' && r) e.textContent = tr('menu.best', { time: fmt(r) }); else {
      const text = tr('menu.distance', { laps }).replace('［{name}', '{name}［');
      e.replaceChildren(...text.split(/(\{name\})/).map(part => part === '{name}' ? el('i', '', tr('menu.subtitle', { name: s.en })) : part));
    } });
    const trial = mode === 'time', open = this.open, g = GOALS[st.id], sec = t => fmt(t).replace(/\.00$/, '');
    this.stages.forEach((s, i) => { const b = this.sb[i].lastElementChild; b.querySelector('.mds')?.remove(); if (!this.c) return; const m = el('span', 'mds'); const got = trial ? [this.c.timeMedal(s.id, this._rec[s.id])] : TIERS.map((_, t) => this.c.medal(s.id, t)); m.innerHTML = got.map(x => medal(x)).join(''); m.setAttribute('role', 'img'); m.setAttribute('aria-label', got.map((x, t) => tr('career.medal', { tier: trial ? '' : TIERS[t], medal: MEDALS[x] || tr('career.none') })).join(tr('list.separator'))); b.append(m); });
    $('mTierBox').hidden = trial; this.tb.forEach((b, i) => { b.setAttribute('aria-checked', i === this.sel.tier); b.tabIndex = i === this.sel.tier ? 0 : -1; b.classList.toggle('lock', i > open); b.setAttribute('aria-disabled', i > open); });
    $('mTierNote').textContent = open < 2 ? tr('career.next', { tier: TIERS[open], next: TIERS[open + 1] }) : tr('ui.allOpen');
    $('mStages').classList.toggle('tour', tour); this.sdesc.textContent = trial && g ? tr('career.goals', { gold: sec(g[0]), silver: sec(g[1]), bronze: sec(g[2]) }) : st.desc || '';
    $('plateNo').textContent = c.plate || ''; $('plateName').textContent = c.name; $('carDesc').textContent = c.desc || ''; const lock = this.locked, at = lock?.at?.(this.c.d); $('plate').classList.toggle('lock', !!lock); if (lock) { $('plateNo').textContent = tr('ui.locked'); $('carDesc').textContent = tr(at ? 'career.progress' : 'career.requirement', { goal: lock.text, points: at && Math.min(at[0], at[1]).toLocaleString('en-US') }); }
    [...$('plateDots').children].forEach((d, i) => d.classList.toggle('on', i === car)); this.bars.forEach((b, i) => { const v = c.stat?.[i] ?? 5; b.firstChild.style.transform = `scaleX(${v / 10})`; b.classList.toggle('top', v >= 10); });
    $('mGo').classList.toggle('lock', !!lock); $('mGo').firstElementChild.textContent = lock ? tr('ui.locked') : tr('menu.start'); $('mGoSub').textContent = lock ? lock.text : tour ? tr('menu.tourStart', { stage: this.stages[0].name, count: this.stages.length }) : st.name;
  }
  records(map) { this._rec = map || {}; this.paintSel(); } // optional: best times in seconds, keyed by stage id
  start() { if (this.locked) { this.snd('hover'); return; } this.save(); this.snd('go'); const { mode, car, stage, tier } = this.sel; this.on.start?.({ mode, car, tier, stage: mode === 'tour' ? 0 : stage }); }

  buildSettings() {
    const radios = (box, name, list) => list.forEach(([v, t]) => { const l = el('label'), i = el('input'); i.type = 'radio'; i.name = name; i.id = `${name}-${v}`; i.value = v; i.checked = this.s[name] == v; i.onchange = () => { this.s[name] = v; this.pushSet(); }; l.append(i, el('span', '', t)); box.append(l); });
    radios($('sQ'), 'quality', [['auto', tr('ui.auto')], ['low', tr('ui.low')], ['medium', tr('ui.medium')], ['high', tr('ui.high')]]); radios($('sCam'), 'camera', [[0, tr('ui.chase')], [1, tr('ui.far')], [2, tr('ui.hood')]]);
    for (const [id, k] of [['sMaster', 'master'], ['sMusic', 'music'], ['sSfx', 'sfx']]) { const i = $(id), o = i.nextElementSibling, p = () => { i.style.setProperty('--v', i.value); o.textContent = i.value; }; i.value = Math.round(this.s[k] * 100); p(); i.oninput = () => { this.s[k] = i.value / 100; p(); this.pushSet(); }; }
    radios($('sHelp'), 'help', [['easy', tr('ui.easy')], ['normal', tr('ui.normal')], ['pro', tr('ui.pro')]]); radios($('sSteer'), 'steer', [['pads', tr('ui.pads')], ['drag', tr('ui.drag')]]); this.applyTouch();
  }
  applyTouch() { const t = $('touch'); t.dataset.steer = this.s.steer; t.classList.toggle('easy', this.s.help === 'easy'); $('helpNote').textContent = HELP[this.s.help] || ''; $('tHintL').textContent = this.s.steer === 'drag' ? tr(this.s.help === 'easy' ? 'touch.dragEasy' : 'touch.drag') : tr(this.s.help === 'easy' ? 'touch.padsEasy' : 'touch.pads'); }
  pushSet() { this.applyTouch(); try { localStorage.setItem('formosa.settings', JSON.stringify(this.s)); } catch { } this.on.settings?.({ ...this.s }); }
  static loadSettings() { try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem('formosa.settings') || '{}') }; } catch { return { ...DEFAULT_SETTINGS }; } }
  setCamera(v) { this.s.camera = v; const r = $('camera-' + v); if (r) r.checked = true; this.pushSet(); } // keep the dialog in step when C is pressed
  dialog(id) { const d = $(id); this.snd('click'); if (id === 'dlgSet' && this._src.camera != null) { this.s.camera = this._src.camera; const c = $('camera-' + this.s.camera); if (c) c.checked = true; } if (!d.open) d.showModal(); d.scrollTop = 0; }
  get modal() { return !!document.querySelector('dialog[open]'); }

  bind() {
    const click = (id, f) => $(id).addEventListener('click', f), back = () => (this.snd('click'), 1);
    $('title').addEventListener('click', () => this.leaveTitle()); click('carPrev', () => this.setCar(this.sel.car - 1)); click('carNext', () => this.setCar(this.sel.car + 1)); click('mGo', () => this.start());
    click('mSet', () => this.dialog('dlgSet')); click('pSet', () => this.dialog('dlgSet')); click('mHelp', () => this.dialog('dlgHelp')); click('pHelp', () => this.dialog('dlgHelp')); click('mCred', () => this.dialog('dlgCred'));
    for (const d of document.querySelectorAll('dialog')) { d.querySelector('.close').onclick = () => { this.snd('click'); d.close(); }; d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } }); d.addEventListener('keydown', e => e.stopPropagation()); }
    click('pGo', () => back() && this.on.resume?.()); click('pRe', () => back() && this.on.restart?.()); click('pQuit', () => back() && this.on.quit?.()); click('rNext', () => back() && this.on.next?.()); click('rAgain', () => back() && this.on.restart?.()); click('rQuit', () => back() && this.on.quit?.());
    $('ui').addEventListener('pointerover', e => { const b = e.pointerType === 'mouse' && e.target.closest?.('button'); if (b && b !== this._hov && this.screen !== 'race') this.snd('hover'); this._hov = b; });
    const skip = () => $('intro').classList.contains('on') && !this.modal && (this.on.skip?.(), true); addEventListener('pointerdown', skip);
    addEventListener('keydown', e => { if (this.modal || e.metaKey || e.ctrlKey || e.altKey) return; if (!e.repeat && skip()) { e.preventDefault(); return; } if (this.key(e.key, e.repeat)) e.preventDefault(); });
  }
  leaveTitle() { if (this.screen !== 'title') return; this.snd('go'); this.on.title?.(); this.menu(); }
  // one path for keyboard and gamepad; returns true when the key was used
  key(k, rep) {
    const a = document.activeElement, on = a?.closest?.('.screen.on') ? a : null;
    if (this.screen === 'title') { if (rep || /^(Tab|Shift|F\d+)$/.test(k)) return false; this.leaveTitle(); return true; }
    if (this.screen === 'menu') {
      if (k === 'ArrowLeft' || k === 'a' || k === 'ArrowRight' || k === 'd') { const s = k === 'ArrowRight' || k === 'd' ? 1 : -1; if (on?.closest('#mModes') && innerWidth <= 960) return this.stepMode(s); this.setCar(this.sel.car + s); return true; }
      if (k === 'ArrowUp' || k === 'w' || k === 'ArrowDown' || k === 's') { const s = k === 'ArrowDown' || k === 's' ? 1 : -1; if (on?.closest('#mModes')) return this.stepMode(s); this.setStage(this.sel.stage + s); if (on?.closest('#mStages')) this.sb[this.sel.stage].focus(); return true; }
      if (/^[123]$/.test(k)) { this.setMode(MODES[k - 1].id); return true; } if (k === 't' && this.sel.mode !== 'time') { this.setTier((this.sel.tier + 1) % (this.open + 1)); return true; }
      if (k === 'Enter' && !rep && (!on || on.getAttribute('role') === 'radio')) { this.start(); return true; }
      return false;
    }
    if (this.screen === 'pause' || this.screen === 'results') {
      const L = [...$(this.screen).querySelectorAll('button')].filter(b => b.offsetParent), i = L.indexOf(on), d = /^Arrow(Down|Right)$|^[sd]$/.test(k) ? 1 : /^Arrow(Up|Left)$|^[wa]$/.test(k) ? -1 : 0;
      if (d) { L[(i + d + L.length) % L.length].focus(); this.snd('hover'); return true; } if (k === 'Enter' && !on) { L[0]?.click(); return true; }
    } return false;
  }
  stepMode(s) { const i = (MODES.findIndex(m => m.id === this.sel.mode) + s + 3) % 3; this.setMode(MODES[i].id); this.mb[i].focus(); return true; }
  pads() { // gamepad navigation, polled only while a menu is up
    if (this._pad || !navigator.getGamepads) return; const last = {}; const tick = () => { if (this.screen === 'race' || this.screen === 'boot') { this._pad = 0; return; } this._pad = requestAnimationFrame(tick); let g; try { g = [...navigator.getGamepads()].find(Boolean); } catch { return; } if (!g) return; const b = i => !!g.buttons[i]?.pressed, x = g.axes[0] || 0, y = g.axes[1] || 0;
      const now = { ArrowLeft: b(14) || x < -.6, ArrowRight: b(15) || x > .6, ArrowUp: b(12) || y < -.6, ArrowDown: b(13) || y > .6, ok: b(0) || b(9), back: b(1), t: b(4) || b(5) }; if (!this._padReady) { this._padReady = 1; Object.assign(last, now); return; }
      for (const k in now) { if (now[k] && !last[k]) { const dlg = document.querySelector('dialog[open]'); if (dlg) { if (k === 'ok' || k === 'back') dlg.close(); } else if (k === 'ok') { const a = document.activeElement; if (this.screen === 'menu' && !(a?.id?.startsWith('m') && a.tagName === 'BUTTON')) this.start(); else if (a?.closest?.('.screen.on') && a.tagName === 'BUTTON') a.click(); else this.key('Enter'); } else if (k === 'back') { if (this.screen === 'pause') this.on.resume?.(); } else this.key(k); } last[k] = now[k]; } };
    this._padReady = 0; this._pad = requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------- screens
  loading(p, text) {
    if (this.screen !== 'boot') { this._ret = this.screen; this.go('boot'); $('bootTip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)]; $('hud').classList.remove('on'); $('touch').classList.remove('on'); }
    const q = clamp(this._first ? .5 + p * .5 : p, 0, 1), n = Math.round(q * 100); $('bootLine').style.setProperty('--p', q); $('bootLine').setAttribute('aria-valuenow', n); $('bootPct').textContent = tr('boot.percent', { value: n }); if (text) $('bootText').textContent = text;
  }
  hideLoading() { this._first = false; if (this.screen === 'boot') this.go(this._ret && this._ret !== 'boot' ? this._ret : 'none'); this._ret = null; $('boot').classList.remove('on'); }
  fatal(text) { this.go('boot'); $('bootText').textContent = text; }
  title() { this._ret = null; this.hudHide(); this.intro(null); this.go('title'); }
  menu() { this._ret = null; this.hudHide(); this.intro(null); this.paintSel(); this.go('menu'); if (!document.body.classList.contains('touch')) $('mGo').focus({ preventScroll: true }), $('mGo').blur(); }
  hudShow(mode) {
    this._ret = null; this.go('race'); this._h = {}; this.intro(null); document.activeElement?.blur?.(); $('hud').classList.toggle('trial', mode === 'time'); $('hBestL').textContent = mode === 'time' ? tr('ui.record') : tr('ui.lapBest'); $('hud').classList.add('on'); $('touch').classList.add('on'); this.teach(); $('toasts').replaceChildren(); this.sizeCanvases(); this.drawMapBase(); this.dial({ kmh: 0, gear: 'N', rpm: 0 }); this._t = { steer: 0, brake: false, drift: false, nitro: false }; this._burst = 0; this._clr?.();
  }
  hudHide() { $('hud').classList.remove('on'); $('touch').classList.remove('on'); this.countdown(null); $('toasts').replaceChildren(); }
  intro(st) { const b = $('intro'); if (!st) { b.classList.remove('on'); return; } $('introShield').innerHTML = shieldSVG(st); $('introName').textContent = st.name; $('introEn').textContent = st.en || ''; $('introMeta').textContent = st.meta || tr('intro.route', { route: st.route, laps: st.laps || 3 }); $('introDesc').textContent = st.desc || ''; $('introDesc').hidden = !st.desc; b.classList.add('on'); this.screen = 'race'; for (const s of ['boot', 'title', 'menu', 'pause', 'results']) $(s).classList.remove('on'); }
  ceremony(d) { this.hudHide(); const me = d.rows.find(r => r.me); this.intro({ ...d.stage, name: d.final ? (me.pos === 1 ? tr('ui.tourWin') : tr('result.overall', { rank: me.pos })) : me.pos === 1 ? tr('race.champion') : tr('race.rank', { rank: me.pos }), en: d.final ? tr('ui.four') : d.stage.name, meta: tr('result.podium', { tier: TIERS[d.tier], car: me.car }), desc: d.news.filter(n => n.type === 'tier' || n.type === 'car').map(n => this.newsText(n)).join(tr('list.separator')) }); }
  newsText(n) { return n.type === 'car' ? tr('result.car', { car: this.cars.find(c => c.id === n.id)?.name }) : n.type === 'tier' ? tr('result.tier', { tier: TIERS[n.tier] }) : n.type === 'medal' || n.type === 'time' ? MEDALS[n.medal] : tr('ui.driftRecord'); }
  pause(on) { if (on) { this.go('pause'); $('touch').classList.remove('on'); if (!document.body.classList.contains('touch')) $('pGo').focus(); } else { this.go('race'); document.activeElement?.blur?.(); $('hud').classList.add('on'); $('touch').classList.add('on'); this._t = { steer: 0, brake: false, drift: false, nitro: false }; this._burst = 0; this._clr?.(); } }
  results(d, pod) {
    $('results').classList.toggle('pod', !!pod); $('rNews').replaceChildren(...(d.news || []).map(n => { const s = el('li', n.type); s.innerHTML = n.type === 'medal' || n.type === 'time' ? medal(n.medal) : ''; s.append(n.type === 'medal' ? tr('result.medal', { medal: this.newsText(n), tier: TIERS[d.tier] }) : this.newsText(n)); return s; }));
    this.hudHide(); const st = typeof d.stage === 'object' && d.stage ? d.stage : this.stages[d.stage] || this.stages.find(s => s.id === d.stage) || this.stages[0], rows = d.rows || [], me = rows.find(r => r.me) || {}, tour = d.mode === 'tour', trial = d.mode === 'time', fin = tour && (d.final || d.hasNext === false);
    // Keep the buttons stationary when a tap outside dismisses the nickname form.
    $('results').classList.toggle('ranked', d.score != null && !!window.GameCabinet);
    $('rShield').innerHTML = shieldSVG(st); let my = me.pos; if (fin) { const o = [...rows].sort((a, b) => (b.total || 0) - (a.total || 0) || (a.sum || 0) - (b.sum || 0)); my = o.indexOf(me) + 1; rows.splice(0, rows.length, ...o); }
    $('rTitle').textContent = trial ? (d.record ? tr('ui.newRecord') : tr('ui.timed')) : fin ? (my === 1 ? tr('ui.tourWin') : tr('result.overall', { rank: my })) : my === 1 ? tr('ui.first') : tr('race.rank', { rank: my });
    $('rSub').textContent = fin ? tr('result.total', { tier: TIERS[d.tier] || '' }) : trial || d.tier == null ? st.name : tr(tour ? 'result.leg' : 'result.race', { stage: st.name, tier: TIERS[d.tier] });
    $('rRows').replaceChildren(...(trial ? [] : rows).map((r, i) => { const li = el('li', r.me ? 'me' : ''), n = el('span'); n.append(r.name, el('em', '', r.car || '')); li.append(el('b', '', fin ? i + 1 : r.pos), n, el('span', 'tm', fmt(fin ? r.sum : r.time)), el('span', '', tour ? (fin ? tr('result.points', { total: r.total ?? 0 }) : tr('result.gain', { points: r.points ?? 0, total: r.total ?? 0 })) : r.best ? fmt(r.best) : '')); return li; }));
    const f = []; if (trial) f.push([tr('ui.totalTime'), fmt(me.time)]); if (me.best) f.push([d.record && !trial ? tr('ui.newLap') : tr('ui.lapBest'), fmt(me.best), d.record]); if (d.driftScore != null) f.push([tr('ui.driftScore'), Math.round(d.driftScore).toLocaleString('en-US')]); if (d.topSpeed != null) f.push([tr('ui.speed'), tr('result.km', { speed: Math.round(d.topSpeed) })]);
    $('rFacts').replaceChildren(...f.map(([t, v, rec]) => { const q = el('div', rec ? 'rec' : ''); q.append(el('dt', '', t), el('dd', '', v)); return q; }));
    const nx = tour && !fin && d.hasNext !== false; $('rNext').hidden = !nx; $('rAgain').hidden = nx; $('rAgain').textContent = fin ? tr('ui.repeat') : tr('result.again'); $('rAgain').className = nx ? 'white' : 'yellow'; document.querySelector('.resbox').classList.toggle('solo', trial); this.go('results'); if (!document.body.classList.contains('touch')) $(nx ? 'rNext' : 'rAgain').focus();
  }

  // ---------------------------------------------------------------- race display
  set(id, v) { if (this._h[id] !== v) { this._h[id] = v; $(id).textContent = v; } }
  flag(id, c, v) { const k = id + c; v = !!v; if (this._h[k] !== v) { this._h[k] = v; $(id).classList.toggle(c, v); } }
  hud(s) {
    this.set('hRank', s.pos ?? 1); this.set('hTotal', tr('hud.field', { total: s.total ?? 6 })); this.set('hLap', tr('hud.lapCount', { lap: clamp(s.lap ?? 1, 1, s.laps ?? 9), laps: s.laps ?? 3 })); const n = performance.now(); if (n - (this._ht || 0) > 45) { this._ht = n; this.set('hTime', fmt(s.lapTime != null && $('hud').classList.contains('trial') ? s.lapTime : s.time)); } this.set('hBest', fmt(s.best || null));
    this.flag('hDelta', 'on', s.delta != null); if (s.delta != null) { this.set('hDelta', (s.delta > 0 ? '+' : '−') + Math.abs(s.delta).toFixed(2)); this.flag('hDelta', 'good', s.delta <= 0); }
    this.flag('hWind','on',s.wind && !s.wrong);
    if (s.wind) {
      const active = Math.abs(s.wind) === 2, msg = active ? tr('ui.wind') : tr('ui.ahead');
      this.flag('hWind','active',active);
      this.set('hWind', s.wind > 0 ? tr('hud.right', { message: msg }) : tr('hud.left', { message: msg }));
    }
    this.flag('hWrong', 'on', s.wrong); const dr = s.drift > 0; this.flag('hDrift', 'on', dr); if (dr) { this.set('hDriftN', Math.round(s.drift / 10) * 10 >= 1000 ? (Math.round(s.drift / 10) * 10).toLocaleString('en-US') : String(Math.round(s.drift / 10) * 10)); this.set('hDriftM', '×' + (Math.round((s.driftMult || 1) * 10) / 10)); }
    this.cup(s.nitro ?? 0, s.nitroOn); this.dial(s);
  }
  buildCup() { const P = []; let y = 121, row = 0; while (P.length < 24) { const n = row % 2 ? 4 : 5; for (let i = 0; i < n; i++) P.push([(row % 2 ? 26.5 : 21) + i * 10.5, y]); y -= 9; row++; } $('cupPearl').innerHTML = P.slice(0, 23).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.9"/>`).join(''); this.pearl = [...$('cupPearl').children]; this.cup(0, false); }
  cup(v, on) { const q = Math.round(clamp(v, 0, 1) * 60); if (this._h.cup !== q) { const was = this._h.cup ?? 0; this._h.cup = q; $('tNitro').style.setProperty('--n', q / 60); $('tNitro').classList.toggle('ready', q > 14); $('cupTea').setAttribute('transform', `translate(0 ${((1 - q / 60) * 100).toFixed(1)})`); const n = Math.round(q / 60 * this.pearl.length); for (let i = Math.min(n, this._pearls); i < Math.max(n, this._pearls); i++) this.pearl[i].classList.toggle('on', i < n); this._pearls = n; if (q === 60 && was < 60) { $('hCup').classList.add('full'); setTimeout(() => $('hCup').classList.remove('full'), 520); } } this.flag('hCup', 'go', on); }
  sizeCanvases() { const d = Math.min(devicePixelRatio || 1, 2); for (const id of ['hDial', 'hMap']) { const c = $(id), w = Math.round((c.clientWidth || 150) * d); if (c.width !== w) { c.width = c.height = w; } } }
  dial(s) { this._d = { kmh: s.kmh, gear: s.gear, rpm: s.rpm, nitroOn: s.nitroOn }; (this.gauge ||= new Gauge($('hDial'))).draw(this._d); }
  map(pts) { this._map = pts.map(p => Array.isArray(p) ? [p[0], p[1]] : [p.x, p.z]); this.drawMapBase(); }
  drawMapBase() {
    const P = this._map, c = $('hMap'); if (!P?.length || !c.width) return; let a = 1e9, b = -1e9, d = 1e9, e = -1e9; for (const [x, z] of P) { a = Math.min(a, x); b = Math.max(b, x); d = Math.min(d, z); e = Math.max(e, z); } const W = c.width, k = W * .84 / Math.max(b - a, e - d); this._m = [W / 2 - (a + b) / 2 * k, W / 2 - (d + e) / 2 * k, k];
    const o = this._mb = document.createElement('canvas'); o.width = o.height = W; const x = o.getContext('2d'); x.lineJoin = 'round'; for (const [w, col] of [[.062, 'rgba(8,20,15,.75)'], [.034, '#fff']]) { x.lineWidth = W * w; x.strokeStyle = col; x.beginPath(); for (const [px, pz] of P) x.lineTo(this._m[0] + px * k, this._m[1] + pz * k); x.closePath(); x.stroke(); }
    const [p, q] = P, l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / l * W * .04, nz = (q[0] - p[0]) / l * W * .04, sx = this._m[0] + p[0] * k, sz = this._m[1] + p[1] * k; x.lineWidth = W * .022; x.strokeStyle = '#d3121f'; x.beginPath(); x.moveTo(sx - nx, sz - nz); x.lineTo(sx + nx, sz + nz); x.stroke(); this._mt = 0; this.mapDots(this._dots || []);
  }
  mapDots(L) { this._dots = L; const n = performance.now(); if (n - (this._mt || 0) < 50 || !this._mb) return; this._mt = n; const c = $('hMap'), x = c.getContext('2d'), W = c.width, [ox, oz, k] = this._m; x.clearRect(0, 0, W, W); x.drawImage(this._mb, 0, 0); for (const p of [...L].sort((a, b) => !!a.me - !!b.me)) { const R = W * (p.me ? .048 : .032); x.beginPath(); x.arc(ox + p.x * k, oz + p.z * k, R, 0, 7); x.fillStyle = p.me ? '#ffc800' : p.color || '#1b4fa8'; x.fill(); x.lineWidth = W * .013; x.strokeStyle = '#14181b'; x.stroke(); } }
  standings(rows) { // [{pos,name,gap,me}]; gap is seconds or ready-made text
    const g = r => r.gap == null ? '' : typeof r.gap === 'number' ? (r.gap > 0 ? '+' : '') + r.gap.toFixed(1) : r.gap, key = rows.map(r => r.name + g(r)).join(); if (this._h.stand === key) return; this._h.stand = key; const L = $('hStand'); while (L.children.length < rows.length) { const li = el('li'); li.append(el('b'), el('span'), el('span')); L.append(li); } while (L.children.length > rows.length) L.lastChild.remove(); rows.forEach((r, i) => { const [a, b, c] = L.children[i].children; const w = (e, v) => { v = String(v); if (e.textContent !== v) e.textContent = v; }; w(a, r.pos ?? i + 1); w(b, r.name); w(c, g(r)); L.children[i].classList.toggle('me', !!r.me); });
  }
  toast(text, sub, kind = 'info') { const T = $('toasts'); while (T.children.length > 1) T.firstChild.remove(); const t = el('div', 'toast ' + kind, text); if (sub) t.append(el('small', '', sub)); T.append(t); setTimeout(() => t.classList.add('out'), /lap|final|finish|warn/.test(kind) ? 2100 : 1300); setTimeout(() => t.remove(), /lap|final|finish|warn/.test(kind) ? 2400 : 1600); }
  countdown(n) {
    const c = $('count'); clearInterval(this._ct); if (n == null || n < 0) { c.classList.remove('on'); $('hud').classList.remove('counting'); return; } c.dataset.n = n; c.classList.add('on'); $('hud').classList.add('counting'); let f = 0; const col = n > 1 ? '#ff3b2e' : n === 1 ? '#ffc21f' : '#25ffa0'; const draw = () => this.led(n, col, f++); draw(); if (n === 0) { this._ct = setInterval(draw, 90); setTimeout(() => { if (c.dataset.n === '0') { clearInterval(this._ct); c.classList.remove('on'); $('hud').classList.remove('counting'); } }, 1500); }
  }
  led(n, col, f) { // 33x17 dot matrix; at zero the pedestrian man starts running
    const c = $('led'), x = c.getContext('2d'), W = 33, H = 17, o = this._lo ??= Object.assign(document.createElement('canvas'), { width: W * 4, height: H * 4 }), q = o.getContext('2d', { willReadFrequently: true }); q.fillStyle = '#000'; q.fillRect(0, 0, W * 4, H * 4); q.fillStyle = q.strokeStyle = '#fff'; q.textAlign = 'center'; q.textBaseline = 'middle';
    if (n > 0) { q.font = `900 76px ${F}`; q.fillText(n, W * 2, H * 2 + 6); } else { const t = f * .9, X = 24, L = (a) => { q.lineCap = 'round'; q.lineWidth = 6.5; q.beginPath(); a.forEach(p => q.lineTo(...p)); q.stroke(); }; q.beginPath(); q.arc(X + 5, 10, 7, 0, 7); q.fill(); L([[X + 2, 20], [X - 2, 38]]); for (const s of [0, Math.PI]) { const a = Math.sin(t + s), b = Math.max(0, Math.cos(t + s)); L([[X - 2, 38], [X - 2 + a * 11, 49 - b * 3], [X - 6 + a * 14 - b * 9, 62 - b * 7]]); L([[X + 2, 22], [X + 1 - a * 10, 31], [X + 7 - a * 12, 30 + a * 6]]); } q.font = `900 62px ${F}`; q.fillText(tr('ui.go'), 90, 40); }
    const d = q.getImageData(0, 0, W * 4, H * 4).data, S = c.width / W; x.clearRect(0, 0, c.width, c.height); for (let j = 0; j < H; j++)for (let i = 0; i < W; i++) { let v = 0; for (const [a, b] of [[1, 1], [2, 1], [1, 2], [2, 2]]) v += d[((j * 4 + b) * W * 4 + i * 4 + a) * 4]; x.fillStyle = v > 440 ? col : '#1b1f21'; x.beginPath(); x.arc((i + .5) * S, (j + .5) * S, S * .38, 0, 7); x.fill(); }
  }

  // ---------------------------------------------------------------- touch
  buildTouch() {
    // The whole left half steers. Pads: whichever half of the pair the newest finger is over. Drag: the stick appears under the finger and follows it.
    const T = () => this._t, z = $('tZone'), L = $('tL'), R = $('tR'), org = $('tOrg'), kn = $('tKnob'), F = new Map(), REACH = 54; let ox = 0;
    const pads = () => { const last = [...F.values()].at(-1); let v = 0; if (last != null) { const a = L.getBoundingClientRect(), b = R.getBoundingClientRect(); v = last < (a.right + b.left) / 2 ? -1 : 1; } if (v && v !== T().steer) navigator.vibrate?.(8); T().steer = v; L.classList.toggle('on', v < 0); R.classList.toggle('on', v > 0); };
    const drag = x => { let v = (x - ox) / REACH; if (Math.abs(v) > 1) { ox = x - Math.sign(v) * REACH; org.style.left = ox - z.getBoundingClientRect().left + 'px'; v = Math.sign(v); } T().steer = Math.abs(v) < .1 ? 0 : v; kn.style.transform = `translateX(${v * REACH}px)`; };
    this._clr = () => { F.clear(); T().steer = 0; L.classList.remove('on'); R.classList.remove('on'); org.classList.remove('on'); org.style.left = org.style.top = kn.style.transform = ''; };
    z.addEventListener('pointerdown', e => { e.preventDefault(); try { z.setPointerCapture(e.pointerId); } catch { } if (this.s.steer !== 'drag') { F.set(e.pointerId, e.clientX); pads(); return; } F.clear(); F.set(e.pointerId, e.clientX); const r = z.getBoundingClientRect(); ox = e.clientX; org.style.left = ox - r.left + 'px'; org.style.top = e.clientY - r.top + 'px'; org.classList.add('on'); drag(ox); });
    z.addEventListener('pointermove', e => { if (!F.has(e.pointerId)) return; F.set(e.pointerId, e.clientX); this.s.steer === 'drag' ? drag(e.clientX) : pads(); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) z.addEventListener(n, e => { if (!F.delete(e.pointerId)) return; this.s.steer === 'drag' ? this._clr() : pads(); });
    for (const b of document.querySelectorAll('#touch [data-t]')) { const set = v => { T()[b.dataset.t] = v; b.classList.toggle('on', v); if (v) { navigator.vibrate?.(12); if (b.dataset.t === 'nitro') this._burst = performance.now() + 1300; } }; b.addEventListener('pointerdown', e => { try { b.setPointerCapture(e.pointerId); } catch { } set(true); e.preventDefault(); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => set(false)); }
    $('touch').addEventListener('contextmenu', e => e.preventDefault()); $('tPause').addEventListener('click', () => { this.snd('click'); this.on.pause ? this.on.pause() : dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape' })); });
  }
  teach() { let n = 0; try { n = +localStorage.getItem('rush.taught') || 0; localStorage.setItem('rush.taught', n + 1); } catch { } clearTimeout(this._tt); $('touch').classList.toggle('teach', n < 3); if (n < 3) this._tt = setTimeout(() => $('touch').classList.remove('teach'), 11000); }
  // throttle is automatic on touch; `active` is false on keyboard-only devices
  touchState() { const t = this._t, active = document.body.classList.contains('touch') && $('touch').classList.contains('on'); return { active, steer: t.steer, gas: active && !t.brake, brake: t.brake, drift: t.drift, nitro: active && (t.nitro || performance.now() < (this._burst || 0)) }; }
}
