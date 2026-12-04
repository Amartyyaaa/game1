// Things that live on top of the voxel grid: spinning coins, checkpoint
// flags, light beams over finish pads, and the hub's portals.
import * as THREE from 'three';
import { B } from '../world/blocks.js';
import { makeTextSprite, disposeSprite } from '../engine/sprites.js';

const COIN_GEO = new THREE.CylinderGeometry(0.34, 0.34, 0.09, 22);
COIN_GEO.rotateX(Math.PI / 2);
const COIN_MAT = new THREE.MeshStandardMaterial({ color: 0xffc83d, emissive: 0x7a4a00, metalness: 0.85, roughness: 0.22 });
const POLE_GEO = new THREE.CylinderGeometry(0.045, 0.045, 1.7, 8);
const FLAG_GEO = new THREE.BoxGeometry(0.55, 0.34, 0.04);
const POLE_MAT = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.4, metalness: 0.3 });

const ENTITY_IDS = new Set([B.COIN, B.CHECKPOINT, B.FINISH]);
export const cellKey = (x, y, z) => `${x},${y},${z}`;

function beamGeometry(r, h) {
  const g = new THREE.CylinderGeometry(r, r, h, 24, 6, true);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = 1 - (pos.getY(i) + h / 2) / h;
    const c = Math.pow(t, 1.6);
    col[i * 3] = c;
    col[i * 3 + 1] = c * 0.9;
    col[i * 3 + 2] = c * 0.55;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.translate(0, h / 2, 0);
  return g;
}
const BEAM_MAT = new THREE.MeshBasicMaterial({
  vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false,
  blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
});

export class WorldEntities {
  constructor(scene, world) {
    this.world = world;
    this.root = new THREE.Group();
    this.root.name = 'entities';
    scene.add(this.root);
    this.coins = [];
    this.coinMap = new Map();
    this.flags = new Map();
    this.beams = [];
    this.coinMesh = null;
    this.dirty = true;
    this.unsub = world.onChange((x, y, z, prev, next) => {
      if (ENTITY_IDS.has(prev) || ENTITY_IDS.has(next)) this.dirty = true;
    });
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._v = new THREE.Vector3();
    this._s = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this.rebuild();
  }

  clear() {
    if (this.coinMesh) {
      this.coinMesh.removeFromParent();
      this.coinMesh.dispose();
      this.coinMesh = null;
    }
    for (const f of this.flags.values()) {
      f.group.removeFromParent();
      f.mat.dispose();
    }
    this.flags.clear();
    for (const b of this.beams) {
      b.removeFromParent();
      b.geometry.dispose();
    }
    this.beams = [];
    this.coins = [];
    this.coinMap.clear();
  }

  rebuild() {
    const collected = new Set(this.coins.filter((c) => c.collected).map((c) => c.key));
    const active = this.activeFlag;
    this.clear();
    const w = this.world;
    w.forEach(B.COIN, (x, y, z) => {
      const c = { x, y, z, key: cellKey(x, y, z), collected: collected.has(cellKey(x, y, z)), phase: (x * 7 + z * 13 + y) * 0.37 };
      this.coins.push(c);
      this.coinMap.set(c.key, c);
    });
    if (this.coins.length) {
      this.coinMesh = new THREE.InstancedMesh(COIN_GEO, COIN_MAT, this.coins.length);
      this.coinMesh.castShadow = true;
      this.coinMesh.frustumCulled = false;
      this.root.add(this.coinMesh);
    }
    w.forEach(B.CHECKPOINT, (x, y, z) => {
      const g = new THREE.Group();
      g.position.set(x + 0.82, y + 1, z + 0.82);
      const pole = new THREE.Mesh(POLE_GEO, POLE_MAT);
      pole.position.y = 0.85;
      const mat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0x111111, roughness: 0.6, side: THREE.DoubleSide });
      const flag = new THREE.Mesh(FLAG_GEO, mat);
      flag.position.set(-0.3, 1.5, 0);
      pole.castShadow = flag.castShadow = true;
      g.add(pole, flag);
      this.root.add(g);
      const key = cellKey(x, y, z);
      this.flags.set(key, { group: g, flag, mat, active: false, x, y, z });
    });
    if (active && this.flags.has(active)) this.setActiveFlag(active);
    // one light beam per connected group of finish blocks
    const seen = new Set();
    w.forEach(B.FINISH, (x, y, z) => {
      const k0 = cellKey(x, y, z);
      if (seen.has(k0)) return;
      const stack = [[x, y, z]];
      seen.add(k0);
      let sx = 0, sz = 0, n = 0, top = y;
      while (stack.length) {
        const [cx, cy, cz] = stack.pop();
        sx += cx; sz += cz; n++; top = Math.max(top, cy);
        for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]]) {
          const nx = cx + dx, ny = cy + dy, nz = cz + dz;
          const k = cellKey(nx, ny, nz);
          if (!seen.has(k) && w.get(nx, ny, nz) === B.FINISH) {
            seen.add(k);
            stack.push([nx, ny, nz]);
          }
        }
      }
      const r = Math.min(3, 0.45 + Math.sqrt(n) * 0.35);
      const beam = new THREE.Mesh(beamGeometry(r, 26), BEAM_MAT);
      beam.position.set(sx / n + 0.5, top + 1, sz / n + 0.5);
      beam.renderOrder = 5;
      this.root.add(beam);
      this.beams.push(beam);
    });
    this.dirty = false;
  }

  setActiveFlag(key) {
    this.activeFlag = key;
    for (const [k, f] of this.flags) {
      f.active = k === key;
      f.mat.color.setHex(f.active ? 0x22c55e : 0xf8fafc);
      f.mat.emissive.setHex(f.active ? 0x0a3d1c : 0x111111);
    }
  }

  resetCoins() {
    for (const c of this.coins) c.collected = false;
  }

  /** Returns coins within reach of point p (and marks them collected). */
  collectNear(px, py, pz, radius = 0.95) {
    const got = [];
    const r2 = radius * radius;
    for (const c of this.coins) {
      if (c.collected) continue;
      const dx = c.x + 0.5 - px, dy = c.y + 0.5 - py, dz = c.z + 0.5 - pz;
      if (dx * dx + dy * dy + dz * dz < r2) {
        c.collected = true;
        got.push(c);
      }
    }
    return got;
  }

  get remainingCoins() {
    return this.coins.filter((c) => !c.collected).length;
  }

  update(dt, t, spin = true) {
    if (this.dirty) this.rebuild();
    if (this.coinMesh) {
      for (let i = 0; i < this.coins.length; i++) {
        const c = this.coins[i];
        const s = c.collected ? 0 : 1;
        this._q.setFromAxisAngle(this._up, spin ? t * 2.6 + c.phase : 0.6);
        this._v.set(c.x + 0.5, c.y + 0.5 + (spin ? Math.sin(t * 2 + c.phase) * 0.1 : 0), c.z + 0.5);
        this._m.compose(this._v, this._q, this._s.set(s, s, s));
        this.coinMesh.setMatrixAt(i, this._m);
      }
      this.coinMesh.instanceMatrix.needsUpdate = true;
    }
    for (const f of this.flags.values()) {
      f.flag.rotation.y = Math.sin(t * (f.active ? 6 : 2) + f.x) * (f.active ? 0.35 : 0.12);
    }
    for (const b of this.beams) b.rotation.y += dt * 0.3;
  }

  dispose() {
    this.unsub();
    this.clear();
    this.root.removeFromParent();
  }
}

