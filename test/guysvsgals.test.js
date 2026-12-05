import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Room } from '../room.js';
import { GAMES } from '../games/index.js';
import { existsSync } from 'node:fs';
import { T, validateSet, SIDES, GREEN, CHALLENGES, DECK_ORDER, MOVE_SWAPS } from '../games/guysvsgals/game.js';

const SETS = Object.fromEntries(readdirSync('data/guysvsgals').filter((f) => f.endsWith('.json'))
  .map((f) => [f.slice(0, -5), JSON.parse(readFileSync(`data/guysvsgals/${f}`, 'utf8'))]));

/** A room with `guys` and `gals` players who have picked their sides. random() is fixed (the first card of a pile). */
function setup({ guys = 2, gals = 2, hosts = 0, sets = SETS } = {}) {
  let t = 1000;
  const room = new Room({
    games: GAMES, now: () => t, random: () => 0,
    loadContent: (g, id) => (g === 'guysvsgals' ? sets[id] ?? null : null),
    listContent: (g) => (g === 'guysvsgals' ? Object.entries(sets).map(([id, s]) => ({ id, title: s.title })) : []),
  });
  room.chooseGame('guysvsgals');
  const make = (n, side) => Array.from({ length: n }, (_, i) => {
    const p = room.join({ name: `${side}${i + 1}` });
    room.setConnected(p.id, true);
    room.playerMessage(p.id, { t: 'side', side });
    return p;
  });
  const G = make(guys, 'guys');
  const W = make(gals, 'gals');
  room.setHosts(hosts);
  const g = room.game;
  const wait = (ms) => { t += ms; room.tick(); };
  const msg = (p, m) => room.playerMessage(p.id, m);
  const view = (p) => room.playerView(p.id).game;
  const begin = () => msg(G[0], { t: 'start' });
  /** The player reading the card now. */
  const reader = () => [...G, ...W].find((p) => p.id === g.card.reader);
  /** The reader says right or wrong. */
  const judge = (right) => msg(reader(), { t: 'judge', right });
  /** Puts the trophy on a space (from the Gals' side: + toward the Gals) and deals a new card there. */
  const at = (pos) => { g.pos = pos; room.act('newCard'); };
  return { room, g, G, W, wait, msg, view, begin, reader, judge, at, now: () => t };
}

// A family's own set can still carry Our Lives cards (the shipped sets have none: Jason, "It's trivia").
const LIVES = [1, 2, 3, 4].map((n) => ({ q: `My pick number ${n} is:`, choices: ['This', 'That', 'The other'] }));
const HOME = { home: { ...SETS.family, title: 'Our own', guyStuff: { ...SETS.family.guyStuff, lives: LIVES }, galStuff: { ...SETS.family.galStuff, lives: LIVES } } };

test('the Family set is valid and has its decks for both sides, with their pictures', () => {
  for (const set of Object.values(SETS)) assert.equal(validateSet(set), true);
  const fam = SETS.family;
  for (const half of [fam.guyStuff, fam.galStuff]) {
    assert.ok(half.facts.length >= 110, 'facts');
    assert.ok(half.stuff.length >= 50, 'stuff');
    assert.ok(half.pics.length >= 60, 'pics');
    assert.equal(half.lives, undefined, 'no Our Lives: every card is trivia');
    assert.ok(half.moves.length >= 60, 'moves');
    for (const p of half.pics) {
      assert.ok(existsSync(`public/games/guysvsgals/pics/${p.img}.png`), p.img);
      assert.ok(existsSync(`tv-app/FamilyGameNight/Assets.xcassets/GvgPic-${p.img}.imageset/${p.img}.png`), p.img);
    }
  }
});

test('validateSet explains what is missing', () => {
  assert.throws(() => validateSet({ title: 'x' }), /Guy stuff/);
  const q = { q: 'Q?', a: 'A' };
  assert.equal(validateSet({ title: 'x', guyStuff: { facts: [q] }, galStuff: { stuff: [q] } }), true);
  assert.throws(() => validateSet({ title: 'x', guyStuff: { pics: [{ img: 'wrench', q: 'Q?', a: 'A' }] }, galStuff: { facts: [q] } }), /Our Facts or Our Stuff/);
  assert.throws(() => validateSet({ title: 'x', guyStuff: { facts: [{ q: 'Q?' }] }, galStuff: { facts: [q] } }), /write the answer/);
  assert.throws(() => validateSet({ title: 'x', guyStuff: { facts: [q], pics: [{ q: 'Q?', a: 'A' }] }, galStuff: { facts: [q] } }), /choose a picture/);
  assert.throws(() => validateSet({ title: 'x', guyStuff: { facts: [q], lives: [{ q: 'Me?', choices: ['a', 'b'] }] }, galStuff: { facts: [q] } }), /A, B and C/);
  assert.throws(() => validateSet({ title: 'x', guyStuff: { facts: [q], moves: [{ m: '' }] }, galStuff: { facts: [q] } }), /act out/);
});

test('always two teams, named and coloured for the sides, and given back when another game is chosen', () => {
  const { room, G, W } = setup();
  assert.equal(room.mode, 'teams');
  const names = room.teams.map((t) => t.name).sort();
  assert.deepEqual(names, ['Gals', 'Guys']);
  assert.equal(room.teams.find((t) => t.key === 'blue').color, SIDES.guys.color);
  for (const p of G) assert.equal(room.teams.find((t) => t.id === p.teamId).name, 'Guys');
  for (const p of W) assert.equal(room.teams.find((t) => t.id === p.teamId).name, 'Gals');
  room.chooseGame('feud');
  assert.deepEqual(room.teams.map((t) => t.name), ['Red', 'Blue']);
});

test('players pick their side; a team with nobody on it cannot start', () => {
  const { room, g, G, msg, view } = setup({ guys: 1, gals: 0 });
  assert.equal(view(G[0]).me.side, 'guys');
  assert.equal(view(G[0]).me.picked, true);
  assert.throws(() => msg(G[0], { t: 'start' }), /Gals need at least one player/);
  msg(G[0], { t: 'side', side: 'gals' });
  assert.equal(view(G[0]).me.side, 'gals');
  assert.equal(g.phase, 'lobby');
  assert.equal(room.inProgress(), false);
});

