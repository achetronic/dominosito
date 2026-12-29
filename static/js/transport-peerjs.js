import { t } from './i18n.js';

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun4.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

const RTC_CONFIG = { iceServers: ICE_SERVERS };

// Namespace fijo para aislar los IDs de Dominosito en el broker público.
const PEER_PREFIX = 'dominosito-7f3c9a52-4e1b-4d8a-9c6e-2b5a8f01d3c7';

const FALLBACK_CODES = new Set(['negotiation-failed', 'network', 'server-error', 'socket-error', 'socket-closed']);

function sanitizeRoomId(raw) {
  return String(raw || 'mesa-1').trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-') || 'mesa-1';
}

export class PeerJSTransport {
  constructor({ role, roomId, onMessage, onPeerOpen, onStatus, onError, onNegotiationFailed }) {
    this.role = role;
    this.roomId = sanitizeRoomId(roomId);
    this.onMessage = onMessage;
    this.onPeerOpen = onPeerOpen;
    this.onStatus = onStatus;
    this.onError = onError;
    this.onNegotiationFailed = onNegotiationFailed;
    this.peer = null;
    this.hostConn = null;
    this.peerConns = new Map();
  }

  destroy() {
    try { this.hostConn?.close(); } catch (_) {}
    for (const c of this.peerConns.values()) { try { c.close(); } catch (_) {} }
    this.peerConns.clear();
    try { this.peer?.destroy(); } catch (_) {}
    this.peer = null;
  }

  reportError(err) {
    const code = err?.type || 'error';
    if (code === 'negotiation-failed') {
      if (this.onNegotiationFailed) this.onNegotiationFailed(code);
      else this.onError?.(t('conn.negotiationFailed'));
      return;
    }
    this.onError?.(t('conn.error', { msg: err?.message || err }));
  }

  connect() {
    const PeerCtor = window.Peer;
    if (!PeerCtor) {
      this.onError?.(t('conn.peerMissing'));
      return;
    }
    const hostPeerId = `${PEER_PREFIX}-host-${this.roomId}`;
    const myId = this.role === 'host' ? hostPeerId : undefined;
    this.onStatus?.(this.role === 'host' ? 'conn.creatingRoom' : 'conn.connecting', 'work');

    this.peer = new PeerCtor(myId, { debug: 0, config: RTC_CONFIG });

    this.peer.on('open', (id) => {
      if (this.role === 'host') {
        this.onStatus?.('conn.roomReady', 'ok');
        return;
      }
      const conn = this.peer.connect(hostPeerId, { reliable: true });
      this.hostConn = conn;
      conn.on('open', () => {
        this.onStatus?.('conn.connected', 'ok');
        this.onPeerOpen?.('host');
      });
      conn.on('data', (data) => this.onMessage?.('host', data));
      conn.on('close', () => this.onError?.(t('conn.closedByHost')));
      conn.on('error', (err) => this.reportError(err));
    });

    this.peer.on('connection', (conn) => {
      this.peerConns.set(conn.peer, conn);
      conn.on('open', () => {
        this.onStatus?.('conn.playerJoined', 'ok');
        this.onPeerOpen?.(conn.peer);
      });
      conn.on('data', (data) => this.onMessage?.(conn.peer, data));
      conn.on('close', () => this.peerConns.delete(conn.peer));
      conn.on('error', (err) => this.reportError(err));
    });

    this.peer.on('error', (err) => {
      const code = err?.type || 'error';
      if (this.role === 'peer' && this.onNegotiationFailed && FALLBACK_CODES.has(code)) {
        this.onNegotiationFailed(code);
      } else if (code === 'unavailable-id') {
        this.onError?.(t('conn.roomExists', { room: this.roomId }));
      } else if (code === 'peer-unavailable') {
        this.onError?.(t('conn.roomNotFound', { room: this.roomId }));
      } else if (code === 'negotiation-failed') {
        this.onError?.(t('conn.negotiationFailed'));
      } else {
        this.onError?.(t('conn.signalError', { code, msg: err?.message || t('conn.signalFallback') }));
      }
    });
  }

  sendToHost(payload) { if (this.hostConn?.open) this.hostConn.send(payload); }
  sendToPeer(peerId, payload) { const c = this.peerConns.get(peerId); if (c?.open) c.send(payload); }
}
