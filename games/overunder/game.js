// Over Under: the "more or less?" guessing game, for 2 to 12 players, each on their own phone.
//
// Each question has a number for an answer ("How many hours a day does a koala sleep?") and a line ("12 hours"). Everyone
// secretly picks MORE or LESS on their phone before the clock runs out, then the TV counts up to the real answer.
//  - Right: 10 points. A player has two Sure Things per game: played on a question, a right answer is worth 20 and a wrong
//    one costs 10.
//  - The last question is the Bullseye (unless it is switched off): no line, everyone types their best guess at the number.
//    The closest guess scores 30 (a dead-on guess 50); a tie for closest scores for everyone in it.
//  - The most points after the last question wins; equal top scores share the win.
//
// It is the classic party "more or less" game with an original name, look and questions.
//
// No host is needed: any player starts, moves on from an answer, plays again and ends the game. A host page, if there is
// one, can do the same and choose the length and the question set. Questions this TV has already asked are remembered, so
// the next game asks new ones.
//
// No sockets, files or real timers: the clocks run from tick(), and every time comes from room.now().
import { GameError, fail, int } from '../../lib.js';
import { crown, finalRound, names, DRUMROLL_HIT_MS } from '../show.js';

const GAME = 'overunder';
export const NAME = 'Over Under';
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 12;
export const ALL_SETS = 'all';
export const DEFAULT_SET = 'family-mix';
export const LENGTHS = [6, 10, 15];
export const SURE_THINGS = 2;

export const POINTS = { right: 10, sureRight: 20, sureWrong: -10, bullseye: 30, exact: 50, wolf: 10, streak: 5 };
/** On a streak of this many right answers in a row (or more), each right answer earns POINTS.streak on top. */
export const HOT = 3;

export const T = {
  intro: 3500,       // "Question 3 of 10" before the clock starts
  vote: 20000,       // the clock for MORE or LESS
  guess: 30000,      // the clock for the Bullseye guess
  reveal: 9000,      // the answer, before the next question by itself
  bullReveal: 11000,
};

/** When the TV's count of an answer lands (public/games/overunder/tv.js COUNT_MS), for the moments that come with it. */
const COUNT_AT = 2600;

const MAX_SEEN = 3000;
const keyOf = (q) => String(q.q).trim().toLowerCase().slice(0, 120);
const num = (v) => (typeof v === 'number' ? v : Number(String(v ?? '').replace(/[, ]/g, '')));

/** Checks a question set: a title and at least one question, each with a number answer and a different number for the line. */
export function validateSet(set) {
  if (!set || typeof set !== 'object') fail('A question set must be an object');
  if (!String(set.title ?? '').trim()) fail('Give the question set a title');
  if (!Array.isArray(set.questions) || !set.questions.length) fail('Add at least one question');
  set.questions.forEach((q, i) => {
    const n = `Question ${i + 1}`;
    if (!q || !String(q.q ?? '').trim()) fail(`${n}: write the question`);
    if (!Number.isFinite(num(q.a))) fail(`${n}: the answer must be a number`);
    if (!Number.isFinite(num(q.line))) fail(`${n}: the line must be a number`);
    if (num(q.a) === num(q.line)) fail(`${n}: the line cannot be the answer itself`);
  });
  return true;
}

