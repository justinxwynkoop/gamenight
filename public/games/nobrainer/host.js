// No-Brainer on the host page. No host is needed: the players start, answer, move on and play again from their phones.
// The host page picks the question set, how many questions and how long the clock runs, shows the right answer while a
// question is up (to read it out, or just to know), and can hurry things along.
import { h } from '../../common.js';
import { button, seg, card, eyebrow } from '../../ui.js';
import { loadStyles, brainLine, levelBadge, LETTERS } from './shared.js';

const SUB = { lobby: 'Setting up', intro: 'Next question', question: 'Answering', reveal: 'The answer', over: 'Game over' };

export function render(raw, ctx) {
  loadStyles();
  const g = raw.game;
  const { act } = ctx;
  const body = []; const dock = [];
  const lobby = g.phase === 'lobby';
  if (lobby) {
    body.push(card(eyebrow('How it works'),
      h('p', { class: 'dim' }, `Everyone starts with ${g.startBrains} brain cells and answers every question on their own phone (four choices, ${g.settings.seconds} seconds). A right answer costs nothing. A miss, or no answer, costs brain cells: 3 for a Gimme, 2 for a Should-Know, 1 for a Brain-Bender. Most brain cells left after ${g.settings.count} questions wins; a tie goes to the quicker player.`),
      h('p', {}, g.players.length ? `${g.players.map((p) => p.name).join(', ')} ${g.players.length === 1 ? 'is' : 'are'} ready.` : 'Waiting for players.')));
    dock.push(button({ label: 'Start the game', icon: 'play', kind: 'primary', size: 'lg', block: true, disabled: g.players.length < g.minPlayers, onclick: () => act('start') }));
  } else {
    body.push(card(eyebrow(g.phase === 'over' ? 'Game over' : 'Now'), h('div', { class: 'card-title' }, g.lineText.text), h('p', { class: 'dim' }, g.lineText.next)));
    const q = g.question;
    if (q && q.text) {
      body.push(h('div', { class: 'nb-p host' }, h('div', { class: 'nb-box' },
        h('div', { class: 'qhead' }, h('span', {}, q.cat), levelBadge(q)),
        h('div', { class: 'qtext sm' }, q.text),
        h('div', { class: 'nb-hostans' }, q.choices.map((c, i) => h('div', { class: i === q.correct ? 'right' : '' }, h('b', {}, i === q.correct ? '✓' : LETTERS[i]), c))),
        q.fact && g.phase === 'reveal' ? h('p', { class: 'fact' }, q.fact) : null)));
    }
    body.push(card(eyebrow('Brain cells'), h('div', { class: 'nb-p host' }, g.players.slice().sort((a, b) => a.rank - b.rank).map((p) => brainLine(p, g.startBrains, { lost: g.reveal?.picks.find((x) => x.id === p.id)?.lost ?? 0, size: '34px' })))));
    if (g.phase === 'intro') dock.push(button({ label: 'Show the question now', icon: 'play', kind: 'primary', size: 'lg', block: true, onclick: () => act('next') }));
    if (g.phase === 'question') dock.push(button({ label: 'Time’s up: show the answer', icon: 'chevron', size: 'lg', block: true, onclick: () => act('next') }));
    if (g.phase === 'reveal') dock.push(button({ label: g.number >= g.total ? 'See who won' : 'Next question', icon: 'chevron', kind: 'primary', size: 'lg', block: true, onclick: () => act('next') }));
    if (g.phase === 'over') dock.push(button({ label: 'Play again', icon: 'refresh', kind: 'primary', size: 'lg', block: true, onclick: () => act('playAgain') }));
  }
  const settings = [
    card(eyebrow('Questions'),
      lobby ? h('select', { 'aria-label': 'Question set', onchange: (e) => act('setSet', { id: e.target.value }) },
        h('option', { value: 'all', selected: g.settings.setId === 'all' }, 'All question sets (mixed)'),
        (g.sets ?? []).map((x) => h('option', { value: x.id, selected: g.settings.setId === x.id }, x.title)))
        : h('p', {}, g.settings.setId === 'all' ? 'All question sets (mixed)' : g.settings.setId),
      h('p', { class: 'dim' }, 'A TV does not ask the same question again until the set runs out. Write your own in the Questions tab.')),
    card(eyebrow('Game'),
      h('div', { class: 't' }, 'Questions'),
      seg([{ value: 8, label: '8', sub: 'Quick' }, { value: 12, label: '12', sub: 'Classic' }, { value: 16, label: '16', sub: 'Long' }].map((o) => ({ ...o, disabled: !lobby })), g.settings.count, (n) => act('setCount', { n })),
      h('div', { class: 't' }, 'Seconds to answer'),
      seg([{ value: 15, label: '15', sub: 'Fast' }, { value: 20, label: '20', sub: 'Usual' }, { value: 30, label: '30', sub: 'Relaxed' }].map((o) => ({ ...o, disabled: !lobby })), g.settings.seconds, (n) => act('setSeconds', { n }))),
  ];
  return {
    title: 'No-Brainer', sub: SUB[g.phase] ?? '', body, dock: dock.length ? h('div', { class: 'dock-row' }, dock) : null, settings,
    danger: lobby ? [] : [button({
      label: 'End game', icon: 'x', kind: 'bad', block: true,
      onclick: () => ctx.confirm({ title: 'End the game?', message: 'Back to the lobby; everyone’s brain cells fill up again.', confirmLabel: 'End game', onConfirm: () => act('endGame') }),
    })],
  };
}
