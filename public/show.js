// The show layer on the browser TV: the big moments every game calls out (the Apple TV app draws the same,
// tv-app/FamilyGameNight/GameNight/Display/ShowStage.swift). The rules decide what is a moment (games/show.js) and put
// the last few in the view as game.show = { seq, moments: [{ id, text, sub, tone, color, at, hold, sounds }] }. Each new one
// is played here once: its sounds at their own times, and its headline slammed across the middle of the screen, one at a
// time. A TV that opens in the middle of a game never replays the moments it missed.
import { h } from './common.js';

let lastSeq = null;
let lastGame = null;
const queue = [];
let showing = false;
const timers = new Set();
let styled = false;

const TONES = {
  gold: ['#ffd23f', '#ff9f1a'], hot: ['#ff5a1f', '#ff2d55'], good: ['#2ee66b', '#0fb5a3'], bad: ['#ff4d4d', '#b4232a'],
  cool: ['#38d6ff', '#4f6bff'], fun: ['#c084fc', '#ff4fd8'], dark: ['#a3a3b8', '#3b3b55'],
};

function styles() {
  if (styled || typeof document === 'undefined') return;
  styled = true;
  document.head.append(h('style', {}, `
.show-layer { position: fixed; inset: 0; pointer-events: none; z-index: 900; display: grid; place-items: center; overflow: hidden; }
.show-callout { --a: #ffd23f; --b: #ff9f1a; position: relative; width: 100%; display: grid; place-items: center; padding: 2.2vh 4vw 2.6vh;
  background: linear-gradient(90deg, transparent, rgba(8, 6, 20, .86) 14%, rgba(8, 6, 20, .9) 50%, rgba(8, 6, 20, .86) 86%, transparent);
  animation: sc-in .42s cubic-bezier(.2, 1.5, .4, 1) both; }
.show-callout::before, .show-callout::after { content: ''; position: absolute; left: 8%; right: 8%; height: .7vh; border-radius: 1vh;
  background: linear-gradient(90deg, transparent, var(--a), var(--b), transparent); }
.show-callout::before { top: 0; } .show-callout::after { bottom: 0; }
.show-callout .sc-text { font-family: 'Unbounded', 'Outfit', 'Arial Black', system-ui, sans-serif; font-weight: 900; font-size: clamp(40px, 8.4vh, 120px);
  line-height: 1.04; letter-spacing: .01em; text-transform: uppercase; text-align: center; color: #fff; max-width: 92vw;
  background: linear-gradient(180deg, #fff 30%, var(--a) 62%, var(--b)); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent;
  filter: drop-shadow(0 .5vh 0 rgba(0,0,0,.55)) drop-shadow(0 0 2.4vh color-mix(in srgb, var(--a) 60%, transparent)); }
.show-callout .sc-sub { margin-top: 1vh; font-family: 'Outfit', system-ui, sans-serif; font-weight: 800; font-size: clamp(20px, 3.3vh, 44px);
  color: #fff; text-align: center; max-width: 88vw; text-shadow: 0 .3vh 0 rgba(0,0,0,.6); }
.show-callout .sc-sub b { color: var(--who, var(--a)); }
.show-callout .sc-shine { position: absolute; inset: 0; overflow: hidden; }
.show-callout .sc-shine::before { content: ''; position: absolute; top: 0; bottom: 0; width: 22%; left: -30%;
  background: linear-gradient(100deg, transparent, rgba(255,255,255,.22), transparent); animation: sc-shine 1.1s .25s ease-out both; }
.show-callout.out { animation: sc-out .3s ease-in both; }
.show-callout.big .sc-text { font-size: clamp(56px, 12vh, 170px); }
@keyframes sc-in { 0% { opacity: 0; transform: scale(1.9) rotate(-2deg); } 60% { opacity: 1; } 100% { opacity: 1; transform: none; } }
@keyframes sc-out { to { opacity: 0; transform: scale(.85) translateY(-2vh); } }
@keyframes sc-shine { to { left: 110%; } }
@media (prefers-reduced-motion: reduce) { .show-callout, .show-callout.out { animation: none; } .show-callout .sc-shine::before { animation: none; display: none; } }
`));
}

function later(fn, ms) {
  const t = setTimeout(() => { timers.delete(t); fn(); }, Math.max(0, ms));
  timers.add(t);
}

/** Everything still waiting is dropped: a new game, the menu, or back to the lobby. */
export function clearShow() {
  for (const t of timers) clearTimeout(t);
  timers.clear();
  queue.length = 0;
  showing = false;
  document.querySelector('.show-layer')?.remove();
}

function next() {
  if (showing || !queue.length) return;
  const m = queue.shift();
  showing = true;
  styles();
  const [a, b] = TONES[m.tone] ?? TONES.gold;
  const layer = document.querySelector('.show-layer') ?? document.body.appendChild(h('div', { class: 'show-layer' }));
  const card = h('div', { class: `show-callout ${m.big ? 'big' : ''}`, style: { '--a': a, '--b': b, ...(m.color ? { '--who': m.color } : {}) } },
    h('div', { class: 'sc-shine' }),
    h('div', { class: 'sc-text' }, m.text),
    m.sub ? h('div', { class: 'sc-sub' }, ...subParts(m.sub)) : null);
  layer.replaceChildren(card);
  const hold = Math.min(4000, Math.max(900, m.hold ?? 1700));
  later(() => card.classList.add('out'), hold);
  later(() => { card.remove(); showing = false; next(); }, hold + 300);
}

/** "**Mia** was the only one" puts the name in bold, in the player's colour. */
function subParts(text) {
  return String(text).split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((part) => (part.startsWith('**') ? h('b', {}, part.slice(2, -2)) : part));
}

function play(m, sound) {
  for (const s of m.sounds ?? []) {
    const [name, at] = typeof s === 'string' ? [s, 0] : [s.n, s.at ?? 0];
    later(() => sound.play(name), at);
  }
  if (m.text) later(() => { queue.push(m); next(); }, m.textAt ?? 0);
}

/** Called on every new view, before the game draws: plays the moments that are new since the last view. */
export function showMoments(prev, v, sound, { quiet = false } = {}) {
  const id = v.game?.game ?? null;
  const s = v.game?.show;
  if (id !== lastGame) { lastGame = id; lastSeq = null; clearShow(); }
  if (quiet && (queue.length || showing || timers.size)) clearShow();
  if (!s || !Array.isArray(s.moments)) return;
  // The first view after opening the TV page (or switching games), and the lobby, only note where things are.
  if (lastSeq === null || !prev || quiet) { lastSeq = s.seq; return; }
  if (s.seq < lastSeq) lastSeq = 0;   // the game was restarted
  for (const m of s.moments) {
    if (m.id <= lastSeq) continue;
    later(() => play(m, sound), m.at ?? 0);
  }
  lastSeq = s.seq;
}