test('the Gals go first: a Guy reads them a guy-stuff card and judges it; the TV never sees the answer early', () => {
  const { room, g, G, W, begin, view, judge, wait } = setup();
  begin();
  assert.equal(g.phase, 'card');
  assert.equal(g.turn, 'gals');
  assert.equal(g.pos, 0);
  const tv = room.publicView().game;
  assert.equal(tv.card.deck, 'facts');
  assert.equal(tv.card.about, 'guys');
  assert.equal(tv.card.answer, undefined);
  assert.equal(tv.card.reader.id, G[0].id);
  assert.equal(view(G[0]).me.reader, true);
  assert.equal(view(G[0]).me.canJudge, true);
  assert.ok(view(G[0]).me.answer);
  assert.equal(view(G[1]).me.answer, undefined, 'only the reader holds the card: their teammates never see the answer');
  assert.equal(view(G[1]).me.canJudge, false);
  assert.equal(view(W[0]).me.answer, undefined);
  assert.equal(view(W[0]).me.canChallenge, true);
  assert.throws(() => room.playerMessage(W[0].id, { t: 'judge', right: true }), /reader judges/);
  assert.throws(() => room.playerMessage(G[1].id, { t: 'judge', right: true }), /reader judges/);
  // Right: one space toward the Gals, and they keep going.
  judge(true);
  assert.equal(g.phase, 'result');
  assert.equal(g.pos, 1);
  assert.ok(room.publicView().game.card.answer);
  wait(T.result);
  assert.equal(g.turn, 'gals');
  assert.equal(g.card.deck, 'stuff', 'the next space draws from Our Stuff');
  assert.equal(g.card.reader, G[1].id, 'readers take turns');
});

test('a wrong answer passes the turn and leaves the trophy; on the other side of START the spaces count the same', () => {
  const { g, G, W, begin, judge, wait } = setup();
  begin();
  judge(true); wait(T.result);   // +1
  judge(false); wait(T.result);
  assert.equal(g.pos, 1);
  assert.equal(g.turn, 'guys');
  assert.equal(g.card.about, 'gals');
  assert.equal(g.card.deck, 'stuff', 'one space from START, toward the Gals, is Our Stuff for the Guys too');
  assert.ok([W[0].id, W[1].id].includes(g.card.reader));
  judge(true); wait(T.result);
  judge(true); wait(T.result);
  assert.equal(g.pos, -1);
  assert.equal(g.card.deck, 'stuff');
  assert.ok(G.length);
});

test('the pace: a right answer is a quick beat and the same team plays on; a miss holds the answer up longer', () => {
  const { g, begin, judge, wait } = setup();
  begin();
  assert.ok(T.right < T.result);
  judge(true);
  wait(T.right);
  assert.equal(g.phase, 'card', 'straight on to the next card after a right answer');
  assert.equal(g.turn, 'gals');
  judge(false);
  wait(T.right);
  assert.equal(g.phase, 'result', 'a miss stays up long enough to read the answer');
  wait(T.result - T.right);
  assert.equal(g.phase, 'card');
  assert.equal(g.turn, 'guys');
});

test('the race pace: the next question on a card follows quickly; the end of a turn holds longer', () => {
  const { g, begin, judge, wait } = race();
  begin();
  judge(true);
  wait(T.right);
  assert.equal(g.phase, 'card');
  assert.equal(g.card.i, 1, 'the second question, straight away');
  judge(false);
  wait(T.right);
  assert.equal(g.phase, 'result');
  wait(T.result - T.right);
  assert.equal(g.turn, 'guys');
});

test('a right answer on your own green space wins the trophy; a new one starts on START with the other team', () => {
  const { room, g, begin, judge, wait, at } = setup();
  begin();
  at(GREEN);
  judge(true);
  assert.equal(g.result.trophy, 'gals');
  assert.equal(g.pos, GREEN);
  wait(T.result);
  assert.equal(g.phase, 'trophy');
  assert.equal(room.publicView().game.trophyWon, 'gals');
  assert.equal(room.teams.find((t) => t.key === 'red').score, 1);
  wait(T.trophy);
  assert.equal(g.phase, 'card');
  assert.equal(g.pos, 0);
  assert.equal(g.turn, 'guys');
  assert.equal(g.trophyN, 2);
});

test('first to three trophies wins (or one or two, if the host says so)', () => {
  const { room, g, begin, judge, wait, at } = setup();
  room.act('setTarget', { n: 2 });
  begin();
  for (let i = 0; i < 2; i++) {
    if (g.turn !== 'gals') { judge(false); wait(T.result); }
    at(GREEN);
    judge(true); wait(T.result); wait(T.trophy);
  }
  assert.equal(g.phase, 'gameover');
  assert.deepEqual(g.winners, ['gals']);
  assert.equal(room.publicView().game.line.text, 'The Gals win!');
});

test('a challenge: the readers’ team answers it themselves, without having seen the answer; the reader judges', () => {
  const { room, g, G, W, begin, msg, view, wait, judge } = setup();
  begin();
  msg(W[0], { t: 'challenge' });
  assert.equal(g.tokens.gals, CHALLENGES - 1);
  assert.equal(g.card.challenged, true);
  assert.equal(view(G[0]).me.canJudge, true, 'the reader still holds the card');
  assert.ok(view(G[0]).me.answer);
  assert.equal(view(G[1]).me.answer, undefined, 'the reader’s teammate answers it, and never saw the answer');
  for (const p of W) assert.equal(view(p).me.answer, undefined);
  assert.throws(() => msg(W[1], { t: 'judge', right: true }), /reader judges/);
  assert.throws(() => msg(W[0], { t: 'challenge' }), /already/);
  // The Guys miss: the trophy comes to the Gals, who keep playing.
  judge(false);
  assert.equal(g.pos, 1);
  wait(T.result);
  assert.equal(g.turn, 'gals');
  // The Guys get it: the trophy goes their way and it's their turn.
  msg(W[0], { t: 'challenge' });
  judge(true);
  assert.equal(g.pos, 0);
  wait(T.result);
  assert.equal(g.turn, 'guys');
  assert.equal(room.publicView().game.teams.find((t) => t.side === 'gals').challenges, CHALLENGES - 2);
});

