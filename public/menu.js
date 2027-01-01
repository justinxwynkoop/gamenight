// The TV's main menu: shown before anyone has picked a game. Every game is a tile on one neon rail, in group order (Music,
// Trivia, Party, Cards, 2 Player), the highlighted one big in the middle with the rail sliding under it, and the game told in
// full in a fixed spot below (name, two facts and a line about it). The groups are a row of tabs above the rail: Up from the
// rail goes to them, Left and Right swing the rail from group to group, Down (or Enter) drops back in; the number keys 1 to 5
// go straight to a group. The last tab, Options (or O), changes the backdrop and the theme music. The clock, and the QR code
// and room code so phones can join while the family decides. On the website's TV page the tiles are buttons (click, or arrow
// keys and Enter on a TV remote); on a home server the host picks the game from their phone, so the tiles are only shown.
import { h, ink } from './common.js';
import { menuGames, zonesOf, zoneInfo } from './menu-groups.js';
import { BACKGROUNDS, TRACKS, prefs, setPref, step } from './menu-prefs.js';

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
  wordlink: {
    title: 'Word Link', art: '/menu/wordlink.webp', accent: '#70f2cd',
    tags: [['👥', '2–8 players'], ['💬', 'Match your word']],
    blurb: 'Two players find one word that connects both prompts. Can you think of the same one?',
  },
  oddonein: {
    title: 'Odd One In', art: '/menu/oddonein.webp', accent: '#ffac82',
    tags: [['👥', '3–8 players'], ['🕵️', 'Secret roles']],
    blurb: 'Give clues about the secret word, then vote for the player bluffing their way through.',
  },
  guysvsgals: {
    title: 'Guys vs Gals', art: '/menu/guysvsgals.webp', accent: '#ff4fa3',
    tags: [['⚔️', 'Guys against Gals'], ['🏆', 'Tug of war or pawn race']],
    blurb: 'The Guys answer gal stuff, the Gals answer guy stuff. Pull the trophy to your side, or race your pawns across.',
  },
};

let selected = 0;   // the highlighted game's place on the rail, kept across redraws (the page redraws on every update)
let mode = 'rail';  // 'rail': the games have the remote; 'tabs': the group tabs do
let tab = 0;        // the tab the remote is on in tabs mode (the groups in order, then Options)
let optsOpen = false;
let optRow = 0;
let keysBound = false;
let hostCtx = { musicOn: true, music: true, setMusic: null };   // what the TV page last told us about the sound
const seen = new Set();   // players already pictured, so only a newcomer's circle pops in
const OPTION_ROWS = ['background', 'track', 'music', 'scanlines', 'calm', 'done'];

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

const ARROWS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const cardsOf = (mn) => [...mn.querySelectorAll('.gamecard')];
const zonesIn = (cards) => zonesOf(cards.map((c) => ({ zone: c.dataset.zone })));
const zoneIndexOf = (cards, i) => Math.max(0, zonesIn(cards).findIndex((z) => i >= z.first && i < z.first + z.count));

/**
 * Keys (a TV remote in a TV's browser sends the arrows). On the rail: Left and Right one game at a time, Up to the group
 * tabs. On the tabs: Left and Right swing the rail to the next group (the last tab is Options), Down back to the rail.
 * Everywhere: 1 to 5 jump to a group, O opens the Options. Enter or Space plays the highlighted game.
 * Listens in the capture phase so Back (Escape) closes Options before the page's own corner menu sees it.
 */
function bindKeys() {
  if (keysBound) return;
  keysBound = true;
  addEventListener('keydown', onKey, true);
}

