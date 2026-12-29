import { DominoHostEngine } from './engine.js';
import { PeerJSTransport } from './transport-peerjs.js';
import { MqttTransport } from './transport-mqtt.js';
import { playerToken } from './profile.js';
import { t } from './i18n.js';

const PEER_FALLBACK_TIMEOUT_MS = 9000;

export class GameSession {
  constructor({ onState, onConn, onToast }) {
    this.onState = onState;
    this.onConn = onConn;
    this.onToast = onToast;
    this.engine = new DominoHostEngine();
    this.transport = null;
    this.relay = null;
    this.peerRoute = new Map();
    this.fallbackTimer = null;
    this.usingRelay = false;
    this.roomId = 'mesa-1';
    this.role = 'host';
    this.inRoom = false;
    this.profile = { name: '', avatar: '' };
    this.peerToPlayerIdx = new Map();
    this.hostTurnTimeout = null;
    this.conn = { key: 'conn.offline', kind: 'idle', detailKey: null, vars: {}, detailText: null };
  }

  setConn(key, kind = 'idle', detailKey = null, vars = {}, detailText = null) {
    this.conn = { key, kind, detailKey, vars, detailText };
    this.onConn?.(this.conn);
  }

  setRole(role) {
    this.role = role;
    this.resetTransport();
    this.inRoom = false;
    this.setConn('conn.offline', 'idle');
  }

  resetTransport() {
    clearTimeout(this.fallbackTimer);
    this.fallbackTimer = null;
    try { this.transport?.destroy?.(); } catch (_) {}
    try { this.relay?.destroy?.(); } catch (_) {}
    this.transport = null;
    this.relay = null;
    this.peerRoute.clear();
    this.peerToPlayerIdx.clear();
    this.usingRelay = false;
  }

  connect(roomId, profile) {
    this.resetTransport();
    this.profile = profile;
    this.roomId = String(roomId || '').trim() || 'mesa-1';
    // ?relay=1 skips WebRTC and uses the relay directly, for testing.
    const forceRelay = new URLSearchParams(location.search).get('relay') === '1';

    if (this.role === 'host') {
      this.prepareHostRoom(profile);
      if (forceRelay) {
        this.relay = this.createRelay();
        this.relay.connect();
        this.setConn('conn.roomReady', 'ok');
      } else {
        this.startHostPeerJs();
        this.relay = this.createRelay();
        this.relay.connect();
      }
    } else {
      this.inRoom = false;
      if (forceRelay) this.fallbackToRelay();
      else this.startGuestPeerJs();
    }
  }

  createRelay() {
    let relay;
    const active = () => this.relay === relay || this.transport === relay;
    relay = new MqttTransport({
      role: this.role,
      roomId: this.roomId,
      onMessage: (peerId, msg) => { if (active()) this.handleMessage(peerId, msg, relay); },
      onPeerOpen: () => { if (active()) this.handlePeerOpen(); },
      onStatus: (key, kind) => {
        if (this.role === 'peer' && this.transport === relay) this.setConn(key, kind || 'ok');
      },
      onError: (msg) => {
        if (this.role !== 'peer' || this.transport !== relay) return;
        this.setConn('conn.offline', 'err', null, {}, msg);
        this.onToast?.(msg);
      },
    });
    return relay;
  }

  createPeerTransport(role, onFallback) {
    let transport;
    transport = new PeerJSTransport({
      role,
      roomId: this.roomId,
      onMessage: (peerId, msg) => { if (this.transport === transport) this.handleMessage(peerId, msg, transport); },
      onPeerOpen: () => { if (this.transport === transport) this.handlePeerOpen(); },
      onStatus: (key, kind) => { if (this.transport === transport) this.setConn(key, kind || 'ok'); },
      onError: (msg) => {
        if (this.transport !== transport) return;
        this.setConn('conn.offline', 'err', null, {}, msg);
        this.onToast?.(msg);
      },
      onNegotiationFailed: onFallback,
    });
    return transport;
  }

  startHostPeerJs() {
    // Failed inbound connections are expected when a guest falls back to the relay.
    this.transport = this.createPeerTransport('host', () => {});
    this.transport.connect();
  }

  startGuestPeerJs() {
    const transport = this.createPeerTransport('peer', () => {
      if (this.transport === transport) this.fallbackToRelay();
    });
    this.transport = transport;
    transport.connect();
    this.fallbackTimer = setTimeout(() => {
      if (this.transport === transport && !this.inRoom) this.fallbackToRelay();
    }, PEER_FALLBACK_TIMEOUT_MS);
  }

