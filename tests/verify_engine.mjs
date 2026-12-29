
import assert from 'node:assert/strict';
import { DominoHostEngine, computeValidSlots, validatePlacement } from '../static/js/engine.js';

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

// 7b. Crosswise doubles expose both short ends as extra playable ends (ramas)
assert.equal(eng.branches.length, 2);
assert.deepEqual(eng.branches.map((b) => b.dir).sort(), ['L', 'R']);
assert.ok(eng.branches.every((b) => b.val === 0));
eng.players[0].hand.push([0, 1]);
eng.turn = 0;
const branchSlots = computeValidSlots(eng.board, eng.left, eng.right, [0, 1], eng.branches)
  .filter((s) => s.side.startsWith('b'));
assert.ok(branchSlots.length > 0);
const bs = branchSlots.find((s) => s.dir === 'R' || s.dir === 'L') || branchSlots[0];
assert.equal(eng.applyIntent(0, { type: 'play', tile: [0, 1], side: bs.side, dir: bs.dir, rot: bs.rot, x: bs.x, y: bs.y }), true);
assert.equal(eng.branches.find((b) => b.id === bs.side).val, 1);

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

// 10. Continuing a crosswise double's long side closes the branches still attached to it
const eng3 = new DominoHostEngine();
eng3.addOrReconnectPlayer('a', 'A');
eng3.addOrReconnectPlayer('b', 'B');
eng3.startGame(true, false, 100);
for (const pl of eng3.players) pl.hand = [[5, 0], [0, 0], [0, 6], [2, 0]];
assert.equal(eng3.applyIntent(0, { type: 'play', tile: [5, 0], side: 'first', x: 0, y: 0, rot: 0 }), true);
const dblSlot = computeValidSlots(eng3.board, eng3.left, eng3.right, [0, 0]).find((s) => s.side === 'right');
assert.ok(dblSlot);
assert.equal(eng3.applyIntent(1, { type: 'play', tile: [0, 0], side: dblSlot.side, dir: dblSlot.dir, rot: dblSlot.rot, x: dblSlot.x, y: dblSlot.y }), true);
assert.equal(eng3.branches.length, 2, 'crosswise double opens two branches');
const contSlot = computeValidSlots(eng3.board, eng3.left, eng3.right, [0, 6]).find((s) => s.side === 'right');
assert.ok(contSlot);
assert.equal(eng3.applyIntent(0, { type: 'play', tile: [0, 6], side: contSlot.side, dir: contSlot.dir, rot: contSlot.rot, x: contSlot.x, y: contSlot.y }), true);
assert.equal(eng3.branches.length, 0, 'branches close when the double long side is continued');
assert.equal(
  computeValidSlots(eng3.board, eng3.left, eng3.right, [2, 0], eng3.branches).some((s) => String(s.side).startsWith('b')),
  false,
  'closed double offers no lateral slots',
);

// 11. A slot that would touch an existing tile with a different value is rejected
const eng4 = new DominoHostEngine();
eng4.board = [
  { a: 5, b: 6, x: 0, y: 0, rot: 90 },
  { a: 5, b: 5, x: 0, y: -66, rot: 0 },
  { a: 0, b: 5, x: -66, y: -88, rot: 90 },
];
const mkAnchor = (id, val, tileIndex, dir) => ({ id, val, tileIndex, dir, x: 0, y: 0 });
eng4.left = mkAnchor('left', 6, 0, 'D');
eng4.right = mkAnchor('right', 5, 1, 'U');
eng4.branches = [mkAnchor('b1', 5, 1, 'R')];
assert.equal(
  computeValidSlots(eng4.board, eng4.left, eng4.right, [5, 5], eng4.branches).filter((s) => s.side === 'right').length,
  0,
  'double blocked because it would touch the arm with a different value',
);
assert.ok(
  computeValidSlots(eng4.board, eng4.left, eng4.right, [5, 3], eng4.branches).some((s) => s.side === 'right'),
  'non-touching straight slot stays available',
);

// 12. Fresh branches of a double only accept straight continuations; extended arms can turn
const eng5 = new DominoHostEngine();
eng5.board = [
  { a: 6, b: 5, x: 0, y: 0, rot: 90 },
  { a: 5, b: 5, x: 0, y: -66, rot: 0 },
];
eng5.left = mkAnchor('left', 6, 0, 'D');
eng5.right = mkAnchor('right', 5, 1, 'U');
eng5.branches = [mkAnchor('b1', 5, 1, 'L'), mkAnchor('b2', 5, 1, 'R')];
const freshArmSlots = computeValidSlots(eng5.board, eng5.left, eng5.right, [5, 3], eng5.branches)
  .filter((s) => String(s.side).startsWith('b'));
assert.deepEqual(freshArmSlots.map((s) => s.dir).sort(), ['L', 'R'], 'fresh branches only go straight');
const arm = freshArmSlots.find((s) => s.dir === 'R');
assert.equal(validatePlacement({
  board: eng5.board, left: eng5.left, right: eng5.right, branches: eng5.branches,
  tile: [5, 3], side: arm.side, dir: arm.dir, rot: arm.rot, x: arm.x, y: arm.y,
}).ok, true);
eng5.board.push({ a: 5, b: 3, x: arm.x, y: arm.y, rot: arm.rot });
eng5.branches[1] = mkAnchor('b2', 3, 2, 'R');
const afterArm = computeValidSlots(eng5.board, eng5.left, eng5.right, [3, 4], eng5.branches)
  .filter((s) => s.side === 'b2');
assert.ok(afterArm.some((s) => s.dir !== 'R'), 'normal end after an arm can turn again');

console.log('ALL_ENGINE_CHECKS_PASSED', eng.board.length, 'tiles');
