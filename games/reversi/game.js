// Reversi: two players take turns placing discs on an 8x8 board. A move must trap one or more of the opponent's discs
// in a straight line (across, up and down, or diagonally) between the new disc and another of your own; every trapped
// disc flips to your colour. A player with no legal move passes. When neither player can move, whoever has more discs
// wins.
//
// No host is needed. Either player starts the game, ends it (back to the lobby) and plays again; a host page, if there is
// one, can do the same. The first mover alternates with every rematch, and wins are counted across rematches.
//
// No sockets, files or real timers: everything happens when a message arrives.
import { GameError, fail, int } from '../../lib.js';
import { crown } from '../show.js';

const GAME = 'reversi';
export const NAME = 'Reversi';
export const SIZE = 8;
/** Moves into the game after which a change of leader is called out (the last 16 squares). */
export const ENDGAME = 44;
export const PLAYERS = 2;
/** The two colours: the first player to join is Black, the second White, for as long as the room lasts. */
export const DISCS = ['black', 'white'];

/** The opening position: the four centre squares, diagonally alternating. A square is null or the seat (0 or 1) of the disc on it. */
export function startBoard() {
  const b = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  const m = SIZE / 2;
  b[m - 1][m - 1] = 1; b[m][m] = 1;
  b[m - 1][m] = 0; b[m][m - 1] = 0;
  return b;
}

const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const inside = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;

/** The discs `seat` would flip by playing (row, col), as [row, col] pairs; empty when the move is not legal. */
export function flipsFor(board, row, col, seat) {
  if (!inside(row, col) || board[row][col] !== null) return [];
  const flips = [];
  for (const [dr, dc] of DIRS) {
    const run = [];
    let r = row + dr; let c = col + dc;
    while (inside(r, c) && board[r][c] === 1 - seat) { run.push([r, c]); r += dr; c += dc; }
    if (run.length && inside(r, c) && board[r][c] === seat) flips.push(...run);
  }
  return flips;
}

/** Every legal move for `seat`, as [row, col] pairs. */
export function legalMoves(board, seat) {
  const out = [];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (flipsFor(board, r, c, seat).length) out.push([r, c]);
  return out;
}

/** The discs of each colour: [black, white]. */
export function counts(board) {
  const n = [0, 0];
  for (const row of board) for (const x of row) if (x === 0 || x === 1) n[x] += 1;
  return n;
}

export class ReversiGame {
  constructor(room) {
    this.room = room;
    this.#reset();
  }

