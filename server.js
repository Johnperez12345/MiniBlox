// MiniBlox server: static file hosting + WebSocket multiplayer.
// Run: npm install && npm start   (then open http://localhost:3000)

const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_PLAYERS = 40;
const TICK_MS = 66; // ~15 snapshots per second
const WORLD_LIMIT = 96;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  if (urlPath === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    return res.end('ok');
  }
  if (urlPath === '/') urlPath = '/index.html';
  const filePath = path.join(PUBLIC_DIR, path.normalize(urlPath));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      return res.end('Not found');
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, maxPayload: 2048 });

const players = new Map(); // id -> player
let nextId = 1;
let dirty = false;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);

function cleanName(raw, id) {
  const s = String(raw || '').replace(/[^\w \-.]/g, '').trim().slice(0, 16);
  return s || 'Player' + id;
}

function cleanColor(raw) {
  return /^#[0-9a-f]{6}$/i.test(String(raw)) ? String(raw) : '#1e88e5';
}

function publicInfo(p) {
  return { id: p.id, name: p.name, color: p.color, x: p.x, y: p.y, z: p.z, r: p.r };
}

function send(ws, obj) {
  if (ws.readyState === 1) ws.send(JSON.stringify(obj));
}

function broadcast(obj, exceptId) {
  const msg = JSON.stringify(obj);
  for (const p of players.values()) {
    if (p.id !== exceptId && p.ws.readyState === 1) p.ws.send(msg);
  }
}

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  let me = null;

  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m.t !== 'string') return;

    if (m.t === 'join' && !me) {
      if (players.size >= MAX_PLAYERS) {
        send(ws, { t: 'full' });
        return ws.close();
      }
      const id = nextId++;
      me = {
        id, ws,
        name: cleanName(m.name, id),
        color: cleanColor(m.color),
        x: (Math.random() - 0.5) * 6, y: 0.4, z: (Math.random() - 0.5) * 6,
        r: 0, j: 0, lastChat: 0,
      };
      players.set(id, me);
      send(ws, {
        t: 'welcome',
        id,
        spawn: { x: me.x, y: me.y, z: me.z },
        players: [...players.values()].filter(p => p.id !== id).map(publicInfo),
      });
      broadcast({ t: 'join', p: publicInfo(me) }, id);
      console.log(`+ ${me.name} (#${id}) — ${players.size} online`);
      return;
    }

    if (!me) return;

    if (m.t === 's') {
      me.x = clamp(num(m.x, me.x), -WORLD_LIMIT, WORLD_LIMIT);
      me.y = clamp(num(m.y, me.y), -50, 200);
      me.z = clamp(num(m.z, me.z), -WORLD_LIMIT, WORLD_LIMIT);
      me.r = num(m.r, me.r);
      me.j = m.j ? 1 : 0;
      dirty = true;
    } else if (m.t === 'chat') {
      const now = Date.now();
      if (now - me.lastChat < 700) return;
      const text = String(m.text || '').replace(/\s+/g, ' ').trim().slice(0, 120);
      if (!text) return;
      me.lastChat = now;
      broadcast({ t: 'chat', id: me.id, name: me.name, text });
    }
  });

  ws.on('close', () => {
    if (!me) return;
    players.delete(me.id);
    broadcast({ t: 'leave', id: me.id });
    console.log(`- ${me.name} (#${me.id}) — ${players.size} online`);
  });

  ws.on('error', () => {});
});

// Send positions of everyone to everyone.
setInterval(() => {
  if (!dirty || players.size < 2) { dirty = false; return; }
  dirty = false;
  const snap = [];
  for (const p of players.values()) {
    snap.push([p.id, +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +p.r.toFixed(2), p.j]);
  }
  broadcast({ t: 'snap', p: snap });
}, TICK_MS);

// Drop dead connections.
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
}, 30000);

server.listen(PORT, () => console.log(`MiniBlox running on port ${PORT}`));
