// A PlaySession runs one island while you play it: smart-block behaviours,
// checkpoints, coins, rule cards (rising lava, countdown...), dying and
// winning. The hub is a PlaySession too, with portals instead of a goal.
import * as THREE from 'three';
import { B, BLOCKS, blinkPhase, blinkWarn } from '../world/blocks.js';
import { blockUniforms, blockMaterials } from '../world/blockMaterial.js';
import { makeTextSprite, disposeSprite } from '../engine/sprites.js';
import { WorldMesh } from '../world/mesher.js';
import { WorldEntities, cellKey, makePortal, inPortal, tickPortals } from './entities.js';
import { rulesToMods, objectiveFor, LAVA_SPEEDS, RULE_BY_ID } from './rules.js';
import { Avatar } from '../player/avatar.js';
import { createMinigame } from './games/index.js';

const BLOCK_HEX = (id) => BLOCKS[id]?.color ?? 0xffffff;

function lavaPlane() {
  const g = new THREE.PlaneGeometry(600, 600, 1, 1);
  g.rotateX(-Math.PI / 2);
  const n = g.attributes.position.count;
  const color = new Float32Array(n * 3);
  const c = new THREE.Color(0xff5a1f);
  const data = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    color.set([c.r, c.g, c.b], i * 3);
    data.set([12, 1], i * 2);
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setAttribute('aData', new THREE.BufferAttribute(data, 2));
  return g;
}

const TIPS = [
  'Walk into a portal to jump into a game!',
  'Press G (or the Games button) to see every game.',
  'Party games are on the east side. Obbies are to the north.',
  'Every island is built from smart blocks and rule cards.',
  'Make your own game at the green portal. No coding needed!',
  'Coins buy hats, faces and capes at the Wardrobe.',
  'Drag the mouse to look around. Scroll to zoom.',
  'Press T to chat, and 1 to 4 for emotes.',
  'Stuck? Press R to go back to your last checkpoint.',
];

