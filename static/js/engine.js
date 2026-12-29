import {
  HALF_DIST,
  dirVec,
  faceAtDir,
  halfSpan,
  perpendicularDirs,
  validatePlacement,
} from './geometry.js';

export {
  computeValidSlots,
  endAnchor,
  faceAtDir,
  halfSpan,
  normRot,
  tileBox,
  boxesOverlap,
  validatePlacement,
} from './geometry.js';

export function makeDeck() {
  const deck = [];
  for (let i = 0; i <= 6; i++) {
    for (let j = i; j <= 6; j++) deck.push([i, j]);
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function handSum(hand = []) {
  return hand.reduce((acc, t) => acc + t[0] + t[1], 0);
}

export class DominoHostEngine {
  constructor() {
    this.players = [];
    this.tokenToIndex = new Map();
    this.started = false;
    this.lobbyOpen = false;
    this.drawMode = true;
    this.teamMode = false;
    this.targetScore = 100;
    this.round = 1;
    this.teamScores = [0, 0];
    this.lastRound = null;
    this.matchWinner = '';
    this.boneyard = [];
    this.board = [];
    this.branches = [];
    this.nextBranchId = 1;
    this.left = this.makeAnchor(-1, -1, 'L', 'left');
    this.right = this.makeAnchor(-1, -1, 'R', 'right');
    this.turn = 0;
    this.passed = 0;
    this.turnTime = 0;
    this.turnEndsAt = 0;
    this.roundHistory = [];
    this.winner = '';
    this.locked = false;
    this.drawResult = false;
  }

  addOrReconnectPlayer(token, name, avatar = '') {
    if (this.tokenToIndex.has(token)) {
      const idx = this.tokenToIndex.get(token);
      if (name) this.players[idx].name = name;
      if (avatar) this.players[idx].avatar = avatar;
      return idx;
    }
    if (this.players.length >= 4 || this.started) return -1;
    const idx = this.players.length;
    this.players.push({ token, name: name || `P${idx + 1}`, avatar: avatar || '', hand: [], ready: false, score: 0 });
    this.tokenToIndex.set(token, idx);
    return idx;
  }

  makeAnchor(tileIndex, val, dir, id = 'left') {
    const tile = this.board[tileIndex];
    if (!tile) return { id, val, tileIndex: -1, dir, x: 0, y: 0 };
    const v = dirVec(dir);
    const span = halfSpan(tile.rot, dir);
    return {
      id,
      val,
      tileIndex,
      dir,
      x: tile.x + v.x * span,
      y: tile.y + v.y * span,
    };
  }

  getEnd(id) {
    if (id === 'left') return this.left;
    if (id === 'right') return this.right;
    return this.branches.find((b) => b.id === id) || null;
  }

  setEnd(id, anchor) {
    if (id === 'left') { this.left = anchor; return; }
    if (id === 'right') { this.right = anchor; return; }
    const i = this.branches.findIndex((b) => b.id === id);
    if (i >= 0) this.branches[i] = anchor;
  }

  resetMatch() {
    this.round = 1;
    this.teamScores = [0, 0];
    this.matchWinner = '';
    this.lastRound = null;
    this.roundHistory = [];
    for (const p of this.players) p.score = 0;
  }

  armTurnClock() {
    this.turnEndsAt = this.started && this.turnTime > 0
      ? Date.now() + this.turnTime * 1000
      : 0;
  }

  openLobby(drawMode, teamMode = false, targetScore = 100, turnTime = 0) {
    this.drawMode = Boolean(drawMode);
    this.teamMode = Boolean(teamMode) && this.players.length === 4;
    this.targetScore = Number(targetScore) || 100;
    this.turnTime = Math.max(0, Math.floor(Number(turnTime) || 0));
    this.roundHistory = [];
    this.lobbyOpen = true;
    this.started = false;
    this.winner = '';
    this.locked = false;
    this.drawResult = false;
    this.lastRound = null;
    this.board = [];
    this.branches = [];
    this.nextBranchId = 1;
    this.left = this.makeAnchor(-1, -1, 'L', 'left');
    this.right = this.makeAnchor(-1, -1, 'R', 'right');
    for (const p of this.players) { p.ready = false; p.hand = []; }
    return true;
  }

  setReady(playerIdx, ready = true) {
    const p = this.players[playerIdx];
    if (!p || this.started) return false;
    p.ready = Boolean(ready);
    if (this.players.length >= 2 && this.players.every((pl) => pl.ready)) {
      return this.startGame(this.drawMode, this.teamMode, this.targetScore);
    }
    return true;
  }

  startGame(drawMode, teamMode = this.teamMode, targetScore = this.targetScore, turnTime = this.turnTime) {
    if (this.players.length < 2) return false;
    this.started = true;
    this.lobbyOpen = true;
    this.drawMode = Boolean(drawMode);
    this.teamMode = Boolean(teamMode) && this.players.length === 4;
    this.targetScore = Number(targetScore) || 100;
    this.turnTime = Math.max(0, Math.floor(Number(turnTime) || 0));
    this.winner = '';
    this.locked = false;
    this.drawResult = false;
    this.lastRound = null;
    this.board = [];
    this.branches = [];
    this.nextBranchId = 1;
    this.left = this.makeAnchor(-1, -1, 'L', 'left');
    this.right = this.makeAnchor(-1, -1, 'R', 'right');
    this.turn = 0;
    this.passed = 0;
    this.armTurnClock();
    const deck = makeDeck();
    for (const p of this.players) { p.hand = deck.splice(0, 7); p.ready = false; }
    this.boneyard = this.drawMode ? deck : [];
    return true;
  }

  nextRound() {
    if (this.matchWinner) this.resetMatch();
    else this.round++;
    return this.startGame(this.drawMode, this.teamMode, this.targetScore);
  }

  removeTile(idx, tile) {
    const h = this.players[idx].hand;
    const i = h.findIndex((x) => (x[0] === tile[0] && x[1] === tile[1]) || (x[0] === tile[1] && x[1] === tile[0]));
    if (i === -1) return false;
    h.splice(i, 1);
    return true;
  }

  finishRound(reason, winnerIdx = -1) {
    this.started = false;
    this.turnEndsAt = 0;
    this.drawResult = reason === 'draw';
    this.locked = reason === 'locked' || reason === 'draw';
    const deltas = this.players.map(() => 0);
    const sums = this.players.map((p) => handSum(p.hand));
    const totalPoints = sums.reduce((a, b) => a + b, 0);

    if (reason === 'draw') {
      this.winner = '';
      this.lastRound = { reason: 'tablas', winner: '', points: 0, sums, deltas };
      this.roundHistory.push({ round: this.round, deltas: [...deltas] });
      return;
    }

    if (this.teamMode && this.players.length === 4) {
      const winTeam = winnerIdx % 2;
      const oppTeamSum = sums.reduce((acc, s, i) => (i % 2 !== winTeam ? acc + s : acc), 0);
      this.teamScores[winTeam] += oppTeamSum;
      this.players.forEach((_, i) => { if (i % 2 === winTeam) deltas[i] = oppTeamSum; });
      this.winner = winTeam === 0 ? 'Equipo A' : 'Equipo B';
      if (this.teamScores[winTeam] >= this.targetScore) this.matchWinner = this.winner;
      this.lastRound = { reason, winner: this.winner, points: oppTeamSum, sums, deltas, teamWin: winTeam };
    } else {
      const pts = totalPoints - sums[winnerIdx];
      this.players[winnerIdx].score += pts;
      deltas[winnerIdx] = pts;
      this.winner = this.players[winnerIdx].name;
      if (this.players[winnerIdx].score >= this.targetScore) this.matchWinner = this.winner;
      this.lastRound = { reason, winner: this.winner, points: pts, sums, deltas };
    }
    this.roundHistory.push({ round: this.round, deltas: [...deltas] });
  }

  checkEnd(idx) {
    if (this.players[idx].hand.length === 0) { this.finishRound('domino', idx); return true; }
    if (this.passed >= this.players.length && (!this.drawMode || this.boneyard.length === 0)) {
      const sums = this.players.map((p) => handSum(p.hand));
      if (this.teamMode && this.players.length === 4) {
        const sumA = sums[0] + sums[2];
        const sumB = sums[1] + sums[3];
        if (sumA === sumB) this.finishRound('draw', -1);
        else this.finishRound('locked', sumA < sumB ? 0 : 1);
        return true;
      }
      const minSum = Math.min(...sums);
      const winners = sums.map((s, i) => (s === minSum ? i : -1)).filter((i) => i >= 0);
      if (winners.length > 1) this.finishRound('draw', -1);
      else this.finishRound('locked', winners[0]);
      return true;
    }
    return false;
  }

  applyIntent(playerIdx, msg) {
    if (msg.type === 'ready') return this.setReady(playerIdx, msg.ready ?? true);
    if (msg.type === 'nextRound') return this.nextRound();
    if (msg.type === 'resetMatch') { this.resetMatch(); return this.startGame(this.drawMode, this.teamMode, this.targetScore); }
    if (msg.type === 'profile') {
      const p = this.players[playerIdx];
      if (!p) return false;
      if (typeof msg.name === 'string' && msg.name.trim()) p.name = msg.name.trim().slice(0, 24);
      if (typeof msg.avatar === 'string') p.avatar = msg.avatar.slice(0, 16);
      return true;
    }
    if (!this.started || playerIdx !== this.turn) return false;

    if (msg.type === 'timeout') {
      if (!this.turnTime || !this.turnEndsAt || Date.now() < this.turnEndsAt - 250) return false;
      this.passed++;
      if (!this.checkEnd(playerIdx)) {
        this.turn = (this.turn + 1) % this.players.length;
        this.armTurnClock();
      }
      return true;
    }

    if (msg.type === 'play') {
      const t = msg.tile;
      if (!Array.isArray(t) || t.length !== 2) return false;
      const [a, b] = t;

      if (this.board.length === 0) {
        if (!this.removeTile(playerIdx, t)) return false;
        const rot = 0;
        this.board.push({ a, b, x: 0, y: 0, rot });
        this.branches = [];
        this.nextBranchId = 1;
        this.left = this.makeAnchor(0, faceAtDir(a, b, rot, 'L'), 'L', 'left');
        this.right = this.makeAnchor(0, faceAtDir(a, b, rot, 'R'), 'R', 'right');
        this.passed = 0;
        if (!this.checkEnd(playerIdx)) {
          this.turn = (this.turn + 1) % this.players.length;
          this.armTurnClock();
        }
        return true;
      }

      const check = validatePlacement({
        board: this.board,
        left: this.left,
        right: this.right,
        branches: this.branches,
        tile: t,
        side: msg.side,
        dir: msg.dir,
        rot: msg.rot,
        x: msg.x,
        y: msg.y,
      });
      if (!check.ok) return false;
      if (!this.removeTile(playerIdx, t)) return false;

      this.board.push({ a, b, x: check.x, y: check.y, rot: check.rot });
      const idx = this.board.length - 1;
      const anchorId = check.slot.side;
      const prevAnchor = this.getEnd(anchorId);
      this.setEnd(anchorId, this.makeAnchor(idx, check.openVal, check.slot.dir, anchorId));

      // Continuing the chain from a crosswise double's long side closes the
      // branches still attached to that double.
      const prevTile = prevAnchor ? this.board[prevAnchor.tileIndex] : null;
      if (prevTile && prevTile.a === prevTile.b && halfSpan(prevTile.rot, prevAnchor.dir) < HALF_DIST) {
        this.branches = this.branches.filter((br) => br.tileIndex !== prevAnchor.tileIndex);
      }

      // A crosswise double exposes its two short ends as extra playable ends.
      if (a === b && halfSpan(check.rot, check.slot.dir) < HALF_DIST) {
        for (const dir of perpendicularDirs(check.slot.dir)) {
          const bid = `b${this.nextBranchId++}`;
          this.branches.push(this.makeAnchor(idx, a, dir, bid));
        }
      }

      this.passed = 0;
      if (!this.checkEnd(playerIdx)) {
        this.turn = (this.turn + 1) % this.players.length;
        this.armTurnClock();
      }
      return true;
    }

    if (msg.type === 'draw') {
      if (!this.drawMode || this.boneyard.length === 0) return false;
      this.players[playerIdx].hand.push(this.boneyard.shift());
      return true;
    }

    if (msg.type === 'pass') {
      this.passed++;
      if (!this.checkEnd(playerIdx)) {
        this.turn = (this.turn + 1) % this.players.length;
        this.armTurnClock();
      }
      return true;
    }

    return false;
  }

  snapshotFor(playerIdx) {
    const p = this.players[playerIdx] || { hand: [], ready: false };
    return {
      type: 'state',
      started: this.started,
      lobbyOpen: this.lobbyOpen,
      drawMode: this.drawMode,
      teamMode: this.teamMode,
      targetScore: this.targetScore,
      round: this.round,
      teamScores: [...this.teamScores],
      lastRound: this.lastRound,
      matchWinner: this.matchWinner,
      board: this.board,
      left: this.left,
      right: this.right,
      branches: this.branches,
      turnTime: this.turnTime,
      turnEndsAt: this.turnEndsAt,
      now: Date.now(),
      roundHistory: this.roundHistory.map((r) => ({ round: r.round, deltas: [...r.deltas] })),
      boneyard: this.boneyard.length,
      turn: this.turn,
      you: playerIdx,
      hand: p.hand,
      names: this.players.map((x) => x.name),
      avatars: this.players.map((x) => x.avatar || ''),
      counts: this.players.map((x) => x.hand.length),
      scores: this.players.map((x) => x.score),
      readies: this.players.map((x) => Boolean(x.ready)),
      winner: this.winner,
      locked: this.locked,
      drawResult: this.drawResult,
    };
  }
}
