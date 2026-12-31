import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

// menu-prefs.js reads localStorage when first asked: a stand-in that starts empty.
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const { BACKGROUNDS, TRACKS, DEFAULTS, clean, prefs, setPref, onPrefs, step, trackFile } = await import('../public/menu-prefs.js');

const swift = readFileSync(new URL('../tv-app/FamilyGameNight/Home/MenuPrefs.swift', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const root = new URL('../', import.meta.url);

/** The body of a Swift enum, and from it its cases (with any raw value) and the strings of one of its `switch` properties. */
function swiftEnum(name) {
  const start = swift.indexOf(`enum ${name}:`);
  assert.ok(start >= 0, `MenuPrefs.swift has no enum ${name}`);
  const body = swift.slice(start, swift.indexOf('\n}\n', start));
  const cases = [...body.matchAll(/^\s+case (\w+)(?: = "([^"]+)")?\s*$/gm)].map((m) => ({ name: m[1], id: m[2] ?? m[1] }));
  const strings = (prop) => {
    const from = body.indexOf(`var ${prop}: String {`);
    assert.ok(from >= 0, `${name} has no ${prop}`);
    const next = body.indexOf('\n    var ', from + 10);
    const part = body.slice(from, next < 0 ? undefined : next);
    return Object.fromEntries([...part.matchAll(/case \.(\w+): return "([^"]+)"/g)].map((m) => [m[1], m[2]]));
  };
  return { cases, strings };
}

test('the Apple TV app has the same backdrops, named the same', () => {
  const e = swiftEnum('MenuBackground');
  assert.deepEqual(e.cases.map((c) => c.id), BACKGROUNDS.map((b) => b.id));
  const titles = e.strings('title'), blurbs = e.strings('blurb');
  for (const b of BACKGROUNDS) {
    const c = e.cases.find((x) => x.id === b.id);
    assert.equal(titles[c.name], b.title, `title of ${b.id}`);
    assert.equal(blurbs[c.name], b.blurb, `blurb of ${b.id}`);
  }
});

test('the Apple TV app has the same themes, named the same', () => {
  const e = swiftEnum('MenuTrack');
  assert.deepEqual(e.cases.map((c) => c.id), TRACKS.map((t) => t.id));
  const titles = e.strings('title'), blurbs = e.strings('blurb');
  for (const t of TRACKS) {
    const c = e.cases.find((x) => x.id === t.id);
    assert.equal(titles[c.name], t.title, `title of ${t.id}`);
    assert.equal(blurbs[c.name], t.blurb, `blurb of ${t.id}`);
  }
});

test('every theme has its recording on the website and in the Apple TV app, and Happy Dance is first', () => {
  assert.equal(TRACKS[0].id, DEFAULTS.track);
  assert.equal(TRACKS[0].file, 'lobby');
  for (const t of TRACKS.slice(1)) {
    assert.equal(t.file, `menu/${t.id}`);
    assert.ok(existsSync(new URL(`public/builtin-sounds/menu/${t.id}.mp3`, root)), `${t.id}.mp3 is missing`);
    assert.ok(existsSync(new URL(`tv-app/FamilyGameNight/GameNight/Sounds/menu__${t.id}.m4a`, root)), `menu__${t.id}.m4a is missing`);
  }
  assert.ok(existsSync(new URL('public/builtin-sounds/shared/lobby.mp3', root)));
  assert.match(swift, /var file: String \{ self == \.happyDance \? "shared__lobby" : "menu__\\\(rawValue\)" \}/);
  const credits = readFileSync(new URL('public/builtin-sounds/menu/CREDITS.txt', root), 'utf8');
  for (const t of TRACKS.slice(1)) assert.ok(credits.includes(t.id), `${t.id} has no credit`);
});

test('the website loads a theme from the folder the files are in', () => {
  const audio = readFileSync(new URL('public/audio.js', root), 'utf8');
  assert.match(audio, /\/builtin-sounds\/\$\{file\}\.mp3/);
  assert.equal(trackFile('space-castle'), 'menu/space-castle');
  assert.equal(trackFile('nonsense'), 'lobby');
});

test('choices that do not exist fall back to the defaults', () => {
  assert.deepEqual(clean({}), DEFAULTS);
  assert.deepEqual(clean({ background: 'plaid', track: 'nope', scanlines: 'yes', calm: 1 }), DEFAULTS);
  assert.deepEqual(clean({ background: 'stars', track: 'pixel-party', scanlines: false, calm: true }), { background: 'stars', track: 'pixel-party', scanlines: false, calm: true });
});

test('a choice is remembered on this device and the listeners hear it', () => {
  assert.deepEqual(prefs(), DEFAULTS);
  const heard = [];
  const off = onPrefs((key, next) => heard.push([key, next[key]]));
  setPref('background', 'carpet');
  setPref('background', 'carpet');   // no change: nobody is told
  setPref('track', 'nonsense');      // not a theme: ignored
  setPref('calm', true);
  off();
  setPref('scanlines', false);
  assert.deepEqual(heard, [['background', 'carpet'], ['calm', true]]);
  assert.deepEqual(JSON.parse(store.get('gn-menu')), { background: 'carpet', track: 'happy-dance', scanlines: false, calm: true });
});

test('stepping along a list wraps round', () => {
  assert.equal(step(BACKGROUNDS, 'stars', 1).id, 'grid');
  assert.equal(step(BACKGROUNDS, 'grid', -1).id, 'stars');
  assert.equal(step(TRACKS, 'happy-dance', 1).id, 'retro-synths');
  assert.equal(step(TRACKS, 'unknown', 1).id, 'retro-synths');
});
