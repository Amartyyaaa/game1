// Dash Derby: a foot race against five bots along a winding sky track with
// hurdles, gaps, boost strips, ice, conveyors and stairs. Fall off and you
// restart at the last checkpoint. Finish first to win.
import { World, Builder } from '../../world/world.js';
import { B } from '../../world/blocks.js';
import { Minigame, ordinal } from '../minigame.js';
import { registerMinigame } from './index.js';
import { steerTo, botNames } from '../bots.js';

const Y = 16;            // track floor
const HALF = 2;          // track is 5 wide
const PATH = [[6, 86], [86, 86], [86, 58], [10, 58], [10, 30], [86, 30]];
const BOTS = 5;

/** Every 1-block step along the centre line: { x, z, d (distance), seg, dir } */
function sample() {
  const pts = [];
  let d = 0;
  for (let s = 0; s < PATH.length - 1; s++) {
    const [ax, az] = PATH[s], [bx, bz] = PATH[s + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / len, dz = (bz - az) / len;
    for (let t = 0; t < len; t++) pts.push({ x: ax + dx * t + 0.5, z: az + dz * t + 0.5, d: d + t, seg: s, dx, dz });
    d += len;
  }
  const [lx, lz] = PATH[PATH.length - 1];
  pts.push({ x: lx + 0.5, z: lz + 0.5, d, seg: PATH.length - 2, dx: pts[pts.length - 1].dx, dz: pts[pts.length - 1].dz });
  return pts;
}
const PTS = sample();
const TOTAL = PTS[PTS.length - 1].d;

export function makeDashDerby() {
  const w = new World(96, 34, 96);
  const b = new Builder(w, 5150);
  const across = (p, fn) => {
    for (let o = -HALF; o <= HALF; o++) fn(Math.floor(p.x - p.dz * o), Math.floor(p.z + p.dx * o), o);
  };
  // the track and a rocky underside, then rails wherever there is no track
  for (const p of PTS) across(p, (x, z) => { w.set(x, Y, z, (Math.floor(p.d / 4) % 2) ? B.WHITE : B.STONE); if (!w.get(x, Y - 1, z)) w.set(x, Y - 1, z, B.STONE); });
  for (let s = 1; s < PATH.length - 1; s++) {
    const [cx, cz] = PATH[s];
    for (let z = cz - HALF; z <= cz + HALF; z++) for (let x = cx - HALF; x <= cx + HALF; x++) w.set(x, Y, z, B.STONE);
  }
  for (const p of PTS) {
    for (const o of [-HALF - 1, HALF + 1]) {
      const x = Math.floor(p.x - p.dz * o), z = Math.floor(p.z + p.dx * o);
      if (!w.get(x, Y, z)) { w.set(x, Y, z, B.STONE); w.set(x, Y + 1, z, [B.RED, B.WHITE][Math.floor(p.d / 3) % 2]); }
    }
  }
  // fill the corners
  for (let s = 1; s < PATH.length - 1; s++) {
    const [cx, cz] = PATH[s];
    for (let z = cz - HALF; z <= cz + HALF; z++) for (let x = cx - HALF; x <= cx + HALF; x++) { w.set(x, Y, z, B.STONE); w.set(x, Y + 1, z, B.AIR); }
    w.set(cx, Y, cz, B.CHECKPOINT);
  }
  // obstacles, by distance along the track
  const at = (d) => PTS[Math.min(PTS.length - 1, Math.max(0, Math.round(d)))];
  const strip = (d0, len, fn) => { for (let k = 0; k < len; k++) across(at(d0 + k), (x, z, o) => fn(x, z, o, k)); };
  const hurdle = (d) => strip(d, 1, (x, z) => w.set(x, Y + 1, z, B.ORANGE));
  const gap = (d) => strip(d, 2, (x, z) => { w.set(x, Y, z, B.AIR); w.set(x, Y - 1, z, B.AIR); });
  const boost = (d) => strip(d, 3, (x, z, o) => { if (Math.abs(o) <= 1) w.set(x, Y, z, B.BOOST); });
  const ice = (d) => strip(d, 7, (x, z) => w.set(x, Y, z, B.ICE));
  const crumble = (d) => strip(d, 6, (x, z) => { w.set(x, Y, z, B.CRUMBLE); w.set(x, Y - 1, z, B.AIR); });
  const stairs = (d) => strip(d, 9, (x, z, o, k) => { const h = k < 3 ? k + 1 : k < 6 ? 3 : 9 - k; for (let y = 1; y <= h; y++) w.set(x, Y + y, z, y === h ? B.PLANKS : B.STONE); });
  const conveyor = (d, side) => strip(d, 6, (x, z, o) => {
    const p = at(d);
    const vx = -p.dz * side, vz = p.dx * side;
    w.set(x, Y, z, Math.abs(vx) > Math.abs(vz) ? (vx > 0 ? B.CONV_E : B.CONV_W) : (vz > 0 ? B.CONV_S : B.CONV_N));
  });
  hurdle(22); boost(30); gap(42); ice(50); hurdle(64); stairs(70);
  conveyor(92, 1);
  crumble(122); hurdle(136); gap(146); boost(156); hurdle(170); hurdle(174); stairs(180);
  ice(210); conveyor(222, -1);
  gap(240); boost(248); hurdle(258); conveyor(266, 1); gap(276);
  // start and finish lines
  strip(10, 1, (x, z) => w.set(x, Y, z, B.WHITE));
  strip(TOTAL - 3, 2, (x, z) => w.set(x, Y, z, B.FINISH));
  for (const d of [10, TOTAL - 2.5]) {
    for (const o of [-HALF - 1, HALF + 1]) {
      const p = at(d);
      const x = Math.floor(p.x - p.dz * o), z = Math.floor(p.z + p.dx * o);
      for (let y = Y + 1; y <= Y + 5; y++) w.set(x, y, z, B.BLACK);
      w.set(x, Y + 6, z, B.LAMP);
    }
    strip(d, 1, (x, z) => w.set(x, Y + 6, z, d === 10 ? B.GREEN : B.YELLOW));
  }
  // scenery islands inside the loops
  for (const [x, z, r] of [[46, 72, 7], [46, 44, 7], [30, 12, 5], [70, 12, 5]]) {
    b.island(x, Y - 4, z, r, r);
    b.tree(x, Y - 3, z, 4);
    b.sprinkle(x - r, z - r, x + r, z + r, 0.35);
  }
  return { world: w, rules: {}, theme: 'day', minigame: { type: 'derby' } };
}

const rand = (a, b) => a + Math.random() * (b - a);

/** How far along the track a position is (searching near the last known point). */
function progressOf(x, z, hint) {
  let best = hint, bd = Infinity;
  for (let i = Math.max(0, hint - 6); i < Math.min(PTS.length, hint + 24); i++) {
    const d = (PTS[i].x - x) ** 2 + (PTS[i].z - z) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return bd < 36 ? best : hint;
}

class DashDerby extends Minigame {
  constructor(s, cfg) {
    super(s, cfg);
    this.objective = { type: 'custom', text: 'Win the race!' };
    this.hint = 'R: back to checkpoint · Esc: menu';
    this.clock = 0;
    this.idx = 0;
    this.done = [];
  }

  start() {
    const names = botNames(BOTS);
    // starting grid: [distance along the track, lane]; you start in the middle
    const grid = [[6, -1.5], [6, 1.5], [2, -1.5], [2, 1.5], [0, 0]];
    for (let k = 0; k < BOTS; k++) {
      const bot = this.spawnBot({ name: names[k] });
      const p = PTS[grid[k][0]];
      Object.assign(bot.state, { idx: 0, speed: rand(0.9, 0.98), lane: rand(-1, 1), finished: false });
      bot.place(p.x - p.dz * grid[k][1], Y + 1, p.z + p.dx * grid[k][1], Math.atan2(p.dx, p.dz));
    }
    const p = PTS[4];
    this.player.teleport(p.x, Y + 1, p.z, Math.atan2(p.dx, p.dz));
    this.g.cam.yaw = Math.atan2(p.dx, p.dz) + Math.PI;
    this.g.cam.pitch = -0.3;
    this.g.cam.snapTo(this.player.body.pos);
    this.s.checkpoint = { x: p.x, y: Y + 1, z: p.z, yaw: Math.atan2(p.dx, p.dz) };
    this.announce('Dash Derby', { sub: 'Race to the finish! Jump the hurdles and the gaps.', duration: 2.6 });
    this.startCountdown(3);
  }

  think(b, dt) {
    const st = b.state;
    if (st.finished) {
      b.input.stop();
      b.emote = 'cheer';
      return;
    }
    st.idx = progressOf(b.pos.x, b.pos.z, st.idx);
    // keep it close: bots far ahead ease off, bots far behind push on
    const lead = PTS[st.idx].d - PTS[this.idx].d;
    const speed = Math.min(1, st.speed + (lead < -20 ? 0.08 : 0) - (lead > 25 ? 0.12 : 0));
    const t = PTS[Math.min(PTS.length - 1, st.idx + 4)];
    steerTo(b, this.world, t.x - t.dz * st.lane, t.z + t.dx * st.lane, { safe: true, jumpGaps: true, speed, stopAt: 0.1 });
    if (b.pos.y < Y - 6) {
      // fell: back onto the track a little way behind
      const p = PTS[Math.max(0, st.idx - 4)];
      b.place(p.x, Y + 1, p.z, Math.atan2(p.dx, p.dz));
    }
    if (PTS[st.idx].d >= TOTAL - 3) {
      st.finished = true;
      this.done.push(b.name);
    }
  }

  update(dt) {
    const counting = this.tickCountdown(dt);
    this.updateBots(dt, counting ? null : (b, d) => this.think(b, d));
    if (this.over || counting || this.s.state !== 'playing') return;
    this.clock += dt;
    const p = this.player.body.pos;
    this.idx = progressOf(p.x, p.z, this.idx);
    if (PTS[this.idx].d >= TOTAL - 3 && p.y > Y - 1) {
      const place = this.done.length + 1;
      if (place === 1) this.finish({ won: true, title: 'You won the race!', subtitle: `First place in ${this.clock.toFixed(1)} seconds`, stats: [['Place', '1st']] });
      else this.finish({ won: false, title: `You finished ${ordinal(place)}!`, subtitle: `${this.done[0]} won this time. Try again?`, reward: place === 2 ? 12 : place === 3 ? 6 : 2, stats: [['Time', `${this.clock.toFixed(1)}s`]] });
    }
  }

  place() {
    const mine = PTS[this.idx].d;
    let ahead = this.done.length;
    for (const b of this.bots) if (!b.state.finished && PTS[b.state.idx].d > mine) ahead++;
    return ahead + 1;
  }

  hud(info) {
    info.objective = this.cd ? 'Get ready...' : 'Race to the finish!';
    info.timer = null;
    info.elapsed = this.cd ? null : this.clock;
    info.badges = [
      { icon: 'trophy', text: `${ordinal(this.place())} of ${BOTS + 1}`, color: this.place() === 1 ? '#ca8a04' : '#2563eb' },
      { icon: 'flag', text: `${Math.min(100, Math.round((PTS[this.idx].d / TOTAL) * 100))}%`, color: '#16a34a' },
    ];
    return info;
  }
}

registerMinigame('derby', DashDerby);
