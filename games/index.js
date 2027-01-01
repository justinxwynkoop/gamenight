// Every game the room can run. To add one: create games/<id>/ with an index.js
// that exports the module described in room.js, add its pages under
// public/games/<id>/ (tv.js, host.js, player.js, editor.js), and list it here.
import jeopardy from './jeopardy/index.js';
import feud from './feud/index.js';
import singo from './singo/index.js';
import spynight from './spynight/index.js';
import piechase from './piechase/index.js';
import guysvsgals from './guysvsgals/index.js';
import connectfour from './connectfour/index.js';
import reversi from './reversi/index.js';
import battleship from './battleship/index.js';
import guesswho from './guesswho/index.js';
import clue from './clue/index.js';
import lastcard from './lastcard/index.js';
import cardgolf from './cardgolf/index.js';
import overunder from './overunder/index.js';
import nobrainer from './nobrainer/index.js';

import { wordParty } from './wordparty/game.js';

export const GAMES = Object.fromEntries([jeopardy, feud, singo, spynight, piechase, guysvsgals, connectfour, reversi, battleship, guesswho, clue, lastcard, cardgolf, overunder, nobrainer, wordParty('wordlink'), wordParty('oddonein')].map((g) => [g.id, g]));
