// Plays a scripted Jeopardy game on the real engine and saves what the TV receives at each step, as JSON, for the
// Apple TV app's tests (tv-app/Tests/GameNightCoreTests/Fixtures/jp-*.json).
//   node scripts/record-tv-fixtures.mjs tv-app/Tests/GameNightCoreTests/Fixtures
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Room } from '../room.js';
import { GAMES } from '../games/index.js';
import { T, readingTime, speakingTime } from '../games/jeopardy/game.js';
import { T as PT } from '../games/piechase/game.js';
import { HUB, hqOf } from '../games/piechase/board.js';
import { T as GT } from '../games/guysvsgals/game.js';

const out = path.resolve(process.argv[2] ?? 'fixtures-out');
mkdirSync(out, { recursive: true });
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const own = JSON.parse(readFileSync(path.join(root, 'data/jeopardy/family-night.json'), 'utf8'));

let t = 1000;
let seed = 7;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };   // repeatable
const room = new Room({ games: GAMES, now: () => t, random, loadContent: () => own, listContent: () => [{ id: 'family-night', title: own.title }] });
const advance = (ms) => { t += ms; room.tick(); };
const save = (name) => { writeFileSync(path.join(out, `jp-${name}.json`), JSON.stringify(room.publicView(), null, 2)); console.log('recorded', name); };

// Family Feud while the TV fetches the survey responses.
{
  const set = JSON.parse(readFileSync(path.join(root, 'data/feud/family-night-basics.json'), 'utf8'));
  const feudRoom = new Room({
    games: GAMES, onlineSurveys: true, now: () => 1000,
    loadContent: () => set, listContent: () => [{ id: 'family-night-basics', title: set.title }],
  });
  feudRoom.chooseGame('feud');
  feudRoom.game.buildSurvey();
  writeFileSync(path.join(out, 'feud-survey-loading.json'), JSON.stringify(feudRoom.publicView(), null, 2) + '\n');
}
if (process.argv.includes('--feud-survey')) process.exit(0);

// Pie Chase: what the Apple TV reads at each step of a game (pc-*.json), with a loaded die. The answer to a question
// only reaches the TV once it has been judged. Recorded first, with its own clock and dice, so it does not depend on the
// Jeopardy game below.
{
  let t = 1000;
  let seed = 11;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const set = JSON.parse(readFileSync(path.join(root, 'data/piechase/family-classic.json'), 'utf8'));
  const proom = new Room({
    games: GAMES, now: () => t, random,
    loadContent: (game, id) => (game === 'piechase' && id === 'family-classic' ? set : null),
    listContent: (game) => (game === 'piechase' ? [{ id: 'family-classic', title: set.title }] : []),
  });
  proom.chooseGame('piechase');
  const pg = proom.game;
  const dice = [5, 2, 5, 3, 6, 6, 4];
  pg.rollDie = () => dice.shift() ?? 1;
  const pp = ['Leo', 'Maya', 'Dad'].map((n) => proom.join({ name: n }));
  pp.forEach((p) => proom.setConnected(p.id, true));
  const savePc = (name) => { writeFileSync(path.join(out, `pc-${name}.json`), JSON.stringify(proom.publicView(), null, 2)); console.log('recorded pc', name); };
  const tickBy = (ms) => { t += ms; proom.tick(); };
  const msg = (p, m) => proom.playerMessage(p.id, m);
  const byUnit = (id) => pp.find((p) => proom.unitOf(p).id === id);
  savePc('lobby');
  msg(pp[0], { t: 'start' });
  savePc('rolloff');
  // Leo and Dad tie on 5 and roll again; Dad wins it with a 6.
  for (const p of pp) msg(p, { t: 'roll' });
  savePc('rolloff-tie');
  msg(pp[0], { t: 'roll' }); msg(pp[2], { t: 'roll' });
  savePc('rolloff-done');
  tickBy(PT.rolloffDone);
  savePc('roll');
  // Dad rolls a 6 from the hub: six headquarters to pick from.
  msg(byUnit(pg.turn), { t: 'roll' });
  savePc('move');
  const mv0 = proom.publicView().game;
  msg(byUnit(pg.turn), { t: 'move', to: mv0.options.find((id) => mv0.board.find((x) => x.id === id).cat === 2) });
  savePc('question-hq');
  msg(byUnit(pg.readerId ?? proom.publicView().game.readerId), { t: 'judge', correct: true });
  savePc('result-wedge');
  tickBy(PT.wedge);
  savePc('roll-again');
  // Dad rolls a 4 and lands on a category space, and gets it wrong.
  msg(byUnit(pg.turn), { t: 'roll' });
  const v = proom.publicView().game;
  if (v.phase === 'move') msg(byUnit(pg.turn), { t: 'move', to: v.options.find((id) => v.board.find((x) => x.id === id).kind === 'cat') ?? v.options[0] });
  savePc('question');
  msg(byUnit(proom.publicView().game.readerId), { t: 'judge', correct: false });
  savePc('result-wrong');
  tickBy(PT.result);
  // The end game: Dad has every wedge and is a roll away from the hub; the others pick his category.
  const dad = proom.unitOf(pp[2]).id;
  pg.wedges[dad] = [2, 0, 1, 3, 4, 5];
  pg.pos[dad] = hqOf(0);
  pg.turn = dad; pg.phase = 'roll'; pg.again = null;
  dice.unshift(6);
  msg(pp[2], { t: 'roll' });
  const mv = proom.publicView().game;
  if (mv.phase === 'move') msg(pp[2], { t: 'move', to: HUB });
  savePc('choose-final');
  msg(pp[0], { t: 'choose', cat: 5 });
  savePc('question-final');
  msg(byUnit(proom.publicView().game.readerId), { t: 'judge', correct: true });
  savePc('result-win');
  tickBy(PT.wedge + PT.result);
  savePc('gameover');
}

