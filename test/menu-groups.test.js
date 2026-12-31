import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAMES } from '../games/index.js';
import { ZONES, menuGames, zonesOf, zoneInfo } from '../public/menu-groups.js';

const ids = Object.keys(GAMES);

test('every game is in exactly one zone', () => {
  const inZones = Object.values(ZONES).flatMap((z) => z.games);
  assert.equal(new Set(inZones).size, inZones.length, 'a game is in two zones');
  for (const id of inZones) assert.ok(GAMES[id], `${id} is in a zone but is not a game`);
  const alone = ids.filter((id) => !inZones.includes(id));
  assert.deepEqual(alone, [], 'a game is in no zone (add it to ZONES here and to GameZone in FamilyGame.swift)');
});

test('the menu lists every game once, in zone order', () => {
  const list = menuGames(ids);
  assert.deepEqual(zonesOf(list).map((z) => z.zone), ['music', 'trivia', 'party', 'cards', 'twoplayer']);
  assert.deepEqual(list.map((g) => g.id).sort(), [...ids].sort());
  assert.deepEqual(list.slice(0, 3).map((g) => g.id), ['singo', 'jeopardy', 'feud']);
});

test('a zone with no available games is left out, and a game in no zone still shows under More', () => {
  const list = menuGames(['jeopardy', 'lastcard', 'newgame']);
  assert.deepEqual(list, [{ id: 'jeopardy', zone: 'trivia' }, { id: 'lastcard', zone: 'cards' }, { id: 'newgame', zone: 'more' }]);
  assert.deepEqual(zonesOf(list), [{ zone: 'trivia', first: 0, count: 1 }, { zone: 'cards', first: 1, count: 1 }, { zone: 'more', first: 2, count: 1 }]);
  assert.equal(zoneInfo('more').title, 'More');
});

test('Apple TV leads Trivia with native Ball Drop Blitz and preserves all shared game order', () => {
  const swift = readFileSync(new URL('../tv-app/FamilyGameNight/Home/FamilyGame.swift', import.meta.url), 'utf8');
  const block = (name) => {
    const m = swift.match(new RegExp(`case \\.${name}: return \\[([^\\]]*)\\]`));
    assert.ok(m, `FamilyGame.swift has no games list for ${name}`);
    return [...m[1].matchAll(/\.(\w+)/g)].map((x) => x[1].toLowerCase());
  };
  for (const [id, zone] of Object.entries(ZONES)) assert.deepEqual(block(id === 'twoplayer' ? 'twoPlayer' : id), id === 'trivia' ? ['blitz', ...zone.games] : zone.games, `${zone.title} differs in FamilyGame.swift`);
});
