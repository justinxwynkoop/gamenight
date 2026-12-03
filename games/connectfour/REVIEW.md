# Review rules: Connect Four rules (games/connectfour)

Connect Four was one of the nine games that felt flat. Every change here is checked against the four causes, then against this game's own rules.

## The four flat-game checks
- **Per-turn drama.** Every drop ends in a beat: a block, a double threat, a win, or at least the landing. A new move type without a moment fails.
- **Its own look.** `publicView()` sends what the TV needs to stage the drop (column, landing row, threats made or blocked), not only the grid.
- **A job for watchers.** The player who is waiting has something to read on their phone (the threat they face), and the room can see whose clock is running.
- **Stakes and an endgame.** A match has a target (first to N wins). Match point is called when one win takes it.

## Quick wins to build next
- Match point: a short series (first to 3 by default) with `Match point!` when one more win takes it.
- A 15 second move timer: when it runs out, the disc drops in the hovered column, or a random legal one. Last 5 seconds are called out.

## Keep
- `Blocked!` and `Double threat!` only fire when they are true.
- Two players only; a third phone is told the game is full.
- Play again swaps who goes first; End game clears the win counts.
- Clocks and pauses run from `tick()` and `room.now()`, never `setTimeout`, so the Apple TV, the browser TV and server mode agree.
- Show moments come from the rules (`this.room.show?.say`, `crown`, `finalRound`, `show.lead` in `games/show.js`), never from a screen deciding on its own.

## Tests
- A rules change adds or updates a case in `test/connectfour.test.js`, including one for each new moment or clock.
- A `publicView()` change follows the root REVIEW.md "Engine runs in three places" rule (`ConnectFourState.swift`).
