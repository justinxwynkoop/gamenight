import { h } from '../../common.js';
import { loadStyles, theme, wordCards, roster, scoreboard } from './shared.js';

export function render({ game: g }) {
  loadStyles();
  return h('section', { class: `wp-tv ${theme(g)}` },
    h('header', {}, h('h1', {}, g.lobbyTitle), h('p', {}, `Round ${g.round} of ${g.total}`)),
    h('div', { class: 'wp-stage' }, h('h2', {}, g.line), wordCards(g), h('p', {}, g.detail), roster(g)),
    scoreboard(g));
}
