// Color Crash: a floor of coloured tiles. A colour is called, everyone runs
// to a tile of that colour, then every other tile drops away. Rounds get
// faster. Last one standing wins.
import { World, Builder } from '../../world/world.js';
import { B } from '../../world/blocks.js';
import { Minigame, ordinal } from '../minigame.js';
import { registerMinigame } from './index.js';
import { steerTo, botNames } from '../bots.js';

const COLORS = [
  { id: B.RED, name: 'RED', hex: '#ff5b5b' },
  { id: B.ORANGE, name: 'ORANGE', hex: '#ff9f43' },
  { id: B.YELLOW, name: 'YELLOW', hex: '#ffd43b' },
  { id: B.GREEN, name: 'GREEN', hex: '#40d47e' },
  { id: B.BLUE, name: 'BLUE', hex: '#4d9bff' },
  { id: B.PURPLE, name: 'PURPLE', hex: '#b18cff' },
];
const N = 8;          // tiles per side
const T = 3;          // blocks per tile
const X0 = 12, Z0 = 12, Y = 20;
const MAX_ROUNDS = 20;
const BOTS = 7;

function lampPost(b, x, y, z, h = 2) {
  for (let i = 0; i < h; i++) b.set(x, y + i, z, B.LOG);
  b.set(x, y + h, z, B.LAMP);
}

export function makeColorCrash() {
  const w = new World(48, 40, 48);
  const b = new Builder(w, 501);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) b.box(X0 + i * T, Y, Z0 + j * T, X0 + i * T + T - 1, Y, Z0 + j * T + T - 1, COLORS[(i + j * 2) % COLORS.length].id);
  // little floating islands around the arena for scenery (out of reach)
  for (const [x, z, y] of [[4, 4, 14], [43, 6, 12], [5, 42, 11], [42, 42, 15]]) {
    b.island(x, y, z, 3, 4);
    lampPost(b, x, y + 1, z, 2);
    b.sprinkle(x - 3, z - 3, x + 3, z + 3, 0.5);
  }
  // glowing corner beacons just outside the floor
  for (const [x, z] of [[X0 - 2, Z0 - 2], [X0 + N * T + 1, Z0 - 2], [X0 - 2, Z0 + N * T + 1], [X0 + N * T + 1, Z0 + N * T + 1]]) {
    b.box(x, Y - 6, z, x, Y + 2, z, B.WHITE);
    b.set(x, Y + 3, z, B.CRYSTAL);
  }
  return { world: w, rules: {}, theme: 'day', minigame: { type: 'colorcrash' } };
}

const rand = (a, b) => a + Math.random() * (b - a);

class ColorCrash extends Minigame {
  constructor(s, cfg) {
    super(s, cfg);
    this.objective = { type: 'custom', text: 'Stand on the right colour!' };
    this.hint = 'Esc: menu';
    this.noReset = true;
    this.round = 0;
    this.phase = 'intro';
    this.phaseT = 3.4;
    this.dur = 1;
    this.target = COLORS[0];
    this.tiles = new Array(N * N).fill(0);
    this.lastBeep = -1;
  }

  start() {
    const names = botNames(BOTS);
    const taken = new Set([this.tileIndex(3, 3)]);
    for (let k = 0; k < BOTS; k++) {
      let i, j;
      do { i = Math.floor(Math.random() * N); j = Math.floor(Math.random() * N); } while (taken.has(this.tileIndex(i, j)));
      taken.add(this.tileIndex(i, j));
      const bot = this.spawnBot({ name: names[k] });
      bot.state.skill = rand(0.62, 0.97);
      const c = this.tileCentre(i, j);
      bot.place(c.x, Y + 1, c.z, Math.random() * 6.28);
    }
    const c = this.tileCentre(3, 3);
    this.player.teleport(c.x, Y + 1, c.z, Math.PI);
    this.g.cam.yaw = 0;
    this.announce('Color Crash', { sub: 'Run to the colour that is called. Last one standing wins!', duration: 3 });
  }

  tileIndex(i, j) { return j * N + i; }
  tileCentre(i, j) { return { x: X0 + i * T + T / 2, z: Z0 + j * T + T / 2 }; }

  paint(i, j, id) {
    const x0 = X0 + i * T, z0 = Z0 + j * T;
    for (let z = z0; z < z0 + T; z++) for (let x = x0; x < x0 + T; x++) this.world.set(x, Y, z, id);
  }

  newRound() {
    this.round++;
    this.target = COLORS[Math.floor(Math.random() * COLORS.length)];
    const others = COLORS.filter((c) => c !== this.target);
    const k = Math.max(4, Math.round(11 - this.round * 0.4));
    const order = [...Array(N * N).keys()].sort(() => Math.random() - 0.5);
    const safe = new Set(order.slice(0, k));
    for (let t = 0; t < N * N; t++) {
      const c = safe.has(t) ? this.target : others[Math.floor(Math.random() * others.length)];
      this.tiles[t] = c.id;
      this.paint(t % N, Math.floor(t / N), c.id);
    }
    this.dur = this.phaseT = Math.max(1.7, 4.8 - this.round * 0.2);
    this.phase = 'show';
    this.lastBeep = -1;
    this.announce(this.target.name, { color: this.target.hex, sub: `Round ${this.round}`, duration: Math.min(2, this.dur) });
    this.g.sound.play('round');
    for (const b of this.bots) {
      b.state.goal = null;
      b.state.react = rand(0.2, 0.8) * (1.5 - b.state.skill);
    }
  }

