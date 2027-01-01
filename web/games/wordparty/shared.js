import { h } from '../../common.js';

export function loadStyles() {
  const href = '/games/wordparty/style.css';
  if (!document.querySelector(`link[href="${href}"]`)) document.head.append(h('link', { rel: 'stylesheet', href }));
}

export const theme = (g) => g.game === 'wordlink' ? 'wp-link' : 'wp-odd';

export function wordCards(g) {
  return g.prompts.length ? h('div', { class: 'wp-words' }, g.prompts.map((word) => h('strong', {}, word))) : null;
}

export function roster(g) {
  return g.roster.length ? h('div', { class: 'wp-roster' }, h('small', {}, g.rosterLabel),
    h('ol', {}, g.roster.map((name) => h('li', {}, name)))) : null;
}

export function scoreboard(g) {
  const players = [...g.players].sort((a, b) => b.score - a.score);
  return h('ul', { class: 'wp-scores' }, players.map((p) =>
    h('li', { class: p.connected ? '' : 'wp-away' }, h('i', { style: { background: p.color } }),
      h('span', {}, p.name), h('b', {}, g.phase === 'lobby' ? '' : p.score))));
}
