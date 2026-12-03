# Review rules: No-Brainer rules (games/nobrainer)

No-Brainer was one of the nine games that felt flat. Every change here is checked against the four causes, then against this game's own rules.

## The four flat-game checks
- **Per-turn drama.** Every reveal costs or saves brain cells, and the moments (Flawless, Duh, Lightning, Danger zone) fire from the rules.
- **Its own look.** `publicView()` sends each player's loss at the reveal, so the TV can drain brains one at a time.
- **A job for watchers.** Everyone answers every question; nobody waits out a turn.
- **Stakes and an endgame.** Danger zone for low brains and a final question that costs double.

## Quick wins to build next
- Brains drain on screen one player at a time at the reveal.
- A live locked-in count, with the clock urgent in the last 5 seconds.

## Keep
- Easier questions cost more to miss (Gimme 3, Should-Know 2, Brain-Bender 1).
- Ties go to the quicker thinker.
- Clocks and pauses run from `tick()` and `room.now()`, never `setTimeout`, so the Apple TV, the browser TV and server mode agree.
- Show moments come from the rules (`this.room.show?.say`, `crown`, `finalRound`, `show.lead` in `games/show.js`), never from a screen deciding on its own.

## Tests
- A rules change adds or updates a case in `test/nobrainer.test.js`, including one for each new moment or clock.
- A `publicView()` change follows the root REVIEW.md "Engine runs in three places" rule (`NoBrainerState.swift`).
