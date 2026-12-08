import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../room.js';
import { GAMES } from '../games/index.js';
import { SIZE, SHIPS, checkFleet, randomFleet, shipCells } from '../games/battleship/game.js';

/** A fleet laid out in rows 0 to 4, one ship a row, from the left edge: easy to aim at. */
const rowFleet = () => SHIPS.map((s, i) => ({ name: s.name, r: i, c: 0, dir: 'h' }));
/** Another: columns 9 down to 5 from the top. */
const colFleet = () => SHIPS.map((s, i) => ({ name: s.name, r: 0, c: 9 - i, dir: 'v' }));

/** A repeatable stream of numbers in [0, 1) (the room's own random generator is a constant in the other tests). */
function lcg(seed = 7) { let n = seed; return () => { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648; }; }

function setup({ players = 2 } = {}) {
  const room = new Room({ games: GAMES, now: () => 1000, random: lcg() });
  room.chooseGame('battleship');
  const ps = Array.from({ length: players }, (_, i) => room.join({ name: `P${i + 1}` }));
  for (const p of ps) room.setConnected(p.id, true);
  const g = room.game;
  const msg = (p, m) => room.playerMessage(p.id, m);
  const view = (p) => room.playerView(p.id).game;
  /** Both players are ready: P1 has the row fleet, P2 the column fleet. */
  const ready = () => { msg(ps[0], { t: 'start' }); msg(ps[0], { t: 'place', ships: rowFleet() }); msg(ps[1], { t: 'place', ships: colFleet() }); };
  return { room, g, ps, msg, view, ready };
}
/** Fires every square of a ship (P1's `rowFleet` ship number `i`), with P2 firing misses in between on a spare corner. */
function sink(s, shooter, other, cells, spare) {
  let k = 0;
  for (const [r, c] of cells) {
    s.msg(s.ps[shooter], { t: 'fire', r, c });
    if (s.g.phase === 'over') return;
    s.msg(s.ps[other], { t: 'fire', r: spare[k][0], c: spare[k][1] });
    k += 1;
  }
}

test('a fleet is five ships, each once, on the grid and not on top of each other', () => {
  assert.equal(checkFleet(rowFleet()).length, 5);
  assert.deepEqual(shipCells(3, 2, 4, 'v'), [[2, 4], [3, 4], [4, 4]]);
  assert.throws(() => checkFleet(rowFleet().slice(1)), /all 5 ships/);
  assert.throws(() => checkFleet(rowFleet().map((s) => (s.name === 'Carrier' ? { ...s, c: 6 } : s))), /edge/);       // 5 squares from column 6 hangs off
  assert.throws(() => checkFleet(rowFleet().map((s) => (s.name === 'Cruiser' ? { ...s, r: 0 } : s))), /on top of/);
  assert.throws(() => checkFleet(rowFleet().map((s) => (s.name === 'Cruiser' ? { ...s, dir: 'x' } : s))), /not on the grid/);
  assert.throws(() => checkFleet([...rowFleet().slice(0, 4), { name: 'Destroyer', r: 4, c: 0, dir: 'h' }, { name: 'Destroyer', r: 5, c: 0, dir: 'h' }].slice(0, 5).map((s, i) => (i === 4 ? { ...s, name: 'Battleship' } : s))), /once/);
});

test('a random fleet is always a legal one', () => {
  const rng = lcg(1);
  for (let i = 0; i < 50; i++) {
    const fleet = randomFleet(rng);
    const cells = fleet.flatMap((f) => f.cells);
    assert.equal(new Set(cells.map(([r, c]) => `${r},${c}`)).size, 17, 'no two ships share a square');
    assert.equal(checkFleet(fleet.map(({ name, r, c, dir }) => ({ name, r, c, dir }))).length, 5);
  }
});

test('two players, either starts; nobody else can join', () => {
  const s = setup({ players: 1 });
  assert.throws(() => s.msg(s.ps[0], { t: 'start' }), /needs 2 players/);
  const second = s.room.join({ name: 'P2' });
  s.room.setConnected(second.id, true);
  assert.throws(() => s.room.join({ name: 'P3' }), /full/);
  s.msg(second, { t: 'start' });
  assert.equal(s.g.phase, 'placing');
  assert.throws(() => s.msg(second, { t: 'start' }), /already under way/);
  assert.equal(s.g.publicView().maxPlayers, 2);
});

