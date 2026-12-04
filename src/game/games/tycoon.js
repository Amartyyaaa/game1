// Cupcake Tycoon: build a bakery. Droppers make cupcakes that ride a
// conveyor into the oven; the money goes into the register. Step on the gold
// pad to collect it, then step on glowing buy pads to add droppers,
// upgraders (sprinkles, cherries, a mega oven) and decorations. Buy the
// Grand Opening to win.
import * as THREE from 'three';
import { World, Builder } from '../../world/world.js';
import { B } from '../../world/blocks.js';
import { Minigame } from '../minigame.js';
import { registerMinigame } from './index.js';
import { makeTextSprite, disposeSprite } from '../../engine/sprites.js';

const F = 12;                 // floor level
const BELT_Z = 24;
const BELT_X0 = 19, BELT_X1 = 37;
const OVEN_X = 18.2;
const SPEED = 2.2;            // belt speed, blocks per second
const COLLECT = { x: 27, z: 30 };

export function makeCupcakeTycoon() {
  const w = new World(56, 36, 56);
  const b = new Builder(w, 1717);
  b.island(27, F, 28, 24, 10);
  b.box(15, F, 16, 39, F, 39, B.PLANKS);
  // the belt (a raised conveyor) and the oven at its end
  b.box(BELT_X0, F + 1, BELT_Z, BELT_X1, F + 1, BELT_Z, B.CONV_W);
  b.box(15, F + 1, 22, 17, F + 4, 26, B.BRICK);
  b.box(16, F + 2, 23, 17, F + 3, 25, B.LAVA);
  b.box(18, F + 1, 22, 18, F + 4, 23, B.BRICK);
  b.box(18, F + 1, 25, 18, F + 4, 26, B.BRICK);
  b.box(18, F + 3, 24, 18, F + 4, 24, B.BRICK);
  b.box(15, F + 5, 22, 18, F + 5, 26, B.BLACK);
  // the collect pad
  b.box(COLLECT.x - 1, F, COLLECT.z - 1, COLLECT.x + 1, F, COLLECT.z + 1, B.YELLOW);
  b.sprinkle(0, 0, 55, 55, 0.18);
  return { world: w, rules: {}, theme: 'day', minigame: { type: 'tycoon' } };
}

// ------------------------------------------------------------- shop items
// pad: where its buy pad sits. after: what must be bought first.
const ITEMS = [
  { id: 'd1', name: 'First dropper', price: 0, pad: [23, 34], after: [] },
  { id: 'd2', name: 'Dropper 2', price: 15, pad: [27, 34], after: ['d1'] },
  { id: 'walls', name: 'Pastel walls', price: 30, pad: [31, 34], after: ['d1'] },
  { id: 'sprinkles', name: 'Sprinkle machine (x2)', price: 45, pad: [23, 34], after: ['d2'] },
  { id: 'd3', name: 'Dropper 3', price: 70, pad: [27, 34], after: ['sprinkles'] },
  { id: 'floor', name: 'Tiles and lamps', price: 60, pad: [35, 34], after: ['walls'] },
  { id: 'cherry', name: 'Cherry topper (+3)', price: 110, pad: [31, 34], after: ['d3'] },
  { id: 'gold', name: 'Golden dropper', price: 160, pad: [23, 34], after: ['cherry'] },
  { id: 'roof', name: 'Roof and sign', price: 200, pad: [35, 34], after: ['floor', 'cherry'] },
  { id: 'garden', name: 'Garden fountain', price: 150, pad: [19, 34], after: ['walls'] },
  { id: 'mega', name: 'Mega oven (x2)', price: 280, pad: [27, 34], after: ['gold'] },
  { id: 'grand', name: 'GRAND OPENING', price: 450, pad: [31, 34], after: ['mega', 'roof'] },
];
const DROPPERS = { d1: { x: 35, every: 2.4, color: B.PINK }, d2: { x: 32, every: 2.4, color: B.CYAN }, d3: { x: 29, every: 2.4, color: B.PURPLE }, gold: { x: 26, every: 1.2, color: B.YELLOW } };
const SPRINKLE_X = 23.5, CHERRY_X = 21.5;

