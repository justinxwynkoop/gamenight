// Guess Who: a board of 24 faces. Each of the two players is secretly dealt one of them. They take turns asking the other
// a yes or no question OUT LOUD (they are in the same room), flip down the faces on their own board that the answer rules
// out, and, when they think they know, name the other player's face. A right guess wins; a wrong one loses.
//
// The secrets: the TV and the host page only ever see the board, whose turn it is and how many faces each player still has
// standing (never which). A phone also sees its own secret face and which faces it has flipped down. The secret faces are
// only in a view once the game is over. A player's flipped-down faces are kept here (so a reload keeps them) and are
// private to that phone.
//
// No host is needed. Either player starts, ends and plays again; a host page, if there is one, can do the same. The first
// to ask alternates with every rematch, and wins are counted across rematches.
//
// No sockets, files or real timers: everything happens when a message arrives.
import { GameError, fail, int } from '../../lib.js';
import { crown } from '../show.js';
import { boardFor, CHARACTERS, COUNT, dealPhotos, PHOTO_COUNT, ROUND_PHOTOS } from './characters.js';

const GAME = 'guesswho';
export const NAME = 'Guess Who';
export const PLAYERS = 2;

const characterView = (c) => ({ ...c });

export class GuessWhoGame {
  constructor(room) {
    this.room = room;
    this.photos = CHARACTERS.map((card) => card.id);
    this.seen = [];                // portraits already dealt in this room, so rounds keep bringing new faces
    this.#reset();
  }

