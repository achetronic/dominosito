const HALF = 22;
export const HALF_DIST = 44;

export function normRot(rot) {
  const r = ((Number(rot) % 360) + 360) % 360;
  return (r === 0 || r === 90 || r === 180 || r === 270) ? r : 0;
}

export function tileBox(x, y, rot, margin = 1) {
  const r = normRot(rot);
  const isVert = r === 90 || r === 270;
  const hw = (isVert ? HALF : HALF_DIST) - margin;
  const hh = (isVert ? HALF_DIST : HALF) - margin;
  return { x1: x - hw, y1: y - hh, x2: x + hw, y2: y + hh };
}

export function boxesOverlap(a, b) {
  return a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
}

export function halfSpan(rot, dir) {
  const r = normRot(rot);
  const isVertical = r === 90 || r === 270;
  const horiz = dir === 'L' || dir === 'R';
  if (horiz) return isVertical ? HALF : HALF_DIST;
  return isVertical ? HALF_DIST : HALF;
}

export function oppositeDir(dir) {
  if (dir === 'L') return 'R';
  if (dir === 'R') return 'L';
  if (dir === 'U') return 'D';
  if (dir === 'D') return 'U';
  return 'L';
}

/**
 * Face value on one edge of a tile [a, b] at `rot`.
 * - rot=0:   L=a, R=b
 * - rot=180: L=b, R=a
 * - rot=90:  U=a, D=b
 * - rot=270: U=b, D=a
 * The tile is two 44x44 halves; returns null on a long edge.
 */
export function faceAtDir(a, b, rot, dir) {
  const r = normRot(rot);
  if (dir === 'L') return r === 0 ? a : (r === 180 ? b : null);
  if (dir === 'R') return r === 0 ? b : (r === 180 ? a : null);
  if (dir === 'U') return r === 90 ? a : (r === 270 ? b : null);
  if (dir === 'D') return r === 90 ? b : (r === 270 ? a : null);
  return null;
}

export function dirVec(dir) {
  return {
    x: dir === 'L' ? -1 : dir === 'R' ? 1 : 0,
    y: dir === 'U' ? -1 : dir === 'D' ? 1 : 0,
  };
}

export function isHorizontalDir(dir) {
  return dir === 'L' || dir === 'R';
}

export function perpendicularDirs(dir) {
  return isHorizontalDir(dir) ? ['U', 'D'] : ['L', 'R'];
}

function axisRots(dir) {
  return isHorizontalDir(dir) ? [0, 180] : [90, 270];
}

/**
 * Resolves an open end to its real tile and outer face center.
 * The end is tracked by `tileIndex`, never by board position. `dir` is always
 * the direction the chain continues. A crosswise double has its long axis
 * perpendicular to `dir`, so its outer face is only 22px from the center.
 */
export function endAnchor(board, anchor, side) {
  if (!anchor || anchor.val < 0 || !Array.isArray(board) || board.length === 0) return null;
  const idx = Number.isInteger(anchor.tileIndex) && board[anchor.tileIndex]
    ? anchor.tileIndex
    : (side === 'left' ? 0 : board.length - 1);
  const tile = board[idx];
  if (!tile) return null;
  const dir = anchor.dir || (side === 'left' ? 'L' : 'R');
  const span = halfSpan(tile.rot, dir);
  const v = dirVec(dir);
  return {
    tile,
    idx,
    dir,
    val: anchor.val,
    crosswise: span < HALF_DIST,
    x: tile.x + v.x * span,
    y: tile.y + v.y * span,
  };
}

/**
 * Computes placement slots at the open ends of the chain.
 *   { id, side, dir, val, x, y, rot }
 * Normal tiles offer up to three shapes: straight or a 90-degree turn to
 * either side, centered in the cell next to the open half. Doubles are laid
 * crosswise (perpendicular to the chain axis) centered on the open face, and
 * the chain continues from their long side. Overlaps are rejected.
 */
