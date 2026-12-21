import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Room } from '../room.js';
import { GAMES } from '../games/index.js';
import { boardFor, CHARACTERS, COUNT, dealPhotos, PHOTO_COUNT, PORTRAIT_NAMES, ROUND_PHOTOS } from '../games/guesswho/characters.js';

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

test('the board has 24 cards, each named for the person in its portrait, and keeps the legacy fallback traits', () => {
  assert.equal(COUNT, 24);
  assert.equal(new Set(CHARACTERS.map((c) => c.name)).size, 24);
  assert.deepEqual(CHARACTERS.map((c) => c.name), PORTRAIT_NAMES.slice(0, COUNT));
  const sig = (c) => [c.skin, c.hairName, c.style, c.eyeName, c.glasses, c.hat, c.beard, c.mustache].join('|');
  assert.equal(new Set(CHARACTERS.map(sig)).size, 24, 'no two faces share every trait');
  for (const c of CHARACTERS) {
    assert.match(c.skin, /^#[0-9a-f]{6}$/);
    assert.ok(['short', 'long', 'bob', 'curly', 'bun', 'pony', 'mohawk', 'bald'].includes(c.style), c.name);
    assert.ok(['none', 'cap', 'beanie', 'top'].includes(c.hat), c.name);
    assert.equal(c.hat !== 'none', !!c.hatColor, `${c.name}: a hat has a colour`);
  }
});

test('all pool photos are distinct, credited, and identical on web and Apple TV', () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url));
  const credits = JSON.parse(read('../public/games/guesswho/photos/credits.json'));
  assert.equal(credits.length, PHOTO_COUNT);
  assert.equal(new Set(credits.map(c => c.source)).size, PHOTO_COUNT);
  assert.equal(new Set(credits.map(c => c.subject?.toLowerCase())).size, PHOTO_COUNT);
  const hashes = new Set();
  for (let i = 0; i < PHOTO_COUNT; i += 1) {
    const c = boardFor([i])[0];
    assert.equal(c.photo, `gw-photo-${i}`);
    const file = `${c.photo}.jpg`;
    const browser = read(`../public/games/guesswho/photos/${file}`);
    const native = read(`../tv-app/FamilyGameNight/Assets.xcassets/${c.photo}.imageset/${file}`);
    assert.ok(browser.length > 2000 && browser.length < 100_000, c.photo);
    assert.equal(browser.readUInt16BE(0), 0xffd8, 'file has JPEG magic');
    assert.equal(browser.compare(native), 0, c.photo);
    hashes.add(createHash('sha256').update(browser).digest('hex'));
    assert.ok(Object.values(c.photoTraits).every(t => typeof t === 'boolean'), c.photo);
    const credit = credits[i];
    assert.equal(credit.id, i);
    assert.match(credit.source, /^https:\/\//);
    assert.ok(credit.subject && credit.author && credit.license && credit.licenseUrl && credit.changes);
  }
  assert.equal(hashes.size, PHOTO_COUNT);
});

test('a card is named by the first name of the person in its portrait, and the name goes with the photo', () => {
  const credits = JSON.parse(readFileSync(new URL('../public/games/guesswho/photos/credits.json', import.meta.url), 'utf8'));
  assert.equal(PORTRAIT_NAMES.length, PHOTO_COUNT);
  // The first word of the credited name, except where a person goes by their middle name; two Amandas get a last initial.
  const goesBy = { 8: 'Everett' };
  const first = credits.map((c, i) => goesBy[i] ?? c.subject.split(' ')[0]);
  const expected = credits.map((c, i) => (first.filter((f) => f === first[i]).length > 1 ? `${first[i]} ${c.subject.split(' ').at(-1)[0]}.` : first[i]));
  assert.deepEqual(PORTRAIT_NAMES, expected);
  assert.equal(new Set(PORTRAIT_NAMES).size, PHOTO_COUNT, 'no two portraits carry the same name');
  for (const id of ROUND_PHOTOS) assert.ok(!/^\s*$/.test(PORTRAIT_NAMES[id]) && PORTRAIT_NAMES[id] !== 'Peaceray', 'only portraits of named people are dealt');
  const board = boardFor([40, 5, 9, 52, ...Array(COUNT - 4).fill(0)]);
  assert.deepEqual(board.slice(0, 4).map((c) => [c.id, c.name, c.photo]), [[0, 'Brian', 'gw-photo-40'], [1, 'Dylan', 'gw-photo-5'], [2, 'Amanda L.', 'gw-photo-9'], [3, 'Amanda J.', 'gw-photo-52']]);
});

