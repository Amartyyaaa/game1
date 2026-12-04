// Built-in islands: the hub plaza, four featured islands made with the same
// smart blocks and rule cards players use, and the starter for new islands.
import { World, Builder } from '../world/world.js';
import { B } from '../world/blocks.js';
import { makeColorCrash } from './games/colorcrash.js';
import { makeCrumbleArena } from './games/crumble.js';
import { makeBopBrawl } from './games/bop.js';
import { makeDisasterIsle } from './games/disaster.js';
import { makeGhostGarden } from './games/ghost.js';
import { makeGemMine } from './games/mine.js';
import { makeSkyDrop } from './games/skydrop.js';
import { makeRingRush } from './games/rings.js';
import { makeCloudClimb } from './games/climb.js';
import { makeDashDerby } from './games/derby.js';
import { makeCupcakeTycoon } from './games/tycoon.js';
import { makeLazyLagoon } from './games/lagoon.js';

function makeNoise(seed) {
  const h = (x, z) => {
    let n = (x * 374761393 + z * 668265263 + seed * 1442695041) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const L = (a, b, t) => a + (b - a) * t;
  return (x, z) => {
    const xi = Math.floor(x), zi = Math.floor(z);
    const xf = x - xi, zf = z - zi;
    const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
    return L(L(h(xi, zi), h(xi + 1, zi), u), L(h(xi, zi + 1), h(xi + 1, zi + 1), u), v);
  };
}

function lampPost(b, x, y, z, h = 2) {
  for (let i = 0; i < h; i++) b.set(x, y + i, z, B.LOG);
  b.set(x, y + h, z, B.LAMP);
}

// ------------------------------------------------------------- Sunny Steps
function sunnySteps() {
  const w = new World(48, 40, 128);
  const b = new Builder(w, 101);
  b.island(24, 10, 8, 6, 7);
  b.set(24, 10, 6, B.SPAWN);
  b.tree(19, 11, 4, 4);
  b.tree(29, 11, 9, 3);
  b.box(23, 10, 12, 25, 10, 15, B.PLANKS);
  b.set(26, 11, 4, B.COIN);

  // A: stepping stones
  b.pad(24, 10, 18, 3, 3, B.YELLOW);
  b.pad(25, 11, 23, 3, 3, B.ORANGE);
  b.pad(23, 12, 28, 3, 3, B.PINK);
  b.pad(24, 12, 33, 3, 3, B.CYAN);
  b.set(24, 11, 18, B.COIN);
  b.set(25, 12, 23, B.COIN);
  b.set(23, 13, 28, B.COIN);

  // checkpoint + bounce pad up to the next level
  b.pad(24, 12, 39, 5, 5, B.STONE);
  b.set(24, 12, 38, B.CHECKPOINT);
  b.box(23, 12, 41, 25, 12, 41, B.BOUNCE);
  b.set(24, 17, 43, B.COIN);
  b.pad(24, 16, 46, 5, 5, B.PLANKS);
  lampPost(b, 22, 17, 48);

  // C: slippery ice with a kink
  b.box(23, 16, 49, 25, 16, 53, B.ICE);
  b.box(25, 16, 53, 27, 16, 58, B.ICE);
  b.set(24, 17, 51, B.COIN);
  b.set(26, 17, 56, B.COIN);

  // D: a conveyor that pushes you sideways
  b.box(25, 16, 59, 27, 16, 66, B.CONV_W);
  b.set(26, 17, 62, B.COIN);

  // checkpoint 2
  b.pad(26, 16, 70, 5, 5, B.STONE);
  b.set(26, 16, 70, B.CHECKPOINT);
  lampPost(b, 28, 17, 72);

  // E: blink blocks (wait for your colour!)
  b.pad(26, 16, 75, 3, 3, B.BLINK_A);
  b.pad(26, 16, 79, 3, 3, B.BLINK_B);
  b.pad(26, 16, 83, 3, 3, B.BLINK_A);
  b.pad(26, 16, 87, 3, 3, B.BLINK_B);
  b.set(26, 18, 79, B.COIN);
  b.set(26, 18, 87, B.COIN);

  // F: crumbling bridge
  b.box(25, 16, 90, 27, 16, 99, B.CRUMBLE);
  b.set(26, 17, 94, B.COIN);

  // G: boost strip and a long jump
  b.box(24, 16, 100, 28, 16, 104, B.STONE);
  b.box(25, 16, 101, 27, 16, 104, B.BOOST);
  b.set(26, 18, 107, B.COIN);

  // H: the finish island, behind a wall of vines
  b.island(26, 16, 118, 7, 8);
  b.box(24, 16, 110, 28, 16, 111, B.STONE);
  b.box(18, 17, 114, 34, 21, 116, B.BRICK);
  b.box(24, 17, 113, 28, 21, 113, B.VINE);
  b.set(26, 23, 115, B.COIN);
  b.box(25, 16, 119, 27, 16, 121, B.FINISH);
  b.tree(21, 17, 122, 4);
  b.tree(31, 17, 120, 3);
  lampPost(b, 23, 17, 119);
  lampPost(b, 29, 17, 119);
  b.set(26, 17, 124, B.COIN);
  b.sprinkle(16, 0, 32, 16, 0.3);
  b.sprinkle(17, 110, 36, 127, 0.3);
  return { world: w, rules: {}, theme: 'day' };
}

// -------------------------------------------------------------- Lava Tower
function lavaTower() {
  const w = new World(48, 72, 48);
  const b = new Builder(w, 202);
  b.island(24, 6, 24, 13, 6, { top: B.STONE, mid: B.STONE, low: B.BLACK });
  b.box(20, 7, 20, 28, 58, 28, B.BRICK);
  b.set(24, 6, 36, B.SPAWN);
  b.box(23, 6, 32, 25, 6, 34, B.PLANKS);
  // lava pools around the base (decoration, and a warning)
  b.box(13, 6, 17, 15, 6, 19, B.LAVA);
  b.box(33, 6, 28, 35, 6, 30, B.LAVA);

  // 3x3 steps spiral up around the tower, each one a double jump higher
  const steps = 26;
  for (let i = 0; i < steps; i++) {
    const a = Math.PI / 2 + i * 0.6;
    const c = Math.cos(a), s = Math.sin(a);
    const y = 7 + i * 2;
    const x = Math.round(24 + c * 7.4);
    const z = Math.round(24 + s * 7.4);
    let id = [B.STONE, B.PLANKS, B.ORANGE, B.STONE][i % 4];
    if (i % 9 === 4) id = B.CRUMBLE;
    if (i % 7 === 6) id = B.GLASS;
    b.box(x - 1, y, z - 1, x + 1, y, z + 1, id);
    if (i === 8 || i === 17) b.set(x, y, z, B.CHECKPOINT);
    if (i % 3 === 1) b.set(x, y + 2, z, B.COIN);
    // lamps set into the tower wall light the way
    if (i % 3 === 2) {
      const k = 4 / Math.max(Math.abs(c), Math.abs(s));
      b.set(Math.round(24 + c * k), y + 2, Math.round(24 + s * k), B.LAMP);
    }
  }
  // the top
  b.box(20, 59, 20, 28, 59, 28, B.STONE);
  b.box(23, 59, 23, 25, 59, 25, B.FINISH);
  // posts on the mid-edges keep the corner where the last step arrives clear
  for (const [x, z] of [[24, 20], [20, 24], [28, 24], [24, 28]]) lampPost(b, x, 60, z, 1);
  b.set(22, 61, 22, B.COIN);
  return { world: w, rules: { lava: 'normal', double: true }, theme: 'sunset' };
}

// ------------------------------------------------------------- Coin Canyon
function coinCanyon() {
  const w = new World(80, 48, 80);
  const b = new Builder(w, 303);
  const n1 = makeNoise(31), n2 = makeNoise(77), n3 = makeNoise(5);
  const heights = new Int16Array(80 * 80).fill(-1);
  const canyonZ = (x) => 40 + 9 * Math.sin(x / 9);
  for (let z = 0; z < 80; z++) {
    for (let x = 0; x < 80; x++) {
      const dx = x - 40, dz = z - 40;
      const r = Math.hypot(dx, dz);
      const edge = 35 + n3(x / 6, z / 6) * 4;
      if (r > edge) continue;
      let h = Math.round(12 + 5 * n1(x / 14, z / 14) + 2 * n2(x / 6, z / 6));
      const inCanyon = Math.abs(z - canyonZ(x)) < 3.2;
      if (inCanyon) h = 8;
      const depth = Math.round(4 + (edge - r) * 0.55);
      for (let y = Math.max(0, h - depth); y <= h; y++) {
        let id = B.STONE;
        if (y === h) id = inCanyon ? B.SAND : B.GRASS;
        else if (y > h - 3) id = inCanyon ? B.SAND : B.DIRT;
        w.set(x, y, z, id);
      }
      heights[z * 80 + x] = h;
    }
  }
  const H = (x, z) => heights[z * 80 + x];
  // mesas to glide from
  const mesas = [[18, 22, 3, 13], [58, 18, 3, 11], [64, 56, 2, 14], [22, 60, 3, 12], [40, 24, 2, 9], [44, 60, 2, 10]];
  for (const [mx, mz, r, tall] of mesas) {
    const base = Math.max(8, H(mx, mz));
    for (let y = base; y <= base + tall; y++) {
      const band = [B.SAND, B.ORANGE, B.SAND, B.BRICK][Math.floor((y - base) / 3) % 4];
      for (let z = mz - r; z <= mz + r; z++)
        for (let x = mx - r; x <= mx + r; x++)
          if ((x - mx) ** 2 + (z - mz) ** 2 <= r * r + 1) w.set(x, y, z, band);
    }
    w.set(mx, base + tall + 1, mz, B.COIN);
    // vines up one side
    for (let y = base + 1; y <= base + tall; y++) if (!w.get(mx, y, mz + r + 1)) w.set(mx, y, mz + r + 1, B.VINE);
  }
  // bridges over the canyon
  for (const bx of [20, 50]) {
    const cz = Math.round(canyonZ(bx));
    b.box(bx - 1, 12, cz - 5, bx + 1, 12, cz + 5, B.PLANKS);
  }
  // trees on the grass
  for (let i = 0; i < 22; i++) {
    const x = b.ri(8, 72), z = b.ri(8, 72);
    const h = H(x, z);
    if (h < 10 || Math.abs(z - canyonZ(x)) < 5) continue;
    if (w.get(x, h, z) !== B.GRASS || w.get(x, h + 1, z)) continue;
    b.tree(x, h + 1, z, b.ri(3, 5));
  }
  // coins: in the canyon, on hills, and floating along glide lines
  for (let x = 10; x < 72; x += 8) {
    const z = Math.round(canyonZ(x));
    if (H(x, z) >= 0) w.set(x, H(x, z) + 1, z, B.COIN);
  }
  for (let placed = 0, tries = 0; placed < 12 && tries < 500; tries++) {
    const x = b.ri(10, 70), z = b.ri(10, 70);
    const h = H(x, z);
    if (h < 0 || w.get(x, h + 1, z)) continue;
    w.set(x, h + 1, z, B.COIN);
    placed++;
  }
  const glide = [[18, 22, 40, 24], [58, 18, 64, 56], [22, 60, 44, 60]];
  for (const [ax, az, bx, bz] of glide) {
    for (let k = 1; k <= 3; k++) {
      const t = k / 4;
      const x = Math.round(ax + (bx - ax) * t), z = Math.round(az + (bz - az) * t);
      const h = Math.max(H(x, z), 8) + 7 - k;
      if (!w.get(x, h, z)) w.set(x, h, z, B.COIN);
    }
  }
  b.sprinkle(0, 0, 79, 79, 0.16);
  const sx = 40, sz = 70;
  const sh = H(sx, sz);
  b.box(sx - 1, sh, sz - 1, sx + 1, sh, sz + 1, B.PLANKS);
  w.set(sx, sh, sz, B.SPAWN);
  lampPost(b, sx + 2, sh + 1, sz + 1);
  return { world: w, rules: { coins: true, timer: 240, glider: true }, theme: 'day' };
}

// -------------------------------------------------------- Moonlight Garden
function moonGarden() {
  const w = new World(64, 60, 64);
  const b = new Builder(w, 404);
  b.island(32, 8, 10, 5, 5);
  b.set(32, 8, 9, B.SPAWN);
  lampPost(b, 29, 9, 8);
  lampPost(b, 35, 9, 12);
  const N = 15;
  let prev = [32, 8, 10];
  for (let i = 0; i < N; i++) {
    const a = -Math.PI / 2 + 0.75 + i * 0.7;
    const x = Math.round(32 + Math.cos(a) * 16);
    const z = Math.round(32 + Math.sin(a) * 16);
    const y = Math.round(10 + i * 2.6);
    const r = i % 3 === 2 ? 2 : 3;
    const flowers = [B.PINK, B.PURPLE, B.CYAN, B.YELLOW];
    b.island(x, y, z, r, 3, { top: B.GRASS, mid: B.DIRT, low: B.PURPLE });
    lampPost(b, x + (i % 2 ? 1 : -1), y + 1, z, 1);
    w.set(x - 1, y + 1, z + 1, flowers[i % 4]);
    if (i === 6 || i === 11) w.set(x, y, z, B.CHECKPOINT);
    if (i === 4) w.set(x + 1, y, z - 1, B.BOUNCE);
    // a coin floating on the way here
    const mx = Math.round((prev[0] + x) / 2), mz = Math.round((prev[2] + z) / 2), my = Math.max(prev[1], y) + 3;
    if (!w.get(mx, my, mz)) w.set(mx, my, mz, B.COIN);
    prev = [x, y, z];
  }
  // the moon temple at the top
  const [fx, fy, fz] = prev;
  const tx = Math.round(32 + (fx - 32) * 0.2), tz = Math.round(32 + (fz - 32) * 0.2), ty = fy + 3;
  b.box(tx - 4, ty, tz - 4, tx + 4, ty, tz + 4, B.WHITE);
  b.box(tx - 1, ty, tz - 1, tx + 1, ty, tz + 1, B.FINISH);
  for (const [dx, dz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) {
    b.box(tx + dx, ty + 1, tz + dz, tx + dx, ty + 4, tz + dz, B.GLASS);
    b.set(tx + dx, ty + 5, tz + dz, B.LAMP);
  }
  // stepping glass between the last islet and the temple
  const steps = 4;
  for (let k = 1; k < steps; k++) {
    const x = Math.round(fx + (tx - fx) * (k / steps)), z = Math.round(fz + (tz - fz) * (k / steps));
    const y = fy + Math.round((ty - fy) * (k / steps));
    b.box(x - 1, y, z - 1, x, y, z, B.GLASS);
  }
  // floating crystals for atmosphere
  for (let i = 0; i < 18; i++) {
    const x = b.ri(4, 60), y = b.ri(6, 54), z = b.ri(4, 60);
    if (!w.get(x, y, z) && !w.get(x, y - 1, z) && !w.get(x, y + 1, z)) w.set(x, y, z, i % 2 ? B.LAMP : B.CRYSTAL);
  }
  b.sprinkle(0, 0, 63, 63, 0.35, [[B.TALL_GRASS, 0.4], [B.FLOWER_BLUE, 0.25], [B.FLOWER_RED, 0.12], [B.MUSHROOM, 0.23]]);
  return { world: w, rules: { moon: true, night: true }, theme: 'night' };
}

// Genres, in the order the Games panel shows them.
export const KINDS = [
  { id: 'obby', name: 'Obby', color: '#f59e0b' },
  { id: 'party', name: 'Party', color: '#ec4899' },
  { id: 'survival', name: 'Survival', color: '#ef4444' },
  { id: 'adventure', name: 'Adventure', color: '#22c55e' },
  { id: 'racing', name: 'Racing', color: '#06b6d4' },
  { id: 'tycoon', name: 'Tycoon', color: '#a855f7' },
  { id: 'chill', name: 'Chill', color: '#3b82f6' },
];

// mg: the island runs a minigame (rounds, bots...), so it can't be remixed as a plain island
export const FEATURED = [
  { id: 'sunny', name: 'Sunny Steps', kind: 'obby', blurb: 'The classic obstacle run. Meet every smart block.', color: '#facc15', rules: {}, make: sunnySteps },
  { id: 'lava', name: 'Lava Tower', kind: 'obby', blurb: 'Climb the spiral before the lava catches you.', color: '#ff5a1f', rules: { lava: 'normal', double: true }, make: lavaTower },
  { id: 'moon', name: 'Moonlight Garden', kind: 'obby', blurb: 'Floaty jumps between glowing islets at night.', color: '#8b5cf6', rules: { moon: true, night: true }, make: moonGarden },
  { id: 'climb', name: 'Cloud Climb', kind: 'obby', mg: true, blurb: 'A tower of clouds with a new spiral obby every time you play. Reach the summit!', color: '#38bdf8', tags: ['new every time'], make: makeCloudClimb },
  { id: 'skydrop', name: 'Sky Drop', kind: 'obby', mg: true, blurb: 'Fall down four glass shafts, dodge the plates and splash into the water.', color: '#0ea5e9', tags: ['dropper'], make: makeSkyDrop },
  { id: 'colorcrash', name: 'Color Crash', kind: 'party', mg: true, blurb: 'Run to the colour that is called before the floor drops. Last one standing wins.', color: '#f43f5e', tags: ['vs bots'], make: makeColorCrash },
  { id: 'crumble', name: 'Crumble Arena', kind: 'party', mg: true, blurb: 'Three floors that fall away under your feet. Keep moving and stay out of the lava.', color: '#22d3ee', tags: ['vs bots'], make: makeCrumbleArena },
  { id: 'bop', name: 'Bop Brawl', kind: 'party', mg: true, blurb: 'Bop everyone off a shrinking sky arena. Grab the power orb for mega bops.', color: '#fb7185', tags: ['vs bots'], make: makeBopBrawl },
  { id: 'rings', name: 'Ring Rush', kind: 'racing', mg: true, blurb: 'Glide through glowing rings across the sky. Ride the updrafts and chase a gold medal.', color: '#22d3ee', tags: ['glider'], rules: { glider: true }, make: makeRingRush },
  { id: 'derby', name: 'Dash Derby', kind: 'racing', mg: true, blurb: 'Race five bots along a sky track full of hurdles, gaps and boost strips.', color: '#84cc16', tags: ['vs bots'], make: makeDashDerby },
  { id: 'disaster', name: 'Disaster Isle', kind: 'survival', mg: true, blurb: 'Meteors, a tornado, lightning, an earthquake and acid rain. Survive all five with three hearts.', color: '#f97316', tags: ['vs bots'], make: makeDisasterIsle },
  { id: 'ghost', name: 'Ghost Garden', kind: 'survival', mg: true, blurb: 'A new hedge maze every night. Grab 8 lanterns and escape before the ghosts catch you.', color: '#6366f1', tags: ['spooky'], make: makeGhostGarden },
  { id: 'canyon', name: 'Coin Canyon', kind: 'adventure', blurb: 'Grab every coin against the clock. Glide from the mesas.', color: '#eab308', rules: { coins: true, timer: 240, glider: true }, make: coinCanyon },
  { id: 'mine', name: 'Gem Mine', kind: 'adventure', mg: true, blurb: 'Dig for ores and gems, sell them, upgrade your pickaxe and reach the Crystal Core.', color: '#a855f7', tags: ['simulator'], make: makeGemMine },
  { id: 'tycoon', name: 'Cupcake Tycoon', kind: 'tycoon', mg: true, blurb: 'Build a bakery: droppers, conveyors, sprinkle machines and a grand opening.', color: '#f472b6', tags: ['tycoon'], make: makeCupcakeTycoon },
  { id: 'lagoon', name: 'Lazy Lagoon', kind: 'chill', mg: true, blurb: 'Cast, hook and reel in 12 kinds of fish on a quiet tropical island.', color: '#2dd4bf', tags: ['fishing'], make: makeLazyLagoon },
];

export function featuredById(id) {
  return FEATURED.find((f) => f.id === id) || null;
}

/** The starter island for a brand-new creation. */
export function newIslandWorld() {
  const w = new World(64, 48, 64);
  const b = new Builder(w, Math.floor(Math.random() * 1e6));
  b.island(32, 12, 32, 8, 8);
  w.set(32, 12, 32, B.SPAWN);
  b.tree(27, 13, 28, 4);
  b.sprinkle(22, 22, 42, 42, 0.12);
  return w;
}
