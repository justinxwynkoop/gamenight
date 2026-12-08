import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../room.js';
import { GAMES } from '../games/index.js';
import { CARDS, COUNT, RANGE } from '../games/clue/cards.js';

function lcg(seed = 11) { let n = seed; return () => { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648; }; }

function setup({ players = 3, seed = 11 } = {}) {
  const room = new Room({ games: GAMES, now: () => 1000, random: lcg(seed) });
  room.chooseGame('clue');
  const ps = Array.from({ length: players }, (_, i) => room.join({ name: `P${i + 1}` }));
  for (const p of ps) room.setConnected(p.id, true);
  const g = room.game;
  const msg = (p, m) => room.playerMessage(p.id, m);
  const view = (p) => room.playerView(p.id).game;
  return { room, g, ps, msg, view };
}
/** Start, then fix the case and the hands so a scenario is known: solution Teal, Cricket Bat, Greenhouse (0, 6, 12). */
function rigged(hands, players = hands.length) {
  const s = setup({ players });
  s.msg(s.ps[0], { t: 'start' });
  s.g.solution = [0, 6, 12];
  s.g.hands = hands.map((h) => [...h]);
  return s;
}

test('the cards are 21 original ones: six suspects, six weapons, nine rooms', () => {
  assert.equal(COUNT, 21);
  assert.equal(new Set(CARDS.map((c) => c.name)).size, 21);
  CARDS.forEach((c, i) => assert.equal(c.id, i));
  for (const [kind, [a, b]] of Object.entries(RANGE)) for (let i = a; i < b; i += 1) assert.equal(CARDS[i].kind, kind);
  assert.deepEqual(Object.values(RANGE).map(([a, b]) => b - a), [6, 6, 9]);
});

test('three to six players: fewer cannot start, a seventh cannot join, anyone can start', () => {
  const s = setup({ players: 2 });
  assert.throws(() => s.msg(s.ps[0], { t: 'start' }), /at least 3 players/);
  const more = Array.from({ length: 4 }, (_, i) => s.room.join({ name: `Q${i}` }));
  assert.equal(s.room.players.length, 6);
  assert.throws(() => s.room.join({ name: 'Seven' }));
  s.msg(more[1], { t: 'start' });
  assert.equal(s.g.phase, 'playing');
  assert.equal(s.g.turn, 0);
});

test('the deal: a solution of each kind, every other card in exactly one hand, hands within one card of each other', () => {
  for (const players of [3, 4, 5, 6]) {
    const s = setup({ players, seed: 5 + players });
    s.msg(s.ps[0], { t: 'start' });
    const [su, we, ro] = s.g.solution;
    assert.equal(CARDS[su].kind, 'suspect'); assert.equal(CARDS[we].kind, 'weapon'); assert.equal(CARDS[ro].kind, 'room');
    const dealt = s.g.hands.flat();
    assert.equal(dealt.length, 18);
    assert.equal(new Set([...dealt, ...s.g.solution]).size, 21, 'every card is somewhere, once');
    const sizes = s.g.hands.map((h) => h.length);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, `${players} players: ${sizes}`);
  }
});

test('the solution and the other hands are never in a view they should not be in', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  const pub = s.room.publicView().game;
  assert.equal(pub.solution, null);
  assert.ok(!('hand' in pub) && !('hands' in pub));
  assert.deepEqual(pub.players.map((p) => p.cards), s.g.hands.map((h) => h.length), 'only how many cards each holds');
  for (const p of s.ps) {
    const v = s.view(p);
    assert.deepEqual(v.me.hand, s.g.hands[s.ps.indexOf(p)]);
    assert.equal(v.solution, null);
    const text = JSON.stringify(v);
    const other = s.g.hands[(s.ps.indexOf(p) + 1) % 3];
    assert.ok(!text.includes(`"hands"`), 'no hands array in a phone view');
    assert.ok(other.length && !text.includes(`"hand":[${other.join(',')}]`));
  }
});

