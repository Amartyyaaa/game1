// Bop Brawl: a round arena floating in the sky. Press F (or click, or the
// Bop button) to bop whoever is in front of you and knock them flying. The
// edge of the arena crumbles away bit by bit. Grab the glowing power orb for
// super bops. Last one on the platform wins.
import * as THREE from 'three';
import { World, Builder } from '../../world/world.js';
import { B } from '../../world/blocks.js';
import { Minigame, ordinal } from '../minigame.js';
import { registerMinigame } from './index.js';
import { steerTo, botNames } from '../bots.js';

const C = 24;
const Y = 16;
const R0 = 11;
const RINGS = [B.WHITE, B.CYAN, B.BLUE, B.PURPLE, B.PINK, B.ORANGE];
const SHRINK_EVERY = 16;
const OUT_Y = Y - 6;
const BOTS = 5;
const RANGE = 2.4;      // your reach
const BOT_RANGE = 2.0;  // bots reach a little less far

export function makeBopBrawl() {
  const w = new World(48, 36, 48);
  const b = new Builder(w, 909);
  for (let z = 0; z < 48; z++)
    for (let x = 0; x < 48; x++) {
      const d = Math.hypot(x + 0.5 - C, z + 0.5 - C);
      if (d > R0) continue;
      const ring = Math.min(RINGS.length - 1, Math.floor((R0 - d) / 2));
      w.set(x, Y, z, d < 2.2 ? B.YELLOW : RINGS[RINGS.length - 1 - ring]);
      // a thin rock underside so it reads as a floating disc
      if (d < R0 - 1) w.set(x, Y - 1, z, B.STONE);
      if (d < R0 - 4) w.set(x, Y - 2, z, B.STONE);
      if (d < R0 - 7) w.set(x, Y - 3, z, B.STONE);
    }
  for (const [x, z, y] of [[5, 6, 10], [42, 8, 12], [6, 41, 13], [41, 40, 9]]) {
    b.island(x, y, z, 3, 4);
    b.sprinkle(x - 3, z - 3, x + 3, z + 3, 0.5);
    b.set(x, y + 1, z, B.LOG);
    b.set(x, y + 2, z, B.LAMP);
  }
  return { world: w, rules: {}, theme: 'day', minigame: { type: 'bop' } };
}

const rand = (a, b) => a + Math.random() * (b - a);

function orbMesh() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.38, 1), new THREE.MeshStandardMaterial({ color: 0xff3d7f, emissive: 0xff2266, emissiveIntensity: 2.2, roughness: 0.2 }));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 8, 32), new THREE.MeshBasicMaterial({ color: 0xffe066 }));
  ring.rotation.x = Math.PI / 2;
  g.add(core, ring);
  g.userData.ring = ring;
  return g;
}

class BopBrawl extends Minigame {
  constructor(s, cfg) {
    super(s, cfg);
    this.objective = { type: 'custom', text: 'Bop everyone off the arena!' };
    this.actionLabel = 'Bop';
    this.hint = 'Esc: menu';
    this.noReset = true;
    this.radius = R0;
    this.shrinkT = SHRINK_EVERY;
    this.warn = 0;
    this.cool = 0;
    this.power = 0;
    this.clock = 0;
    this.orb = null;
    this.orbT = 9;
    this.knocks = 0;
  }

  start() {
    const names = botNames(BOTS);
    for (let k = 0; k < BOTS; k++) {
      const a = ((k + 1) / (BOTS + 1)) * Math.PI * 2;
      const bot = this.spawnBot({ name: names[k] });
      Object.assign(bot.state, { skill: rand(0.5, 0.95), cool: rand(0.3, 1), power: 0, wander: Math.random() * 6 });
      bot.place(C + Math.cos(a) * 6, Y + 1, C + Math.sin(a) * 6, a + Math.PI);
    }
    this.player.teleport(C + 2.5, Y + 1, C + 0.5, -Math.PI / 2);
    this.g.cam.yaw = Math.PI / 2;
    this.announce('Bop Brawl', { sub: 'Press F, click or tap Bop to knock others off. Last one standing wins!', duration: 2.8 });
    this.startCountdown(3);
  }

  /** Everyone still in the fight: [{ ctrl, avatar, isPlayer, bot }] */
  fighters() {
    const out = [];
    if (this.s.state === 'playing') out.push({ ctrl: this.player, avatar: this.g.avatar, isPlayer: true });
    for (const b of this.bots) if (b.alive) out.push({ ctrl: b.ctrl, avatar: b.avatar, bot: b });
    return out;
  }

