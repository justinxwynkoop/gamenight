import { BattleshipGame, PLAYERS, NAME } from './game.js';
import { fail } from '../../lib.js';

export default {
  id: 'battleship',
  name: NAME,
  description: 'Hide your fleet, then take turns firing at the other player’s waters until one fleet is sunk. Two players, each on their own phone, with the sea on the TV. No host needed.',
  // Always two players, each on their own phone (the fleets are secret). Nothing to load: no question sets.
  needs: { individuals: true },
  maxPlayers: PLAYERS,
  validateContent: () => fail('Battleship has no question sets'),
  create: (room) => new BattleshipGame(room),
};
