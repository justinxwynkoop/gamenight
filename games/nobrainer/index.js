import { NoBrainerGame, validateSet, NAME, MAX_PLAYERS } from './game.js';

export default {
  id: 'nobrainer',
  name: NAME,
  description: 'Trivia about things everybody ought to know, scored backwards: everyone answers on their phone, a right answer costs nothing, and a miss costs brain cells. The easier the question, the more it costs to miss it. No host needed.',
  // Always played by individuals, each answering on their own phone.
  needs: { individuals: true },
  maxPlayers: MAX_PLAYERS,
  validateContent: validateSet,
  create: (room) => new NoBrainerGame(room),
};
