// Disaster Isle: a little village island hit by five disasters in a random
// order: a meteor shower, a tornado, a lightning storm, an earthquake and
// acid rain. Everyone has three hearts. Dodge, hide and climb to survive
// all five. The island stays broken as the disasters pile up.
import * as THREE from 'three';
import { World, Builder } from '../../world/world.js';
import { B, BLOCKS, SOLID } from '../../world/blocks.js';
import { Minigame, ordinal } from '../minigame.js';
import { registerMinigame } from './index.js';
import { goTo, botNames } from '../bots.js';

const C = 36, TOP = 14, R = 26;
const BOTS = 7, HEARTS = 3, ROUND = 25;
const DISASTERS = ['meteor', 'tornado', 'lightning', 'quake', 'acid'];
const INFO = {
  meteor: { name: 'METEOR SHOWER', color: '#ff9b54', tip: 'Red circles show where meteors land. Get out of the way!' },
  tornado: { name: 'TORNADO', color: '#e2e8f0', tip: 'Run from the twister or it flings you away!' },
  lightning: { name: 'LIGHTNING STORM', color: '#9cc9ff', tip: 'A glowing circle under you means: move!' },
  quake: { name: 'EARTHQUAKE', color: '#e8b57a', tip: 'Buildings crumble. Stay out in the open!' },
  acid: { name: 'ACID RAIN', color: '#b6f05a', tip: 'Get under a roof, quick!' },
};
// blocks a tornado can rip up
const LOOSE = new Set([B.LEAVES, B.PLANKS, B.GLASS, B.RED, B.ORANGE, B.LOG, B.TALL_GRASS, B.FLOWER_RED, B.FLOWER_YELLOW, B.FLOWER_BLUE, B.MUSHROOM, B.BRICK, B.WHITE]);

function lampPost(b, x, y, z, h = 2) {
  for (let i = 0; i < h; i++) b.set(x, y + i, z, B.LOG);
  b.set(x, y + h, z, B.LAMP);
}

