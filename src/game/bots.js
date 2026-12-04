// Computer-controlled players for the minigames. A bot drives the same
// PlayerController as you do (so it jumps, slides on ice and gets knocked
// about by the same physics) through a fake input that its "brain" sets
// every frame, and wears an Avatar with a name tag.
import * as THREE from 'three';
import { PlayerController } from '../player/controller.js';
import { Avatar } from '../player/avatar.js';
import { SOLID, WATER } from '../world/blocks.js';
import { randomLook } from './cosmetics.js';

const FIRST = ['Bolt', 'Pip', 'Mo', 'Zuzu', 'Kip', 'Tilly', 'Rex', 'Nova', 'Juno', 'Ozzy', 'Lulu', 'Finn', 'Sky', 'Dot', 'Bean', 'Ziggy', 'Pebble', 'Comet', 'Waffle', 'Noodle', 'Biscuit', 'Maple', 'Echo', 'Pixel'];
const LAST = ['Bot', 'Bop', 'Zoom', 'Byte', 'Spark', 'Beep', 'Gear', 'Chip'];

export function botNames(n, seed = Math.random()) {
  const out = [];
  let i = Math.floor(seed * FIRST.length);
  while (out.length < n) {
    const name = FIRST[i % FIRST.length] + LAST[(i * 7 + out.length) % LAST.length];
    if (!out.includes(name)) out.push(name);
    i += 5;
  }
  return out;
}

/** The pretend keyboard a bot's brain presses. */
class BotInput {
  constructor() {
    this.x = 0;
    this.z = 0;
    this.jump = false;
    this.jumpEdge = false;
    this.down = false;
    this._prevJump = false;
  }
  moveAxis() { return { x: this.x, z: this.z }; }
  jumpPressed() { return this.jumpEdge; }
  jumpHeld() { return this.jump; }
  downHeld() { return this.down; }
  isDown() { return false; }
  /** Move in world direction (dx, dz); the controller runs with camera yaw 0. */
  setDir(dx, dz, speed = 1) {
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) { this.x = this.z = 0; return; }
    this.x = (dx / len) * speed;
    this.z = (-dz / len) * speed;
  }
  stop() { this.x = this.z = 0; }
  frame() {
    this.jumpEdge = this.jump && !this._prevJump;
    this._prevJump = this.jump;
  }
}

export class Bot {
  constructor(scene, { name, look = randomLook(), mods = {} } = {}) {
    this.name = name || 'Bot';
    this.ctrl = new PlayerController();
    this.ctrl.setMods(mods);
    this.input = new BotInput();
    this.avatar = new Avatar(look);
    this.avatar.setName(this.name);
    scene.add(this.avatar.root);
    this.alive = true;
    this.emote = null;
    this.state = {};      // the brain's own notes
    this.score = 0;
    this.t = Math.random() * 10;
  }

  get pos() { return this.ctrl.body.pos; }
  get body() { return this.ctrl.body; }

  place(x, y, z, facing = 0) {
    this.ctrl.teleport(x, y, z, facing);
    this.avatar.root.position.set(x, y, z);
  }

  /** Run one frame: the brain decides, then physics moves the bot. */
  update(dt, world, time, think) {
    this.t += dt;
    if (!this.alive) return;
    if (think) think(this, dt);
    this.input.frame();
    this.ctrl.update(dt, this.input, 0, world, time);
    this.ctrl.events.length = 0;
    const root = this.avatar.root;
    root.position.copy(this.ctrl.body.pos);
    root.rotation.y = this.ctrl.facing;
    this.avatar.animate(dt, this.ctrl.animState(this.emote));
  }

  eliminate(particles, sound) {
    if (!this.alive) return;
    this.alive = false;
    const p = this.pos;
    if (particles) {
      const L = this.avatar.look;
      const cols = [L.shirt, L.pants, L.skin].map((c) => parseInt(c.slice(1), 16));
      particles.emit(p.x, p.y + 0.9, p.z, 22, { colors: cols, speed: 4, up: 4, life: 0.9, size: 0.17, spread: 0.6 });
    }
    sound?.play('pop');
    this.avatar.root.visible = false;
  }

  revive() {
    this.alive = true;
    this.avatar.root.visible = true;
  }

  dispose() {
    this.avatar.dispose();
  }
}

