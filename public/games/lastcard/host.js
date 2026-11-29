// Last Card on the host page. No host is needed: the players start, end and play again from their phones. The host page
// shows the table (card counts, never cards) and has the same three buttons.
import { h } from '../../common.js';
import { button, card, eyebrow } from '../../ui.js';
import { loadStyles, cardEl, chip } from './shared.js';

const SUB = { lobby: 'Waiting for players', playing: 'Playing', over: 'Game over' };

export function render(raw, ctx) {
  loadStyles();
  const g = raw.game;
  const { act } = ctx;
  const n = raw.room.players.length;
  const body = []; const dock = [];
  if (g.phase === 'lobby') {
    body.push(card(eyebrow('How it works'), h('p', { class: 'dim' }, 'Last Card is for 2 to 10 players, each with their own hand on their phone, and the table on the TV. Anyone can press Start on their phone, or you can here.'),
      n < 2 ? h('p', {}, `Waiting for ${2 - n} more ${n === 1 ? 'player' : 'players'}.`) : h('p', {}, `${raw.room.players.map((p) => p.name).join(', ')} are ready.`)));
    dock.push(button({ label: 'Start the game', icon: 'play', kind: 'primary', size: 'lg', block: true, disabled: n < 2, onclick: () => act('start') }));
  } else {
    body.push(card(eyebrow('Now'), h('div', { class: 'card-title' }, g.lineText.text), h('p', { class: 'dim' }, g.lineText.next),
      h('div', { class: 'lc-p' },
        h('div', { class: 'lc-mid' }, h('div', { class: `lc-top ${g.color ?? ''}` }, g.top ? cardEl(g.top, { as: g.color }) : null)),
        h('div', { class: 'lc-others' }, g.players.map((p) => chip(g, p))))));
    if (g.phase === 'over') dock.push(button({ label: 'Play again', icon: 'refresh', kind: 'primary', size: 'lg', block: true, onclick: () => act('playAgain') }));
  }
  return {
    title: 'Last Card', sub: SUB[g.phase] ?? '', body, dock: dock.length ? h('div', { class: 'dock-row' }, dock) : null, settings: [],
    danger: g.phase === 'lobby' ? [] : [button({
      label: 'End game', icon: 'x', kind: 'bad', block: true,
      onclick: () => ctx.confirm({ title: 'End the game?', message: 'Back to the lobby; the wins start again from nothing.', confirmLabel: 'End game', onConfirm: () => act('endGame') }),
    })],
  };
}