test('the shooting starts when both fleets are placed, and a fleet can be taken back until then', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  assert.throws(() => s.msg(s.ps[0], { t: 'fire', r: 0, c: 0 }), /no game to play/);
  s.msg(s.ps[0], { t: 'place', ships: rowFleet() });
  assert.deepEqual(s.g.publicView().players.map((p) => p.ready), [true, false]);
  assert.equal(s.g.phase, 'placing');
  s.msg(s.ps[0], { t: 'unplace' });
  assert.deepEqual(s.g.publicView().players.map((p) => p.ready), [false, false]);
  s.msg(s.ps[0], { t: 'place', ships: rowFleet() });
  s.msg(s.ps[1], { t: 'place', ships: colFleet() });
  assert.equal(s.g.phase, 'playing');
  assert.equal(s.g.publicView().turn, 0);
  assert.throws(() => s.msg(s.ps[0], { t: 'unplace' }), /cannot change/);
  assert.throws(() => s.msg(s.ps[0], { t: 'place', ships: rowFleet() }), /already/);
});

test('the Random button sends back a legal fleet without placing it', () => {
  const s = setup();
  s.msg(s.ps[0], { t: 'start' });
  const reply = s.msg(s.ps[0], { t: 'random' });
  assert.equal(reply.t, 'fleet');
  assert.equal(checkFleet(reply.ships).length, 5);
  assert.equal(s.g.publicView().players[0].ready, false);
});

test('shots: a miss, a hit, and a hit that sinks the ship and names it; turns alternate', () => {
  const s = setup();
  s.ready();
  assert.throws(() => s.msg(s.ps[1], { t: 'fire', r: 0, c: 9 }), /not your turn/);
  s.msg(s.ps[0], { t: 'pick', r: 5, c: 5 });
  assert.deepEqual(s.g.publicView().hover, { r: 5, c: 5 });
  s.msg(s.ps[0], { t: 'fire', r: 9, c: 0 });                        // P2's waters: columns 5 to 9 from row 0 down, so this is a miss
  let v = s.g.publicView();
  assert.equal(v.last.result, 'miss');
  assert.equal(v.hover, null, 'the crosshair clears once a shot is fired');
  assert.equal(v.turn, 1);
  assert.equal(v.waters[1].grid[9][0], 'miss');
  s.msg(s.ps[1], { t: 'fire', r: 4, c: 0 });                        // P1's Destroyer is row 4, columns 0 and 1
  v = s.g.publicView();
  assert.equal(v.last.result, 'hit');
  assert.equal(v.waters[0].grid[4][0], 'hit');
  assert.deepEqual(v.waters[0].sunk, []);
  s.msg(s.ps[0], { t: 'fire', r: 8, c: 0 });
  s.msg(s.ps[1], { t: 'fire', r: 4, c: 1 });                        // the second square of the Destroyer
  v = s.g.publicView();
  assert.equal(v.last.result, 'sunk');
  assert.equal(v.last.ship, 'Destroyer');
  assert.deepEqual(v.waters[0].sunk.map((x) => x.name), ['Destroyer']);
  assert.deepEqual(v.waters[0].afloat.map((x) => x.name), ['Carrier', 'Battleship', 'Cruiser', 'Submarine']);
  assert.throws(() => s.msg(s.ps[0], { t: 'fire', r: 9, c: 0 }), /already fired/);
  assert.throws(() => s.msg(s.ps[0], { t: 'fire', r: 10, c: 0 }), /grid/);
  assert.throws(() => s.msg(s.ps[0], { t: 'pick', r: 9, c: 0 }), /already fired/);
});

test('the first to sink the whole fleet wins; wins carry over rematches and the first shooter alternates', () => {
  const s = setup();
  s.ready();
  // P1 shoots every square of P2's column fleet; P2 wastes shots on empty squares.
  const targets = SHIPS.flatMap((def, i) => shipCells(def.size, 0, 9 - i, 'v'));
  const spare = Array.from({ length: 30 }, (_, i) => [9 - Math.floor(i / 5), 5 + (i % 5)]).filter(([r, c]) => !targets.some(([tr, tc]) => tr === r && tc === c));
  // P2's shots at P1's row fleet: squares P1 has no ship on (rows 5 to 9).
  const misses = Array.from({ length: 30 }, (_, i) => [5 + Math.floor(i / 10), i % 10]);
  void spare;
  targets.forEach(([r, c], k) => {
    if (s.g.phase === 'over') return;
    s.msg(s.ps[0], { t: 'fire', r, c });
    if (s.g.phase !== 'over') s.msg(s.ps[1], { t: 'fire', r: misses[k][0], c: misses[k][1] });
  });
  const v = s.g.publicView();
  assert.equal(v.phase, 'over');
  assert.equal(v.winner, 0);
  assert.deepEqual(v.players.map((p) => p.wins), [1, 0]);
  assert.match(v.lineText.text, /P1 wins/);
  assert.equal(v.waters[1].sunk.length, 5, 'every ship of the loser is shown sunk');
  assert.equal(v.waters[0].reveal.length, 5, 'the winner\'s surviving ships are revealed after the game');
  assert.throws(() => s.msg(s.ps[1], { t: 'fire', r: 0, c: 0 }), /no game to play/);
  s.msg(s.ps[1], { t: 'play-again' });
  assert.equal(s.g.phase, 'placing');
  assert.equal(s.g.publicView().firstMover, 1, 'P2 shoots first in the rematch');
  assert.deepEqual(s.g.publicView().players.map((p) => p.wins), [1, 0]);
  assert.throws(() => s.msg(s.ps[0], { t: 'play-again' }), /not over/);
});

