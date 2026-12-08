// Battleship on a phone. First hide your fleet: tap a ship, then tap the square where it should start (Rotate turns it; tap a
// ship on the grid to pick it up again; Random lays one out for you), then press Ready. Once both fleets are hidden, the
// player to move taps a square of the other player's sea (the TV shows a crosshair there) and presses Fire. Your own
// fleet and the shots at it are below. Either player can start, end the game and play again.
import { h, setKids } from '../../common.js';
import { loadStyles, seaEl, pips, playerAt, squareName, cellsOf, fits } from './shared.js';

export function mount(container, { send }) {
  loadStyles();
  let view = null;
  let fleet = new Map();     // name -> { name, size, r, c, dir }: the fleet being laid out (before Ready)
  let selected = null;       // the ship that the next tap places
  let dir = 'h';
  let pick = null;           // { r, c }: the square this player has picked to fire at (not fired yet)
  let confirmEnd = false;    // End game was tapped once
  let key = '';
  let note = '';             // a short message under the grid ("That does not fit")
  let loadedFleet = false;

  const endButton = () => h('button', { type: 'button', class: 'bs-btn ghost', onclick: () => { if (confirmEnd) { confirmEnd = false; send({ t: 'end-game' }); } else { confirmEnd = true; render(); } } },
    confirmEnd ? 'Tap again to end the game' : 'End game');

  const others = (name) => [...fleet.values()].filter((s) => s.name !== name);

  function lobby(g) {
    const n = g.players.length;
    return [h('div', { class: 'bs-card' },
      h('h2', {}, 'Battleship'),
      h('p', {}, 'Hide five ships on your grid, then take turns firing at the other player’s sea. The first to sink the whole fleet wins.'),
      ...[0, 1].map((seat) => { const p = playerAt(g, seat); return h('div', { class: 'bs-seat-line' }, h('span', { class: 'bs-dot', style: { background: p?.color ?? '#3b4a5a' } }), p ? p.name : h('span', { class: 'dim' }, 'Waiting for a player…'), p && !p.connected ? h('span', { class: 'dim' }, ' (away)') : null); })),
      h('button', { type: 'button', class: 'bs-btn go', disabled: n < 2, onclick: () => send({ t: 'start' }) }, n < 2 ? 'Waiting for the other player…' : 'Start game'),
      h('p', { class: 'dim' }, n < 2 ? 'Ask a friend to scan the code on the TV.' : 'Either of you can press Start.')];
  }

  // ---------- hiding the fleet ----------
  function nextUnplaced(g) { return g.ships.find((s) => !fleet.has(s.name))?.name ?? null; }

  function tapGrid(g, r, c) {
    note = '';
    const hit = [...fleet.values()].find((s) => cellsOf(g, s).some(([sr, sc]) => sr === r && sc === c));
    if (hit) { fleet.delete(hit.name); selected = hit.name; dir = hit.dir; render(); return; }   // pick it up to move it
    if (!selected) { note = 'Pick a ship first'; render(); return; }
    const def = g.ships.find((s) => s.name === selected);
    const at = { name: def.name, size: def.size, r: dir === 'v' ? Math.min(r, g.size - def.size) : r, c: dir === 'h' ? Math.min(c, g.size - def.size) : c, dir };
    if (!fits(g, at, others(def.name))) { note = `The ${def.name} does not fit there`; render(); container.querySelector('.bs-sea')?.classList.add('bs-shake'); return; }
    fleet.set(def.name, at);
    selected = nextUnplaced(g);
    render();
  }

  function placing(g) {
    const me = g.me;
    const other = playerAt(g, 1 - me.seat);
    if (me.ready) {
      return [
        h('div', { class: 'bs-status mine' }, h('span', { class: 'dot' }, '⚓'), h('div', {}, 'Your fleet is hidden', h('small', {}, `Waiting for ${other?.name ?? 'the other player'} to be ready`))),
        seaEl(g, { width: '100%', ships: me.fleet.map((s) => ({ ...s })), animate: false }),
        h('button', { type: 'button', class: 'bs-btn ghost', onclick: () => { loadedFleet = false; send({ t: 'unplace' }); } }, 'Change my fleet'),
        endButton(),
      ];
    }
    if (!loadedFleet) { loadedFleet = true; if (me.fleet) fleet = new Map(me.fleet.map((s) => [s.name, { ...s, size: g.ships.find((x) => x.name === s.name)?.size }])); selected = nextUnplaced(g); }
    const all = fleet.size === g.ships.length;
    return [
      h('div', { class: 'bs-status' }, h('span', { class: 'dot' }, '🚢'), h('div', {}, 'Hide your fleet', h('small', {}, all ? 'All placed: press Ready' : selected ? `Tap the grid to place the ${selected}` : 'Pick a ship'))),
      seaEl(g, { width: '100%', ships: [...fleet.values()], onCell: (r, c) => tapGrid(g, r, c), animate: false }),
      note ? h('div', { class: 'dim' }, note) : null,
      h('div', { class: 'bs-chips' }, g.ships.map((s) => h('button', {
        type: 'button', class: `bs-chip ${selected === s.name ? 'on' : ''} ${fleet.has(s.name) ? 'done' : ''}`,
        onclick: () => { note = ''; if (fleet.has(s.name)) { dir = fleet.get(s.name).dir; fleet.delete(s.name); } selected = s.name; render(); },
      }, pips(s), s.name))),
      h('div', { class: 'bs-row' },
        h('button', { type: 'button', class: 'bs-btn small', onclick: () => { dir = dir === 'h' ? 'v' : 'h'; render(); } }, dir === 'h' ? 'Pointing across ↔' : 'Pointing down ↕'),
        h('button', { type: 'button', class: 'bs-btn small', onclick: () => send({ t: 'random' }) }, 'Random'),
        h('button', { type: 'button', class: 'bs-btn small', disabled: fleet.size === 0, onclick: () => { fleet = new Map(); selected = nextUnplaced(g); note = ''; render(); } }, 'Clear')),
      h('button', { type: 'button', class: 'bs-btn go', disabled: !all, onclick: () => send({ t: 'place', ships: [...fleet.values()].map(({ name, r, c, dir: d }) => ({ name, r, c, dir: d })) }) }, all ? 'Ready!' : `Place ${g.ships.length - fleet.size} more`),
      endButton(),
    ];
  }

  // ---------- shooting ----------
  const lastLine = (g, seat) => {
    const l = g.last;
    if (!l) return '';
    const who = l.seat === seat ? 'You' : (playerAt(g, l.seat)?.name ?? 'They');
    const what = l.result === 'miss' ? 'missed' : l.result === 'hit' ? 'hit a ship' : `sank the ${l.ship}`;
    return `${who} fired at ${squareName(l.r, l.c)} and ${what}`;
  };

  function game(g) {
    const me = g.me;
    const seat = me.seat;
    const opp = 1 - seat;
    const myTurn = me.myTurn;
    const over = g.phase === 'over';
    const k = `${g.phase}-${g.moves}`;
    if (k !== key) { key = k; pick = null; confirmEnd = false; note = ''; }
    const winner = g.winner != null ? playerAt(g, g.winner) : null;
    const shooter = g.turn != null ? playerAt(g, g.turn) : null;
    const mineW = g.waters[seat]; const theirW = g.waters[opp];
    const sunkMine = new Set(mineW.sunk.map((s) => s.name));
    const myShips = me.fleet.map((s) => ({ ...s, sunk: sunkMine.has(s.name) }));
    const theirShips = [...theirW.sunk.map((s) => ({ ...s, sunk: true })), ...theirW.reveal.map((s) => ({ ...s, alive: true }))];
    const sunkTheirs = new Set(theirW.sunk.map((s) => s.name));
    let status;
    if (over) {
      const won = g.winner === seat;
      status = h('div', { class: `bs-status ${won ? 'mine' : ''}` }, h('span', { class: 'dot' }, won ? '🏆' : '😮'), h('div', {}, won ? 'You win!' : `${winner?.name ?? 'Someone'} wins`, h('small', {}, `${g.moves} shots fired`)));
    } else if (myTurn) {
      status = h('div', { class: 'bs-status mine' }, h('span', { class: 'dot' }, '🎯'), h('div', {}, 'Your turn: fire!', h('small', {}, pick ? `Aiming at ${squareName(pick.r, pick.c)}` : 'Tap a square of their sea')));
    } else {
      status = h('div', { class: 'bs-status' }, h('span', { class: 'dot' }, '⏳'), h('div', {}, `${shooter?.name ?? 'Someone'} is aiming…`, h('small', {}, lastLine(g, seat) || 'Your fleet is below')));
    }
    const target = h('div', {},
      h('div', { class: 'bs-cap' }, `${playerAt(g, opp)?.name ?? 'Their'}’s sea${myTurn ? ': tap to aim' : ''}`),
      seaEl(g, {
        width: '100%', ships: theirShips, grid: theirW.grid, last: g.last, seat: opp, cross: myTurn && pick ? pick : null, animate: true,
        onCell: myTurn && !over ? (r, c) => {
          if (theirW.grid[r][c]) { note = 'You already fired there'; render(); return; }
          note = ''; pick = { r, c }; send({ t: 'pick', r, c }); render();
        } : null,
      }),
      h('div', { class: 'bs-legend' }, g.ships.map((s) => h('span', { class: sunkTheirs.has(s.name) ? 'out' : '' }, pips(s, { sunk: sunkTheirs.has(s.name) }), s.name))));
    const own = h('div', {},
      h('div', { class: 'bs-cap' }, 'Your fleet'),
      seaEl(g, { width: '100%', ships: myShips, grid: mineW.grid, last: g.last, seat, cross: !myTurn && !over && g.hover ? g.hover : null, animate: true, dim: false }));
    const actions = [];
    if (over) actions.push(h('button', { type: 'button', class: 'bs-btn go', onclick: () => send({ t: 'play-again' }) }, 'Play again'));
    else if (myTurn) actions.push(h('button', { type: 'button', class: 'bs-btn fire', disabled: !pick, onclick: () => { const p = pick; pick = null; send({ t: 'fire', r: p.r, c: p.c }); render(); } }, pick ? `Fire at ${squareName(pick.r, pick.c)}!` : 'Pick a square'));
    actions.push(endButton());
    const wins = h('div', { class: 'bs-card bs-score' }, ...[0, 1].map((s) => { const p = playerAt(g, s); return h('span', {}, h('span', { class: 'bs-dot', style: { background: p?.color } }), ' ', p?.name ?? '', ' ', h('b', {}, String(p?.wins ?? 0))); }));
    return [status, target, note ? h('div', { class: 'dim' }, note) : null, ...actions, own, wins];
  }

  function render() {
    const g = view?.game;
    if (!g || !g.me) return;
    let body;
    if (g.phase === 'lobby') body = lobby(g);
    else if (g.phase === 'placing') body = placing(g);
    else body = game(g);
    if (g.phase !== 'placing') loadedFleet = false;
    if (g.phase === 'lobby' || g.phase === 'over') { fleet = new Map(); }
    setKids(container, h('div', { class: 'bs-p' }, body));
  }

  return {
    update(v) { view = v; render(); },
    onMessage(m) {
      if (m.t === 'ack') navigator.vibrate?.(25);
      // The Random button: the room sent back a legal layout.
      if (m.t === 'fleet' && view?.game) {
        const g = view.game;
        fleet = new Map(m.ships.map((s) => [s.name, { ...s, size: g.ships.find((x) => x.name === s.name)?.size }]));
        selected = null; note = ''; render();
      }
    },
    destroy() {},
  };
}
