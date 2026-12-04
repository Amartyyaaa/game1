// Sky Drop: step off the ledge and fall down a tall glass shaft. Steer past
// the plates (some are lava!) and land in the pool of water at the bottom.
// Land on anything else and it's a splat: back to the top of the stage.
// Four stages, each harder than the last. A new set of drops every time.
import { World, Builder } from '../../world/world.js';
import { B } from '../../world/blocks.js';
import { Minigame } from '../minigame.js';
import { registerMinigame } from './index.js';

const STAGES = 4;
const W = 9;               // inside width of a shaft
const TOPY = 70;           // the ledge you jump from
const WATER_Y = 4;         // water from WATER_Y to WATER_Y + 2
const PLATES = [60, 50, 40, 30, 20];
const FALL_CAP = 12;       // air resistance: falling speed is capped
const THEMES = [
  { wall: B.GLASS, trim: B.CYAN, plate: [B.WHITE, B.CYAN] },
  { wall: B.GLASS, trim: B.PINK, plate: [B.PINK, B.WHITE] },
  { wall: B.GLASS, trim: B.LIME, plate: [B.GREEN, B.YELLOW] },
  { wall: B.GLASS, trim: B.PURPLE, plate: [B.PURPLE, B.BLUE] },
];

const sx0 = (k) => 6 + k * 16; // inside x start of stage k
const Z0 = 6;

export function makeSkyDrop() {
  const w = new World(6 + STAGES * 16, 76, 24);
  const b = new Builder(w, Math.floor(Math.random() * 1e9));
  const ledges = [];
  for (let k = 0; k < STAGES; k++) {
    const x0 = sx0(k), th = THEMES[k];
    // walls and corner trims
    for (let y = 3; y <= TOPY + 2; y++)
      for (let z = Z0 - 1; z <= Z0 + W; z++)
        for (let x = x0 - 1; x <= x0 + W; x++) {
          const edge = x === x0 - 1 || x === x0 + W || z === Z0 - 1 || z === Z0 + W;
          if (!edge) continue;
          const corner = (x === x0 - 1 || x === x0 + W) && (z === Z0 - 1 || z === Z0 + W);
          w.set(x, y, z, corner || y % 10 === 0 ? th.trim : th.wall);
        }
    // the pool and the floor under it
    b.box(x0, 2, Z0, x0 + W - 1, 3, Z0 + W - 1, B.STONE);
    b.box(x0, WATER_Y, Z0, x0 + W - 1, WATER_Y + 2, Z0 + W - 1, B.WATER);
    // plates with a path of holes that is always reachable
    // the first hole is near the entrance (south side), so you can reach it on the first fall
    let hx = 1 + Math.floor(b.rand() * 5), hz = 3 + Math.floor(b.rand() * 3);
    const n = 3 + k; // more plates later on
    for (let p = 0; p < n && p < PLATES.length; p++) {
      const y = PLATES[p];
      const kind = ['plate', 'stripes', 'checker', 'ring', 'lava', 'cross'][Math.floor(b.rand() * (k === 0 ? 4 : 6))];
      for (let j = 0; j < W; j++)
        for (let i = 0; i < W; i++) {
          let solid = true;
          if (kind === 'stripes') solid = j % 3 === 0;
          else if (kind === 'checker') solid = (Math.floor(i / 3) + Math.floor(j / 3)) % 2 === 0;
          else if (kind === 'ring') solid = i === 0 || j === 0 || i === W - 1 || j === W - 1 || (Math.abs(i - 4) <= 1 && Math.abs(j - 4) <= 1);
          else if (kind === 'cross') solid = Math.abs(i - 4) <= 1 || Math.abs(j - 4) <= 1;
          if (!solid) continue;
          const id = kind === 'lava' ? B.LAVA : th.plate[(i + j) % 2];
          w.set(x0 + i, y, Z0 + j, id);
        }
      // carve the guaranteed hole (2x2, or 3x3 early on), then move the path on
      const s = k < 2 ? 3 : 2;
      for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) w.set(x0 + Math.min(W - 1, hx + i), y, Z0 + Math.min(W - 1, hz + j), B.AIR);
      hx = Math.max(0, Math.min(W - s, hx + Math.round((b.rand() - 0.5) * 5)));
      hz = Math.max(0, Math.min(W - s, hz + Math.round((b.rand() - 0.5) * 5)));
    }
    // the ledge at the top, outside the shaft's south wall, with a gap in the wall
    b.box(x0 + 2, TOPY, Z0 + W + 1, x0 + 6, TOPY, Z0 + W + 4, th.trim);
    b.box(x0 + 3, TOPY, Z0 + W, x0 + 5, TOPY, Z0 + W, th.trim);
    for (let y = TOPY + 1; y <= TOPY + 2; y++) for (let x = x0 + 3; x <= x0 + 5; x++) w.set(x, y, Z0 + W, B.AIR);
    w.set(x0 + 2, TOPY + 1, Z0 + W + 4, B.LAMP);
    w.set(x0 + 6, TOPY + 1, Z0 + W + 4, B.LAMP);
    ledges.push({ x: x0 + 4.5, z: Z0 + W + 3.2 });
  }
  return { world: w, rules: {}, theme: 'day', minigame: { type: 'skydrop', ledges } };
}

