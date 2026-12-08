import { ClueGame, MIN_PLAYERS, MAX_PLAYERS, NAME } from './game.js';
import { fail } from '../../lib.js';

export default {
  id: 'clue',
  name: NAME,
  description: 'A mystery in the old house: one suspect, one weapon and one room are the secret answer, and the other cards are dealt to you. Take turns suggesting who, with what and where; the next player who holds one of the three must show you a card. Work out the answer before anyone else and name it. Three to six players on their phones, with the case on the TV.',
  // Individuals, each on their own phone (their cards and notebook are on it). Nothing to load: no question sets.
  needs: { individuals: true },
  maxPlayers: MAX_PLAYERS,
  validateContent: () => fail('Clue has no question sets'),
  create: (room) => new ClueGame(room),
};
