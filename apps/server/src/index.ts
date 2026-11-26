import http from 'node:http';
import os from 'node:os';
import { WebSocket, WebSocketServer } from 'ws';
import { RoomManager, type SocketLike } from './roomManager.js';

const PORT = Number(process.env.PORT ?? 3001);
const HOST = process.env.HOST ?? '0.0.0.0';

function getLanIps(): string[] {
  const interfaces = os.networkInterfaces();
  const candidates: Array<{ name: string; address: string }> = [];

  for (const [name, entries] of Object.entries(interfaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal) {
        candidates.push({ name, address: entry.address });
      }
    }
  }

  candidates.sort((a, b) => {
    const score = (item: { name: string; address: string }) => {
      let s = 0;
      if (item.name === 'en0' || item.name === 'wlan0') s += 4;
      if (item.address.startsWith('192.168.')) s += 3;
      else if (item.address.startsWith('10.')) s += 2;
      else if (item.address.startsWith('172.')) s += 1;
      return -s;
    };
    return score(a) - score(b);
  });

  return candidates.map((c) => c.address);
}

const roomManager = new RoomManager();

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

  if (url.pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, rooms: roomManager.roomCount }));
    return;
  }

  if (url.pathname === '/api/network-info') {
    const lanIps = getLanIps();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        lanIps,
        primaryLanIp: lanIps[0] ?? null,
        port: PORT,
      }),
    );
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

const wss = new WebSocketServer({ server, path: '/ws' });
const aliveMap = new WeakMap<WebSocket, boolean>();
const adapterMap = new WeakMap<WebSocket, SocketLike>();

function getAdapter(ws: WebSocket): SocketLike {
  let adapter = adapterMap.get(ws);
  if (!adapter) {
    adapter = {
      send: (data: string) => ws.send(data),
      close: () => ws.close(),
      isOpen: () => ws.readyState === WebSocket.OPEN,
    };
    adapterMap.set(ws, adapter);
  }
  return adapter;
}

wss.on('connection', (ws) => {
  aliveMap.set(ws, true);
  const adapter = getAdapter(ws);

  ws.on('pong', () => {
    aliveMap.set(ws, true);
  });

  ws.on('message', (data) => {
    roomManager.handleRawMessage(adapter, data.toString());
  });

  ws.on('close', () => {
    roomManager.handleDisconnect(adapter);
  });

  ws.on('error', () => {
    roomManager.handleDisconnect(adapter);
  });
});

const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (aliveMap.get(ws) === false) {
      roomManager.handleDisconnect(getAdapter(ws));
      ws.terminate();
      continue;
    }
    aliveMap.set(ws, false);
    ws.ping();
  }
}, 20_000);

wss.on('close', () => {
  clearInterval(heartbeat);
});

server.listen(PORT, HOST, () => {
  const lanIps = getLanIps();
  console.log(`[lagarra-server] WebSocket relay listening on http://${HOST}:${PORT} (ws path /ws)`);
  if (lanIps.length > 0) {
    console.log(`[lagarra-server] Detected LAN IP(s): ${lanIps.join(', ')}`);
  }
});
