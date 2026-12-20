// Guess Who on a phone. Your secret face is at the top (keep it hidden!). Ask your questions out loud; tap a face on the board
// to flip it down when the answer rules it out (tap again to bring it back). On your turn, press End my turn when you have asked,
// or Make my guess when you think you know: tap a face, then confirm. A right guess wins; a wrong one loses.
import { h, setKids } from '../../common.js';
import { loadStyles, cardEl, faceEl, playerAt, ideas } from './shared.js';

export function mount(container, { send }) {
  loadStyles();
  let view = null;
  let guessing = false;      // choosing the face to name
  let pick = null;           // the face chosen to name (not confirmed yet)
  let confirmEnd = false;    // End game was tapped once
  let key = '';

  function lobby(g) {
    const n = g.players.length;
    return [h('div', { class: 'gw-card-box' },
      h('h2', {}, 'Guess Who?'),
      h('p', {}, 'You each get a secret face from the board. Take turns asking yes or no questions out loud, and be first to name the other person’s face.'),
      ...[0, 1].map((seat) => { const p = playerAt(g, seat); return h('div', { class: 'gw-seat-line' }, h('span', { class: 'gw-dot', style: { background: p?.color ?? '#4a3a6a' } }), p ? p.name : h('span', { class: 'dim' }, 'Waiting for a player…'), p && !p.connected ? h('span', { class: 'dim' }, ' (away)') : null); })),
      h('button', { type: 'button', class: 'gw-btn go', disabled: n < 2, onclick: () => send({ t: 'start' }) }, n < 2 ? 'Waiting for the other player…' : 'Start game'),
      h('p', { class: 'dim' }, n < 2 ? 'Ask a friend to scan the code on the TV.' : 'Either of you can press Start.'),
      g.board.some((c) => c.photo) ? h('a', { class: 'gw-credits', href: '/games/guesswho/photos/credits.html', target: '_blank', rel: 'noopener' }, 'Photo credits') : null];
  }

  const endButton = () => h('button', { type: 'button', class: 'gw-btn ghost', onclick: () => { if (confirmEnd) { confirmEnd = false; send({ t: 'end-game' }); } else { confirmEnd = true; render(); } } },
    confirmEnd ? 'Tap again to end the game' : 'End game');

  function game(g) {
    const me = g.me;
    const seat = me.seat;
    const over = g.phase === 'over';
    const k = `${g.phase}-${g.turns}-${g.games}`;
    if (k !== key) { key = k; guessing = false; pick = null; confirmEnd = false; }
    const board = new Map(g.board.map((c) => [c.id, c]));
    const secret = me.secret != null ? board.get(me.secret) : null;
    const down = new Set(me.down);
    const winner = g.winner != null ? playerAt(g, g.winner) : null;
    const asker = g.turn != null ? playerAt(g, g.turn) : null;
    let status;
    if (over) {
      const won = g.winner === seat;
      status = h('div', { class: `gw-status ${won ? 'mine' : ''}` }, h('span', { class: 'dot' }, won ? '🏆' : '😮'), h('div', {}, won ? 'You win!' : `${winner?.name ?? 'Someone'} wins`, h('small', {}, g.lineText.next)));
    } else if (guessing) {
      status = h('div', { class: 'gw-status mine' }, h('span', { class: 'dot' }, '🕵️'), h('div', {}, 'Who is it?', h('small', {}, pick != null ? `Your guess: ${board.get(pick).name}` : 'Tap the face you think they have')));
    } else if (me.myTurn) {
      status = h('div', { class: 'gw-status mine' }, h('span', { class: 'dot' }, '🗣️'), h('div', {}, 'Your turn: ask!', h('small', {}, 'Ask a yes or no question out loud')));
    } else {
      status = h('div', { class: 'gw-status' }, h('span', { class: 'dot' }, '👂'), h('div', {}, `${asker?.name ?? 'Someone'} is asking…`, h('small', {}, 'Answer yes or no, out loud')));
    }
    const mineBox = secret ? h('div', { class: 'gw-card-box gw-secret' }, cardEl(secret, { state: 'mine' }),
      h('div', {}, h('small', {}, over ? 'Your face was' : 'Your secret face'), h('b', {}, secret.name), h('small', {}, over ? '' : 'Don’t let anyone see!'))) : null;
    const left = g.board.length - down.size;
    const cards = g.board.map((c) => {
      const base = down.has(c.id) ? 'down' : '';
      if (over) {
        const owner = g.secrets.indexOf(c.id);
        return cardEl(c, owner >= 0 ? { state: 'ring', ring: playerAt(g, owner)?.color ?? '#ffb020', tag: playerAt(g, owner)?.name } : { state: base });
      }
      if (guessing) return cardEl(c, { state: pick === c.id ? 'pick' : base, onclick: () => { pick = c.id; render(); } });
      return cardEl(c, { state: base, onclick: () => send({ t: 'flip', id: c.id }) });
    });
    const actions = [];
    if (over) actions.push(h('button', { type: 'button', class: 'gw-btn go', onclick: () => send({ t: 'play-again' }) }, 'Play again'));
    else if (guessing) {
      actions.push(h('button', { type: 'button', class: 'gw-btn guess', disabled: pick == null, onclick: () => { const id = pick; guessing = false; pick = null; send({ t: 'guess', id }); render(); } }, pick != null ? `Final answer: ${board.get(pick).name}!` : 'Pick a face'));
      actions.push(h('button', { type: 'button', class: 'gw-btn ghost', onclick: () => { guessing = false; pick = null; render(); } }, 'Not yet: back to the board'));
    } else if (me.myTurn) {
      actions.push(h('div', { class: 'gw-row' },
        h('button', { type: 'button', class: 'gw-btn go small', onclick: () => send({ t: 'end-turn' }) }, 'End my turn'),
        h('button', { type: 'button', class: 'gw-btn guess small', onclick: () => { guessing = true; pick = null; render(); } }, 'Make my guess')));
    }
    const list = ideas(g.board);
    const tips = !over && !guessing ? h('details', { class: 'gw-card-box gw-ideas' }, h('summary', {}, 'Question ideas'), h('ul', {}, list.map((q) => h('li', {}, q)))) : null;
    const wins = h('div', { class: 'gw-card-box gw-score' }, ...[0, 1].map((s) => { const p = playerAt(g, s); return h('span', {}, h('span', { class: 'gw-dot', style: { background: p?.color } }), ' ', p?.name ?? '', ' ', h('b', {}, String(p?.wins ?? 0))); }));
    return [status, over ? null : mineBox, h('div', { class: 'gw-cap' }, over ? 'The faces' : guessing ? 'Tap to choose' : `The board: ${left} faces left · tap to flip down`),
      h('div', { class: 'gw-board' }, cards), ...actions,
      over ? h('div', { class: 'gw-card-box gw-reveal' }, ...[0, 1].map((s) => { const p = playerAt(g, s); const c = board.get(g.secrets[s]); return h('div', { class: 'who' }, cardEl(c, { state: 'ring', ring: p?.color ?? '#ffb020' }), `${p?.name ?? ''}’s face`); })) : null,
      !over && !guessing && down.size ? h('button', { type: 'button', class: 'gw-btn ghost small', onclick: () => send({ t: 'reset' }) }, 'Flip every face back up') : null,
      tips, endButton(), wins];
  }

  function render() {
    const g = view?.game;
    if (!g || !g.me) return;
    const body = g.phase === 'lobby' ? lobby(g) : game(g);
    setKids(container, h('div', { class: 'gw-p' }, body));
  }

  return {
    update(v) { view = v; render(); },
    onMessage(m) { if (m.t === 'ack') navigator.vibrate?.(25); },
    destroy() {},
  };
}
