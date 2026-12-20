// The TV and phones share the same bundled portraits. Old game states still draw their original SVG faces.
import { h } from '../../common.js';

/** Loads the Guess Who stylesheet (and the fonts the TV uses) once. */
export function loadStyles() {
  if (document.getElementById('gw-css')) return;
  document.head.append(h('link', { id: 'gw-css', rel: 'stylesheet', href: '/games/guesswho/guesswho.css' }));
  const FONTS = 'https://fonts.googleapis.com/css2?family=Unbounded:wght@700;900&family=Outfit:wght@400;600;800&display=swap';
  if (!document.querySelector(`link[href="${FONTS}"]`)) document.head.append(h('link', { rel: 'stylesheet', href: FONTS }));
}

export const playerAt = (g, seat) => g.players.find((p) => p.seat === seat) ?? null;

// The shapes are [centre x, centre y, radius x, radius y] on a 100 x 120 picture.
const HAIR_BACK = { long: [[50, 64, 30, 40]], bob: [[50, 54, 29, 30]], pony: [[79, 58, 7, 15]] };
const HAIR_FRONT = {
  short: [[50, 33, 25, 15]], long: [[50, 33, 25, 15]], bob: [[50, 33, 26, 16]], pony: [[50, 33, 25, 15]],
  curly: [[28, 38, 9, 9], [38, 27, 10, 10], [50, 23, 11, 10], [62, 27, 10, 10], [72, 38, 9, 9]],
  bun: [[50, 33, 25, 15], [50, 14, 10, 10]], mohawk: [[50, 24, 6, 18]], bald: [],
};
const el = (shape, attrs) => `<ellipse cx="${shape[0]}" cy="${shape[1]}" rx="${shape[2]}" ry="${shape[3]}" ${attrs}/>`;

/** The SVG text of a face. */
export function faceSvg(c) {
  const hair = (list) => (list ?? []).map((s) => el(s, `fill="${c.hair}"`)).join('');
  const brow = c.style === 'bald' ? '#6b5a50' : c.hair;
  const eye = (x) => `${el([x, 56, 4.2, 3.4], 'fill="#fff"')}<circle cx="${x}" cy="56" r="2.4" fill="${c.eyes}"/><circle cx="${x}" cy="56" r="1.1" fill="#1d1b1f"/>`;
  let hat = '';
  if (c.hat === 'cap') hat = `${el([50, 30, 24, 12], `fill="${c.hatColor}"`)}${el([50, 38, 28, 4.5], `fill="${c.hatColor}" stroke="#0003" stroke-width=".8"`)}`;
  else if (c.hat === 'beanie') hat = `${el([50, 30, 25, 15], `fill="${c.hatColor}"`)}${el([50, 38, 26, 5], 'fill="#0003"')}<circle cx="50" cy="13" r="5.5" fill="${c.hatColor}"/>`;
  else if (c.hat === 'top') hat = `<rect x="32" y="4" width="36" height="22" rx="2" fill="${c.hatColor}"/>${el([50, 26, 32, 5], `fill="${c.hatColor}" stroke="#0003" stroke-width=".8"`)}<rect x="32" y="19" width="36" height="4" fill="#0004"/>`;
  return `<svg viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">`
    + hair(HAIR_BACK[c.style])
    + el([50, 116, 34, 24], `fill="${c.shirt}"`)
    + `<rect x="43" y="78" width="14" height="14" fill="${c.skin}"/><rect x="43" y="78" width="14" height="14" fill="#0002"/>`
    + el([26, 58, 3.5, 5], `fill="${c.skin}"`) + el([74, 58, 3.5, 5], `fill="${c.skin}"`)
    + el([50, 56, 24, 28], `fill="${c.skin}"`)
    + (c.beard ? el([50, 76, 21, 14], `fill="${c.hair}"`) : '')
    + hair(HAIR_FRONT[c.style])
    + `<circle cx="33" cy="66" r="4.5" fill="#ff7a8a" opacity=".25"/><circle cx="67" cy="66" r="4.5" fill="#ff7a8a" opacity=".25"/>`
    + `<line x1="35" y1="49" x2="45" y2="49" stroke="${brow}" stroke-width="2.2" stroke-linecap="round"/><line x1="55" y1="49" x2="65" y2="49" stroke="${brow}" stroke-width="2.2" stroke-linecap="round"/>`
    + eye(40) + eye(60)
    + (c.glasses ? `<circle cx="40" cy="56" r="8.5" fill="none" stroke="#25232b" stroke-width="2"/><circle cx="60" cy="56" r="8.5" fill="none" stroke="#25232b" stroke-width="2"/><line x1="48.5" y1="56" x2="51.5" y2="56" stroke="#25232b" stroke-width="2"/>` : '')
    + el([50, 64, 2.5, 3], 'fill="#0002"')
    + el([50, 75, 6, 2.2], 'fill="#a8483f"')
    + (c.mustache ? el([50, 69, 10, 3.2], `fill="${c.hair}"`) : '')
    + hat
    + '</svg>';
}