// Guys vs Gals: what the Apple TV reads at each step (gvg-*.json), by the trophy tug-of-war rules. The Gals go first;
// a Guy reads, they get one right and miss one; the Guys throw a challenge; the path deals Our Pics, Our Lives and Our
// Moves cards; the Gals win a trophy on their green space, and then the game (played to one trophy at the end).
{
  let t = 1000;
  const set = JSON.parse(readFileSync(path.join(root, 'data/guysvsgals/family.json'), 'utf8'));
  // The shipped sets carry no Our Lives cards; a family's own set can, so the fixtures keep that screen covered.
  const lives = [{ q: 'On a Saturday you will find me:', choices: ['In the garage', 'On the couch', 'Out on the lake'] }, { q: 'My go-to order is:', choices: ['A burger', 'A salad', 'Whatever is fastest'] }];
  for (const part of ['guyStuff', 'galStuff']) set[part].lives = lives;
  const groom = new Room({
    games: GAMES, now: () => t, random: () => 0,
    loadContent: (game, id) => (game === 'guysvsgals' && id === 'family' ? set : null),
    listContent: (game) => (game === 'guysvsgals' ? [{ id: 'family', title: set.title }] : []),
  });
  groom.chooseGame('guysvsgals');
  const gg = groom.game;
  const join = (name, side) => { const p = groom.join({ name }); groom.setConnected(p.id, true); groom.playerMessage(p.id, { t: 'side', side }); return p; };
  const guys = [join('Dad', 'guys'), join('Leo', 'guys')];
  const gals = [join('Mom', 'gals'), join('Maya', 'gals')];
  const everyone = [...guys, ...gals];
  const saveG = (name) => { writeFileSync(path.join(out, `gvg-${name}.json`), JSON.stringify(groom.publicView(), null, 2)); console.log('recorded gvg', name); };
  const tickBy = (ms) => { t += ms; groom.tick(); };
  const msg = (p, m) => groom.playerMessage(p.id, m);
  const reader = () => everyone.find((p) => p.id === gg.card.reader);
  const judge = (right) => msg(reader(), { t: 'judge', right });
  const at = (pos) => { gg.pos = pos; groom.act('newCard'); };
  saveG('lobby');
  msg(guys[0], { t: 'start' });
  saveG('card');                       // Our Facts for the Gals, read by Dad
  judge(true);
  saveG('result-right');
  tickBy(GT.result);
  judge(false);
  saveG('result-wrong');
  tickBy(GT.result);                    // the Guys' turn, the trophy one space toward the Gals
  msg(guys[0], { t: 'challenge' });
  saveG('card-challenged');
  judge(false);                         // the Gals miss their own question (their reader judges): the trophy comes to the Guys
  tickBy(GT.result);
  at(-2);
  saveG('pics');
  judge(true); tickBy(GT.result);       // to -3: Our Lives
  saveG('lives-secret');
  msg(reader(), { t: 'secret', choice: 1 });
  msg(guys[0], { t: 'vote', choice: 1 });
  saveG('lives-guess');
  msg(guys[1], { t: 'vote', choice: 1 });
  tickBy(GT.result);                    // to -4: Our Moves
  saveG('moves-pick');
  msg(reader(), { t: 'actor', pid: guys[1].id });
  msg(guys[1], { t: 'ready' });
  saveG('moves-ready');                 // both read the card; one has pressed Start
  msg(reader(), { t: 'ready' });
  saveG('moves-act');
  msg(reader(), { t: 'moves', side: 'gals' });   // the Gals shout it first: stolen
  saveG('moves-stolen');
  tickBy(GT.result);
  at(4);                                // the Gals act; nobody calls it before the clock runs out
  msg(reader(), { t: 'actor', pid: gals[1].id });
  msg(gals[1], { t: 'ready' }); msg(reader(), { t: 'ready' });
  saveG('moves-acting');                // the clock is running
  tickBy(GT.moves);
  saveG('moves-call');                  // time's up: who got it at the buzzer?
  tickBy(GT.call);
  saveG('moves-timeout');               // nobody did
  tickBy(GT.result);                    // the Guys' turn
  at(-1);                               // a spoken card for them
  for (const p of gals) groom.setConnected(p.id, false);
  tickBy(10); tickBy(GT.away);
  saveG('away');                        // every Gal's phone is gone: the TV waits for them
  for (const p of gals) groom.setConnected(p.id, true);
  tickBy(10);
  judge(false); tickBy(GT.result);      // back to the Gals
  at(5);                                // the Gals on their green space
  judge(true);
  saveG('result-trophy');
  tickBy(GT.result);
  saveG('trophy');
  tickBy(GT.trophy);
  saveG('new-trophy');
  gg.settings.target = 2;
  at(-5); judge(false); tickBy(GT.result);
  at(5); judge(true); tickBy(GT.result);
  tickBy(GT.trophy);
  saveG('gameover');

  // The pawn race (gvg-race-*.json): random() is 0, so the Gals win the coin toss and wild cards are the first of a pile.
  groom.act('endGame');
  groom.act('setRules', { mode: 'race' });
  msg(guys[0], { t: 'start' });
  const next = () => tickBy(gg.result.wild || gg.result.captured ? GT.wild : GT.result);
  const pawn = (side) => gg.race.pawns[side].find((p) => p.state === 'board');
  /** Someone on the team at play picks the space to step onto (after a right answer with a choice). */
  const pick = (k) => { if (gg.phase === 'card' && gg.card.stage === 'move') msg((gg.turn === 'guys' ? guys : gals)[0], { t: 'space', k }); };
  saveG('race-card');
  judge(true); pick('C');
  saveG('race-result-right');           // one space, and the next question on the card
  next();
  saveG('race-second');                 // the second question on the card: the two spaces a right answer can reach are lit
  judge(true);
  saveG('race-move');                   // right again: the Gals are picking the space up or the space down
  pick('B');
  saveG('race-moved');
  next();
  judge(false);
  next();                    // the Guys' turn
  Object.assign(pawn('guys'), { at: 2, row: 2 });
  judge(true); pick('A');               // onto their own wild space: a wild card at once
  saveG('race-wild');
  next();
  judge(false); next();      // the Gals' turn
  Object.assign(pawn('guys'), { at: 4, row: 2 });
  Object.assign(pawn('gals'), { at: 8, row: 2 });   // x 5: one more right can land on the Guys' pawn at x 4
  judge(true); pick('B'); next();
  judge(false);
  saveG('race-capture');
  next();
  pawn('guys').at = 12;
  judge(true);
  saveG('race-across');
  next();
  pawn('gals').at = 12; gg.race.pawns.gals[1].state = 'home';   // the Gals' turn, one space from winning
  judge(true);
  saveG('race-won');
  next();
  saveG('race-gameover');
}

