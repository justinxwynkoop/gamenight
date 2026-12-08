// Bits the TV, phone and host pages of Clue share: the stylesheet, and the cards. A card is drawn from its icon and colour
// (games/clue/cards.js); the Apple TV draws the same (tv-app/.../Clue/ClueScreens.swift), so keep the two in step.
import { h } from '../../common.js';

/** Loads the Clue stylesheet (and the fonts the TV uses) once. */
export function loadStyles() {
  if (document.getElementById('cl-css')) return;
  document.head.append(h('link', { id: 'cl-css', rel: 'stylesheet', href: '/games/clue/clue.css' }));
  const FONTS = 'https://fonts.googleapis.com/css2?family=Unbounded:wght@700;900&family=Outfit:wght@400;600;800&display=swap';
  if (!document.querySelector(`link[href="${FONTS}"]`)) document.head.append(h('link', { rel: 'stylesheet', href: FONTS }));
}

export const playerAt = (g, seat) => g.players.find((p) => p.seat === seat) ?? null;
export const KIND_LABEL = { suspect: 'Who', weapon: 'With what', room: 'Where' };
export const KIND_PLURAL = { suspect: 'Suspects', weapon: 'Weapons', room: 'Rooms' };
export const cardOf = (g, id) => g.cards[id];

/**
 * One card. opts: state (space-separated: 'back' face down, 'sel', 'out' ruled out, 'maybe', 'mine', 'ring'), onclick (makes it a
 * button), tag (a small label above), ring (colour of a ring).
 */
export function cardEl(card, opts = {}) {
  const { state = '', onclick, tag, ring } = opts;
  const back = state.split(' ').includes('back');
  const kids = back
    ? [h('div', { class: 'cl-icon' }, '?'), h('div', { class: 'cl-name' }, opts.label ?? '')]
    : [h('div', { class: 'cl-icon' }, card.icon), h('div', { class: 'cl-name' }, card.name)];
  if (tag) kids.unshift(h('div', { class: 'cl-tag' }, tag));
  const attrs = { class: `cl-card ${state}`, style: { '--card': back ? '#5a6a6a' : card.color, ...(ring ? { '--ring': ring } : {}) } };
  if (onclick) return h('button', { type: 'button', ...attrs, onclick }, kids);
  return h('div', attrs, kids);
}

/** "Ann suggested Chef Basil with the Fire Poker in the Kitchen". */
export const triple = (g, cards) => cards.map((id) => g.cards[id].name);

/** What happened to a suggestion, in a few words: who could not show, and who did. */
export function outcome(g, e) {
  const name = (s) => playerAt(g, s)?.name ?? 'Someone';
  if (e.kind === 'accuse') return e.correct ? 'solved it!' : 'was wrong, and is out';
  if (e.waiting != null) return `waiting for ${name(e.waiting)}`;
  const passed = e.passed?.length ? `${e.passed.map(name).join(', ')} could not show. ` : '';
  return e.shownBy == null ? `${passed}Nobody could show a card` : `${passed}${name(e.shownBy)} showed a card`;
}
