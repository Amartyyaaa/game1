// Turns the voxel grid into meshes, one per 16x16x16 chunk and per material
// group. Hidden faces are skipped and every corner gets baked ambient
// occlusion, which is what gives the blocks their soft, chunky depth.
// Plants are drawn as two crossed quads, and water surfaces sit a little
// below the top of their block.
import * as THREE from 'three';
import { BLOCKS, OPAQUE, WATER } from './blocks.js';
import { CHUNK } from './world.js';
import { blockMaterials } from './blockMaterial.js';

const AO_CURVE = [0.52, 0.7, 0.85, 1.0];
const WATER_TOP = 0.875;
const GROUPS = ['solid', 'cutout', 'glass', 'water', 'plant'];

// For each face: normal n and tangents u, v with u x v = n (so quads wind
// counter-clockwise seen from outside), plus the corner offset o.
const FACES = [
  { n: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1], o: [1, 0, 0] },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], o: [0, 0, 0] },
  { n: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0], o: [0, 1, 0] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], o: [0, 0, 0] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], o: [0, 0, 1] },
  { n: [0, 0, -1], u: [0, 1, 0], v: [1, 0, 0], o: [0, 0, 0] },
];
const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]];
const UP = [0, 1, 0];
const FLAT_AO = [3, 3, 3, 3];

// Linear-space colours per block id.
const COLORS = new Float32Array(256 * 3);
for (const b of BLOCKS) {
  if (!b) continue;
  const c = new THREE.Color(b.color);
  COLORS[b.id * 3] = c.r;
  COLORS[b.id * 3 + 1] = c.g;
  COLORS[b.id * 3 + 2] = c.b;
}

class GeoBuilder {
  constructor() {
    this.pos = [];
    this.nrm = [];
    this.col = [];
    this.dat = [];
    this.idx = [];
    this.count = 0;
  }

  quad(verts, n, id, pat, ao) {
    const base = this.count;
    const r = COLORS[id * 3], g = COLORS[id * 3 + 1], b = COLORS[id * 3 + 2];
    for (let i = 0; i < 4; i++) {
      const v = verts[i];
      this.pos.push(v[0], v[1], v[2]);
      this.nrm.push(n[0], n[1], n[2]);
      this.col.push(r, g, b);
      this.dat.push(pat, AO_CURVE[ao[i]]);
    }
    // flip the diagonal so AO gradients don't look creased
    if (ao[0] + ao[2] < ao[1] + ao[3]) {
      this.idx.push(base, base + 1, base + 3, base + 1, base + 2, base + 3);
    } else {
      this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    this.count += 4;
  }

  toGeometry() {
    if (!this.count) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aData', new THREE.Float32BufferAttribute(this.dat, 2));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    return g;
  }
}

export class WorldMesh {
  constructor(world, scene) {
    this.world = world;
    this.root = new THREE.Group();
    this.root.name = 'world-mesh';
    scene.add(this.root);
    this.ncx = Math.ceil(world.sx / CHUNK);
    this.ncy = Math.ceil(world.sy / CHUNK);
    this.ncz = Math.ceil(world.sz / CHUNK);
    this.chunks = new Map();
    this.dirty = new Set();
    this.unsub = world.onChange((x, y, z) => this.markDirty(x, y, z));
    for (let cy = 0; cy < this.ncy; cy++)
      for (let cz = 0; cz < this.ncz; cz++)
        for (let cx = 0; cx < this.ncx; cx++) this.buildChunk(cx, cy, cz);
  }

  key(cx, cy, cz) {
    return (cy * this.ncz + cz) * this.ncx + cx;
  }

  markDirty(x, y, z) {
    // a block also changes its neighbours' faces and AO, which may be in other chunks
    for (let dy = -1; dy <= 1; dy++)
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          const cx = Math.floor((x + dx) / CHUNK), cy = Math.floor((y + dy) / CHUNK), cz = Math.floor((z + dz) / CHUNK);
          if (cx < 0 || cy < 0 || cz < 0 || cx >= this.ncx || cy >= this.ncy || cz >= this.ncz) continue;
          this.dirty.add(this.key(cx, cy, cz));
        }
  }

  /** Rebuild chunks touched since last frame. */
  update() {
    if (!this.dirty.size) return;
    for (const k of this.dirty) {
      const cx = k % this.ncx;
      const cz = Math.floor(k / this.ncx) % this.ncz;
      const cy = Math.floor(k / (this.ncx * this.ncz));
      this.buildChunk(cx, cy, cz);
    }
    this.dirty.clear();
  }

