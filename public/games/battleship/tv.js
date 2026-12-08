// Battleship on the browser TV (the Apple TV app draws its own): the two seas side by side, as big as the screen allows, with
// the sea being shot at lit up, whose turn it is in the top corner, and what is left of each fleet over its sea. The fleets
// stay secret: only the shots and the ships that have been sunk show. A crosshair sits on the square the shooter has picked,
// and the splash or the explosion pops in when the shot lands. A gentle loop plays under the game (switch it off from the menu).
import { h } from '../../common.js';
import { celebrate } from '../../fireworks.js';
import { loadStyles, seaEl, pips, playerAt, squareName, SHOT_MS } from './shared.js';

const dot = (p) => h('div', { class: 'big', style: { background: p?.color ?? '#3b4a5a' } });

const seatCard = (p, text) => (p
  ? h('div', { class: `bs-seat ${p.ready ? 'ready' : ''} ${p.connected ? '' : 'bs-off'}` }, dot(p), h('div', { class: 'nm' }, p.name), h('div', { class: 'tag' }, text ?? (p.connected ? '' : 'Away')))
  : h('div', { class: 'bs-seat empty' }, h('div', { class: 'big' }), h('div', { class: 'nm' }, 'Waiting…')));

export function lobby(v, ctx) {
  loadStyles();
  const g = v.game;
  const n = g.players.length;
  return h('div', { class: 'bs-tv bs-lobby-tv' },
    h('div', {}, h('h1', {}, 'Battle', h('span', {}, 'ship'))),
    h('div', { class: 'bs-lobby' },
      h('div', {},
        h('div', { class: 'bs-say' }, n < g.minPlayers ? `Waiting for ${g.minPlayers - n} more player${g.minPlayers - n === 1 ? '' : 's'}` : 'Ready to play!',
          h('small', {}, n < g.minPlayers ? 'Scan the code to join' : 'Either player presses Start on their phone')),
        h('div', { class: 'bs-seats' }, seatCard(playerAt(g, 0)), seatCard(playerAt(g, 1))),
        ctx.info?.code ? h('div', { class: 'bs-say' }, h('small', {}, 'or open ', h('b', {}, ctx.info.site), ' and type ', h('b', { class: 'roomcode', style: { color: '#2ec4ff', letterSpacing: '.12em' } }, ctx.info.code))) : null),
      h('div', { class: 'qr-big' }, ctx.qr())),
    h('div', { class: 'bs-say' }, h('small', {}, 'Hide your fleet, then take turns firing at the other player’s sea. Sink all five ships to win.')));
}

function placing(g) {
  const waiting = g.players.filter((p) => !p.ready).length;
  return h('div', { class: 'bs-tv' },
    h('div', { class: 'bs-top-bar' }, h('h1', {}, 'Battle', h('span', {}, 'ship')), h('div', { class: 'bs-now' }, 'Hide your fleets')),
    h('div', { class: 'bs-placing' },
      h('div', { class: 'bs-seats' }, ...[0, 1].map((s) => { const p = playerAt(g, s); return seatCard(p, p?.ready ? 'Ready' : 'Placing ships…'); })),
      h('div', { class: 'bs-say' }, waiting === 0 ? 'Both fleets are hidden!' : 'Place your ships on your phone', h('small', {}, 'Five ships: the Carrier, Battleship, Cruiser, Submarine and Destroyer. Nobody else can see yours.'))));
}

