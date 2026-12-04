// On-screen controls for phones and tablets: a move stick on the left and
// jump / fly-down buttons on the right. Looking around and tapping to build
// are handled on the canvas itself (engine/input.js).
import { h } from './dom.js';

const ARROW_UP = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 14l7-7 7 7"/></svg>';
const ARROW_DOWN = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 10l7 7 7-7"/></svg>';
const RADIUS = 52;

export class TouchControls {
  constructor(game, root) {
    this.game = game;
    this.root = root;
    this.knob = h('div', { class: 'knob' });
    this.stick = h('div', { class: 'stick' }, this.knob);
    this.jump = h('button', { class: 'tbtn jump', 'aria-label': 'Jump', html: ARROW_UP });
    this.down = h('button', { class: 'tbtn down', 'aria-label': 'Fly down', html: ARROW_DOWN });
    this.act = h('button', { class: 'tbtn act', 'aria-label': 'Action' });
    this.el = h('div', { class: 'touch' }, this.stick, this.jump, this.down, this.act);
    root.append(this.el);
    this.stickId = null;
    this.bindStick();
    this.bindHold(this.jump, (on) => game.input.setTouchJump(on));
    this.bindHold(this.down, (on) => { game.input.touch.down = on; });
    this.bindHold(this.act, (on) => game.input.setTouchAction(on));
    this.setAction(null);
    this.setEnabled(game.isTouch);
    // a touch screen that reported a fine pointer: switch on the first touch
    window.addEventListener('touchstart', () => {
      if (!this.game.isTouch) {
        this.game.isTouch = true;
        this.setEnabled(true);
        this.game.ui?.refreshBuildBar?.();
      }
    }, { passive: true });
  }

  setEnabled(on) {
    this.root.classList.toggle('is-touch', on);
  }

  setMode(mode) {
    this.el.dataset.mode = mode;
    this.reset();
  }

  /** The minigame's action button ('Bop', 'Mine', ...), or null to hide it. */
  setAction(label) {
    this.actionLabel = label;
    this.act.textContent = label || '';
    this.act.style.display = label ? '' : 'none';
  }

  reset() {
    const t = this.game.input.touch;
    t.x = t.z = 0;
    t.active = false;
    t.down = false;
    this.game.input.setTouchJump(false);
    this.game.input.setTouchAction(false);
    this.stickId = null;
    this.knob.style.transform = '';
  }

  bindStick() {
    const s = this.stick;
    const t = this.game.input.touch;
    const move = (touch) => {
      const r = s.getBoundingClientRect();
      let dx = touch.clientX - (r.left + r.width / 2);
      let dy = touch.clientY - (r.top + r.height / 2);
      const len = Math.hypot(dx, dy);
      if (len > RADIUS) { dx *= RADIUS / len; dy *= RADIUS / len; }
      this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      t.x = dx / RADIUS;
      t.z = -dy / RADIUS;
      t.active = true;
    };
    s.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const touch = e.changedTouches[0];
      this.stickId = touch.identifier;
      move(touch);
    }, { passive: false });
    s.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const touch of e.changedTouches) if (touch.identifier === this.stickId) move(touch);
    }, { passive: false });
    const end = (e) => {
      for (const touch of e.changedTouches) {
        if (touch.identifier !== this.stickId) continue;
        this.stickId = null;
        t.x = t.z = 0;
        t.active = false;
        this.knob.style.transform = '';
      }
    };
    s.addEventListener('touchend', end);
    s.addEventListener('touchcancel', end);
  }

  bindHold(btn, set) {
    btn.addEventListener('touchstart', (e) => { e.preventDefault(); btn.classList.add('held'); set(true); }, { passive: false });
    const up = (e) => { e.preventDefault(); btn.classList.remove('held'); set(false); };
    btn.addEventListener('touchend', up, { passive: false });
    btn.addEventListener('touchcancel', up, { passive: false });
    // mouse too, so the buttons can be tried on a laptop with a touch screen
    btn.addEventListener('mousedown', () => set(true));
    btn.addEventListener('mouseup', () => set(false));
    btn.addEventListener('mouseleave', () => set(false));
  }
}
