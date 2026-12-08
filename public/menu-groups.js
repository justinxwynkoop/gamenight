// How the main menu groups the games into folders. Plain data, shared by the website's TV menu (menu.js) and checked by
// test/menu-groups.test.js against the list of games. The Apple TV app has the same grouping in
// tv-app/FamilyGameNight/Home/FamilyGame.swift (GameFolder); keep the two in step.
//
// A game that is in no folder still shows on the menu as a tile of its own, so a new game is never lost; add it to a
// folder here (and in FamilyGame.swift) to tidy it away.

/** The folders, in the order they appear. `games` is the order inside the folder. */
export const FOLDERS = {
  trivia: {
    title: 'Trivia', accent: '#3b73ff',
    games: ['jeopardy', 'feud', 'piechase', 'nobrainer'],
    blurb: 'Questions and answers: Jeopardy, Family Feud, Pie Chase and No-Brainer.',
  },
  party: {
    title: 'Party Games', accent: '#ff4fa3',
    games: ['spynight', 'clue', 'guysvsgals', 'overunder'],
    blurb: 'The group against each other: secret spies, the Clue mystery, Guys against Gals and More or Less.',
  },
  cards: {
    title: 'Card Games', accent: '#e53935',
    games: ['lastcard', 'cardgolf'],
    blurb: 'Hands on your phone and the table on the TV: Last Card and Card Golf.',
  },
  twoplayer: {
    title: 'Two Players', accent: '#2fa845',
    games: ['connectfour', 'reversi', 'battleship', 'guesswho'],
    blurb: 'Head to head: Connect Four, Reversi, Battleship and Guess Who.',
  },
};

/** The top of the menu, in order: a game on its own (Singo Night, which has no website page), or a folder. */
const TOP = [{ game: 'singo' }, { folder: 'trivia' }, { folder: 'party' }, { folder: 'cards' }, { folder: 'twoplayer' }];

/**
 * The tiles at the top of the menu for the games that can be played: each folder with the games of it that are
 * available (a folder with none is left out), then any game that is in no folder.
 * @param ids the ids of the available games
 * @returns [{ game: id } | { folder: id, games: [id] }]
 */
export function topLevel(ids) {
  const have = new Set(ids);
  const grouped = new Set(Object.values(FOLDERS).flatMap((f) => f.games));
  const out = [];
  for (const t of TOP) {
    if (t.game) { if (have.has(t.game)) out.push({ game: t.game }); continue; }
    const games = FOLDERS[t.folder].games.filter((id) => have.has(id));
    if (games.length) out.push({ folder: t.folder, games });
  }
  for (const id of ids) if (!grouped.has(id) && !TOP.some((t) => t.game === id)) out.push({ game: id });
  return out;
}
