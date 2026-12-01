// Last Card: a shedding card game for 2 to 10 players, each with a secret hand on their own phone. On your turn play a
// card that matches the top card by colour or by number/symbol, or draw one. Skip, Reverse and Draw Two do what they say,
// Wilds pick the colour, and a Wild Draw Four may only be played when you hold no card of the current colour. When you
// are down to your last card you must call "Last card!" before the next player moves, or anyone can catch you and make
// you draw two (calling it with more than one card is a false alarm: you draw a card; and a player who draws has to call again
// once they are back down to one). The first to empty their hand wins.
//
// (It is the classic family "Uno"-style game, with an original name: Uno is a trademark.)
//
// No host is needed. Any player starts the game, ends it (back to the lobby) and plays again; a host page, if there is
// one, can do the same. If the player to move has dropped off, anyone else can skip them. Wins are counted across
// rematches.
//
// No sockets, files or real timers: everything happens when a message arrives.
import { GameError, fail, int } from '../../lib.js';
import { crown } from '../show.js';

const GAME = 'lastcard';
export const NAME = 'Last Card';
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 10;
export const HAND = 7;
export const COLORS = ['red', 'yellow', 'green', 'blue'];

/** The 108-card deck: per colour one 0, two each of 1-9, Skip, Reverse and Draw Two; four Wilds and four Wild Draw Fours. */
export function buildDeck() {
  const cards = [];
  let id = 0;
  const add = (color, kind) => cards.push({ id: id++, color, kind });
  for (const color of COLORS) {
    add(color, '0');
    for (let n = 1; n <= 9; n++) { add(color, String(n)); add(color, String(n)); }
    for (const kind of ['skip', 'reverse', 'draw2']) { add(color, kind); add(color, kind); }
  }
  for (let i = 0; i < 4; i++) { add('wild', 'wild'); add('wild', 'wild4'); }
  return cards;
}

/** Whether `card` may be played on `top` with the current `color`, by a player holding `hand`. */
export function canPlay(card, top, color, hand) {
  if (card.color === 'wild') {
    if (card.kind === 'wild4') return !hand.some((c) => c.color === color);
    return true;
  }
  return card.color === color || (top && card.kind === top.kind);
}

const cardText = (c) => (c.color === 'wild' ? (c.kind === 'wild4' ? 'Wild Draw Four' : 'Wild') : `${c.color[0].toUpperCase()}${c.color.slice(1)} ${({ skip: 'Skip', reverse: 'Reverse', draw2: 'Draw Two' })[c.kind] ?? c.kind}`);

export class LastCardGame {
  constructor(room) {
    this.room = room;
    this.wins = {};
    this.#reset();
  }

  #reset() {
    this.phase = 'lobby';          // lobby | playing | over
    this.seats = [];               // player ids in turn order
    this.hands = {};               // pid -> cards
    this.draw = [];                // the draw pile (top = last)
    this.discard = [];             // the discard pile (top = last)
    this.color = 'red';            // the colour to match
    this.dir = 1;                  // 1 clockwise, -1 the other way
    this.turn = 0;                 // index into seats
    this.drew = null;              // id of the card this player drew this turn (they may play it or pass)
    this.called = {};              // pid -> true once they called "Last card"
    this.catchable = null;         // pid with one card who has not called (anyone may catch them until the next move)
    this.last = null;              // { n, text }: what happened last
    this.moves = 0;
    this.winner = null;            // the winning pid
    this.firstMover = 0;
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
  get #top() { return this.discard[this.discard.length - 1] ?? null; }

  // ---------- the room's side of the contract ----------
  inProgress() { return this.phase !== 'lobby'; }
  removeBlocked() { return this.phase === 'lobby' ? null : 'Players can only be removed before the game starts (end the game first)'; }
  playerRemoved() { /* only possible in the lobby */ }