test('if the reader wanders off, their teammates do NOT get the answer (a challenge could still come); on a challenge, the team that challenged judges', () => {
  const { room, g, G, W, begin, msg, view } = setup();
  begin();
  room.setConnected(G[0].id, false);
  assert.equal(view(G[1]).me.canJudge, false);
  assert.equal(view(G[1]).me.answer, undefined, 'the reader’s team never sees the answer');
  assert.equal(view(G[1]).me.stuck, true, 'but anyone here may skip the card');
  msg(W[0], { t: 'challenge' });
  assert.equal(view(G[1]).me.answer, undefined);
  assert.equal(view(W[1]).me.canJudge, true);
  msg(W[1], { t: 'judge', right: false });
  assert.equal(g.pos, 1);
});

test('a challenge needs someone besides the reader to answer it', () => {
  const { room, W, begin, msg, view } = setup({ guys: 1 });
  begin();
  assert.equal(view(W[0]).me.canChallenge, false);
  assert.throws(() => msg(W[0], { t: 'challenge' }), /besides the reader/);
});

test('challenge tokens run out, and can be turned off', () => {
  const { room, g, W, begin, msg, judge, wait, at } = setup();
  begin();
  for (let i = 0; i < CHALLENGES; i++) { at(0); msg(W[0], { t: 'challenge' }); judge(false); wait(T.result); }
  assert.equal(g.tokens.gals, 0);
  assert.throws(() => msg(W[0], { t: 'challenge' }), /No challenge tokens/);
  judge(true);
  room.act('endGame');
  room.act('setChallenges', { on: false });
  begin();
  assert.throws(() => msg(W[0], { t: 'challenge' }), /turned off/);
});

test('Our Pics: a picture comes with the question', () => {
  const { room, begin, at } = setup();
  begin();
  at(2);
  const c = room.publicView().game.card;
  assert.equal(c.deck, 'pics');
  assert.ok(c.img);
  assert.ok(c.text);
});

test('Our Lives: the reader picks in secret, the team guesses on their phones', () => {
  const { room, g, G, W, begin, msg, view, reader, at, wait } = setup({ sets: HOME });
  begin();
  at(3);
  assert.equal(g.card.deck, 'lives');
  assert.equal(g.card.stage, 'secret');
  assert.equal(view(reader()).me.canPick, true);
  assert.throws(() => msg(W[0], { t: 'vote', choice: 0 }), /Nothing to guess/);
  assert.throws(() => msg(G.find((p) => p !== reader()), { t: 'secret', choice: 0 }), /picks this one/);
  msg(reader(), { t: 'secret', choice: 2 });
  assert.equal(g.card.stage, 'guess');
  assert.equal(room.publicView().game.card.secret, undefined, 'the TV doesn’t know');
  assert.equal(view(W[0]).me.secret, undefined);
  assert.equal(view(G[1]).me.secret, undefined, 'only the reader knows what they picked');
  assert.equal(view(reader()).me.secret, 2);
  msg(W[0], { t: 'vote', choice: 2 });
  assert.equal(g.phase, 'card', 'waits for the whole team');
  msg(W[1], { t: 'vote', choice: 1 });
  // A tie goes to the first pick: 2, which is right.
  assert.equal(g.phase, 'result');
  assert.equal(g.result.right, true);
  assert.equal(g.pos, 4);
  wait(T.result);
  assert.equal(g.card.deck, 'moves');
});

test('Our Lives challenge: the reader’s teammates guess instead', () => {
  const { g, G, W, begin, msg, reader, at } = setup({ sets: HOME });
  begin();
  at(-3);   // three spaces toward the Guys: Our Lives for the Gals too
  msg(reader(), { t: 'secret', choice: 0 });
  assert.throws(() => msg(W[0], { t: 'secret', choice: 0 }), /Nothing to pick/);
  msg(W[0], { t: 'challenge' });
  const mate = G.find((p) => p !== reader());
  assert.throws(() => msg(W[0], { t: 'vote', choice: 0 }), /Guys are guessing/);
  assert.throws(() => msg(reader(), { t: 'vote', choice: 0 }), /Guys are guessing/);
  msg(mate, { t: 'vote', choice: 1 });
  assert.equal(g.result.right, false);
  assert.equal(g.pos, -2, 'missed: the trophy comes to the Gals');
});

test('Our Moves: the reader picks an actor, both act it out, and whoever shouts it first pulls the trophy', () => {
  const { room, g, G, W, begin, msg, view, reader, at, wait } = setup();
  begin();
  at(4);
  assert.equal(g.card.deck, 'moves');
  assert.equal(g.card.stage, 'pick');
  assert.equal(view(W[0]).me.canChallenge, false);
  assert.throws(() => msg(W[0], { t: 'challenge' }), /can’t be challenged/);
  assert.throws(() => msg(W[0], { t: 'actor', pid: W[1].id }), /picks the actor/);
  assert.deepEqual(view(reader()).me.actors.map((p) => p.id), [W[0].id, W[1].id]);
  msg(reader(), { t: 'actor', pid: W[1].id });
  // Both actors read what to act out first: no clock until both have pressed Start.
  assert.equal(g.card.stage, 'ready');
  assert.ok(view(reader()).me.move);
  assert.equal(view(W[1]).me.move, view(reader()).me.move);
  assert.equal(view(W[0]).me.move, undefined);
  assert.equal(room.publicView().game.card.text, undefined, 'the TV doesn’t show it');
  assert.equal(room.publicView().game.timer, null, 'the clock waits');
  wait(T.moves * 2);
  assert.equal(g.card.stage, 'ready', 'however long they take to read');
  assert.throws(() => msg(W[0], { t: 'ready' }), /two actors/);
  assert.throws(() => msg(reader(), { t: 'moves', side: 'guys' }), /No charade right now/);
  msg(W[1], { t: 'ready' });
  assert.equal(g.card.stage, 'ready', 'one of the two is not enough');
  assert.equal(view(W[1]).me.ready, true);
  assert.deepEqual(room.publicView().game.card.ready, [W[1].id]);
  msg(reader(), { t: 'ready' });
  assert.equal(g.card.stage, 'act');
  assert.equal(view(W[1]).me.move, view(reader()).me.move);
  assert.equal(room.publicView().game.timer.kind, 'moves');
  // The Guys shout it first: stolen.
  msg(reader(), { t: 'moves', side: 'guys' });
  assert.equal(g.pos, 3);
  assert.equal(g.result.stolen, true);
  wait(T.result);
  assert.equal(g.turn, 'guys');
  // Nobody gets it in time: the turn passes.
  at(-4);
  msg(reader(), { t: 'actor', pid: G[0].id });
  msg(G[0], { t: 'ready' }); msg(reader(), { t: 'ready' });
  wait(T.moves);
  // Time's up is not the end: the callers get a moment to say who got it at the buzzer.
  assert.equal(g.phase, 'card');
  assert.equal(g.card.stage, 'call');
  assert.equal(room.publicView().game.timer.kind, 'call');
  assert.equal(view(G[1]).me.canCall, false, 'the Guys at play (not acting) cannot call it');
  assert.equal(view(G[0]).me.canCall, true, 'their actor can');
  assert.equal(view(W[1]).me.canCall, true, 'and so can the readers’ team');
  wait(T.call);
  assert.equal(g.result.timeout, true);
  assert.equal(g.pos, -4);
  wait(T.result);
  assert.equal(g.turn, 'gals');
});

