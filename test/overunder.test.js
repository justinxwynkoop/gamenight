import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Room } from '../room.js';
import overunder from '../games/overunder/index.js';
import { T, POINTS, SURE_THINGS, say, validateSet } from '../games/overunder/game.js';

const DIR = new URL('../data/overunder/', import.meta.url);
const SETS = Object.fromEntries(readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), JSON.parse(readFileSync(new URL(f, DIR), 'utf8'))]));

function setup({ players = 3, length = 6, bullseye = true, start = true } = {}) {
  let clock = 1000;
  const room = new Room({
    games: { overunder }, now: () => clock, random: () => 0.42,
    loadContent: (g, id) => SETS[id] ?? null, listContent: () => Object.entries(SETS).map(([id, s]) => ({ id, title: s.title })),
  });
  room.chooseGame('overunder');
  const ps = Array.from({ length: players }, (_, i) => room.join({ name: `P${i + 1}` }));
  for (const p of ps) room.setConnected(p.id, true);
  const g = room.game;
  const msg = (p, m) => room.playerMessage(p.id, m);
  const view = (p) => room.playerView(p.id).game;
  const wait = (ms) => { clock += ms; room.tick(); };
  if (start) { msg(ps[0], { t: 'rules', length, bullseye }); msg(ps[0], { t: 'start' }); }
  return { room, g, ps, msg, view, wait };
}
const rightOf = (g) => { const q = g.questions[g.index]; return q.a > q.line ? 'more' : 'less'; };

test('the shipped sets are valid, have no repeats, and every line is a fair way from the answer', () => {
  const seen = new Set();
  for (const [id, set] of Object.entries(SETS)) {
    validateSet(set);
    assert.ok(set.questions.length >= 40, `${id} has plenty of questions`);
    for (const q of set.questions) {
      const k = q.q.toLowerCase();
      assert.ok(!seen.has(k), `no repeated question: ${q.q}`);
      seen.add(k);
      const ratio = Math.max(q.a, q.line) / Math.max(Math.min(q.a, q.line), 1e-9);
      assert.ok(q.a === 0 || ratio >= 1.08, `the line is not too close to the answer: ${q.q}`);
      assert.doesNotMatch(`${q.q} ${q.fact ?? ''} ${q.lineText ?? ''}`, /—/, 'no em dashes');
    }
  }
});

test('numbers are said the way people say them', () => {
  assert.equal(say(1083), '1,083');
  assert.equal(say(1.5), '1.5');
  assert.equal(say(3000000000), '3 billion');
  assert.equal(say(1300000), '1.3 million');
  assert.equal(say(24000000), '24 million');
});

