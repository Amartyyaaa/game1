// Gem Mine: dig into a huge block of stone. Ores and gems go in your
// backpack; sell them at the surface, buy a better pickaxe and a bigger
// backpack, and dig all the way down to the Crystal Core (it needs a strong
// pickaxe). Hold the mouse on a block (or hold F / the Mine button) to dig.
// Press R to zip back up to the surface.
import * as THREE from 'three';
import { World, Builder } from '../../world/world.js';
import { B, BLOCKS } from '../../world/blocks.js';
import { Minigame } from '../minigame.js';
import { registerMinigame } from './index.js';
import { makeTextSprite, disposeSprite } from '../../engine/sprites.js';
import { raycast } from '../../world/raycast.js';

const M0 = 14, M1 = 41;      // the mine block spans x/z 14..41
const BOTTOM = 6, SURF = 40; // y range of the mine
const REACH = 5.5;

const ORES = {
  [B.COAL_ORE]: { name: 'Coal', value: 2, hard: 0.2 },
  [B.COPPER_ORE]: { name: 'Copper', value: 4, hard: 0.3 },
  [B.IRON_ORE]: { name: 'Iron', value: 8, hard: 0.5 },
  [B.GOLD_ORE]: { name: 'Gold', value: 15, hard: 0.6 },
  [B.RUBY_ORE]: { name: 'Ruby', value: 30, hard: 0.8 },
  [B.SAPPHIRE_ORE]: { name: 'Sapphire', value: 45, hard: 1 },
  [B.DIAMOND_ORE]: { name: 'Diamond', value: 80, hard: 1.4 },
};
const PICKS = [
  { name: 'Wooden pickaxe', speed: 1, price: 0 },
  { name: 'Stone pickaxe', speed: 1.8, price: 25 },
  { name: 'Iron pickaxe', speed: 3.2, price: 120 },
  { name: 'Diamond pickaxe', speed: 5.5, price: 400 },
];
const BAGS = [{ size: 10, price: 0 }, { size: 25, price: 20 }, { size: 60, price: 90 }, { size: 150, price: 300 }];
const CORE_LEVEL = 2; // the core needs the iron pickaxe (index 2) or better