// ------------------------------------------------------------------ portals
const portalUniforms = { uTime: { value: 0 } };
export function tickPortals(t) {
  portalUniforms.uTime.value = t;
}

function portalMaterial(color) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: portalUniforms.uTime, uColor: { value: new THREE.Color(color) } },
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
      void main() {
        vec2 p = (vUv - 0.5) * vec2(0.6, 1.0);
        float r = length(p);
        float a = atan(p.y, p.x);
        float s = sin(a * 3.0 + r * 22.0 - uTime * 4.0);
        float s2 = sin(a * 5.0 - r * 14.0 + uTime * 2.5);
        vec3 col = mix(uColor, vec3(1.0), clamp(0.06 + 0.2 * s + 0.12 * s2, 0.0, 1.0));
        col *= 1.25 - r * 0.7;
        float edge = smoothstep(0.0, 0.08, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
        gl_FragColor = vec4(col, 0.88 * edge + 0.1);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** A walk-in portal (opening 3 wide x 5 tall) with a sign above it. */
export function makePortal(p, colorHex) {
  const g = new THREE.Group();
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(3, 5), portalMaterial(colorHex));
  g.add(plane);
  if (p.axis === 'z') g.rotation.y = Math.PI / 2;
  g.position.set(p.x + 0.5, p.y + 2.5, p.z + 0.5);
  const title = makeTextSprite(p.label, { height: 0.62, px: 56, weight: 700, bg: 'rgba(16,20,38,0.72)' });
  title.position.set(0, 3.9, 0);
  g.add(title);
  if (p.sub) {
    const sub = makeTextSprite(p.sub, { height: 0.34, px: 40, bg: 'rgba(255,255,255,0.85)', color: '#1d2433' });
    sub.position.set(0, 3.42, 0);
    g.add(sub);
    g.userData.sub = sub;
  }
  g.userData.title = title;
  g.userData.dispose = () => {
    plane.geometry.dispose();
    plane.material.dispose();
    disposeSprite(title);
    disposeSprite(g.userData.sub);
  };
  return g;
}

/** Is the body's box inside this portal's opening? */
export function inPortal(p, body) {
  const hw = body.w / 2;
  const minX = body.pos.x - hw, maxX = body.pos.x + hw, minZ = body.pos.z - hw, maxZ = body.pos.z + hw;
  const minY = body.pos.y, maxY = body.pos.y + body.h;
  let x0, x1, z0, z1;
  if (p.axis === 'x') { x0 = p.x - 1; x1 = p.x + 2; z0 = p.z + 0.25; z1 = p.z + 0.75; }
  else { x0 = p.x + 0.25; x1 = p.x + 0.75; z0 = p.z - 1; z1 = p.z + 2; }
  return maxX > x0 && minX < x1 && maxZ > z0 && minZ < z1 && maxY > p.y && minY < p.y + 5;
}