/** Shows a number the way people say it: 1,083 or 1.5 or 3 billion. */
export function say(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return String(n);
  const abs = Math.abs(v);
  const words = [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']];
  for (const [size, word] of words) {
    if (abs >= size) {
      const x = v / size;
      return `${Number.isInteger(x) ? x : Number(x.toFixed(x < 10 ? 1 : 0))} ${word}`;
    }
  }
  return Number.isInteger(v) ? v.toLocaleString('en-US') : String(Number(v.toFixed(2)));
}

export class OverUnderGame {
  constructor(room) {
    this.room = room;
    this.settings = { length: 10, bullseye: true, setId: DEFAULT_SET };
    this.#reset();
  }

  #reset() {
    this.phase = 'lobby';     // lobby | intro | vote | reveal | over
    this.seats = [];          // player ids playing this game
    this.questions = [];      // the questions of this game, picked at the start
    this.index = -1;          // the question being asked
    this.votes = {};          // pid -> { pick: 'more'|'less', sure: bool } (or { guess: n } on the Bullseye)
    this.sure = {};           // pid -> Sure Things left
    this.streak = {};         // pid -> right answers in a row
    this.result = null;       // the scored result of the last question
    this.timer = null;        // { at, totalMs, kind }
    this.winners = [];
    this.games = 0;
    this.wins = {};
  }
  #changed() { this.room.changed(); }
  #now() { return this.room.now(); }
  #player(id) { return this.room.players.find((p) => p.id === id) ?? null; }
  #name(id) { return this.#player(id)?.name ?? 'Someone'; }
  #shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.room.rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  #setTimer(ms, kind) { this.timer = { at: this.#now() + ms, totalMs: ms, kind }; }
  get #q() { return this.questions[this.index] ?? null; }
  get #isBull() { return !!this.#q?.bull; }
  /** Double Down: the last More-or-Less question (before the Bullseye) counts twice, in a game of four or more. */
  get #isDouble() {
    const q = this.#q;
    if (!q || q.bull) return false;
    const regular = this.questions.filter((x) => !x.bull);
    return regular.length >= 4 && regular.at(-1) === q;
  }

  // ---------- the room's side of the contract ----------
  inProgress() { return this.phase !== 'lobby'; }
  usesContent(id) { return this.settings.setId === id || this.settings.setId === ALL_SETS; }
  contentChanged(id) {
    if (this.phase === 'lobby' && this.settings.setId === id && !this.room.loadContent(GAME, id)) this.settings.setId = ALL_SETS;
  }
  removeBlocked() { return null; }
  playerRemoved(id) {
    this.seats = this.seats.filter((x) => x !== id);
    delete this.votes[id];
  }
  tick() {
    const t = this.timer;
    if (t && this.#now() >= t.at) {
      this.timer = null;
      if (this.phase === 'intro') this.#open();
      else if (this.phase === 'vote') this.#score();
      else if (this.phase === 'reveal') this.#next();
      return;
    }
    // Everyone who is here has answered: no need to wait for the clock.
    if (this.phase === 'vote') {
      const here = this.seats.filter((id) => this.room.connected.has(id));
      if (here.length && here.every((id) => id in this.votes)) { this.timer = null; this.#score(); }
    }
  }

  // ---------- questions ----------
  #sets() {
    const all = () => this.room.listContent(GAME).map((s) => this.room.loadContent(GAME, s.id)).filter(Boolean);
    if (this.settings.setId === ALL_SETS) return all();
    const one = this.room.loadContent(GAME, this.settings.setId);
    return one ? [one] : all();
  }
  #pool() {
    const seen = new Set();
    const pool = [];
    for (const set of this.#sets()) {
      for (const q of set.questions ?? []) {
        const k = keyOf(q);
        if (seen.has(k) || !Number.isFinite(num(q.a)) || !Number.isFinite(num(q.line)) || num(q.a) === num(q.line)) continue;
        seen.add(k);
        pool.push({ q: String(q.q).trim(), a: num(q.a), line: num(q.line), unit: String(q.unit ?? '').trim(), c: String(q.c ?? '').trim(), fact: String(q.fact ?? '').trim(), lineText: String(q.lineText ?? '').trim() });
      }
    }
    return pool;
  }
  /** Picks this game's questions, new to this TV where it can; the Bullseye is one whose answer is a sensible number to type. */
  #pick(count, bullseye) {
    const pool = this.#pool();
    if (!pool.length) fail('That question set has no questions');
    const memory = this.room.memory.load(GAME) ?? {};
    let seen = new Set(memory.seen ?? []);
    let fresh = pool.filter((q) => !seen.has(keyOf(q)));
    if (fresh.length < count + (bullseye ? 1 : 0)) {
      // Not enough new ones left: forget this set's questions and start it over.
      for (const q of pool) seen.delete(keyOf(q));
      fresh = pool;
    }
    this.#shuffle(fresh);
    const typeable = (q) => Number.isInteger(q.a) && q.a >= 10 && q.a <= 100000;
    let bull = null;
    if (bullseye) {
      const at = fresh.findIndex(typeable);
      if (at >= 0) [bull] = fresh.splice(at, 1);
    }
    const picked = fresh.slice(0, count).map((q) => ({ ...q }));
    if (bull) picked.push({ ...bull, bull: true });
    const list = [...seen, ...picked.map(keyOf)].slice(-MAX_SEEN);
    this.room.memory.save(GAME, { ...memory, seen: list });
    return picked;
  }

  // ---------- starting, ending, playing again ----------
  start() {
    if (this.phase !== 'lobby') fail('The game is already under way');
    const players = this.room.players;
    if (players.length < MIN_PLAYERS) fail(`${NAME} needs at least ${MIN_PLAYERS} players`);
    this.seats = players.slice(0, MAX_PLAYERS).map((p) => p.id);
    this.games = 0;
    this.wins = {};
    this.#begin();
  }
  #begin() {
    this.room.show?.resetLead();
    this.questions = this.#pick(this.settings.length, this.settings.bullseye);
    this.room.resetScores?.();
    this.sure = Object.fromEntries(this.seats.map((id) => [id, SURE_THINGS]));
    this.streak = {};
    this.winners = [];
    this.index = -1;
    this.#next();
  }
  endGame() {
    const keepSettings = { ...this.settings };
    this.#reset();
    this.settings = keepSettings;
    this.room.resetScores?.();
    this.#changed();
  }
  playAgain() {
    if (this.phase !== 'over') fail('The game is not over yet');
    // Anyone who joined while the last game was on plays this one.
    for (const p of this.room.players) if (!this.seats.includes(p.id) && this.seats.length < MAX_PLAYERS) this.seats.push(p.id);
    this.#begin();
  }

  // ---------- one question ----------
  #next() {
    this.votes = {};
    this.result = null;
    if (this.index + 1 >= this.questions.length) { this.#finish(); return; }
    this.index += 1;
    this.phase = 'intro';
    this.#setTimer(T.intro, 'intro');
    if (this.index === this.questions.length - 1 && this.questions.length > 1) {
      finalRound(this.room.show, this.#isBull ? 'Bullseye!' : 'Final question!', { sub: this.#isBull ? 'Closest guess takes it' : this.#isDouble ? 'Double points!' : undefined, at: 300 });
    } else if (this.#isDouble) {
      this.room.show?.say('Double down!', { sub: 'Every point on this one counts twice', tone: 'hot', at: 300, hold: 1900, sounds: ['riser', { n: 'jackpot', at: 700 }] });
    }
    this.#changed();
  }
  #open() {
    this.phase = 'vote';
    this.#setTimer(this.#isBull ? T.guess : T.vote, this.#isBull ? 'guess' : 'vote');
    this.#changed();
  }
  #score() {
    const q = this.#q;
    const right = q.a > q.line ? 'more' : 'less';
    const rows = [];
    if (q.bull) {
      const guesses = this.seats.filter((id) => Number.isFinite(this.votes[id]?.guess)).map((id) => ({ id, guess: this.votes[id].guess, off: Math.abs(this.votes[id].guess - q.a) }));
      const best = guesses.length ? Math.min(...guesses.map((g) => g.off)) : null;
      for (const id of this.seats) {
        const g = guesses.find((x) => x.id === id);
        const won = !!g && g.off === best;
        const points = won ? (g.off === 0 ? POINTS.exact : POINTS.bullseye) : 0;
        rows.push({ id, guess: g ? g.guess : null, off: g ? g.off : null, right: won, points, exact: won && g.off === 0 });
      }
    } else {
      const voted = this.seats.filter((id) => this.votes[id]);
      const rightIds = voted.filter((id) => this.votes[id].pick === right);
      const wolf = voted.length >= 3 && rightIds.length === 1 ? rightIds[0] : null;   // the only one who got it
      const times = this.#isDouble ? 2 : 1;
      // A room split down the middle (or a question worth double) waits for the answer with a drumroll: its hit lands as
      // the TV's count does.
      const more = voted.filter((id) => this.votes[id].pick === 'more').length;
      if (this.room.show && voted.length >= 2 && (more * 2 === voted.length || times > 1)) this.room.show.sound([{ n: 'drumroll', at: 0 }], COUNT_AT - DRUMROLL_HIT_MS);
      for (const id of this.seats) {
        const v = this.votes[id];
        if (!v) { rows.push({ id, pick: null, sure: false, right: false, points: 0 }); this.streak[id] = 0; continue; }
        const ok = v.pick === right;
        this.streak[id] = ok ? (this.streak[id] ?? 0) + 1 : 0;
        const base = v.sure ? (ok ? POINTS.sureRight : POINTS.sureWrong) : (ok ? POINTS.right : 0);
        const bonus = (id === wolf ? POINTS.wolf : 0) + (ok && this.streak[id] >= HOT ? POINTS.streak : 0);
        const row = { id, pick: v.pick, sure: !!v.sure, right: ok, points: (base + bonus) * times, streak: this.streak[id] };
        if (bonus) row.bonus = bonus * times;
        if (id === wolf) row.wolf = true;
        if (times > 1) row.double = true;
        rows.push(row);
      }
    }
    for (const r of rows) {
      const u = this.room.unit?.(r.id) ?? this.#player(r.id);
      if (u) u.score = (u.score ?? 0) + r.points;
    }
    this.result = { n: this.index, right: q.bull ? null : right, rows };
    this.#callOut(rows, !!q.bull);
    this.phase = 'reveal';
    this.#setTimer(q.bull ? T.bullReveal : T.reveal, 'reveal');
    this.#changed();
  }
  /** The big moments of an answer, after the TV's count lands: a lone wolf, a streak, a bold bet that paid, a new leader. */
  #callOut(rows, bull) {
    const show = this.room.show;
    if (!show) return;
    const at = COUNT_AT;
    const who = (r) => this.#player(r.id);
    const voted = rows.filter((r) => r.pick || r.guess !== null && r.guess !== undefined);
    const right = rows.filter((r) => r.right);
    const exact = rows.find((r) => r.exact);
    if (bull && exact) {
      show.say('Bullseye!', { sub: `**${who(exact)?.name ?? 'Someone'}** nailed it exactly`, color: who(exact)?.color, tone: 'hot', at, sounds: ['jackpot', { n: 'cheer', at: 300 }] });
    } else if (!bull && voted.length >= 3 && right.length === 1) {
      const p = who(right[0]);
      show.say('Lone wolf!', { sub: `Only **${p?.name ?? 'Someone'}** got it right: +${POINTS.wolf * (right[0].double ? 2 : 1)} bonus`, color: p?.color, tone: 'cool', at, sounds: ['lonewolf'] });
    } else if (!bull && voted.length >= 2 && right.length === 0) {
      show.say('Nobody!', { sub: 'Everyone got that one wrong', tone: 'bad', at, sounds: ['flop', { n: 'laugh', at: 400 }] });
    } else if (!bull && voted.length >= 3 && right.length === voted.length) {
      show.say('Everybody knew it!', { tone: 'good', at, sounds: ['clap'] });
    }
    const hot = rows.filter((r) => r.streak >= HOT && (r.streak - HOT) % 2 === 0);
    if (hot.length) {
      const list = hot.map(who).filter(Boolean);
      const top = Math.max(...hot.map((r) => r.streak));
      show.say(top >= 5 ? 'Unstoppable!' : 'On fire!', { sub: `**${names(list.map((p) => p.name))}**: ${top} in a row, +${POINTS.streak} a question`, color: list[0]?.color, tone: 'hot', at: at + 200, sounds: ['streak', { n: 'vo-combo', at: 150 }] });
    }
    const sureMiss = rows.filter((r) => r.sure && !r.right);
    if (!hot.length && sureMiss.length && voted.length >= 2) {
      const p = who(sureMiss[0]);
      show.say('Not so sure!', { sub: `**${p?.name ?? 'Someone'}** bet a Sure Thing and lost`, color: p?.color, tone: 'bad', at: at + 200, sounds: ['boing'] });
    }
    show.lead(this.seats.map((id) => ({ id, name: this.#name(id), color: this.#player(id)?.color, score: this.#player(id)?.score ?? 0 })), { at: at + 400 });
  }
  #finish() {
    const scores = this.seats.map((id) => ({ id, score: this.#player(id)?.score ?? 0 }));
    const top = scores.length ? Math.max(...scores.map((s) => s.score)) : 0;
    this.winners = scores.filter((s) => s.score === top).map((s) => s.id);
    for (const id of this.winners) this.wins[id] = (this.wins[id] ?? 0) + 1;
    this.games += 1;
    this.phase = 'over';
    this.timer = null;
    crown(this.room.show, this.winners.map((id) => this.#player(id)).filter(Boolean), { at: 2400 });
    this.#changed();
  }

  // ---------- moves ----------
  #voter(pid) {
    if (this.phase !== 'vote') fail('There is nothing to answer right now');
    if (!this.seats.includes(pid)) fail('You are not playing this game');
    if (pid in this.votes) fail('You already locked in your answer');
  }
  vote(pid, pick, sure) {
    this.#voter(pid);
    if (this.#isBull) fail('This one needs a number: type your guess');
    if (pick !== 'more' && pick !== 'less') fail('Pick More or Less');
    const useSure = !!sure;
    if (useSure) {
      if ((this.sure[pid] ?? 0) < 1) fail('You have no Sure Things left');
      this.sure[pid] -= 1;
    }
    this.votes[pid] = { pick, sure: useSure };
    this.#changed();
  }
  guess(pid, value) {
    this.#voter(pid);
    if (!this.#isBull) fail('Pick More or Less');
    const v = num(value);
    if (!Number.isFinite(v) || v < 0 || v > 1e13) fail('Type a number');
    this.votes[pid] = { guess: Math.round(v * 100) / 100 };
    this.#changed();
  }
  /** Moves on from an answer before its clock runs out (anyone may: everyone has seen it). */
  skip() {
    if (this.phase === 'reveal' || this.phase === 'intro') {
      this.timer = null;
      if (this.phase === 'intro') this.#open(); else this.#next();
      return;
    }
    fail('Nothing to move on from right now');
  }
  /** Closes the voting before the clock runs out (a host, or when someone is clearly not coming back). */
  closeVoting() {
    if (this.phase !== 'vote') fail('Nobody is answering right now');
    this.timer = null;
    this.#score();
  }
  setRules({ length, bullseye, setId } = {}) {
    if (this.phase !== 'lobby') fail('Change the rules before the game starts');
    if (length !== undefined) {
      const n = int(length);
      if (!LENGTHS.includes(n)) fail(`A game is ${LENGTHS.join(', ')} questions`);
      this.settings.length = n;
    }
    if (bullseye !== undefined) this.settings.bullseye = !!bullseye;
    if (setId !== undefined) {
      if (setId !== ALL_SETS && !this.room.loadContent(GAME, setId)) fail('No such question set');
      this.settings.setId = setId;
    }
    this.#changed();
  }

  // ---------- who may do what ----------
  act(action, args = {}) {
    switch (action) {
      case 'start': return this.start();
      case 'endGame': return this.endGame();
      case 'playAgain': return this.playAgain();
      case 'next': return this.skip();
      case 'closeVoting': return this.closeVoting();
      case 'setRules': return this.setRules(args);
      default: throw new GameError(`Unknown action ${action}`);
    }
  }
  onPlayer(player, msg) {
    const pid = player.id;
    switch (msg.t) {
      case 'start': this.start(); return undefined;
      case 'end-game': this.endGame(); return undefined;
      case 'play-again': this.playAgain(); return undefined;
      case 'next': this.skip(); return undefined;
      case 'rules': this.setRules({ length: msg.length, bullseye: msg.bullseye, setId: msg.setId }); return undefined;
      case 'vote': this.vote(pid, msg.pick, msg.sure); return { t: 'ack', what: 'vote' };
      case 'guess': this.guess(pid, msg.value); return { t: 'ack', what: 'guess' };
      default: return undefined;
    }
  }

  // ---------- views ----------
  #timerView() {
    const t = this.timer;
    if (!t) return null;
    return { kind: t.kind, totalMs: t.totalMs, leftMs: Math.max(0, Math.round(t.at - this.#now())), timedOut: false };
  }
  #questionView() {
    const q = this.#q;
    if (!q) return null;
    const shown = this.phase === 'reveal';
    return {
      n: this.index + 1, of: this.questions.length, regular: this.questions.filter((x) => !x.bull).length, bull: !!q.bull, double: this.#isDouble, c: q.c, q: q.q, unit: q.unit,
      line: q.bull ? null : q.line, lineText: q.bull ? null : (q.lineText || `${say(q.line)}${q.unit ? ` ${q.unit}` : ''}`),
      // The answer only once it is revealed: phones see this view too.
      a: shown ? q.a : null, aText: shown ? `${say(q.a)}${q.unit ? ` ${q.unit}` : ''}` : null, fact: shown ? q.fact : null,
    };
  }
  #line() {
    switch (this.phase) {
      case 'lobby': {
        const n = this.room.players.length;
        return n < MIN_PLAYERS ? { text: 'Waiting for players', next: `${NAME} is for ${MIN_PLAYERS} to ${MAX_PLAYERS} players` } : { text: 'Ready to play', next: 'Anyone presses Start on their phone' };
      }
      case 'intro': return { text: this.#isBull ? 'The Bullseye' : `Question ${this.index + 1} of ${this.questions.length}`, next: 'Get ready' };
      case 'vote': return { text: this.#isBull ? 'Type your best guess' : 'More or less?', next: `${Object.keys(this.votes).length} of ${this.seats.length} locked in` };
      case 'reveal': return { text: `The answer: ${this.#questionView()?.aText ?? ''}`, next: this.index + 1 >= this.questions.length ? 'Then the final scores' : 'Next question coming up' };
      default: return { text: this.winners.length > 1 ? 'A tie at the top!' : `${this.#name(this.winners[0])} wins!`, next: 'Play again on a phone' };
    }
  }
  publicView() {
    const lobby = this.phase === 'lobby';
    const ids = lobby ? this.room.players.map((p) => p.id) : this.seats;
    const sets = this.room.listContent(GAME).map((s) => ({ id: s.id, title: s.title })).slice(0, 40);
    return {
      game: GAME, scoreFormat: 'points', lobbyTitle: NAME,
      phase: this.phase, status: this.phase,
      minPlayers: MIN_PLAYERS, maxPlayers: MAX_PLAYERS, hosted: this.room.hosts > 0,
      settings: { ...this.settings }, lengths: LENGTHS, sets,
      setTitle: this.settings.setId === ALL_SETS ? 'All question sets' : (sets.find((s) => s.id === this.settings.setId)?.title ?? ''),
      players: ids.map((id) => this.#pub(id)).filter(Boolean),
      question: lobby || this.phase === 'over' ? null : this.#questionView(),
      locked: this.phase === 'vote' ? Object.keys(this.votes) : [],
      result: this.phase === 'reveal' ? this.result : null,
      timer: this.#timerView(),
      winners: this.phase === 'over' ? this.winners : [],
      games: this.games,
      lineText: this.#line(),
    };
  }
  #pub(id) {
    const p = this.#player(id);
    if (!p) return null;
    return { id, name: p.name, color: p.color, connected: this.room.connected.has(id), score: p.score ?? 0, sure: this.sure[id] ?? SURE_THINGS, streak: this.streak[id] ?? 0, wins: this.wins[id] ?? 0 };
  }
  playerView(player) {
    const v = this.publicView();
    const id = player.id;
    const playing = this.phase === 'lobby' || this.seats.includes(id);
    v.me = { id, playing, vote: this.votes[id] ?? null, sure: this.sure[id] ?? SURE_THINGS, canAnswer: this.phase === 'vote' && playing && !(id in this.votes) };
    return v;
  }
  hostView() {
    const v = this.publicView();
    // The host may peek at the answer while everyone is guessing.
    const q = this.#q;
    if (q && v.question) { v.question.hostAnswer = `${say(q.a)}${q.unit ? ` ${q.unit}` : ''}`; v.question.hostFact = q.fact; }
    return v;
  }

  // ---------- saving ----------
  toJSON() {
    return { phase: this.phase, settings: this.settings, seats: this.seats, questions: this.questions, index: this.index, votes: this.votes, sure: this.sure, streak: this.streak, result: this.result, winners: this.winners, games: this.games, wins: this.wins };
  }
  restore(d) {
    this.#reset();
    const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? { ...x } : {});
    this.settings = { length: 10, bullseye: true, setId: DEFAULT_SET, ...obj(d.settings) };
    if (!LENGTHS.includes(this.settings.length)) this.settings.length = 10;
    this.phase = ['lobby', 'intro', 'vote', 'reveal', 'over'].includes(d.phase) ? d.phase : 'lobby';
    this.seats = Array.isArray(d.seats) ? d.seats.map(String) : [];
    this.questions = Array.isArray(d.questions) ? d.questions.filter((q) => q && typeof q.q === 'string' && Number.isFinite(q.a) && Number.isFinite(q.line)) : [];
    this.index = Number.isInteger(d.index) ? d.index : -1;
    this.votes = obj(d.votes); this.sure = obj(d.sure); this.streak = obj(d.streak);
    this.result = d.result ?? null;
    this.winners = Array.isArray(d.winners) ? d.winners.map(String) : [];
    this.games = int(d.games) || 0; this.wins = obj(d.wins);
    if (this.phase !== 'lobby' && this.phase !== 'over' && !this.#q) this.phase = 'lobby';
    // The clocks do not survive a restart: give the current step its full time again.
    if (this.phase === 'intro') this.#setTimer(T.intro, 'intro');
    if (this.phase === 'vote') this.#setTimer(this.#isBull ? T.guess : T.vote, this.#isBull ? 'guess' : 'vote');
    if (this.phase === 'reveal') { if (!this.result) this.phase = 'vote'; this.#setTimer(this.phase === 'vote' ? T.vote : T.reveal, this.phase); }
  }
}
