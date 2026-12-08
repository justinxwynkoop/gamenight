// Clue on the browser TV (the Apple TV app draws its own): the players down the left, the case in the middle (three face-down
// cards, with the suggestion being answered under them) and the record of every suggestion on the right. Nobody's cards are
// ever on the TV: only how many each player holds, and who could (or could not) show a card. When the game ends the case opens.
import { h } from '../../common.js';
import { celebrate } from '../../fireworks.js';
import { loadStyles, cardEl, playerAt, outcome, KIND_LABEL } from './shared.js';

const dot = (p) => h('div', { class: 'big', style: { background: p?.color ?? '#3b4a5a' } });

const seatCard = (p) => (p
  ? h('div', { class: `cl-seat ${p.connected ? '' : 'cl-off'}` }, dot(p), h('div', { class: 'nm' }, p.name), h('div', { class: 'tag' }, p.connected ? '' : 'Away'))
  : h('div', { class: 'cl-seat empty' }, h('div', { class: 'big' }), h('div', { class: 'nm' }, '…'), h('div', { class: 'tag' }, '')));

export function lobby(v, ctx) {
  loadStyles();
  const g = v.game;
  const n = g.players.length;
  const need = g.minPlayers - n;
  return h('div', { class: 'cl-tv cl-lobby-tv' },
    h('div', {}, h('h1', {}, 'C', h('span', {}, 'lue'))),
    h('div', { class: 'cl-lobby' },
      h('div', {},
        h('div', { class: 'cl-say' }, need > 0 ? `Waiting for ${need} more player${need === 1 ? '' : 's'}` : 'Ready to play!',
          h('small', {}, need > 0 ? 'Scan the code to join: three to six detectives' : 'Anyone presses Start on their phone')),
        h('div', { class: 'cl-seats' }, Array.from({ length: g.maxPlayers }, (_, i) => seatCard(playerAt(g, i)))),
        ctx.info?.code ? h('div', { class: 'cl-say' }, h('small', {}, 'or open ', h('b', {}, ctx.info.site), ' and type ', h('b', { class: 'roomcode', style: { color: '#e8b04a', letterSpacing: '.12em' } }, ctx.info.code))) : null),
      h('div', { class: 'qr-big' }, ctx.qr())),
    h('div', {}, h('div', { class: 'cl-lobby-cards' }, [0, 6, 12].map((i) => cardEl(g.cards[i + 1]))),
      h('div', { class: 'cl-say' }, h('small', {}, 'One suspect, one weapon and one room are the secret. Suggest, collect clues from the cards others show you, and be first to name the answer.'))));
}

function person(g, p) {
  const turn = g.phase === 'playing' && g.turn === p.seat;
  const won = g.phase === 'over' && g.winner === p.seat;
  const sub = won ? 'Solved it!' : p.out ? 'Out of the case' : turn ? (g.stage === 'waiting' ? 'Asking…' : 'Your move') : p.connected ? `${p.cards} cards` : 'Away';
  return h('div', { class: `cl-person ${turn ? 'turn' : ''} ${won ? 'won' : ''} ${p.out ? 'out' : ''} ${p.connected ? '' : 'cl-off'}` },
    dot(p), h('div', { class: 'nm' }, p.name), h('div', { class: 'sub' }, `${sub}${p.wins ? ` · ${p.wins} ${p.wins === 1 ? 'win' : 'wins'}` : ''}`));
}

function entryEl(g, e) {
  const asker = playerAt(g, e.seat)?.name ?? 'Someone';
  const names = e.cards.map((id) => `${g.cards[id].icon} ${g.cards[id].name}`).join(' · ');
  return h('div', { class: `cl-entry ${e.kind === 'accuse' ? `accuse ${e.correct ? 'right' : ''}` : ''}` },
    h('span', { class: 'cs' }, e.kind === 'accuse' ? `${asker} accused` : asker, h('b', {}, ': '), names), h('span', { class: 'oc' }, e.kind === 'accuse' ? (e.correct ? 'Right!' : 'Wrong: out of the case') : outcome(g, e)));
}

