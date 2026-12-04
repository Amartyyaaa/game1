// Lazy Lagoon: a quiet tropical island. Face the water and press F (or
// click, or the Cast button) to cast. When the bobber dips, press again to
// hook the fish, then hold to reel it in. Reel too hard and the line snaps!
// Sell your catch at the market, buy better rods, and catch eight
// different kinds of fish to become a Lagoon Legend.
import * as THREE from 'three';
import { World, Builder } from '../../world/world.js';
import { B, WATER } from '../../world/blocks.js';
import { Minigame } from '../minigame.js';
import { registerMinigame } from './index.js';
import { makeTextSprite, disposeSprite } from '../../engine/sprites.js';

const C = 32, TOP = 10;
const GOAL = 8;
const FISH = [
  { name: 'Sunny Minnow', value: 3, power: 0.3, weight: 22, color: 0xfacc15, size: [6, 11] },
  { name: 'Blue Gill', value: 4, power: 0.4, weight: 20, color: 0x3b82f6, size: [10, 18] },
  { name: 'Puffer Pal', value: 6, power: 0.45, weight: 14, color: 0xf59e0b, size: [8, 15] },
  { name: 'Old Boot', value: 1, power: 0.2, weight: 8, color: 0x7c4a2d, size: [25, 30], junk: true },
  { name: 'Rainbow Trout', value: 10, power: 0.6, weight: 11, color: 0xf472b6, size: [25, 45] },
  { name: 'Stripy Snapper', value: 12, power: 0.7, weight: 9, color: 0xef4444, size: [20, 40] },
  { name: 'Lagoon Ray', value: 15, power: 0.75, weight: 7, color: 0x64748b, size: [40, 80] },
  { name: 'Moon Jelly', value: 20, power: 0.55, weight: 5, color: 0xc4b5fd, size: [15, 30] },
  { name: 'Golden Koi', value: 30, power: 0.85, weight: 3.5, color: 0xffb703, size: [30, 55], rare: true },
  { name: 'Sword Fish', value: 40, power: 1.05, weight: 2.5, color: 0x0ea5e9, size: [90, 180], rare: true },
  { name: 'Crystal Carp', value: 80, power: 1.2, weight: 1.2, color: 0x7ff5ff, size: [40, 70], rare: true },
  { name: 'Sea Sprite', value: 120, power: 1.35, weight: 0.6, color: 0xa3e635, size: [10, 20], rare: true },
];
const RODS = [
  { name: 'Bamboo rod', price: 0, bite: [3, 7.5], reel: 0.42, luck: 1 },
  { name: 'Fiberglass rod', price: 40, bite: [2, 5.5], reel: 0.55, luck: 1.8 },
  { name: 'Golden rod', price: 150, bite: [1.2, 3.8], reel: 0.7, luck: 3 },
];

function palm(w, x, y, z, h, lean) {
  for (let i = 0; i < h; i++) w.set(x + (i > h / 2 ? lean[0] : 0), y + i, z + (i > h / 2 ? lean[1] : 0), B.LOG);
  const tx = x + lean[0], tz = z + lean[1], ty = y + h;
  w.set(tx, ty, tz, B.LEAVES);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    w.set(tx + dx, ty, tz + dz, B.LEAVES);
    w.set(tx + dx * 2, ty - 1, tz + dz * 2, B.LEAVES);
    w.set(tx + dx * 3, ty - 2, tz + dz * 3, B.LEAVES);
  }
}

