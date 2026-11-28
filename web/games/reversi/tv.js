// Reversi on the browser TV (the Apple TV app draws its own): the board in the middle, the two players either side with
// their disc counts and whose move it is, the squares the player to move can play, and the one they have picked.
import { h } from '../../common.js';
import { celebrate } from '../../fireworks.js';
import { loadStyles, boardEl, playerAt, DISC_NAMES } from './shared.js';

const playerCard = (g, seat, { lobby = false } = {}) => {
  const p = playerAt(g, seat);
  const disc = seat === 0 ? 'black' : 'white';
  const turn = g.phase === 'playing' && g.turn === seat;
  const won = g.phase === 'over' && g.winner === seat;
  if (!p) return h('div', { class: `rv-player rv-seat empty ${disc}` }, h('div', { class: 'big' }), h('div', { class: 'nm' }, 'Waiting…'), h('div', { class: 'tag' }, DISC_NAMES[disc]));
  return h('div', { class: `rv-player ${disc} ${turn ? 'on' : ''} ${won ? 'won' : ''} ${p.connected ? '' : 'off'} ${lobby ? 'rv-seat' : ''}` },
    h('div', { class: 'big' }), h('div', { class: 'nm' }, p.name),
    h('div', { class: 'tag' }, won ? 'Winner!' : turn ? 'Your move' : lobby ? DISC_NAMES[disc] : p.connected ? DISC_NAMES[disc] : 'Away'),
    lobby ? null : h('div', { class: 'count' }, String(p.discs), h('small', {}, p.discs === 1 ? 'disc' : 'discs')),
    lobby ? null : h('div', { class: 'wins' }, `${p.wins} ${p.wins === 1 ? 'win' : 'wins'}`));
};

export function lobby(v, ctx) {
  loadStyles();
  const g = v.game;
  const n = g.players.length;
  return h('div', { class: 'rv-tv' },
    h('div', {}, h('h1', {}, 'Rever', h('span', {}, 'si'))),
    h('div', { class: 'rv-lobby' },
      h('div', {},
        h('div', { class: 'rv-say' }, n < g.minPlayers ? `Waiting for ${g.minPlayers - n} more player${g.minPlayers - n === 1 ? '' : 's'}` : 'Ready to play!',
          h('small', {}, n < g.minPlayers ? 'Scan the code to join' : 'Either player presses Start on their phone')),
        h('div', { class: 'rv-seats' }, playerCard(g, 0, { lobby: true }), playerCard(g, 1, { lobby: true })),
        ctx.info?.code ? h('div', { class: 'rv-say' }, h('small', {}, 'or open ', h('b', {}, ctx.info.site), ' and type ', h('b', { class: 'roomcode', style: { color: '#facc15', letterSpacing: '.12em' } }, ctx.info.code))) : null),
      h('div', { class: 'qr-big' }, ctx.qr())),
    h('div', { class: 'rv-say' }, h('small', {}, 'Trap their discs between yours to flip them. The most discs wins.')));
}

export function render(v, ctx) {
  loadStyles();
  const g = v.game;
  celebrate(g.phase === 'over' && !g.draw ? `rv-${g.moves}-${g.winner}` : null, ['#f5f6fa', '#facc15', '#2fa845']);
  const mover = g.turn != null ? playerAt(g, g.turn) : null;
  const winner = g.winner != null ? playerAt(g, g.winner) : null;
  const say = g.phase === 'over'
    ? (g.draw ? h('div', { class: 'rv-banner' }, 'It’s a draw!') : h('div', { class: 'rv-banner' }, `${winner?.name ?? 'Someone'} wins!`))
    : h('div', { class: 'rv-say' }, `${mover?.name ?? 'Someone'}’s move`, h('small', {}, g.lineText.next));
  return h('div', { class: 'rv-tv' },
    h('div', {}, h('h1', {}, 'Rever', h('span', {}, 'si'))),
    h('div', { class: 'rv-main' },
      playerCard(g, 0),
      boardEl(g, { width: 'min(74vmin, 100%)', picked: g.hover }),
      playerCard(g, 1)),
    h('div', {}, say, g.phase === 'over' ? h('div', { class: 'rv-say' }, h('small', {}, 'Either player can press Play again on their phone')) : null));
}

/** Sounds, from what changed since the last view (the shared cue names). */
export function onChange(prev, view, sound) {
  const p = prev.game; const g = view.game;
  if (!p || !g) return;
  if (g.phase === 'lobby' && p.phase === 'lobby' && g.players.length > p.players.length) sound.play('join');
  if (p.phase !== 'playing' && g.phase === 'playing') sound.play('roundstart');
  if (g.phase === 'playing' && g.hover && (!p.hover || p.hover.row !== g.hover.row || p.hover.col !== g.hover.col)) sound.play('pick');
  if (g.last && (!p.last || g.last.n !== p.last.n)) sound.play('lock');
  if (p.phase === 'playing' && g.phase === 'over') sound.play(g.draw ? 'strike' : 'fanfare');
}