test('a suggestion goes round the table: players who cannot show are skipped, one who can must show a card only the asker sees', () => {
  const s = rigged([[1], [2, 7], [8, 13]]);
  s.msg(s.ps[0], { t: 'suggest', suspect: 2, weapon: 7, room: 13 });
  // P2 holds two of the three cards: it has to choose which to show.
  assert.equal(s.g.stage, 'waiting');
  assert.equal(s.view(s.ps[1]).me.mustShow.options.length, 2);
  assert.deepEqual(s.view(s.ps[1]).me.mustShow.options, [2, 7]);
  assert.equal(s.view(s.ps[2]).me.mustShow, null);
  assert.equal(s.view(s.ps[0]).me.mustShow, null);
  assert.throws(() => s.msg(s.ps[2], { t: 'show', id: 13 }), /do not have to show/);
  assert.throws(() => s.msg(s.ps[1], { t: 'show', id: 13 }), /one of the cards that fit/);
  assert.throws(() => s.msg(s.ps[0], { t: 'end-turn' }), /Wait for the card/);
  s.msg(s.ps[1], { t: 'show', id: 7 });
  assert.equal(s.g.stage, 'done');
  assert.deepEqual(s.view(s.ps[0]).me.seen, [{ n: 1, by: 1, card: 7 }]);
  assert.deepEqual(s.view(s.ps[1]).me.seen, []);
  assert.deepEqual(s.view(s.ps[2]).me.seen, []);
  const pub = s.room.publicView().game;
  assert.deepEqual(pub.log, [{ kind: 'suggest', n: 1, seat: 0, cards: [2, 7, 13], passed: [], shownBy: 1 }]);
  assert.ok(!JSON.stringify(pub).includes('"card":7'), 'the shown card is not public');
  assert.match(pub.lineText.text, /P2 showed P1 a card/);
  assert.equal(s.view(s.ps[0]).me.notes[7], 1, 'a card you have seen is ruled out in your notebook');
});

test('a player with exactly one fitting card shows it at once; a player with none is passed; nobody can show', () => {
  const s = rigged([[1], [2], [8, 13]]);
  s.msg(s.ps[0], { t: 'suggest', suspect: 4, weapon: 8, room: 14 });
  assert.equal(s.g.stage, 'done', 'P3 had only the Golden Trumpet: no choice to make');
  assert.deepEqual(s.view(s.ps[0]).me.seen, [{ n: 1, by: 2, card: 8 }]);
  assert.deepEqual(s.g.log[0].passed, [1], 'P2 could not show');
  s.msg(s.ps[0], { t: 'end-turn' });
  s.msg(s.ps[1], { t: 'suggest', suspect: 3, weapon: 9, room: 14 });
  assert.equal(s.g.stage, 'done');
  assert.equal(s.g.log[1].shownBy, null);
  assert.deepEqual(s.g.log[1].passed, [2, 0]);
  assert.match(s.room.publicView().game.lineText.text, /Nobody could show/);
});

test('the turn rules: one suggestion a turn, only on your turn, and the turn passes on', () => {
  const s = rigged([[1], [2], [8]]);
  assert.throws(() => s.msg(s.ps[1], { t: 'suggest', suspect: 2, weapon: 7, room: 13 }), /not your turn/);
  assert.throws(() => s.msg(s.ps[0], { t: 'suggest', suspect: 6, weapon: 7, room: 13 }), /not a suspect/);
  assert.throws(() => s.msg(s.ps[0], { t: 'suggest', suspect: 2, weapon: 7 }), /not a room|Pick|not a card/);
  assert.throws(() => s.msg(s.ps[0], { t: 'suggest', suspect: 2, weapon: 99, room: 13 }), /not a card/);
  s.msg(s.ps[0], { t: 'suggest', suspect: 3, weapon: 9, room: 14 });
  assert.throws(() => s.msg(s.ps[0], { t: 'suggest', suspect: 3, weapon: 9, room: 14 }), /already made your suggestion/);
  assert.equal(s.view(s.ps[0]).me.canSuggest, false);
  assert.equal(s.view(s.ps[0]).me.canAccuse, true);
  s.msg(s.ps[0], { t: 'end-turn' });
  assert.equal(s.g.turn, 1);
  assert.equal(s.view(s.ps[1]).me.canSuggest, true);
  assert.equal(s.g.stage, 'ask');
});

test('a player who is away can be skipped over: their first matching card is shown for them', () => {
  const s = rigged([[1], [2, 7], [8]]);
  s.msg(s.ps[0], { t: 'suggest', suspect: 2, weapon: 7, room: 13 });
  assert.throws(() => s.g.act('autoShow'), /still here/);
  s.room.setConnected(s.ps[1].id, false);
  s.g.act('autoShow');
  assert.equal(s.g.stage, 'done');
  assert.deepEqual(s.view(s.ps[0]).me.seen, [{ n: 1, by: 1, card: 2 }]);
  assert.throws(() => s.g.act('autoShow'), /Nobody has to show/);
});

test('the notebook is private, kept by the game, and cycles blank, ruled out, maybe', () => {
  const s = rigged([[1], [2], [8]]);
  s.msg(s.ps[1], { t: 'mark', id: 9 });
  s.msg(s.ps[1], { t: 'mark', id: 9 });
  s.msg(s.ps[1], { t: 'mark', id: 10, mark: 1 });
  assert.equal(s.view(s.ps[1]).me.notes[9], 2);
  assert.equal(s.view(s.ps[1]).me.notes[10], 1);
  assert.equal(s.view(s.ps[0]).me.notes[9], 0);
  assert.ok(!JSON.stringify(s.room.publicView().game).includes('notes'));
  s.msg(s.ps[1], { t: 'mark', id: 9 });
  assert.equal(s.view(s.ps[1]).me.notes[9], 0);
  assert.throws(() => s.msg(s.ps[1], { t: 'mark', id: 9, mark: 5 }), /not a mark/);
  s.msg(s.ps[1], { t: 'clear-notes' });
  assert.equal(s.view(s.ps[1]).me.notes.every((m) => m === 0), true);
});

