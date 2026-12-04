// Minigames: a featured island can run a little game on top of the normal
// play rules (rounds, bots, scores, special actions). A minigame plugs into
// the PlaySession through a handful of hooks:
//
//   start()            the island is ready and the player has spawned
//   update(dt)         every frame (whatever state the player is in)
//   onAction(click)    F, a click on the world, or the touch action button
//   onDeath(reason)    return true to take over what happens when you fall
//   afterDeath()       return true to skip the normal respawn
//   hud(info)          add badges, hearts, bars or change the objective text
//   dispose()          tidy up
//
// The session handles moving, coins, checkpoints and showing results.
import * as THREE from 'three';
import { Bot } from './bots.js';
import { raycast } from '../world/raycast.js';

export const ordinal = (n) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

export class Minigame {
  constructor(session, cfg = {}) {
    this.s = session;
    this.g = session.game;
    this.cfg = cfg;
    this.bots = [];
    this.time = 0;
    this.objective = { type: 'custom', text: cfg.objective || 'Play!' };
    this.actionLabel = null; // e.g. 'Bop': shows the touch button and a hint
    this.over = false;
  }

  get world() { return this.s.world; }
  get player() { return this.g.player; }
  get scene() { return this.g.renderer.scene; }

  start() {}
  update() {}
  onAction() {}
  onDeath() { return false; }
  afterDeath() { return false; }
  hud(info) { return info; }

  /** "3, 2, 1, GO!" with everyone held still until GO. */
  startCountdown(n = 3, onGo = null) {
    this.cd = { t: n + 0.7, last: null, onGo };
    this.setFrozen(true);
  }

  setFrozen(on) {
    this.player.frozen = on;
    for (const b of this.bots) b.ctrl.frozen = on;
  }

  /** Call every frame; returns true while the countdown is still running. */
  tickCountdown(dt) {
    const c = this.cd;
    if (!c) return false;
    c.t -= dt;
    const k = Math.ceil(c.t - 0.7);
    if (k !== c.last) {
      c.last = k;
      if (k > 0) {
        this.announce(String(k), { duration: 0.8 });
        this.g.sound.play('count');
      } else {
        this.announce('GO!', { color: '#4ade80', duration: 1 });
        this.g.sound.play('go');
        this.setFrozen(false);
        this.cd = null;
        c.onGo?.();
        return false;
      }
    }
    return true;
  }

  spawnBot(opts) {
    const b = new Bot(this.scene, opts);
    this.bots.push(b);
    return b;
  }

  updateBots(dt, think) {
    const now = this.g.clock();
    for (const b of this.bots) b.update(dt, this.world, now, think);
  }

  get botsAlive() {
    return this.bots.filter((b) => b.alive).length;
  }

  announce(text, opts) {
    this.g.ui.announce(text, opts);
  }

  /** Find the block under a screen point (or the screen centre). */
  pick(sx = window.innerWidth / 2, sy = window.innerHeight / 2, maxDist = 7) {
    const cam = this.g.renderer.camera;
    const ndc = new THREE.Vector2((sx / window.innerWidth) * 2 - 1, -(sy / window.innerHeight) * 2 + 1);
    const rc = this._rc || (this._rc = new THREE.Raycaster());
    rc.setFromCamera(ndc, cam);
    const o = rc.ray.origin, d = rc.ray.direction;
    // only blocks within reach of the player count
    const hit = raycast(this.world, o.x, o.y, o.z, d.x, d.y, d.z, 60);
    if (!hit) return null;
    const p = this.player.body.pos;
    const dist = Math.hypot(hit.x + 0.5 - p.x, hit.y + 0.5 - (p.y + 1), hit.z + 0.5 - p.z);
    return dist <= maxDist ? hit : null;
  }

  /** End the game. Wins go through the normal reward path. */
  finish({ won, title, subtitle = '', reward = 0, stats = null }) {
    if (this.over) return;
    this.over = true;
    const s = this.s;
    if (won) {
      s.winTitle = title || 'You win!';
      s.winSubtitle = subtitle;
      s.winStats = stats;
      s.win();
    } else {
      if (reward && s.rewardable) this.g.addCoins(reward);
      s.lose(title || 'Game over', { subtitle, reward: s.rewardable ? reward : 0, stats });
    }
  }

  dispose() {
    this.player.frozen = false;
    for (const b of this.bots) b.dispose();
    this.bots = [];
  }
}
