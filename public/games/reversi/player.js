// Reversi on a phone: the board, with the squares you can play marked. Tap one to pick it (the discs it would flip are
// outlined, and the TV marks it), then press Place. Either player can start, end the game and play again.
import { h, setKids } from '../../common.js';
import { loadStyles, boardEl, playerAt, DISC_NAMES } from './shared.js';

export function mount(container, { send }) {
  loadStyles();
  let view = null;
  let pick = null;           // { row, col, flips } this player has picked (not placed yet)
  let confirmEnd = false;    // End game was tapped once
  let turnKey = '';

  function lobby(g) {
    const n = g.players.length;
    return [h('div', { class: 'rv-card' },
      h('h2', {}, 'Reversi'),
      h('p', {}, 'Two players take turns placing discs. Trap your opponent’s discs in a straight line between your new disc and another of yours and they flip to your colour. The most discs when the board is full wins.'),
      ...[0, 1].map((seat) => { const p = playerAt(g, seat); return h('div', { class: 'rv-seat-line' }, h('span', { class: `rv-dot ${seat === 0 ? 'black' : 'white'}` }), p ? p.name : h('span', { class: 'dim' }, 'Waiting for a player…'), p && !p.connected ? h('span', { class: 'dim' }, ' (away)') : null); })),
      h('button', { type: 'button', class: 'rv-btn go', disabled: n < 2, onclick: () => send({ t: 'start' }) }, n < 2 ? 'Waiting for the other player…' : 'Start game'),
      h('p', { class: 'dim' }, n < 2 ? 'Ask a friend to scan the code on the TV.' : 'Either of you can press Start.')];
  }

  function game(g) {
    const me = g.me;
    const seat = me.seat;
    const myTurn = me.myTurn;
    const mover = g.turn != null ? playerAt(g, g.turn) : null;
    const over = g.phase === 'over';
    // A new turn (or a new game) forgets the pick.
    const key = `${g.phase}-${g.moves}-${g.turn}`;
    if (key !== turnKey) { turnKey = key; pick = null; confirmEnd = false; }
    const winner = g.winner != null ? playerAt(g, g.winner) : null;
    const dotOf = (s) => (s === 0 ? 'black' : 'white');
    let status;
    if (over) {
      const won = g.winner === seat;
      status = h('div', { class: `rv-status ${won ? 'mine' : ''}` }, h('span', { class: 'dot' }, g.draw ? '🤝' : won ? '🏆' : '😮'), h('div', {}, g.draw ? 'It’s a draw!' : won ? 'You win!' : `${winner?.name ?? 'Someone'} wins`, h('small', {}, `${g.counts[0]} – ${g.counts[1]}`)));
    } else if (myTurn) {
      status = h('div', { class: 'rv-status mine' }, h('span', { class: `dot rv-dot ${dotOf(seat)}` }), h('div', {}, 'Your move', h('small', {}, pick ? 'Press Place, or pick another square' : g.pass ? `${playerAt(g, g.pass.seat)?.name ?? 'They'} had no move. Tap a marked square` : 'Tap a marked square')));
    } else {
      status = h('div', { class: 'rv-status' }, h('span', { class: `dot rv-dot ${dotOf(g.turn)}` }), h('div', {}, `${mover?.name ?? 'Someone'}’s move`, h('small', {}, `You are ${DISC_NAMES[dotOf(seat)]}`)));
    }
    const board = boardEl(g, {
      width: '100%',
      onCell: myTurn && !over ? (row, col) => { const l = g.legal.some(([r, c]) => r === row && c === col); if (!l) return; pick = { row, col, flips: flipsFor(g, row, col, seat) }; send({ t: 'pick', row, col }); render(); } : null,
      picked: myTurn ? pick : g.hover,
      mine: myTurn,
      showLegal: myTurn,
    });
    const score = h('div', { class: 'rv-card rv-score' }, ...[0, 1].map((s) => { const p = playerAt(g, s); return h('span', {}, h('span', { class: `rv-dot ${dotOf(s)}` }), ' ', p?.name ?? '', ' ', h('b', {}, String(p?.discs ?? 0)), p && p.wins ? h('span', { class: 'dim' }, ` (${p.wins} ${p.wins === 1 ? 'win' : 'wins'})`) : null); }));
    const actions = [];
    if (over) {
      actions.push(h('button', { type: 'button', class: 'rv-btn go', onclick: () => send({ t: 'play-again' }) }, 'Play again'));
    } else if (myTurn) {
      actions.push(h('button', { type: 'button', class: 'rv-btn place', disabled: !pick, onclick: () => { const p = pick; pick = null; send({ t: 'place', row: p.row, col: p.col }); render(); } }, pick ? 'Place!' : 'Pick a square'));
    }
    actions.push(h('button', { type: 'button', class: 'rv-btn ghost', onclick: () => { if (confirmEnd) { confirmEnd = false; send({ t: 'end-game' }); } else { confirmEnd = true; render(); } } },
      confirmEnd ? 'Tap again to end the game' : 'End game'));
    return [status, score, board, ...actions];
  }

  function render() {
    const g = view?.game;
    if (!g || !g.me) return;
    setKids(container, h('div', { class: 'rv-p' }, g.phase === 'lobby' ? lobby(g) : game(g)));
  }

  return {
    update(v) { view = v; render(); },
    onMessage(m) { if (m.t === 'ack') navigator.vibrate?.(25); },
    destroy() {},
  };
}

/** The discs a move would flip, worked out on the phone for the preview (the engine's own rule: games/reversi/game.js). */
function flipsFor(g, row, col, seat) {
  const flips = [];
  for (const [dr, dc] of [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]) {
    const run = [];
    let r = row + dr; let c = col + dc;
    while (r >= 0 && r < g.size && c >= 0 && c < g.size && g.board[r][c] === 1 - seat) { run.push([r, c]); r += dr; c += dc; }
    if (run.length && r >= 0 && r < g.size && c >= 0 && c < g.size && g.board[r][c] === seat) flips.push(...run);
  }
  return flips;
}
