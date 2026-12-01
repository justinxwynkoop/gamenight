// Card Golf: a golf card game for 2 to 6 players over nine holes, after the Play Nine rules. Everyone has eight cards face down
// in two rows of four, and turns two of them over to start. On your turn draw the top card of the deck or take the top
// discard. A card from the deck may replace any of your eight (face up or face down) or be thrown away, and then you turn one
// of your face-down cards over; a card taken from the discard pile must replace one of yours. The replaced card goes on the
// discard pile. A player with only one face-down card left may skip: draw and throw the card away without using it.
//
// Scoring: every card counts its number (0 to 12), the four Hole-in-One cards count -5. Two cards of the same number in a
// column (one above the other) cancel for 0, and the same number matched in 2, 3 or 4 columns earns a bonus of -10, -15 or
// -20. Hole-in-One cards never cancel (each counts -5), but two columns of them earn a -10 bonus (four cards: -30 in all).
// The hole ends once someone has all eight cards face up and everyone else has had one more turn. Lowest total after nine
// holes wins.
//
// (An original golf-style card game: "Play Nine" is a product name.)
//
// No host is needed. Any player starts the game, moves on to the next hole, ends the game (back to the lobby) and
// plays again; a host page, if there is one, can do the same. Nothing here is secret from the players except what the
// face-down cards are, which nobody knows, so there are no private views: everyone sees the same table.
//
// No sockets, files or real timers: everything happens when a message arrives.
import { GameError, fail, int } from '../../lib.js';
import { crown, finalRound } from '../show.js';

const GAME = 'cardgolf';
export const NAME = 'Card Golf';
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const HOLES = 9;
export const COLS = 4;
export const SLOTS = 8;           // two rows of four; slot i is in column i % 4, row floor(i / 4)
export const HOLE_IN_ONE = -5;

/** The deck: 0 to 12 eight times each, and four Hole-in-One cards worth -5 (108 cards). */
export function buildDeck() {
  const cards = [];
  let id = 0;
  for (let v = 0; v <= 12; v++) for (let i = 0; i < 8; i++) cards.push({ id: id++, value: v });
  for (let i = 0; i < 4; i++) cards.push({ id: id++, value: HOLE_IN_ONE });
  return cards;
}

/**
 * The score of eight slots ({card, up}): { total, bonus, columns: [{ score, match }] }. A column of two equal numbers cancels for
 * 0 (a Hole-in-One pair does not: it scores -10), and the same number matched in several columns earns a bonus. With
 * `onlyUp` only the face-up cards count (what the table can see so far): a column cancels only when both are up.
 */
export function scoreSlots(slots, { onlyUp = false } = {}) {
  let total = 0;
  const matched = {};
  let holeInOnes = 0;
  const columns = [];
  for (let c = 0; c < COLS; c++) {
    const top = slots[c]; const bottom = slots[c + COLS];
    const topIn = !onlyUp || top.up; const bottomIn = !onlyUp || bottom.up;
    let score = (topIn ? top.card.value : 0) + (bottomIn ? bottom.card.value : 0);
    let match = false;
    if (topIn && bottomIn && top.card.value === bottom.card.value) {
      if (top.card.value === HOLE_IN_ONE) holeInOnes += 1;
      else { score = 0; match = true; matched[top.card.value] = (matched[top.card.value] ?? 0) + 1; }
    }
    total += score;
    columns.push({ score, match });
  }
  let bonus = 0;
  for (const n of Object.values(matched)) if (n >= 2) bonus -= 5 * n;     // 2 columns -10, 3 columns -15, 4 columns -20
  if (holeInOnes >= 2) bonus -= 5 * holeInOnes;                           // two Hole-in-One columns: -10 on top of the four -5s
  return { total: total + bonus, bonus, columns };
}
/** The score of all eight cards, for the end of a hole. */
export const holeScore = (slots) => scoreSlots(slots).total;
/** The score of only the face-up cards. */
export const visibleScore = (slots) => scoreSlots(slots, { onlyUp: true }).total;

export class CardGolfGame {
  constructor(room) {
    this.room = room;
    this.#reset();
  }

