# Review rules: Reversi rules (games/reversi)

Reversi was one of the nine games that felt flat. Every change here is checked against the four causes, then against this game's own rules.

## The four flat-game checks
- **Per-turn drama.** Every move reports how many discs flipped, so a big flip, a corner or a pass can land as a moment.
- **Its own look.** `publicView()` sends the live disc counts and the flipped squares in order, so the TV can play the flip as a wave.
- **A job for watchers.** The waiting player sees the squares they will be able to answer from and the swing in the count.
- **Stakes and an endgame.** The rules know when the endgame starts (few empty squares left) and call a change of leader there.

## Quick wins to build next
- A live disc-count tug-of-war bar: the counts drive a bar that shoves toward the leader after every move.
- Endgame callout when 10 or fewer squares are left, with the count of empty squares on screen.
- The same 15 second move timer as Connect Four.

## Keep
- `Corner!`, `Skipped!`, a big flip and the endgame lead change only fire when true.
- Passing is automatic and the TV says so; both stuck or a full board ends the game.
- Clocks and pauses run from `tick()` and `room.now()`, never `setTimeout`, so the Apple TV, the browser TV and server mode agree.
- Show moments come from the rules (`this.room.show?.say`, `crown`, `finalRound`, `show.lead` in `games/show.js`), never from a screen deciding on its own.

## Tests
- A rules change adds or updates a case in `test/reversi.test.js`, including one for each new moment or clock.
- A `publicView()` change follows the root REVIEW.md "Engine runs in three places" rule (`ReversiState.swift`).