test('a right accusation wins and opens the case file; the rematch is dealt again and the next player moves first', () => {
  const s = rigged([[1], [2], [8]]);
  s.msg(s.ps[0], { t: 'accuse', suspect: 0, weapon: 6, room: 12 });
  assert.equal(s.g.phase, 'over');
  assert.equal(s.g.winner, 0);
  const pub = s.room.publicView().game;
  assert.deepEqual(pub.solution, [0, 6, 12]);
  assert.equal(pub.last.correct, true);
  assert.equal(pub.players[0].wins, 1);
  assert.match(pub.lineText.text, /P1 wins/);
  assert.match(pub.lineText.next, /Captain Teal, with the Cricket Bat, in the Greenhouse/);
  s.msg(s.ps[2], { t: 'play-again' });
  assert.equal(s.g.phase, 'playing');
  assert.equal(s.g.turn, 1, 'the next seat moves first in the rematch');
  assert.equal(s.g.log.length, 0);
  assert.equal(s.g.hands.flat().length, 18);
  assert.equal(s.room.publicView().game.players[0].wins, 1, 'wins carry over');
});

test('a wrong accusation puts you out (you still show cards); the last detective standing wins', () => {
  const s = rigged([[1, 7], [2], [8]]);
  s.msg(s.ps[0], { t: 'accuse', suspect: 1, weapon: 7, room: 13 });
  assert.equal(s.g.phase, 'playing');
  assert.equal(s.g.out[0], true);
  assert.equal(s.view(s.ps[0]).me.out, true);
  assert.equal(s.g.turn, 1, 'the turn moves on');
  assert.equal(s.room.publicView().game.players[0].out, true);
  assert.equal(s.g.log.at(-1).kind, 'accuse');
  // P1 is out but still shows cards when asked.
  s.msg(s.ps[1], { t: 'suggest', suspect: 3, weapon: 7, room: 14 });
  assert.deepEqual(s.g.log.at(-1).shownBy, 0, 'P1 shows the Garden Shears');
  s.msg(s.ps[1], { t: 'end-turn' });
  assert.equal(s.g.turn, 2);
  s.msg(s.ps[2], { t: 'end-turn' });
  assert.equal(s.g.turn, 1, 'an eliminated player is skipped');
  s.msg(s.ps[1], { t: 'accuse', suspect: 3, weapon: 7, room: 14 });
  assert.equal(s.g.phase, 'over');
  assert.equal(s.g.winner, 2, 'P3 is the only one left');
  assert.equal(s.room.publicView().game.last.byDefault, true);
  assert.match(s.room.publicView().game.lineText.next, /last detective/);
});

test('end game goes back to the lobby and clears the wins; nobody can be removed mid-game', () => {
  const s = rigged([[1], [2], [8]]);
  assert.ok(s.g.removeBlocked());
  s.msg(s.ps[0], { t: 'accuse', suspect: 0, weapon: 6, room: 12 });
  s.msg(s.ps[1], { t: 'end-game' });
  assert.equal(s.g.phase, 'lobby');
  assert.deepEqual(s.room.publicView().game.players.map((p) => p.wins), [0, 0, 0]);
  assert.equal(s.g.removeBlocked(), null);
});

test('a game survives being saved and restored, hands, notebook and the suggestion waiting included', () => {
  const s = rigged([[1], [2, 7], [8, 13]]);
  s.msg(s.ps[0], { t: 'mark', id: 4 });
  s.msg(s.ps[0], { t: 'suggest', suspect: 2, weapon: 7, room: 13 });
  const saved = JSON.parse(JSON.stringify(s.g.toJSON()));
  const s2 = setup();
  s2.g.restore(saved);
  assert.equal(s2.g.phase, 'playing');
  assert.deepEqual(s2.g.solution, [0, 6, 12]);
  assert.deepEqual(s2.g.hands, [[1], [2, 7], [8, 13]]);
  assert.equal(s2.g.notes[0][4], 1);
  assert.equal(s2.g.stage, 'waiting');
  s2.msg(s2.ps[1], { t: 'show', id: 2 });
  assert.equal(s2.g.stage, 'done');
  const broken = setup();
  broken.g.restore({ phase: 'playing', seats: ['a', 'b', 'c'], solution: [0, 6, 99] });
  assert.equal(broken.g.phase, 'lobby');
  const odd = setup();
  odd.g.restore({ phase: 'playing', seats: ['a', 'b', 'c'], solution: [0, 6, 12], hands: [[1], [2], [8]], stage: 'waiting', current: null, turn: 9 });
  assert.equal(odd.g.stage, 'ask');
  assert.equal(odd.g.turn, 0);
});
