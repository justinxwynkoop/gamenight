// Card Golf on the browser TV (the Apple TV app draws its own): the deck, the discard pile and the card in hand in the middle,
// every player's eight cards round them in a circle in turn order (the ring in the middle shows the way round), and the
// score sheet between holes. The player whose turn it is has their name lit up. What just happened is in the top corner: the
// bottom of a TV screen can be cut off. Nothing here is secret.
import { h } from '../../common.js';
import { celebrate } from '../../fireworks.js';
import { loadStyles, cardEl, gridEl, scoreCard } from './shared.js';

const SVG = 'http://www.w3.org/2000/svg';
/** The ring in the middle: dashed, with arrowheads running clockwise (the way play goes), turning slowly. */
function ring() {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '-100 -100 200 200');
  svg.setAttribute('class', 'cg-ring');
  const c = document.createElementNS(SVG, 'circle');
  c.setAttribute('r', '90'); c.setAttribute('fill', 'none'); c.setAttribute('stroke', 'currentColor'); c.setAttribute('stroke-width', '2.2'); c.setAttribute('stroke-dasharray', '10 9'); c.setAttribute('stroke-linecap', 'round');
  svg.append(c);
  for (let i = 0; i < 6; i++) {
    const a = (i * 60 * Math.PI) / 180;
    const g = document.createElementNS(SVG, 'path');
    g.setAttribute('d', 'M -7 -8 L 9 0 L -7 8 Z'); g.setAttribute('fill', 'currentColor');
    g.setAttribute('transform', `translate(${90 * Math.cos(a)} ${90 * Math.sin(a)}) rotate(${i * 60 + 90})`);
    svg.append(g);
  }
  return svg;
}

/** The size of a card at the table: smaller the more players there are to fit round the circle. */
const tileWidth = (n) => (n <= 2 ? '8.4vmin' : n <= 4 ? '6.4vmin' : '5.2vmin');

function seat(g, p, i, n) {
  const turn = g.phase === 'playing' && g.turn === p.seat;
  const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const x = 50 + 41 * Math.cos(ang);
  const y = 50 + 41 * Math.sin(ang);
  return h('div', { class: `cg-seat ${turn ? 'on' : ''} ${g.finisher === p.seat && g.phase === 'playing' ? 'fin' : ''} ${p.connected ? '' : 'off'}`, style: { left: `${x}%`, top: `${y}%`, '--pc': p.color, '--tile-w': tileWidth(n) } },
    h('div', { class: 'nm' }, h('i'), p.name),
    gridEl(p),
    h('div', { class: 'sc' }, 'showing ', h('b', {}, String(p.visible)), g.hole > 1 ? h('span', {}, ` · total ${p.total}`) : null));
}

export function lobby(v, ctx) {
  loadStyles();
  const g = v.game;
  const n = g.players.length;
  return h('div', { class: 'cg-tv cg-lobby-tv' },
    h('div', {}, h('h1', {}, 'Card ', h('span', {}, 'Golf'))),
    h('div', { class: 'cg-lobby' },
      h('div', {},
        h('div', { class: 'cg-say' }, n < g.minPlayers ? `Waiting for ${g.minPlayers - n} more player${g.minPlayers - n === 1 ? '' : 's'}` : 'Ready to tee off!',
          h('small', {}, n < g.minPlayers ? 'Scan the code to join' : 'Anyone presses Start on their phone')),
        h('div', { class: 'cg-roster' }, g.players.map((p) => h('div', { class: 'cg-pl', style: { '--pc': p.color } }, h('i'), h('span', { class: 'nm' }, p.name)))),
        ctx.info?.code ? h('div', { class: 'cg-say' }, h('small', {}, 'or open ', h('b', {}, ctx.info.site), ' and type ', h('b', { class: 'roomcode', style: { color: '#facc15', letterSpacing: '.12em' } }, ctx.info.code))) : null),
      h('div', { class: 'qr-big' }, ctx.qr())),
    h('div', { class: 'cg-say' }, h('small', {}, `Nine holes. Swap cards to get a low score; two of the same number in a column cancel out. ${g.minPlayers} to ${g.maxPlayers} players.`)));
}

export function render(v, ctx) {
  loadStyles();
  const g = v.game;
  celebrate(g.phase === 'over' ? `cg-${g.games}-${g.winners.join('')}` : null, ['#f6c21b', '#3fa34d', '#ffffff', '#19b5a5']);
  const title = h('h1', {}, 'Card ', h('span', {}, 'Golf'), h('small', {}, `Hole ${Math.max(1, g.hole)} of ${g.holes}`));
  if (g.phase === 'holeover' || g.phase === 'over') {
    const names = g.winners.map((id) => g.players.find((p) => p.id === id)?.name).filter(Boolean);
    const now = g.phase === 'over'
      ? h('div', { class: 'cg-now win' }, names.length > 1 ? `${names.join(' and ')} tie!` : `${names[0] ?? 'Someone'} wins!`, h('small', {}, 'Play again on a phone'))
      : h('div', { class: 'cg-now' }, `Hole ${g.hole} is over`, h('small', {}, 'Next hole on a phone'));
    return h('div', { class: 'cg-tv sheet' }, h('div', { class: 'cg-top' }, title, now), scoreCard(g));
  }
  const n = g.players.length;
  const now = !g.opened
    ? h('div', { class: 'cg-now' }, 'Everyone turns over two cards', h('small', {}, g.players.filter((p) => p.flipped < 2).map((p) => p.name).join(', ')))
    : h('div', { class: 'cg-now' }, g.finisher !== null ? `${g.players.find((p) => p.seat === g.finisher)?.name ?? 'Someone'} is out: one last turn each. ` : '', g.last?.text ?? g.lineText.text);
  return h('div', { class: 'cg-tv' }, h('div', { class: 'cg-top' }, title, now),
    h('div', { class: 'cg-circle' },
      ring(),
      h('div', { class: 'cg-piles' },
        h('div', { class: 'pile' }, cardEl({ up: false, value: null }), h('div', { class: 'lbl' }, `Deck · ${g.drawCount}`)),
        h('div', { class: 'pile' }, g.discardTop === null ? cardEl(null) : cardEl({ up: true, value: g.discardTop }), h('div', { class: 'lbl' }, 'Discard')),
        g.held ? h('div', { class: 'pile cg-held' }, cardEl({ up: true, value: g.held.value }, { cls: 'match' }), h('div', { class: 'lbl' }, 'In hand')) : null),
      g.players.map((p, i) => seat(g, p, i, n))));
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
