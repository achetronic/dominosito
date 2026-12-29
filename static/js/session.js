import { DominoHostEngine } from './engine.js';
import { PeerJSTransport } from './transport-peerjs.js';
import { playerToken } from './profile.js';
import { t } from './i18n.js';

export class GameSession {
  constructor({ onState, onConn, onToast }) {
    this.onState = onState;
    this.onConn = onConn;
    this.onToast = onToast;
    this.engine = new DominoHostEngine();
    this.transport = null;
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
    try { this.transport?.destroy?.(); } catch (_) {}
    this.transport = null;
    this.peerToPlayerIdx.clear();
  }

  connect(roomId, profile) {
    this.resetTransport();
    this.profile = profile;
    if (this.role === 'host') this.prepareHostRoom(profile);
    else this.inRoom = false;
    const id = String(roomId || '').trim() || 'mesa-1';
    this.transport = new PeerJSTransport({
      role: this.role,
      roomId: id,
      onMessage: (peerId, msg) => this.handleMessage(peerId, msg),
      onPeerOpen: () => this.handlePeerOpen(),
      onStatus: (key, kind) => this.setConn(key, kind || 'ok'),
      onError: (msg) => {
        this.setConn('conn.offline', 'err', null, {}, msg);
        this.onToast?.(msg);
      },
    });
    this.transport.connect();
  }

  handlePeerOpen() {
    if (this.role === 'peer') {
      this.transport.sendToHost({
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
          if (pIdx === idx) this.transport?.sendToPeer(peerId, snap);
        }
      }
    });
  }

  handleMessage(peerId, msg) {
    if (!msg || typeof msg !== 'object') return;
    if (this.role === 'host') {
      if (msg.type === 'hello') {
        const idx = this.engine.addOrReconnectPlayer(msg.token || peerId, msg.name, msg.avatar);
        if (idx >= 0) {
          this.peerToPlayerIdx.set(peerId, idx);
          this.setConn('conn.connected', 'ok');
        }
        this.broadcastHostState();
      } else if (msg.type === 'intent') {
        const idx = this.peerToPlayerIdx.get(peerId) ?? this.engine.tokenToIndex.get(msg.token);
        if (idx !== undefined && this.engine.applyIntent(idx, msg.intent)) this.broadcastHostState();
      }
    } else if (msg.type === 'state') {
      if (!this.inRoom) this.setConn('conn.connected', 'ok');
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