// shared cupcake parts
const CUP = {
  base: new THREE.CylinderGeometry(0.2, 0.15, 0.24, 14),
  icing: new THREE.SphereGeometry(0.24, 14, 10),
  swirl: new THREE.ConeGeometry(0.13, 0.2, 12),
  dot: new THREE.BoxGeometry(0.04, 0.04, 0.04),
  cherry: new THREE.SphereGeometry(0.07, 10, 8),
};
const CUP_M = {
  paper: [0xf472b6, 0x60a5fa, 0xa78bfa, 0xfbbf24].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })),
  icing: new THREE.MeshStandardMaterial({ color: 0xfff1f7, roughness: 0.45 }),
  dots: [0xef4444, 0x22c55e, 0x3b82f6, 0xfacc15].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, emissive: c, emissiveIntensity: 0.25 })),
  cherry: new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.2, emissive: 0x550000 }),
};

function cupcake(paper) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(CUP.base, CUP_M.paper[paper % CUP_M.paper.length]);
  base.position.y = 0.12;
  const icing = new THREE.Mesh(CUP.icing, CUP_M.icing);
  icing.scale.set(1, 0.7, 1);
  icing.position.y = 0.3;
  const swirl = new THREE.Mesh(CUP.swirl, CUP_M.icing);
  swirl.position.y = 0.46;
  g.add(base, icing, swirl);
  const dots = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const d = new THREE.Mesh(CUP.dot, CUP_M.dots[i % 4]);
    const a = i * 2.4, r = 0.08 + (i % 3) * 0.05;
    d.position.set(Math.cos(a) * r, 0.42 - (i % 3) * 0.04, Math.sin(a) * r);
    d.rotation.set(i, i * 2, 0);
    dots.add(d);
  }
  dots.visible = false;
  const cherry = new THREE.Mesh(CUP.cherry, CUP_M.cherry);
  cherry.position.y = 0.6;
  cherry.visible = false;
  g.add(dots, cherry);
  g.userData = { dots, cherry };
  for (const m of [base, icing, swirl]) m.castShadow = true;
  return g;
}

class CupcakeTycoon extends Minigame {
  constructor(s, cfg) {
    super(s, cfg);
    this.objective = { type: 'custom', text: 'Grow your bakery!' };
    this.hint = 'Step on gold to collect · step on glowing pads to buy · Esc: menu';
    this.cash = 0;
    this.register = 0;
    this.owned = new Set();
    this.pads = new Map();
    this.cakes = [];
    this.timers = {};
    this.clock = 0;
    this.earned = 0;
  }

  start() {
    const g = this.g;
    this.player.teleport(27.5, F + 1, 37.5, Math.PI);
    g.cam.yaw = 0;
    g.cam.snapTo(this.player.body.pos);
    this.regSign = null;
    this.updateRegisterSign(true);
    this.refreshPads();
    this.announce('Cupcake Tycoon', { color: '#f9a8d4', sub: 'Step on the glowing pad to open your bakery!', duration: 3 });
  }

  // ------------------------------------------------------------ the shop
  available() {
    return ITEMS.filter((it) => !this.owned.has(it.id) && it.after.every((a) => this.owned.has(a)));
  }

  refreshPads() {
    const want = new Map();
    for (const it of this.available()) {
      const key = it.pad.join(',');
      if (!want.has(key)) want.set(key, it);
    }
    for (const [key, p] of this.pads) {
      if (want.get(key) === p.item) continue;
      this.removePad(key);
    }
    for (const [key, it] of want) if (!this.pads.has(key)) this.addPad(key, it);
  }

  addPad(key, it) {
    const [x, z] = it.pad;
    const mat = new THREE.MeshStandardMaterial({ color: it.id === 'grand' ? 0xffd166 : 0x4ade80, emissive: it.id === 'grand' ? 0xffb000 : 0x16a34a, emissiveIntensity: 1, transparent: true, opacity: 0.85, roughness: 0.3 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 2.6), mat);
    mesh.position.set(x + 0.5, F + 1.06, z + 0.5);
    const sign = makeTextSprite(it.price ? `${it.name} · $${it.price}` : it.name, { height: 0.34, px: 46, weight: 700, bg: it.id === 'grand' ? 'rgba(202,138,4,0.9)' : 'rgba(21,128,61,0.88)' });
    sign.position.set(x + 0.5, F + 2.4, z + 0.5);
    this.scene.add(mesh, sign);
    this.pads.set(key, { item: it, mesh, sign, x, z });
  }

