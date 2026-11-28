// Bits the TV, phone and host pages of Card Golf share: the stylesheet, the cards and the score card.
import { h } from '../../common.js';

/** Loads the Card Golf stylesheet (and the fonts the TV uses) once. */
export function loadStyles() {
  if (document.getElementById('cg-css')) return;
  document.head.append(h('link', { id: 'cg-css', rel: 'stylesheet', href: '/games/cardgolf/cardgolf.css' }));
  const FONTS = 'https://fonts.googleapis.com/css2?family=Unbounded:wght@700;900&family=Outfit:wght@400;600;800&display=swap';
  if (!document.querySelector(`link[href="${FONTS}"]`)) document.head.append(h('link', { rel: 'stylesheet', href: FONTS }));
}

/** The colour class for a card value: low and negative cards are cool, high ones are hot. */
const tone = (v) => (v <= 0 ? 'v-low' : v <= 4 ? 'v-a' : v <= 8 ? 'v-b' : 'v-c');

let lastShown = new Map();   // per player: slots already shown face up, so a newly turned card animates once

/** One card. `slot` is { up, value } (as in the view); a null slot is an empty space. */
export function cardEl(slot, { cls = '', onclick = null, w = null, aria = '' } = {}) {
  const style = w ? { '--cg-w': w } : {};
  if (!slot) return h('div', { class: `cg-card empty ${cls}`, style });
  if (!slot.up) return onclick ? h('button', { type: 'button', class: `cg-card down ${cls}`, style, 'aria-label': aria || 'Face-down card', onclick }) : h('div', { class: `cg-card down ${cls}`, style });
  const face = [h('b', {}, String(slot.value))];
  return onclick ? h('button', { type: 'button', class: `cg-card up ${tone(slot.value)} ${cls}`, style, 'aria-label': aria || `Card ${slot.value}`, onclick }, face) : h('div', { class: `cg-card up ${tone(slot.value)} ${cls}`, style }, face);
}

/** A player's six cards. Options: onSlot(i, slot) makes every card tappable; pick(i, slot) says which ones are marked as choices. */
export function gridEl(p, { onSlot = null, pick = null, animate = true } = {}) {
  const seen = lastShown.get(p.id) ?? [];
  const cells = p.grid.map((slot, i) => {
    const col = i % 3;
    const mate = p.grid[(i + 3) % 6];
    const match = slot.up && mate.up && slot.value === mate.value && p.grid[col].up && p.grid[col + 3].up;
    const fresh = animate && slot.up && seen[i] === false;
    return cardEl(slot, { cls: `${match ? 'match' : ''} ${fresh ? 'fresh' : ''} ${pick?.(i, slot) ? 'pick' : ''}`, onclick: onSlot ? () => onSlot(i, slot) : null, aria: `Card ${i + 1}${slot.up ? `: ${slot.value}` : ', face down'}` });
  });
  lastShown.set(p.id, p.grid.map((s) => s.up));
  return h('div', { class: 'cg-grid' }, cells);
}

/** The score card: one row per player, one column per hole played, and the total. */
export function scoreCard(g, { small = false } = {}) {
  const holes = Math.max(...g.players.map((p) => p.scores.length), 0);
  const best = Math.min(...g.players.map((p) => p.total));
  return h('table', { class: `cg-score ${small ? 'sm' : ''}` },
    h('thead', {}, h('tr', {}, h('th', {}, ''), Array.from({ length: holes }, (_, i) => h('th', {}, String(i + 1))), h('th', {}, 'Total'))),
    h('tbody', {}, g.players.map((p) => h('tr', { class: p.total === best ? 'best' : '' },
      h('td', { class: 'nm' }, p.name), p.scores.map((s) => h('td', {}, String(s))), h('td', { class: 'tot' }, String(p.total))))));
}
