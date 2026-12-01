// Over Under on the browser TV (the Apple TV app draws its own, tv-app/FamilyGameNight/OverUnder/OverUnderScreens.swift).
// The question on a big card, the line in a glowing pill, MORE on the left and LESS on the right, and everyone along the
// bottom lighting up as they lock in. On the reveal the TV counts up to the real number on a meter with the line marked,
// stamps MORE or LESS, and moves each player under the side they picked. The Bullseye puts everyone's guess on a number
// line. The winner gets a podium and fireworks. What is happening goes at the top: the bottom of a TV can be cut off.
import { h } from '../../common.js';
import { celebrate } from '../../fireworks.js';
import { loadStyles, art, logo, say, clockBar, ranked, ordinal } from './shared.js';

// The reveal counts up once per question, whatever redraws happen meanwhile.
const COUNT_MS = 2400;
let countKey = null; let countStart = 0;

const chipOf = (p, extra = {}) => h('div', { class: `ou-chip ${extra.cls ?? ''} ${p.connected ? '' : 'off'}`, style: { '--pc': p.color } },
  h('span', { class: 'dot' }), h('span', { class: 'nm' }, p.name), extra.tail ?? null);

export function lobby(v, ctx) {
  loadStyles();
  const g = v.game;
  const n = g.players.length;
  return h('div', { class: 'ou-tv ou-lobby-tv' },
    h('div', { class: 'ou-lobby-head' }, art('thinking', 'mascot'), logo('big')),
    h('div', { class: 'ou-lobby' },
      h('div', { class: 'ou-lobby-left' },
        h('div', { class: 'ou-say' }, n < g.minPlayers ? `Waiting for ${g.minPlayers - n} more player${g.minPlayers - n === 1 ? '' : 's'}` : 'Ready to play!',
          h('small', {}, n < g.minPlayers ? 'Scan the code to join' : 'Anyone presses Start on their phone')),
        h('div', { class: 'ou-roster' }, g.players.map((p) => chipOf(p))),
        h('div', { class: 'ou-how' },
          h('div', {}, art('more'), h('b', {}, 'More'), h('span', {}, 'or'), h('b', { class: 'less' }, 'Less'), h('small', {}, 'Is the real number over or under the line? Pick on your phone.')),
          h('div', {}, h('em', {}, '×2'), h('small', {}, 'Two Sure Things each: double points if you are right, minus 10 if not.')),
          h('div', {}, h('em', {}, '+10'), h('small', {}, 'Lone Wolf: the only one right gets a bonus. Three in a row: +5 a question. The last one before the Bullseye counts double.')),
          g.settings.bullseye ? h('div', {}, art('bullseye'), h('small', {}, 'The last one is the Bullseye: type your guess, closest wins 30.')) : null),
        h('div', { class: 'ou-set' }, `${g.settings.length} questions${g.settings.bullseye ? ' + the Bullseye' : ''} · ${g.setTitle || 'Family Mix'}`),
        ctx.info?.code ? h('div', { class: 'ou-say' }, h('small', {}, 'or open ', h('b', {}, ctx.info.site), ' and type ', h('b', { class: 'roomcode' }, ctx.info.code))) : null),
      h('div', { class: 'qr-big' }, ctx.qr())));
}

function header(g) {
  const q = g.question;
  return h('div', { class: 'ou-bar' }, logo(),
    q ? h('div', { class: 'ou-where' }, q.c ? h('span', { class: 'cat' }, q.c) : null, h('span', { class: 'num' }, q.bull ? 'The Bullseye' : `Question ${q.n} of ${q.regular}`), q.double ? h('span', { class: 'cat ou-double' }, '×2 Double points') : null) : null);
}

/** Everyone along the bottom: locked in or not (never what they picked) and their score. */
function playersRow(g) {
  return h('div', { class: 'ou-row' }, g.players.map((p) => {
    const locked = g.locked.includes(p.id);
    return chipOf(p, { cls: locked ? 'locked' : (g.phase === 'vote' ? 'waiting' : ''), tail: h('b', { class: 'sc' }, String(p.score)) });
  }));
}

function intro(g) {
  const q = g.question;
  return h('div', { class: 'ou-tv' }, header(g),
    h('div', { class: `ou-intro ${q.bull ? 'bull' : ''}` },
      q.bull ? art('bullseye', 'spin') : null,
      h('div', { class: 'big' }, q.bull ? 'The Bullseye' : `Question ${q.n}`),
      h('div', { class: 'sub' }, q.bull ? 'No line this time. Type your best guess: closest wins 30 points, dead on wins 50.' : (q.c || 'More or less?'))),
    playersRow(g));
}

