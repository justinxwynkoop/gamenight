// How the main menu sorts the games into zones. The menu is one neon rail of every game, in zone order; the zone of the
// highlighted game lights up above it, and Up and Down jump from one zone to the next. Plain data, shared by the website's
// TV menu (menu.js) and checked by test/menu-groups.test.js against the list of games. The Apple TV app has the same zones
// in tv-app/FamilyGameNight/Home/FamilyGame.swift (GameZone); keep the two in step.
//
// A game that is in no zone still shows on the menu, at the end under "More", so a new game is never lost; add it to a
// zone here (and in FamilyGame.swift) to place it.

/** The zones, in the order they appear. `games` is the order inside the zone. */
export const ZONES = {
  music: {
    title: 'Music', accent: '#b388ff',
    games: ['singo'],
    blurb: 'Name that tune: Singo Night.',
  },
  trivia: {
    title: 'Trivia', accent: '#19d9ff',
    games: ['jeopardy', 'feud', 'piechase', 'nobrainer'],
    blurb: 'Questions and answers: Jeopardy, Family Feud, Pie Chase and No-Brainer.',
  },
  party: {
    title: 'Party', accent: '#ff3fd0',
    games: ['spynight', 'clue', 'guysvsgals', 'overunder'],
    blurb: 'The group against each other: secret spies, the Clue mystery, Guys against Gals and More or Less.',
  },
  cards: {
    title: 'Cards', accent: '#ff5a3c',
    games: ['lastcard', 'cardgolf'],
    blurb: 'Hands on your phone and the table on the TV: Last Card and Card Golf.',
  },
  twoplayer: {
    title: '2 Player', accent: '#39ff88',
    games: ['connectfour', 'reversi', 'battleship', 'guesswho'],
    blurb: 'Head to head: Connect Four, Reversi, Battleship and Guess Who.',
  },
};

/** Where a game that is in no zone goes. */
export const MORE = { title: 'More', accent: '#ffd23f', blurb: 'Everything else.' };

/** The zone ids in menu order. */
const ORDER = ['music', 'trivia', 'party', 'cards', 'twoplayer'];

/** A zone's title, colour and blurb (the "more" zone has no entry in ZONES). */
export const zoneInfo = (id) => (id === 'more' ? MORE : ZONES[id]);

/**
 * The games that can be played, in menu order, each with its zone: every zone's games that are available (a zone with
 * none is left out), then any game that is in no zone, under "more".
 * @param ids the ids of the available games
 * @returns [{ id, zone }]
 */
export function menuGames(ids) {
  const have = new Set(ids);
  const placed = new Set(Object.values(ZONES).flatMap((z) => z.games));
  const out = [];
  for (const zone of ORDER) for (const id of ZONES[zone].games) if (have.has(id)) out.push({ id, zone });
  for (const id of ids) if (!placed.has(id)) out.push({ id, zone: 'more' });
  return out;
}

/** The zones of a menu list, in order, with the position of each one's first game: [{ zone, first, count }]. */
export function zonesOf(list) {
  const out = [];
  list.forEach((g, i) => {
    const last = out[out.length - 1];
    if (last && last.zone === g.zone) last.count += 1;
    else out.push({ zone: g.zone, first: i, count: 1 });
  });
  return out;
}