  drop() {
    const g = this.g;
    for (let t = 0; t < N * N; t++) {
      if (this.tiles[t] === this.target.id) continue;
      const i = t % N, j = Math.floor(t / N);
      this.paint(i, j, B.AIR);
      if (Math.random() < 0.35) {
        const c = this.tileCentre(i, j);
        g.particles.emit(c.x, Y + 0.5, c.z, 3, { colors: [0xffffff, 0xdbeafe], speed: 1.2, up: 0.5, life: 0.6, size: 0.25, gravity: 6 });
      }
    }
    this.phase = 'gone';
    this.phaseT = 2.3;
    g.sound.play('whoosh', 1.2);
  }

  think(b, dt) {
    const st = b.state;
    if (this.phase !== 'show') {
      b.input.stop();
      b.input.jump = false;
      return;
    }
    if (st.react > 0) {
      st.react -= dt;
      b.input.stop();
      return;
    }
    if (!st.goal) {
      // good bots find the nearest safe tile; tired ones sometimes misjudge
      const right = Math.random() < st.skill - this.round * 0.012;
      let best = null, bestD = Infinity;
      for (let t = 0; t < N * N; t++) {
        const ok = this.tiles[t] === this.target.id;
        if (right !== ok) continue;
        const c = this.tileCentre(t % N, Math.floor(t / N));
        const d = Math.hypot(c.x - b.pos.x, c.z - b.pos.z) + (right ? 0 : Math.random() * 6);
        if (d < bestD) { bestD = d; best = c; }
      }
      st.goal = best ? { x: best.x + rand(-0.6, 0.6), z: best.z + rand(-0.6, 0.6) } : { x: b.pos.x, z: b.pos.z };
    }
    steerTo(b, this.world, st.goal.x, st.goal.z, { safe: true, stopAt: 0.25 });
  }

  update(dt) {
    const g = this.g;
    this.updateBots(dt, (b, d) => this.think(b, d));
    if (this.over) return;
    this.phaseT -= dt;
    if (this.phase === 'intro' && this.phaseT <= 0) this.newRound();
    else if (this.phase === 'show') {
      const sec = Math.ceil(this.phaseT);
      if (sec <= 3 && sec > 0 && sec !== this.lastBeep) {
        this.lastBeep = sec;
        g.sound.play('count');
      }
      if (this.phaseT <= 0) this.drop();
    } else if (this.phase === 'gone' && this.phaseT <= 0) {
      if (this.round >= MAX_ROUNDS && this.s.state === 'playing') {
        this.finish({ won: true, title: 'Colour champion!', subtitle: `You survived all ${MAX_ROUNDS} rounds`, stats: [['Rounds', this.round]] });
        return;
      }
      this.newRound();
    }

    for (const b of this.bots) {
      if (b.alive && b.pos.y < Y - 6) {
        b.eliminate(g.particles, g.sound);
        g.ui.toast(`${b.name} is out!`);
      }
    }
    if (this.s.state !== 'playing') return;
    if (this.player.body.pos.y < Y - 5) {
      const place = this.botsAlive + 1;
      const reward = place === 2 ? 12 : place === 3 ? 6 : 0;
      this.finish({ won: false, title: 'You fell!', subtitle: `You placed ${ordinal(place)} of ${BOTS + 1}`, reward, stats: [['Rounds survived', Math.max(0, this.round - 1)]] });
    } else if (this.round > 0 && this.botsAlive === 0 && this.phase === 'gone') {
      this.finish({ won: true, title: 'Last one standing!', subtitle: `You beat ${BOTS} bots`, stats: [['Rounds', this.round]] });
    }
  }

  onDeath() {
    return true; // falling is handled above
  }

  hud(info) {
    const alive = this.botsAlive + (this.s.state === 'playing' ? 1 : 0);
    info.objective = this.phase === 'show' ? `Get to ${this.target.name}!` : this.phase === 'gone' ? 'Hold on...' : 'Get ready...';
    info.timer = this.phase === 'show' ? this.phaseT : null;
    info.elapsed = null;
    info.badges = [
      { icon: 'users', text: `${alive} left`, color: '#3b82f6' },
      { icon: 'flag', text: `Round ${Math.max(1, this.round)}`, color: '#8b5cf6' },
    ];
    if (this.phase === 'show') info.bar = { label: this.target.name, value: this.phaseT / this.dur, color: this.target.hex };
    return info;
  }
}

registerMinigame('colorcrash', ColorCrash);
