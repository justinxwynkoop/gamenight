// Each card keeps its slot ID. The photo deck augments those IDs; the drawing traits are retained so older TV and
// phone builds can still understand the board during an update. A card is named for the person in its portrait,
// by first name (PORTRAIT_NAMES), so the name travels with the photo when the board is dealt again.
import { PHOTO_TRAITS } from './photo-traits.js';

//   skin, hair, eyes, shirt, hatColor   colours as #rrggbb
//   hairName, eyeName                    the words a player would use ("brown hair", "blue eyes")
//   style   short | long | bob | curly | bun | pony | mohawk | bald
//   glasses, beard, mustache             true/false
//   hat     none | cap | beanie | top

const SKIN = ['#f6d2b5', '#e8b58a', '#c98a5e', '#8d5a3b', '#5a3a28'];
const HAIR = { black: '#1d1b1f', brown: '#5b3a22', blond: '#e8c35a', red: '#c2501f', grey: '#9aa0a8', white: '#eceff4' };
const EYES = { brown: '#5a3a22', blue: '#3b82d6', green: '#3f9a58' };

/**
 * The first name of the person in each portrait, by photo id (public/games/guesswho/photos/credits.json has the full
 * names and licences; test/guesswho.test.js checks these against it). Two portraits share a first name, so those
 * two carry a last initial. 26 is credited to a Wikipedia username, so it has no first name and is never dealt.
 */
export const PORTRAIT_NAMES = [
  'Alfred', 'Chrissy', 'Rodrigo', 'Shannon', 'Arshad', 'Dylan', 'Francis', 'Christine', 'Everett', 'Amanda L.',
  'Desmond', 'Akash', 'Hashima', 'Patrick', 'Felicia', 'Jim', 'Aisha', 'Erykah', 'Amit', 'Simone',
  'Jamie', 'James', 'George', 'Yvette', 'Alexandra', 'Sarah', 'Peaceray', 'Victoria', 'Carmen', 'Adrian',
  'Alex', 'Razi', 'Rider', 'Scott', 'Christian', 'Steven', 'Keana', 'Ceci', 'Richard', 'German',
  'Brian', 'Ashley', 'Kiera', 'Amy', 'Miles', 'Bruce', 'Toyosi', 'Maryam', 'Sheryl', 'Lynsey',
  'Cillian', 'Sesha', 'Amanda J.',
];

// name, skin (index), hair, style, eyes, glasses, hat, hat colour, beard, mustache, shirt
const ROWS = [
  ['Abe', 1, 'grey', 'short', 'brown', 1, 'none', null, 1, 0, '#3b82d6'],
  ['Bea', 0, 'blond', 'long', 'blue', 0, 'none', null, 0, 0, '#ec6fa6'],
  ['Cal', 2, 'black', 'short', 'brown', 0, 'cap', '#d63a3a', 0, 0, '#3f9a58'],
  ['Dot', 0, 'red', 'bun', 'green', 1, 'none', null, 0, 0, '#8a5ad6'],
  ['Eli', 3, 'black', 'curly', 'brown', 0, 'none', null, 0, 1, '#f0a030'],
  ['Fay', 1, 'brown', 'bob', 'green', 0, 'beanie', '#8a5ad6', 0, 0, '#2fa6a0'],
  ['Gus', 0, 'white', 'bald', 'blue', 1, 'none', null, 0, 1, '#d6573b'],
  ['Hal', 2, 'brown', 'short', 'brown', 0, 'top', '#25232b', 1, 0, '#5a6f8c'],
  ['Ivy', 4, 'black', 'long', 'brown', 1, 'none', null, 0, 0, '#e5c030'],
  ['Jo', 1, 'red', 'pony', 'blue', 0, 'none', null, 0, 0, '#3f9a58'],
  ['Kai', 2, 'black', 'mohawk', 'brown', 0, 'none', null, 0, 0, '#d63a3a'],
  ['Lou', 0, 'brown', 'curly', 'green', 0, 'cap', '#3b82d6', 0, 1, '#8c6a3f'],
  ['Mae', 3, 'white', 'bun', 'brown', 1, 'none', null, 0, 0, '#ec6fa6'],
  ['Ned', 1, 'blond', 'short', 'blue', 0, 'none', null, 1, 0, '#2fa6a0'],
  ['Opal', 4, 'black', 'bob', 'brown', 0, 'beanie', '#e5c030', 0, 0, '#8a5ad6'],
  ['Pip', 0, 'red', 'mohawk', 'green', 1, 'none', null, 0, 0, '#3b82d6'],
  ['Quin', 2, 'grey', 'long', 'brown', 0, 'none', null, 0, 0, '#d6573b'],
  ['Rae', 1, 'blond', 'pony', 'green', 1, 'cap', '#ec6fa6', 0, 0, '#5a6f8c'],
  ['Sol', 3, 'black', 'bald', 'brown', 0, 'none', null, 1, 0, '#f0a030'],
  ['Tess', 0, 'brown', 'long', 'blue', 0, 'beanie', '#d63a3a', 0, 0, '#3f9a58'],
  ['Uma', 4, 'brown', 'curly', 'brown', 1, 'none', null, 0, 0, '#e5c030'],
  ['Vic', 2, 'blond', 'short', 'green', 0, 'none', null, 0, 1, '#8a5ad6'],
  ['Wes', 1, 'grey', 'bald', 'brown', 1, 'top', '#8a5ad6', 0, 0, '#d63a3a'],
  ['Zoe', 0, 'black', 'pony', 'blue', 0, 'none', null, 0, 0, '#2fa6a0'],
];

