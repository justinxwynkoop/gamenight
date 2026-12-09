// What the family can change from the main menu's Options: the backdrop, the theme music, and two looks (scan lines, calm
// motion). Kept on this device. The lists are the ones the Apple TV app has (MenuPrefs.swift: MenuBackground and MenuTrack);
// test/menu-prefs.test.js checks the two agree and that every track has its file. No DOM here, so it can be tested.

export const BACKGROUNDS = [
  { id: 'grid', title: 'Neon Grid', blurb: 'A striped sun over a grid floor' },
  { id: 'cycles', title: 'Light Cycles', blurb: 'A Tron grid with light trails' },
  { id: 'carpet', title: 'Arcade Carpet', blurb: 'Neon shapes on dark carpet' },
  { id: 'stars', title: 'Hyperspace', blurb: 'Stars streaking past' },
];

/**
 * The menu's themes. `file` is the sound's name in the TV's sound library: the shared lobby theme, or a track in
 * public/builtin-sounds/menu/ (CC0, see its CREDITS.txt). A family's own "lobby" file replaces Happy Dance as before.
 */
export const TRACKS = [
  { id: 'happy-dance', title: 'Happy Dance', blurb: 'The classic theme', file: 'lobby' },
  { id: 'retro-synths', title: 'Retro Synths', blurb: 'Synthwave, 120 bpm', file: 'menu/retro-synths' },
  { id: 'super-computer', title: 'Dear Mr. Super Computer', blurb: 'Synthwave, driving', file: 'menu/super-computer' },
  { id: 'mutant-club', title: 'Mutant Club', blurb: 'Synthwave, slow and heavy', file: 'menu/mutant-club' },
  { id: 'space-castle', title: 'Space Castle', blurb: 'Chiptune arcade', file: 'menu/space-castle' },
  { id: 'pixel-party', title: 'Pixel Party', blurb: 'Chiptune, bouncy', file: 'menu/pixel-party' },
];

export const DEFAULTS = { background: 'grid', track: 'happy-dance', scanlines: true, calm: false };

const KEY = 'gn-menu';
const listeners = new Set();
let cache = null;

const read = () => {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}; } catch { saved = {}; }
  return clean(saved);
};

/** Only choices that exist survive: a file from an older or newer build can't leave the menu with a backdrop it hasn't got. */
export function clean(saved = {}) {
  return {
    background: BACKGROUNDS.some((b) => b.id === saved.background) ? saved.background : DEFAULTS.background,
    track: TRACKS.some((t) => t.id === saved.track) ? saved.track : DEFAULTS.track,
    scanlines: typeof saved.scanlines === 'boolean' ? saved.scanlines : DEFAULTS.scanlines,
    calm: typeof saved.calm === 'boolean' ? saved.calm : DEFAULTS.calm,
  };
}

/** The current choices. */
export function prefs() {
  if (!cache) cache = read();
  return cache;
}

/** Changes one choice, remembers it, and tells whoever is listening (the TV starts the new theme). */
export function setPref(key, value) {
  const next = clean({ ...prefs(), [key]: value });
  if (JSON.stringify(next) === JSON.stringify(prefs())) return next;
  cache = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private window */ }
  for (const fn of listeners) fn(key, next);
  return next;
}

/** Calls fn(key, prefs) whenever a choice changes. */
export function onPrefs(fn) { listeners.add(fn); return () => listeners.delete(fn); }

/** The choice `step` places along a list from the one with this id, wrapping round. */
export function step(list, id, by) {
  const i = Math.max(0, list.findIndex((x) => x.id === id));
  return list[(i + by + list.length) % list.length];
}

export const trackFile = (id) => (TRACKS.find((t) => t.id === id) ?? TRACKS[0]).file;
