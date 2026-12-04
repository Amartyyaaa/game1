// Crumble Arena: three round floors stacked in the sky. Every tile you step
// on falls away a moment later, so keep moving! Drop through a hole and you
// land on the floor below. Fall past the last one (into the lava) and you
// are out. Last one standing, or still standing when time runs out, wins.
import { World, Builder } from '../../world/world.js';
import { B } from '../../world/blocks.js';
import { supportCells } from '../../player/physics.js';
import { Minigame, ordinal } from '../minigame.js';
import { registerMinigame } from './index.js';
import { steerTo, botNames } from '../bots.js';

const C = 28;
const LAYERS = [{ y: 30, id: B.CYAN }, { y: 22, id: B.PINK }, { y: 14, id: B.YELLOW }];
const R = 11;
const OUT_Y = 9;
const LIMIT = 120;
const BOTS = 7;
const TILE_IDS = new Set(LAYERS.map((l) => l.id));

export function makeCrumbleArena() {
  const w = new World(56, 48, 56);
  const b = new Builder(w, 777);
  for (const L of LAYERS)
    for (let z = C - R - 1; z <= C + R; z++)
      for (let x = C - R - 1; x <= C + R; x++)
        if (Math.hypot(x + 0.5 - C, z + 0.5 - C) <= R) w.set(x, L.y, z, L.id);
  // a lake of lava far below
  for (let z = 0; z < 56; z++)
    for (let x = 0; x < 56; x++) {
      const d = Math.hypot(x + 0.5 - C, z + 0.5 - C);
      if (d <= 20) w.set(x, 3, z, B.LAVA);
      else if (d <= 22) w.set(x, 3, z, B.BLACK);
    }
  // pillars with crystals around the edge, well clear of the floors
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const x = Math.round(C + Math.cos(a) * 17), z = Math.round(C + Math.sin(a) * 17);
    b.box(x, 4, z, x, 26, z, k % 2 ? B.WHITE : B.PURPLE);
    b.set(x, 27, z, B.CRYSTAL);
  }
  return { world: w, rules: {}, theme: 'sunset', minigame: { type: 'crumble' } };
}

const rand = (a, b) => a + Math.random() * (b - a);

class CrumbleArena extends Minigame {
  constructor(s, cfg) {
    super(s, cfg);
    this.objective = { type: 'custom', text: 'Keep moving! Floors fall away behind you' };
    this.hint = 'Esc: menu';
    this.noReset = true;
    this.falling = new Map();
    this.clock = 0;
  }

  start() {
    const names = botNames(BOTS);
    for (let k = 0; k < BOTS; k++) {
      const a = (k / BOTS) * Math.PI * 2 + 0.4;
      const bot = this.spawnBot({ name: names[k] });
      bot.state.skill = rand(0.55, 0.95);
      bot.state.speed = rand(0.82, 1);
      bot.place(C + Math.cos(a) * 7, LAYERS[0].y + 1, C + Math.sin(a) * 7, a);
    }
    this.player.teleport(C + 0.5, LAYERS[0].y + 1, C + 0.5, 0);
    this.g.cam.yaw = Math.PI;
    this.announce('Crumble Arena', { sub: 'Every tile you touch falls. Keep moving and stay up!', duration: 2.6 });
    this.startCountdown(3);
  }

  /** Start the shake-then-fall of the tiles under a body. */
  stepOn(body) {
    if (!body.onGround) return;
    for (const c of supportCells(body, this.world)) {
      if (!TILE_IDS.has(c[3])) continue;
      const k = (c[1] * 64 + c[2]) * 64 + c[0];
      if (!this.falling.has(k)) this.falling.set(k, { x: c[0], y: c[1], z: c[2], t: 0.42 });
    }
  }

  layerOf(y) {
    for (let i = 0; i < LAYERS.length; i++) if (y > LAYERS[i].y) return i;
    return LAYERS.length;
  }

