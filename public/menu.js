// The TV's main menu: shown before anyone has picked a game. A tile for each game (its art), the highlighted game told in
// full below them (name, two facts and a line about it), the clock, and the QR code and room code so phones can join while the family decides.
// On the website's TV page the cards are buttons (click, or arrow keys and Enter on a TV remote); on a home server the
// host picks the game from their phone, so the cards are only shown.
import { h, ink } from './common.js';
import { FOLDERS, topLevel } from './menu-groups.js';

const FONTS = 'https://fonts.googleapis.com/css2?family=Unbounded:wght@700;900&family=Outfit:wght@400;600;800&display=swap';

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

let selected = 0;   // the highlighted card, kept across redraws (the page redraws on every update)
let openFolder = null;   // the folder being looked into (its id), or null at the top of the menu
let folderTile = 0;      // which tile was highlighted at the top, to go back to when a folder is closed
let drawn = null;        // the last view and options, to redraw the menu when a folder opens or closes
let perRow = 1;     // tiles in a row of the current layout, for the up and down arrows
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

/** What the menu says about a tile: a game's card, or a folder's (the key is a game id, or "folder:<id>"). */
function entry(key) {
  if (!key.startsWith('folder:')) return CARDS[key];
  const f = FOLDERS[key.slice(7)];
  const n = f.games.filter((id) => CARDS[id]).length;
  return { title: f.title, accent: f.accent, tags: [['📁', `${n} games`]], blurb: f.blurb, folder: true };
}

/** Draws the menu again (a folder opened or closed), without sliding the tiles in. */
function redraw() {
  const now = document.querySelector('.mn');
  if (!now || !drawn) return;
  const next = menuScreen(drawn.v, drawn.ctx);
  now.replaceWith(next);
  // Keyboard on the highlighted tile at once, so the next key press (Enter to open it) is not lost.
  next.querySelectorAll('.gamecard')[selected]?.focus({ preventScroll: true });
}

function closeFolder() {
  openFolder = null;
  selected = folderTile;
  redraw();
}

/** Arrow keys move between the cards (a TV remote in a TV's browser sends them); Enter or Space opens one. */
function bindKeys() {
  if (keysBound) return;
  keysBound = true;
  addEventListener('keydown', (e) => {
    if (openFolder && (e.key === 'Escape' || e.key === 'Backspace')) { e.preventDefault(); closeFolder(); return; }
    const cards = [...document.querySelectorAll('.mn .gamecard')];
    if (!cards.length || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -perRow, ArrowDown: perRow }[e.key];
    const to = selected + step;
    // Up from the top row or down from the bottom row stays put; left and right run on across the rows.
    if (to < 0 || to >= cards.length) { if (Math.abs(step) === 1) select(cards, Math.max(0, Math.min(cards.length - 1, to))); return; }
    select(cards, to);
  });
}

function select(cards, i) {
  selected = i;
  cards.forEach((c, n) => c.classList.toggle('sel', n === i));
  const card = cards[i];
  const mn = card?.closest('.mn');
  mn?.style.setProperty('--accent', card.style.getPropertyValue('--accent'));
  const spot = mn?.querySelector('.mn-spot');
  if (spot && card.dataset.key && entry(card.dataset.key)) { const next = spotlight(card.dataset.key, spot.dataset.choose === '1'); next.classList.add('moved'); spot.replaceWith(next); }
  if (card && card.tagName === 'BUTTON') card.focus({ preventScroll: true });
}

/** The highlighted game (or folder), told in full under the tiles: its name, two facts and a line about it. */
function spotlight(id, choose, first = false) {
  const c = entry(id);
  return h('section', { class: `mn-spot${first ? ' first' : ''}`, 'data-choose': choose ? '1' : '0', style: { '--accent': c.accent }, 'aria-live': 'polite' },
    h('div', { class: 'spot-top' },
      h('h2', { class: 'name' }, c.title),
      h('div', { class: 'tags' }, c.tags.map(([icon, text]) => h('span', { class: 'tag' }, h('i', {}, icon), text))),
      choose ? h('span', { class: 'go' }, h('b', {}, 'Enter'), c.folder ? ' to open' : ' to play') : null),
    h('p', { class: 'blurb' }, c.blurb));
}

/**
 * How the tiles are laid out: every way of splitting them into 1 to 4 rows is tried and the one with the biggest tiles
 * wins (fewer rows on a tie), like the Apple TV app's menu. Sizes are in vh; the box is what is left beside the join panel.
 */