export class PlaySession {
  /**
   * opts: { world (a private copy), rules, mode: 'play'|'test'|'hub', key, name,
   *         theme, hub, rewardable, startAt }
   */
  constructor(game, opts) {
    this.game = game;
    this.opts = opts;
    this.mode = opts.mode;
    this.rules = opts.rules || {};
    this.world = opts.world;
    this.key = opts.key;
    const scene = game.renderer.scene;
    this.mesh = new WorldMesh(this.world, scene);
    this.entities = new WorldEntities(scene, this.world);
    this.counts = { coins: this.world.count(B.COIN), finish: this.world.count(B.FINISH) };
    this.mg = opts.minigame ? createMinigame(opts.minigame, this) : null;
    this.objective = this.mode === 'hub' ? { type: 'hub', text: '' } : this.mg ? this.mg.objective : objectiveFor(this.rules, this.counts);
    this.crumbles = new Map();
    this.time = 0;
    this.runTime = 0;
    this.deaths = 0;
    this.coinsThisRun = 0;
    this.state = 'playing';
    this.checkpoint = null;
    this.cpKey = null;
    this.portalCooldown = 1.2;
    this.lastTick = -1;

    // spawn point
    const spawns = this.world.findAll(B.SPAWN);
    if (opts.hub) {
      // spread players out a little so they don't all appear on one block
      this.spawn = { ...opts.hub.spawn };
      this.spawn.x += (Math.random() - 0.5) * 3;
      this.spawn.z += (Math.random() - 0.5) * 1.5;
    }
    else if (spawns.length) {
      const [x, y, z] = spawns[0];
      this.spawn = { x: x + 0.5, y: y + 1, z: z + 0.5, yaw: null };
    } else this.spawn = this.fallbackSpawn();
    if (this.spawn.yaw == null) this.spawn.yaw = this.faceGoal(this.spawn);
    if (opts.startAt) this.checkpoint = { ...opts.startAt };

    const w = this.world;
    game.renderer.setCenter(w.sx / 2, Math.min(w.sy / 2, 24), w.sz / 2, 46);
    game.renderer.setTheme(opts.theme || (this.rules.night ? 'night' : 'day'));
    if (this.rules.night) {
      this.light = new THREE.PointLight(0xffd9a0, 4.5, 14, 1.6);
      this.light.position.set(0, 1.8, 0);
      game.avatar.root.add(this.light);
    }
    game.player.setMods(rulesToMods(this.rules));
    game.avatar.root.scale.setScalar(this.rules.tiny ? 0.5 : 1);
    game.player.fly = false;
    game.player.noclip = false;

    if (this.rules.lava) {
      const ext = w.verticalExtent();
      const startY = Math.min(this.spawn.y - 5, ext.lo + 1);
      this.lava = { y: startY, startY, speed: LAVA_SPEEDS[this.rules.lava] || 0.6, delay: 4 };
      this.lavaMesh = new THREE.Mesh(lavaPlane(), blockMaterials.solid);
      this.lavaMesh.position.set(w.sx / 2, startY, w.sz / 2);
      this.lavaMesh.receiveShadow = true;
      scene.add(this.lavaMesh);
    }

    this.portals = [];
    if (opts.hub) {
      for (const p of opts.hub.portals) {
        const g = makePortal(p, BLOCK_HEX(p.color));
        scene.add(g);
        this.portals.push({ ...p, group: g });
      }
      // big signs over each group of portals
      this.signs = [];
      for (const sg of opts.hub.signs || []) {
        const sprite = makeTextSprite(sg.text, sg.small ? { height: 0.6, px: 56, weight: 700, bg: 'rgba(236,72,153,0.85)' } : { height: 1.3, px: 72, weight: 700, bg: 'rgba(16,20,38,0.7)' });
        sprite.position.set(sg.x, sg.y, sg.z);
        scene.add(sprite);
        this.signs.push(sprite);
      }
      const n = opts.hub.npc;
      this.npc = new Avatar({ skin: '#ffe066', shirt: '#22c55e', pants: '#14532d', hairColor: '#f2f2f2', face: 'grin', hair: 'none', hat: 'propeller', back: 'backpack' });
      this.npc.setName('Pip the Guide');
      this.npc.root.position.set(n.x, n.y, n.z);
      this.npc.root.rotation.y = n.yaw;
      scene.add(this.npc.root);
      this.tipIndex = 0;
      this.tipTimer = 2;
    }

    this.respawn(true);
    this.mg?.start();
  }

  /** Which way to face at the start: towards the finish, or the middle of the island. */
  faceGoal(from) {
    const w = this.world;
    const fin = w.findAll(B.FINISH);
    let tx = w.sx / 2, tz = w.sz / 2;
    if (fin.length) {
      tx = fin.reduce((a, f) => a + f[0], 0) / fin.length + 0.5;
      tz = fin.reduce((a, f) => a + f[2], 0) / fin.length + 0.5;
    }
    const dx = tx - from.x, dz = tz - from.z;
    return Math.hypot(dx, dz) > 1 ? Math.atan2(dx, dz) : 0;
  }

  fallbackSpawn() {
    const w = this.world;
    const cx = Math.floor(w.sx / 2), cz = Math.floor(w.sz / 2);
    for (let y = w.sy - 1; y >= 0; y--) if (w.get(cx, y, cz)) return { x: cx + 0.5, y: y + 1, z: cz + 0.5 };
    return { x: cx + 0.5, y: Math.floor(w.sy / 2), z: cz + 0.5 };
  }

  get rewardable() {
    return !!this.opts.rewardable;
  }

  respawn(first = false) {
    const p = this.checkpoint || this.spawn;
    const g = this.game;
    g.player.teleport(p.x, p.y, p.z, p.yaw ?? null);
    g.avatar.root.visible = true;
    if (first) {
      if (p.yaw != null) g.cam.yaw = p.yaw + Math.PI;
      g.cam.snapTo(g.player.body.pos);
    }
    this.state = 'playing';
  }

