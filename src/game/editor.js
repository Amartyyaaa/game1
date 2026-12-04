// Build mode: fly around your island and place smart blocks.
//   Left click: use the tool (place / erase / paint / box)   Right click: erase
//   Alt+click or middle click: pick the block under the cursor
//   1-9: hotbar   Tab: all blocks   R: rule cards   Enter: play-test
//   Ctrl+Z / Ctrl+Y: undo / redo
import * as THREE from 'three';
import { B, BLOCKS, orientBlock, blinkPhase, isConveyor } from '../world/blocks.js';
import { blockUniforms } from '../world/blockMaterial.js';
import { WorldMesh } from '../world/mesher.js';
import { WorldEntities } from './entities.js';
import { raycast } from '../world/raycast.js';

export const DEFAULT_HOTBAR = [B.GRASS, B.STONE, B.PLANKS, B.BOUNCE, B.LAVA, B.CRUMBLE, B.CHECKPOINT, B.FINISH, B.COIN];
export const TOOLS = ['place', 'erase', 'paint', 'box'];
const MAX_UNDO = 200;
const MAX_BOX = 4096;

export class BuildSession {
  /** island: { id, name, rules, world, ... } */
  constructor(game, island) {
    this.game = game;
    this.island = island;
    this.world = island.world;
    const scene = game.renderer.scene;
    this.mesh = new WorldMesh(this.world, scene);
    this.entities = new WorldEntities(scene, this.world);
    this.hotbar = [...(game.profile.hotbar || DEFAULT_HOTBAR)];
    this.slot = 0;
    this.tool = 'place';
    this.boxStart = null;
    this.undoStack = [];
    this.redoStack = [];
    this.target = null;
    this.dirty = false;
    this.saveTimer = 0;
    this.time = 0;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.buildHelpers();
    this.enter();
  }

