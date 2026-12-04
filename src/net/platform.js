// Where saves live and how players meet. The game talks to one interface;
// three backends implement it:
//
//   LocalPlatform     this browser only: localStorage, solo play.
//   ServerPlatform    our Node server (server/index.js): live multiplayer
//                     over WebSockets and a shared island gallery.
//   ArtifactPlatform  when the game runs as a Claude artifact: the `room`
//                     capability for live multiplayer and `db` for cloud
//                     saves and the community gallery.
//
// Rooms use "presence": each player publishes one small object (position,
// look, chat line...) and receives everyone else's.

const PREFIX = 'isleforge:';
const memory = new Map();
export const store = {
  get(k) {
    try {
      const v = localStorage.getItem(PREFIX + k);
      return v == null ? (memory.has(k) ? memory.get(k) : null) : JSON.parse(v);
    } catch {
      return memory.has(k) ? memory.get(k) : null;
    }
  },
  set(k, v) {
    memory.set(k, v);
    try {
      localStorage.setItem(PREFIX + k, JSON.stringify(v));
    } catch { /* storage full or blocked: memory copy keeps this visit working */ }
  },
  del(k) {
    memory.delete(k);
    try { localStorage.removeItem(PREFIX + k); } catch { /* ignore */ }
  },
};

export const randomId = (n = 10) => {
  const a = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  const r = crypto.getRandomValues(new Uint8Array(n));
  for (let i = 0; i < n; i++) s += a[r[i] % a.length];
  return s;
};

const islandMeta = (i) => ({ id: i.id, name: i.name, rules: i.rules, size: i.size, updatedAt: i.updatedAt, createdAt: i.createdAt, remixOf: i.remixOf || null });
const GALLERY_MAX_CODE = 120000;
// cloud documents are capped at 256 KiB; stay well under it
const DOC_MAX = 240000;
const jsonBytes = (o) => new TextEncoder().encode(JSON.stringify(o)).length;

// ------------------------------------------------------------------ local
export class LocalPlatform {
  constructor() {
    this.kind = 'local';
    this.online = false;
    this.listeners = {};
    this.gallery = [];
    // off | loading | ready | stale (could not be reached yet)
    this.galleryState = 'off';
    this.lobbyCounts = {};
    this.published = new Set(store.get('published') || []);
  }

  on(evt, fn) {
    (this.listeners[evt] ||= new Set()).add(fn);
    return () => this.listeners[evt].delete(fn);
  }

  emit(evt, data) {
    for (const fn of this.listeners[evt] || []) fn(data);
  }

  get statusText() {
    return 'Offline: progress is saved in this browser';
  }

  get canPublish() {
    return false;
  }

  async loadProfile() { return store.get('profile'); }
  async saveProfile(p) { store.set('profile', p); }
  async listIslands() { return store.get('islands') || []; }
  async loadIsland(id) { return store.get('island:' + id); }

  async saveIsland(isl) {
    store.set('island:' + isl.id, isl);
    const list = (store.get('islands') || []).filter((m) => m.id !== isl.id);
    list.unshift(islandMeta(isl));
    store.set('islands', list);
  }

  async deleteIsland(id) {
    store.del('island:' + id);
    store.set('islands', (store.get('islands') || []).filter((m) => m.id !== id));
  }

  async publish() { throw new Error('Publishing needs the online version of the game.'); }
  async unpublish() {}
  async joinRoom() { return null; }
  setLobby() {}
}

// ------------------------------------------------------------------ server
class ServerRoom {
  constructor(pf, name) {
    this.pf = pf;
    this.name = name;
    this.peers = new Map();
    this.cbs = new Set();
    this.state = null;
  }
  setState(s) {
    this.state = s;
    this.pf.send({ t: 'state', room: this.name, s });
  }
  onPeers(cb) {
    this.cbs.add(cb);
    cb(this.list());
  }
  list() {
    return [...this.peers].map(([id, state]) => ({ id, state }));
  }
  changed() {
    const l = this.list();
    for (const cb of this.cbs) cb(l);
  }
  leave() {
    this.pf.send({ t: 'leave', room: this.name });
    this.pf.rooms.delete(this.name);
    this.cbs.clear();
  }
}

