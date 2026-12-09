// The TV's main menu: shown before anyone has picked a game. Every game is a tile on one neon rail, in zone order (Music,
// Trivia, Party, Cards, 2 Player), the highlighted one big in the middle with the rail sliding under it, its zone lit above,
// and the game told in full in a fixed spot below (name, two facts and a line about it). The clock, and the QR code and room
// code so phones can join while the family decides. On the website's TV page the tiles are buttons (click, or arrow keys and
// Enter on a TV remote); on a home server the host picks the game from their phone, so the tiles are only shown.
import { h, ink } from './common.js';
import { menuGames, zonesOf, zoneInfo } from './menu-groups.js';

const FONTS = 'https://fonts.googleapis.com/css2?family=Orbitron:wght@600;800;900&family=Unbounded:wght@700;900&family=Outfit:wght@400;600;800&display=swap';

/** Everything the menu says about a game. The art is the Apple TV app's tile (tv-app/.../Assets.xcassets). */
const CARDS = {
  jeopardy: {
    title: 'Jeopardy', art: '/menu/jeopardy.webp', accent: '#3b73ff',
    tags: [['👥', '2+ players'], ['📱', 'Phone buzzers']],
    blurb: 'Pick a clue, buzz in from your phone. The host runs the board.',
  },
  feud: {
    title: 'Family Feud', art: '/menu/feud.webp', accent: '#ffa829',
    tags: [['👨‍👩‍👧', 'Two teams'], ['⚡', 'Fast Money']],
    blurb: 'Two teams guess the top survey answers. Strikes, steals and Fast Money.',
  },
  spynight: {
    title: 'Spy Night', art: '/menu/spynight.webp', accent: '#ff4d5e',
    tags: [['👥', '5 to 10 players'], ['🕶️', 'Secret roles']],
    blurb: 'Most of you are the Resistance. A few are Spies. Your phone tells you which.',
  },
  piechase: {
    title: 'Pie Chase', art: '/menu/piechase.webp', accent: '#a855f7',
    tags: [['🎲', '2 to 6 players or teams'], ['🥧', 'Six wedges']],
    blurb: 'Roll, move round the wheel and answer to win a wedge in every category. Then race to the hub.',
  },
  connectfour: {
    title: 'Connect Four', art: '/menu/connectfour.webp', accent: '#3b73ff',
    tags: [['👥', '2 players'], ['🔴', 'Four in a row']],
    blurb: 'Drop your discs and get four in a row. Pick a column on your phone; the board is on the TV.',
  },
  reversi: {
    title: 'Reversi', art: '/menu/reversi.webp', accent: '#2fa845',
    tags: [['👥', '2 players'], ['⚫', 'Flip their discs']],
    blurb: 'Trap their discs between yours and flip them. Pick a square on your phone; the board is on the TV.',
  },
  battleship: {
    title: 'Battleship', art: '/menu/battleship.webp', accent: '#1e88e5',
    tags: [['👥', '2 players'], ['🚢', 'Sink their fleet']],
    blurb: 'Hide your fleet, then take turns firing at theirs. Aim on your phone; both seas are on the TV.',
  },
  guesswho: {
    title: 'Guess Who', art: '/menu/guesswho.webp', accent: '#ffb020',
    tags: [['👥', '2 players'], ['🕵️', 'Secret faces']],
    blurb: 'Ask yes or no questions out loud and flip down the faces. Be first to name their face. Your secret face is on your phone; the board is on the TV.',
  },
  clue: {
    title: 'Clue', art: '/menu/clue.webp', accent: '#e8b04a',
    tags: [['👥', '3–6 players'], ['🔍', 'Solve the mystery']],
    blurb: 'One suspect, one weapon and one room are the secret. Suggest, collect clues from the cards others show you, and name the answer first. Your cards and notebook are on your phone; the case is on the TV.',
  },
  lastcard: {
    title: 'Last Card', art: '/menu/lastcard.webp', accent: '#e53935',
    tags: [['👥', '2–10 players'], ['🃏', 'Secret hands']],
    blurb: 'Match the top card by colour or number and be first out. Your hand is on your phone; the table is on the TV.',
  },
  cardgolf: {
    title: 'Card Golf', art: '/menu/cardgolf.webp', accent: '#3fa34d',
    tags: [['👥', '2–6 players'], ['⛳', 'Nine holes']],
    blurb: 'Nine holes of golf with cards: swap, match columns, keep your score low. Play on your phone; the table is on the TV.',
  },
  overunder: {
    title: 'Over Under', art: '/menu/overunder.webp', accent: '#ff7a1a',
    tags: [['👥', '2–12 players'], ['🤔', 'More or less?']],
    blurb: 'Is the real number more or less than the line? Pick on your phone, then watch the TV count up to the truth.',
  },
  nobrainer: {
    title: 'No-Brainer', art: '/menu/nobrainer.webp', accent: '#ff4fa3',
    tags: [['👥', '1–12 players'], ['🧠', 'Lose points for misses']],
    blurb: 'Trivia about things you ought to know, scored backwards: a miss costs brain cells, and the easier the question, the more it costs.',
  },
  guysvsgals: {
    title: 'Guys vs Gals', art: '/menu/guysvsgals.webp', accent: '#ff4fa3',
    tags: [['⚔️', 'Guys against Gals'], ['🏆', 'Tug of war or pawn race']],
    blurb: 'The Guys answer gal stuff, the Gals answer guy stuff. Pull the trophy to your side, or race your pawns across.',
  },
};