  restartRun() {
    // minigames change their island as they go: start them again from scratch
    if (this.mg) {
      this.game.replayCurrent();
      return;
    }
    for (const c of this.crumbles.values()) if (c.state === 'gone') this.world.set(c.x, c.y, c.z, B.CRUMBLE);
    this.crumbles.clear();
    this.entities.resetCoins();
    this.coinsThisRun = 0;
    this.checkpoint = this.opts.startAt ? { ...this.opts.startAt } : null;
    this.cpKey = null;
    this.entities.setActiveFlag(null);
    this.runTime = 0;
    this.deaths = 0;
    this.lastTick = -1;
    if (this.lava) this.lava.y = this.lava.startY;
    this.game.ui.hideResult();
    this.respawn(true);
  }

  // ------------------------------------------------------------ the loop
  update(dt) {
    const g = this.game;
    this.time += dt;
    const now = g.clock();
    blockUniforms.uTime.value = now % 1000;
    blockUniforms.uBlinkPhase.value = blinkPhase(now);
    blockUniforms.uBlinkWarn.value = blinkWarn(now);
    tickPortals(this.time);

    if (this.state === 'playing') {
      this.runTime += dt;
      g.player.update(dt, g.input, g.cam.yaw, this.world, now, g.cam.firstPerson);
      this.handleEvents();
      this.checkBlocks();
      this.checkCoins();
      this.checkRules(dt);
      if (this.mode === 'hub') this.checkHub(dt);
      if (g.input.wasPressed('KeyR') && this.mode !== 'hub' && !this.mg?.noReset) this.die('reset');
      // F, a click on the world, or the touch button: the minigame's action
      const clicks = g.input.consumeClicks();
      if (this.mg && this.state === 'playing') {
        const click = clicks.find((c) => c.button === 0) || null;
        if (click || g.input.actionPressed()) this.mg.onAction(click);
      }
    } else if (this.state === 'dead') {
      this.deadTimer -= dt;
      if (this.deadTimer <= 0) this.afterDeath();
    } else {
      // won / lost: let the avatar idle in place
      g.player.body.vel.set(0, 0, 0);
    }
    this.updateCrumbles();
    this.mg?.update(dt);
    if (this.lava && this.state === 'playing' && this.runTime > this.lava.delay) {
      this.lava.y += this.lava.speed * dt;
    }
    if (this.lavaMesh) this.lavaMesh.position.y = this.lava.y - 0.1;
    if (this.npc) this.updateNpc(dt);
    this.mesh.update();
    this.entities.update(dt, this.time);
  }

