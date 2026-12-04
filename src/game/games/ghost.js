// Ghost Garden: a hedge maze at night (a new one every time). Collect the
// eight glowing lanterns, then escape through the north gate. Ghosts drift
// along the paths; if one spots you it gives chase. Get caught and you lose
// a heart and wake up back at the entrance.
import * as THREE from 'three';
import { World, Builder } from '../../world/world.js';
import { B } from '../../world/blocks.js';
import { Minigame } from '../minigame.js';
import { registerMinigame } from './index.js';

const N = 9;          // maze cells per side
const S = 4;          // blocks per cell (1 hedge + 3 path)
const X0 = 5, Z0 = 5;
const FLOOR = 4;      // grass level
const H = 3;          // hedge height
const LANTERNS = 8;
const HEARTS = 3;
const START = [4, N - 1], EXIT = [4, 0];

const cellCentre = (i, j) => ({ x: X0 + i * S + 2.5, z: Z0 + j * S + 2.5 });

/** A random maze: walls[i][j] = { e, s } (is there a wall east / south of the cell). */
function makeMaze(rnd) {
  const open = Array.from({ length: N }, () => Array.from({ length: N }, () => ({ e: false, s: false })));
  const seen = Array.from({ length: N }, () => new Array(N).fill(false));
  const stack = [[START[0], START[1]]];
  seen[START[0]][START[1]] = true;
  while (stack.length) {
    const [i, j] = stack[stack.length - 1];
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([di, dj]) => [i + di, j + dj, di, dj]).filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < N && !seen[a][b]);
    if (!nb.length) { stack.pop(); continue; }
    const [a, b, di, dj] = nb[Math.floor(rnd() * nb.length)];
    if (di === 1) open[i][j].e = true;
    else if (di === -1) open[a][b].e = true;
    else if (dj === 1) open[i][j].s = true;
    else open[a][b].s = true;
    seen[a][b] = true;
    stack.push([a, b]);
  }
  // knock out a few extra walls so there are loops to escape along
  for (let k = 0; k < 14; k++) {
    const i = Math.floor(rnd() * (N - 1)), j = Math.floor(rnd() * (N - 1));
    if (rnd() < 0.5) open[i][j].e = true; else open[i][j].s = true;
  }
  return open;
}

function neighbours(open, i, j) {
  const out = [];
  if (i < N - 1 && open[i][j].e) out.push([i + 1, j]);
  if (i > 0 && open[i - 1][j].e) out.push([i - 1, j]);
  if (j < N - 1 && open[i][j].s) out.push([i, j + 1]);
  if (j > 0 && open[i][j - 1].s) out.push([i, j - 1]);
  return out;
}

export function makeGhostGarden() {
  const w = new World(48, 26, 48);
  const b = new Builder(w, Math.floor(Math.random() * 1e9));
  const rnd = () => b.rand();
  b.island(23, FLOOR, 23, 27, 7);
  const open = makeMaze(rnd);
  const L = X0, Rr = X0 + N * S;
  // every grid line is a hedge, then carve the openings
  for (let y = FLOOR + 1; y <= FLOOR + H; y++)
    for (let k = 0; k <= N; k++)
      for (let t = L; t <= Rr; t++) {
        w.set(L + k * S, y, t, B.LEAVES);
        w.set(t, y, Z0 + k * S, B.LEAVES);
      }
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const x0 = X0 + i * S, z0 = Z0 + j * S;
      for (let y = FLOOR + 1; y <= FLOOR + H; y++)
        for (let t = 1; t < S; t++) {
          if (open[i][j].e) w.set(x0 + S, y, z0 + t, B.AIR);
          if (open[i][j].s) w.set(x0 + t, y, z0 + S, B.AIR);
        }
    }
  // entrance (south) and the gate (north)
  const ent = cellCentre(...START), ex = cellCentre(...EXIT);
  for (let y = FLOOR + 1; y <= FLOOR + H; y++)
    for (let t = -1; t <= 1; t++) {
      w.set(Math.floor(ent.x) + t, y, Z0 + N * S, B.AIR);
      w.set(Math.floor(ex.x) + t, y, Z0, B.BLACK);
    }
  const gate = [];
  for (let y = FLOOR + 1; y <= FLOOR + H; y++) for (let t = -1; t <= 1; t++) gate.push([Math.floor(ex.x) + t, y, Z0]);
  // lamps on some hedge corners, paths of gravel and flowers
  for (let k = 0; k <= N; k += 3)
    for (let m = 0; m <= N; m += 3) w.set(X0 + k * S, FLOOR + H + 1, Z0 + m * S, B.LAMP);
  b.box(Math.floor(ent.x) - 2, FLOOR, Z0 + N * S + 1, Math.floor(ent.x) + 2, FLOOR, Z0 + N * S + 5, B.STONE);
  b.box(Math.floor(ex.x) - 2, FLOOR, 0, Math.floor(ex.x) + 2, FLOOR, Z0 - 1, B.STONE);
  b.box(Math.floor(ex.x) - 1, FLOOR, 1, Math.floor(ex.x) + 1, FLOOR, 2, B.FINISH);
  for (const [x, z] of [[Math.floor(ex.x) - 3, 2], [Math.floor(ex.x) + 3, 2], [Math.floor(ent.x) - 3, Z0 + N * S + 3], [Math.floor(ent.x) + 3, Z0 + N * S + 3]]) {
    b.box(x, FLOOR + 1, z, x, FLOOR + 3, z, B.BLACK);
    w.set(x, FLOOR + 4, z, B.LAMP);
  }
  b.sprinkle(0, 0, 47, 47, 0.22, [[B.TALL_GRASS, 0.45], [B.FLOWER_BLUE, 0.2], [B.MUSHROOM, 0.25], [B.FLOWER_RED, 0.1]]);
  // lanterns go in dead ends first, as far from the entrance as possible
  const cells = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    if ((i === START[0] && j === START[1]) || (i === EXIT[0] && j === EXIT[1])) continue;
    cells.push({ i, j, dead: neighbours(open, i, j).length === 1, far: Math.abs(i - START[0]) + Math.abs(j - START[1]) + rnd() * 2 });
  }
  cells.sort((a, b2) => (b2.dead - a.dead) || (b2.far - a.far));
  const lanterns = cells.slice(0, LANTERNS).map((c) => [c.i, c.j]);
  return {
    world: w, rules: { night: true }, theme: 'night',
    minigame: { type: 'ghost', open, lanterns, gate, spawn: { x: ent.x, z: Z0 + N * S + 3.5 } },
  };
}

