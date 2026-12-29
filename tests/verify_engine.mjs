
import assert from 'node:assert/strict';
import { DominoHostEngine, computeValidSlots, validatePlacement } from '../static/js/engine.js';
import { hasBadContact } from '../static/js/geometry.js';

const eng = new DominoHostEngine();
eng.addOrReconnectPlayer('p1', 'A');
eng.addOrReconnectPlayer('p2', 'B');
eng.startGame(true, false, 100);

// Force deterministic hands for testing
eng.players[0].hand = [[6, 6], [6, 4], [1, 5], [2, 2]];
eng.players[1].hand = [[6, 3], [0, 1], [3, 3]];

// 1. First play: [6, 6]
assert.equal(eng.applyIntent(0, { type: 'play', tile: [6, 6], side: 'first', x: 0, y: 0, rot: 90 }), true);
assert.equal(eng.left.val, 6);
assert.equal(eng.right.val, 6);

// 2. Player 2 plays [6, 3] on right
const slotsP2 = computeValidSlots(eng.board, eng.left, eng.right, [6, 3]);
assert.ok(slotsP2.length > 0, 'P2 should have valid slots for [6,3]');
const s2 = slotsP2[0];
assert.equal(eng.applyIntent(1, { type: 'play', tile: [6, 3], side: s2.side, dir: s2.dir, rot: s2.rot, x: s2.x, y: s2.y }), true);

// 3. Player 1 tries an INVALID tile [1, 5] (neither 6 nor 3) -> MUST BE REJECTED
assert.equal(eng.applyIntent(0, { type: 'play', tile: [1, 5], side: 'left', dir: 'L', rot: 0, x: -110, y: 0 }), false);

// 4. Player 1 tries [6, 4] with WRONG rotation (rot=0 puts 6 on L, 3 on R? no, 4 on R, 6 on L -> on side='right' touching 3, MUST FAIL)
const bad = validatePlacement({
  board: eng.board,
  left: eng.left,
  right: eng.right,
  tile: [6, 4],
  side: 'right',
  dir: 'R',
  rot: 0, // L=6, R=4; right anchor is 3 -> MUST FAIL
  x: 154,
  y: 0,
});
assert.equal(bad.ok, false, 'Wrong face touching right anchor must fail');

// 5. Player 1 plays [6, 4] on left using computeValidSlots
const slotsP1 = computeValidSlots(eng.board, eng.left, eng.right, [6, 4]);
assert.ok(slotsP1.length > 0);
const s1 = slotsP1[0];
assert.equal(eng.applyIntent(0, { type: 'play', tile: [6, 4], side: s1.side, dir: s1.dir, rot: s1.rot, x: s1.x, y: s1.y }), true);

// 6. Turns: an open end offers straight plus both 90-degree turns
eng.players[0].hand.push([4, 0]);
eng.turn = 0;
const turnSlots = computeValidSlots(eng.board, eng.left, eng.right, [4, 0]).filter((s) => s.side === 'right');
assert.deepEqual(turnSlots.map((s) => s.dir).sort(), ['D', 'R', 'U']);
const turnUp = turnSlots.find((s) => s.dir === 'U');
assert.equal(eng.applyIntent(0, { type: 'play', tile: [4, 0], side: 'right', dir: 'U', rot: turnUp.rot, x: turnUp.x, y: turnUp.y }), true);
assert.equal(eng.right.dir, 'U');
assert.equal(eng.right.val, 0);

// 7. Doubles are laid crosswise: perpendicular to the chain axis, chain continues from the long side
eng.players[0].hand.push([0, 0]);
eng.turn = 0;
const doubleSlots = computeValidSlots(eng.board, eng.left, eng.right, [0, 0]).filter((s) => s.side === 'right');
assert.equal(doubleSlots.length, 1);
assert.equal(doubleSlots[0].rot, 0);
assert.equal(eng.applyIntent(0, { type: 'play', tile: [0, 0], side: 'right', dir: 'U', rot: doubleSlots[0].rot, x: doubleSlots[0].x, y: doubleSlots[0].y }), true);
assert.equal(eng.right.dir, 'U');
assert.equal(eng.right.val, 0);

// 7b. Crosswise doubles have no lateral ends: they only continue straight from the long side
eng.players[0].hand.push([0, 1]);
eng.turn = 0;
const afterDouble = computeValidSlots(eng.board, eng.left, eng.right, [0, 1]).filter((s) => s.side === 'right');
assert.deepEqual(afterDouble.map((s) => s.dir), ['U'], 'double only continues straight along its long side');
assert.equal(afterDouble.length, 1);
const cont = afterDouble[0];
assert.equal(eng.applyIntent(0, { type: 'play', tile: [0, 1], side: cont.side, dir: cont.dir, rot: cont.rot, x: cont.x, y: cont.y }), true);
assert.equal(eng.right.val, 1);