  buildHelpers() {
    const w = this.world;
    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02));
    this.cursor = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthTest: false }));
    this.cursor.renderOrder = 30;
    this.ghostMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false });
    this.ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.ghostMat);
    this.ghost.renderOrder = 29;
    this.boxMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.22, depthWrite: false });
    this.boxPreview = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.boxMat);
    this.boxEdges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0x38bdf8 }));
    this.boxPreview.add(this.boxEdges);
    // world limits and a floor grid
    const limit = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(w.sx, w.sy, w.sz)),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25 }),
    );
    limit.position.set(w.sx / 2, w.sy / 2, w.sz / 2);
    const grid = new THREE.GridHelper(Math.max(w.sx, w.sz), Math.max(w.sx, w.sz), 0xffffff, 0xffffff);
    grid.material.transparent = true;
    grid.material.opacity = 0.12;
    grid.position.set(w.sx / 2, 0.001, w.sz / 2);
    this.root.add(this.cursor, this.ghost, this.boxPreview, limit, grid);
  }

  get current() {
    return this.hotbar[this.slot];
  }

  /** (Re)activate the editor: after creating it, or when coming back from a play-test. */
  enter(startAt) {
    const g = this.game;
    this.mesh.root.visible = this.entities.root.visible = this.root.visible = true;
    g.renderer.setTheme(this.island.rules.night ? 'night' : 'day');
    const w = this.world;
    g.renderer.setCenter(w.sx / 2, Math.min(w.sy / 2, 24), w.sz / 2, 46);
    g.player.setMods({});
    g.player.fly = true;
    g.player.noclip = true;
    g.avatar.root.visible = true;
    g.avatar.root.scale.setScalar(1);
    if (startAt) {
      g.player.teleport(startAt.x, startAt.y, startAt.z);
    } else if (!this.placed) {
      const s = w.findAll(B.SPAWN)[0] || [w.sx / 2, w.sy / 2, w.sz / 2];
      g.player.teleport(s[0] + 0.5, s[1] + 3, s[2] + 4.5);
      g.cam.yaw = 0;
      g.cam.pitch = -0.45;
      g.cam.wantDist = 11;
      this.placed = true;
    }
    g.cam.maxDist = 40;
    g.cam.snapTo(g.player.body.pos);
  }

  leave() {
    this.mesh.root.visible = this.entities.root.visible = this.root.visible = false;
    this.game.player.fly = false;
    this.game.player.noclip = false;
    this.game.cam.maxDist = 22;
    this.game.cam.wantDist = Math.min(this.game.cam.wantDist, 12);
  }

  // ------------------------------------------------------------- picking
  pick(sx, sy) {
    const g = this.game;
    const cam = g.renderer.camera;
    const ndc = new THREE.Vector2((sx / window.innerWidth) * 2 - 1, -(sy / window.innerHeight) * 2 + 1);
    const rc = this._rc || (this._rc = new THREE.Raycaster());
    rc.setFromCamera(ndc, cam);
    const o = rc.ray.origin, d = rc.ray.direction;
    const w = this.world;
    const hit = raycast(w, o.x, o.y, o.z, d.x, d.y, d.z, 90);
    if (hit) {
      const px = hit.x + hit.nx, py = hit.y + hit.ny, pz = hit.z + hit.nz;
      return { cell: [hit.x, hit.y, hit.z], place: w.inBounds(px, py, pz) ? [px, py, pz] : null, id: hit.id };
    }
    // nothing hit: aim at the floor of the build area
    if (d.y < -0.01) {
      const t = -o.y / d.y;
      const fx = Math.floor(o.x + d.x * t), fz = Math.floor(o.z + d.z * t);
      if (t > 0 && t < 120 && w.inBounds(fx, 0, fz)) return { cell: null, place: [fx, 0, fz], id: 0 };
    }
    return null;
  }

  // ------------------------------------------------------------- editing
  apply(changes, sound = true) {
    // changes: [[x,y,z,newId]]
    const w = this.world;
    const rec = [];
    for (const [x, y, z, id] of changes) {
      const prev = w.get(x, y, z);
      if (prev === id || !w.inBounds(x, y, z)) continue;
      // only one spawn per island
      if (id === B.SPAWN) {
        for (const [sx, sy, sz] of w.findAll(B.SPAWN)) {
          rec.push([sx, sy, sz, B.SPAWN, B.AIR]);
          w.set(sx, sy, sz, B.AIR);
        }
      }
      w.set(x, y, z, id);
      rec.push([x, y, z, prev, id]);
    }
    if (!rec.length) return false;
    this.undoStack.push(rec);
    if (this.undoStack.length > MAX_UNDO) this.undoStack.shift();
    this.redoStack.length = 0;
    this.markDirty();
    const g = this.game;
    g.profile.stats.blocks += rec.length;
    if (sound) {
      const placing = rec.some((r) => r[4] !== B.AIR);
      g.sound.play(placing ? 'place' : 'break');
      const [x, y, z, prev, next] = rec[rec.length - 1];
      const col = BLOCKS[next || prev]?.color ?? 0xffffff;
      g.particles.emit(x + 0.5, y + 0.5, z + 0.5, placing ? 5 : 10, { colors: [col, 0xffffff], speed: 2, up: 2, life: 0.4, size: 0.12, spread: 0.8 });
    }
    return true;
  }

  undo() {
    const rec = this.undoStack.pop();
    if (!rec) return this.game.sound.play('error');
    for (let i = rec.length - 1; i >= 0; i--) {
      const [x, y, z, prev] = rec[i];
      this.world.set(x, y, z, prev);
    }
    this.redoStack.push(rec);
    this.markDirty();
    this.game.sound.play('click');
  }

  redo() {
    const rec = this.redoStack.pop();
    if (!rec) return this.game.sound.play('error');
    for (const [x, y, z, , next] of rec) this.world.set(x, y, z, next);
    this.undoStack.push(rec);
    this.markDirty();
    this.game.sound.play('click');
  }

  markDirty() {
    this.dirty = true;
    this.saveTimer = 0.8;
  }

  placeId() {
    return orientBlock(this.current, this.game.cam.yaw);
  }

  click(c) {
    const g = this.game;
    const t = c.center ? this.pick(window.innerWidth / 2, window.innerHeight / 2) : this.pick(c.x, c.y);
    if (!t) return;
    const erase = c.button === 2 || c.shift;
    if (c.button === 1 || c.alt) {
      if (t.id) this.setSlotBlock(this.slot, isConveyor(t.id) ? B.CONV_N : t.id);
      return;
    }
    if (this.tool === 'box') return this.boxClick(t, erase);
    if (erase || this.tool === 'erase') {
      if (t.cell) this.apply([[...t.cell, B.AIR]]);
      return;
    }
    if (this.tool === 'paint') {
      if (t.cell) this.apply([[...t.cell, this.placeId()]]);
      return;
    }
    if (t.place) {
      const [x, y, z] = t.place;
      // don't bury yourself while flying
      const b = g.player.body;
      if (Math.floor(b.pos.x) === x && Math.floor(b.pos.z) === z && (Math.floor(b.pos.y) === y || Math.floor(b.pos.y + 1) === y)) {
        b.pos.y = y + 1.05;
      }
      this.apply([[x, y, z, this.placeId()]]);
    }
  }

  boxClick(t, erase) {
    const p = erase ? t.cell : t.place || t.cell;
    if (!p) return;
    if (!this.boxStart) {
      this.boxStart = { pos: p, erase };
      this.game.sound.play('click');
      this.game.ui.toast(erase ? 'Box erase: click the opposite corner' : 'Box fill: click the opposite corner');
      return;
    }
    const a = this.boxStart.pos;
    const er = this.boxStart.erase;
    this.boxStart = null;
    const [x0, x1] = [Math.min(a[0], p[0]), Math.max(a[0], p[0])];
    const [y0, y1] = [Math.min(a[1], p[1]), Math.max(a[1], p[1])];
    const [z0, z1] = [Math.min(a[2], p[2]), Math.max(a[2], p[2])];
    const n = (x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1);
    if (n > MAX_BOX) {
      this.game.sound.play('error');
      this.game.ui.toast(`That box is ${n} blocks. The limit is ${MAX_BOX}.`);
      return;
    }
    const id = er ? B.AIR : this.placeId();
    const ch = [];
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) ch.push([x, y, z, id]);
    if (id === B.SPAWN) ch.length = 1;
    this.apply(ch);
  }

  setSlotBlock(slot, id) {
    this.hotbar[slot] = id;
    this.slot = slot;
    this.game.profile.hotbar = [...this.hotbar];
    this.game.ui.updateHotbar(this);
  }

  selectSlot(i) {
    this.slot = (i + this.hotbar.length) % this.hotbar.length;
    if (this.tool === 'erase') this.tool = 'place';
    this.game.ui.updateHotbar(this);
  }

  setTool(tool) {
    this.tool = tool;
    this.boxStart = null;
    this.game.ui.updateHotbar(this);
  }

  // ------------------------------------------------------------- frame
  update(dt) {
    const g = this.game;
    const input = g.input;
    this.time += dt;
    const now = g.clock();
    blockUniforms.uTime.value = now % 1000;
    blockUniforms.uBlinkPhase.value = blinkPhase(now);
    blockUniforms.uBlinkWarn.value = 0;

    g.player.update(dt, input, g.cam.yaw, this.world, now, g.cam.firstPerson);
    g.player.events.length = 0;

    // keys
    for (let i = 0; i < 9; i++) if (input.wasPressed('Digit' + (i + 1))) this.selectSlot(i);
    if (input.wasPressed('BracketRight')) this.selectSlot(this.slot + 1);
    if (input.wasPressed('BracketLeft')) this.selectSlot(this.slot - 1);
    const ctrl = input.isDown('ControlLeft') || input.isDown('ControlRight') || input.isDown('MetaLeft') || input.isDown('MetaRight');
    if (ctrl && input.wasPressed('KeyZ')) (input.isDown('ShiftLeft') ? this.redo() : this.undo());
    else if (ctrl && input.wasPressed('KeyY')) this.redo();
    if (input.wasPressed('KeyX')) this.setTool(this.tool === 'erase' ? 'place' : 'erase');
    if (input.wasPressed('KeyG')) this.setTool(this.tool === 'box' ? 'place' : 'box');
    if (input.wasPressed('KeyP')) this.setTool(this.tool === 'paint' ? 'place' : 'paint');
    if (input.wasPressed('Tab')) g.ui.togglePalette();
    if (input.wasPressed('KeyR')) g.ui.toggleRules();
    if (input.wasPressed('Escape') && this.boxStart) {
      this.boxStart = null;
      g.ui.toast('Box cancelled');
    }

    for (const c of input.consumeClicks()) this.click(c);

    // hover target
    const m = input.mouse;
    let t = null;
    if (input.locked || g.isTouch) t = this.pick(window.innerWidth / 2, window.innerHeight / 2);
    else if (m.inside && !input.dragging) t = this.pick(m.x, m.y);
    this.target = t;
    const erasing = this.tool === 'erase' || input.isDown('ShiftLeft') || input.isDown('ShiftRight');
    this.cursor.visible = !!(t && t.cell);
    if (t && t.cell) this.cursor.position.set(t.cell[0] + 0.5, t.cell[1] + 0.5, t.cell[2] + 0.5);
    this.cursor.material.color.setHex(erasing ? 0xff5a5a : 0xffffff);
    const showGhost = t && t.place && (this.tool === 'place' || (this.tool === 'box' && !this.boxStart)) && !erasing;
    this.ghost.visible = !!showGhost;
    if (showGhost) {
      this.ghost.position.set(t.place[0] + 0.5, t.place[1] + 0.5, t.place[2] + 0.5);
      this.ghostMat.color.setHex(BLOCKS[this.current]?.color ?? 0xffffff);
    }
    this.boxPreview.visible = false;
    if (this.boxStart && t) {
      const a = this.boxStart.pos;
      const p = this.boxStart.erase ? t.cell : t.place || t.cell;
      if (p) {
        const sx = Math.abs(a[0] - p[0]) + 1, sy = Math.abs(a[1] - p[1]) + 1, sz = Math.abs(a[2] - p[2]) + 1;
        this.boxPreview.visible = true;
        this.boxPreview.scale.set(sx + 0.04, sy + 0.04, sz + 0.04);
        this.boxPreview.position.set(Math.min(a[0], p[0]) + sx / 2, Math.min(a[1], p[1]) + sy / 2, Math.min(a[2], p[2]) + sz / 2);
        this.boxMat.color.setHex(this.boxStart.erase ? 0xff5a5a : 0x38bdf8);
        this.boxEdges.material.color.setHex(this.boxStart.erase ? 0xff5a5a : 0x38bdf8);
      }
    }

    this.mesh.update();
    this.entities.update(dt, this.time, false);

    if (this.dirty) {
      this.saveTimer -= dt;
      if (this.saveTimer <= 0) this.save();
    }
  }

  async save() {
    this.dirty = false;
    await this.game.saveIsland(this.island);
  }

  dispose() {
    if (this.dirty) this.save();
    this.mesh.dispose();
    this.entities.dispose();
    this.root.removeFromParent();
    this.root.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose?.();
    });
  }
}
