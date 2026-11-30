import { OverUnderGame, validateSet, NAME, MAX_PLAYERS } from './game.js';

export default {
  id: 'overunder',
  name: NAME,
  description: 'More or less? Each question has a number for an answer and a line: everyone picks More or Less on their phone, then the TV counts up to the truth. 2 to 12 players, no host needed.',
  // Always played by individuals, each on their own phone.
  needs: { individuals: true },
  maxPlayers: MAX_PLAYERS,
  validateContent: validateSet,
  create: (room) => new OverUnderGame(room),
};
