# Review rules: Last Card rules (games/lastcard)

Last Card was one of the nine games that felt flat. Every change here is checked against the four causes, then against this game's own rules.

## The four flat-game checks
- **Per-turn drama.** Every special card is a moment (`Skip`, `Reverse`, `Draw two`, `Draw four`, `Wild` with its colour), and so is a call or a catch.
- **Its own look.** `publicView()` sends the chosen Wild colour and who was hit by a draw, so the TV can stage it.
- **A job for watchers.** Everyone not moving has a job: the Catch window. The rules keep Catch open to every phone until the next player moves.
- **Stakes and an endgame.** Players down to one or two cards are marked in the view, so the table can see who is close.

## Quick wins to build next
- A full-screen colour wash in the chosen colour when a Wild or Wild Draw Four is played.
- A visible Catch window so the whole table races to press Catch.
- A tenser music layer while anyone holds one card.

## Keep
- Wild Draw Four only when the player holds no card of the current colour (the game checks; no bluffing).
- The TV only ever shows how many cards each player holds.
- Clocks and pauses run from `tick()` and `room.now()`, never `setTimeout`, so the Apple TV, the browser TV and server mode agree.
- Show moments come from the rules (`this.room.show?.say`, `crown`, `finalRound`, `show.lead` in `games/show.js`), never from a screen deciding on its own.

## Tests
- A rules change adds or updates a case in `test/lastcard.test.js`, including one for each new moment or clock.
- A `publicView()` change follows the root REVIEW.md "Engine runs in three places" rule (`LastCardState.swift`).
