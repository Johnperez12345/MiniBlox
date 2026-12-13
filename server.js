// MiniBlox server: static file hosting + WebSocket multiplayer with one room per map.
// Run: npm install && npm start   (then open http://localhost:3000)

const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const MAPS = require('./public/maps.js');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_PER_ROOM = 30;
const TICK_MS = 66; // ~15 snapshots per second
const MAP_BY_ID = new Map(MAPS.map((m) => [m.id, m]));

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

const players = new Map(); // id -> player (each has .room = map id)
let nextId = 1;
const dirtyRooms = new Set();

const roomCount = (room) => { let n = 0; for (const p of players.values()) if (p.room === room) n++; return n; };

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  if (urlPath === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    return res.end('ok');
  }
  if (urlPath === '/api/games') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(MAPS.map((m) => ({ id: m.id, name: m.name, desc: m.desc, players: roomCount(m.id) }))));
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
function broadcast(room, obj, exceptId) {
  const msg = JSON.stringify(obj);
  for (const p of players.values()) {
    if (p.room === room && p.id !== exceptId && p.ws.readyState === 1) p.ws.send(msg);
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
      const map = MAP_BY_ID.get(m.map) || MAPS[0];
      if (roomCount(map.id) >= MAX_PER_ROOM) {
        send(ws, { t: 'full' });
        return ws.close();
      }
      const id = nextId++;
      me = {
        id, ws, room: map.id,
        name: cleanName(m.name, id),
        color: cleanColor(m.color),
        x: map.spawn.x + (Math.random() - 0.5) * 4,
        y: map.spawn.y,
        z: map.spawn.z + (Math.random() - 0.5) * 4,
        r: 0, j: 0, lastChat: 0,
      };
      players.set(id, me);
      send(ws, {
        t: 'welcome',
        id,
        map: map.id,
        spawn: { x: me.x, y: me.y, z: me.z },
        players: [...players.values()].filter((p) => p.room === map.id && p.id !== id).map(publicInfo),
      });
      broadcast(map.id, { t: 'join', p: publicInfo(me) }, id);
      console.log(`+ ${me.name} (#${id}) in ${map.id} — ${roomCount(map.id)} there`);
      return;
    }

    if (!me) return;
    const map = MAP_BY_ID.get(me.room);

    if (m.t === 's') {
      me.x = clamp(num(m.x, me.x), -map.limit, map.limit);
      me.y = clamp(num(m.y, me.y), -50, 200);
      me.z = clamp(num(m.z, me.z), -map.limit, map.limit);
      me.r = num(m.r, me.r);
      me.j = m.j ? 1 : 0;
      dirtyRooms.add(me.room);
    } else if (m.t === 'chat') {
      const now = Date.now();
      if (now - me.lastChat < 700) return;
      const text = String(m.text || '').replace(/\s+/g, ' ').trim().slice(0, 120);
      if (!text) return;
      me.lastChat = now;
      broadcast(me.room, { t: 'chat', id: me.id, name: me.name, text });
    }
  });

  ws.on('close', () => {
    if (!me) return;
    players.delete(me.id);
    broadcast(me.room, { t: 'leave', id: me.id });
    console.log(`- ${me.name} (#${me.id}) left ${me.room}`);
  });

  ws.on('error', () => {});
});

// Send positions to everyone in each room that changed.
setInterval(() => {
  for (const room of dirtyRooms) {
    const snap = [];
    for (const p of players.values()) {
      if (p.room === room) snap.push([p.id, +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +p.r.toFixed(2), p.j]);
    }
    if (snap.length > 1) broadcast(room, { t: 'snap', p: snap });
  }
  dirtyRooms.clear();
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
