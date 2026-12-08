// Bits the TV, phone and host pages of Battleship share: the stylesheet and the sea (a 10 x 10 grid of squares with ships
// and shots on it).
import { h } from '../../common.js';

/** Loads the Battleship stylesheet (and the fonts the TV uses) once. */
export function loadStyles() {
  if (document.getElementById('bs-css')) return;
  document.head.append(h('link', { id: 'bs-css', rel: 'stylesheet', href: '/games/battleship/battleship.css' }));
  const FONTS = 'https://fonts.googleapis.com/css2?family=Unbounded:wght@700;900&family=Outfit:wght@400;600;800&display=swap';
  if (!document.querySelector(`link[href="${FONTS}"]`)) document.head.append(h('link', { rel: 'stylesheet', href: FONTS }));
}

export const playerAt = (g, seat) => g.players.find((p) => p.seat === seat) ?? null;
const LETTERS = 'ABCDEFGHIJ';
/** "B7": how a square is called out (the column letter, then the row number). */
export const squareName = (r, c) => `${LETTERS[c] ?? '?'}${r + 1}`;

/** The squares a ship covers, from where it starts and which way it points (the engine's own rule: games/battleship/game.js). */
export function cellsOf(g, ship) {
  const size = ship.size ?? g.ships.find((s) => s.name === ship.name)?.size ?? 0;
  return Array.from({ length: size }, (_, i) => (ship.dir === 'v' ? [ship.r + i, ship.c] : [ship.r, ship.c + i]));
}

/** Whether `ship` fits on the grid and clear of `others` (used while a player lays out their fleet). */
export function fits(g, ship, others) {
  const taken = new Set(others.flatMap((o) => cellsOf(g, o).map(([r, c]) => `${r},${c}`)));
  return cellsOf(g, ship).every(([r, c]) => r >= 0 && r < g.size && c >= 0 && c < g.size && !taken.has(`${r},${c}`));
}

/** How long a shot takes to land on the TV (the marker pops in this far into its animation: where the sound belongs). */
export const SHOT_MS = 650;

let lastAnimated = 0;   // the shot number whose splash has already been shown on this page, so a redraw does not play it again

/**
 * One player's sea. Options:
 *   width     CSS width of the grid (the TV gives it in vmin)
 *   ships     [{ name, size, r, c, dir, sunk? }]: ships to draw (a player's own fleet, ships that are sunk, or the survivors at the end)
 *   grid      10 x 10 of null | 'miss' | 'hit': the shots fired at this sea
 *   last      the shot fired last ({ seat: the shooter, r, c, result, n }); its marker pops in once
 *   seat      whose sea this is (the pop only plays on the sea that was shot at)
 *   cross     { r, c }: the crosshair (the square the shooter has picked)
 *   ghost     { ship, ok }: a ship being placed (the phone)
 *   onCell    (r, c) => void: makes every square tappable
 *   labels    show the column letters and row numbers
 *   dim       draw the sea dimmed (it is not the one being shot at)
 */
export function seaEl(g, { width = '100%', ships = [], grid = null, last = null, seat = null, cross = null, ghost = null, onCell = null, labels = true, dim = false, animate = true } = {}) {
  const n = g.size;
  const fresh = animate && last && seat !== null && last.n > lastAnimated && last.seat === 1 - seat;
  const marks = [];
  if (grid) {
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const v = grid[r][c];
        if (!v) continue;
        const isNew = fresh && last.r === r && last.c === c;
        marks.push(h('div', { class: `bs-mark ${v} ${isNew ? 'fresh' : ''}`, style: { '--r': String(r), '--c': String(c) } }, h('i')));
      }
    }
  }
  if (fresh) lastAnimated = last.n;
  const hulls = ships.map((s) => {
    const len = s.size ?? g.ships.find((x) => x.name === s.name)?.size ?? 1;
    return h('div', { class: `bs-ship ${s.dir === 'v' ? 'v' : 'h'} ${s.sunk ? 'sunk' : ''} ${s.alive ? 'alive' : ''}`, title: s.name, style: { '--r': String(s.r), '--c': String(s.c), '--len': String(len) } },
      h('span', { class: 'bs-deck' }));
  });
  const ghostEl = ghost ? h('div', { class: `bs-ship ghost ${ghost.ship.dir === 'v' ? 'v' : 'h'} ${ghost.ok ? 'ok' : 'bad'}`, style: { '--r': String(ghost.ship.r), '--c': String(ghost.ship.c), '--len': String(ghost.ship.size ?? g.ships.find((x) => x.name === ghost.ship.name)?.size ?? 1) } }, h('span', { class: 'bs-deck' })) : null;
  const crossEl = cross ? h('div', { class: 'bs-cross', style: { '--r': String(cross.r), '--c': String(cross.c) } }, h('i'), h('b')) : null;
  const taps = onCell ? h('div', { class: 'bs-taps' }, Array.from({ length: n * n }, (_, i) => {
    const r = Math.floor(i / n); const c = i % n;
    return h('button', { type: 'button', 'aria-label': squareName(r, c), onclick: () => onCell(r, c) });
  })) : null;
  const sea = h('div', { class: 'bs-sea' }, h('div', { class: 'bs-water' }), hulls, ghostEl, marks, crossEl, taps);
  const top = labels ? h('div', { class: 'bs-top' }, Array.from({ length: n }, (_, c) => h('span', {}, LETTERS[c]))) : null;
  const side = labels ? h('div', { class: 'bs-side' }, Array.from({ length: n }, (_, r) => h('span', {}, String(r + 1)))) : null;
  return h('div', { class: `bs-wrap ${labels ? 'labelled' : ''} ${dim ? 'dim' : ''}`, style: { '--bs-w': width, '--n': String(n) }, role: 'img', 'aria-label': 'A Battleship sea' },
    labels ? h('i') : null, top, side, sea);
}

/** A ship drawn small, for the "still afloat" lists: one block for every square. */
export function pips(ship, { sunk = false } = {}) {
  return h('span', { class: `bs-pips ${sunk ? 'sunk' : ''}`, title: `${ship.name} (${ship.size})` }, Array.from({ length: ship.size }, () => h('i')));
}
