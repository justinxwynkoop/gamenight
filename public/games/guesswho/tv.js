// Guess Who on the browser TV (the Apple TV app draws its own): the board of 24 faces in the middle with the two players
// either side. The board here is always whole: each player's flipped-down faces are private to their phone, so the TV only
// says how many faces each player has left, and whose turn it is to ask. When the game ends both secret faces light up.
import { h } from '../../common.js';
import { celebrate } from '../../fireworks.js';
import { loadStyles, cardEl, faceEl, playerAt } from './shared.js';

const dot = (p) => h('div', { class: 'big', style: { background: p?.color ?? '#3b4a5a' } });

const seatCard = (p) => (p
  ? h('div', { class: `gw-seat ${p.connected ? '' : 'gw-off'}` }, dot(p), h('div', { class: 'nm' }, p.name), h('div', { class: 'tag' }, p.connected ? '' : 'Away'))
  : h('div', { class: 'gw-seat empty' }, h('div', { class: 'big' }), h('div', { class: 'nm' }, 'Waiting…')));

export function lobby(v, ctx) {
  loadStyles();
  const g = v.game;
  const n = g.players.length;
  return h('div', { class: 'gw-tv gw-lobby-tv' },
    h('div', {}, h('h1', {}, 'Guess ', h('span', {}, 'Who?'))),
    h('div', { class: 'gw-lobby' },
      h('div', {},
        h('div', { class: 'gw-say' }, n < g.minPlayers ? `Waiting for ${g.minPlayers - n} more player${g.minPlayers - n === 1 ? '' : 's'}` : 'Ready to play!',
          h('small', {}, n < g.minPlayers ? 'Scan the code to join' : 'Either player presses Start on their phone')),
        h('div', { class: 'gw-seats' }, seatCard(playerAt(g, 0)), seatCard(playerAt(g, 1))),
        ctx.info?.code ? h('div', { class: 'gw-say' }, h('small', {}, 'or open ', h('b', {}, ctx.info.site), ' and type ', h('b', { class: 'roomcode', style: { color: '#ffb020', letterSpacing: '.12em' } }, ctx.info.code))) : null),
      h('div', { class: 'qr-big' }, ctx.qr())),
    h('div', {}, h('div', { class: 'gw-lobby-faces' }, g.board.filter((_, i) => i % 3 === 0).map((c) => faceEl(c))),
      h('div', { class: 'gw-say' }, h('small', {}, 'Each of you secretly gets a face. Ask yes or no questions out loud, flip down the faces that are out, and be first to name the other one.'))));
}

function playerBox(g, seat) {
  const p = playerAt(g, seat);
  const turn = g.phase === 'playing' && g.turn === seat;
  const won = g.phase === 'over' && g.winner === seat;
  return h('div', { class: `gw-player ${turn ? 'turn' : ''} ${won ? 'won' : ''} ${p?.connected === false ? 'gw-off' : ''}` },
    dot(p), h('div', { class: 'nm' }, p?.name ?? '…'),
    h('div', { class: 'tag' }, won ? 'Winner!' : turn ? 'Your question' : p?.connected === false ? 'Away' : ''),
    h('div', { class: 'left' }, String(p?.left ?? 24), h('small', {}, p?.left === 1 ? 'face left' : 'faces left')),
    h('div', { class: 'wins' }, `${p?.wins ?? 0} ${p?.wins === 1 ? 'win' : 'wins'}`));
}

export function render(v, ctx) {
  loadStyles();
  const g = v.game;
  celebrate(g.phase === 'over' ? `gw-${g.turns}-${g.winner}-${g.games}` : null, ['#ffb020', '#b07bff', '#ffffff']);
  if (g.phase === 'playing') { if (!ctx?.sound?.musicPlaying?.()) ctx?.sound?.music?.('tabletop', { owner: 'game', loop: true }); } else ctx?.sound?.stopMusic?.('game');
  const asker = g.turn != null ? playerAt(g, g.turn) : null;
  const winner = g.winner != null ? playerAt(g, g.winner) : null;
  const now = g.phase === 'over'
    ? h('div', { class: 'gw-now win' }, `${winner?.name ?? 'Someone'} wins!`, h('small', {}, g.lineText.next))
    : h('div', { class: 'gw-now' }, `${asker?.name ?? 'Someone'} to ask`, h('small', {}, 'a yes or no question, out loud'));
  const cards = g.board.map((c) => {
    if (g.phase !== 'over') return cardEl(c);
    const owner = g.secrets.indexOf(c.id);
    const guessed = g.last?.guess === c.id;
    if (owner >= 0) return cardEl(c, { state: 'ring', ring: playerAt(g, owner)?.color ?? '#ffb020', tag: `${playerAt(g, owner)?.name ?? ''}’s face` });
    return cardEl(c, { state: guessed ? 'guess wrong ring' : 'down', ring: '#ff5a5a', tag: guessed ? 'Wrong guess' : null });
  });
  return h('div', { class: 'gw-tv' },
    h('div', { class: 'gw-top-bar' }, h('h1', {}, 'Guess ', h('span', {}, 'Who?')), now),
    h('div', { class: 'gw-main' }, playerBox(g, 0), h('div', { class: 'gw-board' }, cards), playerBox(g, 1)));
}

/** Sounds, from what changed since the last view (the shared cue names). */
export function onChange(prev, view, sound) {
  const p = prev.game; const g = view.game;
  if (!p || !g) return;
  if (g.phase === 'lobby' && p.phase === 'lobby' && g.players.length > p.players.length) sound.play('join');
  if (p.phase !== 'playing' && g.phase === 'playing') sound.play('roundstart');
  // The other player's turn to ask.
  if (p.phase === 'playing' && g.phase === 'playing' && g.turn !== p.turn) sound.play('chip');
  if (p.phase === 'playing' && g.phase === 'over') {
    if (g.last && !g.last.correct) sound.play('strike');
    setTimeout(() => sound.play('fanfare'), g.last?.correct ? 400 : 1400);
  }
}
