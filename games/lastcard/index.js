import { LastCardGame, MAX_PLAYERS, NAME } from './game.js';
import { fail } from '../../lib.js';

export default {
  id: 'lastcard',
  name: NAME,
  description: 'Match the top card by colour or number, call Last card, be first out. 2 to 10 players with secret hands on their phones. No host needed.',
  // Always played by individuals, each on their own phone. Nothing to load: no question sets.
  needs: { individuals: true },
  maxPlayers: MAX_PLAYERS,
  validateContent: () => fail('Last Card has no question sets'),
  create: (room) => new LastCardGame(room),
};
