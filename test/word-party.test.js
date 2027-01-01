import test from 'node:test';
import assert from 'node:assert/strict';
import { GAMES } from '../games/index.js';
import { Room } from '../room.js';

function setup(game, count = 3) {
  let now = 0;
  const room = new Room({ games: GAMES, random: () => 0, now: () => now });
  room.chooseGame(game);
  const players = Array.from({ length: count }, (_, i) => {
    const player = room.join({ name: `Player ${i + 1}` });
    room.setConnected(player.id, true);
    return player.id;
  });
  const publicGame = () => room.publicView().game;
  const phone = (id) => room.playerView(id).game;
  const send = (id, t, fields = {}) => room.playerMessage(id, { t, step: publicGame().step, ...fields });
  const expire = () => { now += 121_000; room.tick(); };
  return { room, players, publicGame, phone, send, expire };
}

test('Word Link hides submissions, retries with the submitted words, and rotates the pair', () => {
  const { room, players: [a, b, c], publicGame, phone, send } = setup('wordlink');
  send(a, 'start');
  assert.deepEqual(publicGame().roster, ['Player 1', 'Player 2']);
  assert.throws(() => send(c, 'link', { word: 'Outside' }), /Wait for your turn/);
  assert.throws(() => send(a, 'link', { word: 'two words' }), /Enter one word/);
  const firstStep = publicGame().step;
  send(a, 'link', { word: 'Sea' });
  assert.equal(phone(a).me.word, 'Sea');
  assert.equal(phone(b).me.word, null);
  assert.ok(!JSON.stringify(publicGame()).includes('"Sea"'));
  assert.ok(!JSON.stringify(room.hostView().game).includes('"Sea"'));
  send(b, 'link', { word: 'Travel' });
  assert.equal(publicGame().retry, true);
  send(c, 'next');
  assert.deepEqual(publicGame().prompts, ['Sea', 'Travel']);
  send(a, 'link', { word: 'Ship', step: firstStep });
  assert.equal(phone(a).me.word, null);
  send(a, 'link', { word: ' Ship ' });
  send(a, 'link', { word: 'Boat' });
  send(b, 'link', { word: 'ship' });
  assert.deepEqual(publicGame().players.map((p) => p.score), [2, 2, 0]);
  send(a, 'next');
  assert.deepEqual(publicGame().roster, ['Player 2', 'Player 3']);
});

test('Word Link uses connected seats and can finish a round after a phone disconnects', () => {
  const { room, players: [a, b], publicGame, send, expire } = setup('wordlink', 2);
  room.setConnected(b, false);
  assert.throws(() => send(a, 'start'), /Connect at least 2 players/);
  room.setConnected(b, true);
  send(a, 'start');
  send(a, 'link', { word: 'Novel' });
  room.setConnected(b, false);
  expire();
  assert.equal(publicGame().phase, 'result');
  assert.deepEqual(publicGame().prompts, ['Novel', 'No answer']);
  assert.equal(publicGame().retry, false);
});

test('Odd One In shows the word only to the group, keeps votes private, and supports a steal', () => {
  const { room, players: [a, b, c], publicGame, phone, send } = setup('oddonein');
  send(b, 'start');
  assert.equal(phone(a).me.impostor, true);
  assert.equal(phone(a).me.secret, undefined);
  const secret = phone(b).me.secret;
  assert.equal(phone(c).me.secret, secret);
  assert.ok(!JSON.stringify(publicGame()).includes(secret));
  assert.ok(!JSON.stringify(room.hostView().game).includes(secret));
  send(b, 'open-vote');
  assert.throws(() => send(a, 'vote', { target: a }), /Vote for another player/);
  send(b, 'vote', { target: a });
  assert.equal(phone(b).me.vote, a);
  assert.equal(phone(c).me.vote, null);
  assert.equal(publicGame().phase, 'vote');
  send(a, 'vote', { target: b });
  send(c, 'vote', { target: a });
  assert.equal(publicGame().phase, 'guess');
  assert.ok(!JSON.stringify(publicGame()).includes(secret));
  assert.throws(() => send(b, 'guess', { word: secret }), /Only the impostor/);
  send(a, 'guess', { word: secret.toUpperCase() });
  assert.equal(publicGame().line, 'The impostor escapes!');
  assert.equal(publicGame().prompts[0], secret);
  assert.deepEqual(publicGame().players.map((p) => p.score), [2, 0, 0]);
});

test('Odd One In restores private voting and awards the group when the impostor misses', () => {
  const { room, players: [a, b, c], publicGame, send } = setup('oddonein');
  send(a, 'start');
  send(a, 'open-vote');
  send(b, 'vote', { target: a });
  const resumed = new Room({ games: GAMES });
  assert.equal(resumed.restore(JSON.parse(JSON.stringify(room.toJSON()))), true);
  assert.deepEqual(resumed.publicView().game.prompts, publicGame().prompts);
  assert.equal(resumed.playerView(b).game.me.vote, a);
  const step = resumed.publicView().game.step;
  resumed.playerMessage(a, { t: 'vote', target: c, step });
  resumed.playerMessage(c, { t: 'vote', target: a, step });
  resumed.playerMessage(a, { t: 'guess', word: 'Pot roast', step: resumed.publicView().game.step });
  assert.equal(resumed.publicView().game.line, 'The group wins this round!');
  assert.deepEqual(resumed.publicView().game.players.map((p) => p.score), [0, 1, 1]);
});

test('Odd One In resolves tied votes, reaches final scores, and restarts with fresh scores', () => {
  const { players: [a, b, c], publicGame, send, expire } = setup('oddonein');
  send(a, 'start');
  for (let round = 1; round <= 5; round += 1) {
    assert.equal(publicGame().round, round);
    expire();
    send(a, 'vote', { target: b });
    send(b, 'vote', { target: c });
    send(c, 'vote', { target: a });
    assert.match(publicGame().detail, /vote was tied/);
    send(c, 'next');
  }
  assert.equal(publicGame().phase, 'over');
  assert.equal(publicGame().players.reduce((sum, p) => sum + p.score, 0), 10);
  send(b, 'play-again');
  assert.equal(publicGame().round, 1);
  assert.deepEqual(publicGame().players.map((p) => p.score), [0, 0, 0]);
});
