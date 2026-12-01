// No-Brainer on the browser TV (the Apple TV app draws its own, tv-app/.../NoBrainer/NoBrainerScreens.swift): the question
// and its four answers in the middle, the clock under them, and everyone's brain down the right side, filled with the
// brain cells they have left. At the answer the right one lights up, everyone's pick sits under the answer they chose,
// and whoever missed gets a DUH! and loses brain cells. The final standings at the end. What is happening now is at the
// top: the bottom of a TV screen can be cut off.
import { h } from '../../common.js';
import { celebrate } from '../../fireworks.js';
import { loadStyles, brain, levelBadge, brainLine, LETTERS, CHOICE_COLORS, FIREWORKS, playerById, winnerNames } from './shared.js';

// The seconds on the clock count down here between updates (the engine only sends the time left when something changes).
setInterval(() => {
  for (const el of document.querySelectorAll('.nb-secs[data-end]')) {
    const s = Math.max(0, Math.ceil((Number(el.dataset.end) - performance.now()) / 1000));
    if (el.textContent !== String(s)) el.textContent = String(s);
    el.classList.toggle('low', s <= 5);
  }
}, 200);

const title = () => h('h1', { class: 'nb-title' }, 'No-', h('span', {}, 'Brainer'));

/** The clock: a bar that drains, and the seconds. */
function clock(timer) {
  if (!timer) return null;
  const left = timer.leftMs; const total = timer.totalMs || 1;
  return h('div', { class: 'nb-clock' },
    h('div', { class: 'bar' }, h('i', { style: { width: `${(left / total) * 100}%`, animationDuration: `${left}ms` } })),
    h('div', { class: 'nb-secs', 'data-end': String(performance.now() + left) }, String(Math.ceil(left / 1000))));
}

function sidebar(g) {
  const picks = Object.fromEntries((g.reveal?.picks ?? []).map((p) => [p.id, p]));
  const rows = g.players.slice().sort((a, b) => a.rank - b.rank);
  return h('div', { class: 'nb-side' },
    h('div', { class: 'cap' }, 'Brain cells'),
    rows.map((p) => {
      const missed = g.phase === 'reveal' && !!picks[p.id]?.missed;
      return h('div', { class: `nb-srow ${p.answered && g.phase === 'question' ? 'in' : ''} ${missed ? 'duh' : ''} ${g.phase === 'reveal' && !missed && picks[p.id]?.choice === g.question.correct ? 'yes' : ''}` },
        brainLine(p, g.startBrains, { lost: picks[p.id]?.lost ?? 0, size: '4.6vmin' }),
        g.phase === 'question' ? h('span', { class: 'lk' }, p.answered ? '✓' : '…') : null,
        missed ? h('span', { class: 'stamp' }, 'DUH!') : null,
        g.phase === 'reveal' && picks[p.id]?.gained ? h('span', { class: 'stamp boost' }, '+1 🧠') : null);
    }));
}

function questionScreen(g) {
  const q = g.question;
  const reveal = g.phase === 'reveal';
  const byChoice = {};
  for (const p of g.reveal?.picks ?? []) if (p.choice !== null) (byChoice[p.choice] ??= []).push(p.id);
  const top = reveal
    ? h('div', { class: `nb-now ${g.reveal.missed ? 'bad' : 'good'}` }, g.lineText.next)
    : h('div', { class: 'nb-now' }, h('span', { class: 'q' }, `Question ${g.number} of ${g.total}`), levelBadge(q));
  return h('div', { class: 'nb-tv' },
    h('div', { class: 'nb-top' }, title(), top),
    h('div', { class: 'nb-stage' },
      h('div', { class: 'nb-main' },
        h('div', { class: 'nb-qcard' }, h('div', { class: 'nbc' }, q.cat, reveal ? null : h('span', {}, ` · ${q.levelName}`)), h('div', { class: 'text' }, q.text)),
        h('div', { class: `nb-choices n${q.choices.length}` }, q.choices.map((c, i) => h('div', {
          class: `nb-choice ${reveal ? (i === q.correct ? 'right' : 'dim') : ''}`, style: { '--cc': CHOICE_COLORS[i] },
        },
        h('span', { class: 'let' }, reveal && i === q.correct ? '✓' : LETTERS[i]),
        h('span', { class: 'tx' }, c),
        reveal && byChoice[i] ? h('span', { class: 'who' }, byChoice[i].map((id) => { const p = playerById(g, id); return p ? h('span', { class: 'chip', style: { '--pc': p.color } }, p.name) : null; })) : null))),
        reveal ? (q.fact ? h('div', { class: 'nb-fact' }, h('b', {}, 'Did you know? '), q.fact) : null) : clock(g.timer)),
      sidebar(g)));
}

function introScreen(g) {
  const q = g.question;
  return h('div', { class: 'nb-tv' },
    h('div', { class: 'nb-top' }, title(), h('div', { class: 'nb-now' }, h('span', { class: 'q' }, `${g.number} of ${g.total}`))),
    h('div', { class: 'nb-stage' },
      h('div', { class: 'nb-intro' },
        h('div', { class: 'num' }, h('small', {}, 'Question'), String(g.number)),
        h('div', { class: 'nbc' }, q.cat),
        levelBadge(q, { big: true }),
        h('div', { class: 'warn' }, q.final ? `Final question: a miss costs ${q.cost}!` : q.level === 1 ? 'Everybody knows this one…' : q.level === 3 ? 'A tough one: it only costs 1 to miss' : 'You really should know this')),
      sidebar(g)));
}

