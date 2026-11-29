import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../room.js';
import cardgolf from '../games/cardgolf/index.js';
import { buildDeck, holeScore, visibleScore, scoreSlots, HOLES, SLOTS } from '../games/cardgolf/game.js';

function setup({ players = 3, open = true } = {}) {
  const room = new Room({ games: { cardgolf }, now: () => 1000, random: () => 0.41 });
  room.chooseGame('cardgolf');
  const ps = Array.from({ length: players }, (_, i) => room.join({ name: `P${i + 1}` }));
  for (const p of ps) room.setConnected(p.id, true);
  const g = room.game;
  const msg = (p, m) => room.playerMessage(p.id, m);
  const view = (p) => room.playerView(p.id).game;
  msg(ps[0], { t: 'start' });
  if (open) for (const p of ps) { msg(p, { t: 'flip', slot: 0 }); msg(p, { t: 'flip', slot: 1 }); }
  return { room, g, ps, msg, view };
}
/** Eight slots: the first row then the second, each [value, up]; `up` is a boolean for all or an array of eight. */
const slots = (vals, up = true) => vals.map((value, i) => ({ card: { id: 900 + i, value }, up: Array.isArray(up) ? up[i] : up }));

test('the deck is the Play Nine deck: 0 to 12 eight times each and four Hole-in-One cards worth -5 (108 cards)', () => {
  const d = buildDeck();
  assert.equal(d.length, 108);
  assert.equal(d.filter((c) => c.value === -5).length, 4);
  assert.equal(d.filter((c) => c.value === 7).length, 8);
  assert.equal(d.filter((c) => c.value === 0).length, 8);
  assert.equal(new Set(d.map((c) => c.id)).size, 108);
});

test('scoring: face value; a column of two equal numbers cancels for 0', () => {
  // columns (5,6) (7,7) (2,3) (9,1): only the 7s cancel
  const r = scoreSlots(slots([5, 7, 2, 9, 6, 7, 3, 1]));
  assert.equal(r.total, 5 + 6 + 2 + 3 + 9 + 1);
  assert.deepEqual(r.columns.map((c) => c.match), [false, true, false, false]);
  assert.deepEqual(r.columns.map((c) => c.score), [11, 0, 5, 10]);
  assert.equal(holeScore(slots([5, 7, 2, 9, 6, 7, 3, 1])), 26);
  // Two matched columns of different numbers: both cancel, no bonus. (4,4) (8,5) (6,6) (2,9)
  const two = scoreSlots(slots([4, 8, 6, 2, 4, 5, 6, 9]));
  assert.equal(two.total, 13 + 11);
  assert.equal(two.bonus, 0);
});

test('scoring: the same number matched in several columns earns a bonus (-10, -15, -20), columns need not be next to each other', () => {
  // Matching four-cards: 7s in columns 1 and 3 (not next to each other): 0 + the rest, minus 10.
  const four = scoreSlots(slots([7, 2, 7, 9, 7, 3, 7, 5]));
  assert.equal(four.total, 2 + 3 + 9 + 5 - 10);
  assert.equal(four.bonus, -10);
  // Matching six-cards: 11s in columns 1, 2 and 4: -15.
  assert.equal(scoreSlots(slots([11, 11, 4, 11, 11, 11, 6, 11])).total, 4 + 6 - 15);
  // Matching eight-cards: four columns of 3s: -20.
  assert.equal(scoreSlots(slots([3, 3, 3, 3, 3, 3, 3, 3])).total, -20);
  // Pairs of different numbers earn no bonus: (4,4) (5,5) (6,7) (2,9)
  const mixed = scoreSlots(slots([4, 5, 6, 2, 4, 5, 7, 9]));
  assert.equal(mixed.bonus, 0);
  assert.equal(mixed.total, 13 + 11);
  // Mulligans (0) match like any other number.
  assert.equal(scoreSlots(slots([0, 0, 5, 6, 0, 0, 7, 8])).total, 5 + 6 + 7 + 8 - 10);
});

test('scoring: Hole-in-One cards (-5) never cancel; two columns of them earn a -10 bonus (-30 for the four cards)', () => {
  // One column of them: (-5,-5) (3,8) (4,9) (6,2): -10 + 11 + 13 + 8
  assert.equal(scoreSlots(slots([-5, 3, 4, 6, -5, 8, 9, 2])).total, -10 + 11 + 13 + 8);
  // Two columns of them: the four cards are -20, and the bonus -10: -30 in all, plus the other columns (3,8) and (6,2).
  const r = scoreSlots(slots([-5, 3, -5, 6, -5, 8, -5, 2]));
  assert.equal(r.bonus, -10);
  assert.equal(r.total, -30 + 11 + 8);
  // A Hole-in-One pair does not make a matched pair for the number bonus either.
  assert.equal(scoreSlots(slots([-5, 4, 6, 6, -5, 5, 6, 7])).total, -10 + 9 + 0 + 13);
});