/** A face as an element (it is as big as the box it is put in). */
export function faceEl(c, cls = '') {
  const s = h('span', { class: `gw-face ${cls}` });
  if (typeof c.photo === 'string' && /^gw-photo-(?:0|[1-9]\d{0,3})$/.test(c.photo)) {
    s.classList.add('gw-photo');
    s.append(h('img', {
      src: `/games/guesswho/photos/${c.photo}.jpg`, alt: '', width: 240, height: 288,
      decoding: 'async', draggable: false, onerror: (event) => {
        event.target.remove();
        s.classList.add('unavailable');
        s.setAttribute('aria-label', 'Portrait unavailable');
        s.append(h('span', { 'aria-hidden': 'true' }, '?'));
      },
    }));
  } else {
    s.innerHTML = faceSvg(c);
  }
  return s;
}

/** One card of the board: the face and the name under it. `state` can add classes ('down', 'mine', 'guess'...). */
export function cardEl(c, { state = '', onclick = null, ring = null, tag = null } = {}) {
  const attrs = { class: `gw-card ${state}`, title: c.name };
  if (ring) attrs.style = { '--ring': ring };
  const body = [faceEl(c), h('span', { class: 'gw-name' }, c.name), tag ? h('span', { class: 'gw-tag' }, tag) : null, state.includes('down') ? h('span', { class: 'gw-x' }, '✕') : null];
  return onclick ? h('button', { type: 'button', ...attrs, onclick }, body) : h('div', attrs, body);
}

/** Question ideas a player might ask, made from what is really on the board. */
export function ideas(board) {
  if (board.some((c) => c.photo)) {
    // Require both a confirmed yes and a confirmed no. Missing/unclear photo traits are never assumed.
    const prompts = [
      ['glasses', 'Are they wearing glasses?'],
      ['hat', 'Are they wearing a hat or head covering?'],
      ['beard', 'Do they have a beard?'],
      ['mustache', 'Do they have a mustache?'],
      ['longHair', 'Does their hair reach their shoulders?'],
      ['grayHair', 'Do they have gray or white hair?'],
    ];
    const questions = prompts.filter(([key]) => board.some((c) => c.photoTraits?.[key] === true)
      && board.some((c) => c.photoTraits?.[key] === false)).map(([, question]) => question);
    if (board.some((c) => c.name.toUpperCase() < 'N') && board.some((c) => c.name.toUpperCase() >= 'N')) {
      questions.push('Is their card name in the first half of the alphabet?');
    }
    return questions;
  }
  const some = (f) => board.some(f);
  const list = [];
  const trait = (q, f) => { if (some(f) && !board.every(f)) list.push(q); };
  trait('Do they wear glasses?', (c) => c.glasses);
  trait('Do they have a beard?', (c) => c.beard);
  trait('Do they have a mustache?', (c) => c.mustache);
  trait('Are they wearing a hat?', (c) => c.hat !== 'none');
  trait('Are they bald?', (c) => c.style === 'bald');
  for (const name of ['black', 'brown', 'blond', 'red', 'grey', 'white']) trait(`Do they have ${name} hair?`, (c) => c.hairName === name && c.style !== 'bald');
  for (const name of ['brown', 'blue', 'green']) trait(`Do they have ${name} eyes?`, (c) => c.eyeName === name);
  trait('Do they have long hair?', (c) => c.style === 'long');
  trait('Do they have curly hair?', (c) => c.style === 'curly');
  trait('Is their hair tied up (a bun or a ponytail)?', (c) => c.style === 'bun' || c.style === 'pony');
  trait('Do they have a mohawk?', (c) => c.style === 'mohawk');
  trait('Is their name in the first half of the alphabet?', (c) => c.name.toUpperCase() < 'N');
  return list;
}