export class ServerPlatform extends LocalPlatform {
  constructor(base) {
    super();
    this.kind = 'server';
    this.base = base.replace(/\/$/, '');
    this.token = store.get('token') || randomId(24);
    store.set('token', this.token);
    this.rooms = new Map();
    this.galleryState = 'loading';
    this.connect();
    this.refreshGallery();
    setInterval(() => this.refreshGallery(), 30000);
    setTimeout(() => {
      if (this.galleryState !== 'loading') return;
      this.galleryState = 'stale';
      this.emit('gallery', this.gallery);
    }, 10000);
  }

  get statusText() {
    return this.online ? 'Online: multiplayer and gallery on' : 'Reconnecting to the server...';
  }

  get canPublish() {
    return true;
  }

  connect() {
    const url = this.base.replace(/^http/, 'ws') + '/ws';
    let ws;
    try {
      ws = new WebSocket(url);
    } catch {
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      this.online = true;
      for (const r of this.rooms.values()) {
        this.send({ t: 'join', room: r.name });
        if (r.state) this.send({ t: 'state', room: r.name, s: r.state });
      }
      if (this.lobbyState) this.send({ t: 'lobby', s: this.lobbyState });
      this.emit('status');
    };
    ws.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      const r = m.room != null ? this.rooms.get(m.room) : null;
      if (m.t === 'peers' && r) {
        r.peers = new Map(Object.entries(m.peers || {}));
        r.changed();
      } else if (m.t === 'state' && r) {
        r.peers.set(m.id, m.s);
        r.changed();
      } else if (m.t === 'left' && r) {
        r.peers.delete(m.id);
        r.changed();
      } else if (m.t === 'counts') {
        this.lobbyCounts = m.counts || {};
        this.emit('lobby', this.lobbyCounts);
      } else if (m.t === 'gallery') {
        this.refreshGallery();
      }
    };
    ws.onclose = () => {
      this.online = false;
      for (const r of this.rooms.values()) { r.peers.clear(); r.changed(); }
      this.emit('status');
      setTimeout(() => this.connect(), 3000);
    };
  }

  send(o) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(o));
  }

  async joinRoom(name) {
    const r = new ServerRoom(this, name);
    this.rooms.set(name, r);
    this.send({ t: 'join', room: name });
    return r;
  }

  setLobby(s) {
    this.lobbyState = s;
    this.send({ t: 'lobby', s });
  }

  async refreshGallery() {
    try {
      const res = await fetch(this.base + '/api/gallery');
      const data = await res.json();
      this.gallery = (data.items || []).map((i) => ({ ...i, mine: this.published.has(i.id) }));
      this.galleryState = 'ready';
      this.emit('gallery', this.gallery);
    } catch { /* offline */ }
  }

  async publish(item) {
    if (item.code.length > GALLERY_MAX_CODE) throw new Error('This island is too big to publish.');
    const res = await fetch(this.base + '/api/gallery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: this.token, item }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Could not publish');
    this.published.add(item.id);
    store.set('published', [...this.published]);
    await this.refreshGallery();
  }

  async unpublish(id) {
    await fetch(this.base + '/api/gallery/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: this.token, id }),
    });
    this.published.delete(id);
    store.set('published', [...this.published]);
    await this.refreshGallery();
  }
}

// ---------------------------------------------------------------- artifact
export class ArtifactPlatform extends LocalPlatform {
  constructor() {
    super();
    this.kind = 'artifact';
    this.db = null;
    this.room = null;
    this.uid = null;
    this.dbWritable = true;
    this.galleryState = 'loading';
    this.writing = new Map();
    this.ready = this.init();
  }

  get statusText() {
    const cloud = this.db && this.uid && this.dbWritable;
    if (this.room && cloud) return 'Online: play together and share islands';
    if (this.room) return 'Online: play together';
    if (cloud) return 'Cloud saves on';
    return 'Offline: progress is saved in this browser';
  }

  get canPublish() {
    return !!(this.db && this.uid && this.dbWritable);
  }

