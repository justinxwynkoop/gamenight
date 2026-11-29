// Connect Four on the browser TV (the Apple TV app draws its own): the board in the middle, as big as the screen allows, the two
// players small on either side (the one to move is lit up), and whose move it is in the top corner. The chip taps and
// lands with a sound, and a gentle loop plays under the game (switch it off from the TV's menu).
import { h } from '../../common.js';
import { celebrate } from '../../fireworks.js';
import { loadStyles, boardEl, playerAt, DISC_NAMES, fallMs, IMPACT } from './shared.js';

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
  return h('div', { class: 'c4-tv c4-lobby-tv' },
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
  // The music under the game: from the first move until the game is over (and it can be switched off from the menu).
  if (g.phase === 'playing') { if (!ctx?.sound?.musicPlaying?.()) ctx?.sound?.music?.('tabletop', { owner: 'game', loop: true }); } else ctx?.sound?.stopMusic?.('game');
  const mover = g.turn != null ? playerAt(g, g.turn) : null;
  const winner = g.winner != null ? playerAt(g, g.winner) : null;
  const now = g.phase === 'over'
    ? h('div', { class: 'c4-now win' }, g.draw ? 'It’s a draw!' : `${winner?.name ?? 'Someone'} wins!`, h('small', {}, 'Play again on a phone'))
    : h('div', { class: 'c4-now' }, `${mover?.name ?? 'Someone'}’s move`);
  // The board is as tall as the screen allows (its height with the hovering chip is its width), and never wider than the space between the players.
  const width = 'min(calc(100vh - 19vmin), calc(100vw - 46vmin))';
  return h('div', { class: `c4-tv ${g.phase === 'playing' ? 'playing' : ''}` },
    h('div', { class: 'c4-top' }, h('h1', {}, 'Connect ', h('span', {}, 'Four')), now),
    h('div', { class: 'c4-main' },
      playerCard(g, 0),
      h('div', { class: 'c4-board-col' }, boardEl(g, { width, hover: g.hover != null && g.turn != null ? { col: g.hover, seat: g.turn } : null }), h('div', { class: 'c4-feet', style: { width } }, h('i'), h('i'))),
      playerCard(g, 1)));
}

/** Sounds, from what changed since the last view (the shared cue names). */
export function onChange(prev, view, sound) {
  const p = prev.game; const g = view.game;
  if (!p || !g) return;
  if (g.phase === 'lobby' && p.phase === 'lobby' && g.players.length > p.players.length) sound.play('join');
  if (p.phase !== 'playing' && g.phase === 'playing') sound.play('roundstart');
  // A chip tapped on the board: the player to move has picked (or changed) a column.
  if (g.phase === 'playing' && g.hover != null && g.hover !== p.hover) sound.play('chip');
  // A chip dropped: it lands on the bottom of its column when the fall animation gets there.
  if (g.last && (!p.last || g.last.n !== p.last.n)) setTimeout(() => sound.play('drop'), Math.round(fallMs(g.last.row) * IMPACT));
  if (p.phase === 'playing' && g.phase === 'over') setTimeout(() => sound.play(g.draw ? 'strike' : 'fanfare'), g.last ? fallMs(g.last.row) : 0);
}