  buildChunk(cx, cy, cz) {
    const w = this.world;
    const k = this.key(cx, cy, cz);
    const old = this.chunks.get(k);
    if (old) {
      for (const m of old) {
        this.root.remove(m);
        m.geometry.dispose();
      }
    }
    const groups = {};
    for (const name of GROUPS) groups[name] = new GeoBuilder();
    const x0 = cx * CHUNK, y0 = cy * CHUNK, z0 = cz * CHUNK;
    const x1 = Math.min(x0 + CHUNK, w.sx), y1 = Math.min(y0 + CHUNK, w.sy), z1 = Math.min(z0 + CHUNK, w.sz);
    const verts = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
    const ao = [3, 3, 3, 3];
    const occ = (x, y, z) => OPAQUE[w.get(x, y, z)];

    for (let y = y0; y < y1; y++) {
      for (let z = z0; z < z1; z++) {
        for (let x = x0; x < x1; x++) {
          const id = w.get(x, y, z);
          if (!id) continue;
          const def = BLOCKS[id];
          if (!def || def.group === 'none') continue;
          if (def.shape === 'plant') {
            this.plant(groups.plant, x, y, z, id, def);
            continue;
          }
          const gb = groups[def.group];
          const isWater = def.water;
          // a water block with no water above shows a slightly lowered surface
          const lowTop = isWater && !WATER[w.get(x, y + 1, z)];
          for (let f = 0; f < 6; f++) {
            const F = FACES[f];
            const n = F.n;
            const nb = w.get(x + n[0], y + n[1], z + n[2]);
            if (OPAQUE[nb]) continue;
            if (!def.opaque && nb === id) continue;
            if (isWater && WATER[nb]) continue;
            const u = F.u, v = F.v;
            const fx = x + n[0], fy = y + n[1], fz = z + n[2];
            for (let c = 0; c < 4; c++) {
              const a = CORNERS[c][0], b = CORNERS[c][1];
              const vt = verts[c];
              vt[0] = x + F.o[0] + a * u[0] + b * v[0];
              vt[1] = y + F.o[1] + a * u[1] + b * v[1];
              vt[2] = z + F.o[2] + a * u[2] + b * v[2];
              if (isWater) {
                if (lowTop && vt[1] > y + 0.5) vt[1] = y + WATER_TOP;
                continue;
              }
              const su = a ? 1 : -1, sv = b ? 1 : -1;
              const s1 = occ(fx + su * u[0], fy + su * u[1], fz + su * u[2]);
              const s2 = occ(fx + sv * v[0], fy + sv * v[1], fz + sv * v[2]);
              const cr = occ(fx + su * u[0] + sv * v[0], fy + su * u[1] + sv * v[1], fz + su * u[2] + sv * v[2]);
              ao[c] = s1 && s2 ? 0 : 3 - (s1 + s2 + cr);
            }
            gb.quad(verts, n, id, def.pat, isWater ? FLAT_AO : ao);
          }
        }
      }
    }

    const meshes = [];
    for (const name of GROUPS) {
      const geo = groups[name].toGeometry();
      if (!geo) continue;
      const mesh = new THREE.Mesh(geo, blockMaterials[name]);
      mesh.castShadow = name === 'solid';
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      if (name === 'glass') mesh.renderOrder = 2;
      if (name === 'water') mesh.renderOrder = 3;
      this.root.add(mesh);
      meshes.push(mesh);
    }
    this.chunks.set(k, meshes);
  }

  /** Two crossed quads, lit like the ground they grow on. */
  plant(gb, x, y, z, id, def) {
    const h = def.plantH;
    const a = 0.15, b = 0.85;
    const quads = [
      [[x + a, y, z + a], [x + b, y, z + b], [x + b, y + h, z + b], [x + a, y + h, z + a]],
      [[x + a, y, z + b], [x + b, y, z + a], [x + b, y + h, z + a], [x + a, y + h, z + b]],
    ];
    for (const q of quads) gb.quad(q, UP, id, def.pat, FLAT_AO);
  }

  dispose() {
    this.unsub();
    for (const meshes of this.chunks.values()) for (const m of meshes) m.geometry.dispose();
    this.chunks.clear();
    this.root.removeFromParent();
  }
}
