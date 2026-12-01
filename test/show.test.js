import test from 'node:test';
import assert from 'node:assert/strict';
import { Show, KEEP, crown, finalRound, names } from '../games/show.js';
import { Room } from '../room.js';
import { GAMES } from '../games/index.js';

test('a moment gets a number that only goes up, and only the last few are kept', () => {
  const s = new Show();
  const a = s.say('Hello', { sub: '**Mia** waves', tone: 'fun', at: 100, sounds: ['clap', { n: 'cheer', at: 300 }], ignored: 1 });
  assert.deepEqual(a, { id: 1, text: 'Hello', sub: '**Mia** waves', tone: 'fun', at: 100, sounds: ['clap', { n: 'cheer', at: 300 }] });
  const b = s.sound('boom');
  assert.equal(b.text, undefined, 'sounds alone have no headline');
  for (let i = 0; i < 10; i++) s.say(`n${i}`);
  const v = s.view();
  assert.equal(v.seq, 12);
  assert.equal(v.moments.length, KEEP);
  assert.deepEqual(v.moments.map((m) => m.id), [7, 8, 9, 10, 11, 12]);
  v.moments[0].text = 'changed';
  assert.notEqual(s.view().moments[0].text, 'changed', 'the view is a copy');
});

test('a new leader is called out only when someone new is alone at the top', () => {
  const s = new Show();
  const p = (a, b, c) => [{ id: 'a', name: 'Ann', score: a }, { id: 'b', name: 'Bo', score: b }, { id: 'c', name: 'Cy', score: c }];
  assert.equal(s.lead(p(0, 0, 0)), null, 'nothing on the first look');
  assert.equal(s.lead(p(10, 0, 0)).sub, '**Ann** takes the lead');
  assert.equal(s.lead(p(20, 10, 0)), null, 'the same leader again');
  assert.equal(s.lead(p(20, 20, 0)), null, 'a tie at the top is nobody');
  assert.equal(s.lead(p(20, 30, 0)).sub, '**Bo** takes the lead');
  assert.equal(s.lead(p(5, 9, 3), { low: true }).sub, '**Cy** takes the lead', 'lowest wins at golf');
  s.resetLead();
  assert.equal(s.lead(p(50, 0, 0)), null, 'a new game starts quietly');
  assert.equal(s.lead([{ id: 'a', name: 'Ann', score: 3 }]), null, 'one player leads nobody');
});

test('the winner and the final round have their own callouts', () => {
  const s = new Show();
  const one = crown(s, [{ name: 'Mia', color: '#f00' }]);
  assert.equal(one.text, 'Mia wins!');
  assert.equal(one.big, true);
  assert.ok(one.sounds.includes('vo-winner'));
  assert.equal(crown(s, [{ name: 'The Gals' }], { plural: true }).text, 'The Gals win!');
  const tie = crown(s, [{ name: 'Mia' }, { name: 'Sam' }, { name: 'Jo' }]);
  assert.equal(tie.text, "It's a tie!");
  assert.equal(tie.sub, '**Mia, Sam & Jo** share the win');
  assert.equal(crown(s, []), null);
  assert.equal(finalRound(s, 'Final hole!').text, 'Final hole!');
  assert.equal(names(['A', 'B']), 'A & B');
});

test('the room puts the show in the game view, and a game says its moments there', () => {
  const room = new Room({ games: GAMES, now: () => 1000, random: () => 0.5 });
  room.chooseGame('connectfour');
  const ps = [room.join({ name: 'Red' }), room.join({ name: 'Yellow' })];
  for (const p of ps) room.setConnected(p.id, true);
  assert.deepEqual(room.publicView().game.show, { seq: 0, moments: [] }, 'there from the lobby on, so the first moment is never missed');
  room.playerMessage(ps[0].id, { t: 'start' });
  const g = room.game;
  const drop = (col) => room.playerMessage(ps[g.turn].id, { t: 'drop', col });
  // Red builds three across the bottom; Yellow blocks the open end.
  drop(1); drop(1); drop(2); drop(2); drop(3);
  const red = g.seats[0];
  assert.equal(g.turn, 1);
  drop(0);   // Red can still win at 4
  drop(4);   // Red wins
  const moments = room.publicView().game.show.moments;
  const win = moments.at(-1);
  assert.equal(win.text, `${room.players.find((p) => p.id === red).name} wins!`);
  assert.equal(win.sub, 'Four in a row!');
});

test('Connect Four calls out a block and a double threat', () => {
  const room = new Room({ games: GAMES, now: () => 1000, random: () => 0.5 });
  room.chooseGame('connectfour');
  const ps = [room.join({ name: 'A' }), room.join({ name: 'B' })];
  for (const p of ps) room.setConnected(p.id, true);
  room.playerMessage(ps[0].id, { t: 'start' });
  const g = room.game;
  const drop = (col) => room.playerMessage(ps.find((p) => p.id === g.seats[g.turn]).id, { t: 'drop', col });
  // First mover: 2, 3 along the bottom with both ends open after 4: a double threat once it has three.
  drop(2); drop(2); drop(3); drop(3);
  drop(4);   // three in a row (2, 3, 4) with 1 and 5 both open
  assert.equal(room.show.view().moments.at(-1).text, 'Double threat!');
  drop(1);   // the other player blocks one end
  assert.equal(room.show.view().moments.at(-1).text, 'Blocked!');
});

