import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Room } from '../room.js';
import { GAMES } from '../games/index.js';
import { T, validateSet, START_BRAINS, LEVELS } from '../games/nobrainer/game.js';

const SETS = Object.fromEntries(readdirSync('data/nobrainer').filter((f) => f.endsWith('.json'))
  .map((f) => [f.slice(0, -5), JSON.parse(readFileSync(`data/nobrainer/${f}`, 'utf8'))]));

function setup({ n = 3, sets = SETS, count = 12, random = () => 0.37 } = {}) {
  let t = 1000;
  const room = new Room({
    games: GAMES, now: () => t, random,
    loadContent: (g, id) => (g === 'nobrainer' ? sets[id] ?? null : null),
    listContent: (g) => (g === 'nobrainer' ? Object.entries(sets).map(([id, s]) => ({ id, title: s.title })) : []),
  });
  room.chooseGame('nobrainer');
  const ps = Array.from({ length: n }, (_, i) => room.join({ name: `P${i + 1}` }));
  for (const p of ps) room.setConnected(p.id, true);
  const g = room.game;
  if (count !== 12) g.setCount(count);
  const wait = (ms) => { t += ms; room.tick(); };
  const msg = (p, m) => room.playerMessage(p.id, m);
  const view = (p) => room.playerView(p.id).game;
  /** Starts and waits through the intro to the first question. */
  const begin = () => { msg(ps[0], { t: 'start' }); wait(T.intro); };
  const right = () => g.question.correct;
  const wrong = () => (g.question.correct + 1) % g.question.choices.length;
  return { room, g, ps, wait, msg, view, begin, right, wrong, now: () => t };
}

test('the shipped sets are valid, every question has four different choices, and each set has all three levels', () => {
  for (const [id, set] of Object.entries(SETS)) {
    assert.ok(validateSet(set), id);
    assert.ok(set.questions.length >= 60, `${id} has plenty of questions`);
    for (const q of set.questions) assert.equal(q.wrong.length, 3, q.q);
    for (const lv of [1, 2, 3]) assert.ok(set.questions.some((q) => q.level === lv), `${id} has level ${lv}`);
  }
  assert.ok(SETS['everyday-basics'], 'the default set ships');
});

test('validateSet catches the mistakes the editor can make', () => {
  const ok = { title: 'T', questions: [{ q: 'Q?', a: 'A', wrong: ['B', 'C'], level: 1 }] };
  assert.ok(validateSet(ok));
  assert.throws(() => validateSet({ ...ok, title: '' }), /title/);
  assert.throws(() => validateSet({ title: 'T', questions: [] }), /at least one/);
  assert.throws(() => validateSet({ title: 'T', questions: [{ q: 'Q?', a: 'A', wrong: [] }] }), /wrong answers/);
  assert.throws(() => validateSet({ title: 'T', questions: [{ q: 'Q?', a: 'A', wrong: ['a'] }] }), /different/);
  assert.throws(() => validateSet({ title: 'T', questions: [{ q: 'Q?', a: 'A', wrong: ['B'], level: 4 }] }), /level/);
});

test('the easier the question, the more a miss costs', () => {
  assert.deepEqual([1, 2, 3].map((n) => LEVELS[n].cost), [3, 2, 1]);
});

test('a game: intro, question, everyone answers, the answer shows, misses cost brain cells', () => {
  const { g, ps, msg, view, begin, right, wrong, wait } = setup();
  assert.equal(view(ps[0]).phase, 'lobby');
  msg(ps[1], { t: 'start' });   // anyone may start
  assert.equal(g.phase, 'intro');
  let v = view(ps[0]);
  assert.equal(v.number, 1); assert.equal(v.total, 12);
  assert.ok(v.question.levelName, 'the intro says what kind of question is coming');
  assert.equal(v.question.text, undefined, 'but not the question itself');
  wait(T.intro);
  assert.equal(g.phase, 'question');
  v = view(ps[0]);
  assert.equal(v.question.choices.length, 4);
  assert.equal(v.question.correct, undefined, 'the answer is secret until the reveal');
  assert.ok(v.timer.leftMs > 0);
  assert.equal(v.me.canAnswer, true);
  const cost = LEVELS[g.question.level].cost;
  msg(ps[0], { t: 'answer', choice: right() });
  assert.equal(view(ps[0]).me.canAnswer, false);
  assert.equal(view(ps[0]).me.choice, right());
  assert.equal(view(ps[2]).players.find((p) => p.id === ps[0].id).answered, true, 'others see that P1 locked in, not what');
  assert.throws(() => msg(ps[0], { t: 'answer', choice: wrong() }), /already/);
  assert.throws(() => msg(ps[1], { t: 'next' }), /Wait/, 'a phone cannot cut the clock short');
  msg(ps[1], { t: 'answer', choice: wrong() });
  assert.equal(g.phase, 'question');
  msg(ps[2], { t: 'answer', choice: right() });
  assert.equal(g.phase, 'reveal', 'everyone answered: straight to the answer');
  v = view(ps[0]);
  assert.equal(v.question.correct, right());
  assert.equal(v.reveal.missed, 1);
  assert.deepEqual(v.reveal.picks.map((p) => p.lost), [0, cost, 0]);
  assert.deepEqual(v.players.map((p) => p.brains), [START_BRAINS, START_BRAINS - cost, START_BRAINS], 'players stay in their seats');
  assert.deepEqual(v.players.map((p) => p.rank), [1, 3, 2], 'and carry their place (a tie on brain cells goes to the quicker)');
  assert.match(v.lineText.next, /P2 should have known that/);
  wait(T.reveal);
  assert.equal(g.phase, 'intro');
  assert.equal(view(ps[0]).number, 2);
});