// ------------------------------------------------------------- meshes
function ghostMesh() {
  const g = new THREE.Group();
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI / 2;
    pts.push(new THREE.Vector2(Math.sin(a) * 0.55, 1.5 + Math.cos(a) * 0.55));
  }
  pts.push(new THREE.Vector2(0.58, 0.9), new THREE.Vector2(0.66, 0.35), new THREE.Vector2(0.72, 0.1));
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts.reverse(), 24), new THREE.MeshStandardMaterial({
    color: 0xeef2ff, emissive: 0x8aa0ff, emissiveIntensity: 0.55, roughness: 0.6, transparent: true, opacity: 0.88, side: THREE.DoubleSide,
  }));
  const eyeM = new THREE.MeshBasicMaterial({ color: 0x0b1020 });
  for (const x of [-0.2, 0.2]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), eyeM);
    e.scale.set(1, 1.4, 0.6);
    e.position.set(x, 1.55, 0.5);
    body.add(e);
  }
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), eyeM);
  mouth.scale.set(1.2, 0.9, 0.5);
  mouth.position.set(0, 1.25, 0.53);
  body.add(mouth);
  g.add(body);
  g.userData.body = body;
  return g;
}

function lanternMesh() {
  const g = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({ color: 0x2b2f3a, roughness: 0.5, metalness: 0.6 });
  const glow = new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffb340, emissiveIntensity: 3, roughness: 0.3 });
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.34), glow);
  core.position.y = 0.35;
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.2, 4), frame);
  top.position.y = 0.66;
  top.rotation.y = Math.PI / 4;
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.42), frame);
  base.position.y = 0.1;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 6, 16), frame);
  ring.position.y = 0.82;
  g.add(core, top, base, ring);
  return g;
}

