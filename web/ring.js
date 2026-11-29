// The ring round a table that shows which way play goes: a dashed circle with arrowheads, turning slowly, flipped over (with a short
// flip) when the direction reverses. One element is kept for each table and handed back on every redraw: a ring built afresh with
// each update would restart its turn every time the game changed, and the turn and the flip are CSS animations that must not restart.
import { h } from './common.js';

const SVG = 'http://www.w3.org/2000/svg';
const rings = new Map();

function build() {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '-100 -100 200 200');
  svg.setAttribute('class', 'dir-spin');
  const c = document.createElementNS(SVG, 'circle');
  c.setAttribute('r', '90'); c.setAttribute('fill', 'none'); c.setAttribute('stroke', 'currentColor'); c.setAttribute('stroke-width', '2.2');
  c.setAttribute('stroke-dasharray', '10 9'); c.setAttribute('stroke-linecap', 'round');
  svg.append(c);
  for (let i = 0; i < 6; i++) {
    const a = (i * 60 * Math.PI) / 180;
    const g = document.createElementNS(SVG, 'path');
    g.setAttribute('d', 'M -7 -8 L 9 0 L -7 8 Z'); g.setAttribute('fill', 'currentColor');
    g.setAttribute('transform', `translate(${90 * Math.cos(a)} ${90 * Math.sin(a)}) rotate(${i * 60 + 90})`);   // pointing clockwise
    svg.append(g);
  }
  return svg;
}

/**
 * The ring for the table called `key`. `dir` is 1 for clockwise and -1 the other way. Options: `height` (the ring's size, as a share of
 * the table), `secs` (one turn), `color`.
 */
export function directionRing(key, dir, { height = '56%', secs = 22, color = 'rgba(255, 255, 255, .3)' } = {}) {
  let box = rings.get(key);
  if (!box) {
    box = h('div', { class: 'dir-box' }, h('div', { class: 'dir-ring' }, build()));
    rings.set(key, box);
  }
  box.style.setProperty('--ring-h', height);
  box.style.setProperty('--ring-secs', `${secs}s`);
  box.style.setProperty('--ring-color', color);
  box.firstChild.classList.toggle('rev', dir === -1);
  return box;
}
