// Bits the TV, phone and host pages of No-Brainer share: the stylesheet, the brain (a player's meter, which drains as
// they miss), the level badge, and the answer letters and colours.
import { h } from '../../common.js';

/** Loads the No-Brainer stylesheet (and the fonts) once. */
export function loadStyles() {
  if (document.getElementById('nb-css')) return;
  document.head.append(h('link', { id: 'nb-css', rel: 'stylesheet', href: '/games/nobrainer/nobrainer.css' }));
  const FONTS = 'https://fonts.googleapis.com/css2?family=Unbounded:wght@700;900&family=Outfit:wght@400;600;800;900&display=swap';
  if (!document.querySelector(`link[href="${FONTS}"]`)) document.head.append(h('link', { rel: 'stylesheet', href: FONTS }));
}

export const LETTERS = ['A', 'B', 'C', 'D'];
/** The four answer colours: pink, cyan, sunshine and orange. */
export const CHOICE_COLORS = ['#ff4fa3', '#22d3ee', '#facc15', '#fb923c'];
export const BRAIN_PINK = '#ff7ac0';
/** The fireworks for a winner. */
export const FIREWORKS = ['#ff4fa3', '#ff7ac0', '#22d3ee', '#facc15', '#ffffff', '#b6ff3b'];

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  for (const k of kids.flat()) if (k) el.append(k);
  return el;
};

/** The outline of the brain (two lobes, mirrored down the middle) and its folds, in a 64 x 56 box. */
const OUTLINE = 'M32 9C29 7 26 6 20 6C14 6 10 10 10 15C5 16 2 20 2 25C2 29 4 32 7 34C6 40 10 46 17 46C19 50 23 52 27 51C29 51 31 50 32 49'
  + 'C33 50 35 51 37 51C41 52 45 50 47 46C54 46 58 40 57 34C60 32 62 29 62 25C62 20 59 16 54 15C54 10 50 6 44 6C38 6 35 7 32 9Z';
const FOLDS = ['M32 11C30 21 34 30 32 47', 'M12 22C17 20 20 24 24 21', 'M10 32C15 30 18 35 24 31', 'M18 40C22 37 25 41 28 38', 'M20 13C22 17 26 16 27 20',
  'M52 22C47 20 44 24 40 21', 'M54 32C49 30 46 35 40 31', 'M46 40C42 37 39 41 36 38', 'M44 13C42 17 38 16 37 20'];
let clipN = 0;

/**
 * A brain, filled from the bottom up to `fill` (0 to 1): a full head of brain cells is all pink, a drained one is grey.
 * `size` is the width in CSS units (any length).
 */
export function brain(fill = 1, { size = '48px', color = BRAIN_PINK, cls = '' } = {}) {
  const id = `nbclip${++clipN}`;
  const f = Math.max(0, Math.min(1, fill));
  const top = 4 + (1 - f) * 48;
  return svg('svg', { viewBox: '0 0 64 56', class: `nb-brain ${cls}`, style: `width:${size}`, 'aria-hidden': 'true' },
    svg('defs', {}, svg('clipPath', { id }, svg('rect', { x: 0, y: top, width: 64, height: 56 - top }))),
    svg('path', { d: OUTLINE, fill: '#4b3f63' }),
    svg('path', { d: OUTLINE, fill: color, 'clip-path': `url(#${id})` }),
    svg('g', { fill: 'none', stroke: '#2a0f2f', 'stroke-width': 2.6, 'stroke-linecap': 'round', opacity: 0.55 }, FOLDS.map((d) => svg('path', { d }))),
    svg('path', { d: OUTLINE, fill: 'none', stroke: '#2a0f2f', 'stroke-width': 3, 'stroke-linejoin': 'round' }),
    // A shine on the top left lobe.
    svg('path', { d: 'M14 14C17 10 22 9 25 10', fill: 'none', stroke: '#fff', 'stroke-width': 2.4, 'stroke-linecap': 'round', opacity: f > 0.75 ? 0.7 : 0 }));
}

/** "Gimme · miss it: -3" */
export function levelBadge(q, { big = false } = {}) {
  return h('span', { class: `nb-level lv${q.level} ${big ? 'big' : ''}` }, h('b', {}, q.levelName), h('span', {}, `miss it: −${q.cost}`));
}

/** A player's name with their brain and how many brain cells they have left. */
export function brainLine(p, max, { lost = 0, size = '40px' } = {}) {
  return h('div', { class: `nb-bl ${p.connected === false ? 'off' : ''}`, style: { '--pc': p.color } },
    brain(p.brains / max, { size }),
    h('div', { class: 'nm' }, h('i'), h('span', {}, p.name)),
    h('div', { class: 'ct' }, h('b', {}, String(p.brains)), lost ? h('em', {}, `−${lost}`) : null));
}

export const playerById = (g, id) => g.players.find((p) => p.id === id) ?? null;
export const winnerNames = (g) => g.winners.map((id) => playerById(g, id)?.name).filter(Boolean);
