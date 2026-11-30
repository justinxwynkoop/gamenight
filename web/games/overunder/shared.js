// Bits the TV, phone and host pages of Over Under share: the stylesheet, the logo, number formatting and the clock.
import { h } from '../../common.js';

/** Loads the Over Under stylesheet (and the fonts) once. */
export function loadStyles() {
  if (document.getElementById('ou-css')) return;
  document.head.append(h('link', { id: 'ou-css', rel: 'stylesheet', href: '/games/overunder/overunder.css' }));
  const FONTS = 'https://fonts.googleapis.com/css2?family=Unbounded:wght@700;900&family=Outfit:wght@400;600;800&display=swap';
  if (!document.querySelector(`link[href="${FONTS}"]`)) document.head.append(h('link', { rel: 'stylesheet', href: FONTS }));
}

export const ART = (name) => `/games/overunder/art/${name}.png`;
export const art = (name, cls = '') => h('img', { class: `ou-art ${cls}`, src: ART(name), alt: '', draggable: false });

/** The logo: OVER with an arrow up, UNDER with an arrow down. */
export const logo = (cls = '') => h('div', { class: `ou-logo ${cls}` }, h('span', { class: 'over' }, 'Over'), h('i', {}, '▲▼'), h('span', { class: 'under' }, 'Under'));

/** Shows a number the way people say it: 1,083 or 1.5 or 3 billion (the same as the game's say()). */
export function say(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return String(n ?? '');
  const abs = Math.abs(v);
  for (const [size, word] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']]) {
    if (abs >= size) { const x = v / size; return `${Number.isInteger(x) ? x : Number(x.toFixed(x < 10 ? 1 : 0))} ${word}`; }
  }
  return Number.isInteger(v) ? v.toLocaleString('en-US') : String(Number(v.toFixed(2)));
}

/** A shrinking bar for the clock, running on its own between views. */
export function clockBar(timer, cls = '') {
  if (!timer) return null;
  const fill = h('i', {});
  const label = h('b', {}, String(Math.ceil(timer.leftMs / 1000)));
  const el = h('div', { class: `ou-clock ${cls}` }, h('span', {}, fill), label);
  const end = performance.now() + timer.leftMs;
  const frac = timer.leftMs / Math.max(1, timer.totalMs);
  fill.style.transform = `scaleX(${frac})`;
  requestAnimationFrame(() => { fill.style.transition = `transform ${timer.leftMs}ms linear`; fill.style.transform = 'scaleX(0)'; });
  const step = () => {
    if (!el.isConnected) return;
    const s = Math.max(0, Math.ceil((end - performance.now()) / 1000));
    if (label.textContent !== String(s)) label.textContent = String(s);
    el.classList.toggle('low', s <= 5);
    if (s > 0) setTimeout(step, 200);
  };
  setTimeout(step, 200);
  return el;
}

/** Players ranked by score (ties share a place). */
export function ranked(players) {
  const list = [...players].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  let place = 0; let last = null;
  return list.map((p, i) => { if (p.score !== last) { place = i + 1; last = p.score; } return { ...p, place }; });
}

export const ordinal = (n) => { const t = n % 100; if (t >= 11 && t <= 13) return `${n}th`; return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`; };
