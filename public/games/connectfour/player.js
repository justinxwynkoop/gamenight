// Connect Four on a phone: the board, with every column tappable. Tap a column to pick it (a faint disc shows where it would
// land, and the TV shows it hovering), then press Drop. Either player can start, end the game and play again.
import { h, setKids } from '../../common.js';
import { loadStyles, boardEl, playerAt, DISC_NAMES } from './shared.js';

export function mount(container, { send }) {
  loadStyles();
  let view = null;
  let col = null;            // the column this player has picked (not dropped yet)
  let confirmEnd = false;    // End game was tapped once
  let turnKey = '';
  const css = (seat) => (seat === 0 ? { '--me': '#ef4444', '--me-dark': '#b91c1c' } : { '--me': '#facc15', '--me-dark': '#ca8a04' });

  function lobby(g) {
    const n = g.players.length;
    return [h('div', { class: 'c4-card' },
      h('h2', {}, 'Connect Four'),
      h('p', {}, 'Two players take turns dropping a disc into the board. The first to get four in a row wins: across, up and down, or on a diagonal.'),
      ...[0, 1].map((seat) => { const p = playerAt(g, seat); return h('div', { class: 'c4-seat-line' }, h('span', { class: `c4-dot ${seat === 0 ? 'red' : 'yellow'}` }), p ? p.name : h('span', { class: 'dim' }, 'Waiting for a player…'), p && !p.connected ? h('span', { class: 'dim' }, ' (away)') : null); })),
      h('button', { type: 'button', class: 'c4-btn go', disabled: n < 2, onclick: () => send({ t: 'start' }) }, n < 2 ? 'Waiting for the other player…' : 'Start game'),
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
    if (key !== turnKey) { turnKey = key; col = null; confirmEnd = false; }
    const winner = g.winner != null ? playerAt(g, g.winner) : null;
    let status;
    if (over) {
      const won = g.winner === seat;
      status = h('div', { class: `c4-status ${won ? 'mine' : ''}`, style: css(seat) }, h('span', { class: 'dot' }, g.draw ? '🤝' : won ? '🏆' : '😮'), h('div', {}, g.draw ? 'It’s a draw!' : won ? 'You win!' : `${winner?.name ?? 'Someone'} wins`, h('small', {}, `${g.moves} discs played`)));
    } else if (myTurn) {
      status = h('div', { class: 'c4-status mine', style: css(seat) }, h('span', { class: `dot c4-dot ${seat === 0 ? 'red' : 'yellow'}` }), h('div', {}, 'Your move', h('small', {}, col == null ? 'Tap a column' : 'Press Drop, or pick another column')));
    } else {
      status = h('div', { class: 'c4-status' }, h('span', { class: `dot c4-dot ${g.turn === 0 ? 'red' : 'yellow'}` }), h('div', {}, `${mover?.name ?? 'Someone'}’s move`, h('small', {}, `You are ${DISC_NAMES[seat === 0 ? 'red' : 'yellow']}`)));
    }
    const board = boardEl(g, {
      width: '100%',
      onColumn: myTurn && !over ? (c) => { col = c; send({ t: 'pick', col: c }); render(); } : null,
      selected: myTurn ? col : g.hover,
      landing: myTurn && col != null ? { col, seat } : null,
    });
    const wins = h('div', { class: 'c4-card c4-score' }, ...[0, 1].map((s) => { const p = playerAt(g, s); return h('span', {}, h('span', { class: `c4-dot ${s === 0 ? 'red' : 'yellow'}` }), ' ', p?.name ?? '', ' ', h('b', {}, String(p?.wins ?? 0))); }));
    const actions = [];
    if (over) {
      actions.push(h('button', { type: 'button', class: 'c4-btn go', onclick: () => send({ t: 'play-again' }) }, 'Play again'));
    } else if (myTurn) {
      actions.push(h('button', { type: 'button', class: 'c4-btn drop', style: css(seat), disabled: col == null, onclick: () => { const c = col; col = null; send({ t: 'drop', col: c }); render(); } }, col == null ? 'Pick a column' : 'Drop!'));
    }
    actions.push(h('button', { type: 'button', class: 'c4-btn ghost', onclick: () => { if (confirmEnd) { confirmEnd = false; send({ t: 'end-game' }); } else { confirmEnd = true; render(); } } },
      confirmEnd ? 'Tap again to end the game' : 'End game'));
    return [status, board, ...actions, wins];
  }

  function render() {
    const g = view?.game;
    if (!g || !g.me) return;
    setKids(container, h('div', { class: 'c4-p' }, g.phase === 'lobby' ? lobby(g) : game(g)));
  }

  return {
    update(v) { view = v; render(); },
    onMessage(m) { if (m.t === 'ack') navigator.vibrate?.(25); },
    destroy() {},
  };
}