export function makeDisasterIsle() {
  const w = new World(72, 54, 72);
  const b = new Builder(w, 1234);
  b.island(C, TOP, C, R, 14);
  for (let s = -R; s <= R; s++)
    for (let o = -1; o <= 1; o++) {
      if (w.get(C + o, TOP, C + s) === B.GRASS) w.set(C + o, TOP, C + s, B.STONE);
      if (w.get(C + s, TOP, C + o) === B.GRASS) w.set(C + s, TOP, C + o, B.STONE);
    }
  const houses = [];
  const house = (cx, cz, wall, roof) => {
    const doorOnX = Math.abs(C - cx) >= Math.abs(C - cz);
    const dsx = Math.sign(C - cx), dsz = Math.sign(C - cz);
    b.box(cx - 3, TOP, cz - 3, cx + 3, TOP, cz + 3, B.PLANKS);
    for (let y = TOP + 1; y <= TOP + 4; y++)
      for (let z = cz - 3; z <= cz + 3; z++)
        for (let x = cx - 3; x <= cx + 3; x++) {
          const edge = x === cx - 3 || x === cx + 3 || z === cz - 3 || z === cz + 3;
          if (!edge) continue;
          const corner = (x === cx - 3 || x === cx + 3) && (z === cz - 3 || z === cz + 3);
          w.set(x, y, z, corner ? B.LOG : (y === TOP + 2 && (x === cx || z === cz) ? B.GLASS : wall));
        }
    const dx = doorOnX ? cx + 3 * dsx : cx, dz = doorOnX ? cz : cz + 3 * dsz;
    w.set(dx, TOP + 1, dz, B.AIR);
    w.set(dx, TOP + 2, dz, B.AIR);
    for (let k = 0; k < 4; k++) b.box(cx - 4 + k, TOP + 5 + k, cz - 4 + k, cx + 4 - k, TOP + 5 + k, cz + 4 - k, roof);
    w.set(cx, TOP + 4, cz, B.LAMP);
    houses.push({
      x0: cx - 2, x1: cx + 3, z0: cz - 2, z1: cz + 3,
      inside: { x: cx + 0.5, z: cz + 0.5 },
      door: { x: dx + 0.5 + (doorOnX ? dsx * 1.6 : 0), z: dz + 0.5 + (doorOnX ? 0 : dsz * 1.6) },
    });
  };
  house(23, 23, B.PLANKS, B.RED);
  house(49, 23, B.BRICK, B.ORANGE);
  house(23, 49, B.WHITE, B.BLUE);
  house(49, 49, B.PLANKS, B.GREEN);
  // a lookout tower with vines to climb
  b.box(C - 1, TOP + 1, 12, C + 1, TOP + 11, 14, B.STONE);
  b.box(C - 2, TOP + 12, 11, C + 2, TOP + 12, 15, B.PLANKS);
  for (let y = TOP + 1; y <= TOP + 11; y++) w.set(C, y, 15, B.VINE);
  lampPost(b, C - 2, TOP + 13, 11, 1);
  lampPost(b, C + 2, TOP + 13, 15, 1);
  // a pond
  for (let z = 52; z <= 60; z++)
    for (let x = C - 5; x <= C + 5; x++) {
      const r = Math.hypot(x - C, z - 56);
      if (r <= 3.8 && w.get(x, TOP, z)) { w.set(x, TOP, z, B.WATER); w.set(x, TOP - 1, z, B.WATER); }
      else if (r <= 4.8 && w.get(x, TOP, z) === B.GRASS) w.set(x, TOP, z, B.SAND);
    }
  for (let i = 0, placed = 0; i < 300 && placed < 16; i++) {
    const x = b.ri(C - R + 4, C + R - 4), z = b.ri(C - R + 4, C + R - 4);
    if (Math.hypot(x - C, z - C) > R - 4) continue;
    let ok = true;
    for (let dz = -2; dz <= 2 && ok; dz++) for (let dx = -2; dx <= 2; dx++) if (w.get(x + dx, TOP, z + dz) !== B.GRASS || w.get(x + dx, TOP + 1, z + dz)) { ok = false; break; }
    if (!ok) continue;
    b.tree(x, TOP + 1, z, 3 + (i % 2));
    placed++;
  }
  b.sprinkle(0, 0, 71, 71, 0.15);
  return { world: w, rules: {}, theme: 'day', minigame: { type: 'disaster', houses } };
}

const rand = (a, b) => a + Math.random() * (b - a);

// --------------------------------------------------------------- effects
const METEOR_GEO = new THREE.IcosahedronGeometry(0.75, 1);
const RING_GEO = new THREE.RingGeometry(0.75, 1, 32);
RING_GEO.rotateX(-Math.PI / 2);

function ringMarker(color) {
  const m = new THREE.Mesh(RING_GEO, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  m.renderOrder = 6;
  return m;
}

function boltMesh(x, y0, y1, z) {
  const pts = [];
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const j = i === 0 || i === n ? 0 : 1.2;
    pts.push(new THREE.Vector3(x + (Math.random() - 0.5) * j, y0 + (y1 - y0) * t, z + (Math.random() - 0.5) * j));
  }
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.13, 5, false);
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3.3, 4.2), toneMapped: false, transparent: true });
  return new THREE.Mesh(geo, mat);
}