  handleEvents() {
    const g = this.game;
    const b = g.player.body;
    for (const e of g.player.events) {
      switch (e.type) {
        case 'jump':
          g.sound.play('jump');
          g.particles.emit(b.pos.x, b.pos.y + 0.05, b.pos.z, 5, { colors: [0xffffff, 0xe2e8f0], speed: 1.6, up: 1, life: 0.4, size: 0.12, gravity: 2 });
          break;
        case 'doublejump':
          g.sound.play('doublejump');
          g.particles.emit(b.pos.x, b.pos.y, b.pos.z, 14, { colors: [0xffffff, 0x86efac], speed: 3.5, up: 0.2, life: 0.45, size: 0.12, gravity: 0 });
          break;
        case 'land':
          if (e.speed > 9) {
            g.sound.play('land', Math.min(1.5, e.speed / 18));
            g.avatar.landed(e.speed);
            const sid = g.player.support;
            g.particles.emit(b.pos.x, b.pos.y + 0.05, b.pos.z, Math.min(14, Math.floor(e.speed / 2)), { colors: [BLOCK_HEX(sid) || 0xdddddd, 0xffffff], speed: 2.4, up: 1.2, life: 0.45, size: 0.13, gravity: 8 });
          }
          break;
        case 'bounce':
          g.sound.play('bounce');
          g.avatar.landed(14);
          g.particles.emit(b.pos.x, b.pos.y, b.pos.z, 16, { colors: [0xff4fa3, 0xffffff, 0xffd1e8], speed: 3.5, up: 2, life: 0.6, size: 0.14 });
          break;
        case 'splash':
          g.sound.play('splash', Math.min(1.5, e.speed / 20));
          g.particles.emit(b.pos.x, b.pos.y + 0.6, b.pos.z, 22, { colors: [0xffffff, 0xbfe9ff, 0x7dd3fc], speed: 3.2, up: 5, life: 0.7, size: 0.12, gravity: 14 });
          break;
        case 'boost':
          g.sound.play('boost');
          g.particles.emit(b.pos.x, b.pos.y + 0.2, b.pos.z, 10, { colors: [0xa3e635, 0xffffff], speed: 2.5, up: 0.6, life: 0.4, size: 0.12, gravity: 0 });
          break;
        default:
          break;
      }
    }
    g.player.events.length = 0;
    if (g.player.gliding && Math.random() < 0.3) {
      g.particles.emit(b.pos.x, b.pos.y + 1, b.pos.z, 1, { colors: [0xffffff], speed: 0.3, up: 0, life: 0.6, size: 0.08, gravity: -0.5 });
    }
    if (g.player.boostTime > 0 && b.onGround && Math.random() < 0.5) {
      g.particles.emit(b.pos.x, b.pos.y + 0.1, b.pos.z, 1, { colors: [0xa3e635], speed: 0.5, up: 0.5, life: 0.35, size: 0.1, gravity: 0 });
    }
  }

  checkBlocks() {
    const g = this.game;
    const b = g.player.body;
    const w = this.world;
    if (b.pos.y < -14) return this.die('fell');
    if (b.forEachCell((x, y, z) => BLOCKS[w.get(x, y, z)]?.kill === true, 0.04, 0.06)) return this.die('lava');
    if (this.lava && this.lava.y > b.pos.y + 0.35) return this.die('lava');

    const sup = g.player.support;
    const cell = g.player.supportCell;
    if (!cell) return;
    const [x, y, z] = cell;
    if (sup === B.CHECKPOINT && !this.rules.hardcore && this.mode !== 'hub') {
      const key = cellKey(x, y, z);
      if (key !== this.cpKey) {
        this.cpKey = key;
        this.checkpoint = { x: x + 0.5, y: y + 1, z: z + 0.5, yaw: g.player.facing };
        this.entities.setActiveFlag(key);
        g.sound.play('checkpoint');
        g.particles.emit(x + 0.5, y + 1.2, z + 0.5, 22, { colors: [0x22c55e, 0x86efac, 0xffffff], speed: 3, up: 4, life: 0.9, size: 0.14 });
        g.ui.toast('Checkpoint saved');
      }
    } else if (sup === B.FINISH && this.objective.type === 'finish') {
      this.win();
    } else if (sup === B.CRUMBLE) {
      const key = cellKey(x, y, z);
      if (!this.crumbles.has(key)) {
        this.crumbles.set(key, { x, y, z, t: this.time, state: 'shaking' });
        g.sound.play('crumble');
      }
    }
  }

