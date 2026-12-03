# Review rules: Pie Chase rules (games/piechase)

Pie Chase was one of the nine games that felt flat. Every change here is checked against the four causes, then against this game's own rules.

## The four flat-game checks
- **Per-turn drama.** Every roll, move and answer is a beat; a wedge won and the winning question are moments.
- **Its own look.** `publicView()` sends the path taken and the pie state so the TV can move the token step by step and fill the wedge.
- **A job for watchers.** While one player answers, everyone else has a job: the reader judges, and the rest can call it (right or wrong) before the answer shows.
- **Stakes and an endgame.** A player with every wedge heading for the hub is the endgame; the others pick the category for the winning question.

## Quick wins to build next
- Call it: everyone not answering taps "they've got it" or "no chance" on their phone, shown with the answer.
- A wedge won fills the pie full screen with its colour.
- A tenser music cue once anyone holds every wedge.

## Keep
- Move exactly the roll, no doubling back; exact count into the hub to win.
- The answer only shows on the TV after it has been judged.
- Clocks and pauses run from `tick()` and `room.now()`, never `setTimeout`, so the Apple TV, the browser TV and server mode agree.
- Show moments come from the rules (`this.room.show?.say`, `crown`, `finalRound`, `show.lead` in `games/show.js`), never from a screen deciding on its own.

## Tests
- A rules change adds or updates a case in `test/piechase.test.js`, including one for each new moment or clock.
- A `publicView()` change follows the root REVIEW.md "Engine runs in three places" rule (`PieChaseState.swift`).
