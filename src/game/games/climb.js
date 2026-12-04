// Cloud Climb: a tower of clouds with a spiral obby wrapped around it. The
// tower is put together from random sections every time you play (stairs,
// tiny pegs, ice, crumbling steps, blink blocks, bounce pads, conveyors,
// lava stairs, narrow planks), with a checkpoint between sections.
import { World, Builder } from '../../world/world.js';
import { B } from '../../world/blocks.js';
import { Minigame } from '../minigame.js';
import { registerMinigame } from './index.js';

const C = 22;
const R = 7;
const Y0 = 7;           // standing level of the first checkpoint
const SECTIONS = 8;
const STEPS = 8;        // each section: half a turn, 8 blocks up
const COLORS = [B.PINK, B.CYAN, B.YELLOW, B.LIME, B.ORANGE, B.PURPLE, B.BLUE, B.RED];
const LIBRARY = ['pegs', 'ice', 'crumble', 'blink', 'bounce', 'conveyor', 'lava', 'narrow'];

const pos = (a, r = R) => [Math.round(C + Math.cos(a) * r), Math.round(C + Math.sin(a) * r)];

export function makeCloudClimb() {
  const w = new World(44, 80, 44);
  const b = new Builder(w, Math.floor(Math.random() * 1e9));
  b.island(C, Y0 - 1, C, 12, 7);
  // the cloud tower
  for (let y = Y0; y <= Y0 + SECTIONS * STEPS + 2; y++)
    for (let z = C - 3; z <= C + 3; z++)
      for (let x = C - 3; x <= C + 3; x++)
        if ((x - C) ** 2 + (z - C) ** 2 <= 7 + Math.sin(y * 0.7) * 2) w.set(x, y, z, B.CLOUD);
  const order = ['stairs', ...[...LIBRARY].sort(() => b.rand() - 0.5).slice(0, SECTIONS - 1)];
  const palette = [...COLORS].sort(() => b.rand() - 0.5);
  const checkpoints = [];
  const pad = (a, h, id, size = 3) => {
    const [x, z] = pos(a);
    const o = Math.floor(size / 2);
    b.box(x - o, h, z - o, x - o + size - 1, h, z - o + size - 1, id);
    return [x, z];
  };
  for (let k = 0; k < SECTIONS; k++) {
    const a0 = k * Math.PI, base = Y0 - 1 + k * STEPS;
    const col = palette[k % palette.length];
    // a rest platform with a checkpoint where the section starts
    const [cx, cz] = pad(a0, base, B.CLOUD);
    w.set(cx, base, cz, k === 0 ? B.SPAWN : B.CHECKPOINT);
    checkpoints.push({ x: cx + 0.5, y: base + 1, z: cz + 0.5, a: a0 });
    const kind = order[k];
    const at = (s) => a0 + (Math.PI * s) / (STEPS + 1);
    if (kind === 'bounce') {
      // pad -> bounce up to a ledge -> run onto the ledge's pad -> bounce to the top
      pad(at(2), base + 1, B.BOUNCE, 2);
      const [lx, lz] = pad(at(3.6), base + 5, col, 3);
      const a = at(3.6), tx = -Math.sin(a), tz = Math.cos(a);
      w.set(lx + Math.round(tx), base + 5, lz + Math.round(tz), B.BOUNCE);
      pad(at(5.8), base + 7, col, 3);
      const [sx, sz] = pos(at(7.4));
      b.box(sx, base + 8, sz, sx + 1, base + 8, sz + 1, col);
      continue;
    }
    for (let s = 1; s <= STEPS; s++) {
      const h = base + s;
      const a = at(s);
      const [x, z] = pos(a);
      if (kind === 'stairs') b.box(x, h, z, x + 1, h, z + 1, col);
      else if (kind === 'pegs') {
        // small two-block perches, lined up along the spiral
        const tx = -Math.sin(a), tz = Math.cos(a);
        w.set(x, h, z, col);
        if (Math.abs(tx) > Math.abs(tz)) w.set(x - Math.sign(tx), h, z, col);
        else w.set(x, h, z - Math.sign(tz), col);
      }
      else if (kind === 'ice') b.box(x, h, z, x + 1, h, z + 1, B.ICE);
      else if (kind === 'crumble') b.box(x, h, z, x + 1, h, z + 1, B.CRUMBLE);
      else if (kind === 'blink') b.box(x, h, z, x + 1, h, z + 1, s % 2 ? B.BLINK_A : B.BLINK_B);
      else if (kind === 'conveyor') {
        // pushes outwards, so you have to lean in
        const ox = Math.cos(a), oz = Math.sin(a);
        const id = Math.abs(ox) > Math.abs(oz) ? (ox > 0 ? B.CONV_E : B.CONV_W) : (oz > 0 ? B.CONV_S : B.CONV_N);
        b.box(x, h, z, x + 1, h, z + 1, id);
      } else if (kind === 'lava') {
        b.box(x, h, z, x + 1, h, z + 1, col);
        const lx = x + (s % 2), lz = z + ((s >> 1) % 2);
        w.set(lx, h, lz, B.LAVA);
      } else if (kind === 'narrow') {
        const tx = -Math.sin(a), tz = Math.cos(a);
        if (Math.abs(tx) > Math.abs(tz)) b.box(x - 1, h, z, x + 1, h, z, B.PLANKS);
        else b.box(x, h, z - 1, x, h, z + 1, B.PLANKS);
      }
      if (s === 4) w.set(x, h + 2, z, B.COIN);
    }
  }
  // the summit
  const top = Y0 - 1 + SECTIONS * STEPS;
  const [fx, fz] = pos(SECTIONS * Math.PI);
  b.box(fx - 2, top, fz - 2, fx + 2, top, fz + 2, B.CLOUD);
  b.box(fx - 1, top, fz - 1, fx + 1, top, fz + 1, B.FINISH);
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) w.set(fx + dx, top + 1, fz + dz, B.LAMP);
  b.sprinkle(C - 12, C - 12, C + 12, C + 12, 0.3);
  return { world: w, rules: {}, theme: 'day', minigame: { type: 'climb', order, checkpoints, top: top + 1 } };
}

