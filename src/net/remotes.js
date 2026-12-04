// Other players in the same island: their avatars follow the presence
// updates we receive, smoothed so movement looks fluid at ~10 updates/s.
import * as THREE from 'three';
import { Avatar } from '../player/avatar.js';
import { sanitizeLook } from '../game/cosmetics.js';
import { cleanName } from '../game/profile.js';

const EMOTES = new Set(['wave', 'dance', 'cheer', 'sit']);

export class RemotePlayers {
  constructor(game) {
    this.game = game;
    this.map = new Map();
  }

  get count() {
    return this.map.size;
  }

  sync(peers) {
    const seen = new Set();
    for (const p of peers) {
      const s = p.state || {};
      if (!Array.isArray(s.p) || s.p.length !== 3 || !s.p.every(Number.isFinite)) continue;
      seen.add(p.id);
      let r = this.map.get(p.id);
      const name = cleanName(s.n) || 'Player';
      if (!r) {
        const avatar = new Avatar(sanitizeLook(s.l));
        avatar.setName(name);
        avatar.root.position.set(s.p[0], s.p[1], s.p[2]);
        this.game.renderer.scene.add(avatar.root);
        r = { avatar, name, target: new THREE.Vector3(...s.p), yaw: 0, lookKey: JSON.stringify(s.l || {}), lastMsg: s.m?.i ?? null, anim: [1, 0, 0, 0], emote: null };
        this.map.set(p.id, r);
        this.game.ui.chatSystem(`${name} joined`);
      }
      r.target.set(s.p[0], s.p[1], s.p[2]);
      if (Number.isFinite(s.r)) r.yaw = s.r;
      if (Array.isArray(s.a)) r.anim = s.a;
      r.emote = EMOTES.has(s.e) ? s.e : null;
      r.tiny = !!s.k;
      r.avatar.root.visible = s.v !== 0;
      const lk = JSON.stringify(s.l || {});
      if (lk !== r.lookKey) {
        r.lookKey = lk;
        r.avatar.setLook(sanitizeLook(s.l));
      }
      if (name !== r.name) {
        r.name = name;
        r.avatar.setName(name);
      }
      if (s.m && s.m.i !== r.lastMsg && typeof s.m.t === 'string') {
        r.lastMsg = s.m.i;
        const text = s.m.t.slice(0, 120);
        r.avatar.say(text);
        this.game.ui.chatLine(name, text);
        this.game.sound.play('chat');
      }
    }
    for (const [id, r] of this.map) {
      if (seen.has(id)) continue;
      this.game.ui.chatSystem(`${r.name} left`);
      r.avatar.dispose();
      this.map.delete(id);
    }
  }

  update(dt) {
    const k = 1 - Math.exp(-dt * 12);
    for (const r of this.map.values()) {
      const root = r.avatar.root;
      if (root.position.distanceTo(r.target) > 8) root.position.copy(r.target);
      else root.position.lerp(r.target, k);
      let d = ((r.yaw - root.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (d < -Math.PI) d += Math.PI * 2;
      root.rotation.y += d * k;
      root.scale.setScalar(r.tiny ? 0.5 : 1);
      const [g, sp, vy, flags] = r.anim;
      r.avatar.animate(dt, {
        grounded: !!g, speed: sp || 0, vy: vy || 0,
        gliding: !!(flags & 1), climbing: !!(flags & 2), flying: !!(flags & 4), swimming: !!(flags & 8), emote: r.emote,
      });
    }
  }

  clear() {
    for (const r of this.map.values()) r.avatar.dispose();
    this.map.clear();
  }
}
