// Battleship: two players each hide a fleet of five ships on their own 10 x 10 grid of sea, then take turns firing at a
// square of the other player's grid. A shot is a miss, a hit, or a hit that sinks the ship (which is then named). The
// first to sink the whole fleet wins.
//
// The fleets are secret. The TV and the host page only ever see the shots on each grid and the ships that have been
// sunk (and, once the game is over, where everything was); each phone also sees its own fleet (playerView). Nothing
// about the other player's fleet is in any other view.
//
// No host is needed. Either player starts the game, ends it (back to the lobby) and plays again; a host page, if there
// is one, can do the same. The first shooter alternates with every rematch, and wins are counted across rematches.
//
// No sockets, files or real timers: everything happens when a message arrives.
import { GameError, fail, int } from '../../lib.js';
import { crown } from '../show.js';

const GAME = 'battleship';
export const NAME = 'Battleship';
export const SIZE = 10;
export const PLAYERS = 2;
/** The fleet each player hides: the same five ships for both. */
export const SHIPS = [
  { name: 'Carrier', size: 5 },
  { name: 'Battleship', size: 4 },
  { name: 'Cruiser', size: 3 },
  { name: 'Submarine', size: 3 },
  { name: 'Destroyer', size: 2 },
];
const DIRS = ['h', 'v'];

/** The squares a ship of `size` covers when its first square is (r, c): along the row ('h') or down the column ('v'). */
export function shipCells(size, r, c, dir) {
  return Array.from({ length: size }, (_, i) => (dir === 'v' ? [r + i, c] : [r, c + i]));
}
const inBoard = (r, c) => Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < SIZE && c >= 0 && c < SIZE;
const key = (r, c) => `${r},${c}`;

/**
 * A fleet a player has proposed, checked: `[{ name, r, c, dir }]`, every ship of SHIPS exactly once, all on the grid, none
 * on top of another (touching is fine). Returns the fleet as `[{ name, size, r, c, dir, cells }]` in SHIPS order, or
 * throws a GameError that says what is wrong.
 */
export function checkFleet(list) {
  if (!Array.isArray(list) || list.length !== SHIPS.length) fail(`Place all ${SHIPS.length} ships`);
  const used = new Set();
  const out = [];
  for (const def of SHIPS) {
    const want = list.filter((s) => s && s.name === def.name);
    if (want.length !== 1) fail(`Place the ${def.name} once`);
    const r = int(want[0].r); const c = int(want[0].c);
    const dir = DIRS.includes(want[0].dir) ? want[0].dir : null;
    if (!dir || !inBoard(r, c)) fail(`The ${def.name} is not on the grid`);
    const cells = shipCells(def.size, r, c, dir);
    for (const [cr, cc] of cells) {
      if (!inBoard(cr, cc)) fail(`The ${def.name} hangs off the edge of the grid`);
      if (used.has(key(cr, cc))) fail(`The ${def.name} is on top of another ship`);
    }
    for (const [cr, cc] of cells) used.add(key(cr, cc));
    out.push({ name: def.name, size: def.size, r, c, dir, cells });
  }
  return out;
}

/** A fleet placed at random (for the phone's Random button, and for tests). `rng` returns a number in [0, 1). */
export function randomFleet(rng = Math.random) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const used = new Set();
    const fleet = [];
    let ok = true;
    for (const def of SHIPS) {
      let placed = null;
      for (let tries = 0; tries < 200 && !placed; tries++) {
        const dir = rng() < 0.5 ? 'h' : 'v';
        const r = Math.floor(rng() * SIZE); const c = Math.floor(rng() * SIZE);
        const cells = shipCells(def.size, r, c, dir);
        if (cells.every(([cr, cc]) => inBoard(cr, cc) && !used.has(key(cr, cc)))) placed = { name: def.name, size: def.size, r, c, dir, cells };
      }
      if (!placed) { ok = false; break; }
      for (const [cr, cc] of placed.cells) used.add(key(cr, cc));
      fleet.push(placed);
    }
    if (ok) return fleet;
  }
  fail('Could not place the fleet');
  return [];
}

/** What the clients are told about a ship: where it is, never whether it has been hit. */
const shipView = (s) => ({ name: s.name, size: s.size, r: s.r, c: s.c, dir: s.dir });
const emptyGrid = () => Array.from({ length: SIZE }, () => Array(SIZE).fill(null));

