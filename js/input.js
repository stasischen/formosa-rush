// Keyboard, gamepad and touch merged into one control state.
import { clamp } from './core.js';
export class Input {
  constructor(ui) { this.k = new Set(); this.ui = ui; this.pressed = new Set(); this.pad = {}; addEventListener('keydown', e => { if (e.target.closest?.('input,select,textarea') && e.code !== 'Escape') return; if (!this.k.has(e.code)) this.pressed.add(e.code); this.k.add(e.code); if (this.block && /^(Arrow|Space)/.test(e.code)) e.preventDefault(); }); addEventListener('keyup', e => this.k.delete(e.code)); addEventListener('blur', () => this.k.clear()); this.st = 0; }
  hit(...c) { for (const x of c) if (this.pressed.has(x)) return true; return false; }
  end() { this.pressed.clear(); }
  read(dt) {
    const k = this.k, h = (...c) => c.some(x => k.has(x)); const o = { steer: 0, gas: 0, brake: 0, drift: false, nitro: false, cam: this.hit('KeyC'), reset: this.hit('KeyR'), pause: this.hit('Escape', 'KeyP') };
    o.steer = (h('ArrowRight', 'KeyD') ? 1 : 0) - (h('ArrowLeft', 'KeyA') ? 1 : 0); o.gas = h('ArrowUp', 'KeyW') ? 1 : 0; o.brake = h('ArrowDown', 'KeyS') ? 1 : 0; o.drift = h('Space'); o.nitro = h('ShiftLeft', 'ShiftRight', 'KeyN');
    let gp = null; try { gp = [...(navigator.getGamepads?.() || [])].find(g => g && g.connected && g.mapping === 'standard'); } catch { } if (gp) { const b = i => gp.buttons[i]?.value || 0, x = gp.axes[0] || 0; const dz = Math.abs(x) < .12 ? 0 : (Math.abs(x) - .12) / .88 * Math.sign(x); if (dz) o.steer = Math.sign(dz) * Math.pow(Math.abs(dz), 1.35); if (b(15)) o.steer = 1; if (b(14)) o.steer = -1; o.gas = Math.max(o.gas, b(7)); o.brake = Math.max(o.brake, b(6)); o.drift ||= b(0) > .5 || b(5) > .5; o.nitro ||= b(2) > .5 || b(1) > .5; const ed = (i, n) => { const v = b(i) > .5, p = this.pad[i]; this.pad[i] = v; if (v && !p) o[n] = true; }; ed(3, 'cam'); ed(9, 'pause'); ed(8, 'reset'); }
    const t = this.ui.touchState?.(); if (t) { if (t.steer) o.steer = t.steer; o.gas = Math.max(o.gas, t.brake ? 0 : t.gas || 0); o.brake = Math.max(o.brake, t.brake || 0); o.drift ||= !!t.drift; o.nitro ||= !!t.nitro; }
    o.steer = clamp(o.steer, -1, 1); return o;
  }
}