function tornadoMesh() {
  const g = new THREE.Group();
  const uniforms = { uTime: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; varying vec2 vUv;
      void main() {
        float s = sin(vUv.x * 6.2832 * 7.0 + vUv.y * 9.0 - uTime * 9.0) * 0.5 + 0.5;
        float s2 = sin(vUv.x * 6.2832 * 3.0 - vUv.y * 5.0 - uTime * 5.0) * 0.5 + 0.5;
        float a = (0.25 + 0.55 * s * s2) * smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y));
        gl_FragColor = vec4(vec3(0.78, 0.8, 0.84) * (0.8 + 0.4 * s), a * 0.85);
        #include <colorspace_fragment>
      }`,
  });
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 0.9, 26, 32, 8, true), mat);
  cone.position.y = 13;
  g.add(cone);
  const debris = [];
  const dm = new THREE.MeshStandardMaterial({ color: 0x7a5a3a, roughness: 0.9 });
  for (let i = 0; i < 14; i++) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), dm);
    d.userData = { r: rand(1.5, 4.5), h: rand(1, 14), a: rand(0, 6.28), sp: rand(2, 5) };
    g.add(d);
    debris.push(d);
  }
  g.userData = { uniforms, debris };
  return g;
}

function disposeTree(o) {
  o.removeFromParent();
  o.traverse((c) => {
    if (c.isMesh) {
      if (c.geometry !== METEOR_GEO && c.geometry !== RING_GEO) c.geometry.dispose();
      c.material.dispose();
    }
  });
}

class DisasterIsle extends Minigame {
  constructor(s, cfg) {
    super(s, cfg);
    this.objective = { type: 'custom', text: 'Survive 5 disasters' };
    this.hint = 'Esc: menu';
    this.noReset = true;
    this.houses = cfg.houses || [];
    this.order = [...DISASTERS].sort(() => Math.random() - 0.5);
    this.index = -1;
    this.phase = 'intro';
    this.phaseT = 4.5;
    this.hearts = HEARTS;
    this.inv = 0;
    this.meteors = [];
    this.strikes = [];
    this.debris = [];
    this.tornado = null;
    this.spawnT = 0;
    this.acid = 0;
    this.spawnPt = { x: C + 0.5, y: TOP + 1, z: C + 0.5 };
  }

  start() {
    const names = botNames(BOTS);
    for (let k = 0; k < BOTS; k++) {
      const a = (k / BOTS) * Math.PI * 2;
      const bot = this.spawnBot({ name: names[k] });
      Object.assign(bot.state, { hearts: HEARTS, inv: 0, skill: rand(0.45, 0.95), acid: 0, t: 0 });
      bot.place(C + Math.cos(a) * 6, TOP + 1, C + Math.sin(a) * 6, a);
    }
    this.player.teleport(this.spawnPt.x, this.spawnPt.y, this.spawnPt.z + 3, Math.PI);
    this.announce('Disaster Isle', { sub: 'Survive 5 disasters. You have 3 hearts.', duration: 3.2 });
  }

  get disaster() { return this.order[this.index]; }

  survivors() {
    const out = [];
    if (this.s.state === 'playing') out.push({ ctrl: this.player, avatar: this.g.avatar, isPlayer: true });
    for (const b of this.bots) if (b.alive) out.push({ ctrl: b.ctrl, avatar: b.avatar, bot: b });
    return out;
  }

  /** Height of the ground (top solid block + 1) at a column, or -1. */
  groundY(x, z) {
    const fx = Math.floor(x), fz = Math.floor(z);
    for (let y = 50; y > 0; y--) if (SOLID[this.world.get(fx, y, fz)]) return y + 1;
    return -1;
  }

  hurt(o, knock = null) {
    const g = this.g;
    if (o.isPlayer) {
      if (this.inv > 0 || this.s.state !== 'playing' || this.over) return;
      this.hearts--;
      this.inv = 1.6;
      g.sound.play('hurt');
      g.cam.shake = 0.5;
      if (knock) this.player.impulse(knock.x, knock.y, knock.z, 0.4);
      if (this.hearts <= 0) {
        const place = this.botsAlive + 1;
        this.finish({ won: false, title: 'Knocked out!', subtitle: `You survived ${Math.max(0, this.index)} of 5 disasters and placed ${ordinal(place)}`, reward: Math.max(0, this.index) * 3 });
      }
      return;
    }
    const st = o.bot.state;
    if (st.inv > 0) return;
    st.hearts--;
    st.inv = 1.6;
    if (knock) o.ctrl.impulse(knock.x, knock.y, knock.z, 0.4);
    if (st.hearts <= 0) {
      o.bot.eliminate(g.particles, g.sound);
      g.ui.toast(`${o.bot.name} is out!`);
    }
  }

  // --------------------------------------------------------- the phases
  nextDisaster() {
    this.index++;
    if (this.index >= this.order.length) {
      this.finish({ won: true, title: 'Disaster survivor!', subtitle: `You survived all 5 disasters with ${this.hearts} heart${this.hearts === 1 ? '' : 's'} left`, stats: [['Survivors', this.botsAlive + 1]] });
      return;
    }
    const d = INFO[this.disaster];
    this.phase = 'warn';
    this.phaseT = 3.2;
    this.announce(d.name, { color: d.color, sub: d.tip, duration: 3.2 });
    this.g.sound.play('alarm');
    if (this.disaster === 'lightning' || this.disaster === 'acid') {
      this.g.renderer.setTheme('storm');
      if (this.disaster === 'acid') this.g.renderer.ambient.setMode('acid');
    }
  }

  begin() {
    this.phase = 'active';
    this.phaseT = ROUND;
    this.spawnT = 0;
    if (this.disaster === 'tornado') {
      this.tornado = tornadoMesh();
      const a = Math.random() * Math.PI * 2;
      this.tornado.position.set(C + Math.cos(a) * 20, TOP - 1, C + Math.sin(a) * 20);
      this.tornado.userData.goal = { x: C, z: C };
      this.scene.add(this.tornado);
      this.g.sound.play('wind');
    }
    if (this.disaster === 'quake') this.g.sound.play('rumble');
  }

  end() {
    if (this.tornado) {
      disposeTree(this.tornado);
      this.tornado = null;
    }
    if (this.disaster === 'lightning' || this.disaster === 'acid') this.g.renderer.setTheme('day');
    this.phase = 'rest';
    this.phaseT = 5;
    if (this.s.state === 'playing') {
      this.announce('Survived!', { color: '#4ade80', sub: `${this.index + 1} of 5 done · ${this.botsAlive + 1} survivors`, duration: 2.4 });
      this.g.sound.play('checkpoint');
    }
  }

  // -------------------------------------------------------- disasters
  spawnMeteor() {
    const surv = this.survivors();
    let tx, tz;
    if (Math.random() < 0.35 && surv.length) {
      const o = surv[Math.floor(Math.random() * surv.length)].ctrl.body.pos;
      tx = o.x + rand(-1.5, 1.5);
      tz = o.z + rand(-1.5, 1.5);
    } else {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * (R - 2);
      tx = C + Math.cos(a) * r;
      tz = C + Math.sin(a) * r;
    }
    let ty = this.groundY(tx, tz);
    if (ty < 0) ty = TOP - 6;
    const t = rand(1.6, 2.2);
    const from = new THREE.Vector3(tx - rand(-8, 8), ty + 38, tz - rand(-8, 8));
    const mesh = new THREE.Mesh(METEOR_GEO, new THREE.MeshStandardMaterial({ color: 0x5a3a2a, emissive: 0xff6a1a, emissiveIntensity: 2.2, roughness: 0.8 }));
    mesh.position.copy(from);
    const marker = ringMarker(0xff3b30);
    marker.position.set(tx, ty + 0.03, tz);
    this.scene.add(mesh, marker);
    this.meteors.push({ mesh, marker, from, to: new THREE.Vector3(tx, ty, tz), t: 0, dur: t });
  }

  explode(p) {
    const g = this.g;
    const r = 1.9;
    for (let y = Math.floor(p.y - r); y <= Math.ceil(p.y + r); y++)
      for (let z = Math.floor(p.z - r); z <= Math.ceil(p.z + r); z++)
        for (let x = Math.floor(p.x - r); x <= Math.ceil(p.x + r); x++) {
          if (y <= 3 || (x + 0.5 - p.x) ** 2 + (y + 0.5 - p.y) ** 2 + (z + 0.5 - p.z) ** 2 > r * r) continue;
          if (this.world.get(x, y, z)) this.world.set(x, y, z, B.AIR);
        }
    g.particles.emit(p.x, p.y + 0.5, p.z, 26, { colors: [0xff6a1a, 0xffc145, 0xfff1a8], speed: 6, up: 5, life: 0.7, size: 0.2, gravity: 10 });
    g.particles.emit(p.x, p.y + 0.5, p.z, 14, { colors: [0x4b5563, 0x6b7280, 0x374151], speed: 3, up: 3, life: 1.3, size: 0.3, gravity: 2 });
    const me = this.player.body.pos;
    const dist = me.distanceTo(p);
    g.sound.play('explode', Math.max(0.2, 1.3 - dist / 30));
    if (dist < 14) g.cam.shake = Math.max(g.cam.shake, (14 - dist) / 14 * 0.6);
    for (const o of this.survivors()) {
      const q = o.ctrl.body.pos;
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, q.y + 0.8 - p.y, dz);
      if (d < 2.5) this.hurt(o, { x: (dx / (d || 1)) * 8, y: 7, z: (dz / (d || 1)) * 8 });
    }
  }

  spawnStrike() {
    const surv = this.survivors();
    let tx, tz;
    if (Math.random() < 0.45 && surv.length) {
      const o = surv[Math.floor(Math.random() * surv.length)].ctrl.body.pos;
      tx = o.x + rand(-0.8, 0.8);
      tz = o.z + rand(-0.8, 0.8);
    } else {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * (R - 2);
      tx = C + Math.cos(a) * r;
      tz = C + Math.sin(a) * r;
    }
    const ty = this.groundY(tx, tz);
    if (ty < 0) return;
    const marker = ringMarker(0x9cc9ff);
    marker.position.set(tx, ty + 0.03, tz);
    this.scene.add(marker);
    this.strikes.push({ marker, x: tx, y: ty, z: tz, t: 1.1, bolt: null, boltT: 0 });
    this.g.sound.play('tick');
  }

  strike(s) {
    const g = this.g;
    s.bolt = boltMesh(s.x, s.y + 45, s.y, s.z);
    s.boltT = 0.25;
    this.scene.add(s.bolt);
    g.renderer.flash(1);
    const me = this.player.body.pos;
    const dist = Math.hypot(me.x - s.x, me.z - s.z);
    g.sound.play('thunder');
    if (dist < 10) g.cam.shake = Math.max(g.cam.shake, 0.4);
    const top = this.world.get(Math.floor(s.x), s.y - 1, Math.floor(s.z));
    if (top && top !== B.WATER) this.world.set(Math.floor(s.x), s.y - 1, Math.floor(s.z), B.BLACK);
    if (BLOCKS[this.world.get(Math.floor(s.x), s.y, Math.floor(s.z))]?.shape === 'plant') this.world.set(Math.floor(s.x), s.y, Math.floor(s.z), B.AIR);
    g.particles.emit(s.x, s.y + 0.2, s.z, 18, { colors: [0xffffff, 0x9cc9ff, 0xffe066], speed: 4, up: 4, life: 0.5, size: 0.12 });
    for (const o of this.survivors()) {
      const q = o.ctrl.body.pos;
      if (Math.hypot(q.x - s.x, q.z - s.z) < 1.9 && Math.abs(q.y - s.y) < 3) this.hurt(o, { x: 0, y: 6, z: 0 });
    }
  }

  quakeTick() {
    // a random block from a building falls
    for (let i = 0; i < 6; i++) {
      const x = Math.floor(rand(C - R, C + R)), z = Math.floor(rand(C - R, C + R)), y = Math.floor(rand(TOP + 1, TOP + 13));
      const id = this.world.get(x, y, z);
      if (!id || !SOLID[id] || BLOCKS[id].group !== 'solid') continue;
      this.world.set(x, y, z, B.AIR);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), new THREE.MeshStandardMaterial({ color: BLOCKS[id].color, roughness: 0.8 }));
      mesh.position.set(x + 0.5, y + 0.5, z + 0.5);
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.debris.push({ mesh, vy: 0, color: BLOCKS[id].color });
      return;
    }
  }

  // ------------------------------------------------------------ bots
  think(b, dt) {
    const st = b.state;
    const p = b.pos;
    st.inv -= dt;
    st.t -= dt;
    const active = this.phase === 'active' || this.phase === 'warn';
    const d = active ? this.disaster : null;
    let goal = st.goal;
    const inHouse = (h) => p.x >= h.x0 && p.x <= h.x1 && p.z >= h.z0 && p.z <= h.z1;
    if (d === 'acid') {
      st.house ||= this.houses.reduce((a, h) => (Math.hypot(h.inside.x - p.x, h.inside.z - p.z) < Math.hypot(a.inside.x - p.x, a.inside.z - p.z) ? h : a), this.houses[0]);
      const h = st.house;
      if (inHouse(h)) goal = h.inside;
      else goal = Math.hypot(h.door.x - p.x, h.door.z - p.z) > 0.8 && !st.atDoor ? h.door : h.inside;
      if (Math.hypot(h.door.x - p.x, h.door.z - p.z) < 0.8) st.atDoor = true;
    } else {
      st.house = null;
      st.atDoor = false;
      let flee = null;
      if (d === 'tornado' && this.tornado) {
        const t = this.tornado.position;
        if (Math.hypot(t.x - p.x, t.z - p.z) < 11) flee = t;
      } else if (d === 'meteor' || d === 'lightning') {
        for (const m of d === 'meteor' ? this.meteors : this.strikes) {
          const q = m.marker.position;
          if (Math.hypot(q.x - p.x, q.z - p.z) < 3.2 && Math.random() < st.skill + 0.2) { flee = q; break; }
        }
      }
      if (d === 'quake') {
        const h = this.houses.find(inHouse);
        if (h) flee = { x: h.inside.x, z: h.inside.z };
      }
      if (flee) {
        const dx = p.x - flee.x, dz = p.z - flee.z, l = Math.hypot(dx, dz) || 1;
        goal = { x: p.x + (dx / l) * 5, z: p.z + (dz / l) * 5 };
        const r = Math.hypot(goal.x - C, goal.z - C);
        if (r > R - 5) { goal.x = C + (goal.x - C) * (R - 5) / r; goal.z = C + (goal.z - C) * (R - 5) / r; }
        st.t = 0.6;
      } else if (!goal || st.t <= 0 || Math.hypot(goal.x - p.x, goal.z - p.z) < 1) {
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * (R - 7);
        goal = { x: C + Math.cos(a) * r, z: C + Math.sin(a) * r };
        st.t = rand(2.5, 5);
      }
    }
    st.goal = goal;
    goTo(b, this.world, goal.x, goal.z, dt, { safe: true, jumpGaps: true });
  }

  // ---------------------------------------------------------- the loop
  update(dt) {
    const g = this.g;
    this.updateBots(dt, (b, d) => this.think(b, d));
    this.updateEffects(dt);
    if (this.over) return;

    // flicker while invulnerable
    if (this.inv > 0) {
      this.inv -= dt;
      g.avatar.root.visible = this.inv <= 0 || Math.floor(this.inv * 12) % 2 === 0;
    }

    this.phaseT -= dt;
    if ((this.phase === 'intro' || this.phase === 'rest') && this.phaseT <= 0) this.nextDisaster();
    else if (this.phase === 'warn' && this.phaseT <= 0) this.begin();
    else if (this.phase === 'active') {
      this.spawnT -= dt;
      const d = this.disaster;
      if (d === 'meteor' && this.spawnT <= 0) { this.spawnMeteor(); this.spawnT = rand(0.3, 0.55); }
      if (d === 'lightning' && this.spawnT <= 0) { this.spawnStrike(); this.spawnT = rand(0.35, 0.7); }
      if (d === 'quake') {
        g.cam.shake = Math.max(g.cam.shake, 0.16);
        if (this.spawnT <= 0) { this.quakeTick(); this.spawnT = 0.1; }
        if (Math.random() < dt * 0.6) {
          g.sound.play('rumble');
          for (const o of this.survivors()) if (o.ctrl.body.onGround) o.ctrl.impulse(rand(-2, 2), 4, rand(-2, 2), 0.2);
        }
      }
      if (d === 'tornado') this.updateTornado(dt);
      if (d === 'acid') this.updateAcid(dt);
      if (this.phaseT <= 0) this.end();
    }

    // falling off the island costs a heart; you are put back in the middle
    for (const o of this.survivors()) {
      const q = o.ctrl.body.pos;
      if (q.y < TOP - 9) {
        this.hurt(o);
        if (o.isPlayer) {
          if (this.over) return;
          this.player.teleport(this.spawnPt.x, this.groundY(this.spawnPt.x, this.spawnPt.z) + 0.5, this.spawnPt.z);
          g.cam.snapTo(this.player.body.pos);
        } else if (o.bot.alive) {
          o.bot.place(C + rand(-3, 3), this.groundY(C, C) + 0.5, C + rand(-3, 3));
        }
      }
    }
  }

  updateTornado(dt) {
    const t = this.tornado;
    if (!t) return;
    const g = this.g;
    const u = t.userData;
    u.uniforms.uTime.value += dt;
    for (const d of u.debris) {
      const k = d.userData;
      k.a += dt * k.sp;
      d.position.set(Math.cos(k.a) * k.r, k.h + Math.sin(k.a * 2) * 0.5, Math.sin(k.a) * k.r);
      d.rotation.x += dt * 3;
      d.rotation.y += dt * 2;
    }
    // wander towards survivors, now and then picking a new goal
    const p = t.position;
    if (Math.hypot(u.goal.x - p.x, u.goal.z - p.z) < 2 || Math.random() < dt * 0.25) {
      const surv = this.survivors();
      const o = surv[Math.floor(Math.random() * surv.length)];
      u.goal = o && Math.random() < 0.6 ? { x: o.ctrl.body.pos.x, z: o.ctrl.body.pos.z } : { x: C + rand(-R + 5, R - 5), z: C + rand(-R + 5, R - 5) };
    }
    const dx = u.goal.x - p.x, dz = u.goal.z - p.z, l = Math.hypot(dx, dz) || 1;
    p.x += (dx / l) * 3.6 * dt;
    p.z += (dz / l) * 3.6 * dt;
    const gy = this.groundY(p.x, p.z);
    p.y += ((gy > 0 ? gy - 1 : TOP - 1) - p.y) * Math.min(1, dt * 3);
    if (Math.random() < dt * 30) g.particles.emit(p.x + rand(-1.5, 1.5), p.y + rand(0, 2), p.z + rand(-1.5, 1.5), 1, { colors: [0x9ca3af, 0x78716c], speed: 3, up: 3, life: 0.8, size: 0.16, gravity: -2 });
    // rip up loose blocks
    if (Math.random() < dt * 12) {
      const x = Math.floor(p.x + rand(-2.5, 2.5)), z = Math.floor(p.z + rand(-2.5, 2.5)), y = Math.floor(p.y + rand(0, 7));
      const id = this.world.get(x, y, z);
      if (LOOSE.has(id)) {
        this.world.set(x, y, z, B.AIR);
        g.particles.emit(x + 0.5, y + 0.5, z + 0.5, 4, { colors: [BLOCKS[id].color], speed: 4, up: 6, life: 1, size: 0.2, gravity: 2 });
      }
    }
    // pull, lift and fling
    for (const o of this.survivors()) {
      const q = o.ctrl.body.pos;
      const ox = p.x - q.x, oz = p.z - q.z, d = Math.hypot(ox, oz);
      if (d < 10 && q.y < p.y + 18) {
        const k = (10 - d) / 10;
        o.ctrl.force.x += (ox / (d || 1)) * 16 * k;
        o.ctrl.force.z += (oz / (d || 1)) * 16 * k;
        if (d < 3.2) o.ctrl.force.y += 42;
        if (d < 2.2 && !(o.isPlayer ? this.inv > 0 : o.bot.state.inv > 0)) {
          const a = Math.random() * Math.PI * 2;
          this.hurt(o, { x: Math.cos(a) * 11, y: 13, z: Math.sin(a) * 11 });
          g.sound.play('whoosh');
        }
      }
    }
  }

  updateAcid(dt) {
    const g = this.g;
    this.acidT = (this.acidT || 0) - dt;
    if (this.acidT > 0) return;
    this.acidT = 0.25;
    for (const o of this.survivors()) {
      const q = o.ctrl.body.pos;
      let covered = false;
      for (let y = Math.floor(q.y + 2); y < 52 && !covered; y++) if (SOLID[this.world.get(Math.floor(q.x), y, Math.floor(q.z))]) covered = true;
      const key = o.isPlayer ? this : o.bot.state;
      if (covered) {
        key.acid = Math.max(0, (key.acid || 0) - 0.25);
        continue;
      }
      key.acid = (key.acid || 0) + 0.25;
      if (Math.random() < 0.6) g.particles.emit(q.x, q.y + 1.8, q.z, 2, { colors: [0xa3e635, 0xd9f99d], speed: 1, up: 1, life: 0.4, size: 0.1, gravity: 3 });
      if (key.acid >= 2) {
        key.acid = 0;
        this.hurt(o);
      }
    }
  }

  updateEffects(dt) {
    const g = this.g;
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.t += dt;
      const k = Math.min(1, m.t / m.dur);
      m.mesh.position.lerpVectors(m.from, m.to, k);
      m.mesh.rotation.x += dt * 4;
      m.marker.scale.setScalar(0.6 + k * 1.6);
      m.marker.material.opacity = 0.5 + 0.5 * Math.abs(Math.sin(m.t * 10));
      if (Math.random() < 0.8) g.particles.emit(m.mesh.position.x, m.mesh.position.y, m.mesh.position.z, 1, { colors: [0xff6a1a, 0xffc145, 0x9ca3af], speed: 0.5, up: 0, life: 0.6, size: 0.22, gravity: -1 });
      if (k >= 1) {
        this.explode(m.to);
        disposeTree(m.mesh);
        disposeTree(m.marker);
        this.meteors.splice(i, 1);
      }
    }
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i];
      if (!s.bolt) {
        s.t -= dt;
        s.marker.material.opacity = 0.4 + 0.6 * Math.abs(Math.sin(s.t * 14));
        if (s.t <= 0) {
          this.strike(s);
          disposeTree(s.marker);
        }
      } else {
        s.boltT -= dt;
        s.bolt.material.opacity = Math.max(0, s.boltT / 0.25);
        if (s.boltT <= 0) {
          disposeTree(s.bolt);
          this.strikes.splice(i, 1);
        }
      }
    }
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.vy -= 30 * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.rotation.x += dt * 2;
      const p = d.mesh.position;
      for (const o of this.survivors()) {
        const q = o.ctrl.body.pos;
        if (Math.abs(q.x - p.x) < 0.8 && Math.abs(q.z - p.z) < 0.8 && p.y > q.y && p.y < q.y + 2.1 && d.vy < -4) this.hurt(o);
      }
      if (SOLID[this.world.get(Math.floor(p.x), Math.floor(p.y - 0.5), Math.floor(p.z))] || p.y < 0) {
        g.particles.emit(p.x, p.y, p.z, 6, { colors: [d.color, 0x9ca3af], speed: 2, up: 2, life: 0.5, size: 0.15 });
        disposeTree(d.mesh);
        this.debris.splice(i, 1);
      }
    }
  }

  onDeath(reason) {
    // lava does not exist here; any other death becomes a lost heart
    if (reason !== 'reset') this.hurt({ isPlayer: true });
    return true;
  }

  hud(info) {
    const d = this.disaster && (this.phase === 'warn' || this.phase === 'active') ? INFO[this.disaster] : null;
    info.objective = d ? d.name : this.phase === 'rest' ? 'Catch your breath...' : 'Get ready...';
    info.timer = this.phase === 'active' ? this.phaseT : null;
    info.elapsed = null;
    info.hearts = { n: Math.max(0, this.hearts), max: HEARTS };
    info.badges = [
      { icon: 'users', text: `${this.botsAlive + (this.s.state === 'playing' ? 1 : 0)} survivors`, color: '#3b82f6' },
      { icon: 'flame', text: `Disaster ${Math.min(5, Math.max(1, this.index + 1))} of 5`, color: '#ef4444' },
    ];
    if (this.phase === 'active' && this.disaster === 'acid' && this.acid > 0) info.bar = { label: 'Acid! Find a roof', value: this.acid / 2, color: '#84cc16' };
    return info;
  }

  dispose() {
    for (const m of this.meteors) { disposeTree(m.mesh); disposeTree(m.marker); }
    for (const s of this.strikes) { disposeTree(s.marker); if (s.bolt) disposeTree(s.bolt); }
    for (const d of this.debris) disposeTree(d.mesh);
    if (this.tornado) disposeTree(this.tornado);
    this.meteors = this.strikes = this.debris = [];
    this.g.avatar.root.visible = true;
    super.dispose();
  }
}

registerMinigame('disaster', DisasterIsle);
