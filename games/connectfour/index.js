import { ConnectFourGame, PLAYERS, NAME } from './game.js';
import { fail } from '../../lib.js';

export default {
  id: 'connectfour',
  name: NAME,
  description: 'Drop discs into the board and get four in a row. Two players, on their phones, with the board on the TV. No host needed.',
  // Always two players, each on their own phone. Nothing to load: no question sets.
  needs: { individuals: true },
  maxPlayers: PLAYERS,
  validateContent: () => fail('Connect Four has no question sets'),
  create: (room) => new ConnectFourGame(room),
};
