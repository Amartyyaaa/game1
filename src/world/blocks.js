// Block registry: every block type, how it looks and how it behaves.
//
// "Smart blocks" are the heart of Isleforge: instead of writing scripts,
// creators place blocks that already know how to behave (bounce, boost,
// crumble, blink...). To add a new block: add an entry to DEFS below,
// give it a pattern (see blockMaterial.js) and, if it has a new behaviour,
// handle it in game/session.js.

// Pattern ids understood by the block shader (blockMaterial.js).
export const PAT = {
  PLAIN: 0, GRASS: 1, SPECKLE: 2, STONE: 3, PLANKS: 4, LOG: 5, LEAVES: 6, BRICK: 7,
  GLASS: 8, BOUNCE: 9, BOOST: 10, ICE: 11, LAVA: 12, CRUMBLE: 13, BLINK_A: 14, BLINK_B: 15,
  CONV_N: 16, CONV_E: 17, CONV_S: 18, CONV_W: 19, VINE: 20, CHECKPOINT: 21, FINISH: 22,
  SPAWN: 23, LAMP: 24, COIN: 25, WATER: 26, GRASS_TUFT: 27, FLOWER_RED: 28, FLOWER_YELLOW: 29,
  FLOWER_BLUE: 30, MUSHROOM: 31, ORE: 32, CRYSTAL: 33, CLOUD: 34, GEM: 35,
};
// patterns drawn on crossed quads instead of cube faces
export const PLANT_PATS = [27, 28, 29, 30, 31];

export const B = {
  AIR: 0,
  GRASS: 1, DIRT: 2, STONE: 3, SAND: 4, PLANKS: 5, LOG: 6, LEAVES: 7, BRICK: 8, SNOW: 9, GLASS: 10,
  RED: 11, ORANGE: 12, YELLOW: 13, LIME: 14, GREEN: 15, CYAN: 16, BLUE: 17, PURPLE: 18, PINK: 19,
  WHITE: 20, BLACK: 21,
  BOUNCE: 30, BOOST: 31, ICE: 32, LAVA: 33, CRUMBLE: 34, BLINK_A: 35, BLINK_B: 36,
  CONV_N: 37, CONV_E: 38, CONV_S: 39, CONV_W: 40, VINE: 41,
  CHECKPOINT: 42, FINISH: 43, SPAWN: 44, COIN: 45, LAMP: 46,
  WATER: 47, TALL_GRASS: 48, FLOWER_RED: 49, FLOWER_YELLOW: 50, FLOWER_BLUE: 51, MUSHROOM: 52,
  COAL_ORE: 53, COPPER_ORE: 54, IRON_ORE: 55, GOLD_ORE: 56, RUBY_ORE: 57, SAPPHIRE_ORE: 58, DIAMOND_ORE: 59,
  CRYSTAL: 60, CLOUD: 61,
};

const base = {
  solid: true,      // player collides with it
  opaque: true,     // hides neighbouring faces and casts ambient occlusion
  group: 'solid',   // which mesh it lives in: solid | cutout | glass | none
  kill: false,      // touching it sends you back to your checkpoint
  bounce: 0,        // upward launch speed when landed on
  slippery: false,  // ice physics
  boost: false,     // speed boost
  conveyor: null,   // [dx, dz] push direction
  climb: false,     // vines
  water: false,     // swim in it; it breaks your fall
  emissive: false,  // glows in the dark
  shape: 'cube',    // cube | plant (two crossed quads)
  plantH: 0.9,      // height of a plant
  cat: 'build',
};