test('scoring: what the table can see counts only face-up cards, and a column cancels only when both halves are up', () => {
  const up = [true, true, false, false, true, true, false, false];
  assert.equal(visibleScore(slots([5, 7, 2, 9, 6, 7, 3, 1], up)), 5 + 6 + 0);
  assert.equal(visibleScore(slots([5, 7, 2, 9, 6, 7, 3, 1], [true, false, false, false, false, false, false, false])), 5);
  assert.equal(visibleScore(slots([7, 2, 7, 9, 7, 3, 7, 5], [true, false, true, false, true, false, true, false])), -10, 'the bonus counts once the columns are fully visible');
});

test('dealing: eight cards each face down in two rows of four, a discard to start, nobody can see a face-down card', () => {
  const s = setup({ open: false });
  for (const p of s.ps) assert.equal(s.g.grids[p.id].length, SLOTS);
  assert.equal(s.g.draw.length + s.g.discard.length + 3 * SLOTS, 108);
  const v = s.g.publicView();
  assert.equal(v.phase, 'playing');
  assert.equal(v.opened, false);
  assert.equal(v.cols, 4);
  assert.equal(v.turn, null, 'no turns until everyone has flipped two');
  for (const pl of v.players) for (const slot of pl.grid) assert.deepEqual(slot, { up: false, value: null });
  assert.ok(Number.isInteger(v.discardTop));
});

test('opening flips: two cards each, in any order; then play starts with the first player', () => {
  const s = setup({ open: false });
  s.msg(s.ps[1], { t: 'flip', slot: 2 });
  assert.throws(() => s.msg(s.ps[1], { t: 'flip', slot: 2 }), /already face up/);
  assert.throws(() => s.msg(s.ps[1], { t: 'flip', slot: 9 }), /one of your eight/);
  assert.throws(() => s.msg(s.ps[0], { t: 'take', from: 'deck' }), /turns over two cards first/);
  s.msg(s.ps[1], { t: 'flip', slot: 6 });
  assert.throws(() => s.msg(s.ps[1], { t: 'flip', slot: 7 }), /already turned over two/);
  assert.equal(s.view(s.ps[1]).me.needFlips, 0);
  assert.equal(s.view(s.ps[0]).me.needFlips, 2);
  s.msg(s.ps[0], { t: 'flip', slot: 0 }); s.msg(s.ps[0], { t: 'flip', slot: 1 });
  s.msg(s.ps[2], { t: 'flip', slot: 0 }); s.msg(s.ps[2], { t: 'flip', slot: 1 });
  assert.equal(s.g.publicView().turn, 0);
});

test('a turn: take from the deck and replace any card (face up or down), or discard it and flip; the discard pile must be swapped in', () => {
  const s = setup();
  const p = s.ps[0];
  assert.throws(() => s.msg(s.ps[1], { t: 'take', from: 'deck' }), /not your turn/);
  assert.throws(() => s.msg(p, { t: 'swap', slot: 0 }), /Take a card first/);
  const topBefore = s.g.discard[s.g.discard.length - 1];
  s.msg(p, { t: 'take', from: 'discard' });
  assert.deepEqual(s.g.publicView().held, { value: topBefore.value, from: 'discard' });
  assert.throws(() => s.msg(p, { t: 'take', from: 'deck' }), /already took a card/);
  assert.throws(() => s.msg(p, { t: 'discard-flip', slot: 2 }), /has to be swapped in/);
  assert.throws(() => s.msg(p, { t: 'skip' }), /has to be swapped in/);
  const oldValue = s.g.grids[p.id][5].card.value;
  s.msg(p, { t: 'swap', slot: 5 });
  assert.equal(s.g.grids[p.id][5].up, true);
  assert.equal(s.g.grids[p.id][5].card.id, topBefore.id);
  assert.equal(s.g.publicView().discardTop, oldValue, 'the replaced card (face down until now) is on the discard pile for all to see');
  assert.equal(s.g.turn, 1);
  const q = s.ps[1];
  s.msg(q, { t: 'take', from: 'deck' });
  assert.throws(() => s.msg(q, { t: 'discard-flip', slot: 0 }), /face down/);
  assert.throws(() => s.msg(q, { t: 'skip' }), /only skip with one face-down card left/);
  const heldCard = s.g.held.card;
  s.msg(q, { t: 'discard-flip', slot: 2 });
  assert.equal(s.g.grids[q.id][2].up, true);
  assert.equal(s.g.discard[s.g.discard.length - 1].id, heldCard.id);
  assert.equal(s.g.turn, 2);
  // A face-up card can be replaced again and again while a face-down one remains.
  s.msg(s.ps[2], { t: 'take', from: 'deck' }); s.msg(s.ps[2], { t: 'swap', slot: 0 });
  s.msg(p, { t: 'take', from: 'deck' }); s.msg(p, { t: 'swap', slot: 5 });
  assert.equal(s.g.turn, 1);
});