export function makeLazyLagoon() {
  const w = new World(64, 34, 64);
  const b = new Builder(w, 777001);
  b.island(C, TOP, C, 27, 9, { top: B.SAND, mid: B.SAND, low: B.STONE });
  // a ring of grass inland, the lagoon in the middle
  for (let z = 0; z < 64; z++)
    for (let x = 0; x < 64; x++) {
      const r = Math.hypot(x - C + 0.5, z - C + 0.5);
      if (!w.get(x, TOP, z)) continue;
      if (r <= 14) {
        for (let y = TOP - 3; y <= TOP; y++) w.set(x, y, z, B.WATER);
        w.set(x, TOP - 4, z, B.SAND);
      } else if (r > 17.5 && r < 25 && w.get(x, TOP, z) === B.SAND) w.set(x, TOP, z, B.GRASS);
    }
  // the dock
  b.box(C - 1, TOP, C + 7, C + 1, TOP, C + 16, B.PLANKS);
  for (const [x, z] of [[C - 1, 8], [C + 1, 8], [C - 1, 12], [C + 1, 12]]) b.box(x, TOP - 3, C + z, x, TOP - 1, C + z, B.LOG);
  w.set(C - 1, TOP + 1, C + 8, B.LAMP);
  w.set(C + 1, TOP + 1, C + 8, B.LAMP);
  // the market stall and the rod shop
  const pads = { sell: { x: C - 8, z: C + 20, id: B.CYAN }, rod: { x: C + 8, z: C + 20, id: B.ORANGE } };
  for (const p of Object.values(pads)) {
    b.box(p.x - 1, TOP, p.z - 1, p.x + 1, TOP, p.z + 1, p.id);
    b.box(p.x - 2, TOP + 1, p.z + 2, p.x + 2, TOP + 3, p.z + 2, B.PLANKS);
    b.box(p.x - 2, TOP + 4, p.z + 1, p.x + 2, TOP + 4, p.z + 3, p.id === B.CYAN ? B.BLUE : B.RED);
  }
  // palms around the lagoon
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + 0.35;
    const r = 16.5 + (k % 2) * 3;
    const x = Math.round(C + Math.cos(a) * r), z = Math.round(C + Math.sin(a) * r);
    if (Math.abs(x - C) < 4 && z > C) continue;
    palm(w, x, TOP + 1, z, 5 + (k % 3), [Math.sign(C - x), Math.sign(C - z)]);
  }
  b.sprinkle(0, 0, 63, 63, 0.22, [[B.TALL_GRASS, 0.5], [B.FLOWER_RED, 0.2], [B.FLOWER_YELLOW, 0.2], [B.FLOWER_BLUE, 0.1]]);
  return { world: w, rules: {}, theme: 'sunset', minigame: { type: 'lagoon', pads } };
}

const rand = (a, b) => a + Math.random() * (b - a);

function fishMesh(color) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.2 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), m);
  body.scale.set(1.5, 0.8, 0.5);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.32, 4), m);
  tail.rotation.z = Math.PI / 2;
  tail.position.x = -0.55;
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0x111111 }));
  eye.position.set(0.3, 0.07, 0.13);
  g.add(body, tail, eye);
  return g;
}

class LazyLagoon extends Minigame {
  constructor(s, cfg) {
    super(s, cfg);
    this.objective = { type: 'custom', text: `Catch ${GOAL} different fish` };
    this.actionLabel = 'Cast';
    this.hint = 'Hold to reel · Esc: menu';
    this.state = 'idle';
    this.cash = 0;
    this.rod = 0;
    this.bucket = [];        // fish waiting to be sold
    this.species = new Set();
    this.t = 0;
    this.signs = {};
    this.flying = [];
  }

