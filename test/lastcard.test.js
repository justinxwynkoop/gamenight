import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../room.js';
import lastcard from '../games/lastcard/index.js';
import { buildDeck, canPlay, HAND } from '../games/lastcard/game.js';

function setup({ players = 3, start = true } = {}) {
  const room = new Room({ games: { lastcard }, now: () => 1000, random: () => 0.37 });
  room.chooseGame('lastcard');
  const ps = Array.from({ length: players }, (_, i) => room.join({ name: `P${i + 1}` }));
  for (const p of ps) room.setConnected(p.id, true);
  const g = room.game;
  const msg = (p, m) => room.playerMessage(p.id, m);
  const view = (p) => room.playerView(p.id).game;
  if (start) msg(ps[0], { t: 'start' });
  return { room, g, ps, msg, view };
}
let nextId = 1000;
const card = (color, kind) => ({ id: nextId++, color, kind });
/** Rig the table: set each hand, the top card (and current colour) and whose turn it is. */
function rig(s, { hands = [], top = card('red', '5'), turn = 0, color = null, dir = 1 }) {
  s.ps.forEach((p, i) => { s.g.hands[p.id] = hands[i] ?? [card('blue', '9'), card('blue', '8'), card('green', '1')]; });
  s.g.discard = [top]; s.g.color = color ?? top.color; s.g.turn = turn; s.g.dir = dir; s.g.drew = null; s.g.catchable = null; s.g.called = {};
  if (s.g.draw.length < 20) s.g.draw = buildDeck().slice(0, 40);
}

test('the deck has 108 cards, and everyone is dealt seven', () => {
  const d = buildDeck();
  assert.equal(d.length, 108);
  assert.equal(d.filter((c) => c.kind === 'wild4').length, 4);
  assert.equal(d.filter((c) => c.color === 'red' && c.kind === '0').length, 1);
  assert.equal(d.filter((c) => c.color === 'blue' && c.kind === 'draw2').length, 2);
  assert.equal(new Set(d.map((c) => c.id)).size, 108);
  const s = setup();
  for (const p of s.ps) assert.equal(s.g.hands[p.id].length, HAND);
  assert.match(s.g.discard[0].kind, /^[0-9]$/, 'the first card up is a number card');
  assert.equal(s.g.draw.length + s.g.discard.length + 3 * HAND, 108);
});

test('a card matches by colour or by number, a wild always, a Wild Draw Four only with no card of the colour', () => {
  const top = card('red', '5');
  const hand = [card('blue', '5'), card('red', 'skip'), card('green', '2'), card('wild', 'wild4')];
  assert.equal(canPlay(hand[0], top, 'red', hand), true, 'same number');
  assert.equal(canPlay(hand[1], top, 'red', hand), true, 'same colour');
  assert.equal(canPlay(hand[2], top, 'red', hand), false);
  assert.equal(canPlay(hand[3], top, 'red', hand), false, 'holding a red card');
  assert.equal(canPlay(hand[3], top, 'red', [hand[2], hand[3]]), true, 'no red card');
  assert.equal(canPlay(card('wild', 'wild'), top, 'red', hand), true);
});

test('only the player to move can act; secrets stay secret; a wrong card is refused', () => {
  const s = setup();
  rig(s, { hands: [[card('red', '7'), card('blue', '3')], [card('green', '1'), card('red', '2')], [card('red', '4'), card('blue', '4')]] });
  const mine = s.g.hands[s.ps[0].id];
  assert.throws(() => s.msg(s.ps[1], { t: 'play', card: s.g.hands[s.ps[1].id][1].id }), /not your move/);
  assert.throws(() => s.msg(s.ps[0], { t: 'play', card: mine[1].id }), /does not match/);
  assert.throws(() => s.msg(s.ps[0], { t: 'play', card: 99999 }), /not in your hand/);
  const pv = JSON.stringify(s.g.publicView());
  for (const p of s.ps) for (const c of s.g.hands[p.id]) assert.ok(!pv.includes(`"id":${c.id},"color"`), 'no card of any hand appears in the shared view');
  assert.equal(s.g.publicView().players[0].cards, 2);
  assert.equal(s.view(s.ps[0]).me.hand.length, 2);
  assert.equal(s.view(s.ps[1]).me.hand.length, 2);
  assert.equal(s.view(s.ps[0]).hands, undefined, 'no hands in the shared view');
  assert.deepEqual(s.view(s.ps[0]).me.playable, [mine[0].id]);
  s.msg(s.ps[0], { t: 'play', card: mine[0].id });
  assert.equal(s.g.turn, 1);
  assert.equal(s.g.publicView().top.kind, '7');
});

