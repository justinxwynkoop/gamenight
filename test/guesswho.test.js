import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Room } from '../room.js';
import { GAMES } from '../games/index.js';
import { CHARACTERS, COUNT } from '../games/guesswho/characters.js';

function lcg(seed = 11) { let n = seed; return () => { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648; }; }

function setup({ players = 2 } = {}) {
  const room = new Room({ games: GAMES, now: () => 1000, random: lcg() });
  room.chooseGame('guesswho');
  const ps = Array.from({ length: players }, (_, i) => room.join({ name: `P${i + 1}` }));
  for (const p of ps) room.setConnected(p.id, true);
  const g = room.game;
  const msg = (p, m) => room.playerMessage(p.id, m);
  const view = (p) => room.playerView(p.id).game;
  return { room, g, ps, msg, view };
}

test('the board keeps 24 fictional card names and the legacy fallback traits', () => {
  assert.equal(COUNT, 24);
  assert.equal(new Set(CHARACTERS.map((c) => c.name)).size, 24);
  const sig = (c) => [c.skin, c.hairName, c.style, c.eyeName, c.glasses, c.hat, c.beard, c.mustache].join('|');
  assert.equal(new Set(CHARACTERS.map(sig)).size, 24, 'no two faces share every trait');
  for (const c of CHARACTERS) {
    assert.match(c.skin, /^#[0-9a-f]{6}$/);
    assert.ok(['short', 'long', 'bob', 'curly', 'bun', 'pony', 'mohawk', 'bald'].includes(c.style), c.name);
    assert.ok(['none', 'cap', 'beanie', 'top'].includes(c.hat), c.name);
    assert.equal(c.hat !== 'none', !!c.hatColor, `${c.name}: a hat has a colour`);
  }
});

test('all 24 photo cards are distinct, credited, and identical on web and Apple TV', () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url));
  const credits = JSON.parse(read('../public/games/guesswho/photos/credits.json'));
  assert.equal(credits.length, COUNT);
  assert.equal(new Set(credits.map(c => c.source)).size, COUNT);
  assert.equal(new Set(credits.map(c => c.subject?.toLowerCase())).size, COUNT);
  const hashes = new Set();
  for (const c of CHARACTERS) {
    assert.equal(c.photo, `gw-photo-${c.id}`, c.name);
    const file = `${c.photo}.jpg`;
    const browser = read(`../public/games/guesswho/photos/${file}`);
    const native = read(`../tv-app/FamilyGameNight/Assets.xcassets/${c.photo}.imageset/${file}`);
    assert.ok(browser.length > 2000 && browser.length < 100_000, c.photo);
    assert.equal(browser.readUInt16BE(0), 0xffd8, 'file has JPEG magic');
    assert.equal(browser.compare(native), 0, c.photo);
    hashes.add(createHash('sha256').update(browser).digest('hex'));
    assert.ok(Object.values(c.photoTraits).every(t => typeof t === 'boolean'), c.photo);
    const credit = credits[c.id];
    assert.equal(credit.id, c.id);
    assert.match(credit.source, /^https:\/\//);
    assert.ok(credit.author && credit.license);
  }
  assert.equal(hashes.size, COUNT);
});

test('two players are needed, a third is not allowed in, and either one can start', () => {
  const s = setup({ players: 1 });
  assert.throws(() => s.msg(s.ps[0], { t: 'start' }), /needs 2 players/);
  s.ps.push(s.room.join({ name: 'P2' })); s.room.setConnected(s.ps[1].id, true);
  assert.throws(() => s.room.join({ name: 'P3' }));
  s.msg(s.ps[1], { t: 'start' });
  assert.equal(s.g.phase, 'playing');
  assert.equal(s.g.turn, 0);
});

test('each player is dealt a different secret face that only their own phone sees', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  const [a, b] = s.g.secret;
  assert.notEqual(a, b);
  assert.equal(s.view(s.ps[0]).me.secret, a);
  assert.equal(s.view(s.ps[1]).me.secret, b);
  const pub = JSON.stringify(s.room.publicView());
  assert.equal(s.room.publicView().game.secrets, null);
  assert.ok(!pub.includes('"secret"'), 'no secret in the shared view');
  assert.equal(s.room.hostView?.()?.game?.secrets ?? null, null);
});

