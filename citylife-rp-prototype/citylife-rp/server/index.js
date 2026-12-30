import { createServer } from 'node:http';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { WebSocket, WebSocketServer } from 'ws';

const PORT = Number(process.env.PORT || 10000);
const ADMIN_KEY = process.env.ADMIN_KEY || '';
const requestedMaxPlayers = Number(process.env.MAX_PLAYERS || 16);
const MAX_PLAYERS = Number.isFinite(requestedMaxPlayers) ? Math.max(2, Math.min(64, Math.floor(requestedMaxPlayers))) : 16;
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);

const rooms = new Map();
const sessions = new Map(); // resume token -> last state, kept for 60 s after a drop
const RESUME_MS = 60_000;
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeRoomCode() {
  let code;
  do {
    const bytes = randomBytes(6);
    code = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
  } while (rooms.has(code));
  return code;
}

function send(socket, payload) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
}

function publicPlayer(player) {
  return {
    id: player.id,
    name: player.name,
    x: player.x,
    y: player.y,
    z: player.z,
    rotation: player.rotation,
    character: player.character,
    spawn: player.spawn,
    isOwner: player.isOwner,
  };
}

function broadcast(room, payload, exceptId = null) {
  for (const player of room.players.values()) {
    if (player.id !== exceptId) send(player.socket, payload);
  }
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function spawnPosition(spawn) {
  if (spawn === 'Marina Sahili') return { x: 150, z: 57 };
  if (spawn === 'Çınar Mahallesi') return { x: -120, z: 0 };
  return { x: 0, z: 19 };
}

const httpServer = createServer((request, response) => {
  const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
  if (url.pathname === '/health' || url.pathname === '/') {
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({
      name: 'CITYLIFE RP Multiplayer Server',
      status: 'online',
      websocket: '/ws',
      activeRooms: rooms.size,
      activePlayers: [...rooms.values()].reduce((total, room) => total + room.players.size, 0),
      uptimeSeconds: Math.floor(process.uptime()),
    }));
    return;
  }
  response.writeHead(404, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify({ error: 'Not found' }));
});

const webSocketServer = new WebSocketServer({
  server: httpServer,
  path: '/ws',
  maxPayload: 16 * 1024,
  verifyClient: ({ origin }, done) => {
    const isProduction = process.env.NODE_ENV === 'production';
    if (ALLOWED_ORIGINS.length === 0) {
      done(!isProduction);
      return;
    }
    if (origin && ALLOWED_ORIGINS.includes(origin)) {
      done(true);
      return;
    }
    done(false, 403, 'Origin not allowed');
  },
});