  #reset() {
    this.phase = 'lobby';          // lobby | playing | over
    this.seats = [null, null];     // player ids: Black, White (fixed when the game starts)
    this.board = startBoard();
    this.turn = 0;                 // the seat whose move it is
    this.firstMover = 0;           // who moves first this game (alternates with every rematch)
    this.hover = null;             // { row, col }: the square the player to move has picked but not placed yet
    this.last = null;              // { seat, row, col, n, flips }: the disc placed last, and what it flipped
    this.pass = null;              // { seat, n }: the player who had to pass after move n
    this.moves = 0;
    this.winner = null;            // the winning seat
    this.draw = false;
    this.games = 0;                // games finished since the lobby
    this.wins = [0, 0];            // games won by Black and White since the lobby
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
    if (players.length < PLAYERS) fail(`Reversi needs ${PLAYERS} players (there ${players.length === 1 ? 'is 1' : `are ${players.length}`})`);
    this.seats = players.slice(0, PLAYERS).map((p) => p.id);
    this.wins = [0, 0];
    this.games = 0;
    this.firstMover = 0;
    this.#begin();
  }
  #begin() {
    this.board = startBoard();
    this.room.show?.resetLead();
    this.turn = this.firstMover;
    this.hover = null; this.last = null; this.pass = null; this.moves = 0;
    this.winner = null; this.draw = false;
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
  #square(row, col) {
    const r = int(row); const c = int(col);
    if (!(r >= 0 && r < SIZE && c >= 0 && c < SIZE)) fail('Pick a square on the board');
    return [r, c];
  }
  /** The player to move taps a square: everyone sees where the disc would go (the TV marks it). */
  pick(pid, row, col) {
    if (this.phase !== 'playing') return;
    if (this.#seatOf(pid) !== this.turn) fail('It is not your move');
    const [r, c] = this.#square(row, col);
    if (!flipsFor(this.board, r, c, this.turn).length) fail('You can only play where you trap some of their discs');
    this.hover = { row: r, col: c };
    this.#changed();
  }
  /** The player to move places a disc. */
  place(pid, row, col) {
    if (this.phase !== 'playing') fail('There is no game to play right now');
    const seat = this.#seatOf(pid);
    if (seat < 0) fail('You are not playing this game');
    if (seat !== this.turn) fail('It is not your move');
    const [r, c] = this.#square(row, col);
    const flips = flipsFor(this.board, r, c, seat);
    if (!flips.length) fail('You can only play where you trap some of their discs');
    this.board[r][c] = seat;
    for (const [fr, fc] of flips) this.board[fr][fc] = seat;
    this.moves += 1;
    this.last = { seat, row: r, col: c, n: this.moves, flips: flips.map((x) => x.slice()) };
    this.hover = null; this.pass = null;
    if (legalMoves(this.board, 1 - seat).length) {
      this.turn = 1 - seat;
    } else if (legalMoves(this.board, seat).length) {
      this.pass = { seat: 1 - seat, n: this.moves };   // they have nothing to play: it stays your move
    } else {
      this.#finish();
    }
    this.#callOut(seat, r, c, flips.length);
    this.#changed();
  }
  /** The big moments of a move: a corner, a big flip, a skipped turn, the end. */
  #callOut(seat, r, c, flipped) {
    const show = this.room.show;
    if (!show) return;
    const who = (x) => this.#player(this.seats[x]);
    const p = who(seat);
    const at = 500;   // the discs turn over on the TV
    if (this.phase === 'over') {
      const [black, white] = counts(this.board);
      if (this.draw) show.say("It's a draw!", { sub: `${black} discs each`, tone: 'cool', at: 1200, sounds: ['gong', { n: 'vo-tie', at: 300 }] });
      else crown(show, [who(this.winner)].filter(Boolean), { at: 1400, sub: `${Math.max(black, white)} discs to ${Math.min(black, white)}` });
      return;
    }
    const edge = SIZE - 1;
    if ((r === 0 || r === edge) && (c === 0 || c === edge)) {
      show.say('Corner!', { sub: `**${p?.name ?? 'Someone'}** takes a corner`, color: p?.color, tone: 'gold', at, sounds: ['slam', { n: 'coins', at: 150 }] });
    } else if (flipped >= 6) {
      show.say(flipped >= 9 ? 'Mega flip!' : 'Big flip!', { sub: `**${p?.name ?? 'Someone'}** flips ${flipped} discs`, color: p?.color, tone: 'fun', at, sounds: ['whoosh', { n: 'boom', at: 200 }] });
    }
    // Who leads on discs, watched all game and called out only in the endgame, when a swing really matters.
    const n = counts(this.board);
    show.lead(this.seats.map((id, x) => ({ id, name: who(x)?.name ?? 'Someone', color: who(x)?.color, score: n[x] })), { quiet: this.moves < ENDGAME, at: at + 300 });
    if (this.pass) {
      const q = who(this.pass.seat);
      show.say('Skipped!', { sub: `**${q?.name ?? 'Someone'}** has no move`, color: q?.color, tone: 'bad', at: at + 200, sounds: ['boing'] });
    }
  }
  #finish() {
    const [black, white] = counts(this.board);
    this.games += 1;
    if (black === white) this.draw = true;
    else { this.winner = black > white ? 0 : 1; this.wins[this.winner] += 1; }
    this.phase = 'over';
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
      case 'pick': this.pick(pid, msg.row, msg.col); return undefined;
      case 'place': this.place(pid, msg.row, msg.col); return { t: 'ack', what: 'place' };
      default: return undefined;
    }
  }

  // ---------- views ----------
  #line() {
    const name = (seat) => this.#player(this.seats[seat])?.name ?? 'Someone';
    switch (this.phase) {
      case 'lobby': {
        const n = this.room.players.length;
        return n < PLAYERS ? { text: 'Waiting for players', next: `Reversi is for ${PLAYERS} players` } : { text: 'Ready to play', next: 'Either player presses Start on their phone' };
      }
      case 'playing': {
        const passed = this.pass ? `${name(this.pass.seat)} had no move and passed. ` : '';
        return { text: `${name(this.turn)}’s move`, next: `${passed}${this.hover ? 'The disc is marked: place it!' : 'Pick a square on your phone'}` };
      }
      default: return this.draw ? { text: 'It’s a draw!', next: 'Same number of discs' } : { text: `${name(this.winner)} wins!`, next: 'The most discs' };
    }
  }
  /** Everything is public: there are no secrets in Reversi. */
  publicView() {
    const players = this.phase === 'lobby'
      ? this.room.players.map((p, i) => ({ p, seat: i }))
      : this.seats.map((id, seat) => ({ p: this.#player(id), seat }));
    const n = counts(this.board);
    const playing = this.phase === 'playing';
    return {
      game: GAME, scoreFormat: 'none', lobbyTitle: NAME,
      phase: this.phase, status: this.phase,
      minPlayers: PLAYERS, maxPlayers: PLAYERS, hosted: this.room.hosts > 0,
      size: SIZE,
      players: players.filter((x) => x.p).map(({ p, seat }) => ({ id: p.id, name: p.name, color: p.color, disc: DISCS[seat] ?? DISCS[1], seat, connected: this.room.connected.has(p.id), wins: this.wins[seat] ?? 0, discs: n[seat] ?? 0 })),
      board: this.board.map((row) => row.slice()),
      turn: playing ? this.turn : null,
      firstMover: this.phase === 'lobby' ? null : this.firstMover,
      legal: playing ? legalMoves(this.board, this.turn) : [],
      hover: playing && this.hover ? { ...this.hover, flips: flipsFor(this.board, this.hover.row, this.hover.col, this.turn) } : null,
      last: this.last ? { ...this.last, flips: this.last.flips.map((x) => x.slice()) } : null,
      pass: playing && this.pass ? { ...this.pass } : null,
      moves: this.moves, games: this.games, counts: n,
      winner: this.phase === 'over' ? this.winner : null,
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
    return { phase: this.phase, seats: this.seats, board: this.board, turn: this.turn, firstMover: this.firstMover, hover: this.hover, last: this.last, pass: this.pass, moves: this.moves, winner: this.winner, draw: this.draw, games: this.games, wins: this.wins };
  }
  restore(data) {
    this.#reset();
    this.phase = ['lobby', 'playing', 'over'].includes(data.phase) ? data.phase : 'lobby';
    this.seats = Array.isArray(data.seats) ? data.seats.slice(0, 2) : [null, null];
    const ok = Array.isArray(data.board) && data.board.length === SIZE && data.board.every((r) => Array.isArray(r) && r.length === SIZE);
    this.board = ok ? data.board.map((r) => r.map((x) => (x === 0 || x === 1 ? x : null))) : startBoard();
    this.turn = data.turn === 1 ? 1 : 0; this.firstMover = data.firstMover === 1 ? 1 : 0;
    this.hover = data.hover && Number.isInteger(data.hover.row) && Number.isInteger(data.hover.col) ? { row: data.hover.row, col: data.hover.col } : null;
    this.last = data.last && Array.isArray(data.last.flips) ? data.last : null;
    this.pass = data.pass ?? null; this.moves = int(data.moves) || 0;
    this.winner = data.winner === 0 || data.winner === 1 ? data.winner : null;
    this.draw = !!data.draw; this.games = int(data.games) || 0;
    this.wins = Array.isArray(data.wins) ? [int(data.wins[0]) || 0, int(data.wins[1]) || 0] : [0, 0];
    if (!ok && this.phase !== 'lobby') this.phase = 'lobby';
  }
}