test('lining up the final putt: with one face-down card left you may skip (draw and throw the card away)', () => {
  const s = setup();
  s.g.grids[s.ps[0].id] = slots([3, 3, 8, 4, 9, 8, 5, 2], [true, true, true, true, true, true, true, false]);
  s.g.turn = 0; s.g.held = null;
  assert.equal(s.view(s.ps[0]).me.canSkip, false, 'nothing drawn yet');
  s.msg(s.ps[0], { t: 'take', from: 'deck' });
  assert.equal(s.view(s.ps[0]).me.canSkip, true);
  const heldCard = s.g.held.card;
  s.msg(s.ps[0], { t: 'skip' });
  assert.equal(s.g.grids[s.ps[0].id].filter((x) => !x.up).length, 1, 'the last card stays face down');
  assert.equal(s.g.discard[s.g.discard.length - 1].id, heldCard.id);
  assert.equal(s.g.turn, 1);
  assert.equal(s.g.finisher, null, 'skipping does not end the hole');
  // It can be done again and again.
  s.g.turn = 0;
  s.msg(s.ps[0], { t: 'take', from: 'deck' });
  s.msg(s.ps[0], { t: 'skip' });
  assert.equal(s.g.grids[s.ps[0].id].filter((x) => !x.up).length, 1);
});

test('the hole ends when someone turns their last card over and everyone else has had one more turn; then scores (with bonuses)', () => {
  const s = setup();
  s.g.grids[s.ps[0].id] = slots([3, 3, 8, 4, 3, 3, 8, 5], [true, true, true, true, true, true, true, false]);   // 3s in columns 1 and 2, 8s in column 3: bonus -10
  s.g.grids[s.ps[1].id] = slots([1, 2, 3, 4, 5, 6, 7, 8], [true, true, false, false, false, false, false, false]);
  s.g.grids[s.ps[2].id] = slots([6, 6, 2, 1, 5, 2, 4, 9], [true, true, false, false, false, false, false, false]);
  s.g.turn = 0; s.g.held = null;
  s.msg(s.ps[0], { t: 'take', from: 'deck' });
  s.msg(s.ps[0], { t: 'discard-flip', slot: 7 });          // the last card goes face up: P1 has finished
  assert.equal(s.g.finisher, 0);
  assert.equal(s.g.phase, 'playing');
  assert.match(s.g.last.text, /everyone else gets one more turn/);
  s.msg(s.ps[1], { t: 'take', from: 'deck' }); s.msg(s.ps[1], { t: 'discard-flip', slot: 2 });
  assert.equal(s.g.phase, 'playing');
  s.msg(s.ps[2], { t: 'take', from: 'deck' }); s.msg(s.ps[2], { t: 'discard-flip', slot: 2 });
  assert.equal(s.g.phase, 'holeover');
  const v = s.g.publicView();
  for (const pl of v.players) for (const slot of pl.grid) assert.equal(slot.up, true, 'everything is turned over at the end of the hole');
  assert.equal(v.players[0].scores.length, 1);
  assert.equal(v.players[0].total, holeScore(s.g.grids[s.ps[0].id]));
  assert.equal(v.players[1].total, holeScore(s.g.grids[s.ps[1].id]));
  assert.throws(() => s.msg(s.ps[0], { t: 'take', from: 'deck' }), /no hole to play/);
});

test('replacing a face-up card with the last card face down also ends the hole for that player', () => {
  const s = setup();
  s.g.grids[s.ps[0].id] = slots([3, 3, 8, 4, 9, 8, 5, 2], [true, true, true, true, true, true, true, false]);
  s.g.turn = 0; s.g.held = null;
  s.msg(s.ps[0], { t: 'take', from: 'deck' });
  s.msg(s.ps[0], { t: 'swap', slot: 7 });                  // replacing the last face-down card
  assert.equal(s.g.finisher, 0);
});