room.chooseGame('jeopardy');
const g = room.game;
g.act('setReadAloud', { on: true });   // the product has the voice off; the Apple TV's tests still cover what it does when on
// The buzzers open after the reading time, or with the TV reading clues aloud and never saying it is done, the longer one.
const waitFor = (q) => (g.readsAloud() ? speakingTime(q) : readingTime(q));
const ps = ['Leo', 'Maya', 'Dad'].map((n) => room.join({ name: n }));
ps.forEach((p) => room.setConnected(p.id, true));
g.takeArchiveRequest();
save('lobby');
room.setHosts(1);        // a host page connects: no captain, and the TV lobby shows only who has joined
save('lobby-hosted');
room.setHosts(0);

// A season arrives: topic packs for the lobby.
const header = 'round\tclue_value\tdaily_double_value\tcategory\tcomments\tanswer\tquestion\tair_date\tnotes';
const rows = [];
for (let c = 0; c < 14; c++) for (let r = 0; r < 5; r++) rows.push(['1', String((r + 1) * 200), '0', `Mixed bag ${c}`, '', `Clue ${c}-${r}`, `Answer ${c}-${r}`, '2005-01-01', ''].join('\t'));
g.setEra('classic');
const req = g.takeArchiveRequest();
save('lobby-loading');
g.archiveLoaded([header, ...rows].join('\n'), req.season, req.id);
save('lobby-archive');
g.previewBoard();
save('lobby-draft');
g.clearPreview();
g.toggleEasy();
save('lobby-easy');
g.toggleEasy();
for (const p of g.publicView().packs) if (p.selected) g.togglePack(p.id);
g.togglePack('house-classic'); g.togglePack('house-general');

