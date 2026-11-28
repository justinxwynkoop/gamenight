import { CardGolfGame, MAX_PLAYERS, NAME } from './game.js';
import { fail } from '../../lib.js';

export default {
  id: 'cardgolf',
  name: NAME,
  description: 'Nine holes of golf with cards: swap, match columns and keep your score low. 2 to 6 players on their phones, the table on the TV. No host needed.',
  // Always played by individuals, each on their own phone. Nothing to load: no question sets.
  needs: { individuals: true },
  maxPlayers: MAX_PLAYERS,
  validateContent: () => fail('Card Golf has no question sets'),
  create: (room) => new CardGolfGame(room),
};