  #reset() {
    this.phase = 'lobby';          // lobby | playing | holeover | over
    this.seats = [];               // player ids in turn order
    this.grids = {};               // pid -> [{ card, up }] (eight slots)
    this.draw = [];
    this.discard = [];
    this.hole = 0;                 // 1-based hole number being played
    this.turn = 0;                 // seat whose move it is (after the two opening flips)
    this.held = null;              // { card, from: 'deck' | 'discard' }: the card the player to move has taken
    this.finisher = null;          // the seat who turned their last card over (everyone else gets one more turn)
    this.starter = 0;              // seat who moves first this hole (rotates)
    this.scores = {};              // pid -> [hole scores]
    this.totals = {};
    this.last = null;              // { n, text }
    this.moves = 0;
    this.winners = [];             // pids, once the game is over
    this.games = 0;
    this.wins = {};
  }
  #changed() { this.room.changed(); }
  #seatOf(pid) { return this.seats.indexOf(pid); }
  #player(id) { return this.room.players.find((p) => p.id === id) ?? null; }
  #name(pid) { return this.#player(pid)?.name ?? 'Someone'; }
  #shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.room.rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // ---------- the room's side of the contract ----------
  inProgress() { return this.phase !== 'lobby'; }
  removeBlocked() { return this.phase === 'lobby' ? null : 'Players can only be removed before the game starts (end the game first)'; }
  playerRemoved() { /* only possible in the lobby */ }

  // ---------- starting, holes, ending ----------
  start() {
    if (this.phase !== 'lobby') fail('The game is already under way');
    const players = this.room.players;
    if (players.length < MIN_PLAYERS) fail(`Card Golf needs at least ${MIN_PLAYERS} players (there ${players.length === 1 ? 'is 1' : `are ${players.length}`})`);
    this.seats = players.slice(0, MAX_PLAYERS).map((p) => p.id);
    this.scores = {}; this.totals = {};
    for (const pid of this.seats) { this.scores[pid] = []; this.totals[pid] = 0; }
    this.room.show?.resetLead();
    this.hole = 0; this.starter = 0; this.winners = [];
    this.#deal();
  }
  #deal() {
    this.hole += 1;
    this.draw = this.#shuffle(buildDeck());
    this.grids = {};
    for (const pid of this.seats) this.grids[pid] = Array.from({ length: SLOTS }, () => ({ card: this.draw.pop(), up: false }));
    this.discard = [this.draw.pop()];
    this.turn = this.starter % this.seats.length;
    this.held = null; this.finisher = null; this.moves = 0; this.#pairs = {};
    this.last = { n: 0, text: `Hole ${this.hole}: everyone turns over two cards` };
    if (this.hole === HOLES && HOLES > 1) finalRound(this.room.show, 'Final hole!', { at: 300 });
    this.phase = 'playing';
    this.#changed();
  }
  /** Everyone has turned over their two opening cards. */
  #opened() { return this.seats.every((pid) => this.grids[pid].filter((s) => s.up).length >= 2); }
  /** After the hole is over: the next hole, or the end of the game. */
  nextHole() {
    if (this.phase !== 'holeover') fail('The hole is not over yet');
    if (this.hole >= HOLES) this.#finishGame(); else { this.starter = (this.starter + 1) % this.seats.length; this.#deal(); return; }
    this.#changed();
  }
  #finishGame() {
    const best = Math.min(...this.seats.map((pid) => this.totals[pid]));
    this.winners = this.seats.filter((pid) => this.totals[pid] === best);
    for (const pid of this.winners) this.wins[pid] = (this.wins[pid] ?? 0) + 1;
    this.games += 1;
    this.phase = 'over';
    crown(this.room.show, this.winners.map((pid) => this.#player(pid)).filter(Boolean), { at: 1200, sub: this.winners.length === 1 ? `${best} over ${HOLES} holes` : undefined });
  }
  endGame() {
    const room = this.room;
    this.#reset();
    room.resetScores?.();
    this.#changed();
  }
  playAgain() {
    if (this.phase !== 'over') fail('The game is not over yet');
    for (const pid of this.seats) { this.scores[pid] = []; this.totals[pid] = 0; }
    this.room.show?.resetLead();
    this.hole = 0; this.winners = [];
    this.starter = (this.starter + 1) % this.seats.length;
    this.#deal();
  }

  // ---------- moves ----------
  #seat(pid) {
    if (this.phase !== 'playing') fail('There is no hole to play right now');
    const seat = this.#seatOf(pid);
    if (seat < 0) fail('You are not playing this game');
    return seat;
  }
  #slot(n) {
    const i = int(n);
    if (!(i >= 0 && i < SLOTS)) fail('Pick one of your eight cards');
    return i;
  }
  /** Before the game gets going each player turns two of their cards over (in any order, all at once). */
  flip(pid, slot) {
    const seat = this.#seat(pid);
    if (this.#opened()) fail('The opening flips are done');
    const i = this.#slot(slot);
    const g = this.grids[pid];
    if (g.filter((s) => s.up).length >= 2) fail('You have already turned over two cards');
    if (g[i].up) fail('That card is already face up');
    g[i].up = true;
    this.last = { n: this.moves, text: `${this.#name(pid)} turned over a ${g[i].card.value}` };
    void seat;
    this.#changed();
  }
  /** Take the top card of the deck or the discard pile. */
  take(pid, from) {
    const seat = this.#seat(pid);
    if (!this.#opened()) fail('Everyone turns over two cards first');
    if (seat !== this.turn) fail('It is not your turn');
    if (this.held) fail('You already took a card: swap it in, or discard it');
    if (from === 'discard') {
      if (!this.discard.length) fail('The discard pile is empty');
      this.held = { card: this.discard.pop(), from: 'discard' };
    } else if (from === 'deck') {
      if (!this.draw.length) { const top = this.discard.pop(); this.draw = this.#shuffle(this.discard); this.discard = top ? [top] : []; }
      const card = this.draw.pop();
      if (!card) fail('There are no cards left to draw');
      this.held = { card, from: 'deck' };
    } else fail('Take the deck or the discard pile');
    this.last = { n: this.moves, text: `${this.#name(pid)} took ${from === 'deck' ? 'a card from the deck' : `the ${this.held.card.value} from the discard pile`}` };
    this.#changed();
  }
  /** Replace one of your eight cards (face up or face down) with the held card: the old card goes on the discard pile and the new one is face up. */
  swap(pid, slot) {
    const seat = this.#seat(pid);
    if (seat !== this.turn) fail('It is not your turn');
    if (!this.held) fail('Take a card first');
    const i = this.#slot(slot);
    const g = this.grids[pid];
    const old = g[i].card;
    g[i] = { card: this.held.card, up: true };
    this.discard.push(old);
    const text = `${this.#name(pid)} put a ${g[i].card.value} in place of a ${old.value}`;
    this.held = null;
    this.#endTurn(seat, text);
  }
  /** Throw away the card from the deck and turn one of your face-down cards over instead. */
  discardAndFlip(pid, slot) {
    const seat = this.#seat(pid);
    if (seat !== this.turn) fail('It is not your turn');
    if (!this.held) fail('Take a card first');
    if (this.held.from === 'discard') fail('A card from the discard pile has to be swapped in');
    const i = this.#slot(slot);
    const g = this.grids[pid];
    if (g[i].up) fail('Pick a card that is face down');
    g[i].up = true;
    this.discard.push(this.held.card);
    const text = `${this.#name(pid)} threw away a ${this.held.card.value} and turned over a ${g[i].card.value}`;
    this.held = null;
    this.#endTurn(seat, text);
  }
  /**
   * "Lining up the final putt": a player with only one face-down card left may skip a turn. They draw from the deck and throw the
   * card away without replacing or turning over the last face-down card.
   */
  skipTurn(pid) {
    const seat = this.#seat(pid);
    if (seat !== this.turn) fail('It is not your turn');
    if (!this.held) fail('Draw a card first');
    if (this.held.from === 'discard') fail('A card from the discard pile has to be swapped in');
    if (this.grids[pid].filter((s) => !s.up).length !== 1) fail('You can only skip with one face-down card left');
    const text = `${this.#name(pid)} threw away a ${this.held.card.value} and kept the last card face down`;
    this.discard.push(this.held.card);
    this.held = null;
    this.#endTurn(seat, text);
  }
  #endTurn(seat, text) {
    this.moves += 1;
    this.last = { n: this.moves, text };
    const pid = this.seats[seat];
    // A new matched column on the table (two of a kind cancel out): called out on the TV.
    const pairs = scoreSlots(this.grids[pid], { onlyUp: true }).columns.filter((c) => c.match).length;
    if (pairs > (this.#pairs[pid] ?? 0)) {
      this.room.show?.say(pairs >= 2 ? 'Another pair!' : 'Pair!', { sub: `**${this.#name(pid)}** cancels a column out`, color: this.#player(pid)?.color, tone: 'good', at: 500, hold: 1300, sounds: ['coins'] });
    }
    this.#pairs[pid] = pairs;
    if (this.finisher === null && this.grids[pid].every((s) => s.up)) {
      this.finisher = seat;
      this.last.text += `. That was the last card: everyone else gets one more turn`;
      if (this.seats.length > 1) this.room.show?.say('Last turn!', { sub: `**${this.#name(pid)}** is all face up: one more turn each`, color: this.#player(pid)?.color, tone: 'hot', at: 400, sounds: ['heartbeat', { n: 'vo-hurry-up', at: 200 }] });
    }
    const next = (seat + 1) % this.seats.length;
    if (this.finisher !== null && next === this.finisher) { this.#endHole(); return; }
    this.turn = next;
    this.#changed();
  }
  /** Matched columns each player had face up after their last turn (runtime only), to call out a new one. */
  #pairs = {};
  #endHole() {
    const text = this.last.text;
    for (const pid of this.seats) { for (const s of this.grids[pid]) s.up = true; const sc = holeScore(this.grids[pid]); this.scores[pid].push(sc); this.totals[pid] += sc; }
    this.last = { n: this.moves, text };
    this.phase = 'holeover';
    if (this.hole >= HOLES) this.last.text += '. That was the last hole';
    this.#holeMoments();
    this.#changed();
  }
  /** The end of a hole on the TV: a hole under par, and who leads now (lowest total). */
  #holeMoments() {
    const show = this.room.show;
    if (!show) return;
    const at = 900;   // the cards turn over on the TV
    const scored = this.seats.map((pid) => ({ pid, sc: this.scores[pid].at(-1) ?? 0 }));
    const best = Math.min(...scored.map((x) => x.sc));
    const top = scored.filter((x) => x.sc === best);
    if (best <= 0 && top.length === 1) {
      const p = this.#player(top[0].pid);
      show.say(best < 0 ? 'Under par!' : 'Zero!', { sub: `**${p?.name ?? 'Someone'}** scores ${best} on this hole`, color: p?.color, tone: 'good', at, sounds: ['jackpot', { n: 'clap', at: 300 }] });
    }
    if (this.hole < HOLES) show.lead(this.seats.map((pid) => ({ id: pid, name: this.#name(pid), color: this.#player(pid)?.color, score: this.totals[pid] })), { low: true, at: at + 300 });
  }
  /** Anyone else may move on when the player to move (or someone who has not done their opening flips) has dropped off. */
  skipAway(pid) {
    this.#seat(pid);
    if (!this.#opened()) {
      const away = this.seats.find((id) => this.grids[id].filter((s) => s.up).length < 2 && !this.room.connected.has(id));
      if (!away) fail('Everyone who has not flipped yet is still here');
      for (const s of this.grids[away]) { if (this.grids[away].filter((x) => x.up).length >= 2) break; if (!s.up) s.up = true; }
      this.last = { n: this.moves, text: `${this.#name(away)} was away: two cards were turned over for them` };
      this.#changed();
      return;
    }
    const mover = this.seats[this.turn];
    if (mover === pid) fail('It is your own turn');
    if (this.room.connected.has(mover)) fail(`${this.#name(mover)} is still here`);
    const g = this.grids[mover];
    const down = g.findIndex((s) => !s.up);
    if (this.held) { this.discard.push(this.held.card); this.held = null; }
    if (down >= 0) g[down].up = true;
    this.#endTurn(this.turn, `${this.#name(mover)} was away: a card was turned over for them`);
  }

  // ---------- who may do what ----------
  /** Host page and TV actions. */
  act(action) {
    switch (action) {
      case 'start': return this.start();
      case 'nextHole': return this.nextHole();
      case 'endGame': return this.endGame();
      case 'playAgain': return this.playAgain();
      default: throw new GameError(`Unknown action ${action}`);
    }
  }
  /** A message from a phone. */
  onPlayer(player, msg) {
    const pid = player.id;
    switch (msg.t) {
      case 'start': this.start(); return undefined;
      case 'next-hole': this.nextHole(); return undefined;
      case 'end-game': this.endGame(); return undefined;
      case 'play-again': this.playAgain(); return undefined;
      case 'flip': this.flip(pid, msg.slot); return undefined;
      case 'take': this.take(pid, msg.from); return undefined;
      case 'swap': this.swap(pid, msg.slot); return { t: 'ack', what: 'swap' };
      case 'discard-flip': this.discardAndFlip(pid, msg.slot); return { t: 'ack', what: 'swap' };
      case 'skip': this.skipTurn(pid); return { t: 'ack', what: 'swap' };
      case 'skip-away': this.skipAway(pid); return undefined;
      default: return undefined;
    }
  }

  // ---------- views ----------
  #line() {
    switch (this.phase) {
      case 'lobby': {
        const n = this.room.players.length;
        return n < MIN_PLAYERS ? { text: 'Waiting for players', next: `Card Golf is for ${MIN_PLAYERS} to ${MAX_PLAYERS} players` } : { text: 'Ready to play', next: 'Anyone presses Start on their phone' };
      }
      case 'playing': {
        if (!this.#opened()) return { text: `Hole ${this.hole} of ${HOLES}`, next: 'Everyone turns over two cards' };
        return { text: `${this.#name(this.seats[this.turn])}’s turn`, next: this.last?.text ?? '' };
      }
      case 'holeover': return { text: `Hole ${this.hole} is over`, next: this.last?.text ?? '' };
      default: return { text: this.winners.length > 1 ? `${this.winners.map((p) => this.#name(p)).join(' and ')} tie!` : `${this.#name(this.winners[0])} wins!`, next: 'Lowest score after nine holes' };
    }
  }
  /** One slot as everyone sees it: face-down cards have no value. */
  #pubSlot(s, reveal) { return s.up || reveal ? { up: true, value: s.card.value } : { up: false, value: null }; }
  /** Everything is public: nobody, not even the owner, knows a face-down card. */
  publicView() {
    const lobby = this.phase === 'lobby';
    const ids = lobby ? this.room.players.map((p) => p.id) : this.seats;
    const reveal = this.phase === 'holeover' || this.phase === 'over';
    const opened = !lobby && this.#opened();
    return {
      game: GAME, scoreFormat: 'none', lobbyTitle: NAME,
      phase: this.phase, status: this.phase,
      minPlayers: MIN_PLAYERS, maxPlayers: MAX_PLAYERS, hosted: this.room.hosts > 0,
      holes: HOLES, hole: this.hole, opened, cols: COLS,
      players: ids.map((id, seat) => {
        const p = this.#player(id);
        const g = this.grids[id];
        return p ? {
          id, seat, name: p.name, color: p.color, connected: this.room.connected.has(id), wins: this.wins[id] ?? 0,
          grid: g ? g.map((s) => this.#pubSlot(s, reveal)) : [],
          flipped: g ? g.filter((s) => s.up).length : 0,
          visible: g ? visibleScore(g) : 0,
          scores: this.scores[id] ?? [], total: this.totals[id] ?? 0,
        } : null;
      }).filter(Boolean),
      turn: this.phase === 'playing' && opened ? this.turn : null,
      discardTop: this.discard.length && !lobby ? this.discard[this.discard.length - 1].value : null,
      drawCount: this.draw.length,
      held: this.held ? { value: this.held.card.value, from: this.held.from } : null,
      finisher: this.finisher,
      last: this.last ? { ...this.last } : null,
      moves: this.moves, games: this.games,
      winners: this.phase === 'over' ? this.winners.slice() : [],
      lineText: this.#line(),
    };
  }
  /** A phone: the shared view, and which seat this player is and what they can do right now. */
  playerView(player) {
    const v = this.publicView();
    const seat = this.#seatOf(player.id);
    const playing = this.phase === 'playing';
    const myTurn = playing && v.opened && seat === this.turn;
    const mover = playing && v.opened ? this.seats[this.turn] : null;
    v.me = {
      id: player.id, seat: this.phase === 'lobby' ? this.room.players.findIndex((p) => p.id === player.id) : seat,
      myTurn, playing: this.phase === 'lobby' || seat >= 0,
      needFlips: playing && seat >= 0 && !v.opened ? Math.max(0, 2 - (this.grids[player.id]?.filter((s) => s.up).length ?? 0)) : 0,
      canTake: myTurn && !this.held,
      canPlace: myTurn && !!this.held,
      canDiscard: myTurn && !!this.held && this.held.from === 'deck',
      canSkip: myTurn && !!this.held && this.held.from === 'deck' && (this.grids[player.id]?.filter((s) => !s.up).length ?? 0) === 1,
      canSkipAway: playing && seat >= 0 && !myTurn && (mover !== null ? !this.room.connected.has(mover) : this.seats.some((id) => this.grids[id].filter((s) => s.up).length < 2 && !this.room.connected.has(id))),
    };
    return v;
  }
  hostView() { return this.publicView(); }

  // ---------- saving ----------
  toJSON() {
    return { phase: this.phase, seats: this.seats, grids: this.grids, draw: this.draw, discard: this.discard, hole: this.hole, turn: this.turn, held: this.held, finisher: this.finisher, starter: this.starter, scores: this.scores, totals: this.totals, last: this.last, moves: this.moves, winners: this.winners, games: this.games, wins: this.wins };
  }
  restore(data) {
    this.#reset();
    const card = (c) => (c && Number.isInteger(c.id) && Number.isInteger(c.value) ? { id: c.id, value: c.value } : null);
    const cards = (a) => (Array.isArray(a) ? a.map(card).filter(Boolean) : []);
    this.phase = ['lobby', 'playing', 'holeover', 'over'].includes(data.phase) ? data.phase : 'lobby';
    this.seats = Array.isArray(data.seats) ? data.seats.map(String) : [];
    this.grids = {};
    for (const pid of this.seats) {
      const g = data.grids?.[pid];
      this.grids[pid] = Array.isArray(g) && g.length === SLOTS && g.every((s) => card(s?.card)) ? g.map((s) => ({ card: card(s.card), up: !!s.up })) : null;
    }
    this.draw = cards(data.draw); this.discard = cards(data.discard);
    this.hole = int(data.hole) || 0; this.turn = Math.max(0, int(data.turn) || 0) % Math.max(1, this.seats.length);
    this.held = card(data.held?.card) ? { card: card(data.held.card), from: data.held.from === 'discard' ? 'discard' : 'deck' } : null;
    this.finisher = Number.isInteger(data.finisher) ? data.finisher : null;
    this.starter = int(data.starter) || 0;
    this.scores = {}; this.totals = {};
    for (const pid of this.seats) { this.scores[pid] = Array.isArray(data.scores?.[pid]) ? data.scores[pid].map((n) => int(n) || 0) : []; this.totals[pid] = int(data.totals?.[pid]) || 0; }
    this.last = data.last ?? null; this.moves = int(data.moves) || 0;
    this.winners = Array.isArray(data.winners) ? data.winners.map(String) : [];
    this.games = int(data.games) || 0;
    this.wins = data.wins && typeof data.wins === 'object' ? { ...data.wins } : {};
    if (this.phase !== 'lobby' && (this.seats.length < MIN_PLAYERS || this.seats.some((pid) => !this.grids[pid]))) { this.phase = 'lobby'; }
  }
}