test('Our Moves at the buzzer: an actor calls who got it after the clock ran out', () => {
  const { g, W, begin, msg, reader, at, wait } = setup();
  begin();
  at(4);
  msg(reader(), { t: 'actor', pid: W[0].id });
  msg(W[0], { t: 'ready' }); msg(reader(), { t: 'ready' });
  wait(T.moves);
  assert.equal(g.card.stage, 'call');
  assert.throws(() => msg(W[1], { t: 'moves', side: 'gals' }), /call this one/);
  msg(W[0], { t: 'moves', side: 'gals' });
  assert.equal(g.result.right, true);
  assert.equal(g.result.timeout, false);
  assert.equal(g.pos, 5);
});

test('Our Moves: the actors can swap a charade they don’t know, twice, before the clock starts', () => {
  const { g, room, W, begin, msg, view, reader, at } = setup();
  begin();
  at(4);
  msg(reader(), { t: 'actor', pid: W[0].id });
  msg(W[0], { t: 'ready' });
  const first = g.card.m;
  assert.equal(view(W[0]).me.canSwap, true);
  assert.equal(room.publicView().game.card.swapsLeft, MOVE_SWAPS);
  assert.throws(() => msg(W[1], { t: 'swap' }), /Only the actors/);
  msg(reader(), { t: 'swap' });
  assert.notEqual(g.card.m, first);
  assert.deepEqual(room.publicView().game.card.ready, [], 'both read the new one');
  msg(W[0], { t: 'swap' });
  assert.equal(view(W[0]).me.canSwap, false);
  assert.throws(() => msg(W[0], { t: 'swap' }), /No swaps left/);
  msg(W[0], { t: 'ready' }); msg(reader(), { t: 'ready' });
  assert.equal(g.card.stage, 'act');
  assert.throws(() => msg(W[0], { t: 'swap' }), /before the clock/);
});

test('Our Moves: one actor ready, the clock starts anyway a little later', () => {
  const { g, W, begin, msg, reader, at, wait } = setup();
  begin();
  at(4);
  msg(reader(), { t: 'actor', pid: W[0].id });
  msg(W[0], { t: 'ready' });
  wait(T.readyGo - 100);
  assert.equal(g.card.stage, 'ready');
  wait(200);
  assert.equal(g.card.stage, 'act');
});

test('a team with one player gets a solo charade: the reader acts, that player guesses (Jason: "Charade is gone")', () => {
  const { g, room, W, G, begin, at, msg, view, reader, wait } = setup({ gals: 1 });
  begin();
  at(4);
  assert.equal(g.card.deck, 'moves');
  assert.equal(g.card.stage, 'ready');
  assert.equal(room.publicView().game.card.solo, true);
  assert.equal(room.publicView().game.card.actor, undefined);
  assert.ok(view(reader()).me.move, 'the reader sees what to act');
  assert.equal(view(W[0]).me.move, undefined, 'the guesser does not');
  msg(reader(), { t: 'ready' });
  assert.equal(g.card.stage, 'act', 'one actor: the clock starts when the reader is ready');
  const mate = G.find((p) => p !== reader());
  assert.equal(view(mate).me.canCall, true);
  assert.equal(view(W[0]).me.canCall, false);
  msg(mate, { t: 'moves', side: 'gals' });
  assert.equal(g.result.right, true);
  assert.equal(g.pos, 5);
  wait(1);
});

test('Our Moves: an actor who wandered off is not waited for, and the host or the TV can start the clock', () => {
  const { g, room, W, begin, at, msg, reader } = setup({ gals: 3 });
  begin();
  at(4);
  msg(reader(), { t: 'actor', pid: W[0].id });
  room.setConnected(W[0].id, false);
  msg(reader(), { t: 'ready' });
  assert.equal(g.card.stage, 'act');
  at(4);
  msg(reader(), { t: 'actor', pid: W[1].id });
  room.act('advance');
  assert.equal(g.card.stage, 'act');
});

test('a set without the other decks plays Our Facts and Our Stuff everywhere', () => {
  const q = (n) => ({ q: `Question ${n}?`, a: `Answer ${n}` });
  const mini = { title: 'Mini', guyStuff: { facts: [q(1), q(2)] }, galStuff: { stuff: [q(3)] } };
  const { g, begin, at } = setup({ sets: { family: mini } });
  begin();
  for (const pos of [0, 2, 3, 4, 5]) { at(pos); assert.equal(g.card.deck, 'facts'); }
  for (const d of DECK_ORDER) assert.ok(g.deck.guyStuff[d]);
});

test('the host can judge, throw out a card, nudge the trophy and end the game', () => {
  const { room, g, G, msg } = setup({ hosts: 1 });
  room.act('start');
  const first = g.card.q;
  const who = g.card.reader;
  room.act('newCard');
  assert.notEqual(g.card.q, first);
  assert.equal(g.card.reader, who, 'the same reader');
  assert.ok(room.hostView().game.card.answer);
  room.act('judge', { right: true });
  assert.equal(g.pos, 1);
  assert.throws(() => msg(G[0], { t: 'advance' }), /host/);
  room.act('advance');
  assert.equal(g.phase, 'card');
  room.act('nudge', { delta: -1 });
  assert.equal(g.pos, 0);
  room.act('endGame');
  assert.equal(g.phase, 'lobby');
});

