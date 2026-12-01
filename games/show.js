// The show layer: the big moments of a game, called out on the TV with a headline and sounds (a drumroll, the crowd, the
// announcer). The rules decide what is a moment, so the browser TV (public/show.js) and the Apple TV app
// (GameNight/Display/ShowStage.swift) only have to play what they are given, and both play the same thing.
//
// A game keeps one Show and puts show.view() in its public view as `show`. Each moment has a number that only goes up;
// a TV plays the ones newer than the last it saw, once. A moment:
//   text   the headline ("NEW LEADER!"), or none for sounds alone
//   sub    a line under it; **Name** is drawn in bold, in `color`
//   tone   gold | hot | good | bad | cool | fun | dark: the headline's colours
//   color  a player's colour, for the bold name
//   at     ms from now before it starts (to land after the TV's own reveal animation)
//   textAt ms after `at` before the headline shows (after a drumroll, say)
//   hold   ms the headline stays up (about 1.7 s by default)
//   big    a bigger headline (the winner)
//   sounds names from public/builtin-sounds/show/ (or the game's own), each a name or { n, at } with its own delay in ms
//
// Sounds the show layer has (made by tv-app/Tools/make_show_sounds.py): drumroll (its hit lands 2.2 s in), riser, boom,
// slam, whoosh, swell, cheer, clap, laugh, fail, flop, zoom, heartbeat, hurry, popper, streak, leader, lonewolf, jackpot,
// boing, gong, coins, and the announcer: vo-final-round, vo-winner, vo-sudden-death, vo-tie-breaker, vo-combo, vo-flawless,
// vo-ready, vo-begin, vo-tie, vo-hurry-up, vo-time-over, vo-congratulations, vo-new-record.

export const KEEP = 6;
/** When the drumroll's hit lands, for a reveal that should come with it. */
export const DRUMROLL_HIT_MS = 2200;

export class Show {
  constructor() {
    this.seq = 0;
    this.moments = [];
    this.leader = undefined;   // the player alone at the top last time scores were looked at (undefined: not looked yet)
  }

  /** A new moment (see the top of this file). Returns it. */
  say(text, opts = {}) {
    const m = { id: ++this.seq };
    if (text) m.text = String(text);
    for (const k of ['sub', 'tone', 'color', 'at', 'textAt', 'hold', 'big']) if (opts[k] !== undefined && opts[k] !== null) m[k] = opts[k];
    const sounds = [].concat(opts.sounds ?? []).filter(Boolean);
    if (sounds.length) m.sounds = sounds;
    this.moments.push(m);
    if (this.moments.length > KEEP) this.moments.splice(0, this.moments.length - KEEP);
    return m;
  }

  /** Sounds alone, no headline. */
  sound(sounds, at) { return this.say(null, { sounds, at }); }

  /**
   * Looks at the scores and calls out a new leader: someone alone at the top who was not there last time. Higher is better
   * unless `low` (golf). Nothing on the first look (the start of a game), and nothing while everyone is on 0.
   * players: [{ id, name, color, score }]. Returns the moment, if there was one.
   */
  lead(players, { low = false, at = 0, sounds = ['leader'], quiet = false } = {}) {
    const list = players.filter((p) => Number.isFinite(p.score));
    if (list.length < 2) return null;
    const best = low ? Math.min(...list.map((p) => p.score)) : Math.max(...list.map((p) => p.score));
    const top = list.filter((p) => p.score === best);
    const alone = top.length === 1 && !(best === 0 && list.every((p) => p.score === 0)) ? top[0] : null;
    const before = this.leader;
    this.leader = alone ? alone.id : null;
    if (!alone || alone.id === before || before === undefined || quiet) return null;
    return this.say('New leader!', { sub: `**${alone.name}** takes the lead`, color: alone.color, tone: 'gold', at, sounds });
  }

  /** Forget who led (a new game): the first look at the new scores calls nobody out. */
  resetLead() { this.leader = undefined; }

  view() { return { seq: this.seq, moments: this.moments.map((m) => ({ ...m })) }; }
}

/** "Mia", "Mia & Sam", "Mia, Sam & Jo": names for a headline or a line. */
export function names(list) {
  const n = list.filter(Boolean);
  if (n.length <= 1) return n[0] ?? '';
  return `${n.slice(0, -1).join(', ')} & ${n.at(-1)}`;
}

/**
 * The end of a game: "Mia wins!" with the announcer and the crowd, or "It's a tie!" for more than one.
 * list: the winners, [{ name, color }]; `plural` for a team whose name reads as many ("The Gals win!"). `at` waits for the TV's own winner screen.
 */
export function crown(show, list, { at = 700, sub, plural = false } = {}) {
  const w = list.filter((x) => x && x.name);
  if (!show || !w.length) return null;
  if (w.length === 1) {
    return show.say(`${w[0].name} ${plural ? 'win' : 'wins'}!`, {
      sub, big: true, tone: 'gold', color: w[0].color, at, hold: 2800,
      sounds: ['vo-winner', { n: 'popper', at: 150 }, { n: 'cheer', at: 500 }, { n: 'clap', at: 1400 }],
    });
  }
  return show.say("It's a tie!", {
    sub: sub ?? `**${names(w.map((x) => x.name))}** share the win`, color: w[0].color, tone: 'cool', at, hold: 2600,
    sounds: ['vo-tie', { n: 'popper', at: 150 }, { n: 'clap', at: 500 }],
  });
}

/** "Final round!": the announcer and a riser, before the last question, hole or round. */
export function finalRound(show, text = 'Final round!', { sub, at = 0 } = {}) {
  if (!show) return null;
  return show.say(text, { sub, tone: 'hot', at, hold: 1900, sounds: ['riser', { n: 'vo-final-round', at: 250 }, { n: 'slam', at: 900 }] });
}
