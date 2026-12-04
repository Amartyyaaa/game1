// Isleforge server: serves the built game (dist/), relays live multiplayer
// presence over WebSockets and keeps the shared island gallery.
//
//   npm run build && npm run server      ->  http://localhost:8787
//
// Environment: PORT (default 8787), HOST (default 0.0.0.0),
//              DATA_DIR (default server/data) for gallery.json.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(ROOT, '..', 'dist');
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
const GALLERY_FILE = path.join(DATA_DIR, 'gallery.json');
const PORT = Number(process.env.PORT) || 8787;
const HOST = process.env.HOST || '0.0.0.0';

const LIMITS = {
  body: 256 * 1024, // POST body
  code: 120000, // island code length
  perOwner: 6, // published islands per player
  gallery: 500, // islands kept in total
  wsPayload: 8 * 1024, // one WebSocket message
  state: 2048, // one presence state, as JSON
  roomsPerClient: 2,
  roomSize: 40,
  msgsPerSecond: 30,
};

// ------------------------------------------------------------------ gallery
let gallery = [];
try {
  gallery = JSON.parse(fs.readFileSync(GALLERY_FILE, 'utf8'));
  if (!Array.isArray(gallery)) gallery = [];
} catch { /* first run */ }

let saveTimer = null;
function saveGallery() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = GALLERY_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(gallery));
    fs.renameSync(tmp, GALLERY_FILE);
  }, 500);
}

const hashToken = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
const str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, n);

function cleanRules(r) {
  const out = {};
  if (!r || typeof r !== 'object') return out;
  for (const [k, v] of Object.entries(r).slice(0, 16)) {
    if (!/^[a-z]{1,12}$/.test(k)) continue;
    if (v === true || (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.length <= 12)) out[k] = v;
  }
  return out;
}

const publicItem = (i) => ({ id: i.id, name: i.name, author: i.author, rules: i.rules, code: i.code, updatedAt: i.updatedAt });

function publish(body) {
  const token = body?.token;
  const item = body?.item;
  if (typeof token !== 'string' || token.length < 16 || token.length > 128) return [400, { error: 'Missing player token' }];
  if (!item || typeof item !== 'object') return [400, { error: 'Missing island' }];
  const id = str(item.id, 40);
  const code = String(item.code || '');
  if (!/^[a-z0-9]{4,40}$/.test(id)) return [400, { error: 'Bad island id' }];
  if (!/^ISLE[01]\.[A-Za-z0-9_-]+$/.test(code)) return [400, { error: 'That is not an island code' }];
  if (code.length > LIMITS.code) return [413, { error: 'This island is too big to publish.' }];
  const owner = hashToken(token);
  const existing = gallery.find((i) => i.id === id);
  if (existing && existing.owner !== owner) return [403, { error: 'Someone else published an island with this id' }];
  if (!existing && gallery.filter((i) => i.owner === owner).length >= LIMITS.perOwner) {
    return [429, { error: `You can publish up to ${LIMITS.perOwner} islands. Unpublish one first.` }];
  }
  const rec = { id, owner, name: str(item.name, 40) || 'Island', author: str(item.author, 24) || 'Player', rules: cleanRules(item.rules), code, updatedAt: Date.now() };
  gallery = gallery.filter((i) => i.id !== id);
  gallery.unshift(rec);
  if (gallery.length > LIMITS.gallery) gallery.length = LIMITS.gallery;
  saveGallery();
  broadcast({ t: 'gallery' });
  return [200, { ok: true }];
}

function unpublish(body) {
  const owner = hashToken(body?.token || '');
  const id = str(body?.id, 40);
  const before = gallery.length;
  gallery = gallery.filter((i) => !(i.id === id && i.owner === owner));
  if (gallery.length !== before) {
    saveGallery();
    broadcast({ t: 'gallery' });
  }
  return [200, { ok: true }];
}

// ------------------------------------------------------------------- static
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};

