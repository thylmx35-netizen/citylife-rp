const configuredUrl = String(import.meta.env.VITE_GAME_SERVER_URL || '').trim();

export function getMultiplayerUrl() {
  if (configuredUrl) return configuredUrl;
  if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    return 'ws://localhost:10000/ws';
  }
  return '';
}

export async function getServerHealth() {
  const raw = getMultiplayerUrl();
  if (!raw) {
    return { ok: false, error: 'VITE_GAME_SERVER_URL tanımlı değil. Vercel Production Config ayarını kontrol et.' };
  }
  let healthUrl;
  try {
    healthUrl = new URL(raw);
    healthUrl.protocol = healthUrl.protocol === 'wss:' ? 'https:' : healthUrl.protocol === 'ws:' ? 'http:' : healthUrl.protocol;
    healthUrl.pathname = '/health';
    healthUrl.search = '';
    healthUrl.hash = '';
    if (!['https:', 'http:'].includes(healthUrl.protocol)) throw new Error('Desteklenmeyen sunucu adresi.');
  } catch (error) {
    return { ok: false, error: `Sunucu adresi geçersiz: ${error.message}` };
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(healthUrl.toString(), { cache: 'no-store', signal: controller.signal, mode: 'cors' });
    const data = await response.json().catch(() => null);
    if (!response.ok || data?.status !== 'online') {
      return { ok: false, httpStatus: response.status, data, error: data?.error || `Sunucu sağlık kontrolü HTTP ${response.status} döndürdü.` };
    }
    return { ok: true, data };
  } catch (error) {
    const timedOut = error?.name === 'AbortError';
    return { ok: false, error: timedOut ? 'Sunucu sağlık kontrolü zaman aşımına uğradı.' : 'Sunucu sağlık adresine ulaşılamadı. Render servisini ve internet bağlantısını kontrol et.' };
  } finally {
    window.clearTimeout(timeout);
  }
}

function makeError(message, code = 'CONNECTION_FAILED', permanent = false) {
  const error = new Error(message);
  error.code = code;
  error.permanent = permanent;
  return error;
}

function openSocket({ action, name, code, adminKey, resume, onMessage }) {
  return new Promise((resolve, reject) => {
    const url = getMultiplayerUrl();
    if (!url) {
      reject(makeError('Multiplayer adresi bulunamadı. Vercel Production ortamında VITE_GAME_SERVER_URL değişkeninin Config türünde tanımlı olduğunu ve yeni deployment aldığını kontrol et.', 'MULTIPLAYER_URL_MISSING', true));
      return;
    }

    let parsed;
    try {
      parsed = new URL(url);
      if (!['ws:', 'wss:'].includes(parsed.protocol)) throw new Error('WebSocket URL ws:// veya wss:// ile başlamalı.');
    } catch (error) {
      reject(makeError(`Multiplayer adresi geçersiz: ${error.message}`, 'MULTIPLAYER_URL_INVALID', true));
      return;
    }

    let settled = false;
    let welcomed = false;
    let intentionalClose = false;
    const timeoutMs = 25000;
    const socket = new WebSocket(parsed.toString());
    const timeout = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      intentionalClose = true;
      socket.close(4000, 'Connection timeout');
      reject(makeError('Render sunucusu 25 saniye içinde yanıt vermedi. Render > Logs bölümünü, servis durumunu ve WebSocket adresini kontrol et.', 'CONNECTION_TIMEOUT'));
    }, timeoutMs);

    const finishFailure = (error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      reject(error);
    };

    socket.addEventListener('open', () => {
      const payload = action === 'createRoom'
        ? { type: 'createRoom', name, adminKey, resume }
        : { type: 'joinRoom', name, code, resume };
      try {
        socket.send(JSON.stringify(payload));
      } catch {
        finishFailure(makeError('Sunucu bağlantısı açıldı fakat ilk mesaj gönderilemedi.', 'INITIAL_SEND_FAILED'));
      }
    });

    socket.addEventListener('message', (event) => {
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }

      if (message?.type === 'welcome') welcomed = true;
      onMessage?.(message);

      if (message?.type === 'welcome' && !settled) {
        settled = true;
        window.clearTimeout(timeout);
        resolve(socket);
        return;
      }

      if (message?.type === 'error' && !settled) {
        intentionalClose = true;
        const error = makeError(
          message.message || 'Sunucu isteği reddetti.',
          message.code || 'SERVER_REJECTED',
          Boolean(message.permanent),
        );
        finishFailure(error);
        socket.close(4001, 'Request rejected');
      }
    });

    socket.addEventListener('error', () => {
      // Browsers intentionally hide the HTTP response body for failed WS handshakes.
      // The close event below adds the most useful configuration hint we can provide.
      if (!settled) {
        finishFailure(makeError(
          'WebSocket bağlantısı kurulamadı. Render servisinin Live olduğunu, ALLOWED_ORIGINS içine https://citylife-rp.vercel.app adresinin eklendiğini ve Vercel URL değişkeninin doğru olduğunu kontrol et.',
          'WEBSOCKET_HANDSHAKE_FAILED',
        ));
      }
    });

    socket.addEventListener('close', (event) => {
      window.clearTimeout(timeout);
      if (!welcomed) {
        if (!settled) {
          finishFailure(makeError(
            `Sunucu oda yanıtı vermeden bağlantıyı kapattı (kod ${event.code || 'bilinmiyor'}). Render Logs bölümünü kontrol et.`,
            'CLOSED_BEFORE_WELCOME',
          ));
        }
        // Never start auto-reconnect after an initial create/join request was rejected.
        return;
      }
      if (!intentionalClose) onMessage?.({ type: 'disconnected', code: event.code, reason: event.reason || '' });
    });
  });
}

