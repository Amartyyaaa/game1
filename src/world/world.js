// A World is a box of voxels (one byte per block) plus the island's settings.

export const CHUNK = 16;
export const MAX_SIZE = { x: 128, y: 80, z: 128 };

export class World {
  constructor(sx = 64, sy = 48, sz = 64) {
    this.sx = sx;
    this.sy = sy;
    this.sz = sz;
    this.data = new Uint8Array(sx * sy * sz);
    this.listeners = new Set();
  }

  inBounds(x, y, z) {
    return x >= 0 && y >= 0 && z >= 0 && x < this.sx && y < this.sy && z < this.sz;
  }

  index(x, y, z) {
    return (y * this.sz + z) * this.sx + x;
  }

  get(x, y, z) {
    if (x < 0 || y < 0 || z < 0 || x >= this.sx || y >= this.sy || z >= this.sz) return 0;
    return this.data[(y * this.sz + z) * this.sx + x];
  }

  /** Set a block. Returns true if something changed. */
  set(x, y, z, id) {
    if (!this.inBounds(x, y, z)) return false;
    const i = this.index(x, y, z);
    const prev = this.data[i];
    if (prev === id) return false;
    this.data[i] = id;
    for (const fn of this.listeners) fn(x, y, z, prev, id);
    return true;
  }

  /** Subscribe to block changes: fn(x, y, z, prevId, newId). Returns an unsubscribe function. */
  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  clone() {
    const w = new World(this.sx, this.sy, this.sz);
    w.data.set(this.data);
    return w;
  }

  /** Call fn(x, y, z) for every block with this id. */
  forEach(id, fn) {
    const { sx, sz, data } = this;
    for (let i = 0; i < data.length; i++) {
      if (data[i] !== id) continue;
      const x = i % sx;
      const z = Math.floor(i / sx) % sz;
      const y = Math.floor(i / (sx * sz));
      fn(x, y, z);
    }
  }

  findAll(id) {
    const out = [];
    this.forEach(id, (x, y, z) => out.push([x, y, z]));
    return out;
  }

  count(id) {
    let n = 0;
    for (let i = 0; i < this.data.length; i++) if (this.data[i] === id) n++;
    return n;
  }

  /** Lowest and highest y that contain anything. */
  verticalExtent() {
    const { sx, sz, data } = this;
    const layer = sx * sz;
    let lo = -1, hi = -1;
    for (let y = 0; y < this.sy; y++) {
      for (let i = y * layer, e = i + layer; i < e; i++) {
        if (data[i]) { if (lo < 0) lo = y; hi = y; break; }
      }
    }
    return { lo: Math.max(lo, 0), hi: Math.max(hi, 0) };
  }
}

/** Small helpers used by the island generators. */
export class Builder {
  constructor(world, seed = 1) {
    this.w = world;
    this.seed = seed >>> 0 || 1;
  }

  rand() {
    // mulberry32: deterministic so every player gets the same island
    let t = (this.seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  ri(a, b) { return a + Math.floor(this.rand() * (b - a + 1)); }

  set(x, y, z, id) { this.w.set(x, y, z, id); }

  box(x0, y0, z0, x1, y1, z1, id) {
    const [ax, bx] = x0 <= x1 ? [x0, x1] : [x1, x0];
    const [ay, by] = y0 <= y1 ? [y0, y1] : [y1, y0];
    const [az, bz] = z0 <= z1 ? [z0, z1] : [z1, z0];
    for (let y = ay; y <= by; y++)
      for (let z = az; z <= bz; z++)
        for (let x = ax; x <= bx; x++) this.w.set(x, y, z, id);
  }

  /** A flat platform w x d centred on (cx, cz), top surface at y. */
  pad(cx, y, cz, w, d, id) {
    const hx = Math.floor(w / 2), hz = Math.floor(d / 2);
    this.box(cx - hx, y, cz - hz, cx - hx + w - 1, y, cz - hz + d - 1, id);
  }

  /**
   * A floating island: grassy disc on top, dirt, then a rocky cone underneath.
   * (cx, top, cz) is the centre of the grass surface.
   */
  island(cx, top, cz, r, depth = Math.ceil(r * 1.2), opts = {}) {
    const topId = opts.top ?? 1;      // grass
    const midId = opts.mid ?? 2;      // dirt
    const lowId = opts.low ?? 3;      // stone
    for (let dy = 0; dy <= depth; dy++) {
      const y = top - dy;
      // radius shrinks with depth, with some wobble so it looks hand made
      const k = dy / (depth + 1);
      const rr = r * (dy < 2 ? 1 : Math.max(0.15, 1 - Math.pow(k, 0.8)));
      for (let z = Math.floor(cz - r - 1); z <= cz + r + 1; z++) {
        for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
          const dx = x - cx, dz = z - cz;
          const wob = (this.hash(x, z) - 0.5) * 1.3;
          if (dx * dx + dz * dz > (rr + wob) * (rr + wob)) continue;
          const id = dy === 0 ? topId : dy < 3 ? midId : lowId;
          this.w.set(x, y, z, id);
        }
      }
    }
  }

  hash(x, z) {
    let h = (x * 374761393 + z * 668265263 + this.seed * 31) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  /**
   * Scatter tall grass, flowers and the odd mushroom on grass tops inside a
   * rectangle. Plants are decoration: you walk straight through them.
   */
  sprinkle(x0, z0, x1, z1, density = 0.22, mix = null) {
    // [block id, weight]: tall grass, red / yellow / blue flowers, mushroom
    const kinds = mix || [[48, 0.66], [49, 0.1], [50, 0.11], [51, 0.09], [52, 0.04]];
    const total = kinds.reduce((a, k) => a + k[1], 0);
    for (let z = Math.max(0, z0); z <= Math.min(this.w.sz - 1, z1); z++)
      for (let x = Math.max(0, x0); x <= Math.min(this.w.sx - 1, x1); x++) {
        if (this.rand() > density) continue;
        let y = this.w.sy - 2;
        while (y > 0 && !this.w.get(x, y, z)) y--;
        if (this.w.get(x, y, z) !== 1 || this.w.get(x, y + 1, z)) continue;
        let r = this.rand() * total;
        let id = kinds[0][0];
        for (const [k, wgt] of kinds) {
          if ((r -= wgt) <= 0) { id = k; break; }
        }
        this.w.set(x, y + 1, z, id);
      }
  }

  tree(x, y, z, height = 4) {
    for (let i = 0; i < height; i++) this.w.set(x, y + i, z, 6);
    const top = y + height;
    for (let dy = -2; dy <= 1; dy++) {
      const r = dy === 1 ? 1 : 2;
      for (let dz = -r; dz <= r; dz++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) === r && Math.abs(dz) === r && (dy === 1 || this.rand() < 0.6)) continue;
          if (dx === 0 && dz === 0 && dy < 0) continue;
          if (this.w.get(x + dx, top + dy, z + dz) === 0) this.w.set(x + dx, top + dy, z + dz, 7);
        }
    }
  }
}
