// Last Card on a phone: your hand (the cards you can play are bright), the top card, and everyone's card counts. Tap a
// card to pick it, then press Play (a Wild asks for a colour). Draw when you cannot play. Call "Last card!" when you are
// down to one or two cards, and catch anyone who forgets.
import { h, setKids } from '../../common.js';
import { loadStyles, cardEl, backEl, chip, COLOR_NAMES } from './shared.js';

export function mount(container, { send }) {
  loadStyles();
  let view = null;
  let sel = null;            // the card id picked in the hand
  let confirmEnd = false;    // End game was tapped once
  let turnKey = '';
  let seen = new Set();      // card ids already shown in the hand (new ones animate in)

  function lobby(g) {
    const n = g.players.length;
    return [h('div', { class: 'lc-box' },
      h('h2', {}, 'Last Card'),
      h('p', {}, 'Match the top card by colour or number. Skip, Reverse and Draw Two do what they say; Wilds pick the colour. Be the first out of cards, and call “Last card!” when you have one left.'),
      ...g.players.map((p) => h('div', { class: 'lc-seat-line', style: { '--pc': p.color } }, h('span', { class: 'dot' }), p.name, !p.connected ? h('span', { class: 'dim' }, ' (away)') : null))),
      h('button', { type: 'button', class: 'lc-btn go', disabled: n < g.minPlayers, onclick: () => send({ t: 'start' }) }, n < g.minPlayers ? 'Waiting for more players…' : 'Start game'),
      h('p', { class: 'dim' }, n < g.minPlayers ? 'Ask a friend to scan the code on the TV.' : `${n} players. Anyone can press Start.`)];
  }

  function game(g) {
    const me = g.me;
    const over = g.phase === 'over';
    const mover = g.players.find((p) => p.seat === g.turn);
    const key = `${g.phase}-${g.moves}-${g.turn}`;
    if (key !== turnKey) { turnKey = key; sel = null; confirmEnd = false; }
    if (sel !== null && !me.playable.includes(sel)) sel = null;
    const winner = g.players.find((p) => p.id === g.winner);
    let status;
    if (over) {
      const won = g.winner === me.id;
      status = h('div', { class: `lc-status ${won ? 'mine' : ''}` }, h('span', {}, won ? '🏆' : '😮'), h('div', {}, won ? 'You win!' : `${winner?.name ?? 'Someone'} wins`, h('small', {}, 'First out of cards')));
    } else if (me.myTurn) {
      status = h('div', { class: 'lc-status mine' }, h('span', {}, '👉'), h('div', {}, 'Your turn', h('small', {}, me.drew !== null ? 'Play the card you drew, or pass' : me.playable.length ? (sel !== null ? 'Press Play' : 'Tap a bright card') : 'Nothing to play: draw a card')));
    } else {
      status = h('div', { class: 'lc-status' }, h('span', {}, '⏳'), h('div', {}, `${mover?.name ?? 'Someone'}’s turn`, h('small', {}, g.last?.text ?? '')));
    }
    const mid = h('div', { class: 'lc-mid' },
      h('div', { class: 'lc-pile' }, backEl(), `${g.drawCount} left`),
      h('div', { class: `lc-top ${g.color ?? ''}` }, g.top ? cardEl(g.top, { as: g.color }) : null),
      h('div', { class: 'lc-pile' }, h('div', { style: { fontSize: '22px' } }, g.dir === -1 ? '↺' : '↻'), COLOR_NAMES[g.color] ?? ''));
    const others = h('div', { class: 'lc-others' }, g.players.filter((p) => p.id !== me.id).map((p) => chip(g, p)));
    const handEl = h('div', { class: `lc-hand ${me.myTurn ? 'mine' : ''}` }, me.hand.map((c) => {
      const ok = me.playable.includes(c.id);
      const fresh = !seen.has(c.id) && seen.size > 0;
      return cardEl(c, { cls: `${ok ? 'ok' : ''} ${sel === c.id ? 'sel' : ''} ${fresh ? 'fresh' : ''}`, onclick: ok && !over ? () => { sel = sel === c.id ? null : c.id; render(); } : null });
    }));
    seen = new Set(me.hand.map((c) => c.id));
    const actions = [];
    const picked = me.hand.find((c) => c.id === sel);
    if (over) {
      actions.push(h('button', { type: 'button', class: 'lc-btn go', onclick: () => send({ t: 'play-again' }) }, 'Play again'));
    } else if (me.myTurn) {
      if (picked && picked.color === 'wild') {
        actions.push(h('div', { class: 'lc-colors' }, ['red', 'yellow', 'green', 'blue'].map((c) => h('button', { type: 'button', class: c, onclick: () => { const id = sel; sel = null; send({ t: 'play', card: id, color: c }); render(); } }, COLOR_NAMES[c]))));
      } else {
        actions.push(h('button', { type: 'button', class: 'lc-btn play', disabled: !picked, onclick: () => { const id = sel; sel = null; send({ t: 'play', card: id }); render(); } }, picked ? 'Play' : 'Pick a card'));
      }
      if (me.canDraw) actions.push(h('button', { type: 'button', class: 'lc-btn', onclick: () => send({ t: 'draw' }) }, 'Draw a card'));
      if (me.canPass) actions.push(h('button', { type: 'button', class: 'lc-btn', onclick: () => send({ t: 'pass' }) }, 'Keep it and pass'));
    }
    // The call is always there: said with one card left it keeps you safe, said with any other number it costs you a card.
    if (!over && me.canCall) actions.push(h('button', { type: 'button', class: `lc-btn last ${me.lastCardDue ? 'due' : 'idle'}`, onclick: () => send({ t: 'call' }) }, me.lastCardDue ? 'Last card!' : 'Last card! (only with one card left)'));
    if (!over && me.canCatch) { const t = g.players.find((p) => p.id === g.catchable); actions.push(h('button', { type: 'button', class: 'lc-btn catch', onclick: () => send({ t: 'catch' }) }, `Catch ${t?.name ?? 'them'}!`)); }
    if (!over && me.canSkipAway) actions.push(h('button', { type: 'button', class: 'lc-btn ghost', onclick: () => send({ t: 'skip-away' }) }, `${mover?.name ?? 'They'} dropped off: skip their turn`));
    actions.push(h('button', { type: 'button', class: 'lc-btn ghost', onclick: () => { if (confirmEnd) { confirmEnd = false; send({ t: 'end-game' }); } else { confirmEnd = true; render(); } } },
      confirmEnd ? 'Tap again to end the game' : 'End game'));
    return [status, mid, others, handEl, ...actions];
  }

  function render() {
    const g = view?.game;
    if (!g || !g.me) return;
    setKids(container, h('div', { class: 'lc-p' }, g.phase === 'lobby' ? lobby(g) : game(g)));
  }

  return {
    update(v) { view = v; render(); },
    onMessage(m) { if (m.t === 'ack') navigator.vibrate?.(25); },
    destroy() {},
  };
}
