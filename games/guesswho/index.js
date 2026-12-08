import { GuessWhoGame, PLAYERS, NAME } from './game.js';
import { fail } from '../../lib.js';

export default {
  id: 'guesswho',
  name: NAME,
  description: 'Each of you secretly gets one face from the board of 24. Ask each other yes or no questions out loud, flip down the faces that are out, and be first to name the other person’s face. Two players, each on their own phone, with the board on the TV. No host needed.',
  // Always two players, each on their own phone (the secret face is on it). Nothing to load: no question sets.
  needs: { individuals: true },
  maxPlayers: PLAYERS,
  validateContent: () => fail('Guess Who has no question sets'),
  create: (room) => new GuessWhoGame(room),
};
