// The hub plaza: a big floating island with a fountain in the middle and a
// portal for every game, grouped by genre along its four sides. The layout
// is built from the list of games, so a new game gets a portal by itself.
import { World, Builder } from '../world/world.js';
import { B, BLOCKS } from '../world/blocks.js';
import { FEATURED, KINDS } from './islands.js';

const C = 64;
const Y = 12;
const D = 36;           // distance from the centre to the portal rows
const GAP = 9;          // space between portals in a row

const SIDES = [
  { name: 'Obby Peaks', kinds: ['obby'], dir: 'n' },
  { name: 'Party & Race Park', kinds: ['party', 'racing'], dir: 'e' },
  { name: 'Adventure Trail', kinds: ['survival', 'adventure'], dir: 's' },
  { name: 'Build & Chill Bay', kinds: ['tycoon', 'chill'], dir: 'w', extra: true },
];

const TOY = [B.RED, B.ORANGE, B.YELLOW, B.LIME, B.GREEN, B.CYAN, B.BLUE, B.PURPLE, B.PINK];

/** The toy block closest to a CSS hex colour (for portal arches). */
function nearestToy(hex) {
  const v = parseInt(hex.slice(1), 16);
  const r = (v >> 16) & 255, g = (v >> 8) & 255, b = v & 255;
  let best = B.BLUE, bd = Infinity;
  for (const id of TOY) {
    const c = BLOCKS[id].color;
    const d = (((c >> 16) & 255) - r) ** 2 + (((c >> 8) & 255) - g) ** 2 + ((c & 255) - b) ** 2;
    if (d < bd) { bd = d; best = id; }
  }
  return best;
}

function lampPost(b, x, y, z, h = 2) {
  for (let i = 0; i < h; i++) b.set(x, y + i, z, B.LOG);
  b.set(x, y + h, z, B.LAMP);
}

