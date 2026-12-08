// The 24 faces on a Guess Who board. They are all original (no one's real people, no one's trademarked characters): a
// face is a few traits, and the phone, the browser TV and the Apple TV each draw it from them (public/games/guesswho/face.js
// and tv-app/FamilyGameNight/GuessWho/GWFace.swift draw the same shapes, so keep the trait names and the picture in step).
//
//   skin, hair, eyes, shirt, hatColor   colours as #rrggbb
//   hairName, eyeName                    the words a player would use ("brown hair", "blue eyes")
//   style   short | long | bob | curly | bun | pony | mohawk | bald
//   glasses, beard, mustache             true/false
//   hat     none | cap | beanie | top

const SKIN = ['#f6d2b5', '#e8b58a', '#c98a5e', '#8d5a3b', '#5a3a28'];
const HAIR = { black: '#1d1b1f', brown: '#5b3a22', blond: '#e8c35a', red: '#c2501f', grey: '#9aa0a8', white: '#eceff4' };
const EYES = { brown: '#5a3a22', blue: '#3b82d6', green: '#3f9a58' };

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

export const CHARACTERS = ROWS.map(([name, skin, hairName, style, eyeName, glasses, hat, hatColor, beard, mustache, shirt], id) => ({
  id, name, skin: SKIN[skin], hairName, hair: HAIR[hairName], style, eyeName, eyes: EYES[eyeName],
  glasses: !!glasses, hat, hatColor, beard: !!beard, mustache: !!mustache, shirt,
}));

export const COUNT = CHARACTERS.length;
