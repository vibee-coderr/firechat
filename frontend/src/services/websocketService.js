/**
 * Native WebSocket service for real-time chat.
 *
 * Connects to FastAPI `WS /ws/chat`. Authentication happens immediately
 * after connection with an initial `{"type":"auth","token":...}` event.
 * Tokens are NEVER put in the query string and never logged. Supports
 * reconnection with exponential backoff + re-authentication.
 *
 * Events emitted to listeners:
 *   - server events by `type`: 'message', 'typing', 'presence',
 *     'auth_success', 'error', ...
 *   - '*' for every server event
 *   - '_open' / '_close' for socket lifecycle
 */

export const WS_URL =
  import.meta.env.VITE_WS_URL || 'ws://localhost:8000/ws/chat';

class WebSocketService {
  constructor() {
    this.socket = null;
    this.listeners = new Map(); // type -> Set<fn>
    this.tokenProvider = null;
    this.shouldReconnect = false;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 8;
    this.baseReconnectDelay = 500; // ms
    this.reconnectTimer = null;
  }

  /** Subscribe to an event type. Returns an unsubscribe function. */
  on(type, handler) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(handler);
    return () => this.off(type, handler);
  }

  off(type, handler) {
    const set = this.listeners.get(type);
    if (!set) return;
    set.delete(handler);
    if (set.size === 0) this.listeners.delete(type);
  }

  emit(type, payload) {
    const set = this.listeners.get(type);
    if (set) {
      for (const handler of [...set]) {
        try {
          handler(payload);
        } catch (err) {
          // A listener error must not break event dispatch.
          console.error('[FireChat] WebSocket listener error', err);
        }
      }
    }
  }

  /** Connect and authenticate. `tokenProvider` returns a Firebase ID token. */
  connect(tokenProvider) {
    if (tokenProvider) this.tokenProvider = tokenProvider;
    this.shouldReconnect = true;
    this.openSocket();
  }

  openSocket() {
    if (
      this.socket &&
      (this.socket.readyState === WebSocket.OPEN ||
        this.socket.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    let socket;
    try {
      socket = new WebSocket(WS_URL); // no token in query string
    } catch (err) {
      this.emit('error', {
        type: 'error',
        code: 'WS_CONNECT_FAILED',
        message: err?.message || 'Could not open WebSocket.',
      });
      this.scheduleReconnect();
      return;
    }

    this.socket = socket;

    socket.onopen = () => {
      this.reconnectAttempts = 0;
      this.emit('_open');
      this.authenticate();
    };

    socket.onmessage = (event) => {
      let data;
      try {
        data = JSON.parse(event.data);
      } catch {
        this.emit('error', {
          type: 'error',
          code: 'BAD_MESSAGE',
          message: 'Received a non-JSON WebSocket message.',
        });
        return;
      }
      const type = (data && data.type) || 'message';
      this.emit(type, data);
      this.emit('*', data);
    };

    socket.onerror = () => {
      // The close handler follows; surface a lightweight error.
      this.emit('error', {
        type: 'error',
        code: 'WS_ERROR',
        message: 'WebSocket error.',
      });
    };

    socket.onclose = () => {
      this.socket = null;
      this.emit('_close');
      if (this.shouldReconnect) this.scheduleReconnect();
    };
  }

  /** Send the initial auth event with a fresh Firebase ID token. */
  async authenticate() {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    let token = null;
    try {
      token = this.tokenProvider ? await this.tokenProvider() : null;
    } catch {
      token = null;
    }
    if (!token) {
      this.emit('error', {
        type: 'error',
        code: 'NO_TOKEN',
        message: 'No Firebase ID token available for WebSocket auth.',
      });
      return;
    }
    // Never log `token`.
    this.socket.send(JSON.stringify({ type: 'auth', token }));
  }

  send(event) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(event));
      return true;
    }
    return false;
  }

  sendMessage(chatId, text) {
    return this.send({ type: 'message', chatId, text });
  }

  sendTyping(chatId, isTyping) {
    return this.send({ type: 'typing', chatId, isTyping });
  }

  scheduleReconnect() {
    if (this.reconnectTimer) return;
    if (!this.shouldReconnect) return;
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.emit('error', {
        type: 'error',
        code: 'RECONNECT_FAILED',
        message: 'Could not reconnect to the chat server.',
      });
      return;
    }
    const attempt = this.reconnectAttempts;
    const delay = Math.min(this.baseReconnectDelay * 2 ** attempt, 10000);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.reconnectAttempts += 1;
      this.openSocket();
    }, delay);
  }

  disconnect() {
    this.shouldReconnect = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.socket) {
      try {
        this.socket.close();
      } catch {
        /* ignore */
      }
      this.socket = null;
    }
  }

  get connected() {
    return !!this.socket && this.socket.readyState === WebSocket.OPEN;
  }
}

export const websocketService = new WebSocketService();
export default websocketService;