export function hubWorld() {
  const w = new World(128, 44, 128);
  const b = new Builder(w, 7);
  b.island(C, Y, C, 50, 16);
  const kindName = Object.fromEntries(KINDS.map((k) => [k.id, k.name]));

  // the plaza, a ring path, and a square boulevard in front of the portals
  for (let z = 0; z < 128; z++)
    for (let x = 0; x < 128; x++) {
      if (w.get(x, Y, z) !== B.GRASS) continue;
      const r = Math.hypot(x - C + 0.5, z - C + 0.5);
      const box = Math.max(Math.abs(x - C + 0.5), Math.abs(z - C + 0.5));
      if (r <= 11.5) w.set(x, Y, z, B.STONE);
      else if (r >= 17 && r <= 19) w.set(x, Y, z, B.PLANKS);
      else if (box >= D - 6 && box <= D - 3) w.set(x, Y, z, B.PLANKS);
    }
  // four paths out from the plaza
  for (let s = 11; s <= D - 3; s++)
    for (let o = -1; o <= 1; o++) {
      for (const [x, z] of [[C + o, C - s], [C + o, C + s], [C + s, C + o], [C - s, C + o]]) if (w.get(x, Y, z) === B.GRASS) w.set(x, Y, z, B.STONE);
    }

  // the fountain: a pool of water with a glowing crystal on a pillar
  for (let z = C - 5; z <= C + 5; z++)
    for (let x = C - 5; x <= C + 5; x++) {
      const r = Math.hypot(x - C + 0.5, z - C + 0.5);
      if (r <= 3.6) w.set(x, Y + 1, z, B.WATER);
      else if (r <= 4.6) w.set(x, Y + 1, z, B.WHITE);
    }
  b.box(C, Y + 1, C, C, Y + 3, C, B.WHITE);
  w.set(C, Y + 4, C, B.CRYSTAL);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    lampPost(b, Math.round(C + Math.cos(a) * 13.5), Y + 1, Math.round(C + Math.sin(a) * 13.5), 2);
  }

  // portals, side by side
  const portals = [];
  const signs = [];
  const arch = (cx, cz, axis, color, target, label, sub) => {
    for (let i = -2; i <= 2; i++)
      for (let h = 1; h <= 6; h++) {
        if (Math.abs(i) !== 2 && h !== 6) continue;
        w.set(axis === 'x' ? cx + i : cx, Y + h, axis === 'x' ? cz : cz + i, color);
      }
    w.set(axis === 'x' ? cx - 2 : cx, Y + 7, axis === 'x' ? cz : cz - 2, B.LAMP);
    w.set(axis === 'x' ? cx + 2 : cx, Y + 7, axis === 'x' ? cz : cz + 2, B.LAMP);
    for (let i = -2; i <= 2; i++)
      for (let d = -2; d <= 2; d++) w.set(axis === 'x' ? cx + i : cx + d, Y, axis === 'x' ? cz + d : cz + i, B.STONE);
    // a short path from the boulevard to the arch
    for (let s = 3; s <= 4; s++)
      for (let o = -1; o <= 1; o++) {
        const x = axis === 'x' ? cx + o : cx + Math.sign(C - cx) * s;
        const z = axis === 'x' ? cz + Math.sign(C - cz) * s : cz + o;
        if (w.get(x, Y, z) === B.GRASS) w.set(x, Y, z, B.STONE);
      }
    portals.push({ x: cx, y: Y + 1, z: cz, axis, color, target, label, sub });
  };
  for (const side of SIDES) {
    const items = FEATURED.filter((f) => side.kinds.includes(f.kind)).map((f) => ({
      target: 'featured:' + f.id, label: f.name, sub: `${kindName[f.kind]}${f.tags?.length ? ' · ' + f.tags[0] : ''}`, color: nearestToy(f.color),
    }));
    if (side.extra) {
      items.push(
        { target: 'gallery', label: 'Community Islands', sub: 'Play what others built', color: B.CYAN },
        { target: 'create', label: 'Create an Island', sub: 'Build your own game', color: B.GREEN },
        { target: 'mine', label: 'My Islands', sub: 'Edit, test and share', color: B.BLUE },
      );
    }
    const n = Math.min(items.length, 7);
    for (let i = 0; i < n; i++) {
      const off = Math.round((i - (n - 1) / 2) * GAP);
      const it = items[i];
      if (side.dir === 'n') arch(C + off, C - D, 'x', it.color, it.target, it.label, it.sub);
      else if (side.dir === 's') arch(C - off, C + D, 'x', it.color, it.target, it.label, it.sub);
      else if (side.dir === 'e') arch(C + D, C + off, 'z', it.color, it.target, it.label, it.sub);
      else arch(C - D, C - off, 'z', it.color, it.target, it.label, it.sub);
    }
    const sx = side.dir === 'e' ? C + D + 4 : side.dir === 'w' ? C - D - 4 : C;
    const sz = side.dir === 'n' ? C - D - 4 : side.dir === 's' ? C + D + 4 : C;
    signs.push({ x: sx + 0.5, y: Y + 11, z: sz + 0.5, text: side.name });
  }

  // wardrobe booth (between the plaza and the south-east corner)
  const WX = C + 20, WZ = C + 20;
  b.box(WX - 2, Y, WZ - 2, WX + 2, Y, WZ + 2, B.STONE);
  b.box(WX - 1, Y, WZ - 1, WX + 1, Y, WZ + 1, B.PINK);
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) b.box(WX + dx, Y + 1, WZ + dz, WX + dx, Y + 4, WZ + dz, B.LOG);
  b.box(WX - 3, Y + 5, WZ - 3, WX + 3, Y + 5, WZ + 3, B.PINK);
  b.box(WX - 2, Y + 6, WZ - 2, WX + 2, Y + 6, WZ + 2, B.WHITE);
  signs.push({ x: WX + 0.5, y: Y + 8.2, z: WZ + 0.5, text: 'Wardrobe', small: true });

  // a pond with flowers in the north-west
  const PX = C - 21, PZ = C - 20;
  for (let z = PZ - 5; z <= PZ + 5; z++)
    for (let x = PX - 6; x <= PX + 6; x++) {
      const r = Math.hypot((x - PX) / 1.25, z - PZ);
      if (r <= 3.8 && w.get(x, Y, z) === B.GRASS) {
        w.set(x, Y, z, B.WATER);
        w.set(x, Y - 1, z, B.WATER);
        if (w.get(x, Y - 2, z) === 0) w.set(x, Y - 2, z, B.SAND);
      } else if (r <= 4.6 && w.get(x, Y, z) === B.GRASS) w.set(x, Y, z, B.SAND);
    }

  // trees in the grassy squares between the paths, clear of everything
  const free = (x, z, rad) => {
    for (let dz = -rad; dz <= rad; dz++)
      for (let dx = -rad; dx <= rad; dx++) if (w.get(x + dx, Y, z + dz) !== B.GRASS || w.get(x + dx, Y + 1, z + dz)) return false;
    return true;
  };
  for (let i = 0, placed = 0; i < 400 && placed < 30; i++) {
    const x = b.ri(C - 46, C + 46), z = b.ri(C - 46, C + 46);
    const r = Math.hypot(x - C, z - C);
    if (r < 21 || r > 47) continue;
    if (!free(x, z, 3)) continue;
    b.tree(x, Y + 1, z, 3 + (i % 3));
    placed++;
  }
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    for (const rr of [22, 29]) lampPost(b, Math.round(C + Math.cos(a) * rr), Y + 1, Math.round(C + Math.sin(a) * rr), 2);
  }
  b.sprinkle(C - 48, C - 48, C + 48, C + 48, 0.12);
  // benches by the fountain
  for (const [x, z] of [[C - 7, C + 7], [C + 7, C + 7], [C - 7, C - 7], [C + 7, C - 7]]) b.box(x - 1, Y + 1, z, x + 1, Y + 1, z, B.PLANKS);

  return {
    world: w,
    spawn: { x: C + 0.5, y: Y + 1, z: C + 9.5, yaw: Math.PI },
    portals,
    signs,
    wardrobe: { x0: WX - 1, x1: WX + 2, z0: WZ - 1, z1: WZ + 2, y: Y + 1 },
    npc: { x: C - 3.5, y: Y + 1, z: C + 8.5, yaw: Math.PI * 0.85 },
    center: { x: C, y: Y, z: C },
  };
}