export function makeGemMine() {
  const w = new World(56, 50, 64);
  const b = new Builder(w, 4242);
  const C = 27.5;
  // the surface island, then the block of rock underneath
  b.island(28, SURF, 30, 24, 6);
  for (let y = BOTTOM - 1; y < SURF; y++)
    for (let z = M0; z <= M1; z++)
      for (let x = M0; x <= M1; x++) {
        let id = y === BOTTOM - 1 ? B.BLACK : y >= SURF - 3 ? B.DIRT : B.STONE;
        if (id === B.STONE) {
          const r = b.rand();
          const depth = SURF - y;
          const table = depth < 10 ? [[B.COAL_ORE, 0.03], [B.COPPER_ORE, 0.02]]
            : depth < 20 ? [[B.COAL_ORE, 0.02], [B.COPPER_ORE, 0.02], [B.IRON_ORE, 0.022], [B.GOLD_ORE, 0.007]]
              : depth < 28 ? [[B.IRON_ORE, 0.02], [B.GOLD_ORE, 0.016], [B.RUBY_ORE, 0.011], [B.SAPPHIRE_ORE, 0.005]]
                : [[B.GOLD_ORE, 0.015], [B.RUBY_ORE, 0.013], [B.SAPPHIRE_ORE, 0.011], [B.DIAMOND_ORE, 0.009]];
          let acc = 0;
          for (const [ore, p] of table) {
            acc += p;
            if (r < acc) { id = ore; break; }
          }
        }
        w.set(x, y, z, id);
      }
  // grow ores into little veins
  for (let pass = 0; pass < 2; pass++)
    for (let y = BOTTOM; y < SURF - 3; y++)
      for (let z = M0 + 1; z < M1; z++)
        for (let x = M0 + 1; x < M1; x++) {
          const id = w.get(x, y, z);
          if (!ORES[id] || b.rand() > 0.35) continue;
          const [dx, dy, dz] = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]][Math.floor(b.rand() * 6)];
          if (w.get(x + dx, y + dy, z + dz) === B.STONE) w.set(x + dx, y + dy, z + dz, id);
        }
  // caves with glowing crystals, and some lava deep down
  for (let k = 0; k < 12; k++) {
    const cx = b.ri(M0 + 4, M1 - 4), cy = b.ri(BOTTOM + 4, SURF - 8), cz = b.ri(M0 + 4, M1 - 4), r = 1.6 + b.rand() * 1.8;
    for (let y = Math.floor(cy - r); y <= cy + r; y++)
      for (let z = Math.floor(cz - r); z <= cz + r; z++)
        for (let x = Math.floor(cx - r); x <= cx + r; x++)
          if ((x - cx) ** 2 + (y - cy) ** 2 * 1.6 + (z - cz) ** 2 <= r * r) w.set(x, y, z, B.AIR);
    if (w.get(cx, Math.floor(cy - r) - 0, cz) && !w.get(cx, Math.floor(cy - r) + 1, cz)) w.set(cx, Math.floor(cy - r) + 1, cz, B.CRYSTAL);
    else w.set(cx, Math.ceil(cy + r), cz, B.LAMP);
  }
  for (let k = 0; k < 7; k++) {
    const cx = b.ri(M0 + 3, M1 - 3), cy = b.ri(BOTTOM + 2, 16), cz = b.ri(M0 + 3, M1 - 3);
    for (let y = cy; y <= cy + 1; y++) for (let z = cz - 1; z <= cz + 1; z++) for (let x = cx - 1; x <= cx + 1; x++) if (b.rand() < 0.8) w.set(x, y, z, B.LAVA);
  }
  // the Crystal Core at the bottom
  for (let y = BOTTOM; y <= BOTTOM + 2; y++) for (let z = 27; z <= 29; z++) for (let x = 26; x <= 28; x++) w.set(x, y, z, B.CRYSTAL);
  // the entrance shaft, with vines to climb out
  for (let y = 26; y <= SURF; y++)
    for (let z = 26; z <= 29; z++)
      for (let x = 26; x <= 29; x++) w.set(x, y, z, x === 26 && y > 26 ? B.VINE : B.AIR);
  for (const [x, z] of [[25, 25], [30, 25], [25, 30], [30, 30]]) { w.set(x, SURF + 1, z, B.LOG); w.set(x, SURF + 2, z, B.LAMP); }
  // the shop on the east side: three pads and a stall behind them
  const pads = { sell: { x: 46, z: 24, id: B.GREEN }, pick: { x: 46, z: 30, id: B.BLUE }, bag: { x: 46, z: 36, id: B.PURPLE } };
  for (const p of Object.values(pads)) b.box(p.x - 1, SURF, p.z - 1, p.x + 1, SURF, p.z + 1, p.id);
  b.box(49, SURF + 1, 21, 49, SURF + 3, 39, B.PLANKS);
  b.box(47, SURF + 4, 20, 50, SURF + 4, 40, B.ORANGE);
  for (const z of [21, 39]) b.box(47, SURF + 1, z, 47, SURF + 3, z, B.LOG);
  b.set(49, SURF + 3, 30, B.LAMP);
  b.sprinkle(0, 0, 55, 63, 0.2);
  return {
    world: w, rules: {}, theme: 'day',
    minigame: { type: 'mine', pads, spawn: { x: 30.5, z: 40.5 } },
  };
}

// a crack overlay that darkens as a block is mined
function crackBox() {
  const geo = new THREE.BoxGeometry(1.01, 1.01, 1.01);
  const mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false });
  const m = new THREE.Mesh(geo, mat);
  m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 })));
  m.renderOrder = 7;
  return m;
}

class GemMine extends Minigame {
  constructor(s, cfg) {
    super(s, cfg);
    this.objective = { type: 'custom', text: 'Dig down to the Crystal Core' };
    this.actionLabel = 'Mine';
    this.hint = 'Hold the mouse on a block to dig · R: back to the surface · Esc: menu';
    this.cash = 0;
    this.pickLvl = 0;
    this.bag = 0;
    this.pack = new Map();
    this.packCount = 0;
    this.target = null;
    this.progress = 0;
    this.chipT = 0;
    this.onPad = null;
    this.signs = {};
  }

  start() {
    const g = this.g;
    this.cursor = crackBox();
    this.cursor.visible = false;
    this.scene.add(this.cursor);
    this.light = new THREE.PointLight(0xfff1d6, 3.2, 12, 1.6);
    this.light.position.set(0, 1.6, 0);
    g.avatar.root.add(this.light);
    this.toSurface();
    this.makeSigns();
    this.announce('Gem Mine', { sub: 'Hold the mouse on a block to dig. Sell gems at the shop, upgrade, and reach the Crystal Core!', duration: 3.6 });
  }

  toSurface() {
    const sp = this.cfg.spawn;
    this.player.teleport(sp.x, SURF + 1, sp.z, Math.PI);
    this.g.cam.yaw = 0;
    this.g.cam.snapTo(this.player.body.pos);
  }

