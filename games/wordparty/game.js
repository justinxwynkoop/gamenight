import { fail } from '../../lib.js';
import { pairs, secrets } from './prompts.js';

const MAX_PLAYERS = 8;
const ATTEMPTS = 3;
const LIMITS = { link: 60_000, discuss: 120_000, vote: 45_000, guess: 45_000 };
const PHASES = ['lobby', 'link', 'discuss', 'vote', 'guess', 'result', 'over'];

export const modes = {
  wordlink: {
    name: 'Word Link',
    min: 2,
    description: 'Two players independently type a word that connects the prompts. Match to score, or connect your two answers on the next try.',
  },
  oddonein: {
    name: 'Odd One In',
    min: 3,
    description: 'Give clues aloud about a secret word. One player only knows the category. Discuss, vote, and see if the impostor can guess the word.',
  },
};

export function wordParty(id) {
  const mode = modes[id];
  return {
    id, name: mode.name, description: mode.description, maxPlayers: MAX_PLAYERS,
    needs: { individuals: true, noScoreEdit: true },
    create: (room) => new WordPartyGame(room, id),
  };
}

const normalize = (value) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

function answer(value, max, oneWord = false) {
  if (typeof value !== 'string' || value.length > max) fail(`Use an answer of up to ${max} characters`);
  const cleaned = value.normalize('NFKC').trim().replace(/\s+/g, ' ');
  const word = "[\\p{L}\\p{M}\\p{N}'’-]+";
  const pattern = new RegExp(oneWord ? `^${word}$` : `^${word}(?: ${word})*$`, 'u');
  if (cleaned.length > max || !pattern.test(cleaned) || !/[\p{L}\p{N}]/u.test(cleaned)) {
    fail(oneWord ? 'Enter one word' : 'Enter your guess');
  }
  return cleaned;
}

class WordPartyGame {
  constructor(room, id) {
    this.room = room;
    this.id = id;
    this.mode = modes[id];
    this.link = id === 'wordlink';
    this.step = 0;
    this.seats = [];
    this.deck = [];
    this.round = -1;
    this.total = 0;
    this.enter('lobby');
  }

  enter(phase) {
    this.phase = phase;
    this.step += 1;
    this.deadline = LIMITS[phase] ? this.room.now() + LIMITS[phase] : null;
  }

  inProgress() { return this.phase !== 'lobby'; }
  removeBlocked() { return this.inProgress() ? 'End the game before removing players' : null; }
  players() { return this.room.players.filter((p) => this.room.connected.has(p.id)).slice(0, MAX_PLAYERS); }
  name(id) { return this.room.unit(id)?.name ?? 'Player'; }