  updateCrumbles() {
    const g = this.game;
    for (const [key, c] of this.crumbles) {
      if (c.state === 'shaking') {
        if (Math.random() < 0.4) {
          g.particles.emit(c.x + Math.random(), c.y, c.z + Math.random(), 1, { colors: [0xd9a66b, 0x8b6b4e], speed: 0.4, up: 0, life: 0.5, size: 0.1, gravity: 9, spread: 0.1 });
        }
        if (this.time - c.t > 0.55) {
          this.world.set(c.x, c.y, c.z, B.AIR);
          c.state = 'gone';
          c.t = this.time;
          g.particles.emit(c.x + 0.5, c.y + 0.5, c.z + 0.5, 12, { colors: [0xd9a66b, 0xb98550, 0x8b6b4e], speed: 1.5, up: 0.5, life: 1.0, size: 0.22, gravity: 14, spread: 0.6 });
        }
      } else if (this.time - c.t > 3.5) {
        const b = g.player.body;
        const inside = b.forEachCell((x, y, z) => x === c.x && y === c.y && z === c.z);
        if (!inside) {
          this.world.set(c.x, c.y, c.z, B.CRUMBLE);
          this.crumbles.delete(key);
        }
      }
    }
  }

  checkCoins() {
    const g = this.game;
    const b = g.player.body;
    const got = this.entities.collectNear(b.pos.x, b.pos.y + b.h * 0.5, b.pos.z, this.rules.tiny ? 0.75 : 1.0);
    for (const c of got) {
      this.coinsThisRun++;
      g.sound.play('coin');
      g.particles.emit(c.x + 0.5, c.y + 0.5, c.z + 0.5, 10, { colors: [0xffc83d, 0xfff1a8, 0xffffff], speed: 2.5, up: 2.5, life: 0.5, size: 0.11 });
      if (this.rewardable) g.addCoins(1);
    }
    if (got.length && this.objective.type === 'coins' && this.entities.remainingCoins === 0) this.win();
  }

  checkRules() {
    const g = this.game;
    const limit = this.rules.timer || (this.objective.type === 'survive' ? this.objective.seconds : 0);
    if (limit) {
      const left = limit - this.runTime;
      const sec = Math.ceil(left);
      if (sec <= 10 && sec !== this.lastTick && sec > 0) {
        this.lastTick = sec;
        g.sound.play('tick');
      }
      if (left <= 0) {
        if (this.objective.type === 'survive') this.win();
        else this.lose("Time's up!");
      }
    }
  }

  checkHub(dt) {
    const g = this.game;
    const b = g.player.body;
    // a portal fires when you walk into it, not while you stand inside it
    this.portalCooldown -= dt;
    const inside = this.portals.find((p) => inPortal(p, b)) || null;
    const entered = inside && inside !== this.insidePortal;
    this.insidePortal = inside;
    if (entered && this.portalCooldown <= 0) {
      this.portalCooldown = 1;
      g.sound.play('portal');
      g.enterPortal(inside.target, inside);
      return;
    }
    const wd = this.opts.hub.wardrobe;
    const onPad = b.onGround && b.pos.x > wd.x0 && b.pos.x < wd.x1 && b.pos.z > wd.z0 && b.pos.z < wd.z1;
    if (onPad && !this.onWardrobe) g.openWardrobe();
    this.onWardrobe = onPad;
  }

