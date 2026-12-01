// No-Brainer: a trivia game about things everybody ought to know, scored backwards. Everyone starts with a full head of
// brain cells and answers every question at once on their own phone (four choices). A right answer costs nothing; a
// wrong answer, or no answer before the clock runs out, costs brain cells. The twist: the easier the question, the
// more it costs to miss it.
//   - A Gimme (everybody knows this) costs 3 brain cells.
//   - A Should-Know costs 2.
//   - A Brain-Bender costs 1.
// Brain cells never go below zero: a drained player keeps playing (and can only stay at zero or go nowhere). After the
// last question the most brain cells left wins. A tie goes to whoever answered quicker over the whole game (the time
// taken on every question, a question not answered counting as the full clock); still level, they share the win.
//
// (An original game in the reverse-scored common-knowledge trivia genre; the name, questions and look are our own.)
//
// No host is needed: anyone starts, skips to the next question, plays again or ends the game from their phone. A host
// page can do the same and pick the question set, the number of questions and the clock.
//
// No sockets, files or real timers: the clock runs from tick(), and every time comes from room.now().
import { GameError, fail, int } from '../../lib.js';
import { crown, finalRound, names } from '../show.js';

const GAME = 'nobrainer';
export const NAME = 'No-Brainer';
export const MIN_PLAYERS = 1;
export const MAX_PLAYERS = 12;
export const START_BRAINS = 20;
export const ALL_SETS = 'all';
export const DEFAULT_SET = 'everyday-basics';
export const LENGTHS = [8, 12, 16];
export const CLOCKS = [15, 20, 30];

/** The three kinds of question, from the easiest (the dearest to miss) to the hardest. */
export const LEVELS = {
  1: { key: 'gimme', name: 'Gimme', cost: 3 },
  2: { key: 'should', name: 'Should-Know', cost: 2 },
  3: { key: 'bender', name: 'Brain-Bender', cost: 1 },
};

export const T = {
  intro: 2600,    // "Question 3 of 12: a Gimme" before the question itself
  reveal: 9000,   // the answer, who missed it and what it cost, before the next question
};

const MAX_SEEN = 3000;   // questions remembered per TV, so the next game asks new ones

const clean = (s) => String(s ?? '').trim();

/** Checks a question set: a title and at least one question with a right answer, one to three wrong ones, and a level of 1 to 3. */
export function validateSet(set) {
  if (!set || typeof set !== 'object') fail('A question set must be an object');
  if (!clean(set.title)) fail('Give the question set a title');
  if (!Array.isArray(set.questions) || !set.questions.length) fail('A No-Brainer set needs at least one question');
  set.questions.forEach((q, n) => {
    const at = `Question ${n + 1}`;
    if (!q || !clean(q.q)) fail(`${at}: write the question`);
    if (!clean(q.a)) fail(`${at}: write the right answer`);
    if (!Array.isArray(q.wrong) || q.wrong.length < 1 || q.wrong.length > 3 || q.wrong.some((w) => !clean(w))) fail(`${at}: write one to three wrong answers`);
    const all = [q.a, ...q.wrong].map((x) => clean(x).toLowerCase());
    if (new Set(all).size !== all.length) fail(`${at}: the answers must all be different`);
    if (q.level !== undefined && ![1, 2, 3].includes(q.level)) fail(`${at}: the level is 1 (Gimme), 2 (Should-Know) or 3 (Brain-Bender)`);
  });
  return true;
}

const keyOf = (q) => clean(q.q).toLowerCase().slice(0, 120);

export class NoBrainerGame {
  constructor(room) {
    this.room = room;
    this.settings = { setId: DEFAULT_SET, count: 12, seconds: 20 };
    this.games = 0;
    this.wins = {};
    this.#reset();
  }