  /** `who` bops whoever is in front of them. Returns true if anyone got hit. */
  bop(who, powered) {
    const range = who.isPlayer ? RANGE : BOT_RANGE;
    const p = who.ctrl.body.pos;
    const f = who.ctrl.facing;
    const fx = Math.sin(f), fz = Math.cos(f);
    who.avatar.swing(0.3);
    let hit = false;
    for (const o of this.fighters()) {
      if (o.ctrl === who.ctrl) continue;
      const q = o.ctrl.body.pos;
      const dx = q.x - p.x, dz = q.z - p.z, dy = q.y - p.y;
      const d = Math.hypot(dx, dz);
      if (d > range || Math.abs(dy) > 1.6 || d < 0.01) continue;
      if ((dx * fx + dz * fz) / d < 0.25) continue;
      const k = powered ? 2 : 1;
      o.ctrl.impulse((dx / d) * 7.5 * k, 4.5 + (powered ? 2.5 : 0), (dz / d) * 7.5 * k, 0.45);
      o.avatar.landed(10);
      hit = true;
      this.g.particles.emit(q.x, q.y + 1.1, q.z, powered ? 18 : 9, { colors: powered ? [0xff3d7f, 0xffe066, 0xffffff] : [0xffffff, 0xffe066], speed: 4, up: 2, life: 0.4, size: 0.12, gravity: 4 });
      if (o.isPlayer) this.g.cam.shake = 0.35;
      if (who.isPlayer) this.knocks++;
    }
    const near = Math.hypot(p.x - this.player.body.pos.x, p.z - this.player.body.pos.z) < 14;
    if (hit || who.isPlayer) this.g.sound.play(hit ? 'bop' : 'whoosh', hit ? (near ? 1 : 0.4) : 0.4);
    return hit;
  }

  onAction() {
    if (this.cd || this.over || this.cool > 0) return;
    this.cool = 0.5;
    this.bop({ ctrl: this.player, avatar: this.g.avatar, isPlayer: true }, this.power > 0);
  }

  think(b, dt) {
    const st = b.state;
    const p = b.pos;
    st.cool -= dt;
    st.power -= dt;
    const fromC = Math.hypot(p.x - C, p.z - C);
    // too close to the crumbling edge: head back in
    if (fromC > this.radius - 1.6 - st.skill) {
      steerTo(b, this.world, C + rand(-1, 1), C + rand(-1, 1), { safe: false });
      return;
    }
    if (this.orb && Math.hypot(this.orb.position.x - p.x, this.orb.position.z - p.z) < 6 && st.skill > 0.6) {
      steerTo(b, this.world, this.orb.position.x, this.orb.position.z, { safe: true });
      return;
    }
    // chase someone (each bot has its own grudge for a while) and bop when close
    st.pickT = (st.pickT || 0) - dt;
    let target = st.target && (st.target.isPlayer ? this.s.state === 'playing' : st.target.bot.alive) ? st.target : null;
    if (!target || st.pickT <= 0) {
      let best = Infinity;
      for (const o of this.fighters()) {
        if (o.bot === b) continue;
        const q = o.ctrl.body.pos;
        const d = Math.hypot(q.x - p.x, q.z - p.z) + Math.random() * 4;
        if (d < best) { best = d; target = o; }
      }
      st.target = target;
      st.pickT = rand(2, 4);
    }
    if (!target) { b.input.stop(); return; }
    const q = target.ctrl.body.pos;
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    st.wander += dt;
    const side = Math.sin(st.wander * 1.3) * 1.2;
    const tx = q.x + (-(q.z - p.z) / (d || 1)) * side * 0.4, tz = q.z + ((q.x - p.x) / (d || 1)) * side * 0.4;
    steerTo(b, this.world, tx, tz, { safe: true, stopAt: 0.9 });
    // wind up first (the arm goes back), so a quick player can dodge
    if (st.windup > 0) {
      st.windup -= dt;
      if (st.windup <= 0) {
        b.ctrl.facing = Math.atan2(q.x - p.x, q.z - p.z);
        this.bop({ ctrl: b.ctrl, avatar: b.avatar, bot: b }, st.power > 0);
        st.cool = rand(0.9, 1.8) / st.skill;
      }
    } else if (d < BOT_RANGE - 0.2 && st.cool <= 0) {
      st.windup = 0.28;
      b.avatar.swing(0.6);
    }
  }

  shrink() {
    const g = this.g;
    const r = this.radius;
    for (let z = 0; z < 48; z++)
      for (let x = 0; x < 48; x++) {
        const d = Math.hypot(x + 0.5 - C, z + 0.5 - C);
        if (d > r - 2 && d <= r + 0.5) {
          for (let y = Y - 3; y <= Y; y++) this.world.set(x, y, z, B.AIR);
          if (Math.random() < 0.25) g.particles.emit(x + 0.5, Y + 0.3, z + 0.5, 2, { colors: [0xffffff, 0xcbd5e1], speed: 1, up: 0.3, life: 0.9, size: 0.3, gravity: 12 });
        }
      }
    this.radius -= 2;
    g.sound.play('crumble');
    g.cam.shake = 0.25;
    this.announce('The edge crumbles!', { color: '#ffb4b4', duration: 1.4 });
  }