// --------------------------------------------------------------- steering
const _v = new THREE.Vector3();

/** Is there something to stand on below (x, z) within `drop` blocks of feet height y? */
export function groundBelow(world, x, y, z, drop = 3) {
  const fx = Math.floor(x), fz = Math.floor(z);
  for (let yy = Math.floor(y - 0.05); yy >= Math.floor(y) - drop; yy--) {
    const id = world.get(fx, yy, fz);
    if (SOLID[id] || WATER[id]) return true;
  }
  return false;
}

/**
 * Walk a bot towards (tx, tz). Jumps up one-block steps, and with
 * `safe` refuses to walk off an edge. Returns the distance left.
 */
export function steerTo(bot, world, tx, tz, { speed = 1, safe = true, stopAt = 0.35, jumpGaps = false } = {}) {
  const p = bot.pos;
  const dx = tx - p.x, dz = tz - p.z;
  const d = Math.hypot(dx, dz);
  const inp = bot.input;
  const b0 = bot.body;
  // keep holding jump while rising (letting go early makes only a small hop)
  inp.jump = inp.jump && !b0.onGround && b0.vel.y > 0.5;
  if (d < stopAt) {
    inp.stop();
    return d;
  }
  const ux = dx / d, uz = dz / d;
  const b = bot.body;
  const fy = Math.floor(p.y + 0.05);
  // look further ahead for steps when running, so the jump starts in time
  const sp = Math.hypot(b.vel.x, b.vel.z);
  const stepAhead = Math.min(d, 0.75 + sp * 0.2);
  for (const look of [Math.min(d, 0.75), stepAhead]) {
    const sx = Math.floor(p.x + ux * look), sz = Math.floor(p.z + uz * look);
    // a block in the way at foot height with room above: hop up
    if (b.onGround && SOLID[world.get(sx, fy, sz)] && !SOLID[world.get(sx, fy + 1, sz)] && !SOLID[world.get(sx, fy + 2, sz)]) inp.jump = true;
  }
  const ahead = Math.min(0.9, d);
  const ax = p.x + ux * ahead, az = p.z + uz * ahead;
  if (safe && b.onGround && !groundBelow(world, ax, p.y, az, 3)) {
    // a gap: jump it if allowed and there is ground a little further on
    if (jumpGaps && [2.2, 2.8, 3.4].some((far) => groundBelow(world, p.x + ux * far, p.y + 0.5, p.z + uz * far, 2))) {
      inp.jump = true;
    } else {
      inp.stop();
      return d;
    }
  }
  inp.setDir(dx, dz, speed);
  return d;
}

/** A random spot on solid ground inside a box, near height y (or null). */
export function randomGround(world, x0, z0, x1, z1, y, tries = 30) {
  for (let i = 0; i < tries; i++) {
    const x = x0 + Math.random() * (x1 - x0), z = z0 + Math.random() * (z1 - z0);
    if (SOLID[world.get(Math.floor(x), Math.floor(y) - 1, Math.floor(z))]) return _v.set(x, y, z).clone();
  }
  return null;
}

/**
 * Like steerTo, but notices when the bot is stuck against a wall and takes
 * a short sideways detour around it.
 */
export function goTo(bot, world, gx, gz, dt, opts = {}) {
  const st = bot.state;
  if (st.detourT > 0) {
    st.detourT -= dt;
    return steerTo(bot, world, st.detour.x, st.detour.z, opts);
  }
  st.stuckT = (st.stuckT || 0) + dt;
  if (st.stuckT > 0.8) {
    const moved = st.lastX == null ? 99 : Math.hypot(bot.pos.x - st.lastX, bot.pos.z - st.lastZ);
    const want = Math.hypot(gx - bot.pos.x, gz - bot.pos.z);
    if (moved < 0.3 && want > 1.2) {
      const a = Math.atan2(gz - bot.pos.z, gx - bot.pos.x) + (Math.random() < 0.5 ? 1 : -1) * (Math.PI / 2 + Math.random() * 0.6);
      st.detour = { x: bot.pos.x + Math.cos(a) * 3, z: bot.pos.z + Math.sin(a) * 3 };
      st.detourT = 1.0;
    }
    st.stuckT = 0;
    st.lastX = bot.pos.x;
    st.lastZ = bot.pos.z;
  }
  return steerTo(bot, world, gx, gz, opts);
}