export const CHARACTERS = ROWS.map(([, skin, hairName, style, eyeName, glasses, hat, hatColor, beard, mustache, shirt], id) => ({
  id, name: PORTRAIT_NAMES[id], skin: SKIN[skin], hairName, hair: HAIR[hairName], style, eyeName, eyes: EYES[eyeName],
  glasses: !!glasses, hat, hatColor, beard: !!beard, mustache: !!mustache, shirt,
  ...(PHOTO_TRAITS[id] ? { photo: `gw-photo-${id}`, photoTraits: PHOTO_TRAITS[id] } : {}),
}));

export const COUNT = CHARACTERS.length;
export const PHOTO_COUNT = PHOTO_TRAITS.length;
// Keep these four legacy NASA images bundled for old saved rooms, but deal only the Commons photos. 26 is credited to a
// Wikipedia username rather than a name, so it is not dealt either.
const LEGACY_ONLY = new Set([12, 15, 18, 21, 26]);
export const ROUND_PHOTOS = Array.from({ length: PHOTO_COUNT }, (_, i) => i).filter((i) => !LEGACY_ONLY.has(i));

export function boardFor(photos) {
  return CHARACTERS.map((card, i) => ({
    ...card, name: PORTRAIT_NAMES[photos[i]], photo: `gw-photo-${photos[i]}`, photoTraits: PHOTO_TRAITS[photos[i]],
  }));
}

/**
 * Deal a board of portraits nobody in the room has seen yet, then ones seen longer ago, and only then the previous
 * board's. `history` is every portrait already shown this cycle. No slot keeps its old portrait.
 */
export function dealPhotos(previous, random, pool = ROUND_PHOTOS, size = COUNT, history = []) {
  const shuffle = (list) => {
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = Math.min(i, Math.floor(random() * (i + 1)));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  const last = new Set(previous), older = new Set(history);
  const fresh = pool.filter((i) => !last.has(i) && !older.has(i));
  const stale = pool.filter((i) => !last.has(i) && older.has(i));
  const repeats = pool.filter((i) => last.has(i));
  const next = shuffle([...shuffle(fresh), ...shuffle(stale), ...shuffle(repeats)].slice(0, size));
  const fixed = next.flatMap((photo, i) => photo === previous[i] ? [i] : []);
  if (fixed.length === 1) {
    const a = fixed[0], b = (a + 1) % size;
    [next[a], next[b]] = [next[b], next[a]];
  } else if (fixed.length > 1) {
    fixed.forEach((slot, i) => { next[slot] = previous[fixed[(i + 1) % fixed.length]]; });
  }
  return next;
}