function sides(g, right) {
  const r = g.result;
  const under = (pick) => (r ? r.rows.filter((x) => x.pick === pick).map((x) => {
    const p = g.players.find((y) => y.id === x.id);
    if (!p) return null;
    return chipOf(p, { cls: x.right ? 'won' : 'lost', tail: h('b', { class: 'pts' }, x.points > 0 ? `+${x.points}` : String(x.points)) });
  }) : []);
  const side = (pick) => h('div', { class: `ou-side ${pick} ${right ? (right === pick ? 'right' : 'wrong') : ''}` },
    art(pick), h('div', { class: 'word' }, pick === 'more' ? 'More' : 'Less'),
    right === pick ? h('div', { class: 'stamp' }, pick === 'more' ? 'MORE!' : 'LESS!') : null,
    h('div', { class: 'who' }, under(pick)));
  return [side('more'), side('less')];
}

/** The meter for a reveal: the line marked, the fill growing to the answer while the number counts up. */
function meter(q) {
  const key = `${q.n}-${q.q}`;
  if (countKey !== key) { countKey = key; countStart = performance.now(); }
  const a = Number(q.a); const line = Number(q.line);
  const big = Math.max(a, line);
  const small = Math.max(Math.min(a, line), big / 1000);
  // Far apart (a line of 1 trillion, an answer of 20 quadrillion), the meter is a log scale so both show.
  const log = big / small > 25;
  const m = small / 10;
  const pos = (x) => Math.min(100, (log ? Math.log10(1 + Math.max(0, x) / m) / Math.log10(1 + (big * 1.2) / m) : Math.max(0, x) / (big * 1.2)) * 100);
  const fill = h('i', { class: 'fill' });
  const num = h('b', { class: 'count' }, '0');
  const el = h('div', { class: `ou-meter ${a > line ? 'more' : 'less'}` },
    h('div', { class: 'track' }, fill, h('div', { class: 'linemark', style: { left: `${pos(line)}%` } }, h('span', {}, `Line ${q.lineText}`))),
    h('div', { class: 'readout' }, num, q.unit ? h('small', {}, q.unit) : null));
  const ease = (t) => 1 - (1 - t) ** 3;
  const stepFn = () => {
    const t = Math.min(1, (performance.now() - countStart) / COUNT_MS);
    const now = a * ease(t);
    num.textContent = t >= 1 ? say(a) : say(Number.isInteger(a) ? Math.round(now) : Math.round(now * 10) / 10);
    fill.style.width = `${pos(now)}%`;
    el.classList.toggle('done', t >= 1);
    el.classList.toggle('past', now > line);
    if (t < 1 && el.isConnected) requestAnimationFrame(stepFn);
  };
  stepFn();
  requestAnimationFrame(stepFn);
  return el;
}

function vote(g) {
  const q = g.question;
  const revealing = g.phase === 'reveal';
  const right = revealing ? g.result?.right : null;
  // The verdict waits for the count: what is left of it is the CSS delay (redraws during the count keep the same moment).
  const m = revealing ? meter(q) : null;
  const wait = revealing ? Math.max(0, COUNT_MS - (performance.now() - countStart)) : 0;
  return h('div', { class: `ou-tv ${revealing ? 'revealing' : ''}`, style: { '--wait': `${Math.round(wait)}ms` } }, header(g),
    h('div', { class: 'ou-stage' },
      sides(g, right)[0],
      h('div', { class: 'ou-card' },
        h('div', { class: 'q' }, q.q),
        h('div', { class: 'ou-line' }, h('span', {}, 'More or less than'), h('b', {}, q.lineText), h('span', {}, '?')),
        revealing ? m : clockBar(g.timer),
        revealing && q.fact ? h('div', { class: 'fact' }, q.fact) : null),
      sides(g, right)[1]),
    revealing ? h('div', { class: 'ou-row' }, ranked(g.players).map((p) => chipOf(p, { tail: h('b', { class: 'sc' }, String(p.score)) }))) : playersRow(g));
}

