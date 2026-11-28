// Last Card on the browser TV (the Apple TV app draws its own): the top card and draw pile in the middle, everyone's
// card counts down the side, and what just happened underneath. Hands are on the phones: the TV never sees a card in one.
import { h } from '../../common.js';
import { celebrate } from '../../fireworks.js';
import { loadStyles, cardEl, backEl, chip } from './shared.js';

let lastTopId = null;

export function lobby(v, ctx) {
  loadStyles();
  const g = v.game;
  const n = g.players.length;
  return h('div', { class: 'lc-tv' },
    h('div', {}, h('h1', {}, 'Last ', h('span', {}, 'Card'))),
    h('div', { class: 'lc-lobby' },
      h('div', {},
        h('div', { class: 'lc-say' }, n < g.minPlayers ? `Waiting for ${g.minPlayers - n} more player${g.minPlayers - n === 1 ? '' : 's'}` : 'Ready to play!',
          h('small', {}, n < g.minPlayers ? 'Scan the code to join' : 'Anyone presses Start on their phone')),
        h('div', { class: 'lc-roster' }, g.players.map((p) => chip(g, p))),
        ctx.info?.code ? h('div', { class: 'lc-say' }, h('small', {}, 'or open ', h('b', {}, ctx.info.site), ' and type ', h('b', { class: 'roomcode', style: { color: '#facc15', letterSpacing: '.12em' } }, ctx.info.code))) : null),
      h('div', { class: 'qr-big' }, ctx.qr())),
    h('div', { class: 'lc-say' }, h('small', {}, `Match the top card by colour or number. Be first out of cards, and call “Last card!” when you have one left. ${g.minPlayers} to ${g.maxPlayers} players.`)));
}

export function render(v, ctx) {
  loadStyles();
  const g = v.game;
  celebrate(g.phase === 'over' ? `lc-${g.moves}-${g.winner}` : null, ['#e53935', '#fdd835', '#43a047', '#1e88e5']);
  const fresh = g.top && g.top.id !== lastTopId;
  lastTopId = g.top?.id ?? null;
  const winner = g.players.find((p) => p.id === g.winner);
  const say = g.phase === 'over'
    ? h('div', {}, h('div', { class: 'lc-banner' }, `${winner?.name ?? 'Someone'} wins!`), h('div', { class: 'lc-say' }, h('small', {}, 'Anyone can press Play again on their phone')))
    : h('div', { class: 'lc-say' }, g.lineText.text, h('small', {}, g.catchable ? `${g.players.find((p) => p.id === g.catchable)?.name ?? 'Someone'} has one card left and has not called! ${g.last?.text ?? ''}`.trim() : g.last?.text ?? ''));
  return h('div', { class: 'lc-tv' },
    h('div', {}, h('h1', {}, 'Last ', h('span', {}, 'Card'))),
    h('div', { class: 'lc-table' },
      h('div', { class: 'lc-center' },
        h('div', { class: 'lc-piles' },
          h('div', { class: 'lc-pile' }, backEl(), `${g.drawCount} to draw`),
          h('div', { class: 'lc-dir' + (g.dir === -1 ? ' rev' : '') }, '↻'),
          h('div', { class: `lc-top ${g.color ?? ''} ${fresh ? 'fresh' : ''}` }, g.top ? cardEl(g.top) : null))),
      h('div', { class: `lc-players ${g.players.length > 5 ? 'many' : ''}` }, g.players.map((p) => chip(g, p)))),
    h('div', {}, say));
}

/** Sounds, from what changed since the last view (the shared cue names). */
export function onChange(prev, view, sound) {
  const p = prev.game; const g = view.game;
  if (!p || !g) return;
  if (g.phase === 'lobby' && p.phase === 'lobby' && g.players.length > p.players.length) sound.play('join');
  if (p.phase !== 'playing' && g.phase === 'playing') sound.play('roundstart');
  if (g.phase === 'playing' && p.phase === 'playing' && g.moves !== p.moves) sound.play('lock');
  if (g.phase === 'playing' && g.catchable && g.catchable !== p.catchable) sound.play('strike');
  if (p.phase === 'playing' && g.phase === 'over') sound.play('fanfare');
}
