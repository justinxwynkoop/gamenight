import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../room.js';
import { GAMES } from '../games/index.js';
import { COLS, ROWS, emptyBoard, landingRow, winningLine } from '../games/connectfour/game.js';

function setup({ players = 2 } = {}) {
  const room = new Room({ games: GAMES, now: () => 1000, random: () => 0.5 });
  room.chooseGame('connectfour');
  const ps = Array.from({ length: players }, (_, i) => room.join({ name: `P${i + 1}` }));
  for (const p of ps) room.setConnected(p.id, true);
  const g = room.game;
  const msg = (p, m) => room.playerMessage(p.id, m);
  const view = (p) => room.playerView(p.id).game;
  return { room, g, ps, msg, view };
}
/** Plays columns in turn from whoever is to move. */
function play(s, cols) { for (const c of cols) s.msg(s.ps[s.g.turn], { t: 'drop', col: c }); }

test('discs fall to the lowest free square; a full column is refused', () => {
  const b = emptyBoard();
  assert.equal(landingRow(b, 3), ROWS - 1);
  b[ROWS - 1][3] = 0;
  assert.equal(landingRow(b, 3), ROWS - 2);
  for (let r = 0; r < ROWS; r++) b[r][3] = r % 2;
  assert.equal(landingRow(b, 3), -1);
});

test('four in a row wins in every direction, and three does not', () => {
  const at = (cells, seat = 0) => { const b = emptyBoard(); for (const [r, c] of cells) b[r][c] = seat; return b; };
  const across = at([[5, 0], [5, 1], [5, 2], [5, 3]]);
  assert.equal(winningLine(across, 5, 2).length, 4);
  assert.equal(winningLine(at([[5, 0], [5, 1], [5, 2]]), 5, 2), null);
  assert.equal(winningLine(at([[2, 1], [3, 1], [4, 1], [5, 1]]), 3, 1).length, 4);          // up and down
  assert.equal(winningLine(at([[5, 0], [4, 1], [3, 2], [2, 3]]), 4, 1).length, 4);          // diagonal up
  assert.equal(winningLine(at([[2, 0], [3, 1], [4, 2], [5, 3]]), 3, 1).length, 4);          // diagonal down
  assert.equal(winningLine(at([[5, 0], [5, 1], [5, 2], [5, 3], [5, 4]]), 5, 2).length, 5, 'five count too');
  assert.equal(winningLine(emptyBoard(), 0, 0), null);
});

test('two players, either starts; the game needs both; nobody else can join', () => {
  const s = setup({ players: 1 });
  assert.throws(() => s.msg(s.ps[0], { t: 'start' }), /needs 2 players/);
  const second = s.room.join({ name: 'P2' });
  s.room.setConnected(second.id, true);
  assert.throws(() => s.room.join({ name: 'P3' }), /full/);
  s.msg(second, { t: 'start' });                          // the second player may start it too
  assert.equal(s.g.phase, 'playing');
  assert.throws(() => s.msg(second, { t: 'start' }), /already under way/);
  assert.equal(s.g.publicView().maxPlayers, 2);
});

test('players take turns, only the player to move can move, and a pick shows where the disc would fall', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  assert.equal(s.g.turn, 0);
  assert.throws(() => s.msg(s.ps[1], { t: 'drop', col: 0 }), /not your move/);
  assert.throws(() => s.msg(s.ps[1], { t: 'pick', col: 0 }), /not your move/);
  s.msg(s.ps[0], { t: 'pick', col: 4 });
  assert.equal(s.g.publicView().hover, 4);
  assert.equal(s.view(s.ps[0]).me.myTurn, true);
  assert.equal(s.view(s.ps[1]).me.myTurn, false);
  s.msg(s.ps[0], { t: 'drop', col: 4 });
  let v = s.g.publicView();
  assert.equal(v.board[ROWS - 1][4], 0);
  assert.equal(v.turn, 1);
  assert.equal(v.hover, null, 'the hover clears once the disc drops');
  assert.deepEqual(v.last, { seat: 0, col: 4, row: ROWS - 1, n: 1 });
  assert.throws(() => s.msg(s.ps[1], { t: 'drop', col: 9 }), /seven columns/);
  assert.throws(() => s.msg(s.ps[1], { t: 'drop', col: -1 }), /seven columns/);
});

