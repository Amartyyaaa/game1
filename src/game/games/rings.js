// Ring Rush: jump off the tower and glide through the rings in order (hold
// Jump while falling to glide). Updrafts carry you back up, golden rings
// give a burst of speed. Miss a ring and fall, and you restart from the
// last ring you passed. Beat the medal times!
import * as THREE from 'three';
import { World, Builder } from '../../world/world.js';
import { B } from '../../world/blocks.js';
import { Minigame } from '../minigame.js';
import { registerMinigame } from './index.js';

// the course: rings (x, y, z), 'boost' rings and updraft columns
const RINGS = [
  [40, 54, 98], [54, 51, 92], [66, 48, 84], [76, 45, 72, 'boost'], [82, 42, 58], [84, 40, 44],
  [76, 47, 24], [70, 44, 20, 'boost'], [56, 41, 16], [42, 39, 18], [30, 44, 24], [22, 41, 36, 'boost'],
  [20, 38, 50], [26, 35, 64], [36, 33, 74],
];
const UPDRAFTS = [[84, 33, 37], [36, 26, 21]]; // x, base y, z (each sits before a ring that is higher up)
const START = { x: 23.5, y: 57, z: 104.5 };
const FINISH = [48, 28, 84];
const MEDALS = [38, 50, 70]; // gold, silver, bronze (seconds)
const RADIUS = 3.2;

function lampPost(b, x, y, z, h = 2) {
  for (let i = 0; i < h; i++) b.set(x, y + i, z, B.LOG);
  b.set(x, y + h, z, B.LAMP);
}

export function makeRingRush() {
  const w = new World(110, 66, 120);
  const b = new Builder(w, 2468);
  // the start tower
  b.island(START.x - 0.5, 56, START.z - 0.5, 5, 6);
  b.box(19, 30, 100, 27, 55, 108, B.STONE);
  b.box(18, 56, 99, 28, 56, 109, B.PLANKS);
  w.set(23, 56, 104, B.SPAWN);
  lampPost(b, 19, 57, 100);
  lampPost(b, 27, 57, 108);
  b.sprinkle(18, 99, 28, 109, 0.25);
  // updraft islands below each updraft
  for (const [x, y, z] of UPDRAFTS) {
    b.island(x, y - 2, z, 4, 5);
    b.box(x - 1, y - 2, z - 1, x + 1, y - 2, z + 1, B.CYAN);
    b.sprinkle(x - 4, z - 4, x + 4, z + 4, 0.3);
  }
  // the finish island
  const [fx, fy, fz] = FINISH;
  b.island(fx, fy, fz, 7, 7);
  b.box(fx - 1, fy, fz - 1, fx + 1, fy, fz + 1, B.FINISH);
  lampPost(b, fx - 4, fy + 1, fz - 3);
  lampPost(b, fx + 4, fy + 1, fz + 3);
  b.sprinkle(fx - 7, fz - 7, fx + 7, fz + 7, 0.3);
  // a few floating islands for scenery
  for (const [x, y, z, r] of [[60, 20, 60, 6], [92, 26, 96, 4], [12, 22, 70, 5], [96, 30, 12, 5]]) {
    b.island(x, y, z, r, r + 2);
    b.tree(x, y + 1, z, 4);
    b.sprinkle(x - r, z - r, x + r, z + r, 0.35);
  }
  return { world: w, rules: { glider: true }, theme: 'sunset', minigame: { type: 'rings' } };
}

function ringMesh(boost) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: boost ? 0xffc83d : 0x67e8f9, emissive: boost ? 0xffa000 : 0x06b6d4, emissiveIntensity: 1.6, roughness: 0.3, metalness: 0.2 });
  const torus = new THREE.Mesh(new THREE.TorusGeometry(RADIUS, 0.3, 12, 48), mat);
  g.add(torus);
  g.userData.mat = mat;
  return g;
}

