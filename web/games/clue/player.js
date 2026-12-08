// Clue on a phone. On your turn, make a suggestion (a suspect, a weapon and a room); the next player who holds one of them shows
// you a card, and only you see which. When someone has to show a card to the player whose turn it is, you pick it here. Your cards
// and a notebook are below: tap a card in the notebook to cycle blank, ruled out, maybe. When you know the answer, accuse:
// right wins the game; wrong and you are out (you keep showing cards to the others).
import { h, setKids } from '../../common.js';
import { loadStyles, cardEl, playerAt, outcome, KIND_PLURAL, KIND_LABEL } from './shared.js';

const KINDS = ['suspect', 'weapon', 'room'];
const MARKS = ['', '✗', '?'];

export function mount(container, { send }) {
  loadStyles();
  let view = null;
  let mode = null;                  // null | 'suggest' | 'accuse': choosing the three cards
  let pick = { suspect: null, weapon: null, room: null };
  let confirmEnd = false;           // End game was tapped once
  let key = '';

  function lobby(g) {
    const n = g.players.length;
    const need = g.minPlayers - n;
    return [h('div', { class: 'cl-box' },
      h('h2', {}, 'Clue'),
      h('p', {}, 'Someone in the old house did it. One suspect, one weapon and one room are the secret; the other cards are dealt to you. Suggest, collect clues from the cards others show you, and be first to name the answer.'),
      ...g.players.map((p) => h('div', { class: 'cl-seat-line' }, h('span', { class: 'cl-dot', style: { background: p.color } }), p.name, p.connected ? null : h('span', { class: 'dim' }, ' (away)')))),
      h('button', { type: 'button', class: 'cl-btn go', disabled: need > 0, onclick: () => send({ t: 'start' }) }, need > 0 ? `Waiting for ${need} more player${need === 1 ? '' : 's'}…` : 'Start game'),
      h('p', { class: 'dim' }, need > 0 ? 'Ask friends to scan the code on the TV. Three to six can play.' : 'Any of you can press Start.')];
  }

  const endButton = () => h('button', { type: 'button', class: 'cl-btn ghost', onclick: () => { if (confirmEnd) { confirmEnd = false; send({ t: 'end-game' }); } else { confirmEnd = true; render(); } } },
    confirmEnd ? 'Tap again to end the game' : 'End game');

  /** Choose a suspect, a weapon and a room. */
  function picker(g, ruledOut) {
    const done = KINDS.every((k) => pick[k] != null);
    const accuse = mode === 'accuse';
    const kindBox = (k) => h('div', { class: 'cl-pick-kind' }, h('div', { class: 'cl-cap' }, KIND_LABEL[k]),
      h('div', { class: 'cl-grid' }, g.cards.filter((c) => c.kind === k).map((c) => cardEl(c, { state: `${pick[k] === c.id ? 'sel' : ''} ${ruledOut.has(c.id) ? 'out' : ''}`, onclick: () => { pick[k] = c.id; render(); } }))));
    const summary = done ? KINDS.map((k) => g.cards[pick[k]].name).join(', ') : null;
    return [h('div', { class: 'cl-box' }, h('h2', {}, accuse ? 'Make your accusation' : 'Make a suggestion'),
      h('p', {}, accuse ? 'Name the secret suspect, weapon and room. Right wins the game.' : 'Pick a suspect, a weapon and a room. The next player who holds one of them shows you a card.'),
      accuse ? h('p', { class: 'cl-warn' }, 'Wrong, and you are out of the game.') : null),
      ...KINDS.map(kindBox),
      h('button', { type: 'button', class: `cl-btn ${accuse ? 'bad' : 'ask'}`, disabled: !done, onclick: () => { const cards = KINDS.map((k) => pick[k]); mode = null; pick = { suspect: null, weapon: null, room: null }; send({ t: accuse ? 'accuse' : 'suggest', cards }); render(); } },
        done ? `${accuse ? 'Accuse' : 'Suggest'}: ${summary}` : 'Pick all three'),
      h('button', { type: 'button', class: 'cl-btn ghost', onclick: () => { mode = null; pick = { suspect: null, weapon: null, room: null }; render(); } }, 'Cancel')];
  }

  function game(g) {
    const me = g.me;
    const over = g.phase === 'over';
    const k = `${g.phase}-${g.turn}-${g.stage}-${g.count}-${g.games}`;
    if (k !== key) { key = k; mode = null; pick = { suspect: null, weapon: null, room: null }; confirmEnd = false; }
    const cardById = (id) => g.cards[id];
    const name = (s) => playerAt(g, s)?.name ?? 'Someone';
    const seen = new Map(me.seen.map((s) => [s.card, s]));
    const mine = new Set(me.hand);
    const ruledOut = new Set([...mine, ...seen.keys()]);
    const last = me.seen.at(-1);
    const cur = g.suggestion;

    // The status line: what is going on and what you can do.
    let status;
    if (over) {
      const won = g.winner === me.seat;
      status = h('div', { class: `cl-status ${won ? 'mine' : ''}` }, h('span', { class: 'dot' }, won ? '🏆' : '🕵️'), h('div', {}, won ? 'You solved it!' : `${name(g.winner)} wins`, h('small', {}, g.lineText.next)));
    } else if (me.mustShow) {
      status = h('div', { class: 'cl-status mine' }, h('span', { class: 'dot' }, '🃏'), h('div', {}, `Show ${name(me.mustShow.seat)} a card`, h('small', {}, 'You hold more than one of the cards they named. Only they will see it.')));
    } else if (me.out) {
      status = h('div', { class: 'cl-status' }, h('span', { class: 'dot' }, '🚪'), h('div', {}, 'You are out', h('small', {}, 'You still show cards to the others. Watch the TV.')));
    } else if (me.canSuggest) {
      status = h('div', { class: 'cl-status mine' }, h('span', { class: 'dot' }, '🔍'), h('div', {}, 'Your move', h('small', {}, 'Make a suggestion, or accuse if you know the answer')));
    } else if (me.myTurn && g.stage === 'done') {
      status = h('div', { class: 'cl-status mine' }, h('span', { class: 'dot' }, cur?.shownBy == null ? '🤷' : '🃏' ), h('div', {}, cur?.shownBy == null ? 'Nobody could show a card' : `${name(cur.shownBy)} showed you ${last && last.n === cur.n ? `${cardById(last.card).icon} ${cardById(last.card).name}` : 'a card'}`,
        h('small', {}, 'Accuse if you know the answer, or end your turn')));
    } else if (me.myTurn) {
      status = h('div', { class: 'cl-status mine' }, h('span', { class: 'dot' }, '⏳'), h('div', {}, g.lineText.text, h('small', {}, g.lineText.next)));
    } else {
      status = h('div', { class: 'cl-status' }, h('span', { class: 'dot' }, '👀'), h('div', {}, g.lineText.text, h('small', {}, g.lineText.next)));
    }

    if (mode && !over) return [status, ...picker(g, ruledOut)];

    const parts = [status];
    // Someone must show a card to the player whose turn it is.
    if (me.mustShow && !over) {
      parts.push(h('div', { class: 'cl-cap' }, 'Tap the card to show'),
        h('div', { class: 'cl-cards' }, me.mustShow.options.map((id) => cardEl(cardById(id), { onclick: () => send({ t: 'show', id }) }))));
    }
    // What was asked, once it is on the table.
    if (cur && !over) {
      parts.push(h('div', { class: 'cl-box' }, h('div', { class: 'cl-cap' }, `${name(cur.seat)} suggested`), h('div', { class: 'cl-cards', style: { marginTop: '10px' } }, cur.cards.map((id) => cardEl(cardById(id), { state: ruledOut.has(id) ? 'out' : '' }))),
        h('p', { class: 'dim' }, outcome(g, cur))));
    }
    // Your actions.
    if (over) {
      parts.push(h('div', { class: 'cl-box cl-reveal' }, h('div', { class: 'cl-cap' }, 'The answer'), h('div', { class: 'cl-cards' }, g.solution.map((id) => cardEl(cardById(id), { state: 'ring', ring: '#e8b04a' })))),
        h('button', { type: 'button', class: 'cl-btn go', onclick: () => send({ t: 'play-again' }) }, 'Play again'));
    } else if (!me.out) {
      if (me.canSuggest) parts.push(h('button', { type: 'button', class: 'cl-btn ask', onclick: () => { mode = 'suggest'; render(); } }, 'Make a suggestion'));
      if (me.canAccuse) parts.push(h('div', { class: 'cl-row' },
        me.myTurn && g.stage === 'done' ? h('button', { type: 'button', class: 'cl-btn go small', onclick: () => send({ t: 'end-turn' }) }, 'End my turn') : null,
        h('button', { type: 'button', class: 'cl-btn bad small', onclick: () => { mode = 'accuse'; render(); } }, 'Accuse')));
      if (me.myTurn && g.stage === 'ask') parts.push(h('button', { type: 'button', class: 'cl-btn ghost small', onclick: () => send({ t: 'end-turn' }) }, 'Skip my turn'));
    }
    // Away: any phone can ask for the card to be shown on their behalf.
    if (!over && cur && cur.waiting != null && !playerAt(g, cur.waiting)?.connected) parts.push(h('button', { type: 'button', class: 'cl-btn ghost small', onclick: () => send({ t: 'auto-show' }) }, `${name(cur.waiting)} is away: show a card for them`));

    // Your cards.
    parts.push(h('div', { class: 'cl-cap' }, `Your cards (${me.hand.length})`), h('div', { class: 'cl-hand' }, me.hand.map((id) => cardEl(cardById(id), { state: 'mine' }))));

    // The notebook.
    const notes = [h('div', { class: 'cl-cap' }, 'Your notebook')];
    const box = h('div', { class: 'cl-box cl-notes' });
    for (const kind of KINDS) {
      box.append(h('h3', {}, KIND_PLURAL[kind]));
      for (const c of g.cards.filter((x) => x.kind === kind)) {
        const mark = me.notes[c.id];
        const lock = mine.has(c.id) ? 'in your hand' : seen.has(c.id) ? `${name(seen.get(c.id).by)} showed you` : '';
        const state = lock || mark === 1 ? 'out' : mark === 2 ? 'maybe' : '';
        box.append(h('button', { type: 'button', class: `cl-note ${state} ${lock ? 'locked' : ''}`, onclick: lock ? undefined : () => send({ t: 'mark', id: c.id }) },
          h('span', {}, c.icon), h('span', {}, h('span', { class: 'n' }, c.name), lock ? h('div', { class: 'why' }, lock) : null), h('span', { class: 'm' }, lock ? '✗' : MARKS[mark])));
      }
    }
    notes.push(box);
    parts.push(...notes);
    if (me.notes.some((m) => m) && !over) parts.push(h('button', { type: 'button', class: 'cl-btn ghost small', onclick: () => send({ t: 'clear-notes' }) }, 'Clear my marks'));

    // The record.
    if (g.log.length) parts.push(h('details', { class: 'cl-box cl-ideas' }, h('summary', {}, `Everything so far (${g.log.length})`),
      h('ul', { class: 'cl-log-list' }, g.log.slice().reverse().map((e) => h('li', {}, h('b', {}, name(e.seat)), e.kind === 'accuse' ? ' accused ' : ': ', e.cards.map((id) => g.cards[id].name).join(', '), '. ', e.kind === 'accuse' ? (e.correct ? 'Right!' : 'Wrong.') : outcome(g, e))))));
    parts.push(endButton(), h('div', { class: 'cl-box cl-score' }, g.players.map((p) => h('span', {}, h('span', { class: 'cl-dot', style: { background: p.color } }), ' ', p.name, ' ', h('b', {}, String(p.wins))))));
    return parts;
  }

  function render() {
    const g = view?.game;
    if (!g || !g.me) return;
    const body = g.phase === 'lobby' ? lobby(g) : game(g);
    setKids(container, h('div', { class: 'cl-p' }, body));
  }

  return {
    update(v) { view = v; render(); },
    onMessage(m) { if (m.t === 'ack') navigator.vibrate?.(25); },
    destroy() {},
  };
}