  updateNpc(dt) {
    const n = this.npc;
    n.animate(dt, { speed: 0, grounded: true, vy: 0, emote: this.tipTimer < 1.2 ? 'wave' : null });
    this.tipTimer -= dt;
    const d = this.game.player.body.pos.distanceTo(n.root.position);
    if (this.tipTimer <= 0 && d < 14) {
      n.say(TIPS[this.tipIndex++ % TIPS.length]);
      this.tipTimer = 7;
    }
    // face the player when they are close
    if (d < 10) {
      const p = this.game.player.body.pos;
      const want = Math.atan2(p.x - n.root.position.x, p.z - n.root.position.z);
      let diff = ((want - n.root.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      n.root.rotation.y += diff * (1 - Math.exp(-dt * 4));
    }
  }

  setPortalSub(target, text) {
    const p = this.portals.find((x) => x.target === target);
    if (!p || p.subText === text) return;
    p.subText = text;
    disposeSprite(p.group.userData.sub);
    const sub = makeTextSprite(text, { height: 0.34, px: 40, bg: 'rgba(255,255,255,0.85)', color: '#1d2433' });
    sub.position.set(0, 3.42, 0);
    p.group.add(sub);
    p.group.userData.sub = sub;
  }

  // ------------------------------------------------------- outcomes
  die(reason) {
    if (this.state !== 'playing') return;
    if (this.mg?.onDeath(reason)) return;
    const g = this.game;
    const b = g.player.body;
    this.state = 'dead';
    this.deaths++;
    this.deathReason = reason;
    this.deadTimer = reason === 'reset' ? 0.25 : 0.9;
    if (reason !== 'reset') {
      g.sound.play('die');
      const L = g.avatar.look;
      const cols = [L.shirt, L.pants, L.skin].map((c) => parseInt(c.slice(1), 16));
      g.particles.emit(b.pos.x, b.pos.y + 0.9, b.pos.z, 26, { colors: cols, speed: 4, up: 4, life: 0.9, size: 0.18, spread: 0.6 });
      g.cam.shake = 0.6;
      g.profile.stats.deaths++;
    }
    g.avatar.root.visible = false;
  }

  afterDeath() {
    const g = this.game;
    if (this.mg?.afterDeath(this.deathReason)) return;
    if (this.rules.hardcore && this.deathReason !== 'reset') {
      g.ui.toast('One Life: back to the start!');
      this.restartRun();
      return;
    }
    const p = this.checkpoint || this.spawn;
    if (this.lava && p.y < this.lava.y + 1.5) {
      this.lose('The lava got you!');
      return;
    }
    this.respawn();
  }

  win() {
    if (this.state !== 'playing') return;
    const g = this.game;
    this.state = 'won';
    g.sound.play('win');
    const b = g.player.body;
    for (let i = 0; i < 4; i++) {
      setTimeout(() => g.particles.emit(b.pos.x, b.pos.y + 2, b.pos.z, 40, {
        colors: [0xef4444, 0xfacc15, 0x22c55e, 0x3b82f6, 0xec4899, 0xffffff], speed: 6, up: 7, life: 1.6, size: 0.16, gravity: 9, drag: 2,
      }), i * 220);
    }
    g.emote = 'cheer';
    g.onIslandWon(this);
  }

  lose(text, extra = {}) {
    if (this.state === 'won' || this.state === 'lost') return;
    this.state = 'lost';
    this.game.avatar.root.visible = true;
    this.game.sound.play('die');
    this.game.ui.showResult({ won: false, title: text, session: this, ...extra });
  }

  hud() {
    const o = this.objective;
    const out = { objective: o.text, coins: null, timer: null, lava: null };
    if (this.counts.coins > 0 && this.mode !== 'hub') out.coins = `${this.counts.coins - this.entities.remainingCoins}/${this.counts.coins}`;
    const limit = this.rules.timer || (o.type === 'survive' ? o.seconds : 0);
    if (limit) out.timer = Math.max(0, limit - this.runTime);
    else if (this.mode !== 'hub') out.elapsed = this.runTime;
    if (this.lava) out.lava = this.game.player.body.pos.y - this.lava.y;
    return this.mg ? this.mg.hud(out) : out;
  }

  get ruleCards() {
    return Object.keys(this.rules).map((id) => RULE_BY_ID[id]).filter(Boolean);
  }

  dispose() {
    this.mg?.dispose();
    this.mesh.dispose();
    this.entities.dispose();
    for (const p of this.portals) {
      p.group.removeFromParent();
      p.group.userData.dispose();
    }
    if (this.lavaMesh) {
      this.lavaMesh.removeFromParent();
      this.lavaMesh.geometry.dispose();
    }
    if (this.light) this.light.removeFromParent();
    if (this.npc) this.npc.dispose();
    for (const sg of this.signs || []) disposeSprite(sg);
    this.game.avatar.root.scale.setScalar(1);
  }
}
