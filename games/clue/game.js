// Clue: a mystery for three to six players. One suspect, one weapon and one room are the secret solution (the "case file").
// The other cards are dealt out, so everyone holds a few and nobody knows the answer. On your turn you make a SUGGESTION:
// a suspect, a weapon and a room (any room, there is no board). Going round the table, the first player who holds one of
// the three cards must secretly show you ONE of them: the others only see who showed a card, never which. When you think you
// know, make an ACCUSATION: right wins the game; wrong and you are out (you still show cards to the others).
//
// The secrets: the TV and the host page see the case as three face-down cards, how many cards each player holds, and the
// public record of every suggestion (who asked, who could not show, who did). A phone also sees its own hand, the cards
// that were shown to it, and its own notebook marks (kept here so a reload keeps them). The solution and every hand are
// only in a view once the game is over.
//
// A player with exactly one card that fits a suggestion shows it at once (there is no choice to make); with two or more the
// player picks which to show. No host is needed. The first to move alternates with every rematch; wins are counted across them.
//
// No sockets, files or real timers: everything happens when a message arrives.
import { GameError, fail, int } from '../../lib.js';
import { crown } from '../show.js';
import { CARDS, COUNT, KINDS, RANGE } from './cards.js';

const GAME = 'clue';
export const NAME = 'Clue';
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 6;
const LOG_KEEP = 40;      // suggestions kept in the record
const LOG_SHOWN = 12;     // and sent in a view

const cardView = (c) => ({ ...c });

export class ClueGame {
  constructor(room) {
    this.room = room;
    this.#reset();
  }

