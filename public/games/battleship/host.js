// Battleship on the host page. No host is needed: the players start, end and play again from their phones. The host page
// shows both seas (with the shots and the ships sunk, never the fleets) and has the same buttons.
import { h } from '../../common.js';
import { button, card, eyebrow } from '../../ui.js';
import { loadStyles, seaEl, playerAt } from './shared.js';

const SUB = { lobby: 'Waiting for players', placing: 'Hiding fleets', playing: 'Playing', over: 'Game over' };

export function render(raw, ctx) {
  loadStyles();
  const g = raw.game;
  const { act } = ctx;
  const n = raw.room.players.length;
  const body = []; const dock = [];
  if (g.phase === 'lobby') {
    body.push(card(eyebrow('How it works'), h('p', { class: 'dim' }, 'Battleship is for two players, each on their own phone, with both seas on the TV. Each hides a fleet of five ships, then they take turns firing. Either player can press Start on their phone, or you can here.'),
      n < 2 ? h('p', {}, `Waiting for ${2 - n} more ${n === 1 ? 'player' : 'players'}.`) : h('p', {}, `${raw.room.players.map((p) => p.name).join(' and ')} are ready.`)));
    dock.push(button({ label: 'Start the game', icon: 'play', kind: 'primary', size: 'lg', block: true, disabled: n < 2, onclick: () => act('start') }));
  } else {
    const seas = g.waters
      ? h('div', { class: 'bs-p', style: { gridTemplateColumns: '1fr 1fr', gap: '10px' } }, [0, 1].map((s) => h('div', {}, h('div', { class: 'bs-cap' }, playerAt(g, s)?.name ?? ''),
        seaEl(g, { width: '100%', ships: [...g.waters[s].sunk.map((x) => ({ ...x, sunk: true })), ...g.waters[s].reveal.map((x) => ({ ...x, alive: true }))], grid: g.waters[s].grid, labels: false, animate: false, cross: g.hover && g.turn === 1 - s ? g.hover : null }))))
      : h('p', { class: 'dim' }, g.players.map((p) => `${p.name}: ${p.ready ? 'ready' : 'placing ships'}`).join(' · '));
    body.push(card(eyebrow('Now'), h('div', { class: 'card-title' }, g.lineText.text), h('p', { class: 'dim' }, g.lineText.next), seas,
      h('p', { class: 'dim' }, g.players.map((p) => `${p.name}: ${p.wins} ${p.wins === 1 ? 'win' : 'wins'}`).join(' · '))));
    if (g.phase === 'over') dock.push(button({ label: 'Play again', icon: 'refresh', kind: 'primary', size: 'lg', block: true, onclick: () => act('playAgain') }));
  }
  return {
    title: 'Battleship', sub: SUB[g.phase] ?? '', body, dock: dock.length ? h('div', { class: 'dock-row' }, dock) : null, settings: [],
    danger: g.phase === 'lobby' ? [] : [button({
      label: 'End game', icon: 'x', kind: 'bad', block: true,
      onclick: () => ctx.confirm({ title: 'End the game?', message: 'Back to the lobby; the wins start again from nothing.', confirmLabel: 'End game', onConfirm: () => act('endGame') }),
    })],
  };
}