const MAX_RETRIES = 6;
const PERMANENT_RECONNECT_ERRORS = new Set([
  'ROOM_NOT_FOUND',
  'ROOM_FULL',
  'SESSION_EXPIRED',
  'ROOM_KICKED',
  'ROOM_CLOSED',
  'ORIGIN_NOT_ALLOWED',
  'ADMIN_KEY_INVALID',
  'ADMIN_KEY_MISSING',
]);

/**
 * A stable socket-like handle. It survives temporary network drops and exposes
 * readyState/send/close so the game scene can use it like a normal WebSocket.
 */
export async function connectToRoom(options) {
  let activeSocket = null;
  let session = null;
  let lastProfile = null;
  let attempts = 0;
  let closed = false;
  let reconnectTimer = null;
  let reconnecting = false;
  let lastWelcomeResumed = false;

  const emit = (message) => options.onMessage?.(message);

  const openInitial = await openSocket({ ...options, onMessage: handleIncoming });
  activeSocket = openInitial;

  function handleIncoming(message) {
    if (message.type === 'welcome') {
      session = { code: message.roomCode, resume: message.resumeToken };
      attempts = 0;
      reconnecting = false;
      lastWelcomeResumed = message.resumed === true;
      emit(message);
      return;
    }
    if (message.type === 'kicked') {
      closed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      emit(message);
      return;
    }
    if (message.type === 'disconnected') {
      scheduleReconnect();
      return;
    }
    emit(message);
  }

  function scheduleReconnect() {
    if (closed || reconnectTimer) return;
    if (attempts >= MAX_RETRIES) {
      emit({ type: 'disconnected', exhausted: true, message: 'Yeniden bağlanma denemeleri tükendi.' });
      return;
    }
    const delay = Math.min(15000, 800 * (2 ** attempts));
    attempts += 1;
    reconnecting = true;
    emit({ type: 'reconnecting', attempt: attempts, maxAttempts: MAX_RETRIES, delay });
    reconnectTimer = window.setTimeout(async () => {
      reconnectTimer = null;
      if (closed || !session?.code || !session?.resume) return;
      try {
        const next = await openSocket({
          ...options,
          action: 'joinRoom',
          code: session.code,
          resume: session.resume,
          onMessage: handleIncoming,
        });
        if (closed) {
          next.close(1000, 'Client left');
          return;
        }
        activeSocket = next;
        if (!lastWelcomeResumed && lastProfile && activeSocket.readyState === WebSocket.OPEN) activeSocket.send(lastProfile);
      } catch (error) {
        if (closed) return;
        if (error.permanent || PERMANENT_RECONNECT_ERRORS.has(error.code)) {
          reconnecting = false;
          emit({ type: 'error', code: error.code, message: error.message });
          emit({ type: 'disconnected', permanent: true });
          return;
        }
        scheduleReconnect();
      }
    }, delay);
  }

  return {
    get readyState() {
      return activeSocket?.readyState ?? WebSocket.CLOSED;
    },
    send(data) {
      if (typeof data === 'string' && data.includes('"type":"profile"')) lastProfile = data;
      if (activeSocket?.readyState !== WebSocket.OPEN) return false;
      try {
        activeSocket.send(data);
        return true;
      } catch {
        return false;
      }
    },
    close(code = 1000, reason = 'Client left') {
      closed = true;
      reconnecting = false;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
      activeSocket?.close(code, reason);
    },
    get isReconnecting() { return reconnecting; },
    get sessionCode() { return session?.code || null; },
  };
}

export function sendSocketMessage(socket, payload) {
  if (!socket || typeof socket.send !== 'function') return false;
  try {
    return socket.send(JSON.stringify(payload)) !== false;
  } catch {
    return false;
  }
}
