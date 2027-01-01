import { h } from '../../common.js';
import { button, card } from '../../ui.js';

export function render({ game: g }, ctx) {
  const press = (label, action, disabled = false) => button({
    label, disabled, kind: 'primary', onclick: () => ctx.act(action, { step: g.step }),
  });
  let control;
  if (g.phase === 'lobby') control = press('Start game', 'start', !g.ready);
  if (g.phase === 'discuss') control = press('Open voting', 'openVote');
  if (g.phase === 'result') control = press(g.retry ? 'Try the new words' : 'Continue', 'next');
  if (g.phase === 'over') control = press('Play again', 'playAgain', !g.ready);
  return {
    title: g.lobbyTitle, sub: g.line, settings: [],
    body: [card(h('p', {}, g.phase === 'lobby' ? g.rules : g.detail),
      g.prompts.length ? h('p', {}, g.prompts.join(' · ')) : null)],
    dock: control ? h('div', { class: 'dock-row' }, control) : null,
    danger: g.phase === 'lobby' ? [] : [button({
      label: 'End game', kind: 'bad', onclick: () => ctx.confirm({
        title: 'End this game?', confirmLabel: 'End game', onConfirm: () => ctx.act('endGame', { step: g.step }),
      }),
    })],
  };
}
