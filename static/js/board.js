import { computeValidSlots } from './engine.js';
import { PIPS } from './pips.js';

export class DominoBoard {
  constructor(canvas, onSlotSelect) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onSlotSelect = onSlotSelect;
    this.state = null;
    this.slots = [];
    this.activeSlot = null;
    this.ghost = null;
    this.slotHelp = 'near';
    this.camX = 0; this.camY = 0; this.zoom = 1;
    this.dragging = false; this.lx = 0; this.ly = 0;
    this.pointers = new Map();
    this.pinch = null;
    this.gesture = null;
    this.bindEvents();
    this.resize();
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
    this.canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    this.draw();
  }

  center() { this.camX = 0; this.camY = 0; this.zoom = 1; this.draw(); }

  setSlotHelp(mode) {
    this.slotHelp = mode;
    this.draw();
  }

  setState(state, selectedTile = null) {
    this.state = state;
    this.selectedTile = selectedTile;
    this.slots = (state?.started && state.turn === state.you && selectedTile)
      ? computeValidSlots(state.board, state.left, state.right, selectedTile, state.branches || [])
      : [];
    if (this.activeSlot && !this.slots.some((s) => s.id === this.activeSlot.id)) {
      this.activeSlot = null;
    }
    this.draw();
  }

  setGhost(ghost) {
    this.ghost = ghost;
    this.draw();
  }

  toWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.width / 2 - this.camX) / this.zoom,
      y: (clientY - rect.height / 2 - this.camY) / this.zoom,
    };
  }

  findNearestSlot(wx, wy, maxDist = 72) {
    let best = null, bestD = maxDist;
    for (const s of this.slots) {
      const d = Math.hypot(wx - s.x, wy - s.y);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  startPinch() {
    const [a, b] = [...this.pointers.values()];
    this.pinch = {
      dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      midX: (a.x + b.x) / 2,
      midY: (a.y + b.y) / 2,
      zoom: this.zoom,
      camX: this.camX,
      camY: this.camY,
    };
  }

  updatePinch() {
    const pinch = this.pinch;
    if (!pinch) return;
    const [a, b] = [...this.pointers.values()];
    const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
    const midX = (a.x + b.x) / 2;
    const midY = (a.y + b.y) / 2;
    const rect = this.canvas.getBoundingClientRect();
    const zoom = Math.max(0.25, Math.min(3.5, pinch.zoom * (dist / pinch.dist)));
    const worldX = (pinch.midX - rect.left - rect.width / 2 - pinch.camX) / pinch.zoom;
    const worldY = (pinch.midY - rect.top - rect.height / 2 - pinch.camY) / pinch.zoom;
    this.zoom = zoom;
    this.camX = midX - rect.left - rect.width / 2 - worldX * zoom;
    this.camY = midY - rect.top - rect.height / 2 - worldY * zoom;
    this.draw();
  }

  endPointer(e) {
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    if (this.pointers.size === 0) {
      this.dragging = false;
    } else if (this.pointers.size === 1) {
      const [p] = this.pointers.values();
      this.dragging = false;
      this.lx = p.x; this.ly = p.y;
    }
  }

  bindEvents() {
    window.addEventListener('resize', () => this.resize());
    this.canvas.addEventListener('pointerdown', (e) => {
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2) {
        this.dragging = false;
        this.startPinch();
        return;
      }
      if (this.pointers.size > 2) return;
      const w = this.toWorld(e.clientX, e.clientY);
      const slot = this.findNearestSlot(w.x, w.y, 58);
      if (slot) {
        this.activeSlot = slot;
        this.onSlotSelect?.(slot);
        return;
      }
      this.dragging = true; this.lx = e.clientX; this.ly = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (this.pointers.has(e.pointerId)) {
        this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (this.pinch) {
        if (this.pointers.size >= 2) this.updatePinch();
        return;
      }
      if (!this.dragging || this.pointers.size > 1) return;
      this.camX += e.clientX - this.lx; this.camY += e.clientY - this.ly;
      this.lx = e.clientX; this.ly = e.clientY; this.draw();
    });
    window.addEventListener('pointerup', (e) => this.endPointer(e));
    window.addEventListener('pointercancel', (e) => this.endPointer(e));
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoom = Math.max(0.25, Math.min(3.5, this.zoom * (e.deltaY > 0 ? 0.9 : 1.1)));
      this.draw();
    }, { passive: false });

    // iOS Safari reports pinch through gesture events instead of multi-touch pointer moves.
    this.canvas.addEventListener('gesturestart', (e) => {
      e.preventDefault();
      this.gesture = {
        scale: 1,
        zoom: this.zoom,
        camX: this.camX,
        camY: this.camY,
        midX: e.clientX ?? 0,
        midY: e.clientY ?? 0,
      };
    });
    this.canvas.addEventListener('gesturechange', (e) => {
      e.preventDefault();
      const g = this.gesture;
      if (!g) return;
      const rect = this.canvas.getBoundingClientRect();
      const scale = Number(e.scale) || 1;
      const zoom = Math.max(0.25, Math.min(3.5, g.zoom * (scale / g.scale)));
      const midX = e.clientX ?? g.midX;
      const midY = e.clientY ?? g.midY;
      const worldX = (g.midX - rect.left - rect.width / 2 - g.camX) / g.zoom;
      const worldY = (g.midY - rect.top - rect.height / 2 - g.camY) / g.zoom;
      this.zoom = zoom;
      this.camX = midX - rect.left - rect.width / 2 - worldX * zoom;
      this.camY = midY - rect.top - rect.height / 2 - worldY * zoom;
      this.draw();
    });
    this.canvas.addEventListener('gestureend', (e) => {
      e.preventDefault();
      this.gesture = null;
    });
  }

  drawHalfPips(cx, cy, val) {
    const ctx = this.ctx;
    for (const pos of (PIPS[val] || [])) {
      const gx = (pos % 3) - 1, gy = Math.floor(pos / 3) - 1;
      ctx.beginPath(); ctx.arc(cx + gx * 9.5, cy + gy * 9.5, 3, 0, Math.PI * 2);
      ctx.fillStyle = val === 6 ? '#b8292f' : '#161917';
      ctx.fill();
    }
  }

  drawTile(x, y, a, b, rot, alpha = 1, tint = null) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.fillStyle = '#f7f2e6';
    ctx.strokeStyle = tint || '#252927';
    ctx.lineWidth = tint ? 3 : 2;
    ctx.beginPath(); ctx.roundRect(-44, -22, 88, 44, 6);
    ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(0, 17);
    ctx.strokeStyle = '#6f6a60'; ctx.lineWidth = 1.5; ctx.stroke();
    this.drawHalfPips(-22, 0, a);
    this.drawHalfPips(22, 0, b);
    ctx.restore();
  }

  drawSlot(slot, isActive) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(slot.x, slot.y);
    ctx.rotate((slot.rot * Math.PI) / 180);
    ctx.setLineDash([6, 5]);
    ctx.fillStyle = isActive ? 'rgba(242,184,75,0.24)' : 'rgba(255,255,255,0.06)';
    ctx.strokeStyle = isActive ? '#f2b84b' : 'rgba(255,255,255,0.48)';
    ctx.lineWidth = isActive ? 2.5 : 1.5;
    ctx.beginPath(); ctx.roundRect(-42, -20, 84, 40, 7);
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  draw() {
    const dpr = window.devicePixelRatio || 1, ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.translate(this.canvas.width / 2 + this.camX * dpr, this.canvas.height / 2 + this.camY * dpr);
    ctx.scale(this.zoom * dpr, this.zoom * dpr);

    ctx.strokeStyle = 'rgba(255,255,255,0.035)'; ctx.lineWidth = 1;
    for (let g = -616; g <= 616; g += 88) {
      ctx.beginPath(); ctx.moveTo(g, -528); ctx.lineTo(g, 528); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-616, g); ctx.lineTo(616, g); ctx.stroke();
    }

    if (!this.state) return;
    for (const t of (this.state.board || [])) this.drawTile(t.x, t.y, t.a, t.b, t.rot);

    for (const slot of this.slots) {
      if (this.slotHelp === 'full') this.drawSlot(slot, this.activeSlot?.id === slot.id);
    }

    if (this.ghost) {
      this.drawTile(
        this.ghost.x, this.ghost.y, this.ghost.a, this.ghost.b, this.ghost.rot,
        0.84, this.ghost.valid ? '#f2b84b' : '#e05a5a'
      );
    }
  }
}