webSocketServer.on('connection', (socket) => {
  let joinedRoom = null;
  let player = null;

  socket.on('message', (raw) => {
    const now = Date.now();
    if (!socket.messageWindow || now - socket.messageWindow.startedAt >= 1000) {
      socket.messageWindow = { startedAt: now, count: 0 };
    }
    socket.messageWindow.count += 1;
    if (socket.messageWindow.count > 90) {
      send(socket, { type: 'error', message: 'Çok hızlı işlem yapıyorsun. Biraz yavaşla.' });
      return;
    }
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch {
      send(socket, { type: 'error', message: 'Geçersiz mesaj biçimi.' });
      return;
    }

    if (!message || typeof message.type !== 'string') {
      send(socket, { type: 'error', message: 'Mesaj türü eksik.' });
      return;
    }

    if (!joinedRoom && (message.type === 'createRoom' || message.type === 'joinRoom')) {
      const name = String(message.name || '').trim().slice(0, 18);
      const saved = sessions.get(String(message.resume || ''));
      if (!name) {
        send(socket, { type: 'error', message: 'Oyuncu adı gerekli.' });
        return;
      }

      let room;
      let isOwner = false;
      if (saved && rooms.has(saved.code) && rooms.get(saved.code).players.size < MAX_PLAYERS) {
        room = rooms.get(saved.code);
        clearTimeout(saved.timer);
        sessions.delete(message.resume);
        isOwner = Boolean(saved.state?.isOwner) || !room.ownerId;
      } else if (message.type === 'createRoom') {
        if (!ADMIN_KEY) {
          send(socket, { type: 'error', message: 'Sunucu yöneticisi henüz ADMIN_KEY ayarlamamış.' });
          return;
        }
        if (!safeEqual(message.adminKey || '', ADMIN_KEY)) {
          send(socket, { type: 'error', message: 'Yönetici anahtarı yanlış.' });
          return;
        }
        const code = makeRoomCode();
        room = { code, ownerId: null, players: new Map(), createdAt: Date.now(), settings: { time: 'auto', weather: 'clear' } };
        rooms.set(code, room);
        isOwner = true;
      } else {
        const code = String(message.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
        room = rooms.get(code);
        if (!room) {
          send(socket, { type: 'error', message: 'Bu oda koduyla açık bir dünya bulunamadı.' });
          return;
        }
        if (message.resume && room.kickedTokens?.has(String(message.resume))) {
          send(socket, { type: 'error', message: 'Bu odadan çıkarıldığın için otomatik olarak tekrar katılamazsın.' });
          return;
        }
        if (room.players.size >= MAX_PLAYERS) {
          send(socket, { type: 'error', message: 'Oda dolu. Daha sonra tekrar dene.' });
          return;
        }
      }

      const id = randomUUID();
      const spawn = 'Merkez Meydanı';
      const start = spawnPosition(spawn);
      player = {
        id,
        socket,
        name,
        x: start.x,
        y: 0,
        z: start.z,
        rotation: 0,
        character: null,
        spawn,
        isOwner,
        lastMoveAt: 0,
      };
      if (saved?.code === room.code) Object.assign(player, saved.state);
      player.isOwner = Boolean(isOwner || player.isOwner);
      player.token = randomUUID();
      player.resumed = saved?.code === room.code;
      player.acceptNextMove = player.resumed; // the client kept moving while offline
      player.lastMoveAt = Date.now();
      room.players.set(id, player);
      if (player.isOwner) room.ownerId = id;
      joinedRoom = room;

      send(socket, {
        type: 'welcome',
        roomCode: room.code,
        playerId: id,
        isOwner,
        resumeToken: player.token,
        resumed: player.resumed,
        self: publicPlayer(player),
        maxPlayers: MAX_PLAYERS,
        settings: room.settings,
        players: Array.from(room.players.values()).filter((item) => item.id !== id).map(publicPlayer),
      });
      broadcast(room, { type: 'playerJoined', player: publicPlayer(player) }, id);
      return;
    }

    if (!joinedRoom || !player) {
      send(socket, { type: 'error', message: 'Önce bir oda oluştur veya odaya katıl.' });
      return;
    }

    if (message.type === 'profile') {
      const profile = message.profile || {};
      player.name = String(profile.name || player.name).trim().slice(0, 18) || player.name;
      player.spawn = ['Merkez Meydanı', 'Marina Sahili', 'Çınar Mahallesi'].includes(profile.spawn) ? profile.spawn : player.spawn;
      if (profile.character && typeof profile.character === 'object') {
        const allowed = ['skin', 'hair', 'outfit', 'pants', 'style', 'gender'];
        const clean = {};
        for (const key of allowed) {
          if (typeof profile.character[key] === 'string') clean[key] = profile.character[key].slice(0, 24);
        }
        player.character = clean;
      }
      const start = spawnPosition(player.spawn);
      player.x = start.x;
      player.z = start.z;
      broadcast(joinedRoom, { type: 'playerUpdated', player: publicPlayer(player) });
      send(socket, { type: 'profileSaved' });
      return;
    }

    if (message.type === 'adminAction') {
      if (!player.isOwner || joinedRoom.ownerId !== player.id) {
        send(socket, { type: 'error', message: 'Bu işlem yalnızca oda sahibine açık.' });
        return;
      }
      const action = String(message.action || '');
      if (action === 'announce') {
        const text = String(message.text || '').replace(/\s+/g, ' ').trim().slice(0, 160);
        if (!text) return;
        broadcast(joinedRoom, { type: 'announcement', text, by: player.name, at: Date.now() });
        return;
      }
      if (action === 'worldSettings') {
        const time = ['auto', 'day', 'night', 'sunset'].includes(message.settings?.time) ? message.settings.time : joinedRoom.settings?.time || 'auto';
        const weather = ['clear', 'cloudy', 'rain', 'fog'].includes(message.settings?.weather) ? message.settings.weather : joinedRoom.settings?.weather || 'clear';
        joinedRoom.settings = { time, weather };
        broadcast(joinedRoom, { type: 'worldSettings', settings: joinedRoom.settings });
        return;
      }
      if (action === 'kick') {
        const targetId = String(message.playerId || '');
        const target = joinedRoom.players.get(targetId);
        if (!target || target.id === player.id) {
          send(socket, { type: 'error', message: 'Oyuncu bulunamadı.' });
          return;
        }
        target.kicked = true;
        (joinedRoom.kickedTokens ||= new Set()).add(target.token);
        send(target.socket, { type: 'kicked', reason: 'Oda sahibi tarafından çıkarıldın.' });
        target.socket.close(4003, 'Removed by room owner');
        send(socket, { type: 'adminResult', action: 'kick', playerId: targetId });
        return;
      }
      send(socket, { type: 'error', message: 'Bilinmeyen yönetim işlemi.' });
      return;
    }

    if (message.type === 'move') {
      const now = Date.now();
      if (now - player.lastMoveAt < 35) return;
      const elapsed = Math.min(1, (now - player.lastMoveAt) / 1000);
      player.lastMoveAt = now;
      const nextX = Number(message.x);
      const nextZ = Number(message.z);
      const nextRotation = Number(message.rotation);
      if (![nextX, nextZ, nextRotation].every(Number.isFinite)) return;

      const x = clamp(nextX, -204, 168);
      const z = clamp(nextZ, -204, 204);
      const distance = Math.hypot(x - player.x, z - player.z);
      // Basic server-side movement sanity check; the client still handles local collision and feel.
      // Cars reach 26 m/s, so the limit scales with the time since the last accepted move.
      if (!player.acceptNextMove && distance > elapsed * 32 + 1.5) return;
      player.acceptNextMove = false;

      player.x = x;
      player.z = z;
      player.rotation = clamp(nextRotation, -Math.PI * 4, Math.PI * 4);
      broadcast(joinedRoom, { type: 'playerMoved', player: publicPlayer(player) }, player.id);
      return;
    }

    if (message.type === 'chat') {
      const text = String(message.text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
      const now = Date.now();
      if (!text || now - (player.lastChatAt || 0) < 800) return;
      player.lastChatAt = now;
      broadcast(joinedRoom, { type: 'chat', name: player.name, text });
      return;
    }

    if (message.type === 'ping') {
      send(socket, { type: 'pong', at: Date.now() });
    }
  });

  socket.on('close', () => {
    if (!joinedRoom || !player) return;
    joinedRoom.players.delete(player.id);
    const { code } = joinedRoom;
    const wasOwner = joinedRoom.ownerId === player.id;
    const { token, x, y, z, rotation, character, spawn } = player;
    if (!player.kicked) {
      if (wasOwner) joinedRoom.ownerId = null; // allow the owner to reclaim the room during the resume window
      const timer = setTimeout(() => {
        sessions.delete(token);
        const liveRoom = rooms.get(code);
        if (!liveRoom) return;
        if (liveRoom.ownerId === null && liveRoom.players.size > 0) {
          const successor = liveRoom.players.values().next().value;
          liveRoom.ownerId = successor.id;
          successor.isOwner = true;
          broadcast(liveRoom, { type: 'ownerChanged', playerId: successor.id });
        }
        if (liveRoom.players.size === 0) rooms.delete(code);
      }, RESUME_MS);
      timer.unref();
      sessions.set(token, { code, timer, state: { x, y, z, rotation, character, spawn, isOwner: wasOwner } });
    } else if (rooms.get(code)?.players.size <= 1) {
      // Room owner may still be connected; only remove the kicked player's resume ticket.
      sessions.delete(token);
    }
    broadcast(joinedRoom, { type: 'playerLeft', playerId: player.id, name: player.name });

    if (joinedRoom.ownerId === player.id) {
      const nextOwner = joinedRoom.players.values().next().value;
      joinedRoom.ownerId = nextOwner ? nextOwner.id : null;
      if (nextOwner) {
        nextOwner.isOwner = true;
        broadcast(joinedRoom, { type: 'ownerChanged', playerId: nextOwner.id });
      }
    }

    joinedRoom = null;
    player = null;
  });
});

const heartbeat = setInterval(() => {
  for (const socket of webSocketServer.clients) {
    if (socket.isAlive === false) {
      socket.terminate();
      continue;
    }
    socket.isAlive = false;
    socket.ping();
  }
}, 30000);

webSocketServer.on('connection', (socket) => {
  socket.isAlive = true;
  socket.on('pong', () => { socket.isAlive = true; });
});

httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`CITYLIFE RP multiplayer server listening on 0.0.0.0:${PORT}`);
});

function shutdown() {
  clearInterval(heartbeat);
  for (const socket of webSocketServer.clients) socket.close(1001, 'Server shutting down');
  httpServer.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 8000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