function updraftMesh(h) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; varying vec2 vUv;
      void main() {
        float s = sin(vUv.y * 40.0 - uTime * 8.0 + sin(vUv.x * 18.85) * 2.0) * 0.5 + 0.5;
        float a = (0.12 + 0.25 * s) * smoothstep(0.0, 0.1, vUv.y) * (1.0 - smoothstep(0.7, 1.0, vUv.y));
        gl_FragColor = vec4(0.75, 0.95, 1.0, a);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, h, 24, 1, true), mat);
  m.userData.mat = mat;
  return m;
}

class RingRush extends Minigame {
  constructor(s, cfg) {
    super(s, cfg);
    this.objective = { type: 'custom', text: 'Glide through every ring' };
    this.hint = 'Hold Space while falling to glide · steer with the mouse · R: last ring · Esc: menu';
    this.next = 0;
    this.clock = 0;
    this.started = false;
    this.rings = [];
    this.drafts = [];
    this.prev = new THREE.Vector3();
  }

  start() {
    for (let i = 0; i < RINGS.length; i++) {
      const [x, y, z, kind] = RINGS[i];
      const m = ringMesh(kind === 'boost');
      m.position.set(x, y, z);
      const nx = RINGS[i + 1] || FINISH;
      const prev = i ? RINGS[i - 1] : [START.x, START.y, START.z];
      // face along the course: halfway between "from the last ring" and "to the next"
      const dir = new THREE.Vector3(nx[0] - prev[0], 0, nx[2] - prev[2]).normalize();
      m.lookAt(x + dir.x, y, z + dir.z);
      m.userData.dir = dir;
      this.scene.add(m);
      this.rings.push({ mesh: m, boost: kind === 'boost', passed: false });
    }
    for (const [x, y, z] of UPDRAFTS) {
      const m = updraftMesh(22);
      m.position.set(x + 0.5, y + 10, z + 0.5);
      this.scene.add(m);
      this.drafts.push({ mesh: m, x: x + 0.5, z: z + 0.5, y0: y - 1, y1: y + 21 });
    }
    this.respawnAt(-1);
    this.announce('Ring Rush', { sub: 'Run off the tower, hold Space to glide and fly through every ring!', duration: 3.4 });
  }

  respawnAt(i) {
    const p = this.player;
    if (i < 0) {
      p.teleport(START.x, START.y, START.z, Math.PI / 2 + 0.5);
      this.g.cam.yaw = p.facing + Math.PI;
    } else {
      const [x, y, z] = RINGS[i];
      const d = this.rings[i].mesh.userData.dir;
      p.teleport(x, y + 1, z, Math.atan2(d.x, d.z));
      p.body.vel.set(d.x * 6, 6, d.z * 6);
      this.g.cam.yaw = Math.atan2(d.x, d.z) + Math.PI;
    }
    this.g.cam.pitch = -0.25;
    this.g.cam.snapTo(p.body.pos);
    this.prev.copy(p.body.pos);
  }