test('settings: trophies to win and challenges, only in the lobby', () => {
  const { room, g, begin } = setup();
  room.act('setTarget', { n: 1 });
  assert.equal(g.settings.target, 1);
  assert.throws(() => room.act('setTarget', { n: 5 }), /1, 2 or 3/);
  begin();
  assert.throws(() => room.act('setTarget', { n: 3 }), /before the game/);
  assert.equal(room.publicView().game.target, 1);
});

test('reactions float up on the TV for a few seconds', () => {
  const { room, G, msg, wait } = setup();
  msg(G[0], { t: 'react', e: 0 });
  msg(G[0], { t: 'react', e: 1 });   // too soon after the last one
  assert.equal(room.publicView().game.reactions.length, 1);
  assert.equal(room.publicView().game.reactions[0].side, 'guys');
  wait(5000);
  assert.equal(room.publicView().game.reactions.length, 0);
});

test('a saved game comes back where it was', () => {
  const { room, g, begin, judge } = setup();
  begin();
  judge(true);
  const saved = JSON.parse(JSON.stringify(room.toJSON()));
  const again = new Room({ games: GAMES, now: () => 99999, loadContent: (gid, id) => SETS[id] ?? null, listContent: () => Object.entries(SETS).map(([id, s]) => ({ id, title: s.title })) });
  assert.equal(again.restore(saved), true);
  assert.equal(again.game.phase, 'result');
  assert.equal(again.game.pos, 1);
  assert.equal(again.publicView().game.pos, 1);
  assert.equal(g.cardN, again.game.cardN);
  again.game.advance();
  assert.equal(again.game.phase, 'card');
  assert.equal(again.game.turn, 'gals');
});

// ---------- the pawn race ----------
import { RACE_LEN, RACE_WILD, RACE_QUESTIONS, RACE_ROWS, WILD_CARDS } from '../games/guysvsgals/game.js';

function race(opts = {}) {
  const s = setup(opts);
  s.room.act('setRules', { mode: 'race' });
  if (opts.pawns) s.room.act('setPawns', { n: opts.pawns });
  /** Someone on the team at play picks the space to step onto. */
  const pick = (k = 'A') => s.msg((s.g.turn === 'guys' ? s.G : s.W)[0], { t: 'space', k });
  /** The reader judges; after a right answer the team steps onto space `k` (when there is a choice). */
  const judge = (right, k = 'A') => { s.judge(right); if (k && s.g.phase === 'card' && s.g.card.stage === 'move') pick(k); };
  return { ...s, judge, pick };
}
const pawn = (g, side) => g.race.pawns[side].find((p) => p.state === 'board');

test('the race: a coin toss, three questions a card, one space for each right answer', () => {
  const { room, g, W, begin, judge, wait, view } = race();
  begin();
  assert.equal(g.turn, 'gals', 'random() is 0 here, so the toss goes to the Gals');
  const tv = room.publicView().game;
  assert.equal(tv.mode, 'race');
  assert.equal(tv.race.toss, 'gals');
  assert.equal(tv.race.len, RACE_LEN);
  assert.deepEqual(tv.race.pawns.gals.map((p) => p.state), ['board', 'wait']);
  assert.equal(tv.race.pawns.gals[0].x, RACE_LEN + 1, 'the Gals start on the right');
  assert.equal(tv.card.q, 1);
  assert.equal(tv.card.of, RACE_QUESTIONS);
  assert.ok(['facts', 'stuff', 'pics'].includes(tv.card.deck));
  assert.equal(tv.card.answer, undefined);
  assert.equal(view(W[0]).me.canChallenge, false, 'no challenges in the race');
  assert.throws(() => room.playerMessage(W[0].id, { t: 'challenge' }), /no challenges/);
  const first = g.card.n;
  judge(true);
  assert.equal(pawn(g, 'gals').at, 1);
  assert.equal(g.result.more, true);
  wait(T.result);
  assert.equal(g.turn, 'gals');
  assert.equal(g.card.i, 1, 'the second question on the same card');
  assert.notEqual(g.card.n, first);
  judge(false);
  assert.equal(g.result.more, false);
  assert.equal(g.result.next, 'guys');
  wait(T.result);
  assert.equal(g.turn, 'guys');
  assert.equal(g.card.i, 0);
  // Three right ends the turn.
  for (let i = 0; i < 3; i++) { judge(true); if (i < 2) { assert.equal(g.result.more, true); wait(T.result); } }
  assert.equal(g.result.more, false);
  assert.equal(pawn(g, 'guys').at >= 3, true);
});

test('the race: your own wild space draws a card at once; the other side’s only if you stop there', () => {
  const { g, begin, judge, wait } = race();
  begin();
  // The Gals' own wild space is RACE_WILD.gals: x 10 is two spaces in from their START.
  const gx = (at) => RACE_LEN + 1 - at;
  pawn(g, 'gals').at = gx(RACE_WILD.gals[0]) - 1;
  judge(true);
  assert.ok(g.result.wild, 'landed on their own wild space');
  assert.equal(g.result.wild.owner, 'gals');
  assert.ok(WILD_CARDS.gals.some((c) => c.kind === g.result.wild.kind));
  assert.ok(!g.result.wild.text.includes('{'));
  // random() is 0: the first card, ahead 2. Keep going: same card, next question.
  assert.equal(pawn(g, 'gals').at, gx(RACE_WILD.gals[0]) + 2);
  assert.equal(g.result.more, true);
  wait(T.wild);
  // Land on the Guys' wild space mid-turn: nothing yet.
  pawn(g, 'gals').at = gx(RACE_WILD.guys[0]) - 1;
  judge(true);
  assert.equal(g.result.wild, undefined, 'only if the turn ends there');
  wait(T.result);
  judge(false);
  assert.equal(g.result.wild?.owner, 'guys', 'the turn ended on the Guys’ wild space');
});

