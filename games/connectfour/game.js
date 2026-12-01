// Connect Four: two players take turns dropping a disc into one of seven columns; the discs fall to the lowest free
// square. The first to get four of their own in a row (across, up and down, or on a diagonal) wins; a full board is a draw.
//
// No host is needed. Either player starts the game, ends it (back to the lobby) and plays again; a host page, if there is
// one, can do the same. The first mover alternates with every rematch, and wins are counted across rematches.
//
// No sockets, files or real timers: everything happens when a message arrives.
import { GameError, fail, int } from '../../lib.js';
import { crown } from '../show.js';

const GAME = 'connectfour';
export const NAME = 'Connect Four';
export const COLS = 7;
export const ROWS = 6;
export const CONNECT = 4;
export const PLAYERS = 2;
/** The two discs: the first player to join is Red, the second Yellow, for as long as the room lasts. */
export const DISCS = ['red', 'yellow'];

/** An empty board: ROWS rows of COLS squares, row 0 at the top. A square is null or the seat (0 or 1) of the disc in it. */
export const emptyBoard = () => Array.from({ length: ROWS }, () => Array(COLS).fill(null));

/** The row a disc dropped into `col` lands on (the lowest empty square), or -1 when the column is full. */
export function landingRow(board, col) {
  for (let r = ROWS - 1; r >= 0; r--) if (board[r][col] === null) return r;
  return -1;
}

const DIRECTIONS = [[0, 1], [1, 0], [1, 1], [1, -1]];
/**
 * The winning line through (row, col), or null: every square of the run of four or more discs of the same seat that
 * passes through that square, as [row, col] pairs.
 */
export function winningLine(board, row, col) {
  const seat = board[row][col];
  if (seat === null) return null;
  for (const [dr, dc] of DIRECTIONS) {
    const line = [[row, col]];
    for (const sign of [1, -1]) {
      let r = row + dr * sign; let c = col + dc * sign;
      while (r >= 0 && r < ROWS && c >= 0 && c < COLS && board[r][c] === seat) {
        line.push([r, c]);
        r += dr * sign; c += dc * sign;
      }
    }
    if (line.length >= CONNECT) return line.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  }
  return null;
}

/** The columns where `seat` would win with its next disc. */
export function winningColumns(board, seat) {
  const cols = [];
  for (let c = 0; c < COLS; c++) {
    const r = landingRow(board, c);
    if (r < 0) continue;
    board[r][c] = seat;
    if (winningLine(board, r, c)) cols.push(c);
    board[r][c] = null;
  }
  return cols;
}

export class ConnectFourGame {
  constructor(room) {
    this.room = room;
    this.#reset();
  }