g.start();
save('round-intro');
advance(T.roundIntro + 10);
save('board');
const first = g.board().flatMap((c, ci) => c.clues.map((cl, ri) => ({ ci, ri, cl }))).find((x) => !x.cl.dd);
g.pick(first.ci, first.ri);
save('reading');
advance(waitFor(first.cl.q) + 10);
save('open');
advance(300); g.buzz(ps[1].id); advance(80); g.buzz(ps[0].id);
save('answering');
g.answer(ps[1].id, 'definitely wrong');
save('ruling-wrong');
advance(T.ruling + 10);
save('open-after-wrong');
advance(250); g.buzz(ps[2].id);
g.answer(ps[2].id, first.cl.a);
save('ruling-right');
advance(T.ruling + 10);
save('reveal-correct');
g.react(ps[0].id, 3);
save('reaction');
advance(T.reveal + 10);

// Nobody buzzes.
const second = g.board().flatMap((c, ci) => c.clues.map((cl, ri) => ({ ci, ri, cl }))).find((x) => !x.cl.dd && !x.cl.used);
g.pick(second.ci, second.ri);
advance(waitFor(second.cl.q) + 10);
advance(T.buzzWindow + 10);
save('reveal-nobody');
advance(T.reveal + 10);

// A Daily Double.
const dd = g.board().flatMap((c, ci) => c.clues.map((cl, ri) => ({ ci, ri, cl }))).find((x) => x.cl.dd);
g.pick(dd.ci, dd.ri);
save('dd-wager');
g.ddWager(g.controllerId, 300);
save('dd-answer');
g.answer(g.controllerId, dd.cl.a);
advance(T.ruling + 10);
save('dd-reveal');
advance(T.reveal + 10);

// The rest of round 1 and all of round 2, quickly, to reach the final.
const playOut = () => {
  while (g.phase === 'board') {
    const spot = g.board().flatMap((c, ci) => c.clues.map((cl, ri) => ({ ci, ri, cl }))).find((x) => !x.cl.used);
    g.pick(spot.ci, spot.ri);
    if (spot.cl.dd) { g.ddWager(g.controllerId, 5); g.answer(g.controllerId, spot.cl.a); } else {
      advance(waitFor(spot.cl.q) + 10);
      g.buzz(ps[0].id); g.answer(ps[0].id, spot.cl.a);
    }
    advance(T.ruling + 10);
    advance(T.reveal + 10);
  }
};
playOut();
save('round-end');
g.advance();
save('round-intro-2');
advance(T.roundIntro + 10);
save('board-round-2');
playOut();
// The Apple TV tests expect the show's rule here (only players with money play); everyone-plays is tested in Node.
g.setFinalForAll(false);
g.advance();
save('final-wager');
const eligible = g.final.eligible;
for (const id of eligible) g.finalWager(id, 100);
save('final-answer');
for (const id of eligible) g.finalAnswer(id, id === eligible[0] ? g.finalClue.a : 'no idea');
// One player at a time: their response, then right or wrong with the wager. The correct answer comes last.
advance(1600);
save('final-reveal-answer');
advance(T.finalBeat + 10);
save('final-reveal-first');
advance(T.finalStep + 10);
advance(T.finalBeat + 10);
save('final-reveal-more');
advance(T.finalStep + 10);
save('final-reveal-done');
for (let i = 0; i < 20 && g.phase !== 'gameover'; i++) advance(T.finalAnswerShow + 10);
save('gameover');
g.playAgain();

// Host judging out loud, with the answer clock.
g.setHostJudges(true); g.setAnswerTime(10);
g.start();
advance(T.roundIntro + 10);
const spot = g.board().flatMap((c, ci) => c.clues.map((cl, ri) => ({ ci, ri, cl }))).find((x) => !x.cl.dd);
g.pick(spot.ci, spot.ri);
save('host-reading');
g.openNow(); advance(200); g.buzz(ps[0].id);
save('host-answering');

// Singo Night's phone cards: what the Apple TV reads (singo-*.json).
{
  const sroom = new Room({ games: GAMES, now: () => t, random });
  sroom.chooseGame('singo');
  const sg = sroom.game;
  const [leo, maya] = ['Leo', 'Maya'].map((n) => sroom.join({ name: n }));
  sroom.setConnected(leo.id, true);
  const songs = Array.from({ length: 30 }, (_, i) => ({ id: `song${i}`, title: `Song ${i}`, artist: `Band ${i % 5}` }));
  const saveSingo = (name) => { writeFileSync(path.join(out, `singo-${name}.json`), JSON.stringify(sroom.publicView(), null, 2)); console.log('recorded singo', name); };
  saveSingo('waiting');
  sg.deal(songs, 'Road Trip');
  const card = sroom.playerView(leo.id).game.card;
  sroom.playerMessage(maya.id, { t: 'mark', i: 0 });
  sroom.playerMessage(maya.id, { t: 'singo' });
  for (const i of [0, 1, 2, 3, 4]) { sroom.playerMessage(leo.id, { t: 'mark', i }); sg.call(card[i].id); }
  sroom.playerMessage(leo.id, { t: 'singo' });
  saveSingo('claim');
}