/** One player's side: name, wins, what is left of the fleet, and the sea (the shots fired at it and the ships sunk there). */
function side(g, seat, width) {
  const p = playerAt(g, seat);
  const w = g.waters[seat];
  const target = g.phase === 'playing' && g.turn === 1 - seat;   // the one whose turn it is fires at the other sea
  const won = g.phase === 'over' && g.winner === seat;
  const shown = [...w.sunk.map((s) => ({ ...s, sunk: true })), ...w.reveal.map((s) => ({ ...s, alive: true }))];
  const sunkNames = new Set(w.sunk.map((s) => s.name));
  return h('div', { class: `bs-side-col ${target ? 'target' : ''} ${won ? 'won' : ''} ${p?.connected === false ? 'bs-off' : ''}` },
    h('div', { class: 'bs-who' }, h('span', { class: 'bs-dot', style: { background: p?.color ?? '#999', width: '2.4vmin', height: '2.4vmin', alignSelf: 'center' } }), h('span', { class: 'nm' }, p?.name ?? '…'),
      h('span', { class: 'tag' }, won ? 'Winner!' : target ? 'Under fire' : ''), h('span', { class: 'wins' }, h('b', {}, String(p?.wins ?? 0)), p?.wins === 1 ? ' win' : ' wins')),
    seaEl(g, { width, ships: shown, grid: w.grid, last: g.last, seat, cross: target && g.hover ? g.hover : null, dim: g.phase === 'playing' && !target }),
    h('div', { class: 'bs-fleet' }, g.ships.map((s) => h('span', { class: sunkNames.has(s.name) ? 'out' : '' }, pips(s, { sunk: sunkNames.has(s.name) }), ''))));
}

export function render(v, ctx) {
  loadStyles();
  const g = v.game;
  if (g.phase === 'placing') return placing(g);
  celebrate(g.phase === 'over' ? `bs-${g.moves}-${g.winner}` : null, ['#2ec4ff', '#ffd54a', '#ffffff']);
  // The music under the game: from the first shot until the game is over (and it can be switched off from the menu).
  if (g.phase === 'playing') { if (!ctx?.sound?.musicPlaying?.()) ctx?.sound?.music?.('tabletop', { owner: 'game', loop: true }); } else ctx?.sound?.stopMusic?.('game');
  const shooter = g.turn != null ? playerAt(g, g.turn) : null;
  const winner = g.winner != null ? playerAt(g, g.winner) : null;
  let now;
  if (g.phase === 'over') now = h('div', { class: 'bs-now win' }, `${winner?.name ?? 'Someone'} wins!`, h('small', {}, 'Play again on a phone'));
  else {
    const lastText = g.last ? `${playerAt(g, g.last.seat)?.name ?? 'Someone'} fired at ${squareName(g.last.r, g.last.c)}: ${g.last.result === 'miss' ? 'miss' : g.last.result === 'hit' ? 'HIT!' : `sunk the ${g.last.ship}!`}` : '';
    now = h('div', { class: 'bs-now' }, `${shooter?.name ?? 'Someone'} to fire`, lastText ? h('small', {}, lastText) : null);
  }
  // Each sea is as big as the screen allows: half the width less the gaps, and the height less the bar and the two lines round the sea.
  const width = 'min(calc(50vw - 11vmin), calc(100vh - 32vmin))';
  return h('div', { class: `bs-tv ${g.phase === 'playing' ? 'playing' : ''}` },
    h('div', { class: 'bs-top-bar' }, h('h1', {}, 'Battle', h('span', {}, 'ship')), now),
    h('div', { class: 'bs-main' }, side(g, 0, width), side(g, 1, width)));
}

/** Sounds, from what changed since the last view (the shared cue names). */
export function onChange(prev, view, sound) {
  const p = prev.game; const g = view.game;
  if (!p || !g) return;
  if (g.phase === 'lobby' && p.phase === 'lobby' && g.players.length > p.players.length) sound.play('join');
  if (p.phase === 'placing' && g.phase === 'playing') sound.play('roundstart');
  // A crosshair placed (or moved): the shooter has picked a square.
  if (g.phase === 'playing' && g.hover && (!p.hover || p.hover.r !== g.hover.r || p.hover.c !== g.hover.c)) sound.play('chip');
  // A shot landed: a splash for a miss, a buzz for a hit, a boom for a sunk ship (the show layer adds its own boom too).
  if (g.last && (!p.last || g.last.n !== p.last.n)) {
    setTimeout(() => sound.play(g.last.result === 'miss' ? 'drop' : 'strike'), SHOT_MS * 0.5);
  }
  if (p.phase === 'playing' && g.phase === 'over') setTimeout(() => sound.play('fanfare'), SHOT_MS + 400);
}
