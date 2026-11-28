import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../room.js';
import reversi from '../games/reversi/index.js';
import { SIZE, startBoard, flipsFor, legalMoves, counts } from '../games/reversi/game.js';

function setup({ players = 2 } = {}) {
  const room = new Room({ games: { reversi }, now: () => 1000, random: () => 0.5 });
  room.chooseGame('reversi');
  const ps = Array.from({ length: players }, (_, i) => room.join({ name: `P${i + 1}` }));
  for (const p of ps) room.setConnected(p.id, true);
  const g = room.game;
  const msg = (p, m) => room.playerMessage(p.id, m);
  const view = (p) => room.playerView(p.id).game;
  return { room, g, ps, msg, view };
}
const at = (cells) => { const b = Array.from({ length: SIZE }, () => Array(SIZE).fill(null)); for (const [r, c, s] of cells) b[r][c] = s; return b; };
const mover = (s) => s.ps[s.g.turn];

test('the opening position has four discs and four legal moves for Black', () => {
  const b = startBoard();
  assert.deepEqual(counts(b), [2, 2]);
  assert.deepEqual(legalMoves(b, 0).sort(), [[2, 3], [3, 2], [4, 5], [5, 4]]);
  assert.equal(flipsFor(b, 2, 3, 0).length, 1);
  assert.equal(flipsFor(b, 0, 0, 0).length, 0, 'a move must trap something');
  assert.equal(flipsFor(b, 3, 3, 0).length, 0, 'an occupied square is not a move');
});

test('discs flip in every direction at once, and only when capped by one of your own', () => {
  // Black plays the middle and traps one white disc in each of eight directions.
  const b = at([]);
  for (const [dr, dc] of [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]) { b[3 + dr][3 + dc] = 1; b[3 + 2 * dr][3 + 2 * dc] = 0; }
  assert.equal(flipsFor(b, 3, 3, 0).length, 8);
  // A line of white not capped by black flips nothing.
  const c = at([[0, 1, 1], [0, 2, 1], [0, 3, 1]]);
  assert.equal(flipsFor(c, 0, 0, 0).length, 0);
  // A longer run flips all of it.
  const d = at([[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 0]]);
  assert.equal(flipsFor(d, 0, 0, 0).length, 3);
});

test('two players, either starts; the game needs both; nobody else can join', () => {
  const s = setup({ players: 1 });
  assert.throws(() => s.msg(s.ps[0], { t: 'start' }), /needs 2 players/);
  const second = s.room.join({ name: 'P2' });
  s.room.setConnected(second.id, true);
  assert.throws(() => s.room.join({ name: 'P3' }), /full/);
  s.msg(second, { t: 'start' });
  assert.equal(s.g.phase, 'playing');
  assert.throws(() => s.msg(second, { t: 'start' }), /already under way/);
});

test('turns: only the player to move can pick or place, only on a legal square; a pick is shown with what it flips', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  assert.throws(() => s.msg(s.ps[1], { t: 'place', row: 2, col: 3 }), /not your move/);
  assert.throws(() => s.msg(s.ps[1], { t: 'pick', row: 2, col: 3 }), /not your move/);
  assert.throws(() => s.msg(s.ps[0], { t: 'place', row: 0, col: 0 }), /trap/);
  assert.throws(() => s.msg(s.ps[0], { t: 'pick', row: 9, col: 0 }), /square on the board/);
  s.msg(s.ps[0], { t: 'pick', row: 2, col: 3 });
  let v = s.g.publicView();
  assert.deepEqual(v.hover, { row: 2, col: 3, flips: [[3, 3]] });
  assert.equal(v.legal.length, 4);
  s.msg(s.ps[0], { t: 'place', row: 2, col: 3 });
  v = s.g.publicView();
  assert.equal(v.turn, 1);
  assert.equal(v.hover, null);
  assert.deepEqual(v.counts, [4, 1]);
  assert.deepEqual(v.last, { seat: 0, row: 2, col: 3, n: 1, flips: [[3, 3]] });
  assert.equal(v.board[3][3], 0);
  assert.equal(s.view(s.ps[1]).me.myTurn, true);
});