export class BattleshipGame {
  constructor(room) {
    this.room = room;
    this.#reset();
  }

  #reset() {
    this.phase = 'lobby';          // lobby | placing | playing | over
    this.seats = [null, null];     // player ids (fixed when the game starts)
    this.fleets = [null, null];    // each player's hidden fleet, once they have placed it (that is what "ready" means)
    this.shots = [[], []];         // shots[seat]: what that player has fired: { r, c, result: 'miss'|'hit'|'sunk', ship, n }
    this.turn = 0;                 // the seat whose shot it is
    this.firstMover = 0;           // who shoots first this game (alternates with every rematch)
    this.hover = null;             // { r, c }: the square the shooter has picked but not fired at yet
    this.last = null;              // { seat, r, c, result, ship, n }: the shot fired last
    this.moves = 0;                // shots fired this game
    this.winner = null;
    this.games = 0;                // games finished since the lobby
    this.wins = [0, 0];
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
    if (players.length < PLAYERS) fail(`Battleship needs ${PLAYERS} players (there ${players.length === 1 ? 'is 1' : `are ${players.length}`})`);
    this.seats = players.slice(0, PLAYERS).map((p) => p.id);
    this.wins = [0, 0];
    this.games = 0;
    this.firstMover = 0;
    this.#begin();
  }
  #begin() {
    this.fleets = [null, null];
    this.shots = [[], []];
    this.turn = this.firstMover;
    this.hover = null; this.last = null; this.moves = 0; this.winner = null;
    this.phase = 'placing';
    this.#changed();
  }
  /** Back to the lobby: the sea is cleared and the wins start from nothing. */
  endGame() {
    this.#reset();
    this.room.resetScores();
    this.#changed();
  }
  /** Another game with the same two players. Whoever shot second last time shoots first. */
  playAgain() {
    if (this.phase !== 'over') fail('The game is not over yet');
    this.firstMover = 1 - this.firstMover;
    this.#begin();
  }

  // ---------- placing the fleet ----------
  /** A player has hidden their fleet. When both have, the shooting starts. */
  place(pid, ships) {
    if (this.phase !== 'placing') fail('The fleets are placed already');
    const seat = this.#seatOf(pid);
    if (seat < 0) fail('You are not playing this game');
    this.fleets[seat] = checkFleet(ships);
    if (this.fleets[0] && this.fleets[1]) {
      this.phase = 'playing';
      this.turn = this.firstMover;
      this.#startShow();
    }
    this.#changed();
  }
  /** Take the fleet back to move it (only until the other player is ready too: then the shooting has started). */
  unplace(pid) {
    if (this.phase !== 'placing') fail('The shooting has started: the fleets cannot change now');
    const seat = this.#seatOf(pid);
    if (seat < 0) fail('You are not playing this game');
    this.fleets[seat] = null;
    this.#changed();
  }
  #startShow() {
    const show = this.room.show;
    if (!show) return;
    const p = this.#player(this.seats[this.turn]);
    show.say('Battle stations!', { sub: `**${p?.name ?? 'Someone'}** fires first`, color: p?.color, tone: 'cool', at: 300, sounds: ['gong', { n: 'vo-begin', at: 400 }] });
  }

  // ---------- shooting ----------
  /** The player to move taps a square of the other grid: everyone sees where the shot would land (the TV shows a crosshair). */
  pick(pid, r, c) {
    if (this.phase !== 'playing') return;
    const seat = this.#seatOf(pid);
    if (seat !== this.turn) fail('It is not your turn');
    const row = int(r); const col = int(c);
    if (!inBoard(row, col)) fail('Pick a square on the grid');
    if (this.shots[seat].some((s) => s.r === row && s.c === col)) fail('You already fired at that square');
    this.hover = { r: row, c: col };
    this.#changed();
  }
  /** The player to move fires at a square of the other player's grid. */
  fire(pid, r, c) {
    if (this.phase !== 'playing') fail('There is no game to play right now');
    const seat = this.#seatOf(pid);
    if (seat < 0) fail('You are not playing this game');
    if (seat !== this.turn) fail('It is not your turn');
    const row = int(r); const col = int(c);
    if (!inBoard(row, col)) fail('Pick a square on the grid');
    const mine = this.shots[seat];
    if (mine.some((s) => s.r === row && s.c === col)) fail('You already fired at that square: pick another');
    const target = this.fleets[1 - seat];
    const ship = target.find((s) => s.cells.some(([cr, cc]) => cr === row && cc === col)) ?? null;
    this.moves += 1;
    const shot = { r: row, c: col, result: 'miss', ship: null, n: this.moves };
    mine.push(shot);
    if (ship) {
      const sunk = ship.cells.every(([cr, cc]) => mine.some((s) => s.r === cr && s.c === cc));
      shot.result = sunk ? 'sunk' : 'hit';
      if (sunk) shot.ship = ship.name;
    }
    this.last = { seat, r: row, c: col, result: shot.result, ship: shot.ship, n: this.moves };
    this.hover = null;
    const fleetGone = target.every((s) => s.cells.every(([cr, cc]) => mine.some((x) => x.r === cr && x.c === cc)));
    if (fleetGone) {
      this.winner = seat; this.wins[seat] += 1; this.games += 1;
      this.phase = 'over';
    } else {
      this.turn = 1 - seat;
    }
    this.#callOut(seat, shot);
    this.#changed();
  }

  /** The big moments: a ship sunk, and the last one. */
  #callOut(seat, shot) {
    const show = this.room.show;
    if (!show || shot.result !== 'sunk') return;
    const p = this.#player(this.seats[seat]);
    const name = p?.name ?? 'Someone';
    if (this.phase === 'over') {
      crown(show, [p].filter(Boolean), { at: 1500, sub: `**${name}** sank the whole fleet` });
      return;
    }
    const left = this.#afloat(1 - seat).length;
    show.say('Sunk!', {
      sub: `**${name}** sank the ${shot.ship}${left === 1 ? ': one ship left!' : ''}`, color: p?.color, tone: 'hot', at: 700,
      sounds: ['boom', { n: left === 1 ? 'heartbeat' : 'slam', at: 150 }],
    });
  }

  /** The ships of `seat` that are still afloat (not every square hit). Only valid once the fleets are placed. */
  #afloat(seat) {
    const fleet = this.fleets[seat];
    if (!fleet) return SHIPS.map((s) => ({ ...s }));
    const shots = this.shots[1 - seat];
    return fleet.filter((s) => !s.cells.every(([cr, cc]) => shots.some((x) => x.r === cr && x.c === cc)));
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
      case 'place': this.place(pid, msg.ships); return { t: 'ack', what: 'place' };
      case 'unplace': this.unplace(pid); return undefined;
      // A random fleet for the phone to show (nothing is placed until the player presses Ready).
      case 'random': return { t: 'fleet', ships: randomFleet(this.room.rng).map(shipView) };
      case 'pick': this.pick(pid, msg.r, msg.c); return undefined;
      case 'fire': this.fire(pid, msg.r, msg.c); return { t: 'ack', what: 'fire' };
      default: return undefined;
    }
  }

  // ---------- views ----------
  #line() {
    const name = (seat) => this.#player(this.seats[seat])?.name ?? 'Someone';
    switch (this.phase) {
      case 'lobby': {
        const n = this.room.players.length;
        return n < PLAYERS ? { text: 'Waiting for players', next: `Battleship is for ${PLAYERS} players` } : { text: 'Ready to play', next: 'Either player presses Start on their phone' };
      }
      case 'placing': {
        const ready = this.fleets.filter(Boolean).length;
        return { text: 'Hide your fleets', next: ready === 0 ? 'Place your ships on your phone' : ready === 1 ? 'Waiting for the other player to be ready' : 'Both ready' };
      }
      case 'playing': return { text: `${name(this.turn)} to fire`, next: this.hover ? 'The target is picked: fire!' : 'Pick a square on your phone' };
      default: return { text: `${name(this.winner)} wins!`, next: 'The whole fleet is sunk' };
    }
  }
  /** One player's waters, as everyone may see them: the shots fired at it, and the ships sunk there (all of them, once the game is over). */
  #waters(seat) {
    const grid = emptyGrid();
    for (const s of this.shots[1 - seat]) grid[s.r][s.c] = s.result === 'miss' ? 'miss' : 'hit';
    const fleet = this.fleets[seat];
    const afloat = this.#afloat(seat);
    const sunk = fleet ? fleet.filter((s) => !afloat.includes(s)).map(shipView) : [];
    return {
      grid, sunk,
      afloat: afloat.map((s) => ({ name: s.name, size: s.size })),
      // Once the game is over everything is shown: the ships that survived.
      reveal: this.phase === 'over' && fleet ? afloat.map(shipView) : [],
    };
  }
  /** Everything the TV and the host page may see. The fleets are not in it, apart from the ships sunk (and, after the game, all of them). */
  publicView() {
    const players = this.phase === 'lobby'
      ? this.room.players.map((p, i) => ({ p, seat: i }))
      : this.seats.map((id, seat) => ({ p: this.#player(id), seat }));
    const placed = this.phase === 'playing' || this.phase === 'over';
    return {
      game: GAME, scoreFormat: 'none', lobbyTitle: NAME,
      phase: this.phase, status: this.phase,
      minPlayers: PLAYERS, maxPlayers: PLAYERS, hosted: this.room.hosts > 0,
      size: SIZE, ships: SHIPS.map((s) => ({ ...s })),
      players: players.filter((x) => x.p).map(({ p, seat }) => ({ id: p.id, name: p.name, color: p.color, seat, connected: this.room.connected.has(p.id), wins: this.wins[seat] ?? 0, ready: !!this.fleets[seat] })),
      waters: placed ? [this.#waters(0), this.#waters(1)] : null,
      turn: this.phase === 'playing' ? this.turn : null,
      firstMover: this.phase === 'lobby' ? null : this.firstMover,
      hover: this.phase === 'playing' && this.hover ? { ...this.hover } : null,
      last: this.last ? { ...this.last } : null,
      moves: this.moves, games: this.games,
      winner: this.phase === 'over' ? this.winner : null,
      lineText: this.#line(),
    };
  }
  /** A phone: the shared view, which seat this player is, whether it is their turn, and their own fleet (and nobody else's). */
  playerView(player) {
    const v = this.publicView();
    const seat = this.#seatOf(player.id);
    const mine = seat >= 0 ? this.fleets[seat] : null;
    v.me = {
      id: player.id,
      seat: this.phase === 'lobby' ? this.room.players.findIndex((p) => p.id === player.id) : seat,
      myTurn: this.phase === 'playing' && seat === this.turn,
      playing: this.phase === 'lobby' || seat >= 0,
      ready: !!mine,
      fleet: mine ? mine.map(shipView) : null,
    };
    return v;
  }
  hostView() { return this.publicView(); }

  // ---------- saving ----------
  toJSON() {
    return { phase: this.phase, seats: this.seats, fleets: this.fleets, shots: this.shots, turn: this.turn, firstMover: this.firstMover, hover: this.hover, last: this.last, moves: this.moves, winner: this.winner, games: this.games, wins: this.wins };
  }
  restore(data) {
    this.#reset();
    this.phase = ['lobby', 'placing', 'playing', 'over'].includes(data.phase) ? data.phase : 'lobby';
    this.seats = Array.isArray(data.seats) ? data.seats.slice(0, 2) : [null, null];
    const fleet = (f) => { try { return checkFleet(f); } catch { return null; } };
    this.fleets = Array.isArray(data.fleets) ? [fleet(data.fleets[0]), fleet(data.fleets[1])] : [null, null];
    const shots = (list) => (Array.isArray(list) ? list.filter((s) => s && inBoard(s.r, s.c)).map((s) => ({ r: s.r, c: s.c, result: ['hit', 'sunk'].includes(s.result) ? s.result : 'miss', ship: s.ship ?? null, n: int(s.n) || 0 })) : []);
    this.shots = Array.isArray(data.shots) ? [shots(data.shots[0]), shots(data.shots[1])] : [[], []];
    this.turn = data.turn === 1 ? 1 : 0; this.firstMover = data.firstMover === 1 ? 1 : 0;
    this.hover = data.hover && inBoard(data.hover.r, data.hover.c) ? { r: data.hover.r, c: data.hover.c } : null;
    this.last = data.last ?? null; this.moves = int(data.moves) || 0;
    this.winner = data.winner === 0 || data.winner === 1 ? data.winner : null;
    this.games = int(data.games) || 0;
    this.wins = Array.isArray(data.wins) ? [int(data.wins[0]) || 0, int(data.wins[1]) || 0] : [0, 0];
    // A game saved half-way with its fleets missing can only start again.
    if ((this.phase === 'playing' || this.phase === 'over') && !(this.fleets[0] && this.fleets[1])) this.phase = 'lobby';
  }
}