export function computeValidSlots(board, left, right, selectedTile = null, branches = []) {
  if (!Array.isArray(board) || board.length === 0) return [];
  const hasTile = Array.isArray(selectedTile) && selectedTile.length === 2;
  const [a, b] = hasTile ? selectedTile : [null, null];
  const isDouble = hasTile && a === b;

  const slots = [];
  const seen = new Set();
  const entries = [
    { side: 'left', anchor: left },
    { side: 'right', anchor: right },
    ...(Array.isArray(branches) ? branches : []).map((b) => ({ side: b.id, anchor: b, branch: true })),
  ];

  for (const entry of entries) {
    const anchorId = entry.anchor?.id || entry.side;
    const end = endAnchor(board, entry.anchor, entry.side);
    if (!end) continue;
    const { dir, val: reqVal, crosswise, x: fx, y: fy } = end;
    const dv = dirVec(dir);

    if (hasTile && isDouble) {
      if (a !== reqVal) continue;
      const rot = isHorizontalDir(dir) ? 90 : 0;
      const x = fx + dv.x * HALF;
      const y = fy + dv.y * HALF;
      const candBox = tileBox(x, y, rot, 0);
      if (board.some((bt) => boxesOverlap(candBox, tileBox(bt.x, bt.y, bt.rot, 0)))) continue;
      if (hasBadContact(board, { a, b, x, y, rot })) continue;
      const key = `${anchorId}:${dir}:${rot}`;
      if (seen.has(key)) continue;
      seen.add(key);
      slots.push({ id: `${anchorId}-${dir}-${rot}`, side: anchorId, dir, val: reqVal, x, y, rot });
      continue;
    }

    const anchorTile = Number.isInteger(entry.anchor?.tileIndex) ? board[entry.anchor.tileIndex] : null;
    const freshBranch = Boolean(entry.branch && anchorTile && anchorTile.a === anchorTile.b
      && halfSpan(anchorTile.rot, dir) >= HALF_DIST);
    const axes = (crosswise || freshBranch) ? [dir] : [dir, ...perpendicularDirs(dir)];

    for (const axis of axes) {
      const rots = axisRots(axis);
      const av = dirVec(axis);

      for (const rot of rots) {
        if (hasTile) {
          if (faceAtDir(a, b, rot, oppositeDir(axis)) !== reqVal) continue;
          if (faceAtDir(a, b, rot, axis) === null) continue;
        }

        const x = fx + dv.x * HALF + av.x * HALF;
        const y = fy + dv.y * HALF + av.y * HALF;

        const candBox = tileBox(x, y, rot, 0);
        if (board.some((bt) => boxesOverlap(candBox, tileBox(bt.x, bt.y, bt.rot, 0)))) continue;
        if (hasTile && hasBadContact(board, { a, b, x, y, rot })) continue;

        const key = `${anchorId}:${axis}:${rot}`;
        if (seen.has(key)) continue;
        seen.add(key);

        slots.push({ id: `${anchorId}-${axis}-${rot}`, side: anchorId, dir: axis, val: reqVal, x, y, rot });
      }
    }
  }

  return slots;
}

export function validatePlacement({ board, left, right, branches = [], tile, side, dir, rot, x, y }) {
  if (!Array.isArray(tile) || tile.length !== 2) return { ok: false, reason: 'Ficha inválida' };
  const [a, b] = tile;
  const r = normRot(rot);

  if (!board || board.length === 0) {
    return { ok: true, x: 0, y: 0, rot: 0, openVal: b, dir: 'R' };
  }

  const allEnds = [left, right, ...(Array.isArray(branches) ? branches : [])];
  const anchor = allEnds.find((e) => e && e.id === side)
    || (side === 'left' ? left : side === 'right' ? right : null);
  if (!anchor || !endAnchor(board, anchor, side)) return { ok: false, reason: 'Extremo inválido' };

  const validSlots = computeValidSlots(board, left, right, tile, branches);
  const slot = validSlots.find((s) =>
    s.side === side &&
    (!dir || s.dir === dir) &&
    s.rot === r &&
    (!Number.isFinite(x) || !Number.isFinite(y) || Math.hypot(s.x - x, s.y - y) <= 2)
  );

  if (!slot) {
    return { ok: false, reason: `No encaja con ${anchor.val} en esa orientación` };
  }

  const touchDir = oppositeDir(slot.dir);
  const isDouble = a === b;
  const touchingFace = isDouble ? a : faceAtDir(a, b, r, touchDir);
  if (touchingFace !== anchor.val) {
    return { ok: false, reason: `La cara que toca debe ser ${anchor.val}` };
  }

  const openVal = isDouble ? a : faceAtDir(a, b, r, slot.dir);
  if (openVal === null || openVal === undefined) {
    return { ok: false, reason: 'Orientación inválida' };
  }

  return { ok: true, slot, x: slot.x, y: slot.y, rot: slot.rot, openVal };
}

function halfCells(tile) {
  const r = normRot(tile.rot);
  let ax = tile.x;
  let ay = tile.y;
  let bx = tile.x;
  let by = tile.y;
  if (r === 0) { ax -= HALF; bx += HALF; }
  else if (r === 90) { ay -= HALF; by += HALF; }
  else if (r === 180) { ax += HALF; bx -= HALF; }
  else { ay += HALF; by -= HALF; }
  return [
    { x: ax, y: ay, val: tile.a },
    { x: bx, y: by, val: tile.b },
  ];
}

function halvesTouch(a, b) {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  return (dx === HALF_DIST && dy < HALF_DIST) || (dy === HALF_DIST && dx < HALF_DIST);
}

/**
 * True when the candidate shares a half edge with an existing tile whose
 * value does not match. Overlapping tiles are rejected separately.
 */
export function hasBadContact(board, tile) {
  const cand = halfCells(tile);
  for (const bt of board) {
    for (const bh of halfCells(bt)) {
      for (const ch of cand) {
        if (halvesTouch(ch, bh) && ch.val !== bh.val) return true;
      }
    }
  }
  return false;
}