let selected = 0;   // the highlighted game's place on the rail, kept across redraws (the page redraws on every update)
let keysBound = false;
const seen = new Set();   // players already pictured, so only a newcomer's circle pops in

const greeting = (d) => {
  const hr = d.getHours();
  return hr >= 5 && hr < 12 ? 'Good morning · pick a game' : hr >= 12 && hr < 17 ? 'Good afternoon · pick a game' : "Good evening · pick tonight's game";
};
const timeText = (d) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dateText = (d) => d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });

function fonts() {
  if (document.querySelector(`link[href="${FONTS}"]`)) return;
  document.head.append(h('link', { rel: 'stylesheet', href: FONTS }));
}

/** Keeps the clock and greeting current while the menu is up. */
setInterval(() => {
  const now = new Date();
  for (const el of document.querySelectorAll('.mn-time')) el.textContent = timeText(now);
  for (const el of document.querySelectorAll('.mn-date')) el.textContent = dateText(now);
  for (const el of document.querySelectorAll('.mn-hello')) el.textContent = greeting(now);
}, 15000);

/**
 * Arrow keys move along the rail (a TV remote in a TV's browser sends them): Left and Right one game at a time, Up and
 * Down to the first game of the previous or next zone. Enter or Space plays the highlighted game.
 */
