// Packing islands into compact strings: for saving, for the community
// gallery and for share codes people can paste to each other.
import { World, MAX_SIZE } from '../world/world.js';
import { sanitizeRules } from './rules.js';
import { BLOCKS } from '../world/blocks.js';

const CODE_PREFIX = 'ISLE1.';
const RAW_PREFIX = 'ISLE0.';

function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromB64(str) {
  const s = atob(str);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

const toUrl = (b64) => b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromUrl = (s) => {
  const b = s.replace(/-/g, '+').replace(/_/g, '/');
  return b + '==='.slice((b.length + 3) % 4);
};

/** Run-length encode the voxel bytes: [id, varint count]... */
function rle(data) {
  const out = [];
  let i = 0;
  while (i < data.length) {
    const id = data[i];
    let n = 1;
    while (i + n < data.length && data[i + n] === id) n++;
    out.push(id);
    let c = n;
    while (c >= 0x80) {
      out.push((c & 0x7f) | 0x80);
      c >>>= 7;
    }
    out.push(c);
    i += n;
  }
  return Uint8Array.from(out);
}

function unrle(bytes, total) {
  const out = new Uint8Array(total);
  let o = 0, i = 0;
  while (i < bytes.length && o < total) {
    const id = bytes[i++];
    let n = 0, shift = 0, b;
    do {
      b = bytes[i++];
      n |= (b & 0x7f) << shift;
      shift += 7;
    } while (b & 0x80 && shift < 35);
    // unknown block ids from a newer version become air
    const safe = BLOCKS[id] ? id : 0;
    out.fill(safe, o, Math.min(total, o + n));
    o += n;
  }
  return out;
}

export function packWorld(world) {
  return toB64(rle(world.data));
}

export function unpackWorld(str, size) {
  const [sx, sy, sz] = size.map((v) => Math.max(8, Math.min(v | 0, 256)));
  if (sx > MAX_SIZE.x || sy > MAX_SIZE.y || sz > MAX_SIZE.z) throw new Error('Island too big');
  const w = new World(sx, sy, sz);
  w.data.set(unrle(fromB64(str), sx * sy * sz));
  return w;
}

async function deflate(bytes) {
  const cs = new CompressionStream('deflate-raw');
  const stream = new Blob([bytes]).stream().pipeThrough(cs);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function inflate(bytes) {
  const ds = new DecompressionStream('deflate-raw');
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** island: { name, rules, world, author } -> share code string */
export async function encodeIsland({ name, rules, world, author = '' }) {
  const json = JSON.stringify({
    v: 1,
    n: String(name || 'Island').slice(0, 40),
    a: String(author || '').slice(0, 24),
    r: rules || {},
    s: [world.sx, world.sy, world.sz],
    d: packWorld(world),
  });
  const bytes = new TextEncoder().encode(json);
  if (typeof CompressionStream === 'function') {
    try {
      return CODE_PREFIX + toUrl(toB64(await deflate(bytes)));
    } catch { /* fall through */ }
  }
  return RAW_PREFIX + toUrl(toB64(bytes));
}

export async function decodeIsland(code) {
  const c = String(code || '').trim().replace(/\s+/g, '');
  let bytes;
  if (c.startsWith(CODE_PREFIX)) {
    if (typeof DecompressionStream !== 'function') throw new Error('This browser cannot read compressed codes');
    bytes = await inflate(fromB64(fromUrl(c.slice(CODE_PREFIX.length))));
  } else if (c.startsWith(RAW_PREFIX)) {
    bytes = fromB64(fromUrl(c.slice(RAW_PREFIX.length)));
  } else {
    throw new Error('That is not an island code');
  }
  const obj = JSON.parse(new TextDecoder().decode(bytes));
  if (!obj || obj.v !== 1 || !Array.isArray(obj.s)) throw new Error('Unknown island format');
  return {
    name: String(obj.n || 'Island').slice(0, 40),
    author: String(obj.a || '').slice(0, 24),
    rules: sanitizeRules(obj.r),
    world: unpackWorld(obj.d, obj.s),
  };
}

/** A short stable fingerprint, used to put players of the same island together. */
export function hashString(s) {
  let h1 = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h1 ^= s.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return (h1 >>> 0).toString(36);
}