export function render(v, ctx) {
  loadStyles();
  const g = v.game;
  const over = g.phase === 'over';
  celebrate(over ? `cl-${g.count}-${g.winner}-${g.games}` : null, ['#e8b04a', '#7fd6c2', '#ffffff']);
  if (g.phase === 'playing') { if (!ctx?.sound?.musicPlaying?.()) ctx?.sound?.music?.('tabletop', { owner: 'game', loop: true }); } else ctx?.sound?.stopMusic?.('game');
  const mover = g.turn != null ? playerAt(g, g.turn) : null;
  const winner = g.winner != null ? playerAt(g, g.winner) : null;
  const now = over
    ? h('div', { class: 'cl-now win' }, `${winner?.name ?? 'Someone'} wins!`, h('small', {}, g.lineText.next))
    : h('div', { class: 'cl-now' }, g.lineText.text, h('small', {}, g.lineText.next));
  // The case: face down until the game is over.
  const kinds = ['suspect', 'weapon', 'room'];
  const caseCards = kinds.map((k, i) => (over ? cardEl(g.cards[g.solution[i]], { state: 'flipped ring', ring: '#e8b04a' }) : cardEl(g.cards[0], { state: 'back', label: KIND_LABEL[k] })));
  const s = g.suggestion;
  let ask;
  if (over) {
    const l = g.last;
    ask = l && !l.byDefault ? h('div', { class: 'cl-ask' }, h('div', { class: 'who' }, `${playerAt(g, l.seat)?.name ?? ''} accused`), h('div', { class: 'cl-three' }, l.cards.map((id) => cardEl(g.cards[id], {}))), h('div', { class: 'res' }, 'Right!'))
      : h('div', { class: 'cl-ask idle' }, 'The last detective standing');
  } else if (s) {
    const done = s.waiting == null;
    ask = h('div', { class: 'cl-ask' },
      h('div', { class: 'who' }, `${playerAt(g, s.seat)?.name ?? 'Someone'} suggests`),
      h('div', { class: 'cl-three' }, s.cards.map((id) => cardEl(g.cards[id], {}))),
      h('div', { class: 'res' }, done ? outcome(g, s) : `Waiting for ${playerAt(g, s.waiting)?.name ?? 'someone'} to choose a card`,
        s.passed.length && !done ? h('small', {}, `${s.passed.map((x) => playerAt(g, x)?.name).join(', ')} could not show`) : null));
  } else {
    ask = h('div', { class: 'cl-ask idle' }, `${mover?.name ?? 'Someone'}: make a suggestion on your phone`);
  }
  const log = g.log.slice().reverse().slice(0, 6).map((e) => entryEl(g, e));
  return h('div', { class: 'cl-tv' },
    h('div', { class: 'cl-top-bar' }, h('h1', {}, 'C', h('span', {}, 'lue')), now),
    h('div', { class: 'cl-main' },
      h('div', { class: 'cl-people' }, g.players.map((p) => person(g, p))),
      h('div', { class: 'cl-case' }, h('div', { class: 'cl-cap' }, over ? 'The answer' : 'The secret'), h('div', { class: 'cl-three big' }, caseCards), ask),
      h('div', { class: 'cl-log' }, h('div', { class: 'cl-cap' }, 'Record'), log.length ? log : h('div', { class: 'cl-entry' }, 'No suggestions yet'))));
}

/** Sounds, from what changed since the last view (the shared cue names). */
export function onChange(prev, view, sound) {
  const p = prev.game; const g = view.game;
  if (!p || !g) return;
  if (g.phase === 'lobby' && p.phase === 'lobby' && g.players.length > p.players.length) sound.play('join');
  if (p.phase !== 'playing' && g.phase === 'playing') sound.play('roundstart');
  if (p.phase === 'playing' && g.phase === 'playing') {
    const s = g.suggestion; const q = p.suggestion;
    // A new suggestion, and then its answer (at once when a player had only one card to show).
    if (s && (!q || q.n !== s.n)) {
      sound.play('chip');
      if (s.waiting == null) setTimeout(() => sound.play(s.shownBy == null ? 'drop' : 'lock'), 450);
    } else if (s && q && q.waiting != null && s.waiting == null) sound.play(s.shownBy == null ? 'drop' : 'lock');
    // A wrong accusation.
    if (g.count > p.count && g.log.at(-1)?.kind === 'accuse') sound.play('strike');
    else if (g.turn !== p.turn && !(s && q && q.n !== s.n)) sound.play('chip');
  }
  if (p.phase === 'playing' && g.phase === 'over') {
    if (g.last && g.last.correct === false) sound.play('strike');
    setTimeout(() => sound.play('fanfare'), 500);
  }
}