  update(dt) {
    const g = this.g;
    const t = this.clock;
    for (const r of this.rings) {
      r.mesh.rotation.z += dt * (r.passed ? 0 : 0.6);
      const i = this.rings.indexOf(r);
      const on = i === this.next;
      r.mesh.userData.mat.emissiveIntensity = r.passed ? 0.15 : on ? 2.2 + Math.sin(t * 6) * 0.6 : 0.7;
      r.mesh.scale.setScalar(on ? 1 + Math.sin(t * 4) * 0.04 : 1);
    }
    for (const d of this.drafts) d.mesh.userData.mat.uniforms.uTime.value = t;
    if (this.over || this.s.state !== 'playing') return;
    const p = this.player.body.pos;
    if (!this.started && (p.y < START.y - 1.5 || Math.hypot(p.x - START.x, p.z - START.z) > 7)) this.started = true;
    if (this.started) this.clock += dt;

    // updrafts lift you while you are in the air
    for (const d of this.drafts) {
      if (Math.hypot(p.x - d.x, p.z - d.z) < 2.6 && p.y > d.y0 && p.y < d.y1) {
        this.player.force.y += 70;
        const v = this.player.body.vel;
        if (v.y < -2) v.y = -2;
        if (v.y > 8) v.y = 8;
        if (Math.random() < 0.3) g.particles.emit(p.x, p.y, p.z, 1, { colors: [0xe0f2fe], speed: 0.5, up: 3, life: 0.5, size: 0.1, gravity: -4 });
      }
    }

    // did we fly through the next ring? (crossing its plane inside the hole)
    const r = this.rings[this.next];
    if (r) {
      const c = r.mesh.position;
      const n = r.mesh.userData.dir;
      const mid = new THREE.Vector3(p.x, p.y + 0.9, p.z);
      const prevMid = new THREE.Vector3(this.prev.x, this.prev.y + 0.9, this.prev.z);
      const s0 = prevMid.clone().sub(c).dot(n), s1 = mid.clone().sub(c).dot(n);
      if ((s0 <= 0 && s1 > 0) || (s0 >= 0 && s1 < 0) || mid.distanceTo(c) < 1.2) {
        const k = s0 !== s1 ? s0 / (s0 - s1) : 0;
        const hit = prevMid.clone().lerp(mid, Math.max(0, Math.min(1, k)));
        if (hit.distanceTo(c) < RADIUS - 0.2) this.passRing(r);
      }
    }
    this.prev.copy(p);

    // finished: land on the finish island after the last ring
    if (this.next >= this.rings.length && this.player.body.onGround) {
      const [fx, fy, fz] = FINISH;
      if (Math.hypot(p.x - fx - 0.5, p.z - fz - 0.5) < 8 && p.y > fy) {
        const time = this.clock;
        const medal = time <= MEDALS[0] ? 'Gold' : time <= MEDALS[1] ? 'Silver' : time <= MEDALS[2] ? 'Bronze' : null;
        this.finish({ won: true, title: medal ? `${medal} medal!` : 'Course complete!', subtitle: `Every ring in ${time.toFixed(1)} seconds`, stats: [['Gold time', `${MEDALS[0]}s`]] });
      }
    }
    // fell below the course: back to the last ring
    if (p.y < 6) this.missed();
  }

  passRing(r) {
    const g = this.g;
    r.passed = true;
    this.next++;
    const c = r.mesh.position;
    g.sound.play('ring');
    g.particles.emit(c.x, c.y, c.z, 26, { colors: r.boost ? [0xffc83d, 0xfff1a8] : [0x67e8f9, 0xffffff], speed: 5, up: 1, life: 0.6, size: 0.12, gravity: 0 });
    if (r.boost) {
      this.player.boostTime = 2.2;
      g.sound.play('boost');
      this.announce('BOOST!', { color: '#ffd166', duration: 0.9 });
    }
    if (this.next >= this.rings.length) this.announce('Last ring!', { color: '#4ade80', sub: 'Land on the finish island', duration: 1.8 });
  }

  missed() {
    const g = this.g;
    g.sound.play('whoosh');
    this.announce('Missed!', { color: '#fca5a5', sub: this.next ? 'Back to the last ring' : 'Back to the tower', duration: 1.2 });
    this.respawnAt(this.next - 1);
  }

  onDeath(reason) {
    this.respawnAt(this.next - 1);
    if (reason === 'reset') this.g.sound.play('click');
    return true;
  }

  hud(info) {
    info.objective = this.next >= this.rings.length ? 'Land on the finish island!' : this.started ? `Ring ${this.next + 1} of ${this.rings.length}` : 'Run off the tower and glide!';
    info.timer = null;
    info.elapsed = this.clock;
    info.badges = [
      { icon: 'target', text: `Rings ${this.next}/${this.rings.length}`, color: '#0891b2' },
      { icon: 'medal', text: `Gold under ${MEDALS[0]}s`, color: '#ca8a04' },
    ];
    return info;
  }

  dispose() {
    for (const r of this.rings) { r.mesh.removeFromParent(); r.mesh.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }
    for (const d of this.drafts) { d.mesh.removeFromParent(); d.mesh.geometry.dispose(); d.mesh.material.dispose(); }
    super.dispose();
  }
}

registerMinigame('rings', RingRush);

// for tests and tools: the shape of the course
export const COURSE = { RINGS, UPDRAFTS, START, FINISH, RADIUS };