test('a game: intro, vote, reveal, the Bullseye, and a winner', () => {
  const s = setup({ length: 6 });
  assert.equal(s.g.questions.length, 7, 'six questions and the Bullseye');
  assert.equal(s.g.phase, 'intro');
  assert.equal(s.view(s.ps[0]).question.a, null, 'no answer before the reveal');
  assert.throws(() => s.msg(s.ps[0], { t: 'vote', pick: 'more' }), /nothing to answer/);
  s.wait(T.intro);
  assert.equal(s.g.phase, 'vote');
  const right = rightOf(s.g);
  const wrong = right === 'more' ? 'less' : 'more';
  s.msg(s.ps[0], { t: 'vote', pick: right });
  s.msg(s.ps[1], { t: 'vote', pick: wrong });
  assert.throws(() => s.msg(s.ps[0], { t: 'vote', pick: wrong }), /already locked/);
  assert.deepEqual(s.g.publicView().locked.sort(), [s.ps[0].id, s.ps[1].id].sort(), 'the TV sees who locked in');
  assert.ok(!JSON.stringify(s.g.publicView()).includes(`"pick":"${right}"`), 'but not what they picked');
  s.msg(s.ps[2], { t: 'vote', pick: right, sure: true });
  s.room.tick();
  assert.equal(s.g.phase, 'reveal', 'everyone answered: no waiting for the clock');
  const v = s.view(s.ps[0]);
  assert.ok(Number.isFinite(v.question.a));
  assert.equal(v.result.right, right);
  assert.equal(s.ps[0].score, POINTS.right);
  assert.equal(s.ps[1].score, 0);
  assert.equal(s.ps[2].score, POINTS.sureRight);
  assert.equal(s.g.sure[s.ps[2].id], SURE_THINGS - 1);
  // Anyone may move on.
  s.msg(s.ps[1], { t: 'next' });
  assert.equal(s.g.phase, 'intro');
  assert.equal(s.g.index, 1);
  // A Sure Thing that is wrong costs points.
  s.wait(T.intro);
  s.msg(s.ps[1], { t: 'vote', pick: rightOf(s.g) === 'more' ? 'less' : 'more', sure: true });
  s.wait(T.vote);
  assert.equal(s.g.phase, 'reveal', 'the clock ran out');
  assert.equal(s.ps[1].score, POINTS.sureWrong);
  // Use the second Sure Thing, then there are none left.
  s.wait(T.reveal); s.wait(T.intro);
  s.msg(s.ps[2], { t: 'vote', pick: 'more', sure: true });
  s.wait(T.vote); s.wait(T.reveal); s.wait(T.intro);
  assert.throws(() => s.msg(s.ps[2], { t: 'vote', pick: 'more', sure: true }), /no Sure Things/);
  // Run through to the Bullseye.
  while (!s.g.questions[s.g.index].bull) { s.wait(T.vote); s.wait(T.reveal); s.wait(T.intro); }
  assert.equal(s.g.phase, 'vote');
  assert.equal(s.g.publicView().question.line, null, 'no line on the Bullseye');
  assert.throws(() => s.msg(s.ps[0], { t: 'vote', pick: 'more' }), /needs a number/);
  const a = s.g.questions[s.g.index].a;
  const before = s.ps.map((p) => p.score);
  s.msg(s.ps[0], { t: 'guess', value: String(a + 1) });
  s.msg(s.ps[1], { t: 'guess', value: a * 3 });
  s.msg(s.ps[2], { t: 'guess', value: `${a - 1}` });
  s.room.tick();
  assert.equal(s.g.phase, 'reveal');
  assert.equal(s.ps[0].score - before[0], POINTS.bullseye, 'a tie for closest scores for both');
  assert.equal(s.ps[2].score - before[2], POINTS.bullseye);
  assert.equal(s.ps[1].score - before[1], 0);
  s.wait(T.bullReveal);
  assert.equal(s.g.phase, 'over');
  const top = Math.max(...s.ps.map((p) => p.score));
  assert.deepEqual(s.g.publicView().winners.sort(), s.ps.filter((p) => p.score === top).map((p) => p.id).sort());
  // Play again: scores start over, the Sure Things come back, and the questions are new.
  const asked = new Set(s.g.questions.map((q) => q.q));
  s.msg(s.ps[1], { t: 'play-again' });
  assert.equal(s.g.phase, 'intro');
  assert.ok(s.ps.every((p) => p.score === 0));
  assert.equal(s.g.sure[s.ps[2].id], SURE_THINGS);
  assert.ok(s.g.questions.every((q) => !asked.has(q.q)), 'no repeats in the next game');
  s.msg(s.ps[2], { t: 'end-game' });
  assert.equal(s.g.phase, 'lobby');
});

test('a dead-on Bullseye scores more, and the Bullseye can be switched off', () => {
  const s = setup({ length: 6 });
  while (!s.g.questions[s.g.index]?.bull) { s.wait(T.intro); s.wait(T.vote); s.wait(T.reveal); }
  s.wait(T.intro);
  s.msg(s.ps[0], { t: 'guess', value: s.g.questions[s.g.index].a });
  s.wait(T.guess);
  assert.equal(s.ps[0].score, POINTS.exact);
  const t = setup({ length: 10, bullseye: false });
  assert.equal(t.g.questions.length, 10);
  assert.ok(t.g.questions.every((q) => !q.bull));
});

test('rules only change in the lobby; the game needs two players; it saves and restores', () => {
  const lone = setup({ players: 1, start: false });
  assert.throws(() => lone.msg(lone.ps[0], { t: 'start' }), /at least 2/);
  assert.throws(() => lone.msg(lone.ps[0], { t: 'rules', length: 7 }), /questions/);
  lone.msg(lone.ps[0], { t: 'rules', setId: 'brain-busters' });
  assert.equal(lone.g.publicView().setTitle, 'Brain Busters');
  const s = setup();
  assert.throws(() => s.msg(s.ps[0], { t: 'rules', length: 10 }), /before the game starts/);
  s.wait(T.intro);
  s.msg(s.ps[0], { t: 'vote', pick: 'less' });
  const saved = JSON.parse(JSON.stringify(s.room.toJSON()));
  const r = new Room({ games: { overunder }, now: () => 5000, loadContent: (g, id) => SETS[id] ?? null, listContent: () => [] });
  assert.equal(r.restore(saved), true);
  assert.equal(r.game.phase, 'vote');
  assert.equal(r.game.votes[s.ps[0].id].pick, 'less');
  assert.ok(r.game.publicView().timer.leftMs > 0, 'the clock starts again');
});