// 8. Verify NO overlapping tiles on board
for (let i = 0; i < eng.board.length; i++) {
  for (let j = i + 1; j < eng.board.length; j++) {
    const a = eng.board[i], b = eng.board[j];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    assert.ok(d >= 42, `Tiles ${i} and ${j} too close: d=${d}`);
  }
}

// 9. Turn timer: early timeout ignored, expired timeout loses the turn
const eng2 = new DominoHostEngine();
eng2.addOrReconnectPlayer('a', 'A');
eng2.addOrReconnectPlayer('b', 'B');
eng2.openLobby(true, false, 100, 5);
eng2.setReady(0, true);
eng2.setReady(1, true);
assert.ok(eng2.started && eng2.turnTime === 5 && eng2.turnEndsAt > Date.now());
assert.equal(eng2.applyIntent(0, { type: 'timeout' }), false);
eng2.turnEndsAt = Date.now() - 10;
assert.equal(eng2.applyIntent(0, { type: 'timeout' }), true);
assert.equal(eng2.turn, 1);

// 10. A double placed crosswise offers only its long-side continuation, no lateral slots
const eng3 = new DominoHostEngine();
eng3.addOrReconnectPlayer('a', 'A');
eng3.addOrReconnectPlayer('b', 'B');
eng3.startGame(true, false, 100);
for (const pl of eng3.players) pl.hand = [[5, 0], [0, 0], [0, 6], [2, 0]];
assert.equal(eng3.applyIntent(0, { type: 'play', tile: [5, 0], side: 'first', x: 0, y: 0, rot: 0 }), true);
const dblSlot = computeValidSlots(eng3.board, eng3.left, eng3.right, [0, 0]).find((s) => s.side === 'right');
assert.ok(dblSlot);
assert.equal(eng3.applyIntent(1, { type: 'play', tile: [0, 0], side: dblSlot.side, dir: dblSlot.dir, rot: dblSlot.rot, x: dblSlot.x, y: dblSlot.y }), true);
const afterDbl = computeValidSlots(eng3.board, eng3.left, eng3.right, [0, 6]);
assert.ok(afterDbl.length > 0);
assert.ok(afterDbl.every((s) => s.side === 'left' || s.side === 'right'), 'no branch sides exist');
const contSlot = afterDbl.find((s) => s.side === 'right');
assert.ok(contSlot);
assert.deepEqual(afterDbl.filter((s) => s.side === 'right').map((s) => s.dir), ['R'], 'double continuation goes straight');
assert.equal(eng3.applyIntent(0, { type: 'play', tile: [0, 6], side: contSlot.side, dir: contSlot.dir, rot: contSlot.rot, x: contSlot.x, y: contSlot.y }), true);

// 11. A candidate that would touch an existing tile with a different value is rejected
assert.equal(hasBadContact([{ a: 5, b: 6, x: 0, y: 0, rot: 90 }], { a: 5, b: 3, x: 0, y: -66, rot: 0 }), true);
assert.equal(hasBadContact([{ a: 5, b: 6, x: 0, y: 0, rot: 90 }], { a: 5, b: 5, x: 0, y: -66, rot: 0 }), false);

// 12. Doubles never turn; turns belong to normal tiles
const eng5 = new DominoHostEngine();
eng5.board = [
  { a: 6, b: 5, x: 0, y: 0, rot: 90 },
  { a: 5, b: 5, x: 0, y: -66, rot: 0 },
];
const mkAnchor = (id, val, tileIndex, dir) => ({ id, val, tileIndex, dir, x: 0, y: 0 });
eng5.left = mkAnchor('left', 6, 0, 'D');
eng5.right = mkAnchor('right', 5, 1, 'U');
const straight = computeValidSlots(eng5.board, eng5.left, eng5.right, [5, 3]);
assert.ok(straight.length > 0);
assert.ok(straight.every((s) => s.side === 'right' && s.dir === 'U'), 'double only continues straight');
const slot = straight[0];
assert.equal(validatePlacement({
  board: eng5.board, left: eng5.left, right: eng5.right,
  tile: [5, 3], side: slot.side, dir: slot.dir, rot: slot.rot, x: slot.x, y: slot.y,
}).ok, true);
eng5.board.push({ a: 5, b: 3, x: slot.x, y: slot.y, rot: slot.rot });
eng5.right = mkAnchor('right', 3, 2, slot.dir);
const turns = computeValidSlots(eng5.board, eng5.left, eng5.right, [3, 4]).filter((s) => s.side === 'right');
assert.ok(turns.some((s) => s.dir !== slot.dir), 'normal tile after the double can turn');

console.log('ALL_ENGINE_CHECKS_PASSED', eng.board.length, 'tiles');