  #reset() {
    this.phase = 'lobby';          // lobby | playing | over
    this.seats = [null, null];     // player ids: Red, Yellow (fixed when the game starts)
    this.board = emptyBoard();
    this.turn = 0;                 // the seat whose move it is
    this.firstMover = 0;           // who moves first this game (alternates with every rematch)
    this.hover = null;             // the column the player to move has picked but not dropped yet
    this.last = null;              // { seat, col, row, n }: the disc that fell last
    this.moves = 0;
    this.winner = null;            // the winning seat
    this.line = null;              // the four (or more) winning squares
    this.draw = false;
    this.games = 0;                // games finished since the lobby
    this.wins = [0, 0];            // games won by Red and Yellow since the lobby
  }
  #changed() { this.room.changed(); }
  #seatOf(pid) { return this.seats.indexOf(pid); }
  #player(id) { return this.room.players.find((p) => p.id === id) ?? null; }

  // ---------- the room's side of the contract ----------
  inProgress() { return this.phase !== 'lobby'; }
  /** The two players are the game: nobody can be removed once it has started. */
  removeBlocked() { return this.phase === 'lobby' ? null : 'Players can only be removed before the game starts (end the game first)'; }
  playerRemoved() { /* only possible in the lobby */ }

  // ---------- starting, ending, playing again ----------
  start() {
    if (this.phase !== 'lobby') fail('The game is already under way');
    const players = this.room.players;
    if (players.length < PLAYERS) fail(`Connect Four needs ${PLAYERS} players (there ${players.length === 1 ? 'is 1' : `are ${players.length}`})`);
    this.seats = players.slice(0, PLAYERS).map((p) => p.id);
    this.wins = [0, 0];
    this.games = 0;
    this.firstMover = 0;
    this.#begin();
  }
  #begin() {
    this.board = emptyBoard();
    this.turn = this.firstMover;
    this.hover = null; this.last = null; this.moves = 0;
    this.winner = null; this.line = null; this.draw = false;
    this.phase = 'playing';
    this.#changed();
  }
  /** Back to the lobby: the board is cleared and the wins start from nothing. */
  endGame() {
    this.#reset();
    this.room.resetScores();
    this.#changed();
  }
  /** Another game with the same two players. Whoever moved second last time moves first. */
  playAgain() {
    if (this.phase !== 'over') fail('The game is not over yet');
    this.firstMover = 1 - this.firstMover;
    this.#begin();
  }

  // ---------- moves ----------
  /** The player to move taps a column: everyone sees where the disc would fall (the TV shows it hovering). */
  pick(pid, col) {
    if (this.phase !== 'playing') return;
    if (this.#seatOf(pid) !== this.turn) fail('It is not your move');
    const c = int(col);
    if (!(c >= 0 && c < COLS)) fail('Pick one of the seven columns');
    if (landingRow(this.board, c) < 0) fail('That column is full');
    this.hover = c;
    this.#changed();
  }
  /** The player to move drops a disc into a column. */
  drop(pid, col) {
    if (this.phase !== 'playing') fail('There is no game to play right now');
    const seat = this.#seatOf(pid);
    if (seat < 0) fail('You are not playing this game');
    if (seat !== this.turn) fail('It is not your move');
    const c = int(col);
    if (!(c >= 0 && c < COLS)) fail('Pick one of the seven columns');
    const row = landingRow(this.board, c);
    if (row < 0) fail('That column is full: pick another');
    const threats = winningColumns(this.board, 1 - seat);   // where the other player could have won next
    this.board[row][c] = seat;
    this.moves += 1;
    this.last = { seat, col: c, row, n: this.moves };
    this.hover = null;
    const line = winningLine(this.board, row, c);
    if (line) {
      this.winner = seat; this.line = line;
      this.wins[seat] += 1; this.games += 1;
      this.phase = 'over';
    } else if (this.moves >= ROWS * COLS) {
      this.draw = true; this.games += 1;
      this.phase = 'over';
    } else {
      this.turn = 1 - seat;
    }
    this.#callOut(seat, c, threats);
    this.#changed();
  }

  /** The big moments of a drop: four in a row, a draw, a block just in time, two ways to win at once. */
  #callOut(seat, col, threats) {
    const show = this.room.show;
    if (!show) return;
    const who = (x) => this.#player(this.seats[x]);
    const p = who(seat);
    const at = 550;   // the disc lands on the TV
    if (this.phase === 'over') {
      if (this.draw) show.say("It's a draw!", { sub: 'The board is full', tone: 'cool', at: 900, sounds: ['gong', { n: 'vo-tie', at: 300 }] });
      else crown(show, [p].filter(Boolean), { at: 1400, sub: 'Four in a row!' });
      return;
    }
    const next = winningColumns(this.board, seat);
    if (next.length >= 2) {
      show.say('Double threat!', { sub: `**${p?.name ?? 'Someone'}** has two ways to win`, color: p?.color, tone: 'hot', at, sounds: ['heartbeat', { n: 'slam', at: 100 }] });
    } else if (threats.includes(col)) {
      show.say('Blocked!', { sub: `**${p?.name ?? 'Someone'}** stops four in a row`, color: p?.color, tone: 'cool', at, sounds: ['slam', { n: 'clap', at: 250 }] });
    }
  }

  // ---------- who may do what ----------
  /** Host page and TV actions. */
  act(action) {
    switch (action) {
      case 'start': return this.start();
      case 'endGame': return this.endGame();
      case 'playAgain': return this.playAgain();
      default: throw new GameError(`Unknown action ${action}`);
    }
  }
  /** A message from a phone: either player may start, end and play again (no host to ask). */
  onPlayer(player, msg) {
    const pid = player.id;
    switch (msg.t) {
      case 'start': this.start(); return undefined;
      case 'end-game': this.endGame(); return undefined;
      case 'play-again': this.playAgain(); return undefined;
      case 'pick': this.pick(pid, msg.col); return undefined;
      case 'drop': this.drop(pid, msg.col); return { t: 'ack', what: 'drop' };
      default: return undefined;
    }
  }

  // ---------- views ----------
  #line() {
    const name = (seat) => this.#player(this.seats[seat])?.name ?? 'Someone';
    switch (this.phase) {
      case 'lobby': {
        const n = this.room.players.length;
        return n < PLAYERS ? { text: 'Waiting for players', next: `Connect Four is for ${PLAYERS} players` } : { text: 'Ready to play', next: 'Either player presses Start on their phone' };
      }
      case 'playing': return { text: `${name(this.turn)}’s move`, next: `Four in a row wins. ${this.hover !== null ? 'The disc is hovering: drop it!' : 'Pick a column on your phone'}` };
      default: return this.draw ? { text: 'It’s a draw!', next: 'The board is full' } : { text: `${name(this.winner)} wins!`, next: 'Four in a row' };
    }
  }
  /** Everything is public: there are no secrets in Connect Four. */
  publicView() {
    const players = this.phase === 'lobby'
      ? this.room.players.map((p, i) => ({ p, seat: i }))
      : this.seats.map((id, seat) => ({ p: this.#player(id), seat }));
    return {
      game: GAME, scoreFormat: 'none', lobbyTitle: NAME,
      phase: this.phase, status: this.phase,
      minPlayers: PLAYERS, maxPlayers: PLAYERS, hosted: this.room.hosts > 0,
      cols: COLS, rows: ROWS, connect: CONNECT,
      players: players.filter((x) => x.p).map(({ p, seat }) => ({ id: p.id, name: p.name, color: p.color, disc: DISCS[seat] ?? DISCS[1], seat, connected: this.room.connected.has(p.id), wins: this.wins[seat] ?? 0 })),
      board: this.board.map((row) => row.slice()),
      turn: this.phase === 'playing' ? this.turn : null,
      firstMover: this.phase === 'lobby' ? null : this.firstMover,
      hover: this.phase === 'playing' ? this.hover : null,
      last: this.last ? { ...this.last } : null,
      moves: this.moves, games: this.games,
      winner: this.phase === 'over' ? this.winner : null,
      line: this.phase === 'over' && this.line ? this.line.map((x) => x.slice()) : null,
      draw: this.phase === 'over' ? this.draw : false,
      lineText: this.#line(),
    };
  }
  /** A phone: the shared view, and which seat this player is (and whether it is their move). */
  playerView(player) {
    const v = this.publicView();
    const seat = this.#seatOf(player.id);
    v.me = { id: player.id, seat: this.phase === 'lobby' ? this.room.players.findIndex((p) => p.id === player.id) : seat, myTurn: this.phase === 'playing' && seat === this.turn, playing: this.phase === 'lobby' || seat >= 0 };
    return v;
  }
  hostView() { return this.publicView(); }

  // ---------- saving ----------
  toJSON() {
    return { phase: this.phase, seats: this.seats, board: this.board, turn: this.turn, firstMover: this.firstMover, hover: this.hover, last: this.last, moves: this.moves, winner: this.winner, line: this.line, draw: this.draw, games: this.games, wins: this.wins };
  }
  restore(data) {
    this.#reset();
    this.phase = ['lobby', 'playing', 'over'].includes(data.phase) ? data.phase : 'lobby';
    this.seats = Array.isArray(data.seats) ? data.seats.slice(0, 2) : [null, null];
    const ok = Array.isArray(data.board) && data.board.length === ROWS && data.board.every((r) => Array.isArray(r) && r.length === COLS);
    this.board = ok ? data.board.map((r) => r.map((x) => (x === 0 || x === 1 ? x : null))) : emptyBoard();
    this.turn = data.turn === 1 ? 1 : 0; this.firstMover = data.firstMover === 1 ? 1 : 0;
    this.hover = Number.isInteger(data.hover) ? data.hover : null;
    this.last = data.last ?? null; this.moves = int(data.moves) || 0;
    this.winner = data.winner === 0 || data.winner === 1 ? data.winner : null;
    this.line = Array.isArray(data.line) ? data.line : null; this.draw = !!data.draw; this.games = int(data.games) || 0;
    this.wins = Array.isArray(data.wins) ? [int(data.wins[0]) || 0, int(data.wins[1]) || 0] : [0, 0];
    if (!ok && this.phase !== 'lobby') this.phase = 'lobby';
  }
}