test('Skip, Reverse and Draw Two; two players: Reverse acts like Skip', () => {
  const s = setup({ players: 4 });
  rig(s, { hands: [[card('red', 'skip'), card('red', '1'), card('red', '2')], [], [], []] });
  s.msg(s.ps[0], { t: 'play', card: s.g.hands[s.ps[0].id][0].id });
  assert.equal(s.g.turn, 2, 'the next player is skipped');
  rig(s, { hands: [[card('red', 'reverse'), card('red', '1'), card('red', '2')]], turn: 0 });
  s.msg(s.ps[0], { t: 'play', card: s.g.hands[s.ps[0].id][0].id });
  assert.equal(s.g.dir, -1);
  assert.equal(s.g.turn, 3, 'the order reverses: the last player moves');
  rig(s, { hands: [[card('red', 'draw2'), card('red', '1'), card('red', '2')]], turn: 0 });
  const before = s.g.hands[s.ps[1].id].length;
  s.msg(s.ps[0], { t: 'play', card: s.g.hands[s.ps[0].id][0].id });
  assert.equal(s.g.hands[s.ps[1].id].length, before + 2);
  assert.equal(s.g.turn, 2, 'and loses the turn');
  const two = setup({ players: 2 });
  rig(two, { hands: [[card('red', 'reverse'), card('red', '1'), card('red', '2')]], turn: 0 });
  two.msg(two.ps[0], { t: 'play', card: two.g.hands[two.ps[0].id][0].id });
  assert.equal(two.g.turn, 0, 'with two players Reverse gives the same player another go');
});

test('Wild needs a colour; Wild Draw Four makes the next player draw four; it is refused while you hold the colour', () => {
  const s = setup();
  rig(s, { hands: [[card('wild', 'wild'), card('red', '1'), card('red', '2')]] });
  const w = s.g.hands[s.ps[0].id][0];
  assert.throws(() => s.msg(s.ps[0], { t: 'play', card: w.id }), /Pick a colour/);
  assert.throws(() => s.msg(s.ps[0], { t: 'play', card: w.id, color: 'purple' }), /Pick a colour/);
  s.msg(s.ps[0], { t: 'play', card: w.id, color: 'green' });
  assert.equal(s.g.color, 'green');
  assert.equal(s.g.publicView().color, 'green');
  rig(s, { hands: [[card('wild', 'wild4'), card('red', '1'), card('red', '2')]] });
  assert.throws(() => s.msg(s.ps[0], { t: 'play', card: s.g.hands[s.ps[0].id][0].id, color: 'blue' }), /no card of the current colour/);
  rig(s, { hands: [[card('wild', 'wild4'), card('blue', '1'), card('green', '2')]] });
  const before = s.g.hands[s.ps[1].id].length;
  s.msg(s.ps[0], { t: 'play', card: s.g.hands[s.ps[0].id][0].id, color: 'blue' });
  assert.equal(s.g.hands[s.ps[1].id].length, before + 4);
  assert.equal(s.g.turn, 2);
});

test('drawing: an unplayable card ends the turn, a playable one can be played or kept (pass)', () => {
  const s = setup();
  rig(s, { hands: [[card('blue', '1'), card('blue', '2'), card('blue', '3')]] });
  s.g.draw = [card('green', '9'), card('green', '8')];       // the next draw cannot be played on red 5
  s.msg(s.ps[0], { t: 'draw' });
  assert.equal(s.g.hands[s.ps[0].id].length, 4);
  assert.equal(s.g.turn, 1, 'unplayable: the turn passes');
  rig(s, { hands: [[card('blue', '1'), card('blue', '2'), card('blue', '3')]] });
  s.g.draw = [card('green', '9'), card('red', '8')];         // red 8 matches
  s.msg(s.ps[0], { t: 'draw' });
  assert.equal(s.g.turn, 0, 'playable: still your move');
  assert.throws(() => s.msg(s.ps[0], { t: 'draw' }), /already drew/);
  assert.throws(() => s.msg(s.ps[0], { t: 'play', card: s.g.hands[s.ps[0].id][0].id }), /play that one, or pass/);
  const v = s.view(s.ps[0]).me;
  assert.equal(v.canPass, true); assert.equal(v.canDraw, false); assert.equal(v.playable.length, 1);
  s.msg(s.ps[0], { t: 'pass' });
  assert.equal(s.g.turn, 1);
  assert.throws(() => s.msg(s.ps[1], { t: 'pass' }), /Draw a card first/);
});

