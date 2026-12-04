// The Game: owns the renderer, the player and whichever world is active,
// and moves between the screens:
//
//   title -> hub <-> play (featured, gallery, your own islands)
//                <-> build <-> test (instant play-test of what you build)
import * as THREE from 'three';
import { Renderer } from '../engine/renderer.js';
import { Input } from '../engine/input.js';
import { Sound } from '../engine/audio.js';
import { Particles } from '../engine/particles.js';
import { OrbitCamera } from '../player/camera.js';
import { PlayerController } from '../player/controller.js';
import { Avatar } from '../player/avatar.js';
import { PlaySession } from './session.js';
import { BuildSession } from './editor.js';
import { featuredById, newIslandWorld } from './islands.js';
import { hubWorld } from './hub.js';
import { packWorld, unpackWorld, encodeIsland, decodeIsland, hashString } from './codec.js';
import { sanitizeRules } from './rules.js';
import { sanitizeProfile } from './profile.js';
import { itemPrice, sanitizeLook } from './cosmetics.js';
import { detectPlatform, randomId } from '../net/platform.js';
import { RemotePlayers } from '../net/remotes.js';
import { UI } from '../ui/ui.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const EMOTES = ['wave', 'dance', 'cheer', 'sit'];
const r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : 0);

export class Game {
  constructor(container, uiRoot) {
    this.renderer = new Renderer(container);
    this.canvas = this.renderer.renderer.domElement;
    this.input = new Input(this.canvas);
    this.sound = new Sound();
    this.particles = new Particles(this.renderer.scene);
    this.cam = new OrbitCamera(this.renderer.camera);
    this.player = new PlayerController();
    this.avatar = new Avatar();
    this.renderer.scene.add(this.avatar.root);
    this.remotes = new RemotePlayers(this);
    this.isTouch = window.matchMedia?.('(pointer: coarse)').matches || false;
    this.state = 'boot';
    this.session = null; // PlaySession: hub, play or test
    this.build = null; // BuildSession
    this.current = null; // what is being played, for replay and remix
    this.emote = null;
    this.chatSeq = 0;
    this.lastChat = null;
    this.room = null;
    this.busy = false;
    this.titleT = 0;
    this.camBlend = 0;
    this.head = new THREE.Vector3();
    this.ui = new UI(this, uiRoot);

    this.canvas.addEventListener('click', () => {
      if (this.profile?.settings.lockMouse && !this.isTouch && this.state !== 'title' && !this.ui.modalOpen) this.input.lockPointer();
    });
    document.addEventListener('pointerlockchange', () => uiRoot.classList.toggle('locked', !!document.pointerLockElement));
    const flush = () => {
      if (!this.profile) return;
      this.saveProfileNow();
      if (this.build?.dirty) this.build.save();
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    window.addEventListener('pagehide', flush);
  }

  /** Seconds on a clock shared by everyone (keeps blink blocks in step). */
  clock() {
    return (performance.timeOrigin + performance.now()) / 1000;
  }

  // ------------------------------------------------------------------ boot
  async boot() {
    try {
      await Promise.race([document.fonts?.load('600 40px Fredoka'), sleep(1500)]);
    } catch { /* fallback fonts are fine */ }
    this.platform = await detectPlatform();
    if (this.platform.ready) await Promise.race([this.platform.ready, sleep(3500)]);
    this.profile = sanitizeProfile(await this.platform.loadProfile());
    this.avatar.setLook(this.profile.look);
    this.applySettings(false);
    this.ui.updateWallet();

    const pf = this.platform;
    pf.on('status', () => {
      this.ui.updateStatus();
      // the connection can arrive after we already entered a world: join it now
      if (this.worldKey && !this.room && !this.joinToken) this.joinWorld(this.worldKey);
    });
    pf.on('lobby', () => this.updatePortalCounts());
    pf.on('gallery', () => this.ui.refreshGallery());
    pf.on('islands', () => this.ui.refreshMyIslands());
    pf.on('profile', (p) => {
      // a newer save arrived from the cloud
      this.profile = sanitizeProfile(p);
      this.avatar.setLook(this.profile.look);
      this.applySettings(false);
      this.ui.updateWallet();
    });

    this.hub = hubWorld();
    this.startHub(null);
    this.setState('title');
    this.ui.showTitle();
    this.last = performance.now();
    requestAnimationFrame(this.frame);
    await this.ui.fade(false);
  }

  /** From the title screen into the hub. Runs inside the Play button's click. */
  start(name) {
    this.sound.unlock();
    this.sound.play('portal');
    if (name !== this.profile.name) this.setName(name);
    const cam = this.renderer.camera;
    this.blendFrom = { pos: cam.position.clone(), quat: cam.quaternion.clone() };
    this.camBlend = 1;
    this.session?.respawn(true);
    this.setState('hub');
    this.joinWorld('w-hub');
    if (this.profile.settings.tutorial) {
      this.ui.toast(this.isTouch ? 'Use the stick to move. Drag to look around.' : 'WASD to move, Space to jump, drag to look around');
      setTimeout(() => this.state === 'hub' && this.ui.toast('Walk into a portal to play an island!'), 3500);
      this.profile.settings.tutorial = false;
      this.saveProfileSoon();
    }
  }

  setState(st) {
    this.state = st;
    this.emote = null;
    this.ui.setMode(st);
    const r = this.session?.rules || this.build?.island.rules || {};
    if (st === 'play' || st === 'test') this.sound.setMood(r.night ? 'night' : r.lava || r.timer ? 'tense' : 'day');
    else this.sound.setMood(r.night ? 'night' : 'day');
  }

  // ------------------------------------------------------------ the loop
  frame = (now) => {
    requestAnimationFrame(this.frame);
    let dt = (now - this.last) / 1000;
    this.last = now;
    this.watchSpeed(dt);
    if (!(dt > 0)) dt = 0;
    dt = Math.min(dt, 0.05);
    try {
      this.tick(dt);
    } catch (e) {
      console.error(e);
      const t = performance.now();
      if (!this._errAt || t - this._errAt > 5000) {
        this._errAt = t;
        this.ui.toast('Oops, something went wrong: ' + (e?.message || e), 'warn');
      }
    }
    this.input.endFrame();
  };

  /**
   * If Pretty graphics run slowly on this device, switch to Fast once (unless
   * the player picked Pretty themselves in Settings).
   */
  watchSpeed(rawDt) {
    const st = this.profile?.settings;
    if (!st || st.quality === 'low' || st.qualityLocked || this.state === 'title' || this.state === 'boot' || this.busy) return;
    if (!(rawDt > 0) || rawDt > 0.5) return;
    const p = this._perf || (this._perf = { time: 0, frames: 0, slow: 0 });
    p.time += rawDt;
    p.frames++;
    if (p.time < 4) return;
    const fps = p.frames / p.time;
    p.time = p.frames = 0;
    p.slow = fps < 24 ? p.slow + 1 : 0;
    if (p.slow >= 2) {
      st.quality = 'low';
      this.applySettings();
      this.ui.toast('Switched to Fast graphics so the game runs smoothly. You can change it in Settings.');
    }
  }

  tick(dt) {
    const ui = this.ui;
    const input = this.input;
    const st = this.state;
    input.enabled = st !== 'title' && st !== 'boot' && !ui.modalOpen && !ui.chatOpen && !this.busy;
    if (!ui.chatOpen) this.handleKeys();
    const paused = ui.paused && (st === 'play' || st === 'test');

    if (st === 'title') {
      input.consumeLook();
      input.consumeWheel();
    } else {
      this.cam.handleInput(input, !ui.modalOpen || ui.isOpen('wardrobe'));
    }

    if (!paused) {
      if (this.session) this.session.update(dt);
      else if (this.build) this.build.update(dt);
    }

    // moving cancels an emote
    if (this.emote && this.session?.state === 'playing') {
      const ax = input.moveAxis();
      if (Math.abs(ax.x) + Math.abs(ax.z) > 0.1 || input.jumpPressed()) this.emote = null;
    }

    const p = this.player;
    const av = this.avatar;
    av.root.position.copy(p.body.pos);
    av.root.rotation.y = p.facing;
    av.body.visible = !this.cam.firstPerson || st === 'title';
    if (!paused) av.animate(dt, p.animState(this.emote));

    if (st === 'title') this.updateTitleCamera(dt);
    else this.updateCamera(dt);

    this.remotes.update(dt);
    this.particles.update(dt);
    this.renderer.update(dt, p.body.pos, this.session?.world || this.build?.world);
    this.renderer.render(dt);
    ui.updateHud();
    this.updatePresence(dt);
  }

  updateCamera(dt) {
    const p = this.player;
    const head = this.head.copy(p.body.pos);
    head.y += p.body.h * 0.86;
    if (this.wardrobeCam) {
      // keep the avatar on the left, next to the wardrobe panel
      const yaw = this.cam.yaw;
      head.x += Math.cos(yaw) * 0.85;
      head.z -= Math.sin(yaw) * 0.85;
      head.y -= 0.45;
    }
    this.cam.update(dt, head, this.session?.world || this.build?.world);
    if (this.camBlend > 0) {
      this.camBlend = Math.max(0, this.camBlend - dt / 1.2);
      const k = this.camBlend * this.camBlend * (3 - 2 * this.camBlend);
      const cam = this.renderer.camera;
      cam.position.lerp(this.blendFrom.pos, k);
      cam.quaternion.slerp(this.blendFrom.quat, k);
    }
  }

  updateTitleCamera(dt) {
    this.titleT += dt;
    const a = this.titleT * 0.04 + 2.6;
    const w = this.hub.world;
    const cx = w.sx / 2, cz = w.sz / 2;
    const cam = this.renderer.camera;
    cam.position.set(cx + Math.sin(a) * 66, 40, cz + Math.cos(a) * 66);
    cam.lookAt(cx, 14, cz);
  }

  handleKeys() {
    const ui = this.ui;
    const P = (c) => this.input.pressed.has(c);
    const st = this.state;
    if (st === 'title' || st === 'boot' || this.busy) return;
    const top = ui.topModal();
    if (P('Escape')) {
      if (top) ui.closeTop();
      else if (!(st === 'build' && this.build?.boxStart)) ui.openMenu();
      return;
    }
    if (top) {
      if (top.id === 'palette' && P('Tab')) ui.closeTop();
      else if (top.id === 'rules' && P('KeyR')) ui.closeTop();
      else if (top.id === 'result' && st === 'test' && (P('Enter') || P('NumpadEnter'))) this.stopTest();
      return;
    }
    const enter = P('Enter') || P('NumpadEnter');
    if (st === 'build') {
      if (enter) this.startTest();
      return;
    }
    if (st === 'test') {
      if (enter) this.stopTest();
    } else if (P('KeyT') || enter) {
      ui.openChat();
      return;
    }
    if (P('KeyV')) this.cam.wantDist = this.cam.wantDist < 1 ? 9 : 0;
    if (P('KeyH')) ui.openHelp();
    if (P('KeyG') && (st === 'hub' || st === 'play')) ui.openGames();
    if (st === 'hub' || st === 'play') {
      for (let i = 0; i < EMOTES.length; i++) if (P('Digit' + (i + 1))) this.toggleEmote(EMOTES[i]);
    }
  }

  // ------------------------------------------------------------ moving on
  async transition(fn) {
    if (this.busy) return false;
    this.busy = true;
    try {
      await this.ui.fade(true);
      await fn();
    } catch (e) {
      console.error(e);
      this.ui.toast('Something went wrong: ' + (e?.message || e), 'warn');
      if (!this.session && !this.build) {
        this.startHub(null);
        this.setState('hub');
      }
    } finally {
      this.last = performance.now();
      this.busy = false;
      this.ui.fade(false);
    }
    return true;
  }

  teardown() {
    this.ui.closeAll();
    this.ui.closeChat();
    this.session?.dispose();
    this.session = null;
    this.build?.dispose();
    this.build = null;
    this.particles.clear();
    this.leaveWorld();
    this.current = null;
    this.emote = null;
    this.camBlend = 0;
    this.player.setMods({});
    this.player.fly = this.player.noclip = false;
    this.player.frozen = false;
    this.avatar.root.visible = true;
    this.cam.maxDist = 22;
  }

  startHub(portal) {
    this.session = new PlaySession(this, {
      world: this.hub.world, rules: {}, mode: 'hub', key: 'hub', name: 'Isleforge Hub', theme: 'day', hub: this.hub,
      startAt: portal ? this.portalFront(portal) : null,
    });
    this.updatePortalCounts();
  }

  /** A spot a few steps in front of a portal, facing the middle of the hub. */
  portalFront(p) {
    const w = this.hub.world;
    if (p.axis === 'x') {
      const dz = Math.sign(w.sz / 2 - p.z) || 1;
      return { x: p.x + 0.5, y: p.y, z: p.z + 0.5 + dz * 4, yaw: Math.atan2(0, dz) };
    }
    const dx = Math.sign(w.sx / 2 - p.x) || 1;
    return { x: p.x + 0.5 + dx * 4, y: p.y, z: p.z + 0.5, yaw: Math.atan2(dx, 0) };
  }

  goHub() {
    return this.transition(async () => {
      this.teardown();
      this.startHub(this.lastPortal);
      this.setState('hub');
      this.joinWorld('w-hub');
    });
  }

  enterPortal(target, portal) {
    if (this.busy) return;
    this.lastPortal = portal;
    if (target.startsWith('featured:')) this.playFeatured(target.slice(9));
    else if (target === 'gallery') this.ui.openGallery();
    else if (target === 'mine') this.ui.openMyIslands();
    else if (target === 'create') this.createIsland();
  }

  openWardrobe() {
    this.ui.openWardrobe();
  }

  // ------------------------------------------------------------- playing
  enterPlay(o) {
    return this.transition(async () => {
      this.teardown();
      this.current = o;
      this.session = new PlaySession(this, {
        world: o.world, rules: sanitizeRules(o.rules), mode: 'play', key: o.key, name: o.name, theme: o.theme, rewardable: o.rewardable,
        minigame: o.minigame || null,
      });
      this.setState('play');
      this.joinWorld(o.room);
      const goal = this.session.objective.text;
      this.ui.toast(`${o.name}${o.author ? ` by ${o.author}` : ''}: ${goal}`);
    });
  }

  playFeatured(id) {
    const f = featuredById(id);
    if (!f) return;
    const { world, rules, theme, minigame } = f.make();
    return this.enterPlay({
      world, rules, theme, minigame, key: 'featured:' + id, name: f.name, rewardable: true, room: 'w-f-' + id,
      fresh: async () => f.make().world,
      replay: () => this.playFeatured(id),
    });
  }

  /** Start the current island again from a fresh copy (minigames change their world). */
  replayCurrent() {
    if (this.current?.replay) return this.current.replay();
    this.session?.restartRun();
  }

  async playMine(id) {
    const isl = await this.loadIsland(id);
    if (!isl) return;
    return this.enterPlay({
      world: isl.world, rules: isl.rules, key: 'mine:' + id, name: isl.name, rewardable: false, room: null,
      fresh: async () => (await this.loadIsland(id))?.world,
    });
  }

  async playGallery(item) {
    let isl;
    try {
      isl = await decodeIsland(item.code);
    } catch {
      this.ui.toast('This island could not be loaded', 'warn');
      return;
    }
    return this.enterPlay({
      world: isl.world, rules: isl.rules, key: 'gallery:' + item.id, name: isl.name, author: item.mine ? '' : item.author,
      rewardable: !item.mine, room: 'w-x-' + hashString(item.code),
      fresh: async () => (await decodeIsland(item.code)).world,
    });
  }

  playCode(isl, code) {
    return this.enterPlay({
      world: isl.world, rules: isl.rules, key: 'code:' + hashString(code), name: isl.name, author: isl.author,
      rewardable: false, room: 'w-x-' + hashString(code),
      fresh: async () => (await decodeIsland(code)).world,
    });
  }

  onIslandWon(s) {
    const p = this.profile;
    p.stats.wins++;
    const time = s.runTime;
    const res = { won: true, title: s.winTitle || 'Island cleared!', subtitle: s.winSubtitle || '', stats: s.winStats || null, time, session: s, reward: 0, first: false, best: null, newBest: false };
    if (s.mode === 'play') {
      const rec = p.cleared[s.key] || { wins: 0, best: null };
      res.first = !rec.wins;
      res.newBest = rec.best != null && time < rec.best;
      if (rec.best == null || time < rec.best) rec.best = r2(time);
      rec.wins = (rec.wins || 0) + 1;
      p.cleared[s.key] = rec;
      res.best = rec.best;
      if (s.rewardable) {
        res.reward = res.first ? 25 : 10;
        this.addCoins(res.reward);
      }
    } else if (s.mode === 'test') {
      res.title = 'Your island works!';
    }
    this.saveProfileSoon();
    setTimeout(() => {
      if (this.session === s && s.state === 'won') this.ui.showResult(res);
    }, 1100);
  }

  addCoins(n) {
    this.profile.coins += n;
    this.profile.stats.coins += n;
    this.ui.updateWallet(true);
    this.saveProfileSoon();
  }

  toggleEmote(id) {
    if (this.session?.state !== 'playing') return;
    this.emote = this.emote === id ? null : id;
    this.sound.play('click');
  }

  // ------------------------------------------------------------- building
  async createIsland() {
    const n = (await this.platform.listIslands()).length + 1;
    const island = { id: randomId(), name: `My Island ${n}`, rules: {}, world: newIslandWorld(), createdAt: Date.now() };
    await this.saveIsland(island);
    await this.editIsland(island);
    this.ui.toast('Your new island! Place blocks, then press Test.', 'good');
  }

  editIsland(island) {
    return this.transition(async () => {
      this.teardown();
      this.build = new BuildSession(this, island);
      this.setState('build');
      this.joinWorld(null);
    });
  }

  async editById(id) {
    const isl = await this.loadIsland(id);
    if (isl) await this.editIsland(isl);
  }

  startTest() {
    const b = this.build;
    if (this.state !== 'build' || !b || this.busy) return;
    this.ui.closeAll();
    const c = this.cam;
    this.testReturn = { x: this.player.body.pos.x, y: this.player.body.pos.y, z: this.player.body.pos.z, yaw: c.yaw, pitch: c.pitch, dist: c.wantDist };
    if (b.dirty) b.save();
    b.leave();
    this.session = new PlaySession(this, { world: b.world.clone(), rules: sanitizeRules(b.island.rules), mode: 'test', key: 'test', name: b.island.name });
    this.setState('test');
    this.sound.play('portal');
  }

  stopTest() {
    if (this.state !== 'test' || !this.build) return;
    this.ui.closeAll();
    this.session.dispose();
    this.session = null;
    this.particles.clear();
    const r = this.testReturn;
    this.build.enter(r);
    Object.assign(this.cam, { yaw: r.yaw, pitch: r.pitch, wantDist: r.dist });
    this.setState('build');
    this.sound.play('click');
  }

  async remixFrom(src, message = 'Remix saved to My Islands') {
    const base = String(src.name || 'Island').replace(/ Remix$/, '').slice(0, 25);
    const island = {
      id: randomId(), name: `${base} Remix`, rules: sanitizeRules(src.rules), world: src.world,
      createdAt: Date.now(), remixOf: src.remixOf || null,
    };
    await this.saveIsland(island);
    await this.editIsland(island);
    this.ui.toast(message, 'good');
  }

  async remixCurrent() {
    const c = this.current;
    if (!c) return;
    let world = null;
    try {
      world = await c.fresh?.();
    } catch { /* handled below */ }
    if (!world) return this.ui.toast('Could not remix this island', 'warn');
    await this.remixFrom({ name: c.name, rules: c.rules, world, remixOf: c.key });
  }

  remixFeatured(id) {
    const f = featuredById(id);
    if (!f) return;
    const { world, rules } = f.make();
    return this.remixFrom({ name: f.name, rules, world, remixOf: 'featured:' + id });
  }

  async remixGallery(item) {
    try {
      const isl = await decodeIsland(item.code);
      await this.remixFrom({ name: isl.name, rules: isl.rules, world: isl.world, remixOf: 'gallery:' + item.id });
    } catch {
      this.ui.toast('This island could not be loaded', 'warn');
    }
  }

  // ---------------------------------------------------------- persistence
  async saveIsland(island) {
    const w = island.world;
    const rec = {
      id: island.id, name: island.name, rules: sanitizeRules(island.rules), size: [w.sx, w.sy, w.sz], data: packWorld(w),
      createdAt: island.createdAt || Date.now(), updatedAt: Date.now(), remixOf: island.remixOf || null,
    };
    island.updatedAt = rec.updatedAt;
    try {
      await this.platform.saveIsland(rec);
    } catch (e) {
      this.ui.toast('Could not save: ' + (e?.message || e), 'warn');
    }
  }

  async loadIsland(id) {
    const rec = await this.platform.loadIsland(id);
    if (!rec) {
      this.ui.toast('That island could not be found', 'warn');
      return null;
    }
    try {
      const { data, ...rest } = rec;
      return { ...rest, rules: sanitizeRules(rec.rules), world: unpackWorld(data, rec.size) };
    } catch {
      this.ui.toast('That island is damaged and could not be opened', 'warn');
      return null;
    }
  }

  encodeIsland(island) {
    return encodeIsland({ name: island.name, rules: island.rules, world: island.world, author: this.profile.name });
  }

  decodeCode(code) {
    return decodeIsland(code);
  }

  saveProfileSoon() {
    clearTimeout(this._saveT);
    this._saveT = setTimeout(() => this.saveProfileNow(), 1200);
  }

  saveProfileNow() {
    clearTimeout(this._saveT);
    this.profile.updatedAt = Date.now();
    this.platform.saveProfile(this.profile).catch(() => {});
  }

  applySettings(save = true) {
    const st = this.profile.settings;
    this.cam.sensitivity = st.sensitivity;
    this.sound.setVolume(st.volume);
    this.sound.setMusic(!!st.music);
    const high = st.quality !== 'low';
    if (this._quality !== high) {
      this._quality = high;
      this.renderer.setQuality(high);
    }
    if (!st.lockMouse) this.input.unlockPointer();
    if (save) this.saveProfileSoon();
  }

  setName(name) {
    this.profile.name = name;
    this.saveProfileSoon();
    this.platform.setLobby({ w: this.worldKey || 'title', n: name });
  }

  setLook(look) {
    this.profile.look = sanitizeLook(look);
    this.avatar.setLook(this.profile.look);
    this.saveProfileSoon();
  }

  buy(slot, id) {
    const p = this.profile;
    if (p.owned[slot]?.includes(id)) return true;
    const price = itemPrice(slot, id);
    if (p.coins < price) {
      this.sound.play('error');
      this.ui.toast(`You need ${price - p.coins} more coins`, 'warn');
      return false;
    }
    p.coins -= price;
    (p.owned[slot] ||= []).push(id);
    this.sound.play('buy');
    this.ui.updateWallet(true);
    this.saveProfileNow();
    return true;
  }

  beginWardrobeCamera() {
    const c = this.cam;
    this.wardrobeSaved = { yaw: c.yaw, pitch: c.pitch, dist: c.wantDist };
    c.yaw = this.player.facing;
    c.pitch = -0.1;
    c.wantDist = 3.6;
    this.wardrobeCam = true;
    this.emote = null;
  }

  endWardrobeCamera() {
    if (!this.wardrobeCam) return;
    this.wardrobeCam = false;
    const s = this.wardrobeSaved;
    Object.assign(this.cam, { yaw: s.yaw, pitch: s.pitch, wantDist: s.dist });
  }

  // -------------------------------------------------------- multiplayer
  joinWorld(name) {
    this.leaveWorld();
    this.worldKey = name;
    this.platform.setLobby({ w: name || 'solo', n: this.profile.name });
    if (!name) return;
    const token = (this.joinToken = {});
    this.platform.joinRoom(name).then((room) => {
      if (this.joinToken !== token) {
        room?.leave();
        return;
      }
      this.joinToken = null;
      if (!room) return;
      this.room = room;
      this.lastPresence = '';
      this.presenceTimer = 0;
      room.onPeers((peers) => {
        if (this.room === room) this.remotes.sync(peers);
      });
    }).catch(() => {});
  }

  leaveWorld() {
    this.joinToken = null;
    if (this.room) {
      this.room.leave();
      this.room = null;
    }
    this.remotes.clear();
  }

  presenceState() {
    const p = this.player;
    const b = p.body;
    return {
      n: this.profile.name,
      l: this.profile.look,
      p: [r2(b.pos.x), r2(b.pos.y), r2(b.pos.z)],
      r: r2(p.facing),
      a: [b.onGround ? 1 : 0, r2(p.speed), r2(b.vel.y), (p.gliding ? 1 : 0) | (p.climbing ? 2 : 0) | (p.fly ? 4 : 0) | (p.inWater && !b.onGround ? 8 : 0)],
      e: this.emote,
      k: p.mods.tiny ? 1 : 0,
      v: this.avatar.root.visible ? 1 : 0,
      m: this.lastChat,
    };
  }

  updatePresence(dt) {
    if (!this.room) return;
    this.presenceTimer -= dt;
    if (this.presenceTimer > 0) return;
    this.presenceTimer = 0.12;
    const s = this.presenceState();
    const json = JSON.stringify(s);
    if (json === this.lastPresence) return;
    this.lastPresence = json;
    this.room.setState(s);
  }

  sendChat(text) {
    const t = String(text).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120);
    if (!t) return;
    this.lastChat = { t, i: ++this.chatSeq };
    this.avatar.say(t);
    this.ui.chatLine(this.profile.name, t, true);
    this.sound.play('chat');
    if (!this.room && this.state !== 'test') this.ui.chatSystem(this.platform.online ? 'Nobody else is on this island right now.' : 'You are playing offline, so only you can see this.');
  }

  updatePortalCounts() {
    const s = this.session;
    if (!s || s.mode !== 'hub') return;
    const counts = this.platform?.lobbyCounts || {};
    for (const p of this.hub.portals) {
      let n = 0;
      if (p.target.startsWith('featured:')) n = counts['w-f-' + p.target.slice(9)] || 0;
      else if (p.target === 'gallery') for (const [k, v] of Object.entries(counts)) if (k.startsWith('w-x-')) n += v;
      s.setPortalSub(p.target, n > 0 ? `${p.sub} · ${n} playing` : p.sub);
    }
  }
}