test('when only the opponent is stuck, you move again and the view says they passed', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  // After Black plays (0,0) White has nothing to trap (Black's discs all sit on an edge), but Black still has (5,2).
  s.g.board = at([[0, 1, 1], [0, 2, 0], [5, 0, 0], [5, 1, 1]]);
  s.g.turn = 0;
  s.msg(mover(s), { t: 'place', row: 0, col: 0 });
  const v = s.g.publicView();
  assert.equal(v.phase, 'playing');
  assert.equal(v.turn, 0, 'it stays Black\'s move');
  assert.deepEqual(v.pass, { seat: 1, n: 1 });
  assert.match(v.lineText.next, /P2 had no move and passed/);
  s.msg(mover(s), { t: 'place', row: 5, col: 2 });
  assert.equal(s.g.publicView().phase, 'over', 'then neither can move');
});

test('the game ends when neither can move: most discs wins, wins carry over, the first mover alternates', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  s.g.board = at([[0, 1, 1], [0, 2, 0]]);
  s.g.turn = 0;
  s.msg(mover(s), { t: 'place', row: 0, col: 0 });
  let v = s.g.publicView();
  assert.equal(v.phase, 'over');
  assert.equal(v.winner, 0);
  assert.deepEqual(v.counts, [3, 0]);
  assert.deepEqual(v.players.map((p) => p.wins), [1, 0]);
  assert.match(v.lineText.text, /P1 wins/);
  assert.throws(() => s.msg(s.ps[1], { t: 'place', row: 2, col: 3 }), /no game to play/);
  s.msg(s.ps[1], { t: 'play-again' });
  v = s.g.publicView();
  assert.equal(v.phase, 'playing');
  assert.equal(v.turn, 1, 'White moves first in the rematch');
  assert.deepEqual(v.counts, [2, 2]);
  assert.deepEqual(v.players.map((p) => p.wins), [1, 0]);
  assert.throws(() => s.msg(s.ps[0], { t: 'play-again' }), /not over/);
});

test('equal discs at the end is a draw, and nobody gets a win', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  s.g.board = at([[0, 1, 1], [0, 2, 0], [7, 5, 1], [7, 6, 1], [7, 7, 1]]);
  s.g.turn = 0;
  s.msg(mover(s), { t: 'place', row: 0, col: 0 });
  const v = s.g.publicView();
  assert.equal(v.phase, 'over');
  assert.deepEqual(v.counts, [3, 3]);
  assert.equal(v.draw, true);
  assert.equal(v.winner, null);
  assert.deepEqual(v.players.map((p) => p.wins), [0, 0]);
  assert.match(v.lineText.text, /draw/);
});

test('a full board counts: 33 against 31 wins', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  const b = at([]);
  let n = 0;
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) b[r][c] = n++ < 33 ? 0 : 1;
  b[0][0] = null; b[0][1] = 1;              // (0,0) will be Black's last square, trapping (0,1) against (0,2)
  b[0][2] = 0;
  s.g.board = b; s.g.turn = 0;
  const before = counts(b);
  s.msg(mover(s), { t: 'place', row: 0, col: 0 });
  const v = s.g.publicView();
  assert.equal(v.phase, 'over');
  assert.equal(v.counts[0] + v.counts[1], 64);
  assert.ok(v.counts[0] > before[0]);
});

test('ending the game goes back to the lobby; nobody can be removed mid-game; a host can drive it; save and restore', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  assert.throws(() => s.room.removePlayer(s.ps[0].id), /before the game starts/);
  s.msg(s.ps[0], { t: 'pick', row: 2, col: 3 });
  const saved = JSON.parse(JSON.stringify(s.g));
  const room2 = new Room({ games: { reversi }, now: () => 1000, random: () => 0.5 });
  room2.chooseGame('reversi');
  for (const p of s.ps) room2.players.push({ ...p });
  room2.game.restore(saved);
  assert.deepEqual(room2.game.publicView().board, s.g.publicView().board);
  assert.deepEqual(room2.game.publicView().hover, s.g.publicView().hover);
  s.msg(s.ps[1], { t: 'end-game' });
  assert.equal(s.g.publicView().phase, 'lobby');
  s.room.setHosts(1);
  s.room.act('start');
  assert.equal(s.g.phase, 'playing');
  s.room.act('endGame');
  assert.equal(s.g.phase, 'lobby');
});