test('secrets: the TV and host never see a fleet, and a phone sees only its own', () => {
  const s = setup();
  s.ready();
  const fleetCells = (fleet) => fleet.flatMap((f) => shipCells(f.size ?? SHIPS.find((x) => x.name === f.name).size, f.r, f.c, f.dir));
  const text = JSON.stringify(s.g.publicView());
  assert.ok(!text.includes('"fleet"') && !text.includes('"cells"'), 'no fleet in the public view');
  assert.equal(JSON.stringify(s.g.hostView()), text, 'the host sees what the TV sees');
  assert.deepEqual(s.g.publicView().waters.map((w) => w.sunk), [[], []]);
  const a = s.view(s.ps[0]); const b = s.view(s.ps[1]);
  assert.deepEqual(fleetCells(a.me.fleet), fleetCells(rowFleet()));
  assert.deepEqual(fleetCells(b.me.fleet), fleetCells(colFleet()));
  assert.ok(!JSON.stringify({ ...a, me: null }).includes('"Carrier","size":5,"r":0,"c":9'), 'P1 does not see where P2 hid the Carrier');
  // While placing, nobody can see anything about the other fleet but "ready".
  const t = setup();
  t.msg(t.ps[0], { t: 'start' });
  t.msg(t.ps[0], { t: 'place', ships: rowFleet() });
  assert.equal(t.view(t.ps[1]).me.fleet, null);
  assert.equal(t.view(t.ps[1]).waters, null);
  assert.deepEqual(t.view(t.ps[1]).players.map((p) => p.ready), [true, false]);
});

test('ending the game goes back to the lobby and clears the wins; nobody can be removed mid-game', () => {
  const s = setup();
  s.ready();
  assert.throws(() => s.room.removePlayer(s.ps[0].id), /before the game starts/);
  s.msg(s.ps[1], { t: 'end-game' });
  const v = s.g.publicView();
  assert.equal(v.phase, 'lobby');
  assert.deepEqual(v.players.map((p) => p.wins), [0, 0]);
  s.room.removePlayer(s.ps[1].id);
  assert.equal(s.room.players.length, 1);
});

test('a host page can start, end and play again; the game survives a save and restore (fleets and shots included)', () => {
  const s = setup();
  s.room.setHosts(1);
  s.room.act('start');
  s.msg(s.ps[0], { t: 'place', ships: rowFleet() });
  s.msg(s.ps[1], { t: 'place', ships: colFleet() });
  s.msg(s.ps[0], { t: 'fire', r: 0, c: 9 });
  s.msg(s.ps[1], { t: 'fire', r: 0, c: 0 });
  const saved = JSON.parse(JSON.stringify(s.g));
  const room2 = new Room({ games: GAMES, now: () => 1000, random: () => 0.5 });
  room2.chooseGame('battleship');
  for (const p of s.ps) room2.players.push({ ...p });
  room2.game.restore(saved);
  assert.deepEqual(room2.game.publicView().waters, s.g.publicView().waters);
  assert.equal(room2.game.publicView().turn, 0);
  assert.deepEqual(room2.game.playerView(s.ps[0]).me.fleet, s.g.playerView(s.ps[0]).me.fleet);
  s.room.act('endGame');
  assert.equal(s.g.phase, 'lobby');
  assert.throws(() => s.room.act('playAgain'), /not over/);
});

test(`the grid is ${SIZE} x ${SIZE} with five ships of 5, 4, 3, 3 and 2`, () => {
  const s = setup();
  const v = s.g.publicView();
  assert.equal(v.size, 10);
  assert.deepEqual(v.ships.map((x) => x.size), [5, 4, 3, 3, 2]);
});