class SkyDrop extends Minigame {
  constructor(s, cfg) {
    super(s, cfg);
    this.objective = { type: 'custom', text: 'Land in the water!' };
    this.hint = 'Steer while you fall · V: first person · R: restart the stage · Esc: menu';
    this.stage = 0;
    this.splats = 0;
    this.prevVy = 0;
    this.clock = 0;
    this.clearT = 0;
  }

  start() {
    this.toStage(0, true);
    this.announce('Sky Drop', { sub: 'Walk off the ledge, steer past the plates and land in the water!', duration: 3.2 });
  }

  toStage(k) {
    const l = this.cfg.ledges[k];
    this.stage = k;
    this.player.teleport(l.x, TOPY + 1, l.z, Math.PI);
    const c = this.g.cam;
    c.yaw = 0;
    c.pitch = -0.45;
    c.snapTo(this.player.body.pos);
    this.falling = false;
    this.clearT = 0;
  }

  update(dt) {
    const g = this.g;
    if (this.over || this.s.state !== 'playing') return;
    this.clock += dt;
    const ctl = this.player;
    const b = ctl.body;
    // air resistance keeps the drop steerable
    if (b.vel.y < -FALL_CAP && !ctl.inWater) b.vel.y = -FALL_CAP;
    // once you are inside the shaft and falling, the camera looks down
    const inShaft = b.pos.z < Z0 + W && b.pos.y < TOPY;
    if (inShaft && !this.falling && b.vel.y < -2) {
      this.falling = true;
      g.cam.pitch = Math.min(g.cam.pitch, -1.15);
      g.sound.play('whoosh');
    }
    if (this.clearT > 0) {
      this.clearT -= dt;
      if (this.clearT <= 0) {
        if (this.stage + 1 >= STAGES) {
          this.finish({ won: true, title: 'All drops cleared!', subtitle: `${STAGES} stages with ${this.splats} splat${this.splats === 1 ? '' : 's'}`, stats: [['Splats', this.splats]] });
          return;
        }
        this.toStage(this.stage + 1);
        this.announce(`Stage ${this.stage + 1}`, { color: '#7dd3fc', duration: 1.4 });
      }
    } else if (ctl.inWater && b.pos.y < WATER_Y + 3) {
      this.clearT = 1.2;
      g.sound.play('checkpoint');
      g.particles.emit(b.pos.x, b.pos.y + 1, b.pos.z, 24, { colors: [0x22c55e, 0x86efac, 0xffffff], speed: 3, up: 5, life: 0.9, size: 0.14 });
      this.announce(this.stage + 1 >= STAGES ? 'Perfect landing!' : 'Splash! Nice!', { color: '#4ade80', duration: 1.2 });
    } else if (b.onGround && this.prevVy < -9 && b.pos.y < TOPY - 1) {
      this.splat();
      return;
    }
    this.prevVy = b.vel.y;
  }

  splat() {
    const g = this.g;
    const p = this.player.body.pos;
    this.splats++;
    g.sound.play('die');
    g.cam.shake = 0.5;
    const L = g.avatar.look;
    g.particles.emit(p.x, p.y + 0.5, p.z, 26, { colors: [L.shirt, L.pants, L.skin].map((c) => parseInt(c.slice(1), 16)), speed: 4, up: 3, life: 0.8, size: 0.16 });
    this.announce('SPLAT!', { color: '#fca5a5', sub: 'Back to the top of this stage', duration: 1.3 });
    this.toStage(this.stage);
    this.prevVy = 0;
  }

  onDeath(reason) {
    // lava plates and R both send you back to the top of the stage
    if (reason !== 'reset') this.splats++;
    if (reason === 'lava') this.announce('Hot!', { color: '#fdba74', sub: 'Lava plates burn. Back to the top', duration: 1.3 });
    this.g.sound.play(reason === 'reset' ? 'click' : 'die');
    this.toStage(this.stage);
    return true;
  }

  hud(info) {
    const h = Math.max(0, Math.round(this.player.body.pos.y - WATER_Y - 3));
    info.objective = this.falling ? `Land in the water! ${h} m to go` : 'Walk off the ledge into the shaft';
    info.timer = null;
    info.elapsed = this.clock;
    info.badges = [
      { icon: 'flag', text: `Stage ${this.stage + 1} of ${STAGES}`, color: '#0284c7' },
      { icon: 'target', text: `Splats ${this.splats}`, color: '#e11d48' },
    ];
    return info;
  }
}

registerMinigame('skydrop', SkyDrop);