  start() {
    if (this.phase !== 'lobby' && this.phase !== 'over') fail('The game is already running');
    const available = this.players();
    if (available.length < this.mode.min) fail(`Connect at least ${this.mode.min} players`);
    this.room.resetScores();
    this.seats = available.map((p) => p.id);
    this.deck = [...(this.link ? pairs : secrets)];
    for (let i = this.deck.length - 1; i > 0; i -= 1) {
      const j = Math.floor(this.room.rng() * (i + 1));
      [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]];
    }
    this.round = -1;
    this.total = this.link ? (available.length === 2 ? 4 : available.length) : 5;
    this.impostor = null;
    this.deal();
  }

  deal() {
    this.round += 1;
    this.attempt = 1;
    this.submissions = {};
    this.reveal = null;
    this.prompts = this.deck[this.round];
    const offset = this.round % this.seats.length;
    this.order = [...this.seats.slice(offset), ...this.seats.slice(0, offset)];
    if (!this.link) {
      const candidates = this.seats.filter((id) => id !== this.impostor);
      this.impostor = candidates[Math.floor(this.room.rng() * candidates.length)];
    }
    this.enter(this.link ? 'link' : 'discuss');
    this.room.changed();
  }

  point(id, amount) {
    this.room.unit(id).score += amount;
  }

  acceptLink(id, value) {
    if (this.phase !== 'link' || !this.order.slice(0, 2).includes(id)) fail('Wait for your turn');
    if (this.submissions[id] !== undefined) return;
    const word = answer(value, 24, true);
    if (this.prompts.some((prompt) => normalize(prompt) === normalize(word))) fail('Pick a word different from both prompts');
    this.submissions[id] = word;
    if (Object.keys(this.submissions).length === 2) this.resolveLink();
    else this.room.changed();
  }

  resolveLink() {
    const words = this.order.slice(0, 2).map((id) => this.submissions[id] ?? '');
    const matched = words.every(Boolean) && normalize(words[0]) === normalize(words[1]);
    const points = matched ? ATTEMPTS + 1 - this.attempt : 0;
    if (matched) this.order.slice(0, 2).forEach((id) => this.point(id, points));
    this.reveal = { words, points, retry: words.every(Boolean) && !matched && this.attempt < ATTEMPTS };
    this.enter('result');
    this.room.changed();
  }

  openVote() {
    if (this.phase !== 'discuss') fail('Voting opens after the clues');
    this.enter('vote');
    this.room.changed();
  }

  vote(id, target) {
    if (this.phase !== 'vote') fail('Voting is closed');
    if (id === target || !this.seats.includes(target)) fail('Vote for another player');
    if (this.submissions[id] !== undefined) return;
    this.submissions[id] = target;
    if (this.seats.every((pid) => this.submissions[pid] !== undefined)) this.resolveVotes();
    else this.room.changed();
  }

  resolveVotes() {
    const counts = this.seats.map((id) => ({ id, votes: Object.values(this.submissions).filter((vote) => vote === id).length }));
    const highest = Math.max(...counts.map((row) => row.votes));
    const leaders = counts.filter((row) => row.votes === highest);
    const caught = highest > 0 && leaders.length === 1 && leaders[0].id === this.impostor;
    this.reveal = { counts, caught, noVotes: highest === 0, tied: highest > 0 && leaders.length > 1 };
    if (caught) {
      this.enter('guess');
      this.room.changed();
    } else {
      this.finishOdd(null);
    }
  }

  finishOdd(guess) {
    const correct = guess !== null && normalize(guess) === normalize(this.prompts[1]);
    const escaped = !this.reveal.caught || correct;
    if (escaped) this.point(this.impostor, 2);
    else this.seats.filter((id) => id !== this.impostor).forEach((id) => this.point(id, 1));
    this.reveal = { ...this.reveal, guess, correct };
    this.enter('result');
    this.room.changed();
  }

  next() {
    if (this.phase !== 'result') fail('Finish the round first');
    if (this.reveal.retry) {
      this.prompts = this.reveal.words;
      this.reveal = null;
      this.submissions = {};
      this.attempt += 1;
      this.enter('link');
      this.room.changed();
    } else if (this.round + 1 < this.total) {
      this.deal();
    } else {
      this.enter('over');
      this.room.changed();
    }
  }

  tick() {
    if (this.deadline === null || this.room.now() < this.deadline) return;
    if (this.phase === 'link') this.resolveLink();
    else if (this.phase === 'discuss') this.openVote();
    else if (this.phase === 'vote') this.resolveVotes();
    else if (this.phase === 'guess') this.finishOdd(null);
  }

  act(action, args = {}) {
    if (args.step !== undefined && args.step !== this.step) return;
    switch (action) {
      case 'start':
        if (this.phase === 'lobby') this.start();
        break;
      case 'playAgain':
        if (this.phase === 'over') this.start();
        break;
      case 'openVote': this.openVote(); break;
      case 'next': this.next(); break;
      case 'endGame':
        this.room.resetScores();
        this.enter('lobby');
        this.room.changed();
        break;
      default: fail(`Unknown action ${action}`);
    }
  }

  onPlayer(player, msg) {
    // A delayed or double-tapped message must never apply to a later attempt or round.
    if (msg.step !== this.step) return;
    if (this.inProgress() && !this.seats.includes(player.id)) return;
    const actions = { start: 'start', 'play-again': 'playAgain', 'open-vote': 'openVote', next: 'next', 'end-game': 'endGame' };
    if (Object.hasOwn(actions, msg.t)) return this.act(actions[msg.t], { step: msg.step });
    if (msg.t === 'link') this.acceptLink(player.id, msg.word);
    if (msg.t === 'vote') this.vote(player.id, msg.target);
    if (msg.t === 'guess' || msg.t === 'pass') {
      if (this.phase !== 'guess' || player.id !== this.impostor) fail('Only the impostor can guess');
      this.finishOdd(msg.t === 'pass' ? null : answer(msg.word, 40));
    }
  }

  publicView() {
    const lobby = this.phase === 'lobby';
    const players = (lobby ? this.room.players : this.seats.map((id) => this.room.unit(id))).map((p) => ({
      id: p.id, name: p.name, color: p.color, score: p.score, connected: this.room.connected.has(p.id),
    }));
    const view = {
      game: this.id, scoreFormat: 'points', phase: this.phase, step: this.step, lobbyTitle: this.mode.name, rules: this.mode.description,
      minPlayers: this.mode.min, ready: this.players().length >= this.mode.min, players,
      round: lobby ? 0 : this.round + 1, total: lobby ? 0 : this.total,
      line: '', detail: '', prompts: [], rosterLabel: '', roster: [], retry: false,
      seconds: this.deadline === null ? null : Math.max(0, Math.ceil((this.deadline - this.room.now()) / 1000)),
    };
    if (lobby) return view;
    if (this.phase === 'over') {
      const top = Math.max(...players.map((p) => p.score));
      const winners = players.filter((p) => p.score === top).map((p) => p.name);
      view.line = winners.length === 1 ? `${winners[0]} wins!` : 'Shared win!';
      view.detail = winners.length === 1 ? 'Play again from a phone.' : winners.join(' · ');
      return view;
    }
    if (this.link) {
      const [a, b] = this.order.slice(0, 2);
      view.rosterLabel = 'Playing this round';
      view.roster = [a, b].map((id) => this.name(id));
      if (this.phase === 'link') {
        view.line = `Find the link · Try ${this.attempt} of ${ATTEMPTS}`;
        view.detail = `${Object.keys(this.submissions).length} of 2 words locked in`;
        view.prompts = this.prompts;
      } else {
        const { words, points, retry } = this.reveal;
        view.line = points ? 'You found the link!' : retry ? 'Try these two words' : 'No match this round';
        view.detail = points ? `+${points} each for ${this.name(a)} and ${this.name(b)}`
          : retry ? 'These answers become the next prompts.' : words.every(Boolean) ? 'Three tries used.' : 'Time ran out.';
        view.prompts = words.map((word) => word || 'No answer');
        view.retry = retry;
      }
      return view;
    }
    if (this.phase === 'discuss') {
      view.line = 'Give a clue aloud';
      view.detail = 'Go in order and discuss. Open voting from a phone when ready.';
      view.prompts = [this.prompts[0]];
      view.rosterLabel = 'Speaking order';
      view.roster = this.order.map((id) => this.name(id));
    } else if (this.phase === 'vote') {
      view.line = 'Who is the impostor?';
      view.detail = `${Object.keys(this.submissions).length} of ${this.seats.length} votes locked in`;
    } else if (this.phase === 'guess') {
      view.line = `${this.name(this.impostor)} was caught!`;
      view.detail = 'The impostor gets one guess at the secret word.';
      view.prompts = [this.prompts[0]];
    } else {
      const { caught, tied, noVotes, correct, guess, counts } = this.reveal;
      view.line = caught && !correct ? 'The group wins this round!' : 'The impostor escapes!';
      view.detail = caught
        ? (guess ? `${this.name(this.impostor)} guessed “${guess}”${correct ? ' and earns 2 points.' : '. The group earns 1 point each.'}`
          : `${this.name(this.impostor)} did not guess. The group earns 1 point each.`)
        : `${noVotes ? 'No votes.' : tied ? 'The vote was tied.' : 'The group picked someone else.'} ${this.name(this.impostor)} earns 2 points.`;
      view.prompts = [this.prompts[1], `Impostor: ${this.name(this.impostor)}`];
      view.rosterLabel = 'Votes received';
      view.roster = counts.filter((row) => row.votes).sort((a, b) => b.votes - a.votes)
        .map((row) => `${this.name(row.id)} · ${row.votes}`);
    }
    return view;
  }

  hostView() { return this.publicView(); }

  playerView(player) {
    const view = this.publicView();
    const id = player.id;
    const playing = this.seats.includes(id);
    view.me = { id, playing };
    if (!playing || this.phase === 'lobby') return view;
    if (this.link && this.phase === 'link') {
      view.me.canLink = this.order.slice(0, 2).includes(id);
      view.me.word = this.submissions[id] ?? null;
    }
    if (!this.link && ['discuss', 'vote', 'guess'].includes(this.phase)) {
      view.me.impostor = id === this.impostor;
      view.me.category = this.prompts[0];
      if (!view.me.impostor) view.me.secret = this.prompts[1];
      if (this.phase === 'vote') view.me.vote = this.submissions[id] ?? null;
    }
    return view;
  }

  toJSON() {
    const { phase, step, seats, deck, round, total, attempt, submissions, reveal, prompts, order, impostor } = this;
    return { phase, step, seats, deck, round, total, attempt, submissions, reveal, prompts, order, impostor };
  }

  restore(saved) {
    if (!PHASES.includes(saved.phase) || !Number.isInteger(saved.step)) return;
    const { phase, step, seats, deck, round, total, attempt, submissions, reveal, prompts, order, impostor } = saved;
    this.step = step - 1;
    if (phase !== 'lobby' && Array.isArray(seats) && seats.every((id) => this.room.unit(id)) && deck?.[round] && prompts?.length === 2) {
      Object.assign(this, { seats, deck, round, total, attempt, submissions, reveal, prompts, order, impostor });
      this.enter(phase);
    } else {
      this.enter('lobby');
    }
  }
}
