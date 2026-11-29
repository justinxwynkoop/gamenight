// Bits the TV, phone and host pages of Last Card share: the stylesheet, the cards and the player chips.
import { h } from '../../common.js';

/** Loads the Last Card stylesheet (and the fonts the TV uses) once. */
export function loadStyles() {
  if (document.getElementById('lc-css')) return;
  document.head.append(h('link', { id: 'lc-css', rel: 'stylesheet', href: '/games/lastcard/lastcard.css' }));
  const FONTS = 'https://fonts.googleapis.com/css2?family=Unbounded:wght@700;900&family=Outfit:wght@400;600;800&display=swap';
  if (!document.querySelector(`link[href="${FONTS}"]`)) document.head.append(h('link', { rel: 'stylesheet', href: FONTS }));
}

export const COLOR_NAMES = { red: 'Red', yellow: 'Yellow', green: 'Green', blue: 'Blue' };
const SYMBOL = { skip: '⊘', reverse: '⇄', draw2: '+2', wild: '★', wild4: '+4' };
export const symbolOf = (card) => SYMBOL[card.kind] ?? card.kind;

/**
 * A card face. `opts.cls` adds classes; `opts.onclick` makes it tappable. `opts.as` is the colour a played Wild was given: the
 * card is then drawn in that colour (still showing its star or +4), so everyone can see what was chosen.
 */
export function cardEl(card, { cls = '', onclick = null, w = null, as = null } = {}) {
  const s = symbolOf(card);
  const shown = card.color === 'wild' && COLOR_NAMES[as] ? as : card.color;
  return h('div', { class: `lc-card ${shown} ${shown !== card.color ? 'chosen' : ''} ${cls}`, style: w ? { '--lc-w': w } : {}, role: onclick ? 'button' : 'img', tabindex: onclick ? '0' : null, 'aria-label': `${card.color === 'wild' ? 'Wild' : COLOR_NAMES[card.color]} ${card.kind === 'wild' ? '' : card.kind === 'wild4' ? 'draw four' : card.kind}`.trim(), onclick: onclick ?? undefined },
    h('div', { class: 'lc-face' }, h('i', { class: 'tl' }, s), h('b', {}, s), h('i', { class: 'br' }, s)));
}
/** The back of a card (the draw pile). */
export const backEl = (w = null) => h('div', { class: 'lc-card back', style: w ? { '--lc-w': w } : {} }, h('div', { class: 'lc-face' }, h('b', {}, 'LAST')));

export const COLOR_HEX = { red: '#e53935', yellow: '#fdd835', green: '#43a047', blue: '#1e88e5' };

/** A player chip: colour dot, name, cards left. */
export function chip(g, p, extra = '') {
  const turn = g.phase === 'playing' && g.turn === p.seat;
  const won = g.phase === 'over' && g.winner === p.id;
  return h('div', { class: `lc-pl ${turn ? 'on' : ''} ${won ? 'won' : ''} ${p.cards === 1 ? 'one' : ''} ${p.connected ? '' : 'off'} ${extra}`, style: { '--pc': p.color } },
    h('span', { class: 'dot' }), h('span', { class: 'nm' }, p.name, g.phase === 'lobby' ? null : h('small', {}, won ? 'Winner!' : p.cards === 1 ? (p.called ? 'Last card!' : 'One left') : !p.connected ? 'Away' : turn ? 'Your move' : p.wins ? `${p.wins} ${p.wins === 1 ? 'win' : 'wins'}` : '')),
    g.phase === 'lobby' ? null : h('span', { class: 'n' }, String(p.cards)));
}