const DEFS = [
  // --- Nature ---
  { id: B.GRASS, key: 'grass', name: 'Grass', color: 0x6cc24a, pat: PAT.GRASS, cat: 'nature' },
  { id: B.DIRT, key: 'dirt', name: 'Dirt', color: 0x9b6a43, pat: PAT.SPECKLE, cat: 'nature' },
  { id: B.STONE, key: 'stone', name: 'Stone', color: 0x9ba3ad, pat: PAT.STONE, cat: 'nature' },
  { id: B.SAND, key: 'sand', name: 'Sand', color: 0xf0d58c, pat: PAT.SPECKLE, cat: 'nature' },
  { id: B.SNOW, key: 'snow', name: 'Snow', color: 0xf4f8ff, pat: PAT.SPECKLE, cat: 'nature' },
  { id: B.LOG, key: 'log', name: 'Log', color: 0x8a5a33, pat: PAT.LOG, cat: 'nature' },
  { id: B.LEAVES, key: 'leaves', name: 'Leaves', color: 0x3f9e4a, pat: PAT.LEAVES, cat: 'nature' },
  { id: B.PLANKS, key: 'planks', name: 'Planks', color: 0xc8955a, pat: PAT.PLANKS, cat: 'nature' },
  { id: B.BRICK, key: 'brick', name: 'Brick', color: 0xc4553f, pat: PAT.BRICK, cat: 'nature' },
  { id: B.GLASS, key: 'glass', name: 'Glass', color: 0xd6f3ff, pat: PAT.GLASS, cat: 'nature', opaque: false, group: 'glass' },
  { id: B.CLOUD, key: 'cloud', name: 'Cloud', color: 0xf8fbff, pat: PAT.CLOUD, cat: 'nature' },
  { id: B.COAL_ORE, key: 'coal_ore', name: 'Coal Ore', color: 0x23252b, pat: PAT.ORE, cat: 'nature' },
  { id: B.COPPER_ORE, key: 'copper_ore', name: 'Copper Ore', color: 0xe07b39, pat: PAT.ORE, cat: 'nature' },
  { id: B.IRON_ORE, key: 'iron_ore', name: 'Iron Ore', color: 0xd9c2a7, pat: PAT.ORE, cat: 'nature' },
  { id: B.GOLD_ORE, key: 'gold_ore', name: 'Gold Ore', color: 0xffcf3a, pat: PAT.ORE, cat: 'nature' },
  { id: B.RUBY_ORE, key: 'ruby_ore', name: 'Ruby Ore', color: 0xff2d55, pat: PAT.GEM, cat: 'nature', emissive: true },
  { id: B.SAPPHIRE_ORE, key: 'sapphire_ore', name: 'Sapphire Ore', color: 0x2f6bff, pat: PAT.GEM, cat: 'nature', emissive: true },
  { id: B.DIAMOND_ORE, key: 'diamond_ore', name: 'Diamond Ore', color: 0x7ff5ff, pat: PAT.GEM, cat: 'nature', emissive: true },
  { id: B.CRYSTAL, key: 'crystal', name: 'Crystal', color: 0xc084fc, pat: PAT.CRYSTAL, cat: 'nature', emissive: true },

  // --- Decorations: plants that sway in the wind (you walk through them) ---
  { id: B.TALL_GRASS, key: 'tall_grass', name: 'Tall Grass', color: 0x5fb83f, pat: PAT.GRASS_TUFT, cat: 'deco', solid: false, opaque: false, group: 'plant', shape: 'plant', plantH: 0.85 },
  { id: B.FLOWER_RED, key: 'flower_red', name: 'Red Flower', color: 0xf43f5e, pat: PAT.FLOWER_RED, cat: 'deco', solid: false, opaque: false, group: 'plant', shape: 'plant', plantH: 0.8 },
  { id: B.FLOWER_YELLOW, key: 'flower_yellow', name: 'Yellow Flower', color: 0xfacc15, pat: PAT.FLOWER_YELLOW, cat: 'deco', solid: false, opaque: false, group: 'plant', shape: 'plant', plantH: 0.8 },
  { id: B.FLOWER_BLUE, key: 'flower_blue', name: 'Blue Flower', color: 0x60a5fa, pat: PAT.FLOWER_BLUE, cat: 'deco', solid: false, opaque: false, group: 'plant', shape: 'plant', plantH: 0.8 },
  { id: B.MUSHROOM, key: 'mushroom', name: 'Mushroom', color: 0xef4444, pat: PAT.MUSHROOM, cat: 'deco', solid: false, opaque: false, group: 'plant', shape: 'plant', plantH: 0.62 },

  // --- Toy colours ---
  { id: B.RED, key: 'red', name: 'Red', color: 0xef4444, pat: PAT.PLAIN, cat: 'color' },
  { id: B.ORANGE, key: 'orange', name: 'Orange', color: 0xf97316, pat: PAT.PLAIN, cat: 'color' },
  { id: B.YELLOW, key: 'yellow', name: 'Yellow', color: 0xfacc15, pat: PAT.PLAIN, cat: 'color' },
  { id: B.LIME, key: 'lime', name: 'Lime', color: 0x9be22d, pat: PAT.PLAIN, cat: 'color' },
  { id: B.GREEN, key: 'green', name: 'Green', color: 0x22c55e, pat: PAT.PLAIN, cat: 'color' },
  { id: B.CYAN, key: 'cyan', name: 'Cyan', color: 0x22d3ee, pat: PAT.PLAIN, cat: 'color' },
  { id: B.BLUE, key: 'blue', name: 'Blue', color: 0x3b82f6, pat: PAT.PLAIN, cat: 'color' },
  { id: B.PURPLE, key: 'purple', name: 'Purple', color: 0x8b5cf6, pat: PAT.PLAIN, cat: 'color' },
  { id: B.PINK, key: 'pink', name: 'Pink', color: 0xf472b6, pat: PAT.PLAIN, cat: 'color' },
  { id: B.WHITE, key: 'white', name: 'White', color: 0xf1f5f9, pat: PAT.PLAIN, cat: 'color' },
  { id: B.BLACK, key: 'black', name: 'Charcoal', color: 0x2b3240, pat: PAT.PLAIN, cat: 'color' },

  // --- Smart blocks ---
  { id: B.BOUNCE, key: 'bounce', name: 'Bounce Pad', color: 0xff4fa3, pat: PAT.BOUNCE, cat: 'smart', bounce: 17, desc: 'Launches you high into the air.' },
  { id: B.BOOST, key: 'boost', name: 'Boost Strip', color: 0xa3e635, pat: PAT.BOOST, cat: 'smart', boost: true, desc: 'Run super fast for a moment.' },
  { id: B.ICE, key: 'ice', name: 'Ice', color: 0xbfe9ff, pat: PAT.ICE, cat: 'smart', slippery: true, desc: 'Slippery! Hard to stop on.' },
  { id: B.LAVA, key: 'lava', name: 'Lava', color: 0xff5a1f, pat: PAT.LAVA, cat: 'smart', kill: true, emissive: true, desc: 'Touch it and you respawn.' },
  { id: B.CRUMBLE, key: 'crumble', name: 'Crumble', color: 0xd9a66b, pat: PAT.CRUMBLE, cat: 'smart', desc: 'Falls apart soon after you step on it.' },
  { id: B.BLINK_A, key: 'blinka', name: 'Blink (Pink)', color: 0xd946ef, pat: PAT.BLINK_A, cat: 'smart', opaque: false, group: 'cutout', desc: 'Solid and ghost in turns with Teal.' },
  { id: B.BLINK_B, key: 'blinkb', name: 'Blink (Teal)', color: 0x14b8a6, pat: PAT.BLINK_B, cat: 'smart', opaque: false, group: 'cutout', desc: 'Solid while Pink is a ghost.' },
  { id: B.CONV_N, key: 'conveyor', name: 'Conveyor', color: 0x3a4150, pat: PAT.CONV_N, cat: 'smart', conveyor: [0, -1], desc: 'Carries you along. Faces the way you look when placed.' },
  { id: B.CONV_E, key: 'conveyor_e', name: 'Conveyor', color: 0x3a4150, pat: PAT.CONV_E, cat: 'hidden', conveyor: [1, 0] },
  { id: B.CONV_S, key: 'conveyor_s', name: 'Conveyor', color: 0x3a4150, pat: PAT.CONV_S, cat: 'hidden', conveyor: [0, 1] },
  { id: B.CONV_W, key: 'conveyor_w', name: 'Conveyor', color: 0x3a4150, pat: PAT.CONV_W, cat: 'hidden', conveyor: [-1, 0] },
  { id: B.VINE, key: 'vine', name: 'Vines', color: 0x4caf50, pat: PAT.VINE, cat: 'smart', solid: false, opaque: false, group: 'cutout', climb: true, desc: 'Climb it: hold Jump or Forward.' },
  { id: B.LAMP, key: 'lamp', name: 'Lamp', color: 0xffd98a, pat: PAT.LAMP, cat: 'smart', emissive: true, desc: 'Glows. Great for Night islands.' },
  { id: B.WATER, key: 'water', name: 'Water', color: 0x1f8fd6, pat: PAT.WATER, cat: 'smart', solid: false, opaque: false, group: 'water', water: true, desc: 'Swim in it: hold Jump to swim up. Breaks any fall.' },

  // --- Game pieces ---
  { id: B.SPAWN, key: 'spawn', name: 'Spawn', color: 0xe8f4ff, pat: PAT.SPAWN, cat: 'game', desc: 'Where players start. One per island.' },
  { id: B.CHECKPOINT, key: 'checkpoint', name: 'Checkpoint', color: 0x3b82f6, pat: PAT.CHECKPOINT, cat: 'game', desc: 'Step on it to save your progress.' },
  { id: B.FINISH, key: 'finish', name: 'Finish', color: 0xf5f5f5, pat: PAT.FINISH, cat: 'game', emissive: true, desc: 'Reach it to win the island.' },
  { id: B.COIN, key: 'coin', name: 'Coin', color: 0xffc83d, pat: PAT.COIN, cat: 'game', solid: false, opaque: false, group: 'none', desc: 'Collect for coins. Needed for Coin Rush.' },
];

