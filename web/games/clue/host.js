// Clue on the host page. No host is needed: the players start, end and play again from their phones. The host page shows who is
// to move, how many cards each player holds and the record of suggestions (never anyone's cards), and has the same buttons,
// plus one for when the player who has to show a card is away.
import { h } from '../../common.js';
import { button, card, eyebrow } from '../../ui.js';
import { loadStyles, playerAt, outcome } from './shared.js';

const SUB = { lobby: 'Waiting for players', playing: 'Playing', over: 'Game over' };

export function render(raw, ctx) {
  loadStyles();
  const g = raw.game;
  const { act } = ctx;
  const n = raw.room.players.length;
  const body = []; const dock = [];
  if (g.phase === 'lobby') {
    body.push(card(eyebrow('How it works'), h('p', { class: 'dim' }, 'Clue is for three to six players, each on their own phone, with the case on the TV. One suspect, one weapon and one room are the secret answer; the other cards are dealt to the players. On your turn you suggest a suspect, weapon and room; the next player who holds one of them secretly shows you a card. Keep notes on your phone, and when you know the answer, accuse: right wins, wrong and you are out. Anyone can press Start on their phone, or you can here.'),
      n < g.minPlayers ? h('p', {}, `Waiting for ${g.minPlayers - n} more ${g.minPlayers - n === 1 ? 'player' : 'players'}.`) : h('p', {}, `${raw.room.players.map((p) => p.name).join(', ')} are ready.`)));
    dock.push(button({ label: 'Start the game', icon: 'play', kind: 'primary', size: 'lg', block: true, disabled: n < g.minPlayers, onclick: () => act('start') }));
  } else {
    const over = g.phase === 'over';
    const waiting = g.suggestion?.waiting;
    body.push(card(eyebrow('Now'), h('div', { class: 'card-title' }, g.lineText.text), h('p', { class: 'dim' }, g.lineText.next),
      h('p', { class: 'dim' }, g.players.map((p) => `${p.name}: ${p.out ? 'out' : `${p.cards} cards`}${p.wins ? `, ${p.wins} ${p.wins === 1 ? 'win' : 'wins'}` : ''}`).join(' · '))));
    if (over) body.push(card(eyebrow('The answer'), h('div', { class: 'card-title' }, g.solution.map((id) => `${g.cards[id].icon} ${g.cards[id].name}`).join(' · '))));
    if (g.log.length) body.push(card(eyebrow('Record'), ...g.log.slice().reverse().map((e) => h('p', { class: 'dim' },
      `${playerAt(g, e.seat)?.name ?? ''}${e.kind === 'accuse' ? ' accused' : ''}: ${e.cards.map((id) => g.cards[id].name).join(', ')}. ${e.kind === 'accuse' ? (e.correct ? 'Right!' : 'Wrong.') : outcome(g, e)}`))));
    if (waiting != null && !playerAt(g, waiting)?.connected) dock.push(button({ label: `Show a card for ${playerAt(g, waiting)?.name} (away)`, icon: 'play', kind: 'primary', size: 'lg', block: true, onclick: () => act('autoShow') }));
    if (over) dock.push(button({ label: 'Play again', icon: 'refresh', kind: 'primary', size: 'lg', block: true, onclick: () => act('playAgain') }));
  }
  return {
    title: 'Clue', sub: SUB[g.phase] ?? '', body, dock: dock.length ? h('div', { class: 'dock-row' }, dock) : null, settings: [],
    danger: g.phase === 'lobby' ? [] : [button({
      label: 'End game', icon: 'x', kind: 'bad', block: true,
      onclick: () => ctx.confirm({ title: 'End the game?', message: 'Back to the lobby; the wins start again from nothing.', confirmLabel: 'End game', onConfirm: () => act('endGame') }),
    })],
  };
}
