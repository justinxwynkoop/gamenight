// Bits the TV, phone and host pages of Card Golf share: the stylesheet, the cards (after the Play Nine deck), a player's
// eight cards, and the score sheet.
import { h } from '../../common.js';

/** Loads the Card Golf stylesheet (and the fonts) once. */
export function loadStyles() {
  if (document.getElementById('cg-css')) return;
  document.head.append(h('link', { id: 'cg-css', rel: 'stylesheet', href: '/games/cardgolf/cardgolf.css' }));
  const FONTS = 'https://fonts.googleapis.com/css2?family=Unbounded:wght@700;900&family=Outfit:wght@400;600;800&family=Kalam:wght@700&family=Permanent+Marker&display=swap';
  if (!document.querySelector(`link[href="${FONTS}"]`)) document.head.append(h('link', { rel: 'stylesheet', href: FONTS }));
}

const HOLE_IN_ONE = -5;

/** One card. `slot` is { up, value } (as in the view); a null slot is an empty space. */
export function cardEl(slot, { cls = '', onclick = null, w = null, aria = '' } = {}) {
  const style = w ? { '--cg-w': w } : {};
  if (!slot) return h('div', { class: `cg-card empty ${cls}`, style });
  if (!slot.up) return onclick ? h('button', { type: 'button', class: `cg-card down ${cls}`, style, 'aria-label': aria || 'Face-down card', onclick }) : h('div', { class: `cg-card down ${cls}`, style });
  const face = [h('b', {}, String(slot.value))];
  const k = `cg-card up ${String(slot.value).length > 1 ? 'two' : ''} ${cls}`;
  return onclick ? h('button', { type: 'button', class: k, style, 'aria-label': aria || `Card ${slot.value}`, onclick }, face) : h('div', { class: k, style }, face);
}

/**
 * What each column of a player's grid is doing, for the shine: `match` (two of the same number, face up: it cancels), `bonus` (that number
 * is matched in two or more columns, or two columns of Hole-in-One cards: a bonus on top). The engine scores it (games/cardgolf/game.js).
 */
export function columnStates(grid, cols = 4) {
  const states = Array.from({ length: cols }, () => ({ match: false, bonus: false }));
  const byValue = {};
  let holeInOnes = 0;
  for (let c = 0; c < cols; c++) {
    const a = grid[c]; const b = grid[c + cols];
    if (a?.up && b?.up && a.value === b.value) {
      if (a.value === HOLE_IN_ONE) { holeInOnes += 1; states[c].hio = true; } else { states[c].match = true; (byValue[a.value] ??= []).push(c); }
    }
  }
  for (const list of Object.values(byValue)) if (list.length >= 2) for (const c of list) states[c].bonus = true;
  if (holeInOnes >= 2) states.forEach((s) => { if (s.hio) s.bonus = true; });
  return states;
}

let lastShown = new Map();   // per player: slots already shown face up, so a newly turned card animates once

/** A player's eight cards: two rows of four. Options: onSlot(i, slot) makes every card tappable; pick(i, slot) says which ones are marked as choices. */
export function gridEl(p, { onSlot = null, pick = null, animate = true } = {}) {
  const cols = 4;
  const seen = lastShown.get(p.id) ?? [];
  const states = columnStates(p.grid, cols);
  const cells = p.grid.map((slot, i) => {
    const st = states[i % cols];
    const fresh = animate && slot.up && seen[i] === false;
    return cardEl(slot, { cls: `${st.bonus ? 'bonus' : st.match ? 'match' : ''} ${fresh ? 'fresh' : ''} ${pick?.(i, slot) ? 'pick' : ''}`, onclick: onSlot ? () => onSlot(i, slot) : null, aria: `Card ${i + 1}${slot.up ? `: ${slot.value}` : ', face down'}` });
  });
  lastShown.set(p.id, p.grid.map((s) => s.up));
  return h('div', { class: 'cg-grid' }, cells);
}

/**
 * The score sheet, laid out like the Play Nine score card: a column for each player, a row for each hole, a sub total after
 * every hole from the second, and the total at the bottom.
 */
export function scoreCard(g, { small = false } = {}) {
  const players = g.players;
  const played = Math.max(0, ...players.map((p) => p.scores.length));
  const best = played ? Math.min(...players.map((p) => p.total)) : null;
  const sumTo = (p, n) => p.scores.slice(0, n).reduce((a, b) => a + b, 0);
  const rows = [];
  for (let hole = 1; hole <= g.holes; hole++) {
    rows.push(h('tr', {}, h('td', { class: 'hole' }, h('span', { class: 'flag' }, String(hole))), players.map((p) => h('td', { class: p.scores[hole - 1] < 0 ? 'neg' : '' }, hole <= p.scores.length ? String(p.scores[hole - 1]) : ''))));
    if (hole >= 2 && hole < g.holes) rows.push(h('tr', { class: 'sub' }, h('td', { class: 'hole' }, 'SUB TOTAL'), players.map((p) => h('td', {}, hole <= p.scores.length ? String(sumTo(p, hole)) : ''))));
  }
  rows.push(h('tr', { class: 'total' }, h('td', { class: 'hole' }, 'TOTAL'), players.map((p) => h('td', { class: p.total === best && played === g.holes ? 'best' : '' }, p.scores.length ? String(p.total) : ''))));
  return h('div', { class: `cg-paper ${small ? 'sm' : ''}` },
    h('div', { class: 'ttl' }, h('b', {}, 'SCORE CARD'), h('span', {}, `Card Golf · ${g.holes} holes`)),
    h('table', { class: 'cg-sheet' },
      h('thead', {}, h('tr', {}, h('th', { class: 'hole' }, 'HOLE'), players.map((p) => h('th', {}, p.name)))),
      h('tbody', {}, rows)));
}