  makeSigns() {
    const pads = this.cfg.pads;
    const next = (arr, i) => arr[i + 1];
    const texts = {
      sell: 'SELL your gems',
      pick: next(PICKS, this.pickLvl) ? `${next(PICKS, this.pickLvl).name} · $${next(PICKS, this.pickLvl).price}` : 'Best pickaxe!',
      bag: next(BAGS, this.bag) ? `Backpack ${next(BAGS, this.bag).size} · $${next(BAGS, this.bag).price}` : 'Biggest backpack!',
    };
    for (const [k, p] of Object.entries(pads)) {
      disposeSprite(this.signs[k]);
      const sp = makeTextSprite(texts[k], { height: 0.36, px: 48, weight: 700, bg: { sell: 'rgba(21,128,61,0.88)', pick: 'rgba(29,78,216,0.88)', bag: 'rgba(109,40,217,0.88)' }[k] });
      sp.position.set(p.x + 0.5, SURF + 2.4, p.z + 0.5);
      this.scene.add(sp);
      this.signs[k] = sp;
    }
  }

  hardness(id, y) {
    if (id === B.BLACK && y < BOTTOM) return Infinity;
    const depth = SURF - y;
    let h = depth < 10 ? 0.4 : depth < 20 ? 0.75 : depth < 28 ? 1.2 : 1.8;
    if (id === B.DIRT || id === B.GRASS) h = 0.25;
    if (ORES[id]) h += ORES[id].hard;
    if (id === B.CRYSTAL) h = 7;
    if (id === B.LAVA || id === B.VINE || BLOCKS[id]?.shape === 'plant') h = 0.15;
    return h / PICKS[this.pickLvl].speed;
  }

  /**
   * The block being aimed at: the one under the mouse cursor if it is in
   * reach, otherwise the first block straight ahead of your eyes in the
   * direction the camera looks (F, touch, or when the mouse misses).
   */
  aim() {
    const inp = this.g.input;
    const mouse = !inp.locked && !this.g.isTouch && !inp.isDown('KeyF') && !inp.touch.action && inp.mouse.inside;
    if (mouse) {
      const h = this.pick(inp.mouse.x, inp.mouse.y, REACH);
      if (h) return h;
    }
    const f = this.g.cam.forward(this._f || (this._f = new THREE.Vector3()));
    const p = this.player.body.pos;
    return raycast(this.world, p.x, p.y + 1.45, p.z, f.x, f.y, f.z, REACH) || null;
  }

  update(dt) {
    const g = this.g;
    if (this.over || this.s.state !== 'playing') {
      if (this.cursor) this.cursor.visible = false;
      return;
    }
    const hit = this.aim();
    const minable = hit && hit.y >= BOTTOM - 1 && !(hit.id === B.BLACK && hit.y < BOTTOM) && BLOCKS[hit.id]?.group !== 'water';
    this.cursor.visible = !!minable;
    if (minable) this.cursor.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    const holding = g.input.actionHeld();
    if (minable && holding) {
      const key = `${hit.x},${hit.y},${hit.z}`;
      if (key !== this.target) {
        this.target = key;
        this.progress = 0;
      }
      if (hit.id === B.CRYSTAL && hit.y < BOTTOM + 3 && this.pickLvl < CORE_LEVEL) {
        if (!this.warned) {
          this.warned = true;
          this.announce('Too hard!', { color: '#c084fc', sub: 'The Crystal Core needs an Iron pickaxe or better', duration: 2.2 });
          g.sound.play('error');
        }
      } else {
        const hard = this.hardness(hit.id, hit.y);
        this.progress += dt / hard;
        this.chipT -= dt;
        if (this.chipT <= 0) {
          this.chipT = 0.13;
          g.sound.play('mine');
          g.avatar.swing(0.22);
          const c = BLOCKS[hit.id]?.color ?? 0x888888;
          g.particles.emit(hit.x + 0.5 + hit.nx * 0.55, hit.y + 0.5 + hit.ny * 0.55, hit.z + 0.5 + hit.nz * 0.55, 2, { colors: [c, 0x6b7280], speed: 1.8, up: 1.4, life: 0.4, size: 0.09, gravity: 12 });
        }
        if (this.progress >= 1) this.dig(hit);
      }
    } else {
      this.progress = Math.max(0, this.progress - dt * 2);
      this.warned = false;
    }
    this.cursor.material.opacity = Math.min(0.75, this.progress * 0.75);

    // shop pads
    const p = this.player.body.pos;
    let on = null;
    if (this.player.body.onGround && Math.abs(p.y - SURF - 1) < 0.2) {
      for (const [k, pad] of Object.entries(this.cfg.pads)) if (Math.abs(p.x - pad.x - 0.5) < 1.6 && Math.abs(p.z - pad.z - 0.5) < 1.6) on = k;
    }
    if (on && on !== this.onPad) this.usePad(on);
    this.onPad = on;
  }