export const BLOCKS = new Array(256).fill(null);
for (const d of DEFS) BLOCKS[d.id] = { ...base, ...d };

// Fast lookup tables used by the mesher and physics.
export const SOLID = new Uint8Array(256);
export const OPAQUE = new Uint8Array(256);
export const WATER = new Uint8Array(256);
for (const d of DEFS) {
  const b = BLOCKS[d.id];
  SOLID[b.id] = b.solid ? 1 : 0;
  OPAQUE[b.id] = b.opaque ? 1 : 0;
  WATER[b.id] = b.water ? 1 : 0;
}

const BY_KEY = new Map(DEFS.map((d) => [d.key, d.id]));
export const blockByKey = (key) => BLOCKS[BY_KEY.get(key)] || null;

// Blocks the palette shows, in order.
export const PALETTE_GROUPS = [
  { name: 'Smart blocks', cat: 'smart' },
  { name: 'Game pieces', cat: 'game' },
  { name: 'Nature', cat: 'nature' },
  { name: 'Decorations', cat: 'deco' },
  { name: 'Toy colours', cat: 'color' },
].map((g) => ({ ...g, blocks: DEFS.filter((d) => d.cat === g.cat).map((d) => d.id) }));

export const isConveyor = (id) => id >= B.CONV_N && id <= B.CONV_W;

// Conveyors take the direction the builder is facing.
export function orientBlock(id, yaw) {
  if (!isConveyor(id)) return id;
  // yaw: camera yaw; looking direction = (-sin yaw, -cos yaw)
  const lx = -Math.sin(yaw), lz = -Math.cos(yaw);
  if (Math.abs(lx) > Math.abs(lz)) return lx > 0 ? B.CONV_E : B.CONV_W;
  return lz > 0 ? B.CONV_S : B.CONV_N;
}

// Blink blocks swap every BLINK_PERIOD seconds.
export const BLINK_PERIOD = 2.0;
export const blinkPhase = (t) => Math.floor(t / BLINK_PERIOD) % 2;
export const blinkWarn = (t) => {
  const r = (t % BLINK_PERIOD) / BLINK_PERIOD;
  return r > 0.72 ? (r - 0.72) / 0.28 : 0;
};

/** Is block `id` solid at time `t`? (Blink blocks depend on time.) */
export function solidNow(id, t) {
  if (id === B.BLINK_A) return blinkPhase(t) === 0;
  if (id === B.BLINK_B) return blinkPhase(t) === 1;
  return SOLID[id] === 1;
}