function onKey(e) {
  const mn = document.querySelector('.mn');
  if (!mn || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea')) return;
  const k = e.key;
  if (optsOpen) { optionKey(e, mn); return; }
  if (k === 'o' || k === 'O') { e.preventDefault(); openOptions(mn); return; }
  const cards = cardsOf(mn);
  if (!cards.length) return;
  const zones = zonesIn(cards);
  if (/^[1-9]$/.test(k)) {
    const z = zones[Number(k) - 1];
    if (z) { e.preventDefault(); mode = 'rail'; select(cards, z.first); }
    return;
  }
  if (!ARROWS.includes(k)) return;
  e.preventDefault();
  if (mode === 'tabs') {
    if (k === 'ArrowDown') { mode = 'rail'; select(cards, selected); }
    else if (k === 'ArrowLeft' || k === 'ArrowRight') {
      tab = clamp(tab + (k === 'ArrowLeft' ? -1 : 1), 0, zones.length);   // zones.length is the Options tab
      if (zones[tab]) select(cards, zones[tab].first); else { paintTabs(mn); focusHere(mn); }
    }
    return;
  }
  if (k === 'ArrowLeft') select(cards, Math.max(0, selected - 1));
  else if (k === 'ArrowRight') select(cards, Math.min(cards.length - 1, selected + 1));
  else if (k === 'ArrowUp') { mode = 'tabs'; tab = zoneIndexOf(cards, selected); paintTabs(mn); focusHere(mn); }
}

/** Lights the tab of the highlighted game's group, and (on the tabs) the one the remote is on. */
function paintTabs(mn) {
  const zone = cardsOf(mn)[selected]?.dataset.zone;
  mn.dataset.mode = mode;
  mn.querySelectorAll('.mn-tab').forEach((t, n) => {
    t.classList.toggle('on', t.dataset.zone === zone);
    t.classList.toggle('cur', mode === 'tabs' && n === tab);
  });
}

/** The keyboard goes where the remote is: the tab in tabs mode, otherwise the highlighted game's tile. */
function focusHere(mn) {
  if (optsOpen) return;
  const el = mode === 'tabs' ? mn.querySelectorAll('.mn-tab')[tab] : cardsOf(mn)[selected];
  if (el?.tagName === 'BUTTON') el.focus({ preventScroll: true });
}

/** Moves the highlight to card `i`: the rail slides to centre it, the group and the game's card change, nothing is redrawn. */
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
  if (mode !== 'tabs') tab = zoneIndexOf(cards, i);
  if (mn) paintTabs(mn);
  const spot = mn?.querySelector('.mn-spot');
  if (spot && CARDS[card.dataset.key]) { const next = spotlight(card.dataset.key, card.dataset.zone, spot.dataset.choose === '1'); next.classList.add('moved'); spot.replaceWith(next); }
  if (mn) focusHere(mn);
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

// ---- Options: the backdrop, the theme music and two looks --------------------------------------------------------------

/** The backdrop and looks the family chose, as attributes the stylesheet reads. */
function applyLook(mn) {
  const p = prefs();
  mn.dataset.bg = p.background;
  mn.dataset.scan = p.scanlines ? 'on' : 'off';
  mn.dataset.calm = p.calm ? 'on' : 'off';
}

function openOptions(mn) {
  optsOpen = true;
  optRow = 0;
  document.activeElement?.blur?.();
  mn.dataset.opts = 'open';
  mn.append(optionsPanel());
}

function closeOptions(mn) {
  optsOpen = false;
  delete mn.dataset.opts;
  mn.querySelector('.mn-opts')?.remove();
  focusHere(mn);
}

function optionKey(e, mn) {
  const k = e.key;
  if (k === 'Escape' || k === 'Backspace' || k === 'o' || k === 'O') { e.preventDefault(); e.stopImmediatePropagation(); closeOptions(mn); return; }
  if (!ARROWS.includes(k) && k !== 'Enter' && k !== ' ') return;
  e.preventDefault();
  if (k === 'ArrowUp') optRow = Math.max(0, optRow - 1);
  else if (k === 'ArrowDown') optRow = Math.min(OPTION_ROWS.length - 1, optRow + 1);
  else changeOption(mn, k === 'ArrowLeft' ? -1 : 1);
  repaintOptions(mn);
}

/** Changes the row the remote is on: a list moves along it, a switch flips (either arrow, or Enter). */
function changeOption(mn, by) {
  const row = OPTION_ROWS[optRow];
  const p = prefs();
  if (row === 'background') setPref('background', step(BACKGROUNDS, p.background, by).id);
  else if (row === 'track') {
    // Choosing a theme means you want to hear it: switch the music on if it was off.
    if (!hostCtx.musicOn) { hostCtx.musicOn = true; hostCtx.setMusic?.(true); }
    setPref('track', step(TRACKS, p.track, by).id);
  } else if (row === 'music') { hostCtx.musicOn = !hostCtx.musicOn; hostCtx.setMusic?.(hostCtx.musicOn); }
  else if (row === 'scanlines') setPref('scanlines', !p.scanlines);
  else if (row === 'calm') setPref('calm', !p.calm);
  else if (row === 'done') { closeOptions(mn); return; }
  applyLook(mn);
  const tune = mn.querySelector('.mn-join .music');
  if (tune) tune.replaceWith(musicLine());
}

function repaintOptions(mn) {
  mn.querySelector('.mn-opts')?.replaceWith(optionsPanel());
}

const musicLine = () => h('p', { class: 'music' },
  hostCtx.music ? (hostCtx.musicOn ? `♪ ${TRACKS.find((t) => t.id === prefs().track)?.title} · O for options` : '♪ Music is off · O for options') : 'Sound is off');

function optionsPanel() {
  const p = prefs();
  const bg = BACKGROUNDS.find((b) => b.id === p.background);
  const bi = BACKGROUNDS.indexOf(bg);
  const tr = TRACKS.find((t) => t.id === p.track);
  const ti = TRACKS.indexOf(tr);
  const rows = [
    ['background', 'Background', bg.title, `${bg.blurb} · ${bi + 1} of ${BACKGROUNDS.length}`, true],
    ['track', 'Theme music', tr.title, `${tr.blurb} · ${ti + 1} of ${TRACKS.length}`, true],
    ['music', 'Music', hostCtx.musicOn ? 'On' : 'Off', hostCtx.music ? 'The theme on the menu and in the lobbies' : 'The host has the sound off', false],
    ['scanlines', 'Scan lines', p.scanlines ? 'On' : 'Off', 'Fine lines, like an old tube', false],
    ['calm', 'Calm motion', p.calm ? 'On' : 'Off', 'Keeps the backdrop still', false],
  ];
  return h('aside', { class: 'mn-opts', role: 'dialog', 'aria-label': 'Options' },
    h('h3', {}, 'Options'),
    rows.map(([id, label, value, note, pick], n) => h('button', {
      class: `opt${n === optRow ? ' sel' : ''}`, type: 'button', 'data-opt': id, tabindex: '-1',
      onclick: () => { const mn = document.querySelector('.mn'); optRow = n; changeOption(mn, 1); repaintOptions(mn); },
    },
    h('span', { class: 'opt-l' }, label),
    pick ? h('span', { class: 'opt-v' }, h('i', {}, '‹'), h('b', {}, value), h('i', {}, '›'))
      : h('span', { class: `opt-v pill${value === 'On' ? ' on' : ''}` }, value),
    h('span', { class: 'opt-n' }, note))),
    h('button', {
      class: `opt done${optRow === OPTION_ROWS.length - 1 ? ' sel' : ''}`, type: 'button', 'data-opt': 'done', tabindex: '-1',
      onclick: () => closeOptions(document.querySelector('.mn')),
    }, 'Done'),
    h('p', { class: 'opt-hint' }, h('b', {}, '↑ ↓'), ' choose  ', h('b', {}, '← →'), ' change  ', h('b', {}, 'Back'), ' close'));
}

/**
 * The menu screen.
 * @param v       the room's view
 * @param ctx     { info: { joinUrl, code?, site? }, qr: () => <img>, music: is sound on, musicOn: is the theme on, setMusic: (on) => void,
 *                choose: (gameId) => void | null }
 *                choose is null on a home server, where only the host can pick.
 */
export function menuScreen(v, { info, qr, music, musicOn = true, setMusic = null, choose }) {
  fonts();
  bindKeys();
  hostCtx = { music, musicOn, setMusic };
  const { room } = v;
  const now = new Date();
  const ids = (room.games?.length ? room.games : Object.keys(CARDS).map((id) => ({ id }))).map((g) => g.id).filter((id) => CARDS[id]);
  const list = menuGames(ids);
  if (selected >= list.length) selected = 0;
  const here = list[selected];
  const groups = zonesOf(list);
  tab = clamp(tab, 0, groups.length);
  if (mode === 'rail') tab = Math.max(0, groups.findIndex((z) => z.zone === here?.zone));

  // The rail: a tile for every game (its art, the name is in it), in group order, with a bar in its group's colour under it.
  const cards = list.map((g, i) => {
    const c = CARDS[g.id];
    const props = {
      class: `gamecard${i === selected ? ' sel' : ''}`, style: { '--accent': c.accent, '--zone': zoneInfo(g.zone).accent, '--o': String(i - selected), '--n': String(i) },
      'data-key': g.id, 'data-zone': g.zone,
      onmouseenter: (e) => { mode = 'rail'; select([...e.currentTarget.parentNode.children], i); },
    };
    const kids = [h('img', { src: c.art, alt: '' }), h('span', { class: 'label' }, c.title)];
    return choose
      ? h('button', { ...props, type: 'button', 'aria-label': c.title, onclick: () => choose(g.id), onfocus: (e) => { if (selected !== i) { mode = 'rail'; select([...e.currentTarget.parentNode.children], i); } } }, ...kids)
      : h('div', { ...props, 'aria-label': c.title }, ...kids);
  });

  // The group tabs: the highlighted game's group is lit; a click or touch swings the rail to the group's first game.
  const tabs = h('nav', { class: 'mn-tabs', 'aria-label': 'Groups' },
    groups.map((z, n) => {
      const zi = zoneInfo(z.zone);
      return h('button', {
        class: `mn-tab${z.zone === here?.zone ? ' on' : ''}`, type: 'button', 'data-zone': z.zone, style: { '--zone': zi.accent },
        onclick: () => { mode = 'rail'; select(cardsOf(document.querySelector('.mn')), z.first); },
      }, h('kbd', {}, String(n + 1)), h('b', {}, zi.title), h('i', {}, String(z.count)));
    }),
    h('span', { class: 'mn-tabsep' }),
    h('button', { class: 'mn-tab opt-tab', type: 'button', 'data-zone': 'options', style: { '--zone': '#ffd23f' }, onclick: () => openOptions(document.querySelector('.mn')) },
      h('kbd', {}, 'O'), h('b', {}, 'Options')));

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
      musicLine()));

  for (const u of joined) seen.add(u.id);
  // The page is redrawn on every update: the tiles rise in only when the menu first appears, and the drifting grid
  // carries on from where it was instead of starting over.
  const entering = !document.querySelector('.mn');
  const screen = h('div', { class: `mn${entering ? ' enter' : ''}`, style: { '--accent': (here && CARDS[here.id].accent) ?? '#19d9ff' } },
    h('div', { class: 'mn-sky' }),
    h('div', { class: 'mn-sun' }),
    h('div', { class: 'mn-floor', style: { animationDelay: `-${(Date.now() / 1000) % 4}s` } }, h('i'), h('i'), h('i')),
    h('div', { class: 'mn-fx' }),
    h('div', { class: 'mn-scan' }),
    h('header', { class: 'mn-head' },
      h('div', {},
        h('div', { class: 'eyebrow mn-hello' }, greeting(now)),
        h('h1', { class: 'mn-wm' }, h('span', {}, 'Family'), ' ', h('b', {}, 'Game Night'))),
      h('div', { class: 'mn-clock' }, h('div', { class: 'mn-time' }, timeText(now)), h('div', { class: 'mn-date' }, dateText(now)))),
    tabs,
    h('main', { class: 'mn-rail' },
      h('div', { class: 'mn-track gamepick', role: choose ? 'group' : null, 'aria-label': 'Games', style: { '--i': String(selected) } }, cards)),
    h('div', { class: 'mn-bottom' },
      here ? spotlight(here.id, here.zone, !!choose, entering) : h('div', { class: 'mn-spot' }),
      join),
    h('footer', { class: 'mn-hints' },
      choose
        ? [h('span', {}, h('b', {}, '← →'), ' browse'), h('span', {}, h('b', {}, '↑'), ' groups'), h('span', {}, h('b', {}, '1–', String(groups.length)), ' jump to a group'),
          h('span', {}, h('b', {}, 'Enter'), ' play'), h('span', {}, h('b', {}, 'O'), ' options'), h('span', {}, h('b', {}, 'M'), ' room code and host PIN')]
        : h('span', {}, 'The host picks the game on their phone: open ', h('b', {}, '/host'), ' and type the room code. ', h('b', {}, 'O'), ' options.')));
  applyLook(screen);
  paintTabs(screen);
  if (optsOpen) { screen.dataset.opts = 'open'; screen.append(optionsPanel()); }

  // Put the keyboard where the remote is once the screen is on the page (it is redrawn on every update).
  if (choose) requestAnimationFrame(() => {
    const active = document.activeElement;
    if (screen.isConnected && !optsOpen && (!active || active === document.body || active.classList.contains('gamecard') || active.classList.contains('mn-tab'))) focusHere(screen);
  });
  return screen;
}
