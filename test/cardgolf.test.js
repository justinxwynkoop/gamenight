import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../room.js';
import cardgolf from '../games/cardgolf/index.js';
import { buildDeck, holeScore, visibleScore, HOLES } from '../games/cardgolf/game.js';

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
const slots = (vals, up = true) => vals.map((value, i) => ({ card: { id: 900 + i, value }, up: Array.isArray(up) ? up[i] : up }));
const mover = (s) => s.ps[s.g.turn];

test('the deck has 108 cards: 0 to 12 eight times each and four Hole-in-One cards worth -5', () => {
  const d = buildDeck();
  assert.equal(d.length, 108);
  assert.equal(d.filter((c) => c.value === -5).length, 4);
  assert.equal(d.filter((c) => c.value === 7).length, 8);
  assert.equal(new Set(d.map((c) => c.id)).size, 108);
});

test('scoring: a column of two equal numbers is worth nothing, everything else is face value', () => {
  assert.equal(holeScore(slots([5, 7, 2, 9, 7, 3])), 5 + 9 + 2 + 3);   // column 1 (7,7) cancels
  assert.equal(holeScore(slots([4, 4, 6, 4, 4, 6])), 0, 'three matched columns');
  assert.equal(holeScore(slots([-5, 0, 12, 1, 2, 12])), -5 + 1 + 0 + 2 + 0, 'columns (-5,1) (0,2) (12,12)');
  // The score the table can see: only face-up cards, and a column only cancels when both halves are up.
  assert.equal(visibleScore(slots([5, 7, 2, 9, 7, 3], [true, true, false, true, true, false])), 5 + 9 + 0);
  assert.equal(visibleScore(slots([5, 7, 2, 5, 7, 3], [true, false, false, true, false, false])), 0);
});

test('dealing: six cards each face down, a discard to start, nobody can see a face-down card', () => {
  const s = setup({ open: false });
  for (const p of s.ps) assert.equal(s.g.grids[p.id].length, 6);
  assert.equal(s.g.draw.length + s.g.discard.length + 18, 108);
  const v = s.g.publicView();
  assert.equal(v.phase, 'playing');
  assert.equal(v.opened, false);
  assert.equal(v.turn, null, 'no turns until everyone has flipped two');
  for (const pl of v.players) for (const slot of pl.grid) assert.deepEqual(slot, { up: false, value: null });
  assert.ok(Number.isInteger(v.discardTop));
});

test('opening flips: two cards each, in any order; then play starts with the first player', () => {
  const s = setup({ open: false });
  s.msg(s.ps[1], { t: 'flip', slot: 2 });
  assert.throws(() => s.msg(s.ps[1], { t: 'flip', slot: 2 }), /already face up/);
  assert.throws(() => s.msg(s.ps[1], { t: 'flip', slot: 9 }), /one of your six/);
  assert.throws(() => s.msg(s.ps[0], { t: 'take', from: 'deck' }), /turns over two cards first/);
  s.msg(s.ps[1], { t: 'flip', slot: 4 });
  assert.throws(() => s.msg(s.ps[1], { t: 'flip', slot: 5 }), /already turned over two/);
  assert.equal(s.view(s.ps[1]).me.needFlips, 0);
  assert.equal(s.view(s.ps[0]).me.needFlips, 2);
  assert.equal(s.g.publicView().players[1].grid[2].up, true);
  s.msg(s.ps[0], { t: 'flip', slot: 0 }); s.msg(s.ps[0], { t: 'flip', slot: 1 });
  s.msg(s.ps[2], { t: 'flip', slot: 0 }); s.msg(s.ps[2], { t: 'flip', slot: 1 });
  assert.equal(s.g.publicView().turn, 0);
});

test('a turn: take from the deck and swap, or discard it and flip a face-down card; the discard pile must be swapped in', () => {
  const s = setup();
  const p = s.ps[0];
  assert.throws(() => s.msg(s.ps[1], { t: 'take', from: 'deck' }), /not your turn/);
  assert.throws(() => s.msg(p, { t: 'swap', slot: 0 }), /Take a card first/);
  const topBefore = s.g.discard[s.g.discard.length - 1];
  s.msg(p, { t: 'take', from: 'discard' });
  assert.deepEqual(s.g.publicView().held, { value: topBefore.value, from: 'discard' });
  assert.throws(() => s.msg(p, { t: 'take', from: 'deck' }), /already took a card/);
  assert.throws(() => s.msg(p, { t: 'discard-flip', slot: 2 }), /has to be swapped in/);
  const oldValue = s.g.grids[p.id][3].card.value;
  s.msg(p, { t: 'swap', slot: 3 });
  assert.equal(s.g.grids[p.id][3].up, true);
  assert.equal(s.g.grids[p.id][3].card.id, topBefore.id);
  assert.equal(s.g.publicView().discardTop, oldValue, 'the replaced card is on the discard pile');
  assert.equal(s.g.turn, 1);
  const q = s.ps[1];
  s.msg(q, { t: 'take', from: 'deck' });
  assert.throws(() => s.msg(q, { t: 'discard-flip', slot: 0 }), /face down/);
  const heldCard = s.g.held.card;
  s.msg(q, { t: 'discard-flip', slot: 2 });
  assert.equal(s.g.grids[q.id][2].up, true);
  assert.equal(s.g.discard[s.g.discard.length - 1].id, heldCard.id);
  assert.equal(s.g.turn, 2);
});

test('the hole ends when someone turns their last card over and everyone else has had one more turn; then scores', () => {
  const s = setup();
  // Rig: everyone but P1 has plenty face down; P1 has one card left face down.
  s.g.grids[s.ps[0].id] = slots([3, 3, 8, 4, 9, 8], [true, true, true, true, true, false]);
  s.g.grids[s.ps[1].id] = slots([1, 2, 3, 4, 5, 6], [true, true, false, false, false, false]);
  s.g.grids[s.ps[2].id] = slots([6, 6, 2, 1, 5, 2], [true, true, false, false, false, false]);
  s.g.turn = 0; s.g.held = null;
  s.msg(s.ps[0], { t: 'take', from: 'deck' });
  s.msg(s.ps[0], { t: 'discard-flip', slot: 5 });          // the last card goes face up: P1 has finished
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

test('next hole: new deal, the next player starts; nine holes then the lowest total wins, and play again resets', () => {
  const s = setup();
  const finishHole = () => {
    s.g.phase = 'playing';
    for (const p of s.ps) s.g.grids[p.id] = slots([2, 9, 5, 4, 1, 7], true);
    s.g.grids[s.ps[2].id] = slots([2, 2, 5, 5, 1, 1], true);    // P3 scores 0 every hole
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