function overScreen(g) {
  const names = winnerNames(g);
  const rows = g.players.slice().sort((a, b) => a.rank - b.rank);
  const champ = playerById(g, g.winners[0]);
  return h('div', { class: 'nb-tv over' },
    h('div', { class: 'nb-top' }, title(), h('div', { class: 'nb-now' }, 'Play again on a phone')),
    h('div', { class: 'nb-final' },
      h('div', { class: 'champ' },
        h('div', { class: 'crown' }, '👑'),
        brain(champ ? champ.brains / g.startBrains : 1, { size: '24vmin', cls: 'big' }),
        h('div', { class: 'who' }, names.length > 1 ? `${names.join(' & ')} tie!` : `${names[0] ?? 'Someone'} wins!`),
        h('div', { class: 'sub' }, champ ? `${champ.brains} of ${g.startBrains} brain cells left` : '')),
      h('div', { class: 'nb-standings' }, rows.map((p) => h('div', { class: `row ${g.winners.includes(p.id) ? 'win' : ''}`, style: { '--pc': p.color } },
        h('span', { class: 'rk' }, String(p.rank)),
        brain(p.brains / g.startBrains, { size: '5.4vmin' }),
        h('span', { class: 'nm' }, p.name),
        h('span', { class: 'ms' }, p.misses === 1 ? '1 miss' : `${p.misses} misses`),
        h('b', {}, String(p.brains)))))));
}

export function lobby(v, ctx) {
  loadStyles();
  const g = v.game;
  const n = g.players.length;
  return h('div', { class: 'nb-tv nb-lobby-tv' },
    h('div', { class: 'nb-top' }, title(), h('div', { class: 'nb-now' }, `${g.setTitle || 'Questions'} · ${g.settings.count} questions · ${g.settings.seconds} seconds`)),
    h('div', { class: 'nb-lobby' },
      h('div', { class: 'left' },
        h('div', { class: 'pitch' }, 'Trivia about things you ', h('em', {}, 'really'), ' ought to know. Everyone starts with ', h('b', {}, `${g.startBrains} brain cells`), '. Get it right and keep them. Miss, and you lose some.'),
        h('div', { class: 'nb-costs' }, g.levels.map((l) => h('div', { class: `cost lv${l.level}` }, h('b', {}, `−${l.cost}`), h('span', {}, l.name), h('small', {}, l.level === 1 ? 'everybody knows it' : l.level === 2 ? 'you should know it' : 'honestly, tough')))),
        h('div', { class: 'hint' }, 'The easier the question, the more it costs to miss it. The quickest right answer wins a brain cell back, and the final question costs double.'),
        h('div', { class: 'nb-roster' }, n ? g.players.map((p) => h('div', { class: 'pl', style: { '--pc': p.color } }, brain(1, { size: '3.4vmin' }), h('span', {}, p.name))) : h('div', { class: 'none' }, 'Nobody yet: scan the code to join')),
        h('div', { class: 'say' }, n ? 'Anyone presses Start on their phone' : '', ctx.info?.code ? h('small', {}, 'Join at ', h('b', {}, ctx.info.site), ' with code ', h('b', { class: 'roomcode' }, ctx.info.code)) : null)),
      h('div', { class: 'qr-big' }, ctx.qr())));
}

export function render(v, ctx) {
  loadStyles();
  const g = v.game;
  celebrate(g.phase === 'over' ? `nb-${g.games}-${g.winners.join('')}` : null, FIREWORKS);
  // The music under the play: its quiz music loops while a question is up.
  if (g.phase === 'question') { if (!ctx?.sound?.musicPlaying?.()) ctx?.sound?.music?.('think', { owner: 'game', loop: true }); } else ctx?.sound?.stopMusic?.('game');
  if (g.phase === 'over') return overScreen(g);
  if (g.phase === 'intro') return introScreen(g);
  if (g.phase === 'question' || g.phase === 'reveal') return questionScreen(g);
  return lobby(v, ctx);
}

/** Sounds, from what changed since the last view (the shared cue names; No-Brainer borrows Jeopardy's recordings). */
export function onChange(prev, view, sound) {
  const p = prev.game; const g = view.game;
  if (!p || !g) return;
  if (g.phase === 'lobby' && p.phase === 'lobby' && g.players.length > p.players.length) sound.play('join');
  if (g.phase === 'intro' && (p.phase !== 'intro' || p.number !== g.number)) sound.play(p.phase === 'lobby' || p.phase === 'over' ? 'roundstart' : 'pick');
  if (g.phase === 'question' && p.phase !== 'question') sound.play('open');
  if (g.phase === 'question' && p.phase === 'question' && g.players.filter((x) => x.answered).length > p.players.filter((x) => x.answered).length) sound.play('lock');
  if (g.phase === 'reveal' && p.phase !== 'reveal') sound.play(g.reveal.missed ? 'wrong' : 'correct');
  if (g.phase === 'over' && p.phase !== 'over') { sound.play('fanfare'); sound.play('applause'); }
}