function bindKeys() {
  if (keysBound) return;
  keysBound = true;
  addEventListener('keydown', (e) => {
    const cards = [...document.querySelectorAll('.mn .gamecard')];
    if (!cards.length || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    if (e.key === 'ArrowLeft') select(cards, Math.max(0, selected - 1));
    else if (e.key === 'ArrowRight') select(cards, Math.min(cards.length - 1, selected + 1));
    else {
      const zones = zonesOf(cards.map((c) => ({ zone: c.dataset.zone })));
      const here = zones.findIndex((z) => selected >= z.first && selected < z.first + z.count);
      const to = zones[Math.max(0, Math.min(zones.length - 1, here + (e.key === 'ArrowUp' ? -1 : 1)))];
      select(cards, to.first);
    }
  });
}

/** Moves the highlight to card `i`: the rail slides to centre it, the zone and the game's card change, nothing is redrawn. */
function select(cards, i) {
  if (!cards[i]) return;
  selected = i;
  const card = cards[i];
  const mn = card.closest('.mn');
  cards.forEach((c, n) => {
    c.classList.toggle('sel', n === i);
    c.style.setProperty('--o', String(n - i));
  });
  mn?.style.setProperty('--accent', card.style.getPropertyValue('--accent'));
  mn?.querySelector('.mn-track')?.style.setProperty('--i', String(i));
  mn?.querySelectorAll('.mn-zone').forEach((z) => z.classList.toggle('on', z.dataset.zone === card.dataset.zone));
  const spot = mn?.querySelector('.mn-spot');
  if (spot && CARDS[card.dataset.key]) { const next = spotlight(card.dataset.key, card.dataset.zone, spot.dataset.choose === '1'); next.classList.add('moved'); spot.replaceWith(next); }
  if (card.tagName === 'BUTTON') card.focus({ preventScroll: true });
}

/** The highlighted game, told in full in a fixed spot under the rail: its name, two facts and a line about it. */
function spotlight(id, zone, choose, first = false) {
  const c = CARDS[id];
  const z = zoneInfo(zone);
  return h('section', { class: `mn-spot${first ? ' first' : ''}`, 'data-choose': choose ? '1' : '0', style: { '--accent': c.accent }, 'aria-live': 'polite' },
    h('div', { class: 'spot-top' },
      h('span', { class: 'spot-zone', style: { color: z.accent } }, z.title),
      h('h2', { class: 'name' }, c.title),
      h('div', { class: 'tags' }, c.tags.map(([icon, text]) => h('span', { class: 'tag' }, h('i', {}, icon), text)))),
    h('p', { class: 'blurb' }, c.blurb),
    choose ? h('span', { class: 'go' }, h('b', {}, 'Enter'), ' to play') : null);
}

/**
 * The menu screen.
 * @param v       the room's view
 * @param ctx     { info: { joinUrl, code?, site? }, qr: () => <img>, music: is sound on, choose: (gameId) => void | null }
 *                choose is null on a home server, where only the host can pick.
 */
export function menuScreen(v, { info, qr, music, choose }) {
  fonts();
  bindKeys();
  const { room } = v;
  const now = new Date();
  const ids = (room.games?.length ? room.games : Object.keys(CARDS).map((id) => ({ id }))).map((g) => g.id).filter((id) => CARDS[id]);
  const list = menuGames(ids);
  if (selected >= list.length) selected = 0;
  const here = list[selected];

  // The rail: a tile for every game (its art, the name is in it), in zone order, with a bar in its zone's colour under it.
  const cards = list.map((g, i) => {
    const c = CARDS[g.id];
    const props = {
      class: `gamecard${i === selected ? ' sel' : ''}`, style: { '--accent': c.accent, '--zone': zoneInfo(g.zone).accent, '--o': String(i - selected), '--n': String(i) },
      'data-key': g.id, 'data-zone': g.zone,
      onmouseenter: (e) => select([...e.currentTarget.parentNode.children], i),
    };
    const kids = [h('img', { src: c.art, alt: '' }), h('span', { class: 'label' }, c.title)];
    return choose
      ? h('button', { ...props, type: 'button', 'aria-label': c.title, onclick: () => choose(g.id), onfocus: (e) => { if (selected !== i) select([...e.currentTarget.parentNode.children], i); } }, ...kids)
      : h('div', { ...props, 'aria-label': c.title }, ...kids);
  });

  // The zones, lit up for the one the highlighted game is in; a click or touch goes to the zone's first game.
  const zones = h('nav', { class: 'mn-zones', 'aria-label': 'Zones' }, zonesOf(list).map((z) => {
    const info = zoneInfo(z.zone);
    return h('button', {
      class: `mn-zone${z.zone === here?.zone ? ' on' : ''}`, type: 'button', tabindex: '-1', 'data-zone': z.zone, style: { '--zone': info.accent },
      onclick: () => select([...document.querySelectorAll('.mn .gamecard')], z.first),
    }, h('b', {}, info.title), h('i', {}, String(z.count)));
  }));

  const joined = room.units ?? [];
  const join = h('aside', { class: 'mn-join' },
    h('div', { class: 'qr-big' }, qr()),
    h('div', { class: 'join-text' },
      h('div', { class: 'eyebrow sun' }, 'Join on your phone'),
      info.code
        ? h('p', {}, 'Scan, or open ', h('b', {}, info.site), ' and type ', h('b', { class: 'roomcode' }, info.code))
        : h('p', {}, 'Scan, or open ', h('b', {}, info.joinUrl.replace(/^https?:\/\//, ''))),
      h('div', { class: 'who' },
        joined.length
          ? [h('div', { class: 'eyebrow' }, `${joined.length} ${joined.length === 1 ? 'player' : 'players'} here`),
            h('div', { class: 'avs' }, joined.slice(0, 12).map((u) => h('span', {
              class: `av${u.connected === false ? ' off' : ''}${seen.has(u.id) ? '' : ' new'}`, title: u.name, style: { background: u.color, color: ink(u.color) },
            }, (u.name ?? '?').trim().charAt(0).toUpperCase() || '?')))]
          : h('div', { class: 'eyebrow dim' }, 'Nobody here yet')),
      h('p', { class: 'music' }, music ? '♪ Theme music on (the host can mute it)' : 'Sound is off')));

  for (const u of joined) seen.add(u.id);
  // The page is redrawn on every update: the tiles rise in only when the menu first appears, and the drifting grid
  // carries on from where it was instead of starting over.
  const entering = !document.querySelector('.mn');
  const screen = h('div', { class: `mn${entering ? ' enter' : ''}`, style: { '--accent': (here && CARDS[here.id].accent) ?? '#19d9ff' } },
    h('div', { class: 'mn-sky' }),
    h('div', { class: 'mn-sun' }),
    h('div', { class: 'mn-floor', style: { animationDelay: `-${(Date.now() / 1000) % 4}s` } }),
    h('div', { class: 'mn-scan' }),
    h('header', { class: 'mn-head' },
      h('div', {},
        h('div', { class: 'eyebrow mn-hello' }, greeting(now)),
        h('h1', { class: 'mn-wm' }, h('span', {}, 'Family'), ' ', h('b', {}, 'Game Night'))),
      h('div', { class: 'mn-clock' }, h('div', { class: 'mn-time' }, timeText(now)), h('div', { class: 'mn-date' }, dateText(now)))),
    zones,
    h('main', { class: 'mn-rail' },
      h('div', { class: 'mn-track gamepick', role: choose ? 'group' : null, 'aria-label': 'Games', style: { '--i': String(selected) } }, cards)),
    h('div', { class: 'mn-bottom' },
      here ? spotlight(here.id, here.zone, !!choose, entering) : h('div', { class: 'mn-spot' }),
      join),
    h('footer', { class: 'mn-hints' },
      choose
        ? [h('span', {}, h('b', {}, '← →'), ' browse'), h('span', {}, h('b', {}, '↑ ↓'), ' jump zone'), h('span', {}, h('b', {}, 'Enter'), ' play'),
          h('span', {}, h('b', {}, 'M'), ' room code and host PIN')]
        : h('span', {}, 'The host picks the game on their phone: open ', h('b', {}, '/host'), ' and type the room code.')));

  // Put the keyboard on the highlighted card once the screen is on the page (it is redrawn on every update).
  if (choose) requestAnimationFrame(() => {
    const el = screen.querySelectorAll('.gamecard')[selected];
    const active = document.activeElement;
    if (el && screen.isConnected && (!active || active === document.body || active.classList.contains('gamecard'))) el.focus({ preventScroll: true });
  });
  return screen;
}
