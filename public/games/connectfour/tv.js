// Connect Four on the browser TV (the Apple TV app draws its own): the board in the middle, the two players either side
// with whose move it is, and the disc the player to move is hovering over a column.
import { h } from '../../common.js';
import { celebrate } from '../../fireworks.js';
import { loadStyles, boardEl, playerAt, DISC_NAMES } from './shared.js';

const playerCard = (g, seat, { lobby = false } = {}) => {
  const p = playerAt(g, seat);
  const disc = seat === 0 ? 'red' : 'yellow';
  const turn = g.phase === 'playing' && g.turn === seat;
  const won = g.phase === 'over' && g.winner === seat;
  if (!p) return h('div', { class: `c4-player c4-seat empty ${disc}` }, h('div', { class: 'big' }), h('div', { class: 'nm' }, 'Waiting…'), h('div', { class: 'tag' }, DISC_NAMES[disc]));
  return h('div', { class: `c4-player ${disc} ${turn ? 'on' : ''} ${won ? 'won' : ''} ${p.connected ? '' : 'off'} ${lobby ? 'c4-seat' : ''}` },
    h('div', { class: 'big' }), h('div', { class: 'nm' }, p.name),
    h('div', { class: 'tag' }, won ? 'Winner!' : turn ? 'Your move' : lobby ? DISC_NAMES[disc] : p.connected ? DISC_NAMES[disc] : 'Away'),
    lobby ? null : h('div', { class: 'wins' }, h('b', {}, String(p.wins)), p.wins === 1 ? ' win' : ' wins'));
};

export function lobby(v, ctx) {
  loadStyles();
  const g = v.game;
  const n = g.players.length;
  return h('div', { class: 'c4-tv' },
    h('div', {}, h('h1', {}, 'Connect ', h('span', {}, 'Four'))),
    h('div', { class: 'c4-lobby' },
      h('div', {},
        h('div', { class: 'c4-say' }, n < g.minPlayers ? `Waiting for ${g.minPlayers - n} more player${g.minPlayers - n === 1 ? '' : 's'}` : 'Ready to play!',
          h('small', {}, n < g.minPlayers ? 'Scan the code to join' : 'Either player presses Start on their phone')),
        h('div', { class: 'c4-seats' }, playerCard(g, 0, { lobby: true }), playerCard(g, 1, { lobby: true })),
        ctx.info?.code ? h('div', { class: 'c4-say' }, h('small', {}, 'or open ', h('b', {}, ctx.info.site), ' and type ', h('b', { class: 'roomcode', style: { color: '#facc15', letterSpacing: '.12em' } }, ctx.info.code))) : null),
      h('div', { class: 'qr-big' }, ctx.qr())),
    h('div', { class: 'c4-say' }, h('small', {}, 'Drop your discs and get four in a row: across, up and down, or diagonally.')));
}

export function render(v, ctx) {
  loadStyles();
  const g = v.game;
  celebrate(g.phase === 'over' && !g.draw ? `c4-${g.moves}-${g.winner}` : null, ['#ef4444', '#facc15', '#ffffff']);
  const mover = g.turn != null ? playerAt(g, g.turn) : null;
  const winner = g.winner != null ? playerAt(g, g.winner) : null;
  const say = g.phase === 'over'
    ? (g.draw ? h('div', { class: 'c4-banner' }, 'It’s a draw!') : h('div', { class: 'c4-banner' }, `${winner?.name ?? 'Someone'} wins!`))
    : h('div', { class: 'c4-say' }, `${mover?.name ?? 'Someone'}’s move`, h('small', {}, g.hover != null ? 'The disc is hovering: drop it!' : 'Pick a column on your phone'));
  return h('div', { class: 'c4-tv' },
    h('div', {}, h('h1', {}, 'Connect ', h('span', {}, 'Four'))),
    h('div', { class: 'c4-main' },
      playerCard(g, 0),
      h('div', {}, boardEl(g, { width: 'min(70vmin, 100%)', hover: g.hover != null && g.turn != null ? { col: g.hover, seat: g.turn } : null }), h('div', { class: 'c4-feet' }, h('i'), h('i'))),
      playerCard(g, 1)),
    h('div', {}, say, g.phase === 'over' ? h('div', { class: 'c4-say' }, h('small', {}, 'Either player can press Play again on their phone')) : null));
}

/** Sounds, from what changed since the last view (the shared cue names). */
export function onChange(prev, view, sound) {
  const p = prev.game; const g = view.game;
  if (!p || !g) return;
  if (g.phase === 'lobby' && p.phase === 'lobby' && g.players.length > p.players.length) sound.play('join');
  if (p.phase !== 'playing' && g.phase === 'playing') sound.play('roundstart');
  if (g.phase === 'playing' && g.hover != null && g.hover !== p.hover) sound.play('pick');
  if (g.last && (!p.last || g.last.n !== p.last.n)) sound.play('lock');
  if (p.phase === 'playing' && g.phase === 'over') sound.play(g.draw ? 'strike' : 'fanfare');
}
