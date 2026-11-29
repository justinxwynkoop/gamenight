// Card Golf on the host page. No host is needed: the players start, move on and play again from their phones. The host
// page shows the table and has the same buttons.
import { h } from '../../common.js';
import { button, card, eyebrow } from '../../ui.js';
import { loadStyles, gridEl, scoreCard } from './shared.js';

const SUB = { lobby: 'Waiting for players', playing: 'Playing', holeover: 'Hole over', over: 'Game over' };

export function render(raw, ctx) {
  loadStyles();
  const g = raw.game;
  const { act } = ctx;
  const n = raw.room.players.length;
  const body = []; const dock = [];
  if (g.phase === 'lobby') {
    body.push(card(eyebrow('How it works'), h('p', { class: 'dim' }, 'Card Golf (after Play Nine) is for 2 to 6 players, each on their own phone, with the table on the TV. Nine holes: swap cards to get a low score. Anyone can press Start on their phone, or you can here.'),
      n < 2 ? h('p', {}, `Waiting for ${2 - n} more ${n === 1 ? 'player' : 'players'}.`) : h('p', {}, `${raw.room.players.map((p) => p.name).join(', ')} are ready.`)));
    dock.push(button({ label: 'Start the game', icon: 'play', kind: 'primary', size: 'lg', block: true, disabled: n < 2, onclick: () => act('start') }));
  } else {
    body.push(card(eyebrow(`Hole ${g.hole} of ${g.holes}`), h('div', { class: 'card-title' }, g.lineText.text), h('p', { class: 'dim' }, g.lineText.next),
      h('div', { class: 'cg-p' }, g.phase === 'holeover' || g.phase === 'over' ? scoreCard(g, { small: true }) : h('div', { class: 'cg-others' }, g.players.map((p) => h('div', { class: 'cg-seat', style: { '--pc': p.color } }, h('div', { class: 'nm' }, h('i'), p.name), gridEl(p, { animate: false }), h('div', { class: 'sc' }, 'showing ', h('b', {}, String(p.visible)))))))));
    if (g.phase === 'holeover') dock.push(button({ label: g.hole >= g.holes ? 'See the final scores' : 'Next hole', icon: 'play', kind: 'primary', size: 'lg', block: true, onclick: () => act('nextHole') }));
    if (g.phase === 'over') dock.push(button({ label: 'Play again', icon: 'refresh', kind: 'primary', size: 'lg', block: true, onclick: () => act('playAgain') }));
  }
  return {
    title: 'Card Golf', sub: SUB[g.phase] ?? '', body, dock: dock.length ? h('div', { class: 'dock-row' }, dock) : null, settings: [],
    danger: g.phase === 'lobby' ? [] : [button({
      label: 'End game', icon: 'x', kind: 'bad', block: true,
      onclick: () => ctx.confirm({ title: 'End the game?', message: 'Back to the lobby; the scores start again from nothing.', confirmLabel: 'End game', onConfirm: () => act('endGame') }),
    })],
  };
}