test('a column fills up and then refuses more discs', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  play(s, [0, 0, 0, 0, 0, 0]);
  assert.equal(landingRow(s.g.board, 0), -1);
  assert.throws(() => s.msg(s.ps[s.g.turn], { t: 'drop', col: 0 }), /full/);
  assert.throws(() => s.msg(s.ps[s.g.turn], { t: 'pick', col: 0 }), /full/);
});

test('the first to four wins, the winning squares are shown, and wins are counted over rematches (first mover alternates)', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  play(s, [0, 1, 0, 1, 0, 1, 0]);                         // Red stacks four in column 0
  let v = s.g.publicView();
  assert.equal(v.phase, 'over');
  assert.equal(v.winner, 0);
  assert.equal(v.line.length, 4);
  assert.deepEqual(v.players.map((p) => p.wins), [1, 0]);
  assert.match(v.lineText.text, /P1 wins/);
  assert.throws(() => s.msg(s.ps[1], { t: 'drop', col: 2 }), /no game to play/);
  s.msg(s.ps[1], { t: 'play-again' });                     // either player can ask
  v = s.g.publicView();
  assert.equal(v.phase, 'playing');
  assert.equal(v.turn, 1, 'Yellow moves first in the rematch');
  assert.equal(v.moves, 0);
  assert.deepEqual(v.players.map((p) => p.wins), [1, 0], 'the wins carry over');
  assert.throws(() => s.msg(s.ps[0], { t: 'play-again' }), /not over/);
});

test('a full board with no four is a draw', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  const g = s.g;
  // Build the final board directly (a legal full board with no four), then play the last disc.
  const pattern = ['0011001', '1100110', '0011001', '1100110', '0011001', '1100110'];
  const board = pattern.map((row) => row.split('').map(Number));
  // Make the position one move from full: take out the top-left disc and let the player to move drop into column 0.
  board[0][0] = null;
  g.board = board; g.moves = ROWS * COLS - 1;
  const seat = board.flat().filter((x) => x === 0).length > board.flat().filter((x) => x === 1).length ? 1 : 0;
  g.turn = seat;
  // Whatever disc is dropped last, the position has no four for it, or this test builds another pattern.
  const last = g.turn;
  board[0][0] = last;
  assert.equal(winningLine(board, 0, 0), null, 'the test pattern has no four');
  board[0][0] = null;
  s.msg(s.ps[g.turn], { t: 'drop', col: 0 });
  const v = g.publicView();
  assert.equal(v.phase, 'over');
  assert.equal(v.draw, true);
  assert.equal(v.winner, null);
  assert.match(v.lineText.text, /draw/);
});

test('ending the game goes back to the lobby and clears the wins; nobody can be removed mid-game', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  assert.throws(() => s.room.removePlayer(s.ps[0].id), /before the game starts/);
  assert.match(s.room.hostView().room.removeBlocked, /before the game starts/);
  play(s, [0, 1, 0, 1, 0, 1, 0]);
  s.msg(s.ps[1], { t: 'end-game' });
  const v = s.g.publicView();
  assert.equal(v.phase, 'lobby');
  assert.deepEqual(v.players.map((p) => p.wins), [0, 0]);
  s.room.removePlayer(s.ps[1].id);                         // fine in the lobby
  assert.equal(s.room.players.length, 1);
});

test('a host page can start, end and play again; the game survives a save and restore', () => {
  const s = setup();
  s.room.setHosts(1);
  s.room.act('start');
  play(s, [3, 3, 2, 4]);
  const saved = JSON.parse(JSON.stringify(s.g));
  const room2 = new Room({ games: GAMES, now: () => 1000, random: () => 0.5 });
  room2.chooseGame('connectfour');
  for (const p of s.ps) room2.players.push({ ...p });
  room2.game.restore(saved);
  assert.deepEqual(room2.game.publicView().board, s.g.publicView().board);
  assert.equal(room2.game.publicView().turn, s.g.publicView().turn);
  s.room.act('endGame');
  assert.equal(s.g.phase, 'lobby');
  s.room.act('start');
  play(s, [0, 1, 0, 1, 0, 1, 0]);
  s.room.act('playAgain');
  assert.equal(s.g.phase, 'playing');
});

test('the view never carries anything secret (it is the same for everyone) and the dimensions match the rules', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  const a = s.g.publicView();
  assert.equal(a.cols, COLS); assert.equal(a.rows, ROWS); assert.equal(a.connect, 4);
  assert.deepEqual(a.board, s.view(s.ps[1]).board);
});