test('an empty draw pile is made from the discards (the top card stays)', () => {
  const s = setup();
  rig(s, { hands: [[card('blue', '1'), card('blue', '2'), card('blue', '3')]] });
  s.g.draw = [];
  s.g.discard = [card('green', '1'), card('green', '2'), card('red', '5')];
  s.msg(s.ps[0], { t: 'draw' });
  assert.equal(s.g.hands[s.ps[0].id].length, 4);
  assert.equal(s.g.discard.length, 1);
  assert.equal(s.g.draw.length, 1);
});

test('down to one card without calling: anyone else can catch you (two cards drawn) until the next move', () => {
  const s = setup();
  rig(s, { hands: [[card('red', '7'), card('blue', '3')], [card('red', '1'), card('red', '2'), card('red', '3')], [card('red', '4'), card('blue', '4'), card('green', '4')]] });
  s.msg(s.ps[0], { t: 'play', card: s.g.hands[s.ps[0].id][0].id });
  assert.equal(s.g.catchable, s.ps[0].id);
  assert.equal(s.view(s.ps[1]).me.canCatch, true);
  assert.equal(s.view(s.ps[0]).me.canCatch, false);
  assert.equal(s.view(s.ps[0]).me.lastCardDue, true);
  assert.throws(() => s.msg(s.ps[0], { t: 'catch' }), /quicker/);
  s.msg(s.ps[2], { t: 'catch' });
  assert.equal(s.g.hands[s.ps[0].id].length, 3);
  assert.throws(() => s.msg(s.ps[1], { t: 'catch' }), /nobody to catch/);
  // Calling in time, with one card, keeps you safe; the next move closes the window.
  rig(s, { hands: [[card('red', '7'), card('blue', '3')], [card('red', '1'), card('red', '2'), card('red', '3')]] });
  s.msg(s.ps[0], { t: 'play', card: s.g.hands[s.ps[0].id][0].id });
  s.msg(s.ps[0], { t: 'call' });
  assert.equal(s.g.catchable, null);
  assert.equal(s.g.publicView().players[0].called, true);
  assert.equal(s.view(s.ps[0]).me.lastCardDue, false);
  rig(s, { hands: [[card('red', '7'), card('blue', '3')], [card('red', '1'), card('red', '2'), card('red', '3')]] });
  s.msg(s.ps[0], { t: 'play', card: s.g.hands[s.ps[0].id][0].id });
  s.msg(s.ps[1], { t: 'play', card: s.g.hands[s.ps[1].id][0].id });   // the next move: too late to catch
  assert.equal(s.g.catchable, null);
  assert.throws(() => s.msg(s.ps[2], { t: 'catch' }), /nobody to catch/);
});

test('calling Last card without being down to one card is a false alarm: you draw a card as a penalty', () => {
  const s = setup();
  rig(s, { hands: [[card('red', '7'), card('blue', '3')], [card('red', '1'), card('red', '2'), card('red', '3')]] });
  const before2 = s.g.hands[s.ps[0].id].length;
  s.msg(s.ps[0], { t: 'call' });                           // two cards: not yet
  assert.equal(s.g.hands[s.ps[0].id].length, before2 + 1);
  assert.match(s.g.publicView().last.text, /called Last card with 2 cards and draws one/);
  assert.equal(s.g.publicView().players[0].called, false);
  assert.equal(s.g.turn, 0, 'it does not cost them their turn');
  s.msg(s.ps[1], { t: 'call' });                           // three cards
  assert.equal(s.g.hands[s.ps[1].id].length, 4);
  // With exactly one card the call is right, and saying it twice does nothing more.
  rig(s, { hands: [[card('red', '7')]] });
  s.msg(s.ps[0], { t: 'call' });
  assert.equal(s.g.hands[s.ps[0].id].length, 1);
  assert.equal(s.g.publicView().players[0].called, true);
  s.msg(s.ps[0], { t: 'call' });
  assert.equal(s.g.hands[s.ps[0].id].length, 1);
});

