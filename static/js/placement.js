import { validatePlacement } from './geometry.js';
import { t } from './i18n.js';

function matchingSides(tile, state) {
  if (!state.board?.length) return ['first'];
  const sides = [];
  if (tile[0] === state.left.val || tile[1] === state.left.val) sides.push('left');
  if (tile[0] === state.right.val || tile[1] === state.right.val) sides.push('right');
  if (state.branches?.some((b) => tile[0] === b.val || tile[1] === b.val)) sides.push('branch');
  return sides;
}

export class Placement {
  constructor({ board, getState, sendIntent, toast, onDraftChange, onRerender }) {
    this.board = board;
    this.getState = getState;
    this.sendIntent = sendIntent;
    this.toast = toast;
    this.onDraftChange = onDraftChange;
    this.onRerender = onRerender;
    this.selectedIdx = null;
    this.draft = null;
    this.pending = null;
    this.suppressClick = false;
    this.dragging = false;
    this.dragMoved = false;
    this.slotHelp = 'near';
  }

  setHelp(mode) {
    this.slotHelp = mode;
    this.board.setSlotHelp(mode);
    this.syncVisuals();
  }

  isValid() {
    const state = this.getState();
    if (!this.draft || !state) return false;
    if (!state.board?.length) return true;
    const slot = this.draft.slot;
    if (!slot) return false;
    return validatePlacement({
      board: state.board,
      left: state.left,
      right: state.right,
      branches: state.branches || [],
      tile: this.draft.tile,
      side: slot.side,
      dir: slot.dir,
      rot: this.draft.rot,
      x: slot.x,
      y: slot.y,
    }).ok;
  }

  syncVisuals() {
    const state = this.getState();
    if (!this.draft) {
      this.onDraftChange?.({ visible: false, canConfirm: false });
      this.board.setGhost(null);
      return;
    }
    const [a, b] = this.draft.tile;
    if (!state?.board?.length) {
      this.draft.slot = null;
      this.draft.x = 0;
      this.draft.y = 0;
      this.draft.rot = 0;
    }
    const valid = this.isValid();
    const onBoard = Boolean(state?.board?.length);
    const showGhost = !onBoard || Boolean(this.draft.slot) || this.slotHelp === 'full' || (this.dragging && this.dragMoved);
    this.board.setGhost(showGhost ? { x: this.draft.x, y: this.draft.y, a, b, rot: this.draft.rot, valid } : null);
    this.onDraftChange?.({ visible: true, canConfirm: valid });
  }

  snapToSlot(slot) {
    if (!this.draft) return;
    this.draft.slot = slot || null;
    if (slot) {
      this.draft.x = slot.x;
      this.draft.y = slot.y;
      this.draft.rot = slot.rot;
    }
    this.syncVisuals();
  }

  selectSlot(slot) {
    this.snapToSlot(slot);
  }

  clearDraft() {
    this.draft = null;
    this.pending = null;
    this.board.activeSlot = null;
    this.syncVisuals();
  }

  reset() {
    this.selectedIdx = null;
    this.suppressClick = false;
    this.clearDraft();
  }

  beginDrag(idx, tile, event) {
    const state = this.getState();
    if (!state?.started || state.turn !== state.you) return false;
    this.suppressClick = false;
    this.pending = {
      idx,
      tile,
      pointerType: event.pointerType || 'mouse',
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
    };
    return true;
  }

  startDraft({ idx, tile, x, y }) {
    const state = this.getState();
    this.selectedIdx = idx;
    this.board.setState(state, tile);
    const w = this.board.toWorld(x, y);
    const empty = !state.board?.length;
    this.draft = {
      idx,
      tile,
      x: empty ? 0 : w.x,
      y: empty ? 0 : w.y,
      rot: 0,
      slot: null,
    };
  }