test('the race: a pawn across brings on the next; both across wins', () => {
  const { room, g, begin, judge, wait } = race();
  begin();
  pawn(g, 'gals').at = RACE_LEN;
  judge(true);
  assert.equal(g.result.crossed, 'gals');
  assert.equal(g.result.more, false, 'getting across ends the turn');
  assert.deepEqual(g.race.pawns.gals.map((p) => p.state), ['home', 'board']);
  wait(T.result);
  room.act('nudge', { delta: 1, side: 'guys' });
  assert.equal(pawn(g, 'guys').at, 1, 'the host can nudge a pawn');
  judge(false); wait(T.result);
  pawn(g, 'gals').at = RACE_LEN;
  judge(true);
  assert.equal(g.result.won, 'gals');
  wait(T.result);
  assert.equal(g.phase, 'gameover');
  assert.deepEqual(room.publicView().game.winners, ['gals']);
});

test('the race: ending a turn on the other team’s pawn takes it prisoner, once, and it is freed when the next one crosses', () => {
  const { room, g, begin, judge, pick, wait } = race();
  begin();
  // The Gals stop on the Guys' pawn.
  Object.assign(pawn(g, 'guys'), { at: 4, row: 2 });              // x 4
  Object.assign(pawn(g, 'gals'), { at: RACE_LEN - 4, row: 2 });   // x 5: one more right can land on x 4
  judge(true, null);
  const onPawn = room.publicView().game.card.moves.find((m) => m.pawn);
  assert.deepEqual(onPawn, { k: 'B', x: 4, row: 2, pawn: true }, 'the TV and the phones say which space the Guys’ pawn is on');
  pick(onPawn.k);
  wait(g.result.wild ? T.wild : T.result);
  judge(false);
  assert.equal(g.result.captured, 'guys');
  assert.deepEqual(g.race.pawns.guys.map((p) => p.state), ['jail', 'board']);
  assert.equal(g.race.captured.gals, true);
  wait(T.wild);
  // The Guys' second pawn gets across: the prisoner comes back to START.
  pawn(g, 'guys').at = RACE_LEN;
  judge(true);
  assert.deepEqual(g.race.pawns.guys.map((p) => p.state), ['board', 'home']);
  assert.equal(pawn(g, 'guys').at, 0);
});

test('the race: after a right answer the team picks the space to step onto', () => {
  const { room, g, G, W, begin, judge, pick, msg, view, wait } = race();
  begin();
  // From START: any space in the first column.
  let tv = room.publicView().game;
  assert.equal(tv.race.rows, RACE_ROWS);
  assert.equal(tv.race.steps.length, RACE_ROWS, 'the TV can light the spaces before the answer');
  judge(true, null);
  assert.equal(g.phase, 'card');
  tv = room.publicView().game;
  assert.equal(tv.card.stage, 'move');
  assert.equal(tv.card.answer, g.card.a, 'it is judged, so the answer shows');
  assert.deepEqual(tv.card.moves.map((m) => m.k), ['A', 'B', 'C', 'D', 'E', 'F']);
  assert.ok(tv.card.moves.every((m) => m.x === RACE_LEN));
  assert.equal(tv.line.text, 'Right!');
  assert.equal(tv.timer.kind, 'move');
  assert.equal(view(W[0]).me.canMove, true);
  assert.equal(view(G[0]).me.canMove, false);
  assert.throws(() => msg(G[0], { t: 'space', k: 'A' }), /pick the space/);
  assert.throws(() => msg(W[0], { t: 'space', k: 'Z' }), /lit spaces/);
  assert.throws(() => judge(true), /Nothing to judge/);
  assert.throws(() => room.act('newCard'), /pick a space/);
  assert.equal(pawn(g, 'gals').at, 0, 'the pawn waits for the pick');
  msg(W[1], { t: 'space', k: 'c' });
  assert.equal(pawn(g, 'gals').at, 1);
  assert.equal(pawn(g, 'gals').row, 2);
  assert.equal(room.publicView().game.race.pawns.gals[0].row, 2);
  assert.equal(g.phase, 'result');
  wait(T.right);
  // On the board: the space up or the space down. x 12 is an even column, x 11 an odd one (half a space higher).
  judge(true, null);
  assert.deepEqual(room.publicView().game.card.moves, [{ k: 'A', x: RACE_LEN - 1, row: 2 }, { k: 'B', x: RACE_LEN - 1, row: 3 }]);
  room.act('space', { k: 'B' });
  assert.equal(pawn(g, 'gals').row, 3, 'the host can pick too');
  wait(T.right);
  // x 10 is the Gals' wild column: both spaces say so.
  judge(true, null);
  assert.deepEqual(room.publicView().game.card.moves, [{ k: 'A', x: RACE_LEN - 2, row: 2, wild: 'gals' }, { k: 'B', x: RACE_LEN - 2, row: 3, wild: 'gals' }]);
  pick('A');
  assert.ok(g.result.wild);
});

test('the race: nobody picking is no hold-up, and at the edge of the board there is only one way', () => {
  const { room, g, begin, judge, wait } = race();
  begin();
  judge(true, null);
  wait(T.move);
  assert.equal(g.phase, 'result', 'the pawn stepped by itself');
  assert.equal(pawn(g, 'gals').at, 1);
  assert.ok([2, 3].includes(pawn(g, 'gals').row), 'toward the middle');
  wait(T.right);
  judge(true, null);
  room.act('advance');
  assert.equal(pawn(g, 'gals').at, 2, 'the host can move things along');
  wait(T.right);
  // Top row of an odd column, stepping into an even one: only the space down touches it.
  Object.assign(pawn(g, 'gals'), { at: 2, row: 0 });   // x 11
  judge(true, null);
  assert.equal(g.phase, 'result', 'no choice to make');
  assert.equal(pawn(g, 'gals').row, 0);
});

test('the race: passing in another row is not a capture', () => {
  const { g, begin, judge, wait } = race();
  begin();
  Object.assign(pawn(g, 'guys'), { at: 4, row: 2 });
  Object.assign(pawn(g, 'gals'), { at: RACE_LEN - 4, row: 2 });
  judge(true, 'A');   // x 4, row 1: beside the Guys' pawn, not on it
  wait(g.result.wild ? T.wild : T.result);
  judge(false);
  assert.equal(g.result.captured, undefined);
  assert.deepEqual(g.race.pawns.guys.map((p) => p.state), ['board', 'wait']);
});

