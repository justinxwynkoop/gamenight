// Guess Who on the host page. No host is needed: the players start, end and play again from their phones. The host page
// shows the board, whose turn it is and how many faces each player has left, and has the same buttons.
import { h } from '../../common.js';
import { button, card, eyebrow } from '../../ui.js';
import { loadStyles, cardEl, playerAt } from './shared.js';

const SUB = { lobby: 'Waiting for players', playing: 'Playing', over: 'Game over' };

export function render(raw, ctx) {
  loadStyles();
  const g = raw.game;
  const { act } = ctx;
  const n = raw.room.players.length;
  const body = []; const dock = [];
  if (g.phase === 'lobby') {
    body.push(card(eyebrow('How it works'), h('p', { class: 'dim' }, 'Guess Who is for two players, each on their own phone, with the board of 24 faces on the TV. Each is secretly dealt a face. They take turns asking a yes or no question out loud, flip down the faces that are out on their phone, and when they are sure, name the other player’s face. Right wins; wrong loses. Either player can press Start on their phone, or you can here.'),
      n < 2 ? h('p', {}, `Waiting for ${2 - n} more ${n === 1 ? 'player' : 'players'}.`) : h('p', {}, `${raw.room.players.map((p) => p.name).join(' and ')} are ready.`)));
    dock.push(button({ label: 'Start the game', icon: 'play', kind: 'primary', size: 'lg', block: true, disabled: n < 2, onclick: () => act('start') }));
  } else {
    const over = g.phase === 'over';
    body.push(card(eyebrow('Now'), h('div', { class: 'card-title' }, g.lineText.text), h('p', { class: 'dim' }, g.lineText.next),
      h('div', { class: 'gw-p', style: { padding: 0 } }, h('div', { class: 'gw-board' }, g.board.map((c) => {
        const owner = over ? g.secrets.indexOf(c.id) : -1;
        return cardEl(c, owner >= 0 ? { state: 'ring', ring: playerAt(g, owner)?.color ?? '#ffb020', tag: playerAt(g, owner)?.name } : {});
      }))),
      h('p', { class: 'dim' }, g.players.map((p) => `${p.name}: ${p.left} faces left, ${p.wins} ${p.wins === 1 ? 'win' : 'wins'}`).join(' · '))));
    if (over) dock.push(button({ label: 'Play again', icon: 'refresh', kind: 'primary', size: 'lg', block: true, onclick: () => act('playAgain') }));
  }
  return {
    title: 'Guess Who', sub: SUB[g.phase] ?? '', body, dock: dock.length ? h('div', { class: 'dock-row' }, dock) : null, settings: [],
    danger: g.phase === 'lobby' ? [] : [button({
      label: 'End game', icon: 'x', kind: 'bad', block: true,
      onclick: () => ctx.confirm({ title: 'End the game?', message: 'Back to the lobby; the wins start again from nothing.', confirmLabel: 'End game', onConfirm: () => act('endGame') }),
    })],
  };
}
