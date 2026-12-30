const configuredUrl = import.meta.env.VITE_GAME_SERVER_URL;

export function getMultiplayerUrl() {
  if (configuredUrl) return configuredUrl;
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    return 'ws://localhost:10000/ws';
  }
  return '';
}

function openSocket({ action, name, code, adminKey, resume, onMessage }) {
  return new Promise((resolve, reject) => {
    const url = getMultiplayerUrl();
    if (!url) {
      reject(new Error('Multiplayer sunucusu henüz Vercel projesine bağlanmadı. Önce Render adresini VITE_GAME_SERVER_URL olarak eklemeliyiz.'));
      return;
    }

    let settled = false;
    let opened = false;
    const socket = new WebSocket(url);
    const timeout = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        socket.close();
        reject(new Error('Sunucu yanıt vermedi. Render servisi başlıyor olabilir; birkaç saniye sonra tekrar dene.'));
      }
    }, 60000);

    socket.addEventListener('open', () => {
      opened = true;
      const payload = action === 'createRoom'
        ? { type: 'createRoom', name, adminKey, resume }
        : { type: 'joinRoom', name, code, resume };
      socket.send(JSON.stringify(payload));
    });

    socket.addEventListener('message', (event) => {
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      onMessage?.(message);
      if (message.type === 'welcome' && !settled) {
        settled = true;
        window.clearTimeout(timeout);
        resolve(socket);
      } else if (message.type === 'error' && !settled) {
        settled = true;
        window.clearTimeout(timeout);
        socket.close();
        reject(new Error(message.message || 'Odaya bağlanılamadı.'));
      }
    });

    socket.addEventListener('error', () => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timeout);
        reject(new Error(`Multiplayer sunucusuna bağlanılamadı${opened ? '.' : '. Render adresini ve servisin durumunu kontrol et.'}`));
      }
    });

    socket.addEventListener('close', (event) => {
      window.clearTimeout(timeout);
      if (!settled) {
        settled = true;
        reject(new Error('Sunucu bağlantısı kurulmadan kapandı. Render loglarını kontrol et.'));
      } else if (event.code === 4003) {
        onMessage?.({ type: 'kicked', reason: event.reason || 'Oda sahibi tarafından çıkarıldın.' });
      } else {
        onMessage?.({ type: 'disconnected', code: event.code, reason: event.reason || '' });
      }
    });
  });
}

export function sendSocketMessage(socket, payload) {
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
    return true;
  }
  return false;
}

const MAX_RETRIES = 6;

// Returns a socket-like handle that survives drops with exponential backoff.
export async function connectToRoom(options) {
  let socket = null;
  let session = null;
  let profile = null;
  let attempts = 0;
  let closed = false;
  let resumed = false;
  const onMessage = (message) => {
    if (message.type === 'welcome') {
      session = { code: message.roomCode, resume: message.resumeToken };
      attempts = 0;
      resumed = message.resumed;
    }
    if (message.type === 'kicked') {
      closed = true;
      return options.onMessage?.(message);
    }
    if (message.type !== 'disconnected') return options.onMessage?.(message);
    if (!closed) retry();
  };
  const retry = () => {
    if (closed) return;
    if (attempts >= MAX_RETRIES) return options.onMessage?.({ type: 'disconnected' });
    const delay = Math.min(15000, 1000 * 2 ** attempts);
    attempts += 1;
    options.onMessage?.({ type: 'reconnecting', attempt: attempts });
    window.setTimeout(async () => {
      if (closed) return;
      try {
        const next = await openSocket({ ...options, ...session, action: 'joinRoom', onMessage });
        if (closed) return next.close();
        socket = next;
        if (profile && !resumed) socket.send(profile);
      } catch {
        if (!closed) retry();
      }
    }, delay);
  };
  socket = await openSocket({ ...options, onMessage });
  return {
    get readyState() { return socket.readyState; },
    send(data) {
      if (data.includes('"type":"profile"')) profile = data;
      socket.send(data);
    },
    close() { closed = true; socket?.close(); },
  };
}
