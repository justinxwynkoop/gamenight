// Over Under on a phone. In the lobby: the rules, the game length and the question set, and Start. During a question:
// the question and the line, two big buttons (MORE and LESS) and the Sure Thing switch; on the Bullseye a number box.
// After the answer: right or wrong and the points, your place, and Next. At the end: the standings and Play again.
import { h, setKids } from '../../common.js';
import { loadStyles, art, logo, say, clockBar, ranked, ordinal } from './shared.js';

export function mount(container, { send }) {
  loadStyles();
  let view = null;
  let sure = false;          // the Sure Thing switch for this question
  let qKey = '';
  let confirmEnd = false;
  let draft = '';            // the Bullseye guess being typed

  const myRow = (g, me) => g.result?.rows.find((r) => r.id === me.id) ?? null;

  function lobby(g) {
    const n = g.players.length;
    const s = g.settings;
    return [logo(),
      h('div', { class: 'ou-box' },
        h('p', {}, 'Every question has a number for an answer and a line. Is the real number ', h('b', { style: { color: 'var(--ou-more)' } }, 'more'), ' or ', h('b', { style: { color: 'var(--ou-less)' } }, 'less'), '? Right answers score 10.'),
        h('p', {}, 'You get two Sure Things: double points if you are right, minus 10 if you are wrong.'),
        h('p', {}, 'Bonuses: the only one right is a Lone Wolf (+10), and three or more in a row earns +5 a question. The last More-or-Less question counts double.'),
        s.bullseye ? h('p', {}, 'The last question is the Bullseye: type your best guess, and the closest wins 30.') : null),
      h('div', { class: 'ou-box' }, h('h2', {}, 'How long?'),
        h('div', { class: 'ou-seg' }, g.lengths.map((len) => h('button', { type: 'button', class: s.length === len ? 'on' : '', onclick: () => send({ t: 'rules', length: len }) }, `${len} questions`))),
        h('div', { class: 'ou-seg' },
          h('button', { type: 'button', class: s.bullseye ? 'on' : '', onclick: () => send({ t: 'rules', bullseye: true }) }, '🎯 With the Bullseye'),
          h('button', { type: 'button', class: s.bullseye ? '' : 'on', onclick: () => send({ t: 'rules', bullseye: false }) }, 'Without')),
        g.sets.length > 1 ? h('div', { class: 'ou-seg' }, g.sets.map((set) => h('button', { type: 'button', class: s.setId === set.id ? 'on' : '', onclick: () => send({ t: 'rules', setId: set.id }) }, set.title))) : null),
      h('button', { type: 'button', class: 'ou-btn go', disabled: n < g.minPlayers, onclick: () => send({ t: 'start' }) }, n < g.minPlayers ? 'Waiting for more players…' : 'Start game'),
      h('p', { class: 'dim' }, n < g.minPlayers ? 'Ask someone to scan the code on the TV.' : `${n} players. Anyone can press Start.`)];
  }

  function qcard(g) {
    const q = g.question;
    return h('div', { class: 'ou-qcard' },
      h('div', { class: 'top' }, h('span', {}, q.c || ''), h('span', {}, q.bull ? 'Bullseye' : q.double ? `${q.n} of ${q.regular} · ×2 points` : `${q.n} of ${q.regular}`)),
      h('div', { class: 'q' }, q.q),
      q.bull ? null : h('div', { class: 'line' }, 'More or less than', h('b', {}, q.lineText)));
  }

  function standing(g, me) {
    const list = ranked(g.players);
    const mine = list.find((p) => p.id === me.id);
    return mine ? h('div', { class: 'ou-mine' }, h('span', {}, `You are ${ordinal(mine.place)}`), h('b', {}, `${mine.score} pts`)) : null;
  }

  function answering(g, me) {
    const q = g.question;
    if (me.vote) {
      return [qcard(g), me.vote.guess != null
        ? h('div', { class: 'ou-locked guess' }, h('span', {}, 'Locked in'), h('b', {}, say(me.vote.guess)), h('small', {}, 'Watch the TV'))
        : h('div', { class: `ou-locked ${me.vote.pick}` }, h('span', {}, 'Locked in'), h('b', {}, me.vote.pick === 'more' ? 'More ▲' : 'Less ▼'), h('small', {}, me.vote.sure ? 'With a Sure Thing ×2' : 'Watch the TV')),
      clockBar(g.timer)];
    }
    if (!me.canAnswer) return [qcard(g), h('p', { class: 'dim' }, 'Watch the TV: you join in next game.'), clockBar(g.timer)];
    if (q.bull) {
      const input = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'Your guess', value: draft, 'aria-label': 'Your guess',
        oninput: (e) => { draft = e.target.value; btn.disabled = !Number.isFinite(Number(draft.replace(/[, ]/g, ''))) || !draft.trim(); } });
      const btn = h('button', { type: 'button', class: 'ou-btn go', disabled: !draft.trim(), onclick: () => send({ t: 'guess', value: draft.replace(/[, ]/g, '') }) }, 'Lock in my guess');
      return [qcard(g), h('div', { class: 'ou-guess' }, input, btn), h('p', { class: 'dim' }, 'Closest wins 30 points. Dead on wins 50.'), clockBar(g.timer)];
    }
    const left = me.sure;
    return [qcard(g),
      h('div', { class: 'ou-pick' },
        h('button', { type: 'button', class: 'more', onclick: () => send({ t: 'vote', pick: 'more', sure }) }, art('more'), 'More'),
        h('button', { type: 'button', class: 'less', onclick: () => send({ t: 'vote', pick: 'less', sure }) }, art('less'), 'Less')),
      h('button', { type: 'button', class: `ou-sure ${sure ? 'on' : ''}`, disabled: left < 1, onclick: () => { sure = !sure; render(); } },
        h('em', {}, '×2'), h('span', {}, sure ? 'Sure Thing is ON for this one' : 'Use a Sure Thing?', h('small', {}, left < 1 ? 'None left' : `${left} left. Right: +20. Wrong: -10.`))),
      clockBar(g.timer)];
  }

  function revealed(g, me) {
    const q = g.question;
    const r = myRow(g, me);
    let verdict;
    if (!r || (r.pick == null && r.guess == null)) verdict = h('div', { class: 'ou-verdict none' }, h('b', {}, 'No answer'), h('span', {}, `It was ${q.aText}`));
    else if (q.bull) verdict = h('div', { class: `ou-verdict ${r.right ? 'yes' : 'no'}` }, h('b', {}, r.exact ? 'Dead on!' : r.right ? 'Closest!' : 'Not the closest'), h('span', {}, `It was ${q.aText}. You said ${say(r.guess)}.`), r.points ? h('div', { class: 'pts' }, `+${r.points}`) : null);
    else verdict = h('div', { class: `ou-verdict ${r.right ? 'yes' : 'no'}` }, h('b', {}, r.right ? 'Right!' : 'Wrong'), h('span', {}, `It was ${q.aText}: ${g.result.right === 'more' ? 'more' : 'less'}.`),
      h('div', { class: 'pts' }, r.points > 0 ? `+${r.points}` : String(r.points)),
      r.wolf ? h('span', {}, '🐺 Lone Wolf bonus') : null,
      r.streak >= 3 ? h('span', {}, `🔥 ${r.streak} in a row${r.right ? ': streak bonus' : ''}`) : null,
      r.double ? h('span', {}, '×2 Double points') : null);
    return [verdict, standing(g, me), q.fact ? h('div', { class: 'ou-box' }, h('p', {}, q.fact)) : null,
      h('button', { type: 'button', class: 'ou-btn go', onclick: () => send({ t: 'next' }) }, q.n >= q.of ? 'See the final scores' : 'Next question')];
  }

  function finished(g, me) {
    const list = ranked(g.players);
    const won = g.winners.includes(me.id);
    const names = g.winners.map((id) => g.players.find((p) => p.id === id)?.name).filter(Boolean);
    return [h('div', { class: `ou-verdict ${won ? 'yes' : 'none'}` }, art('trophy'), h('b', {}, won ? (names.length > 1 ? 'You tie for the win!' : 'You win!') : `${names.join(' & ')} ${names.length > 1 ? 'tie' : 'wins'}`)),
      h('div', { class: 'ou-board' }, list.map((p) => h('div', { class: `ou-chip ${p.id === me.id ? 'me' : ''}`, style: { '--pc': p.color } }, h('span', { class: 'dot' }), h('span', { class: 'nm' }, `${ordinal(p.place)}  ${p.name}`), h('b', { class: 'sc' }, String(p.score))))),
      h('button', { type: 'button', class: 'ou-btn go', onclick: () => send({ t: 'play-again' }) }, 'Play again')];
  }

  function render() {
    const g = view?.game;
    if (!g || !g.me) return;
    const me = g.me;
    const key = `${g.phase === 'lobby'}-${g.question?.n ?? ''}-${g.games}`;
    if (key !== qKey) { sure = false; draft = ''; qKey = key; confirmEnd = false; }
    // Typing a Bullseye guess: keep the box (and the keyboard) while views arrive (someone else locking in).
    const typing = document.activeElement?.tagName === 'INPUT' && container.contains(document.activeElement) && g.phase === 'vote' && !me.vote;
    if (typing) return;
    let body;
    if (g.phase === 'lobby') body = lobby(g);
    else if (g.phase === 'intro') body = [h('div', { class: 'ou-intro-p' }, g.question?.bull ? art('bullseye') : art('thinking'), h('b', {}, g.question?.bull ? 'The Bullseye' : `Question ${g.question?.n}`), h('span', { class: 'dim' }, 'Look at the TV')), standing(g, me)];
    else if (g.phase === 'vote') body = answering(g, me);
    else if (g.phase === 'reveal') body = revealed(g, me);
    else body = finished(g, me);
    const end = g.phase === 'lobby' ? null : h('button', { type: 'button', class: 'ou-btn ghost', onclick: () => { if (confirmEnd) { confirmEnd = false; send({ t: 'end-game' }); } else { confirmEnd = true; render(); } } },
      confirmEnd ? 'Tap again to end the game' : 'End game');
    setKids(container, h('div', { class: 'ou-p' }, body, end));
  }

  return {
    update(v) { view = v; render(); },
    onMessage(m) { if (m.t === 'ack') navigator.vibrate?.(30); },
    destroy() {},
  };
}