test('flipping faces is private, works out of turn, and only the count is shared', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  s.msg(s.ps[1], { t: 'flip', id: 3 });
  s.msg(s.ps[1], { t: 'flip', id: 5 });
  assert.deepEqual(s.view(s.ps[1]).me.down, [3, 5]);
  assert.deepEqual(s.view(s.ps[0]).me.down, []);
  assert.deepEqual(s.room.publicView().game.players.map((p) => p.left), [24, 22]);
  s.msg(s.ps[1], { t: 'flip', id: 3 });
  assert.deepEqual(s.view(s.ps[1]).me.down, [5]);
  s.msg(s.ps[1], { t: 'reset' });
  assert.deepEqual(s.view(s.ps[1]).me.down, []);
  assert.throws(() => s.msg(s.ps[0], { t: 'flip', id: 99 }), /not on the board/);
  assert.throws(() => s.msg(s.ps[0], { t: 'flip', id: 'x' }), /not on the board/);
});

test('turns pass only when the player asking ends theirs', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  assert.throws(() => s.msg(s.ps[1], { t: 'end-turn' }), /not your turn/);
  s.msg(s.ps[0], { t: 'end-turn' });
  assert.equal(s.g.turn, 1);
  assert.equal(s.view(s.ps[1]).me.myTurn, true);
  assert.equal(s.view(s.ps[0]).me.myTurn, false);
  assert.throws(() => s.msg(s.ps[0], { t: 'guess', id: 0 }), /not your turn/);
});

test('a right guess wins, a wrong guess loses, and everything is shown at the end', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  s.msg(s.ps[0], { t: 'guess', id: s.g.secret[1] });
  assert.equal(s.g.phase, 'over');
  assert.equal(s.g.winner, 0);
  const pub = s.room.publicView().game;
  assert.deepEqual(pub.secrets, s.g.secret);
  assert.equal(pub.last.correct, true);
  assert.equal(pub.players[0].wins, 1);
  assert.match(pub.lineText.text, /P1 wins/);
  s.msg(s.ps[1], { t: 'play-again' });
  assert.equal(s.g.phase, 'playing');
  assert.equal(s.g.turn, 1, 'the other player asks first in the rematch');
  const wrong = (s.g.secret[0] + 1) % COUNT === s.g.secret[1] ? (s.g.secret[0] + 2) % COUNT : (s.g.secret[0] + 1) % COUNT;
  s.msg(s.ps[1], { t: 'guess', id: wrong === s.g.secret[0] ? (wrong + 1) % COUNT : wrong });
  assert.equal(s.g.winner, 0, 'a wrong guess hands the win to the other player');
  assert.equal(s.room.publicView().game.players[0].wins, 2);
  assert.match(s.room.publicView().game.lineText.next, /wrong/);
});

test('end game goes back to the lobby and clears the wins; nobody can be removed mid-game', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  assert.ok(s.g.removeBlocked());
  s.msg(s.ps[0], { t: 'guess', id: s.g.secret[1] });
  s.msg(s.ps[1], { t: 'end-game' });
  assert.equal(s.g.phase, 'lobby');
  assert.deepEqual(s.room.publicView().game.players.map((p) => p.wins), [0, 0]);
  assert.equal(s.g.removeBlocked(), null);
});

test('a game survives being saved and restored, secrets and flipped faces included', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  s.msg(s.ps[0], { t: 'flip', id: 7 });
  s.msg(s.ps[0], { t: 'end-turn' });
  const saved = JSON.parse(JSON.stringify(s.g.toJSON()));
  const s2 = setup();
  s2.g.restore(saved);
  assert.equal(s2.g.phase, 'playing');
  assert.deepEqual(s2.g.secret, s.g.secret);
  assert.deepEqual([...s2.g.down[0]], [7]);
  assert.equal(s2.g.turn, 1);
  const broken = setup();
  broken.g.restore({ phase: 'playing', secret: [null, 3] });
  assert.equal(broken.g.phase, 'lobby');
});