  async init() {
    const use = async (name) => {
      try { return (await window.claude.use(name)) || null; } catch { return null; }
    };
    const [room, db, user] = await Promise.all([use('room'), use('db'), use('user')]);
    this.room = room;
    this.db = db;
    this.user = user;
    if (user) {
      try { this.uid = (await user.id()) || null; } catch { this.uid = null; }
      // view-only visitors can play and read the gallery, but not save to the cloud
      try { if ((await user.can('data.write')) === false) this.dbWritable = false; } catch { /* not told: try, and stop on refusal */ }
    }
    if (room) {
      this.online = true;
      room.onPeers((ch) => {
        const counts = {};
        for (const p of ch.peers) {
          const w = p.presence?.w;
          if (typeof w === 'string') counts[w] = (counts[w] || 0) + 1;
        }
        this.lobbyCounts = counts;
        this.emit('lobby', counts);
      }, () => {
        // terminal for this page load (access changed, or rooms unavailable)
        this.room = null;
        this.online = false;
        this.emit('status');
      });
      if (this.lobbyState) room.presence(this.lobbyState).catch(() => {});
    }
    if (db) this.subscribeGallery();
    else {
      this.galleryState = 'off';
      this.emit('gallery', this.gallery);
    }
    if (db && this.uid) await this.syncFromCloud();
    this.emit('status');
  }

  userPath(k) {
    return `data/users/${this.uid}/${k}`;
  }

  async write(path, body) {
    if (!this.db || !this.uid || !this.dbWritable) return;
    // one write at a time per document; keep only the newest pending body
    const pending = this.writing.get(path);
    if (pending) {
      pending.next = body;
      return;
    }
    const job = { next: null };
    this.writing.set(path, job);
    try {
      // too big for one cloud document: this one stays in this browser only
      if (jsonBytes(body) <= DOC_MAX) await this.db.doc(path).set(body);
    } catch (e) {
      // a well-formed write that is refused means this visitor may not write here
      if (e?.code === 'invalid_argument' || e?.code === 'not_granted' || e?.code === 'revoked') {
        this.dbWritable = false;
        this.emit('status');
      }
    }
    this.writing.delete(path);
    if (job.next) this.write(path, job.next);
  }

  async syncFromCloud() {
    try {
      const snap = await this.db.collection(`data/users/${this.uid}`).get();
      for (const d of snap.docs) {
        const body = d.data();
        if (!body) continue;
        if (d.id === 'profile') {
          const local = store.get('profile');
          if (!local || (body.updatedAt || 0) > (local.updatedAt || 0)) {
            store.set('profile', body);
            this.emit('profile', body);
          }
        } else if (d.id.startsWith('isl-') && body.kind === 'island') {
          const id = d.id.slice(4);
          const local = store.get('island:' + id);
          if (!local || (body.updatedAt || 0) > (local.updatedAt || 0)) {
            const isl = { ...body };
            delete isl.kind;
            await super.saveIsland(isl);
            this.emit('islands');
          }
        }
      }
    } catch { /* keep local copies */ }
  }

  async saveProfile(p) {
    await super.saveProfile(p);
    this.write(this.userPath('profile'), p);
  }

  async saveIsland(isl) {
    await super.saveIsland(isl);
    this.write(this.userPath('isl-' + isl.id), { kind: 'island', ...isl });
  }

  async deleteIsland(id) {
    await super.deleteIsland(id);
    if (this.db && this.uid && this.dbWritable) this.db.doc(this.userPath('isl-' + id)).delete().catch(() => {});
  }

