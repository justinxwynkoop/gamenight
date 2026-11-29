// Bits the TV, phone and host pages of Connect Four share: the stylesheet and the board.
import { h } from '../../common.js';

/** Loads the Connect Four stylesheet (and the fonts the TV uses) once. */
export function loadStyles() {
  if (document.getElementById('c4-css')) return;
  document.head.append(h('link', { id: 'c4-css', rel: 'stylesheet', href: '/games/connectfour/connectfour.css' }));
  const FONTS = 'https://fonts.googleapis.com/css2?family=Unbounded:wght@700;900&family=Outfit:wght@400;600;800&display=swap';
  if (!document.querySelector(`link[href="${FONTS}"]`)) document.head.append(h('link', { rel: 'stylesheet', href: FONTS }));
}

export const DISC_NAMES = { red: 'Red', yellow: 'Yellow' };
export const playerAt = (g, seat) => g.players.find((p) => p.seat === seat) ?? null;

/** The row a disc dropped into `col` would land on, or -1 when the column is full (the engine's own rule: games/connectfour/game.js). */
export function landingRow(g, col) {
  for (let r = g.rows - 1; r >= 0; r--) if (g.board[r][col] === null) return r;
  return -1;
}

/** How long the disc takes to fall to row `row` (0 is the top): further down takes longer, but not in proportion (it speeds up). */
export const fallMs = (row) => Math.round(560 + 140 * Math.sqrt(row + 1));
/** The disc is on the bottom of its column this far into the fall: where the landing sound belongs. */
export const IMPACT = 0.8;

let lastAnimated = 0;   // the move number whose fall has already been shown on this page, so a redraw does not drop it again

/**
 * The board: the discs sit behind a blue frame with round holes. Options:
 *   width      CSS width of the board (the TV gives it in vmin)
 *   hover      { col, seat }: the disc about to be dropped, hovering over its column (the TV)
 *   landing    { col, seat }: the same disc at the square where it would land (the phone)
 *   onColumn   (col) => void: makes every column tappable (the phone)
 *   selected   the column that is picked, lit
 *   animate    let the newest disc fall (once)
 */
export function boardEl(g, { width = '100%', hover = null, landing = null, onColumn = null, selected = null, animate = true } = {}) {
  const discs = [];
  const winSet = new Set((g.line ?? []).map(([r, c]) => `${r},${c}`));
  const fresh = animate && g.last && g.last.n === g.moves && g.last.n > lastAnimated;
  if (fresh) lastAnimated = g.last.n;
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const seat = g.board[r][c];
      if (seat === null) continue;
      const isNew = fresh && g.last.row === r && g.last.col === c;
      discs.push(h('div', { class: `c4-disc ${seat === 0 ? 'red' : 'yellow'} ${isNew ? 'fresh' : ''} ${winSet.has(`${r},${c}`) ? 'win' : ''}`, style: isNew ? { '--r': String(r), '--c': String(c), '--fall': `${fallMs(r)}ms` } : { '--r': String(r), '--c': String(c) } }));
    }
  }
  const lit = selected != null && selected >= 0 ? h('div', { class: 'c4-col-lit', style: { '--c': String(selected) } }) : null;
  const ghosts = [];
  if (hover && hover.col != null) ghosts.push(h('div', { class: `c4-ghost hover ${hover.seat === 0 ? 'red' : 'yellow'}`, style: { '--r': '0', '--c': String(hover.col) } }));
  if (landing && landing.col != null) {
    const r = landingRow(g, landing.col);
    if (r >= 0) ghosts.push(h('div', { class: `c4-ghost landing ${landing.seat === 0 ? 'red' : 'yellow'}`, style: { '--r': String(r), '--c': String(landing.col) } }));
  }
  const cols = onColumn ? h('div', { class: 'c4-cols' }, Array.from({ length: g.cols }, (_, c) => h('button', {
    type: 'button', 'aria-label': `Column ${c + 1}${landingRow(g, c) < 0 ? ', full' : ''}`, disabled: landingRow(g, c) < 0, onclick: () => onColumn(c),
  }))) : null;
  return h('div', { class: 'c4-wrap', style: { '--c4-w': width, '--c4-cols': String(g.cols), '--c4-rows': String(g.rows) } },
    h('div', { class: `c4-board ${g.phase === 'over' ? 'over' : ''}`, role: 'img', 'aria-label': 'The Connect Four board' },
      h('div', { class: 'c4-discs' }, discs), ghosts, h('div', { class: 'c4-mask' }), lit, cols));
}