// Spy Night: what the Apple TV reads at each step of a game (spy-*.json). The TV is never sent a role until the end.
{
  const pnames = ['Leo', 'Maya', 'Dad', 'Mom', 'Sam'];
  const sroom = new Room({ games: GAMES, now: () => t, random });
  sroom.chooseGame('spynight');
  const sg = sroom.game;
  const ps5 = pnames.map((n) => sroom.join({ name: n }));
  ps5.forEach((p) => sroom.setConnected(p.id, true));
  const saveSpy = (name) => { writeFileSync(path.join(out, `spy-${name}.json`), JSON.stringify(sroom.publicView(), null, 2)); console.log('recorded spy', name); };
  const tickBy = (ms) => { t += ms; sroom.tick(); };
  const idOf = (name) => ps5.find((p) => p.name === name).id;
  saveSpy('lobby');
  sg.start();
  saveSpy('roles');
  for (const p of ps5.slice(0, 3)) sroom.playerMessage(p.id, { t: 'got-it' });
  saveSpy('roles-partial');
  for (const p of ps5.slice(3)) sroom.playerMessage(p.id, { t: 'got-it' });
  saveSpy('team');
  const lead = () => ps5.find((p) => p.id === sg.leaderId);
  const spies = ps5.filter((p) => sg.roles[p.id] === 'spy');
  for (const id of [spies[0].id, ps5.find((p) => sg.roles[p.id] === 'resistance').id]) sroom.playerMessage(lead().id, { t: 'pick', pid: id });
  saveSpy('team-picked');
  sroom.playerMessage(lead().id, { t: 'propose' });
  for (const p of ps5.slice(0, 3)) sroom.playerMessage(p.id, { t: 'vote', approve: true });
  saveSpy('vote');
  for (const p of ps5.slice(3)) sroom.playerMessage(p.id, { t: 'vote', approve: p.name === 'Sam' });
  saveSpy('vote-result');
  tickBy(8000);
  saveSpy('mission');
  for (const id of sg.team) sroom.playerMessage(id, { t: 'card', card: sg.roles[id] === 'spy' ? 'fail' : 'success' });
  saveSpy('mission-result');
  tickBy(8000);
  // Play it out: every mission is sent with a Spy on it, all approve, and the Spies play Fail.
  while (sg.phase !== 'gameover') {
    const l = lead();
    const spy = ps5.find((p) => sg.roles[p.id] === 'spy');
    const rest = ps5.filter((p) => p !== spy);
    for (const p of [spy, ...rest].slice(0, sg.teamSize())) sroom.playerMessage(l.id, { t: 'pick', pid: p.id });
    sroom.playerMessage(l.id, { t: 'propose' });
    for (const p of ps5) sroom.playerMessage(p.id, { t: 'vote', approve: true });
    tickBy(8000);
    for (const id of sg.team) sroom.playerMessage(id, { t: 'card', card: sg.roles[id] === 'spy' ? 'fail' : 'success' });
    tickBy(8000);
  }
  saveSpy('gameover');
}

// Connect Four: what the Apple TV reads at each step (c4-*.json): the lobby, a game with a disc hovering over a column,
// and Red's win with four stacked in column 0 (the winning squares are listed).
{
  const croom = new Room({ games: GAMES, now: () => 1000, random: () => 0.5 });
  croom.chooseGame('connectfour');
  const red = croom.join({ name: 'Dad' }); croom.setConnected(red.id, true);
  const yellow = croom.join({ name: 'Maya' }); croom.setConnected(yellow.id, true);
  const cg = croom.game;
  const saveC = (name) => { writeFileSync(path.join(out, `c4-${name}.json`), JSON.stringify(croom.publicView(), null, 2)); console.log('recorded c4', name); };
  const move = (col) => croom.playerMessage((cg.turn === 0 ? red : yellow).id, { t: 'drop', col });
  saveC('lobby');
  croom.playerMessage(yellow.id, { t: 'start' });
  move(3); move(3); move(2);
  croom.playerMessage((cg.turn === 0 ? red : yellow).id, { t: 'pick', col: 4 });
  saveC('hover');
  croom.playerMessage((cg.turn === 0 ? red : yellow).id, { t: 'drop', col: 4 });
  croom.playerMessage(yellow.id, { t: 'end-game' }); croom.playerMessage(yellow.id, { t: 'start' });
  for (const col of [0, 1, 0, 1, 0, 1, 0]) move(col);
  saveC('win');
}