const NAMES = { stairs: 'Easy stairs', pegs: 'Tiny pegs', ice: 'Slippery ice', crumble: 'Crumbling steps', blink: 'Blink blocks', bounce: 'Bounce up', conveyor: 'Windy conveyors', lava: 'Lava stairs', narrow: 'Narrow planks' };

class CloudClimb extends Minigame {
  constructor(s, cfg) {
    super(s, cfg);
    this.objective = { type: 'finish', text: 'Climb to the top of the clouds' };
    this.hint = 'R: back to checkpoint · V: first person · Esc: menu';
    this.best = 0;
    this.section = 0;
  }

  start() {
    this.s.winTitle = 'You reached the summit!';
    this.announce('Cloud Climb', { sub: 'A new tower every time. Climb to the summit!', duration: 3 });
  }

  update() {
    const y = this.player.body.pos.y;
    this.best = Math.max(this.best, y);
    const k = Math.max(0, Math.min(SECTIONS - 1, Math.floor((y - Y0) / STEPS)));
    if (k !== this.section && this.player.body.onGround) {
      this.section = k;
      this.g.ui.toast(`Section ${k + 1}: ${NAMES[this.cfg.order[k]]}`);
    }
  }

  hud(info) {
    const h = Math.max(0, Math.round(this.player.body.pos.y - Y0));
    info.objective = `Section ${this.section + 1} of ${SECTIONS}: ${NAMES[this.cfg.order[this.section]]}`;
    info.badges = [
      { icon: 'up', text: `${h} m up`, color: '#0284c7' },
      { icon: 'flag', text: `Summit at ${SECTIONS * STEPS} m`, color: '#7c3aed' },
    ];
    return info;
  }
}

registerMinigame('climb', CloudClimb);