test('a room never repeats a face until the whole pool has been shown', () => {
  for (const pool of [48, 60, 100]) {
    const ids = Array.from({ length: pool }, (_, i) => i);
    for (const rng of [() => 0, () => 0.99, lcg(7)]) {
      let previous = [], seen = [];
      for (let round = 0; round < 12; round += 1) {
        const next = dealPhotos(previous, rng, ids, COUNT, seen);
        assert.equal(new Set(next).size, COUNT);
        const fresh = next.filter((id) => !seen.includes(id)).length;
        assert.equal(fresh, Math.min(COUNT, pool - new Set(seen).size), `round ${round} of a ${pool}-face pool deals every unseen face first`);
        seen = [...new Set([...seen, ...next])];
        if (seen.length === pool) seen = [...next];   // the same reset the game applies
        previous = next;
      }
    }
  }
});

test('the room remembers the faces it dealt, across a save and a restore', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  const first = s.g.publicView().board.map((c) => c.photo);
  const saved = JSON.parse(JSON.stringify(s.g.toJSON()));
  assert.equal(saved.seen.length, COUNT);
  const restored = setup();
  restored.g.restore(saved);
  restored.msg(restored.ps[0], { t: 'guess', id: restored.g.secret[1] });
  restored.msg(restored.ps[1], { t: 'play-again' });
  const second = restored.g.publicView().board.map((c) => c.photo);
  assert.equal(second.filter((p) => first.includes(p)).length, Math.max(0, 2 * COUNT - ROUND_PHOTOS.length));
  restored.g.restore({ ...saved, seen: ['junk', -1, 9999, 3, 3] });
  assert.deepEqual(restored.g.toJSON().seen, [3]);
});

test('the call-outs name the person dealt to the face, not the slot', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  s.msg(s.ps[0], { t: 'guess', id: s.g.secret[1] });
  s.msg(s.ps[1], { t: 'play-again' });   // a new round deals every slot a different portrait
  const board = s.g.publicView().board;
  const face = s.g.secret[0];
  assert.notEqual(board[face].name, CHARACTERS[face].name);
  s.msg(s.ps[1], { t: 'guess', id: face });
  assert.equal(s.g.publicView().lineText.next, `P2 guessed ${board[face].name}`);
});

test('rounds use as many different portraits as possible even with a constant picker', () => {
  for (const count of [24, 25, 47, 48, 61]) {
    for (const rng of [() => 0, () => 0.5, () => 1, lcg(211)]) {
      let previous = CHARACTERS.map((c) => c.id);
      for (let i = 0; i < 12; i += 1) {
        const next = dealPhotos(previous, rng, Array.from({ length: count }, (_, i) => i));
        assert.equal(new Set(next).size, COUNT);
        assert.ok(next.every((id) => id >= 0 && id < count));
        assert.ok(next.every((id, slot) => id !== previous[slot]));
        assert.equal(next.filter((id) => !previous.includes(id)).length, Math.min(COUNT, count - COUNT));
        previous = next;
      }
    }
  }
});

test('the room deals one shared board per round, keeps it on restart and changes it on rematch', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  const first = s.g.publicView().board;
  assert.deepEqual(s.view(s.ps[0]).board, first);
  assert.deepEqual(s.view(s.ps[1]).board, first);
  assert.equal(new Set(first.map((c) => c.photo)).size, COUNT);
  assert.ok(first.every((c) => ROUND_PHOTOS.some((id) => c.photo === `gw-photo-${id}`)));
  const saved = JSON.parse(JSON.stringify(s.g.toJSON()));
  const restored = setup();
  restored.g.restore(saved);
  assert.deepEqual(restored.g.publicView().board, first);
  restored.g.restore({ ...saved, photos: Array(COUNT).fill(0) });
  assert.deepEqual(restored.g.publicView().board, CHARACTERS);
  s.msg(s.ps[0], { t: 'guess', id: s.g.secret[1] });
  assert.deepEqual(s.g.publicView().board, first);
  s.msg(s.ps[1], { t: 'play-again' });
  const second = s.g.publicView().board;
  assert.deepEqual(second.map((c) => c.id), first.map((c) => c.id));
  assert.ok(second.every((c, i) => c.photo !== first[i].photo));
  assert.equal(second.filter((c) => !first.some((x) => x.photo === c.photo)).length, COUNT);
  assert.deepEqual(second, s.view(s.ps[1]).board);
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