function bull(g) {
  const q = g.question;
  const revealing = g.phase === 'reveal';
  let line = null;
  if (revealing && g.result) {
    const rows = g.result.rows.filter((r) => r.guess != null);
    const vals = [Number(q.a), ...rows.map((r) => r.guess)];
    const lo = Math.min(...vals); const hi = Math.max(...vals);
    const span = hi - lo || Math.max(1, hi);
    const at = (x) => 6 + ((x - lo) / span) * 88;
    line = h('div', { class: 'ou-numline' }, h('div', { class: 'rule' }),
      h('div', { class: 'flag', style: { left: `${at(Number(q.a))}%` } }, art('bullseye'), h('b', {}, say(q.a))),
      rows.map((r, i) => {
        const p = g.players.find((y) => y.id === r.id);
        return h('div', { class: `pin ${r.right ? 'won' : ''} ${i % 2 ? 'low' : ''}`, style: { left: `${at(r.guess)}%`, '--pc': p?.color ?? '#888', '--d': `${0.4 + i * 0.25}s` } },
          h('span', {}, p?.name ?? '?'), h('small', {}, say(r.guess)), r.right ? h('em', {}, r.exact ? '+50' : '+30') : null);
      }));
  }
  return h('div', { class: `ou-tv ${revealing ? 'revealing' : ''}` }, header(g),
    h('div', { class: 'ou-bull' },
      h('div', { class: 'ou-card wide' }, art('bullseye', revealing ? 'badge' : 'badge spin'),
        h('div', { class: 'q' }, q.q),
        revealing ? h('div', { class: 'ou-answer' }, h('span', {}, 'The answer'), h('b', {}, q.aText)) : h('div', { class: 'ou-line' }, h('span', {}, 'Type your best guess on your phone')),
        revealing ? line : clockBar(g.timer),
        revealing && q.fact ? h('div', { class: 'fact' }, q.fact) : null)),
    revealing ? h('div', { class: 'ou-row' }, ranked(g.players).map((p) => chipOf(p, { tail: h('b', { class: 'sc' }, String(p.score)) }))) : playersRow(g));
}

function over(g) {
  const list = ranked(g.players);
  const podium = list.slice(0, 3);
  const order = podium.length === 3 ? [podium[1], podium[0], podium[2]] : podium.length === 2 ? [podium[1], podium[0]] : podium;
  const names = g.winners.map((id) => g.players.find((p) => p.id === id)?.name).filter(Boolean);
  return h('div', { class: 'ou-tv ou-over' }, header(g),
    h('div', { class: 'ou-champ' }, art('trophy', 'cup'), h('div', { class: 'big' }, names.length > 1 ? `${names.join(' & ')} tie!` : `${names[0] ?? 'Someone'} wins!`),
      h('div', { class: 'sub' }, 'Play again on a phone')),
    h('div', { class: 'ou-podium' }, order.map((p) => h('div', { class: `step p${p.place}`, style: { '--pc': p.color } },
      h('div', { class: 'who' }, h('span', { class: 'dot' }), p.name), h('div', { class: 'block' }, h('b', {}, String(p.score)), h('small', {}, ordinal(p.place)))))),
    list.length > 3 ? h('div', { class: 'ou-row' }, list.slice(3).map((p) => chipOf(p, { tail: h('b', { class: 'sc' }, `${ordinal(p.place)} · ${p.score}`) }))) : null);
}

export function render(v, ctx) {
  loadStyles();
  const g = v.game;
  celebrate(g.phase === 'over' ? `ou-${g.games}-${g.winners.join(',')}` : null, ['#ff7a1a', '#ffd23f', '#22d3ee', '#a78bfa', '#ffffff']);
  // The thinking music runs while everyone is answering.
  if (g.phase === 'vote') { if (!ctx?.sound?.musicPlaying?.()) ctx?.sound?.music?.('think', { owner: 'game', loop: true }); } else ctx?.sound?.stopMusic?.('game');
  if (g.phase === 'over') return over(g);
  if (!g.question) return h('div', { class: 'ou-tv' }, header(g));
  if (g.phase === 'intro') return intro(g);
  return g.question.bull ? bull(g) : vote(g);
}

/** Sounds, from what changed since the last view (the shared cue names; the recordings are Guys vs Gals' own). */
export function onChange(prev, view, sound) {
  const p = prev.game; const g = view.game;
  if (!p || !g) return;
  if (g.phase === 'lobby' && p.phase === 'lobby' && g.players.length > p.players.length) sound.play('join');
  if (g.phase === 'intro' && (p.phase !== 'intro' || p.question?.n !== g.question?.n)) sound.play(g.question?.bull ? 'dd' : (g.question?.n === 1 ? 'roundstart' : 'pick'));
  if (g.phase === 'vote' && p.phase === 'intro') sound.play('open');
  if (g.phase === 'vote' && p.phase === 'vote' && g.locked.length > p.locked.length) sound.play('lock');
  if (g.phase === 'reveal' && p.phase === 'vote') {
    const allIn = p.locked.length >= p.players.filter((x) => x.connected).length;
    if (!allIn) sound.play('timeup');
    setTimeout(() => sound.play('ding'), allIn ? 200 : 900);
    // The stamp lands as the count finishes.
    setTimeout(() => sound.play(g.question?.bull ? 'applause' : 'correct'), COUNT_MS + 150);
  }
  if (g.phase === 'over' && p.phase !== 'over') { sound.play('fanfare'); setTimeout(() => sound.play('applause'), 1600); }
}