function disposeTree(o) {
  o.removeFromParent();
  o.traverse((c) => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
}

class GhostGarden extends Minigame {
  constructor(s, cfg) {
    super(s, cfg);
    this.objective = { type: 'custom', text: 'Collect the lanterns, then escape north' };
    this.hint = 'Esc: menu';
    this.noReset = true;
    this.open = cfg.open;
    this.hearts = HEARTS;
    this.inv = 0;
    this.got = 0;
    this.gateOpen = false;
    this.ghosts = [];
    this.lanterns = [];
    this.clock = 0;
  }

  start() {
    const g = this.g;
    for (const [i, j] of this.cfg.lanterns) {
      const m = lanternMesh();
      const c = cellCentre(i, j);
      m.position.set(c.x, FLOOR + 1, c.z);
      this.scene.add(m);
      this.lanterns.push({ mesh: m, i, j, got: false });
    }
    for (let k = 0; k < 3; k++) this.addGhost([[1, 1], [7, 2], [4, 4]][k]);
    this.respawnPlayer();
    this.announce('Ghost Garden', { color: '#c7d2fe', sub: `Find ${LANTERNS} lanterns, then escape through the north gate. Don't get caught!`, duration: 3.4 });
    g.sound.play('ghost');
  }

  respawnPlayer() {
    const sp = this.cfg.spawn;
    this.player.teleport(sp.x, FLOOR + 1, sp.z, Math.PI);
    this.g.cam.yaw = 0;
    this.g.cam.pitch = -0.5;
    this.g.cam.snapTo(this.player.body.pos);
  }

  addGhost([i, j]) {
    const mesh = ghostMesh();
    const c = cellCentre(i, j);
    mesh.position.set(c.x, FLOOR + 1, c.z);
    this.scene.add(mesh);
    this.ghosts.push({ mesh, i, j, next: null, path: [], chase: 0, speed: 2.5 + Math.random() * 0.5, phase: Math.random() * 6 });
  }

  cellOf(x, z) {
    const i = Math.floor((x - X0) / S), j = Math.floor((z - Z0) / S);
    return i >= 0 && j >= 0 && i < N && j < N ? [i, j] : null;
  }

  bfs(from, to) {
    const key = (i, j) => i * N + j;
    const prev = new Map([[key(...from), null]]);
    const q = [from];
    while (q.length) {
      const [i, j] = q.shift();
      if (i === to[0] && j === to[1]) break;
      for (const [a, b] of neighbours(this.open, i, j)) {
        const k = key(a, b);
        if (prev.has(k)) continue;
        prev.set(k, [i, j]);
        q.push([a, b]);
      }
    }
    if (!prev.has(key(...to))) return [];
    const path = [];
    for (let c = to; c && !(c[0] === from[0] && c[1] === from[1]); c = prev.get(key(...c))) path.unshift(c);
    return path;
  }

  /** Can a ghost in cell (i, j) see the player's cell along a straight, open corridor? */
  sees(i, j, pc) {
    if (!pc) return false;
    if (pc[0] === i) {
      const dj = Math.sign(pc[1] - j);
      if (Math.abs(pc[1] - j) > 4) return false;
      for (let y = j; y !== pc[1]; y += dj) if (!(dj > 0 ? this.open[i][y].s : this.open[i][y - 1].s)) return false;
      return true;
    }
    if (pc[1] === j) {
      const di = Math.sign(pc[0] - i);
      if (Math.abs(pc[0] - i) > 4) return false;
      for (let x = i; x !== pc[0]; x += di) if (!(di > 0 ? this.open[x][j].e : this.open[x - 1][j].e)) return false;
      return true;
    }
    return false;
  }

  updateGhosts(dt) {
    const g = this.g;
    const p = this.player.body.pos;
    const pc = this.s.state === 'playing' ? this.cellOf(p.x, p.z) : null;
    for (const gh of this.ghosts) {
      gh.phase += dt;
      const spotted = this.sees(gh.i, gh.j, pc);
      if (spotted && gh.chase <= 0) {
        g.sound.play('ghost');
        gh.path = [];
      }
      if (spotted) gh.chase = 4;
      gh.chase -= dt;
      if (!gh.next) {
        if (!gh.path.length) {
          const target = gh.chase > 0 && pc ? pc : [Math.floor(Math.random() * N), Math.floor(Math.random() * N)];
          gh.path = this.bfs([gh.i, gh.j], target);
          if (gh.chase > 0) gh.path = gh.path.slice(0, 2);
        }
        gh.next = gh.path.shift() || null;
      }
      const m = gh.mesh;
      if (gh.next) {
        const c = cellCentre(...gh.next);
        const dx = c.x - m.position.x, dz = c.z - m.position.z, d = Math.hypot(dx, dz);
        const sp = (gh.chase > 0 ? 4.4 : gh.speed) * dt;
        if (d <= sp) {
          m.position.x = c.x;
          m.position.z = c.z;
          [gh.i, gh.j] = gh.next;
          gh.next = null;
        } else {
          m.position.x += (dx / d) * sp;
          m.position.z += (dz / d) * sp;
          const want = Math.atan2(dx, dz);
          let diff = ((want - m.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
          if (diff < -Math.PI) diff += Math.PI * 2;
          m.rotation.y += diff * Math.min(1, dt * 6);
        }
      }
      m.position.y = FLOOR + 1 + 0.25 + Math.sin(gh.phase * 2.2) * 0.18;
      const body = m.userData.body;
      body.material.emissiveIntensity = gh.chase > 0 ? 1.4 + Math.sin(gh.phase * 12) * 0.4 : 0.55;
      body.material.emissive.setHex(gh.chase > 0 ? 0xff5b8a : 0x8aa0ff);
      // caught!
      if (this.s.state === 'playing' && this.inv <= 0 && Math.hypot(m.position.x - p.x, m.position.z - p.z) < 0.85 && p.y < FLOOR + 3.2) this.caught();
    }
  }

  caught() {
    const g = this.g;
    this.hearts--;
    g.sound.play('hurt');
    g.cam.shake = 0.6;
    const p = this.player.body.pos;
    g.particles.emit(p.x, p.y + 1, p.z, 20, { colors: [0xeef2ff, 0xa5b4fc], speed: 3, up: 3, life: 0.8, size: 0.14 });
    if (this.hearts <= 0) {
      this.finish({ won: false, title: 'Spooked!', subtitle: `You found ${this.got} of ${LANTERNS} lanterns`, reward: this.got * 2 });
      return;
    }
    this.announce('BOO!', { color: '#c7d2fe', sub: 'Back to the entrance. Your lanterns are safe.', duration: 2 });
    this.inv = 2.5;
    this.respawnPlayer();
    for (const gh of this.ghosts) { gh.chase = 0; gh.path = []; }
  }

  update(dt) {
    const g = this.g;
    this.clock += dt;
    this.updateGhosts(dt);
    for (const l of this.lanterns) {
      if (l.got) continue;
      l.mesh.rotation.y += dt * 1.2;
      l.mesh.position.y = FLOOR + 1 + Math.sin(this.clock * 2 + l.i) * 0.08;
    }
    if (this.over) return;
    if (this.inv > 0) {
      this.inv -= dt;
      g.avatar.root.visible = this.inv <= 0 || Math.floor(this.inv * 10) % 2 === 0;
    }
    if (this.s.state !== 'playing') return;
    const p = this.player.body.pos;
    for (const l of this.lanterns) {
      if (l.got || Math.hypot(l.mesh.position.x - p.x, l.mesh.position.z - p.z) > 1.1 || Math.abs(p.y - FLOOR - 1) > 1.5) continue;
      l.got = true;
      this.got++;
      g.sound.play('coin');
      g.sound.play('ring');
      g.particles.emit(l.mesh.position.x, l.mesh.position.y + 0.4, l.mesh.position.z, 18, { colors: [0xffd27a, 0xfff1a8, 0xffffff], speed: 3, up: 3, life: 0.7, size: 0.12 });
      disposeTree(l.mesh);
      if (this.got === 4) {
        this.addGhost([4, 2]);
        this.announce('The garden stirs...', { color: '#c7d2fe', sub: 'Another ghost woke up', duration: 2 });
      } else if (this.got === LANTERNS) this.openGate();
      else g.ui.toast(`Lantern ${this.got} of ${LANTERNS}`);
    }
    if (this.gateOpen && p.z < Z0 - 0.5) {
      this.finish({ won: true, title: 'You escaped!', subtitle: `All ${LANTERNS} lanterns, with ${this.hearts} heart${this.hearts === 1 ? '' : 's'} to spare`, stats: [['Time', `${Math.floor(this.clock)}s`]] });
    }
  }

  openGate() {
    const g = this.g;
    for (const [x, y, z] of this.cfg.gate) {
      this.world.set(x, y, z, B.AIR);
      g.particles.emit(x + 0.5, y + 0.5, z + 0.5, 3, { colors: [0x111827, 0x6b7280], speed: 1.5, up: 1, life: 0.6, size: 0.2 });
    }
    this.gateOpen = true;
    g.sound.play('win');
    this.announce('The gate is open!', { color: '#fde68a', sub: 'Run north to escape!', duration: 2.6 });
  }

  onDeath() {
    this.respawnPlayer();
    return true;
  }

  hud(info) {
    info.objective = this.gateOpen ? 'Escape through the north gate!' : 'Collect the lanterns';
    info.timer = null;
    info.elapsed = this.clock;
    info.hearts = { n: Math.max(0, this.hearts), max: HEARTS };
    info.badges = [{ icon: 'flame', text: `Lanterns ${this.got}/${LANTERNS}`, color: '#d97706' }];
    if (this.ghosts.some((gh) => gh.chase > 0)) info.badges.push({ icon: 'ghost', text: 'A ghost is after you!', color: '#be185d' });
    return info;
  }

  dispose() {
    for (const gh of this.ghosts) disposeTree(gh.mesh);
    for (const l of this.lanterns) if (!l.got) disposeTree(l.mesh);
    this.ghosts = [];
    this.lanterns = [];
    this.g.avatar.root.visible = true;
    super.dispose();
  }
}

registerMinigame('ghost', GhostGarden);