  // ---------- starting, ending, playing again ----------
  start() {
    if (this.phase !== 'lobby') fail('The game is already under way');
    const players = this.room.players;
    if (players.length < MIN_PLAYERS) fail(`Last Card needs at least ${MIN_PLAYERS} players (there ${players.length === 1 ? 'is 1' : `are ${players.length}`})`);
    this.seats = players.slice(0, MAX_PLAYERS).map((p) => p.id);
    this.firstMover = 0;
    this.games = 0;
    this.wins = {};
    this.#deal();
  }
  #deal() {
    this.draw = this.#shuffle(buildDeck());
    this.discard = [];
    this.hands = {};
    for (const pid of this.seats) this.hands[pid] = [];
    for (let i = 0; i < HAND; i++) for (const pid of this.seats) this.hands[pid].push(this.draw.pop());
    // The first card up is always a plain number card.
    let i = this.draw.length - 1;
    while (!/^[0-9]$/.test(this.draw[i].kind)) i -= 1;
    const [first] = this.draw.splice(i, 1);
    this.discard.push(first);
    this.color = first.color;
    this.dir = 1;
    this.turn = this.firstMover % this.seats.length;
    this.drew = null; this.called = {}; this.catchable = null;
    this.moves = 0; this.winner = null;
    this.last = { n: 0, text: `${this.#name(this.seats[this.turn])} goes first` };
    this.phase = 'playing';
    this.#changed();
  }
  endGame() {
    const keep = this.room;
    this.#reset();
    keep.resetScores?.();
    this.#changed();
  }
  playAgain() {
    if (this.phase !== 'over') fail('The game is not over yet');
    this.firstMover = (this.firstMover + 1) % this.seats.length;
    this.#deal();
  }

  // ---------- helpers ----------
  #drawCard() {
    if (!this.draw.length) {
      const top = this.discard.pop();
      this.draw = this.#shuffle(this.discard);
      this.discard = [top];
    }
    return this.draw.pop() ?? null;
  }
  #give(pid, n) {
    let got = 0;
    for (let i = 0; i < n; i++) { const c = this.#drawCard(); if (!c) break; this.hands[pid].push(c); got += 1; }
    if (got) delete this.called[pid];     // a card added to the hand: "Last card!" has to be called again once it is down to one
    return got;
  }
  #step(from, steps = 1) {
    const n = this.seats.length;
    return (((from + this.dir * steps) % n) + n) % n;
  }
  #mover(pid) {
    if (this.phase !== 'playing') fail('There is no game to play right now');
    const seat = this.#seatOf(pid);
    if (seat < 0) fail('You are not playing this game');
    if (seat !== this.turn) fail('It is not your move');
    return seat;
  }

  // ---------- moves ----------
  /** Play a card from your hand. `color` is required for a Wild. */
  play(pid, cardId, color) {
    this.#mover(pid);
    const hand = this.hands[pid];
    const card = hand.find((c) => c.id === int(cardId));
    if (!card) fail('That card is not in your hand');
    if (this.drew !== null && card.id !== this.drew) fail('You drew a card: play that one, or pass');
    if (!canPlay(card, this.#top, this.color, hand)) {
      fail(card.kind === 'wild4' ? 'A Wild Draw Four can only be played when you have no card of the current colour' : 'That card does not match the top card');
    }
    if (card.color === 'wild' && !COLORS.includes(color)) fail('Pick a colour for the Wild');
    this.catchable = null;
    hand.splice(hand.indexOf(card), 1);
    this.discard.push(card);
    this.color = card.color === 'wild' ? color : card.color;
    this.drew = null;
    this.moves += 1;
    const me = this.#name(pid);
    let text = `${me} played ${cardText(card)}${card.color === 'wild' ? ` and chose ${color}` : ''}`;
    if (hand.length === 0) {
      this.winner = pid; this.games += 1; this.wins[pid] = (this.wins[pid] ?? 0) + 1;
      this.phase = 'over';
      this.last = { n: this.moves, text: `${me} is out of cards` };
      crown(this.room.show, [this.#player(pid)].filter(Boolean), { at: 900, sub: 'Out of cards!' });
      this.#changed();
      return;
    }
    if (hand.length === 1 && !this.called[pid]) this.catchable = pid;
    let next = this.#step(this.turn);
    const victim = () => this.seats[next];
    switch (card.kind) {
      case 'skip': text += `, ${this.#name(victim())} is skipped`; next = this.#step(next); break;
      case 'reverse':
        this.dir = -this.dir;
        if (this.seats.length === 2) { text += `, ${this.#name(victim())} is skipped`; next = this.turn; } else { next = this.#step(this.turn); text += ', the order reverses'; }
        break;
      case 'draw2': { const got = this.#give(victim(), 2); text += `, ${this.#name(victim())} draws ${got} and is skipped`; next = this.#step(next); break; }
      case 'wild4': { const got = this.#give(victim(), 4); text += `, ${this.#name(victim())} draws ${got} and is skipped`; next = this.#step(next); break; }
      default: break;
    }
    this.#cardMoment(card, pid, victim());
    this.turn = next;
    this.last = { n: this.moves, text };
    this.#changed();
  }
  /** The action cards, called out on the TV: who got hit. */
  #cardMoment(card, pid, victim) {
    const show = this.room.show;
    if (!show) return;
    const v = this.#player(victim);
    const at = 350;   // the card lands on the pile
    const quick = 1200;
    switch (card.kind) {
      case 'wild4': show.say('Draw four!', { sub: `**${v?.name ?? 'Someone'}** picks up 4`, color: v?.color, tone: 'hot', at, sounds: ['slam', { n: 'laugh', at: 350 }] }); break;
      case 'draw2': show.say('Draw two!', { sub: `**${v?.name ?? 'Someone'}** picks up 2`, color: v?.color, tone: 'fun', at, hold: quick, sounds: ['slam'] }); break;
      case 'skip': show.say('Skipped!', { sub: `Sorry, **${v?.name ?? 'Someone'}**`, color: v?.color, tone: 'bad', at, hold: quick, sounds: ['boing'] }); break;
      case 'reverse':
        if (this.seats.length === 2) show.say('Skipped!', { sub: `Sorry, **${v?.name ?? 'Someone'}**`, color: v?.color, tone: 'bad', at, hold: quick, sounds: ['boing'] });
        else show.say('Reverse!', { sub: 'The other way round', tone: 'cool', at, hold: quick, sounds: ['whoosh'] });
        break;
      case 'wild': {
        const hex = { red: '#ff4d4d', yellow: '#ffd23f', green: '#2ee66b', blue: '#38d6ff' }[this.color];
        const name = this.color ? `${this.color[0].toUpperCase()}${this.color.slice(1)}` : '';
        show.say('Wild!', { sub: `**${name}** it is`, color: hex, tone: 'fun', at, hold: quick, sounds: ['whoosh'] });
        break;
      }
      default: break;
    }
  }
  /** Draw a card. If it can be played you may play it (and only it) or pass; otherwise the turn passes. */
  drawOne(pid) {
    this.#mover(pid);
    if (this.drew !== null) fail('You already drew a card this turn: play it or pass');
    this.catchable = null;
    const hand = this.hands[pid];
    const card = this.#drawCard();
    this.moves += 1;
    if (!card) { this.turn = this.#step(this.turn); this.last = { n: this.moves, text: `${this.#name(pid)} could not draw: the piles are empty` }; this.#changed(); return; }
    hand.push(card);
    delete this.called[pid];   // even a player who had called with one card: drawing means they must call again once down to one
    if (canPlay(card, this.#top, this.color, hand)) {
      this.drew = card.id;
      this.last = { n: this.moves, text: `${this.#name(pid)} drew a card` };
    } else {
      this.turn = this.#step(this.turn);
      this.last = { n: this.moves, text: `${this.#name(pid)} drew a card and passed` };
    }
    this.#changed();
  }
  /** After drawing a playable card, keep it and end the turn. */
  pass(pid) {
    this.#mover(pid);
    if (this.drew === null) fail('Draw a card first');
    this.catchable = null;
    this.drew = null;
    this.moves += 1;
    this.turn = this.#step(this.turn);
    this.last = { n: this.moves, text: `${this.#name(pid)} kept the card and passed` };
    this.#changed();
  }
  /**
   * "Last card!": said when you are down to one card. Said with any other number of cards it is a false alarm and you draw a
   * card as a penalty. A player who draws (then plays it, or another card, and is down to one again) has to call again.
   */
  callLast(pid) {
    if (this.phase !== 'playing') fail('There is no game to play right now');
    if (this.#seatOf(pid) < 0) fail('You are not playing this game');
    const n = this.hands[pid].length;
    if (n !== 1) {
      this.#give(pid, 1);
      this.last = { n: this.moves, text: `${this.#name(pid)} called Last card with ${n} cards and draws one` };
      this.#changed();
      return;
    }
    if (this.called[pid]) return;     // already called
    this.called[pid] = true;
    if (this.catchable === pid) this.catchable = null;
    this.last = { n: this.moves, text: `${this.#name(pid)} called Last card!` };
    this.room.show?.say('Last card!', { sub: `**${this.#name(pid)}** has one card left`, color: this.#player(pid)?.color, tone: 'hot', sounds: ['heartbeat', { n: 'riser', at: 100 }] });
    this.#changed();
  }
  /** Catch the player who has one card left and did not call: they draw two. */
  catchOne(pid) {
    if (this.phase !== 'playing') fail('There is no game to play right now');
    if (this.#seatOf(pid) < 0) fail('You are not playing this game');
    const target = this.catchable;
    if (!target) fail('There is nobody to catch');
    if (target === pid) fail('You called too late: they were quicker');
    this.catchable = null;
    this.#give(target, 2);
    this.last = { n: this.moves, text: `${this.#name(pid)} caught ${this.#name(target)}, who draws 2` };
    this.room.show?.say('Caught!', { sub: `**${this.#name(target)}** forgot to call Last card and draws 2`, color: this.#player(target)?.color, tone: 'bad', sounds: ['fail', { n: 'laugh', at: 400 }] });
    this.#changed();
  }
  /** Anyone else may move on when the player to move has dropped off: they draw a card and lose their turn. */
  skipAway(pid) {
    if (this.phase !== 'playing') fail('There is no game to play right now');
    if (this.#seatOf(pid) < 0) fail('You are not playing this game');
    const mover = this.seats[this.turn];
    if (mover === pid) fail('It is your own move');
    if (this.room.connected.has(mover)) fail(`${this.#name(mover)} is still here`);
    this.catchable = null;
    if (this.drew === null) { this.#give(mover, 1); }
    this.drew = null;
    this.moves += 1;
    this.turn = this.#step(this.turn);
    this.last = { n: this.moves, text: `${this.#name(mover)} was away and lost the turn` };
    this.#changed();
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
  /** A message from a phone. */
  onPlayer(player, msg) {
    const pid = player.id;
    switch (msg.t) {
      case 'start': this.start(); return undefined;
      case 'end-game': this.endGame(); return undefined;
      case 'play-again': this.playAgain(); return undefined;
      case 'play': this.play(pid, msg.card, msg.color); return { t: 'ack', what: 'play' };
      case 'draw': this.drawOne(pid); return undefined;
      case 'pass': this.pass(pid); return undefined;
      case 'call': this.callLast(pid); return undefined;
      case 'catch': this.catchOne(pid); return undefined;
      case 'skip-away': this.skipAway(pid); return undefined;
      default: return undefined;
    }
  }

  // ---------- views ----------
  #line() {
    switch (this.phase) {
      case 'lobby': {
        const n = this.room.players.length;
        return n < MIN_PLAYERS ? { text: 'Waiting for players', next: `Last Card is for ${MIN_PLAYERS} to ${MAX_PLAYERS} players` } : { text: 'Ready to play', next: 'Anyone presses Start on their phone' };
      }
      case 'playing': return { text: `${this.#name(this.seats[this.turn])}’s turn`, next: this.last?.text ?? '' };
      default: return { text: `${this.#name(this.winner)} wins!`, next: 'First out of cards' };
    }
  }
  /** What the TV and everyone sees: card counts, never cards. */
  publicView() {
    const lobby = this.phase === 'lobby';
    const ids = lobby ? this.room.players.map((p) => p.id) : this.seats;
    return {
      game: GAME, scoreFormat: 'none', lobbyTitle: NAME,
      phase: this.phase, status: this.phase,
      minPlayers: MIN_PLAYERS, maxPlayers: MAX_PLAYERS, hosted: this.room.hosts > 0,
      players: ids.map((id, seat) => ({ id, ...this.#pub(id), seat })).filter((p) => p.name !== null),
      top: this.phase === 'lobby' ? null : this.#top,
      color: this.phase === 'lobby' ? null : this.color,
      dir: this.dir,
      turn: this.phase === 'playing' ? this.turn : null,
      drawCount: this.draw.length, discardCount: this.discard.length,
      catchable: this.phase === 'playing' ? this.catchable : null,
      last: this.last ? { ...this.last } : null,
      moves: this.moves, games: this.games,
      winner: this.phase === 'over' ? this.winner : null,
      lineText: this.#line(),
    };
  }
  #pub(id) {
    const p = this.#player(id);
    if (!p) return { name: null };
    return { name: p.name, color: p.color, connected: this.room.connected.has(id), cards: this.hands[id]?.length ?? 0, called: !!this.called[id], wins: this.wins[id] ?? 0 };
  }
  /** A phone: the shared view plus this player's own hand and what they can do right now. */
  playerView(player) {
    const v = this.publicView();
    const id = player.id;
    const seat = this.#seatOf(id);
    const playing = this.phase === 'playing';
    const myTurn = playing && seat === this.turn;
    const hand = (this.hands[id] ?? []).slice().sort((a, b) => COLORS.concat('wild').indexOf(a.color) - COLORS.concat('wild').indexOf(b.color) || a.kind.localeCompare(b.kind, undefined, { numeric: true }));
    const mover = playing ? this.seats[this.turn] : null;
    v.me = {
      id, seat: lobbyOrSeat(this, id), myTurn, playing: this.phase === 'lobby' || seat >= 0, hand,
      playable: myTurn ? hand.filter((c) => (this.drew === null || c.id === this.drew) && canPlay(c, this.#top, this.color, this.hands[id])).map((c) => c.id) : [],
      drew: myTurn ? this.drew : null,
      canDraw: myTurn && this.drew === null,
      canPass: myTurn && this.drew !== null,
      canCall: playing && seat >= 0 && !(hand.length === 1 && this.called[id]),
      lastCardDue: playing && seat >= 0 && hand.length === 1 && !this.called[id],
      canCatch: playing && this.catchable !== null && this.catchable !== id && seat >= 0,
      canSkipAway: playing && seat >= 0 && !myTurn && mover !== null && !this.room.connected.has(mover),
    };
    return v;
  }
  hostView() { return this.publicView(); }

  // ---------- saving ----------
  toJSON() {
    return { phase: this.phase, seats: this.seats, hands: this.hands, draw: this.draw, discard: this.discard, color: this.color, dir: this.dir, turn: this.turn, drew: this.drew, called: this.called, catchable: this.catchable, last: this.last, moves: this.moves, winner: this.winner, firstMover: this.firstMover, games: this.games, wins: this.wins };
  }
  restore(data) {
    this.#reset();
    const cards = (a) => (Array.isArray(a) ? a.filter((c) => c && Number.isInteger(c.id) && typeof c.color === 'string' && typeof c.kind === 'string') : []);
    this.phase = ['lobby', 'playing', 'over'].includes(data.phase) ? data.phase : 'lobby';
    this.seats = Array.isArray(data.seats) ? data.seats.map(String) : [];
    this.hands = {};
    for (const pid of this.seats) this.hands[pid] = cards(data.hands?.[pid]);
    this.draw = cards(data.draw); this.discard = cards(data.discard);
    this.color = COLORS.includes(data.color) ? data.color : 'red';
    this.dir = data.dir === -1 ? -1 : 1;
    this.turn = Math.max(0, int(data.turn) || 0) % Math.max(1, this.seats.length);
    this.drew = Number.isInteger(data.drew) ? data.drew : null;
    this.called = data.called && typeof data.called === 'object' ? { ...data.called } : {};
    this.catchable = typeof data.catchable === 'string' ? data.catchable : null;
    this.last = data.last ?? null; this.moves = int(data.moves) || 0;
    this.winner = typeof data.winner === 'string' ? data.winner : null;
    this.firstMover = int(data.firstMover) || 0; this.games = int(data.games) || 0;
    this.wins = data.wins && typeof data.wins === 'object' ? { ...data.wins } : {};
    if (this.phase !== 'lobby' && (this.seats.length < MIN_PLAYERS || !this.discard.length)) this.phase = 'lobby';
  }
}

function lobbyOrSeat(g, id) { return g.phase === 'lobby' ? g.room.players.findIndex((p) => p.id === id) : g.seats.indexOf(id); }