test('Last Card calls out a Draw Four and a caught player', () => {
  const room = new Room({ games: GAMES, now: () => 1000, random: () => 0.37 });
  room.chooseGame('lastcard');
  const ps = [room.join({ name: 'A' }), room.join({ name: 'B' }), room.join({ name: 'C' })];
  for (const p of ps) room.setConnected(p.id, true);
  room.playerMessage(ps[0].id, { t: 'start' });
  const g = room.game;
  let id = 5000;
  const c = (color, kind) => ({ id: id++, color, kind });
  const mover = g.seats[g.turn];
  g.hands[mover] = [c('wild', 'wild4'), c('blue', '3'), c('blue', '4')];
  g.discard.push(c('red', '5')); g.color = 'red';
  room.playerMessage(mover, { t: 'play', card: g.hands[mover][0].id, color: 'blue' });
  const m = room.show.view().moments.at(-1);
  assert.equal(m.text, 'Draw four!');
  assert.match(m.sub, /picks up 4/);
});

test('the show sounds on the website, in the Apple TV app and in its list of names are the same', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const web = readdirSync('public/builtin-sounds/show').filter((f) => f.endsWith('.mp3')).map((f) => f.slice(0, -4)).sort();
  const tv = readdirSync('tv-app/FamilyGameNight/GameNight/Sounds').filter((f) => f.startsWith('show__')).map((f) => f.slice(6, -4)).sort();
  const swift = readFileSync('tv-app/FamilyGameNight/GameNight/Core/ShowMoments.swift', 'utf8');
  const listed = [...swift.slice(swift.indexOf('enum ShowSounds')).matchAll(/"([a-z-]+)"/g)].map((m) => m[1]).sort();
  assert.deepEqual(tv, web);
  assert.deepEqual(listed, web);
  // Every sound a game asks for is one of them.
  const audio = readFileSync('public/audio.js', 'utf8');
  for (const g of ['overunder', 'nobrainer', 'piechase', 'guysvsgals', 'connectfour', 'reversi', 'lastcard', 'cardgolf', 'spynight']) {
    const src = readFileSync(`games/${g}/game.js`, 'utf8');
    for (const m of src.matchAll(/sounds: \[([^\]]*)\]/g)) {
      for (const n of m[1].matchAll(/'([a-z-]+)'/g)) assert.ok(web.includes(n[1]), `${g} asks for ${n[1]}`);
    }
  }
  for (const n of ['vo-winner', 'cheer', 'popper', 'clap', 'vo-tie', 'riser', 'vo-final-round', 'slam', 'leader']) assert.ok(web.includes(n), n);
  assert.match(audio, /show/);
});

test('Last Card calls out the colour a Wild picks', () => {
  const room = new Room({ games: GAMES, now: () => 1000, random: () => 0.37 });
  room.chooseGame('lastcard');
  const ps = [room.join({ name: 'A' }), room.join({ name: 'B' })];
  for (const p of ps) room.setConnected(p.id, true);
  room.playerMessage(ps[0].id, { t: 'start' });
  const g = room.game;
  const mover = g.seats[g.turn];
  g.hands[mover] = [{ id: 9001, color: 'wild', kind: 'wild' }, { id: 9002, color: 'blue', kind: '3' }, { id: 9003, color: 'red', kind: '4' }];
  room.playerMessage(mover, { t: 'play', card: 9001, color: 'blue' });
  const m = room.show.view().moments.at(-1);
  assert.equal(m.text, 'Wild!');
  assert.equal(m.sub, '**Blue** it is');
});

test('Card Golf calls out a new pair on the table', () => {
  const room = new Room({ games: GAMES, now: () => 1000, random: () => 0.37 });
  room.chooseGame('cardgolf');
  const ps = [room.join({ name: 'A' }), room.join({ name: 'B' })];
  for (const p of ps) room.setConnected(p.id, true);
  room.playerMessage(ps[0].id, { t: 'start' });
  const g = room.game;
  // Everyone turns two cards over; then rig the mover's first column so turning its bottom card makes a pair.
  for (const p of ps) for (const slot of [2, 3]) room.playerMessage(p.id, { t: 'flip', slot });
  const pid = g.seats[g.turn];
  const grid = g.grids[pid];
  grid[0] = { card: { value: 7 }, up: true };
  grid[4] = { card: { value: 7 }, up: false };
  g.discard.push({ value: 7 });
  room.playerMessage(pid, { t: 'take', from: 'discard' });
  room.playerMessage(pid, { t: 'swap', slot: 4 });
  const texts = room.show.view().moments.map((m) => m.text);
  assert.ok(texts.includes('Pair!'), JSON.stringify(texts));
});