// Reversi: what the Apple TV reads at each step (rv-*.json): the lobby, a game after three moves with a square picked
// (the discs it would flip are listed), and a finished game (Black takes the last square).
{
  const rroom = new Room({ games: GAMES, now: () => 1000, random: () => 0.5 });
  rroom.chooseGame('reversi');
  const black = rroom.join({ name: 'Dad' }); rroom.setConnected(black.id, true);
  const white = rroom.join({ name: 'Maya' }); rroom.setConnected(white.id, true);
  const rg = rroom.game;
  const saveR = (name) => { writeFileSync(path.join(out, `rv-${name}.json`), JSON.stringify(rroom.publicView(), null, 2)); console.log('recorded rv', name); };
  const mover = () => (rg.turn === 0 ? black : white);
  const first = () => rg.publicView().legal[0];
  saveR('lobby');
  rroom.playerMessage(white.id, { t: 'start' });
  for (let i = 0; i < 3; i++) { const [row, col] = first(); rroom.playerMessage(mover().id, { t: 'place', row, col }); }
  { const [row, col] = first(); rroom.playerMessage(mover().id, { t: 'pick', row, col }); }
  saveR('play');
  // Play it out by always taking the first legal square.
  while (rg.phase === 'playing') { const [row, col] = first(); rroom.playerMessage(mover().id, { t: 'place', row, col }); }
  saveR('win');
}

// Battleship: what the Apple TV reads at each step (bs-*.json): the lobby, both fleets being hidden (one player ready),
// a game under way (some hits, a ship sunk, a square picked) and a finished game (Dad sinks the last ship).
{
  const broom = new Room({ games: GAMES, now: () => 1000, random: () => 0.5 });
  broom.chooseGame('battleship');
  const dad = broom.join({ name: 'Dad' }); broom.setConnected(dad.id, true);
  const maya = broom.join({ name: 'Maya' }); broom.setConnected(maya.id, true);
  const bg = broom.game;
  const saveB = (name) => { writeFileSync(path.join(out, `bs-${name}.json`), JSON.stringify(broom.publicView(), null, 2)); console.log('recorded bs', name); };
  const fleet = [['Carrier', 0, 0], ['Battleship', 2, 0], ['Cruiser', 4, 0], ['Submarine', 6, 0], ['Destroyer', 8, 0]].map(([name, r, c]) => ({ name, r, c, dir: 'h' }));
  saveB('lobby');
  broom.playerMessage(maya.id, { t: 'start' });
  broom.playerMessage(dad.id, { t: 'place', ships: fleet });
  saveB('placing');
  broom.playerMessage(maya.id, { t: 'place', ships: fleet });
  // Dad shoots first: a miss, then the Destroyer (sunk), with Maya missing in between; then Dad has picked the next square.
  const shoot = (who, r, c) => broom.playerMessage(who.id, { t: 'fire', r, c });
  shoot(dad, 9, 9); shoot(maya, 5, 5); shoot(dad, 8, 0); shoot(maya, 9, 9); shoot(dad, 8, 1);
  broom.playerMessage(maya.id, { t: 'pick', r: 3, c: 3 });
  saveB('play');
  // Finish it: Dad sinks every remaining square of the fleet while Maya misses.
  const cells = fleet.flatMap((s) => Array.from({ length: { Carrier: 5, Battleship: 4, Cruiser: 3, Submarine: 3, Destroyer: 2 }[s.name] }, (_, i) => [s.r, s.c + i]));
  const done = new Set(['8,0', '8,1', '9,9']);
  let miss = 0;
  broom.playerMessage(maya.id, { t: 'fire', r: 3, c: 3 });
  for (const [r, c] of cells) {
    if (done.has(`${r},${c}`)) continue;
    shoot(dad, r, c);
    if (bg.phase === 'over') break;
    shoot(maya, 1 + 2 * (miss % 5), 6 + Math.floor(miss / 5)); miss++;
  }
  saveB('win');
}

// Guess Who: what the Apple TV reads at each step (gw-*.json): the lobby, a game under way (a few faces flipped down, the second
// player to ask) and a finished game (Maya guesses wrong, so Dad wins). The secret faces are only in the last one.
{
  const groom = new Room({ games: GAMES, now: () => 1000, random: () => 0.5 });
  groom.chooseGame('guesswho');
  const dad = groom.join({ name: 'Dad' }); groom.setConnected(dad.id, true);
  const maya = groom.join({ name: 'Maya' }); groom.setConnected(maya.id, true);
  const gg = groom.game;
  const saveG = (name) => { writeFileSync(path.join(out, `gw-${name}.json`), JSON.stringify(groom.publicView(), null, 2)); console.log('recorded gw', name); };
  saveG('lobby');
  groom.playerMessage(maya.id, { t: 'start' });
  for (const id of [0, 1, 2]) groom.playerMessage(dad.id, { t: 'flip', id });
  groom.playerMessage(maya.id, { t: 'flip', id: 20 });
  groom.playerMessage(dad.id, { t: 'end-turn' });
  saveG('play');
  const wrong = [0, 1, 2, 3].find((id) => id !== gg.secret[1]);
  groom.playerMessage(maya.id, { t: 'guess', id: wrong === gg.secret[0] ? 23 : wrong });
  saveG('win');
}