function serveStatic(req, res) {
  let rel;
  try {
    rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  let file = path.resolve(DIST, '.' + rel);
  if (file !== DIST && !file.startsWith(DIST + path.sep)) {
    res.writeHead(403).end();
    return;
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
  if (!fs.existsSync(file)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Build the game first: npm run build');
    return;
  }
  const immutable = file.includes(`${path.sep}assets${path.sep}`);
  res.writeHead(200, {
    'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  fs.createReadStream(file).pipe(res);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > LIMITS.body) {
        reject(Object.assign(new Error('Too big'), { status: 413 }));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(Object.assign(new Error('Bad JSON'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify(obj));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (req.method === 'OPTIONS' && url.pathname.startsWith('/api/')) {
      res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type' }).end();
      return;
    }
    if (url.pathname === '/api/hello') return sendJson(res, 200, { app: 'isleforge', players: clients.size });
    if (url.pathname === '/api/gallery' && req.method === 'GET') return sendJson(res, 200, { items: gallery.slice(0, 120).map(publicItem) });
    if (url.pathname === '/api/gallery' && req.method === 'POST') return sendJson(res, ...publish(await readJson(req)));
    if (url.pathname === '/api/gallery/delete' && req.method === 'POST') return sendJson(res, ...unpublish(await readJson(req)));
    if (url.pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'Not found' });
    if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { error: 'Method not allowed' });
    serveStatic(req, res);
  } catch (e) {
    sendJson(res, e.status || 500, { error: e.status ? e.message : 'Server error' });
  }
});

// ----------------------------------------------------------------- presence
const wss = new WebSocketServer({ noServer: true, maxPayload: LIMITS.wsPayload });
const clients = new Map(); // ws -> { id, rooms: Map(room -> state), lobby, alive, budget }
const rooms = new Map(); // room -> Set(ws)

server.on('upgrade', (req, socket, head) => {
  if (new URL(req.url, 'http://x').pathname !== '/ws') {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

function send(ws, obj) {
  if (ws.readyState === 1) ws.send(JSON.stringify(obj));
}

function broadcast(obj) {
  const data = JSON.stringify(obj);
  for (const ws of clients.keys()) if (ws.readyState === 1) ws.send(data);
}

function toRoom(room, obj, except) {
  const set = rooms.get(room);
  if (!set) return;
  const data = JSON.stringify(obj);
  for (const ws of set) if (ws !== except && ws.readyState === 1) ws.send(data);
}

function leave(ws, room) {
  const c = clients.get(ws);
  if (!c || !c.rooms.has(room)) return;
  c.rooms.delete(room);
  const set = rooms.get(room);
  set?.delete(ws);
  if (set && !set.size) rooms.delete(room);
  toRoom(room, { t: 'left', room, id: c.id });
}

let countsDirty = false;
setInterval(() => {
  if (!countsDirty) return;
  countsDirty = false;
  const counts = {};
  for (const c of clients.values()) if (c.lobby) counts[c.lobby] = (counts[c.lobby] || 0) + 1;
  broadcast({ t: 'counts', counts });
}, 1000);

wss.on('connection', (ws) => {
  const c = { id: crypto.randomBytes(6).toString('hex'), rooms: new Map(), lobby: null, alive: true, budget: LIMITS.msgsPerSecond };
  clients.set(ws, c);
  ws.on('pong', () => (c.alive = true));
  ws.on('message', (raw) => {
    if (--c.budget < 0) return; // too chatty: drop
    let m;
    try {
      m = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (!m || typeof m !== 'object') return;
    const room = typeof m.room === 'string' && /^[\w-]{1,64}$/.test(m.room) ? m.room : null;
    if (m.t === 'join' && room) {
      if (c.rooms.has(room)) return;
      if (c.rooms.size >= LIMITS.roomsPerClient) leave(ws, c.rooms.keys().next().value);
      let set = rooms.get(room);
      if (!set) rooms.set(room, (set = new Set()));
      if (set.size >= LIMITS.roomSize) return send(ws, { t: 'peers', room, peers: {}, full: true });
      set.add(ws);
      c.rooms.set(room, null);
      const peers = {};
      for (const other of set) {
        const oc = clients.get(other);
        const st = oc?.rooms.get(room);
        if (other !== ws && st) peers[oc.id] = st;
      }
      send(ws, { t: 'peers', room, peers });
    } else if (m.t === 'state' && room && c.rooms.has(room)) {
      if (!m.s || typeof m.s !== 'object' || JSON.stringify(m.s).length > LIMITS.state) return;
      c.rooms.set(room, m.s);
      toRoom(room, { t: 'state', room, id: c.id, s: m.s }, ws);
    } else if (m.t === 'leave' && room) {
      leave(ws, room);
    } else if (m.t === 'lobby') {
      const w = typeof m.s?.w === 'string' ? m.s.w.slice(0, 64) : null;
      if (w !== c.lobby) {
        c.lobby = w;
        countsDirty = true;
      }
    }
  });
  ws.on('close', () => {
    for (const room of [...c.rooms.keys()]) leave(ws, room);
    clients.delete(ws);
    countsDirty = true;
  });
});

// refill message budgets, drop dead connections
setInterval(() => { for (const c of clients.values()) c.budget = LIMITS.msgsPerSecond; }, 1000);
setInterval(() => {
  for (const [ws, c] of clients) {
    if (!c.alive) {
      ws.terminate();
      continue;
    }
    c.alive = false;
    ws.ping();
  }
}, 30000);

server.listen(PORT, HOST, () => {
  console.log(`Isleforge server on http://localhost:${PORT}`);
  if (!fs.existsSync(path.join(DIST, 'index.html'))) console.log('Note: dist/ is missing. Run "npm run build" so the server can serve the game.');
});