test('no answer before the clock runs out counts as a miss; someone who dropped off is not charged', () => {
  const { room, g, ps, msg, begin, right, wait, view } = setup();
  begin();
  const cost = LEVELS[g.question.level].cost;
  msg(ps[0], { t: 'answer', choice: right() });
  room.setConnected(ps[2].id, false);
  wait(g.settings.seconds * 1000);
  assert.equal(g.phase, 'reveal');
  assert.equal(g.brains[ps[1].id], START_BRAINS - cost);
  assert.equal(g.brains[ps[2].id], START_BRAINS);
  assert.equal(view(ps[0]).reveal.missed, 1);
});

test('when the only player left to answer drops off, the game does not wait for them past the clock, and the others can move on', () => {
  const { room, g, ps, msg, begin, right } = setup({ n: 2 });
  begin();
  msg(ps[0], { t: 'answer', choice: right() });
  room.setConnected(ps[1].id, false);
  assert.equal(g.phase, 'question');
  room.act('next');   // the host or TV may cut it short
  assert.equal(g.phase, 'reveal');
  msg(ps[0], { t: 'next' });
  assert.equal(g.phase, 'intro');
  msg(ps[0], { t: 'next' });
  assert.equal(g.phase, 'question');
});

test('brain cells never go below zero, and the most left wins; a tie goes to the quicker player', () => {
  const { g, ps, msg, begin, right, wrong, wait, view } = setup({ count: 8 });
  begin();
  for (let i = 0; i < 8; i++) {
    // P1 always right but slow, P2 always right and quick, P3 always wrong.
    wait(2000); msg(ps[1], { t: 'answer', choice: right() });
    msg(ps[2], { t: 'answer', choice: wrong() });
    wait(3000); msg(ps[0], { t: 'answer', choice: right() });
    assert.equal(g.phase, 'reveal');
    msg(ps[0], { t: 'next' });
    if (i < 7) { assert.equal(g.phase, 'intro'); wait(T.intro); }
  }
  assert.equal(g.phase, 'over');
  assert.ok(g.brains[ps[2].id] >= 0);
  assert.equal(g.brains[ps[0].id], START_BRAINS);
  assert.deepEqual(g.winners, [ps[1].id], 'level on brain cells: the quicker one wins');
  const v = view(ps[0]);
  assert.deepEqual(v.players.map((p) => p.name), ['P1', 'P2', 'P3'], 'in their seats');
  assert.deepEqual(v.players.map((p) => p.rank), [2, 1, 3]);
  assert.equal(v.lineText.text, 'P2 wins!');
  assert.equal(v.players[1].wins, 1);
  msg(ps[2], { t: 'play-again' });
  assert.equal(g.phase, 'intro');
  assert.equal(g.brains[ps[2].id], START_BRAINS, 'a fresh head of brain cells');
  msg(ps[2], { t: 'end-game' });
  assert.equal(g.phase, 'lobby');
});

