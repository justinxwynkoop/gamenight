// Last Card on the browser TV (the Apple TV app draws its own): the card in play in the middle with the draw pile beside it, and the
// players in a circle around the table in turn order, so the direction of play can be seen (the ring in the middle turns the way
// the game is going). The player whose turn it is is lit up. What just happened is in the top corner: the bottom of a TV screen
// can be cut off. Hands are on the phones: the TV never sees a card in one.
import { h } from '../../common.js';
import { celebrate } from '../../fireworks.js';
import { directionRing } from '../../ring.js';
import { loadStyles, cardEl, backEl } from './shared.js';

let lastTopId = null;
/** A player's place at the table: name, cards left, and a badge when they are down to one. `i` of `n` round the circle, the first at the top. */
function seat(g, p, i, n) {
  const turn = g.phase === 'playing' && g.turn === p.seat;
  const won = g.phase === 'over' && g.winner === p.id;
  const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const x = 50 + 41 * Math.cos(ang);
  const y = 50 + 41 * Math.sin(ang);
  const note = won ? 'Winner!' : p.cards === 1 ? (p.called ? 'Last card!' : 'One left') : !p.connected ? 'Away' : '';
  return h('div', { class: `lc-seat ${turn ? 'on' : ''} ${won ? 'won' : ''} ${p.cards === 1 ? 'one' : ''} ${p.connected ? '' : 'off'}`, style: { left: `${x}%`, top: `${y}%`, '--pc': p.color } },
    h('div', { class: 'nm' }, h('i'), p.name),
    h('div', { class: 'cards' }, h('b', {}, String(p.cards)), h('span', {}, p.cards === 1 ? 'card' : 'cards')),
    note ? h('div', { class: 'note' }, note) : null);
}

export function lobby(v, ctx) {
  loadStyles();
  const g = v.game;
  const n = g.players.length;
  return h('div', { class: 'lc-tv lc-lobby-tv' },
    h('div', {}, h('h1', {}, 'Last ', h('span', {}, 'Card'))),
    h('div', { class: 'lc-lobby' },
      h('div', {},
        h('div', { class: 'lc-say' }, n < g.minPlayers ? `Waiting for ${g.minPlayers - n} more player${g.minPlayers - n === 1 ? '' : 's'}` : 'Ready to play!',
          h('small', {}, n < g.minPlayers ? 'Scan the code to join' : 'Anyone presses Start on their phone')),
        h('div', { class: 'lc-roster' }, g.players.map((p) => h('div', { class: 'lc-pl', style: { '--pc': p.color } }, h('span', { class: 'dot' }), h('span', { class: 'nm' }, p.name)))),
        ctx.info?.code ? h('div', { class: 'lc-say' }, h('small', {}, 'or open ', h('b', {}, ctx.info.site), ' and type ', h('b', { class: 'roomcode', style: { color: '#facc15', letterSpacing: '.12em' } }, ctx.info.code))) : null),
      h('div', { class: 'qr-big' }, ctx.qr())),
    h('div', { class: 'lc-say' }, h('small', {}, `Match the top card by colour or number. Be first out of cards, and call “Last card!” when you have one left. ${g.minPlayers} to ${g.maxPlayers} players.`)));
}

export function render(v, ctx) {
  loadStyles();
  const g = v.game;
  celebrate(g.phase === 'over' ? `lc-${g.moves}-${g.winner}` : null, ['#e53935', '#fdd835', '#43a047', '#1e88e5']);
  // The music under the play: from the deal until someone goes out.
  if (g.phase === 'playing') { if (!ctx?.sound?.musicPlaying?.()) ctx?.sound?.music?.('think', { owner: 'game', loop: true }); } else ctx?.sound?.stopMusic?.('game');
  const fresh = g.top && g.top.id !== lastTopId;
  lastTopId = g.top?.id ?? null;
  const winner = g.players.find((p) => p.id === g.winner);
  const catching = g.catchable ? g.players.find((p) => p.id === g.catchable) : null;
  const now = g.phase === 'over'
    ? h('div', { class: 'lc-now win' }, `${winner?.name ?? 'Someone'} wins!`, h('small', {}, 'Play again on a phone'))
    : h('div', { class: 'lc-now' }, catching ? `${catching.name} has one card left and has not called!` : (g.last?.text ?? g.lineText.text));
  return h('div', { class: 'lc-tv' },
    h('div', { class: 'lc-top-bar' }, h('h1', {}, 'Last ', h('span', {}, 'Card')), now),
    h('div', { class: 'lc-circle' },
      directionRing('lastcard', g.dir, { height: '54%', secs: 22 }),
      h('div', { class: 'lc-centre' },
        h('div', { class: 'lc-pile' }, backEl(), h('div', { class: 'lbl' }, `${g.drawCount} to draw`)),
        h('div', { class: `lc-top ${g.color ?? ''} ${fresh ? 'fresh' : ''}` }, g.top ? cardEl(g.top, { as: g.color }) : null)),
      g.players.map((p, i) => seat(g, p, i, g.players.length))));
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
