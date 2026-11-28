import { ReversiGame, PLAYERS, NAME } from './game.js';
import { fail } from '../../lib.js';

export default {
  id: 'reversi',
  name: NAME,
  description: 'Trap their discs between yours and flip them. Most discs wins. Two players, on their phones, with the board on the TV. No host needed.',
  // Always two players, each on their own phone. Nothing to load: no question sets.
  needs: { individuals: true },
  maxPlayers: PLAYERS,
  validateContent: () => fail('Reversi has no question sets'),
  create: (room) => new ReversiGame(room),
};
