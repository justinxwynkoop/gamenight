// Card Golf on the browser TV (the Apple TV app draws its own): the deck, the discard pile and the card in hand in the
// middle, every player's six cards around them, and the score card between holes. Nothing here is secret.
import { h } from '../../common.js';
import { celebrate } from '../../fireworks.js';
import { loadStyles, cardEl, gridEl, scoreCard } from './shared.js';

const tileWidth = (n) => (n <= 2 ? '10vmin' : n <= 4 ? '8.4vmin' : '6.6vmin');

function playerTile(g, p, w) {
  const turn = g.phase === 'playing' && g.turn === p.seat;
  const won = g.phase === 'over' && g.winners.includes(p.id);
  return h('div', { class: `cg-pl ${turn ? 'on' : ''} ${g.finisher === p.seat && g.phase === 'playing' ? 'fin' : ''} ${won ? 'won' : ''} ${p.connected ? '' : 'off'}`, style: { '--pc': p.color, '--tile-w': w } },
    h('div', { class: 'nm' }, h('i'), p.name),
    gridEl(p),
    h('div', { class: 'sc' }, g.phase === 'playing' || g.phase === 'holeover' ? h('span', {}, 'showing ', h('b', {}, String(p.visible))) : null, g.hole > 1 || g.phase === 'over' ? h('span', {}, ` · total `, h('b', {}, String(p.total))) : null));
}

export function lobby(v, ctx) {
  loadStyles();
  const g = v.game;
  const n = g.players.length;
  return h('div', { class: 'cg-tv' },
    h('div', {}, h('h1', {}, 'Card ', h('span', {}, 'Golf'))),
    h('div', { class: 'cg-lobby' },
      h('div', {},
        h('div', { class: 'cg-say' }, n < g.minPlayers ? `Waiting for ${g.minPlayers - n} more player${g.minPlayers - n === 1 ? '' : 's'}` : 'Ready to tee off!',
          h('small', {}, n < g.minPlayers ? 'Scan the code to join' : 'Anyone presses Start on their phone')),
        h('div', { class: 'cg-roster' }, g.players.map((p) => h('div', { class: 'cg-pl', style: { '--pc': p.color } }, h('div', { class: 'nm' }, h('i'), p.name)))),
        ctx.info?.code ? h('div', { class: 'cg-say' }, h('small', {}, 'or open ', h('b', {}, ctx.info.site), ' and type ', h('b', { class: 'roomcode', style: { color: '#facc15', letterSpacing: '.12em' } }, ctx.info.code))) : null),
      h('div', { class: 'qr-big' }, ctx.qr())),
    h('div', { class: 'cg-say' }, h('small', {}, `Nine holes. Swap cards to get a low score; two of the same number in a column score nothing. ${g.minPlayers} to ${g.maxPlayers} players.`)));
}

export function render(v, ctx) {
  loadStyles();
  const g = v.game;
  celebrate(g.phase === 'over' ? `cg-${g.games}-${g.winners.join('')}` : null, ['#f2b90f', '#3fa34d', '#ffffff', '#19b5a5']);
  const title = h('h1', {}, 'Card ', h('span', {}, 'Golf'), h('small', {}, `Hole ${Math.max(1, g.hole)} of ${g.holes}`));
  if (g.phase === 'holeover' || g.phase === 'over') {
    const names = g.winners.map((id) => g.players.find((p) => p.id === id)?.name).filter(Boolean);
    return h('div', { class: 'cg-tv' }, h('div', {}, title),
      h('div', { style: { display: 'grid', alignContent: 'center', gap: '3vmin' } },
        g.phase === 'over' ? h('div', { class: 'cg-say' }, h('div', { class: 'cg-banner' }, names.length > 1 ? `${names.join(' and ')} tie!` : `${names[0] ?? 'Someone'} wins!`), h('small', {}, 'Lowest score after nine holes')) : h('div', { class: 'cg-say' }, `Hole ${g.hole} is over`, h('small', {}, g.last?.text ?? '')),
        scoreCard(g)),
      h('div', { class: 'cg-say' }, h('small', {}, g.phase === 'over' ? 'Anyone can press Play again on their phone' : 'Anyone can press Next hole on their phone')));
  }
  const w = tileWidth(g.players.length);
  const cols = g.players.length <= 3 ? g.players.length : g.players.length === 4 ? 2 : 3;
  const say = !g.opened
    ? h('div', { class: 'cg-say' }, 'Turn over two of your cards', h('small', {}, g.players.filter((p) => p.flipped < 2).map((p) => p.name).join(', ') ? `Waiting for ${g.players.filter((p) => p.flipped < 2).map((p) => p.name).join(', ')}` : ''))
    : h('div', { class: 'cg-say' }, g.lineText.text, h('small', {}, g.last?.text ?? ''));
  return h('div', { class: 'cg-tv' }, h('div', {}, title),
    h('div', { class: 'cg-table' },
      h('div', { class: 'cg-piles' },
        h('div', {}, cardEl({ up: false, value: null }), h('div', { class: 'lbl' }, `Deck · ${g.drawCount}`)),
        h('div', {}, g.discardTop === null ? cardEl(null) : cardEl({ up: true, value: g.discardTop }), h('div', { class: 'lbl' }, 'Discard')),
        g.held ? h('div', { class: 'cg-held' }, cardEl({ up: true, value: g.held.value }, { cls: 'match' }), h('div', { class: 'lbl' }, 'In hand')) : null),
      h('div', { class: 'cg-players', style: { '--cols': String(cols) } }, g.players.map((p) => playerTile(g, p, w)))),
    h('div', {}, say));
}

/** Sounds, from what changed since the last view (the shared cue names). */
export function onChange(prev, view, sound) {
  const p = prev.game; const g = view.game;
  if (!p || !g) return;
  if (g.phase === 'lobby' && p.phase === 'lobby' && g.players.length > p.players.length) sound.play('join');
  if ((p.phase === 'lobby' || p.phase === 'holeover') && g.phase === 'playing') sound.play('roundstart');
  if (g.phase === 'playing' && p.phase === 'playing' && g.moves !== p.moves) sound.play('lock');
  if (g.phase === 'playing' && g.held && !p.held) sound.play('pick');
  if (p.phase === 'playing' && g.phase === 'holeover') sound.play('reveal');
  if (p.phase !== 'over' && g.phase === 'over') sound.play('fanfare');
}
