// The 21 cards of Clue: six suspects, six weapons and nine rooms. All original (names, faces and rooms are ours), drawn on the
// screens with an icon and a colour, so there is no artwork to ship. A card's id is its index here: suspects 0-5, weapons 6-11,
// rooms 12-20. The secret solution is one of each.
export const KINDS = ['suspect', 'weapon', 'room'];

export const CARDS = [
  { id: 0, kind: 'suspect', name: 'Captain Teal', icon: '⚓', color: '#2aa6a0' },
  { id: 1, kind: 'suspect', name: 'Doctor Saffron', icon: '🩺', color: '#f2a900' },
  { id: 2, kind: 'suspect', name: 'Lady Violet', icon: '👑', color: '#8a5bd6' },
  { id: 3, kind: 'suspect', name: 'Chef Basil', icon: '🧑‍🍳', color: '#3e9b4f' },
  { id: 4, kind: 'suspect', name: 'Mr. Slate', icon: '🎩', color: '#6b7a8f' },
  { id: 5, kind: 'suspect', name: 'Miss Coral', icon: '🌺', color: '#ee6f5c' },
  { id: 6, kind: 'weapon', name: 'Cricket Bat', icon: '🏏', color: '#b8793a' },
  { id: 7, kind: 'weapon', name: 'Garden Shears', icon: '✂️', color: '#7f8c99' },
  { id: 8, kind: 'weapon', name: 'Golden Trumpet', icon: '🎺', color: '#d9a21b' },
  { id: 9, kind: 'weapon', name: 'Heavy Book', icon: '📕', color: '#b23a48' },
  { id: 10, kind: 'weapon', name: 'Poisoned Teacup', icon: '🍵', color: '#5a9e6f' },
  { id: 11, kind: 'weapon', name: 'Fire Poker', icon: '🔥', color: '#e2603a' },
  { id: 12, kind: 'room', name: 'Greenhouse', icon: '🌿', color: '#3a9a55' },
  { id: 13, kind: 'room', name: 'Library', icon: '📚', color: '#8a5a3a' },
  { id: 14, kind: 'room', name: 'Kitchen', icon: '🍳', color: '#d98c3a' },
  { id: 15, kind: 'room', name: 'Ballroom', icon: '💃', color: '#d9467a' },
  { id: 16, kind: 'room', name: 'Wine Cellar', icon: '🍷', color: '#8e2f4a' },
  { id: 17, kind: 'room', name: 'Observatory', icon: '🔭', color: '#3f5fb8' },
  { id: 18, kind: 'room', name: 'Music Room', icon: '🎹', color: '#6a4fb8' },
  { id: 19, kind: 'room', name: 'Boathouse', icon: '⛵', color: '#2a8fb8' },
  { id: 20, kind: 'room', name: 'Attic', icon: '🕸️', color: '#7a7a8a' },
];
export const COUNT = CARDS.length;
/** The first card id of each kind, and how many there are: suspects 0-5, weapons 6-11, rooms 12-20. */
export const RANGE = { suspect: [0, 6], weapon: [6, 12], room: [12, 21] };
export const kindOf = (id) => CARDS[id]?.kind ?? null;