// Clue: what the Apple TV reads at each step (cl-*.json): the lobby, a game under way (two suggestions in the record: one a
// player showed a card for, one nobody could show), a player who has made a wrong accusation, and a finished game. Three players.
// The answer is only in the last one.
{
  const croom = new Room({ games: GAMES, now: () => 1000, random: () => 0.5 });
  croom.chooseGame('clue');
  const cps = ['Dad', 'Leo', 'Maya'].map((name) => { const p = croom.join({ name }); croom.setConnected(p.id, true); return p; });
  const cg = croom.game;
  const saveC = (name) => { writeFileSync(path.join(out, `cl-${name}.json`), JSON.stringify(croom.publicView(), null, 2)); console.log('recorded cl', name); };
  const say = (i, m) => croom.playerMessage(cps[i].id, m);
  saveC('lobby');
  say(2, { t: 'start' });
  const [su, we, ro] = cg.solution;
  // Dad names the answer's weapon and room with a suspect that Leo holds: Leo has one card that fits and shows it.
  const heldSuspect = cg.hands[1].find((id) => id < 6);
  say(0, { t: 'suggest', suspect: heldSuspect ?? (su + 1) % 6, weapon: we, room: ro });
  say(0, { t: 'end-turn' });
  // Leo names the whole answer: nobody holds any of the cards, so nobody can show one.
  say(1, { t: 'suggest', suspect: su, weapon: we, room: ro });
  saveC('play');
  say(1, { t: 'end-turn' });
  say(2, { t: 'accuse', suspect: (su + 1) % 6, weapon: 6 + ((we - 6 + 1) % 6), room: 12 + ((ro - 12 + 1) % 9) });
  saveC('out');
  say(0, { t: 'accuse', suspect: su, weapon: we, room: ro });
  saveC('win');
}

// Last Card: what the Apple TV reads at each step (lc-*.json): the lobby, a game after a few turns, and a finished game.
// Three players always play their first playable card (a Wild picks red), and draw when they cannot.
{
  const lroom = new Room({ games: GAMES, now: () => 1000, random: () => 0.37 });
  lroom.chooseGame('lastcard');
  const names = ['Dad', 'Leo', 'Maya'];
  const lps = names.map((name) => { const p = lroom.join({ name }); lroom.setConnected(p.id, true); return p; });
  const lg = lroom.game;
  const saveL = (name) => { writeFileSync(path.join(out, `lc-${name}.json`), JSON.stringify(lroom.publicView(), null, 2)); console.log('recorded lc', name); };
  const turn = () => {
    const p = lps[lg.turn];
    const me = lroom.playerView(p.id).game.me;
    if (me.playable.length) {
      const card = me.hand.find((c) => c.id === me.playable[0]);
      lroom.playerMessage(p.id, { t: 'play', card: card.id, color: 'red' });
    } else if (me.canPass) lroom.playerMessage(p.id, { t: 'pass' });
    else lroom.playerMessage(p.id, { t: 'draw' });
  };
  saveL('lobby');
  lroom.playerMessage(lps[2].id, { t: 'start' });
  for (let i = 0; i < 4; i++) turn();
  saveL('play');
  for (let i = 0; i < 2000 && lg.phase === 'playing'; i++) turn();
  saveL('win');
}

// Card Golf: what the Apple TV reads at each step (cg-*.json): the lobby, a hole in progress with a card in hand, the
// score card after the first hole, and the final score card after nine holes. Three players; every turn takes the deck
// card and swaps it into the first face-down card.
{
  const groom = new Room({ games: GAMES, now: () => 1000, random: () => 0.41 });
  groom.chooseGame('cardgolf');
  const gps = ['Dad', 'Leo', 'Maya'].map((name) => { const p = groom.join({ name }); groom.setConnected(p.id, true); return p; });
  const gg = groom.game;
  const saveG = (name) => { writeFileSync(path.join(out, `cg-${name}.json`), JSON.stringify(groom.publicView(), null, 2)); console.log('recorded cg', name); };
  const flips = () => { for (const p of gps) { groom.playerMessage(p.id, { t: 'flip', slot: 0 }); groom.playerMessage(p.id, { t: 'flip', slot: 1 }); } };
  const turn = () => {
    const p = gps[gg.turn];
    groom.playerMessage(p.id, { t: 'take', from: 'deck' });
    const slot = gg.grids[p.id].findIndex((s) => !s.up);
    groom.playerMessage(p.id, { t: 'swap', slot: slot >= 0 ? slot : 0 });
  };
  saveG('lobby');
  groom.playerMessage(gps[2].id, { t: 'start' });
  flips();
  for (let i = 0; i < 4; i++) turn();
  groom.playerMessage(gps[gg.turn].id, { t: 'take', from: 'deck' });
  saveG('play');
  groom.playerMessage(gps[gg.turn].id, { t: 'swap', slot: gg.grids[gps[gg.turn].id].findIndex((s) => !s.up) });
  for (let hole = 1; hole <= 9; hole++) {
    while (gg.phase === 'playing') turn();
    if (hole === 1) saveG('holeover');
    groom.playerMessage(gps[0].id, { t: 'next-hole' });
    if (hole < 9) flips();
  }
  saveG('win');
}