test('a drained player stays at zero', () => {
  const tiny = { t: { title: 'Gimmes', questions: Array.from({ length: 8 }, (_, i) => ({ q: `Q${i}?`, a: 'Yes', wrong: ['No', 'Maybe', 'Never'], level: 1 })) } };
  const { g, ps, msg, begin, wrong, wait } = setup({ n: 1, sets: tiny, count: 8 });
  g.setSet('t');
  begin();
  for (let i = 0; i < 8; i++) {
    msg(ps[0], { t: 'answer', choice: wrong() });
    if (i < 7) { wait(T.reveal); wait(T.intro); }
  }
  assert.equal(g.brains[ps[0].id], 0, '8 Gimmes missed would be 24, more than the 20 there are, but it stops at zero');
  assert.equal(g.misses[ps[0].id], 8);
});

test('a TV does not ask the same question twice until the set runs out; choices are shuffled', () => {
  let seed = 7;
  const { room, g, ps, msg, begin, wait } = setup({ n: 1, count: 16, random: () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; } });
  const asked = new Set();
  for (let game = 0; game < 3; game++) {
    begin();
    for (const q of g.deck) { assert.ok(!asked.has(q.q), `asked again: ${q.q}`); asked.add(q.q); }
    assert.ok(new Set(g.deck.map((q) => q.correct)).size > 1, 'the right answer is not always in the same place');
    room.act('endGame');
  }
  assert.equal(asked.size, 48);
  void ps; void msg; void wait;
});

test('settings: the host picks the set, length and clock, only in the lobby', () => {
  const { g, begin } = setup();
  g.setCount(16); g.setSeconds(30); g.setSet('grown-up-know-how');
  assert.deepEqual(g.settings, { setId: 'grown-up-know-how', count: 16, seconds: 30 });
  assert.throws(() => g.setCount(9), /Play/);
  assert.throws(() => g.setSet('nope'), /No such/);
  g.setSet('all');
  begin();
  assert.equal(g.deck.length, 16);
  assert.equal(g.timer.totalMs, 30000);
  assert.throws(() => g.setCount(8), /before the game/);
});

test('a saved game picks up where it was', () => {
  const { room, g, ps, msg, begin, right, now } = setup();
  begin();
  msg(ps[0], { t: 'answer', choice: right() });
  const saved = JSON.parse(JSON.stringify(room.toJSON()));
  const again = new Room({
    games: GAMES, now, random: () => 0.37,
    loadContent: (gid, id) => (gid === 'nobrainer' ? SETS[id] ?? null : null),
    listContent: (gid) => (gid === 'nobrainer' ? Object.entries(SETS).map(([id, s]) => ({ id, title: s.title })) : []),
  });
  assert.ok(again.restore(saved));
  const g2 = again.game;
  assert.equal(g2.phase, 'question');
  assert.equal(g2.question.q, g.question.q);
  assert.equal(g2.picks[ps[0].id].choice, right());
  assert.ok(g2.timer, 'the clock runs again');
});

test('the quickest right answer wins a brain cell back, and the final question costs double', () => {
  const { g, ps, msg, begin, right, wrong, wait, view } = setup({ count: 8 });
  begin();
  // Everyone misses the first one, so there are brain cells to win back.
  for (const p of ps) msg(p, { t: 'answer', choice: wrong() });
  const after1 = ps.map((p) => g.brains[p.id]);
  g.next(); wait(T.intro);
  wait(1000); msg(ps[2], { t: 'answer', choice: right() });     // quickest
  wait(1000); msg(ps[0], { t: 'answer', choice: right() });
  msg(ps[1], { t: 'answer', choice: wrong() });
  assert.equal(g.brains[ps[2].id], after1[2] + 1, 'the quickest gets one back');
  assert.equal(g.brains[ps[0].id], after1[0], 'the slower right answer keeps what it had');
  assert.equal(view(ps[0]).reveal.picks.find((x) => x.id === ps[2].id).gained, 1);
  // On to the last question: it costs twice as much to miss.
  while (g.index < g.deck.length - 1) { g.next(); if (g.phase === 'intro') wait(T.intro); else break; if (g.phase === 'question') { for (const p of ps) msg(p, { t: 'answer', choice: right() }); } }
  assert.equal(g.phase, 'reveal');
  assert.equal(g.index, g.deck.length - 1);
  // Replay the last question from the top to check its cost.
  g.phase = 'question'; g.picks = {};
  const before = g.brains[ps[1].id];
  const v = view(ps[0]);
  assert.equal(v.question.final, true);
  assert.equal(v.question.cost, LEVELS[g.question.level].cost * 2);
  for (const p of ps) msg(p, { t: 'answer', choice: p === ps[1] ? wrong() : right() });
  assert.equal(before - g.brains[ps[1].id], Math.min(before, LEVELS[g.question.level].cost * 2));
});