  removePad(key) {
    const p = this.pads.get(key);
    if (!p) return;
    p.mesh.removeFromParent();
    p.mesh.geometry.dispose();
    p.mesh.material.dispose();
    disposeSprite(p.sign);
    this.pads.delete(key);
  }

  buy(p) {
    const g = this.g;
    const it = p.item;
    if (this.cash < it.price) {
      if (this.lastNo !== it.id) g.ui.toast(`You need $${it.price - this.cash} more (collect at the gold pad)`, 'warn');
      this.lastNo = it.id;
      g.sound.play('error');
      return;
    }
    this.cash -= it.price;
    this.owned.add(it.id);
    this.lastNo = null;
    g.sound.play('buy');
    g.particles.emit(p.x + 0.5, F + 1.5, p.z + 0.5, 30, { colors: [0xf9a8d4, 0xfde68a, 0xa7f3d0, 0xffffff], speed: 4, up: 4, life: 0.9, size: 0.14 });
    this.build(it.id);
    this.refreshPads();
    if (it.id === 'grand') {
      this.finish({ won: true, title: 'Grand Opening!', subtitle: `Your bakery made $${this.earned} in ${Math.floor(this.clock / 60)}m ${Math.floor(this.clock % 60)}s`, stats: [['Cupcakes', this.baked || 0]] });
    } else if (it.price) this.announce(it.name, { color: '#bbf7d0', sub: 'Bought!', duration: 1.4 });
  }