test('next hole: new deal, the next player starts; nine holes then the lowest total wins, and play again resets', () => {
  const s = setup();
  const finishHole = () => {
    s.g.phase = 'playing';
    for (const p of s.ps) s.g.grids[p.id] = slots([2, 9, 5, 4, 1, 7, 3, 8], true);
    s.g.grids[s.ps[2].id] = slots([2, 2, 5, 5, 1, 1, 3, 3], true);    // P3 scores a great hole every time
    s.g.grids[s.ps[0].id][0].up = false;
    s.g.turn = 0; s.g.held = null; s.g.finisher = null;
    s.g.draw = buildDeck().slice(0, 30); s.g.discard = [{ id: 999, value: 3 }];
    s.msg(s.ps[0], { t: 'take', from: 'deck' });
    s.msg(s.ps[0], { t: 'discard-flip', slot: 0 });
    s.msg(s.ps[1], { t: 'take', from: 'deck' }); s.msg(s.ps[1], { t: 'swap', slot: 0 });
    s.msg(s.ps[2], { t: 'take', from: 'deck' }); s.msg(s.ps[2], { t: 'swap', slot: 0 });
  };
  for (let hole = 1; hole <= HOLES; hole++) {
    assert.equal(s.g.hole, hole);
    finishHole();
    assert.equal(s.g.phase, 'holeover');
    s.msg(s.ps[1], { t: 'next-hole' });
    if (hole < HOLES) { assert.equal(s.g.phase, 'playing'); assert.equal(s.g.turn, hole % 3, 'the starter rotates'); for (const p of s.ps) for (const sl of s.g.grids[p.id]) assert.equal(sl.up, false); for (const p of s.ps) { s.msg(p, { t: 'flip', slot: 0 }); s.msg(p, { t: 'flip', slot: 1 }); } }
  }
  const v = s.g.publicView();
  assert.equal(v.phase, 'over');
  assert.equal(v.players[0].scores.length, HOLES);
  assert.deepEqual(v.winners, [s.ps[2].id]);
  assert.match(v.lineText.text, /P3 wins/);
  assert.equal(v.players[2].wins, 1);
  assert.throws(() => s.msg(s.ps[0], { t: 'next-hole' }), /not over yet/);
  s.msg(s.ps[0], { t: 'play-again' });
  const w = s.g.publicView();
  assert.equal(w.phase, 'playing');
  assert.equal(w.hole, 1);
  assert.equal(w.players[2].total, 0);
  assert.equal(w.players[2].wins, 1, 'wins carry over');
  assert.throws(() => s.msg(s.ps[0], { t: 'play-again' }), /not over/);
});

test('an away player is skipped by anyone else: a card is turned over for them and the turn moves on', () => {
  const s = setup();
  assert.equal(s.view(s.ps[1]).me.canSkipAway, false);
  s.room.setConnected(s.ps[0].id, false);
  assert.equal(s.view(s.ps[1]).me.canSkipAway, true);
  assert.throws(() => s.msg(s.ps[0], { t: 'skip-away' }), /your own turn/);
  const before = s.g.grids[s.ps[0].id].filter((x) => x.up).length;
  s.msg(s.ps[1], { t: 'skip-away' });
  assert.equal(s.g.grids[s.ps[0].id].filter((x) => x.up).length, before + 1);
  assert.equal(s.g.turn, 1);
  assert.throws(() => s.msg(s.ps[0], { t: 'skip-away' }), /still here|your own/);
  // Skipping someone who never did their opening flips turns two cards over for them.
  const t = setup({ open: false });
  t.msg(t.ps[0], { t: 'flip', slot: 0 }); t.msg(t.ps[0], { t: 'flip', slot: 1 });
  t.msg(t.ps[1], { t: 'flip', slot: 0 }); t.msg(t.ps[1], { t: 'flip', slot: 1 });
  t.room.setConnected(t.ps[2].id, false);
  assert.equal(t.view(t.ps[0]).me.canSkipAway, true);
  t.msg(t.ps[0], { t: 'skip-away' });
  assert.equal(t.g.publicView().opened, true);
});

test('2 to 6 players; start needs two; ending goes back to the lobby; nobody removed mid-game; save and restore', () => {
  const one = new Room({ games: { cardgolf }, now: () => 1000, random: () => 0.41 });
  one.chooseGame('cardgolf');
  const p = one.join({ name: 'Solo' });
  assert.throws(() => one.playerMessage(p.id, { t: 'start' }), /at least 2/);
  const s = setup({ players: 6 });
  assert.throws(() => s.room.join({ name: 'P7' }), /full/);
  assert.throws(() => s.room.removePlayer(s.ps[0].id), /before the game starts/);
  s.msg(s.ps[0], { t: 'take', from: 'deck' });
  const saved = JSON.parse(JSON.stringify(s.g));
  const room2 = new Room({ games: { cardgolf }, now: () => 1000, random: () => 0.41 });
  room2.chooseGame('cardgolf');
  for (const pl of s.ps) room2.players.push({ ...pl });
  room2.game.restore(saved);
  const noConn = (v) => v.players.map(({ connected, ...rest }) => rest);
  assert.deepEqual(noConn(room2.game.publicView()), noConn(s.g.publicView()));
  assert.deepEqual(room2.game.publicView().held, s.g.publicView().held);
  s.msg(s.ps[3], { t: 'end-game' });
  assert.equal(s.g.publicView().phase, 'lobby');
  s.room.setHosts(1);
  s.room.act('start');
  assert.equal(s.g.phase, 'playing');
});