  fallbackToRelay() {
    if (this.role !== 'peer' || this.usingRelay) return;
    this.usingRelay = true;
    clearTimeout(this.fallbackTimer);
    this.fallbackTimer = null;
    try { this.transport?.destroy?.(); } catch (_) {}
    this.setConn('conn.connecting', 'work');
    const relay = this.createRelay();
    this.transport = relay;
    relay.connect();
  }

  handlePeerOpen() {
    if (this.role === 'peer') {
      this.transport?.sendToHost({
        type: 'hello',
        token: playerToken,
        name: this.profile.name,
        avatar: this.profile.avatar,
      });
    } else {
      this.broadcastHostState();
    }
  }

  prepareHostRoom(profile) {
    this.inRoom = true;
    const e = this.engine;
    e.started = false;
    e.lobbyOpen = false;
    e.board = [];
    e.branches = [];
    e.players = [];
    e.tokenToIndex.clear();
    e.resetMatch();
    e.addOrReconnectPlayer(playerToken, profile.name, profile.avatar);
    this.broadcastHostState();
  }

  updateProfile(profile) {
    this.profile = profile;
    const intent = { type: 'profile', name: profile.name, avatar: profile.avatar };
    if (this.role === 'host') {
      if (this.engine.applyIntent(0, intent)) this.broadcastHostState();
    } else if (this.inRoom && this.transport) {
      this.transport.sendToHost({ type: 'intent', token: playerToken, intent });
    }
  }

  sendIntent(intent) {
    if (this.role === 'host') {
      const ok = this.engine.applyIntent(0, intent);
      if (ok) this.broadcastHostState();
      else if (intent.type === 'play') this.onToast?.(t('toast.cannotPlace'));
      return ok;
    }
    this.transport?.sendToHost({ type: 'intent', token: playerToken, intent });
    return true;
  }

  startGame({ drawMode, teamMode, targetScore, turnTime }) {
    if (this.role !== 'host') return 'conn.offline';
    if (this.engine.players.length < 2) return 'conn.needPlayers';
    if (teamMode && this.engine.players.length !== 4) return 'conn.needTeams';
    this.engine.openLobby(drawMode, teamMode, targetScore, turnTime);
    this.broadcastHostState();
    return null;
  }

  canStart({ teamMode }) {
    const need = teamMode ? 4 : 2;
    return this.role === 'host'
      && this.inRoom
      && this.engine.players.length >= need
      && !this.engine.started
      && !this.engine.lastRound;
  }

  broadcastHostState() {
    this.engine.players.forEach((_, idx) => {
      const snap = this.engine.snapshotFor(idx);
      if (idx === 0) this.onState?.(snap);
      else {
        for (const [peerId, pIdx] of this.peerToPlayerIdx.entries()) {
          if (pIdx !== idx) continue;
          const route = this.peerRoute.get(peerId) || this.transport;
          route?.sendToPeer(peerId, snap);
        }
      }
    });
  }

  handleMessage(peerId, msg, route = null) {
    if (!msg || typeof msg !== 'object') return;
    if (this.role === 'host') {
      if (msg.type === 'hello') {
        const idx = this.engine.addOrReconnectPlayer(msg.token || peerId, msg.name, msg.avatar);
        if (idx >= 0) {
          this.peerToPlayerIdx.set(peerId, idx);
          if (route) this.peerRoute.set(peerId, route);
          this.setConn('conn.connected', 'ok');
        }
        this.broadcastHostState();
      } else if (msg.type === 'intent') {
        const idx = this.peerToPlayerIdx.get(peerId) ?? this.engine.tokenToIndex.get(msg.token);
        if (idx !== undefined && this.engine.applyIntent(idx, msg.intent)) this.broadcastHostState();
      }
    } else if (msg.type === 'state') {
      if (!this.inRoom) {
        clearTimeout(this.fallbackTimer);
        this.fallbackTimer = null;
        this.setConn(this.usingRelay ? 'conn.relayed' : 'conn.connected', 'ok');
      }
      this.inRoom = true;
      this.onState?.(msg);
    }
  }

  scheduleHostTurnTimer(state) {
    if (this.hostTurnTimeout) {
      clearTimeout(this.hostTurnTimeout);
      this.hostTurnTimeout = null;
    }
    if (this.role !== 'host' || !state.started || !state.turnTime || !state.turnEndsAt) return;
    const delay = Math.max(0, state.turnEndsAt - Date.now()) + 80;
    this.hostTurnTimeout = setTimeout(() => {
      this.hostTurnTimeout = null;
      if (this.role !== 'host' || !this.engine.started) return;
      if (this.engine.applyIntent(this.engine.turn, { type: 'timeout' })) this.broadcastHostState();
    }, delay);
  }

  destroy() {
    if (this.hostTurnTimeout) clearTimeout(this.hostTurnTimeout);
    this.hostTurnTimeout = null;
    this.resetTransport();
  }
}