  #reset() {
    this.phase = 'lobby';          // lobby | playing | over
    this.seats = [];               // player ids in turn order (fixed when the game starts)
    this.hands = [];               // per seat: the card ids held
    this.solution = null;          // [suspect, weapon, room] card ids
    this.notes = [];               // per seat: 21 marks (0 blank, 1 ruled out, 2 maybe)
    this.shown = [];               // per seat: [{ n, by, card }] the cards other players showed this seat
    this.out = [];                 // per seat: made a wrong accusation
    this.turn = 0;                 // the seat whose turn it is
    this.firstMover = 0;           // who moves first this game (rotates with every rematch)
    this.stage = 'ask';            // ask (nothing yet) | waiting (a player must show a card) | done (suggestion answered)
    this.current = null;           // the suggestion being answered or just answered
    this.log = [];                 // every suggestion and accusation, oldest first
    this.count = 0;                // suggestions and accusations made this game (numbers them)
    this.last = null;              // the accusation that ended the game (or null when it ended another way)
    this.winner = null;
    this.games = 0;                // games finished since the lobby
    this.wins = [];
  }
  #changed() { this.room.changed(); }
  #seatOf(pid) { return this.seats.indexOf(pid); }
  #player(id) { return this.room.players.find((p) => p.id === id) ?? null; }
  #name(seat) { return this.#player(this.seats[seat])?.name ?? 'Someone'; }
  #active() { return this.seats.map((_, i) => i).filter((i) => !this.out[i]); }

  // ---------- the room's side of the contract ----------
  inProgress() { return this.phase !== 'lobby'; }
  /** The players are the game: nobody can be removed once it has started. */
  removeBlocked() { return this.phase === 'lobby' ? null : 'Players can only be removed before the game starts (end the game first)'; }
  playerRemoved() { /* only possible in the lobby */ }

  // ---------- starting, ending, playing again ----------
  start() {
    if (this.phase !== 'lobby') fail('The game is already under way');
    const players = this.room.players;
    if (players.length < MIN_PLAYERS) fail(`Clue needs at least ${MIN_PLAYERS} players (there ${players.length === 1 ? 'is 1' : `are ${players.length}`})`);
    this.seats = players.slice(0, MAX_PLAYERS).map((p) => p.id);
    this.wins = this.seats.map(() => 0);
    this.games = 0;
    this.firstMover = 0;
    this.#begin();
  }
  #shuffle(list) {
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = Math.min(i, Math.floor(this.room.rng() * (i + 1)));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }
  /** Pick the solution (one of each kind) and deal everything else out round the table. */
  #begin() {
    const n = this.seats.length;
    const pickOne = (kind) => { const [a, b] = RANGE[kind]; return this.#shuffle(Array.from({ length: b - a }, (_, i) => a + i))[0]; };
    this.solution = KINDS.map(pickOne);
    const rest = this.#shuffle(CARDS.map((c) => c.id).filter((id) => !this.solution.includes(id)));
    this.hands = this.seats.map(() => []);
    rest.forEach((id, i) => this.hands[(i + this.firstMover) % n].push(id));
    this.hands.forEach((h) => h.sort((a, b) => a - b));
    this.notes = this.seats.map(() => new Array(COUNT).fill(0));
    this.shown = this.seats.map(() => []);
    this.out = this.seats.map(() => false);
    this.turn = this.firstMover;
    this.stage = 'ask'; this.current = null; this.log = []; this.count = 0; this.last = null; this.winner = null;
    this.phase = 'playing';
    const show = this.room.show;
    if (show) show.say('The case is open!', { sub: `**${this.#name(this.turn)}** goes first`, color: this.#player(this.seats[this.turn])?.color, tone: 'cool', at: 300, sounds: ['gong', { n: 'vo-begin', at: 400 }] });
    this.#changed();
  }
  /** Back to the lobby: everything is cleared and the wins start from nothing. */
  endGame() {
    this.#reset();
    this.room.resetScores();
    this.#changed();
  }
  /** Another game with the same players. The first to move passes to the next seat. */
  playAgain() {
    if (this.phase !== 'over') fail('The game is not over yet');
    this.firstMover = (this.firstMover + 1) % this.seats.length;
    this.#begin();
  }

  // ---------- playing ----------
  #check(pid) {
    if (this.phase !== 'playing') fail('There is no game to play right now');
    const seat = this.#seatOf(pid);
    if (seat < 0) fail('You are not playing this game');
    return seat;
  }
  #card(id, kind) {
    const n = int(id);
    if (!Number.isInteger(n) || n < 0 || n >= COUNT) fail('That is not a card in this game');
    if (kind && CARDS[n].kind !== kind) fail(`That is not a ${kind}`);
    return n;
  }
  /** A suspect, a weapon and a room, from { suspect, weapon, room } or a list, as card ids. */
  #triple(msg) {
    const raw = Array.isArray(msg.cards) ? msg.cards : [msg.suspect, msg.weapon, msg.room];
    if (raw.length !== 3) fail('Pick a suspect, a weapon and a room');
    return KINDS.map((kind, i) => this.#card(raw[i], kind));
  }
  #matching(seat, cards) { return this.hands[seat].filter((id) => cards.includes(id)); }

  /** Your own notebook: tap a card to cycle blank, ruled out, maybe (or set it directly). Private to your phone. */
  mark(pid, id, mark) {
    const seat = this.#check(pid);
    const card = this.#card(id);
    const next = mark === undefined ? (this.notes[seat][card] + 1) % 3 : int(mark);
    if (!Number.isInteger(next) || next < 0 || next > 2) fail('That is not a mark');
    this.notes[seat][card] = next;
    this.#changed();
  }
  clearNotes(pid) {
    const seat = this.#check(pid);
    this.notes[seat] = new Array(COUNT).fill(0);
    this.#changed();
  }

  /** Suggest a suspect, weapon and room. The next player round the table who holds one of them must show it to you. */
  suggest(pid, msg) {
    const seat = this.#check(pid);
    if (seat !== this.turn) fail('It is not your turn');
    if (this.stage !== 'ask') fail('You have already made your suggestion this turn');
    const cards = this.#triple(msg);
    this.count += 1;
    this.current = { n: this.count, seat, cards, passed: [], waiting: null, shownBy: null, options: [] };
    this.stage = 'waiting';
    this.#askNext(1);
    this.#changed();
  }
  /** Go round the table from the player `k` seats after the asker: skip those who cannot show, ask the first who can. */
  #askNext(k) {
    const cur = this.current;
    const n = this.seats.length;
    for (let step = k; step < n; step += 1) {
      const seat = (cur.seat + step) % n;
      const held = this.#matching(seat, cur.cards);
      if (!held.length) { cur.passed.push(seat); continue; }
      if (held.length === 1) { this.#reveal(seat, held[0]); return; }
      cur.waiting = seat; cur.options = held;
      return;
    }
    this.#resolve(null);
  }
  /** `seat` shows the asker `card` (only the asker ever sees which). */
  #reveal(seat, card) {
    const cur = this.current;
    this.shown[cur.seat].push({ n: cur.n, by: seat, card });
    if (this.notes[cur.seat][card] === 0) this.notes[cur.seat][card] = 1;   // a card you have seen is not the answer
    this.#resolve(seat);
  }
  #resolve(by) {
    const cur = this.current;
    cur.waiting = null; cur.options = []; cur.shownBy = by;
    this.stage = 'done';
    this.log.push({ kind: 'suggest', n: cur.n, seat: cur.seat, cards: [...cur.cards], passed: [...cur.passed], shownBy: by });
    if (this.log.length > LOG_KEEP) this.log.shift();
  }
  /** The player who has to show a card picks which one of the matching cards. */
  showCard(pid, id) {
    const seat = this.#check(pid);
    const cur = this.current;
    if (this.stage !== 'waiting' || !cur || cur.waiting !== seat) fail('You do not have to show a card right now');
    const card = this.#card(id);
    if (!cur.options.includes(card)) fail('Show one of the cards that fit the suggestion');
    this.#reveal(seat, card);
    this.#changed();
  }
  /** The player who must show a card is away: show their first matching card for them (the host page or any phone may ask). */
  autoShow() {
    const cur = this.current;
    if (this.phase !== 'playing' || this.stage !== 'waiting' || !cur || cur.waiting === null) fail('Nobody has to show a card right now');
    if (this.room.connected.has(this.seats[cur.waiting])) fail(`${this.#name(cur.waiting)} is still here: wait for them to choose`);
    this.#reveal(cur.waiting, cur.options[0]);
    this.#changed();
  }
  /** The turn passes to the next player who is still in. */
  endTurn(pid) {
    const seat = this.#check(pid);
    if (seat !== this.turn) fail('It is not your turn');
    if (this.stage === 'waiting') fail('Wait for the card to be shown first');
    this.#nextTurn();
    this.#changed();
  }
  #nextTurn() {
    const n = this.seats.length;
    let seat = this.turn;
    for (let i = 0; i < n; i += 1) { seat = (seat + 1) % n; if (!this.out[seat]) break; }
    this.turn = seat;
    this.stage = 'ask';
    this.current = null;
  }
  /** Name the answer. Right wins the game; wrong and you are out (you still show cards for the others). */
  accuse(pid, msg) {
    const seat = this.#check(pid);
    if (seat !== this.turn) fail('It is not your turn');
    if (this.stage === 'waiting') fail('Wait for the card to be shown first');
    const cards = this.#triple(msg);
    const correct = cards.every((id, i) => id === this.solution[i]);
    this.count += 1;
    const entry = { kind: 'accuse', n: this.count, seat, cards, correct };
    this.log.push(entry);
    if (this.log.length > LOG_KEEP) this.log.shift();
    if (correct) { this.#finish(seat, entry, false); this.#changed(); return; }
    this.out[seat] = true;
    const left = this.#active();
    if (left.length === 1) { this.#finish(left[0], entry, true); this.#changed(); return; }
    const show = this.room.show;
    const p = this.#player(this.seats[seat]);
    if (show) show.say('Wrong!', { sub: `**${p?.name ?? 'Someone'}** is out of the case`, color: p?.color, tone: 'hot', at: 600, sounds: ['slam'] });
    this.#nextTurn();
    this.#changed();
  }
  #finish(winner, accusation, byDefault) {
    this.winner = winner;
    this.wins[winner] += 1;
    this.games += 1;
    this.last = { seat: accusation.seat, cards: [...accusation.cards], correct: accusation.correct, byDefault, n: accusation.n };
    this.phase = 'over';
    const show = this.room.show;
    if (!show) return;
    const w = this.#player(this.seats[winner]);
    const names = this.solution.map((id) => CARDS[id].name);
    crown(show, [w].filter(Boolean), { at: 900, sub: byDefault ? `**${w?.name ?? 'Someone'}** is the last detective standing` : `**${w?.name ?? 'Someone'}** solved it: ${names[0]}, the ${names[1]}, ${names[2]}` });
  }

  // ---------- who may do what ----------
  /** Host page and TV actions. */
  act(action) {
    switch (action) {
      case 'start': return this.start();
      case 'endGame': return this.endGame();
      case 'playAgain': return this.playAgain();
      case 'autoShow': return this.autoShow();
      default: throw new GameError(`Unknown action ${action}`);
    }
  }
  /** A message from a phone: any player may start, end and play again (no host to ask). */
  onPlayer(player, msg) {
    const pid = player.id;
    switch (msg.t) {
      case 'start': this.start(); return undefined;
      case 'end-game': this.endGame(); return undefined;
      case 'play-again': this.playAgain(); return undefined;
      case 'mark': this.mark(pid, msg.id, msg.mark); return undefined;
      case 'clear-notes': this.clearNotes(pid); return undefined;
      case 'suggest': this.suggest(pid, msg); return { t: 'ack', what: 'suggest' };
      case 'show': this.showCard(pid, msg.id); return { t: 'ack', what: 'show' };
      case 'auto-show': this.autoShow(); return undefined;
      case 'end-turn': this.endTurn(pid); return { t: 'ack', what: 'end-turn' };
      case 'accuse': this.accuse(pid, msg); return { t: 'ack', what: 'accuse' };
      default: return undefined;
    }
  }

  // ---------- views ----------
  #cardName(id) { return CARDS[id].name; }
  #line() {
    switch (this.phase) {
      case 'lobby': {
        const n = this.room.players.length;
        return n < MIN_PLAYERS ? { text: 'Waiting for players', next: `Clue is for ${MIN_PLAYERS} to ${MAX_PLAYERS} players` } : { text: 'Ready to play', next: 'Anyone presses Start on their phone' };
      }
      case 'playing': {
        const cur = this.current;
        if (this.stage === 'waiting' && cur) return { text: `${this.#name(cur.waiting)} is choosing a card`, next: `to show ${this.#name(cur.seat)}` };
        if (this.stage === 'done' && cur) {
          return { text: cur.shownBy === null ? 'Nobody could show a card' : `${this.#name(cur.shownBy)} showed ${this.#name(cur.seat)} a card`, next: `${this.#name(this.turn)}: accuse, or end your turn` };
        }
        return { text: `${this.#name(this.turn)} to move`, next: 'Make a suggestion, or accuse if you know' };
      }
      default: {
        const l = this.last;
        const names = this.solution.map((id) => this.#cardName(id));
        return { text: `${this.#name(this.winner)} wins!`, next: l?.byDefault ? 'The last detective standing' : `${names[0]}, with the ${names[1]}, in the ${names[2]}` };
      }
    }
  }
  /** Everything the TV and the host page may see: the case (face down), the table, and the public record. */
  publicView() {
    const lobby = this.phase === 'lobby';
    const list = lobby ? this.room.players.map((p, i) => ({ p, seat: i })) : this.seats.map((id, seat) => ({ p: this.#player(id), seat }));
    const over = this.phase === 'over';
    const cur = this.current;
    return {
      game: GAME, scoreFormat: 'none', lobbyTitle: NAME,
      phase: this.phase, status: this.phase,
      minPlayers: MIN_PLAYERS, maxPlayers: MAX_PLAYERS, hosted: this.room.hosts > 0,
      cards: CARDS.map(cardView),
      players: list.filter((x) => x.p).map(({ p, seat }) => ({ id: p.id, name: p.name, color: p.color, seat, connected: this.room.connected.has(p.id), wins: this.wins[seat] ?? 0, cards: lobby ? 0 : (this.hands[seat]?.length ?? 0), out: lobby ? false : !!this.out[seat] })),
      turn: this.phase === 'playing' ? this.turn : null,
      stage: this.phase === 'playing' ? this.stage : null,
      suggestion: this.phase === 'playing' && cur ? { n: cur.n, seat: cur.seat, cards: [...cur.cards], passed: [...cur.passed], waiting: cur.waiting, shownBy: cur.shownBy } : null,
      log: this.log.slice(-LOG_SHOWN).map((e) => ({ ...e, cards: [...e.cards], passed: e.passed ? [...e.passed] : undefined })),
      firstMover: lobby ? null : this.firstMover, games: this.games, count: this.count,
      // Once the game is over the case file is opened.
      solution: over ? [...this.solution] : null,
      last: over && this.last ? { ...this.last } : null,
      winner: over ? this.winner : null,
      lineText: this.#line(),
    };
  }
  /** A phone: the shared view plus this player's own hand, the cards shown to them, their notebook and what they may do now. */
  playerView(player) {
    const v = this.publicView();
    const seat = this.#seatOf(player.id);
    const playing = this.phase !== 'lobby' && seat >= 0;
    const cur = this.current;
    const myTurn = this.phase === 'playing' && seat === this.turn;
    v.me = {
      id: player.id,
      seat: this.phase === 'lobby' ? this.room.players.findIndex((p) => p.id === player.id) : seat,
      playing: this.phase === 'lobby' || seat >= 0,
      myTurn,
      out: playing ? !!this.out[seat] : false,
      hand: playing ? [...this.hands[seat]] : [],
      notes: playing ? [...this.notes[seat]] : new Array(COUNT).fill(0),
      seen: playing ? this.shown[seat].map((s) => ({ ...s })) : [],
      mustShow: this.phase === 'playing' && this.stage === 'waiting' && cur && cur.waiting === seat ? { options: [...cur.options], cards: [...cur.cards], seat: cur.seat } : null,
      canSuggest: myTurn && this.stage === 'ask',
      canAccuse: myTurn && this.stage !== 'waiting',
    };
    return v;
  }
  hostView() { return this.publicView(); }

  // ---------- saving ----------
  toJSON() {
    return {
      phase: this.phase, seats: this.seats, hands: this.hands, solution: this.solution, notes: this.notes, shown: this.shown, out: this.out,
      turn: this.turn, firstMover: this.firstMover, stage: this.stage, current: this.current, log: this.log, count: this.count, last: this.last,
      winner: this.winner, games: this.games, wins: this.wins,
    };
  }
  restore(data) {
    this.#reset();
    const card = (n) => (Number.isInteger(n) && n >= 0 && n < COUNT ? n : null);
    const cardList = (l) => (Array.isArray(l) ? l.map(card).filter((n) => n !== null) : []);
    const triple = (l) => (Array.isArray(l) && l.length === 3 && l.every((n, i) => card(n) !== null && CARDS[n].kind === KINDS[i]) ? [...l] : null);
    const seatOk = (s, n) => Number.isInteger(s) && s >= 0 && s < n;
    this.phase = ['lobby', 'playing', 'over'].includes(data.phase) ? data.phase : 'lobby';
    this.seats = Array.isArray(data.seats) ? data.seats.slice(0, MAX_PLAYERS) : [];
    const n = this.seats.length;
    this.hands = this.seats.map((_, i) => cardList(data.hands?.[i]));
    this.solution = triple(data.solution);
    this.notes = this.seats.map((_, i) => { const l = Array.isArray(data.notes?.[i]) ? data.notes[i] : []; return Array.from({ length: COUNT }, (__, c) => (l[c] === 1 || l[c] === 2 ? l[c] : 0)); });
    this.shown = this.seats.map((_, i) => (Array.isArray(data.shown?.[i]) ? data.shown[i].filter((s) => s && card(s.card) !== null && seatOk(s.by, n)).map((s) => ({ n: int(s.n) || 0, by: s.by, card: s.card })) : []));
    this.out = this.seats.map((_, i) => !!data.out?.[i]);
    this.turn = seatOk(data.turn, n) ? data.turn : 0;
    this.firstMover = seatOk(data.firstMover, n) ? data.firstMover : 0;
    this.stage = ['ask', 'waiting', 'done'].includes(data.stage) ? data.stage : 'ask';
    const c = data.current;
    const ct = c ? triple(c.cards) : null;
    this.current = ct && seatOk(c.seat, n) ? { n: int(c.n) || 0, seat: c.seat, cards: ct, passed: (Array.isArray(c.passed) ? c.passed : []).filter((s) => seatOk(s, n)), waiting: seatOk(c.waiting, n) ? c.waiting : null, shownBy: seatOk(c.shownBy, n) ? c.shownBy : null, options: cardList(c.options) } : null;
    this.log = (Array.isArray(data.log) ? data.log : []).filter((e) => e && triple(e.cards) && seatOk(e.seat, n)).map((e) => (e.kind === 'accuse'
      ? { kind: 'accuse', n: int(e.n) || 0, seat: e.seat, cards: triple(e.cards), correct: !!e.correct }
      : { kind: 'suggest', n: int(e.n) || 0, seat: e.seat, cards: triple(e.cards), passed: (Array.isArray(e.passed) ? e.passed : []).filter((s) => seatOk(s, n)), shownBy: seatOk(e.shownBy, n) ? e.shownBy : null })).slice(-LOG_KEEP);
    this.count = int(data.count) || 0;
    this.last = data.last && triple(data.last.cards) && seatOk(data.last.seat, n) ? { seat: data.last.seat, cards: triple(data.last.cards), correct: !!data.last.correct, byDefault: !!data.last.byDefault, n: int(data.last.n) || 0 } : null;
    this.winner = seatOk(data.winner, n) ? data.winner : null;
    this.games = int(data.games) || 0;
    this.wins = this.seats.map((_, i) => int(data.wins?.[i]) || 0);
    // A game saved half-way without its case file or hands can only start again.
    if (this.phase !== 'lobby' && (n < MIN_PLAYERS || !this.solution || this.hands.some((h) => !h.length))) this.#reset();
    else if (this.phase === 'over' && (this.winner === null || !this.last)) this.#reset();
    else if (this.stage === 'waiting' && (!this.current || this.current.waiting === null)) { this.stage = 'ask'; this.current = null; }
  }
}