  start() {
    const g = this.g;
    this.player.teleport(C + 0.5, TOP + 1, C + 18.5, Math.PI);
    g.cam.yaw = 0;
    g.cam.pitch = -0.35;
    g.cam.snapTo(this.player.body.pos);
    // the rod, held in the right hand
    this.rodMesh = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 1.6, 6), new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.6 }));
    stick.position.y = 0.8;
    this.rodMesh.add(stick);
    this.rodMesh.position.set(0, -0.5, 0.08);
    this.rodMesh.rotation.x = 0.9;
    g.avatar.armR.add(this.rodMesh);
    this.tip = new THREE.Object3D();
    this.tip.position.y = 1.6;
    this.rodMesh.add(this.tip);
    this.bobber = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x551111, roughness: 0.3 }));
    this.bobber.visible = false;
    this.lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.line = new THREE.Line(this.lineGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
    this.line.visible = false;
    this.line.frustumCulled = false;
    this.scene.add(this.bobber, this.line);
    this.makeSigns();
    this.announce('Lazy Lagoon', { color: '#fde68a', sub: 'Walk to the water, press F to cast. Catch 8 kinds of fish!', duration: 3.4 });
  }

  makeSigns() {
    const pads = this.cfg.pads;
    const next = RODS[this.rod + 1];
    const texts = { sell: 'SELL your catch', rod: next ? `${next.name} · $${next.price}` : 'Best rod!' };
    for (const [k, p] of Object.entries(pads)) {
      disposeSprite(this.signs[k]);
      const sp = makeTextSprite(texts[k], { height: 0.36, px: 48, weight: 700, bg: k === 'sell' ? 'rgba(8,145,178,0.9)' : 'rgba(234,88,12,0.9)' });
      sp.position.set(p.x + 0.5, TOP + 2.4, p.z + 0.5);
      this.scene.add(sp);
      this.signs[k] = sp;
    }
  }

  // ------------------------------------------------------------ fishing
  onAction() {
    const g = this.g;
    if (this.state === 'idle') this.cast();
    else if (this.state === 'bite') this.hook();
    else if (this.state === 'wait' && this.t > 0.6) {
      g.ui.toast('Too soon! Wait for the bobber to dip.', 'warn');
      this.reset();
    }
  }

  cast() {
    const g = this.g;
    const p = this.player.body.pos;
    const f = this.player.facing;
    // land the bobber 4-7 blocks ahead, on water
    let spot = null;
    for (const d of [6, 5, 7, 4]) {
      const x = p.x + Math.sin(f) * d, z = p.z + Math.cos(f) * d;
      const fx = Math.floor(x), fz = Math.floor(z);
      for (let y = TOP + 1; y >= TOP - 1; y--) {
        if (WATER[this.world.get(fx, y, fz)]) { spot = new THREE.Vector3(x, y + 0.85, z); break; }
        if (this.world.get(fx, y, fz)) break;
      }
      if (spot) break;
    }
    g.avatar.swing(0.35);
    if (!spot) {
      g.ui.toast('Face the water and cast again');
      return;
    }
    g.sound.play('whoosh', 0.6);
    this.state = 'cast';
    this.t = 0;
    this.castFrom = p.clone();
    this.spot = spot;
    this.bobber.visible = true;
    this.line.visible = true;
    this.actionLabel = 'Hook';
  }

  hook() {
    const g = this.g;
    const r = RODS[this.rod];
    // pick a fish: rarer ones are likelier with a better rod
    const total = FISH.reduce((a, f) => a + f.weight * (f.rare ? r.luck : 1), 0);
    let k = Math.random() * total;
    this.fish = FISH[FISH.length - 1];
    for (const f of FISH) { k -= f.weight * (f.rare ? r.luck : 1); if (k <= 0) { this.fish = f; break; } }
    this.state = 'reel';
    this.progress = 0.15;
    this.tension = 0.2;
    this.t = 0;
    this.actionLabel = 'Reel';
    g.sound.play('bite');
    this.announce('Hooked!', { color: '#fde68a', sub: 'Hold F (or the mouse) to reel. Ease off when the line is tight!', duration: 1.6 });
  }

  reset() {
    this.state = 'idle';
    this.bobber.visible = false;
    this.line.visible = false;
    this.actionLabel = 'Cast';
    this.fish = null;
  }

  caught() {
    const g = this.g;
    const f = this.fish;
    const size = Math.round(rand(f.size[0], f.size[1]));
    const isNew = !f.junk && !this.species.has(f.name);
    if (!f.junk) this.species.add(f.name);
    this.bucket.push({ fish: f, size });
    g.sound.play('catch');
    // the fish leaps out of the water towards you
    const m = fishMesh(f.color);
    m.position.copy(this.bobber.position);
    this.scene.add(m);
    this.flying.push({ mesh: m, from: this.bobber.position.clone(), to: this.player.body.pos.clone().add(new THREE.Vector3(0, 1.6, 0)), t: 0 });
    g.particles.emit(this.bobber.position.x, this.bobber.position.y, this.bobber.position.z, 16, { colors: [0xffffff, 0xbfe9ff], speed: 2.5, up: 4, life: 0.6, size: 0.1 });
    if (f.junk) this.announce('An old boot...', { color: '#d6d3d1', sub: 'Worth $1. Keep trying!', duration: 1.8 });
    else this.announce(`${f.name}!`, { color: f.rare ? '#ffd166' : '#bae6fd', sub: `${size} cm · $${f.value}${isNew ? ' · NEW!' : ''}`, duration: 2 });
    this.reset();
    if (this.species.size >= GOAL) {
      setTimeout(() => {
        if (!this.over) this.finish({ won: true, title: 'Lagoon Legend!', subtitle: `You caught ${this.species.size} kinds of fish`, stats: [['Fish caught', this.bucket.length + (this.sold || 0)]] });
      }, 1800);
    }
  }

  update(dt) {
    const g = this.g;
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const fl = this.flying[i];
      fl.t += dt / 0.8;
      const k = Math.min(1, fl.t);
      fl.mesh.position.lerpVectors(fl.from, fl.to, k);
      fl.mesh.position.y += Math.sin(k * Math.PI) * 2.5;
      fl.mesh.rotation.z = Math.sin(fl.t * 20) * 0.5;
      if (k >= 1) {
        fl.mesh.removeFromParent();
        fl.mesh.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
        this.flying.splice(i, 1);
      }
    }
    if (this.over || this.s.state !== 'playing') return;
    this.t += dt;
    const p = this.player.body.pos;
    const r = RODS[this.rod];
    // walking away reels the line in
    if (this.state !== 'idle' && this.castFrom && p.distanceTo(this.castFrom) > 1.6) {
      if (this.state === 'reel') g.ui.toast('The fish got away', 'warn');
      this.reset();
    }
    if (this.state === 'cast') {
      const k = Math.min(1, this.t / 0.6);
      const tip = this.tip.getWorldPosition(this._tp || (this._tp = new THREE.Vector3()));
      this.bobber.position.lerpVectors(tip, this.spot, k);
      this.bobber.position.y += Math.sin(k * Math.PI) * 2;
      if (k >= 1) {
        this.state = 'wait';
        this.t = 0;
        this.biteAt = rand(r.bite[0], r.bite[1]);
        g.sound.play('splash', 0.3);
        g.particles.emit(this.spot.x, this.spot.y, this.spot.z, 8, { colors: [0xffffff, 0xbfe9ff], speed: 1.5, up: 2, life: 0.5, size: 0.08 });
      }
    } else if (this.state === 'wait') {
      this.bobber.position.y = this.spot.y + Math.sin(this.t * 2.2) * 0.04;
      if (this.t >= this.biteAt) {
        this.state = 'bite';
        this.t = 0;
        g.sound.play('bite');
        this.announce('!', { color: '#fde047', sub: 'A bite! Press F now!', duration: 1 });
      }
    } else if (this.state === 'bite') {
      this.bobber.position.y = this.spot.y - 0.18 + Math.sin(this.t * 30) * 0.06;
      if (Math.random() < 0.4) g.particles.emit(this.spot.x, this.spot.y, this.spot.z, 1, { colors: [0xffffff], speed: 1, up: 1.5, life: 0.3, size: 0.06 });
      if (this.t > 1.1) {
        g.ui.toast('It got away! Press F faster when it bites.', 'warn');
        this.reset();
      }
    } else if (this.state === 'reel') {
      const f = this.fish;
      // the fish fights in surges; reeling raises the tension
      const surge = Math.max(0, Math.sin(this.t * (1.7 + f.power) + f.value)) * f.power;
      const holding = g.input.actionHeld();
      if (holding) {
        this.progress += r.reel * dt * (1 - surge * 0.6);
        this.tension += (0.35 + surge * 1.1) * dt;
        if (Math.random() < 0.3) g.sound.play('reel');
      } else {
        this.tension -= 0.9 * dt;
        this.progress -= 0.07 * f.power * dt;
      }
      this.tension = Math.max(0, this.tension);
      this.bobber.position.y = this.spot.y - 0.1 + Math.sin(this.t * 14) * 0.08 * (1 + surge);
      // the bobber is pulled towards you as you reel
      const k = Math.max(0, Math.min(1, this.progress));
      this.bobber.position.x = this.spot.x + (p.x - this.spot.x) * k * 0.6;
      this.bobber.position.z = this.spot.z + (p.z - this.spot.z) * k * 0.6;
      if (this.tension >= 1) {
        g.sound.play('snap');
        this.announce('SNAP!', { color: '#fca5a5', sub: 'The line broke. Let go when it gets tight!', duration: 1.8 });
        this.reset();
      } else if (this.progress >= 1) this.caught();
      else if (this.progress <= 0) {
        g.ui.toast('The fish swam off', 'warn');
        this.reset();
      }
    }
    // the fishing line
    if (this.line.visible) {
      const tip = this.tip.getWorldPosition(this._tp || (this._tp = new THREE.Vector3()));
      const pos = this.lineGeo.attributes.position;
      pos.setXYZ(0, tip.x, tip.y, tip.z);
      pos.setXYZ(1, this.bobber.position.x, this.bobber.position.y + 0.1, this.bobber.position.z);
      pos.needsUpdate = true;
    }
    this.rodMesh.visible = true;

    // the market and the rod shop
    let on = null;
    if (this.player.body.onGround && Math.abs(p.y - TOP - 1) < 0.3) {
      for (const [k, pad] of Object.entries(this.cfg.pads)) if (Math.abs(p.x - pad.x - 0.5) < 1.6 && Math.abs(p.z - pad.z - 0.5) < 1.6) on = k;
    }
    if (on && on !== this.onPad) this.usePad(on);
    this.onPad = on;
  }

  usePad(k) {
    const g = this.g;
    if (k === 'sell') {
      if (!this.bucket.length) { g.ui.toast('Nothing to sell yet. Go fishing!'); return; }
      const total = this.bucket.reduce((a, c) => a + c.fish.value, 0);
      this.sold = (this.sold || 0) + this.bucket.length;
      this.cash += total;
      this.bucket = [];
      g.sound.play('cash');
      this.announce(`+$${total}`, { color: '#4ade80', sub: 'Sold at the market', duration: 1.4 });
      return;
    }
    const next = RODS[this.rod + 1];
    if (!next) { g.ui.toast('You have the best rod already!'); return; }
    if (this.cash < next.price) {
      g.sound.play('error');
      g.ui.toast(`The ${next.name} costs $${next.price}. You need $${next.price - this.cash} more`, 'warn');
      return;
    }
    this.cash -= next.price;
    this.rod++;
    g.sound.play('buy');
    this.announce(next.name, { color: '#fdba74', sub: 'Faster bites and rarer fish!', duration: 1.8 });
    this.makeSigns();
  }

  hud(info) {
    const text = {
      idle: 'Face the water and press F to cast', cast: 'Casting...', wait: 'Wait for a bite...', bite: 'A BITE! Press F!', reel: 'Reel it in! Hold F, ease off when tight',
    }[this.state];
    info.objective = text;
    info.timer = null;
    info.badges = [
      { icon: 'fish', text: `Species ${this.species.size}/${GOAL}`, color: '#0891b2' },
      { icon: 'coin', text: `$${this.cash}`, color: '#16a34a' },
      { icon: 'star', text: `Bucket ${this.bucket.length}`, color: '#7c3aed' },
      { icon: 'zap', text: RODS[this.rod].name, color: '#ea580c' },
    ];
    if (this.state === 'reel') info.bar = { label: this.tension > 0.75 ? 'Line is tight! Let go!' : 'Reel it in!', value: this.progress, color: '#22c55e', mark: Math.min(1, this.tension), zone: [0.75, 1], zoneColor: 'rgba(239,68,68,0.45)' };
    return info;
  }

  dispose() {
    this.rodMesh?.removeFromParent();
    for (const o of [this.bobber, this.line]) if (o) { o.removeFromParent(); o.geometry.dispose(); o.material.dispose(); }
    for (const fl of this.flying) fl.mesh.removeFromParent();
    for (const s of Object.values(this.signs)) disposeSprite(s);
    super.dispose();
  }
}

registerMinigame('lagoon', LazyLagoon);