  #reset() {
    this.phase = 'lobby';     // lobby | intro | question | reveal | over
    this.seats = [];          // player ids playing this game, in the order they joined
    this.brains = {};         // pid -> brain cells left
    this.misses = {};         // pid -> questions missed
    this.time = {};           // pid -> ms spent answering, over the whole game (the tie-break)
    this.deck = [];           // the questions for this game: { q, choices, correct, level, cat, fact }
    this.index = -1;          // the question being asked (0-based)
    this.picks = {};          // pid -> { choice, ms } for the current question
    this.lost = {};           // pid -> brain cells lost on the current question (at the reveal)
    this.gained = {};         // pid -> the brain cell won back by the quickest right answer
    this.openedAt = 0;        // room time the question opened
    this.timer = null;        // { kind, at, totalMs, fire }
    this.winners = [];
  }
  #changed() { this.room.changed(); }
  #now() { return this.room.now(); }
  #setTimer(kind, ms, fire) { this.timer = { kind, at: this.#now() + ms, totalMs: ms, fire }; }
  #player(id) { return this.room.players.find((p) => p.id === id) ?? null; }
  #name(pid) { return this.#player(pid)?.name ?? 'Someone'; }
  #shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.room.rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  get question() { return this.deck[this.index] ?? null; }

  // ---------- the room's side of the contract ----------
  inProgress() { return this.phase !== 'lobby'; }
  usesContent(id) { return this.settings.setId === id || this.settings.setId === ALL_SETS; }
  removeBlocked() { return this.phase === 'lobby' ? null : 'Players can only be removed before the game starts (end the game first)'; }
  playerRemoved() { /* only possible in the lobby */ }
  contentChanged(id) {
    if (this.phase === 'lobby' && this.settings.setId === id && !this.room.loadContent(GAME, id)) this.settings.setId = ALL_SETS;
  }
  tick() {
    const t = this.timer;
    if (t && this.#now() >= t.at) { this.timer = null; t.fire(); }
  }

  // ---------- questions ----------
  #sets() {
    const all = () => this.room.listContent(GAME).map((s) => this.room.loadContent(GAME, s.id)).filter(Boolean);
    if (this.settings.setId === ALL_SETS) return all();
    const one = this.room.loadContent(GAME, this.settings.setId);
    return one ? [one] : all();
  }
  /**
   * Deals this game's questions: ones this TV has not asked yet first (all of them again once a set runs out), a mix of the
   * three levels, the choices in a fresh order every time.
   */
  #deal() {
    const pool = [];
    const keys = new Set();
    for (const set of this.#sets()) {
      for (const q of set.questions ?? []) {
        const k = keyOf(q);
        if (!clean(q.q) || keys.has(k)) continue;
        keys.add(k);
        pool.push({ ...q, level: [1, 2, 3].includes(q.level) ? q.level : 2 });
      }
    }
    if (!pool.length) fail('There are no questions to ask: pick another question set');
    const memory = this.room.memory.load(GAME) ?? {};
    let seen = new Set(memory.seen ?? []);
    let fresh = pool.filter((q) => !seen.has(keyOf(q)));
    if (fresh.length < Math.min(this.settings.count, pool.length)) { seen = new Set(); fresh = pool.slice(); }
    this.#shuffle(fresh);
    // Mostly Should-Knows, with Gimmes and Brain-Benders mixed in: take round-robin from the levels, then fill from what is left.
    const by = { 1: [], 2: [], 3: [] };
    for (const q of fresh) by[q.level].push(q);
    const want = Math.min(this.settings.count, fresh.length);
    const pattern = [2, 1, 2, 3];
    const out = [];
    for (let i = 0; out.length < want && i < want * 4; i++) { const q = by[pattern[i % pattern.length]].shift(); if (q) out.push(q); }
    for (const lv of [2, 1, 3]) while (out.length < want && by[lv].length) out.push(by[lv].shift());
    this.#shuffle(out);
    this.deck = out.map((q) => {
      const choices = this.#shuffle([clean(q.a), ...q.wrong.map(clean)]);
      return { q: clean(q.q), choices, correct: choices.indexOf(clean(q.a)), level: q.level, cat: clean(q.cat) || 'Everyday', fact: clean(q.fact) || null };
    });
    const list = [...seen, ...this.deck.map((q) => keyOf(q))].slice(-MAX_SEEN);
    this.room.memory.save(GAME, { ...memory, seen: list });
  }

  // ---------- the game ----------
  start() {
    if (this.phase !== 'lobby') fail('The game is already under way');
    const players = this.room.players;
    if (players.length < MIN_PLAYERS) fail('No-Brainer needs at least one player');
    this.#deal();
    this.seats = players.slice(0, MAX_PLAYERS).map((p) => p.id);
    this.brains = {}; this.misses = {}; this.time = {};
    for (const pid of this.seats) { this.brains[pid] = START_BRAINS; this.misses[pid] = 0; this.time[pid] = 0; }
    this.room.show?.resetLead();
    this.winners = [];
    this.index = -1;
    this.#intro();
  }
  #intro() {
    this.index += 1;
    this.picks = {}; this.lost = {}; this.gained = {};
    this.phase = 'intro';
    this.#setTimer('intro', T.intro, () => this.#open());
    if (this.#isFinal) finalRound(this.room.show, 'Final question!', { sub: 'Misses cost double', at: 200 });
    this.#changed();
  }
  #open() {
    this.phase = 'question';
    this.openedAt = this.#now();
    this.#setTimer('answer', this.settings.seconds * 1000, () => this.#reveal());
    this.#changed();
  }
  /** The players who still have to answer: everyone playing who is here and has not locked in. */
  #waitingOn() { return this.seats.filter((pid) => this.picks[pid] === undefined && this.room.connected.has(pid)); }
  answer(pid, choice) {
    if (this.phase !== 'question') fail('There is no question to answer right now');
    if (!this.seats.includes(pid)) fail('You are not playing this game');
    if (this.picks[pid] !== undefined) fail('You have already locked in an answer');
    const c = int(choice);
    if (!(c >= 0 && c < this.question.choices.length)) fail('Pick one of the answers');
    this.picks[pid] = { choice: c, ms: Math.max(0, Math.round(this.#now() - this.openedAt)) };
    if (!this.#waitingOn().length) this.#reveal(); else this.#changed();
  }
  /** Time is up, or everyone has answered: show the answer and take the brain cells. */
  #reveal() {
    if (this.phase !== 'question') return;
    const q = this.question;
    const cost = LEVELS[q.level].cost * (this.#isFinal ? 2 : 1);
    const full = this.settings.seconds * 1000;
    this.lost = {}; this.gained = {};
    for (const pid of this.seats) {
      const pick = this.picks[pid];
      // Someone who has dropped off and gave no answer is not charged for it.
      if (!pick && !this.room.connected.has(pid)) continue;
      this.time[pid] += pick ? pick.ms : full;
      if (pick && pick.choice === q.correct) continue;
      this.misses[pid] += 1;
      const take = Math.min(cost, this.brains[pid]);
      this.brains[pid] -= take;
      this.lost[pid] = take;
    }
    // Brain boost: the quickest right answer wins a brain cell back (never above the start), when there is a race to win.
    const right = this.seats.filter((pid) => this.picks[pid]?.choice === q.correct);
    const quickest = right.sort((a, b) => this.picks[a].ms - this.picks[b].ms)[0];
    if (quickest && this.seats.length >= 2 && this.brains[quickest] < START_BRAINS) {
      this.brains[quickest] += 1;
      this.gained[quickest] = 1;
    }
    this.#callOut();
    this.phase = 'reveal';
    this.#setTimer('reveal', T.reveal, () => this.next());
    this.#changed();
  }
  /** The big moments of an answer: everyone got it, nobody did, only one did, or someone is nearly out of brain cells. */
  #callOut() {
    const show = this.room.show;
    if (!show) return;
    const q = this.question;
    const asked = this.seats.filter((pid) => this.picks[pid] || pid in this.lost);
    const right = asked.filter((pid) => this.picks[pid]?.choice === q.correct);
    const p = (pid) => this.#player(pid);
    const at = 600;
    if (asked.length >= 2 && right.length === asked.length) {
      show.say('Flawless!', { sub: 'Everybody got it', tone: 'good', at, sounds: ['vo-flawless', { n: 'clap', at: 300 }] });
    } else if (asked.length >= 2 && !right.length) {
      show.say('Duh!', { sub: LEVELS[q.level]?.key === 'gimme' ? 'Nobody got the easy one' : 'Nobody got it', tone: 'bad', at, sounds: ['fail', { n: 'laugh', at: 500 }] });
    } else if (asked.length >= 3 && right.length === 1) {
      show.say('Big brain!', { sub: `Only **${p(right[0])?.name ?? 'Someone'}** knew it`, color: p(right[0])?.color, tone: 'cool', at, sounds: ['lonewolf'] });
    }
    // The quickest right answer, when it was really quick.
    const fastest = right.slice().sort((a, b) => this.picks[a].ms - this.picks[b].ms)[0];
    if (fastest && asked.length >= 2 && right.length < asked.length && this.picks[fastest].ms < 3000) {
      show.say('Lightning!', { sub: `**${p(fastest)?.name ?? 'Someone'}** in ${(this.picks[fastest].ms / 1000).toFixed(1)} seconds${this.gained[fastest] ? ': +1 brain cell' : ''}`, color: p(fastest)?.color, tone: 'fun', at: at + 200, sounds: ['zoom'] });
    }
    const low = this.seats.filter((pid) => this.lost[pid] && this.brains[pid] > 0 && this.brains[pid] <= 3);
    if (low.length) show.say('Danger zone!', { sub: `**${names(low.map((pid) => p(pid)?.name ?? 'Someone'))}** nearly out of brain cells`, color: p(low[0])?.color, tone: 'hot', at: at + 400, sounds: ['heartbeat'] });
    show.lead(this.seats.map((pid) => ({ id: pid, name: p(pid)?.name ?? 'Someone', color: p(pid)?.color, score: this.brains[pid] })), { at: at + 600 });
  }
  /** On from the answer: the next question, or the end of the game. Anyone may hurry it along. */
  next() {
    if (this.phase === 'intro') { this.timer = null; this.#open(); return; }
    if (this.phase === 'question') { this.timer = null; this.#reveal(); return; }
    if (this.phase !== 'reveal') fail('Nothing to move on from right now');
    this.timer = null;
    if (this.index + 1 < this.deck.length) { this.#intro(); return; }
    this.#finish();
  }
  /** The last question of the game: misses cost double. */
  get #isFinal() { return this.deck.length > 1 && this.index === this.deck.length - 1; }
  /** Everyone playing, best first: most brain cells, then the quickest. */
  standings() {
    return this.seats.slice().sort((a, b) => (this.brains[b] - this.brains[a]) || (this.time[a] - this.time[b]));
  }
  #finish() {
    const order = this.standings();
    const top = order[0];
    this.winners = order.filter((pid) => this.brains[pid] === this.brains[top] && this.time[pid] === this.time[top]);
    for (const pid of this.winners) this.wins[pid] = (this.wins[pid] ?? 0) + 1;
    this.games += 1;
    this.phase = 'over';
    this.timer = null;
    crown(this.room.show, this.winners.map((pid) => this.#player(pid)).filter(Boolean), { at: 1800 });
    this.#changed();
  }
  endGame() {
    this.#reset();
    this.room.resetScores?.();
    this.#changed();
  }
  playAgain() {
    if (this.phase !== 'over') fail('The game is not over yet');
    this.phase = 'lobby';
    this.start();
  }

  // ---------- settings (lobby) ----------
  setSet(id) {
    if (this.phase !== 'lobby') fail('Change the questions before the game starts');
    const want = String(id ?? '');
    if (want !== ALL_SETS && !this.room.loadContent(GAME, want)) fail('No such question set');
    this.settings.setId = want;
    this.#changed();
  }
  setCount(n) {
    if (this.phase !== 'lobby') fail('Change this before the game starts');
    const v = int(n);
    if (!LENGTHS.includes(v)) fail(`Play ${LENGTHS.join(', ')} questions`);
    this.settings.count = v;
    this.#changed();
  }
  setSeconds(n) {
    if (this.phase !== 'lobby') fail('Change this before the game starts');
    const v = int(n);
    if (!CLOCKS.includes(v)) fail(`The clock is ${CLOCKS.join(', ')} seconds`);
    this.settings.seconds = v;
    this.#changed();
  }

  // ---------- who may do what ----------
  /** Host page and TV actions. */
  act(action, a = {}) {
    switch (action) {
      case 'start': return this.start();
      case 'next': return this.next();
      case 'endGame': return this.endGame();
      case 'playAgain': return this.playAgain();
      case 'setSet': return this.setSet(a.id);
      case 'setCount': return this.setCount(a.n);
      case 'setSeconds': return this.setSeconds(a.n);
      default: throw new GameError(`Unknown action ${action}`);
    }
  }
  /** A message from a phone. Anyone may start, move on, play again or end the game. */
  onPlayer(player, msg) {
    switch (msg.t) {
      case 'start': this.start(); return undefined;
      case 'next':
        // A phone may hurry along the pause before a question or after the answer, never the clock while others think.
        if (this.phase === 'question') fail('Wait for everyone to answer');
        this.next(); return undefined;
      case 'play-again': this.playAgain(); return undefined;
      case 'end-game': this.endGame(); return undefined;
      case 'answer': this.answer(player.id, msg.choice); return { t: 'ack', what: 'answer' };
      default: return undefined;
    }
  }

  // ---------- views ----------
  #timerView() {
    const t = this.timer;
    if (!t) return null;
    return { kind: t.kind, totalMs: t.totalMs, leftMs: Math.max(0, Math.round(t.at - this.#now())), timedOut: false };
  }
  #line() {
    const q = this.question;
    switch (this.phase) {
      case 'lobby': return { text: 'Waiting for players', next: 'Anyone presses Start on their phone' };
      case 'intro': return { text: `Question ${this.index + 1} of ${this.deck.length}`, next: `${q.cat}: a ${LEVELS[q.level].name}. Miss it and lose ${LEVELS[q.level].cost}` };
      case 'question': {
        const left = this.#waitingOn().length;
        return { text: `Question ${this.index + 1} of ${this.deck.length}`, next: left ? `Waiting for ${left} more` : 'Everyone has locked in' };
      }
      case 'reveal': {
        const missed = Object.keys(this.lost);
        const who = missed.map((pid) => this.#name(pid));
        return { text: `The answer: ${q.choices[q.correct]}`, next: !missed.length ? 'Everyone knew that one!' : missed.length === this.seats.length ? 'Nobody knew that!' : `${who.length > 1 ? `${who.slice(0, -1).join(', ')} and ${who[who.length - 1]}` : who[0]} should have known that!` };
      }
      default: {
        const names = this.winners.map((pid) => this.#name(pid));
        return { text: names.length > 1 ? `${names.join(' and ')} tie!` : `${names[0] ?? 'Someone'} wins!`, next: 'Most brain cells left' };
      }
    }
  }
  publicView() {
    const lobby = this.phase === 'lobby';
    const ids = lobby ? this.room.players.map((p) => p.id) : this.seats;
    const order = lobby ? ids : this.standings();
    const q = this.question;
    const v = {
      game: GAME, scoreFormat: 'none', lobbyTitle: NAME,
      phase: this.phase, status: this.phase, hosted: this.room.hosts > 0,
      minPlayers: MIN_PLAYERS, maxPlayers: MAX_PLAYERS, startBrains: START_BRAINS,
      levels: [1, 2, 3].map((n) => ({ level: n, ...LEVELS[n] })),
      settings: { ...this.settings },
      number: Math.max(0, this.index + 1), total: lobby ? this.settings.count : this.deck.length,
      players: ids.map((id) => {
        const p = this.#player(id);
        if (!p) return null;
        return {
          id, name: p.name, color: p.color, connected: this.room.connected.has(id), wins: this.wins[id] ?? 0,
          brains: this.brains[id] ?? START_BRAINS, misses: this.misses[id] ?? 0, rank: order.indexOf(id) + 1,
          answered: this.phase === 'question' ? this.picks[id] !== undefined : this.phase === 'reveal' ? this.picks[id] !== undefined : false,
        };
      }).filter(Boolean),
      timer: this.phase === 'question' ? this.#timerView() : null,
      games: this.games,
      winners: this.phase === 'over' ? this.winners.slice() : [],
      lineText: this.#line(),
    };
    if (lobby) {
      v.sets = this.room.listContent(GAME).map((s) => ({ id: s.id, title: s.title })).slice(0, 40);
      v.setTitle = this.settings.setId === ALL_SETS ? 'All question sets' : (this.room.listContent(GAME).find((s) => s.id === this.settings.setId)?.title ?? '');
    }
    if (q && this.phase !== 'lobby' && this.phase !== 'over') {
      const lv = LEVELS[q.level];
      v.question = { cat: q.cat, level: q.level, levelName: lv.name, cost: lv.cost * (this.#isFinal ? 2 : 1), final: this.#isFinal };
      if (this.phase !== 'intro') { v.question.text = q.q; v.question.choices = q.choices.slice(); }
      if (this.phase === 'reveal') {
        v.question.correct = q.correct;
        v.question.fact = q.fact;
        v.reveal = {
          picks: this.seats.map((pid) => ({ id: pid, choice: this.picks[pid]?.choice ?? null, missed: this.lost[pid] !== undefined, lost: this.lost[pid] ?? 0, gained: this.gained?.[pid] ?? 0 })),
          missed: Object.keys(this.lost).length,
        };
      }
    }
    return v;
  }
  /** A phone: the shared view, and what this player picked and can do. */
  playerView(player) {
    const v = this.publicView();
    const playing = this.phase === 'lobby' || this.seats.includes(player.id);
    v.me = {
      id: player.id, playing,
      choice: this.picks[player.id]?.choice ?? null,
      canAnswer: this.phase === 'question' && playing && this.picks[player.id] === undefined,
    };
    return v;
  }
  /** The host may read the question out, so the host sees the right answer while it is being asked. */
  hostView() {
    const v = this.publicView();
    if (this.phase === 'question' && v.question) v.question.correct = this.question.correct;
    return v;
  }

  // ---------- saving ----------
  toJSON() {
    return {
      settings: this.settings, phase: this.phase, seats: this.seats, brains: this.brains, misses: this.misses, time: this.time,
      deck: this.deck, index: this.index, picks: this.picks, lost: this.lost, winners: this.winners, games: this.games, wins: this.wins,
    };
  }
  restore(d) {
    this.#reset();
    this.settings = { setId: DEFAULT_SET, count: 12, seconds: 20, ...(d.settings ?? {}) };
    if (!LENGTHS.includes(this.settings.count)) this.settings.count = 12;
    if (!CLOCKS.includes(this.settings.seconds)) this.settings.seconds = 20;
    this.phase = ['lobby', 'intro', 'question', 'reveal', 'over'].includes(d.phase) ? d.phase : 'lobby';
    this.seats = Array.isArray(d.seats) ? d.seats.map(String) : [];
    const nums = (o) => Object.fromEntries(this.seats.map((pid) => [pid, Math.max(0, int(o?.[pid]) || 0)]));
    this.brains = nums(d.brains); this.misses = nums(d.misses); this.time = nums(d.time);
    this.deck = Array.isArray(d.deck) ? d.deck.filter((q) => q && Array.isArray(q.choices) && Number.isInteger(q.correct) && LEVELS[q.level]) : [];
    this.index = Number.isInteger(d.index) ? d.index : -1;
    this.picks = d.picks && typeof d.picks === 'object' ? { ...d.picks } : {};
    this.lost = d.lost && typeof d.lost === 'object' ? { ...d.lost } : {};
    this.winners = Array.isArray(d.winners) ? d.winners.map(String) : [];
    this.games = int(d.games) || 0;
    this.wins = d.wins && typeof d.wins === 'object' ? { ...d.wins } : {};
    if (this.phase !== 'lobby' && this.phase !== 'over' && !this.question) { this.phase = 'lobby'; return; }
    // A clock that was running starts again (timers do not survive a restart).
    if (this.phase === 'intro') this.#setTimer('intro', T.intro, () => this.#open());
    if (this.phase === 'question') { this.openedAt = this.#now(); this.#setTimer('answer', this.settings.seconds * 1000, () => this.#reveal()); }
    if (this.phase === 'reveal') this.#setTimer('reveal', T.reveal, () => this.next());
  }
}