  subscribeGallery() {
    const timer = setTimeout(() => {
      if (this.galleryState !== 'loading') return;
      this.galleryState = 'stale';
      this.emit('gallery', this.gallery);
    }, 10000);
    try {
      this.db.collection('gallery').orderBy('updatedAt', 'desc').limit(60).onSnapshot((snap) => {
        clearTimeout(timer);
        this.galleryState = 'ready';
        const items = [];
        for (const d of snap.docs) {
          const body = d.data();
          for (const i of Array.isArray(body?.islands) ? body.islands : []) {
            if (!i || typeof i.code !== 'string' || typeof i.id !== 'string') continue;
            items.push({
              id: String(i.id).slice(0, 40), name: String(i.name || 'Island').slice(0, 40), author: String(i.author || '').slice(0, 24),
              rules: i.rules || {}, code: i.code, updatedAt: Number(i.updatedAt) || 0, mine: d.id === this.uid,
            });
          }
        }
        items.sort((a, b) => b.updatedAt - a.updatedAt);
        this.gallery = items;
        this.emit('gallery', items);
      }, () => {
        clearTimeout(timer);
        this.galleryState = this.gallery.length ? 'ready' : 'stale';
        this.emit('gallery', this.gallery);
      });
    } catch {
      clearTimeout(timer);
      this.galleryState = 'off';
    }
  }

  async myGalleryDoc() {
    const snap = await this.db.doc(`gallery/${this.uid}`).get();
    const body = snap.exists ? snap.data() : null;
    return Array.isArray(body?.islands) ? body.islands.map((i) => ({ ...i })) : [];
  }

  async publish(item) {
    if (!this.canPublish) throw new Error('Publishing needs Contributor access to this page.');
    if (item.code.length > GALLERY_MAX_CODE) throw new Error('This island is too big to publish.');
    const list = (await this.myGalleryDoc()).filter((i) => i.id !== item.id);
    list.unshift({ ...item, updatedAt: Date.now() });
    if (list.length > 6) throw new Error('You can publish up to 6 islands. Unpublish one first.');
    const doc = { islands: list, updatedAt: Date.now() };
    if (jsonBytes(doc) > DOC_MAX) throw new Error('Your published islands are too big together. Unpublish one first.');
    try {
      await this.db.doc(`gallery/${this.uid}`).set(doc);
    } catch (e) {
      if (e?.code === 'quota_exceeded') throw new Error('The gallery is full right now.');
      if (e?.code === 'invalid_argument' || e?.code === 'not_granted' || e?.code === 'revoked') {
        this.dbWritable = false;
        this.emit('status');
        throw new Error('Publishing needs Contributor access to this page.');
      }
      throw new Error('Could not publish right now. Try again in a moment.');
    }
  }

  async unpublish(id) {
    const list = (await this.myGalleryDoc()).filter((i) => i.id !== id);
    await this.db.doc(`gallery/${this.uid}`).set({ islands: list, updatedAt: Date.now() });
  }

  async joinRoom(name) {
    if (!this.room) return null;
    let named;
    try {
      named = await this.room.join(name);
    } catch {
      return null;
    }
    let unsub = null;
    return {
      setState: (s) => named.presence(s).catch(() => {}),
      onPeers: (cb) => {
        unsub = named.onPeers((ch) => {
          cb(ch.peers.filter((p) => !(p.isMe && p.sameTab) && p.kind === 'viewer').map((p) => ({ id: p.peer, state: p.presence || {} })));
        }, () => {});
      },
      leave: () => {
        unsub?.();
        named.leave().catch(() => {});
      },
    };
  }

  setLobby(s) {
    this.lobbyState = s;
    if (this.room) this.room.presence(s).catch(() => {});
  }
}

// ------------------------------------------------------------- detection
async function probeServer(base) {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 1500);
    const res = await fetch(base.replace(/\/$/, '') + '/api/hello', { signal: ctl.signal });
    clearTimeout(t);
    if (!res.ok) return false;
    const j = await res.json();
    return j && j.app === 'isleforge';
  } catch {
    return false;
  }
}

export async function detectPlatform() {
  const inArtifact = () => typeof window.claude?.use === 'function';
  if (inArtifact()) return new ArtifactPlatform();
  const params = new URLSearchParams(location.search);
  const base = params.get('server') || import.meta.env.VITE_SERVER_URL || (location.protocol.startsWith('http') ? location.origin : '');
  if (base && (await probeServer(base))) return new ServerPlatform(base);
  // the artifact runtime can attach a moment after the page starts
  if (inArtifact()) return new ArtifactPlatform();
  return new LocalPlatform();
}