// Over Under: what the Apple TV reads at each step (ou-*.json): the lobby, a question with one player locked in, its
// answer, the Bullseye's answer, and the final scores. Three players, a 6-question game from Family Mix.
{
  const ouSets = Object.fromEntries(['family-mix', 'brain-busters'].map((id) => [id, JSON.parse(readFileSync(path.join(root, `data/overunder/${id}.json`), 'utf8'))]));
  let ot = 1000;
  const oroom = new Room({ games: GAMES, now: () => ot, random: () => 0.41, loadContent: (gid, id) => ouSets[id] ?? null, listContent: () => Object.entries(ouSets).map(([id, s]) => ({ id, title: s.title })) });
  oroom.chooseGame('overunder');
  const ops = ['Dad', 'Leo', 'Maya'].map((name) => { const p = oroom.join({ name }); oroom.setConnected(p.id, true); return p; });
  const og = oroom.game;
  const wait = (ms) => { ot += ms; oroom.tick(); };
  const saveO = (name) => { writeFileSync(path.join(out, `ou-${name}.json`), JSON.stringify(oroom.publicView(), null, 2)); console.log('recorded ou', name); };
  oroom.playerMessage(ops[0].id, { t: 'rules', length: 6 });
  saveO('lobby');
  oroom.playerMessage(ops[2].id, { t: 'start' });
  wait(3500);
  oroom.playerMessage(ops[1].id, { t: 'vote', pick: 'more', sure: true });
  wait(5000);
  saveO('vote');
  oroom.playerMessage(ops[0].id, { t: 'vote', pick: 'less' });
  oroom.playerMessage(ops[2].id, { t: 'vote', pick: 'more' });
  oroom.tick();
  saveO('reveal');
  while (!og.questions[og.index].bull) { wait(9000); wait(3500); if (og.questions[og.index].bull) break; for (const p of ops) if (og.phase === 'vote') oroom.playerMessage(p.id, { t: 'vote', pick: 'more' }); oroom.tick(); }
  const a = og.questions[og.index].a;
  [a + 3, a * 2, Math.max(0, a - 10)].forEach((v, i) => oroom.playerMessage(ops[i].id, { t: 'guess', value: v }));
  oroom.tick();
  saveO('bull');
  wait(11000);
  saveO('over');
}

// No-Brainer: what the Apple TV reads at each step (nb-*.json): the lobby, the "Question 1" intro, a question with one
// player locked in (no right answer in the view yet), the answer with one player who missed (a DUH!), and the final
// standings. Three players and eight questions from Everyday Basics: Ann always picks the right answer, Ben the first wrong
// one, Cy the right one, slower than Ann.
{
  let t = 1000;
  let seed = 23;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const set = JSON.parse(readFileSync(path.join(root, 'data/nobrainer/everyday-basics.json'), 'utf8'));
  const nroom = new Room({
    games: GAMES, now: () => t, random,
    loadContent: (game, id) => (game === 'nobrainer' && id === 'everyday-basics' ? set : null),
    listContent: (game) => (game === 'nobrainer' ? [{ id: 'everyday-basics', title: set.title }] : []),
  });
  nroom.chooseGame('nobrainer');
  const ng = nroom.game;
  const nps = ['Ann', 'Ben', 'Cy'].map((name) => { const p = nroom.join({ name }); nroom.setConnected(p.id, true); return p; });
  const wait = (ms) => { t += ms; nroom.tick(); };
  const saveN = (name) => { writeFileSync(path.join(out, `nb-${name}.json`), JSON.stringify(nroom.publicView(), null, 2)); console.log('recorded nb', name); };
  ng.setCount(8);
  saveN('lobby');
  nroom.playerMessage(nps[1].id, { t: 'start' });
  saveN('intro');
  for (let n = 1; n <= 8; n++) {
    if (n > 1) wait(10000);   // the answer's pause, and the next intro
    wait(3000);
    const right = ng.question.correct;
    const wrong = (right + 1) % ng.question.choices.length;
    wait(2000); nroom.playerMessage(nps[0].id, { t: 'answer', choice: right });
    if (n === 1) saveN('question');
    nroom.playerMessage(nps[1].id, { t: 'answer', choice: wrong });
    wait(2000); nroom.playerMessage(nps[2].id, { t: 'answer', choice: right });
    if (n === 1) saveN('reveal');
  }
  wait(10000);
  saveN('over');
}