test('the race: one pawn each in a quick race, and no prisoners', () => {
  const { g, begin, judge, wait } = race({ pawns: 1 });
  begin();
  assert.equal(g.race.pawns.gals.length, 1);
  Object.assign(pawn(g, 'guys'), { at: 4, row: 2 });
  Object.assign(pawn(g, 'gals'), { at: RACE_LEN - 4, row: 2 });
  judge(true, 'B'); wait(g.result.wild ? T.wild : T.result);
  judge(false);
  assert.equal(g.result.captured, undefined);
  wait(T.wild);
  pawn(g, 'guys').at = RACE_LEN;
  judge(true);
  assert.equal(g.result.won, 'guys', 'one pawn across wins a quick race');
});

test('the race survives a restart', () => {
  const { room, g, begin, judge } = race();
  begin();
  judge(true);
  const saved = JSON.parse(JSON.stringify(g.toJSON()));
  const { room: room2 } = setup();
  room2.game.restore(saved);
  assert.equal(room2.game.settings.mode, 'race');
  assert.equal(room2.publicView().game.race.pawns.gals[0].at, 1);
  assert.ok(room.publicView().game.race);
});

test('the race survives a restart while a team is picking its space', () => {
  const { g, begin, judge } = race();
  begin();
  judge(true, null);
  const saved = JSON.parse(JSON.stringify(g.toJSON()));
  const s2 = race();
  s2.g.restore(saved);
  assert.equal(s2.room.publicView().game.card.stage, 'move');
  s2.wait(T.move);
  assert.equal(s2.g.phase, 'result');
  assert.equal(pawn(s2.g, 'gals').at, 1);
});

test('with no Our Lives cards in play, its space is a second Our Facts space and the deck is not listed', () => {
  const { room, g, begin, at } = setup();
  assert.deepEqual(room.publicView().game.path, ['facts', 'stuff', 'pics', 'facts', 'moves', 'any']);
  assert.deepEqual(room.publicView().game.decks.map((d) => d.id), ['facts', 'stuff', 'pics', 'moves']);
  begin();
  at(3);
  assert.equal(g.card.deck, 'facts');
  const own = setup({ sets: HOME });
  assert.equal(own.room.publicView().game.path[3], 'lives');
  assert.equal(own.room.publicView().game.decks.length, 5);
});