  dragMove(event) {
    if (!this.pending) return;
    this.pending.x = event.clientX;
    this.pending.y = event.clientY;
    if (!this.draft) {
      const dx = event.clientX - this.pending.startX;
      const dy = event.clientY - this.pending.startY;
      if (Math.hypot(dx, dy) <= 8) return;
      const horizontal = Math.abs(dx) > Math.abs(dy);
      if (this.pending.pointerType === 'touch' && horizontal) return;
      this.startDraft({
        idx: this.pending.idx,
        tile: this.pending.tile,
        x: this.pending.startX,
        y: this.pending.startY,
      });
      this.dragging = true;
      this.dragMoved = true;
    }
    const state = this.getState();
    if (!state?.board?.length) { this.syncVisuals(); return; }
    const w = this.board.toWorld(event.clientX, event.clientY);
    const snap = this.board.findNearestSlot(w.x, w.y, 80);
    if (snap) {
      this.draft.slot = snap;
      this.draft.x = snap.x;
      this.draft.y = snap.y;
      this.draft.rot = snap.rot;
      this.board.activeSlot = snap;
    } else {
      this.draft.slot = null;
      this.draft.x = w.x;
      this.draft.y = w.y;
      this.board.activeSlot = null;
    }
    this.syncVisuals();
  }

  dragEnd() {
    const pending = this.pending;
    this.pending = null;
    if (!pending) { this.dragging = false; return; }
    const state = this.getState();

    if (!this.draft) {
      this.dragging = false;
      this.dragMoved = false;
      if (!state?.board?.length) return;
      this.startDraft({ idx: pending.idx, tile: pending.tile, x: pending.x, y: pending.y });
      const w = this.board.toWorld(pending.x, pending.y);
      const nearest = this.board.findNearestSlot(w.x, w.y, 96);
      if (nearest) {
        this.draft.slot = nearest;
        this.draft.x = nearest.x;
        this.draft.y = nearest.y;
        this.draft.rot = nearest.rot;
      } else {
        this.draft.x = w.x;
        this.draft.y = w.y;
      }
      this.syncVisuals();
      return;
    }

    this.dragging = false;
    this.suppressClick = true;
    if (this.draft && !this.draft.slot && state.board?.length > 0) {
      const nearest = this.board.findNearestSlot(this.draft.x, this.draft.y, 96);
      if (nearest) this.snapToSlot(nearest);
    }
    if (this.dragMoved && this.draft && state.board?.length > 0 && !this.isValid()) {
      this.selectedIdx = null;
      this.clearDraft();
      this.onRerender?.();
      return;
    }
    this.syncVisuals();
  }

  dragCancel() {
    this.pending = null;
    this.dragging = false;
    this.dragMoved = false;
    if (this.draft) {
      this.selectedIdx = null;
      this.clearDraft();
      this.onRerender?.();
    }
  }

  clickTile(tile) {
    if (this.suppressClick) {
      this.suppressClick = false;
      return;
    }
    const state = this.getState();
    if (!state?.started) return;
    if (state.turn !== state.you) { this.toast?.(t('toast.notYourTurn')); return; }
    const sides = matchingSides(tile, state);
    if (sides.length === 0) { this.toast?.(t('toast.cannotPlace')); return; }
    if (sides[0] === 'first') {
      this.sendIntent({ type: 'play', tile, side: 'first', x: 0, y: 0, rot: tile[0] === tile[1] ? 90 : 0 });
      this.selectedIdx = null;
      this.clearDraft();
    }
  }

  confirm() {
    const state = this.getState();
    if (!this.draft || !state) return;
    const tile = this.draft.tile;

    if (!state.board?.length) {
      this.sendIntent({ type: 'play', tile, side: 'first', x: 0, y: 0, rot: this.draft.rot });
      this.selectedIdx = null;
      this.clearDraft();
      return;
    }

    const slot = this.draft.slot;
    if (!slot) {
      this.toast?.(t('toast.nearSlot'));
      return;
    }
    if (!this.isValid()) {
      this.toast?.(t('toast.faceMustBe', { val: slot.val }));
      return;
    }

    this.sendIntent({
      type: 'play',
      tile,
      side: slot.side,
      x: slot.x,
      y: slot.y,
      dir: slot.dir,
      rot: this.draft.rot,
    });
    this.selectedIdx = null;
    this.clearDraft();
  }

  rotate() {
    const state = this.getState();
    if (!this.draft || !state?.board?.length) return;
    if (!this.draft.slot) {
      const near = this.board.findNearestSlot(this.draft.x, this.draft.y, 96);
      if (!near) return;
      this.snapToSlot(near);
      return;
    }
    const side = this.draft.slot.side;
    const pool = this.board.slots.filter((s) => s.side === side);
    if (!pool.length) return;
    const idx = pool.findIndex((s) => s.id === this.draft.slot.id);
    this.snapToSlot(pool[(idx + 1) % pool.length]);
  }

  cancel() {
    this.selectedIdx = null;
    this.clearDraft();
    this.onRerender?.();
  }
}
