// Bits the TV, phone and host pages of Reversi share: the stylesheet and the board.
import { h } from '../../common.js';

/** Loads the Reversi stylesheet (and the fonts the TV uses) once. */
export function loadStyles() {
  if (document.getElementById('rv-css')) return;
  document.head.append(h('link', { id: 'rv-css', rel: 'stylesheet', href: '/games/reversi/reversi.css' }));
  const FONTS = 'https://fonts.googleapis.com/css2?family=Unbounded:wght@700;900&family=Outfit:wght@400;600;800&display=swap';
  if (!document.querySelector(`link[href="${FONTS}"]`)) document.head.append(h('link', { rel: 'stylesheet', href: FONTS }));
}

export const DISC_NAMES = { black: 'Black', white: 'White' };
export const playerAt = (g, seat) => g.players.find((p) => p.seat === seat) ?? null;
const isLegal = (g, r, c) => g.legal.some(([lr, lc]) => lr === r && lc === c);

let lastAnimated = 0;   // the move number whose placing and flips have already been shown on this page

/**
 * The board. Options:
 *   width     CSS width of the board (the TV gives it in vmin)
 *   onCell    (row, col) => void: makes the legal squares tappable (the phone, on your move)
 *   picked    { row, col, flips }: the square picked, with the discs it would flip (the phone and the TV)
 *   showLegal show a dot on every square the player to move can play
 *   mySeat    the seat of the player whose phone this is (their legal squares are drawn stronger)
 *   animate   let the newest disc pop in and the discs it flipped turn over (once)
 */
export function boardEl(g, { width = '100%', onCell = null, picked = null, showLegal = true, mine = false, animate = true } = {}) {
  const fresh = animate && g.last && g.last.n === g.moves && g.last.n > lastAnimated;
  if (fresh) lastAnimated = g.last.n;
  const flipOrder = new Map();
  if (g.last) g.last.flips.forEach(([r, c], i) => flipOrder.set(`${r},${c}`, i));
  const willFlip = new Set((picked?.flips ?? []).map(([r, c]) => `${r},${c}`));
  const cells = [];
  for (let r = 0; r < g.size; r++) {
    for (let c = 0; c < g.size; c++) {
      const seat = g.board[r][c];
      const legal = g.phase === 'playing' && showLegal && isLegal(g, r, c);
      const isPicked = picked && picked.row === r && picked.col === c;
      const key = `${r},${c}`;
      const kids = [];
      if (seat !== null) {
        const isNew = g.last && g.last.row === r && g.last.col === c;
        const flipped = flipOrder.has(key);
        // A flipped disc is drawn in its new colour and turns from its old one: the flip animation ends where the disc is.
        kids.push(h('div', { class: `rv-disc ${seat === 0 ? 'black' : 'white'} ${fresh && isNew ? 'fresh' : ''} ${fresh && flipped ? `flipped from-${seat === 0 ? 'white' : 'black'}` : ''} ${isNew && g.phase !== 'lobby' ? 'last' : ''}`, style: flipped ? { '--d': String(flipOrder.get(key)) } : {} }));
      }
      if (isPicked && g.turn != null) kids.push(h('div', { class: `ghost ${g.turn === 0 ? 'black' : 'white'}` }));
      const cls = `rv-cell ${legal ? 'legal' : ''} ${legal && mine ? 'mine' : ''} ${isPicked ? 'picked' : ''} ${willFlip.has(key) ? 'willflip' : ''}`;
      cells.push(onCell && legal
        ? h('button', { type: 'button', class: cls, 'aria-label': `Row ${r + 1}, column ${c + 1}`, onclick: () => onCell(r, c) }, ...kids)
        : h('div', { class: cls }, ...kids));
    }
  }
  return h('div', { class: 'rv-wrap', style: { '--rv-w': width, '--rv-n': String(g.size) } },
    h('div', { class: `rv-board ${g.phase === 'over' ? 'over' : ''}`, role: 'img', 'aria-label': 'The Reversi board' }, cells));
}
