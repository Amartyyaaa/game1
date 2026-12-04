// Keyboard, mouse and touch input in one place.
//
// Mouse: drag with any button to turn the camera, a click without dragging
// is reported separately (build mode uses it to place / remove blocks).
// Touch: a virtual joystick on the left, camera drag on the right and
// on-screen buttons (see ui/touch.js).

const DRAG_PX = 6;

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set();
    this.pressed = new Set();
    this.released = new Set();
    this.mouse = { x: 0, y: 0, inside: false };
    this.look = { dx: 0, dy: 0 };
    this.wheel = 0;
    this.clicks = [];
    this.locked = false;
    this.enabled = true;
    this.touch = { x: 0, z: 0, jump: false, down: false, active: false, action: false };
    this._lockedDown = false;
    this.pinch = 0;
    this._press = null;
    this.onTyping = null;

    window.addEventListener('keydown', (e) => this.keydown(e));
    window.addEventListener('keyup', (e) => this.keyup(e));
    window.addEventListener('blur', () => this.clear());

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('mousedown', (e) => this.mousedown(e));
    window.addEventListener('mousemove', (e) => this.mousemove(e));
    window.addEventListener('mouseup', (e) => this.mouseup(e));
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheel += Math.sign(e.deltaY);
    }, { passive: false });
    canvas.addEventListener('mouseleave', () => (this.mouse.inside = false));
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
    });

    // touch camera + taps on the canvas
    this._touches = new Map();
    canvas.addEventListener('touchstart', (e) => this.touchstart(e), { passive: false });
    canvas.addEventListener('touchmove', (e) => this.touchmove(e), { passive: false });
    canvas.addEventListener('touchend', (e) => this.touchend(e), { passive: false });
    canvas.addEventListener('touchcancel', (e) => this.touchend(e), { passive: false });
  }

  isTypingTarget(e) {
    const t = e.target;
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
  }

  keydown(e) {
    if (this.isTypingTarget(e)) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (e.ctrlKey && ['KeyZ', 'KeyY', 'KeyS'].includes(e.code)) e.preventDefault();
    if (!this.down.has(e.code)) this.pressed.add(e.code);
    this.down.add(e.code);
  }

  keyup(e) {
    this.down.delete(e.code);
    this.released.add(e.code);
  }

  clear() {
    this.down.clear();
    this.touch.x = this.touch.z = 0;
    this.touch.jump = this.touch.down = this.touch.action = false;
    this._lockedDown = false;
  }

  isDown(code) {
    return this.enabled && this.down.has(code);
  }

  wasPressed(code) {
    return this.enabled && this.pressed.has(code);
  }

  wasReleased(code) {
    return this.released.has(code);
  }

  /** Movement intent: x = right, z = forward, each in -1..1. */
  moveAxis() {
    if (!this.enabled) return { x: 0, z: 0 };
    let x = 0, z = 0;
    if (this.down.has('KeyW') || this.down.has('ArrowUp')) z += 1;
    if (this.down.has('KeyS') || this.down.has('ArrowDown')) z -= 1;
    if (this.down.has('KeyD') || this.down.has('ArrowRight')) x += 1;
    if (this.down.has('KeyA') || this.down.has('ArrowLeft')) x -= 1;
    if (this.touch.active) {
      x += this.touch.x;
      z += this.touch.z;
    }
    const len = Math.hypot(x, z);
    if (len > 1) { x /= len; z /= len; }
    return { x, z };
  }

  jumpHeld() {
    return this.enabled && (this.down.has('Space') || this.touch.jump);
  }

  jumpPressed() {
    return this.enabled && (this.pressed.has('Space') || this._touchJumpPressed);
  }

  downHeld() {
    return this.enabled && (this.down.has('ShiftLeft') || this.down.has('ShiftRight') || this.down.has('KeyC') || this.touch.down);
  }

  /** The minigame action (bop, mine, cast): F or the touch button. Clicks come through consumeClicks. */
  actionPressed() {
    return this.enabled && (this.pressed.has('KeyF') || this._touchActionPressed);
  }

  /** Held down: F, the touch button, or the left mouse button (without dragging). */
  actionHeld() {
    if (!this.enabled) return false;
    const mouse = (this._press && !this._press.dragged && this._press.button === 0) || this._lockedDown;
    return this.down.has('KeyF') || this.touch.action || !!mouse;
  }

  setTouchAction(down) {
    if (down && !this.touch.action) this._touchActionPressed = true;
    this.touch.action = down;
  }

  mousedown(e) {
    this.mouse.inside = true;
    this.updateMouse(e);
    if (this.locked) {
      this.clicks.push({ button: e.button, x: window.innerWidth / 2, y: window.innerHeight / 2, center: true, shift: e.shiftKey, alt: e.altKey });
      if (e.button === 0) this._lockedDown = true;
      return;
    }
    this._press = { button: e.button, x: e.clientX, y: e.clientY, dragged: false, shift: e.shiftKey, alt: e.altKey };
  }

  mousemove(e) {
    this.updateMouse(e);
    if (this.locked) {
      this.look.dx += e.movementX;
      this.look.dy += e.movementY;
      return;
    }
    const p = this._press;
    if (!p) return;
    if (!p.dragged && Math.hypot(e.clientX - p.x, e.clientY - p.y) > DRAG_PX) p.dragged = true;
    if (p.dragged) {
      this.look.dx += e.movementX;
      this.look.dy += e.movementY;
    }
  }

  mouseup(e) {
    if (e.button === 0) this._lockedDown = false;
    const p = this._press;
    this._press = null;
    if (!p || p.button !== e.button) return;
    if (!p.dragged && e.target === this.canvas) {
      this.clicks.push({ button: p.button, x: e.clientX, y: e.clientY, shift: p.shift, alt: p.alt });
    }
  }

  get dragging() {
    return !!(this._press && this._press.dragged);
  }

  updateMouse(e) {
    this.mouse.x = e.clientX;
    this.mouse.y = e.clientY;
    this.mouse.inside = true;
  }

  touchstart(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      this._touches.set(t.identifier, { x: t.clientX, y: t.clientY, sx: t.clientX, sy: t.clientY, time: performance.now(), moved: false });
    }
    if (this._touches.size === 2) this._pinchDist = this.touchDist();
  }

  touchmove(e) {
    e.preventDefault();
    if (this._touches.size === 2) {
      const d = this.touchDist();
      for (const t of e.changedTouches) {
        const s = this._touches.get(t.identifier);
        if (s) { s.x = t.clientX; s.y = t.clientY; s.moved = true; }
      }
      const d2 = this.touchDist();
      this.pinch += (d - d2) * 0.03;
      return;
    }
    for (const t of e.changedTouches) {
      const s = this._touches.get(t.identifier);
      if (!s) continue;
      const dx = t.clientX - s.x, dy = t.clientY - s.y;
      s.x = t.clientX;
      s.y = t.clientY;
      if (Math.hypot(t.clientX - s.sx, t.clientY - s.sy) > 10) s.moved = true;
      if (s.moved) {
        this.look.dx += dx * 1.4;
        this.look.dy += dy * 1.4;
      }
    }
  }

  touchDist() {
    const a = [...this._touches.values()];
    if (a.length < 2) return 0;
    return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
  }

  touchend(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const s = this._touches.get(t.identifier);
      this._touches.delete(t.identifier);
      if (s && !s.moved && performance.now() - s.time < 350) {
        this.clicks.push({ button: 0, x: t.clientX, y: t.clientY, touch: true });
      }
    }
  }

  setTouchJump(down) {
    if (down && !this.touch.jump) this._touchJumpPressed = true;
    this.touch.jump = down;
  }

  consumeLook() {
    const l = { dx: this.look.dx, dy: this.look.dy };
    this.look.dx = this.look.dy = 0;
    return l;
  }

  consumeWheel() {
    const w = this.wheel + this.pinch;
    this.wheel = 0;
    this.pinch = 0;
    return w;
  }

  consumeClicks() {
    const c = this.clicks;
    this.clicks = [];
    return this.enabled ? c : [];
  }

  async lockPointer() {
    try {
      await this.canvas.requestPointerLock();
    } catch {
      /* the frame may not allow pointer lock: drag-to-look still works */
    }
  }

  unlockPointer() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  endFrame() {
    this.pressed.clear();
    this.released.clear();
    this._touchJumpPressed = false;
    this._touchActionPressed = false;
  }
}