// Jason: "the only questions are one word answer questions and add in some multiple choice".
test('every question has a short answer (a word or a name) or is multiple choice with A, B and C', () => {
  for (const [id, set] of Object.entries(SETS)) {
    let mc = 0;
    for (const half of [set.guyStuff, set.galStuff]) {
      for (const q of [...half.facts, ...half.stuff, ...half.pics]) {
        if (q.choices) {
          mc += 1;
          assert.equal(new Set(q.choices).size, 3, q.q);
          assert.ok(q.choices.includes(q.a), `the answer is one of the choices: ${q.q}`);
        } else {
          const words = q.a.replace(/^(a|an|the)\s+/i, '').split(/\s+/);
          assert.ok(words.length <= 4 && !/[;,(]/.test(q.a), `${id}: too long to judge at a glance: ${q.q} => ${q.a}`);
        }
      }
    }
    assert.ok(mc >= 40, `${id} has multiple choice questions`);
  }
});

test('a multiple choice card shows A, B and C, is still said out loud, and the right one is marked with the answer', () => {
  const mcq = { cat: 'Test', q: 'Which is right?', a: 'This one', choices: ['Not this', 'This one', 'Nor this'] };
  const half = { facts: [mcq], stuff: [mcq], pics: [], moves: [{ m: 'Wave' }] };
  const sets = { quiz: { title: 'Quiz', guyStuff: half, galStuff: half } };
  assert.equal(validateSet(sets.quiz), true);
  assert.throws(() => validateSet({ title: 'x', guyStuff: { facts: [{ ...mcq, a: 'Other' }] }, galStuff: half }), /one of the three choices/);
  assert.throws(() => validateSet({ title: 'x', guyStuff: { facts: [{ ...mcq, choices: ['This one', 'B'] }] }, galStuff: half }), /three choices/);
  const { room, g, begin, msg, reader } = setup({ sets });
  begin();
  const card = room.publicView().game.card;
  assert.deepEqual(card.choices, mcq.choices);
  assert.equal(card.answer, undefined, 'the TV does not know the answer yet');
  msg(reader(), { t: 'judge', right: true });
  assert.equal(g.result.answer, 'This one');
  assert.equal(g.result.secret, 1, 'B is marked right');
  assert.equal(g.result.pick, null);
});

// ---------- the grown-up set ----------
test('the Grown-Ups set is valid, is where new games start, and the first player can switch sets from a phone', () => {
  assert.equal(validateSet(SETS.grownups), true);
  // Jason: "make sure none of the questions repeat". Nothing is asked twice anywhere in the set, in either half.
  const seen = new Set();
  for (const half of [SETS.grownups.guyStuff, SETS.grownups.galStuff]) {
    assert.ok(half.facts.length >= 100 && half.stuff.length >= 40 && half.moves.length >= 36 && half.pics.length >= 13);
    for (const deck of ['facts', 'stuff', 'pics', 'moves']) {
      for (const q of half[deck]) {
        const key = (q.q || q.m).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        assert.ok(!seen.has(key), `asked twice: ${q.q || q.m}`);
        seen.add(key);
      }
    }
  }
  // Jason: "It's trivia". Every question has one right answer: no debate or opinion prompts in any set.
  for (const set of Object.values(SETS)) {
    for (const half of [set.guyStuff, set.galStuff]) {
      for (const q of [...half.facts, ...half.stuff, ...half.pics]) {
        assert.ok(q.a && !/no right answer/i.test(q.a) && q.cat !== 'Funny Debate', `no right answer: ${q.q}`);
      }
    }
  }
  const { room, g, G, W, msg } = setup();
  assert.equal(g.settings.setId, 'grownups');
  assert.equal(room.publicView().game.setTitle, 'Grown-Ups Night');
  assert.throws(() => msg(W[0], { t: 'set', id: 'family' }), /Only the host/);
  msg(G[0], { t: 'set', id: 'family' });
  assert.equal(room.publicView().game.setTitle, 'Family Battle');
  assert.throws(() => msg(G[0], { t: 'set', id: 'nope' }), /No such question set/);
});

test('someone leaves mid-game: the host can remove them, and a teammate takes over reading', () => {
  const s = setup({ guys: 3, gals: 2 });
  s.begin();
  assert.equal(s.room.hostView().room.removeBlocked, null);
  const gone = s.reader();
  s.room.act('removePlayer', { id: gone.id });
  s.wait(50);
  assert.notEqual(s.g.card.reader, gone.id);
  assert.ok(s.G.some((p) => p.id === s.g.card.reader), 'another Guy reads');
  assert.ok(s.view(s.reader()).me.canJudge);
  s.judge(true);
  assert.equal(s.g.pos, 1);
});

test('a reader whose phone dies hands the card to a teammate after a few seconds', () => {
  const s = setup({ guys: 2, gals: 2 });
  s.begin();
  const first = s.reader();
  s.room.setConnected(first.id, false);
  s.wait(10);
  s.wait(T.away - 100);
  assert.equal(s.g.card.reader, first.id, 'a quick blip is not enough');
  s.wait(200);
  const next = s.reader();
  assert.notEqual(next.id, first.id);
  assert.equal(s.view(next).me.answer, s.g.card.a);
  assert.match(s.room.publicView().game.log.at(-1), /takes over reading/);
});

test('a whole side leaves: the TV says so, someone switches over, and play goes on', () => {
  const s = setup({ guys: 2, gals: 1 });
  s.begin();   // the Gals answer, the Guys read
  s.room.setConnected(s.W[0].id, false);
  s.wait(10);
  s.wait(T.away + 100);
  assert.equal(s.room.publicView().game.away, 'gals');
  // Sides are fixed, except to fill a side nobody is left on.
  s.msg(s.G[1], { t: 'side', side: 'gals' });
  s.wait(50);
  assert.equal(s.room.publicView().game.away, undefined);
  assert.ok(s.G[0].id === s.g.card.reader, 'the Guy left on the Guys reads');
  // With the Gals back to one here and the Guys to one, nobody else may hop sides.
  s.room.setConnected(s.W[0].id, true);
  assert.throws(() => s.msg(s.W[0], { t: 'side', side: 'guys' }), /fixed/);
});

test('a player who joins mid-game picks their own side once', () => {
  const s = setup({ guys: 1, gals: 1 });
  s.room.setRoomSettings({ lateJoin: true });
  s.begin();
  const late = s.room.join({ name: 'Late' });
  s.room.setConnected(late.id, true);
  assert.equal(s.view(late).me.picked, false);
  s.msg(late, { t: 'side', side: 'gals' });
  assert.equal(s.view(late).me.side, 'gals');
  assert.equal(s.view(late).me.picked, true);
  assert.throws(() => s.msg(late, { t: 'side', side: 'guys' }), /fixed/);
});

test('P1: a card waiting for a reader who has gone away can be skipped by anyone who is here', () => {
  const s = setup({ guys: 1, gals: 1 });
  s.begin();
  assert.equal(s.g.phase, 'card');
  const cardN = s.g.card.n;
  const reader = s.reader();
  const other = [...s.G, ...s.W].find((p) => p !== reader);
  // Reader here: only the first player may skip.
  assert.equal(s.view(other).me.stuck, false);
  s.room.connected.delete(reader.id);
  s.room.setConnected(other.id, true);
  assert.equal(s.view(other).me.stuck, true);
  s.msg(other, { t: 'new-card' });
  assert.ok(s.g.card.n > cardN, 'a new card was dealt');
});

test('P2: Guys vs Gals never shuffles the sides players picked, and has no score to fix', () => {
  const s = setup({ guys: 2, gals: 2 });
  assert.equal(s.room.hostView().room.picksSides, true);
  assert.throws(() => s.room.shuffleTeams(), /pick their own side/);
  assert.throws(() => s.room.adjustScore(s.room.units()[0].id, { delta: 1 }), /no score to fix/);
  s.begin();
  // Moving the reader to the answering side would hand them the answer: refused once the game has started.
  assert.throws(() => s.room.act('setPlayerTeam', { playerId: s.reader().id, teamId: s.room.teams.find((t) => t.id !== s.reader().teamId).id }), /change teams once the game has started/);
});

test('P2: a small Our Pics deck is not dealt twice while the big decks still have cards nobody has seen', () => {
  const s = setup({ guys: 3, gals: 3, sets: { grown: SETS.grownups } });
  s.begin();
  const asked = new Map();
  let pics = 0;
  // Stand the trophy on the Our Pics space (space 2) over and over: 40 cards, the Grown-Ups set has 13 to 15 pictures a side.
  for (let i = 0; i < 40; i++) {
    s.at(2);
    const c = s.g.card;
    if (c.deck === 'pics') { pics++; asked.set(c.img ?? c.q, (asked.get(c.img ?? c.q) ?? 0) + 1); }
  }
  const repeats = [...asked.values()].reduce((n, k) => n + Math.max(0, k - 1), 0);
  assert.ok(pics >= 10, `Our Pics still come up (${pics})`);
  assert.ok(repeats <= 2, `${repeats} repeated Our Pics in ${pics} pictures`);
  assert.ok(pics < 40, 'the other decks were dealt once the pictures had been seen');
});

test('a charade not started yet goes solo when the team at play is down to one', () => {
  const s = setup({ guys: 2, gals: 2 });
  s.begin();
  s.at(4);
  assert.equal(s.g.card.deck, 'moves');
  assert.equal(s.g.card.stage, 'pick');
  s.room.setConnected(s.W[1].id, false);
  s.wait(10);
  s.wait(T.away + 10);
  assert.equal(s.g.card.deck, 'moves', 'still a charade');
  assert.equal(s.g.card.solo, true);
  assert.equal(s.g.card.stage, 'ready');
  assert.equal(s.g.turn, 'gals');
});

test('every charade is short and broad: four words at most (Jason: "the charades are so specific")', () => {
  for (const set of Object.values(SETS)) {
    for (const half of [set.guyStuff, set.galStuff]) {
      for (const { m } of half.moves) assert.ok(m.split(/\s+/).length <= 4 && m.length <= 26, `too specific to act: ${m}`);
    }
  }
});