  markEdge(on) {
    const r = this.radius;
    for (let z = 0; z < 48; z++)
      for (let x = 0; x < 48; x++) {
        const d = Math.hypot(x + 0.5 - C, z + 0.5 - C);
        if (d > r - 2 && d <= r + 0.5 && this.world.get(x, Y, z)) this.world.set(x, Y, z, on ? B.RED : B.CRUMBLE);
      }
  }

  update(dt) {
    const g = this.g;
    const counting = this.tickCountdown(dt);
    this.updateBots(dt, counting ? null : (b, d) => this.think(b, d));
    if (this.orb) {
      this.orb.rotation.y += dt * 2;
      this.orb.position.y = Y + 1.6 + Math.sin(this.clock * 3) * 0.15;
      this.orb.userData.ring.rotation.z += dt * 3;
    }
    if (this.over || counting) return;
    this.clock += dt;
    this.cool -= dt;
    this.power -= dt;

    // the edge warns (flashing) and then crumbles
    if (this.radius > 4) {
      this.shrinkT -= dt;
      if (this.shrinkT < 3) {
        const on = Math.floor(this.shrinkT * 4) % 2 === 0;
        if (on !== this.warnOn) { this.warnOn = on; this.markEdge(on); }
      }
      if (this.shrinkT <= 0) {
        this.shrink();
        this.shrinkT = SHRINK_EVERY;
        this.warnOn = null;
      }
    }

    // the power orb
    this.orbT -= dt;
    if (!this.orb && this.orbT <= 0) {
      this.orb = orbMesh();
      const a = Math.random() * Math.PI * 2, r = Math.random() * Math.max(1, this.radius - 4);
      this.orb.position.set(C + Math.cos(a) * r, Y + 1.6, C + Math.sin(a) * r);
      this.scene.add(this.orb);
      g.sound.play('ring');
    }
    if (this.orb) {
      for (const o of this.fighters()) {
        const q = o.ctrl.body.pos;
        if (Math.hypot(q.x - this.orb.position.x, q.z - this.orb.position.z) < 1 && Math.abs(q.y + 1 - this.orb.position.y) < 1.6) {
          if (o.isPlayer) {
            this.power = 8;
            this.announce('POWER BOP!', { color: '#ff6b9a', sub: 'Your bops hit twice as hard for 8 seconds', duration: 1.8 });
          } else o.bot.state.power = 8;
          g.sound.play('buy');
          g.particles.emit(this.orb.position.x, this.orb.position.y, this.orb.position.z, 24, { colors: [0xff3d7f, 0xffe066, 0xffffff], speed: 4, up: 2, life: 0.7, size: 0.14 });
          this.removeOrb();
          this.orbT = rand(12, 18);
          break;
        }
      }
    }
    // glow on powered fighters
    if (this.power > 0 && Math.random() < 0.5) {
      const p = this.player.body.pos;
      g.particles.emit(p.x, p.y + 1, p.z, 1, { colors: [0xff3d7f, 0xffe066], speed: 0.6, up: 1, life: 0.4, size: 0.1, gravity: -1 });
    }

    for (const b of this.bots) {
      if (b.alive && b.pos.y < OUT_Y) {
        b.eliminate(g.particles, g.sound);
        g.ui.toast(`${b.name} got bopped off!`);
      }
    }
    if (this.s.state !== 'playing') return;
    const alive = this.botsAlive;
    if (this.player.body.pos.y < OUT_Y) {
      const place = alive + 1;
      this.finish({ won: false, title: 'Bopped off!', subtitle: `You placed ${ordinal(place)} of ${BOTS + 1}`, reward: place === 2 ? 12 : place === 3 ? 6 : 0, stats: [['Knock-backs', this.knocks]] });
    } else if (alive === 0) {
      this.finish({ won: true, title: 'Bop champion!', subtitle: 'Last one on the arena', stats: [['Knock-backs', this.knocks]] });
    }
  }

  removeOrb() {
    if (!this.orb) return;
    this.orb.removeFromParent();
    this.orb.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    this.orb = null;
  }

  onDeath() {
    return true;
  }

  hud(info) {
    info.objective = this.cd ? 'Get ready...' : this.power > 0 ? 'POWER BOP!' : 'Bop everyone off!';
    info.timer = null;
    info.elapsed = null;
    info.badges = [{ icon: 'users', text: `${this.botsAlive + (this.s.state === 'playing' ? 1 : 0)} left`, color: '#3b82f6' }];
    if (this.power > 0) info.badges.push({ icon: 'zap', text: `Power ${Math.ceil(this.power)}s`, color: '#e11d48' });
    else if (this.radius > 4 && !this.cd) info.badges.push({ icon: 'timer', text: `Edge falls in ${Math.ceil(this.shrinkT)}s`, color: '#f97316' });
    return info;
  }

  dispose() {
    this.removeOrb();
    super.dispose();
  }
}

registerMinigame('bop', BopBrawl);