test('a player who called with one card but has to draw must call again once they are back down to one', () => {
  const s = setup();
  rig(s, { hands: [[card('green', '2')], [card('red', '1'), card('red', '2'), card('red', '3')]] });
  s.msg(s.ps[0], { t: 'call' });
  assert.equal(s.g.publicView().players[0].called, true);
  s.g.draw = [card('green', '8'), card('red', '9')];        // the next draw (the last card) is a red 9: it matches the red 5 on top
  s.msg(s.ps[0], { t: 'draw' });
  assert.equal(s.g.hands[s.ps[0].id].length, 2);
  assert.equal(s.g.publicView().players[0].called, false, 'drawing cancels the call');
  assert.equal(s.g.turn, 0, 'the drawn card can be played');
  const drawn = s.g.hands[s.ps[0].id].find((c) => c.id === s.g.drew);
  s.msg(s.ps[0], { t: 'play', card: drawn.id });
  assert.equal(s.g.hands[s.ps[0].id].length, 1);
  assert.equal(s.g.catchable, s.ps[0].id, 'they are down to one and have not called again: anyone can catch them');
  assert.equal(s.view(s.ps[0]).me.lastCardDue, true);
  s.msg(s.ps[0], { t: 'call' });
  assert.equal(s.g.catchable, null);
});

test('the first to empty their hand wins; wins carry over; play again deals anew and rotates who starts', () => {
  const s = setup();
  rig(s, { hands: [[card('red', '7')]] });
  s.g.called[s.ps[0].id] = true;
  s.msg(s.ps[0], { t: 'play', card: s.g.hands[s.ps[0].id][0].id });
  let v = s.g.publicView();
  assert.equal(v.phase, 'over');
  assert.equal(v.winner, s.ps[0].id);
  assert.equal(v.players[0].wins, 1);
  assert.match(v.lineText.text, /P1 wins/);
  assert.throws(() => s.msg(s.ps[1], { t: 'draw' }), /no game to play/);
  assert.throws(() => s.msg(s.ps[0], { t: 'start' }), /already under way/);
});

test('play again deals new hands, the next player starts, and the wins stay', () => {
  const s = setup();
  rig(s, { hands: [[card('red', '7')]] });
  s.msg(s.ps[0], { t: 'play', card: s.g.hands[s.ps[0].id][0].id });
  s.msg(s.ps[2], { t: 'play-again' });
  assert.equal(s.g.phase, 'playing');
  assert.equal(s.g.turn, 1, 'the next player goes first');
  for (const p of s.ps) assert.equal(s.g.hands[p.id].length, HAND);
  assert.equal(s.g.publicView().players[0].wins, 1);
  assert.throws(() => s.msg(s.ps[0], { t: 'play-again' }), /not over/);
});

test('an away player can be skipped by anyone else: they draw a card and lose the turn', () => {
  const s = setup();
  rig(s, {});
  assert.equal(s.view(s.ps[1]).me.canSkipAway, false);
  s.room.setConnected(s.ps[0].id, false);
  assert.equal(s.view(s.ps[1]).me.canSkipAway, true);
  assert.throws(() => s.msg(s.ps[0], { t: 'skip-away' }), /your own move/);
  const before = s.g.hands[s.ps[0].id].length;
  s.msg(s.ps[1], { t: 'skip-away' });
  assert.equal(s.g.hands[s.ps[0].id].length, before + 1);
  assert.equal(s.g.turn, 1);
  assert.throws(() => s.msg(s.ps[0], { t: 'skip-away' }), /still here|your own/);
});

test('2 to 10 players; start needs two; ending goes back to the lobby; nobody removed mid-game; save and restore', () => {
  const one = setup({ players: 1, start: false });
  assert.throws(() => one.msg(one.ps[0], { t: 'start' }), /at least 2/);
  const s = setup({ players: 10 });
  assert.throws(() => s.room.join({ name: 'P11' }), /full/);
  assert.throws(() => s.room.removePlayer(s.ps[0].id), /before the game starts/);
  const saved = JSON.parse(JSON.stringify(s.g));
  const room2 = new Room({ games: { lastcard }, now: () => 1000, random: () => 0.37 });
  room2.chooseGame('lastcard');
  for (const p of s.ps) room2.players.push({ ...p });
  room2.game.restore(saved);
  assert.deepEqual(room2.game.hands, s.g.hands);
  assert.deepEqual(room2.game.publicView().top, s.g.publicView().top);
  s.msg(s.ps[4], { t: 'end-game' });
  assert.equal(s.g.publicView().phase, 'lobby');
  s.room.setHosts(1);
  s.room.act('start');
  assert.equal(s.g.phase, 'playing');
});
