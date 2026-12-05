import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAMES } from '../games/index.js';
import { FOLDERS, topLevel } from '../public/menu-groups.js';

const ids = Object.keys(GAMES);

test('every game is in exactly one folder or stands on its own (Singo Night)', () => {
  const inFolders = Object.values(FOLDERS).flatMap((f) => f.games);
  assert.equal(new Set(inFolders).size, inFolders.length, 'a game is in two folders');
  for (const id of inFolders) assert.ok(GAMES[id], `${id} is in a folder but is not a game`);
  const alone = ids.filter((id) => !inFolders.includes(id));
  assert.deepEqual(alone, ['singo'], 'a game is in no folder (add it to FOLDERS here and to GameFolder in FamilyGame.swift)');
});

test('the top of the menu has the folders and Singo, in order, and no game twice', () => {
  const top = topLevel(ids);
  assert.deepEqual(top.map((t) => t.game ?? t.folder), ['singo', 'trivia', 'party', 'cards', 'twoplayer']);
  const shown = top.flatMap((t) => (t.folder ? t.games : [t.game]));
  assert.deepEqual([...shown].sort(), [...ids].sort());
});

test('a folder with no available games is left out, and a game in no folder still shows', () => {
  const top = topLevel(['jeopardy', 'lastcard', 'newgame']);
  assert.deepEqual(top, [{ folder: 'trivia', games: ['jeopardy'] }, { folder: 'cards', games: ['lastcard'] }, { game: 'newgame' }]);
});

test('the Apple TV app groups the games the same way', () => {
  const swift = readFileSync(new URL('../tv-app/FamilyGameNight/Home/FamilyGame.swift', import.meta.url), 'utf8');
  const block = (name) => {
    const m = swift.match(new RegExp(`case \\.${name}: return \\[([^\\]]*)\\]`));
    assert.ok(m, `FamilyGame.swift has no games list for ${name}`);
    return [...m[1].matchAll(/\.(\w+)/g)].map((x) => x[1].toLowerCase());
  };
  for (const [id, folder] of Object.entries(FOLDERS)) assert.deepEqual(block(id === 'twoplayer' ? 'twoPlayer' : id), folder.games, `${folder.title} differs in FamilyGame.swift`);
});
