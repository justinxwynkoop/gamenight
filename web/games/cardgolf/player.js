// Card Golf on a phone: your six cards (tap to turn over, swap or flip), the deck and the discard pile, and the other
// players' cards underneath. Turn over two cards to start. On your turn take the deck or the discard, then tap one of
// your cards to swap it in (or throw a deck card away and turn one of yours over).
import { h, setKids } from '../../common.js';
import { loadStyles, cardEl, gridEl, scoreCard } from './shared.js';

export function mount(container, { send }) {
  loadStyles();
  let view = null;
  let mode = 'swap';         // after taking a deck card: 'swap' (tap a card to swap) or 'discard' (tap a face-down card to flip)
  let confirmEnd = false;
  let turnKey = '';

  function lobby(g) {
    const n = g.players.length;
    return [h('div', { class: 'cg-box' },
      h('h2', {}, 'Card Golf'),
      h('p', {}, 'Nine holes. You have eight cards face down in two rows of four. Take a card, swap it with one of yours, and try for the lowest score. Two cards of the same number in a column cancel out.'),
      ...g.players.map((p) => h('div', { class: 'cg-seat-line', style: { '--pc': p.color } }, h('i'), p.name, !p.connected ? h('span', { class: 'dim' }, ' (away)') : null))),
      h('button', { type: 'button', class: 'cg-btn go', disabled: n < g.minPlayers, onclick: () => send({ t: 'start' }) }, n < g.minPlayers ? 'Waiting for more players…' : 'Start game'),
      h('p', { class: 'dim' }, n < g.minPlayers ? 'Ask a friend to scan the code on the TV.' : `${n} players. Anyone can press Start.`)];
  }

  function endButton() {
    return h('button', { type: 'button', class: 'cg-btn ghost', onclick: () => { if (confirmEnd) { confirmEnd = false; send({ t: 'end-game' }); } else { confirmEnd = true; render(); } } },
      confirmEnd ? 'Tap again to end the game' : 'End game');
  }

  function game(g) {
    const me = g.me;
    const mine = g.players.find((p) => p.id === me.id);
    const key = `${g.phase}-${g.hole}-${g.moves}-${g.turn}-${g.held ? g.held.value : ''}`;
    if (key !== turnKey) { turnKey = key; confirmEnd = false; if (!g.held) mode = 'swap'; }
    const mover = g.players.find((p) => p.seat === g.turn);
    const others = h('div', { class: 'cg-others' }, g.players.filter((p) => p.id !== me.id).map((p) => h('div', { class: `cg-seat ${g.turn === p.seat ? 'on' : ''} ${p.connected ? '' : 'off'}`, style: { '--pc': p.color } },
      h('div', { class: 'nm' }, h('i'), p.name), gridEl(p, { animate: false }), h('div', { class: 'sc' }, 'showing ', h('b', {}, String(p.visible)), g.hole > 1 ? h('span', {}, ` · total ${p.total}`) : null))));
    if (g.phase === 'over' || g.phase === 'holeover') {
      const over = g.phase === 'over';
      const won = over && g.winners.includes(me.id);
      const winners = g.winners.map((id) => g.players.find((p) => p.id === id)?.name).filter(Boolean);
      return [h('div', { class: `cg-status ${won ? 'mine' : ''}` }, h('span', {}, over ? (won ? '🏆' : '⛳') : '🏁'), h('div', {}, over ? (winners.length > 1 ? `${winners.join(' and ')} tie!` : won ? 'You win!' : `${winners[0] ?? 'Someone'} wins`) : `Hole ${g.hole} is over`, h('small', {}, over ? 'Lowest score after nine holes' : g.last?.text ?? ''))),
        scoreCard(g, { small: true }),
        h('div', { class: 'cg-mine' }, gridEl(mine, { animate: false })),
        over ? h('button', { type: 'button', class: 'cg-btn go', onclick: () => send({ t: 'play-again' }) }, 'Play again')
          : h('button', { type: 'button', class: 'cg-btn go', onclick: () => send({ t: 'next-hole' }) }, g.hole >= g.holes ? 'See the final scores' : `Next hole (${g.hole + 1} of ${g.holes})`),
        endButton()];
    }
    let status; let onSlot = null; let pick = null;
    if (!g.opened) {
      status = me.needFlips ? h('div', { class: 'cg-status mine' }, h('span', {}, '👆'), h('div', {}, `Turn over ${me.needFlips} card${me.needFlips === 1 ? '' : 's'}`, h('small', {}, 'Tap two of your face-down cards')))
        : h('div', { class: 'cg-status' }, h('span', {}, '⏳'), h('div', {}, 'Waiting for the others', h('small', {}, 'Everyone turns over two cards first')));
      if (me.needFlips) { onSlot = (i, slot) => { if (!slot.up) send({ t: 'flip', slot: i }); }; pick = (i, slot) => !slot.up; }
    } else if (me.myTurn) {
      if (!g.held) status = h('div', { class: 'cg-status mine' }, h('span', {}, '👉'), h('div', {}, 'Your turn', h('small', {}, 'Take the deck or the discard')));
      else if (g.held.from === 'discard') status = h('div', { class: 'cg-status mine' }, h('span', {}, '👉'), h('div', {}, `You took a ${g.held.value}`, h('small', {}, 'Tap one of your cards to put it there')));
      else status = h('div', { class: 'cg-status mine' }, h('span', {}, '👉'), h('div', {}, `You drew a ${g.held.value}`, h('small', {}, mode === 'discard' ? 'Tap a face-down card to turn it over' : 'Tap a card to swap it, or throw this one away')));
      if (g.held) {
        if (mode === 'discard') { onSlot = (i, slot) => { if (!slot.up) send({ t: 'discard-flip', slot: i }); }; pick = (i, slot) => !slot.up; }
        else { onSlot = (i) => send({ t: 'swap', slot: i }); pick = () => true; }
      }
    } else {
      status = h('div', { class: 'cg-status' }, h('span', {}, '⏳'), h('div', {}, `${mover?.name ?? 'Someone'}’s turn`, h('small', {}, g.last?.text ?? '')));
    }
    const mid = h('div', { class: 'cg-mid' },
      h('div', { class: 'pile' }, me.canTake ? h('button', { type: 'button', class: 'cg-card down pick', 'aria-label': 'Take the top card of the deck', onclick: () => send({ t: 'take', from: 'deck' }) }) : cardEl({ up: false, value: null }), `Deck · ${g.drawCount}`),
      h('div', { class: 'pile' }, g.discardTop === null ? cardEl(null) : cardEl({ up: true, value: g.discardTop }, { onclick: me.canTake ? () => send({ t: 'take', from: 'discard' }) : null, cls: me.canTake ? 'pick' : '', aria: 'Take the top discard' }), 'Discard'),
      g.held && me.myTurn ? h('div', { class: 'pile' }, cardEl({ up: true, value: g.held.value }, { cls: 'match' }), 'In hand') : null);
    const actions = [];
    if (me.myTurn && g.held && me.canDiscard) actions.push(h('button', { type: 'button', class: `cg-btn take ${mode === 'discard' ? 'sel' : ''}`, onclick: () => { mode = mode === 'discard' ? 'swap' : 'discard'; render(); } }, mode === 'discard' ? 'Swap it instead' : 'Throw it away and flip a card'));
    if (me.canSkip) actions.push(h('button', { type: 'button', class: 'cg-btn take', onclick: () => send({ t: 'skip' }) }, 'Skip: throw it away, keep your last card face down'));
    if (me.canSkipAway) actions.push(h('button', { type: 'button', class: 'cg-btn ghost', onclick: () => send({ t: 'skip-away' }) }, `${mover?.name ?? 'Someone'} dropped off: skip them`));
    actions.push(endButton());
    return [status, h('div', { class: 'cg-box' }, h('b', {}, `Hole ${g.hole} of ${g.holes}`), h('span', { class: 'dim' }, ` · you are showing ${mine.visible}${g.hole > 1 ? ` · total ${mine.total}` : ''}`)),
      mid, h('div', { class: 'cg-mine' }, gridEl(mine, { onSlot, pick })), ...actions, others];
  }

  function render() {
    const g = view?.game;
    if (!g || !g.me) return;
    setKids(container, h('div', { class: 'cg-p' }, g.phase === 'lobby' ? lobby(g) : game(g)));
  }

  return {
    update(v) { view = v; render(); },
    onMessage(m) { if (m.t === 'ack') navigator.vibrate?.(25); },
    destroy() {},
  };
}
