// Simple, robust box-vs-voxel physics. The player is an axis-aligned box that
// moves one axis at a time and stops flush against solid blocks.
import * as THREE from 'three';

const E = 1e-5;
const cellKey = (x, y, z) => ((y + 64) * 2048 + (z + 64)) * 2048 + (x + 64);

export class Body {
  constructor(w = 0.6, h = 1.7) {
    this.pos = new THREE.Vector3(); // centre of the feet
    this.vel = new THREE.Vector3();
    this.w = w;
    this.h = h;
    this.onGround = false;
    // Cells we are already inside (a blink block switched on around us,
    // or we spawned in a wall). They are ignored until we leave them.
    this.ignore = new Set();
  }

  /** Visit every cell the box overlaps (optionally grown by `grow`). */
  forEachCell(fn, grow = 0, growDown = grow) {
    const p = this.pos, hw = this.w / 2 + grow;
    const x0 = Math.floor(p.x - hw + E), x1 = Math.floor(p.x + hw - E);
    const y0 = Math.floor(p.y - growDown + E), y1 = Math.floor(p.y + this.h + grow - E);
    const z0 = Math.floor(p.z - hw + E), z1 = Math.floor(p.z + hw - E);
    for (let y = y0; y <= y1; y++)
      for (let z = z0; z <= z1; z++)
        for (let x = x0; x <= x1; x++) if (fn(x, y, z) === true) return true;
    return false;
  }
}

function refreshIgnore(body, solid) {
  if (body.ignore.size) body.ignore.clear();
  body.forEachCell((x, y, z) => {
    if (solid(x, y, z)) body.ignore.add(cellKey(x, y, z));
  });
}

function sweep(body, axis, d, isSolid) {
  const p = body.pos, hw = body.w / 2;
  let minX = p.x - hw, maxX = p.x + hw, minY = p.y, maxY = p.y + body.h, minZ = p.z - hw, maxZ = p.z + hw;
  if (axis === 0) { minX += d; maxX += d; }
  else if (axis === 1) { minY += d; maxY += d; }
  else { minZ += d; maxZ += d; }
  const x0 = Math.floor(minX + E), x1 = Math.floor(maxX - E);
  const y0 = Math.floor(minY + E), y1 = Math.floor(maxY - E);
  const z0 = Math.floor(minZ + E), z1 = Math.floor(maxZ - E);
  let hit = false;
  for (let y = y0; y <= y1 && !hit; y++)
    for (let z = z0; z <= z1 && !hit; z++)
      for (let x = x0; x <= x1; x++)
        if (isSolid(x, y, z)) { hit = true; break; }
  if (!hit) {
    if (axis === 0) p.x += d; else if (axis === 1) p.y += d; else p.z += d;
    return false;
  }
  // stop flush against the face we ran into
  if (axis === 0) p.x = d > 0 ? x1 - hw : x0 + 1 + hw;
  else if (axis === 1) p.y = d > 0 ? y1 - body.h : y0 + 1;
  else p.z = d > 0 ? z1 - hw : z0 + 1 + hw;
  return true;
}

/**
 * Move a body by its velocity (plus an optional carry velocity, e.g. a
 * conveyor) for dt seconds. `solid(x,y,z)` says which cells block.
 */
export function stepBody(body, dt, solid, carryX = 0, carryZ = 0) {
  refreshIgnore(body, solid);
  const ig = body.ignore;
  const isSolid = ig.size ? (x, y, z) => solid(x, y, z) && !ig.has(cellKey(x, y, z)) : solid;

  let dx = (body.vel.x + carryX) * dt;
  let dy = body.vel.y * dt;
  let dz = (body.vel.z + carryZ) * dt;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.35));
  dx /= n; dy /= n; dz /= n;

  const res = { landed: false, ceiling: false, wall: false, fallSpeed: 0 };
  const wasGround = body.onGround;
  const vy0 = body.vel.y;
  body.onGround = false;
  for (let i = 0; i < n; i++) {
    if (dy !== 0 && sweep(body, 1, dy, isSolid)) {
      if (dy < 0) body.onGround = true;
      else res.ceiling = true;
      body.vel.y = 0;
      dy = 0;
    }
    if (dx !== 0 && sweep(body, 0, dx, isSolid)) { body.vel.x = 0; dx = 0; res.wall = true; }
    if (dz !== 0 && sweep(body, 2, dz, isSolid)) { body.vel.z = 0; dz = 0; res.wall = true; }
  }
  res.landed = body.onGround && !wasGround;
  res.fallSpeed = -vy0;
  return res;
}

/** The blocks directly under the feet: the centre one first. */
export function supportCells(body, world) {
  const out = [];
  const p = body.pos, hw = body.w / 2;
  const y = Math.floor(p.y - 0.05);
  const cx = Math.floor(p.x), cz = Math.floor(p.z);
  const c = world.get(cx, y, cz);
  if (c) out.push([cx, y, cz, c]);
  const x0 = Math.floor(p.x - hw + E), x1 = Math.floor(p.x + hw - E);
  const z0 = Math.floor(p.z - hw + E), z1 = Math.floor(p.z + hw - E);
  for (let z = z0; z <= z1; z++)
    for (let x = x0; x <= x1; x++) {
      if (x === cx && z === cz) continue;
      const id = world.get(x, y, z);
      if (id) out.push([x, y, z, id]);
    }
  return out;
}