  #reset() {
    this.phase = 'lobby';          // lobby | playing | over
    this.seats = [null, null];     // player ids (fixed when the game starts)
    this.secret = [null, null];    // each player's secret face (a character id)
    this.down = [new Set(), new Set()];   // the faces each player has flipped down
    this.turn = 0;                 // the seat whose turn it is to ask
    this.firstMover = 0;           // who asks first this game (alternates with every rematch)
    this.turns = 0;                // turns finished this game
    this.last = null;              // { seat, guess, correct, n }: the guess that ended the game
    this.winner = null;
    this.games = 0;                // games finished since the lobby
    this.wins = [0, 0];
  }
  #changed() { this.room.changed(); }
  #seatOf(pid) { return this.seats.indexOf(pid); }
  #player(id) { return this.room.players.find((p) => p.id === id) ?? null; }
  #left(seat) { return COUNT - this.down[seat].size; }

  // ---------- the room's side of the contract ----------
  inProgress() { return this.phase !== 'lobby'; }
  /** The two players are the game: nobody can be removed once it has started. */
  removeBlocked() { return this.phase === 'lobby' ? null : 'Players can only be removed before the game starts (end the game first)'; }
  playerRemoved() { /* only possible in the lobby */ }

  // ---------- starting, ending, playing again ----------
  start() {
    if (this.phase !== 'lobby') fail('The game is already under way');
    const players = this.room.players;
    if (players.length < PLAYERS) fail(`Guess Who needs ${PLAYERS} players (there ${players.length === 1 ? 'is 1' : `are ${players.length}`})`);
    this.seats = players.slice(0, PLAYERS).map((p) => p.id);
    this.wins = [0, 0];
    this.games = 0;
    this.firstMover = 0;
    this.#begin();
  }
  /** Deal each player a different secret face and start asking. */
  #begin() {
    const a = Math.min(COUNT - 1, Math.floor(this.room.rng() * COUNT));
    let b = Math.min(COUNT - 2, Math.floor(this.room.rng() * (COUNT - 1)));
    if (b >= a) b += 1;
    this.secret = [a, b];
    // Never repeat a face until the whole pool has been shown in this room; the board nobody has dealt yet is no history.
    const next = dealPhotos(this.seen.length ? this.photos : [], this.room.rng, ROUND_PHOTOS, COUNT, this.seen);
    const shown = new Set([...this.seen, ...next]);
    this.seen = ROUND_PHOTOS.every((n) => shown.has(n)) ? [...next] : [...shown];
    this.photos = next;
    this.down = [new Set(), new Set()];
    this.turn = this.firstMover;
    this.turns = 0; this.last = null; this.winner = null;
    this.phase = 'playing';
    const show = this.room.show;
    const p = this.#player(this.seats[this.turn]);
    if (show) show.say('Guess Who!', { sub: `**${p?.name ?? 'Someone'}** asks first`, color: p?.color, tone: 'cool', at: 300, sounds: ['gong', { n: 'vo-begin', at: 400 }] });
    this.#changed();
  }
  /** Back to the lobby: the board is cleared and the wins start from nothing. */
  endGame() {
    this.#reset();
    this.room.resetScores();
    this.#changed();
  }
  /** Another game with the same two players. Whoever asked second last time asks first. */
  playAgain() {
    if (this.phase !== 'over') fail('The game is not over yet');
    this.firstMover = 1 - this.firstMover;
    this.#begin();
  }

  // ---------- playing ----------
  #check(pid) {
    if (this.phase !== 'playing') fail('There is no game to play right now');
    const seat = this.#seatOf(pid);
    if (seat < 0) fail('You are not playing this game');
    return seat;
  }
  #face(id) {
    const n = int(id);
    if (!Number.isInteger(n) || n < 0 || n >= COUNT) fail('That face is not on the board');
    return n;
  }
  /** Flip a face down (it is out) or back up on a player's own board. Allowed at any time, even out of turn. */
  flip(pid, id) {
    const seat = this.#check(pid);
    const face = this.#face(id);
    if (this.down[seat].has(face)) this.down[seat].delete(face);
    else this.down[seat].add(face);
    this.#changed();
  }
  /** Flip every face back up. */
  reset(pid) {
    const seat = this.#check(pid);
    this.down[seat] = new Set();
    this.#changed();
  }
  /** The player whose turn it is has asked their question and heard the answer: the other player's turn. */
  endTurn(pid) {
    const seat = this.#check(pid);
    if (seat !== this.turn) fail('It is not your turn');
    this.turns += 1;
    this.turn = 1 - seat;
    this.#changed();
  }
  /** The player whose turn it is names the other player's face. Right wins the game; wrong loses it. */
  guess(pid, id) {
    const seat = this.#check(pid);
    if (seat !== this.turn) fail('It is not your turn');
    const face = this.#face(id);
    const correct = this.secret[1 - seat] === face;
    this.winner = correct ? seat : 1 - seat;
    this.wins[this.winner] += 1;
    this.games += 1;
    this.last = { seat, guess: face, correct, n: this.turns + 1 };
    this.phase = 'over';
    this.#callOut(seat, face, correct);
    this.#changed();
  }

  /** The name on a slot of this round's board: the first name of the person dealt there. */
  #faceName(slot) {
    return boardFor(this.photos)[slot].name;
  }

  #callOut(seat, face, correct) {
    const show = this.room.show;
    if (!show) return;
    const guesser = this.#player(this.seats[seat]);
    const winner = this.#player(this.seats[this.winner]);
    const named = this.#faceName(face);
    if (!correct) show.say('Oh no!', { sub: `**${guesser?.name ?? 'Someone'}** guessed ${named}: wrong`, color: guesser?.color, tone: 'hot', at: 600, sounds: ['slam'] });
    crown(show, [winner].filter(Boolean), { at: correct ? 900 : 2400, sub: correct ? `**${guesser?.name ?? 'Someone'}** guessed ${named}` : `**${winner?.name ?? 'Someone'}** wins` });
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
      case 'flip': this.flip(pid, msg.id); return undefined;
      case 'reset': this.reset(pid); return undefined;
      case 'end-turn': this.endTurn(pid); return { t: 'ack', what: 'end-turn' };
      case 'guess': this.guess(pid, msg.id); return { t: 'ack', what: 'guess' };
      default: return undefined;
    }
  }

  // ---------- views ----------
  #line() {
    const name = (seat) => this.#player(this.seats[seat])?.name ?? 'Someone';
    switch (this.phase) {
      case 'lobby': {
        const n = this.room.players.length;
        return n < PLAYERS ? { text: 'Waiting for players', next: `Guess Who is for ${PLAYERS} players` } : { text: 'Ready to play', next: 'Either player presses Start on their phone' };
      }
      case 'playing': return { text: `${name(this.turn)} to ask`, next: 'Ask a yes or no question out loud' };
      default: {
        const l = this.last;
        return { text: `${name(this.winner)} wins!`, next: l?.correct ? `${name(l.seat)} guessed ${this.#faceName(l.guess)}` : `${name(l.seat)} guessed ${this.#faceName(l.guess)}: wrong` };
      }
    }
  }
  /** Everything the TV and the host page may see: the board, whose turn it is, how many faces each player has left. */
  publicView() {
    const players = this.phase === 'lobby'
      ? this.room.players.map((p, i) => ({ p, seat: i }))
      : this.seats.map((id, seat) => ({ p: this.#player(id), seat }));
    const over = this.phase === 'over';
    return {
      game: GAME, scoreFormat: 'none', lobbyTitle: NAME,
      phase: this.phase, status: this.phase,
      minPlayers: PLAYERS, maxPlayers: PLAYERS, hosted: this.room.hosts > 0,
      board: boardFor(this.photos).map(characterView),
      players: players.filter((x) => x.p).map(({ p, seat }) => ({ id: p.id, name: p.name, color: p.color, seat, connected: this.room.connected.has(p.id), wins: this.wins[seat] ?? 0, left: this.phase === 'lobby' ? COUNT : this.#left(seat) })),
      turn: this.phase === 'playing' ? this.turn : null,
      firstMover: this.phase === 'lobby' ? null : this.firstMover,
      turns: this.turns, games: this.games,
      // Once the game is over everything is shown: both secret faces and the guess.
      secrets: over ? [...this.secret] : null,
      last: over && this.last ? { ...this.last } : null,
      winner: over ? this.winner : null,
      lineText: this.#line(),
    };
  }
  /** A phone: the shared view, which seat this player is, whether it is their turn, their own secret face and flipped faces. */
  playerView(player) {
    const v = this.publicView();
    const seat = this.#seatOf(player.id);
    const playing = this.phase !== 'lobby' && seat >= 0;
    v.me = {
      id: player.id,
      seat: this.phase === 'lobby' ? this.room.players.findIndex((p) => p.id === player.id) : seat,
      myTurn: this.phase === 'playing' && seat === this.turn,
      playing: this.phase === 'lobby' || seat >= 0,
      secret: playing ? this.secret[seat] : null,
      down: playing ? [...this.down[seat]].sort((a, b) => a - b) : [],
    };
    return v;
  }
  hostView() { return this.publicView(); }

  // ---------- saving ----------
  toJSON() {
    return { phase: this.phase, photos: [...this.photos], seen: [...this.seen], seats: this.seats, secret: this.secret, down: this.down.map((s) => [...s]), turn: this.turn, firstMover: this.firstMover, turns: this.turns, last: this.last, winner: this.winner, games: this.games, wins: this.wins };
  }
  restore(data) {
    this.#reset();
    this.photos = CHARACTERS.map((card) => card.id);
    if (Array.isArray(data.photos) && data.photos.length === COUNT
        && new Set(data.photos).size === COUNT
        && data.photos.every((n) => Number.isInteger(n) && n >= 0 && n < PHOTO_COUNT)) {
      this.photos = [...data.photos];
    }
    const seen = Array.isArray(data.seen) ? data.seen.filter((n) => Number.isInteger(n) && n >= 0 && n < PHOTO_COUNT) : [];
    this.seen = [...new Set(seen)];
    this.phase = ['lobby', 'playing', 'over'].includes(data.phase) ? data.phase : 'lobby';
    this.seats = Array.isArray(data.seats) ? data.seats.slice(0, 2) : [null, null];
    const face = (n) => (Number.isInteger(n) && n >= 0 && n < COUNT ? n : null);
    this.secret = Array.isArray(data.secret) ? [face(data.secret[0]), face(data.secret[1])] : [null, null];
    const downs = (l) => new Set((Array.isArray(l) ? l : []).map(face).filter((n) => n !== null));
    this.down = Array.isArray(data.down) ? [downs(data.down[0]), downs(data.down[1])] : [new Set(), new Set()];
    this.turn = data.turn === 1 ? 1 : 0; this.firstMover = data.firstMover === 1 ? 1 : 0;
    this.turns = int(data.turns) || 0;
    this.last = data.last && face(data.last.guess) !== null ? { seat: data.last.seat === 1 ? 1 : 0, guess: face(data.last.guess), correct: !!data.last.correct, n: int(data.last.n) || 0 } : null;
    this.winner = data.winner === 0 || data.winner === 1 ? data.winner : null;
    this.games = int(data.games) || 0;
    this.wins = Array.isArray(data.wins) ? [int(data.wins[0]) || 0, int(data.wins[1]) || 0] : [0, 0];
    // A game saved half-way without its secret faces can only start again.
    if (this.phase !== 'lobby' && (this.secret[0] === null || this.secret[1] === null)) this.phase = 'lobby';
    if (this.phase === 'over' && (this.winner === null || !this.last)) this.phase = 'lobby';
  }
}