function layout(n) {
  const vw = innerWidth / innerHeight;                       // 1vw in vh
  const boxW = 90 * vw - Math.min(24 * vw, 42) - 4 * vw;     // the screen less padding, the join panel and the gap
  const boxH = 50;
  const gap = 2;
  const aspect = 0.6;
  let best = { cols: n, w: 0 };
  for (let rows = 1; rows <= Math.min(4, n); rows++) {
    const cols = Math.ceil(n / rows);
    if (Math.ceil(n / cols) !== rows) continue;
    const w = Math.min(46, (boxW - (cols - 1) * gap) / cols, ((boxH - (rows - 1) * gap) / rows) / aspect);
    if (w > best.w + 0.3) best = { cols, w };
  }
  return best;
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
  const games = (room.games?.length ? room.games : Object.keys(CARDS).map((id) => ({ id })))
    .filter((g) => CARDS[g.id]);
  drawn = { v, ctx: { info, qr, music, choose } };
  // Folders only where a tile can be opened. On a home server the TV just shows the games and the host picks on their phone.
  const top = choose ? topLevel(games.map((g) => g.id)) : games.map((g) => ({ game: g.id }));
  if (openFolder && !top.some((t) => t.folder === openFolder)) openFolder = null;
  const items = openFolder ? top.find((t) => t.folder === openFolder).games.map((id) => ({ game: id })) : top;
  if (selected >= items.length) selected = 0;

  const fit = layout(items.length);
  perRow = fit.cols;
  // A tile is the game's art (its name is in the art); the highlighted game is told in full below the tiles. A folder's
  // tile is a collage of the art of the games in it.
  const cards = items.map((item, i) => {
    const key = item.folder ? `folder:${item.folder}` : item.game;
    const c = entry(key);
    const kids = item.folder
      ? [h('div', { class: `fold-art n${Math.min(item.games.length, 6)}` }, item.games.slice(0, 6).map((id) => h('img', { src: CARDS[id].art, alt: '' }))),
        h('span', { class: 'fold-name' }, h('b', {}, c.title), h('i', {}, `${item.games.length} games`))]
      : [h('img', { src: c.art, alt: '' }), h('span', { class: 'label' }, c.title)];
    const props = {
      class: `gamecard${item.folder ? ' folder' : ''}${i === selected ? ' sel' : ''}`, style: { '--accent': c.accent }, 'data-key': key,
      onmouseenter: (e) => select([...e.currentTarget.parentNode.children], i),
    };
    const open = item.folder ? () => { folderTile = i; openFolder = item.folder; selected = 0; redraw(); } : () => choose(item.game);
    return choose
      ? h('button', { ...props, type: 'button', 'aria-label': c.title, onclick: open, onfocus: (e) => { if (selected !== i) select([...e.currentTarget.parentNode.children], i); } }, ...kids)
      : h('div', { ...props, 'aria-label': c.title }, ...kids);
  });

  const joined = room.units ?? [];
  const join = h('aside', { class: 'mn-join' },
    h('div', { class: 'eyebrow' }, 'Join on your phone'),
    h('div', { class: 'qr-big' }, qr()),
    info.code
      ? h('p', {}, 'Scan, or open ', h('b', {}, info.site), h('br'), 'and type ', h('b', { class: 'roomcode' }, info.code))
      : h('p', {}, 'Scan, or open ', h('b', {}, info.joinUrl.replace(/^https?:\/\//, ''))),
    h('div', { class: 'who' },
      joined.length
        ? [h('div', { class: 'eyebrow' }, `${joined.length} ${joined.length === 1 ? 'player' : 'players'} here`),
          h('div', { class: 'avs' }, joined.slice(0, 12).map((u) => h('span', {
            class: `av${u.connected === false ? ' off' : ''}${seen.has(u.id) ? '' : ' new'}`, title: u.name, style: { background: u.color, color: ink(u.color) },
          }, (u.name ?? '?').trim().charAt(0).toUpperCase() || '?')))]
        : h('div', { class: 'eyebrow dim' }, 'Nobody here yet')),
    h('p', { class: 'music' }, music ? '♪ Theme music on (the host can mute it)' : 'Sound is off'));

  for (const u of joined) seen.add(u.id);
  // The page is redrawn on every update: the cards slide in only when the menu first appears, and the drifting light
  // carries on from where it was instead of starting over.
  const entering = !document.querySelector('.mn');
  const screen = h('div', { class: `mn${entering ? ' enter' : ''}`, style: { '--accent': (items[selected] && entry(items[selected].folder ? `folder:${items[selected].folder}` : items[selected].game)?.accent) ?? '#3b73ff' } },
    h('div', { class: 'mn-glow', style: { animationDelay: `-${(Date.now() / 1000) % 28}s` } }),
    h('header', { class: 'mn-head' },
      h('div', {},
        h('div', { class: 'eyebrow sun mn-hello' }, openFolder ? `${FOLDERS[openFolder].title} · pick a game` : greeting(now)),
        h('h1', { class: 'mn-wm' }, h('span', {}, 'Family'), ' ', h('b', {}, 'Game Night')),
        h('div', { class: 'mn-bar' }, ['#ff5a5f', '#ff9f1c', '#ffd23f', '#3ddc97', '#3abeff', '#b388ff'].map((c) => h('i', { style: { background: c } })))),
      h('div', { class: 'mn-clock' }, h('div', { class: 'mn-time' }, timeText(now)), h('div', { class: 'mn-date' }, dateText(now)))),
    h('main', { class: 'mn-main' },
      h('div', { class: 'mn-games' },
        h('div', { class: 'gamepick', role: choose ? 'group' : null, 'aria-label': 'Games', style: { '--cols': String(fit.cols), '--tw': `${fit.w.toFixed(2)}vh` } }, cards),
        items[selected] ? spotlight(items[selected].folder ? `folder:${items[selected].folder}` : items[selected].game, !!choose, entering) : null),
      join),
    h('footer', { class: 'mn-hints' },
      choose
        ? [h('span', {}, h('b', {}, '← → ↑ ↓'), ' choose'), h('span', {}, h('b', {}, 'Enter'), openFolder ? ' play' : ' play or open'),
          openFolder ? h('button', { class: 'mn-back', type: 'button', onclick: closeFolder }, h('b', {}, 'Esc'), ' back to all games') : null,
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
