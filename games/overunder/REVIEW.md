# Review rules: Over Under rules (games/overunder)

Over Under was one of the nine games that felt flat. Every change here is checked against the four causes, then against this game's own rules.

## The four flat-game checks
- **Per-turn drama.** Every reveal is a beat: the count-up, the stamp, who was right, and moments like Lone wolf and On fire.
- **Its own look.** `publicView()` sends how many have locked More and Less during the clock (counts only, never who).
- **A job for watchers.** Everyone guesses every question; nobody waits out a turn.
- **Stakes and an endgame.** Double down on the last line question and the Bullseye finale.

## Quick wins to build next
- A live More / Less split bar filling as players lock in.
- The meter count-up slows as it nears the line.

## Keep
- Sure Things: right +20, wrong -10.
- Lone wolf needs at least three answering.
- Clocks and pauses run from `tick()` and `room.now()`, never `setTimeout`, so the Apple TV, the browser TV and server mode agree.
- Show moments come from the rules (`this.room.show?.say`, `crown`, `finalRound`, `show.lead` in `games/show.js`), never from a screen deciding on its own.

## Tests
- A rules change adds or updates a case in `test/overunder.test.js`, including one for each new moment or clock.
- A `publicView()` change follows the root REVIEW.md "Engine runs in three places" rule (`OverUnderState.swift`).
