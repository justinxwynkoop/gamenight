// Over Under on the host page. No host is needed: the players start, move on and play again from their phones. The host
// page shows the question with its answer (for reading it out), who has locked in and the scores, and can choose the
// length and the question set, move on, or close the voting early.
import { h } from '../../common.js';
import { button, card, eyebrow, seg, toggle } from '../../ui.js';
import { loadStyles, ranked, ordinal } from './shared.js';

const SUB = { lobby: 'Waiting for players', intro: 'Next question', vote: 'Everyone is answering', reveal: 'The answer', over: 'Game over' };

export function render(raw, ctx) {
  loadStyles();
  const g = raw.game;
  const { act } = ctx;
  const n = raw.room.players.length;
  const body = []; const dock = [];
  const lobby = g.phase === 'lobby';
  if (lobby) {
    body.push(card(eyebrow('How it works'), h('p', { class: 'dim' }, 'Every question has a number for an answer and a line. Everyone picks More or Less on their phone, then the TV counts up to the truth. 2 to 12 players. Anyone can press Start on their phone, or you can here.'),
      n < 2 ? h('p', {}, `Waiting for ${2 - n} more ${n === 1 ? 'player' : 'players'}.`) : h('p', {}, `${raw.room.players.map((p) => p.name).join(', ')} are ready.`)));
    dock.push(button({ label: 'Start the game', icon: 'play', kind: 'primary', size: 'lg', block: true, disabled: n < 2, onclick: () => act('start') }));
  } else if (g.phase === 'over') {
    body.push(card(eyebrow('Final scores'), h('div', { class: 'list' }, ranked(g.players).map((p) => h('div', { class: 'rowi' }, h('div', { class: 'grow t' }, `${ordinal(p.place)}  ${p.name}`), h('span', { class: 'tag' }, String(p.score)))))));
    dock.push(button({ label: 'Play again', icon: 'refresh', kind: 'primary', size: 'lg', block: true, onclick: () => act('playAgain') }));
  } else {
    const q = g.question;
    body.push(card(eyebrow(q.bull ? 'The Bullseye' : `Question ${q.n} of ${q.regular}${q.c ? ` · ${q.c}` : ''}`),
      h('div', { class: 'card-title' }, q.q),
      q.bull ? null : h('p', {}, `More or less than ${q.lineText}?`),
      h('p', {}, h('b', {}, 'Answer: '), q.hostAnswer ?? q.aText ?? ''),
      q.hostFact ? h('p', { class: 'dim' }, q.hostFact) : null,
      g.phase === 'vote' ? h('p', { class: 'dim' }, `${g.locked.length} of ${g.players.length} locked in`) : null));
    body.push(card(eyebrow('Scores'), h('div', { class: 'list' }, ranked(g.players).map((p) => h('div', { class: 'rowi' },
      h('div', { class: 'grow t' }, p.name, g.locked.includes(p.id) ? ' 🔒' : ''), h('span', { class: 'tag' }, `${p.score} · ${p.sure} sure left`))))));
    if (g.phase === 'vote') dock.push(button({ label: 'Close the voting now', icon: 'chevron', kind: 'primary', size: 'lg', block: true, onclick: () => act('closeVoting') }));
    else dock.push(button({ label: g.phase === 'intro' ? 'Start the clock' : 'Next', icon: 'chevron', kind: 'primary', size: 'lg', block: true, onclick: () => act('next') }));
  }
  const settings = [
    card(eyebrow('Questions'),
      lobby ? h('select', { 'aria-label': 'Question set', onchange: (e) => act('setRules', { setId: e.target.value }) },
        h('option', { value: 'all', selected: g.settings.setId === 'all' }, 'All question sets (mixed)'),
        (g.sets ?? []).map((x) => h('option', { value: x.id, selected: g.settings.setId === x.id }, x.title)))
        : h('p', {}, g.setTitle),
      h('p', { class: 'dim' }, 'A TV does not ask the same question again until the set runs out. Write your own in the Questions tab.')),
    card(eyebrow('Rules'),
      h('div', { class: 't' }, 'Questions per game'),
      seg(g.lengths.map((len) => ({ value: len, label: String(len), disabled: !lobby })), g.settings.length, (len) => act('setRules', { length: len })),
      toggle({ label: 'The Bullseye', sub: 'A last question with no line: closest guess wins 30, dead on 50', checked: g.settings.bullseye, onchange: (on) => (lobby ? act('setRules', { bullseye: on }) : null) })),
  ];
  return {
    title: 'Over Under', sub: SUB[g.phase] ?? '', body, dock: dock.length ? h('div', { class: 'dock-row' }, dock) : null, settings,
    danger: lobby ? [] : [button({
      label: 'End game', icon: 'x', kind: 'bad', block: true,
      onclick: () => ctx.confirm({ title: 'End the game?', message: 'Back to the lobby; the scores start again from nothing.', confirmLabel: 'End game', onConfirm: () => act('endGame') }),
    })],
  };
}