  /** Put the bought thing into the world. */
  build(id) {
    const w = this.world;
    const box = (x0, y0, z0, x1, y1, z1, bid) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) w.set(x, y, z, bid); };
    const d = DROPPERS[id];
    if (d) {
      box(d.x, F + 1, BELT_Z + 1, d.x, F + 4, BELT_Z + 1, d.color);
      box(d.x, F + 4, BELT_Z, d.x, F + 4, BELT_Z, d.color);
      w.set(d.x, F + 3, BELT_Z, id === 'gold' ? B.CRYSTAL : B.WHITE);
      this.timers[id] = 0.5;
      return;
    }
    if (id === 'sprinkles' || id === 'cherry') {
      const x = Math.floor(id === 'sprinkles' ? SPRINKLE_X : CHERRY_X), c = id === 'sprinkles' ? B.LIME : B.RED;
      box(x, F + 1, BELT_Z - 1, x, F + 3, BELT_Z - 1, c);
      box(x, F + 1, BELT_Z + 1, x, F + 3, BELT_Z + 1, c);
      box(x, F + 4, BELT_Z - 1, x, F + 4, BELT_Z + 1, id === 'sprinkles' ? B.YELLOW : B.WHITE);
      return;
    }
    if (id === 'walls') {
      for (let x = 15; x <= 39; x++) for (const z of [16, 39]) if (z === 16 || x < 25 || x > 29) box(x, F + 1, z, x, F + 2, z, x % 2 ? B.PINK : B.WHITE);
      for (let z = 16; z <= 39; z++) for (const x of [15, 39]) box(x, F + 1, z, x, F + 2, z, z % 2 ? B.PINK : B.WHITE);
      return;
    }
    if (id === 'floor') {
      for (let z = 27; z <= 38; z++) for (let x = 16; x <= 38; x++) if (w.get(x, F, z) === B.PLANKS) w.set(x, F, z, (x + z) % 2 ? B.WHITE : B.PINK);
      for (const [x, z] of [[17, 28], [37, 28], [17, 37], [37, 37]]) lampPostW(w, x, F + 1, z);
      return;
    }
    if (id === 'roof') {
      for (const [x, z] of [[15, 16], [39, 16], [15, 39], [39, 39]]) box(x, F + 1, z, x, F + 7, z, B.WHITE);
      for (let z = 15; z <= 40; z++) for (let x = 14; x <= 40; x++) w.set(x, F + 8, z, Math.floor((x - 14) / 2) % 2 ? B.PINK : B.WHITE);
      if (!this.bigSign) {
        this.bigSign = makeTextSprite('Cupcake Palace', { height: 1.4, px: 80, weight: 700, bg: 'rgba(236,72,153,0.9)' });
        this.bigSign.position.set(27.5, F + 10, 40);
        this.scene.add(this.bigSign);
      }
      return;
    }
    if (id === 'garden') {
      for (let z = 5; z <= 13; z++) for (let x = 20; x <= 34; x++) if (w.get(x, F, z) === B.GRASS) w.set(x, F + 1, z, [B.FLOWER_RED, B.FLOWER_YELLOW, B.FLOWER_BLUE, B.TALL_GRASS][(x * 7 + z * 3) % 4]);
      for (let z = 7; z <= 11; z++) for (let x = 25; x <= 29; x++) { w.set(x, F, z, B.WATER); w.set(x, F + 1, z, B.AIR); }
      for (let z = 6; z <= 12; z++) for (let x = 24; x <= 30; x++) if (x === 24 || x === 30 || z === 6 || z === 12) { w.set(x, F, z, B.WHITE); w.set(x, F + 1, z, B.AIR); }
      box(27, F + 1, 9, 27, F + 2, 9, B.WHITE);
      w.set(27, F + 3, 9, B.CRYSTAL);
      return;
    }
    if (id === 'mega') {
      box(15, F + 5, 22, 18, F + 6, 26, B.YELLOW);
      w.set(16, F + 7, 24, B.LAMP);
      return;
    }
    if (id === 'grand') {
      // a giant cupcake statue at the entrance
      const cx = 27, cz = 44;
      for (let y = 0; y < 3; y++) for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) if (x * x + z * z <= 5) w.set(cx + x, F + 1 + y, cz + z, y % 2 ? B.PINK : B.WHITE);
      for (let y = 0; y < 3; y++) { const r = 3 - y; for (let z = -r; z <= r; z++) for (let x = -r; x <= r; x++) if (x * x + z * z <= r * r + 1) w.set(cx + x, F + 4 + y, cz + z, B.WHITE); }
      w.set(cx, F + 7, cz, B.RED);
    }
  }

  // ------------------------------------------------------------ the line
  update(dt) {
    const g = this.g;
    this.clock += dt;
    for (const p of this.pads.values()) {
      p.mesh.material.emissiveIntensity = 0.7 + Math.sin(this.clock * 4) * 0.35;
    }
    // droppers
    for (const id of Object.keys(DROPPERS)) {
      if (!this.owned.has(id)) continue;
      this.timers[id] -= dt;
      if (this.timers[id] > 0) continue;
      this.timers[id] = DROPPERS[id].every;
      const c = cupcake(Object.keys(DROPPERS).indexOf(id));
      c.position.set(DROPPERS[id].x + 0.5, F + 2.6, BELT_Z + 0.5);
      this.scene.add(c);
      this.cakes.push({ mesh: c, vy: 0, onBelt: false, value: id === 'gold' ? 4 : 2, sprinkled: false, topped: false });
    }
    // cupcakes fall onto the belt, ride it, get upgraded, then go into the oven
    for (let i = this.cakes.length - 1; i >= 0; i--) {
      const k = this.cakes[i];
      const m = k.mesh;
      if (!k.onBelt) {
        k.vy -= 20 * dt;
        m.position.y += k.vy * dt;
        if (m.position.y <= F + 2) { m.position.y = F + 2; k.onBelt = true; }
        continue;
      }
      m.position.x -= SPEED * dt;
      m.rotation.y += dt * 1.5;
      if (!k.sprinkled && this.owned.has('sprinkles') && m.position.x < SPRINKLE_X + 0.5) {
        k.sprinkled = true;
        k.value *= 2;
        m.userData.dots.visible = true;
        g.particles.emit(m.position.x, m.position.y + 0.8, m.position.z, 5, { colors: [0xef4444, 0x22c55e, 0x3b82f6, 0xfacc15], speed: 1, up: 0, life: 0.4, size: 0.05, gravity: 8 });
      }
      if (!k.topped && this.owned.has('cherry') && m.position.x < CHERRY_X + 0.5) {
        k.topped = true;
        k.value += 3;
        m.userData.cherry.visible = true;
      }
      if (m.position.x < OVEN_X) {
        const v = k.value * (this.owned.has('mega') ? 2 : 1);
        this.register += v;
        this.earned += v;
        this.baked = (this.baked || 0) + 1;
        if (Math.hypot(this.player.body.pos.x - 18, this.player.body.pos.z - 24) < 14 && Math.random() < 0.5) g.sound.play('cash');
        g.particles.emit(17.5, F + 2.2, BELT_Z + 0.5, 3, { colors: [0xffc83d, 0xfff1a8], speed: 1.5, up: 2, life: 0.5, size: 0.08 });
        m.removeFromParent();
        this.cakes.splice(i, 1);
      }
    }
    this.updateRegisterSign();
    if (this.over || this.s.state !== 'playing') return;
    // pads: the gold collect pad and the buy pads
    const p = this.player.body.pos;
    const grounded = this.player.body.onGround && Math.abs(p.y - F - 1) < 0.3;
    let on = null;
    if (grounded) {
      if (Math.abs(p.x - COLLECT.x - 0.5) < 1.5 && Math.abs(p.z - COLLECT.z - 0.5) < 1.5) on = 'collect';
      for (const [key, pad] of this.pads) if (Math.abs(p.x - pad.x - 0.5) < 1.3 && Math.abs(p.z - pad.z - 0.5) < 1.3) on = key;
    }
    if (on === 'collect' && this.register > 0) {
      this.cash += this.register;
      g.sound.play('cash');
      g.particles.emit(p.x, p.y + 1, p.z, 12, { colors: [0xffc83d, 0xfff1a8, 0x4ade80], speed: 2, up: 3, life: 0.6, size: 0.1 });
      this.register = 0;
    }
    if (on && on !== 'collect' && on !== this.onPad) this.buy(this.pads.get(on));
    this.onPad = on;
  }

  updateRegisterSign(force = false) {
    const v = Math.floor(this.register);
    if (!force && v === this.regShown) return;
    if (!force && this.clock - (this.regAt || 0) < 0.25) return;
    this.regShown = v;
    this.regAt = this.clock;
    disposeSprite(this.regSign);
    this.regSign = makeTextSprite(`Collect $${v}`, { height: 0.4, px: 50, weight: 700, bg: 'rgba(202,138,4,0.92)' });
    this.regSign.position.set(COLLECT.x + 0.5, F + 2.5, COLLECT.z + 0.5);
    this.scene.add(this.regSign);
  }

  hud(info) {
    const next = this.available().filter((it) => it.price > 0).sort((a, b) => a.price - b.price)[0];
    info.objective = this.owned.size === 0 ? 'Step on the glowing pad to start' : next ? `Next: ${next.name} ($${next.price})` : 'Grow your bakery!';
    info.timer = null;
    info.elapsed = this.clock;
    info.badges = [
      { icon: 'coin', text: `$${this.cash}`, color: '#16a34a' },
      { icon: 'cake', text: `Register $${Math.floor(this.register)}`, color: '#ca8a04' },
      { icon: 'star', text: `${this.owned.size}/${ITEMS.length} built`, color: '#db2777' },
    ];
    const target = next || ITEMS[ITEMS.length - 1];
    if (target.price) info.bar = { label: `${target.name}`, value: Math.min(1, this.cash / target.price), color: '#22c55e' };
    return info;
  }

  dispose() {
    for (const k of this.cakes) k.mesh.removeFromParent();
    this.cakes = [];
    for (const key of [...this.pads.keys()]) this.removePad(key);
    disposeSprite(this.regSign);
    disposeSprite(this.bigSign);
    super.dispose();
  }
}

function lampPostW(w, x, y, z) {
  w.set(x, y, z, B.LOG);
  w.set(x, y + 1, z, B.LOG);
  w.set(x, y + 2, z, B.LAMP);
}

registerMinigame('tycoon', CupcakeTycoon);