  dig(hit) {
    const g = this.g;
    this.progress = 0;
    this.target = null;
    this.world.set(hit.x, hit.y, hit.z, B.AIR);
    g.sound.play('crack');
    const c = BLOCKS[hit.id]?.color ?? 0x888888;
    g.particles.emit(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, 10, { colors: [c, 0x9ca3af], speed: 2.5, up: 2, life: 0.6, size: 0.15, gravity: 12 });
    if (hit.id === B.CRYSTAL && hit.y < BOTTOM + 3) {
      this.finish({ won: true, title: 'You reached the Crystal Core!', subtitle: `With the ${PICKS[this.pickLvl].name.toLowerCase()} and $${this.cash} in the bank`, stats: [['Gems carried', this.packCount]] });
      return;
    }
    const ore = ORES[hit.id];
    if (!ore) return;
    const cap = BAGS[this.bag].size;
    if (this.packCount >= cap) {
      g.ui.toast('Backpack full! Sell your gems at the surface (press R)', 'warn');
      g.sound.play('error');
      return;
    }
    this.pack.set(hit.id, (this.pack.get(hit.id) || 0) + 1);
    this.packCount++;
    g.sound.play('coin');
    if (ore.value >= 30) {
      g.ui.toast(`${ore.name}! Worth $${ore.value}`, 'good');
      g.particles.emit(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, 16, { colors: [c, 0xffffff], speed: 3, up: 3, life: 0.7, size: 0.1 });
    }
  }

  usePad(k) {
    const g = this.g;
    if (k === 'sell') {
      let total = 0;
      for (const [id, n] of this.pack) total += ORES[id].value * n;
      if (!total) { g.ui.toast('Your backpack is empty. Go dig!'); return; }
      this.cash += total;
      this.pack.clear();
      this.packCount = 0;
      g.sound.play('cash');
      this.announce(`+$${total}`, { color: '#4ade80', sub: 'Sold!', duration: 1.4 });
      return;
    }
    const list = k === 'pick' ? PICKS : BAGS;
    const lvl = k === 'pick' ? this.pickLvl : this.bag;
    const next = list[lvl + 1];
    if (!next) { g.ui.toast('Already the best!'); return; }
    if (this.cash < next.price) {
      g.sound.play('error');
      g.ui.toast(`You need $${next.price - this.cash} more`, 'warn');
      return;
    }
    this.cash -= next.price;
    if (k === 'pick') this.pickLvl++;
    else this.bag++;
    g.sound.play('buy');
    this.announce(k === 'pick' ? next.name : `Backpack holds ${next.size}`, { color: '#93c5fd', sub: 'Upgraded!', duration: 1.6 });
    this.makeSigns();
  }

  onDeath(reason) {
    const g = this.g;
    if (reason === 'lava') {
      // a dip in lava burns half of what you carry
      let lost = 0;
      for (const [id, n] of this.pack) {
        const keep = Math.floor(n / 2);
        lost += n - keep;
        if (keep) this.pack.set(id, keep); else this.pack.delete(id);
      }
      this.packCount -= lost;
      g.sound.play('die');
      g.ui.toast(lost ? `Ouch, lava! You dropped ${lost} gems` : 'Ouch, lava!', 'warn');
    }
    this.toSurface();
    return true;
  }

  hud(info) {
    const depth = Math.max(0, Math.round(SURF + 1 - this.player.body.pos.y));
    info.objective = depth > 0 ? `Depth ${depth} m · dig to the core!` : 'Dig to the Crystal Core';
    info.timer = null;
    info.badges = [
      { icon: 'coin', text: `$${this.cash}`, color: '#16a34a' },
      { icon: 'gem', text: `Bag ${this.packCount}/${BAGS[this.bag].size}`, color: this.packCount >= BAGS[this.bag].size ? '#dc2626' : '#7c3aed' },
      { icon: 'pick', text: PICKS[this.pickLvl].name.split(' ')[0], color: '#2563eb' },
    ];
    if (this.progress > 0.02) info.bar = { label: 'Digging...', value: this.progress, color: '#f59e0b' };
    return info;
  }

  dispose() {
    if (this.cursor) {
      this.cursor.removeFromParent();
      this.cursor.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    }
    this.light?.removeFromParent();
    for (const s of Object.values(this.signs)) disposeSprite(s);
    super.dispose();
  }
}

registerMinigame('mine', GemMine);
