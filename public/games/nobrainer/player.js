// No-Brainer on a phone: your brain (the brain cells you have left) at the top, then the question and four big answer
// buttons. Tap one to lock it in; there is no changing it. At the answer you see whether you knew it, and what it cost.
// Anyone can start, move on from the answer, play again or end the game.
import { h, setKids } from '../../common.js';
import { loadStyles, brain, levelBadge, LETTERS, CHOICE_COLORS, playerById, winnerNames } from './shared.js';

export function mount(container, { send }) {
  loadStyles();
  let view = null;
  let confirmEnd = false;
  let phaseKey = '';
  let sent = null;   // the answer just tapped, shown at once while the TV catches up

  const head = (g, me) => {
    const mine = playerById(g, me.id);
    if (!mine) return null;
    return h('div', { class: 'nb-me', style: { '--pc': mine.color } },
      brain(mine.brains / g.startBrains, { size: '54px' }),
      h('div', { class: 'tx' }, h('b', {}, mine.name), h('span', {}, `${mine.brains} of ${g.startBrains} brain cells`)),
      g.phase !== 'lobby' ? h('div', { class: 'rk' }, h('small', {}, 'place'), String(mine.rank)) : null);
  };

  function endButton() {
    return h('button', { type: 'button', class: 'nb-btn ghost', onclick: () => { if (confirmEnd) { confirmEnd = false; send({ t: 'end-game' }); } else { confirmEnd = true; render(); } } },
      confirmEnd ? 'Tap again to end the game' : 'End game');
  }

  function lobby(g, me) {
    const n = g.players.length;
    return [head(g, me),
      h('div', { class: 'nb-box' },
        h('h2', {}, 'No-Brainer'),
        h('p', {}, `Everyone starts with ${g.startBrains} brain cells. Every question has four answers: tap the right one on your phone before the clock runs out. Miss it, and you lose brain cells.`),
        h('div', { class: 'nb-costs sm' }, g.levels.map((l) => h('div', { class: `cost lv${l.level}` }, h('b', {}, `−${l.cost}`), h('span', {}, l.name)))),
        h('p', { class: 'dim' }, `The easier the question, the more it costs to miss it. Quickest right answer: +1 brain cell back. The final question costs double. ${g.settings.count} questions, ${g.settings.seconds} seconds each.`)),
      h('button', { type: 'button', class: 'nb-btn go', disabled: n < g.minPlayers, onclick: () => send({ t: 'start' }) }, 'Start game'),
      h('p', { class: 'dim center' }, `${n} ${n === 1 ? 'player' : 'players'} so far. Anyone can press Start.`)];
  }

  function intro(g, me) {
    const q = g.question;
    return [head(g, me), h('div', { class: 'nb-box center nb-ready' },
      h('div', { class: 'big' }, `Question ${g.number}`), h('div', { class: 'nbc' }, q.cat), levelBadge(q), h('p', { class: 'dim' }, 'Get ready…')),
    h('button', { type: 'button', class: 'nb-btn ghost', onclick: () => send({ t: 'next' }) }, 'Go now')];
  }

  function question(g, me) {
    const q = g.question;
    const choice = me.choice ?? sent;
    const waiting = g.players.filter((p) => !p.answered && p.connected).length;
    return [head(g, me),
      h('div', { class: 'nb-box' }, h('div', { class: 'qhead' }, h('span', {}, `${g.number} of ${g.total} · ${q.cat}`), levelBadge(q)), h('div', { class: 'qtext' }, q.text)),
      h('div', { class: 'nb-answers' }, q.choices.map((c, i) => h('button', {
        type: 'button', class: `nb-ans ${choice === i ? 'sel' : choice !== null ? 'dim' : ''}`, style: { '--cc': CHOICE_COLORS[i] },
        disabled: !me.canAnswer || choice !== null,
        onclick: () => { sent = i; render(); send({ t: 'answer', choice: i }); },
      }, h('span', { class: 'let' }, LETTERS[i]), h('span', { class: 'tx' }, c)))),
      me.playing ? h('p', { class: 'dim center' }, choice !== null ? `Locked in: ${LETTERS[choice]}. ${waiting ? `Waiting for ${waiting} more…` : ''}` : 'Tap your answer. No changing it!')
        : h('p', { class: 'dim center' }, 'You joined after the start: watch this one, and join the next game.')];
  }

  function reveal(g, me) {
    const q = g.question;
    const pick = g.reveal.picks.find((p) => p.id === me.id);
    const right = pick && pick.choice === q.correct;
    const verdict = !pick ? h('div', { class: 'nb-verdict' }, h('b', {}, 'The answer'), h('span', {}, q.choices[q.correct]))
      : right ? h('div', { class: 'nb-verdict good' }, h('b', {}, pick.gained ? 'Quickest!' : 'You knew it!'), h('span', {}, pick.gained ? 'You win a brain cell back' : 'No brain cells lost'))
        : h('div', { class: 'nb-verdict bad' }, h('b', {}, 'DUH!'), h('span', {}, pick.missed ? (pick.lost ? `You lose ${pick.lost} brain cell${pick.lost === 1 ? '' : 's'}` : 'Nothing left to lose!') : 'You were away for that one'));
    return [head(g, me), verdict,
      h('div', { class: 'nb-box' }, h('div', { class: 'qtext sm' }, q.text),
        h('div', { class: 'nb-answers sm' }, q.choices.map((c, i) => h('div', { class: `nb-ans ${i === q.correct ? 'right' : pick?.choice === i ? 'wrong' : 'dim'}`, style: { '--cc': CHOICE_COLORS[i] } },
          h('span', { class: 'let' }, i === q.correct ? '✓' : LETTERS[i]), h('span', { class: 'tx' }, c)))),
        q.fact ? h('p', { class: 'fact' }, q.fact) : null),
      h('button', { type: 'button', class: 'nb-btn go', onclick: () => send({ t: 'next' }) }, g.number >= g.total ? 'See who won' : 'Next question')];
  }

  function over(g, me) {
    const names = winnerNames(g);
    const won = g.winners.includes(me.id);
    const rows = g.players.slice().sort((a, b) => a.rank - b.rank);
    return [head(g, me),
      h('div', { class: `nb-verdict ${won ? 'good' : ''}` }, h('b', {}, won ? (names.length > 1 ? 'You tie for the win!' : 'You win!') : names.length > 1 ? `${names.join(' & ')} tie!` : `${names[0] ?? 'Someone'} wins!`), h('span', {}, 'Most brain cells left')),
      h('div', { class: 'nb-box' }, rows.map((p) => h('div', { class: 'nb-rowp', style: { '--pc': p.color } }, h('span', { class: 'rk' }, String(p.rank)), brain(p.brains / g.startBrains, { size: '30px' }), h('span', { class: 'nm' }, p.name), h('b', {}, String(p.brains))))),
      h('button', { type: 'button', class: 'nb-btn go', onclick: () => send({ t: 'play-again' }) }, 'Play again'),
      endButton()];
  }

  function render() {
    const g = view?.game;
    if (!g || !g.me) return;
    const key = `${g.phase}-${g.number}`;
    if (key !== phaseKey) { phaseKey = key; sent = null; confirmEnd = false; }
    const me = g.me;
    let kids;
    if (g.phase === 'lobby') kids = lobby(g, me);
    else if (g.phase === 'intro') kids = [...intro(g, me), endButton()];
    else if (g.phase === 'question') kids = [...question(g, me), endButton()];
    else if (g.phase === 'reveal') kids = [...reveal(g, me), endButton()];
    else kids = over(g, me);
    setKids(container, h('div', { class: 'nb-p' }, kids));
  }

  return {
    update(v) { view = v; render(); },
    onMessage(m) { if (m.t === 'ack') navigator.vibrate?.(30); },
    destroy() {},
  };
}