  think(b, dt) {
    const st = b.state;
    const p = b.pos;
    st.retarget = (st.retarget || 0) - dt;
    const L = LAYERS[this.layerOf(p.y)];
    if (!L) { b.input.stop(); return; }
    const solidAt = (x, z) => this.world.get(Math.floor(x), L.y, Math.floor(z)) === L.id && !this.falling.has((L.y * 64 + Math.floor(z)) * 64 + Math.floor(x));
    if (!st.goal || st.retarget <= 0 || Math.hypot(st.goal.x - p.x, st.goal.z - p.z) < 0.8 || !solidAt(st.goal.x, st.goal.z)) {
      // pick a far-ish spot that still has floor, favouring untouched areas
      let best = null, bestScore = -1;
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * Math.PI * 2, r = Math.random() * (R - 1.5);
        const x = C + Math.cos(a) * r, z = C + Math.sin(a) * r;
        if (!solidAt(x, z)) continue;
        let around = 0;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) around += solidAt(x + dx, z + dz) ? 1 : 0;
        const d = Math.hypot(x - p.x, z - p.z);
        const score = around + Math.min(d, 6) * 0.3 * st.skill + Math.random();
        if (score > bestScore) { bestScore = score; best = { x, z }; }
      }
      st.goal = best || { x: C, z: C };
      st.retarget = rand(0.8, 2.2);
    }
    steerTo(b, this.world, st.goal.x, st.goal.z, { safe: Math.random() < 0.5 + st.skill * 0.5, jumpGaps: true, speed: st.speed });
  }

  update(dt) {
    const g = this.g;
    const counting = this.tickCountdown(dt);
    this.updateBots(dt, (b, d) => this.think(b, d));
    if (this.over || counting) return;
    this.clock += dt;
    if (this.s.state === 'playing') this.stepOn(this.player.body);
    for (const b of this.bots) if (b.alive) this.stepOn(b.body);

    for (const [k, f] of this.falling) {
      f.t -= dt;
      if (f.t > 0) {
        if (Math.random() < 0.12) g.particles.emit(f.x + Math.random(), f.y, f.z + Math.random(), 1, { colors: [0xffffff, 0xd1d5db], speed: 0.3, up: 0, life: 0.4, size: 0.08, gravity: 8, spread: 0.1 });
        continue;
      }
      const id = this.world.get(f.x, f.y, f.z);
      this.world.set(f.x, f.y, f.z, B.AIR);
      if (Math.random() < 0.3) g.particles.emit(f.x + 0.5, f.y + 0.5, f.z + 0.5, 4, { colors: [{ [B.CYAN]: 0x22d3ee, [B.PINK]: 0xf472b6, [B.YELLOW]: 0xfacc15 }[id] || 0xffffff], speed: 1, up: 0.2, life: 0.8, size: 0.24, gravity: 14, spread: 0.6 });
      this.falling.delete(k);
    }

    for (const b of this.bots) {
      if (b.alive && b.pos.y < OUT_Y) {
        b.eliminate(g.particles, g.sound);
        g.ui.toast(`${b.name} is out!`);
      }
    }
    if (this.s.state !== 'playing') return;
    const alive = this.botsAlive;
    if (this.player.body.pos.y < OUT_Y) {
      const place = alive + 1;
      this.finish({ won: false, title: 'Into the lava!', subtitle: `You placed ${ordinal(place)} of ${BOTS + 1}`, reward: place === 2 ? 12 : place === 3 ? 6 : 0, stats: [['Time', `${Math.floor(this.clock)}s`]] });
    } else if (alive === 0) {
      this.finish({ won: true, title: 'Last one standing!', subtitle: `You outlasted ${BOTS} bots`, stats: [['Time', `${Math.floor(this.clock)}s`]] });
    } else if (this.clock >= LIMIT) {
      this.finish({ won: true, title: 'Still standing!', subtitle: `You survived the whole ${LIMIT / 60} minutes`, stats: [['Bots left', alive]] });
    }
  }

  onDeath() {
    return true; // falling and lava are handled above
  }

  hud(info) {
    const layer = this.layerOf(this.player.body.pos.y);
    info.objective = this.cd ? 'Get ready...' : 'Keep moving!';
    info.timer = this.cd ? null : Math.max(0, LIMIT - this.clock);
    info.elapsed = null;
    info.badges = [
      { icon: 'users', text: `${this.botsAlive + (this.s.state === 'playing' ? 1 : 0)} left`, color: '#3b82f6' },
      { icon: 'up', text: layer < LAYERS.length ? `Floor ${layer + 1} of 3` : 'Falling!', color: ['#0891b2', '#db2777', '#ca8a04', '#ef4444'][layer] },
    ];
    return info;
  }
}

registerMinigame('crumble', CrumbleArena);
